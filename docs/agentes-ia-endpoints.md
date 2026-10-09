# API dos agentes de IA — URLs e endpoints

Referência das rotas que um agente de IA usa para consultar e ajustar o
sistema da Karine Paulino Advocacia. Regras de negócio, matriz e contrato de
escrita em detalhe: [`agentes-ia-api.md`](./agentes-ia-api.md). Contrato
OpenAPI só leitura (ChatGPT): [`openapi/chatgpt-financeiro.yaml`](./openapi/chatgpt-financeiro.yaml).

## 1. Acesso

| Item | Valor |
| --- | --- |
| URL base | `https://karinepaulinoadvocacia.com.br/api/painel` |
| Autenticação | `Authorization: Bearer <chave do agente>` |
| Corpo | JSON, `Content-Type: application/json` |
| Limite | 300 requisições por minuto por chave (429 acima disso) |

A chave é gerada em Configurações → Usuários → Editar agente de IA → Chaves
de API. Ela só aparece uma vez: guarde no cofre do agente, nunca em código,
log, e-mail ou chat.

```bash
export KARINE_API_KEY="..."   # só no ambiente do agente
curl -s "https://karinepaulinoadvocacia.com.br/api/painel/financeiro/resumo" \
  -H "Authorization: Bearer $KARINE_API_KEY"
```

O que a chave pode fazer é exatamente o que está marcado na matriz do agente.
Nas tabelas abaixo, a coluna **Permissão** usa os nomes da matriz
(Módulo › Ação). Sem a caixa, a rota responde 403.

## 2. Convenções

- **Datas:** `AAAA-MM-DD` (ex.: `2026-10-05`).
- **Mês de competência e "a partir de":** `MM-AAAA` ou `MM/AAAA` (ex.:
  `09-2026`).
- **Valores:** número em reais (`1500.5`) ou texto brasileiro (`"1.500,50"`).
- **Campos desconhecidos são recusados** (400 com o nome do campo). Nunca
  mande campos "a mais" esperando que sejam ignorados.
- **Campo obrigatório ausente:** 400 com `missingFields`.
- **Avisos que pedem confirmação:** 409 `CONFIRMATION_REQUIRED` com
  `warnings[].code`. Revise e reenvie o mesmo corpo com
  `"confirm":["CODIGO"]`.
- **Paginação estável:** use `cursor` com o `nextCursor` da resposta até vir
  `null`.

| Status | Significado |
| --- | --- |
| 200 / 201 | OK / criado |
| 400 | Corpo ou parâmetro inválido (a mensagem diz o campo) |
| 401 | Chave ausente, inválida, revogada ou agente inativo |
| 403 | Sem a caixa na matriz, ou fora do escopo (Próprios/Departamento) |
| 404 | Registro não existe neste escritório |
| 409 | Confirmação necessária ou conflito de estado |
| 429 | Limite de requisições |

## 3. Financeiro

### Lançamentos

| Método | URL | Permissão | Para quê |
| --- | --- | --- | --- |
| GET | `/financeiro` | Financeiro › Ver | Lista completa, com filtros |
| GET | `/financeiro/lancamentos` | Financeiro › Ver | Lista enxuta (mesmos filtros) |
| GET | `/financeiro/resumo` | Financeiro › Ver | Cards: recebido, a receber, pago, a pagar, saldo |
| GET | `/financeiro/visao-geral?from=&to=` | Financeiro › Ver | Visão geral do período |
| GET | `/financeiro/{id}` | Financeiro › Ver | Lançamento, parcelas do título e recorrência |
| POST | `/financeiro` | Financeiro › Criar | Criar receita ou despesa |
| PATCH | `/financeiro/{id}` | Financeiro › Editar | Editar, dar baixa, reabrir, cancelar, competência |
| DELETE | `/financeiro/{id}` | Financeiro › Excluir | Excluir parcela (`?scope=title` = título inteiro) |

**Filtros de `GET /financeiro` e `/financeiro/lancamentos`:** `q`, `type`
(`receita`/`despesa`), `status` (`pago`, `parcial`, `vencido`, `pendente`,
`cancelado`, `aberto`), `clientId`, `from`, `to`, `sort` (`dueDate`,
`createdAt`, `amount`, `description`, `id`), `order` (`asc`/`desc`),
`pageSize` (1–100), `page` ou `cursor`, `includeCanceled` (`true`/`false`).

**Filtros de `GET /financeiro/resumo`:** `from`, `to`, `clientId`. O período
recorta pela competência; sem competência, pelo vencimento.

**`POST /financeiro`**

| Campo | Obrigatório | Observação |
| --- | --- | --- |
| `type` | sim | `receita` ou `despesa` |
| `description` | sim | 2–255 caracteres |
| `amount` | sim | valor total |
| `dueDate` | sim | `AAAA-MM-DD` |
| `clientId` | só receita | busque antes em `GET /clientes?q=` |
| `category` | não | ver categorias abaixo |
| `paymentMethod` | não | `pix`, `transferencia`, `dinheiro`, `boleto`, `cartao`, `cheque` |
| `processId` | não | processo do mesmo cliente |
| `notes` | não | até 2000 caracteres |
| `installmentCount` | não | 2–120 gera título parcelado |
| `status` | não | `pendente` (padrão), `pago`, `parcial` (só avulso) |
| `paidAt` | com pago/parcial | não pode ser futuro |
| `paidAmount` | com parcial | menor que `amount` |
| `competenceMonth` | não | `MM-AAAA`; vazio = mês do vencimento |
| `confirm` | não | códigos de aviso confirmados |

Categorias de receita: `honorarios_contratuais`, `honorarios_sucumbenciais`,
`honorarios_exito`, `consulta`, `cobranca`, `acordo`, `outros`.
Categorias de despesa: `pro_labore`, `salarios`, `prestadores`, `aluguel`,
`condominio`, `energia`, `internet_telefonia`, `softwares_sistemas`,
`contabilidade`, `impostos`, `marketing_publicidade`, `tarifas_bancarias`,
`materiais`, `deslocamento`, `custas_processuais`, `correspondentes`,
`reembolsos`, `outros`.

> Toda retirada da Karine, inclusive gasto pessoal pago no cartão da Kelly,
> é `pro_labore`.

**`PATCH /financeiro/{id}`**: `description`, `amount`, `dueDate`,
`category`, `paymentMethod`, `notes`, `clientId`, `processId` (`null`
desvincula), `paid` + `paidAt` + `paidAmount` (baixa; valor menor = parcial;
`paid:false` reabre), `canceled` + `cancelReason` (cancelar sem apagar;
`canceled:false` reabre), `competenceMonth` (`MM-AAAA`; `null` limpa),
`confirm`.

> Repasse a parceiro **não** é lançado aqui: `partnerPayoutInstallmentId`,
> `partnerLawyerId` e `partnerId` dão 400. Use a rota de repasse da parcela
> do acordo (seção 4).

### Despesas recorrentes

| Método | URL | Permissão | Para quê |
| --- | --- | --- | --- |
| GET | `/financeiro/recorrencias?status=` | Financeiro › Ver | Listar (`ATIVA`, `PAUSADA`, `ENCERRADA`) |
| GET | `/financeiro/recorrencias/{id}` | Financeiro › Ver | Regra e ocorrências |
| POST | `/financeiro/recorrencias` | Financeiro › Criar | Criar regra (gera até o fim de M+2) |
| PATCH | `/financeiro/recorrencias/{id}` | Financeiro › Editar | Editar regra e propagar |
| POST | `/financeiro/recorrencias/{id}/pausar` | Financeiro › Editar | Pausar (cancela futuras, não apaga) |
| POST | `/financeiro/recorrencias/{id}/reativar` | Financeiro › Editar | Reativar |
| POST | `/financeiro/recorrencias/{id}/encerrar` | Financeiro › Editar | Encerrar |
| DELETE | `/financeiro/recorrencias/{id}` | Financeiro › Excluir | Só regra sem nenhum lançamento |
| POST | `/financeiro/recorrencias/sincronizar` | Financeiro › Criar | Gerar meses que faltam até M+2 |

**`POST /financeiro/recorrencias`**: `description`, `amount`, `category`,
`frequency` (`MONTHLY`, `WEEKLY`, `YEARLY`), `startDate` são obrigatórios.
Opcionais: `interval` (padrão 1), `endDate`, `dueDay` (1–31; não vale para
semanal), `paymentMethod`, `notes`, `competenceOffsetMonths` (−12 a 0; `-1`
= competência do mês anterior).

**`PATCH /financeiro/recorrencias/{id}`**: `description`, `amount`,
`category`, `paymentMethod`, `notes`, `dueDay`, `competenceOffsetMonths`, e
o alcance:

- sem alcance: só meses futuros;
- `"applyTo":"current_and_future"`: inclui o mês atual, se em aberto;
- `"fromPeriod":"MM-AAAA"`: "esta e as próximas", do mês informado em diante
  (não aceita mês anterior ao atual; não combina com `applyTo`).

Meses pagos, passados e lançamentos alterados à mão nunca mudam.

## 4. Acordos

| Método | URL | Permissão | Para quê |
| --- | --- | --- | --- |
| GET | `/acordos` | Acordos › Ver | Listar com filtros |
| GET | `/acordos/{id}` | Acordos › Ver | Acordo, parcelas, parceiros |
| POST | `/acordos` | Acordos › Criar (+ Processos › Editar se mandar `partners`) | Criar acordo |
| PATCH | `/acordos/{id}` | Acordos › Editar (+ Processos › Editar se mandar `partners`) | Processo, responsável, observações, parceiros |
| PATCH | `/acordos/{id}/parcelas/{parcelaId}` | Acordos › Editar | Valor, vencimento, honorário, baixa, cancelar |
| POST | `/acordos/{id}/parcelas/{parcelaId}/repasses` | Acordos › Editar | Pagar repasse ao parceiro |
| POST | `/acordos/{id}/cancelar` | Acordos › Editar | Cancelar acordo |
| DELETE | `/acordos/{id}` | Acordos › Excluir | Excluir acordo |

O escopo de Acordos (Próprios/Departamento/Todos) é comparado com o
responsável do acordo. Para o agente enxergar todos: Acordos › Ver = Todos
na matriz.

**Filtros de `GET /acordos`:** `q`, `clientId`, `processId`,
`responsibleId`, `status` (`pendente`, `em_andamento`, `parcial`,
`quitado`, `atrasado`, `cancelado`), `from`, `to`, `createdFrom`,
`createdTo`, `sort` (`client`, `amount`, `dueDate`, `installmentCount`,
`status`, `createdAt`, `agreementNumber`), `direction`, `page`,
`periodMonth`, `periodYear`.

**`POST /acordos`**

```json
{
  "clientId": 12,
  "processId": 34,
  "responsibleId": 5,
  "notes": "Acordo homologado",
  "installments": [
    { "dueDate": "2026-11-10", "baseAmount": 3000, "feeAmount": 900 },
    { "dueDate": "2026-12-10", "baseAmount": 3000, "feeAmount": 900 }
  ],
  "partners": [{ "lawyerId": 4 }]
}
```

Cada parcela: `dueDate` e `baseAmount` obrigatórios; opcionais
`adjustmentAmount`, `discountAmount`, `customNote`, `feeAmount` (padrão =
valor da parcela), `succumbencyFeeAmount`, `feeOverrideReason` (obrigatório,
mínimo 10 caracteres, se o honorário passar do valor da parcela).

**Parceiros (`partners`)** — gravados no vínculo do processo, valem para
todos os acordos dele. Só inclui ou atualiza; nunca remove.

| Campo | Obrigatório | Valores |
| --- | --- | --- |
| `lawyerId` | sim | id de `GET /advogados-parceiros` |
| `percentage` | não | 0–100 (padrão do cadastro: Juliano 40, demais 50) |
| `includeSuccumbency` | não | `true`/`false` (padrão: inclui) |
| `participationType` | não | `percentual_contratual`, `percentual_sucumbencia`, `percentual_ambos` |

**`PATCH /acordos/{id}/parcelas/{parcelaId}`**: `baseAmount`,
`adjustmentAmount`, `discountAmount`, `customNote`, `dueDate`, `feeAmount`,
`succumbencyFeeAmount`, `feeOverrideReason`, `paid` + `paidAt` +
`paidAmount` (baixa; menor = parcial), `canceled` + `cancelReason`,
`confirmPaidEdit` (obrigatório para mudar valor/vencimento de parcela já
recebida), `confirm`.

**`POST /acordos/{id}/parcelas/{parcelaId}/repasses`** — único caminho para
pagar a parte do parceiro de uma parcela de acordo (desconta uma vez só):

```json
{ "partnerId": 4, "paidAt": "2026-10-05", "paymentMethod": "pix" }
```

`partnerId` é o id do vínculo do parceiro no processo (veja
`GET /processos/{id}/parceiros`). Sem `amount`, paga todo o saldo devido
(parte do parceiro × fração recebida − já repassado). Parcela não recebida:
409. Acima do devido: 400.

**`POST /acordos/{id}/cancelar`**: `{"reason":"..."}` (3–500 caracteres).

**Status da parcela:** `status` (acordo) e `financeStatus` (Financeiro).
`previsto` e `pendente` → `pendente`; `atrasado` → `vencido`; `parcial`,
`pago` e `cancelado` iguais.

## 5. Clientes

| Método | URL | Permissão | Para quê |
| --- | --- | --- | --- |
| GET | `/clientes?q=` | Clientes › Ver | Buscar por nome, CPF, CNPJ, e-mail ou telefone |
| GET | `/clientes/{id}` | Clientes › Ver | Detalhe |
| GET | `/clientes/{id}/resultado-financeiro` | Financeiro › Ver | Resultado financeiro do cliente |
| POST | `/clientes` | Clientes › Criar | Criar cliente |
| PATCH | `/clientes/{id}` | Clientes › Editar | Atualizar |
| POST | `/clientes/converter` | Clientes › Criar | Converter lead em cliente |

**Filtros de `GET /clientes`:** `q`, `type` (`PF`/`PJ`), `status`
(`active`/`inactive`), `createdFrom`, `createdTo`, `page`.

**`POST /clientes`**: `type` (`PF`/`PJ`) e `name` obrigatórios; `cnpj`
obrigatório para PJ. Opcionais: `cpf`, `rg`, `email`, `phone`,
`cellphone`, `whatsapp`, `birthDate`, endereço (`zipCode`, `address`,
`number`, `complement`, `neighborhood`, `city`, `state`, `country`),
`profession`, `notes`, entre outros.

Regras para o agente:

- **Busque antes de criar** (`GET /clientes?q=`). Nunca lance honorário de
  uma pessoa num cliente genérico.
- Cliente criado pelo agente nasce com ele como responsável.
- **Arquivar cliente criado por engano:** `PATCH /clientes/{id}` com
  exatamente `{"isActive":false}`, só se foi o próprio agente que criou e o
  cliente não tem vínculo. O agente não exclui clientes.

## 6. Processos

| Método | URL | Permissão | Para quê |
| --- | --- | --- | --- |
| GET | `/processos` | Processos › Ver | Listar (`q`, `clientId`, `area`, `status`, `excludeArchived=1`, `tagIds`, `page`) |
| GET | `/processos/{id}` | Processos › Ver | Detalhe |
| GET | `/processos/{id}/parceiros` | Processos › Ver | Parceiros do processo (id do vínculo = `partnerId`) |
| POST | `/processos/{id}/parceiros` | Processos › Editar | Vincular parceiro |
| PATCH | `/processos/{id}/parceiros/{partnerId}` | Processos › Editar | Alterar participação |
| DELETE | `/processos/{id}/parceiros/{partnerId}` | Processos › Editar | Remover vínculo |
| GET | `/processos/{id}/honorarios` | Processos › Ver | Honorários contratuais |
| POST | `/processos/{id}/honorarios` | Processos › Editar | Criar configuração de honorário |
| PATCH | `/processos/{id}/honorarios/{feeId}` | Processos › Editar | Alterar |
| DELETE | `/processos/{id}/honorarios/{feeId}` | Processos › Editar | Remover |
| GET | `/processos/{id}/sucumbencia` | Processos › Ver | Sucumbência |
| PUT | `/processos/{id}/sucumbencia` | Processos › Editar | Definir sucumbência |
| POST | `/processos/{id}/parceiros/{partnerId}/repasses` | Processos › Editar | Repasse **fora de acordo** (cria despesa a pagar) |
| GET | `/advogados` | Processos › Ver ou Audiências › Ver | Usuários ativos (para `responsibleId`) |

> Processos › Editar é concedida ao agente só sob pedido. As rotas de
> parceiros, honorários, sucumbência e repasses do processo não checam
> escopo: com ela o agente altera qualquer processo.

**Vincular parceiro (`POST /processos/{id}/parceiros`)**: `lawyerId` e
`participationType` (`percentual_contratual`, `percentual_sucumbencia`,
`percentual_ambos`, `fixo`) obrigatórios; `percentage`, `fixedAmount`
(obrigatório se `fixo`), `includeSuccumbency`, `agreementDate`, `notes`.
`PATCH` aceita os mesmos campos, todos opcionais. Mudar o percentual muda a
participação em **todos** os acordos e lançamentos do processo.

> **Repasse por processo:** use só para processo **sem acordo**. Em processo
> com acordo, pague pela parcela (`/acordos/{id}/parcelas/{parcelaId}/repasses`).
> Esta rota não abate a parte do parceiro na parcela e pode pagar em dobro.

**Honorários (`POST /processos/{id}/honorarios`)**: `kind` (`percentual`,
`fixo`, `recorrente`); `percentage` (percentual), `fixedAmount` +
`fixedPaymentPlan` (`avista`, `parcelado`, `com_entrada`) (fixo);
`recurringAmount`, `recurringFrequency` (`semanal`, `quinzenal`, `mensal`,
`bimestral`, `trimestral`, `semestral`, `anual`, `personalizada`),
`recurringStartDate`, `recurringEndDate`, `recurringOccurrences`,
`recurringDueDay`, `recurringAutoRenew` (recorrente); `notes`.

**Sucumbência (`PUT /processos/{id}/sucumbencia`)**: `hasProvision`
(obrigatório); com previsão: `type` (`fixo`/`percentual`), `fixedAmount` ou
`percentage` + `baseType` (`valor_causa`, `valor_condenacao`,
`valor_acordo`, `manual`) + `manualBaseAmount` (manual/condenação);
`estimatedAmount`, `definedAmount`, `definedAt`, `status` (`nao_definido`,
`estimado`, `deferido`, `em_cobranca`, `recebido`, `cancelado`), `notes`.

## 7. Advogados parceiros (cadastro)

| Método | URL | Permissão | Para quê |
| --- | --- | --- | --- |
| GET | `/advogados-parceiros` | Advogados parceiros › Ver | Listar |
| POST | `/advogados-parceiros` | Advogados parceiros › Criar | Cadastrar |
| PATCH | `/advogados-parceiros/{id}` | Advogados parceiros › Editar | Alterar ou desativar (`active:false`) |

Campos: `name` (obrigatório no POST), `oab`, `email`, `phone`, `notes`,
`defaultPercentage` (0–100; `null` remove), `defaultIncludeSuccumbency`.

## 8. Rentabilidade (só leitura)

| Método | URL | Permissão |
| --- | --- | --- |
| GET | `/rentabilidade/resumo` | Rentabilidade › Ver |
| GET | `/rentabilidade/clientes` e `/rentabilidade/clientes/{id}` | Rentabilidade › Ver |
| GET | `/rentabilidade/processos` e `/rentabilidade/processos/{id}` | Rentabilidade › Ver |
| GET | `/rentabilidade/canais`, `/rentabilidade/origem-leads`, `/rentabilidade/marketing`, `/rentabilidade/qualidade-dados` | Rentabilidade › Ver |
| GET | `/rentabilidade/exportar/clientes`, `/processos`, `/marketing` | Rentabilidade › Exportar |

Período: `kind` (`month`, `quarter`, `year`, `custom`) com `year`, `month`,
`quarter` ou `from`/`to`. Filtros: `responsibleId`, `area`, `clientId`,
`processId`, `channel`.

## 9. Ajustes mais comuns

**Baixa parcial de uma despesa**

```bash
curl -X PATCH "$BASE/financeiro/278" -H "Authorization: Bearer $KARINE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"paid":true,"paidAt":"2026-10-05","paidAmount":500}'
```

`paidAmount` é o total pago até agora; o saldo fica em aberto.

**Corrigir a competência (pró-labore de setembro pago em outubro)**

```bash
curl -X PATCH "$BASE/financeiro/228" -H "Authorization: Bearer $KARINE_API_KEY" \
  -H "Content-Type: application/json" -d '{"competenceMonth":"09-2026"}'
```

**Mudar o valor da recorrência a partir de novembro**

```bash
curl -X PATCH "$BASE/financeiro/recorrencias/7" -H "Authorization: Bearer $KARINE_API_KEY" \
  -H "Content-Type: application/json" -d '{"amount":71,"fromPeriod":"11-2026"}'
```

**Pagar o repasse do parceiro numa parcela recebida**

```bash
curl -X POST "$BASE/acordos/12/parcelas/55/repasses" -H "Authorization: Bearer $KARINE_API_KEY" \
  -H "Content-Type: application/json" -d '{"partnerId":4,"paidAt":"2026-10-05"}'
```

**Cancelar um lançamento sem apagar**

```bash
curl -X PATCH "$BASE/financeiro/301" -H "Authorization: Bearer $KARINE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"canceled":true,"cancelReason":"Lançado em duplicidade"}'
```

**Registrar receita de honorário (buscando o cliente antes)**

```bash
curl -s "$BASE/clientes?q=Maria%20Souza" -H "Authorization: Bearer $KARINE_API_KEY"
curl -X POST "$BASE/financeiro" -H "Authorization: Bearer $KARINE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"type":"receita","description":"Honorários consulta","amount":800,"dueDate":"2026-10-15","clientId":45,"category":"consulta"}'
```

Nos exemplos, `BASE=https://karinepaulinoadvocacia.com.br/api/painel`.

## 10. Fora do alcance do agente

Mesmo marcadas na matriz, estas rotas respondem 403 para chave de agente:

- administração: usuários, cargos, departamentos, configurações, log de
  auditoria e chaves de API;
- rotas só de Administrador: importação em massa, integrações (Google,
  Meta, DJEN), cadastro de opções do sistema, criar/editar etapas do quadro
  de Ações, excluir ação e excluir modelo de documento;
- exportação em massa (`/dados/*`);
- perfil, senha e troca de escritório.

O agente também não exclui clientes. Detalhes em
[`agentes-ia-api.md`](./agentes-ia-api.md#4-o-que-o-agente-nunca-faz).
