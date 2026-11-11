/**
 * Valores do processo (Fase E) contra PostgreSQL REAL — transação sempre
 * desfeita (inRollback). Garante: extraído nasce A_CONFERIR e é idempotente;
 * confirmar "valor da causa" só mexe no processo se pedido; nada cria
 * lançamento financeiro, acordo ou pagamento.
 */
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@prisma/client";
import {
  createTestPrisma,
  DB_TEST_OPTIONS,
  inRollback,
  isLocalDb,
} from "@/lib/workflow/runtime/test-support";
import fixture from "@/lib/sij/__fixtures__/cases-sample.json";

// linkPublication lê os interruptores de automação (Setting).
vi.mock("@/lib/integracoes/settings", () => ({
  getSetting: vi.fn(async () => null),
  setSetting: vi.fn(async () => {}),
  getSettings: vi.fn(async () => ({})),
}));

const values = await import("./value-repository");
const publications = await import("@/lib/publicacoes/repository");

type Tx = Prisma.TransactionClient;
const prisma = isLocalDb ? createTestPrisma() : null;

async function seed(tx: Tx) {
  const tag = randomUUID().slice(0, 8);
  const user = await tx.user.create({
    data: {
      name: `Advogada ${tag}`,
      email: `valores-${tag}@teste.local`,
      passwordHash: "x",
      status: "ACTIVE",
      active: true,
      role: "ADMIN",
    },
  });
  const client = await tx.client.create({ data: { name: `Cliente ${tag}` } });
  const process = await tx.process.create({
    data: { clientId: client.id, area: "trabalhista", claimValue: 1000 },
  });
  const publication = await tx.courtPublication.create({
    data: {
      provider: "SIJ",
      externalId: `val-${tag}`,
      status: "NOVA",
      availableAt: new Date("2026-11-05T15:00:00Z"),
      text: fixture.cases[1].texto, // homologa acordo de R$ 20.000,00
      textHash: "h",
      payload: {},
      category: "ACORDO",
    },
  });
  return { tag, user, process, publication };
}

describe.skipIf(!isLocalDb)("valores do processo (PostgreSQL)", () => {
  afterAll(async () => prisma?.$disconnect());

  it(
    "vincular a publicação extrai o valor A_CONFERIR, sem duplicar",
    async () => {
      await inRollback(prisma!, async (tx) => {
        const s = await seed(tx);
        // Contagens DO PROCESSO: outros testes em paralelo gravam
        // lançamentos/acordos de verdade (contagem global oscila).
        const scoped = { processId: s.process.id };

        await publications.linkPublication(
          s.publication.id,
          s.process.id,
          s.user.id,
          tx,
        );
        const again = await values.extractValuesForPublication(
          {
            id: s.publication.id,
            processId: s.process.id,
            text: fixture.cases[1].texto,
            availableAt: s.publication.availableAt,
          },
          tx,
        );
        expect(again).toBe(0); // idempotente

        const summary = await values.getProcessValues(s.process.id, tx);
        expect(summary.values).toHaveLength(1);
        expect(summary.values[0]).toMatchObject({
          kind: "HOMOLOGADO",
          amount: "20000.00",
          source: "PUBLICACAO",
          status: "A_CONFERIR",
          referenceDate: "2026-11-05",
          publicationId: s.publication.id,
        });
        expect(summary.values[0].excerpt).toContain("20.000,00");
        expect(await tx.financialEntry.count({ where: scoped })).toBe(0);
        expect(await tx.agreement.count({ where: scoped })).toBe(0);
      });
    },
    DB_TEST_OPTIONS.timeout,
  );

  it(
    "confirmar valor da causa só atualiza o processo quando pedido",
    async () => {
      await inRollback(prisma!, async (tx) => {
        const s = await seed(tx);
        const causa = await tx.processValue.create({
          data: {
            processId: s.process.id,
            kind: "CAUSA",
            amount: 85432.1,
            source: "PUBLICACAO",
            publicationId: s.publication.id,
            status: "A_CONFERIR",
          },
        });
        const condenacao = await tx.processValue.create({
          data: {
            processId: s.process.id,
            kind: "CONDENACAO",
            amount: 12300,
            source: "PUBLICACAO",
            publicationId: s.publication.id,
            status: "A_CONFERIR",
          },
        });

        await expect(
          values.updateProcessValue(
            s.process.id,
            condenacao.id,
            { action: "confirm", updateClaimValue: true },
            s.user.id,
            tx,
          ),
        ).rejects.toMatchObject({ status: 400 });

        const confirmed = await values.updateProcessValue(
          s.process.id,
          causa.id,
          { action: "confirm", updateClaimValue: true },
          s.user.id,
          tx,
        );
        expect(confirmed).toMatchObject({ status: "CONFIRMADO" });
        expect(confirmed.confirmedBy).toBe(s.user.name);
        const process = await tx.process.findUniqueOrThrow({
          where: { id: s.process.id },
        });
        expect(process.claimValue?.toFixed(2)).toBe("85432.10");
        expect(
          await tx.auditLog.count({
            where: {
              action: "PROCESS_VALUE_CONFIRM",
              entityId: String(causa.id),
            },
          }),
        ).toBe(1);

        // Confirmar de novo: 409; descartar e reabrir voltam a conferir.
        await expect(
          values.updateProcessValue(
            s.process.id,
            causa.id,
            { action: "confirm" },
            s.user.id,
            tx,
          ),
        ).rejects.toMatchObject({ status: 409 });
        const discarded = await values.updateProcessValue(
          s.process.id,
          condenacao.id,
          { action: "discard", note: "valor de outra reclamada" },
          s.user.id,
          tx,
        );
        expect(discarded).toMatchObject({
          status: "DESCARTADO",
          note: "valor de outra reclamada",
        });
        const reopened = await values.updateProcessValue(
          s.process.id,
          condenacao.id,
          { action: "reopen" },
          s.user.id,
          tx,
        );
        expect(reopened.status).toBe("A_CONFERIR");
      });
    },
    DB_TEST_OPTIONS.timeout,
  );

  it(
    "valor manual nasce confirmado; valor de outro processo não é alcançável",
    async () => {
      await inRollback(prisma!, async (tx) => {
        const s = await seed(tx);
        const manual = await values.createManualValue(
          s.process.id,
          {
            kind: "ACORDO",
            amount: "5000.00",
            referenceDate: "2026-11-01",
            note: "proposta",
          },
          s.user.id,
          tx,
        );
        expect(manual).toMatchObject({
          kind: "ACORDO",
          amount: "5000.00",
          source: "MANUAL",
          status: "CONFIRMADO",
          referenceDate: "2026-11-01",
        });
        const other = await tx.process.create({
          data: { clientId: s.process.clientId, area: "civil" },
        });
        await expect(
          values.updateProcessValue(
            other.id,
            manual.id,
            { action: "reopen" },
            s.user.id,
            tx,
          ),
        ).rejects.toMatchObject({ status: 404 });
      });
    },
    DB_TEST_OPTIONS.timeout,
  );
});
