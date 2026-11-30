import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { POMODORO_KEY } from '../core/pomodoro';
import { PomodoroStore } from '../core/pomodoro-store';
import { TRACKS_KEY } from '../core/pomodoro-tracks';
import { PomodoroTracks } from '../core/pomodoro-tracks-store';
import { By } from '@angular/platform-browser';
import { EmbedBridge } from './embed-bridge';
import { PomodoroMusic } from './pomodoro-music';
import { expectEtiquetaPadrao } from '../testing/etiqueta-acoes.spec';
import { PomodoroCorner } from './pomodoro-corner';
import { Toasts } from './toast';

describe('o relógio do canto do Pomodoro', () => {
  beforeEach(() => {
    localStorage.removeItem(POMODORO_KEY);
    localStorage.removeItem(TRACKS_KEY);
    TestBed.configureTestingModule({ imports: [PomodoroCorner], providers: [provideZonelessChangeDetection(), provideRouter([])] });
  });
  afterEach(() => {
    localStorage.removeItem(POMODORO_KEY);
    localStorage.removeItem(TRACKS_KEY);
  });

  async function open(skin: 'tomate' | 'neon' = 'tomate') {
    const store = TestBed.inject(PomodoroStore);
    store.setMusic(false);
    store.setSkin(skin);
    store.start();
    const f = TestBed.createComponent(PomodoroCorner);
    await f.whenStable();
    return { f, store, host: f.nativeElement as HTMLElement };
  }

  it('mostra a fase e o tempo, e diz ao leitor de tela por minuto', async () => {
    const { host } = await open();
    const timer = host.querySelector('a.mostrador')!;
    expect(timer.getAttribute('aria-label')).toMatch(/^Estudo: faltam 25 minutos\. Abrir o Pomodoro$/);
    expect(host.querySelector('app-pomodoro-dial')!.getAttribute('data-tempo')).toMatch(/^(25:00|24:59)$/);
    expect(timer.getAttribute('href')).toBe('/extras/pomodoro');
  });

  it('os botões seguem a etiqueta de ações dos cards (separados, crescem, ganham cor)', async () => {
    const { host } = await open();
    expectEtiquetaPadrao(host.querySelector<HTMLElement>('.acoes')!);
  });

  it('o X desliga o Pomodoro e o Desfazer liga de novo, como estava', async () => {
    const { host, store } = await open();
    const toasts = TestBed.inject(Toasts);
    const show = spyOn(toasts, 'show').and.callThrough();
    const startedAt = store.save().startedAt;
    host.querySelector<HTMLButtonElement>('.tirar')!.click();
    expect(store.on()).toBeFalse();
    expect(JSON.parse(localStorage.getItem(POMODORO_KEY)!).on).toBeFalse();
    const [text, action] = show.calls.mostRecent().args;
    expect(text).toBe('Pomodoro desligado.');
    // desligado, a pessoa muda a pausa antes de desfazer: a pausa nova fica
    store.setMinutes('pausa', 15);
    action!.run();
    expect(store.on()).toBeTrue();
    expect(store.save().startedAt).toBe(startedAt);
    expect(store.save().rest).toBe(15);
  });

  it('a aba do som grava a música sorteada de cada estudo, e a que não toca dá lugar a outra marcada', async () => {
    spyOn(EmbedBridge.prototype, 'loaded');
    spyOn(EmbedBridge.prototype, 'send');
    // sem a trava entre as abas, esta aba é a do som (a trava pode estar com outro teste ainda)
    spyOnProperty(navigator, 'locks', 'get').and.returnValue(undefined as unknown as LockManager);
    localStorage.setItem(
      TRACKS_KEY,
      JSON.stringify({ v: 1, tracks: [{ id: 'a1', url: 'https://exemplo.com/a.mp3' }, { id: 'b2', url: 'https://exemplo.com/b.mp3' }, { id: 'c3', url: 'https://exemplo.com/c.mp3', on: false }], turn: null }),
    );
    const store = TestBed.inject(PomodoroStore);
    const tracks = TestBed.inject(PomodoroTracks);
    store.setMusic(true);
    store.start();
    const f = TestBed.createComponent(PomodoroCorner);
    await f.whenStable();
    await new Promise((r) => setTimeout(r, 50));
    await f.whenStable();
    const first = tracks.save().turn!;
    expect(first.session).toBe(store.save().session);
    expect(['a1', 'b2']).toContain(first.id);
    expect((f.nativeElement as HTMLElement).querySelector('audio')!.getAttribute('src')).toBe(`https://exemplo.com/${first.id[0]}.mp3`);
    // a próxima volta ao estudo sorteia a outra marcada (sem repetir)
    store.skip();
    store.skip();
    await f.whenStable();
    expect(tracks.save().turn).toEqual({ id: first.id === 'a1' ? 'b2' : 'a1', session: store.save().session });
    // a que não tocou dá lugar à outra marcada, e o recado diz
    const show = spyOn(TestBed.inject(Toasts), 'show');
    const now = tracks.save().turn!.id;
    (f.nativeElement as HTMLElement).querySelector('audio')!.dispatchEvent(new Event('error'));
    await f.whenStable();
    expect(tracks.save().turn!.id).toBe(now === 'a1' ? 'b2' : 'a1');
    const [text, open] = show.calls.mostRecent().args;
    expect(text).toMatch(/^"[ab]" não tocou: o arquivo não abriu\. No lugar, "[ab]"\.$/);
    // fora da página do Pomodoro, o recado leva até ela
    expect(open!.label).toBe('Abrir');
    expect(tracks.troubles().get(now)).toEqual({ kind: 'arquivo' });
    // a do estudo sai da lista no meio dele: a que entra no lugar fica gravada (marcar outra não a troca)
    const playing = tracks.save().turn!.id;
    tracks.remove(playing);
    await f.whenStable();
    const instead = tracks.save().turn!;
    expect(instead.session).toBe(store.save().session);
    tracks.setOn('c3', true);
    await f.whenStable();
    expect(tracks.save().turn).toEqual(instead);
  });

  it('conta à página o que a música faz (começando, tocando, esperando um clique), e o botão só com ela pedida', async () => {
    spyOn(EmbedBridge.prototype, 'loaded');
    spyOn(EmbedBridge.prototype, 'send');
    spyOnProperty(navigator, 'locks', 'get').and.returnValue(undefined as unknown as LockManager);
    const store = TestBed.inject(PomodoroStore);
    const tracks = TestBed.inject(PomodoroTracks);
    store.setMusic(true);
    store.start();
    const f = TestBed.createComponent(PomodoroCorner);
    await f.whenStable();
    const host = f.nativeElement as HTMLElement;
    const music = f.debugElement.query(By.directive(PomodoroMusic)).componentInstance as PomodoroMusic;
    expect(tracks.playback()).toBe('comecando');
    music.blocked.emit(true);
    await f.whenStable();
    expect(tracks.playback()).toBe('segurada');
    expect(host.querySelector('.tocar-musica')).not.toBeNull();
    music.live.emit(true);
    music.blocked.emit(false);
    await f.whenStable();
    expect(tracks.playback()).toBe('tocando');
    expect(host.querySelector('.tocar-musica')).toBeNull();
    // segurado e pausado: nada para tocar, nada de botão
    music.live.emit(false);
    music.blocked.emit(true);
    store.togglePause();
    await f.whenStable();
    expect(host.querySelector('.tocar-musica')).toBeNull();
    expect(tracks.playback()).toBe('quieta');
    // a rádio não tocou e não há outra: o recado diz por quê, e ela fica quieta
    store.togglePause();
    await f.whenStable();
    const show = spyOn(TestBed.inject(Toasts), 'show');
    music.failed.emit({ kind: 'fora-do-ar', code: 100 });
    await f.whenStable();
    expect(show.calls.mostRecent().args[0]).toBe('"Rádio lofi de sempre" não tocou: o vídeo saiu do ar ou ficou privado.');
    expect(tracks.playback()).toBe('quieta');
    // tocou de novo: o motivo some
    music.live.emit(true);
    await f.whenStable();
    expect(tracks.troubles().size).toBe(0);
    expect(tracks.playback()).toBe('tocando');
    f.destroy();
    expect(tracks.playback()).toBe('quieta');
  });

  it('com o som em outra aba do Murall (a trava é dela), a página daqui diz que a música toca lá', async () => {
    // a trava nunca chega a esta aba
    const locks = { request: () => new Promise(() => {}) } as unknown as LockManager;
    spyOnProperty(navigator, 'locks', 'get').and.returnValue(locks);
    const store = TestBed.inject(PomodoroStore);
    const tracks = TestBed.inject(PomodoroTracks);
    store.setMusic(true);
    store.start();
    const f = TestBed.createComponent(PomodoroCorner);
    await f.whenStable();
    expect((f.nativeElement as HTMLElement).querySelector('app-pomodoro-music')).toBeNull();
    expect(tracks.playback()).toBe('outra-aba');
    store.togglePause();
    await f.whenStable();
    expect(tracks.playback()).toBe('quieta');
  });

  it('pausa, continua e pula a fase', async () => {
    const { host, store, f } = await open();
    host.querySelector<HTMLButtonElement>('.pausar')!.click();
    await f.whenStable();
    expect(store.paused()).toBeTrue();
    expect(host.querySelector('.pausar')!.getAttribute('aria-label')).toBe('Continuar o Pomodoro');
    host.querySelector<HTMLButtonElement>('.pausar')!.click();
    expect(store.paused()).toBeFalse();
    host.querySelector<HTMLButtonElement>('.pular')!.click();
    expect(store.save().phase).toBe('pausa');
  });

  it('o botão da música liga e desliga a música do estudo', async () => {
    const { host, store, f } = await open();
    const btn = () => host.querySelector<HTMLButtonElement>('.musica')!;
    expect(btn().getAttribute('aria-pressed')).toBe('false');
    btn().click();
    await f.whenStable();
    expect(store.save().music).toBeTrue();
    expect(btn().getAttribute('aria-pressed')).toBe('true');
  });

  it('a fase que acaba vira a próxima sozinha (o relógio anda o turno)', async () => {
    const { store, f } = await open();
    const s = store.save();
    // a fase começou há 25 minutos: o próximo tique a termina
    localStorage.setItem(POMODORO_KEY, JSON.stringify({ ...s, startedAt: Date.now() - 25 * 60_000 - 500 }));
    window.dispatchEvent(new StorageEvent('storage', { key: POMODORO_KEY }));
    store.tick();
    await f.whenStable();
    expect(store.save().phase).toBe('pausa');
  });

  it('arrastar para perto de outro canto leva o relógio para lá', async () => {
    const { host, store, f } = await open();
    const el = host.querySelector<HTMLElement>('.relogio')!;
    expect(el.classList).toContain('canto-id');
    el.setPointerCapture = () => {};
    const dial = host.querySelector<HTMLElement>('.mostrador')!;
    const r = el.getBoundingClientRect();
    const from = { x: r.left + 10, y: r.top + 10 };
    dial.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 7, clientX: from.x, clientY: from.y }));
    el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 7, clientX: from.x - innerWidth, clientY: from.y - innerHeight }));
    await f.whenStable();
    // ainda solto do canto, seguindo o dedo
    expect(el.style.translate).not.toBe('');
    // o meio do relógio está agora em cima, à esquerda
    spyOn(el, 'getBoundingClientRect').and.returnValue(new DOMRect(10, 10, 120, 80));
    el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, clientX: 20, clientY: 20 }));
    await f.whenStable();
    expect(store.save().corner).toBe('se');
    expect(el.classList).toContain('canto-se');
  });
});
