import { DestroyRef, ElementRef, afterEveryRender, afterNextRender, inject } from '@angular/core';

/**
 * A peça ocupa linhas inteiras do texto (nasceu com a pauta, que saiu em 08/dez; o ritmo ficou): a altura do host
 * (o que `selector` mede, mais o respiro de cima e de baixo) sobe até a linha seguinte, e o texto de baixo continua
 * no passo das linhas. Chame no construtor do componente. Com `off` dizendo que sim, a peça está fora de um
 * texto e fica do tamanho dela.
 *
 * Com `fill`, o que sobra até a linha não fica vazio embaixo da peça: vai para dentro dela, na
 * propriedade `--pauta-folga` do host (em px), que a peça soma onde quiser crescer. Assim o vão até o
 * que vem depois é sempre o mesmo, seja qual for a altura da peça (o card que cresce ao responder
 * não deixa o vão menor que o do vizinho).
 */
export function snapToLines(selector: string, off?: () => boolean, fill = false): void {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const destroy = inject(DestroyRef);
  // nos primeiros instantes, a conta depois de cada desenho, antes da pintura: o que a peça mostra chega num desenho
  // seguinte do mesmo quadro (as palavras do Dicionário), e a primeira conta, cedo demais, deixava um quadro com a
  // peça passando da altura e o texto de baixo pulando uma linha depois
  let settle: (() => void) | null = null;
  const settling = afterEveryRender(() => settle?.());
  const stopSettling = setTimeout(() => settling.destroy(), 1500);
  destroy.onDestroy(() => {
    clearTimeout(stopSettling);
    settling.destroy();
  });
  afterNextRender(() => {
    const piece = host.querySelector<HTMLElement>(selector);
    if (!piece || typeof ResizeObserver === 'undefined') return;
    let frame = 0;
    // a folga que já está dentro da peça, e a altura dela com a folga (do observador: sem o
    // arredondamento do offsetHeight, que faria a folga ir e voltar)
    let folga = 0;
    let measured = 0;
    const setFolga = (px: number) => {
      if (px === folga) return;
      folga = px;
      if (px) host.style.setProperty('--pauta-folga', `${px}px`);
      else host.style.removeProperty('--pauta-folga');
    };
    const fit = () => {
      frame = 0;
      if (off?.()) {
        setFolga(0);
        return;
      }
      const cs = getComputedStyle(host);
      const line = parseFloat(cs.lineHeight);
      if (!line) return;
      const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
      if (fill) {
        // a peça sem a folga: o que ela pede de verdade
        const total = (measured || piece.offsetHeight) - folga + pad;
        const lines = Math.ceil((total - 1) / line) * line;
        const h = `${lines}px`;
        if (host.style.minHeight !== h) host.style.minHeight = h;
        // centésimos bastam, e não deixam a conta de ponto flutuante mexer na folga à toa
        setFolga(Math.max(0, Math.round((lines - total) * 100) / 100));
        // a peça que passou da linha por uns décimos (a folga é zero) os desconta na margem
        const over = total - lines;
        const margin = over > 0 ? `${-over}px` : '';
        if (piece.style.marginBottom !== margin) piece.style.marginBottom = margin;
        return;
      }
      const total = piece.offsetHeight + pad;
      // a folga de um pixel: a peça medida da altura do tamanho dá uns décimos a mais nas contas, e
      // não pode subir uma linha inteira por isso
      const lines = Math.ceil((total - 1) / line) * line;
      const h = `${lines}px`;
      if (host.style.minHeight !== h) host.style.minHeight = h;
      // ... e esses décimos não empurram o texto de baixo para fora da pauta: a margem os desconta (com
      // o meio pixel do arredondamento do offsetHeight; se sobrar, o min-height completa a altura certa)
      const over = total + 0.5 - lines;
      const margin = over > 0 ? `${-over}px` : '';
      if (piece.style.marginBottom !== margin) piece.style.marginBottom = margin;
    };
    // no quadro seguinte, e não dentro do aviso do observador (mudar a altura ali faz um laço: o navegador acusa
    // "ResizeObserver loop" a quem olha a peça de mais longe)
    const ro = new ResizeObserver((entries) => {
      const box = entries[entries.length - 1]?.borderBoxSize?.[0];
      if (box) measured = box.blockSize;
      if (!frame) frame = requestAnimationFrame(fit);
    });
    ro.observe(piece);
    // A primeira vez na hora, antes da pintura (aqui, logo depois do primeiro desenho): a peça já aparece na altura
    // das linhas, sem um quadro na altura dela e o texto de baixo pulando uns pixels depois (pedido do dono em
    // 09/dez: "nunca chacoalhar a tela sozinha")
    fit();
    if (!fill) settle = fit;
    destroy.onDestroy(() => {
      ro.disconnect();
      cancelAnimationFrame(frame);
    });
  });
}
