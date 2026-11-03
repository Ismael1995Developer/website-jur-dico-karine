import fs from "node:fs";
import path from "node:path";
import { env } from "./env";
import { logger } from "./logger";
import { isTenantSessionId } from "./session-id";
import { WaSession } from "./session";
import type { SessionState } from "./types";

/** Registro de sessões (uma por escritório). Cria sob demanda. */
export class SessionManager {
  private sessions = new Map<string, WaSession>();

  isAllowed(id: string): boolean {
    return isTenantSessionId(id) || env.allowedSessions.includes(id);
  }

  get(id: string): WaSession {
    let session = this.sessions.get(id);
    if (!session) {
      session = new WaSession(id, env.sessionsDir);
      this.sessions.set(id, session);
    }
    return session;
  }

  /** Pastas de sessão já pareadas e com id permitido. */
  private persistedIds(): string[] {
    if (!fs.existsSync(env.sessionsDir)) return [];
    return fs
      .readdirSync(env.sessionsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && this.isAllowed(entry.name))
      .map((entry) => entry.name);
  }

  states(): SessionState[] {
    const ids = new Set<string>([
      ...env.allowedSessions,
      ...this.sessions.keys(),
      ...this.persistedIds(),
    ]);
    return [...ids]
      .filter((id) => this.isAllowed(id))
      .map((id) => this.get(id).state());
  }

  /**
   * Retoma automaticamente as sessões que já têm credenciais salvas — importante
   * após um restart do container para não exigir novo QR.
   */
  async resume(): Promise<void> {
    const ids = new Set<string>([
      ...env.allowedSessions,
      ...this.persistedIds(),
    ]);
    for (const id of ids) {
      if (!this.isAllowed(id)) continue;
      const credsPath = path.join(env.sessionsDir, id, "creds.json");
      if (!fs.existsSync(credsPath)) continue;
      logger.info({ session: id }, "retomando sessão persistida");
      try {
        await this.get(id).start();
      } catch (err) {
        logger.error({ session: id, err }, "falha ao retomar sessão");
      }
    }
  }

  /**
   * Solta sockets, timers e listeners de todas as sessões vivas. Chamado no
   * SIGTERM/SIGINT (o Watchtower recria o container a cada deploy) — sem isso um
   * timer de reconexão podia disparar durante o desligamento.
   */
  shutdown(): void {
    for (const session of this.sessions.values()) session.shutdown();
  }
}
