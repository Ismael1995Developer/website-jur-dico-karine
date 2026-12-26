import { readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SERVICOS_POR_AREA } from "./servicos-por-area";

const RAIZ = join(process.cwd(), "src/app/servicos");

describe("SERVICOS_POR_AREA", () => {
  for (const [area, subpaginas] of Object.entries(SERVICOS_POR_AREA)) {
    it(`${area}: lista exatamente as subpáginas que existem`, () => {
      const pastas = readdirSync(join(RAIZ, area), { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .filter((d) => existsSync(join(RAIZ, area, d.name, "page.tsx")))
        .map((d) => `/servicos/${area}/${d.name}`)
        .sort();
      expect(subpaginas.map((s) => s.href).sort()).toEqual(pastas);
    });
  }
});
