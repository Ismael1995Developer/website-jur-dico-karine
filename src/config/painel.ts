/**
 * Endereço único de login do painel do site. Não aparece em menu, rodapé,
 * link público nem sitemap: quem administra o site digita direto na barra
 * de endereço. Os botões públicos de "login" levam ao LegisPro
 * (`LEGISPRO_LOGIN_URL` em `src/config/lawyer.ts`).
 */
export const ADMIN_LOGIN_PATH = "/acesso-site";

/** Painel e tela de login: sem cabeçalho, rodapé nem widgets do site. */
export function isAreaAdministrativa(pathname: string | null | undefined) {
  if (!pathname) return false;
  return (
    pathname === "/painel" ||
    pathname.startsWith("/painel/") ||
    pathname === ADMIN_LOGIN_PATH ||
    pathname.startsWith(`${ADMIN_LOGIN_PATH}/`)
  );
}
