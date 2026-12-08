import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input } from '@angular/core';
import { LucideIconData } from 'lucide-angular';
import { ICON, IconModule } from './icons';
import { Kind, SCORED_KINDS, cap, profileOf } from '../core/kinds';
import { Mural } from '../core/mural';
import { KindChange } from '../core/kind-change';
import { NoteTab } from '../core/note-tabs';
import { TabFit } from './tab-fit';
import { TabMore, TabMoreItem } from './tab-more';

/** O desenho de cada mural. */
export const KIND_ICON: Record<Kind, LucideIconData> = {
  jogos: ICON.jogos,
  livros: ICON.livros,
  filmes: ICON.filmes,
  series: ICON.series,
  animes: ICON.animes,
  musicas: ICON.musicas,
  anotacoes: ICON.anotacoes,
};

/**
 * Os murais (Jogos, Filmes, Livros…) em cápsulas, como os grupos das Anotações (PLANO-HEADER.md, rodada 2; o dono,
 * 08/dez: "Quero que o seletor de tipo de mural de análise seja como o de anotações. Ordenado por quantidade de
 * análises"). Do que tem mais análises para o que tem menos (no empate, a ordem de sempre); a do mural aberto na cor
 * da parte. Os que não cabem vão para o "Mais", o remendo de feltro das abas (ui/tab-more.ts), nunca o bloquinho de
 * papel de antes (o dono, 08/dez: "Este menu deverá usar o mesmo padrão do context menu"). A régua escondida mede
 * cada cápsula, como nos grupos (ui/tab-fit.ts).
 *
 * Nas Análises, em Outros (a página dela e as de dentro que dependem do mural) e em Amigos, um mural por vez.
 */
@Component({
  selector: 'app-kind-tabs',
  imports: [IconModule, TabMore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="abas" role="group" aria-label="Murais">
      @for (x of layout().shown; track x.key) {
        <button
          type="button"
          class="aba orelha-cor"
          [class.on]="x.key === active()"
          [attr.aria-pressed]="x.key === active()"
          [attr.data-mural]="x.key"
          [attr.aria-label]="x.label + ', ' + say(x.n, x.key)"
          (click)="choose(x.key)"
        >
          <lucide-icon [img]="icon(x.key)" [size]="16" aria-hidden="true" />
          <span class="nome">{{ x.label }}</span>
          <span class="n" aria-hidden="true">{{ x.n }}</span>
        </button>
      }
      @if (more().length) {
        <app-tab-more class="aba mais orelha-cor" [class.on]="moreOn()" [groups]="more()" [active]="active()" label="Mais murais" groupsLabel="Murais" (chosen)="choose($event)">
          @if (moreOn()) {
            <lucide-icon [img]="icon(active())" [size]="16" aria-hidden="true" />
          }
          <span class="nome">{{ moreOn() ? activeLabel() : 'Mais' }}</span>
          <lucide-icon class="chev" [img]="ChevronIcon" [size]="15" aria-hidden="true" />
        </app-tab-more>
      }
    </div>

    <!-- a régua de medir: todas as cápsulas, escondidas, para saber quantas cabem -->
    <div class="abas medida" aria-hidden="true">
      @for (x of tabs(); track x.key) {
        <span class="aba" [attr.data-k]="x.key">
          <lucide-icon [img]="icon(x.key)" [size]="16" />
          <span class="nome">{{ x.label }}</span>
          <span class="n">{{ x.n }}</span>
        </span>
      }
      <span class="aba mais" data-k="mais"><span class="nome">Mais</span><lucide-icon class="chev" [img]="ChevronIcon" [size]="15" /></span>
    </div>
  `,
  styles: `
    @use 'divisorias' as div;

    :host {
      position: relative;
      display: block;
      min-width: 0;
      /* a cor das Análises (a etiqueta delas no varal) */
      --cat-cor: var(--stock-rosa);
    }

    .abas {
      @include div.capsulas;
    }

    .medida {
      position: absolute;
      inset: 0 auto auto 0;
      visibility: hidden;
      pointer-events: none;
    }

    .aba {
      @include div.capsula('.on');
    }

    .nome {
      @include div.nome-da-capsula;
    }

    .n {
      @include div.numero-da-capsula;
    }

    .mais {
      @include div.mais-da-capsula;

      .chev {
        transition: rotate var(--t-ui) var(--ease-ui);
      }
    }
    .mais.aberto .chev {
      rotate: 180deg;
    }

    @media (prefers-reduced-motion: reduce) {
      .mais .chev {
        transition: none;
      }
    }
  `,
})
export class KindTabs {
  private readonly mural = inject(Mural);
  private readonly change = inject(KindChange);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** Os murais que entram: os de resenhas (em Amigos, também o de anotações). */
  readonly kinds = input<readonly Kind[]>(SCORED_KINDS);

  protected readonly ChevronIcon = ICON.abrir;

  /** Os murais, do que tem mais análises para o que tem menos (a ordem de sempre no empate). */
  protected readonly tabs = computed<NoteTab[]>(() => {
    const counts = this.mural.counts();
    return this.kinds()
      .map((kind, i) => ({ kind, i, n: counts[kind] ?? 0 }))
      .sort((a, b) => b.n - a.n || a.i - b.i)
      .map(({ kind, n }) => ({ key: kind, label: cap(profileOf(kind).plural), n, total: n }));
  });

  protected readonly active = computed<string>(() => this.mural.kind());

  /** Quais ficam em pé e quais vão para o "Mais" (ui/tab-fit.ts), na ordem da quantidade. */
  private readonly fit = new TabFit({
    host: this.host,
    row: '.abas:not(.medida)',
    tabs: () => this.tabs(),
    active: () => this.active(),
    ordered: () => true,
    hidden: () => undefined,
    lead: () => [],
  });
  protected readonly layout = this.fit.layout;

  /** O "Mais": os murais que não couberam, cada um com o desenho dele. */
  protected readonly more = computed<TabMoreItem[]>(() =>
    this.layout().more.map((x) => ({ key: x.key, label: x.label, n: x.n, look: { color: 'rosa' }, glyph: KIND_ICON[x.key as Kind], say: this.say(x.n, x.key) })),
  );
  /** O mural aberto é um dos do "Mais": ele mostra o nome dele, como aberto. */
  protected readonly moreOn = computed(() => this.more().some((x) => x.key === this.active()));
  protected readonly activeLabel = computed(() => cap(profileOf(this.mural.kind()).plural));

  protected icon(key: string): LucideIconData {
    return KIND_ICON[key as Kind] ?? ICON.camadas;
  }

  /** O número para o leitor de tela: "12 análises" (no mural de anotações, em Amigos, "12 anotações"). */
  protected say(n: number, key: string): string {
    const noun = key === 'anotacoes' ? ['anotação', 'anotações'] : ['análise', 'análises'];
    return `${n} ${n === 1 ? noun[0] : noun[1]}`;
  }

  protected choose(key: string): void {
    this.change.to(key as Kind);
  }
}
