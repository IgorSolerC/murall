import { Review, doneCount, doneDate, isDone, isDoneForAll, sanitizeReview, settledDoneAt, storedNote, withDone, withDoneFor } from './review';
import { mergeDoneBy, mergeNote, sameShared, sharedContent, writersOf } from './shared-notes';

/** "Finalizar para mim" nas compartilhadas (PLANO-FINALIZAR-PARA-MIM.md, Feature 1): o dado e a junção. */

const ANA = 'AAAA-1111';
const BIA = 'BBBB-2222';
const CRIS = 'CCCC-3333';

function note(extra: Record<string, unknown> = {}): Review {
  return sanitizeReview({
    id: 'nota-1',
    kind: 'anotacoes',
    game: { name: 'Prova 2', coverUrl: null, source: 'manual' },
    text: 'revisar',
    completedAt: '2026-12-02',
    createdAt: '2026-12-02T10:00:00.000Z',
    updatedAt: '2026-12-02T10:00:00.000Z',
    ...extra,
  })!;
}

describe('finalizar para mim: o dado', () => {
  it('guarda quem finalizou para si, só com códigos e datas que servem', () => {
    const r = note({ doneBy: { [ANA]: '2026-12-02T11:00:00.000Z', 'nao-e-codigo': '2026-12-02T11:00:00.000Z', [BIA]: 'ontem' } });
    expect(r.doneBy).toEqual({ [ANA]: '2026-12-02T11:00:00.000Z' });
    expect(note({ doneBy: [ANA] }).doneBy).toBeUndefined();
    expect(note({ doneBy: {} }).doneBy).toBeUndefined();
  });

  it('o "finalizada para mim" nunca se grava nem vai para a nuvem', () => {
    const r = { ...note({ doneBy: { [ANA]: '2026-12-02T11:00:00.000Z' } }), doneMine: '2026-12-02T11:00:00.000Z' };
    expect('doneMine' in storedNote(r)).toBeFalse();
    expect('doneMine' in sharedContent(r)).toBeFalse();
    expect('doneMine' in sharedContent(r, true)).toBeFalse();
    expect(sharedContent(r)['doneBy']).toEqual({ [ANA]: '2026-12-02T11:00:00.000Z' });
    expect(sanitizeReview(r)!.doneMine).toBeUndefined();
    expect(sameShared(r, { ...r, doneMine: undefined })).toBeTrue();
  });

  it('finalizada para mim é a finalizada de sempre no meu mural; para todos, só com o doneAt', () => {
    const mine = { ...note(), doneMine: '2026-12-02T11:00:00.000Z' };
    expect(isDone(mine)).toBeTrue();
    expect(isDoneForAll(mine)).toBeFalse();
    expect(doneDate(mine)).toBe('2026-12-02T11:00:00.000Z');
    const all = note({ doneAt: '2026-12-01T09:00:00.000Z' });
    expect(isDoneForAll(all)).toBeTrue();
    expect(doneDate({ ...all, doneMine: '2026-12-02T11:00:00.000Z' })).toBe('2026-12-01T09:00:00.000Z');
    expect(isDone(note())).toBeFalse();
  });

  it('a marca de cada um entra e sai sem mexer na dos outros nem no doneAt', () => {
    const now = '2026-12-02T12:00:00.000Z';
    const a = withDoneFor(note({ doneBy: { [BIA]: '2026-12-02T11:00:00.000Z' } }), ANA, true, now);
    expect(a.doneBy).toEqual({ [BIA]: '2026-12-02T11:00:00.000Z', [ANA]: now });
    expect(a.doneMine).toBe(now);
    expect(a.doneAt).toBeUndefined();
    const b = withDoneFor(a, ANA, false, now);
    expect(b.doneBy).toEqual({ [BIA]: '2026-12-02T11:00:00.000Z' });
    expect(b.doneMine).toBeUndefined();
    expect(withDoneFor(b, BIA, false, now).doneBy).toBeUndefined();
  });

  it('finalizar para todos guarda as marcas; abrir de novo para todos as tira (o Desfazer pode guardar)', () => {
    const now = '2026-12-02T12:00:00.000Z';
    const marked = note({ doneBy: { [BIA]: '2026-12-02T11:00:00.000Z' } });
    const done = withDone(marked, true, now);
    expect(done.doneAt).toBe(now);
    expect(done.doneBy).toEqual(marked.doneBy);
    expect(withDone(done, false, now).doneBy).toBeUndefined();
    expect(withDone(done, false, now, true).doneBy).toEqual(marked.doneBy);
    expect(withDone(done, false, now).doneAt).toBeUndefined();
  });

  it('conta quem finalizou e quem falta entre quem escreve', () => {
    const r = note({ doneBy: { [BIA]: '2026-12-02T11:00:00.000Z', [CRIS]: '2026-12-02T11:00:00.000Z' } });
    expect(doneCount(r, [ANA, BIA])).toEqual({ done: [BIA], missing: [ANA] });
  });

  it('todos que escrevem finalizaram: fica finalizada para todos no dia da última marca, sempre o mesmo', () => {
    const r = note({ doneBy: { [ANA]: '2026-12-02T11:00:00.000Z', [BIA]: '2026-12-02T13:00:00.000Z' } });
    expect(settledDoneAt(r, [ANA, BIA])).toBe('2026-12-02T13:00:00.000Z');
    expect(settledDoneAt(r, [ANA, BIA, CRIS])).toBeNull();
    expect(settledDoneAt({ ...r, doneAt: '2026-12-01T00:00:00.000Z' }, [ANA, BIA])).toBeNull();
    expect(settledDoneAt(r, [])).toBeNull();
  });

  it('quem conta: o dono e quem escreve, nunca o leitor', () => {
    expect(writersOf(ANA, [{ codigo: BIA, papel: 'editor' }, { codigo: CRIS, papel: 'leitor' }])).toEqual([ANA, BIA]);
    expect(writersOf(ANA, [{ codigo: BIA, papel: 'gestor' }, { codigo: ANA, papel: 'editor' }])).toEqual([ANA, BIA]);
  });
});

describe('finalizar para mim: a junção', () => {
  const t1 = '2026-12-02T11:00:00.000Z';
  const t2 = '2026-12-02T12:00:00.000Z';

  it('pessoa a pessoa: a que um pôs entra, a que um tirou sai, as duas puseram fica a mais antiga', () => {
    expect(mergeDoneBy({}, { [ANA]: t1 }, { [BIA]: t2 })).toEqual({ [ANA]: t1, [BIA]: t2 });
    expect(mergeDoneBy({ [ANA]: t1 }, {}, { [ANA]: t1, [BIA]: t2 })).toEqual({ [BIA]: t2 });
    expect(mergeDoneBy({}, { [ANA]: t2 }, { [ANA]: t1 })).toEqual({ [ANA]: t1 });
    expect(mergeDoneBy(undefined, null, [ANA])).toEqual({});
    // a marca refeita (abriu e finalizou de novo para si) de um lado, o outro sem mexer: fica a nova
    expect(mergeDoneBy({ [ANA]: t1 }, { [ANA]: t2 }, { [ANA]: t1 })).toEqual({ [ANA]: t2 });
    expect(mergeDoneBy({ [ANA]: t1 }, { [ANA]: t1 }, { [ANA]: t2 })).toEqual({ [ANA]: t2 });
  });

  it('duas pessoas finalizam para si ao mesmo tempo: as duas marcas ficam, sem conflito', () => {
    const o = note();
    const a = withDoneFor(o, ANA, true, t1);
    const b = withDoneFor({ ...o, text: 'revisar\nexercícios' }, BIA, true, t2);
    const m = mergeNote(o, a, b);
    expect(m.parts).toEqual([]);
    expect(m.merged.doneBy).toEqual({ [ANA]: t1, [BIA]: t2 });
    expect(m.merged.doneMine).toBeUndefined();
    expect(m.merged.text).toBe('revisar\nexercícios');
  });

  it('uma abre de novo para todos enquanto a outra finalizava para si: fica aberta, só com a marca nova', () => {
    const o = note({ doneAt: t1, doneBy: { [ANA]: t1 } });
    const a = withDone(o, false, t2);
    const b = withDoneFor(o, BIA, true, t2);
    const m = mergeNote(o, a, b);
    expect(m.parts).toEqual([]);
    expect(m.merged.doneAt).toBeUndefined();
    expect(m.merged.doneBy).toEqual({ [BIA]: t2 });
  });

  it('as duas dão a última marca ao mesmo tempo e acertam: o mesmo doneAt dos dois lados', () => {
    const o = note({ doneBy: { [ANA]: t1, [BIA]: t2 } });
    const at = settledDoneAt(o, [ANA, BIA])!;
    const m = mergeNote(o, { ...o, doneAt: at }, { ...o, doneAt: at });
    expect(m.parts).toEqual([]);
    expect(m.merged.doneAt).toBe(t2);
  });

  it('numa de grupo compartilhado também', () => {
    const o = note({ folder: 'pabcdef1' });
    const m = mergeNote(o, withDoneFor(o, ANA, true, t1), withDoneFor(o, BIA, true, t2), true);
    expect(m.parts).toEqual([]);
    expect(m.merged.doneBy).toEqual({ [ANA]: t1, [BIA]: t2 });
  });
});
