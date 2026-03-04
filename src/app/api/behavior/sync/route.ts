/**
 * API endpoint para sincronização de dados comportamentais com ERP
 * Recebe dados e prepara para envio futuro ao ERP
 */

import { NextRequest, NextResponse } from "next/server";
import { executeStatement, isMySqlConfigured } from "@/lib/db/mysql";

interface BehaviorSyncRequest {
  userId: string;
  behaviorData: {
    firstVisit: number;
    lastVisit: number;
    visits: Array<{
      page: string;
      timeOnPage: number;
      scrollDepth: number;
      clicks: number;
      timestamp: number;
    }>;
    interactions: {
      calculatorUsed: boolean;
      assistantUsed: boolean;
      whatsappClicks: number;
      schedulingClicks: number;
      newsletter: boolean;
    };
    providedData: {
      name?: string;
      email?: string;
      phone?: string;
      consent: boolean;
    };
  };
  classification: "cold" | "warm" | "hot";
  score: number;
  inferredLegalType?: string | null;
}

interface BehaviorSyncResponse {
  success: boolean;
  message: string;
  erpId?: string; // ID retornado pelo ERP (futuro)
  persisted?: boolean;
  behaviorEventId?: number;
}

const RATE_LIMIT = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minuto
const RATE_LIMIT_MAX = 10; // 10 syncs por minuto

function getClientIp(request: NextRequest) {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]?.trim() || "unknown";
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

function isRateLimited(ip: string) {
  const now = Date.now();
  const timestamps = RATE_LIMIT.get(ip) || [];
  const recent = timestamps.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  recent.push(now);
  RATE_LIMIT.set(ip, recent);
  return recent.length > RATE_LIMIT_MAX;
}

function validateApiKey(request: NextRequest): boolean {
  const apiKey = request.headers.get("X-API-Key");
  const expectedKey = process.env.ERP_API_KEY?.trim();

  if (!expectedKey) {
    // Se não há API key configurada, permitir (modo desenvolvimento)
    return true;
  }

  return apiKey === expectedKey;
}

export async function POST(request: NextRequest) {
  try {
    // Verificar se sync está habilitado
    const syncEnabled = process.env.BEHAVIOR_SYNC_ENABLED?.trim() !== "false";

    if (!syncEnabled) {
      return NextResponse.json(
        {
          success: false,
          message: "Sincronização com ERP está desabilitada",
          error: "SYNC_DISABLED",
        },
        { status: 503 },
      );
    }

    // Validar API Key
    if (!validateApiKey(request)) {
      return NextResponse.json(
        {
          success: false,
          message: "API Key inválida",
          error: "INVALID_API_KEY",
        },
        { status: 401 },
      );
    }

    // Rate limiting
    const clientIp = getClientIp(request);
    if (isRateLimited(clientIp)) {
      return NextResponse.json(
        {
          success: false,
          message: "Muitas requisições. Por favor, tente novamente mais tarde.",
          error: "RATE_LIMIT_EXCEEDED",
        },
        { status: 429 },
      );
    }

    // Parse do body
    const body: BehaviorSyncRequest = await request.json();

    if (!body.userId || !body.behaviorData) {
      return NextResponse.json(
        {
          success: false,
          message: "Dados incompletos",
          error: "INVALID_DATA",
        },
        { status: 400 },
      );
    }

    // Verificar consentimento
    if (!body.behaviorData.providedData.consent) {
      return NextResponse.json(
        {
          success: false,
          message: "Consentimento necessário para sincronização",
          error: "CONSENT_REQUIRED",
        },
        { status: 403 },
      );
    }

    // Preparar dados para ERP
    const erpData = {
      userId: body.userId,
      classification: body.classification,
      score: body.score,
      inferredLegalType: body.inferredLegalType,
      name: body.behaviorData.providedData.name,
      email: body.behaviorData.providedData.email,
      phone: body.behaviorData.providedData.phone,
      firstVisit: new Date(body.behaviorData.firstVisit).toISOString(),
      lastVisit: new Date(body.behaviorData.lastVisit).toISOString(),
      totalVisits: body.behaviorData.visits.length,
      interactions: body.behaviorData.interactions,
      syncTimestamp: new Date().toISOString(),
    };

    let behaviorEventId: number | undefined;
    let persisted = false;

    if (isMySqlConfigured()) {
      try {
        const result = await executeStatement(
          `
            INSERT INTO lead_behavior_events (
              user_tracking_code,
              classification,
              score,
              probability,
              inferred_legal_type,
              source,
              event_payload
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `,
          [
            body.userId,
            body.classification,
            body.score,
            Math.max(0, Math.min(100, body.score)),
            body.inferredLegalType || null,
            "behavior_sync_api",
            JSON.stringify({
              behaviorData: body.behaviorData,
              classification: body.classification,
              score: body.score,
              inferredLegalType: body.inferredLegalType || null,
              userId: body.userId,
              syncedAt: new Date().toISOString(),
            }),
          ],
        );
        behaviorEventId = Number(result.insertId);
        persisted = true;
      } catch (dbError) {
        console.error(
          "Erro ao persistir evento comportamental no MySQL:",
          dbError,
        );
      }
    } else {
      console.warn(
        "MYSQL_URL não configurado: evento comportamental não foi persistido no SQL.",
      );
    }

    // TODO: Enviar para ERP quando API estiver disponível
    const erpApiUrl = process.env.ERP_API_URL?.trim();
    if (erpApiUrl) {
      try {
        const erpResponse = await fetch(`${erpApiUrl}/leads/behavior`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${process.env.ERP_API_KEY}`,
          },
          body: JSON.stringify(erpData),
        });

        if (erpResponse.ok) {
          const erpResult = await erpResponse.json();
          return NextResponse.json(
            {
              success: true,
              message: "Dados sincronizados com ERP",
              erpId: erpResult.id,
              persisted,
              behaviorEventId,
            } as BehaviorSyncResponse,
            { status: 200 },
          );
        } else {
          console.error("Erro ao sincronizar com ERP:", erpResponse.status);
        }
      } catch (erpError) {
        console.error("Erro ao conectar com ERP:", erpError);
        // Continuar mesmo se ERP falhar (modo degradado)
      }
    }

    // Por enquanto, apenas logar os dados
    console.log("📊 Dados comportamentais recebidos para sync:", {
      userId: body.userId,
      classification: body.classification,
      score: body.score,
    });

    return NextResponse.json(
      {
        success: true,
        message: persisted
          ? "Dados recebidos e persistidos no MySQL."
          : "Dados recebidos (persistência SQL indisponível neste ambiente).",
        persisted,
        behaviorEventId,
      } as BehaviorSyncResponse,
      { status: 200 },
    );
  } catch (error) {
    console.error("❌ ERRO ao sincronizar dados comportamentais:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Erro ao sincronizar dados",
        error:
          error instanceof Error
            ? error.message
            : JSON.stringify(error ?? "Erro desconhecido"),
      },
      { status: 500 },
    );
  }
}
