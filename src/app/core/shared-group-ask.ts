import { namesOf } from './access';
import { normalizeCode } from './cloud-murals';
import type { SharedGroup } from './shared-groups';

/**
 * A pergunta de antes de pôr anotações num grupo compartilhado (PLANO-COMPARTILHAR.md, 4.4.4): a do editor, para uma, e
 * a de trazer arquivos do computador (core/note-import.ts), para as que vierem juntas. Só as palavras; quem usa pergunta.
 */
export interface GroupAsk {
  title: string;
  text: string;
}

const sameCode = (a: string, b: string | null) => {
  if (!b) return false;
  const na = normalizeCode(a);
  const nb = normalizeCode(b);
  return na && nb ? na === nb : a === b;
};

const ownershipNote = (g: SharedGroup | undefined, n: number): string => {
  if (!g || g.papel === 'dono') return '';
  return n === 1
    ? ` Ela passa a ser do grupo, de ${g.dono.nome}: se você sair dele, ela fica lá.`
    : ` Elas passam a ser do grupo, de ${g.dono.nome}: se você sair dele, elas ficam lá.`;
};

/** Quem está no grupo passa a ver; no de outra pessoa, as anotações passam a ser do grupo. Null: não há ninguém nele. */
export function intoGroupAsk(g: SharedGroup, name: string, me: string | null, n = 1): GroupAsk | null {
  const others = [g.dono, ...g.membros].filter((p) => !sameCode(p.codigo, me)).map((p) => p.nome);
  if (!others.length) return null;
  const one = n === 1;
  return {
    title: `Pôr no grupo ${name}?`,
    text: `O grupo ${name} está compartilhado com ${namesOf(others)}: ${others.length > 1 ? 'eles vão' : `${others[0]} vai`} ver ${one ? 'esta anotação' : `estas ${n} anotações`}.${ownershipNote(g, n)}`,
  };
}

/** Uma privada entrando num grupo público fica pública, sem ir para o Feed (e no de outra pessoa, passa a ser do grupo). */
export function intoPublicGroupAsk(name: string, n = 1, g?: SharedGroup): GroupAsk {
  const theirs = ownershipNote(g, n);
  return {
    title: `Pôr no grupo público ${name}?`,
    text:
      n === 1
        ? `Esta anotação privada está sendo incluída num grupo público (${name}), o que irá torná-la pública, sem ir para o Feed.${theirs} Tem certeza?`
        : `Estas ${n} anotações privadas estão sendo incluídas num grupo público (${name}), o que irá torná-las públicas, sem ir para o Feed.${theirs} Tem certeza?`,
  };
}
