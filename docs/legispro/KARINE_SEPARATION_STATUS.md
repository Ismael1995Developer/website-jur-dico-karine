# KARINE SEPARATION STATUS — o que mudou depois da Fase 1.2R

> Fase 1.2R. Este documento existe especificamente para quem abrir ESTE repositório (`website-jur-dico-karine`) no futuro e precisar entender por que o desenvolvimento do produto LegisPro não está mais acontecendo aqui.

## O que aconteceu

Este repositório (`website-juridico-karine` local, `website-jur-dico-karine` no GitHub) era, até a Fase 1.2C, o único lugar onde a base técnica do LegisPro era desenvolvida — o trabalho de multi-tenancy (Fase 1.1/1.2/1.2B/1.2C) inteiro está no histórico deste `main`.

Na Fase 1.2R, esse trabalho foi clonado (histórico completo preservado) para um repositório GitHub novo e próprio: **`legispro`** (PRIVATE, `github.com/Ismael1995Developer/legispro`). Ver `docs/legispro/REPOSITORY_STRATEGY.md` **no repositório `legispro`** para o mapa completo de todos os repositórios da LeadForge Digital.

## O que NÃO mudou aqui

- Este repositório continua sendo o sistema de produção real da Karine Paulino Advocacia — site institucional + painel (`/painel`), banco de produção, deploy próprio.
- Nenhum arquivo, branch, tag, commit ou configuração foi removido daqui.
- Nenhum banco de dados foi tocado. Nenhuma migration foi aplicada em produção.
- O deploy (`deploy.yml`) foi **desabilitado** (`gh workflow disable`, reversível via `gh workflow enable`) como proteção de segurança — ver seção abaixo. Isso é uma mudança de ESTADO (workflow pausado), não de conteúdo.

## Por que o deploy foi desabilitado

Durante a auditoria desta fase, foi confirmado (via histórico real do GitHub Actions, run `34182779867`) que o último deploy real de produção rodou em `2026-09-08T03:13:42Z`, no commit `6303783` — **anterior** a todo o trabalho multi-tenant (`78de42f` em diante). Ou seja: produção nunca recebeu nenhum código ou migration do LegisPro, e está exatamente onde deveria estar.

Só que o `main` deste repositório, HOJE, já contém a migration `20260908072547_legispro_tenant_foundation`. Como o `docker-entrypoint.sh` do container de produção roda `prisma migrate deploy` **incondicionalmente** (sem confirmação, sem flag), o próximo clique manual em "Run workflow" do `deploy.yml` aplicaria essa migration multi-tenant direto no banco de produção real — sem intenção. Como o histórico mostra 3 deploys manuais só nas últimas horas antes desta fase, esse não era um risco hipotético.

**Mitigação aplicada** (aprovada explicitamente pelo usuário antes de executar): `gh workflow disable deploy.yml`. O workflow continua existindo no repositório, intacto — só não pode ser disparado (nem manualmente, nem por engano) até alguém reativá-lo deliberadamente com `gh workflow enable deploy.yml`, quando fizer sentido (ex.: um hotfix real e intencional na Karine, sabendo que `main` não deve ser usado para isso enquanto tiver código SaaS não intencional para produção — ver próxima seção).

## Pontos de recuperação criados

- **Tag `karine-production-baseline-2026-09`** — aponta exatamente para o commit `6303783`, o último estado comprovadamente em produção.
- **Branch `karine-maintenance`** — criada no mesmo commit, para permitir correções urgentes no sistema real da Karine sem misturar com o `main` que agora carrega trabalho SaaS. Não é a branch ativa de produção (produção continua apontando para onde sempre apontou) — é só um checkpoint seguro para partir, se precisar de um hotfix isolado do trabalho SaaS.

## Se precisar fazer um hotfix real na Karine

1. Partir de `karine-maintenance` (ou de `karine-production-baseline-2026-09`), não de `main` — `main` já tem código que depende de uma migration não aplicada em produção.
2. Nunca reativar `deploy.yml` sem antes confirmar que o commit sendo deployado NÃO inclui a migration `20260908072547_legispro_tenant_foundation` (`git log --oneline <commit> | grep legispro` ou `git merge-base --is-ancestor <migration-commit> <commit-a-deployar>` deve dar falso).
3. Depois do deploy do hotfix, desabilitar `deploy.yml` de novo se o `main` seguir recebendo trabalho SaaS.

## Desenvolvimento futuro

A partir de agora: trabalho de produto SaaS (multi-tenancy, MT-3/MT-4, Entitlements, billing, rebranding) acontece em `legispro` → `feat/legispro-saas-foundation`. Este repositório (`website-jur-dico-karine`) só recebe manutenção do sistema real da Karine.
