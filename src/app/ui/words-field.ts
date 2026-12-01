import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, input, output, signal } from '@angular/core';
import { PALAVRAS_MAX, escrevePalavras, lePalavras } from '../../../contrato/api-v1/widgets-dicionario';
import { refOfWord, resolveRefs } from '../core/dictionary/word-refs';
import { dictionaryWords } from '../core/dictionary/words';
import { loadKleeOne } from './font-sheet';
import { ICON, IconModule } from './icons';
import { WordPicker } from './word-picker';

/** Quantas palavras a linha mostra antes do "e mais N". */
const SHOWN = 8;

/**
 * As palavras do widget Palavra na folha do widget (o campo `words`): as escolhidas em papeizinhos e o botão que abre a
 * folha de escolher (ui/word-picker.ts). As de antes continuam na ordem em que estavam; as novas vão para o fim, na
 * ordem do dicionário.
 */
@Component({
  selector: 'app-words-field',
  imports: [IconModule, WordPicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="campo-palavras" [class.falta]="missing()">
      <div class="nomes">
        @for (w of shown(); track w.id) {
          <span class="papelinho"><span lang="ja">{{ w.text }}</span><small>{{ w.romaji }}</small></span>
        } @empty {
          <span class="nenhuma">Nenhuma palavra escolhida ainda</span>
        }
        @if (words().length > shown().length) {
          <span class="mais">e mais {{ words().length - shown().length }}</span>
        }
      </div>
      <button type="button" class="escolher" data-campo="words" aria-haspopup="dialog" (click)="open.set(true)">
        <lucide-icon [img]="PickIcon" [size]="16" aria-hidden="true" />
        {{ words().length ? 'Trocar' : 'Escolher' }}
      </button>
    </div>
    @if (lost().length) {
      <p class="perdidas">
        Não achei no dicionário: <span lang="ja">{{ lostText() }}</span
        >. Escolhendo as palavras, {{ lost().length === 1 ? 'ela sai' : 'elas saem' }}.
      </p>
    }
    @if (missing()) {
      <p class="perdidas">Escolha pelo menos uma palavra.</p>
    }
    @if (open()) {
      <app-word-picker [words]="all" [initial]="ids()" [max]="max" lead="Uma ou várias do dicionário, para pôr no texto." (chosen)="pick($event)" (closed)="closed()" />
    }
  `,
  styles: `
    @use 'paper-kit' as kit;

    :host {
      display: block;
      flex: 1 1 100%;
      min-width: 0;
    }
    .campo-palavras {
      display: flex;
      align-items: center;
      gap: 10px 14px;
      min-height: 60px;
      padding: 8px 10px 8px 12px;
      border-radius: 2px;
      background: var(--campo-fundo);
      box-shadow: var(--campo-sombra);

      &.falta {
        @include kit.campo-erro;
      }
    }
    .nomes {
      display: flex;
      flex: 1;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .papelinho {
      display: inline-flex;
      align-items: baseline;
      gap: 6px;
      padding: 1px 9px 2px;
      border-radius: 3px;
      background: #f6f0e1;
      box-shadow: inset 0 0 0 1px rgb(180 42 32 / 0.25);
      font-family: 'Klee One', var(--f-carta-palavra);
      font-weight: 600;
      font-size: 1.08rem;
      line-height: 1.45;

      small {
        font-family: var(--f-label);
        font-weight: 600;
        font-size: 0.76rem;
        color: var(--ink-2);
      }
    }
    .mais,
    .nenhuma {
      font-family: var(--f-hand);
      font-size: 1.05rem;
      color: var(--ink-2);
    }
    .escolher {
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
    .perdidas {
      margin: 6px 0 0;
      font-size: 0.9rem;
      line-height: 1.35;
      font-weight: 600;
      color: var(--error-ink);
      overflow-wrap: anywhere;
    }
  `,
})
export class WordsField {
  /** As palavras escritas (`来る#JP0039, 行く`). */
  readonly value = input('');
  readonly missing = input(false);
  /** A folha de escolher abre assim que o campo aparece (o widget novo). */
  readonly autoOpen = input(false);
  readonly changed = output<string>();

  protected readonly PickIcon = ICON.tarefas;
  protected readonly max = PALAVRAS_MAX;
  protected readonly all = dictionaryWords().words;
  protected readonly open = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  private readonly resolved = computed(() => resolveRefs(this.all, lePalavras(this.value(), PALAVRAS_MAX)));
  protected readonly words = computed(() => this.resolved().found);
  protected readonly lost = computed(() => this.resolved().lost);
  protected readonly lostText = computed(() =>
    this.lost()
      .map((r) => r.texto || r.id)
      .join(', '),
  );
  protected readonly shown = computed(() => this.words().slice(0, SHOWN));
  protected readonly ids = computed(() => this.words().map((w) => w.id));

  constructor() {
    loadKleeOne();
    afterNextRender(() => {
      if (this.autoOpen()) this.open.set(true);
    });
  }

  protected pick(ids: string[]): void {
    const now = new Set(ids);
    const byId = new Map(this.all.map((w) => [w.id, w]));
    const kept = this.ids().filter((id) => now.has(id));
    const before = new Set(kept);
    const next = [...kept, ...ids.filter((id) => !before.has(id))].flatMap((id) => byId.get(id) ?? []);
    this.changed.emit(escrevePalavras(next.map(refOfWord)));
  }

  protected closed(): void {
    this.open.set(false);
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>('.escolher')?.focus(), { injector: this.injector });
  }
}
