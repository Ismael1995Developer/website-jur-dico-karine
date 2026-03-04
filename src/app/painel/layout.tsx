import Link from "next/link";
import { ReactNode } from "react";
import PainelLogoutButton from "@/components/painel/PainelLogoutButton";
import { requireApprovedSession } from "@/lib/auth/session-helpers";

export default async function PainelLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await requireApprovedSession();
  const isAdmin = session.user.role === "admin";

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <aside className="lg:col-span-3">
            <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4 lg:sticky lg:top-24">
              <div>
                <h2 className="text-lg font-bold text-primary-dark">
                  Painel Interno
                </h2>
                <p className="text-sm text-gray-600 mt-1">
                  {session.user.email}
                </p>
              </div>

              <nav className="space-y-2">
                <Link
                  href="/painel"
                  className="block rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
                >
                  Visão Geral
                </Link>
                <Link
                  href="/painel/leads"
                  className="block rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
                >
                  Leads e KPIs
                </Link>
                <Link
                  href="/painel/posts"
                  className="block rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
                >
                  Gestão de Posts
                </Link>
                <Link
                  href="/painel/agendamentos"
                  className="block rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
                >
                  CRM Agendamentos
                </Link>
                {isAdmin ? (
                  <Link
                    href="/painel/usuarios"
                    className="block rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
                  >
                    Aprovação de Usuários
                  </Link>
                ) : null}
              </nav>

              <PainelLogoutButton />
            </div>
          </aside>

          <section className="lg:col-span-9">{children}</section>
        </div>
      </div>
    </main>
  );
}
