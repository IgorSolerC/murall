import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, input, linkedSignal, model, output, viewChild } from '@angular/core';
import { LucideIconData } from 'lucide-angular';
import { fold, nameCollator } from '../core/text';
import { BackdropClose } from './backdrop-close';
import { ICON, IconModule } from './icons';
import { PickerFacets, PickerFilters } from './picker-filters';
import { Pin } from './pin';

/** Um flashcard na lista do "Escolher quais": a frente, o que dizer embaixo e a cor da cartolina. */
export interface DrillChoice {
  note: string;
  title: string;
  /** O subtítulo da frente, quando tem. */
  subtitle?: string;
  /** O nível, e o baralho quando o treino junta vários. */
  meta: string;
  stock: string;
  /** O ícone do baralho, na cartolina pequena. */
  icon: LucideIconData | null;
  /** A palavra japonesa, no lugar da cartolina pequena (o Treino do dicionário: o que importa é a palavra). */
  glyph?: string;
  /** O que mais a busca acha, além do nome, do subtítulo e do que vem embaixo (o romaji, a leitura em hiragana). */
  search?: string;
}

/**
 * O "Escolher quais" do Treinar: a lista de todos os flashcards do baralho (ou do grupo, ou de tudo), para
 * marcar com quais treinar. É a mesma folha do "Escolher fichas" do perfil (profile-picker.scss): a busca em
 * cima, uma linha por flashcard com a marca redonda, e no pé quantos foram marcados. "Treinar" abre a mesa com
 * eles; nada da escolha fica guardado. O Treino do dicionário (ui/word-drill-setup.ts) usa a mesma folha para
 * escolher as palavras, com as palavras dele (`heading`, `lead`, `units`, `noun`, `action`) e a palavra japonesa na
 * linha (`glyph`). Com `filters` (o seletor de palavras, ui/word-picker.ts), a busca e a lista vão dentro da folha de
 * filtros do "Escolher a nota" (ui/picker-filters.ts): quem filtra, procura e ordena é ela.
 */
@Component({
  selector: 'app-study-drill-picker',
  imports: [BackdropClose, IconModule, NgTemplateOutlet, PickerFilters, Pin],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- as teclas ficam aqui: a página por baixo não ouve o Esc nem o que se digita -->
    <dialog #dialog class="sheet escolher" aria-labelledby="treino-titulo" (close)="closed.emit()" (backdropClose)="close()" (keydown)="$event.stopPropagation()">
      <div class="ficha cartolina" data-cor="amarelo">
        <app-pin class="pin" />
        <header class="head">
          <div>
            <h2 id="treino-titulo">{{ heading() }}</h2>
            <p class="para">{{ lead() ?? 'Para treinar em ' + place() + '. O treino não conta no progresso.' }}</p>
          </div>
          <button type="button" class="icon-btn" aria-label="Fechar" (click)="close()">
            <lucide-icon [img]="CloseIcon" [size]="22" aria-hidden="true" />
          </button>
        </header>

        @if (filters(); as f) {
          <app-picker-filters [filters]="f">
            <div class="linha-busca" ngProjectAs=".busca"><ng-container *ngTemplateOutlet="procurar" /></div>
            <ng-container *ngTemplateOutlet="escolhas" />
          </app-picker-filters>
        } @else {
          <div class="ferramentas">
            <div class="linha-busca"><ng-container *ngTemplateOutlet="procurar" /></div>
          </div>
          <ng-container *ngTemplateOutlet="escolhas" />
        }

        <ng-template #procurar>
            <label class="busca">
              <lucide-icon [img]="SearchIcon" [size]="18" aria-hidden="true" />
              <span class="sr-only">{{ searchLabel() }}</span>
              <input #search type="search" autocomplete="off" [placeholder]="searchLabel()" [value]="query()" (input)="query.set($any($event.target).value)" />
            </label>
            @if (!filters()) {
              <ng-container *ngTemplateOutlet="marcar" />
            }
        </ng-template>

        <!-- marcar ou desmarcar de uma vez o que a busca (e os filtros) mostram; com os filtros, em cima da lista -->
        <ng-template #marcar>
          @if (shown().length) {
            <button type="button" class="btn-quiet todos" (click)="toggleShown()">
              {{ allShown() ? 'Desmarcar' : 'Marcar' }} {{ shown().length === cards().length ? (filters() ? 'todas' : 'todos') : (filters() ? 'estas ' : 'estes ') + shown().length }}
            </button>
          }
        </ng-template>

        <ng-template #escolhas>
        <div class="body">
          @if (filters()) {
            <p class="linha-todos"><ng-container *ngTemplateOutlet="marcar" /></p>
          }
          <ul class="lista" [attr.aria-label]="units()[3]">
            @for (c of shown(); track c.note) {
              @let on = picked().has(c.note);
              <li>
                <label class="item" [class.on]="on">
                  <input type="checkbox" [checked]="on" (change)="toggle(c.note)" />
                  @if (c.glyph) {
                    <span class="glifo" lang="ja">{{ c.glyph }}</span>
                  } @else {
                    <span class="capa folhinha" [style.--stock]="'var(--stock-' + c.stock + ')'" [attr.data-cor]="c.stock" aria-hidden="true">
                      @if (c.icon) {
                        <lucide-icon [img]="c.icon" [size]="18" aria-hidden="true" />
                      }
                    </span>
                  }
                  <span class="texto">
                    <span class="nome">
                      {{ c.title }}
                      @if (c.subtitle) {
                        <span class="sub"> · {{ c.subtitle }}</span>
                      }
                    </span>
                    <span class="meta">{{ c.meta }}</span>
                  </span>
                  <span class="marca" aria-hidden="true">
                    <lucide-icon [img]="CheckIcon" [size]="16" aria-hidden="true" />
                  </span>
                </label>
              </li>
            } @empty {
              <li class="nada">
                {{ units()[2] }} @if (filters()?.active()) {com esses filtros@if (query().trim()) { e “{{ query().trim() }}”}} @else {com “{{ query().trim() }}”}.
              </li>
            }
          </ul>
        </div>
        </ng-template>

        <footer class="foot">
          <p class="conta" [class.demais]="over()" aria-live="polite">{{ picked().size }} {{ picked().size === 1 ? units()[0] : units()[1] }}@if (over()) {: cabem até {{ max() }}}</p>
          <div class="actions">
            <button type="button" class="btn-quiet" (click)="close()">Cancelar</button>
            <button type="button" class="btn-ink" [disabled]="(!picked().size && !allowNone()) || over()" (click)="start()">
              <lucide-icon [img]="TrainIcon" [size]="18" aria-hidden="true" />
              {{ action() }}
            </button>
          </div>
        </footer>
      </div>
    </dialog>
  `,
  styleUrls: ['./profile-picker.scss', './card-picker.scss', './study-drill-picker.scss'],
})
export class StudyDrillPicker {
  /** Todos os flashcards do que se treina. */
  readonly cards = input.required<readonly DrillChoice[]>();
  /** O baralho, o grupo ou "todos os baralhos", na frase do alto. */
  readonly place = input('');
  /** O título da folha. */
  readonly heading = input('Escolher os flashcards');
  /** A frase do alto, no lugar da do treino dos Flashcards (que diz o `place`). */
  readonly lead = input<string | null>(null);
  /** As palavras da folha: o escolhido e os escolhidos no pé, o "Nenhum … com" da busca e o nome da lista. */
  readonly units = input<readonly [string, string, string, string]>(['escolhido', 'escolhidos', 'Nenhum flashcard', 'Flashcards']);
  readonly searchLabel = input('Procurar pelo nome');
  /** O nome do botão do pé. */
  readonly action = input('Treinar');
  /** Os já marcados ao abrir. */
  readonly initial = input<readonly string[]>([]);
  /** Ordenar de A a Z pelo nome (os flashcards); sem, fica a ordem de quem chama (as palavras, na do dicionário). */
  readonly sorted = input(true);
  /** Pode terminar sem nenhum marcado (o Treino do dicionário: desmarcar tudo é uma escolha). */
  readonly allowNone = input(false);
  /** Até quantos se marcam (com mais, o pé diz e não deixa terminar). */
  readonly max = input<number>(Infinity);
  /** Os filtros ao lado da lista: quem filtra, procura e ordena (o `note` de cada cartão é o `id` do que ele mostra). */
  readonly filters = input<PickerFacets | null>(null);
  /** Os escolhidos, quando a pessoa aperta Treinar. */
  readonly chosen = output<string[]>();
  readonly closed = output<void>();

  protected readonly CloseIcon = ICON.fechar;
  protected readonly SearchIcon = ICON.buscar;
  protected readonly CheckIcon = ICON.pronto;
  protected readonly TrainIcon = ICON.alvo;
  readonly query = model('');
  /** Os marcados: começa com os `initial`. */
  protected readonly picked = linkedSignal<ReadonlySet<string>>(() => new Set(this.initial()));
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly search = viewChild.required<ElementRef<HTMLInputElement>>('search');

  protected readonly over = computed(() => this.picked().size > this.max());
  private readonly byNote = computed(() => new Map(this.cards().map((c) => [c.note, c])));

  /** De A a Z pela frente, filtrados pela busca (sem acento e sem caixa, no nome e no que vem embaixo). */
  protected readonly shown = computed(() => {
    const f = this.filters();
    if (f) return (f.matching() as readonly { id: string }[]).flatMap((x) => this.byNote().get(x.id) ?? []);
    const q = fold(this.query().trim());
    const list = q ? this.cards().filter((c) => fold(`${c.title} ${c.subtitle ?? ''} ${c.meta} ${c.search ?? ''}`).includes(q)) : [...this.cards()];
    return this.sorted() ? list.sort((a, b) => nameCollator.compare(a.title, b.title)) : list;
  });
  protected readonly allShown = computed(() => {
    const on = this.picked();
    return this.shown().every((c) => on.has(c.note));
  });

  constructor() {
    afterNextRender(() => {
      this.dialog().nativeElement.showModal();
      this.search().nativeElement.focus();
    });
  }

  close(): void {
    const el = this.dialog().nativeElement;
    if (el.open) el.close();
  }

  protected toggle(note: string): void {
    this.picked.update((s) => {
      const next = new Set(s);
      if (!next.delete(note)) next.add(note);
      return next;
    });
  }

  protected toggleShown(): void {
    const all = this.allShown();
    const notes = this.shown().map((c) => c.note);
    this.picked.update((s) => {
      const next = new Set(s);
      for (const n of notes) {
        if (all) next.delete(n);
        else next.add(n);
      }
      return next;
    });
  }

  protected start(): void {
    const on = this.picked();
    if ((!on.size && !this.allowNone()) || this.over()) return;
    // na ordem da lista (o treino embaralha de qualquer jeito)
    this.chosen.emit(this.cards().filter((c) => on.has(c.note)).map((c) => c.note));
    this.close();
  }
}
