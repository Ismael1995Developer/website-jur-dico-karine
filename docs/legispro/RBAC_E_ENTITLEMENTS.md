# RBAC E ENTITLEMENTS — LegisPro

> Fase 1I. Reaproveita integralmente o motor de RBAC já existente e testado (`src/lib/permissions/**`, `docs/FASE_2_CORRECOES.md`) — não cria um segundo sistema de permissões. Adiciona uma camada nova (Entitlements) por cima, sem misturar as duas.

> **Status Fase 1.2**: `Plan`/`PlanFeature`/`TenantEntitlement` (seção 3) permanecem 100% proposta — decisão explícita de não misturar billing/entitlements com a fundação de tenant/RBAC (ver `MODELO_DE_DADOS_SAAS.md`). O que mudou: RBAC de ação+escopo (SELF/ASSIGNED/DEPARTMENT/ALL) passou a ser combinado com filtro de `tenantId` em 11 rotas (Onda MT-1) — sempre `tenantId` PRIMEIRO, escopo DEPOIS, nunca a ordem invertida (ver `TENANT_CONTEXT.md`). `requirePermission` (seção 2 abaixo) não foi alterado; `requireTenantPermission` (novo, `src/lib/tenant/context.ts`) o envolve e adiciona a resolução de tenant por cima — a ordem descrita na seção 2 agora tem uma etapa 0 antes da 1: resolução de tenant, sempre antes de qualquer checagem RBAC.

## 1. Por que separar "o escritório contratou" de "o usuário pode"

Hoje (single-tenant) essas duas perguntas têm a mesma resposta na prática: se a feature existe no código, todo escritório (só existe 1) "tem" ela, e o único filtro é RBAC. No SaaS isso quebra: dois tenants no mesmo código-fonte podem ter contratos diferentes. Misturar as duas checagens no mesmo guard levaria a bugs de dois tipos:

- Usuário sem a permissão RBAC "vê" que a feature existe (porque o tenant contratou) — vazamento de informação sobre o que o produto oferece, mas não é o problema grave.
- Usuário COM a permissão RBAC consegue usar uma feature que o tenant NÃO contratou — **isso é grave**: é o escritório usando algo que não pagou, e do ponto de vista de segurança é indistinguível de um bug de autorização.

## 2. As 3 camadas, em ordem de checagem

```
1. requireAuth()                                → 401 se não autenticado
2. tenant.hasEntitlement(featureKey)             → 403 "recurso não contratado" (mensagem própria)
3. requirePermission(resource, action)           → 403 "sem permissão" (motor já existente)
4. scope (dentro do que requirePermission devolve) → filtro de dados na query
```

A ordem importa: checar entitlement ANTES de RBAC evita gastar uma consulta ao motor de permissões (2 queries, `getEffectivePermissions`) quando a resposta já seria negativa por não ter o plano — mas o motivo principal não é performance, é **mensagem de erro correta** (o usuário precisa saber se o problema é "seu escritório não tem isso" ou "você não tem permissão", são ações de correção diferentes: falar com o financeiro do escritório vs. falar com o ADMIN do sistema).

## 3. `TenantEntitlement` — o que já existe hoje e o que é novo

Reaproveitado sem alteração:

- `Role → RolePermission → Permission` + `UserPermissionOverride` (`src/lib/permissions/engine.ts`, `computeEffectivePermissions`).
- `requirePermission(resource, action)` (`src/lib/auth.ts`) — só ganha, no futuro, a checagem de entitlement ANTES do que já faz hoje, não uma reescrita.
- `scope-filters.ts` (`processScopeWhere`, `isOwnerInScope` etc.) — escopo de dado continua sendo uma pergunta 100% RBAC, sem relação com entitlement.

Novo (proposta em `MODELO_DE_DADOS_SAAS.md`): `Plan`, `PlanFeature`, `TenantEntitlement`.

```ts
// src/lib/entitlements/index.ts (proposta — não implementado)
export async function hasEntitlement(
  tenantId: number,
  featureKey: string,
): Promise<boolean> {
  const entitlement = await prisma.tenantEntitlement.findUnique({
    where: { tenantId_featureKey: { tenantId, featureKey } },
  });
  if (!entitlement) return false;
  if (!entitlement.active) return false;
  if (entitlement.expiresAt && entitlement.expiresAt < new Date()) return false;
  if (
    entitlement.limit != null &&
    (entitlement.usage ?? 0) >= entitlement.limit
  )
    return false;
  return true;
}

export async function requireEntitlement(tenantId: number, featureKey: string) {
  if (!(await hasEntitlement(tenantId, featureKey))) {
    throw new AuthError(`Recurso "${featureKey}" não contratado.`, 403);
  }
}
```

## 4. Exemplo de uso combinado (Portal do Cliente, Fase 13)

```ts
export async function GET(req: NextRequest) {
  try {
    const { tenantId } = await requireAuth(); // 1
    await requireEntitlement(tenantId, "clientPortal"); // 2 — plano intermediário+
    const { user, scope } = await requirePermission("clients", "VIEW"); // 3
    // ... scope aplicado na query normalmente (4)
  } catch (error) {
    return handleApiError(error);
  }
}
```

## 5. Classificação obrigatória de toda feature (CORE / PLAN / ADD-ON / CONSUMPTION)

| Tipo            | Significado                              | Como é checado                                                          | Exemplo                                                                    |
| --------------- | ---------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| **CORE**        | Todo tenant tem, independente de plano   | Não precisa de `TenantEntitlement` — só RBAC                            | Clientes, Processos, Agenda básica                                         |
| **PLAN**        | Incluído a partir de um plano específico | `TenantEntitlement.kind = "PLAN"`, sem `limit`/`usage` (é liga/desliga) | Portal do Cliente, Automações, Relatórios avançados                        |
| **ADD-ON**      | Contratado à parte, qualquer plano       | `TenantEntitlement.kind = "ADD_ON"`, com `expiresAt` se for por período | Site jurídico, Diligências, Assinatura, Filial extra                       |
| **CONSUMPTION** | Medido e cobrado por uso                 | `TenantEntitlement.kind = "CONSUMPTION"`, com `limit`+`usage`           | Créditos de IA, OAB monitorada, storage excedente, transação de assinatura |

Toda feature nova responde essa classificação antes de existir código (já registrado no checklist de `ARQUITETURA_LEGISPRO.md`, seção 7).

## 6. Regras explícitas de não regressão

- **RBAC nunca decide entitlement.** Um cargo com `users:MANAGE` não pode, por isso, liberar um add-on não contratado.
- **Entitlement nunca decide permissão.** O tenant ter contratado Portal do Cliente não dá a QUALQUER usuário do tenant acesso a ele — ainda precisa da permissão RBAC correspondente (ex.: um Estagiário pode não ter `clients:VIEW` mesmo com o tenant no plano Superior).
- **`ALL` de escopo nunca vira `DELETE` de ação** — regra já vigente e testada no motor atual (`clients:VIEW`+`ALL` nunca autoriza `clients:DELETE`, `can()` busca a chave exata `resource:action`).
- **ADMIN legado (`role === "ADMIN"`) precisa deixar de ser bypass global** no momento em que existir mais de 1 tenant — ver risco já registrado em `MODELO_DE_DADOS_SAAS.md`, seção 4.

## 7. Testes obrigatórios (quando implementado)

```
Tenant sem entitlement "clientPortal" + usuário com clients:VIEW+ALL → 403 (entitlement).
Tenant COM entitlement "clientPortal" + usuário sem clients:VIEW    → 403 (RBAC).
Tenant COM entitlement + usuário COM permissão + escopo ASSIGNED    → só os próprios.
Consumo no limite (usage == limit) → 403 mesmo com entitlement.active=true.
Add-on expirado (expiresAt no passado) → 403 mesmo com active=true.
```
