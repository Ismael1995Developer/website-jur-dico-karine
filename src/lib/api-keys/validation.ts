import { z } from "zod";

/** Validades oferecidas na tela; `null` = sem validade (só revogação). */
export const API_KEY_EXPIRY_DAYS = [30, 90, 365] as const;

export const createApiKeySchema = z.object({
  name: z.string().trim().min(2, "Dê um nome à chave").max(80),
  expiresInDays: z
    .union([z.literal(30), z.literal(90), z.literal(365), z.null()])
    .default(90),
});

export type CreateApiKeyInput = z.infer<typeof createApiKeySchema>;
