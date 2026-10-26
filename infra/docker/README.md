# SEC-03 — imagem Docker sem credenciais e retirada controlada das tags antigas

Nada aqui publica imagem, apaga tag ou torna repositório privado. Esses passos são do proprietário, na ordem abaixo.

## Ferramentas

| Arquivo              | O que faz                                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `inventory-tags.mjs` | Lista as tags do Docker Hub (API pública, GET) e classifica cada `sha-<commit>` como exposta, corrigida ou anterior |
| `scan-image.sh`      | Examina uma imagem **local**: arquivos sensíveis, scripts que sobram, assinaturas de credencial, ENV suspeita       |

```bash
node infra/docker/inventory-tags.mjs            # tabela em Markdown
node infra/docker/inventory-tags.mjs --json
docker build -t karine-local:scan .
sh infra/docker/scan-image.sh karine-local:scan
```

## O que mudou na imagem

- `.dockerignore` **passa a ser versionado**. Estava no `.gitignore` e nunca foi para o Git, então o CI montava o contexto de build com todo o checkout (o estágio `builder` e o cache `buildcache` públicos levavam isso). A proteção real da imagem final é a lista explícita de `COPY` do Dockerfile; o `.dockerignore` é a segunda camada.
- `.dockerignore` (conteúdo): `.env*` (menos `.env.example`), chaves, dumps, `.github/`, `infra/` e os seeds/utilitários `.ts` de `prisma/` ficam fora do contexto de build.
- `Dockerfile`: o estágio final copia só `prisma/schema.prisma`, `prisma/migrations` e os três `seed-*.json` que o `init-db.js` lê. Antes copiava `prisma/` inteiro, com seeds de demonstração, o usuário MASTER local e as correções de dados do Financeiro.
- `scripts/init-db.js` continua na imagem (cria o administrador e importa posts), mas não tem mais credencial literal: lê `BLOG_ADMIN_*` e `DEV_ADMIN_*` do ambiente.

## Ordem de execução (proprietário)

1. **SEC-00 primeiro** (rotação). Privar a imagem não desfaz o que já foi baixado.
2. Confirmar que a VPS puxa imagem privada, **antes** de privar:
   `grep -c '"auth"' /home/deployer/.docker/config.json` deve dar 1 ou mais (não imprima o conteúdo). A credencial deve ser um **token de acesso** do Docker Hub com permissão só de leitura, não a senha da conta. Teste: `docker logout; docker login -u <usuário>` com o token e `docker pull ismaelcodedev/website-juridico-karine:sha-80a0212`.
3. Docker Hub → repositório → Settings → **Make private**. Conferir de fora: `curl -s -o /dev/null -w "%{http_code}\n" https://hub.docker.com/v2/repositories/ismaelcodedev/website-juridico-karine/` passa de 200 para 404.
4. Esperar o ciclo do Watchtower e ler `docker logs watchtower --tail 20`: sem erro de autenticação.
5. Só então decidir as tags (D-09), abaixo.

## D-09 — tags antigas

O inventário de 26/10/2026 (`inventory-tags.mjs`): 96 tags, `latest` = `sha-80a0212`.

| Classe                | Tags | Situação                                                          |
| --------------------- | ---: | ----------------------------------------------------------------- |
| EXPOSTA               |   69 | commit entre a introdução (14/06) e a correção (07/09) do init-db |
| CORRIGIDA             |   10 | contém a correção `ea97df4`                                       |
| ANTERIOR_A_INTRODUCAO |   15 | fevereiro/2026, outra base de código                              |
| ESPECIAL              |    2 | `latest` e `buildcache`                                           |

Opções, da menos para a mais irreversível:

1. **Privar o repositório** (passo 3). Corta o acesso novo. Mantém tudo para rollback.
2. **Excluir as 69 tags expostas** depois de privar. Irreversível. Mantenha a `sha-80a0212` e as duas últimas anteriores para rollback.
3. **Excluir o repositório e recriar** com outro nome: só se quiser apagar também o histórico de pulls. Exige trocar `image:` no compose e a credencial do Watchtower.

A tag `buildcache` foi publicada com `mode=max`, que guarda as camadas do estágio de build, com o código-fonte. Para parar de gerar esse cache público, a mudança está em `.github/workflows/deploy.yml` (linhas `cache-from`/`cache-to`): trocar `type=registry` por `type=gha`. Isso altera o pipeline, então está **proposto e não aplicado**, à espera de revisão (OPS-05).

## Limites que não dá para resolver

- Quem já baixou uma imagem exposta continua com ela. Excluir a tag não recolhe cópias em cache de terceiros nem em espelhos.
- O que protege é a **rotação** da credencial (SEC-00), não o sigilo da imagem antiga.
- Nova imagem sem credencial só passa a valer depois de um deploy, que continua bloqueado (OPS-01A + autorização).

## Validação feita em 27/10/2026 (máquina local, Docker Desktop)

- Build completo da imagem com as mudanças: OK (EXECUTADO). Nada foi enviado ao Docker Hub.
- `scan-image.sh` na imagem nova: nada suspeito. Na mesma imagem com um `.env`, uma chave privada falsa, um seed `.ts` e `SMTP_PASS` embutidos de propósito: as 4 verificações falharam (EXECUTADO).
- Boot da imagem contra Postgres descartável: 36 migrations aplicadas, servidor responde 200 (EXECUTADO). O contexto de build local usou este `.dockerignore`, que o CI passa a usar depois do merge.
- **Achado fora do escopo (já existia):** `scripts/init-db.js` falha na etapa de opções do sistema (`findUnique` com a chave antiga `kind_value`; o schema agora é `tenantId_kind_value`). O erro é engolido por `|| true` no entrypoint, então a importação dos posts não roda. Não afeta um banco já populado; afeta um banco novo. Não foi alterado aqui.
- Na máquina Windows, `docker-entrypoint.sh` fica com CRLF na cópia de trabalho e a imagem local não sobe sem converter. O índice do Git está em LF, então o CI não é afetado.

## Correção do scanner (27/10/2026)

A primeira versão do `scan-image.sh` excluía `lib`, `bin` e `usr` sem âncora na extração do `tar`, o que também pulava `app/src/lib`. O resultado "limpo" daquela versão não cobria esse diretório. Agora a extração pede só `app` (sem `app/node_modules`) e as exclusões de sistema são regex ancorado sobre a listagem completa; o script falha fechado se `app/server.js` ou `app/src/lib` não forem extraídos. Validado com imagens sintéticas: a limpa passa; a suja (assinatura em `/app/src/lib`, `.env` em `/root`) falha e mostra só os caminhos; `.pem` em `node_modules` e `usr/lib` continua fora do escopo. Não revalidado na imagem real da aplicação.

- **Imagem real (27/10/2026):** construída de um checkout limpo da branch SEC-03 (só arquivos versionados, com o `.dockerignore` do repositório) e escaneada: nada suspeito. A primeira execução abortou de propósito (falha fechada): a imagem real não tem `app/src/lib` (o código está compilado em `app/.next/server`), então a checagem de sanidade passou a exigir `app/.next/server`. Nada foi publicado.
