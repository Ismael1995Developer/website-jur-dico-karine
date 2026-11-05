import { describe, expect, it } from "vitest";
import { clientCompletion } from "./completion";

describe("clientCompletion", () => {
  it("cadastro vazio = 0%", () => {
    const r = clientCompletion({ type: "PF", name: "" });
    expect(r.filled).toBe(0);
    expect(r.total).toBe(17);
    expect(r.percent).toBe(0);
  });

  it("ignora espaços e conta por seção", () => {
    const r = clientCompletion({
      type: "PF",
      name: "Maria",
      cpf: "  ",
      zipCode: "95000-000",
      city: "Caxias do Sul",
    });
    expect(r.sections.identificacao).toEqual({ filled: 1, total: 3 });
    expect(r.sections.endereco).toEqual({ filled: 2, total: 6 });
    expect(r.filled).toBe(3);
    expect(r.percent).toBe(18);
  });

  it("PJ não tem seção de dados pessoais", () => {
    const r = clientCompletion({ type: "PJ", name: "Empresa", cnpj: "x" });
    expect(r.sections.pessoais).toBeUndefined();
    expect(r.total).toBe(12);
  });

  it("tudo preenchido = 100%", () => {
    const fields = [
      "name",
      "cpf",
      "rg",
      "email",
      "cellphone",
      "whatsapp",
      "birthDate",
      "gender",
      "maritalStatus",
      "profession",
      "nationality",
      "zipCode",
      "address",
      "number",
      "neighborhood",
      "city",
      "state",
    ];
    const values = Object.fromEntries(fields.map((f) => [f, "x"]));
    expect(clientCompletion({ type: "PF", ...values }).percent).toBe(100);
  });
});
