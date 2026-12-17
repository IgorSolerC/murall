import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router, Scroll } from '@angular/router';
import { filter, take } from 'rxjs';
import { ICON, IconModule } from '../ui/icons';
import { todayISO } from '../core/dates';
import { reducedMotion } from '../core/motion';
import { readText, writeText } from '../core/storage';
import {
  Entry,
  activeMonths,
  brlShort,
  dailyBalance,
  daysLeft,
  installmentsAhead,
  isMonth,
  monthLabel,
  monthOfDay,
  openPlans,
  refundsByExpense,
  rowsIn,
  shiftMonth,
  totals,
} from '../core/spending';
import {
  MonthRange,
  PeriodMonth,
  Preset,
  categoryLines,
  clipRange,
  isPreset,
  periodLabel,
  periodMonths,
  periodSpends,
  periodTotals,
  presetRange,
  rangeLength,
  readRange,
} from '../core/spending-period';
import { DimensionId, breakdown } from '../core/spending-breakdown';
import { FilterContext, FilterKey, PartPick, SpendingFilter, filterChips, filterCount, filterEntries, filterGroups, filterRows, isFiltered, onlyIn, pickPart, toggleFilter, withGroup } from '../core/spending-filter';
import { firstSavedMonth } from '../core/guardado';
import { SpendingStore } from '../core/spending-store';
import { FilterChip, FilterTags } from '../ui/filter-sheet';
import { Collage } from '../ui/collage';
import { SpendingConfig, SpendingConfigSection } from '../ui/spending-config';
import { SpendingColumns } from '../ui/spending-columns';
import { SpendingGrid } from '../ui/spending-grid';
import { SpendingTop } from '../ui/spending-top';
import { SpendingBreakdown } from '../ui/spending-breakdown';
import { FacetFilters } from '../ui/facet-filters';
import { SpendingHelpSheet } from '../ui/spending-help-sheet';
import { SpendingPlanner } from '../ui/spending-planner';
import { SpendingPlans } from '../ui/spending-plans';
import { SpendingQuick } from '../ui/spending-quick';
import { SpendingSaved } from '../ui/spending-saved';
import { SpendingSavedLine } from '../ui/spending-saved-line';
import { SpendingSummary } from '../ui/spending-summary';
import { SpendingTape } from '../ui/spending-tape';
import { PageTitle } from '../ui/page-title';
import { EmptyState } from '../ui/empty-state';

/** "Sem os fixos" fica lembrado neste aparelho. */
const NO_FIXED_KEY = 'meu-mural:gastos-sem-fixos:v1';

/** O intervalo pronto da Visão geral fica lembrado neste aparelho. */
const PRESET_KEY = 'meu-mural:gastos-periodo:v1';
const DEFAULT_PRESET: Preset = '6';
/** As teclas que abrem a Visão geral num pronto. */
const PRESET_KEYS: Readonly<Record<string, Preset>> = { '3': '3', '6': '6', '1': '12' };

/** As vistas: um mês, ou vários de uma vez. */
const VIEWS = [
  { overview: false, label: 'Mês', key: 'm' },
  { overview: true, label: 'Visão geral', key: 'v' },
] as const;

/**
 * Os Gastos (`/extras/gastos?mes=AAAA-MM`): o dinheiro de um mês, numa mesa.
 *
 * Embaixo da pasta, a linha de anotar (o gasto escrito como se fala); depois, a fita do mês (uma linha
 * baixa por lançamento, para ver o mês inteiro) e as peças: o saldo (com o mês a mês), Para onde foi (por categoria, se
 * precisava, pagamento e pessoa), a tirinha do Guardado (quando há investimento) e as parcelas. No celular, uma coluna: o saldo, a fita, e o resto embaixo.
 *
 * Em cima, a pasta de manilha do Murall (a mesma do Calendário): Este mês, as setas e o nome do mês, e o
 * Filtrar, que abre embaixo a cartela de filtros da fita; os ligados ficam colados na pasta, cada um com o
 * seu X. Na ponta, o ? abre a folha Como anotar (os jeitos de escrever na linha). Os gráficos
 * escolhem nesses mesmos filtros (o clique mostra só aquilo; com Ctrl ou Shift, soma), e todos eles e os totais
 * seguem o que está ligado, com a etiqueta "Relativo ao filtrado" nos que mostram só uma parte.
 *
 * O mês mora no endereço (Voltar volta ao mês de antes); sem ele, o de hoje. ← e → trocam de mês.
 *
 * Em cima da pasta, as divisórias das vistas: **Mês** e **Visão geral** (`?vista=geral`), que mostra um intervalo de
 * meses, escolhido no planner que o nome do período abre (ui/spending-planner.ts): um pronto, que rola com o tempo e
 * fica lembrado, ou um qualquer, que mora no endereço (`&de=2026-03&ate=2026-08`). Ela troca a fita pelos meses lado a
 * lado: as colunas do mês a mês, a tabela das categorias mês a mês, os maiores gastos do período, Para onde foi, as
 * parcelas e o Guardado inteiro (ui/spending-saved.ts). Tocar num mês abre aquele mês. Os endereços de antes (`?vista=3`, 6 e 12) continuam valendo.
 *
 * As peças ficam numa colagem (ui/collage.ts), como as fichas inteiras do mural de anotações: colunas da
 * mesma largura, quantas couberem, e cada peça cai no primeiro lugar livre, embaixo da coluna que acabou
 * antes. No mês, a fita ocupa duas colunas quando cabem três, e as peças caem ao lado dela e, quando ela
 * acaba, embaixo; nos vários meses, as colunas, o Guardado, a tabela e os maiores gastos são as largas.
 */
@Component({
  selector: 'app-spending-page',
  imports: [
    Collage,
    EmptyState,
    FilterTags,
    IconModule,
    SpendingBreakdown,
    SpendingColumns,
    SpendingConfig,
    SpendingGrid,
    SpendingTop,
    FacetFilters,
    SpendingHelpSheet,
    SpendingPlanner,
    SpendingPlans,
    SpendingQuick,
    SpendingSaved,
    SpendingSavedLine,
    SpendingSummary,
    SpendingTape,
    PageTitle,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'onKey($event)' },
  templateUrl: './spending-page.html',
  styleUrl: './spending-page.scss',
})
export class SpendingPage {
  protected readonly store = inject(SpendingStore);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly PrevIcon = ICON.anterior;
  protected readonly NextIcon = ICON.proximo;
  protected readonly FilterIcon = ICON.filtrar;
  protected readonly MonthIcon = ICON.calendario;
  protected readonly ColumnsIcon = ICON.barras;
  protected readonly OpenIcon = ICON.abrir;
  protected readonly HelpIcon = ICON.ajuda;
  protected readonly ConfigIcon = ICON.configurar;
  protected readonly views = VIEWS;

  private readonly filterButton = viewChild<ElementRef<HTMLButtonElement>>('filtrar');

  protected readonly today = signal(todayISO());
  private readonly thisMonth = computed(() => monthOfDay(this.today()));

  /** O mês do endereço, ou o de hoje. */
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap, { initialValue: null });
  protected readonly month = computed(() => this.query()?.get('mes') ?? null);
  private readonly view = computed(() => this.query()?.get('vista') ?? null);
  /** A vista de vários meses (`geral`, ou as de antes: 3, 6 e 12). */
  protected readonly overview = computed(() => this.view() === 'geral' || isPreset(this.view()));
  protected readonly open = computed(() => {
    const m = this.month();
    const month = isMonth(m) ? m : this.thisMonth();
    const start = this.startMonth();
    return start && month < start ? start : month;
  });
  /** O primeiro mês que aparece (a data de início das configurações). */
  private readonly startMonth = computed(() => this.store.startMonth(this.today()));
  /** O mês aberto é o primeiro: não há antes. */
  protected readonly atStart = computed(() => this.open() === this.startMonth());

  protected readonly title = computed(() => {
    const label = this.overview() ? periodLabel(this.range()) : monthLabel(this.open());
    return label[0].toLocaleUpperCase('pt-BR') + label.slice(1);
  });
  protected readonly isThisMonth = computed(() => this.open() === this.thisMonth());
  protected readonly future = computed(() => this.open() > this.thisMonth());

  // ── O intervalo da Visão geral ──
  /** O pronto lembrado. */
  private readonly kept = signal<Preset>(isPreset(readText(PRESET_KEY)) ? (readText(PRESET_KEY) as Preset) : DEFAULT_PRESET);
  private readonly chosen = computed(() => readRange(this.query()?.get('de') ?? null, this.query()?.get('ate') ?? null));
  /** O pronto que está valendo (null: o intervalo do endereço, ou o de antes, que acaba no mês dele). */
  protected readonly preset = computed<Preset | null>(() => {
    const v = this.view();
    if (this.chosen()) return null;
    return isPreset(v) ? (this.isThisMonth() ? v : null) : this.kept();
  });
  /** O primeiro mês que aparece: o do primeiro lançamento, ou o da data de início. */
  protected readonly firstMonth = computed(() => {
    // sem lançamento nenhum, o livro começa no primeiro acerto do Guardado
    const book = activeMonths(this.entries())[0] ?? firstSavedMonth([], this.store.acertos()) ?? this.thisMonth();
    const start = this.startMonth();
    // um ano digitado errado (0026) não enche o planner de séculos
    return clipRange({ from: book, to: book > this.thisMonth() ? book : this.thisMonth() }, start && start > book ? start : book).from;
  });
  protected readonly range = computed<MonthRange>(() => {
    const v = this.view();
    const now = this.thisMonth();
    const r = this.chosen() ?? presetRange(isPreset(v) ? v : this.kept(), isPreset(v) ? this.open() : now, this.firstMonth());
    return clipRange(r, this.firstMonth());
  });
  /** O planner está aberto, embaixo da pasta. */
  protected readonly planning = signal(false);
  /** As parcelas e o "previsto" olham daqui: o mês aberto ou o fim do intervalo. */
  protected readonly end = computed(() => (this.overview() ? this.range().to : this.open()));
  protected readonly endsNow = computed(() => this.end() === this.thisMonth());
  protected readonly foreseen = computed(() => this.end() > this.thisMonth());
  protected readonly atFirst = computed(() => (this.overview() ? this.range().from <= this.firstMonth() : this.atStart()));

  /** Os filtros da fita (ver core/spending-filter.ts); ficam ao trocar de mês. */
  protected readonly filter = signal<SpendingFilter>({});
  /** A cartela de filtros está aberta (e se abriu pelo teclado: o foco vai para ela). */
  protected readonly filtering = signal(false);
  protected readonly filtersByKeyboard = signal(false);
  /** A categoria em que a fita está sozinha (o menu de uma linha dela oferece o mês inteiro de novo). */
  protected readonly focus = computed(() => onlyIn(this.filter(), 'category'));
  protected readonly noFixed = signal(readText(NO_FIXED_KEY) === '1');

  /** A folha das configurações, e a parte em que ela abre (null: fechada). */
  protected readonly config = signal<SpendingConfigSection | null>(null);
  private readonly gear = viewChild<ElementRef<HTMLButtonElement>>('engrenagem');
  /** A folha Como anotar (o ? do topo, ou a tecla ?). */
  protected readonly helping = signal(false);

  private readonly entries = computed(() => this.store.entries());
  /**
   * O livro que soma: sem investir e resgatar quando eles ficam à parte (a engrenagem), a não ser que o filtro
   * escolha a categoria deles. Dele saem os totais e os gráficos; a fita e o mês a mês (que desenha o investido e o
   * resgate à parte) leem o livro inteiro.
   */
  private readonly counting = computed(() => {
    // as categorias que o filtro escolheu, por nome ou por um lançamento delas, ficam
    const f = this.filter();
    const picked = new Set(f.entry ?? []);
    const keep = [...(f.category ?? []), ...this.entries().filter((e) => picked.has(e.id)).map((e) => e.category)];
    return this.store.counting(this.entries(), keep);
  });
  /** O livro como os filtros o deixam: dele saem todos os gráficos e os totais. */
  private readonly shown = computed(() => filterEntries(this.counting(), this.filter(), this.filterContext()));
  /** O mesmo, com investir e resgatar sempre: o mês a mês. */
  private readonly shownAll = computed(() => filterEntries(this.entries(), this.filter(), this.filterContext()));
  /** O mesmo, para o gráfico que escolhe um lançamento (as Parcelas, os Maiores gastos): ele ignora o próprio grupo. */
  private readonly byEntry = computed(() => filterEntries(this.counting(), this.filter(), this.filterContext(), 'entry'));
  /** As linhas do mês, sem os filtros (a fita as filtra, para dizer "8 de 36"). */
  protected readonly rows = computed(() => rowsIn(this.entries(), this.open()));
  protected readonly wholeTotals = computed(() => totals(rowsIn(this.counting(), this.open()), this.counting()));
  private readonly shownRows = computed(() => rowsIn(this.shown(), this.open()));
  protected readonly totals = computed(() => totals(this.shownRows(), this.shown()));
  protected readonly days = computed(() => dailyBalance(this.shownRows(), this.open(), this.isThisMonth() ? this.today() : undefined));
  protected readonly left = computed(() => daysLeft(this.open(), this.today()));
  protected readonly refunds = computed(() => refundsByExpense(this.entries()));

  /**
   * O Para onde foi sem os fixos de saída (aluguel, contas…) quando a pessoa pede na vista de um mês. A vista
   * de vários meses não tem o botão, e conta tudo.
   */
  private readonly counted = computed(() => (this.noFixed() ? this.counting().filter((e) => !(e.monthly && e.flow === 'saida')) : this.counting()));
  private readonly book = computed(() => ({ categories: this.store.categories(), people: this.store.people() }));
  /** Para onde foi: o que saiu no mês, por categoria, se precisava, pagamento e pessoa. */
  protected readonly dimensions = computed(() => this.breakdownOf(this.counted(), [this.open()]));

  /** As divisões dos meses dados, cada uma com o livro filtrado pelos grupos das outras. */
  private breakdownOf(entries: readonly Entry[], months: readonly string[], only?: readonly DimensionId[]) {
    const filter = this.filter();
    const ctx = this.filterContext();
    return breakdown((id?: DimensionId) => (id ? filterEntries(entries, filter, ctx, id) : entries), months, this.book(), only);
  }

  /** O terceiro número do saldo: no mês de hoje, com saldo, quanto ainda dá por dia até o fim do mês. */
  protected readonly perDay = computed(() => {
    const days = this.left();
    const { balance } = this.totals();
    return days && balance > 0 && !this.filtered() ? { name: 'Dá', value: `${brlShort(Math.floor(balance / days))}/dia` } : null;
  });

  /** O mês a mês da vista de um mês: os últimos seis. */
  protected readonly lastMonths = computed(() => this.lastSix(this.shownAll()));
  protected readonly showMonths = computed(() => this.lastSix(this.entries()).filter((m) => m.spent || m.income).length > 1);

  /** Os seis meses até o aberto, a partir do primeiro (os de antes não diriam nada). */
  private lastSix(entries: readonly Entry[]): PeriodMonth[] {
    const months = periodMonths(entries, this.open(), 6);
    const from = months.findIndex((m) => m.month >= this.firstMonth());
    return from > 0 ? months.slice(from) : months;
  }

  /** Os meses do intervalo. */
  private inRange(entries: readonly Entry[]): PeriodMonth[] {
    return periodMonths(entries, this.range().to, rangeLength(this.range()));
  }

  // ── Vários meses ──
  /** Os meses da vista, sem os filtros. */
  private readonly wholePeriod = computed(() => this.inRange(this.counting()));
  protected readonly wholePeriodTotals = computed(() => periodTotals(this.wholePeriod()));
  /** Quantos meses têm lançamento: as médias são por eles, mesmo com os filtros ligados. */
  protected readonly activeCount = computed(() => this.wholePeriodTotals().active);
  /** Os meses da vista, com os filtros: o mês a mês, com investir e resgatar sempre (ele os desenha à parte). */
  protected readonly period = computed(() => this.inRange(this.shownAll()));
  /** Os totais do período, do livro que soma. */
  protected readonly periodTotals = computed(() => periodTotals(this.inRange(this.shown())));
  /** O terceiro número do saldo: quanto saiu em média, por mês com lançamento. */
  protected readonly average = computed(() => {
    const n = this.activeCount();
    return n > 1 && this.periodTotals().spent ? Math.round(this.periodTotals().spent / n) : null;
  });
  protected readonly averageText = computed(() => {
    const v = this.average();
    return v === null ? null : { name: 'Média', value: `${brlShort(v)}/mês` };
  });
  /** Os meses da tabela das categorias, que ignora as categorias escolhidas nela. */
  protected readonly gridMonths = computed(() => this.inRange(filterEntries(this.counting(), this.filter(), this.filterContext(), 'category')));
  protected readonly categoryLines = computed(() => categoryLines(this.gridMonths(), this.activeCount()));
  protected readonly topSpends = computed(() => periodSpends(this.inRange(this.byEntry()), this.byEntry()));
  /** O mesmo, dos meses somados (a categoria já está na tabela). */
  protected readonly periodDimensions = computed(() => {
    const months = this.wholePeriod().map((m) => m.month);
    return this.breakdownOf(this.counting(), months, ['need', 'pay', 'person']);
  });

  protected readonly showPlans = computed(() => openPlans(this.counting(), this.end()).length > 0);
  protected readonly plans = computed(() => openPlans(this.byEntry(), this.end()));
  protected readonly ahead = computed(() => installmentsAhead(this.byEntry(), this.end()).total);

  /** O Guardado aparece com qualquer investimento, resgate ou acerto. Os filtros não mudam nada nele. */
  protected readonly showSaved = computed(() => firstSavedMonth(this.entries(), this.store.acertos()) !== null);
  protected readonly nowMonth = this.thisMonth;

  /** A tirinha do mês leva à peça inteira, que vem até a vista. */
  protected async showSavedPiece(): Promise<void> {
    await this.navigate({ vista: 'geral' }, () =>
      this.host.nativeElement.querySelector('app-spending-saved')?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'center' }),
    );
  }

  /** Troca o endereço e, depois que o roteador leva a página ao topo (ele leva a cada navegação), faz `then`. */
  private async navigate(queryParams: Params, then: () => void): Promise<void> {
    if (!(await this.router.navigate([], { queryParams, queryParamsHandling: 'merge' }))) return;
    this.router.events
      .pipe(
        filter((e) => e instanceof Scroll),
        take(1),
        takeUntilDestroyed(this.destroyRef),
      )
      // o aviso sai um instante antes de ele rolar
      .subscribe(() => setTimeout(then));
  }

  /** O mesmo, com a página onde está: quem escolhe os meses vê as peças mudarem, e nada sai debaixo do dedo. */
  private navigateHere(queryParams: Params): void {
    const y = scrollY;
    void this.navigate(queryParams, () => scrollTo({ top: y, behavior: 'instant' }));
  }

  private readonly filterContext = computed<FilterContext>(() => ({
    categories: this.store.categories(),
    people: this.store.people(),
    refunds: this.refunds(),
    entries: this.entries(),
  }));
  protected readonly tapeRows = computed(() => filterRows(this.rows(), this.filter(), this.filterContext()));
  protected readonly filtered = computed(() => isFiltered(this.filter()));
  protected readonly filterCount = computed(() => filterCount(this.filter()));
  /** Os lançamentos da vista (cada um uma vez), para a cartela contar, e quantos passam nos filtros. */
  private readonly viewed = computed(() => {
    const rows = this.overview() ? this.wholePeriod().flatMap((m) => m.rows) : this.rows();
    return [...new Map(rows.map((r) => [r.entry.id, r])).values()];
  });
  protected readonly viewedCount = computed(() => this.viewed().length);
  protected readonly passing = computed(() => filterRows(this.viewed(), this.filter(), this.filterContext()).length);
  protected readonly filterGroups = computed(() => filterGroups(this.viewed().map((r) => r.entry), this.filter(), this.filterContext()));
  protected readonly chips = computed<FilterChip[]>(() => filterChips(this.filter(), this.filterContext()));

  protected toggleFilter(key: FilterKey, value: string): void {
    this.filter.update((f) => toggleFilter(f, key, value));
  }

  protected removeChip(c: FilterChip): void {
    this.toggleFilter(c.key as FilterKey, c.value);
    if (this.filtered()) this.showTape();
  }

  protected clearFilters(): void {
    this.filter.set({});
  }

  /** Pronto: a cartela fecha e, filtrada, a fita vem até a vista (no celular ela fica bem embaixo). */
  protected toggleFilters(byKeyboard: boolean): void {
    this.filtersByKeyboard.set(byKeyboard);
    this.filtering.set(!this.filtering());
    this.planning.set(false);
  }

  protected closeFilters(): void {
    this.filtering.set(false);
    this.filterButton()?.nativeElement.focus({ preventScroll: true });
    if (this.filtered()) this.showTape();
  }

  /**
   * Escolher num gráfico: só aquilo ou, com Ctrl ou Shift, somado ao que está ligado. A página não rola até a fita:
   * quem está nos gráficos vê todos mudarem, e nada sai debaixo do dedo.
   */
  protected pick(p: PartPick): void {
    this.filter.update((f) => pickPart(f, p));
  }

  /** Só uma categoria (ou uma pessoa) na fita, pelo menu de uma linha, junto dos filtros de agora. */
  protected only(key: 'category' | 'person', value: string): void {
    this.filter.update((f) => withGroup(f, key, [value]));
    this.showTape();
  }

  /** Ajustar as categorias ou as pessoas. */
  protected manage(what: 'category' | 'person'): void {
    this.config.set(what === 'category' ? 'categorias' : 'pessoas');
  }

  /** Fechou: o foco volta para quem abriu (o navegador cuida) ou, se ele saiu da tela, para a engrenagem. */
  protected closeConfig(): void {
    this.config.set(null);
    if (!document.activeElement || document.activeElement === document.body) this.gear()?.nativeElement.focus({ preventScroll: true });
  }

  private showTape(): void {
    const tape = this.host.nativeElement.querySelector('app-spending-tape');
    const box = tape?.getBoundingClientRect();
    if (tape && box && (box.top > innerHeight - 80 || box.bottom < 80)) tape.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
  }

  /** Ainda não há nenhum lançamento: a mesa mostra só o que serve para começar. */
  protected readonly blank = computed(() => this.entries().length === 0 && !this.store.acertos().length);

  constructor() {
    // a barra da página conta os lançamentos do mês aberto, e o que se anota entra nele; na Visão geral não há mês
    // aberto: é o de hoje
    effect(() => {
      const m = this.overview() ? this.thisMonth() : this.open();
      untracked(() => this.store.month.set(m));
    });
    effect(() => writeText(NO_FIXED_KEY, this.noFixed() ? '1' : '0'));
    // o lançamento escolhido que foi apagado (aqui ou em outro aparelho) sai dos filtros
    effect(() => {
      const on = this.filter().entry;
      const here = new Set(this.entries().map((e) => e.id));
      if (on?.some((id) => !here.has(id))) untracked(() => this.filter.update((f) => withGroup(f, 'entry', on.filter((id) => here.has(id)))));
    });
    // o dia vira enquanto a página está aberta
    const tick = setInterval(() => this.today.set(todayISO()), 60_000);
    inject(DestroyRef).onDestroy(() => clearInterval(tick));
  }

  protected go(month: string): void {
    void this.router.navigate([], { queryParams: { mes: month === this.thisMonth() ? null : month }, queryParamsHandling: 'merge' });
  }

  /** Abrir um mês na vista de um mês (de uma coluna ou de um gasto da vista de vários meses). */
  protected openMonth(month: string): void {
    this.planning.set(false);
    void this.router.navigate([], { queryParams: { mes: month === this.thisMonth() ? null : month, vista: null }, queryParamsHandling: 'merge' });
  }

  /** Trocar a vista; o intervalo da Visão geral fica no endereço, para voltar a ela como estava. */
  protected setOverview(on: boolean): void {
    if (on === this.overview()) return;
    this.planning.set(false);
    void this.router.navigate([], { queryParams: { vista: on ? 'geral' : null }, queryParamsHandling: 'merge' });
  }

  protected setPreset(id: Preset): void {
    this.kept.set(id);
    writeText(PRESET_KEY, id);
    this.navigateHere({ vista: 'geral', de: null, ate: null });
  }

  protected setRange(r: MonthRange): void {
    this.navigateHere({ vista: 'geral', de: r.from, ate: r.to });
  }

  /** O nome do período abre e fecha o planner, no lugar da cartela dos filtros. */
  protected togglePlanner(): void {
    this.planning.set(!this.planning());
    this.filtering.set(false);
  }

  private readonly periodButton = viewChild<ElementRef<HTMLButtonElement>>('periodo');

  protected closePlanner(): void {
    this.planning.set(false);
    this.periodButton()?.nativeElement.focus({ preventScroll: true });
  }

  /** Este mês; na Visão geral, o mesmo tanto de meses, até hoje. */
  protected goToday(): void {
    if (!this.overview()) this.go(this.thisMonth());
    else if (!this.endsNow()) this.setRange({ from: shiftMonth(this.thisMonth(), 1 - rangeLength(this.range())), to: this.thisMonth() });
  }

  protected step(n: number): void {
    if (n < 0 && this.atFirst()) return;
    if (!this.overview()) this.go(shiftMonth(this.open(), n));
    else this.setRange({ from: shiftMonth(this.range().from, n), to: shiftMonth(this.range().to, n) });
  }

  protected onKey(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t?.closest('input, textarea, select, [contenteditable="true"]') || document.querySelector('dialog[open]')) return;
    if (e.key === 'ArrowLeft') this.step(-1);
    else if (e.key === 'ArrowRight') this.step(1);
    else if (e.key === 'h' || e.key === 'H') this.goToday();
    else if ((e.key === 'f' || e.key === 'F') && !this.blank()) this.toggleFilters(true);
    else if (e.key === '?' && !this.blank()) this.helping.set(true);
    else if (PRESET_KEYS[e.key] && !this.blank()) this.setPreset(PRESET_KEYS[e.key]);
    else if (VIEWS.some((v) => v.key === e.key.toLowerCase()) && !this.blank()) this.setOverview(VIEWS.find((v) => v.key === e.key.toLowerCase())!.overview);
    else return;
    e.preventDefault();
  }
}
