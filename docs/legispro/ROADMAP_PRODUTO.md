# ROADMAP DE PRODUTO — LegisPro

> Fase 1L/22. Backlog executável desta e das próximas execuções. A ordem de fases completa (0-25) já está registrada em `PLANO_MESTRE_LEGISPRO.md` — este documento é o recorte operacional do que vem IMEDIATAMENTE depois desta Fase 1, mais a arquitetura da futura aba "Melhorias" do produto.

## 1. Aba "Melhorias" (arquitetura conceitual, Fase 22 — não implementada agora)

```prisma
model RoadmapItem {
  id          Int      @id @default(autoincrement())
  title       String
  description String
  module      String   // "financial" | "crm" | "documents" | ...
  status      String   // EM_ANALISE | PLANEJADO | EM_DESENVOLVIMENTO | BETA | LANCADO
  planKey     String?  // se associado a um plano específico
  addOnKey    String?  // se for um add-on
  etaQuarter  String?  // "2027-Q1" — opcional, nunca promessa rígida
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}
```

Exibição: lista pública (dentro do painel) filtrável por status/módulo. Voto/feedback (Fase 22, segunda tarefa): arquitetura já comporta uma tabela `RoadmapVote (itemId, tenantId, userId)` no futuro, sem obrigatoriedade de implementar no MVP.

## 2. Backlog imediato — o que vem depois desta Fase 1 (ordem recomendada)

```
[ÉPICO] Fundação de dados
[TAREFA] Adicionar tenantId nullable às tabelas TENANT DIRETO + resolver Client/Attendance sem responsável
[ORIGEM] Fase 1C/1D deste documento
[CRITÉRIOS DE ACEITE]
- migration apresentada e aprovada ANTES de executar (regra desta fase);
- nenhuma tabela TENANT DIRETO fica sem índice em tenantId;
- Client e Attendance ganham responsibleLawyerId na MESMA migration;
- backfill idempotente, validado por contagem;
- zero regressão nos 651 testes atuais.

[ÉPICO] Multi-tenancy
[TAREFA] Implementar resolução de tenantId em requireAuth() + testes anti-IDOR
[ORIGEM] Fase 3 do PLANO_MESTRE_LEGISPRO.md
[CRITÉRIOS DE ACEITE]
- Tenant A nunca acessa recurso de Tenant B (testado por model TENANT DIRETO);
- ADMIN legado deixa de ser bypass global, vira bypass por tenant;
- nenhuma query TENANT DIRETO nova sem filtro de tenant explícito revisado.

[ÉPICO] Entitlements
[TAREFA] Criar Plan/PlanFeature/TenantEntitlement + hasEntitlement/requireEntitlement
[ORIGEM] Fase 3 do PLANO_MESTRE_LEGISPRO.md / RBAC_E_ENTITLEMENTS.md
[CRITÉRIOS DE ACEITE]
- entitlement e RBAC nunca decidem um pelo outro (testado);
- toda feature nova classificada CORE/PLAN/ADD-ON/CONSUMPTION antes de codificar.

[ÉPICO] Billing
[TAREFA] Integrar Mercado Pago (preapproval + webhook idempotente)
[ORIGEM] Fase 4 do PLANO_MESTRE_LEGISPRO.md / BILLING_MERCADO_PAGO.md
[CRITÉRIOS DE ACEITE]
- webhook idempotente por mpEventId;
- nenhum valor de pagamento confiado sem revalidar na API do MP;
- fatura aprovada é o único gatilho que ativa/renova entitlement.

[ÉPICO] Segurança — 2FA
[TAREFA] Implementar TOTP opcional por usuário
[ORIGEM] OPEN_SOURCE_CATALOG.md (speakeasy/otplib + qrcode)
[CRITÉRIOS DE ACEITE]
- fluxo de recuperação caso o usuário perca o segundo fator;
- não quebra login de quem não ativou 2FA;
- auditado (AuditLog em ativação/desativação).

[ÉPICO] Documentos jurídicos
[TAREFA] PDF server-side pesquisável (pdf-lib) + editor de variáveis (TipTap)
[ORIGEM] OPEN_SOURCE_CATALOG.md / docs/AUDITORIA_COMPARATIVA_SAAS_JURIDICO.md seção 25
[CRITÉRIOS DE ACEITE]
- templates existentes continuam gerando conteúdo idêntico;
- PDF gerado tem texto selecionável/pesquisável (não rasterizado).
```

## 3. Regra de não misturar bug com feature nova

Conforme já orientado nesta fase: nenhuma feature nova desta lista deve ser iniciada enquanto BUG-003 (RBAC de escopo em Clientes/Atendimentos) e BUG-020 (migration de `Attendance.estimatedValue`) não tiverem uma decisão explícita — não porque bloqueiam tecnicamente o roadmap, mas porque a resolução deles (campo de responsável em Client/Attendance) É PARTE da mesma migration de `tenantId` (ver `MODELO_DE_DADOS_SAAS.md`, seção 2) — fazer separado seria 2 migrations onde caberia 1.

## 4. O que fica fora desta fase (lembrete)

Captura automática de processos, IA, assinatura eletrônica, portal do cliente, site builder, diligências, calculadora de honorários por OAB, automação de CRM completa — todas dependem da fundação (Tenant + Entitlement) estar pronta e testada primeiro.
