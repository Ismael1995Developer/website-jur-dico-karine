import { getDashboardMetrics } from "@/lib/db/dashboard-metrics";
import { requireApprovedSession } from "@/lib/auth/session-helpers";

export default async function PainelHomePage() {
  await requireApprovedSession();
  const metrics = await getDashboardMetrics();

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-primary-dark">Visão Geral</h1>
        <p className="text-sm text-gray-600 mt-1">
          Monitoramento consolidado dos módulos internos.
        </p>
      </header>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <article className="bg-white border border-gray-200 rounded-xl p-5">
          <p className="text-sm text-gray-500">Eventos de comportamento</p>
          <p className="text-3xl font-bold text-primary-dark mt-2">
            {metrics.totalBehaviorEvents}
          </p>
        </article>
        <article className="bg-white border border-gray-200 rounded-xl p-5">
          <p className="text-sm text-gray-500">Posts cadastrados</p>
          <p className="text-3xl font-bold text-primary-dark mt-2">
            {metrics.totalPosts}
          </p>
        </article>
        <article className="bg-white border border-gray-200 rounded-xl p-5">
          <p className="text-sm text-gray-500">Agendamentos recebidos</p>
          <p className="text-3xl font-bold text-primary-dark mt-2">
            {metrics.totalBookings}
          </p>
        </article>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <article className="bg-white border border-gray-200 rounded-xl p-5">
          <h2 className="text-lg font-semibold text-primary-dark mb-3">
            Leads por classificação
          </h2>
          <div className="space-y-2">
            {metrics.leadByClassification.length === 0 ? (
              <p className="text-sm text-gray-600">Sem dados no momento.</p>
            ) : (
              metrics.leadByClassification.map((item) => (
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

        <article className="bg-white border border-gray-200 rounded-xl p-5">
          <h2 className="text-lg font-semibold text-primary-dark mb-3">
            Funil CRM de agendamentos
          </h2>
          <div className="space-y-2">
            {metrics.bookingByStatus.length === 0 ? (
              <p className="text-sm text-gray-600">Sem dados no momento.</p>
            ) : (
              metrics.bookingByStatus.map((item) => (
                <div
                  key={item.status}
                  className="flex items-center justify-between text-sm"
                >
                  <span className="capitalize">
                    {item.status.replaceAll("_", " ")}
                  </span>
                  <strong>{item.total}</strong>
                </div>
              ))
            )}
          </div>
        </article>
      </section>
    </div>
  );
}
