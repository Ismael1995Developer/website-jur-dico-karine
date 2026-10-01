/**
 * ConfirmDialog é compartilhado (recorrências da F3 e o ImportWizard via
 * `useConfirmDialog`). Marcação conferida com `renderToStaticMarkup` (o
 * projeto não tem DOM de teste); foco inicial, Esc, cancelar e confirmar no
 * fluxo real do ImportWizard foram conferidos no navegador (F3-H).
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "./ConfirmDialog";

/** Mesma configuração que o ImportWizard passa em "Reverter importação". */
const importWizardRevert = {
  title: "Reverter importação",
  message:
    "Isso remove os registros CRIADOS por este lote (nunca desfaz atualizações), quando ainda for seguro — " +
    "registros que já ganharam vínculos depois não são removidos. Deseja continuar?",
  variant: "danger" as const,
  confirmText: "Reverter",
};

const render = (props: Partial<Parameters<typeof ConfirmDialog>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(ConfirmDialog, {
      isOpen: true,
      onClose: vi.fn(),
      onConfirm: vi.fn(),
      ...importWizardRevert,
      ...props,
    }),
  );

describe("ConfirmDialog — contrato compartilhado (ImportWizard + recorrências)", () => {
  it("fechado não renderiza nada", () => {
    expect(render({ isOpen: false })).toBe("");
  });

  it("aberto: diálogo modal rotulado pelo título e descrito pela mensagem", () => {
    const html = render();
    expect(html).toMatch(/role="dialog"/);
    expect(html).toMatch(/aria-modal="true"/);
    const labelledBy = html.match(/aria-labelledby="([^"]+)"/)?.[1];
    const describedBy = html.match(/aria-describedby="([^"]+)"/)?.[1];
    expect(html).toContain(`<h3 id="${labelledBy}"`);
    expect(html).toContain(`<p id="${describedBy}"`);
    expect(labelledBy).not.toBe(describedBy);
  });

  it("ImportWizard: título, mensagem e botões do 'Reverter importação' aparecem", () => {
    const html = render();
    expect(html).toContain("Reverter importação");
    expect(html).toContain("Deseja continuar?");
    expect(html).toMatch(/<button[^>]*>Reverter<\/button>/);
    // texto de cancelar padrão preservado (ImportWizard não passa cancelText)
    expect(html).toMatch(/<button[^>]*>Cancelar<\/button>/);
    // variante danger mantém o botão de perigo
    expect(html).toMatch(/<button[^>]*bg-danger[^>]*>Reverter/);
  });

  it("quebras de linha da mensagem viram linhas (recorrências); texto sem quebra fica igual", () => {
    expect(render({ message: "Linha 1\nLinha 2" })).toMatch(
      /whitespace-pre-line[^>]*>Linha 1\nLinha 2<\/p>/,
    );
  });

  it("processando: confirmar e cancelar ficam desabilitados (Esc também é ignorado)", () => {
    const html = render({ loading: true });
    const buttons = html.match(/<button[^>]*>/g) ?? [];
    expect(buttons).toHaveLength(2);
    for (const button of buttons) expect(button).toMatch(/disabled=""/);
  });

  it("overlay e ícone são decorativos para leitores de tela", () => {
    const html = render();
    expect(html).toMatch(/<div aria-hidden="true" class="fixed inset-0/);
  });
});
