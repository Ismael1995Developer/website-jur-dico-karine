import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  deleteBlogPost,
  getBlogPostById,
  updateBlogPost,
} from "@/lib/db/blog-posts";
import { requireApprovedApiSession } from "@/lib/auth/session-helpers";

const updateSchema = z.object({
  slug: z.string().min(3).max(191),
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

interface RouteParams {
  params: Promise<{
    id: string;
  }>;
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

function toResponse(
  post: NonNullable<Awaited<ReturnType<typeof getBlogPostById>>>,
) {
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

export async function GET(_request: NextRequest, context: RouteParams) {
  const auth = await requireApprovedApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const postId = Number(id);

  if (!Number.isFinite(postId) || postId <= 0) {
    return NextResponse.json(
      { success: false, error: "INVALID_POST_ID" },
      { status: 400 },
    );
  }

  const post = await getBlogPostById(postId);
  if (!post) {
    return NextResponse.json(
      { success: false, error: "POST_NOT_FOUND" },
      { status: 404 },
    );
  }

  return NextResponse.json({ success: true, data: toResponse(post) });
}

export async function PATCH(request: NextRequest, context: RouteParams) {
  const auth = await requireApprovedApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const postId = Number(id);

  if (!Number.isFinite(postId) || postId <= 0) {
    return NextResponse.json(
      { success: false, error: "INVALID_POST_ID" },
      { status: 400 },
    );
  }

  try {
    const payload = await request.json();
    const parsed = updateSchema.safeParse(payload);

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

    const updated = await updateBlogPost(postId, {
      ...parsed.data,
      slug: slugify(parsed.data.slug || parsed.data.title),
      imageUrl:
        parsed.data.imageUrl || "/images/logo-tranparente-e-circular.webp",
    });

    if (!updated) {
      return NextResponse.json(
        { success: false, error: "POST_NOT_FOUND" },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true, data: toResponse(updated) });
  } catch (error) {
    console.error("Erro ao atualizar post:", error);
    return NextResponse.json(
      {
        success: false,
        error: "BLOG_POST_UPDATE_ERROR",
      },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteParams) {
  const auth = await requireApprovedApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const postId = Number(id);

  if (!Number.isFinite(postId) || postId <= 0) {
    return NextResponse.json(
      { success: false, error: "INVALID_POST_ID" },
      { status: 400 },
    );
  }

  const deleted = await deleteBlogPost(postId);
  if (!deleted) {
    return NextResponse.json(
      { success: false, error: "POST_NOT_FOUND" },
      { status: 404 },
    );
  }

  return NextResponse.json({ success: true });
}
