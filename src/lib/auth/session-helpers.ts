import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth/auth-options";

export async function getInternalSession() {
  return getServerSession(authOptions);
}

export async function requireApprovedSession() {
  const session = await getInternalSession();

  if (!session?.user) {
    redirect("/login");
  }

  if (session.user.status !== "approved") {
    redirect("/login?error=approval_pending");
  }

  return session;
}

export async function requireAdminSession() {
  const session = await requireApprovedSession();

  if (session.user.role !== "admin") {
    redirect("/painel?error=forbidden");
  }

  return session;
}

export async function requireApprovedApiSession() {
  const session = await getInternalSession();

  if (!session?.user) {
    return {
      session: null,
      errorResponse: NextResponse.json(
        {
          success: false,
          error: "UNAUTHENTICATED",
          message: "Autenticação obrigatória.",
        },
        { status: 401 },
      ),
    };
  }

  if (session.user.status !== "approved") {
    return {
      session: null,
      errorResponse: NextResponse.json(
        {
          success: false,
          error: "ACCOUNT_NOT_APPROVED",
          message: "Usuário ainda não aprovado.",
        },
        { status: 403 },
      ),
    };
  }

  return { session, errorResponse: null };
}

export async function requireAdminApiSession() {
  const base = await requireApprovedApiSession();
  if (base.errorResponse) {
    return base;
  }

  if (base.session?.user.role !== "admin") {
    return {
      session: null,
      errorResponse: NextResponse.json(
        {
          success: false,
          error: "FORBIDDEN",
          message: "Apenas administradores podem executar esta ação.",
        },
        { status: 403 },
      ),
    };
  }

  return base;
}
