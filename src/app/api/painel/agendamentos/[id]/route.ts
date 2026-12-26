import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { getDepartmentPeerIds } from "@/lib/permissions/repository";
import {
  isOwnerInScope,
  type ScopeContext,
} from "@/lib/permissions/scope-filters";
import { handleApiError } from "@/lib/api";
import { LAWYER_CONFIG } from "@/config/lawyer";
import {
  pushAndNotifyBooking,
  syncBooking,
  removeBookingEvent,
} from "@/lib/agendamentos/google-agenda";
import { formatDateBR } from "@/lib/datas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const STATUSES = ["NOVO", "CONFIRMADO", "CONCLUIDO", "CANCELADO"];

function escapeHtml(input: string) {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

async function buildScopeContext(
  userId: number,
  scope: string,
): Promise<ScopeContext> {
  return {
    userId,
    departmentPeerIds:
      scope === "DEPARTMENT" ? await getDepartmentPeerIds(userId) : [],
  };
}

interface BookingRecord {
  clientName: string;
  clientEmail: string;
  preferredDate: string;
  preferredTime: string;
  consultationType: string;
}

/**
 * Avisa o cliente, por e-mail, do horário confirmado e de como cancelar
 * (via WhatsApp). Best-effort: erro de e-mail não derruba a operação.
 */
async function notifyClientConfirmation(
  booking: BookingRecord,
): Promise<boolean> {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const password =
    process.env.SMTP_PASSWORD?.trim() || process.env.SMTP_PASS?.trim();
  if (!host || !user || !password) {
    console.warn("⚠️ Confirmação não enviada: SMTP não configurado.");
    return false;
  }

  try {
    const port = Number(process.env.SMTP_PORT?.trim()) || 465;
    const secure = process.env.SMTP_SECURE?.trim() === "true" || port === 465;
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass: password },
    });

    const fromName =
      process.env.EMAIL_FROM_NAME?.trim() || "Karine Paulino Advocacia";
    const data = formatDateBR(booking.preferredDate);
    const tipo =
      booking.consultationType === "online" ? "Online" : "Presencial";
    const waLink = `https://wa.me/${LAWYER_CONFIG.whatsapp}`;
    const safeName = escapeHtml(booking.clientName);

    await transporter.sendMail({
      from: `"${fromName}" <${user}>`,
      to: booking.clientEmail,
      subject: "Seu agendamento foi confirmado — Karine Paulino Advocacia",
      html: `
        <!DOCTYPE html><html><head><meta charset="utf-8"><style>
          body{font-family:Arial,sans-serif;line-height:1.6;color:#333}
          .container{max-width:600px;margin:0 auto;padding:20px}
          .header{background:#8B0000;color:#fff;padding:20px;text-align:center}
          .content{background:#f9f9f9;padding:20px;margin-top:20px}
          .box{margin-top:16px;padding:14px;background:#fff;border-left:3px solid #8B0000}
          .btn{display:inline-block;margin-top:14px;background:#25D366;color:#fff;
               text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:bold}
          .footer{margin-top:20px;padding:15px;background:#f0f0f0;font-size:12px;color:#666;text-align:center}
        </style></head><body><div class="container">
          <div class="header"><h1>Agendamento confirmado ✅</h1></div>
          <div class="content">
            <p>Olá, <strong>${safeName}</strong>.</p>
            <p>Seu atendimento com <strong>${escapeHtml(LAWYER_CONFIG.name)}</strong> foi <strong>agendado e confirmado</strong> para o horário abaixo:</p>
            <div class="box">
              <div><strong>📅 Data:</strong> ${escapeHtml(data)}</div>
              <div><strong>🕒 Horário:</strong> ${escapeHtml(booking.preferredTime)}</div>
              <div><strong>📍 Atendimento:</strong> ${tipo}</div>
            </div>
            <p style="margin-top:16px">
              Caso precise <strong>cancelar ou remarcar</strong>, entre em contato pelo
              WhatsApp <strong>${escapeHtml(LAWYER_CONFIG.phone)}</strong> e faça a solicitação.
            </p>
            <a class="btn" href="${waLink}" target="_blank" rel="noopener noreferrer">Falar no WhatsApp</a>
            <p style="margin-top:18px">Atenciosamente,<br><strong>Karine Paulino Advocacia</strong><br>OAB/RS ${escapeHtml(LAWYER_CONFIG.oabNumber)}</p>
          </div>
          <div class="footer"><p>Este é um e-mail automático. Para cancelar/remarcar, use o WhatsApp acima.</p></div>
        </div></body></html>`,
      text:
        `Olá, ${booking.clientName}.\n\n` +
        `Seu atendimento com ${LAWYER_CONFIG.name} foi agendado e confirmado para:\n` +
        `Data: ${data}\nHorário: ${booking.preferredTime}\nAtendimento: ${tipo}\n\n` +
        `Caso precise cancelar ou remarcar, entre em contato pelo WhatsApp ${LAWYER_CONFIG.phone} e faça a solicitação.\n\n` +
        `Atenciosamente,\nKarine Paulino Advocacia\nOAB/RS ${LAWYER_CONFIG.oabNumber}`,
    });

    return true;
  } catch (error) {
    console.error("❌ Falha ao enviar confirmação ao cliente:", error);
    return false;
  }
}

/**
 * Atualiza um agendamento: status e/ou data, horário e tipo de atendimento.
 * Se `notifyClient` for true, envia e-mail ao cliente com o horário confirmado.
 */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user, scope } = await requirePermission("appointments", "EDIT");
    const { id } = await params;
    const numId = Number(id);

    // Escopo (Rodada RBAC AÇÃO+ESCOPO): `Booking.lawyerId` é o "responsável"
    // real do agendamento (mesmo campo que a página pública resolve no
    // BUG-004) — checado ANTES de qualquer mutação, igual ao padrão já
    // usado em processos/[id]/route.ts.
    const existing = await prisma.booking.findUnique({
      where: { id: numId },
      select: { lawyerId: true, status: true, googleEventId: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Agendamento não encontrado." },
        { status: 404 },
      );
    }
    const ctx = await buildScopeContext(user.id, scope);
    if (!isOwnerInScope(scope, existing.lawyerId, ctx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este agendamento." },
        { status: 403 },
      );
    }

    const body = await req.json();

    const data: {
      status?: string;
      preferredDate?: string;
      preferredTime?: string;
      consultationType?: string;
    } = {};

    if (body.status !== undefined) {
      const status = String(body.status).toUpperCase();
      if (!STATUSES.includes(status)) {
        return NextResponse.json(
          { error: "Status inválido." },
          { status: 400 },
        );
      }
      data.status = status;
    }

    if (body.preferredDate !== undefined) {
      const d = String(body.preferredDate).trim();
      if (!d || isNaN(new Date(d).getTime())) {
        return NextResponse.json({ error: "Data inválida." }, { status: 400 });
      }
      data.preferredDate = d;
    }

    if (body.preferredTime !== undefined) {
      const t = String(body.preferredTime).trim();
      if (!/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/.test(t)) {
        return NextResponse.json(
          { error: "Horário inválido (use HH:MM)." },
          { status: 400 },
        );
      }
      data.preferredTime = t;
    }

    if (body.consultationType !== undefined) {
      data.consultationType =
        body.consultationType === "online" ? "online" : "presencial";
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json(
        { error: "Nada para atualizar." },
        { status: 400 },
      );
    }

    const prev = existing;

    const booking = await prisma.booking.update({
      where: { id: numId },
      data,
    });

    let emailSent = false;
    if (body.notifyClient) {
      emailSent = await notifyClientConfirmation(booking);
    }

    // Espelha a mudança no Google Agenda (idempotente, best-effort).
    try {
      const becameConfirmed =
        prev?.status !== "CONFIRMADO" && booking.status === "CONFIRMADO";
      if (booking.status === "CANCELADO") {
        // removeBookingEvent só desfaz o vínculo se o Google confirmou a
        // exclusão — zerar sempre deixava o evento órfão quando o Google
        // estava fora do ar/desconectado.
        await removeBookingEvent(numId);
      } else if (becameConfirmed) {
        // Confirmou agora → cria o evento + avisa o escritório.
        await pushAndNotifyBooking(numId);
      } else if (booking.status === "CONFIRMADO" && booking.googleEventId) {
        // Já confirmado e mudou data/hora → atualiza sem duplicar.
        await syncBooking(numId);
      }
    } catch (syncError) {
      console.error(
        "Agendamento atualizado, mas falha ao sincronizar com o Google:",
        syncError,
      );
    }

    return NextResponse.json({ booking, emailSent });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * Exclui um agendamento (e o respectivo evento do Google Agenda).
 *
 * Rodada RBAC AÇÃO+ESCOPO: `appointments:DELETE` foi adicionado ao catálogo
 * (antes não existia — a rota ficava em `requireAuth`, sem ação nem escopo).
 * Migrado para `requirePermission` + `isOwnerInScope` sobre `lawyerId`, mesmo
 * padrão do PATCH acima.
 */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { user, scope } = await requirePermission("appointments", "DELETE");
    const { id } = await params;
    const numId = Number(id);

    const existing = await prisma.booking.findUnique({
      where: { id: numId },
      select: { lawyerId: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Agendamento não encontrado." },
        { status: 404 },
      );
    }
    const ctx = await buildScopeContext(user.id, scope);
    if (!isOwnerInScope(scope, existing.lawyerId, ctx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este agendamento." },
        { status: 403 },
      );
    }

    // Remove o evento do Google antes de apagar (best-effort).
    try {
      await removeBookingEvent(numId);
    } catch (syncError) {
      console.error("Falha ao remover evento do Google:", syncError);
    }
    await prisma.booking.delete({ where: { id: numId } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
