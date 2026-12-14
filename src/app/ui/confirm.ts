import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injectable,
  afterRenderEffect,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { BackdropClose } from './backdrop-close';
import { LucideIconData } from 'lucide-angular';
import { ICON, IconModule } from './icons';
import { napWall } from '../core/wall-settle';
import { overDarkReader } from './over-dark-reader';

export interface ConfirmOptions {
  /** A pergunta, no título da janela. */
  title?: string;
  /** O que acontece se a pessoa disser que sim. */
  text: string;
  /** O botão que confirma (em vermelho, no perigo). */
  confirm: string;
  /** O botão que volta atrás. */
  cancel?: string;
  /** O ícone do botão que confirma; null tira. */
  icon?: LucideIconData | null;
  /** Perigo (o de sempre: o fio e o botão em vermelho) ou neutro (uma pergunta sem perigo: o fio azul, o botão na tinta). */
  tone?: 'perigo' | 'neutro';
}

export interface CheckedOptions extends ConfirmOptions {
  /** A caixinha embaixo da pergunta ("Nunca mais me perguntar isso"); `askChecked` devolve se ficou marcada. */
  check: string;
  /** A caixinha já começa marcada (o que se espera que a pessoa queira, como cortar as chaves ao sair de todos). */
  checkedAtStart?: boolean;
}

/** O que a pessoa respondeu, e se marcou a caixinha (vale com qualquer resposta). */
export interface CheckedAnswer {
  ok: boolean;
  checked: boolean;
}

export interface ChoiceOptions extends ConfirmOptions {
  /** A outra resposta possível (`choose` devolve 'secondary'). */
  secondary: string;
  /** Uma terceira (`choose` devolve 'third'), do mesmo tipo da outra. */
  third?: string;
}

/** O que a pessoa respondeu: a principal, a outra, a terceira, ou nada (Cancelar, Esc, clique fora). */
export type Choice = 'confirm' | 'secondary' | 'third' | null;

interface Question extends Required<ConfirmOptions> {
  id: number;
  secondary: string | null;
  third: string | null;
  check: string | null;
  resolve: (choice: Choice) => void;
}

/**
 * O "Tem certeza?" antes de apagar alguma coisa: `ask` abre a janela e devolve se a pessoa
 * confirmou. Esc, o clique fora e o Cancelar valem como não.
 */
@Injectable({ providedIn: 'root' })
export class Confirm {
  readonly current = signal<Question | null>(null);
  /** A caixinha da pergunta aberta (cada pergunta começa desmarcada, salvo `checkedAtStart`). */
  readonly checked = signal(false);
  private seq = 0;

  private open(q: Question, checked = false): void {
    this.checked.set(checked);
    this.current.set(q);
  }

  ask(options: ConfirmOptions): Promise<boolean> {
    // uma pergunta por vez: a que estava aberta vale como não
    this.current()?.resolve(null);
    return new Promise((resolve) =>
      this.open({
        title: 'Tem certeza?',
        cancel: 'Cancelar',
        icon: ICON.apagar,
        ...options,
        secondary: null,
        third: null,
        check: null,
        tone: options.tone ?? 'perigo',
        id: ++this.seq,
        resolve: (choice) => resolve(choice === 'confirm'),
      }),
    );
  }

  /** Como `ask`, com a caixinha embaixo da pergunta: devolve a resposta e se ela ficou marcada. */
  askChecked(options: CheckedOptions): Promise<CheckedAnswer> {
    this.current()?.resolve(null);
    return new Promise((resolve) =>
      this.open({
        title: 'Tem certeza?',
        cancel: 'Cancelar',
        icon: null,
        ...options,
        secondary: null,
        third: null,
        tone: options.tone ?? 'perigo',
        id: ++this.seq,
        resolve: (choice) => resolve({ ok: choice === 'confirm', checked: this.checked() }),
      }, options.checkedAtStart === true),
    );
  }

  /** Uma escolha entre duas (ou três) respostas, sem nada de perigoso: Cancelar, Esc e o clique fora devolvem null. */
  choose(options: ChoiceOptions): Promise<Choice> {
    this.current()?.resolve(null);
    return new Promise((resolve) =>
      this.open({ title: 'O que fazer?', cancel: 'Agora não', icon: null, ...options, third: options.third ?? null, check: null, tone: options.tone ?? 'neutro', id: ++this.seq, resolve }),
    );
  }

  answer(ok: boolean | Choice): void {
    const q = this.current();
    if (!q) return;
    this.current.set(null);
    q.resolve(ok === true ? 'confirm' : ok === false ? null : ok);
  }
}

/**
 * A janela da pergunta, por cima de tudo (inclusive do editor e da leitura): a mão limpa (ui/_janela-limpa.scss,
 * DESIGN.md), creme, ou grafite quando a leitura embaixo está no escuro.
 */
@Component({
  selector: 'app-confirm',
  imports: [BackdropClose, IconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dialog
      class="sheet confirma"
      role="alertdialog"
      aria-labelledby="confirma-titulo"
      aria-describedby="confirma-texto"
      (close)="onClose()"
      (backdropClose)="confirm.answer(false)"
    >
      @if (confirm.current(); as q) {
        <div class="janela" [class.perigo]="q.tone === 'perigo'" [class.escura]="dark()">
          <h2 id="confirma-titulo" class="titulo">{{ q.title }}</h2>
          <div class="corpo">
            <p id="confirma-texto">{{ q.text }}</p>
            @if (q.check) {
              <label class="nunca">
                <input type="checkbox" [checked]="confirm.checked()" (change)="confirm.checked.set($any($event.target).checked)" />
                <span>{{ q.check }}</span>
              </label>
            }
          </div>
          @if (answers(); as list) {
            <!-- mais de uma resposta: uma lista, uma por linha, e o Cancelar sozinho no pé -->
            <div class="respostas">
              @for (a of list; track a.choice) {
                <button type="button" class="resposta" [class.principal]="a.choice === 'confirm'" [class.perigo]="a.choice === 'confirm' && q.tone === 'perigo'" [attr.data-confirmar]="a.choice === 'confirm' ? '' : null" (click)="confirm.answer(a.choice)">{{ a.label }}</button>
              }
            </div>
          }
          <footer class="pe">
            <button type="button" class="botao discreto" data-cancelar (click)="confirm.answer(false)">{{ q.cancel }}</button>
            @if (!answers()) {
              <button type="button" class="botao principal" [class.perigo]="q.tone === 'perigo'" data-confirmar (click)="confirm.answer(true)">
                @if (q.icon) {
                  <lucide-icon [img]="q.icon" [size]="16" aria-hidden="true" />
                }
                {{ q.confirm }}
              </button>
            }
          </footer>
        </div>
      }
    </dialog>
  `,
  styleUrl: './confirm.scss',
})
export class ConfirmDialog {
  protected readonly confirm = inject(Confirm);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  /** Aberta por cima da leitura escura (visto a cada pergunta, na hora de abrir). */
  protected readonly dark = computed(() => !!this.confirm.current() && overDarkReader());

  /**
   * As respostas da escolha, na ordem da lista: sem perigo, a principal (a recomendada) primeiro; apagando, da que leva
   * menos à que leva mais, com a principal, em vermelho, por último. null: a pergunta de sim ou não, só com os botões.
   */
  protected readonly answers = computed<{ choice: 'confirm' | 'secondary' | 'third'; label: string }[] | null>(() => {
    const q = this.confirm.current();
    if (!q?.secondary) return null;
    const main = { choice: 'confirm' as const, label: q.confirm };
    const others = [{ choice: 'secondary' as const, label: q.secondary }, ...(q.third ? [{ choice: 'third' as const, label: q.third }] : [])];
    return q.tone === 'perigo' ? [...others, main] : [main, ...others];
  });

  constructor() {
    // abre depois de desenhar a pergunta, para o foco cair no Cancelar (apagar nunca é o padrão); uma
    // pergunta nova com a folha ainda aberta também começa no Cancelar
    let focused: number | null = null;
    afterRenderEffect(() => {
      const q = this.confirm.current();
      const el = this.dialog().nativeElement;
      if (q && !el.open) {
        napWall();
        el.showModal();
      }
      else if (!q && el.open) el.close();
      if (q && q.id !== focused) el.querySelector<HTMLElement>('[data-cancelar]')?.focus();
      focused = q?.id ?? null;
    });
  }

  /**
   * O `close` nativo de `el.close()` chega numa tarefa depois: se outra pergunta já abriu a folha nesse meio-tempo,
   * `el.open` já é verdadeiro e o evento atrasado da anterior não pode cancelar a nova.
   */
  protected onClose(): void {
    if (!this.dialog().nativeElement.open) this.confirm.answer(false);
  }
}
