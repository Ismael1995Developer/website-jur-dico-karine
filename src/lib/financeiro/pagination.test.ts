import { describe, expect, it } from "vitest";
import {
  cursorWhere,
  decodeCursor,
  encodeCursor,
  entryOrderBy,
  InvalidCursorError,
} from "./pagination";
import type { EntrySortKey } from "./types";
import { listEntriesQuerySchema } from "./validation";

/** Item 9 — paginação estável: desempate por id e cursor keyset. */

type Row = {
  id: number;
  dueDate: Date;
  createdAt: Date;
  amount: number;
  description: string;
};

const row = (id: number, due: string): Row => ({
  id,
  dueDate: new Date(`${due}T15:00:00.000Z`),
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  amount: 100,
  description: `L${id}`,
});

// Vários lançamentos com o MESMO vencimento — o cenário que duplicava/pulava.
const ROWS: Row[] = [
  row(5, "2026-10-10"),
  row(2, "2026-10-10"),
  row(9, "2026-10-05"),
  row(1, "2026-10-10"),
  row(7, "2026-10-12"),
  row(3, "2026-10-10"),
  row(8, "2026-10-05"),
];

/** Avalia em memória o `orderBy` e o `cursorWhere` gerados (só os formatos
 * que estas funções produzem) — simula o banco. */
function compare(a: Row, b: Row, sort: EntrySortKey, order: "asc" | "desc") {
  const dir = order === "asc" ? 1 : -1;
  const value = (r: Row) =>
    sort === "dueDate" ? r.dueDate.getTime() : (r[sort] as number);
  return (value(a) - value(b)) * dir || (a.id - b.id) * dir;
}

function matches(r: Row, where: Record<string, unknown>): boolean {
  if ("OR" in where)
    return (where.OR as Record<string, unknown>[]).some((w) => matches(r, w));
  return Object.entries(where).every(([field, cond]) => {
    const actual =
      field === "dueDate"
        ? r.dueDate.getTime()
        : (r[field as keyof Row] as number);
    if (cond instanceof Date) return actual === cond.getTime();
    if (typeof cond !== "object" || cond === null) return actual === cond;
    const [[op, raw]] = Object.entries(cond);
    const expected = raw instanceof Date ? raw.getTime() : (raw as number);
    return op === "gt" ? actual > expected : actual < expected;
  });
}

function pageThrough(sort: EntrySortKey, order: "asc" | "desc", size: number) {
  const sorted = [...ROWS].sort((a, b) => compare(a, b, sort, order));
  const seen: number[] = [];
  let cursor: string | undefined;
  for (let guard = 0; guard < 20; guard += 1) {
    const filtered = cursor
      ? sorted.filter((r) =>
          matches(
            r,
            cursorWhere(decodeCursor(cursor!, sort, order)) as Record<
              string,
              unknown
            >,
          ),
        )
      : sorted;
    const page = filtered.slice(0, size);
    seen.push(...page.map((r) => r.id));
    if (page.length < size) break;
    cursor = encodeCursor(page[page.length - 1], sort, order);
  }
  return seen;
}

describe("paginação estável (item 9)", () => {
  it("orderBy sempre desempata por id na mesma direção", () => {
    expect(entryOrderBy("dueDate", "asc")).toEqual([
      { dueDate: "asc" },
      { id: "asc" },
    ]);
    expect(entryOrderBy("amount", "desc")).toEqual([
      { amount: "desc" },
      { id: "desc" },
    ]);
    expect(entryOrderBy("id", "desc")).toEqual([{ id: "desc" }]);
  });

  it.each([
    ["dueDate", "asc"],
    ["dueDate", "desc"],
    ["id", "asc"],
  ] as const)(
    "cursor percorre tudo sem duplicar nem pular (%s %s)",
    (sort, order) => {
      for (const size of [1, 2, 3]) {
        const ids = pageThrough(sort, order, size);
        expect(new Set(ids).size).toBe(ROWS.length);
        expect(ids).toHaveLength(ROWS.length);
      }
    },
  );

  it("ordem com empate é determinística: mesmo vencimento por id", () => {
    expect(pageThrough("dueDate", "asc", 2)).toEqual([8, 9, 1, 2, 3, 5, 7]);
  });

  it("cursor de outra ordenação ou corrompido é 400", () => {
    const cursor = encodeCursor(ROWS[0], "dueDate", "asc");
    expect(() => decodeCursor(cursor, "dueDate", "desc")).toThrow(
      InvalidCursorError,
    );
    expect(() => decodeCursor(cursor, "amount", "asc")).toThrow(
      InvalidCursorError,
    );
    expect(() => decodeCursor("não-é-cursor", "dueDate", "asc")).toThrow(
      InvalidCursorError,
    );
  });

  it("query: sort/order padrão, includeCanceled padrão true", () => {
    const parsed = listEntriesQuerySchema.parse({});
    expect(parsed).toMatchObject({
      sort: "dueDate",
      order: "asc",
      includeCanceled: true,
    });
    expect(
      listEntriesQuerySchema.parse({ includeCanceled: "false" })
        .includeCanceled,
    ).toBe(false);
  });

  it("query: cursor e page juntos é inválido; parâmetro desconhecido também", () => {
    expect(
      listEntriesQuerySchema.safeParse({ cursor: "abc", page: "2" }).success,
    ).toBe(false);
    expect(listEntriesQuerySchema.safeParse({ ordem: "asc" }).success).toBe(
      false,
    );
  });
});
