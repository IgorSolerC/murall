import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { LucideIconData } from 'lucide-angular';
import { ICON, IconModule } from './icons';
import { VERDICTS, VERDICT_LABEL, Verdict } from '../core/review';

export const VERDICT_ICON: Record<Verdict, LucideIconData> = {
  masterpiece: ICON.coroa,
  recomendo: ICON.joinha,
  legalzinho: ICON.sorriso,
  meh: ICON.meh,
  chato: ICON.aborrecido,
};

/**
 * O veredito sozinho, fora da etiqueta da ficha (no Nota a nota do Lado a lado e do Comparar): o mesmo
 * canhoto preto da ficha, destacado no picote. Tinta preta, a palavra em papel e o ícone na cor clara
 * do veredito; o Masterpiece com a palavra e o fio em folha de ouro; o Chato com a borda de fora
 * arrancada. Antes era um carimbo de borracha colorido, que não se parecia com nada mais do mural.
 */
@Component({
  selector: 'app-verdict-stamp',
  imports: [IconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.big]': 'size() === "big"', role: 'img', '[attr.aria-label]': '"Veredito: " + label()' },
  template: `
    <span
      class="canhoto"
      [class.gold]="value() === 'masterpiece'"
      [class.tarja-rasgada]="value() === 'chato'"
      [class.rasgo-direita]="value() === 'chato'"
      [style.--v]="'var(--verdict-' + value() + '-lit)'"
    >
      <lucide-icon [img]="icon()" [size]="size() === 'big' ? 19 : 15" aria-hidden="true" />
      <span class="palavra" aria-hidden="true">{{ label() }}</span>
    </span>
  `,
  styles: `
    :host {
      display: inline-flex;
      /* sombra que segue o rasgo do Chato, colada no papel */
      filter: drop-shadow(0 1px 1px rgb(0 0 0 / 0.3)) drop-shadow(0 3px 4px rgb(0 0 0 / 0.16));
      rotate: -2deg;
    }
    .canhoto {
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 32px;
      padding: 0 12px 0 11px;
      border-radius: 3px;
      background: var(--ink);
      color: var(--paper);
      font-family: var(--f-label);
      font-weight: 800;
      font-size: 0.84rem;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      line-height: 1;
      white-space: nowrap;
    }
    :host(.big) .canhoto {
      gap: 8px;
      height: 42px;
      padding: 0 16px 0 14px;
      font-size: 1.02rem;
      letter-spacing: 0.1em;
    }
    lucide-icon {
      display: inline-flex;
      margin-top: -1px;
      color: var(--v);
    }
    /* Masterpiece: palavra e fio da moldura estampados a quente em folha de ouro */
    .gold::after {
      content: '';
      position: absolute;
      inset: 3px;
      border: 1.5px solid #d8ab48;
      border-radius: 2px;
      pointer-events: none;
    }
    .gold .palavra {
      background: var(--foil-gold-word);
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
    }
    /* Chato: a borda de fora arrancada (o material vem de .tarja-rasgada, no styles.scss) */
    .canhoto.tarja-rasgada {
      --rasgo-w: 11px;
      background: transparent;
      color: var(--paper);
      padding-right: 18px;
      border-radius: 3px 0 0 3px;
    }
    :host(.big) .canhoto.tarja-rasgada {
      --rasgo-w: 14px;
      padding-right: 24px;
    }
  `,
})
export class VerdictStamp {
  readonly value = input.required<Verdict>();
  readonly size = input<'card' | 'big'>('card');
  protected readonly icon = computed(() => VERDICT_ICON[this.value()]);
  protected readonly label = computed(() => VERDICT_LABEL[this.value()]);
}

let uid = 0;

/**
 * O veredito da análise: os cinco à mostra, do melhor ao pior, cada um com o desenho na cor dele (o dono, 22/dez: "todas
 * as análises ficaram sem veredito, pois ninguém achou o botão"). O escolhido vira o canhoto da ficha: tinta preta, a
 * palavra em papel e o ícone na cor clara; o Masterpiece com a palavra e o fio em folha de ouro.
 */
@Component({
  selector: 'app-verdict-picker',
  imports: [IconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="cabeca">
      <h3 class="titulo" [id]="name + '-t'">E o veredito?</h3>
      @if (value()) {
        <button type="button" class="tirar" (click)="value.set(null)">Tirar</button>
      }
    </div>
    <div class="opts" role="radiogroup" [attr.aria-labelledby]="name + '-t'">
      @for (v of options; track v) {
        <label class="opcao">
          <input type="radio" [name]="name" [value]="v" [checked]="value() === v" (change)="value.set(v)" />
          <span
            class="canhoto"
            [class.solto]="value() !== v"
            [class.colado]="value() === v"
            [class.gold]="v === 'masterpiece'"
            [class.tarja-rasgada]="value() === v && v === 'chato'"
            [class.rasgo-direita]="value() === v && v === 'chato'"
            [style.--v]="'var(--verdict-' + v + ')'"
            [style.--v-lit]="'var(--verdict-' + v + '-lit)'"
          >
            <lucide-icon [img]="icons[v]" [size]="22" aria-hidden="true" />
            <span class="palavra">{{ labels[v] }}</span>
          </span>
        </label>
      }
    </div>
  `,
  styles: `
    @use 'botoes-do-pe' as pe;
    @use 'mao-limpa' as limpa;

    :host {
      display: block;
    }
    .cabeca {
      display: flex;
      align-items: center;
      gap: 6px;
      /* o Tirar aparece sem empurrar nada */
      height: 1.2rem;
      margin: 0 0 10px;
    }
    .titulo {
      margin: 0;
      font: 800 0.95rem/1.2 var(--f-label);
      letter-spacing: 0.07em;
      text-transform: uppercase;
      color: var(--ink);
    }
    .tirar {
      @include pe.botao;
      @include pe.quieto;
      position: relative;
      min-height: 30px;
      padding: 0 8px;
    }
    /* o alvo do dedo, sem crescer a linha */
    .tirar::after {
      content: '';
      position: absolute;
      inset: -7px 0;
    }
    /* os cinco do mesmo tamanho numa fileira; onde não cabem, três e dois, enchendo a largura */
    .opts {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .opcao {
      flex: 1 1 5.9rem;
      display: grid;
      place-items: stretch;
    }
    .canhoto {
      position: relative;
      min-height: 66px;
      padding: 8px 6px;
    }
    .solto {
      @include limpa.opcao-solta;
    }
    .canhoto,
    .canhoto.solto {
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6px;
    }
    .canhoto lucide-icon {
      display: inline-flex;
    }
    .solto lucide-icon {
      color: var(--v);
    }
    .canhoto.colado {
      --cola: -1.5deg;
      border-radius: 4px;
      background: var(--ink);
      color: var(--paper);
      font: 800 0.88rem/1.15 var(--f-label);
      letter-spacing: 0.07em;
      text-transform: uppercase;
      box-shadow: 0 2px 3px rgb(0 0 0 / 0.3);
    }
    .canhoto.colado lucide-icon {
      color: var(--v-lit);
    }
    /* Chato: o canhoto colado com a borda de fora arrancada, como o da ficha */
    .canhoto.colado.tarja-rasgada {
      --rasgo-w: 11px;
      background: transparent;
      color: var(--paper);
      padding-right: 14px;
      box-shadow: none;
      filter: drop-shadow(0 2px 2px rgb(0 0 0 / 0.3));
    }
    /* Masterpiece: palavra e fio da moldura estampados a quente em folha de ouro */
    .canhoto.colado.gold::after {
      content: '';
      position: absolute;
      inset: 3px;
      border: 1.5px solid #d8ab48;
      border-radius: 2px;
      pointer-events: none;
    }
    .canhoto.colado.gold .palavra {
      background: var(--foil-gold-word);
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
    }
    /* na leitura escura, os desenhos soltos vão na cor clara, e o canhoto colado mantém o adesivo preto com tinta clara e
       ouro */
    :host-context(.leitura-escura) .solto lucide-icon {
      color: var(--v-lit);
    }
    :host-context(.leitura-escura) .canhoto.colado {
      --ink: #151515;
      --paper: #f7f4ec;
      box-shadow:
        inset 0 0 0 1px rgb(255 255 255 / 0.16),
        0 2px 3px rgb(0 0 0 / 0.45);
    }
    :host-context(.leitura-escura) .canhoto.colado.tarja-rasgada {
      box-shadow: none;
    }
  `,
})
export class VerdictPicker {
  readonly value = model<Verdict | null>(null);
  protected readonly options = VERDICTS;
  protected readonly labels = VERDICT_LABEL;
  protected readonly icons = VERDICT_ICON;
  protected readonly name = `veredito-${++uid}`;
}
