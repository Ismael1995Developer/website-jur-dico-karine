import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  countWebsiteBookings,
  getWebsiteBookingStats,
  listWebsiteBookings,
  updateWebsiteBookingCrmStatus,
} from "@/lib/db/bookings";
import { requireApprovedApiSession } from "@/lib/auth/session-helpers";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  bookingId: z.coerce.number().int().positive(),
  crmStatus: z.enum(["novo", "contato_realizado", "agendado", "encerrado"]),
});

function mapBooking(
  record: Awaited<ReturnType<typeof listWebsiteBookings>>[number],
) {
  const createdAtIso = record.createdAt.toISOString();
  return {
    id: String(record.id),
    client_id: `client-${record.id}`,
    appointment_id: `appointment-${record.id}`,
    calendar_event_id: record.calendarEventId || `calendar-${record.id}`,
    crm_status: record.crmStatus,
    created_at: createdAtIso,
    processed_at: createdAtIso,
    bookingCode: record.bookingCode,
    clientName: record.clientName,
    clientEmail: record.clientEmail,
    clientPhone: record.clientPhone,
    appointmentDate: record.appointmentDate,
    appointmentType: record.appointmentType,
    appointmentLocation: record.appointmentLocation,
    crmStatus: record.crmStatus,
    status: record.status,
    createdAt: createdAtIso,
    notes: record.notes,
    caseType: record.caseType,
    urgency: record.urgency,
  };
}

export async function GET(request: NextRequest) {
  const auth = await requireApprovedApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const statusValue = searchParams.get("status");
    const status =
      statusValue === "pending" ||
      statusValue === "processed" ||
      statusValue === "failed"
        ? statusValue
        : undefined;

    const limit = Number(searchParams.get("limit") || 20);
    const offset = Number(searchParams.get("offset") || 0);

    const [bookings, total, statistics] = await Promise.all([
      listWebsiteBookings({ status, limit, offset }),
      countWebsiteBookings({ status }),
      getWebsiteBookingStats(),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        bookings: bookings.map(mapBooking),
        pagination: {
          total,
          limit,
          offset,
          hasMore: offset + limit < total,
        },
        statistics,
      },
    });
  } catch (error) {
    console.error("Erro ao buscar agendamentos:", error);
    return NextResponse.json(
      {
        success: false,
        error: "BOOKINGS_FETCH_ERROR",
      },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireApprovedApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const payload = await request.json();
    const parsed = patchSchema.safeParse(payload);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "VALIDATION_ERROR",
          details: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    const updated = await updateWebsiteBookingCrmStatus({
      bookingId: parsed.data.bookingId,
      crmStatus: parsed.data.crmStatus,
    });

    if (!updated) {
      return NextResponse.json(
        {
          success: false,
          error: "BOOKING_NOT_FOUND",
        },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      message: "Status CRM atualizado com sucesso.",
    });
  } catch (error) {
    console.error("Erro ao atualizar CRM status:", error);
    return NextResponse.json(
      {
        success: false,
        error: "BOOKING_UPDATE_ERROR",
      },
      { status: 500 },
    );
  }
}
