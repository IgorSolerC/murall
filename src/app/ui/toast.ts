import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injectable, afterNextRender, computed, effect, inject, signal, viewChild } from '@angular/core';

export interface ToastMsg {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
  /** Um segundo botão, depois do primeiro ("Ver · Desfazer"). */
  also?: { label: string; run: () => void };
}

/**
 * Um trabalho longo andando (a fila de imagens da galeria): o bilhete de andamento fica enquanto ele anda, com a
 * régua de fita-crepe do quanto já foi, a linha de como está ("120 chegaram · faltam 213") e o botão de parar.
 */
export interface ToastProgress {
  /** "Trazendo 333 imagens". */
  title: string;
  /** "120 chegaram · faltam 213". */
  line: string;
  done: number;
  /** Zero: não se sabe quanto falta (a fita anda de um lado para o outro). */
  total: number;
  stop?: { label: string; run: () => void };
  /** Um trabalho que ninguém pediu (a sincronização): o botão dele, o Esconder, não chama a atenção. */
  quiet?: boolean;
}

/** Um trabalho longo no bilhete de andamento: quem o faz diz como está e quando acabou. */
export interface WorkHandle {
  set(p: ToastProgress): void;
  end(): void;
}

/** Quando um trabalho que ninguém pediu aparece: só o grande, e só depois de um instante (PLANO-GRANDES-VOLUMES.md, G3). */
export const QUIET_MIN = 25;
export const QUIET_AFTER = 700;
/** Aparecendo, fica ao menos isto: um bilhete que pisca é ruído. */
export const QUIET_STAY = 1_200;

/**
 * Um trabalho que acontece sozinho (as anotações que chegam, as imagens que sobem): o pequeno e o rápido não mostram
 * nada; o grande que demora aparece no bilhete de andamento, com o Esconder (até o próximo trabalho).
 */
export class QuietWork {
  private readonly handle: WorkHandle;
  private last: ToastProgress | null = null;
  private shownAt = 0;
  private hidden = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private leaving: ReturnType<typeof setTimeout> | undefined;

  constructor(
    toasts: Toasts,
    private readonly cfg: { min?: number; after?: number } = {},
  ) {
    this.handle = toasts.work();
  }

  update(p: Omit<ToastProgress, 'stop' | 'quiet'>): void {
    const fresh = !this.last;
    this.last = p;
    if (this.leaving !== undefined) {
      // o de antes ainda estava à mostra: este continua no lugar dele
      clearTimeout(this.leaving);
      this.leaving = undefined;
    } else if (fresh) {
      this.hidden = false;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => {
        this.timer = undefined;
        this.paint();
      }, this.cfg.after ?? QUIET_AFTER);
    }
    this.paint();
  }

  end(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    const p = this.last;
    this.last = null;
    const left = this.shownAt && !this.hidden ? QUIET_STAY - (Date.now() - this.shownAt) : 0;
    const go = () => {
      this.leaving = undefined;
      this.shownAt = 0;
      this.handle.end();
    };
    if (left <= 0 || !p) return go();
    if (p.total) {
      this.handle.set({
        ...p,
        done: p.total,
        quiet: true,
        stop: {
          label: 'Esconder',
          run: () => {
            clearTimeout(this.leaving);
            this.hidden = true;
            go();
          },
        },
      });
    }
    clearTimeout(this.leaving);
    this.leaving = setTimeout(go, left);
  }

  dispose(): void {
    clearTimeout(this.timer);
    clearTimeout(this.leaving);
    this.timer = undefined;
    this.leaving = undefined;
    this.last = null;
    this.shownAt = 0;
    this.handle.end();
  }

  private paint(): void {
    const p = this.last;
    // (ainda no instante de espera, ou escondido pela pessoa)
    if (!p || this.hidden || this.timer !== undefined) return;
    if (p.total && p.total < (this.cfg.min ?? QUIET_MIN)) {
      if (this.shownAt) this.handle.end();
      this.shownAt = 0;
      return;
    }
    // já no fim: aparecer agora seria só piscar (se ele crescer depois, aparece)
    if (!this.shownAt && p.total && p.done >= p.total * 0.9) return;
    this.shownAt ||= Date.now();
    this.handle.set({
      ...p,
      quiet: true,
      stop: {
        label: 'Esconder',
        run: () => {
          this.hidden = true;
          this.handle.end();
        },
      },
    });
  }
}

@Injectable({ providedIn: 'root' })
export class Toasts {
  readonly current = signal<ToastMsg | null>(null);
  /**
   * O que está andando agora: as linhas do bilhete de andamento, na ordem em que começaram. Cada uma fica até quem a
   * pôs tirar. Os avisos de sempre aparecem por cima, sem tirá-lo do lugar.
   */
  readonly works = signal<readonly (ToastProgress & { id: number })[]>([]);
  /** O primeiro deles (null: nada andando). */
  readonly progress = computed<ToastProgress | null>(() => this.works()[0] ?? null);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private seq = 0;

  show(text: string, action?: ToastMsg['action'], ms = 5200, also?: ToastMsg['also']): void {
    clearTimeout(this.timer);
    this.current.set({ id: ++this.seq, text, action, ...(also ? { also } : {}) });
    this.timer = setTimeout(() => this.current.set(null), ms);
  }

  /** Um trabalho longo: a linha dele aparece no primeiro `set` e sai no `end` (que pode vir de novo depois). */
  work(): WorkHandle {
    const id = ++this.seq;
    return {
      set: (p) => this.works.update((list) => (list.some((w) => w.id === id) ? list.map((w) => (w.id === id ? { ...p, id } : w)) : [...list, { ...p, id }])),
      end: () => this.works().some((w) => w.id === id) && this.works.update((list) => list.filter((w) => w.id !== id)),
    };
  }

  dismiss(): void {
    clearTimeout(this.timer);
    this.current.set(null);
  }

  /** Com o mouse em cima ou o foco no Desfazer, o bilhete espera: ninguém perde o botão no meio do caminho. */
  hold(): void {
    clearTimeout(this.timer);
  }

  /**
   * Copia o texto para a área de transferência e diz no bilhete se deu certo (`done`) ou não
   * (`failed`: o navegador não deixou; o bilhete costuma trazer o próprio texto, para copiar à mão).
   */
  async copy(text: string, done: string, failed: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.show(done);
    } catch {
      this.show(failed);
    }
  }

  /** Saiu de cima: ainda dá um tempinho para ler antes de sumir. */
  release(ms = 3000): void {
    if (!this.current()) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.current.set(null), ms);
  }
}

/** Aviso num bilhete de bloquinho, destacado no serrilhado. */
@Component({
  selector: 'app-toast',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div #live class="live" role="status" aria-live="polite" popover="manual">
      <div class="pilha">
      @if (toasts.current(); as t) {
        <div
          class="bilhete"
          (mouseenter)="toasts.hold()"
          (mouseleave)="onLeave($event)"
          (focusin)="toasts.hold()"
          (focusout)="onBlur($event)"
        >
          <p>{{ t.text }}</p>
          @if (t.action; as a) {
            <button type="button" (click)="toasts.dismiss(); a.run()">{{ a.label }}</button>
          }
          @if (t.also; as b) {
            <button type="button" class="tambem" (click)="toasts.dismiss(); b.run()">{{ b.label }}</button>
          }
        </div>
      }
      @if (toasts.works().length) {
        <!-- o andamento muda a cada passo: fora do que o leitor de tela lê sozinho (a régua diz quando se chega nela) -->
        <div class="bilhete andamento" aria-live="off">
          <!-- o que a pessoa pediu vem antes; com mais de um, o que acontece sozinho fica numa linha só -->
          @for (p of rows(); track p.id) {
            <div class="trabalho" [class.curto]="p.quiet && rows().length > 1">
              <div class="andamento-txt">
                <p>{{ p.title }}</p>
                <div
                  class="regua"
                  role="progressbar"
                  [attr.aria-label]="p.title"
                  aria-valuemin="0"
                  [attr.aria-valuemax]="p.total || null"
                  [attr.aria-valuenow]="p.total ? p.done : null"
                  [attr.aria-valuetext]="p.line"
                >
                  <span class="fita" [class.vaivem]="!p.total" [style.width.%]="p.total ? (p.done / p.total) * 100 : null"></span>
                </div>
                <span class="linha">{{ p.line }}</span>
              </div>
              @if (p.stop; as b) {
                <button type="button" [class.quieto]="p.quiet" (click)="b.run()">{{ b.label }}</button>
              }
            </div>
          }
        </div>
      }
      </div>
    </div>
  `,
  styles: `
    @use 'regua-fita' as rf;

    .live {
      position: fixed;
      left: 50%;
      bottom: calc(18px + var(--pe-do-site, env(safe-area-inset-bottom)));
      translate: -50% 0;
      z-index: 50;
      width: max-content;
      max-width: calc(100vw - 32px);
    }
    /* na camada de cima (o popover): sem o jeito de caixa que o navegador dá a ele */
    .live[popover] {
      top: auto;
      right: auto;
      height: auto;
      margin: 0;
      border: 0;
      padding: 0;
      overflow: visible;
      background: none;
      color: inherit;
    }
    /* com a tira de marcação no pé da tela, o bilhete sai por cima dela */
    :host-context(body.has-tray) .live {
      bottom: calc(96px + var(--pe-do-site, env(safe-area-inset-bottom)));
    }
    @media (max-width: 560px) {
      :host-context(body.has-tray) .live {
        bottom: calc(150px + var(--pe-do-site, env(safe-area-inset-bottom)));
      }
    }
    .bilhete {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 12px 14px 16px 18px;
      background: var(--paper);
      color: var(--ink);
      /* serrilhado do bloquinho na borda de baixo */
      -webkit-mask: conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) 50% / 12px 100%;
      mask: conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) 50% / 12px 100%;
      filter: drop-shadow(0 8px 12px rgb(0 0 0 / 0.5));
      animation: print var(--t-physical) var(--ease-physical);
    }
    /* o aviso de agora por cima do andamento, que fica embaixo, parado */
    .pilha {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
    }
    .andamento {
      flex-direction: column;
      align-items: stretch;
      gap: 12px;
      width: min(420px, calc(100vw - 32px));
    }
    .trabalho {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    /* a régua de todos acaba no mesmo lugar */
    .trabalho + .trabalho button,
    .trabalho:has(+ .trabalho) button {
      min-width: 88px;
    }
    /* o que ninguém pediu, junto de outro: só o nome e quanto falta */
    .curto p {
      font-size: 0.92rem;
    }
    .andamento .curto .regua {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    .andamento .curto .andamento-txt {
      gap: 0;
    }
    .curto .linha {
      font-weight: 600;
    }
    /* mais de um ao mesmo tempo: linhas do mesmo bilhete, com a dobra picotada entre elas */
    .trabalho + .trabalho {
      padding-top: 12px;
      border-top: 2px dashed rgb(21 21 21 / 0.28);
    }
    .andamento-txt {
      display: grid;
      flex: 1;
      gap: 6px;
      min-width: 0;
    }
    .andamento .regua {
      @include rf.regua;
      height: 14px;
      border-bottom-width: 1.5px;
    }
    .andamento .fita {
      @include rf.fita;
      inset: 2px auto 3px 0;
      transition: width 0.25s var(--ease-physical);
    }
    /* não se sabe quanto falta: um pedaço de fita que vai e volta */
    .andamento .fita.vaivem {
      width: 34%;
      transition: none;
      animation: vaivem 1.6s cubic-bezier(0.45, 0, 0.55, 1) infinite alternate;
    }
    @keyframes vaivem {
      to {
        translate: 194% 0;
      }
    }
    /* o Esconder do que ninguém pediu: está lá para quem quiser, sem pedir o clique */
    button.quieto {
      background: none;
      color: var(--ink);
      text-decoration: underline;
      text-decoration-thickness: 1.5px;
      text-underline-offset: 4px;
      padding-inline: 4px;
    }
    .linha {
      font-family: var(--f-ui);
      font-weight: 700;
      font-size: 0.92rem;
      font-variant-numeric: tabular-nums;
    }
    @media (prefers-reduced-motion: reduce) {
      .andamento .fita {
        transition: none;
      }
      .andamento .fita.vaivem {
        animation: none;
        width: 100%;
        opacity: 0.55;
      }
    }
    p {
      font-family: var(--f-label);
      font-weight: 800;
      font-size: 1.05rem;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }
    button {
      min-height: 36px;
      padding: 6px 12px;
      border: 0;
      border-radius: 3px;
      background: var(--ink);
      color: var(--hi);
      font-family: var(--f-label);
      font-weight: 800;
      font-size: 1rem;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    /* o segundo botão fica junto do primeiro: os dois são do mesmo recado */
    .tambem {
      margin-left: -8px;
    }
    @keyframes print {
      from {
        clip-path: inset(0 0 100% 0);
        translate: 0 -8px;
      }
    }
  `,
})
export class Toast {
  protected readonly toasts = inject(Toasts);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly live = viewChild.required<ElementRef<HTMLElement>>('live');
  /** Há um andamento (só o ter ou não: o passo a passo dele não sobe o bilhete de novo a cada imagem). */
  protected readonly rows = computed(() => [...this.toasts.works()].sort((a, b) => Number(!!a.quiet) - Number(!!b.quiet)));
  private readonly working = computed(() => this.toasts.works().length > 0);

  constructor() {
    // Com uma folha aberta (um <dialog> modal), o resto da página fica por baixo dela e não responde:
    // o bilhete e o Desfazer iam para trás da folha. Ele aparece dentro da folha de cima, no mesmo
    // lugar da tela (as folhas paradas não têm transform), e volta para cá quando some ou ela fecha.
    //
    // E o bilhete mora na camada de cima do navegador (um popover sempre aberto, vazio e sem tamanho
    // quando não há aviso): o que sobe para ela, como a peça ampliada num lado da leitura e o véu dela,
    // ficaria por cima de tudo o que está só na folha, o bilhete junto. A cada aviso ele sobe de novo,
    // para ficar por último, por cima do que abriu antes dele.
    const destroy = inject(DestroyRef);
    afterNextRender(() => raise(this.live().nativeElement));
    destroy.onDestroy(() => {
      const live = this.live().nativeElement;
      const home = this.host.nativeElement;
      if (live.parentElement && live.parentElement !== home) home.append(live);
    });
    effect((onCleanup) => {
      const live = this.live().nativeElement;
      const home = this.host.nativeElement;
      if (!this.toasts.current() && !this.working()) {
        if (live.parentElement !== home) {
          home.append(live);
          raise(live);
        }
        return;
      }
      // com folhas empilhadas (ex.: confirmação em cima da leitura), ao fechar a de cima o bilhete
      // desce para a folha que ainda está aberta por baixo, e só volta para cá quando todas fecharem
      let watched: HTMLDialogElement | null = null;
      const onClose = () => place();
      const place = () => {
        if (watched) {
          watched.removeEventListener('close', onClose);
          watched = null;
        }
        const sheet = topModal();
        const into = sheet ?? home;
        if (live.parentElement !== into) into.append(live);
        raise(live);
        if (sheet) {
          watched = sheet;
          sheet.addEventListener('close', onClose);
        }
      };
      place();
      onCleanup(() => {
        if (watched) watched.removeEventListener('close', onClose);
      });
    });
  }

  protected onLeave(e: MouseEvent): void {
    const el = e.currentTarget as HTMLElement;
    if (!el.contains(document.activeElement)) this.toasts.release();
  }

  protected onBlur(e: FocusEvent): void {
    const el = e.currentTarget as HTMLElement;
    const next = e.relatedTarget as Node | null;
    if ((!next || !el.contains(next)) && !el.matches(':hover')) this.toasts.release();
  }
}

/** Põe o bilhete por último na camada de cima (sair do lugar no DOM o tira de lá). */
function raise(live: HTMLElement): void {
  if (typeof live.showPopover !== 'function' || !live.isConnected) return;
  try {
    if (live.matches(':popover-open')) live.hidePopover();
    live.showPopover();
  } catch {
    // (um navegador sem popover fica com o z-index de sempre)
  }
}

/** O diálogo modal aberto por cima de todos, se houver. */
function topModal(): HTMLDialogElement | null {
  const open = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].filter((d) => {
    try {
      return d.matches(':modal');
    } catch {
      return false;
    }
  });
  return open.at(-1) ?? null;
}
