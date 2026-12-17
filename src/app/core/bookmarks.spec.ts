import { Bookmark, BOOKMARKS_MAX, lineKey, lineKeys, mergeBookmarks, placeOf, rebaseBookmarks, sanitizeBookmarks, withBookmarksMoved } from './bookmarks';
import { Review, sanitizeReview, storedNote } from './review';
import { mergeNote, personalOf, sanitizePersonal, sharedContent, withPersonal } from './shared-notes';
import { mergeFicha } from './ficha-merge';
import { shownCard } from './cloud-sync';
import { unknownOf, withUnknown } from './keep-unknown';

/** Os marca-páginas (PLANO-MARCA-PAGINAS.md, rodada 1): o dado, a linha, o texto que muda e a junção. */

const T0 = '2026-12-16T10:00:00.000Z';
const T1 = '2026-12-16T11:00:00.000Z';
const T2 = '2026-12-16T12:00:00.000Z';

function mark(id: string, line: number, text: string, extra: Partial<Bookmark> = {}): Bookmark {
  return { id: `b${id}000000`, line, text, at: T0, ...extra };
}

function note(extra: Record<string, unknown> = {}): Review {
  return sanitizeReview({
    id: 'nota-marcada',
    kind: 'anotacoes',
    game: { name: 'Leitura longa', coverUrl: null, source: 'manual' },
    text: '# Capítulo 1\nUm parágrafo.\n- [ ] item\nOutro parágrafo.',
    completedAt: '2026-12-16',
    createdAt: T0,
    updatedAt: T0,
    ...extra,
  })!;
}

describe('marca-páginas: o dado', () => {
  it('a linha guardada é sem as marcas de título, lista, tarefa e card; marcar a tarefa não muda a linha', () => {
    expect(lineKey('  ## Capítulo  2 ')).toBe('Capítulo 2');
    expect(lineKey('- [ ] comprar leite')).toBe('comprar leite');
    expect(lineKey('- [x] comprar leite')).toBe('comprar leite');
    expect(lineKey('> [!aviso] Cuidado')).toBe('[!aviso] Cuidado');
    expect(lineKey('> - 3. dentro')).toBe('dentro');
    expect(lineKey('x'.repeat(300)).length).toBe(120);
  });

  it('guarda só as fitas que servem, sem id repetido, com a cor das cores dos cards e a nota curta', () => {
    const r = note({
      bookmarks: [
        { id: 'babcdef12', line: 1, text: 'Um parágrafo.', color: 'azul', note: '  volto  aqui ', public: true, at: T0 },
        { id: 'babcdef12', line: 2, text: 'repetida', at: T0 },
        { id: 'sem-b', line: 1, text: '', at: T0 },
        { id: 'bvermelha1', line: 3, text: 'Outro parágrafo.', color: 'vermelho', public: 'sim', at: T0 },
        { id: 'bcorfalsa1', line: 3, text: '', color: 'roxo-neon', note: 'n'.repeat(200), at: T0 },
        { id: 'blinharuim', line: -1, text: '', at: T0 },
        { id: 'bsemhora01', line: 1, text: '' },
      ],
    });
    expect(r.bookmarks).toEqual([
      { id: 'babcdef12', line: 1, text: 'Um parágrafo.', color: 'azul', note: 'volto aqui', public: true, at: T0 },
      // o vermelho é o de sempre (não se escreve); "público" só com true
      { id: 'bvermelha1', line: 3, text: 'Outro parágrafo.', at: T0 },
      { id: 'bcorfalsa1', line: 3, text: '', note: 'n'.repeat(140), at: T0 },
    ]);
    expect(note({ bookmarks: [] }).bookmarks).toBeUndefined();
    expect(note({ bookmarks: 'x' }).bookmarks).toBeUndefined();
    // vão para o armazenamento e o backup como estão
    expect(storedNote(r).bookmarks).toEqual(r.bookmarks);
  });

  it('o canvas não tem linhas: nada de fita', () => {
    const r = sanitizeReview({ ...storedNote(note()), id: 'cv-quadroDeTesteAbc123456', bookmarks: [mark('a', 0, '')] })!;
    expect(r.bookmarks).toBeUndefined();
  });

  it('guarda até o teto, as mais novas', () => {
    const many = Array.from({ length: BOOKMARKS_MAX + 5 }, (_, i) => ({ id: `bmuitas${String(i).padStart(3, '0')}`, line: i, text: '', at: new Date(Date.parse(T0) + i * 1000).toISOString() }));
    const kept = sanitizeBookmarks(many)!;
    expect(kept.length).toBe(BOOKMARKS_MAX);
    expect(kept[0].id).toBe('bmuitas005');
  });
});

describe('marca-páginas: achar a linha', () => {
  const keys = lineKeys('a\nb\nc\nb\nd');

  it('a dela, com o mesmo texto; senão a de mesmo texto mais perto; senão a mesma linha', () => {
    expect(placeOf({ line: 1, text: 'b' }, keys)).toBe(1);
    expect(placeOf({ line: 2, text: 'b' }, keys)).toBe(1);
    expect(placeOf({ line: 4, text: 'b' }, keys)).toBe(3);
    expect(placeOf({ line: 0, text: 'd' }, keys)).toBe(4);
    expect(placeOf({ line: 2, text: 'sumiu' }, keys)).toBe(2);
    expect(placeOf({ line: 40, text: 'sumiu' }, keys)).toBe(4);
    expect(placeOf({ line: 0, text: '' }, [])).toBe(-1);
  });

  it('o texto salvo leva cada fita para onde a linha dela foi; a corrigida fica nela; a apagada vai para a próxima', () => {
    const before = 'título\num\ndois\ntrês\nquatro';
    const after = 'linha nova\ntítulo\num\ntrês\nquatro mudado';
    const list = [mark('a', 1, 'um'), mark('b', 2, 'dois'), mark('c', 3, 'três'), mark('d', 4, 'quatro')];
    const out = rebaseBookmarks(before, after, list);
    expect(out.map((b) => [b.line, b.text])).toEqual([
      [2, 'um'],
      [3, 'três'],
      [3, 'três'],
      [4, 'quatro mudado'],
    ]);
    // a última linha apagada: a fita vai para a última que ficou
    expect(rebaseBookmarks('a\nb', 'a', [mark('e', 1, 'b')]).map((b) => b.line)).toEqual([0]);
    // mudar de linha não é mexer na fita: a hora fica
    expect(out.every((b) => b.at === T0)).toBeTrue();
    // nada mudou: os mesmos objetos
    const same = rebaseBookmarks(before, before + '', list);
    expect(same[0]).toBe(list[0]);
  });

  it('marcar a tarefa como feita não mexe na fita dela', () => {
    const list = [mark('a', 2, 'item')];
    const r = note({ bookmarks: list });
    const out = withBookmarksMoved(r, { ...r, text: r.text.replace('- [ ] item', '- [x] item') });
    expect(out.bookmarks![0]).toEqual(r.bookmarks![0]);
  });
});

describe('marca-páginas: a junção', () => {
  it('duas fitas novas, uma de cada lado, ficam as duas', () => {
    const a = [mark('a', 1, 'x')];
    const b = [mark('b', 2, 'y')];
    expect(mergeBookmarks([], a, b).map((x) => x.id)).toEqual([a[0].id, b[0].id]);
  });

  it('a apagada de um lado sai, mesmo mexida do outro', () => {
    const o = [mark('a', 1, 'x')];
    expect(mergeBookmarks(o, [], [{ ...o[0], color: 'azul', at: T1 }])).toEqual([]);
    expect(mergeBookmarks(o, [{ ...o[0], color: 'azul', at: T1 }], [])).toEqual([]);
  });

  it('mexida dos dois lados, fica a mais nova; mexida de um lado, fica a mexida', () => {
    const o = [mark('a', 1, 'x')];
    const cor = { ...o[0], color: 'azul', at: T2 };
    const nota = { ...o[0], note: 'aqui', at: T1 };
    expect(mergeBookmarks(o, [cor], [nota])).toEqual([cor]);
    expect(mergeBookmarks(o, [nota], [cor])).toEqual([cor]);
    expect(mergeBookmarks(o, o, [nota])).toEqual([nota]);
    expect(mergeBookmarks(o, [nota], o)).toEqual([nota]);
  });

  it('a anotação da conta mexida em dois aparelhos: as fitas se juntam sem conflito', () => {
    const o = note();
    const a = { ...o, bookmarks: [mark('a', 1, 'Um parágrafo.')], updatedAt: T1 };
    const b = { ...o, text: o.text + '\nMais.', bookmarks: [mark('b', 3, 'Outro parágrafo.')], updatedAt: T2 };
    const m = mergeFicha(o, a, b);
    expect(m.parts).toEqual([]);
    expect(m.merged.bookmarks!.map((x) => x.id)).toEqual([a.bookmarks[0].id, b.bookmarks[0].id]);
  });
});

describe('marca-páginas: quem vê', () => {
  const pub = mark('p', 1, 'Um parágrafo.', { public: true });
  const priv = mark('s', 3, 'Outro parágrafo.');

  it('o mural público leva só as públicas', () => {
    const r = note({ bookmarks: [pub, priv] });
    expect(shownCard(r, new Set()).bookmarks).toEqual([pub]);
    expect('bookmarks' in shownCard(note({ bookmarks: [priv] }), new Set())).toBeFalse();
    const soPublicas = note({ bookmarks: [pub] });
    expect(shownCard(soPublicas, new Set())).toBe(soPublicas);
  });

  it('na compartilhada, a privada mora no lugar de cada um e nunca no conteúdo', () => {
    for (const inGroup of [false, true]) {
      const r = note({ bookmarks: [pub, priv] });
      expect(sharedContent(r, inGroup)['bookmarks']).toEqual([pub]);
      const mine = personalOf(r, inGroup);
      expect(mine.bookmarks).toEqual([priv]);
      expect(sanitizePersonal(JSON.parse(JSON.stringify(mine))).bookmarks).toEqual([priv]);
      // o que vem da nuvem nunca põe uma privada (a de outra pessoa que se colou no conteúdo não aparece)
      const content = sanitizeReview({ ...sharedContent(r, inGroup), bookmarks: [pub, mark('x', 2, 'item')] })!;
      expect(withPersonal(content, mine, inGroup).bookmarks).toEqual([pub, priv]);
    }
  });

  it('duas pessoas pondo fitas públicas ao mesmo tempo: as duas ficam, sem conflito', () => {
    const o = note();
    const ana = { ...o, bookmarks: [mark('a', 1, 'Um parágrafo.', { public: true })], updatedAt: T1 };
    const bia = { ...o, bookmarks: [mark('b', 3, 'Outro parágrafo.', { public: true })], updatedAt: T2 };
    const m = mergeNote(o, ana, bia);
    expect(m.parts).toEqual([]);
    expect(m.merged.bookmarks!.map((x) => x.id)).toEqual([ana.bookmarks[0].id, bia.bookmarks[0].id]);
  });
});

describe('marca-páginas: a aba velha', () => {
  it('uma build que não conhece as fitas grava a anotação sem perdê-las', () => {
    const stored = storedNote(note({ bookmarks: [mark('a', 1, 'Um parágrafo.')] }));
    // a build de antes: o saneamento de hoje sem o campo
    const old = (raw: unknown) => {
      const { bookmarks: _b, ...rest } = storedNote(sanitizeReview(raw)!);
      return rest;
    };
    const extras = unknownOf(stored, old(stored));
    const changed = { ...old(stored), text: 'mudou na aba velha' };
    const out = withUnknown(changed, extras) as Record<string, unknown>;
    expect(out['text']).toBe('mudou na aba velha');
    expect(out['bookmarks']).toEqual(stored.bookmarks);
  });
});
