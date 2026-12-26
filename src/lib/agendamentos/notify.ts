/**
 * Notificação interna por e-mail quando um compromisso entra na agenda do
 * escritório (prazo, audiência ou agendamento confirmado). Best-effort: nunca
 * derruba a operação que a disparou.
 */

import { getMailer, OFFICE_EMAIL, escapeHtml } from "@/lib/email/mailer";
import { LAWYER_CONFIG } from "@/config/lawyer";

const KIND_META: Record<
  AgendaEventNotice["kind"],
  { emoji: string; label: string }
> = {
  prazo: { emoji: "⏳", label: "Novo prazo" },
  audiencia: { emoji: "⚖️", label: "Nova audiência" },
  agendamento: { emoji: "📅", label: "Agendamento confirmado" },
  reuniao: { emoji: "🤝", label: "Nova reunião" },
  pericia: { emoji: "🔍", label: "Nova perícia" },
  outro: { emoji: "🗓️", label: "Novo compromisso" },
};

export interface AgendaEventNotice {
  kind: "prazo" | "audiencia" | "agendamento" | "reuniao" | "pericia" | "outro";
  title: string;
  /** Rótulo já formatado (ex.: "05/07/2026 às 14:30" ou "05/07/2026"). */
  whenLabel: string;
  processNumber?: string | null;
  clientName?: string | null;
  location?: string | null;
  /** Destinatários extras (ex.: e-mail do advogado responsável). */
  extraTo?: (string | null | undefined)[];
  /** Se o evento foi espelhado no Google Agenda. */
  googleSynced?: boolean;
}

/** Envia o aviso ao escritório (+ responsáveis). Retorna se o e-mail saiu. */
export async function notifyAgendaEvent(
  notice: AgendaEventNotice,
): Promise<boolean> {
  const mailer = getMailer();
  if (!mailer) {
    console.warn(
      "⚠️ Compromisso salvo, mas SMTP não configurado — sem e-mail.",
    );
    return false;
  }

  const meta = KIND_META[notice.kind];
  const recipients = Array.from(
    new Set(
      [OFFICE_EMAIL, ...(notice.extraTo ?? [])]
        .map((e) => e?.trim().toLowerCase())
        .filter((e): e is string => Boolean(e)),
    ),
  );

  const rows: Array<[string, string | null | undefined]> = [
    ["Compromisso", notice.title],
    ["Quando", notice.whenLabel],
    ["Cliente", notice.clientName],
    ["Processo", notice.processNumber],
    ["Local", notice.location],
  ];
  const rowsHtml = rows
    .filter(([, v]) => v)
    .map(
      ([k, v]) => `<div><strong>${k}:</strong> ${escapeHtml(String(v))}</div>`,
    )
    .join("");

  const googleLine = notice.googleSynced
    ? `<p style="margin-top:12px;color:#0369a1;font-size:13px">✅ Evento adicionado ao Google Agenda.</p>`
    : `<p style="margin-top:12px;color:#a16207;font-size:13px">ℹ️ Google Agenda não conectado — evento não sincronizado.</p>`;

  try {
    await mailer.transporter.sendMail({
      from: mailer.from,
      to: recipients,
      subject: `${meta.label}: ${notice.title} — ${notice.whenLabel}`,
      html: `
        <!DOCTYPE html><html><head><meta charset="utf-8"><style>
          body{font-family:Arial,sans-serif;line-height:1.6;color:#333}
          .container{max-width:600px;margin:0 auto;padding:20px}
          .header{background:#8B0000;color:#fff;padding:20px;text-align:center}
          .content{background:#f9f9f9;padding:20px;margin-top:20px}
          .value{margin-top:5px;padding:12px;background:#fff;border-left:3px solid #8B0000}
          .footer{margin-top:20px;padding:15px;background:#f0f0f0;font-size:12px;color:#666;text-align:center}
        </style></head><body><div class="container">
          <div class="header"><h1>${meta.emoji} ${escapeHtml(meta.label)}</h1></div>
          <div class="content">
            <p>Um novo compromisso foi registrado na agenda do escritório.</p>
            <div class="value">${rowsHtml}</div>
            ${googleLine}
            <p style="margin-top:16px;font-size:13px;color:#666">
              Acesse o painel para ver os detalhes.
            </p>
          </div>
          <div class="footer"><p>Agenda · Karine Paulino Advocacia · OAB/RS ${escapeHtml(LAWYER_CONFIG.oabNumber)}</p></div>
        </div></body></html>`,
      text:
        `${meta.label}: ${notice.title}\n\n` +
        rows
          .filter(([, v]) => v)
          .map(([k, v]) => `${k}: ${v}`)
          .join("\n") +
        `\n\n${notice.googleSynced ? "Evento adicionado ao Google Agenda." : "Google Agenda não conectado."}`,
    });
    return true;
  } catch (error) {
    console.error("❌ Falha ao notificar compromisso da agenda:", error);
    return false;
  }
}
