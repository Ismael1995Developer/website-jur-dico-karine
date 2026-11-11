# Fluxos (pipelines) por área do Direito — Kanban de Ações

## Modelo

- **`LegalActionPipeline`**: fluxo com `key` única, `name`, `area` (slug igual ao de `Process.area`, ou nulo no Geral), `kind` (GERAL | JUDICIAL | ADMINISTRATIVO | PRE_PROCESSUAL), `sortOrder`, `active` e `isDefaultForArea`. Cada área tem no máximo um fluxo padrão ativo, garantido por um índice único parcial.
- **`LegalActionStage.pipelineId`**: toda etapa pertence a um fluxo. A unicidade da `key` é por fluxo, `(pipelineId, key)`.
- **`LegalActionStage.isClosing`**: marca a etapa de encerramento, por exemplo "Encerrado". A automação nunca move uma ação para uma etapa assim.
- **A ação não tem coluna de área.** A área é a do fluxo da etapa atual (`action.stage.pipeline.area`).

## Keys reservadas (a regra central)

O código procura estas keys, e **cada fluxo as repete** com o nome que quiser:

| Key                       | Papel                                                         |
| ------------------------- | ------------------------------------------------------------- |
| `NOVA`                    | Entrada (etapa inicial das ações novas e das tarefas de caso) |
| `PROTOCOLAR_INICIAL`      | Ação nascida de contrato assinado (opcional)                  |
| `PROTOCOLADA`             | Destino quando o processo recebe o número CNJ (opcional)      |
| `CONCLUIDA` / `CANCELADA` | Terminais (filtro de atraso, workflow)                        |

Por isso, as checagens do tipo `stage.key in TERMINAL` continuam valendo sem nenhuma mudança. O que muda é a **busca** de uma etapa pela key, que sempre informa o fluxo. Ela é feita em `src/lib/acoes/pipelines.ts`:

- **Ação nova:** o fluxo vem, em ordem de prioridade, do pedido explícito, do fluxo padrão da área do processo, do grupo do tipo da ação e, por último, do Geral. A etapa inicial é a `NOVA` desse fluxo.
- **Tarefa de caso (workflow):** sempre fica no Geral.
- **Contrato assinado:** vai para a etapa `PROTOCOLAR_INICIAL` do fluxo padrão da área do contrato. Só vale etapa do próprio tenant; se não houver, fica no Geral (`findStageForArea`).
- **Protocolo:** move para a `PROTOCOLADA` do **mesmo** fluxo da ação. Se o fluxo não tiver essa etapa, a ação não se move.
- **Sugestões do SIJ:** a regra aponta uma key, e cada ação recebe a etapa com essa key no seu próprio fluxo.
- **Mover pelo Kanban:** só é permitido dentro do mesmo fluxo. Para trocar de fluxo, use "Mudar de fluxo" no detalhe da ação: a etapa de mesma key é escolhida automaticamente e, se não existir no destino, a pessoa escolhe.

## Fluxos semeados pela migration `20261111090000_legal_action_pipelines`

- **Geral:** recebe todas as etapas existentes. Nenhuma ação muda de etapa na migration.
- **Fluxos de área:**
  - Trabalhista — Judicial (padrão);
  - Trabalhista — Pré-processual;
  - Previdenciário — Administrativo (padrão);
  - Previdenciário — Judicial;
  - Família — Judicial (padrão);
  - Cível — Judicial (padrão);
  - Criminal (padrão).
- **Etapas dos fluxos de área:** são sugestões editáveis em Configurações → Etapas das ações. Elas herdam o `tenantId` da etapa NOVA do Geral.
- **Áreas sem fluxo próprio:** `penal` usa o fluxo de `criminal` e `consumidor` usa o de `civil`; `empresarial` e `outros` vão para o Geral.

## Distribuição das ações existentes

O Admin faz isso em Configurações → Fluxos por área → Distribuir ações existentes.

1. **Prévia** (`GET /api/painel/acoes/pipelines/distribuir`). Não grava nada. Para cada ação do Geral, a prévia mostra:
   - a área, tirada do processo ou, se não houver, do tipo da ação;
   - o fluxo de destino: com processo, o JUDICIAL da área; sem processo, o padrão;
   - a etapa de destino, pelo mapa abaixo.

   | Etapa no Geral                                      | Destino                          |
   | --------------------------------------------------- | -------------------------------- |
   | NOVA, ANALISE, DOCUMENTOS_PENDENTES                 | `NOVA`                           |
   | EM_PREPARACAO, PROTOCOLAR_INICIAL                   | `PROTOCOLAR_INICIAL`             |
   | PROTOCOLADA                                         | `PROTOCOLADA`                    |
   | EM_ANDAMENTO                                        | 1ª etapa depois de `PROTOCOLADA` |
   | CONCLUIDA / CANCELADA                               | mesma key                        |
   | AGUARDANDO_CLIENTE e etapas criadas pelo escritório | **ficam no Geral**               |

   **Também ficam no Geral:** tarefas de caso, ações encerradas há mais de 1 ano, ações sem área identificada e etapas sem equivalente no destino.

2. **Confirmar** (`POST …/distribuir` com `actionIds`):
   - Só são movidas as ações marcadas que **continuam na mesma etapa** da prévia.
   - Cada ação ganha uma linha no histórico de etapas e um registro `AuditLog DISTRIBUTE_PIPELINE` com o `batchId` do lote.
   - O trabalho é feito em lotes de 200 ações por transação.
3. **Desfazer** (`POST …/distribuir/desfazer` com `batchId`): devolve à etapa de origem as ações do lote que **ainda estão** na etapa de destino. As que foram movidas depois ficam onde estão.

## Regras de publicação e automação (migration `20261111150000_pipeline_rules`)

**Onde ficam e como funcionam**

- **Escopo:** regras por fluxo (`PipelineRule`), uma por categoria, editadas em Configurações → SIJ → "Regras por fluxo".
- **Destino da regra:** é uma etapa do **mesmo** fluxo.
- **Migração das regras antigas:** a Setting global `publicacoes_regras_kanban` virou regras SUGERIR do Geral.

**Modos**

- **Só observar:** grava uma `PublicationSuggestion` OBSERVADA, que só registra o que a regra faria. Serve para validar a regra com o trabalho real antes de ativá-la.
- **Sugerir:** gera uma sugestão PENDENTE, e alguém aceita ou recusa.
- **Mover sozinha:** move o card na hora. A sugestão fica APLICADA, entra `AuditLog AUTO_MOVE_STAGE` e a caixa oferece o botão **Desfazer**. Desfazer volta a ação para a etapa de origem; se a ação já mudou de etapa, a resposta é 409 e nada muda.

**Guardas do "Mover sozinha"**

Se qualquer uma barrar, a regra só gera uma sugestão, e o motivo fica em `reason`.

- O interruptor geral "Permitir que regras … movam os cards" está desligado. **Ele vem desligado por padrão.**
- A ação é uma tarefa de caso (workflow).
- O destino é terminal ou etapa de encerramento. A regra também não pode ser salva assim.
- O destino não está à frente da etapa atual, o que evitaria retroceder o card.
- A publicação é anterior ou igual à última mudança de etapa da ação, para que publicação antiga não rebaixe o card.

**Interruptores**

`sij_automacao_ativa` liga a automação. `sij_sync_pausado` pausa a sincronização: o cron e o botão "Sincronizar agora" passam a responder SKIPPED/PAUSED.

**Audiência**

Uma publicação de AUDIÊNCIA vinculada oferece "Registrar audiência". O botão abre o formulário de audiência do processo já preenchido com a data e a hora encontradas no texto. Nada é gravado sem confirmação, e prazos nunca são calculados a partir do texto.

## Seleção de área ao navegar

- **Como fica guardada:** a escolha de área e fluxo fica no `localStorage` e num cookie (`painel_pipeline` e `painel_area`), pela **key** do fluxo (`src/lib/acoes/pipeline-preference.ts`).
- **Ações:** o quadro abre no fluxo lembrado. Sem fluxo lembrado, abre no fluxo padrão da área lembrada e, por último, no Geral. "Todas as áreas" mostra a visão em lista, porque etapas de fluxos diferentes não se alinham numa mesma coluna.
- **Processos e CRM:** usam a mesma área lembrada. O `?area=` na URL tem prioridade sobre a área lembrada.

## Testes

- `src/lib/acoes/pipelines.integration.test.ts` cobre:
  - o seed;
  - a resolução do fluxo da ação nova;
  - mover só dentro do fluxo;
  - mudar de fluxo, com 409 `needsStage`;
  - etapas por fluxo;
  - contrato por área;
  - distribuição com prévia, confirmação e desfazer.
- Os testes de 4B (contrato e protocolo) e de tenant (`mt2`) criam fluxos próprios para cada escritório de teste.
