import Link from "next/link";
import { redirect } from "next/navigation";
import { ExternalLink, ShieldCheck, UserCircle, Users } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { LEGISPRO_LOGIN_URL } from "@/config/lawyer";
import GoogleAgendaCard from "@/components/painel/GoogleAgendaCard";

export const dynamic = "force-dynamic";

const AJUSTES = [
  {
    href: "/painel/perfil",
    titulo: "Meu perfil",
    descricao: "Nome, foto e senha da sua conta.",
    icone: UserCircle,
  },
  {
    href: "/painel/usuarios",
    titulo: "Usuários",
    descricao: "Quem pode entrar no painel do site.",
    icone: Users,
  },
  {
    href: "/painel/cargos",
    titulo: "Cargos e permissões",
    descricao: "O que cada cargo pode ver e editar.",
    icone: ShieldCheck,
  },
];

export default async function AjustesPage() {
  const user = await getCurrentUser();
  // Área administrativa: somente ADMIN.
  if (!user || user.role !== "ADMIN") {
    redirect("/painel");
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Ajustes do site</h1>
        <p className="mt-1 text-sm text-gray-600">
          Contas, acessos e integrações do painel do site.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {AJUSTES.map(({ href, titulo, descricao, icone: Icone }) => (
          <Link
            key={href}
            href={href}
            className="flex flex-col gap-2 rounded-2xl border border-gray-200 bg-white p-5 transition-colors hover:border-gray-300 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <Icone className="h-6 w-6 text-primary" aria-hidden="true" />
            <span className="font-semibold text-gray-900">{titulo}</span>
            <span className="text-sm text-gray-600">{descricao}</span>
          </Link>
        ))}
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-gray-900">Integrações</h2>
        <GoogleAgendaCard />
      </section>

      <p className="text-sm text-gray-600">
        Processos, clientes, prazos e financeiro ficam no LegisPro.{" "}
        <a
          href={LEGISPRO_LOGIN_URL}
          className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
        >
          Abrir o LegisPro
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </p>
    </div>
  );
}
