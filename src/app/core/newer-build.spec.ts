import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { OutdatedSheet } from '../ui/outdated-sheet';
import { BUILD } from './build';
import { forgetNewerBuild, isOldTab } from './keep-unknown';
import { BUILD_SEEN_KEY, FORMAT_SEEN_KEY, NewerBuild, TRIED_KEY, markBuild, markFormat, newerFormatSeen, seenBuild, seenFormat } from './newer-build';
import { keepsUnknown, readJson, storageFrozen, thawStorage, writeJson, writeText } from './storage';
import { SYNC_SCHEMA } from './sync-schema';

describe('a aba desatualizada (PLANO-ABA-VELHA.md)', () => {
  const clear = () => {
    localStorage.removeItem(BUILD_SEEN_KEY);
    localStorage.removeItem(FORMAT_SEEN_KEY);
    localStorage.removeItem('meu-mural:teste-trava');
    sessionStorage.removeItem(TRIED_KEY);
  };
  beforeEach(() => {
    clear();
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
  });

  afterEach(() => {
    thawStorage();
    forgetNewerBuild();
    clear();
    TestBed.resetTestingModule();
  });

  /** O app com a trava, sem recarregar de verdade; `hidden` diz se a aba está escondida. */
  function setup(hidden = false) {
    const newer = TestBed.inject(NewerBuild);
    const reload = jasmine.createSpy('reload');
    newer.reload = reload;
    newer.hidden = () => hidden;
    return { newer, reload };
  }

  it('cada site marca a build e o formato dele na subida, e nunca abaixa a marca de um mais novo', () => {
    expect(markBuild(500)).toBe(0);
    expect(markBuild(501)).toBe(500);
    // o velho que sobe depois vê a marca do novo e não a troca, e sabe que é o velho
    expect(markBuild(500)).toBe(501);
    expect(seenBuild()).toBe(501);
    expect(isOldTab()).toBeTrue();
    expect(markFormat(70)).toBe(0);
    expect(markFormat(69)).toBe(70);
    expect(seenFormat()).toBe(70);
  });

  it('as marcas começam com meu-mural: (a limpeza do Sair as encontra)', () => {
    for (const key of [BUILD_SEEN_KEY, FORMAT_SEEN_KEY, TRIED_KEY]) expect(key.startsWith('meu-mural:')).toBeTrue();
  });

  it('uma build mais nova, de outra aba ou da nuvem, não trava nem avisa: esta segue gravando como a velha', () => {
    const { newer, reload } = setup();
    window.dispatchEvent(new StorageEvent('storage', { key: BUILD_SEEN_KEY, newValue: String(BUILD + 1) }));
    expect(newer.seen(BUILD + 5)).toBeTrue();
    expect(reload).not.toHaveBeenCalled();
    expect(storageFrozen()).toBeFalse();
    expect(newer.blocked()).toBeNull();
    expect(isOldTab()).toBeTrue();
    writeText('meu-mural:teste-trava', 'x');
    expect(localStorage.getItem('meu-mural:teste-trava')).toBe('x');
  });

  it('a build igual ou mais velha não muda nada', () => {
    const { newer } = setup();
    window.dispatchEvent(new StorageEvent('storage', { key: BUILD_SEEN_KEY, newValue: String(BUILD - 1) }));
    expect(newer.seen(BUILD)).toBeFalse();
    expect(isOldTab()).toBeFalse();
  });

  it('o formato igual ou mais velho não faz nada', () => {
    const reload = jasmine.createSpy('reload');
    expect(newerFormatSeen(SYNC_SCHEMA, { reload })).toBe('nao');
    expect(newerFormatSeen(SYNC_SCHEMA - 3, { reload })).toBe('nao');
    expect(reload).not.toHaveBeenCalled();
    expect(storageFrozen()).toBeFalse();
  });

  it('um formato mais novo na subida: para de gravar e recarrega, uma vez só por formato (sem girar sem fim)', () => {
    const reload = jasmine.createSpy('reload');
    expect(newerFormatSeen(SYNC_SCHEMA + 1, { reload })).toBe('recarregando');
    expect(reload).toHaveBeenCalledTimes(1);
    expect(storageFrozen()).toBeTrue();
    writeText('meu-mural:teste-trava', 'x');
    expect(localStorage.getItem('meu-mural:teste-trava')).toBeNull();
    // a página recarregada ainda é a velha (o servidor não trocou): fica, sem gravar
    expect(newerFormatSeen(SYNC_SCHEMA + 1, { reload })).toBe('ja-tentou');
    expect(reload).toHaveBeenCalledTimes(1);
    // outro formato mais novo ainda: tenta de novo
    expect(newerFormatSeen(SYNC_SCHEMA + 2, { reload })).toBe('recarregando');
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('formato mais novo com a pessoa na aba: não recarrega à força, para de gravar e trava com a folha', () => {
    const { newer, reload } = setup(false);
    window.dispatchEvent(new StorageEvent('storage', { key: FORMAT_SEEN_KEY, newValue: String(SYNC_SCHEMA + 1) }));
    expect(reload).not.toHaveBeenCalled();
    expect(storageFrozen()).toBeTrue();
    expect(newer.blocked()).toBe(SYNC_SCHEMA + 1);
    expect(sessionStorage.getItem(TRIED_KEY)).toBeNull();
  });

  it('formato mais novo com a aba escondida: recarrega sozinha, sem folha', () => {
    const { newer, reload } = setup(true);
    expect(newer.formatSeen(SYNC_SCHEMA + 1)).toBeTrue();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(newer.blocked()).toBeNull();
    // recarregou e ainda é a velha: trava
    expect(newer.formatSeen(SYNC_SCHEMA + 1)).toBeTrue();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(newer.blocked()).toBe(SYNC_SCHEMA + 1);
  });

  it('travada e à vista, recarrega quando a pessoa sai da aba (uma vez)', () => {
    let hidden = false;
    const { newer, reload } = setup();
    newer.hidden = () => hidden;
    newer.formatSeen(SYNC_SCHEMA + 1);
    hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('ignora StorageEvent de sessionStorage', () => {
    const { newer, reload } = setup();
    window.dispatchEvent(new StorageEvent('storage', { key: FORMAT_SEEN_KEY, newValue: String(SYNC_SCHEMA + 1), storageArea: sessionStorage }));
    expect(reload).not.toHaveBeenCalled();
    expect(newer.blocked()).toBeNull();
  });

  it('a aba velha numa build mais nova grava a ação dela e guarda o que a nova pôs', () => {
    setup();
    const key = 'meu-mural:teste-trava';
    // a build nova gravou um campo que esta não conhece
    keepsUnknown(key, (raw) => ({ feito: (raw as { feito?: unknown } | null)?.feito === true }));
    localStorage.setItem(key, JSON.stringify({ feito: false, campoNovo: 'da build nova' }));
    window.dispatchEvent(new StorageEvent('storage', { key: BUILD_SEEN_KEY, newValue: String(BUILD + 1) }));
    // esta aba finaliza: a ação fica, e nada volta 1–2 s depois, porque nada parou de gravar
    writeJson(key, { feito: true });
    expect(readJson<{ feito: boolean; campoNovo?: string }>(key)).toEqual({ feito: true, campoNovo: 'da build nova' });
    expect(storageFrozen()).toBeFalse();
  });
});

describe('a folha da aba desatualizada (app-outdated)', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
  });

  afterEach(() => {
    thawStorage();
    forgetNewerBuild();
    sessionStorage.removeItem(TRIED_KEY);
    TestBed.resetTestingModule();
  });

  it('só aparece travada, não fecha com Esc e o único botão recarrega', async () => {
    const newer = TestBed.inject(NewerBuild);
    const reload = jasmine.createSpy('reload');
    newer.reload = reload;
    newer.hidden = () => false;
    const fixture = TestBed.createComponent(OutdatedSheet);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    expect(dialog.open).toBeFalse();

    newer.formatSeen(SYNC_SCHEMA + 1);
    await fixture.whenStable();
    expect(dialog.open).toBeTrue();
    expect(dialog.textContent).toContain('O Murall foi atualizado');
    const buttons = dialog.querySelectorAll('button');
    expect(buttons.length).toBe(1);
    expect(document.activeElement).toBe(buttons[0]);

    const esc = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(esc);
    expect(esc.defaultPrevented).toBeTrue();
    // o navegador pode fechar sem perguntar: travada, ela volta
    dialog.close();
    for (let i = 0; i < 100 && !dialog.open; i++) await new Promise((r) => setTimeout(r, 10));
    expect(dialog.open).toBeTrue();

    buttons[0].click();
    expect(reload).toHaveBeenCalledTimes(1);
    newer.blocked.set(null);
    dialog.close();
    fixture.destroy();
    fixture.nativeElement.remove();
  });
});
