import { SPEECH } from '../core/voz';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Cloud } from '../core/cloud-config';
import { CloudAccount } from '../core/cloud-account';
import { LocalData } from '../core/local-data';
import { Review, sanitizeReview } from '../core/review';
import { ReviewStore } from '../core/review-store';
import { SHARED_AUTO } from '../core/shared-store';
import { KanbanStore } from '../core/kanban-store';
import { Settings } from '../core/settings';
import { Confirm, ConfirmOptions } from './confirm';
import { BESIDE_MEDIA } from './beside';
import type { SavedEvent } from './saved-event';
import { ReviewReader } from './review-reader';
import { Toasts } from './toast';

/**
 * Editar ao lado (PLANO-LADO-A-LADO.md, D7 e D8; na tela única, PLANO-EDITAR-NA-LEITURA.md, D9): com duas abertas, o
 * Editar escreve no lugar daquela anotação, sem editor nenhum; dá para escrever nas duas; a mesma anotação não se
 * escreve nos dois lados; fechar a leitura com algo por salvar pergunta antes; a primeira que fecha sai da frente da
 * segunda que escreve.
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

function note(id: string, name: string, text: string): Review {
  return sanitizeReview({
    id,
    kind: 'anotacoes',
    game: { name, coverUrl: null, source: 'manual' },
    scores: { final: 0 },
    status: 'finalizado',
    difficulty: 'nenhuma',
    verdict: null,
    text,
    completedAt: '2026-01-01',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  })!;
}

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('Editar ao lado (ReviewReader, PLANO-LADO-A-LADO.md, D7 e D8)', () => {
  let fixture: ComponentFixture<ReviewReader>;
  let reader: ReviewReader;
  let el: HTMLElement;
  let store: ReviewStore;
  let asked: { options: ConfirmOptions; answer: (yes: boolean) => void }[];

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
    asked = [];
    spyOn(TestBed.inject(Confirm), 'ask').and.callFake((options: ConfirmOptions) => new Promise<boolean>((answer) => asked.push({ options, answer })));
    fixture = TestBed.createComponent(ReviewReader);
    reader = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    store = TestBed.inject(ReviewStore);
    store.add(note('nota-a', 'Receita de pão', 'Farinha e água.'));
    store.add(note('nota-b', 'Cronograma', 'Oito horas.'));
    store.add(note('nota-c', 'Com link', 'Veja [[Receita de pão]].'));
  });

  afterEach(() => {
    el.querySelectorAll('dialog').forEach((d) => d.open && d.close());
    localStorage.clear();
  });

  const outer = () => el.querySelector<HTMLDialogElement>('dialog.reader:not(.ao-lado)')!;
  const beside = () => el.querySelector<HTMLDialogElement>('dialog.reader.ao-lado');
  /** A ficha do próprio lado (a da segunda fica dentro do diálogo da primeira). */
  const par = (root: Element) => root.querySelector<HTMLElement>(':scope > .par')!;
  const nameOf = (root: Element | null) => root?.querySelector(':scope > .par > article h2')?.textContent?.trim();
  /** O lado está escrevendo no lugar (a tela única: nenhum editor). */
  const escrevendo = (root: Element | null) => !!root?.classList.contains('com-escrita');
  /** O nome que se escreve na fita do lado. */
  const fita = (root: Element) => par(root).querySelector<HTMLElement>('.capa-fita')!;
  const botaoDoPe = (root: Element, nome: string) => [...par(root).querySelectorAll<HTMLButtonElement>('.foot.escrevendo .actions button')].find((b) => b.textContent?.includes(nome))!;
  const semEditor = () => el.querySelector('app-review-editor dialog.editor');

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    // (a entrada da ficha gira e cresce o diálogo por um instante: o que se mede no meio dela não se compara com o de
    // depois, e os testes de "nada se mexe" mediam a leitura girando)
    await Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null)));
    await wait(30);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  async function both(a = 'nota-a', b = 'nota-b'): Promise<void> {
    reader.open(store.get(a)!);
    await settle();
    reader.openBeside(store.get(b)!);
    await settle();
  }

  async function edit(root: Element): Promise<void> {
    const btn = [...par(root).querySelectorAll<HTMLButtonElement>('.foot .btn-ink')].find((x) => x.textContent?.includes('Editar'));
    expect(btn).withContext('o Editar').toBeDefined();
    btn!.click();
    await settle();
    for (let i = 0; i < 40 && escrevendo(root) && !par(root).querySelector('.texto-no-lugar .ProseMirror'); i++) await wait(50);
    await settle();
  }

  /** Muda o nome da anotação na fita (algo por salvar). */
  function retitle(root: Element, title: string): void {
    const f = fita(root);
    f.textContent = title;
    f.dispatchEvent(new Event('input', { bubbles: true }));
  }

  async function salvar(root: Element): Promise<void> {
    botaoDoPe(root, 'Salvar').click();
    for (let i = 0; i < 6; i++) await settle();
  }

  it('o Editar da segunda escreve no lado dela, sem editor nem modal, e a primeira continua lendo', async () => {
    await both();
    await edit(beside()!);
    expect(escrevendo(beside())).withContext('a segunda escreve no lugar').toBeTrue();
    expect(semEditor()).withContext('nenhum editor').toBeNull();
    expect(par(beside()!).querySelector('.texto-no-lugar app-rich-editor')).not.toBeNull();
    expect(fita(beside()!).textContent).toBe('Cronograma');
    // a primeira, à vista e lendo
    expect(nameOf(outer())).toBe('Receita de pão');
    expect(escrevendo(outer())).toBeFalse();
    expect(getComputedStyle(par(outer())).display).not.toBe('none');
  });

  it('as duas escrevendo ao mesmo tempo, cada uma com os seus ids, e cada Salvar grava a sua', async () => {
    await both();
    await edit(beside()!);
    await edit(outer());
    expect(escrevendo(outer())).toBeTrue();
    expect(escrevendo(beside())).toBeTrue();
    const ids = [...document.querySelectorAll('[id]')].map((x) => x.id).filter(Boolean);
    const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
    expect(dup).withContext('ids repetidos').toEqual([]);
    retitle(outer(), 'Receita de pão integral');
    retitle(beside()!, 'Cronograma novo');
    await settle();
    await salvar(outer());
    await salvar(beside()!);
    expect(store.get('nota-a')!.game.name).toBe('Receita de pão integral');
    expect(store.get('nota-b')!.game.name).toBe('Cronograma novo');
    // de volta à leitura, as duas, com o que mudou
    expect(escrevendo(outer())).toBeFalse();
    expect(escrevendo(beside())).toBeFalse();
    expect(nameOf(outer())).toBe('Receita de pão integral');
    expect(nameOf(beside())).toBe('Cronograma novo');
  });

  it('salvar ao lado avisa quem usa (como o editor de sempre) e a outra, se lê a mesma, mostra a de agora', async () => {
    await both('nota-b', 'nota-c');
    beside()!.querySelector<HTMLElement>('.text .elo[role=link]')!.click();
    await settle();
    expect(nameOf(beside())).toBe('Receita de pão');
    const saved: string[] = [];
    reader.saved.subscribe((e) => saved.push(e.id));
    await edit(beside()!);
    retitle(beside()!, 'Receita salva');
    await settle();
    await salvar(beside()!);
    expect(saved).toEqual(['nota-a']);
    expect(nameOf(beside())).toBe('Receita salva');
  });

  it('a mesma anotação não se escreve nos dois lados: o foco vai para o lado que já escreve, com o aviso', async () => {
    await both('nota-a', 'nota-c');
    await edit(outer());
    expect(escrevendo(outer())).toBeTrue();
    beside()!.querySelector<HTMLElement>('.text .elo[role=link]')!.click();
    await settle();
    expect(nameOf(beside())).toBe('Receita de pão');
    const toasts = TestBed.inject(Toasts);
    const shown = spyOn(toasts, 'show').and.callThrough();
    await edit(beside()!);
    expect(escrevendo(beside())).toBeFalse();
    expect(shown).toHaveBeenCalledWith('Esta anotação já está aberta para editar no outro lado.');
    expect(par(outer()).contains(document.activeElement)).withContext('o foco no lado que escreve').toBeTrue();
  });

  it('a mesma anotação escrita do outro lado só se lê deste: as tarefas não marcam, e Finalizar avisa', async () => {
    store.add(note('nota-t', 'Tarefas', '- [ ] Pão' + String.fromCharCode(10) + 'Veja [[Receita de pão]].'));
    store.update({ ...store.get('nota-a')!, text: '- [ ] Farinha' });
    await both('nota-a', 'nota-t');
    await edit(outer());
    beside()!.querySelector<HTMLElement>('.text .elo[role=link]')!.click();
    await settle();
    expect(nameOf(beside())).toBe('Receita de pão');
    expect(beside()!.querySelector('.text input[type=checkbox]:not([disabled])')).withContext('a tarefa não se marca').toBeNull();
    const toasts = TestBed.inject(Toasts);
    const shown = spyOn(toasts, 'show').and.callThrough();
    beside()!.querySelector<HTMLElement>('.foot .finalizar')!.click();
    await settle();
    expect(store.get('nota-a')!.doneAt).toBeFalsy();
    expect(shown).toHaveBeenCalledWith('Esta anotação está aberta para editar no outro lado: salve ou feche o editor antes.');
  });

  it('o Esc com a segunda escrevendo é dela: pergunta pelo que mudou, e não fecha a leitura (o que se escrevia não se perde)', async () => {
    await both();
    await edit(beside()!);
    retitle(beside()!, 'Mudou');
    await settle();
    const cancel = new Event('cancel', { cancelable: true });
    outer().dispatchEvent(cancel);
    await settle();
    expect(cancel.defaultPrevented).withContext('o diálogo não fecha sozinho').toBeTrue();
    expect(asked.length).toBe(1);
    expect(asked[0].options.text).toContain('Cronograma');
    asked[0].answer(false);
    await settle();
    expect(outer().open).toBeTrue();
    expect(escrevendo(beside())).withContext('Continuar').toBeTrue();
    expect(fita(beside()!).textContent).toBe('Mudou');
    outer().dispatchEvent(new Event('cancel', { cancelable: true }));
    await settle();
    asked[1].answer(true);
    await settle();
    expect(outer().open).withContext('a leitura fica').toBeTrue();
    expect(escrevendo(beside())).withContext('Descartar volta a ler').toBeFalse();
    expect(store.get('nota-b')!.game.name).toBe('Cronograma');
  });

  it('o Esc sem nada mudado, com a segunda escrevendo, volta só ela a ler (a leitura fica)', async () => {
    await both();
    await edit(beside()!);
    const cancel = new Event('cancel', { cancelable: true });
    outer().dispatchEvent(cancel);
    await settle();
    expect(cancel.defaultPrevented).toBeTrue();
    expect(asked.length).toBe(0);
    expect(escrevendo(beside())).toBeFalse();
    expect(outer().open).toBeTrue();
    expect(nameOf(beside())).toBe('Cronograma');
  });

  it('as duas escrevendo, o Esc é do lado que tem o foco', async () => {
    await both();
    await edit(outer());
    await edit(beside()!);
    fita(outer()).focus();
    outer().dispatchEvent(new Event('cancel', { cancelable: true }));
    await settle();
    expect(escrevendo(outer())).withContext('a primeira, com o foco, volta a ler').toBeFalse();
    expect(escrevendo(beside())).withContext('a segunda segue escrevendo').toBeTrue();
  });

  it('fechar a leitura com algo por salvar ao lado pergunta antes; não: a leitura fica; sim: fecha', async () => {
    await both();
    await edit(beside()!);
    retitle(beside()!, 'Mudou');
    await settle();
    reader.close();
    await settle();
    expect(asked.length).toBe(1);
    expect(asked[0].options.text).toContain('Cronograma');
    asked[0].answer(false);
    await settle();
    expect(outer().open).toBeTrue();
    expect(escrevendo(beside())).toBeTrue();
    reader.close();
    await settle();
    asked[1].answer(true);
    await settle();
    await wait(30);
    expect(outer().open).toBeFalse();
    expect(store.get('nota-b')!.game.name).toBe('Cronograma');
  });

  it('o X da primeira com a segunda escrevendo: a segunda fica, escrevendo, com o que se escrevia; salvando, ela vira a leitura de sempre', async () => {
    await both();
    await edit(beside()!);
    retitle(beside()!, 'Escrevendo');
    await settle();
    outer().querySelector<HTMLElement>(':scope > .par .faixa-nome .fecha')!.click();
    await settle();
    expect(outer().open).toBeTrue();
    expect(outer().classList).toContain('so-o-lado');
    expect(outer().querySelector(':scope > .par')).toBeNull();
    expect(escrevendo(beside())).toBeTrue();
    expect(fita(beside()!).textContent).toBe('Escrevendo');
    await salvar(beside()!);
    expect(store.get('nota-b')!.game.name).toBe('Escrevendo');
    for (let i = 0; i < 6 && beside(); i++) await settle();
    expect(beside()).toBeNull();
    expect(outer().classList).not.toContain('so-o-lado');
    expect(nameOf(outer())).toBe('Escrevendo');
  });

  it('a primeira escrevendo e a segunda fechando: a escrita fica, sozinha', async () => {
    await both();
    await edit(outer());
    retitle(outer(), 'Mudou');
    beside()!.querySelector<HTMLElement>('.faixa-nome .fecha')!.click();
    await settle();
    expect(beside()).toBeNull();
    expect(escrevendo(outer())).toBeTrue();
    expect(fita(outer()).textContent).toBe('Mudou');
  });

  it('com duas abertas, a pergunta de descartar de um lado diz de qual anotação é', async () => {
    await both();
    await edit(beside()!);
    retitle(beside()!, 'Mudou');
    await settle();
    botaoDoPe(beside()!, 'Cancelar').click();
    await settle();
    expect(asked.length).toBe(1);
    expect(asked[0].options.text).toContain('“Cronograma”');
  });

  // ===== Um lado não derruba o outro (PLANO-LADO-A-LADO-REVISAO.md, R1 e R4) =====

  /** Como o app faz depois da pergunta de apagar: a ficha sai do mural, e a leitura esquece dela. */
  async function removeNote(id: string): Promise<void> {
    store.remove(id);
    reader.forget(id);
    await settle();
    await wait(30);
    await settle();
  }

  it('o Remover da primeira, com a segunda escrevendo, não pergunta pela de lá; apagada, sai só ela, e a segunda segue escrevendo', async () => {
    await both();
    await edit(beside()!);
    retitle(beside()!, 'Mudou');
    await settle();
    const removed: string[] = [];
    reader.remove.subscribe((id) => removed.push(id));
    (reader as unknown as { onMore(id: string): void }).onMore('remover');
    await settle();
    expect(removed).toEqual(['nota-a']);
    await removeNote('nota-a');
    expect(asked.length).withContext('nenhuma pergunta pela de lá').toBe(0);
    expect(outer().open).toBeTrue();
    expect(outer().classList).toContain('so-o-lado');
    expect(escrevendo(beside())).toBeTrue();
    expect(fita(beside()!).textContent).toBe('Mudou');
  });

  it('o Apagar da primeira, com as duas escrevendo: sai só a primeira, sem pergunta por nenhuma', async () => {
    await both();
    await edit(beside()!);
    retitle(beside()!, 'Mudou');
    await edit(outer());
    retitle(outer(), 'Também mudou');
    await settle();
    await removeNote('nota-a');
    expect(asked.length).toBe(0);
    expect(outer().classList).toContain('so-o-lado');
    expect(fita(beside()!).textContent).toBe('Mudou');
  });

  it('apagar outra anotação (que não está aberta) não fecha a leitura', async () => {
    reader.open(store.get('nota-a')!);
    await settle();
    await removeNote('nota-c');
    expect(outer().open).toBeTrue();
    await both();
    await removeNote('nota-t-inexistente');
    expect(outer().open).toBeTrue();
    expect(beside()?.open).toBeTrue();
  });

  it('apagar a segunda (pelo Mais dela), com a primeira escrevendo: sai só a segunda', async () => {
    await both();
    await edit(outer());
    retitle(outer(), 'Mudou');
    await edit(beside()!);
    await settle();
    const removed: string[] = [];
    reader.remove.subscribe((id) => removed.push(id));
    (reader as unknown as { sideRemove(id: string): void }).sideRemove('nota-b');
    expect(removed).toEqual(['nota-b']);
    await removeNote('nota-b');
    expect(asked.length).toBe(0);
    expect(beside()).toBeNull();
    expect(escrevendo(outer())).toBeTrue();
    expect(fita(outer()).textContent).toBe('Mudou');
  });

  it('apagada a segunda que escrevia sozinha (a primeira já saiu da frente dela), a leitura fecha sem perguntar', async () => {
    await both();
    await edit(beside()!);
    retitle(beside()!, 'Mudou');
    await settle();
    outer().querySelector<HTMLElement>(':scope > .par .faixa-nome .fecha')!.click();
    await settle();
    expect(outer().classList).toContain('so-o-lado');
    await removeNote('nota-b');
    expect(asked.length).toBe(0);
    expect(outer().open).toBeFalse();
  });

  it('apagada a que está nos dois lados (uma lê, a outra escreve), a leitura fecha sem perguntar', async () => {
    await both('nota-a', 'nota-c');
    await edit(outer());
    retitle(outer(), 'Mudou');
    beside()!.querySelector<HTMLElement>('.text .elo[role=link]')!.click();
    await settle();
    expect(nameOf(beside())).toBe('Receita de pão');
    await removeNote('nota-a');
    expect(asked.length).toBe(0);
    expect(outer().open).toBeFalse();
  });

  it('Finalizar a primeira, com a segunda escrevendo (as finalizadas escondidas): sai só a primeira, sem perguntar pela de lá', async () => {
    await both();
    await edit(beside()!);
    retitle(beside()!, 'Mudou');
    await settle();
    outer().querySelector<HTMLElement>(':scope > .par .foot .finalizar')!.click();
    await settle();
    await wait(30);
    await settle();
    expect(store.get('nota-a')!.doneAt).toBeTruthy();
    expect(asked.length).toBe(0);
    expect(outer().open).toBeTrue();
    expect(outer().classList).toContain('so-o-lado');
    expect(fita(beside()!).textContent).toBe('Mudou');
  });

  it('Finalizar a primeira, com a segunda lendo: a segunda fica sozinha, no lugar dela', async () => {
    await both();
    outer().querySelector<HTMLElement>(':scope > .par .foot .finalizar')!.click();
    await settle();
    await wait(30);
    await settle();
    expect(outer().open).toBeTrue();
    expect(beside()).toBeNull();
    expect(nameOf(outer())).toBe('Cronograma');
  });

  // ===== O Ao lado na escrita que ficou sozinha (PLANO-LADO-A-LADO-REVISAO.md, R2) =====

  /** O Ao lado do trilho da escrita de um lado (no DOM: à vista só onde cabem duas, e a janela dos testes é estreita). */
  const besideOf = (root: Element | null) =>
    root ? par(root).querySelector<HTMLButtonElement>('.trilho-escrita [data-trilho="ao-lado"]') : null;

  /** A janela dos testes é estreita: aqui, cabem duas (o seletor abre ao lado, e não no lugar). */
  function wide(): void {
    const real = window.matchMedia.bind(window);
    spyOn(window, 'matchMedia').and.callFake((q: string) =>
      q === BESIDE_MEDIA ? ({ matches: true, media: q, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as MediaQueryList) : real(q),
    );
  }

  /** Escolhe `name` (ou o dicionário) no "Abrir ao lado" aberto. */
  async function pick(name: string | 'dicionario'): Promise<void> {
    for (let i = 0; i < 40 && !document.querySelector('app-card-picker dialog[open]'); i++) await settle();
    const rows = [...document.querySelectorAll<HTMLButtonElement>('app-card-picker .escolha')];
    const row = name === 'dicionario' ? rows.find((r) => r.classList.contains('extra')) : rows.find((r) => r.textContent?.includes(name));
    expect(row).withContext('a linha de ' + name).toBeDefined();
    row!.click();
    await settle();
    await wait(30);
    await settle();
  }

  it('com duas abertas, nenhuma escrita tem o Ao lado (já há duas)', async () => {
    await both();
    await edit(beside()!);
    await edit(outer());
    expect(besideOf(outer())).toBeNull();
    expect(besideOf(beside())).toBeNull();
  });

  it('a primeira escrevendo e a segunda fechando: a escrita que ficou ganha o Ao lado, e a escolhida abre à direita dele', async () => {
    wide();
    await both();
    await edit(outer());
    retitle(outer(), 'Escrevendo');
    await settle();
    beside()!.querySelector<HTMLElement>('.faixa-nome .fecha')!.click();
    await settle();
    const btn = besideOf(outer());
    expect(btn).withContext('o Ao lado do editor sozinho').not.toBeNull();
    expect(btn!.getAttribute('aria-haspopup')).toBe('dialog');
    btn!.click();
    await settle();
    // a que se edita fica de fora do seletor, e o dicionário está nele
    for (let i = 0; i < 40 && !document.querySelector('app-card-picker dialog[open]'); i++) await settle();
    const rows = [...document.querySelectorAll<HTMLButtonElement>('app-card-picker .escolha')];
    expect(rows.some((r) => r.textContent?.includes('Receita de pão'))).toBeFalse();
    expect(rows.some((r) => r.classList.contains('extra'))).toBeTrue();
    await pick('Cronograma');
    expect(nameOf(beside())).toBe('Cronograma');
    expect(outer().classList).toContain('dupla');
    expect(outer().classList).not.toContain('lado-primeiro');
    // o que se escrevia, intacto; e com duas, o Ao lado sai
    expect(fita(outer()).textContent).toBe('Escrevendo');
    expect(besideOf(outer())).toBeNull();
  });

  it('a primeira escrevendo sozinha abre o dicionário ao lado', async () => {
    wide();
    await both();
    await edit(outer());
    beside()!.querySelector<HTMLElement>('.faixa-nome .fecha')!.click();
    await settle();
    besideOf(outer())!.click();
    await settle();
    await pick('dicionario');
    expect(beside()?.classList).toContain('e-dicionario');
    expect(escrevendo(outer())).toBeTrue();
  });

  it('a segunda escrevendo e a primeira saindo da frente: a escrita dela ganha o Ao lado, e a escolhida entra à direita dele', async () => {
    wide();
    await both();
    await edit(beside()!);
    retitle(beside()!, 'Escrevendo');
    await settle();
    outer().querySelector<HTMLElement>(':scope > .par .faixa-nome .fecha')!.click();
    await settle();
    expect(outer().classList).toContain('so-o-lado');
    besideOf(beside())!.click();
    await settle();
    for (let i = 0; i < 40 && !document.querySelector('app-card-picker dialog[open]'); i++) await settle();
    const rows = [...document.querySelectorAll<HTMLButtonElement>('app-card-picker .escolha')];
    // a que se edita fica de fora; o dicionário, aqui, não (a primeira não o mostra)
    expect(rows.some((r) => r.textContent?.includes('Cronograma'))).toBeFalse();
    expect(rows.some((r) => r.classList.contains('extra'))).toBeFalse();
    await pick('Com link');
    expect(outer().classList).toContain('dupla');
    expect(outer().classList).toContain('lado-primeiro');
    expect(nameOf(outer())).toBe('Com link');
    expect(fita(beside()!).textContent).toBe('Escrevendo');
    expect(besideOf(beside())).toBeNull();
    // salvando, as duas leem, a que se editava ainda à esquerda
    await salvar(beside()!);
    expect(nameOf(beside())).toBe('Escrevendo');
    expect(nameOf(outer())).toBe('Com link');
    expect(outer().classList).toContain('lado-primeiro');
  });

  it('escrevendo ao lado, a sala das peças ampliadas é a ficha do lado (onde se escreve)', async () => {
    await both();
    await edit(beside()!);
    const inner = (reader as unknown as { ladoB(): { room(): HTMLElement | null } }).ladoB();
    const room = inner.room();
    expect(room).toBe(par(beside()!));
    expect(room!.getBoundingClientRect().width).toBeGreaterThan(0);
  });

  it('o Editar guarda onde se lia: a mesma linha no mesmo lugar da tela, e o cursor numa linha à vista (pedido do dono em 09/dez)', async () => {
    const longo = Array.from({ length: 80 }, (_, i) => `Linha ${i + 1} do texto comprido.`).join('\n');
    store.add(note('nota-longa', 'Comprida', longo));
    reader.open(store.get('nota-longa')!);
    await settle();
    const corpo = outer().querySelector<HTMLElement>('.body')!;
    corpo.scrollTop = 600;
    await wait(50);
    const alto = corpo.getBoundingClientRect().top;
    const lida = [...outer().querySelectorAll<HTMLElement>('.text app-rich-text .linha')].find((l) => l.getBoundingClientRect().top > alto + 40)!;
    const qual = lida.textContent!.trim();
    const onde = lida.getBoundingClientRect().top;
    await edit(outer());
    for (let i = 0; i < 40 && !outer().querySelector('.texto-no-lugar .ProseMirror'); i++) await wait(50);
    await wait(300);
    await settle();
    expect(corpo.scrollTop).withContext('não volta ao alto').toBeGreaterThan(300);
    const escrita = [...outer().querySelectorAll<HTMLElement>('.texto-no-lugar .ProseMirror > .linha')].find((l) => l.textContent?.trim() === qual)!;
    expect(Math.abs(escrita.getBoundingClientRect().top - onde)).withContext(qual).toBeLessThan(2);
    // o cursor numa linha à vista (a primeira letra não leva a página de volta ao alto)
    const sel = window.getSelection()!;
    const linhaDoCursor = (sel.anchorNode instanceof Element ? sel.anchorNode : sel.anchorNode?.parentElement)?.closest('.linha');
    expect(linhaDoCursor).not.toBeNull();
    expect(linhaDoCursor!.getBoundingClientRect().bottom).toBeGreaterThan(alto);
  });

  it('as lupas do tamanho do texto, no Editar no lugar, mudam só o texto: a régua do pé e os botões ficam do mesmo tamanho (pedido do dono em 09/dez)', async () => {
    const settings = TestBed.inject(Settings);
    settings.zoomReader(1);
    settings.zoomReader(1);
    reader.open(store.get('nota-a')!);
    await settle();
    await edit(outer());
    for (let i = 0; i < 40 && !outer().querySelector('.texto-no-lugar .ProseMirror'); i++) await wait(50);
    await settle();
    const regua = () => outer().querySelector<HTMLElement>('.foot.escrevendo .regua')!.getBoundingClientRect().height;
    const salvar = () => outer().querySelector<HTMLElement>('.foot.escrevendo .pe-salvar')!.getBoundingClientRect().height;
    const letra = () => outer().querySelector<HTMLElement>('.texto-no-lugar .ProseMirror > .linha')!.getBoundingClientRect().height;
    expect(getComputedStyle(outer().querySelector('.texto-no-lugar .visual')!).zoom).toBe('1.2');
    const [r, s, l] = [regua(), salvar(), letra()];
    settings.zoomReader(0);
    await settle();
    expect(letra()).toBeLessThan(l - 2);
    // (antes, com o zoom no lugar inteiro, a régua e os botões cresciam 20% junto com o texto)
    expect(Math.abs(regua() - r)).withContext('a régua').toBeLessThan(1);
    expect(Math.abs(salvar() - s)).withContext('o Salvar').toBeLessThan(1);
  });

  it('o pé do Editar é o da leitura: fora do que rola, no mesmo lugar e nas mesmas margens, também na anotação curta (pedido do dono em 09/dez)', async () => {
    reader.open(store.get('nota-a')!);
    await settle();
    // (a janela do karma é baixa, 429px, e o Visual já a enche: num diálogo alto, a anotação curta deixa sobra)
    for (const e of [outer().querySelector<HTMLElement>('.par')!, outer().querySelector<HTMLElement>('.par > .ficha')!]) {
      e.style.setProperty('max-height', '800px', 'important');
      e.style.setProperty('height', '800px', 'important');
    }
    await settle();
    const caixa = (e: Element) => e.getBoundingClientRect();
    const corpo = () => outer().querySelector<HTMLElement>('.ficha > .body')!;
    const pe = () => outer().querySelector<HTMLElement>('.ficha > .foot')!;
    const botao = (nome: string) => [...pe().querySelectorAll<HTMLButtonElement>('.actions button')].find((b) => b.textContent?.includes(nome))!;
    const linha = () => outer().querySelector<HTMLElement>('.texto-no-lugar .ProseMirror .linha, .text app-rich-text .linha')!.getBoundingClientRect().top;
    const [peLendo, corpoLendo, editar, finalizar, antes] = [caixa(pe()), caixa(corpo()), caixa(botao('Editar')), caixa(botao('Finalizar')), linha()];
    await edit(outer());
    for (let i = 0; i < 40 && !outer().querySelector('.texto-no-lugar .ProseMirror'); i++) await wait(50);
    await settle();
    expect(pe().classList).withContext('o pé da escrita').toContain('escrevendo');
    const regua = pe().querySelector<HTMLElement>('.regua')!;
    expect(regua).withContext('a régua mora no pé').not.toBeNull();
    expect(corpo().querySelector('.regua')).withContext('e não no que rola').toBeNull();
    // o mesmo pé, no mesmo lugar: o que rola acaba em cima dele (a barra de rolagem não passa por trás)
    for (const k of ['top', 'bottom', 'left', 'right'] as const) {
      expect(Math.abs(caixa(pe())[k] - peLendo[k])).withContext('o pé, ' + k).toBeLessThan(1);
      expect(Math.abs(caixa(corpo())[k] - corpoLendo[k])).withContext('o que rola, ' + k).toBeLessThan(1);
    }
    expect(Math.abs(caixa(pe()).bottom - caixa(outer().querySelector('.par > .ficha')!).bottom)).withContext('no pé da ficha').toBeLessThan(2);
    // nas margens do pé: o Salvar onde fica o Editar, o Cancelar onde fica o Finalizar, a régua onde começa o pé
    expect(Math.abs(caixa(botao('Salvar')).right - editar.right)).withContext('o Salvar').toBeLessThan(1);
    expect(Math.abs(caixa(botao('Salvar')).top - editar.top)).toBeLessThan(1);
    expect(Math.abs(caixa(botao('Cancelar')).right - finalizar.right)).withContext('o Cancelar').toBeLessThan(10);
    expect(caixa(regua).left - caixa(pe()).left).withContext('a régua, na margem do pé').toBeCloseTo(parseFloat(getComputedStyle(pe()).paddingLeft), 0);
    expect(Math.abs(linha() - antes)).withContext('o texto não se mexe').toBeLessThan(1);
    // rolando, o pé fica onde está
    const naRegua = caixa(regua).top;
    corpo().scrollTop = corpo().scrollHeight;
    await settle();
    expect(caixa(regua).top).toBe(naRegua);
  });

  it('o Esc com a grade do tamanho da tabela aberta (pelo pé) fecha só a grade: continua escrevendo', async () => {
    reader.open(store.get('nota-a')!);
    await settle();
    await edit(outer());
    for (let i = 0; i < 40 && !outer().querySelector('.texto-no-lugar .ProseMirror'); i++) await wait(50);
    await settle();
    outer().querySelector<HTMLButtonElement>('.foot.escrevendo .menu-botao[data-menu="inserir"]')!.click();
    await settle();
    [...outer().querySelectorAll<HTMLButtonElement>('.foot.escrevendo .menu button')].find((b) => b.textContent?.trim().startsWith('Tabela'))!.click();
    await settle();
    const grade = outer().querySelector<HTMLElement>('.foot.escrevendo .menu.tamanho')!;
    expect(grade).withContext('a grade abriu').not.toBeNull();
    // o Esc: a tecla na grade e, logo depois, o cancel do diálogo (o que o navegador faz)
    grade.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    const cancel = new Event('cancel', { cancelable: true });
    outer().dispatchEvent(cancel);
    await settle();
    expect(cancel.defaultPrevented).toBeTrue();
    expect(outer().querySelector('.foot.escrevendo')).withContext('continua escrevendo').not.toBeNull();
    expect(outer().querySelector('.menu.tamanho')).withContext('a grade fechou').toBeNull();
  });

  // o laboratório (PLANO-TEXTO-UNICO.md, rodada 5): sozinha, o Editar escreve ali mesmo, no lugar do texto
  it('sozinha, o Editar troca o texto pelo Visual no mesmo lugar, sem pedir o editor; Salvar grava e Cancelar pergunta antes de descartar', async () => {
    reader.open(store.get('nota-a')!);
    await settle();
    const asks: string[] = [];
    reader.edit.subscribe((id) => asks.push(id));
    const linha = () => outer().querySelector<HTMLElement>('.texto-no-lugar .ProseMirror .linha, .text app-rich-text .linha');
    const antes = linha()!.getBoundingClientRect();
    await edit(outer());
    await wait(200);
    await settle();
    expect(asks).withContext('nada de editor').toEqual([]);
    expect(semEditor()).toBeNull();
    expect(outer().querySelector('.texto-no-lugar app-rich-editor')).withContext('o Visual no lugar').not.toBeNull();
    expect(outer().querySelector('.text')).toBeNull();
    expect(outer().querySelector('.foot.escrevendo')).withContext('o pé vira o da escrita').not.toBeNull();
    expect(outer().querySelector('.foot .finalizar')).toBeNull();
    const depois = linha()!.getBoundingClientRect();
    expect(Math.abs(depois.top - antes.top)).withContext('a primeira linha não se mexe').toBeLessThan(1);
    expect(Math.abs(depois.left - antes.left)).toBeLessThan(1);

    // Cancelar sem mudar nada: volta sem perguntar
    const botao = (nome: string) => [...outer().querySelectorAll<HTMLButtonElement>('.foot.escrevendo .actions button')].find((b) => b.textContent?.includes(nome))!;
    botao('Cancelar').click();
    await settle();
    expect(asked.length).toBe(0);
    expect(outer().querySelector('.texto-no-lugar')).toBeNull();

    // com algo mudado, Cancelar pergunta; Continuar fica escrevendo, Descartar volta ao texto de antes
    await edit(outer());
    (reader as unknown as { rascunho: { set(v: string): void } }).rascunho.set('Farinha, água e sal.');
    botao('Cancelar').click();
    await settle();
    expect(asked.map((a) => a.options.confirm)).toEqual(['Descartar']);
    asked[0].answer(false);
    await settle();
    expect(outer().querySelector('.texto-no-lugar')).withContext('Continuar').not.toBeNull();
    botao('Cancelar').click();
    await settle();
    asked[1].answer(true);
    await settle();
    expect(outer().querySelector('.texto-no-lugar')).toBeNull();
    expect(store.get('nota-a')!.text).toBe('Farinha e água.');

    // Salvar grava, e a leitura mostra o novo
    await edit(outer());
    (reader as unknown as { rascunho: { set(v: string): void } }).rascunho.set('Farinha, água e sal.');
    botao('Salvar').click();
    await settle();
    expect(store.get('nota-a')!.text).toBe('Farinha, água e sal.');
    expect(outer().querySelector('.text')?.textContent).toContain('Farinha, água e sal.');

    // Ctrl+S salva
    await edit(outer());
    (reader as unknown as { rascunho: { set(v: string): void } }).rascunho.set('Só farinha.');
    outer().querySelector('.texto-no-lugar')!.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true, cancelable: true }));
    await settle();
    expect(store.get('nota-a')!.text).toBe('Só farinha.');
    expect(outer().querySelector('.texto-no-lugar')).toBeNull();

    // fechar a leitura com o texto por salvar pergunta antes; Continuar fica escrevendo, Descartar fecha
    await edit(outer());
    (reader as unknown as { rascunho: { set(v: string): void } }).rascunho.set('Por salvar.');
    reader.close();
    await settle();
    expect(asked.length).toBe(3);
    asked[2].answer(false);
    await settle();
    expect(outer().open).withContext('Continuar').toBeTrue();
    expect(outer().querySelector('.texto-no-lugar')).not.toBeNull();
    reader.close();
    await settle();
    asked[3].answer(true);
    await settle();
    await wait(30);
    expect(outer().open).withContext('Descartar').toBeFalse();
    expect(store.get('nota-a')!.text).toBe('Só farinha.');
    // aberta de novo, ela abre lendo
    reader.open(store.get('nota-a')!);
    await settle();
    expect(outer().querySelector('.texto-no-lugar')).toBeNull();
    expect(outer().querySelector('.text')).not.toBeNull();

    // o que chegou de outro aparelho enquanto se escrevia fica guardado como uma versão, como no editor de sempre
    await edit(outer());
    const guardadas: Review[][] = [];
    spyOn(store as unknown as { keep(rs: Review[], why: string): void }, 'keep').and.callFake((rs: Review[]) => guardadas.push(rs));
    store.update({ ...store.get('nota-a')!, text: 'Veio da nuvem.', updatedAt: new Date(Date.now() + 1000).toISOString() });
    (reader as unknown as { rascunho: { set(v: string): void } }).rascunho.set('Escrito aqui.');
    botao('Salvar').click();
    await settle();
    expect(store.get('nota-a')!.text).toBe('Escrito aqui.');
    expect(guardadas.map((rs) => rs[0].text)).toEqual(['Veio da nuvem.']);

    // o nome, o grupo e as tags se escrevem na linha da cabeça (R3): o Mais não tem mais os Detalhes do editor de sempre
    const mais = (reader as unknown as { moreItems(): { id: string; label: string }[] }).moreItems();
    expect(mais.find((m) => m.id === 'detalhes-editor')).toBeUndefined();
  });

  it('com duas abertas, o aviso do quadro (com o Desfazer) não é coberto: o Salvar diz que já avisou, e que só o lugar mudou', async () => {
    const kanban = TestBed.inject(KanbanStore);
    store.update({ ...store.get('nota-a')!, category: 'Receitas' });
    const fim = kanban.boardFor('Receitas').columns.find((c) => c.finishes)!;
    const salvas: SavedEvent[] = [];
    reader.saved.subscribe((e) => salvas.push(e));
    await both();
    await edit(outer());
    (reader as unknown as { nota: { kanban: { column: { set(v: string): void } } } }).nota.kanban.column.set(fim.id);
    await salvar(outer());
    expect(TestBed.inject(Toasts).current()?.action?.label).toBe('Desfazer');
    expect(salvas).toEqual([{ id: 'nota-a', isNew: false, acted: true, onlyPlace: true }]);
  });

  // ===== PLANO-TELA-UNICA-EM-TUDO.md, R10 (D11): o lado a lado sem o editor embutido, para todo tipo =====
  function jogo(id: string, name: string): Review {
    return sanitizeReview({
      id,
      kind: 'jogos',
      game: { name, coverUrl: null, source: 'manual' },
      scores: { final: 8, historia: 8, diversao: 8, jogabilidade: 8, visual: 8 },
      status: 'finalizado',
      difficulty: 'nenhuma',
      verdict: null,
      text: 'Bom.',
      completedAt: '2026-05-01',
      createdAt: '2026-05-01T00:00:00.000Z',
      updatedAt: '2026-05-01T00:00:00.000Z',
    })!;
  }
  type Lados = {
    sideCreate(e: { title: string; from: string }): void;
    sideRevisit(id: string): void;
    ladoB(): { analise: { setScore(k: string, v: number): void } } | undefined;
  };
  const lados = () => reader as unknown as Lados;

  it('duas análises escrevendo, uma em cada lado, sem editor nenhum; cada Salvar grava a sua', async () => {
    store.add(jogo('jogo-um1', 'Celeste'));
    store.add(jogo('jogo-dois', 'Hades'));
    await both('jogo-um1', 'jogo-dois');
    await edit(outer());
    await edit(beside()!);
    expect(escrevendo(outer())).toBeTrue();
    expect(escrevendo(beside())).toBeTrue();
    expect(semEditor()).toBeNull();
    expect(par(beside()!).querySelector('app-analise-no-lugar')).withContext('a ficha de escrever, do lado').not.toBeNull();
    lados().ladoB()!.analise.setScore('visual', 3);
    await settle();
    await salvar(beside()!);
    expect(store.get('jogo-dois')!.scores['visual']).toBe(3);
    expect(escrevendo(outer())).withContext('a primeira segue escrevendo').toBeTrue();
    await salvar(outer());
    expect(escrevendo(outer())).toBeFalse();
    expect(store.get('jogo-um1')!.scores['visual']).toBe(8);
  }, 30000);

  it('a nota nova de um link do lado de dentro nasce nele, escrevendo; pregada, fica lida nele, e a primeira continua', async () => {
    store.update({ ...store.get('nota-c')!, category: 'Casa' });
    // (sem tag, a pergunta de sempre: aqui ela não vem)
    TestBed.inject(Settings).askNoTag.set(false);
    await both('nota-a', 'nota-c');
    lados().sideCreate({ title: 'Nova do link', from: 'nota-c' });
    await settle();
    for (let i = 0; i < 40 && !par(beside()!).querySelector('.texto-no-lugar .ProseMirror'); i++) await wait(50);
    await settle();
    expect(escrevendo(beside())).toBeTrue();
    expect(fita(beside()!).textContent!.trim()).toBe('Nova do link');
    expect(nameOf(outer())).toBe('Receita de pão');
    botaoDoPe(beside()!, 'Pregar').click();
    for (let i = 0; i < 40 && !store.reviews().some((r) => r.game.name === 'Nova do link'); i++) await settle();
    await settle();
    const nova = store.reviews().find((r) => r.game.name === 'Nova do link');
    expect(nova).toBeDefined();
    expect(nova!.category).withContext('no grupo da anotação do link').toBe('Casa');
    expect(beside()).withContext('o lado fica').not.toBeNull();
    expect(nameOf(beside())).toBe('Nova do link');
    expect(nameOf(outer())).toBe('Receita de pão');
  }, 30000);

  it('a rejogada pedida do lado de dentro nasce nele; Cancelar volta esse lado à original, e a primeira continua', async () => {
    store.add(jogo('jogo-um1', 'Celeste'));
    await both('nota-a', 'jogo-um1');
    lados().sideRevisit('jogo-um1');
    await settle();
    for (let i = 0; i < 40 && !par(beside()!).querySelector('.texto-no-lugar .ProseMirror'); i++) await wait(50);
    await settle();
    expect(escrevendo(beside())).toBeTrue();
    expect(par(beside()!).querySelector('.capa .fita-obra')!.getAttribute('aria-disabled')).toBe('true');
    botaoDoPe(beside()!, 'Cancelar').click();
    for (let i = 0; i < 3; i++) await settle();
    expect(escrevendo(beside())).toBeFalse();
    expect(par(beside()!).querySelector('.capa')!.textContent).toContain('Celeste');
    expect(nameOf(outer())).toBe('Receita de pão');
    expect(store.reviews().filter((r) => r.revisitOf === 'jogo-um1').length).toBe(0);
  }, 30000);

  it('uma nova pedida com duas abertas nasce na primeira, e a segunda fica', async () => {
    await both('nota-a', 'nota-b');
    reader.criar({ title: 'Ideia' });
    await settle();
    for (let i = 0; i < 40 && !par(outer()).querySelector('.texto-no-lugar .ProseMirror'); i++) await wait(50);
    await settle();
    expect(escrevendo(outer())).toBeTrue();
    expect(fita(outer()).textContent!.trim()).toBe('Ideia');
    expect(beside()).not.toBeNull();
    expect(nameOf(beside())).toBe('Cronograma');
    botaoDoPe(outer(), 'Cancelar').click();
    for (let i = 0; i < 3; i++) await settle();
    expect(nameOf(outer())).withContext('Cancelar volta ao que a primeira mostrava').toBe('Receita de pão');
    expect(nameOf(beside())).toBe('Cronograma');
  }, 30000);

  it('a rejogada pedida de um lado não pergunta pelo que se escreve no outro, nem o larga', async () => {
    store.add(jogo('jogo-um1', 'Celeste'));
    await both('nota-a', 'jogo-um1');
    await edit(outer());
    retitle(outer(), 'Receita mudada');
    await settle();
    lados().sideRevisit('jogo-um1');
    await settle();
    for (let i = 0; i < 40 && !par(beside()!).querySelector('.texto-no-lugar .ProseMirror'); i++) await wait(50);
    await settle();
    expect(asked.length).withContext('nenhuma pergunta').toBe(0);
    expect(escrevendo(beside())).toBeTrue();
    expect(escrevendo(outer())).withContext('a primeira segue escrevendo').toBeTrue();
    expect(fita(outer()).textContent!.trim()).toBe('Receita mudada');
  }, 30000);

  it('as duas análises escrevendo não dividem ids: cada lado tem a sua nota na mão', async () => {
    store.add(jogo('jogo-um1', 'Celeste'));
    store.add(jogo('jogo-dois', 'Hades'));
    await both('jogo-um1', 'jogo-dois');
    await edit(outer());
    await edit(beside()!);
    for (const lado of [outer(), beside()!]) {
      par(lado).querySelector<HTMLButtonElement>('app-analise-no-lugar .nota-final .acao')!.click();
      await settle();
    }
    const ids = [...el.querySelectorAll<HTMLInputElement>('app-analise-no-lugar input[id]')].map((i) => i.id);
    expect(ids.length).withContext('a nota na mão aberta nos dois').toBeGreaterThanOrEqual(2);
    expect(new Set(ids).size).withContext(ids.join(', ')).toBe(ids.length);
  }, 30000);
});
