/**
 * Os testes escolhem no escolher da barra (ui/pick-menu.ts) como a pessoa: tocam no campo, o menu de feltro abre e
 * tocam na opção. `say` é o que o campo diz ao leitor de tela antes do valor ("Ordenar por", "Nível").
 */
export const pickButton = (root: ParentNode, say: string): HTMLButtonElement | null =>
  root.querySelector<HTMLButtonElement>(`app-pick-menu button[aria-label^="${say}:"]`);

/** O menu que o campo abre (fica montado, escondido, enquanto fechado). */
const menuOf = (button: HTMLButtonElement): HTMLElement => document.getElementById(button.getAttribute('aria-controls')!)!;

/** Abre o menu do campo e espera as opções. */
async function openPick(root: ParentNode, say: string, settle: () => Promise<unknown>): Promise<HTMLElement> {
  const button = pickButton(root, say);
  if (!button) throw new Error(`sem o escolher "${say}"`);
  button.click();
  await settle();
  return menuOf(button);
}

/** Escolhe `value` no campo `say`. */
export async function pick(root: ParentNode, say: string, value: string, settle: () => Promise<unknown>): Promise<void> {
  const menu = await openPick(root, say, settle);
  const option = menu.querySelector<HTMLButtonElement>(`[data-k="${CSS.escape(value)}"]`);
  if (!option) throw new Error(`o escolher "${say}" não tem "${value}"`);
  option.click();
  await settle();
}

/** Os nomes das opções do campo `say`, na ordem do menu (abre e fecha). */
export async function pickLabels(root: ParentNode, say: string, settle: () => Promise<unknown>): Promise<string[]> {
  const menu = await openPick(root, say, settle);
  const labels = [...menu.querySelectorAll('.escolha .nome')].map((n) => n.textContent!.trim());
  // o mesmo campo de novo fecha
  pickButton(root, say)!.click();
  await settle();
  return labels;
}
