import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { listUsers } from "@/lib/auth/internal-users";
import { requireAdminApiSession } from "@/lib/auth/session-helpers";

const querySchema = z.object({
  status: z.enum(["pending", "approved", "rejected"]).optional(),
  limit: z.coerce.number().int().positive().max(200).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

export async function GET(request: NextRequest) {
  const auth = await requireAdminApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const parsed = querySchema.safeParse({
      status: searchParams.get("status") || undefined,
      limit: searchParams.get("limit") || undefined,
      offset: searchParams.get("offset") || undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "INVALID_QUERY",
          details: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    const users = await listUsers(parsed.data);
    return NextResponse.json({
      success: true,
      data: users.map((user) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        lastLoginAt: user.lastLoginAt,
      })),
    });
  } catch (error) {
    console.error("Erro ao listar usuários admin:", error);
    return NextResponse.json(
      {
        success: false,
        error: "ADMIN_USERS_FETCH_ERROR",
      },
      { status: 500 },
    );
  }
}
