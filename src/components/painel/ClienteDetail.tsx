"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Pencil,
  Power,
  Trash2,
  UserSquare2,
  Building2,
  Loader2,
  ArrowLeft,
} from "lucide-react";
import { formatCpfCnpj } from "@/lib/clientes/cpf-cnpj";
import type { ClientDTO } from "@/lib/clientes/types";
import ClienteProcessos from "./ClienteProcessos";
import ClienteFinanceiro from "./ClienteFinanceiro";
import ClienteDocumentos from "./ClienteDocumentos";
import ClienteAtendimentos from "./ClienteAtendimentos";
import AcoesBoard from "./AcoesBoard";
import AcordosList from "./AcordosList";
import ClienteAgenda from "./ClienteAgenda";
import { formatDateBR } from "@/lib/datas";

const CLIENT_TABS = [
  ["cadastro", "Cadastro"],
  ["processos", "Processos"],
  ["acoes", "Ações"],
  ["acordos", "Acordos"],
  ["financeiro", "Financeiro"],
  ["documentos", "Documentos"],
  ["agenda", "Agenda"],
  ["historico", "Histórico"],
] as const;

type ClientTab = (typeof CLIENT_TABS)[number][0];

const MARITAL_LABELS: Record<string, string> = {
  solteiro: "Solteiro(a)",
  casado: "Casado(a)",
  divorciado: "Divorciado(a)",
  viuvo: "Viúvo(a)",
  uniao_estavel: "União estável",
};

const GENDER_LABELS: Record<string, string> = {
  M: "Masculino",
  F: "Feminino",
  O: "Outro",
};

function composeAddress(c: ClientDTO): string | null {
  const line1 = [c.address, c.number].filter(Boolean).join(", ");
  const line2 = [
    c.neighborhood,
    c.city && c.state ? `${c.city}/${c.state}` : c.city,
  ]
    .filter(Boolean)
    .join(" · ");
  const parts = [
    line1,
    c.complement,
    line2,
    c.zipCode ? `CEP ${c.zipCode}` : null,
  ]
    .filter(Boolean)
    .join(" — ");
  return parts || null;
}

export default function ClienteDetail({
  clienteId,
  initialTab = "cadastro",
  highlightedEntryId,
}: {
  clienteId: number;
  initialTab?: string;
  highlightedEntryId?: number;
}) {
  const router = useRouter();
  const [client, setClient] = useState<ClientDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const activeTab: ClientTab = CLIENT_TABS.some(([key]) => key === initialTab)
    ? (initialTab as ClientTab)
    : "cadastro";

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/painel/clientes/${clienteId}`);
      if (res.status === 404) {
        setNotFound(true);
        return;
      }
      if (res.ok) setClient((await res.json()).client);
    } finally {
      setLoading(false);
    }
  }, [clienteId]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleActive = async () => {
    if (!client) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/painel/clientes/${clienteId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !client.isActive }),
      });
      if (res.ok) setClient((await res.json()).client);
      else alert("Não foi possível atualizar o status do cliente.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!client) return;
    if (
      !confirm(
        `Excluir definitivamente o cliente "${client.name}"? Esta ação não pode ser desfeita.`,
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/painel/clientes/${clienteId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        router.push("/painel/clientes");
        router.refresh();
      } else if (res.status === 403) {
        alert("Apenas administradores podem excluir clientes.");
      } else {
        alert("Não foi possível excluir o cliente.");
      }
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-gray-400 py-20 justify-center">
        <Loader2 className="w-5 h-5 animate-spin" /> Carregando cliente…
      </div>
    );
  }

  if (notFound || !client) {
    return (
      <div className="text-center py-20">
        <p className="text-gray-500">Cliente não encontrado.</p>
        <Link
          href="/painel/clientes"
          className="text-primary-dark hover:underline text-sm"
        >
          Voltar para a lista
        </Link>
      </div>
    );
  }

  const doc = client.type === "PJ" ? client.cnpj : client.cpf;

  return (
    <div className="space-y-6 max-w-6xl">
      <Link
        href="/painel/clientes"
        className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700"
      >
        <ArrowLeft className="w-4 h-4" /> Clientes
      </Link>

      {/* Cabeçalho + ações */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <div className="flex items-center gap-2">
            {client.type === "PJ" ? (
              <Building2 className="w-5 h-5 text-primary" />
            ) : (
              <UserSquare2 className="w-5 h-5 text-primary" />
            )}
            <h1 className="text-xl font-bold text-gray-900">{client.name}</h1>
            {client.isActive ? (
              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700">
                Ativo
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-500">
                Inativo
              </span>
            )}
          </div>
          <p className="text-sm text-gray-500 mt-1">
            {client.type === "PJ" ? "Pessoa Jurídica" : "Pessoa Física"}
            {doc ? ` · ${formatCpfCnpj(doc)}` : ""}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={`/painel/clientes/${clienteId}/editar`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark transition-colors"
          >
            <Pencil className="w-4 h-4" /> Editar
          </Link>
          <button
            onClick={toggleActive}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark transition-colors disabled:opacity-50"
          >
            <Power className="w-4 h-4" />
            {client.isActive ? "Inativar" : "Reativar"}
          </button>
          <button
            onClick={remove}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark transition-colors disabled:opacity-50"
          >
            <Trash2 className="w-4 h-4" /> Excluir
          </button>
        </div>
      </div>

      {/* Origem da conversão */}
      {(client.convertedFromBookingId || client.convertedFromLeadId) && (
        <p className="text-sm text-gray-500 bg-gray-50 border border-gray-100 rounded-lg px-3 py-2">
          {client.convertedFromBookingId
            ? `Convertido do agendamento #${client.convertedFromBookingId}.`
            : `Convertido do lead #${client.convertedFromLeadId} (CRM).`}
        </p>
      )}

      <nav
        className="flex gap-1 overflow-x-auto rounded-xl border border-gray-200 bg-white p-1"
        aria-label="Áreas do cliente"
      >
        {CLIENT_TABS.map(([key, label]) => (
          <Link
            key={key}
            href={`/painel/clientes/${clienteId}?tab=${key}`}
            className={`shrink-0 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              activeTab === key
                ? "bg-primary text-white"
                : "text-gray-600 hover:bg-gray-50"
            }`}
          >
            {label}
          </Link>
        ))}
      </nav>

      {activeTab === "cadastro" && (
        <>
          {/* Contato */}
          <Card title="Contato">
            <Item label="E-mail" value={client.email} />
            <Item label="Telefone" value={client.phone} />
            <Item label="Celular" value={client.cellphone} />
            <Item label="WhatsApp" value={client.whatsapp} />
          </Card>

          {/* Dados pessoais (PF) */}
          {client.type === "PF" && (
            <Card title="Dados pessoais">
              <Item label="RG" value={client.rg} />
              <Item
                label="Nascimento"
                value={client.birthDate ? formatDateBR(client.birthDate) : null}
              />
              <Item
                label="Sexo"
                value={client.gender ? GENDER_LABELS[client.gender] : null}
              />
              <Item
                label="Estado civil"
                value={
                  client.maritalStatus
                    ? MARITAL_LABELS[client.maritalStatus]
                    : null
                }
              />
              <Item label="Profissão" value={client.profession} />
              <Item label="Nacionalidade" value={client.nationality} />
              <Item label="Empresa" value={client.company} />
            </Card>
          )}

          {/* Endereço */}
          <Card title="Endereço">
            <Item label="Endereço" value={composeAddress(client)} wide />
          </Card>

          {/* Socioeconômico */}
          <Card title="Socioeconômico">
            <Item
              label="Gratuidade de justiça"
              value={client.isUnderprivileged ? "Sim" : "Não"}
            />
            <Item
              label="Renda mensal"
              value={
                client.monthlyIncome != null
                  ? client.monthlyIncome.toLocaleString("pt-BR", {
                      style: "currency",
                      currency: "BRL",
                    })
                  : null
              }
            />
            <Item label="Dependentes" value={String(client.dependents)} />
          </Card>

          {/* Observações */}
          {client.notes && (
            <Card title="Observações">
              <Item label="" value={client.notes} wide />
            </Card>
          )}
        </>
      )}

      {activeTab === "processos" && <ClienteProcessos clienteId={clienteId} />}
      {activeTab === "acoes" && (
        <ClientModule
          title="Ações"
          actionHref={`/painel/acoes/novo?clienteId=${clienteId}`}
          actionLabel="Nova ação"
        >
          <AcoesBoard clientId={clienteId} />
        </ClientModule>
      )}
      {activeTab === "acordos" && (
        <ClientModule
          title="Acordos"
          actionHref={`/painel/acordos/novo?clienteId=${clienteId}`}
          actionLabel="Novo acordo"
        >
          <AcordosList clientId={clienteId} />
        </ClientModule>
      )}
      {activeTab === "financeiro" && (
        <ClienteFinanceiro
          clienteId={clienteId}
          highlightedEntryId={highlightedEntryId}
        />
      )}
      {activeTab === "documentos" && (
        <ClienteDocumentos clienteId={clienteId} />
      )}
      {activeTab === "agenda" && <ClienteAgenda clienteId={clienteId} />}
      {activeTab === "historico" && (
        <ClienteAtendimentos clienteId={clienteId} />
      )}
    </div>
  );
}

function ClientModule({
  title,
  actionHref,
  actionLabel,
  children,
}: {
  title: string;
  actionHref: string;
  actionLabel: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
        <Link
          href={actionHref}
          className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
        >
          {actionLabel}
        </Link>
      </div>
      {children}
    </section>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <h2 className="text-sm font-semibold text-gray-900 mb-3">{title}</h2>
      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
        {children}
      </dl>
    </div>
  );
}

function Item({
  label,
  value,
  wide,
}: {
  label: string;
  value: string | null;
  wide?: boolean;
}) {
  if (!value) return null;
  return (
    <div className={wide ? "sm:col-span-2" : ""}>
      {label && (
        <dt className="text-xs font-medium text-gray-400 uppercase tracking-wide">
          {label}
        </dt>
      )}
      <dd className="text-sm text-gray-800 whitespace-pre-wrap">{value}</dd>
    </div>
  );
}
