import { describe, it, expect } from "vitest";
import {
  createProcessSchema,
  updateProcessSchema,
  createDeadlineSchema,
  createHearingSchema,
} from "./validation";

const VALID_CNJ = "1234567-89.1234.5.67.8901"; // 20 dígitos

describe("createProcessSchema", () => {
  it("aceita um processo mínimo e normaliza o CNJ para dígitos", () => {
    const r = createProcessSchema.safeParse({
      processNumber: VALID_CNJ,
      clientId: 1,
      area: "civil",
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.processNumber).toBe("12345678912345678901");
  });

  it("rejeita número CNJ com menos de 20 dígitos", () => {
    const r = createProcessSchema.safeParse({
      processNumber: "123",
      clientId: 1,
      area: "civil",
    });
    expect(r.success).toBe(false);
  });

  it("exige um cliente", () => {
    const r = createProcessSchema.safeParse({
      processNumber: VALID_CNJ,
      area: "civil",
    });
    expect(r.success).toBe(false);
  });

  it("exige a área (string não vazia)", () => {
    const r = createProcessSchema.safeParse({
      processNumber: VALID_CNJ,
      clientId: 1,
      area: "",
    });
    expect(r.success).toBe(false);
  });

  it("normaliza claimValue com vírgula e '' para undefined", () => {
    const r = createProcessSchema.safeParse({
      processNumber: VALID_CNJ,
      clientId: 1,
      area: "civil",
      claimValue: "1500,50",
      court: "",
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.claimValue).toBe(1500.5);
      expect(r.data.court).toBeUndefined();
    }
  });

  it("aceita UF válida e normaliza para maiúsculas", () => {
    const r = createProcessSchema.safeParse({
      processNumber: VALID_CNJ,
      clientId: 1,
      area: "civil",
      state: "rs",
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.state).toBe("RS");
  });

  it("rejeita UF inválida", () => {
    const r = createProcessSchema.safeParse({
      processNumber: VALID_CNJ,
      clientId: 1,
      area: "civil",
      state: "XX",
    });
    expect(r.success).toBe(false);
  });

  it("UF vazia vira undefined (compatibilidade com registros antigos sem estado)", () => {
    const r = createProcessSchema.safeParse({
      processNumber: VALID_CNJ,
      clientId: 1,
      area: "civil",
      state: "",
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.state).toBeUndefined();
  });
});

describe("updateProcessSchema", () => {
  it("aceita atualização parcial (só status)", () => {
    const r = updateProcessSchema.safeParse({ status: "arquivado" });
    expect(r.success).toBe(true);
  });
});

describe("createDeadlineSchema", () => {
  it("aceita um prazo válido", () => {
    const r = createDeadlineSchema.safeParse({
      title: "Contestação",
      dueDate: "2026-07-01",
    });
    expect(r.success).toBe(true);
  });

  it("rejeita prazo sem data", () => {
    const r = createDeadlineSchema.safeParse({ title: "Contestação" });
    expect(r.success).toBe(false);
  });

  it("rejeita data inválida", () => {
    const r = createDeadlineSchema.safeParse({
      title: "Contestação",
      dueDate: "data-ruim",
    });
    expect(r.success).toBe(false);
  });
});

describe("createHearingSchema", () => {
  it("aceita uma audiência válida", () => {
    const r = createHearingSchema.safeParse({
      date: "2026-07-10T14:30",
      type: "Instrução",
    });
    expect(r.success).toBe(true);
  });

  it("rejeita tipo de audiência inválido", () => {
    const r = createHearingSchema.safeParse({
      date: "2026-07-10T14:30",
      type: "Xpto",
    });
    expect(r.success).toBe(false);
  });

  it("aceita ISO com fuso (instante) além do datetime-local", () => {
    const r = createHearingSchema.safeParse({
      date: "2026-07-10T17:30:00.000Z",
      type: "Instrução",
    });
    expect(r.success).toBe(true);
  });

  it("rejeita audiência sem hora, data inexistente ou hora fora do relógio", () => {
    for (const date of ["2026-07-10", "2026-02-31T10:00", "2026-07-10T25:00"]) {
      const r = createHearingSchema.safeParse({ date, type: "Instrução" });
      expect(r.success, date).toBe(false);
    }
  });
});
