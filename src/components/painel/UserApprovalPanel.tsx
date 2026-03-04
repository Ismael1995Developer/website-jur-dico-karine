"use client";

import { useEffect, useMemo, useState } from "react";

type UserStatus = "pending" | "approved" | "rejected";

interface AdminUser {
  id: number;
  name: string;
  email: string;
  role: "admin" | "staff";
  status: UserStatus;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
}

export default function UserApprovalPanel() {
  const [statusFilter, setStatusFilter] = useState<UserStatus | "all">(
    "pending",
  );
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState("");

  const filteredUsers = useMemo(() => {
    if (statusFilter === "all") return users;
    return users.filter((user) => user.status === statusFilter);
  }, [statusFilter, users]);

  async function loadUsers() {
    setLoading(true);
    setFeedback("");

    try {
      const query =
        statusFilter === "all"
          ? ""
          : `?status=${encodeURIComponent(statusFilter)}`;
      const response = await fetch(`/api/admin/users${query}`, {
        method: "GET",
        cache: "no-store",
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Falha ao listar usuários.");
      }

      setUsers(result.data || []);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Erro inesperado.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  async function handleApproval(
    userId: number,
    status: "approved" | "rejected",
  ) {
    setFeedback("");

    const reason =
      status === "rejected"
        ? window.prompt("Informe o motivo da rejeição (opcional):") || undefined
        : undefined;

    try {
      const response = await fetch(`/api/admin/users/${userId}/approval`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status, reason }),
      });

      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Falha ao atualizar status.");
      }

      setFeedback("Status atualizado com sucesso.");
      await loadUsers();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Erro inesperado.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-primary-dark">
            Aprovação de Usuários
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            Controle os acessos internos do painel.
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(event) =>
            setStatusFilter(event.target.value as UserStatus | "all")
          }
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
        >
          <option value="pending">Pendentes</option>
          <option value="approved">Aprovados</option>
          <option value="rejected">Rejeitados</option>
          <option value="all">Todos</option>
        </select>
      </div>

      {feedback ? (
        <div className="rounded-lg border border-yellow-200 bg-yellow-50 text-yellow-800 px-4 py-3 text-sm">
          {feedback}
        </div>
      ) : null}

      <div className="bg-white border border-gray-200 rounded-xl overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="text-left px-4 py-3 font-semibold text-gray-700">
                Nome
              </th>
              <th className="text-left px-4 py-3 font-semibold text-gray-700">
                E-mail
              </th>
              <th className="text-left px-4 py-3 font-semibold text-gray-700">
                Perfil
              </th>
              <th className="text-left px-4 py-3 font-semibold text-gray-700">
                Status
              </th>
              <th className="text-left px-4 py-3 font-semibold text-gray-700">
                Criado em
              </th>
              <th className="text-right px-4 py-3 font-semibold text-gray-700">
                Ações
              </th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td className="px-4 py-6 text-gray-600" colSpan={6}>
                  Carregando usuários...
                </td>
              </tr>
            ) : filteredUsers.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-gray-600" colSpan={6}>
                  Nenhum usuário encontrado para este filtro.
                </td>
              </tr>
            ) : (
              filteredUsers.map((user) => (
                <tr key={user.id} className="border-b border-gray-100">
                  <td className="px-4 py-3">{user.name}</td>
                  <td className="px-4 py-3">{user.email}</td>
                  <td className="px-4 py-3">{user.role}</td>
                  <td className="px-4 py-3">{user.status}</td>
                  <td className="px-4 py-3">
                    {new Date(user.createdAt).toLocaleString("pt-BR")}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => handleApproval(user.id, "approved")}
                        disabled={user.status === "approved"}
                        className="rounded-md px-3 py-1.5 text-xs font-semibold bg-green-600 text-white disabled:opacity-50"
                      >
                        Aprovar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApproval(user.id, "rejected")}
                        disabled={user.status === "rejected"}
                        className="rounded-md px-3 py-1.5 text-xs font-semibold bg-red-600 text-white disabled:opacity-50"
                      >
                        Rejeitar
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
