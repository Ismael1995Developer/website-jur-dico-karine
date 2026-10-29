/**
 * Fronteira "use client" — regressão do deploy de 28/10/2026.
 *
 * Tudo o que um módulo `"use client"` exporta vira, no servidor, uma
 * referência de cliente: componente pode ser renderizado, mas função ou
 * constante não pode ser chamada/lida. `page-state.ts` importava
 * `defaultPeriodFilters` de `components/painel/PeriodFilter.tsx` e a página
 * do lançamento (Server Component) caiu em produção — nem o `tsc` nem o
 * `next build` acusam, só o runtime. Este teste acusa no CI.
 *
 * Regra: módulo SEM "use client" só importa de módulo "use client" nomes em
 * PascalCase (componentes) ou `import type`.
 */

import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC = path.resolve(__dirname, "..");

/** Módulos que só rodam no navegador, embora não tenham "use client". */
const BROWSER_ONLY = new Set([
  // Usa localStorage/sendBeacon; importado só pelo hook useBehaviorIntelligence.
  "lib/behavior-tracker/crm-sync.ts",
]);

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory())
      return entry.name === "generated" ? [] : sourceFiles(full);
    return /\.(tsx?|jsx?)$/.test(entry.name) && !/\.test\./.test(entry.name)
      ? [full]
      : [];
  });
}

const isClientModule = (source: string) =>
  /^(\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*["']use client["']/.test(source);

function resolveImport(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = path.join(SRC, spec.slice(2));
  else if (spec.startsWith(".")) base = path.resolve(path.dirname(from), spec);
  else return null;
  const candidates = [".ts", ".tsx", ".js", "/index.ts", "/index.tsx"].map(
    (ext) => base + ext,
  );
  return (
    [base, ...candidates].find(
      (c) => fs.existsSync(c) && fs.statSync(c).isFile(),
    ) ?? null
  );
}

const isComponentName = (name: string) =>
  /^[A-Z][a-z0-9]/.test(name) && !/^[A-Z0-9_]+$/.test(name);

describe('fronteira "use client"', () => {
  it("nenhum módulo de servidor importa função/constante de módulo cliente", () => {
    const files = sourceFiles(SRC);
    const sources = new Map(files.map((f) => [f, fs.readFileSync(f, "utf8")]));
    const clientModules = new Set(
      files.filter((f) => isClientModule(sources.get(f)!)),
    );

    const violations: string[] = [];
    for (const file of files) {
      const rel = path.relative(SRC, file).split(path.sep).join("/");
      if (clientModules.has(file) || BROWSER_ONLY.has(rel)) continue;
      const importRe =
        /import\s+(type\s+)?([\s\S]*?)\s+from\s+["']([^"']+)["']/g;
      for (const match of sources.get(file)!.matchAll(importRe)) {
        if (match[1]) continue;
        const target = resolveImport(file, match[3]);
        if (!target || !clientModules.has(target)) continue;
        const named = (/\{([\s\S]*)\}/.exec(match[2])?.[1] ?? "")
          .split(",")
          .map((part) => part.trim())
          .filter((part) => part && !part.startsWith("type "))
          .map((part) => part.split(/\s+as\s+/)[0]);
        const bad = named.filter((name) => !isComponentName(name));
        if (bad.length)
          violations.push(`${rel} ← ${match[3]}: ${bad.join(", ")}`);
      }
    }

    expect(violations).toEqual([]);
  });
});
