import { getServerSideSitemap, type ISitemapField } from "next-sitemap";
import { getPublishedPostsForSitemap } from "@/lib/blog";
import { SITE_URL } from "@/data/escritorio";

/**
 * Sitemap do blog, gerado na hora a partir do banco (posts publicados, com
 * lastmod = última alteração do post). Fica no índice /sitemap.xml junto com
 * o sitemap das páginas estáticas (next-sitemap, no build).
 */
export const dynamic = "force-dynamic";

export async function GET() {
  let posts: { slug: string; updatedAt: Date }[] = [];
  try {
    posts = await getPublishedPostsForSitemap();
  } catch {
    // Sem banco: publica ao menos o /blog, sem derrubar o sitemap.
  }

  const ultimaAlteracao = posts.reduce<Date | null>(
    (maisRecente, p) =>
      !maisRecente || p.updatedAt > maisRecente ? p.updatedAt : maisRecente,
    null,
  );

  const fields: ISitemapField[] = [
    {
      loc: `${SITE_URL}/blog`,
      lastmod: (ultimaAlteracao ?? new Date()).toISOString(),
      changefreq: "weekly",
      priority: 0.8,
    },
    ...posts.map((p) => ({
      loc: `${SITE_URL}/blog/${encodeURIComponent(p.slug)}`,
      lastmod: p.updatedAt.toISOString(),
      changefreq: "monthly" as const,
      priority: 0.7,
    })),
  ];

  return getServerSideSitemap(fields, {
    "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
  });
}
