import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Testes unitários do ERP (Fase C+). Ambiente node — os testes atuais são de
// lógica pura (sem DB nem DOM). O alias "@" espelha o paths do tsconfig.
export default defineConfig({
  // JSX automático, como no Next: componentes sem `import React` também
  // podem ser renderizados nos testes de marcação (renderToStaticMarkup).
  esbuild: { jsx: "automatic" },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.{test,spec}.ts"],
  },
});
