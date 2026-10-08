import { NextRequest, NextResponse } from "next/server";
import { requireSessionAuth, AuthError } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { setActiveTenantCookie } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/auth/switch-tenant — Fase 1.2S. Troca o workspace (tenant) ativo
 * do usuário autenticado.
 *
 * `tenantId` no corpo NUNCA é aceito como autoridade por si só — é só um
 * palpite do cliente, validado aqui contra as `TenantMembership` REAIS do
 * usuário autenticado antes de virar o cookie de tenant ativo. Um usuário
 * nunca consegue "trocar" para um tenant ao qual não pertence, mesmo
 * enviando o id de outro tenant diretamente.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await requireSessionAuth();
    const body = await req.json().catch(() => ({}));
    const requestedTenantId =
      typeof body.tenantId === "string" ? body.tenantId : null;
    if (!requestedTenantId) {
      return NextResponse.json({ error: "Informe tenantId." }, { status: 400 });
    }

    const membership = await prisma.tenantMembership.findFirst({
      where: {
        userId: user.id,
        tenantId: requestedTenantId,
        active: true,
        tenant: { status: "ACTIVE" },
      },
      select: {
        id: true,
        role: true,
        tenant: { select: { id: true, slug: true, name: true } },
      },
    });
    if (!membership) {
      // 403, não 404: não confirma nem nega se o tenant existe — só que
      // este usuário não tem acesso a ele.
      throw new AuthError("Você não pertence a este workspace (tenant).", 403);
    }

    await setActiveTenantCookie(membership.tenant.id);

    return NextResponse.json({
      tenant: {
        tenantId: membership.tenant.id,
        tenantSlug: membership.tenant.slug,
        tenantName: membership.tenant.name,
        membershipRole: membership.role,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
