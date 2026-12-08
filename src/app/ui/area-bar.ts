import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';
import { areaOf, isVisitPath, muralFree, pathOf } from '../core/areas';
import { KINDS, Kind, SCORED_KINDS } from '../core/kinds';
import { Settings } from '../core/settings';
import { KindTabs } from './kind-tabs';
import { PageTitle, TitleDock } from './page-title';
import { SectionSwitch } from './section-switch';

/**
 * A barra da página, logo embaixo do topo (PLANO-HEADER.md, rodada 2): a linha do nome (ui/page-title.ts), na parede,
 * fora da barra de ferramentas. O nome da parte à caneta com o fio da cor dela e, nas páginas que dependem do mural
 * (as Análises, Outros, Amigos um mural por vez), as cápsulas dos murais na mesma linha (ui/kind-tabs.ts). Sem logo
 * e sem contagem (o dono, 08/dez: "Remover os logos, deixar apenas o texto escrito"); as seções foram para dentro da
 * barra de ferramentas (ui/section-switch.ts).
 *
 * A página que tem cápsulas de grupo (o mural de anotações, o Kanban, os Flashcards, o Calendário, os Gastos) põe a
 * linha do nome nela mesma, com as cápsulas dentro; aí esta não aparece (`TitleDock`). A página sem barra de
 * ferramentas (o Kanban sem quadro, o mural vazio) não tem onde pôr as seções: aí elas vêm aqui, na parede.
 */
@Component({
  selector: 'app-area-bar',
  imports: [KindTabs, PageTitle, SectionSwitch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.vazio]': '!shown()' },
  template: `
    @if (shown()) {
      <app-page-title [inBar]="true">
        @if (picker(); as ks) {
          <app-kind-tabs [kinds]="ks" />
        }
        @if (!dock.sections()) {
          <!-- a página não tem barra (o Kanban sem quadro, o mural vazio): as seções vêm aqui, na parede -->
          <app-section-switch class="secoes-na-parede" [onWall]="true" />
        }
      </app-page-title>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: block;
    }
    :host(.vazio) {
      display: none;
    }
  `,
})
export class AreaBar {
  private readonly router = inject(Router);
  private readonly settings = inject(Settings);
  protected readonly dock = inject(TitleDock);

  private readonly path = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => pathOf((e as NavigationEnd).urlAfterRedirects)),
    ),
    { initialValue: pathOf(this.router.url) },
  );

  private readonly area = computed(() => areaOf(this.path()));

  /** Em Outros, fora o mural de um colega (que tem o próprio cabeçalho). */
  private readonly inExtras = computed(() => this.area() === 'extras' && !isVisitPath(this.path()));

  /** Os murais das cápsulas, nas páginas que dependem do mural; `null` onde elas não aparecem. */
  protected readonly picker = computed<readonly Kind[] | null>(() => {
    // na própria página de Outros as cápsulas ficam dentro dela, em cima do que depende do mural (PLANO-EXTRAS.md)
    if (muralFree(this.path()) || this.path() === '/extras') return null;
    if (this.area() === 'analises' || this.inExtras()) return SCORED_KINDS;
    if (this.path() === '/amigos' && this.settings.friendKinds() === 'separado') return KINDS;
    return null;
  });

  /**
   * Aparece nas três partes (fora da visita) e em Amigos com um mural por vez; não aparece quando a página pôs a
   * linha do nome nela mesma.
   */
  protected readonly shown = computed(() => {
    if (this.dock.inPage() > 0) return false;
    const area = this.area();
    if (area === 'anotacoes' || area === 'analises') return true;
    if (this.inExtras()) return true;
    return !!this.picker();
  });
}
