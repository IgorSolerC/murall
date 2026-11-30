import { Component, provideZonelessChangeDetection, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { POMODORO_KEY } from '../core/pomodoro';
import { MusicTrouble, TRACKS_KEY, musicOf, troubleText } from '../core/pomodoro-tracks';
import { PomodoroTracks } from '../core/pomodoro-tracks-store';
import { EmbedBridge, EmbedCommand, EmbedReport } from './embed-bridge';
import { PomodoroMusic, youtubeEmbed } from './pomodoro-music';
import { pomodoroVolume, setSoundVolume, settleSoundVolume, soundVolume } from '../core/volume';

const PL = 'PLOHoVaTp8R7dfrJW5pumS0iD_dhlXKv17';
const PLAYLIST = `https://www.youtube.com/playlist?list=${PL}`;
const ORIGIN = 'http://localhost:4200';
const yt = (url: string) => musicOf(url) as Extract<NonNullable<ReturnType<typeof musicOf>>, { kind: 'youtube' }>;
const params = (url: string) => new URL(url).searchParams;

describe('Pomodoro: o player da música', () => {
  it('a playlist toca no player da série, em volta; com onde parou, começa no vídeo e no segundo dela', () => {
    const fresh = youtubeEmbed(yt(PLAYLIST), null, ORIGIN);
    expect(new URL(fresh).pathname).toBe('/embed/videoseries');
    expect(params(fresh).get('list')).toBe(PL);
    expect(params(fresh).get('loop')).toBe('1');
    expect(params(fresh).get('enablejsapi')).toBe('1');
    expect(params(fresh).get('origin')).toBe(ORIGIN);
    expect(params(fresh).has('start')).toBeFalse();

    const back = youtubeEmbed(yt(PLAYLIST), { video: 'xXZwZ0DolJc', index: 1, t: 30 }, ORIGIN);
    expect(new URL(back).pathname).toBe('/embed/xXZwZ0DolJc');
    expect(params(back).get('list')).toBe(PL);
    expect(params(back).get('index')).toBe('1');
    expect(params(back).get('start')).toBe('30');
  });

  it('o vídeo sozinho repete; a rádio segue sem fim; o tempo do link vale', () => {
    const one = youtubeEmbed(yt('https://youtu.be/jfKfPfyJRdk?t=90'), null, ORIGIN);
    expect(new URL(one).pathname).toBe('/embed/jfKfPfyJRdk');
    expect(params(one).get('loop')).toBe('1');
    expect(params(one).get('playlist')).toBe('jfKfPfyJRdk');
    expect(params(one).get('start')).toBe('90');
    const radio = youtubeEmbed(yt('https://www.youtube.com/watch?v=XaWjY0pGhFs&list=RDXaWjY0pGhFs'), null, ORIGIN);
    expect(params(radio).get('list')).toBe('RDXaWjY0pGhFs');
    expect(params(radio).has('loop')).toBeFalse();
  });

  describe('montado', () => {
    @Component({
      imports: [PomodoroMusic],
      template: `<app-pomodoro-music [url]="url()" [trackId]="id()" [playing]="playing()" />`,
    })
    class Host {
      readonly url = signal(PLAYLIST);
      readonly id = signal<string | null>('m1');
      readonly playing = signal(true);
      readonly music = viewChild.required(PomodoroMusic);
    }

    let sent: EmbedCommand[];
    beforeEach(() => {
      localStorage.removeItem(POMODORO_KEY);
      localStorage.setItem(TRACKS_KEY, JSON.stringify({ v: 1, tracks: [{ id: 'm1', url: PLAYLIST }, { id: 'm2', url: 'https://youtu.be/jfKfPfyJRdk' }], turn: null }));
      sent = [];
      spyOn(EmbedBridge.prototype, 'send').and.callFake((c: EmbedCommand) => void sent.push(c));
      // o player de verdade não conversa nos testes: o que ele conta vem de cada teste
      spyOn(EmbedBridge.prototype, 'loaded');
      TestBed.configureTestingModule({ imports: [Host], providers: [provideZonelessChangeDetection()] });
    });
    afterEach(() => {
      localStorage.removeItem(TRACKS_KEY);
      localStorage.removeItem(POMODORO_KEY);
    });

    const report = (h: Host, r: EmbedReport) => (h.music() as unknown as { onReport(r: EmbedReport): void }).onReport(r);

    it('guarda na música em que vídeo da playlist está, e volta ao primeiro se a lista acabar', async () => {
      const f = TestBed.createComponent(Host);
      await f.whenStable();
      const tracks = TestBed.inject(PomodoroTracks);
      const h = f.componentInstance;
      report(h, { state: 'playing', time: 0 });
      report(h, { video: 'xXZwZ0DolJc', index: 1, count: 150, time: 0 });
      // a troca de vídeo guarda na hora
      expect(tracks.tracks()[0].place).toEqual({ video: 'xXZwZ0DolJc', index: 1, t: 0 });
      report(h, { time: 42 });
      // o segundo espera os 10 s; a pausa guarda
      h.playing.set(false);
      await f.whenStable();
      await new Promise((r) => setTimeout(r, 1700));
      expect(tracks.tracks()[0].place).toEqual({ video: 'xXZwZ0DolJc', index: 1, t: 42 });
      expect(sent).toContain({ do: 'pause' });
      // tocando de novo, o fim da lista volta ao primeiro vídeo (e não repete o último)
      h.playing.set(true);
      await f.whenStable();
      sent = [];
      // no meio da lista, o player segue sozinho
      report(h, { state: 'ended' });
      expect(sent).not.toContain({ do: 'at', i: 0 });
      report(h, { state: 'playing', video: 'is8UDe2PhKQ', index: 149 });
      sent = [];
      report(h, { state: 'ended' });
      expect(sent).toContain({ do: 'at', i: 0 });
      expect(sent).not.toContain({ do: 'seek', t: 0 });
    });

    it('um vídeo da playlist que não toca é pulado; vários seguidos, a playlist conta como fora do ar', async () => {
      const f = TestBed.createComponent(Host);
      await f.whenStable();
      const h = f.componentInstance;
      const failed = jasmine.createSpy('failed');
      h.music().failed.subscribe(failed);
      report(h, { state: 'playing', video: 'BZ4UzthYTss', index: 3, count: 150 });
      sent = [];
      report(h, { error: true });
      expect(sent).toContain({ do: 'at', i: 4 });
      // o player conta o vídeo novo antes do erro dele: o próximo tentado é o 5, e não o 6
      report(h, { video: 'zzzzzzzzzz1', index: 4 });
      report(h, { error: true });
      expect(sent).toContain({ do: 'at', i: 5 });
      expect(failed).not.toHaveBeenCalled();
      // tocou o seguinte: a conta recomeça
      report(h, { state: 'playing', video: 'xXZwZ0DolJc', index: 4 });
      for (let i = 0; i < 5; i++) report(h, { error: true });
      expect(failed).not.toHaveBeenCalled();
      report(h, { error: true });
      expect(failed).toHaveBeenCalledTimes(1);
      // pulou e o player ficou calado: também conta como fora do ar (com a página já clicada)
      const clicked = spyOnProperty(UserActivation.prototype, 'hasBeenActive', 'get').and.returnValue(true);
      const held: boolean[] = [];
      h.music().blocked.subscribe((b) => held.push(b));
      report(h, { state: 'playing', video: 'xXZwZ0DolJc', index: 4 });
      jasmine.clock().install();
      try {
        report(h, { error: true });
        jasmine.clock().tick(7100);
        expect(failed).toHaveBeenCalledTimes(2);
        // sem nenhum clique na página ainda (recarregou), calado é o navegador segurando o som: pede o clique
        clicked.and.returnValue(false);
        report(h, { state: 'playing', video: 'xXZwZ0DolJc', index: 4 });
        report(h, { error: true });
        jasmine.clock().tick(7100);
        expect(failed).toHaveBeenCalledTimes(2);
        expect(held).toEqual([true]);
      } finally {
        jasmine.clock().uninstall();
      }
      // sem saber quantos vídeos a lista tem, o fim de um vídeo não volta ao primeiro
      h.url.set(`https://www.youtube.com/playlist?list=PLabcdefgh`);
      await f.whenStable();
      sent = [];
      report(h, { state: 'playing' });
      report(h, { state: 'ended' });
      expect(sent).not.toContain({ do: 'at', i: 0 });
    });

    /** O que o player diz a quem usa: segurado, tocando e não tocou (com o motivo). */
    function listen(h: Host) {
      const held: boolean[] = [];
      const live: boolean[] = [];
      const failed: MusicTrouble[] = [];
      h.music().blocked.subscribe((b) => held.push(b));
      h.music().live.subscribe((b) => live.push(b));
      h.music().failed.subscribe((t) => failed.push(t));
      return { held, live, failed, last: <T>(a: T[]) => a[a.length - 1] };
    }
    const frameOf = (f: { nativeElement: HTMLElement }) => f.nativeElement.querySelector('iframe');

    it('pedir para tocar quem já toca (continuar logo depois de pausar) não acende o "Tocar a música"', async () => {
      jasmine.clock().install();
      try {
        const f = TestBed.createComponent(Host);
        f.detectChanges();
        TestBed.tick();
        const h = f.componentInstance;
        const o = listen(h);
        report(h, { ready: true });
        report(h, { state: 'playing', time: 10 });
        expect(o.last(o.live)).toBeTrue();
        // o volume subiu inteiro
        jasmine.clock().tick(2000);
        // pausa e continua antes de o esmaecer mandar parar: o YouTube não avisa nada de novo
        h.playing.set(false);
        TestBed.tick();
        jasmine.clock().tick(500);
        h.playing.set(true);
        TestBed.tick();
        jasmine.clock().tick(20_000);
        expect(o.held).not.toContain(true);
        expect(sent).not.toContain({ do: 'pause' });
      } finally {
        jasmine.clock().uninstall();
      }
    });

    it('toca no volume do site vezes o da música, e mexer na barra muda o que está tocando', async () => {
      const site = soundVolume();
      const music = pomodoroVolume.value();
      setSoundVolume(0.8);
      pomodoroVolume.set(0.5);
      jasmine.clock().install();
      try {
        const f = TestBed.createComponent(Host);
        f.detectChanges();
        TestBed.tick();
        const h = f.componentInstance;
        report(h, { ready: true });
        report(h, { state: 'playing', time: 10 });
        jasmine.clock().tick(2000);
        const volumes = () => sent.filter((c): c is Extract<EmbedCommand, { do: 'volume' }> => c.do === 'volume').map((c) => c.v);
        expect(volumes().at(-1)).toBeCloseTo(0.4, 5);
        // a barra da música desce: o player acompanha
        pomodoroVolume.set(0.25);
        TestBed.tick();
        jasmine.clock().tick(2000);
        expect(volumes().at(-1)).toBeCloseTo(0.2, 5);
      } finally {
        jasmine.clock().uninstall();
        setSoundVolume(site);
        settleSoundVolume();
        pomodoroVolume.set(music);
      }
    });

    it('o tempo andando conta como tocando, sem o player dizer "tocando"', async () => {
      const f = TestBed.createComponent(Host);
      await f.whenStable();
      const h = f.componentInstance;
      const o = listen(h);
      jasmine.clock().install();
      try {
        report(h, { ready: true });
        // o eco do começo (o segundo em que ela parou) não é tocar; o tempo andando um pouco, é
        report(h, { time: 300 });
        expect(o.live).toEqual([]);
        report(h, { time: 300.26 });
        expect(o.last(o.live)).toBeTrue();
        jasmine.clock().tick(20_000);
        expect(o.held).not.toContain(true);
      } finally {
        jasmine.clock().uninstall();
      }
    });

    it('"Tocar a música" só com a música pedida: some na pausa; carregando, espera mais antes de pedir o clique', async () => {
      const f = TestBed.createComponent(Host);
      await f.whenStable();
      const h = f.componentInstance;
      const o = listen(h);
      jasmine.clock().install();
      // a espera do "carregando" conta pelo relógio do aparelho
      jasmine.clock().mockDate(new Date());
      try {
        report(h, { ready: true });
        report(h, { state: 'waiting' });
        jasmine.clock().tick(10_000);
        expect(o.held).toEqual([]);
        jasmine.clock().tick(10_000);
        expect(o.held).toEqual([true]);
        h.playing.set(false);
        TestBed.tick();
        expect(o.held).toEqual([true, false]);
      } finally {
        jasmine.clock().uninstall();
      }
    });

    it('o clique de "Tocar a música" abre um player novo do mesmo link, que toca', async () => {
      const f = TestBed.createComponent(Host);
      await f.whenStable();
      const h = f.componentInstance;
      const o = listen(h);
      const before = frameOf(f);
      jasmine.clock().install();
      try {
        report(h, { ready: true });
        jasmine.clock().tick(3600);
      } finally {
        jasmine.clock().uninstall();
      }
      expect(o.held).toEqual([true]);
      sent = [];
      h.music().retry();
      // o clique no botão também é um clique na página: o segundo pedido não abre outro player
      h.music().retry();
      await f.whenStable();
      expect(o.held).toEqual([true, false]);
      expect(frameOf(f)).not.toBe(before);
      expect(f.nativeElement.querySelectorAll('iframe').length).toBe(1);
      const after = frameOf(f);
      h.music().retry();
      await f.whenStable();
      expect(frameOf(f)).toBe(after);
      expect(new URL(frameOf(f)!.src).searchParams.get('list')).toBe(PL);
      expect(sent).toContain({ do: 'play' });
    });

    it('o erro com a música parada espera o pedido; o vídeo sozinho ganha um player novo antes do recado, que diz o motivo', async () => {
      const f = TestBed.createComponent(Host);
      const h = f.componentInstance;
      h.url.set('https://youtu.be/jfKfPfyJRdk');
      h.id.set('m2');
      h.playing.set(false);
      await f.whenStable();
      const o = listen(h);
      const first = frameOf(f);
      report(h, { ready: true });
      report(h, { error: true, code: 150 });
      expect(o.failed).toEqual([]);
      // o estudo pede a música: o erro vale agora, e o vídeo ganha outra chance
      h.playing.set(true);
      await f.whenStable();
      expect(o.failed).toEqual([]);
      expect(frameOf(f)).not.toBe(first);
      report(h, { ready: true });
      report(h, { error: true, code: 150 });
      expect(o.failed).toEqual([{ kind: 'fora-do-youtube', code: 150 }]);
      expect(troubleText(o.failed[0])).toBe('o YouTube não deixa tocar este vídeo fora do site (o dono não permite, ou ele saiu do ar)');
      // e diz uma vez só
      report(h, { error: true, code: 150 });
      expect(o.failed.length).toBe(1);
    });

    it('na rádio de um vídeo (RD…), o vídeo que não toca é pulado, como na playlist', async () => {
      const f = TestBed.createComponent(Host);
      const h = f.componentInstance;
      h.url.set('https://www.youtube.com/watch?v=XaWjY0pGhFs&list=RDXaWjY0pGhFs');
      await f.whenStable();
      const o = listen(h);
      report(h, { ready: true, count: 50 });
      report(h, { state: 'playing', video: 'XaWjY0pGhFs', index: 0, count: 50 });
      sent = [];
      report(h, { error: true, code: 150 });
      expect(sent).toContain({ do: 'at', i: 1 });
      expect(o.failed).toEqual([]);
    });

    it('o player que não responde ganha um novo; o novo calado também vira recado', async () => {
      // o relógio de mentira desde o começo: o pedido de tocar sai junto com o player
      jasmine.clock().install();
      try {
        const f = TestBed.createComponent(Host);
        f.detectChanges();
        TestBed.tick();
        const h = f.componentInstance;
        const o = listen(h);
        const first = frameOf(f);
        jasmine.clock().tick(15_100);
        TestBed.tick();
        // o pedido de tocar do player novo sai num microtask
        await Promise.resolve();
        expect(frameOf(f)).not.toBe(first);
        expect(o.failed).toEqual([]);
        jasmine.clock().tick(15_100);
        expect(o.failed).toEqual([{ kind: 'sem-resposta' }]);
        expect(o.held).not.toContain(true);
      } finally {
        jasmine.clock().uninstall();
      }
    });

    it('com a aba escondida, o player lento não vira recado: a espera só conta à vista', async () => {
      const visibility = spyOnProperty(document, 'visibilityState', 'get').and.returnValue('hidden');
      jasmine.clock().install();
      try {
        const f = TestBed.createComponent(Host);
        f.detectChanges();
        TestBed.tick();
        const h = f.componentInstance;
        const o = listen(h);
        const first = frameOf(f);
        jasmine.clock().tick(120_000);
        expect(frameOf(f)).toBe(first);
        expect(o.failed).toEqual([]);
        // voltou à vista: agora, sim, espera os 15 s
        visibility.and.returnValue('visible');
        jasmine.clock().tick(15_100);
        TestBed.tick();
        expect(frameOf(f)).not.toBe(first);
      } finally {
        jasmine.clock().uninstall();
      }
    });

    it('o que o player conta antes de tocar não apaga onde ela tinha parado', async () => {
      const tracks = TestBed.inject(PomodoroTracks);
      tracks.setPlace('m1', { video: 'xXZwZ0DolJc', index: 1, t: 30 });
      const f = TestBed.createComponent(Host);
      f.componentInstance.playing.set(false);
      await f.whenStable();
      report(f.componentInstance, { video: 'BZ4UzthYTss', index: 0, time: 0 });
      f.destroy();
      expect(tracks.tracks()[0].place).toEqual({ video: 'xXZwZ0DolJc', index: 1, t: 30 });
    });

    it('trocar de música guarda onde a outra parou, e a nova começa de onde ela tinha parado', async () => {
      const tracks = TestBed.inject(PomodoroTracks);
      tracks.setPlace('m2', { video: null, index: 0, t: 75 });
      const f = TestBed.createComponent(Host);
      await f.whenStable();
      const h = f.componentInstance;
      report(h, { state: 'playing' });
      report(h, { video: 'BZ4UzthYTss', index: 0, time: 12 });
      h.url.set('https://youtu.be/jfKfPfyJRdk');
      h.id.set('m2');
      await f.whenStable();
      expect(tracks.tracks()[0].place).toEqual({ video: 'BZ4UzthYTss', index: 0, t: 12 });
      const frame = f.nativeElement.querySelector('iframe') as HTMLIFrameElement;
      expect(frame.src).toContain('/embed/jfKfPfyJRdk');
      expect(params(frame.src).get('start')).toBe('75');
    });
  });
});
