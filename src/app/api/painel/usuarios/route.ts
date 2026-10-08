import { NextRequest, NextResponse } from "next/server";
import { assertCanGrantAll, requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { createUserSchema } from "@/lib/users/validation";
import { createUser, listUsers } from "@/lib/users/repository";
import { resolveTenantContext } from "@/lib/tenant/context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Lista usuários (cargo/departamento/status novos). */
export async function GET() {
  try {
    await requirePermission("users", "VIEW");
    const users = await listUsers();
    return NextResponse.json({ users });
  } catch (error) {
    return handleApiError(error);
  }
}

/** Cria um usuário com cargo, departamento, superior e permissões (Épicos 02-05/33-36). */
export async function POST(req: NextRequest) {
  try {
    const { user } = await requirePermission("users", "MANAGE");
    const body = await req.json();
    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 },
      );
    }

    // Épico 50 — não conceder a um usuário uma permissão que quem está
    // criando não possui.
    await assertCanGrantAll(
      user.id,
      user.role,
      parsed.data.permissions.filter((g) => g.granted),
    );

    // Agente de IA nasce no tenant de quem o cria — a chave dele só vale lá.
    const tenantId =
      parsed.data.kind === "AI"
        ? (await resolveTenantContext(user.id)).tenantId
        : undefined;
    const result = await createUser(parsed.data, user.id, { tenantId });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
