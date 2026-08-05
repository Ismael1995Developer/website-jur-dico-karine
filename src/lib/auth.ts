import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key-here";
const COOKIE_NAME = "blog_session";
const TOKEN_MAX_AGE = 60 * 60 * 24 * 7; // 7 dias

export interface JWTPayload {
  userId: number;
  email: string;
  role: string;
}

/* ---------- Senhas ---------- */

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/* ---------- Tokens ---------- */

export function signToken(payload: JWTPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: TOKEN_MAX_AGE });
}

export function verifyToken(token: string): JWTPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as JWTPayload;
  } catch {
    return null;
  }
}

/* ---------- Cookie de sessão (httpOnly) ---------- */

export async function setSessionCookie(payload: JWTPayload): Promise<void> {
  const token = signToken(payload);
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: TOKEN_MAX_AGE,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function getSession(): Promise<JWTPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  return verifyToken(token);
}

/* ---------- Usuário atual + guards (server) ---------- */

export async function getCurrentUser() {
  const session = await getSession();
  if (!session) return null;
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      bio: true,
      avatar: true,
      active: true,
    },
  });
  if (!user || !user.active) return null;
  return user;
}

/** Lança se não autenticado. Use em route handlers. */
export async function requireAuth() {
  const user = await getCurrentUser();
  if (!user) {
    throw new AuthError("Não autenticado", 401);
  }
  return user;
}

/** Lança se não for ADMIN. */
export async function requireAdmin() {
  const user = await requireAuth();
  if (user.role !== "ADMIN") {
    throw new AuthError("Acesso restrito a administradores", 403);
  }
  return user;
}

/** Restringe módulos operacionais/financeiros a ADMIN e LAWYER. */
export async function requireStaff() {
  const user = await requireAuth();
  if (!["ADMIN", "LAWYER"].includes(user.role)) {
    throw new AuthError("Acesso restrito à equipe jurídica", 403);
  }
  return user;
}

/**
 * Importação em massa (Configurações — Importação e exportação de dados):
 * restrita a ADMIN, como o resto da página de Configurações. Não existe
 * tabela de permissões granulares no sistema — isolado numa função nomeada
 * para poder afrouxar para `requireStaff` no futuro com uma linha só.
 */
export async function requireImportAccess() {
  return requireAdmin();
}

/** Exportação: ADMIN e LAWYER — mesmo grupo que já acessa Clientes/Processos/Acordos. */
export async function requireExportAccess() {
  return requireStaff();
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

/* ---------- Compat: autenticação via header Bearer (API legada) ---------- */

export function getTokenFromRequest(request: NextRequest): string | null {
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  return authHeader.substring(7);
}

export function authenticateRequest(request: NextRequest): JWTPayload | null {
  const token = getTokenFromRequest(request);
  if (!token) return null;
  return verifyToken(token);
}
