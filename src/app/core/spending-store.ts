import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { localDay, stampAfter, todayISO } from './dates';
import { newId } from './review';
import {
  Entry,
  ME,
  SpendingCategory,
  SpendingPerson,
  SpendingState,
  drawCategoryColor,
  isFixedCategory,
  mergeSpending,
  monthLabel,
  monthOfDay,
  rateId,
  rowsIn,
  sanitizeSpending,
  withoutSavings,
  shiftMonth,
  Flow,
  CATEGORY_NAME_MAX,
  PERSON_NAME_MAX,
} from './spending';
import { cleanLabel } from './text';
import { onOtherTab, writeJson } from './storage';
import { fromOtherTab } from './tab-join';
import { Acerto, Taxa, rateAt } from './guardado';

/** Os gastos deste navegador (vão embora com "Apagar o save", como os lembretes do Calendário). */
export const SPENDING_KEY = 'meu-mural:gastos:v1';

function read(): SpendingState {
  try {
    return sanitizeSpending(JSON.parse(localStorage.getItem(SPENDING_KEY) ?? 'null'));
  } catch {
    return sanitizeSpending(null);
  }
}

/**
 * O livro-caixa dos Gastos (ver core/spending.ts): guardado neste navegador e, com conta, no mural privado
 * da nuvem (`gastos`, juntado lançamento a lançamento, ver core/cloud-sync.ts). Nunca no mural público.
 */
@Injectable({ providedIn: 'root' })
export class SpendingStore {
  readonly state = signal<SpendingState>(read());
  readonly entries = computed(() => this.state().entries);
  readonly categories = computed(() => this.state().categories);
  private readonly entriesById = computed(() => new Map(this.entries().map((e) => [e.id, e])));
  private readonly categoriesById = computed(() => new Map(this.categories().map((c) => [c.id, c])));
  private readonly peopleById = computed(() => new Map(this.state().people.map((p) => [p.id, p])));
  /** As pessoas dos gastos: você primeiro, as outras pelo nome. */
  readonly people = computed(() => {
    const [me, ...rest] = [...this.state().people].sort((a, b) => (a.id === ME ? -1 : b.id === ME ? 1 : a.name.localeCompare(b.name, 'pt-BR')));
    return me ? [me, ...rest] : rest;
  });
  /** O dia de início do livro (as configurações), e o mês a partir do qual a página mostra (nunca depois do de hoje). */
  readonly startDay = computed(() => this.state().settings?.start ?? null);
  startMonth(today = todayISO()): string | null {
    const day = this.startDay();
    if (!day) return null;
    const now = monthOfDay(today);
    return monthOfDay(day) < now ? monthOfDay(day) : now;
  }

  setStart(day: string | null): void {
    const st = this.state();
    if (day === this.startDay()) return;
    const { start: _, ...rest } = st.settings ?? { at: '' };
    this.set({ ...st, settings: { ...rest, ...(day ? { start: day } : {}), at: stampAfter(st.settings?.at) } });
  }

  /** Os totais 100% reais (o investido no que saiu, o resgate no que entrou), ou os dois à parte (o padrão). */
  readonly real = computed(() => this.state().settings?.real === true);

  setReal(on: boolean): void {
    const st = this.state();
    if (on === this.real()) return;
    const { real: _, ...rest } = st.settings ?? { at: '' };
    const at = stampAfter(st.settings?.at);
    this.set({ ...st, settings: { ...rest, ...(on ? { real: true as const } : {}), realAt: at, at } });
  }

  /** O livro que soma nos totais: sem investir e resgatar, a não ser que sejam 100% reais (ver `withoutSavings`). */
  counting(entries: readonly Entry[], keep: readonly string[] = []): readonly Entry[] {
    return this.real() ? entries : withoutSavings(entries, keep);
  }

  // ── O Guardado (core/guardado.ts) ──
  /** Os acertos, do dia mais velho ao mais novo. */
  readonly acertos = computed(() => this.state().acertos ?? []);
  /** O rendimento ao mês, da taxa desde sempre à mais nova. */
  readonly taxas = computed<readonly Taxa[]>(() => this.state().taxas ?? []);
  /** O aporte da previsão (nunca mudado: null). */
  readonly guardado = computed(() => this.state().guardado ?? null);

  /** "No dia tal, eu tinha R$ X guardado." */
  addAcerto(day: string, amount: number): Acerto {
    const st = this.state();
    const a: Acerto = { id: newId(), day, amount, at: new Date().toISOString() };
    this.set({ ...st, acertos: [...(st.acertos ?? []), a] });
    return a;
  }

  removeAcerto(id: string): Acerto | undefined {
    const st = this.state();
    const gone = st.acertos?.find((a) => a.id === id);
    if (!gone) return undefined;
    // depois da última mudança dele, como os lançamentos: senão ele volta na junção
    this.set({ ...st, acertos: st.acertos!.filter((a) => a.id !== id), removed: { ...st.removed, [id]: stampAfter(gone.at) } });
    return gone;
  }

  /** Desfazer: o acerto volta, mais novo que o apagar. */
  restoreAcerto(a: Acerto): void {
    const st = this.state();
    const removed = { ...st.removed };
    const at = stampAfter(removed[a.id] ?? a.at);
    delete removed[a.id];
    this.set({ ...st, acertos: [...(st.acertos ?? []).filter((x) => x.id !== a.id), { ...a, at }], removed });
  }

  /**
   * O rendimento ao mês. O primeiro vale desde sempre; trocar vale da próxima virada de mês em diante (o que já rendeu
   * fica). Corrigir no mesmo mês em que pôs corrige, e voltar à taxa de antes apaga a que ia começar.
   */
  setRate(taxa: number): void {
    const month = monthOfDay(todayISO());
    const list = this.taxas();
    const next = shiftMonth(month, 1);
    if (taxa === rateAt(list, next)) return;
    const base = list.find((t) => !t.from);
    const others = list.filter((t) => t.from !== next);
    if (!list.length || (list.length === 1 && base && monthOfDay(localDay(new Date(base.at))) === month)) this.putRate('', taxa);
    else if (taxa === rateAt(others, next)) this.removeRate(rateId(next));
    else this.putRate(next, taxa);
  }

  private putRate(from: string, taxa: number): void {
    const st = this.state();
    const id = rateId(from);
    const removed = { ...st.removed };
    const at = stampAfter(removed[id] ?? st.taxas?.find((t) => t.id === id)?.at);
    delete removed[id];
    this.set({ ...st, taxas: [...(st.taxas ?? []).filter((t) => t.id !== id), { id, from, taxa, at }], removed });
  }

  removeRate(id: string): Taxa | undefined {
    const st = this.state();
    const gone = st.taxas?.find((t) => t.id === id);
    if (!gone) return undefined;
    this.set({ ...st, taxas: st.taxas!.filter((t) => t.id !== id), removed: { ...st.removed, [id]: stampAfter(gone.at) } });
    return gone;
  }

  /** Desfazer: a taxa volta, mais nova que o apagar. */
  restoreRate(t: Taxa): void {
    this.putRate(t.from, t.taxa);
  }

  /** Muda o aporte da previsão (null volta ao que o livro investe todo mês). */
  setAporte(aporte: number | null): void {
    const st = this.state();
    // nada mudou (nem nasce um Guardado vazio, que mudaria a impressão do livro). Tirar deixa só a hora ({ at }), de
    // propósito: é ela que faz o "tirei" ganhar na junção com o aparelho que ainda tem o aporte
    if ((aporte ?? undefined) === st.guardado?.aporte) return;
    this.set({ ...st, guardado: { ...(aporte === null ? {} : { aporte }), at: stampAfter(st.guardado?.at) } });
  }

  /** Quando o livro mudou aqui (para a sincronização enviar). */
  readonly changedAt = signal(0);

  /** O mês aberto na página ('AAAA-MM'); a página o põe no endereço. */
  readonly month = signal(monthOfDay(todayISO()));
  /** O topo pediu um lançamento novo (a página põe o foco na linha de lançar). */
  readonly compose = signal(0);

  /** A contagem da barra da página: quantos lançamentos o mês aberto tem. */
  readonly barSummary = computed(() => {
    const n = rowsIn(this.entries(), this.month()).length;
    if (!n) return null;
    const label = monthLabel(this.month()).split(' de ')[0];
    return { n, long: `${n === 1 ? 'lançamento' : 'lançamentos'} em ${label}`, short: `em ${label.slice(0, 3)}` };
  });

  constructor() {
    effect(() => writeJson(SPENDING_KEY, this.state()));
    // outra aba mexeu no livro: esta acompanha, sem gravar o de antes por cima
    inject(DestroyRef).onDestroy(onOtherTab(SPENDING_KEY, (before) => this.state.set(fromOtherTab(SPENDING_KEY, before, this.state(), read, sanitizeSpending))));
  }

  ask(): void {
    this.compose.update((n) => n + 1);
  }

  get(id: string): Entry | undefined {
    return this.entriesById().get(id);
  }

  category(id: string): SpendingCategory | undefined {
    return this.categoriesById().get(id);
  }

  person(id: string): SpendingPerson | undefined {
    return this.peopleById().get(id);
  }

  /**
   * Uma pessoa nova (ou a que já tem esse nome, sem criar outra). O nome é o que será guardado (o mesmo
   * corte e a mesma limpeza de `sanitizePerson`), para a próxima vez achar a mesma; sem nome, você.
   */
  addPerson(name: string): SpendingPerson {
    const clean = cleanLabel(name, PERSON_NAME_MAX);
    const same = clean ? this.state().people.find((p) => p.name.localeCompare(clean, 'pt-BR', { sensitivity: 'base' }) === 0) : this.person(ME);
    if (same) return same;
    const p: SpendingPerson = { id: newId(), name: clean, at: new Date().toISOString() };
    this.savePerson(p);
    return p;
  }

  savePerson(p: SpendingPerson): void {
    const st = this.state();
    const i = st.people.findIndex((x) => x.id === p.id);
    const next = { ...p, at: stampAfter(i >= 0 ? st.people[i].at : undefined) };
    const people = i >= 0 ? st.people.map((x, j) => (j === i ? next : x)) : [...st.people, next];
    const removed = { ...st.removed };
    delete removed[p.id];
    this.set({ ...st, people, removed });
  }

  /** Apaga a pessoa: ela sai dos gastos dela (o que fica sem ninguém volta a ser só seu). Você fica sempre. */
  removePerson(id: string): void {
    const st = this.state();
    if (id === ME || !st.people.some((p) => p.id === id)) return;
    const entries = st.entries.map((e) => {
      if (!e.people?.includes(id)) return e;
      const next = { ...e, people: e.people.filter((p) => p !== id), at: stampAfter(e.at) };
      if (!next.people.length) delete (next as Partial<Entry>).people;
      return next;
    });
    const gone = st.people.find((p) => p.id === id)!;
    // depois da última mudança dela, mesmo vinda de um aparelho com o relógio adiantado: senão ela volta na junção
    this.set({ ...st, entries, people: st.people.filter((p) => p.id !== id), removed: { ...st.removed, [id]: stampAfter(gone.at) } });
  }

  /** Um lançamento em branco, num dia do mês aberto (hoje, se hoje é dele; senão o primeiro dia). */
  blank(flow: Flow = 'saida'): Entry {
    const now = new Date().toISOString();
    const today = todayISO();
    const date = monthOfDay(today) === this.month() ? today : `${this.month()}-01`;
    return { id: newId(), title: '', amount: 0, flow, category: flow === 'saida' ? 'outros' : 'outras-entradas', ...(flow === 'saida' ? { pay: 'avista' as const } : {}), date, createdAt: now, at: now };
  }

  /** Guarda o lançamento (novo, ou no lugar do de mesmo id), mais novo que antes. */
  save(e: Entry): void {
    const st = this.state();
    const i = st.entries.findIndex((x) => x.id === e.id);
    const next = { ...e, at: stampAfter(i >= 0 ? st.entries[i].at : undefined) };
    const entries = i >= 0 ? st.entries.map((x, j) => (j === i ? next : x)) : [...st.entries, next];
    const removed = { ...st.removed };
    delete removed[e.id];
    this.set({ ...st, entries, removed });
  }

  remove(id: string): Entry | undefined {
    const st = this.state();
    const gone = st.entries.find((e) => e.id === id);
    if (!gone) return undefined;
    // depois da última mudança dele, mesmo vinda de um aparelho com o relógio adiantado: senão ele volta na junção
    this.set({ ...st, entries: st.entries.filter((e) => e.id !== id), removed: { ...st.removed, [id]: stampAfter(gone.at) } });
    return gone;
  }

  /** Desfazer: o lançamento volta como era, mais novo que a mudança desfeita. */
  restore(e: Entry): void {
    this.save(e);
  }

  /** Um fixo sem este mês ("só neste mês não"). */
  skipMonth(id: string, month: string): void {
    const e = this.get(id);
    if (!e?.monthly) return;
    this.save({ ...e, skip: [...new Set([...(e.skip ?? []), month])].sort() });
  }

  /** Um fixo que acaba antes deste mês (o mês de antes é o último). Se nem começou, sai inteiro. */
  stopBefore(id: string, month: string): void {
    const e = this.get(id);
    if (!e?.monthly) return;
    if (month <= monthOfDay(e.date)) this.remove(id);
    else this.save({ ...e, until: shiftMonth(month, -1) });
  }

  /**
   * Uma categoria nova (ou o nome de uma que já existe na mesma direção, sem criar outra). O nome é o que
   * será guardado (o mesmo corte e a mesma limpeza de `sanitizeCategory`), para a próxima vez achar a
   * mesma; sem nome, os "Outros" da direção.
   */
  addCategory(name: string, flow: Flow): SpendingCategory {
    const clean = cleanLabel(name, CATEGORY_NAME_MAX);
    const fallback = flow === 'saida' ? 'outros' : 'outras-entradas';
    const same = this.categories().find((c) => c.flow === flow && (clean ? c.name.localeCompare(clean, 'pt-BR', { sensitivity: 'base' }) === 0 : c.id === fallback));
    if (same) return same;
    const c: SpendingCategory = { id: newId(), name: clean, flow, color: drawCategoryColor(this.categories(), flow), at: new Date().toISOString() };
    this.saveCategory(c);
    return c;
  }

  saveCategory(c: SpendingCategory): void {
    const st = this.state();
    const i = st.categories.findIndex((x) => x.id === c.id);
    const next = { ...c, at: stampAfter(i >= 0 ? st.categories[i].at : undefined) };
    const categories = i >= 0 ? st.categories.map((x, j) => (j === i ? next : x)) : [...st.categories, next];
    const removed = { ...st.removed };
    delete removed[c.id];
    this.set({ ...st, categories, removed });
  }

  /** Apaga a categoria; os lançamentos dela passam para "Outros" da mesma direção. */
  removeCategory(id: string): void {
    const st = this.state();
    const gone = st.categories.find((c) => c.id === id);
    // os "Outros" de cada direção recebem os lançamentos das apagadas, e o Investimento e o Resgate o mês a mês
    // reconhece pelo id: ficam sempre
    if (!gone || isFixedCategory(id)) return;
    const fallback = gone.flow === 'saida' ? 'outros' : 'outras-entradas';
    // depois da última mudança dela, mesmo vinda de um aparelho com o relógio adiantado: senão ela volta na junção
    const at = stampAfter(gone.at);
    const entries = st.entries.map((e) => (e.category === id ? { ...e, category: fallback, at: stampAfter(e.at) } : e));
    this.set({ ...st, entries, categories: st.categories.filter((c) => c.id !== id), removed: { ...st.removed, [id]: at } });
  }

  /** O livro que veio de outro aparelho, juntado ao daqui. */
  merge(remote: SpendingState): void {
    const next = mergeSpending(this.state(), remote);
    if (JSON.stringify(next) !== JSON.stringify(this.state())) this.state.set(next);
  }

  private set(state: SpendingState): void {
    // guardados na ordem de criação, a mesma da junção (as impressões dos aparelhos batem)
    this.state.set(sanitizeSpending(state));
    this.changedAt.set(Date.now());
  }
}
