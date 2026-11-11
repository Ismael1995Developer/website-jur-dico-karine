/**
 * Aviso entre abas do painel: "dados mudaram" (ação movida/criada, triagem
 * de publicação, sincronização). O Dashboard aberto em outra aba recarrega
 * os indicadores sem polling. Só no navegador; sem BroadcastChannel (ou em
 * erro), nada acontece — o foco da janela continua recarregando.
 */

const CHANNEL = "painel-dados";

export function notifyDataChanged(source: string): void {
  try {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(CHANNEL);
    channel.postMessage({ source, at: Date.now() });
    channel.close();
  } catch {
    /* sem canal: o foco da janela recarrega */
  }
}

/** Inscreve `callback`; devolve a função que cancela. */
export function onDataChanged(callback: () => void): () => void {
  try {
    if (typeof BroadcastChannel === "undefined") return () => {};
    const channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = () => callback();
    return () => channel.close();
  } catch {
    return () => {};
  }
}
