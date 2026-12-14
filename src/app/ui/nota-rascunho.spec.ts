import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ReviewStore } from '../core/review-store';
import { DEFAULT_NEW_PAPER } from '../core/paper';
import type { Review } from '../core/review';
import { Confirm } from './confirm';
import { NotaRascunho } from './nota-rascunho';

/** O rascunho de uma anotação (PLANO-EDITAR-NA-LEITURA.md, D2): a peça que o editor de sempre e a leitura usam. */
describe('NotaRascunho (o que se escreve numa anotação, e o salvar)', () => {
  let store: ReviewStore;
  const novo = () => TestBed.runInInjectionContext(() => new NotaRascunho());

  /** Uma anotação escrita do zero, com grupo e tag (sem pergunta nenhuma no salvar). */
  function escrita(r: NotaRascunho, nome = 'Lisboa', texto = 'Cinco dias.'): void {
    r.kind.set('anotacoes');
    r.setNoteTitle(nome);
    r.noteCategory.set('Viagens');
    r.noteTags.set(['viagem']);
    r.setDateParts('2026-12-09');
    r.text.set(`  ${texto}  `);
  }

  /** Começa a escrever numa que já existe, como o editor (e a leitura) a carregam. */
  function abre(r: NotaRascunho, n: Review): void {
    r.kind.set(n.kind);
    r.id.set(n.id);
    r.editing.set(n);
    r.artId.set(n.id);
    r.game.set(n.game);
    r.noteCategory.set(n.category ?? null);
    r.noteTags.set([...(n.tags ?? [])]);
    r.visibility.set(n.private ? 'privada' : 'publica');
    r.setLook(n);
    r.setDateParts(n.completedAt);
    r.text.set(n.text);
  }

  const salva = (r: NotaRascunho, voltar = jasmine.createSpy('voltar')) =>
    r.saveNote({ audience: 'privada', studyOnly: false, linkTitle: null, voltar });

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    store = TestBed.inject(ReviewStore);
  });

  afterEach(() => localStorage.clear());

  it('monta a anotação com o que se escreveu e a grava nova, com o texto aparado e só os campos que valem', async () => {
    const r = novo();
    escrita(r);
    r.visibility.set('privada');
    const gravada = await salva(r);
    expect(gravada).toEqual({ id: r.id(), isNew: true, relinked: 0, viaNuvem: false });
    const n = store.get(r.id())!;
    expect(n.game.name).toBe('Lisboa');
    expect(n.text).toBe('Cinco dias.');
    expect(n.category).toBe('Viagens');
    expect(n.tags).toEqual(['viagem']);
    expect(n.completedAt).toBe('2026-12-09');
    expect(n.private).toBeTrue();
    // a ficha nova nasce lisa (DEFAULT_NEW_PAPER); o 'cartolina' legado é que fica implícito
    expect(n.paper).withContext('a ficha nova nasce no papel padrão liso').toBe(DEFAULT_NEW_PAPER);
    expect(Object.values(n).includes(undefined)).withContext('sem campos vazios').toBeFalse();
  });

  it('o "mudou?": o estado acompanha o que mora na anotação, e não os espaços em volta do texto', () => {
    const r = novo();
    escrita(r);
    const antes = JSON.stringify(r.state());
    r.text.set('Cinco dias.');
    expect(JSON.stringify(r.state())).withContext('só os espaços').toBe(antes);
    r.text.set('Seis dias.');
    expect(JSON.stringify(r.state())).not.toBe(antes);
    r.text.set('  Cinco dias.  ');
    r.paper.set('canson');
    expect(JSON.stringify(r.state())).withContext('a cartolina mora na anotação').not.toBe(antes);
  });

  it('grava com a base de quando se começou: a que outro aparelho mudou no meio fica guardada, e a de agora vale', async () => {
    const primeiro = novo();
    escrita(primeiro);
    await salva(primeiro);
    const base = store.get(primeiro.id())!;

    const r = novo();
    abre(r, base);
    // outro aparelho muda a mesma anotação enquanto se escreve aqui
    store.update({ ...base, text: 'Escrito no celular.', updatedAt: new Date(Date.parse(base.updatedAt) + 60_000).toISOString() });
    const update = spyOn(store, 'update').and.callThrough();
    r.text.set('Escrito aqui.');
    const gravada = await salva(r);

    expect(gravada?.isNew).toBeFalse();
    expect(update.calls.first().args[1]).withContext('a base é a de quando se começou').toBe(base);
    expect(store.get(base.id)!.text).toBe('Escrito aqui.');
    expect(store.keptNotice()?.motivo).withContext('a do outro aparelho fica guardada').toBe('editor');
  });

  it('sem grupo, pergunta antes; o Voltar leva ao Grupo e não grava nada', async () => {
    const r = novo();
    escrita(r);
    r.noteCategory.set(null);
    const ask = spyOn(TestBed.inject(Confirm), 'askChecked').and.resolveTo({ ok: false, checked: false });
    const voltar = jasmine.createSpy('voltar');
    expect(await salva(r, voltar)).toBeNull();
    expect(ask).toHaveBeenCalled();
    expect(voltar).toHaveBeenCalledOnceWith('grupo');
    expect(store.get(r.id())).toBeUndefined();
  });

  it('a carta que fica só nos Estudos não pergunta pelo grupo nem pela tag', async () => {
    const r = novo();
    escrita(r);
    r.noteCategory.set(null);
    r.noteTags.set([]);
    const ask = spyOn(TestBed.inject(Confirm), 'askChecked');
    const gravada = await r.saveNote({ audience: 'privada', studyOnly: true, linkTitle: null, voltar: () => undefined });
    expect(ask).not.toHaveBeenCalled();
    expect(gravada?.isNew).toBeTrue();
  });

  it('a nova criada por um link e com outro nome leva o link de onde veio para o nome novo', async () => {
    const origem = novo();
    escrita(origem, 'Roteiro', 'Ver [[Pastéis]] em Belém.');
    await salva(origem);
    const r = novo();
    escrita(r, 'Pastéis de Belém', 'Os de nata.');
    const gravada = await r.saveNote({ audience: 'privada', studyOnly: false, linkTitle: 'Pastéis', voltar: () => undefined });
    expect(gravada?.relinked).toBe(1);
    expect(store.get(origem.id())!.text).toBe('Ver [[Pastéis de Belém|Pastéis]] em Belém.');
  });
});
