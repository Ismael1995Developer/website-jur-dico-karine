import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { updateUserApprovalStatus } from "@/lib/auth/internal-users";
import { requireAdminApiSession } from "@/lib/auth/session-helpers";

const bodySchema = z.object({
  status: z.enum(["approved", "rejected"]),
  reason: z.string().max(500).optional(),
});

interface RouteParams {
  params: Promise<{
    id: string;
  }>;
}

export async function PATCH(request: NextRequest, context: RouteParams) {
  const auth = await requireAdminApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id } = await context.params;
    const userId = Number(id);

    if (!Number.isFinite(userId) || userId <= 0) {
      return NextResponse.json(
        { success: false, error: "INVALID_USER_ID" },
        { status: 400 },
      );
    }

    const payload = await request.json();
    const parsed = bodySchema.safeParse(payload);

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

    const updated = await updateUserApprovalStatus({
      userId,
      actedByUserId: Number(auth.session!.user.id),
      newStatus: parsed.data.status,
      reason: parsed.data.reason,
    });

    if (!updated) {
      return NextResponse.json(
        { success: false, error: "USER_NOT_FOUND" },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      message: "Status de aprovação atualizado com sucesso.",
      data: {
        id: updated.id,
        status: updated.status,
        role: updated.role,
      },
    });
  } catch (error) {
    console.error("Erro ao atualizar aprovação:", error);
    return NextResponse.json(
      {
        success: false,
        error: "ADMIN_APPROVAL_UPDATE_ERROR",
      },
      { status: 500 },
    );
  }
}
