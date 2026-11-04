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

# O Next e o gateway estão no mesmo container. Sem token o painel responde
# "indisponível" e o QR nunca aparece. Gera um segredo só deste boot e exporta
# antes dos dois processos. nohup evita o SIGHUP do exec abaixo.
if [ -z "$WPP_GATEWAY_TOKEN" ]; then
  WPP_GATEWAY_TOKEN=$(node -e "process.stdout.write(require('crypto').randomBytes(32).toString('hex'))")
  echo "[entrypoint] WPP_GATEWAY_TOKEN ausente — gerado para este boot."
fi
export WPP_GATEWAY_TOKEN

if [ -f /app/wpp-gateway/dist/server.js ]; then
  echo "[entrypoint] Iniciando gateway de WhatsApp..."
  WPP_SESSIONS_DIR="${WPP_SESSIONS_DIR:-/app/var/wpp-sessions}" \
    WPP_GATEWAY_HOST="${WPP_GATEWAY_HOST:-127.0.0.1}" \
    PORT=8080 \
    NODE_ENV=production \
    nohup node /app/wpp-gateway/dist/server.js >/proc/1/fd/1 2>/proc/1/fd/2 &
  i=0
  until curl -fsS http://127.0.0.1:8080/health >/dev/null 2>&1; do
    i=$((i + 1))
    if [ "$i" -ge 20 ]; then
      echo "[entrypoint] ⚠️ Gateway de WhatsApp não respondeu — o QR não vai aparecer."
      break
    fi
    sleep 0.5
  done
  if [ "$i" -lt 20 ]; then
    echo "[entrypoint] Gateway de WhatsApp no ar."
  fi
else
  echo "[entrypoint] Gateway de WhatsApp ausente na imagem."
fi

echo "[entrypoint] Iniciando servidor Next.js..."
exec node server.js
