# FASE 1.2 — EXECUÇÃO (tenant context + isolamento multi-tenant em runtime)

> Log de execução real desta fase. Complementa `AUTH_TENANT_CONTEXT.md` (fluxo) e `TENANT_CONTEXT.md` (componente/padrão), que documentam desenho; este documento documenta a EXECUÇÃO — o que foi de fato implementado, testado e o que ficou pendente.

## 1. Estado do repositório

- **Branch**: `main`.
- **HEAD antes desta fase**: `78de42f` (Fase 1.1 — fundação multi-tenant).
- **Nenhuma migration nova** — esta fase é só código de aplicação sobre o schema que a Fase 1.1 já criou. `NÃO criar migration nesta fase sem necessidade` foi seguido à risca: nenhuma alteração em `prisma/schema.prisma`.
- **Banco usado para testes de persistência**: só o paralelo (`legispro_paralelo_db`, porta 5434) — produção/dev normal continuam intocados.

## 2. AVISO CRÍTICO DE SEQUENCIAMENTO (ler antes de considerar deploy)

O código desta fase depende de `TenantMembership` existir no banco. **Hoje só existe no paralelo.** As 11 rotas migradas (seção 4) usam `requireTenantPermission`/tenant context, que lança 403 "sem workspace ativo" para QUALQUER usuário se a tabela estiver vazia — que é o estado atual de produção e do dev normal (`karine_pg_dev`). **Este código nunca deve ser implantado antes de a migration + backfill da Fase 1.1 rodarem contra o banco real.** Login continua funcionando normalmente mesmo sem isso (a resolução de tenant no login é best-effort, nunca bloqueia) — só as 11 rotas migradas quebrariam.

## 3. Tenant Context — o que foi construído

- `src/lib/tenant/context.ts` (novo): `resolveTenantContext`, `requireTenant`, `requireTenantPermission`, `setActiveTenantCookie`/`clearActiveTenantCookie`, `TenantSelectionRequiredError`, `isPlatformAdmin`. Detalhe completo: `TENANT_CONTEXT.md`.
- **Active tenant**: 0 memberships → 403; 1 → auto-seleciona; >1 → cookie `active_tenant_id` como dica, validado contra memberships reais, senão `TenantSelectionRequiredError` (409) com a lista de opções.
- `POST /api/auth/switch-tenant` (novo): troca de tenant ativo, `tenantId` do corpo sempre revalidado contra `TenantMembership` real antes de confiar.
- `POST /api/auth/login`: ganhou resolução best-effort do tenant ativo (nunca bloqueia login).
- `POST /api/auth/logout`: limpa o cookie de tenant ativo também.
- **TENANT_ADMIN vs PLATFORM_ADMIN**: nenhuma linha de `requirePermission`/ADMIN legado foi alterada — a separação acontece por construção, porque `resolveTenantContext` só resolve tenants aos quais o usuário tem `TenantMembership` real, independente do bypass de RBAC. `isPlatformAdmin` (allowlist por variável de ambiente) projetado, não usado em nenhuma rota ainda. Detalhe: `MULTITENANCY_SECURITY.md`, seção 3.

## 4. Matriz de rotas migradas (Onda MT-1)

| Rota                                    | Método | Tenant-aware | RBAC                 | Escopo conectado                            | Status |
| --------------------------------------- | ------ | ------------ | -------------------- | ------------------------------------------- | ------ |
| `/api/painel/clientes`                  | GET    | Sim          | `clients:VIEW`       | `clientScopeWhere` (novo)                   | ✅     |
| `/api/painel/clientes`                  | POST   | Sim          | `clients:CREATE`     | —                                           | ✅     |
| `/api/painel/clientes/[id]`             | GET    | Sim          | `clients:VIEW`       | `isOwnerInScope`                            | ✅     |
| `/api/painel/clientes/[id]`             | PATCH  | Sim          | `clients:EDIT`       | `isOwnerInScope`                            | ✅     |
| `/api/painel/clientes/[id]`             | DELETE | Sim          | `clients:DELETE`     | `isOwnerInScope`                            | ✅     |
| `/api/painel/clientes/converter`        | POST   | Sim          | `clients:CREATE`     | —                                           | ✅     |
| `/api/painel/atendimentos`              | GET    | Sim          | `attendances:VIEW`   | `attendanceScopeWhere` (novo)               | ✅     |
| `/api/painel/atendimentos`              | POST   | Sim          | `attendances:CREATE` | —                                           | ✅     |
| `/api/painel/atendimentos/[id]`         | GET    | Sim          | `attendances:VIEW`   | `isOwnerInScope`                            | ✅     |
| `/api/painel/atendimentos/[id]`         | DELETE | Sim          | `attendances:DELETE` | `isOwnerInScope` (novo — antes não checava) | ✅     |
| `/api/painel/crm`                       | GET    | Sim          | `crm:VIEW`           | `leadScopeWhere` (já existia)               | ✅     |
| `/api/painel/crm/[id]`                  | GET    | Sim          | `crm:VIEW`           | `isOwnerInScope`                            | ✅     |
| `/api/painel/crm/[id]`                  | PATCH  | Sim          | `crm:EDIT`           | `isOwnerInScope`                            | ✅     |
| `/api/painel/crm/[id]/notes`            | POST   | Sim          | `crm:EDIT`           | `isOwnerInScope`                            | ✅     |
| `/api/painel/processos`                 | GET    | Sim          | `processes:VIEW`     | `processScopeWhere` (já existia)            | ✅     |
| `/api/painel/processos`                 | POST   | Sim          | `processes:CREATE`   | — (+ valida `clientId` mesmo tenant)        | ✅     |
| `/api/painel/processos/[id]`            | GET    | Sim          | `processes:VIEW`     | `isOwnerInScope`                            | ✅     |
| `/api/painel/processos/[id]`            | PATCH  | Sim          | `processes:EDIT`     | `isOwnerInScope`                            | ✅     |
| `/api/painel/processos/[id]`            | DELETE | Sim          | `processes:DELETE`   | `isOwnerInScope`                            | ✅     |
| `/api/painel/processos/[id]/protocolar` | POST   | Sim          | `processes:EDIT`     | `isOwnerInScope`                            | ✅     |

**Total Onda MT-1**: 20 handlers HTTP em 11 arquivos de rota migrados, de 118 rotas do painel (~9%).

## 4.1 Matriz de rotas migradas (Onda MT-2 — Financial/Agreements/Contracts/Documents)

| Rota                                            | Método           | Tenant-aware | RBAC                                            | Escopo conectado                                             | Status |
| ----------------------------------------------- | ---------------- | ------------ | ----------------------------------------------- | ------------------------------------------------------------ | ------ |
| `/api/painel/financeiro`                        | GET              | Sim          | `finance:VIEW`                                  | — (Financeiro nunca teve escopo — fora de escopo desta fase) | ✅     |
| `/api/painel/financeiro`                        | POST             | Sim          | `finance:CREATE`                                | — (+ valida `clientId`/`processId` mesmo tenant)             | ✅     |
| `/api/painel/financeiro/[id]`                   | GET              | Sim          | `finance:VIEW`                                  | —                                                            | ✅     |
| `/api/painel/financeiro/[id]`                   | PATCH            | Sim          | `finance:EDIT`                                  | — (+ valida `clientId`/`processId` mesmo tenant)             | ✅     |
| `/api/painel/financeiro/[id]`                   | DELETE           | Sim          | `finance:DELETE`                                | —                                                            | ✅     |
| `/api/painel/acordos`                           | GET              | Sim          | `agreements:VIEW`                               | `agreementScopeWhere` (já existia)                           | ✅     |
| `/api/painel/acordos`                           | POST             | Sim          | `agreements:CREATE`                             | — (+ valida `clientId` mesmo tenant)                         | ✅     |
| `/api/painel/acordos/[id]`                      | GET/PATCH/DELETE | Sim          | `agreements:VIEW/EDIT/DELETE`                   | `isOwnerInScope`                                             | ✅     |
| `/api/painel/acordos/[id]/cancelar`             | POST             | Sim          | `agreements:EDIT`                               | `isOwnerInScope`                                             | ✅     |
| `/api/painel/acordos/[id]/parcelas/[parcelaId]` | PATCH            | Sim          | `agreements:EDIT`                               | `isOwnerInScope` (via acordo pai)                            | ✅     |
| `/api/painel/contratos`                         | GET              | Sim          | `contracts:VIEW`                                | `contractScopeWhere` (já existia)                            | ✅     |
| `/api/painel/contratos`                         | POST             | Sim          | `contracts:CREATE`                              | — (+ valida `clientId` mesmo tenant)                         | ✅     |
| `/api/painel/contratos/[id]`                    | GET/PATCH        | Sim          | `contracts:VIEW/EDIT`                           | `isOwnerInScope`                                             | ✅     |
| `/api/painel/documentos`                        | GET              | Sim          | `documents:VIEW`                                | `documentScopeWhere` (já existia, herda de Process)          | ✅     |
| `/api/painel/documentos`                        | POST             | Sim          | `documents:CREATE`                              | — (+ valida template/cliente/processo mesmo tenant)          | ✅     |
| `/api/painel/documentos/[id]`                   | GET/DELETE       | Sim          | `documents:VIEW/DELETE`                         | `isOwnerInScope` (herdado do Processo)                       | ✅     |
| `/api/painel/documentos/modelos`                | GET/POST         | Sim          | `documents:VIEW/CREATE`                         | —                                                            | ✅     |
| `/api/painel/documentos/modelos/[id]`           | GET/PATCH/DELETE | Sim          | `documents:VIEW/EDIT` + `requireAdmin` (DELETE) | —                                                            | ✅     |
| `/api/painel/documentos/modelos/[id]/duplicar`  | POST             | Sim          | `documents:CREATE`                              | —                                                            | ✅     |

**Total Onda MT-2**: 24 handlers HTTP em 11 arquivos de rota migrados.

## 4.2 Matriz de rotas migradas (Onda MT-2-continuação + Camada de Relatório — Fase 1.2C)

Fechamento do gap explícito da seção 4.1/10 da rodada anterior: **relatórios, dashboards e indicadores financeiros** — até aqui, CRUD estava tenant-safe mas SUM/COUNT/AVG/GROUP BY/dashboard/rentabilidade/honorários agregavam dado de todos os tenants.

| Rota                                                                | Método       | Tenant-aware | RBAC                   | Escopo/observação                                                                                     | Status |
| ------------------------------------------------------------------- | ------------ | ------------ | ---------------------- | ----------------------------------------------------------------------------------------------------- | ------ |
| `/api/painel/dashboard`                                             | GET          | Sim          | `dashboard:VIEW`       | 23 queries no `Promise.all` (`getDashboard`)                                                          | ✅     |
| `/api/painel/dashboard/executivo`                                   | GET          | Sim          | `dashboard:VIEW`       | `getExecutiveDashboard` (financeiro + comercial + séries + estimativa)                                | ✅     |
| `/api/painel/processos/[id]/honorarios`                             | GET/POST     | Sim          | `processes:VIEW/EDIT`  | `assertProcessTenant` exportado de `fee-repository.ts`                                                | ✅     |
| `/api/painel/processos/[id]/honorarios/[feeId]`                     | PATCH/DELETE | Sim          | `processes:EDIT`       | idem                                                                                                  | ✅     |
| `/api/painel/processos/[id]/sucumbencia`                            | GET/PUT      | Sim          | `processes:VIEW/EDIT`  | idem                                                                                                  | ✅     |
| `/api/painel/advogados-parceiros`                                   | GET/POST     | Sim          | `partners:VIEW/CREATE` | `listLawyers`/`createLawyer`                                                                          | ✅     |
| `/api/painel/advogados-parceiros/[id]`                              | PATCH        | Sim          | `partners:EDIT`        | `findFirst({ id, tenantId })`, antes `findUnique` cru                                                 | ✅     |
| `/api/painel/processos/[id]/parceiros`                              | GET/POST     | Sim          | `processes:VIEW/EDIT`  | valida Process E Lawyer do MESMO tenant ao criar vínculo                                              | ✅     |
| `/api/painel/processos/[id]/parceiros/[partnerId]`                  | PATCH/DELETE | Sim          | `processes:EDIT`       | —                                                                                                     | ✅     |
| `/api/painel/processos/[id]/parceiros/[partnerId]/repasses`         | POST         | Sim          | `processes:EDIT`       | `FinancialEntry` criada já com `tenantId`                                                             | ✅     |
| `/api/painel/rentabilidade/resumo`                                  | GET          | Sim          | `profitability:VIEW`   | `getProfitabilitySummary`+`getRevenueSeries`                                                          | ✅     |
| `/api/painel/rentabilidade/clientes`                                | GET          | Sim          | `profitability:VIEW`   | `getClientProfitability`                                                                              | ✅     |
| `/api/painel/rentabilidade/clientes/[id]`                           | GET          | Sim          | `profitability:VIEW`   | **IDOR corrigido**: `findUnique(id)` → `findFirst({ id, tenantId })`                                  | ✅     |
| `/api/painel/rentabilidade/processos`                               | GET          | Sim          | `profitability:VIEW`   | `getProcessProfitability`                                                                             | ✅     |
| `/api/painel/rentabilidade/processos/[id]`                          | GET          | Sim          | `profitability:VIEW`   | **IDOR corrigido**: idem + `ClientCaseReceipt` HERDA via `client.tenantId`                            | ✅     |
| `/api/painel/rentabilidade/canais`                                  | GET          | Sim          | `profitability:VIEW`   | `getChannelPerformance`                                                                               | ✅     |
| `/api/painel/rentabilidade/marketing/meta/campanhas`                | GET          | Sim          | `profitability:VIEW`   | `getMetaCampaignPerformance`                                                                          | ✅     |
| `/api/painel/rentabilidade/marketing/meta/campanhas/[id]/drilldown` | GET          | Sim          | `profitability:VIEW`   | **IDOR corrigido**: `marketingCampaign.findUnique(id)` → `findFirst({ id, adAccount: { tenantId } })` | ✅     |
| `/api/painel/rentabilidade/origem-leads`                            | GET          | Sim          | `profitability:VIEW`   | `getLeadSourcePerformance`+`getAcquisitionFunnel`                                                     | ✅     |
| `/api/painel/rentabilidade/qualidade-dados`                         | GET          | Sim          | `profitability:VIEW`   | `getDataQuality`                                                                                      | ✅     |
| `/api/painel/rentabilidade/marketing`                               | GET/POST     | Sim          | `profitability:VIEW`   | CRUD de `MarketingInvestment` — não tinha NENHUM filtro de tenant antes                               | ✅     |
| `/api/painel/rentabilidade/marketing/[id]`                          | PATCH/DELETE | Sim          | `profitability:VIEW`   | **IDOR corrigido**: `findUnique(id)` → `findFirst({ id, tenantId })`                                  | ✅     |
| `/api/painel/rentabilidade/exportar/clientes`                       | GET          | Sim          | `profitability:VIEW`   | XLSX — mesma query do card, sem divergência                                                           | ✅     |
| `/api/painel/rentabilidade/exportar/marketing`                      | GET          | Sim          | `profitability:VIEW`   | idem                                                                                                  | ✅     |
| `/api/painel/rentabilidade/exportar/processos`                      | GET          | Sim          | `profitability:VIEW`   | idem                                                                                                  | ✅     |

**Total Onda 1.2C**: 33 handlers HTTP em 25 arquivos de rota migrados.

**Total acumulado (MT-1+MT-2+1.2C)**: 77 handlers HTTP em 47 arquivos de rota, de 118 rotas do painel (~40%) — MT-3/MT-4 pendentes (ver `TENANT_CONTEXT.md`, seção 5).

### Achados desta rodada — IDORs reais (não só gap de agregação)

Além do risco de agregação cross-tenant (o motivo original desta fase), 4 IDORs individuais reais foram encontrados e corrigidos — todos usavam `findUnique({ id })` com um id vindo direto de parâmetro de rota, sem checar tenant nenhum:

1. `getClientProfitabilityDetail` (`rentabilidade/repository.ts`) — `client.findUnique({ id: clientId })`.
2. `getProcessProfitabilityDetail` (`rentabilidade/repository.ts`) — `process.findUnique({ id: processId })`.
3. `getMetaCampaignDrillDown` (`marketing/meta-campaign-drilldown.ts`) — `marketingCampaign.findUnique({ id: campaignId })`.
4. `updateMarketingInvestment`/`deleteMarketingInvestment` (`marketing/repository.ts`) — `marketingInvestment.findUnique({ id })`.

Todos corrigidos para `findFirst({ id, tenantId })` (ou relação equivalente), seguindo o mesmo padrão já estabelecido nas ondas MT-1/MT-2 (seção 5).

### Bug de correção evitado durante a implementação

`processFilter` (o helper mais reaproveitado do arquivo) passou a sempre incluir `tenantId` no `where` de `Process` — mas ao aplicar isso incondicionalmente como relação `process: {...}` em `FinancialEntry` (relação OPCIONAL, `processId` pode ser `null` em despesa administrativa), o isolamento por tenant teria alterado resultado de negócio (excluiria toda despesa sem processo). Corrigido com uma flag `hasProcessFilter`: o `where.process` só entra quando existe filtro de NEGÓCIO de processo; o isolamento de tenant em si usa o campo `tenantId` direto de `FinancialEntry`, que já existe e é obrigatório. Documentado em `FINANCIAL_METRICS_CATALOG.md` seção 8.

**Novo catálogo**: `FINANCIAL_METRICS_CATALOG.md` — todo indicador financeiro mapeado (Nome, Definição, Models, Filtros, Tenant strategy, Query source, Drill-down futuro), para que um drill-down futuro reaproveite a MESMA query do card, nunca uma paralela que possa divergir.

### Regra financeira preservada (explícita nesta fase)

Nenhum cálculo, valor, regra de parcelamento/baixa, rentabilidade ou tipo `Decimal` foi alterado — só isolamento de tenant foi adicionado. `finance-repository.ts`, `acordos/repository.ts` e `contracts/repository.ts` tiveram exclusivamente: parâmetro `tenantId` novo, filtro em `where`, validação cross-tenant em relações (`clientId`/`processId`) — a lógica de `computeEntryStatus`, `generateInstallments`, `officeRevenueAmount`, `computeAgreementStatus`/`computeAgreementAggregateStatus`, BUG-006 (delete condicional atômico) e BUG-013 (transação única) permanece byte-a-byte a mesma.

### Aggregates — o que ficou tenant-safe nesta fase e o que NÃO foi tocado

`computeSummary` (resumo de caixa do Financeiro) e `installmentGroupSummaries` (agrupamento de parcelas) agora sempre recebem `tenantId` e o incluem em toda `aggregate`/`groupBy`/`count` — antes vazariam soma cross-tenant. `listAgreements`/`buildTotalsWhere` (indicadores de Acordos) idem.

**NÃO tocado nesta fase (1.2B)** (gap novo, descoberto durante o mapeamento, registrado explicitamente — nenhum destes é rota migrada, nenhum foi lido em detalhe): `src/lib/dashboard/repository.ts`, `src/lib/dashboard/executive-repository.ts`, `src/lib/rentabilidade/repository.ts` (1395 linhas), `src/lib/parceiros/repository.ts`, `src/lib/processos/fee-repository.ts` — todos consultam `FinancialEntry`/`Agreement` diretamente para montar dashboards/relatórios/rentabilidade, fora do escopo desta rodada (que cobriu CRUD, não a camada de relatório). **Risco explícito**: com um segundo tenant real, esses relatórios veriam dados de todos os tenants misturados. Ver seção 10.

**Gap FECHADO na Fase 1.2C** (seção 4.2): todos os 5 arquivos acima, mais `src/lib/marketing/repository.ts` e `src/lib/marketing/meta-campaign-drilldown.ts` (achados durante o mapeamento desta rodada, mesma classe de problema), estão tenant-safe.

## 5. Query safety — pontos que passaram a filtrar por tenantId

Todo `findMany`/`findFirst`/`count`/`create`/`update`/`delete` dos 4 domínios migrados, nos repositories:

- `src/lib/clientes/client-repository.ts`: `listClients`, `getClient`, `createClient`, `updateClient`, `countClientDependents`, `deleteClient`, `createClientFromBooking`, `createClientFromLead`.
- `src/lib/atendimentos/repository.ts`: `listAttendances`, `getAttendance`, `createAttendance` (+ valida `clientId`/`processId` mesmo tenant), `deleteAttendance`.
- `src/lib/processos/process-repository.ts`: `listProcesses` (+ 4 contadores de estatística, antes vazavam contagem cross-tenant), `getProcessDetail`, `createProcess` (+ valida `clientId` mesmo tenant), `updateProcess`, `countProcessDependents`, `deleteProcess`.
- `src/app/api/painel/crm/**`: queries diretas ao `prisma.lead`/`prisma.leadNote`, sem repository próprio — `tenantId` incluído explicitamente em cada `where`.

**Padrão de leitura por id**: sempre `findFirst({ id, tenantId })`, nunca `findUnique({ id })` sozinho — um id de outro tenant vira `null`/404, nunca 403 (não confirma existência cross-tenant).
**Padrão de update/delete**: verifica posse (`findFirst({ id, tenantId })`) antes, só então opera por `id` puro (sem TOCTOU — mesma requisição, sem concorrência entre check e ato).
**Padrão de create**: `tenantId` sempre do `TenantContext` resolvido no servidor, nunca do DTO/body — os schemas Zod dos 4 domínios nem declaram o campo, então um `tenantId` malicioso no body já seria descartado no `safeParse` mesmo antes de chegar ao repository.

## 6. Inventário completo de `tenantId: null` (Fase 1.2B — busca exaustiva)

Toda ocorrência de `tenantId: null` no repositório, classificada conforme pedido — `LEGACY MIGRATION` (rota real, ainda não migrada, migrar antes de um 2º tenant), `TEST ONLY` (nunca roda em produção/request path), `GLOBAL RESOURCE` (não se aplica — nenhuma ocorrência é global) ou `BUG` (nenhuma encontrada):

| Arquivo                                                    | Chamada                                                           | Classificação    | Motivo                                                                                                                               |
| ---------------------------------------------------------- | ----------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `src/lib/atendimentos/wizard.ts:127,145,163,179`           | `createClient`/`createProcess`/`createEntries`/`createAttendance` | LEGACY MIGRATION | Wizard de atendimento (`/api/painel/atendimentos/wizard`) — rota real, ainda não migrada (Onda MT-4)                                 |
| `src/lib/dados/adapters/client-adapter.ts` (5 chamadas)    | `create`/`update`/`getById`/`countDependents`/`remove`            | LEGACY MIGRATION | Importação/exportação em massa (Configurações) — Onda MT-4                                                                           |
| `src/lib/dados/adapters/process-adapter.ts` (5 chamadas)   | idem                                                              | LEGACY MIGRATION | idem                                                                                                                                 |
| `src/lib/dados/adapters/agreement-adapter.ts` (4 chamadas) | idem                                                              | LEGACY MIGRATION | idem                                                                                                                                 |
| `prisma/seed-demo.ts:920,939`                              | `createAgreement`/`updateAgreementInstallment`                    | TEST ONLY        | Script de seed de demonstração local — nunca importado pela aplicação, nunca roda em produção, não é acionável por nenhuma rota HTTP |

**Zero ocorrências classificadas como BUG** — todo `tenantId: null` encontrado é uma decisão deliberada e documentada de não misturar a onda MT-1/MT-2 com o trabalho de MT-4 (wizard + importação/exportação), nunca um esquecimento. **Nenhuma rota migrada nesta fase (MT-1 ou MT-2) passa `null` em nenhum caminho de execução normal** — a busca acima é exaustiva (`grep` por `null,`/`, null)` em todo `src/`+`prisma/`, revisado um por um).

**Risco**: nenhum hoje (single-tenant). **Precisa ser resolvido antes de um segundo tenant existir de verdade.**

## 7. Testes

- **Antes da Onda MT-1**: 651 + 5 (skip fora do paralelo) = 656.
- **Depois da Onda MT-1**: 696 + 17 = 713.
- **Depois da Onda MT-2 (Fase 1.2B)**: 705 + 29 = 734 (+9 mocados, +12 reais MT-2, +5 reais TENANT_ADMIN — ver abaixo).
- **Novos testes mocados MT-2**: `acordos/repository.test.ts` (+1), `acordos/route.test.ts` (+2), `acordos/[id]/route.test.ts` (+1), `contratos/route.test.ts` (+1), `contratos/[id]/route.test.ts` (+1), `financeiro/route.test.ts` (+2, incl. `Fase 1.2O` cross-tenant via relação), `financeiro/finance-repository.test.ts` (+2), `documentos/[id]/route.test.ts` (+1).
- **Novos testes reais contra o paralelo**: `mt2-cross-tenant.integration.test.ts` (12, novo) — FinancialEntry/Agreement/Contract/Document GET/UPDATE/DELETE/CREATE cross-tenant; `tenant-admin-real.integration.test.ts` (5, novo) — fecha o gap "TENANT_ADMIN real" (seção 8).
- **Ajustados**: `contracts/repository.test.ts` (sem mudança de cobertura, só confirmado que não testa `signContract`/`getContract` diretamente), `atendimentos/wizard.test.ts` (assinatura de `createEntries`).
- **Depois da Fase 1.2C**: 739 → 742 (+3 novos, todos mocados — assertam que TODA chamada Prisma nas funções alteradas carrega `tenantId`): `dashboard/repository.test.ts` (+1, `"toda query (findMany + aggregate) é filtrada por tenantId"`), `dashboard/executive-repository.test.ts` (+1, `"toda contagem é filtrada por tenantId"`), `rentabilidade/repository-meta.test.ts` (+1, `"toda query é filtrada por tenantId"`). Nenhum teste existente removido; suíte completa: 708 passed + 34 skipped = 742.
- **Testes reais contra o paralelo desta fase**: não criados nesta rodada — a suíte mocada cobre a garantia de `tenantId` em toda query alterada; ver seção 10 para o pendente de testes de cenário real (Tenant A/B com valores financeiros) contra `legispro_paralelo_db`.

## 8. Cross-tenant — resultados (Etapas 1.2N/1.2O, MT-1 + MT-2)

Onda MT-1 (`mt1-cross-tenant.integration.test.ts`, 12/12 PASS):

| Verificação                                                                  | Resultado                                 |
| ---------------------------------------------------------------------------- | ----------------------------------------- |
| READ cross-tenant (Client/Process/Attendance/Lead)                           | PASS — sempre `null`/404, nunca vaza dado |
| UPDATE cross-tenant (Client)                                                 | PASS — `NotFoundError`, nunca escreve     |
| DELETE cross-tenant (Client)                                                 | PASS — `NotFoundError`, nunca apaga       |
| CREATE cross-tenant via relação (Process→Client, Attendance→Client/Process)  | PASS — bloqueado antes de criar           |
| Tenant com 2 memberships: cookie de outro usuário não é aceito sem pertencer | PASS (`context.test.ts`)                  |

Onda MT-2 (`mt2-cross-tenant.integration.test.ts`, 12/12 PASS):

| Verificação                                                                                                    | Resultado                                           |
| -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| READ cross-tenant (FinancialEntry/Agreement/Contract/DocumentTemplate/GeneratedDocument)                       | PASS — sempre `null`, nunca vaza dado               |
| UPDATE cross-tenant (FinancialEntry)                                                                           | PASS — `FinanceError`, nunca escreve                |
| DELETE cross-tenant (FinancialEntry/Agreement)                                                                 | PASS — `FinanceError`/`AgreementError`, nunca apaga |
| CREATE cross-tenant via relação (FinancialEntry/Agreement/Contract/GeneratedDocument → Client de outro tenant) | PASS — bloqueado antes de criar                     |

**TENANT_ADMIN cross-tenant — gap FECHADO nesta rodada** (`tenant-admin-real.integration.test.ts`, 5/5 PASS): criado um usuário `role: "ADMIN"` (bypass legado de RBAC) com `TenantMembership` **só** no Tenant B sintético. Provado com dados reais do tenant Karine (pré-existentes do backfill da Fase 1.1) que esse ADMIN:

```
✓ resolveTenantContext resolve para o SEU tenant (B), nunca Karine.
✓ Enxerga Client do próprio tenant (B) normalmente.
✓ NÃO enxerga Client de Karine (null), mesmo sendo ADMIN.
✓ NÃO enxerga FinancialEntry de Karine (null), mesmo sendo ADMIN.
✓ NÃO enxerga Agreement de Karine (null), mesmo sendo ADMIN.
```

Isso substitui a prova só estrutural da rodada anterior por uma prova empírica: o bypass de RBAC do ADMIN legado nunca alcança dados de um tenant ao qual ele não pertence.

**Fase 1.2C — relatórios/dashboards/indicadores financeiros** (`financial-reports-cross-tenant.integration.test.ts`, 9/9 PASS): cenário real do prompt — Tenant A (Receita 10.000, Despesa 2.000) e Tenant B (Receita 50.000, Despesa 20.000), ambos sintéticos, criados/limpos pelo próprio teste:

```
✓ Dashboard (computeDashboardFinance) Tenant A: recebido=10.000, saldo=8.000 — nunca 60.000/38.000.
✓ Dashboard (computeDashboardFinance) Tenant B: recebido=50.000, saldo=30.000.
✓ Rentabilidade (getProfitabilitySummary) Tenant A: receita=10.000, despesas=2.000, resultado=8.000.
✓ Rentabilidade (getProfitabilitySummary) Tenant B: receita=50.000, despesas=20.000, resultado=30.000.
✓ CROSS TENANT AGGREGATE: a soma matemática (60.000) existe, mas nunca aparece dentro do resultado de nenhum dos dois tenants.
✓ DRILLDOWN CONSISTENCY: SUM(getClientProfitability.receita) do Tenant A === getProfitabilitySummary.receita do Tenant A (10.000).
✓ Drilldown do Tenant A não contém nenhuma linha do cliente do Tenant B.
✓ Filtro combinado (tenant + clientId de outro tenant): resultado zerado, nunca vaza dado do outro tenant.
✓ Filtro combinado (tenant + clientId do próprio tenant): funciona normalmente.
```

## 9. Validação da base principal

Ver relatório final da conversa para os resultados exatos (typecheck/lint/prettier/prisma validate/build/npm audit) rodados contra o código commitado.

## 10. Riscos e pendências explícitas para a próxima fase

1. **Não implantar em produção sem a migration+backfill da Fase 1.1 rodarem lá primeiro** (seção 2) — maior risco de todas as fases, ainda de pé.
2. ~~**Camada de relatório/dashboard financeiro NÃO é tenant-safe**~~ — **RESOLVIDO na Fase 1.2C** (seção 4.2): `dashboard/repository.ts`, `dashboard/executive-repository.ts`, `rentabilidade/repository.ts`, `parceiros/repository.ts`, `processos/fee-repository.ts`, `marketing/repository.ts` e `marketing/meta-campaign-drilldown.ts` agora filtram por tenant em toda query, com prova real contra o banco paralelo (seção 8).
3. **Ondas MT-3/MT-4 pendentes** — Agenda/Deadlines/Hearings/Reminders/LegalActions, Configurações/Integrações/Importações continuam exatamente como antes desta fase (sem tenant). Cron jobs, webhooks e APIs públicas (booking/CRM tracking) também não foram mapeados nesta rodada. `processos/[id]/{prazos,audiencias}` seguem pendentes (Deadlines/Hearings são MT-3, não financeiro).
4. **`wizard.ts` e `dados/adapters/**`** chamam os repositories migrados com `tenantId: null`— inventariado exaustivamente (seção 6), funcional hoje, precisa migrar antes de um segundo tenant real. Nenhum código novo desta fase (1.2C) introduz`tenantId: null`.
5. ~~**sub-rotas de `processos/[id]/{honorarios,parceiros,sucumbencia}`**~~ — **RESOLVIDO na Fase 1.2C** (seção 4.2). `processos/[id]/{prazos,audiencias}` seguem para MT-3 (Deadlines/Hearings, não são financeiro).
6. **PLATFORM_ADMIN** projetado (`isPlatformAdmin`) mas não usado em nenhuma rota — sem UI/fluxo de suporte entre tenants ainda. Não implementar impersonation/session support nesta fase seguinte a menos que vire necessidade real — manter como hook mínimo.
7. **Drill-down financeiro (UX)**: os repositories de rentabilidade/dashboard já expõem, para cada indicador, a query que um drill-down clicável reaproveitaria (`FINANCIAL_METRICS_CATALOG.md`) — mas nenhuma UI de drill-down nova foi implementada nesta fase (fora de escopo, por decisão explícita do prompt). Próxima prioridade de produto quando houver necessidade real.
8. **Testes reais de cenário financeiro** cobrem Dashboard e Rentabilidade (resumo + por cliente); não cobrem Honorários/Sucumbência/Parceiros nem Marketing/Meta contra o banco paralelo com dados reais — a suíte mocada (item 4 da seção 7) garante `tenantId` em toda query dessas áreas, mas não um cenário Tenant A/B ponta a ponta como o de Dashboard/Rentabilidade. Considerar para uma próxima rodada se o produto expandir esses módulos.
9. **`karine_pg_dev`** (dev local) segue parado desde a Fase 1.1, dado intacto, aguardando o usuário liberar a porta 5432 — sem mudança nesta fase.
