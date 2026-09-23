# MODELO DE DADOS SaaS (proposta) — schema atual x schema futuro

> Fase 1C/1H/1I. **Proposta de desenho, nenhuma migration executada.** Antes de aplicar qualquer parte disto: parar, apresentar diff exato do `schema.prisma`, SQL gerado, plano de backfill e rollback — conforme regra desta fase.

## ATUALIZAÇÃO — Fase 1.1 (implementado, divergências registradas)

A fundação `Tenant`/`TenantUnit`/`tenantId` desta proposta foi implementada e testada em `prisma/schema.prisma` + migration `20260908072547_legispro_tenant_foundation`, aplicada **só no banco paralelo** (nunca em produção). Três divergências em relação à proposta original abaixo, registradas conforme regra da fase ("não tomar decisão incompatível sem registrar"):

1. **`Tenant.id` é `String @default(cuid())`, não `Int @default(autoincrement())`.** Descoberto durante a implementação: o projeto irmão `personal-portfolio` (o verdadeiro código da "LeadForge Digital", nome enganoso no `package.json`) já é um SaaS multi-tenant em produção e usa `cuid()` para `Tenant.id` — reaproveitar um padrão já testado em produção supera a proposta original não testada.
2. **`User` NÃO recebe `tenantId` direto.** A proposta original (`Tenant.users User[]`) foi abandonada em favor de `TenantMembership` — tabela de junção N:N entre `User` e `Tenant` (`@@unique([tenantId, userId])`), exatamente o padrão do LeadForge real. Motivo: um `User` pode legitimamente pertencer a mais de um tenant (ex.: um contador que atende dois escritórios clientes do LegisPro no futuro) — `tenantId` direto em `User` impediria isso desde o início. `TenantUnit` também não ganhou a relação N:N `User[] @relation("UserUnits")` proposta aqui — fica para quando houver necessidade real de usuário-multi-unidade, evita especular estrutura sem caso de uso comprovado.
3. **`Plan`, `PlanFeature`, `TenantEntitlement` NÃO foram criados nesta migration.** Preferência explícita do usuário nesta fase: "não misturar billing completo com Tenant migration" — a primeira migration é o menor passo seguro possível. Este documento mantém a proposta (seções abaixo) como referência de desenho futuro; nada dela existe no schema ainda.

**O que foi implementado exatamente como proposto:** `tenantId String?` (nullable) nas 25 tabelas `TENANT DIRETO`; `responsibleLawyerId Int?` em `Client` e `Attendance` (nenhum registro antigo teve responsável "inventado" — ficou `null`); conversão de `@unique` global para `@@unique([tenantId, campo])` em `Role.name`, `Department.name`/`code`, `Client.externalCode`, `Process.externalCode`, `Tag.name`, `Setting.key`, `SystemOption(kind,value)`, `LegalActionStage.key`, `Agreement.agreementNumber`/`externalCode`. `MarketingAdAccount.@@unique([platform, externalAccountId])` foi deixado global de propósito — é identidade da conta externa da Meta, não uma colisão interna a relaxar.

Detalhes completos da execução: `FASE_1_1_EXECUCAO.md`. Regras de isolamento e a distinção ADMIN legado vs. TENANT_ADMIN vs. PLATFORM_ADMIN: `MULTITENANCY_SECURITY.md`.

## 1. Novos models propostos

```prisma
/// Um escritório/departamento jurídico contratante — a raiz de tudo no SaaS.
model Tenant {
  id        Int      @id @default(autoincrement())
  slug      String   @unique          // usado em subdomínio/URL, ex.: karine.legispro.com.br
  name      String                    // razão social ou nome comercial
  status    String   @default("ACTIVE") // ACTIVE | SUSPENDED | CANCELED | TRIAL
  planId    Int?
  plan      Plan?    @relation(fields: [planId], references: [id], onDelete: SetNull)

  // Branding — hoje é o `LAWYER_CONFIG` hardcoded (src/config/lawyer.ts)
  branding  Json?    // { logoUrl, primaryColor, secondaryColor, fonts? }
  contact   Json?    // { phone, whatsapp, email, address, oab, oabState, cnpj }

  units       TenantUnit[]
  users       User[]
  entitlements TenantEntitlement[]

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([status])
}

/// Filial/unidade/CNPJ adicional de um Tenant. Karine nasce com exatamente 1.
model TenantUnit {
  id       Int    @id @default(autoincrement())
  tenantId Int
  tenant   Tenant @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  name     String
  cnpj     String?
  address  String?
  isPrimary Boolean @default(false)

  users User[] @relation("UserUnits") // N:N — usuário pode acessar 1+ unidades

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([tenantId])
}

/// Definição de um plano comercial (Básico/Intermediário/Superior).
model Plan {
  id          Int      @id @default(autoincrement())
  key         String   @unique // basico | intermediario | superior
  name        String
  priceMonthly Decimal @db.Decimal(10, 2)
  includedUsers Int
  includedUnits Int
  includedStorageGb Int
  features    PlanFeature[]
  tenants     Tenant[]
}

/// Feature liberada por um plano (Core/Plan) — independe de add-on/consumo.
model PlanFeature {
  id      Int    @id @default(autoincrement())
  planId  Int
  plan    Plan   @relation(fields: [planId], references: [id], onDelete: Cascade)
  featureKey String // ex.: "clientPortal", "automations", "advancedReports"

  @@unique([planId, featureKey])
}

/// Entitlement EFETIVO de um tenant — resultado de (plano + add-ons ativos +
/// consumo contratado). É a tabela que o código consulta em runtime; plano e
/// add-on são a ORIGEM do dado, não a fonte de verdade da checagem.
model TenantEntitlement {
  id        Int      @id @default(autoincrement())
  tenantId  Int
  tenant    Tenant   @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  featureKey String
  kind      String   // CORE | PLAN | ADD_ON | CONSUMPTION
  active    Boolean  @default(true)
  limit     Int?     // ex.: nº de OABs monitoradas, GB de storage — null = ilimitado
  usage     Int?     @default(0) // consumo atual, quando aplicável
  expiresAt DateTime? // add-on/trial com prazo

  @@unique([tenantId, featureKey])
  @@index([tenantId, active])
}
```

## 2. Alterações em models existentes (a decisão mais sensível desta fase)

**Estratégia — nunca `tenantId NOT NULL` direto em produção:**

```
1. Migration A: adicionar `tenantId INTEGER NULL` (+ índice) em cada tabela da lista abaixo — não quebra nada, coluna vazia é ignorada pelo código atual.
2. Seed: criar o Tenant "Karine Paulino Advocacia" (id fixo conhecido) + 1 TenantUnit.
3. Backfill: UPDATE "<Tabela>" SET "tenantId" = <id do tenant Karine> WHERE "tenantId" IS NULL — idempotente (rodar 2x não muda nada).
4. Validar: contagem de linhas com tenantId NULL deve ser 0 em todas as tabelas listadas.
5. Migration B (só depois da validação, autorizada separadamente): tornar `tenantId` NOT NULL + FK.
```

**Tabelas que recebem `tenantId` direto** (todas as marcadas `TENANT DIRETO` em `MODELO_DE_DADOS_ATUAL.md`): `User`, `Role`, `Department`, `Booking`, `Lead`, `Client`, `Process`, `Contract`, `AdverseParty`, `LegalAction`, `LegalActionStage`, `FinancialEntry`, `Agreement`, `Lawyer`, `AgendaEvent`, `EntityReminder`, `Attendance`, `DocumentTemplate`, `SystemOption`, `Setting`, `Tag`, `AuditLog`, `DataImportBatch`, `DataExportBatch`, `MarketingInvestment`, `MarketingAdAccount`.

**Tabelas marcadas `HERDA`**: **não** recebem `tenantId` — continuam isoladas por JOIN até a tabela pai (ex.: `Deadline` isola via `Process.tenantId`). Adicionar `tenantId` redundante nelas duplicaria a fonte de verdade e criaria risco de os dois valores divergirem — exatamente o "padrão cego" que a auditoria comparativa (`docs/AUDITORIA_COMPARATIVA_SAAS_JURIDICO.md`, seção 6) identificou como risco no Projeto A (extensão do Prisma injeta `tenantId` em TODOS os models sem checar se o campo existe). **Decisão explícita: não repetir esse padrão.**

**Casos que precisam de decisão de produto antes da migration, não só técnica:**

| Model                                                                            | Problema                                                                           | Opções                                                                                                                                                                      |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Client`                                                                         | Sem campo de responsável (bloqueia RBAC de escopo, ver `docs/FASE_2_CORRECOES.md`) | Resolver `responsibleLawyerId` **na mesma migration** que adiciona `tenantId` — duas dívidas, uma migration                                                                 |
| `Attendance`                                                                     | Idem                                                                               | Idem                                                                                                                                                                        |
| `TenantUnit` (usuário em 1+ unidades)                                            | `User` pertence a 1 tenant, mas pode precisar acessar N unidades                   | Tabela de junção `User↔TenantUnit` (N:N) desde o início, evita retrabalho depois                                                                                           |
| `AdverseParty`, `Lawyer`, `DocumentTemplate`, `SystemOption`, `LegalActionStage` | Hoje são catálogos GLOBAIS (todo mundo vê o mesmo)                                 | Ganham `tenantId`; o seed de cada tenant novo copia os valores "de fábrica" (áreas, formas de pagamento, etapas de Kanban) — não referenciam uma linha global compartilhada |

## 3. Isolamento — regra de enforcement (não "injeção cega")

A auditoria comparativa encontrou em erp-juridico um padrão de risco: extensão do Prisma Client injeta `tenantId` via `AsyncLocalStorage` em `$allModels`/`$allOperations`, sem verificar se o model de fato tem esse campo — quebra em runtime para ~10 models. **Não replicar.**

Abordagem proposta para Karine/LegisPro:

1. **Nunca automático/implícito.** Todo repository que lê/escreve um model `TENANT DIRETO` recebe `tenantId` explicitamente como parâmetro — o mesmo padrão já estabelecido nesta base para `db: PrismaClient | Prisma.TransactionClient` (ver `createEntries`/`createAttendance`, Onda 2 da Fase 2). `tenantId` se torna mais um parâmetro obrigatório do mesmo tipo, resolvido uma vez em `requireAuth()`/`requirePermission()` (o usuário autenticado já sabe seu `tenantId`) e passado explicitamente para baixo.
2. **Um único helper central por tabela `HERDA`**, não uma extensão global mágica: `scope-filters.ts` já tem o padrão certo (`processScopeWhere`, `deadlineScopeWhere` etc.) — o equivalente para tenant seria `withTenantWhere(tenantId, existingWhere)` chamado explicitamente em cada query, não injetado por trás.
3. **Teste anti-IDOR obrigatório por model `TENANT DIRETO`** antes de considerar a migração daquele model concluída (ver seção 4).

## 4. Testes obrigatórios de isolamento (por model `TENANT DIRETO`, mínimo)

```
Tenant A cria registro → Tenant A lista → aparece.
Tenant A cria registro → Tenant B lista → NÃO aparece.
Tenant A cria registro (id conhecido) → Tenant B busca por id direto → 404 (nunca 403,
  para não confirmar a um tenant que o id de outro tenant existe).
Tenant A tenta atualizar registro de Tenant B por id → 404.
Tenant A tenta excluir registro de Tenant B por id → 404.
ADMIN de Tenant A NUNCA vira ADMIN global — precisa continuar isolado ao próprio tenant
  (diferente do papel legado `role="ADMIN"` de hoje, que é global porque só existe 1 tenant).
```

**Atenção ao papel `ADMIN` legado:** hoje `role === "ADMIN"` dá acesso irrestrito em `requireStaff`/`requirePermission` (bypass documentado e intencional em single-tenant). No SaaS isso não pode continuar global — um `ADMIN` é admin do SEU tenant, nunca de outro. Essa é a mudança de maior risco de regressão de segurança em toda a Fase 3, porque o código atual usa esse bypass em ~30 pontos (`requireAdmin()` chamado direto). Tratar como item próprio, com testes dedicados, antes de qualquer tenant além de Karine existir.

## 5. O que NÃO fazer nesta fase

- Não tornar nenhum `tenantId` `NOT NULL` em produção sem o ciclo completo (nullable → backfill → validar → obrigatório).
- Não adicionar `tenantId` às tabelas `HERDA` "por garantia" — isso duplica fonte de verdade.
- Não implementar a extensão automática de Prisma Client tipo AsyncLocalStorage (padrão de risco já identificado no Projeto A).
- Não resolver `Client`/`Attendance` (responsável ausente) numa migration separada de `tenantId` — combinar as duas.
