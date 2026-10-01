/**
 * Participação de parceiros por parcela — total (`partnerShareOnInstallment`)
 * e a repartição por parceiro (`partnerSharesOnInstallment`, F4A), que deve
 * sempre somar o total.
 */
import { describe, expect, it } from "vitest";
import {
  partnerShareOnInstallment,
  partnerSharesOnInstallment,
  type PartnerParticipationLike,
} from "./agreement-share";

const partner = (
  participationType: string,
  percentage: number | null,
  includeSuccumbency = false,
): PartnerParticipationLike => ({
  participationType,
  percentage,
  includeSuccumbency,
});

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

describe("partnerSharesOnInstallment", () => {
  it("um parceiro percentual_ambos 20%: 20% de honorários + sucumbência", () => {
    const partners = [partner("percentual_ambos", 20)];
    expect(partnerSharesOnInstallment(1500, 500, partners)).toEqual([400]);
    expect(partnerShareOnInstallment(1500, 500, partners)).toBe(400);
  });

  it("dois parceiros: cada um com a sua parte; soma = total", () => {
    const partners = [
      partner("percentual_contratual", 10),
      partner("percentual_sucumbencia", 50),
    ];
    const shares = partnerSharesOnInstallment(1000, 200, partners);
    expect(shares).toEqual([100, 100]);
    expect(sum(shares)).toBe(partnerShareOnInstallment(1000, 200, partners));
  });

  it("contratual com includeSuccumbency também incide na sucumbência", () => {
    const shares = partnerSharesOnInstallment(1000, 200, [
      partner("percentual_contratual", 10, true),
    ]);
    expect(shares).toEqual([120]);
  });

  it("participação fixa não é rateada por parcela: parte 0", () => {
    const partners = [partner("fixo", null), partner("percentual_ambos", 20)];
    expect(partnerSharesOnInstallment(1000, 0, partners)).toEqual([0, 200]);
  });

  it("legado com soma > 100%: partes reduzidas na mesma proporção, soma = total com teto", () => {
    const partners = [
      partner("percentual_contratual", 80),
      partner("percentual_contratual", 40),
    ];
    const shares = partnerSharesOnInstallment(1200, 0, partners);
    expect(sum(shares)).toBeCloseTo(
      partnerShareOnInstallment(1200, 0, partners),
      9,
    );
    expect(sum(shares)).toBeCloseTo(1200, 9);
    expect(shares[0] / shares[1]).toBeCloseTo(2, 9);
  });

  it("sem parceiros: lista vazia", () => {
    expect(partnerSharesOnInstallment(1000, 100, [])).toEqual([]);
  });
});
