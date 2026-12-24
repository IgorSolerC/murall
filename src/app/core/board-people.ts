import type { SharedGroup } from './shared-groups';
import { ROLE_LABEL, SharedPerson, SharedRole } from './shared-notes';
import { nameCollator } from './text';

/*
 * As pessoas alocadas numa anotação do Kanban (PLANO-ALOCAR-PESSOAS.md), a parte pura: o que as peças leem sem tocar em
 * loja nenhuma (a ficha do quadro também monta na visita). Quem guarda a lista de cada quadro é `KanbanPeople`
 * (core/kanban-people.ts); para a API das AIs, o `SharedGroupsStore` (core/api-reach.ts).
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

/** O que muda a lista das pessoas de um grupo (mexer no quadro regrava o documento dele, e isto fica igual). */
export function teamKey(g: SharedGroup, me: string | null): string {
  return JSON.stringify([me, g.papel, g.dono, g.membros.map((m) => [m.codigo, m.nome, m.foto, m.papel])]);
}

/** As pessoas de um grupo compartilhado (`me`: o seu código), ou null se não há mais ninguém nele. */
export function teamOf(g: SharedGroup, me: string | null): BoardTeam | null {
  if (!g.membros.length) return null;
  const all: BoardPerson[] = [{ ...g.dono, papel: 'dono' as SharedRole }, ...g.membros.map((m) => ({ codigo: m.codigo, nome: m.nome, foto: m.foto, papel: m.papel as SharedRole }))].map((p) => ({
    ...p,
    eu: p.codigo === me,
    role: p.codigo === me ? 'Você' : ROLE_LABEL[p.papel],
  }));
  const rank = (p: BoardPerson) => (p.eu ? 0 : p.papel === 'dono' ? 1 : 2);
  const people = all.sort((a, b) => rank(a) - rank(b) || nameCollator.compare(a.nome, b.nome));
  return { people, byCode: new Map(people.map((p) => [p.codigo, p])), canAssign: g.papel !== 'leitor' };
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
