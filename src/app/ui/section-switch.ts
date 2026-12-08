import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnDestroy, OnInit, afterNextRender, computed, inject, input, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';
import { AreaSection, NOTE_SECTIONS, REVIEW_SECTIONS, areaOf, isVisitPath, pathOf, reviewPath, sectionOf } from '../core/areas';
import { Mural } from '../core/mural';
import { PickMenu, PickOption } from './pick-menu';
import { TitleDock } from './title-dock';

/** Uma seção, já com o endereço e se é a aberta. */
interface Section {
  label: string;
  link: string;
  on: boolean;
}

/**
 * As seções da parte, dentro da barra, no começo (PLANO-HEADER.md, H5): Mural, Kanban e Flashcards nas Anotações;
 * Mural, Pra depois e Wishlist nas Análises. Um seletor de três, como o da leitura: a aberta é a folha clara sobre o
 * fundo de tinta rala. Acha as seções e a aberta pelo endereço, como a barra da página fazia; fora delas (a visita,
 * Outros), não aparece.
 *
 * Sempre com o nome, no computador e no celular (PLANO-TOPO.md, T5: o dono, 08/dez, "o seletor entre telas seja como
 * no PC também; se não couber, faça um select"). O seletor mede a si mesmo: quando os três nomes não cabem na linha
 * que ele tem, vira o escolher de um valor (ui/pick-menu.ts), o nome da tela aberta com a setinha, que abre o menu de
 * feltro com o tique. O seletor de três continua lá, escondido, como a régua que diz quando volta a caber.
 *
 * Uma página sem a barra de ferramentas (o Kanban sem quadro, o mural vazio) não tem onde pô-lo: aí a linha do nome
 * (ui/area-bar.ts) traz o dela, na parede (`onWall`), para ninguém ficar sem as seções.
 */
@Component({
  selector: 'app-section-switch',
  imports: [PickMenu, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.sem-secoes]': '!sections().length', '[class.na-parede]': 'onWall()', '[class.escolher]': 'compact()' },
  template: `
    @if (sections().length) {
      <!-- não cabendo, fica como a régua: escondido, fora do teclado e do leitor de tela -->
      <nav #seg class="seg" [attr.aria-label]="label()" [attr.aria-hidden]="compact() || null" [inert]="compact()">
        @for (s of sections(); track s.label) {
          <a class="secao" [routerLink]="s.link" [class.on]="s.on" [attr.aria-current]="s.on ? 'page' : null">
            <span class="secao-nome">{{ s.label }}</span>
          </a>
        }
      </nav>
      @if (compact()) {
        <app-pick-menu label="" [say]="label()" [options]="options()" [value]="openLink()" (picked)="go($event)" />
      }
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }
    :host(.sem-secoes) {
      display: none;
    }
    /* a régua: o seletor de três, no tamanho dele, fora da vista */
    :host(.escolher) {
      position: relative;
    }
    :host(.escolher) .seg {
      position: absolute;
      top: 0;
      left: 0;
      visibility: hidden;
      pointer-events: none;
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
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly seg = viewChild<ElementRef<HTMLElement>>('seg');
  private readonly destroyRef = inject(DestroyRef);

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
      on: s === open,
    }));
    return out.length < 2 ? [] : out;
  });

  protected readonly label = computed(() => (this.area() === 'analises' ? 'Seções das análises' : 'Seções das anotações'));

  /** As seções para o escolher: o endereço de cada uma é o valor. */
  protected readonly options = computed<PickOption[]>(() => this.sections().map((s) => ({ value: s.link, label: s.label })));
  protected readonly openLink = computed(() => this.sections().find((s) => s.on)?.link ?? '');

  /** A largura do seletor de três com os nomes, e a da linha em que ele mora (medidas ao vivo). */
  private readonly natural = signal(0);
  private readonly room = signal(Infinity);
  /** Os três nomes não cabem na linha: vira o escolher. */
  protected readonly compact = computed(() => this.natural() > this.room() + 0.5);

  constructor() {
    afterNextRender(() => {
      const measure = () => {
        const seg = this.seg()?.nativeElement;
        const row = this.host.parentElement;
        if (!seg || !row) return;
        const cs = getComputedStyle(row);
        this.natural.set(seg.getBoundingClientRect().width);
        this.room.set(row.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
      };
      const watch = new ResizeObserver(measure);
      // destruída antes do quadro marcado pela navegação, não volta a vigiar o que já saiu da página
      let gone = false;
      const observe = () => {
        if (gone) return;
        watch.disconnect();
        const seg = this.seg()?.nativeElement;
        if (seg) watch.observe(seg);
        if (this.host.parentElement) watch.observe(this.host.parentElement);
        measure();
      };
      observe();
      // as letras chegam depois: a largura dos nomes muda
      void document.fonts?.ready.then(measure);
      // trocar de parte troca os nomes (e a régua pode nascer agora)
      const stop = this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => requestAnimationFrame(observe));
      this.destroyRef.onDestroy(() => {
        gone = true;
        watch.disconnect();
        stop.unsubscribe();
      });
    });
  }

  protected go(link: string): void {
    void this.router.navigateByUrl(link);
  }

  ngOnInit(): void {
    if (!this.onWall()) this.dock.sections.update((n) => n + 1);
  }

  ngOnDestroy(): void {
    if (!this.onWall()) this.dock.sections.update((n) => n - 1);
  }
}
