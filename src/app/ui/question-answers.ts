import { Injectable, signal } from '@angular/core';

/** O que quem lê fez numa questão: as escolhidas (índices) e se já respondeu. */
export interface QuestionAnswer {
  chosen: readonly number[];
  sent: boolean;
}

/**
 * As respostas das questões (o widget Questão, ui/question-widget.ts), de quem lê e só na memória da página: a mesma
 * questão na ficha do mural, na leitura e de novo depois que o texto se desenha outra vez (a rolagem que a tira de
 * perto da tela, outra pessoa mexendo na nota compartilhada) continua como estava. Nada vai para a nuvem nem fica
 * guardado no navegador: recarregar a página é começar a prova de novo. A chave é a linha da questão; mudou a
 * questão, ela começa do zero.
 */
@Injectable({ providedIn: 'root' })
export class QuestionAnswers {
  private readonly all = signal<ReadonlyMap<string, QuestionAnswer>>(new Map());

  of(key: string): QuestionAnswer | null {
    return this.all().get(key) ?? null;
  }

  /** Grava (ou, com null, esquece) o que se fez na questão `key`. */
  put(key: string, answer: QuestionAnswer | null): void {
    this.all.update((m) => {
      const next = new Map(m);
      if (answer && (answer.chosen.length || answer.sent)) next.set(key, answer);
      else next.delete(key);
      return next;
    });
  }
}
