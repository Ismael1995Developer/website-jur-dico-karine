import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";

// Configuração do transporter SMTP
function createTransporter() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 465,
    secure: process.env.SMTP_SECURE === "true" || true, // true para porta 465, false para outras portas
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASSWORD,
    },
  });
}

// Interface para os dados do formulário de contato
interface ContactFormData {
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  lgpdConsent: boolean;
  marketingConsent?: boolean;
}

export async function POST(request: NextRequest) {
  try {
    // Verificar se as variáveis de ambiente estão configuradas
    if (
      !process.env.SMTP_HOST ||
      !process.env.SMTP_USER ||
      !process.env.SMTP_PASSWORD ||
      !process.env.SMTP_TO_EMAIL
    ) {
      console.error("❌ Variáveis de ambiente SMTP não configuradas");
      return NextResponse.json(
        {
          success: false,
          message: "Configuração de email não encontrada",
          error: "SMTP_NOT_CONFIGURED",
        },
        { status: 500 },
      );
    }

    // Parse dos dados
    const data: ContactFormData = await request.json();

    // Validação básica
    if (!data.name || !data.email || !data.subject || !data.message) {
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
    if (!emailRegex.test(data.email)) {
      return NextResponse.json(
        {
          success: false,
          message: "Email inválido",
          error: "INVALID_EMAIL",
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
    const mailOptions = {
      from: `"${process.env.SMTP_FROM_NAME || "Site Karine Paulino"}" <${process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER}>`,
      to: process.env.SMTP_TO_EMAIL,
      replyTo: data.email,
      subject: `Nova mensagem de contato: ${data.subject}`,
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
            .field { margin-bottom: 15px; }
            .label { font-weight: bold; color: #2B1208; }
            .value { margin-top: 5px; padding: 10px; background-color: white; border-left: 3px solid #2B1208; }
            .footer { margin-top: 20px; padding: 15px; background-color: #f0f0f0; font-size: 12px; color: #666; text-align: center; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>Nova Mensagem de Contato</h1>
            </div>
            <div class="content">
              <div class="field">
                <div class="label">Nome:</div>
                <div class="value">${data.name}</div>
              </div>
              <div class="field">
                <div class="label">Email:</div>
                <div class="value">${data.email}</div>
              </div>
              <div class="field">
                <div class="label">Telefone:</div>
                <div class="value">${data.phone || "Não informado"}</div>
              </div>
              <div class="field">
                <div class="label">Assunto:</div>
                <div class="value">${data.subject}</div>
              </div>
              <div class="field">
                <div class="label">Mensagem:</div>
                <div class="value">${data.message.replace(/\n/g, "<br>")}</div>
              </div>
              <div class="field">
                <div class="label">Consentimento Marketing:</div>
                <div class="value">${data.marketingConsent ? "Sim" : "Não"}</div>
              </div>
            </div>
            <div class="footer">
              <p>Esta mensagem foi enviada através do formulário de contato do site.</p>
              <p>Data: ${new Date().toLocaleString("pt-BR")}</p>
            </div>
          </div>
        </body>
        </html>
      `,
      text: `
Nova mensagem de contato

Nome: ${data.name}
Email: ${data.email}
Telefone: ${data.phone || "Não informado"}
Assunto: ${data.subject}

Mensagem:
${data.message}

Consentimento Marketing: ${data.marketingConsent ? "Sim" : "Não"}

Data: ${new Date().toLocaleString("pt-BR")}
      `,
    };

    // Enviar email
    await transporter.sendMail(mailOptions);

    console.log(
      "✅ Email enviado com sucesso para:",
      process.env.SMTP_TO_EMAIL,
    );

    return NextResponse.json(
      {
        success: true,
        message:
          "Mensagem enviada com sucesso! Entraremos em contato em breve.",
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("❌ Erro ao enviar email:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Erro ao enviar mensagem. Tente novamente mais tarde.",
        error: error instanceof Error ? error.message : "Erro desconhecido",
      },
      { status: 500 },
    );
  }
}

// Endpoint para verificar status da API
export async function GET() {
  return NextResponse.json({
    success: true,
    message: "API de contato funcionando",
    version: "1.0.0",
    smtpConfigured: !!(
      process.env.SMTP_HOST &&
      process.env.SMTP_USER &&
      process.env.SMTP_PASSWORD
    ),
  });
}
