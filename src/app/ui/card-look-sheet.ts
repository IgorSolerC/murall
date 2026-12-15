import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { CardLook, LOOK_PARTS, adjustsOf, LookChange, LookPart, lookFrom, lookPartKey, mixedParts, withLookParts } from '../core/card-look';
import { Review, isNote } from '../core/review';
import { plural } from '../core/text';
import { pinningFor } from '../core/wall-physics';
import { BackdropClose, OwnCancel } from './backdrop-close';
import type { KitTab } from './card-kit';
import { Confirm } from './confirm';
import { ICON, IconModule } from './icons';
import { KIT_TAB_PARTS, KitLook, LookKit, lookSummary } from './kit-look';
import { mediaSignal } from './media';
import { MiniCartolina } from './mini-cartolina';
import { ReviewCard } from './review-card';
import { SaveKey } from './save-key';
import { WindowGrid } from './window-grid';

/** O que "Só a cartolina" tira: tudo, menos a cor. */
const LAYERS = LOOK_PARTS.filter((p) => p !== 'stock');

/**
 * A cartolina das marcadas (PLANO-ESTETICA-EM-MASSA.md, 3): o estojo do editor para várias fichas de uma vez, no
 * leiaute da folha Card padrão do Kanban. À esquerda, uma delas grande e, embaixo, todas em miniatura, mudando ao vivo
 * (só as que estão à vista montam); tocar numa a põe na grande. Só muda o que a pessoa mexe: cada parte mexida vira
 * uma etiqueta em cima do estojo, e o × a deixa como está. Nada é gravado aqui: a escolha volta para a folha "Editar
 * as marcadas", e vai no Aplicar dela.
 */
@Component({
  selector: 'app-card-look-sheet',
  imports: [BackdropClose, OwnCancel, IconModule, LookKit, MiniCartolina, ReviewCard, SaveKey, WindowGrid],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialog class="sheet modelo" [attr.aria-labelledby]="uid + '-t'" (close)="closed.emit()" (ownCancel)="leave($event)" (backdropClose)="leave()">
      <div class="ficha cartolina" [style.--stock]="'var(--stock-' + headStock() + ')'" [attr.data-cor]="headStock()">
        <header class="head">
          <div class="titulos">
            <h2 [id]="uid + '-t'">{{ title() }}</h2>
            <p class="sub">Só muda o que você escolher; o resto de cada uma fica como está</p>
          </div>
          <button type="button" class="icon-btn fecha" aria-label="Fechar sem mudar" (click)="leave()">
            <lucide-icon [img]="CloseIcon" [size]="22" aria-hidden="true" />
          </button>
        </header>

        <div class="corpo">
          <div class="previa">
            <div class="lado parede">
              <div class="grande" inert>
                <app-review-card [review]="shown()" [compact]="true" [preview]="true" />
              </div>
              @if (notes().length > 1) {
                <app-window-grid class="todas" role="group" [attr.aria-label]="'As ' + count() + ' como vão ficar'" [items]="notes()" [cell]="cell()" [style.--vaga-l.px]="cell()[0]" [style.--vaga-a.px]="cell()[1]" [side]="narrow()" [keep]="at()" (keydown)="onKey($event)">
                  <ng-template let-r let-i="index">
                    <button
                      type="button"
                      class="mini"
                      [class.on]="at() === i"
                      [attr.aria-pressed]="at() === i"
                      [attr.aria-label]="r.game.name || 'Sem título'"
                      [attr.title]="r.game.name"
                      [attr.tabindex]="at() === i ? 0 : -1"
                      (click)="picked.set(i)"
                    >
                      <span class="mini-papel"><app-mini-cartolina [review]="dressed(r)" /></span>
                    </button>
                  </ng-template>
                </app-window-grid>
              }
            </div>
          </div>

          <div class="estojo-lado parede">
            <div class="mudancas">
              @for (c of summary(); track c.tab) {
                <span class="mudanca">
                  <button type="button" class="mudanca-nome" [attr.aria-label]="c.label + ': abrir no estojo'" (click)="kitView().show(c.tab)">{{ c.label }}</button>
                  <button type="button" class="mudanca-tira" [attr.aria-label]="'Deixar como está: ' + c.label" title="Deixar como está" (click)="keep(c.tab)">
                    <lucide-icon [img]="CloseIcon" [size]="14" aria-hidden="true" />
                  </button>
                </span>
              } @empty {
                <p class="mudancas-vazio">Nada mudado ainda: o que você escolher aparece aqui</p>
              }
              @if (hasLayers()) {
                <button type="button" class="limpar" title="Tira de todas tudo o que está por cima da cor" (click)="clearLayers()">
                  <lucide-icon [img]="ClearIcon" [size]="15" aria-hidden="true" />
                  Só a cartolina
                </button>
              }
            </div>
            <app-look-kit #kit class="estojo-todas" [scroll]="!narrow()" [kit]="look" [id]="notes()[at()].id" [pinColor]="pinColor()" [mixed]="mixed()" (touched)="touch($event)" />
          </div>
        </div>

        <footer class="foot">
          <p class="pe-dica">Cada uma ganha o próprio traço: o mesmo rabisco ou mancha cai num lugar diferente. Vale quando você aplicar.</p>
          <div class="actions">
            <button type="button" class="papel" (click)="leave()">Cancelar</button>
            <button type="button" class="btn-ink" appSaveKey (click)="finish()">Pronto</button>
          </div>
        </footer>
      </div>
    </dialog>
  `,
  // só o arquivo dela: a folha Card padrão do Kanban foi para a janela limpa (15/dez/2026), e as regras de antes, que
  // esta ainda usa, moram em card-look-sheet.scss (carregar as duas encolhia o estojo a nada)
  styleUrl: './card-look-sheet.scss',
})
export class CardLookSheet {
  private static n = 0;
  protected readonly uid = `cartolinas-${++CardLookSheet.n}`;
  private readonly confirm = inject(Confirm);

  /** As fichas (sem os canvas, que não são cartolina). */
  readonly notes = input.required<readonly Review[]>();
  /** O que já tinha sido escolhido nesta folha, sem aplicar ainda. */
  readonly change = input<LookChange | undefined>(undefined);
  /** Pronto: o que mudar (undefined: nada). */
  readonly done = output<LookChange | undefined>();
  readonly closed = output<void>();

  protected readonly CloseIcon = ICON.fechar;
  protected readonly ClearIcon = ICON.recomecar;
  /** O tamanho da vaga de cada miniatura: com poucas fichas, maiores (duas por fileira no computador). */
  protected readonly cell = computed(() => (!this.narrow() && this.notes().length <= 10 ? ([126, 104] as const) : ([66, 58] as const)));
  /** Tela estreita ou baixa (o celular, também deitado): a folha rola inteira, a parede em cima do estojo (o mesmo limite no .scss). */
  protected readonly narrow = mediaSignal('(max-width: 720px), (max-height: 560px)');
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly kitView = viewChild.required<LookKit>('kit');
  private readonly grid = viewChild(WindowGrid);

  protected readonly look = new KitLook();
  /** As partes em que a pessoa mexeu. */
  private readonly touched = signal<ReadonlySet<LookPart>>(new Set());
  /** A que está na ficha grande. */
  protected readonly picked = signal(0);
  protected readonly at = computed(() => Math.min(this.picked(), this.notes().length - 1));

  protected readonly count = computed(() =>
    this.notes().every(isNote) ? plural(this.notes().length, 'anotação', 'anotações') : plural(this.notes().length, 'ficha', 'fichas'),
  );
  protected readonly title = computed(() => (this.notes().length === 1 ? 'A cartolina' : `A cartolina das ${this.count()}`));

  /** As partes em que as fichas diferem. */
  private readonly differ = computed(() => mixedParts(this.notes()));
  /** As que ainda dizem "Várias". */
  protected readonly mixed = computed<ReadonlySet<LookPart>>(() => {
    const t = this.touched();
    const settled = this.settled();
    return new Set([...this.differ()].filter((p) => !t.has(p) && !settled.has(p)));
  });
  /**
   * Escolhida uma estampa (ou um rabisco) onde elas diferiam, ou outra no lugar da que todas têm, os ajustes dela são
   * os do estojo, em todas (`withLookParts` troca os ajustes junto com a camada).
   */
  private readonly settled = computed(() => {
    const look = this.look.look();
    const base = this.base();
    const layers = (['pattern', 'scribble'] as const).filter((l) => this.touched().has(l) && (this.differ().has(l) || look[l] !== base[l]));
    return new Set(layers.flatMap(adjustsOf));
  });
  /** De onde o estojo parte: o que elas têm igual (a cor, onde difere, é a da primeira, só para pintar os retalhos). */
  private readonly base = computed<CardLook>(() => {
    const list = this.notes();
    const first = list[0];
    // a estampa e o rabisco iguais trazem os ajustes da primeira; o que difere fica em branco
    const parts = LOOK_PARTS.filter((p) => !this.differ().has(p));
    return { ...withLookParts({} as CardLook, { look: lookFrom(first), parts }), stock: pinningFor(first.id, first.stock).stock };
  });

  /** O que vai mudar: só as partes mexidas e, onde elas são iguais, só se ficou diferente do que têm. */
  protected readonly result = computed<LookChange>(() => {
    const look = this.look.look();
    const base = this.base();
    const parts = LOOK_PARTS.filter((p) => this.settled().has(p) || (this.touched().has(p) && (this.differ().has(p) || lookPartKey(look, p, true) !== lookPartKey(base, p, true))));
    return { look, parts, base };
  });
  protected readonly summary = computed(() => lookSummary(this.result()));
  /** As fichas com a mudança, guardadas até ela mudar (só se pergunta das que estão à vista). */
  private readonly wearing = computed(() => ({ change: this.result(), done: new Map<string, Review>() }));
  protected dressed(r: Review): Review {
    const w = this.wearing();
    let out = w.done.get(r.id);
    if (!out) w.done.set(r.id, (out = w.change.parts.length ? withLookParts(r, w.change) : r));
    return out;
  }

  protected readonly shown = computed(() => this.dressed(this.notes()[this.at()]));
  protected readonly headStock = computed(() => pinningFor(this.shown().id, this.shown().stock).stock);
  protected readonly pinColor = computed(() => pinningFor(this.shown().id, this.look.stock()).pinColor);
  /** Alguma tem (ou vai ter) algo por cima da cor. */
  protected readonly hasLayers = computed(() => {
    const m = this.mixed();
    return LAYERS.some((p) => m.has(p)) || Object.keys(this.look.look()).some((k) => k !== 'stock' && k !== 'scribbleInk');
  });

  constructor() {
    afterNextRender(() => {
      const before = this.change();
      this.look.load(before?.look ?? this.base());
      this.touched.set(new Set(before?.parts ?? []));
      const el = this.dialog().nativeElement;
      el.showModal();
      el.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
    });
  }

  protected touch(p: LookPart): void {
    this.touched.update((t) => new Set(t).add(p));
  }

  /** "Deixar como está": a aba volta ao que cada ficha tem. */
  protected keep(tab: KitTab): void {
    const gone = new Set(KIT_TAB_PARTS[tab]);
    this.look.load(withLookParts(this.look.look(), { look: this.base(), parts: [...gone] }));
    this.touched.update((t) => new Set([...t].filter((p) => !gone.has(p))));
    // o × some: o foco vai para o estojo, na aba dela
    this.kitView().show(tab);
    this.focusTab();
  }

  private focusTab(): void {
    setTimeout(() => this.dialog().nativeElement.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus());
  }

  /** "Só a cartolina", como no editor: a cor de cada uma fica, o resto sai de todas. */
  protected clearLayers(): void {
    this.look.load({ stock: this.look.stock() });
    this.touched.update((t) => new Set([...t, ...LAYERS]));
    // o botão some: o foco vai para o estojo
    this.focusTab();
  }

  /** As setas andam pelas miniaturas. */
  protected onKey(e: KeyboardEvent): void {
    const grid = this.grid();
    if (!grid) return;
    const row = this.narrow() ? 1 : grid.perRow();
    const step = ({ ArrowRight: 1, ArrowLeft: -1, ArrowDown: row, ArrowUp: -row } as Record<string, number>)[e.key];
    const last = this.notes().length - 1;
    const to = step ? this.at() + step : e.key === 'Home' ? 0 : e.key === 'End' ? last : -1;
    if (to < 0 || to > last) return;
    e.preventDefault();
    this.picked.set(to);
    grid.focus(to);
  }

  protected finish(): void {
    const r = this.result();
    this.done.emit(r.parts.length ? r : undefined);
    this.close();
  }

  /** Cancelar, o X, o Esc e o toque fora: com algo mexido desde que abriu, pergunta antes. */
  protected async leave(e?: Event): Promise<void> {
    e?.preventDefault();
    const key = (c?: LookChange) => (c?.parts.length ? JSON.stringify([c.parts, c.parts.map((p) => lookPartKey(c.look, p, true))]) : '');
    if (key(this.result()) !== key(this.change())) {
      const sure = await this.confirm.ask({
        title: 'Descartar o que você escolheu?',
        text: 'As cartolinas ficam como estavam antes de abrir esta folha.',
        confirm: 'Descartar',
        cancel: 'Continuar',
        icon: null,
        tone: 'neutro',
      });
      if (!sure) return;
    }
    this.close();
  }

  private close(): void {
    const el = this.dialog().nativeElement;
    if (el.open) el.close();
  }
}
