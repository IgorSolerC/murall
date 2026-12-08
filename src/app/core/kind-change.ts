import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { reviewPath, reviewPlace } from './areas';
import { Kind } from './kinds';
import { Mural } from './mural';
import { SideBySide } from './side-by-side';
import { ViewTransitions } from './view-transitions';
import { WallView } from './wall-view';

/**
 * Trocar de mural (Jogos, Filmes, Livros…) nas páginas que dependem dele: a parede troca na mesma página, com a
 * animação, e os filtros voltam ao zero. Nas Análises o mural mora no endereço, então a troca também vai para o
 * endereço do mural escolhido, na mesma seção. Quem escolhe são as cápsulas dos murais (ui/kind-tabs.ts).
 */
@Injectable({ providedIn: 'root' })
export class KindChange {
  private readonly mural = inject(Mural);
  private readonly view = inject(WallView);
  private readonly side = inject(SideBySide);
  private readonly vt = inject(ViewTransitions);
  private readonly router = inject(Router);

  to(kind: Kind): void {
    if (kind === this.mural.kind()) return;
    // nas Análises o mural mora no endereço: troca na hora (para a animação) e o endereço vem atrás
    // (a transição mede a troca uma vez às escondidas e desfaz: nessa vez o endereço não muda)
    const place = reviewPlace(this.router.url);
    let measuring = false;
    this.vt.run(
      () => {
        this.side.picking.set(false);
        this.view.clearFilters();
        this.mural.kind.set(kind);
        if (place && !measuring) void this.router.navigateByUrl(reviewPath(kind, place.section));
      },
      () => {
        measuring = true;
        const picking = this.side.picking(),
          kind = this.mural.kind(),
          view = this.view.snapshot();
        return () => {
          measuring = false;
          this.side.picking.set(picking);
          this.mural.kind.set(kind);
          view();
        };
      },
    );
  }
}
