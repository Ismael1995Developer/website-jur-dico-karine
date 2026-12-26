/**
 * Máscara de telefone brasileiro enquanto a pessoa digita:
 * "(54) 9999-9999" (fixo, 10 dígitos) ou "(54) 99999-9999" (celular, 11).
 * Aceita colar com +55 na frente (o DDI é descartado).
 */
export function formatarTelefone(valor: string): string {
  let d = valor.replace(/\D/g, "");
  if (d.length > 11 && d.startsWith("55")) d = d.slice(2);
  d = d.slice(0, 11);

  if (d.length === 0) return "";
  if (d.length <= 2) return `(${d}`;
  const ddd = d.slice(0, 2);
  const resto = d.slice(2);
  if (resto.length <= 4) return `(${ddd}) ${resto}`;
  const corte = d.length === 11 ? 5 : 4;
  return `(${ddd}) ${resto.slice(0, corte)}-${resto.slice(corte)}`;
}

/** Só os dígitos (DDD + número), como a API espera. */
export function digitosTelefone(valor: string): string {
  return formatarTelefone(valor).replace(/\D/g, "");
}

/** Telefone completo: DDD + 8 ou 9 dígitos. */
export function telefoneValido(valor: string): boolean {
  const n = digitosTelefone(valor).length;
  return n === 10 || n === 11;
}
