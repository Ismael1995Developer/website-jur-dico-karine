"use client";

/**
 * Campo de data brasileiro — sempre DD/MM/AAAA, qualquer que seja o idioma
 * do navegador. `<input type="date">` mostra o formato do sistema
 * operacional (MM/DD/AAAA numa máquina em inglês); aqui o texto é nosso e o
 * VALOR técnico continua "YYYY-MM-DD", então estados, formulários e APIs não
 * mudam.
 *
 * Contrato:
 * - `value`: "YYYY-MM-DD" | "";
 * - `onChange(value)`: o valor técnico quando a data digitada é válida, e ""
 *   quando o campo fica vazio, incompleto ou inválido — um formulário nunca
 *   envia a data ANTIGA de um campo que o usuário está editando.
 *
 * Digitação e colagem seguem `readDateTyping` (src/lib/datas.ts): só dígitos
 * contam ("30092026" → "30/09/2026"), colar "30/09/2026", "30.09.2026" ou
 * "2026-09-30" funciona, e datas inexistentes (31/02) nunca são roladas.
 */

import * as React from "react";
import { CalendarDays } from "lucide-react";
import { formatDateBR, readDateTyping } from "@/lib/datas";
import { cn } from "@/lib/utils";
import { DateCalendar } from "./DateCalendar";

export const BR_DATE_INVALID_MESSAGE =
  "Data inválida: informe uma data que exista, no formato DD/MM/AAAA.";
export const BR_DATE_INCOMPLETE_MESSAGE =
  "Data incompleta: use o formato DD/MM/AAAA.";

type NativeInputProps = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "value" | "defaultValue" | "onChange" | "type"
>;

export interface BrDateInputProps extends NativeInputProps {
  /** "YYYY-MM-DD" ou "". */
  value: string;
  /** Recebe "YYYY-MM-DD" (data válida) ou "" (vazio/incompleto/inválido). */
  onChange: (value: string) => void;
  /** Erro vindo do formulário (ex.: "Informe o vencimento") — prevalece. */
  error?: string;
  /** Classe extra do texto de erro. */
  errorClassName?: string;
  /** Mostra o botão de calendário (popover) dentro do campo. O campo passa
   * a ocupar a largura do contêiner — use em formulários de largura total. */
  withCalendar?: boolean;
}

/** Texto do campo e o valor a avisar ao pai depois de uma digitação/colagem
 * (`emit` null = o valor técnico não mudou, não avisa). */
export function resolveBrDateChange(
  raw: string,
  currentValue: string,
): { text: string; emit: string | null } {
  const typing = readDateTyping(raw);
  return {
    text: typing.text,
    emit: typing.value === currentValue ? null : typing.value,
  };
}

/** Texto a mostrar quando o `value` muda de fora (limpar filtros, carregar
 * um registro). Mantém o que o usuário está digitando se já representa o
 * mesmo valor — senão o "" emitido por uma data incompleta apagaria a
 * digitação no meio. */
export function syncBrDateText(currentText: string, value: string): string {
  return readDateTyping(currentText).value === value
    ? currentText
    : formatDateBR(value, "");
}

/** Mensagem de validação própria do campo: inválida aparece na hora;
 * incompleta só depois de sair do campo (não interrompe a digitação). */
export function brDateOwnError(text: string, touched: boolean): string | null {
  const { state } = readDateTyping(text);
  if (state === "invalid") return BR_DATE_INVALID_MESSAGE;
  if (state === "incomplete" && touched) return BR_DATE_INCOMPLETE_MESSAGE;
  return null;
}

export function BrDateInput({
  value,
  onChange,
  error,
  errorClassName,
  id,
  className,
  placeholder = "DD/MM/AAAA",
  onBlur,
  withCalendar = false,
  disabled,
  readOnly,
  "aria-describedby": describedBy,
  ...rest
}: BrDateInputProps) {
  const generatedId = React.useId();
  const inputId = id ?? `data-${generatedId}`;
  const errorId = `${inputId}-erro`;
  const [text, setText] = React.useState(() => formatDateBR(value, ""));
  const [touched, setTouched] = React.useState(false);

  React.useEffect(() => {
    setText((current) => syncBrDateText(current, value));
  }, [value]);

  const message = error ?? brDateOwnError(text, touched);

  const input = (
    <input
      {...rest}
      id={inputId}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder={placeholder}
      value={text}
      disabled={disabled}
      readOnly={readOnly}
      aria-invalid={message ? true : undefined}
      aria-describedby={
        [describedBy, message ? errorId : null].filter(Boolean).join(" ") ||
        undefined
      }
      onChange={(event) => {
        const next = resolveBrDateChange(event.target.value, value);
        setText(next.text);
        if (next.emit !== null) onChange(next.emit);
      }}
      onBlur={(event) => {
        setTouched(true);
        onBlur?.(event);
      }}
      className={cn(
        className,
        withCalendar && "pr-10",
        message && "border-red-500 focus:border-red-500 focus:ring-red-500/25",
      )}
    />
  );

  const errorText = message && (
    <span
      id={errorId}
      aria-live="polite"
      className={cn("block text-xs text-red-600", errorClassName)}
    >
      {message}
    </span>
  );

  if (!withCalendar) {
    return (
      <>
        {input}
        {errorText}
      </>
    );
  }

  return (
    <CalendarField
      value={value}
      disabled={disabled || readOnly}
      onPick={(picked) => {
        setText(formatDateBR(picked, ""));
        setTouched(false);
        if (picked !== value) onChange(picked);
      }}
      inputId={inputId}
    >
      {input}
      {errorText}
    </CalendarField>
  );
}

/** Contêiner do campo com o botão e o popover do calendário. */
function CalendarField({
  value,
  disabled,
  onPick,
  inputId,
  children,
}: {
  value: string;
  disabled?: boolean;
  onPick: (value: string) => void;
  inputId: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const popoverId = `${inputId}-calendario`;

  React.useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  function pick(next: string) {
    onPick(next);
    setOpen(false);
    buttonRef.current?.focus();
  }

  return (
    <div ref={rootRef} className="relative w-full">
      <div className="relative">
        {React.Children.toArray(children)[0]}
        <button
          ref={buttonRef}
          type="button"
          disabled={disabled}
          aria-label="Abrir calendário"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? popoverId : undefined}
          onClick={() => setOpen((o) => !o)}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-lg text-gray-400 hover:text-primary-dark focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <CalendarDays className="h-4 w-4" />
        </button>
      </div>
      {React.Children.toArray(children).slice(1)}
      {open && (
        <div
          id={popoverId}
          role="dialog"
          aria-label="Escolher data"
          className="absolute left-0 top-full z-50 mt-1 rounded-xl border border-gray-200 bg-white shadow-lg"
        >
          <DateCalendar
            value={value}
            autoFocus
            onSelect={pick}
            onClear={() => pick("")}
          />
        </div>
      )}
    </div>
  );
}

export default BrDateInput;
