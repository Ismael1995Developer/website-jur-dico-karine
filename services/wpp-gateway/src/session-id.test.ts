import { describe, expect, it } from "vitest";
import { isTenantSessionId } from "./session-id";

describe("isTenantSessionId", () => {
  it("aceita o cuid do tenant", () => {
    expect(isTenantSessionId("c" + "a".repeat(24))).toBe(true);
  });

  it("recusa id de outro sistema, caminho e vazio", () => {
    expect(isTenantSessionId("marketing")).toBe(false);
    expect(isTenantSessionId("../etc")).toBe(false);
    expect(isTenantSessionId("c" + "a".repeat(24) + "/creds")).toBe(false);
    expect(isTenantSessionId("")).toBe(false);
  });
});
