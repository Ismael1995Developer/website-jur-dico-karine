import { getAllPosts, getPostBySlug, type Post } from "@/lib/mdx";
import {
  getPublishedBlogPostBySlug,
  listBlogPosts,
  type BlogPostRecord,
} from "@/lib/db/blog-posts";

function mapDbPostToPublicPost(post: BlogPostRecord): Post {
  return {
    slug: post.slug,
    title: post.title,
    excerpt: post.excerpt,
    content: post.content,
    date: (post.publishedAt || post.createdAt).toISOString(),
    author: "Dra. Karine Paulino",
    category: post.category,
    tags: post.tags,
    featured: post.featured,
    image: post.imageUrl || "/images/logo-tranparente-e-circular.webp",
    readTime: post.readTime,
  };
}

export async function getPublicBlogPosts(): Promise<Post[]> {
  const mdxPosts = getAllPosts();

  try {
    const dbPosts = await listBlogPosts({ status: "published", limit: 300 });
    if (dbPosts.length === 0) {
      return mdxPosts;
    }

    const dbMapped = dbPosts.map(mapDbPostToPublicPost);
    const bySlug = new Map<string, Post>();

    for (const post of mdxPosts) {
      bySlug.set(post.slug, post);
    }

    // Post SQL sobrescreve fallback MDX quando houver slug igual.
    for (const post of dbMapped) {
      bySlug.set(post.slug, post);
    }

    return Array.from(bySlug.values()).sort((a, b) =>
      a.date < b.date ? 1 : -1,
    );
  } catch (error) {
    console.error("Falha ao carregar posts SQL, usando fallback MDX:", error);
    return mdxPosts;
  }
}

export async function getPublicBlogPostBySlug(
  slug: string,
): Promise<Post | null> {
  try {
    const dbPost = await getPublishedBlogPostBySlug(slug);
    if (dbPost) {
      return mapDbPostToPublicPost(dbPost);
    }
  } catch (error) {
    console.error("Falha ao carregar post SQL por slug:", error);
  }

  return getPostBySlug(slug);
}
