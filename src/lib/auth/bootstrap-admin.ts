/**
 * Bootstrap idempotente de usuário admin no MySQL.
 *
 * Exemplo:
 *   npx tsx src/lib/auth/bootstrap-admin.ts \
 *     --email ismael1995internacional@gmail.com \
 *     --password Brasil123 \
 *     --name "Ismael Admin"
 */

import mysql from "mysql2/promise";
import bcrypt from "bcryptjs";
import fs from "fs";
import path from "path";

function readArg(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  if (index === -1) return undefined;
  return process.argv[index + 1];
}

function ensureValue(value: string | undefined, message: string): string {
  if (!value) {
    throw new Error(message);
  }
  return value;
}

function loadEnvFromFile(): Record<string, string> {
  const envPath = path.join(process.cwd(), ".env");

  if (!fs.existsSync(envPath)) return {};

  const raw = fs.readFileSync(envPath, "utf8");
  const parsed: Record<string, string> = {};

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const sepIndex = trimmed.indexOf("=");
    if (sepIndex <= 0) continue;

    const key = trimmed.slice(0, sepIndex).trim();
    let value = trimmed.slice(sepIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    parsed[key] = value;
  }

  return parsed;
}

async function main() {
  const envFromFile = loadEnvFromFile();
  const databaseUrl =
    process.env.MYSQL_URL ||
    process.env.DATABASE_URL ||
    envFromFile.MYSQL_URL ||
    envFromFile.DATABASE_URL;
  const [positionalEmail, positionalPassword, positionalName] = process.argv
    .slice(2)
    .filter((arg) => !arg.startsWith("--"));

  ensureValue(
    databaseUrl,
    "MYSQL_URL (ou DATABASE_URL) não encontrada no ambiente.",
  );

  const email = (
    readArg("--email") ||
    positionalEmail ||
    process.env.BOOTSTRAP_ADMIN_EMAIL ||
    envFromFile.BOOTSTRAP_ADMIN_EMAIL ||
    "ismael1995internacional@gmail.com"
  )
    .trim()
    .toLowerCase();

  const password =
    readArg("--password") ||
    positionalPassword ||
    process.env.BOOTSTRAP_ADMIN_PASSWORD ||
    envFromFile.BOOTSTRAP_ADMIN_PASSWORD ||
    "Brasil123";

  const name =
    readArg("--name") ||
    positionalName ||
    process.env.BOOTSTRAP_ADMIN_NAME ||
    envFromFile.BOOTSTRAP_ADMIN_NAME ||
    "Ismael Admin";

  ensureValue(email, "E-mail do admin é obrigatório.");
  ensureValue(password, "Senha do admin é obrigatória.");

  if (password.length < 8) {
    throw new Error("A senha precisa ter ao menos 8 caracteres.");
  }

  const connection = await mysql.createConnection(databaseUrl);

  try {
    const passwordHash = await bcrypt.hash(password, 12);

    await connection.execute(
      `
        INSERT INTO users (
          name,
          email,
          password_hash,
          role,
          status,
          email_verified_at,
          created_at,
          updated_at
        )
        VALUES (?, ?, ?, 'admin', 'approved', NOW(), NOW(), NOW())
        ON DUPLICATE KEY UPDATE
          name = VALUES(name),
          password_hash = VALUES(password_hash),
          role = 'admin',
          status = 'approved',
          email_verified_at = NOW(),
          updated_at = NOW()
      `,
      [name, email, passwordHash],
    );

    console.log(`[bootstrap-admin] Usuário global garantido: ${email}`);
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : "Erro desconhecido.";
  console.error("[bootstrap-admin] Falha:", message);
  process.exit(1);
});
