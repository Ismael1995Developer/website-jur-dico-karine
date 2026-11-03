#!/bin/sh
set -e

# Aplica migrations no Postgres (idempotente). O depends_on do compose já espera
# o banco saudável, mas mantemos um retry como defesa (ex.: recreate via
# Watchtower, que não honra o depends_on). Não-fatal: o site sobe mesmo assim.
echo "[entrypoint] Aplicando migrations (prisma migrate deploy)..."
i=0
until node node_modules/prisma/build/index.js migrate deploy; do
  i=$((i + 1))
  if [ "$i" -ge 10 ]; then
    echo "[entrypoint] ⚠️ migrate deploy falhou após $i tentativas — seguindo mesmo assim."
    break
  fi
  echo "[entrypoint] Banco ainda não pronto — tentativa $i/10, aguardando 3s..."
  sleep 3
done

echo "[entrypoint] Inicializando dados (admin + posts)..."
node scripts/init-db.js || true

# Purga o cache do Cloudflare assim que o servidor novo estiver no ar.
# Roda em segundo plano: espera o Next responder localmente e então zera o
# cache da borda — garante que cada deploy fique visível imediatamente, sem
# servir HTML/imagens da versão anterior. Desativado se as chaves não existirem.
if [ -n "$CF_ZONE_ID" ] && [ -n "$CF_API_TOKEN" ]; then
  (
    for i in $(seq 1 30); do
      if wget -qO- http://127.0.0.1:3000 >/dev/null 2>&1; then break; fi
      sleep 2
    done
    echo "[entrypoint] Purgando cache do Cloudflare..."
    if curl -fsS -X POST \
      "https://api.cloudflare.com/client/v4/zones/$CF_ZONE_ID/purge_cache" \
      -H "Authorization: Bearer $CF_API_TOKEN" \
      -H "Content-Type: application/json" \
      --data '{"purge_everything":true}' >/dev/null; then
      echo "[entrypoint] ✅ Cache do Cloudflare limpo."
    else
      echo "[entrypoint] ⚠️ Falha ao limpar cache do Cloudflare."
    fi
  ) &
else
  echo "[entrypoint] CF_ZONE_ID/CF_API_TOKEN ausentes — purge do Cloudflare desativado."
fi

if [ -n "$WPP_GATEWAY_TOKEN" ] && [ -f /app/wpp-gateway/dist/server.js ]; then
  echo "[entrypoint] Iniciando gateway de WhatsApp..."
  WPP_SESSIONS_DIR="${WPP_SESSIONS_DIR:-/app/var/wpp-sessions}" \
    PORT=8080 \
    NODE_ENV=production \
    node /app/wpp-gateway/dist/server.js &
else
  echo "[entrypoint] WPP_GATEWAY_TOKEN ausente — WhatsApp desligado."
fi

echo "[entrypoint] Iniciando servidor Next.js..."
exec node server.js
