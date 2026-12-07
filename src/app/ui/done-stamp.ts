import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MONTHS_SHORT, longDayFmt } from '../core/dates';


/** "7 de outubro de 2026". */
export function doneDayLong(iso: string): string {
  return longDayFmt.format(new Date(iso));
}

/** "7 de out": o dia curto, no pé da anotação maximizada (o inteiro vai no title e no leitor de tela). */
export function doneDayShort(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()} de ${MONTHS_SHORT[d.getMonth()]}`;
}

/**
 * "finalizada em 7 de outubro de 2026" (`word`: "finalizada" ou "finalizado"), ou "… para você em …" quando só quem
 * vê a finalizou, numa compartilhada (PLANO-FINALIZAR-PARA-MIM.md); vazio se não está finalizada.
 */
export function doneSaid(r: { doneAt?: string; doneMine?: string }, word: string): string {
  if (r.doneAt) return `${word} em ${doneDayLong(r.doneAt)}`;
  return r.doneMine ? `${word} para você em ${doneDayLong(r.doneMine)}` : '';
}

/**
 * A fita da anotação finalizada (PLANO-SELO-FINALIZADA.md): uma fita verde atravessada na quina de baixo da ficha,
 * a 5a do laboratório. Na ficha, o visto e FINALIZADA; na compacta (visão geral, ficha simples), fina e só com o
 * visto (a 5b). O elemento é a caixa da quina: encostado no canto de baixo da ficha, ele recorta a fita na beira do
 * papel. Nas cartolinas escuras, a fita verde-clara. Com `hit` (acabou de ser finalizada), a fita entra pela quina.
 */
@Component({
  selector: 'app-done-stamp',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-size]': 'size()',
    '[class.clara]': 'dark()',
    '[class.batendo]': 'hit()',
    role: 'img',
    '[attr.aria-label]': '"Finalizada em " + longDay()',
  },
  template: `
    <span class="fita" aria-hidden="true">
      <svg class="visto" viewBox="0 0 24 24"><path d="M4.2 12.9c1.9 1.4 3.5 3 4.9 5 2.9-5.3 6.6-9.4 10.8-12.2" /></svg>
      @if (size() === 'card') {
        <span class="nome">Finalizada</span>
      }
    </span>
  `,
  styles: `
    :host {
      --verde: var(--verde-feito);
      --sobre: #fff;
      /* o lado da caixa da quina e o quanto o meio da fita fica para dentro da quina, nos dois eixos. A caixa tem de
         caber a fita até a beira do papel (2a + grossa/√2), senão a ponta de cima sai cortada reta, quadrada */
      --w: 7.6em;
      --a: 2.95em;
      --grossa: 1.9em;
      display: block;
      position: relative;
      width: var(--w);
      height: var(--w);
      overflow: hidden;
      /* o canto arredondado da cartolina: a ponta da fita segue a curva em vez de sair quadrada da ficha */
      border-bottom-right-radius: var(--raio-cartolina, 5px);
      font-size: 16px;
      pointer-events: none;
    }
    /* na cartolina escura, a fita clara com a letra do papel escuro */
    :host(.clara) {
      --verde: var(--verde-feito-claro);
      --sobre: #10241a;
    }
    /* a compacta: a fita fina, só com o visto (a ficha é pequena) */
    :host([data-size='compact']) {
      --w: 4.6em;
      --a: 1.65em;
      --grossa: 1.4em;
      font-size: 12px;
    }
    .fita {
      position: absolute;
      left: 50%;
      top: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.36em;
      width: 20em;
      height: var(--grossa);
      margin: calc(var(--grossa) / -2) 0 0 -10em;
      /* do meio da caixa até o meio da fita, na diagonal, e deitada nela */
      translate: calc(var(--w) / 2 - var(--a)) calc(var(--w) / 2 - var(--a));
      rotate: -45deg;
      color: var(--sobre);
      background: var(--verde);
      box-shadow: 0 2px 4px -1px rgb(0 0 0 / 0.32);
    }
    .visto {
      flex: none;
      width: 1.05em;
      height: 1.05em;
      overflow: visible;
    }
    .visto path {
      fill: none;
      stroke: currentColor;
      stroke-width: 3.6;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    /* na compacta, o visto em pé (a fita está deitada) */
    :host([data-size='compact']) .visto {
      width: 0.95em;
      height: 0.95em;
      rotate: 45deg;
    }
    .nome {
      padding-top: 0.1em;
      font: 800 0.72em/1 var(--f-label);
      letter-spacing: 0.12em;
      text-transform: uppercase;
      white-space: nowrap;
    }

    /* Acabou de ser finalizada: a fita entra pela quina e assenta (o "para dentro" da fita, deitada, é a quina) */
    :host(.batendo) .fita {
      animation: entra 560ms cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    @keyframes entra {
      from {
        transform: translateY(calc(var(--w) * 0.75));
      }
    }
    @media (prefers-reduced-motion: reduce) {
      :host(.batendo) .fita {
        animation: none;
      }
    }
  `,
})
export class DoneStamp {
  /** Quando foi finalizada (ISO). */
  readonly at = input.required<string>();
  /** O tamanho: a fita da ficha ou a fina da compacta. */
  readonly size = input<'card' | 'compact'>('card');
  /** Na cartolina escura: a fita clara. */
  readonly dark = input(false);
  /** Acabou de ser finalizada: a fita entra. */
  readonly hit = input(false);

  protected readonly longDay = computed(() => doneDayLong(this.at()));
}
