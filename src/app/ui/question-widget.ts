import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, input } from '@angular/core';
import { Questao, certasDitas, leQuestao, letraDa } from '../../../contrato/api-v1/widget-questao';
import { calloutPaper } from '../core/callouts';
import { ICON, IconModule } from './icons';
import { answerKey } from '../core/widget-answers';
import { WidgetAnswers, answerPlace, questionWhat } from '../core/widget-answers-store';
import { snapToLines } from './line-snap';
import { RichText } from './rich-text';

let uid = 0;

/** Como cada alternativa ficou, depois de responder. */
type Estado = 'acertou' | 'errou' | 'faltou' | 'neutra';

/**
 * O widget QUESTÃO (PLANO-QUESTAO.md, seção 3): uma questão de múltipla escolha colada no texto, no papel do card do
 * texto (o jeito Pergunta: a faixa amarela de recado e a folha clara por cima; `cor:` troca o papel, como nos cards;
 * na leitura no escuro, o card escuro deles). A pergunta, as alternativas e as explicações são o texto formatado de
 * verdade (`RichText`), com todo o markdown.
 *
 * A pergunta é o título da faixa; as alternativas, a folha lisa com as letras "a)" na margem, a caneta. Quem lê
 * escolhe (uma, ou várias no verdadeiro ou falso), passando o marca-texto, e aperta Responder: a correção vem na letra,
 * como numa prova (o visto na que marcou certa, o xis e o risco na que marcou errada, o círculo verde na certa que
 * faltou), cada uma mostra a explicação dela, e o que deu vem sublinhado no pé ("Correto!", "Incorreto · A certa era a
 * B", "1/2 certas · 1 errada marcada"). "Tentar de novo" volta ao começo. A resposta é de quem lê, nunca do texto: fica
 * nas respostas dos widgets (core/widget-answers-store.ts), que vão para a conta e atravessam os aparelhos, achada pelo
 * `id:` da questão (mexer nela não perde a resposta) e, sem id, pela linha dela.
 *
 * Na peça do modo Visual (`editavel`), a questão mostra a chave (as certas marcadas, as explicações) e não responde:
 * mexer é na folha do widget.
 */
@Component({
  selector: 'app-question-widget',
  imports: [IconModule, RichText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(click)': 'stay($event)' },
  template: `
    @let q = questao();
    @let feita = sent();
    <div class="lugar">
      <section class="questao" [attr.data-jeito]="jeito()" data-colado [class.respondida]="feita" [class.chave]="editavel()" [attr.aria-labelledby]="id + '-p'">
        <!-- a pergunta no lugar do título do card (a classe não é .pergunta: essa é a do editor de fichas, global) -->
        <header class="faixa">
          @if (q.pergunta.trim()) {
            <div class="enunciado" [id]="id + '-p'"><app-rich-text [text]="q.pergunta" /></div>
          } @else {
            <p class="enunciado vazia" [id]="id + '-p'">Uma questão sem pergunta.</p>
          }
          <span class="pede">{{ q.modo === 'uma' ? 'Uma certa' : 'Marque as certas' }}</span>
        </header>
        <div class="miolo">
          @if (q.alternativas.length) {
            <div class="alternativas" [attr.role]="q.modo === 'uma' ? 'radiogroup' : 'group'" [attr.aria-labelledby]="id + '-p'">
              @for (a of q.alternativas; track $index; let i = $index) {
                @let e = estados()[i];
                @let marcada = chosen().has(i);
                <label class="alt tocavel" [class.marcada]="marcada" [attr.data-estado]="e">
                  <input
                    class="sr-only"
                    [type]="q.modo === 'uma' ? 'radio' : 'checkbox'"
                    [name]="id"
                    [checked]="marcada"
                    [disabled]="feita"
                    (change)="toggle(i)"
                  />
                  <!-- a letra na margem, "a)"; respondida, o visto ou o xis no lugar dela, e o círculo na que faltou (o CSS) -->
                  <span class="alt-marca" aria-hidden="true">{{ letra(i).toLowerCase() }})</span>
                  <span class="alt-texto">
                    <span class="sr-only">{{ letra(i) }}) </span>
                    <app-rich-text [text]="a.texto" />
                    @if (feita) {
                      <span class="sr-only">{{ dito(e) }}</span>
                      @if (a.porque.trim()) {
                        <span class="porque"><app-rich-text [text]="a.porque" /></span>
                      }
                    }
                  </span>
                </label>
              }
            </div>
          }
          @if (!editavel()) {
            <footer class="pe">
              <!-- os botões à esquerda, onde a mão já está; o que deu à direita (assim o pé nunca fica vazio de um lado) -->
              @if (feita) {
                @let r = result();
                <button type="button" class="botao de-novo tocavel" (click)="again()">
                  <lucide-icon [img]="AgainIcon" [size]="16" aria-hidden="true" />
                  Tentar de novo
                </button>
                <!-- a nota sublinhada na cor dela; o resto, as erradas em vermelho ou a certa que era na tinta -->
                <p class="deu" [attr.data-deu]="r.tudo ? 'certo' : 'errado'">
                  <span class="deu-nota" [attr.data-tom]="r.notaCerta ? 'certo' : 'errado'">{{ r.nota }}</span>
                  @if (r.resto) {
                    <span class="deu-resto" [attr.data-tom]="r.erradas ? 'errado' : null">· {{ r.resto }}</span>
                  }
                </p>
              } @else {
                <button type="button" class="botao responder tocavel" [disabled]="!canSend()" (click)="send()">{{ q.modo === 'varias' && !chosen().size ? 'Responder: nenhuma é certa' : 'Responder' }}</button>
              }
            </footer>
          }
          <!-- no papel (o PDF), a resposta no pé, como num gabarito; na tela, nunca aparece -->
          @if (certas()) {
            <p class="gabarito" aria-hidden="true">Resposta: {{ certas() }}</p>
          }
          <!-- o que deu, para o leitor de tela, quando se responde -->
          <p class="sr-only" aria-live="polite">{{ feita && !editavel() ? result().texto : '' }}</p>
        </div>
      </section>
    </div>
  `,
  styleUrl: './question-widget.scss',
})
export class QuestionWidget {
  readonly args = input.required<readonly string[]>();
  /** No modo Visual, a peça do editor: mostra a chave e não responde. */
  readonly editavel = input(false);

  private readonly answers = inject(WidgetAnswers);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  protected readonly AgainIcon = ICON.recomecar;
  protected readonly id = `questao-${++uid}`;
  protected readonly letra = letraDa;

  protected readonly questao = computed<Questao>(() => leQuestao(this.args()), { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) });
  protected readonly certas = computed(() => certasDitas(this.questao()));
  /** O papel do card: o da cor escrita (as dos cards do texto) ou, sem ela, o do jeito Pergunta. */
  protected readonly jeito = computed(() => calloutPaper('pergunta', this.questao().cor ?? ''));
  /** Onde mora a resposta: pelo `id:` da questão e, sem, pela linha dela sem o id (a de antes do id continua). */
  private readonly key = computed(() => answerPlace('questao', this.questao().id, questionWhat(this.args())), { equal: (a, b) => a.key === b.key && a.old === b.old });
  /**
   * A forma das alternativas de agora: quantas são e quais são as certas. Pôr, tirar ou trocar alternativas de lugar
   * muda a forma, e a resposta de antes (as escolhidas são posições) não vale mais; corrigir o texto de uma, não.
   */
  private readonly alts = computed(() => answerKey('questao', this.questao().modo + this.questao().alternativas.map((a) => (a.certa ? '1' : '0')).join('')));
  private readonly answer = computed(() => {
    const a = this.answers.of(this.key());
    return a?.kind === 'questao' && (!a.alts || a.alts === this.alts()) ? a : null;
  });

  /** As escolhidas; na chave do Visual, as certas. */
  protected readonly chosen = computed(() => new Set(this.editavel() ? this.questao().alternativas.flatMap((a, i) => (a.certa ? [i] : [])) : (this.answer()?.chosen ?? [])));
  protected readonly sent = computed(() => this.editavel() || !!this.answer()?.sent);

  protected readonly estados = computed<(Estado | null)[]>(() => {
    const chosen = this.chosen();
    return this.questao().alternativas.map((a, i) => (!this.sent() ? null : a.certa ? (chosen.has(i) ? 'acertou' : 'faltou') : chosen.has(i) ? 'errou' : 'neutra'));
  });

  /** Uma certa pede a escolhida; no verdadeiro ou falso, responder sem marcar nenhuma é dizer que nenhuma é certa. */
  protected readonly canSend = computed(() => this.questao().alternativas.length > 0 && (this.questao().modo === 'varias' || this.chosen().size === 1));

  /**
   * O que deu, nas palavras do dono (07/dez): uma certa, "Correto!" ou "Incorreto · A certa era a B"; várias, a conta
   * das certas e as erradas marcadas, "1/2 certas · 1 errada marcada". A `nota` vai sublinhada, verde quando achou
   * todas as certas (`notaCerta`); o `resto` vem depois do ponto (vermelho quando são as `erradas`). `texto` é a
   * frase inteira, para o leitor de tela.
   */
  protected readonly result = computed(() => {
    const q = this.questao();
    const chosen = this.chosen();
    const certas = q.alternativas.flatMap((a, i) => (a.certa ? [i] : []));
    const acertos = certas.filter((i) => chosen.has(i)).length;
    const erros = [...chosen].filter((i) => !q.alternativas[i]?.certa).length;
    const tudo = acertos === certas.length && !erros;
    let nota: string;
    let resto = '';
    if (q.modo === 'uma' || !certas.length) {
      nota = tudo ? 'Correto!' : 'Incorreto';
      if (!certas.length) resto = erros ? `Nenhuma era certa · ${erros} ${erros === 1 ? 'errada marcada' : 'erradas marcadas'}` : 'Nenhuma era certa';
      else if (!tudo) resto = `A certa era a ${letraDa(certas[0])}`;
    } else {
      nota = `${acertos}/${certas.length} ${certas.length === 1 ? 'certa' : 'certas'}`;
      if (erros) resto = `${erros} ${erros === 1 ? 'errada marcada' : 'erradas marcadas'}`;
    }
    const porConta = q.modo === 'varias' && certas.length > 0;
    return { tudo, nota, resto, notaCerta: porConta ? acertos === certas.length : tudo, erradas: porConta && erros > 0, texto: resto ? `${nota} · ${resto}` : nota };
  });

  constructor() {
    // o que sobra até a linha da pauta fica dentro da folha (a --pauta-folga), e não embaixo do card: o vão entre
    // duas questões é o mesmo, respondidas ou não
    snapToLines('.lugar', undefined, true);
  }

  protected dito(e: Estado | null): string {
    return e === 'acertou' ? ' (certa, você marcou)' : e === 'faltou' ? ' (certa)' : e === 'errou' ? ' (errada, você marcou)' : ' (errada)';
  }

  protected toggle(i: number): void {
    if (this.sent()) return;
    const now = new Set(this.answer()?.chosen ?? []);
    if (this.questao().modo === 'uma') {
      now.clear();
      now.add(i);
    } else if (now.has(i)) now.delete(i);
    else now.add(i);
    this.answers.put(this.key(), { kind: 'questao', chosen: [...now].sort((a, b) => a - b), alts: this.alts() });
  }

  protected send(): void {
    if (!this.canSend()) return;
    this.answers.put(this.key(), { kind: 'questao', chosen: [...this.chosen()].sort((a, b) => a - b), sent: true, alts: this.alts() });
    // o Responder sai e as alternativas se travam: o foco vai para o Tentar de novo, e não para o começo da página
    this.focus('.de-novo');
  }

  protected again(): void {
    this.answers.clear(this.key());
    this.focus('.alt input');
  }

  private focus(selector: string): void {
    afterNextRender(() => this.host.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true }), { injector: this.injector });
  }

  /** O toque no que se toca não sobe (na ficha do mural, abriria a leitura). */
  protected stay(e: Event): void {
    if (e.target instanceof Element && e.target.closest('button, label, input')) e.stopPropagation();
  }
}
