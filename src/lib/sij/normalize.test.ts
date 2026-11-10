import { describe, expect, it } from "vitest";
import { normalizeSijItem } from "./normalize";
import { sijCaseItemSchema } from "./schema";
import fixture from "./__fixtures__/cases-sample.json";

const items = fixture.cases.map((raw) => sijCaseItemSchema.parse(raw));

describe("normalizeSijItem", () => {
  it("CNJ em 20 dígitos mesmo quando a 'máscara' vem mascarada ou não", () => {
    const [a, b] = items.map((item) => normalizeSijItem(item)!);
    expect(a.processNumber).toBe("00012345620265040401");
    expect(b.processNumber).toBe("00012345620265040401");
  });

  it("data de disponibilização vira DATE-ONLY (meio-dia de São Paulo)", () => {
    const n = normalizeSijItem(items[0])!;
    expect(n.availableKey).toBe("2026-11-06");
    expect(n.availableAt.toISOString()).toBe("2026-11-06T15:00:00.000Z");
  });

  it("corrige a caixa da classe e preserva o item bruto", () => {
    const n = normalizeSijItem(items[0])!;
    expect(n.classe).toBe("AÇÃO TRABALHISTA - RITO SUMARÍSSIMO");
    expect(n.payload).toMatchObject({ id: items[0].id });
    expect(n.textHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("link nulo (sigiloso) e categoria calculada", () => {
    const n = normalizeSijItem(items[2])!;
    expect(n.link).toBeNull();
    expect(n.category).toBe("SIGILOSO");
  });

  it("CNJ inválido vira null; data inválida descarta o item", () => {
    expect(
      normalizeSijItem({ ...items[0], numeroProcesso: "123" })!.processNumber,
    ).toBeNull();
    expect(
      normalizeSijItem({ ...items[0], dataDisponibilizacao: "2026-13-40" }),
    ).toBeNull();
  });

  it("schema tolera campos ausentes e campos novos", () => {
    const minimal = sijCaseItemSchema.safeParse({
      id: "x",
      numeroProcesso: "00012345620265040401",
      dataDisponibilizacao: "2026-11-06",
      campoNovo: { qualquer: true },
    });
    expect(minimal.success).toBe(true);
    expect(normalizeSijItem(minimal.data!)!.text).toBe("");
    expect(sijCaseItemSchema.safeParse({ id: "x" }).success).toBe(false);
  });
});
