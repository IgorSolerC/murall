import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { ICON, IconModule } from './icons';
import { MONTHS_SHORT } from '../core/dates';
import { ME, NEED_LABEL, PAY_LABEL, Row, SpendingCategory, brl, monthOfDay, peopleOf, refundKey, plainMoney, shareOf } from '../core/spending';
import { SpendingStore } from '../core/spending-store';
import { ContextMenu, ContextMenuTrigger, MenuItem, MenuSections } from './context-menu';
import { focusAfterRemoval } from './focus';
import { RemoveAsking } from './remove-asking';
import { SpendingEditor } from './spending-editor';
import { LinePart, SpendingLine } from './spending-line';

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** Uma linha da fita, já com o que ela mostra. */
interface Line {
  row: Row;
  /** Quantas linhas a data ao lado dela acompanha: as do dia, na primeira dele (nos Maiores, só ela); 0 nas outras. */
  span: number;
  day: number;
  weekday: string;
  /** O dia é de outro mês (conta neste pela fatura): o mês dele, curto ("nov"). */
  otherMonth?: string;
  category?: SpendingCategory;
  /** Embaixo do nome: o que ele é. */
  left: LinePart[];
  /** Embaixo do valor: só o valor e o pagamento. */
  right: LinePart[];
  /** Com quem foi, quando não é só você: os outros nomes ("Bruna, Tata"; "só Bruna" sem você). */
  people?: string;
  /** Quanto já voltou deste gasto (reembolsos ligados). */
  back: number;
  /** Com pessoas nos filtros: a parte delas neste gasto ("1/3"). */
  share?: { amount: number; n: number; of: number };
}

/**
 * A fita do mês: os lançamentos como um extrato. O dia fica na margem, uma vez só, e acompanha a rolagem
 * enquanto o dia dele passa; ao lado, cada lançamento é uma linha de `app-spending-line`: o quadro da categoria,
 * o nome e o valor, e embaixo as palavras quietas. Por dia (o mais recente em cima) ou os maiores primeiro.
 * Tocar numa linha abre a folhinha dela embaixo, para mudar ou apagar.
 */
@Component({
  selector: 'app-spending-tape',
  imports: [ContextMenu, IconModule, SpendingEditor, SpendingLine],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="cabeca">
      <h2 class="titulo" id="gf-titulo">
        {{ title() }}
        <span class="n">{{ filtered() ? rows().length + ' de ' + total() : rows().length }}</span>
        <span class="moeda">em R$</span>
      </h2>
      @if (filtered()) {
        <button type="button" class="filtro" (click)="clearFilter.emit()" aria-label="Tirar os filtros e mostrar o mês inteiro">
          Filtrada
          <lucide-icon [img]="CloseIcon" [size]="14" aria-hidden="true" />
        </button>
      }
      <div class="ordem" role="group" aria-label="Ordem da fita">
        <button type="button" class="tinta-pequena" [attr.aria-pressed]="order() === 'dia'" (click)="order.set('dia')">Por dia</button>
        <button type="button" class="tinta-pequena" [attr.aria-pressed]="order() === 'valor'" (click)="order.set('valor')">Maiores</button>
      </div>
    </header>

    @if (lines().length) {
      <ol class="linhas" [class.por-valor]="order() === 'valor'" aria-labelledby="gf-titulo">
        <!-- uma lista só, por id: trocar a ordem move a linha aberta sem perder o que foi escrito nela -->
        @for (l of lines(); track l.row.entry.id) {
          @let e = l.row.entry;
          @if (l.span) {
            <!-- a data já é dita em cada linha -->
            <li class="dia" role="presentation" aria-hidden="true" [style.grid-row-end]="'span ' + l.span">
              <span class="data">
                <b>{{ l.day }}</b>
                <small [class.outro-mes]="l.otherMonth">{{ l.otherMonth ?? l.weekday }}</small>
              </span>
            </li>
          }
          <li class="linha" [class.novo-dia]="l.span" [class.aberta]="open() === e.id" [class.prevista]="future()">
            <div class="folha">
              <button
                type="button"
                class="botao"
                [attr.data-lancamento]="e.id"
                [attr.aria-expanded]="open() === e.id"
                [attr.aria-label]="label(l)"
                (click)="toggle(e.id)"
              >
                <app-spending-line
                  aria-hidden="true"
                  [name]="e.title"
                  [amount]="l.share?.amount ?? l.row.amount"
                  [income]="e.flow === 'entrada'"
                  [category]="l.category"
                  [left]="l.left"
                  [right]="l.right"
                />
              </button>
              @if (open() === e.id) {
                <app-spending-editor [row]="l.row" [month]="month()" (done)="open.set(null)" />
              }
            </div>
          </li>
        }
      </ol>
    } @else {
      <p class="vazio">{{ emptyText() }}</p>
    }

    <!-- o botão direito (ou o dedo segurado) numa linha: o menu dela (ui/context-menu.ts) -->
    <app-context-menu #menu [caption]="menuCaption()" [sections]="menuSections()" (closed)="menuOn.set(null)" />
  `,
  styleUrl: './spending-tape.scss',
})
export class SpendingTape {
  private readonly store = inject(SpendingStore);

  readonly rows = input.required<Row[]>();
  readonly month = input.required<string>();
  /** O mês aberto é depois do de hoje: o que aparece é o previsto (fixos e parcelas). */
  readonly future = input(false);
  /** As linhas já vêm filtradas (os filtros moram na pasta): o título diz "3 de 12" e dá para tirar. */
  readonly filtered = input(false);
  /** Quantos lançamentos o mês tem, sem os filtros. */
  readonly total = input(0);
  /** Com pessoas nos filtros: o valor de cada gasto é a parte delas. */
  readonly persons = input<readonly string[]>([]);
  /** Quanto já voltou de cada gasto. */
  readonly refunds = input<Map<string, number>>(new Map());
  readonly clearFilter = output<void>();
  /** A categoria em que a fita está filtrada sozinha (a escolhida no Para onde foi), se está. */
  readonly category = input<string | null>(null);
  /** "Só <categoria>" no menu de uma linha: a fita fica só com ela. */
  readonly onlyCategory = output<string>();
  /** "Só <pessoa>" no menu de uma linha com mais gente: a fita fica só com a parte dela. */
  readonly onlyPerson = output<string>();

  protected readonly CloseIcon = ICON.fechar;
  protected readonly order = signal<'dia' | 'valor'>('dia');
  protected readonly open = signal<string | null>(null);

  protected readonly title = computed(() => {
    const m = Number(this.month().slice(5, 7)) - 1;
    return (this.future() ? 'Previsto em ' : 'Fita de ') + ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][m];
  });

  protected readonly personName = computed(() => {
    const names = this.persons().map((p) => this.store.person(p)?.name ?? 'Alguém');
    return names.join(' e ') || null;
  });

  protected readonly lines = computed<Line[]>(() => {
    const rows = [...this.rows()];
    const persons = this.persons();
    const sharedOf = (r: Row) => (persons.length ? shareOf(r.entry, r.amount, persons) : r.amount);
    if (this.order() === 'valor') rows.sort((a, b) => sharedOf(b) - sharedOf(a));
    const byDay = this.order() === 'dia';
    const perDay = new Map<string, number>();
    for (const r of rows) perDay.set(r.day, (perDay.get(r.day) ?? 0) + 1);
    return rows.map((row, i) => {
      const category = this.store.category(row.entry.category);
      const d = new Date(Date.UTC(+row.day.slice(0, 4), +row.day.slice(5, 7) - 1, +row.day.slice(8, 10)));
      const share = this.shareIn(row, persons);
      const back = this.refunds().get(refundKey(row.entry, this.month())) ?? 0;
      const people = this.withWhom(row);
      return {
        row,
        span: !byDay ? 1 : rows[i - 1]?.day === row.day ? 0 : perDay.get(row.day)!,
        day: d.getUTCDate(),
        weekday: WEEKDAYS[d.getUTCDay()],
        otherMonth: row.day.slice(0, 7) !== this.month() ? MONTHS_SHORT[d.getUTCMonth()] : undefined,
        category,
        left: this.leftOf(row, category, people),
        right: this.rightOf(row, share, back),
        people,
        back,
        share,
      };
    });
  });

  protected readonly emptyText = computed(() =>
    this.filtered() ? 'Nada com esses filtros no mês.' : this.future() ? 'Nada previsto para este mês ainda.' : 'Nada lançado neste mês ainda. Anote o primeiro aí em cima.',
  );

  /** A parte das pessoas escolhidas neste gasto (nada quando é o gasto inteiro). */
  private shareIn(row: Row, persons: readonly string[]): Line['share'] {
    const people = peopleOf(row.entry);
    const n = people.filter((p) => persons.includes(p)).length;
    return persons.length && n < people.length ? { amount: shareOf(row.entry, row.amount, persons), n, of: people.length } : undefined;
  }

  /** Embaixo do nome: a categoria, com quem foi e se precisava (o indispensável é o normal, e não se diz). */
  private leftOf({ entry: e }: Row, category: SpendingCategory | undefined, people: string | undefined): LinePart[] {
    const out: LinePart[] = [{ text: category?.name ?? 'Sem categoria' }];
    if (people) out.push({ text: people, icon: ICON.pessoas });
    if (e.need === 'luxo' || e.need === 'conforto') out.push({ text: NEED_LABEL[e.need], tone: e.need });
    return out;
  }

  /** Embaixo do valor, só o valor e o pagamento: a parte de alguém, quanto voltou, a parcela, todo mês e o Pix. */
  private rightOf({ entry: e, amount, part, fixed }: Row, share: Line['share'], back: number): LinePart[] {
    const out: LinePart[] = [];
    if (share) out.push({ text: `${share.n}/${share.of} de ${plainMoney(amount)}` });
    if (back) out.push({ text: `Voltou ${plainMoney(back)}`, icon: ICON.desfazer, tone: 'entrada' });
    if (part) out.push({ text: `${part.n}ª de ${part.of}` });
    if (fixed) out.push({ text: 'Todo mês', icon: ICON.repetir });
    if (e.pay === 'pix') out.push({ text: PAY_LABEL.pix });
    return out;
  }

  /** Com quem foi: os outros nomes (sem você, que é o normal), "Bruna +2"; "só Bruna" quando você não estava. */
  private withWhom(row: Row): string | undefined {
    const ids = peopleOf(row.entry);
    if (row.entry.flow !== 'saida' || (ids.length === 1 && ids[0] === ME)) return undefined;
    const others = ids.filter((id) => id !== ME).map((id) => this.store.person(id)?.name ?? 'Alguém');
    const names = others.length > 2 ? `${others[0]} +${others.length - 1}` : others.join(', ');
    return ids.includes(ME) ? names : `só ${names}`;
  }

  protected toggle(id: string): void {
    this.open.set(this.open() === id ? null : id);
  }

  /** A linha inteira, dita de uma vez para o leitor de tela. */
  protected label(l: Line): string {
    const e = l.row.entry;
    const parts = [
      `${l.day} de ${MONTHS_SHORT[Number(l.row.day.slice(5, 7)) - 1]}`,
      e.title,
      `${e.flow === 'entrada' ? 'entrou' : 'saiu'} ${brl(l.row.amount)}`,
      ...(l.share ? [`a parte de ${this.personName()}: ${brl(l.share.amount)}`] : []),
      l.category?.name ?? 'Sem categoria',
    ];
    if (l.row.part) parts.push(`parcela ${l.row.part.n} de ${l.row.part.of}`);
    if (l.row.fixed) parts.push('todo mês');
    if (l.otherMonth) parts.push(`do dia ${l.day} de ${l.otherMonth}, conta neste mês`);
    if (e.pay && e.pay !== 'parcelado') parts.push(PAY_LABEL[e.pay]);
    if (e.need) parts.push(NEED_LABEL[e.need]);
    if (l.people) parts.push(`com ${peopleOf(e).map((id) => this.store.person(id)?.name ?? 'alguém').join(', ')}`);
    if (l.back) parts.push(`voltou ${brl(l.back)}`);
    if (e.refundOf) parts.push('reembolso de um gasto');
    return parts.join(', ');
  }

  // ===== o menu do botão direito numa linha =====

  private readonly asking = inject(RemoveAsking);
  private readonly menu = viewChild.required<ContextMenu>('menu');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** A linha com o menu aberto (o id do lançamento). */
  protected readonly menuOn = signal<string | null>(null);
  /** O lançamento da linha com o menu, como está agora. */
  private readonly menuRow = computed(() => {
    const id = this.menuOn();
    return id ? (this.rows().find((r) => r.entry.id === id) ?? null) : null;
  });
  protected readonly menuCaption = computed(() => this.menuRow()?.entry.title ?? '');

  constructor() {
    new ContextMenuTrigger({
      host: this.host,
      targets: '.botao[data-lancamento]',
      keyOf: (box) => box.getAttribute('data-lancamento'),
      hold: true,
      isOpenFor: (id) => this.menu().isOpenFor(id),
      open: (id, box, x, y, by) => {
        this.menuOn.set(id);
        this.menu().show({ key: id, x, y, by, back: box });
      },
    });
  }

  /**
   * O que dá para fazer com um lançamento sem abrir a folhinha: abri-la, deixar a fita só com a
   * categoria dele ou só com uma das pessoas dele (ou, já filtrada nelas, o mês inteiro de novo) e apagar,
   * com a mesma pergunta da folhinha.
   */
  protected readonly menuSections = computed<MenuSections>(() => {
    const row = this.menuRow();
    if (!row) return [];
    const e = row.entry;
    const cat = this.store.category(e.category);
    const only = this.category() === e.category;
    const open: MenuItem[] = this.open() === e.id ? [] : [{ id: 'editar', label: 'Editar', icon: ICON.editar, hint: 'A folhinha dele, para mudar', run: () => this.open.set(e.id) }];
    const people = peopleOf(e);
    const persons = this.persons();
    // a fita já está só nesta categoria, ou só numa pessoa deste gasto: o mês inteiro de novo
    const filter: MenuItem[] =
      only || people.some((p) => persons.includes(p)) ? [{ id: 'filtro', label: 'Ver o mês inteiro', icon: ICON.calendario, hint: 'Tirar os filtros da fita', run: () => this.clearFilter.emit() }] : [];
    // com outro filtro ligado, o "Só" se junta a ele (como escolher na cartela dos filtros)
    const along = this.filtered() ? ', junto do filtro de agora' : '';
    if (!only) filter.push({ id: 'categoria', label: `Só ${cat?.name ?? 'Sem categoria'}`, icon: ICON.filtrar, hint: `A fita e os gráficos só com esta categoria${along}`, run: () => this.onlyCategory.emit(e.category) });
    // cada pessoa com quem o gasto foi (você, não: é a fita de sempre), como no Por pessoa, numa leva só delas
    const who: MenuItem[] = [];
    for (const id of e.flow === 'saida' ? people : []) {
      const name = this.store.person(id)?.name;
      if (id === ME || persons.includes(id) || !name) continue;
      who.push({ id: `pessoa-${id}`, label: `Só ${name}`, icon: ICON.pessoa, hint: `A parte de ${name} em cada gasto${along}`, run: () => this.onlyPerson.emit(id) });
    }
    return [
      [...open, ...filter],
      who,
      // o fixo visto depois do mês em que nasceu pergunta antes (de quando em diante); o resto apaga com o Desfazer
      [{ id: 'apagar', label: 'Apagar o lançamento', icon: ICON.apagar, danger: true, dialog: !!e.monthly && this.month() > monthOfDay(e.date), run: () => void this.remove(e.id) }],
    ];
  });

  private async remove(id: string): Promise<void> {
    const row = this.rows().find((r) => r.entry.id === id);
    if (!row || !(await this.asking.entry(row.entry, this.month()))) return;
    if (this.open() === id) this.open.set(null);
    // a linha saiu da fita (o foco tinha voltado para ela): o foco vai para a de baixo, ou a de cima
    const ids = this.lines().map((l) => l.row.entry.id);
    focusAfterRemoval(this.host, ids, id, (n) => `.botao[data-lancamento="${CSS.escape(n)}"]`, '.ordem .tinta-pequena');
  }
}
