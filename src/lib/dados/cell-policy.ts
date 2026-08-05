/**
 * Aplica a política de células vazias (ignorar/limpar) na hora de montar o
 * input de atualização a partir de uma linha mapeada. Uma coluna que nunca
 * foi mapeada para este import não deve ser tocada de jeito nenhum — só
 * colunas presentes em `row` (mapeadas) respeitam a política.
 */
import type { EmptyCellPolicy, MappedRow } from "./types";

/**
 * @returns `undefined` (não mexe) quando a coluna não foi mapeada, ou
 * quando a célula está vazia e a política é IGNORE; `null` (limpar) quando
 * a célula está vazia e a política é CLEAR; senão o valor parseado.
 */
export function cellPolicyValue<T>(
  row: MappedRow,
  key: string,
  parse: (raw: unknown) => T | undefined,
  policy: EmptyCellPolicy,
): T | null | undefined {
  if (!(key in row)) return undefined;
  const parsed = parse(row[key]);
  if (parsed !== undefined) return parsed;
  return policy === "CLEAR" ? null : undefined;
}

/**
 * Para campos obrigatórios (nunca apagados, mesmo com política CLEAR):
 * célula vazia é sempre ignorada.
 */
export function requiredCellValue<T>(
  row: MappedRow,
  key: string,
  parse: (raw: unknown) => T | undefined,
): T | undefined {
  if (!(key in row)) return undefined;
  return parse(row[key]);
}
