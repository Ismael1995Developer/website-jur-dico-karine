/**
 * F3-H — contraste no Financeiro. O globals.css força `color: #fff
 * !important` em qualquer elemento cuja classe contenha `bg-red-` (até os
 * tons claros, bg-red-50/100) e nos descendentes. A caixa de erro do
 * FinanceiroForm e o selo "Despesa" do FinanceiroDetail ficavam brancos sobre
 * rosa. A correção é LOCAL (paleta rose); o globals.css não muda.
 *
 * Os dois trechos só aparecem com estado do cliente (erro de envio / dados
 * buscados na API), então o guarda é sobre o fonte; a cor computada foi
 * conferida no navegador.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const source = (file: string) =>
  readFileSync(fileURLToPath(new URL(file, import.meta.url)), "utf8");

describe("Financeiro — sem bg-red-* claro (texto branco forçado pelo globals.css)", () => {
  it("FinanceiroForm: caixa de erro em rose, anunciada como alerta", () => {
    const form = source("./FinanceiroForm.tsx");
    expect(form).not.toMatch(/bg-red-\d/);
    expect(form).toMatch(
      /role="alert"\s+className="[^"]*text-rose-800[^"]*bg-rose-50[^"]*border-rose-200/,
    );
  });

  it("FinanceiroDetail: selo 'Despesa' em rose; receita inalterada", () => {
    const detail = source("./FinanceiroDetail.tsx");
    expect(detail).not.toMatch(/bg-red-\d/);
    expect(detail).toContain(
      'isReceita ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-800"',
    );
  });
});
