import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CALENDAR_KEY, CalendarStore } from './calendar-store';
import { ReviewStore } from './review-store';
import { sanitizeReview, storedNote } from './review';
import { sanitizeNotesConfig } from './mural-config';
import { forgetNewerBuild, sawNewerBuild, unknownOf, UnknownKeeper, withUnknown } from './keep-unknown';
import { keepsUnknown, onOtherTab, writeJson } from './storage';

/** Um saneamento de mentira: esta "build" só conhece `id`, `title` e `paper` (`liso` ou `pautado`) nos itens. */
const PAPERS = ['liso', 'pautado'];
function sanitize(raw: unknown): { items: { id: string; title: string; paper: string }[] } {
  const r = raw as { items?: unknown };
  const items = Array.isArray(r?.items) ? r.items : [];
  return {
    items: items
      .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && typeof x['id'] === 'string' && x['kind'] !== 'novo')
      .map((x) => ({ id: x['id'] as string, title: String(x['title'] ?? ''), paper: PAPERS.includes(x['paper'] as string) ? (x['paper'] as string) : 'liso' })),
  };
}

// Fora de qualquer describe: vale para a suíte inteira. Um spec que finge uma build mais nova (newer-build, a
// sincronização) deixaria a marca de aba velha para os que rodam depois.
afterEach(() => forgetNewerBuild());

describe('keep-unknown: a aba velha não joga fora o que não conhece', () => {
  const stored = {
    items: [
      { id: 'a', title: 'A', paper: 'kraft', doneBy: ['x'] },
      { id: 'b', title: 'B', paper: 'pautado' },
      { id: 'c', kind: 'novo', title: 'só a build nova mostra' },
    ],
    respostas: { q1: 2 },
  };

  it('num site em dia não há diferença', () => {
    const known = sanitize({ items: [{ id: 'a', title: 'A', paper: 'liso' }] });
    expect(unknownOf(known, sanitize(known))).toBeNull();
    expect(withUnknown(known, null)).toBe(known);
  });

  it('devolve campo novo, valor trocado, item escondido e campo do topo, e o que a pessoa mudou vale', () => {
    const extras = unknownOf(stored, sanitize(stored));
    const mine = sanitize(stored);
    // a pessoa renomeou "B" e pôs um item
    mine.items[1] = { ...mine.items[1], title: 'B2' };
    mine.items.push({ id: 'd', title: 'D', paper: 'liso' });
    const out = withUnknown(mine, extras) as unknown as typeof stored;
    expect(out.respostas).toEqual({ q1: 2 });
    expect(out.items.map((i) => i.id)).toEqual(['a', 'b', 'd', 'c']);
    expect(out.items[0]).toEqual({ id: 'a', title: 'A', paper: 'kraft', doneBy: ['x'] });
    expect(out.items[1]).toEqual({ id: 'b', title: 'B2', paper: 'pautado' });
    expect(out.items[3]).toEqual(stored.items[2]);
  });

  it('a pasta que conta as pendentes: a aba velha recolore a pasta e o pedido fica (PLANO-PASTAS-PENDENTES.md, D5)', () => {
    const stored = { folders: [{ id: 'pprov0000001', group: 'estudos', name: 'Provas', parent: null, look: { color: 'azul', pending: true } }] };
    // a build de antes não conhecia o `pending`: o saneamento dela é o de hoje sem ele
    const old = (raw: unknown) => {
      const c = sanitizeNotesConfig(raw);
      return { ...c, folders: c.folders.map(({ look, ...f }) => ({ ...f, look: { color: look!.color! } })) };
    };
    const extras = unknownOf(stored, old(stored));
    const mine = old(stored);
    mine.folders[0] = { ...mine.folders[0], name: 'Provas de 2026', look: { color: 'verde' } };
    const out = sanitizeNotesConfig(withUnknown(mine, extras));
    expect(out.folders[0]).toEqual({ id: 'pprov0000001', group: 'estudos', name: 'Provas de 2026', parent: null, look: { color: 'verde', pending: true } });
  });

  it('o que a pessoa mudou aqui vence o valor que esta build não entendia', () => {
    const extras = unknownOf(stored, sanitize(stored));
    const mine = sanitize(stored);
    mine.items[0] = { ...mine.items[0], paper: 'pautado' };
    const out = withUnknown(mine, extras) as unknown as typeof stored;
    expect(out.items[0].paper).toBe('pautado');
    expect(out.items[0].doneBy).toEqual(['x']);
  });

  it('o item que a pessoa apagou continua apagado, sem os campos novos dele', () => {
    const extras = unknownOf(stored, sanitize(stored));
    const mine = sanitize(stored);
    mine.items.splice(0, 1);
    const out = withUnknown(mine, extras) as unknown as typeof stored;
    expect(out.items.map((i) => i.id)).toEqual(['b', 'c']);
  });

  it('lixo de outro tipo não volta', () => {
    expect(unknownOf({ items: 'quebrado' }, sanitize({ items: 'quebrado' }))).toBeNull();
  });

  it('UnknownKeeper lembra a diferença do mesmo texto e acompanha o texto novo', () => {
    let reads = 0;
    const keeper = new UnknownKeeper((raw) => (reads++, sanitize(raw)));
    const text = JSON.stringify(stored);
    const first = JSON.parse(keeper.keep(sanitize(stored), text));
    expect(first.items[0].doneBy).toEqual(['x']);
    // a próxima gravação parte do que esta aba gravou: não confere de novo
    const again = JSON.parse(keeper.keep(sanitize(stored), JSON.stringify(first)));
    expect(again.respostas).toEqual({ q1: 2 });
    expect(reads).toBe(1);
    // nada guardado (a limpeza): nada a devolver
    expect(JSON.parse(keeper.keep({ items: [] }, null))).toEqual({ items: [] });
  });

  describe('writeJson numa aba velha', () => {
    const KEY = 'meu-mural:teste-desconhecido';
    beforeAll(() => keepsUnknown(KEY, sanitize));
    afterEach(() => {
      localStorage.removeItem(KEY);
      forgetNewerBuild();
    });

    it('num site em dia grava como sempre', () => {
      localStorage.setItem(KEY, JSON.stringify(stored));
      writeJson(KEY, sanitize(stored));
      expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(sanitize(stored));
    });

    it('numa aba velha, grava o que a pessoa fez e mantém o resto', () => {
      sawNewerBuild();
      localStorage.setItem(KEY, JSON.stringify(stored));
      const mine = sanitize(stored);
      mine.items[0].title = 'A2';
      writeJson(KEY, mine);
      const out = JSON.parse(localStorage.getItem(KEY)!);
      expect(out.items[0]).toEqual({ id: 'a', title: 'A2', paper: 'kraft', doneBy: ['x'] });
      expect(out.items[2]).toEqual(stored.items[2]);
      expect(out.respostas).toEqual({ q1: 2 });
    });

    it('quem acompanha a chave recebe como "visto" o que esta aba tinha, sem os campos que ela não conhece', () => {
      sawNewerBuild();
      localStorage.setItem(KEY, JSON.stringify(stored));
      const heard: (string | null)[] = [];
      const stop = onOtherTab(KEY, (before) => heard.push(before));
      try {
        const mine = sanitize(stored);
        writeJson(KEY, mine);
        // a outra aba grava
        localStorage.setItem(KEY, JSON.stringify({ items: [] }));
        window.dispatchEvent(new StorageEvent('storage', { key: KEY, storageArea: localStorage }));
        expect(heard).toEqual([JSON.stringify(mine)]);
      } finally {
        stop();
      }
    });
  });

  describe('uma loja de verdade (o Calendário)', () => {
    afterEach(() => {
      localStorage.removeItem(CALENDAR_KEY);
      forgetNewerBuild();
    });

    it('a aba velha salva o lembrete novo sem tirar o campo que só a build nova conhece', () => {
      const at = '2026-12-01T10:00:00.000Z';
      localStorage.setItem(
        CALENDAR_KEY,
        JSON.stringify({ reminders: [{ id: 'r1', title: 'Dentista', date: '2026-12-20', at, cor: 'roxa-nova' }], removed: {}, campoNovo: { x: 1 } }),
      );
      sawNewerBuild();
      TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
      const cal = TestBed.inject(CalendarStore);
      cal.save({ ...cal.blank('2026-12-21'), id: 'r2', title: 'Prova' });
      TestBed.tick();
      const out = JSON.parse(localStorage.getItem(CALENDAR_KEY)!);
      expect(out.reminders.map((r: { id: string }) => r.id).sort()).toEqual(['r1', 'r2']);
      expect(out.reminders.find((r: { id: string }) => r.id === 'r1').cor).toBe('roxa-nova');
      expect(out.campoNovo).toEqual({ x: 1 });
    });
  });

  describe('as anotações (no LocalData)', () => {
    const NOTES_KEY = 'mural-de-jogos:anotacoes:v1';
    afterEach(() => localStorage.removeItem(NOTES_KEY));

    it('finalizar numa aba velha guarda o "feito" e mantém o campo que só a build nova conhece', () => {
      const base = storedNote(
        sanitizeReview({ id: 'nota0001', kind: 'anotacoes', game: { name: 'Mercado' }, text: '- [ ] leite', createdAt: '2026-10-01T10:00:00.000Z', updatedAt: '2026-10-01T10:00:00.000Z' })!,
      );
      localStorage.setItem(NOTES_KEY, JSON.stringify([{ ...base, doneByNovo: ['ana'] }]));
      sawNewerBuild();
      TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
      const store = TestBed.inject(ReviewStore);
      const n = store.get('nota0001')!;
      expect((n as unknown as Record<string, unknown>)['doneByNovo']).toBeUndefined();
      store.update({ ...n, text: '- [x] leite', updatedAt: '2026-10-02T10:00:00.000Z' });
      TestBed.tick();
      const out = JSON.parse(localStorage.getItem(NOTES_KEY)!);
      expect(out[0].text).toBe('- [x] leite');
      expect(out[0].doneByNovo).toEqual(['ana']);
    });
  });
});
