import { describe, expect, it } from "vitest";
import { parseQuickReply } from "./quick-replies";

describe("parseQuickReply", () => {
  it("aceita título e texto", () => {
    expect(
      parseQuickReply({ title: " Saudação ", text: "Olá, tudo bem?" }),
    ).toEqual({
      title: "Saudação",
      text: "Olá, tudo bem?",
    });
  });

  it("recusa vazio e texto longo demais", () => {
    expect(parseQuickReply({ title: "", text: "oi" })).toBeNull();
    expect(parseQuickReply({ title: "oi", text: " " })).toBeNull();
    expect(parseQuickReply({ title: "oi", text: "a".repeat(1001) })).toBeNull();
  });
});
