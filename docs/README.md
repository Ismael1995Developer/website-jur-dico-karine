# Documentacao Atual

Este diretorio contem os documentos ativos do projeto.

## Banco de Dados SQL (MySQL)

Schema inicial:

- `database/sql/001_initial_schema.sql`

Execucao local:

1. Crie um banco MySQL 8+.
2. Execute o script SQL:
   - `mysql -u <usuario> -p <banco> < database/sql/001_initial_schema.sql`
3. Configure `MYSQL_URL` no ambiente da aplicacao.

## Autenticacao Interna (NextAuth)

Rotas e paginas:

- `/login` (login/cadastro interno)
- `/api/auth/[...nextauth]` (Auth.js / NextAuth)
- `/painel/*` (area protegida para usuarios aprovados)

Fluxo:

1. Usuario cadastra (status inicial `pending`).
2. Admin aprova em `/painel/usuarios`.
3. Acesso ao painel liberado apenas para status `approved`.

## Variaveis de Ambiente (Producao)

### Core App

- `MYSQL_URL` (obrigatoria para persistencia SQL)
- `NEXTAUTH_SECRET` (obrigatoria para sessao segura)
- `NEXTAUTH_URL` (URL publica da aplicacao)
- `INTERNAL_AUTH_ADMIN_EMAILS` (lista separada por virgula para bootstrap de admins auto-aprovados)

Admin global padrao (fallback no cadastro interno):

- `ismael1995internacional@gmail.com`

### OAuth Providers

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `MICROSOFT_CLIENT_ID`
- `MICROSOFT_CLIENT_SECRET`
- `MICROSOFT_TENANT_ID` (opcional, default: `common`)

### SMTP / Alertas

- `SMTP_HOST`
- `SMTP_PORT`
- `SMTP_SECURE` (`true`/`false`)
- `SMTP_USER`
- `SMTP_PASSWORD` (ou `SMTP_PASS`)
- `SMTP_FROM_EMAIL` (opcional; fallback para `SMTP_USER`)

### Tracking e Integracoes

- `BEHAVIOR_SYNC_ENABLED` (`false` desativa sync)
- `ERP_API_URL` (opcional, sincronizacao paralela ERP)
- `ERP_API_KEY` (opcional, auth da sincronizacao ERP)
- `BOT_ALERT_EMAIL_TO` (opcional, default `ismael1995internacional@gmail.com`)
- `BOT_ALERT_THRESHOLD_PER_DAY` (opcional, default `5`)

## Seguranca aplicada

- Middleware com verificacao de usuario autenticado e aprovado para rotas privadas.
- Controle de acesso admin para modulo de aprovacao.
- Rate limit em login credentials e cadastro interno.
- Honeypot no cadastro para reduzir bots basicos.
- Sessao JWT com cookies seguros em producao.
- Validacao de payloads com Zod nas APIs novas.

## Bootstrap de admin (manual)

Para criar/atualizar um admin global via terminal:

- `npm run admin:bootstrap -- --email ismael1995internacional@gmail.com --password Brasil123 --name "Ismael Admin"`

Observacao:

- Em producao, troque a senha inicial imediatamente apos o primeiro login.

## Documentos adicionais

- `PLANO_EVOLUCAO_LAYOUT_TRACKING.md`
- `DEBUG_BEHAVIOR_TRACKING.md`
- `ENV_SETUP_BLOG_E_PAINEL.md`

## Historico

Documentacao anterior:

- `docs/antiga/`
