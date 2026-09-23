import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import {
  listTemplates,
  createTemplate,
} from "@/lib/documentos/template-repository";
import { createTemplateSchema } from "@/lib/documentos/validation";
import { DOCUMENT_TYPES, type DocumentType } from "@/lib/documentos/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/documentos/modelos — lista de modelos (filtros + paginação). */
export async function GET(req: NextRequest) {
  try {
    const { tenant } = await requireTenantPermission("documents", "VIEW");
    const { searchParams } = new URL(req.url);

    const q = searchParams.get("q")?.trim() || undefined;
    const typeParam = searchParams.get("type");
    const type = DOCUMENT_TYPES.includes(typeParam as DocumentType)
      ? (typeParam as DocumentType)
      : undefined;
    const area = searchParams.get("area")?.trim() || undefined;
    const onlyActive = searchParams.get("onlyActive") === "true";
    const page = Math.max(1, Number(searchParams.get("page")) || 1);

    const result = await listTemplates(
      { q, type, area, onlyActive, page },
      tenant.tenantId,
    );
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

/** POST /api/painel/documentos/modelos — cria um modelo. */
export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission(
      "documents",
      "CREATE",
    );
    const body = await req.json();

    const parsed = createTemplateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const template = await createTemplate(
      parsed.data,
      tenant.tenantId,
      user.id,
    );
    return NextResponse.json({ template }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
