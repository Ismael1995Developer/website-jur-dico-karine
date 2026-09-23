# BACKUP E RESTORE — Karine / LegisPro

> Fase 1B. Nenhum backup foi executado por esta sessão. Este documento mapeia o ambiente real e propõe a estratégia — execução requer acesso operacional à VPS que esta sessão não tem (ver `docs/FASE_2_CORRECOES.md`, seção de validação de produção: tentativa de SSH bloqueada pelo classificador de permissões do ambiente).

## 1. Ambiente atual (mapeado, não alterado)

- **Banco**: PostgreSQL rodando como serviço `postgres` no `docker-compose.yml` da VPS (Hostinger), mesmo host da aplicação.
- **Conexão**: `DATABASE_URL` via variável de ambiente (Prisma `datasource db`), rede interna do Docker Compose — não exposto publicamente (confirmado: nenhuma porta de entrada além das já documentadas em `docs/infra/DEPLOY-CICD.md`).
- **Volume**: dados do Postgres persistidos em volume Docker nomeado (padrão do `docker-compose.yml` deste tipo de projeto — confirmar o nome exato do volume direto na VPS antes de qualquer automação de backup, não assumir).
- **Deploy**: pull-based via Watchtower (`docs/infra/DEPLOY-CICD.md`) — a VPS puxa a imagem, não há SSH de entrada do GitHub Actions. Qualquer rotina de backup roda **na própria VPS** (cron local ou um serviço adicional no mesmo compose), não via CI/CD.
- **Acesso**: só residencial (IP da Hostinger libera SSH de fora de datacenter) — confirmado durante a Fase 2 desta base. Uma automação de backup em nuvem de terceiros (upload para S3/Backblaze/Drive) precisa rodar A PARTIR da VPS, não de um runner externo.

## 2. O que proteger, em ordem de prioridade

1. **Banco PostgreSQL completo** (`pg_dump` do banco inteiro — não seletivo por tabela, o volume total é pequeno para um escritório individual).
2. **Uploads privados** (`prisma`/`storage` de importação — `src/lib/dados/storage.ts`, arquivos `.xlsx` temporários) e **uploads públicos** (`public/uploads`, imagens de blog).
3. **`.env` da VPS** (fora do banco, mas crítico para restaurar um ambiente funcional — inclui as variáveis introduzidas nesta Fase 2: `SMTP_*`, `JWT_SECRET`, `DEV_ADMIN_*` etc.). Backup do `.env` precisa de tratamento de segurança PRÓPRIO (criptografado, acesso restrito) — nunca no mesmo bucket/retenção do dump de banco sem criptografia adicional.

## 3. Estratégia de backup proposta

```
pg_dump (formato custom, -Fc, comprime e permite restore parcial)
   ↓
Criptografia (gpg simétrico ou chave da própria nuvem de destino)
   ↓
Upload para storage externo à VPS (não no mesmo host/volume que falha)
   ↓
Retenção: diário × 7, semanal × 4, mensal × 6 (ajustável — não é meta rígida desta fase)
```

**Frequência mínima proposta:**

- **Diário automático** (cron na VPS, horário de baixo tráfego, ex.: 3h America/Sao_Paulo).
- **Antes de toda migration** (manual, parte do checklist de qualquer alteração de schema — já é regra informal desta fase, formalizada aqui).
- **Antes da migração Karine → banco paralelo** (o backup mais crítico de todos — ver `MIGRACAO_KARINE.md`).

**Criptografia**: obrigatória para o dump (contém CPF/CNPJ/dados financeiros/processuais — LGPD) e para o `.env`. Não usar armazenamento em texto puro em nenhuma etapa, inclusive em trânsito (TLS no upload).

**Onde armazenar**: fora da própria VPS (um backup que mora só no mesmo disco não protege contra falha de disco/conta suspensa/ransomware no host). Candidatos a avaliar tecnicamente antes de decidir (nenhum escolhido nesta fase): storage de objeto compatível com S3 (Backblaze B2, Cloudflare R2, AWS S3) — critério de escolha é custo por GB + região + suporte a lifecycle de retenção automática, não preferência de marca.

## 4. Restore — só é backup se puder ser restaurado

Regra explícita do prompt desta fase, formalizada como processo:

1. **Teste de restore periódico** (proposto: mensal) — restaurar o dump mais recente em um banco **descartável** (não a VPS de produção, não o banco paralelo em construção), rodar `prisma migrate status` + uma contagem de linhas nas tabelas críticas (`Client`, `Process`, `FinancialEntry`, `Agreement`), comparar com a contagem esperada do dump de origem.
2. **Registrar cada teste** (data, dump testado, resultado, tempo de restore) — vira o próprio histórico de confiança do processo de backup; sem esse registro, "temos backup" é uma afirmação não verificada.
3. **Runbook de restore de emergência** (a escrever quando a Fase 1B for autorizada a executar): passo a passo exato de "produção caiu, restaurar do backup X", incluindo quem tem acesso às chaves de criptografia e ao storage externo.

## 5. Backup ANTES da migration Karine → banco paralelo (o mais crítico)

Sequência obrigatória (detalhada em `MIGRACAO_KARINE.md`):

```
1. Backup completo do banco atual (dump + criptografia + upload externo).
2. Validar que o dump abre num Postgres descartável (restore de teste, seção 4).
3. SÓ ENTÃO iniciar qualquer leitura/cópia do banco de produção para o banco
   paralelo — e mesmo essa cópia é para o PARALELO, nunca uma alteração
   destrutiva no banco atual.
```

## 6. O que esta fase NÃO faz

- Não executa nenhum `pg_dump` real (sem acesso operacional à VPS nesta sessão).
- Não escolhe o provedor de storage externo definitivamente (falta orçamento/critério do usuário).
- Não implementa o cron de backup automático (é infraestrutura na VPS, fora do escopo de código deste repositório).

## 7. Ação necessária antes da Fase 1B poder ser considerada "pronta"

O usuário (ou quem tiver acesso SSH à VPS) precisa confirmar: nome exato do volume Docker do Postgres, se já existe alguma rotina de backup hoje (mesmo informal), e escolher o storage externo — nenhuma dessas três respostas está disponível para esta sessão.

## 8. Lição operacional registrada na Fase 1.1 — colisão de projeto Docker Compose

Ao subir `docker-compose.legispro-paralelo.yml` pela primeira vez (banco paralelo local, não a VPS), um `docker compose up` sem `name:` explícito no arquivo inferiu o mesmo nome de projeto do `docker-compose.dev.yml` (ambos no mesmo diretório) — como os dois declaram um serviço `postgres`, o Compose tratou como o mesmo serviço lógico e recriou o container `karine_pg_dev` (dev local, não produção). O volume nomeado permaneceu intacto (Compose "recreate" não apaga volumes, só `down -v` faria isso), mas o container precisou ser resgatado manualmente.

**Correção aplicada**: todo `docker-compose*.yml` novo neste repositório passa a declarar `name:` explícito (feito em `docker-compose.legispro-paralelo.yml`). **Relevância para este documento**: qualquer automação futura de backup/restore que envolva subir um Postgres descartável para teste de restore (seção 4) precisa do mesmo cuidado — `name:` explícito e nunca reaproveitar o nome de serviço `postgres` de um compose já existente no mesmo diretório sem isolar o namespace do projeto.
