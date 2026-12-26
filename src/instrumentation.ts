import { getJwtSecret } from "@/lib/jwt-secret";

/**
 * Hook de boot do Next.js (roda uma vez quando o servidor sobe, antes de
 * aceitar requisições).
 *
 * Falha o boot se `JWT_SECRET` estiver ausente (BUG-002) — sem isto, o
 * servidor sobe e serve tráfego usando um fallback hardcoded e conhecido
 * para assinar sessão/token, permitindo forjar login/admin. `register()`
 * lançar aqui impede o servidor de começar a aceitar conexões.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    getJwtSecret();
  }
}
