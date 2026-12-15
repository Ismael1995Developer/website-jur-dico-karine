/**
 * DATA-02 contra PostgreSQL REAL de teste (dados 100% fictícios).
 * Só roda com INVENTARIO_TEST_URL apontando para um banco `*_test` local;
 * nunca usa o DATABASE_URL do .env.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { pgAdapter } from "../prisma-client";
import { inventariar } from "./datas-inventario";

const URL_TESTE = process.env.INVENTARIO_TEST_URL ?? "";
const banco = (() => {
  try {
    return new URL(URL_TESTE).pathname.slice(1);
  } catch {
    return "";
  }
})();
const habilitado = banco.endsWith("_test");

const AGORA = new Date("2026-10-26T15:00:00.000Z");
const ANTES = new Date("2026-08-15T12:00:00.000Z");
const DEPOIS = new Date("2026-10-05T12:00:00.000Z");

describe.skipIf(!habilitado)("inventariar (banco de teste)", () => {
  const queries: string[] = [];
  const client = new PrismaClient({
    adapter: pgAdapter(URL_TESTE || undefined),
    log: [{ emit: "event", level: "query" }],
  });
  client.$on("query", (e) => queries.push(e.query));
  const ids = { clientes: [] as number[] };

  beforeAll(async () => {
    const cliente = await client.client.create({
      data: { name: "Cliente Ficticio Inventario" },
    });
    ids.clientes.push(cliente.id);
    const proc = await client.process.create({
      data: {
        clientId: cliente.id,
        area: "trabalhista",
        processNumber: "11111111111111111111",
      },
    });
    await client.hearing.createMany({
      data: [
        {
          processId: proc.id,
          date: new Date("2026-11-10T14:00:00Z"),
          type: "UNA",
          createdAt: ANTES,
        },
        {
          processId: proc.id,
          date: new Date("2026-11-10T14:00:00Z"),
          type: "UNA",
          createdAt: DEPOIS,
        },
      ],
    });
    await client.deadline.createMany({
      data: [
        {
          processId: proc.id,
          title: "P1",
          dueDate: new Date("2026-11-20T00:00:00Z"),
          createdAt: ANTES,
          googleEventId: "g",
        },
        {
          processId: proc.id,
          title: "P2",
          dueDate: new Date("2026-11-20T03:00:00Z"),
          createdAt: ANTES,
        },
        {
          processId: proc.id,
          title: "P3",
          dueDate: new Date("2026-11-20T15:00:00Z"),
          createdAt: DEPOIS,
        },
      ],
    });
  });

  afterAll(async () => {
    // Process -> Hearing/Deadline em cascata; Client não cascateia.
    await client.process.deleteMany({
      where: { clientId: { in: ids.clientes } },
    });
    await client.client.deleteMany({ where: { id: { in: ids.clientes } } });
    await client.$disconnect();
  });

  it("classifica os formatos conhecidos e ignora os corrigidos", async () => {
    const itens = await inventariar(client, { agora: AGORA });
    const meus = itens.filter(
      (i) => i.tipo === "audiencia" || i.tipo === "prazo",
    );
    const grupos = meus
      .map((i) => `${i.grupo}:${i.tipo}:${i.padraoUtc}`)
      .sort();
    expect(grupos).toEqual(
      expect.arrayContaining([
        "H1:audiencia:outro",
        "H2:prazo:00:00Z",
        "H3:prazo:00:00Z",
        "H3:prazo:03:00Z",
      ]),
    );
    expect(meus.some((i) => i.padraoUtc === "15:00Z")).toBe(false);
  });

  it("CNJ só aparece com incluirCnj", async () => {
    const sem = await inventariar(client, { agora: AGORA });
    expect(sem.every((i) => i.processNumber === "")).toBe(true);
    const com = await inventariar(client, { agora: AGORA, incluirCnj: true });
    expect(com.some((i) => i.processNumber === "11111111111111111111")).toBe(
      true,
    );
  });

  it("respeita o período por createdAt", async () => {
    const itens = await inventariar(client, {
      agora: AGORA,
      de: new Date("2026-09-01T00:00:00Z"),
    });
    expect(itens).toEqual([]);
  });

  it("emite só SELECT dentro de transação READ ONLY e não altera contagens", async () => {
    const antes = await contagens(client);
    queries.length = 0;
    await inventariar(client, { agora: AGORA });
    const depois = await contagens(client);
    expect(depois).toEqual(antes);

    const sql = queries.map((q) => q.trim().toUpperCase());
    expect(sql.some((q) => /^(INSERT|UPDATE|DELETE)\b/.test(q))).toBe(false);
    const iReadOnly = sql.findIndex((q) =>
      q.startsWith("SET TRANSACTION READ ONLY"),
    );
    const iPrimeiroSelect = sql.findIndex((q) => q.startsWith("SELECT"));
    expect(iReadOnly).toBeGreaterThanOrEqual(0);
    expect(iReadOnly).toBeLessThan(iPrimeiroSelect);
  });
});

async function contagens(client: PrismaClient) {
  const [h, d, p, c] = await Promise.all([
    client.hearing.count(),
    client.deadline.count(),
    client.process.count(),
    client.client.count(),
  ]);
  return { h, d, p, c };
}
