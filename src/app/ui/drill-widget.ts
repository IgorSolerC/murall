import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal } from '@angular/core';
import { leTreino } from '../../../contrato/api-v1/widgets-dicionario';
import { DAY_MS, daysAgoLabel, localDay, parseDay } from '../core/dates';
import { WAY_INFO } from '../core/dictionary/drill';
import { DrillResult, DrillResults, drillPlace } from '../core/dictionary/drill-results';
import { detailsSaid, poolOf, setupOf, waysSaid, wordsSaid } from '../core/dictionary/drill-widget';
import { DictionaryMarks, markLookup } from '../core/dictionary/marks-store';
import { dictionaryWords } from '../core/dictionary/words';
import { inlineField } from '../core/widgets';
import { loadKleeOne } from './font-sheet';
import { ICON, IconModule } from './icons';
import { snapToLines } from './line-snap';
import { WordDesk } from './word-desk';

let uid = 0;

/**
 * O widget TREINO (PLANO-WIDGETS-DICIONARIO.md, seção 4): um treino do Dicionário Japonês já montado, colado no texto.
 * Três jeitos: a **Folha** de papel de arroz (o carimbo 練習, o que ele treina e a lista das palavras), a **Ema** (a
 * plaquinha de madeira dos templos, onde o estudante escreve o pedido antes da prova) e a **Faixa** (uma linha só).
 *
 * Treinar abre a mesa do Treino (ui/word-drill.ts) por cima de tudo, com a montagem escrita: quem lê faz o treino, e não
 * mexe nele. As palavras escolhidas são exatamente elas para quem quer que leia; "de: aprendidas" são as de quem treina.
 * Terminado o treino inteiro, o carimbo 済 guarda o resultado, de quem treinou e neste aparelho
 * (core/dictionary/drill-results.ts). Sem nenhuma palavra, o botão apaga e a peça diz por quê.
 */
@Component({
  selector: 'app-drill-widget',
  imports: [IconModule, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(click)': 'stay($event)' },
  template: `
    @let s = spec();
    <div class="lugar">
      <article [class]="'treino jeito-' + s.jeito" data-colado [attr.aria-label]="'Treino de japonês' + (s.titulo ? ': ' + s.titulo : '')">
        @switch (s.jeito) {
          @case ('faixa') {
            <span class="hanko" lang="ja" aria-hidden="true">練習</span>
            <div class="faixa-texto">
              <p class="nome-treino"><ng-container *ngTemplateOutlet="nome" /></p>
              <p class="resumo"><ng-container *ngTemplateOutlet="selos" /> {{ said() }}</p>
            </div>
            <ng-container *ngTemplateOutlet="feito" />
            <ng-container *ngTemplateOutlet="botao" />
          }
          @case ('ema') {
            <span class="cordao" aria-hidden="true"><svg viewBox="0 0 64 44"><path d="M32 43C22 30 14 14 22 6s16-4 20 2-2 22-10 35" /><circle cx="32" cy="6" r="4.5" /></svg></span>
            <div class="madeira">
              <span class="hanko" lang="ja" aria-hidden="true">練習</span>
              <p class="nome-treino"><ng-container *ngTemplateOutlet="nome" /></p>
              <p class="resumo"><ng-container *ngTemplateOutlet="selos" /> {{ said() }}</p>
              <ng-container *ngTemplateOutlet="botao" />
              <ng-container *ngTemplateOutlet="feito" />
            </div>
          }
          @default {
            <header class="cabeca">
              <span class="hanko" lang="ja" aria-hidden="true">練習</span>
              <div class="cabeca-texto">
                <p class="nome-treino"><ng-container *ngTemplateOutlet="nome" /></p>
                <p class="resumo"><ng-container *ngTemplateOutlet="selos" /> {{ ways() }}</p>
              </div>
              <ng-container *ngTemplateOutlet="feito" />
            </header>
            <div class="acao">
              <ng-container *ngTemplateOutlet="botao" />
              <p class="conta">{{ said() }}</p>
            </div>
            @if (s.lista !== 'sem' && s.palavras.length && pool().length) {
              <div class="lista">
                <button type="button" class="abre-lista tocavel" [attr.aria-expanded]="listOpen()" [attr.aria-controls]="id" (click)="listOpen.set(!listOpen())">
                  <lucide-icon [img]="ChevronIcon" [size]="15" aria-hidden="true" />
                  {{ listOpen() ? 'Esconder as palavras' : 'Ver as palavras' }}
                </button>
                @if (listOpen()) {
                  <div class="palavras" [id]="id" role="list">
                    @for (w of pool(); track w.id) {
                      <div class="palavrinha" role="listitem">
                        <button type="button" class="pal-ja tocavel" lang="ja" [attr.aria-label]="'Ver ' + w.text + ' grande e aprender a escrever'" title="Ver grande e aprender a escrever" (click)="desk.board(w)">{{ w.text }}</button>
                        <span class="pal-pt">{{ w.meaning }}</span>
                      </div>
                    }
                  </div>
                }
              </div>
            }
          }
        }
        @if (problem(); as p) {
          <p class="problema" [class.so-aviso]="!!pool().length" role="note">
            {{ p }}
            @if (!s.palavras.length && !s.de) {
              <code>{{ example }}</code>
            }
          </p>
        }
      </article>
    </div>

    <ng-template #nome>
      @if (editavel()) {
        <input class="campo-peca" type="text" data-campo="title" enterkeyhint="done" autocomplete="off" [value]="s.titulo" [attr.maxlength]="inline?.max ?? null" [placeholder]="inline?.inline ?? ''" aria-label="Título do treino" />
      } @else {
        {{ s.titulo || 'Treino de japonês' }}
      }
    </ng-template>

    <ng-template #selos>
      <span class="selos" lang="ja" role="img" [attr.aria-label]="ways()" [title]="ways()">
        @for (w of s.treinar; track w) {
          <span class="selo" aria-hidden="true">{{ WAY_INFO[w].seal }}</span>
        }
      </span>
    </ng-template>

    <ng-template #botao>
      <button type="button" class="treinar tocavel" [disabled]="!pool().length" (click)="train()">
        <lucide-icon [img]="TrainIcon" [size]="17" aria-hidden="true" />
        {{ result() ? 'Treinar de novo' : 'Treinar' }}
      </button>
    </ng-template>

    <!-- o último treino inteiro que esta pessoa fez neste aparelho, batido no canto -->
    <ng-template #feito>
      @if (result(); as r) {
        <p class="feito" [class.tudo]="r.right === r.total" [title]="'O seu último treino: ' + r.right + ' de ' + r.total + ', ' + r.when">
          <span class="feito-kanji" lang="ja" aria-hidden="true">済</span>
          <span class="feito-texto"><span class="sr-only">O seu último treino: </span><b>{{ r.right }} de {{ r.total }}</b><span>{{ r.when }}</span></span>
        </p>
      }
    </ng-template>
  `,
  styleUrl: './drill-widget.scss',
})
export class DrillWidget {
  readonly args = input.required<readonly string[]>();
  /** No modo Visual, a peça selecionada: o título se escreve direto nela (ver `WidgetField.inline`). */
  readonly editavel = input(false);

  protected readonly desk = inject(WordDesk);
  private readonly marks = markLookup(inject(DictionaryMarks));
  private readonly results = inject(DrillResults);
  protected readonly TrainIcon = ICON.alvo;
  protected readonly ChevronIcon = ICON.abrir;
  protected readonly WAY_INFO = WAY_INFO;
  protected readonly inline = inlineField('treino');
  protected readonly id = `treino-lista-${++uid}`;
  protected readonly example = '{{treino: Meu treino | treinar: escrever | palavras: 来る, 行く}}';

  protected readonly spec = computed(() => leTreino(this.args()), { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) });
  private readonly all = dictionaryWords().words;
  private readonly found = computed(() => poolOf(this.spec(), this.all, this.marks()));
  protected readonly pool = computed(() => this.found().pool);
  protected readonly ways = computed(() => waysSaid(this.spec()));
  protected readonly said = computed(() => !this.pool().length ? '' : [wordsSaid(this.spec(), this.pool().length), ...detailsSaid(this.spec())].join(' · '));
  protected readonly listOpen = linkedSignal(() => this.spec().lista === 'aberta');

  /** O que não deixa treinar, ou o que ficou de fora do treino; null, nada a dizer. */
  protected readonly problem = computed<string | null>(() => {
    const t = this.spec();
    const { pool, lost, untrainable } = this.found();
    if (!t.palavras.length && !t.de) return 'Este treino ainda não tem palavras. Escreva assim:';
    if (!pool.length && !t.palavras.length) {
      if (t.de === 'aprendidas') return 'Nenhuma palavra aprendida ainda: marque com 済 nos verbetes do dicionário.';
      if (t.de === 'favoritas') return 'Nenhuma palavra favorita ainda: marque com a fita nos verbetes do dicionário.';
      return 'Nenhuma palavra do dicionário combina com esta escrita.';
    }
    return (
      [lost.length ? `Não achei no dicionário: ${lost.join(', ')}.` : '', untrainable.length ? `Não ${untrainable.length === 1 ? 'se treina' : 'se treinam'}: ${untrainable.map((w) => w.text).join(', ')}.` : ''].filter(Boolean).join(' ') || null
    );
  });

  /** Onde mora o carimbo: pelo `id:` do treino e, sem, pelo que ele treina (o de antes do id continua). */
  private readonly key = computed(() => drillPlace(this.spec()), { equal: (a, b) => a.key === b.key && a.old === b.old });
  protected readonly result = computed(() => {
    const r = this.results.of(this.key());
    if (!r) return null;
    const days = Math.round((parseDay(localDay(new Date())).getTime() - parseDay(r.day).getTime()) / DAY_MS);
    return { right: r.right, total: r.total, when: daysAgoLabel(Math.max(0, days)) };
  });

  constructor() {
    loadKleeOne();
    snapToLines('.lugar');
  }

  protected train(): void {
    const pool = this.pool();
    if (!pool.length) return;
    const key = this.key();
    let before: DrillResult | null = null;
    void this.desk.drill({
      setup: setupOf(this.spec(), this.all),
      pool,
      title: this.spec().titulo,
      done: (right, total) => {
        before = this.results.of(key);
        this.results.put(key, right, total);
      },
      undone: () => this.results.back(key, before),
    });
  }

  /** O toque no que se toca não sobe (na ficha do mural, abriria a leitura). */
  protected stay(e: Event): void {
    if (e.target instanceof Element && e.target.closest('button')) e.stopPropagation();
  }
}
