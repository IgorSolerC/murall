/**
 * Nos testes: na folha Customizar já aberta pelo menu da pasta (ui/folder-sheet.ts), escolhe a cor pelo nome e salva.
 * Os murais com pastas (Anotações, Wishlist, galeria de pixel arts) usam o mesmo, para o teste provar que o
 * Customizar… do menu abre a folha de verdade, e não só que o item está lá. `settle`: o jeito de cada teste de esperar a tela;
 * `root`: a página do teste (a folha mora nela), para não pegar a de outra página ainda montada.
 */
export async function customizeColor(root: ParentNode, color: string, settle: () => Promise<void>): Promise<void> {
  const sheet = root.querySelector<HTMLDialogElement>('dialog.pasta-custom');
  expect(sheet?.open).withContext('a folha Customizar abriu').toBeTrue();
  sheet!.querySelector<HTMLButtonElement>('.prop[data-prop="cor"]')!.click();
  await settle();
  Array.from(sheet!.querySelectorAll<HTMLInputElement>('input[name="pasta-cor"]'))
    .find((i) => i.getAttribute('aria-label') === color)!
    .click();
  await settle();
  sheet!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
  await settle();
  expect(sheet!.open).withContext('a folha fechou ao salvar').toBeFalse();
}
