/**
 * O cartão do mural vazio no padrão (ui/empty-state.ts, PLANO-VAZIOS.md): quem mostra um mural vazio confere, num
 * teste, que o cartão é a peça e não um desenho à mão. O título à caneta, o texto em Barlow, os botões na voz do pé
 * da leitura (um principal no fundo leve da tinta, os outros quietos), nada de pincel, Kalam ou botão amarelo.
 */
export function expectVazioPadrao(host: ParentNode, tom: 'comeco' | 'nada' | 'feito' = 'comeco'): HTMLElement {
  const peca = host instanceof HTMLElement && host.matches('app-empty-state') ? host : host.querySelector<HTMLElement>('app-empty-state')!;
  expect(peca).withContext('o cartão é a peça app-empty-state').not.toBeNull();
  expect(peca.dataset['tom']).toBe(tom);
  const cartao = peca.querySelector<HTMLElement>('.vazio-cartao')!;
  const css = getComputedStyle(cartao);
  expect(css.borderRadius).withContext('o canto das cartolinas').toBe('14px');
  expect(cartao.getAttribute('aria-labelledby')).toBe(peca.querySelector('h2')!.id);
  expect(peca.querySelectorAll('app-pin').length).withContext('uma tachinha só').toBe(1);
  expect(getComputedStyle(peca.querySelector('h2')!).fontFamily).toContain('Caveat');
  const texto = peca.querySelector<HTMLElement>('.vazio-texto')!;
  if (texto.childElementCount) expect(getComputedStyle(texto).fontFamily).toContain('Barlow');
  for (const el of peca.querySelectorAll<HTMLElement>('.vazio-cartao *')) {
    const f = getComputedStyle(el).fontFamily;
    expect(f).withContext('nada de pincel: ' + el.textContent?.trim()).not.toContain('Permanent Marker');
    expect(f).withContext('nada de Kalam: ' + el.textContent?.trim()).not.toContain('Kalam');
  }
  const botoes = [...peca.querySelectorAll<HTMLElement>('.vazio-acoes :is(button, a)')].filter((b) => !b.closest('.vazio-campo'));
  expect(botoes.filter((b) => b.classList.contains('principal')).length).withContext('no máximo um principal').toBeLessThanOrEqual(1);
  for (const b of botoes) {
    const bc = getComputedStyle(b);
    expect(bc.textTransform).withContext('a voz do pé: ' + b.textContent?.trim()).toBe('uppercase');
    expect(bc.fontFamily).toContain('Barlow Condensed');
    expect(bc.borderRadius).toBe('8px');
    expect(bc.color).withContext('nunca o amarelo').toBe(getComputedStyle(cartao).color);
    if (b.classList.contains('principal')) expect(bc.backgroundColor).withContext('o fundo leve da tinta').not.toBe('rgba(0, 0, 0, 0)');
    else expect(Number(bc.opacity)).withContext('os outros, quietos').toBeLessThan(1);
  }
  return peca;
}
