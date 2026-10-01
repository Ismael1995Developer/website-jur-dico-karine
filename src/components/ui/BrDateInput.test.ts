/**
 * BrDateInput — a digitação/colagem é lógica pura (`resolveBrDateChange`,
 * `syncBrDateText`, `brDateOwnError`) e a marcação é conferida com
 * `renderToStaticMarkup`, mesmo padrão de components.test.ts (o projeto não
 * tem DOM de teste). Roda com TZ=UTC.
 */
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  BR_DATE_INCOMPLETE_MESSAGE,
  BR_DATE_INVALID_MESSAGE,
  BrDateInput,
  brDateOwnError,
  resolveBrDateChange,
  syncBrDateText,
} from "./BrDateInput";

const noop = () => {};

describe("BrDateInput — digitação e callback", () => {
  it("digitar 30092026 mostra 30/09/2026 e avisa 2026-09-30", () => {
    expect(resolveBrDateChange("30092026", "")).toEqual({
      text: "30/09/2026",
      emit: "2026-09-30",
    });
  });

  it("digitar já com barras (30/09/2026) dá o mesmo resultado", () => {
    expect(resolveBrDateChange("30/09/2026", "")).toEqual({
      text: "30/09/2026",
      emit: "2026-09-30",
    });
  });

  it("máscara progressiva enquanto digita, sem avisar o pai", () => {
    expect(resolveBrDateChange("3", "")).toEqual({ text: "3", emit: null });
    expect(resolveBrDateChange("300", "")).toEqual({
      text: "30/0",
      emit: null,
    });
    expect(resolveBrDateChange("30092", "")).toEqual({
      text: "30/09/2",
      emit: null,
    });
  });

  it("inválidos: 31/02/2026 e 29/02/2027 nunca viram outra data", () => {
    expect(resolveBrDateChange("31022026", "")).toEqual({
      text: "31/02/2026",
      emit: null,
    });
    expect(resolveBrDateChange("29/02/2027", "")).toEqual({
      text: "29/02/2027",
      emit: null,
    });
  });

  it("válido: 29/02/2028 (bissexto)", () => {
    expect(resolveBrDateChange("29022028", "").emit).toBe("2028-02-29");
  });

  it("editar uma data válida para algo incompleto/inválido avisa '' (não fica a data antiga)", () => {
    expect(resolveBrDateChange("30/09/202", "2026-09-30")).toEqual({
      text: "30/09/202",
      emit: "",
    });
    expect(resolveBrDateChange("31/02/2026", "2026-09-30").emit).toBe("");
  });

  it("limpar o campo avisa ''", () => {
    expect(resolveBrDateChange("", "2026-09-30")).toEqual({
      text: "",
      emit: "",
    });
  });

  it("colar data: DD/MM/AAAA, com pontos, com espaços ou no formato técnico", () => {
    for (const pasted of [
      "30/09/2026",
      "30.09.2026",
      " 30/09/2026 ",
      "2026-09-30",
    ]) {
      expect(resolveBrDateChange(pasted, "")).toEqual({
        text: "30/09/2026",
        emit: "2026-09-30",
      });
    }
  });

  it("valor técnico igual ao atual não re-avisa o pai", () => {
    expect(resolveBrDateChange("30/09/2026", "2026-09-30").emit).toBeNull();
  });
});

describe("BrDateInput — sincronização com o valor de fora", () => {
  it("valor externo novo reescreve o texto em DD/MM/AAAA", () => {
    expect(syncBrDateText("", "2026-09-30")).toBe("30/09/2026");
    expect(syncBrDateText("01/01/2026", "2026-09-30")).toBe("30/09/2026");
  });

  it("limpar de fora apaga o texto", () => {
    expect(syncBrDateText("30/09/2026", "")).toBe("");
  });

  it("não apaga a digitação em andamento (texto incompleto ↔ valor '')", () => {
    expect(syncBrDateText("30/0", "")).toBe("30/0");
    expect(syncBrDateText("31/02/2026", "")).toBe("31/02/2026");
  });
});

describe("BrDateInput — mensagens de erro", () => {
  it("inválida aparece na hora; incompleta só depois de sair do campo", () => {
    expect(brDateOwnError("31/02/2026", false)).toBe(BR_DATE_INVALID_MESSAGE);
    expect(brDateOwnError("30/09", false)).toBeNull();
    expect(brDateOwnError("30/09", true)).toBe(BR_DATE_INCOMPLETE_MESSAGE);
    expect(brDateOwnError("30/09/2026", true)).toBeNull();
    expect(brDateOwnError("", true)).toBeNull();
  });
});

describe("BrDateInput — marcação e acessibilidade", () => {
  it("mostra o valor técnico em DD/MM/AAAA, nunca no formato americano", () => {
    const html = renderToStaticMarkup(
      createElement(BrDateInput, { value: "2026-09-30", onChange: noop }),
    );
    expect(html).toContain('value="30/09/2026"');
    expect(html).not.toContain("09/30/2026");
    expect(html).toContain('type="text"');
    expect(html).toContain('inputMode="numeric"');
    expect(html).toContain('placeholder="DD/MM/AAAA"');
    expect(html).not.toContain("aria-invalid");
  });

  it("label associado pelo id", () => {
    const html = renderToStaticMarkup(
      createElement(
        Fragment,
        null,
        createElement("label", { htmlFor: "vencimento" }, "Vencimento"),
        createElement(BrDateInput, {
          id: "vencimento",
          value: "",
          onChange: noop,
        }),
      ),
    );
    expect(html).toContain('for="vencimento"');
    expect(html).toContain('id="vencimento"');
    expect(html).toContain('value=""');
  });

  it("erro do formulário: texto visível, aria-invalid e aria-describedby", () => {
    const html = renderToStaticMarkup(
      createElement(BrDateInput, {
        id: "venc",
        value: "",
        onChange: noop,
        "aria-label": "Vencimento",
        error: "Informe o vencimento",
      }),
    );
    expect(html).toContain('aria-label="Vencimento"');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('aria-describedby="venc-erro"');
    expect(html).toContain('id="venc-erro"');
    expect(html).toContain("Informe o vencimento");
  });

  it("valor técnico inválido de fora não vira data rolada", () => {
    const html = renderToStaticMarkup(
      createElement(BrDateInput, { value: "2026-02-31", onChange: noop }),
    );
    expect(html).toContain('value=""');
    expect(html).not.toContain("03/03/2026");
  });
});
