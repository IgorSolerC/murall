import { Fragment, Node as PMNode } from 'prosemirror-model';
import { Decoration, DecorationSet, EditorView } from 'prosemirror-view';

/**
 * As decorações do ProseMirror numa nota de milhares de linhas. A folha do Visual é plana (cada linha do texto é um nó
 * do documento), e o ProseMirror guarda as decorações de um nó numa lista só, que percorre do começo para cada linha:
 * a cada letra, linhas × decorações. Numa nota de 200 mil caracteres isso era quase todo o tempo de uma tecla (170ms
 * só com texto, 680ms com falas, citações e tabelas).
 *
 * Aqui as mesmas contas procuram pelo meio da lista, que já está em ordem. O resultado é o mesmo, peça por peça: a
 * prova é `decoracoes-rapidas.spec.ts`, que compara com as funções originais. As versões do ProseMirror são fixas no
 * package.json; se uma nova mudar por dentro o que se usa aqui, `acelera` não troca nada (e o spec avisa).
 */

/** O que o conjunto guarda por dentro: as decorações dos filhos diretos e, de três em três, [de, até, conjunto]. */
interface Conjunto {
  local: readonly Decoration[];
  children: readonly (number | Conjunto)[];
  forChild(offset: number, node: PMNode): unknown;
  addInner(doc: PMNode, decos: Decoration[], offset: number): Conjunto;
}
/** O que cada decoração guarda por dentro. */
interface PorDentro {
  type: { valid(node: PMNode, span: Decoration): boolean };
}
type NovoConjunto = new (local: readonly Decoration[], children: readonly (number | Conjunto)[]) => Conjunto;
type NovaDecoracao = new (from: number, to: number, type: unknown) => Decoration;

const porDentro = (d: Decoration) => d as unknown as PorDentro;

// ===== O nó de uma posição =====

/** Onde começa cada filho de um trecho comprido (o trecho nunca muda: a conta é feita uma vez). */
const INICIOS = new WeakMap<Fragment, Int32Array>();
/** Até aqui, percorrer é tão rápido quanto procurar. */
const CURTO = 32;

function iniciosDe(f: Fragment): Int32Array {
  let v = INICIOS.get(f);
  if (!v) {
    v = new Int32Array(f.childCount);
    let pos = 0;
    for (let i = 0; i < v.length; i++) {
      v[i] = pos;
      pos += f.child(i).nodeSize;
    }
    INICIOS.set(f, v);
  }
  return v;
}

/** O último índice em que `em(i) <= alvo`, entre 0 e `n` (-1: nenhum). */
function ultimoAte(n: number, alvo: number, em: (i: number) => number): number {
  let [a, b] = [0, n];
  while (a < b) {
    const m = (a + b) >> 1;
    if (em(m) <= alvo) a = m + 1;
    else b = m;
  }
  return a - 1;
}

// ===== As decorações =====

const pelaPosicao = (a: Decoration, b: Decoration) => a.from - b.from || a.to - b.to;

/**
 * As decorações de um nó repartidas: as que ficam inteiras dentro de um filho (por índice dele, na ordem) e as outras
 * (as dos próprios filhos, as que ficam entre eles), já contadas do começo do nó.
 */
function repartir(decos: readonly Decoration[], node: PMNode, offset: number, nova: NovaDecoracao): { dentro: [number, number, Decoration[]][]; fora: Decoration[] } {
  const porFilho = new Map<number, [number, number, Decoration[]]>();
  const fora: Decoration[] = [];
  for (const d of decos) {
    const de = d.from - offset;
    if (de > 0 && de < node.content.size) {
      const { index, offset: ini } = node.childAfter(de);
      const filho = node.child(index);
      if (ini < de && d.to - offset < ini + filho.nodeSize && !filho.isLeaf) {
        const ja = porFilho.get(index);
        if (ja) ja[2].push(d);
        else porFilho.set(index, [index, ini, [d]]);
        continue;
      }
    }
    fora.push(offset ? new nova(de, d.to - offset, porDentro(d).type) : d);
  }
  return { dentro: [...porFilho.values()].sort((a, b) => a[0] - b[0]), fora: fora.filter((d) => porDentro(d).type.valid(node, d)) };
}

/** As funções originais (o spec compara com elas). */
export interface Originais {
  findIndex: (this: Fragment, pos: number) => { index: number; offset: number };
  forChild: (this: DecorationSet, offset: number, node: PMNode) => unknown;
  create: (doc: PMNode, decos: Decoration[]) => DecorationSet;
  addInner: (this: DecorationSet, doc: PMNode, decos: Decoration[], offset: number) => DecorationSet;
}
let originais: Originais | null = null;

/** Troca as buscas do ProseMirror pelas daqui, uma vez por página. Devolve as originais (null: não trocou nada). */
export function aceleraDecoracoes(): Originais | null {
  if (originais) return originais;
  const proto = DecorationSet.prototype as unknown as Conjunto;
  const frag = Fragment.prototype as unknown as { findIndex: Originais['findIndex'] };
  const vazio = DecorationSet.empty as unknown as Conjunto;
  const amostra = Decoration.inline(0, 1, {});
  const DaLinha = porDentro(amostra).type?.constructor;
  if (![proto.forChild, proto.addInner, frag.findIndex, DecorationSet.create].every((f) => typeof f === 'function') || !Array.isArray(vazio.local) || !Array.isArray(vazio.children) || !DaLinha) return null;
  const Novo = DecorationSet as unknown as NovoConjunto;
  const Nova = Decoration as unknown as NovaDecoracao;
  const antes: Originais = {
    findIndex: frag.findIndex,
    forChild: proto.forChild as unknown as Originais['forChild'],
    create: DecorationSet.create,
    addInner: proto.addInner as unknown as Originais['addInner'],
  };

  frag.findIndex = function (pos) {
    if (this.childCount <= CURTO || pos <= 0 || pos >= this.size) return antes.findIndex.call(this, pos);
    const v = iniciosDe(this);
    const index = ultimoAte(v.length, pos, (i) => v[i]);
    return { index, offset: v[index] };
  };

  /** O conjunto tem um trecho de letras que passa de um filho para o outro? (nenhum desenho do Visual tem) */
  const atravessa = new WeakMap<Conjunto, boolean>();
  proto.forChild = function (this: Conjunto, offset, node) {
    if (this === vazio) return this;
    if (node.isLeaf) return vazio;
    let letras = atravessa.get(this);
    if (letras === undefined) atravessa.set(this, (letras = this.local.some((d) => porDentro(d).type instanceof DaLinha)));
    if (letras) return antes.forChild.call(this as unknown as DecorationSet, offset, node);
    const c = this.children;
    const i = ultimoAte(c.length / 3, offset, (k) => c[k * 3] as number);
    return i >= 0 && c[i * 3] === offset ? c[i * 3 + 2] : vazio;
  };

  const monta = (decos: readonly Decoration[], node: PMNode, offset: number): Conjunto => {
    const { dentro, fora } = repartir(decos, node, offset, Nova);
    const filhos: (number | Conjunto)[] = [];
    for (const [index, ini, suas] of dentro) {
      const filho = node.child(index);
      const c = monta(suas, filho, offset + ini + 1);
      if (c !== vazio) filhos.push(ini, ini + filho.nodeSize, c);
    }
    return fora.length || filhos.length ? new Novo(fora.sort(pelaPosicao), filhos) : vazio;
  };
  DecorationSet.create = (doc, decos) => (decos.length ? monta(decos, doc, 0) : vazio) as unknown as DecorationSet;

  proto.addInner = function (this: Conjunto, doc, decos, offset) {
    const { dentro, fora } = repartir(decos, doc, offset, Nova);
    let filhos = this.children;
    if (dentro.length) {
      // os dois em ordem: um passo só, juntando
      const juntos: (number | Conjunto)[] = [];
      let k = 0;
      for (const [index, ini, suas] of dentro) {
        while (k < filhos.length && (filhos[k] as number) < ini) juntos.push(filhos[k++], filhos[k++], filhos[k++]);
        const filho = doc.child(index);
        const base = offset + ini + 1;
        if (filhos[k] === ini) {
          juntos.push(ini, filhos[k + 1], (filhos[k + 2] as Conjunto).addInner(filho, suas, base));
          k += 3;
        } else juntos.push(ini, ini + filho.nodeSize, monta(suas, filho, base));
      }
      while (k < filhos.length) juntos.push(filhos[k++]);
      filhos = juntos;
    }
    return new Novo(fora.length ? this.local.concat(fora).sort(pelaPosicao) : this.local, filhos);
  };
  return (originais = antes);
}

// ===== A linha na página =====

/**
 * O elemento de cada linha de cima, pela posição: o mesmo que `view.nodeDOM(pos)`, que percorre a folha do começo a
 * cada pergunta. Para quem pergunta por muitas linhas de uma vez (as medidas das Falas e das citações), uma volta só.
 */
export function domDasLinhas(view: EditorView): (pos: number) => Node | null {
  const filhos = (view as unknown as { docView?: { children?: readonly { size: number; nodeDOM?: Node }[] } }).docView?.children;
  if (!Array.isArray(filhos)) return (pos) => view.nodeDOM(pos);
  let mapa: Map<number, Node | null> | null = null;
  return (pos) => {
    if (!mapa) {
      mapa = new Map();
      let em = 0;
      for (const f of filhos) {
        if (f.size) mapa.set(em, f.nodeDOM ?? null);
        em += f.size;
      }
    }
    return mapa.get(pos) ?? null;
  };
}
