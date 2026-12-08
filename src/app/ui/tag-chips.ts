import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { plural } from '../core/text';

/** Quantas tags ficam à mão; as outras aparecem no "+N". */
const MAX_SHORTCUTS = 10;

/** Quanto o dedo segura parado numa tag para escondê-la (o clique direito do toque). */
const HOLD = 500;

/**
 * Uma tag do filtro: o valor que liga e desliga, como ela aparece, em quantas anotações está (na
 * escondida, quantas ela esconde), se está ligada e se está escondida (riscada).
 */
export interface TagChip {
  value: string;
  label: string;
  n: number;
  on: boolean;
  out?: boolean;
  /** A cor que o dono deu à tag no grupo dela (o hex), o pontinho antes do nome; null: sem pontinho. */
  color?: string | null;
}

let nextId = 0;

/**
 * O filtro por tags: o da ficha dos filtros do mural de anotações e do Kanban (ver `FilterCard`) e o
 * do seletor de fichas. Um toque liga ou desliga a tag (ligadas várias, vale qualquer uma delas). Cada tag é a pílula
 * da mão limpa (ui/_mao-limpa.scss, PLANO-HEADER.md), com o pontinho da cor que o dono deu a ela; a ligada fica no
 * fundo de tinta com o fio. Quantas anotações cada uma mostra vai escrito na própria pílula. Chegam na ordem em que aparecem (as mais usadas primeiro); com mais de dez, o "+N" mostra as
 * outras, e as ligadas e as escondidas ficam sempre à mão.
 *
 * O clique direito (no teclado, a tecla de menu ou Shift+F10; no dedo, segurar meio segundo) esconde
 * a tag: "todas, menos estas". A escondida fica riscada à caneta, e um toque nela a mostra de novo.
 * Quem decide o que cada gesto muda é quem usa (`toggled` e `excluded`, ver core/tag-filter.ts).
 */
@Component({
  selector: 'app-tag-chips',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (shortcuts(); as s) {
      <ul class="atalhos" aria-label="Filtrar pelas tags">
        @for (t of s.tags; track t.value) {
          <li>
            <button
              type="button"
              class="atalho"
              [class.fora]="!!t.out"
              [class.zero]="!t.on && !t.out && !t.n"
              [attr.aria-pressed]="t.on"
              [attr.aria-describedby]="hintId"
              [title]="titleOf(t)"
              (click)="onClick($event, t)"
              (contextmenu)="onMenu($event, t)"
              (keydown)="onKey()"
              (pointerdown)="onDown($event, t)"
              (pointermove)="onMove($event)"
              (pointerup)="cancelHold()"
              (pointercancel)="cancelHold()"
              (pointerleave)="cancelHold()"
            >
              @if (t.color) {
                <span class="cor-da-tag" [style.--tag-cor]="t.color" aria-hidden="true"></span>
              }
              <span class="txt">{{ t.label }}</span>
              <span class="n">{{ t.n }}</span>
              @if (t.out) {
                <span class="sr-only">, escondida</span>
              }
            </button>
          </li>
        }
        @if (s.more || all()) {
          <li>
            <button type="button" class="mais" [attr.aria-expanded]="all()" (click)="all.set(!all())">
              {{ all() ? 'Menos' : '+' + s.more }}
              @if (!all()) {
                <span class="sr-only">{{ s.more === 1 ? 'tag' : 'tags' }}</span>
              }
            </button>
          </li>
        }
      </ul>
      <p class="sr-only" [id]="hintId">Clique direito, a tecla de menu ou Shift+F10 esconde as anotações da tag; na escondida, um clique mostra de novo.</p>
    }
  `,
  styles: `
    @use 'mao-limpa' as limpa;

    :host {
      display: block;
    }

    .atalhos {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .atalho {
      @include limpa.pilula;
      border: 0;
      /* segurar o dedo esconde a tag: sem o menu nem a seleção do navegador no caminho */
      -webkit-touch-callout: none;
      user-select: none;

      &[aria-pressed='true'] {
        background: color-mix(in srgb, var(--ink) 16%, transparent);
        box-shadow: inset 0 0 0 1.5px var(--ink);
        color: var(--ink);
        font-weight: 700;
      }
      &:focus-visible {
        outline: 2.5px solid var(--ink);
        outline-offset: 2px;
      }
    }

    /* a cor que o dono deu à tag: um pontinho antes do nome */
    .cor-da-tag {
      flex: none;
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: var(--tag-cor);
      box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.18);
    }

    .n {
      font-weight: 500;
      font-size: 0.82rem;
      font-variant-numeric: tabular-nums;
      color: rgb(21 21 21 / 0.6);
    }

    /* a que, com o resto do filtro, não mostraria nada: desbotada (ainda dá para ligar) */
    .zero:not(:hover) {
      opacity: 0.5;
    }

    /* escondida: o nome riscado e a pílula desbotada */
    .fora {
      color: rgb(21 21 21 / 0.6);

      .txt {
        text-decoration: line-through 1.5px var(--ink);
      }
    }

    .mais {
      font: 600 0.88rem/1 var(--f-ui);
      font-variant-numeric: tabular-nums;
      min-height: 34px;
      padding: 0 10px;
      border: 0;
      border-radius: 999px;
      background: none;
      color: var(--ink);
      text-decoration: underline 1.5px rgb(21 21 21 / 0.4);
      text-underline-offset: 3px;
      white-space: nowrap;
      cursor: pointer;

      &:hover {
        background: rgb(21 21 21 / 0.07);
      }
      &:focus-visible {
        outline: 2.5px solid var(--ink);
        outline-offset: 1px;
      }
    }

    /* no celular, uma linha só, que corre de lado (no seletor de fichas); na ficha dos filtros, com a
       classe quebra, as etiquetas quebram a linha como no computador */
    @media (max-width: 720px) {
      :host(:not(.quebra)) .atalhos {
        flex-wrap: nowrap;
      }
      :host(:not(.quebra)) li {
        flex: none;
      }
    }
  `,
})
export class TagChips {
  /** As tags, já na ordem (as mais usadas primeiro). */
  readonly tags = input.required<readonly TagChip[]>();
  /** O clique: liga ou desliga a tag (na escondida, mostra de novo). */
  readonly toggled = output<string>();
  /** O clique direito (ou segurar o dedo): esconde a tag (na escondida, mostra de novo). */
  readonly excluded = output<string>();

  protected readonly hintId = `tags-dica-${nextId++}`;
  /** Mostrando todas as tags (o "+N" aberto). */
  protected readonly all = signal(false);

  protected readonly shortcuts = computed(() => {
    const options = this.tags();
    if (!options.length) return null;
    const shown = this.all() ? options : options.filter((o, i) => i < MAX_SHORTCUTS || o.on || o.out);
    return { tags: shown, more: options.length - shown.length };
  });

  protected titleOf(t: TagChip): string {
    if (t.out) return `Escondida: ${plural(t.n, 'anotação fora', 'anotações fora')}. Clique para mostrar de novo`;
    return `${t.on ? 'Clique para tirar do filtro' : 'Clique: só as com ' + t.label}. Botão direito: esconder ${t.label}`;
  }

  /** O último gesto foi o dedo (o menu do navegador que vem dele é o segurar, já tratado). */
  protected lastTouch = false;
  private hold: { timer: ReturnType<typeof setTimeout>; x: number; y: number } | null = null;
  /** O dedo segurou e escondeu a tag: o clique que vem quando ele sobe não liga a tag. */
  private swallow = false;

  /** Num método: no molde, um "lastTouch = false" devolveria false, e o Angular cancelaria a tecla (o Enter, o Tab). */
  protected onKey(): void {
    this.lastTouch = false;
  }

  protected onClick(e: MouseEvent, t: TagChip): void {
    if (this.swallow) {
      this.swallow = false;
      e.preventDefault();
      return;
    }
    this.toggled.emit(t.value);
  }

  protected onMenu(e: MouseEvent, t: TagChip): void {
    e.preventDefault();
    if (this.lastTouch) return;
    this.excluded.emit(t.value);
  }

  protected onDown(e: PointerEvent, t: TagChip): void {
    this.lastTouch = e.pointerType === 'touch';
    this.swallow = false;
    this.cancelHold();
    if (!this.lastTouch) return;
    this.hold = {
      x: e.clientX,
      y: e.clientY,
      timer: setTimeout(() => {
        this.hold = null;
        this.swallow = true;
        navigator.vibrate?.(12);
        this.excluded.emit(t.value);
      }, HOLD),
    };
  }

  /** O dedo andou: é rolar a fileira, não segurar. */
  protected onMove(e: PointerEvent): void {
    if (this.hold && Math.hypot(e.clientX - this.hold.x, e.clientY - this.hold.y) > 10) this.cancelHold();
  }

  protected cancelHold(): void {
    if (!this.hold) return;
    clearTimeout(this.hold.timer);
    this.hold = null;
  }
}
