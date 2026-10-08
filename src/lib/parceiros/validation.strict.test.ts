import { describe, expect, it } from "vitest";
import {
  createLawyerSchema,
  createPartnerLawyerSchema,
  updateLawyerSchema,
  updatePartnerLawyerSchema,
} from "./validation";

/** Item 2 — padrão por advogado e edição do vínculo depois de criado;
 * item 10 — campo desconhecido é recusado. */

describe("cadastro do advogado parceiro", () => {
  it("aceita percentual padrão e sucumbência padrão", () => {
    const parsed = createLawyerSchema.safeParse({
      name: "Juliano Ferreira",
      defaultPercentage: "40",
      defaultIncludeSuccumbency: true,
    });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.defaultPercentage).toBe(40);
  });

  it("PATCH pode limpar o padrão (null) e recusa campo desconhecido", () => {
    expect(
      updateLawyerSchema.safeParse({ defaultPercentage: null }).data,
    ).toEqual({ defaultPercentage: null });
    expect(updateLawyerSchema.safeParse({ percentual: 40 }).success).toBe(
      false,
    );
  });

  it("percentual acima de 100 é recusado", () => {
    expect(
      createLawyerSchema.safeParse({ name: "Ana", defaultPercentage: 150 })
        .success,
    ).toBe(false);
  });
});

describe("vínculo do parceiro ao processo", () => {
  it("criação sem percentual é aceita (vale o padrão do advogado)", () => {
    const parsed = createPartnerLawyerSchema.safeParse({
      lawyerId: 1,
      participationType: "percentual_contratual",
    });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.percentage).toBeUndefined();
    expect(parsed.data?.includeSuccumbency).toBeUndefined();
  });

  it("caso Harrisson: PATCH só da sucumbência, depois de criado", () => {
    expect(
      updatePartnerLawyerSchema.safeParse({ includeSuccumbency: true }).data,
    ).toEqual({ includeSuccumbency: true });
    expect(
      updatePartnerLawyerSchema.safeParse({ percentage: 40 }).data,
    ).toEqual({ percentage: 40 });
  });

  it("campo desconhecido é recusado na criação e na edição", () => {
    expect(
      createPartnerLawyerSchema.safeParse({
        lawyerId: 1,
        participationType: "percentual_contratual",
        sucumbencia: true,
      }).success,
    ).toBe(false);
    expect(
      updatePartnerLawyerSchema.safeParse({ sucumbencia: true }).success,
    ).toBe(false);
  });
});
