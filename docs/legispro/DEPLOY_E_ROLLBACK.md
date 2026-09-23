# DEPLOY E ROLLBACK — LegisPro (evolução do pipeline atual)

> Nenhuma alteração de deploy foi feita nesta fase. Documenta o pipeline atual (já em produção para a Karine) e o que precisa evoluir para suportar multi-tenant, sem propor substituí-lo.

## 1. Pipeline atual (Karine, inalterado)

```
push em main
   ↓
CI (.github/workflows/ci.yml) — build, format:check, typecheck, lint (NÃO roda npm test)
   ↓
workflow_dispatch manual (.github/workflows/deploy.yml) — SEMPRE manual, nunca automático
   ↓ CI de novo (redundante de propósito) + build/push da imagem Docker (:latest + :sha-<hash>)
   ↓
Watchtower na VPS detecta novo digest de :latest → docker pull + recria o container (~2 min)
```

Documentado em detalhe em `docs/infra/DEPLOY-CICD.md` (padrão pull-based, motivado por bloqueio de firewall anti-DDoS da Hostinger contra IPs de datacenter — decisão já validada e funcionando, não é algo a "corrigir").

**Gap já conhecido, não introduzido por esta fase**: `ci.yml` não roda `npm test` — os 651 testes atuais só são verificados manualmente/localmente antes do push, não são um gate automático do CI. Registrar como melhoria a considerar (fora do escopo desta fase, mas vale sinalizar antes de multi-tenant aumentar a superfície de regressão possível).

## 2. O que muda com multi-tenant (quando a Fase 3 chegar)

- **Migrations em produção passam a ser mais sensíveis** — uma migration ruim não afeta 1 escritório, afeta N tenants simultaneamente. Reforça a regra já vigente nesta fase (nunca migration sem backup prévio + plano de rollback apresentado e aprovado antes).
- **Banco paralelo durante a transição** (`MIGRACAO_KARINE.md`) significa que, por um período, existem DOIS `DATABASE_URL` possíveis — o deploy precisa deixar claro qual banco cada ambiente aponta, nunca por inferência.
- **Cutover é um deploy especial**: trocar `DATABASE_URL` de produção do banco atual para o banco paralelo. Proposta: fazer isso como uma variável de ambiente trocada manualmente na VPS (não um deploy de código), com o código já preparado para funcionar com QUALQUER um dos dois bancos antes do cutover acontecer — assim o rollback do cutover é só trocar a variável de volta, não reverter um commit.

## 3. Checklist de deploy (formalização do que já é prática nesta base)

```
[ ] Suíte completa de testes passou localmente (npm test)
[ ] typecheck/lint/format/build/prisma validate PASS
[ ] Nenhuma migration pendente sem backup prévio validado (BACKUP_E_RESTORE.md)
[ ] Se houver migration: plano de rollback apresentado e aprovado ANTES do deploy
[ ] CD (workflow_dispatch) disparado deliberadamente — nunca automático
[ ] Pós-deploy: validação de produção (mesmo roteiro já usado nesta Fase 2 —
    health check de rotas críticas, confirmação indireta de env vars via
    diagnóstico existente, sem expor valores)
[ ] Watchtower confirmado como tendo atualizado o container (evidência
    comportamental, já que não há acesso SSH direto rotineiro)
```

## 4. Rollback de código (sem migration envolvida)

```
Watchtower vigia :latest → um rollback de código é: rodar workflow_dispatch
a partir de um commit anterior (ou re-tag manual da imagem :sha-<hash antigo>
como :latest no Docker Hub) → Watchtower detecta o novo digest e recria.
```

Não existe hoje um mecanismo de "um clique" para isso — é uma ação manual via GitHub Actions/Docker Hub. Registrar como possível melhoria futura (pipeline de rollback dedicado), fora do escopo desta fase.

## 5. Rollback com migration envolvida (o caso perigoso)

Regra já vigente nesta base e reforçada aqui: nenhuma migration crítica sem (a) backup validado antes, (b) SQL de rollback conhecido ANTES de aplicar a migration para frente — nunca descoberto depois, sob pressão, com produção já quebrada.

## 6. O que esta fase NÃO faz

- Não altera `ci.yml`/`deploy.yml`.
- Não adiciona `npm test` ao CI (mudança de infraestrutura de CI, fora do escopo desta fase de documentação/arquitetura).
- Não implementa nenhum mecanismo de rollback automatizado novo.
