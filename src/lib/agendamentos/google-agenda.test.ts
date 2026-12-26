import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/integracoes/google", () => ({
  upsertCalendarEvent: vi.fn(),
  deleteCalendarEvent: vi.fn(),
  getGoogleStatus: vi.fn(),
}));

import { bookingEvent, syncFailureMessage } from "./google-agenda";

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

describe("bookingEvent", () => {
  it("monta o evento no fuso de São Paulo com os dados de contato", () => {
    const evento = bookingEvent({
      clientName: "Maria",
      clientEmail: "maria@example.com",
      clientPhone: "54 99999-0000",
      area: "Trabalhista",
      caseDescription: null,
      consultationType: "online",
      preferredDate: "2027-01-15",
      preferredTime: "14:30",
    });
    expect(evento.summary).toBe("[Consulta] Maria");
    expect(evento.location).toBe("Online");
    expect(evento.start.toISOString()).toBe("2027-01-15T17:30:00.000Z");
    expect(evento.description).toContain("Área: Trabalhista");
  });

  it("horário inválido cai para 09:00", () => {
    const evento = bookingEvent({
      clientName: "João",
      clientEmail: "joao@example.com",
      clientPhone: "54 98888-0000",
      area: null,
      caseDescription: null,
      consultationType: "presencial",
      preferredDate: "2027-01-15",
      preferredTime: "manhã",
    });
    expect(evento.start.toISOString()).toBe("2027-01-15T12:00:00.000Z");
    expect(evento.location).toBeUndefined();
  });
});
