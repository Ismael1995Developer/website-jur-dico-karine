import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createBlogPost,
  listBlogPosts,
  type BlogPostRecord,
} from "@/lib/db/blog-posts";
import { requireApprovedApiSession } from "@/lib/auth/session-helpers";

const postSchema = z.object({
  slug: z.string().min(3).max(191).optional(),
  title: z.string().min(3).max(255),
  excerpt: z.string().min(10),
  content: z.string().min(20),
  category: z.string().min(2).max(160),
  tags: z.array(z.string().min(1).max(60)).max(20).default([]),
  imageUrl: z.string().url().or(z.literal("")).default(""),
  readTime: z.string().min(2).max(40).default("5 min"),
  featured: z.boolean().default(false),
  status: z.enum(["draft", "published"]).default("draft"),
});

function toResponse(post: BlogPostRecord) {
  return {
    id: post.id,
    slug: post.slug,
    title: post.title,
    excerpt: post.excerpt,
    content: post.content,
    category: post.category,
    tags: post.tags,
    imageUrl: post.imageUrl,
    readTime: post.readTime,
    featured: post.featured,
    status: post.status,
    publishedAt: post.publishedAt,
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
  };
}

function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 191);
}

export async function GET(request: NextRequest) {
  const auth = await requireApprovedApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const statusFilter = request.nextUrl.searchParams.get("status");
  const status =
    statusFilter === "draft" || statusFilter === "published"
      ? statusFilter
      : undefined;

  const posts = await listBlogPosts({ status, limit: 200 });
  return NextResponse.json({
    success: true,
    data: posts.map(toResponse),
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireApprovedApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const payload = await request.json();
    const parsed = postSchema.safeParse(payload);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "VALIDATION_ERROR",
          details: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    const input = parsed.data;
    const created = await createBlogPost({
      slug: input.slug ? slugify(input.slug) : slugify(input.title),
      title: input.title,
      excerpt: input.excerpt,
      content: input.content,
      category: input.category,
      tags: input.tags,
      imageUrl: input.imageUrl || "/images/logo-tranparente-e-circular.webp",
      readTime: input.readTime,
      featured: input.featured,
      status: input.status,
      authorUserId: Number(auth.session!.user.id),
    });

    return NextResponse.json(
      {
        success: true,
        data: toResponse(created),
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Erro ao criar post:", error);
    return NextResponse.json(
      {
        success: false,
        error: "BLOG_POST_CREATE_ERROR",
      },
      { status: 500 },
    );
  }
}
