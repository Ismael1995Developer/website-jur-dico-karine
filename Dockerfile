# Dockerfile otimizado para Next.js
FROM node:24-alpine AS base

# Instalar dependências apenas quando necessário
FROM base AS deps
# Verificar https://github.com/nodejs/docker-node para versão do Node
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Copiar arquivos de dependências
COPY package.json package-lock.json* ./

# Configurar npm para melhor performance
RUN npm config set fetch-retries 3 && \
    npm config set fetch-retry-mintimeout 20000 && \
    npm config set fetch-retry-maxtimeout 120000 && \
    npm config set maxsockets 1

# Instalar dependências com cache otimizado
RUN npm ci --prefer-offline --no-audit --maxsockets=1 --loglevel=error || \
    (echo "Primeira tentativa falhou, limpando cache..." && \
     npm cache clean --force && \
     npm ci --prefer-offline --no-audit --maxsockets=1 --loglevel=error)

# Gateway de WhatsApp (Baileys). Processo separado, no mesmo container.
FROM base AS gateway
RUN apk add --no-cache python3 make g++
WORKDIR /gateway
COPY services/wpp-gateway/package.json services/wpp-gateway/package-lock.json ./
RUN npm ci --prefer-offline --no-audit --loglevel=error
COPY services/wpp-gateway/tsconfig.json services/wpp-gateway/tsconfig.build.json ./
COPY services/wpp-gateway/src ./src
RUN npm run build && npm prune --omit=dev

# Rebuild do código fonte apenas quando necessário
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Desabilitar telemetria do Next.js durante build
ENV NEXT_TELEMETRY_DISABLED 1

# Build args para variáveis NEXT_PUBLIC_* (precisam existir no build do Next)
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

# Gerar o Prisma Client (inclui engine musl p/ Alpine via binaryTargets)
RUN npx prisma generate

# Build da aplicação com standalone
RUN npm run build

# Imagem de produção, copiar todos os arquivos e executar next
FROM base AS runner
WORKDIR /app

ENV NODE_ENV production
ENV NEXT_TELEMETRY_DISABLED 1

# curl: usado pelo docker-entrypoint.sh para purgar o cache do Cloudflare no boot
RUN apk add --no-cache curl ffmpeg

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Copiar arquivos necessários
COPY --from=builder /app/public ./public

# Copiar arquivos standalone (server.js + node_modules rastreado)
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# --- node_modules completo (Prisma CLI + deps do @prisma/config) ---
# O `output: standalone` do Next só rastreia o que a APP importa, não o
# `prisma migrate deploy` (CLI). As deps do @prisma/config (Prisma 6) —
# c12, deepmerge-ts, effect, empathic e suas transitivas — nunca entram no
# trace, então copiar pacote a pacote virava "whack-a-mole" (effect →
# empathic → c12 → ...). Copiamos o node_modules INTEIRO do builder, que já
# tem todas as deps + o Prisma Client gerado (`prisma generate` rodou lá).
# Sobrescreve o node_modules enxuto do standalone (que é um subconjunto).
COPY --from=builder --chown=nextjs:nodejs /app/node_modules ./node_modules
# Só o que o runtime usa: schema + migrations (migrate deploy) e os JSON lidos
# pelo init-db. Seeds .ts, data-fixes e utilitários de dev ficam de fora
# (SEC-03: a imagem não leva scripts que não precisa).
# Prisma 7: a URL do banco e o caminho do schema/migrations vêm do
# prisma.config.ts (não há mais `url` no schema); sem ele o migrate deploy falha.
COPY --from=builder --chown=nextjs:nodejs /app/prisma.config.ts ./prisma.config.ts
COPY --from=builder --chown=nextjs:nodejs /app/prisma/schema.prisma ./prisma/schema.prisma
COPY --from=builder --chown=nextjs:nodejs /app/prisma/migrations ./prisma/migrations
COPY --from=builder --chown=nextjs:nodejs /app/prisma/seed-posts.json /app/prisma/seed-document-templates.json /app/prisma/seed-system-options.json ./prisma/
# Script de inicialização de dados (admin + posts)
COPY --from=builder --chown=nextjs:nodejs /app/scripts/init-db.js ./scripts/init-db.js
# Entrypoint
COPY --from=builder --chown=nextjs:nodejs /app/docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x ./docker-entrypoint.sh

# Diretório de uploads (montado como volume em produção)
RUN mkdir -p /app/public/uploads \
    && chown -R nextjs:nodejs /app/public/uploads

# Diretório PRIVADO dos arquivos da importação/exportação em massa (montado
# como volume em produção — ver IMPORT_STORAGE_DIR/karine_import_files no
# docker-compose.yml). Sem isso, o processo roda como usuário não-root
# (nextjs) e não tem permissão para criar essa pasta em runtime, já que
# /app pertence ao root — mesmo motivo do bloco de public/uploads acima.
RUN mkdir -p /app/var/imports /app/var/wpp-sessions \
    && chown -R nextjs:nodejs /app/var/imports /app/var/wpp-sessions

# Gateway compilado. O entrypoint sobe este processo antes do Next.
COPY --from=gateway --chown=nextjs:nodejs /gateway/package.json /app/wpp-gateway/package.json
COPY --from=gateway --chown=nextjs:nodejs /gateway/node_modules /app/wpp-gateway/node_modules
COPY --from=gateway --chown=nextjs:nodejs /gateway/dist /app/wpp-gateway/dist

USER nextjs

EXPOSE 3000

ENV PORT 3000
ENV HOSTNAME "0.0.0.0"
# DATABASE_URL (PostgreSQL) é fornecido pelo docker-compose em runtime.

# migrate deploy + seed + start
CMD ["./docker-entrypoint.sh"]
