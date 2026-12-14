import { SPEECH } from '../core/voz';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Cloud } from '../core/cloud-config';
import { CloudAccount } from '../core/cloud-account';
import { LocalData } from '../core/local-data';
import { Review, sanitizeReview } from '../core/review';
import { ReviewStore } from '../core/review-store';
import { SHARED_AUTO } from '../core/shared-store';
import { ReviewCard } from './review-card';
import { ReviewReader } from './review-reader';
import { VisualEditor } from './visual-editor/visual-editor';

/**
 * A trava de D7 (PLANO-TEXTO-UNICO.md; pedido do dono em 08/dez: "nunca mais a cartolina, editor visual e anotação
 * maximizada tenham chance de serem diferentes"). A mesma nota na anotação aberta (a régua, ui/review-reader.scss), no
 * Visual (ui/visual-editor/) e na cartolina do mural (ui/review-card.ts), com as regras de verdade de cada uma, na
 * mesma unidade (1rem) e na mesma largura de coluna: cada linha no mesmo lugar e com a mesma altura. Um pixel fora
 * quebra o teste: quem mexe numa das três sem mexer nas outras fica sabendo aqui. A prova da nota inteira, com os
 * widgets, é a por pixels (scripts/texto-unico-pixels.mjs).
 */

class MemoryData {
  private readonly map = new Map<string, string>();
  readonly where = 'local';
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  onExternalChange(): void {
    /* sem outras abas */
  }
  takeForeign(): null {
    return null;
  }
}

/**
 * Uma linha do texto por nó do Visual até o código (as linhas em branco são nós também); o código e a tabela, no fim,
 * se comparam inteiros. Nada que a leitura esconda e a escrita mostre (D4): sem spoiler, sem tarefa feita, sem card
 * que fecha.
 */
const TEXTO = [
  'Um roteiro de cinco dias, sem pressa.',
  'Num dia só: um roteiro **curto**, com *calma*, e ~~pressa~~ nenhuma; o ==essencial==, ((se der tempo)) e `tejo-2026`.',
  '',
  '# Dia 1',
  '## Antes de ir',
  '- [ ] Trocar euros',
  '  Pelo menos 200 em notas pequenas.',
  '- [ ] Baixar os mapas offline',
  '',
  '### Roteiro',
  '1. Belém e os pastéis',
  '2. Sintra',
  '   2.1. Palácio da Pena',
  '3. Alfama ao entardecer',
  '',
  '- Levar o carregador',
  '  - o de bolsa',
  '',
  '> A cidade é feita de escadas e de luz.',
  '> Vá com tempo.',
  '',
  '> [!aviso] Antes de embarcar',
  '> O trem para Sintra lota **depois das 10h**.',
  '> [!dica] O atalho do 28',
  '> Ele passa na porta do apartamento.',
  'Logo depois do card.',
  '',
  // o Vazio sem título: só o papel, com o texto no meio da folha clara (pedido do dono em 09/dez)
  '> [!blank]',
  '> Só o papel, sem a linha de cima.',
  '',
  // o card com ar dentro: os títulos, a linha em branco, a lista com descrição e a divisória (pedido do dono em 09/dez:
  // "Callouts com espaço bugam completamente")
  '> [!nota] Links',
  '> Para estudar.',
  '> ### Escrita de kanji',
  '> kanji.jitenon.jp',
  '>',
  '> ### Leitura',
  '> - satori',
  '>   As histórias simples.',
  '> - nhk easy',
  '> ---',
  '> No fim, a imersão.',
  '',
  // o card que abre e fecha com um título (o primeiro e o último do papel, na leitura)
  '> [!lista] Links',
  '> ### Escrita de kanji:',
  '> kanji.jitenon.jp',
  '>',
  '> ### Imersão',
  '',
  '> [!nota] Dois',
  '> ## Um título grande',
  '> E o texto.',
  '',
  // card, linha em branco e título (#, ##, ###) — e depois de card fechado (A6 de PLANO-EDITAR-NA-LEITURA.md)
  '> [!nota] Antes',
  '> O texto.',
  '',
  '## Um título',
  'Depois.',
  '> [!nota] Antes do H1',
  '> O texto.',
  '',
  '# Título grande',
  'Depois do H1.',
  '> [!nota] Antes do H3',
  '> O texto.',
  '',
  '### Rótulo',
  'Depois do H3.',
  '',
  // card dentro de card, com e sem título (A7 de PLANO-EDITAR-NA-LEITURA.md)
  '> [!info] Card de fora',
  '> Antes do interno.',
  '> > [!dica] Card dentro de card',
  '> > Texto do interno.',
  '> > [!aviso]',
  '> > Sem título próprio.',
  '> Depois do interno.',
  '',
  '> [!fala|lilas] Mio: Bom dia! Vamos ao castelo hoje?',
  '> [!fala|verde] Kenta: Vamos, mas **depois do café**.',
  '',
  '-# Preços de outubro de 2026, podem mudar.',
  '---',
  'Depois da divisória.',
  '```js',
  "const trem = { de: 'Sintra', para: 'Rossio' };",
  '```',
  '',
  '| Dia | Lugar | Custo |',
  '| --- | :---: | ---: |',
  '| Seg | Belém | 18 € |',
].join('\n');
/** Até aqui, uma linha do texto por nó do Visual (o código começa na linha seguinte). */
const LINHAS = TEXTO.split('\n').indexOf('```js');
const COLUNA = 520;

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

function nota(): Review {
  return sanitizeReview({
    id: 'texto-unico',
    kind: 'anotacoes',
    game: { name: 'Viagem a Lisboa', coverUrl: null, source: 'manual' },
    scores: { final: 0 },
    stock: 'creme',
    text: TEXTO,
    createdAt: '2026-12-09T10:00:00.000Z',
    updatedAt: '2026-12-09T10:00:00.000Z',
  })!;
}

type Lugar = { top: number; left: number; alto: number; semLetra: boolean };
type Medida = { linhas: Record<number, Lugar>; codigo: Lugar; tabela: Lugar };

/** A caixa do texto nas condições da comparação: a mesma unidade, a mesma coluna, sem teto, sem pendurar. */
function prepara(box: HTMLElement): void {
  for (const [k, v] of Object.entries({
    '--folha': '1rem',
    '--folha-escala': '1',
    '--e-texto': '1',
    '--lista-pendura': '0',
    'box-sizing': 'content-box',
    width: COLUNA + 'px',
    'max-width': 'none',
    'min-width': '0',
    'max-height': 'none',
    height: 'auto',
    overflow: 'visible',
    padding: '0',
    zoom: '1',
  }))
    box.style.setProperty(k, v, 'important');
  // sem giro, sem escala, sem a animação de abrir, sem teto em volta
  for (let e = box.parentElement; e && e !== document.body; e = e.parentElement) {
    for (const [k, v] of [['transform', 'none'], ['rotate', 'none'], ['scale', 'none'], ['translate', 'none'], ['zoom', '1'], ['animation', 'none'], ['transition', 'none'], ['max-height', 'none'], ['overflow', 'visible']]) e.style.setProperty(k, v, 'important');
  }
}

/**
 * A beirada da primeira letra à vista da linha (o que o olho vê: a caixa da linha é de cada tela, a da citação e a do
 * card têm a folga por dentro numa e por fora na outra); null na linha sem letra.
 */
function letra(e: Element): number | null {
  const andar = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
  for (let t = andar.nextNode() as Text | null; t; t = andar.nextNode() as Text | null) {
    const i = t.data.search(/\S/);
    // o que é só do leitor de tela ("A fazer:" na tarefa que não se marca) não está à vista
    if (i < 0 || t.parentElement?.closest('.sr-only')) continue;
    const r = document.createRange();
    r.setStart(t, i);
    r.setEnd(t, i + 1);
    const box = r.getClientRects()[0];
    if (box && box.width > 0) return box.left;
  }
  return null;
}

/** O lugar de cada coisa, contado do canto da primeira linha (o respiro de cima e dos lados é de cada tela). */
function mede(linhas: Map<number, Element>, codigo: Element, tabela: Element): Medida {
  const zero = linhas.get(0)!.getBoundingClientRect();
  const de = (e: Element): Lugar => {
    const r = e.getBoundingClientRect();
    const x = letra(e);
    return { top: r.top - zero.top, left: (x ?? r.left) - zero.left, alto: r.height, semLetra: x === null };
  };
  const out: Record<number, Lugar> = {};
  for (const [l, e] of linhas) out[l] = de(e);
  return { linhas: out, codigo: de(codigo), tabela: de(tabela) };
}

describe('a mesma nota na anotação aberta, no Visual e na cartolina (D7)', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: SPEECH, useValue: null },
        provideRouter([]),
        { provide: LocalData, useClass: MemoryData },
        { provide: SHARED_AUTO, useValue: false },
        { provide: Cloud, useValue: { ready: Promise.resolve(), config: signal({ api: 'https://api.teste', googleClientId: 'x' }) } },
        { provide: CloudAccount, useValue: { account: signal(null), signedIn: signal(false), request: async () => ({}) } },
      ],
    });
  });

  afterEach(() => {
    document.querySelectorAll('dialog').forEach((d) => d.open && d.close());
    localStorage.clear();
  });

  async function naLeitura(): Promise<Medida> {
    const fixture = TestBed.createComponent(ReviewReader);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const store = TestBed.inject(ReviewStore);
    store.add(nota());
    fixture.componentInstance.open(store.get('texto-unico')!);
    fixture.detectChanges();
    await fixture.whenStable();
    await espera(100);
    const box = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('dialog[open] .text')!;
    expect(box).withContext('a anotação aberta').not.toBeNull();
    prepara(box);
    await espera(50);
    const linhas = new Map<number, Element>();
    box.querySelectorAll('app-rich-text [data-l]').forEach((e) => {
      const l = +e.getAttribute('data-l')!;
      if (l < LINHAS && !linhas.has(l)) linhas.set(l, e);
    });
    const m = mede(linhas, box.querySelector('.codigo-peca')!, box.querySelector('table.tabela')!);
    fixture.destroy();
    return m;
  }

  async function noVisual(): Promise<Medida> {
    const fixture = TestBed.createComponent(VisualEditor);
    fixture.componentRef.setInput('texto', TEXTO);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    await fixture.whenStable();
    const box = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.vis-folha > .ProseMirror')!;
    prepara(box);
    // o que o Visual mede depois de se desenhar (o balão da Fala), também com a janela coberta
    await espera(300);
    const nos = [...box.children].filter((e) => !e.classList.contains('vis-cartao-pe'));
    const linhas = new Map<number, Element>();
    nos.slice(0, LINHAS).forEach((e, i) => linhas.set(i, e));
    const m = mede(linhas, box.querySelector('pre.codigo')!, box.querySelector('table')!);
    fixture.destroy();
    return m;
  }

  async function naCartolina(): Promise<Medida> {
    const fixture = TestBed.createComponent(ReviewCard);
    fixture.componentRef.setInput('review', nota());
    fixture.componentRef.setInput('preview', true);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    await fixture.whenStable();
    const box = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.nota-texto')!;
    prepara(box);
    await espera(100);
    const linhas = new Map<number, Element>();
    box.querySelectorAll('app-rich-text [data-l]').forEach((e) => {
      const l = +e.getAttribute('data-l')!;
      if (l < LINHAS && !linhas.has(l)) linhas.set(l, e);
    });
    const m = mede(linhas, box.querySelector('.codigo-peca')!, box.querySelector('table.tabela')!);
    fixture.destroy();
    return m;
  }

  /** Igual à régua (a anotação aberta) até menos de um pixel, linha por linha. */
  function confere(tela: string, m: Medida, regua: Medida): void {
    const nome = (l: number) => `${tela}, linha ${l}: ${TEXTO.split('\n')[l] || '(em branco)'}`;
    for (const [l, r] of Object.entries(regua.linhas)) {
      const x = m.linhas[+l];
      expect(x).withContext(nome(+l) + ' (falta)').toBeDefined();
      if (!x) continue;
      expect(Math.abs(x.top - r.top)).withContext(nome(+l) + ` (alto: ${x.top} e ${r.top})`).toBeLessThan(1);
      // a linha sem letra à vista (a de cima do Vazio sem título, escondida, que a leitura não tem) não tem beirada
      if (!x.semLetra && !r.semLetra) expect(Math.abs(x.left - r.left)).withContext(nome(+l) + ` (beirada: ${x.left} e ${r.left})`).toBeLessThan(1);
    }
    for (const k of ['codigo', 'tabela'] as const) {
      expect(Math.abs(m[k].top - regua[k].top)).withContext(`${tela}, ${k} (alto: ${m[k].top} e ${regua[k].top})`).toBeLessThan(1);
      expect(Math.abs(m[k].alto - regua[k].alto)).withContext(`${tela}, ${k} (altura: ${m[k].alto} e ${regua[k].alto})`).toBeLessThan(1);
    }
  }

  it('cada linha no mesmo lugar nas três: o texto, as listas, as tarefas, a citação, os cards, a Fala, a divisória, o código e a tabela', async () => {
    const regua = await naLeitura();
    // as linhas do texto todas, até o código (as em branco também têm âncora)
    expect(Object.keys(regua.linhas).length).toBe(LINHAS);
    confere('Visual', await noVisual(), regua);
    confere('cartolina', await naCartolina(), regua);
  });
});
