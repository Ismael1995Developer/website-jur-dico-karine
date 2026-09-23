# MIGRAÇÃO KARINE → LEGISPRO

> Fase 1C/1D. Estratégia de migração para banco paralelo. Nenhuma migration foi executada, nenhum dado real foi copiado. Regra nº 1 desta fase: nenhum dado da Karine pode ser perdido — este documento existe para provar isso antes de qualquer execução, não durante.

## ATUALIZAÇÃO — Fase 1.1 (padrão validado, mais simples que a proposta original)

A Fase 1.1 testou um caminho **mais simples e de risco menor** do que o desenho de snapshot/dry-run/transform das seções 3-5 abaixo (que seguem valendo como referência para um cenário hipotético de re-plataformização completa, mas não são o que foi executado nem o que se recomenda para o cutover real).

**O que foi validado de fato — migração aditiva in-place, não cópia para banco novo:**

```
1. Banco paralelo criado do zero (Docker Compose isolado, porta 5434) — schema
   idêntico ao de produção HOJE (28 migrations existentes aplicadas), depois
   populado com dados SINTÉTICOS (scripts/legispro-migration/seed-test-data.ts),
   nunca com dados reais da Karine (esta sessão não tem acesso ao banco de
   produção).
2. Migration nova gerada via `prisma migrate diff --from-url <paralelo> \
   --to-schema-datamodel prisma/schema.prisma --script` (não `migrate dev`,
   que exige modo interativo indisponível nesta sessão) — SQL revisado
   manualmente (confirmado: zero DROP TABLE/DROP COLUMN/DELETE/TRUNCATE,
   todo ADD COLUMN nullable) antes de aplicar.
3. Migration aplicada via `prisma migrate deploy` (não-interativo, seguro
   para automação) com DATABASE_URL apontando SÓ para o paralelo.
4. Backfill idempotente (`scripts/legispro-migration/backfill-karine-tenant.ts`)
   — upsert de Tenant/TenantUnit/TenantMembership + updateMany({tenantId:null})
   por model. Rodado 2x: 2ª execução = 0 linhas afetadas em todos os 25
   models, provando idempotência (Etapa 12 do plano).
5. Validação de contagens/somas antes/depois — ver FASE_1_1_EXECUCAO.md.
```

**Por que isto é o padrão certo para o cutover real (quando autorizado):** como a migration só adiciona colunas nullable e o backfill só faz `UPDATE ... WHERE tenantId IS NULL`, o MESMO script de migration e o MESMO backfill podem rodar diretamente contra produção quando isso for autorizado — sem precisar copiar dados para um banco novo. Isso elimina a maior fonte de risco do desenho original (seções 3-5: um ETL customizado lendo/escrevendo dois bancos, mapa de id-antigo→id-novo, janela de cutover). O desenho de snapshot/transform continuaria fazendo sentido só se a decisão de produto fosse trocar de instância de banco (ex.: mudar de provedor) — não é o caso enquanto o banco atual continuar sendo usado.

**Ainda não faz parte de nenhuma execução**: nenhum dado real da Karine foi lido, copiado ou tocado. O backfill só foi executado contra o paralelo, com dados sintéticos, protegido por uma trava de segurança no próprio script (recusa rodar se `DATABASE_URL` não contiver "legispro"/"paralelo").

## 1. Por que banco paralelo, não transformação in-place

Transformar o schema de produção diretamente (`ALTER TABLE` adicionando `tenantId`, `Tenant`, etc. direto no banco que serve o painel real da Karine agora) tem risco desnecessário: qualquer erro de migration afeta produção imediatamente, sem chance de comparar antes/depois. A estratégia aprovada evita isso:

```
BANCO ATUAL KARINE (produção, intocado)
        ↓ (dump/replicação, leitura apenas)
BACKUP validado (ver BACKUP_E_RESTORE.md)
        ↓
BANCO PARALELO LEGISPRO (schema novo: Tenant/TenantUnit/Entitlement + tenantId)
        ↓ migração/transformação dos dados
VALIDAÇÃO (contagens, checksums, comparação campo a campo nas tabelas críticas)
        ↓ (só depois de validado e aprovado)
KARINE = TENANT PILOTO no banco novo
```

Produção continua apontando para o banco atual durante TODO o processo — o corte (cutover) é a última etapa, deliberada, com plano de rollback pronto, não uma consequência acidental de rodar uma migration.

## 2. Banco paralelo — o que muda

- **Credenciais separadas** do banco de produção atual (nunca a mesma `DATABASE_URL`).
- **Mesmo schema base** de `MODELO_DE_DADOS_ATUAL.md` + as adições de `MODELO_DE_DADOS_SAAS.md` (`Tenant`, `TenantUnit`, `Plan`, `PlanFeature`, `TenantEntitlement`, `tenantId` nas tabelas marcadas `TENANT DIRETO`).
- **Prisma migrations geradas a partir do zero** nesse banco (não é um `pg_restore` seguido de `ALTER` — é criar o banco já com o schema-alvo e POPULAR com os dados transformados).

## 3. Ferramenta de migração de dados

Não há necessidade de uma ferramenta de terceiros (ex.: um ETL genérico) para o volume de dados de um único escritório — um script Node/TypeScript usando os dois `PrismaClient` (origem read-only, destino) é suficiente, mais simples de auditar e versionar junto do próprio repositório:

```
scripts/legispro-migration/
  01-snapshot.ts     # lê o banco atual, grava um JSON/NDJSON por tabela (auditável, diffável)
  02-dry-run.ts      # roda a transformação em memória, SEM escrever no banco paralelo,
                      # imprime relatório de quantas linhas por tabela, quantos que dariam erro
  03-transform.ts    # escreve de fato no banco paralelo, envolto em transação por tabela
  04-validate.ts     # compara contagens/somas entre snapshot e banco paralelo
  migration-run.ts   # orquestra os 4 passos, grava um registro de execução (seção 6)
```

## 4. Ordem de migração (respeita dependências de FK)

```
1. Tenant (1 linha: Karine) + TenantUnit (1 linha) + Plan/PlanFeature (seed do plano piloto)
2. Role → Permission → RolePermission → UserPermissionOverride (RBAC, sem dependência de dado de negócio)
3. Department → UserDepartment
4. User (recebe tenantId = Karine)
5. Client, Lawyer, AdverseParty, DocumentTemplate, LegalActionStage, SystemOption, Tag (catálogos e cadastros-base)
6. Lead → LeadEvent, LeadNote
7. Booking
8. Process → Deadline, Hearing, FeeConfiguration, SuccumbencyFee, ProcessPartnerLawyer
9. Contract, LegalAction → LegalActionChecklistItem, LegalActionStageHistory
10. FinancialEntry, Agreement → AgreementInstallment, ClientCaseReceipt
11. AgendaEvent, Reminder, EntityReminder
12. GeneratedDocument, Attendance
13. AuditLog, DataImportBatch/Row, DataExportBatch (histórico — pode migrar por último, não bloqueia operação)
14. Marketing* (idem — não bloqueia operação do dia a dia)
```

Motivo da ordem: cada item só migra depois de todo `model` do qual depende via FK obrigatória já existir no banco paralelo com o MESMO id (ou um mapa de id-antigo→id-novo, ver seção 5).

## 5. Idempotência — executar duas vezes não pode duplicar

Toda etapa de escrita usa `upsert` com uma chave natural estável, nunca `create` cego:

- Registros com identificador natural único (`Client.externalCode`, `Agreement.agreementNumber`, `User.email`) — `upsert` direto por essa chave.
- Registros sem identificador natural (a maioria) — a própria migração cria um mapa `MigrationRun` (id antigo do banco atual → id novo do banco paralelo), persistido em uma tabela própria só do banco paralelo:

```prisma
/// Só existe no banco paralelo durante a migração — registra de onde cada
/// linha migrada veio, permitindo reexecutar sem duplicar e comparar depois.
model MigrationRun {
  id          Int      @id @default(autoincrement())
  sourceModel String   // "Client", "Process", ...
  sourceId    Int      // id no banco Karine atual
  targetId    Int      // id no banco paralelo
  migratedAt  DateTime @default(now())

  @@unique([sourceModel, sourceId])
}
```

Rodar a migração de novo: para cada linha de origem, primeiro verifica `MigrationRun` — se já existe, faz `update` (idempotente) em vez de `create`; nunca cria uma segunda linha para o mesmo dado de origem.

## 6. Dry-run

`02-dry-run.ts` roda a MESMA lógica de transformação de `03-transform.ts`, mas todas as escritas no banco paralelo viram simulação (contadas, não persistidas — ou persistidas numa transação que sempre sofre `ROLLBACK` no final, para validar que o SQL gerado é válido sem de fato gravar). Saída esperada: relatório por tabela (linhas lidas, linhas que migrariam, linhas que dariam erro de validação + o motivo).

## 7. Validação pós-migração (comparação obrigatória)

| Verificação                                 | Como                                                                                                                                                                                                                                                                   |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contagem de linhas                          | `COUNT(*)` por tabela, banco atual vs. paralelo — devem bater exatamente (exceto tabelas novas do SaaS, que começam vazias/com seed)                                                                                                                                   |
| Soma de valores financeiros                 | `SUM(amount)` de `FinancialEntry` por `type` (receita/despesa), banco atual vs. paralelo — divergência de 1 centavo já é motivo de parar e investigar                                                                                                                  |
| Checksum de identificadores críticos        | Lista ordenada de `Client.cpf`/`cnpj` (hash, não o valor em claro no relatório) comparada entre os dois bancos                                                                                                                                                         |
| Validação manual dirigida                   | Abrir manualmente no banco paralelo: 3 clientes aleatórios, 3 processos com prazos/audiências, 3 lançamentos financeiros pagos, 1 acordo com parcelas, 2 documentos gerados, a agenda da última semana — conferir visualmente contra o mesmo registro no sistema atual |
| `prisma validate` + `prisma migrate status` | No banco paralelo, limpo, sem drift                                                                                                                                                                                                                                    |

## 8. Rollback

Como o banco atual NUNCA é alterado durante a migração (só lido), o "rollback" da migração em si é trivial: apagar/recriar o banco paralelo do zero e rodar de novo — produção não foi tocada. O rollback que exige cuidado real é o do **cutover** (quando produção passar a apontar para o banco novo) — não faz parte desta fase (fica para quando a Fase 3/migração de fato for autorizada), mas o desenho mínimo é: manter o banco atual íntegro e acessível por um período de segurança pós-cutover (proposta: mínimo 30 dias), e o deploy do cutover ser revertível trocando `DATABASE_URL` de volta, não uma migration de "desfazer".

## 9. O que esta fase NÃO faz

- Não cria o banco paralelo de fato (é infraestrutura — precisa de uma instância Postgres nova, credenciais, decisão de onde hospedar).
- Não copia nenhum dado real da Karine.
- Não executa `01-snapshot.ts` nem qualquer um dos scripts da seção 3 (são propostos, não implementados).
- Não define data de cutover — depende da Fase 3 (Tenant/RBAC multi-tenant) estar pronta e testada primeiro.
