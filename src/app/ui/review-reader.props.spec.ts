import { SPEECH } from '../core/voz';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Cloud } from '../core/cloud-config';
import { CloudAccount } from '../core/cloud-account';
import { LocalData } from '../core/local-data';
import { KanbanBoard, boardIdFor, togglePerson } from '../core/kanban';
import { KanbanPeople } from '../core/kanban-people';
import { BoardPerson, BoardTeam } from '../core/board-people';
import { KanbanStore } from '../core/kanban-store';
import { NoteFolders } from '../core/note-folders';
import { Review, sanitizeReview } from '../core/review';
import { ReviewStore } from '../core/review-store';
import { Settings } from '../core/settings';
import { SHARED_AUTO, SharedStore } from '../core/shared-store';
import { SharedGroupsStore } from '../core/shared-groups-store';
import { Confirm, ConfirmOptions } from './confirm';
import { ReviewReader } from './review-reader';
import { dataCurta } from './linha-da-nota';
import { todayISO } from '../core/dates';

/**
 * A linha das etiquetas, o Kanban e a cartolina na escrita da leitura (PLANO-TELA-UNICA-EM-TUDO.md, R3b): os casos de
 * `review-editor.props` refeitos na tela única. Cada etiqueta abre a sua parte por cima do texto (uma de cada vez); o
 * Kanban e a Cartolina abrem na folha ao lado; o Salvar grava o lugar no quadro só no que mudou aqui; o grupo
 * compartilhado muda pela nuvem, e só pelo dono dele.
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

const T0 = '2026-10-01T10:00:00.000Z';
const TRAB = boardIdFor('trabalho');

function note(id: string, extra: Partial<Review> = {}): Review {
  return {
    ...sanitizeReview({
      kind: 'anotacoes',
      game: { name: `Nota ${id}`, coverUrl: null, source: 'manual' },
      scores: { final: 0 },
      status: 'finalizado',
      difficulty: 'nenhuma',
      verdict: null,
      text: 'Uma linha.',
      completedAt: '2026-10-01',
      createdAt: T0,
      updatedAt: T0,
      ...extra,
    })!,
    id,
  };
}

function board(cards: KanbanBoard['cards'] = []): KanbanBoard {
  return {
    id: TRAB,
    category: 'trabalho',
    at: T0,
    columns: [
      { id: 'afazer', name: 'A fazer', icon: 'circulo', color: 'cinza', finishes: false },
      { id: 'fazendo', name: 'Fazendo', icon: 'lapis', color: 'amarelo', finishes: false },
      { id: 'feito', name: 'Feito', icon: 'check', color: 'verde', finishes: true },
    ],
    cards,
  };
}

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('A linha das etiquetas, o Kanban e a cartolina na escrita da leitura (ReviewReader, PLANO-TELA-UNICA-EM-TUDO.md, R3b)', () => {
  let fixture: ComponentFixture<ReviewReader>;
  let reader: ReviewReader;
  let el: HTMLElement;
  let store: ReviewStore;
  let kanban: KanbanStore;
  let settings: Settings;
  let ask: jasmine.Spy<(o: ConfirmOptions) => Promise<boolean>>;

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
        { provide: CloudAccount, useValue: { account: signal(null), signedIn: signal(false), request: async () => ({}), refresh: async () => undefined } },
      ],
    });
    ask = spyOn(TestBed.inject(Confirm), 'ask').and.resolveTo(false);
    settings = TestBed.inject(Settings);
    settings.askNoCategory.set(false);
    settings.askNoTag.set(false);
    fixture = TestBed.createComponent(ReviewReader);
    reader = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    fixture.detectChanges();
    store = TestBed.inject(ReviewStore);
    kanban = TestBed.inject(KanbanStore);
  });

  afterEach(() => {
    el.querySelectorAll('dialog').forEach((d) => d.open && d.close());
    el.remove();
    kanban.pending.set(null);
    localStorage.clear();
  });

  const dialog = () => el.querySelector<HTMLDialogElement>('dialog.reader')!;
  const q = <T extends HTMLElement = HTMLElement>(s: string) => dialog().querySelector<T>(s);
  const fita = () => q<HTMLElement>('.capa-fita')!;
  const etiquetas = () => [...dialog().querySelectorAll<HTMLElement>('app-linha-da-nota .etq')].map((e) => e.dataset['parte']);
  const chip = (id: string) => q<HTMLButtonElement>(`app-linha-da-nota .etq[data-parte="${id}"]`)!;
  const parte = () => q<HTMLElement>('app-linha-da-nota .parte-solta');
  const kbEtq = () => q<HTMLButtonElement>('.trilho-escrita .etq-trilho[data-trilho="kanban"]')!;
  const folha = () => q<HTMLElement>('aside.escrita-lado');
  const escrevendo = () => !!q('.foot.escrevendo');

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    await Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null)));
    await wait(30);
    fixture.detectChanges();
    await fixture.whenStable();
  }
  async function ateOTexto(): Promise<void> {
    await settle();
    for (let i = 0; i < 40 && !q('.texto-no-lugar .ProseMirror'); i++) await wait(50);
    await settle();
  }
  async function cria(o: Parameters<ReviewReader['criar']>[0] = {}): Promise<void> {
    reader.criar(o);
    await ateOTexto();
  }
  async function edita(id: string): Promise<void> {
    reader.open(store.get(id)!);
    await settle();
    [...dialog().querySelectorAll<HTMLButtonElement>('.foot .btn-ink')].find((b) => b.textContent?.includes('Editar'))!.click();
    await ateOTexto();
  }
  async function nome(n: string): Promise<void> {
    fita().textContent = n;
    fita().dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
  }
  async function abreParte(id: string): Promise<HTMLElement> {
    chip(id).click();
    await settle();
    return parte()!;
  }
  /** A folha do Kanban ao lado, pelo trilho; devolve a folha quando a peça chega. */
  async function kbLado(): Promise<HTMLElement> {
    if (kbEtq().getAttribute('aria-pressed') !== 'true') kbEtq().click();
    await settle();
    for (let i = 0; i < 80 && !(folha()?.querySelector('app-kanban-props') && !folha()!.hidden); i++) {
      await wait(50);
      fixture.detectChanges();
    }
    await settle();
    return folha()!;
  }
  /** O Editar de fora, aberto direto na folha do Kanban (os ajustes das fichas do quadro). */
  async function escreveNoKanban(id: string): Promise<HTMLElement> {
    expect(reader.escrever(store.get(id)!, 'kanban')).toBeTrue();
    await ateOTexto();
    return kbLado();
  }
  /** Salva e espera a escrita terminar (a pergunta, se houver, responde o `ask`). */
  async function salva(): Promise<void> {
    q<HTMLButtonElement>('.foot.escrevendo .pe-salvar')!.click();
    for (let i = 0; i < 20 && escrevendo(); i++) await settle();
    await settle();
  }
  async function salvaNova(): Promise<void> {
    q<HTMLButtonElement>('.foot.escrevendo .pe-salvar')!.click();
    for (let i = 0; i < 20 && dialog().open; i++) await settle();
  }
  const pickColumn = async (scope: Element, value: string) => {
    scope.querySelector<HTMLButtonElement>(`app-kanban-props .etapa[data-coluna="${value}"]`)!.click();
    await settle();
  };
  const chosenColumn = (scope: Element) => scope.querySelector<HTMLElement>('app-kanban-props .etapa[aria-checked="true"]')?.dataset['coluna'] ?? null;
  const pickImportance = async (scope: Element, label: string) => {
    [...scope.querySelectorAll<HTMLButtonElement>('app-kanban-props .imp')].find((b) => b.textContent!.trim() === label)!.click();
    await settle();
  };
  const escolheGrupo = async (p: HTMLElement, nomeDoGrupo: string) => {
    Array.from(p.querySelectorAll<HTMLButtonElement>('.op')).find((b) => b.textContent!.includes(nomeDoGrupo))!.click();
    await settle();
  };

  it('a anotação: o nome na fita e as etiquetas de grupo, pasta, tags, data, capa e quem vê; o Kanban é uma parte do trilho', async () => {
    await cria({ title: 'Ideias' });
    expect(fita().textContent).toBe('Ideias');
    expect(etiquetas()).toEqual(['grupo', 'assunto', 'tags', 'data', 'capa', 'quem']);
    expect(chip('grupo').classList).toContain('vazia');
    // a data curta da etiqueta (a mesma da leitura), não a palavra "Hoje" do editor de sempre
    expect(chip('data').textContent!.trim()).toContain(dataCurta(todayISO(), true, todayISO()));
    expect(dialog().textContent).not.toMatch(/Sub-nota|Lugar no mural/);
    expect(kbEtq()).not.toBeNull();
  });

  it('uma parte de cada vez: abrir outra troca, a mesma etiqueta fecha, e o Esc fecha só a parte', async () => {
    await cria({ title: 'Ideias' });
    await abreParte('data');
    expect(parte()!.querySelector('[id^="editor-data"]')).not.toBeNull();
    expect(chip('data').getAttribute('aria-expanded')).toBe('true');
    await abreParte('tags');
    expect(parte()!.querySelector('app-tag-picker')).not.toBeNull();
    expect(chip('data').getAttribute('aria-expanded')).toBe('false');
    chip('tags').click();
    await settle();
    expect(parte()).toBeNull();
    const p = await abreParte('grupo');
    p.querySelector('input')!.focus();
    // (no navegador, o Esc num <dialog> chega como `cancel`)
    const esc = new Event('cancel', { cancelable: true });
    dialog().dispatchEvent(esc);
    await settle();
    expect(esc.defaultPrevented).toBeTrue();
    expect(parte()).toBeNull();
    expect(escrevendo()).toBeTrue();
    expect(dialog().open).toBeTrue();
  });

  it('as tags: tocar amarra e solta; um nome novo com Enter cria; a estrela deixa sempre à mão', async () => {
    store.add(note('noutra01', { category: 'Trabalho', tags: ['Correção'] }));
    await cria({ category: 'Trabalho' });
    const p = await abreParte('tags');
    const tag = () => Array.from(p.querySelectorAll<HTMLButtonElement>('.tag-li .op')).find((b) => b.textContent!.includes('Correção'))!;
    expect(tag().getAttribute('aria-pressed')).toBe('false');
    tag().click();
    await settle();
    expect(tag().getAttribute('aria-pressed')).toBe('true');
    expect(chip('tags').textContent).toContain('Correção');
    const field = p.querySelector<HTMLInputElement>('input')!;
    field.value = 'Urgente';
    field.dispatchEvent(new Event('input'));
    await settle();
    expect(p.querySelector('.criar')!.textContent).toContain('Criar “Urgente”');
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await settle();
    expect(p.querySelector('.conta')).toBeNull();
    expect(chip('tags').textContent).toContain('Urgente');
    p.querySelector<HTMLButtonElement>('.estrela[aria-label="Sempre à mão: Urgente"]')!.click();
    await settle();
    expect(settings.isPinnedTag('Urgente')).toBeTrue();
    tag().click();
    await settle();
    expect(chip('tags').textContent).not.toContain('Correção');
  });

  it('o Kanban: a anotação do quadro anda de coluna, ganha importância e observação ao salvar', async () => {
    store.add(note('nquadro1', { category: 'Trabalho', tags: ['x'] }));
    kanban.state.set({ boards: [board([{ note: 'nquadro1', column: 'afazer', importance: null, at: T0 }, { note: 'nquadro9', column: 'afazer', importance: null, status: 'Com o Sérgio', at: T0 }])], removed: {}, legacy: [] });
    await edita('nquadro1');
    expect(kbEtq().querySelector('.etq-marca')).withContext('o pontinho: está no quadro').not.toBeNull();
    expect(kbEtq().getAttribute('aria-label')).toContain('A fazer');
    const p = await kbLado();
    expect([...p.querySelectorAll<HTMLElement>('app-kanban-props .etapa')].map((b) => b.dataset['coluna'])).toEqual(['afazer', 'fazendo', 'feito']);
    expect(p.querySelector('app-kanban-props .avancar')).toBeNull();
    await pickColumn(p, 'fazendo');
    expect(chosenColumn(p)).toBe('fazendo');
    expect(getComputedStyle(p.querySelector('app-kanban-props .etapa[aria-checked="true"]')!).rotate).toMatch(/^(none|0deg)$/);
    await pickImportance(p, 'Importante');
    const colado = p.querySelector<HTMLElement>('app-kanban-props .imp[aria-checked="true"]')!;
    expect(colado.textContent!.trim()).toBe('Importante');
    expect(colado.querySelectorAll('.escala i.acesa').length).toBe(4);
    const status = p.querySelector<HTMLInputElement>('app-kanban-props .observacao input')!;
    // só o campo: sem exemplo e sem os status já usados no quadro
    expect(status.placeholder).toBe('');
    expect(p.querySelector('app-kanban-props :is(.usados, .usado)')).toBeNull();
    status.value = 'Em revisão';
    status.dispatchEvent(new Event('input'));
    await settle();
    expect(kbEtq().getAttribute('aria-label')).toContain('Fazendo');
    expect(kanban.get(TRAB)!.cards[0].column).withContext('nada vale antes de salvar').toBe('afazer');
    await salva();
    const card = kanban.get(TRAB)!.cards.find((c) => c.note === 'nquadro1')!;
    expect(card.column).toBe('fazendo');
    expect(card.importance).toBe('importante');
    expect(card.status).toBe('Em revisão');
  });

  it('o Kanban na mão limpa: segmentos quietos sem tracejado, o interruptor sem amarelo, o Deixar em red-deep; nada passa da borda nem rola de lado, de 280 a 620px', async () => {
    store.add(note('nlimpo1', { category: 'Trabalho', tags: ['x'] }));
    const b = board([{ note: 'nlimpo1', column: 'afazer', importance: 'importante', status: 'Esperando a resposta do fornecedor de farinha', at: T0 }]);
    b.columns = [...b.columns, { id: 'revisao', name: 'Esperando revisão do orçamento anual', icon: 'lapis', color: 'lilas', finishes: false }];
    kanban.state.set({ boards: [b], removed: {}, legacy: [] });
    const p = await escreveNoKanban('nlimpo1');
    const props = p.querySelector<HTMLElement>('app-kanban-props')!;
    for (const e of p.querySelectorAll<HTMLElement>('app-kanban-props :is(.etapa, .imp, .bloco, .dep, .pe, .acao, .interruptor)')) {
      const cs = getComputedStyle(e);
      expect(cs.borderTopStyle).withContext(e.className).not.toBe('dashed');
      expect(cs.rotate).withContext(e.className).toMatch(/^(none|0deg)$/);
    }
    const escolhida = p.querySelector<HTMLElement>('app-kanban-props .etapa[aria-checked="true"]')!;
    const outra = p.querySelector<HTMLElement>('app-kanban-props .etapa[aria-checked="false"]')!;
    expect(getComputedStyle(escolhida).backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(outra).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(escolhida).borderRadius).toBe('8px');
    const chave = p.querySelector<HTMLElement>('app-kanban-props .interruptor')!;
    if (chave.getAttribute('aria-checked') !== 'true') chave.click();
    await settle();
    expect(getComputedStyle(chave.querySelector('.bolinha')!).backgroundColor).not.toBe(getComputedStyle(document.documentElement).getPropertyValue('--hi').trim());
    expect(getComputedStyle(p.querySelector('app-kanban-props .deixar')!).color).toBe('rgb(184, 29, 28)');
    expect(props.querySelector('.papel, .btn-ink')).withContext('nada de papel').toBeNull();
    for (const w of [280, 386, 620]) {
      props.style.width = `${w}px`;
      await settle();
      await new Promise((r) => requestAnimationFrame(r));
      const caixa = props.getBoundingClientRect();
      const fora = [...props.querySelectorAll<HTMLElement>('*')]
        .filter((e) => !e.closest('app-card-picker'))
        .filter((e) => {
          const c = e.getBoundingClientRect();
          return c.width > 0 && (c.right > caixa.right + 1 || c.left < caixa.left - 1);
        })
        .map((e) => `${e.tagName.toLowerCase()}.${e.className}`);
      expect(fora).withContext(`${w}px: passa da borda`).toEqual([]);
      const rolam = [props, ...props.querySelectorAll<HTMLElement>('*')].filter((e) => e.scrollWidth > e.clientWidth + 1 && ['auto', 'scroll'].includes(getComputedStyle(e).overflowX));
      expect(rolam.length).withContext(`${w}px: rola de lado`).toBe(0);
    }
  });

  it('o Kanban: a folha mostra a coluna escolhida só com a anotação nela, como vai ficar', async () => {
    store.add(note('nquadro7', { category: 'Trabalho', tags: ['x'] }));
    store.add(note('nquadro8', { category: 'Trabalho' }));
    kanban.state.set({ boards: [board([{ note: 'nquadro8', column: 'fazendo', importance: null, at: T0 }, { note: 'nquadro7', column: 'afazer', importance: null, at: T0 }])], removed: {}, legacy: [] });
    await edita('nquadro7');
    expect(q('app-kanban-preview')).withContext('fora do Kanban, nada do quadro').toBeNull();
    const p = await kbLado();
    const palco = () => p.querySelector<HTMLElement>('app-kanban-preview')!;
    expect(palco().querySelector('.etiqueta-nome')!.textContent).toContain('A fazer');
    await pickColumn(p, 'fazendo');
    await pickImportance(p, 'Crítico');
    const status = p.querySelector<HTMLInputElement>('app-kanban-props .observacao input')!;
    status.value = 'Quase';
    status.dispatchEvent(new Event('input'));
    await settle();
    expect(palco().querySelector('.etiqueta-nome')!.textContent!.replace(/\s+/g, ' ').trim()).toBe('Fazendo , 2 anotações');
    const fichas = [...palco().querySelectorAll('.fichas > li')];
    expect(fichas.length).toBe(1);
    expect(fichas[0].querySelector('[data-ficha]')!.getAttribute('data-ficha')).toBe('nquadro7');
    expect(fichas[0].querySelector('.imp')!.getAttribute('aria-label')).toContain('Crítico');
    expect(fichas[0].querySelector('.status')!.textContent!.trim()).toBe('“Quase”');
    expect(palco().querySelector('.acoes')).toBeNull();
    expect(palco().classList).not.toContain('ainda-nao');
    await pickColumn(p, 'feito');
    expect(palco().querySelector('.carimbo')).not.toBeNull();
  });

  it('o Kanban: "Deixar de ser tarefa no Kanban" tira a anotação do quadro (ela fica no mural); transformar de novo devolve tudo', async () => {
    store.add(note('nquadro2', { category: 'Trabalho', tags: ['x'] }));
    kanban.state.set({ boards: [board([{ note: 'nquadro2', column: 'fazendo', importance: 'baixo', at: T0 }])], removed: {}, legacy: [] });
    await edita('nquadro2');
    const p = await kbLado();
    await pickColumn(p, 'feito');
    p.querySelector<HTMLButtonElement>('app-kanban-props .pe .deixar')!.click();
    await settle();
    expect(p.querySelector('app-kanban-props .estado')!.textContent).toContain('ainda não é uma tarefa no Kanban');
    expect(p.querySelector('app-kanban-props :is(.etapa, .imp, .observacao)')).toBeNull();
    expect(p.querySelector('app-kanban-preview')!.classList).toContain('ainda-nao');
    expect(p.querySelector('app-kanban-preview .etiqueta-nome')!.textContent).toContain('Feito');
    expect(kbEtq().querySelector('.etq-marca')).toBeNull();
    expect(kbEtq().getAttribute('aria-label')).toBe('Kanban: ainda não é tarefa');
    p.querySelector<HTMLButtonElement>('app-kanban-props .virar')!.click();
    await settle();
    expect(chosenColumn(p)).toBe('feito');
    expect(document.activeElement).toBe(p.querySelector('app-kanban-props .etapa[aria-checked="true"]'));
    expect(p.querySelector('app-kanban-props .imp[aria-checked="true"]')!.textContent!.trim()).toBe('Baixo');
    p.querySelector<HTMLButtonElement>('app-kanban-props .pe .deixar')!.click();
    await settle();
    expect(document.activeElement).toBe(p.querySelector('app-kanban-props .virar'));
    await salva();
    expect(kanban.get(TRAB)!.cards.some((c) => c.note === 'nquadro2')).toBeFalse();
    expect(store.get('nquadro2')).toBeDefined();
  });

  it('o Kanban: a nova escolhe a coluna (e a importância) e cai nela pelo pedido', async () => {
    store.add(note('noutra02', { category: 'Trabalho' }));
    kanban.state.set({ boards: [board()], removed: {}, legacy: [] });
    await cria({ category: 'Trabalho' });
    expect(kbEtq().querySelector('.etq-marca')).toBeNull();
    const p = await kbLado();
    p.querySelector<HTMLButtonElement>('app-kanban-props .virar')!.click();
    await settle();
    expect(chosenColumn(p)).toBe('afazer');
    expect(kbEtq().querySelector('.etq-marca')).not.toBeNull();
    await pickColumn(p, 'feito');
    expect(p.querySelector('app-kanban-props .etapa[aria-checked="true"]')!.textContent).toContain('finaliza a anotação');
    await pickImportance(p, 'Crítico');
    await nome('Nova do quadro');
    await salvaNova();
    expect(kanban.pending()).toEqual({ board: TRAB, column: 'feito', importance: 'critico', status: '', deps: [] });
  });

  it('de dentro do Kanban, o quadro é a mesma folha do mural, com as dependências; fechar sem mexer não pergunta', async () => {
    store.add(note('noutra03', { category: 'Trabalho' }));
    kanban.state.set({ boards: [board()], removed: {}, legacy: [] });
    kanban.pending.set({ board: TRAB, column: 'fazendo' });
    kanban.openBoard.set(TRAB);
    await cria({ category: 'Trabalho' });
    // a nova abre no que se escreve: o lugar pedido fica na marca do trilho
    expect(folha()?.hidden ?? true).toBeTrue();
    expect(etiquetas()).not.toContain('quadro');
    expect(kbEtq().getAttribute('aria-label')).toContain('Fazendo');
    expect(q('.foot.escrevendo .por-salvar')).withContext('a coluna pedida é o começo, não uma mudança').toBeNull();
    const sec = await kbLado();
    expect(chosenColumn(sec)).toBe('fazendo');
    expect(sec.querySelector('app-kanban-props .observacao input')).not.toBeNull();
    sec.querySelector<HTMLButtonElement>('app-kanban-props .por-dep')!.click();
    await settle();
    let item: HTMLButtonElement | undefined;
    for (let i = 0; i < 50 && !item; i++) {
      await wait(10);
      await settle();
      item = [...sec.querySelectorAll<HTMLButtonElement>('app-card-picker .escolha')].find((b) => b.textContent!.includes('Nota noutra03'));
    }
    item!.click();
    await settle();
    expect(sec.querySelector('app-kanban-props .dep-nome')!.textContent).toContain('Nota noutra03');
    await nome('Com dependência');
    await salvaNova();
    expect(kanban.pending()).toEqual({ board: TRAB, column: 'fazendo', importance: null, status: '', deps: ['noutra03'] });
  });

  it('a nova pedida de uma coluna: trocar o grupo leva para a primeira coluna do quadro novo', async () => {
    kanban.state.set({ boards: [board()], removed: {}, legacy: [] });
    kanban.pending.set({ board: TRAB, column: 'fazendo' });
    store.add(note('nestuda1', { category: 'Estudos' }));
    await cria({ category: 'Trabalho' });
    await escolheGrupo(await abreParte('grupo'), 'Estudos');
    expect(kbEtq().getAttribute('aria-label')).toContain('A fazer');
    expect(chosenColumn(await kbLado())).toBe(boardIdFor('estudos') + '-afazer');
  });

  it('o Kanban sem grupo: diz por quê e leva até o grupo; escolhido, o quadro dele aparece na folha', async () => {
    store.add(note('nestuda2', { category: 'Estudos' }));
    await cria({ title: 'Ideias' });
    expect(kbEtq().getAttribute('aria-label')).toBe('Kanban: sem grupo');
    expect(kbEtq().querySelector('.etq-marca')).toBeNull();
    const p = await kbLado();
    expect(p.querySelector('app-kanban-props .estado')!.textContent).toContain('falta o grupo');
    p.querySelector<HTMLButtonElement>('app-kanban-props .virar')!.click();
    await settle();
    // de volta ao texto, com a parte do grupo aberta
    expect(folha()!.hidden).toBeTrue();
    expect(chip('grupo').getAttribute('aria-expanded')).toBe('true');
    await escolheGrupo(parte()!, 'Estudos');
    expect((await kbLado()).querySelector('app-kanban-props .virar')!.textContent).toContain('Transformar em tarefa');
  });

  describe('o Editar de fora direto no Kanban (os ajustes das fichas do quadro)', () => {
    const onBoard = (extra: Partial<KanbanBoard['cards'][number]> = {}) => {
      store.add(note('nabre001', { category: 'Trabalho', tags: ['x'] }));
      kanban.state.set({ boards: [board([{ note: 'nabre001', column: 'afazer', importance: null, at: T0, ...extra }])], removed: {}, legacy: [] });
    };
    const cardOf = () => kanban.get(TRAB)!.cards.find((c) => c.note === 'nabre001')!;

    it('abre com a folha do Kanban, o foco nela, e o próximo Editar volta ao que se escreve', async () => {
      onBoard();
      const p = await escreveNoKanban('nabre001');
      expect(kbEtq().getAttribute('aria-pressed')).toBe('true');
      expect(p.contains(document.activeElement)).withContext('o foco na folha').toBeTrue();
      expect(p.querySelector('app-kanban-props')).not.toBeNull();
      q<HTMLButtonElement>('.foot.escrevendo .pe-cancelar')!.click();
      await settle();
      await edita('nabre001');
      expect(q('.trilho-escrita .etq-trilho[data-trilho="anotacao"]')!.getAttribute('aria-pressed')).toBe('true');
      expect(folha()?.hidden ?? true).toBeTrue();
    });

    it('só o quadro mudou: a anotação fica como está, sem hora nova', async () => {
      onBoard();
      const antes = store.get('nabre001')!;
      await pickImportance(await escreveNoKanban('nabre001'), 'Importante');
      await salva();
      expect(cardOf().importance).toBe('importante');
      expect(store.get('nabre001')).toBe(antes);
    });

    it('mudou o nome também: a anotação é salva junto', async () => {
      onBoard();
      const antes = store.get('nabre001')!;
      await pickImportance(await escreveNoKanban('nabre001'), 'Importante');
      await nome('Nome novo');
      await salva();
      expect(cardOf().importance).toBe('importante');
      expect(store.get('nabre001')).not.toBe(antes);
      expect(store.get('nabre001')!.game.name).toBe('Nome novo');
    });

    it('"Deixar de ser tarefa no Kanban" vale ao salvar; o Cancelar antes disso pergunta', async () => {
      onBoard();
      const p = await escreveNoKanban('nabre001');
      const deixar = p.querySelector<HTMLButtonElement>('app-kanban-props .pe .deixar')!;
      expect(deixar.textContent!.trim()).toBe('Deixar de ser tarefa no Kanban');
      deixar.click();
      await settle();
      expect(chosenColumn(p)).toBeNull();
      expect(p.querySelector('app-kanban-props .pe .deixar')).toBeNull();
      expect(cardOf()).toBeDefined();
      q<HTMLButtonElement>('.foot.escrevendo .pe-cancelar')!.click();
      await settle();
      expect(ask).withContext('o lugar no quadro mudou: pergunta').toHaveBeenCalled();
      // a pergunta fala do que mudou (aqui, só o quadro), não do texto escrito
      expect(ask.calls.mostRecent().args[0].title).toBe('Descartar o que você mudou?');
      expect(ask.calls.mostRecent().args[0].cancel).toBe('Continuar');
      expect(escrevendo()).withContext('não descartou: continua').toBeTrue();
      await salva();
      expect(cardOf()).toBeUndefined();
    });

    it('a observação: limpa os espaços, vale no Enter, e o x tira', async () => {
      onBoard();
      const p = await escreveNoKanban('nabre001');
      const input = p.querySelector<HTMLInputElement>('app-kanban-props .observacao input')!;
      expect(p.querySelector('app-kanban-props .observacao .tirar')).toBeNull();
      input.value = '  Em   revisão ';
      input.dispatchEvent(new Event('input'));
      await settle();
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      await settle();
      expect(input.value).toBe('Em revisão');
      expect(escrevendo()).withContext('o Enter não salva a escrita').toBeTrue();
      expect(cardOf().status).toBeUndefined();
      p.querySelector<HTMLButtonElement>('app-kanban-props .observacao .tirar')!.click();
      await settle();
      expect(input.value).toBe('');
      input.value = 'Com o Sérgio';
      input.dispatchEvent(new Event('input'));
      await settle();
      await salva();
      expect(cardOf().status).toBe('Com o Sérgio');
    });

    it('o interruptor do mural vale ao salvar', async () => {
      onBoard();
      const was = kanban.isOnWall(cardOf(), 'Trabalho');
      const p = await escreveNoKanban('nabre001');
      const sw = p.querySelector<HTMLButtonElement>('app-kanban-props .linha-so [role="switch"]')!;
      expect(sw.getAttribute('aria-checked')).toBe(String(was));
      sw.click();
      await settle();
      expect(kanban.isOnWall(cardOf(), 'Trabalho')).toBe(was);
      await salva();
      expect(kanban.isOnWall(cardOf(), 'Trabalho')).toBe(!was);
    });

    it('salvar só grava o que mudou aqui: o que outra aba mudou nesse meio-tempo fica', async () => {
      onBoard({ importance: 'baixo', status: 'De antes' });
      const p = await escreveNoKanban('nabre001');
      kanban.update(TRAB, (b) => ({ ...b, cards: b.cards.map((c) => (c.note === 'nabre001' ? { ...c, column: 'feito', importance: 'importante', status: 'De lá' } : c)) }));
      const wall = kanban.isOnWall(cardOf(), 'Trabalho');
      p.querySelector<HTMLButtonElement>('app-kanban-props .linha-so [role="switch"]')!.click();
      await settle();
      await salva();
      expect(cardOf().column).toBe('feito');
      expect(cardOf().importance).toBe('importante');
      expect(cardOf().status).toBe('De lá');
      expect(kanban.isOnWall(cardOf(), 'Trabalho')).toBe(!wall);
    });

    it('as dependências: o seletor esconde as que fariam roda; pôr e tirar valem ao salvar', async () => {
      store.add(note('nlogin02', { category: 'Trabalho' }));
      store.add(note('nprova02', { category: 'Estudos', doneAt: '2026-10-02' }));
      store.add(note('nsolta02'));
      onBoard();
      kanban.update(TRAB, (b) => ({ ...b, cards: [...b.cards, { note: 'nlogin02', column: 'afazer', importance: null, at: T0, deps: ['nabre001'] }] }));
      let p = await escreveNoKanban('nabre001');
      expect(p.querySelectorAll('app-kanban-props .dep').length).toBe(0);
      p.querySelector<HTMLButtonElement>('app-kanban-props .por-dep')!.click();
      await settle();
      const listed = () => [...p.querySelectorAll('app-card-picker .escolha .nome')].map((n) => n.textContent!.trim());
      for (let i = 0; i < 50 && !listed().length; i++) {
        await wait(10);
        await settle();
      }
      expect(listed()).toEqual(['Nota nsolta02']);
      p.querySelector<HTMLButtonElement>('app-card-picker .indice .idx[aria-pressed="true"]:not(.lugar)')!.click();
      await settle();
      expect(listed()).toEqual(['Nota nprova02', 'Nota nsolta02']);
      p.querySelector<HTMLButtonElement>('app-card-picker .escolha')!.click();
      await settle();
      const rows = [...p.querySelectorAll('app-kanban-props .dep')];
      expect(rows.map((r) => r.querySelector('.dep-onde')!.textContent!.replace(/\s+/g, ' ').trim())).toEqual(['Finalizada Estudos · Fora do quadro']);
      expect(rows[0].classList).toContain('feita');
      expect(cardOf().deps).toBeUndefined();
      await salva();
      expect(cardOf().deps).toEqual(['nprova02']);
      p = await escreveNoKanban('nabre001');
      p.querySelector<HTMLButtonElement>('app-kanban-props .dep .tirar')!.click();
      await settle();
      await salva();
      expect(cardOf().deps).toBeUndefined();
    });

    it('alocar usuários (PLANO-ALOCAR-PESSOAS.md): a mesma janela do card; vale ao salvar, só quem mudou aqui', async () => {
      const EU: BoardPerson = { codigo: 'EEEE-0000', nome: 'Igor', foto: null, papel: 'dono', role: 'Você', eu: true };
      const ANA: BoardPerson = { codigo: 'AAAA-1111', nome: 'Ana', foto: { emoji: '🐱', cor: 'rosa' }, papel: 'editor', role: 'Editor', eu: false };
      const team: BoardTeam = { people: [EU, ANA], byCode: new Map([EU, ANA].map((x) => [x.codigo, x])), canAssign: true };
      spyOn(TestBed.inject(KanbanPeople), 'of').and.callFake((id) => (id === TRAB ? team : null));
      onBoard();
      let p = await escreveNoKanban('nabre001');
      const props = () => p.querySelector<HTMLElement>('app-kanban-props')!;
      expect(props().textContent).toContain('Alocadas');
      props().querySelector<HTMLButtonElement>('.por-pessoa')!.click();
      await settle();
      const sheet = props().querySelector<HTMLDialogElement>('app-kanban-people-sheet dialog')!;
      expect(sheet.open).toBeTrue();
      expect(sheet.querySelector('.titulo')!.textContent).toContain('Alocar usuários');
      sheet.querySelector<HTMLInputElement>('.pessoa[data-pessoa="AAAA-1111"] input')!.click();
      sheet.querySelector<HTMLButtonElement>('.pe .principal')!.click();
      await settle();
      expect([...props().querySelectorAll('.alocada .dep-nome')].map((n) => n.textContent)).toEqual(['Ana']);
      // a prévia já mostra o rosto; o quadro só muda ao salvar
      expect(p.querySelectorAll('app-kanban-preview .pessoas app-person-photo').length).toBe(1);
      expect(cardOf().people).toBeUndefined();
      await salva();
      expect(cardOf().people).toEqual([ANA.codigo]);
      // outra pessoa me alocou nesse meio-tempo; aqui eu tiro a Ana: as duas mudanças ficam
      p = await escreveNoKanban('nabre001');
      kanban.update(TRAB, (b, at) => togglePerson(b, 'nabre001', EU.codigo, true, at));
      p.querySelector<HTMLButtonElement>('app-kanban-props .alocada .tirar')!.click();
      await settle();
      await salva();
      expect(cardOf().people).toEqual([EU.codigo]);
    });

    it('ir para Feito com dependência aberta: "Esperar" deixa na coluna e guarda o resto; o sim leva', async () => {
      store.add(note('naberta2', { category: 'Trabalho' }));
      onBoard({ deps: ['naberta2'] });
      let p = await escreveNoKanban('nabre001');
      await pickColumn(p, 'feito');
      expect(p.querySelector('app-kanban-props .aviso')!.textContent).toContain('ainda não foi finalizada');
      await pickImportance(p, 'Importante');
      await salva();
      await settle();
      expect(ask).toHaveBeenCalledTimes(1);
      expect(cardOf().column).toBe('afazer');
      expect(cardOf().importance).toBe('importante');
      ask.and.resolveTo(true);
      p = await escreveNoKanban('nabre001');
      await pickColumn(p, 'feito');
      await salva();
      await settle();
      expect(ask).toHaveBeenCalledTimes(2);
      expect(cardOf().column).toBe('feito');
    });
  });

  describe('a de um grupo compartilhado', () => {
    /** "nagrupo1" está no grupo compartilhado Trabalho; `owner`: quem está aqui é o dono do grupo. */
    const inSharedGroup = (owner: boolean) => {
      store.add(note('nagrupo1', { category: 'Trabalho' }));
      store.add(note('naoutra1', { category: 'Estudos' }));
      const shared = TestBed.inject(SharedStore);
      const real = shared.get.bind(shared);
      spyOn(shared, 'get').and.callFake((id: string) => (id === 'nagrupo1' ? ({ id, grupo: 'gTrabalho001', papel: 'dono', dono: { codigo: 'EU000001', nome: 'Eu', foto: null }, membros: [], view: store.get(id) } as never) : real(id)));
      const groups = TestBed.inject(SharedGroupsStore);
      spyOn(groups, 'names').and.returnValue(new Map([['gTrabalho001', 'Trabalho']]));
      spyOn(groups, 'movesNotesOf').and.returnValue(owner);
      return spyOn(groups, 'moveNote').and.resolveTo(undefined);
    };
    const salvaSemEsperar = async () => {
      q<HTMLButtonElement>('.foot.escrevendo .pe-salvar')!.click();
      await wait(0);
      await settle();
    };

    it('o dono do grupo troca o grupo dela: a nuvem a leva (moveNote) com o grupo escolhido', async () => {
      const move = inSharedGroup(true);
      await edita('nagrupo1');
      const p = await abreParte('grupo');
      expect(p.querySelector('.grupo-preso')).toBeNull();
      await escolheGrupo(p, 'Estudos');
      await salva();
      expect(move).toHaveBeenCalledOnceWith('nagrupo1', 'Estudos');
    });

    it('a nuvem recusa a troca: nada muda aqui (nem o grupo, nem o quadro), e a escrita continua com a escolha', async () => {
      const move = inSharedGroup(true);
      move.and.rejectWith(new Error('sem rede'));
      await edita('nagrupo1');
      await escolheGrupo(await abreParte('grupo'), 'Estudos');
      await salvaSemEsperar();
      for (let i = 0; i < 5; i++) await settle();
      expect(move).toHaveBeenCalledTimes(1);
      expect(escrevendo()).withContext('continua escrevendo').toBeTrue();
      expect(chip('grupo').textContent).toContain('Estudos');
      expect(store.get('nagrupo1')!.category).toBe('Trabalho');
    });

    it('a escrita vale mesmo com a leitura fechada enquanto a nuvem leva a anotação para o outro grupo', async () => {
      const move = inSharedGroup(true);
      let done!: () => void;
      move.and.returnValue(new Promise<void>((r) => (done = r)));
      await edita('nagrupo1');
      await escolheGrupo(await abreParte('grupo'), 'Estudos');
      await salvaSemEsperar();
      // fechada antes de a nuvem responder (a leitura abre outra anotação)
      reader.open(store.get('naoutra1')!);
      await settle();
      done();
      for (let i = 0; i < 5; i++) await settle();
      expect(store.get('nagrupo1')!.category).toBe('Estudos');
    });

    it('para outro grupo compartilhado: pergunta antes, dizendo quem do grupo de agora deixa de vê-la (e que escreveu)', async () => {
      inSharedGroup(true);
      const groups = TestBed.inject(SharedGroupsStore);
      const person = (codigo: string, nomeDela: string) => ({ codigo, nome: nomeDela, foto: null });
      const trabalho = { id: 'gTrabalho001', dono: person('EU000001', 'Eu'), membros: [{ ...person('BRUNA001', 'Bruna'), papel: 'editor' }, { ...person('CRIS0001', 'Cris'), papel: 'leitor' }] };
      const estudos = { id: 'gEstudos0001', papel: 'dono', dono: person('EU000001', 'Eu'), membros: [{ ...person('CRIS0001', 'Cris'), papel: 'editor' }] };
      spyOn(groups, 'get').and.returnValue(trabalho as never);
      spyOn(groups, 'ofCategory').and.callFake((c: string | null | undefined) => (c === 'Estudos' ? (estudos as never) : undefined));
      const shared = TestBed.inject(SharedStore);
      (shared.get as jasmine.Spy).and.callFake((id: string) => (id === 'nagrupo1' ? ({ id, grupo: 'gTrabalho001', papel: 'dono', dono: person('EU000001', 'Eu'), membros: [], view: store.get(id), criadoPor: person('BRUNA001', 'Bruna') } as never) : undefined));
      // (o "Pôr no grupo Estudos?" vem antes: sim; o de tirar do de agora: Voltar)
      ask.and.callFake(async (o: ConfirmOptions) => !o.title?.startsWith('Tirar'));
      await edita('nagrupo1');
      await escolheGrupo(await abreParte('grupo'), 'Estudos');
      await salvaSemEsperar();
      for (let i = 0; i < 5; i++) await settle();
      const texts = ask.calls.allArgs().map(([o]) => o.text);
      expect(texts.some((t) => t.includes('Bruna deixa de vê-la') && !t.includes('Cris') && t.includes('Bruna escreveu esta anotação'))).toBeTrue();
      expect(groups.moveNote).not.toHaveBeenCalled();
      expect(escrevendo()).withContext('Voltar: continua escrevendo').toBeTrue();
    });

    it('quem não é o dono do grupo: o grupo fica preso, e salvar não muda o grupo', async () => {
      const move = inSharedGroup(false);
      await edita('nagrupo1');
      const p = await abreParte('grupo');
      expect(p.querySelector('.grupo-preso')!.textContent).toContain('só pelo dono dele');
      expect(p.querySelector('app-group-picker')).toBeNull();
      await salva();
      expect(move).not.toHaveBeenCalled();
    });
  });

  it('o Esc com a observação ainda sendo escrita pergunta antes de sair, em vez de perdê-la', async () => {
    store.add(note('nabas003', { category: 'Trabalho', tags: ['x'] }));
    kanban.state.set({ boards: [board([{ note: 'nabas003', column: 'afazer', importance: null, at: T0 }])], removed: {}, legacy: [] });
    await edita('nabas003');
    const status = (await kbLado()).querySelector<HTMLInputElement>('app-kanban-props .observacao input')!;
    status.value = 'Quase lá';
    status.dispatchEvent(new Event('input'));
    // o primeiro Esc fecha a folha; o segundo é o da escrita
    dialog().dispatchEvent(new Event('cancel', { cancelable: true }));
    await settle();
    const esc = new Event('cancel', { cancelable: true });
    dialog().dispatchEvent(esc);
    await settle();
    expect(esc.defaultPrevented).toBeTrue();
    expect(ask).toHaveBeenCalled();
    expect(escrevendo()).toBeTrue();
    expect(dialog().open).toBeTrue();
  });

  it('a observação escrita no Kanban sobrevive a trocar de parte e voltar, e vale ao salvar de outra parte', async () => {
    store.add(note('nabas002', { category: 'Trabalho', tags: ['x'] }));
    kanban.state.set({ boards: [board([{ note: 'nabas002', column: 'afazer', importance: 'baixo', at: T0 }])], removed: {}, legacy: [] });
    await edita('nabas002');
    let p = await kbLado();
    const status = p.querySelector<HTMLInputElement>('app-kanban-props .observacao input')!;
    status.value = 'Com a Ana';
    status.dispatchEvent(new Event('input'));
    q<HTMLButtonElement>('.trilho-escrita .etq-trilho[data-trilho="anotacao"]')!.click();
    await settle();
    expect(folha()!.hidden).toBeTrue();
    p = await kbLado();
    expect(p.querySelector<HTMLInputElement>('app-kanban-props .observacao input')!.value).toBe('Com a Ana');
    q<HTMLButtonElement>('.trilho-escrita .etq-trilho[data-trilho="cartolina"]')!.click();
    await settle();
    await salva();
    const card = kanban.get(TRAB)!.cards.find((c) => c.note === 'nabas002')!;
    expect(card.status).toBe('Com a Ana');
    expect(card.importance).toBe('baixo');
  });

  it('a Cartolina: o que está na ficha aparece no estojo; "Só a cartolina" tira tudo menos a cor', async () => {
    store.add(note('nvisual1', { paper: 'canson', pattern: 'gatinhos', stains: [{ stain: 'cafe' }], tags: ['x'], category: 'Casa' }));
    await edita('nvisual1');
    q<HTMLButtonElement>('.trilho-escrita .etq-trilho[data-trilho="cartolina"]')!.click();
    await settle();
    for (let i = 0; i < 80 && !(folha()?.querySelector('app-card-kit') && !folha()!.hidden); i++) {
      await wait(50);
      fixture.detectChanges();
    }
    await settle();
    const lado = folha()!;
    expect(lado.querySelector('.na-ficha')).withContext('sem a fileira de camadas de antes').toBeNull();
    const limpar = [...lado.querySelectorAll<HTMLButtonElement>('button')].find((b) => /só a cartolina/i.test(b.textContent ?? ''))!;
    expect(limpar).withContext('o atalho de limpar').toBeDefined();
    limpar.click();
    await settle();
    expect([...lado.querySelectorAll<HTMLButtonElement>('button')].some((b) => /só a cartolina/i.test(b.textContent ?? ''))).toBeFalse();
    const look = (reader as unknown as { nota: { look(): Review } }).nota.look();
    expect(look.stock).toBe(store.get('nvisual1')!.stock);
    expect(look.paper).toBe('lisa');
    expect(look.pattern).toBeUndefined();
    expect(look.stains).toBeUndefined();
  });

  it('ficha nova nasce com textura lisa; ficha antiga sem papel continua cartolina ao abrir', async () => {
    const look = () => (reader as unknown as { nota: { look(): Review } }).nota.look();
    await cria({ title: 'Nova' });
    expect(look().paper).toBe('lisa');
    q<HTMLButtonElement>('.foot.escrevendo .pe-cancelar')!.click();
    await settle();
    store.add(note('nantiga1'));
    await edita('nantiga1');
    expect(look().paper).toBe('cartolina');
  });

  it('a pasta: as do grupo à mão (também as criadas), de A a Z; tocar escolhe e fecha; um nome novo com Enter cria dentro da escolhida; salva na anotação', async () => {
    store.add(note('noutra01', { category: 'Estudos', subject: 'Geografia' }));
    store.add(note('noutra02', { category: 'Trabalho', subject: 'Site' }));
    settings.setSavedSubjects('Estudos', ['História']);
    await cria({ category: 'Estudos' });
    expect(chip('assunto').classList).toContain('vazia');
    let p = await abreParte('assunto');
    const names = () => Array.from(p.querySelectorAll<HTMLElement>('.op:not(.raiz):not(.criar) .nome')).map((n) => n.textContent!.trim());
    expect(names()).toEqual(['Geografia', 'História']);
    expect(p.querySelector('.raiz')!.getAttribute('aria-checked')).toBe('true');
    Array.from(p.querySelectorAll<HTMLButtonElement>('.op')).find((b) => b.textContent!.includes('Geografia'))!.click();
    await settle();
    expect(parte()).withContext('escolher fecha a parte').toBeNull();
    expect(chip('assunto').classList).not.toContain('vazia');
    expect(chip('assunto').textContent).toContain('Geografia');
    p = await abreParte('assunto');
    const field = p.querySelector<HTMLInputElement>('input')!;
    field.value = 'artes';
    field.dispatchEvent(new Event('input'));
    await settle();
    expect(p.querySelector('.criar')!.textContent).toContain('Criar “Artes” em Geografia');
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await settle();
    expect(chip('assunto').textContent).toContain('Artes');
    await nome('Pintura moderna');
    await salvaNova();
    const salva = store.notes().find((r) => r.game.name === 'Pintura moderna')!;
    const folders = TestBed.inject(NoteFolders);
    expect([salva.category, folders.nameOf(salva.folder)]).toEqual(['Estudos', 'Artes']);
    expect(folders.tree().path(salva.folder).map((f) => f.name)).toEqual(['Geografia', 'Artes']);
  });

  it('a pasta: a anotação nova pedida numa pasta (a aberta no mural) já nasce nela; "Sem pasta" tira', async () => {
    const historia = TestBed.inject(NoteFolders).ensureTop('Estudos', 'História');
    await cria({ category: 'Estudos', folder: historia });
    expect(chip('assunto').textContent).toContain('História');
    const p = await abreParte('assunto');
    p.querySelector<HTMLButtonElement>('.raiz')!.click();
    await settle();
    expect(chip('assunto').classList).toContain('vazia');
  });

  it('o que falta abre a parte dele: a data inválida abre a Data', async () => {
    await cria({ title: 'Data ruim' });
    (reader as unknown as { nota: { dateYear: { set(v: string): void } } }).nota.dateYear.set('1900');
    await settle();
    q<HTMLButtonElement>('.foot.escrevendo .pe-salvar')!.click();
    await settle();
    expect(chip('data').classList).toContain('errada');
    expect(parte()!.querySelector('.tira-data.errada')).not.toBeNull();
    expect(dialog().open).toBeTrue();
    expect(store.reviews().length).toBe(0);
  });

  it('as tags sugeridas são só as das anotações do mesmo lugar (o mural, o Kanban ou os dois); as pastas são as do grupo', async () => {
    store.add(note('nmural01', { category: 'Trabalho', tags: ['App'], subject: 'Deploy' }));
    store.add(note('nquadro1', { category: 'Trabalho', tags: ['Daily'], subject: 'Reunião' }));
    store.add(note('nosdois1', { category: 'Trabalho', tags: ['Planejamento'], subject: 'Sprint' }));
    kanban.state.set({ boards: [board([{ note: 'nquadro1', column: 'afazer', importance: null, at: T0 }, { note: 'nosdois1', column: 'afazer', importance: null, wall: true, at: T0 }])], removed: {}, legacy: [] });
    const r = reader as unknown as { tagsAMao(): { label: string }[]; nota: { kanban: { column: { set(v: string | null): void }; setWall(w: boolean): void } } };
    const tags = () => r.tagsAMao().map((t) => t.label).sort();
    const subjects = () => TestBed.inject(NoteFolders).tree().kids('trabalho', null).map((f) => f.name);
    await cria({ category: 'Trabalho' });
    expect(tags()).toEqual(['App', 'Planejamento']);
    expect(subjects()).toEqual(['Deploy', 'Reunião', 'Sprint']);
    r.nota.kanban.column.set('afazer');
    expect(tags()).toEqual(['Daily', 'Planejamento']);
    expect(subjects()).toEqual(['Deploy', 'Reunião', 'Sprint']);
    r.nota.kanban.setWall(true);
    expect(tags()).toEqual(['App', 'Daily', 'Planejamento']);
    expect(subjects()).toEqual(['Deploy', 'Reunião', 'Sprint']);
  });
});
