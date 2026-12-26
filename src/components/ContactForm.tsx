"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import { formatarTelefone, telefoneValido } from "@/lib/telefone";
import { AREAS_ATENDIMENTO } from "@/data/areas-atendimento";
import { HORARIO_TEXTO_LONGO } from "@/config/horario";
import { CLASSE_CAMPO, Campo } from "@/components/forms/campos";
import { BotaoWhatsAppCliente } from "@/components/forms/BotaoWhatsAppCliente";

type Erros = Partial<Record<"nome" | "telefone" | "lgpd" | "envio", string>>;

/**
 * Formulário de primeiro contato: só o necessário (nome, WhatsApp/telefone,
 * assunto e uma descrição opcional). Telefone com máscara e teclado numérico,
 * validação amigável no envio e confirmação clara do próximo passo.
 * Envia para /api/contact (e-mail à equipe).
 */
export default function ContactForm() {
  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [assunto, setAssunto] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [lgpd, setLgpd] = useState(false);
  const [erros, setErros] = useState<Erros>({});
  const [enviando, setEnviando] = useState(false);
  const [enviadoPara, setEnviadoPara] = useState<string | null>(null);
  const inicio = useRef(Date.now());
  const honeypot = useRef<HTMLInputElement>(null);

  function validar(): Erros {
    const e: Erros = {};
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
      document.getElementById(`contato-${primeiro}`)?.focus();
      return;
    }

    setEnviando(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: nome.trim(),
          phone: telefone,
          subject: assunto || undefined,
          message: mensagem.trim() || undefined,
          lgpdConsent: lgpd,
          company: honeypot.current?.value ?? "",
          timeSpent: Date.now() - inicio.current,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
      };
      if (!res.ok || !json.success) {
        throw new Error(
          json.message ||
            "Não foi possível enviar agora. Tente de novo ou fale pelo WhatsApp.",
        );
      }
      trackEvent("contact_form_submit", { location: "contact_page" });
      setEnviadoPara(nome.trim().split(" ")[0]);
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

  if (enviadoPara) {
    return (
      <div
        role="status"
        className="rounded-xl border border-green-200 bg-green-50 p-6 sm:p-8 [&_p]:mb-0"
      >
        <CheckCircle2 className="h-10 w-10 text-green-700" aria-hidden="true" />
        <h2 className="mt-3 text-xl font-bold text-gray-900 sm:text-2xl">
          Mensagem recebida, {enviadoPara}.
        </h2>
        <p className="mt-3 leading-relaxed text-gray-800">
          <strong>Próximo passo:</strong> o escritório vai retornar pelo
          WhatsApp ou telefone que você informou, em até 24 horas, no horário de
          atendimento ({HORARIO_TEXTO_LONGO}).
        </p>
        <p className="mt-2 leading-relaxed text-gray-800">
          Se tiver documentos sobre o assunto (contrato, contracheques, laudos,
          mensagens), deixe-os à mão: isso agiliza a análise.
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <BotaoWhatsAppCliente location="contact_success" />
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

  return (
    <form onSubmit={enviar} noValidate className="space-y-5 [&_p]:mb-0">
      {/* Honeypot invisível (bots costumam preencher) */}
      <input
        ref={honeypot}
        type="text"
        name="company"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="hidden"
      />

      <Campo id="contato-nome" rotulo="Seu nome" erro={erros.nome}>
        <input
          id="contato-nome"
          name="name"
          type="text"
          autoComplete="name"
          autoCapitalize="words"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          aria-invalid={Boolean(erros.nome)}
          aria-describedby={erros.nome ? "contato-nome-erro" : undefined}
          className={CLASSE_CAMPO}
        />
      </Campo>

      <Campo
        id="contato-telefone"
        rotulo="WhatsApp ou telefone"
        dica="Com DDD. É por aqui que o escritório vai retornar."
        erro={erros.telefone}
      >
        <input
          id="contato-telefone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="(54) 99999-9999"
          value={telefone}
          onChange={(e) => setTelefone(formatarTelefone(e.target.value))}
          aria-invalid={Boolean(erros.telefone)}
          aria-describedby={
            erros.telefone ? "contato-telefone-erro" : "contato-telefone-dica"
          }
          className={CLASSE_CAMPO}
        />
      </Campo>

      <Campo id="contato-assunto" rotulo="Assunto" opcional>
        <select
          id="contato-assunto"
          name="subject"
          value={assunto}
          onChange={(e) => setAssunto(e.target.value)}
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

      <Campo
        id="contato-mensagem"
        rotulo="Conte brevemente a sua situação"
        opcional
        dica="Não precisa de detalhes agora: eles são tratados no atendimento."
      >
        <textarea
          id="contato-mensagem"
          name="message"
          rows={4}
          maxLength={2000}
          value={mensagem}
          onChange={(e) => setMensagem(e.target.value)}
          aria-describedby="contato-mensagem-dica"
          className={`${CLASSE_CAMPO} resize-y`}
        />
      </Campo>

      <div>
        <label className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-gray-800">
          <input
            id="contato-lgpd"
            type="checkbox"
            checked={lgpd}
            onChange={(e) => setLgpd(e.target.checked)}
            aria-invalid={Boolean(erros.lgpd)}
            aria-describedby={erros.lgpd ? "contato-lgpd-erro" : undefined}
            className="mt-0.5 h-5 w-5 shrink-0 rounded border-gray-400 accent-primary"
          />
          <span>
            Autorizo o uso destes dados para o escritório entrar em contato,
            conforme a{" "}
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
            id="contato-lgpd-erro"
            role="alert"
            className="mt-1.5 block text-sm font-medium text-red-700"
          >
            {erros.lgpd}
          </span>
        )}
      </div>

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
        disabled={enviando}
        className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-lg bg-primary px-6 py-3 text-base font-semibold text-neutral-white transition-colors hover:bg-primary-dark disabled:opacity-70"
      >
        {enviando && (
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
        )}
        {enviando ? "Enviando…" : "Enviar mensagem"}
      </button>
    </form>
  );
}
