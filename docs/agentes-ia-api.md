# Agentes de IA — acesso à API por chave

Como um agente de IA (Claude, n8n, um script) opera o sistema em nome próprio.
Decisão do proprietário de 2026-10-07. Código em `src/lib/api-keys/`,
autenticação em `src/lib/auth.ts` (`requireAuth`).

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
| Financeiro | `/financeiro`, `/financeiro/[id]`, `/financeiro/recorrencias/*`, `/financeiro/visao-geral` | Financeiro |
| Rentabilidade | `/rentabilidade/*` | Rentabilidade |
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
| Apoio | `/usuarios/basico`, `/advogados`, `/partes-contrarias`, `/publicacoes`, `/tags`, `GET /config/opcoes` | qualquer agente (`/tags` exige cargo) |

Todas as rotas acima ficam sob `/api/painel`.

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
{"partners":[{"lawyerId":4},{"lawyerId":7,"percentage":50,"includeSuccumbency":true}]}
```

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
atual, se ainda estiver em aberto. Meses pagos ou passados nunca mudam. As
ocorrências são geradas até 12 meses à frente.

## 3. Respostas de erro

| Status | Quando |
| --- | --- |
| 400 | Corpo/parâmetro inválido ou campo não reconhecido (a mensagem nomeia o campo). |
| 401 | Chave ausente, errada, revogada, expirada, agente desativado/suspenso, ou vínculo com o escritório desativado. A resposta nunca diz qual. |
| 403 | O cargo/permissões do agente não liberam aquela ação, ou a rota é de administração. Em acordos e clientes, também quando o escopo do agente (Próprios/Departamento) não alcança o responsável do registro — veja abaixo. Parceiro no acordo exige também Processos › Editar. |
| 409 | `CONFIRMATION_REQUIRED` (reenvie com `confirm`) ou conflito de estado (ex.: parcela já paga). |
| 429 | Mais de 300 requisições por minuto com a mesma chave. Espere e tente de novo. |

**403 em só alguns acordos.** A leitura de um acordo compara o escopo de
`Acordos › Ver` do agente com o **responsável** do acordo. Com escopo
Próprios/Departamento, acordo sem responsável (ou de outro departamento) é
negado. Para o agente ler todos os acordos do escritório, defina
**Acordos › Ver = Todos** na matriz dele, sem mexer em Editar/Criar/Excluir.
O diagnóstico e o ajuste revisado estão em
`prisma/data-fixes/financeiro/acesso-agente-acordos.ts`.

**Lista de clientes vazia / 403 em cliente.** É a mesma regra, com o
responsável do cliente: com escopo Próprios/Departamento, o agente só vê
clientes dos quais ele (ou o departamento) é responsável. Clientes antigos
criados pelo agente nasceram sem responsável e ficam invisíveis para ele.
Para buscar antes de criar, defina **Clientes › Ver = Todos** (só leitura).
O mesmo script faz isso com `--conceder=clients`.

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
