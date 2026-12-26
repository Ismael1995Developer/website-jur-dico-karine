import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const sendMailMock = vi.hoisted(() => vi.fn());
vi.mock("nodemailer", () => ({
  default: { createTransport: vi.fn(() => ({ sendMail: sendMailMock })) },
}));

const authMock = vi.hoisted(() => {
  class FakeAuthError extends Error {
    status: number;
    constructor(message: string, status = 401) {
      super(message);
      this.status = status;
    }
  }
  return { requireAdmin: vi.fn(), AuthError: FakeAuthError };
});
vi.mock("@/lib/auth", () => authMock);
const { AuthError: FakeAuthError } = authMock;

const { GET, POST } = await import("./route");

let ipCounter = 0;
function makeRequest(body: Record<string, unknown> = {}, ip?: string) {
  return new NextRequest("http://localhost/api/contact", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": ip ?? `192.0.2.${++ipCounter}`,
    },
    body: JSON.stringify(body),
  });
}

function validBody(overrides: Record<string, unknown> = {}) {
  return {
    name: "Cliente Teste",
    email: "cliente@teste.com",
    phone: "51999999999",
    subject: "Dúvida",
    message: "Mensagem de teste",
    lgpdConsent: true,
    ...overrides,
  };
}

describe("POST /api/contact", () => {
  const ORIGINAL_ENV = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.SMTP_HOST = "smtp.test.com";
    process.env.SMTP_USER = "contato@teste.com";
    process.env.SMTP_PASS = "senha-teste";
    process.env.EMAIL_ADMIN = "contato@teste.com";
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("BUG-019: falha só na auto-resposta ao cliente NÃO derruba o envio já feito à equipe — devolve sucesso com autoReplySent:false", async () => {
    sendMailMock
      .mockResolvedValueOnce({}) // e-mail à equipe: sucesso
      .mockRejectedValueOnce(new Error("SMTP timeout")); // auto-resposta: falha

    const res = await POST(makeRequest(validBody()));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.autoReplySent).toBe(false);
    expect(sendMailMock).toHaveBeenCalledTimes(2); // tentou os dois, não parou no primeiro
  });

  it("sucesso completo quando os dois e-mails saem", async () => {
    sendMailMock.mockResolvedValue({});
    const res = await POST(makeRequest(validBody()));
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.autoReplySent).toBe(true);
  });

  it("BUG-018: falha no e-mail à EQUIPE (o que importa) devolve 500 genérico, sem vazar a mensagem do erro real", async () => {
    sendMailMock.mockRejectedValueOnce(
      new Error("ETIMEDOUT connect smtp.internal.example:465 auth=secreto123"),
    );

    const res = await POST(makeRequest(validBody()));
    const json = await res.json();

    expect(res.status).toBe(500);
    expect(json.error).toBe("INTERNAL_ERROR");
    expect(JSON.stringify(json)).not.toContain("ETIMEDOUT");
    expect(JSON.stringify(json)).not.toContain("secreto123");
  });

  it("primeiro contato só com nome e telefone: e-mail, assunto e mensagem são opcionais", async () => {
    sendMailMock.mockResolvedValue({});
    const res = await POST(
      makeRequest({
        name: "Cliente Teste",
        phone: "(54) 99999-9999",
        lgpdConsent: true,
      }),
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    // Sem e-mail não há auto-resposta: só o e-mail à equipe sai.
    expect(json.autoReplySent).toBe(false);
    expect(sendMailMock).toHaveBeenCalledTimes(1);
    const enviado = sendMailMock.mock.calls[0][0];
    expect(enviado.replyTo).toBeUndefined();
    expect(enviado.subject).toContain("Contato pelo site");
    expect(enviado.text).toContain("E-mail: Não informado");
  });

  it("telefone é obrigatório (400 sem ele)", async () => {
    const res = await POST(makeRequest(validBody({ phone: "" })));
    expect(res.status).toBe(400);
    expect(sendMailMock).not.toHaveBeenCalled();
  });

  it("e-mail informado precisa ser válido", async () => {
    const res = await POST(makeRequest(validBody({ email: "sem-arroba" })));
    const json = await res.json();
    expect(res.status).toBe(400);
    expect(json.error).toBe("INVALID_EMAIL");
  });
});

describe("GET /api/contact — diagnóstico restrito a ADMIN (BUG-026)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.SMTP_HOST = "smtp.test.com";
    process.env.SMTP_USER = "contato@teste.com";
    process.env.SMTP_PASS = "senha-teste";
    process.env.EMAIL_ADMIN = "contato@teste.com";
  });

  it("401 quando não autenticado — antes era público, sem nenhuma checagem", async () => {
    authMock.requireAdmin.mockRejectedValue(
      new FakeAuthError("Não autenticado", 401),
    );
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("403 quando autenticado mas não é ADMIN", async () => {
    authMock.requireAdmin.mockRejectedValue(
      new FakeAuthError("Acesso restrito a administradores", 403),
    );
    const res = await GET();
    expect(res.status).toBe(403);
  });

  it("200 para ADMIN — continua útil como diagnóstico, só booleanos, nenhum valor de segredo", async () => {
    authMock.requireAdmin.mockResolvedValue({ id: 1, role: "ADMIN" });
    const res = await GET();
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.smtpConfigured).toBe(true);
    expect(JSON.stringify(json)).not.toContain("senha-teste");
  });
});
