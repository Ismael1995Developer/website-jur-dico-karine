import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { z } from "zod";

const leadCaptureSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  whatsapp: z.string().min(10),
  companyName: z.string().min(2),
  companyType: z.enum(["MEI", "Ltda", "Autônomo", "Outro"]),
  honeypot: z.string().optional(),
  lgpdConsent: z.boolean(),
});

function escapeHtml(input: string) {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function createTransporter() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const password =
    process.env.SMTP_PASSWORD?.trim() || process.env.SMTP_PASS?.trim();
  const port = Number(process.env.SMTP_PORT?.trim()) || 465;
  const secure = process.env.SMTP_SECURE?.trim() === "true" || port === 465;

  if (!host || !user || !password) {
    return null;
  }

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
    // Rate limiting
    const ip = getClientIp(request);
    if (isRateLimited(ip)) {
      return NextResponse.json(
        { success: false, error: "Muitas tentativas. Tente novamente em alguns minutos." },
        { status: 429 },
      );
    }

    const body = await request.json();

    // Honeypot check
    if (body.honeypot && body.honeypot.length > 0) {
      return NextResponse.json(
        { success: true, message: "Cadastro realizado com sucesso!" },
        { status: 200 },
      );
    }

    // Validation
    const validatedData = leadCaptureSchema.parse(body);

    if (!validatedData.lgpdConsent) {
      return NextResponse.json(
        { success: false, error: "É necessário concordar com o tratamento dos dados pessoais." },
        { status: 400 },
      );
    }

    // Send email
    const transporter = createTransporter();
    if (!transporter) {
      console.error("SMTP não configurado");
      return NextResponse.json(
        { success: false, error: "Erro na configuração do servidor." },
        { status: 500 },
      );
    }

    const adminEmail = process.env.EMAIL_ADMIN?.trim() || process.env.SMTP_USER?.trim();
    if (!adminEmail) {
      return NextResponse.json(
        { success: false, error: "Erro na configuração do servidor." },
        { status: 500 },
      );
    }

    const emailHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background-color: #8b0000; color: white; padding: 20px; text-align: center; }
            .content { background-color: #f6f2ec; padding: 20px; }
            .field { margin-bottom: 15px; }
            .label { font-weight: bold; color: #8b0000; }
            .value { margin-top: 5px; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>Novo Lead - Landing Page Empresarial</h1>
            </div>
            <div class="content">
              <div class="field">
                <div class="label">Nome:</div>
                <div class="value">${escapeHtml(validatedData.name)}</div>
              </div>
              <div class="field">
                <div class="label">Email:</div>
                <div class="value">${escapeHtml(validatedData.email)}</div>
              </div>
              <div class="field">
                <div class="label">WhatsApp:</div>
                <div class="value">${escapeHtml(validatedData.whatsapp)}</div>
              </div>
              <div class="field">
                <div class="label">Nome da Empresa:</div>
                <div class="value">${escapeHtml(validatedData.companyName)}</div>
              </div>
              <div class="field">
                <div class="label">Tipo de Empresa:</div>
                <div class="value">${escapeHtml(validatedData.companyType)}</div>
              </div>
              <div class="field">
                <div class="label">Fonte:</div>
                <div class="value">Landing Page - Direito Empresarial Caxias do Sul</div>
              </div>
            </div>
          </div>
        </body>
      </html>
    `;

    await transporter.sendMail({
      from: process.env.SMTP_FROM_EMAIL?.trim() || process.env.SMTP_USER!,
      to: adminEmail,
      subject: `Novo Lead - ${validatedData.companyName} (${validatedData.companyType})`,
      html: emailHtml,
      replyTo: validatedData.email,
    });

    // TODO: Salvar no banco de dados se houver tabela de leads

    return NextResponse.json({
      success: true,
      message: "Cadastro realizado com sucesso! Você receberá o guia por email em breve.",
    });
  } catch (error) {
    console.error("Erro ao processar lead:", error);

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: "Dados inválidos. Verifique os campos preenchidos." },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, error: "Erro ao processar solicitação. Tente novamente." },
      { status: 500 },
    );
  }
}
