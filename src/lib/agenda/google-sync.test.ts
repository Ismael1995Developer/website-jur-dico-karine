import { describe, expect, it } from "vitest";
import { summaryFor } from "./agenda-event-repository";
import { syncFailureMessage } from "./google-sync";

describe("summaryFor — título publicado no Google", () => {
  it("evento criado no sistema ganha o prefixo da categoria", () => {
    expect(summaryFor("REUNIAO", "Alinhamento")).toBe("[Reunião] Alinhamento");
  });

  it("evento nativo do Google mantém o título (prefixo não acumula)", () => {
    expect(summaryFor("REUNIAO", "Alinhamento", "GOOGLE")).toBe("Alinhamento");
  });
});

describe("syncFailureMessage", () => {
  it("desconectado", () => {
    expect(syncFailureMessage({ connected: false, lastSyncError: null })).toBe(
      "Google Agenda não conectado.",
    );
  });

  it("conectado: usa o motivo registrado (ex.: acesso revogado)", () => {
    expect(
      syncFailureMessage({ connected: true, lastSyncError: "Revogado" }),
    ).toBe("Revogado");
  });
});
