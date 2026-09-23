# CATÁLOGO OPEN SOURCE — LegisPro

> Fase 1 (pesquisa obrigatória). **Nada foi instalado, baixado ou copiado.** Licenças classificadas a partir de conhecimento consolidado de cada projeto (todas são bibliotecas amplamente conhecidas e estáveis quanto ao modelo de licença) — antes de instalar qualquer uma, confirmar a licença vigente na página oficial/`LICENSE` do repositório no momento da instalação, porque licença pode mudar de versão para versão (ex.: casos históricos como Elastic/MongoDB relicenciando).

Legenda de recomendação: **APROVADO** · **APROVADO COM ADAPTAÇÃO** · **POC NECESSÁRIA** · **REVISÃO DE LICENÇA NECESSÁRIA** · **NÃO USAR**.

## 1. Multi-tenancy

| Projeto                                       | Licença | Uso comercial | Recomendação                  | Nota                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --------------------------------------------- | ------- | ------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| (nenhum candidato de biblioteca — ver abaixo) | —       | —             | **NÃO USAR framework pronto** | Multi-tenancy neste projeto é resolvido por convenção de código (`tenantId` explícito, ver `MODELO_DE_DADOS_SAAS.md`), não por uma lib. Frameworks de multi-tenancy para Prisma existem (ex.: extensões da comunidade) mas acoplam a extensão do Client de um jeito que a própria auditoria comparativa já identificou como padrão de risco (injeção "cega" de tenantId) — reforça a decisão de não adotar nenhum aqui. |

## 2. RBAC

| Projeto              | Categoria                       | Licença    | Uso comercial | Recomendação                                                                                                                                                                                   |
| -------------------- | ------------------------------- | ---------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CASL                 | Autorização isomórfica (regras) | MIT        | Sim           | **NÃO USAR** — o motor próprio (`src/lib/permissions/**`) já é mais específico ao domínio jurídico (escopo SELF/ASSIGNED/DEPARTMENT/ALL) e testado; trocar regrediria funcionalidade sem ganho |
| Casbin (node-casbin) | Modelo ACL/RBAC/ABAC genérico   | Apache-2.0 | Sim           | **NÃO USAR** — mesmo motivo acima                                                                                                                                                              |

**Conclusão da categoria**: manter o motor próprio. Ele já é superior ao que o próprio projeto de referência oferecia (`docs/AUDITORIA_COMPARATIVA_SAAS_JURIDICO.md`, seção 31) e mudar de motor no meio da Fase 2/3 seria retrabalho sem necessidade comprovada.

## 3. Feature flags / Entitlements

| Projeto                                     | Licença                                      | Uso comercial         | Recomendação       | Nota                                                                                                                                                                                                                                             |
| ------------------------------------------- | -------------------------------------------- | --------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Unleash (open-core)                         | Apache-2.0 (núcleo) / comercial (Enterprise) | Sim, na edição Apache | **POC NECESSÁRIA** | Resolve feature flag genérico, não entitlement de billing por tenant — o modelo `TenantEntitlement` proposto é mais simples e já cobre o caso de uso; avaliar Unleash só se o produto crescer para dezenas de flags operacionais além de billing |
| Implementação própria (`TenantEntitlement`) | —                                            | —                     | **APROVADO**       | Ver `RBAC_E_ENTITLEMENTS.md`                                                                                                                                                                                                                     |

## 4. Mercado Pago / billing

| Projeto                          | Licença | Uso comercial | Recomendação                                                                       |
| -------------------------------- | ------- | ------------- | ---------------------------------------------------------------------------------- |
| `mercadopago` (SDK Node oficial) | MIT     | Sim           | **APROVADO** — é o SDK oficial do provedor já escolhido, sem alternativa a avaliar |

## 5. Google Drive

| Projeto                                   | Licença    | Uso comercial | Recomendação                                                                                                                                        |
| ----------------------------------------- | ---------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `googleapis` (Google APIs Node.js client) | Apache-2.0 | Sim           | **APROVADO** — mesma família de SDK já usada para Google Calendar neste projeto (`src/lib/integracoes/google.ts`), reaproveita o mesmo padrão OAuth |

## 6. Upload/storage

| Projeto                                   | Licença    | Uso comercial | Recomendação                                                                                                                                         |
| ----------------------------------------- | ---------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sharp`                                   | Apache-2.0 | Sim           | **APROVADO** — já mapeado como candidato pela auditoria comparativa (instalado e não usado no projeto de referência); otimização de imagem de upload |
| `multer` (se migrar de App Router nativo) | MIT        | Sim           | **NÃO NECESSÁRIO** — Route Handlers já tratam `FormData` nativamente, sem precisar de Multer                                                         |
| `file-type` (detecção de magic bytes)     | MIT        | Sim           | **APROVADO** — resolve diretamente o risco já catalogado ("upload aceita MIME declarado pelo cliente, sem checar magic bytes")                       |

## 7. 2FA/TOTP

| Projeto                                        | Licença | Uso comercial | Recomendação                                                                                                                                       |
| ---------------------------------------------- | ------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `speakeasy`                                    | MIT     | Sim           | **APROVADO** — já mapeado pela auditoria comparativa (instalado e nunca implementado no projeto de referência); reimplementação própria, não cópia |
| `otplib` (alternativa mais mantida ativamente) | MIT     | Sim           | **APROVADO COM ADAPTAÇÃO** — avaliar contra `speakeasy` no momento da implementação (checar atividade recente de cada um)                          |
| `qrcode`                                       | MIT     | Sim           | **APROVADO** — geração do QR code de pareamento do TOTP                                                                                            |

## 8. Document editor

| Projeto                                          | Licença   | Uso comercial       | Recomendação                                                                                                                                                                             |
| ------------------------------------------------ | --------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TipTap (`@tiptap/*` core)                        | MIT       | Sim                 | **APROVADO** — mesma biblioteca já usada no projeto de referência para o editor de variáveis; núcleo é MIT                                                                               |
| TipTap Pro (extensões colaborativas/comentários) | Comercial | Requer licença paga | **REVISÃO DE LICENÇA NECESSÁRIA** — só o núcleo é livre; extensões Pro (ex.: colaboração em tempo real) têm licença comercial própria, avaliar se são necessárias antes de assumir custo |
| Slate.js (alternativa)                           | MIT       | Sim                 | **POC NECESSÁRIA** — mais baixo nível que TipTap, exigiria mais trabalho de integração                                                                                                   |

## 9. PDF generation

| Projeto                                                   | Licença    | Uso comercial | Recomendação                                                                                                                                                                                                                                   |
| --------------------------------------------------------- | ---------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pdf-lib`                                                 | MIT        | Sim           | **APROVADO** — gera/edita PDF com texto pesquisável no servidor, resolve a lacuna que os DOIS projetos comparados têm hoje (ambos rasterizam HTML→imagem)                                                                                      |
| `pdfkit`                                                  | MIT        | Sim           | **APROVADO COM ADAPTAÇÃO** — alternativa a `pdf-lib`, mais focado em geração do zero (bom para documentos sem template visual complexo); escolher um dos dois, não os dois                                                                     |
| `puppeteer`/`playwright` (HTML→PDF via Chromium headless) | Apache-2.0 | Sim           | **POC NECESSÁRIA** — produz PDF com texto pesquisável a partir de HTML/CSS real (melhor fidelidade visual que `pdf-lib` para layouts complexos), mas adiciona um binário de browser pesado ao runtime — avaliar custo de infra antes de adotar |

## 10. DOCX generation

| Projeto                | Licença | Uso comercial | Recomendação                                                              |
| ---------------------- | ------- | ------------- | ------------------------------------------------------------------------- |
| `docx` (dolanmiu/docx) | MIT     | Sim           | **APROVADO** — geração de `.docx` editável a partir de dados estruturados |

## 11. Signature workflows

| Projeto                                                               | Categoria                            | Licença/modelo                         | Recomendação                                                                                                                                                                                                   |
| --------------------------------------------------------------------- | ------------------------------------ | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clicksign, ZapSign, DocuSign, Autentique                              | SaaS de assinatura (não open source) | Comercial, cobrado por transação/plano | **POC NECESSÁRIA** (Fase 11) — comparar preço/API/webhook/SLA/LGPD/certificação antes de integrar o primeiro provedor; nenhuma biblioteca open source substitui a validade jurídica de um provedor certificado |
| `node-forge` (criptografia, uso interno futuro em assinatura própria) | BSD-3-Clause / GPL-2.0 (dual)        | Sim (via BSD)                          | **REVISÃO DE LICENÇA NECESSÁRIA** — confirmar qual licença está ativa na versão instalada antes de usar, projeto é dual-licenciado                                                                             |

## 12. Event bus

| Projeto                                             | Licença              | Uso comercial | Recomendação                                                                                                                                          |
| --------------------------------------------------- | -------------------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mitt` / `eventemitter3` (event emitter in-process) | MIT                  | Sim           | **APROVADO** — suficiente para o `LegalEventBus` in-process proposto (`ARQUITETURA_LEGISPRO.md`), sem necessidade de infraestrutura distribuída agora |
| Kafka, RabbitMQ                                     | Apache-2.0 / MPL-2.0 | Sim           | **NÃO USAR (por ora)** — decisão explícita desta fase de não introduzir broker distribuído sem necessidade comprovada                                 |

## 13. Workflow automation

| Projeto                                     | Licença | Uso comercial | Recomendação                                                                                                                                                                             |
| ------------------------------------------- | ------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Temporal (self-hosted)                      | MIT     | Sim           | **POC NECESSÁRIA** — só se a Fase 8 (automações de CRM) crescer para workflows de múltiplas etapas com estado persistente; para o escopo atual (evento→condição→ação simples) é overkill |
| Implementação própria sobre `LegalEventBus` | —       | —             | **APROVADO** — suficiente para a automação configurável descrita na Fase 8 do `PLANO_MESTRE_LEGISPRO.md`                                                                                 |

## 14. Audit logs

| Projeto                                            | Licença | Uso comercial | Recomendação                                                                                                                                |
| -------------------------------------------------- | ------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Implementação própria (`AuditLog` + `recordAudit`) | —       | —             | **APROVADO** — já existe, testado, e é o padrão certo (grava dentro da mesma transação da mutação, conforme corrigido na Fase 2 desta base) |

## 15. Timeline/activity feed

| Projeto                                     | Licença | Uso comercial | Recomendação                                                                                                               |
| ------------------------------------------- | ------- | ------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Implementação própria sobre `LegalEventBus` | —       | —             | **APROVADO** — a Timeline Jurídica (Fase 7) é um consumidor natural dos eventos já desenhados em `ARQUITETURA_LEGISPRO.md` |

## 16. React Query

| Projeto                 | Licença | Uso comercial | Recomendação                                                                                                                                                                                                         |
| ----------------------- | ------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@tanstack/react-query` | MIT     | Sim           | **APROVADO** — já mapeado pela auditoria comparativa (instalado e subusado no projeto de referência); resolve cache/consistência de dados no painel, sem dependência de código do projeto de referência (é só a lib) |

## 17. Tables

| Projeto                 | Licença | Uso comercial | Recomendação                                                                                                                              |
| ----------------------- | ------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `@tanstack/react-table` | MIT     | Sim           | **APROVADO COM ADAPTAÇÃO** — condicional ao volume de linhas justificar (não adotar só porque existe; hoje as tabelas por tela funcionam) |

## 18. Logging

| Projeto   | Licença | Uso comercial | Recomendação                                                                                                                                                                      |
| --------- | ------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pino`    | MIT     | Sim           | **APROVADO** — logging estruturado JSON, alta performance, boa integração com Next.js/Node                                                                                        |
| `winston` | MIT     | Sim           | **APROVADO COM ADAPTAÇÃO** — alternativa já mapeada pela auditoria comparativa; `pino` tende a ter menor overhead, mas `winston` tem API mais familiar — decidir na implementação |

## 19. Background jobs

| Projeto                                                   | Licença | Uso comercial | Recomendação                                                                                                                                                                                                                        |
| --------------------------------------------------------- | ------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BullMQ                                                    | MIT     | Sim           | **POC NECESSÁRIA** — precisa de Redis; só adotar quando existir uma tarefa genuinamente pesada/assíncrona (ex.: geração de PDF em lote, sync de captura de processos em Fase 6) — nenhum dos dois sistemas comparados tem isso hoje |
| `pg-boss` (fila sobre o próprio Postgres, sem Redis novo) | MIT     | Sim           | **APROVADO COM ADAPTAÇÃO** — evita introduzir Redis só para filas; boa opção inicial dado que o projeto já depende de Postgres                                                                                                      |

## 20. Observability

| Projeto                            | Licença                                | Uso comercial                                   | Recomendação                                                                                                                                |
| ---------------------------------- | -------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Sentry SDK (`@sentry/nextjs`)      | MIT (SDK) / serviço comercial (hosted) | SDK sim; plano hosted é pago acima do free tier | **APROVADO COM ADAPTAÇÃO** — SDK é MIT, mas o produto de coleta é SaaS comercial (tem free tier); avaliar custo no volume de erros esperado |
| OpenTelemetry (`@opentelemetry/*`) | Apache-2.0                             | Sim                                             | **POC NECESSÁRIA** — mais investimento de setup; considerar quando houver múltiplos serviços a correlacionar (hoje é um monólito)           |

## 21. Roadmap/changelog UI

| Projeto                                          | Licença | Uso comercial | Recomendação                                                                                                         |
| ------------------------------------------------ | ------- | ------------- | -------------------------------------------------------------------------------------------------------------------- |
| Implementação própria (aba "Melhorias", Fase 22) | —       | —             | **APROVADO** — requisito é simples (status + descrição + filtro por plano/add-on); não justifica dependência externa |

## 22. Notification center

| Projeto                                      | Licença    | Uso comercial | Recomendação                                                                                                                                                                                          |
| -------------------------------------------- | ---------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Novu (self-hosted)                           | MIT (core) | Sim           | **POC NECESSÁRIA** — resolve orquestração multi-canal (e-mail/in-app/push); avaliar só se o volume de notificações justificar não construir em cima do `EntityReminder`/`LegalEventBus` já existentes |
| Implementação própria sobre `EntityReminder` | —          | —             | **APROVADO** — já existe uma central funcional (sino), suficiente para o MVP da Fase 19                                                                                                               |

## 23. Search

| Projeto                                                 | Licença | Uso comercial | Recomendação                                                                                                               |
| ------------------------------------------------------- | ------- | ------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Busca via `ILIKE`/índice Postgres (já é o padrão atual) | —       | —             | **APROVADO** — suficiente para o volume de um escritório/poucos tenants iniciais                                           |
| Meilisearch (self-hosted)                               | MIT     | Sim           | **POC NECESSÁRIA** — só se a "busca global" da Fase 19 precisar de relevância/fuzzy matching melhor do que `ILIKE` entrega |

## 24. Full-text search

| Projeto                              | Licença                                     | Uso comercial | Recomendação                                                                                                                          |
| ------------------------------------ | ------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Postgres `tsvector`/`tsquery` nativo | PostgreSQL License (permissiva, estilo MIT) | Sim           | **APROVADO** — já é o banco em uso, zero dependência nova, suficiente para o escopo de busca de cliente/processo/documento da Fase 19 |

## 25. CRM components

| Projeto                                          | Licença | Uso comercial | Recomendação                                                                                                                                                        |
| ------------------------------------------------ | ------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Implementação própria (scoring/CRM já existente) | —       | —             | **APROVADO** — já mais avançado em atribuição de marketing (UTM/Meta CAPI) do que o projeto de referência (`docs/AUDITORIA_COMPARATIVA_SAAS_JURIDICO.md`, seção 24) |

## 26. Kanban

| Projeto                  | Licença | Uso comercial | Recomendação                                                                                                                                |
| ------------------------ | ------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `@dnd-kit/*` (já em uso) | MIT     | Sim           | **APROVADO** — manter; já resolve o Kanban de ações jurídicas sem a duplicação que o projeto de referência tem (5 implementações separadas) |

## 27. Calendar

| Projeto                          | Licença | Uso comercial | Recomendação                                                                                                              |
| -------------------------------- | ------- | ------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `react-big-calendar` (já em uso) | MIT     | Sim           | **APROVADO** — manter; já ausente no projeto de referência, ponto forte já registrado (seção 22 da auditoria comparativa) |

## 28. Document management

| Projeto                                                                                        | Licença | Uso comercial | Recomendação                                                                                                                                             |
| ---------------------------------------------------------------------------------------------- | ------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Implementação própria (`DocumentTemplate`/`GeneratedDocument`) + `GoogleDriveStorage` proposto | —       | —             | **APROVADO** — combinação de modelagem própria + storage delegado ao Drive do tenant, sem necessidade de DMS de terceiros para o volume de um escritório |

## Resumo — candidatos aprovados para avaliação de instalação (ordem sugerida, menor risco/maior retorno primeiro)

1. `speakeasy`/`otplib` + `qrcode` (2FA) — Fase 0/estabilização, ganho de segurança imediato.
2. `file-type` — fecha um risco de segurança já catalogado (magic bytes).
3. `@tanstack/react-query` — melhoria de consistência de dados, baixo risco de regressão.
4. `pdf-lib` (ou `pdfkit`) — Fase 10, PDF jurídico pesquisável.
5. `googleapis` — Fase 5, Google Drive (reaproveita padrão OAuth já validado).
6. `mercadopago` — Fase 4, quando o billing for implementado.
7. `pino` ou `winston` — observabilidade, quando houver volume de produção multi-tenant.
8. `pg-boss` — quando existir a primeira tarefa assíncrona pesada real (captura de processos, Fase 6).

## Rejeitados/não recomendados nesta fase

CASL/Casbin (motor próprio é superior), Unleash (resolve problema diferente do necessário), Kafka/RabbitMQ (sem necessidade comprovada), Temporal (overkill para o escopo atual), Novu (implementação própria já cobre o MVP), Meilisearch (Postgres nativo é suficiente por ora), TipTap Pro (custo comercial não avaliado/necessário ainda), qualquer framework de multi-tenancy pronto para Prisma (risco de injeção cega já identificado na auditoria comparativa).
