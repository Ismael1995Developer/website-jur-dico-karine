/**
 * Mensagem de retorno (erro/sucesso) das telas de recorrência.
 *
 * Erro usa a paleta `rose` (mesmo padrão de ProcessoDetail), não `red`: o
 * globals.css força texto branco em qualquer elemento cuja classe contenha
 * `bg-red-` — inclusive os tons claros — e nos descendentes dele (regra para
 * botões de fundo vermelho escuro), o que deixava o erro ilegível.
 */
export function FeedbackMessage({
  tone,
  children,
  className = "",
}: {
  tone: "error" | "success";
  children: React.ReactNode;
  className?: string;
}) {
  const error = tone === "error";
  return (
    <p
      role={error ? "alert" : "status"}
      className={`rounded-lg border px-3 py-2 text-sm ${
        error
          ? "border-rose-200 bg-rose-50 text-rose-800"
          : "border-emerald-200 bg-emerald-50 text-emerald-800"
      } ${className}`}
    >
      {children}
    </p>
  );
}
