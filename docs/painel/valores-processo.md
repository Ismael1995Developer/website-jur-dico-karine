# Valores do processo — origem e conferência

A migration é `20261111200000_process_values`, com o model `ProcessValue`.

## O que é

Cada valor jurídico do processo é registrado com quatro informações:

- **Tipo:** valor da causa, condenação, acordo homologado, liquidação/cálculos ou proposta de acordo.
- **Data de referência.**
- **Origem:** lançado à mão, ou extraído de uma publicação, com o trecho do texto de onde saiu.
- **Situação:** a conferir, confirmado ou descartado.

A seção "Valores do processo" fica no detalhe do processo.

## Regras

- **Valor extraído de publicação:** sempre nasce **a conferir**, nunca confirmado.
  - A extração roda quando uma publicação é vinculada ao processo, seja na sincronização ou à mão (`src/lib/publicacoes/values.ts`).
  - Cada "R$ x" do texto é classificado pela palavra-chave mais próxima que aparece antes dele.
  - Valores de **parcela, custas, honorários, depósito recursal e multa não entram**, porque não são o valor do processo.
  - Repetir a extração não duplica o valor: a chave de unicidade é (publicação, tipo, valor).
- **Valor lançado à mão:** nasce **confirmado**, porque quem lançou já conferiu.
- **Confirmar um "valor da causa":** só atualiza `Process.claimValue` se a pessoa pedir isso na confirmação. A alteração fica registrada na auditoria, com o valor anterior e o novo.
- **Nenhum lançamento automático:** nada cria lançamento financeiro, acordo ou pagamento. O resumo da seção (valor da causa cadastrado, total das parcelas de acordos, total recebido) é só leitura dos módulos donos.
- **Auditoria:** criar, confirmar, descartar, reabrir e editar ficam registrados no AuditLog.
- **Exclusão do processo:** um processo com valores registrados não pode ser excluído (`countProcessDependents`).
