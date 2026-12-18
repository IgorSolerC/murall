import { Mapping } from 'prosemirror-transform';
import { Node as PMNode } from 'prosemirror-model';
import { Command, EditorState, Plugin, PluginKey, TextSelection, Transaction } from 'prosemirror-state';
import { Decoration, DecorationSet, EditorView, NodeView } from 'prosemirror-view';
import { CALLOUT_CARTOLINA, CALLOUT_CARTOLINA_SHORT, CALLOUT_DEFAULT_COLOR_NAME, CALLOUT_PAPERS, CALLOUTS, CalloutFold, CalloutLook, calloutColorWord, calloutFallbackTitle, calloutLook, calloutPaper, DEFAULT_CALLOUT, FALA_DICA, NEW_CALLOUT_COLOR, falaNaConversa, falaSplit } from '../../core/callouts';
import { pilhaCartao } from '../../core/rich-doc';
import { calloutIcon } from '../callout-looks';
import { ICON } from '../icons';
import { schema } from './schema';
import { levarDesenho } from './ajustes';
import { domDasLinhas } from './decoracoes-rapidas';
import { medirDepois } from './medida';
import { ciclo, desenho, lugarNoPe } from './controles';
import type { AcaoCartao, EstadoCartao } from './visual-api';

/**
 * O card no Visual (ver core/callouts.ts e PLANO-EDITOR-VISUAL.md): como o resto, sem árvore. A linha de
 * cima é o nó `cartaoTopo` (o título escrito direto nela), e as de dentro são as linhas de sempre (texto,
 * item, título, tabela, widget…) com o atributo `cartao`, a coluna do ">" do card: no texto, cada uma
 * ganha o "> " na frente (rich-doc.ts). O card vai da linha de cima até a última linha seguida com o
 * atributo.
 *
 * O papel é pintado linha por linha (as decorações daqui e o visual-editor.scss), com o mesmo desenho
 * da leitura (ui/_formatado.scss). Ficar dentro do card não depende de cada comando lembrar do
 * atributo: a linha que nasce dentro do card (o Enter, a lista, o colar, o estilo que troca o nó) fica
 * nele, pelo lugar (ver `cartoes`); só sair dele é dito (o Enter na última linha vazia, o "Desfazer o
 * card", o Backspace no começo da linha de cima), com a meta `CARTAO`.
 */

const N = schema.nodes;
const TOPO = N['cartaoTopo'];
const LINHA = N['linha'];
const CRU = N['cru'];

/** A transação que diz sozinha quem fica dentro do card (o lugar não decide por ela). */
export const CARTAO = 'vis-cartao';

const dentro = (n: PMNode): boolean => n.type !== TOPO && pilhaCartao(n.attrs).length > 0;

function attrsPilha(p: readonly number[]): { cartao: number | null; cartoes: readonly number[] | null } {
  return { cartao: p.length ? p[0] : null, cartoes: p.length > 1 ? p : null };
}

function mesmaPilha(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

/** Um card do documento: o índice e a posição da linha de cima, onde acabam as de dentro e os cards em volta dele. */
interface Card {
  topo: number;
  pos: number;
  /** O índice e o fim (a posição depois) da última linha de dentro; sem nenhuma, os da de cima. */
  ultimo: number;
  fim: number;
  node: PMNode;
  /** Profundidade (0: fora de outro card; 1: dentro de um card…). */
  nivel: number;
  /** Os cards de fora, do mais externo ao pai imediato. */
  pais: readonly Card[];
}

export function cardsDe(doc: PMNode): Card[] {
  const out: Card[] = [];
  const pilha: Card[] = [];
  doc.forEach((n, pos, i) => {
    const prof = pilhaCartao(n.attrs).length;
    while (pilha.length > prof) pilha.pop();
    for (const c of pilha) {
      c.ultimo = i;
      c.fim = pos + n.nodeSize;
    }
    if (n.type === TOPO) {
      const card: Card = { topo: i, pos, ultimo: i, fim: pos + n.nodeSize, node: n, nivel: pilha.length, pais: [...pilha] };
      out.push(card);
      pilha.push(card);
    }
  });
  return out;
}

/** O card mais interno onde está o nó de índice `i` (a linha de cima ou uma de dentro), ou null. */
export function cardEm(doc: PMNode, i: number): Card | null {
  let achado: Card | null = null;
  for (const c of cardsDe(doc)) if (i >= c.topo && i <= c.ultimo) achado = c;
  return achado;
}

/** O índice do nó (de cima) da seleção, ou -1 fora de um. */
function indiceDe(state: EditorState): number {
  const $f = state.selection.$from;
  return $f.depth ? $f.index(0) : Math.min($f.index(0), state.doc.childCount - 1);
}

// ===== Quem fica dentro =====

/**
 * Depois de cada mudança: (1) o que nasceu entre a linha de cima e o fim de um card (contando o que
 * entrou no fim dele) fica dentro, na coluna dele; (2) a linha de dentro sem card em cima (a de cima
 * saiu) sai do card, e a de dentro fica na coluna da de cima. O (1) não vale na transação que diz
 * sozinha (`CARTAO`) nem nos ajustes fora do desfazer (o texto que chegou, o que o leitor leu).
 */
function quemFica(trs: readonly Transaction[], velho: EditorState, novo: EditorState): Transaction | null {
  if (!trs.some((t) => t.docChanged)) return null;
  const tr = novo.tr;
  const manual = trs.some((t) => t.getMeta(CARTAO) || t.getMeta('addToHistory') === false);
  if (!manual) {
    const mapa = new Mapping();
    for (const t of trs) mapa.appendMapping(t.mapping);
    // os lugares dos cards de antes (o mais interno ganha se uma linha nova nascer dentro dele)
    const lugares = cardsDe(velho.doc)
      .filter((c) => c.ultimo > c.topo)
      .map((c) => ({
        de: mapa.map(c.pos + c.node.nodeSize, 1),
        ate: mapa.map(c.fim, 1),
        pilha: [...c.pais.map((p) => p.node.attrs['recuo'] as number), c.node.attrs['recuo'] as number],
      }));
    if (lugares.length) {
      // os dois em ordem: os lugares que já começaram e ainda cabem a linha, o mais interno em cima
      const abertos: typeof lugares = [];
      let k = 0;
      novo.doc.forEach((n, pos) => {
        while (k < lugares.length && lugares[k].de <= pos) abertos.push(lugares[k++]);
        while (abertos.length && abertos[abertos.length - 1].ate < pos + n.nodeSize) abertos.pop();
        if (n.type === TOPO || n.type === CRU || pilhaCartao(n.attrs).length) return;
        const alvo = abertos[abertos.length - 1]?.pilha;
        if (alvo) tr.setNodeMarkup(pos, null, { ...n.attrs, ...attrsPilha(alvo) });
      });
    }
  }
  const pilha: number[] = [];
  tr.doc.forEach((n, pos) => {
    const p = pilhaCartao(n.attrs);
    if (n.type === TOPO) {
      while (pilha.length > p.length) pilha.pop();
      if (!mesmaPilha(p, pilha)) tr.setNodeMarkup(pos, null, { ...n.attrs, ...attrsPilha([...pilha]) });
      pilha.push(n.attrs['recuo'] as number);
      return;
    }
    if (!p.length) {
      pilha.length = 0;
      return;
    }
    if (n.type === CRU) return;
    while (pilha.length > p.length) pilha.pop();
    if (!mesmaPilha(p, pilha)) tr.setNodeMarkup(pos, null, { ...n.attrs, ...attrsPilha([...pilha]) });
  });
  return tr.docChanged ? tr.setMeta('addToHistory', trs.every((t) => t.getMeta('addToHistory') !== false)) : null;
}

// ===== O desenho =====

/** O estado do desenho: a chave da estrutura, o papel pintado e o quanto cada Fala com linhas dentro sobra à direita. */
interface Desenho {
  chave: string;
  deco: DecorationSet;
  sobras: ReadonlyMap<number, number>;
}

const DESENHO = new PluginKey<Desenho>('vis-cartoes');

/**
 * Gradiente horizontal de camadas de papel para cards aninhados (A7): cada nível desenha sua moldura de 5px
 * (`--cp-<jeito>`) e sua folha clara (`color-mix(..., 22%, #fffdf8)`), do mais externo ao mais interno.
 */
function papelCamadas(jeitos: readonly string[]): string {
  const cor = (j: string) => `var(--cp-${j}, var(--cp-nota))`;
  const miolo = (j: string) => `color-mix(in srgb, ${cor(j)} var(--c-miolo-pct, 22%), var(--c-miolo-base, #fffdf8))`;
  const L = 'var(--c-miolo-lado)';
  const stops: string[] = [];
  const k = jeitos.length;
  for (let i = 0; i < k; i++) {
    const p = cor(jeitos[i]);
    const mi = miolo(jeitos[i]);
    const ini = i === 0 ? '0px' : `calc(${i} * ${L})`;
    const mold = i === 0 ? '5px' : `calc(${i} * ${L} + 5px)`;
    const fim = i < k - 1 ? `calc(${i + 1} * ${L})` : `calc(100% - ${i} * ${L} - 5px)`;
    stops.push(`${p} ${ini}`, `${p} ${mold}`, `${mi} ${mold}`, `${mi} ${fim}`);
  }
  for (let i = k - 1; i >= 0; i--) {
    const p = cor(jeitos[i]);
    const ini = i === 0 ? 'calc(100% - 5px)' : `calc(100% - ${i} * ${L} - 5px)`;
    const fim = i === 0 ? '100%' : `calc(100% - ${i} * ${L})`;
    stops.push(`${p} ${ini}`, `${p} ${fim}`);
    if (i > 0) {
      const mi = miolo(jeitos[i - 1]);
      const prox = i === 1 ? 'calc(100% - 5px)' : `calc(100% - ${i - 1} * ${L} - 5px)`;
      stops.push(`${mi} ${fim}`, `${mi} ${prox}`);
    }
  }
  return `linear-gradient(to right, ${stops.join(', ')})`;
}

/**
 * O pé do card: o fim da folha clara e a moldura da cor embaixo dela, numa peça à parte depois da última linha
 * (não é texto: o cursor passa por cima). Na própria linha ele era cortado quando ela rola de lado (a tabela) e a
 * fazia rolar. Quando aninhado, vai dentro de `.vis-cartao-pe-caixa` com o papel dos cards de fora.
 */
function pe(jeito: string, fala: boolean, sobra: number, semTopo: boolean, nivel: number, paisJeitos: readonly string[]): () => HTMLElement {
  return () => {
    const el = document.createElement('div');
    el.className = nivel ? 'vis-cartao-pe-miolo' : 'vis-cartao-pe';
    el.dataset['jeito'] = jeito;
    el.toggleAttribute('data-fala', fala);
    // o Vazio sem título que não fecha (o texto no meio da folha clara, ver cartoes.scss)
    el.toggleAttribute('data-sem-topo', semTopo);
    if (sobra) el.style.setProperty('--fala-sobra', `${sobra}px`);
    el.contentEditable = 'false';
    el.setAttribute('aria-hidden', 'true');
    if (!nivel) return el;
    const caixa = document.createElement('div');
    caixa.className = 'vis-cartao-pe vis-cartao-pe-caixa';
    caixa.style.setProperty('--vis-nivel', String(nivel));
    caixa.style.setProperty('--vis-papel', papelCamadas(paisJeitos));
    caixa.contentEditable = 'false';
    caixa.setAttribute('aria-hidden', 'true');
    caixa.append(el);
    return caixa;
  };
}

/**
 * Cada linha de dentro com a classe do papel (e a cor do card), a última marcada, e o pé depois dela. A Fala com
 * linhas dentro é do tamanho do que diz, como na leitura (o balão `fit-content`): `sobras` diz, pela posição da linha
 * de cima, quanto o papel dela fica longe da beirada da direita (medido por `medeFalas`), em cada linha e no pé.
 */
function desenhar(doc: PMNode, sobras: ReadonlyMap<number, number>): DecorationSet {
  const decos: Decoration[] = [];
  const cards = cardsDe(doc);
  // o card mais interno que contém cada índice do documento
  const dono = new Map<number, Card>();
  for (const c of cards) for (let i = c.topo + 1; i <= c.ultimo; i++) dono.set(i, c);
  for (const c of cards) {
    const jeito = calloutPaper(c.node.attrs['tipo'], c.node.attrs['cor']);
    const paisJeitos = c.pais.map((p) => calloutPaper(p.node.attrs['tipo'], p.node.attrs['cor']));
    const fala = calloutLook(c.node.attrs['tipo']) === 'fala';
    const sobra = (fala && sobras.get(c.pos)) || 0;
    const partesTopo: string[] = [];
    if (sobra) partesTopo.push(`--fala-sobra: ${sobra}px`);
    if (c.nivel > 0) partesTopo.push(`--vis-nivel: ${c.nivel}`, `--vis-papel: ${papelCamadas(paisJeitos)}`);
    const clsTopo = [c.ultimo === c.topo ? 'vis-cartao-fim' : '', c.nivel > 0 ? 'vis-cartao-aninhado' : ''].filter(Boolean).join(' ');
    if (clsTopo || partesTopo.length) {
      decos.push(Decoration.node(c.pos, c.pos + c.node.nodeSize, { ...(clsTopo ? { class: clsTopo } : {}), ...(partesTopo.length ? { style: partesTopo.join('; ') } : {}) }));
    }
    const partesLinha: string[] = [];
    if (sobra) partesLinha.push(`--fala-sobra: ${sobra}px`);
    if (c.nivel > 0) partesLinha.push(`--vis-nivel: ${c.nivel}`, `--vis-papel: ${papelCamadas([...paisJeitos, jeito])}`);
    const estiloLinha = partesLinha.length ? { style: partesLinha.join('; ') } : {};
    let pos = c.pos + c.node.nodeSize;
    for (let i = c.topo + 1; i <= c.ultimo; i++) {
      const n = doc.child(i);
      if (dono.get(i) === c && n.type !== TOPO) {
        decos.push(Decoration.node(pos, pos + n.nodeSize, { class: 'vis-no-cartao' + (i === c.ultimo ? ' vis-cartao-fim' : ''), 'data-jeito': jeito, ...estiloLinha }));
      }
      pos += n.nodeSize;
    }
    const semTopo = semTopoDe(c.node);
    if (c.ultimo > c.topo) {
      const chavePais = paisJeitos.join(',');
      decos.push(
        Decoration.widget(c.fim, pe(jeito, fala, sobra, semTopo, c.nivel, paisJeitos), {
          side: -1 - c.nivel,
          ignoreSelection: true,
          key: `pe:${c.nivel}:${chavePais}:${jeito}:${fala ? 'f' : ''}${sobra}${semTopo ? ':s' : ''}`,
        }),
      );
    }
  }
  return DecorationSet.create(doc, decos);
}

/**
 * O que muda o papel: a linha de cima (o jeito e a cor dela) e quem está dentro, linha a linha. As letras não
 * mudam nada: o desenho só anda com elas (menos o da linha trocada inteira, ver `levarDesenho`).
 */
function estrutura(doc: PMNode): string {
  let k = '';
  doc.forEach((n) => {
    const p = pilhaCartao(n.attrs).length;
    k += n.type === TOPO ? `${p}[${n.attrs['tipo']}|${n.attrs['cor']}${semTopoDe(n) ? '|s' : ''}` : p ? `>${p}` : '.';
  });
  return k;
}

/** O Vazio sem título que não fecha: na leitura, sem a linha de cima (só o papel). O mesmo de `vis-sem-topo` (CartaoView). */
function semTopoDe(topo: PMNode): boolean {
  const tipo = topo.attrs['tipo'];
  return calloutLook(tipo) !== 'fala' && !topo.content.size && !calloutFallbackTitle(tipo) && !topo.attrs['dobra'];
}

/**
 * O quanto o papel de cada Fala com linhas dentro fica longe da beirada da direita, para ser do tamanho do que diz,
 * como o balão da leitura (`fit-content`): a beirada que cada linha pede (o fim do texto mais a folga do lado), a maior
 * delas. A linha que quebra (ou o que não é texto, como a tabela) pede a largura toda; na medida seguinte, sem a
 * sobra, o texto de uma linha só volta a dizer o tamanho dele. Só as Falas com linhas dentro: nada para medir nas
 * outras notas.
 */
function medeFalas(view: EditorView): Map<number, number> {
  const sobras = new Map<number, number>();
  if (!view.dom.isConnected) return sobras;
  const dom = domDasLinhas(view);
  for (const c of cardsDe(view.state.doc)) {
    if (c.ultimo === c.topo || calloutLook(c.node.attrs['tipo']) !== 'fala') continue;
    const topo = dom(c.pos);
    if (!(topo instanceof HTMLElement)) continue;
    // (a fechada, do tamanho do título: a beirada da direita é a da primeira linha de dentro, escondida)
    const primeira = topo.classList.contains('vis-dobrado') ? dom(c.pos + c.node.nodeSize) : topo;
    const base = primeira instanceof HTMLElement ? primeira : topo;
    const r = base.getBoundingClientRect();
    if (!r.width) continue;
    const atual = Number.parseFloat(topo.style.getPropertyValue('--fala-sobra')) || 0;
    // a beirada da direita sem a sobra (onde o papel acaba com a largura toda)
    const fim = r.right + Number.parseFloat(getComputedStyle(base).marginRight);
    let pede = 0;
    const linha = (el: HTMLElement, alvo: Node | null): boolean => {
      const lado = Number.parseFloat(getComputedStyle(el).marginRight) - atual;
      if (!alvo) return false;
      // as letras da linha (o nome de quem fala, em cima do balão, não conta)
      const rects: DOMRect[] = [];
      const letras = document.createTreeWalker(alvo, NodeFilter.SHOW_TEXT);
      const faixa = document.createRange();
      for (let t = letras.nextNode(); t; t = letras.nextNode()) {
        if (t.parentElement?.closest('.vis-fala-quem, .vis-fala-pontos')) continue;
        faixa.selectNodeContents(t);
        for (const q of faixa.getClientRects()) if (q.width > 0) rects.push(q);
      }
      if (!rects.length) return true;
      // quebrou: um pedaço uma linha abaixo do primeiro (o código e o sutil, de letra menor, ficam na mesma linha)
      const alto = Math.min(...rects.map((q) => q.height));
      if (rects.some((q) => Math.abs(q.top - rects[0].top) >= alto * 0.75)) return false;
      pede = Math.max(pede, Math.max(...rects.map((q) => q.right)) + lado);
      return true;
    };
    const titulo = topo.querySelector<HTMLElement>('.vis-cartao-titulo');
    const seta = topo.querySelector<HTMLElement>('.vis-cartao-seta');
    let cabe = linha(topo, titulo);
    if (cabe && seta && seta.getBoundingClientRect().width) pede = Math.max(pede, seta.getBoundingClientRect().right + Number.parseFloat(getComputedStyle(topo).marginRight) - atual);
    let pos = c.pos + c.node.nodeSize;
    for (let i = c.topo + 1; i <= c.ultimo && cabe; i++) {
      const n = view.state.doc.child(i);
      const el = dom(pos);
      pos += n.nodeSize;
      if (!n.isTextblock || !(el instanceof HTMLElement)) cabe = false;
      else cabe = linha(el, el);
    }
    // na unidade do layout (1/64 de pixel), para baixo: a beirada da leitura, sem quebrar a linha por um arredondamento
    const sobra = cabe ? Math.floor((fim - pede) * 64) / 64 : 0;
    if (sobra > 0) sobras.set(c.pos, sobra);
  }
  return sobras;
}

/**
 * O desenho do jeito ou a setinha: numa caixa em bloco, com o desenho na linha dela, como o `<lucide-icon>` da leitura
 * (o mesmo lugar e o mesmo tamanho, que não encolhe numa caixa menor que ele).
 */
function caixaDoDesenho(icone: Parameters<typeof desenho>[0]): HTMLElement {
  const caixa = document.createElement('span');
  caixa.className = 'vis-desenho-caixa';
  caixa.append(desenho(icone));
  return caixa;
}

/** O plugin do card: quem fica dentro (a cada mudança) e o papel pintado nas linhas. */
export function cartoes(): Plugin {
  return new Plugin<Desenho>({
    key: DESENHO,
    state: {
      init: (_c, state) => ({ chave: estrutura(state.doc), deco: desenhar(state.doc, new Map()), sobras: new Map() }),
      apply: (tr, velho) => {
        const medidas = tr.getMeta(DESENHO) as ReadonlyMap<number, number> | undefined;
        if (medidas) return { chave: velho.chave, deco: desenhar(tr.doc, medidas), sobras: medidas };
        if (!tr.docChanged) return velho;
        const chave = estrutura(tr.doc);
        const sobras = new Map<number, number>();
        for (const [pos, px] of velho.sobras) sobras.set(tr.mapping.map(pos, 1), px);
        if (chave === velho.chave) {
          const levado = levarDesenho(velho.deco, tr);
          // a linha de dentro trocada inteira (o recuo que chega do Markdown, o Tab) sairia do papel: refaz
          if (!levado.perdeu) return { chave, deco: levado.deco, sobras };
        }
        return { chave, deco: desenhar(tr.doc, sobras), sobras };
      },
    },
    appendTransaction: quemFica,
    // a Fala com linhas dentro: o tamanho do que diz, medido já antes da primeira pintura (A8: sem piscar na largura
    // toda no primeiro quadro) e de novo quando o texto ou a largura mudam
    view: (view) => {
      const aplica = (): boolean => {
        const sobras = medeFalas(view);
        const velhas = DESENHO.getState(view.state)?.sobras ?? new Map();
        if (sobras.size === velhas.size && [...sobras].every(([p, px]) => velhas.get(p) === px)) return false;
        view.dispatch(view.state.tr.setMeta(DESENHO, sobras).setMeta('addToHistory', false));
        // a que quebrava voltou à largura toda: a próxima medida diz o tamanho dela
        return true;
      };
      const base = medirDepois(view, aplica);
      let vivo = true;
      queueMicrotask(() => {
        if (vivo) aplica();
      });
      return {
        update: base.update,
        destroy: () => {
          vivo = false;
          base.destroy();
        },
      };
    },
    props: {
      // o card do cursor ganha os botões do jeito e do fechar (ver CartaoView), e a linha de cima do Vazio sem título
      // se mostra para se escrever o título (`vis-no-topo`, pedido do dono em 09/dez); a última linha dele diz ao pé
      // que a folga de baixo volta a ser a do card com título (`vis-fim-ativo`, ver cartoes.scss)
      decorations: (state) => {
        const deco = DESENHO.getState(state)?.deco;
        const c = topoDoCursor(state);
        if (!deco) return deco;
        // o card fechado na leitura fica fechado até o cursor entrar nele (ou em um card dentro dele)
        const abertos = new Set<number>(c ? [c.pos, ...c.pais.map((p) => p.pos)] : []);
        const fechados = dobrados(state.doc, abertos);
        if (!c) return fechados.length ? deco.add(state.doc, fechados) : deco;
        const ativo = [...fechados, Decoration.node(c.pos, c.pos + c.node.nodeSize, { class: 'vis-cartao-ativo vis-no-topo' })];
        if (semTopoDe(c.node) && c.ultimo > c.topo) {
          const ultimaPos = c.fim - state.doc.child(c.ultimo).nodeSize;
          ativo.push(Decoration.node(ultimaPos, c.fim, { class: 'vis-fim-ativo' }));
        }
        return deco.add(state.doc, ativo);
      },
    },
  });
}

/** Os cards que começam fechados na leitura, por documento (WeakMap: solta com o documento, sem reter memória). */
const FECHADOS = new WeakMap<PMNode, Card[]>();

/**
 * O card que começa fechado na leitura (`dobra` "-") fica fechado na escrita até o cursor entrar nele, do tamanho da
 * leitura: a linha de cima é a última (`vis-cartao-fim`: a Fala do tamanho do título, o papel fechando embaixo dela) e
 * as de dentro somem sem sair da página (`vis-dobrada`: sem altura e invisíveis, ainda medidas por `medeFalas`, que
 * assim já sabe o tamanho da Fala aberta). Antes ele abria na escrita, e trocar a leitura pelo Visual empurrava tudo o
 * que vinha embaixo (pedido do dono em 09/dez: "Tente diminuir quando a tela chacoalha", com as fotos da Fala que abre
 * no Editar). Com o cursor dentro (tocar nele, as setas), ele abre, para escrever o que vem dentro.
 */
function dobrados(doc: PMNode, abertos: ReadonlySet<number>): Decoration[] {
  let cards = FECHADOS.get(doc);
  if (!cards) FECHADOS.set(doc, (cards = cardsDe(doc).filter((k) => k.node.attrs['dobra'] === '-' && k.ultimo > k.topo)));
  const decos: Decoration[] = [];
  for (const k of cards) {
    if (abertos.has(k.pos)) continue;
    decos.push(Decoration.node(k.pos, k.pos + k.node.nodeSize, { class: 'vis-cartao-fim vis-dobrado' }));
    let pos = k.pos + k.node.nodeSize;
    for (let i = k.topo + 1; i <= k.ultimo; i++) {
      const n = doc.child(i);
      decos.push(Decoration.node(pos, pos + n.nodeSize, { class: k.nivel === 0 ? 'vis-dobrada vis-dobrada-0' : 'vis-dobrada' }));
      pos += n.nodeSize;
    }
  }
  return decos;
}

// ===== A Fala e o ar entre os cards =====

/**
 * O lugar de cada card na conversa e entre os vizinhos, como a leitura conta (ui/rich-text.ts, as margens do `.cartao`
 * e da `.fala`): na linha de cima, a fala que abre a conversa (`vis-fala-1`), a mesma pessoa de novo
 * (`vis-fala-mesma`), a fala logo depois de um card ou da divisória, o card logo depois de outro ou de uma fala; e a
 * linha logo depois de um card (`vis-depois-cartao`). Na Fala, o nome de quem fala com os dois-pontos e o espaço
 * ("Mio: ") vai para cima do balão, como na leitura, e os dois-pontos ficam só no texto (`vis-fala-pontos`). Refeito a
 * cada mudança do texto (o nome pode mudar em qualquer letra).
 */
function conversa(doc: PMNode): DecorationSet {
  const decos: Decoration[] = [];
  type EstadoNivel = { antes: string | null; encosta: 'card' | 'fala' | 'divisoria' | '' };
  const pilha: EstadoNivel[] = [{ antes: null, encosta: '' }];
  doc.forEach((n, pos) => {
    const prof = pilhaCartao(n.attrs).length;
    while (pilha.length > prof + 1) pilha.pop();
    while (pilha.length <= prof) pilha.push({ antes: null, encosta: '' });
    const st = pilha[prof];
    if (n.type === TOPO) {
      const classes: string[] = [];
      if (calloutLook(n.attrs['tipo']) === 'fala') {
        // o que não é letra conta um (o tamanho dele no documento), para o lugar de cada letra bater com o do texto
        const texto = n.textBetween(0, n.content.size, undefined, '￼');
        const corte = falaSplit(texto);
        const quem = corte?.quem ?? '';
        const f = falaNaConversa(quem, st.antes);
        // o ar de cima, na ordem da leitura: depois de um card, depois da divisória (a primeira), a primeira, a mesma
        if (st.encosta === 'card') classes.push('vis-fala-depois-card');
        else if (st.encosta === 'divisoria' && f.primeira) classes.push('vis-fala-depois-divisoria');
        else if (f.primeira) classes.push('vis-fala-1');
        else if (f.mesma) classes.push('vis-fala-mesma');
        if (corte) {
          // o nome em cima do balão; o espaço da frente, os dois-pontos e o espaço de depois sem lugar na linha
          const ini = Math.max(0, texto.indexOf(quem));
          const de = pos + 1;
          if (ini > 0) decos.push(Decoration.inline(de, de + ini, { class: 'vis-fala-pontos' }));
          decos.push(Decoration.inline(de + ini, de + ini + quem.length, { class: 'vis-fala-quem' }));
          decos.push(Decoration.inline(de + ini + quem.length, de + corte.fim, { class: 'vis-fala-pontos' }));
        }
        st.antes = quem;
        st.encosta = 'fala';
      } else {
        if (st.encosta === 'card') classes.push('vis-cartao-entre');
        else if (st.encosta === 'fala') classes.push('vis-cartao-depois-fala');
        st.antes = null;
        st.encosta = 'card';
      }
      if (classes.length) decos.push(Decoration.node(pos, pos + n.nodeSize, { class: classes.join(' ') }));
      // novo nível interno começa limpo
      pilha.push({ antes: null, encosta: '' });
      return;
    }
    const branca = n.type === LINHA && !n.content.size;
    // logo depois de um card ou de uma fala (não um título nem a divisória, que têm o ar deles)
    if (st.encosta && st.encosta !== 'divisoria' && n.type !== N['titulo'] && n.type !== N['divisoria']) decos.push(Decoration.node(pos, pos + n.nodeSize, { class: 'vis-depois-cartao' }));
    if (!branca) st.antes = null;
    st.encosta = n.type === N['divisoria'] ? 'divisoria' : '';
  });
  return DecorationSet.create(doc, decos);
}

/** O plugin da conversa (ver `conversa`). */
export function falas(): Plugin {
  const chave = new PluginKey<DecorationSet>('vis-falas');
  return new Plugin<DecorationSet>({
    key: chave,
    state: {
      init: (_c, state) => conversa(state.doc),
      apply: (tr, velho) => (tr.docChanged ? conversa(tr.doc) : velho),
    },
    props: { decorations: (state) => chave.getState(state) },
  });
}

/** O card mais interno onde está o cursor, ou null. */
function topoDoCursor(state: EditorState): Card | null {
  const i = indiceDe(state);
  return i >= 0 && i < state.doc.childCount ? cardEm(state.doc, i) : null;
}

/** Como o card fica na leitura, na ordem em que o botão anda (os nomes do menu "Card" da régua). */
const DOBRAS: readonly { valor: CalloutFold; nome: string; curto: string }[] = [
  { valor: '', nome: 'Sempre aberto', curto: 'Aberto' },
  { valor: '+', nome: 'Fecha, começa aberto', curto: 'Abre e fecha' },
  { valor: '-', nome: 'Começa fechado', curto: 'Fechado' },
];

/** As cores do botão, na ordem do menu "Card": a do jeito, a da cartolina e os dez papéis. */
const CORES: readonly { valor: string; nome: string; curto?: string }[] = [
  { valor: '', nome: CALLOUT_DEFAULT_COLOR_NAME },
  { valor: CALLOUT_CARTOLINA.word, nome: CALLOUT_CARTOLINA.name, curto: CALLOUT_CARTOLINA_SHORT },
  ...CALLOUT_PAPERS.map((c) => ({ valor: c.word, nome: c.name })),
];

// ===== A linha de cima na tela =====

/**
 * A linha de cima do card: o desenho do jeito na frente (só desenho; o Vazio não tem, e o título fica no
 * lugar dele), o título escrito direto e, no card que fecha, a setinha (na escrita, ele fica sempre aberto).
 * Sem título, a linha mostra o nome do jeito, apagado, como o que vai aparecer na leitura; no Vazio,
 * "Título (opcional)", porque na leitura ela não existe. Com o cursor no card, três botões embaixo do papel, na
 * cartela dos widgets (ver lugarNoPe em controles.ts): o jeito, que anda por todos a cada toque, a cor, e como ele
 * fica na leitura (sempre aberto, fecha começando aberto, começa fechado). O menu "Card" da régua faz o mesmo.
 */
export class CartaoView implements NodeView {
  readonly dom: HTMLElement;
  readonly contentDOM: HTMLElement;
  private readonly icone: HTMLElement;
  private readonly seta: HTMLElement;
  private readonly controles: HTMLElement;
  /** O lugar dos botões, embaixo do card (ver lugarNoPe). */
  private readonly lugar: HTMLElement;
  private tipo = '';
  /** O jeito, a cor e o fechar que os botões mostram (refeitos só quando um dos três muda). */
  private feitos = '';

  constructor(
    private node: PMNode,
    private readonly view: EditorView,
    private readonly getPos: () => number | undefined,
  ) {
    this.dom = document.createElement('div');
    this.dom.className = 'linha vis-cartao-topo';
    this.icone = document.createElement('span');
    this.icone.className = 'vis-cartao-icone';
    this.icone.contentEditable = 'false';
    this.icone.setAttribute('aria-hidden', 'true');
    this.contentDOM = document.createElement('span');
    this.contentDOM.className = 'vis-cartao-titulo';
    this.seta = document.createElement('span');
    this.seta.className = 'vis-cartao-seta';
    this.seta.contentEditable = 'false';
    this.seta.setAttribute('aria-hidden', 'true');
    this.seta.append(caixaDoDesenho(ICON.abrir));
    // clicar na setinha ou no ícone de um card fechado sempre coloca o cursor nele e abre o card
    const abreNoClique = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      this.entrar();
    };
    this.seta.addEventListener('mousedown', (e) => e.preventDefault());
    this.seta.addEventListener('click', abreNoClique);
    this.icone.addEventListener('mousedown', (e) => e.preventDefault());
    this.icone.addEventListener('click', abreNoClique);
    this.dom.addEventListener('click', (e) => {
      if (!this.dom.classList.contains('vis-dobrado')) return;
      if (this.lugar.contains(e.target as Node)) return;
      this.entrar();
    });
    this.controles = document.createElement('span');
    this.controles.className = 'vis-controles vis-cartao-controles';
    this.controles.contentEditable = 'false';
    this.controles.setAttribute('role', 'toolbar');
    this.controles.setAttribute('aria-label', 'Jeito do card');
    this.lugar = lugarNoPe(this.controles);
    this.dom.append(this.icone, this.contentDOM, this.seta, this.lugar);
    this.desenha();
  }

  /** Os botões do jeito, da cor e do fechar, com o que o card tem agora. */
  private desenhaControles(): void {
    const tipo: string = this.node.attrs['tipo'];
    const dobra: CalloutFold = this.node.attrs['dobra'] || '';
    const jeito = calloutLook(tipo);
    const cor = calloutColorWord(this.node.attrs['cor']);
    if (this.feitos === `${jeito}|${cor}|${dobra}`) return;
    this.feitos = `${jeito}|${cor}|${dobra}`;
    this.controles.replaceChildren(
      ciclo({
        rotulo: 'Jeito do card',
        opcoes: CALLOUTS.map((c) => ({ valor: c.look, nome: c.name })),
        at: CALLOUTS.findIndex((c) => c.look === jeito),
        icone: calloutIcon(tipo) ?? ICON.semDesenho,
        giro: '-1.2deg',
        escolhe: (v) => this.muda({ tipo: v }),
      }),
      ciclo({
        rotulo: 'Cor do card',
        opcoes: CORES,
        at: CORES.findIndex((c) => c.valor === cor),
        icone: ICON.paleta,
        giro: '0.7deg',
        escolhe: (v) => this.muda({ cor: v }),
      }),
      ciclo({
        rotulo: 'Na leitura',
        opcoes: DOBRAS,
        at: DOBRAS.findIndex((d) => d.valor === dobra),
        icone: ICON.card,
        giro: '0.9deg',
        escolhe: (v) => this.muda({ dobra: v }),
      }),
    );
  }

  /** Leva o cursor para o título deste card (abrindo-o se estiver dobrado) e foca o editor. */
  private entrar(): void {
    const pos = this.getPos();
    if (pos === undefined) return;
    const alvo = Math.min(pos + 1 + this.node.content.size, this.view.state.doc.content.size);
    this.view.dispatch(this.view.state.tr.setSelection(TextSelection.near(this.view.state.doc.resolve(alvo))));
    this.view.focus();
  }

  /** O card com o jeito (ou a cor, ou o fechar) trocado; o cursor fica onde está. */
  private muda(attrs: { tipo?: string; cor?: string; dobra?: string }): void {
    const pos = this.getPos();
    if (pos === undefined || !this.view.editable) return;
    this.view.dispatch(this.view.state.tr.setNodeMarkup(pos, null, { ...this.node.attrs, ...attrs }).setMeta(CARTAO, true));
    this.view.focus();
  }

  private desenha(): void {
    const a = this.node.attrs;
    if (a['tipo'] !== this.tipo) {
      this.tipo = a['tipo'];
      const icone = calloutIcon(this.tipo);
      this.icone.hidden = !icone;
      this.icone.replaceChildren(...(icone ? [caixaDoDesenho(icone)] : []));
    }
    this.dom.dataset['tipo'] = this.tipo;
    this.dom.dataset['tinta'] = a['cor'] || '';
    this.dom.dataset['jeito'] = calloutPaper(this.tipo, a['cor']);
    this.dom.dataset['dobra'] = a['dobra'] || '';
    this.dom.classList.toggle('vazio', !this.node.content.size);
    const fala = calloutLook(this.tipo) === 'fala';
    // a Fala: o balão (os cantos, ver cartoes.scss) e, vazia, a sugestão de como se escreve
    this.dom.toggleAttribute('data-fala', fala);
    // o Vazio sem título que não fecha: na leitura ele não tem a linha de cima (é só o papel); aqui ela some até o
    // cursor entrar nela (ver cartoes.scss)
    this.dom.classList.toggle('vis-sem-topo', semTopoDe(this.node));
    // sem nome do jeito (o Vazio): a leitura não escreve nada no lugar do título; a sugestão só com o cursor no card
    this.dom.classList.toggle('vis-sem-nome', !fala && !calloutFallbackTitle(this.tipo));
    this.contentDOM.dataset['vazio'] = fala ? FALA_DICA : calloutFallbackTitle(this.tipo) || 'Título (opcional)';
    this.seta.hidden = !a['dobra'];
    this.seta.title = a['dobra'] === '-' ? 'Começa fechado na leitura' : 'Fecha na leitura';
    this.desenhaControles();
  }

  /** Os botões são deles: o toque não põe o cursor na linha. */
  stopEvent(e: Event): boolean {
    return this.lugar.contains(e.target as Node | null);
  }

  update(node: PMNode): boolean {
    if (node.type !== this.node.type) return false;
    this.node = node;
    this.desenha();
    return true;
  }

  ignoreMutation(m: MutationRecord | { type: 'selection'; target: Node }): boolean {
    if (m.type === 'selection') return false;
    if (this.icone.contains(m.target) || this.seta.contains(m.target) || this.lugar.contains(m.target)) return true;
    return m.type === 'attributes' && m.target === this.dom;
  }
}

// ===== As teclas =====

/**
 * Enter no card: na linha de cima, o que vem depois do cursor desce para a primeira linha de dentro (no
 * começo do título, uma linha vazia entra em cima do card); na última linha de dentro vazia, ela sai do
 * card (como a lista que acaba no item vazio). False: o Enter de sempre (a linha nova fica no card).
 */
export const enterNoCartao: Command = (state, dispatch) => {
  const sel = state.selection;
  if (!(sel instanceof TextSelection) || sel.$from.depth !== 1 || !sel.$from.sameParent(sel.$to)) return false;
  const node = sel.$from.parent;
  const i = sel.$from.index(0);
  if (node.type === TOPO) {
    if (!dispatch) return true;
    const tr = state.tr.deleteSelection();
    const $p = tr.selection.$from;
    const fora = pilhaCartao(node.attrs);
    if ($p.parentOffset === 0 && node.content.size && sel.empty) {
      tr.insert($p.before(), LINHA.create(attrsPilha(fora)));
    } else {
      tr.split($p.pos, 1, [{ type: LINHA, attrs: { recuo: 0, fonte: null, ...attrsPilha([...fora, node.attrs['recuo'] as number]) } }]);
    }
    dispatch(tr.setMeta(CARTAO, true).scrollIntoView());
    return true;
  }
  const card = dentro(node) ? cardEm(state.doc, i) : null;
  if (!card || card.ultimo !== i || node.type !== LINHA || node.content.size || !sel.empty) return false;
  const fora = pilhaCartao(node.attrs).slice(0, -1);
  if (dispatch) dispatch(state.tr.setNodeMarkup(sel.$from.before(), null, { ...node.attrs, ...attrsPilha(fora), recuo: 0, fonte: null }).setMeta(CARTAO, true).scrollIntoView());
  return true;
};

/**
 * Backspace no começo da linha de cima: o card se desfaz (o título vira uma linha de texto, e as de
 * dentro ficam no texto, sem o papel), como o "Desfazer o card" da régua. O Ctrl+Z o traz de volta.
 */
export const apagarNoCartao: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  if (!empty || $from.depth !== 1 || $from.parent.type !== TOPO || $from.parentOffset > 0) return false;
  if (dispatch) dispatch(desfazer(state, indiceDe(state)).scrollIntoView());
  return true;
};

// ===== O que a régua pede (o menu "Card") =====

/** O card do cursor, para o menu "Card" da régua (ele aparece com ele). */
export function estadoCartao(state: EditorState): EstadoCartao | null {
  const c = cardEm(state.doc, indiceDe(state));
  if (!c) return null;
  const tipo: string = c.node.attrs['tipo'];
  return { tipo, jeito: calloutLook(tipo), cor: calloutColorWord(c.node.attrs['cor']), dobra: c.node.attrs['dobra'] };
}

/** O card desfeito: o título vira uma linha de texto (sem título, ela sai) e as de dentro ficam fora. */
function desfazer(state: EditorState, i: number): Transaction {
  const tr = state.tr.setMeta(CARTAO, true);
  const c = cardEm(state.doc, i);
  if (!c) return tr;
  const fora = pilhaCartao(c.node.attrs);
  let pos = c.pos + c.node.nodeSize;
  for (let k = c.topo + 1; k <= c.ultimo; k++) {
    const n = state.doc.child(k);
    if (n.type !== CRU) {
      const p = pilhaCartao(n.attrs);
      const semEste = [...p.slice(0, c.nivel), ...p.slice(c.nivel + 1)];
      tr.setNodeMarkup(pos, null, { ...n.attrs, ...attrsPilha(semEste), fonte: null });
    }
    pos += n.nodeSize;
  }
  const tinhaCursor = state.selection.$from.depth === 1 && state.selection.$from.index(0) === c.topo;
  if (c.node.content.size || c.ultimo === c.topo) {
    tr.setNodeMarkup(c.pos, LINHA, { recuo: c.node.attrs['recuo'], fonte: null, ...attrsPilha(fora) });
    if (tinhaCursor) tr.setSelection(TextSelection.create(tr.doc, c.pos + 1));
  } else {
    tr.delete(c.pos, c.pos + c.node.nodeSize);
    if (tinhaCursor) tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(c.pos + 1, tr.doc.content.size))));
  }
  return tr;
}

/**
 * Um card novo: com várias linhas selecionadas (ou uma linha escrita selecionada), elas vão para dentro
 * dele; senão, ele entra no lugar da linha vazia do cursor ou embaixo da linha (ou do card) do cursor,
 * com uma linha vazia dentro. O cursor fica no título.
 */
function novo(state: EditorState, jeito: CalloutLook): Transaction {
  const tr = state.tr.setMeta(CARTAO, true);
  const topo = (recuo: number) => TOPO.create({ recuo, tipo: jeito, cor: NEW_CALLOUT_COLOR, dobra: '' });
  const { from, to, empty } = state.selection;
  const alvos: [PMNode, number][] = [];
  // as linhas de que a seleção pega alguma coisa (a que ela só toca no começo ou no fim, não)
  if (!empty)
    state.doc.forEach((n, pos) => {
      const [de, ate] = n.isTextblock ? [pos + 1, pos + n.nodeSize - 1] : [pos, pos + n.nodeSize];
      if (ate > from && de < to) alvos.push([n, pos]);
    });
  const escritos = alvos.filter(([n]) => n.type !== TOPO && (n.textContent.trim() || n.isAtom));
  if (escritos.length) {
    // as linhas da seleção vão para dentro (a linha de cima de um card que estava nela, como texto)
    for (const [n, pos] of alvos) {
      if (n.type === TOPO) tr.setNodeMarkup(pos, LINHA, { recuo: 0, fonte: null, cartao: 0 });
      else if (n.type !== CRU) tr.setNodeMarkup(pos, null, { ...n.attrs, cartao: 0, fonte: null });
    }
    const at = alvos[0][1];
    tr.insert(at, topo(0));
    return tr.setSelection(TextSelection.create(tr.doc, at + 1)).scrollIntoView();
  }
  const i = indiceDe(state);
  const aqui = state.doc.maybeChild(i);
  let pos = 0;
  state.doc.forEach((n, p, k) => {
    if (k === i) pos = p;
  });
  const vazia = aqui?.type === LINHA && !aqui.content.size && aqui.attrs['cartao'] == null;
  const card = cardEm(state.doc, i);
  const at = vazia ? pos : card ? card.fim : pos + (aqui?.nodeSize ?? 0);
  if (vazia) tr.delete(pos, pos + aqui!.nodeSize);
  tr.insert(at, [topo(0), LINHA.create({ cartao: 0 })]);
  return tr.setSelection(TextSelection.create(tr.doc, at + 1)).scrollIntoView();
}

/** O comando de uma ação do menu "Card" da régua. */
export function acaoCartao(acao: AcaoCartao): Command {
  return (state, dispatch) => {
    if (acao === 'novo' || (typeof acao === 'object' && 'novo' in acao)) {
      if (dispatch) dispatch(novo(state, acao === 'novo' ? DEFAULT_CALLOUT : acao.novo));
      return true;
    }
    const i = indiceDe(state);
    const c = cardEm(state.doc, i);
    if (!c) return false;
    if (!dispatch) return true;
    if (acao === 'desfazer') {
      dispatch(desfazer(state, i).scrollIntoView());
      return true;
    }
    const attrs = 'jeito' in acao ? { tipo: acao.jeito } : 'cor' in acao ? { cor: acao.cor } : { dobra: acao.dobra };
    dispatch(state.tr.setNodeMarkup(c.pos, null, { ...c.node.attrs, ...attrs }).setMeta(CARTAO, true));
    return true;
  };
}
