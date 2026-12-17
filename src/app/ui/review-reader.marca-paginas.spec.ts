import { SPEECH } from '../core/voz';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Cloud } from '../core/cloud-config';
import { CloudAccount } from '../core/cloud-account';
import { Review, sanitizeReview } from '../core/review';
import { ReviewStore } from '../core/review-store';
import { SHARED_AUTO } from '../core/shared-store';
import { ReviewReader } from './review-reader';

/**
 * Os marca-páginas na leitura (PLANO-MARCA-PAGINAS.md, rodada 2): as fitas ficam na altura das linhas marcadas, o
 * remendo "Marcar" da seleção marca a linha do trecho (e a anotação é salva com a hora nova, para a sincronização), e
 * quem visita só vê as fitas, sem marcar.
 */

const KEY = 'mural-de-jogos:anotacoes:v1';
const T = '2026-12-16T10:00:00.000Z';
const paras = Array.from({ length: 6 }, (_, i) => `Parágrafo ${i + 1}: um texto de estudo para marcar onde se estava.`);

function nota(extra: Partial<Review> = {}): Review {
  return sanitizeReview({
    id: 'nota-marcada-01',
    kind: 'anotacoes',
    game: { name: 'Leitura comprida', coverUrl: null, source: 'manual' },
    text: ['# Capítulo 1', ...paras].join('\n'),
    completedAt: '2026-12-16',
    bookmarks: [{ id: 'bmarca000001', line: 3, text: paras[2], at: T, note: 'Parei aqui', public: true }],
    createdAt: T,
    updatedAt: T,
    ...extra,
  })!;
}

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('Os marca-páginas na leitura (ReviewReader, PLANO-MARCA-PAGINAS.md)', () => {
  let fixture: ComponentFixture<ReviewReader>;
  let reader: ReviewReader;
  let el: HTMLElement;

  function monta(): void {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: SPEECH, useValue: null },
        provideRouter([]),
        { provide: SHARED_AUTO, useValue: false },
        { provide: Cloud, useValue: { ready: Promise.resolve(), config: signal(null) } },
        { provide: CloudAccount, useValue: { account: signal(null), signedIn: signal(false), request: async () => ({}), refresh: async () => undefined } },
      ],
    });
    fixture = TestBed.createComponent(ReviewReader);
    reader = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    fixture.detectChanges();
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => {
    getSelection()?.removeAllRanges();
    el?.querySelectorAll('dialog').forEach((d) => d.open && d.close());
    el?.remove();
    localStorage.clear();
  });

  const dialog = () => el.querySelector<HTMLDialogElement>('dialog.reader')!;
  const fitas = () => [...dialog().querySelectorAll<HTMLElement>('app-marca-paginas .fita:not(.fantasma):not(.longe)')];
  const linha = (n: number) => [...dialog().querySelectorAll<HTMLElement>('.text [data-l]')].find((e) => e.textContent?.startsWith(paras[n - 1]))!;

  async function settle(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
      // (a leitura entra crescendo: as medidas valem depois da entrada)
      await Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null)));
      await wait(40);
    }
  }

  /** A linha no meio da folha (a janela dos testes é baixa: a nota não cabe inteira). */
  async function aVista(e: HTMLElement): Promise<void> {
    const body = dialog().querySelector<HTMLElement>('.body')!;
    body.style.scrollBehavior = 'auto';
    e.scrollIntoView({ block: 'center' });
    body.dispatchEvent(new Event('scroll'));
    await settle();
  }

  function seleciona(e: HTMLElement): void {
    const t = document.createTreeWalker(e, NodeFilter.SHOW_TEXT).nextNode() as Text;
    const r = document.createRange();
    r.setStart(t, 0);
    r.setEnd(t, t.length);
    getSelection()!.removeAllRanges();
    getSelection()!.addRange(r);
    document.dispatchEvent(new Event('selectionchange'));
  }

  it('a fita fica na altura da linha marcada, com o nome e o bilhete para o leitor de tela', async () => {
    localStorage.setItem(KEY, JSON.stringify([nota()]));
    monta();
    reader.open(TestBed.inject(ReviewStore).get('nota-marcada-01')!);
    await settle();
    await aVista(linha(3));
    const [fita] = fitas();
    expect(fita).withContext('a fita marcada').toBeTruthy();
    expect(fita.getAttribute('aria-label')).toContain('Parágrafo 3');
    expect(fita.getAttribute('aria-label')).toContain('Parei aqui (público)');
    const meio = (x: Element) => {
      const r = x.getBoundingClientRect();
      return r.top + r.height / 2;
    };
    const l3 = linha(3).getBoundingClientRect();
    expect(meio(fita)).toBeGreaterThan(l3.top);
    expect(meio(fita)).toBeLessThan(l3.bottom);
  });

  it('o remendo "Marcar" da seleção marca a linha do trecho e salva a anotação com a hora nova', async () => {
    localStorage.setItem(KEY, JSON.stringify([nota()]));
    monta();
    const store = TestBed.inject(ReviewStore);
    reader.open(store.get('nota-marcada-01')!);
    await settle();
    await aVista(linha(5));
    seleciona(linha(5));
    await wait(260);
    await settle();
    const marcar = dialog().querySelector<HTMLButtonElement>('.remendos .marcar');
    expect(marcar).withContext('o remendo Marcar').toBeTruthy();
    marcar!.click();
    await settle();
    const salva = store.get('nota-marcada-01')!;
    expect(salva.bookmarks?.length).toBe(2);
    const nova = salva.bookmarks!.find((b) => b.id !== 'bmarca000001')!;
    expect(nova.line).toBe(5);
    expect(nova.public).withContext('nasce privada').toBeUndefined();
    expect(salva.updatedAt > T).withContext('a sincronização vê a mudança').toBeTrue();
    expect(fitas().length).toBe(2);
  });

  it('quem visita vê as fitas e não marca: sem o remendo Marcar e sem a fita fantasma', async () => {
    monta();
    reader.open(nota(), 'amiga');
    await settle();
    expect(fitas().length).toBe(1);
    seleciona(linha(5));
    await wait(260);
    await settle();
    expect(dialog().querySelector('.remendos .marcar')).toBeNull();
    linha(5).dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', clientY: linha(5).getBoundingClientRect().top + 4 }));
    await wait(60);
    await settle();
    expect(dialog().querySelector('app-marca-paginas .fantasma')).toBeNull();
  });

  it('tocar na fita abre o bilhete: a cor, a nota e quem vê mudam a fita, e o Esc fecha só ele', async () => {
    localStorage.setItem(KEY, JSON.stringify([nota()]));
    monta();
    const store = TestBed.inject(ReviewStore);
    reader.open(store.get('nota-marcada-01')!);
    await settle();
    fitas()[0].click();
    await settle();
    const bilhete = () => dialog().querySelector<HTMLElement>('app-marca-paginas .bilhete');
    expect(bilhete()).withContext('o bilhete').toBeTruthy();
    expect(bilhete()!.querySelectorAll('.cor').length).toBe(10);
    [...bilhete()!.querySelectorAll<HTMLButtonElement>('.cor')].find((c) => c.title === 'Azul')!.click();
    await settle();
    const campo = bilhete()!.querySelector<HTMLInputElement>('input')!;
    campo.value = 'Voltar aqui';
    bilhete()!.querySelectorAll<HTMLButtonElement>('.segmento')[0].click();
    await settle();
    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    bilhete()!.dispatchEvent(esc);
    await settle();
    expect(bilhete()).withContext('fechou').toBeNull();
    expect(esc.defaultPrevented).withContext('a leitura fica aberta').toBeTrue();
    expect(dialog().open).toBeTrue();
    const [b] = store.get('nota-marcada-01')!.bookmarks!;
    expect(b.color).toBe('azul');
    expect(b.note).toBe('Voltar aqui');
    expect(b.public).withContext('virou só sua').toBeUndefined();
  });

  it('o Apagar do bilhete tira a fita', async () => {
    localStorage.setItem(KEY, JSON.stringify([nota()]));
    monta();
    const store = TestBed.inject(ReviewStore);
    reader.open(store.get('nota-marcada-01')!);
    await settle();
    fitas()[0].click();
    await settle();
    dialog().querySelector<HTMLButtonElement>('.bilhete .perigo')!.click();
    await settle();
    expect(store.get('nota-marcada-01')!.bookmarks).toBeUndefined();
    expect(fitas().length).toBe(0);
  });

  // (a crítica do fim: o teclado não perde a nota nem o foco, e anda pelas fitas na ordem do texto)
  const duas = () =>
    nota({
      bookmarks: [
        { id: 'bmarca000005', line: 5, text: paras[4], at: T },
        { id: 'bmarca000002', line: 2, text: paras[1], at: T },
      ],
    });

  it('as fitas seguem a ordem do texto (o Tab e o leitor de tela), não a em que foram criadas', async () => {
    localStorage.setItem(KEY, JSON.stringify([duas()]));
    monta();
    reader.open(TestBed.inject(ReviewStore).get('nota-marcada-01')!);
    await settle();
    expect(fitas().map((f) => f.getAttribute('data-fita'))).toEqual(['bmarca000002', 'bmarca000005']);
  });

  it('ir para outra fita com o bilhete aberto guarda a nota escrita na de antes', async () => {
    localStorage.setItem(KEY, JSON.stringify([duas()]));
    monta();
    const store = TestBed.inject(ReviewStore);
    reader.open(store.get('nota-marcada-01')!);
    await settle();
    fitas()[0].click();
    await settle();
    dialog().querySelector<HTMLInputElement>('.bilhete input')!.value = 'Escrita e largada';
    // (o Enter numa fita é o clique dela; o clique do mouse fora fecharia antes, pela captura)
    fitas()[1].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await settle();
    expect(store.get('nota-marcada-01')!.bookmarks!.find((b) => b.id === 'bmarca000002')!.note).toBe('Escrita e largada');
    expect(dialog().querySelector('.bilhete')).withContext('o bilhete da outra abriu').toBeTruthy();
  });

  it('o Apagar pelo teclado põe o foco na fita vizinha, e a última devolve o foco ao título', async () => {
    localStorage.setItem(KEY, JSON.stringify([duas()]));
    monta();
    const store = TestBed.inject(ReviewStore);
    reader.open(store.get('nota-marcada-01')!);
    await settle();
    for (const [sobra, foco] of [
      [1, 'bmarca000005'],
      [0, null],
    ] as const) {
      fitas()[0].click();
      await settle();
      const apagar = dialog().querySelector<HTMLButtonElement>('.bilhete .perigo')!;
      apagar.focus();
      apagar.click();
      await settle();
      expect(store.get('nota-marcada-01')!.bookmarks?.length ?? 0).toBe(sobra);
      if (foco) expect(document.activeElement?.getAttribute('data-fita')).toBe(foco);
      else expect(document.activeElement?.matches('h2.title')).withContext('o título da leitura').toBeTrue();
    }
  });

  it('na anotação privada, a fita não oferece "quem vê": só você vê', async () => {
    localStorage.setItem(KEY, JSON.stringify([nota({ private: true } as Partial<Review>)]));
    monta();
    reader.open(TestBed.inject(ReviewStore).get('nota-marcada-01')!);
    await settle();
    fitas()[0].click();
    await settle();
    expect(dialog().querySelector('.bilhete .cor')).toBeTruthy();
    expect(dialog().querySelector('.bilhete .quem')).toBeNull();
  });

  it('quem visita toca na fita e lê a nota dela, sem mudar nada', async () => {
    monta();
    reader.open(nota(), 'amiga');
    await settle();
    fitas()[0].click();
    await settle();
    const bilhete = dialog().querySelector<HTMLElement>('.bilhete')!;
    expect(bilhete.textContent).toContain('Parei aqui');
    expect(bilhete.querySelector('button, input')).toBeNull();
  });

  it('a fita que rolou para fora da vista fica presa no alto da folha, e tocar nela volta até a linha', async () => {
    const longo = Array.from({ length: 80 }, (_, i) => `Linha ${i + 1} de um texto bem comprido.`);
    localStorage.setItem(KEY, JSON.stringify([nota({ text: longo.join('\n'), bookmarks: [{ id: 'bmarca000001', line: 2, text: longo[2], at: T }] })]));
    monta();
    reader.open(TestBed.inject(ReviewStore).get('nota-marcada-01')!);
    await settle();
    const body = dialog().querySelector<HTMLElement>('.body')!;
    expect(dialog().querySelector('.fita.longe')).withContext('à vista, nada preso').toBeNull();
    body.scrollTop = body.scrollHeight;
    body.dispatchEvent(new Event('scroll'));
    await settle();
    const presa = dialog().querySelector<HTMLButtonElement>('.fita.longe.acima');
    expect(presa).withContext('presa no alto').toBeTruthy();
    expect(presa!.getAttribute('aria-label')).toContain('Ir para o marca-página acima');
    const alto = presa!.getBoundingClientRect().top - body.getBoundingClientRect().top;
    expect(alto).toBeGreaterThanOrEqual(-1);
    expect(alto).toBeLessThan(40);
    // (a rolagem suave não anda com a janela dos testes coberta: a conta é a do pedido)
    spyOn(body, 'scrollTo').and.callFake(((o: ScrollToOptions) => (body.scrollTop = o.top ?? 0)) as typeof body.scrollTo);
    presa!.click();
    body.dispatchEvent(new Event('scroll'));
    await settle();
    expect(dialog().querySelector('.fita.longe')).withContext('de volta à vista').toBeNull();
  });

  it('o "Marcar onde estou" do Mais marca a primeira linha à vista, sem mouse, e põe o foco na fita', async () => {
    const longo = Array.from({ length: 80 }, (_, i) => `Linha ${i + 1} de um texto bem comprido.`);
    localStorage.setItem(KEY, JSON.stringify([nota({ text: longo.join('\n'), bookmarks: undefined })]));
    monta();
    const store = TestBed.inject(ReviewStore);
    reader.open(store.get('nota-marcada-01')!);
    await settle();
    const r = reader as unknown as { moreItems(): { id: string }[]; onMore(id: string): void };
    expect(r.moreItems().some((i) => i.id === 'marcar')).toBeTrue();
    const body = dialog().querySelector<HTMLElement>('.body')!;
    const alvo = [...dialog().querySelectorAll<HTMLElement>('.text [data-l]')].find((e) => e.textContent?.startsWith('Linha 30 '))!;
    body.style.scrollBehavior = 'auto';
    body.scrollTop += alvo.getBoundingClientRect().top - body.getBoundingClientRect().top;
    body.dispatchEvent(new Event('scroll'));
    await settle();
    r.onMore('marcar');
    await settle();
    const [b] = store.get('nota-marcada-01')!.bookmarks!;
    expect(b.text).toBe('Linha 30 de um texto bem comprido.');
    expect(document.activeElement?.getAttribute('data-fita')).toBe(b.id);
  });

  it('tocar na margem ao lado de uma linha mostra o convite, e o segundo toque marca; tocar no texto não marca', async () => {
    localStorage.setItem(KEY, JSON.stringify([nota({ bookmarks: undefined })]));
    monta();
    const store = TestBed.inject(ReviewStore);
    reader.open(store.get('nota-marcada-01')!);
    await settle();
    await aVista(linha(4));
    const body = dialog().querySelector<HTMLElement>('.body')!;
    const texto = dialog().querySelector<HTMLElement>('.text')!;
    const toca = async (x: number, alvo: HTMLElement = body) => {
      const r = linha(4).getBoundingClientRect();
      alvo.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: r.top + 6 }));
      await settle();
    };
    const margem = texto.getBoundingClientRect().left - 6;
    // no texto: nada
    await toca(linha(4).getBoundingClientRect().left + 20, linha(4));
    expect(dialog().querySelector('app-marca-paginas .fantasma')).toBeNull();
    // o primeiro toque na margem: só o convite, nada gravado
    await toca(margem);
    expect(dialog().querySelector('app-marca-paginas .fantasma.convite')).withContext('o convite').toBeTruthy();
    expect(store.get('nota-marcada-01')!.bookmarks).withContext('ainda nada').toBeUndefined();
    // o segundo, na mesma linha: marca
    await toca(margem);
    const [b] = store.get('nota-marcada-01')!.bookmarks!;
    expect(b.line).toBe(4);
    expect(fitas().length).toBe(1);
    // na linha já marcada, o toque na margem abre o bilhete
    await toca(margem);
    expect(dialog().querySelector('app-marca-paginas .bilhete')).withContext('o bilhete').toBeTruthy();
  });

  it('um toque fora da margem tira o convite', async () => {
    localStorage.setItem(KEY, JSON.stringify([nota({ bookmarks: undefined })]));
    monta();
    reader.open(TestBed.inject(ReviewStore).get('nota-marcada-01')!);
    await settle();
    await aVista(linha(2));
    const body = dialog().querySelector<HTMLElement>('.body')!;
    const y = linha(2).getBoundingClientRect().top + 6;
    body.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: dialog().querySelector('.text')!.getBoundingClientRect().left - 6, clientY: y }));
    await settle();
    expect(dialog().querySelector('app-marca-paginas .fantasma.convite')).toBeTruthy();
    linha(5).dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: linha(5).getBoundingClientRect().left + 20, clientY: linha(5).getBoundingClientRect().top + 6 }));
    await settle();
    expect(dialog().querySelector('app-marca-paginas .fantasma')).toBeNull();
    expect(TestBed.inject(ReviewStore).get('nota-marcada-01')!.bookmarks).toBeUndefined();
  });

  it('selecionar um trecho e soltar o mouse na margem não marca', async () => {
    localStorage.setItem(KEY, JSON.stringify([nota({ bookmarks: undefined })]));
    monta();
    reader.open(TestBed.inject(ReviewStore).get('nota-marcada-01')!);
    await settle();
    await aVista(linha(3));
    seleciona(linha(3));
    const body = dialog().querySelector<HTMLElement>('.body')!;
    const x = dialog().querySelector('.text')!.getBoundingClientRect().left - 6;
    const y = linha(3).getBoundingClientRect().top + 6;
    for (let i = 0; i < 2; i++) body.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: y }));
    await settle();
    expect(TestBed.inject(ReviewStore).get('nota-marcada-01')!.bookmarks).toBeUndefined();
  });

  it('quem visita toca na margem e nada acontece', async () => {
    monta();
    reader.open(nota(), 'amiga');
    await settle();
    await aVista(linha(5));
    const body = dialog().querySelector<HTMLElement>('.body')!;
    body.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: dialog().querySelector('.text')!.getBoundingClientRect().left - 6, clientY: linha(5).getBoundingClientRect().top + 6 }));
    await settle();
    expect(dialog().querySelector('app-marca-paginas .fantasma')).toBeNull();
  });

  it('quem visita não tem o "Marcar onde estou"', async () => {
    monta();
    reader.open(nota(), 'amiga');
    await settle();
    expect((reader as unknown as { moreItems(): { id: string }[] }).moreItems().some((i) => i.id === 'marcar')).toBeFalse();
  });
});
