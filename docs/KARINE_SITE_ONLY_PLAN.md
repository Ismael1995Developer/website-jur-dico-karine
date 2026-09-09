# PLANO — Extração "Site-Only" da Karine

> Auditoria READ-ONLY. Nenhum arquivo foi removido, movido ou alterado por este documento. Ver seção 8 para o que este levantamento NÃO fez.

## 0. Contexto — por que este plano existe agora

O desenvolvimento do SaaS multi-tenant (LegisPro) passou a acontecer exclusivamente no repositório privado `Ismael1995Developer/legispro` (branch `feat/legispro-saas-foundation`), com fases numeradas (1.1 → 1.3B) documentadas em `legispro/docs/legispro/`. Este repositório (`website-jur-dico-karine`) é agora o **único** lugar onde o site institucional e a produção real da Dra. Karine devem ser mantidos.

**Achado relevante para este plano**: `website-juridico-karine` já contém uma implementação de multi-tenant substancial e testada — `src/lib/tenant/` tem `context.ts`, `mt1-cross-tenant.integration.test.ts`, `mt2-cross-tenant.integration.test.ts`, `financial-reports-cross-tenant.integration.test.ts`, `tenant-admin-real.integration.test.ts`, `tenant-isolation.integration.test.ts`; existe `src/app/api/auth/switch-tenant/route.ts` com um comentário citando "Fase 1.2S"; 68 arquivos em `src/` referenciam `tenantId`/`TenantMembership`/`resolveTenantContext`. Isso indica que o esforço de transformação em SaaS **começou neste repositório** antes de migrar para `legispro` como projeto dedicado — o código multi-tenant que ficou aqui é, hoje, **trabalho duplicado/superado** pelo que existe em `legispro`, não uma segunda fonte de verdade a manter sincronizada.

Existe também `docs/antiga/ESTRUTURA_WEBSITE_ERP.md` (pasta `antiga/` = já reconhecida como desatualizada) descrevendo uma visão histórica de "ERP como projeto Vercel separado, comunicando via API" — essa visão nunca foi implementada assim; o que existe hoje é um monólito Next.js único com `/painel` embutido no mesmo app do site.

## 1. O que precisa permanecer (site institucional)

| Categoria | Caminhos | Observação |
|---|---|---|
| **SITE_PUBLICO** | `src/app/page.tsx`, `src/app/servicos/**`, `src/app/quem-somos/`, `src/app/contato/`, `src/app/politicas/**`, `src/app/atuacao/**`, `src/app/direito-trabalhista/`, `src/app/alerta-de-golpes/`, `src/app/not-found.tsx`, `src/app/layout.tsx` | Páginas institucionais puras, sem dependência de Prisma além do formulário de contato/booking. |
| **BLOG** | `src/app/blog/**`, `src/lib/blog.ts`, `src/lib/mdx.ts`, `mdx-components.tsx` | Usa `Post`/`PostCategory` (Prisma) — modelo tenant-agnóstico, sem relação com `/painel`. |
| **AGENDAMENTO_PUBLICO** | `src/app/agendamento/` (se existir como página pública — confirmar), `src/app/api/website/booking/`, `src/app/api/website/availability/`, `src/app/api/website/bookings/`, `src/app/api/lawyers/route.ts`, `src/lib/booking/availability.ts`, `src/components/website/WebsiteBookings.tsx`, `src/components/booking/**` | Escreve em `Booking`/lê `User` (advogados agendáveis) — models compartilhados com o painel (ver seção 3). |
| **SEO** | `src/lib/seo-metadata.ts`, `src/lib/structured-data.ts`, `src/components/structured-data/**`, `src/components/SEO.tsx`, `src/components/PageMeta.tsx`, `next-sitemap.config.js`, `src/app/api/geolocation/`, `src/app/api/specializations/` | Sem dependência de dado do painel. |
| **ASSETS** | `public/**` (exceto uploads gerados em runtime), `src/components/Hero.tsx`, `Header.tsx`, `Footer.tsx`, `MobileMenu*.tsx`, `CookieBanner.tsx`, `CookieManager.tsx`, componentes de UI genéricos em `src/components/ui/` | Puramente apresentacional. |
| **CONTATO/CRM DE CAPTAÇÃO** | `src/app/api/contact/route.ts`, `src/app/api/crm/track/route.ts`, `src/lib/crm/{area-inference,bot-guard,scoring,source-classification}.ts` | Captação de lead pública — grava `Lead`, que o painel também lê (CRM interno). Ver seção 3. |
| **CRON PÚBLICO-ADJACENTE** | `src/app/api/cron/crm-retention/route.ts` | Faz `purgeOldLeads` sobre o mesmo `Lead` da captação pública — não deve ser removido junto com o painel sem decidir o que substitui a retenção de leads. |

## 2. O que poderá ser removido futuramente (ERP/painel/multi-tenant)

| Categoria | Caminhos | Volume aproximado |
|---|---|---|
| **PAINEL** | `src/app/painel/**` (exceto `login`, `trocar-senha` se o acesso for mantido por outro motivo), `src/components/painel/**` | 52 componentes |
| **INTERNAL_API** | `src/app/api/painel/**` | 118 rotas |
| **ERP** | `src/lib/acoes/`, `src/lib/acordos/`, `src/lib/agenda/`, `src/lib/atendimentos/`, `src/lib/clientes/`, `src/lib/contracts/`, `src/lib/dados/`, `src/lib/dashboard/`, `src/lib/djen/`, `src/lib/documentos/`, `src/lib/parceiros/`, `src/lib/partes/`, `src/lib/processos/`, `src/lib/reminders/`, `src/lib/rentabilidade/` | — |
| **FINANCEIRO** | `src/lib/financeiro/**` | — |
| **PROCESSOS** | `src/lib/processos/**`, `src/app/api/painel/processos/**` (já coberto acima) | — |
| **DOCUMENTOS** | `src/lib/documentos/**` | — |
| **USUARIOS/RBAC** | `src/lib/users/`, `src/lib/roles/`, `src/lib/permissions/`, `src/lib/departments/` | — |
| **MULTITENANT** | `src/lib/tenant/**` (todo — inclusive os testes de integração cross-tenant), `src/app/api/auth/switch-tenant/` | 68 arquivos referenciam `tenantId` no total |
| **CRM INTERNO (não a captação pública)** | `src/lib/crm/lead-repository.ts`, `src/lib/crm/retention.ts` (a PARTE que atende o painel — a chamada de `purgeOldLeads` pelo cron pode continuar mesmo sem painel) | — |
| **MARKETING/META** | `src/lib/marketing/**`, `src/lib/integracoes/**` (Google/Meta) | — |
| **ADMIN** | `src/app/login` + `src/app/painel/login` (avaliar se o login do painel é distinto do login do site) | — |

## 3. Dependências entre módulos (o que impede uma extração ingênua)

1. **Prisma schema único e compartilhado** — `prisma/schema.prisma` tem UM único `datasource`/client para site E painel. `Post` (blog), `Booking` (agendamento), `Lead` (CRM de captação) convivem no mesmo schema com `Client`, `Process`, `FinancialEntry`, `Role`, `TenantMembership` etc. Remover o painel não pode significar "apagar o schema inteiro" — exige uma migration que remova SÓ os models exclusivos do ERP, preservando `Post`/`Booking`/`Lead`/`User` (este último usado tanto para autores do blog quanto para advogados agendáveis).
2. **`User` é compartilhado** — autor de post do blog, advogado agendável (`bookable: true`), e conta do painel são o MESMO model `User`. Remover RBAC/painel sem decidir o que sobra de `User` quebra a autoria de posts e a lista de advogados do agendamento.
3. **`src/lib/auth.ts`** — usado pelo login do site (`/login`), pelo login do painel (`/painel/login`), pelas rotas `/api/website/bookings` (autenticação do cliente que agendou) e por TODA rota `/api/painel/**`. Não é splitável sem reescrever o fluxo de autenticação do site também.
4. **`src/lib/crm/*`** — `area-inference`/`bot-guard`/`scoring`/`source-classification` são usados pela captação PÚBLICA (`/api/crm/track`) mas o painel (`CrmList.tsx`/`CrmLeadDetail.tsx`) lê o MESMO `Lead` para gestão comercial. Remover o painel sem decidir o destino do `Lead` deixa leads sendo capturados sem ninguém olhar.
5. **`src/config/lawyer.ts`/`LAWYER_CONFIG`** — usado por `/api/lawyers` (público) e potencialmente por telas do painel — precisa auditoria linha a linha antes de qualquer split (não feita nesta fase, é READ-ONLY).
6. **`middleware.ts`** (75 linhas, não lido em detalhe nesta fase) — provavelmente aplica headers de cache/segurança a `/api/*` e `/painel/*` igualmente; precisa revisão antes de decidir se algo dele é exclusivo do painel.
7. **Multi-tenant (`src/lib/tenant/**`)** — o mais arriscado de todos: 68 arquivos tocam `tenantId`. Não se sabe, sem uma auditoria dedicada (fora do escopo desta fase, que é só classificação), se o schema/models tenant-aware daqui divergiram do schema de `legispro` a ponto de uma migration de remoção aqui poder ter efeitos colaterais inesperados em dado de produção real da Karine (que, pelo `AUDITORIA_TECNICA_SISTEMA.md` encontrado na busca, roda em produção HOJE).

## 4. Riscos

- **Alto — dado de produção real**: este repositório é a produção ATUAL da Karine (site + painel real, `docs/AUDITORIA_TECNICA_SISTEMA.md` já documenta achados de segurança em produção). Qualquer remoção precisa de backup completo (`prisma/schema.prisma` + dump real) ANTES de qualquer DDL.
- **Alto — `User` compartilhado**: uma migration ingênua que remova `Role`/`TenantMembership`/permissões pode quebrar login do próprio site (autor de blog) se a FK de `Post.authorId` depender de algo que a limpeza do RBAC remova.
- **Médio — `Lead`/CRM órfão**: se o painel for removido antes de decidir o que substitui a curadoria comercial de leads, a captação pública continua rodando mas ninguém mais vê os leads capturados — perda de funcionalidade de negócio silenciosa.
- **Médio — cron `crm-retention`**: depende de `purgeOldLeads`, hoje em `src/lib/crm/retention.ts` — se esse arquivo for classificado "ERP" e removido junto, a retenção de leads capturados pelo site também some.
- **Médio — achado de segurança já conhecido**: `src/app/api/lawyers/route.ts` expõe `User.email` sem autenticação (`docs/AUDITORIA_TECNICA_SISTEMA.md:817-856`) — pré-existente, não introduzido por este plano, mas relevante porque esta MESMA rota fica na categoria AGENDAMENTO_PUBLICO (deve permanecer) — vale corrigir o vazamento antes ou durante a extração, não depois.
- **Baixo-médio — `switch-tenant`/multi-tenant residual**: código morto ou semi-morto não é necessariamente inofensivo — se `resolveTenantContext` ainda for chamado em algum caminho ativo do painel real (produção), remover `src/lib/tenant/context.ts` sem mapear TODOS os call sites pode quebrar produção mesmo que o multi-tenant "não pareça" estar em uso pelo site.
- **Baixo — SEO/sitemap**: `next-sitemap.config.js` pode referenciar rotas do painel para exclusão — checar antes de remover para não gerar sitemap quebrado.

## 5. Ordem seguro de extração (proposta, NÃO executada nesta fase)

1. **Backup completo** do banco de produção da Karine (fora do escopo desta sessão — requer acesso operacional, ver `docs/BACKUP_E_RESTORE.md` se existir, ou o equivalente em `legispro/docs/legispro/BACKUP_E_RESTORE.md` como referência de estratégia).
2. **Auditoria de código morto do multi-tenant** — confirmar, rota por rota, se `src/lib/tenant/**` ainda é exercitado por algum fluxo real em produção ou se é seguro remover primeiro (menor risco, maior clareza) antes de tocar no resto do ERP.
3. **Decidir o destino do CRM de captação** (`Lead`) — ou mantém uma versão mínima de "ver leads" no site, ou aceita que a curadoria comercial passa a acontecer só dentro do `legispro` (quando a Karine virar tenant piloto lá).
4. **Extrair/remover módulos ERP sem dependência cruzada primeiro** (ex.: `financeiro`, `processos`, `documentos` — least connected to site) antes dos que têm FK direta em `User`/`Post`/`Booking`.
5. **Por último**: RBAC/`users`/`departments`/`roles`, já que `User` é o model mais compartilhado — só depois de confirmar que autoria de blog e advogados agendáveis não dependem de nada que será removido.
6. Em cada etapa: migration ADITIVA + período de convivência (coluna/tabela nullable, nunca DROP imediato) — mesma disciplina já usada em `legispro` (`docs/legispro/MODELO_DE_DADOS_SAAS.md`).

## 6. Testes necessários (antes de qualquer remoção real)

- Suíte completa (`npm test`) rodando hoje sem alteração, como baseline documentado (contagem atual não coletada nesta fase — só classificação, sem rodar a suíte por instrução explícita da tarefa).
- Testes E2E ou manuais do fluxo público completo: Home → Serviços → Agendamento → confirmação por e-mail (`/api/website/booking`) — precisa continuar funcionando 100% após qualquer remoção.
- Teste de autoria de blog (login de autor, criar/editar post) — para garantir que a limpeza de RBAC não quebra isso.
- Teste de captação de lead (`/api/crm/track`) ponta a ponta, incluindo o cron de retenção.
- Regressão de SEO: sitemap gerado sem 404 para rotas removidas.

## 7. Plano de rollback

- Nenhuma remoção deve acontecer fora de um branch dedicado (nunca direto em `main` nem em `karine-maintenance` sem PR).
- Cada etapa da seção 5 vira um commit/PR isolado, revertível independentemente.
- Migration de banco: sempre com backup validado ANTES (mesma regra de `legispro/docs/legispro/DEPLOY_E_ROLLBACK.md` seção 5) e SQL de rollback conhecido antes de aplicar para frente.
- Se algo quebrar em produção após um passo: reverter o commit/PR daquele passo específico primeiro; só reverter a migration de banco se o rollback de código sozinho não resolver.

## 8. O que esta fase NÃO fez

- Não removeu nenhum arquivo do painel/ERP/multi-tenant.
- Não rodou nenhuma migration.
- Não alterou o schema Prisma.
- Não rodou a suíte de testes (instrução explícita: rename/organização não precisa disso; este plano também não exigiu).
- Não confirmou 100% cada dependência linha a linha (ex.: `middleware.ts`, `LAWYER_CONFIG`) — é um mapeamento de alto nível suficiente para orientar uma fase de execução futura, não uma auditoria exaustiva arquivo-por-arquivo.
- Não decidiu se `src/lib/tenant/**` é seguro remover — apenas sinalizou como o maior risco a investigar primeiro.
