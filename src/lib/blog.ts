import { prisma } from "@/lib/prisma";

/** Formato consumido pelas páginas públicas do blog. */
export interface PublicPost {
  slug: string;
  title: string;
  excerpt: string;
  content: string; // Markdown
  image: string;
  category: string;
  tags: string[];
  featured: boolean;
  readTime: string;
  author: string;
  date: string; // ISO (publishedAt ou createdAt)
  updatedAt: string; // ISO
  status: string;
}

/**
 * Autora exibida em todos os posts do site. O blog é da Dra. Karine; o
 * usuário que cadastrou o post no painel (ex.: quem fez a manutenção do site)
 * não é o autor do conteúdo.
 */
export const AUTORA_BLOG = "Dra. Karine Paulino";

const FALLBACK_IMAGE = "/images/social-share-1200x630.webp";

const OWN_HOSTS = new Set([
  "karinepaulinoadvocacia.com.br",
  "www.karinepaulinoadvocacia.com.br",
]);

/**
 * Capa do post apta para `next/image`: só caminho local. O otimizador de
 * imagens não aceita mais host remoto (SEC-01), então URL absoluta de
 * terceiros viraria erro de renderização na página — cai no fallback. URL do
 * próprio domínio é reduzida ao caminho.
 */
export function safeCoverImage(value: string | null | undefined): string {
  const raw = value?.trim();
  if (!raw) return FALLBACK_IMAGE;
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  try {
    const url = new URL(raw);
    if (url.protocol === "https:" && OWN_HOSTS.has(url.hostname)) {
      return `${url.pathname}${url.search}`;
    }
  } catch {
    // não é URL: cai no fallback
  }
  return FALLBACK_IMAGE;
}

type PostWithAuthor = {
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  coverImage: string | null;
  category: string;
  tags: string;
  featured: boolean;
  readTime: string;
  status: string;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

function parseTags(tags: string): string[] {
  try {
    const parsed = JSON.parse(tags);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return tags
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
  }
}

function toPublicPost(post: PostWithAuthor): PublicPost {
  return {
    slug: post.slug,
    title: post.title,
    excerpt: post.excerpt,
    content: post.content,
    image: safeCoverImage(post.coverImage),
    category: post.category,
    tags: parseTags(post.tags),
    featured: post.featured,
    readTime: post.readTime,
    author: AUTORA_BLOG,
    date: (post.publishedAt ?? post.createdAt).toISOString(),
    updatedAt: post.updatedAt.toISOString(),
    status: post.status,
  };
}

/** Todos os posts publicados, mais recentes primeiro. */
export async function getPublishedPosts(): Promise<PublicPost[]> {
  const posts = await prisma.post.findMany({
    where: { status: "PUBLISHED" },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
  });
  return posts.map(toPublicPost);
}

/** Post publicado por slug (para a página pública). */
export async function getPublishedPostBySlug(
  slug: string,
): Promise<PublicPost | null> {
  const post = await prisma.post.findFirst({
    where: { slug, status: "PUBLISHED" },
  });
  return post ? toPublicPost(post) : null;
}

/** Artigos relacionados (mesma categoria), excluindo o atual. */
export async function getRelatedPosts(
  slug: string,
  category: string,
  limit = 3,
): Promise<PublicPost[]> {
  const posts = await prisma.post.findMany({
    where: { status: "PUBLISHED", category, slug: { not: slug } },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    take: limit,
  });
  return posts.map(toPublicPost);
}

/** Resumo de post para listas (sem o corpo do artigo). */
export interface PostResumo {
  slug: string;
  title: string;
  excerpt: string;
  image: string;
  category: string;
  date: string;
}

/**
 * Posts publicados mais recentes, opcionalmente só de algumas categorias.
 * Se as categorias não tiverem posts, completa com os mais recentes do blog.
 * Nunca lança: sem banco, devolve lista vazia e a seção que usa isto
 * simplesmente não aparece.
 */
export async function getRecentPosts(
  options: { limit?: number; categories?: string[] } = {},
): Promise<PostResumo[]> {
  // No `next build` o banco normalmente não está acessível: não tenta (evita
  // erros no log). As páginas com ISR buscam os posts na regeneração.
  if (process.env.NEXT_PHASE === "phase-production-build") return [];

  const limit = options.limit ?? 3;
  const select = {
    slug: true,
    title: true,
    excerpt: true,
    coverImage: true,
    category: true,
    publishedAt: true,
    createdAt: true,
  } as const;
  const orderBy = [
    { publishedAt: "desc" as const },
    { createdAt: "desc" as const },
  ];

  try {
    const daCategoria = options.categories?.length
      ? await prisma.post.findMany({
          where: { status: "PUBLISHED", category: { in: options.categories } },
          orderBy,
          take: limit,
          select,
        })
      : [];
    const faltam = limit - daCategoria.length;
    const outros =
      faltam > 0
        ? await prisma.post.findMany({
            where: {
              status: "PUBLISHED",
              slug: { notIn: daCategoria.map((p) => p.slug) },
            },
            orderBy,
            take: faltam,
            select,
          })
        : [];

    return [...daCategoria, ...outros].map((post) => ({
      slug: post.slug,
      title: post.title,
      excerpt: post.excerpt,
      image: safeCoverImage(post.coverImage),
      category: post.category,
      date: (post.publishedAt ?? post.createdAt).toISOString(),
    }));
  } catch {
    return [];
  }
}

/** Slugs e datas de todos os posts publicados (para o sitemap). */
export async function getPublishedPostsForSitemap(): Promise<
  { slug: string; updatedAt: Date }[]
> {
  return prisma.post.findMany({
    where: { status: "PUBLISHED" },
    orderBy: { publishedAt: "desc" },
    select: { slug: true, updatedAt: true },
  });
}

/** Página de serviço relacionada à categoria do post (bloco no fim do artigo). */
export function paginaRelacionadaAoPost(category: string): {
  href: string;
  rotulo: string;
} {
  const c = category.toLowerCase();
  if (c.includes("trabalh")) {
    return { href: "/servicos/trabalho", rotulo: "Direito do Trabalho" };
  }
  if (c.includes("família") || c.includes("familia") || c.includes("mulher")) {
    return { href: "/servicos/familia", rotulo: "Direito de Família" };
  }
  if (c.includes("crime") || c.includes("penal") || c.includes("defesa")) {
    return { href: "/servicos/penal", rotulo: "Direito Penal" };
  }
  if (c.includes("cidad")) {
    return { href: "/servicos/civel", rotulo: "Direito Civil" };
  }
  return { href: "/servicos", rotulo: "Áreas de atuação" };
}

/** Categorias de post relacionadas a cada área de atuação do site. */
export const CATEGORIAS_POR_AREA: Record<string, string[]> = {
  trabalho: ["Direitos Do Trabalhador", "Direito do Trabalho"],
  familia: ["Direito de Família", "Direitos Das Mulheres"],
  penal: ["Crimes E Defesa", "Direitos Das Mulheres"],
  criminal: ["Crimes E Defesa"],
  civel: ["Direitos Do Cidadão"],
  previdenciario: ["Direitos Do Cidadão"],
  empresarial: ["Direitos Do Trabalhador", "Direito do Trabalho"],
};

/* ---------- Utilitários compartilhados (slug, tempo de leitura) ---------- */

export function slugify(text: string): string {
  return text
    .toString()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // remove acentos
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

export function estimateReadTime(markdown: string): string {
  const words = markdown.trim().split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.round(words / 200));
  return `${minutes} min`;
}
