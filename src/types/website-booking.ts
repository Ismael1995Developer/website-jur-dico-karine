export interface WebsiteBookingRequest {
  // Informações do cliente
  client: {
    name: string;
    email: string;
    phone: string;
    document?: string; // CPF ou CNPJ
    document_type?: "cpf" | "cnpj";
  };

  // Informações do agendamento
  appointment: {
    date: string; // ISO date string
    time: string; // HH:MM format
    duration: number; // minutes
    type:
      | "initial_consultation"
      | "follow_up"
      | "case_analysis"
      | "document_review";
    location: "office" | "online" | "client_location";
    notes?: string;
  };

  // Informações do caso (opcional)
  case_info?: {
    case_type:
      | "trabalhista"
      | "criminal"
      | "civil"
      | "familia"
      | "tributario"
      | "outros";
    description: string;
    urgency: "baixa" | "media" | "alta" | "urgente";
    has_documents: boolean;
    documents_description?: string;
  };

  // Metadados
  metadata: {
    source: "website";
    ip_address?: string;
    user_agent?: string;
    referrer?: string;
    timestamp: string; // ISO timestamp
  };
}

export interface WebsiteBookingResponse {
  success: boolean;
  message: string;
  data?: {
    client_id: string;
    appointment_id: string;
    calendar_event_id: string;
    crm_status: string;
    booking_code?: string;
  };
  error?: {
    code: string;
    details: string;
  };
}

export interface BookingValidationError {
  field: string;
  message: string;
  code: string;
}

export interface ProcessedBooking {
  id: string;
  client_id: string;
  appointment_id: string;
  calendar_event_id: string;
  crm_status: "novo" | "contato_realizado" | "agendado" | "encerrado";
  created_at: string;
  processed_at: string;
  status: "pending" | "processed" | "failed";
  error_message?: string;
}
