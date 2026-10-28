import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { createPartnerPayout } from "@/lib/parceiros/repository";
import { parseMoneyInput } from "@/lib/money";
import { dateOnlyKey } from "@/lib/datas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; partnerId: string }> };

const payoutSchema = z.object({
  amount: z.preprocess(
    (v) => (typeof v === "string" ? parseMoneyInput(v) : v),
    z.number().positive("Informe um valor maior que zero"),
  ),
  dueDate: z
    .string()
    .min(1, "Informe o vencimento")
    .refine((v) => dateOnlyKey(v) !== null, "Data inválida"),
  notes: z.string().trim().max(2000).optional(),
});

/** POST .../parceiros/[partnerId]/repasses — cria o lançamento a pagar
 * (despesa) referente ao repasse deste parceiro. Não marca como pago: o
 * pagamento é registrado depois, no Financeiro. */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("processes", "EDIT");
    // O repasse é uma conta a pagar: editar o processo não basta, criar
    // lançamento financeiro exige a permissão do Financeiro.
    await requireTenantPermission("finance", "CREATE");
    const values = await params;
    const processId = parsePositiveId(values.id, "Processo");
    const partnerId = parsePositiveId(values.partnerId, "Advogado parceiro");
    const parsed = payoutSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const entry = await createPartnerPayout(
      processId,
      partnerId,
      tenant.tenantId,
      parsed.data,
      user.id,
    );
    return NextResponse.json({ entry }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
