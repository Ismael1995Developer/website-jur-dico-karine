import { describe, expect, it } from "vitest";
import { isFuturePeriod, transitionError } from "./rules";

describe("transitionError — ATIVA / PAUSADA / ENCERRADA", () => {
  it.each([
    ["ATIVA", "PAUSE", true],
    ["ATIVA", "RESUME", false],
    ["ATIVA", "END", true],
    ["ATIVA", "EDIT", true],
    ["PAUSADA", "PAUSE", false],
    ["PAUSADA", "RESUME", true],
    ["PAUSADA", "END", true],
    ["PAUSADA", "EDIT", true],
    ["ENCERRADA", "PAUSE", false],
    ["ENCERRADA", "RESUME", false],
    ["ENCERRADA", "END", false],
    ["ENCERRADA", "EDIT", false],
  ] as const)("%s + %s → permitido=%s", (status, action, allowed) => {
    expect(transitionError(status, action) === null).toBe(allowed);
  });

  it("encerrada não reativa: orienta criar uma nova", () => {
    expect(transitionError("ENCERRADA", "RESUME")).toMatch(/Crie uma nova/);
  });
});

describe("isFuturePeriod — período atual nunca é futuro", () => {
  it.each([
    ["2026-10", "2026-09", true],
    ["2026-09", "2026-09", false],
    ["2026-08", "2026-09", false],
    ["2027-01", "2026-12", true],
    ["2027", "2026", true],
    ["2026", "2026", false],
    ["2027-W01", "2026-W53", true],
    ["2026-W40", "2026-W40", false],
    ["2026-W10", "2026-W09", true],
  ])("%s > %s = %s", (period, current, expected) => {
    expect(isFuturePeriod(period, current)).toBe(expected);
  });
});
