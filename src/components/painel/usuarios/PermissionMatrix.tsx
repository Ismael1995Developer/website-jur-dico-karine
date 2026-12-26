"use client";

import { useMemo } from "react";
import {
  ACTION_LABELS,
  PERMISSION_SCOPES,
  RESOURCE_CATALOG,
  SITE_PANEL_RESOURCES,
  SCOPE_LABELS,
  permissionKey,
  type PermissionAction,
  type PermissionScope,
  type ResourceDefinition,
} from "@/lib/permissions/catalog";

/** Estado local da matriz: chave `${resource}|${action}` -> escopo concedido.
 * Ausência da chave = não concedido. Um único escopo por recurso (não por
 * ação) — mesma granularidade usada pelos templates em `role-templates.ts`. */
export type GrantMap = Record<string, PermissionScope>;

const DEFAULT_SCOPE: PermissionScope = "DEPARTMENT";

export function matrixKey(resource: string, action: string): string {
  return `${resource}|${action}`;
}

function currentResourceScope(
  grants: GrantMap,
  def: ResourceDefinition,
): PermissionScope {
  for (const action of def.actions) {
    const scope = grants[matrixKey(def.resource, action)];
    if (scope) return scope;
  }
  return DEFAULT_SCOPE;
}

export function withToggledAction(
  grants: GrantMap,
  def: ResourceDefinition,
  action: PermissionAction,
): GrantMap {
  const key = matrixKey(def.resource, action);
  const next = { ...grants };
  if (next[key]) {
    delete next[key];
  } else {
    next[key] = def.scoped ? currentResourceScope(grants, def) : "ALL";
  }
  return next;
}

export function withToggledResource(
  grants: GrantMap,
  def: ResourceDefinition,
): GrantMap {
  return withToggledResources(grants, [def]);
}

/** Mesma lógica de `withToggledResource`, mas para vários recursos de uma vez
 * (checkbox "selecionar todas as permissões" / "selecionar grupo"). Concedido
 * = todo mundo já tinha todas as ações; nesse caso desmarca tudo, senão
 * concede tudo (cada recurso escopado preserva o escopo já escolhido nele). */
export function withToggledResources(
  grants: GrantMap,
  defs: ResourceDefinition[],
): GrantMap {
  const allGranted = defs.every((def) =>
    def.actions.every((a) => grants[matrixKey(def.resource, a)]),
  );
  const next = { ...grants };
  for (const def of defs) {
    const scope = def.scoped ? currentResourceScope(grants, def) : "ALL";
    for (const action of def.actions) {
      const key = matrixKey(def.resource, action);
      if (allGranted) delete next[key];
      else next[key] = scope;
    }
  }
  return next;
}

export function withResourceScope(
  grants: GrantMap,
  def: ResourceDefinition,
  scope: PermissionScope,
): GrantMap {
  const next = { ...grants };
  for (const action of def.actions) {
    const key = matrixKey(def.resource, action);
    if (next[key]) next[key] = scope;
  }
  return next;
}

/** Converte para o contrato de `permissions[]` de Cargos (só os concedidos). */
export function grantMapToRoleGrants(grants: GrantMap): Array<{
  resource: string;
  action: PermissionAction;
  scope: PermissionScope;
}> {
  return Object.entries(grants).map(([key, scope]) => {
    const [resource, action] = key.split("|");
    return { resource, action: action as PermissionAction, scope };
  });
}

/** Converte para o contrato de `permissions[]` de Usuários — matriz completa
 * (Épico 25/27: o repositório substitui todos os overrides pelo estado
 * desejado enviado, então precisa ver TODAS as combinações, não só as
 * marcadas). */
export function grantMapToDesiredUserGrants(grants: GrantMap): Array<{
  resource: string;
  action: PermissionAction;
  granted: boolean;
  scope: PermissionScope;
}> {
  const out: Array<{
    resource: string;
    action: PermissionAction;
    granted: boolean;
    scope: PermissionScope;
  }> = [];
  for (const def of RESOURCE_CATALOG) {
    for (const action of def.actions) {
      const scope = grants[matrixKey(def.resource, action)];
      out.push({
        resource: def.resource,
        action,
        granted: Boolean(scope),
        scope: scope ?? "ALL",
      });
    }
  }
  return out;
}

/** Carrega a matriz a partir do template de um Cargo (`RoleDTO.permissions`). */
export function roleGrantsToMap(
  permissions: Array<{ resource: string; action: string; scope: string }>,
): GrantMap {
  const map: GrantMap = {};
  for (const p of permissions) {
    map[matrixKey(p.resource, p.action)] = p.scope as PermissionScope;
  }
  return map;
}

/** Carrega a matriz a partir das permissões efetivas de um usuário
 * (`UserDetailDTO.permissions`, já resolvidas: template + overrides). */
export function effectivePermissionsToMap(
  permissions: Record<
    string,
    { granted: boolean; scope: string; isOverride: boolean }
  >,
): GrantMap {
  const map: GrantMap = {};
  for (const def of RESOURCE_CATALOG) {
    for (const action of def.actions) {
      const entry = permissions[permissionKey(def.resource, action)];
      if (entry?.granted) {
        map[matrixKey(def.resource, action)] = entry.scope as PermissionScope;
      }
    }
  }
  return map;
}

interface PermissionMatrixProps {
  grants: GrantMap;
  onChange: (next: GrantMap) => void;
  disabled?: boolean;
  /** Recursos que nem aparecem (ex.: administração para agente de IA). */
  excludeResources?: readonly string[];
}

export default function PermissionMatrix({
  grants,
  onChange,
  disabled = false,
  excludeResources,
}: PermissionMatrixProps) {
  // Só os recursos do painel do site; concessões fora dele ficam intocadas.
  const catalog = useMemo(
    () =>
      RESOURCE_CATALOG.filter(
        (def) =>
          SITE_PANEL_RESOURCES.includes(def.resource) &&
          !excludeResources?.includes(def.resource),
      ),
    [excludeResources],
  );
  const groups = useMemo(() => {
    const map = new Map<string, ResourceDefinition[]>();
    for (const def of catalog) {
      const list = map.get(def.group) ?? [];
      list.push(def);
      map.set(def.group, list);
    }
    return Array.from(map.entries());
  }, [catalog]);

  const grantedCountOf = (defs: ResourceDefinition[]) =>
    defs.reduce(
      (sum, def) =>
        sum +
        def.actions.filter((a) => grants[matrixKey(def.resource, a)]).length,
      0,
    );
  const totalActionsOf = (defs: ResourceDefinition[]) =>
    defs.reduce((sum, def) => sum + def.actions.length, 0);

  const allGrantedCount = grantedCountOf(catalog);
  const allActionsCount = totalActionsOf(catalog);
  const allGranted = allGrantedCount === allActionsCount;
  const someGranted = allGrantedCount > 0 && !allGranted;

  return (
    <div>
      <label className="mb-3 flex items-center gap-2 border-b border-gray-100 pb-3 text-sm font-semibold text-gray-800">
        <input
          type="checkbox"
          checked={allGranted}
          ref={(el) => {
            if (el) el.indeterminate = someGranted;
          }}
          disabled={disabled}
          onChange={() => onChange(withToggledResources(grants, catalog))}
          className="rounded"
        />
        Selecionar todas as permissões
      </label>
      {groups.map(([group, defs]) => {
        const groupGrantedCount = grantedCountOf(defs);
        const groupAllGranted = groupGrantedCount === totalActionsOf(defs);
        const groupSomeGranted = groupGrantedCount > 0 && !groupAllGranted;
        return (
          <div key={group} className="mb-5 last:mb-0">
            <label className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-gray-400">
              <input
                type="checkbox"
                checked={groupAllGranted}
                ref={(el) => {
                  if (el) el.indeterminate = groupSomeGranted;
                }}
                disabled={disabled}
                onChange={() => onChange(withToggledResources(grants, defs))}
                className="rounded normal-case"
              />
              {group}
            </label>
            <div className="space-y-1.5">
              {defs.map((def) => {
                const grantedCount = def.actions.filter(
                  (a) => grants[matrixKey(def.resource, a)],
                ).length;
                const resourceAllGranted = grantedCount === def.actions.length;
                const resourceSomeGranted =
                  grantedCount > 0 && !resourceAllGranted;
                const scope = currentResourceScope(grants, def);

                return (
                  <div
                    key={def.resource}
                    className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-gray-100 px-3 py-2 hover:bg-gray-50/60"
                  >
                    <label className="flex w-full shrink-0 items-center gap-2 text-sm font-medium text-gray-800 sm:w-44">
                      <input
                        type="checkbox"
                        checked={resourceAllGranted}
                        ref={(el) => {
                          if (el) el.indeterminate = resourceSomeGranted;
                        }}
                        disabled={disabled}
                        onChange={() =>
                          onChange(withToggledResource(grants, def))
                        }
                        className="rounded"
                      />
                      {def.label}
                    </label>
                    <div className="flex min-w-[200px] flex-1 flex-wrap gap-x-3 gap-y-1">
                      {def.actions.map((action) => (
                        <label
                          key={action}
                          className="flex items-center gap-1.5 text-xs text-gray-600"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(
                              grants[matrixKey(def.resource, action)],
                            )}
                            disabled={disabled}
                            onChange={() =>
                              onChange(withToggledAction(grants, def, action))
                            }
                            className="rounded"
                          />
                          {ACTION_LABELS[action]}
                        </label>
                      ))}
                    </div>
                    {def.scoped && grantedCount > 0 && (
                      <select
                        value={scope}
                        disabled={disabled}
                        onChange={(e) =>
                          onChange(
                            withResourceScope(
                              grants,
                              def,
                              e.target.value as PermissionScope,
                            ),
                          )
                        }
                        className="ml-auto shrink-0 rounded border border-gray-200 px-2 py-1 text-xs text-gray-700"
                        aria-label={`Escopo de ${def.label}`}
                      >
                        {PERMISSION_SCOPES.map((s) => (
                          <option key={s} value={s}>
                            {SCOPE_LABELS[s]}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
