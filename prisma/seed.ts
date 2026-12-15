/**
 * Seed do Blog CMS.
 * - Cria/atualiza o ADMIN inicial a partir das variáveis BLOG_ADMIN_*.
 * - Importa os artigos .mdx existentes (src/content/posts) para o banco,
 *   apenas se ainda não existirem (idempotente por slug).
 *
 * Executado por: `npm run db:seed` ou automaticamente em `prisma db seed`.
 */
import { createPrismaClient } from "../src/lib/prisma-client";
import bcrypt from "bcryptjs";
import fs from "fs";
import path from "path";
import matter from "gray-matter";

const prisma = createPrismaClient();

function estimateReadTime(markdown: string): string {
  const words = markdown.trim().split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.round(words / 200))} min`;
}

async function main() {
  const name = process.env.BLOG_ADMIN_NAME || "Administrador";
  const email = (process.env.BLOG_ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.BLOG_ADMIN_PASSWORD || "";

  if (!email || !password) {
    console.warn(
      "⚠️  BLOG_ADMIN_EMAIL/BLOG_ADMIN_PASSWORD não definidos — admin não criado.",
    );
  }

  let admin = null;
  if (email && password) {
    const passwordHash = await bcrypt.hash(password, 10);
    admin = await prisma.user.upsert({
      where: { email },
      update: { name, role: "ADMIN", active: true },
      create: { name, email, passwordHash, role: "ADMIN" },
    });
    console.log(`✅ Admin pronto: ${admin.email} (id ${admin.id})`);
  }

  // Importar artigos MDX existentes (uma vez)
  const postsDir = path.join(process.cwd(), "src/content/posts");
  if (admin && fs.existsSync(postsDir)) {
    const files = fs.readdirSync(postsDir).filter((f) => f.endsWith(".mdx"));
    let imported = 0;
    for (const file of files) {
      const slug = file.replace(/\.mdx$/, "");
      const exists = await prisma.post.findUnique({ where: { slug } });
      if (exists) continue;

      const raw = fs.readFileSync(path.join(postsDir, file), "utf8");
      const { data, content } = matter(raw);
      const tags = Array.isArray(data.tags) ? data.tags : [];
      const published = data.date ? new Date(data.date) : new Date();

      await prisma.post.create({
        data: {
          slug,
          title: data.title || slug,
          excerpt: data.excerpt || "",
          content,
          coverImage: data.image || null,
          category: data.category || "Atendimento Jurídico E Consultas",
          tags: JSON.stringify(tags),
          status: "PUBLISHED",
          featured: Boolean(data.featured),
          readTime: data.readTime || estimateReadTime(content),
          publishedAt: published,
          authorId: admin.id,
        },
      });
      imported++;
    }
    console.log(`✅ Artigos importados: ${imported} (de ${files.length} .mdx)`);
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
