"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Clock, Search, X } from "lucide-react";
import BlogContatoCard from "@/components/blog/BlogContatoCard";
import {
  blogCategories,
  categoriaDoPost,
  type BlogCategory,
} from "@/data/blogCategories";
import type { PublicPost } from "@/lib/blog";
import { formatInstantDateBR } from "@/lib/datas";

interface BlogClientProps {
  posts: PublicPost[];
  categories: BlogCategory[];
}

function formatDate(iso: string): string {
  return formatInstantDateBR(iso, iso);
}

/** Minúsculas e sem acento, para a busca. */
function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** "Direitos Do Trabalhador" → "Direitos do trabalhador". */
function rotuloCategoria(nome: string): string {
  const [primeira, ...resto] = nome.split(" ");
  return [primeira, ...resto.map((p) => p.toLowerCase())].join(" ");
}

function Metadados({ post }: { post: PublicPost }) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-600">
      <span>{post.category}</span>
      <span aria-hidden="true">·</span>
      <time dateTime={post.date}>{formatDate(post.date)}</time>
      <span aria-hidden="true">·</span>
      <span className="inline-flex items-center gap-1">
        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
        {post.readTime} de leitura
      </span>
    </p>
  );
}

/** Card da grade: o card inteiro leva ao artigo. */
function PostCard({ post }: { post: PublicPost }) {
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white transition-shadow hover:shadow-md">
      <div className="relative aspect-[16/9]">
        <Image
          src={post.image}
          alt=""
          fill
          sizes="(min-width: 1024px) 380px, (min-width: 640px) 50vw, 100vw"
          className="object-cover"
        />
      </div>
      <div className="flex flex-1 flex-col p-5">
        <Metadados post={post} />
        <h3 className="mt-2 line-clamp-2 text-lg font-bold leading-snug text-gray-900 group-hover:text-primary">
          <Link
            href={`/blog/${post.slug}`}
            className="after:absolute after:inset-0"
          >
            {post.title}
          </Link>
        </h3>
        <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-gray-700">
          {post.excerpt}
        </p>
      </div>
    </article>
  );
}

/** Artigo em destaque (o primeiro da lista filtrada). */
function DestaqueCard({ post }: { post: PublicPost }) {
  return (
    <article className="group relative grid overflow-hidden rounded-xl border border-gray-200 bg-white transition-shadow hover:shadow-md md:grid-cols-2">
      <div className="relative h-52 sm:h-64 md:h-auto md:min-h-[18rem]">
        <Image
          src={post.image}
          alt=""
          fill
          priority
          sizes="(min-width: 1024px) 420px, (min-width: 768px) 50vw, 100vw"
          className="object-cover"
        />
      </div>
      <div className="flex flex-col justify-center p-6 md:p-8">
        <Metadados post={post} />
        <h2 className="mt-3 line-clamp-3 text-xl font-bold leading-snug text-gray-900 group-hover:text-primary md:text-2xl">
          <Link
            href={`/blog/${post.slug}`}
            className="after:absolute after:inset-0"
          >
            {post.title}
          </Link>
        </h2>
        <p className="mt-3 line-clamp-3 leading-relaxed text-gray-700">
          {post.excerpt}
        </p>
        <span className="mt-4 text-sm font-semibold text-primary">
          Ler artigo
        </span>
      </div>
    </article>
  );
}

export default function BlogClient({ posts }: BlogClientProps) {
  const [categoria, setCategoria] = useState("todos");
  const [busca, setBusca] = useState("");

  const filtrados = useMemo(() => {
    const termo = normalizar(busca.trim());
    return posts.filter((post) => {
      if (categoria !== "todos" && categoriaDoPost(post.category) !== categoria)
        return false;
      if (!termo) return true;
      return normalizar(
        [post.title, post.excerpt, post.category, ...post.tags].join(" "),
      ).includes(termo);
    });
  }, [posts, categoria, busca]);

  const destaque =
    busca.trim() === ""
      ? (filtrados.find((p) => p.featured) ?? filtrados[0] ?? null)
      : null;
  const demais = filtrados.filter((p) => p.slug !== destaque?.slug);

  const limpar = () => {
    setCategoria("todos");
    setBusca("");
  };

  return (
    <div className="min-h-screen bg-gray-50 [&_p]:mb-0">
      {/* Cabeçalho */}
      <section className="border-b border-gray-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <p className="text-sm font-semibold uppercase tracking-wide text-primary">
            Blog
          </p>
          <h1 className="mt-2 text-3xl font-bold text-gray-900 sm:text-4xl">
            Conteúdo informativo sobre os seus direitos
          </h1>
          <p className="mt-3 max-w-2xl text-lg leading-relaxed text-gray-700">
            Artigos da Dra. Karine Paulino sobre Direito do Trabalho, Família,
            Previdenciário, Penal e outros temas, em linguagem clara.
          </p>
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-8 sm:px-6 sm:py-12 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-10 lg:px-8">
        {/* Busca e categorias: acima da lista no celular, na lateral no desktop */}
        <div className="space-y-6 lg:col-start-2 lg:row-start-1">
          <div>
            <label
              htmlFor="busca-blog"
              className="mb-2 block text-sm font-bold text-gray-900"
            >
              Buscar artigos
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-500"
                aria-hidden="true"
              />
              <input
                id="busca-blog"
                type="search"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Ex.: rescisão, pensão, INSS"
                className="min-h-[48px] w-full rounded-lg border border-gray-300 bg-white py-2.5 pl-10 pr-3 text-base text-gray-900 placeholder:text-gray-500 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
          </div>

          <nav aria-label="Categorias">
            <p className="mb-2 text-sm font-bold text-gray-900">Categorias</p>
            <ul className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
              {blogCategories.map((c) => {
                const ativo = categoria === c.id;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => setCategoria(c.id)}
                      aria-pressed={ativo}
                      className={`min-h-[40px] rounded-full border px-4 py-2 text-left text-sm transition-colors lg:w-full lg:rounded-lg lg:border-transparent ${
                        ativo
                          ? "border-gray-900 bg-gray-900 font-semibold text-neutral-white"
                          : "border-gray-300 bg-white text-gray-800 hover:border-primary hover:text-primary lg:bg-transparent lg:hover:bg-neutral-cream"
                      }`}
                    >
                      {c.id === "todos"
                        ? "Todos os artigos"
                        : rotuloCategoria(c.name)}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>

        {/* Lista */}
        <main
          className="min-w-0 space-y-8 lg:col-start-1 lg:row-span-2 lg:row-start-1"
          aria-live="polite"
        >
          {filtrados.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-300 bg-white p-10 text-center">
              <p className="text-lg text-gray-800">
                Nenhum artigo encontrado
                {busca.trim() ? ` para “${busca.trim()}”` : " nesta categoria"}.
              </p>
              <button
                type="button"
                onClick={limpar}
                className="mt-4 inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                Limpar filtros
              </button>
            </div>
          ) : (
            <>
              {destaque && <DestaqueCard post={destaque} />}
              {demais.length > 0 && (
                <section aria-label="Artigos">
                  <p className="mb-4 text-sm text-gray-700">
                    {filtrados.length}{" "}
                    {filtrados.length === 1
                      ? "artigo encontrado"
                      : "artigos encontrados"}
                  </p>
                  <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                    {demais.map((post) => (
                      <PostCard key={post.slug} post={post} />
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </main>

        {/* Contato discreto */}
        <aside className="lg:sticky lg:top-24 lg:col-start-2 lg:row-start-2 lg:self-start">
          <BlogContatoCard />
        </aside>
      </div>
    </div>
  );
}
