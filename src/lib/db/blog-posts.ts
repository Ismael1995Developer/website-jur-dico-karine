import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import {
  executeStatement,
  isMySqlConfigured,
  queryRows,
  withTransaction,
} from "@/lib/db/mysql";

interface BlogPostRow extends RowDataPacket {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  category: string;
  tags: string | null;
  image_url: string;
  read_time: string;
  featured: 0 | 1;
  status: "draft" | "published";
  author_user_id: number | null;
  published_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface BlogPostRecord {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  category: string;
  tags: string[];
  imageUrl: string;
  readTime: string;
  featured: boolean;
  status: "draft" | "published";
  authorUserId: number | null;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

function parseTags(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((item) => String(item)).filter(Boolean);
    }
  } catch {
    return [];
  }
  return [];
}

function mapBlogPost(row: BlogPostRow): BlogPostRecord {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    content: row.content,
    category: row.category,
    tags: parseTags(row.tags),
    imageUrl: row.image_url,
    readTime: row.read_time,
    featured: row.featured === 1,
    status: row.status,
    authorUserId: row.author_user_id,
    publishedAt: row.published_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listBlogPosts(options?: {
  status?: "draft" | "published";
  limit?: number;
}): Promise<BlogPostRecord[]> {
  if (!isMySqlConfigured()) return [];

  const whereClause = options?.status ? "WHERE status = ?" : "";
  const params: Array<string | number> = [];
  if (options?.status) {
    params.push(options.status);
  }

  const limit = Math.max(1, Math.min(options?.limit ?? 100, 500));
  params.push(limit);

  const rows = await queryRows<BlogPostRow>(
    `
      SELECT *
      FROM blog_posts
      ${whereClause}
      ORDER BY COALESCE(published_at, created_at) DESC
      LIMIT ?
    `,
    params,
  );

  return rows.map(mapBlogPost);
}

export async function getBlogPostById(
  id: number,
): Promise<BlogPostRecord | null> {
  if (!isMySqlConfigured()) return null;

  const rows = await queryRows<BlogPostRow>(
    `
      SELECT *
      FROM blog_posts
      WHERE id = ?
      LIMIT 1
    `,
    [id],
  );

  if (rows.length === 0) return null;
  return mapBlogPost(rows[0]);
}

export async function getPublishedBlogPostBySlug(
  slug: string,
): Promise<BlogPostRecord | null> {
  if (!isMySqlConfigured()) return null;

  const rows = await queryRows<BlogPostRow>(
    `
      SELECT *
      FROM blog_posts
      WHERE slug = ? AND status = 'published'
      LIMIT 1
    `,
    [slug],
  );

  if (rows.length === 0) return null;
  return mapBlogPost(rows[0]);
}

export async function createBlogPost(input: {
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  category: string;
  tags: string[];
  imageUrl: string;
  readTime: string;
  featured: boolean;
  status: "draft" | "published";
  authorUserId: number;
}): Promise<BlogPostRecord> {
  if (!isMySqlConfigured()) {
    throw new Error("DATABASE_NOT_CONFIGURED");
  }

  const postId = await withTransaction(async (connection) => {
    const [result] = await connection.execute<ResultSetHeader>(
      `
        INSERT INTO blog_posts (
          slug,
          title,
          excerpt,
          content,
          category,
          tags,
          image_url,
          read_time,
          featured,
          status,
          author_user_id,
          published_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        input.slug,
        input.title,
        input.excerpt,
        input.content,
        input.category,
        JSON.stringify(input.tags || []),
        input.imageUrl,
        input.readTime,
        input.featured ? 1 : 0,
        input.status,
        input.authorUserId,
        input.status === "published" ? new Date() : null,
      ],
    );

    return Number(result.insertId);
  });

  const created = await getBlogPostById(postId);
  if (!created) throw new Error("POST_CREATE_FAILED");
  return created;
}

export async function updateBlogPost(
  id: number,
  input: {
    slug: string;
    title: string;
    excerpt: string;
    content: string;
    category: string;
    tags: string[];
    imageUrl: string;
    readTime: string;
    featured: boolean;
    status: "draft" | "published";
  },
): Promise<BlogPostRecord | null> {
  if (!isMySqlConfigured()) return null;

  await executeStatement(
    `
      UPDATE blog_posts
      SET
        slug = ?,
        title = ?,
        excerpt = ?,
        content = ?,
        category = ?,
        tags = ?,
        image_url = ?,
        read_time = ?,
        featured = ?,
        status = ?,
        published_at = CASE
          WHEN ? = 'published' AND published_at IS NULL THEN NOW()
          WHEN ? = 'draft' THEN NULL
          ELSE published_at
        END,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `,
    [
      input.slug,
      input.title,
      input.excerpt,
      input.content,
      input.category,
      JSON.stringify(input.tags || []),
      input.imageUrl,
      input.readTime,
      input.featured ? 1 : 0,
      input.status,
      input.status,
      input.status,
      id,
    ],
  );

  return getBlogPostById(id);
}

export async function deleteBlogPost(id: number): Promise<boolean> {
  if (!isMySqlConfigured()) return false;

  const result = await executeStatement(
    `
      DELETE FROM blog_posts
      WHERE id = ?
    `,
    [id],
  );

  return result.affectedRows > 0;
}
