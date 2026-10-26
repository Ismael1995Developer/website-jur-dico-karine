import { describe, expect, it } from "vitest";
import { safeCoverImage } from "@/lib/blog";

const FALLBACK = "/images/social-share-1200x630.webp";

describe("safeCoverImage (SEC-01)", () => {
  it("mantém caminho local", () => {
    expect(safeCoverImage("/uploads/a.webp")).toBe("/uploads/a.webp");
  });

  it("reduz URL do próprio domínio ao caminho", () => {
    expect(
      safeCoverImage("https://karinepaulinoadvocacia.com.br/uploads/a.webp"),
    ).toBe("/uploads/a.webp");
  });

  it("cai no fallback para host de terceiros, protocolo-relativo e lixo", () => {
    expect(safeCoverImage("https://exemplo.invalido/a.png")).toBe(FALLBACK);
    expect(safeCoverImage("//exemplo.invalido/a.png")).toBe(FALLBACK);
    expect(safeCoverImage("http://karinepaulinoadvocacia.com.br/a.png")).toBe(
      FALLBACK,
    );
    expect(safeCoverImage("javascript:alert(1)")).toBe(FALLBACK);
    expect(safeCoverImage("texto qualquer")).toBe(FALLBACK);
  });

  it("cai no fallback para vazio e nulo", () => {
    expect(safeCoverImage(null)).toBe(FALLBACK);
    expect(safeCoverImage(undefined)).toBe(FALLBACK);
    expect(safeCoverImage("  ")).toBe(FALLBACK);
  });
});
