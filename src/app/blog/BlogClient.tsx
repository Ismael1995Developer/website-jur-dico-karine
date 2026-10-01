"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, CalendarDays, Clock, User } from "lucide-react";
import BlogSidebar from "@/components/BlogSidebar";
import { blogCategories, type BlogCategory } from "@/data/blogCategories";
import type { PublicPost } from "@/lib/blog";
import { formatInstantDateBR } from "@/lib/datas";

interface BlogClientProps {
  posts: PublicPost[];
  categories: BlogCategory[];
}

function formatDate(iso: string): string {
  return formatInstantDateBR(iso, iso);
}

// Mapeia as categorias antigas (texto livre vindo do banco) para os ids dos filtros.
function mapOldToNewCategory(oldCategory: string): string {
  switch (oldCategory) {
    case "Direito do Trabalho":
    case "Direitos Do Trabalhador":
      return "direitos-trabalhador";
    case "Direito de Família":
    case "Direitos Das Mulheres":
      return "direitos-mulheres";
    case "Crimes E Defesa":
      return "crimes-defesa";
    case "Direitos Do Cidadão":
      return "direitos-cidadao";
    case "Atendimento Jurídico E Consultas":
    default:
      return "atendimento-juridico";
  }
}

/** Card padrão usado na grade de artigos. */
function PostCard({ post }: { post: PublicPost }) {
  return (
    <article className="group flex flex-col bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300 overflow-hidden">
      <Link
        href={`/blog/${post.slug}`}
        className="relative block h-48 overflow-hidden"
      >
        <Image
          src={post.image}
          alt={post.title}
          fill
          className="object-cover group-hover:scale-105 transition-transform duration-500"
        />
        <span className="absolute top-3 left-3 bg-primary/95 text-white px-3 py-1 rounded-full text-xs font-semibold backdrop-blur-sm">
          {post.category}
        </span>
      </Link>
      <div className="flex flex-col flex-1 p-5">
        <div className="flex items-center gap-3 text-xs text-gray-400 mb-2">
          <span className="inline-flex items-center gap-1">
            <CalendarDays className="w-3.5 h-3.5" />
            {formatDate(post.date)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            {post.readTime}
          </span>
        </div>
        <h3 className="text-base font-bold text-primary-dark mb-2 line-clamp-2 group-hover:text-primary transition-colors">
          {post.title}
        </h3>
        <p className="text-sm text-gray-600 mb-4 line-clamp-2 flex-1">
          {post.excerpt}
        </p>
        <Link
          href={`/blog/${post.slug}`}
          className="inline-flex items-center gap-1.5 text-primary font-semibold text-sm hover:gap-2.5 transition-all"
        >
          Ler artigo
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </article>
  );
}

/** Card de destaque (lead) — imagem + conteúdo lado a lado. */
function HeroCard({ post }: { post: PublicPost }) {
  return (
    <article className="group grid md:grid-cols-2 bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-lg transition-all duration-300 overflow-hidden">
      <Link
        href={`/blog/${post.slug}`}
        className="relative block h-56 md:h-full min-h-[14rem] overflow-hidden"
      >
        <Image
          src={post.image}
          alt={post.title}
          fill
          className="object-cover group-hover:scale-105 transition-transform duration-500"
        />
        <span className="absolute top-4 left-4 bg-secondary text-primary-dark px-3 py-1 rounded-full text-xs font-bold">
          Destaque
        </span>
      </Link>
      <div className="flex flex-col justify-center p-6 md:p-8">
        <span className="text-xs font-semibold text-primary uppercase tracking-wide mb-3">
          {post.category}
        </span>
        <h3 className="text-xl md:text-2xl font-bold text-primary-dark mb-3 line-clamp-3 group-hover:text-primary transition-colors">
          {post.title}
        </h3>
        <p className="text-gray-600 mb-5 line-clamp-3">{post.excerpt}</p>
        <div className="flex items-center gap-4 text-xs text-gray-400 mb-5">
          <span className="inline-flex items-center gap-1">
            <User className="w-3.5 h-3.5" />
            {post.author}
          </span>
          <span className="inline-flex items-center gap-1">
            <CalendarDays className="w-3.5 h-3.5" />
            {formatDate(post.date)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            {post.readTime}
          </span>
        </div>
        <Link
          href={`/blog/${post.slug}`}
          className="inline-flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-lg font-semibold text-sm hover:bg-primary-dark transition-colors w-fit"
        >
          Ler artigo completo
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </article>
  );
}

export default function BlogClient({ posts }: BlogClientProps) {
  const [selectedCategory, setSelectedCategory] = useState("todos");

  const filteredPosts = posts.filter((post) => {
    if (selectedCategory === "todos") return true;
    return mapOldToNewCategory(post.category) === selectedCategory;
  });

  // Magazine: 1 lead em destaque (primeiro featured, ou o primeiro da lista) + grade com o resto.
  const heroPost =
    filteredPosts.find((p) => p.featured) ?? filteredPosts[0] ?? null;
  const restPosts = filteredPosts.filter((p) => p.slug !== heroPost?.slug);

  const activeCategoryName =
    selectedCategory === "todos"
      ? "Todos os artigos"
      : (blogCategories.find((c) => c.id === selectedCategory)?.name ??
        "Artigos");

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Hero */}
      <section className="bg-gradient-to-r from-primary-dark via-primary to-primary-light text-white py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h1 className="text-4xl md:text-5xl font-bold mb-4">
            Entenda Seus Direitos
          </h1>
          <p className="text-lg md:text-xl text-neutral-light max-w-3xl mx-auto">
            Artigos especializados, notícias jurídicas e dicas para você se
            manter informado sobre seus direitos e deveres.
          </p>
        </div>
      </section>

      {/* Conteúdo principal */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Filtro de categorias */}
        <div className="flex flex-wrap gap-2.5 justify-center mb-10">
          {blogCategories.map((category) => {
            const active = selectedCategory === category.id;
            return (
              <button
                key={category.id}
                onClick={() => setSelectedCategory(category.id)}
                aria-pressed={active}
                aria-label={`Filtrar por categoria: ${category.name}`}
                className={`px-5 py-2.5 rounded-full text-sm font-medium border transition-all duration-200 ${
                  active
                    ? "bg-primary text-white border-primary shadow-md"
                    : "bg-white text-gray-600 border-gray-200 hover:border-primary hover:text-primary"
                }`}
              >
                {category.name}
              </button>
            );
          })}
        </div>

        {/* Grade: conteúdo + sidebar única */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-8 lg:gap-10 items-start">
          {/* Coluna de artigos */}
          <main className="min-w-0 space-y-10">
            {filteredPosts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-16 text-center">
                <p className="text-gray-500 text-lg">
                  Nenhum artigo encontrado nesta categoria.
                </p>
                <button
                  onClick={() => setSelectedCategory("todos")}
                  className="mt-4 text-primary font-semibold hover:text-primary-dark"
                >
                  Ver todos os artigos
                </button>
              </div>
            ) : (
              <>
                {/* Destaque */}
                {heroPost && <HeroCard post={heroPost} />}

                {/* Demais artigos */}
                {restPosts.length > 0 && (
                  <section>
                    <div className="flex items-center justify-between mb-6">
                      <h2 className="text-2xl font-bold text-primary-dark">
                        {activeCategoryName}
                      </h2>
                      <span className="text-sm text-gray-400">
                        {filteredPosts.length}{" "}
                        {filteredPosts.length === 1 ? "artigo" : "artigos"}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      {restPosts.map((post) => (
                        <PostCard key={post.slug} post={post} />
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
          </main>

          {/* Sidebar — renderizada UMA vez */}
          <aside className="lg:sticky lg:top-24">
            <BlogSidebar />
          </aside>
        </div>
      </div>
    </div>
  );
}
