import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';

/** Um ponto da curva: o valor, e o que a dica diz dele (o nome, em negrito, e o texto que vem depois). */
export interface CurvePoint {
  value: number;
  label: string;
  tip?: string;
  /** Em vez do texto, uma conta: os nomes de um lado e os valores do outro. */
  rows?: readonly { name: string; value: string }[];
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
 * A usam o saldo dia a dia e o Guardado.
 *
 * Com `filled`, a área embaixo da linha vai nas listras do investido; `scale` escreve os valores no papel, e `axis`, os
 * nomes embaixo (no lugar dos das pontas). Com `pickable`, tocar num ponto o escolhe (`pick`); no dedo, o primeiro toque mostra a dica e o
 * segundo escolhe.
 */
@Component({
  selector: 'app-spending-curve',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.com-area]': 'filled()', '(document:pointerdown)': 'away($event)' },
  template: `
    @if (chart(); as c) {
      <figure class="grafico" [attr.aria-label]="label()">
        <div class="plot" [class.abre]="opens()" (pointermove)="hover($event)" (pointerdown)="press($event)" (pointerleave)="leave($event)" (click)="choose()">
          @if (c.shape) {
            <span class="area-investida" [style.clip-path]="c.shape" aria-hidden="true"></span>
          }
          @for (s of c.scale; track s.label) {
            <span class="escala" [style.top.%]="s.y" aria-hidden="true"><span>{{ s.label }}</span></span>
          }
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
          @for (m of c.marks; track m.i) {
            <span class="marca" [style.left.%]="m.x" [style.top.%]="m.y" aria-hidden="true"></span>
          }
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
            @let p = points()[h.i];
            <span class="dica" [class.com-conta]="p.rows" [style.left.%]="(c.xs[h.i] / W) * 100" [class.direita]="c.xs[h.i] > 200" [class.esquerda]="p.rows && c.xs[h.i] < 100">
              @if (p.rows) {
                <span class="dica-nome">{{ p.label }}</span>
                <span class="dica-conta">
                  @for (r of p.rows; track r.name) {
                    <span>{{ r.name }}</span><span class="num">{{ r.value }}</span>
                  }
                </span>
              } @else {
                <b>{{ p.label }}</b> {{ p.tip }}
              }
            </span>
          }
        </div>
        <figcaption class="eixo" [class.com-nomes]="c.axis.length" aria-hidden="true">
          @for (a of c.axis; track a.i) {
            <span [class.ponta]="a.x > 96" [class.beira]="a.x < 4" [style.left.%]="a.x">{{ a.label }}</span>
          } @empty {
            <span>{{ ends()[0] }}</span>
            <span>{{ ends()[1] }}</span>
          }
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
  /** A área embaixo da linha, nas listras do investido. */
  readonly filled = input(false);
  /** Valores escritos no papel, cada um com o fio dele. */
  readonly scale = input<readonly { value: number; label: string }[]>([]);
  /** Os nomes embaixo de alguns pontos (nenhum: os das pontas). */
  readonly axis = input<readonly { i: number; label: string }[]>([]);
  /** Os pontos marcados na linha (os acertos). */
  readonly marks = input<number[]>([]);
  /** Até que ponto dá para tocar (null: nenhum). */
  readonly pickable = input<number | null>(null);
  readonly pick = output<number>();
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
    // com a área, o zero é o pé do papel (como nas colunas); sem ela, a linha fica um pouco acima dele
    const room = this.filled() ? 74 : 68;
    const y = (v: number) => 6 + ((max - v) / span) * room;
    const xs = points.map((_, i) => (i / this.last()) * W);
    const line = values.map((v, i) => `${xs[i].toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    const zero = y(0);
    const at = (i: number) => ({ x: (xs[i] / W) * 100, y: (y(values[i]) / H) * 100 });
    // a área é um recorte do papel: as listras não se esticam com o desenho
    const floor = `${(zero / H) * 100}%`;
    const last = points.length - 1;
    const shape = this.filled() ? `polygon(0% ${floor}, ${values.map((_, i) => `${at(i).x}% ${at(i).y}%`).join(', ')}, ${at(last).x}% ${floor})` : null;
    return {
      xs,
      line,
      shape,
      marks: this.marks()
        .filter((i) => i < points.length)
        .map((i) => ({ i, ...at(i) })),
      zero,
      below: min < 0,
      area: `M0,${zero} L${line.replace(/ /g, ' L')} L${xs[last].toFixed(1)},${zero} Z`,
      scale: this.scale().map((s) => ({ ...s, y: (y(s.value) / H) * 100 })),
      axis: this.axis()
        .filter((a) => a.i < points.length)
        .map((a) => ({ ...a, x: at(a.i).x })),
      notes: this.notes()
        .filter((n) => n.i < points.length)
        .map((n) => ({ ...n, ...at(n.i) })),
    };
  });

  private indexAt(e: PointerEvent): number {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const i = Math.round(((e.clientX - box.left) / box.width) * this.last());
    return Math.max(0, Math.min(this.points().length - 1, i));
  }

  protected hover(e: PointerEvent): void {
    this.hovered.set(this.indexAt(e));
  }

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** O toque que só mostra a dica (o segundo, no mesmo ponto, escolhe). */
  private peeking = false;

  /** O ponto debaixo do mouse se abre ao tocar. */
  protected readonly opens = computed(() => {
    const to = this.pickable();
    const h = this.over();
    return to !== null && h !== null && h.i <= to;
  });

  protected press(e: PointerEvent): void {
    if (this.pickable() === null) return;
    const i = this.indexAt(e);
    this.peeking = e.pointerType !== 'mouse' && this.hovered() !== i;
    this.hovered.set(i);
  }

  /** O dedo que sai do papel deixa a dica (para ler e tocar de novo); o mouse a leva. */
  protected leave(e: PointerEvent): void {
    if (this.pickable() === null || e.pointerType === 'mouse') this.hovered.set(null);
  }

  protected choose(): void {
    const h = this.over();
    if (h && this.opens() && !this.peeking) this.pick.emit(h.i);
  }

  protected away(e: PointerEvent): void {
    if (this.pickable() !== null && e.pointerType !== 'mouse' && !this.host.contains(e.target as Node)) this.hovered.set(null);
  }
}
