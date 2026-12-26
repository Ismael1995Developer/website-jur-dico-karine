import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { formatDateTimeBR } from "@/lib/datas";
import { HORARIO_TEXTO_LONGO } from "@/config/horario";

function escapeHtml(input: string) {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// Configuração do transporter SMTP
function createTransporter() {
  // Remover espaços em branco das variáveis
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const password =
    process.env.SMTP_PASSWORD?.trim() || process.env.SMTP_PASS?.trim();
  const port = Number(process.env.SMTP_PORT?.trim()) || 465;
  const secure = process.env.SMTP_SECURE?.trim() === "true" || port === 465;

  return nodemailer.createTransport({
    host: host,
    port: port,
    secure: secure,
    auth: {
      user: user,
      pass: password,
    },
  });
}

// Interface para os dados do formulário de contato
// Só nome e telefone/WhatsApp são obrigatórios: e-mail, assunto (área) e
// mensagem são opcionais, para o primeiro contato ser rápido no celular.
interface ContactFormData {
  name: string;
  email?: string;
  phone: string;
  subject?: string;
  message?: string;
  lgpdConsent: boolean;
  marketingConsent?: boolean;
  company?: string;
  timeSpent?: number;
}

const RATE_LIMIT = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutos
const RATE_LIMIT_MAX = 5; // 5 envios por janela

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
  const timestamps = RATE_LIMIT.get(ip) || [];
  const recent = timestamps.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  recent.push(now);
  RATE_LIMIT.set(ip, recent);
  return recent.length > RATE_LIMIT_MAX;
}

export async function POST(request: NextRequest) {
  try {
    // Debug: Log das variáveis de ambiente (sem mostrar valores sensíveis)
    console.log("🔍 Verificando variáveis SMTP...");
    console.log(
      "SMTP_HOST:",
      process.env.SMTP_HOST
        ? `✅ Configurado (${process.env.SMTP_HOST})`
        : "❌ Não configurado",
    );
    console.log(
      "SMTP_USER:",
      process.env.SMTP_USER
        ? `✅ Configurado (${process.env.SMTP_USER})`
        : "❌ Não configurado",
    );
    console.log(
      "SMTP_PASSWORD/SMTP_PASS:",
      process.env.SMTP_PASSWORD || process.env.SMTP_PASS
        ? "✅ Configurado (***)"
        : "❌ Não configurado",
    );
    console.log(
      "EMAIL_ADMIN:",
      process.env.EMAIL_ADMIN
        ? `✅ Configurado (${process.env.EMAIL_ADMIN})`
        : "❌ Não configurado",
    );
    console.log("SMTP_PORT:", process.env.SMTP_PORT || "Usando padrão 465");
    console.log(
      "SMTP_SECURE:",
      process.env.SMTP_SECURE || "Usando padrão true",
    );
    console.log("NODE_ENV:", process.env.NODE_ENV);

    // Verificar se as variáveis de ambiente estão configuradas
    // Remover espaços em branco e verificar se não estão vazias
    const smtpHost = process.env.SMTP_HOST?.trim();
    const smtpUser = process.env.SMTP_USER?.trim();
    const smtpPassword =
      process.env.SMTP_PASSWORD?.trim() || process.env.SMTP_PASS?.trim();
    const smtpToEmail = process.env.EMAIL_ADMIN?.trim();

    const missingVars: string[] = [];
    if (!smtpHost) missingVars.push("SMTP_HOST");
    if (!smtpUser) missingVars.push("SMTP_USER");
    if (!smtpPassword) missingVars.push("SMTP_PASSWORD (ou SMTP_PASS)");
    if (!smtpToEmail) missingVars.push("EMAIL_ADMIN");

    if (missingVars.length > 0) {
      console.error(
        "❌ Variáveis de ambiente SMTP não configuradas:",
        missingVars.join(", "),
      );
      console.error("💡 Dicas:");
      console.error(
        "   1. Certifique-se de que o arquivo .env existe na raiz do projeto",
      );
      console.error(
        "   2. Verifique se não há espaços extras ou aspas nas variáveis",
      );
      console.error(
        "   3. REINICIE o servidor de desenvolvimento (Ctrl+C e depois npm run dev)",
      );
      console.error(
        "   4. As variáveis devem estar no formato: SMTP_HOST=smtp.gmail.com (sem espaços ao redor do =)",
      );
      return NextResponse.json(
        {
          success: false,
          message:
            "Configuração de email não encontrada. Por favor, configure as variáveis de ambiente SMTP e reinicie o servidor.",
          error: "SMTP_NOT_CONFIGURED",
          missingVars: missingVars,
        },
        { status: 500 },
      );
    }

    // Parse dos dados (normalizados: campos opcionais viram string vazia)
    const raw = (await request
      .json()
      .catch(() => ({}))) as Partial<ContactFormData>;
    const data = {
      ...raw,
      name: String(raw.name ?? "").trim(),
      email: String(raw.email ?? "")
        .trim()
        .toLowerCase(),
      phone: String(raw.phone ?? "").trim(),
      subject: String(raw.subject ?? "").trim() || "Contato pelo site",
      message: String(raw.message ?? "").trim(),
      lgpdConsent: raw.lgpdConsent === true,
    };

    // Honeypot invisível (anti-bot)
    if (data.company && data.company.trim()) {
      return NextResponse.json(
        { success: false, error: "BOT_DETECTED" },
        { status: 400 },
      );
    }

    // Delay humano mínimo (anti-bot)
    if (typeof data.timeSpent === "number" && data.timeSpent < 3000) {
      return NextResponse.json(
        { success: false, error: "BOT_TOO_FAST" },
        { status: 400 },
      );
    }

    // Rate limit por IP (protege SMTP)
    const ip = getClientIp(request);
    if (isRateLimited(ip)) {
      return NextResponse.json(
        { success: false, error: "RATE_LIMIT" },
        { status: 429 },
      );
    }

    // Validação básica
    if (data.name.length < 2 || !data.phone) {
      return NextResponse.json(
        {
          success: false,
          message: "Campos obrigatórios não preenchidos",
          error: "MISSING_FIELDS",
        },
        { status: 400 },
      );
    }

    // Validar email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (data.email && !emailRegex.test(data.email)) {
      return NextResponse.json(
        {
          success: false,
          message: "Email inválido",
          error: "INVALID_EMAIL",
        },
        { status: 400 },
      );
    }

    // Validar telefone (deve ter pelo menos 10 dígitos)
    if (data.phone.replace(/\D/g, "").length < 10) {
      return NextResponse.json(
        {
          success: false,
          message: "Telefone inválido. Informe DDD e número.",
          error: "INVALID_PHONE",
        },
        { status: 400 },
      );
    }

    // Verificar consentimento LGPD
    if (!data.lgpdConsent) {
      return NextResponse.json(
        {
          success: false,
          message: "É necessário concordar com o tratamento dos dados pessoais",
          error: "LGPD_CONSENT_REQUIRED",
        },
        { status: 400 },
      );
    }

    // Criar transporter
    const transporter = createTransporter();

    // Configurar email para o destinatário
    // Hostinger: o `from` precisa bater exatamente com o usuário SMTP.
    const fromEmail = process.env.SMTP_USER?.trim();
    const fromName =
      process.env.EMAIL_FROM_NAME?.trim() || "Karine Paulino Advocacia";

    // Hora de São Paulo — o servidor roda em UTC (antes saía +3h).
    const dataHora = formatDateTimeBR(new Date());

    const safeName = escapeHtml(data.name);
    const safeEmail = escapeHtml(data.email || "Não informado");
    const safePhone = escapeHtml(data.phone || "Não informado");
    const safeSubject = escapeHtml(data.subject);
    const safeMessageHtml = escapeHtml(data.message || "—").replace(
      /\n/g,
      "<br>",
    );

    const mailOptions = {
      from: `"${fromName}" <${fromEmail}>`,
      to: smtpToEmail,
      // Hostinger pode ser sensível com replyTo; para testar, comente temporariamente.
      ...(data.email ? { replyTo: `"${data.name}" <${data.email}>` } : {}),
      subject: `Novo contato do site: ${data.subject}`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background-color: #2B1208; color: white; padding: 20px; text-align: center; }
            .content { background-color: #f9f9f9; padding: 20px; margin-top: 20px; }
            .block { margin-bottom: 16px; }
            .title { font-weight: bold; color: #2B1208; margin-bottom: 6px; }
            .value { margin-top: 5px; padding: 10px; background-color: white; border-left: 3px solid #2B1208; }
            .footer { margin-top: 20px; padding: 15px; background-color: #f0f0f0; font-size: 12px; color: #666; text-align: center; }
            .mono { white-space: pre-wrap; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>Novo Contato do Site</h1>
            </div>
            <div class="content">
              <p>Olá, Karine.</p>
              <p>Um novo contato foi enviado através do formulário do site.</p>

              <div class="block">
                <div class="title">📌 Dados do solicitante</div>
                <div class="value">
                  <div><strong>Nome:</strong> ${safeName}</div>
                  <div><strong>E-mail:</strong> ${safeEmail}</div>
                  <div><strong>Telefone:</strong> ${safePhone}</div>
                  <div><strong>Assunto:</strong> ${safeSubject}</div>
                </div>
              </div>

              <div class="block">
                <div class="title">📝 Mensagem</div>
                <div class="value mono">${safeMessageHtml}</div>
              </div>

              <div class="block">
                <div class="title">🔒 Consentimentos (LGPD)</div>
                <div class="value">
                  <div>✔ Tratamento de dados pessoais: <strong>${data.lgpdConsent ? "AUTORIZADO" : "NÃO AUTORIZADO"}</strong></div>
                  <div>✔ Receber informações jurídicas (opcional): <strong>${data.marketingConsent ? "AUTORIZADO" : "NÃO AUTORIZADO"}</strong></div>
                </div>
              </div>

              <div class="block">
                <div class="title">📅 Data e hora do envio</div>
                <div class="value">${escapeHtml(dataHora)}</div>
              </div>

              <div class="block">
                <div class="title">⚠️ Observação</div>
                <div class="value">
                  Este contato foi realizado por meio do formulário institucional do site e não constitui, por si só, orientação jurídica formal.
                </div>
              </div>
            </div>
            <div class="footer">
              <p>—</p>
              <p>Sistema de Contato<br/>Site Karine Paulino Advocacia</p>
            </div>
          </div>
        </body>
        </html>
      `,
      text: `
Olá, Karine.

Um novo contato foi enviado através do formulário do site.

📌 Dados do solicitante
Nome: ${data.name}
E-mail: ${data.email || "Não informado"}
Telefone: ${data.phone || "Não informado"}
Assunto: ${data.subject}

📝 Mensagem
${data.message || "—"}

🔒 Consentimentos (LGPD)
✔ Tratamento de dados pessoais: ${data.lgpdConsent ? "AUTORIZADO" : "NÃO AUTORIZADO"}
✔ Receber informações jurídicas (opcional): ${data.marketingConsent ? "AUTORIZADO" : "NÃO AUTORIZADO"}

📅 Data e hora do envio:
${dataHora}

⚠️ Observação
Este contato foi realizado por meio do formulário institucional do site e não constitui, por si só, orientação jurídica formal.

—
Sistema de Contato
Site Karine Paulino Advocacia
      `,
    };

    // Enviar email
    await transporter.sendMail(mailOptions);

    const clientSubject =
      "Recebemos sua mensagem - Karine Paulino Advocacia (OAB/RS 137.760)";

    const clientText = `Olá, ${data.name}.

Agradecemos pelo seu contato.

Sua mensagem foi recebida com sucesso e será analisada com a atenção necessária pela equipe do escritório Karine Paulino Advocacia.

Nosso atendimento ocorre em horário comercial:
🕘 De ${HORARIO_TEXTO_LONGO}.

Caso sua solicitação seja enviada fora desse período, ela será respondida no próximo dia útil, respeitando a ordem de recebimento e a complexidade do tema apresentado.

Ressaltamos que este canal tem caráter informativo e inicial, não constituindo, neste momento, orientação jurídica formal, nos termos do Código de Ética e Disciplina da OAB.

Em breve entraremos em contato.

Atenciosamente,
Karine Paulino Advocacia
OAB/RS 137.760
`;

    const clientHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background-color: #2B1208; color: white; padding: 20px; text-align: center; }
          .content { background-color: #f9f9f9; padding: 20px; margin-top: 20px; }
          .box { margin-top: 16px; padding: 14px; background: #fff; border-left: 3px solid #2B1208; }
          .footer { margin-top: 20px; padding: 15px; background-color: #f0f0f0; font-size: 12px; color: #666; text-align: center; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Recebemos sua mensagem</h1>
          </div>
          <div class="content">
            <p>Olá, <strong>${safeName}</strong>.</p>
            <p>Agradecemos pelo seu contato.</p>
            <p>Sua mensagem foi recebida com sucesso e será analisada com a atenção necessária pela equipe do escritório <strong>Karine Paulino Advocacia</strong>.</p>

            <div class="box">
              <p><strong>Nosso atendimento ocorre em horário comercial:</strong><br>
              🕘 De ${HORARIO_TEXTO_LONGO}.</p>
              <p>Caso sua solicitação seja enviada fora desse período, ela será respondida no próximo dia útil, respeitando a ordem de recebimento e a complexidade do tema apresentado.</p>
            </div>

            <p>Ressaltamos que este canal tem caráter informativo e inicial, não constituindo, neste momento, orientação jurídica formal, nos termos do Código de Ética e Disciplina da OAB.</p>
            <p>Em breve entraremos em contato.</p>
            <p>Atenciosamente,<br>
            <strong>Karine Paulino Advocacia</strong><br>
            OAB/RS 137.760</p>
          </div>
          <div class="footer">
            <p>Este é um e-mail automático. Por favor, não responda diretamente.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    // BUG-019: auto-resposta ao cliente é best-effort, em try/catch próprio.
    // Antes, uma falha AQUI (com o e-mail à equipe já enviado acima) lançava
    // pro catch externo e devolvia 500 — o formulário mostrava erro para um
    // contato que, na verdade, JÁ tinha chegado à equipe. Um usuário vendo
    // "erro" reenviava o formulário, duplicando o e-mail à equipe. Falha na
    // cortesia ao cliente não deve mais derrubar um envio que já aconteceu.
    // Sem e-mail informado (é opcional), não há auto-resposta.
    let autoReplySent = false;
    if (data.email) {
      try {
        await transporter.sendMail({
          from: `"${fromName}" <${fromEmail}>`,
          to: data.email,
          subject: clientSubject,
          html: clientHtml,
          text: clientText,
        });
        autoReplySent = true;
      } catch (autoReplyError) {
        console.error(
          "⚠️ Mensagem enviada à equipe, mas falha na auto-resposta ao cliente:",
          autoReplyError,
        );
      }
    }

    return NextResponse.json(
      {
        success: true,
        message:
          "Mensagem enviada com sucesso! Entraremos em contato em breve.",
        autoReplySent,
      },
      { status: 200 },
    );
  } catch (error) {
    // BUG-018: nunca devolver error.message/stack a um cliente anônimo — só
    // loga no servidor. Mensagem genérica, sem detalhe de SMTP/config/banco.
    console.error("❌ ERRO SMTP COMPLETO:", error);

    return NextResponse.json(
      {
        success: false,
        message:
          "Não foi possível enviar sua mensagem agora. Tente novamente em instantes.",
        error: "INTERNAL_ERROR",
      },
      { status: 500 },
    );
  }
}

/**
 * Diagnóstico de configuração SMTP (BUG-026) — antes era público, expondo
 * a postura de configuração (quais variáveis estão setadas, `nodeEnv`) a
 * qualquer um sem autenticação. Nenhum VALOR de segredo era devolvido, mas
 * mesmo a informação booleana ("SMTP configurado? é produção?") é
 * reconhecimento útil para um atacante mirar o e-mail do escritório — não
 * deveria ser público. Restrito a ADMIN, preservando o uso como ferramenta
 * de diagnóstico operacional.
 */
export async function GET() {
  try {
    await requireAdmin();
  } catch (error) {
    return handleApiError(error);
  }
  const passwordConfigured = !!(
    process.env.SMTP_PASSWORD?.trim() || process.env.SMTP_PASS?.trim()
  );
  const fromEmail =
    process.env.SMTP_FROM_EMAIL?.trim() || process.env.EMAIL_FROM?.trim();
  const fromName =
    process.env.SMTP_FROM_NAME?.trim() || process.env.EMAIL_FROM_NAME?.trim();
  const requiredSmtpConfig = {
    SMTP_HOST: !!process.env.SMTP_HOST?.trim(),
    SMTP_USER: !!process.env.SMTP_USER?.trim(),
    SMTP_PASSWORD: passwordConfigured,
    EMAIL_ADMIN: !!process.env.EMAIL_ADMIN?.trim(),
  };

  const smtpConfig = {
    SMTP_HOST: requiredSmtpConfig.SMTP_HOST,
    SMTP_USER: requiredSmtpConfig.SMTP_USER,
    SMTP_PASSWORD: passwordConfigured,
    SMTP_PASS: !!process.env.SMTP_PASS?.trim(),
    EMAIL_FROM: !!fromEmail,
    EMAIL_FROM_NAME: !!fromName,
    EMAIL_ADMIN: requiredSmtpConfig.EMAIL_ADMIN,
    SMTP_PORT: process.env.SMTP_PORT || "465 (padrão)",
    SMTP_SECURE: process.env.SMTP_SECURE || "true (padrão)",
  };

  const allConfigured = Object.values(requiredSmtpConfig).every(Boolean);

  return NextResponse.json({
    success: true,
    message: "API de contato funcionando",
    version: "1.0.0",
    smtpConfigured: allConfigured,
    smtpConfig: smtpConfig,
    nodeEnv: process.env.NODE_ENV,
  });
}
