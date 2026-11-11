/**
 * Área/pipeline escolhidos no painel — lembrados ao navegar (Ações,
 * Processos, CRM). Guardados pela KEY do pipeline (estável entre ambientes)
 * em localStorage + cookie, no mesmo padrão da sidebar (PanelShell). Só
 * conveniência do navegador: falha de storage nunca quebra a tela.
 */

const PIPELINE_KEY = "painel_pipeline";
const AREA_KEY = "painel_area";
/** Valor especial: "Todas as áreas" (visão lista). */
export const ALL_PIPELINES = "__TODAS__";

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie
    .split("; ")
    .find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

function write(name: string, value: string) {
  try {
    localStorage.setItem(name, value);
  } catch {
    /* storage bloqueado: segue só com o cookie */
  }
  try {
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; samesite=lax`;
  } catch {
    /* sem cookie: nada a fazer */
  }
}

function read(name: string): string | null {
  try {
    const stored = localStorage.getItem(name);
    if (stored) return stored;
  } catch {
    /* storage bloqueado */
  }
  return readCookie(name);
}

export const readPreferredPipelineKey = () => read(PIPELINE_KEY);
export const savePreferredPipelineKey = (key: string) =>
  write(PIPELINE_KEY, key);
/** Área (slug) escolhida — compartilhada entre Ações, Processos e CRM. */
export const readPreferredArea = () => read(AREA_KEY);
export const savePreferredArea = (area: string) => write(AREA_KEY, area);
