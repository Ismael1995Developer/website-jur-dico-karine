import type { RowDataPacket } from "mysql2/promise";
import { executeStatement, queryRows } from "@/lib/db/mysql";

export type InternalUserRole = "admin" | "staff";
export type InternalUserStatus = "pending" | "approved" | "rejected";

interface UserRow extends RowDataPacket {
  id: number;
  name: string;
  email: string;
  password_hash: string | null;
  role: InternalUserRole;
  status: InternalUserStatus;
  email_verified_at: Date | null;
  last_login_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

interface AccountRow extends RowDataPacket {
  user_id: number;
}

export interface InternalUser {
  id: number;
  name: string;
  email: string;
  passwordHash: string | null;
  role: InternalUserRole;
  status: InternalUserStatus;
  emailVerifiedAt: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

function mapUser(row: UserRow): InternalUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    status: row.status,
    emailVerifiedAt: row.email_verified_at,
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function findUserByEmail(
  email: string,
): Promise<InternalUser | null> {
  const normalizedEmail = email.trim().toLowerCase();

  const rows = await queryRows<UserRow>(
    `
      SELECT *
      FROM users
      WHERE email = ?
      LIMIT 1
    `,
    [normalizedEmail],
  );

  if (rows.length === 0) return null;
  return mapUser(rows[0]);
}

export async function findUserById(id: number): Promise<InternalUser | null> {
  const rows = await queryRows<UserRow>(
    `
      SELECT *
      FROM users
      WHERE id = ?
      LIMIT 1
    `,
    [id],
  );

  if (rows.length === 0) return null;
  return mapUser(rows[0]);
}

export async function findUserByOAuthAccount(
  provider: string,
  providerAccountId: string,
): Promise<InternalUser | null> {
  const accountRows = await queryRows<AccountRow>(
    `
      SELECT user_id
      FROM auth_accounts
      WHERE provider = ? AND provider_account_id = ?
      LIMIT 1
    `,
    [provider, providerAccountId],
  );

  if (accountRows.length === 0) return null;
  return findUserById(accountRows[0].user_id);
}

export async function createLocalUser(input: {
  name: string;
  email: string;
  passwordHash: string;
  role?: InternalUserRole;
  status?: InternalUserStatus;
}): Promise<InternalUser> {
  const role = input.role || "staff";
  const status = input.status || "pending";

  const result = await executeStatement(
    `
      INSERT INTO users (name, email, password_hash, role, status)
      VALUES (?, ?, ?, ?, ?)
    `,
    [
      input.name.trim(),
      input.email.trim().toLowerCase(),
      input.passwordHash,
      role,
      status,
    ],
  );

  const userId = Number(result.insertId);
  const user = await findUserById(userId);

  if (!user) {
    throw new Error("Falha ao criar usuário local.");
  }

  return user;
}

export async function createOAuthPendingUser(input: {
  name: string;
  email: string;
}): Promise<InternalUser> {
  const result = await executeStatement(
    `
      INSERT INTO users (name, email, password_hash, role, status, email_verified_at)
      VALUES (?, ?, NULL, 'staff', 'pending', NOW())
    `,
    [input.name.trim(), input.email.trim().toLowerCase()],
  );

  const user = await findUserById(Number(result.insertId));
  if (!user) {
    throw new Error("Falha ao criar usuário OAuth.");
  }

  return user;
}

export async function linkOAuthAccount(input: {
  userId: number;
  provider: string;
  providerAccountId: string;
  accessToken?: string | null;
  refreshToken?: string | null;
  expiresAt?: number | null;
  tokenType?: string | null;
  scope?: string | null;
  idToken?: string | null;
}): Promise<void> {
  await executeStatement(
    `
      INSERT INTO auth_accounts (
        user_id,
        provider,
        provider_account_id,
        access_token,
        refresh_token,
        expires_at,
        token_type,
        scope,
        id_token
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        user_id = VALUES(user_id),
        access_token = VALUES(access_token),
        refresh_token = VALUES(refresh_token),
        expires_at = VALUES(expires_at),
        token_type = VALUES(token_type),
        scope = VALUES(scope),
        id_token = VALUES(id_token),
        updated_at = CURRENT_TIMESTAMP
    `,
    [
      input.userId,
      input.provider,
      input.providerAccountId,
      input.accessToken || null,
      input.refreshToken || null,
      input.expiresAt || null,
      input.tokenType || null,
      input.scope || null,
      input.idToken || null,
    ],
  );
}

export async function updateUserLastLogin(userId: number): Promise<void> {
  await executeStatement(
    `
      UPDATE users
      SET last_login_at = NOW()
      WHERE id = ?
    `,
    [userId],
  );
}

export async function listUsers(input?: {
  status?: InternalUserStatus;
  limit?: number;
  offset?: number;
}): Promise<InternalUser[]> {
  const whereClause = input?.status ? "WHERE status = ?" : "";
  const params: Array<string | number> = [];

  if (input?.status) {
    params.push(input.status);
  }

  const limit = Math.max(1, Math.min(input?.limit ?? 50, 200));
  const offset = Math.max(0, input?.offset ?? 0);
  params.push(limit, offset);

  const rows = await queryRows<UserRow>(
    `
      SELECT *
      FROM users
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `,
    params,
  );

  return rows.map(mapUser);
}

export async function updateUserApprovalStatus(input: {
  userId: number;
  actedByUserId: number;
  newStatus: InternalUserStatus;
  reason?: string;
}): Promise<InternalUser | null> {
  const current = await findUserById(input.userId);
  if (!current) return null;

  await executeStatement(
    `
      UPDATE users
      SET status = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `,
    [input.newStatus, input.userId],
  );

  await executeStatement(
    `
      INSERT INTO approval_audit (user_id, acted_by_user_id, old_status, new_status, reason)
      VALUES (?, ?, ?, ?, ?)
    `,
    [
      input.userId,
      input.actedByUserId,
      current.status,
      input.newStatus,
      input.reason || null,
    ],
  );

  return findUserById(input.userId);
}
