import { describe, expect, it } from "vitest";
import {
  CNJ_REQUIRED_STATUSES,
  PROCESS_RITOS_BY_AREA,
  processNumberRuleViolation,
  ritoRuleViolation,
  ritosForArea,
} from "./process-rules";
import { PROCESS_STATUSES } from "./types";

const CNJ = "0001234-56.2026.5.04.0001";

describe("processNumberRuleViolation — CNJ × status (D1)", () => {
  it("pre_protocolo sem CNJ: válido", () => {
    expect(processNumberRuleViolation("pre_protocolo", null)).toBeNull();
    expect(processNumberRuleViolation("pre_protocolo", "")).toBeNull();
  });

  it("arquivado sem CNJ: válido (pré-processo encerrado antes do protocolo)", () => {
    expect(processNumberRuleViolation("arquivado", null)).toBeNull();
    expect(processNumberRuleViolation("arquivado", undefined)).toBeNull();
  });

  it("finalizado sem CNJ: válido (ex.: acordo antes do protocolo)", () => {
    expect(processNumberRuleViolation("finalizado", null)).toBeNull();
    expect(processNumberRuleViolation("finalizado", "")).toBeNull();
  });

  it("em_andamento sem CNJ: inválido", () => {
    expect(processNumberRuleViolation("em_andamento", null)).toMatch(
      /Informe o número do processo/,
    );
    expect(processNumberRuleViolation("em_andamento", "")).toMatch(
      /Informe o número do processo/,
    );
  });

  it("suspenso sem CNJ: inválido", () => {
    expect(processNumberRuleViolation("suspenso", null)).toMatch(
      /Informe o número do processo/,
    );
  });

  it("CNJ com 20 dígitos (com ou sem máscara) vale em qualquer status", () => {
    for (const status of PROCESS_STATUSES) {
      expect(processNumberRuleViolation(status, CNJ)).toBeNull();
      expect(
        processNumberRuleViolation(status, CNJ.replace(/\D/g, "")),
      ).toBeNull();
    }
  });

  it("CNJ informado fora de formato: 20 dígitos, em qualquer status", () => {
    for (const status of PROCESS_STATUSES) {
      expect(processNumberRuleViolation(status, "123")).toBe(
        "Número CNJ deve ter 20 dígitos",
      );
    }
  });

  it("só em_andamento e suspenso exigem CNJ — nenhum status novo inventado", () => {
    expect([...CNJ_REQUIRED_STATUSES].sort()).toEqual([
      "em_andamento",
      "suspenso",
    ]);
    for (const status of CNJ_REQUIRED_STATUSES) {
      expect(PROCESS_STATUSES).toContain(status);
    }
  });
});

describe("ritoRuleViolation — rito por área (D4)", () => {
  it("trabalhista aceita ORDINARIO, SUMARISSIMO e SUMARIO", () => {
    for (const rito of ["ORDINARIO", "SUMARISSIMO", "SUMARIO"]) {
      expect(ritoRuleViolation("trabalhista", rito)).toBeNull();
    }
  });

  it("trabalhista recusa rito fora da lista (e diferença de caixa)", () => {
    expect(ritoRuleViolation("trabalhista", "COMUM")).toMatch(
      /Rito inválido para a área "trabalhista"/,
    );
    expect(ritoRuleViolation("trabalhista", "ordinario")).not.toBeNull();
  });

  it("rito vazio é sempre válido (pré-processo, registros antigos)", () => {
    for (const area of ["trabalhista", "civil", "familia"]) {
      expect(ritoRuleViolation(area, null)).toBeNull();
      expect(ritoRuleViolation(area, undefined)).toBeNull();
      expect(ritoRuleViolation(area, "")).toBeNull();
    }
  });

  it("área sem lista configurada não aceita rito — nunca herda o trabalhista", () => {
    expect(ritosForArea("civil")).toEqual([]);
    expect(ritoRuleViolation("civil", "ORDINARIO")).toMatch(
      /não se aplica à área "civil"/,
    );
  });

  it("vocabulário é por área: só trabalhista configurado por enquanto", () => {
    expect(Object.keys(PROCESS_RITOS_BY_AREA)).toEqual(["trabalhista"]);
  });
});
