import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { Word, spokenOf } from '../core/dictionary/dictionary';
import { AnswerBy, BrushStroke, DrillAnswer, DrillItem, DrillSetup, JaMatch, WAY_INFO, answerText, checkJa, checkPt, drawDrill, drillQueue, drillRounds, drillScore, readable, redrawDrill } from '../core/dictionary/drill';
import { romajiToKana } from '../core/dictionary/kana';
import { DictionaryMarks } from '../core/dictionary/marks-store';
import { BOUNCE_MS, reducedMotion } from '../core/motion';
import { Voz } from '../core/voz';
import { OwnCancel } from './backdrop-close';
import { loadKleeOne } from './font-sheet';
import { ICON, IconModule } from './icons';
import { WordVoice } from './word-voice';
import { BrushPad, BrushView } from './brush-pad';
import { WordBoard, boardChars } from './word-board';
import { StrokeReplay, Strokes, Tianzige } from './stroke-order';

/** A pergunta de cada jeito, em uma frase. */
const QUESTION: Record<DrillItem['way'], string> = {
  escrever: 'Como se escreve?',
  'pt-jp': 'Como se diz em japonês?',
  'jp-pt': 'O que quer dizer?',
};

const JA_MATCH_SAID: Record<Exclude<JaMatch, null>, string> = {
  escrita: 'Bateu com a escrita',
  leitura: 'Bateu com a leitura',
  romaji: 'Bateu com o romaji',
};

/**
 * A mesa do Treino do dicionário (PLANO-TREINO-DICIONARIO.md, seção 3): a tela cheia da mesa dos Flashcards (a parede,
 * a linha de cima com o Parar, o placar e o Desfazer, e os botões do pé, em ui/_mesa.scss) com uma folha de papel de
 * arroz no meio, a pergunta da palavra. Nos jeitos digitados, a pessoa escreve e confere (Enter): a resposta certa
 * aparece e o site diz se bateu, mas quem decide é ela (Errei 1, Acertei 2; Enter, o sugerido). Desfazer (Z) volta a
 * palavra de antes com o que se tinha escrito. O treino não guarda nada: some ao fechar. Parar depois de alguma
 * resposta mostra o fim, com o que já foi feito.
 *
 * Nas palavras com kanji, responde-se pela escrita ou pela leitura (PLANO-TREINO-RESPOSTA.md, seção 2), cada palavra a
 * dela: a troca na folha fica na marca da palavra (core/dictionary/marks.ts), de quem treina, e vale nos próximos.
 * Com as erradas voltando (seção 3), cada errada vai para o fim da fila até ser acertada, fora da conta de quantas; o
 * placar, o fim e o carimbo contam a primeira resposta de cada palavra.
 */
@Component({
  selector: 'app-word-drill',
  imports: [BrushPad, BrushView, DecimalPipe, IconModule, OwnCancel, StrokeReplay, Tianzige, WordBoard, WordVoice],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './word-drill.html',
  styleUrl: './word-drill.scss',
  host: { '(keydown)': 'onKey($event)' },
})
export class WordDrill {
  private readonly voz = inject(Voz);

  readonly setup = input.required<DrillSetup>();
  /** As palavras que combinam com a montagem (o treino sorteia entre elas). */
  readonly pool = input.required<readonly Word[]>();
  /** O nome do treino na linha de cima (o widget Treino); sem, "Treino". */
  readonly heading = input('');
  /** O botão do fim que fecha a mesa. */
  readonly backLabel = input('Voltar ao dicionário');
  readonly closed = output<void>();
  /** O treino acabou inteiro (não o parado no meio, nem o "as que errei"): a conta, a cada vez. */
  readonly completed = output<{ right: number; total: number }>();
  /** O Desfazer do fim: o treino que acabou inteiro voltou para a mesa, e a conta dele não vale mais. */
  readonly uncompleted = output<void>();

  protected readonly CloseIcon = ICON.fechar;
  protected readonly WrongIcon = ICON.fechar;
  protected readonly RightIcon = ICON.pronto;
  protected readonly UndoIcon = ICON.desfazer;
  protected readonly AgainIcon = ICON.recomecar;
  protected readonly ClearIcon = ICON.borracha;
  protected readonly RetryIcon = ICON.alvo;
  protected readonly ZoomIcon = ICON.aproximar;
  protected readonly UnzoomIcon = ICON.diminuir;
  protected readonly PrevIcon = ICON.anterior;
  protected readonly NextIcon = ICON.proximo;
  protected readonly WAY_INFO = WAY_INFO;
  /** Sem traços (um só, para o quadro não achar que mudou a cada desenho da tela). */
  protected readonly NONE: BrushStroke[] = [];
  protected readonly QUESTION = QUESTION;
  protected readonly calm = reducedMotion();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  private readonly marks = inject(DictionaryMarks);
  /** A palavra da vez pela escrita ou pela leitura: a marca dela, de quem treina (sem marca, pela escrita). */
  protected readonly by = computed<AnswerBy>(() => {
    const it = this.item();
    return it && this.marks.kana(it.word.id) ? 'leitura' : 'escrita';
  });
  /** O que se desenhou do outro lado (escrita ou leitura) da palavra da vez: trocar e voltar não perde nada. */
  private otherSide: BrushStroke[][] | null = null;

  /** As palavras sorteadas, na ordem do treino. */
  protected readonly items = signal<DrillItem[]>([]);
  protected readonly answers = signal<DrillAnswer[]>([]);
  /** O treino acabou (todas respondidas, ou Parar depois de alguma). */
  protected readonly finished = signal(false);
  /** O que a pessoa digitou na palavra da vez, e se já conferiu. */
  protected readonly typed = signal('');
  protected readonly checked = signal(false);
  /** Os traços de cada quadrado (o Escrever à mão), um por caractere. */
  protected readonly drawings = signal<BrushStroke[][]>([]);
  /** Os traços do KanjiVG, quando chegam (o pedaço deles vem sob demanda, só com o Escrever). */
  protected readonly strokes = signal<Record<string, Strokes> | null>(null);
  /** Depois de conferir: o quadrado certo que está se desenhando (um depois do outro). */
  protected readonly replayAt = signal(-1);
  /** O quadrado ampliado (a lupa do Escrever), ou null: todos lado a lado. */
  protected readonly zoomAt = signal<number | null>(null);
  /** A palavra aberta na lousa, por cima do boletim. */
  protected readonly boardWord = signal<Word | null>(null);
  /** O que o leitor de tela diz (conferiu, respondeu). */
  protected readonly spoken = signal('');
  /** A rodada é a das que errou (o resultado dela não é o do treino). */
  private retrying = false;
  private started = Date.now();
  private rounds = 0;
  /** Quando os botões do pé trocaram (o clique duplo não cai no botão que acabou de surgir; ver `BOUNCE_MS`). */
  private swappedAt = 0;

  /** As erradas voltam no fim até a pessoa acertar. */
  protected readonly wrongBack = computed(() => this.setup().wrong === 'voltam');
  /** A fila: as sorteadas e, com as erradas voltando, as erradas de novo no fim. */
  protected readonly queue = computed(() => drillQueue(this.items(), this.answers(), this.setup().wrong));
  /** Cada palavra do treino: a primeira resposta, quantas vezes saiu e se acabou acertada. */
  private readonly byWord = computed(() => drillRounds(this.answers()));
  /** A palavra da vez (null: acabou). */
  protected readonly item = computed(() => (this.finished() ? null : (this.queue()[this.answers().length] ?? null)));
  /** Passou das sorteadas: as erradas de volta (no celular, só "falta 1"). */
  protected readonly correcting = computed(() => this.answers().length >= this.items().length);
  /** Onde está: "3 de 20" nas sorteadas; depois, quantas erradas faltam acertar. */
  protected readonly position = computed(() => {
    const n = this.items().length;
    const at = this.answers().length;
    if (at < n) return `${at + 1} de ${n}`;
    const left = this.queue().length - at;
    return left === 1 ? 'falta 1' : `faltam ${left}`;
  });
  /** A conta: a primeira resposta de cada palavra (corrigir depois não vira acerto). */
  protected readonly score = computed(() => drillScore(this.byWord().map((r) => r.first)));
  /** A palavra da vez tem kanji (com outra leitura): responde-se pela escrita ou pela leitura. */
  protected readonly withKanji = computed(() => {
    const it = this.item();
    return !!it && readable(it.word) && it.word.reading !== it.word.text;
  });
  /** A palavra da vez como se responde (可愛い, ou かわいい pela leitura). */
  protected readonly asked = computed(() => {
    const it = this.item();
    return it ? answerText(it.word, this.by()) : '';
  });
  /** Pela leitura agora, numa palavra que muda com ela. */
  protected readonly byReading = computed(() => this.by() === 'leitura' && this.withKanji());
  /** A troca entre escrita e leitura aparece antes de conferir, onde muda a pergunta: o Escrever e o japonês escrito. */
  protected readonly canSwap = computed(() => {
    const it = this.item();
    return !!it && !this.checked() && this.withKanji() && (it.way === 'escrever' || (it.way === 'jp-pt' && it.show !== 'falado'));
  });

  /**
   * O boletim: as erradas primeiro (é o que ensina), depois as certas, cada uma com o que a pessoa fez em cada vez que
   * saiu (`attempts`, na ordem). A palavra, o "pela leitura" e os quadrados certos (`chars`) seguem a última vez: a
   * pessoa pode ter trocado entre a escrita e a leitura no meio.
   */
  protected readonly report = computed(() => {
    const drawn = (a: DrillAnswer) => (a.item.way === 'escrever' ? boardChars(answerText(a.item.word, a.by)) : []);
    const list = this.byWord().map(({ first: a, all, tries, fixed }) => ({
      ...a,
      by: all[all.length - 1].by,
      tries,
      fixed,
      chars: drawn(all[all.length - 1]),
      attempts: all.map((t) => ({ ok: t.ok, typed: t.typed, drawing: t.drawing, chars: drawn(t) })),
    }));
    return { wrong: list.filter((a) => !a.ok), right: list.filter((a) => a.ok) };
  });
  protected readonly HINT_SAID: Record<string, string> = { som: 'Dica: o som', romaji: 'Dica: o romaji', traducao: 'Dica: a tradução', escrito: 'Japonês escrito', falado: 'Japonês falado' };

  /** Os caracteres da palavra da vez, cada um no seu quadrado (o Escrever à mão). */
  protected readonly chars = computed(() => (this.item()?.way === 'escrever' ? boardChars(this.asked()) : []));
  /** Já traçou alguma coisa em algum quadrado. */
  protected readonly anyDrawn = computed(() => this.drawings().some((d) => d.length > 0));

  /** O romaji digitado lido como kana, ao vivo (o Português → japonês sem teclado japonês). */
  protected readonly asKana = computed(() => {
    const it = this.item();
    const t = this.typed().trim();
    if (it?.way !== 'pt-jp' || !/[a-z]/i.test(t)) return null;
    return romajiToKana(t);
  });

  /** Com o que a resposta bateu (depois de conferir): o que dizer, ou null quando não bateu. */
  protected readonly match = computed<string | null>(() => {
    const it = this.item();
    if (!it || !this.checked()) return null;
    if (it.way === 'pt-jp') {
      const m = checkJa(it.word, this.typed());
      return m ? JA_MATCH_SAID[m] : null;
    }
    if (it.way === 'jp-pt') {
      const sense = checkPt(it.word, this.typed());
      return sense ? `Bateu com “${sense}”` : null;
    }
    return null;
  });

  constructor() {
    loadKleeOne();
    afterNextRender(() => {
      this.dialog().nativeElement.showModal();
      this.begin(this.pool());
    });
    inject(DestroyRef).onDestroy(() => this.voz.hushTitle());
    // os traços chegaram depois de conferir (o pedaço ainda baixava): os quadrados certos se desenham agora
    effect(() => {
      if (!this.strokes()) return;
      untracked(() => {
        if (this.checked() && this.replayAt() >= this.chars().length) this.nextReplay(-1);
      });
    });
  }

  /** Um treino novo com estas palavras (o primeiro, ou o Outro treino do fim). */
  private begin(words: readonly Word[], all = false): void {
    this.retrying = all;
    const voice = this.voz.voicesOf('ja').length > 0;
    const seed = `${Date.now()}:${this.rounds++}`;
    this.items.set(all ? redrawDrill(words, this.setup(), seed, voice) : drawDrill(words, this.setup(), seed, voice));
    if (!this.strokes() && this.items().some((i) => i.way === 'escrever'))
      import('../core/dictionary/strokes').then((m) => this.strokes.set(m.STROKES)).catch(() => undefined);
    this.answers.set([]);
    this.finished.set(false);
    this.started = Date.now();
    this.arrive();
  }

  /** A palavra da vez chega: o campo limpo, a voz quando a pergunta é falada, o foco no campo. */
  private arrive(typed = '', drawing: BrushStroke[][] = []): void {
    this.voz.hushTitle();
    this.otherSide = null;
    this.typed.set(typed);
    this.checked.set(false);
    this.replayAt.set(-1);
    this.zoomAt.set(null);
    this.drawings.set(this.chars().map((_, i) => drawing[i] ?? []));
    this.swappedAt = performance.now();
    const it = this.item();
    if (!it) {
      this.spoken.set(`Treino completo. Acertou ${this.score().right} de ${this.score().total}.`);
      this.focusLater('.boletim .btn-ink');
      return;
    }
    if (this.spokenQuestion(it)) this.say(it.word);
    this.focusLater(it.way === 'escrever' ? '.mostrar' : '.campo input');
  }

  /** Esta palavra pela escrita ou pela leitura, daqui em diante (na marca dela); o desenho do outro lado fica guardado. */
  protected setBy(by: AnswerBy): void {
    const it = this.item();
    if (!it || by === this.by()) return;
    const drawn = this.drawings();
    this.marks.setKana(it.word.id, by === 'leitura');
    this.drawings.set(this.chars().map((_, i) => this.otherSide?.[i] ?? []));
    this.otherSide = drawn;
    this.zoomAt.set(null);
    const n = this.chars().length;
    this.spoken.set(`${by === 'leitura' ? 'Pela leitura' : 'Pela escrita'}${n ? `: ${n === 1 ? '1 caractere' : `${n} caracteres`}` : ''}. Fica assim nos próximos treinos.`);
  }

  /** A pergunta é só a voz: o Japonês → português falado, ou o Escrever com a dica do som. */
  protected spokenQuestion(it: DrillItem): boolean {
    return (it.way === 'jp-pt' && it.show === 'falado') || (it.way === 'escrever' && it.hint === 'som');
  }

  protected say(w: Word): void {
    this.voz.sayTitle(spokenOf(w), 'ja', `dicionario:${w.id}`);
  }

  close(): void {
    const el = this.dialog().nativeElement;
    if (el.open) el.close();
  }

  /** O X e o Esc: depois de alguma resposta, o fim com o que já foi feito; no fim, ou sem nada respondido, fecha. */
  protected stop(): void {
    if (this.answers().length && !this.finished()) {
      this.voz.hushTitle();
      this.finished.set(true);
      this.spoken.set(`Treino parado. Acertou ${this.score().right} de ${this.score().total}.`);
      this.focusLater('.boletim .btn-ink');
    } else this.close();
  }

  protected onCancel(e: Event): void {
    e.preventDefault();
    // com a lupa, o Esc volta aos quadrados lado a lado
    if (this.zoomAt() !== null) this.unzoom();
    else this.stop();
  }

  /** A lupa: o quadrado `i` grande, para escrever com calma (as palavras compridas têm quadrados pequenos). */
  protected zoom(i: number): void {
    this.zoomAt.set(i);
    this.spoken.set(`Quadrado ${i + 1} de ${this.chars().length}, ampliado.`);
  }

  protected zoomStep(d: -1 | 1): void {
    const z = this.zoomAt();
    if (z === null) return;
    const next = Math.max(0, Math.min(this.chars().length - 1, z + d));
    if (next !== z) this.zoom(next);
  }

  protected unzoom(): void {
    const z = this.zoomAt();
    this.zoomAt.set(null);
    if (z !== null) this.focusLater(`.quadros .ampliar[data-i="${z}"]`);
  }

  /** O Enter que confirma a conversão do teclado japonês (kana → kanji) não confere: a pessoa ainda está escrevendo. */
  protected enterInField(e: Event): void {
    const k = e as KeyboardEvent;
    if (k.isComposing || k.keyCode === 229) e.preventDefault();
  }

  /** Conferir: a resposta certa aparece, e o foco vai para o botão que o site sugere. */
  protected check(): void {
    if (!this.item() || this.checked()) return;
    this.checked.set(true);
    this.swappedAt = performance.now();
    if (this.item()?.way === 'escrever') {
      this.zoomAt.set(null);
      // os quadrados certos se desenham um depois do outro, embaixo dos da pessoa; quem decide é ela
      this.nextReplay(-1);
      this.spoken.set('A palavra certa está embaixo de cada quadrado. Acertou?');
      this.focusLater('.acertei');
      return;
    }
    const m = this.match();
    this.spoken.set(m ? `${m}.` : 'Não bateu.');
    this.focusLater(m ? '.acertei' : '.errei');
  }

  protected answer(ok: boolean): void {
    const it = this.item();
    if (!it || !this.checked()) return;
    const by = this.withKanji() ? { by: this.by() } : {};
    const answer: DrillAnswer = it.way === 'escrever' ? { item: it, ok, drawing: this.drawings(), ...by } : { item: it, ok, typed: this.typed(), ...by };
    this.answers.update((list) => [...list, answer]);
    if (this.answers().length >= this.queue().length) {
      this.finished.set(true);
      if (!this.retrying) this.completed.emit({ right: this.score().right, total: this.score().total });
    }
    this.arrive();
    if (!this.finished()) this.spoken.set(ok ? 'Acertou.' : this.wrongBack() ? 'Errou. Ela volta no fim.' : 'Errou.');
  }

  /** Desfazer: a última resposta volta, com o que se tinha escrito, para conferir de novo. */
  protected undo(): void {
    const list = this.answers();
    const last = list.at(-1);
    if (!last) return;
    if (this.finished() && !this.retrying && list.length >= this.queue().length) this.uncompleted.emit();
    this.answers.set(list.slice(0, -1));
    // a resposta volta como foi dada (pela escrita ou pela leitura), com os quadrados dela
    if (last.by) this.marks.setKana(last.item.word.id, last.by === 'leitura');
    this.finished.set(false);
    this.arrive(last.typed ?? '', last.drawing ?? []);
    this.spoken.set('Resposta desfeita');
  }

  /** Os traços de um quadrado mudaram (o pincel). */
  protected setDrawing(i: number, list: BrushStroke[]): void {
    this.drawings.update((all) => all.map((d, j) => (j === i ? list : d)));
  }

  /** O Desfazer de um quadrado: o último traço dele. */
  protected undoIn(i: number): void {
    this.setDrawing(i, (this.drawings()[i] ?? []).slice(0, -1));
  }

  protected clearAll(): void {
    this.drawings.update((all) => all.map(() => []));
  }

  /** O próximo quadrado certo que se desenha (os sem traços, só na letra de pincel, passam na hora). */
  protected nextReplay(i: number): void {
    const chars = this.chars();
    const data = this.strokes();
    let j = i + 1;
    while (j < chars.length && !data?.[chars[j]]) j++;
    this.replayAt.set(j);
  }

  /** O clique que era para o botão de antes (o do teclado, `detail` 0, vale). */
  protected press(e: MouseEvent, what: 'conferir' | 'errei' | 'acertei'): void {
    if (e.detail > 0 && e.timeStamp - this.swappedAt < BOUNCE_MS) return;
    if (what === 'conferir') this.check();
    else this.answer(what === 'acertei');
  }

  /** Outro treino: as mesmas regras, outro sorteio. */
  protected again(): void {
    this.begin(this.pool());
  }

  /** Treinar as que errei: só as erradas deste treino, todas, cada uma com um jeito (e uma dica) sorteado de novo. */
  protected retryWrong(): void {
    const wrong = this.report().wrong.map((a) => a.item.word);
    if (wrong.length) this.begin(wrong, true);
  }

  /** A palavra do boletim na lousa (por cima); fechando, o foco volta para ela. */
  protected openBoard(w: Word): void {
    this.boardWord.set(w);
  }

  protected closeBoard(): void {
    const w = this.boardWord();
    this.boardWord.set(null);
    if (w) this.focusLater(`.boletim [data-palavra="${w.id}"]`);
  }

  protected onKey(e: KeyboardEvent): void {
    // (os recortes da escrita e da leitura são rádios: não são campo)
    const inField = e.target instanceof HTMLElement && !!e.target.closest('input:not([type="radio"]), textarea');
    const key = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (inField && !this.checked()) return;
    // a lousa aberta por cima do boletim tem as teclas dela
    if (this.boardWord()) return;
    const onButton = e.target instanceof Element && !!e.target.closest('button, a[href]');
    // no Escrever, o Enter confere de qualquer lugar (o quadro de traçar não é um campo)
    if (key === 'enter' && !onButton && !this.checked() && this.item()?.way === 'escrever') {
      e.preventDefault();
      this.check();
      return;
    }
    if (e.repeat && ['1', '2', 'enter'].includes(key)) {
      e.preventDefault();
      return;
    }
    if (this.zoomAt() !== null && (key === 'arrowleft' || key === 'arrowright') && !onButton && !(e.target instanceof HTMLInputElement)) {
      e.preventDefault();
      this.zoomStep(key === 'arrowleft' ? -1 : 1);
    } else if (key === 'z') {
      e.preventDefault();
      this.undo();
    } else if (key === 'r') {
      const it = this.item();
      if (it && (this.checked() || this.spokenQuestion(it))) {
        e.preventDefault();
        this.say(it.word);
      }
    } else if (this.checked() && key === '1') {
      e.preventDefault();
      this.answer(false);
    } else if (this.checked() && key === '2') {
      e.preventDefault();
      this.answer(true);
    }
  }

  private focusLater(selector: string): void {
    // a palavra pode ainda não estar desenhada (a mesa acabou de abrir): espera alguns quadros, e o foco não fica no X
    const go = (left: number) => {
      const el = this.dialog().nativeElement.querySelector<HTMLElement>(selector);
      if (el) el.focus();
      else if (left && this.dialog().nativeElement.open) requestAnimationFrame(() => go(left - 1));
    };
    setTimeout(() => go(10));
  }

  /** Quanto tempo o treino levou, dito como gente. */
  protected minutes(): string {
    const m = Math.max(1, Math.round((Date.now() - this.started) / 60_000));
    return m === 1 ? '1 minuto' : `${m} minutos`;
  }
}
