import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  REQUEST_METHOD_HEADER,
  REQUEST_PATH_HEADER,
} from "@/lib/api-keys/request-headers";
import { ADMIN_LOGIN_PATH } from "@/config/painel";

function nextResponse(request: NextRequest): NextResponse {
  if (!request.nextUrl.pathname.startsWith("/api/painel/")) {
    return NextResponse.next();
  }
  const headers = new Headers(request.headers);
  headers.set(REQUEST_METHOD_HEADER, request.method);
  headers.set(REQUEST_PATH_HEADER, request.nextUrl.pathname);
  return NextResponse.next({ request: { headers } });
}

export function middleware(request: NextRequest) {
  const response = nextResponse(request);

  // Headers de segurança
  response.headers.set("X-DNS-Prefetch-Control", "on");
  response.headers.set("X-Frame-Options", "SAMEORIGIN");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-XSS-Protection", "1; mode=block");
  response.headers.set("Referrer-Policy", "origin-when-cross-origin");
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );

  // Cache headers otimizados por tipo de conteúdo
  const { pathname } = request.nextUrl;

  // Uploads: a rota define o próprio cache (imagem = 1 ano, 404 = no-store).
  // Um Cache-Control posto aqui venceria o dela e deixaria o 404 em cache.
  if (pathname.startsWith("/uploads/")) {
    return response;
  }

  // Painel, login e APIs: nunca em cache compartilhado e nunca indexados
  // (o cabeçalho vale também para quem ignora o robots.txt).
  if (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/painel") ||
    pathname.startsWith(ADMIN_LOGIN_PATH)
  ) {
    response.headers.set(
      "Cache-Control",
      "private, no-store, no-cache, must-revalidate",
    );
    response.headers.set("Pragma", "no-cache");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  } else if (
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
  // Outros recursos - cache moderado
  else {
    response.headers.set(
      "Cache-Control",
      "public, max-age=3600, stale-while-revalidate=7200",
    );
  }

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
    "/((?!_next/image|favicon.ico).*)",
  ],
};
