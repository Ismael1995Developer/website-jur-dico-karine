/**
 * Seed do usuário MASTER local — ambiente de desenvolvimento apenas.
 *
 * Reaproveita a arquitetura de RBAC já existente (não inventa bypass nem
 * cargo novo):
 *   1. garante que o catálogo de permissões, os cargos-preset (inclusive
 *      "Administrador", que já nasce com TODAS as permissões, escopo ALL —
 *      ver `role-templates.ts`) e os departamentos existam (`seedRbac`,
 *      idempotente e não-destrutivo: cargo/depto já existente não é tocado);
 *   2. upsert do usuário pelo e-mail configurado em `LOCAL_MASTER_EMAIL`,
 *      associado ao cargo "Administrador" (`roleId`) e com `status=ACTIVE`,
 *      `mustChangePassword=false` (login direto, sem fluxo de troca
 *      obrigatória — é o dev testando localmente, não um convite real);
 *   3. senha com o MESMO hashing usado pelo login (`bcrypt`, 10 rounds —
 *      ver `hashPassword` em `src/lib/auth.ts`).
 *
 * PROTEÇÃO CONTRA PRODUÇÃO — este seed recusa rodar se:
 *   - NODE_ENV === "production"; ou
 *   - DATABASE_URL não apontar para localhost/127.0.0.1/host.docker.internal.
 * Não há como "forçar" essa checagem por variável de ambiente — de propósito,
 * para não virar um jeito de contornar a proteção sem querer.
 *
 * Executado por: `npm run db:seed-master`.
 */
import { createPrismaClient } from "../src/lib/prisma-client";
import { hashPassword } from "../src/lib/auth";
import { ADMIN_ROLE_NAME, seedRbac } from "./seed-rbac-core";

function assertLocalDatabase(): void {
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "[seed-master] Recusado: NODE_ENV=production. Este seed cria um usuário " +
        "com acesso total e só deve rodar em desenvolvimento local.",
    );
  }
  const url = process.env.DATABASE_URL ?? "";
  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {
    throw new Error(
      "[seed-master] Recusado: DATABASE_URL ausente ou inválida.",
    );
  }
  const LOCAL_HOSTS = new Set([
    "localhost",
    "127.0.0.1",
    "host.docker.internal",
  ]);
  if (!LOCAL_HOSTS.has(host)) {
    throw new Error(
      `[seed-master] Recusado: DATABASE_URL aponta para "${host}", que não é ` +
        "um host local (localhost/127.0.0.1/host.docker.internal). Este seed " +
        "nunca deve criar um usuário master fora do ambiente local.",
    );
  }
}

async function main(): Promise<void> {
  assertLocalDatabase();

  const prisma = createPrismaClient();
  try {
    const name = process.env.LOCAL_MASTER_NAME || "Master (Local)";
    const email = (process.env.LOCAL_MASTER_EMAIL || "").trim().toLowerCase();
    const password = process.env.LOCAL_MASTER_PASSWORD || "";

    if (!email || !password) {
      throw new Error(
        "[seed-master] Defina LOCAL_MASTER_EMAIL e LOCAL_MASTER_PASSWORD no " +
          "seu .env local antes de rodar este seed (ver .env.example).",
      );
    }
    if (password.length < 8) {
      throw new Error(
        "[seed-master] LOCAL_MASTER_PASSWORD precisa ter ao menos 8 caracteres.",
      );
    }

    // Garante cargos/permissões/departamentos — idempotente, não mexe em
    // cargo já existente (mesma função usada por `npm run db:seed-rbac`).
    await seedRbac(prisma);

    // `Role.name` é `@@unique([tenantId, name])` (LegisPro Fase 1.1) — não
    // dá mais para usar `findUnique` com só `name`. Sem tenant real ainda em
    // produção/dev normal, o cargo semeado é sempre `tenantId: null`.
    const adminRole = await prisma.role.findFirst({
      where: { name: ADMIN_ROLE_NAME },
      select: { id: true },
    });
    if (!adminRole) {
      // Não deveria acontecer (seedRbac acabou de criar/confirmar o preset),
      // mas falhar alto aqui é melhor que criar o master sem cargo nenhum.
      throw new Error(
        `[seed-master] Cargo "${ADMIN_ROLE_NAME}" não encontrado após seedRbac.`,
      );
    }

    const passwordHash = await hashPassword(password);
    const user = await prisma.user.upsert({
      where: { email },
      update: {
        name,
        passwordHash,
        role: "ADMIN", // legado — mantido em sincronia (ver comentário no schema).
        active: true,
        status: "ACTIVE",
        roleId: adminRole.id,
        mustChangePassword: false,
      },
      create: {
        name,
        email,
        passwordHash,
        role: "ADMIN",
        active: true,
        status: "ACTIVE",
        roleId: adminRole.id,
        mustChangePassword: false,
      },
    });

    console.log(`✅ Master local pronto: ${user.email} (id ${user.id})`);
    console.log(`   Cargo: ${ADMIN_ROLE_NAME} — acesso total.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
