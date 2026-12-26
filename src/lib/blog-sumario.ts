import { slugify } from "@/lib/blog";

export interface ItemSumario {
  id: string;
  texto: string;
}

/** Tira a marcação inline de um título markdown ("**Texto** [link](x)" → "Texto link"). */
export function textoDoTitulo(markdown: string): string {
  return markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Id (âncora) de um subtítulo: o mesmo no sumário e no <h2> renderizado. */
export function idDoTitulo(texto: string): string {
  return slugify(textoDoTitulo(texto)) || "secao";
}

/**
 * Sumário do artigo: os subtítulos de nível 2 ("## ", e "# " que a página
 * rebaixa para <h2>), fora de blocos de código. Ids repetidos ganham sufixo,
 * na mesma ordem em que o <h2> é renderizado (ver `contadorDeIds`).
 */
export function extrairSumario(markdown: string): ItemSumario[] {
  const itens: ItemSumario[] = [];
  const proximoId = contadorDeIds();
  let emCodigo = false;

  for (const linha of markdown.split("\n")) {
    if (/^\s*(```|~~~)/.test(linha)) {
      emCodigo = !emCodigo;
      continue;
    }
    if (emCodigo) continue;
    const m = /^#{1,2}\s+(.+?)\s*#*\s*$/.exec(linha);
    if (!m) continue;
    const texto = textoDoTitulo(m[1]);
    if (!texto) continue;
    itens.push({ id: proximoId(texto), texto });
  }
  return itens;
}

/** Gera ids únicos em sequência ("prazo", "prazo-2", ...). */
export function contadorDeIds(): (texto: string) => string {
  const vistos = new Map<string, number>();
  return (texto: string) => {
    const base = idDoTitulo(texto);
    const n = (vistos.get(base) ?? 0) + 1;
    vistos.set(base, n);
    return n === 1 ? base : `${base}-${n}`;
  };
}
