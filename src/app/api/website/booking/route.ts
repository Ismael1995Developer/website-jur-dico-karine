import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { z } from "zod";
import { LAWYER_CONFIG } from "@/config/lawyer";
import { createWebsiteBooking } from "@/lib/db/bookings";
import { isMySqlConfigured } from "@/lib/db/mysql";

export const dynamic = "force-dynamic";

const bookingSchema = z.object({
  client: z.object({
    name: z.string().min(2).max(160),
    email: z.string().email(),
    phone: z.string().min(8).max(40),
    document: z.string().max(40).optional(),
    document_type: z.enum(["cpf", "cnpj"]).optional(),
  }),
  appointment: z.object({
    date: z.string().min(10),
    time: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/),
    duration: z.number().int().positive().max(480),
    type: z.enum([
      "initial_consultation",
      "follow_up",
      "case_analysis",
      "document_review",
    ]),
    location: z.enum(["office", "online", "client_location"]),
    notes: z.string().max(3000).optional(),
  }),
  case_info: z
    .object({
      case_type: z.enum([
        "trabalhista",
        "criminal",
        "civil",
        "familia",
        "tributario",
        "outros",
      ]),
      description: z.string().max(5000),
      urgency: z.enum(["baixa", "media", "alta", "urgente"]),
      has_documents: z.boolean(),
      documents_description: z.string().max(2000).optional(),
    })
    .optional(),
  metadata: z.object({
    source: z.literal("website"),
    ip_address: z.string().max(100).optional(),
    user_agent: z.string().max(1000).optional(),
    referrer: z.string().max(500).optional(),
    timestamp: z.string(),
  }),
});

function buildAppointmentDate(date: string, time: string): Date | null {
  const parsed = new Date(`${date}T${time}:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

function randomCode(prefix: string) {
  const suffix = Math.random().toString(36).slice(2, 10).toUpperCase();
  return `${prefix}-${Date.now()}-${suffix}`;
}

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
    host,
    port,
    secure,
    auth: {
      user,
      pass: password,
    },
  });
}

async function sendBookingEmailAlert(input: {
  bookingCode: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  appointmentDate: Date;
  appointmentType: string;
  appointmentLocation: string;
  notes?: string;
  caseType?: string;
  urgency?: string;
}) {
  const transporter = createTransporter();
  if (!transporter) {
    console.warn(
      "SMTP não configurado. Agendamento salvo sem envio de e-mail para Dra.",
    );
    return;
  }

  const safeBookingCode = escapeHtml(input.bookingCode);
  const safeClientName = escapeHtml(input.clientName);
  const safeClientEmail = escapeHtml(input.clientEmail);
  const safeClientPhone = escapeHtml(input.clientPhone);
  const safeAppointmentType = escapeHtml(input.appointmentType);
  const safeAppointmentLocation = escapeHtml(input.appointmentLocation);
  const safeNotes = escapeHtml(input.notes || "Não informado");
  const safeCaseType = escapeHtml(input.caseType || "Não informado");
  const safeUrgency = escapeHtml(input.urgency || "Não informado");

  const subject = `[Novo Agendamento] [${safeBookingCode}] ${safeClientName}`;
  const appointmentAt = input.appointmentDate.toLocaleString("pt-BR");

  await transporter.sendMail({
    from: {
      name: LAWYER_CONFIG.name,
      address: process.env.SMTP_FROM_EMAIL?.trim() || process.env.SMTP_USER!,
    },
    to: LAWYER_CONFIG.email,
    subject,
    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.5;">
        <h2>Novo agendamento no website</h2>
        <p><strong>Código:</strong> ${safeBookingCode}</p>
        <p><strong>Cliente:</strong> ${safeClientName}</p>
        <p><strong>E-mail:</strong> ${safeClientEmail}</p>
        <p><strong>Telefone:</strong> ${safeClientPhone}</p>
        <p><strong>Data/Hora:</strong> ${escapeHtml(appointmentAt)}</p>
        <p><strong>Tipo:</strong> ${safeAppointmentType}</p>
        <p><strong>Local:</strong> ${safeAppointmentLocation}</p>
        <p><strong>Área do caso:</strong> ${safeCaseType}</p>
        <p><strong>Urgência:</strong> ${safeUrgency}</p>
        <p><strong>Observações:</strong> ${safeNotes}</p>
      </div>
    `,
    text: [
      "Novo agendamento no website",
      `Código: ${input.bookingCode}`,
      `Cliente: ${input.clientName}`,
      `E-mail: ${input.clientEmail}`,
      `Telefone: ${input.clientPhone}`,
      `Data/Hora: ${appointmentAt}`,
      `Tipo: ${input.appointmentType}`,
      `Local: ${input.appointmentLocation}`,
      `Área do caso: ${input.caseType || "Não informado"}`,
      `Urgência: ${input.urgency || "Não informado"}`,
      `Observações: ${input.notes || "Não informado"}`,
    ].join("\n"),
  });
}

export async function POST(request: NextRequest) {
  try {
    if (!isMySqlConfigured()) {
      return NextResponse.json(
        {
          success: false,
          message: "Banco de dados não configurado.",
          error: {
            code: "DATABASE_NOT_CONFIGURED",
          },
        },
        { status: 503 },
      );
    }

    const payload = await request.json();
    const parsed = bookingSchema.safeParse(payload);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Dados de agendamento inválidos",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.flatten(),
          },
        },
        { status: 400 },
      );
    }

    const appointmentDate = buildAppointmentDate(
      parsed.data.appointment.date,
      parsed.data.appointment.time,
    );

    if (!appointmentDate) {
      return NextResponse.json(
        {
          success: false,
          message: "Data/hora do agendamento inválida.",
          error: { code: "INVALID_APPOINTMENT_DATE" },
        },
        { status: 400 },
      );
    }

    if (appointmentDate.getTime() < Date.now()) {
      return NextResponse.json(
        {
          success: false,
          message: "A data do agendamento não pode ser no passado.",
          error: { code: "PAST_APPOINTMENT_DATE" },
        },
        { status: 400 },
      );
    }

    const bookingCode = randomCode("BK");
    const calendarEventId = randomCode("CAL");

    const saved = await createWebsiteBooking({
      bookingCode,
      clientName: parsed.data.client.name.trim(),
      clientEmail: parsed.data.client.email.trim().toLowerCase(),
      clientPhone: parsed.data.client.phone.trim(),
      document: parsed.data.client.document,
      documentType: parsed.data.client.document_type,
      appointmentDate,
      durationMinutes: parsed.data.appointment.duration,
      appointmentType: parsed.data.appointment.type,
      appointmentLocation: parsed.data.appointment.location,
      notes: parsed.data.appointment.notes,
      caseType: parsed.data.case_info?.case_type,
      caseDescription: parsed.data.case_info?.description,
      urgency: parsed.data.case_info?.urgency,
      hasDocuments: parsed.data.case_info?.has_documents || false,
      documentsDescription: parsed.data.case_info?.documents_description,
      source: parsed.data.metadata.source,
      ipAddress:
        request.headers.get("x-forwarded-for") ||
        parsed.data.metadata.ip_address,
      userAgent:
        request.headers.get("user-agent") || parsed.data.metadata.user_agent,
      referrer: request.headers.get("referer") || parsed.data.metadata.referrer,
      calendarEventId,
      crmStatus: "novo",
      status: "processed",
    });

    try {
      await sendBookingEmailAlert({
        bookingCode: saved.bookingCode,
        clientName: saved.clientName,
        clientEmail: saved.clientEmail,
        clientPhone: saved.clientPhone,
        appointmentDate: saved.appointmentDate,
        appointmentType: saved.appointmentType,
        appointmentLocation: saved.appointmentLocation,
        notes: saved.notes || undefined,
        caseType: saved.caseType || undefined,
        urgency: saved.urgency || undefined,
      });
    } catch (emailError) {
      console.error("Falha ao enviar e-mail de novo agendamento:", emailError);
    }

    return NextResponse.json(
      {
        success: true,
        message: "Agendamento criado com sucesso.",
        data: {
          client_id: `client-${saved.id}`,
          appointment_id: `appointment-${saved.id}`,
          calendar_event_id: saved.calendarEventId || calendarEventId,
          crm_status: saved.crmStatus,
          booking_code: saved.bookingCode,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Erro na API de agendamento:", error);
    return NextResponse.json(
      {
        success: false,
        message: "Erro interno do servidor",
        error: {
          code: "INTERNAL_SERVER_ERROR",
          details: error instanceof Error ? error.message : "Erro desconhecido",
        },
      },
      { status: 500 },
    );
  }
}

export async function GET() {
  return NextResponse.json({
    success: true,
    message: "API de agendamento operacional",
    endpoints: {
      POST: "/api/website/booking",
      GET: "/api/website/booking",
    },
  });
}
