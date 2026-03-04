import { useState, useEffect } from "react";
import {
  WebsiteBookingRequest,
  ProcessedBooking,
} from "@/types/website-booking";

export function useWebsiteBookings() {
  const [bookings, setBookings] = useState<ProcessedBooking[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statistics, setStatistics] = useState({
    total: 0,
    processed: 0,
    pending: 0,
    failed: 0,
    today: 0,
    thisWeek: 0,
    successRate: 0,
  });

  useEffect(() => {
    refreshBookings();
  }, []);

  const createBooking = async (
    bookingData: WebsiteBookingRequest,
  ): Promise<ProcessedBooking> => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/website/booking", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(bookingData),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Erro ao criar agendamento");
      }

      if (!result.success) {
        throw new Error(result.message || "Falha ao processar agendamento");
      }

      const newBooking: ProcessedBooking = {
        id: result.data.booking_code || `booking-${Date.now()}`,
        client_id: result.data.client_id,
        appointment_id: result.data.appointment_id,
        calendar_event_id: result.data.calendar_event_id,
        crm_status: result.data.crm_status,
        created_at: new Date().toISOString(),
        processed_at: new Date().toISOString(),
        status: "processed",
      };

      await refreshBookings();
      return newBooking;
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Erro desconhecido";
      setError(errorMessage);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const getBookingById = (id: string): ProcessedBooking | undefined => {
    return bookings.find((booking) => booking.id === id);
  };

  const getBookingsByStatus = (
    status: "pending" | "processed" | "failed",
  ): ProcessedBooking[] => {
    return bookings.filter((booking) => booking.status === status);
  };

  const getRecentBookings = (hours: number = 24): ProcessedBooking[] => {
    const cutoffTime = new Date(Date.now() - hours * 60 * 60 * 1000);
    return bookings.filter(
      (booking) => new Date(booking.created_at) >= cutoffTime,
    );
  };

  const getBookingStatistics = () => {
    return statistics;
  };

  const refreshBookings = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/website/bookings?limit=100", {
        method: "GET",
        cache: "no-store",
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Erro ao buscar agendamentos.");
      }

      const normalizedBookings = Array.isArray(result.data?.bookings)
        ? (result.data.bookings as ProcessedBooking[])
        : [];

      setBookings(normalizedBookings);
      setStatistics(
        result.data?.statistics || {
          total: normalizedBookings.length,
          processed: normalizedBookings.filter((b) => b.status === "processed")
            .length,
          pending: normalizedBookings.filter((b) => b.status === "pending")
            .length,
          failed: normalizedBookings.filter((b) => b.status === "failed")
            .length,
          today: 0,
          thisWeek: 0,
          successRate: 0,
        },
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : "Erro ao atualizar agendamentos";
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return {
    bookings,
    loading,
    error,
    createBooking,
    getBookingById,
    getBookingsByStatus,
    getRecentBookings,
    getBookingStatistics,
    refreshBookings,
  };
}
