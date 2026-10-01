import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      // Desabilitar regras que podem causar problemas
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
        },
      ],
      "react/no-unescaped-entities": "warn",
      "react-hooks/exhaustive-deps": "warn",
      "@next/next/no-img-element": "warn",
      "@next/next/no-html-link-for-pages": "warn",
    },
  },
  {
    // Datas visíveis passam SEMPRE por src/lib/datas.ts (DD/MM/AAAA,
    // DD/MM/AAAA HH:mm, MM/AAAA, fuso de São Paulo). Bloqueia só APIs que
    // são sempre de data — toLocaleString de número/moeda segue livre. Uso
    // técnico (chave de dia em SP) exige eslint-disable com justificativa.
    files: ["src/**/*.{ts,tsx}"],
    ignores: [
      "src/lib/datas.ts",
      // Código morto (não importado), documentado na F1b — fora do guard
      // para não misturar limpeza com a padronização.
      "src/lib/formHandler.ts",
      "src/components/booking/BookingConfirmation.tsx",
      "src/components/website/WebsiteBookings.tsx",
    ],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.property.name='toLocaleDateString']",
          message:
            "Data na tela: use formatDateBR/formatInstantDateBR/formatLongDateBR de src/lib/datas.ts.",
        },
        {
          selector: "CallExpression[callee.property.name='toLocaleTimeString']",
          message:
            "Hora na tela: use formatTimeBR/formatDateTimeBR de src/lib/datas.ts.",
        },
        {
          selector:
            "NewExpression[callee.object.name='Intl'][callee.property.name='DateTimeFormat']",
          message: "Formatação/conversão de data: use src/lib/datas.ts.",
        },
        {
          selector:
            "CallExpression[callee.object.name='Intl'][callee.property.name='DateTimeFormat']",
          message: "Formatação/conversão de data: use src/lib/datas.ts.",
        },
        {
          selector:
            "CallExpression[callee.property.name='toLocaleString'][callee.object.type='NewExpression'][callee.object.callee.name='Date']",
          message:
            "Data/hora na tela: use formatDateTimeBR de src/lib/datas.ts.",
        },
        {
          selector:
            "CallExpression[callee.property.name='toLocaleString'] > ObjectExpression > Property[key.name=/^(dateStyle|timeStyle|weekday|era|year|month|day|hour|minute|second|timeZone|hourCycle|hour12)$/]",
          message:
            "Data/hora na tela: use formatDateTimeBR de src/lib/datas.ts.",
        },
      ],
    },
  },
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "out/**",
      "build/**",
      "public/**",
      "*.config.js",
      "*.config.ts",
      "scripts/**",
      "next-env.d.ts",
    ],
  },
];

export default eslintConfig;
