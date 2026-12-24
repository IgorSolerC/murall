import { Injectable, inject } from '@angular/core';
import { CloudAccount } from './cloud-account';
import { SharedGroupsStore } from './shared-groups-store';
import { BoardTeam, teamKey, teamOf } from './board-people';

/**
 * Quem pode ser alocado nas anotações de um quadro (PLANO-ALOCAR-PESSOAS.md): as pessoas do grupo compartilhado dele
 * (o dono e os membros, com a foto do perfil). Num quadro só seu, ninguém (null). A mesma lista serve a todas as
 * fichas do quadro (guardada pelo grupo): cada ficha só procura os códigos dela.
 */
@Injectable({ providedIn: 'root' })
export class KanbanPeople {
  private readonly groups = inject(SharedGroupsStore);
  private readonly account = inject(CloudAccount);
  /**
   * A lista de cada grupo, pela assinatura das pessoas: mexer no quadro regrava o documento do grupo (outro objeto), e a
   * mesma lista volta enquanto as pessoas não mudam (as fichas não refazem os rostos a cada arrasto).
   */
  private readonly memo = new Map<string, { key: string; team: BoardTeam }>();

  /** As pessoas do grupo do quadro `boardId`, ou null fora de um grupo compartilhado com mais alguém. */
  of(boardId: string | null | undefined): BoardTeam | null {
    const g = boardId ? this.groups.groupOfBoard(boardId) : undefined;
    if (!g) return null;
    const me = this.account.account()?.codigo ?? null;
    const key = teamKey(g, me);
    const hit = this.memo.get(g.id);
    if (hit?.key === key) return hit.team;
    const team = teamOf(g, me);
    if (team) this.memo.set(g.id, { key, team });
    return team;
  }
}
