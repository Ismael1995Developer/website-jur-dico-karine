import { Metadata } from "next";
import { getPublishedPosts } from "@/lib/blog";
import { generateSEOMetadata } from "@/components/SEO";
import { blogCategories } from "@/data/blogCategories";
import BlogClient from "./BlogClient";

// Conteúdo vem do banco (criado pelo painel) — renderização dinâmica.
export const dynamic = "force-dynamic";

export const metadata: Metadata = generateSEOMetadata({
  title: "Blog - Artigos e Notícias | Dra. Karine Paulino",
  description:
    "Acompanhe artigos jurídicos, notícias e atualizações sobre Direito do Trabalho, Família e Criminal. Conteúdo informativo e atualizado pela Dra. Karine Paulino.",
  keywords: [
    "blog jurídico",
    "artigos direito",
    "notícias jurídicas",
    "direito trabalhista",
    "direito família",
    "direito criminal",
    "advogada",
    "Karine Paulino",
    "artigos advocacia",
  ],
  canonical: "/blog",
});

export default async function BlogPage() {
  const allPosts = await getPublishedPosts();

  return <BlogClient posts={allPosts} categories={blogCategories} />;
}
