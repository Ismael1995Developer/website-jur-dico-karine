/**
 * Consentimento de cookies salvo pelo banner (sem React): usado por quem
 * precisa consultar o aceite fora de componentes, como o envio de eventos.
 * O hook useCookieConsent usa a mesma chave.
 */
export const COOKIE_CONSENT_STORAGE_KEY = "cookie-consent";

/** true se o visitante aceitou cookies de analytics no banner. */
export function temConsentimentoAnalytics(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const salvo = localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
    if (!salvo) return false;
    return Boolean((JSON.parse(salvo) as { analytics?: unknown }).analytics);
  } catch {
    return false;
  }
}
