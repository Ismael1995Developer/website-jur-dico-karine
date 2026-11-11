# Indicadores do Dashboard — definição e fonte

Este documento serve para conferir e reconciliar cada número do Dashboard. Cada indicador tem uma fonte única, que é a consulta indicada.

## Tipos de indicador

- **Estoque:** fotografia do momento. **Ignora** o seletor Mensal/Trimestral/Anual. Exemplos: prazos vencidos, processos ativos.
- **Atividade:** o que foi **criado ou ocorreu** dentro do período selecionado. Exemplo: ações cadastradas.

O Kanban de Ações mostra **todas** as ações, de qualquer data, até o limite de 500 cards. "Ações cadastradas" é atividade: conta só as **criadas no período**. Por isso, 92 cards numa coluna e "Ações cadastradas = 0" em novembro podem estar corretos ao mesmo tempo, desde que nenhuma ação tenha sido criada em novembro.

## Escopo do escritório (`tenantId`)

- O sistema atende um único escritório.
- **Processos e ações** sem `tenantId` são contados como do escritório (`src/lib/dashboard/scope.ts`). Isso cobre:
  - as ações criadas pela tela antes de 2026-11;
  - as tarefas do workflow;
  - os processos da importação em massa.
- **Eventos da Agenda** sem tenant também contam.
- Os demais módulos são filtrados pelo tenant do escritório.

**Correção de 2026-11-10:** antes, "Ações cadastradas" e "Ações hoje" usavam `tenantId` estrito. A tela de Ações gravava ações sem tenant, e por isso o Dashboard mostrava 0 enquanto o Kanban mostrava as ações. Agora a tela grava o tenant e o Dashboard conta também o legado sem tenant. O teste é `src/lib/dashboard/dashboard-tenant.integration.test.ts`.

## Período e fuso

- **Fuso:** América/São Paulo.
- **Períodos:** sempre `[início, fim)` à meia-noite de São Paulo (`src/lib/dashboard/period.ts`).
  - **Mensal:** do dia 1º ao dia 1º do mês seguinte.
  - **Trimestral:** 3 meses.
  - **Anual:** de 1º de janeiro a 1º de janeiro do ano seguinte.
- **Campos só de data** (`dueDate`, `paidAt`) usam o dia civil (`toDateOnlyRange`).

## Bloco "Hoje" e "Próximos dias"

Rota `GET /api/painel/dashboard`, implementada em `src/lib/dashboard/repository.ts`. Este bloco **não** depende do seletor de período.

| Cartão                    | Tipo            | Definição                                                                        | Fonte                                 |
| ------------------------- | --------------- | -------------------------------------------------------------------------------- | ------------------------------------- |
| Prazos hoje               | estoque         | Prazos não concluídos com `dueDate` = hoje, mais eventos PRAZO da Agenda de hoje | `deadline.count`, `countAgendaEvents` |
| Prazos (7 dias)           | estoque         | Prazos não concluídos de hoje a hoje+6, mais Agenda                              | `deadline.count`                      |
| Prazos vencidos           | estoque         | Prazos não concluídos com `dueDate` anterior a hoje                              | `deadline.count`                      |
| Audiências hoje / 30 dias | estoque         | Audiências `agendada` hoje ou de hoje até +30 dias, mais AUDIENCIA da Agenda     | `hearing.count`                       |
| Atendimentos hoje         | atividade (dia) | Atendimentos criados hoje                                                        | `attendance.count` (`createdAt`)      |
| Agendamentos hoje         | estoque         | Agendamentos NOVO/CONFIRMADO com data preferida = hoje, mais Agenda              | `booking.count`                       |
| Compromissos hoje         | estoque         | Eventos REUNIAO/PERICIA/OUTRO da Agenda que começam hoje                         | `agendaEvent`                         |
| Ações hoje                | estoque         | Ações fora de CONCLUIDA/CANCELADA com `dueDate` = hoje                           | `legalAction.count`                   |
| Protocolos pendentes      | estoque         | Processos com `status = pre_protocolo`                                           | `process.count`                       |
| Lembretes vencidos        | estoque         | Lembretes PENDING/SNOOZED com vencimento até agora                               | `entityReminder.count`                |
| Leads quentes             | estoque         | Leads `temperature = hot` que não são bots                                       | `lead.count`                          |
| Agendamentos novos        | estoque         | Agendamentos com `status = NOVO`                                                 | `booking.count`                       |

Os prazos e audiências de processos sem tenant (legado) também contam, porque o filtro é `process: tenantOrLegacy`.

## Bloco "Atividade em <período>" e cartões executivos

Rota `GET /api/painel/dashboard/executivo`, função `computeExecutiveCommercial` em `src/lib/dashboard/executive-repository.ts`.

| Cartão                | Tipo      | Definição                                                                           |
| --------------------- | --------- | ----------------------------------------------------------------------------------- |
| Atendimentos          | atividade | Atendimentos com `createdAt` no período                                             |
| Processos cadastrados | atividade | Processos com `createdAt` no período                                                |
| Ações cadastradas     | atividade | Ações com `createdAt` no período                                                    |
| Novos clientes        | atividade | Clientes com `createdAt` no período, comparados com o período anterior              |
| Contratos fechados    | atividade | Clientes criados no período que vieram de um lead (`convertedFromLeadId`)           |
| Clientes ativos       | estoque   | `isActive = true`                                                                   |
| Em negociação         | estoque   | Leads EM_CONTATO/QUALIFICADO que não são bots                                       |
| Processos ativos      | estoque   | `status = em_andamento`                                                             |
| Acordos fechados      | atividade | Acordos com `createdAt` no período                                                  |
| Acordos ativos        | estoque   | Acordos com alguma parcela em aberto, sem baixa ou com baixa parcial, não cancelada |

O bloco executivo recarrega quando o período muda, quando a janela volta ao foco e quando se clica em "Atualizar", junto com o restante da tela.

## Acompanhamento processual

A rota é `GET /api/painel/dashboard/processual`, implementada em `computeProcessTracking` (`src/lib/dashboard/processual-repository.ts`).

**Filtro de área**

- O filtro é próprio desta seção e a escolha fica lembrada junto com Ações, Processos e CRM.
- **Processos e acordos** filtram pela `Process.area`. As áreas criminal e penal contam juntas, assim como cível e consumidor.
- **Publicações** filtram pela área do processo vinculado. Publicação ainda sem processo não tem área e por isso só aparece em "Todas as áreas".
- **Sugestões e movimentos** filtram pela área do **fluxo** da ação.

| Cartão                      | Tipo      | Definição                                                                                |
| --------------------------- | --------- | ---------------------------------------------------------------------------------------- |
| Processos ativos            | estoque   | `Process.status = em_andamento`                                                          |
| Novas publicações           | atividade | `CourtPublication.firstSeenAt` no período, ou seja, quando a publicação foi importada    |
| Publicações a tratar        | estoque   | Publicações com status NOVA ou VINCULADA                                                 |
| Movimentações pendentes     | estoque   | Sugestões de etapa com status PENDENTE                                                   |
| Movidas automaticamente     | atividade | Sugestões APLICADA com `appliedAt` no período. As desfeitas saem da conta                |
| Acordos em andamento        | estoque   | Acordos com parcela em aberto, mesma regra de "Acordos ativos"                           |
| Parcelas a vencer (30 dias) | estoque   | Parcelas de acordo em aberto que vencem de hoje até hoje + 30 dias, contando o dia civil |
| Sem atualização (90 dias)   | estoque   | Processos em andamento sem publicação disponibilizada nos últimos 90 dias                |

O rodapé da seção mostra a **última sincronização SIJ**: data, situação e erro, quando houver.

**Atualização**

A seção recarrega:

- quando o período muda;
- quando a janela volta ao foco;
- no botão "Atualizar";
- **quando outra aba do painel altera dados**, como mover ou criar uma ação, fazer triagem ou decidir sugestões na caixa, sincronizar, mudar de fluxo ou distribuir ações.

O aviso entre abas usa um `BroadcastChannel("painel-dados")`, em `src/lib/painel-events.ts`. Não há polling.

## Financeiro

Implementado em `computeDashboardFinance` e `computeExecutiveFinance`. Todos os valores são filtrados pelo tenant e usam `paidAt` ou `dueDate` só de data. As regras de "pago", "em aberto" e "vencido" vêm de `src/lib/financeiro/payment-where.ts` e `entry-status.ts`.
