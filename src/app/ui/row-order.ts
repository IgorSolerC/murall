import { AfterContentChecked, Directive, ElementRef, OnDestroy, inject, input } from '@angular/core';

/** Quanto as fileiras de baixo esperam depois do último toque (o clique triplo refaz só o que se vê). */
const REST_MS = 250;

/**
 * A ordem em que as fileiras de uma tabela aparecem (os índices delas no texto; null, a escrita), por cima de um
 * `@for` com `track $index`: o Angular desenha as fileiras sempre na ordem do texto, e aqui elas só trocam de lugar.
 * Trocar a lista do `@for` moveria cada fileira por conta própria e conferiria todas as células de novo.
 *
 * O toque é instantâneo numa tabela de dez ou de mil fileiras: as que cabem na tela entram no lugar na hora (quem
 * ordena está vendo o cabeçalho, então são as primeiras, com uma folga), e as de baixo, todas de uma vez, logo depois
 * do último toque. Trocar as mil na hora faria o navegador refazer todas antes de mostrar qualquer uma.
 */
@Directive({ selector: 'tbody[appRowOrder]' })
export class RowOrder implements AfterContentChecked, OnDestroy {
  readonly order = input.required<readonly number[] | null>({ alias: 'appRowOrder' });
  private readonly body = inject<ElementRef<HTMLTableSectionElement>>(ElementRef).nativeElement;
  private shown: readonly number[] | null = null;
  /** As fileiras na ordem do texto. */
  private written: HTMLTableRowElement[] = [];
  private rest: ReturnType<typeof setTimeout> | undefined;

  /** (aqui o `@for` já pôs e tirou as fileiras do texto novo) */
  ngAfterContentChecked(): void {
    const order = this.order();
    if (order === this.shown) return;
    clearTimeout(this.rest);
    const rows = [...this.body.rows];
    // a que já estava guarda o lugar dela no texto (a página pode estar no meio de uma troca); a nova entra no fim
    const kept = this.written.filter((r) => r.parentNode === this.body);
    const known = new Set(kept);
    this.written = [...kept, ...rows.filter((r) => !known.has(r))];
    this.shown = order;
    const next = order ? order.map((i) => this.written[i]) : this.written;
    if (next.every((r, i) => r === rows[i])) return;
    // uma fileira nunca tem menos de 20px
    const screen = Math.ceil(innerHeight / 20);
    // no começo do corpo: a marca do `@for`, onde entram as fileiras novas, continua no fim
    this.body.prepend(...next.slice(0, screen));
    if (next.length > screen) this.rest = setTimeout(() => next[screen - 1].after(...next.slice(screen)), REST_MS);
  }

  ngOnDestroy(): void {
    clearTimeout(this.rest);
  }
}
