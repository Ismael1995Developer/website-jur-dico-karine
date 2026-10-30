import { describe, it, expect } from "vitest";
import { futurePaymentError } from "./date-guards";
import { createEntrySchema, updateEntrySchema } from "./validation";

describe("createEntrySchema", () => {
  it("aceita uma receita avulsa e normaliza o valor", () => {
    const r = createEntrySchema.safeParse({
      type: "receita",
      description: "Honorários iniciais",
      amount: "1500,50",
      dueDate: "2026-07-01",
      clientId: 1,
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.amount).toBe(1500.5);
  });

  it("rejeita valor não positivo", () => {
    const r = createEntrySchema.safeParse({
      type: "receita",
      description: "Honorários",
      amount: "0",
      dueDate: "2026-07-01",
    });
    expect(r.success).toBe(false);
  });

  it("rejeita lançamento sem vencimento", () => {
    const r = createEntrySchema.safeParse({
      type: "despesa",
      description: "Custas processuais",
      amount: "100",
    });
    expect(r.success).toBe(false);
  });

  it("rejeita tipo inválido", () => {
    const r = createEntrySchema.safeParse({
      type: "outro",
      description: "Teste",
      amount: "100",
      dueDate: "2026-07-01",
    });
    expect(r.success).toBe(false);
  });

  it("aceita plano parcelado e coage installmentCount/clientId", () => {
    const r = createEntrySchema.safeParse({
      type: "receita",
      description: "Contrato de honorários",
      amount: "10000",
      dueDate: "2026-07-01",
      installmentCount: "10",
      clientId: "3",
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.installmentCount).toBe(10);
      expect(r.data.clientId).toBe(3);
    }
  });

  it("normaliza opcionais vazios para undefined", () => {
    const r = createEntrySchema.safeParse({
      type: "despesa",
      description: "Aluguel",
      amount: "2000",
      dueDate: "2026-07-05",
      clientId: 1,
      category: "",
      paymentMethod: "",
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.category).toBeUndefined();
      expect(r.data.paymentMethod).toBeUndefined();
    }
  });

  // Épico 01 — despesa administrativa não exige cliente.
  it("aceita despesa sem cliente (pró-labore)", () => {
    const r = createEntrySchema.safeParse({
      type: "despesa",
      description: "Pró-labore",
      amount: "3000",
      dueDate: "2026-08-05",
      category: "pro_labore",
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.clientId).toBeUndefined();
  });

  it("aceita despesa administrativa sem cliente (internet)", () => {
    const r = createEntrySchema.safeParse({
      type: "despesa",
      description: "Internet",
      amount: "150",
      dueDate: "2026-08-05",
      category: "internet_telefonia",
    });
    expect(r.success).toBe(true);
  });

  it("aceita despesa com cliente e processo vinculados (custas processuais)", () => {
    const r = createEntrySchema.safeParse({
      type: "despesa",
      description: "Custas processuais",
      amount: "450",
      dueDate: "2026-08-05",
      category: "custas_processuais",
      clientId: 1,
      processId: 7,
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.clientId).toBe(1);
      expect(r.data.processId).toBe(7);
    }
  });

  it("aceita receita sem cliente", () => {
    const r = createEntrySchema.safeParse({
      type: "receita",
      description: "Honorários de correspondente",
      amount: "5000",
      dueDate: "2026-08-05",
    });
    expect(r.success).toBe(true);
  });
});

describe("updateEntrySchema", () => {
  it("aceita dar baixa com forma de pagamento", () => {
    const r = updateEntrySchema.safeParse({
      paid: true,
      paidAt: "2026-07-01",
      paidAmount: "1500,50",
      paymentMethod: "pix",
    });
    expect(r.success).toBe(true);
  });

  it("rejeita baixa sem data efetiva", () => {
    expect(updateEntrySchema.safeParse({ paid: true }).success).toBe(false);
  });

  it("rejeita forma de pagamento inválida", () => {
    const r = updateEntrySchema.safeParse({ paymentMethod: "bitcoin" });
    expect(r.success).toBe(false);
  });

  it("paidAt null limpa a baixa; com paid true continua recusado", () => {
    const cleared = updateEntrySchema.safeParse({ paidAt: null });
    expect(cleared.success).toBe(true);
    if (cleared.success) expect(cleared.data.paidAt).toBeNull();
    expect(
      updateEntrySchema.safeParse({ paid: true, paidAt: null }).success,
    ).toBe(false);
  });

  it("pagamento no futuro devolve o texto da guarda de data", () => {
    const paidAt = "2099-01-01";
    const parsed = updateEntrySchema.safeParse({ paid: true, paidAt });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.map((issue) => issue.message)).toContain(
        futurePaymentError(paidAt),
      );
    }
  });

  it("aceita só o motivo, sem canceled", () => {
    const parsed = updateEntrySchema.safeParse({
      cancelReason: "Texto corrigido",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success)
      expect(parsed.data.cancelReason).toBe("Texto corrigido");
  });
});
