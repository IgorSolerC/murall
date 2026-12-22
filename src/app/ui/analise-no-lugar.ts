import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, input, output } from '@angular/core';
import { PickedGame, RatedKey, SCORE_LABEL, formatScore, weightOf } from '../core/review';
import { ReviewStore } from '../core/review-store';
import { ICON, IconModule } from './icons';
import { BonusPicker } from './bonus';
import { CoverSleeve } from './cover-sleeve';
import { RecordCover } from './record-cover';
import { ScorePicker } from './score-picker';
import { VerdictPicker } from './verdict';
import type { AnaliseRascunho } from './analise-rascunho';
import type { NotaRascunho } from './nota-rascunho';

/**
 * A análise escrevendo na leitura (PLANO-ANALISE-NOVA.md, o desenho do dono em 22/dez), embaixo da linha das etiquetas (o
 * status, a data, as horas, a dificuldade, a capa e quem vê: `LinhaDaNota`, a mesma das anotações): a capa com as notas e
 * os bônus ao lado, e o fecho, a nota final com os cinco vereditos à mostra ("ninguém achou o botão" dele).
 */
@Component({
  selector: 'app-analise-no-lugar',
  imports: [IconModule, BonusPicker, CoverSleeve, RecordCover, ScorePicker, VerdictPicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './analise-no-lugar.html',
  styleUrl: './analise-no-lugar.scss',
})
export class AnaliseNoLugar {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly store = inject(ReviewStore);

  readonly a = input.required<AnaliseRascunho>();
  readonly nota = input.required<NotaRascunho>();
  /** A obra como está agora (sem nenhuma, a vazia: a capa de "?"). */
  readonly obra = input.required<PickedGame>();
  /** O sufixo dos ids (duas leituras lado a lado). */
  readonly sx = input('');
  /** Já tentou salvar: o que falta acende. */
  readonly tentou = input(false);

  /** A capa (ou o botão dela) foi tocada: quem usa abre a parte da Capa, ou a busca da obra, sem nenhuma. */
  readonly capa = output<void>();

  protected readonly ImagemIcon = ICON.imagem;
  protected readonly labels = SCORE_LABEL;
  protected readonly weightOf = weightOf;
  protected readonly formatScore = formatScore;

  protected readonly faltam = computed(() => new Set<RatedKey>(this.a().missingScores()));
  /** A nota na mão que não vale (fora de 0 a 11), já tentando salvar. */
  protected readonly notaErrada = computed(() => this.tentou() && this.a().overrideOn() && this.a().overrideValue() === null);

  /** Os bônus próprios do mural e quantas fichas usam cada um (o seletor põe os mais usados primeiro). */
  protected readonly library = computed(() => this.store.customBonuses()[this.a().kind()]);
  protected readonly use = computed(() => {
    const use = new Map<string, number>();
    const kind = this.a().kind();
    for (const r of this.store.reviews()) {
      if (r.kind !== kind) continue;
      for (const b of r.bonuses) use.set(b.id, (use.get(b.id) ?? 0) + 1);
    }
    return use;
  });

  /** A nota final na mão (com o cursor nela, já com a média escrita) ou de volta à média. */
  protected naMao(on: boolean): void {
    this.a().setOverride(on);
    afterNextRender(
      () => {
        if (on) this.acha<HTMLInputElement>('.campo-nota input')?.select();
        else this.acha('.nota-final .acao')?.focus();
      },
      { injector: this.injector },
    );
  }

  private acha<T extends HTMLElement = HTMLElement>(s: string): T | null {
    return this.host.nativeElement.querySelector<T>(s);
  }

  /** O cursor no que falta, com a linha dele no meio da tela. */
  private leva(campo: HTMLElement | null, linha: HTMLElement | null): void {
    linha?.scrollIntoView({ block: 'center' });
    campo?.focus({ preventScroll: true });
  }

  /** A primeira nota que falta (ou, com tudo "Não tem", o peso da primeira). */
  focaNotas(): void {
    const k = this.a().missingScores()[0];
    const linha = this.acha(k ? `[data-nota="${k}"]` : 'app-score-picker');
    this.leva(linha?.querySelector<HTMLElement>(k ? 'input' : 'select') ?? null, linha);
  }

  focaNotaFinal(): void {
    this.leva(this.acha('.campo-nota input'), this.acha('.fecho'));
  }
}
