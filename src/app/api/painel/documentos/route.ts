import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { documentScopeWhere } from "@/lib/permissions/scope-filters";
import { handleApiError } from "@/lib/api";
import {
  listGeneratedDocs,
  generateDocument,
} from "@/lib/documentos/document-repository";
import { generateDocumentSchema } from "@/lib/documentos/validation";
import { DOCUMENT_TYPES, type DocumentType } from "@/lib/documentos/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/documentos — documentos gerados (filtros + paginação). */
export async function GET(req: NextRequest) {
  try {
    const { tenant, scope, scopeCtx } = await requireTenantPermission(
      "documents",
      "VIEW",
    );
    const { searchParams } = new URL(req.url);

    const clientId = Number(searchParams.get("clientId")) || undefined;
    const processId = Number(searchParams.get("processId")) || undefined;
    const typeParam = searchParams.get("type");
    const type = DOCUMENT_TYPES.includes(typeParam as DocumentType)
      ? (typeParam as DocumentType)
      : undefined;
    const page = Math.max(1, Number(searchParams.get("page")) || 1);

    const result = await listGeneratedDocs(
      { clientId, processId, type, page },
      tenant.tenantId,
      documentScopeWhere(scope, scopeCtx),
    );
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

/** POST /api/painel/documentos — gera um documento a partir de um modelo. */
export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission(
      "documents",
      "CREATE",
    );
    const body = await req.json();

    const parsed = generateDocumentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const document = await generateDocument(
      parsed.data,
      tenant.tenantId,
      user.id,
    );
    return NextResponse.json({ document }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
