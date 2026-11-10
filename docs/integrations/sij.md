# Integração SIJ — contrato real da API (Fase 0)

Validação feita em 2026-11-10 com o token do escritório. Foram 14 requisições, todas somente de leitura, e nada foi gravado no banco. As respostas brutas ficaram no scratchpad da sessão e foram apagadas ao fim da validação. Todos os exemplos deste documento são sintéticos.

## Endpoint

```
GET https://sij.rudu.dev/api/public/cases
X-API-Token: <token>          # único método aceito: o ?token= expirou em 2026-08-01
Accept: application/json
```

- O tempo de resposta ficou entre 50 e 450 ms.
- Não vieram headers de rate limit e nenhuma requisição recebeu 429.
- Uma requisição com `pageSize=1000` cobrindo 30 dias trouxe 100 itens e 228 KB.

## Resposta

```jsonc
{
  "officeName": "…",
  "pagination": { "page": 1, "pageSize": 50, "total": 100, "hasMore": true },
  "cases": [
    /* array plano de itens (não é array de arrays, apesar do Swagger) */
  ],
}
```

### Item de `cases[]`

O Swagger não documenta o item: ele aparece como `publicCaseItemDTO`. Os campos abaixo foram observados em 100 itens reais.

| Campo                                               | Tipo                                                                      | Observação                                                                                                         |
| --------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `id`                                                | string UUID                                                               | **Estável** entre consultas. É o id do SIJ, não o id numérico do DJEN, então não serve para deduplicar com o DJEN. |
| `numeroProcesso`                                    | string                                                                    | Sempre 20 dígitos, sem máscara.                                                                                    |
| `numeroProcessoComMascara`                          | string                                                                    | **Não é confiável**: em 76% dos itens veio igual a `numeroProcesso`, sem máscara. Mascarar com `maskCnj`.          |
| `dataDisponibilizacao`                              | `YYYY-MM-DD`                                                              | É a única data do item. Não há data de publicação nem hora.                                                        |
| `meio`                                              | string                                                                    | Sempre `"D"`.                                                                                                      |
| `meioCompleto`                                      | string                                                                    | `""` ou `"Diário de Justiça Eletrônico Nacional"`.                                                                 |
| `nomeClasse`                                        | string                                                                    | Às vezes vem com caixa inconsistente, como `AçãO TRABALHISTA - RITO SUMARíSSIMO`. Normalizar para exibir.          |
| `nomeOrgao`                                         | string                                                                    | Vara ou órgão julgador.                                                                                            |
| `siglaTribunal`                                     | string                                                                    | Na amostra: TRT4 (80), TJRS (19) e TRT12 (1).                                                                      |
| `texto`                                             | string                                                                    | Texto puro, **sem HTML e sem quebras de linha**, com 76 a 7144 caracteres (mediana de 930).                        |
| `tipoComunicacao`                                   | string                                                                    | `Intimação` (92) ou `Lista de distribuição` (8).                                                                   |
| `tipoDocumento`                                     | string                                                                    | `Notificação` (73), `Outros` (10), `Distribuição` (8), `Ato ordinatório` (5) ou `DESPACHO/DECISÃO` (4).            |
| `link`                                              | string \| null                                                            | Link para o PJe ou o eproc do tribunal. É `null` em 10% dos itens, nos processos sigilosos.                        |
| `visualizado`                                       | boolean                                                                   | Fica `false` em 98% dos itens. A consulta **não** altera esse valor.                                               |
| `advogados`                                         | `{nome, inscricoesOab:{principal:{ufOab,numeroOab}, suplementares:[]}}[]` | Vem só a advogada do escritório.                                                                                   |
| `envolvidos`                                        | `{id, nome, tipo:"advogado", inscricoesOab}[]`                            | Repete o advogado.                                                                                                 |
| `advogadosDestinatarios`, `destinatarios`, `partes` | array                                                                     | **Sempre vazios** na amostra: não há partes estruturadas.                                                          |

## Comportamentos confirmados

| ID     | Resultado                                                                                                                                                                                                        |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SIJ-01 | Com token válido: 200, com JSON no formato acima.                                                                                                                                                                |
| SIJ-02 | Sem header: 401 `{"message":"Token não informado…","error":"Unauthorized","statusCode":401}`.                                                                                                                    |
| SIJ-03 | **`date` junto com `dateFrom`/`dateTo` não gera 400**: o `date` prevalece em silêncio. O cliente nunca deve mandar os dois.                                                                                      |
| SIJ-04 | `q` com o CNJ encontra o processo **com ou sem máscara** (3 itens para o mesmo processo).                                                                                                                        |
| SIJ-05 | Paginação coerente: `total` e `hasMore` corretos e nenhuma sobreposição entre páginas.                                                                                                                           |
| SIJ-06 | Período sem dados: 200 com `cases: []`, `total: 0` e `hasMore: false`.                                                                                                                                           |
| SIJ-07 | A mesma consulta repetida devolve os mesmos ids, na mesma ordem.                                                                                                                                                 |
| SIJ-08 | **Filtro `viewed` não é confiável**: `viewed=false` e `viewed=true` devolveram `total=2` cada um, mas há 98 itens com `visualizado=false`. A consulta também não marca nada como visualizado. Não usar o filtro. |
| SIJ-09 | `tribunal=TRT4` funciona como filtro exato.                                                                                                                                                                      |
| SIJ-10 | Volume: cerca de 100 publicações em 30 dias, de 1 a 9 por dia útil, sobre 52 processos distintos.                                                                                                                |

## Implicações para a implementação

1. **Chave de idempotência:** `(provider="SIJ", externalId=id)`.
2. **Janela de busca:** sempre `dateFrom` e `dateTo`, nunca `date`. Com o volume atual, uma página de `pageSize=1000` cobre 30 dias. Manter mesmo assim a paginação por `hasMore`, com teto.
3. **Vínculo:** só pelo CNJ. A resposta não traz partes nem destinatários, então não é possível vincular pelo nome do cliente.
4. **Status próprio:** a triagem tem status próprio no ERP. `visualizado` é só informativo e o filtro `viewed` não é usado.
5. **Sigilosos:** `tipoDocumento="Outros"`, cujo texto começa com "Processo sigiloso…" e vem sem link. Classificar como `SIGILOSO`, porque o conteúdo só pode ser visto no tribunal.
6. **Distribuição:** `tipoComunicacao="Lista de distribuição"` indica um processo novo distribuído. É candidata a "Cadastrar processo a partir da publicação", com CNJ, tribunal, órgão e classe já preenchidos.
7. **Classificação:**
   - As notificações do TRT têm cabeçalho padrão ("PODER JUDICIÁRIO / JUSTIÇA DO TRABALHO…", e "para tomar ciência" aparece em 56 de 73).
   - Palavras soltas como "citado" e "intimado" aparecem em quase todas. Por isso o classificador usa primeiro `tipoComunicacao` e `tipoDocumento`, e depois frases específicas.
   - Espera-se que muitas publicações caiam em `OUTRA`. Isso confirma que as sugestões de Kanban precisam de aprovação humana.
8. **Datas e prazos:**
   - `dataDisponibilizacao` é DATE-ONLY e deve ser gravada com `toDateOnlyInstant`.
   - Pela Lei 11.419/2006, art. 4º, §§ 3º e 4º, a publicação conta no 1º dia útil seguinte à disponibilização e o prazo começa no dia útil seguinte à publicação.
   - A v1 **não calcula prazo**. Ela mostra a data de disponibilização e deixa o prazo para quem faz a triagem, usando o `Deadline` existente.

## Cobertura de dados financeiros (insumo da Fase 4)

Contagem de itens, entre os 100, cujo texto contém cada termo. Nenhum dado financeiro vem estruturado.

| Informação               | Itens | Classificação                  |
| ------------------------ | ----- | ------------------------------ |
| Valor da causa           | 0     | Indisponível                   |
| Valor em R$              | 10    | Extraível (conferência humana) |
| Acordo                   | 16    | Extraível                      |
| Homologação ("homolog…") | 6     | Extraível                      |
| Parcelas                 | 4     | Extraível                      |
| Sentença                 | 12    | Extraível                      |
| Alvará                   | 7     | Extraível                      |
| Liquidação               | 2     | Extraível                      |
| Pagamento / quitação     | 9 / 5 | Extraível                      |
| Trânsito em julgado      | 4     | Extraível                      |

## Banco de desenvolvimento

O karine_dev tem **um único processo com CNJ**, e nenhum dos 52 CNJs da amostra existe nele. Por isso:

- os testes do vínculo automático usam processos sintéticos num clone descartável;
- em dev, a caixa de publicações vai mostrar tudo como "não vinculada".
