import { SPEECH } from '../core/voz';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Cloud } from '../core/cloud-config';
import { CloudAccount } from '../core/cloud-account';
import { LocalData } from '../core/local-data';
import { Review, sanitizeReview } from '../core/review';
import { ReviewStore } from '../core/review-store';
import { Settings } from '../core/settings';
import { SHARED_AUTO } from '../core/shared-store';
import { MAX_DECKS_PER_CARD } from '../core/study';
import { StudyStore } from '../core/study-store';
import { Confirm, ConfirmOptions } from './confirm';
import type { SavedEvent } from './saved-event';
import { ReviewReader } from './review-reader';
import { Toasts } from './toast';

/**
 * A folha dos Flashcards na escrita da leitura (PLANO-TELA-UNICA-EM-TUDO.md, R3b): os casos da aba Flashcard do editor de
 * sempre (`review-editor.flashcard.spec.ts`), refeitos na folha ao lado. A peça é a mesma (`app-flashcard-tab` e
 * `app-flashcard-preview`); o que muda é quem a monta: o grupo vem da linha das etiquetas, o verso é o texto escrito ali
 * mesmo, e o Salvar é o do pé.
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

function note(id: string, name: string, extra: Partial<Review> = {}): Review {
  return sanitizeReview({
    id,
    kind: 'anotacoes',
    category: 'Estudos',
    game: { name, coverUrl: null, source: 'manual' },
    scores: { final: 0 },
    status: 'finalizado',
    difficulty: 'nenhuma',
    verdict: null,
    text: 'Farinha, água e sal.',
    completedAt: '2026-03-14',
    stock: 'amarelo',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...extra,
  })!;
}

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('A folha dos Flashcards na escrita (ReviewReader, PLANO-TELA-UNICA-EM-TUDO.md, R3b)', () => {
  let fixture: ComponentFixture<ReviewReader>;
  let reader: ReviewReader;
  let el: HTMLElement;
  let store: ReviewStore;
  let study: StudyStore;
  let asked: string[];
  let events: SavedEvent[];

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: SPEECH, useValue: null },
        provideRouter([]),
        { provide: LocalData, useClass: MemoryData },
        { provide: SHARED_AUTO, useValue: false },
        { provide: Cloud, useValue: { ready: Promise.resolve(), config: signal(null) } },
        { provide: CloudAccount, useValue: { account: signal(null), signedIn: signal(false), request: async () => ({}), refresh: async () => undefined } },
      ],
    });
    asked = [];
    events = [];
    spyOn(TestBed.inject(Confirm), 'ask').and.callFake(async (o: ConfirmOptions) => {
      asked.push(o.title ?? "");
      return true;
    });
    const settings = TestBed.inject(Settings);
    settings.askNoCategory.set(false);
    settings.askNoTag.set(false);
    fixture = TestBed.createComponent(ReviewReader);
    reader = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    fixture.detectChanges();
    store = TestBed.inject(ReviewStore);
    study = TestBed.inject(StudyStore);
    reader.saved.subscribe((e) => events.push(e));
  });

  afterEach(() => {
    el.querySelectorAll('dialog').forEach((d) => d.open && d.close());
    TestBed.inject(Toasts).dismiss();
    study.pending.set(null);
    el.remove();
    localStorage.clear();
  });

  const dialog = () => el.querySelector<HTMLDialogElement>('dialog.reader')!;
  const q = <T extends HTMLElement = HTMLElement>(s: string) => dialog().querySelector<T>(s);
  const folha = () => q<HTMLElement>('aside.escrita-lado');
  const etq = (id: string) => q<HTMLButtonElement>(`.trilho-escrita .etq-trilho[data-trilho="${id}"]`)!;
  const panel = () => folha()!.querySelector<HTMLElement>('app-flashcard-tab')!;
  const stage = () => folha()?.querySelector<HTMLElement>('app-flashcard-preview') ?? null;
  const field = (id: string) => panel().querySelector<HTMLInputElement>(`[id^="${id}"]`);
  const deckBtn = (name: string) => [...panel().querySelectorAll<HTMLButtonElement>('button.adesivo')].find((b) => b.textContent!.trim() === name)!;
  const chips = () => [...panel().querySelectorAll('.adesivo.dentro .adesivo-nome')].map((e) => e.textContent!.trim());
  const all = () => [...panel().querySelectorAll('.adesivo-nome')].map((e) => e.textContent!.trim());
  const onWall = () => panel().querySelector('[role=switch]')!.getAttribute('aria-checked');
  const offers = () => [...panel().querySelectorAll<HTMLButtonElement>('.ofertas button')];
  const grupo = (g: string | null) => (reader as unknown as { nota: { noteCategory: { set(v: string | null): void } } }).nota.noteCategory.set(g);
  const escrevendo = () => !!q('.foot.escrevendo');

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    await Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null)));
    await wait(30);
    fixture.detectChanges();
    await fixture.whenStable();
  }
  /** Espera a folha da carta chegar (ela vem num pedaço à parte) e aparecer. */
  async function folhaDaCarta(): Promise<HTMLElement> {
    for (let i = 0; i < 80 && !(folha()?.querySelector('app-flashcard-tab') && !folha()!.hidden && !folha()!.classList.contains('chegando')); i++) {
      await wait(50);
      fixture.detectChanges();
    }
    await settle();
    return folha()!;
  }
  /** A anotação escrevendo, com a folha dos Flashcards aberta. */
  async function cartaDe(id: string): Promise<void> {
    expect(reader.escrever(store.get(id)!, 'flashcard')).toBeTrue();
    await settle();
    await folhaDaCarta();
  }
  async function transformar(): Promise<void> {
    panel().querySelector<HTMLButtonElement>('.vazia .virar')!.click();
    await settle();
  }
  async function type(id: string, v: string): Promise<void> {
    const i = field(id)!;
    i.value = v;
    i.dispatchEvent(new Event('input'));
    await settle();
  }
  async function salvar(): Promise<void> {
    q<HTMLButtonElement>('.pe-salvar')!.click();
    for (let i = 0; i < 12; i++) await settle();
  }

  it('"Transformar em flashcard" faz da anotação um flashcard: a frente nasce com o nome dela de dica', async () => {
    store.add(note('nsol', 'Sol (日)'));
    await cartaDe('nsol');
    expect(etq('flashcard').getAttribute('aria-label')).toContain('ainda não é um flashcard');
    expect(panel().textContent).toContain('ainda não é um flashcard');
    expect(panel().querySelector('.vazia .virar')!.textContent).toContain('Transformar em flashcard');
    expect(field('fc-titulo')).toBeNull();
    await transformar();
    expect(field('fc-titulo')!.placeholder).toBe('Sol (日)');
    expect(etq('flashcard').querySelector('.etq-marca')).withContext('o pontinho da carta').not.toBeNull();
  });

  it('a anotação que já existia vira carta ao salvar, com a frente e o baralho, e continua no mural', async () => {
    store.add(note('nsol', 'Sol (日)'));
    const deck = study.addDeck('Kanjis', 'amarelo', null, undefined, 'Estudos');
    study.lastDeck.set(deck);
    await cartaDe('nsol');
    await transformar();
    await type('fc-titulo', '日');
    await type('fc-subtitulo', 'sol, dia');
    expect(chips()).toEqual(['Kanjis']);
    expect(stage()!.querySelector('app-study-card .titulo')!.textContent!.trim()).toBe('日');
    expect(onWall()).toBe('true');
    await salvar();
    expect(escrevendo()).toBeFalse();
    const card = study.cardOf().get('nsol')!;
    expect(card.front).toEqual({ title: '日', subtitle: 'sol, dia' });
    expect(card.decks).toEqual([deck]);
    expect(card.wall).toBeTrue();
  });

  it('os Flashcards na mão limpa: nada de papel nem tracejado, o baralho escolhido no tom dele, o Deixar em red-deep; e nada passa da borda nem rola de lado, de 280 a 620px', async () => {
    store.add(note('nsol', 'Sol (日)'));
    const deck = study.addDeck('Kanjis', 'amarelo', null, undefined, 'Estudos');
    study.addDeck('Vocabulário do trabalho comprido', 'lilas', null, undefined, 'Estudos');
    study.addDeck('Verbos', 'verde', null, undefined, 'Estudos');
    study.lastDeck.set(deck);
    await cartaDe('nsol');
    await transformar();
    const fc = panel();
    expect(fc.querySelector('.papel, .btn-ink')).withContext('nada de papel').toBeNull();
    for (const e of fc.querySelectorAll<HTMLElement>(':is(.bloco, .pe, .foto, .link-btn, .adesivo, .mais, .campo, .interruptor, .acao)')) {
      expect(getComputedStyle(e).borderTopStyle).withContext(e.className).not.toBe('dashed');
      expect(getComputedStyle(e).rotate).withContext(e.className).toMatch(/^(none|0deg)$/);
    }
    const dentro = fc.querySelector<HTMLElement>('.adesivo.dentro')!;
    const fora = fc.querySelector<HTMLElement>('.adesivo:not(.dentro)')!;
    expect(getComputedStyle(dentro).borderRadius).toBe('999px');
    expect(getComputedStyle(dentro).backgroundColor).not.toBe(getComputedStyle(fora).backgroundColor);
    expect(getComputedStyle(fc.querySelector('.deixar')!).color).toBe('rgb(184, 29, 28)');
    fc.querySelector<HTMLButtonElement>('.mais')!.click();
    await settle();
    for (const w of [280, 386, 620]) {
      fc.style.width = `${w}px`;
      await settle();
      await new Promise((r) => requestAnimationFrame(r));
      const caixa = fc.getBoundingClientRect();
      const passam = [...fc.querySelectorAll<HTMLElement>('*')]
        .filter((e) => {
          const c = e.getBoundingClientRect();
          return c.width > 0 && (c.right > caixa.right + 1 || c.left < caixa.left - 1);
        })
        .map((e) => `${e.tagName.toLowerCase()}.${e.className}`);
      expect(passam).withContext(`${w}px: passa da borda`).toEqual([]);
      const rolam = [fc, ...fc.querySelectorAll<HTMLElement>('*')].filter((e) => e.scrollWidth > e.clientWidth + 1 && ['auto', 'scroll'].includes(getComputedStyle(e).overflowX));
      expect(rolam.length).withContext(`${w}px: rola de lado`).toBe(0);
    }
  });

  it('só os baralhos do grupo da anotação; trocado o grupo na linha, salvar sem escolher deixa a carta dormindo nos de antes', async () => {
    store.add(note('nsol', 'Sol'));
    const kanji = study.addDeck('Kanjis', 'amarelo', null, undefined, 'Estudos');
    study.addDeck('Redes', 'azul', null, undefined, 'Computação');
    study.addCard('nsol', [kanji], { title: '日' }, true);
    await cartaDe('nsol');
    expect(chips()).toEqual(['Kanjis']);
    expect(all()).not.toContain('Redes');
    grupo('Computação');
    await settle();
    expect(chips()).toEqual([]);
    expect(all()).toContain('Redes');
    expect(panel().querySelector('.dorme')!.textContent).toContain('Fora de Kanjis, do grupo Estudos');
    expect(onWall()).toBe('true');
    await salvar();
    expect(escrevendo()).toBeFalse();
    // o aviso de salvar sabe de onde ela saiu (o Desfazer devolve o grupo)
    expect(events.at(-1)!.slept).toEqual({ decks: ['Kanjis'], group: 'Estudos' });
    expect(store.get('nsol')!.category).toBe('Computação');
    expect(study.state().cards.find((c) => c.note === 'nsol')!.decks).toEqual([kanji]);
    expect(study.cardOf().get('nsol')!.decks).toEqual([]);
  });

  it('a carta que já existia não muda de baralho sozinha: trocado o grupo, ela dorme e ganha o "Pôr no Kana de Idiomas"', async () => {
    store.add(note('nsol', 'Sol'));
    const kana = study.addDeck('Kana', 'amarelo', null, undefined, 'Estudos');
    const twin = study.addDeck('kana', 'rosa', null, undefined, 'Idiomas');
    study.addDeck('Outro', 'azul', null, undefined, 'Idiomas');
    study.addCard('nsol', [kana], { title: '日' });
    study.answer('nsol', true, kana);
    await cartaDe('nsol');
    expect(offers()).toEqual([]);
    grupo('Idiomas');
    await settle();
    expect(chips()).toEqual([]);
    expect(panel().querySelector('.dorme')!.textContent).toContain('Fora de Kana, do grupo Estudos');
    expect(offers().map((b) => b.textContent!.trim())).toEqual(['Pôr no Kana de Idiomas']);
    offers()[0].click();
    await settle();
    expect(chips()).toEqual(['Kana']);
    expect(offers()).toEqual([]);
    await salvar();
    const card = study.state().cards.find((c) => c.note === 'nsol')!;
    expect(card.decks).toEqual([twin]);
    expect(card.stats.seen).toBe(1);
  });

  it('sem o toque, a carta fica guardada no baralho de antes; reaberta já no grupo novo, a oferta continua', async () => {
    store.add(note('nsol', 'Sol'));
    const kana = study.addDeck('Kana', 'amarelo', null, undefined, 'Estudos');
    study.addDeck('Kana', 'rosa', null, undefined, 'Idiomas');
    study.addCard('nsol', [kana]);
    await cartaDe('nsol');
    grupo('Idiomas');
    await settle();
    await salvar();
    expect(study.state().cards.find((c) => c.note === 'nsol')!.decks).toEqual([kana]);
    expect(study.cardOf().get('nsol')!.decks).toEqual([]);
    await cartaDe('nsol');
    expect(offers().map((b) => b.textContent!.trim())).toEqual(['Pôr no Kana de Idiomas']);
  });

  it('a anotação sem grupo não vira flashcard: a folha leva ao Grupo da linha; sem grupo de novo, o Salvar diz o que falta', async () => {
    store.add(note('nlua', 'Lua', { category: undefined }));
    study.addDeck('Kanjis', 'amarelo', null, undefined, 'Estudos');
    await cartaDe('nlua');
    expect(panel().querySelector('.vazia .virar')!.textContent).toContain('Escolher o grupo');
    expect(panel().querySelector('.vazia .sem-grupo')!.textContent).toContain('falta o grupo');
    panel().querySelector<HTMLButtonElement>('.vazia .virar')!.click();
    await settle();
    expect(folha()!.hidden).withContext('a folha fecha').toBeTrue();
    expect((reader as unknown as { parteAberta(): string | null }).parteAberta()).toBe('grupo');
    grupo('Estudos');
    etq('flashcard').click();
    await settle();
    await folhaDaCarta();
    await transformar();
    expect(chips()).toEqual(['Kanjis']);
    grupo(null);
    await settle();
    expect(panel().querySelector('.adesivo, .mais')).toBeNull();
    expect(panel().querySelector('app-study-deck-picker .sem-grupo')!.textContent).toContain('Escolha um grupo');
    etq('anotacao').click();
    await settle();
    await salvar();
    expect(escrevendo()).toBeTrue();
    expect(folha()!.hidden).withContext('a folha da carta volta').toBeFalse();
    expect(panel().querySelector('.erro')!.textContent).toContain('Esta anotação não tem grupo');
    expect(study.cardOf().has('nlua')).toBeFalse();
  });

  it('virando flashcard sem baralho, não salva: a folha volta e diz o que falta', async () => {
    store.add(note('nlua', 'Lua'));
    await cartaDe('nlua');
    await transformar();
    etq('anotacao').click();
    await settle();
    await salvar();
    expect(escrevendo()).toBeTrue();
    expect(etq('flashcard').getAttribute('aria-pressed')).toBe('true');
    expect(panel().querySelector('.erro')!.textContent).toContain('Escolha um baralho');
    expect(study.cardOf().has('nlua')).toBeFalse();
  });

  it('"Deixar de ser flashcard de estudos" tira dos Estudos ao salvar; o Editar pela carta abre na folha dela', async () => {
    store.add(note('nsol', 'Sol'));
    const deck = study.addDeck('Kanjis', 'amarelo', null, undefined, 'Estudos');
    study.addCard('nsol', [deck], { title: '日' }, true);
    await cartaDe('nsol');
    expect(etq('flashcard').getAttribute('aria-pressed')).toBe('true');
    expect(field('fc-titulo')!.value).toBe('日');
    expect(etq('flashcard').querySelector('.etq-marca')).not.toBeNull();
    panel().querySelector<HTMLButtonElement>('.pe .deixar')!.click();
    await settle();
    await salvar();
    expect(escrevendo()).toBeFalse();
    expect(study.cardOf().has('nsol')).toBeFalse();
  });

  it('"Deixar de ser flashcard de estudos" salvo avisa com Desfazer, e nenhum aviso de salvar o cobre', async () => {
    store.add(note('nsol', 'Sol'));
    const deck = study.addDeck('Kanjis', 'amarelo', null, undefined, 'Estudos');
    study.addCard('nsol', [deck], { title: '日' }, true);
    await cartaDe('nsol');
    panel().querySelector<HTMLButtonElement>('.pe .deixar')!.click();
    await settle();
    await salvar();
    const toasts = TestBed.inject(Toasts);
    expect(toasts.current()!.text).toContain('saiu dos Flashcards');
    // sozinha, a leitura salva calada: nada cobre o aviso da carta
    expect(events.every((e) => e.acted || !e.slept)).toBeTrue();
    toasts.current()!.action!.run();
    expect(study.cardOf().has('nsol')).toBeTrue();
  });

  it('só o flashcard mudou: a anotação fica como está, sem hora nova', async () => {
    store.add(note('nsol', 'Sol'));
    const deck = study.addDeck('Kanjis', 'amarelo', null, undefined, 'Estudos');
    study.addCard('nsol', [deck], { title: '日' }, true);
    const before = store.get('nsol')!;
    await cartaDe('nsol');
    await type('fc-subtitulo', 'nichi');
    await salvar();
    expect(escrevendo()).toBeFalse();
    expect(study.cardOf().get('nsol')!.front.subtitle).toBe('nichi');
    expect(store.get('nsol')).toBe(before);
  });

  it('os baralhos do grupo ficam à vista: um toque liga, outro desliga, e nada muda de lugar', async () => {
    store.add(note('nsol', 'Sol'));
    const kanji = study.addDeck('Kanjis', 'amarelo', null, undefined, 'Estudos');
    const quimica = study.addDeck('Química', 'azul', null, undefined, 'Estudos');
    const vazio = study.addDeck('Vazio', 'verde', null, undefined, 'Estudos');
    study.addCard('nsol', [kanji], {}, true);
    await cartaDe('nsol');
    const order = all();
    expect(deckBtn('Kanjis').getAttribute('aria-pressed')).toBe('true');
    expect(deckBtn('Vazio').getAttribute('aria-pressed')).toBe('false');
    deckBtn('Vazio').click();
    await settle();
    deckBtn('Química').click();
    await settle();
    expect(all()).toEqual(order);
    expect(chips().length).toBe(3);
    deckBtn('Química').click();
    await settle();
    deckBtn('Química').click();
    await settle();
    await salvar();
    expect(study.cardOf().get('nsol')!.decks).toEqual([kanji, vazio, quimica]);
  });

  it('"Novo baralho" abre o campo, cria no grupo da anotação e já liga o baralho novo', async () => {
    store.add(note('nsol', 'Sol'));
    study.addCard('nsol', [study.addDeck('Kanjis', 'amarelo', null, undefined, 'Estudos')], {}, true);
    await cartaDe('nsol');
    panel().querySelector<HTMLButtonElement>('.mais')!.click();
    await settle();
    panel().querySelector<HTMLInputElement>('.campo-novo input')!.value = 'Verbos';
    panel().querySelector<HTMLButtonElement>('.novo .tinta')!.click();
    await settle();
    expect(chips()).toEqual(['Kanjis', 'Verbos']);
    expect(study.decks().find((d) => d.name === 'Verbos')!.group).toBe('Estudos');
  });

  it('no limite de baralhos, os que estão fora não ligam mais e o Novo baralho sai', async () => {
    store.add(note('nsol', 'Sol'));
    const ids = Array.from({ length: MAX_DECKS_PER_CARD }, (_, i) => study.addDeck(`B${i}`, 'amarelo', null, undefined, 'Estudos'));
    study.addDeck('Fora', 'azul', null, undefined, 'Estudos');
    study.addCard('nsol', ids, {}, true);
    await cartaDe('nsol');
    expect(deckBtn('Fora').disabled).toBeTrue();
    expect(panel().querySelector('.mais')).toBeNull();
  });

  it('os baralhos de outro grupo em que ele dorme não contam para o limite', async () => {
    store.add(note('nsol', 'Sol'));
    const old = Array.from({ length: MAX_DECKS_PER_CARD }, (_, i) => study.addDeck(`Antigo ${i}`, 'amarelo', null, undefined, 'Estudos'));
    study.addDeck('Novo', 'azul', null, undefined, 'Idiomas');
    study.addCard('nsol', old, {}, true);
    await cartaDe('nsol');
    grupo('Idiomas');
    await settle();
    expect(deckBtn('Novo').disabled).toBeFalse();
    expect(panel().querySelector('.mais')).not.toBeNull();
  });

  it('o palco mostra a frente e o verso com o que está sendo escrito, sem salvar; voltando ao texto, a folha sai', async () => {
    store.add(note('nsol', 'Sol', { text: 'Texto salvo' }));
    study.addCard('nsol', [study.addDeck('Kanjis', 'amarelo', null, undefined, 'Estudos')], { title: '日' }, true);
    await cartaDe('nsol');
    (reader as unknown as { rascunho: { set(v: string): void } }).rascunho.set('Texto ainda sem salvar');
    await settle();
    expect([...stage()!.querySelectorAll('.rotulo-lado')].map((n) => n.textContent!.trim())).toEqual(['Frente', 'Verso']);
    expect(stage()!.querySelector('app-study-card .titulo')!.textContent!.trim()).toBe('日');
    expect(stage()!.querySelector('article .verso-texto')!.textContent).toContain('Texto ainda sem salvar');
    await type('fc-titulo', '月');
    expect(stage()!.querySelector('app-study-card .titulo')!.textContent!.trim()).toBe('月');
    expect(stage()!.querySelector('article .verso-titulo')!.textContent!.trim()).toBe('Sol');
    expect(stage()!.querySelector<HTMLElement>('article .verso-resposta')!.inert).toBeTrue();
    etq('anotacao').click();
    await settle();
    expect(folha()!.hidden).toBeTrue();
    expect(store.get('nsol')!.text).toBe('Texto salvo');
  });

  it('o nome de cada lado leva a quem o edita: a frente, ao título; o verso, de volta ao texto', async () => {
    store.add(note('nsol', 'Sol'));
    study.addCard('nsol', [study.addDeck('Kanjis', 'amarelo', null, undefined, 'Estudos')], {}, true);
    await cartaDe('nsol');
    const sides = () => [...stage()!.querySelectorAll<HTMLButtonElement>('button.rotulo-lado')];
    sides()[0].click();
    await settle();
    expect(document.activeElement).toBe(field('fc-titulo'));
    sides()[1].click();
    await settle();
    expect(folha()!.hidden).toBeTrue();
    expect(etq('anotacao').getAttribute('aria-pressed')).toBe('true');
  });

  it('ainda não sendo flashcard, o palco mostra os dois lados apagados e sem levar a lugar nenhum', async () => {
    store.add(note('nsol', 'Sol'));
    await cartaDe('nsol');
    expect(stage()!.querySelector('.par.ainda-nao')).not.toBeNull();
    expect(stage()!.querySelector('button.rotulo-lado')).toBeNull();
    expect(stage()!.querySelector('app-study-card .titulo')!.textContent!.trim()).toBe('Sol');
  });

  it('a anotação nova, ainda sem nome: os dois lados dizem "Sem nome", e o verso não fica com o título vazio', async () => {
    reader.criar({ category: 'Estudos' });
    await settle();
    for (let i = 0; i < 40 && !q('.trilho-escrita .etq-trilho[data-trilho="flashcard"]'); i++) await wait(50);
    etq('flashcard').click();
    await settle();
    await folhaDaCarta();
    expect(stage()!.querySelector('app-study-card .titulo')!.textContent!.trim()).toBe('Sem nome');
    expect(stage()!.querySelector('article .verso-titulo')!.textContent!.trim()).toBe('Sem nome');
    expect(stage()!.querySelector('article .verso-vazio')!.textContent).toContain('não tem texto');
  });

  it('faltando o baralho, o nome dele já pede, antes do erro de salvar; sem nenhum no grupo, pede para criar', async () => {
    store.add(note('nsol', 'Sol'));
    await cartaDe('nsol');
    await transformar();
    expect(panel().querySelector('.falta')!.textContent).toBe('crie um');
    study.addDeck('Kanjis', 'amarelo', null, undefined, 'Estudos');
    study.addDeck('Verbos', 'rosa', null, undefined, 'Estudos');
    await settle();
    expect(panel().querySelector('.falta')!.textContent).toBe('escolha um');
    deckBtn('Kanjis').click();
    await settle();
    expect(panel().querySelector('.falta')).toBeNull();
  });

  it('a linha do verso diz o que ele é e leva de volta ao texto', async () => {
    store.add(note('nsol', 'Sol'));
    study.addCard('nsol', [study.addDeck('Kanjis', 'amarelo', null, undefined, 'Estudos')], {}, true);
    await cartaDe('nsol');
    expect(panel().querySelector('.verso-txt')!.textContent).toBe('A anotação inteira');
    panel().querySelector<HTMLButtonElement>('.linha-so .acao')!.click();
    await settle();
    expect(folha()!.hidden).toBeTrue();
    expect(escrevendo()).toBeTrue();
  });

  it('a imagem por link: o campo só abre pedido, recusa o que não é https, e o Esc fecha só ele, sem sair da escrita', async () => {
    store.add(note('nsol', 'Sol'));
    study.addCard('nsol', [study.addDeck('Kanjis', 'amarelo', null, undefined, 'Estudos')], {}, true);
    await cartaDe('nsol');
    const link = () => panel().querySelector<HTMLInputElement>('.link input');
    expect(link()).toBeNull();
    panel().querySelector<HTMLButtonElement>('.link-btn')!.click();
    await settle();
    link()!.value = 'http://errado.com/a.png';
    link()!.dispatchEvent(new Event('change'));
    await settle();
    expect(panel().querySelector('.erro')!.textContent).toContain('https://');
    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    const open = link()!;
    open.dispatchEvent(esc);
    open.dispatchEvent(new Event('change'));
    await settle();
    expect(esc.defaultPrevented).toBeTrue();
    expect(link()).toBeNull();
    expect(panel().querySelector('.erro')).toBeNull();
    expect(dialog().open).toBeTrue();
    expect(folha()!.hidden).withContext('a folha continua').toBeFalse();
    expect(escrevendo()).toBeTrue();
    panel().querySelector<HTMLButtonElement>('.link-btn')!.click();
    await settle();
    link()!.value = 'https://certo.com/a.png';
    link()!.dispatchEvent(new Event('change'));
    await settle();
    expect(link()).toBeNull();
    expect(panel().querySelector('.foto')!.textContent).toContain('Tirar imagem');
    await salvar();
    expect(study.cardOf().get('nsol')!.front.image).toBe('https://certo.com/a.png');
  });

  it('só o flashcard mudou e a privada entrou num baralho público: o aviso continua vindo', async () => {
    store.add(note('nsol', 'Sol', { private: true }));
    const deck = study.addDeck('Kanjis', 'amarelo', null, undefined, 'Estudos');
    const pub = study.addDeck('Público', 'azul', null, undefined, 'Estudos');
    study.updateDeck(pub, { public: true });
    study.addCard('nsol', [deck], {}, true);
    await cartaDe('nsol');
    deckBtn('Público').click();
    await settle();
    await salvar();
    expect(events.length).toBe(1);
    expect(events[0].onlyPlace).toBeTrue();
    expect(events[0].privateInPublic).toBeTrue();
  });

  it('o progresso aparece recolhido depois da primeira resposta; "Recomeçar o progresso" pergunta e o flashcard volta a Desconhecido', async () => {
    store.add(note('nsol', 'Sol'));
    const deck = study.addDeck('Kanjis', 'amarelo', null, undefined, 'Estudos');
    study.addCard('nsol', [deck], { title: '日' }, true);
    await cartaDe('nsol');
    expect(panel().querySelector('app-study-report')).toBeNull();
    study.answer('nsol', true, deck);
    study.answer('nsol', false, deck);
    await settle();
    const report = panel().querySelector('app-study-report')!;
    expect(panel().querySelector('.progresso')!.hasAttribute('open')).toBeFalse();
    expect(panel().querySelector('.progresso .resumo')!.textContent).toBe('Novo · visto 2 vezes');
    expect(report.querySelector('.contas')!.textContent!.replace(/\s+/g, ' ')).toContain('Visto 2 vezes · acertou 1 · errou 1');
    panel().querySelector<HTMLButtonElement>('.recomecar')!.click();
    await wait(0);
    await settle();
    expect(asked).toContain('Recomeçar o progresso?');
    const card = study.cardOf().get('nsol')!;
    expect(card.srs.state).toBe('nova');
    expect(card.stats.seen).toBe(0);
    expect(panel().querySelector('app-study-report')).toBeNull();
    const toast = TestBed.inject(Toasts).current()!;
    expect(toast.text).toBe('O progresso do flashcard recomeçou');
    toast.action!.run();
    expect(study.cardOf().get('nsol')!.stats.seen).toBe(2);
    expect(escrevendo()).withContext('recomeçar não sai da escrita').toBeTrue();
  });
});
