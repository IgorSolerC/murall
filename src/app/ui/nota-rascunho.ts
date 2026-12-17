import { computed, effect, inject, signal, untracked } from '@angular/core';
import { NoteFolders } from '../core/note-folders';
import {
  Audience,
  Kind,
  NoteRank,
  PickedGame,
  Review,
  Stock,
  TEXT_MAX,
  audienceFields,
  artIdOf,
  audienceOf,
  formatReviewDateLong,
  isCanvas,
  isNote,
  isYearMonth,
  isYearOnly,
  isValidReviewDate,
  newId,
  todayISO,
} from '../core/review';
import { NOTES, isNotes } from '../core/kinds';
import { ReviewStore } from '../core/review-store';
import { linkKey, notesOf, relinkAfterRename } from '../core/note-links';
import { DEFAULT_LOOK, DEFAULT_NEW_PAPER, DEFAULT_PATTERN_INK, DEFAULT_SCRIBBLE_INK, Damage, DecorMark, InkTone, Paper, Pattern, PatternLook, Scribble, StainMark, isAgedPaper, lookOf } from '../core/paper';
import type { CardLook } from '../core/card-look';
import { Settings } from '../core/settings';
import { Confirm } from './confirm';
import { lookKey, randomCategoryColor } from '../core/category-looks';
import { asksTag, newNoteAudience, prefsOf } from '../core/mural-config';
import { SharedStore } from '../core/shared-store';
import { accessSummary, namesOf } from '../core/access';
import { canManage, canWrite } from '../core/shared-notes';
import { intoGroupAsk, intoPublicGroupAsk } from '../core/shared-group-ask';
import { SharedGroupsStore } from '../core/shared-groups-store';
import type { SharedGroup } from '../core/shared-groups';
import { CloudAccount, CloudError } from '../core/cloud-account';
import { MONTHS_LONG } from '../core/dates';
import { Toasts } from './toast';
import { KanbanRascunho } from './kanban-rascunho';

/** O ano mais antigo aceito na data (o mesmo limite da validação dos backups). */
export const MIN_YEAR = 1971;

/** A parte que o "Voltar" de uma pergunta do salvar abre, para a pessoa escolher o que faltou. */
export type VoltarPara = 'grupo' | 'tags';

/** A anotação gravada: o id, se é nova e quantos links das outras passaram para o nome novo. */
export interface NotaGravada {
  id: string;
  isNew: boolean;
  relinked: number;
  /**
   * O grupo mudou na nuvem antes de gravar: quem escrevia pode ter fechado enquanto ela respondia (a edição vale do
   * mesmo jeito), então quem usa confere se ainda está nela antes de fechar.
   */
  viaNuvem: boolean;
}

/**
 * O rascunho de uma anotação (PLANO-EDITAR-NA-LEITURA.md, D2): o que se escreve nela (quem é, o nome e a capa, as
 * etiquetas, a data, o texto e a cartolina), o que mora nela para o "mudou?" e o salvar com a base de quando se começou.
 * Uma peça só para quem escreve: o editor de sempre e a leitura que escreve no lugar usam esta, e o compartilhado passa
 * sempre pelo mesmo caminho (a base `editing`, a junção da loja e o grupo que muda pela nuvem).
 *
 * Não é um componente: quem usa cria um (`new NotaRascunho()`) no próprio contexto de injeção, e ele vive enquanto quem
 * o criou vive. O que é só da resenha (as notas, o status, as horas) fica em quem a escreve.
 */
export class NotaRascunho {
  private readonly store = inject(ReviewStore);
  private readonly shared = inject(SharedStore);
  private readonly sharedGroups = inject(SharedGroupsStore);
  private readonly account = inject(CloudAccount);
  private readonly settings = inject(Settings);
  private readonly confirm = inject(Confirm);
  private readonly toasts = inject(Toasts);
  readonly folders = inject(NoteFolders);

  // ── quem é ──
  readonly id = signal(newId());
  /** A ficha como era quando se começou (a base do salvar); null na nova. */
  readonly editing = signal<Review | null>(null);
  readonly kind = signal<Kind>('jogos');
  readonly notes = computed(() => isNotes(this.kind()));
  /**
   * Escrevendo (ou editando) uma rejogada: o id da ficha original. O item é o dela, sem trocar; as
   * notas começam em branco, e "Manter notas" traz as de lá.
   */
  readonly revisitRoot = signal<string | null>(null);
  /**
   * De onde sai o desenho do papel desta ficha (ver artIdOf): o da própria ficha, o da original numa
   * rejogada, ou o que ficou guardado depois que a original trocou.
   */
  readonly artId = signal('');

  /**
   * Começa a escrever uma anotação que já existe, como ela está (a leitura que escreve no lugar, PLANO-EDITAR-NA-LEITURA.md,
   * R3): quem é, o nome e a capa, quem vê, as etiquetas, a data, o texto e a cartolina. O Kanban e o flashcard moram nas
   * peças deles.
   */
  startFrom(review: Review): void {
    this.kind.set(review.kind);
    this.editing.set(review);
    this.id.set(review.id);
    this.revisitRoot.set(review.revisitOf ?? null);
    this.artId.set(artIdOf(review));
    this.audienceTouched = false;
    this.bornQuiet.set(false);
    this.visibility.set(review.private ? 'privada' : 'publica');
    this.noteRank.set(review.noteRank ?? null);
    this.stock.set(review.stock ?? this.store.nextStock(review.kind));
    this.setLook(review);
    this.game.set(review.game);
    this.today.set(todayISO());
    this.setDateParts(review.completedAt);
    this.noteCategory.set(review.category ?? null);
    this.noteFolder.set(isNote(review) ? this.folders.of(review) : null);
    this.noteTags.set([...(review.tags ?? [])]);
    this.text.set(review.text);
  }

  /**
   * Começa uma anotação nova (PLANO-EDITAR-NA-LEITURA.md, D8), como o editor de sempre a começa (`ReviewEditor.open`):
   * o id dado, o nome do link (ou nenhum), o grupo e a pasta de onde se criou, a data de hoje, o papel novo, quem vê como o
   * mural manda.
   */
  startNew(o: { id: string; title: string; category: string | null; folder: string | null; look: CardLook | null }): void {
    this.kind.set(NOTES);
    this.editing.set(null);
    this.id.set(o.id);
    this.revisitRoot.set(null);
    this.artId.set(o.id);
    this.audienceTouched = false;
    this.bornQuiet.set(false);
    this.visibility.set('privada');
    this.noteRank.set(null);
    this.stock.set(o.look?.stock ?? this.store.nextStock(NOTES));
    this.setLook(o.look ?? { paper: DEFAULT_NEW_PAPER });
    this.game.set(o.title ? { name: o.title, coverUrl: null, source: 'manual' } : null);
    this.today.set(todayISO());
    this.setDateParts(todayISO());
    this.noteCategory.set(o.category);
    this.noteFolder.set(o.folder);
    this.noteTags.set([]);
    this.text.set('');
    this.applyDefaultAudience();
  }

  /**
   * Começa uma análise nova (PLANO-TELA-UNICA-EM-TUDO.md, R8 e D5), como o editor de sempre a começa: o id (o do pendente
   * ou do desejo de onde ela vem, ou um novo), a obra (a deles, a da original na rejogada, ou nenhuma ainda), a cartolina
   * da original na rejogada (desenhada com o id dela), a data de hoje, e pública, como toda análise nasce.
   */
  startNovaAnalise(o: { id: string; kind: Kind; game: PickedGame | null; revisitRoot: string | null; look: Review | null; artId: string }): void {
    this.kind.set(o.kind);
    this.editing.set(null);
    this.id.set(o.id);
    this.revisitRoot.set(o.revisitRoot);
    this.artId.set(o.artId);
    this.audienceTouched = false;
    this.bornQuiet.set(false);
    this.visibility.set('publica');
    this.noteRank.set(null);
    this.stock.set(o.look?.stock ?? this.store.nextStock(o.kind));
    this.setLook(o.look ?? { paper: DEFAULT_NEW_PAPER });
    this.game.set(o.game);
    this.today.set(todayISO());
    this.setDateParts(todayISO());
    this.noteCategory.set(null);
    this.noteFolder.set(null);
    this.noteTags.set([]);
    this.text.set('');
    this.applyDefaultAudience();
  }

  // ── o nome e a capa ──
  readonly game = signal<PickedGame | null>(null);
  readonly noteTitle = computed(() => this.game()?.name ?? '');

  setNoteTitle(name: string): void {
    this.game.set({ name, coverUrl: this.game()?.coverUrl ?? null, source: 'manual' });
  }

  setNoteCover(coverUrl: string | null): void {
    this.game.set({ name: this.noteTitle(), coverUrl, source: 'manual' });
  }

  // ── a compartilhada ──
  /** O papel de quem edita uma anotação compartilhada (null: não é compartilhada). */
  readonly sharedRole = computed(() => (this.editing() ? this.shared.role(this.id()) : null));
  /**
   * A compartilhada como está no mural agora: quem vê muda em Compartilhar (aberto daqui ou da
   * leitura), não no editor, então é esta que diz se ela é privada, e não a que o editor abriu.
   */
  readonly liveShared = computed(() => (this.sharedRole() ? (this.store.get(this.id()) ?? null) : null));
  /** O grupo de uma anotação de grupo compartilhado mudando na nuvem (o Salvar espera, e não vai duas vezes). */
  readonly movingGroup = signal(false);
  /**
   * Quem só lê a compartilhada não escreve nela: só o lugar dela no quadro e a carta, que são de cada um (o grupo e as
   * tags ficam em "Grupo e tags", na leitura).
   */
  readonly readOnly = computed(() => {
    const role = this.sharedRole();
    return !!role && !canWrite(role);
  });
  /** Numa compartilhada: quem vê fica como está (o grupo, o assunto e as tags são de cada um). */
  readonly structureLocked = computed(() => {
    const role = this.sharedRole();
    return !!role && !canManage(role);
  });
  /** O estado efetivo de acesso da compartilhada (contando o grupo compartilhado dela: vale o mais aberto). */
  private readonly sharedAccess = computed(() => {
    const e = this.sharedRole() ? this.shared.get(this.id()) : null;
    if (!e) return null;
    const live = this.liveShared() ?? e.view;
    return this.sharedGroups.accessOf(e, this.account.account()?.codigo ?? null, live);
  });
  /** Quem vê a compartilhada, no resumo curto (a etiqueta) e na frase inteira (a dica); ver core/access.ts. */
  readonly sharedSummary = computed(() => {
    const a = this.sharedAccess();
    return a ? accessSummary(a) : null;
  });
  /** A compartilhada é pública (ela própria ou pelo grupo compartilhado público em que está)? */
  readonly sharedPublic = computed(() => this.sharedAccess()?.public ?? !this.isPrivate());
  /** O grupo compartilhado em que a anotação aberta já está (o Grupo dela não se troca aqui). */
  readonly lockedGroup = computed(() => {
    const e = this.editing() ? this.shared.get(this.id()) : null;
    // o dono do grupo muda o grupo dela daqui (ver `SharedGroupsStore.moveNote`)
    if (!e?.grupo || this.sharedGroups.movesNotesOf(e.grupo)) return null;
    // (com os grupos ainda chegando, o nome que a anotação mostra: o grupo continua preso)
    return this.sharedGroups.names().get(e.grupo) ?? e.view?.category ?? 'compartilhado';
  });

  // ── quem vê ──
  /**
   * Quem vê: Público (o mural que os outros veem) ou Privado (só a pessoa, e ninguém é avisado).
   * Se a pública vai também para o Feed de quem segue não é uma terceira opção: pregar publica, e o
   * outro caminho fica na setinha ao lado do botão. Ver Review.private e Review.quiet.
   */
  readonly visibility = signal<'publica' | 'privada'>('publica');
  readonly isPrivate = computed(() => this.visibility() === 'privada');
  /**
   * A anotação nova nasce Disponível (pública, fora do Feed): o botão principal prega sem avisar e a
   * setinha publica no Feed. Vem das configurações do mural (ver `followDefaults`).
   */
  readonly bornQuiet = signal(false);
  /** A pessoa escolheu Público ou Privado nesta ficha: a categoria não muda mais a escolha. */
  audienceTouched = false;
  /** Como a ficha editada estava: publicada, só no mural (sem Feed) ou privada; null na ficha nova. */
  readonly wasAudience = computed(() => {
    const prev = this.liveShared() ?? this.editing();
    return prev ? audienceOf(prev) : null;
  });
  /**
   * O botão principal leva a pública para o Feed? Sim, a não ser na que já estava só no mural: salvar
   * uma correção nela não avisa ninguém de repente. O caminho contrário fica na setinha.
   */
  readonly announces = computed(() => {
    const was = this.wasAudience();
    return was ? was !== 'visivel' : !this.bornQuiet();
  });
  /** Mudou em Compartilhar: a prévia (o cadeado) e o que se salva seguem a anotação. */
  private readonly followShared = effect(() => {
    const live = this.liveShared();
    if (live) untracked(() => this.visibility.set(live.private ? 'privada' : 'publica'));
  });

  // ── as etiquetas ──
  readonly noteRank = signal<NoteRank | null>(null);
  /** A categoria, o assunto e as tags da anotação (ver core/note-labels.ts). */
  readonly noteCategory = signal<string | null>(null);
  /** A pasta da anotação (o id), ou null solta na raiz do grupo. */
  readonly noteFolder = signal<string | null>(null);
  readonly noteTags = signal<string[]>([]);
  /** O lugar da anotação no quadro do grupo (a etapa, a importância, o status, as dependências): vale ao salvar. */
  readonly kanban = new KanbanRascunho(this);
  /**
   * Toda categoria nova (nenhuma anotação nela ainda) ganha uma das cores, sorteada, assim que é
   * escolhida: a prévia e o "Ícone e cor" já mostram a cor, e dá para trocar ou tirar ali. Uma vez só
   * por categoria enquanto o rascunho existe: tirada a cor, ela não volta sozinha.
   */
  private readonly drawnColors = new Set<string>();
  private readonly drawColor = effect(() => {
    const category = this.notes() ? this.noteCategory()?.trim() : null;
    if (!category) return;
    untracked(() => {
      const key = lookKey(category);
      if (this.drawnColors.has(key)) return;
      this.drawnColors.add(key);
      const look = this.settings.categoryLook(category);
      if (look.color || this.store.notes().some((n) => !!n.category && lookKey(n.category) === key)) return;
      this.settings.setCategoryLook(category, { ...look, color: randomCategoryColor() });
    });
  });
  /**
   * A anotação nova acompanha a categoria: escolher "Viagens!" faz ela nascer como Viagens! nasce
   * (configurações do mural), até a pessoa escolher Público ou Privado à mão.
   */
  private readonly followDefaults = effect(() => {
    this.noteCategory();
    this.settings.notesConfig();
    if (!this.notes() || this.editing()) return;
    untracked(() => this.applyDefaultAudience());
  });

  /** Põe a anotação nova como o mural (ou a categoria) manda, se a pessoa ainda não escolheu. */
  applyDefaultAudience(): void {
    if (!this.notes() || this.editing() || this.audienceTouched) return;
    const audience = newNoteAudience(this.settings.notesConfig(), this.noteCategory());
    this.visibility.set(audience === 'privada' ? 'privada' : 'publica');
    this.bornQuiet.set(audience === 'visivel');
  }

  /** Público ou Privado, escolhido à mão: vale até fechar, troque a categoria ou não. */
  pickVisibility(v: 'publica' | 'privada'): void {
    this.audienceTouched = true;
    this.visibility.set(v);
  }

  // ── a data ──
  /**
   * A data em três partes, e cada uma pode ficar em branco: com tudo, o dia certo; sem o dia, o mês;
   * só o ano; ou nada, a data não definida (vai para o fim da ordem por data).
   */
  readonly dateDay = signal('');
  readonly dateMonth = signal('');
  readonly dateYear = signal('');
  readonly today = signal(todayISO());
  readonly dateUnknown = computed(() => !this.dateDay().trim() && !this.dateMonth() && !this.dateYear().trim());
  /** A data montada com o que foi preenchido ('AAAA-MM-DD', 'AAAA-MM', 'AAAA'); null sem nada. */
  readonly dateValue = computed<string | null>(() => {
    if (this.dateUnknown()) return null;
    const y = this.dateYear().trim();
    const m = this.dateMonth();
    const d = this.dateDay().trim();
    return [y, m, d && d.padStart(2, '0')].filter(Boolean).join('-');
  });
  /** O que falta ou sobra na data, em uma frase; vazio quando ela vale. */
  readonly dateProblem = computed(() => {
    const value = this.dateValue();
    if (value === null) return '';
    const y = this.dateYear().trim();
    // a anotação pode ser de um dia que ainda vem; a resenha diz quando algo terminou
    const top = this.notes() ? null : this.today().slice(0, 4);
    if (!y) return this.dateDay().trim() || this.dateMonth() ? 'Falta o ano. Se não lembra nem o ano, deixe tudo em branco.' : '';
    if (!/^\d{4}$/.test(y) || Number(y) < MIN_YEAR || (top && y > top)) return `O ano vai de ${MIN_YEAR} ${top ? `a ${top}` : 'em diante'}.`;
    if (this.dateDay().trim() && !this.dateMonth()) return 'Para o dia valer, escolha o mês também.';
    if (!isValidReviewDate(value)) return `${MONTHS_LONG[Number(this.dateMonth()) - 1]} de ${y} não tem dia ${Number(this.dateDay())}.`;
    if (top && value > this.today().slice(0, value.length)) return 'Essa data ainda não chegou.';
    return '';
  });
  readonly dateValid = computed(() => !this.dateProblem());
  readonly isToday = computed(() => this.dateValue() === this.today());
  /** Como a data vai ficar escrita na ficha, para conferir enquanto preenche. */
  readonly dateReading = computed(() => {
    const v = this.dateValue();
    if (v === null) return 'Sem data: a ficha vai para o fim quando o mural for ordenado por data.';
    if (isYearOnly(v)) return `Só o ano: ${v}.`;
    if (isYearMonth(v)) return `Só o mês: ${formatReviewDateLong(v)}.`;
    return `${formatReviewDateLong(v)}.`;
  });
  /** O ano um para cima ou para baixo (as setas no campo do ano): a anotação vai ao futuro, a resenha para em hoje. */
  stepYear(delta: number): void {
    const now = Number(this.today().slice(0, 4));
    const y = Number(this.dateYear()) || now;
    this.dateYear.set(String(Math.min(this.notes() ? 9999 : now, Math.max(MIN_YEAR, y + delta))));
  }

  /** Reparte uma data guardada nos três campos. */
  setDateParts(date: string | null): void {
    const [y = '', m = '', d = ''] = (date ?? '').split('-');
    this.dateYear.set(y);
    this.dateMonth.set(m);
    this.dateDay.set(d ? String(Number(d)) : '');
  }

  // ── o texto ──
  readonly text = signal('');
  /** O texto passou do limite (o campo não deixa, mas um widget ou um atalho pode passar): não salva. */
  readonly textTooLong = computed(() => this.text().trim().length > TEXT_MAX);

  // ── a cartolina ──
  /** A ficha em branco já nasce com uma cor sorteada; a pessoa troca pela que quiser. */
  readonly stock = signal<Stock>('amarelo');
  /** O papel da cartolina, a estampa, o rabisco e o estrago: a ficha nova nasce lisa, sem nada. */
  readonly paper = signal<Paper>(DEFAULT_NEW_PAPER);
  /** O jeito do papel marcado pelo tempo (desbotado, carregando) que a pessoa sorteou. */
  readonly paperSeed = signal<number | null>(null);
  readonly pattern = signal<Pattern | null>(null);
  /** O espaço, o tamanho e o alinhamento dos desenhos da estampa. */
  readonly patternLook = signal<PatternLook>(DEFAULT_LOOK);
  /** O jeito da estampa que a pessoa sorteou (um clique a mais na estampa, outro deslocamento). */
  readonly patternSeed = signal<number | null>(null);
  readonly scribble = signal<Scribble | null>(null);
  /** O jeito do rabisco que a pessoa sorteou (um clique a mais no rabisco, outro jeito). */
  readonly scribbleSeed = signal<number | null>(null);
  /** A força do lápis do rabisco, um degrau de SCRIBBLE_INK. */
  readonly scribbleInk = signal(DEFAULT_SCRIBBLE_INK);
  /** A cor do lápis do rabisco; null, a automática. */
  readonly scribbleTone = signal<InkTone | null>(null);
  readonly damage = signal<Damage | null>(null);
  /** O jeito do estrago que a pessoa sorteou (um clique a mais no estrago, outro jeito). */
  readonly damageSeed = signal<number | null>(null);
  /** O estrago estético quando a ficha tem os dois (ver Review.wear), e o sorteio dele. */
  readonly wear = signal<Damage | null>(null);
  readonly wearSeed = signal<number | null>(null);
  /** As manchas por cima do papel (até três, na ordem em que foram escolhidas), cada uma com o jeito sorteado. */
  readonly stains = signal<StainMark[]>([]);
  /** As decorações por cima de tudo, como as manchas. */
  readonly decors = signal<DecorMark[]>([]);

  /** O estojo com um visual pronto (o card padrão de uma coluna do Kanban); o que ele não tem, o de sempre. */
  setLook(look: CardLook): void {
    if (look.stock) this.stock.set(look.stock);
    this.paper.set(look.paper ?? 'cartolina');
    this.paperSeed.set(look.paperSeed ?? null);
    this.pattern.set(look.pattern ?? null);
    this.patternLook.set(lookOf(look));
    this.patternSeed.set(look.patternSeed ?? null);
    this.scribble.set(look.scribble ?? null);
    this.scribbleSeed.set(look.scribbleSeed ?? null);
    this.scribbleInk.set(look.scribbleInk ?? DEFAULT_SCRIBBLE_INK);
    this.scribbleTone.set(look.scribbleTone ?? null);
    this.damage.set(look.damage ?? null);
    this.damageSeed.set(look.damageSeed ?? null);
    this.wear.set(look.wear ?? null);
    this.wearSeed.set(look.wearSeed ?? null);
    this.stains.set([...(look.stains ?? [])]);
    this.decors.set([...(look.decors ?? [])]);
  }

  /** A ficha tem algo além da cor (papel diferente do padrão liso, estampa, rabisco, estrago, manchas, decorações): o pontinho da Cartolina. */
  readonly decorated = computed(
    () => this.paper() !== DEFAULT_NEW_PAPER || !!this.pattern() || !!this.scribble() || !!this.damage() || this.stains().length > 0 || this.decors().length > 0,
  );

  /** "Só a cartolina": a cor fica, o resto sai (volta para a textura lisa). */
  clearLayers(): void {
    this.paper.set(DEFAULT_NEW_PAPER);
    this.paperSeed.set(null);
    this.pattern.set(null);
    this.patternSeed.set(null);
    this.scribble.set(null);
    this.scribbleSeed.set(null);
    // a tinta escolhida sai junto: a próxima estampa ou o próximo rabisco começam na automática
    this.scribbleTone.set(null);
    this.patternLook.update(({ tone: _, ...rest }) => rest);
    this.damage.set(null);
    this.damageSeed.set(null);
    this.wear.set(null);
    this.wearSeed.set(null);
    this.stains.set([]);
    this.decors.set([]);
  }

  /** Os ajustes da estampa como vão para a ficha: o de sempre não vai. */
  lookFields(): Pick<Review, 'patternSpacing' | 'patternSize' | 'patternJitter' | 'patternInk' | 'patternTone'> {
    const l = this.patternLook();
    return {
      ...(l.spacing !== DEFAULT_LOOK.spacing ? { patternSpacing: l.spacing } : {}),
      ...(l.size !== DEFAULT_LOOK.size ? { patternSize: l.size } : {}),
      ...(l.jitter !== DEFAULT_LOOK.jitter ? { patternJitter: l.jitter } : {}),
      ...(l.ink !== undefined && l.ink !== DEFAULT_PATTERN_INK ? { patternInk: l.ink } : {}),
      ...(l.tone ? { patternTone: l.tone } : {}),
    };
  }

  /** `artFrom` só vai para a ficha quando não é o de sempre. */
  artFields(): Pick<Review, 'artFrom'> {
    return this.artId() !== (this.revisitRoot() ?? this.id()) ? { artFrom: this.artId() } : {};
  }

  // ── a anotação montada ──
  /**
   * A anotação como vai para o mural, montada com o que já se escreveu. Os campos vêm na ordem da prévia do editor
   * (`ReviewEditor.preview`), para a gravada sair igual pelos dois caminhos; o que é só da resenha vai em branco.
   */
  readonly look = computed<Review>(() => ({
    ...(this.noteRank() ? { noteRank: this.noteRank()! } : {}),
    ...(this.noteCategory() ? { category: this.noteCategory()! } : {}),
    ...(this.noteFolder() ? { folder: this.noteFolder()! } : {}),
    ...(this.noteTags().length ? { tags: [...this.noteTags()] } : {}),
    id: this.id(),
    kind: this.kind(),
    game: this.game() ?? { name: '', coverUrl: null, source: 'manual' },
    scores: { final: 0 },
    status: 'finalizado',
    difficulty: 'nenhuma',
    verdict: null,
    weights: {},
    bonuses: [],
    hoursPlayed: null,
    ...this.cardFields(),
    text: this.text(),
    completedAt: this.dateValid() ? this.dateValue() : this.today(),
    ...(this.revisitRoot() ? { revisitOf: this.revisitRoot()! } : {}),
    ...this.artFields(),
    ...(this.isPrivate() ? { private: true as const } : {}),
    // o canvas continua canvas (PLANO-CANVAS.md, 3.3)
    ...(isCanvas(this.editing()) ? { canvas: this.editing()!.canvas } : {}),
    createdAt: '',
    updatedAt: '',
  }));

  /**
   * A cartolina como vai na ficha (a cor, o papel, a estampa, o rabisco, o estrago, as manchas e os adesivos), na ordem
   * de sempre: a prévia do editor e a anotação montada aqui usam esta, para as duas saírem iguais. O jeito, a semente e
   * a tinta de uma camada só vão com ela (sanitizeReview os tira sem a camada, e a de cada aparelho diferiria da salva).
   */
  cardFields(): Pick<Review, 'stock' | 'paper' | 'paperSeed' | 'pattern' | 'patternSeed' | 'scribble' | 'scribbleSeed' | 'scribbleInk' | 'scribbleTone' | 'damage' | 'damageSeed' | 'wear' | 'wearSeed' | 'stains' | 'decors' | 'patternSpacing' | 'patternSize' | 'patternJitter' | 'patternInk' | 'patternTone'> {
    return {
      stock: this.stock(),
      paper: this.paper(),
      paperSeed: this.paperSeed() ?? undefined,
      pattern: this.pattern() ?? undefined,
      ...(this.pattern() ? this.lookFields() : {}),
      patternSeed: (this.pattern() && this.patternSeed()) || undefined,
      scribble: this.scribble() ?? undefined,
      scribbleSeed: (this.scribble() && this.scribbleSeed()) || undefined,
      scribbleInk: this.scribbleInk(),
      scribbleTone: (this.scribble() && this.scribbleTone()) || undefined,
      damage: this.damage() ?? undefined,
      damageSeed: (this.damage() && this.damageSeed()) || undefined,
      wear: (this.damage() && this.wear()) || undefined,
      wearSeed: (this.damage() && this.wear() && this.wearSeed()) || undefined,
      stains: this.stains().length ? this.stains() : undefined,
      decors: this.decors().length ? this.decors() : undefined,
    };
  }

  // ── o "mudou?" ──
  /**
   * O que mora na anotação e é deste rascunho, para comparar com o de quando se começou. Na compartilhada, quem vê
   * muda em Compartilhar (e já vale): não é coisa por salvar.
   */
  state(): unknown[] {
    return [
      this.game()?.name,
      this.stock(),
      this.paper(),
      this.paperSeed(),
      this.pattern(),
      this.patternLook(),
      this.patternSeed(),
      this.scribble(),
      this.scribbleSeed(),
      this.scribbleInk(),
      this.scribbleTone(),
      this.damage(),
      this.damageSeed(),
      this.wear(),
      this.wearSeed(),
      this.stains(),
      this.decors(),
      this.dateValue(),
      this.noteCategory(),
      this.noteFolder(),
      this.noteTags(),
      this.game()?.coverUrl,
      this.text().trim(),
      this.liveShared() ? null : this.visibility(),
      this.noteRank(),
      this.game()?.form,
      this.game()?.sample,
    ];
  }

  // ── o salvar da anotação ──
  /**
   * Monta a anotação (`look`) e grava, com a base de
   * quando se começou: o que outro aparelho (ou outra pessoa, numa compartilhada) mudou no meio fica guardado pela loja.
   * Antes, as perguntas de sempre: sem grupo ou sem tag, entrando num grupo compartilhado, saindo de um (o grupo muda
   * na nuvem antes de tudo; recusado, nada muda aqui). O "Voltar" de uma pergunta chama `voltar` com a parte que
   * faltou. Devolve a gravada, ou null quando não gravou (voltou, ou a nuvem recusou).
   */
  async saveNote(o: {
    audience: Audience;
    /** A carta nova que fica só nos Estudos: o grupo e a tag servem a ela, sem a pergunta. */
    studyOnly: boolean;
    /** O título do link que criou esta (nova, criada por um "[[Título]]"), ou null. */
    linkTitle: string | null;
    voltar: (parte: VoltarPara) => void;
  }): Promise<NotaGravada | null> {
    let audience = o.audience;
    const name = this.noteTitle().trim();
    if (!o.studyOnly && !(await this.okWithoutLabels(o.voltar))) return null;
    const into = await this.okIntoSharedGroup(audience, o.voltar);
    if (!into) return null;
    // a privada num grupo público vira Disponível: pública, fora do Feed (o pedido do dono)
    if (into === 'publica') audience = 'visivel';
    const now = new Date().toISOString();
    const prev = this.editing();
    const doneNow = this.liveShared() ?? prev;
    const marks = prev ? (this.store.get(prev.id) ?? prev).bookmarks : undefined;
    const note: Review = {
      ...this.look(),
      game: { name, coverUrl: this.game()?.coverUrl ?? null, source: 'manual' },
      scores: { final: 0 },
      status: 'finalizado',
      difficulty: 'nenhuma',
      verdict: null,
      weights: {},
      // a categoria e as tags vêm da prévia; os adesivos das anotações de antes viraram elas
      bonuses: [],
      hoursPlayed: null,
      // o de sempre não vai para o armazenamento, como na resenha
      paper: this.paper() !== 'cartolina' ? this.paper() : undefined,
      paperSeed: isAgedPaper(this.paper()) ? (this.paperSeed() ?? undefined) : undefined,
      scribbleInk: this.scribble() && this.scribbleInk() !== DEFAULT_SCRIBBLE_INK ? this.scribbleInk() : undefined,
      scribbleTone: (this.scribble() && this.scribbleTone()) || undefined,
      text: this.text().trim(),
      completedAt: this.dateValue(),
      ...audienceFields(audience, this.liveShared() ?? prev, now),
      // editar não desfaz o check: a finalizada continua finalizada, no mesmo dia (e quem finalizou só para si, numa
      // compartilhada: a marca de cada um continua; PLANO-FINALIZAR-PARA-MIM.md). Da compartilhada, o de agora, e não
      // o de quando se começou: a marca (ou o "todos finalizaram") que chegou no meio não sai ao salvar
      ...(doneNow?.doneAt ? { doneAt: doneNow.doneAt } : {}),
      ...(doneNow?.doneBy ? { doneBy: doneNow.doneBy } : {}),
      // os marca-páginas não se mexem escrevendo: os de agora (os que chegaram no meio também) vão junto, e a loja os
      // leva para onde as linhas deles foram no texto novo (ver `ReviewStore.update`)
      ...(marks?.length ? { bookmarks: marks } : {}),
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
    };
    // tira os campos vazios (undefined) que a prévia leva
    const clean = Object.fromEntries(Object.entries(note).filter(([, v]) => v !== undefined)) as unknown as Review;
    // a prévia leva a marca de quem vê; fica só a que vale
    const seen = audienceFields(audience, this.liveShared() ?? prev, now);
    if (!seen.private) delete (clean as Partial<Review>).private;
    if (!seen.quiet) delete (clean as Partial<Review>).quiet;
    // mudou o título: os links das outras anotações (e das resenhas) que abriam esta passam para o título novo
    const notes = notesOf(this.store.reviews());
    const others = this.store.reviews().filter((r) => !isNote(r));
    // nova, criada por um link e com outro título: o link de onde veio passa para o título novo
    // (se nenhuma outra anotação já atende por aquele título)
    const born = !prev && o.linkTitle && linkKey(o.linkTitle) !== linkKey(name) ? { ...clean, game: { ...clean.game, name: o.linkTitle } } : null;
    const relinked = prev
      ? relinkAfterRename(notes, prev, name, now, others)
      : born
        ? relinkAfterRename([...notes, born], born, name, now, others)
        : [];
    // numa de grupo compartilhado, o dono do grupo muda o grupo dela pela nuvem (o grupo dela é o do documento)
    const inGroup = prev ? this.shared.get(clean.id)?.grupo : null;
    const fromGroup = inGroup ? (this.sharedGroups.names().get(inGroup) ?? null) : null;
    const moveTo = inGroup && fromGroup !== null && this.sharedGroups.movesNotesOf(inGroup) && lookKey(clean.category ?? '') !== lookKey(fromGroup) ? (clean.category ?? null) : undefined;
    const done: NotaGravada = { id: clean.id, isNew: !prev, relinked: relinked.length, viaNuvem: false };
    // (`moved`: a nuvem acabou de mudar o grupo, e a anotação daqui mudou por isso, não por outro aparelho: a edição
    // parte dela, sem guardar a de antes como uma versão que chegou enquanto se escrevia)
    const commit = (moved = false) => {
      if (prev) this.store.update(moved ? { ...clean, updatedAt: new Date().toISOString() } : clean, moved ? (this.store.get(clean.id) ?? prev) : prev);
      else this.store.add(clean);
      for (const n of relinked) this.store.update(n);
    };
    if (moveTo === undefined) {
      commit();
      return done;
    }
    // saindo do grupo (para fora ou para outro): quem está nele e não no novo deixa de vê-la, então pergunta antes
    if (!(await this.okOutOfSharedGroup(inGroup!, fromGroup!, this.sharedGroups.ofCategory(moveTo), o.voltar))) return null;
    // o grupo muda na nuvem antes de tudo: recusado (sem rede, sem poder), nada muda aqui, nem o quadro, e quem
    // escreve continua com a escolha
    if (this.movingGroup()) return null;
    this.movingGroup.set(true);
    try {
      await this.sharedGroups.moveNote(clean.id, moveTo);
    } catch (err: unknown) {
      this.movingGroup.set(false);
      this.toasts.show(err instanceof CloudError ? err.message : `Não deu para tirar “${name}” do grupo ${fromGroup} agora. Tente de novo.`);
      return null;
    }
    this.movingGroup.set(false);
    // a edição vale mesmo com quem escrevia já fechado enquanto a nuvem respondia
    commit(true);
    return { ...done, viaNuvem: true };
  }

  /**
   * A anotação vai sem categoria ou sem nenhuma tag: "Tem certeza que deseja salvá-la sem?", com o
   * "Nunca mais me perguntar isso" (que desliga a pergunta do que faltou; os Ajustes ligam de novo).
   * Voltar leva para o que faltou. Numa anotação que já existia, só pergunta pelo que ela tinha e
   * perdeu agora: a que já estava sem categoria (ou sem tag) é salva sem pergunta nenhuma.
   */
  private async okWithoutLabels(voltar: (parte: VoltarPara) => void): Promise<boolean> {
    const prev = this.editing();
    const hadCategory = !prev || !!prev.category?.trim();
    const hadTag = !prev || !!prev.tags?.length;
    const noCategory = hadCategory && !this.noteCategory() && this.settings.askNoCategory();
    // a categoria pode pedir (ou dispensar) a pergunta da tag, na engrenagem do mural
    const category = this.noteCategory();
    const config = this.settings.notesConfig();
    const noTag = hadTag && !this.noteTags().length && asksTag(config, category, this.settings.askNoTag());
    if (!noCategory && !noTag) return true;
    const { ok, checked } = await this.confirm.askChecked({
      title: noCategory && noTag ? 'Sem grupo e sem tag' : noCategory ? 'Sem grupo' : 'Sem tag',
      text: `Essa anotação não tem ${noCategory && noTag ? 'grupo nem tag' : noCategory ? 'grupo' : 'tag'}. Tem certeza que deseja salvá-la sem?`,
      confirm: this.editing() ? 'Salvar assim' : 'Pregar assim',
      cancel: 'Voltar',
      icon: null,
      tone: 'neutro',
      check: 'Nunca mais me perguntar isso',
    });
    if (checked) {
      if (noCategory) this.settings.askNoCategory.set(false);
      // a categoria que pedia a pergunta deixa de pedir; senão, o mural inteiro para de perguntar
      if (noTag) {
        if (category && prefsOf(config, category).askTag) this.settings.setCategoryPrefs(category, { askTag: false });
        else this.settings.askNoTag.set(false);
      }
    }
    // Voltar: abre a parte do que faltou, com o foco na busca dela
    if (!ok) voltar(noCategory ? 'grupo' : 'tags');
    return ok;
  }

  /**
   * O dono tira a anotação do grupo compartilhado, para fora (`to` vazio: ela fica só dele) ou para outro grupo
   * compartilhado: quem está no de agora e não no novo deixa de vê-la, até quem a escreveu. Voltar abre o Grupo.
   */
  private async okOutOfSharedGroup(groupId: string, name: string, to: SharedGroup | undefined, voltar: (parte: VoltarPara) => void): Promise<boolean> {
    const g = this.sharedGroups.get(groupId);
    const me = this.account.account()?.codigo ?? null;
    const staying = new Set(to ? [to.dono.codigo, ...to.membros.map((p) => p.codigo)] : []);
    const leaving = (g?.membros ?? []).filter((p) => p.codigo !== me && !staying.has(p.codigo));
    if (!leaving.length) return true;
    const others = leaving.map((p) => p.nome);
    const author = this.shared.get(this.id())?.criadoPor;
    const wrote = author && leaving.some((p) => p.codigo === author.codigo) ? ` ${author.nome} escreveu esta anotação e também deixa de vê-la.` : '';
    const where = to ? `No grupo ${this.noteCategory()}` : 'Fora do grupo, ela fica só sua';
    const ok = await this.confirm.ask({
      title: `Tirar do grupo ${name}?`,
      text: `${where}: ${namesOf(others)} ${others.length > 1 ? 'deixam' : 'deixa'} de vê-la.${wrote}`,
      confirm: 'Salvar assim',
      cancel: 'Voltar',
      icon: null,
      tone: 'neutro',
    });
    if (!ok) voltar('grupo');
    return ok;
  }

  /**
   * A anotação vai para um grupo compartilhado em que ainda não estava: quem está nele passa a vê-la
   * (PLANO-COMPARTILHAR.md, 4.4.4); no grupo de outra pessoa, ela passa a ser do grupo. Voltar abre o Grupo.
   */
  private async okIntoSharedGroup(audience: Audience, voltar: (parte: VoltarPara) => void): Promise<boolean | 'publica'> {
    const g = this.sharedGroups.ofCategory(this.noteCategory());
    if (!g) return true;
    const prev = this.editing();
    const name = this.noteCategory()!;
    const already = !!prev && this.sharedGroups.ofCategory(prev.category)?.id === g.id;
    // num grupo público, a privada fica pública (sem ir para o Feed): entrando nele, pergunta antes, com as
    // palavras do pedido; já nele, ela continua pública (o grupo é público), sem pergunta
    if (g.publico && audience === 'privada' && already) return 'publica';
    if (g.publico && audience === 'privada') {
      const ok = await this.confirm.ask({
        ...intoPublicGroupAsk(name, 1, g),
        confirm: this.editing() ? 'Salvar assim' : 'Pregar assim',
        cancel: 'Voltar',
        icon: null,
        tone: 'neutro',
      });
      if (!ok) voltar('grupo');
      return ok ? 'publica' : false;
    }
    if (already) return true;
    const me = this.account.account()?.codigo ?? null;
    const ask = intoGroupAsk(g, name, me);
    if (!ask) return true;
    const ok = await this.confirm.ask({
      ...ask,
      confirm: this.editing() ? 'Salvar assim' : 'Pregar assim',
      cancel: 'Voltar',
      icon: null,
      tone: 'neutro',
    });
    if (!ok) voltar('grupo');
    return ok;
  }
}
