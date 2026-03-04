import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import {
  createLocalUser,
  findUserByEmail,
  type InternalUserRole,
  type InternalUserStatus,
} from "@/lib/auth/internal-users";
import { isMySqlConfigured } from "@/lib/db/mysql";
import { buildAuthRateLimitKey, isRateLimited } from "@/lib/auth/rate-limit";

const registerSchema = z.object({
  name: z.string().min(2).max(160),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  website: z.string().max(200).optional(),
});

function shouldAutoApproveAdmin(email: string): {
  role: InternalUserRole;
  status: InternalUserStatus;
} {
  const defaultGlobalAdmins = ["ismael1995internacional@gmail.com"];
  const allowlistRaw = process.env.INTERNAL_AUTH_ADMIN_EMAILS || "";
  const allowlist = allowlistRaw
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  const combinedAllowlist = [
    ...new Set([...defaultGlobalAdmins, ...allowlist]),
  ];

  if (combinedAllowlist.includes(email)) {
    return { role: "admin", status: "approved" };
  }

  return { role: "staff", status: "pending" };
}

export async function POST(request: NextRequest) {
  try {
    if (!isMySqlConfigured()) {
      return NextResponse.json(
        {
          success: false,
          message: "Banco de dados não configurado",
          error: "DATABASE_NOT_CONFIGURED",
        },
        { status: 503 },
      );
    }

    const payload = await request.json();
    const parsed = registerSchema.safeParse(payload);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Dados de cadastro inválidos",
          error: "VALIDATION_ERROR",
          details: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const ip =
      request.headers.get("x-forwarded-for") ||
      request.headers.get("x-real-ip") ||
      "unknown";

    const registerRateKey = buildAuthRateLimitKey({
      scope: "register",
      ip,
      identifier: email,
    });

    if (
      isRateLimited(registerRateKey, {
        windowMs: 15 * 60 * 1000,
        maxRequests: 5,
      })
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Muitas tentativas de cadastro. Tente novamente em instantes.",
          error: "REGISTER_RATE_LIMIT",
        },
        { status: 429 },
      );
    }

    // Honeypot simples para reduzir cadastros automatizados.
    if (parsed.data.website && parsed.data.website.trim()) {
      return NextResponse.json(
        {
          success: false,
          message: "Solicitação inválida.",
          error: "BOT_DETECTED",
        },
        { status: 400 },
      );
    }

    const existing = await findUserByEmail(email);

    if (existing) {
      return NextResponse.json(
        {
          success: false,
          message: "E-mail já cadastrado",
          error: "EMAIL_ALREADY_EXISTS",
        },
        { status: 409 },
      );
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const defaults = shouldAutoApproveAdmin(email);

    const createdUser = await createLocalUser({
      name: parsed.data.name.trim(),
      email,
      passwordHash,
      role: defaults.role,
      status: defaults.status,
    });

    return NextResponse.json(
      {
        success: true,
        message:
          createdUser.status === "approved"
            ? "Cadastro concluído com aprovação automática."
            : "Cadastro concluído. Aguarde aprovação do administrador.",
        data: {
          id: createdUser.id,
          email: createdUser.email,
          status: createdUser.status,
          role: createdUser.role,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Erro no cadastro interno:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Erro ao processar cadastro",
        error: "REGISTER_INTERNAL_ERROR",
      },
      { status: 500 },
    );
  }
}
