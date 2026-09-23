import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth";
import { clearActiveTenantCookie } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    await clearSessionCookie();
    await clearActiveTenantCookie();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
