import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * BUG-004/BUG-024 — o advogado do agendamento tem que ser resolvido no
 * SERVIDOR (por id, contra o banco), nunca a partir de nome/e-mail vindos
 * do payload. Sem isso, um cliente da API podia informar seu próprio
 * e-mail como "advogado" e recebê-lo de volta com CPF/telefone/descrição
 * do caso de outra pessoa.
 */

const prismaMock = vi.hoisted(() => ({
  booking: { create: vi.fn(), findMany: vi.fn() },
  user: { findFirst: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

vi.mock("@/lib/crm/lead-repository", () => ({
  linkLeadConversion: vi.fn().mockResolvedValue(undefined),
}));

const sendMailMock = vi.hoisted(() => vi.fn().mockResolvedValue({}));
vi.mock("nodemailer", () => ({
  default: { createTransport: vi.fn(() => ({ sendMail: sendMailMock })) },
}));

const { POST } = await import("./route");

const REAL_LAWYER = {
  id: 7,
  name: "Dra. Real",
  email: "dra.real@escritorio.com",
};

// IP diferente por chamada, por padrão — a rota tem seu próprio rate limit
// em memória (5/10min por IP); sem isolar, os testes deste arquivo (todos no
// mesmo processo) acabariam se bloqueando uns aos outros a partir da 6ª
// chamada, não importa o que cada teste queira validar.
let ipCounter = 0;
function makeRequest(body: unknown, ip?: string) {
  return new NextRequest("http://localhost/api/website/booking", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": ip ?? `198.51.100.${++ipCounter}`,
    },
    body: JSON.stringify(body),
  });
}

function validPayload(overrides: Record<string, unknown> = {}) {
  return {
    client: {
      name: "Cliente Teste",
      email: "cliente@teste.com",
      phone: "51999999999",
    },
    lawyer: { id: REAL_LAWYER.id },
    appointment: { date: "2026-10-13", time: "10:00" }, // terça-feira, dentro da janela de 90 dias
    lgpdConsent: true,
    ...overrides,
  };
}

describe("POST /api/website/booking", () => {
  const ORIGINAL_ENV = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    // Relógio fixo: as datas do payload (13/10/2026) precisam continuar no
    // futuro — sem isso o teste vence sozinho quando o dia passa.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-05T15:00:00.000Z"));
    process.env.SMTP_HOST = "smtp.test.com";
    process.env.SMTP_USER = "user@test.com";
    process.env.SMTP_PASS = "senha-de-teste";
    prismaMock.booking.create.mockResolvedValue({ id: 1, status: "NOVO" });
    prismaMock.booking.findMany.mockResolvedValue([]); // sem conflito, por padrão
  });

  afterEach(() => {
    vi.useRealTimers();
    process.env = { ...ORIGINAL_ENV };
  });

  it("resolve o advogado pelo id no banco e usa o e-mail REAL como destinatário — payload não pode injetar outro e-mail", async () => {
    prismaMock.user.findFirst.mockResolvedValue(REAL_LAWYER);

    // Payload tenta injetar nome/e-mail arbitrários junto do id — devem ser
    // ignorados: só `lawyer.id` é lido pela rota.
    const body = validPayload() as Record<string, unknown>;
    (body.lawyer as Record<string, unknown>).name = "Atacante";
    (body.lawyer as Record<string, unknown>).email = "atacante@evil.com";

    const res = await POST(makeRequest(body));
    expect(res.status).toBe(201);

    expect(prismaMock.user.findFirst).toHaveBeenCalledWith({
      where: { id: REAL_LAWYER.id, active: true, bookable: true },
      select: { id: true, name: true, email: true },
    });

    // Persistiu o snapshot com o valor REAL do banco, não o do payload.
    const createArgs = prismaMock.booking.create.mock.calls[0][0];
    expect(createArgs.data.lawyerName).toBe(REAL_LAWYER.name);
    expect(createArgs.data.lawyerEmail).toBe(REAL_LAWYER.email);

    // O e-mail interno foi para o advogado REAL — nunca para o atacante.
    expect(sendMailMock).toHaveBeenCalled();
    const adminMail = sendMailMock.mock.calls[0][0];
    expect(adminMail.to).toContain(REAL_LAWYER.email);
    expect(adminMail.to).not.toContain("atacante@evil.com");
  });

  it("rejeita quando o id não corresponde a um advogado ativo/agendável — nenhum booking nem e-mail é criado", async () => {
    prismaMock.user.findFirst.mockResolvedValue(null);

    const res = await POST(makeRequest(validPayload({ lawyer: { id: 999 } })));
    expect(res.status).toBe(400);
    expect(prismaMock.booking.create).not.toHaveBeenCalled();
    expect(sendMailMock).not.toHaveBeenCalled();
  });

  it("rejeita quando nenhum lawyer.id é enviado — nem chega a consultar o banco", async () => {
    const res = await POST(makeRequest(validPayload({ lawyer: {} })));
    expect(res.status).toBe(400);
    expect(prismaMock.user.findFirst).not.toHaveBeenCalled();
    expect(prismaMock.booking.create).not.toHaveBeenCalled();
  });

  describe("BUG-012/BUG-017 — revalida disponibilidade no POST, não só no GET", () => {
    beforeEach(() => {
      prismaMock.user.findFirst.mockResolvedValue(REAL_LAWYER);
    });

    it("rejeita data de fim de semana mesmo que só o GET de disponibilidade a barrasse antes", async () => {
      const res = await POST(
        makeRequest(
          validPayload({ appointment: { date: "2026-10-10", time: "10:00" } }), // sábado
        ),
      );
      expect(res.status).toBe(400);
      expect(prismaMock.booking.create).not.toHaveBeenCalled();
    });

    it("rejeita data no passado", async () => {
      const res = await POST(
        makeRequest(
          validPayload({ appointment: { date: "2020-01-01", time: "10:00" } }),
        ),
      );
      expect(res.status).toBe(400);
      expect(prismaMock.booking.create).not.toHaveBeenCalled();
    });

    it("rejeita horário fora da grade (não é um dos slots de 30min oferecidos)", async () => {
      const res = await POST(
        makeRequest(
          validPayload({ appointment: { date: "2026-10-13", time: "10:17" } }),
        ),
      );
      expect(res.status).toBe(400);
      expect(prismaMock.booking.create).not.toHaveBeenCalled();
    });

    it("BUG-012: 409 quando o horário já está ocupado para o mesmo advogado — nunca duplica o agendamento", async () => {
      prismaMock.booking.findMany.mockResolvedValue([
        { preferredTime: "10:00" },
      ]);
      const res = await POST(makeRequest(validPayload()));
      expect(res.status).toBe(409);
      expect(prismaMock.booking.create).not.toHaveBeenCalled();
    });

    it("passa quando o horário pedido não está entre os ocupados", async () => {
      prismaMock.booking.findMany.mockResolvedValue([
        { preferredTime: "11:00" },
      ]);
      const res = await POST(makeRequest(validPayload())); // pede 10:00
      expect(res.status).toBe(201);
      expect(prismaMock.booking.create).toHaveBeenCalledTimes(1);
    });
  });
});
