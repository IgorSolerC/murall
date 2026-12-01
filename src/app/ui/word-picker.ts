import { ChangeDetectionStrategy, Component, computed, input, output, signal, viewChild } from '@angular/core';
import { Word } from '../core/dictionary/dictionary';
import { toHiragana } from '../core/dictionary/kana';
import { DrillChoice, StudyDrillPicker } from './study-drill-picker';
import { WordFilters } from './word-filters';

/**
 * Escolher palavras do Dicionário Japonês (uma ou várias): a folha do "Escolher os flashcards"
 * (ui/study-drill-picker.ts) com os filtros do dicionário ao lado (ui/word-filters.ts). O Treino do dicionário, o widget
 * Palavra e o widget Treino usam a mesma.
 */
@Component({
  selector: 'app-word-picker',
  imports: [StudyDrillPicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-study-drill-picker
      [heading]="heading()"
      [lead]="lead()"
      [cards]="choices()"
      [initial]="initial()"
      [units]="['escolhida', 'escolhidas', 'Nenhuma palavra', 'Palavras']"
      searchLabel="Procurar palavra"
      action="Pronto"
      [sorted]="false"
      [allowNone]="true"
      [max]="max()"
      [filters]="filters"
      [(query)]="query"
      (chosen)="chosen.emit($event)"
      (closed)="closed.emit()"
    />
  `,
})
export class WordPicker {
  readonly words = input.required<readonly Word[]>();
  readonly initial = input<readonly string[]>([]);
  readonly heading = input('Escolher as palavras');
  readonly lead = input('');
  /** Até quantas se escolhem. */
  readonly max = input<number>(Infinity);
  /** As escolhidas (ids), na ordem da lista. */
  readonly chosen = output<string[]>();
  readonly closed = output<void>();

  protected readonly query = signal('');
  protected readonly filters = new WordFilters(this.words, this.query);
  private readonly picker = viewChild(StudyDrillPicker);

  protected readonly choices = computed<DrillChoice[]>(() =>
    this.words().map((w) => ({
      note: w.id,
      title: w.meaning,
      glyph: w.text,
      meta: `${w.reading !== w.text ? w.reading + ' · ' : ''}${w.romaji}${w.jlpt !== '-' ? ' · ' + w.jlpt : ''}`,
      stock: '',
      icon: null,
      search: `${w.text} ${toHiragana(w.reading)}`,
    })),
  );

  close(): void {
    this.picker()?.close();
  }
}
