import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getRecentPosts } from "@/lib/blog";
import { formatInstantDateBR } from "@/lib/datas";

interface ArtigosRecentesProps {
  titulo?: string;
  descricao?: string;
  /** Categorias de post priorizadas (ver CATEGORIAS_POR_AREA em lib/blog). */
  categorias?: string[];
  limite?: number;
  /** Fundo da seção, para alternar com as seções vizinhas. */
  fundo?: "branco" | "cinza";
}

/**
 * Artigos recentes do blog, com link para cada post e para o /blog.
 * Componente de servidor: não aparece se não houver posts (ou banco).
 * Os cliques nos posts viram o evento `blog_post_click` no GA4.
 */
export default async function ArtigosRecentes({
  titulo = "Artigos recentes do Blog",
  descricao = "Conteúdo informativo para entender seus direitos.",
  categorias,
  limite = 3,
  fundo = "branco",
}: ArtigosRecentesProps) {
  const posts = await getRecentPosts({ limit: limite, categories: categorias });
  if (posts.length === 0) return null;

  return (
    <section
      className={`py-16 md:py-20 ${fundo === "cinza" ? "bg-gray-50" : "bg-white"}`}
      aria-labelledby="artigos-recentes-titulo"
      data-track-location="artigos_recentes"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-8">
          <div>
            <h2
              id="artigos-recentes-titulo"
              className="text-2xl md:text-3xl font-bold text-gray-900"
            >
              {titulo}
            </h2>
            <p className="mt-2 text-gray-600">{descricao}</p>
          </div>
          <Link
            href="/blog"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-dark hover:underline"
          >
            Ver todos os artigos
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {posts.map((post) => (
            <article
              key={post.slug}
              className="flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white"
            >
              <Link
                href={`/blog/${post.slug}`}
                className="relative block h-40"
                tabIndex={-1}
                aria-hidden="true"
              >
                <Image
                  src={post.image}
                  alt=""
                  fill
                  sizes="(max-width: 768px) 100vw, 33vw"
                  className="object-cover"
                />
              </Link>
              <div className="flex flex-1 flex-col p-5">
                <p className="text-xs text-gray-500">
                  {post.category} · {formatInstantDateBR(post.date, post.date)}
                </p>
                <h3 className="mt-2 text-base font-bold text-gray-900 line-clamp-2">
                  <Link
                    href={`/blog/${post.slug}`}
                    className="hover:text-primary-dark"
                  >
                    {post.title}
                  </Link>
                </h3>
                <p className="mt-2 text-sm text-gray-600 line-clamp-3 flex-1">
                  {post.excerpt}
                </p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
