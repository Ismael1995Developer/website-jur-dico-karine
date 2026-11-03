import { redirect } from "next/navigation";
import ChatHome from "@/components/painel/chat/ChatHome";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions/engine";
import { getEffectivePermissions } from "@/lib/permissions/repository";

export const dynamic = "force-dynamic";

export default async function ChatPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/painel/login");
  const canConnect = user.role === "ADMIN";
  const permissions = await getEffectivePermissions(user.id);
  const canSend = canConnect || can(permissions, "chat", "CREATE") != null;
  return <ChatHome canConnect={canConnect} canSend={canSend} />;
}
