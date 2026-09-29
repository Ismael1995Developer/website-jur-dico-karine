import { describe, expect, it } from "vitest";
import { signContractSchema, updateContractSchema } from "./validation";

/** Workflow Rodada 1 — forma da assinatura (FISICA | DIGITAL), opcional
 * para não quebrar a UI atual nem contratos antigos. */

const baseSign = {
  clientId: 1,
  area: "trabalhista",
  signedAt: "2026-09-28",
  reminderDays: 7,
};

describe("signContractSchema — signatureMethod", () => {
  it("é opcional: payload atual (sem o campo) continua válido", () => {
    const result = signContractSchema.safeParse(baseSign);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.signatureMethod).toBeUndefined();
  });

  it.each(["FISICA", "DIGITAL"])("aceita %s", (signatureMethod) => {
    const result = signContractSchema.safeParse({
      ...baseSign,
      signatureMethod,
    });
    expect(result.success).toBe(true);
  });

  it("rejeita valor fora do vocabulário", () => {
    expect(
      signContractSchema.safeParse({ ...baseSign, signatureMethod: "EMAIL" })
        .success,
    ).toBe(false);
  });

  it("string vazia vira ausente (select sem escolha)", () => {
    const result = signContractSchema.safeParse({
      ...baseSign,
      signatureMethod: "",
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.signatureMethod).toBeUndefined();
  });

  it("requestKey não é aceito pela API nesta rodada (idempotência é Rodada 4)", () => {
    const result = signContractSchema.safeParse({
      ...baseSign,
      requestKey: "abc",
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).not.toHaveProperty("requestKey");
  });
});

describe("updateContractSchema — signatureMethod", () => {
  it("omitido = não mexer; null = limpar; valor válido = gravar", () => {
    expect(updateContractSchema.parse({})).not.toHaveProperty(
      "signatureMethod",
    );
    expect(
      updateContractSchema.parse({ signatureMethod: null }).signatureMethod,
    ).toBeNull();
    expect(
      updateContractSchema.parse({ signatureMethod: "DIGITAL" })
        .signatureMethod,
    ).toBe("DIGITAL");
  });
});
