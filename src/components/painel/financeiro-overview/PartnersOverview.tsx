import { formatBRL } from "@/lib/financeiro/labels";
import type { PartnerOverviewItem } from "@/lib/financeiro/overview";
import { PARTNER_SHARE_NOTICE } from "@/lib/financeiro/overview-presentation";
import { EmptyState, SectionCard } from "./parts";

/** Participação FIXA: valor contratado do processo, sem período — mostrado à
 * parte, nunca somado à participação apurada (que é só percentual). */
function FixedBadge({ item }: { item: PartnerOverviewItem }) {
  if (!item.hasFixedParticipation) return null;
  return (
    <span className="mt-1 inline-flex max-w-full rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-xs text-violet-800">
      Participação fixa contratada: {formatBRL(item.fixedAgreedTotal)}
    </span>
  );
}

const COLUMNS = [
  { key: "shareOnRealizedRevenue", label: "Participação apurada" },
  { key: "payoutsPaid", label: "Repasses pagos" },
  { key: "payoutsOpen", label: "Repasses em aberto" },
] as const;

/**
 * Advogados parceiros: três números SEPARADOS (F4A). "A repassar" não existe
 * aqui de propósito — apurado e repassado não são comparáveis no modelo atual.
 */
export default function PartnersOverview({
  items,
}: {
  items: PartnerOverviewItem[];
}) {
  return (
    <SectionCard
      titleId="parceiros-titulo"
      title="Advogados parceiros"
      subtitle={PARTNER_SHARE_NOTICE}
    >
      {items.length === 0 ? (
        <EmptyState>Nenhum advogado parceiro vinculado a processos.</EmptyState>
      ) : (
        <>
          {/* Desktop/tablet: tabela */}
          <div className="hidden md:block">
            <table className="w-full text-sm">
              <caption className="sr-only">
                Participação e repasses por advogado parceiro
              </caption>
              <thead className="text-left text-xs text-gray-500">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Advogado
                  </th>
                  {COLUMNS.map((column) => (
                    <th
                      key={column.key}
                      scope="col"
                      className="py-2 pl-3 text-right font-medium"
                    >
                      {column.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.map((item) => (
                  <tr key={item.lawyerId}>
                    <th
                      scope="row"
                      className="py-2 pr-3 text-left align-top font-medium text-gray-900"
                    >
                      {item.name}
                      <div>
                        <FixedBadge item={item} />
                      </div>
                    </th>
                    {COLUMNS.map((column) => (
                      <td
                        key={column.key}
                        className="py-2 pl-3 text-right align-top tabular-nums text-gray-800"
                      >
                        {formatBRL(item[column.key])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Celular: cartões */}
          <ul className="space-y-2 md:hidden">
            {items.map((item) => (
              <li
                key={item.lawyerId}
                className="rounded-lg border border-gray-100 p-3"
              >
                <p className="font-medium text-gray-900">{item.name}</p>
                <FixedBadge item={item} />
                <dl className="mt-2 space-y-1 text-sm">
                  {COLUMNS.map((column) => (
                    <div
                      key={column.key}
                      className="flex items-baseline justify-between gap-3"
                    >
                      <dt className="text-gray-600">{column.label}</dt>
                      <dd className="tabular-nums text-gray-900">
                        {formatBRL(item[column.key])}
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>

          <p className="mt-3 text-xs text-gray-500">
            Participação apurada: percentual do parceiro sobre parcelas de
            acordo recebidas no período. Repasses pagos: no período. Repasses em
            aberto: posição de hoje.
          </p>
        </>
      )}
    </SectionCard>
  );
}
