import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';
import { WEIGHTS, WEIGHT_LABEL, Weight } from '../core/review';

let uid = 0;

/**
 * Os números de 0 a 10 de uma nota, com o peso dela. É maquinaria, da mão limpa (DESIGN.md, "The two hands"; o dono,
 * 15/dez: "use a nova linguagem de design"): números em Barlow, quietos, e a escolhida na lavagem de tinta, como um
 * segmento (`mao-limpa.segmento`); o peso fora do normal também, reto e sem sombra. O pincel fica no boletim lido.
 */
@Component({
  selector: 'app-score-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.off]': 'weight() === "nao-tem"' },
  template: `
    <fieldset>
      <legend>
        <span class="label rotulo">{{ label() }}</span>
        @if (weight(); as w) {
          <span class="peso">
          <select
            class="weight"
            [class]="w"
            [value]="w"
            [attr.aria-label]="'Peso de ' + label() + ' na média'"
            (change)="weightChange.emit($any($event.target).value)"
          >
            @for (opt of weights; track opt) {
              <option [value]="opt" [selected]="opt === w">{{ opt === 'normal' ? 'Peso normal' : weightLabels[opt] }}</option>
            }
          </select>
          </span>
        }
      </legend>
      <div class="nums" [attr.hidden]="weight() === 'nao-tem' ? '' : null">
        @for (n of numbers; track n) {
          <label class="num" [class.on]="value() === n">
            <input
              type="radio"
              [name]="name"
              [value]="n"
              [checked]="value() === n"
              [attr.aria-label]="n + ' de 10'"
              (change)="value.set(n)"
            />
            <span aria-hidden="true">{{ n }}</span>
          </label>
        }
      </div>
    </fieldset>
  `,
  styles: `
    @use 'a11y';

    :host {
      display: block;
    }
    fieldset {
      margin: 0;
      padding: 0;
      border: 0;
      min-width: 0;
    }
    legend {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      min-height: 30px;
      padding: 0;
      margin-bottom: 2px;
    }
    .label {
      margin: 0;
    }
    /* Peso da categoria: no normal, só um lembrete quieto à direita do nome, que não disputa com as notas. Mexeu no
       peso, ele fica na lavagem de tinta da escolha (a mão limpa: reto, sem papel colado nem sombra). */
    /* a setinha é um risco na cor da tinta (no escuro, creme), num ::after do invólucro: o select não tem ::after */
    .peso {
      position: relative;
      display: inline-flex;
      margin-left: auto;
      color: color-mix(in srgb, var(--ink) 70%, transparent);
      transition: color var(--t-ui) var(--ease-ui);
    }
    .peso::after {
      content: '';
      position: absolute;
      top: 50%;
      right: 9px;
      width: 9px;
      height: 6px;
      translate: 0 -50%;
      background: currentColor;
      mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%23000' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")
        center / contain no-repeat;
      pointer-events: none;
    }
    .peso:has(.weight:hover) {
      color: var(--ink);
    }
    .weight {
      /* do tamanho do que está escrito: a setinha logo depois do "Peso normal", não na ponta do mais comprido */
      field-sizing: content;
      height: 30px;
      padding: 0 24px 0 9px;
      border: 0;
      border-radius: 8px;
      appearance: none;
      background: transparent;
      color: inherit;
      font: 700 0.82rem/1 var(--f-label);
      letter-spacing: 0.07em;
      text-transform: uppercase;
      cursor: pointer;
      transition:
        background-color var(--t-ui) var(--ease-ui),
        color var(--t-ui) var(--ease-ui);
    }
    .weight:hover {
      background-color: color-mix(in srgb, var(--ink) 9%, transparent);
    }
    .weight option {
      background: var(--paper);
      color: var(--ink);
    }
    .weight:focus-visible {
      outline: 2.5px solid var(--focus);
      outline-offset: 1px;
    }
    .weight.relevante,
    .weight.pouco,
    .weight.nao-tem {
      background-color: color-mix(in srgb, var(--ink) 14%, transparent);
    }
    .peso:has(.relevante, .pouco, .nao-tem) {
      color: var(--ink);
    }
    /* categoria que o jogo não tem: some a fileira de números */
    :host(.off) .nums {
      display: none;
    }
    :host(.off) .label {
      opacity: 0.55;
      text-decoration: line-through 2px;
    }
    .nums {
      display: grid;
      grid-template-columns: repeat(11, minmax(0, 1fr));
      gap: 2px;
    }
    .num {
      position: relative;
      display: grid;
      place-items: center;
      height: 40px;
      border-radius: 8px;
      cursor: pointer;
      font: 500 1rem/1 var(--f-ui);
      font-variant-numeric: tabular-nums;
      /* 44 números pesavam como ruído: os não escolhidos ficam em tinta mais rala */
      color: color-mix(in srgb, var(--ink) 62%, transparent);
      transition:
        background-color var(--t-ui) var(--ease-ui),
        color var(--t-ui) var(--ease-ui);
    }
    .num:hover {
      color: var(--ink);
      background: color-mix(in srgb, var(--ink) 8%, transparent);
    }
    .num:has(input:focus-visible) {
      outline: 2.5px solid var(--focus);
      outline-offset: 1px;
    }
    input {
      @include a11y.radio-escondido;
    }
    /* a escolhida: a lavagem de tinta de toda escolha da mão limpa, com o número cheio */
    .on,
    .on:hover {
      background: color-mix(in srgb, var(--ink) 14%, transparent);
      color: var(--ink);
      font-weight: 700;
    }
    @media (max-width: 420px) {
      .num {
        height: 40px;
        font-size: 0.95rem;
      }
    }
    @media (pointer: coarse) {
      .weight {
        min-height: 36px;
      }
      /* no dedo, a nota tem 44px de alto (a largura é a da linha: os números se encostam, sem vão para errar) */
      .num {
        height: 44px;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .num,
      .weight {
        transition: none;
      }
    }
  `,
})
export class ScorePicker {
  readonly label = input.required<string>();
  /** Peso da categoria na média; null esconde o seletor. */
  readonly weight = input<Weight | null>(null);
  readonly weightChange = output<Weight>();
  protected readonly weights = WEIGHTS;
  protected readonly weightLabels = WEIGHT_LABEL;
  readonly value = model<number | null>(null);

  protected readonly numbers = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  protected readonly name = `nota-${++uid}`;
}
