import { describe, expect, it } from "vitest";
import { isTenantSessionId } from "./session-id";

describe("isTenantSessionId", () => {
  it("aceita o slug do tenant e o cuid", () => {
    expect(isTenantSessionId("karine")).toBe(true);
    expect(isTenantSessionId("c" + "a".repeat(24))).toBe(true);
  });

  it("recusa caminho, ponto e vazio", () => {
    expect(isTenantSessionId("../x")).toBe(false);
    expect(isTenantSessionId("a.b")).toBe(false);
    expect(isTenantSessionId("../etc")).toBe(false);
    expect(isTenantSessionId("c" + "a".repeat(24) + "/creds")).toBe(false);
    expect(isTenantSessionId("")).toBe(false);
  });
});
