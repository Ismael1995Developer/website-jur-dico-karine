# Makefile — atalhos de desenvolvimento (banco + app).
# Requer Docker Desktop rodando. Uso: make <alvo>  (ex.: make dev)

COMPOSE_DEV = docker compose -f docker-compose.dev.yml

.PHONY: help db-up db-down db-logs db-reset dev migrate migrate-deploy \
        generate studio seed seed-rbac seed-master seed-local-tenant build lint format \
        format-check typecheck test verify check ship

help:
	@echo Alvos disponiveis:
	@echo   make dev            - sobe o Postgres e roda o Next dev
	@echo   make db-up          - sobe o Postgres de dev
	@echo   make db-down        - para o Postgres de dev
	@echo   make db-logs        - logs do Postgres
	@echo   make migrate        - cria/aplica migration de dev
	@echo   make migrate-deploy - aplica migrations pendentes
	@echo   make generate       - prisma generate
	@echo   make seed           - popula admin + posts
	@echo   make seed-rbac      - semeia cargos/permissoes/departamentos
	@echo   make seed-master    - cria/atualiza o usuario MASTER local (LOCAL_MASTER_*)
	@echo   make seed-local-tenant - garante o tenant legado karine no banco LOCAL (so dev)
	@echo   make studio         - abre o Prisma Studio
	@echo   make db-reset       - RESETA o banco de dev, apaga TUDO
	@echo   make verify         - lint + typecheck + build
	@echo   make check          - formatacao + tipos + lint + testes + build, tudo num so comando
	@echo   make ship           - roda "check" e, se passar, commita (pede a mensagem) e sobe pro GitHub

db-up:
	$(COMPOSE_DEV) up -d

db-down:
	$(COMPOSE_DEV) down

db-logs:
	$(COMPOSE_DEV) logs -f postgres

dev: db-up
	npm run dev

migrate:
	npx prisma migrate dev

migrate-deploy:
	npx prisma migrate deploy

generate:
	npx prisma generate

seed:
	node scripts/init-db.js

seed-rbac:
	npx tsx prisma/seed-rbac.ts

# Cria/atualiza o usuario MASTER local (Administrador, acesso total).
# Recusa rodar fora de localhost/NODE_ENV=production - ver prisma/seed-master.ts.
seed-master:
	npx tsx prisma/seed-master.ts

# Compatibilidade legada LOCAL: tenant "karine" + memberships + tenantId das
# linhas legadas. Recusa producao/banco nao-local - ver prisma/local-dev-tenant.ts.
seed-local-tenant:
	npx tsx prisma/seed-local-tenant.ts

studio:
	npx prisma studio

db-reset:
	npx prisma migrate reset

build:
	npm run build

lint:
	npm run lint

format:
	npm run format

format-check:
	npm run format:check

typecheck:
	npm run typecheck

test:
	npm run test

verify: lint typecheck build
	@echo OK

# Formatacao + tipos + lint + testes + build, tudo numa passada so. Continua
# mesmo se um passo falhar, pra reportar TODOS os problemas de uma vez; se
# algo falhar, o detalhe fica em validacao-erros.log (ver scripts/check-all.sh).
check:
	bash scripts/check-all.sh

# `make check` e, se passar, commita (pergunta a mensagem) e sobe pro
# GitHub. Se nao houver nada pra commitar mas houver commit local nao
# enviado, so envia. Ver scripts/ship.sh.
ship:
	bash scripts/ship.sh
