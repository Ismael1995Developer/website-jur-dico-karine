# FASE 1.1 — EXECUÇÃO (banco paralelo + fundação multi-tenant)

> Log de execução real desta fase — o que foi feito, na ordem em que foi feito, com os números exatos. Complementa (não substitui) `MODELO_DE_DADOS_SAAS.md`, `MIGRACAO_KARINE.md` e `MULTITENANCY_SECURITY.md`, que documentam desenho/regras; este documento documenta a EXECUÇÃO.

## 1. Estado do repositório

- **Branch**: `main`.
- **HEAD antes desta fase**: `6303783` (RBAC ação+escopo, já commitado/pushado em rodada anterior).
- **Nenhum commit foi criado durante a implementação** — só ao final, depois de toda a validação (seção 8).

## 2. Banco paralelo — infraestrutura

- `docker-compose.legispro-paralelo.yml` (novo, versionado): Postgres 16-alpine isolado, projeto Compose `legispro-paralelo` (nome explícito — ver incidente na seção 3), container `legispro_paralelo_db`, porta `5434` (nunca 5432, para nunca colidir com o dev normal), volume próprio `legispro_paralelo_data`.
- Connection string local (não versionada, uso manual via variável de ambiente pontual): `postgresql://legispro:legispro_paralelo_pw@localhost:5434/legispro_paralelo?schema=public`.
- **Nunca usada pela aplicação normal** — só por `prisma migrate deploy`/scripts desta pasta, sempre com `DATABASE_URL` sobrescrita pontualmente no comando, nunca no `.env`.

### 2.1 Incidente durante a criação (registrado por transparência)

O primeiro `docker compose up` do arquivo acima, antes de ele ter `name:` explícito, colidiu com `docker-compose.dev.yml` (mesmo diretório → mesmo nome de projeto inferido → mesmo serviço `postgres`) e recriou/removeu o container `karine_pg_dev` (banco de dev normal, não produção). **Dado confirmado intacto**: o volume nomeado `website-juridico-karine_karine_pg_dev_data` nunca foi apagado (Compose "recreate" preserva volumes nomeados; só `down -v` os apagaria). Correção: `name: legispro-paralelo` explícito adicionado ao compose file. Estado após a correção: `legispro_paralelo_db` rodando isolado; `karine_pg_dev` em estado "Created" (não iniciado), bloqueado por um conflito de porta 5432 pré-existente com outro projeto do usuário (`leadforge_db_dev`, ativo e não relacionado a esta sessão) — não é responsabilidade desta sessão decidir qual dos dois projetos do usuário fica na porta 5432, então nenhuma ação adicional foi tomada além de deixar o container pronto para o usuário iniciar quando quiser.

## 3. Schema — o que foi alterado

Ver `MODELO_DE_DADOS_SAAS.md` ("ATUALIZAÇÃO — Fase 1.1") para o desenho completo e as divergências registradas frente à proposta original. Resumo do que entrou em `prisma/schema.prisma`:

- **3 models novos**: `Tenant` (id `String @default(cuid())`), `TenantUnit`, `TenantMembership` (join N:N `User`↔`Tenant`, `@@unique([tenantId, userId])`).
- **`tenantId String?`** (nullable) + índice, em 25 models `TENANT DIRETO`: `role`, `department`, `booking`, `lead`, `client`, `process`, `contract`, `adverseParty`, `legalAction`, `legalActionStage`, `financialEntry`, `agreement`, `lawyer`, `agendaEvent`, `entityReminder`, `attendance`, `documentTemplate`, `systemOption`, `setting`, `tag`, `auditLog`, `dataImportBatch`, `dataExportBatch`, `marketingInvestment`, `marketingAdAccount`.
- **`responsibleLawyerId Int?`** (nullable) + índice, em `Client` e `Attendance`, com relação nomeada (`ClientResponsibleLawyer`/`AttendanceResponsibleLawyer`) para `User`, `onDelete: SetNull`. Nenhum registro existente recebeu um responsável "inventado" — todos ficam `null` até serem atribuídos manualmente.
- **9 constraints `@unique` globais convertidas para `@@unique([tenantId, campo])`**: `Role.name`; `Department.name` e `Department.code` (dois compostos); `Client.externalCode`; `Process.externalCode`; `Tag.name`; `Setting.key`; `SystemOption(kind,value)`; `LegalActionStage.key`; `Agreement.agreementNumber` e `Agreement.externalCode` (dois compostos). `MarketingAdAccount.@@unique([platform, externalAccountId])` deixado global de propósito (identidade externa da conta Meta).
- Todas as novas FKs para `Tenant` usam `onDelete: Restrict` (nunca cascade acidental apagando o grafo de dados de um tenant inteiro) — exceção: `TenantUnit`/`TenantMembership` → `Tenant`/`User`, que usam `Cascade` de propósito (são as próprias tabelas de vínculo).
- `npx prisma format` + `npx prisma validate` — ambos OK após as edições.

## 4. Migration

- **Nome**: `20260908072547_legispro_tenant_foundation`.
- **Gerada via**: `prisma migrate diff --from-url <paralelo> --to-schema-datamodel prisma/schema.prisma --script` (não `migrate dev`, que exige modo interativo indisponível nesta sessão).
- **Aplicada via**: `prisma migrate deploy`, `DATABASE_URL` sobrescrita só para o comando, apontando exclusivamente para o paralelo.
- **Aplicada em produção**: **NÃO.**
- **Estatísticas do SQL** (370 linhas): 3 `CREATE TABLE`, 27 `ADD COLUMN` (todas nullable), 12 `DROP INDEX` (só os índices únicos globais substituídos pelos compostos — a coluna/dado nunca é removido, só o índice antigo), 30 `ADD CONSTRAINT` (FKs + uniques novos). **Zero** `DROP TABLE`, `DROP COLUMN`, `DELETE FROM`, `TRUNCATE` (confirmado via grep antes de aplicar).

## 5. Backfill

- **Script**: `scripts/legispro-migration/backfill-karine-tenant.ts`. Trava de segurança própria: recusa rodar se `DATABASE_URL` não contiver `legispro`/`paralelo`.
- **Dados de origem**: sintéticos (`scripts/legispro-migration/seed-test-data.ts`), nunca dados reais da Karine — esta sessão não tem acesso ao banco de produção.
- **1ª execução** — criou `Tenant("karine")`, 1 `TenantUnit` (primária), 1 `TenantMembership` (role `owner`, para o único `User` ADMIN existente no paralelo), e atualizou `tenantId` em: `client`=2, `process`=1, `legalAction`=1, `legalActionStage`=11 (10 pré-existentes de seed de baseline + 1 criado no seed sintético), `financialEntry`=3, `attendance`=1 — total 19 linhas, todos os outros 19 models da lista de 25 em 0 (nenhum dado daquele tipo existia no paralelo).
- **2ª execução (prova de idempotência, Etapa 12)**: todos os 25 models retornaram **0** linhas atualizadas; `Tenant`/`TenantUnit`/`TenantMembership` reconhecidos como já existentes (upsert sem duplicar). **PASS.**

## 6. Validação de integridade (contagens/somas, Etapa 13)

| Tabela                                         | Antes do backfill | Depois do backfill | Resultado                                                                |
| ---------------------------------------------- | ----------------- | ------------------ | ------------------------------------------------------------------------ |
| `Client`                                       | 2                 | 2                  | Sem alteração de linhas — só `tenantId` preenchido                       |
| `Process`                                      | 1                 | 1                  | idem                                                                     |
| `FinancialEntry`                               | 3                 | 3                  | idem                                                                     |
| `Attendance`                                   | 1                 | 1                  | idem                                                                     |
| `LegalAction`                                  | 1                 | 1                  | idem                                                                     |
| `User`                                         | 1                 | 1                  | idem (não alterado pelo backfill, só lido para criar `TenantMembership`) |
| `FinancialEntry` soma `receita`                | R$ 3.500,50       | R$ 3.500,50        | Inalterada                                                               |
| `FinancialEntry` soma `despesa`                | R$ 300,00         | R$ 300,00          | Inalterada                                                               |
| Linhas com `tenantId IS NULL` (Client)         | —                 | 0                  | Confirmado via query direta pós-backfill                                 |
| Linhas com `tenantId IS NULL` (FinancialEntry) | —                 | 0                  | Confirmado via query direta pós-backfill                                 |

**Resultado: PASS.** `UPDATE ... SET tenantId = ...` por construção não pode alterar contagem de linhas — a validação acima confirma isso empiricamente (não só por dedução), e confirma zero linhas órfãs (sem `tenantId`) restantes nos dois models mais sensíveis (dados de cliente e financeiro).

## 7. Testes anti-IDOR / isolamento (Etapa 14)

`src/lib/tenant/tenant-isolation.integration.test.ts` (novo) — 5 testes, `describe.skipIf` gated por `DATABASE_URL` conter `legispro`/`paralelo` (não roda, e não falha, em nenhum outro ambiente, inclusive CI):

```
✓ query filtrada por tenantId da Karine não retorna dado de outro tenant
✓ query filtrada por tenantId de outro tenant não retorna dado da Karine
✓ usuário de um tenant não tem TenantMembership implícito em outro tenant
✓ dois tenants podem ter Role com nome igual (constraint composta funciona)
✓ buscar recurso de outro tenant filtrando pelo tenantId errado retorna null
```

Rodados contra o banco paralelo: **5/5 PASS**. Rodados no ambiente padrão (sem `DATABASE_URL` de paralelo): **5/5 skipped** (não contam como falha nem alteram a suíte principal). Cada execução cria um tenant descartável (`test-tenant-b-isolamento`) e o remove no `afterAll` — nunca toca em dados do tenant `karine`.

Escopo do que esses testes cobrem hoje vs. o que falta: ver `MULTITENANCY_SECURITY.md`, seção 6 (são testes de isolamento no nível de query Prisma direta — testes de ponta a ponta via rota HTTP dependem da resolução de `tenantId` em `requireAuth()`, que é trabalho da próxima fase).

## 8. Validação da base principal (código da aplicação, não o banco paralelo)

Ver relatório final (mensagem de conclusão desta fase) para os resultados exatos de `npm test`, typecheck, lint, prettier, `prisma validate`, `npm run build` e `npm audit` rodados contra o código commitado.

## 9. Riscos e pendências explícitas para a próxima fase

1. **Nenhuma rota resolve ou filtra por `tenantId` ainda** — o schema torna isolamento possível, não o impõe (ver `MULTITENANCY_SECURITY.md`, seção 5). Não criar um segundo tenant real antes disso estar pronto.
2. **ADMIN legado continua bypass global** — a distinção TENANT_ADMIN/PLATFORM_ADMIN (`MULTITENANCY_SECURITY.md`, seção 3) precisa existir antes de haver dois tenants reais.
3. **`karine_pg_dev`** (dev local) segue parado, dado intacto, aguardando o usuário liberar a porta 5432 (ver seção 2.1).
4. **Migration B** (tornar `tenantId` `NOT NULL`) não foi feita e não deve ser feita sem uma rodada de validação própria, depois que todas as rotas estiverem migradas para escrever `tenantId` corretamente em todo `create`.
5. **Entitlements (`Plan`/`PlanFeature`/`TenantEntitlement`) e billing Mercado Pago** permanecem 100% não implementados — decisão explícita de não misturar com esta migration.
