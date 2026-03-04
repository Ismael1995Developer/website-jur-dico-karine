import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

function applySecurityHeaders(response: NextResponse, pathname: string) {
  response.headers.set("X-DNS-Prefetch-Control", "on");
  response.headers.set("X-Frame-Options", "SAMEORIGIN");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-XSS-Protection", "1; mode=block");
  response.headers.set("Referrer-Policy", "origin-when-cross-origin");
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );

  // Assets estáticos - cache de 1 ano
  if (
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/fonts/") ||
    pathname.startsWith("/images/") ||
    pathname.match(/\.(woff2|woff|ttf|otf|eot)$/)
  ) {
    response.headers.set(
      "Cache-Control",
      "public, max-age=31536000, immutable",
    );
  }
  // Imagens - cache de 1 ano com revalidação
  else if (pathname.match(/\.(jpg|jpeg|png|gif|webp|avif|svg|ico)$/)) {
    response.headers.set(
      "Cache-Control",
      "public, max-age=31536000, stale-while-revalidate=63072000",
    );
  }
  // Páginas HTML - cache com revalidação
  else if (pathname.endsWith("/") || pathname.match(/\.(html)$/)) {
    response.headers.set(
      "Cache-Control",
      "public, max-age=3600, stale-while-revalidate=7200",
    );
  }
  // API routes - cache curto
  else if (pathname.startsWith("/api/")) {
    response.headers.set(
      "Cache-Control",
      "public, max-age=300, stale-while-revalidate=600",
    );
  }
  // Outros recursos - cache moderado
  else {
    response.headers.set(
      "Cache-Control",
      "public, max-age=3600, stale-while-revalidate=7200",
    );
  }
}

function jsonUnauthorized(
  request: NextRequest,
  pathname: string,
  body: Record<string, unknown>,
  status: number,
) {
  const response = NextResponse.json(body, { status });
  applySecurityHeaders(response, pathname);
  return response;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/") {
    // #region agent log
    try {
      fetch("http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          location: "middleware.ts:72",
          message: "Middleware reached root request",
          data: {
            method: request.method,
            pathname,
          },
          timestamp: Date.now(),
          hypothesisId: "B11",
        }),
      }).catch(() => {});
    } catch {}
    // #endregion
  }
  const isProtectedPage = pathname.startsWith("/painel");
  const isProtectedApi =
    pathname.startsWith("/api/admin") || pathname.startsWith("/api/blog/posts");
  const isAdminOnlyRoute =
    pathname.startsWith("/painel/usuarios") ||
    pathname.startsWith("/api/admin");

  if (isProtectedPage || isProtectedApi) {
    const token = await getToken({
      req: request,
      secret: process.env.NEXTAUTH_SECRET,
    });

    if (!token?.userId) {
      if (isProtectedApi) {
        return jsonUnauthorized(
          request,
          pathname,
          {
            success: false,
            error: "UNAUTHENTICATED",
            message: "Autenticação obrigatória para acessar este recurso.",
          },
          401,
        );
      }

      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.searchParams.set("callbackUrl", pathname);

      const response = NextResponse.redirect(loginUrl);
      applySecurityHeaders(response, pathname);
      return response;
    }

    if (token.userStatus !== "approved") {
      if (isProtectedApi) {
        return jsonUnauthorized(
          request,
          pathname,
          {
            success: false,
            error: "ACCOUNT_NOT_APPROVED",
            message: "Seu usuário ainda não foi aprovado por um administrador.",
          },
          403,
        );
      }

      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.searchParams.set("error", "approval_pending");

      const response = NextResponse.redirect(loginUrl);
      applySecurityHeaders(response, pathname);
      return response;
    }

    if (isAdminOnlyRoute && token.userRole !== "admin") {
      if (isProtectedApi) {
        return jsonUnauthorized(
          request,
          pathname,
          {
            success: false,
            error: "FORBIDDEN",
            message: "Apenas administradores podem acessar este recurso.",
          },
          403,
        );
      }

      const deniedUrl = request.nextUrl.clone();
      deniedUrl.pathname = "/painel";
      deniedUrl.searchParams.set("error", "forbidden");

      const response = NextResponse.redirect(deniedUrl);
      applySecurityHeaders(response, pathname);
      return response;
    }
  }

  const response = NextResponse.next();
  applySecurityHeaders(response, pathname);

  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api/auth (auth endpoints)
     * - _next/image (image optimization files)
     * - _next/static (static files - já tem cache)
     * - favicon.ico (favicon file)
     */
    "/((?!api/auth|_next/image|favicon.ico).*)",
  ],
};
