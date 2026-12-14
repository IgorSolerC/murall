import { EditorState } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';

/**
 * Medir a página depois de ela se desenhar (o tamanho do balão da Fala, a altura do risco da citação: o que só a
 * página sabe, porque a linha comprida quebra). A medida roda no quadro seguinte (requestAnimationFrame) ou, se ele não
 * vier (a aba em segundo plano, a janela coberta: o navegador para os quadros), num setTimeout logo depois, o que vier
 * antes. Mede de novo quando o texto muda, quando a largura da folha muda e quando a medida mudou o desenho (`mede`
 * devolve true: a medida seguinte confere o desenho novo). Nunca no meio de uma composição do teclado.
 *
 * Devolve o que a vista de um plugin do ProseMirror pede (`update` e `destroy`).
 */
export function medirDepois(view: EditorView, mede: () => boolean): { update: (v: EditorView, antes: EditorState) => void; destroy: () => void } {
  let quadro = 0;
  let reserva = 0;
  let morto = false;
  const roda = (): void => {
    cancelAnimationFrame(quadro);
    clearTimeout(reserva);
    quadro = reserva = 0;
    if (morto || view.isDestroyed) return;
    // no meio de uma composição (o teclado do japonês), a linha fica como está: mede depois dela
    if (view.composing) {
      reserva = window.setTimeout(roda, 150);
      return;
    }
    if (mede()) agenda();
  };
  const agenda = (): void => {
    if (morto || quadro || reserva) return;
    quadro = requestAnimationFrame(roda);
    reserva = window.setTimeout(roda, 100);
  };
  agenda();
  const largura = new ResizeObserver(agenda);
  largura.observe(view.dom);
  return {
    update: (v, antes) => {
      if (v.state.doc !== antes.doc) agenda();
    },
    destroy: () => {
      morto = true;
      cancelAnimationFrame(quadro);
      clearTimeout(reserva);
      largura.disconnect();
    },
  };
}
