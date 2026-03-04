import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { executeStatement, isMySqlConfigured, queryRows } from "@/lib/db/mysql";

interface BookingRow extends RowDataPacket {
  id: number;
  booking_code: string;
  client_name: string;
  client_email: string;
  client_phone: string;
  document: string | null;
  document_type: "cpf" | "cnpj" | null;
  appointment_date: Date;
  duration_minutes: number;
  appointment_type:
    | "initial_consultation"
    | "follow_up"
    | "case_analysis"
    | "document_review";
  appointment_location: "office" | "online" | "client_location";
  notes: string | null;
  case_type:
    | "trabalhista"
    | "criminal"
    | "civil"
    | "familia"
    | "tributario"
    | "outros"
    | null;
  case_description: string | null;
  urgency: "baixa" | "media" | "alta" | "urgente" | null;
  has_documents: 0 | 1;
  documents_description: string | null;
  crm_status: "novo" | "contato_realizado" | "agendado" | "encerrado";
  status: "pending" | "processed" | "failed";
  source: string;
  ip_address: string | null;
  user_agent: string | null;
  referrer: string | null;
  calendar_event_id: string | null;
  created_at: Date;
  updated_at: Date;
}

interface StatsRow extends RowDataPacket {
  total: number;
  processed: number;
  pending: number;
  failed: number;
  today: number;
  thisWeek: number;
}

export interface WebsiteBookingDbRecord {
  id: number;
  bookingCode: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  document: string | null;
  documentType: "cpf" | "cnpj" | null;
  appointmentDate: Date;
  durationMinutes: number;
  appointmentType:
    | "initial_consultation"
    | "follow_up"
    | "case_analysis"
    | "document_review";
  appointmentLocation: "office" | "online" | "client_location";
  notes: string | null;
  caseType:
    | "trabalhista"
    | "criminal"
    | "civil"
    | "familia"
    | "tributario"
    | "outros"
    | null;
  caseDescription: string | null;
  urgency: "baixa" | "media" | "alta" | "urgente" | null;
  hasDocuments: boolean;
  documentsDescription: string | null;
  crmStatus: "novo" | "contato_realizado" | "agendado" | "encerrado";
  status: "pending" | "processed" | "failed";
  source: string;
  ipAddress: string | null;
  userAgent: string | null;
  referrer: string | null;
  calendarEventId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface WebsiteBookingStats {
  total: number;
  processed: number;
  pending: number;
  failed: number;
  today: number;
  thisWeek: number;
  successRate: number;
}

function mapRow(row: BookingRow): WebsiteBookingDbRecord {
  return {
    id: row.id,
    bookingCode: row.booking_code,
    clientName: row.client_name,
    clientEmail: row.client_email,
    clientPhone: row.client_phone,
    document: row.document,
    documentType: row.document_type,
    appointmentDate: row.appointment_date,
    durationMinutes: row.duration_minutes,
    appointmentType: row.appointment_type,
    appointmentLocation: row.appointment_location,
    notes: row.notes,
    caseType: row.case_type,
    caseDescription: row.case_description,
    urgency: row.urgency,
    hasDocuments: row.has_documents === 1,
    documentsDescription: row.documents_description,
    crmStatus: row.crm_status,
    status: row.status,
    source: row.source,
    ipAddress: row.ip_address,
    userAgent: row.user_agent,
    referrer: row.referrer,
    calendarEventId: row.calendar_event_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function createWebsiteBooking(input: {
  bookingCode: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  document?: string;
  documentType?: "cpf" | "cnpj";
  appointmentDate: Date;
  durationMinutes: number;
  appointmentType:
    | "initial_consultation"
    | "follow_up"
    | "case_analysis"
    | "document_review";
  appointmentLocation: "office" | "online" | "client_location";
  notes?: string;
  caseType?:
    | "trabalhista"
    | "criminal"
    | "civil"
    | "familia"
    | "tributario"
    | "outros";
  caseDescription?: string;
  urgency?: "baixa" | "media" | "alta" | "urgente";
  hasDocuments: boolean;
  documentsDescription?: string;
  source: string;
  ipAddress?: string;
  userAgent?: string;
  referrer?: string;
  calendarEventId?: string;
  crmStatus?: "novo" | "contato_realizado" | "agendado" | "encerrado";
  status?: "pending" | "processed" | "failed";
}): Promise<WebsiteBookingDbRecord> {
  if (!isMySqlConfigured()) {
    throw new Error("DATABASE_NOT_CONFIGURED");
  }

  const result = await executeStatement(
    `
      INSERT INTO website_bookings (
        booking_code,
        client_name,
        client_email,
        client_phone,
        document,
        document_type,
        appointment_date,
        duration_minutes,
        appointment_type,
        appointment_location,
        notes,
        case_type,
        case_description,
        urgency,
        has_documents,
        documents_description,
        crm_status,
        status,
        source,
        ip_address,
        user_agent,
        referrer,
        calendar_event_id
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      input.bookingCode,
      input.clientName,
      input.clientEmail,
      input.clientPhone,
      input.document || null,
      input.documentType || null,
      input.appointmentDate,
      input.durationMinutes,
      input.appointmentType,
      input.appointmentLocation,
      input.notes || null,
      input.caseType || null,
      input.caseDescription || null,
      input.urgency || null,
      input.hasDocuments ? 1 : 0,
      input.documentsDescription || null,
      input.crmStatus || "novo",
      input.status || "processed",
      input.source || "website",
      input.ipAddress || null,
      input.userAgent || null,
      input.referrer || null,
      input.calendarEventId || null,
    ],
  );

  const insertedId = Number(result.insertId);
  const created = await getWebsiteBookingById(insertedId);
  if (!created) {
    throw new Error("BOOKING_CREATE_FAILED");
  }
  return created;
}

export async function getWebsiteBookingById(
  id: number,
): Promise<WebsiteBookingDbRecord | null> {
  if (!isMySqlConfigured()) return null;

  const rows = await queryRows<BookingRow>(
    `
      SELECT *
      FROM website_bookings
      WHERE id = ?
      LIMIT 1
    `,
    [id],
  );

  if (rows.length === 0) return null;
  return mapRow(rows[0]);
}

export async function listWebsiteBookings(options?: {
  status?: "pending" | "processed" | "failed";
  limit?: number;
  offset?: number;
}): Promise<WebsiteBookingDbRecord[]> {
  if (!isMySqlConfigured()) return [];

  const params: Array<string | number> = [];
  const whereClause = options?.status ? "WHERE status = ?" : "";
  if (options?.status) {
    params.push(options.status);
  }

  const limit = Math.max(1, Math.min(options?.limit ?? 20, 200));
  const offset = Math.max(0, options?.offset ?? 0);
  params.push(limit, offset);

  const rows = await queryRows<BookingRow>(
    `
      SELECT *
      FROM website_bookings
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `,
    params,
  );

  return rows.map(mapRow);
}

export async function countWebsiteBookings(options?: {
  status?: "pending" | "processed" | "failed";
}): Promise<number> {
  if (!isMySqlConfigured()) return 0;

  const whereClause = options?.status ? "WHERE status = ?" : "";
  const rows = await queryRows<RowDataPacket>(
    `
      SELECT COUNT(*) AS total
      FROM website_bookings
      ${whereClause}
    `,
    options?.status ? [options.status] : [],
  );

  return Number(rows[0]?.total ?? 0);
}

export async function getWebsiteBookingStats(): Promise<WebsiteBookingStats> {
  if (!isMySqlConfigured()) {
    return {
      total: 0,
      processed: 0,
      pending: 0,
      failed: 0,
      today: 0,
      thisWeek: 0,
      successRate: 0,
    };
  }

  const rows = await queryRows<StatsRow>(
    `
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'processed' THEN 1 ELSE 0 END) AS processed,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
        SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
        SUM(CASE WHEN DATE(created_at) = CURRENT_DATE THEN 1 ELSE 0 END) AS today,
        SUM(
          CASE
            WHEN YEARWEEK(created_at, 1) = YEARWEEK(CURRENT_DATE, 1)
              THEN 1
            ELSE 0
          END
        ) AS thisWeek
      FROM website_bookings
    `,
  );

  const row = rows[0];
  const total = Number(row?.total ?? 0);
  const processed = Number(row?.processed ?? 0);

  return {
    total,
    processed,
    pending: Number(row?.pending ?? 0),
    failed: Number(row?.failed ?? 0),
    today: Number(row?.today ?? 0),
    thisWeek: Number(row?.thisWeek ?? 0),
    successRate: total > 0 ? (processed / total) * 100 : 0,
  };
}

export async function updateWebsiteBookingCrmStatus(input: {
  bookingId: number;
  crmStatus: "novo" | "contato_realizado" | "agendado" | "encerrado";
}): Promise<boolean> {
  if (!isMySqlConfigured()) return false;

  const result = await executeStatement(
    `
      UPDATE website_bookings
      SET crm_status = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `,
    [input.crmStatus, input.bookingId],
  );

  return result.affectedRows > 0;
}
