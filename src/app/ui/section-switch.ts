import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { LucideIconData } from 'lucide-angular';
import { filter, map } from 'rxjs';
import { AreaSection, NOTE_SECTIONS, REVIEW_SECTIONS, areaOf, isVisitPath, pathOf, reviewPath, sectionOf } from '../core/areas';
import { Mural } from '../core/mural';
import { ICON, IconModule } from './icons';
import { TitleDock } from './title-dock';

/** O desenho de cada seção (o rascunho do dono: a folha, as colunas, a carta com "?"; o relógio e a estrela). */
const ICONE_DA_SECAO: Record<string, LucideIconData> = {
  'anotacoes:': ICON.secaoMural,
  'anotacoes:kanban': ICON.secaoKanban,
  'anotacoes:estudos': ICON.secaoFlashcards,
  'analises:': ICON.secaoMural,
  'analises:pra-depois': ICON.relogio,
  'analises:wishlist': ICON.estrela,
};

/** Uma seção, já com o endereço, o desenho e se é a aberta. */
interface Section {
  label: string;
  link: string;
  icon: LucideIconData;
  on: boolean;
}

/**
 * As seções da parte, dentro da barra, no começo (PLANO-HEADER.md, H5): Mural, Kanban e Flashcards nas Anotações;
 * Mural, Pra depois e Wishlist nas Análises. Um seletor de três, como o da leitura: a aberta é a folha clara sobre o
 * fundo de tinta rala. Acha as seções e a aberta pelo endereço, como a barra da página fazia; fora delas (a visita,
 * Outros), não aparece. Ou a palavra ou o desenho, nunca os dois (o dono, 08/dez): largo, só a palavra; no celular,
 * só o desenho (o nome vai no `title` e no leitor de tela).
 *
 * Uma página sem a barra de ferramentas (o Kanban sem quadro, o mural vazio) não tem onde pô-lo: aí a linha do nome
 * (ui/area-bar.ts) traz o dela, na parede (`onWall`), para ninguém ficar sem as seções.
 */
@Component({
  selector: 'app-section-switch',
  imports: [IconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.sem-secoes]': '!sections().length', '[class.na-parede]': 'onWall()' },
  template: `
    @if (sections().length) {
      <nav class="seg" [attr.aria-label]="label()">
        @for (s of sections(); track s.label) {
          <a class="secao" [routerLink]="s.link" [class.on]="s.on" [attr.aria-current]="s.on ? 'page' : null" [title]="s.label">
            <lucide-icon [img]="s.icon" [size]="16" aria-hidden="true" />
            <span class="secao-nome">{{ s.label }}</span>
          </a>
        }
      </nav>
    }
  `,
  styles: `
    /* só os desenhos (o nome fica para o leitor de tela) */
    @mixin so-desenho {
      .secao {
        width: 40px;
        padding: 0;

        lucide-icon {
          display: inline-flex;
        }
      }
      .secao-nome {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
    }

    :host {
      display: inline-flex;
      flex: none;
    }
    :host(.sem-secoes) {
      display: none;
    }

    .seg {
      display: inline-flex;
      gap: 2px;
      padding: 3px;
      border-radius: 10px;
      background: rgb(21 21 21 / 0.06);
    }

    .secao {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      height: 34px;
      padding: 0 13px;
      border-radius: 7px;
      color: rgb(21 21 21 / 0.62);
      font: 700 0.82rem/1 var(--f-label);
      letter-spacing: 0.07em;
      text-transform: uppercase;
      text-decoration: none;
      white-space: nowrap;
      transition:
        background-color var(--t-ui) var(--ease-ui),
        color var(--t-ui) var(--ease-ui);

      /* largo, só a palavra: o desenho fica para o celular */
      lucide-icon {
        display: none;
        flex: none;
      }

      &:hover:not(.on) {
        background: rgb(21 21 21 / 0.06);
        color: var(--ink);
      }

      &:focus-visible {
        outline: 2.5px solid var(--focus);
        outline-offset: 1px;
      }

      &.on {
        background: #fffdf8;
        color: var(--ink);
        box-shadow: 0 1px 2px rgb(0 0 0 / 0.16);
      }

      @media (pointer: coarse) {
        height: 38px;
      }
    }

    /* na parede (na linha do nome, quando a página não tem barra): o giz */
    :host(.na-parede) {
      .seg {
        background: rgb(243 239 230 / 0.08);
      }
      .secao:not(.on) {
        color: rgb(243 239 230 / 0.68);
      }
      .secao:hover:not(.on) {
        background: rgb(243 239 230 / 0.1);
        color: var(--wall-ink);
      }
      .secao.on {
        background: rgb(243 239 230 / 0.92);
      }
    }

    /* celular, e a barra estreita (PLANO-HEADER.md, H6: ela mede a si mesma): só os desenhos */
    @media (max-width: 720px) {
      @include so-desenho;
    }

    @container barra (max-width: 820px) {
      @include so-desenho;
    }

    @media (prefers-reduced-motion: reduce) {
      .secao {
        transition: none;
      }
    }
  `,
})
export class SectionSwitch implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly mural = inject(Mural);
  private readonly dock = inject(TitleDock);

  /** O da linha do nome, na parede (não conta no `TitleDock`: é ele que aparece quando a página não tem o dela). */
  readonly onWall = input(false);

  private readonly path = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => pathOf((e as NavigationEnd).urlAfterRedirects)),
    ),
    { initialValue: pathOf(this.router.url) },
  );

  private readonly area = computed(() => (isVisitPath(this.path()) ? null : areaOf(this.path())));

  /** As seções da parte aberta; com uma só, nenhuma (não há o que escolher). */
  protected readonly sections = computed<Section[]>(() => {
    const area = this.area();
    if (area !== 'analises' && area !== 'anotacoes') return [];
    const kind = this.mural.kind();
    const list: readonly AreaSection[] = area === 'analises' ? REVIEW_SECTIONS : NOTE_SECTIONS;
    const open = sectionOf(this.path(), list);
    const out = list.map((s) => ({
      label: s.label,
      link: area === 'analises' ? reviewPath(kind, s.slug) : '/anotacoes' + (s.slug ? '/' + s.slug : ''),
      icon: ICONE_DA_SECAO[`${area}:${s.slug}`] ?? ICON.secaoMural,
      on: s === open,
    }));
    return out.length < 2 ? [] : out;
  });

  protected readonly label = computed(() => (this.area() === 'analises' ? 'Seções das análises' : 'Seções das anotações'));

  ngOnInit(): void {
    if (!this.onWall()) this.dock.sections.update((n) => n + 1);
  }

  ngOnDestroy(): void {
    if (!this.onWall()) this.dock.sections.update((n) => n - 1);
  }
}
