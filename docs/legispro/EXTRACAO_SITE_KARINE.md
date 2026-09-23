# EXTRAÇÃO DO SITE INSTITUCIONAL DA KARINE

> Fase 1E. Mapeamento apenas — nenhum arquivo foi movido, removido ou alterado nesta fase.

## 1. Por que separar

O SaaS LegisPro é o painel (`/painel`, 118 rotas de API). O site institucional (páginas públicas + blog) é conteúdo de marketing de UM escritório específico (a Karine) — não faz sentido acoplado ao produto que outros tenants vão usar. Hoje os dois vivem no mesmo app Next.js; a separação é estrutural, não urgente, e só deve acontecer depois que o painel estiver estável no novo modelo (ordem já registrada em `PLANO_MESTRE_LEGISPRO.md`, Fase 2).

## 2. Inventário de páginas públicas (fora de `/painel` e `/api`)

```
src/app/
  page.tsx                    → home
  agendamento/                → formulário de agendamento público
  alerta-de-golpes/
  atuacao/                    → páginas de área de atuação por cidade (SEO local)
  blog/                       → blog institucional (Post model)
  contato/
  direito-trabalhista/
  health/                     → healthcheck técnico (fica no SaaS, não é conteúdo institucional)
  login/                      → página de login antiga/legada — a atual é /painel/login (ver nota)
  politicas/
  quem-somos/
  servicos/
```

**Nota sobre `src/app/login/`**: existe uma rota `/login` na raiz, separada de `/painel/login` (a real, usada pelo sistema hoje). Antes de decidir o que fazer na extração, confirmar se `/login` ainda está em uso ou é resíduo de uma estrutura de rotas anterior (a auditoria técnica já registrou pistas de reorganização de rotas antigas em `next-sitemap.config.js`, que ainda exclui `/login`/`/dashboard/*` de uma estrutura que não existe mais).

## 3. Inventário de APIs públicas (não-painel)

```
src/app/api/auth/{login,logout,me}       → autenticação — usada tanto pelo site (login) quanto pelo painel; FICA no SaaS
src/app/api/contact                       → formulário de contato do site
src/app/api/crm/track                     → tracking de comportamento (CRM) — alimenta o Lead do painel; API pública, dado vai para o SaaS
src/app/api/cron/{agenda-reminders,crm-retention} → jobs — ficam no SaaS (operam sobre dados do painel)
src/app/api/geolocation
src/app/api/lawyers                       → lista pública de advogados para o formulário de agendamento
src/app/api/specializations
src/app/api/website/{availability,booking,bookings} → disponibilidade/agendamento público — grava Booking no banco do SaaS
```

**Achado importante**: várias "APIs públicas do site" (`crm/track`, `website/booking`, `website/availability`, `lawyers`) não são independentes do painel — elas ESCREVEM diretamente nas tabelas do ERP (`Lead`, `Booking`, `User.bookable`). Não são extraíveis para um projeto `karine-paulino-site` totalmente separado sem manter uma integração de API entre os dois projetos (o site precisa continuar falando com o banco/API do SaaS para agendamento e captação funcionarem). A extração é do FRONTEND institucional; o backend de captação continua no SaaS.

## 4. Assets e identidade visual

- `public/**` — imagens, `robots.txt`, `sitemap.xml` (gerado por `next-sitemap`, config em `next-sitemap.config.js`).
- Cores/tipografia do escritório: `tailwind.config.js` (vermelho vinho `#8b0000`, dourado `#d4af37`, fontes Lato/Lora/Nunito — conforme já registrado em `docs/AUDITORIA_COMPARATIVA_SAAS_JURIDICO.md`, seção 18).
- `src/config/lawyer.ts` (`LAWYER_CONFIG`) — nome, OAB, CNPJ, telefone, endereço, redes sociais. **Este arquivo é o ponto de acoplamento mais direto entre "identidade do site" e "identidade do tenant no SaaS"** — ver seção 6.
- `src/components/structured-data/**` — Schema.org (SEO) com dados do escritório hardcoded.

## 5. Dependências que o site NÃO deveria carregar se virar projeto próprio

Se `karine-paulino-site` sair como projeto separado, ele não precisa de: Prisma completo (50 models), motor de RBAC, repositories do painel inteiro. Precisa apenas de: as páginas institucionais, os componentes de UI compartilhados usados nelas, e um CLIENTE de API fino que fala com o SaaS (`fetch` para `/api/website/*`, `/api/contact`, `/api/crm/track`, `/api/lawyers`) — nunca acesso direto ao banco.

## 6. Rebranding — identidade do produto x identidade do tenant

116 arquivos (`grep -li karine`) referenciam "Karine" hoje, concentrados em:

| Área                                                                                                                                                     | Arquivos (aprox.) | Natureza                                                                                    |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------- |
| `src/components/**`                                                                                                                                      | 11+               | Textos institucionais, `LAWYER_CONFIG` importado                                            |
| `src/config/lawyer.ts`                                                                                                                                   | 1                 | **Fonte única** — deveria ser o ÚNICO lugar que muda ao trocar de tenant                    |
| `src/data/**`                                                                                                                                            | 4                 | Conteúdo de páginas de serviço/blog (institucional, específico da Karine)                   |
| `src/lib/documentos/**`                                                                                                                                  | 3                 | Provavelmente placeholders de modelo de documento referenciando o escritório                |
| `prisma/**`                                                                                                                                              | 3                 | Seeds (`seed-posts.json`, `seed-document-templates.json` — conteúdo de exemplo, não schema) |
| `src/lib/marketing/**`, `src/lib/email/**`, `src/lib/crm/**`, `src/lib/clientes/**`, `src/lib/agenda/**`, `src/lib/rentabilidade/**`, `src/lib/dados/**` | 1 cada            | Provavelmente e-mails/templates com nome do escritório hardcoded no assunto/corpo           |

**Regra de separação (Fase 1F):** produto = "LegisPro" (nome do sistema, marca, domínio); tenant = "Karine Paulino Advocacia" (dado configurável). Nenhuma referência a "Karine" deveria sobreviver no CORE do SaaS depois do rebranding — só no registro do tenant piloto (`Tenant.name`, `Tenant.branding`, `Tenant.contact`, propostos em `MODELO_DE_DADOS_SAAS.md`).

Passo a passo proposto (não executado nesta fase):

1. Migrar todo o conteúdo de `LAWYER_CONFIG` para o registro `Tenant` do banco (via seed do tenant piloto).
2. Trocar toda leitura direta de `LAWYER_CONFIG` (nos ~30-40 arquivos que hoje importam esse módulo) por uma leitura do tenant atual (resolvido a partir da sessão/subdomínio).
3. Só depois de (1)+(2) estarem completos e testados, renomear metadados de produto (título de páginas do painel, `package.json#name`, e-mails de sistema) de "adv-juridico-erp" para "LegisPro".
4. Nunca fazer os passos 1-3 num único commit — cada um é revisável e revertível independentemente.

## 7. Logo do produto LegisPro

Ver `PLANO_MESTRE_LEGISPRO.md` ("Logo: pendente de localizar") e a busca realizada nesta fase no projeto de referência `erp-juridico`: **NÃO ENCONTRADO** — os dois arquivos de logo existentes ali (`logo-tranparente-e-circular.webp`, `logoiconesite.webp`) são, na verdade, o MESMO logo da Karine Paulino Advocacia (escudo com balança, nome "Karine Paulino Advocacia" escrito no próprio arquivo), não uma identidade visual própria do produto "LegisPro". Conclusão: o produto LegisPro **nunca teve** uma marca visual própria — precisa ser criada do zero, não recuperada de um projeto anterior.

## 8. Ordem de migração proposta (quando autorizada)

```
1. Confirmar destino do site (karine-paulino-site) e stack (mesma Next.js/Tailwind,
   sem Prisma/painel).
2. Copiar páginas institucionais + componentes de UI compartilhados necessários.
3. Implementar o cliente de API fino (fetch para o SaaS, sem acesso a banco).
4. Validar SEO: sitemap, robots.txt, structured data, URLs preservadas (sem
   quebrar links já indexados pelo Google).
5. Validar formulários: contato, agendamento, tracking do CRM continuam
   escrevendo no SaaS corretamente.
6. Só então (opcional, fase separada) remover as páginas institucionais deste
   repositório — nunca antes do novo projeto estar validado em produção.
```
