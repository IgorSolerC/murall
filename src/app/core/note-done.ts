import { Injectable, Injector, inject } from '@angular/core';
import { ICON } from '../ui/icons';
import { KanbanDeps } from './kanban-deps';
import { linkedOnCheckedTask } from './note-links';
import { Review, doneCount, isDone, isDoneForAll, isNote, settledDoneAt, withDone, withDoneFor } from './review';
import { ReviewStore } from './review-store';
import { SharedDone } from './shared-done';
import { WallMotion } from './wall-motion';
import { WallView } from './wall-view';
import { Confirm } from '../ui/confirm';
import { Toasts } from '../ui/toast';
import { plural } from './text';

/** Sem uma ficha no mural para levar a anotação embora, ela sai sozinha depois deste tempo. */
const FALLBACK_RELEASE = 8000;

/**
 * Para quem o check vale (PLANO-FINALIZAR-PARA-MIM.md): só para quem está aqui (numa compartilhada em que mais gente
 * escreve) ou para todos (o check de sempre).
 */
export type DoneScope = 'mim' | 'todos';

/** O que o check muda, como estava antes (o Desfazer volta exatamente a isto). */
export interface DoneBefore {
  doneAt?: string;
  doneBy?: Record<string, string>;
}

const beforeOf = (r: Review): DoneBefore => ({ ...(r.doneAt ? { doneAt: r.doneAt } : {}), ...(r.doneBy ? { doneBy: r.doneBy } : {}) });
const sameDone = (a: DoneBefore, b: DoneBefore) => a.doneAt === b.doneAt && JSON.stringify(a.doneBy ?? {}) === JSON.stringify(b.doneBy ?? {});

/**
 * O check da anotação inteira (da ficha ou da leitura): guarda o dia em `doneAt`, o carimbo bate na
 * ficha e ela sai do mural (ver ReviewCard), a não ser com "Mostrar finalizadas". O bilhete tem
 * Desfazer, também ao abrir de novo (que devolve o dia em que tinha sido finalizada).
 *
 * Numa compartilhada em que mais gente escreve, o check pergunta antes "para você ou para todos?"
 * (`scopeOf`): para você, ela fica finalizada só no seu mural, com a sua marca no `doneBy`, que todos veem; quando
 * todos que escrevem finalizaram, ela fica finalizada para todos (PLANO-FINALIZAR-PARA-MIM.md).
 */
@Injectable({ providedIn: 'root' })
export class NoteDone {
  private readonly store = inject(ReviewStore);
  private readonly view = inject(WallView);
  private readonly motion = inject(WallMotion);
  private readonly toasts = inject(Toasts);
  private readonly confirm = inject(Confirm);
  private readonly deps = inject(KanbanDeps);
  private readonly injector = inject(Injector);
  private readonly fallbacks = new Map<string, ReturnType<typeof setTimeout>>();

  /** (só as compartilhadas precisam dele: quem não compartilha nada nem o monta) */
  private get shared(): SharedDone {
    return this.injector.get(SharedDone);
  }

  /**
   * O check da ficha, do menu da anotação e da tira das dependências: finalizar com dependência ainda
   * aberta (no quadro) pergunta antes, e sem o sim nada muda; numa compartilhada com mais gente que escreve,
   * pergunta para quem. Sem pergunta nenhuma, muda na hora.
   */
  finishAsking(id: string, done: boolean): void {
    const ok = done ? this.deps.allowFinish([id]) : true;
    const go = () => {
      const scope = this.scopeOf([id], done);
      if (typeof scope === 'string') this.set(id, done, { scope });
      else void scope.then((s) => s && this.set(id, done, { scope: s }));
    };
    if (ok === true) go();
    else void ok.then((yes) => yes && go());
  }

  /**
   * Para quem vale o check destas anotações (D5): "para todos" na hora quando nenhuma pede a pergunta; senão a
   * pergunta, com Para você em destaque (null: Cancelar). Finalizar a que só falta você, ou abrir de novo a que só você
   * finalizou, é "para você" sem perguntar.
   */
  scopeOf(ids: readonly string[], done: boolean): DoneScope | Promise<DoneScope | null> {
    const sharedIds = this.store.sharedIds();
    const asking = ids.filter((id) => sharedIds.has(id) && this.shared.asks(id));
    if (!asking.length) return 'todos';
    const me = this.shared.me()!;
    if (asking.length === 1 && ids.length === 1) {
      const r = this.store.get(asking[0]);
      if (!r) return 'todos';
      if (!done && !r.doneAt && r.doneMine) return 'mim';
      if (!done && !r.doneAt) return 'todos';
      const writers = this.shared.writers(r.id) ?? [];
      const missing = doneCount(r, writers).missing;
      if (done && missing.every((w) => w === me)) return 'mim';
      // finalizar: quem ainda não finalizou (quem já finalizou para si não vê mais aberta); abrir de novo: todos os outros
      const others = (done ? missing : writers).filter((w) => w !== me).length;
      return this.ask(done, others, 1);
    }
    return this.ask(done, 0, asking.length);
  }

  private async ask(done: boolean, others: number, n: number): Promise<DoneScope | null> {
    const who = others === 1 ? 'a outra pessoa que ainda não finalizou' : `as outras ${others} pessoas que ainda não finalizaram`;
    // (no lote, `n` são as que pedem a pergunta; `others` vale só para uma anotação sozinha)
    const many = others === 0;
    const some = n === 1 ? 'Uma delas é compartilhada' : `${n} delas são compartilhadas`;
    const text = done
      ? many
        ? `${some} com quem edita. Para você, ${n === 1 ? 'ela sai' : 'elas saem'} só do seu mural; quem ainda não finalizou continua vendo ${n === 1 ? 'aberta' : 'abertas'}. Quando todos finalizarem, fica finalizada para todos.`
        : `Para você, ela sai só do seu mural; ${who} ${others === 1 ? 'continua' : 'continuam'} vendo aberta. Quando todos finalizarem, ela fica finalizada para todos.`
      : many
        ? `${some} com quem edita. Para você, ${n === 1 ? 'ela volta' : 'elas voltam'} só ao seu mural; para quem edita, ${n === 1 ? 'continua finalizada' : 'continuam finalizadas'}.`
        : `Para você, ela volta só ao seu mural; para quem edita, continua finalizada. Para todos, ela volta aberta no mural de todo mundo.`;
    const choice = await this.confirm.choose({
      title: done ? 'Finalizar para você ou para todos?' : 'Abrir de novo para você ou para todos?',
      text,
      confirm: 'Para você',
      secondary: 'Para todos',
      cancel: 'Cancelar',
      icon: done ? ICON.feito : ICON.recomecar,
      tone: 'neutro',
    });
    return choice === 'confirm' ? 'mim' : choice === 'secondary' ? 'todos' : null;
  }

  /**
   * Finaliza (com o carimbo) ou abre de novo a anotação, para todos (o de sempre) ou só para quem está aqui
   * (`scope: 'mim'`). `quiet`: sem o bilhete (a leitura aberta por cima o esconderia; lá o próprio botão desfaz).
   * Devolve o que estava antes, se mudou (para um Desfazer de fora, ver `putBack`).
   */
  set(id: string, done: boolean, opts: { quiet?: boolean; scope?: DoneScope } = {}): DoneBefore | null {
    const r = this.store.get(id);
    if (!r || !isNote(r)) return null;
    // (num lote, "para você" vale só para as que pedem a pergunta; as outras, como sempre). Abrir de novo a finalizada
    // só para você é sempre só para você, também num lote respondido "para todos": as marcas dos outros ficam
    const scope = opts.scope ?? 'todos';
    const next = this.nextFor(r, done, scope, new Date().toISOString());
    if (!next) return null;
    const mine = this.mineFor(r, done, scope);
    const before = beforeOf(r);
    this.store.update(next);
    // não mudou (uma compartilhada em que a pessoa só lê): nem carimbo, nem bilhete
    const now = this.store.get(id);
    if (!now || sameDone(beforeOf(now), before)) return null;
    const left = !isDone(r) && isDone(now);
    if (!isDone(now)) {
      clearTimeout(this.fallbacks.get(id));
      this.fallbacks.delete(id);
      this.view.release(id);
    } else if (left) this.stampAndLeave(id);
    if (!opts.quiet) this.toasts.show(this.said(r, now, done, mine, left), { label: 'Desfazer', run: () => this.motion.run(() => this.putBack(id, before)) });
    return before;
  }

  /**
   * A anotação finalizada ou aberta de novo, sem gravar nem bilhete (null: já está assim): o mesmo cálculo do check,
   * para os pedidos da API (core/api-requests.ts). "Para você" só vale numa compartilhada em que mais gente escreve
   * (nas outras é para todos), e abrir de novo a finalizada só para você é sempre só para você, como na tela.
   */
  nextFor(r: Review, done: boolean, scope: DoneScope, now: string): Review | null {
    return this.next(r, done, this.mineFor(r, done, scope) ? this.shared.me() : null, now);
  }

  /** O check vale só para quem está aqui? "Para você" numa que pergunta, ou abrir de novo a finalizada só para você. */
  private mineFor(r: Review, done: boolean, scope: DoneScope): boolean {
    const asks = this.store.sharedIds().has(r.id) && this.shared.asks(r.id);
    return asks && (scope === 'mim' || (!done && !r.doneAt && !!r.doneMine));
  }

  /** A anotação como fica (null: já está assim). Ver D6 e D7 do plano. */
  private next(r: Review, done: boolean, me: string | null, now: string): Review | null {
    if (me) {
      if (done) {
        if (isDone(r)) return null;
        const marked = withDoneFor(r, me, true, now);
        // a última marca que faltava: finalizada para todos, no dia dela (o mesmo que o acerto daria em outro aparelho)
        const writers = this.shared.writers(r.id);
        const at = writers ? settledDoneAt(marked, writers) : null;
        return at ? { ...marked, doneAt: at } : marked;
      }
      if (!isDone(r)) return null;
      if (!r.doneAt) return withDoneFor(r, me, false, now);
      // finalizada para todos e aberta só para você: quem mais escreve continua com ela finalizada (D7)
      const by: Record<string, string> = {};
      for (const w of this.shared.writers(r.id) ?? []) if (w !== me) by[w] = r.doneBy?.[w] ?? r.doneAt;
      const { doneAt: _a, doneBy: _b, doneMine: _m, ...rest } = r;
      return { ...rest, ...(Object.keys(by).length ? { doneBy: by } : {}), updatedAt: now } as Review;
    }
    if (done) return isDoneForAll(r) ? null : withDone(r, true, now);
    return isDone(r) ? withDone(r, false, now) : null;
  }

  /** O carimbo bate e a ficha sai do mural (sem uma ficha para levá-la, ela sai sozinha depois de um tempo). */
  private stampAndLeave(id: string): void {
    clearTimeout(this.fallbacks.get(id));
    this.view.stamp(id);
    this.fallbacks.set(
      id,
      setTimeout(() => {
        this.fallbacks.delete(id);
        this.view.release(id);
      }, FALLBACK_RELEASE),
    );
  }

  /** O bilhete (D12). */
  private said(r: Review, now: Review, done: boolean, mine: boolean, left: boolean): string {
    const name = `“${r.game.name}”`;
    const where = left && !this.view.showDone() ? ' Ela fica em Mostrar finalizadas.' : '';
    const forAll = !mine && this.store.sharedIds().has(r.id) && this.shared.asks(r.id);
    if (!done) return mine ? `${name} aberta de novo para você.` : `${name} aberta de novo${forAll ? ' para todos' : ''}.`;
    if (mine && now.doneAt) return `Todos finalizaram ${name}.${where}`;
    if (mine) {
      const missing = doneCount(now, this.shared.writers(r.id) ?? []).missing.length;
      return `${name} finalizada para você.${missing ? ` ${missing === 1 ? 'Falta 1' : `Faltam ${missing}`}.` : ''}${where}`;
    }
    return `${name} finalizada${forAll ? ' para todos' : ''}.${where}`;
  }

  /**
   * Uma tarefa da anotação `fromId` acabou de ser marcada (`text` é o texto já com ela marcada): se
   * a linha tem links para anotações ainda abertas, pergunta se finaliza elas também (a tarefa
   * "- [ ] [[Corrigir o login]]" feita costuma querer dizer que a anotação dela acabou). `quiet`:
   * sem o bilhete (com a leitura aberta por cima).
   */
  async offerLinked(fromId: string, text: string, line: number, opts: { quiet?: boolean } = {}): Promise<void> {
    const linked = linkedOnCheckedTask(text, line, this.store.notes(), fromId);
    if (!linked.length) return;
    const names = linked.map((n) => `“${n.game.name}”`);
    const one = linked.length === 1;
    const list = one ? names[0] : `${names.slice(0, -1).join(', ')} e ${names.at(-1)}`;
    const yes = await this.confirm.ask({
      title: one ? 'Finalizar a anotação também?' : 'Finalizar as anotações também?',
      text: one
        ? `A tarefa que você marcou aponta para ${list}. Finalizar ela também?`
        : `A tarefa que você marcou aponta para ${linked.length} anotações: ${list}. Finalizar todas elas também?`,
      confirm: one ? 'Finalizar' : `Finalizar as ${linked.length}`,
      cancel: 'Agora não',
      icon: ICON.feito,
      tone: 'neutro',
    });
    if (!yes) return;
    // como no check da ficha e no Kanban: com dependência ainda aberta, pergunta antes (sem o sim, nada muda)
    const ok = this.deps.allowFinish(linked.filter((n) => !isDone(this.store.get(n.id) ?? n)).map((n) => n.id));
    if (ok !== true && !(await ok)) return;
    // e, numa compartilhada com mais gente que escreve, para quem (uma pergunta só para todas)
    const scope = await this.scopeOf(
      linked.filter((n) => !isDone(this.store.get(n.id) ?? n)).map((n) => n.id),
      true,
    );
    if (!scope) return;
    // as perguntas demoraram: só as que continuam abertas (e o Desfazer só reabre essas)
    const open = linked.filter((n) => !isDone(this.store.get(n.id) ?? n));
    const befores = new Map<string, DoneBefore>();
    for (const n of open) {
      const b = this.set(n.id, true, linked.length > 1 ? { quiet: true, scope } : { ...opts, scope });
      if (b) befores.set(n.id, b);
    }
    if (linked.length > 1 && befores.size && !opts.quiet) {
      const text = befores.size === 1 ? `“${open.find((n) => befores.has(n.id))!.game.name}” finalizada.` : `${plural(befores.size, 'anotação finalizada', 'anotações finalizadas')}.`;
      this.toasts.show(text, { label: 'Desfazer', run: () => this.motion.run(() => befores.forEach((b, id) => this.putBack(id, b))) });
    }
  }

  /**
   * O Desfazer do check: a anotação volta exatamente ao que era (finalizada no dia de antes, aberta, as marcas de
   * quem tinha finalizado para si), sem carimbo; aberta, volta para o lugar dela no mural. Também o Desfazer do
   * Kanban e da seleção de várias (quem chama decide se anima, com `WallMotion.run` em volta).
   */
  putBack(id: string, before: DoneBefore): void {
    const r = this.store.get(id);
    if (!r || sameDone(beforeOf(r), before)) return;
    const { doneAt: _a, doneBy: _b, doneMine: _m, ...rest } = r;
    clearTimeout(this.fallbacks.get(id));
    this.fallbacks.delete(id);
    this.store.update({ ...rest, ...before, updatedAt: new Date().toISOString() } as Review);
    const now = this.store.get(id);
    if (now && !isDone(now)) this.view.release(id);
  }
}
