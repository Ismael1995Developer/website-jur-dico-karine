import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import RoleManager from "@/components/painel/RoleManager";

export const dynamic = "force-dynamic";

export default async function CargosPage() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    redirect("/painel");
  }
  return <RoleManager />;
}
