import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import {
  createClientFromBooking,
  createClientFromLead,
} from "@/lib/clientes/client-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/painel/clientes/converter — cria (ou retorna) o cliente de origem.
 * Corpo: { bookingId } para um agendamento ou { leadId } para um lead do CRM.
 * Idempotente: clicar duas vezes não duplica (devolve o cliente já existente).
 */
export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission("clients", "CREATE");
    const body = await req.json();

    const bookingId = Number(body?.bookingId);
    const leadId = Number(body?.leadId);

    if (body?.bookingId != null && Number.isInteger(bookingId)) {
      const result = await createClientFromBooking(
        bookingId,
        tenant.tenantId,
        user.id,
      );
      return NextResponse.json(result, { status: result.created ? 201 : 200 });
    }

    if (body?.leadId != null && Number.isInteger(leadId)) {
      const result = await createClientFromLead(
        leadId,
        tenant.tenantId,
        user.id,
      );
      return NextResponse.json(result, { status: result.created ? 201 : 200 });
    }

    return NextResponse.json(
      { error: "Informe bookingId ou leadId." },
      { status: 400 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
