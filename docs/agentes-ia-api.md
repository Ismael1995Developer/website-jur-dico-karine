# Agentes de IA — acesso à API por chave

Como um agente de IA (Claude, n8n, um script) opera o sistema em nome próprio.
Decisão do proprietário de 2026-10-07. Código em `src/lib/api-keys/`,
autenticação em `src/lib/auth.ts` (`requireAuth`). Referência rápida de
URLs e endpoints: [`agentes-ia-endpoints.md`](./agentes-ia-endpoints.md).

## 1. Criar o agente e a chave

1. **Usuários → Novo usuário → Agente de IA.** Dê nome e e-mail (o e-mail só
   identifica a conta; o agente nunca faz login) e escolha o **cargo**.
2. As permissões do agente funcionam como as de uma pessoa: o cargo dá o
   padrão e a matriz abaixo dele ajusta (ex.: Financeiro completo, Processos
   só leitura). Para liberar "tudo", crie um cargo como "Agente IA" com todos
   os módulos, ou use "Selecionar todas as permissões" na matriz.
3. Ao salvar, o agente abre em edição. Na seção **Chaves de API**, dê um nome
   à chave (ex.: "Claude — financeiro"), escolha a validade (30/90 dias, 1 ano
   ou sem validade) e clique em **Gerar chave**.
4. **Copie a chave na hora.** Ela aparece uma única vez; depois só o começo
   (`lpk_xxxxxxxx…`) fica visível. Perdeu? Revogue e gere outra.

Só **Administrador** gera e revoga chaves. Cada agente tem no máximo 5 chaves
ativas.

## 2. Chamar a API

Mande a chave no header `Authorization`, nas mesmas rotas `/api/painel/*` que a
tela usa:

```bash
# Listar lançamentos financeiros em aberto
curl https://karinepaulinoadvocacia.com.br/api/painel/financeiro?status=aberto \
  -H "Authorization: Bearer $KARINE_API_KEY"

# Criar uma despesa
curl -X POST https://karinepaulinoadvocacia.com.br/api/painel/financeiro \
  -H "Authorization: Bearer $KARINE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"type":"despesa","description":"Custas — guia","amount":150.00,"dueDate":"2026-10-15"}'
```

- Guarde a chave em variável de ambiente ou no cofre do agente — **nunca** em
  código, prompt, repositório, log ou mensagem.
- O agente opera sempre no escritório (tenant) em que a chave foi gerada.
- Tudo o que ele cria ou altera fica registrado no nome dele (auditoria e
  campos "criado por").
- Os campos de cada rota são os mesmos da tela; a validação fica em
  `src/lib/<módulo>/validation.ts`.

### Módulos

| Módulo | Rotas | Permissão |
| --- | --- | --- |
| Financeiro | `/financeiro`, `/financeiro/[id]`, `/financeiro/recorrencias/*`, `/financeiro/visao-geral`, `/financeiro/lancamentos`, `/financeiro/resumo` | Financeiro |
| Rentabilidade | `/rentabilidade/*` (leitura); `/rentabilidade/exportar/*` | Rentabilidade › Ver; › Exportar |
| Marketing & Aquisição | `POST /rentabilidade/marketing`; `PATCH`/`DELETE /rentabilidade/marketing/[id]` | Marketing › Criar; › Editar (excluir também pede Editar) |
| Clientes | `/clientes`, `/clientes/[id]`, `/clientes/converter` | Clientes |
| Processos | `/processos`, `/processos/[id]/{prazos,audiencias,honorarios,parceiros,sucumbencia,protocolar}` | Processos, Prazos, Audiências |
| Acordos | `/acordos`, `/acordos/[id]/*` | Acordos |
| Contratos | `/contratos`, `/contratos/[id]` | Contratos |
| Ações | `/acoes`, `/acoes/[id]`, `/acoes/[id]/mover` | Ações |
| Agenda | `/agenda`, `/agenda/eventos`, `/agenda/kanban` | Agenda |
| Atendimentos | `/atendimentos`, `/atendimentos/wizard` | Atendimentos |
| CRM | `/crm`, `/crm/[id]`, `/crm/[id]/notes` | CRM |
| Documentos | `/documentos`, `/documentos/modelos` | Documentos |
| Lembretes | `/lembretes` | Lembretes |
| Agendamentos | `/agendamentos/[id]` | Agendamentos |
| Dashboard | `/dashboard`, `/dashboard/executivo` | Dashboard |
| Advogados parceiros | `/advogados-parceiros` | Advogados parceiros |
| Apoio | `/usuarios/basico` | Agenda › Ver |
| Apoio | `/advogados` | Processos › Ver ou Audiências › Ver |
| Apoio | `GET /partes-contrarias`, `/publicacoes` | Processos › Ver |
| Apoio | `POST /partes-contrarias` | Processos › Criar ou Editar |
| Apoio | `GET /config/opcoes` | qualquer agente |
| Apoio | `/tags`, `/upload` | agente com cargo (não use cargo no agente do ChatGPT) |

Todas as rotas acima ficam sob `/api/painel`. Nas rotas de apoio, pessoas
continuam passando só por estarem logadas; a exigência de módulo vale para
agente de IA.

### Matriz de permissões × API

O que a chave pode fazer é exatamente o que está marcado na matriz do agente
(Configurações → Usuários → Editar agente de IA). Não existe flag nem escopo
fora dessa tela.

| Caixa | Libera |
| --- | --- |
| Ver | `GET` do módulo |
| Criar | `POST` |
| Editar | `PATCH` (inclui baixa, reabrir e cancelar com motivo) |
| Excluir | `DELETE` |
| Exportar | Só Rentabilidade (`/rentabilidade/exportar/*`). No Financeiro a caixa não tem efeito hoje; exportação em massa (`/dados/*`) é sempre só de pessoas. |
| Aprovar | Sem efeito hoje no Financeiro (nenhuma rota usa). |

Sem a caixa, a rota responde **403**. Administração (usuários, cargos,
departamentos, configurações, auditoria, importação/exportação em massa)
nunca vale para agente, mesmo marcada.

**Escopo no Financeiro.** Lançamento não tem responsável, então o escopo
(Próprios, Departamento, Todos) **não recorta** o Financeiro: com Financeiro
› Ver, o agente vê todos os lançamentos do escritório. Marque "Todos" para
deixar isso explícito. Em Clientes e Acordos o escopo recorta (veja abaixo).

**Pró-labore e folha.** Não há permissão própria na matriz: quem tem
Financeiro › Ver (pessoa ou agente) vê lançamentos de pró-labore e
salários. Uma permissão separada para isso fica para uma próxima etapa.

**Cargo.** O cargo soma as permissões do template às caixas marcadas, e
qualquer cargo libera `/tags` e `/upload`. Para um agente de escopo
fechado (ex.: ChatGPT), deixe **sem cargo** e marque só as caixas.

### Financeiro e acordos — contrato de escrita

**Campos desconhecidos são recusados.** POST e PATCH de `/financeiro`,
`/acordos` (inclusive dentro de `installments[]`), parcelas, parceiros e
advogados parceiros respondem **400** `{"error":"Campo não reconhecido: x."}`
— nunca 200 ignorando o campo. A listagem `GET /financeiro` também recusa
parâmetro desconhecido. Exceção por compatibilidade: `type` e
`agreementNumber` no POST de `/acordos` continuam aceitos e descartados.

**Criar já pago ou parcial** (`POST /financeiro`, só lançamento avulso):

```json
{"type":"despesa","description":"Aluguel","amount":3000,"dueDate":"2026-10-05",
 "status":"parcial","paidAt":"2026-10-05","paidAmount":1500}
```

`status`: `pendente` (padrão) | `pago` | `parcial`. `paidAt` é obrigatório
para pago/parcial e **não pode estar no futuro** (400). Parcial exige
`paidAmount` menor que `amount`; o saldo fica em aberto com status
`parcial`. Baixa parcial depois: `PATCH /financeiro/[id]` com
`{"paid":true,"paidAt":"…","paidAmount":<total pago até agora>}`.

**Avisos que pedem confirmação (409).** Data com ano fora da faixa
(`DATE_RANGE`), parcelamento igual do mesmo cliente nos mesmos meses
(`DUPLICATE_PLAN`) e despesa que cita um advogado parceiro (`PARTNER_NAME`)
respondem:

```json
{"error":"…","code":"CONFIRMATION_REQUIRED",
 "warnings":[{"code":"DUPLICATE_PLAN","message":"…","details":{}}]}
```

Revise e, se for intencional, reenvie o mesmo corpo com
`"confirm":["DUPLICATE_PLAN"]`. Só os códigos confirmados são liberados.

**Cancelar** (`PATCH` com `{"canceled":true,"cancelReason":"…"}`) não apaga
o pagamento: a baixa anterior fica em `canceledPaidAt`/`canceledPaidAmount`
e quem cancelou em `canceledById`. Reabrir (`{"canceled":false}`) restaura.

**Listagem estável** (`GET /financeiro`):

| Parâmetro | Valores | Padrão |
| --- | --- | --- |
| `sort` | `dueDate`, `createdAt`, `amount`, `description`, `id` | `dueDate` |
| `order` | `asc`, `desc` | `asc` |
| `pageSize` | 1–100 | 20 |
| `page` ou `cursor` | página numérica, ou o `nextCursor` da resposta anterior (não combine os dois) | página 1 |
| `includeCanceled` | `true`, `false` | `true` |
| `status` | `pago`, `parcial`, `vencido`, `pendente`, `cancelado`, `aberto` | — |
Toda ordenação desempata por `id`, então nenhuma linha se repete ou some
entre páginas. Para varrer tudo, prefira `cursor`.

**Repasse ao parceiro na parcela do acordo.** A parte do parceiro já sai da
receita do acordo. Pagar o repasse como despesa avulsa desconta duas vezes.
Registre a baixa na parcela:

```bash
curl -X POST .../api/painel/acordos/12/parcelas/55/repasses \
  -H "Authorization: Bearer $KARINE_API_KEY" -H "Content-Type: application/json" \
  -d '{"partnerId":4,"paidAt":"2026-10-05"}'
```

`partnerId` é o vínculo do parceiro no processo. Sem `amount`, repassa todo
o saldo devido (parte do parceiro × fração recebida − já repassado). Acima
do devido é recusado, e parcela não recebida dá 409. Editar o repasse depois
(`PATCH /financeiro/[id]` com `amount`, `paidAmount`, nova baixa ou
`{"canceled":false}`) passa pela mesma conta, descontando os outros repasses
do parceiro: acima do devido dá 400. No sentido inverso, reabrir, reduzir o
valor pago, cancelar ou mudar valor/honorário de uma **parcela** que já tem
repasse baixado dá **409** se o repasse ficar acima do devido: estorne
(cancele) o repasse no Financeiro antes.

A rota de repasses é o **único** jeito de criar repasse. `POST /financeiro`
e `PATCH /financeiro/[id]` com `partnerPayoutInstallmentId`,
`partnerLawyerId` ou `partnerId` respondem 400 com a orientação:

```json
{"error":"Campo não reconhecido: partnerPayoutInstallmentId. Repasse a parceiro é registrado na parcela do acordo: POST /api/painel/acordos/{id}/parcelas/{parcelaId}/repasses (botão \"Repasse\" na parcela).",
 "fields":[{"field":"partnerPayoutInstallmentId","message":"…"}]}
```

Na parcela, `partnerPaidOut` soma os repasses baixados e `partnerShareDue`
é o que ainda falta repassar. Nos cards, o repasse em aberto aparece
separado em `aPagarRepasses` (já incluído em `aPagar`).

**Status `parcial` nos acordos.** Parcela com baixa menor que o valor fica
`parcial` (mesmo vencida), e o acordo com alguma parcela assim também
(`GET /acordos?status=parcial`), nunca `quitado`. Atrasado tem prioridade.

**Cancelar acordo** (`POST /acordos/[id]/cancelar`) exige
`{"reason":"…"}` (3 a 500 caracteres). Qualquer outro campo é 400.

**Percentual do parceiro** (regra: Juliano 40%, demais 50%, sucumbência
incluída). O padrão fica no cadastro do advogado (`defaultPercentage`,
`defaultIncludeSuccumbency` em `/advogados-parceiros`) e é usado quando o
vínculo ao processo é criado sem `percentage`. O vínculo continua editável:
`PATCH /processos/[id]/parceiros/[partnerId]` com `percentage` e/ou
`includeSuccumbency`.

**Parceiro direto no acordo** (`POST /acordos` e `PATCH /acordos/[id]`):

```json
{"partners":[{"lawyerId":4},{"lawyerId":7,"percentage":50,"includeSuccumbency":true,
  "participationType":"percentual_ambos"}]}
```

| Campo | Obrigatório | Valores |
| --- | --- | --- |
| `lawyerId` | sim | id em `/advogados-parceiros` |
| `percentage` | não (padrão do cadastro) | 0–100 |
| `includeSuccumbency` | não (padrão do cadastro) | `true`/`false` |
| `participationType` | não (vínculo novo: `percentual_contratual`) | `percentual_contratual`, `percentual_sucumbencia`, `percentual_ambos` |

`percentual_ambos` equivale a `percentual_contratual` com
`includeSuccumbency: true`. Valor fixo (`fixo`) só pela aba Parceiros do
processo (400 aqui). A lista **não substitui** os parceiros: só inclui ou
atualiza os enviados; para remover, use a aba Parceiros do processo.
Faltou campo obrigatório: 400 com `missingFields`, por exemplo
`{"error":"Campo obrigatório: partners.0.lawyerId.","missingFields":["partners.0.lawyerId"]}`.

O parceiro é gravado no **vínculo do processo** do acordo, não no acordo.
Por isso exige que o acordo tenha processo (400 sem `processId`, no corpo
ou no acordo existente) e que o agente tenha, além de Acordos ›
Criar/Editar, **Processos › Editar** (403 sem ela). Para o agente, essa
permissão é concedida só sob pedido, por
`acesso-agente-acordos.ts --conceder=processes-edit` (escopo "Só o
próprio"). Atenção: as rotas de parceiros, honorários, sucumbência e
repasses do processo não checam escopo — com ela o agente as altera em
qualquer processo. Advogado ainda não
vinculado ao processo entra com o padrão do cadastro (Juliano 40, demais
50, sucumbência incluída). Advogado já vinculado tem só os campos enviados
alterados. Vínculo de valor fixo não é alterado por aqui (409). A soma dos
percentuais não pode passar de 100%.

> **Atenção:** mudar `percentage` ou `includeSuccumbency` de um parceiro por
> um acordo muda a participação dele em **todos os acordos e lançamentos do
> mesmo processo**, inclusive os já existentes — é o mesmo efeito de editar
> o vínculo na aba Parceiros do processo. Toda mudança fica no log de
> auditoria com o valor anterior e o acordo de origem.

Não lance o repasse como despesa avulsa: use a rota de repasses da parcela.

**Receita sempre exige cliente.** Antes de criar um cliente, busque:
`GET /clientes?q=<nome, CPF, CNPJ, e-mail ou telefone>`. A lista só mostra
os clientes que o escopo de Clientes › Ver do agente alcança (veja abaixo).
Nunca use um cliente genérico para lançar honorário de outra pessoa.

Cliente criado (pelo agente ou por uma pessoa) nasce com **responsável =
quem criou**, então o agente sempre enxerga os clientes que ele cadastra.

**Cliente criado por engano.** O agente pode **arquivar**
(`PATCH /clientes/[id]` com exatamente `{"isActive":false}`) um cliente
**que ele mesmo criou** e que não tem nenhum vínculo (processo, lançamento,
acordo, ação, documento, atendimento ou caso), mesmo sem Clientes › Editar.
O agente não exclui clientes. Qualquer outro caso segue as permissões
normais.

**Honorário acima do valor da parcela** exige `feeOverrideReason` (mínimo
10 caracteres), gravado na parcela e no log de auditoria.

**Recorrência** (`PATCH /financeiro/recorrencias/[id]`): mudar valor/dia
afeta só os meses futuros. Com `"applyTo":"current_and_future"` inclui o mês
atual, se ainda estiver em aberto. "Esta e as próximas" a partir de um mês:
`{"amount":71,"fromPeriod":"11-2026"}` (`MM-AAAA`; mês anterior ao atual dá
400; não combine com `applyTo`). Meses pagos ou passados nunca mudam, e
lançamento com valor personalizado à mão também não.

As ocorrências são geradas até o fim de **M+2** (mês atual + 2). O
horizonte é configurável por `NEXT_PUBLIC_FINANCE_RECURRENCE_HORIZON_MONTHS`
(0–12, padrão 2). Reduzir o horizonte não apaga nada: o que já foi gerado
além dele fica fora de "a pagar" e aparece em `despesasFuturas`. O gerador
só insere período que falta, nunca apaga, cancela ou altera lançamento.

**Competência** (mês a que a despesa/receita se refere, separado do
pagamento). Campo `competenceMonth` em `MM-AAAA` (ou `MM/AAAA`) no `POST` e
no `PATCH /financeiro[/id]`. `null` no PATCH limpa. Vazio = competência é o
mês do vencimento. Na recorrência, `competenceOffsetMonths` (−12 a 0): `-1`
lança cada ocorrência com a competência do mês anterior (ex.: pró-labore
pago em 05/11 referente a outubro).

**Resumo** (`GET /financeiro/resumo?from=&to=`). O período recorta pela
competência (mês de `from` a mês de `to`); sem competência, pelo
vencimento. Sem `from`/`to`, vale o horizonte da recorrência.

| Campo | Significado |
| --- | --- |
| `pago` / `aPagar` | Despesas pagas / saldo em aberto (parcial: o pago vai para `pago`, o saldo para `aPagar`) |
| `aPagarRepasses` | Parte de `aPagar` que é repasse a parceiro |
| `periodo.despesas` | `despesasPagas + despesasAPagar` (sem repasse) |
| `periodo.despesasAPagar` | Saldo em aberto das despesas do período |
| `periodo.despesasFuturas` | Recorrências já geradas além do horizonte (só sem `from`/`to`) |

**Status da parcela do acordo × Financeiro.** A parcela traz `status`
(acordo) e `financeStatus` (o mesmo do lançamento no Financeiro):

| `status` | `financeStatus` |
| --- | --- |
| `previsto` (vence depois de hoje) | `pendente` |
| `pendente` (vence hoje) | `pendente` |
| `atrasado` | `vencido` |
| `parcial` | `parcial` |
| `pago` | `pago` |
| `cancelado` | `cancelado` |

Para filtrar no `GET /financeiro`, use os valores de `financeStatus`.

## 3. Respostas de erro

| Status | Quando |
| --- | --- |
| 400 | Corpo/parâmetro inválido ou campo não reconhecido (a mensagem nomeia o campo). |
| 401 | Chave ausente, errada, revogada, expirada, agente desativado/suspenso, ou vínculo com o escritório desativado. A resposta nunca diz qual. |
| 403 | O cargo/permissões do agente não liberam aquela ação, ou a rota é de administração. Em acordos e clientes, também quando o escopo do agente (Próprios/Departamento) não alcança o responsável do registro — veja abaixo. Parceiro no acordo exige também Processos › Editar. |
| 409 | `CONFIRMATION_REQUIRED` (reenvie com `confirm`) ou conflito de estado (ex.: parcela já paga). |
| 429 | Mais de 300 requisições por minuto com a mesma chave. Espere e tente de novo. O limite é por instância do servidor. |

**Log de acesso.** Cada chamada por chave gera uma linha JSON no log do
servidor: `API_KEY_ACCESS` (aceita), `API_KEY_REJECTED` (chave inválida,
revogada, expirada ou agente inativo) ou `API_KEY_RATE_LIMITED`, com id da
chave, agente, escritório, método e caminho. Nunca a chave, o header
`Authorization` ou a query string.

**403 em só alguns acordos.** A leitura de um acordo compara o escopo de
`Acordos › Ver` do agente com o **responsável** do acordo. Com escopo
Próprios/Departamento, acordo sem responsável (ou de outro departamento) é
negado: agente sem departamento só alcança acordos dos quais ele mesmo é o
responsável. Para o agente ler todos os acordos do escritório, defina
**Acordos › Ver = Todos** na matriz dele.

> **Atenção:** na matriz, o escopo é **um só por módulo**. Trocar para
> "Todos" vale para todas as caixas marcadas na linha de Acordos. Se
> Editar estiver marcada, o agente passa a editar qualquer acordo. Para só
> ler todos, deixe Editar/Criar/Excluir desmarcadas nessa linha.

O diagnóstico (só leitura) está em
`prisma/data-fixes/financeiro/acesso-agente-acordos.ts` (sem `--conceder`).

**Lista de clientes vazia / 403 em cliente.** É a mesma regra, com o
responsável do cliente: com escopo Próprios/Departamento, o agente só vê
clientes dos quais ele (ou o departamento) é responsável. Clientes antigos
criados pelo agente nasceram sem responsável e ficam invisíveis para ele.
Para buscar antes de criar, defina **Clientes › Ver = Todos** na matriz.
Vale o mesmo aviso: com Clientes › Editar marcada, a edição também passa a
valer para todos os clientes.

## 4. O que o agente nunca faz

Mesmo que o cargo ou a matriz concedam:

- Administrar: usuários, cargos, departamentos, configurações, log de
  auditoria, chaves de API.
- Rotas só de Administrador: importação em massa, integrações (Google, Meta,
  DJEN), cadastrar opções do sistema, criar/editar etapas do quadro de Ações,
  excluir ação, excluir modelo de documento.
- Exportação em massa (`/dados/*`) — ele lê os dados pelas rotas de cada
  módulo.
- Entrar no painel pelo navegador, trocar senha, mexer no próprio perfil ou
  trocar de escritório. Agente não tem senha e o login recusa a conta.

## 5. Rotação e incidente

- **Rotação:** gere a chave nova, troque no agente, revogue a antiga.
- **Vazou?** Revogue na hora (vale na próxima requisição) e gere outra. A
  coluna "último uso" mostra se a chave antiga ainda estava em uso.
- **Pausar o agente inteiro:** mude o status dele para Suspenso ou Inativo —
  todas as chaves param de funcionar até reativar.

## 6. ChatGPT (GPT personalizado com Actions), só leitura do Financeiro

Contrato: `docs/openapi/chatgpt-financeiro.yaml` (OpenAPI 3.1), com duas
operações de leitura:

| Operação | Rota | Para quê |
| --- | --- | --- |
| `obterResumoFinanceiro` | `GET /financeiro/resumo?from=&to=&clientId=` | Cards: recebido, a receber, pago, a pagar (e quanto é repasse), saldo; e do período (por competência): bruto, parceiros, previsto, recebido, a receber, atrasado, despesas, despesas pagas, a pagar e futuras, saldo |
| `listarLancamentosFinanceiros` | `GET /financeiro/lancamentos` | Lista paginada (mesmos filtros de `GET /financeiro`), só com id, tipo, descrição, categoria, valor, valor pago, saldo, vencimento, pagamento, status, cancelado, parcela e nome do cliente |

As duas pedem Financeiro › Ver, as mesmas da tela. Ficam fora da resposta
enxuta: observações, motivo de cancelamento, número do processo, forma de
pagamento e ids internos. A descrição vai como foi digitada. A mesma
chave ainda consegue chamar `GET /financeiro` completo (mesma permissão):
a resposta enxuta reduz o que é exposto, não restringe o acesso.

### Passo a passo

1. **Agente.** Configurações → Usuários → Novo usuário → Agente de IA,
   nome "ChatGPT", **sem cargo**. Na matriz, marque só **Financeiro › Ver**,
   escopo **Todos**. Nada mais. Com isso, qualquer `POST`/`PATCH`/`DELETE`
   e qualquer outro módulo respondem 403.
2. **Chave.** No mesmo agente, seção Chaves de API: nome "ChatGPT —
   financeiro", validade de 90 dias (rotação). Copie a chave na hora e cole
   direto no passo 4 — não guarde em arquivo, e-mail ou chat.
3. **Teste antes do GPT** (de um terminal seu, com a chave em variável):

   ```bash
   curl -s "https://karinepaulinoadvocacia.com.br/api/painel/financeiro/resumo?from=2026-10-01&to=2026-10-31" \
     -H "Authorization: Bearer $KARINE_CHATGPT_KEY"
   # esperado: 200 com {"summary":{...}}
   curl -s -o /dev/null -w "%{http_code}\n" -X POST \
     "https://karinepaulinoadvocacia.com.br/api/painel/financeiro" \
     -H "Authorization: Bearer $KARINE_CHATGPT_KEY" -H "Content-Type: application/json" -d '{}'
   # esperado: 403
   ```

4. **GPT.** No editor de GPTs do ChatGPT (Criar → Configurar → Ações →
   nova ação). Cole o conteúdo de `chatgpt-financeiro.yaml` no
   esquema. Em **Autenticação**, escolha **API Key** e, no tipo, **Bearer**;
   cole a chave. A documentação da OpenAI confirma a opção "API Key" (a
   chave fica guardada criptografada pela OpenAI); o subtipo Bearer é o que
   aparece no editor — confira na tela ao configurar.
5. **Visibilidade: "Só eu".** Com API Key, a chave é a mesma para quem usar
   o GPT. Não compartilhe por link nem publique na loja.
6. **Instruções do GPT** (sugestão): "Você consulta o financeiro do
   escritório Karine Paulino Advocacia pelas ações obterResumoFinanceiro e
   listarLancamentosFinanceiros. Valores em reais; datas AAAA-MM-DD. Para
   totais, use obterResumoFinanceiro. Para listas, use
   listarLancamentosFinanceiros com includeCanceled=false e siga o
   nextCursor até null. Não invente valores: responda só com o que as ações
   devolverem."
7. **Validar.** Use o botão Testar de cada ação, depois pergunte: "Quanto
   recebemos em outubro de 2026?", "Quais despesas estão vencidas?",
   "Liste as receitas parciais", "Qual o saldo do mês?", "Crie uma
   despesa" (deve falhar com 403). Confira os números contra a tela do
   Financeiro.

### Limites e cuidados

- **Só HTTPS.** A OpenAI exige TLS 1.2+ na porta 443 com certificado
  público válido.
- **Tamanho e tempo.** Resposta abaixo de 100.000 caracteres e 45 s. A lista
  enxuta com `pageSize=100` fica bem abaixo disso.
- **429.** O ChatGPT recua sozinho ao receber 429 (limite de 300/min por
  chave).
- **Conversa enviada.** O ChatGPT pode mandar trechos da conversa como
  parâmetros. As rotas recusam parâmetro desconhecido (400).
- **Rotação.** Gere a chave nova, troque no GPT e revogue a antiga.
  Vazou? Revogue na hora. O log (`API_KEY_ACCESS`/`API_KEY_REJECTED`) mostra
  o uso.
