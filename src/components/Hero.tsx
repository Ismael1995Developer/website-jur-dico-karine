"use client";

import { useState, useEffect, type ReactElement } from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import ExperienceDisplay from "./ExperienceDisplay";
import {
  AgendarConsultaButton,
  NossosServicosButton,
} from "@/components/ui/buttons";
import { useUserLocation } from "@/hooks/useUserLocation";
import { useUserBehavior } from "@/hooks/useUserBehavior";
import { cidadesData } from "@/data/cidades";
import { getServiceById } from "@/data/services";

export default function Hero() {
  const location = useUserLocation();
  const { getMostVisitedServices, hasData } = useUserBehavior();

  // POLÍTICA DE ATENDIMENTO:
  // - Apenas Brasil: atendimento presencial (RS) ou remoto (outros estados)
  // - Outros países: apenas atendimento remoto/online
  const isBrasil =
    location.country === "BR" ||
    location.country === "Brasil" ||
    location.country === "Brazil";
  const isRioGrandeDoSul =
    location.state === "RS" || location.region === "Rio Grande do Sul";
  const isOutroEstadoBrasil = isBrasil && !isRioGrandeDoSul;
  const isOutroPais = !isBrasil;

  // Verificar se atendemos a cidade do usuário (apenas se for Brasil e RS)
  const cidadeSlug =
    isBrasil && isRioGrandeDoSul
      ? Object.keys(cidadesData).find((slug) => {
          const cidade = cidadesData[slug as keyof typeof cidadesData];
          return (
            cidade.nome.toLowerCase() === location.city.toLowerCase() ||
            cidade.nomeCompleto
              .toLowerCase()
              .includes(location.city.toLowerCase())
          );
        })
      : null;

  const cidadeAtendida = cidadeSlug
    ? cidadesData[cidadeSlug as keyof typeof cidadesData]
    : null;

  // Obter serviços mais visitados para personalização
  const mostVisited = hasData ? getMostVisitedServices(1) : [];
  const primaryService =
    mostVisited.length > 0 ? getServiceById(mostVisited[0].serviceId) : null;

  // Variações dinâmicas do título "Defendendo seus Direitos"
  const getTitleVariations = () => {
    const variations = [
      {
        line2: "Defendendo seus",
        line3: "Direitos",
        line4: "com Excelência e Resultados",
      },
      {
        line2: "Protegendo seus",
        line3: "Direitos",
        line4: "com Dedicação e Ética",
      },
      {
        line2: "Garantindo seus",
        line3: "Direitos",
        line4: "com Experiência e Compromisso",
      },
      {
        line2: "Lutando pelos seus",
        line3: "Direitos",
        line4: "com Determinação e Resultados",
      },
      {
        line2: "Assegurando seus",
        line3: "Direitos",
        line4: "com Profissionalismo e Excelência",
      },
    ];

    // Se o usuário visitou algum serviço, escolher variação baseada no serviço
    if (primaryService) {
      const serviceId = primaryService.id.toLowerCase();

      // Variações específicas por área
      if (serviceId.includes("penal") || serviceId.includes("criminal")) {
        return [
          {
            line2: "Defendendo seus",
            line3: "Direitos",
            line4: "com Estratégia e Experiência",
          },
          {
            line2: "Protegendo sua",
            line3: "Liberdade",
            line4: "com Dedicação e Ética",
          },
          {
            line2: "Garantindo sua",
            line3: "Defesa",
            line4: "com Compromisso e Resultados",
          },
        ];
      }

      if (serviceId.includes("trabalho") || serviceId.includes("trabalhista")) {
        return [
          {
            line2: "Defendendo seus",
            line3: "Direitos Trabalhistas",
            line4: "com Experiência e Resultados",
          },
          {
            line2: "Garantindo suas",
            line3: "Verbas Rescisórias",
            line4: "com Dedicação e Excelência",
          },
          {
            line2: "Protegendo seus",
            line3: "Direitos no Trabalho",
            line4: "com Compromisso e Ética",
          },
        ];
      }

      if (
        serviceId.includes("previdenciario") ||
        serviceId.includes("previdenciário")
      ) {
        return [
          {
            line2: "Garantindo seus",
            line3: "Benefícios",
            line4: "com Experiência e Resultados",
          },
          {
            line2: "Defendendo sua",
            line3: "Aposentadoria",
            line4: "com Dedicação e Excelência",
          },
          {
            line2: "Assegurando seus",
            line3: "Direitos Previdenciários",
            line4: "com Compromisso e Ética",
          },
        ];
      }

      if (serviceId.includes("familia") || serviceId.includes("família")) {
        return [
          {
            line2: "Protegendo sua",
            line3: "Família",
            line4: "com Sensibilidade e Experiência",
          },
          {
            line2: "Defendendo seus",
            line3: "Direitos Familiares",
            line4: "com Dedicação e Resultados",
          },
          {
            line2: "Garantindo o melhor",
            line3: "para sua Família",
            line4: "com Compromisso e Ética",
          },
        ];
      }

      if (serviceId.includes("civel") || serviceId.includes("civil")) {
        return [
          {
            line2: "Defendendo seus",
            line3: "Direitos Civis",
            line4: "com Experiência e Resultados",
          },
          {
            line2: "Garantindo sua",
            line3: "Indenização",
            line4: "com Dedicação e Excelência",
          },
          {
            line2: "Protegendo seus",
            line3: "Interesses",
            line4: "com Compromisso e Ética",
          },
        ];
      }

      if (serviceId.includes("empresarial")) {
        return [
          {
            line2: "Protegendo seu",
            line3: "Negócio",
            line4: "com Experiência e Resultados",
          },
          {
            line2: "Defendendo sua",
            line3: "Empresa",
            line4: "com Dedicação e Excelência",
          },
          {
            line2: "Garantindo o crescimento",
            line3: "do seu Negócio",
            line4: "com Compromisso e Ética",
          },
        ];
      }
    }

    return variations;
  };

  // Selecionar variação do título baseada em comportamento ou aleatória
  const titleVariations = getTitleVariations();

  // Usar estado para garantir que a seleção aleatória só aconteça no cliente
  const [titleIndex, setTitleIndex] = useState<number | null>(null);

  useEffect(() => {
    // Só selecionar índice aleatório no cliente após hidratação
    if (hasData && primaryService) {
      setTitleIndex(0); // Usar primeira variação específica se houver serviço visitado
    } else {
      setTitleIndex(Math.floor(Math.random() * titleVariations.length)); // Aleatória se não houver
    }
  }, [hasData, primaryService, titleVariations.length]);

  // Usar índice 0 como fallback durante SSR para evitar hydration mismatch
  const selectedTitle = titleVariations[titleIndex ?? 0];

  // Título dinâmico mais persuasivo baseado em localização (apenas Brasil)
  const getDynamicTitle = () => {
    // Se for outro país, não mostrar título específico de localização
    if (isOutroPais) {
      return {
        line1: "",
        ...selectedTitle,
      };
    }

    // Se tem cidade atendida (RS)
    if (cidadeAtendida) {
      return {
        line1: `Advogada Trabalhista em ${cidadeAtendida.nome}`,
        ...selectedTitle,
      };
    }

    // Se for Rio Grande do Sul (mas cidade não identificada)
    if (isRioGrandeDoSul) {
      return {
        line1: "Advogada Trabalhista no Rio Grande do Sul",
        ...selectedTitle,
      };
    }

    // Se for outro estado do Brasil
    if (isOutroEstadoBrasil) {
      const estadoDestino = location.region?.trim() || location.state?.trim();

      return {
        line1: estadoDestino
          ? `Atendimento Jurídico Online em ${estadoDestino}`
          : "Atendimento Jurídico Online para Todo o Brasil",
        ...selectedTitle,
      };
    }

    // Fallback genérico
    return {
      line1: "",
      ...selectedTitle,
    };
  };

  const title = getDynamicTitle();

  // Descrições personalizadas por área de interesse
  const getServiceBasedDescription = () => {
    if (!primaryService) return null;

    const serviceId = primaryService.id.toLowerCase();

    // Criar hash determinístico baseado no serviceId para sempre retornar a mesma descrição
    // Isso garante que servidor e cliente gerem o mesmo índice
    let hash = 0;
    for (let i = 0; i < serviceId.length; i++) {
      hash = (hash << 5) - hash + serviceId.charCodeAt(i);
      hash = hash & hash; // Convert to 32bit integer
    }
    const descriptionIndex = Math.abs(hash);
    const serviceDescriptions: Record<string, string[]> = {
      // Direito Penal/Criminal
      penal: [
        `Defesa criminal especializada com vasta experiência em processos penais, inquéritos policiais e execução penal. Atuamos em todas as fases do processo, desde a investigação até a execução da pena, sempre garantindo seus direitos fundamentais com estratégia e dedicação.`,
        `Proteção jurídica completa em Direito Penal. Especializada em defesa criminal, habeas corpus, medidas protetivas e execução penal. Nossa experiência garante uma defesa eficaz e estratégica em todas as etapas do processo.`,
        `Defesa criminal de alta qualidade com foco em resultados. Atuamos em inquéritos, processos criminais e execução penal, sempre priorizando seus direitos e liberdade com ética e profissionalismo.`,
      ],
      criminal: [
        `Defesa criminal especializada com vasta experiência em processos penais, inquéritos policiais e execução penal. Atuamos em todas as fases do processo, desde a investigação até a execução da pena, sempre garantindo seus direitos fundamentais com estratégia e dedicação.`,
        `Proteção jurídica completa em Direito Penal. Especializada em defesa criminal, habeas corpus, medidas protetivas e execução penal. Nossa experiência garante uma defesa eficaz e estratégica em todas as etapas do processo.`,
      ],
      // Direito Trabalhista
      trabalho: [
        `Especializada em Direito do Trabalho com mais de 4 anos de experiência. Atuamos em rescisões contratuais, cálculo de verbas rescisórias, acidentes de trabalho, assédio moral e sexual, além de questões relacionadas ao FGTS e direitos previdenciários. Defendemos seus direitos trabalhistas com dedicação e resultados comprovados.`,
        `Proteção completa dos seus direitos trabalhistas. Especializada em rescisões, verbas rescisórias, acidentes de trabalho e assédio. Nossa experiência garante que você receba todos os direitos devidos com agilidade e eficiência.`,
        `Defesa trabalhista especializada com foco em resultados. Atuamos em casos de rescisão, verbas rescisórias, horas extras, FGTS e acidentes de trabalho. Garantimos que seus direitos sejam respeitados e que você receba tudo o que tem direito.`,
      ],
      trabalhista: [
        `Especializada em Direito do Trabalho com mais de 4 anos de experiência. Atuamos em rescisões contratuais, cálculo de verbas rescisórias, acidentes de trabalho, assédio moral e sexual, além de questões relacionadas ao FGTS e direitos previdenciários. Defendemos seus direitos trabalhistas com dedicação e resultados comprovados.`,
      ],
      // Direito Previdenciário
      previdenciario: [
        `Especializada em Direito Previdenciário com ampla experiência em ações contra o INSS. Atuamos em casos de aposentadoria, auxílios, benefícios assistenciais (BPC/LOAS) e revisões. Garantimos que você receba todos os benefícios previdenciários a que tem direito com agilidade e eficiência.`,
        `Proteção dos seus direitos previdenciários. Especializada em aposentadoria, auxílio-doença, BPC/LOAS e ações contra o INSS. Nossa experiência garante que você receba todos os benefícios devidos com resultados comprovados.`,
        `Defesa previdenciária especializada com foco em resultados. Atuamos em aposentadorias, auxílios, pensões e revisões de benefícios. Garantimos que seus direitos previdenciários sejam respeitados e que você receba tudo o que tem direito junto ao INSS.`,
      ],
      previdenciário: [
        `Especializada em Direito Previdenciário com ampla experiência em ações contra o INSS. Atuamos em casos de aposentadoria, auxílios, benefícios assistenciais (BPC/LOAS) e revisões. Garantimos que você receba todos os benefícios previdenciários a que tem direito com agilidade e eficiência.`,
      ],
      // Direito de Família
      familia: [
        `Especializada em Direito de Família com sensibilidade e experiência. Atuamos em divórcios, guarda de filhos, pensão alimentícia, regulamentação de visitas e partilha de bens. Priorizamos sempre o bem-estar da família com soluções eficazes e humanizadas.`,
        `Proteção dos interesses da sua família. Especializada em divórcios, guarda, pensão alimentícia e partilha de bens. Nossa experiência garante soluções eficazes que priorizam o bem-estar de todos os envolvidos.`,
        `Defesa familiar especializada com sensibilidade e resultados. Atuamos em divórcios, guarda de filhos, pensão alimentícia e regulamentação de visitas. Garantimos soluções que protegem sua família e seus interesses.`,
      ],
      família: [
        `Especializada em Direito de Família com sensibilidade e experiência. Atuamos em divórcios, guarda de filhos, pensão alimentícia, regulamentação de visitas e partilha de bens. Priorizamos sempre o bem-estar da família com soluções eficazes e humanizadas.`,
      ],
      // Direito Civil
      civel: [
        `Especializada em Direito Civil com vasta experiência em indenizações, cobrança de dívidas, negativação indevida e responsabilidade civil. Atuamos para garantir que você receba indenizações justas e tenha seus direitos civis protegidos com eficiência e resultados.`,
        `Proteção dos seus direitos civis. Especializada em indenizações, cobrança de dívidas e negativação indevida. Nossa experiência garante que você receba indenizações justas e tenha seus direitos respeitados.`,
        `Defesa civil especializada com foco em resultados. Atuamos em indenizações, cobrança de dívidas e negativação indevida. Garantimos que seus direitos civis sejam protegidos e que você receba tudo o que tem direito.`,
      ],
      civil: [
        `Especializada em Direito Civil com vasta experiência em indenizações, cobrança de dívidas, negativação indevida e responsabilidade civil. Atuamos para garantir que você receba indenizações justas e tenha seus direitos civis protegidos com eficiência e resultados.`,
      ],
      // Direito Empresarial
      empresarial: [
        `Especializada em Direito Empresarial oferecendo consultoria completa para empresas de todos os portes. Atuamos em questões societárias, contratos empresariais, recuperação judicial, propriedade intelectual e compliance. Soluções eficazes para o crescimento e proteção do seu negócio.`,
        `Proteção jurídica completa para sua empresa. Especializada em contratos empresariais, sociedades, recuperação judicial e compliance. Nossa experiência garante soluções eficazes que protegem e fazem crescer seu negócio.`,
        `Consultoria empresarial especializada com foco em resultados. Atuamos em contratos, sociedades, recuperação judicial e propriedade intelectual. Garantimos que sua empresa tenha a proteção jurídica necessária para crescer com segurança.`,
      ],
    };

    // Buscar descrições específicas para o serviço
    for (const [key, descriptions] of Object.entries(serviceDescriptions)) {
      if (serviceId.includes(key)) {
        // Usar índice determinístico baseado no hash do serviceId
        // Isso garante que servidor e cliente sempre retornem a mesma descrição
        const descIndex = descriptionIndex % descriptions.length;
        return descriptions[descIndex];
      }
    }

    return null;
  };

  // Descrição dinâmica mais persuasiva baseada em localização e comportamento
  const getDynamicDescription = () => {
    // Tentar obter descrição baseada no serviço visitado
    const serviceDescription = getServiceBasedDescription();

    // Se for outro país, apenas mencionar atendimento online
    if (isOutroPais) {
      if (serviceDescription) {
        return `${serviceDescription} Atendimento online para todo o Brasil. Consultas por videoconferência com a mesma qualidade do atendimento presencial.`;
      }

      let baseDescription =
        "Atuação especializada em Direito do Trabalho, Cível e Previdenciário. ";

      if (primaryService) {
        baseDescription += `Especialista em ${primaryService.title} com `;
      }

      baseDescription +=
        "atendimento online para todo o Brasil. Consultas por videoconferência com a mesma qualidade do atendimento presencial.";
      return baseDescription;
    }

    // Se tem cidade atendida (RS) - atendimento presencial
    if (cidadeAtendida) {
      if (serviceDescription) {
        return `${serviceDescription} Atendimento presencial e online em ${cidadeAtendida.nome}. Soluções jurídicas eficazes para você e sua família.`;
      }

      const contexto = cidadeAtendida.contexto.split(".")[0];
      let baseDescription = `${contexto}. `;

      if (primaryService) {
        baseDescription += `Especializada em ${primaryService.title} e outras áreas do Direito. `;
      }

      baseDescription += `Atendimento presencial e online em ${cidadeAtendida.nome}. Soluções jurídicas eficazes para você e sua família.`;
      return baseDescription;
    }
    // Se for Rio Grande do Sul (mas cidade não identificada) - atendimento presencial
    else if (isRioGrandeDoSul) {
      if (serviceDescription) {
        return `${serviceDescription} Atendimento presencial e online em todo o Rio Grande do Sul. Soluções jurídicas eficazes para você e sua família.`;
      }

      let baseDescription =
        "Atuação especializada em Direito do Trabalho, Cível e Previdenciário em todo o Rio Grande do Sul. ";

      if (primaryService) {
        baseDescription += `Com experiência comprovada em ${primaryService.title}, `;
      }

      baseDescription +=
        "oferecemos atendimento presencial e online com soluções jurídicas eficazes para você e sua família.";
      return baseDescription;
    }
    // Se for outro estado do Brasil - apenas remoto
    else if (isOutroEstadoBrasil) {
      if (serviceDescription) {
        return `${serviceDescription} Atendimento online para todo o Brasil. Consultas por videoconferência com a mesma qualidade e dedicação do atendimento presencial.`;
      }

      let baseDescription =
        "Atuação especializada em Direito do Trabalho, Cível e Previdenciário. ";

      if (primaryService) {
        baseDescription += `Especialista em ${primaryService.title} com `;
      }

      baseDescription +=
        "atendimento online para todo o Brasil. Consultas por videoconferência com a mesma qualidade e dedicação do atendimento presencial.";
      return baseDescription;
    }
    // Fallback genérico
    else {
      if (serviceDescription) {
        return `${serviceDescription} Atendimento personalizado e soluções jurídicas eficazes para você e sua família.`;
      }

      let baseDescription =
        "Atuação especializada em Direito do Trabalho, Cível e Previdenciário. ";

      if (primaryService) {
        baseDescription += `Especialista em ${primaryService.title} com `;
      }

      baseDescription +=
        "atendimento personalizado e soluções jurídicas eficazes para você e sua família.";
      return baseDescription;
    }
  };

  // Estatísticas dinâmicas baseadas em comportamento
  const getDynamicStats = () => {
    const stats: Array<{ component?: ReactElement; label?: string }> = [
      {
        component: <ExperienceDisplay variant="hero" key="experience" />,
      },
    ];

    // Se o usuário visitou serviços, personalizar mensagens
    if (hasData && primaryService) {
      stats.push({
        label: `Especialista em ${primaryService.title}`,
      });
      stats.push({
        label: "Resultados Comprovados",
      });
    } else {
      stats.push({
        label: "Atendimento Personalizado",
      });
      stats.push({
        label: "Compromisso com Resultados",
      });
    }

    return stats;
  };

  const dynamicStats = getDynamicStats();
  const getDynamicRatingBadge = () => {
    if (hasData && primaryService) {
      return {
        score: "4.9",
        label: `Especialista em ${primaryService.title}`,
      };
    }

    if (cidadeAtendida || isRioGrandeDoSul) {
      return {
        score: "4.8",
        label: "Atendimento presencial e online",
      };
    }

    if (isOutroEstadoBrasil || isOutroPais) {
      return {
        score: "4.8",
        label: "Atendimento online para todo o Brasil",
      };
    }

    return {
      score: "4.8",
      label: "Atendimento personalizado",
    };
  };
  const ratingBadge = getDynamicRatingBadge();

  return (
    <section
      className="relative text-white py-12 lg:py-24 overflow-hidden min-h-screen lg:min-h-0 flex items-center"
      style={{ backgroundColor: "#8B0000" }}
      aria-label="Seção principal do site"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-16 items-center w-full">
          {/* Conteúdo Principal */}
          <div className="space-y-6 sm:space-y-8">
            {/* Título e Descrição */}
            <div className="space-y-5 sm:space-y-6">
              {cidadeAtendida && (
                <motion.div
                  initial={{ opacity: 0, y: -20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6 }}
                  className="inline-block bg-white/20 backdrop-blur-sm px-4 py-2 rounded-full text-sm font-semibold text-white border border-white/30"
                >
                  📍 Atendemos {cidadeAtendida.nome} e Região
                </motion.div>
              )}

              <h1 className="font-bold text-white drop-shadow-lg">
                {title.line1 && (
                  <span className="block text-xl sm:text-2xl md:text-3xl mb-2 text-white/90 font-semibold">
                    {title.line1}
                  </span>
                )}
                <span className="block text-2xl sm:text-3xl md:text-4xl mb-1">
                  {title.line2}
                </span>
                <span className="block text-white my-3 text-4xl sm:text-5xl md:text-6xl drop-shadow-lg font-extrabold">
                  {title.line3}
                </span>
                {title.line4 && (
                  <span className="block text-2xl sm:text-3xl md:text-4xl mt-1 font-semibold">
                    {title.line4}
                  </span>
                )}
              </h1>

              <p className="text-sm sm:text-base md:text-lg text-white/95 leading-relaxed drop-shadow-md max-w-xl text-left">
                {getDynamicDescription()}
              </p>
            </div>

            {/* Estatísticas - 3 cards em linha sempre */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4 w-full">
              {dynamicStats.map((stat, index) => (
                <motion.div
                  key={index}
                  className={
                    stat.component
                      ? ""
                      : "text-center bg-black/60 backdrop-blur-sm rounded-lg p-3 sm:p-4 border border-white/20 flex items-center justify-center min-h-[75px] sm:min-h-[85px]"
                  }
                  whileHover={{ scale: 1.05 }}
                >
                  {stat.component ? (
                    stat.component
                  ) : (
                    <div className="text-[10px] leading-[1.3] sm:text-sm font-medium text-white drop-shadow-md px-1">
                      {stat.label}
                    </div>
                  )}
                </motion.div>
              ))}
            </div>

            {/* Botões CTA - 2 botões em linha sempre */}
            <div className="flex flex-row gap-3 sm:gap-4 w-full">
              <motion.div
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="flex-1"
              >
                <AgendarConsultaButton
                  variant="primary"
                  size="md"
                  trackingContext="hero"
                  trackingPosition="top"
                  className="w-full text-[12px] sm:text-base py-3.5 sm:py-4 font-bold transition-all uppercase tracking-wide bg-white text-primary-dark hover:bg-white hover:text-primary-dark border border-primary/60"
                />
              </motion.div>
              <motion.div
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="flex-1"
              >
                <NossosServicosButton
                  variant="secondary"
                  size="md"
                  className="w-full text-[12px] sm:text-base py-3.5 sm:py-4 font-bold transition-all uppercase tracking-wide bg-white text-primary-dark hover:bg-white hover:text-primary-dark border border-primary/60"
                />
              </motion.div>
            </div>
          </div>

          {/* Imagem da Dra. Karine */}
          <div className="relative mt-8 lg:mt-0 w-full">
            <motion.div
              className="relative rounded-2xl overflow-hidden shadow-2xl max-w-sm sm:max-w-md mx-auto lg:max-w-full w-full"
              whileHover={{ scale: 1.02 }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              style={{ willChange: "transform" }}
            >
              <Image
                src="/images/foto-karine-home-page.webp"
                alt="Dra. Karine Paulino - Advogada"
                width={1200}
                height={1500}
                className="w-full h-auto object-cover hero-section"
                priority
                fetchPriority="high"
                decoding="async"
                sizes="(max-width: 640px) 100vw, (max-width: 768px) 90vw, (max-width: 1024px) 50vw, 400px"
                quality={95}
              />
              {/* Overlay com informações */}
              <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/95 to-transparent p-4 sm:p-5">
                <div className="text-white">
                  <h2 className="text-lg sm:text-xl font-bold mb-1 text-white drop-shadow-lg">
                    Dra. Karine Paulino
                  </h2>
                  <p className="text-xs sm:text-sm text-white/95 mb-1 drop-shadow-md">
                    OAB/RS 137.760
                  </p>
                  <p className="text-xs sm:text-sm text-white/95 drop-shadow-md">
                    {cidadeAtendida
                      ? `Atuação em ${cidadeAtendida.nome} e Região`
                      : isRioGrandeDoSul
                        ? "Atuação no Rio Grande do Sul"
                        : isOutroEstadoBrasil
                          ? "Atendimento Online para Todo Brasil"
                          : "Atuação em Direito do Trabalho"}
                  </p>
                </div>
              </div>
            </motion.div>

            <motion.div
              className="absolute -top-3 -right-3 sm:-top-4 sm:-right-4 bg-red-800 text-white px-3 sm:px-4 py-1.5 sm:py-2 rounded-full shadow-xl max-w-[190px] text-center"
              whileHover={{ scale: 1.1 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              style={{ willChange: "transform" }}
            >
              <div className="text-[11px] sm:text-sm font-bold leading-tight">
                ⭐ {ratingBadge.score}
              </div>
              <div className="text-[10px] sm:text-xs text-white/90 leading-tight">
                {ratingBadge.label}
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}
