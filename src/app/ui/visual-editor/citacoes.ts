import { Node as PMNode } from 'prosemirror-model';
import { Plugin, PluginKey } from 'prosemirror-state';
import { Decoration, DecorationSet, EditorView } from 'prosemirror-view';
import { domDasLinhas } from './decoracoes-rapidas';
import { medirDepois } from './medida';
import { pilhaCartao } from '../../core/rich-doc';
import { schema } from './schema';

/**
 * A citação de várias linhas seguidas tem um risco só, como na leitura (ui/_formatado.scss, `citacao`: o risco a lápis
 * ondulado, esticado na altura do bloco inteiro). No Visual, cada linha é um nó: a primeira desenha o risco da altura
 * de todas (medida depois de a página se desenhar, porque a linha comprida quebra) e as outras não desenham o delas.
 * Até a medida chegar, cada linha tem o seu, emendados (ver visual-editor.scss).
 */

const CITACAO = schema.nodes['citacao'];

interface Estado {
  /** A altura de cada bloco de citação, pela posição da primeira linha. */
  altos: ReadonlyMap<number, number>;
  deco: DecorationSet;
}

const CHAVE = new PluginKey<Estado>('vis-citacoes');

/** As linhas de cada bloco de duas ou mais citações seguidas (do mesmo recuo e no mesmo card), pela posição. */
function blocos(doc: PMNode): number[][] {
  const out: number[][] = [];
  let atual: number[] = [];
  let antes: PMNode | null = null;
  doc.forEach((n, pos) => {
    const junto = n.type === CITACAO && antes?.type === CITACAO && antes.attrs['recuo'] === n.attrs['recuo'] && pilhaCartao(antes.attrs).join(',') === pilhaCartao(n.attrs).join(',');
    if (!junto) {
      if (atual.length > 1) out.push(atual);
      atual = [];
    }
    if (n.type === CITACAO) atual.push(pos);
    antes = n;
  });
  if (atual.length > 1) out.push(atual);
  return out;
}

function desenhar(doc: PMNode, altos: ReadonlyMap<number, number>): DecorationSet {
  const decos: Decoration[] = [];
  for (const linhas of blocos(doc)) {
    const alto = altos.get(linhas[0]);
    if (!alto) continue;
    linhas.forEach((pos, i) => {
      const fim = pos + doc.nodeAt(pos)!.nodeSize;
      decos.push(Decoration.node(pos, fim, i ? { class: 'vis-citacao-junto' } : { class: 'vis-citacao-risco', style: `--citacao-alto: ${alto}px` }));
    });
  }
  return decos.length ? DecorationSet.create(doc, decos) : DecorationSet.empty;
}

/** A altura de cada bloco na página: do alto da primeira linha ao pé da última. */
function medir(view: EditorView): Map<number, number> {
  const altos = new Map<number, number>();
  if (!view.dom.isConnected) return altos;
  const dom = domDasLinhas(view);
  for (const linhas of blocos(view.state.doc)) {
    const a = dom(linhas[0]);
    const z = dom(linhas[linhas.length - 1]);
    if (!(a instanceof HTMLElement) || !(z instanceof HTMLElement)) continue;
    // na unidade do layout (1/64 de pixel), como a altura do bloco da leitura
    const alto = Math.round((z.getBoundingClientRect().bottom - a.getBoundingClientRect().top) * 64) / 64;
    if (alto > 0) altos.set(linhas[0], alto);
  }
  return altos;
}

/** O plugin do risco da citação (ver o comentário do arquivo). */
export function citacoes(): Plugin<Estado> {
  return new Plugin<Estado>({
    key: CHAVE,
    state: {
      init: (_c, state) => ({ altos: new Map(), deco: desenhar(state.doc, new Map()) }),
      apply: (tr, velho) => {
        const medidas = tr.getMeta(CHAVE) as ReadonlyMap<number, number> | undefined;
        if (medidas) return { altos: medidas, deco: desenhar(tr.doc, medidas) };
        if (!tr.docChanged) return velho;
        const altos = new Map<number, number>();
        for (const [pos, px] of velho.altos) altos.set(tr.mapping.map(pos, 1), px);
        return { altos, deco: desenhar(tr.doc, altos) };
      },
    },
    props: { decorations: (state) => CHAVE.getState(state)?.deco },
    view: (view) =>
      medirDepois(view, () => {
        const altos = medir(view);
        const velhos = CHAVE.getState(view.state)?.altos ?? new Map<number, number>();
        if (altos.size === velhos.size && [...altos].every(([p, px]) => velhos.get(p) === px)) return false;
        view.dispatch(view.state.tr.setMeta(CHAVE, altos).setMeta('addToHistory', false));
        return true;
      }),
  });
}
