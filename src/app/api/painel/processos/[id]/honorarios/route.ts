import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { handleApiError, parsePositiveId } from "@/lib/api";
import {
  computeContractualFeeBase,
  createFeeConfiguration,
  listFeeConfigurations,
} from "@/lib/processos/fee-repository";
import { createFeeConfigurationSchema } from "@/lib/processos/fee-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** GET /api/painel/processos/[id]/honorarios — lista as configurações. */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requirePermission("processes", "VIEW");
    const processId = parsePositiveId((await params).id, "Processo");
    const [fees, feeBase] = await Promise.all([
      listFeeConfigurations(processId),
      // Diz à tela se há acordo vigente substituindo esta previsão — o
      // cadastro continua aqui (histórico), só deixa de valer como
      // expectativa de receita.
      computeContractualFeeBase(processId),
    ]);
    return NextResponse.json({ fees, feeBase });
  } catch (error) {
    return handleApiError(error);
  }
}

/** POST /api/painel/processos/[id]/honorarios — adiciona uma modalidade
 * (percentual/fixo/recorrente); mais de uma linha permite combinar. */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { user } = await requirePermission("processes", "EDIT");
    const processId = parsePositiveId((await params).id, "Processo");
    const parsed = createFeeConfigurationSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const fee = await createFeeConfiguration(processId, parsed.data, user.id);
    return NextResponse.json({ fee }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
