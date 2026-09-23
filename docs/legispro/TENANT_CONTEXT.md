# TENANT CONTEXT — componente e padrão de uso

> Fase 1.2C/1.2G/1.2H/1.2I. `src/lib/tenant/context.ts` — o componente centralizado que resolve tenant, e o padrão adotado nos repositories/rotas para nunca deixar uma query sem filtro de tenant.

## 1. `TenantContext` — forma exata

```ts
interface TenantContext {
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
  membershipId: string;
  membershipRole: string; // "owner" | "member"
}
```

Funções exportadas (`src/lib/tenant/context.ts`):

| Função                                                          | Uso                                                                                                                                                  |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `resolveTenantContext(userId)`                                  | Núcleo — resolve o tenant ativo a partir de `TenantMembership`. Usada pelas duas de baixo, e pelo login/switch-tenant.                               |
| `requireTenant()`                                               | `requireAuth()` + tenant — para rotas sem checagem de recurso específica.                                                                            |
| `requireTenantPermission(resource, action)`                     | `requirePermission()` + tenant + `ScopeContext` já pronto — ponto de entrada único para rotas de recurso. **Usar esta na maioria dos casos.**        |
| `setActiveTenantCookie(tenantId)` / `clearActiveTenantCookie()` | Grava/limpa o cookie de tenant ativo — só chamado depois de validar a membership.                                                                    |
| `isPlatformAdmin(userId)`                                       | Allowlist mínima por variável de ambiente (`PLATFORM_ADMIN_USER_IDS`) — projetada, não usada em nenhuma rota ainda (ver `MULTITENANCY_SECURITY.md`). |

## 2. Padrão de rota — antes e depois

**Antes** (padrão RBAC da rodada anterior, repetido rota a rota):

```ts
const { user, scope } = await requirePermission("clients", "VIEW");
const ctx: ScopeContext = {
  userId: user.id,
  departmentPeerIds:
    scope === "DEPARTMENT" ? await getDepartmentPeerIds(user.id) : [],
};
```

**Depois** (Fase 1.2 — uma chamada, tenant incluído):

```ts
const { user, tenant, scope, scopeCtx } = await requireTenantPermission(
  "clients",
  "VIEW",
);
```

Cada repository migrado recebe `tenantId` como parâmetro EXPLÍCITO (nunca injeção automática — decisão já registrada em `MODELO_DE_DADOS_SAAS.md` seção 3, mantida aqui):

```ts
// Listagem — tenantId sempre no `where`, junto do escopo:
await listClients(
  { q, type },
  tenant.tenantId,
  clientScopeWhere(scope, scopeCtx),
);

// Registro único — busca já filtrada por tenant, nunca por id sozinho:
const client = await getClient(id, tenant.tenantId); // null se for de outro tenant
if (!client) return 404;
if (!isOwnerInScope(scope, client.responsibleLawyerId, scopeCtx)) return 403;
```

## 3. Matriz — models revalidados (Fase 1.2G, atualizada 1.2B)

Reconfirma a classificação de `MODELO_DE_DADOS_ATUAL.md` (Fase 1) para os 8 domínios das Ondas MT-1+MT-2, agora com a estratégia de filtro REAL aplicada. **Correção desta rodada**: `Agreement`, `Contract` e `FinancialEntry` são TENANT DIRETO (têm `tenantId` próprio desde a Fase 1.1) — versão anterior deste documento os listava incorretamente como HERDA; só `GeneratedDocument` é HERDA de verdade (não tem coluna própria).

| Model                                       | Tipo          | tenantId direto? | Relação pai                                       | Estratégia de filtro                                                                                 |
| ------------------------------------------- | ------------- | ---------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `Client`                                    | TENANT DIRETO | Sim              | —                                                 | `where: { tenantId, ...scopeWhere }`; get/update/delete por `findFirst({ id, tenantId })`            |
| `Attendance`                                | TENANT DIRETO | Sim              | —                                                 | Idem Client. CREATE valida `clientId`/`processId` do mesmo tenant                                    |
| `Process`                                   | TENANT DIRETO | Sim              | —                                                 | Idem Client. CREATE valida `clientId` do mesmo tenant                                                |
| `Lead`                                      | TENANT DIRETO | Sim              | —                                                 | `where: { tenantId, ...scopeWhere }` direto na rota                                                  |
| `FinancialEntry`                            | TENANT DIRETO | Sim              | —                                                 | Idem Client. Aggregates (`computeSummary`, `installmentGroupSummaries`) também filtrados             |
| `Agreement`                                 | TENANT DIRETO | Sim              | —                                                 | Idem Client. CREATE valida `clientId` do mesmo tenant; totais (`buildTotalsWhere`) filtrados         |
| `Contract`                                  | TENANT DIRETO | Sim              | —                                                 | Idem Client. `signContract` valida `clientId` do mesmo tenant                                        |
| `DocumentTemplate`                          | TENANT DIRETO | Sim              | —                                                 | Idem Client                                                                                          |
| `AgreementInstallment`                      | HERDA         | Não              | `Agreement.tenantId`                              | `findFirst({ id, agreementId, agreement: { tenantId } })`                                            |
| `LeadNote`                                  | HERDA         | Não              | `Lead.tenantId`                                   | Isolado via `Lead` já buscado com `tenantId` antes de criar a nota                                   |
| `GeneratedDocument`                         | HERDA         | Não              | `Client.tenantId` (obrigatório em todo documento) | `where: { client: { tenantId } }` — `clientId` nunca é nulo, então sempre há um `Client` para herdar |
| `Deadline`, `Hearing` (ligados a `Process`) | HERDA         | Não              | `Process.tenantId`                                | **Fora do escopo (MT-3)** — rotas ainda não migradas                                                 |

## 4. Cross-tenant via relação (Fase 1.2O/1.2P) — o que foi implementado

FK garante que o registro referenciado EXISTE — nunca que pertence ao MESMO tenant. Nos 2 pontos de criação da Onda MT-1 que referenciam outro tenant-direto:

```ts
// createProcess: clientId precisa ser um Client do MESMO tenantId
const client = await db.client.findFirst({
  where: { id: input.clientId, tenantId },
});
if (!client) throw new NotFoundError("Cliente não encontrado"); // nunca "cliente de outro tenant"

// createAttendance: clientId E processId (quando informado) precisam ser do MESMO tenantId
```

Mensagem de erro sempre genérica ("não encontrado"), nunca "pertence a outro tenant" — mesmo princípio de não confirmar existência cross-tenant (Fase 1.2Q).

## 5. Ondas — status (atualizado Fase 1.2B)

| Onda | Domínios                                                                                                 | Status                                                                                        |
| ---- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| MT-1 | Clients, Processes (CRUD principal), Attendances, CRM/Leads                                              | ✅ Implementado + testado                                                                     |
| MT-2 | Financial, Agreements, Contracts, Documents (+ modelos)                                                  | ✅ Implementado + testado                                                                     |
| MT-3 | Agenda, Appointments, Deadlines, Hearings, Reminders, LegalActions                                       | Pendente                                                                                      |
| MT-4 | Configurações, Integrações, Importações/Exportações (`src/lib/dados/adapters/**`), wizard de atendimento | Pendente — inclui o inventário completo de `tenantId: null` em `FASE_1_2_EXECUCAO.md` seção 6 |

**Descoberto na Onda MT-2, ainda não coberto por nenhuma onda formal** — camada de relatório/dashboard financeiro (`dashboard/repository.ts`, `dashboard/executive-repository.ts`, `rentabilidade/repository.ts`, `parceiros/repository.ts`, `processos/fee-repository.ts`): lê `FinancialEntry`/`Agreement` sem filtro de tenant. Recomendação registrada em `FASE_1_2_EXECUCAO.md` seção 10: primeira prioridade da próxima rodada, antes de MT-3.

`getProcessOwner`, `protocolProcess`-internals e as sub-rotas de `processos/[id]/{prazos,audiencias,honorarios,parceiros,sucumbencia}` continuam sem tenant — honorários/parceiros são financeiro (extensão de MT-2), prazos/audiências são MT-3.
