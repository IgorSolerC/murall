/**
 * O alto do papel solto à vista, ao abrir: o foco vai a um campo do meio dele, e o navegador rola só até o campo; no
 * celular, o começo do papel (o que ele diz) ficava por baixo da barra de cima. Rola só nesse caso, até o alto dele ficar
 * logo abaixo da barra (o `scroll-margin-top` de `papel-solto`); o resto da leitura não se mexe.
 */
export function altoAVista(papel: HTMLElement | null): void {
  const corpo = papel?.closest<HTMLElement>('.body');
  if (!papel || !corpo) return;
  const margem = parseFloat(getComputedStyle(papel).scrollMarginTop) || 0;
  if (papel.getBoundingClientRect().top < corpo.getBoundingClientRect().top + margem) papel.scrollIntoView({ block: 'start' });
}
