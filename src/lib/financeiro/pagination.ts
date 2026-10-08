/**
 * Paginação ESTÁVEL da listagem do Financeiro — funções puras.
 *
 * Toda ordenação desempata por `id` (único), então a ordem é total: duas
 * leituras seguidas nunca trocam itens de lugar entre páginas. Antes a
 * ordem era só `dueDate`, e lançamentos com o mesmo vencimento podiam
 * aparecer em duas páginas (ou em nenhuma).
 *
 * Cursor (keyset): `base64url(JSON {s, o, v, id})` do último item da página.
 * A próxima página é "depois de (v, id)" na mesma ordem — não depende de
 * OFFSET, então inserções no meio não duplicam nem pulam itens.
 */

import type { Prisma } from "@prisma/client";
import type { EntrySortKey } from "./types";

export type SortOrder = "asc" | "desc";

interface CursorPayload {
  s: EntrySortKey;
  o: SortOrder;
  v: string | number;
  id: number;
}

export class InvalidCursorError extends Error {
  readonly status = 400;
  constructor(message = "Cursor inválido ou de outra ordenação.") {
    super(message);
  }
}

type SortableRow = {
  id: number;
  dueDate: Date;
  createdAt: Date;
  amount: { toString(): string } | number;
  description: string;
};

function sortValue(row: SortableRow, sort: EntrySortKey): string | number {
  switch (sort) {
    case "dueDate":
      return row.dueDate.toISOString();
    case "createdAt":
      return row.createdAt.toISOString();
    case "amount":
      return row.amount.toString();
    case "description":
      return row.description;
    case "id":
      return row.id;
  }
}

export function encodeCursor(
  row: SortableRow,
  sort: EntrySortKey,
  order: SortOrder,
): string {
  const payload: CursorPayload = {
    s: sort,
    o: order,
    v: sortValue(row, sort),
    id: row.id,
  };
  return Buffer.from(JSON.stringify(payload)).toString("base64url");
}

export function decodeCursor(
  cursor: string,
  sort: EntrySortKey,
  order: SortOrder,
): CursorPayload {
  let payload: CursorPayload;
  try {
    payload = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
  } catch {
    throw new InvalidCursorError();
  }
  if (
    !payload ||
    payload.s !== sort ||
    payload.o !== order ||
    !Number.isInteger(payload.id) ||
    (typeof payload.v !== "string" && typeof payload.v !== "number")
  ) {
    throw new InvalidCursorError();
  }
  if (
    (sort === "dueDate" || sort === "createdAt") &&
    Number.isNaN(Date.parse(String(payload.v)))
  ) {
    throw new InvalidCursorError();
  }
  return payload;
}

/** `orderBy` total: campo pedido + `id` na mesma direção. */
export function entryOrderBy(
  sort: EntrySortKey,
  order: SortOrder,
): Prisma.FinancialEntryOrderByWithRelationInput[] {
  return sort === "id" ? [{ id: order }] : [{ [sort]: order }, { id: order }];
}

function filterValue(sort: EntrySortKey, value: string | number) {
  return sort === "dueDate" || sort === "createdAt"
    ? new Date(String(value))
    : value;
}

/** Condição "depois do cursor" na ordem (sort, id). */
export function cursorWhere(
  cursor: CursorPayload,
): Prisma.FinancialEntryWhereInput {
  const op = cursor.o === "asc" ? "gt" : "lt";
  if (cursor.s === "id") return { id: { [op]: cursor.id } };
  const value = filterValue(cursor.s, cursor.v);
  return {
    OR: [
      { [cursor.s]: { [op]: value } },
      { [cursor.s]: value, id: { [op]: cursor.id } },
    ],
  };
}
