import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, input, output, signal } from '@angular/core';
import { escreveTreino, leTreino } from '../../../contrato/api-v1/widgets-dicionario';
import { DrillSetup } from '../core/dictionary/drill';
import { detailsSaid, poolOf, setupOf, waysSaid, withSetup, wordsSaid } from '../core/dictionary/drill-widget';
import { DictionaryMarks, markLookup } from '../core/dictionary/marks-store';
import { dictionaryWords } from '../core/dictionary/words';
import { loadKleeOne } from './font-sheet';
import { ICON, IconModule } from './icons';
import { WordDrillSetup } from './word-drill-setup';

/** O que separa as partes da linha no valor do campo (não pode estar num texto escrito à mão). */
const SEP = '\u001f';

/**
 * A montagem do widget Treino na folha do widget (o campo `drill`): o que o treino treina, em duas linhas, e o botão que
 * abre a folha "Montar o treino" do dicionário (ui/word-drill-setup.ts), com tudo o que se escolhe lá. O valor do campo
 * são os parâmetros do widget (sem o título e o jeito, que são campos da folha).
 */
@Component({
  selector: 'app-drill-field',
  imports: [IconModule, WordDrillSetup],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let t = spec();
    <div class="campo-treino" [class.falta]="missing()">
      <span class="hanko" lang="ja" aria-hidden="true">練習</span>
      <div class="texto">
        @if (ready()) {
          <p class="nome">{{ ways() }}</p>
          <p class="desc">{{ said() }}</p>
          @if (words()) {
            <p class="desc" lang="ja">{{ words() }}</p>
          }
        } @else {
          <p class="nome">Nada montado ainda</p>
          <p class="desc">Como treinar, com quais palavras e as dicas.</p>
        }
      </div>
      <button type="button" class="montar" data-campo="drill" aria-haspopup="dialog" (click)="open.set(true)">
        <lucide-icon [img]="DrillIcon" [size]="16" aria-hidden="true" />
        {{ ready() ? 'Mudar' : 'Montar' }}
      </button>
    </div>
    @if (lost(); as l) {
      <p class="aviso">{{ l }}</p>
    }
    @if (missing()) {
      <p class="aviso">Monte o treino e escolha as palavras.</p>
    }
    @if (open()) {
      <app-word-drill-setup [start]="setup()" (made)="make($event)" (closed)="closed()" />
    }
  `,
  styles: `
    @use 'paper-kit' as kit;
    @use 'folha-arroz' as arroz;

    :host {
      display: block;
      min-width: 0;
    }
    .campo-treino {
      display: flex;
      align-items: center;
      gap: 14px;
      min-height: 64px;
      padding: 10px 10px 10px 14px;
      border-radius: 2px;
      background: var(--campo-fundo);
      box-shadow: var(--campo-sombra);

      &.falta {
        @include kit.campo-erro;
      }
    }
    .hanko {
      @include arroz.hanko;
      & {
        flex: none;
      }
    }
    .texto {
      flex: 1;
      display: grid;
      gap: 1px;
      min-width: 0;
    }
    .nome,
    .desc,
    .aviso {
      margin: 0;
    }
    .nome {
      font-weight: 600;
      line-height: 1.3;
    }
    .desc {
      font-size: 0.92rem;
      line-height: 1.35;
      color: var(--ink-2);
      overflow: hidden;
      text-overflow: ellipsis;

      &[lang='ja'] {
        font-family: 'Klee One', var(--f-carta-palavra);
        white-space: nowrap;
      }
    }
    .montar {
      @include kit.botao-papel;
      & {
        flex: none;
        min-height: 44px;
        font-size: 0.86rem;
      }
    }
    lucide-icon {
      display: inline-flex;
    }
    .aviso {
      margin-top: 6px;
      font-size: 0.9rem;
      font-weight: 600;
      line-height: 1.35;
      color: var(--error-ink);
      overflow-wrap: anywhere;
    }
  `,
})
export class DrillField {
  /** Os parâmetros do treino, juntos (ver `SEP`). */
  readonly value = input('');
  readonly missing = input(false);
  /** A folha de montar abre assim que o campo aparece (o widget novo). */
  readonly autoOpen = input(false);
  readonly changed = output<string>();

  protected readonly DrillIcon = ICON.alvo;
  protected readonly open = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly marks = markLookup(inject(DictionaryMarks));
  private readonly all = dictionaryWords().words;

  protected readonly spec = computed(() => leTreino(this.value().split(SEP).filter(Boolean)));
  protected readonly ready = computed(() => !!escreveTreino(this.spec()));
  protected readonly setup = computed<DrillSetup>(() => setupOf(this.spec(), this.all));
  private readonly found = computed(() => poolOf(this.spec(), this.all, this.marks()));
  protected readonly ways = computed(() => waysSaid(this.spec()));
  protected readonly said = computed(() => [wordsSaid(this.spec(), this.found().pool.length), ...detailsSaid(this.spec())].join(' · '));
  protected readonly words = computed(() =>
    this.spec().palavras.length
      ? this.found()
          .pool.slice(0, 12)
          .map((w) => w.text)
          .join('、')
      : '',
  );
  protected readonly lost = computed(() => {
    const { lost, untrainable } = this.found();
    return [lost.length ? `Não achei no dicionário: ${lost.join(', ')}.` : '', untrainable.length ? `Não se treinam: ${untrainable.map((w) => w.text).join(', ')}.` : ''].filter(Boolean).join(' ');
  });

  constructor() {
    loadKleeOne();
    afterNextRender(() => {
      if (this.autoOpen()) this.open.set(true);
    });
  }

  protected make(s: DrillSetup): void {
    this.changed.emit((escreveTreino({ ...withSetup(this.spec(), s, this.all), titulo: '', jeito: 'folha', lista: 'fechada' }) ?? []).join(SEP));
  }

  protected closed(): void {
    this.open.set(false);
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>('.montar')?.focus(), { injector: this.injector });
  }
}
