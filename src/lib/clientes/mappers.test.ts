import { describe, it, expect } from "vitest";
import type { Booking, Lead } from "@prisma/client";
import { bookingToClientInput, leadToClientInput } from "./mappers";

function makeBooking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: 1,
    tenantId: null,
    clientName: "João Pereira",
    clientEmail: "joao@example.com",
    clientPhone: "51999990000",
    clientCpf: "529.982.247-25",
    lawyerId: null,
    lawyerName: "Dra. Karine",
    lawyerEmail: "karine@example.com",
    area: "Trabalhista",
    caseDescription: "Verbas rescisórias",
    notes: null,
    urgency: "medium",
    preferredDate: "2026-06-20",
    preferredTime: "10:00",
    consultationType: "presencial",
    status: "NOVO",
    source: "website",
    lgpdConsent: true,
    googleEventId: null,
    googleCalendarId: null,
    lastSyncedAt: null,
    syncStatus: null,
    syncError: null,
    createdAt: new Date("2026-06-17T12:00:00Z"),
    updatedAt: new Date("2026-06-17T12:00:00Z"),
    ...overrides,
  };
}

function makeLead(overrides: Partial<Lead> = {}): Lead {
  return {
    id: 10,
    tenantId: null,
    trackingCode: "abcdef12-3456-7890-abcd-ef1234567890",
    name: "Ana Souza",
    email: "ana@example.com",
    phone: "51988887777",
    temperature: "hot",
    score: 80,
    probability: 70,
    scoreBreakdown: null,
    inferredArea: "Família",
    declaredArea: "Previdenciário",
    intent: "appointment",
    situation: "Aposentadoria negada",
    context: null,
    firstReferrer: null,
    utm: null,
    landingPage: null,
    source: null,
    lastSource: null,
    lastSourceAt: null,
    fbc: null,
    fbp: null,
    marketingConsent: false,
    totalVisits: 3,
    totalTimeSec: 120,
    topPages: null,
    interactions: null,
    isBot: false,
    botScore: 0,
    consent: true,
    consentAt: new Date("2026-06-17T12:00:00Z"),
    status: "NOVO",
    assignedToId: null,
    convertedBookingId: null,
    firstSeenAt: new Date("2026-06-17T10:00:00Z"),
    lastSeenAt: new Date("2026-06-17T12:00:00Z"),
    createdAt: new Date("2026-06-17T10:00:00Z"),
    updatedAt: new Date("2026-06-17T12:00:00Z"),
    ...overrides,
  };
}

describe("bookingToClientInput", () => {
  it("mapeia um agendamento PF e liga à origem", () => {
    const input = bookingToClientInput(makeBooking());
    expect(input.type).toBe("PF");
    expect(input.name).toBe("João Pereira");
    expect(input.cpf).toBe("52998224725");
    expect(input.cnpj).toBeNull();
    expect(input.whatsapp).toBe("51999990000");
    expect(input.convertedFromBookingId).toBe(1);
    expect(input.notes).toContain("agendamento #1");
  });

  it("detecta PJ quando o documento tem 14 dígitos", () => {
    const input = bookingToClientInput(
      makeBooking({ id: 7, clientCpf: "11.222.333/0001-81" }),
    );
    expect(input.type).toBe("PJ");
    expect(input.cnpj).toBe("11222333000181");
    expect(input.cpf).toBeNull();
    expect(input.convertedFromBookingId).toBe(7);
  });
});

describe("leadToClientInput", () => {
  it("mapeia um lead com nome e liga à origem", () => {
    const input = leadToClientInput(makeLead());
    expect(input.type).toBe("PF");
    expect(input.name).toBe("Ana Souza");
    expect(input.email).toBe("ana@example.com");
    expect(input.whatsapp).toBe("51988887777");
    expect(input.convertedFromLeadId).toBe(10);
    expect(input.notes).toContain("lead #10");
  });

  it("usa o e-mail como nome quando o lead não tem nome", () => {
    const input = leadToClientInput(makeLead({ name: null }));
    expect(input.name).toBe("ana@example.com");
  });

  it("cai para um rótulo com o trackingCode quando não há nome nem e-mail", () => {
    const input = leadToClientInput(makeLead({ name: null, email: null }));
    expect(input.name).toBe("Lead abcdef12");
  });
});
