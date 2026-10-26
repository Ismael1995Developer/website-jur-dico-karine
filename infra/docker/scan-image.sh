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
# node_modules e o sistema base ficam de fora: são grandes e não são código nosso.
docker export "$CID" | tar -x -C "$TMP" --exclude='proc' --exclude='sys' --exclude='dev' \
  --exclude='app/node_modules' --exclude='usr' --exclude='lib' --exclude='bin' --exclude='sbin' 2>/dev/null || true
# Falha fechada: se a extração não trouxe a aplicação, o resultado não vale nada.
[ -f "$TMP/app/server.js" ] || { echo "ERRO: extração incompleta (app/server.js ausente); scan inválido." >&2; exit 3; }

echo "[scan] 1/4 arquivos sensíveis por nome"
ACHADOS="$(cd "$TMP" && find . \( -name '.env' -o -name '.env.*' -o -name '*.pem' -o -name '*.key' \
  -o -name 'id_rsa*' -o -name 'id_ed25519*' -o -name '*.dump' -o -name '*.dump.enc' -o -name '*.age' \
  -o -name '*.sqlite' -o -name '*.db' -o -name 'credentials*.json' -o -name 'service-account*.json' \
  -o -name '.git' -o -name '.docker' -o -name '.npmrc' \) \
  -not -path './app/node_modules/*' -not -path './usr/*' -not -path './etc/ssl/*' -not -path './lib/*' 2>/dev/null | sort || true)"
# .env.example é permitido (sem valores)
ACHADOS="$(printf '%s\n' "$ACHADOS" | grep -v '\.env\.example$' | grep -v '^$' || true)"
if [ -n "$ACHADOS" ]; then echo "$ACHADOS" | sed 's/^/  ACHADO: /'; FALHAS=$((FALHAS + 1)); else echo "  ok"; fi

echo "[scan] 2/4 scripts e seeds que não deveriam estar na imagem"
SCRIPTS="$(cd "$TMP" && ls app/scripts 2>/dev/null | grep -v '^init-db.js$' || true; ls app/prisma 2>/dev/null | grep -E '\.ts$' || true; [ -d app/prisma/data-fixes ] && echo app/prisma/data-fixes || true)"
if [ -n "$SCRIPTS" ]; then echo "$SCRIPTS" | sed 's/^/  SOBRA: /'; FALHAS=$((FALHAS + 1)); else echo "  ok (só scripts/init-db.js e prisma/ enxuto)"; fi

echo "[scan] 3/4 assinaturas de credencial em app/ (fora de node_modules e .next/cache)"
PADROES='-----BEGIN [A-Z ]*PRIVATE KEY-----|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|xox[abp]-[A-Za-z0-9-]{10,}|sk-[A-Za-z0-9]{32,}|lpk_[0-9a-f]{8}_[0-9a-f]{16,}|(SMTP_PASS|BLOG_ADMIN_PASSWORD|DEV_ADMIN_PASSWORD|JWT_SECRET|POSTGRES_PASSWORD)[ ]*[:=][ ]*["'"'"'][^"'"'"'$ {]{6,}["'"'"']'
HITS="$(cd "$TMP/app" 2>/dev/null && grep -rlEI --exclude-dir=node_modules --exclude-dir=cache -e "$PADROES" . 2>/dev/null | sort || true)"
if [ -n "$HITS" ]; then echo "$HITS" | sed 's/^/  ASSINATURA EM: /'; FALHAS=$((FALHAS + 1)); else echo "  ok"; fi

echo "[scan] 4/4 variáveis de ambiente embutidas na imagem (somente nomes)"
ENVS="$(docker image inspect "$IMG" --format '{{range .Config.Env}}{{println .}}{{end}}' | sed 's/=.*//' | grep -iE 'PASS|SECRET|TOKEN|KEY' || true)"
if [ -n "$ENVS" ]; then echo "$ENVS" | sed 's/^/  ENV SUSPEITA: /'; FALHAS=$((FALHAS + 1)); else echo "  ok"; fi

if [ "$FALHAS" -eq 0 ]; then echo "[scan] RESULTADO: nada suspeito encontrado (isto não prova ausência de segredo)."; else echo "[scan] RESULTADO: $FALHAS verificação(ões) falharam." >&2; exit 1; fi
