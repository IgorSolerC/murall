import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, Injector, computed, inject, input, output, signal } from '@angular/core';
import { FilteredMark } from './filtered-mark';
import { focusAfterRender } from './focus';
import { ICON, IconModule } from './icons';
import { brl, brlShort } from '../core/spending';
import { BreakdownPart, Dimension, DimensionId, isOver, smallParts } from '../core/spending-breakdown';
import { PartPick, SpendingFilter, adds, isFiltered, isOn } from '../core/spending-filter';
import { readText, writeText } from '../core/storage';

/** A divisão aberta fica lembrada neste aparelho. */
const DIMENSION_KEY = 'meu-mural:gastos-divisao:v1';

/** Uma linha à mostra: um pedaço, ou os pequenos juntos em Menores. */
interface Line {
  id: string;
  name: string;
  amount: number;
  share: number;
  /** Os pedaços dela na régua. */
  ids: readonly string[];
  part?: BreakdownPart;
  color?: string;
  on: boolean;
  over: boolean;
  /** Quanto do limite já foi (%). */
  used?: number;
  label: string;
}

/**
 * Para onde foi: o que saiu, dividido por categoria, por se precisava, por pagamento e por pessoa. Em cima,
 * uma linha por divisão, com o nome e a régua dela, todas sempre à mostra; a escolhida (o nome a marca-texto,
 * como a ordem da fita) abre embaixo os pedaços dela, cada um com o selo, o valor e a parte. Passar o mouse
 * num pedaço acende o lugar dele na régua. Com limite, um fio embaixo da linha mostra quanto dele já foi,
 * vermelho quando passa. Categorias e pessoas com menos de 5% se juntam em Menores, que abre com um toque.
 *
 * Tocar num pedaço (na linha ou na régua) filtra a tela por ele; com Ctrl ou Shift, soma ao que já está ligado
 * (`pick`). Cada divisão ignora o filtro do próprio grupo: continua inteira, com o escolhido aceso. Com a
 * divisão aberta filtrada por outro grupo, a etiqueta "Relativo ao filtrado"; com ela inteira, um funil nas
 * réguas que o filtro mudou.
 */
@Component({
  selector: 'app-spending-breakdown',
  imports: [FilteredMark, IconModule, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (partial()) {
      <app-filtered-mark (clear)="clear.emit()" />
    }
    <header class="cabeca">
      <h2 class="titulo">Para onde foi</h2>
      @if (fixable()) {
        <button type="button" class="tinta-pequena" [attr.aria-pressed]="noFixed()" title="Tira os fixos (aluguel, contas…) desta conta" (click)="toggleFixed.emit()">Sem os fixos</button>
      }
      @if (adjustable(); as what) {
        <button type="button" class="tinta-pequena" [attr.aria-label]="what === 'category' ? 'Ajustar as categorias' : 'Ajustar as pessoas'" (click)="manage.emit(what)">
          <lucide-icon [img]="GearIcon" [size]="14" aria-hidden="true" />
          Ajustar
        </button>
      }
    </header>

    <div class="divisoes" role="group" aria-label="Dividir por">
      @for (d of dimensions(); track d.id) {
        <div class="divisao" [class.aberta]="d.id === open().id">
          <button type="button" class="divisao-nome" [attr.aria-pressed]="d.id === open().id" [attr.title]="!partial() && changed(d) ? 'Relativo ao filtrado' : null" (click)="choose(d.id)">
            {{ d.name }}
            <!-- o lugar do funil é sempre dele: as réguas não se mexem quando ele aparece -->
            <lucide-icon class="funil" [class.ligado]="!partial() && changed(d)" [img]="FilterIcon" [size]="12" aria-hidden="true" />
            @if (!partial() && changed(d)) {
              <span class="sr-only">, relativo ao filtrado</span>
            }
          </button>
          <!-- o pedaço também se toca; pelo teclado, a linha dele embaixo faz o mesmo -->
          <div class="regua" aria-hidden="true" (click)="choose(d.id)">
            @for (p of d.parts; track p.id) {
              @if (p.share >= 0.005) {
                <span class="pedaco" [class.recuado]="recedes(d, p)" [style.flex-grow]="p.share" [title]="p.name + ' · ' + brl(p.amount) + ' · ' + pct(p.share)" (click)="slice($event, d, p)">
                  <span class="cor" [class.papel]="p.color" [attr.data-tom]="d.id + '-' + p.id" [style.--tinta]="stock(p.color)"></span>
                </span>
              }
            }
          </div>
        </div>
      }
    </div>

    <ul class="linhas" [attr.aria-label]="open().name" (pointerleave)="hovered.set(null)">
      @for (l of lines(); track l.id) {
        <li (pointerenter)="hovered.set(l.ids)">
          @if (!l.part) {
            <button type="button" class="linha menores" aria-expanded="false" [attr.aria-label]="l.label" (click)="openSmall()">
              <ng-container *ngTemplateOutlet="conteudo; context: { $implicit: l }" />
            </button>
          } @else {
            <button type="button" class="linha" [attr.aria-pressed]="l.on" [attr.aria-label]="l.label" [title]="hint" (click)="toggle(l, $event)">
              <ng-container *ngTemplateOutlet="conteudo; context: { $implicit: l }" />
            </button>
          }
        </li>
      } @empty {
        <li class="vazio">{{ partial() ? 'Nada com esses filtros.' : 'Nada saiu ainda.' }}</li>
      }
    </ul>
    @if (unfolded().length) {
      <button type="button" class="tinta-pequena recolher" aria-expanded="true" (click)="fold(true)">Recolher os menores</button>
    }

    <ng-template #conteudo let-l>
      <span class="tinta" [class.papel]="l.color" [attr.data-tom]="open().id + '-' + l.id" [style.--cor]="l.color" aria-hidden="true"></span>
      <span class="nome">
        {{ l.name }}
        @if (!l.part) {
          <span class="quantos">{{ l.ids.length }}</span>
        }
      </span>
      <span class="quanto" [class.passou]="l.over">{{ brl(l.amount) }}</span>
      <span class="parte">{{ pct(l.share) }}</span>
      @if (l.used !== undefined) {
        <span class="trilho" aria-hidden="true"><span class="foi" [class.passou]="l.over" [style.width.%]="l.used"></span></span>
        <span class="limite" aria-hidden="true">de {{ brlShort(l.part.budget) }}</span>
      }
    </ng-template>
  `,
  styles: `
    @use 'spending-kit' as gk;

    :host {
      @include gk.peca;
      display: block;
      padding: 12px 16px 10px;
    }
    .cabeca {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 2px;
      margin-bottom: 10px;
    }
    .titulo {
      @include gk.peca-titulo;
      margin-right: auto;
    }
    .tinta-pequena {
      @include gk.tinta-pequena;
    }
    /* os botões não empurram o título para baixo: ele fica na altura do das outras peças */
    .cabeca .tinta-pequena {
      margin-block: -9px;

      &:last-child {
        margin-right: -8px;
      }
    }

    /* as divisões: o nome na margem e a régua dela, as quatro começando e acabando juntas */
    .divisoes {
      display: grid;
      grid-template-columns: max-content minmax(0, 1fr);
      padding-bottom: 8px;
      border-bottom: 1.5px dashed rgb(21 21 21 / 0.16);
    }
    .divisao {
      display: grid;
      grid-column: 1 / -1;
      grid-template-columns: subgrid;
      align-items: center;
      /* o funil de uma régua filtrada mora neste vão */
      gap: 0 16px;
      min-height: 32px;
      margin-inline: -8px 0;

      @media (pointer: coarse) {
        min-height: 44px;
      }
    }
    /* o nome é um botão de tinta pequeno, como os da ordem da fita: o escolhido, a marca-texto */
    .divisao-nome {
      @include gk.tinta-pequena;
      position: relative;
      min-height: 26px;
      justify-self: start;
      color: var(--ink-2);

      &[aria-pressed='true'] {
        color: var(--ink);
      }
      @media (pointer: coarse) {
        min-height: 36px;
      }
    }
    .funil {
      position: absolute;
      left: calc(100% - 5px);
      visibility: hidden;

      &.ligado {
        visibility: visible;
      }
    }
    .regua {
      display: flex;
      align-self: stretch;
      cursor: pointer;
    }
    /* o pedaço que se toca tem a altura da linha (e os vãos); a cor é só a tira no meio */
    .pedaco {
      display: flex;
      align-items: center;
      flex-basis: 0;
      min-width: 6px;
      user-select: none;
      transition: opacity var(--t-ui) var(--ease-ui);

      &.recuado {
        opacity: 0.25;
      }
      &:hover .cor {
        height: 16px;
      }
    }
    .cor {
      flex: 1;
      height: 12px;
      margin-inline: 1px;
      border-radius: 2px;
      transition: height var(--t-ui) var(--ease-ui);

      &.papel {
        background-image: var(--paper-grain);
        background-blend-mode: multiply;
        box-shadow: inset 0 0 0 1px rgb(21 21 21 / 0.2);
      }
    }

    :is(.cor, .tinta) {
      background: var(--tinta);
    }
    /* as tintas de cada pedaço (as da fita: o luxo riscado, o parcelado com o tracejado do canhoto) */
    [data-tom^='person-'] {
      --tinta: #c9a878;
    }
    [data-tom='need-luxo'] {
      --tinta: var(--tinta-luxo);
    }
    [data-tom='need-conforto'] {
      --tinta: var(--tinta-conforto);
    }
    [data-tom='need-indispensavel'] {
      --tinta: var(--tinta-indispensavel);
    }
    [data-tom='pay-avista'] {
      --tinta: var(--ink);
    }
    [data-tom='pay-pix'] {
      --tinta: rgb(21 21 21 / 0.48);
    }
    [data-tom='pay-fixo'] {
      --tinta: #5c4520;
    }
    [data-tom='need-luxo'] {
      background: repeating-linear-gradient(-45deg, var(--tinta) 0 4px, rgb(184 29 28 / 0.55) 4px 7px);
    }
    [data-tom='pay-parcela'] {
      background: repeating-linear-gradient(-45deg, #8a6a2f 0 4px, #c9a878 4px 7px);
    }
    [data-tom='need-sem'] {
      background: none;
      outline: 1.5px dashed rgb(21 21 21 / 0.5);
      outline-offset: -1.5px;
    }

    /* os pedaços da divisão aberta */
    .linhas {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto minmax(3.2em, auto);
      margin: 6px 0 0;
      padding: 0;
      list-style: none;

      > li {
        display: grid;
        grid-column: 1 / -1;
        grid-template-columns: subgrid;
      }
      > .vazio {
        display: block;
        padding: 4px;
        font-size: 0.94rem;
        color: var(--ink-2);
      }
    }
    .linha {
      @include gk.linha-escolha;
      display: grid;
      grid-column: 1 / -1;
      grid-template-columns: subgrid;
      align-items: center;
      align-content: center;
      gap: 2px 10px;
    }
    .tinta {
      width: 10px;
      height: 10px;
      border-radius: 2px;

      &.papel {
        @include gk.selo(10px);
      }
    }
    .nome {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-family: var(--f-label);
      font-weight: 800;
      font-size: 0.86rem;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    .quanto {
      @include gk.valor;
      font-size: 1rem;
      text-align: right;

      &.passou {
        color: var(--red-deep);
      }
    }
    .parte {
      @include gk.valor;
      font-size: 0.82rem;
      text-align: right;
      color: var(--ink-2);
    }
    /* Menores: os pequenos juntos, o selo só no recorte */
    .menores {
      .nome {
        color: var(--ink-2);
      }
      .tinta {
        background: none;
        box-shadow: inset 0 0 0 1.5px rgb(21 21 21 / 0.4);
      }
    }
    .quantos {
      font-weight: 600;
      opacity: 0.8;
      font-variant-numeric: tabular-nums;
    }
    /* o limite do mês: o fio embaixo do nome, e de quanto ele é embaixo do valor */
    .trilho {
      grid-column: 2;
      height: 5px;
      border-radius: 1px;
      background: rgb(21 21 21 / 0.12);
      overflow: hidden;
    }
    .foi {
      display: block;
      height: 100%;
      background: var(--ink);

      &.passou {
        background: var(--red-deep);
      }
    }
    .limite {
      grid-column: 3;
      @include gk.valor;
      font-size: 0.74rem;
      text-align: right;
      color: var(--ink-2);
    }
    .recolher {
      margin: 2px 0 0 -4px;
    }

    @media (prefers-reduced-motion: reduce) {
      .pedaco,
      .cor {
        transition: none;
      }
    }
  `,
})
export class SpendingBreakdown {
  /** As divisões do que saiu (ver `breakdown`), ao menos uma. */
  readonly dimensions = input.required<readonly Dimension[]>();
  /** Os filtros da fita: o pedaço escolhido é o que está neles. */
  readonly filter = input<SpendingFilter>({});
  readonly noFixed = input(false);
  /** Tem o Sem os fixos (a vista de vários meses conta tudo). */
  readonly fixable = input(true);
  readonly pick = output<PartPick>();
  readonly clear = output<void>();
  readonly toggleFixed = output<void>();
  /** Ajustar as categorias ou as pessoas. */
  readonly manage = output<'category' | 'person'>();

  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly hint = 'Ver só isto · com Ctrl ou Shift, somar ao filtro';
  protected readonly FilterIcon = ICON.filtrar;
  protected readonly GearIcon = ICON.configurar;
  protected readonly brl = brl;
  protected readonly brlShort = brlShort;

  private readonly chosen = signal<string | null>(readText(DIMENSION_KEY));
  /** A divisão aberta: a lembrada, ou a primeira (quando o mês não tem a lembrada). */
  protected readonly open = computed(() => this.dimensions().find((d) => d.id === this.chosen()) ?? this.dimensions()[0]);
  /** A divisão aberta mostra só uma parte (há filtro de outro grupo). */
  protected readonly partial = computed(() => this.changed(this.open()));

  /** O filtro mudou esta divisão (o do próprio grupo, não: ela continua inteira). */
  protected changed(d: Dimension): boolean {
    return isFiltered(this.filter(), d.id);
  }

  /** O que dá para ajustar na divisão aberta. */
  protected readonly adjustable = computed<'category' | 'person' | null>(() => {
    const id = this.open().id;
    return id === 'category' || id === 'person' ? id : null;
  });

  /** Os pequenos da divisão aberta, e se a linha Menores foi aberta. */
  private readonly small = computed(() => smallParts(this.open(), this.filter()));
  protected readonly expanded = signal(false);
  protected readonly unfolded = computed(() => (this.expanded() ? this.small() : []));

  protected readonly lines = computed<Line[]>(() => {
    const d = this.open();
    const folded = new Set(this.expanded() ? [] : this.small().map((p) => p.id));
    const out = d.parts.filter((p) => !folded.has(p.id)).map((p) => this.line(d, p));
    if (folded.size) {
      const parts = this.small();
      const amount = parts.reduce((t, p) => t + p.amount, 0);
      const share = parts.reduce((t, p) => t + p.share, 0);
      const label = `Menores, ${parts.length} com menos de 5% cada: ${brl(amount)}, ${this.pct(share)} do que saiu. Mostrar cada um`;
      out.push({ id: '+', name: 'Menores', amount, share, ids: parts.map((p) => p.id), on: false, over: false, label });
    }
    return out;
  });

  /** Os pedaços de uma divisão ligados nos filtros. */
  private onIn(d: Dimension): string[] {
    return d.parts.filter((p) => isOn(this.filter(), d.id, p.values)).map((p) => p.id);
  }
  /** Os pedaços debaixo do mouse. */
  protected readonly hovered = signal<readonly string[] | null>(null);
  /** Os pedaços acesos na régua da divisão aberta: os debaixo do mouse ou, sem ele, os escolhidos (null: todos). */
  protected readonly lit = computed(() => {
    // o pedaço que saiu debaixo do mouse parado (trocou o mês, saíram os fixos) não apaga a régua
    const under = this.hovered()?.filter((id) => this.open().parts.some((p) => p.id === id));
    return under?.length ? under : null;
  });

  /** O pedaço recua na régua: há outros acesos. */
  protected recedes(d: Dimension, p: BreakdownPart): boolean {
    const lit = (d.id === this.open().id && this.lit()) || this.onIn(d);
    return lit.length > 0 && !lit.includes(p.id);
  }

  private line(d: Dimension, p: BreakdownPart): Line {
    const over = isOver(p);
    const limit = p.budget ? `, de um limite de ${brl(p.budget)}${over ? ', estourou' : ''}` : '';
    return {
      id: p.id,
      name: p.name,
      amount: p.amount,
      share: p.share,
      ids: [p.id],
      part: p,
      color: this.stock(p.color) ?? undefined,
      on: isOn(this.filter(), d.id, p.values),
      over,
      ...(p.budget ? { used: Math.min(100, (p.amount / p.budget) * 100) } : {}),
      label: `${p.name}: ${brl(p.amount)}, ${this.pct(p.share)} do que saiu${limit}`,
    };
  }

  protected stock(color: string | undefined): string | null {
    return color ? `var(--stock-${color})` : null;
  }

  protected choose(id: DimensionId): void {
    this.chosen.set(id);
    this.expanded.set(false);
    this.hovered.set(null);
    writeText(DIMENSION_KEY, id);
  }

  protected openSmall(): void {
    this.hovered.set(null);
    this.fold(false);
  }

  /** Abre ou recolhe os menores. O botão apertado sai da tela: o foco vai para o que desfaz. */
  protected fold(closed: boolean): void {
    this.expanded.set(!closed);
    focusAfterRender(this.injector, () => this.host.querySelector<HTMLElement>(closed ? '.menores' : '.recolher'), { preventScroll: true });
  }

  /** A linha de um pedaço: só ele na tela (ou, com Ctrl ou Shift, somado ao que está ligado). */
  protected toggle(l: Line, e: MouseEvent): void {
    this.pick.emit({ key: this.open().id, values: l.part!.values, add: adds(e) });
  }

  /** O pedaço na régua: abre a divisão dele e o escolhe. */
  protected slice(e: MouseEvent, d: Dimension, p: BreakdownPart): void {
    e.stopPropagation();
    if (d.id !== this.open().id) this.choose(d.id);
    this.pick.emit({ key: d.id, values: p.values, add: adds(e) });
  }

  protected pct(share: number): string {
    const p = share * 100;
    return p > 0 && p < 1 ? '<1%' : `${Math.round(p)}%`;
  }
}
