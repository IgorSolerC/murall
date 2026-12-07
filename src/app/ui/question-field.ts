import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, effect, inject, input, output, signal } from '@angular/core';
import { ALTERNATIVAS_MAX, ALTERNATIVAS_MIN, Alternativa, ModoDaQuestao, Questao, comUmaCerta, letraDa, problemaDaQuestao } from '../../../contrato/api-v1/widget-questao';
import { questionOf } from '../core/widgets';
import { ICON, IconModule } from './icons';

/** Quantas alternativas uma questão nova começa com (em branco). */
const NOVA = 4;

const vazia = (): Alternativa => ({ texto: '', certa: false, porque: '' });

/**
 * A questão na folha do widget (o campo `question`, PLANO-QUESTAO.md, seção 4): a pergunta, quantas são certas (uma ou
 * várias) e as alternativas, cada uma com o texto, a marca de certa e a explicação (que abre pelo "Por quê?"). Com uma
 * certa, marcar uma desmarca a outra: a folha não deixa duas. O valor do campo é a questão em JSON (`questionOf`).
 *
 * O que falta, depois de tentar pôr, se diz embaixo, e o foco do Pôr vai direto para o lugar (o `data-campo` anda com o
 * que falta: a pergunta, a primeira alternativa vazia ou a primeira marca de certa).
 */
@Component({
  selector: 'app-question-field',
  imports: [IconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let q = questao();
    @let onde = falta();
    <div class="bloco">
      <label class="rotulo" [for]="ids() + '-pergunta'">A pergunta</label>
      <span class="campo grande" [class.erro]="missing() && onde === 'pergunta'">
        <textarea
          [id]="ids() + '-pergunta'"
          rows="2"
          maxlength="6000"
          [attr.data-campo]="onde === 'pergunta' || !onde ? 'question' : null"
          placeholder="Escreva a pergunta. Negrito, marca-texto, listas e o resto do markdown valem."
          [value]="q.pergunta"
          (input)="setPergunta($any($event.target).value)"
        ></textarea>
      </span>
    </div>

    <fieldset class="bloco">
      <legend class="rotulo">Quantas são certas</legend>
      <div class="segmentos">
        @for (m of modos; track m.value) {
          <label class="segmento">
            <input type="radio" [name]="ids() + '-modo'" [checked]="q.modo === m.value" (change)="setModo(m.value)" />
            <span class="seg-nome">{{ m.label }}</span>
          </label>
        }
      </div>
      <p class="dica">{{ q.modo === 'uma' ? 'Quem responde escolhe uma alternativa.' : 'Verdadeiro ou falso: quem responde marca todas as certas (pode ser nenhuma).' }}</p>
    </fieldset>

    <fieldset class="bloco">
      <legend class="rotulo">Alternativas</legend>
      <ol class="alternativas" [attr.role]="q.modo === 'uma' ? 'radiogroup' : null" [attr.aria-label]="q.modo === 'uma' ? 'Qual é a certa' : null">
        @for (a of q.alternativas; track $index; let i = $index) {
          <li class="alt" [class.certa]="a.certa">
            <span class="letra" aria-hidden="true">{{ letra(i) }}</span>
            <span class="campo" [class.erro]="missing() && onde === 'alt' && i === firstEmpty()">
              <input
                type="text"
                maxlength="1500"
                enterkeyhint="next"
                [attr.data-campo]="onde === 'alt' && i === firstEmpty() ? 'question' : null"
                [attr.aria-label]="'Alternativa ' + letra(i)"
                placeholder="Alternativa {{ letra(i) }}"
                [value]="a.texto"
                (input)="setAlt(i, { texto: $any($event.target).value })"
                (keydown.enter)="next($event, i)"
              />
            </span>
            <button
              type="button"
              class="marca-certa"
              [class.falta]="missing() && onde === 'certa'"
              [attr.role]="q.modo === 'uma' ? 'radio' : null"
              [attr.aria-checked]="q.modo === 'uma' ? a.certa : null"
              [attr.aria-pressed]="q.modo === 'varias' ? a.certa : null"
              [attr.aria-label]="'A ' + letra(i) + ' é certa'"
              [attr.data-campo]="onde === 'certa' && i === 0 ? 'question' : null"
              (click)="toggleCerta(i)"
            >
              <lucide-icon [img]="RightIcon" [size]="15" aria-hidden="true" />
              Certa
            </button>
            <button type="button" class="icone-btn" [class.on]="aberta(i)" [attr.aria-expanded]="aberta(i)" [attr.aria-controls]="ids() + '-pq-' + i" [attr.aria-label]="'Explicar por que a ' + letra(i) + (a.certa ? ' é' : ' não é') + ' a certa'" title="Por quê?" (click)="toggleExplica(i)">
              <lucide-icon [img]="WhyIcon" [size]="17" aria-hidden="true" />
            </button>
            <button type="button" class="icone-btn" [disabled]="q.alternativas.length <= min" [attr.aria-label]="'Tirar a alternativa ' + letra(i)" title="Tirar" (click)="remove(i)">
              <lucide-icon [img]="RemoveIcon" [size]="17" aria-hidden="true" />
            </button>
            @if (aberta(i)) {
              <span class="campo porque">
                <textarea
                  [id]="ids() + '-pq-' + i"
                  rows="1"
                  maxlength="3000"
                  [attr.aria-label]="'Por que a ' + letra(i) + (a.certa ? ' é' : ' não é') + ' a certa'"
                  [placeholder]="a.certa ? 'Por que ela é a certa' : 'Por que ela não é a certa'"
                  [value]="a.porque"
                  (input)="setAlt(i, { porque: $any($event.target).value })"
                ></textarea>
              </span>
            }
          </li>
        }
      </ol>
      @if (q.alternativas.length < max) {
        <button type="button" class="btn-quiet mais" (click)="add()">
          <lucide-icon [img]="AddIcon" [size]="16" aria-hidden="true" />
          Alternativa
        </button>
      }
    </fieldset>
    @if (missing() && problem(); as p) {
      <p class="aviso" role="alert">{{ p }}</p>
    }
  `,
  styleUrl: './question-field.scss',
})
export class QuestionField {
  /** A questão em JSON (o valor do campo, ver `questionOf`). */
  readonly value = input.required<string>();
  /** Tentou pôr com o que falta: o que falta fica marcado e dito. */
  readonly missing = input(false);
  readonly ids = input('questao');
  readonly changed = output<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  protected readonly RightIcon = ICON.pronto;
  protected readonly WhyIcon = ICON.lampada;
  protected readonly RemoveIcon = ICON.apagar;
  protected readonly AddIcon = ICON.adicionar;
  protected readonly letra = letraDa;
  protected readonly max = ALTERNATIVAS_MAX;
  protected readonly min = ALTERNATIVAS_MIN;
  protected readonly modos: readonly { value: ModoDaQuestao; label: string }[] = [
    { value: 'uma', label: 'Uma certa' },
    { value: 'varias', label: 'Várias certas' },
  ];

  /** A questão de agora; a nova começa com quatro alternativas em branco. */
  protected readonly questao = computed<Questao>(() => {
    const q = questionOf({ question: this.value() });
    return q.alternativas.length ? q : { ...q, alternativas: Array.from({ length: NOVA }, vazia) };
  });
  protected readonly problem = computed(() => problemaDaQuestao(this.questao()));
  /** Onde está o que falta: a pergunta, uma alternativa (a primeira vazia) ou a marca de certa. */
  protected readonly falta = computed<'pergunta' | 'alt' | 'certa' | null>(() => {
    const q = this.questao();
    if (!q.pergunta.trim()) return 'pergunta';
    if (q.alternativas.filter((a) => a.texto.trim()).length < ALTERNATIVAS_MIN) return 'alt';
    return this.problem() ? 'certa' : null;
  });
  protected readonly firstEmpty = computed(() => Math.max(0, this.questao().alternativas.findIndex((a) => !a.texto.trim())));
  /** As explicações abertas à mão (a que tem texto fica aberta sempre). */
  private readonly abertas = signal<ReadonlySet<number>>(new Set());

  constructor() {
    // a questão nova vai para a folha com as quatro em branco: o palco e o Pôr veem o mesmo que a folha
    effect(() => {
      if (!questionOf({ question: this.value() }).alternativas.length) this.emit(this.questao());
    });
  }

  protected aberta(i: number): boolean {
    return this.abertas().has(i) || !!this.questao().alternativas[i]?.porque;
  }

  protected setPergunta(pergunta: string): void {
    this.emit({ ...this.questao(), pergunta });
  }

  protected setModo(modo: ModoDaQuestao): void {
    const q = this.questao();
    // com uma certa, só a primeira das marcadas continua certa
    this.emit(comUmaCerta({ ...q, modo, alternativas: q.alternativas.map((a) => ({ ...a })) }));
  }

  protected setAlt(i: number, patch: Partial<Alternativa>): void {
    const q = this.questao();
    this.emit({ ...q, alternativas: q.alternativas.map((a, j) => (j === i ? { ...a, ...patch } : a)) });
  }

  protected toggleCerta(i: number): void {
    const q = this.questao();
    const on = !q.alternativas[i]?.certa;
    // com uma certa, a marca anda como num rádio: marcar uma tira a outra (e marcar a certa de novo não a tira)
    if (q.modo === 'uma') this.emit({ ...q, alternativas: q.alternativas.map((a, j) => ({ ...a, certa: j === i })) });
    else this.setAlt(i, { certa: on });
  }

  protected toggleExplica(i: number): void {
    const open = this.aberta(i);
    if (open && this.questao().alternativas[i]?.porque) {
      // com texto, fechar é levar o foco até ele (a explicação escrita não some)
      this.focus(`#${this.ids()}-pq-${i}`);
      return;
    }
    this.abertas.update((s) => {
      const n = new Set(s);
      if (open) n.delete(i);
      else n.add(i);
      return n;
    });
    if (!open) this.focus(`#${this.ids()}-pq-${i}`);
  }

  protected add(): void {
    const q = this.questao();
    if (q.alternativas.length >= ALTERNATIVAS_MAX) return;
    this.emit({ ...q, alternativas: [...q.alternativas, vazia()] });
    this.focus(`.alt:nth-child(${q.alternativas.length + 1}) input`);
  }

  protected remove(i: number): void {
    const q = this.questao();
    if (q.alternativas.length <= ALTERNATIVAS_MIN) return;
    this.emit({ ...q, alternativas: q.alternativas.filter((_, j) => j !== i) });
    // as explicações abertas à mão andam junto com as alternativas
    this.abertas.update((s) => new Set([...s].filter((j) => j !== i).map((j) => (j > i ? j - 1 : j))));
  }

  /** O Enter numa alternativa vai para a próxima (na última, cria outra, se ainda cabe). */
  protected next(e: Event, i: number): void {
    e.preventDefault();
    const q = this.questao();
    if (i + 1 < q.alternativas.length) this.focus(`.alt:nth-child(${i + 2}) input`);
    else if (q.alternativas[i]?.texto.trim()) this.add();
  }

  private emit(q: Questao): void {
    this.changed.emit(JSON.stringify(q));
  }

  private focus(selector: string): void {
    afterNextRender(() => this.host.querySelector<HTMLElement>(selector)?.focus(), { injector: this.injector });
  }
}
