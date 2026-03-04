import type { RowDataPacket } from "mysql2/promise";
import { isMySqlConfigured, queryRows } from "@/lib/db/mysql";

interface CountRow extends RowDataPacket {
  total: number;
}

interface BookingStatusRow extends RowDataPacket {
  crm_status: string;
  total: number;
}

interface LeadClassificationRow extends RowDataPacket {
  classification: "cold" | "warm" | "hot";
  total: number;
}

export interface DashboardMetrics {
  totalPosts: number;
  totalBehaviorEvents: number;
  totalBookings: number;
  bookingByStatus: Array<{ status: string; total: number }>;
  leadByClassification: Array<{ classification: string; total: number }>;
}

export async function getDashboardMetrics(): Promise<DashboardMetrics> {
  if (!isMySqlConfigured()) {
    return {
      totalPosts: 0,
      totalBehaviorEvents: 0,
      totalBookings: 0,
      bookingByStatus: [],
      leadByClassification: [],
    };
  }

  const [posts, events, bookings, bookingStatus, leadClasses] =
    await Promise.all([
      queryRows<CountRow>(`SELECT COUNT(*) AS total FROM blog_posts`),
      queryRows<CountRow>(`SELECT COUNT(*) AS total FROM lead_behavior_events`),
      queryRows<CountRow>(`SELECT COUNT(*) AS total FROM website_bookings`),
      queryRows<BookingStatusRow>(
        `
        SELECT crm_status, COUNT(*) AS total
        FROM website_bookings
        GROUP BY crm_status
        ORDER BY total DESC
      `,
      ),
      queryRows<LeadClassificationRow>(
        `
        SELECT classification, COUNT(*) AS total
        FROM lead_behavior_events
        GROUP BY classification
        ORDER BY total DESC
      `,
      ),
    ]);

  return {
    totalPosts: posts[0]?.total ?? 0,
    totalBehaviorEvents: events[0]?.total ?? 0,
    totalBookings: bookings[0]?.total ?? 0,
    bookingByStatus: bookingStatus.map((row) => ({
      status: row.crm_status,
      total: row.total,
    })),
    leadByClassification: leadClasses.map((row) => ({
      classification: row.classification,
      total: row.total,
    })),
  };
}
