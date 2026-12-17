import { Signal, computed, inject, linkedSignal, signal } from '@angular/core';
import { KanbanStore } from '../core/kanban-store';
import { KanbanActions } from '../core/kanban-actions';
import { KanbanDeps } from '../core/kanban-deps';
import { KanbanPeople } from '../core/kanban-people';
import { Importance, KanbanBoard, cleanStatus, setImportance, setStatus, togglePerson } from '../core/kanban';
import type { KanbanPlace } from './kanban-preview';

/** De quem é o lugar no quadro: a anotação que se escreve (o rascunho dela, ver ui/nota-rascunho.ts). */
export interface KanbanDaNota {
  /** O id da anotação. */
  readonly id: Signal<string>;
  /** A anotação como estava ao começar (null na nova). */
  readonly editing: Signal<unknown>;
  /** É uma anotação (só elas vão para o Kanban). */
  readonly notes: Signal<boolean>;
  /** O grupo dela, como está agora: cada grupo tem o seu quadro. */
  readonly noteCategory: Signal<string | null>;
}

/**
 * O lugar da anotação no quadro do grupo (a aba Kanban do editor, a folha Kanban da leitura que escreve; PLANO-EDITAR-NA-
 * LEITURA.md, D2): a etapa (a coluna), a importância, o status, as dependências e o "também no mural", escolhidos até
 * salvar, e o levar para o quadro (`apply`). Salvar só grava o que mudou aqui, sem desfazer o que outra aba (ou outra
 * pessoa, num grupo compartilhado) mudou no quadro nesse meio-tempo.
 *
 * Não é um componente: quem usa cria um no próprio contexto de injeção (`new KanbanRascunho(nota)`).
 */
export class KanbanRascunho {
  private readonly kanban = inject(KanbanStore);
  private readonly actions = inject(KanbanActions);
  private readonly kanbanDeps = inject(KanbanDeps);
  private readonly kanbanPeople = inject(KanbanPeople);

  constructor(private readonly nota: KanbanDaNota) {}

  /** O quadro do grupo da anotação (cada grupo tem o seu), ou null sem grupo. */
  readonly board = computed<KanbanBoard | null>(() => {
    const c = this.nota.notes() ? this.nota.noteCategory()?.trim() : '';
    return c ? this.kanban.boardFor(c) : null;
  });

  /** As pessoas do grupo compartilhado do quadro, para alocar (PLANO-ALOCAR-PESSOAS.md); null num quadro só seu. */
  readonly team = computed(() => this.kanbanPeople.of(this.board()?.id));

  /** A etapa (a coluna), a importância, o status, as dependências e as pessoas escolhidos: valem ao salvar (ver `apply`). */
  readonly column = signal<string | null>(null);
  readonly importance = signal<Importance | null>(null);
  readonly status = signal('');
  readonly deps = signal<readonly string[]>([]);
  readonly people = signal<readonly string[]>([]);
  /** O lugar como estava ao começar (ou ao trocar de grupo): salvar só grava o que mudou aqui. */
  private start: { column: string | null; importance: Importance | null; status: string; deps: readonly string[]; people: readonly string[] } = { column: null, importance: null, status: '', deps: [], people: [] };
  /** Também no mural (`true`) ou só no Kanban, escolhido aqui; null: o que já vale (o da anotação, ou o do grupo). */
  private readonly wallChoice = signal<boolean | null>(null);
  /** Também no mural ou só no Kanban: o escolhido, senão o da anotação no quadro, senão o do grupo de agora. */
  readonly wall = computed(() => {
    const chosen = this.wallChoice();
    if (chosen !== null) return chosen;
    const card = this.board()?.cards.find((c) => c.note === this.nota.id());
    const category = this.nota.noteCategory();
    return card ? this.kanban.isOnWall(card, category) : !this.kanban.groupKanbanOnly(category);
  });
  setWall(wall: boolean): void {
    this.wallChoice.set(wall);
  }

  /** A coluna escolhida, ou null fora do quadro (ou sem grupo): é ela que acende o pontinho da aba. */
  readonly columnNow = computed(() => this.board()?.columns.find((c) => c.id === this.column()) ?? null);

  /** O nome da aba para quem não vê o pontinho: o que ela diz, e a etapa. */
  readonly label = computed(() => {
    const col = this.columnNow();
    if (col) return `Kanban: ${col.name}, no quadro ${this.nota.noteCategory()}${this.wall() ? '' : ', só no Kanban'}`;
    return this.board() ? 'Kanban: ainda não é tarefa' : 'Kanban: sem grupo';
  });

  /**
   * Onde "Transformar em tarefa" põe a anotação (e onde a prévia a mostra, apagada, antes): de volta à última coluna
   * escolhida (a de quando começou, ou a tocada antes de "Deixar de ser tarefa"), ou na de onde a nova foi pedida (a do
   * mesmo quadro); sem nenhuma, na primeira.
   */
  readonly firstColumn = computed(() => {
    const spot = this.nota.editing() ? null : this.kanban.pending();
    return this.lastColumn() ?? (spot && spot.board === this.board()?.id ? spot.column : null);
  });
  /** A última coluna escolhida (a de quando começou, ou a que a pessoa tocou antes de "Deixar de ser tarefa"). */
  private readonly lastColumn = linkedSignal<string | null, string | null>({
    source: () => this.column(),
    computation: (column, before) => column ?? before?.value ?? null,
  });

  /** A coluna de onde ela parte (a de quando começou): chegando numa coluna com card padrão, a prévia a mostra vestida. */
  readonly from = signal<string | null>(null);

  /** O lugar como está agora, para a prévia (`draft`: a observação ainda sendo escrita, que só vale ao sair do campo). */
  place(draft?: string | null): KanbanPlace {
    return {
      column: this.columnNow()?.id ?? null,
      importance: this.importance(),
      status: cleanStatus(draft ?? this.status()),
      deps: this.deps(),
      people: this.people(),
    };
  }

  /** O que está escolhido, para quem escreve saber se algo mudou. */
  snapshot(): string {
    return JSON.stringify([this.column(), this.importance(), cleanStatus(this.status()), this.deps(), this.people(), this.wallChoice()]);
  }

  /** O lugar como está no quadro do grupo de agora (ou o pedido pela coluna de onde a nova veio). */
  sync(): void {
    const b = this.board();
    const card = b?.cards.find((c) => c.note === this.nota.id());
    const spot = this.nota.editing() ? null : this.kanban.pending();
    let column = card?.column ?? null;
    // a nova pedida de uma coluna: nela; trocado o grupo, na primeira coluna do quadro do grupo novo
    if (b && spot) column = b.id === spot.board && b.columns.some((c) => c.id === spot.column) ? spot.column : (b.columns[0]?.id ?? null);
    this.column.set(column);
    this.importance.set(card?.importance ?? null);
    this.status.set(card?.status ?? '');
    this.deps.set(card?.deps ?? []);
    this.people.set(card?.people ?? []);
    this.wallChoice.set(null);
    this.start = { column: card?.column ?? null, importance: card?.importance ?? null, status: cleanStatus(card?.status ?? ''), deps: card?.deps ?? [], people: card?.people ?? [] };
    this.from.set(card?.column ?? null);
    // serve a outra anotação agora: a última coluna é a dela, não a da anterior
    this.lastColumn.set(column);
  }

  /**
   * Leva o que foi escolhido para o quadro. A nova cai lá pelo pedido (`pending`, ver App.onSaved, que finaliza se a
   * coluna finaliza); a que já existia anda como no quadro (com a pergunta das dependências e o Desfazer), e a
   * importância e o status mudam depois de ela chegar.
   */
  apply(id: string, isNew: boolean): void {
    const b = this.board();
    const column = this.column();
    const status = cleanStatus(this.status());
    const deps = this.deps();
    // as pessoas só num quadro em que você aloca; e, salvando, só quem foi posto ou tirado aqui (ver `apply`)
    const people = this.team()?.canAssign ? this.people() : this.start.people;
    const wall = this.wallChoice();
    if (isNew) {
      // a escolha igual à do grupo não é guardada: a anotação segue o grupo
      const own = wall !== null && wall === this.kanban.groupKanbanOnly(this.nota.noteCategory()) ? { wall } : {};
      this.kanban.pending.set(b && column ? { board: b.id, column, importance: this.importance(), status, deps: [...deps], ...(people.length ? { people: [...people] } : {}), ...own } : null);
      return;
    }
    if (!b) return;
    const card = b.cards.find((c) => c.note === id);
    const start = this.start;
    if (column === null) {
      if (card && start.column !== null) this.actions.remove(b, id);
      return;
    }
    const importance = this.importance();
    const rank = () => {
      this.kanban.update(b.id, (board, at) => {
        const now = board.cards.find((c) => c.note === id);
        if (!now) return board;
        const ranked = importance !== start.importance && now.importance !== importance ? setImportance(board, id, importance, at) : board;
        const told = status !== start.status ? setStatus(ranked, id, status, at) : ranked;
        // as pessoas, uma a uma: quem foi posto ou tirado aqui, sem desfazer quem outra pessoa do grupo alocou nesse meio-tempo
        const before = new Set(start.people);
        const after = new Set(people);
        let placed = told;
        for (const p of people) if (!before.has(p)) placed = togglePerson(placed, id, p, true, at);
        for (const p of start.people) if (!after.has(p)) placed = togglePerson(placed, id, p, false, at);
        return placed;
      });
      // a que acabou de entrar no quadro ganha as dependências agora (antes, não tinha onde guardar)
      if (deps.join() !== start.deps.join() && deps.join() !== this.kanbanDeps.idsOf(id).join()) this.kanbanDeps.set(id, deps);
      if (wall !== null) this.kanban.setOnWall(id, wall);
    };
    // quem já está no quadro: tudo antes de andar (levar para uma coluna que finaliza pergunta pelas dependências
    // de agora) e nada se perde se a resposta for esperar; quem chega só tem onde guardar depois de chegar
    if (card) rank();
    if (column !== start.column && card?.column !== column) this.actions.move(b.id, id, column, undefined, card ? undefined : rank);
  }
}
