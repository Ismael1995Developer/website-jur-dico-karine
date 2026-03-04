import { requireApprovedSession } from "@/lib/auth/session-helpers";
import { getLeadsKpiData } from "@/lib/db/leads-kpi";

export default async function PainelLeadsPage() {
  await requireApprovedSession();
  const data = await getLeadsKpiData();

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-primary-dark">Leads e KPIs</h1>
        <p className="text-sm text-gray-600 mt-1">
          Análise do comportamento capturado no website.
        </p>
      </header>

      <section className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <article className="bg-white border border-gray-200 rounded-xl p-4">
          <p className="text-xs uppercase text-gray-500">Total de eventos</p>
          <p className="text-2xl font-bold text-primary-dark mt-2">
            {data.totalLeads}
          </p>
        </article>
        <article className="bg-white border border-gray-200 rounded-xl p-4">
          <p className="text-xs uppercase text-gray-500">Leads únicos</p>
          <p className="text-2xl font-bold text-primary-dark mt-2">
            {data.uniqueLeads}
          </p>
        </article>
        <article className="bg-white border border-gray-200 rounded-xl p-4">
          <p className="text-xs uppercase text-gray-500">Score médio</p>
          <p className="text-2xl font-bold text-primary-dark mt-2">
            {data.avgScore}
          </p>
        </article>
        <article className="bg-white border border-gray-200 rounded-xl p-4">
          <p className="text-xs uppercase text-gray-500">Probabilidade média</p>
          <p className="text-2xl font-bold text-primary-dark mt-2">
            {data.avgProbability}%
          </p>
        </article>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <article className="lg:col-span-1 bg-white border border-gray-200 rounded-xl p-5">
          <h2 className="text-lg font-semibold text-primary-dark mb-3">
            Classificação
          </h2>
          <div className="space-y-2">
            {data.byClassification.length === 0 ? (
              <p className="text-sm text-gray-600">Sem dados registrados.</p>
            ) : (
              data.byClassification.map((item) => (
                <div
                  key={item.classification}
                  className="flex items-center justify-between text-sm"
                >
                  <span className="capitalize">{item.classification}</span>
                  <strong>{item.total}</strong>
                </div>
              ))
            )}
          </div>
        </article>

        <article className="lg:col-span-2 bg-white border border-gray-200 rounded-xl p-5 overflow-x-auto">
          <h2 className="text-lg font-semibold text-primary-dark mb-3">
            Últimos eventos
          </h2>
          <table className="min-w-full text-sm">
            <thead className="border-b border-gray-200">
              <tr>
                <th className="text-left py-2 pr-4">Tracking</th>
                <th className="text-left py-2 pr-4">Classificação</th>
                <th className="text-left py-2 pr-4">Score</th>
                <th className="text-left py-2 pr-4">Área</th>
                <th className="text-left py-2">Data</th>
              </tr>
            </thead>
            <tbody>
              {data.recentLeads.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-4 text-gray-600">
                    Ainda não há eventos persistidos no banco.
                  </td>
                </tr>
              ) : (
                data.recentLeads.map((lead) => (
                  <tr key={lead.id} className="border-b border-gray-100">
                    <td className="py-2 pr-4 font-mono text-xs">
                      {lead.trackingCode}
                    </td>
                    <td className="py-2 pr-4 capitalize">
                      {lead.classification}
                    </td>
                    <td className="py-2 pr-4">{lead.score}</td>
                    <td className="py-2 pr-4">{lead.legalType || "-"}</td>
                    <td className="py-2">
                      {new Date(lead.createdAt).toLocaleString("pt-BR")}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </article>
      </section>
    </div>
  );
}
