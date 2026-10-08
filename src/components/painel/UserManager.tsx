"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Loader2,
  Plus,
  Pencil,
  Power,
  Trash2,
  X,
  ShieldCheck,
  KeyRound,
  ShieldOff,
  ArrowRightLeft,
  Copy,
  Check,
  AlertTriangle,
  Search,
  Bot,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/Select";
import PermissionMatrix, {
  type GrantMap,
  effectivePermissionsToMap,
  grantMapToDesiredUserGrants,
  roleGrantsToMap,
} from "@/components/painel/usuarios/PermissionMatrix";
import type {
  PendingItemsSummary,
  UserDetailDTO,
  UserListItemDTO,
} from "@/lib/users/types";
import type { RoleDTO, RoleSummaryDTO } from "@/lib/roles/types";
import type { DepartmentDTO } from "@/lib/departments/types";
import { formatDateTimeBR } from "@/lib/datas";
import { AI_BLOCKED_RESOURCES } from "@/lib/permissions/catalog";
import { SegmentedControl } from "@/components/ui/segmented-control";
import AgentApiKeysPanel from "@/components/painel/usuarios/AgentApiKeysPanel";

const inputCls =
  "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent";

interface BasicUser {
  id: number;
  name: string;
  email: string;
}

const STATUS_OPTIONS = [
  { value: "ACTIVE", label: "Ativo" },
  { value: "INVITED", label: "Convidado (ainda não acessou)" },
  { value: "SUSPENDED", label: "Suspenso" },
  { value: "INACTIVE", label: "Inativo" },
];

const STATUS_PILL: Record<string, string> = {
  INACTIVE: "bg-gray-200 text-gray-600",
  SUSPENDED: "bg-red-100 text-red-700",
  INVITED: "bg-blue-100 text-blue-700",
};

const STATUS_LABEL: Record<string, string> = {
  ACTIVE: "Ativo",
  INACTIVE: "Inativo",
  SUSPENDED: "Suspenso",
  INVITED: "Convidado",
};

const TRANSFER_ITEMS: Array<{ key: keyof PendingItemsSummary; label: string }> =
  [
    { key: "actions", label: "Ações" },
    { key: "processes", label: "Processos" },
    { key: "deadlines", label: "Prazos" },
    { key: "hearings", label: "Audiências" },
    { key: "agreements", label: "Acordos" },
    { key: "attendances", label: "Atendimentos" },
  ];

interface UserManagerProps {
  currentUserId: number;
}

export default function UserManager({ currentUserId }: UserManagerProps) {
  const [users, setUsers] = useState<UserListItemDTO[] | null>(null);
  const [roles, setRoles] = useState<RoleSummaryDTO[]>([]);
  const [departments, setDepartments] = useState<DepartmentDTO[]>([]);
  const [basicUsers, setBasicUsers] = useState<BasicUser[]>([]);
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<number | "new" | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [transferTarget, setTransferTarget] = useState<{
    user: UserListItemDTO;
    content: { posts: number; leadNotes: number };
  } | null>(null);

  const loadUsers = useCallback(() => {
    fetch("/api/painel/usuarios")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setUsers(d?.users ?? []))
      .catch(() => setUsers([]));
  }, []);

  const toggleActive = useCallback(
    async (u: UserListItemDTO) => {
      const activating = u.status !== "ACTIVE";
      const label = activating ? "reativar" : "desativar";
      if (!confirm(`Confirma ${label} o usuário "${u.name}"?`)) return;
      setTogglingId(u.id);
      try {
        // Precisa do detalhe completo antes de salvar — `updateUserSchema`
        // exige jobRoleId/departamento/superior/etc.; mandar só {status}
        // apagaria esses vínculos (viram `null` pelos defaults do schema).
        const detailRes = await fetch(`/api/painel/usuarios/${u.id}`);
        if (!detailRes.ok) throw new Error();
        const { user: detail }: { user: UserDetailDTO } =
          await detailRes.json();
        const res = await fetch(`/api/painel/usuarios/${u.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: detail.name,
            email: detail.email,
            phone: detail.phone || undefined,
            jobRoleId: detail.jobRoleId ?? undefined,
            primaryDepartmentId: detail.primaryDepartmentId ?? undefined,
            additionalDepartmentIds: detail.additionalDepartmentIds,
            managerId: detail.managerId ?? undefined,
            bookable: detail.bookable,
            adminNotes: detail.adminNotes || undefined,
            status: activating ? "ACTIVE" : "INACTIVE",
            // `permissions` fica de fora de propósito: vazio não apaga os
            // overrides existentes do usuário (diferente do Cargo).
          }),
        });
        if (res.ok) {
          loadUsers();
        } else {
          const data = await res.json().catch(() => ({}));
          alert(data.error || `Não foi possível ${label} o usuário.`);
        }
      } catch {
        alert(
          "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.",
        );
      } finally {
        setTogglingId(null);
      }
    },
    [loadUsers],
  );

  /** Exclui; se o servidor responder que há conteúdo em cascata (artigos do
   * blog / anotações de CRM), abre o modal para escolher quem recebe e
   * repete a chamada com o destino. */
  const runDelete = useCallback(
    async (u: UserListItemDTO, transferContentTo?: number) => {
      setDeletingId(u.id);
      try {
        const url = transferContentTo
          ? `/api/painel/usuarios/${u.id}?transferContentTo=${transferContentTo}`
          : `/api/painel/usuarios/${u.id}`;
        const res = await fetch(url, { method: "DELETE" });
        if (res.ok) {
          setTransferTarget(null);
          loadUsers();
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (data.needsContentTransfer) {
          setTransferTarget({ user: u, content: data.content });
          return;
        }
        alert(data.error || "Não foi possível excluir o usuário.");
      } catch {
        alert(
          "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.",
        );
      } finally {
        setDeletingId(null);
      }
    },
    [loadUsers],
  );

  const remove = useCallback(
    (u: UserListItemDTO) => {
      if (
        !confirm(
          `Excluir DEFINITIVAMENTE o usuário "${u.name}" (${u.email})?\n\nEsta ação não pode ser desfeita. Processos, ações e acordos sob responsabilidade dele continuam existindo, mas ficam SEM responsável.\n\nPara preservar o vínculo histórico, use Desativar.`,
        )
      )
        return;
      runDelete(u);
    },
    [runDelete],
  );

  useEffect(() => {
    loadUsers();
    fetch("/api/painel/cargos")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setRoles(d?.roles ?? []))
      .catch(() => {});
    fetch("/api/painel/departamentos")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setDepartments(d?.departments ?? []))
      .catch(() => {});
    fetch("/api/painel/usuarios/basico")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setBasicUsers(d?.users ?? []))
      .catch(() => {});
  }, [loadUsers]);

  const q = query.trim().toLowerCase();
  const filtered = (users ?? []).filter((u) => {
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.jobRoleName ?? "").toLowerCase().includes(q) ||
      (u.primaryDepartmentName ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nome, e-mail, cargo…"
            className={`${inputCls} pl-9`}
          />
        </div>
        <Button
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={() => setEditingId("new")}
        >
          Novo usuário
        </Button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-500">
            <tr>
              <th className="px-4 py-3 font-medium">Nome</th>
              <th className="px-4 py-3 font-medium">Cargo</th>
              <th className="px-4 py-3 font-medium">Departamento</th>
              <th className="px-4 py-3 font-medium">Superior</th>
              <th className="px-4 py-3 text-right font-medium">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {users === null ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-400">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-400">
                  Nenhum usuário encontrado.
                </td>
              </tr>
            ) : (
              filtered.map((u) => (
                <tr key={u.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-medium text-gray-900">{u.name}</p>
                      {u.id === currentUserId && (
                        <span className="rounded-full bg-blue-100 px-1.5 py-0.5 text-[10px] text-blue-700">
                          você
                        </span>
                      )}
                      {u.kind === "AI" && (
                        <span
                          title="Agente de IA — acessa só pela API, com chave própria"
                          className="inline-flex items-center gap-0.5 rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] text-violet-700"
                        >
                          <Bot className="h-3 w-3" /> IA
                        </span>
                      )}
                      {u.status !== "ACTIVE" && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] ${STATUS_PILL[u.status] ?? "bg-gray-200 text-gray-600"}`}
                        >
                          {STATUS_LABEL[u.status] ?? u.status}
                        </span>
                      )}
                      {u.hasCustomPermissions && (
                        <span
                          title="Tem permissões personalizadas além do cargo"
                          className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-700"
                        >
                          personalizado
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-400">{u.email}</p>
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {u.jobRoleName ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700">
                        <ShieldCheck className="h-3 w-3" />
                        {u.jobRoleName}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {u.primaryDepartmentName ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {u.managerName ?? "—"}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => setEditingId(u.id)}
                        title="Editar"
                        className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-primary"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      {u.id !== currentUserId && (
                        <>
                          <button
                            onClick={() => toggleActive(u)}
                            disabled={togglingId === u.id}
                            title={
                              u.status === "ACTIVE" ? "Desativar" : "Reativar"
                            }
                            className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-amber-600 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {togglingId === u.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Power className="h-4 w-4" />
                            )}
                          </button>
                          <button
                            onClick={() => remove(u)}
                            disabled={deletingId === u.id}
                            title="Excluir definitivamente"
                            className="rounded-lg p-2 text-gray-900 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {deletingId === u.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Trash2 className="h-4 w-4" />
                            )}
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {editingId !== null && (
        <UserDrawer
          key={editingId}
          userId={editingId === "new" ? null : editingId}
          currentUserId={currentUserId}
          roles={roles}
          departments={departments}
          basicUsers={basicUsers}
          onClose={() => setEditingId(null)}
          onSaved={() => {
            setEditingId(null);
            loadUsers();
          }}
          onAgentCreated={(id) => {
            // Agente recém-criado abre na edição: é lá que se gera a chave.
            loadUsers();
            setEditingId(id);
          }}
        />
      )}

      {transferTarget && (
        <TransferContentModal
          target={transferTarget}
          candidates={basicUsers.filter((b) => b.id !== transferTarget.user.id)}
          busy={deletingId === transferTarget.user.id}
          onCancel={() => setTransferTarget(null)}
          onConfirm={(toUserId) => runDelete(transferTarget.user, toUserId)}
        />
      )}
    </div>
  );
}

/** Pergunta para quem vão os artigos do blog / anotações de CRM antes de
 * excluir o usuário — sem isso o banco apagaria esse conteúdo em cascata. */
function TransferContentModal({
  target,
  candidates,
  busy,
  onCancel,
  onConfirm,
}: {
  target: {
    user: UserListItemDTO;
    content: { posts: number; leadNotes: number };
  };
  candidates: BasicUser[];
  busy: boolean;
  onCancel: () => void;
  onConfirm: (toUserId: number) => void;
}) {
  const [toUserId, setToUserId] = useState("");
  const { user, content } = target;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <h2 className="text-base font-bold text-gray-900">
            Transferir conteúdo antes de excluir
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onCancel}
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <p className="text-sm text-gray-600">
            <strong>{user.name}</strong> tem conteúdo que seria apagado junto
            com o usuário:
          </p>
          <ul className="list-inside list-disc text-sm text-gray-700">
            {content.posts > 0 && (
              <li>
                {content.posts} artigo(s) do blog — passam a ter o novo autor
                escolhido abaixo
              </li>
            )}
            {content.leadNotes > 0 && (
              <li>{content.leadNotes} anotação(ões) em leads do CRM</li>
            )}
          </ul>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Transferir para
            </label>
            <Select
              value={toUserId}
              onChange={(e) => setToUserId(e.target.value)}
              placeholder="Selecione o novo autor…"
            >
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.email})
                </option>
              ))}
            </Select>
          </div>

          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            Ao confirmar, o conteúdo é transferido e o usuário é excluído
            definitivamente. A ação não pode ser desfeita.
          </p>
        </div>

        <div className="flex justify-end gap-3 border-t border-gray-100 px-5 py-4">
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancelar
          </Button>
          <Button
            type="button"
            className="bg-red-600 hover:bg-red-700"
            disabled={!toUserId}
            loading={busy}
            onClick={() => onConfirm(Number(toUserId))}
          >
            Transferir e excluir
          </Button>
        </div>
      </div>
    </div>
  );
}

function TempPasswordPanel({ password }: { password: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
      <p className="flex items-center gap-1.5 text-sm font-medium text-amber-900">
        <AlertTriangle className="h-4 w-4" /> Senha temporária gerada
      </p>
      <p className="mt-0.5 text-xs text-amber-700">
        Entregue com segurança à pessoa — não será exibida novamente. Ela
        precisará trocá-la no primeiro acesso.
      </p>
      <div className="mt-2 flex items-center gap-2">
        <code className="flex-1 select-all rounded border border-amber-200 bg-white px-2 py-1.5 font-mono text-sm text-gray-800">
          {password}
        </code>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => {
            navigator.clipboard.writeText(password).catch(() => {});
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? (
            <Check className="h-4 w-4" />
          ) : (
            <Copy className="h-4 w-4" />
          )}
        </Button>
      </div>
    </div>
  );
}

function UserDrawer({
  userId,
  currentUserId,
  roles,
  departments,
  basicUsers,
  onClose,
  onSaved,
  onAgentCreated,
}: {
  userId: number | null;
  currentUserId: number;
  roles: RoleSummaryDTO[];
  departments: DepartmentDTO[];
  basicUsers: BasicUser[];
  onClose: () => void;
  onSaved: () => void;
  onAgentCreated: (userId: number) => void;
}) {
  const isNew = userId === null;
  const isSelf = userId === currentUserId;
  // Pessoa ou agente de IA: escolhido só na criação (nunca muda depois).
  const [kind, setKind] = useState<"HUMAN" | "AI">("HUMAN");
  const isAi = kind === "AI";
  const [loading, setLoading] = useState(!isNew);
  const [detail, setDetail] = useState<UserDetailDTO | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [jobRoleId, setJobRoleId] = useState("");
  const [primaryDepartmentId, setPrimaryDepartmentId] = useState("");
  const [additionalDepartmentIds, setAdditionalDepartmentIds] = useState<
    number[]
  >([]);
  const [managerId, setManagerId] = useState("");
  const [status, setStatus] = useState("INVITED");
  const [bookable, setBookable] = useState(false);
  const [adminNotes, setAdminNotes] = useState("");
  const [password, setPassword] = useState("");
  const [grants, setGrants] = useState<GrantMap>({});

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [createdTempPassword, setCreatedTempPassword] = useState<string | null>(
    null,
  );

  const [resetting, setResetting] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [resetPasswordReveal, setResetPasswordReveal] = useState<string | null>(
    null,
  );
  const [showTransfer, setShowTransfer] = useState(false);

  useEffect(() => {
    if (isNew) return;
    setLoading(true);
    fetch(`/api/painel/usuarios/${userId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { user: UserDetailDTO } | null) => {
        if (!d) return;
        const u = d.user;
        setDetail(u);
        setKind(u.kind);
        setName(u.name);
        setEmail(u.email);
        setPhone(u.phone ?? "");
        setJobRoleId(u.jobRoleId?.toString() ?? "");
        setPrimaryDepartmentId(u.primaryDepartmentId?.toString() ?? "");
        setAdditionalDepartmentIds(u.additionalDepartmentIds);
        setManagerId(u.managerId?.toString() ?? "");
        setStatus(u.status);
        setBookable(u.bookable);
        setAdminNotes(u.adminNotes ?? "");
        setGrants(effectivePermissionsToMap(u.permissions));
      })
      .finally(() => setLoading(false));
  }, [userId, isNew]);

  async function loadRoleTemplate(id: string) {
    if (!id) {
      setGrants({});
      return;
    }
    const res = await fetch(`/api/painel/cargos/${id}`);
    if (!res.ok) return;
    const d: { role: RoleDTO } = await res.json();
    setGrants(roleGrantsToMap(d.role.permissions));
  }

  function handleJobRoleChange(value: string) {
    setJobRoleId(value);
    if (isNew) {
      const role = roles.find((r) => r.id.toString() === value);
      setBookable(role?.name === "Advogado");
      loadRoleTemplate(value);
    }
  }

  function handleKindChange(next: "HUMAN" | "AI") {
    setKind(next);
    if (next === "AI") {
      // IA não tem senha, convite nem agenda de atendimento, e nunca é
      // Administrador (o servidor recusa — aqui só evita o erro).
      setStatus("ACTIVE");
      setBookable(false);
      setPassword("");
      const role = roles.find((r) => r.id.toString() === jobRoleId);
      if (role?.name === "Administrador") {
        setJobRoleId("");
        setGrants({});
      }
    } else {
      setStatus("INVITED");
    }
  }

  function toggleAdditionalDept(id: number) {
    setAdditionalDepartmentIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);
    const payload = {
      name,
      email,
      phone: phone || undefined,
      jobRoleId: jobRoleId ? Number(jobRoleId) : undefined,
      primaryDepartmentId: primaryDepartmentId
        ? Number(primaryDepartmentId)
        : undefined,
      additionalDepartmentIds,
      managerId: managerId ? Number(managerId) : undefined,
      bookable: isAi ? false : bookable,
      adminNotes: adminNotes || undefined,
      status,
      password: isAi ? undefined : password || undefined,
      permissions: grantMapToDesiredUserGrants(grants),
      ...(isNew ? { kind } : {}),
    };
    try {
      const res = await fetch(
        isNew ? "/api/painel/usuarios" : `/api/painel/usuarios/${userId}`,
        {
          method: isNew ? "POST" : "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Não foi possível salvar o usuário.");
        return;
      }
      if (isNew && isAi && data.userId) {
        onAgentCreated(data.userId);
        return;
      }
      if (isNew && data.tempPassword) {
        setCreatedTempPassword(data.tempPassword);
        return;
      }
      onSaved();
    } catch {
      setError(
        "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleResetPassword() {
    if (!userId) return;
    if (
      !confirm(
        `Gerar uma nova senha temporária para ${name}? A senha atual deixará de funcionar.`,
      )
    )
      return;
    setResetting(true);
    const res = await fetch(`/api/painel/usuarios/${userId}/resetar-senha`, {
      method: "POST",
    });
    setResetting(false);
    const data = await res.json().catch(() => ({}));
    if (res.ok) setResetPasswordReveal(data.tempPassword);
    else alert(data.error || "Não foi possível redefinir a senha.");
  }

  async function handleRevokeSessions() {
    if (!userId) return;
    if (
      !confirm(
        `Revogar todas as sessões ativas de ${name}? A pessoa precisará entrar novamente.`,
      )
    )
      return;
    setRevoking(true);
    const res = await fetch(`/api/painel/usuarios/${userId}/revogar-sessoes`, {
      method: "POST",
    });
    setRevoking(false);
    if (res.ok) {
      alert("Sessões revogadas.");
    } else {
      const data = await res.json().catch(() => ({}));
      alert(data.error || "Não foi possível revogar as sessões.");
    }
  }

  const pendingTotal = detail
    ? TRANSFER_ITEMS.reduce((sum, i) => sum + detail.pendingItems[i.key], 0)
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-2xl flex-col bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900">
              {isNew
                ? "Novo usuário"
                : isAi
                  ? "Editar agente de IA"
                  : "Editar usuário"}
            </h2>
            {detail && isAi && (
              <p className="text-xs text-gray-400">
                Acessa só pela API, com chave própria
              </p>
            )}
            {detail && !isAi && (
              <p className="text-xs text-gray-400">
                {detail.lastLoginAt
                  ? `Último acesso: ${formatDateTimeBR(detail.lastLoginAt)}`
                  : "Nunca acessou"}
                {detail.mustChangePassword &&
                  " · precisa trocar a senha no próximo login"}
              </p>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        {loading ? (
          <div className="flex flex-1 items-center justify-center text-gray-400">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : createdTempPassword ? (
          <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
            <p className="text-sm text-gray-700">
              Usuário <strong>{name}</strong> criado com sucesso.
            </p>
            <TempPasswordPanel password={createdTempPassword} />
            <Button fullWidth onClick={onSaved}>
              Concluir
            </Button>
          </div>
        ) : (
          <form
            onSubmit={handleSave}
            className="flex flex-1 flex-col overflow-hidden"
          >
            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </div>
              )}

              {isNew && (
                <SegmentedControl
                  ariaLabel="Tipo de conta"
                  value={kind}
                  onChange={handleKindChange}
                  options={[
                    { value: "HUMAN", label: "Pessoa" },
                    {
                      value: "AI",
                      label: "Agente de IA",
                      icon: <Bot className="h-4 w-4" />,
                    },
                  ]}
                />
              )}
              {isAi && (
                <div className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-xs text-violet-900">
                  <p className="font-medium">Agente de IA</p>
                  <p className="mt-0.5">
                    Não tem senha nem entra pelo login: acessa a API com chave
                    própria{isNew ? ", gerada aqui depois de salvar" : ""}.
                    Opera os módulos que o cargo e as permissões abaixo
                    liberarem. Administração (usuários, cargos, departamentos,
                    configurações, importação/exportação em massa) fica sempre
                    de fora.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Nome
                  </label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    E-mail
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Telefone{" "}
                    <span className="font-normal text-gray-400">
                      (opcional)
                    </span>
                  </label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Cargo
                  </label>
                  <Select
                    value={jobRoleId}
                    onChange={(e) => handleJobRoleChange(e.target.value)}
                    disabled={isSelf}
                    placeholder="Nenhum (sem permissões)"
                  >
                    {roles
                      .filter((r) => !isAi || r.name !== "Administrador")
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                          {!r.isActive ? " (inativo)" : ""}
                        </option>
                      ))}
                  </Select>
                  {isSelf && (
                    <p className="mt-1 text-xs text-gray-400">
                      Você não pode alterar o próprio cargo.
                    </p>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Departamento principal
                  </label>
                  <Select
                    value={primaryDepartmentId}
                    onChange={(e) => setPrimaryDepartmentId(e.target.value)}
                    placeholder="Nenhum"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                        {!d.isActive ? " (inativo)" : ""}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Superior
                  </label>
                  <Select
                    value={managerId}
                    onChange={(e) => setManagerId(e.target.value)}
                    placeholder="Nenhum"
                  >
                    {basicUsers
                      .filter((u) => u.id !== userId)
                      .map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                  </Select>
                </div>
              </div>

              {departments.length > 0 && (
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Departamentos adicionais{" "}
                    <span className="font-normal text-gray-400">
                      (opcional)
                    </span>
                  </label>
                  <div className="max-h-32 space-y-1 overflow-y-auto rounded-lg border border-gray-200 p-2">
                    {departments
                      .filter((d) => d.id.toString() !== primaryDepartmentId)
                      .map((d) => (
                        <label
                          key={d.id}
                          className="flex items-center gap-2 text-sm text-gray-700"
                        >
                          <input
                            type="checkbox"
                            checked={additionalDepartmentIds.includes(d.id)}
                            onChange={() => toggleAdditionalDept(d.id)}
                            className="rounded"
                          />
                          {d.name}
                        </label>
                      ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Status
                  </label>
                  <Select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    disabled={isSelf}
                    placeholder=""
                  >
                    {STATUS_OPTIONS.filter(
                      (o) => !isAi || o.value !== "INVITED",
                    ).map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                  {isSelf && (
                    <p className="mt-1 text-xs text-gray-400">
                      Você não pode desativar/suspender a si mesmo.
                    </p>
                  )}
                </div>
                {!isAi && (
                  <div className="flex items-end pb-2">
                    <label className="flex items-start gap-2 text-sm text-gray-700">
                      <input
                        type="checkbox"
                        checked={bookable}
                        onChange={(e) => setBookable(e.target.checked)}
                        className="mt-0.5 rounded"
                      />
                      Disponível para agendamento (seleção de advogados)
                    </label>
                  </div>
                )}
              </div>

              {!isAi && (
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    {isNew ? "Senha" : "Nova senha"}{" "}
                    <span className="font-normal text-gray-400">
                      (opcional)
                    </span>
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={8}
                    placeholder={
                      isNew
                        ? "Deixe em branco para gerar uma temporária"
                        : "Deixe em branco para manter a atual"
                    }
                    className={inputCls}
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Observações administrativas{" "}
                  <span className="font-normal text-gray-400">
                    (opcional, não visível ao usuário)
                  </span>
                </label>
                <textarea
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  rows={2}
                  className={inputCls}
                />
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-gray-900">
                    Permissões
                  </h3>
                  {!isNew && (
                    <button
                      type="button"
                      disabled={!jobRoleId}
                      onClick={() => loadRoleTemplate(jobRoleId)}
                      className="text-xs text-primary hover:underline disabled:cursor-not-allowed disabled:text-gray-300 disabled:no-underline"
                    >
                      Carregar padrão do cargo selecionado
                    </button>
                  )}
                </div>
                <PermissionMatrix
                  grants={grants}
                  onChange={setGrants}
                  excludeResources={isAi ? AI_BLOCKED_RESOURCES : undefined}
                />
              </div>

              {!isNew && detail && isAi && userId && (
                <AgentApiKeysPanel
                  userId={userId}
                  agentActive={detail.status === "ACTIVE"}
                />
              )}

              {!isNew && detail && (
                <div className="space-y-3 border-t border-gray-100 pt-4">
                  <h3 className="text-sm font-semibold text-gray-900">
                    {isAi ? "Pendências" : "Segurança e pendências"}
                  </h3>
                  {resetPasswordReveal && (
                    <TempPasswordPanel password={resetPasswordReveal} />
                  )}
                  <div className="flex flex-wrap gap-2">
                    {!isAi && (
                      <>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          leftIcon={<KeyRound className="h-4 w-4" />}
                          loading={resetting}
                          onClick={handleResetPassword}
                        >
                          Redefinir senha
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          leftIcon={<ShieldOff className="h-4 w-4" />}
                          loading={revoking}
                          onClick={handleRevokeSessions}
                        >
                          Revogar sessões
                        </Button>
                      </>
                    )}
                    {pendingTotal > 0 && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        leftIcon={<ArrowRightLeft className="h-4 w-4" />}
                        onClick={() => setShowTransfer(true)}
                      >
                        Transferir responsabilidades ({pendingTotal})
                      </Button>
                    )}
                  </div>
                  {pendingTotal > 0 && status !== "ACTIVE" && (
                    <p className="flex items-center gap-1.5 text-xs text-amber-700">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      Este usuário ainda tem {pendingTotal} item(ns) sob
                      responsabilidade. Considere transferir antes de salvar a
                      desativação.
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 border-t border-gray-100 px-6 py-4">
              <div className="ml-auto flex gap-3">
                <Button type="button" variant="secondary" onClick={onClose}>
                  Cancelar
                </Button>
                <Button type="submit" loading={saving}>
                  Salvar
                </Button>
              </div>
            </div>
          </form>
        )}
      </div>

      {showTransfer && detail && userId && (
        <TransferModal
          userId={userId}
          userName={detail.name}
          pendingItems={detail.pendingItems}
          basicUsers={basicUsers}
          onClose={() => setShowTransfer(false)}
          onDone={() => {
            setShowTransfer(false);
            fetch(`/api/painel/usuarios/${userId}`)
              .then((r) => (r.ok ? r.json() : null))
              .then(
                (d: { user: UserDetailDTO } | null) => d && setDetail(d.user),
              );
          }}
        />
      )}
    </div>
  );
}

function TransferModal({
  userId,
  userName,
  pendingItems,
  basicUsers,
  onClose,
  onDone,
}: {
  userId: number;
  userName: string;
  pendingItems: PendingItemsSummary;
  basicUsers: BasicUser[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [toUserId, setToUserId] = useState("");
  const [items, setItems] = useState<string[]>(
    TRANSFER_ITEMS.filter((i) => pendingItems[i.key] > 0).map((i) => i.key),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!toUserId || items.length === 0) return;
    setSaving(true);
    setError("");
    const res = await fetch(`/api/painel/usuarios/${userId}/transferir`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ toUserId: Number(toUserId), items }),
    });
    setSaving(false);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Não foi possível transferir.");
      return;
    }
    onDone();
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="mb-1 font-bold text-gray-900">
          Transferir responsabilidades
        </h3>
        <p className="mb-1 text-sm text-gray-500">
          De {userName} para outro usuário ativo.
        </p>
        <p className="mb-4 text-xs text-gray-400">
          Move TODOS os itens de cada tipo marcado, inclusive os já concluídos —
          não só os em aberto mostrados entre parênteses.
        </p>
        {error && (
          <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-3">
          <Select
            value={toUserId}
            onChange={(e) => setToUserId(e.target.value)}
            placeholder="Selecione o destino"
          >
            {basicUsers
              .filter((u) => u.id !== userId)
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
          </Select>
          <div className="space-y-1.5">
            {TRANSFER_ITEMS.filter((i) => pendingItems[i.key] > 0).map((i) => (
              <label
                key={i.key}
                className="flex items-center gap-2 text-sm text-gray-700"
              >
                <input
                  type="checkbox"
                  checked={items.includes(i.key)}
                  onChange={() =>
                    setItems((prev) =>
                      prev.includes(i.key)
                        ? prev.filter((x) => x !== i.key)
                        : [...prev, i.key],
                    )
                  }
                  className="rounded"
                />
                {i.label}{" "}
                <span className="text-gray-400">
                  ({pendingItems[i.key]} em aberto)
                </span>
              </label>
            ))}
          </div>
          <div className="flex gap-3 pt-2">
            <Button
              type="button"
              variant="secondary"
              fullWidth
              onClick={onClose}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              fullWidth
              loading={saving}
              disabled={!toUserId || items.length === 0}
            >
              Transferir
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
