import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, linkedSignal, signal } from '@angular/core';
import { PARTES, PARTES_DO_JEITO, Parte, lePalavra, palavrasDitas } from '../../../contrato/api-v1/widgets-dicionario';
import { hasKanji } from '../core/dictionary/kana';
import { Word } from '../core/dictionary/dictionary';
import { resolveRefs } from '../core/dictionary/word-refs';
import { dictionaryWords } from '../core/dictionary/words';
import { loadKleeOne } from './font-sheet';
import { ICON, IconModule } from './icons';
import { snapToLines } from './line-snap';
import { pieceLift } from './piece-lift';
import { StrokeReplay, Strokes, Tianzige } from './stroke-order';
import { boardChars } from './word-chars';
import { WordDesk } from './word-desk';
import { WordEntry } from './word-entry';
import { WordVoice } from './word-voice';
import { ZoomKnob } from './zoom-knob';

/**
 * O widget PALAVRA (PLANO-WIDGETS-DICIONARIO.md, seção 3): verbetes do Dicionário Japonês colados no texto. Quatro
 * jeitos:
 *
 * - **Verbete**: o cartão do dicionário (ui/word-entry.ts), inteiro, com as partes que se escolheu;
 * - **Resumo**: o mesmo cartão, só com a faixa, o sentido e a gramática;
 * - **Lista**: uma folha de papel de arroz com uma linha por palavra (o vocabulário do dia);
 * - **Traços**: cada caractere no quadrado de caligrafia, com a ordem dos traços; tocar desenha.
 *
 * O que se cobre (a tradução ou o japonês) aparece com um toque. Ouvir, as marcas, a lousa, as conjugações e as ligadas
 * são as do dicionário (as folhas abrem por cima da anotação, ui/word-desk.ts); as marcas são de quem lê. A palavra que
 * não está no dicionário vira um papelzinho com o que está escrito, e as outras aparecem como sempre.
 */
@Component({
  selector: 'app-word-widget',
  imports: [IconModule, NgTemplateOutlet, StrokeReplay, Tianzige, WordEntry, WordVoice, ZoomKnob],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(click)': 'stay($event)' },
  template: `
    @let s = spec();
    <div class="lugar">
      @if (words().length) {
        <div #peca [class]="'peca amplia jeito-' + s.jeito" data-colado data-papel-proprio data-ergue-justo data-zoom-max="1.6">
          @switch (s.jeito) {
            @case ('lista') {
              <div class="folha" data-ergue-largura role="list" aria-label="Palavras">
                @for (w of words(); track w.id) {
                  @let tapada = covered(w);
                  <div class="item" role="listitem">
                    <!-- (coberto o japonês, ouvir seria ver) -->
                    <span class="item-ouvir">
                      @if (tapada !== 'japones') {
                        <app-word-voice [word]="w" [small]="true" />
                      }
                    </span>
                    <span class="item-ja">
                      @if (tapada === 'japones') {
                        <button type="button" class="tapa tocavel" (click)="show(w)">Mostrar</button>
                      } @else {
                        <button type="button" class="abre tocavel" lang="ja" [attr.aria-label]="'Ver ' + w.text + ' grande e aprender a escrever'" title="Ver grande e aprender a escrever" (click)="desk.board(w)">
                          <ng-container *ngTemplateOutlet="escrita; context: { $implicit: w }" />
                        </button>
                        @if (!hides('romaji')) {
                          <span class="item-romaji">{{ w.romaji }}</span>
                        }
                      }
                    </span>
                    <span class="item-pt">
                      @if (tapada === 'traducao') {
                        <button type="button" class="tapa tocavel" (click)="show(w)">Mostrar</button>
                      } @else {
                        {{ w.meaning }}
                      }
                    </span>
                  </div>
                }
              </div>
            }
            @case ('tracos') {
              <div class="cadernos" data-ergue-largura>
                @for (w of words(); track w.id) {
                  @let tapada = covered(w);
                  <section class="caderno" [attr.aria-label]="tapada === 'japones' ? w.meaning : w.text">
                    <div class="quadrados">
                      @for (c of charsOf(w); track $index; let i = $index) {
                        <div class="quadrado">
                          <app-tianzige class="camada" />
                          @if (tapada === 'japones') {
                            <!-- coberto: só a grade, para lembrar (ou escrever no papel) -->
                          } @else if (strokes()?.[c]; as st) {
                            <app-stroke-replay class="camada tocavel" [strokes]="st" [whole]="true" [go]="playing()?.id === w.id && playing()?.at === i" [label]="c + ', na ordem dos traços'" (done)="nextChar(w, i)" />
                          } @else {
                            <span class="camada letra" lang="ja">{{ c }}</span>
                          }
                        </div>
                      }
                    </div>
                    <p class="caderno-pe">
                      @if (tapada === 'japones') {
                        <button type="button" class="tapa tocavel" (click)="show(w)">Mostrar a palavra</button>
                      } @else {
                        <button type="button" class="tocar tocavel" [attr.aria-label]="'Desenhar ' + w.text + ' na ordem dos traços'" title="Desenhar na ordem dos traços" (click)="play(w)">
                          <lucide-icon [img]="PlayIcon" [size]="15" aria-hidden="true" />
                        </button>
                        <app-word-voice [word]="w" [small]="true" />
                        @if (!hides('leitura') && w.reading !== w.text) {
                          <span class="caderno-leitura" lang="ja">{{ w.reading }}</span>
                        }
                        @if (!hides('romaji')) {
                          <span class="caderno-romaji">{{ w.romaji }}</span>
                        }
                      }
                      @if (tapada === 'traducao') {
                        <button type="button" class="tapa tocavel" (click)="show(w)">Mostrar a tradução</button>
                      } @else {
                        <span class="caderno-pt">{{ w.meaning }}</span>
                      }
                    </p>
                  </section>
                }
              </div>
            }
            @default {
              <div class="cartoes" data-ergue-largura role="list" aria-label="Palavras do dicionário">
                @for (w of words(); track w.id) {
                  <div class="verbete" [class.estreito]="s.jeito === 'resumo' && words().length > 1" role="listitem" app-word-entry [word]="w" [drawable]="true" [hide]="hidden()" [cover]="s.cobrir" (draw)="desk.board($event)" (visit)="desk.entry($event)" (conjugate)="desk.conjugations($event.word, $event.form)"></div>
                }
              </div>
            }
          }
          <app-zoom-knob class="ampliar" [label]="'Ampliar ' + said()" (pressed)="lift.toggle(peca)" />
        </div>
      }
      @if (lost(); as t) {
        <div class="perdida" data-colado role="note">
          <lucide-icon [img]="LostIcon" [size]="20" aria-hidden="true" />
          <span class="perdida-texto">
            @if (t === 'nada') {
              <span class="perdida-nome">Nenhuma palavra</span>
              <span class="perdida-dica">Escreva assim: <code>{{ '{' }}{{ '{' }}palavra: 来る{{ '}' }}{{ '}' }}</code></span>
            } @else {
              <span class="perdida-nome" lang="ja">{{ t }}</span>
              <span class="perdida-dica">Não achei no dicionário.</span>
            }
          </span>
        </div>
      }
    </div>

    <ng-template #escrita let-w>
      @if (hasRuby(w)) {
        <ruby>{{ w.text }}<rp>(</rp><rt>{{ w.reading }}</rt><rp>)</rp></ruby>
      } @else {
        {{ w.text }}
      }
    </ng-template>
  `,
  styleUrl: './word-widget.scss',
})
export class WordWidget {
  readonly args = input.required<readonly string[]>();

  protected readonly desk = inject(WordDesk);
  protected readonly lift = pieceLift();
  protected readonly LostIcon = ICON.notaSumida;
  protected readonly PlayIcon = ICON.estudar;

  protected readonly spec = computed(() => lePalavra(this.args()), { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) });
  private readonly resolved = computed(() => resolveRefs(dictionaryWords().words, this.spec().palavras));
  protected readonly words = computed(() => this.resolved().found);
  /** O que não está no dicionário ('nada': o widget não diz palavra nenhuma). */
  protected readonly lost = computed(() => (!this.spec().palavras.length ? 'nada' : palavrasDitas(this.resolved().lost)));
  protected readonly said = computed(() =>
    this.spec().cobrir === 'japones'
      ? 'as palavras'
      : this.words()
          .map((w) => w.text)
          .slice(0, 3)
          .join(', '),
  );

  /** As partes do verbete que não aparecem: as que o jeito não tem e as que se desligou. */
  protected readonly hidden = computed<Parte[]>(() => {
    const { jeito, sem } = this.spec();
    return PARTES.filter((p) => !PARTES_DO_JEITO[jeito].includes(p) || sem.includes(p));
  });
  protected hides(p: Parte): boolean {
    return this.hidden().includes(p);
  }
  protected hasRuby(w: Word): boolean {
    return hasKanji(w.text) && w.text !== w.reading && !this.hides('leitura');
  }

  /** As já descobertas com um toque, na Lista e nos Traços (o verbete guarda a dele). */
  private readonly shown = linkedSignal<unknown, ReadonlySet<string>>({ source: this.spec, computation: () => new Set() });
  protected covered(w: Word): 'nada' | 'traducao' | 'japones' {
    return this.shown().has(w.id) ? 'nada' : this.spec().cobrir;
  }
  protected show(w: Word): void {
    this.shown.update((s) => new Set([...s, w.id]));
  }

  // ===== os traços =====

  /** Os traços do KanjiVG (o pedaço deles só chega com um widget de Traços). */
  protected readonly strokes = signal<Record<string, Strokes> | null>(null);
  /** O caractere que está se desenhando: a palavra e o lugar dele nela. */
  protected readonly playing = signal<{ id: string; at: number } | null>(null);
  protected charsOf(w: Word): string[] {
    return boardChars(w.text);
  }

  protected play(w: Word): void {
    // desligar antes: tocar de novo na mesma palavra desenha do começo
    this.playing.set(null);
    setTimeout(() => this.playing.set({ id: w.id, at: this.nextWithStrokes(w, -1) }));
  }

  protected nextChar(w: Word, at: number): void {
    const p = this.playing();
    if (p?.id === w.id && p.at === at) this.playing.set({ id: w.id, at: this.nextWithStrokes(w, at) });
  }

  private nextWithStrokes(w: Word, at: number): number {
    const chars = this.charsOf(w);
    let i = at + 1;
    while (i < chars.length && !this.strokes()?.[chars[i]]) i++;
    return i;
  }

  constructor() {
    loadKleeOne();
    // a altura inteira, em linhas da pauta: o texto de baixo continua em cima das linhas azuis
    snapToLines('.lugar');
    effect(() => {
      if (this.spec().jeito !== 'tracos' || this.strokes()) return;
      import('../core/dictionary/strokes').then((m) => this.strokes.set(m.STROKES)).catch(() => undefined);
    });
  }

  /** O toque no que se toca não sobe (na ficha do mural, abriria a leitura). */
  protected stay(e: Event): void {
    if (e.target instanceof Element && e.target.closest('button, a, app-stroke-replay')) e.stopPropagation();
  }
}
