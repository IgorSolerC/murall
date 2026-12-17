import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, signal, viewChild } from '@angular/core';
import { ICON, IconModule } from '../ui/icons';
import { collage, SHELF_ORDERS, shelfColumns, shelfCompare, ShelfOrder } from '../core/clipping';
import { Desk } from '../core/desk';
import { g } from '../core/kinds';
import { Mural } from '../core/mural';
import { pageHeight } from '../core/notebook';
import { fold } from '../core/review';
import { ViewTransitions } from '../core/view-transitions';
import { ContextMenu, ContextMenuTrigger, MenuSections } from '../ui/context-menu';
import { EmptyState } from '../ui/empty-state';
import { DraftCard } from '../ui/draft-card';
import { focusAfterRemoval } from '../ui/focus';
import { SearchHighlight } from '../ui/search-highlight';
import { SearchStrip } from '../ui/search-strip';
import { SectionSwitch } from '../ui/section-switch';
import { PickMenu } from '../ui/pick-menu';


/**
 * Pra depois: o que foi guardado só com nome e capa, no mural aberto, esperando a opinião. Cada um é
 * uma folha arrancada e presa na parede, com o dia em que foi guardado no cabeçalho; as folhas
 * amarelam com o tempo, então quem espera há mais tempo aparece sozinho. Aqui cada folha tem lugar e
 * o mural fica só com o que já foi resenhado.
 */
@Component({
  selector: 'app-queue-page',
  imports: [PickMenu, ContextMenu, DraftCard, EmptyState, IconModule, SearchHighlight, SearchStrip, SectionSwitch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- o nome e a contagem estão no índice embaixo do topo (ui/area-bar.ts) -->
    <h1 class="sr-only">Pra depois</h1>

    @if (mural.draftCount()) {
      <!-- a pasta, como no mural: a busca, a ordem em tinta e, depois do picote, o que a busca achou -->
      <div class="pasta solta">
        <div class="pasta-linha">
          <app-section-switch />
          <app-search-strip
            class="pasta-busca"
            inputId="busca-fila"
            [glued]="true"
            label="Procurar na fila"
            placeholder="Procurar na fila…"
            [value]="query()"
            (valueChange)="query.set($event)"
          />

          <div class="pasta-controles">
            <div class="pasta-grupo" role="group" aria-label="Ordenar">
              <app-pick-menu label="Ordenar" say="Ordenar por" [options]="orders" [value]="order()" (picked)="sort($any($event))" />
            </div>
          </div>
        </div>

        <div class="pasta-linha pasta-baixo">
          @if (query().trim()) {
            <div class="pasta-estado">
              <p class="achados" aria-live="polite">
                <span>Mostrando {{ visible().length }} de {{ mural.draftCount() }}</span>
                <button type="button" class="tinta-link" (click)="query.set('')">Limpar</button>
              </p>
            </div>
          }
        </div>
      </div>

      @if (!visible().length) {
        <p class="none">{{ g(mural.profile(), 'Nenhum', 'Nenhuma') }} {{ mural.profile().singular }} da fila tem “{{ query().trim() }}” no nome.</p>
      }

      <h2 class="sr-only">Folhas</h2>
      <div class="sheets" [style.--colunas]="cols()" [appRealceBusca]="query()" realceEm="app-draft-card .title">
        @for (col of columns(); track $index) {
          <div class="coluna">
            @for (d of col; track d.id) {
              <app-draft-card [attr.data-ficha]="d.id" [draft]="d" [landing]="desk.landingId() === d.id" (opened)="desk.openDraft($event)" />
            }
          </div>
        }
      </div>
    } @else {
      <!-- a fila vazia: o cartão do mural vazio (ui/empty-state.ts) -->
      <app-empty-state [titulo]="g(mural.profile(), 'Nenhum', 'Nenhuma') + ' ' + mural.profile().singular + ' na fila'">
        <p>
          {{ mural.profile().finished }} Guarde aqui só o nome e a capa, e escreva a resenha quando der. Na hora de pregar,
          <strong>Salvar pra depois</strong> também manda para cá.
        </p>
        <div vazio-acoes>
          <button type="button" class="principal" (click)="desk.newDraft()" aria-keyshortcuts="n">
            <lucide-icon [img]="NoteIcon" [size]="16" aria-hidden="true" />
            Guardar {{ g(mural.profile(), 'um', 'uma') }} {{ mural.profile().singular }}
          </button>
        </div>
      </app-empty-state>
    }

    <!-- o botão direito (o dedo segurado, Shift+F10) numa folha: terminar a resenha ou tirar da fila -->
    <app-context-menu #menu [caption]="menuDraft()?.game?.name ?? ''" [sections]="menuSections()" (closed)="menuOn.set(null)" />
  `,
  styles: `
    :host {
      display: block;
    }

    .pasta {
      margin-bottom: 44px;
    }
    .none {
      font-family: var(--f-hand);
      font-size: 1.2rem;
      color: var(--wall-ink);
      overflow-wrap: anywhere;
    }

    /* ===== As folhas, em colagem: cada uma da sua largura, um tanto fora do prumo ===== */
    .sheets {
      display: grid;
      grid-template-columns: repeat(var(--colunas), minmax(0, 1fr));
      align-items: start;
      column-gap: 32px;
      padding-top: 14px;
    }
    app-draft-card {
      width: calc(var(--largura, 100) * 1%);
      margin-left: calc(var(--desvio, 0) * 1%);
      margin-bottom: var(--vao, 44px);
    }
    /* segurar o dedo numa folha abre o menu dela (ui/context-menu.ts): sem o balão do sistema nem a seleção junto */
    @supports selector(:popover-open) {
      app-draft-card {
        -webkit-touch-callout: none;
        user-select: none;
      }
    }

    @media (max-width: 559px) {
      .sheets {
        column-gap: 18px;
      }
    }
  `,
})
export class QueuePage {
  protected readonly mural = inject(Mural);
  protected readonly desk = inject(Desk);
  private readonly transitions = inject(ViewTransitions);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly g = g;
  protected readonly NoteIcon = ICON.praDepois;
  protected readonly orders = SHELF_ORDERS;

  /** Busca pelo nome, sem ligar para acento nem maiúscula; some ao sair da página. */
  protected readonly query = signal('');
  protected readonly order = signal<ShelfOrder>('recentes');
  protected readonly visible = computed(() => {
    const needle = fold(this.query().trim());
    const list = this.mural.drafts();
    const found = needle ? list.filter((d) => fold(d.game.name).includes(needle)) : list;
    return [...found].sort(shelfCompare(this.order()));
  });

  /** Quantas colunas cabem: folhas de pelo menos 168px, com 32px entre elas (duas no celular). */
  protected readonly cols = signal(6);
  protected readonly columns = computed(() => collage(this.visible(), this.cols(), pageHeight));

  private readonly host: HTMLElement;
  private readonly menu = viewChild.required<ContextMenu>('menu');
  /** A folha com o menu aberto. */
  protected readonly menuOn = signal<string | null>(null);
  protected readonly menuDraft = computed(() => this.mural.drafts().find((d) => d.id === this.menuOn()) ?? null);
  /** O que o toque na folha faz (terminar a resenha) e, sozinho no fim, tirar da fila, com o Desfazer. */
  protected readonly menuSections = computed<MenuSections>(() => {
    const d = this.menuDraft();
    if (!d) return [];
    return [
      [{ id: 'terminar', label: 'Terminar a resenha', icon: ICON.editar, dialog: true, run: () => this.desk.openDraft(d.id) }],
      [{ id: 'tirar', label: 'Tirar da fila', icon: ICON.apagar, danger: true, run: () => this.remove(d.id) }],
    ];
  });

  constructor() {
    const host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
    this.host = host;
    new ContextMenuTrigger({
      host,
      targets: 'app-draft-card[data-ficha]',
      keyOf: (box) => {
        const id = box.getAttribute('data-ficha');
        return id && this.mural.drafts().some((d) => d.id === id) ? id : null;
      },
      hold: true,
      isOpenFor: (id) => this.menu().isOpenFor(id),
      open: (id, box, x, y, by) => {
        this.menuOn.set(id);
        this.menu().show({ key: id, x, y, by, back: box.querySelector<HTMLElement>('.hit') });
      },
    });
    const measure = () => this.cols.set(shelfColumns(host.clientWidth, 168, 32));
    // "Ver na lista" ou um item novo chegando: se a busca esconde ele, a busca sai da frente
    effect(() => {
      const id = this.desk.landingId();
      if (id && this.query() && !this.visible().some((x) => x.id === id)) this.query.set('');
    });
    afterNextRender(() => {
      measure();
      const ro = new ResizeObserver(measure);
      ro.observe(host);
      this.destroyRef.onDestroy(() => ro.disconnect());
    });
  }

  /** Tira da fila (com o Desfazer); o foco vai para a folha vizinha, ou para o "Guardar" da fila vazia. */
  private remove(id: string): void {
    focusAfterRemoval(this.host, this.visible().map((d) => d.id), id, (n) => `app-draft-card[data-ficha="${CSS.escape(n)}"] .hit`, 'app-empty-state .principal, #busca-fila');
    this.desk.removeDraft(id);
  }

  protected sort(o: ShelfOrder): void {
    if (o === this.order()) return;
    this.transitions.run(() => this.order.set(o));
  }
}
