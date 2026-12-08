import { Injectable, signal } from '@angular/core';

/**
 * Quantas linhas do nome as páginas puseram nelas mesmas. Uma página com cápsulas de grupo (o mural de anotações,
 * o Kanban, os Flashcards, o Calendário, os Gastos) põe a linha do nome (ui/page-title.ts) com as cápsulas dela
 * dentro, na mesma linha; aí a barra da página (ui/area-bar.ts, em cima de todas) não desenha a dela. Do mesmo
 * jeito, as barras de ferramentas contam os seletores de seção (ui/section-switch.ts) delas: sem nenhum (a página
 * sem barra, como os Flashcards sem baralho, o Kanban sem quadro, o mural vazio), a linha do nome traz o seu.
 */
@Injectable({ providedIn: 'root' })
export class TitleDock {
  readonly inPage = signal(0);
  /** Quantos seletores de seção as barras das páginas puseram. */
  readonly sections = signal(0);
}
