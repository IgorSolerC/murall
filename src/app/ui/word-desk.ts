import { ApplicationRef, ComponentRef, EnvironmentInjector, Injectable, Type, createComponent, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router } from '@angular/router';
import type { FormId } from '../core/dictionary/conjugation';
import type { Word } from '../core/dictionary/dictionary';
import type { DrillSetup } from '../core/dictionary/drill';
import { Toasts } from './toast';

/** Um treino pronto para a mesa: a montagem, as palavras, o nome dele e o que fazer com o resultado do treino inteiro. */
export interface DeskDrill {
  setup: DrillSetup;
  pool: readonly Word[];
  title: string;
  done(right: number, total: number): void;
  /** O Desfazer do fim: o resultado volta ao de antes. */
  undone(): void;
}

/**
 * As folhas do Dicionário Japonês abertas de dentro de um texto (os widgets Palavra e Treino): a lousa, as conjugações,
 * "No dicionário" e a mesa do treino. Elas são modais da tela inteira, mas o widget mora em lugares que as estragariam
 * (a ficha do mural não deixa tocar no texto, a nota colada encolhe, o Visual pega as teclas): por isso são montadas no
 * corpo da página, por cima de tudo, e o que se toca e digita nelas não sobe para quem está embaixo. Cada peça chega
 * num pedaço à parte, só quando abre.
 */
@Injectable({ providedIn: 'root' })
export class WordDesk {
  private readonly app = inject(ApplicationRef);
  private readonly toasts = inject(Toasts);
  private readonly env = inject(EnvironmentInjector);
  /** As folhas abertas agora. */
  private readonly open = new Set<ComponentRef<unknown>>();
  /** Uma peça está chegando (o segundo toque de um toque duplo não abre outra). */
  private coming = false;

  constructor() {
    // outra página (o voltar do celular): as folhas, que moram fora dela, vão junto
    inject(Router)
      .events.pipe(takeUntilDestroyed())
      .subscribe((e) => {
        if (e instanceof NavigationStart) for (const ref of [...this.open]) this.drop(ref);
      });
  }

  /** Abre uma peça por vez; a que não chegou (sem rede) não abre nada, e o toque seguinte tenta de novo. */
  private async once(openPiece: () => Promise<void>): Promise<void> {
    if (this.coming) return;
    this.coming = true;
    try {
      await openPiece();
    } catch {
      this.toasts.show('Não deu para abrir agora. Confira a internet e tente de novo.');
    } finally {
      this.coming = false;
    }
  }

  /** A lousa da palavra (ver grande, a ordem dos traços, treinar por cima). As palavras dela trocam ali mesmo. */
  board(word: Word): Promise<void> {
    return this.once(async () => {
      const { WordBoard } = await import('./word-board');
      const ref = this.mount(WordBoard, { word });
      ref.instance.goto.subscribe((w) => ref.setInput('word', w));
      ref.instance.closed.subscribe(() => this.drop(ref));
    });
  }

  /** As conjugações do verbo, abertas numa forma ou não. */
  conjugations(word: Word, form: FormId | null): Promise<void> {
    return this.once(async () => {
      const { WordConjugations } = await import('./word-conjugations');
      const ref = this.mount(WordConjugations, { word, form });
      ref.instance.closed.subscribe(() => this.drop(ref));
    });
  }

  /** "No dicionário": o verbete da palavra (uma ligada), com o caminho para a página. */
  entry(word: Word): Promise<void> {
    return this.once(async () => {
      const { WordSheet } = await import('./word-sheet');
      const ref = this.mount(WordSheet, { words: [word], query: word.text });
      ref.instance.closed.subscribe(() => this.drop(ref));
    });
  }

  /** A mesa do Treino, com um treino já montado (o widget Treino). */
  drill(d: DeskDrill): Promise<void> {
    return this.once(async () => {
      const { WordDrill } = await import('./word-drill');
      const ref = this.mount(WordDrill, { setup: d.setup, pool: d.pool, heading: d.title, backLabel: 'Voltar' });
      ref.instance.completed.subscribe((r) => d.done(r.right, r.total));
      ref.instance.uncompleted.subscribe(() => d.undone());
      ref.instance.closed.subscribe(() => this.drop(ref));
    });
  }

  /** Monta a peça no corpo da página, numa caixa que segura as teclas e os toques dela. */
  protected mount<T>(type: Type<T>, inputs: Record<string, unknown>): ComponentRef<T> {
    const box = document.createElement('div');
    box.className = 'mesa-de-palavras';
    for (const type of ['keydown', 'keyup', 'click', 'pointerdown', 'mousedown', 'contextmenu'] as const) box.addEventListener(type, (e) => e.stopPropagation());
    const host = box.appendChild(document.createElement('div'));
    document.body.appendChild(box);
    const ref = createComponent(type, { environmentInjector: this.env, hostElement: host });
    for (const [k, v] of Object.entries(inputs)) ref.setInput(k, v);
    this.app.attachView(ref.hostView);
    this.open.add(ref as ComponentRef<unknown>);
    ref.onDestroy(() => {
      this.open.delete(ref as ComponentRef<unknown>);
      box.remove();
    });
    return ref;
  }

  protected drop(ref: ComponentRef<unknown>): void {
    if (!ref.hostView.destroyed) ref.destroy();
  }
}
