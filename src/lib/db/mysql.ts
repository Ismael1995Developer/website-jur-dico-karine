import mysql, {
  type Pool,
  type PoolConnection,
  type ResultSetHeader,
  type RowDataPacket,
} from "mysql2/promise";

declare global {
  // eslint-disable-next-line no-var
  var __websiteMySqlPool: Pool | undefined;
}

type SqlParam = string | number | boolean | Date | Buffer | null;

function resolveDatabaseUrl(): string {
  const value =
    process.env.MYSQL_URL?.trim() || process.env.DATABASE_URL?.trim() || "";
  return value;
}

export function isMySqlConfigured(): boolean {
  return Boolean(resolveDatabaseUrl());
}

export function getMySqlPool(): Pool {
  const databaseUrl = resolveDatabaseUrl();

  if (!databaseUrl) {
    throw new Error("MYSQL_URL (ou DATABASE_URL) não configurada.");
  }

  if (!global.__websiteMySqlPool) {
    global.__websiteMySqlPool = mysql.createPool({
      uri: databaseUrl,
      connectionLimit: 10,
      waitForConnections: true,
      queueLimit: 0,
      maxIdle: 10,
      idleTimeout: 60_000,
      enableKeepAlive: true,
      keepAliveInitialDelay: 10_000,
      timezone: "Z",
      namedPlaceholders: true,
      decimalNumbers: true,
      multipleStatements: false,
    });
  }

  return global.__websiteMySqlPool;
}

export async function queryRows<T extends RowDataPacket = RowDataPacket>(
  sql: string,
  params: SqlParam[] = [],
): Promise<T[]> {
  const pool = getMySqlPool();
  const [rows] = await pool.execute<T[]>(sql, params);
  return rows;
}

export async function executeStatement(
  sql: string,
  params: SqlParam[] = [],
): Promise<ResultSetHeader> {
  const pool = getMySqlPool();
  const [result] = await pool.execute<ResultSetHeader>(sql, params);
  return result;
}

export async function withTransaction<T>(
  callback: (connection: PoolConnection) => Promise<T>,
): Promise<T> {
  const pool = getMySqlPool();
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    const result = await callback(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
