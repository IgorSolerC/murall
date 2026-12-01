import { Injectable, signal } from '@angular/core';
import type { LeftFile } from './import-queue';
import type { LeftWhy } from '../ui/left-sheet';

/** O que ficou de fora de uma leva, para a folha do "Ver quais" (ui/left-sheet.ts). */
export interface LeftOutAsk {
  left: readonly LeftFile[];
  reasons: readonly LeftWhy[];
  /** O desenho do que se trazia (sem dizer, o das anotações). */
  icon?: 'imagem';
}

/**
 * A folha do "Ver quais" por cima de qualquer página (a raiz do app a mostra): o aviso do fim de uma leva de textos
 * segue a pessoa, que pode já ter saído do mural (core/note-import.ts). A galeria, que para a fila ao sair, tem a dela.
 */
@Injectable({ providedIn: 'root' })
export class LeftOut {
  readonly opened = signal<LeftOutAsk | null>(null);
}
