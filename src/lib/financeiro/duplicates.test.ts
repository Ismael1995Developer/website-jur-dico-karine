import { describe, expect, it } from "vitest";
import { duplicatePlanWarning, findDuplicatePlans } from "./duplicates";
import { matchPartnerNames, partnerNameWarning } from "./partner-match";

/** Item 3 — parcelamento duplicado do mesmo cliente; item 1 — despesa que
 * cita parceiro (risco de descontar o repasse duas vezes). */

const monthly = (amount: number, months: string[]) =>
  months.map((month) => ({ amount, dueDate: `${month}-10` }));

const DEZ_A_JUN = [
  "2025-12",
  "2026-01",
  "2026-02",
  "2026-03",
  "2026-04",
  "2026-05",
  "2026-06",
];

describe("parcelamento duplicado (item 3)", () => {
  it("caso Milena: dois títulos de R$ 800 de dezembro a junho", () => {
    const matches = findDuplicatePlans(monthly(800, DEZ_A_JUN), [
      {
        key: "grupo-1",
        description: "Honorários Milena",
        installments: monthly(800, DEZ_A_JUN),
      },
    ]);
    expect(matches).toEqual([
      {
        key: "grupo-1",
        description: "Honorários Milena",
        months: DEZ_A_JUN,
        amount: 800,
      },
    ]);
    const warning = duplicatePlanWarning(matches);
    expect(warning?.code).toBe("DUPLICATE_PLAN");
    expect(warning?.message).toContain("12/2025 a 06/2026");
  });

  it("valor diferente no mesmo mês não é duplicidade", () => {
    expect(
      findDuplicatePlans(monthly(800, DEZ_A_JUN), [
        { key: "g", description: "x", installments: monthly(750, DEZ_A_JUN) },
      ]),
    ).toEqual([]);
  });

  it("mesmo valor em meses sem sobreposição não é duplicidade", () => {
    expect(
      findDuplicatePlans(monthly(800, ["2026-07", "2026-08"]), [
        { key: "g", description: "x", installments: monthly(800, DEZ_A_JUN) },
      ]),
    ).toEqual([]);
  });

  it("tolera diferença de 1 centavo (arredondamento de parcelas)", () => {
    expect(
      findDuplicatePlans(monthly(800, ["2026-01"]), [
        {
          key: "g",
          description: "x",
          installments: monthly(800.01, ["2026-01"]),
        },
      ]),
    ).toHaveLength(1);
  });

  it("sem correspondência, nenhum aviso", () => {
    expect(duplicatePlanWarning([])).toBeNull();
  });
});

describe("despesa que cita parceiro (item 1)", () => {
  const partners = [
    { id: 1, name: "Juliano Ferreira" },
    { id: 2, name: "Ana Souza" },
  ];

  it("nome completo ou primeiro nome (sem acento/caixa) casa", () => {
    expect(
      matchPartnerNames(["Repasse JULIANO ref. acordo"], partners),
    ).toEqual([partners[0]]);
    expect(matchPartnerNames(["pgto juliano ferreira"], partners)).toEqual([
      partners[0],
    ]);
  });

  it("observação também é considerada", () => {
    expect(matchPartnerNames(["Pagamento", "para Juliano"], partners)).toEqual([
      partners[0],
    ]);
  });

  it("primeiro nome curto (< 4 letras) sozinho não casa — evita falso positivo", () => {
    expect(matchPartnerNames(["Ana do RH — vale"], partners)).toEqual([]);
    expect(matchPartnerNames(["Repasse Ana Souza"], partners)).toEqual([
      partners[1],
    ]);
  });

  it("só palavra inteira: 'Julianopolis' não casa", () => {
    expect(matchPartnerNames(["Cartório de Julianopolis"], partners)).toEqual(
      [],
    );
  });

  it("aviso PARTNER_NAME sugere a baixa do repasse na parcela", () => {
    const warning = partnerNameWarning([partners[0]]);
    expect(warning?.code).toBe("PARTNER_NAME");
    expect(warning?.message).toContain("Registrar repasse");
    expect(partnerNameWarning([])).toBeNull();
  });
});
