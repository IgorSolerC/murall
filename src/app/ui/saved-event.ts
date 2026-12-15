import type { OriginalSwap } from '../core/review-store';

/** O que uma ficha salva diz a quem usa a leitura (a ficha cai no mural, o aviso, o Desfazer). */
export interface SavedEvent {
  id: string;
  isNew: boolean;
  /** Salvar trocou a original da obra (uma rejogada mais antiga que ela virou a original). */
  swap?: OriginalSwap | null;
  /** A anotação mudou de título: em quantas outras os links para ela foram atualizados. */
  relinked?: number;
  /** Só o lugar no quadro e a carta mudaram: a anotação ficou como estava. */
  onlyPlace?: boolean;
  /** Salvar já deu um aviso, com o Desfazer (finalizou, saiu do quadro, deixou de ser carta): o de "atualizada" não o cobre. */
  acted?: boolean;
  /**
   * A anotação mudou de grupo e a carta dela ficou guardada fora dos baralhos (PLANO-ESTUDOS-GRUPOS.md, G1):
   * os nomes dos baralhos de antes e o grupo deles, para o aviso com o Desfazer (que devolve o grupo).
   */
  slept?: { decks: string[]; group: string };
  /** A anotação é privada e entrou agora num baralho público: o aviso pergunta (ver ui/public-deck-nudge.ts). */
  privateInPublic?: boolean;
}
