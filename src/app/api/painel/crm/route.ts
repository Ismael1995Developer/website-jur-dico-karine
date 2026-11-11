import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTenantPermission } from "@/lib/tenant/context";
import { leadScopeWhere } from "@/lib/permissions/scope-filters";
import { handleApiError } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

/** Slug de área (seletor compartilhado do painel) → termos dos rótulos de
 * área do lead ("Direito Trabalhista - …", "Direito Penal - …"). */
const LEAD_AREA_TERMS: Record<string, string[]> = {
  trabalhista: ["Trabalhista"],
  previdenciario: ["Previdenci"],
  familia: ["Família"],
  civil: ["Civil", "Cível", "Consumidor"],
  criminal: ["Criminal", "Penal"],
  penal: ["Criminal", "Penal"],
  empresarial: ["Empresarial"],
};

/** GET /api/painel/crm — lista paginada de leads com filtros + estatísticas. */
export async function GET(req: NextRequest) {
  try {
    const { tenant, scope, scopeCtx } = await requireTenantPermission(
      "crm",
      "VIEW",
    );

    const { searchParams } = new URL(req.url);
    const temperature = searchParams.get("temperature") || undefined;
    const status = searchParams.get("status") || undefined;
    const area = searchParams.get("area")?.trim() || undefined;
    const areaTerms =
      LEAD_AREA_TERMS[searchParams.get("areaSlug")?.trim() ?? ""] ?? null;
    const q = searchParams.get("q")?.trim() || undefined;
    const includeBots = searchParams.get("includeBots") === "true";
    const page = Math.max(1, Number(searchParams.get("page")) || 1);

    const where: Prisma.LeadWhereInput = { tenantId: tenant.tenantId };
    if (temperature) where.temperature = temperature;
    if (status) where.status = status;
    if (!includeBots) where.isBot = false;
    if (areaTerms) {
      where.OR = areaTerms.flatMap((term) => [
        { declaredArea: { contains: term, mode: "insensitive" as const } },
        { inferredArea: { contains: term, mode: "insensitive" as const } },
      ]);
    } else if (area) {
      where.OR = [
        { declaredArea: { contains: area } },
        { inferredArea: { contains: area } },
      ];
    }
    if (q) {
      where.AND = [
        {
          OR: [
            { name: { contains: q } },
            { email: { contains: q } },
            { phone: { contains: q } },
            { trackingCode: { contains: q } },
          ],
        },
      ];
    }

    // Escopo (Rodada RBAC AÇÃO+ESCOPO): filtra na própria query — nunca
    // busca tudo pra esconder depois no frontend.
    const scoped = leadScopeWhere(scope, scopeCtx);
    if (scoped) Object.assign(where, scoped);

    const statsWhere: Prisma.LeadWhereInput = includeBots
      ? { tenantId: tenant.tenantId }
      : { tenantId: tenant.tenantId, isBot: false };
    if (scoped) Object.assign(statsWhere, scoped);

    const [total, rows, tempGroups] = await Promise.all([
      prisma.lead.count({ where }),
      prisma.lead.findMany({
        where,
        orderBy: { lastSeenAt: "desc" },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: {
          id: true,
          trackingCode: true,
          name: true,
          email: true,
          phone: true,
          temperature: true,
          score: true,
          status: true,
          inferredArea: true,
          declaredArea: true,
          intent: true,
          isBot: true,
          totalVisits: true,
          lastSeenAt: true,
          createdAt: true,
        },
      }),
      prisma.lead.groupBy({
        by: ["temperature"],
        where: statsWhere,
        _count: true,
      }),
    ]);

    const stats = { cold: 0, warm: 0, hot: 0 };
    for (const g of tempGroups) {
      if (g.temperature in stats) {
        stats[g.temperature as keyof typeof stats] = g._count;
      }
    }

    return NextResponse.json({
      total,
      page,
      pageSize: PAGE_SIZE,
      stats,
      leads: rows.map((l) => ({
        ...l,
        lastSeenAt: l.lastSeenAt.toISOString(),
        createdAt: l.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
