"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Building2, CheckCircle2, Loader2, Video } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import { addDaysToDateKey, formatLongDateBR } from "@/lib/datas";
import { getOrCreateUserId } from "@/lib/behavior-tracker/uuid-manager";
import {
  digitosTelefone,
  formatarTelefone,
  telefoneValido,
} from "@/lib/telefone";
import {
  HORARIO_TEXTO_LONGO,
  agoraEmSaoPaulo,
  diaDaSemana,
  horariosDoDia,
} from "@/config/horario";
import { AREAS_ATENDIMENTO } from "@/data/areas-atendimento";
import { CLASSE_CAMPO, Campo } from "@/components/forms/campos";
import { BotaoWhatsAppCliente } from "@/components/forms/BotaoWhatsAppCliente";

type Modalidade = "presencial" | "online";
type Profissional = { id: number; name: string };
type Erros = Partial<
  Record<
    | "profissional"
    | "data"
    | "horario"
    | "nome"
    | "telefone"
    | "lgpd"
    | "envio",
    string
  >
>;

const DIAS_OFERECIDOS = 15;
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/** Próximos dias úteis com horário disponível (hoje entra se ainda houver). */
function proximosDiasUteis(qtd: number): string[] {
  const dias: string[] = [];
  let atual = agoraEmSaoPaulo().dateKey;
  while (dias.length < qtd) {
    if (horariosDoDia(atual).length > 0) dias.push(atual);
    atual = addDaysToDateKey(atual, 1);
  }
  return dias;
}

function rotuloDia(dateKey: string) {
  const [, m, d] = dateKey.split("-");
  return { semana: SEMANA[diaDaSemana(dateKey)], data: `${d}/${m}` };
}

function dataPorExtenso(dateKey: string): string {
  return formatLongDateBR(dateKey, { year: false });
}

const CHIP =
  "min-h-[48px] rounded-lg border px-3 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary";
const CHIP_ATIVO = "border-primary bg-primary text-neutral-white";
const CHIP_INATIVO =
  "border-gray-300 bg-white text-gray-900 hover:border-primary";

/**
 * Agendamento em uma tela só: área, formato, dia, horário (só os livres de
 * verdade, consultados na API) e contato. Lista enxuta de campos (nome e
 * WhatsApp obrigatórios; descrição opcional) e confirmação com o próximo
 * passo. A profissional é escolhida automaticamente quando há uma só.
 */
export default function AgendamentoComponent() {
  const [profissionais, setProfissionais] = useState<Profissional[] | null>(
    null,
  );
  const [profissionalId, setProfissionalId] = useState<number | null>(null);
  const [area, setArea] = useState("");
  const [modalidade, setModalidade] = useState<Modalidade>("presencial");
  const [data, setData] = useState("");
  const [horario, setHorario] = useState("");
  const [livres, setLivres] = useState<string[] | null>(null);
  const [carregandoHorarios, setCarregandoHorarios] = useState(false);
  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [descricao, setDescricao] = useState("");
  const [lgpd, setLgpd] = useState(false);
  const [erros, setErros] = useState<Erros>({});
  const [enviando, setEnviando] = useState(false);
  const [confirmado, setConfirmado] = useState<{
    nome: string;
    data: string;
    horario: string;
    modalidade: Modalidade;
  } | null>(null);

  // Dias calculados só no navegador (dependem da hora atual).
  const [dias, setDias] = useState<string[]>([]);
  useEffect(() => setDias(proximosDiasUteis(DIAS_OFERECIDOS)), []);

  // Profissionais agendáveis (painel → usuários com "bookable").
  useEffect(() => {
    let ativo = true;
    fetch("/api/lawyers")
      .then((r) => r.json())
      .then((json) => {
        if (!ativo) return;
        const lista: Profissional[] = (json?.data?.lawyers ?? []).map(
          (l: { id: number; name: string }) => ({ id: l.id, name: l.name }),
        );
        setProfissionais(lista);
        if (lista.length === 1) setProfissionalId(lista[0].id);
      })
      .catch(() => ativo && setProfissionais([]));
    return () => {
      ativo = false;
    };
  }, []);

  // Horários livres do dia escolhido.
  useEffect(() => {
    if (!data) return;
    let ativo = true;
    setCarregandoHorarios(true);
    setLivres(null);
    const qs = new URLSearchParams({ date: data });
    if (profissionalId) qs.set("lawyer_id", String(profissionalId));
    fetch(`/api/website/availability?${qs}`)
      .then((r) => r.json())
      .then((json) => {
        if (!ativo) return;
        setLivres(json?.data?.availableSlots ?? []);
      })
      .catch(() => ativo && setLivres(horariosDoDia(data)))
      .finally(() => ativo && setCarregandoHorarios(false));
    return () => {
      ativo = false;
    };
  }, [data, profissionalId]);

  const semProfissional = profissionais !== null && profissionais.length === 0;
  const variasProfissionais = (profissionais?.length ?? 0) > 1;

  const resumo = useMemo(
    () =>
      data && horario
        ? `${dataPorExtenso(data)}, às ${horario} (${modalidade === "online" ? "online" : "presencial em Caxias do Sul"})`
        : "",
    [data, horario, modalidade],
  );

  function validar(): Erros {
    const e: Erros = {};
    if (!profissionalId) e.profissional = "Selecione a profissional.";
    if (!data) e.data = "Escolha um dia.";
    else if (!horario) e.horario = "Escolha um horário.";
    if (nome.trim().length < 2) e.nome = "Informe seu nome.";
    if (!telefoneValido(telefone))
      e.telefone = "Informe o WhatsApp ou telefone com DDD.";
    if (!lgpd) e.lgpd = "Para enviar, autorize o uso dos dados para contato.";
    return e;
  }

  async function enviar(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const e = validar();
    setErros(e);
    if (Object.keys(e).length > 0) {
      const primeiro = Object.keys(e)[0];
      document.getElementById(`ag-${primeiro}`)?.focus();
      return;
    }

    setEnviando(true);
    try {
      const res = await fetch("/api/website/booking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client: { name: nome.trim(), phone: digitosTelefone(telefone) },
          lawyer: { id: profissionalId },
          area: area || undefined,
          appointment: {
            date: data,
            time: horario,
            consultationType: modalidade,
          },
          caseDescription: descricao.trim() || undefined,
          lgpdConsent: lgpd,
          trackingCode: getOrCreateUserId(),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
      };

      if (res.status === 409) {
        // Horário reservado por outra pessoa entre a escolha e o envio.
        setHorario("");
        setLivres((l) => (l ? l.filter((h) => h !== horario) : l));
        setErros({
          horario: "Esse horário acabou de ser reservado. Escolha outro.",
        });
        document.getElementById("ag-horario")?.focus();
        return;
      }
      if (!res.ok || !json.success) {
        throw new Error(
          json.message ||
            "Não foi possível enviar agora. Tente de novo ou fale pelo WhatsApp.",
        );
      }

      trackEvent("booking_form_submit", { location: "booking_page" });
      setConfirmado({
        nome: nome.trim().split(" ")[0],
        data,
        horario,
        modalidade,
      });
      requestAnimationFrame(() =>
        document
          .getElementById("agendamento")
          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      );
    } catch (err) {
      setErros({
        envio:
          err instanceof Error
            ? err.message
            : "Não foi possível enviar agora. Tente de novo ou fale pelo WhatsApp.",
      });
    } finally {
      setEnviando(false);
    }
  }

  if (confirmado) {
    return (
      <div
        role="status"
        className="rounded-xl border border-green-200 bg-green-50 p-6 sm:p-8 [&_p]:mb-0"
      >
        <CheckCircle2 className="h-10 w-10 text-green-700" aria-hidden="true" />
        <h2 className="mt-3 text-xl font-bold text-gray-900 sm:text-2xl">
          Solicitação recebida, {confirmado.nome}.
        </h2>
        <p className="mt-3 text-gray-800">
          Horário solicitado:{" "}
          <strong>
            {dataPorExtenso(confirmado.data)}, às {confirmado.horario}
          </strong>{" "}
          (
          {confirmado.modalidade === "online"
            ? "online, por videoconferência"
            : "presencial, no escritório em Caxias do Sul"}
          ).
        </p>
        <p className="mt-3 leading-relaxed text-gray-800">
          <strong>Próximo passo:</strong> o escritório confirma o horário pelo
          WhatsApp ou telefone informado, em até 24 horas, no horário de
          atendimento ({HORARIO_TEXTO_LONGO}). O agendamento só fica valendo
          depois dessa confirmação.
        </p>
        <p className="mt-2 leading-relaxed text-gray-800">
          Se tiver documentos sobre o assunto (contrato, contracheques, laudos,
          mensagens), separe-os para o atendimento.
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <BotaoWhatsAppCliente
            location="booking_success"
            mensagem={`Olá! Acabei de solicitar um agendamento pelo site para ${dataPorExtenso(confirmado.data)}, às ${confirmado.horario}.`}
          />
          <Link
            href="/"
            className="inline-flex min-h-[48px] items-center justify-center rounded-lg border-2 border-gray-300 px-6 py-3 font-semibold text-gray-900 no-underline hover:bg-white"
          >
            Voltar ao início
          </Link>
        </div>
      </div>
    );
  }

  if (semProfissional) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-6 [&_p]:mb-0">
        <p className="font-semibold text-gray-900">
          A agenda online está indisponível no momento.
        </p>
        <p className="mt-2 text-gray-700">
          Fale com o escritório pelo WhatsApp para combinar o melhor horário.
        </p>
        <div className="mt-4">
          <BotaoWhatsAppCliente location="booking_unavailable" />
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={enviar} noValidate className="space-y-8 [&_p]:mb-0">
      {/* 1. Assunto e formato */}
      <fieldset className="min-w-0 space-y-5">
        <legend className="text-lg font-bold text-gray-900">
          1. Sobre o atendimento
        </legend>

        {variasProfissionais && (
          <Campo
            id="ag-profissional"
            rotulo="Profissional"
            erro={erros.profissional}
          >
            <select
              id="ag-profissional"
              value={profissionalId ?? ""}
              onChange={(e) => {
                setProfissionalId(Number(e.target.value) || null);
                setHorario("");
              }}
              aria-invalid={Boolean(erros.profissional)}
              className={CLASSE_CAMPO}
            >
              <option value="">Selecione</option>
              {profissionais?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Campo>
        )}

        <Campo id="ag-area" rotulo="Assunto" opcional>
          <select
            id="ag-area"
            value={area}
            onChange={(e) => setArea(e.target.value)}
            className={CLASSE_CAMPO}
          >
            <option value="">Selecione a área</option>
            {AREAS_ATENDIMENTO.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </Campo>

        <div>
          <span className="mb-1.5 block text-sm font-semibold text-gray-900">
            Formato
          </span>
          <div
            role="radiogroup"
            aria-label="Formato do atendimento"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          >
            {(
              [
                {
                  valor: "presencial",
                  titulo: "Presencial",
                  texto: "No escritório, em Caxias do Sul",
                  Icone: Building2,
                },
                {
                  valor: "online",
                  titulo: "Online",
                  texto: "Por videoconferência, de qualquer cidade",
                  Icone: Video,
                },
              ] as const
            ).map(({ valor, titulo, texto, Icone }) => {
              const ativo = modalidade === valor;
              return (
                <label
                  key={valor}
                  className={`flex min-h-[64px] cursor-pointer items-center gap-3 rounded-lg border-2 p-4 ${ativo ? "border-primary bg-neutral-cream" : "border-gray-200 bg-white hover:border-gray-300"}`}
                >
                  <input
                    type="radio"
                    name="modalidade"
                    value={valor}
                    checked={ativo}
                    onChange={() => setModalidade(valor)}
                    className="sr-only"
                  />
                  <Icone
                    className={`h-6 w-6 shrink-0 ${ativo ? "text-primary" : "text-gray-500"}`}
                    aria-hidden="true"
                  />
                  <span>
                    <span className="block font-semibold text-gray-900">
                      {titulo}
                    </span>
                    <span className="block text-sm text-gray-700">{texto}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      </fieldset>

      {/* 2. Dia e horário */}
      <fieldset className="min-w-0 space-y-5">
        <legend className="text-lg font-bold text-gray-900">
          2. Dia e horário
        </legend>

        <div>
          <span
            id="ag-data-rotulo"
            className="mb-1.5 block text-sm font-semibold text-gray-900"
          >
            Dia
          </span>
          <div
            id="ag-data"
            tabIndex={-1}
            role="group"
            aria-labelledby="ag-data-rotulo"
            className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0"
          >
            {dias.map((d) => {
              const { semana, data: dm } = rotuloDia(d);
              const ativo = d === data;
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={ativo}
                  onClick={() => {
                    setData(d);
                    setHorario("");
                    setErros((x) => ({ ...x, data: undefined }));
                  }}
                  className={`${CHIP} flex w-[72px] shrink-0 flex-col items-center justify-center py-2 sm:w-auto ${ativo ? CHIP_ATIVO : CHIP_INATIVO}`}
                >
                  <span className="text-xs font-medium uppercase">
                    {semana}
                  </span>
                  <span>{dm}</span>
                </button>
              );
            })}
          </div>
          {erros.data && (
            <span
              role="alert"
              className="mt-1.5 block text-sm font-medium text-red-700"
            >
              {erros.data}
            </span>
          )}
        </div>

        <div>
          <span
            id="ag-horario-rotulo"
            className="mb-1.5 block text-sm font-semibold text-gray-900"
          >
            Horário
          </span>
          {!data ? (
            <p className="text-sm text-gray-600">
              Escolha um dia para ver os horários livres.
            </p>
          ) : carregandoHorarios ? (
            <p className="flex items-center gap-2 text-sm text-gray-600">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Carregando horários…
            </p>
          ) : livres && livres.length === 0 ? (
            <p className="text-sm text-gray-700">
              Não há horários livres neste dia. Escolha outro dia.
            </p>
          ) : (
            <div
              id="ag-horario"
              tabIndex={-1}
              role="group"
              aria-labelledby="ag-horario-rotulo"
              className="grid grid-cols-3 gap-2 sm:grid-cols-6"
            >
              {livres?.map((h) => {
                const ativo = h === horario;
                return (
                  <button
                    key={h}
                    type="button"
                    aria-pressed={ativo}
                    onClick={() => {
                      setHorario(h);
                      setErros((x) => ({ ...x, horario: undefined }));
                    }}
                    className={`${CHIP} ${ativo ? CHIP_ATIVO : CHIP_INATIVO}`}
                  >
                    {h}
                  </button>
                );
              })}
            </div>
          )}
          {erros.horario && (
            <span
              role="alert"
              className="mt-1.5 block text-sm font-medium text-red-700"
            >
              {erros.horario}
            </span>
          )}
          <p className="mt-2 text-sm text-gray-600">
            Atendimento de {HORARIO_TEXTO_LONGO}. O horário é confirmado pelo
            escritório.
          </p>
        </div>
      </fieldset>

      {/* 3. Contato */}
      <fieldset className="min-w-0 space-y-5">
        <legend className="text-lg font-bold text-gray-900">
          3. Seus dados para contato
        </legend>

        <Campo id="ag-nome" rotulo="Seu nome" erro={erros.nome}>
          <input
            id="ag-nome"
            type="text"
            autoComplete="name"
            autoCapitalize="words"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            aria-invalid={Boolean(erros.nome)}
            aria-describedby={erros.nome ? "ag-nome-erro" : undefined}
            className={CLASSE_CAMPO}
          />
        </Campo>

        <Campo
          id="ag-telefone"
          rotulo="WhatsApp ou telefone"
          dica="Com DDD. A confirmação do horário chega por aqui."
          erro={erros.telefone}
        >
          <input
            id="ag-telefone"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder="(54) 99999-9999"
            value={telefone}
            onChange={(e) => setTelefone(formatarTelefone(e.target.value))}
            aria-invalid={Boolean(erros.telefone)}
            aria-describedby={
              erros.telefone ? "ag-telefone-erro" : "ag-telefone-dica"
            }
            className={CLASSE_CAMPO}
          />
        </Campo>

        <Campo
          id="ag-descricao"
          rotulo="Conte brevemente a sua situação"
          opcional
        >
          <textarea
            id="ag-descricao"
            rows={3}
            maxLength={2000}
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            className={`${CLASSE_CAMPO} resize-y`}
          />
        </Campo>

        <div>
          <label className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-gray-800">
            <input
              id="ag-lgpd"
              type="checkbox"
              checked={lgpd}
              onChange={(e) => setLgpd(e.target.checked)}
              aria-invalid={Boolean(erros.lgpd)}
              className="mt-0.5 h-5 w-5 shrink-0 rounded border-gray-400 accent-primary"
            />
            <span>
              Autorizo o uso destes dados para o escritório entrar em contato e
              confirmar o agendamento, conforme a{" "}
              <Link
                href="/politicas/privacidade"
                className="font-semibold text-primary underline"
              >
                Política de Privacidade
              </Link>
              .
            </span>
          </label>
          {erros.lgpd && (
            <span
              role="alert"
              className="mt-1.5 block text-sm font-medium text-red-700"
            >
              {erros.lgpd}
            </span>
          )}
        </div>
      </fieldset>

      {resumo && (
        <p className="rounded-lg bg-neutral-cream p-4 text-sm text-gray-900">
          <strong>Resumo:</strong> {resumo}.
        </p>
      )}

      {erros.envio && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-[#fef2f2] p-4 text-sm text-red-800"
        >
          {erros.envio}
        </div>
      )}

      <button
        type="submit"
        disabled={enviando || profissionais === null}
        className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-lg bg-primary px-6 py-3 text-base font-semibold text-neutral-white transition-colors hover:bg-primary-dark disabled:opacity-70"
      >
        {enviando && (
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
        )}
        {enviando ? "Enviando…" : "Solicitar agendamento"}
      </button>
    </form>
  );
}
