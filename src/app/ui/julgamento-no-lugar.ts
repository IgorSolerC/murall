import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, input, output, signal } from '@angular/core';
import { altoAVista } from './alto-a-vista';
import { mediaSignal } from './media';
import { RatedKey, SCORE_LABEL, formatScore, weightOf } from '../core/review';
import { ReviewStore } from '../core/review-store';
import { ICON, IconModule } from './icons';
import { BonusPicker, BonusSticker } from './bonus';
import { JudgeLabel } from './judge-label';
import { ScorePicker } from './score-picker';
import { Skulls } from './difficulty';
import { VerdictPicker } from './verdict';
import type { AnaliseRascunho } from './analise-rascunho';

/** As partes do julgamento que se abrem num papel solto: a nota final (com o veredito) e os bônus. */
export type ParteDoJulgamento = 'nota' | 'bonus';

/**
 * O julgamento da análise escrevendo na leitura (PLANO-TELA-UNICA-EM-TUDO.md, D4): no lugar da etiqueta do julgamento, a
 * mesma etiqueta com a média ao vivo, que abre a parte da nota final (a nota na mão e o veredito); as caveiras são a
 * etiqueta da Dificuldade (a parte dela abre embaixo delas, PLANO-ANALISE-TELA.md, D3); os adesivos dos bônus ficam onde estão, com um "Bônus" na ponta que abre o seletor deles. As
 * peças são as do editor de sempre (`app-judge-label`, `app-verdict-picker`, `app-bonus-picker`), no papel solto da linha.
 */
@Component({
  selector: 'app-julgamento-no-lugar',
  imports: [IconModule, JudgeLabel, Skulls, BonusSticker, BonusPicker, VerdictPicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './julgamento-no-lugar.html',
  styleUrl: './julgamento-no-lugar.scss',
})
export class JulgamentoNoLugar {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly store = inject(ReviewStore);

  readonly a = input.required<AnaliseRascunho>();
  /** O nome da obra (o título do seletor dos bônus). */
  readonly nome = input('');
  readonly sx = input('');
  /** Já tentou salvar: o que falta acende. */
  readonly tentou = input(false);
  /** A parte da Dificuldade está aberta (as caveiras são a etiqueta dela, PLANO-ANALISE-TELA.md, D3). */
  readonly dificuldadeAberta = input(false);
  /** As caveiras: abrem (ou fecham) a parte da Dificuldade, embaixo delas. */
  readonly dificuldade = output<void>();

  protected readonly PlusIcon = ICON.adicionar;
  protected readonly formatScore = formatScore;
  protected readonly aberta = signal<ParteDoJulgamento | null>(null);
  /** No celular o julgamento mora ao lado da capa (PLANO-ANALISE-TELA.md, D2): a palavra do veredito que não cabe vira só o
   *  ícone, como na ficha do mural (`fit` da etiqueta). */
  protected readonly estreito = mediaSignal('(max-width: 600px)');

  /** Os bônus próprios do mural e quantas fichas usam cada um (o seletor põe os mais usados primeiro). */
  protected readonly library = computed(() => this.store.customBonuses()[this.a().kind()]);
  protected readonly use = computed(() => {
    const use = new Map<string, number>();
    const kind = this.a().kind();
    for (const r of this.store.reviews()) {
      if (r.kind !== kind || !r.bonuses.length) continue;
      for (const b of r.bonuses) use.set(b.id, (use.get(b.id) ?? 0) + 1);
    }
    return use;
  });
  /** A nota na mão que não vale (fora de 0 a 11), já tentando salvar. */
  protected readonly notaErrada = computed(() => this.tentou() && this.a().overrideOn() && this.a().overrideValue() === null);

  /** Abre (ou fecha, se já aberta) uma parte; o foco vai para o primeiro campo dela. */
  abre(p: ParteDoJulgamento | null): void {
    this.aberta.set(p);
    if (!p) return;
    afterNextRender(
      () => {
        this.host.nativeElement.querySelector<HTMLElement>('.parte-solta :is(input, button)')?.focus();
        altoAVista(this.host.nativeElement.querySelector<HTMLElement>('.parte-solta'));
      },
      { injector: this.injector },
    );
  }

  protected alterna(p: ParteDoJulgamento): void {
    this.abre(this.aberta() === p ? null : p);
  }

  /** Fecha a parte aberta (o Pronto, o Esc), com o foco de volta no que a abriu. false: nada aberto. */
  fecha(): boolean {
    const p = this.aberta();
    if (!p) return false;
    this.aberta.set(null);
    this.host.nativeElement.querySelector<HTMLElement>(`[data-julgamento="${p}"]`)?.focus();
    return true;
  }

  protected setOverride(on: boolean): void {
    this.a().setOverride(on);
    if (on) afterNextRender(() => this.host.nativeElement.querySelector<HTMLInputElement>(`#leitura-nota-final${this.sx()}`)?.select(), { injector: this.injector });
  }
}

/**
 * O boletim da análise escrevendo na leitura (D4): cada linha dele, no mesmo lugar e na mesma ordem, vira o
 * `app-score-picker` da categoria, com o peso e o "Não tem". A nota que falta acende a linha dela.
 */
@Component({
  selector: 'app-boletim-no-lugar',
  imports: [ScorePicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let an = a();
    <div class="subs" role="group" aria-label="As notas">
      @for (k of an.categories(); track k) {
        <app-score-picker [attr.data-nota]="k" [class.falta]="tentou() && faltam().has(k)" [label]="labels[k]" [value]="an.scoreOf(k)" (valueChange)="an.setScore(k, $event)" [weight]="weightOf(an.weights(), k)" (weightChange)="an.setWeight(k, $event)" />
      }
    </div>
    @if (tentou() && an.missingScores().length) {
      <p class="field-error" role="alert">Dê uma nota de 0 a 10 para cada categoria que conta na média.</p>
    } @else if (tentou() && an.noneCounts()) {
      <p class="field-error" role="alert">Todas as categorias estão como “Não tem”. Deixe ao menos uma contar na média.</p>
    }
  `,
  styleUrl: './julgamento-no-lugar.scss',
})
export class BoletimNoLugar {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly a = input.required<AnaliseRascunho>();
  readonly tentou = input(false);
  protected readonly labels = SCORE_LABEL;
  protected readonly weightOf = weightOf;
  protected readonly faltam = computed(() => new Set<RatedKey>(this.a().missingScores()));

  /** O foco na primeira nota que falta (ou, com tudo "Não tem", no peso da primeira). */
  focaOQueFalta(): void {
    const k = this.a().missingScores()[0];
    const root = this.host.nativeElement;
    (k ? root.querySelector<HTMLElement>(`[data-nota="${k}"] input`) : root.querySelector<HTMLElement>('select'))?.focus();
  }
}
