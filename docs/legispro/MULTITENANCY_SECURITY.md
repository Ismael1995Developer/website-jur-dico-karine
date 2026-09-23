# MULTITENANCY SECURITY — regras de isolamento

> Fase 1.1 (especificação) → Fase 1.2 (implementação parcial). Este documento define as regras que todo código de resolução de `tenantId`/aplicação de escopo multi-tenant precisa seguir. Complementa, sem substituir, `docs/FASE_2_CORRECOES.md` (RBAC de ação+escopo, já implementado e em produção).
>
> **Status Fase 1.2 (atualizado 1.2C)**: implementado em `src/lib/tenant/context.ts` (`resolveTenantContext`/`requireTenantPermission`, não em `requireAuth()` diretamente — ver `AUTH_TENANT_CONTEXT.md`) e aplicado em 47 arquivos de rota / 77 handlers HTTP (Onda MT-1: Clients/Attendances/Processes/CRM; Onda MT-2: Financial/Agreements/Contracts/Documents; Onda 1.2C: Honorários/Sucumbência/Parceiros + toda a camada de relatório/dashboard/rentabilidade financeira). O restante do painel (~71 de 118 rotas — Agenda/Deadlines/Hearings/Reminders/LegalActions/Configurações/Integrações/Importações) ainda não resolve tenant — ver `FASE_1_2_EXECUCAO.md` para a matriz completa e o aviso de sequenciamento antes de qualquer deploy.

## 1. A regra absoluta: `tenantId` nunca vem do cliente

**Nunca** aceitar `tenantId` do corpo da requisição, query string, header customizado ou qualquer valor controlado pelo navegador do usuário — nem para leitura, nem para escrita, nem "só para validar". O único lugar onde `tenantId` pode ser determinado é no servidor, resolvido a partir da sessão autenticada:

```
requireAuth()  (src/lib/auth.ts, inalterado)
  → user (da sessão/JWT, já validado)
  ↓
resolveTenantContext(user.id)  (src/lib/tenant/context.ts, Fase 1.2)
  → membership(s) ativa(s) do user
  → 0 → 403 · 1 → auto-seleciona · >1 → cookie validado contra memberships reais, senão 409 (seleção explícita)
  → tenantId = membership.tenantId
```

Implementado (Fase 1.2) via `requireTenant()`/`requireTenantPermission()`, não dentro de `requireAuth()` em si — ver `AUTH_TENANT_CONTEXT.md`. Um usuário com múltiplos `TenantMembership` escolhe o contexto via `POST /api/auth/switch-tenant`, que valida a escolha contra a LISTA de memberships ativos do próprio usuário autenticado antes de gravar — nunca aceita um `tenantId` arbitrário. 403 para qualquer tentativa de operar sobre um `tenantId` para o qual o usuário autenticado não tem `TenantMembership.active = true`.

**Por que isso é crítico**: um `POST { ..., tenantId: "outro-tenant" }` aceito sem essa checagem é uma escalação de tenant completa — pior que um IDOR comum, porque não vaza um registro, vaza a possibilidade de operar como se fosse outro cliente inteiro do SaaS.

## 2. `Client.responsibleLawyerId`/`Attendance.responsibleLawyerId` seguem a mesma regra do RBAC de escopo

Já implementado em `docs/FASE_2_CORRECOES.md` para outros campos de responsável (`Lead.assignedToId`, `Contract.responsibleLawyerId` etc.): o valor de "responsável" nunca é aceito do corpo da requisição quando o escopo do usuário é `SELF`/`ASSIGNED`/`DEPARTMENT` — o servidor sobrescreve, nunca faz merge. `Client.responsibleLawyerId`/`Attendance.responsibleLawyerId` (Fase 1.1) agora seguem esse padrão (Fase 1.2): `clientScopeWhere`/`attendanceScopeWhere` novos em `scope-filters.ts`, conectados em `GET`/`PATCH`/`DELETE` de `/api/painel/clientes/**` e `/api/painel/atendimentos/**`. A UI/rota de ATRIBUIR um responsável a um Client/Attendance existente continua não implementada (fica para quando houver necessidade de produto — hoje o campo só é lido para escopo, nunca escrito por nenhuma rota).

## 3. ADMIN legado vs. TENANT_ADMIN vs. PLATFORM_ADMIN

`role === "ADMIN"` (`src/lib/auth.ts`, ~30 pontos de uso via `requireAdmin()`/`requireStaff()`) continua sendo um bypass de RBAC em `requirePermission` — **essa função não foi alterada na Fase 1.2**. O que a Fase 1.2 resolveu, SEM tocar em `requirePermission`: `resolveTenantContext` (seção 1) nunca depende de RBAC — só resolve tenants aos quais o usuário tem `TenantMembership.active = true` de verdade. Um ADMIN legado com bypass total de permissões dentro do próprio tenant continua, estruturalmente, incapaz de resolver contexto para um tenant ao qual não pertence — a checagem de tenant é uma camada INDEPENDENTE, aplicada antes/junto da de RBAC, nunca substituída por ela. Isso implementa "ADMIN legado = TENANT_ADMIN do(s) tenant(s) a que pertence" na prática, sem precisar reescrever `requirePermission` nem adicionar um novo enum de role.

Três papéis distintos, para referência (o terceiro — PLATFORM_ADMIN — segue sem uso em nenhuma rota):

| Papel                                | Escopo                                                                                                                  | Hoje                                                                           |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| **TENANT_ADMIN**                     | Bypass de RBAC **dentro do próprio tenant apenas** — o que `ADMIN` legado deveria virar                                 | Não existe a distinção — `ADMIN` de fato é global porque só há 1 tenant        |
| **PLATFORM_ADMIN**                   | Acesso entre tenants — só a equipe da LeadForge/LegisPro, para suporte/operação da plataforma; nunca um cliente do SaaS | Não existe — nenhum código pensa nesse papel ainda                             |
| **member** (`TenantMembership.role`) | Usuário comum dentro do tenant, sujeito a RBAC normal (`Role`/`RolePermission`/escopo)                                  | É o que `TenantMembership.role` já modela hoje (`owner`/`member`, ver seção 4) |

**Regra explícita**: migrar `ADMIN` legado para `TENANT_ADMIN` NUNCA deve, por si só, virar `PLATFORM_ADMIN`. Um escritório-tenant que hoje tem um usuário `ADMIN` continua sendo administrador só do próprio escritório quando o segundo tenant nascer — não ganha automaticamente acesso a nenhum outro tenant (garantido estruturalmente, ver acima).

**`PLATFORM_ADMIN` (Fase 1.2D/1.2T)**: projetado como `isPlatformAdmin(userId)` em `src/lib/tenant/context.ts` — allowlist explícita por variável de ambiente (`PLATFORM_ADMIN_USER_IDS`), fora do banco (nenhum `TenantMembership.role`/coluna de `User` concede isso — um `TENANT_ADMIN` nunca pode se autopromover). **Não usado em nenhuma rota ainda** — não existe fluxo de suporte/operação entre tenants implementado, só o hook pronto para quando for necessário.

**Trabalho pendente**: nenhuma rota individualmente checa "é `PLATFORM_ADMIN`?" — quando um fluxo de suporte entre tenants for necessário (ex.: um operador da LeadForge investigando um problema em nome de um tenant), ele precisa ser uma exceção AUDITADA (registrar em `AuditLog` que um platform admin acessou dados de um tenant específico), não um bypass silencioso.

## 4. `TenantMembership.role` (owner/member) é independente do RBAC granular (`Role`/`RolePermission`)

São duas coisas diferentes, não confundir:

- **`TenantMembership.role`** ("owner"/"member"): resposta a "esse usuário administra a ASSINATURA/conta do tenant?" (ex.: só `owner` pode ver fatura, trocar plano, adicionar/remover outros membros do tenant). Não é RBAC de dados de negócio.
- **`Role`/`RolePermission`/`UserPermissionOverride`** (motor já existente, `src/lib/permissions/**`): resposta a "esse usuário pode ver/editar/excluir Clientes, Processos, etc., e sobre quais registros (escopo)?". Continua funcionando exatamente como hoje, sem qualquer alteração nesta fase.

Um `owner` de `TenantMembership` não ganha automaticamente `clients:DELETE`+`ALL` — ainda precisa da `Role` correspondente. Da mesma forma, um `Role` com todas as permissões não dá acesso à área de billing/conta do tenant — isso é `TenantMembership.role`.

## 5. Isolamento no nível do schema não é enforcement — status real após a Fase 1.2

O schema (`tenantId` nas 25 tabelas `TENANT DIRETO`, `@@unique([tenantId, campo])` em vez de global) torna o isolamento POSSÍVEL — não o garante sozinho. A Fase 1.2 (ondas MT-1, MT-2 e 1.2C) tornou o isolamento REAL em **47 arquivos de rota / 77 handlers HTTP** (Clients/Attendances/Processes/CRM/Financial/Agreements/Contracts/Documents/Honorários/Sucumbência/Parceiros/Dashboard/Rentabilidade — matriz completa em `TENANT_ROUTE_MATRIX.md`), sempre via `tenantId` como parâmetro EXPLÍCITO nos repositories (a decisão de `MODELO_DE_DADOS_SAAS.md` seção 3 de NUNCA usar uma extensão automática tipo AsyncLocalStorage foi mantida — nenhuma injeção mágica). Para as ~71 rotas restantes do painel (Agenda/Deadlines/Hearings/Reminders/LegalActions/Configurações/Integrações/Importações — MT-3/MT-4), nada mudou: continuam se comportando como single-tenant mesmo com a coluna existindo. **Risco que permanece**: criar um segundo tenant real em produção antes de TODAS as rotas estarem migradas causa vazamento imediato nas rotas ainda não migradas. A recomendação da Fase 1.1 continua valendo integralmente.

## 6. Testes anti-IDOR/isolamento — status após a Fase 1.2

Fase 1.1 (`src/lib/tenant/tenant-isolation.integration.test.ts`, nível de schema/query Prisma direta):

```
✓ Query filtrada por tenantId da Karine não retorna dado de outro tenant.
✓ Query filtrada por tenantId de outro tenant não retorna dado da Karine.
✓ Usuário de um tenant não tem TenantMembership implícito em outro tenant.
✓ Dois tenants podem ter Role com nome igual (constraint composta funciona).
✓ Buscar recurso de outro tenant filtrando pelo tenantId errado retorna null.
```

Fase 1.2, novo (`src/lib/tenant/mt1-cross-tenant.integration.test.ts`, nível de repository — as funções que as rotas de fato chamam):

```
✓ GET cross-tenant (Client/Process/Attendance): null/404, nunca 403 nem dado vazado.
✓ UPDATE cross-tenant (Client): NotFoundError, nunca escreve.
✓ DELETE cross-tenant (Client): NotFoundError, nunca apaga.
✓ CREATE cross-tenant via relação (Process→Client de outro tenant): bloqueado.
✓ CREATE cross-tenant via relação (Attendance→Client/Process de outro tenant): bloqueado.
✓ Lead: isolamento direto confirmado via findFirst({ id, tenantId }).
```

Mais testes mocados de rota (`clientes/`, `atendimentos/`, `crm/`, `processos/route.test.ts`) provando 401/403/404 no nível HTTP para os 11 endpoints migrados — ver `FASE_1_2_EXECUCAO.md` seção 7 para a lista completa.

**Fechado em 1.2B**: `tenant-admin-real.integration.test.ts` cria um usuário `role: "ADMIN"` real com `TenantMembership` só no Tenant B e prova, contra dados reais do tenant Karine, que ele nunca enxerga Client/FinancialEntry/Agreement de Karine — a prova deixou de ser só estrutural (seção 3).

**Fechado em 1.2C** (`financial-reports-cross-tenant.integration.test.ts`, 9/9 PASS): cenário financeiro real (Tenant A: Receita 10.000/Despesa 2.000; Tenant B: Receita 50.000/Despesa 20.000, ambos sintéticos) contra o banco paralelo, provando Dashboard (`computeDashboardFinance`) e Rentabilidade (`getProfitabilitySummary`/`getClientProfitability`) tenant-safe, incluindo consistência de drill-down (SUM das linhas de detalhe bate com o total do card) e filtro combinado (tenant + clientId) — detalhe completo em `FASE_1_2_EXECUCAO.md` seção 8.

**Ainda falta**: testes de ponta a ponta HTTP (via `route.ts`, não só a função de repository direto) para as ondas MT-2/1.2C recém-migradas; cenário financeiro real cobrindo Honorários/Sucumbência/Parceiros/Marketing (hoje só garantidos por suíte mocada, não por um cenário Tenant A/B real); MT-3/MT-4 (ainda não migradas) não têm nenhum teste de isolamento porque não têm tenant nenhum ainda.

## 7. O que a Fase 1.1 não fazia — e o que a Fase 1.2 resolveu

| Item (Fase 1.1)                                     | Status Fase 1.2 (atualizado 1.2C)                                                                                     |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Não resolve `tenantId` em nenhum Route Handler      | ✅ Resolvido em 47 arquivos de rota / 77 handlers (`requireTenantPermission`) — ~71 rotas pendentes (MT-3/MT-4)       |
| Não filtra nenhuma query de produção por `tenantId` | ✅ Filtrado nos repositories dos domínios de MT-1+MT-2+1.2C, incluindo agregados/relatórios (dashboard/rentabilidade) |
| Não implementa TENANT_ADMIN/PLATFORM_ADMIN          | ✅ TENANT_ADMIN resolvido estruturalmente (seção 3); PLATFORM_ADMIN só o hook, sem uso                                |
| Não cria um segundo tenant real                     | Continua não criando — só tenants sintéticos de teste no paralelo                                                     |
| Não ativa Row-Level Security no Postgres            | Decisão mantida — não é a estratégia adotada (parâmetro explícito, não RLS)                                           |
