"use client";

import { useEffect, useState } from "react";

type BookingStatus = "pending" | "processed" | "failed";
type CrmStatus = "novo" | "contato_realizado" | "agendado" | "encerrado";

interface BookingItem {
  id: string;
  bookingCode: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  appointmentDate: string;
  appointmentType: string;
  status: BookingStatus;
  crmStatus: CrmStatus;
  createdAt: string;
}

export default function AppointmentsCRM() {
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [stats, setStats] = useState<{
    total: number;
    processed: number;
    pending: number;
    failed: number;
    successRate: number;
  } | null>(null);

  async function loadBookings() {
    setLoading(true);
    setFeedback("");
    try {
      const response = await fetch("/api/website/bookings?limit=50", {
        cache: "no-store",
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Erro ao carregar agendamentos.");
      }

      setBookings(result.data.bookings || []);
      setStats(result.data.statistics || null);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Erro inesperado.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBookings();
  }, []);

  async function updateCrmStatus(bookingId: string, crmStatus: CrmStatus) {
    try {
      const response = await fetch("/api/website/bookings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId,
          crmStatus,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Falha ao atualizar status CRM.");
      }
      setFeedback("Status CRM atualizado com sucesso.");
      await loadBookings();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Erro inesperado.");
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-primary-dark">
          CRM Agendamentos
        </h1>
        <p className="text-sm text-gray-600 mt-1">
          Registros de agendamentos do site com acompanhamento operacional.
        </p>
      </header>

      {feedback ? (
        <div className="rounded-lg border border-yellow-200 bg-yellow-50 text-yellow-800 px-4 py-3 text-sm">
          {feedback}
        </div>
      ) : null}

      <section className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <article className="bg-white border border-gray-200 rounded-xl p-4">
          <p className="text-xs uppercase text-gray-500">Total</p>
          <p className="text-2xl font-bold text-primary-dark mt-2">
            {stats?.total ?? 0}
          </p>
        </article>
        <article className="bg-white border border-gray-200 rounded-xl p-4">
          <p className="text-xs uppercase text-gray-500">Processados</p>
          <p className="text-2xl font-bold text-primary-dark mt-2">
            {stats?.processed ?? 0}
          </p>
        </article>
        <article className="bg-white border border-gray-200 rounded-xl p-4">
          <p className="text-xs uppercase text-gray-500">Pendentes</p>
          <p className="text-2xl font-bold text-primary-dark mt-2">
            {stats?.pending ?? 0}
          </p>
        </article>
        <article className="bg-white border border-gray-200 rounded-xl p-4">
          <p className="text-xs uppercase text-gray-500">Falhas</p>
          <p className="text-2xl font-bold text-primary-dark mt-2">
            {stats?.failed ?? 0}
          </p>
        </article>
        <article className="bg-white border border-gray-200 rounded-xl p-4">
          <p className="text-xs uppercase text-gray-500">Taxa sucesso</p>
          <p className="text-2xl font-bold text-primary-dark mt-2">
            {Math.round(stats?.successRate ?? 0)}%
          </p>
        </article>
      </section>

      <section className="bg-white border border-gray-200 rounded-xl p-5 overflow-x-auto">
        <h2 className="text-lg font-semibold text-primary-dark mb-4">
          Lista de agendamentos
        </h2>
        <table className="min-w-full text-sm">
          <thead className="border-b border-gray-200">
            <tr>
              <th className="text-left py-2 pr-3">Código</th>
              <th className="text-left py-2 pr-3">Cliente</th>
              <th className="text-left py-2 pr-3">Contato</th>
              <th className="text-left py-2 pr-3">Data/Hora</th>
              <th className="text-left py-2 pr-3">Tipo</th>
              <th className="text-left py-2 pr-3">Status API</th>
              <th className="text-left py-2 pr-3">CRM</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="py-4 text-gray-600">
                  Carregando agendamentos...
                </td>
              </tr>
            ) : bookings.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-4 text-gray-600">
                  Nenhum agendamento encontrado.
                </td>
              </tr>
            ) : (
              bookings.map((booking) => (
                <tr key={booking.id} className="border-b border-gray-100">
                  <td className="py-2 pr-3 font-mono text-xs">
                    {booking.bookingCode}
                  </td>
                  <td className="py-2 pr-3">
                    <div className="font-medium">{booking.clientName}</div>
                    <div className="text-xs text-gray-500">
                      {new Date(booking.createdAt).toLocaleString("pt-BR")}
                    </div>
                  </td>
                  <td className="py-2 pr-3">
                    <div>{booking.clientEmail}</div>
                    <div className="text-xs text-gray-500">
                      {booking.clientPhone}
                    </div>
                  </td>
                  <td className="py-2 pr-3">
                    {new Date(booking.appointmentDate).toLocaleString("pt-BR")}
                  </td>
                  <td className="py-2 pr-3">{booking.appointmentType}</td>
                  <td className="py-2 pr-3 capitalize">{booking.status}</td>
                  <td className="py-2 pr-3">
                    <select
                      value={booking.crmStatus}
                      onChange={(event) =>
                        updateCrmStatus(
                          booking.id,
                          event.target.value as CrmStatus,
                        )
                      }
                      className="rounded-md border border-gray-300 px-2 py-1 text-xs"
                    >
                      <option value="novo">Novo</option>
                      <option value="contato_realizado">
                        Contato Realizado
                      </option>
                      <option value="agendado">Agendado</option>
                      <option value="encerrado">Encerrado</option>
                    </select>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
