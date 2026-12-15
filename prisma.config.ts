// Configuração do Prisma CLI (Prisma 7): a URL do banco e o seed saíram do
// schema.prisma e do package.json. O CLI não lê mais o .env sozinho — o
// dotenv carrega aqui (em produção a variável já vem do docker-compose).
import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // `prisma generate` no build da imagem roda sem banco: string vazia em
    // vez de erro. migrate/db exigem a variável de verdade.
    url: process.env.DATABASE_URL ?? "",
  },
});
