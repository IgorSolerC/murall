import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';
import { WEIGHTS, WEIGHT_LABEL, Weight } from '../core/review';

let uid = 0;

/**
 * Os números de 0 a 10 de uma nota, com o peso dela. É maquinaria, da mão limpa (DESIGN.md, "The two hands"): o nome à
 * esquerda, os números numa régua só, que se enche na cor da cartolina até a nota escolhida (em tinta cheia), e o peso,
 * quieto, à direita. As notas de uma ficha ficam uma embaixo da outra, e se comparam como barras. Quem mede é a própria
 * peça: onde a régua não cabe ao lado do nome, ela desce. O pincel fica no boletim lido.
 */
@Component({
  selector: 'app-score-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.off]': 'weight() === "nao-tem"', role: 'group', '[attr.aria-label]': 'label()' },
  template: `
    <div class="linha">
      <span class="label" aria-hidden="true">{{ label() }}</span>
      <div class="nums" role="radiogroup" [attr.aria-label]="'Nota de ' + label()" [class.com-nota]="value() !== null" [style.--nota]="value()" [attr.hidden]="weight() === 'nao-tem' ? '' : null">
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
      @if (weight() === 'nao-tem') {
        <p class="fora">Fica fora da média.</p>
      }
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
    </div>
  `,
  styles: `
    @use 'a11y';

    :host {
      display: block;
      container: nota / inline-size;
    }
    .linha {
      display: grid;
      grid-template-columns: var(--nome-w, 7.5rem) minmax(0, 1fr) 7.4rem;
      gap: 0 var(--nome-vao, 14px);
      align-items: center;
    }
    .label {
      font: 500 0.95rem/1.2 var(--f-ui);
      color: color-mix(in srgb, var(--ink) 74%, transparent);
    }
    /* Peso da categoria: no normal, só um lembrete quieto na ponta, que não disputa com as notas. Mexeu nele, fica na
       lavagem de tinta da escolha */
    /* a setinha é um risco na cor da tinta (no escuro, creme), num ::after do invólucro: o select não tem ::after */
    .peso {
      position: relative;
      display: inline-flex;
      justify-self: end;
      margin-left: calc(12px - var(--nome-vao, 14px));
      color: color-mix(in srgb, var(--ink) 62%, transparent);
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
    .peso:has(.weight:hover, .weight:focus-visible) {
      color: var(--ink);
    }
    .weight {
      /* do tamanho do que está escrito: a setinha logo depois do "Peso normal", não na ponta do mais comprido */
      field-sizing: content;
      height: 32px;
      padding: 0 24px 0 9px;
      border: 0;
      border-radius: 8px;
      appearance: none;
      background: transparent;
      color: inherit;
      font: 500 0.88rem/1 var(--f-ui);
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
    /* categoria que o jogo não tem: some a régua, e o lugar dela diz o que isso faz */
    :host(.off) .nums {
      display: none;
    }
    :host(.off) .label {
      text-decoration: line-through 1.5px;
    }
    .fora {
      margin: 0;
      min-height: 38px;
      font: 400 0.92rem/38px var(--f-ui);
      color: color-mix(in srgb, var(--ink) 66%, transparent);
    }
    .nums {
      position: relative;
      display: grid;
      grid-template-columns: repeat(11, minmax(0, 1fr));
      border-radius: 10px;
      background: color-mix(in srgb, var(--ink) 7%, transparent);
      isolation: isolate;
    }
    /* a régua cheia até a nota, na cor da cartolina (o "aqui" da mão limpa, a 40%) */
    .nums::before {
      content: '';
      position: absolute;
      z-index: -1;
      inset: 0 auto 0 0;
      width: 0;
      border-radius: 10px;
      background: color-mix(in srgb, var(--stock, var(--ink)) 42%, transparent);
      transition: width 200ms var(--ease-ui);
    }
    .com-nota::before {
      width: calc((var(--nota) + 1) * 100% / 11);
    }
    .num {
      position: relative;
      display: grid;
      place-items: center;
      height: 38px;
      border-radius: 10px;
      cursor: pointer;
      font: 500 1rem/1 var(--f-ui);
      font-variant-numeric: tabular-nums;
      color: color-mix(in srgb, var(--ink) 78%, transparent);
      transition:
        background-color var(--t-ui) var(--ease-ui),
        color var(--t-ui) var(--ease-ui);
    }
    /* por cima da cor, a tinta inteira */
    .com-nota .num {
      color: var(--ink);
    }
    .num:hover {
      color: var(--ink);
      background: color-mix(in srgb, var(--ink) 12%, transparent);
    }
    .num:has(input:focus-visible) {
      outline: 2.5px solid var(--focus);
      outline-offset: 1px;
      z-index: 1;
    }
    input {
      @include a11y.radio-escondido;
    }
    /* a escolhida: a tinta cheia, com o número no papel */
    .com-nota .on,
    .com-nota .on:hover {
      background: var(--ink);
      color: var(--paper);
      font-weight: 700;
    }
    /* a nota que falta, depois de tentar salvar (quem usa põe a classe) */
    :host(.falta) .nums {
      box-shadow: 0 0 0 1.5px var(--error-ink);
    }
    /* a régua não cabe ao lado do nome: o nome e o peso em cima, ela embaixo na largura toda */
    @container nota (max-width: 34rem) {
      .linha {
        grid-template-columns: minmax(0, 1fr) auto;
        row-gap: 4px;
      }
      .nums,
      .fora {
        grid-row: 2;
        grid-column: 1 / -1;
      }
      .fora {
        min-height: 0;
        line-height: 1.4;
      }
    }
    @media (pointer: coarse) {
      .weight {
        min-height: 40px;
      }
      /* no dedo, a nota tem 44px de alto (a largura é a da linha: os números se encostam, sem vão para errar) */
      .num {
        height: 44px;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .num,
      .weight,
      .nums::before {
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
