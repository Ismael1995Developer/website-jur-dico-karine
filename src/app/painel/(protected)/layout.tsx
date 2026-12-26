import { redirect } from "next/navigation";
import { ADMIN_LOGIN_PATH } from "@/config/painel";
import { getCurrentUser } from "@/lib/auth";
import { getEffectivePermissions } from "@/lib/permissions/repository";
import { cookies } from "next/headers";
import PanelShell from "@/components/painel/PanelShell";

export const dynamic = "force-dynamic";

export default async function PanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect(ADMIN_LOGIN_PATH);
  }
  // Cargo "Cliente" é papel externo (Épico 13) — sem portal ainda, não deve
  // enxergar o painel administrativo. Antes da UI de Cargos (Rodada 3) não
  // havia como atribuir esse cargo a um usuário real; agora há, então este
  // guard passa a ser alcançável de verdade.
  if (user.jobRoleName === "Cliente") {
    redirect("/");
  }
  // BUG-009: enquanto a senha temporária/de reset não for trocada, nenhuma
  // tela do painel é alcançável — só `/painel/trocar-senha` (rota irmã,
  // fora deste grupo, para não entrar em loop com este redirect).
  if (user.mustChangePassword) {
    redirect("/painel/trocar-senha");
  }
  const cookieStore = await cookies();
  const initialSidebarCollapsed =
    cookieStore.get("panel_sidebar_collapsed")?.value === "true";
  const permissions = Array.from(
    (await getEffectivePermissions(user.id)).keys(),
  );

  return (
    <PanelShell
      user={{
        name: user.name,
        email: user.email,
        role: user.role,
        avatar: user.avatar ?? null,
      }}
      permissions={permissions}
      initialSidebarCollapsed={initialSidebarCollapsed}
    >
      {children}
    </PanelShell>
  );
}
