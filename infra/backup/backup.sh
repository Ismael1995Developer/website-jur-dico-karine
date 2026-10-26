#!/bin/sh
# OPS-01A — backup lógico do PostgreSQL, cifrado ANTES de tocar o disco.
#
# O dump nunca existe em claro: pg_dump -> cifra -> arquivo. Só a chave PÚBLICA
# fica na VPS; sem a privada (guardada fora dela) o arquivo não abre.
# Somente leitura no banco (pg_dump + SELECT). Não altera nada em produção.
#
# Uso (na VPS):
#   BACKUP_RECIPIENT=<chave pública age ou fingerprint/e-mail gpg> \
#     sh backup.sh [diretório-de-saída]
#
# Variáveis:
#   BACKUP_RECIPIENT  (obrigatória) destinatário da cifra
#   BACKUP_CRYPTO     age | gpg (padrão: age se instalado, senão gpg)
#   PG_CONTAINER      container do Postgres (padrão: karine_postgres)
#   BACKUP_UPLOADS    "1" para incluir o volume de uploads (padrão: 0)
#   UPLOADS_VOLUME    padrão: karine_blog_uploads
set -eu
umask 077

PG_CONTAINER="${PG_CONTAINER:-karine_postgres}"
OUT_DIR="${1:-./backup-out}"
RECIPIENT="${BACKUP_RECIPIENT:-}"
HERE="$(cd "$(dirname "$0")" && pwd)"

[ -n "$RECIPIENT" ] || { echo "ERRO: defina BACKUP_RECIPIENT (chave pública)." >&2; exit 2; }

CRYPTO="${BACKUP_CRYPTO:-}"
if [ -z "$CRYPTO" ]; then
  if command -v age >/dev/null 2>&1; then CRYPTO=age; else CRYPTO=gpg; fi
fi
case "$CRYPTO" in
  age) command -v age >/dev/null 2>&1 || { echo "ERRO: age não instalado." >&2; exit 2; }
       encrypt() { age -r "$RECIPIENT" -o "$1"; } ;;
  gpg) command -v gpg >/dev/null 2>&1 || { echo "ERRO: gpg não instalado." >&2; exit 2; }
       encrypt() { gpg --batch --yes --trust-model always -e -r "$RECIPIENT" -o "$1"; } ;;
  *) echo "ERRO: BACKUP_CRYPTO deve ser age ou gpg." >&2; exit 2 ;;
esac

docker inspect "$PG_CONTAINER" >/dev/null 2>&1 || { echo "ERRO: container $PG_CONTAINER não encontrado." >&2; exit 2; }
PGUSER="$(docker exec "$PG_CONTAINER" printenv POSTGRES_USER)"
PGDB="$(docker exec "$PG_CONTAINER" printenv POSTGRES_DB)"

TS="$(date -u +%Y%m%dT%H%MZ)"
mkdir -p "$OUT_DIR"
BASE="$OUT_DIR/karine_$TS"

echo "[backup] contagens da origem (somente leitura)..."
docker exec -i -e PGOPTIONS='-c default_transaction_read_only=on' "$PG_CONTAINER" \
  psql -v ON_ERROR_STOP=1 -U "$PGUSER" -d "$PGDB" -At < "$HERE/counts.sql" > "$BASE.counts"

echo "[backup] pg_dump -> cifra ($CRYPTO)..."
START="$(date +%s)"
# sh não tem pipefail: sem isto, um pg_dump que falha deixaria um arquivo cifrado
# "válido" de entrada vazia. O status do pg_dump vai para um arquivo.
RC_FILE="$BASE.dump.rc"
{ docker exec "$PG_CONTAINER" pg_dump -U "$PGUSER" -d "$PGDB" -Fc -Z6; echo $? > "$RC_FILE"; } | encrypt "$BASE.dump.enc"
if [ "$(cat "$RC_FILE" 2>/dev/null || echo 1)" != "0" ]; then
  echo "ERRO: pg_dump falhou; backup descartado." >&2
  rm -f "$BASE.dump.enc" "$RC_FILE"
  exit 1
fi
rm -f "$RC_FILE"
END="$(date +%s)"
[ -s "$BASE.dump.enc" ] || { echo "ERRO: arquivo cifrado vazio." >&2; rm -f "$BASE.dump.enc"; exit 1; }

if [ "${BACKUP_UPLOADS:-0}" = "1" ]; then
  VOL="${UPLOADS_VOLUME:-karine_blog_uploads}"
  echo "[backup] uploads ($VOL) -> cifra..."
  UP_RC="$BASE.uploads.rc"
  { docker run --rm -v "$VOL":/d:ro alpine tar cz -C /d .; echo $? > "$UP_RC"; } | encrypt "$BASE.uploads.tgz.enc"
  if [ "$(cat "$UP_RC" 2>/dev/null || echo 1)" != "0" ]; then
    echo "ERRO: tar dos uploads falhou; backup inteiro descartado." >&2
    rm -f "$BASE.uploads.tgz.enc" "$UP_RC" "$BASE.dump.enc" "$BASE.counts"
    exit 1
  fi
  rm -f "$UP_RC"
fi

( cd "$OUT_DIR" && sha256sum "karine_$TS".*enc > "karine_$TS.sha256" )
{
  echo "timestamp_utc=$TS"
  echo "crypto=$CRYPTO"
  echo "dump_seconds=$((END - START))"
  echo "dump_bytes=$(wc -c < "$BASE.dump.enc" | tr -d ' ')"
  echo "pg_server=$(docker exec "$PG_CONTAINER" postgres --version)"
} > "$BASE.manifest"

echo "[backup] OK:"
ls -l "$OUT_DIR" | grep "karine_$TS" || true
echo "[backup] Próximo passo: copie $OUT_DIR/karine_$TS.* para FORA da VPS e rode restore-test.sh lá."
