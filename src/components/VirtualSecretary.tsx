"use client";

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Send } from "lucide-react";
import Image from "next/image";
import { APPOINTMENT_LINK } from "@/config/lawyer";
import { useUserBehavior } from "@/hooks/useUserBehavior";
import { useBehaviorTracking } from "@/components/BehaviorIntelligenceProvider";
import { getOrCreateUserId } from "@/lib/behavior-tracker/uuid-manager";
import { loadBehaviorData } from "@/lib/behavior-tracker/storage-manager";
import { getTurnstileToken } from "@/lib/security/turnstile-client";
import { getDoubtResponse } from "@/data/virtual-secretary-responses";

const POPUP_STORAGE_KEY = "virtual-secretary-popup-shown";
const POPUP_COOLDOWN = 24 * 60 * 60 * 1000; // 24 horas em milissegundos
const SECRETARY_IMAGE = "/images/jpg e png/assistente-virtual.png";
const LEAD_DATA_STORAGE_KEY = "virtual-secretary-lead-data";
const AB_TEST_STORAGE_KEY = "virtual-secretary-ab-group";

// Tipos para o novo fluxo
type ConversationStep =
  | "greeting"
  | "asking_name"
  | "name_received"
  | "asking_area"
  | "area_selected"
  | "asking_situation"
  | "situation_selected"
  | "asking_context"
  | "context_received"
  | "asking_intention"
  | "showing_appointment_link_early" // Grupo A
  | "collecting_data_after_link" // Grupo A
  | "collecting_appointment_data" // Grupo B
  | "showing_appointment_link_late" // Grupo B
  | "appointment_complete"
  | "doubt_flow"
  | "doubt_answered"
  | "doubt_offering_appointment"
  | "asking_custom_doubt" // NOVO - Pergunta personalizada
  | "custom_doubt_collected" // NOVO - Dúvida coletada
  | "conversation_complete";

interface LeadData {
  name: string;
  email: string;
  phone: string;
  area: string;
  subArea?: string;
  situation?: string;
  context: string;
  intention: "appointment" | "doubt";
  appointmentType?: "online" | "presencial";
  appointmentPeriod?: "manha" | "tarde" | "noite";
  leadStatus: "qualified" | "warm" | "cold";
  tags: string[];
  abTestGroup?: "A" | "B";
  linkShownBefore?: boolean;
  appointmentLink?: string;
  linkClicked?: boolean;
  userBehavior?: {
    visitedServices: string[];
    mostVisitedServices: Array<{ serviceId: string; count: number }>;
    lastVisitedPage?: string;
  };
}

// Opções de área para botões rápidos
const AREA_OPTIONS = [
  {
    label: "Verbas rescisórias",
    area: "trabalho",
    subArea: "verbas-rescisorias",
  },
  { label: "Demissão injusta", area: "trabalho", subArea: "demissao-injusta" },
  { label: "Assédio no trabalho", area: "trabalho", subArea: "assedio" },
  { label: "Horas extras", area: "trabalho", subArea: "horas-extras" },
  {
    label: "Acidente de trabalho",
    area: "trabalho",
    subArea: "acidente-trabalho",
  },
  { label: "Outro assunto", area: "outro", subArea: undefined },
];

// Situações para demissão injusta
const DISMISSAL_SITUATIONS = [
  { label: "Já fui demitido", value: "ja-fui-demitido" },
  { label: "Ainda estou trabalhando", value: "ainda-trabalhando" },
];

// Tipos de demissão
const DISMISSAL_TYPES = [
  { label: "Sem justa causa", value: "sem-justa-causa" },
  { label: "Com justa causa", value: "com-justa-causa" },
  { label: "Pedido de demissão", value: "pedido-demissao" },
  { label: "Não tenho certeza", value: "nao-sei" },
];

export default function VirtualSecretary() {
  const [isVisible, setIsVisible] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [scrollPercentage, setScrollPercentage] = useState(0);
  const [currentStep, setCurrentStep] = useState<ConversationStep>("greeting");
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const hasAutoOpenedRef = useRef(false);
  const linkClickedRef = useRef(false);

  // Dados do lead
  const [leadData, setLeadData] = useState<LeadData>({
    name: "",
    email: "",
    phone: "",
    area: "",
    context: "",
    intention: "appointment",
    leadStatus: "cold",
    tags: [],
  });

  // Hook de comportamento do usuário
  const { userPreferences } = useUserBehavior();
  const { trackAssistant, updateUserData } = useBehaviorTracking();

  // Função para determinar grupo A/B de forma determinística
  const getABTestGroup = (): "A" | "B" => {
    if (typeof window === "undefined" || typeof localStorage === "undefined") {
      return "B"; // Default
    }

    try {
      // Verificar se já foi atribuído
      const stored = localStorage.getItem(AB_TEST_STORAGE_KEY);
      if (stored === "A" || stored === "B") {
        return stored as "A" | "B";
      }

      // Gerar hash determinístico baseado em timestamp da primeira interação
      const seed = Date.now().toString() + (window.location.href || "");
      let hash = 0;
      for (let i = 0; i < seed.length; i++) {
        hash = (hash << 5) - hash + seed.charCodeAt(i);
        hash = hash & hash; // Convert to 32bit integer
      }

      const group = Math.abs(hash) % 2 === 0 ? "A" : "B";

      // Persistir no localStorage
      localStorage.setItem(AB_TEST_STORAGE_KEY, group);

      return group;
    } catch (error) {
      if (process.env.NODE_ENV === "development") {
        console.warn("Erro ao determinar grupo A/B:", error);
      }
      return "B"; // Default
    }
  };

  // Gerar tags automáticas baseadas nos dados do lead
  const generateTags = (): string[] => {
    const tags: string[] = [];

    // Tag principal por área
    const areaTags: Record<string, string> = {
      trabalho: "Direito Trabalhista",
      familia: "Direito de Família",
      criminal: "Direito Criminal",
      penal: "Direito Penal",
      previdenciario: "Direito Previdenciário",
      civel: "Direito Civil",
      empresarial: "Direito Empresarial",
      outro: "Outro Assunto",
    };
    if (leadData.area && areaTags[leadData.area]) {
      tags.push(areaTags[leadData.area]);
    }

    // Sub-tag
    if (leadData.subArea) {
      const subAreaLabels: Record<string, string> = {
        "verbas-rescisorias": "Verbas Rescisórias",
        "demissao-injusta": "Demissão Injusta",
        assedio: "Assédio",
        "horas-extras": "Horas Extras",
        "acidente-trabalho": "Acidente de Trabalho",
      };
      if (subAreaLabels[leadData.subArea]) {
        tags.push(subAreaLabels[leadData.subArea]);
      }
    }

    // Tag de urgência
    if (leadData.situation === "ja-fui-demitido") {
      tags.push("Alta Prioridade");
    }

    // Tag de intenção
    if (leadData.intention === "appointment") {
      tags.push("Agendamento");
    } else {
      tags.push("Dúvida");
    }

    // Tag de qualificação
    if (leadData.leadStatus === "qualified") {
      tags.push("Lead Qualificado");
    } else if (leadData.leadStatus === "warm") {
      tags.push("Lead Morno");
    }

    return tags;
  };

  // Mostrar ícone imediatamente quando o componente montar
  useEffect(() => {
    if (typeof window !== "undefined" && !isVisible) {
      const timer = setTimeout(() => {
        setIsVisible(true);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [isVisible]);

  // Detectar scroll para controlar quando abrir o popup automaticamente
  useEffect(() => {
    let rafId: number | null = null;
    let lastScrollTop = 0;

    const handleScroll = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }

      // Throttle agressivo: só atualizar a cada 100ms
      const now = Date.now();
      const lastCall = (
        handleScroll as typeof handleScroll & { lastCall?: number }
      ).lastCall;
      if (lastCall && now - lastCall < 100) {
        return;
      }
      (handleScroll as typeof handleScroll & { lastCall: number }).lastCall =
        now;

      // CRÍTICO: Ler valores ANTES do RAF para evitar forced reflows
      // Todas as leituras geométricas devem ser feitas fora do RAF
      const windowHeight = window.innerHeight;
      const documentHeight = document.documentElement.scrollHeight;
      const scrollTop = window.scrollY;
      const totalScroll = documentHeight - windowHeight;

      let percentage = 0;
      if (totalScroll > 0) {
        percentage = (scrollTop / totalScroll) * 100;
      } else {
        percentage = scrollTop > 0 ? 100 : 0;
      }

      // Usar RAF apenas para atualizar estado (escrita)
      rafId = requestAnimationFrame(() => {
        // Só atualizar estado se mudança significativa (reduz re-renders)
        if (
          Math.abs(scrollTop - lastScrollTop) > 50 || // Aumentado threshold
          percentage === 0 ||
          percentage === 100
        ) {
          setScrollPercentage(percentage);
          lastScrollTop = scrollTop;
        }
      });
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, []);

  // Verificar se pode abrir automaticamente
  const canAutoOpen = () => {
    if (typeof window === "undefined" || typeof localStorage === "undefined") {
      return false;
    }

    try {
      if (hasAutoOpenedRef.current) {
        return false;
      }

      const lastShown = localStorage.getItem(POPUP_STORAGE_KEY);
      const now = Date.now();

      if (!lastShown) {
        return true;
      }

      const timeSinceLastShown = now - parseInt(lastShown, 10);
      const canOpen = timeSinceLastShown >= POPUP_COOLDOWN;
      return canOpen;
    } catch (error) {
      if (process.env.NODE_ENV === "development") {
        console.warn("Erro ao verificar histórico do popup:", error);
      }
      return false;
    }
  };

  // Abrir popup automaticamente quando chegar a 20% ou após 200px de scroll
  useEffect(() => {
    if (isOpen || hasAutoOpenedRef.current) {
      return;
    }

    const scrollTop = typeof window !== "undefined" ? window.scrollY : 0;
    const canOpen = canAutoOpen();
    const meetsScrollCondition = scrollPercentage >= 20 || scrollTop >= 200;

    if (meetsScrollCondition && canOpen) {
      const timer = setTimeout(() => {
        setIsOpen(true);
        setCurrentStep("greeting");
        hasAutoOpenedRef.current = true;

        if (
          typeof window !== "undefined" &&
          typeof localStorage !== "undefined"
        ) {
          try {
            localStorage.setItem(POPUP_STORAGE_KEY, Date.now().toString());
          } catch (error) {
            if (process.env.NODE_ENV === "development") {
              console.warn("Erro ao salvar histórico do popup:", error);
            }
          }
        }
      }, 1000);

      return () => {
        clearTimeout(timer);
      };
    }
  }, [scrollPercentage, isOpen]);

  // Focar no input quando necessário
  useEffect(() => {
    if (
      isOpen &&
      (currentStep === "asking_name" ||
        currentStep === "greeting" ||
        currentStep === "asking_context" ||
        currentStep === "collecting_data_after_link" ||
        currentStep === "collecting_appointment_data") &&
      inputRef.current
    ) {
      setTimeout(() => inputRef.current?.focus(), 300);
    }
  }, [isOpen, currentStep]);

  // Validar email
  const isValidEmail = (email: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  // Validar telefone (formato brasileiro básico)
  const isValidPhone = (phone: string): boolean => {
    // Remove caracteres não numéricos
    const digits = phone.replace(/\D/g, "");
    // Deve ter entre 10 e 11 dígitos (com DDD)
    return digits.length >= 10 && digits.length <= 11;
  };

  // Enviar dados do lead para API
  const sendLeadData = async () => {
    setIsLoading(true);

    try {
      // Rastrear uso do assistente virtual
      const assistantFlow: string[] = [];
      if (leadData.area) assistantFlow.push(`area:${leadData.area}`);
      if (leadData.subArea) assistantFlow.push(`subArea:${leadData.subArea}`);
      if (leadData.intention)
        assistantFlow.push(`intention:${leadData.intention}`);
      trackAssistant(assistantFlow);

      // Atualizar dados do usuário
      updateUserData({
        name: leadData.name,
        email: leadData.email,
        phone: leadData.phone,
        consent: true, // Se chegou até aqui, deu consentimento
      });

      // Atualizar tags antes de enviar
      const finalLeadData: LeadData = {
        ...leadData,
        tags: generateTags(),
        userBehavior: {
          visitedServices: userPreferences.visitedServices,
          mostVisitedServices: userPreferences.mostVisitedServices,
          lastVisitedPage: userPreferences.lastVisitedPage,
        },
        appointmentLink: APPOINTMENT_LINK,
        linkClicked: linkClickedRef.current,
      };

      // Espelha o lead da assistente no CRM (paralelo ao e-mail; best-effort).
      try {
        const behavior = loadBehaviorData();
        const turnstileToken = await getTurnstileToken();
        const crmResponse = await fetch("/api/crm/track", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          body: JSON.stringify({
            trackingCode: getOrCreateUserId(),
            consent: true,
            source: "assistant",
            turnstileToken,
            snapshot: {
              firstVisit: behavior?.firstVisit ?? Date.now(),
              lastVisit: Date.now(),
              visits: behavior?.visits ?? [],
              interactions: behavior?.interactions ?? {
                calculatorUsed: false,
                assistantUsed: true,
                whatsappClicks: 0,
                schedulingClicks: 0,
                newsletter: false,
              },
              providedData: {
                name: finalLeadData.name,
                email: finalLeadData.email,
                phone: finalLeadData.phone,
                consent: true,
              },
            },
            declared: {
              area: finalLeadData.area,
              intent: finalLeadData.intention,
              situation: finalLeadData.situation,
              context: finalLeadData.context,
            },
          }),
        });

        // Lead registrado no CRM: limpa o rascunho local em caso de sucesso.
        if (
          crmResponse.ok &&
          typeof window !== "undefined" &&
          typeof localStorage !== "undefined"
        ) {
          try {
            localStorage.removeItem(LEAD_DATA_STORAGE_KEY);
          } catch (error) {
            if (process.env.NODE_ENV === "development") {
              console.warn("Erro ao limpar dados do lead:", error);
            }
          }
        }
      } catch (error) {
        if (process.env.NODE_ENV === "development") {
          console.error("Erro ao registrar lead no CRM:", error);
        }
      }
    } catch (error) {
      if (process.env.NODE_ENV === "development") {
        console.error("Erro ao enviar dados do lead:", error);
      }
      // Em caso de erro, manter dados no localStorage
    } finally {
      setIsLoading(false);
    }
  };

  // Obter mensagem baseada no passo atual
  const getMessage = () => {
    switch (currentStep) {
      case "greeting":
        return `Olá! 😊 Sou a assistente virtual da Dra. Karine. Estou aqui para entender seu caso e direcionar você da melhor forma. Primeiro, posso saber seu nome?`;
      case "asking_name":
        return `Olá! Para personalizarmos seu atendimento, poderia me informar seu nome?`;
      case "name_received":
        return `Muito prazer, ${leadData.name}! Seu caso está relacionado a qual área?`;
      case "asking_area":
        return `Muito prazer, ${leadData.name}! Seu caso está relacionado a qual área?`;
      case "area_selected":
        // Se for demissão injusta, perguntar situação
        if (leadData.subArea === "demissao-injusta") {
          return `Entendi. Você já foi demitido ou ainda está trabalhando na empresa?`;
        }
        return `Você poderia me contar brevemente o que aconteceu?`;
      case "asking_situation":
        if (leadData.situation === "ja-fui-demitido") {
          return `Sua demissão foi:`;
        }
        return `Você poderia me contar brevemente o que aconteceu?`;
      case "situation_selected":
        return `Você poderia me contar brevemente o que aconteceu?`;
      case "asking_context":
        return `Você poderia me contar brevemente o que aconteceu?`;
      case "context_received":
        return `Entendi, ${leadData.name}. Obrigada pelas informações. Esse tipo de situação pode gerar direito à indenização ou revisão de valores. Agora vem a parte estratégica. Você deseja:`;
      case "asking_intention":
        return `Agora vem a parte estratégica. Você deseja:`;
      case "showing_appointment_link_early":
        return `Perfeito! Aqui está o link para agendar sua consulta:`;
      case "collecting_data_after_link":
        return `Agora, para organizarmos melhor, qual seu melhor e-mail?`;
      case "collecting_appointment_data":
        if (!leadData.email) {
          return `Perfeito! Vou organizar seu atendimento. Qual seu melhor e-mail?`;
        }
        if (!leadData.phone) {
          return `E qual seu telefone com DDD?`;
        }
        if (!leadData.appointmentType) {
          return `Você prefere atendimento:`;
        }
        if (!leadData.appointmentPeriod) {
          return `Em qual período prefere?`;
        }
        return "";
      case "showing_appointment_link_late":
        return `Aqui está o link para agendar sua consulta:`;
      case "appointment_complete":
        return `Obrigada, ${leadData.name}. ${
          leadData.abTestGroup === "A"
            ? "Suas informações foram registradas. Em breve entraremos em contato para confirmar seu horário."
            : "Vou encaminhar suas informações para a equipe e em breve entraremos em contato para confirmar seu horário."
        }`;
      case "doubt_flow":
        return getDoubtResponse(leadData.area, leadData.subArea);
      case "doubt_answered":
        return `Você gostaria que a Dra. analisasse seu caso com mais profundidade?`;
      case "doubt_offering_appointment":
        return `Perfeito! Vou organizar seu atendimento. Qual seu melhor e-mail?`;
      case "asking_custom_doubt":
        return `Por favor, me conte sua dúvida específica:`;
      case "custom_doubt_collected":
        return `Obrigada pela sua pergunta, ${leadData.name}! Vou encaminhar para a Dra. Karine e ela entrará em contato em breve.`;
      case "conversation_complete":
        return `Fico feliz em ajudar 😊 Caso precise de análise detalhada ou revisão de valores, estamos à disposição.`;
      default:
        return "";
    }
  };

  // Salvar dados do lead no localStorage
  const saveLeadDataToStorage = (data: LeadData) => {
    if (typeof window === "undefined" || typeof localStorage === "undefined") {
      return;
    }

    try {
      localStorage.setItem(LEAD_DATA_STORAGE_KEY, JSON.stringify(data));
    } catch (error) {
      if (process.env.NODE_ENV === "development") {
        console.warn("Erro ao salvar dados do lead no localStorage:", error);
      }
    }
  };

  // Processar resposta do usuário
  const handleSubmit = async () => {
    if (!inputValue.trim()) return;

    switch (currentStep) {
      case "greeting":
      case "asking_name": {
        const name = inputValue.trim();
        // Validação: nome mínimo 2 caracteres, máximo 50
        if (name.length < 2 || name.length > 50) {
          return;
        }
        const updatedData = { ...leadData, name };
        setLeadData(updatedData);
        saveLeadDataToStorage(updatedData);
        setInputValue("");
        setCurrentStep("asking_area");
        break;
      }

      case "asking_context": {
        const context = inputValue.trim();
        // Validação: mínimo 10 caracteres, máximo 300
        if (context.length < 10) {
          return;
        }
        if (context.length > 300) {
          setInputValue(context.substring(0, 300));
          return;
        }
        const updatedData = { ...leadData, context };
        setLeadData(updatedData);
        saveLeadDataToStorage(updatedData);
        setInputValue("");
        setCurrentStep("asking_intention");
        break;
      }

      case "asking_custom_doubt": {
        const customDoubt = inputValue.trim();
        if (customDoubt.length < 10) {
          return; // Mínimo 10 caracteres
        }
        if (customDoubt.length > 500) {
          setInputValue(customDoubt.substring(0, 500));
          return;
        }
        // Salvar dúvida personalizada no contexto
        const updatedData = {
          ...leadData,
          context: customDoubt,
          intention: "doubt" as const,
        };
        setLeadData(updatedData);
        saveLeadDataToStorage(updatedData);
        setInputValue("");
        setCurrentStep("custom_doubt_collected");
        // Enviar dados com a dúvida personalizada
        sendLeadData();
        break;
      }

      case "collecting_data_after_link":
      case "collecting_appointment_data": {
        if (!leadData.email) {
          // Coletar email
          const email = inputValue.trim().toLowerCase();
          if (!isValidEmail(email)) {
            return; // Email inválido
          }
          const updatedData = { ...leadData, email };
          setLeadData(updatedData);
          saveLeadDataToStorage(updatedData);
          setInputValue("");
          setCurrentStep("collecting_appointment_data");
          return;
        }

        if (!leadData.phone) {
          // Coletar telefone
          const phone = inputValue.trim();
          if (!isValidPhone(phone)) {
            return; // Telefone inválido
          }
          const updatedData = { ...leadData, phone };
          setLeadData(updatedData);
          saveLeadDataToStorage(updatedData);
          setInputValue("");
          setCurrentStep("collecting_appointment_data");
          return;
        }
        break;
      }

      default:
        break;
    }
  };

  // Lidar com seleção de área
  const handleAreaSelect = (area: string, subArea?: string) => {
    const updatedData = { ...leadData, area, subArea };
    setLeadData(updatedData);
    saveLeadDataToStorage(updatedData);

    // Se for demissão injusta, perguntar situação
    if (subArea === "demissao-injusta") {
      setCurrentStep("asking_situation");
    } else {
      setCurrentStep("asking_context");
    }
  };

  // Lidar com seleção de situação (demissão)
  const handleSituationSelect = (situation: string) => {
    const updatedData = { ...leadData, situation };
    setLeadData(updatedData);
    saveLeadDataToStorage(updatedData);

    if (situation === "ja-fui-demitido") {
      // Perguntar tipo de demissão
      setCurrentStep("asking_situation");
    } else {
      setCurrentStep("asking_context");
    }
  };

  // Lidar com seleção de tipo de demissão
  const handleDismissalTypeSelect = (type: string) => {
    const updatedData = {
      ...leadData,
      situation: `${leadData.situation}-${type}`,
    };
    setLeadData(updatedData);
    saveLeadDataToStorage(updatedData);
    setCurrentStep("asking_context");
  };

  // Lidar com intenção (bifurcação)
  const handleIntentionSelect = (intention: "appointment" | "doubt") => {
    const abGroup = getABTestGroup();
    const updatedData = {
      ...leadData,
      intention,
      abTestGroup: abGroup,
      linkShownBefore: abGroup === "A" && intention === "appointment",
    };
    setLeadData(updatedData);
    saveLeadDataToStorage(updatedData);

    if (intention === "appointment") {
      if (abGroup === "A") {
        // Grupo A: mostrar link antes
        setCurrentStep("showing_appointment_link_early");
      } else {
        // Grupo B: coletar dados primeiro
        setCurrentStep("collecting_appointment_data");
      }
    } else {
      // Fluxo de dúvida
      setCurrentStep("doubt_flow");
    }
  };

  // Lidar com clique no link de agendamento
  const handleLinkClick = () => {
    linkClickedRef.current = true;
    const updatedData = { ...leadData, linkClicked: true };
    setLeadData(updatedData);
    saveLeadDataToStorage(updatedData);

    // Se for Grupo A, após clicar no link, coletar dados
    if (
      leadData.abTestGroup === "A" &&
      currentStep === "showing_appointment_link_early"
    ) {
      setCurrentStep("collecting_data_after_link");
    }
  };

  // Lidar com seleção de tipo de atendimento
  const handleAppointmentTypeSelect = (type: "online" | "presencial") => {
    const updatedData = { ...leadData, appointmentType: type };
    setLeadData(updatedData);
    saveLeadDataToStorage(updatedData);
  };

  // Lidar com seleção de período
  const handlePeriodSelect = (period: "manha" | "tarde" | "noite") => {
    const updatedData = { ...leadData, appointmentPeriod: period };
    setLeadData(updatedData);
    saveLeadDataToStorage(updatedData);

    // Se for Grupo B, mostrar link agora
    if (leadData.abTestGroup === "B") {
      setCurrentStep("showing_appointment_link_late");
    } else {
      // Grupo A já mostrou o link, apenas completar
      const finalData = { ...updatedData, leadStatus: "qualified" as const };
      setLeadData(finalData);
      saveLeadDataToStorage(finalData);
      setCurrentStep("appointment_complete");
      sendLeadData();
    }
  };

  // Após mostrar link no Grupo B, completar
  const handleLinkShownLate = () => {
    const updatedData = { ...leadData, leadStatus: "qualified" as const };
    setLeadData(updatedData);
    saveLeadDataToStorage(updatedData);
    setCurrentStep("appointment_complete");
    sendLeadData();
  };

  // Lidar com resposta de dúvida
  const handleDoubtResponse = (wantsAppointment: boolean) => {
    if (wantsAppointment) {
      const abGroup = getABTestGroup();
      const updatedData = {
        ...leadData,
        intention: "appointment" as const,
        leadStatus: "qualified" as const,
        abTestGroup: abGroup,
        linkShownBefore: abGroup === "A",
      };
      setLeadData(updatedData);
      saveLeadDataToStorage(updatedData);

      if (abGroup === "A") {
        setCurrentStep("showing_appointment_link_early");
      } else {
        setCurrentStep("collecting_appointment_data");
      }
    } else {
      const updatedData = { ...leadData, leadStatus: "warm" as const };
      setLeadData(updatedData);
      saveLeadDataToStorage(updatedData);
      setCurrentStep("conversation_complete");
      sendLeadData();
    }
  };

  // Voltar ao menu de tipos de direito
  const handleBackToMenu = () => {
    setCurrentStep("asking_area");
    // Limpar dados de contexto e área para permitir nova seleção
    setLeadData((prev) => ({
      ...prev,
      area: "",
      subArea: undefined,
      situation: undefined,
      context: "",
    }));
  };

  // Fazer uma pergunta personalizada
  const handleAskCustomDoubt = () => {
    setCurrentStep("asking_custom_doubt");
  };

  // Verificar se precisa de input
  const needsInput =
    currentStep === "asking_name" ||
    currentStep === "greeting" ||
    currentStep === "asking_context" ||
    currentStep === "asking_custom_doubt" ||
    currentStep === "collecting_data_after_link" ||
    (currentStep === "collecting_appointment_data" &&
      (!leadData.email || !leadData.phone));

  // Verificar se precisa mostrar botões de área
  const needsAreaButtons =
    currentStep === "asking_area" || currentStep === "name_received";

  // Verificar se precisa mostrar botões de situação
  const needsSituationButtons =
    currentStep === "area_selected" && leadData.subArea === "demissao-injusta";

  // Verificar se precisa mostrar botões de tipo de demissão
  const needsDismissalTypeButtons =
    currentStep === "asking_situation" &&
    leadData.situation === "ja-fui-demitido";

  // Verificar se precisa mostrar botões de intenção
  const needsIntentionButtons =
    currentStep === "asking_intention" || currentStep === "context_received";

  // Verificar se precisa mostrar link de agendamento
  const needsAppointmentLink =
    currentStep === "showing_appointment_link_early" ||
    currentStep === "showing_appointment_link_late";

  // Verificar se precisa mostrar botões de tipo de atendimento
  const needsAppointmentTypeButtons =
    currentStep === "collecting_appointment_data" &&
    leadData.email &&
    leadData.phone &&
    !leadData.appointmentType;

  // Verificar se precisa mostrar botões de período
  const needsPeriodButtons =
    currentStep === "collecting_appointment_data" &&
    leadData.email &&
    leadData.phone &&
    leadData.appointmentType &&
    !leadData.appointmentPeriod;

  // Verificar se precisa mostrar ações após resposta de dúvida (voltar ao menu, fazer pergunta, agendar)
  const needsDoubtActions = currentStep === "doubt_flow";

  // Verificar se precisa mostrar oferta de agendamento após dúvida
  const needsDoubtOffering = currentStep === "doubt_answered";

  // Verificar se está em estado final
  const isFinalState =
    currentStep === "appointment_complete" ||
    currentStep === "conversation_complete" ||
    currentStep === "custom_doubt_collected";

  // Função para abrir manualmente
  const handleManualOpen = () => {
    setIsOpen(true);
  };

  // Função para fechar e resetar
  const handleClose = () => {
    setIsOpen(false);
    setTimeout(() => {
      setCurrentStep("greeting");
      setLeadData({
        name: "",
        email: "",
        phone: "",
        area: "",
        context: "",
        intention: "appointment",
        leadStatus: "cold",
        tags: [],
      });
      setInputValue("");
      linkClickedRef.current = false;
    }, 500);
  };

  return (
    <>
      {/* Ícone flutuante */}
      <AnimatePresence>
        {isVisible && (
          <motion.div
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            className="fixed bottom-6 right-6 z-50"
          >
            <button
              onClick={handleManualOpen}
              className="bg-primary hover:bg-primary-dark text-white rounded-full p-2 shadow-2xl transition-all hover:scale-110 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 overflow-hidden"
              aria-label="Abrir secretária virtual"
            >
              <Image
                src={SECRETARY_IMAGE}
                alt="Assistente Virtual"
                width={48}
                height={48}
                className="w-12 h-12 object-cover rounded-full"
                priority
                unoptimized
                onError={(e) => {
                  const target = e.target as HTMLImageElement;
                  target.style.display = "none";
                }}
              />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Popup da conversa */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.9 }}
            className="fixed bottom-24 right-6 z-50 w-80 sm:w-96 bg-white rounded-lg shadow-2xl border border-gray-200 overflow-hidden"
          >
            {/* Header */}
            <div className="bg-primary text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center overflow-hidden">
                  <Image
                    src={SECRETARY_IMAGE}
                    alt="Assistente Virtual"
                    width={40}
                    height={40}
                    className="w-full h-full object-cover rounded-full"
                    priority
                    unoptimized
                  />
                </div>
                <div>
                  <p className="font-semibold">Secretária Virtual</p>
                  <p className="text-xs text-white/80">Online</p>
                </div>
              </div>
              <button
                onClick={handleClose}
                className="text-white hover:bg-white/20 rounded-full p-1 transition-colors"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mensagens */}
            <div className="p-4 h-64 overflow-y-auto bg-gray-50">
              <div className="space-y-3">
                {/* Mensagem da secretária */}
                <div className="flex items-start gap-2">
                  <div className="w-10 h-10 bg-primary rounded-full flex items-center justify-center flex-shrink-0 shadow-md overflow-hidden">
                    <Image
                      src={SECRETARY_IMAGE}
                      alt="Assistente Virtual"
                      width={40}
                      height={40}
                      className="w-full h-full object-cover rounded-full"
                      unoptimized
                    />
                  </div>
                  <div className="bg-white rounded-lg p-3 shadow-sm max-w-[80%]">
                    <p className="text-sm text-gray-800 whitespace-pre-line">
                      {getMessage()}
                    </p>
                  </div>
                </div>

                {/* Mostrar link de agendamento se aplicável */}
                {needsAppointmentLink && (
                  <div className="flex items-start gap-2">
                    <div className="w-10 h-10 bg-primary rounded-full flex items-center justify-center flex-shrink-0 shadow-md overflow-hidden">
                      <Image
                        src={SECRETARY_IMAGE}
                        alt="Assistente Virtual"
                        width={40}
                        height={40}
                        className="w-full h-full object-cover rounded-full"
                        unoptimized
                      />
                    </div>
                    <div className="bg-white rounded-lg p-3 shadow-sm max-w-[80%]">
                      <a
                        href={APPOINTMENT_LINK}
                        onClick={handleLinkClick}
                        className="text-sm text-primary hover:underline break-all font-medium"
                      >
                        {APPOINTMENT_LINK}
                      </a>
                      <p className="text-xs text-gray-500 mt-1">
                        Clique no link para abrir o agendamento em nova aba
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Input ou Botões */}
            <div className="p-4 bg-white border-t border-gray-200">
              {needsInput && (
                <div className="flex gap-2">
                  <input
                    ref={inputRef}
                    type={
                      currentStep === "collecting_data_after_link" ||
                      (currentStep === "collecting_appointment_data" &&
                        !leadData.email)
                        ? "email"
                        : currentStep === "collecting_appointment_data" &&
                            !leadData.phone
                          ? "tel"
                          : "text"
                    }
                    value={inputValue}
                    onChange={(e) => {
                      const value = e.target.value;
                      // Limitar contexto a 300 caracteres e dúvida personalizada a 500
                      if (
                        currentStep === "asking_context" &&
                        value.length > 300
                      ) {
                        return;
                      }
                      if (
                        currentStep === "asking_custom_doubt" &&
                        value.length > 500
                      ) {
                        return;
                      }
                      setInputValue(value);
                    }}
                    onKeyPress={(e) => {
                      if (
                        e.key === "Enter" &&
                        !isLoading &&
                        inputValue.trim()
                      ) {
                        handleSubmit();
                      }
                    }}
                    placeholder={
                      currentStep === "asking_context"
                        ? "Digite brevemente o que aconteceu (máx. 300 caracteres)..."
                        : currentStep === "asking_custom_doubt"
                          ? "Digite sua dúvida específica (máx. 500 caracteres)..."
                          : currentStep === "collecting_data_after_link" ||
                              (currentStep === "collecting_appointment_data" &&
                                !leadData.email)
                            ? "Digite seu e-mail..."
                            : currentStep === "collecting_appointment_data" &&
                                !leadData.phone
                              ? "Digite seu telefone com DDD..."
                              : "Digite seu nome..."
                    }
                    maxLength={
                      currentStep === "asking_context"
                        ? 300
                        : currentStep === "asking_custom_doubt"
                          ? 500
                          : undefined
                    }
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm"
                    disabled={isLoading}
                  />
                  <button
                    onClick={handleSubmit}
                    disabled={!inputValue.trim() || isLoading}
                    className="bg-primary hover:bg-primary-dark text-white px-4 py-2 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                  >
                    {isLoading ? (
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </button>
                </div>
              )}

              {/* Botões de área */}
              {needsAreaButtons && (
                <div className="grid grid-cols-2 gap-2">
                  {AREA_OPTIONS.map((option) => (
                    <button
                      key={option.label}
                      onClick={() =>
                        handleAreaSelect(option.area, option.subArea)
                      }
                      className="bg-primary hover:bg-primary-dark text-white px-3 py-2 rounded-lg transition-colors text-sm font-medium text-center"
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Botões de situação (demissão) */}
              {needsSituationButtons && (
                <div className="flex flex-col gap-2">
                  {DISMISSAL_SITUATIONS.map((situation) => (
                    <button
                      key={situation.value}
                      onClick={() => handleSituationSelect(situation.value)}
                      className="bg-primary hover:bg-primary-dark text-white px-4 py-2 rounded-lg transition-colors font-medium text-center"
                    >
                      {situation.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Botões de tipo de demissão */}
              {needsDismissalTypeButtons && (
                <div className="grid grid-cols-2 gap-2">
                  {DISMISSAL_TYPES.map((type) => (
                    <button
                      key={type.value}
                      onClick={() => handleDismissalTypeSelect(type.value)}
                      className="bg-primary hover:bg-primary-dark text-white px-3 py-2 rounded-lg transition-colors text-sm font-medium text-center"
                    >
                      {type.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Botões de intenção (bifurcação) */}
              {needsIntentionButtons && (
                <div className="flex flex-col gap-2">
                  <button
                    onClick={() => handleIntentionSelect("appointment")}
                    className="bg-primary hover:bg-primary-dark text-white px-4 py-2 rounded-lg transition-colors font-medium flex items-center justify-center gap-2"
                  >
                    <span>🗓️</span> Agendar uma conversa com a Dra.
                  </button>
                  <button
                    onClick={() => handleIntentionSelect("doubt")}
                    className="bg-gray-200 hover:bg-gray-300 text-gray-800 px-4 py-2 rounded-lg transition-colors font-medium flex items-center justify-center gap-2"
                  >
                    <span>❓</span> Tirar uma dúvida rápida agora
                  </button>
                </div>
              )}

              {/* Botões de tipo de atendimento */}
              {needsAppointmentTypeButtons && (
                <div className="flex gap-2">
                  <button
                    onClick={() => handleAppointmentTypeSelect("online")}
                    className="flex-1 bg-primary hover:bg-primary-dark text-white px-4 py-2 rounded-lg transition-colors font-medium"
                  >
                    Online
                  </button>
                  <button
                    onClick={() => handleAppointmentTypeSelect("presencial")}
                    className="flex-1 bg-gray-200 hover:bg-gray-300 text-gray-800 px-4 py-2 rounded-lg transition-colors font-medium"
                  >
                    Presencial
                  </button>
                </div>
              )}

              {/* Botões de período */}
              {needsPeriodButtons && (
                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => handlePeriodSelect("manha")}
                    className="bg-primary hover:bg-primary-dark text-white px-3 py-2 rounded-lg transition-colors text-sm font-medium"
                  >
                    Manhã
                  </button>
                  <button
                    onClick={() => handlePeriodSelect("tarde")}
                    className="bg-primary hover:bg-primary-dark text-white px-3 py-2 rounded-lg transition-colors text-sm font-medium"
                  >
                    Tarde
                  </button>
                  <button
                    onClick={() => handlePeriodSelect("noite")}
                    className="bg-primary hover:bg-primary-dark text-white px-3 py-2 rounded-lg transition-colors text-sm font-medium"
                  >
                    Noite
                  </button>
                </div>
              )}

              {/* Botão para continuar após link (Grupo B) */}
              {currentStep === "showing_appointment_link_late" && (
                <button
                  onClick={handleLinkShownLate}
                  className="w-full bg-primary hover:bg-primary-dark text-white px-4 py-2 rounded-lg transition-colors font-medium"
                >
                  Continuar
                </button>
              )}

              {/* Botão para continuar após link (Grupo A) */}
              {currentStep === "showing_appointment_link_early" && (
                <button
                  onClick={() => setCurrentStep("collecting_data_after_link")}
                  className="w-full bg-primary hover:bg-primary-dark text-white px-4 py-2 rounded-lg transition-colors font-medium"
                >
                  Continuar
                </button>
              )}

              {/* Ações após resposta automática de dúvida */}
              {needsDoubtActions && (
                <div className="flex flex-col gap-2">
                  <button
                    onClick={() => handleDoubtResponse(true)}
                    className="w-full bg-primary hover:bg-primary-dark text-white px-4 py-2 rounded-lg transition-colors font-medium flex items-center justify-center gap-2"
                  >
                    <span>🗓️</span> Quero agendar uma consulta
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={handleBackToMenu}
                      className="bg-gray-200 hover:bg-gray-300 text-gray-800 px-4 py-2 rounded-lg transition-colors font-medium text-sm flex items-center justify-center gap-1"
                    >
                      <span>←</span> Voltar ao menu
                    </button>
                    <button
                      onClick={handleAskCustomDoubt}
                      className="bg-gray-200 hover:bg-gray-300 text-gray-800 px-4 py-2 rounded-lg transition-colors font-medium text-sm flex items-center justify-center gap-1"
                    >
                      <span>💬</span> Fazer uma pergunta
                    </button>
                  </div>
                </div>
              )}

              {/* Oferta de agendamento após dúvida (manter para compatibilidade) */}
              {needsDoubtOffering && (
                <div className="flex gap-2">
                  <button
                    onClick={() => handleDoubtResponse(true)}
                    className="flex-1 bg-primary hover:bg-primary-dark text-white px-4 py-2 rounded-lg transition-colors font-medium"
                  >
                    Sim, quero agendar
                  </button>
                  <button
                    onClick={() => handleDoubtResponse(false)}
                    className="flex-1 bg-gray-200 hover:bg-gray-300 text-gray-800 px-4 py-2 rounded-lg transition-colors font-medium"
                  >
                    Não, só queria entender mesmo
                  </button>
                </div>
              )}

              {/* Estado final */}
              {isFinalState && (
                <button
                  onClick={handleClose}
                  className="w-full bg-primary hover:bg-primary-dark text-white px-4 py-2 rounded-lg transition-colors font-medium"
                >
                  Fechar
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
