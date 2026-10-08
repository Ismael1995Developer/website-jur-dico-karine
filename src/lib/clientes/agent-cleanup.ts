/**
 * Chave de agente arquivando o PRÓPRIO cadastro de cliente feito por engano.
 *
 * Só vale quando a regra normal (permissão + escopo) nega, e só para
 * arquivar (`isActive: false`) — o agente nunca exclui cliente. Libera
 * quando: quem chama é um usuário de IA autenticado por chave de API, foi
 * ele quem criou o cliente e o cliente não tem nenhum vínculo (processo,
 * lançamento, acordo, ação, documento, atendimento, caso).
 */

import type { CurrentUser } from "@/lib/auth";
import type { ClientDTO } from "./types";
import { countClientDependents } from "./client-repository";

export async function canAgentUndoOwnClient(
  user: Pick<CurrentUser, "id" | "kind" | "via">,
  client: Pick<ClientDTO, "id" | "createdById">,
  tenantId: string,
): Promise<boolean> {
  if (user.kind !== "AI" || user.via !== "api-key") return false;
  if (client.createdById !== user.id) return false;
  return (await countClientDependents(client.id, tenantId)) === 0;
}
