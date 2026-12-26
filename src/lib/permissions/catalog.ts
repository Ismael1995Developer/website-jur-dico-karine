/**
 * Vocabulário de permissões — RESOURCE:ACTION (Épico 21). Fonte única da
 * verdade: o seed (`prisma/seed-rbac.ts`), o motor de autorização
 * (`./engine.ts`) e a UI de matriz de permissões usam só este arquivo — não
 * espalhar strings de permissão soltas por outros módulos.
 *
 * Nem todo recurso precisa de toda ação (Épico 22): cada entrada declara só
 * as ações que fazem sentido para aquele recurso.
 */

export const PERMISSION_ACTIONS = [
  "VIEW",
  "CREATE",
  "EDIT",
  "DELETE",
  "EXPORT",
  "ASSIGN",
  "APPROVE",
  "MANAGE",
  "PUBLISH",
  "IMPORT",
  "DISABLE",
] as const;

export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

export const ACTION_LABELS: Record<PermissionAction, string> = {
  VIEW: "Ver",
  CREATE: "Criar",
  EDIT: "Editar",
  DELETE: "Excluir",
  EXPORT: "Exportar",
  ASSIGN: "Atribuir",
  APPROVE: "Aprovar",
  MANAGE: "Gerenciar",
  PUBLISH: "Publicar",
  IMPORT: "Importar",
  DISABLE: "Desativar",
};

export const PERMISSION_SCOPES = [
  "SELF",
  "ASSIGNED",
  "DEPARTMENT",
  "ALL",
] as const;

export type PermissionScope = (typeof PERMISSION_SCOPES)[number];

export const SCOPE_LABELS: Record<PermissionScope, string> = {
  SELF: "Só o próprio",
  ASSIGNED: "Atribuídos a mim",
  DEPARTMENT: "Do meu departamento",
  ALL: "Todos",
};

export interface ResourceDefinition {
  resource: string;
  label: string;
  group: string;
  actions: PermissionAction[];
  /** Recurso aceita escopo (Épico 23) — a maioria aceita; catálogo/admin
   * globais (roles, departments, settings, audit) normalmente não. */
  scoped?: boolean;
}

export const RESOURCE_CATALOG: ResourceDefinition[] = [
  {
    resource: "dashboard",
    label: "Dashboard",
    group: "Gestão",
    actions: ["VIEW"],
  },
  {
    resource: "clients",
    label: "Clientes",
    group: "Gestão",
    actions: ["VIEW", "CREATE", "EDIT", "DELETE", "EXPORT"],
    scoped: true,
  },
  {
    resource: "processes",
    label: "Processos",
    group: "Gestão",
    actions: ["VIEW", "CREATE", "EDIT", "DELETE", "EXPORT"],
    scoped: true,
  },
  {
    resource: "actions",
    label: "Ações",
    group: "Gestão",
    actions: ["VIEW", "CREATE", "EDIT", "DELETE"],
    scoped: true,
  },
  {
    resource: "agreements",
    label: "Acordos",
    group: "Gestão",
    actions: ["VIEW", "CREATE", "EDIT", "DELETE"],
    scoped: true,
  },
  {
    resource: "contracts",
    label: "Contratos",
    group: "Gestão",
    actions: ["VIEW", "CREATE", "EDIT", "DELETE"],
    scoped: true,
  },
  {
    resource: "documents",
    label: "Documentos",
    group: "Gestão",
    actions: ["VIEW", "CREATE", "EDIT", "DELETE"],
    scoped: true,
  },
  {
    resource: "agenda",
    label: "Agenda",
    group: "Gestão",
    actions: ["VIEW", "CREATE", "EDIT", "DELETE"],
    scoped: true,
  },
  {
    resource: "deadlines",
    label: "Prazos",
    group: "Gestão",
    actions: ["VIEW", "CREATE", "EDIT", "DELETE"],
    scoped: true,
  },
  {
    resource: "hearings",
    label: "Audiências",
    group: "Gestão",
    actions: ["VIEW", "CREATE", "EDIT", "DELETE"],
    scoped: true,
  },
  {
    resource: "partners",
    label: "Advogados parceiros",
    group: "Gestão",
    actions: ["VIEW", "CREATE", "EDIT"],
  },
  {
    resource: "finance",
    label: "Financeiro",
    group: "Financeiro",
    actions: ["VIEW", "CREATE", "EDIT", "DELETE", "EXPORT", "APPROVE"],
    scoped: true,
  },
  {
    resource: "profitability",
    label: "Rentabilidade",
    group: "Financeiro",
    actions: ["VIEW", "EXPORT"],
  },
  {
    resource: "marketing",
    label: "Marketing & Aquisição",
    group: "Financeiro",
    actions: ["VIEW", "CREATE", "EDIT"],
  },
  {
    resource: "crm",
    label: "CRM · Leads",
    group: "Comercial",
    actions: ["VIEW", "CREATE", "EDIT", "DELETE"],
    scoped: true,
  },
  {
    resource: "attendances",
    label: "Atendimentos",
    group: "Comercial",
    actions: ["VIEW", "CREATE", "EDIT", "DELETE"],
    scoped: true,
  },
  {
    resource: "chat",
    label: "Chat",
    group: "Comercial",
    actions: ["VIEW", "CREATE"],
  },
  {
    resource: "appointments",
    label: "Agendamentos",
    group: "Comercial",
    actions: ["VIEW", "CREATE", "EDIT", "DELETE"],
    scoped: true,
  },
  {
    resource: "reminders",
    label: "Lembretes",
    group: "Comercial",
    actions: ["VIEW", "CREATE", "EDIT", "DELETE"],
    scoped: true,
  },
  {
    resource: "articles",
    label: "Artigos (blog)",
    group: "Conteúdo",
    actions: ["VIEW", "CREATE", "EDIT", "DELETE", "PUBLISH"],
    scoped: true,
  },
  {
    resource: "users",
    label: "Usuários",
    group: "Administração",
    actions: ["VIEW", "CREATE", "EDIT", "DISABLE", "MANAGE"],
  },
  {
    resource: "roles",
    label: "Cargos",
    group: "Administração",
    actions: ["VIEW", "MANAGE"],
  },
  {
    resource: "departments",
    label: "Departamentos",
    group: "Administração",
    actions: ["VIEW", "MANAGE"],
  },
  {
    resource: "settings",
    label: "Configurações",
    group: "Administração",
    actions: ["VIEW", "EDIT"],
  },
  {
    resource: "audit",
    label: "Log de auditoria",
    group: "Administração",
    actions: ["VIEW"],
  },
  {
    resource: "data_import_export",
    label: "Importação/exportação em massa",
    group: "Administração",
    actions: ["IMPORT", "EXPORT"],
  },
];

/**
 * Recursos que o painel do site ainda usa (blog, CRM do site, agendamentos e
 * ajustes de acesso). A matriz de permissões da tela mostra só estes; os
 * demais continuam no catálogo porque cargos e seeds já gravados no banco
 * os referenciam, e as concessões que não aparecem são preservadas ao salvar.
 */
export const SITE_PANEL_RESOURCES: readonly string[] = [
  "articles",
  "crm",
  "appointments",
  "users",
  "roles",
  "departments",
  "settings",
];

/**
 * Recursos que um agente de IA (`User.kind = AI`) NUNCA recebe, nem que o
 * cargo ou um override pessoal concedam (decisão do proprietário,
 * 2026-10-07): tudo do grupo Administração. Sem isso, uma chave vazada
 * poderia criar um usuário administrador ou dar mais permissão à própria IA.
 * Aplicado em `getEffectivePermissions` (fonte única do RBAC) e reforçado em
 * `requirePermission`.
 */
export const AI_BLOCKED_RESOURCES: readonly string[] = [
  "users",
  "roles",
  "departments",
  "settings",
  "audit",
  "data_import_export",
];

export function isAiBlockedResource(resource: string): boolean {
  return AI_BLOCKED_RESOURCES.includes(resource);
}

export function isKnownResource(resource: string): boolean {
  return RESOURCE_CATALOG.some((r) => r.resource === resource);
}

export function actionsForResource(resource: string): PermissionAction[] {
  return RESOURCE_CATALOG.find((r) => r.resource === resource)?.actions ?? [];
}

export function isResourceScoped(resource: string): boolean {
  return Boolean(RESOURCE_CATALOG.find((r) => r.resource === resource)?.scoped);
}

/** Todas as combinações resource:action válidas — usado pelo seed. */
export function allPermissionPairs(): Array<{
  resource: string;
  action: PermissionAction;
}> {
  return RESOURCE_CATALOG.flatMap((r) =>
    r.actions.map((action) => ({ resource: r.resource, action })),
  );
}

export function permissionKey(resource: string, action: string): string {
  return `${resource}:${action.toLowerCase()}`;
}
