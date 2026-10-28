import Link from "next/link";
import { ChevronRight } from "lucide-react";

export interface PanelCrumb {
  label: string;
  /** Sem `href` = página atual (último nível). */
  href?: string;
}

/**
 * Trilha de navegação do painel (auditoria do Financeiro, 07.02) — mostra
 * onde o usuário está e deixa voltar a qualquer nível sem depender do
 * histórico do navegador. Cada `href` deve levar a query que preserva o
 * contexto (período, filtros). Diferente do `Breadcrumbs` do site público,
 * não emite dados estruturados de SEO.
 */
export default function PanelBreadcrumbs({ items }: { items: PanelCrumb[] }) {
  return (
    <nav aria-label="Trilha de navegação" className="text-sm">
      <ol className="flex flex-wrap items-center gap-1 text-gray-600">
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <li
              key={`${item.label}-${index}`}
              className="flex items-center gap-1"
            >
              {index > 0 && (
                <ChevronRight
                  className="h-3.5 w-3.5 text-gray-400"
                  aria-hidden
                />
              )}
              {item.href && !last ? (
                <Link
                  href={item.href}
                  className="rounded hover:text-gray-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  {item.label}
                </Link>
              ) : (
                <span
                  aria-current={last ? "page" : undefined}
                  className={last ? "font-medium text-gray-900" : undefined}
                >
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
