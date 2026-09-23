import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantPermission } from "@/lib/tenant/context";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import { handleApiError } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** POST /api/painel/crm/[id]/notes — adiciona uma anotação ao lead. */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant, scope, scopeCtx } = await requireTenantPermission(
      "crm",
      "EDIT",
    );
    const { id } = await params;

    const lead = await prisma.lead.findFirst({
      where: { id: Number(id), tenantId: tenant.tenantId },
      select: { assignedToId: true },
    });
    if (!lead) {
      return NextResponse.json(
        { error: "Lead não encontrado." },
        { status: 404 },
      );
    }
    if (!isOwnerInScope(scope, lead.assignedToId, scopeCtx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este lead." },
        { status: 403 },
      );
    }

    const body = await req.json().catch(() => ({}));

    const text = typeof body.body === "string" ? body.body.trim() : "";
    if (!text) {
      return NextResponse.json(
        { error: "A anotação não pode ser vazia." },
        { status: 400 },
      );
    }

    const note = await prisma.leadNote.create({
      data: {
        leadId: Number(id),
        authorId: user.id,
        body: text,
      },
      include: { author: { select: { name: true } } },
    });

    return NextResponse.json({
      note: {
        id: note.id,
        body: note.body,
        author: note.author?.name ?? "—",
        createdAt: note.createdAt.toISOString(),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
