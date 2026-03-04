"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import BlogSidebar from "@/components/BlogSidebar";
import { type BlogCategory } from "@/data/blogCategories";
import type { Post } from "@/lib/mdx";

interface BlogClientProps {
  posts: Post[];
  categories: BlogCategory[];
}

export default function BlogClient({ posts, categories }: BlogClientProps) {
  const [selectedCategory, setSelectedCategory] = useState("todos");

  // Mapear categorias antigas para novas
  const mapOldToNewCategory = (oldCategory: string) => {
    switch (oldCategory) {
      case "Direito do Trabalho":
        return "direitos-trabalhador";
      case "Direito de Família":
        return "direitos-mulheres";
      case "Crimes E Defesa":
        return "crimes-defesa";
      case "Direitos Do Cidadão":
        return "direitos-cidadao";
      case "Direitos Das Mulheres":
        return "direitos-mulheres";
      case "Atendimento Jurídico E Consultas":
        return "atendimento-juridico";
      default:
        return "atendimento-juridico";
    }
  };

  // Filtrar posts baseado na categoria selecionada
  const filteredPosts = posts.filter((post) => {
    if (selectedCategory === "todos") return true;

    const newCategory = mapOldToNewCategory(post.category);
    return newCategory === selectedCategory;
  });

  const featuredPosts = filteredPosts.filter((post) => post.featured);
  const regularPosts = filteredPosts.filter((post) => !post.featured);

  const handleCategoryChange = (categoryId: string) => {
    setSelectedCategory(categoryId);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Hero Section */}
      <section className="bg-gradient-to-r from-primary-dark via-primary to-primary-light text-white py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h1 className="text-4xl md:text-5xl font-bold mb-6">
              Entenda Seus Direitos
            </h1>
            <p className="text-xl text-neutral-light max-w-3xl mx-auto">
              Artigos especializados, notícias jurídicas e dicas para você se
              manter informado sobre seus direitos e deveres.
            </p>
          </div>
        </div>
      </section>

      {/* Categories Filter */}
      <section className="py-8 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap gap-3 justify-center">
            {categories.map((category) => (
              <button
                key={category.id}
                onClick={() => handleCategoryChange(category.id)}
                className={`px-6 py-3 rounded-full text-sm font-medium transition-all duration-200 shadow-md hover:shadow-lg ${
                  selectedCategory === category.id
                    ? category.color + " text-white"
                    : "bg-gray-800 text-white hover:bg-gray-700"
                }`}
                aria-label={`Filtrar por categoria: ${category.name}`}
              >
                {category.name}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 items-start">
            {/* Main Content */}
            <div className="lg:col-span-3 space-y-16">
              {/* Featured Posts */}
              {featuredPosts.length > 0 && (
                <section className="bg-neutral-cream rounded-2xl p-6 sm:p-8">
                  <div className="text-center mb-12">
                    <h2 className="text-3xl sm:text-4xl font-bold text-primary-dark mb-4">
                      Artigos em Destaque
                    </h2>
                    <p className="text-lg text-gray-600">
                      Conteúdo especializado e atualizado para você
                    </p>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    {featuredPosts.map((post) => (
                      <article
                        key={post.slug}
                        className="bg-white rounded-xl shadow-lg overflow-hidden hover:shadow-xl transition-shadow duration-300"
                      >
                        <div className="relative h-64">
                          <Image
                            src={post.image}
                            alt={post.title}
                            fill
                            className="object-cover"
                          />
                          <div className="absolute top-4 left-4">
                            <span className="bg-primary text-white px-3 py-1 rounded-full text-sm font-semibold">
                              {post.category}
                            </span>
                          </div>
                          <div className="absolute bottom-4 left-4">
                            <span className="bg-black/50 text-white px-3 py-1 rounded-full text-sm">
                              {post.readTime}
                            </span>
                          </div>
                        </div>
                        <div className="p-6">
                          <div className="flex items-center text-sm text-gray-500 mb-3">
                            <span>{post.date}</span>
                            <span className="mx-2">•</span>
                            <span>{post.author}</span>
                          </div>
                          <h3 className="text-xl font-bold text-primary-dark mb-3 line-clamp-2">
                            {post.title}
                          </h3>
                          <p className="text-gray-600 mb-4 line-clamp-3">
                            {post.excerpt}
                          </p>
                          <Link
                            href={`/blog/${post.slug}`}
                            className="inline-flex items-center text-primary font-semibold hover:text-primary-dark transition-colors duration-200"
                          >
                            Ler mais
                            <svg
                              className="ml-2 w-4 h-4"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M9 5l7 7-7 7"
                              />
                            </svg>
                          </Link>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              )}

              {/* Regular Posts */}
              <div className="text-center mb-12">
                <h2 className="text-3xl sm:text-4xl font-bold text-primary-dark mb-4">
                  {selectedCategory === "todos"
                    ? "Todos os Artigos"
                    : `${categories.find((c) => c.id === selectedCategory)?.name}`}
                </h2>
                <p className="text-lg text-gray-600">
                  Conteúdo jurídico especializado e atualizado
                </p>
              </div>

              {regularPosts.length === 0 ? (
                <div className="text-center py-12">
                  <p className="text-gray-500 text-lg">
                    Nenhum artigo encontrado nesta categoria.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {regularPosts.map((post) => (
                    <article
                      key={post.slug}
                      className="bg-white rounded-xl shadow-lg overflow-hidden hover:shadow-xl transition-shadow duration-300"
                    >
                      <div className="relative h-48">
                        <Image
                          src={post.image}
                          alt={post.title}
                          fill
                          className="object-cover"
                        />
                        <div className="absolute top-4 left-4">
                          <span className="bg-primary text-white px-3 py-1 rounded-full text-sm font-semibold">
                            {post.category}
                          </span>
                        </div>
                      </div>
                      <div className="p-6">
                        <div className="flex items-center text-sm text-gray-500 mb-3">
                          <span>{post.date}</span>
                          <span className="mx-2">•</span>
                          <span>{post.author}</span>
                        </div>
                        <h3 className="text-lg font-bold text-primary-dark mb-3 line-clamp-2">
                          {post.title}
                        </h3>
                        <p className="text-gray-600 mb-4 line-clamp-2">
                          {post.excerpt}
                        </p>
                        <Link
                          href={`/blog/${post.slug}`}
                          className="inline-flex items-center text-primary font-semibold hover:text-primary-dark transition-colors duration-200"
                        >
                          Ler mais
                          <svg
                            className="ml-2 w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M9 5l7 7-7 7"
                            />
                          </svg>
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>

            <aside className="lg:col-span-1">
              <div className="lg:sticky lg:top-24">
                <BlogSidebar />
              </div>
            </aside>
          </div>
        </div>
      </section>
    </div>
  );
}
