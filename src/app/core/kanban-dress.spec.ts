import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CardLook, lookFrom, sameLook, sanitizeLook, withLook } from './card-look';
import { KanbanBoard, boardIdFor, dressBoard, lookVersion, redressCards, restoredBoard, sanitizeBoard, updateColumn } from './kanban';
import { KanbanActions } from './kanban-actions';
import { KanbanDresser } from './kanban-dresser';
import { KanbanStore } from './kanban-store';
import { Review, sanitizeReview } from './review';
import { ReviewStore } from './review-store';
import { SharedGroup } from './shared-groups';
import { GROUPS_AUTO, SharedGroupsStore } from './shared-groups-store';
import { SharedRole } from './shared-notes';
import { SHARED_AUTO, SharedEntry, SharedStore } from './shared-store';
import { Toasts } from '../ui/toast';

/** O card padrão das colunas do Kanban: vestir quem chega, e o visual fica com quem sai (só o Desfazer devolve). */

const T0 = '2026-10-17T10:00:00.000Z';
const T1 = '2026-10-17T11:00:00.000Z';
const ID = boardIdFor('trabalho');
const VERMELHO: CardLook = { stock: 'vermelho', pattern: 'gatinhos', scribble: 'moldura', scribbleSeed: 7 };

function board(look: CardLook | null = VERMELHO): KanbanBoard {
  return {
    id: ID,
    category: 'trabalho',
    at: T0,
    columns: [
      { id: 'afazer', name: 'A fazer', icon: 'circulo', color: 'cinza', finishes: false },
      { id: 'bloq', name: 'Bloqueado', icon: 'bloqueio', color: 'vermelho', finishes: false, ...(look ? { look, dresses: true as const } : {}) },
    ],
    cards: [
      { note: 'n1', column: 'afazer', importance: null },
      { note: 'n2', column: 'bloq', importance: null },
    ],
  };
}
const notes = (looks: Record<string, CardLook>) => new Map(Object.entries(looks).map(([id, l]) => [id, { id, category: 'Trabalho', ...l }]));

describe('o visual de uma ficha (card-look)', () => {
  it('pega só os campos do visual, sanea como as fichas e troca sem deixar resto', () => {
    expect(lookFrom({ stock: 'azul', paper: 'canson', id: 'x', game: { name: 'a' } } as Partial<Review> as CardLook)).toEqual({ stock: 'azul', paper: 'canson' });
    // o de sempre não fica; valores desconhecidos saem
    expect(sanitizeLook({ stock: 'azul', paper: 'cartolina', pattern: 'nada-disso', scribble: 'moldura', scribbleSeed: 3, x: 1 })).toEqual({ stock: 'azul', scribble: 'moldura', scribbleSeed: 3 });
    expect(sanitizeLook('lixo')).toEqual({});
    expect(sanitizeLook({ stock: 'rosa', paper: 'aquarela' })).toEqual({ stock: 'rosa', paper: 'canson' });
    expect(withLook<CardLook>({ stock: 'azul', pattern: 'gatinhos', scribble: 'moldura' }, { stock: 'verde' })).toEqual({ stock: 'verde' });
    expect(sameLook({ stock: 'verde' }, { stock: 'verde' })).toBeTrue();
    expect(sameLook({ stock: 'verde' }, { stock: 'verde', pattern: 'gatinhos' })).toBeFalse();
  });
});

describe('o card padrão (dressBoard)', () => {
  it('veste quem está na coluna com o card, guardando o visual de antes; o resto fica', () => {
    const { board: b, looks } = dressBoard(board(), notes({ n1: { stock: 'azul' }, n2: { stock: 'verde', paper: 'canson' } }), T1);
    expect(looks).toEqual([{ note: 'n2', look: VERMELHO }]);
    expect(b.cards[1].dress).toEqual({ col: 'bloq', v: lookVersion(VERMELHO), own: { stock: 'verde', paper: 'canson' } });
    expect(b.cards[0].dress).toBeUndefined();
    expect(b.at).toBe(T1);
    // de novo, sem mudança: o mesmo quadro
    expect(dressBoard(b, notes({ n1: { stock: 'azul' }, n2: VERMELHO }), T1).board).toBe(b);
  });

  it('repintada à mão depois de vestir, fica como a pessoa deixou (até mudar de coluna ou o card mudar)', () => {
    const b = dressBoard(board(), notes({ n2: { stock: 'verde' } }), T1).board;
    expect(dressBoard(b, notes({ n2: { stock: 'azul' } }), T1)).toEqual({ board: b, looks: [] });
    // o card mudou: veste de novo, e o visual de antes continua o primeiro
    const mudou = updateColumn(b, 'bloq', { look: { stock: 'amarelo' } }, T1);
    const r = dressBoard(mudou, notes({ n2: { stock: 'azul' } }), T1);
    expect(r.looks).toEqual([{ note: 'n2', look: { stock: 'amarelo' } }]);
    expect(r.board.cards[1].dress!.own).toEqual({ stock: 'verde' });
  });

  it('saindo para uma coluna sem card, ou com o card desligado, continua vestida e só perde a marca', () => {
    const b = dressBoard(board(), notes({ n2: { stock: 'verde' } }), T1).board;
    const saiu = { ...b, cards: b.cards.map((c) => (c.note === 'n2' ? { ...c, column: 'afazer' } : c)) };
    const r = dressBoard(saiu, notes({ n2: VERMELHO }), T1);
    expect(r.looks).toEqual([]);
    expect(r.board.cards[1].dress).toBeUndefined();
    expect(r.board).not.toBe(saiu);
    // sem marca, nada mais a fazer
    expect(dressBoard(r.board, notes({ n2: VERMELHO }), T1).board).toBe(r.board);
    const off = updateColumn(b, 'bloq', { dresses: undefined }, T1);
    expect(off.columns[1].look).toEqual(VERMELHO);
    const desligado = dressBoard(off, notes({ n2: VERMELHO }), T1);
    expect(desligado.looks).toEqual([]);
    expect(desligado.board.cards[1].dress).toBeUndefined();
  });

  it('de uma coluna com card para outra com card: veste a nova, e o visual de antes é o que vestiu na primeira', () => {
    const duas = board();
    duas.columns = [...duas.columns, { id: 'rev', name: 'Revisão', icon: 'circulo', color: 'azul', finishes: false, look: { stock: 'lilas' }, dresses: true }];
    const b = dressBoard(duas, notes({ n2: { stock: 'verde' } }), T1).board;
    const foi = { ...b, cards: b.cards.map((c) => (c.note === 'n2' ? { ...c, column: 'rev' } : c)) };
    const r = dressBoard(foi, notes({ n2: VERMELHO }), T1);
    expect(r.looks).toEqual([{ note: 'n2', look: { stock: 'lilas' } }]);
    expect(r.board.cards[1].dress).toEqual({ col: 'rev', v: lookVersion({ stock: 'lilas' }), own: VERMELHO });
  });

  it('o Desfazer de uma mudança de lugar (marca por refazer) devolve o visual de antes numa coluna sem card', () => {
    const b = dressBoard(board(), notes({ n2: { stock: 'verde' } }), T1).board;
    const voltou = { ...b, cards: b.cards.map((c) => (c.note === 'n2' ? { ...c, column: 'afazer' } : c)) };
    const marcado = redressCards(voltou, ['n1', 'n2']);
    expect(marcado.cards[1].dress).toEqual({ col: '', v: '', own: { stock: 'verde' } });
    // a que não estava vestida fica como estava
    expect(marcado.cards[0]).toBe(voltou.cards[0]);
    const limpo = board();
    expect(redressCards(limpo, ['n1'])).toBe(limpo);
    const r = dressBoard(marcado, notes({ n2: VERMELHO }), T1);
    expect(r.looks).toEqual([{ note: 'n2', look: { stock: 'verde' } }]);
    expect(r.board.cards[1].dress).toBeUndefined();
  });

  it('não toca nas compartilhadas, nem nas de outra categoria', () => {
    expect(dressBoard(board(), notes({ n2: { stock: 'verde' } }), T1, (id) => id === 'n2').looks).toEqual([]);
    const outra = new Map([['n2', { id: 'n2', category: 'Estudos', stock: 'verde' as const }]]);
    expect(dressBoard(board(), outra, T1).looks).toEqual([]);
  });

  it('o Desfazer de um quadro inteiro deixa as marcas por refazer, com o visual de antes mais antigo', () => {
    const vestido = dressBoard(board(), notes({ n2: { stock: 'verde' } }), T1).board;
    const agora = { ...vestido, cards: vestido.cards.filter((c) => c.note !== 'n2') };
    const volta = restoredBoard(vestido, agora);
    expect(volta.cards[1].dress).toEqual({ col: '', v: '', own: { stock: 'verde' } });
    const r = dressBoard(volta, notes({ n2: { stock: 'verde' } }), T1);
    expect(r.looks).toEqual([{ note: 'n2', look: VERMELHO }]);
    expect(r.board.cards[1].dress!.own).toEqual({ stock: 'verde' });
  });

  it('guardado e lido de novo: o card, o ligado e as marcas (as de coluna que não existe saem)', () => {
    const vestido = dressBoard(board(), notes({ n2: { stock: 'verde' } }), T1).board;
    const lido = sanitizeBoard(JSON.parse(JSON.stringify(vestido)))!;
    expect(lido.columns[1]).toEqual(vestido.columns[1]);
    expect(lido.cards[1].dress).toEqual(vestido.cards[1].dress);
    const raw = JSON.parse(JSON.stringify(vestido));
    raw.cards[1].dress.col = 'sumiu';
    raw.columns[1].dresses = 'sim';
    const torto = sanitizeBoard(raw)!;
    expect(torto.cards[1].dress).toBeUndefined();
    expect(torto.columns[1].dresses).toBeUndefined();
  });
});

describe('o card padrão no site (KanbanDresser)', () => {
  let store: ReviewStore;
  let kanban: KanbanStore;
  const note = (id: string, extra: Record<string, unknown>): Review =>
    ({ ...sanitizeReview({ kind: 'anotacoes', game: { name: id }, category: 'Trabalho', completedAt: '2026-10-01', createdAt: T0, updatedAt: T0, ...extra })!, id });
  const look = (id: string) => lookFrom(store.get(id)!);

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    store = TestBed.inject(ReviewStore);
    store.reviews.set([note('n1', { stock: 'azul' }), note('n2', { stock: 'verde' })]);
    kanban = TestBed.inject(KanbanStore);
    TestBed.inject(KanbanDresser);
  });
  afterEach(() => localStorage.clear());

  it('mover para a coluna com card veste; sair continua vestida; mudar o card repinta só quem está lá', () => {
    kanban.state.set({ boards: [board()], removed: {}, legacy: [] });
    TestBed.tick();
    expect(look('n2')).toEqual(VERMELHO);
    expect(look('n1')).toEqual({ stock: 'azul' });
    TestBed.inject(KanbanActions).move(ID, 'n1', 'bloq');
    TestBed.tick();
    expect(look('n1')).toEqual(VERMELHO);
    TestBed.inject(KanbanActions).move(ID, 'n1', 'afazer');
    TestBed.tick();
    expect(look('n1')).toEqual(VERMELHO);
    expect(kanban.get(ID)!.cards.find((c) => c.note === 'n1')!.dress).toBeUndefined();
    kanban.update(ID, (b, at) => updateColumn(b, 'bloq', { look: { stock: 'lilas' } }, at));
    TestBed.tick();
    expect(look('n2')).toEqual({ stock: 'lilas' });
    expect(look('n1')).toEqual(VERMELHO);
  });

  it('o Desfazer de uma anotação finalizada ao chegar na coluna devolve o lugar e o visual de antes', () => {
    const fim = board();
    fim.columns[1] = { ...fim.columns[1], finishes: true };
    kanban.state.set({ boards: [fim], removed: {}, legacy: [] });
    TestBed.tick();
    const show = spyOn(TestBed.inject(Toasts), 'show').and.callThrough();
    TestBed.inject(KanbanActions).move(ID, 'n1', 'bloq');
    TestBed.tick();
    expect(look('n1')).toEqual(VERMELHO);
    show.calls.mostRecent().args[1]!.run();
    TestBed.tick();
    expect(kanban.get(ID)!.cards.find((c) => c.note === 'n1')!.column).toBe('afazer');
    expect(look('n1')).toEqual({ stock: 'azul' });
  });

  it('tirar a anotação do quadro deixa o visual do card nela, e o Desfazer a põe de volta vestida', () => {
    kanban.state.set({ boards: [board()], removed: {}, legacy: [] });
    TestBed.tick();
    const show = spyOn(TestBed.inject(Toasts), 'show').and.callThrough();
    TestBed.inject(KanbanActions).remove(kanban.get(ID)!, 'n2');
    TestBed.tick();
    expect(look('n2')).toEqual(VERMELHO);
    expect(kanban.get(ID)!.cards.some((c) => c.note === 'n2')).toBeFalse();
    show.calls.mostRecent().args[1]!.run();
    TestBed.tick();
    expect(kanban.get(ID)!.cards.find((c) => c.note === 'n2')!.dress!.col).toBe('bloq');
    expect(look('n2')).toEqual(VERMELHO);
  });
});

describe('o card padrão em Kanban compartilhado (KanbanDresser)', () => {
  const ANA = { codigo: 'AAAA-1111', nome: 'Ana', foto: null };
  const EU = { codigo: 'EEEE-0000', nome: 'Igor', foto: null };
  const GID = 'gTrabalho001';

  let store: ReviewStore;
  let shared: SharedStore;
  let groups: SharedGroupsStore;
  let kanban: KanbanStore;
  let actions: KanbanActions;
  let dresser: KanbanDresser;

  const note = (id: string, extra: Record<string, unknown> = {}): Review =>
    ({ ...sanitizeReview({ kind: 'anotacoes', game: { name: id }, category: 'Trabalho', completedAt: '2026-10-01', createdAt: T0, updatedAt: T0, ...extra })!, id });

  const sharedEntry = (r: Review, papel: SharedRole, grupo: string | null): SharedEntry => ({
    id: r.id,
    dono: ANA,
    papel,
    membros: [{ ...EU, papel: papel === 'dono' ? 'editor' : papel, desde: T0 }],
    rev: 1,
    versao: 1,
    base: r,
    local: null,
    outra: null,
    resolver: false,
    conflito: null,
    atualizadoEm: T0,
    atualizadoPor: ANA,
    pessoal: { org: true, category: 'Trabalho' },
    grupo,
    criadoPor: ANA,
    view: r,
  });

  const sharedGroup = (papel: SharedRole, kb: KanbanBoard): SharedGroup => ({
    id: GID,
    dono: ANA,
    papel,
    rev: 1,
    versao: 1,
    dados: { nome: 'Trabalho', kanban: kb },
    publico: false,
    notas: 2,
    membros: [{ ...EU, papel: papel === 'dono' ? 'editor' : papel, desde: T0 }],
    atualizadoEm: T0,
  });

  const look = (id: string) => lookFrom(store.get(id)!);

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: SHARED_AUTO, useValue: false },
        { provide: GROUPS_AUTO, useValue: false },
      ],
    });
    store = TestBed.inject(ReviewStore);
    shared = TestBed.inject(SharedStore);
    groups = TestBed.inject(SharedGroupsStore);
    kanban = TestBed.inject(KanbanStore);
    actions = TestBed.inject(KanbanActions);
    dresser = TestBed.inject(KanbanDresser);
  });
  afterEach(() => localStorage.clear());

  function mountGroup(papel: SharedRole, kb: KanbanBoard, list: { r: Review; grupo: string | null }[]): void {
    const map = new Map<string, SharedEntry>();
    for (const { r, grupo } of list) map.set(r.id, sharedEntry(r, papel, grupo));
    shared.entries.set(map);
    store.reviews.set(list.map((x) => x.r));
    groups.entries.set(new Map([[GID, sharedGroup(papel, kb)]]));
    TestBed.tick();
  }

  it('veste as anotações do grupo compartilhado quando o usuário escreve no grupo (editor/gestor/dono)', () => {
    const n1 = note('n1', { stock: 'azul' });
    const n2 = note('n2', { stock: 'verde' });
    mountGroup('editor', board(), [
      { r: n1, grupo: GID },
      { r: n2, grupo: GID },
    ]);
    // n2 já estava na coluna com card padrão → vestida; n1 continua azul
    expect(look('n2')).toEqual(VERMELHO);
    expect(look('n1')).toEqual({ stock: 'azul' });
    // mover n1 para a coluna com card padrão veste n1 também e salva na edição local da compartilhada
    actions.move(ID, 'n1', 'bloq');
    TestBed.tick();
    expect(look('n1')).toEqual(VERMELHO);
    expect(lookFrom(shared.get('n1')!.local!)).toEqual(VERMELHO);
    // mudar o card padrão repinta quem está na coluna, em lote
    const batchSpy = spyOn(shared, 'batch').and.callThrough();
    kanban.update(ID, (b, at) => updateColumn(b, 'bloq', { look: { stock: 'lilas' } }, at));
    TestBed.tick();
    expect(look('n1')).toEqual({ stock: 'lilas' });
    expect(look('n2')).toEqual({ stock: 'lilas' });
    expect(batchSpy).toHaveBeenCalledTimes(1);
  });

  it('leitor num grupo compartilhado não veste o quadro nem altera anotações', () => {
    const n2 = note('n2', { stock: 'verde' });
    const updateSpy = spyOn(groups, 'updateBoard').and.callThrough();
    mountGroup('leitor', board(), [{ r: n2, grupo: GID }]);
    expect(look('n2')).toEqual({ stock: 'verde' });
    expect(shared.get('n2')!.local).toBeNull();
    expect(updateSpy).not.toHaveBeenCalled();
    expect(dresser.canDress(ID, 'n2')).toBeFalse();
  });

  it('compartilhada solta (sem grupo) continua intocada tanto em quadro pessoal quanto em quadro compartilhado', () => {
    const solta = note('n2', { stock: 'verde' });
    // quadro pessoal com nota compartilhada solta
    shared.entries.set(new Map([['n2', sharedEntry(solta, 'editor', null)]]));
    store.reviews.set([solta]);
    kanban.state.set({ boards: [board()], removed: {}, legacy: [] });
    TestBed.tick();
    expect(look('n2')).toEqual({ stock: 'verde' });
    expect(shared.get('n2')!.local).toBeNull();

    // quadro compartilhado com nota compartilhada solta (grupo: null)
    groups.entries.set(new Map([[GID, sharedGroup('editor', board())]]));
    TestBed.tick();
    expect(look('n2')).toEqual({ stock: 'verde' });
    expect(shared.get('n2')!.local).toBeNull();
  });

  it('Desfazer de mover ou adicionar carta em Kanban compartilhado devolve o visual anterior', () => {
    const n1 = note('n1', { stock: 'azul' });
    const n3 = note('n3', { stock: 'rosa' });
    const fim = board();
    fim.columns[1] = { ...fim.columns[1], finishes: true };
    mountGroup('editor', fim, [
      { r: n1, grupo: GID },
      { r: n3, grupo: GID },
    ]);
    const show = spyOn(TestBed.inject(Toasts), 'show').and.callThrough();
    // mover n1 (já estava no quadro) para coluna que finaliza e veste → Desfazer devolve azul
    actions.move(ID, 'n1', 'bloq');
    TestBed.tick();
    expect(look('n1')).toEqual(VERMELHO);
    show.calls.mostRecent().args[1]!.run();
    TestBed.tick();
    expect(look('n1')).toEqual({ stock: 'azul' });
    // pôr n3 (veio de fora do quadro) na coluna que finaliza e veste → Desfazer tira e devolve rosa
    actions.move(ID, 'n3', 'bloq');
    TestBed.tick();
    expect(look('n3')).toEqual(VERMELHO);
    show.calls.mostRecent().args[1]!.run();
    TestBed.tick();
    expect(kanban.get(ID)!.cards.some((c) => c.note === 'n3')).toBeFalse();
    expect(look('n3')).toEqual({ stock: 'rosa' });
  });

  it('não reescreve a nota quando o quadro remoto já chega com a marca de vestida atual', () => {
    const n2 = note('n2', { stock: 'verde' });
    const dressed = board();
    dressed.cards[1] = { ...dressed.cards[1], dress: { col: 'bloq', v: lookVersion(VERMELHO), own: { stock: 'verde' } } };
    const updateSpy = spyOn(groups, 'updateBoard').and.callThrough();
    mountGroup('editor', dressed, [{ r: n2, grupo: GID }]);
    expect(updateSpy).not.toHaveBeenCalled();
    expect(shared.get('n2')!.local).toBeNull();
  });
});
