/**
 * Resumo público das avaliações da Dra. Karine Paulino no Google.
 *
 * Atualização manual: confira a nota e o total no Perfil da Empresa no Google
 * e ajuste os valores abaixo. Nada aqui é buscado automaticamente.
 *
 * Adequação ao Provimento 205/2021 da OAB e ao CED (art. 42, IV): o site mostra
 * só a nota, o total e um link para o perfil. Não publique textos de
 * depoimentos, nomes de clientes nem resultados de casos.
 *
 * Também não gere JSON-LD (AggregateRating/Review) com estes números.
 */
export const AVALIACOES_GOOGLE = {
  /** Nota média exibida no Perfil da Empresa no Google (0 a 5). */
  nota: 4.9,
  /** Total de avaliações públicas no Google. */
  total: 18,
  /** Link de compartilhamento do Perfil da Empresa no Google. */
  perfilUrl: "https://share.google/VsKQZzd21Jnb7WeFj",
} as const;

/** Nota no formato brasileiro, com uma casa decimal (ex.: "4,9"). */
export function formatarNota(nota: number): string {
  return nota.toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}
