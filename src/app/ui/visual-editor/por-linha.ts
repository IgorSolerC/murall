import { Node as PMNode } from 'prosemirror-model';
import { Plugin } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';

/**
 * Decorações que cada linha de cima do texto (cada nó do doc) tira de si mesma, sem olhar as outras: `marca` diz as
 * de uma linha. Só se refazem quando o texto muda, e só nas linhas que a mudança tocou (a nota de milhares de linhas
 * não é relida a cada letra). Ver `emBranco` (visual-editor.ts) e `eloFim` (links.ts).
 */
export function porLinha(marca: (linha: PMNode, pos: number) => Decoration[]): Plugin<DecorationSet> {
  /** As decorações das linhas que começam de `de` até antes de `ate`. */
  const marcaDe = (doc: PMNode, de: number, ate: number) => {
    const d: Decoration[] = [];
    let pos = de;
    for (let i = doc.resolve(de).index(0); i < doc.childCount && pos < ate; i++) {
      const linha = doc.child(i);
      d.push(...marca(linha, pos));
      pos += linha.nodeSize;
    }
    return d;
  };
  return new Plugin<DecorationSet>({
    state: {
      init: (_, state) => DecorationSet.create(state.doc, marcaDe(state.doc, 0, state.doc.content.size)),
      apply: (tr, antes) => {
        if (!tr.docChanged) return antes;
        // o trecho mudado, no texto de agora
        let de = tr.doc.content.size;
        let ate = 0;
        tr.mapping.maps.forEach((m, i) =>
          m.forEach((_a, _b, novoDe, novoAte) => {
            const resto = tr.mapping.slice(i + 1);
            de = Math.min(de, resto.map(novoDe, -1));
            ate = Math.max(ate, resto.map(novoAte, 1));
          }),
        );
        const set = antes.map(tr.mapping, tr.doc);
        if (de > ate) return set;
        // as linhas inteiras desse trecho: do começo da primeira ao fim da última
        const doc = tr.doc;
        const $de = doc.resolve(Math.min(de, doc.content.size));
        const inicio = $de.posAtIndex($de.index(0), 0);
        const $ate = doc.resolve(Math.min(ate, doc.content.size));
        const ultima = $ate.index(0);
        const fim = ultima < doc.childCount ? $ate.posAtIndex(ultima, 0) + doc.child(ultima).nodeSize : doc.content.size;
        // tira as marcas delas (só as que começam nelas: o `find` traz também a da linha encostada antes, que fica) e
        // marca de novo
        const velhas = set.find(inicio, fim).filter((d) => d.from >= inicio && d.from < fim);
        return set.remove(velhas).add(doc, marcaDe(doc, inicio, fim));
      },
    },
    props: {
      decorations(state) {
        return this.getState(state);
      },
    },
  });
}
