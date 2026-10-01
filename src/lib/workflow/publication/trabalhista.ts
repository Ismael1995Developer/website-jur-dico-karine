/**
 * Publicação do bundle Trabalhista v1 (Rodada 3D): as quatro definitions da
 * Rodada 3C, sem alteração, + area/name de cada linha (o bundle de código
 * não os carrega). area/name ficam imutáveis após PUBLISHED e não entram no
 * checksum. v2 será código novo — nunca "sincronizar" a v1 publicada.
 */
import type { DbClient } from "@/lib/db-transaction";
import {
  DEFINITION_KEYS,
  TRABALHISTA_BUNDLE,
  validateTrabalhistaBundle,
} from "../templates/trabalhista";
import type { BundlePublication } from "./plan";
import {
  publishWorkflowBundle,
  type PublishBundleOptions,
  type PublishBundleResult,
} from "./publish";

const AREA = "trabalhista";

export const TRABALHISTA_PUBLICATION: BundlePublication = {
  bundle: TRABALHISTA_BUNDLE,
  validate: validateTrabalhistaBundle,
  rows: {
    [DEFINITION_KEYS.TRABALHISTA]: { area: AREA, name: "Caso Trabalhista" },
    [DEFINITION_KEYS.PERICIA]: { area: AREA, name: "Perícia Trabalhista" },
    [DEFINITION_KEYS.RECURSO]: { area: AREA, name: "Recurso Trabalhista" },
    [DEFINITION_KEYS.AUDIENCIA]: { area: AREA, name: "Audiência Trabalhista" },
  },
};

export function publishTrabalhistaBundle(
  db: DbClient,
  options: PublishBundleOptions = {},
): Promise<PublishBundleResult> {
  return publishWorkflowBundle(db, TRABALHISTA_PUBLICATION, options);
}
