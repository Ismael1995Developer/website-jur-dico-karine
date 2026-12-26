import type { ReactNode } from "react";

/**
 * Peças visuais comuns dos formulários públicos (contato e agendamento):
 * rótulo, dica, mensagem de erro e classes dos campos. Campos com 16px de
 * fonte (evita o zoom automático do iOS) e 48px de altura (toque confortável).
 */
export const CLASSE_CAMPO =
  "block w-full min-h-[48px] rounded-lg border border-gray-300 bg-white px-4 py-3 text-base text-gray-900 placeholder:text-gray-500 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 aria-[invalid=true]:border-red-600";

export function Campo({
  id,
  rotulo,
  opcional = false,
  dica,
  erro,
  children,
}: {
  id: string;
  rotulo: string;
  opcional?: boolean;
  dica?: string;
  erro?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 block text-sm font-semibold text-gray-900"
      >
        {rotulo}
        {opcional && (
          <span className="ml-1 font-normal text-gray-600">(opcional)</span>
        )}
      </label>
      {children}
      {dica && !erro && (
        <span id={`${id}-dica`} className="mt-1.5 block text-sm text-gray-600">
          {dica}
        </span>
      )}
      {erro && (
        <span
          id={`${id}-erro`}
          role="alert"
          className="mt-1.5 block text-sm font-medium text-red-700"
        >
          {erro}
        </span>
      )}
    </div>
  );
}
