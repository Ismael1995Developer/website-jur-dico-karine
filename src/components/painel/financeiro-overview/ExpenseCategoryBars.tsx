import { formatBRL } from "@/lib/financeiro/labels";
import {
  groupExpenseCategories,
  type CategoryAmount,
} from "@/lib/financeiro/overview";
import { formatShare } from "@/lib/financeiro/overview-presentation";
import { EmptyState, SectionCard, SERIES_COLORS } from "./parts";

const TOP_CATEGORIES = 8;

function CategoryRow({
  label,
  amount,
  percentage,
}: {
  label: string;
  amount: number;
  percentage: number;
}) {
  return (
    <li>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 truncate text-gray-700" title={label}>
          {label}
        </span>
        <span className="shrink-0 tabular-nums text-gray-900">
          {formatBRL(amount)}{" "}
          <span className="text-gray-500">· {formatShare(percentage)}</span>
        </span>
      </div>
      <div className="mt-1 h-2 rounded-full bg-gray-100" aria-hidden>
        <div
          className="h-2 rounded-full"
          style={{
            width: `${Math.min(100, Math.max(0, percentage))}%`,
            backgroundColor: SERIES_COLORS.expenses,
          }}
        />
      </div>
    </li>
  );
}

/** Despesas PAGAS no período por categoria — lista completa da API agrupada
 * em top 8 + "Outras" pela função única da F4A (`groupExpenseCategories`). */
export default function ExpenseCategoryBars({
  categories,
}: {
  categories: CategoryAmount[];
}) {
  const { top, others } = groupExpenseCategories(categories, TOP_CATEGORIES);
  return (
    <SectionCard
      titleId="despesas-categoria-titulo"
      title="Despesas por categoria"
      subtitle="Pagas no período (data de pagamento) · % do total de despesas"
    >
      {top.length === 0 ? (
        <EmptyState>Nenhuma despesa paga neste período.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {top.map((item) => (
            <CategoryRow
              key={item.category ?? "__sem_categoria__"}
              label={item.label}
              amount={item.amount}
              percentage={item.percentage}
            />
          ))}
          {others && (
            <CategoryRow
              label={`Outras (${others.categories} ${others.categories === 1 ? "categoria" : "categorias"})`}
              amount={others.amount}
              percentage={others.percentage}
            />
          )}
        </ul>
      )}
    </SectionCard>
  );
}
