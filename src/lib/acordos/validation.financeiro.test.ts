import { describe, expect, it } from "vitest";
import {
  createAgreementSchema,
  FEE_ABOVE_INSTALLMENT_MESSAGE,
  installmentPartnerPayoutSchema,
  updateAgreementInstallmentSchema,
  updateAgreementSchema,
} from "./validation";
import { unknownFields } from "@/lib/api";

const installment = {
  dueDate: "2026-11-10",
  baseAmount: 1000,
};

describe("honorário acima da parcela exige justificativa (item 6)", () => {
  it("honorário maior que o valor final sem justificativa é recusado", () => {
    const parsed = createAgreementSchema.safeParse({
      clientId: 1,
      installments: [{ ...installment, feeAmount: 1500 }],
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0].message).toBe(FEE_ABOVE_INSTALLMENT_MESSAGE);
  });

  it("com justificativa (>= 10 caracteres) é aceito e a justificativa segue para gravação", () => {
    const parsed = createAgreementSchema.safeParse({
      clientId: 1,
      installments: [
        {
          ...installment,
          feeAmount: 1500,
          feeOverrideReason: "Honorário inclui êxito de outra ação (Rossoni)",
        },
      ],
    });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.installments[0].feeOverrideReason).toContain("Rossoni");
  });

  it("justificativa curta demais não vale", () => {
    expect(
      createAgreementSchema.safeParse({
        clientId: 1,
        installments: [
          { ...installment, feeAmount: 1500, feeOverrideReason: "ok" },
        ],
      }).success,
    ).toBe(false);
  });

  it("honorário igual ou menor que a parcela não pede justificativa", () => {
    expect(
      createAgreementSchema.safeParse({
        clientId: 1,
        installments: [{ ...installment, feeAmount: 1000 }],
      }).success,
    ).toBe(true);
  });
});

describe("campos desconhecidos em acordos (item 10)", () => {
  it("criação: campo desconhecido é recusado, inclusive dentro da parcela", () => {
    const top = createAgreementSchema.safeParse({
      clientId: 1,
      installments: [installment],
      percentual: 40,
    });
    expect(unknownFields(top.error!)).toEqual(["percentual"]);
    const nested = createAgreementSchema.safeParse({
      clientId: 1,
      installments: [{ ...installment, status: "pago" }],
    });
    expect(unknownFields(nested.error!)).toEqual(["installments.0.status"]);
  });

  it("criação: `type` segue descartado e `agreementNumber` é preservado", () => {
    const parsed = createAgreementSchema.safeParse({
      clientId: 1,
      type: "despesa",
      agreementNumber: "X",
      installments: [installment],
    });
    expect(parsed.success).toBe(true);
    expect(parsed.data).not.toHaveProperty("type");
    expect(parsed.data?.agreementNumber).toBe("X");
  });

  it("edição do acordo: percentual do parceiro não é do acordo → 400", () => {
    const parsed = updateAgreementSchema.safeParse({ partnerPercentage: 40 });
    expect(unknownFields(parsed.error!)).toEqual(["partnerPercentage"]);
  });

  it("parcela: campo desconhecido é recusado", () => {
    expect(
      updateAgreementInstallmentSchema.safeParse({ status: "parcial" }).success,
    ).toBe(false);
  });

  it("parcela: baixa com data futura é recusada (item 5)", () => {
    expect(
      updateAgreementInstallmentSchema.safeParse({
        paid: true,
        paidAt: "2099-01-01",
      }).success,
    ).toBe(false);
  });
});

describe("parceiros no POST/PATCH de acordo (item 13)", () => {
  it("criação: aceita parceiro sem percentual (padrão do cadastro) e com percentual/sucumbência", () => {
    const parsed = createAgreementSchema.safeParse({
      clientId: 1,
      processId: 9,
      installments: [installment],
      partners: [
        { lawyerId: "4" },
        { lawyerId: 5, percentage: "50", includeSuccumbency: false },
      ],
    });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.partners).toEqual([
      { lawyerId: 4 },
      { lawyerId: 5, percentage: 50, includeSuccumbency: false },
    ]);
  });

  it("criação: parceiro sem processo é recusado (a regra mora no processo)", () => {
    const parsed = createAgreementSchema.safeParse({
      clientId: 1,
      installments: [installment],
      partners: [{ lawyerId: 4 }],
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0].path).toEqual(["partners"]);
  });

  it("mesmo advogado duas vezes e percentual acima de 100 são recusados", () => {
    expect(
      updateAgreementSchema.safeParse({
        partners: [{ lawyerId: 4 }, { lawyerId: 4 }],
      }).success,
    ).toBe(false);
    expect(
      updateAgreementSchema.safeParse({
        partners: [{ lawyerId: 4, percentage: 140 }],
      }).success,
    ).toBe(false);
  });

  it("edição: campo desconhecido dentro do parceiro é apontado pelo caminho", () => {
    const parsed = updateAgreementSchema.safeParse({
      partners: [{ lawyerId: 4, papel: "parceiro" }],
    });
    expect(unknownFields(parsed.error!)).toEqual(["partners.0.papel"]);
  });

  it("item 21: aceita participationType percentual; fixo é recusado com orientação", () => {
    for (const participationType of [
      "percentual_contratual",
      "percentual_sucumbencia",
      "percentual_ambos",
    ]) {
      const parsed = updateAgreementSchema.safeParse({
        partners: [{ lawyerId: 4, participationType }],
      });
      expect(parsed.success).toBe(true);
      expect(parsed.data?.partners?.[0].participationType).toBe(
        participationType,
      );
    }
    const fixo = updateAgreementSchema.safeParse({
      partners: [{ lawyerId: 4, participationType: "fixo" }],
    });
    expect(fixo.success).toBe(false);
    expect(fixo.error!.issues[0]).toMatchObject({
      path: ["partners", 0, "participationType"],
    });
    expect(fixo.error!.issues[0].message).toMatch(/aba Parceiros do processo/);
  });
});

describe("repasse ao parceiro na parcela (item 1)", () => {
  it("aceita parceiro, data e valor opcional (sem valor = saldo inteiro)", () => {
    const parsed = installmentPartnerPayoutSchema.safeParse({
      partnerId: "3",
      paidAt: "2026-10-01",
    });
    expect(parsed.success).toBe(true);
    expect(parsed.data).toMatchObject({ partnerId: 3, paidAt: "2026-10-01" });
  });

  it("exceção exige marcação e motivo juntos", () => {
    expect(
      installmentPartnerPayoutSchema.safeParse({
        partnerId: 3,
        paidAt: "2026-10-01",
        aboveDue: true,
      }).success,
    ).toBe(false);
    expect(
      installmentPartnerPayoutSchema.safeParse({
        partnerId: 3,
        paidAt: "2026-10-01",
        paidOutside: true,
        paidOutsideReason: "Pago direto pelo cliente",
      }).success,
    ).toBe(true);
  });

  it("recusa pagamento futuro e campo desconhecido", () => {
    expect(
      installmentPartnerPayoutSchema.safeParse({
        partnerId: 3,
        paidAt: "2099-01-01",
      }).success,
    ).toBe(false);
    expect(
      installmentPartnerPayoutSchema.safeParse({
        partnerId: 3,
        paidAt: "2026-10-01",
        lawyerName: "Juliano",
      }).success,
    ).toBe(false);
  });
});
