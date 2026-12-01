import { BUILD } from './build';
import { Audience, Review, Stock, audienceFields, sanitizeReview } from './review';

/** O que uma anotação que nasce sem o editor já tem. */
export interface FreshNote {
  id: string;
  /** Agora (a criação e a mudança) e o dia dela. */
  now: string;
  today: string;
  audience: Audience;
  category?: string | null;
  /** A pasta (o id), dentro do grupo. */
  folder?: string | null;
  text?: string;
  tags?: readonly string[];
  stock?: Stock;
}

/**
 * Uma anotação nova que nasce sem o editor: a de um link (core/note-links.ts) e a de um arquivo do computador
 * (core/note-import.ts). O resto (a cartolina sorteada, a pauta) é o de toda anotação nova: o `ReviewStore.add` e a
 * leitura (`sanitizeReview`) completam.
 */
export function freshNote(title: string, f: FreshNote): Review | null {
  const category = f.category?.trim();
  const folder = f.folder?.trim();
  return sanitizeReview(
    {
      id: f.id,
      kind: 'anotacoes',
      game: { name: title, coverUrl: null, source: 'manual' },
      text: f.text ?? '',
      completedAt: f.today,
      ...(category ? { category } : {}),
      ...(folder ? { folder } : {}),
      ...(f.tags?.length ? { tags: [...f.tags] } : {}),
      ...(f.stock ? { stock: f.stock } : {}),
      ...audienceFields(f.audience, null, f.now),
      createdAt: f.now,
      updatedAt: f.now,
    },
    BUILD,
  );
}
