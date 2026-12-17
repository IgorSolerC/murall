import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, input, output, signal, viewChild } from '@angular/core';
import { BoardPerson } from '../core/board-people';
import { fold } from '../core/text';
import { BackdropClose } from './backdrop-close';
import { ICON, IconModule } from './icons';
import { PersonPhoto } from './person-photo';

/** Com mais pessoas que isto no grupo, a busca aparece no alto da lista. */
const SEARCH_FROM = 8;

/**
 * Alocar usuários numa anotação do Kanban compartilhado (PLANO-ALOCAR-PESSOAS.md): a janela da mão limpa com as pessoas
 * do grupo, uma por linha (a caixinha, o rosto redondo, o nome e o papel), você primeiro. Marcar ou desmarcar avisa na
 * hora (`toggled`): no quadro, quem abriu grava só aquela pessoa; no editor, vai para o rascunho. A mesma folha nos dois
 * lugares (o botão de pessoa do card e o "Alocar usuários" da aba Kanban). Ela só escolhe: quem abre guarda.
 */
@Component({
  selector: 'app-kanban-people-sheet',
  imports: [BackdropClose, IconModule, PersonPhoto],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialog class="sheet alocar" aria-labelledby="ap-titulo" aria-describedby="ap-sub" (close)="closed.emit()" (backdropClose)="close()">
      <div class="janela" [style.--fio]="'var(--stock-' + stock() + ')'">
        <header class="topo">
          <div class="cabeca">
            <h2 class="titulo" id="ap-titulo">Alocar usuários</h2>
            <p class="sub" id="ap-sub">{{ note() || 'Esta anotação' }}</p>
          </div>
          <button type="button" class="fecha" aria-label="Fechar" (click)="close()">
            <lucide-icon [img]="CloseIcon" [size]="18" aria-hidden="true" />
          </button>
        </header>
        <div class="corpo">
          @if (searchable()) {
            <label class="busca">
              <lucide-icon [img]="SearchIcon" [size]="16" aria-hidden="true" />
              <input #busca type="search" placeholder="Buscar pelo nome" aria-label="Buscar pelo nome" autocomplete="off" enterkeyhint="search" [value]="query()" (input)="query.set($any($event.target).value)" />
            </label>
          }
          <ul class="pessoas" role="list" aria-label="Pessoas do grupo">
            @for (p of shown(); track p.codigo) {
              <li>
                <label class="pessoa" [attr.data-pessoa]="p.codigo">
                  <input type="checkbox" [checked]="chosenSet().has(p.codigo)" (change)="toggle(p.codigo, $any($event.target).checked)" />
                  <app-person-photo class="rosto" [round]="true" [code]="p.codigo" [name]="p.nome" [face]="p.foto" />
                  <span class="quem">
                    <span class="nome">{{ p.nome }}</span>
                    <span class="funcao">{{ p.role }}</span>
                  </span>
                </label>
              </li>
            } @empty {
              <li class="ninguem">Ninguém do grupo com esse nome.</li>
            }
          </ul>
        </div>
        <footer class="pe">
          <button type="button" class="botao principal" (click)="close()">Pronto</button>
        </footer>
      </div>
    </dialog>
  `,
  styleUrl: './kanban-people-sheet.scss',
})
export class KanbanPeopleSheet {
  /** O nome da anotação, embaixo do título. */
  readonly note = input('');
  /** A cor da anotação, no fio do título. */
  readonly stock = input('branco');
  /** As pessoas do grupo, na ordem (ver `KanbanPeople`). */
  readonly people = input.required<readonly BoardPerson[]>();
  /** Os códigos de quem está alocado agora. */
  readonly chosen = input<readonly string[]>([]);
  /** Marcou (`on`) ou desmarcou uma pessoa. */
  readonly toggled = output<{ code: string; on: boolean }>();
  readonly closed = output<void>();

  protected readonly CloseIcon = ICON.fechar;
  protected readonly SearchIcon = ICON.buscar;
  protected readonly query = signal('');
  protected readonly chosenSet = computed(() => new Set(this.chosen()));
  protected readonly searchable = computed(() => this.people().length > SEARCH_FROM);
  protected readonly shown = computed(() => {
    const q = fold(this.query().trim());
    return q ? this.people().filter((p) => fold(p.nome).includes(q)) : this.people();
  });
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    afterNextRender(() => {
      const el = this.dialog().nativeElement;
      el.showModal();
      // a busca, quando há; senão, a primeira pessoa
      el.querySelector<HTMLElement>('.busca input, .pessoa input')?.focus();
    });
  }

  protected toggle(code: string, on: boolean): void {
    this.toggled.emit({ code, on });
  }

  close(): void {
    const el = this.dialog().nativeElement;
    if (el.open) el.close();
  }
}
