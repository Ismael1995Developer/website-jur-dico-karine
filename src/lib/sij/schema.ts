/**
 * Schema defensivo da resposta de GET /api/public/cases. O Swagger do SIJ não
 * documenta o item (`publicCaseItemDTO`); os campos abaixo foram observados
 * na resposta real (docs/integrations/sij.md). Só `id`, `numeroProcesso` e
 * `dataDisponibilizacao` são indispensáveis — o resto é opcional para que um
 * campo novo/ausente não derrube o lote.
 */

import { z } from "zod";

const optionalText = z.string().nullish();

const oabSchema = z
  .object({
    principal: z
      .object({ ufOab: optionalText, numeroOab: optionalText })
      .partial()
      .nullish(),
  })
  .partial()
  .nullish();

const personSchema = z
  .object({ nome: optionalText, tipo: optionalText, inscricoesOab: oabSchema })
  .partial()
  .loose();

export const sijCaseItemSchema = z
  .object({
    id: z.string().min(1),
    numeroProcesso: z.string().min(1),
    numeroProcessoComMascara: optionalText,
    dataDisponibilizacao: z.string().regex(/^\d{4}-\d{2}-\d{2}/),
    meio: optionalText,
    meioCompleto: optionalText,
    nomeClasse: optionalText,
    nomeOrgao: optionalText,
    siglaTribunal: optionalText,
    texto: optionalText,
    tipoComunicacao: optionalText,
    tipoDocumento: optionalText,
    link: optionalText,
    visualizado: z.boolean().nullish(),
    advogados: z.array(personSchema).nullish(),
    advogadosDestinatarios: z.array(personSchema).nullish(),
    destinatarios: z.array(personSchema).nullish(),
    partes: z.array(personSchema).nullish(),
    envolvidos: z.array(personSchema).nullish(),
  })
  .loose();

export type SijCaseItem = z.infer<typeof sijCaseItemSchema>;

/** Envelope: os itens ficam como `unknown` e são validados um a um. */
export const sijCasesResponseSchema = z.object({
  officeName: z.string().nullish(),
  pagination: z.object({
    page: z.number(),
    pageSize: z.number(),
    total: z.number(),
    hasMore: z.boolean(),
  }),
  cases: z.array(z.unknown()),
});

export type SijCasesResponse = z.infer<typeof sijCasesResponseSchema>;
