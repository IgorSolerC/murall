import { Injectable, inject } from '@angular/core';
import { CloudAccount } from './cloud-account';
import { SharedGroupsStore } from './shared-groups-store';
import { ROLE_LABEL, SharedRole } from './shared-notes';
import { BoardPerson, BoardTeam } from './board-people';
import { nameCollator } from './text';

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
    if (!g || !g.membros.length) return null;
    const me = this.account.account()?.codigo ?? null;
    const key = JSON.stringify([me, g.papel, g.dono, g.membros.map((m) => [m.codigo, m.nome, m.foto, m.papel])]);
    const hit = this.memo.get(g.id);
    if (hit?.key === key) return hit.team;
    const all: BoardPerson[] = [{ ...g.dono, papel: 'dono' as SharedRole }, ...g.membros.map((m) => ({ codigo: m.codigo, nome: m.nome, foto: m.foto, papel: m.papel as SharedRole }))].map((p) => ({
      ...p,
      eu: p.codigo === me,
      role: p.codigo === me ? 'Você' : ROLE_LABEL[p.papel],
    }));
    const rank = (p: BoardPerson) => (p.eu ? 0 : p.papel === 'dono' ? 1 : 2);
    const people = all.sort((a, b) => rank(a) - rank(b) || nameCollator.compare(a.nome, b.nome));
    const team: BoardTeam = { people, byCode: new Map(people.map((p) => [p.codigo, p])), canAssign: g.papel !== 'leitor' };
    this.memo.set(g.id, { key, team });
    return team;
  }
}
