import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { prisma } from "@/lib/prisma";
import { LAWYER_CONFIG } from "@/config/lawyer";
import { formatDateBR, formatDateTimeBR } from "@/lib/datas";
import { linkLeadConversion } from "@/lib/crm/lead-repository";
import { isDateAvailable, getBookedSlots } from "@/lib/booking/availability";
import { horariosDoDia, HORARIO_TEXTO_LONGO } from "@/config/horario";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Cópia fixa que SEMPRE recebe os agendamentos (e-mail da advogada).
// Pode ser sobrescrita por env, mas o padrão é o e-mail oficial.
const FIXED_COPY_EMAIL =
  process.env.BOOKING_NOTIFY_EMAIL?.trim() || "advkarinecorreia@gmail.com";

function escapeHtml(input: string) {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// Transporter SMTP (mesma configuração do formulário de contato — Hostinger).
function createTransporter() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const password =
    process.env.SMTP_PASSWORD?.trim() || process.env.SMTP_PASS?.trim();
  const port = Number(process.env.SMTP_PORT?.trim()) || 465;
  const secure = process.env.SMTP_SECURE?.trim() === "true" || port === 465;

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass: password },
  });
}

const URGENCY_LABEL: Record<string, string> = {
  low: "Baixa",
  medium: "Média",
  high: "Alta",
};

// Rate limit simples por IP (protege o SMTP e o banco contra flood).
const RATE_LIMIT = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 min
const RATE_LIMIT_MAX = 5;

function getClientIp(request: NextRequest) {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]?.trim() || "unknown";
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

function isRateLimited(ip: string) {
  const now = Date.now();
  const recent = (RATE_LIMIT.get(ip) || []).filter(
    (t) => now - t < RATE_LIMIT_WINDOW_MS,
  );
  recent.push(now);
  RATE_LIMIT.set(ip, recent);
  return recent.length > RATE_LIMIT_MAX;
}

interface BookingPayload {
  client?: { name?: string; email?: string; phone?: string; cpf?: string };
  // Só o id é aceito — nome/e-mail do advogado são sempre resolvidos no
  // servidor (BUG-004/BUG-024), nunca confiados ao payload do cliente.
  lawyer?: { id?: number };
  area?: string;
  appointment?: {
    date?: string;
    time?: string;
    consultationType?: string;
    urgency?: string;
  };
  caseDescription?: string;
  notes?: string;
  lgpdConsent?: boolean;
  trackingCode?: string;
}

export async function POST(request: NextRequest) {
  try {
    if (isRateLimited(getClientIp(request))) {
      return NextResponse.json(
        { success: false, message: "Muitas solicitações. Tente mais tarde." },
        { status: 429 },
      );
    }

    const body = (await request.json().catch(() => ({}))) as BookingPayload;

    // ---- Validação ----
    const errors: string[] = [];
    const name = body.client?.name?.trim() || "";
    const email = body.client?.email?.trim().toLowerCase() || "";
    const phone = (body.client?.phone || "").replace(/\D/g, "");
    const cpf = body.client?.cpf?.trim() || null;

    const lawyerId =
      typeof body.lawyer?.id === "number" ? body.lawyer.id : null;

    const date = body.appointment?.date?.trim() || "";
    const time = body.appointment?.time?.trim() || "";
    const consultationType =
      body.appointment?.consultationType === "online" ? "online" : "presencial";
    const urgency = body.appointment?.urgency?.trim() || "medium";
    const area = body.area?.trim() || null;
    const caseDescription = body.caseDescription?.trim() || null;
    const notes = body.notes?.trim() || null;

    if (name.length < 2) errors.push("Nome do cliente é obrigatório.");
    // E-mail é opcional (o primeiro contato é pelo WhatsApp/telefone); se
    // vier, precisa ser válido.
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      errors.push("E-mail do cliente inválido.");
    if (phone.length < 10) errors.push("Telefone do cliente inválido.");
    if (!lawyerId) errors.push("Selecione um advogado.");
    // BUG-017: antes só validava "é uma data parseável" — passado, fim de
    // semana e mais de 90 dias à frente passavam batido no POST, mesmo já
    // sendo rejeitados pelo GET de disponibilidade. Mesma regra dos dois
    // lados agora (isDateAvailable), para o cliente da API não conseguir
    // contornar simplesmente pulando o GET.
    if (!date) errors.push("Data preferencial é obrigatória.");
    else if (!isDateAvailable(date))
      errors.push(
        "Data preferencial indisponível (passado, mais de 90 dias à frente, ou fim de semana).",
      );
    else if (!horariosDoDia(date).includes(time))
      errors.push("Horário preferencial inválido.");
    if (!body.lgpdConsent)
      errors.push("É necessário concordar com o tratamento dos dados (LGPD).");

    if (errors.length > 0) {
      return NextResponse.json(
        { success: false, message: errors.join(" "), errors },
        { status: 400 },
      );
    }

    // ---- Resolve o advogado no SERVIDOR (BUG-004/BUG-024) ----
    // Nunca confiar em nome/e-mail vindos do payload: um cliente da API
    // poderia informar seu próprio e-mail como "advogado" e receber, de
    // volta, CPF/telefone/descrição do caso de outra pessoa.
    const lawyer = await prisma.user.findFirst({
      where: { id: lawyerId!, active: true, bookable: true },
      select: { id: true, name: true, email: true },
    });
    if (!lawyer) {
      return NextResponse.json(
        {
          success: false,
          message: "Advogado selecionado inválido ou indisponível.",
          errors: ["Advogado selecionado inválido ou indisponível."],
        },
        { status: 400 },
      );
    }

    // ---- Revalida disponibilidade no momento do POST (BUG-012/BUG-017) ----
    // Nunca confiar só no horário que a tela mostrou minutos atrás — reduz
    // (não elimina: não há constraint única no banco para isso, mudança de
    // schema fora do escopo desta correção) a janela de double booking entre
    // duas solicitações quase simultâneas para o mesmo advogado/horário.
    const bookedSlots = await getBookedSlots(date, lawyer.id);
    if (bookedSlots.includes(time)) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Este horário acabou de ser reservado por outra pessoa. Escolha outro horário.",
          errors: ["Horário indisponível."],
        },
        { status: 409 },
      );
    }

    // ---- 1) Persiste o agendamento (antes do e-mail: nunca perder dado) ----
    const booking = await prisma.booking.create({
      data: {
        clientName: name,
        clientEmail: email,
        clientPhone: phone,
        clientCpf: cpf,
        lawyerId: lawyer.id,
        lawyerName: lawyer.name,
        lawyerEmail: lawyer.email,
        area,
        caseDescription,
        notes,
        urgency,
        preferredDate: date,
        preferredTime: time,
        consultationType,
        status: "NOVO",
        source: "website",
        lgpdConsent: true,
      },
    });

    // ---- CRM: liga o agendamento ao lead (conversão = semente de ML) ----
    // Best-effort: nunca invalida o agendamento. Liga por trackingCode e, em
    // fallback, pelo e-mail do cliente.
    try {
      await linkLeadConversion({
        trackingCode: body.trackingCode,
        email,
        bookingId: booking.id,
        ip: getClientIp(request),
        userAgent: request.headers.get("user-agent") ?? undefined,
      });
    } catch (linkError) {
      console.error("Agendamento salvo, mas falha ao ligar lead:", linkError);
    }

    // ---- 2) E-mails (best-effort: falha de e-mail não invalida o registro) ----
    let emailSent = false;
    try {
      const host = process.env.SMTP_HOST?.trim();
      const user = process.env.SMTP_USER?.trim();
      const password =
        process.env.SMTP_PASSWORD?.trim() || process.env.SMTP_PASS?.trim();

      if (host && user && password) {
        const transporter = createTransporter();
        const fromEmail = user;
        const fromName =
          process.env.EMAIL_FROM_NAME?.trim() || "Karine Paulino Advocacia";
        // Hora de São Paulo — o servidor roda em UTC (antes saía +3h).
        const dataHora = formatDateTimeBR(new Date());
        // Data desejada: "YYYY-MM-DD" (técnico) → "DD/MM/AAAA" nos e-mails.
        const dataBR = formatDateBR(date);

        // Destinatários internos: advogado escolhido (resolvido no servidor)
        // + cópia fixa (deduplicado).
        const recipients = Array.from(
          new Set([lawyer.email, FIXED_COPY_EMAIL]),
        );

        const safe = {
          name: escapeHtml(name),
          email: escapeHtml(email || "Não informado"),
          phone: escapeHtml(body.client?.phone || phone),
          cpf: escapeHtml(cpf || "Não informado"),
          lawyer: escapeHtml(lawyer.name),
          area: escapeHtml(area || "Não informada"),
          date: escapeHtml(dataBR),
          time: escapeHtml(time),
          local: consultationType === "online" ? "Online" : "Presencial",
          urgency: escapeHtml(URGENCY_LABEL[urgency] || urgency),
          description: escapeHtml(caseDescription || "—").replace(
            /\n/g,
            "<br>",
          ),
          notes: escapeHtml(notes || "—").replace(/\n/g, "<br>"),
        };

        const adminHtml = `
        <!DOCTYPE html><html><head><meta charset="utf-8"><style>
          body{font-family:Arial,sans-serif;line-height:1.6;color:#333}
          .container{max-width:600px;margin:0 auto;padding:20px}
          .header{background:#8B0000;color:#fff;padding:20px;text-align:center}
          .content{background:#f9f9f9;padding:20px;margin-top:20px}
          .value{margin-top:5px;padding:10px;background:#fff;border-left:3px solid #8B0000}
          .footer{margin-top:20px;padding:15px;background:#f0f0f0;font-size:12px;color:#666;text-align:center}
        </style></head><body><div class="container">
          <div class="header"><h1>📅 Novo Agendamento</h1></div>
          <div class="content">
            <p>Uma nova solicitação de agendamento foi recebida pelo site.</p>
            <div class="value">
              <div><strong>Advogado solicitado:</strong> ${safe.lawyer}</div>
              <div><strong>Área:</strong> ${safe.area}</div>
              <div><strong>Data/horário desejado:</strong> ${safe.date} às ${safe.time}</div>
              <div><strong>Tipo:</strong> ${safe.local}</div>
              <div><strong>Urgência:</strong> ${safe.urgency}</div>
            </div>
            <p style="margin-top:16px"><strong>📌 Cliente</strong></p>
            <div class="value">
              <div><strong>Nome:</strong> ${safe.name}</div>
              <div><strong>E-mail:</strong> ${safe.email}</div>
              <div><strong>Telefone/WhatsApp:</strong> ${safe.phone}</div>
              <div><strong>CPF:</strong> ${safe.cpf}</div>
            </div>
            <p style="margin-top:16px"><strong>📝 Descrição do caso</strong></p>
            <div class="value">${safe.description}</div>
            <p style="margin-top:16px"><strong>🗒️ Observações</strong></p>
            <div class="value">${safe.notes}</div>
            <p style="margin-top:16px"><strong>📅 Recebido em:</strong> ${escapeHtml(dataHora)}</p>
            <p style="margin-top:16px;font-size:13px;color:#666">
              Acesse o painel para confirmar ou gerenciar este agendamento.
            </p>
          </div>
          <div class="footer"><p>Sistema de Agendamento · Site Karine Paulino Advocacia</p></div>
        </div></body></html>`;

        await transporter.sendMail({
          from: `"${fromName}" <${fromEmail}>`,
          to: recipients,
          ...(email ? { replyTo: `"${name}" <${email}>` } : {}),
          subject: `Novo agendamento: ${name} — ${dataBR} ${time}`,
          html: adminHtml,
          text:
            `Novo agendamento pelo site.\n\n` +
            `Advogado: ${lawyer.name}\nÁrea: ${area || "Não informada"}\n` +
            `Data/horário: ${dataBR} às ${time}\nTipo: ${safe.local}\nUrgência: ${URGENCY_LABEL[urgency] || urgency}\n\n` +
            `Cliente: ${name}\nE-mail: ${email || "Não informado"}\nTelefone: ${body.client?.phone || phone}\nCPF: ${cpf || "Não informado"}\n\n` +
            `Descrição: ${caseDescription || "—"}\nObservações: ${notes || "—"}\n\n` +
            `Recebido em: ${dataHora}`,
        });

        emailSent = true;

        // Auto-resposta ao cliente: só se ele informou e-mail (opcional).
        // Best-effort: falha aqui não muda o resultado do agendamento.
        if (email) {
          await transporter
            .sendMail({
              from: `"${fromName}" <${fromEmail}>`,
              to: email,
              subject:
                "Recebemos sua solicitação de agendamento — Karine Paulino Advocacia",
              html: `
          <!DOCTYPE html><html><head><meta charset="utf-8"><style>
            body{font-family:Arial,sans-serif;line-height:1.6;color:#333}
            .container{max-width:600px;margin:0 auto;padding:20px}
            .header{background:#8B0000;color:#fff;padding:20px;text-align:center}
            .content{background:#f9f9f9;padding:20px;margin-top:20px}
            .box{margin-top:16px;padding:14px;background:#fff;border-left:3px solid #8B0000}
            .footer{margin-top:20px;padding:15px;background:#f0f0f0;font-size:12px;color:#666;text-align:center}
          </style></head><body><div class="container">
            <div class="header"><h1>Solicitação recebida</h1></div>
            <div class="content">
              <p>Olá, <strong>${safe.name}</strong>.</p>
              <p>Recebemos sua solicitação de agendamento e em breve entraremos em contato para <strong>confirmar a data e o horário</strong>.</p>
              <div class="box">
                <div><strong>Data desejada:</strong> ${safe.date} às ${safe.time}</div>
                <div><strong>Tipo:</strong> ${safe.local}</div>
              </div>
              <p style="margin-top:16px">Atendimento: ${HORARIO_TEXTO_LONGO}. Solicitações fora desse horário são respondidas no próximo dia útil.</p>
              <p>Este canal é informativo e inicial, não constituindo orientação jurídica formal (Código de Ética da OAB).</p>
              <p>Atenciosamente,<br><strong>Karine Paulino Advocacia</strong><br>OAB/RS ${LAWYER_CONFIG.oabNumber}</p>
            </div>
            <div class="footer"><p>Este é um e-mail automático. Por favor, não responda diretamente.</p></div>
          </div></body></html>`,
              text:
                `Olá, ${name}.\n\nRecebemos sua solicitação de agendamento para ${dataBR} às ${time} (${safe.local}). ` +
                `Em breve entraremos em contato para confirmar.\n\nAtenciosamente,\nKarine Paulino Advocacia\nOAB/RS ${LAWYER_CONFIG.oabNumber}`,
            })
            .catch((autoReplyError) =>
              console.error(
                "⚠️ Agendamento salvo, mas falha na auto-resposta ao cliente:",
                autoReplyError,
              ),
            );
        }
      } else {
        console.warn(
          "⚠️ Agendamento salvo, mas SMTP não configurado — e-mail não enviado.",
        );
      }
    } catch (mailError) {
      console.error(
        "❌ Agendamento salvo, mas falha ao enviar e-mail:",
        mailError,
      );
    }

    return NextResponse.json(
      {
        success: true,
        message:
          "Solicitação de agendamento enviada com sucesso! Em breve confirmaremos data e horário.",
        data: { id: booking.id, status: booking.status, emailSent },
      },
      { status: 201 },
    );
  } catch (error) {
    // BUG-018: nunca devolver error.message a um cliente anônimo — só loga
    // no servidor. Mensagem genérica, sem detalhe de SMTP/config/banco.
    console.error("Erro na API de agendamento:", error);
    return NextResponse.json(
      {
        success: false,
        message: "Erro interno ao processar o agendamento.",
        error: "INTERNAL_ERROR",
      },
      { status: 500 },
    );
  }
}

export async function GET() {
  return NextResponse.json({
    success: true,
    message: "API de agendamento funcionando",
    version: "2.0.0",
  });
}
