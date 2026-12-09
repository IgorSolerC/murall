import { NgComponentOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, Type, effect, inject, input, signal } from '@angular/core';
import { NoteLinks } from '../core/note-links';
import { WIDGET_LINES, WidgetSize, readAudio, readMedia } from '../core/widgets';
import { AudioTrack } from './audio-track';
import { Countdown } from './countdown';
import { DrillWidget } from './drill-widget';
import { GluedMedia } from './glued-media';
import { PixelArt } from './pixel-art';
import { WordWidget } from './word-widget';

/**
 * Um widget do texto (ver core/widgets.ts), desenhado pelo componente dele. Cada widget novo ganha
 * um `@case` aqui e um componente seu, que recebe os parâmetros como foram escritos. Cada widget
 * vem num `@defer`, para não pesar no carregamento do site.
 *
 * O tamanho (mini, pequeno, médio, grande) é o mesmo para todos e vale em toda parte onde o texto
 * aparece: uma altura em linhas da pauta (`WIDGET_LINES`), a `--widget-alto` (registrada em
 * styles.scss, em px). Cada peça cresce até ela: a foto e o vídeo, o bloquinho do contador, a fita,
 * o disco, a tira. O que é letra de apoio (a legenda, o lado do contador) cresce pouco
 * (`--letra-tam`), para não virar letreiro. Uma peça mais larga que a linha encolhe até caber.
 *
 * Numa caixa que corta o texto (a ficha do mural), o widget fica do tamanho dele, como os outros
 * do mesmo tamanho: o que passa do fim da caixa fica escondido, como o texto (antes ele encolhia até
 * caber no que sobrava, e dois contadores iguais saíam de tamanhos diferentes).
 */
@Component({
  selector: 'app-note-widget',
  imports: [AudioTrack, Countdown, DrillWidget, GluedMedia, NgComponentOutlet, PixelArt, WordWidget],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.tam-mini]': "size() === 'mini'",
    '[class.tam-pequeno]': "size() === 'pequeno'",
    '[class.tam-medio]': "size() === 'medio'",
    '[class.tam-grande]': "size() === 'grande'",
    '[style.--widget-linhas]': 'lines()',
    // a questão é um card: na leitura no escuro, escurece com o texto (src/styles.scss, o @scope da .leitura-escura)
    '[attr.data-escurece]': "name() === 'questao' ? '' : null",
  },
  template: `
    @switch (name()) {
      <!-- o contador também vem à parte (o espaço dele fica guardado, da altura dele) -->
      @case ('contador') {
        @defer (on immediate) {
          <app-countdown [args]="args()" [editavel]="editavel()" />
        } @placeholder {
          <div class="esperando" data-sem-medida></div>
        }
      }
      <!-- a foto colada também vem à parte (ela carrega a imagem depois, de qualquer jeito) -->
      @case ('imagem') {
        @defer (on immediate) {
          <app-glued-media kind="imagem" [args]="args()" [editavel]="editavel()" />
        } @placeholder {
          <div class="esperando" data-sem-medida></div>
        }
      }
      @case ('video') {
        @defer (on immediate) {
          <app-glued-media kind="video" [args]="args()" [editavel]="editavel()" />
        } @placeholder {
          <div class="esperando" data-sem-medida></div>
        }
      }
      @case ('audio') {
        <!-- a fita, o vinil e o player vêm num pedaço à parte do site, carregado só quando aparece uma faixa -->
        @defer (on immediate) {
          <app-audio-track [args]="args()" [editavel]="editavel()" />
        } @placeholder {
          <div class="esperando" data-sem-medida></div>
        }
      }
      <!-- a pixel art: o desenho de algarismos, num pedaço à parte do site -->
      @case ('pixel') {
        @defer (on immediate) {
          <app-pixel-art [args]="args()" [editavel]="editavel()" />
        } @placeholder {
          <div class="esperando" data-sem-medida></div>
        }
      }
      <!-- os do Dicionário Japonês: vêm com as palavras dele, num pedaço à parte do site -->
      @case ('palavra') {
        @defer (on immediate) {
          <app-word-widget [args]="args()" />
        } @placeholder {
          <div class="esperando" data-sem-medida></div>
        }
      }
      @case ('treino') {
        @defer (on immediate) {
          <app-drill-widget [args]="args()" [editavel]="editavel()" />
        } @placeholder {
          <div class="esperando" data-sem-medida></div>
        }
      }
      <!-- a questão de múltipla escolha: o papel do card, com o texto formatado dentro. Ela desenha o texto (a
           pergunta, as alternativas), que desenha este widget: vem por um import() à parte, como a ficha colada -->
      @case ('questao') {
        @if (lazy()?.name === 'questao') {
          <ng-container *ngComponentOutlet="lazy()!.type; inputs: { args: args(), editavel: editavel() }" />
        } @else {
          <div class="esperando" data-sem-medida></div>
        }
      }
      @case ('nota') {
        <!-- a ficha colada: a ficha simples de verdade, que vem por um import() à parte. A ficha do
             mural desenha o texto, que desenha este widget, que desenha a ficha: um import comum
             faria um ciclo, e quem carregasse primeiro acharia o outro ainda vazio -->
        @if (lazy()?.name === 'nota') {
          <ng-container *ngComponentOutlet="lazy()!.type; inputs: { args: args(), links: links(), lines: lines() }" />
        } @else {
          <div class="esperando" data-sem-medida></div>
        }
      }
    }
    <!-- no papel (o PDF, ver ui/pdf-sheet.ts), o vídeo e o som não tocam: o endereço deles vai
         embaixo da peça, clicável no PDF. Na tela, nunca aparece -->
    @if (source(); as s) {
      <a class="fonte" [href]="s.href" target="_blank" rel="noopener noreferrer" tabindex="-1" aria-hidden="true">{{ s.label }}</a>
    }
  `,
  styles: `
    @use 'formatado';

    .fonte {
      display: none;
    }
    :host {
      display: block;
      --letra-tam: 1;
      /* o que vem dentro (a Nota, com o texto de outra anotação) não pendura as listas nem aumenta os títulos: a folha
         dele não tem a margem da leitura. Aqui, no próprio widget, e não no texto em volta: no Editar o widget mora no
         editor, fora do texto da leitura, e a lista da nota colada saía da folha dela (pedido do dono em 09/dez) */
      --lista-pendura: 0;
      --t1-mais: 1;
      --t2-mais: 1;
    }
    /* na unidade da folha: o widget da folha de 1rem em escala (D5 de PLANO-TEXTO-UNICO.md) */
    @include formatado.widget-na-unidade;
    :host > ::ng-deep * {
      /* a altura do tamanho, em linhas do texto: a mesma em toda parte */
      --widget-alto: calc(var(--line, 1.5em) * var(--widget-linhas, 7));
    }
    :host(.tam-mini) {
      --letra-tam: 0.9;
    }
    :host(.tam-pequeno) {
      --letra-tam: 0.95;
    }
    :host(.tam-grande) {
      --letra-tam: 1.15;
    }
    /* o lugar da peça enquanto ela chega: a altura dela, para o texto não pular */
    .esperando {
      min-height: var(--widget-alto);
    }
  `,
})
export class NoteWidget {
  /** O nome do registro ("contador"). */
  readonly name = input.required<string>();
  readonly args = input.required<readonly string[]>();
  readonly size = input<WidgetSize>('medio');
  /** Os links do texto: a Nota (a ficha colada) abre por eles e acha a anotação de um título. */
  readonly links = input<NoteLinks | null>(null);
  /**
   * No modo Visual (ui/visual-editor/pecas.ts), a peça selecionada: a legenda e o título se escrevem
   * direto nela (ver `WidgetField.inline`). Sem isto, a peça é a da leitura.
   */
  readonly editavel = input(false);
  protected readonly lines = computed(() => WIDGET_LINES[this.size()] ?? WIDGET_LINES.medio);
  /** O endereço do vídeo ou do som, para o papel: "youtube.com/watch?v=…" (sem o https:// e o www.). */
  protected readonly source = computed(() => {
    const name = this.name();
    const url = name === 'video' ? readMedia(this.args()).url : name === 'audio' ? readAudio(this.args()).url : '';
    if (!/^https?:\/\//i.test(url)) return null;
    try {
      const u = new URL(url);
      const label = (u.host.replace(/^www\./, '') + u.pathname.replace(/\/$/, '') + u.search).slice(0, 90);
      return { href: u.href, label };
    } catch {
      return null;
    }
  });
  /**
   * A peça que vem por um import() à parte (ver o molde): a ficha colada (o widget Nota) e a questão, que desenham o
   * texto formatado, que desenha este widget. Um import comum faria um ciclo, e quem carregasse primeiro acharia o
   * outro ainda vazio.
   */
  protected readonly lazy = signal<{ name: string; type: Type<unknown> } | null>(null);

  constructor() {
    const destroy = inject(DestroyRef);
    preloadLazy();
    effect(() => {
      const name = this.name();
      if (!LAZY[name] || this.lazy()?.name === name) return;
      // a peça que já veio uma vez desenha na hora, no mesmo quadro (o efeito roda antes do molde): sem o lugar de
      // espera, da altura de um widget médio, trocado pela questão respondida um quadro depois, e o texto pulando
      // (pedido do dono em 09/dez: "ele demora 1 segundo para renderizar… quero que isso seja instantâneo")
      const ready = LOADED.get(name);
      if (ready) {
        this.lazy.set({ name, type: ready });
        return;
      }
      void loadLazy(name).then((type) => {
        if (!destroy.destroyed && this.name() === name) this.lazy.set({ name, type });
      });
    });
  }
}

/** As peças que vêm por um import() à parte (ver `NoteWidget.lazy`). */
const LAZY: Readonly<Record<string, () => Promise<Type<unknown>>>> = {
  nota: () => import('./linked-card').then((m) => m.LinkedCard),
  questao: () => import('./question-widget').then((m) => m.QuestionWidget),
};

/** As que já vieram: a próxima desenha sem esperar. */
const LOADED = new Map<string, Type<unknown>>();

function loadLazy(name: string): Promise<Type<unknown>> {
  return LAZY[name]().then((type) => {
    LOADED.set(name, type);
    return type;
  });
}

let preloading = false;
/**
 * No primeiro widget que aparece (no mural, numa ficha), as duas peças à parte já vêm, num momento calmo: ao abrir a
 * anotação ou ir para o Editar, a questão e a ficha colada já desenham no primeiro quadro.
 */
function preloadLazy(): void {
  if (preloading) return;
  preloading = true;
  const go = () => {
    for (const name of Object.keys(LAZY)) if (!LOADED.has(name)) void loadLazy(name).catch(() => undefined);
  };
  if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 2000 });
  else setTimeout(go, 200);
}

/** Para os testes: a peça já carregada (ou não). */
export function lazyWidgetLoaded(name: string): boolean {
  return LOADED.has(name);
}
