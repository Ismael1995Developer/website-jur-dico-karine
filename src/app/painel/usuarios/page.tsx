import UserApprovalPanel from "@/components/painel/UserApprovalPanel";
import { requireAdminSession } from "@/lib/auth/session-helpers";

export default async function PainelUsuariosPage() {
  await requireAdminSession();
  return <UserApprovalPanel />;
}
