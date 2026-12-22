import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Input,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { IconModule, ICON } from './icons';
import { CardKit } from './card-kit';
import { ReviewCard } from './review-card';
import { KanbanProps } from './kanban-props';
import { KanbanPreview } from './kanban-preview';
import { FlashcardTab } from './flashcard-tab';
import { FlashcardPreview } from './flashcard-preview';
import { NotaRascunho } from './nota-rascunho';
import type { AnaliseRascunho } from './analise-rascunho';
import { Settings } from '../core/settings';
import { pinningFor } from '../core/wall-physics';

/** As partes da anotação que a escrita abre na folha ao lado (PLANO-EDITAR-NA-LEITURA.md, D4). */
export type ParteDoLado = 'cartolina' | 'kanban' | 'flashcard';

/**
 * A folha ao lado da escrita (PLANO-EDITAR-NA-LEITURA.md, R4): o que as abas Cartolina, Kanban e Flashcard do editor de
 * sempre faziam, cada uma com a prévia dela num pedaço da parede, em cima, e a peça de sempre embaixo: o estojo
 * (`app-card-kit`), o lugar no quadro (`app-kanban-props`) e a frente da carta (`app-flashcard-tab`). O que se escolhe
 * mora no rascunho da anotação (`NotaRascunho`, e o Kanban em `nota.kanban`); só a carta mora na peça dela, que fica
 * montada (escondida nas outras partes) até a escrita acabar, para nada se perder ao trocar de parte.
 *
 * Chega num pedaço à parte (quem usa a põe num `@defer`): o estojo e as peças do Kanban e dos Estudos não pesam na
 * leitura de quem só lê.
 */
@Component({
  selector: 'app-escrita-lado',
  imports: [IconModule, CardKit, ReviewCard, KanbanProps, KanbanPreview, FlashcardTab, FlashcardPreview],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './escrita-lado.html',
  styleUrl: './escrita-lado.scss',
})
export class EscritaLado implements AfterViewInit {
  /** O rascunho da anotação que se escreve (o mesmo objeto a vida toda de quem usa). */
  @Input({ required: true }) nota!: NotaRascunho;
  /** A parte à mostra. */
  readonly parte = input.required<ParteDoLado>();
  /** O sufixo dos ids (com duas abertas, cada lado tem os seus). */
  readonly idSuffix = input('');
  /** "Escolher o grupo" (o Kanban e a carta sem grupo): o grupo mora na linha das etiquetas. */
  readonly chooseGroup = output<void>();
  /** O verso da carta é o texto: "Escrever" volta para ele. */
  readonly editBack = output<void>();
  /**
   * O texto que se escreve, ainda sem salvar: as prévias (a ficha, a coluna, o verso da carta) mostram o de agora, como as
   * do editor de sempre. null: o do rascunho (quem usa só o passa com a folha à vista, para a escondida não redesenhar a
   * cada tecla).
   */
  readonly texto = input<string | null>(null);
  /** A parte da análise, quando é uma que se escreve: as notas, o veredito e o status dela entram na prévia. */
  readonly analise = input<AnaliseRascunho | null>(null);
  /** A ficha das prévias: a do rascunho, com o texto de agora (e, na análise, com o que se escolheu nela). */
  protected readonly previa = computed(() => {
    const look = { ...this.nota.look(), ...this.analise()?.naPrevia() };
    const t = this.texto();
    return t === null || t === look.text ? look : { ...look, text: t };
  });

  /** Ainda sem nome: o lugar dele fica marcado na ficha (a análise tem o da obra). */
  protected readonly semNome = computed(() => (this.analise() ? !this.nota.game() : !this.nota.noteTitle().trim()));

  protected readonly ClearIcon = ICON.recomecar;
  protected readonly categoryLooks = inject(Settings).categoryLooks;

  private readonly kanbanProps = viewChild(KanbanProps);
  private readonly flashcard = viewChild.required(FlashcardTab);
  private readonly frame = viewChild<ElementRef<HTMLElement>>('previaFrame');

  /** As partes já abertas: ficam montadas depois da primeira vez (sem lag ao trocar ou reabrir). */
  protected readonly vistas = signal<ReadonlySet<ParteDoLado>>(new Set());
  private readonly marca = effect(() => {
    const p = this.parte();
    this.vistas.update((v) => (v.has(p) ? v : new Set([...v, p])));
  });

  /** A parte `p` já foi montada alguma vez (reabrir não constrói DOM pesado). */
  jaViu(p: ParteDoLado): boolean {
    return this.vistas().has(p);
  }

  /** A tachinha da ficha, como no mural (a cor dela segue a cartolina). */
  protected readonly pin = computed(() => pinningFor(this.nota.id(), this.nota.stock()));

  /** A ficha da prévia encolhe até caber na altura do palco (ela é a do mural: o texto não passa de um tanto). */
  protected readonly escala = signal(1);
  protected readonly alturaPrevia = signal(0);
  private static readonly TETO = 250;

  /** A carta da anotação, como está na folha (o pontinho do trilho). */
  readonly flashcardOn = computed(() => this.flashcard().on());
  protected readonly flashcardFront = computed(() => this.flashcard().front());
  protected readonly flashcardDeck = computed(() => this.flashcard().deck());

  constructor() {
    const destroy = inject(DestroyRef);
    // a prévia da cartolina muda de altura com o texto, o nome e o estojo: a escala acompanha
    const ro = new ResizeObserver(() => this.cabe());
    effect(() => {
      const el = this.frame()?.nativeElement;
      ro.disconnect();
      if (el) ro.observe(el);
    });
    destroy.onDestroy(() => ro.disconnect());
  }

  ngAfterViewInit(): void {
    // a carta como está guardada (a anotação já existe: a "Nova carta" de um baralho é da criação, R6)
    this.flashcard().reset(this.nota.id(), !this.nota.editing());
    this.cartaDoComeco = this.flashcard().snapshot();
  }

  /** A carta como estava ao montar (o "mudou?" dela). */
  private cartaDoComeco = '';

  /** A carta mudou desde que a folha montou. */
  flashcardMudou(): boolean {
    return this.flashcard().snapshot() !== this.cartaDoComeco;
  }

  private cabe(): void {
    const natural = this.frame()?.nativeElement.offsetHeight ?? 0;
    if (!natural) return;
    const escala = Math.min(1, EscritaLado.TETO / natural);
    this.escala.set(escala);
    this.alturaPrevia.set(Math.ceil(natural * escala));
  }

  /** A observação do Kanban que está sendo escrita passa a valer (antes de trocar de parte e de salvar). */
  flush(): void {
    this.kanbanProps()?.flush();
  }

  /** O lugar no quadro para a prévia: com a observação ainda sendo escrita. */
  protected readonly lugar = computed(() => this.nota.kanban.place(this.kanbanProps()?.draft()));

  /** A carta pronta para salvar (virando carta sem baralho, a parte dela diz o que falta). */
  flashcardValid(): boolean {
    return this.flashcard().valid();
  }

  /** "Ver o progresso": o progresso da carta aberto, à vista e com o foco nele. */
  showProgress(): void {
    this.flashcard().showProgress();
  }

  /** A carta nova que fica só nos Estudos. */
  studyOnly(): boolean {
    return this.flashcard().studyOnly();
  }

  /** O que está escolhido na carta, para saber se algo mudou. */
  flashcardSnapshot(): string {
    return this.flashcard().snapshot();
  }

  /** Salvou a anotação `id`: a carta como ficou aqui (ver `FlashcardTab.apply`). */
  applyFlashcard(id: string): { slept: { decks: string[]; group: string } | null; privateInPublic: boolean } {
    const slept = this.flashcard().apply(id);
    return { slept, privateInPublic: this.flashcard().enteredPublicDeck(id) };
  }

  /** O "Frente" da prévia da carta: o título é o que se muda primeiro. */
  protected focusFront(): void {
    this.flashcard().focusFront();
  }
}
