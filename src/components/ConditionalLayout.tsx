"use client";

import { usePathname } from "next/navigation";
import Layout from "@/components/Layout";
import { isAreaAdministrativa } from "@/config/painel";

interface ConditionalLayoutProps {
  children: React.ReactNode;
}

export default function ConditionalLayout({
  children,
}: ConditionalLayoutProps) {
  const pathname = usePathname();

  // O painel (/painel/...) usa o próprio chrome de admin, e a tela de login
  // (/acesso-site) é uma página isolada: nenhuma das duas leva header,
  // rodapé ou links do site.
  if (isAreaAdministrativa(pathname)) {
    return <>{children}</>;
  }

  return <Layout>{children}</Layout>;
}
