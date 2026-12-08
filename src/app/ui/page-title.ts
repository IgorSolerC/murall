import { ChangeDetectionStrategy, Component, Injectable, OnDestroy, OnInit, computed, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';
import { CALENDAR_PATH, DICTIONARY_PATH, PIXEL_ARTS_PATH, SPENDING_PATH, areaOf, isVisitPath, pathOf } from '../core/areas';
import { PARTES_DO_SITE, PARTE_OUTROS } from '../../../shared/topo-do-murall';
import { ICON, IconModule } from './icons';

/**
 * Quantas linhas do nome as páginas puseram nelas mesmas. Uma página com cápsulas de grupo (o mural de anotações,
 * o Kanban, os Flashcards, o Calendário, os Gastos) põe a linha do nome com as cápsulas dela dentro, na mesma
 * linha; aí a barra da página (ui/area-bar.ts, em cima de todas) não desenha a dela. Do mesmo jeito, as barras de
 * ferramentas contam os seletores de seção delas: sem nenhum, a linha do nome traz o seu.
 */
@Injectable({ providedIn: 'root' })
export class TitleDock {
  readonly inPage = signal(0);
  /** Quantos seletores de seção (ui/section-switch.ts) as barras das páginas puseram. */
  readonly sections = signal(0);
}

/** A cor de cada página de Outros que tem a sua; o resto de Outros fica no azul. */
const COR_DE_OUTROS: Record<string, string> = {
  [CALENDAR_PATH]: 'var(--stock-lilas)',
  [SPENDING_PATH]: 'var(--stock-verde)',
  [PIXEL_ARTS_PATH]: 'var(--stock-vermelho)',
  [DICTIONARY_PATH]: 'var(--stock-vermelho)',
};

/** O nome de cada página de Outros, quando o da aba do navegador é comprido demais para a parede. */
const NOME_DE_OUTROS: Record<string, string> = {
  [DICTIONARY_PATH]: 'Dicionário',
};

/**
 * A linha do nome (PLANO-HEADER.md, H4): o nome da parte à caneta, com o fio de 4px da cor dela, na parede, fora da
 * barra; nas páginas de dentro de Outros, o nome delas e a volta "← Outros". O que quem usa põe dentro (as cápsulas
 * dos grupos, as dos murais) vem na mesma linha, ao lado do nome; no celular, embaixo dele.
 *
 * O nome não é um título para o leitor de tela (a página tem o h1 dela): é a placa da parede.
 *
 * Na visita, o nome não aparece (ela tem o cabeçalho de quem se visita); as cápsulas, sim.
 */
@Component({
  selector: 'app-page-title',
  imports: [IconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.sem-nome]': '!name()' },
  template: `
    @if (name(); as n) {
      <p class="nome-da-parte" [style.--cor]="color()">{{ n }}</p>
      @if (back()) {
        <a class="volta-da-parte" routerLink="/extras">
          <lucide-icon [img]="BackIcon" [size]="16" aria-hidden="true" />
          {{ outros }}
        </a>
      }
    }
    <ng-content />
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 18px;
      min-height: 52px;
      margin-bottom: 12px;
      /* as cápsulas de dentro ficam no meio da linha, sem o vão de baixo delas */
      --capsulas-pe: 0;
    }
    /* sem o nome (na visita): só as cápsulas, com o vão de baixo delas; sem cápsulas, nada ocupa lugar */
    :host(.sem-nome) {
      min-height: 0;
      margin-bottom: 0;
      --capsulas-pe: 12px;
    }

    .nome-da-parte {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      flex: none;
      margin: 0;
      color: var(--wall-ink);
      font: 700 2.15rem/1 var(--f-caneta);
      white-space: nowrap;

      /* o fio da cor da parte (a da etiqueta dela no varal) */
      &::before {
        content: '';
        flex: none;
        width: 4px;
        height: 1.05em;
        border-radius: 2px;
        background: var(--cor, var(--hi));
      }
    }

    /* a volta para Outros: a giz, a seta recua um pouco ao passar */
    .volta-da-parte {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex: none;
      min-height: 40px;
      padding: 0 8px;
      border-radius: 8px;
      color: var(--wall-ink-2);
      font: 700 0.86rem/1 var(--f-label);
      letter-spacing: 0.09em;
      text-transform: uppercase;
      text-decoration: none;
      white-space: nowrap;
      transition: color var(--t-ui) var(--ease-ui);

      lucide-icon {
        display: inline-flex;
        transition: translate var(--t-ui) var(--ease-ui);
      }
      &:hover {
        color: var(--wall-ink);

        lucide-icon {
          translate: -3px 0;
        }
      }
      &:focus-visible {
        outline: 2.5px solid var(--focus);
        outline-offset: 2px;
      }
      @media (pointer: coarse) {
        min-height: 44px;
      }
    }

    /* celular: o nome (e a volta) numa linha; as cápsulas embaixo, na largura toda */
    @media (max-width: 720px) {
      :host {
        min-height: 44px;
      }
      .nome-da-parte {
        font-size: 1.8rem;
      }
      .volta-da-parte {
        margin-left: auto;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .volta-da-parte,
      .volta-da-parte lucide-icon {
        transition: none;
      }
    }
  `,
})
export class PageTitle implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly dock = inject(TitleDock);

  /** A da barra da página (ui/area-bar.ts), não a de uma página: essa não conta no `TitleDock`. */
  readonly inBar = input(false);

  protected readonly BackIcon = ICON.voltar;
  protected readonly outros = PARTE_OUTROS.label;

  private readonly path = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => pathOf((e as NavigationEnd).urlAfterRedirects)),
    ),
    { initialValue: pathOf(this.router.url) },
  );

  private readonly area = computed(() => (isVisitPath(this.path()) ? null : areaOf(this.path())));

  /** Uma página de dentro de Outros (não a própria página de Outros): o nome dela, com a volta. */
  protected readonly back = computed(() => this.area() === 'extras' && this.path() !== '/extras');

  /** O nome: o da parte (Anotações, Análises), o da página de Outros, ou "Amigos". */
  protected readonly name = computed<string | null>(() => {
    const path = this.path();
    const area = this.area();
    if (area === 'extras' && path !== '/extras') return NOME_DE_OUTROS[path] ?? this.routeTitle() ?? PARTE_OUTROS.label;
    if (area) return PARTES_DO_SITE.find((p) => p.area === area)?.label ?? null;
    if (path === '/amigos') return 'Amigos';
    return null;
  });

  /** A cor do fio: a da etiqueta da parte no varal (as páginas de Outros têm a delas). */
  protected readonly color = computed(() => {
    const area = this.area();
    if (area === 'anotacoes') return 'var(--stock-amarelo)';
    if (area === 'analises') return 'var(--stock-rosa)';
    return COR_DE_OUTROS[this.path()] ?? 'var(--stock-azul)';
  });

  /** O título da rota aberta (o da aba do navegador, sem o nome do site). */
  private routeTitle(): string | null {
    this.path();
    let r: ActivatedRouteSnapshot | null = this.router.routerState.snapshot.root;
    let title: string | null = null;
    while (r) {
      if (typeof r.routeConfig?.title === 'string') title = r.routeConfig.title;
      r = r.firstChild;
    }
    return title;
  }

  ngOnInit(): void {
    if (!this.inBar()) this.dock.inPage.update((n) => n + 1);
  }

  ngOnDestroy(): void {
    if (!this.inBar()) this.dock.inPage.update((n) => n - 1);
  }
}
