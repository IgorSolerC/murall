import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

/** Um ponto da curva: o valor, e o que a dica diz dele (o nome, em negrito, e o texto que vem depois). */
export interface CurvePoint {
  value: number;
  label: string;
  tip: string;
}

/** Uma nota escrita no papel, presa num ponto (o mais baixo do saldo). */
export interface CurveNote {
  i: number;
  text: string;
}

/** As medidas do desenho: ele estica até o papel, e a linha não engrossa com ele (`non-scaling-stroke`). */
const W = 300;
const H = 80;

/**
 * Uma curva dos Gastos no papel quadriculado: uma linha de caneta, ponto a ponto, vermelha onde passa do zero para
 * baixo, com a mira e a dica de tinta onde o mouse está. Sem dois pontos (ou toda em zero), ela não aparece.
 */
@Component({
  selector: 'app-spending-curve',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (chart(); as c) {
      <figure class="grafico" [attr.aria-label]="label()">
        <div class="plot" (pointermove)="hover($event)" (pointerleave)="hovered.set(null)">
          <svg [attr.viewBox]="'0 0 ' + W + ' ' + H" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <clipPath [attr.id]="ids.up"><rect x="0" y="0" [attr.width]="W" [attr.height]="c.zero" /></clipPath>
              <clipPath [attr.id]="ids.down"><rect x="0" [attr.y]="c.zero" [attr.width]="W" [attr.height]="H - c.zero" /></clipPath>
            </defs>
            <line class="zero" x1="0" [attr.x2]="W" [attr.y1]="c.zero" [attr.y2]="c.zero" />
            <path class="area-baixo" [attr.d]="c.area" [attr.clip-path]="'url(#' + ids.down + ')'" />
            <polyline class="linha" [attr.points]="c.line" [attr.clip-path]="c.below ? 'url(#' + ids.up + ')' : null" />
            @if (c.below) {
              <polyline class="linha baixo" [attr.points]="c.line" [attr.clip-path]="'url(#' + ids.down + ')'" />
            }
            @if (over(); as h) {
              <line class="mira" [attr.x1]="c.xs[h.i]" [attr.x2]="c.xs[h.i]" y1="0" [attr.y2]="H" />
            }
          </svg>
          @if (todayAt(); as at) {
            <span class="hoje" [class.sem-nome]="at.x > 86" [style.left.%]="at.x" aria-hidden="true"></span>
          }
          <!-- o que fica escrito no papel (no celular não há o passar do mouse) -->
          @for (n of c.notes; track n.i) {
            <span class="baixo-nota" [style.left.%]="n.x" [style.top.%]="n.y" [class.direita]="n.x > 70" [class.esquerda]="n.x < 12" [class.acima]="n.y > 55" aria-hidden="true">
              {{ n.text }}
            </span>
          }
          @if (over(); as h) {
            <span class="dica" [style.left.%]="(c.xs[h.i] / W) * 100" [class.direita]="c.xs[h.i] > 200">
              <b>{{ points()[h.i].label }}</b> {{ points()[h.i].tip }}
            </span>
          }
        </div>
        <figcaption class="eixo" aria-hidden="true">
          <span>{{ ends()[0] }}</span>
          <span>{{ ends()[1] }}</span>
        </figcaption>
      </figure>
    }
  `,
  styleUrl: './spending-curve.scss',
})
export class SpendingCurve {
  readonly points = input.required<CurvePoint[]>();
  /** Quantas posições o eixo tem (o mês inteiro, mesmo que a linha pare hoje); sem nada, as dos pontos. */
  readonly slots = input(0);
  /** O ponto de hoje: um traço de lápis de cima a baixo, com o nome embaixo (null: nenhum). */
  readonly today = input<number | null>(null);
  readonly notes = input<CurveNote[]>([]);
  /** O nome do gráfico para o leitor de tela, com o que ele mostra. */
  readonly label = input.required<string>();
  /** Os nomes das duas pontas do eixo. */
  readonly ends = input.required<readonly [string, string]>();

  protected readonly W = W;
  protected readonly H = H;
  private static seq = 0;
  protected readonly ids = { up: `curva-cima-${++SpendingCurve.seq}`, down: `curva-baixo-${SpendingCurve.seq}` };
  protected readonly hovered = signal<number | null>(null);

  /** O ponto debaixo do mouse, se ele existe (trocar de mês pode deixar menos pontos). */
  protected readonly over = computed(() => {
    const i = this.hovered();
    return i !== null && i < this.points().length ? { i } : null;
  });

  /** A última posição do eixo. */
  private readonly last = computed(() => Math.max(1, Math.max(this.slots(), this.points().length) - 1));

  protected readonly todayAt = computed(() => {
    const i = this.today();
    return i === null ? null : { x: (i / this.last()) * 100 };
  });

  protected readonly chart = computed(() => {
    const points = this.points();
    if (points.length < 2 || points.every((p) => p.value === 0)) return null;
    const values = points.map((p) => p.value);
    const max = Math.max(0, ...values);
    const min = Math.min(0, ...values);
    const span = max - min || 1;
    const y = (v: number) => 6 + ((max - v) / span) * 68;
    const xs = points.map((_, i) => (i / this.last()) * W);
    const line = values.map((v, i) => `${xs[i].toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    const zero = y(0);
    const at = (i: number) => ({ x: (xs[i] / W) * 100, y: (y(values[i]) / H) * 100 });
    return {
      xs,
      line,
      zero,
      below: min < 0,
      area: `M0,${zero} L${line.replace(/ /g, ' L')} L${xs[xs.length - 1].toFixed(1)},${zero} Z`,
      notes: this.notes()
        .filter((n) => n.i < points.length)
        .map((n) => ({ ...n, ...at(n.i) })),
    };
  });

  protected hover(e: PointerEvent): void {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const i = Math.round(((e.clientX - box.left) / box.width) * this.last());
    this.hovered.set(Math.max(0, Math.min(this.points().length - 1, i)));
  }
}
