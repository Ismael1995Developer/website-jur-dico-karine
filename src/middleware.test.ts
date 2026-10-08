import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "./middleware";

/** O middleware repassa método e caminho (sem query) às rotas da API do
 * painel para o log de acesso por chave — sempre o valor real, nunca o que
 * o cliente mandou nesses headers. */

const forwarded = (res: Response, name: string) =>
  res.headers.get(`x-middleware-request-${name}`);

describe("middleware — método e caminho para o log de acesso", () => {
  it("/api/painel: grava método e caminho, sem a query", () => {
    const res = middleware(
      new NextRequest(
        "https://exemplo.test/api/painel/financeiro/lancamentos?from=2026-10-01",
      ),
    );
    expect(forwarded(res, "x-lp-request-method")).toBe("GET");
    expect(forwarded(res, "x-lp-request-path")).toBe(
      "/api/painel/financeiro/lancamentos",
    );
  });

  it("valor forjado pelo cliente é sobrescrito", () => {
    const res = middleware(
      new NextRequest("https://exemplo.test/api/painel/financeiro", {
        method: "POST",
        headers: {
          "x-lp-request-method": "GET",
          "x-lp-request-path": "/api/painel/outra-coisa",
        },
      }),
    );
    expect(forwarded(res, "x-lp-request-method")).toBe("POST");
    expect(forwarded(res, "x-lp-request-path")).toBe("/api/painel/financeiro");
  });

  it("fora de /api/painel: não mexe nos headers da requisição", () => {
    const res = middleware(new NextRequest("https://exemplo.test/blog"));
    expect(forwarded(res, "x-lp-request-path")).toBeNull();
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });
});
