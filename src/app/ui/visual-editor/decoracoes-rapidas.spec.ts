import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Fragment, Node as PMNode } from 'prosemirror-model';
import { EditorState, TextSelection } from 'prosemirror-state';
import { Decoration, DecorationSet, EditorView } from 'prosemirror-view';
import { aceleraDecoracoes, domDasLinhas } from './decoracoes-rapidas';
import { docDe } from './schema';
import { VisualEditor } from './visual-editor';
import { textToDoc } from '../../core/rich-doc';

/**
 * As buscas rápidas das decorações (ver decoracoes-rapidas.ts) dão o mesmo que as do ProseMirror, peça por peça: em
 * documentos compridos, com decorações sorteadas (semente fixa), comparadas com as funções originais.
 */
describe('as decorações de uma nota comprida', () => {
  const originais = aceleraDecoracoes()!;

  let s = 1;
  const sorteio = (n: number) => {
    s = (s * 48271) % 2147483647;
    return s % n;
  };
  beforeEach(() => (s = 20261218));

  const PARTES = ['Um texto com **negrito** e mais letras', '', '- um item', '- [ ] uma tarefa', '> uma citação', '> [!dica] Um card\n> de dentro\n> - item de dentro', '> [!fala] Mio: olá', '| A | B |\n| --- | --- |\n| um | dois |', '```js\nconst a = 1;\n```', '---', '## Um título'];
  const documento = (n: number): PMNode => docDe(textToDoc(Array.from({ length: n }, () => PARTES[sorteio(PARTES.length)]).join('\n\n')).linhas);

  /** Decorações de todo tipo: das linhas, das letras de dentro, das células, entre linhas, e as que não valem. */
  function sorteadas(doc: PMNode, n: number, atravessa: boolean): Decoration[] {
    const nos: [number, number, boolean][] = [];
    doc.descendants((no, pos) => {
      if (!no.isText) nos.push([pos, no.nodeSize, no.isTextblock]);
      return true;
    });
    return Array.from({ length: n }, (_, i) => {
      const [pos, tam, texto] = nos[sorteio(nos.length)];
      const tipo = sorteio(atravessa ? 6 : 5);
      if (tipo === 0 && texto && tam > 3) return Decoration.inline(pos + 1 + sorteio(tam - 2), pos + tam - 1, { class: 'l' + i });
      if (tipo === 1) return Decoration.widget(pos, () => document.createElement('i'), { key: 'w' + i, side: -1 });
      // (um nó que não existe: some, como no original)
      if (tipo === 2 && tam > 2) return Decoration.node(pos, pos + tam - 1, { class: 'x' + i });
      if (tipo === 5) return Decoration.inline(pos, Math.min(doc.content.size, pos + tam + 5 + sorteio(40)), { class: 'a' + i });
      return Decoration.node(pos, pos + tam, { class: 'n' + i });
    });
  }

  interface Dentro {
    local: readonly Decoration[];
    children: readonly (number | Dentro)[];
  }
  /** O conjunto inteiro por dentro, na ordem dele. */
  const retrato = (c: unknown): unknown => {
    // (as letras que passam de uma linha à outra: o original devolve um grupo de conjuntos)
    const { members } = c as { members?: unknown[] };
    if (members) return members.map(retrato);
    const { local, children } = c as Dentro;
    return [local.map((d) => [d.from, d.to, JSON.stringify((d as unknown as { type: { attrs?: unknown } }).type.attrs ?? d.spec)]), children.map((f) => (typeof f === 'number' ? f : retrato(f)))];
  };

  it('troca as buscas do ProseMirror desta versão', () => {
    expect(originais).not.toBeNull();
    expect((DecorationSet.prototype as unknown as { forChild: unknown }).forChild).not.toBe(originais.forChild);
    expect(DecorationSet.create).not.toBe(originais.create);
    // pedir de novo não troca outra vez
    expect(aceleraDecoracoes()).toBe(originais);
  });

  it('acha o nó de cada posição como o original', () => {
    const doc = documento(60);
    const f = doc.content as Fragment & { findIndex(pos: number): { index: number; offset: number } };
    expect(f.childCount).toBeGreaterThan(32);
    for (let pos = 0; pos <= f.size; pos++) {
      const { index, offset } = originais.findIndex.call(f, pos);
      expect(f.findIndex(pos)).withContext(`posição ${pos}`).toEqual({ index, offset });
    }
    expect(() => f.findIndex(f.size + 1)).toThrowError(RangeError);
    expect(() => f.findIndex(-1)).toThrowError(RangeError);
  });

  for (const atravessa of [false, true])
    it(`monta, acrescenta, reparte e leva igual${atravessa ? ', com um trecho de uma linha até a outra' : ''}`, () => {
      for (let vez = 0; vez < 12; vez++) {
        const doc = documento(50);
        const decos = sorteadas(doc, 90, atravessa);
        const novo = DecorationSet.create(doc, decos.slice());
        const velho = originais.create(doc, decos.slice());
        expect(retrato(novo)).toEqual(retrato(velho));

        const mais = sorteadas(doc, 25, atravessa);
        const maisNovo = novo.add(doc, mais.slice());
        expect(retrato(maisNovo)).toEqual(retrato(originais.addInner.call(velho, doc, mais.slice(), 0)));

        const partes = maisNovo as unknown as { forChild(o: number, n: PMNode): unknown };
        doc.forEach((n, offset) => expect(retrato(partes.forChild(offset, n))).withContext(`linha em ${offset}`).toEqual(retrato(originais.forChild.call(maisNovo, offset, n))));

        // uma linha nova no meio: as decorações andam com o texto, com a busca nova e com a original
        const alvo = doc.childCount >> 1;
        let pos = 0;
        for (let i = 0; i < alvo; i++) pos += doc.child(i).nodeSize;
        const tr = EditorState.create({ doc }).tr;
        tr.insert(pos, doc.type.schema.nodes['linha'].create(null, doc.type.schema.text('nova')));
        const levado = retrato(maisNovo.map(tr.mapping, tr.doc));
        const frag = Fragment.prototype as unknown as { findIndex: unknown };
        const rapida = frag.findIndex;
        frag.findIndex = originais.findIndex;
        try {
          expect(levado).toEqual(retrato(maisNovo.map(tr.mapping, tr.doc)));
        } finally {
          frag.findIndex = rapida;
        }
      }
    });

  describe('na folha', () => {
    let fixture: ComponentFixture<VisualEditor>;
    afterEach(() => {
      fixture?.destroy();
      fixture?.nativeElement.remove();
    });

    it('o elemento de cada linha é o mesmo do ProseMirror, com os pés dos cards no meio', async () => {
      TestBed.configureTestingModule({ imports: [VisualEditor], providers: [provideZonelessChangeDetection()] });
      fixture = TestBed.createComponent(VisualEditor);
      fixture.componentRef.setInput('texto', Array.from({ length: 4 }, () => PARTES.join('\n\n')).join('\n\n'));
      document.body.appendChild(fixture.nativeElement);
      fixture.detectChanges();
      await fixture.whenStable();
      const view = (fixture.componentInstance as unknown as { view: EditorView }).view;
      expect(view.dom.querySelector('.vis-cartao-pe')).not.toBeNull();
      const confere = () => {
        const dom = domDasLinhas(view);
        view.state.doc.forEach((_n, pos) => expect(dom(pos)).withContext(`linha em ${pos}`).toBe(view.nodeDOM(pos)));
        expect(view.nodeDOM(0)).not.toBeNull();
      };
      confere();
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3)).insertText('mais letras'));
      confere();
    });
  });
});
