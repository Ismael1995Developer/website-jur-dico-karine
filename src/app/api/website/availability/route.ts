import { NextRequest, NextResponse } from "next/server";
import { getBookedSlots, isDateAvailable } from "@/lib/booking/availability";
import { horariosDoDia } from "@/config/horario";

// Configuração para export dinâmico
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date");
    const lawyerId = searchParams.get("lawyer_id");

    // Validar parâmetros
    if (!date) {
      return NextResponse.json(
        {
          success: false,
          message: "Parâmetro 'date' é obrigatório",
          error: {
            code: "MISSING_DATE_PARAMETER",
            details: "O parâmetro 'date' é obrigatório (formato: YYYY-MM-DD)",
          },
        },
        { status: 400 },
      );
    }

    // Validar formato da data
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(date)) {
      return NextResponse.json(
        {
          success: false,
          message: "Formato de data inválido",
          error: {
            code: "INVALID_DATE_FORMAT",
            details: "O formato da data deve ser YYYY-MM-DD",
          },
        },
        { status: 400 },
      );
    }

    // Verificar se a data está disponível
    if (!isDateAvailable(date)) {
      return NextResponse.json(
        {
          success: true,
          data: {
            available: false,
            reason:
              "Data não disponível (passado, muito no futuro, ou fim de semana)",
            availableSlots: [],
            bookedSlots: [],
          },
        },
        { status: 200 },
      );
    }

    // Obter horários agendados
    const bookedSlots = await getBookedSlots(
      date,
      lawyerId ? parseInt(lawyerId, 10) : undefined,
    );

    // Horários do dia (seg. a qui. até 17h30, sex. até 16h30; hoje, só com
    // 1h de antecedência), menos os já reservados.
    const slotsDoDia = horariosDoDia(date);
    const availableSlots = slotsDoDia.filter(
      (slot) => !bookedSlots.includes(slot),
    );

    return NextResponse.json(
      {
        success: true,
        data: {
          available: true,
          date,
          lawyer_id: lawyerId ? parseInt(lawyerId, 10) : null,
          availableSlots,
          bookedSlots,
          totalSlots: slotsDoDia.length,
          availableCount: availableSlots.length,
          bookedCount: bookedSlots.length,
        },
      },
      { status: 200 },
    );
  } catch (error) {
    // BUG-018: nunca devolver error.message a um cliente anônimo — só loga
    // no servidor. Mensagem genérica, sem detalhe de banco/config.
    console.error("Erro na API de disponibilidade:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Erro interno do servidor",
        error: {
          code: "INTERNAL_SERVER_ERROR",
          details: "Tente novamente em instantes.",
        },
      },
      { status: 500 },
    );
  }
}

// Endpoint para verificar status da API
export async function POST() {
  return NextResponse.json({
    success: true,
    message: "API de disponibilidade funcionando",
    version: "1.0.0",
    endpoints: {
      GET: "/api/website/availability?date=YYYY-MM-DD&lawyer_id=ID - Verificar disponibilidade",
    },
  });
}
