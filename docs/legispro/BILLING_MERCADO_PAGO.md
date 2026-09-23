# BILLING — LeadForge + Mercado Pago

> Fase 1J. Decisão de produto já definitiva (Mercado Pago, não Stripe — `PLANO_MESTRE_LEGISPRO.md`). Este documento cobre o que foi possível analisar nesta sessão e o que fica pendente por falta de acesso ao projeto de referência.

## 1. Projeto de billing LeadForge — LOCALIZADO na Fase 1.1

Correção do que estava registrado antes ("NÃO LOCALIZADO"): o código real da "LeadForge Digital" está no projeto irmão `C:\Users\CLIENTE\Desktop\Skills\Projetos\personal-portfolio` — nome de pasta/`package.json` enganoso, não continha "leadforge" no nome, por isso a busca textual original não achou. É um SaaS multi-tenant real, em produção, com integração Mercado Pago funcionando (`src/lib/pagamentos/**`, `src/app/api/pagamentos/webhook/route.ts`). Achado relevante além do billing: o próprio padrão `Tenant`/`TenantMembership` usado em `prisma/schema.prisma` desta Fase 1.1 veio de lá (ver `MODELO_DE_DADOS_SAAS.md`, "ATUALIZAÇÃO — Fase 1.1").

## 2. O que foi confirmado (lendo o código real, não mais suposição)

- **SDK**: `mercadopago` (npm oficial) `^3.2.0` + `@mercadopago/sdk-react` `^1.0.7` (Payment Brick — formulário de cartão/Pix/boleto no client).
- **Arquitetura**: interface `PaymentGateway` provider-agnóstica (`src/lib/pagamentos/types.ts`) — `createPayment`/`getPayment`/`cancelPayment`, implementada por `mercadoPagoGateway` (`mercadopago.ts`) e reexportada por um único ponto de entrada (`index.ts`, `export const gateway: PaymentGateway = mercadoPagoGateway`). Trocar de provedor no futuro = mudar 1 linha; nenhuma rota/UI importa o SDK do MP diretamente.
- **`CreatePaymentInput`/`PaymentResult`** (tipos completos, reaproveitáveis quase 1:1 no LegisPro): cobrem cartão (token, parcelas, 3DS challenge), Pix (QR code + copia-e-cola) e boleto (dados do pagador obrigatórios pela API Orders do MP) num único contrato normalizado — `PaymentStatus` já mapeia os 8 status do MP para um enum estável independente do provedor.
- **`tenantId` já existe no contrato de pagamento de lá**: `CreatePaymentInput.tenantId?: string`, com o comentário original "Contexto financeiro resolvido no servidor. Nunca vem do checkout público quando o pagamento está vinculado a uma Invoice." — confirma duas decisões já tomadas nesta Fase 1.1: `tenantId` como `String` (não `Int`), e a regra de nunca aceitar `tenantId` do cliente (ver `MULTITENANCY_SECURITY.md`).
- **Idempotência de criação**: `CreatePaymentInput.idempotencyKey?: string` — "chave estável da tentativa de negócio"; o gateway só gera uma chave aleatória para checkouts legados que não fornecem o campo.
- **Idempotência de persistência**: `prisma.payment.upsert({ where: { externalId: result.externalId }, ... })` — nunca `create` cego; reconsulta/reprocessamento do mesmo pagamento nunca duplica linha.
- **Webhook**: `POST /api/pagamentos/webhook` valida a assinatura via `verifyMercadoPagoWebhook(...)` antes de processar qualquer payload — confirma o desenho da seção 4 abaixo (que já havia sido proposto por precaução, mesmo sem o projeto localizado, e bateu com o real).
- **Statement descriptor**: fixo em `"LEADFORGE"` (9 caracteres) — `mpStatementDescriptor()`, com comentário registrando que o MP aceita até um limite de caracteres testado em produção ("LEADFORGEDIGITAL", 16 chars, também passa, mas foi encurtado por margem de segurança). Para o LegisPro, cada tenant provavelmente precisa do PRÓPRIO descriptor (o extrato do cartão do cliente final do escritório deveria mostrar o nome do escritório ou "LEGISPRO", não "LEADFORGE") — **decisão de produto pendente**, não técnica.
- **Testes**: existe suíte de teste do webhook (`route.test.ts`) — referência direta de como testar o fluxo quando o LegisPro implementar o próprio.

## 2.1 O que ainda não dá para confirmar sem decisão de produto

- Se o LegisPro reaproveita `src/lib/pagamentos/**` como pacote/módulo compartilhado entre os dois produtos (LeadForge e LegisPro são produtos comerciais distintos da mesma empresa — extrair um pacote interno é uma decisão de arquitetura de monorepo/workspace, fora do escopo desta fase) ou reimplementa localmente copiando o padrão (mais simples de isolar, duplica código).
- Modelagem exata de `Subscription`/`Plan`/`Invoice` do lado LeadForge (não lida em detalhe nesta fase — o foco foi o gateway de pagamento avulso, que é a peça comum a qualquer modelo de cobrança recorrente ou não).

## 3. Arquitetura de integração Mercado Pago (proposta, independente de reaproveitamento)

Mercado Pago oferece dois mecanismos relevantes para SaaS por assinatura:

| Mecanismo                                      | Uso no LegisPro                                                                          |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------- |
| **Preapproval (assinatura recorrente nativa)** | Cobrança do plano mensal — o cliente autoriza uma vez, MP cobra automaticamente todo mês |
| **Payment avulso**                             | Add-ons pontuais, créditos de IA (compra avulsa), upgrade com cobrança pro-rata          |

```prisma
/// Assinatura do tenant no Mercado Pago (espelha o preapproval de lá).
model TenantSubscription {
  id                    Int      @id @default(autoincrement())
  tenantId              Int      @unique
  tenant                Tenant   @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  planId                Int
  plan                  Plan     @relation(fields: [planId], references: [id])
  mpPreapprovalId       String   @unique // id do preapproval no Mercado Pago
  status                String   // PENDING | AUTHORIZED | PAUSED | CANCELED
  currentPeriodStart    DateTime
  currentPeriodEnd      DateTime
  cancelAtPeriodEnd     Boolean  @default(false)

  invoices TenantInvoice[]
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

/// Cada cobrança (mensal ou avulsa) — histórico faturável.
model TenantInvoice {
  id             Int      @id @default(autoincrement())
  tenantId       Int
  tenant         Tenant   @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  subscriptionId Int?
  subscription   TenantSubscription? @relation(fields: [subscriptionId], references: [id], onDelete: SetNull)

  mpPaymentId String  @unique // id do pagamento no Mercado Pago
  kind        String  // SUBSCRIPTION | ADD_ON | CONSUMPTION | UPGRADE_PRORATE
  amount      Decimal @db.Decimal(10, 2)
  status      String  // PENDING | APPROVED | REJECTED | REFUNDED | CHARGED_BACK
  paidAt      DateTime?

  retryCount  Int      @default(0)
  createdAt   DateTime @default(now())
}

/// Log bruto de todo webhook recebido — auditoria e replay manual se necessário.
model MercadoPagoWebhookEvent {
  id          Int      @id @default(autoincrement())
  mpEventId   String   @unique // idempotência: MP pode reenviar o mesmo evento
  type        String   // payment | subscription_preapproval | ...
  rawPayload  Json
  processedAt DateTime?
  error       String?
  createdAt   DateTime @default(now())
}
```

## 4. Webhook — idempotência (requisito explícito do prompt)

```
POST /api/billing/mercadopago/webhook
  1. Validar assinatura do webhook (header x-signature, conforme doc oficial do MP —
     confirmar formato exato no momento da implementação, MP já mudou esse
     mecanismo entre versões da API no passado).
  2. Extrair mpEventId do payload.
  3. upsert em MercadoPagoWebhookEvent por mpEventId — se já existe E já foi
     processado (processedAt != null), responder 200 sem reprocessar (idempotência).
  4. Buscar o recurso real (payment/preapproval) via API do MP usando o id do
     payload — NUNCA confiar em valores de status/amount vindos só do webhook
     (mesmo princípio já aplicado nesta base: "nunca confiar em valor vindo de
     fora sem revalidar no servidor", ver BUG-004 em docs/FASE_2_CORRECOES.md).
  5. Atualizar TenantSubscription/TenantInvoice de acordo.
  6. Marcar processedAt.
  7. Responder 200 rápido (MP tem timeout curto e reenvia se não receber 200 —
     processamento pesado deve ser assíncrono, nunca dentro do handler do webhook).
```

## 5. Falha de pagamento, retry, cancelamento

| Evento              | Regra proposta                                                                                                                             |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Pagamento rejeitado | Notificar tenant (e-mail + notificação in-app), manter acesso por período de graça (proposta: 3 dias) antes de suspender                   |
| Retry               | Deixar o MP controlar o retry nativo do preapproval quando disponível; não reimplementar retry próprio por cima sem necessidade comprovada |
| Suspensão           | `Tenant.status = SUSPENDED` após graça esgotada — bloqueia login de não-ADMIN, ADMIN ainda acessa para regularizar pagamento               |
| Cancelamento        | `cancelAtPeriodEnd = true` — continua ativo até `currentPeriodEnd`, nunca corta no meio do período já pago                                 |
| Upgrade/downgrade   | Cobrança pro-rata (`TenantInvoice.kind = UPGRADE_PRORATE`) no upgrade; downgrade só aplica no próximo ciclo, nunca retroativo              |

## 6. Modelo comercial (cobrança combinada, conforme `PLANO_MESTRE_LEGISPRO.md`)

```
Mensalidade do plano
+ usuário adicional (além do incluído)
+ filial adicional (além da incluída)
+ storage adicional (além da franquia)
+ captura de OAB adicional (além da franquia)
+ créditos de IA (consumo avulso)
+ assinatura eletrônica (por transação ou por franquia)
+ add-ons (site jurídico, diligências, etc.)
```

Cada um desses vira uma linha em `TenantEntitlement` (ver `RBAC_E_ENTITLEMENTS.md`) com `kind` apropriado — o billing e o entitlement são desenhados juntos porque um paga o outro: uma fatura aprovada é o que ativa/renova o entitlement correspondente, nunca o inverso.

## 7. O que esta fase NÃO faz

- Não integra a API real do Mercado Pago (sem credenciais, sem ambiente de teste configurado).
- Não migra nenhum código do projeto LeadForge (localizado nesta fase, mas nenhuma linha foi copiada — decisão de extrair pacote compartilhado vs. reimplementar fica para quando o billing do LegisPro for de fato autorizado).
- Não define valores de preço dos planos (decisão comercial do usuário, não técnica).
- Não implementa o cron de graça/suspensão (depende do modelo de `Tenant` existir primeiro).
