import { Metadata } from "next";
import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Children, isValidElement } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Components } from "react-markdown";
import { CalendarDays, ChevronRight, Clock, ListOrdered } from "lucide-react";
import {
  getPublishedPostBySlug,
  getRecentPosts,
  getRelatedPosts,
  type PostResumo,
} from "@/lib/blog";
import { generateSEOMetadata } from "@/components/SEO";
import {
  formatInstantDateBR,
  formatLongDateBR,
  saoPauloDateKey,
} from "@/lib/datas";
import { descricaoSeoPost, tituloSeoPost } from "@/lib/blog-seo";
import { removerH1Duplicado } from "@/lib/blog-correcoes";
import {
  contadorDeIds,
  extrairSumario,
  type ItemSumario,
} from "@/lib/blog-sumario";
import BlogPostingSchema from "@/components/blog/BlogPostingSchema";
import BlogPostCTA from "@/components/blog/BlogPostCTA";
import BlogContatoCard from "@/components/blog/BlogContatoCard";
import { FORMACAO_POS_TEXTO, FOTO_KARINE, OAB } from "@/data/escritorio";

// Posts são criados em runtime (banco) — renderização dinâmica.
export const dynamic = "force-dynamic";

/** Sumário só para artigos com pelo menos 3 subtítulos. */
const MINIMO_SUMARIO = 3;

interface BlogPostPageProps {
  params: Promise<{ slug: string }>;
}

/** Texto puro dos filhos de um título renderizado (para o id da âncora). */
function textoDosFilhos(children: ReactNode): string {
  return Children.toArray(children)
    .map((c) =>
      typeof c === "string" || typeof c === "number"
        ? String(c)
        : isValidElement<{ children?: ReactNode }>(c)
          ? textoDosFilhos(c.props.children)
          : "",
    )
    .join("");
}

/** "21 de janeiro de 2024" (dia civil de São Paulo). */
function dataPorExtenso(iso: string): string {
  const longa = formatLongDateBR(saoPauloDateKey(new Date(iso)));
  return longa.includes(", ") ? longa.split(", ").slice(1).join(", ") : longa;
}

export async function generateMetadata({
  params,
}: BlogPostPageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublishedPostBySlug(slug);

  if (!post) {
    return { title: "Post não encontrado" };
  }

  return generateSEOMetadata({
    title: tituloSeoPost(post.title),
    description: descricaoSeoPost(post.excerpt),
    keywords: post.tags || [],
    canonical: `/blog/${slug}`,
    ogType: "article",
    articleAuthor: post.author,
    articlePublishedTime: post.date,
    ogImage: post.image,
  });
}

function Sumario({ itens }: { itens: ItemSumario[] }) {
  return (
    <ol className="space-y-2 text-sm">
      {itens.map((item, i) => (
        <li key={item.id} className="flex gap-2">
          <span className="w-5 shrink-0 text-right text-gray-500">
            {i + 1}.
          </span>
          <a
            href={`#${item.id}`}
            className="text-gray-800 no-underline hover:text-primary hover:underline"
          >
            {item.texto}
          </a>
        </li>
      ))}
    </ol>
  );
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { slug } = await params;
  const post = await getPublishedPostBySlug(slug);

  if (!post) {
    notFound();
  }

  const conteudo = removerH1Duplicado(post.content, post.title).conteudo;
  const sumario = extrairSumario(conteudo);
  const comSumario = sumario.length >= MINIMO_SUMARIO;

  // Subtítulos "# " e "## " viram <h2> com a mesma âncora do sumário (a
  // página já tem o <h1>: um só por página).
  const proximoId = contadorDeIds();
  const tituloComAncora = ({ children }: { children?: ReactNode }) => (
    <h2 id={proximoId(textoDosFilhos(children))}>{children}</h2>
  );
  const markdownComponents: Components = {
    h1: tituloComAncora,
    h2: tituloComAncora,
  };

  // Recomendados: mesma categoria; completa com os mais recentes.
  const relacionados: PostResumo[] = (
    await getRelatedPosts(post.slug, post.category, 3)
  ).map(({ slug, title, excerpt, image, category, date }) => ({
    slug,
    title,
    excerpt,
    image,
    category,
    date,
  }));
  if (relacionados.length < 3) {
    const recentes = await getRecentPosts({ limit: 6 });
    for (const r of recentes) {
      if (relacionados.length >= 3) break;
      if (r.slug !== post.slug && !relacionados.some((x) => x.slug === r.slug))
        relacionados.push(r);
    }
  }

  return (
    <div className="bg-white">
      <BlogPostingSchema post={post} />

      <article>
        {/* Cabeçalho editorial (div: o CSS global estiliza <header>) */}
        <div className="mx-auto max-w-3xl px-4 pt-6 sm:px-6 sm:pt-10 [&_p]:mb-0">
          <nav aria-label="Breadcrumb">
            <ol className="flex flex-wrap items-center gap-1 text-sm text-gray-700">
              <li>
                <Link href="/" className="hover:text-primary">
                  Início
                </Link>
              </li>
              <li aria-hidden="true">
                <ChevronRight className="h-4 w-4 text-gray-500" />
              </li>
              <li>
                <Link href="/blog" className="hover:text-primary">
                  Blog
                </Link>
              </li>
            </ol>
          </nav>

          <p className="mt-5 text-sm font-semibold uppercase tracking-wide text-primary">
            {post.category}
          </p>
          <h1 className="mt-2 text-3xl font-bold leading-tight text-gray-900 sm:text-4xl lg:text-[2.75rem]">
            {post.title}
          </h1>
          {post.excerpt && (
            <p className="mt-4 text-lg leading-relaxed text-gray-700">
              {post.excerpt}
            </p>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-gray-200 pb-6 text-sm text-gray-700">
            <span className="inline-flex items-center gap-2">
              <span className="relative h-8 w-8 overflow-hidden rounded-full">
                <Image
                  src={FOTO_KARINE.path}
                  alt=""
                  fill
                  sizes="32px"
                  className="object-cover object-top"
                />
              </span>
              <span>
                Por <strong className="text-gray-900">{post.author}</strong>
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4" aria-hidden="true" />
              <time dateTime={post.date}>{dataPorExtenso(post.date)}</time>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4" aria-hidden="true" />
              {post.readTime} de leitura
            </span>
          </div>
        </div>

        {/* Capa */}
        <div className="relative mx-auto mt-6 aspect-[16/9] w-full max-w-4xl overflow-hidden sm:mt-8 sm:rounded-xl">
          <Image
            src={post.image}
            alt={post.title}
            fill
            priority
            sizes="(min-width: 896px) 896px, 100vw"
            className="object-cover"
          />
        </div>

        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-4 py-8 sm:px-6 sm:py-12 lg:grid-cols-[minmax(0,1fr)_280px] lg:px-8">
          <div className="mx-auto w-full max-w-[68ch] lg:mx-0 lg:justify-self-end">
            {/* Sumário no celular (recolhível) */}
            {comSumario && (
              <details className="mb-8 rounded-xl border border-gray-200 bg-neutral-cream lg:hidden">
                <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-2 px-4 font-semibold text-gray-900 [&::-webkit-details-marker]:hidden">
                  <ListOrdered
                    className="h-5 w-5 text-primary"
                    aria-hidden="true"
                  />
                  Neste artigo ({sumario.length} tópicos)
                </summary>
                <div className="px-4 pb-4">
                  <Sumario itens={sumario} />
                </div>
              </details>
            )}

            <div className="prose prose-lg max-w-none prose-headings:scroll-mt-24 prose-headings:text-gray-900 prose-h2:mt-12 prose-h2:text-2xl prose-h3:mt-8 prose-h3:text-xl prose-h4:text-lg prose-p:text-[1.0625rem] prose-p:leading-relaxed prose-p:text-gray-800 sm:prose-p:text-lg prose-li:text-[1.0625rem] sm:prose-li:text-lg prose-a:text-primary prose-strong:text-gray-900 prose-li:text-gray-800 prose-img:rounded-xl">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={markdownComponents}
              >
                {conteudo}
              </ReactMarkdown>
            </div>

            {post.tags.length > 0 && (
              <ul
                className="mt-10 flex flex-wrap gap-2"
                aria-label="Assuntos do artigo"
              >
                {post.tags.map((tag) => (
                  <li
                    key={tag}
                    className="rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-700"
                  >
                    #{tag}
                  </li>
                ))}
              </ul>
            )}

            {/* Autora */}
            <section
              aria-label="Sobre a autora"
              className="mt-10 flex gap-4 rounded-xl border border-gray-200 p-5 [&_p]:mb-0"
            >
              <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full">
                <Image
                  src={FOTO_KARINE.path}
                  alt="Dra. Karine Paulino"
                  fill
                  sizes="64px"
                  className="object-cover object-top"
                />
              </span>
              <div>
                <p className="font-bold text-gray-900">
                  Dra. Karine Paulino · {OAB}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-gray-700">
                  Advogada em Caxias do Sul/RS, com atuação principal em Direito
                  do Trabalho. {FORMACAO_POS_TEXTO}.
                </p>
                <Link
                  href="/quem-somos"
                  className="mt-2 inline-block text-sm font-semibold text-primary hover:underline"
                >
                  Conhecer a trajetória
                </Link>
              </div>
            </section>

            <BlogPostCTA category={post.category} />
          </div>

          {/* Lateral (desktop): sumário + contato */}
          <aside className="hidden lg:block" aria-label="Navegação do artigo">
            <div className="sticky top-24 space-y-6">
              {comSumario && (
                <nav
                  aria-label="Sumário"
                  className="rounded-xl border border-gray-200 p-5"
                >
                  <p className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-gray-900">
                    <ListOrdered
                      className="h-4 w-4 text-primary"
                      aria-hidden="true"
                    />
                    Neste artigo
                  </p>
                  <Sumario itens={sumario} />
                </nav>
              )}
              <BlogContatoCard location="blog_post_sidebar" />
            </div>
          </aside>
        </div>
      </article>

      {/* Recomendados */}
      {relacionados.length > 0 && (
        <section
          aria-labelledby="recomendados-titulo"
          className="bg-gray-50 py-12 sm:py-16 [&_p]:mb-0"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <h2
              id="recomendados-titulo"
              className="text-2xl font-bold text-gray-900"
            >
              Continue lendo
            </h2>
            <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
              {relacionados.map((r) => (
                <article
                  key={r.slug}
                  className="flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white"
                >
                  <Link
                    href={`/blog/${r.slug}`}
                    className="relative block aspect-[16/9]"
                    tabIndex={-1}
                    aria-hidden="true"
                  >
                    <Image
                      src={r.image}
                      alt=""
                      fill
                      sizes="(min-width: 768px) 33vw, 100vw"
                      className="object-cover"
                    />
                  </Link>
                  <div className="flex flex-1 flex-col p-5">
                    <p className="text-xs text-gray-600">
                      {r.category} · {formatInstantDateBR(r.date, r.date)}
                    </p>
                    <h3 className="mt-2 line-clamp-2 text-base font-bold text-gray-900">
                      <Link
                        href={`/blog/${r.slug}`}
                        className="hover:text-primary"
                      >
                        {r.title}
                      </Link>
                    </h3>
                    <p className="mt-2 line-clamp-3 text-sm text-gray-700">
                      {r.excerpt}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
