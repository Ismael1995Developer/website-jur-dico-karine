import { NextRequest, NextResponse } from "next/server";
import { requireAuthOrAgentPermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import {
  listAdverseParties,
  createAdverseParty,
  createAdversePartySchema,
} from "@/lib/partes/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/partes-contrarias?q=... — busca partes para reaproveitar.
 * Agente de IA precisa de Processos › Ver. */
export async function GET(req: NextRequest) {
  try {
    await requireAuthOrAgentPermission(["processes", "VIEW"]);
    const q = new URL(req.url).searchParams.get("q") ?? undefined;
    const parties = await listAdverseParties(q);
    return NextResponse.json({ parties });
  } catch (error) {
    return handleApiError(error);
  }
}

/** POST /api/painel/partes-contrarias — cadastra uma nova parte reutilizável.
 * Agente de IA precisa de Processos › Criar ou Editar. */
export async function POST(req: NextRequest) {
  try {
    await requireAuthOrAgentPermission(
      ["processes", "CREATE"],
      ["processes", "EDIT"],
    );
    const parsed = createAdversePartySchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const party = await createAdverseParty(parsed.data);
    return NextResponse.json({ party }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
