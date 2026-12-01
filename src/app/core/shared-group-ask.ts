import { namesOf } from './access';
import type { SharedGroup } from './shared-groups';

/**
 * A pergunta de antes de pôr anotações num grupo compartilhado (PLANO-COMPARTILHAR.md, 4.4.4): a do editor, para uma, e
 * a de trazer arquivos do computador (core/note-import.ts), para as que vierem juntas. Só as palavras; quem usa pergunta.
 */
export interface GroupAsk {
  title: string;
  text: string;
}

/** Quem está no grupo passa a ver; no de outra pessoa, as anotações passam a ser do grupo. Null: não há ninguém nele. */
export function intoGroupAsk(g: SharedGroup, name: string, me: string | null, n = 1): GroupAsk | null {
  const others = [g.dono, ...g.membros].filter((p) => p.codigo !== me).map((p) => p.nome);
  if (!others.length) return null;
  const one = n === 1;
  const theirs = g.papel === 'dono' ? '' : one ? ` Ela passa a ser do grupo, de ${g.dono.nome}: se você sair dele, ela fica lá.` : ` Elas passam a ser do grupo, de ${g.dono.nome}: se você sair dele, elas ficam lá.`;
  return {
    title: `Pôr no grupo ${name}?`,
    text: `O grupo ${name} está compartilhado com ${namesOf(others)}: ${others.length > 1 ? 'eles vão' : `${others[0]} vai`} ver ${one ? 'esta anotação' : `estas ${n} anotações`}.${theirs}`,
  };
}

/** Uma privada entrando num grupo público fica pública, sem ir para o Feed. */
export function intoPublicGroupAsk(name: string, n = 1): GroupAsk {
  return {
    title: `Pôr no grupo público ${name}?`,
    text:
      n === 1
        ? `Esta anotação privada está sendo incluída num grupo público (${name}), o que irá torná-la pública, sem ir para o Feed. Tem certeza?`
        : `Estas ${n} anotações privadas estão sendo incluídas num grupo público (${name}), o que irá torná-las públicas, sem ir para o Feed. Tem certeza?`,
  };
}
