import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, signal } from '@angular/core';
import { brlShort, moneyShort } from '../core/spending';

/** Uma coluna da previsão: quanto haveria, quanto disso foi posto e o resto, que rendeu. */
export interface ForecastBar {
  /** "1 ano". */
  label: string;
  /** "dezembro de 2027": o título da dica. */
  long: string;
  value: number;
  put: number;
  yielded: number;
}

/** Quanto do papel (%) vai a maior coluna: em cima fica o valor dela. */
const TOP = 86;

/**
 * Aonde o Guardado vai chegar: uma coluna por prazo, todas à vista, com o valor escrito em cima. O que a pessoa pôs
 * vai nas listras do investido, e o que rendeu, em verde cheio por cima. Passar o mouse (ou tocar) mostra a conta.
 */
@Component({
  selector: 'app-spending-forecast',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:pointerdown)': 'away($event)' },
  template: `
    <ul class="papel" [style.--n]="cols().length" (pointerleave)="leave($event)">
      @for (c of cols(); track c.label; let i = $index) {
        <li class="coluna" [class.apontada]="hovered() === i" (pointerenter)="enter(i, $event)" (click)="tap(i, $event)">
          <span class="sr-only">{{ c.text }}</span>
          <span class="barra" [style.height.%]="c.height" aria-hidden="true">
            <span class="valor" [class.hoje]="i === 0">{{ c.short }}</span>
            <span class="rendeu" [style.height.%]="c.part"></span>
          </span>
        </li>
      }
      @if (over(); as c) {
        <li class="dica" aria-hidden="true" [attr.data-ancora]="c.anchor" [style.left.%]="((hovered()! + (c.anchor === 'inicio' ? 0 : c.anchor === 'fim' ? 1 : 0.5)) / cols().length) * 100">
          <span class="dica-nome">{{ c.long }}</span>
          <span class="dica-conta">
            <span>{{ hovered() ? 'Previsto' : 'Guardado' }}</span><span class="num">≈ {{ brlShort(c.value) }}</span>
            @if (hovered()) {
              <span><span class="amostra posto"></span>Posto</span><span class="num">{{ brlShort(c.put) }}</span>
              @if (c.yielded) {
                <span><span class="amostra"></span>Rendeu</span><span class="num">{{ brlShort(c.yielded) }}</span>
              }
            }
          </span>
        </li>
      }
    </ul>
    <div class="pe" [style.--n]="cols().length" aria-hidden="true">
      @for (c of cols(); track c.label) {
        <span>{{ c.label }}</span>
      }
    </div>
  `,
  styles: `
    @use 'spending-kit' as gk;

    :host {
      display: block;
      container: previsao / inline-size;
    }
    .papel {
      @include gk.papel-grafico;
      position: relative;
      display: grid;
      grid-template-columns: repeat(var(--n), minmax(0, 1fr));
      height: var(--papel-altura, 170px);
      margin: 0;
      padding: 0;
      border-bottom: 1.5px solid rgb(21 21 21 / 0.4);
      border-radius: 2px 2px 0 0;
      list-style: none;
    }
    .coluna {
      display: flex;
      align-items: flex-end;
      justify-content: center;
      min-width: 0;

      &.apontada {
        background: rgb(21 21 21 / 0.05);
      }
    }
    .barra {
      position: relative;
      width: min(58%, 46px);
      min-height: 3px;
      border-radius: 2px 2px 0 0;
      background: gk.$listras-investido;
      transition: height 420ms var(--ease-physical);

      @media (prefers-reduced-motion: reduce) {
        transition: none;
      }
    }
    .rendeu {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      border-radius: 2px 2px 0 0;
      background: var(--tinta-entrada);
    }
    .valor {
      @include gk.valor;
      position: absolute;
      bottom: calc(100% + 4px);
      left: 50%;
      translate: -50% 0;
      font-size: 0.92rem;
      font-weight: 800;
      line-height: 1;

      &.hoje {
        color: var(--ink-2);
      }
    }
    .pe {
      display: grid;
      grid-template-columns: repeat(var(--n), minmax(0, 1fr));
      margin-top: 6px;
      @include gk.eixo-nome;
      font-size: 0.78rem;
      letter-spacing: 0.04em;
      text-align: center;
      white-space: nowrap;
    }
    .dica {
      @include gk.dica;
      @include gk.dica-ficha;
      bottom: calc(100% + 6px);
      translate: -50% 0;

      &[data-ancora='inicio'] {
        translate: 0 0;
      }
      &[data-ancora='fim'] {
        translate: -100% 0;
      }
    }
    .dica-nome {
      @include gk.dica-ficha-nome;
    }
    .dica-conta {
      @include gk.dica-ficha-conta;
    }
    .amostra {
      flex: none;
      width: 10px;
      height: 10px;
      background: #2f9a63;

      &.posto {
        background: gk.$listras-investido;
      }
    }
    @container previsao (max-width: 340px) {
      .valor {
        font-size: 0.8rem;
        letter-spacing: -0.02em;
      }
      .pe {
        font-size: 0.68rem;
        letter-spacing: 0;
      }
    }
  `,
})
export class SpendingForecast {
  /** Hoje e os prazos, do mais perto ao mais longe. */
  readonly bars = input.required<readonly ForecastBar[]>();

  protected readonly brlShort = brlShort;
  protected readonly hovered = signal<number | null>(null);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly cols = computed(() => {
    const bars = this.bars();
    const max = Math.max(1, ...bars.map((b) => b.value));
    return bars.map((b, i) => ({
      ...b,
      height: (b.value / max) * TOP,
      part: b.value ? (b.yielded / b.value) * 100 : 0,
      short: moneyShort(b.value),
      text: `${b.label}${i ? ' (' + b.long + ')' : ''}: cerca de ${brlShort(b.value)}` + (b.yielded ? `, ${brlShort(b.put)} postos e ${brlShort(b.yielded)} de rendimento` : ''),
      anchor: i < bars.length / 3 ? 'inicio' : i >= (bars.length * 2) / 3 ? 'fim' : 'meio',
    }));
  });
  protected readonly over = computed(() => this.cols()[this.hovered() ?? -1] ?? null);

  protected enter(i: number, e: PointerEvent): void {
    if (e.pointerType === 'mouse') this.hovered.set(i);
  }

  protected leave(e: PointerEvent): void {
    if (e.pointerType === 'mouse') this.hovered.set(null);
  }

  /** O jeito do último aperto (o click do Safari antigo não diz se foi o mouse). */
  private pointer = 'mouse';

  /** No dedo, tocar mostra a conta; tocar de novo a esconde. */
  protected tap(i: number, e: MouseEvent): void {
    e.stopPropagation();
    this.hovered.set(this.pointer !== 'mouse' && this.hovered() === i ? null : i);
  }

  protected away(e: PointerEvent): void {
    this.pointer = e.pointerType;
    if (e.pointerType !== 'mouse' && !this.host.contains(e.target as Node)) this.hovered.set(null);
  }
}
