import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Acesso restrito",
  robots: { index: false, follow: false, nocache: true },
};

export default async function AcessoSitePage() {
  // Quem já tem sessão vai direto ao painel.
  if (await getCurrentUser()) {
    redirect("/painel");
  }
  return <LoginForm />;
}
