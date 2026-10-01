import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Trava de arquitetura da Rodada 2A: o motor é puro. Varre o código-fonte
 * (não os testes) de definition/, engine/ e templates/ e falha se aparecer
 * dependência de banco, Next.js, módulos da aplicação, relógio global ou
 * aleatoriedade. `node:crypto` só é permitido no helper de checksum.
 */

const WORKFLOW_DIR = join(__dirname, "..");
const SCANNED = ["definition", "engine", "templates"];
const CRYPTO_ALLOWED = new Set(["definition/versioning.ts"]);

const FORBIDDEN: { pattern: RegExp; reason: string }[] = [
  { pattern: /from\s+["']@prisma\/client["']/, reason: "Prisma" },
  { pattern: /from\s+["']@\/lib\/prisma["']/, reason: "Prisma (singleton)" },
  { pattern: /from\s+["']@\/lib\//, reason: "módulo da aplicação" },
  { pattern: /from\s+["']next(\/|["'])/, reason: "Next.js" },
  { pattern: /\bnew Date\(\s*\)/, reason: "relógio global (new Date())" },
  { pattern: /\bDate\.now\s*\(/, reason: "relógio global (Date.now)" },
  { pattern: /\bMath\.random\s*\(/, reason: "aleatoriedade" },
  { pattern: /\brandomUUID\b/, reason: "aleatoriedade (UUID)" },
  { pattern: /\beval\s*\(|new Function\s*\(/, reason: "código executável" },
];

/** Recursivo: subpastas (ex.: templates/trabalhista/) também são motor puro. */
function sourceFiles(): string[] {
  return SCANNED.flatMap((dir) =>
    (readdirSync(join(WORKFLOW_DIR, dir), { recursive: true }) as string[])
      .map((name) => name.replaceAll("\\", "/"))
      .filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))
      .map((name) => `${dir}/${name}`),
  );
}

describe("arquitetura — motor puro", () => {
  it("existem arquivos a varrer (a trava não passa por engano)", () => {
    const files = sourceFiles();
    expect(files).toEqual(
      expect.arrayContaining([
        "engine/decide.ts",
        "engine/conditions.ts",
        "definition/schema.ts",
        "definition/graph-validator.ts",
        "templates/test-fixture.ts",
        "templates/trabalhista/trabalhista.ts",
        "templates/trabalhista/bundle-validator.ts",
      ]),
    );
  });

  it("engine/definition/templates não dependem de banco, Next, app, relógio ou aleatoriedade", () => {
    const violations: string[] = [];
    for (const file of sourceFiles()) {
      const source = readFileSync(join(WORKFLOW_DIR, file), "utf8");
      for (const { pattern, reason } of FORBIDDEN) {
        if (pattern.test(source)) violations.push(`${file}: ${reason}`);
      }
      if (
        !CRYPTO_ALLOWED.has(file) &&
        /from\s+["'](node:)?crypto["']/.test(source)
      ) {
        violations.push(`${file}: node:crypto fora do helper de checksum`);
      }
    }
    expect(violations).toEqual([]);
  });

  it("decide.ts só importa a definition como TIPO (não puxa checksum/crypto em runtime)", () => {
    const source = readFileSync(join(WORKFLOW_DIR, "engine/decide.ts"), "utf8");
    const definitionImports = source
      .split("\n")
      .filter((line) => /from\s+["']\.\.\/definition\//.test(line));
    expect(definitionImports.length).toBeGreaterThan(0);
    for (const line of source.match(
      /import[\s\S]*?from\s+["']\.\.\/definition\/[^"']+["']/g,
    ) ?? []) {
      expect(line.startsWith("import type")).toBe(true);
    }
  });

  it("as regras detectam o que dizem detectar", () => {
    const samples = [
      'import { prisma } from "@/lib/prisma";',
      'import { PrismaClient } from "@prisma/client";',
      'import { cookies } from "next/headers";',
      "const agora = new Date();",
      "const t = Date.now();",
      "const r = Math.random();",
      "const id = randomUUID();",
    ];
    for (const sample of samples) {
      expect(FORBIDDEN.some(({ pattern }) => pattern.test(sample))).toBe(true);
    }
    // Data a partir de valor recebido não é relógio global.
    expect(
      FORBIDDEN.some(({ pattern }) => pattern.test("new Date(input)")),
    ).toBe(false);
  });
});
