import type { SharedPerson, SharedRole } from './shared-notes';

/*
 * As pessoas alocadas numa anotação do Kanban (PLANO-ALOCAR-PESSOAS.md), a parte pura: o que as peças leem sem tocar em
 * loja nenhuma (a ficha do quadro também monta na visita). Quem monta a lista é `KanbanPeople` (core/kanban-people.ts).
 */

/** Uma pessoa do grupo que pode ser alocada numa anotação do quadro. */
export interface BoardPerson extends SharedPerson {
  papel: SharedRole;
  /** O papel como se lê ("Dono", "Editor"…), ou "Você". */
  role: string;
  eu: boolean;
}

/** As pessoas do grupo de um quadro: na ordem da escolha (você, o dono, os outros pelo nome) e pelo código. */
export interface BoardTeam {
  people: readonly BoardPerson[];
  byCode: ReadonlyMap<string, BoardPerson>;
  /** Você pode alocar: escreve no grupo, e há mais alguém nele. */
  canAssign: boolean;
}

/** As pessoas alocadas que ainda estão no grupo, na ordem em que foram alocadas (quem saiu não aparece). */
export function assignedOf(team: BoardTeam | null, codes: readonly string[] | undefined): BoardPerson[] {
  if (!team || !codes?.length) return [];
  return codes.flatMap((c) => team.byCode.get(c) ?? []);
}

/** "Ana", "Ana e Bia", "Ana, Bia e Cris": para o leitor de tela e o title. */
export function peopleLine(people: readonly Pick<BoardPerson, 'nome' | 'eu'>[]): string {
  const names = people.map((p) => (p.eu ? 'você' : p.nome));
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} e ${names.at(-1)}` : (names[0] ?? '');
}
