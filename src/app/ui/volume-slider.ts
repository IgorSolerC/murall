import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { VolumeChannel } from '../core/volume';

/**
 * O alto-falante a tinta: a caixa cheia e as ondas a pena. O desenho inteiro (caixa e ondas) fica no meio do quadro,
 * e as ondas não somem: no baixo, a de fora fica clarinha; calado, um X no lugar delas. Assim ele não pula de lado
 * quando o volume muda. O tamanho é o de quem o usa (`--falante`, 18px; `--falante-y`, o ajuste óptico).
 */
@Component({
  selector: 'app-falante',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg class="falante" viewBox="0 0 24 24" aria-hidden="true">
      <path
        class="caixa"
        d="M3.5 9.5L7.2 9.2L11.7 5.2C12.2 4.8 12.6 5 12.6 5.6L12.4 18.5C12.4 19.2 12 19.3 11.5 18.9L7.2 15L3.6 14.7C3.2 14.7 3.1 14.4 3.1 14L3.1 10C3.1 9.7 3.2 9.5 3.5 9.5Z"
      />
      @switch (level()) {
        @case ('mudo') {
          <path class="pena" d="M15.3 8.9L20.2 15.1M20.2 8.9L15.3 15.1" />
        }
        @default {
          <path class="pena" d="M15.3 9.1C16.9 10.9 17 13.2 15.4 15.1" />
          <path class="pena" [class.fraca]="level() === 'baixo'" d="M17.9 6.4C21 9.7 21.1 14.4 18.1 17.8" />
        }
      }
    </svg>
  `,
  styles: `
    /* o desenho fica no lugar do componente, como se fosse dele quem o usa */
    :host {
      display: contents;
    }
    .falante {
      display: block;
      overflow: visible;
      width: var(--falante, 18px);
      height: var(--falante, 18px);
      translate: 0 var(--falante-y, 0);
    }
    .caixa {
      fill: currentColor;
      stroke: currentColor;
      stroke-width: 0.9;
      stroke-linejoin: round;
    }
    .pena {
      fill: none;
      stroke: currentColor;
      stroke-width: 2.2;
      stroke-linecap: round;
      stroke-linejoin: round;
      transition: opacity var(--t-ui) var(--ease-ui);
    }
    .pena.fraca {
      opacity: 0.25;
    }
  `,
})
export class Falante {
  /** Calado (um X), baixo (a onda de fora clarinha) ou alto. */
  readonly level = input<'mudo' | 'baixo' | 'alto'>('alto');
}

/** O desenho do alto-falante para um volume de 0 a 1. */
export function speakerLevel(v: number): 'mudo' | 'baixo' | 'alto' {
  return v === 0 ? 'mudo' : v < 0.5 ? 'baixo' : 'alto';
}

/**
 * A barra de volume de tinta: o alto-falante que cala (e volta ao volume de antes) e a barra de arrastar, de um canal de
 * core/volume.ts. É a linha da tira de volume dos widgets (ui/volume-knob.ts) e a da parte Música da folha do Pomodoro
 * (ui/pomodoro-sheet.ts). Fica no lugar do componente (`display: contents`): quem a usa põe onde quiser a linha.
 */
@Component({
  selector: 'app-volume-slider',
  imports: [Falante],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="linha">
      <button type="button" class="calar" [attr.aria-label]="muted() ? 'Voltar o som' : 'Calar'" [attr.aria-pressed]="muted()" (click)="channel().toggleMute()">
        <app-falante [level]="level()" />
      </button>
      <input
        class="nivel"
        type="range"
        min="0"
        max="100"
        step="1"
        [value]="percent()"
        [style.--p]="percent() / 100"
        [attr.aria-label]="label()"
        [attr.aria-valuetext]="percent() + '%'"
        (input)="channel().set(+$any($event.target).value / 100)"
        (change)="channel().settle()"
      />
    </span>
  `,
  styles: `
    :host {
      display: contents;
    }
    .linha {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: center;
      gap: 10px;
    }
    .calar {
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      padding: 0;
      border: 2px solid #151515;
      border-radius: 50%;
      background: transparent;
      color: #151515;
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;
      transition:
        background var(--t-ui) var(--ease-ui),
        color var(--t-ui) var(--ease-ui);
    }
    .calar:hover,
    .calar[aria-pressed='true'] {
      background: #151515;
      color: #fbfaf6;
    }
    .calar:focus-visible {
      outline: 3px solid var(--hi);
      outline-offset: 2px;
    }

    /* a barra: o mesmo risco de tinta da barra de arrastar da faixa */
    .nivel {
      appearance: none;
      -webkit-appearance: none;
      display: block;
      width: 100%;
      height: 28px;
      margin: 0;
      padding: 0;
      background: transparent;
      color: #151515;
      cursor: pointer;
    }
    .nivel::-webkit-slider-runnable-track {
      height: 4px;
      border-radius: 2px;
      background: linear-gradient(to right, #151515 calc(var(--p) * 100%), rgb(21 21 21 / 0.2) 0);
    }
    .nivel::-moz-range-track {
      height: 4px;
      border-radius: 2px;
      background: rgb(21 21 21 / 0.2);
    }
    .nivel::-moz-range-progress {
      height: 4px;
      border-radius: 2px;
      background: #151515;
    }
    .nivel::-webkit-slider-thumb {
      -webkit-appearance: none;
      width: 16px;
      height: 16px;
      margin-top: -6px;
      border: 0;
      border-radius: 50%;
      background: #151515;
      transition: scale var(--t-ui) var(--ease-ui);
    }
    .nivel::-moz-range-thumb {
      width: 16px;
      height: 16px;
      border: 0;
      border-radius: 50%;
      background: #151515;
      transition: scale var(--t-ui) var(--ease-ui);
    }
    .nivel:hover::-webkit-slider-thumb,
    .nivel:active::-webkit-slider-thumb {
      scale: 1.2;
    }
    .nivel:hover::-moz-range-thumb,
    .nivel:active::-moz-range-thumb {
      scale: 1.2;
    }
    .nivel:focus-visible {
      outline: 3px solid var(--hi);
      outline-offset: 2px;
      border-radius: 2px;
    }
  `,
})
export class VolumeSlider {
  /** O volume que a barra mexe (o do site, o da música do Pomodoro). */
  readonly channel = input.required<VolumeChannel>();
  /** O nome da barra para o leitor de tela. */
  readonly label = input.required<string>();
  protected readonly percent = computed(() => Math.round(this.channel().value() * 100));
  protected readonly muted = computed(() => this.channel().value() === 0);
  protected readonly level = computed(() => speakerLevel(this.channel().value()));
}
