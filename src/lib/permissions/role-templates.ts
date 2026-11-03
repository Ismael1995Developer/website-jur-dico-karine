/**
 * Templates dos 9 cargos predefinidos (Épico 06-13, Financeiro adicionado no
 * Épico 12) — usados só pelo seed (`prisma/seed-rbac.ts`) para pré-carregar
 * `RolePermission` na criação de cada `Role` semeada. Depois de semeado, o
 * template vive no banco (editável pela UI de Cargos) e o seed NUNCA mais
 * toca nas permissões daquele cargo — só cria o que ainda não existe, nunca
 * sobrescreve customização do administrador (Épico 12). Este arquivo nunca é
 * lido em runtime, só na hora do seed.
 *
 * "Gestor" (Épico 06/17) não virou um 8º cargo: ser gestor de departamento
 * (`Department.managerId`) já é organizacional e não deve elevar permissão
 * automaticamente — qualquer cargo pode ser gestor de um departamento.
 *
 * Escopo padrão: DEPARTMENT para a maioria (mais seguro que ALL, mais útil
 * que ASSIGNED para quem colabora em equipe); ASSIGNED explicitamente onde o
 * Épico pede (Estagiário); SELF para Cliente (Épico 13 — portal externo
 * ainda não existe, mas o template já fica pronto).
 */

import type { PermissionAction, PermissionScope } from "./catalog";

export interface RoleTemplateGrant {
  resource: string;
  actions: PermissionAction[];
  scope?: PermissionScope; // omitido = ALL (recursos não-escopados)
}

export interface RoleTemplateDefinition {
  name: string;
  description: string;
  /** Mapeado do `role` legado ao criar/editar por este template — mantém os
   * 63 call-sites antigos funcionando (ver auth.ts). */
  legacyRoleCode: "ADMIN" | "LAWYER" | "AUTHOR" | null;
  /** Só "Editor do Blog": alvo do backfill dos usuários EXISTENTES com
   * `role="AUTHOR"` (Épico 59) — os outros cargos com legacyRoleCode=AUTHOR
   * são só para usuários NOVOS criados escolhendo aquele cargo; não dá para
   * adivinhar qual cargo operacional um AUTHOR existente deveria virar. */
  isLegacyAuthorBackfillTarget?: boolean;
  grants: RoleTemplateGrant[];
}

const DEPT: PermissionScope = "DEPARTMENT";
const ASSIGNED: PermissionScope = "ASSIGNED";
const ALL: PermissionScope = "ALL";
const SELF: PermissionScope = "SELF";

export const ROLE_TEMPLATES: RoleTemplateDefinition[] = [
  {
    name: "Administrador",
    description:
      "Acesso total ao sistema, inclusive administração e segurança.",
    legacyRoleCode: "ADMIN",
    // Concedido via `allPermissionPairs()` no seed (Épico 07: acesso total) —
    // grants aqui ficam vazios de propósito, ver seed-rbac.ts.
    grants: [],
  },
  {
    name: "Advogado",
    description: "Atua em clientes, processos, ações, acordos e agenda.",
    legacyRoleCode: "LAWYER",
    grants: [
      { resource: "dashboard", actions: ["VIEW"] },
      { resource: "clients", actions: ["VIEW", "CREATE", "EDIT"], scope: DEPT },
      {
        resource: "processes",
        actions: ["VIEW", "CREATE", "EDIT"],
        scope: DEPT,
      },
      {
        resource: "actions",
        actions: ["VIEW", "CREATE", "EDIT", "DELETE"],
        scope: DEPT,
      },
      {
        resource: "agreements",
        actions: ["VIEW", "CREATE", "EDIT"],
        scope: DEPT,
      },
      {
        resource: "contracts",
        actions: ["VIEW", "CREATE", "EDIT"],
        scope: DEPT,
      },
      {
        resource: "documents",
        actions: ["VIEW", "CREATE", "EDIT"],
        scope: DEPT,
      },
      {
        resource: "agenda",
        actions: ["VIEW", "CREATE", "EDIT", "DELETE"],
        scope: ASSIGNED,
      },
      {
        resource: "deadlines",
        actions: ["VIEW", "CREATE", "EDIT", "DELETE"],
        scope: DEPT,
      },
      {
        resource: "hearings",
        actions: ["VIEW", "CREATE", "EDIT", "DELETE"],
        scope: DEPT,
      },
      // Acompanha o financeiro ligado à própria atuação, sem gerir configs
      // globais do módulo (Épico 12).
      { resource: "finance", actions: ["VIEW"], scope: DEPT },
      { resource: "profitability", actions: ["VIEW"] },
    ],
  },
  {
    name: "Secretaria",
    description: "Agenda, atendimentos e cadastro de clientes do dia a dia.",
    legacyRoleCode: "AUTHOR",
    grants: [
      { resource: "dashboard", actions: ["VIEW"] },
      { resource: "clients", actions: ["VIEW", "CREATE", "EDIT"], scope: DEPT },
      {
        resource: "processes",
        actions: ["VIEW", "CREATE", "EDIT"],
        scope: DEPT,
      },
      {
        resource: "agreements",
        actions: ["VIEW", "CREATE", "EDIT"],
        scope: DEPT,
      },
      {
        resource: "actions",
        actions: ["VIEW", "CREATE", "EDIT", "DELETE"],
        scope: DEPT,
      },
      {
        resource: "agenda",
        actions: ["VIEW", "CREATE", "EDIT", "DELETE"],
        scope: DEPT,
      },
      {
        resource: "appointments",
        actions: ["VIEW", "CREATE", "EDIT"],
        scope: DEPT,
      },
      {
        resource: "attendances",
        actions: ["VIEW", "CREATE", "EDIT"],
        scope: DEPT,
      },
      { resource: "chat", actions: ["VIEW", "CREATE"] },
      { resource: "documents", actions: ["VIEW"], scope: DEPT },
      {
        resource: "deadlines",
        actions: ["VIEW", "CREATE", "EDIT", "DELETE"],
        scope: DEPT,
      },
      {
        resource: "hearings",
        actions: ["VIEW", "CREATE", "EDIT", "DELETE"],
        scope: DEPT,
      },
    ],
  },
  {
    name: "Assistente",
    description: "Apoio jurídico com acesso restrito ao que está atribuído.",
    legacyRoleCode: "AUTHOR",
    grants: [
      { resource: "dashboard", actions: ["VIEW"] },
      { resource: "clients", actions: ["VIEW"], scope: DEPT },
      { resource: "processes", actions: ["VIEW"], scope: DEPT },
      {
        resource: "actions",
        actions: ["VIEW", "CREATE", "EDIT"],
        scope: ASSIGNED,
      },
      { resource: "documents", actions: ["VIEW", "CREATE"], scope: ASSIGNED },
      { resource: "agenda", actions: ["VIEW"], scope: ASSIGNED },
      { resource: "deadlines", actions: ["VIEW"], scope: ASSIGNED },
    ],
  },
  {
    name: "Comercial",
    description:
      "CRM, leads, atendimentos e contratos — sem financeiro completo.",
    legacyRoleCode: "AUTHOR",
    grants: [
      { resource: "dashboard", actions: ["VIEW"] },
      { resource: "crm", actions: ["VIEW", "CREATE", "EDIT"], scope: DEPT },
      {
        resource: "attendances",
        actions: ["VIEW", "CREATE", "EDIT"],
        scope: DEPT,
      },
      { resource: "chat", actions: ["VIEW", "CREATE"] },
      { resource: "clients", actions: ["VIEW", "CREATE"], scope: DEPT },
      {
        resource: "contracts",
        actions: ["VIEW", "CREATE", "EDIT"],
        scope: DEPT,
      },
      { resource: "processes", actions: ["VIEW"], scope: ASSIGNED },
      { resource: "marketing", actions: ["VIEW", "CREATE", "EDIT"] },
    ],
  },
  {
    name: "Estagiário",
    description: "Acesso restritivo, limitado ao que está atribuído.",
    legacyRoleCode: "AUTHOR",
    grants: [
      { resource: "dashboard", actions: ["VIEW"] },
      { resource: "clients", actions: ["VIEW"], scope: ASSIGNED },
      { resource: "processes", actions: ["VIEW"], scope: ASSIGNED },
      { resource: "agreements", actions: ["VIEW"], scope: ASSIGNED },
      {
        resource: "actions",
        actions: ["VIEW", "CREATE", "EDIT"],
        scope: ASSIGNED,
      },
      { resource: "documents", actions: ["VIEW", "CREATE"], scope: ASSIGNED },
      {
        resource: "agenda",
        actions: ["VIEW", "CREATE", "EDIT"],
        scope: ASSIGNED,
      },
    ],
  },
  {
    name: "Financeiro",
    description:
      "Gestão financeira do escritório — receitas, despesas, honorários e sucumbência.",
    legacyRoleCode: "AUTHOR",
    grants: [
      { resource: "dashboard", actions: ["VIEW"] },
      // Consulta clientes/processos/acordos só para identificar a origem da
      // movimentação (Épico 12) — nunca edita dado jurídico. Escopo ALL
      // (não DEPARTMENT) porque o financeiro precisa rastrear movimentações
      // ligadas a qualquer departamento do escritório, não só o próprio.
      { resource: "clients", actions: ["VIEW"], scope: ALL },
      { resource: "processes", actions: ["VIEW"], scope: ALL },
      { resource: "agreements", actions: ["VIEW"], scope: ALL },
      { resource: "actions", actions: ["VIEW", "CREATE", "EDIT"], scope: ALL },
      { resource: "agenda", actions: ["VIEW"], scope: ALL },
      {
        resource: "finance",
        actions: ["VIEW", "CREATE", "EDIT", "DELETE"],
        scope: ALL,
      },
      { resource: "profitability", actions: ["VIEW"] },
    ],
  },
  {
    name: "Cliente",
    description:
      "Papel externo — sem sidebar administrativa. Preparado para o Portal do Cliente (ainda não implementado).",
    legacyRoleCode: null,
    grants: [
      { resource: "processes", actions: ["VIEW"], scope: SELF },
      { resource: "documents", actions: ["VIEW"], scope: SELF },
      { resource: "agreements", actions: ["VIEW"], scope: SELF },
      { resource: "appointments", actions: ["VIEW"], scope: SELF },
    ],
  },
  {
    name: "Editor do Blog",
    description:
      "Só artigos do blog — equivalente ao antigo perfil AUTHOR (Épico 58/59).",
    legacyRoleCode: "AUTHOR",
    isLegacyAuthorBackfillTarget: true,
    // scope SELF preserva o comportamento antigo (getOwnedPost): autor só
    // vê/edita/publica/exclui os PRÓPRIOS artigos, não os de todo mundo.
    grants: [
      {
        resource: "articles",
        actions: ["VIEW", "CREATE", "EDIT", "DELETE", "PUBLISH"],
        scope: SELF,
      },
    ],
  },
];
