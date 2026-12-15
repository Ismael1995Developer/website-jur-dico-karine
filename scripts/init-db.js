/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Inicialização do banco no start do container (sem tsx).
 *  - Garante o ADMIN inicial (variáveis BLOG_ADMIN_*).
 *  - Importa os artigos de prisma/seed-posts.json se ainda não existirem.
 * Idempotente: pode rodar a cada boot.
 */
const path = require("path");
const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");
const bcrypt = require("bcryptjs");

// Prisma 7: conexão pelo driver adapter do pg (mesma configuração de
// src/lib/prisma-client.ts; este script é CommonJS e não importa o TS).
const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 5000,
  }),
});

async function main() {
  const name = process.env.BLOG_ADMIN_NAME || "Administrador";
  const email = (process.env.BLOG_ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.BLOG_ADMIN_PASSWORD || "";

  // Admin extra opcional (ex.: desenvolvedor) — só é criado/atualizado se as
  // duas variáveis estiverem definidas (BUG-001: antes era um e-mail/senha
  // hardcoded neste arquivo, versionado no Git). Login por e-mail.
  const devAdminEmail = (process.env.DEV_ADMIN_EMAIL || "")
    .trim()
    .toLowerCase();
  const devAdminName = process.env.DEV_ADMIN_NAME || "Admin (Dev)";
  const devAdminPassword = process.env.DEV_ADMIN_PASSWORD || "";
  if (devAdminEmail && devAdminPassword) {
    const passwordHash = await bcrypt.hash(devAdminPassword, 10);
    await prisma.user.upsert({
      where: { email: devAdminEmail },
      update: { name: devAdminName, role: "ADMIN", active: true },
      create: {
        name: devAdminName,
        email: devAdminEmail,
        passwordHash,
        role: "ADMIN",
      },
    });
    console.log(`[init-db] Admin extra pronto: ${devAdminEmail}`);
  }

  let admin = null;
  if (email && password) {
    const passwordHash = await bcrypt.hash(password, 10);
    admin = await prisma.user.upsert({
      where: { email },
      update: { name, role: "ADMIN", active: true },
      create: { name, email, passwordHash, role: "ADMIN" },
    });
    console.log(`[init-db] Admin pronto: ${admin.email}`);
  } else {
    console.warn(
      "[init-db] BLOG_ADMIN_EMAIL/BLOG_ADMIN_PASSWORD ausentes — admin não criado.",
    );
    admin = await prisma.user.findFirst({ where: { role: "ADMIN" } });
  }

  if (!admin) {
    console.warn("[init-db] Sem admin — pulando importação de posts.");
    return;
  }

  // Modelos de documento (ERP — Fase F). Idempotente: cria se o nome não existir.
  let docTemplates = [];
  try {
    docTemplates = require(
      path.join(__dirname, "../prisma/seed-document-templates.json"),
    );
  } catch {
    docTemplates = [];
  }
  let tplCreated = 0;
  for (const t of docTemplates) {
    const exists = await prisma.documentTemplate.findFirst({
      where: { name: t.name },
    });
    if (exists) continue;
    const variables = [
      ...new Set(
        [...String(t.content).matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map(
          (m) => m[1],
        ),
      ),
    ];
    await prisma.documentTemplate.create({
      data: {
        name: t.name,
        type: t.type || "outros",
        area: t.area ?? null,
        content: t.content,
        variables,
        category: t.category ?? null,
        isActive: true,
        createdById: admin.id,
      },
    });
    tplCreated++;
  }
  console.log(
    `[init-db] Modelos de documento criados: ${tplCreated}/${docTemplates.length}`,
  );

  // Listas configuráveis (Configurações). Idempotente por (kind, value).
  let sysOptions = [];
  try {
    sysOptions = require(
      path.join(__dirname, "../prisma/seed-system-options.json"),
    );
  } catch {
    sysOptions = [];
  }
  // Idempotente: cria o que falta; para o que já existe, só corrige o rótulo
  // se o texto do seed mudou (não mexe em `active`/`sortOrder` já customizados).
  let optCreated = 0;
  let optRelabeled = 0;
  for (const o of sysOptions) {
    // `@@unique([kind, value])` virou `[tenantId, kind, value]` (LegisPro
    // Fase 1.1) — a chave `kind_value` não existe mais no client. Mesmo padrão
    // de options-repository.ts: `findFirst` por (kind, value).
    const existing = await prisma.systemOption.findFirst({
      where: { kind: o.kind, value: o.value },
    });
    if (!existing) {
      await prisma.systemOption.create({
        data: {
          kind: o.kind,
          value: o.value,
          label: o.label,
          sortOrder: o.sortOrder ?? 0,
          active: true,
        },
      });
      optCreated++;
      continue;
    }
    if (existing.label !== o.label) {
      await prisma.systemOption.update({
        where: { id: existing.id },
        data: { label: o.label },
      });
      optRelabeled++;
    }
  }
  console.log(
    `[init-db] Opções do sistema criadas: ${optCreated}/${sysOptions.length} (rótulos corrigidos: ${optRelabeled})`,
  );

  let seedPosts = [];
  try {
    seedPosts = require(path.join(__dirname, "../prisma/seed-posts.json"));
  } catch {
    console.warn("[init-db] seed-posts.json não encontrado — nada a importar.");
    return;
  }

  let imported = 0;
  for (const p of seedPosts) {
    const exists = await prisma.post.findUnique({ where: { slug: p.slug } });
    if (exists) continue;
    await prisma.post.create({
      data: {
        slug: p.slug,
        title: p.title,
        excerpt: p.excerpt || "",
        content: p.content,
        coverImage: p.coverImage || null,
        category: p.category || "Atendimento Jurídico E Consultas",
        tags: JSON.stringify(Array.isArray(p.tags) ? p.tags : []),
        status: "PUBLISHED",
        featured: Boolean(p.featured),
        readTime: p.readTime || "5 min",
        publishedAt: p.publishedAt ? new Date(p.publishedAt) : new Date(),
        authorId: admin.id,
      },
    });
    imported++;
  }
  console.log(`[init-db] Posts importados: ${imported}/${seedPosts.length}`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error("[init-db] Erro:", e);
    await prisma.$disconnect();
    // Não derruba o container por falha de seed; apenas registra.
    process.exit(0);
  });
