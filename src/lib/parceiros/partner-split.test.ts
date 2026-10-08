import { describe, expect, it } from "vitest";
import {
  partnerDueOnInstallment,
  partnerShareOnInstallment,
  partnerSharesOnInstallment,
  type PartnerParticipationLike,
} from "./agreement-share";
import {
  MissingPercentageError,
  resolvePartnerParticipation,
} from "./defaults";

/** Itens 1 e 2 — divisão 40/50 (com e sem sucumbência), padrão por
 * advogado e saldo de repasse por parcela. */

const juliano = (includeSuccumbency: boolean): PartnerParticipationLike => ({
  participationType: "percentual_contratual",
  percentage: 40,
  includeSuccumbency,
});
const outro = (includeSuccumbency: boolean): PartnerParticipationLike => ({
  participationType: "percentual_contratual",
  percentage: 50,
  includeSuccumbency,
});

describe("divisão com parceiro — 40% (Juliano) e 50% (demais)", () => {
  it("Juliano 40% COM sucumbência: 40% de honorários + 40% da sucumbência", () => {
    expect(partnerShareOnInstallment(1000, 500, [juliano(true)])).toBe(600);
  });

  it("Juliano 40% SEM sucumbência: só os honorários contratuais", () => {
    expect(partnerShareOnInstallment(1000, 500, [juliano(false)])).toBe(400);
  });

  it("demais parceiros 50% COM sucumbência", () => {
    expect(partnerShareOnInstallment(1000, 500, [outro(true)])).toBe(750);
  });

  it("demais parceiros 50% SEM sucumbência", () => {
    expect(partnerShareOnInstallment(1000, 500, [outro(false)])).toBe(500);
  });

  it("líquido do escritório = bruto − parte do parceiro", () => {
    const bruto = 1000 + 500;
    expect(bruto - partnerShareOnInstallment(1000, 500, [juliano(true)])).toBe(
      900,
    );
    expect(bruto - partnerShareOnInstallment(1000, 500, [outro(true)])).toBe(
      750,
    );
  });

  it("parte por advogado soma a participação total", () => {
    const shares = partnerSharesOnInstallment(1000, 500, [
      juliano(true),
      { ...outro(false), percentage: 10 },
    ]);
    expect(shares).toEqual([600, 100]);
  });
});

describe("saldo de repasse na parcela (item 1)", () => {
  const base = {
    feeAmount: 1000,
    succumbencyFeeAmount: 500,
    partners: [juliano(true)],
    partnerIndex: 0,
  };

  it("parcela quitada sem repasse: deve a parte inteira", () => {
    expect(
      partnerDueOnInstallment({ ...base, receivedFraction: 1, alreadyPaid: 0 }),
    ).toBe(600);
  });

  it("repasse já pago abate o saldo — nunca desconta duas vezes", () => {
    expect(
      partnerDueOnInstallment({
        ...base,
        receivedFraction: 1,
        alreadyPaid: 600,
      }),
    ).toBe(0);
    expect(
      partnerDueOnInstallment({
        ...base,
        receivedFraction: 1,
        alreadyPaid: 250,
      }),
    ).toBe(350);
  });

  it("parcela paga em parte: deve só a proporção recebida", () => {
    expect(
      partnerDueOnInstallment({
        ...base,
        receivedFraction: 0.5,
        alreadyPaid: 0,
      }),
    ).toBe(300);
  });

  it("nunca negativo (repasse acima do devido em dado legado)", () => {
    expect(
      partnerDueOnInstallment({
        ...base,
        receivedFraction: 0.5,
        alreadyPaid: 600,
      }),
    ).toBe(0);
  });
});

describe("percentual padrão por advogado (item 2)", () => {
  const julianoDefaults = {
    defaultPercentage: 40,
    defaultIncludeSuccumbency: true,
  };

  it("sem percentual informado, usa o padrão do advogado (40%, com sucumbência)", () => {
    expect(
      resolvePartnerParticipation(
        { participationType: "percentual_contratual" },
        julianoDefaults,
      ),
    ).toEqual({ percentage: 40, includeSuccumbency: true });
  });

  it("valor explícito prevalece sobre o padrão (inclusive desmarcar sucumbência)", () => {
    expect(
      resolvePartnerParticipation(
        {
          participationType: "percentual_contratual",
          percentage: 50,
          includeSuccumbency: false,
        },
        julianoDefaults,
      ),
    ).toEqual({ percentage: 50, includeSuccumbency: false });
  });

  it("sem percentual e sem padrão cadastrado: 400 pedindo o percentual", () => {
    expect(() =>
      resolvePartnerParticipation(
        { participationType: "percentual_contratual" },
        { defaultPercentage: null, defaultIncludeSuccumbency: true },
      ),
    ).toThrow(MissingPercentageError);
  });

  it("participação fixa não exige percentual", () => {
    expect(
      resolvePartnerParticipation(
        { participationType: "fixo" },
        { defaultPercentage: null, defaultIncludeSuccumbency: false },
      ),
    ).toEqual({ percentage: null, includeSuccumbency: false });
  });
});
