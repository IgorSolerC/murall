import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { DEFAULT_MUSIC } from '../core/pomodoro';
import { MusicSource, TrackPlace, isPlaylist, musicOf } from '../core/pomodoro-tracks';
import { PomodoroTracks } from '../core/pomodoro-tracks-store';
import { soundVolume } from '../core/volume';
import { EmbedBridge, EmbedCommand, EmbedReport } from './embed-bridge';

/** Quanto tempo a música leva para sumir na pausa e voltar no estudo. */
const FADE_MS = 1500;
const FADE_STEP_MS = 100;
/** O pedido de tocar chegou a um player pronto e o tempo não andou nisso: o navegador segurou o som (falta um clique). */
const BLOCKED_MS = 3500;
/** Carregando (o player disse que está enchendo), espera até tanto antes de achar que o som foi segurado. */
const LOADING_MS = 15_000;
/** Pediu para tocar e o player não respondeu em tanto tempo: um player novo; de novo, ele não toca. */
const READY_MS = 15_000;
/** De quanto em quanto tempo, tocando, a música guarda onde está (e sempre na troca de vídeo, ao parar e ao fechar a aba). */
const PLACE_EVERY_MS = 60_000;
/** Quantos vídeos seguidos de uma playlist podem não tocar antes de ela contar como fora do ar. */
const MAX_SKIPS = 5;

/** Por que a música não tocou (o recado diz com as palavras de `troubleText`). */
export type MusicTroubleKind = 'fora-do-youtube' | 'fora-do-ar' | 'link' | 'player' | 'sem-resposta' | 'playlist' | 'arquivo';
export interface MusicTrouble {
  kind: MusicTroubleKind;
  /** O código de erro do player, quando ele disse (o do YouTube). */
  code?: number;
}

/** O erro do YouTube, no que a pessoa entende (2 link, 5 player, 100 fora do ar, 101 e 150 não deixa tocar fora dele). */
export function troubleOf(code: number | undefined): MusicTrouble {
  const kind: MusicTroubleKind = code === 100 ? 'fora-do-ar' : code === 101 || code === 150 ? 'fora-do-youtube' : code === 2 ? 'link' : 'player';
  return code === undefined ? { kind } : { kind, code };
}

/** O motivo, numa frase que segue "não tocou: ". */
export function troubleText(t: MusicTrouble): string {
  switch (t.kind) {
    case 'fora-do-youtube':
      return 'o dono do vídeo não deixa tocar fora do YouTube';
    case 'fora-do-ar':
      return 'o vídeo saiu do ar ou ficou privado';
    case 'link':
      return 'o YouTube não reconheceu o link';
    case 'sem-resposta':
      return 'o player não respondeu (a internet caiu?)';
    case 'playlist':
      return 'vários vídeos seguidos da playlist não tocaram';
    case 'arquivo':
      return 'o arquivo não abriu';
    default:
      return 'o player deu erro, mesmo abrindo de novo';
  }
}

/** O link que toca: o da pessoa, se o site souber tocar, senão a música padrão. */
export function musicSource(url: string): MusicSource {
  return musicOf(url) ?? (musicOf(DEFAULT_MUSIC) as MusicSource);
}

/**
 * O endereço do player do YouTube. Com uma lista, o player segue nela, um vídeo depois do outro, como um áudio só:
 * a playlist de verdade volta ao primeiro vídeo quando acaba (`loop=1`), e a rádio de um vídeo (`RD…`) não acaba.
 * Sem lista, o vídeo repete. Com `place`, começa de onde parou: o vídeo da playlist e o segundo.
 */
export function youtubeEmbed(s: Extract<MusicSource, { kind: 'youtube' }>, place: TrackPlace | null, origin: string): string {
  const video = (s.list && place?.video) || s.id;
  const at = place ? Math.floor(place.t) : s.start;
  const p = new URLSearchParams({ enablejsapi: '1', autoplay: '0', controls: '0', disablekb: '1', playsinline: '1', rel: '0' });
  if (s.list) {
    p.set('list', s.list);
    if (place?.video) p.set('index', String(place.index));
    if (isPlaylist(s)) p.set('loop', '1');
  } else if (s.id) {
    p.set('loop', '1');
    p.set('playlist', s.id);
  }
  p.set('origin', origin);
  if (at > 0) p.set('start', String(at));
  return `https://www.youtube-nocookie.com/embed/${video ?? 'videoseries'}?${p.toString()}`;
}

/**
 * A música do estudo do Pomodoro (PLANO-POMODORO.md, seção 7; PLANO-POMODORO-MUSICA.md): um player escondido, o
 * `<audio>` do navegador para um arquivo ou o player do YouTube/Vimeo num iframe, pela mesma conversa do widget Áudio
 * (ui/embed-bridge.ts). `playing` diz se é para tocar agora: na pausa a música some em 1,5 s e para; na volta,
 * continua de onde parou e sobe em 1,5 s. O volume é o do site (core/volume.ts).
 *
 * Conta o que acontece de verdade: `live` (tocando: o player disse, ou o tempo dele anda; pedir para tocar quem já
 * toca não gera aviso nenhum do YouTube), `blocked` (o pedido chegou a um player pronto e nada andou: o navegador quer
 * um clique) e `failed` (não tocou, e por quê). Um vídeo que não toca dentro de uma playlist ou de uma rádio é pulado;
 * um erro do vídeo sozinho, ou o player que não responde, ganha um player novo antes de virar recado.
 *
 * Uma playlist do YouTube toca inteira, um vídeo depois do outro, e volta ao começo no fim. Onde a música está
 * (o vídeo da playlist e o segundo) fica guardado na música da lista (`trackId`, core/pomodoro-tracks-store.ts),
 * para ela continuar dali quando tocar de novo, também depois de recarregar.
 *
 * Mora dentro do relógio do canto, que não sai da tela enquanto o Pomodoro está ligado: trocar de página não
 * corta a música.
 */
@Component({
  selector: 'app-pomodoro-music',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `
    @if (source(); as s) {
      @if (s.kind === 'file') {
        @for (g of [generation()]; track g) {
          <audio #sound class="motor" [src]="s.url" loop preload="auto" (loadeddata)="fileReady()" (playing)="onReport({ state: 'playing' })" (timeupdate)="fileTime()" (error)="onReport({ error: true })"></audio>
        }
      } @else {
        <!-- um iframe novo para cada link (e para cada nova chance dele): trocar o endereço do mesmo iframe deixava o player novo sem conversa -->
        @for (e of [embed()]; track e) {
          <iframe #frame class="motor" [src]="e" title="" tabindex="-1" allow="autoplay; encrypted-media" referrerpolicy="strict-origin-when-cross-origin" (load)="bridge?.loaded()"></iframe>
        }
      }
    }
  `,
  styles: `
    /* o player do YouTube não toca abaixo de 200 × 200: fica do tamanho certo, invisível e atrás de tudo */
    .motor {
      position: fixed;
      right: 0;
      bottom: 0;
      z-index: -1;
      width: 200px;
      height: 200px;
      border: 0;
      opacity: 0;
      pointer-events: none;
    }
  `,
})
export class PomodoroMusic {
  readonly url = input('');
  /** A música da lista que toca (null: a rádio de sempre, fora da lista): guarda onde ela parou. */
  readonly trackId = input<string | null>(null);
  /** Tocar agora (estudo andando); senão, some e para. */
  readonly playing = input(false);
  /**
   * O navegador segurou o som (falta um clique na página). Só enquanto a música é pedida: some quando ela toca, quando
   * deixa de ser pedida (a pausa, o Pomodoro parado) e quando ela não toca.
   */
  readonly blocked = output<boolean>();
  /** Está tocando de verdade (o player disse, ou o tempo dele anda). */
  readonly live = output<boolean>();
  /** O link não tocou (o vídeo saiu do ar, o arquivo não abre), e por quê. Só com a música pedida, uma vez por link. */
  readonly failed = output<MusicTrouble>();

  private readonly sanitizer = inject(DomSanitizer);
  private readonly tracks = inject(PomodoroTracks);
  private readonly frame = viewChild<ElementRef<HTMLIFrameElement>>('frame');
  private readonly sound = viewChild<ElementRef<HTMLAudioElement>>('sound');

  protected readonly source = computed(() => musicSource(this.url()));
  protected bridge: EmbedBridge | null = null;
  /** Sobe para abrir um player novo do mesmo link (o clique de "Tocar a música", um erro que merece outra chance). */
  protected readonly generation = signal(0);

  protected readonly embed = computed<SafeResourceUrl | null>(() => {
    const s = this.source();
    this.generation();
    if (s.kind === 'file') return null;
    const url =
      s.kind === 'youtube'
        ? youtubeEmbed(s, untracked(() => this.placeOf(this.trackId())), location.origin)
        : `https://player.vimeo.com/video/${s.id}?autoplay=0&loop=1&dnt=1&controls=0&playsinline=1${s.hash ? `&h=${s.hash}` : ''}`;
    return this.sanitizer.bypassSecurityTrustResourceUrl(url);
  });

  /** O volume que o player tem agora (de 0 a 1), andando no esmaecer. */
  private level = 0;
  private fader = 0;
  /** Espera o pedido de tocar dar em som (senão, o navegador segurou). */
  private waitTimer = 0;
  /** Espera o player responder ao aperto de mão. */
  private readyTimer = 0;
  /** Este player já tocou alguma vez (o que ele conta antes não mexe em onde a música parou). */
  private heard = false;
  /** Tocando agora, de verdade. */
  private playingNow = false;
  /** O último estado que o player contou. */
  private state: EmbedReport['state'] | null = null;
  /** O último tempo que ele contou (−1: nenhum ainda), para ver o tempo andar. */
  private lastTime = -1;
  private held = false;
  private wantPlay = false;
  /** O link de agora (um player novo do mesmo link não zera as chances dele). */
  private lastSource: MusicSource | null = null;
  /** Um player novo a que o link ainda tem direito, depois de um erro ou de o player não responder. */
  private reloadsLeft = 1;
  /** O erro que chegou com a música parada (o player que abre na pausa): vale quando ela for pedida. */
  private pendingError: EmbedReport | null = null;
  /** Já disse que não tocou (até o link trocar). */
  private gaveUp = false;
  /** Onde a música está agora, de que música da lista, e quando foi guardado por último. */
  private here: TrackPlace = { video: null, index: 0, t: 0 };
  private hereOf: string | null = null;
  private toldAt = 0;
  /** Andou desde o último aviso. */
  private dirty = false;
  /** Quantos vídeos a playlist tem (0: ainda não disse). */
  private count = 0;
  /** Vídeos da playlist seguidos que não tocaram (o fora do ar, o que não deixa tocar fora do YouTube). */
  private skipped = 0;
  /** O vídeo da playlist que se tentou por último, pulando os que não tocam (-1: nenhum). */
  private tryAt = -1;
  /** Pulou para outro vídeo e o player ficou calado (nem tocou, nem errou de novo): a playlist não toca. */
  private skipTimer = 0;

  constructor() {
    // trocou a música da lista com o mesmo link (o Desfazer de tirar a que tocava): guarda na de antes onde
    // parou, e o mesmo player segue, agora por esta
    effect(() => {
      const id = this.trackId();
      untracked(() => {
        this.tell();
        this.hereOf = id;
      });
    });

    // um player novo para cada link, e para cada nova chance do mesmo (o de antes some com o iframe, e guarda onde parou)
    effect(() => {
      const s = this.source();
      this.generation();
      untracked(() => {
        this.tell();
        const id = this.trackId();
        this.hereOf = id;
        this.bridge?.destroy();
        this.bridge = s.kind === 'file' ? null : new EmbedBridge(s.kind, () => this.frame()?.nativeElement, (r) => this.onReport(r));
        if (s !== this.lastSource) {
          this.lastSource = s;
          this.reloadsLeft = 1;
          this.skipped = 0;
          this.gaveUp = false;
        }
        this.level = 0;
        this.heard = false;
        this.setLive(false);
        this.state = null;
        this.lastTime = -1;
        this.pendingError = null;
        const p = this.placeOf(id);
        this.here = { video: p?.video ?? null, index: p?.index ?? 0, t: p?.t ?? 0 };
        this.toldAt = Date.now();
        this.dirty = false;
        this.count = 0;
        this.tryAt = -1;
        clearTimeout(this.skipTimer);
        clearTimeout(this.waitTimer);
        clearTimeout(this.readyTimer);
        if (this.wantPlay) queueMicrotask(() => this.wantPlay && this.play());
      });
    });

    effect(() => {
      const want = this.playing();
      const v = soundVolume();
      untracked(() => this.steer(want, v));
    });

    // a aba que fecha (ou some) guarda onde a música estava
    const hide = () => this.tell();
    window.addEventListener('pagehide', hide);
    document.addEventListener('visibilitychange', hide);

    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('pagehide', hide);
      document.removeEventListener('visibilitychange', hide);
      this.tell();
      clearInterval(this.fader);
      clearTimeout(this.waitTimer);
      clearTimeout(this.readyTimer);
      clearTimeout(this.skipTimer);
      this.bridge?.destroy();
      this.sound()?.nativeElement.pause();
    });
  }

  /**
   * O clique de "Tocar a música", depois de o navegador segurar o som: o arquivo toca no clique; o player de fora,
   * que ficou calado, dá lugar a um novo (agora com o clique na página, o navegador deixa), do ponto em que parou.
   */
  retry(): void {
    // só com o som segurado (o clique no botão também é um clique na página: os dois chegam aqui, e um basta)
    if (!this.held || !this.wantPlay || this.playingNow || this.gaveUp) return;
    this.setHeld(false);
    if (this.source().kind === 'file') this.play();
    else this.reload();
  }

  /** Um player novo do mesmo link, do ponto em que parou. */
  private reload(): void {
    this.generation.update((g) => g + 1);
  }

  /**
   * O arquivo carregou: volta para onde parou (uma vez só) e, se era para estar tocando e o pedido chegou antes de
   * o `<audio>` existir (o primeiro, ou o de um link trocado), toca agora.
   */
  protected fileReady(): void {
    const audio = this.sound()?.nativeElement;
    if (!audio) return;
    if (this.here.t > 0 && audio.currentTime < 1 && (!audio.duration || this.here.t < audio.duration - 1)) audio.currentTime = this.here.t;
    if (this.wantPlay && audio.paused) this.play();
  }

  /** O tempo do arquivo andou. */
  protected fileTime(): void {
    const audio = this.sound()?.nativeElement;
    if (audio && !audio.paused) this.onReport({ time: audio.currentTime });
  }

  private steer(want: boolean, volume: number): void {
    const was = this.wantPlay;
    this.wantPlay = want;
    if (want && !was) {
      // a que não tocou ganha outra chance quando a música volta a ser pedida (o estudo seguinte, o continuar): um
      // player novo, do ponto em que parou
      if (this.gaveUp) {
        this.gaveUp = false;
        this.reloadsLeft = 1;
        this.skipped = 0;
        this.reload();
      } else this.play();
    } else if (want) this.fadeTo(volume);
    else if (was) {
      // sem pedido, nada de "Tocar a música" (nem a espera dele, nem a do player)
      clearTimeout(this.waitTimer);
      clearTimeout(this.readyTimer);
      this.setHeld(false);
      this.fadeTo(0, () => {
        this.send({ do: 'pause' });
        this.tell();
      });
    }
  }

  private play(): void {
    // o erro que chegou com ela parada (o player que abriu na pausa) vale agora
    const pending = this.pendingError;
    this.pendingError = null;
    if (pending) {
      this.onError(pending);
      return;
    }
    if (this.gaveUp) return;
    this.apply(this.level);
    this.send({ do: 'play' });
    this.fadeTo(soundVolume());
    // já tocando (a volta logo depois de pausar, antes de o esmaecer mandar parar): o player não avisa nada de novo
    if (this.playingNow) return;
    if (this.bridge && !this.bridge.isReady) this.waitReady();
    else this.watch();
  }

  /** O player ainda não respondeu: espera; sem resposta, um player novo e, de novo, ele não toca. */
  private waitReady(): void {
    clearTimeout(this.readyTimer);
    this.readyTimer = window.setTimeout(() => {
      if (!this.wantPlay || this.bridge?.isReady !== false || this.gaveUp) return;
      if (this.reloadsLeft > 0) {
        this.reloadsLeft--;
        this.reload();
      } else this.fail({ kind: 'sem-resposta' });
    }, READY_MS);
  }

  /**
   * Espera o tempo andar, no relógio `slot`; carregando (o player disse que está enchendo), espera mais, até
   * `LOADING_MS`. Calado depois disso: `then`.
   */
  private awaitSound(slot: 'waitTimer' | 'skipTimer', first: number, then: () => void): void {
    clearTimeout(this[slot]);
    const from = Date.now();
    const check = () => {
      if (!this.wantPlay || this.playingNow || this.gaveUp) return;
      if (this.state === 'waiting' && Date.now() - from < LOADING_MS) this[slot] = window.setTimeout(check, BLOCKED_MS);
      else then();
    };
    this[slot] = window.setTimeout(check, first);
  }

  /** O pedido de tocar chegou ao player: se o tempo não andar, o navegador segurou o som. */
  private watch(): void {
    this.awaitSound('waitTimer', BLOCKED_MS, () => this.setHeld(true));
  }

  private setHeld(held: boolean): void {
    if (held === this.held) return;
    this.held = held;
    this.blocked.emit(held);
  }

  private setLive(live: boolean): void {
    if (live === this.playingNow) return;
    this.playingNow = live;
    this.live.emit(live);
  }

  /** Tocou de verdade: some o "Tocar a música", e a playlist que pulava vídeos voltou a tocar. */
  private heardNow(): void {
    this.heard = true;
    // tocou depois de desistir (a playlist seguiu sozinha): volta a valer, e um erro novo é um erro novo
    this.gaveUp = false;
    // tocou: um erro mais tarde é outro, e ganha de novo um player novo antes do recado
    this.reloadsLeft = 1;
    this.setLive(true);
    this.setHeld(false);
    this.skipped = 0;
    this.tryAt = -1;
    clearTimeout(this.waitTimer);
    clearTimeout(this.readyTimer);
    clearTimeout(this.skipTimer);
  }

  /** Não tocou: diz uma vez por link. */
  private fail(t: MusicTrouble): void {
    clearTimeout(this.waitTimer);
    clearTimeout(this.readyTimer);
    clearTimeout(this.skipTimer);
    this.setHeld(false);
    this.setLive(false);
    if (this.gaveUp) return;
    this.gaveUp = true;
    this.failed.emit(t);
  }

  private placeOf(id: string | null): TrackPlace | null {
    return id ? (this.tracks.tracks().find((t) => t.id === id)?.place ?? null) : null;
  }

  /** Guarda onde a música está, se andou desde a última vez. */
  private tell(): void {
    this.toldAt = Date.now();
    if (!this.dirty) return;
    this.dirty = false;
    if (this.hereOf) this.tracks.setPlace(this.hereOf, { ...this.here });
  }

  /** O que o player conta de onde está: o vídeo da playlist (a troca guarda na hora) e o segundo (de minuto em minuto). */
  private track(r: EmbedReport): void {
    const s = this.source();
    if (s.kind === 'vimeo') return;
    const list = s.kind === 'youtube' && !!s.list;
    // só tocando: o que o player conta ao abrir (antes do play) não apaga onde ela tinha parado
    const changed = list && this.heard && r.video !== undefined && r.video !== this.here.video;
    if (changed) {
      this.here = { video: r.video!, index: r.index ?? this.here.index, t: 0 };
      this.dirty = true;
    } else if (list && this.heard && r.index !== undefined && r.index !== this.here.index) {
      this.here = { ...this.here, index: r.index };
      this.dirty = true;
    }
    // o segundo só conta tocando (o eco do começo, antes do play, não apaga onde parou)
    if (r.time !== undefined && r.time > 0 && this.heard && Math.abs(r.time - this.here.t) >= 1) {
      this.here = { ...this.here, t: r.time };
      this.dirty = true;
    }
    if (r.count !== undefined) this.count = r.count;
    if (changed || Date.now() - this.toldAt >= PLACE_EVERY_MS) this.tell();
  }

  private send(c: EmbedCommand): void {
    // parar é parar: até o player contar outra coisa, não está tocando
    if (c.do === 'pause') this.setLive(false);
    const audio = this.sound()?.nativeElement;
    if (audio) {
      if (c.do === 'play') audio.play().catch(() => this.wantPlay && !this.gaveUp && audio.paused && this.setHeld(true));
      else if (c.do === 'pause') audio.pause();
      else if (c.do === 'volume') audio.volume = Math.min(1, Math.max(0, c.v));
      else if (c.do === 'seek') audio.currentTime = c.t;
      return;
    }
    this.bridge?.send(c);
  }

  private apply(v: number): void {
    this.level = v;
    this.send({ do: 'volume', v });
  }

  /** Leva o volume até `target` em 1,5 s (ou menos, se já estiver perto). */
  private fadeTo(target: number, then?: () => void): void {
    clearInterval(this.fader);
    const step = Math.max(0.02, 1 / (FADE_MS / FADE_STEP_MS));
    /** Um passo; true quando chegou (e aí o `then` roda, uma vez só). */
    const tick = (): boolean => {
      const diff = target - this.level;
      if (Math.abs(diff) <= step) {
        clearInterval(this.fader);
        this.apply(target);
        then?.();
        return true;
      }
      this.apply(this.level + Math.sign(diff) * step);
      return false;
    };
    if (!tick()) this.fader = window.setInterval(tick, FADE_STEP_MS);
  }

  /**
   * Um erro do player, com a música pedida. Numa playlist (ou na rádio de um vídeo), o vídeo que não toca é pulado, e a
   * lista só conta como fora do ar depois de vários seguidos; o vídeo sozinho ganha um player novo antes de desistir;
   * o arquivo, não.
   */
  private onError(r: EmbedReport): void {
    const s = this.source();
    clearTimeout(this.skipTimer);
    clearTimeout(this.waitTimer);
    this.setLive(false);
    if (s.kind === 'youtube' && s.list) {
      if (this.skipped >= MAX_SKIPS) return this.fail({ kind: 'playlist' });
      this.skipped++;
      // o seguinte ao último tentado (o índice que o player conta anda sozinho e pularia vídeos)
      const next = (this.tryAt >= 0 ? this.tryAt : this.here.index) + 1;
      this.tryAt = this.count ? next % this.count : next;
      this.send({ do: 'at', i: this.tryAt });
      this.fadeTo(soundVolume());
      this.awaitSound('skipTimer', BLOCKED_MS * 2, () => this.fail({ kind: 'playlist' }));
      return;
    }
    if (s.kind === 'file') return this.fail({ kind: 'arquivo' });
    if (this.reloadsLeft > 0) {
      this.reloadsLeft--;
      this.reload();
      return;
    }
    this.fail(troubleOf(r.code));
  }

  protected onReport(r: EmbedReport): void {
    if (r.error) {
      // com a música parada (o player que abre na pausa), o erro espera ela ser pedida
      if (!this.wantPlay) this.pendingError = r;
      else if (!this.gaveUp) this.onError(r);
      return;
    }
    if (r.ready) {
      clearTimeout(this.readyTimer);
      // o pedido de tocar esperou na fila: o volume de agora vai junto, e agora, sim, espera o som
      if (this.wantPlay) {
        this.apply(this.level);
        if (!this.playingNow && !this.gaveUp && !this.pendingError) this.watch();
      }
    }
    if (r.state) this.state = r.state;
    // o tempo andou um pouco desde o último aviso: está tocando (o player que já tocava não conta "tocando" de novo)
    const moved = r.time !== undefined && this.lastTime >= 0 && r.time > this.lastTime + 0.1 && r.time - this.lastTime < 5;
    if (r.time !== undefined) this.lastTime = r.time;
    if (r.state === 'playing') {
      this.heardNow();
      // tocou com a fase já na pausa (o player demorou): para de novo
      if (!this.wantPlay) this.send({ do: 'pause' });
    } else if (r.state === 'paused' || r.state === 'ended') this.setLive(false);
    else if (moved && this.state !== 'waiting' && this.state !== 'paused' && this.state !== 'ended') this.heardNow();
    this.track(r);
    if (r.state === 'ended' && this.wantPlay) {
      // a playlist acabou (no último vídeo) e o loop do player não voltou: volta ao primeiro; entre um vídeo e
      // outro, o player segue sozinho, e a rádio (RD…) também. O resto volta ao começo (Vimeo antigo)
      const s = this.source();
      if (isPlaylist(s)) {
        if (this.count && this.here.index >= this.count - 1) this.send({ do: 'at', i: 0 });
      } else if (!(s.kind === 'youtube' && s.list)) {
        this.send({ do: 'seek', t: 0 });
        this.send({ do: 'play' });
      }
    }
  }
}
