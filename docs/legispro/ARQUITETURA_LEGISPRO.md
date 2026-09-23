# ARQUITETURA LEGISPRO

> Fase 1G/1O/1P/1Q. Arquitetura de fundação — não uma reescrita. A base continua Next.js App Router + Route Handlers + Prisma, confirmada como escolha correta pela própria auditoria comparativa (`docs/AUDITORIA_COMPARATIVA_SAAS_JURIDICO.md`, seção 41: "não existe reuso literal de código de backend possível" com o NestJS do projeto de referência, e a causa raiz dos problemas de B nunca foi a arquitetura).

## 1. Camadas (inalteradas)

```
React Server/Client Component
   ↓ fetch / render server-side
Next.js Route Handler (route.ts)
   ↓ requireAuth | requireStaff/requireAdmin [legado] | requirePermission [RBAC ação+escopo]
   ↓ Zod
   ↓ Repository/serviço em src/lib
   ↓ Prisma Client
PostgreSQL
   ↘ Google Calendar / Meta / SMTP / ViaCEP / DJEN / (futuro) Mercado Pago / Google Drive / IA
```

No SaaS, uma camada é inserida entre "Route Handler" e "Repository": a resolução de `tenantId` (ver `MODELO_DE_DADOS_SAAS.md`, seção 3) — feita uma vez em `requireAuth()`, nunca em cada repository individualmente.

> **Status Fase 1.2**: a resolução de `tenantId` foi implementada — não dentro de `requireAuth()` em si, mas num módulo novo que o evolui por cima (`src/lib/tenant/context.ts`, `requireTenant()`/`requireTenantPermission()` — ver `AUTH_TENANT_CONTEXT.md`/`TENANT_CONTEXT.md`). Aplicada em 11 rotas (Clients/Attendances/Processes/CRM — Onda MT-1); as ~107 rotas restantes do painel continuam sem filtrar por tenant, migração planejada em ondas (MT-2/MT-3/MT-4, ver `FASE_1_2_EXECUCAO.md`). `tenantId` continua nullable no schema — nenhuma rota ainda escreve/lê com a coluna obrigatória.

## 2. Estrutura de pastas — progressiva, não um "big bang"

Não mover os ~230 arquivos de `src/lib`/`src/app/api/painel` para `src/modules/` de uma vez. Critério de quando um domínio "vira módulo":

1. O domínio recebe uma feature nova de fase futura (ex.: `billing` nasce direto em `src/modules/billing/`, nunca existiu em outro lugar).
2. Um domínio existente é tocado por uma migration de tenant (ex.: ao dar `tenantId` a `Client`, aproveita-se para mover `src/lib/clientes/**` para `src/modules/clients/`).

Estrutura-alvo (chegada gradual, nunca um PR único):

```
src/modules/
  auth/          # já existe como src/lib/auth.ts + permissions/** — migra por último (é o mais tocado)
  tenant/        # NOVO — Tenant, TenantUnit, resolução de tenantId
  billing/       # NOVO — Plan, TenantEntitlement, Mercado Pago
  clients/       # de src/lib/clientes/**
  processes/     # de src/lib/processos/**
  crm/           # de src/lib/crm/**
  agenda/        # de src/lib/agenda/**
  financial/     # de src/lib/financeiro/**
  agreements/    # de src/lib/acordos/**
  documents/     # de src/lib/documentos/**
  ai/            # NOVO — Fase 12
  signature/     # NOVO — Fase 11
  storage/       # NOVO — StorageProvider (Fase 5)
  automation/    # NOVO — Fase 8
  audit/         # já existe (src/lib/audit.ts) — mover quando tocado
```

Cada módulo, quando migrado, expõe só `index.ts` (repository + validation + types) — o `route.ts` importa do módulo, nunca de um arquivo interno dele. Isso é o único "contrato" novo; não introduz DI, controllers ou decorators.

## 3. Módulos por tipo comercial (mapa conceitual, Fase 1N)

| CORE                                                                                 | PLAN                                                              | ADD-ON                                                                         | CONSUMPTION                                                                             |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Auth, Tenant, Users, RBAC, Clients, Processes, Agenda, Financial, Documents (básico) | Portal do cliente, Automation, Relatórios avançados, CRM avançado | Site jurídico, Diligências, Assinatura eletrônica, Filial extra, Storage extra | IA (créditos), Captura de processo por OAB, Transações de assinatura, Storage excedente |

Todo módulo novo passa pelo checklist da seção 7 antes de existir código.

## 4. LegalEventBus — fundação, não infraestrutura distribuída

**Decisão explícita (Fase 1O): começar in-process, nunca Kafka/RabbitMQ agora.** Não existe volume que justifique broker distribuído; a auditoria comparativa também observa que nenhum dos dois sistemas hoje descarrega trabalho pesado de forma assíncrona (`bull`/`ioredis` instalados e não usados no projeto de referência — não repetir esse "instalado e nunca ligado").

Desenho mínimo:

```ts
// src/lib/events/bus.ts (proposta — não implementado nesta fase)
type LegalEvent =
  | { type: "LeadCreated"; tenantId: number; leadId: number }
  | { type: "ClientCreated"; tenantId: number; clientId: number }
  | { type: "AppointmentCompleted"; tenantId: number; bookingId: number }
  | { type: "ProcessCreated"; tenantId: number; processId: number }
  | { type: "ProcessMovementReceived"; tenantId: number; processId: number }
  | { type: "ContractCreated"; tenantId: number; contractId: number }
  | { type: "ContractSigned"; tenantId: number; contractId: number }
  | { type: "PaymentReceived"; tenantId: number; entryId: number }
  | { type: "AgreementCreated"; tenantId: number; agreementId: number }
  | { type: "DocumentGenerated"; tenantId: number; documentId: number }
  | { type: "HearingScheduled"; tenantId: number; hearingId: number };

type Handler = (event: LegalEvent) => Promise<void>;
const handlers = new Map<LegalEvent["type"], Handler[]>();

export function on(type: LegalEvent["type"], handler: Handler) {
  /* registra */
}
export async function emit(event: LegalEvent): Promise<void> {
  // roda handlers em paralelo (Promise.allSettled) — 1 handler falhar nunca
  // derruba o fluxo principal que emitiu o evento nem os outros handlers.
}
```

Consumidores iniciais (todos in-process, sem fila): Timeline (grava um registro), Notification (badge/e-mail), Audit (redundante com `AuditLog` explícito onde já existe — o evento é o gatilho, não substitui `recordAudit`), Automation (Fase 8), IA (Fase 12, só quando existir). Evoluir para fila só se: (a) um handler precisar rodar minutos depois (ex.: e-mail em lote), ou (b) a carga de emissões justificar desacoplar do request-response — nenhuma das duas condições existe hoje.

## 5. Indicadores explicáveis (drill-down obrigatório, Fase 1P)

Padrão conceitual — 3 peças:

```ts
interface MetricDefinition {
  key: string; // "revenue.month"
  label: string; // "Receita do mês"
  module: string; // "financial"
  formula: string; // descrição textual de como é calculado, para auditoria
}

interface Metric {
  key: string;
  value: number;
  period: { from: string; to: string };
}

interface MetricDrilldown {
  key: string;
  rows: Array<Record<string, unknown>>; // os registros que somam o valor
  total: number; // deve bater exatamente com Metric.value
}
```

Regra de aceite: todo indicador exibido em qualquer tela (Financeiro, CRM, Marketing, Processos, Agenda, IA, Billing, Storage) implementa `GET .../drilldown?metric=<key>&from=&to=` antes de ser considerado pronto — não depois, como melhoria futura. Isso já é parcialmente verdade hoje (Rentabilidade tem drill-down, conforme `docs/AUDITORIA_TECNICA_SISTEMA.md`) — a regra formaliza o padrão para todo indicador novo.

## 6. Multi-tenant + RBAC + Entitlement — como as 3 camadas se combinam

```
requireAuth()          → quem é o usuário + qual tenant
  ↓
tenant.hasEntitlement("clientPortal")   → o ESCRITÓRIO contratou isso?
  ↓ (se não, 403 "recurso não contratado" — mensagem DIFERENTE de RBAC)
requirePermission("clients", "VIEW")    → o USUÁRIO pode fazer isso?
  ↓ (se não, 403 "sem permissão")
scope (SELF/ASSIGNED/DEPARTMENT/ALL)    → sobre QUAIS registros?
```

As 3 checagens são independentes e NUNCA substituem uma à outra — um ADMIN do tenant pode ter `clients:VIEW`+`ALL` mas se o plano não incluir Portal do Cliente, `subscription.hasFeature("clientPortal")` bloqueia antes de a permissão sequer ser avaliada. Ver `RBAC_E_ENTITLEMENTS.md` para o detalhamento.

## 7. Checklist de governança para toda feature nova (Fase 1Q + já presente em `PLANO_MESTRE_LEGISPRO.md`)

Antes de codificar qualquer feature, responder:

1. Core, Plan, Add-on ou Consumption?
2. Qual tenant possui o dado?
3. Qual entitlement habilita?
4. Qual permissão RBAC controla?
5. Existe scope (SELF/ASSIGNED/DEPARTMENT/ALL)?
6. Gera Audit Log?
7. Gera evento de `LegalEventBus`/Timeline?
8. IA participa? Como (automática ou sob confirmação)?
9. Gera custo (créditos, storage, transação)?
10. Existe limite/franquia?
11. Aparece em algum indicador? Drill-down implementado?
12. Impacto LGPD (dado sensível novo, base legal, retenção)?
13. Existe biblioteca open source aplicável? (`OPEN_SOURCE_CATALOG.md`)
14. Licença permite uso comercial?
15. Testes que impedem regressão?
16. Plano de rollback?

## 8. O que esta fase explicitamente NÃO constrói

Captura automática de processos, IA, assinatura eletrônica, portal do cliente, site builder, diligências, calculadora de honorários por OAB, automação de CRM completa — todos ficam para as fases correspondentes do `PLANO_MESTRE_LEGISPRO.md` (Fases 6-19). Esta fase entrega só a fundação sobre a qual eles serão construídos.
