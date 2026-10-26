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
  status: string;
}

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
  author: { name: string };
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
    author: post.author?.name || "Dra. Karine Paulino",
    date: (post.publishedAt ?? post.createdAt).toISOString(),
    status: post.status,
  };
}

const authorSelect = { author: { select: { name: true } } };

/** Todos os posts publicados, mais recentes primeiro. */
export async function getPublishedPosts(): Promise<PublicPost[]> {
  const posts = await prisma.post.findMany({
    where: { status: "PUBLISHED" },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    include: authorSelect,
  });
  return posts.map(toPublicPost);
}

/** Post publicado por slug (para a página pública). */
export async function getPublishedPostBySlug(
  slug: string,
): Promise<PublicPost | null> {
  const post = await prisma.post.findFirst({
    where: { slug, status: "PUBLISHED" },
    include: authorSelect,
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
    include: authorSelect,
  });
  return posts.map(toPublicPost);
}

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
