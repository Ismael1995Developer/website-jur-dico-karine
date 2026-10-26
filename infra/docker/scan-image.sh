#!/bin/sh
# SEC-03 — verifica uma imagem LOCAL antes de qualquer publicação.
#
# Não publica, não faz login, não altera a imagem. Sai com código != 0 se
# achar arquivo sensível ou assinatura de credencial. Não imprime o valor
# encontrado: só o caminho e o tipo.
#
# Uso: sh infra/docker/scan-image.sh <imagem-local>
#   ex.: docker build -t karine-local:scan . && sh infra/docker/scan-image.sh karine-local:scan
set -eu

IMG="${1:-}"
[ -n "$IMG" ] || { echo "uso: sh scan-image.sh <imagem-local>" >&2; exit 2; }
docker image inspect "$IMG" >/dev/null 2>&1 || { echo "ERRO: imagem $IMG não existe localmente." >&2; exit 2; }

FALHAS=0
umask 077
TMP="$(mktemp -d)"
CID=""
trap '[ -z "$CID" ] || docker rm -f "$CID" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT INT TERM
CID="$(docker create "$IMG")"

echo "[scan] exportando o sistema de arquivos de $IMG ..."
# Nomes de membro do `docker export` não têm "./" (ex.: app/src/lib/x.ts,
# usr/lib/...). Para não depender de como cada tar interpreta --exclude
# (GNU: sem âncora, casa em qualquer nível; bsdtar: outra semântica), as
# exclusões abaixo são feitas por regex ANCORADO sobre a listagem; a extração
# pede só `app` (um prefixo explícito) e tira app/node_modules.
docker export "$CID" > "$TMP/fs.tar"
tar -tf "$TMP/fs.tar" > "$TMP/lista.txt"
X="$TMP/x"; mkdir -p "$X"
tar -xf "$TMP/fs.tar" -C "$X" --exclude='app/node_modules' app 2>/dev/null || true
# Falha fechada: se a extração não trouxe a aplicação, o resultado não vale nada.
[ -f "$X/app/server.js" ] || { echo "ERRO: extração incompleta (app/server.js ausente); scan inválido." >&2; exit 3; }
[ -d "$X/app/.next/server" ] || { echo "ERRO: app/.next/server (código compilado) ausente da extração; scan inválido." >&2; exit 3; }

echo "[scan] 1/4 arquivos sensíveis por nome (listagem completa da imagem)"
# Fora do escopo, ancorado no início do caminho: dependências e sistema base.
ACHADOS="$(grep -vE '^(app/node_modules|usr|lib|bin|sbin|proc|sys|dev|etc/ssl[^/]*)/' "$TMP/lista.txt" \
  | grep -E '(^|/)(\.env(\.[^/]*)?|[^/]*\.(pem|key|dump|age|sqlite|db)|[^/]*\.dump\.enc|id_rsa[^/]*|id_ed25519[^/]*|credentials[^/]*\.json|service-account[^/]*\.json|\.git|\.docker|\.npmrc)/?$' \
  | grep -vE '\.env\.example$' | sort || true)"
if [ -n "$ACHADOS" ]; then echo "$ACHADOS" | sed 's/^/  ACHADO: /'; FALHAS=$((FALHAS + 1)); else echo "  ok"; fi

echo "[scan] 2/4 scripts e seeds que não deveriam estar na imagem"
SCRIPTS="$(cd "$X" && ls app/scripts 2>/dev/null | grep -v '^init-db.js$' || true; ls app/prisma 2>/dev/null | grep -E '\.ts$' || true; [ -d app/prisma/data-fixes ] && echo app/prisma/data-fixes || true)"
if [ -n "$SCRIPTS" ]; then echo "$SCRIPTS" | sed 's/^/  SOBRA: /'; FALHAS=$((FALHAS + 1)); else echo "  ok (só scripts/init-db.js e prisma/ enxuto)"; fi

echo "[scan] 3/4 assinaturas de credencial em app/ (fora de node_modules e .next/cache)"
PADROES='-----BEGIN [A-Z ]*PRIVATE KEY-----|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|xox[abp]-[A-Za-z0-9-]{10,}|sk-[A-Za-z0-9]{32,}|lpk_[0-9a-f]{8}_[0-9a-f]{16,}|(SMTP_PASS|BLOG_ADMIN_PASSWORD|DEV_ADMIN_PASSWORD|JWT_SECRET|POSTGRES_PASSWORD)[ ]*[:=][ ]*["'"'"'][^"'"'"'$ {]{6,}["'"'"']'
HITS="$(cd "$X/app" && grep -rlEI --exclude-dir=node_modules --exclude-dir=cache -e "$PADROES" . 2>/dev/null | sort || true)"
if [ -n "$HITS" ]; then echo "$HITS" | sed 's/^/  ASSINATURA EM: /'; FALHAS=$((FALHAS + 1)); else echo "  ok"; fi

echo "[scan] 4/4 variáveis de ambiente embutidas na imagem (somente nomes)"
ENVS="$(docker image inspect "$IMG" --format '{{range .Config.Env}}{{println .}}{{end}}' | sed 's/=.*//' | grep -iE 'PASS|SECRET|TOKEN|KEY' || true)"
if [ -n "$ENVS" ]; then echo "$ENVS" | sed 's/^/  ENV SUSPEITA: /'; FALHAS=$((FALHAS + 1)); else echo "  ok"; fi

if [ "$FALHAS" -eq 0 ]; then echo "[scan] RESULTADO: nada suspeito encontrado (isto não prova ausência de segredo)."; else echo "[scan] RESULTADO: $FALHAS verificação(ões) falharam." >&2; exit 1; fi
