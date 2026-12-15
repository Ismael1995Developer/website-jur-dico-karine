import { Prisma } from "@prisma/client";

/**
 * Violação de unicidade (P2002) que envolve o campo `field`.
 *
 * Com o driver adapter (Prisma 7 + @prisma/adapter-pg), `meta.target` deixou
 * de vir preenchido: o alvo chega em `meta.driverAdapterError.cause.constraint`,
 * como `{ fields: [...] }` ou `{ index: "Model_campo_key" }`. Esta função
 * aceita os três formatos para que o tratamento de duplicidade não dependa
 * da versão do client.
 */
export function isUniqueViolationOn(error: unknown, field: string): boolean {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== "P2002"
  ) {
    return false;
  }
  return uniqueViolationTargets(error.meta).some(
    (target) => target === field || target.split("_").includes(field),
  );
}

function uniqueViolationTargets(meta: unknown): string[] {
  const m = (meta ?? {}) as {
    target?: unknown;
    driverAdapterError?: {
      cause?: { constraint?: { fields?: unknown; index?: unknown } };
    };
  };
  const targets: string[] = [];
  if (Array.isArray(m.target)) targets.push(...m.target.map(String));
  else if (typeof m.target === "string") targets.push(m.target);
  const constraint = m.driverAdapterError?.cause?.constraint;
  if (Array.isArray(constraint?.fields)) {
    targets.push(...constraint.fields.map(String));
  }
  if (typeof constraint?.index === "string") targets.push(constraint.index);
  return targets;
}
