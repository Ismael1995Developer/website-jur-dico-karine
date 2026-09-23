# AUTENTICAÇÃO → TENANT CONTEXT — mapeamento real

> Fase 1.2A. Mapeamento do fluxo de autenticação/autorização atual (`src/lib/auth.ts`, `src/lib/permissions/**`) e de como o Tenant Context (`src/lib/tenant/context.ts`, Fase 1.2C) se encaixa nele — evoluindo o que já existe, sem criar um segundo sistema.

## 1. Fluxo real ANTES desta fase (só autenticação + RBAC, sem tenant)

```
POST /api/auth/login
  → prisma.user.findUnique({ email })
  → verifyPassword (bcrypt)
  → signToken({ userId, email, role })  — JWT, HS256, 7 dias
  → setSessionCookie (cookie httpOnly "blog_session")

Toda rota autenticada:
  cookies().get("blog_session") → verifyToken (jwt.verify) → JWTPayload { userId, email, role, iat, exp }
  → getCurrentUser(): busca fresca no banco (SEM cache) — bloqueia INACTIVE/SUSPENDED,
    checa sessionsInvalidatedAt > iat (sessão revogada), resolve jobRoleName/departamento
  → CurrentUser { id, name, email, role, roleId, primaryDepartmentId, ... }

Guards (src/lib/auth.ts), em ordem de uso mais comum:
  requireAuth()          → só autenticado, sem checar nada além disso
  requireStaff()         → autenticado + (role legado ADMIN/LAWYER OU jobRole não-externo)
  requirePermission(resource, action)
    → requireAuth() + requireNoPendingPasswordChange()
    → role === "ADMIN" (legado) → bypass total, { scope: "ALL" }
    → senão: getEffectivePermissions(userId) (Role→RolePermission + UserPermissionOverride)
    → can(permissions, resource, action) → { scope } ou 403
  requireAdmin()          → só role === "ADMIN" (legado)
```

**Nada neste fluxo sabia o que era "tenant"** — `JWTPayload`, `CurrentUser`, `getEffectivePermissions` nunca mencionavam tenant porque o schema não tinha essa coluna antes da Fase 1.1.

## 2. Fluxo REAL depois desta fase (Fase 1.2)

```
LOGIN
  ↓ (igual à seção 1 — nenhuma mudança na autenticação em si)
SESSION (cookie "blog_session", JWT com userId/email/role)
  ↓
USER (getCurrentUser() — igual, sem mudança)
  ↓
TENANT MEMBERSHIP (NOVO — resolveTenantContext(userId), src/lib/tenant/context.ts)
  → prisma.tenantMembership.findMany({ userId, active: true, tenant: { status: "ACTIVE" } })
  → 0 memberships → 403 "sem workspace ativo"
  → 1 membership  → seleciona automaticamente (caso da Karine hoje)
  → >1 memberships → usa cookie "active_tenant_id" como DICA, valida contra as
    memberships reais; sem cookie válido → TenantSelectionRequiredError (409)
  ↓
TENANT CONTEXT { tenantId, tenantSlug, tenantName, membershipId, membershipRole }
  ↓
RBAC (requirePermission — REAPROVEITADO sem alteração)
  ↓
SCOPE (scope-filters.ts — REAPROVEITADO, + clientScopeWhere/attendanceScopeWhere novos)
  ↓
QUERY (repository — tenantId + scopeWhere combinados no `where` do Prisma)
  ↓
BANCO
```

**Onde o tenant entra**: um módulo NOVO (`src/lib/tenant/context.ts`), não uma alteração de `auth.ts`. `requireAuth`/`requirePermission` continuam exatamente como estavam — `context.ts` os importa e chama, adicionando a resolução de tenant por cima. Duas funções novas fazem o papel de "ponto de entrada único" para rotas migradas:

```ts
requireTenant(); // requireAuth() + tenant
requireTenantPermission(resource, action); // requirePermission() + tenant + scopeCtx pronto
```

Isso substitui o padrão repetido em toda rota já migrada para RBAC (`requirePermission` + `getDepartmentPeerIds` condicional + montar `ScopeContext` manualmente) por uma única chamada — ver `TENANT_CONTEXT.md` para o detalhe de uso.

## 3. Login — o que mudou

`POST /api/auth/login` ganhou um passo BEST-EFFORT no final (depois de gravar o cookie de sessão): tenta `resolveTenantContext(user.id)` e, se resolver, grava o cookie `active_tenant_id`. **Nunca bloqueia o login** — se não houver `TenantMembership` nenhuma (situação de HOJE em produção/dev, pré-migration) ou se houver mais de uma sem seleção prévia, o login segue normalmente sem esse cookie; rotas ainda não migradas para `requireTenant()`/`requireTenantPermission()` não dependem dele.

`POST /api/auth/logout` ganhou a limpeza simétrica do cookie `active_tenant_id`.

## 4. Troca de tenant — `POST /api/auth/switch-tenant` (Fase 1.2S)

Novo endpoint. Recebe `{ tenantId }` no corpo — **nunca tratado como autoridade**: validado contra `TenantMembership` real do usuário autenticado (`userId + tenantId + active: true + tenant.status: "ACTIVE"`) antes de gravar o cookie. Tentar trocar para um tenant ao qual não se pertence → 403 (nunca 404, para não revelar se o tenant existe). UI de seleção de workspace fica para depois — a rota já está pronta.

## 5. ADMIN legado — o que essa mudança revela (sem alterar `requirePermission`)

`requirePermission` continua dando bypass total (`scope: "ALL"`) para `role === "ADMIN"` — **isso não mudou nesta fase**. O que mudou é que agora existe uma segunda checagem, INDEPENDENTE, que nunca depende do RBAC: `resolveTenantContext` só resolve tenants aos quais o usuário tem `TenantMembership` de verdade. Um ADMIN legado com bypass total de permissões ainda assim NUNCA consegue operar num tenant ao qual não pertence — a checagem de tenant vem ANTES/em paralelo à de RBAC, não depois. Isso já implementa, na prática, a regra "ADMIN legado = TENANT_ADMIN do(s) tenant(s) a que pertence, nunca administrador global" — sem precisar de uma migration nova ou de reescrever `requirePermission`. Ver `MULTITENANCY_SECURITY.md`, seção 3, para a distinção completa TENANT_ADMIN/PLATFORM_ADMIN.

## 6. O que esta fase NÃO mudou em `auth.ts`

Nenhuma linha de `src/lib/auth.ts` foi alterada. `JWTPayload`/`CurrentUser` continuam sem campo de tenant — de propósito: colocar `tenantId` dentro do JWT obrigaria reemitir todos os tokens ativos numa mudança de membership, e a resolução fresca a cada requisição (mesmo padrão de `getCurrentUser()`) já é segura o bastante para o volume desta aplicação.
