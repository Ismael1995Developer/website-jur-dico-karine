/** Método e caminho (sem query) da chamada, gravados pelo `middleware.ts` em
 * `/api/painel/*` para o log de acesso por chave de API. O middleware
 * sempre sobrescreve: o valor mandado pelo cliente nunca chega aqui. */
export const REQUEST_METHOD_HEADER = "x-lp-request-method";
export const REQUEST_PATH_HEADER = "x-lp-request-path";
