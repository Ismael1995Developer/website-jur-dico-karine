#!/bin/sh
# OPS-01A — restauração de teste ISOLADA e conferência de contagens.
#
# Rode numa máquina SEM acesso à produção. Cria um Postgres descartável sem
# rede e sem porta publicada, restaura o dump, compara as contagens com as
# gravadas no backup e mede o tempo (base do RTO). Nunca usa o banco real.
#
# Uso:
#   RESTORE_IDENTITY=<arquivo da chave privada (age) | vazio p/ gpg> \
#     sh restore-test.sh karine_AAAAMMDDTHHMMZ.dump.enc
#
# Variáveis:
#   BACKUP_CRYPTO     age | gpg (padrão: lido do .manifest, senão age/gpg)
#   RESTORE_IDENTITY  arquivo de identidade (age -d -i). Em gpg, a chave
#                     privada precisa estar no chaveiro.
#   PG_IMAGE          padrão: postgres:16-alpine (mesma major da produção)
set -eu
umask 077

ENC="${1:-}"
[ -f "$ENC" ] || { echo "uso: sh restore-test.sh <arquivo .dump.enc>" >&2; exit 2; }
HERE="$(cd "$(dirname "$0")" && pwd)"
DIR="$(cd "$(dirname "$ENC")" && pwd)"
NAME="$(basename "$ENC" .dump.enc)"
PG_IMAGE="${PG_IMAGE:-postgres:16-alpine}"
CONTAINER="karine_restore_test_$$"

# Trava: nunca confundir com os containers de produção.
case "$CONTAINER" in karine_postgres|website_karine) exit 3 ;; esac

echo "[restore] verificando integridade (sha256)..."
if [ -f "$DIR/$NAME.sha256" ]; then
  ( cd "$DIR" && sha256sum -c "$NAME.sha256" ) || { echo "ERRO: checksum não confere." >&2; exit 1; }
else
  echo "[restore] AVISO: $NAME.sha256 ausente — integridade não verificada."
fi

CRYPTO="${BACKUP_CRYPTO:-}"
if [ -z "$CRYPTO" ] && [ -f "$DIR/$NAME.manifest" ]; then
  CRYPTO="$(sed -n 's/^crypto=//p' "$DIR/$NAME.manifest")"
fi
[ -n "$CRYPTO" ] || CRYPTO=age
case "$CRYPTO" in
  age) [ -n "${RESTORE_IDENTITY:-}" ] || { echo "ERRO: defina RESTORE_IDENTITY (chave privada age)." >&2; exit 2; }
       decrypt() { age -d -i "$RESTORE_IDENTITY" "$1"; } ;;
  gpg) decrypt() { gpg --batch --decrypt "$1"; } ;;
  *) echo "ERRO: crypto desconhecido: $CRYPTO" >&2; exit 2 ;;
esac

cleanup() { docker rm -f "$CONTAINER" >/dev/null 2>&1 || true; }
trap cleanup EXIT INT TERM

echo "[restore] subindo $PG_IMAGE isolado (sem rede, sem porta)..."
docker run -d --name "$CONTAINER" --network none \
  -e POSTGRES_PASSWORD=restore_only -e POSTGRES_DB=restore "$PG_IMAGE" >/dev/null
i=0
until docker exec "$CONTAINER" pg_isready -h 127.0.0.1 -U postgres -d restore >/dev/null 2>&1; do
  i=$((i + 1)); [ "$i" -ge 60 ] && { echo "ERRO: Postgres de teste não subiu." >&2; exit 1; }
  sleep 1
done
# Sonda por TCP: o servidor temporário de init da imagem só escuta no socket.

echo "[restore] decifrando e restaurando..."
START="$(date +%s)"
decrypt "$ENC" | docker exec -i "$CONTAINER" pg_restore -U postgres -d restore --no-owner --exit-on-error
END="$(date +%s)"
SECS=$((END - START))

echo "[restore] conferindo contagens..."
docker exec -i "$CONTAINER" psql -v ON_ERROR_STOP=1 -U postgres -d restore -At < "$HERE/counts.sql" > "$DIR/$NAME.counts.restored"

if [ ! -f "$DIR/$NAME.counts" ]; then
  echo "AVISO: $NAME.counts (origem) ausente — comparação impossível." >&2
  exit 1
fi
if diff -u "$DIR/$NAME.counts" "$DIR/$NAME.counts.restored"; then
  echo "[restore] RESULTADO: contagens IGUAIS."
  echo "[restore] tempo de restauração: ${SECS}s (base do RTO) | dump: $(wc -c < "$ENC" | tr -d ' ') bytes (cifrado)"
else
  echo "[restore] RESULTADO: contagens DIFERENTES — backup NÃO validado." >&2
  exit 1
fi
