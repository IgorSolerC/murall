import { Component, provideZonelessChangeDetection } from '@angular/core';
import { subjectFolderId } from '../core/folders';
import { TestBed } from '@angular/core/testing';
import { Router, RouterOutlet, provideRouter } from '@angular/router';
import { KanbanBoard, boardIdFor, cardsIn } from '../core/kanban';
import { KanbanStore } from '../core/kanban-store';
import { KanbanPeople } from '../core/kanban-people';
import { BoardPerson, BoardTeam } from '../core/board-people';
import { Desk } from '../core/desk';
import { Review, isDone, sanitizeReview } from '../core/review';
import { ProfileStore } from '../core/profile-store';
import { ReviewStore } from '../core/review-store';
import { Settings } from '../core/settings';
import { Confirm } from '../ui/confirm';
import { MuralConfig } from '../ui/mural-config';
import { Mural } from '../core/mural';
import { KANBAN_LAST_KEY } from '../core/kanban';
import { WallView } from '../core/wall-view';
import { closeDialog, nextClose } from '../testing/dialog-close.spec';
import { expectEtiquetaPadrao } from '../testing/etiqueta-acoes.spec';
import { scrollSettled } from '../testing/scroll-settled.spec';
import { KanbanProps } from '../ui/kanban-props';
import { NEAR_TUNING, setEverythingNear } from '../ui/near-screen';
import { Toasts } from '../ui/toast';
import { KanbanPage } from './kanban-page';
import { newGroupIn } from '../testing/new-group';
import { expectVazioPadrao } from '../testing/vazio.spec';

/** A página do Kanban: um quadro por categoria, as colunas com as anotações, mover pelo teclado, o filtro das tags e as folhas. */

/** O brilho de uma cor computada (0 a 1), com o alfa por cima do creme da folha: "rgb(…)", "rgba(…)" ou "color(srgb …)". */
function brilhoNoCreme(cor: string): number {
  const n = cor.match(/[\d.]+/g)!.map(Number);
  const srgb = cor.startsWith('color(');
  const [r, g, b] = n.slice(0, 3).map((v) => (srgb ? v * 255 : v));
  const a = n.length > 3 ? n[3] : 1;
  const creme = [247, 244, 236];
  const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const [R, G, B] = [r, g, b].map((v, i) => lin(v * a + creme[i] * (1 - a)));
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}
/** O contraste de uma tinta sobre o creme da folha (o creme tem 0,906 de brilho). */
const contrasteNoCreme = (cor: string) => (0.906 + 0.05) / (brilhoNoCreme(cor) + 0.05);

/**
 * A folha Card padrão na janela da mão limpa (DESIGN.md, "The two hands", 8): o creme liso de 14px, o título à caneta
 * com o fio da cor, o pé na voz dos botões com a principal na lavagem da tinta (nunca o preto com letra amarela), o
 * estojo na tinta do papel (as abas e o rótulo sumiam no giz da parede) e sem o vão embaixo da paleta.
 */
function expectCardPadraoLimpo(tpl: HTMLElement): void {
  const janela = tpl.querySelector<HTMLElement>('dialog[open] .janela')!;
  expect(janela).withContext('a janela limpa').not.toBeNull();
  const css = getComputedStyle(janela);
  expect(css.backgroundColor).withContext('o papel').toBe('rgb(247, 244, 236)');
  expect(css.backgroundImage).withContext('sem grão').toBe('none');
  expect(css.borderRadius).toBe('14px');
  const titulo = janela.querySelector<HTMLElement>('.topo .titulo')!;
  expect(getComputedStyle(titulo).fontFamily).toContain('Caveat');
  expect(getComputedStyle(titulo, '::before').width).withContext('o fio da cor').toBe('4px');
  const pe = janela.querySelector<HTMLElement>('.pe')!;
  expect(getComputedStyle(pe).borderTopStyle).withContext('sem o tracejado').not.toBe('dashed');
  const usar = [...pe.querySelectorAll<HTMLButtonElement>('.botao')].find((b) => b.textContent!.includes('Usar este card'))!;
  expect(usar.classList).toContain('principal');
  expect(getComputedStyle(usar).fontFamily).toContain('Barlow Condensed');
  expect(brilhoNoCreme(getComputedStyle(usar).color)).withContext('a letra é a tinta, não o amarelo').toBeLessThan(0.05);
  expect(brilhoNoCreme(getComputedStyle(usar).backgroundColor)).withContext('o fundo é a lavagem, não o preto').toBeGreaterThan(0.6);
  // o estojo na tinta da folha: as abas e o rótulo leem no creme
  const aba = janela.querySelector<HTMLElement>('.estojo .aba:not(.is-active)')!;
  expect(contrasteNoCreme(getComputedStyle(aba).color)).withContext('a aba do estojo').toBeGreaterThan(7);
  const rotulo = janela.querySelector<HTMLElement>('.estojo .rotulo')!;
  expect(contrasteNoCreme(getComputedStyle(rotulo).color)).withContext('o rótulo da cor escolhida').toBeGreaterThan(4.5);
  // sem o vão: o corpo acaba no estojo (só o respiro do pé do corpo embaixo dele)
  const corpo = janela.querySelector<HTMLElement>('.corpo')!.getBoundingClientRect();
  const estojo = janela.querySelector<HTMLElement>('.estojo')!.getBoundingClientRect();
  expect(corpo.bottom - estojo.bottom).withContext('o vão embaixo da paleta').toBeLessThan(30);
}

@Component({ selector: 'app-raiz', imports: [RouterOutlet], template: '<router-outlet />' })
class Raiz {}

const T0 = '2026-10-16T10:00:00.000Z';
const TRAB = boardIdFor('trabalho');
const EST = boardIdFor('estudos');
const TRAB_URL = `/anotacoes/kanban/${TRAB}`;

const note = (id: string, title: string, extra: Record<string, unknown> = {}): Review =>
  ({
    ...sanitizeReview({ kind: 'anotacoes', game: { name: title }, completedAt: '2026-10-01', createdAt: T0, updatedAt: T0, ...extra })!,
    id,
  });

function board(): KanbanBoard {
  return {
    id: TRAB,
    category: 'trabalho',
    at: T0,
    columns: [
      { id: 'afazer', name: 'A fazer', icon: 'circulo', color: 'cinza', finishes: false },
      { id: 'fazendo', name: 'Fazendo', icon: 'lapis', color: 'amarelo', finishes: false },
      { id: 'feito', name: 'Feito', icon: 'check', color: 'verde', finishes: true },
    ],
    cards: [
      { note: 'nlogin01', column: 'afazer', importance: 'critico' },
      { note: 'nsync001', column: 'afazer', importance: null },
      // a anotação apagada não aparece (e não quebra nada)
      { note: 'nsumiu01', column: 'fazendo', importance: null },
      // nem a que agora é de outra categoria
      { note: 'nprova01', column: 'fazendo', importance: null },
    ],
  };
}

const state = (...boards: KanbanBoard[]) => ({ boards, removed: {}, legacy: [] });


describe('página do Kanban', () => {
  let host: HTMLElement;
  let kanban: KanbanStore;
  let store: ReviewStore;
  let router: Router;

  async function go(url: string): Promise<void> {
    await router.navigateByUrl(url);
    await settle();
  }
  /** O Filtrar da pasta abre a folha dos filtros embaixo dela (o assunto e as tags). */
  async function openFilters(): Promise<void> {
    [...host.querySelectorAll<HTMLButtonElement>('.pasta-controles button.tinta')].find((b) => b.textContent!.includes('Filtrar'))!.click();
    await settle();
  }
  async function settle(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      await new Promise((r) => setTimeout(r, 0));
      TestBed.tick();
    }
  }
  const column = (id: string) => host.querySelector<HTMLElement>(`[data-coluna="${id}"]`)!;
  /** O nome escrito na etiqueta da coluna (sem a contagem, impressa logo depois). */
  const columnName = (h: Element) => h.childNodes[0].textContent!.trim();
  const namesIn = (id: string) => [...column(id).querySelectorAll('.lugar')].map((li) => li.getAttribute('data-nota'));

  /** As animações de entrada e saída (o TestBed as desliga): ligadas só no bloco que precisa delas. */
  let animated = false;

  beforeEach(async () => {
    localStorage.clear();
    // a janela dos testes é baixa: tudo montado, menos no bloco que testa justamente isso (o último)
    setEverythingNear(true);
    TestBed.configureTestingModule({
      animationsEnabled: animated,
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([
          { path: 'anotacoes/kanban', component: KanbanPage },
          { path: 'anotacoes/kanban/:quadro', component: KanbanPage },
        ]),
      ],
    });
    store = TestBed.inject(ReviewStore);
    store.reviews.set([
      note('nlogin01', 'Corrigir o login', { category: 'Trabalho', tags: ['Correção'], text: '- [ ] Ver [[Sincronizar quadros]]' }),
      note('nsync001', 'Sincronizar quadros', { category: 'Trabalho' }),
      note('nprova01', 'Prova', { category: 'Estudos' }),
      note('nsolta01', 'Sem categoria'),
    ]);
    kanban = TestBed.inject(KanbanStore);
    router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(Raiz);
    host = fixture.nativeElement;
    document.body.appendChild(host);
  });
  afterEach(() => {
    host.remove();
    localStorage.clear();
    setEverythingNear(false);
  });

  it('sem nenhuma categoria: a cartolina diz que cada categoria tem o seu quadro, sem aba nenhuma', async () => {
    store.reviews.set([note('nsolta01', 'Sem categoria')]);
    await go('/anotacoes/kanban');
    const vazio = expectVazioPadrao(host);
    expect(vazio.querySelector('h2')?.textContent).toContain('Cada grupo tem o seu quadro');
    expect(vazio.querySelector('.principal')?.textContent).toContain('Escrever uma anotação');
    expect(host.querySelector('.abas-quadros')).toBeNull();
    // as colunas que o quadro vai ter, a giz, retas, da mais cheia à mais vazia, com a etiqueta reta
    const vagas = [...vazio.querySelectorAll<HTMLElement>('.vagas-colunas .vazio-vaga')];
    expect(vagas.length).toBe(3);
    const vaga = vagas[0];
    expect(getComputedStyle(vaga).borderTopStyle).toBe('dashed');
    expect(getComputedStyle(vaga).rotate).toBe('none');
    if (innerWidth >= 900) expect(vagas[2].offsetHeight).toBeLessThan(vagas[0].offsetHeight);
    expect(getComputedStyle(vaga.querySelector('.vaga-etiqueta')!).rotate).toBe('none');
  });

  it('a pasta não tem recado explicativo: a dica de arrastar fica só para o leitor de tela', async () => {
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    expect(host.querySelector('.pasta-nota')).toBeNull();
    expect(host.querySelector('.pasta')!.textContent).not.toContain('Arraste');
    const dica = host.querySelector('#' + host.querySelector('.quadro')!.getAttribute('aria-describedby'))!;
    expect(dica.classList).toContain('sr-only');
    expect(dica.textContent).toContain('Shift e as setas');
  });

  it('as abas são as categorias, com quantas anotações cada quadro tem; não há quadro novo solto', async () => {
    TestBed.inject(Settings).setCategoryLook('Trabalho', { color: 'azul' });
    // o quadro vazio dos Estudos em pé (ligado, ele iria para o "Mais", ver abaixo)
    TestBed.inject(Settings).setNotesConfig({ hideEmpty: false });
    kanban.state.set(state(board()));
    await go('/anotacoes/kanban');
    expect(router.url).toBe(TRAB_URL);
    const abas = [...host.querySelectorAll<HTMLAnchorElement>('.abas-quadros a.aba')];
    expect(abas.map((a) => a.querySelector('app-cat-label')!.textContent!.trim())).toEqual(['Trabalho', 'Estudos']);
    expect(abas.map((a) => a.querySelector('.aba-n')!.textContent!.replace(/\s+/g, ' ').trim())).toEqual([', 2 anotações no quadro', ', 0 anotações no quadro']);
    expect(abas[0].getAttribute('aria-current')).toBe('page');
    // a cor da categoria, como na aba do mural
    expect(abas[0].classList).toContain('orelha-cor');
    expect(abas[1].classList).not.toContain('orelha-cor');
    expect(host.querySelector('.aba.nova')).toBeNull();
    // o quadro dos Estudos existe sem ninguém ter mexido nele
    await go(`/anotacoes/kanban/${EST}`);
    expect([...host.querySelectorAll('.etiqueta-nome')].map(columnName)).toEqual(['A fazer', 'Fazendo', 'Feito']);
    expect(kanban.boards().length).toBe(1);
  });

  it('os grupos escondidos nas configurações do mural ficam no "Mais", como no mural; escolher ali abre o quadro', async () => {
    TestBed.inject(Settings).setCategoryPrefs('Estudos', { hidden: true });
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    const links = () => [...host.querySelectorAll<HTMLAnchorElement>('.abas-quadros a.aba')].map((a) => a.querySelector('app-cat-label')!.textContent!.trim());
    expect(links()).toEqual(['Trabalho']);
    // a lista de feltro do mural (ui/tab-more.ts), com o quadro e quantas anotações ele tem
    const mais = host.querySelector<HTMLElement>('.abas-quadros app-tab-more.aba-mais')!;
    expect(mais.textContent).toContain('Mais');
    expect(mais.classList).not.toContain('on');
    const gatilho = mais.querySelector<HTMLButtonElement>('.gatilho')!;
    expect(gatilho.getAttribute('aria-label')).toBe('Mais quadros');
    gatilho.click();
    await settle();
    const opcoes = [...mais.querySelectorAll<HTMLButtonElement>('[role=option]')];
    expect(opcoes.map((o) => o.getAttribute('aria-label'))).toEqual(['Estudos, 0 anotações']);
    expect(mais.querySelector('.costura')).toBeNull();
    opcoes[0].click();
    await settle();
    expect(router.url).toBe(`/anotacoes/kanban/${EST}`);
    // aberto, o "Mais" mostra o grupo, como a aba aberta
    const aberto = host.querySelector<HTMLElement>('.abas-quadros app-tab-more.aba-mais')!;
    expect(aberto.classList).toContain('on');
    expect(aberto.querySelector('app-cat-label')!.textContent!.trim()).toBe('Estudos');
  });

  describe('"Esconder os grupos vazios" (nas configurações do mural)', () => {
    const links = () => [...host.querySelectorAll<HTMLAnchorElement>('.abas-quadros a.aba')].map((a) => a.querySelector('app-cat-label')!.textContent!.trim());
    const more = () => host.querySelector<HTMLElement>('.abas-quadros app-tab-more.aba-mais');

    it('ligado (o padrão): o quadro sem nenhum cartão vai para o "Mais", com o 0; aberto, fica em pé até sair dele', async () => {
      expect(TestBed.inject(Settings).notesConfig().hideEmpty).toBeTrue();
      kanban.state.set(state(board()));
      await go(TRAB_URL);
      expect(links()).toEqual(['Trabalho']);
      more()!.querySelector<HTMLButtonElement>('.gatilho')!.click();
      await settle();
      expect([...more()!.querySelectorAll('[role=option]')].map((o) => o.getAttribute('aria-label'))).toEqual(['Estudos, 0 anotações']);
      // aberto pelo endereço (ou pelo "Mais"), o vazio fica em pé, e o "Mais" fica só com o "Novo grupo"
      await go(`/anotacoes/kanban/${EST}`);
      expect(links()).toEqual(['Trabalho', 'Estudos']);
      expect(more()!.querySelectorAll('[role=option]').length).toBe(0);
      // saindo dele, volta para o "Mais"
      await go(TRAB_URL);
      expect(links()).toEqual(['Trabalho']);
      // desligado, todos em pé
      TestBed.inject(Settings).setNotesConfig({ hideEmpty: false });
      await settle();
      expect(links()).toEqual(['Trabalho', 'Estudos']);
      expect(more()!.querySelectorAll('[role=option]').length).toBe(0);
    });

    it('o "Novo grupo" do "Mais" cria o grupo sem anotação e abre o quadro dele, vazio (PLANO-NOVO-GRUPO.md)', async () => {
      kanban.state.set(state(board()));
      await go(TRAB_URL);
      await newGroupIn(more()!, 'Viagens', settle);
      for (let i = 0; i < 5 && !router.url.includes(boardIdFor('viagens')); i++) await settle();
      expect(router.url).toBe(`/anotacoes/kanban/${boardIdFor('viagens')}`);
      expect(links()).toEqual(['Trabalho', 'Viagens']);
      expect(TestBed.inject(Settings).madeGroups()).toEqual([{ key: 'viagens', label: 'Viagens' }]);
      // o de mesmo nome que já existe só abre
      await newGroupIn(more()!, 'trabalho', settle);
      for (let i = 0; i < 5 && router.url !== TRAB_URL; i++) await settle();
      expect(router.url).toBe(TRAB_URL);
      expect(TestBed.inject(Settings).madeGroups().length).toBe(1);
    });

    it('o olho vem antes: o grupo escondido à mão fica no "Mais" mesmo com cartões', async () => {
      TestBed.inject(Settings).setCategoryPrefs('Trabalho', { hidden: true });
      kanban.state.set(state(board()));
      await go(`/anotacoes/kanban/${EST}`);
      expect(links()).toEqual(['Estudos']);
      more()!.querySelector<HTMLButtonElement>('.gatilho')!.click();
      await settle();
      expect([...more()!.querySelectorAll('[role=option]')].map((o) => o.getAttribute('aria-label'))).toEqual(['Trabalho, 2 anotações']);
    });

    it('ao abrir o Kanban, o último aberto vazio dá lugar ao primeiro quadro com cartões, sem levar o mural junto', async () => {
      TestBed.inject(Mural).kind.set('anotacoes');
      const view = TestBed.inject(WallView);
      kanban.state.set(state(board()));
      // no mural, os Estudos (que no quadro não têm nada)
      view.setNoteTab('c:estudos');
      await settle();
      expect(localStorage.getItem(KANBAN_LAST_KEY)).toContain(EST);
      await go('/anotacoes/kanban');
      expect(router.url).toBe(TRAB_URL);
      // o mural continua nos Estudos, e o último aberto também (o Kanban procura de novo da próxima vez)
      expect(view.activeTab()).toBe('c:estudos');
      expect(localStorage.getItem(KANBAN_LAST_KEY)).toContain(EST);
      // escolhido à mão, o quadro volta a valer como o último aberto; o Trabalho, sem nada no mural
      // (as anotações dele estão só no Kanban), não leva o mural junto
      await go(`/anotacoes/kanban/${EST}`);
      await go(TRAB_URL);
      expect(localStorage.getItem(KANBAN_LAST_KEY)).toContain(TRAB);
      expect(view.activeTab()).toBe('c:estudos');
    });

    it('o olho vem antes também ao abrir: sem outro quadro com cartões à mostra, fica no vazio', async () => {
      TestBed.inject(Settings).setCategoryPrefs('Trabalho', { hidden: true });
      TestBed.inject(Mural).kind.set('anotacoes');
      kanban.state.set(state(board()));
      TestBed.inject(WallView).setNoteTab('c:estudos');
      await settle();
      await go('/anotacoes/kanban');
      expect(router.url).toBe(`/anotacoes/kanban/${EST}`);
    });

    it('desligado, o Kanban abre no último aberto, mesmo vazio, como sempre', async () => {
      TestBed.inject(Settings).setNotesConfig({ hideEmpty: false });
      TestBed.inject(Mural).kind.set('anotacoes');
      kanban.state.set(state(board()));
      TestBed.inject(WallView).setNoteTab('c:estudos');
      await settle();
      await go('/anotacoes/kanban');
      expect(router.url).toBe(`/anotacoes/kanban/${EST}`);
    });
  });

  it('as abas vão na ordem das abas do mural (da maior para a menor lá: as finalizadas escondidas não contam)', async () => {
    TestBed.inject(Mural).kind.set('anotacoes');
    // os Estudos têm mais anotações, mas três finalizadas: no mural, o Trabalho tem mais à mostra (as
    // do quadro dele no mural também)
    TestBed.inject(Settings).setCategoryPrefs('Trabalho', { kanbanOnly: false });
    // o quadro vazio dos Estudos em pé (ligado, ele iria para o "Mais")
    TestBed.inject(Settings).setNotesConfig({ hideEmpty: false });
    store.reviews.update((list) => [...list, ...[1, 2, 3].map((i) => note(`nfeita0${i}`, `Feita ${i}`, { category: 'Estudos', doneAt: T0 }))]);
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    const links = [...host.querySelectorAll<HTMLAnchorElement>('.abas-quadros a.aba')].map((a) => a.querySelector('app-cat-label')!.textContent!.trim());
    expect(links).toEqual(['Trabalho', 'Estudos']);
    // na ordem montada à mão, a dela
    TestBed.inject(Settings).setNotesConfig({ orderBy: 'minha', order: ['estudos', 'trabalho'] });
    await settle();
    expect([...host.querySelectorAll<HTMLAnchorElement>('.abas-quadros a.aba')].map((a) => a.querySelector('app-cat-label')!.textContent!.trim())).toEqual(['Estudos', 'Trabalho']);
  });

  it('o grupo é o mesmo no mural e no Kanban: o quadro aberto abre a aba dele no mural, e a aba do mural abre o quadro dela', async () => {
    TestBed.inject(Mural).kind.set('anotacoes');
    const view = TestBed.inject(WallView);
    kanban.state.set(state(board()));
    await go(`/anotacoes/kanban/${EST}`);
    expect(view.activeTab()).toBe('c:estudos');
    // no mural, o Trabalho: o Kanban abre nele
    view.setNoteTab('c:trabalho');
    await settle();
    expect(localStorage.getItem(KANBAN_LAST_KEY)).toContain(TRAB);
    await go('/anotacoes/kanban');
    expect(router.url).toBe(TRAB_URL);
  });

  it('mostra as colunas e só as anotações da categoria, com a importância e as tags coloridas na ficha', async () => {
    TestBed.inject(Settings).setTagColor('Correção', 'vermelho');
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    expect(namesIn('afazer')).toEqual(['nlogin01', 'nsync001']);
    expect(namesIn('fazendo')).toEqual([]);
    expect(column('feito').querySelector('.carimbo')?.textContent).toContain('Finaliza');
    const login = column('afazer').querySelector('[data-nota="nlogin01"]')!;
    // a importância: os tracinhos (os cinco acesos no Crítico) e o nome, na tinta da ficha, sem fundo
    const imp = login.querySelector<HTMLButtonElement>('.imp')!;
    expect(imp.getAttribute('aria-label')).toBe('Importância: Crítico. Mudar');
    expect(imp.title).toBe('Importância: Crítico');
    expect(imp.querySelectorAll('.escala i.acesa').length).toBe(5);
    expect(imp.querySelector('.imp-nome')!.textContent!.trim()).toBe('Crítico');
    expect(getComputedStyle(imp).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    // o pé mora dentro da ficha (sobe e gira com ela) e cabe nela: nada pendurado na beirada
    const card = login.querySelector('app-review-card')!;
    expect(card.querySelector('.pe .imp')).toBe(imp);
    const ficha = card.getBoundingClientRect();
    const pe = card.querySelector('.pe')!.getBoundingClientRect();
    expect(pe.bottom).toBeLessThanOrEqual(ficha.bottom);
    expect(getComputedStyle(imp).rotate).toBe('none');
    // a importância abre a fileira, antes das tags: nunca muda de lugar quando as tags quebram a linha
    const fileira = [...card.querySelectorAll<HTMLElement>('.pe > .imp, .pe .etq')];
    expect(fileira[0]).toBe(imp);
    // as tags em pílulas creme (as da ficha do mural ficam de fora), com o ponto na cor que o dono deu
    expect(card.querySelector('app-note-tag')).toBeNull();
    const tag = card.querySelector<HTMLElement>('.pe .etq')!;
    expect(tag.textContent!.trim()).toBe('Correção');
    expect(tag.style.getPropertyValue('--t')).toBe('#d63934');
    expect(getComputedStyle(tag).backgroundColor).toBe('rgb(247, 244, 236)');
    expect(getComputedStyle(tag, '::before').backgroundColor).toBe('rgb(214, 57, 52)');
    expect(card.querySelector('.pe .sr-only')!.textContent).toContain('Tags: Correção');
    expect(login.querySelector('.dymo')).toBeNull();
    expect(column('afazer').querySelector('.etiqueta-n')?.textContent?.trim()).toBe(', 2 anotações');
  });

  it('as tags todas no pé, sem o "+N" da ficha do mural; a sem cor leva o ponto cinza', async () => {
    store.reviews.update((rs) => rs.map((r) => (r.id === 'nlogin01' ? { ...r, tags: ['Um', 'Dois', 'Três', 'Quatro', 'Cinco'] } : r)));
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    const etqs = [...column('afazer').querySelectorAll<HTMLElement>('[data-nota="nlogin01"] .pe .etq')];
    expect(etqs.map((t) => t.textContent!.trim())).toEqual(['Um', 'Dois', 'Três', 'Quatro', 'Cinco']);
    expect(etqs[0].classList).toContain('sem-cor');
    expect(getComputedStyle(etqs[0], '::before').backgroundColor).toBe('rgb(185, 178, 165)');
    expect(column('afazer').querySelector('[data-nota="nlogin01"] .categorias .mais')).toBeNull();
  });

  it('a ficha do quadro é enxuta: sem tachinha e sem a categoria; a contagem diz "anotações"', async () => {
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    const fichas = column('afazer').querySelectorAll('app-review-card');
    expect(fichas.length).toBe(2);
    expect(column('afazer').querySelector('.aba-cat')).toBeNull();
    expect(column('afazer').querySelector('app-review-card app-pin')).toBeNull();
    expect(column('afazer').querySelector('.etiqueta-nome')!.textContent!.replace(/\s+/g, ' ')).toContain('A fazer , 2 anotações');
  });

  it('o cabeçalho da coluna é o papel claro com o contorno e o desenho na cor dela, não uma cartolina', async () => {
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    const header = column('feito').querySelector<HTMLElement>('.etiqueta')!;
    expect(header.classList).not.toContain('cartolina');
    expect(header.getAttribute('data-cor')).toBe('verde');
    expect(getComputedStyle(header).backgroundColor).toBe('rgb(255, 252, 242)');
    expect(getComputedStyle(header, '::before').borderTopColor).toBe('rgb(49, 161, 68)');
    expect(getComputedStyle(header.querySelector('.etiqueta-icone')!).color).toBe('rgb(49, 161, 68)');
  });

  it('no feltro, tinta clara: a costura na cor da coluna (linha clara na cinza e na branca), o X do Adicionar e o foco amarelo', async () => {
    const b = board();
    b.columns[2] = { ...b.columns[2], color: 'branco' };
    kanban.state.set(state(b));
    await go(TRAB_URL);
    const costura = (id: string) => getComputedStyle(column(id), '::after').borderTopColor;
    expect(costura('fazendo')).toBe('rgb(182, 139, 9)');
    expect(costura('afazer')).toBe('rgb(157, 150, 140)');
    expect(costura('feito')).toBe('rgb(217, 211, 199)');
    // a etiqueta continua com a tinta escura da cor (a do papel branco)
    expect(getComputedStyle(column('afazer').querySelector('.etiqueta')!, '::before').borderTopColor).toBe('rgb(138, 131, 123)');
    // arrastando, a coluna embaixo do ponteiro acende a costura (cheia e mais grossa); as outras não
    const quadro = host.querySelector<HTMLElement>('.quadro')!;
    quadro.classList.add('arrastando');
    column('fazendo').classList.add('alvo');
    // (a espessura troca na hora; a opacidade corre, então vale a regra: cheia no alvo)
    const linha = (id: string) => getComputedStyle(column(id), '::after');
    expect(linha('fazendo').borderTopWidth).toBe('3px');
    expect(linha('afazer').borderTopWidth).toBe('2px');
    quadro.classList.remove('arrastando');
    column('fazendo').classList.remove('alvo');
    // o foco do feltro é a caneta amarela da parede, no Adicionar e no menu dele (a de papel leva a dela)
    const hi = getComputedStyle(document.documentElement).getPropertyValue('--hi').trim();
    const focus = (el: Element) => getComputedStyle(el).getPropertyValue('--focus').trim();
    expect(focus(column('afazer').querySelector('.adicionar-btn')!)).toBe(hi);
    column('afazer').querySelector<HTMLButtonElement>('.adicionar-btn')!.click();
    await settle();
    const fecha = column('afazer').querySelector<HTMLButtonElement>('.adicionar-fecha')!;
    expect(getComputedStyle(fecha).color).toBe('rgba(243, 239, 230, 0.88)');
    expect(focus(fecha)).toBe(hi);
    // o contorno do foco usa a caneta do feltro (a regra, lida da folha: o foco do teclado não é garantido no Chrome sem janela)
    const regras = [...document.styleSheets].flatMap((f) => {
      try {
        return [...f.cssRules].map((r) => r.cssText);
      } catch {
        return []; // folha de outro endereço (as fontes): não é lida
      }
    });
    for (const quem of ['adicionar-btn', 'adicionar-fecha']) {
      // (com a marca do componente no meio: `.adicionar-btn[_ngcontent-…]:focus-visible`)
      const regra = regras.find((t) => new RegExp(`^\\.${quem}(\\[[^\\]]+\\])?:focus-visible \\{`).test(t));
      expect(regra).withContext(quem).toContain('var(--focus)');
    }
    // a costura do alvo fica cheia (a opacidade corre com transição: vale a regra, sem esperar)
    expect(regras.some((t) => /\.alvo(\[[^\]]+\])?::after \{[^}]*opacity: 1;/.test(t))).toBeTrue();
  });

  it('os ajustes de uma ficha abrem o editor da anotação, na aba Kanban, e nenhuma outra folha', async () => {
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    const edit = spyOn(TestBed.inject(Desk), 'editReview');
    const mexer = column('afazer').querySelector<HTMLButtonElement>('[data-nota="nsync001"] .mexer')!;
    expect(mexer.getAttribute('aria-label')).toBe('Ajustes de Sincronizar quadros no quadro');
    mexer.click();
    await settle();
    expect(edit).toHaveBeenCalledOnceWith('nsync001', 'kanban');
    expect(host.querySelector('.ficha-quadro')).toBeNull();
  });

  /** A folha das configurações chega num pedaço à parte (@defer): espera por ela. */
  async function configSheet(): Promise<HTMLElement> {
    for (let i = 0; i < 100 && !host.querySelector('app-mural-config dialog'); i++) await settle();
    return host.querySelector<HTMLElement>('app-mural-config')!;
  }

  it('a engrenagem é a do mural: num grupo só dela, abrindo as mesmas configurações, com a parte Quadro', async () => {
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    const gear = host.querySelector<HTMLButtonElement>('button[aria-label="Configurações do mural"]')!;
    // sozinha no grupo dela, do tamanho da do mural
    expect(gear.parentElement!.classList).toContain('pasta-grupo');
    expect(gear.parentElement!.querySelectorAll('button').length).toBe(1);
    expect(gear.querySelector('svg')!.getAttribute('width')).toBe('18');
    expect(host.querySelector('button[aria-label="Ajustes do quadro"]')).toBeNull();
    gear.click();
    await settle();
    expect(gear.getAttribute('aria-expanded')).toBe('true');
    const sheet = await configSheet();
    expect(sheet.querySelector('h2')!.textContent).toBe('Configurações do mural');
    expect([...sheet.querySelectorAll('.parte-nome')].map((t) => t.textContent!.trim())).toEqual(['Compartilhar', 'Padrões', 'Grupos', 'Pastas', 'Tags', 'Quadro']);
    sheet.querySelector<HTMLButtonElement>('#config-aba-quadro')!.click();
    await settle();
    expect(sheet.querySelector('h3')!.textContent).toBe('Quadro');
    expect(sheet.querySelector('.lead')!.textContent!.replace(/\s+/g, ' ')).toContain('O quadro de Trabalho no Kanban: 3 colunas e 2 anotações.');
    // fechar devolve o foco à engrenagem
    await closeDialog(sheet.querySelector('dialog')!);
    await settle();
    expect(host.querySelector('app-mural-config')).toBeNull();
    expect(document.activeElement).toBe(gear);
  });

  it('pelas configurações, a cor das tags do grupo muda a ficha do quadro junto', async () => {
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    host.querySelector<HTMLButtonElement>('button[aria-label="Configurações do mural"]')!.click();
    const sheet = await configSheet();
    sheet.querySelector<HTMLButtonElement>('#config-aba-tags')!.click();
    await settle();
    const grupo = sheet.querySelector('[aria-label="Tags de Trabalho"]')!;
    expect([...grupo.querySelectorAll('.tag-previa')].map((t) => t.textContent!.trim())).toEqual(['Correção']);
    grupo.querySelector<HTMLButtonElement>('app-tag-colors [aria-label="Verde"]')!.click();
    await settle();
    // só no grupo do quadro
    expect(TestBed.inject(Settings).tagColor('correcao', 'Trabalho')).toBe('verde');
    expect(TestBed.inject(Settings).tagColor('correcao', 'Estudos')).toBeUndefined();
    // a pílula do pé acompanha na hora: o ponto ganha a cor
    const tag = () => column('afazer').querySelector<HTMLElement>('[data-nota="nlogin01"] .pe .etq')!;
    expect(tag().classList).not.toContain('sem-cor');
    expect(tag().style.getPropertyValue('--t')).not.toBe('');
    grupo.querySelector<HTMLButtonElement>('app-tag-colors [aria-label="Sem cor"]')!.click();
    await settle();
    expect(TestBed.inject(Settings).tagColor('correcao', 'Trabalho')).toBeUndefined();
    expect(tag().classList).toContain('sem-cor');
  });

  it('o Quadro das configurações recomeça o quadro depois da pergunta', async () => {
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    const ask = spyOn(TestBed.inject(Confirm), 'ask').and.resolveTo(true);
    host.querySelector<HTMLButtonElement>('button[aria-label="Configurações do mural"]')!.click();
    const sheet = await configSheet();
    sheet.querySelector<HTMLButtonElement>('#config-aba-quadro')!.click();
    await settle();
    // a folha sai no "close", que chega numa tarefa depois
    const shut = nextClose(sheet.querySelector('dialog')!);
    sheet.querySelector<HTMLButtonElement>('.papel.perigo')!.click();
    await shut;
    await settle();
    expect(ask.calls.mostRecent().args[0].title).toBe('Recomeçar o quadro de Trabalho?');
    expect(host.querySelector('app-mural-config')).toBeNull();
    expect(kanban.get(TRAB)!.cards).toEqual([]);
    expect(host.querySelectorAll('.coluna .lugar').length).toBe(0);
    expect(kanban.get(TRAB)!.columns.map((c) => c.name)).toEqual(['A fazer', 'Fazendo', 'Feito']);
    // as anotações continuam no mural
    expect(store.get('nlogin01')).toBeTruthy();
  });

  it('pela engrenagem do mural, a folha não tem a parte Quadro', async () => {
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    host.querySelector<HTMLButtonElement>('button[aria-label="Configurações do mural"]')!.click();
    let sheet = await configSheet();
    // a última parte aberta foi o Quadro: sem quadro, a folha abre nos Padrões
    sheet.querySelector<HTMLButtonElement>('#config-aba-quadro')!.click();
    await settle();
    await closeDialog(sheet.querySelector('dialog')!);
    await settle();
    const solo = TestBed.createComponent(MuralConfig);
    document.body.appendChild(solo.nativeElement);
    await solo.whenStable();
    sheet = solo.nativeElement;
    expect([...sheet.querySelectorAll('.parte-nome')].map((t) => t.textContent!.trim())).toEqual(['Compartilhar', 'Padrões', 'Grupos', 'Pastas', 'Tags']);
    expect(sheet.querySelector('h3')!.textContent).toBe('Padrões');
    sheet.querySelector('dialog')!.close();
    solo.nativeElement.remove();
  });

  it('"Só os títulos": a tira com o nome e a importância, lembrada por quadro neste aparelho', async () => {
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    const titles = host.querySelector<HTMLButtonElement>('button[aria-label="Só os títulos"]')!;
    expect(titles.getAttribute('aria-pressed')).toBe('false');
    titles.click();
    await settle();
    expect(titles.getAttribute('aria-pressed')).toBe('true');
    expect(column('afazer').querySelector('app-review-card')).toBeNull();
    const tiras = [...column('afazer').querySelectorAll('.tira')];
    expect(tiras.map((t) => t.querySelector('.tira-nome')!.textContent!.trim())).toEqual(['Corrigir o login', 'Sincronizar quadros']);
    expect(tiras[0].querySelector('.imp-mini')?.getAttribute('data-imp')).toBe('critico');
    expect(tiras[0].querySelector('.tira-nome')!.getAttribute('aria-label')).toBe('Corrigir o login, importância crítico');
    expect(tiras[1].querySelector('.imp-mini')).toBeNull();
    expect(tiras[0].querySelector('app-note-tag')).toBeNull();
    tiras[1].querySelector('.hit')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', shiftKey: true, bubbles: true }));
    await settle();
    expect(namesIn('afazer')).toEqual(['nsync001', 'nlogin01']);
    // o quadro dos Estudos continua nas fichas; voltando, os títulos
    await go(`/anotacoes/kanban/${EST}`);
    expect(host.querySelector<HTMLButtonElement>('button[aria-label="Só os títulos"]')!.getAttribute('aria-pressed')).toBe('false');
    await go(TRAB_URL);
    expect(column('afazer').querySelector('.tira')).not.toBeNull();
    expect(JSON.parse(localStorage.getItem('meu-mural:kanban-titulos:v1')!)).toEqual([TRAB]);
    host.querySelector<HTMLButtonElement>('button[aria-label="Fichas"]')!.click();
    await settle();
    expect(column('afazer').querySelector('.tira')).toBeNull();
    expect(JSON.parse(localStorage.getItem('meu-mural:kanban-titulos:v1')!)).toEqual([]);
  });

  it('Shift e as setas levam a anotação para o lado (e para Feito, que finaliza) e para cima', async () => {
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    const press = (id: string, key: string) => {
      host.querySelector(`[data-nota="${id}"] .hit`)!.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey: true, bubbles: true }));
    };
    press('nsync001', 'ArrowUp');
    await settle();
    expect(namesIn('afazer')).toEqual(['nsync001', 'nlogin01']);
    press('nlogin01', 'ArrowRight');
    await settle();
    expect(namesIn('fazendo')).toEqual(['nlogin01']);
    press('nlogin01', 'ArrowRight');
    await settle();
    expect(cardsIn(kanban.get(TRAB)!, 'feito').map((c) => c.note)).toEqual(['nlogin01']);
    expect(isDone(store.get('nlogin01')!)).toBeTrue();
    host.querySelector(`[data-nota="nsync001"] .hit`)!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await settle();
    expect(namesIn('afazer')).toEqual(['nsync001']);
  });

  it('Shift e as setas pulam as vizinhas que não aparecem (apagadas, de outro grupo ou fora do filtro): um toque, um lugar', async () => {
    store.reviews.update((list) => [...list, note('nalfa001', 'Alfa', { category: 'Trabalho' }), note('nmeio001', 'Meio', { category: 'Trabalho' })]);
    const b = board();
    // em Fazendo, entre as duas que aparecem, a de outro grupo; antes delas, a apagada
    kanban.state.set(
      state({
        ...b,
        cards: [
          { note: 'nalfa001', column: 'afazer', importance: null },
          { note: 'nmeio001', column: 'afazer', importance: null },
          { note: 'nsumiu01', column: 'fazendo', importance: null },
          { note: 'nlogin01', column: 'fazendo', importance: null },
          { note: 'nprova01', column: 'fazendo', importance: null },
          { note: 'nsync001', column: 'fazendo', importance: null },
        ],
      }),
    );
    await go(TRAB_URL);
    const press = async (id: string, key: string) => {
      host.querySelector(`[data-nota="${id}"] .hit`)!.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey: true, bubbles: true }));
      await settle();
    };
    expect(namesIn('fazendo')).toEqual(['nlogin01', 'nsync001']);
    await press('nsync001', 'ArrowUp');
    expect(namesIn('fazendo')).toEqual(['nsync001', 'nlogin01']);
    await press('nsync001', 'ArrowDown');
    expect(namesIn('fazendo')).toEqual(['nlogin01', 'nsync001']);
    // para o lado, na mesma altura em que aparecia (a segunda), e não na das guardadas (a quarta)
    await press('nsync001', 'ArrowLeft');
    expect(namesIn('afazer')).toEqual(['nalfa001', 'nsync001', 'nmeio001']);
  });

  it('os ajustes da coluna contam só as anotações que estão nela de verdade (sem a apagada nem a de outro grupo)', async () => {
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    column('fazendo').querySelector<HTMLButtonElement>('.etiqueta-btn')!.click();
    await settle();
    expect(host.querySelector('app-kanban-column-sheet .sub')!.textContent).toContain('0 anotações');
    const ask = spyOn(TestBed.inject(Confirm), 'ask').and.resolveTo(false);
    [...host.querySelectorAll<HTMLButtonElement>('app-kanban-column-sheet .perigo')].find((x) => x.textContent!.includes('Tirar a coluna'))!.click();
    await settle();
    expect(ask.calls.mostRecent().args[0].text).toBe('Ela está vazia. Nenhuma anotação sai do mural.');
  });

  it('tirar uma coluna que não finaliza com a vizinha que finaliza: a pergunta diz que as abertas continuam abertas', async () => {
    const b = board();
    kanban.state.set(state({ ...b, columns: [b.columns[2], b.columns[0]] }));
    await go(TRAB_URL);
    column('afazer').querySelector<HTMLButtonElement>('.etiqueta-btn')!.click();
    await settle();
    const ask = spyOn(TestBed.inject(Confirm), 'ask').and.resolveTo(true);
    [...host.querySelectorAll<HTMLButtonElement>('app-kanban-column-sheet .perigo')].find((x) => x.textContent!.includes('Tirar a coluna'))!.click();
    await settle();
    expect(ask.calls.mostRecent().args[0].text).toBe('As 2 anotações dela vão para Feito. Nenhuma anotação sai do mural, e as abertas continuam abertas.');
    expect(cardsIn(kanban.get(TRAB)!, 'feito').map((c) => c.note)).toEqual(['nlogin01', 'nsync001']);
    expect(isDone(store.get('nlogin01')!)).toBeFalse();
  });

  it('a anotação sem descrição avisa na linha da data (e, na vista Só os títulos, com o lápis na tira)', async () => {
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    const card = (id: string) => host.querySelector(`[data-nota="${id}"]`)!;
    expect(card('nsync001').querySelector('.meta-nota .sem-texto')!.textContent!.trim()).toBe('Sem descrição');
    expect(card('nsync001').querySelector('.hit')!.getAttribute('aria-label')).toContain('sem descrição');
    // com texto, nada
    expect(card('nlogin01').querySelector('.sem-texto')).toBeNull();
    host.querySelector<HTMLButtonElement>('.pasta button[aria-label="Só os títulos"]')!.click();
    await settle();
    expect(card('nsync001').querySelector('.tira .sem-texto')!.getAttribute('title')).toBe('Sem descrição');
    expect(card('nsync001').querySelector('.tira-nome')!.getAttribute('aria-label')).toBe('Sincronizar quadros, sem descrição');
    expect(card('nlogin01').querySelector('.sem-texto')).toBeNull();
    // escrever a descrição tira o aviso
    store.update({ ...store.get('nsync001')!, text: 'Agora tem.' });
    await settle();
    expect(card('nsync001').querySelector('.sem-texto')).toBeNull();
  });

  it('o foco que volta para a ficha (ao fechar a leitura) não deixa os botões de ajustes e da seta à mostra', async () => {
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    // nenhuma regra mostra a etiqueta só porque o foco está em algum lugar da ficha: só a mão em
    // cima ou o teclado num dos botões dela
    const rules = [...document.styleSheets].flatMap((sh) => {
      try {
        return [...sh.cssRules].map((r) => r.cssText);
      } catch {
        return [];
      }
    });
    const shows = rules.filter((r) => /\.acoes/.test(r) && /opacity:\s*1/.test(r));
    expect(shows.length).toBeGreaterThan(0);
    expect(shows.filter((r) => r.includes(':focus-within'))).toEqual([]);
    expect(shows.every((r) => r.includes(':hover') || r.includes(':focus-visible') || r.includes('hover: none') || !r.includes('{'))).toBeTrue();
    // e, quando o foco pega na ficha, ela continua sem a etiqueta
    const li = host.querySelector<HTMLElement>('[data-nota="nlogin01"]')!;
    li.querySelector<HTMLElement>('.hit')!.focus();
    if (li.contains(document.activeElement)) expect(getComputedStyle(li.querySelector('.acoes .mexer')!).opacity).toBe('0');
  });

  it('os botões da ficha seguem o padrão do mural: separados e reagindo à mão', async () => {
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    expectEtiquetaPadrao(host.querySelector<HTMLElement>('[data-nota="nlogin01"] .acoes')!);
    // na vista Só os títulos também (lá ela só fica em outro lugar e noutro giro, pela tira)
    host.querySelector<HTMLButtonElement>('.pasta button[aria-label="Só os títulos"]')!.click();
    await settle();
    expectEtiquetaPadrao(host.querySelector<HTMLElement>('[data-nota="nsync001"] .acoes')!, { rotate: '2deg' });
  });

  it('a seta da ficha (ao lado dos ajustes) leva a anotação para a coluna seguinte, e some na última', async () => {
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    const seta = (id: string) => host.querySelector<HTMLButtonElement>(`[data-nota="${id}"] .acoes .avancar`);
    // na mesma fileira dos ajustes, depois deles
    const acoes = host.querySelector('[data-nota="nlogin01"] .acoes')!;
    expect([...acoes.querySelectorAll('button')].map((b) => b.className)).toEqual(['mexer', 'avancar']);
    expect(seta('nlogin01')!.getAttribute('aria-label')).toBe('Levar Corrigir o login para Fazendo');
    expect(seta('nlogin01')!.title).toBe('Levar para Fazendo');
    seta('nlogin01')!.click();
    await settle();
    expect(namesIn('afazer')).toEqual(['nsync001']);
    expect(namesIn('fazendo')).toEqual(['nlogin01']);
    expect(seta('nlogin01')!.getAttribute('aria-label')).toBe('Levar Corrigir o login para Feito');
    // para Feito, que finaliza; lá, na última coluna, só os ajustes
    seta('nlogin01')!.click();
    await settle();
    expect(cardsIn(kanban.get(TRAB)!, 'feito').map((c) => c.note)).toEqual(['nlogin01']);
    expect(isDone(store.get('nlogin01')!)).toBeTrue();
    expect(seta('nlogin01')).toBeNull();
    expect(host.querySelector('[data-nota="nlogin01"] .acoes .mexer')).not.toBeNull();
    // na vista Só os títulos também
    host.querySelector<HTMLButtonElement>('.pasta button[aria-label="Só os títulos"]')!.click();
    await settle();
    expect(seta('nsync001')!.getAttribute('aria-label')).toBe('Levar Sincronizar quadros para Fazendo');
  });

  describe('alocar usuários (PLANO-ALOCAR-PESSOAS.md)', () => {
    const EU: BoardPerson = { codigo: 'EEEE-0000', nome: 'Igor', foto: { emoji: '🐸', cor: 'verde' }, papel: 'dono', role: 'Você', eu: true };
    const ANA: BoardPerson = { codigo: 'AAAA-1111', nome: 'Ana', foto: { emoji: '🐱', cor: 'rosa' }, papel: 'editor', role: 'Editor', eu: false };
    const team = (canAssign: boolean): BoardTeam => ({ people: [EU, ANA], byCode: new Map([EU, ANA].map((p) => [p.codigo, p])), canAssign });
    /** O quadro do Trabalho como se fosse de um grupo compartilhado com a Ana. */
    const shared = (canAssign = true) => spyOn(TestBed.inject(KanbanPeople), 'of').and.callFake((id) => (id === TRAB ? team(canAssign) : null));
    const ficha = (id: string) => host.querySelector<HTMLElement>(`[data-nota="${id}"]`)!;

    it('num quadro só seu não há botão de pessoa nem rostos', async () => {
      const b = board();
      b.cards[0] = { ...b.cards[0], people: [ANA.codigo] };
      kanban.state.set(state(b));
      await go(TRAB_URL);
      expect(ficha('nlogin01').querySelector('.acoes .alocar')).toBeNull();
      expect(ficha('nlogin01').querySelector('.pessoas')).toBeNull();
    });

    it('o botão de pessoa é mais uma etiqueta do padrão; a janela aloca e tira, uma pessoa por vez, e os rostos aparecem', async () => {
      shared();
      kanban.state.set(state(board()));
      await go(TRAB_URL);
      expectEtiquetaPadrao(ficha('nlogin01').querySelector<HTMLElement>('.acoes')!);
      const botoes = [...ficha('nlogin01').querySelectorAll('.acoes button')].map((b) => b.className.split(' ')[0]);
      expect(botoes).toEqual(['alocar', 'mexer', 'avancar']);
      ficha('nlogin01').querySelector<HTMLButtonElement>('.acoes .alocar')!.click();
      await settle();
      const dialog = host.querySelector<HTMLDialogElement>('app-kanban-people-sheet dialog')!;
      expect(dialog.open).toBeTrue();
      expect(dialog.querySelector('.titulo')!.textContent).toContain('Alocar usuários');
      expect(dialog.querySelector('.sub')!.textContent).toContain('Corrigir o login');
      const linhas = [...dialog.querySelectorAll<HTMLElement>('.pessoa')];
      expect(linhas.map((l) => l.querySelector('.nome')!.textContent)).toEqual(['Igor', 'Ana']);
      expect(linhas.map((l) => l.querySelector('.funcao')!.textContent)).toEqual(['Você', 'Editor']);
      linhas[1].querySelector('input')!.click();
      linhas[0].querySelector('input')!.click();
      await settle();
      expect(kanban.boardFor('Trabalho').cards.find((c) => c.note === 'nlogin01')?.people).toEqual([ANA.codigo, EU.codigo]);
      // os rostos soltos no card (nada em volta, pedido do dono em 17/dez), redondos, lado a lado, com o vão das tags
      const pilula = ficha('nlogin01').querySelector<HTMLButtonElement>('.pe button.pessoas')!;
      expect(pilula.getAttribute('aria-label')).toBe('Alocadas: Ana e você. Mudar');
      expect(getComputedStyle(pilula).backgroundColor).toBe('rgba(0, 0, 0, 0)');
      expect(getComputedStyle(pilula).boxShadow).toBe('none');
      const rostos = [...pilula.querySelectorAll<HTMLElement>('app-person-photo')];
      expect(rostos.length).toBe(2);
      expect(getComputedStyle(rostos[0]).borderRadius).toBe('50%');
      expect(getComputedStyle(rostos[0]).backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
      const vao = (a: Element, b: Element) => Math.round(b.getBoundingClientRect().left - a.getBoundingClientRect().right);
      const vaoDasTags = parseFloat(getComputedStyle(ficha('nlogin01').querySelector('.pe')!).columnGap);
      expect(vao(rostos[0], rostos[1])).toBe(vaoDasTags);
      const etq = ficha('nlogin01').querySelector('.pe .etq');
      if (etq) expect(vao(pilula, etq)).withContext('dos rostos para a tag, o vão das tags').toBe(vaoDasTags);
      // desmarcar tira só aquela pessoa
      [...dialog.querySelectorAll<HTMLElement>('.pessoa')][1].querySelector('input')!.click();
      await settle();
      expect(kanban.boardFor('Trabalho').cards.find((c) => c.note === 'nlogin01')?.people).toEqual([EU.codigo]);
      dialog.querySelector<HTMLButtonElement>('.pe .principal')!.click();
      await settle();
      expect(host.querySelector('app-kanban-people-sheet')).toBeNull();
      // na tira do "Só os títulos", os mesmos rostos na ponta
      host.querySelector<HTMLButtonElement>('.pasta button[aria-label="Só os títulos"]')!.click();
      await settle();
      expect(ficha('nlogin01').querySelectorAll('.selos .rostos app-person-photo').length).toBe(1);
      expect(ficha('nlogin01').querySelector('.tira-nome')!.getAttribute('aria-label')).toContain('alocadas você');
    });

    it('quem só lê vê os rostos, sem o botão de pessoa e sem tocar na pílula; quem saiu do grupo não aparece', async () => {
      shared(false);
      const b = board();
      b.cards[0] = { ...b.cards[0], people: ['SS11-0000', ANA.codigo] };
      kanban.state.set(state(b));
      await go(TRAB_URL);
      expect(ficha('nlogin01').querySelector('.acoes .alocar')).toBeNull();
      const pilula = ficha('nlogin01').querySelector<HTMLElement>('.pe .pessoas')!;
      expect(pilula.tagName).toBe('SPAN');
      expect(pilula.querySelectorAll('app-person-photo').length).toBe(1);
      expect(pilula.textContent).toContain('Alocadas: Ana');
    });
  });

  describe('dependências', () => {
    /** O login depende de sincronizar (aberta, A fazer) e da prova (de Estudos, finalizada). */
    function withDeps(): KanbanBoard {
      const b = board();
      b.cards[0] = { ...b.cards[0], deps: ['nsync001', 'nprova01'] };
      return b;
    }
    const selo = (id: string) => host.querySelector<HTMLButtonElement>(`[data-nota="${id}"] app-kanban-deps .selo`);
    const tira = (id: string) => host.querySelector<HTMLElement>(`[data-nota="${id}"] .tira-deps`)!;

    beforeEach(() => store.update({ ...store.get('nprova01')!, doneAt: T0 }));

    it('o selo na ficha, ao lado da importância: o desenho e quantas já foram finalizadas, de quantas', async () => {
      kanban.state.set(state(withDeps()));
      await go(TRAB_URL);
      expect(selo('nlogin01')!.closest('.pe')).not.toBeNull();
      expect(selo('nlogin01')!.querySelector('lucide-icon')).not.toBeNull();
      expect(selo('nlogin01')!.textContent!.trim()).toBe('1/2');
      expect(selo('nlogin01')!.getAttribute('aria-label')).toBe('Dependências: 1 de 2 finalizadas. Ver');
      expect(selo('nlogin01')!.classList).not.toContain('prontas');
      // sem a dica do navegador na ficha grande (a tira faz esse papel): nada de um title "null"
      expect(selo('nlogin01')!.hasAttribute('title')).toBeFalse();
      // sem dependência, sem selo (e sem importância, sem o pé)
      expect(selo('nsync001')).toBeNull();
      expect(host.querySelector('[data-nota="nsync001"] .pe')).toBeNull();
      // todas finalizadas: verde
      store.update({ ...store.get('nsync001')!, doneAt: T0 });
      await settle();
      expect(selo('nlogin01')!.textContent!.trim()).toBe('2/2');
      expect(selo('nlogin01')!.classList).toContain('prontas');
      // na voz da linha da data: sem papel nem listras, o verde do feito (o da conta das tarefas todas feitas)
      expect(getComputedStyle(selo('nlogin01')!).color).toBe('rgb(50, 121, 59)');
      expect(getComputedStyle(selo('nlogin01')!).backgroundImage).toBe('none');
      // na vista Só os títulos também, na tira
      host.querySelector<HTMLButtonElement>('.pasta button[aria-label="Só os títulos"]')!.click();
      await settle();
      expect(host.querySelector('[data-nota="nlogin01"] .tira app-kanban-deps.mini .selo')!.textContent!.trim()).toBe('2/2');
      expect(host.querySelector('[data-nota="nlogin01"] .tira app-kanban-deps.mini .selo')!.getAttribute('title')).toBe('Dependências: 2 de 2');
    });

    it('pelo teclado, a tira deixa passar as teclas (o Enter, o espaço, o Tab), e o Esc a fecha', async () => {
      kanban.state.set(state(withDeps()));
      await go(TRAB_URL);
      selo('nlogin01')!.click();
      await settle();
      expect(tira('nlogin01').matches(':popover-open')).toBeTrue();
      // a janela da mão limpa: creme liso, cantos de 14px, reta, sem a fita crepe
      const css = getComputedStyle(tira('nlogin01'));
      expect(css.borderRadius).toBe('14px');
      expect(css.rotate).toBe('none');
      expect(css.backgroundImage).toBe('none');
      expect(tira('nlogin01').querySelector('.fita')).toBeNull();
      const press = (key: string) => tira('nlogin01').dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      for (const key of ['Enter', ' ', 'Tab']) expect(press(key)).toBeTrue();
      expect(tira('nlogin01').matches(':popover-open')).toBeTrue();
      press('Escape');
      await settle();
      expect(tira('nlogin01').matches(':popover-open')).toBeFalse();
    });

    it('com o mouse parado no selo, a tira mostra cada uma: o check, o nome que abre a leitura e onde ela está', async () => {
      kanban.state.set(state(withDeps()));
      await go(TRAB_URL);
      const open = spyOn(TestBed.inject(Desk), 'openReview');
      selo('nlogin01')!.parentElement!.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
      await new Promise((r) => setTimeout(r, 300));
      await settle();
      expect(tira('nlogin01').matches(':popover-open')).toBeTrue();
      expect(tira('nlogin01').querySelector('.numero')!.textContent).toBe('1 de 2');
      const rows = [...tira('nlogin01').querySelectorAll('.dep')];
      expect(rows.map((r) => r.querySelector('.nome')!.textContent!.trim())).toEqual(['Sincronizar quadros', 'Prova']);
      expect(rows.map((r) => r.querySelector('.onde')!.textContent!.trim())).toEqual(['A fazer', 'Estudos · Fora do quadro']);
      expect(rows.map((r) => r.classList.contains('feita'))).toEqual([false, true]);
      // o check finaliza ali mesmo, e a conta acompanha
      rows[0].querySelector<HTMLButtonElement>('.caixa')!.click();
      await settle();
      expect(isDone(store.get('nsync001')!)).toBeTrue();
      expect(selo('nlogin01')!.textContent!.trim()).toBe('2/2');
      // o nome abre a leitura (e a tira fecha)
      tira('nlogin01').querySelector<HTMLButtonElement>('.dep .nome')!.click();
      await settle();
      expect(open).toHaveBeenCalledWith('nsync001');
      expect(tira('nlogin01').matches(':popover-open')).toBeFalse();
    });

    it('o clique (ou o toque) no selo abre a tira, e "Mudar as dependências" abre a aba Kanban do editor', async () => {
      kanban.state.set(state(withDeps()));
      await go(TRAB_URL);
      const edit = spyOn(TestBed.inject(Desk), 'editReview');
      selo('nlogin01')!.click();
      await settle();
      expect(tira('nlogin01').matches(':popover-open')).toBeTrue();
      // o clique no selo não abre o editor nem começa a arrastar
      expect(edit).not.toHaveBeenCalled();
      tira('nlogin01').querySelector<HTMLButtonElement>('.mudar')!.click();
      await settle();
      expect(edit).toHaveBeenCalledOnceWith('nlogin01', 'kanban');
    });

    it('a seta pergunta antes de finalizar com dependência aberta', async () => {
      const b = withDeps();
      b.cards[0] = { ...b.cards[0], column: 'fazendo' };
      kanban.state.set(state(b));
      await go(TRAB_URL);
      const ask = spyOn(TestBed.inject(Confirm), 'ask').and.resolveTo(false);
      host.querySelector<HTMLButtonElement>('[data-nota="nlogin01"] .acoes .avancar')!.click();
      await settle();
      expect(ask).toHaveBeenCalledTimes(1);
      expect(ask.calls.mostRecent().args[0].confirm).toBe('Finalizar mesmo assim');
      expect(namesIn('fazendo')).toEqual(['nlogin01']);
      expect(isDone(store.get('nlogin01')!)).toBeFalse();
      ask.and.resolveTo(true);
      host.querySelector<HTMLButtonElement>('[data-nota="nlogin01"] .acoes .avancar')!.click();
      await settle();
      expect(cardsIn(kanban.get(TRAB)!, 'feito').map((c) => c.note)).toEqual(['nlogin01']);
      expect(isDone(store.get('nlogin01')!)).toBeTrue();
    });
  });

  it('Pular esta coluna, nos ajustes dela: a seta das colunas da esquerda passa direto por ela', async () => {
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    const seta = (id: string) => host.querySelector<HTMLButtonElement>(`[data-nota="${id}"] .acoes .avancar`);
    column('fazendo').querySelector<HTMLButtonElement>('.etiqueta-btn')!.click();
    await settle();
    const sheet = host.querySelector('app-kanban-column-sheet')!;
    const sw = [...sheet.querySelectorAll<HTMLButtonElement>('.interruptor')].find((b) => b.getAttribute('aria-labelledby') === 'ca-pula')!;
    expect(sheet.querySelector('#ca-pula')!.textContent!.trim()).toBe('Pular esta coluna');
    expect(sheet.querySelector('#ca-pula-d')!.textContent).toContain('leva a anotação para “Feito”');
    expect(sw.getAttribute('aria-checked')).toBe('false');
    sw.click();
    await settle();
    expect(sw.getAttribute('aria-checked')).toBe('true');
    expect(kanban.get(TRAB)!.columns[1].skip).toBeTrue();
    // a seta de A fazer diz e leva para Feito
    expect(seta('nlogin01')!.title).toBe('Levar para Feito');
    seta('nlogin01')!.click();
    await settle();
    expect(cardsIn(kanban.get(TRAB)!, 'feito').map((c) => c.note)).toEqual(['nlogin01']);
    expect(isDone(store.get('nlogin01')!)).toBeTrue();
    // arrastando (pelo teclado), ela ainda chega na coluna pulada
    host.querySelector(`[data-nota="nsync001"] .hit`)!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true, bubbles: true }));
    await settle();
    expect(cardsIn(kanban.get(TRAB)!, 'fazendo').map((c) => c.note)).toContain('nsync001');
    // e a coluna pulada continua com a seta dela
    expect(seta('nsync001')!.title).toBe('Levar para Feito');
  });

  it('a seta some quando todas as colunas depois são puladas', async () => {
    const b = board();
    b.columns[1].skip = true;
    b.columns[2].skip = true;
    kanban.state.set(state(b));
    await go(TRAB_URL);
    expect(host.querySelector('[data-nota="nlogin01"] .acoes .avancar')).toBeNull();
    expect(host.querySelector('[data-nota="nlogin01"] .acoes .mexer')).not.toBeNull();
    column('fazendo').querySelector<HTMLButtonElement>('.etiqueta-btn')!.click();
    await settle();
    expect(host.querySelector('app-kanban-column-sheet #ca-pula-d')!.textContent).toContain('sem outra coluna depois, ela não aparece');
  });

  it('a contagem fica na ponta direita da etiqueta, no mesmo lugar com nome curto ou longo', async () => {
    const b = board();
    b.columns[0].name = 'Ok';
    b.columns[1].name = 'Esperando a resposta do cliente sobre o orçamento';
    kanban.state.set(state(b));
    await go(TRAB_URL);
    const gap = (id: string) => {
      const h = column(id).querySelector('.etiqueta-nome')!.getBoundingClientRect();
      const n = column(id).querySelector('.etiqueta-n')!.getBoundingClientRect();
      return { right: h.right - n.right, middle: Math.abs((n.top + n.bottom) / 2 - (h.top + h.bottom) / 2), lines: h.height };
    };
    const curto = gap('afazer');
    const longo = gap('fazendo');
    expect(longo.lines).toBeGreaterThan(curto.lines);
    expect(Math.abs(curto.right)).toBeLessThan(1);
    expect(Math.abs(longo.right)).toBeLessThan(1);
    expect(curto.middle).toBeLessThan(3);
    expect(longo.middle).toBeLessThan(3);
    // o nome continua sendo o texto do título, com a contagem para o leitor de tela
    expect(columnName(column('afazer').querySelector('.etiqueta-nome')!)).toBe('Ok');
  });

  it('a seta põe a anotação no topo da coluna seguinte, em cima das que já estavam lá', async () => {
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    const seta = (id: string) => host.querySelector<HTMLButtonElement>(`[data-nota="${id}"] .acoes .avancar`)!;
    seta('nsync001').click();
    await settle();
    seta('nlogin01').click();
    await settle();
    expect(namesIn('fazendo')).toEqual(['nlogin01', 'nsync001']);
    expect(cardsIn(kanban.get(TRAB)!, 'fazendo')[0].note).toBe('nlogin01');
  });

  it('a busca e as tags (as etiquetas da pasta, como no mural) escondem as outras, e Limpar mostra todas', async () => {
    store.update({ ...store.get('nsync001')!, tags: ['Sincronização'] });
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    await openFilters();
    // sem seletor: as etiquetas depois do picote, como as do mural de anotações
    expect(host.querySelector('.pasta select')).toBeNull();
    const chips = () => [...host.querySelectorAll<HTMLButtonElement>('app-filter-card app-tag-chips .atalho')];
    expect(chips().map((b) => b.querySelector('.txt')!.textContent!.trim())).toEqual(['Correção', 'Sincronização']);
    expect(chips().map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false']);
    chips()[0].click();
    await settle();
    expect(namesIn('afazer')).toEqual(['nlogin01']);
    expect(chips()[0].getAttribute('aria-pressed')).toBe('true');
    expect(host.querySelector('.achados')?.textContent).toContain('Mostrando 1 de 2');
    // ligadas várias, vale qualquer uma delas
    chips()[1].click();
    await settle();
    expect(namesIn('afazer')).toEqual(['nlogin01', 'nsync001']);
    chips()[0].click();
    await settle();
    expect(namesIn('afazer')).toEqual(['nsync001']);
    // a busca conta em quantas cada tag ainda está
    host.querySelector<HTMLButtonElement>('.achados .tinta-link')!.click();
    await settle();
    expect(namesIn('afazer')).toEqual(['nlogin01', 'nsync001']);
    expect(chips().every((b) => b.getAttribute('aria-pressed') === 'false')).toBeTrue();
  });

  it('o assunto: abre a linha da data na ficha; o da ficha dos filtros (antes das tags) esconde os outros, e a nova nasce no escolhido', async () => {
    store.update({ ...store.get('nlogin01')!, subject: 'Site' });
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    await openFilters();
    const kicker = column('afazer').querySelector('[data-nota="nlogin01"] .assunto')!;
    expect(kicker.textContent!.replace('Pasta: ', '').trim()).toBe('Site');
    expect(column('afazer').querySelector('[data-nota="nsync001"] .assunto')).toBeNull();
    const radios = () => [...host.querySelectorAll<HTMLInputElement>('app-filter-card .recorte input')];
    const labels = () => [...host.querySelectorAll('app-filter-card .recorte')].map((l) => l.textContent!.replace(/\s+/g, ' ').trim());
    // os recortes da ficha dos filtros, como os do mural: Todos, de A a Z, e "Sem assunto" no fim, com quantas cada um mostra
    expect(labels()).toEqual(['Todos', 'Site, 1', 'Sem pasta, 1']);
    expect(radios()[0].checked).toBeTrue();
    radios()[1].click();
    await settle();
    expect(namesIn('afazer')).toEqual(['nlogin01']);
    expect(radios()[1].checked).toBeTrue();
    // o escolhido vira adesivo na pasta, e o Filtrar conta 1
    expect(host.querySelector('app-filter-tags')!.textContent).toContain('Site');
    expect([...host.querySelectorAll('.pasta-controles button.tinta')].find((b) => b.textContent!.includes('Filtrar'))!.textContent).toContain('1');
    expect(host.querySelector('.achados')?.textContent).toContain('Mostrando 1 de 2');
    // a anotação nova pedida da coluna nasce no assunto ligado
    const spy = spyOn(TestBed.inject(Desk), 'newNoteIn');
    column('afazer').querySelector<HTMLButtonElement>('.adicionar-btn')!.click();
    await settle();
    [...column('afazer').querySelectorAll<HTMLButtonElement>('.adicionar-op')].find((b) => b.textContent!.includes('Nova nota'))!.click();
    await settle();
    expect(spy).toHaveBeenCalledWith('Trabalho', undefined, subjectFolderId('Trabalho', 'Site'));
    host.querySelector<HTMLButtonElement>('.achados .tinta-link')!.click();
    await settle();
    expect(namesIn('afazer')).toEqual(['nlogin01', 'nsync001']);
    expect(radios()[0].checked).toBeTrue();
    expect(host.querySelector('app-filter-tags')).toBeNull();
  });

  it('o quadro passa da pasta até as beiradas da tela: a primeira coluna na linha da pasta, o resto some num degradê, e a seta traz as escondidas', async () => {
    const frames = async (n = 3) => {
      for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(r));
      await settle();
    };
    const many = board();
    many.columns = Array.from({ length: 9 }, (_, i) => ({ id: `c${i}`, name: `Etapa ${i + 1}`, icon: 'circulo' as const, color: 'cinza' as const, finishes: false }));
    many.cards = [{ note: 'nlogin01', column: 'c0', importance: null }];
    kanban.state.set(state(many));
    await go(TRAB_URL);
    await frames();
    const q = host.querySelector<HTMLElement>('.quadro')!;
    const pasta = host.querySelector('.pasta')!.getBoundingClientRect();
    // mais largo que a pasta, de beirada a beirada da tela; a primeira coluna onde a pasta começa
    expect(q.getBoundingClientRect().width).toBeGreaterThan(pasta.width);
    expect(Math.abs(q.querySelector('.coluna')!.getBoundingClientRect().left - pasta.left)).toBeLessThan(3);
    // no começo: degradê só na direita, e a seta de lá diz quantas estão escondidas
    const veu = (lado: string) => host.querySelector(`.veu-${lado}`)!.classList;
    expect(veu('fim')).toContain('on');
    expect(veu('inicio')).not.toContain('on');
    expect(host.querySelector('.trilho-inicio')).toBeNull();
    const seta = host.querySelector<HTMLButtonElement>('.trilho-fim .seta-quadro')!;
    const escondidas = Number(seta.querySelector('.seta-n')!.textContent);
    expect(escondidas).toBeGreaterThan(0);
    expect(seta.getAttribute('aria-label')).toContain(`${escondidas} escondida`);
    // a seta traz a primeira coluna que não estava inteira para a linha da pasta
    const primeiraCortada = [...q.querySelectorAll<HTMLElement>('.coluna')].length - escondidas;
    q.style.scrollBehavior = 'auto';
    spyOn(q, 'scrollTo').and.callFake(((o: ScrollToOptions) => (q.scrollLeft = o.left!)) as typeof q.scrollTo);
    seta.click();
    await frames();
    const alvo = q.querySelectorAll<HTMLElement>('.coluna')[primeiraCortada];
    expect(q.scrollLeft).toBeGreaterThan(0);
    expect(alvo.getBoundingClientRect().left).toBeGreaterThanOrEqual(pasta.left - 2);
    // rolado: o degradê e a seta da esquerda aparecem
    expect(veu('inicio')).toContain('on');
    expect(host.querySelector('.trilho-inicio .seta-quadro')).not.toBeNull();
    // no fim, a beirada da direita volta a ser nítida e a seta dela sai
    q.scrollLeft = q.scrollWidth;
    q.dispatchEvent(new Event('scroll'));
    await frames();
    expect(veu('fim')).not.toContain('on');
    expect(host.querySelector('.trilho-fim')).toBeNull();
  });

  it('o degradê é a parede do site por cima das beiradas, e não uma máscara no quadro que rola', async () => {
    const many = board();
    many.columns = Array.from({ length: 9 }, (_, i) => ({ id: `c${i}`, name: `Etapa ${i + 1}`, icon: 'circulo' as const, color: 'cinza' as const, finishes: false }));
    kanban.state.set(state(many));
    await go(TRAB_URL);
    for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
    await settle();
    const q = host.querySelector<HTMLElement>('.quadro')!;
    expect(getComputedStyle(q).maskImage).toBe('none');
    // a rolagem de lado numa camada própria: desliza o que já está desenhado, sem redesenhar as fichas
    expect(getComputedStyle(q).willChange).toBe('scroll-position');
    // a de eucatex (a de sempre) é o fundo da página: a do véu começa no alto da página, na largura dela
    const paredes = [...host.querySelectorAll<HTMLElement>('.veu .veu-parede')];
    expect(paredes.length).toBe(2);
    for (const p of paredes) {
      expect(p.querySelector('[data-parede]')!.getAttribute('data-parede')).toBe('eucatex');
      expect(p.classList).toContain('na-pagina');
      const r = p.getBoundingClientRect();
      expect(Math.abs(r.top + scrollY)).toBeLessThan(2);
      expect(Math.abs(r.width - document.documentElement.clientWidth)).toBeLessThan(2);
    }
    // por cima das colunas, sem pegar o mouse
    expect(getComputedStyle(host.querySelector('.veu')!).pointerEvents).toBe('none');
    // as outras paredes ficam presas na tela, como a do site
    TestBed.inject(ProfileStore).update((p) => ({ ...p, page: 'planta' }));
    await settle();
    for (const p of host.querySelectorAll<HTMLElement>('.veu .veu-parede')) {
      expect(p.classList).not.toContain('na-pagina');
      expect(getComputedStyle(p).position).toBe('fixed');
    }
  });

  it('o quadro que rola de lado não mostra a barra de rolagem (nem guarda o lugar dela)', async () => {
    const many = board();
    many.columns = Array.from({ length: 9 }, (_, i) => ({ id: `c${i}`, name: `Etapa ${i + 1}`, icon: 'circulo' as const, color: 'cinza' as const, finishes: false }));
    kanban.state.set(state(many));
    await go(TRAB_URL);
    for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
    await settle();
    const q = host.querySelector<HTMLElement>('.quadro')!;
    expect(q.scrollWidth).toBeGreaterThan(q.clientWidth);
    expect(getComputedStyle(q).scrollbarWidth).toBe('none');
    expect(q.offsetHeight - q.clientHeight).toBe(0);
  });

  it('com poucas colunas, o quadro cabe: nem degradê nem seta', async () => {
    const one = board();
    one.columns = one.columns.slice(0, 1);
    one.cards = one.cards.filter((c) => c.column === 'afazer');
    kanban.state.set(state(one));
    await go(TRAB_URL);
    for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
    await settle();
    expect(host.querySelector('.veu-inicio')!.classList).not.toContain('on');
    expect(host.querySelector('.veu-fim')!.classList).not.toContain('on');
    expect(host.querySelector('.seta-quadro')).toBeNull();
  });

  it('o clique direito numa tag do filtro esconde as anotações dela (riscada, com quantas tira); um clique mostra de novo', async () => {
    store.update({ ...store.get('nsync001')!, tags: ['Sincronização'] });
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    await openFilters();
    const chips = () => [...host.querySelectorAll<HTMLButtonElement>('app-filter-card app-tag-chips .atalho')];
    const chip = (label: string) => chips().find((b) => b.querySelector('.txt')!.textContent!.trim() === label)!;
    // ligada e depois escondida: sai das ligadas
    chip('Correção').click();
    await settle();
    const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    chip('Correção').dispatchEvent(menu);
    await settle();
    expect(menu.defaultPrevented).toBeTrue();
    expect(namesIn('afazer')).toEqual(['nsync001']);
    expect(chip('Correção').classList).toContain('fora');
    expect(chip('Correção').getAttribute('aria-pressed')).toBe('false');
    expect(chip('Correção').textContent).toContain('escondida');
    expect(chip('Correção').querySelector('.n')!.textContent).toBe('1');
    expect(host.querySelector('.achados')?.textContent).toContain('Mostrando 1 de 2');
    chip('Correção').click();
    await settle();
    expect(namesIn('afazer')).toEqual(['nlogin01', 'nsync001']);
    expect(chip('Correção').classList).not.toContain('fora');
    expect(host.querySelector('.achados')).toBeNull();
  });

  it('no dedo, segurar a tag meio segundo esconde (e o toque que sobe não liga a tag); um toque comum liga', async () => {
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    await openFilters();
    const chip = () => host.querySelector<HTMLButtonElement>('app-filter-card .atalho')!;
    const touch = (type: string) => chip().dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch', clientX: 10, clientY: 10 }));
    touch('pointerdown');
    await new Promise((r) => setTimeout(r, 560));
    // o menu do navegador que vem do segurar não esconde de novo
    chip().dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    touch('pointerup');
    chip().click();
    await settle();
    expect(chip().classList).toContain('fora');
    expect(namesIn('afazer')).toEqual(['nsync001']);
    // um toque comum (sem segurar) na riscada mostra de novo
    touch('pointerdown');
    touch('pointerup');
    chip().click();
    await settle();
    expect(chip().classList).not.toContain('fora');
    expect(chip().getAttribute('aria-pressed')).toBe('false');
  });

  it('a tag com o filtro padrão Excluído (na categoria do quadro) começa riscada, e Limpar mostra todas', async () => {
    TestBed.inject(Settings).setTagHidden('Correção', 'Trabalho', true);
    // em outra categoria, a mesma tag não esconde nada
    TestBed.inject(Settings).setTagHidden('Sincronização', 'Estudos', true);
    store.update({ ...store.get('nsync001')!, tags: ['Sincronização'] });
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    await openFilters();
    expect(namesIn('afazer')).toEqual(['nsync001']);
    const fora = [...host.querySelectorAll('app-filter-card .atalho.fora .txt')].map((t) => t.textContent!.trim());
    expect(fora).toEqual(['Correção']);
    host.querySelector<HTMLButtonElement>('.achados .tinta-link')!.click();
    await settle();
    expect(namesIn('afazer')).toEqual(['nlogin01', 'nsync001']);
    expect(host.querySelector('app-filter-card .atalho.fora')).toBeNull();
  });

  it('o card padrão da coluna: ligar veste as anotações dela (na cor da etiqueta), o estojo monta o card, e a Nova nota já nasce vestida', async () => {
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    column('fazendo').querySelector<HTMLButtonElement>('.etiqueta-btn')!.click();
    await settle();
    const sheet = () => host.querySelector('app-kanban-column-sheet')!;
    const sw = [...sheet().querySelectorAll<HTMLButtonElement>('.interruptor')].find((b) => b.getAttribute('aria-labelledby') === 'ca-card')!;
    expect(sw.getAttribute('aria-checked')).toBe('false');
    expect(sheet().querySelector('.padrao')).toBeNull();
    // mover para lá veste depois de ligar
    sw.click();
    await settle();
    expect(sw.getAttribute('aria-checked')).toBe('true');
    expect(kanban.get(TRAB)!.columns[1].look).toEqual({ stock: 'amarelo' });
    expect(sheet().querySelector('.padrao app-review-card')).not.toBeNull();
    // a prévia é um pedaço do feltro da coluna, costurado na cor dela e reto (não a tira parda de antes)
    const feltro = (el: HTMLElement) => {
      expect(el.getAttribute('data-cor')).toBe('amarelo');
      expect(getComputedStyle(el).backgroundColor).toBe(getComputedStyle(column('fazendo')).backgroundColor);
      expect(getComputedStyle(el, '::after').borderTopColor).toBe(getComputedStyle(column('fazendo'), '::after').borderTopColor);
      expect(getComputedStyle(el).rotate).toBe('none');
    };
    feltro(sheet().querySelector<HTMLElement>('.padrao-previa')!);
    host.querySelector(`[data-nota="nlogin01"] .hit`)!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true, bubbles: true }));
    await settle();
    expect(store.get('nlogin01')!.stock).toBe('amarelo');
    // o estojo: a folha Card padrão, por cima, com a ficha de prévia; Usar este card guarda e veste
    sheet().querySelector<HTMLButtonElement>('.padrao .montar')!.click();
    await settle();
    await new Promise((r) => setTimeout(r, 50));
    await settle();
    const tpl = host.querySelector('app-kanban-template-sheet')!;
    expect(tpl.querySelector('dialog[open] h2')!.textContent).toContain('Card padrão');
    expect(tpl.querySelector('.previa app-review-card')).not.toBeNull();
    feltro(tpl.querySelector<HTMLElement>('.previa .feltro')!);
    // a janela da mão limpa (o dono, 15/dez: "completamente quebrado"), e o estojo na tinta do papel dela
    for (let i = 0; i < 40 && !tpl.querySelector('.estojo .aba'); i++) await new Promise((r) => setTimeout(r, 25));
    expectCardPadraoLimpo(tpl as HTMLElement);
    const shut = nextClose(tpl.querySelector('dialog')!);
    [...tpl.querySelectorAll<HTMLButtonElement>('.pe button')].find((b) => b.textContent!.includes('Usar este card'))!.click();
    await shut;
    await settle();
    expect(host.querySelector('app-kanban-template-sheet')).toBeNull();
    expect(kanban.get(TRAB)!.columns[1].dresses).toBeTrue();
    // a Nova nota da coluna abre o editor já com o card
    const desk = TestBed.inject(Desk);
    const spy = spyOn(desk, 'newNoteIn');
    column('fazendo').querySelector<HTMLButtonElement>('.adicionar-btn')!.click();
    await settle();
    [...column('fazendo').querySelectorAll<HTMLButtonElement>('.adicionar-op')].find((b) => b.textContent!.includes('Nova nota'))!.click();
    expect(spy).toHaveBeenCalledWith('Trabalho', kanban.get(TRAB)!.columns[1].look);
    // desligar: as que estão lá continuam vestidas (o visual já é delas)
    sw.click();
    await settle();
    expect(store.get('nlogin01')!.stock).toBe('amarelo');
  });

  it('as saídas do Adicionar são a etiqueta de papel: sem contorno de tinta, com o meio-corte tracejado por dentro', async () => {
    await go(`/anotacoes/kanban/${EST}`);
    column(kanban.boardFor('Estudos').columns[1].id).querySelector<HTMLButtonElement>('.adicionar-btn')!.click();
    await settle();
    const op = host.querySelector<HTMLButtonElement>('.adicionar-op')!;
    const look = getComputedStyle(op);
    // colada rente: só sombra para fora, nada de contorno de tinta por dentro
    expect(look.boxShadow).not.toContain('inset');
    expect(look.backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
    const corte = getComputedStyle(op, '::after');
    expect(corte.borderTopStyle).toBe('dashed');
    expect(corte.pointerEvents).toBe('none');
    // desligada, sobra só o corte: sem papel nem sombra (sem a transição, para ler o fim dela)
    op.style.transition = 'none';
    op.disabled = true;
    expect(getComputedStyle(op).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(op).boxShadow).toBe('none');
    expect(getComputedStyle(op, '::after').borderTopStyle).toBe('dashed');
  });

  it('Adicionar nota abre as duas saídas, e Nova coluna (só na pasta, sem a vaga tracejada no fim do quadro) cria uma no fim, com os ajustes abertos (e guarda o quadro)', async () => {
    await go(`/anotacoes/kanban/${EST}`);
    column(kanban.boardFor('Estudos').columns[1].id).querySelector<HTMLButtonElement>('.adicionar-btn')!.click();
    await settle();
    expect([...host.querySelectorAll('.adicionar-op')].map((b) => b.textContent!.trim())).toEqual(['Buscar nota', 'Nova nota']);
    expect([...host.querySelectorAll('.quadro button')].some((x) => x.textContent!.includes('Nova coluna'))).toBeFalse();
    const nova = [...host.querySelectorAll<HTMLButtonElement>('.pasta button')].filter((x) => x.textContent!.includes('Nova coluna'));
    expect(nova.length).toBe(1);
    nova[0].click();
    await settle();
    const b = kanban.get(EST)!;
    expect(kanban.boards().map((x) => x.id)).toEqual([EST]);
    expect(b.columns.length).toBe(4);
    expect(b.columns[3].name).toBe('Nova coluna');
    expect(host.querySelector('app-kanban-column-sheet dialog[open]')).not.toBeNull();
  });
  it('Ctrl+clique marca as anotações do quadro, sem abrir nem arrastar; Ctrl+C copia na ordem; Esc desmarca', async () => {
    const copied: string[] = [];
    spyOn(navigator.clipboard, 'writeText').and.callFake(async (t: string) => void copied.push(t));
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    const card = (id: string) => host.querySelector<HTMLElement>(`.lugar[data-nota="${id}"]`)!;
    const ctrlClick = (el: HTMLElement) => {
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, ctrlKey: true, button: 0, isPrimary: true }));
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true, button: 0 }));
    };
    const marked = () => [...host.querySelectorAll('[data-marcada]')].map((e) => e.getAttribute('data-nota') + '#' + (e as HTMLElement).style.getPropertyValue('--marca-n'));
    ctrlClick(card('nsync001').querySelector<HTMLElement>('.hit')!);
    ctrlClick(card('nlogin01').querySelector<HTMLElement>('.hit')!);
    await settle();
    expect(marked()).toEqual(['nlogin01#2', 'nsync001#1']);
    // nem a leitura abriu, nem o arrastar começou
    expect(document.querySelector('dialog[open]')).toBeNull();
    expect(host.querySelector('.quadro')!.classList).not.toContain('arrastando');
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', ctrlKey: true, bubbles: true, cancelable: true }));
    await settle();
    expect(copied).toEqual(['1.\nTÍTULO: Sincronizar quadros\nDESCRIÇÃO:\n\n2.\nTÍTULO: Corrigir o login\nDESCRIÇÃO: - [ ] Ver Sincronizar quadros']);
    // "Só os títulos" redesenha as fichas: as marcas continuam
    host.querySelector<HTMLElement>('button[aria-label="Só os títulos"]')!.click();
    await settle();
    expect(host.querySelector('.quadro')!.classList).toContain('denso');
    expect(marked()).toEqual(['nlogin01#2', 'nsync001#1']);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await settle();
    expect(marked()).toEqual([]);
  });

  it('um toque comum no vão do quadro desmarca; fora dele (a tira, o topo) não', async () => {
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    const li = host.querySelector<HTMLElement>('.lugar[data-nota="nlogin01"] .hit')!;
    li.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, ctrlKey: true, button: 0 }));
    li.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true, button: 0 }));
    await settle();
    expect(host.querySelectorAll('[data-marcada]').length).toBe(1);
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
    await settle();
    expect(host.querySelectorAll('[data-marcada]').length).toBe(1);
    host.querySelector('.quadro')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
    await settle();
    expect(host.querySelectorAll('[data-marcada]').length).toBe(0);
  });

  it('o botão direito numa ficha abre o menu dela, com o que o quadro faz (levar para a coluna seguinte, os ajustes no quadro)', async () => {
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    await scrollSettled();
    const hit = host.querySelector<HTMLElement>('.lugar[data-nota="nlogin01"] .hit')!;
    const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 30, clientY: 30 });
    hit.dispatchEvent(e);
    await settle();
    expect(e.defaultPrevented).toBeTrue();
    const menu = host.querySelector<HTMLElement>('.menu-contexto')!;
    expect(menu.matches(':popover-open')).toBeTrue();
    const labels = [...menu.querySelectorAll('.escolha .nome')].map((x) => x.textContent!.trim());
    expect(labels).toContain('Levar para Fazendo');
    expect(labels).toContain('Ajustes no quadro');
    expect(labels).not.toContain('Fixar no topo');
    [...menu.querySelectorAll<HTMLButtonElement>('.escolha')].find((b) => b.textContent!.includes('Levar para'))!.click();
    await settle();
    expect(kanban.boards()[0].cards.find((c) => c.note === 'nlogin01')!.column).toBe('fazendo');
  });

  describe('menu da coluna', () => {
    const columnMenu = () => host.querySelector<HTMLElement>('app-kanban-page > app-context-menu .menu-contexto')!;
    const labels = () => [...columnMenu().querySelectorAll('.escolha .nome')].map((x) => x.textContent!.trim());
    const option = (label: string) => [...columnMenu().querySelectorAll<HTMLButtonElement>('.escolha')].find((b) => b.textContent!.trim() === label)!;
    const rightClick = async (target: Element) => {
      const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 30, clientY: 30 });
      target.dispatchEvent(e);
      await settle();
      return e;
    };

    beforeEach(async () => {
      kanban.state.set(state(board()));
      await go(TRAB_URL);
      await scrollSettled();
    });

    it('o botão direito na etiqueta abre o menu da coluna: pôr uma anotação, os ajustes, a posição e tirar', async () => {
      const e = await rightClick(column('fazendo').querySelector('.etiqueta-nome')!);
      expect(e.defaultPrevented).toBeTrue();
      expect(columnMenu().matches(':popover-open')).toBeTrue();
      expect(columnMenu().querySelector('.legenda')!.textContent).toContain('Fazendo');
      expect(labels()).toEqual(['Nova nota', 'Buscar nota', 'Ajustes da coluna', 'Mover para a esquerda', 'Mover para a direita', 'Tirar a coluna']);
      // nas pontas, só o lado que dá
      await rightClick(column('afazer').querySelector('.etiqueta')!);
      expect(labels()).not.toContain('Mover para a esquerda');
      expect(labels()).toContain('Mover para a direita');
    });

    it('numa anotação abre o menu dela, não o da coluna; no vão da coluna e no pé, o da coluna', async () => {
      await rightClick(host.querySelector('.lugar[data-nota="nlogin01"] .hit')!);
      expect(columnMenu().matches(':popover-open')).toBeFalse();
      expect(host.querySelector<HTMLElement>('app-note-menu .menu-contexto')!.matches(':popover-open')).toBeTrue();
      await rightClick(column('feito').querySelector('.adicionar-btn')!);
      expect(columnMenu().matches(':popover-open')).toBeTrue();
      // um menu de cada vez
      expect(host.querySelector<HTMLElement>('app-note-menu .menu-contexto')!.matches(':popover-open')).toBeFalse();
      expect(columnMenu().querySelector('.legenda')!.textContent).toContain('Feito');
    });

    it('a posição muda na hora; os ajustes abrem a folha da coluna; Nova nota abre o editor nela', async () => {
      await rightClick(column('afazer').querySelector('.etiqueta')!);
      option('Mover para a direita').click();
      await settle();
      expect(kanban.boards()[0].columns.map((c) => c.id)).toEqual(['fazendo', 'afazer', 'feito']);
      await rightClick(column('feito').querySelector('.etiqueta')!);
      option('Ajustes da coluna').click();
      await settle();
      expect(document.querySelector('app-kanban-column-sheet dialog[open]')).not.toBeNull();
      document.querySelector<HTMLDialogElement>('app-kanban-column-sheet dialog')!.close();
      await settle();
      const newNote = spyOn(TestBed.inject(Desk), 'newNoteIn');
      await rightClick(column('feito').querySelector('.etiqueta')!);
      option('Nova nota').click();
      expect(newNote).toHaveBeenCalled();
      expect(kanban.pending()).toEqual({ board: TRAB, column: 'feito' });
    });

    it('tirar a coluna faz a pergunta da folha e leva as anotações para a vizinha, com Desfazer', async () => {
      const ask = spyOn(TestBed.inject(Confirm), 'ask').and.resolveTo(true);
      await rightClick(column('afazer').querySelector('.etiqueta')!);
      option('Tirar a coluna').click();
      for (let i = 0; i < 10 && kanban.boards()[0].columns.length === 3; i++) await settle();
      expect(ask.calls.mostRecent().args[0].title).toBe('Tirar a coluna A fazer?');
      expect(ask.calls.mostRecent().args[0].text).toContain('As 2 anotações dela vão para Fazendo');
      expect(kanban.boards()[0].columns.map((c) => c.id)).toEqual(['fazendo', 'feito']);
      expect(kanban.boards()[0].cards.find((c) => c.note === 'nlogin01')!.column).toBe('fazendo');
      TestBed.inject(Toasts).current()!.action!.run();
      expect(kanban.boards()[0].columns.map((c) => c.id)).toEqual(['afazer', 'fazendo', 'feito']);
    });
  });

  describe('menu da aba do quadro', () => {
    const tabMenu = () => [...host.querySelectorAll<HTMLElement>('app-kanban-page > app-context-menu .menu-contexto')][1];
    const labels = () => [...tabMenu().querySelectorAll('.escolha .nome')].map((x) => x.textContent!.trim());
    const option = (label: string) => [...tabMenu().querySelectorAll<HTMLButtonElement>('.escolha')].find((b) => b.querySelector('.nome')!.textContent!.trim() === label)!;
    const rightClick = async (target: Element) => {
      const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 30, clientY: 30 });
      target.dispatchEvent(e);
      await settle();
      return e;
    };

    beforeEach(async () => {
      // no site, o Kanban é das anotações (o mural delas guarda a aba e sabe quais grupos têm o que mostrar)
      TestBed.inject(Mural).kind.set('anotacoes');
      kanban.state.set(state(board()));
      await go(TRAB_URL);
    });

    it('a aba (um link) troca o menu do navegador pelo do grupo: abrir numa aba nova, o mural, os ajustes e esconder', async () => {
      const tab = host.querySelector<HTMLAnchorElement>(`.abas-quadros .aba[data-quadro="${TRAB}"]`)!;
      const e = await rightClick(tab);
      expect(e.defaultPrevented).toBeTrue();
      expect(tabMenu().matches(':popover-open')).toBeTrue();
      expect(tabMenu().querySelector('.legenda')!.textContent).toContain('Trabalho');
      // as anotações de Trabalho estão só no Kanban: o mural não tem o grupo para mostrar
      expect(labels()).toEqual(['Abrir em outra aba', 'Ajustes do grupo', 'Esconder no Mais']);
      // abrir sozinho, como no menu do baralho
      expect(tabMenu().querySelectorAll('.leva').length).toBe(2);
      const open = spyOn(window, 'open');
      option('Abrir em outra aba').click();
      expect(open).toHaveBeenCalledWith(tab.href, '_blank', 'noopener');
    });

    it('Ver no mural (o grupo com anotações no mural) abre o mural já nele', async () => {
      // sem esconder os vazios, o mural abre qualquer grupo (com eles escondidos, depende do que o mural mostra)
      TestBed.inject(Settings).setNotesConfig({ hideEmpty: false });
      await settle();
      TestBed.inject(WallView).setNoteTab('c:trabalho');
      const nav = spyOn(router, 'navigateByUrl').and.resolveTo(true);
      await rightClick(host.querySelector(`.abas-quadros .aba[data-quadro="${EST}"]`)!);
      option('Ver no mural').click();
      expect(nav).toHaveBeenCalledWith('/anotacoes');
      expect(TestBed.inject(WallView).activeTab()).toBe('c:estudos');
    });

    it('Ajustes do grupo abre as configurações do mural no grupo da aba, com o quadro dela', async () => {
      await rightClick(host.querySelector(`.abas-quadros .aba[data-quadro="${TRAB}"]`)!);
      option('Ajustes do grupo').click();
      for (let i = 0; i < 40 && !document.querySelector('app-mural-config dialog[open]'); i++) await settle();
      const dialog = document.querySelector<HTMLDialogElement>('app-mural-config dialog')!;
      expect(dialog.open).toBeTrue();
      for (let i = 0; i < 10 && dialog.querySelector('.cat-abre[aria-expanded="true"]') === null; i++) await settle();
      expect(dialog.querySelector('.cat-abre[aria-expanded="true"]')!.getAttribute('data-cat')).toBe('trabalho');
      dialog.close();
      await settle();
    });

    it('a linha do "Mais" (o quadro vazio) tem o mesmo menu, com o endereço do quadro; deixar sempre no Mais; a lista fecha', async () => {
      // na tela (a página comprida dos testes anteriores: fora da tela, o foco que volta para o Mais rolaria a página, e o menu fecha)
      host.querySelector('.abas-quadros')!.scrollIntoView({ block: 'start' });
      host.querySelector<HTMLButtonElement>('.abas-quadros app-tab-more .gatilho')!.click();
      // a lista aberta (e a janela parada: um aviso de tamanho de um teste anterior fecharia o menu)
      for (let i = 0; i < 10 && !host.querySelector('.abas-quadros app-tab-more [popover]')!.matches(':popover-open'); i++) await settle();
      await new Promise((r) => setTimeout(r, 150));
      const row = host.querySelector<HTMLElement>(`.abas-quadros app-tab-more .opcao[data-k="${EST}"]`)!;
      expect(row).not.toBeNull();
      await rightClick(row);
      expect(tabMenu().matches(':popover-open')).withContext('o menu abriu na linha do Mais').toBeTrue();
      expect(tabMenu().querySelector('.legenda')!.textContent).toContain('Estudos');
      expect(labels()[0]).toBe('Abrir em outra aba');
      expect(labels().slice(-2)).toEqual(['Ajustes do grupo', 'Deixar sempre no Mais']);
      expect(host.querySelector('.abas-quadros app-tab-more [popover]')!.matches(':popover-open')).toBeFalse();
      const open = spyOn(window, 'open');
      option('Abrir em outra aba').click();
      expect(open.calls.mostRecent().args[0]).toMatch(new RegExp(`/anotacoes/kanban/${EST}$`));
    });
  });

  it('os "Ajustes no quadro" do menu abrem o editor da anotação, na aba Kanban', async () => {
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    await scrollSettled();
    const edit = spyOn(TestBed.inject(Desk), 'editReview');
    host.querySelector<HTMLElement>('.lugar[data-nota="nsync001"] .hit')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 30, clientY: 30 }));
    await settle();
    const menu = host.querySelector<HTMLElement>('.menu-contexto')!;
    [...menu.querySelectorAll<HTMLButtonElement>('.escolha')].find((b) => b.textContent!.includes('Ajustes no quadro'))!.click();
    await settle();
    expect(edit).toHaveBeenCalledOnceWith('nsync001', 'kanban');
  });

  it('no toque, segurar e soltar sem arrastar abre o menu (e nada se move); segurar e arrastar continua arrastando', async () => {
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    const li = host.querySelector<HTMLElement>('.lugar[data-nota="nlogin01"]')!;
    // no meio da ficha, à vista e longe das beiradas da tela (perto delas, ou fora da tela, segurar rola o
    // quadro e a página, e a ficha que sai do lugar fecha o menu)
    li.scrollIntoView({ block: 'center', inline: 'center' });
    await settle();
    const c = li.getBoundingClientRect();
    const opts = (dx: number) => ({ bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: true, pointerId: 3, button: 0, clientX: c.left + c.width / 2 + dx, clientY: c.top + c.height / 2 });
    li.querySelector<HTMLElement>('.hit')!.dispatchEvent(new PointerEvent('pointerdown', opts(0)));
    await new Promise((r) => setTimeout(r, 560));
    window.dispatchEvent(new PointerEvent('pointerup', opts(2)));
    await settle();
    expect(host.querySelector<HTMLElement>('.menu-contexto')!.matches(':popover-open')).toBeTrue();
    expect(namesIn('afazer')).toEqual(['nlogin01', 'nsync001']);
    expect(document.documentElement.classList).not.toContain('kanban-arrastando');
  });

  it('no toque, arrastar para longe e voltar ao mesmo lugar não abre o menu (foi um arrastar)', async () => {
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    const li = host.querySelector<HTMLElement>('.lugar[data-nota="nlogin01"]')!;
    const opts = (x: number) => ({ bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: true, pointerId: 4, button: 0, clientX: x, clientY: 40 });
    li.querySelector<HTMLElement>('.hit')!.dispatchEvent(new PointerEvent('pointerdown', opts(40)));
    await new Promise((r) => setTimeout(r, 320));
    window.dispatchEvent(new PointerEvent('pointermove', opts(200)));
    window.dispatchEvent(new PointerEvent('pointermove', opts(41)));
    await new Promise((r) => setTimeout(r, 250));
    window.dispatchEvent(new PointerEvent('pointerup', opts(41)));
    await settle();
    expect(host.querySelector<HTMLElement>('.menu-contexto')!.matches(':popover-open')).toBeFalse();
  });
  it('arrastar uma das marcadas leva todas juntas, na ordem do quadro, e elas continuam marcadas', async () => {
    store.update({ ...store.get('nprova01')!, category: 'Trabalho' });
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    const card = (id: string) => host.querySelector<HTMLElement>(`.lugar[data-nota="${id}"]`)!;
    const ctrlClick = (el: HTMLElement) => {
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, ctrlKey: true, button: 0, isPrimary: true }));
      el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, ctrlKey: true, button: 0, isPrimary: true }));
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true, button: 0 }));
    };
    ctrlClick(card('nprova01').querySelector<HTMLElement>('.hit')!);
    ctrlClick(card('nlogin01').querySelector<HTMLElement>('.hit')!);
    await settle();
    expect(host.querySelectorAll('[data-marcada]').length).toBe(2);
    // aperta (sem o Ctrl) a de baixo e leva até Feito
    const grab = card('nprova01').querySelector<HTMLElement>('.hit')!;
    const r = grab.getBoundingClientRect();
    const at = (x: number, y: number) => ({ bubbles: true, cancelable: true, button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse', clientX: x, clientY: y });
    grab.dispatchEvent(new PointerEvent('pointerdown', at(r.left + 20, r.top + 10)));
    window.dispatchEvent(new PointerEvent('pointermove', at(r.left + 40, r.top + 30)));
    await settle();
    // as duas saíram das colunas: no lugar, uma vaga só, e a pilha segue o ponteiro com o 2
    expect(host.querySelectorAll('.lugar.vaga').length).toBe(1);
    expect(host.querySelector('.kanban-fantasma.pilha .pilha-n')?.textContent).toBe('2');
    const feito = column('feito').getBoundingClientRect();
    window.dispatchEvent(new PointerEvent('pointermove', at(feito.left + feito.width / 2, feito.top + 80)));
    await settle();
    window.dispatchEvent(new PointerEvent('pointerup', at(feito.left + feito.width / 2, feito.top + 80)));
    grab.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    await settle();
    expect(namesIn('feito')).toEqual(['nlogin01', 'nprova01']);
    expect(isDone(store.get('nlogin01')!)).toBeTrue();
    expect(isDone(store.get('nprova01')!)).toBeTrue();
    expect(host.querySelector('.kanban-fantasma')).toBeNull();
    expect([...host.querySelectorAll('[data-marcada]')].map((e) => e.getAttribute('data-nota'))).toEqual(['nlogin01', 'nprova01']);
    // marcando, um clique comum numa delas desmarca só ela (sem abrir a anotação)
    const plain = card('nlogin01').querySelector<HTMLElement>('.hit')!;
    plain.dispatchEvent(new PointerEvent('pointerdown', at(0, 0)));
    window.dispatchEvent(new PointerEvent('pointerup', at(0, 0)));
    plain.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    await settle();
    expect([...host.querySelectorAll('[data-marcada]')].map((e) => e.getAttribute('data-nota'))).toEqual(['nprova01']);
  });

  describe('ordem da coluna', () => {
    /** A fazer com três anotações à mão: login (crítico), sync (sem importância), alfa (crítico). */
    function sortable(): KanbanBoard {
      const b = board();
      return {
        ...b,
        cards: [
          { note: 'nlogin01', column: 'afazer', importance: 'critico' },
          { note: 'nsync001', column: 'afazer', importance: null },
          { note: 'nalfa001', column: 'afazer', importance: 'critico' },
          { note: 'nmeio001', column: 'fazendo', importance: 'critico' },
        ],
      };
    }
    beforeEach(() => {
      store.reviews.update((list) => [...list, note('nalfa001', 'Alfa', { category: 'Trabalho' }), note('nmeio001', 'Meio', { category: 'Trabalho' })]);
    });
    async function openSheet(col: string): Promise<HTMLElement> {
      column(col).querySelector<HTMLButtonElement>('.etiqueta-btn')!.click();
      await settle();
      return host.querySelector<HTMLElement>('app-kanban-column-sheet')!;
    }
    /** Escolhe o critério `text` no nível `level` (0: a ordem, 1: o desempate). */
    async function pick(sheet: HTMLElement, level: number, text: string): Promise<void> {
      const label = [...sheet.querySelectorAll('.nivel')[level].querySelectorAll<HTMLElement>('.ordem-op')].find((l) => l.textContent!.trim() === text)!;
      label.querySelector('input')!.click();
      await settle();
    }

    it('nos ajustes da coluna: por importância e, no empate, por título; o cabeçalho e a frase dizem; À mão devolve a ordem de antes', async () => {
      kanban.state.set(state(sortable()));
      await go(TRAB_URL);
      expect(namesIn('afazer')).toEqual(['nlogin01', 'nsync001', 'nalfa001']);
      expect(column('afazer').querySelector('.etiqueta-ordem')).toBeNull();
      const sheet = await openSheet('afazer');
      expect(sheet.querySelector('.ordem-frase')!.textContent).toContain('Na ordem em que você arrastar');
      // à mão, o desempate nem aparece
      expect(sheet.querySelectorAll('.nivel').length).toBe(1);

      await pick(sheet, 0, 'Importância');
      expect(namesIn('afazer')).toEqual(['nlogin01', 'nalfa001', 'nsync001']);
      expect(column('afazer').querySelector('.etiqueta-ordem')!.textContent!.trim()).toBe('Por importância');
      expect([...sheet.querySelectorAll('.segmento .seg-nome')].map((s) => s.textContent!.trim())).toEqual(['Crítico primeiro', 'Baixíssimo primeiro']);
      // o desempate não oferece o critério da ordem
      expect([...sheet.querySelectorAll('.nivel')[1].querySelectorAll('.ordem-op')].map((l) => l.textContent!.trim())).toEqual([
        'Nenhum',
        'Criação',
        'Alteração',
        'Título',
        'Tag',
        'Tarefas',
      ]);

      await pick(sheet, 1, 'Título');
      expect(namesIn('afazer')).toEqual(['nalfa001', 'nlogin01', 'nsync001']);
      expect(column('afazer').querySelector('.etiqueta-ordem')!.textContent!.trim()).toBe('Por importância e título');
      expect(sheet.querySelector('.ordem-frase')!.textContent).toContain('No empate, por título, de A a Z.');
      expect(kanban.get(TRAB)!.columns[0].sort).toEqual([{ by: 'importancia' }, { by: 'titulo' }]);
      // a ordem à mão continua guardada
      expect(cardsIn(kanban.get(TRAB)!, 'afazer').map((c) => c.note)).toEqual(['nlogin01', 'nsync001', 'nalfa001']);

      // o título vira a ordem: os dois trocam de lugar
      await pick(sheet, 0, 'Título');
      expect(kanban.get(TRAB)!.columns[0].sort).toEqual([{ by: 'titulo' }, { by: 'importancia' }]);
      const sentido = sheet.querySelectorAll<HTMLInputElement>('input[name="ca-sentido-1"]');
      sentido[1].click();
      await settle();
      expect(namesIn('afazer')).toEqual(['nsync001', 'nlogin01', 'nalfa001']);
      expect(kanban.get(TRAB)!.columns[0].sort).toEqual([{ by: 'titulo', reverse: true }, { by: 'importancia' }]);

      await pick(sheet, 0, 'À mão');
      expect(namesIn('afazer')).toEqual(['nlogin01', 'nsync001', 'nalfa001']);
      expect('sort' in kanban.get(TRAB)!.columns[0]).toBeFalse();
      expect(column('afazer').querySelector('.etiqueta-ordem')).toBeNull();
    });

    it('"Usar esta ordem nas outras colunas" leva a ordem a todas (com Desfazer) e some quando todas já estão nela', async () => {
      kanban.state.set(state(sortable()));
      await go(TRAB_URL);
      const sheet = await openSheet('afazer');
      expect(sheet.querySelector('.ordem-todas')).toBeNull();
      await pick(sheet, 0, 'Tag');
      const all = sheet.querySelector<HTMLButtonElement>('.ordem-todas button')!;
      expect(all.textContent!.trim()).toBe('Usar esta ordem nas outras colunas');
      all.click();
      await settle();
      expect(kanban.get(TRAB)!.columns.map((c) => c.sort)).toEqual([[{ by: 'tag' }], [{ by: 'tag' }], [{ by: 'tag' }]]);
      expect(sheet.querySelector('.ordem-todas')).toBeNull();
      expect(column('feito').querySelector('.etiqueta-ordem')!.textContent!.trim()).toBe('Por tag');
    });

    it('Shift e as setas numa coluna em ordem só trocam com a empatada; sem empate, dizem por que ficam', async () => {
      const b = sortable();
      kanban.state.set(state({ ...b, columns: b.columns.map((c) => (c.id === 'afazer' ? { ...c, sort: [{ by: 'importancia' }] } : c)) }));
      await go(TRAB_URL);
      expect(namesIn('afazer')).toEqual(['nlogin01', 'nalfa001', 'nsync001']);
      const press = (id: string, key: string) => {
        host.querySelector(`[data-nota="${id}"] .hit`)!.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey: true, bubbles: true }));
      };
      press('nsync001', 'ArrowUp');
      await settle();
      expect(namesIn('afazer')).toEqual(['nlogin01', 'nalfa001', 'nsync001']);
      expect(host.querySelector('[aria-live="polite"].sr-only')!.textContent).toContain('Sincronizar quadros fica no lugar: A fazer está em ordem por importância.');
      press('nalfa001', 'ArrowUp');
      await settle();
      expect(namesIn('afazer')).toEqual(['nalfa001', 'nlogin01', 'nsync001']);
      expect(host.querySelector('[aria-live="polite"].sr-only')!.textContent).toContain('Alfa: A fazer, 1 de 3.');
      // vindo do lado, cai no lugar dela na ordem (depois das críticas, antes da sem importância)
      press('nmeio001', 'ArrowLeft');
      await settle();
      expect(namesIn('afazer')).toEqual(['nalfa001', 'nlogin01', 'nmeio001', 'nsync001']);
    });

    it('arrastando para uma coluna em ordem, a vaga fica onde a anotação vai aparecer', async () => {
      const b = sortable();
      kanban.state.set(state({ ...b, columns: b.columns.map((c) => (c.id === 'afazer' ? { ...c, sort: [{ by: 'importancia' }] } : c)) }));
      await go(TRAB_URL);
      const grab = host.querySelector<HTMLElement>('.lugar[data-nota="nmeio001"] .hit')!;
      const r = grab.getBoundingClientRect();
      const at = (x: number, y: number) => ({ bubbles: true, cancelable: true, button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse', clientX: x, clientY: y });
      grab.dispatchEvent(new PointerEvent('pointerdown', at(r.left + 20, r.top + 10)));
      window.dispatchEvent(new PointerEvent('pointermove', at(r.left + 40, r.top + 30)));
      await settle();
      // no alto de A fazer: ela é crítica como as que estão lá, então a vaga pode ir até o topo
      const afazer = column('afazer').getBoundingClientRect();
      const top = column('afazer').querySelector('.lugar')!.getBoundingClientRect().top;
      window.dispatchEvent(new PointerEvent('pointermove', at(afazer.left + afazer.width / 2, top + 2)));
      await settle();
      expect(namesIn('afazer')).toEqual(['nmeio001', 'nlogin01', 'nalfa001', 'nsync001']);
      // no pé da coluna (rolada até o fim, se ela não couber na tela do teste): a vaga para antes da sem importância
      const rolo = column('afazer').querySelector<HTMLElement>('.rolo')!;
      rolo.scrollTop = rolo.scrollHeight;
      const foot = [...column('afazer').querySelectorAll('.lugar')].at(-1)!.getBoundingClientRect().bottom - 2;
      window.dispatchEvent(new PointerEvent('pointermove', at(afazer.left + afazer.width / 2, foot)));
      await settle();
      expect(namesIn('afazer')).toEqual(['nlogin01', 'nalfa001', 'nmeio001', 'nsync001']);
      expect(column('afazer').querySelectorAll('.lugar')[2].classList).toContain('vaga');
      window.dispatchEvent(new PointerEvent('pointerup', at(afazer.left + afazer.width / 2, foot)));
      await settle();
      expect(namesIn('afazer')).toEqual(['nlogin01', 'nalfa001', 'nmeio001', 'nsync001']);
      expect(cardsIn(kanban.get(TRAB)!, 'afazer').map((c) => c.note)).toEqual(['nlogin01', 'nsync001', 'nalfa001', 'nmeio001']);
    });
  });

  it('arrastar as marcadas e soltar no lugar de onde saiu, numa coluna em ordem: as de outras colunas vêm junto', async () => {
    store.reviews.update((list) => [...list, note('nalfa001', 'Alfa', { category: 'Trabalho' }), note('nmeio001', 'Meio', { category: 'Trabalho' })]);
    const b = board();
    kanban.state.set(
      state({
        ...b,
        columns: b.columns.map((c) => (c.id === 'afazer' ? { ...c, sort: [{ by: 'importancia' as const }] } : c)),
        cards: [
          { note: 'nlogin01', column: 'afazer', importance: 'critico' },
          { note: 'nsync001', column: 'afazer', importance: null },
          { note: 'nalfa001', column: 'afazer', importance: 'critico' },
          { note: 'nmeio001', column: 'fazendo', importance: 'critico' },
        ],
      }),
    );
    await go(TRAB_URL);
    const card = (id: string) => host.querySelector<HTMLElement>(`.lugar[data-nota="${id}"]`)!;
    const ctrlClick = (el: HTMLElement) => {
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, ctrlKey: true, button: 0, isPrimary: true }));
      el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, ctrlKey: true, button: 0, isPrimary: true }));
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true, button: 0 }));
    };
    ctrlClick(card('nalfa001').querySelector<HTMLElement>('.hit')!);
    ctrlClick(card('nmeio001').querySelector<HTMLElement>('.hit')!);
    await settle();
    expect(namesIn('afazer')).toEqual(['nlogin01', 'nalfa001', 'nsync001']);
    const grab = card('nalfa001').querySelector<HTMLElement>('.hit')!;
    const r = grab.getBoundingClientRect();
    const at = (x: number, y: number) => ({ bubbles: true, cancelable: true, button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse', clientX: x, clientY: y });
    grab.dispatchEvent(new PointerEvent('pointerdown', at(r.left + 20, r.top + 10)));
    window.dispatchEvent(new PointerEvent('pointermove', at(r.left + 30, r.top + 20)));
    await settle();
    // a vaga ficou onde ela estava (entre a crítica e a sem importância)
    expect(namesIn('afazer')).toEqual(['nlogin01', 'nalfa001', 'nsync001']);
    expect(card('nalfa001').classList).toContain('vaga');
    window.dispatchEvent(new PointerEvent('pointerup', at(r.left + 30, r.top + 20)));
    grab.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    await settle();
    expect(namesIn('fazendo')).toEqual([]);
    expect(cardsIn(kanban.get(TRAB)!, 'afazer').map((c) => c.note)).toContain('nmeio001');
  });

  it('mover uma anotação não desliga o filtro das tags (só trocar de quadro)', async () => {
    kanban.state.set(state(board()));
    await go(TRAB_URL);
    await openFilters();
    const chips = () => [...host.querySelectorAll<HTMLButtonElement>('app-filter-card app-tag-chips .atalho')];
    chips()[0].click();
    await settle();
    host.querySelector('[data-nota="nlogin01"] .hit')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true, bubbles: true }));
    await settle();
    expect(namesIn('fazendo')).toEqual(['nlogin01']);
    expect(chips()[0].getAttribute('aria-pressed')).toBe('true');
  });

  describe('colunas compridas', () => {
    /** Trabalho com 23 anotações em Feito (a coluna das finalizadas). */
    function long(): KanbanBoard {
      const b = board();
      const ids = Array.from({ length: 23 }, (_, i) => `nfeit${String(i).padStart(3, '0')}`);
      store.reviews.update((rs) => [...rs, ...ids.map((id, i) => note(id, `Feita ${i + 1}`, { category: 'Trabalho' }))]);
      return { ...b, cards: [...b.cards, ...ids.map((id) => ({ note: id, column: 'feito', importance: null }))] };
    }

    it('mostram todas as anotações, sem botão no pé: é só rolar', async () => {
      kanban.state.set(state(long()));
      await go(TRAB_URL);
      expect(namesIn('feito').length).toBe(23);
      expect(column('feito').querySelector('.etiqueta-n')!.textContent).toContain('23');
      expect(column('feito').querySelector('.rolo')!.querySelector('button.mais')).toBeNull();
    });

    it('cada coluna rola por dentro: a altura dela cabe na tela e a página não cresce com ela', async () => {
      kanban.state.set(state(long()));
      await go(TRAB_URL);
      const rolo = column('feito').querySelector<HTMLElement>('.rolo')!;
      expect(getComputedStyle(rolo).overflowY).toBe('auto');
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const topo = parseFloat(host.querySelector<HTMLElement>('app-kanban-page')!.style.getPropertyValue('--kb-topo'));
      // a tela menos as abas e a pasta, a folga em cima delas (12px) e a das sombras embaixo (34px)
      expect(column('feito').getBoundingClientRect().height).toBeLessThanOrEqual(Math.max(360, innerHeight - topo - 46) + 1);
      expect(rolo.scrollHeight).toBeGreaterThan(rolo.clientHeight);
      // a sombra do pé diz que há mais embaixo; rolando até o fim, ela sai e a do alto aparece
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      expect(rolo.parentElement!.classList).toContain('abaixo');
      rolo.scrollTop = rolo.scrollHeight;
      rolo.dispatchEvent(new Event('scroll'));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      expect(rolo.parentElement!.classList).toContain('acima');
      expect(rolo.parentElement!.classList).not.toContain('abaixo');
    });

    it('as colunas cabem na tela junto com as abas e a pasta, medida de novo quando a pasta cresce', async () => {
      kanban.state.set(state(long()));
      await go(TRAB_URL);
      const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      await frames();
      const page = host.querySelector<HTMLElement>('app-kanban-page')!;
      const topo = () => parseFloat(page.style.getPropertyValue('--kb-topo'));
      // do alto das abas ao alto das colunas (o quadro tem a folga do prendedor em cima)
      const quadro = () => host.querySelector('.quadro')!;
      const measured = () => quadro().getBoundingClientRect().top + parseFloat(getComputedStyle(quadro()).paddingTop) - host.querySelector('.abas-quadros')!.getBoundingClientRect().top;
      expect(Math.abs(topo() - measured())).toBeLessThanOrEqual(1);
      expect(getComputedStyle(column('feito')).maxHeight).toBe(`${Math.max(360, innerHeight - topo() - 46)}px`);
      // a página acaba no pé do quadro: sem a folga de baixo das outras páginas
      expect(getComputedStyle(page).marginBottom).toMatch(/^(-?0px|-\d+px)$/);
      // a folha dos filtros aberta embaixo da pasta, e depois mais alta (muitas tags): as colunas encolhem para caber
      const closed = topo();
      await openFilters();
      await frames();
      expect(topo()).toBeGreaterThan(closed);
      const before = topo();
      host.querySelector<HTMLElement>('app-filter-card')!.style.minHeight = '320px';
      await frames();
      expect(topo()).toBeGreaterThan(before);
      expect(Math.abs(topo() - measured())).toBeLessThanOrEqual(1);
    });

    // com as animações ligadas (o TestBed as desliga): a folha que fecha sobe antes de sair, como na tela
    describe('com a folha subindo ao fechar', () => {
      beforeAll(() => (animated = true));
      afterAll(() => (animated = false));

      it('fechar o Filtrar devolve a altura das colunas depois que a folha sobe e sai (não ficam pequenas)', async () => {
        kanban.state.set(state(long()));
        await go(TRAB_URL);
        const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        await frames();
        const page = host.querySelector<HTMLElement>('app-kanban-page')!;
        const topo = () => parseFloat(page.style.getPropertyValue('--kb-topo'));
        const closed = topo();
        const height = column('feito').getBoundingClientRect().height;
        await openFilters();
        await frames();
        expect(topo()).toBeGreaterThan(closed);
        // fecha (pelo Pronto da folha e, na segunda vez, pelo próprio Filtrar); a folha ainda sobe
        // (animate.leave) um instante antes de sair da página, e só então as colunas crescem de volta
        const close = async (how: () => void) => {
          how();
          await settle();
          for (let i = 0; i < 100 && host.querySelector('app-filter-card'); i++) await new Promise((r) => setTimeout(r, 10));
          expect(host.querySelector('app-filter-card')).withContext('a folha saiu').toBeNull();
          await frames();
          expect(topo()).toBe(closed);
          expect(column('feito').getBoundingClientRect().height).toBeCloseTo(height, 0);
        };
        await close(() => host.querySelector<HTMLButtonElement>('app-filter-card button.pronto')!.click());
        await openFilters();
        await frames();
        expect(topo()).toBeGreaterThan(closed);
        await close(() => host.querySelector<HTMLButtonElement>('[aria-controls="cartela-filtros"]')!.click());
      });
    });

    it('a sombra da última ficha se apaga dentro da coluna, sem ser cortada pela beirada do rolo', async () => {
      kanban.state.set(state(long()));
      await go(TRAB_URL);
      for (const id of ['afazer', 'feito']) {
        const rolo = column(id).querySelector<HTMLElement>('.rolo')!;
        rolo.scrollTop = rolo.scrollHeight;
        const last = [...rolo.querySelectorAll('.lugar app-kanban-note')].at(-1)!.getBoundingClientRect();
        const end = last.bottom;
        // a sombra das fichas (--shadow-card) é forte nos primeiros 20px e se apaga até uns 30px
        expect(rolo.getBoundingClientRect().bottom - end).toBeGreaterThanOrEqual(29);
      }
      // o Adicionar sobe o mesmo tanto: entre a última e ele, a folga de antes mais a da sombra
      const rolo = column('afazer').querySelector<HTMLElement>('.rolo')!;
      expect(column('afazer').querySelector('.adicionar')!.getBoundingClientRect().top - rolo.getBoundingClientRect().bottom).toBeLessThanOrEqual(15);
    });

    it('soltar depois da última da coluna comprida: ela vai para o fim', async () => {
      kanban.state.set(state(long()));
      await go(TRAB_URL);
      const grab = host.querySelector<HTMLElement>('.lugar[data-nota="nlogin01"] .hit')!;
      const r = grab.getBoundingClientRect();
      const at = (x: number, y: number) => ({ bubbles: true, cancelable: true, button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse', clientX: x, clientY: y });
      grab.dispatchEvent(new PointerEvent('pointerdown', at(r.left + 20, r.top + 10)));
      window.dispatchEvent(new PointerEvent('pointermove', at(r.left + 40, r.top + 30)));
      await settle();
      const rolo = column('feito').querySelector<HTMLElement>('.rolo')!;
      rolo.scrollTop = rolo.scrollHeight;
      const feito = column('feito').getBoundingClientRect();
      const last = [...column('feito').querySelectorAll('.lugar:not(.vaga)')].at(-1)!.getBoundingClientRect();
      window.dispatchEvent(new PointerEvent('pointermove', at(feito.left + feito.width / 2, last.bottom - 2)));
      await settle();
      window.dispatchEvent(new PointerEvent('pointerup', at(feito.left + feito.width / 2, last.bottom - 2)));
      await settle();
      const ids = cardsIn(kanban.get(TRAB)!, 'feito').map((c) => c.note);
      expect(ids.at(-1)).toBe('nlogin01');
      expect(namesIn('feito')).toContain('nlogin01');
    });
  });
  describe('só as fichas perto da tela ficam montadas', () => {
    /** Espera até valer (o observador e a fila respondem em quadros). */
    async function until(done: () => boolean, what: string): Promise<void> {
      for (let i = 0; i < 400 && !done(); i++) {
        await new Promise((r) => requestAnimationFrame(r));
        await settle();
      }
      expect(done()).withContext(what).toBeTrue();
    }
    const mounted = (id: string) => !!host.querySelector(`.lugar[data-nota="${id}"] app-kanban-note`);
    /** Doze colunas, a primeira com 60 anotações e as outras com uma cada. */
    function wide(): KanbanBoard {
      const columns = Array.from({ length: 12 }, (_, i) => ({ id: `col${i}`, name: `Coluna ${i}`, icon: 'circulo' as const, color: 'cinza' as const, finishes: false }));
      const longOnes = Array.from({ length: 60 }, (_, i) => ({ note: `nlong${String(i).padStart(3, '0')}`, column: 'col0', importance: null }));
      const others = columns.slice(1).map((c, i) => ({ note: `nsoma${String(i).padStart(3, '0')}`, column: c.id, importance: null }));
      return { id: TRAB, category: 'trabalho', at: T0, columns, cards: [...longOnes, ...others] };
    }
    async function openWide(): Promise<void> {
      const b = wide();
      store.reviews.set(b.cards.map((c) => note(c.note, `Título ${c.note}`, { category: 'Trabalho', text: 'Um texto.' })));
      kanban.state.set(state(b));
      await go(TRAB_URL);
      host.querySelector('.quadro')!.scrollIntoView({ block: 'start' });
    }
    const tuning = { ...NEAR_TUNING };
    beforeEach(() => {
      setEverythingNear(false);
      Object.assign(NEAR_TUNING, { leaveAfter: 60, sweepEvery: 20 });
    });
    afterEach(() => Object.assign(NEAR_TUNING, tuning));

    it('na coluna comprida, o que passa da folga fica vaga; rolando até lá, vira ficha, e a do alto sai', async () => {
      await openWide();
      expect(namesIn('col0').length).withContext('todas com o lugar delas, para arrastar e contar').toBe(60);
      await until(() => mounted('nlong001'), 'a do alto');
      await until(() => !mounted('nlong059'), 'longe, no pé');
      expect(column('col0').querySelectorAll('.ficha-vaga').length).toBeGreaterThan(0);
      const rolo = column('col0').querySelector<HTMLElement>('.rolo')!;
      rolo.scrollTop = rolo.scrollHeight;
      await until(() => mounted('nlong059'), 'o pé, rolando até lá');
      // a do alto sai depois de um tempo longe (ver NEAR_TUNING.leaveAfter)
      await until(() => !mounted('nlong000'), 'a do alto saiu');
    });

    it('a coluna longe, de lado, fica só com vagas; o quadro rolando até ela traz as fichas', async () => {
      await openWide();
      await until(() => mounted('nlong000'), 'a primeira coluna');
      expect(mounted('nsoma010')).withContext('a última coluna').toBeFalse();
      const quadro = host.querySelector<HTMLElement>('.quadro')!;
      quadro.scrollLeft = quadro.scrollWidth;
      await until(() => mounted('nsoma010'), 'o quadro chegou nela');
    });

    it('a vaga fica com a altura medida da ficha, para a coluna não mudar de tamanho quando ela volta', async () => {
      await openWide();
      const li = () => host.querySelector<HTMLElement>('.lugar[data-nota="nlong000"]')!;
      await until(() => mounted('nlong000'), 'montada');
      const rolo = column('col0').querySelector<HTMLElement>('.rolo')!;
      rolo.scrollTop = rolo.scrollHeight;
      // a altura dela até o último quadro montada (as letras chegando também a mudam)
      let height = 0;
      await until(() => {
        if (mounted('nlong000')) height = parseFloat(getComputedStyle(li()).height);
        return !mounted('nlong000');
      }, 'voltou a ser vaga');
      expect(Math.abs(parseFloat(getComputedStyle(li()).height) - height)).toBeLessThanOrEqual(0.5);
    });

    it('a ficha que acabou de chegar vem montada, mesmo longe da tela (a rolagem até ela ainda vai acontecer)', async () => {
      await openWide();
      await until(() => mounted('nlong001'), 'a do alto');
      await until(() => !mounted('nlong059'), 'longe, no pé');
      TestBed.inject(Desk).land('nlong059');
      await settle();
      expect(mounted('nlong059')).toBeTrue();
    });

    it('as marcadas ficam montadas, mesmo longe: as de baixo do maço que segue o ponteiro são cópias delas', async () => {
      await openWide();
      const rolo = column('col0').querySelector<HTMLElement>('.rolo')!;
      await until(() => mounted('nlong001'), 'a do alto');
      host.querySelector<HTMLElement>('.lugar[data-nota="nlong001"] .hit')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
      await settle();
      expect(host.querySelector('.lugar[data-nota="nlong001"]')!.hasAttribute('data-marcada')).toBeTrue();
      rolo.scrollTop = rolo.scrollHeight;
      await until(() => !mounted('nlong000'), 'a vizinha saiu');
      expect(mounted('nlong001')).toBeTrue();
    });

    it('arrastando, a ficha que vai fica no quadro e o lugar segue funcionando', async () => {
      await openWide();
      await until(() => mounted('nlong000'), 'a do alto');
      const grab = host.querySelector<HTMLElement>('.lugar[data-nota="nlong000"] .hit')!;
      const r = grab.getBoundingClientRect();
      const at = (x: number, y: number) => ({ bubbles: true, cancelable: true, button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse', clientX: x, clientY: y });
      grab.dispatchEvent(new PointerEvent('pointerdown', at(r.left + 20, r.top + 10)));
      window.dispatchEvent(new PointerEvent('pointermove', at(r.left + 40, r.top + 30)));
      await settle();
      expect(host.querySelector('.kanban-fantasma')).withContext('a cópia que segue o ponteiro').not.toBeNull();
      expect(host.querySelector('.lugar.vaga app-kanban-note')).withContext('a que foi levada segue montada').not.toBeNull();
      expect(host.querySelector('.lugar.vaga .ficha-vaga')).toBeNull();
      window.dispatchEvent(new PointerEvent('pointerup', at(r.left + 40, r.top + 30)));
      await settle();
    });
  });
  describe('status', () => {
    const withStatus = () => {
      const b = board();
      b.cards[0] = { ...b.cards[0], status: 'Aguardando cliente' };
      b.cards[1] = { ...b.cards[1], status: 'Sérgio' };
      return b;
    };

    it('na ficha, a frase da pessoa entre aspas, antes da fileira que abre com a importância; tocar abre a aba Kanban do editor', async () => {
      kanban.state.set(state(withStatus()));
      await go(TRAB_URL);
      const pe = column('afazer').querySelector<HTMLElement>('[data-nota="nlogin01"] app-review-card .pe')!;
      expect([...pe.children].map((e) => e.className.split(' ')[0])).toEqual(['status', 'imp', 'fileira']);
      const status = pe.querySelector<HTMLButtonElement>('.status')!;
      expect(status.textContent!.trim()).toBe('“Aguardando cliente”');
      expect(status.title).toBe('Aguardando cliente');
      expect(status.getAttribute('aria-label')).toBe('Observação: Aguardando cliente. Mudar');
      // a letra de texto (a linha miúda dos Detalhes), na tinta da ficha, uma linha só
      expect(getComputedStyle(status).fontFamily).toContain('Barlow');
      expect(getComputedStyle(status).fontFamily).not.toContain('Condensed');
      expect(getComputedStyle(status).textTransform).toBe('none');
      expect(getComputedStyle(status).whiteSpace).toBe('nowrap');
      expect(getComputedStyle(status).color).toBe(getComputedStyle(pe.closest('app-review-card')!).color);
      // só com status (sem importância), o pé aparece com ele
      expect(column('afazer').querySelector('[data-nota="nsync001"] .pe .status')!.textContent!.trim()).toBe('“Sérgio”');
      expect(column('afazer').querySelector('[data-nota="nsync001"] .pe .imp')).toBeNull();
      const edit = spyOn(TestBed.inject(Desk), 'editReview');
      status.click();
      await settle();
      expect(edit).toHaveBeenCalledOnceWith('nlogin01', 'kanban');
    });

    it('com o status, o pé continua dentro da ficha', async () => {
      kanban.state.set(state(withStatus()));
      await go(TRAB_URL);
      const card = column('afazer').querySelector<HTMLElement>('[data-nota="nlogin01"] app-review-card')!;
      expect(card.querySelector<HTMLElement>('.pe')!.getBoundingClientRect().bottom).toBeLessThanOrEqual(card.getBoundingClientRect().bottom);
    });

    it('"Só os títulos": a frase embaixo do nome, e o leitor de tela diz', async () => {
      kanban.state.set(state(withStatus()));
      await go(TRAB_URL);
      host.querySelector<HTMLButtonElement>('.pasta button[aria-label="Só os títulos"]')!.click();
      await settle();
      const tira = column('afazer').querySelector('[data-nota="nlogin01"] .tira')!;
      expect(tira.querySelector('.tira-texto .status-mini')!.textContent!.trim()).toBe('“Aguardando cliente”');
      expect(tira.querySelector('.tira-nome')!.getAttribute('aria-label')).toBe('Corrigir o login, importância crítico, observação Aguardando cliente');
      expect(column('afazer').querySelector('[data-nota="nsync001"] .status-mini')!.textContent!.trim()).toBe('“Sérgio”');
    });

    it('"Só os títulos": o nome primeiro, a frase embaixo dele e, na ponta, o selo e a importância numa linha', async () => {
      const b = withStatus();
      b.cards[0] = { ...b.cards[0], status: 'Aguardando a assinatura do', deps: ['nprova01'] };
      b.cards[1] = { ...b.cards[1], importance: 'baixo' };
      kanban.state.set(state(b));
      await go(TRAB_URL);
      host.querySelector<HTMLButtonElement>('.pasta button[aria-label="Só os títulos"]')!.click();
      await settle();
      const box = (id: string, sel: string) => column('afazer').querySelector(`[data-nota="${id}"] .tira ${sel}`)!.getBoundingClientRect();
      // a frase embaixo do nome, e antes da ponta
      expect(box('nlogin01', '.status-mini').top).toBeGreaterThanOrEqual(box('nlogin01', '.tira-nome').bottom - 1);
      expect(box('nlogin01', '.status-mini').right).toBeLessThanOrEqual(box('nlogin01', '.selos').left);
      // o selo e a importância lado a lado, nessa ordem, sem papel nem giro
      expect(Math.abs(box('nlogin01', '.selo').top - box('nlogin01', '.imp-mini').top)).toBeLessThan(6);
      expect(box('nlogin01', '.selo').right).toBeLessThan(box('nlogin01', '.imp-mini').left);
      const imp = column('afazer').querySelector<HTMLElement>('[data-nota="nlogin01"] .imp-mini')!;
      expect(getComputedStyle(imp).rotate).toBe('none');
      expect(getComputedStyle(imp).backgroundImage).toBe('none');
      // e o nome fica com o resto da tira
      expect(box('nlogin01', '.tira-nome').width).toBeGreaterThanOrEqual(box('nlogin01', '').width * 0.5);
    });

  });
  describe('revisão das regras do cartão', () => {
    const card = (id: string) => host.querySelector<HTMLElement>(`.lugar[data-nota="${id}"]`)!;
    const ctrlClick = (el: HTMLElement) => {
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, ctrlKey: true, button: 0, isPrimary: true }));
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true, button: 0 }));
    };
    const marked = () => [...host.querySelectorAll('[data-marcada]')].map((e) => e.getAttribute('data-nota') + '#' + (e as HTMLElement).style.getPropertyValue('--marca-n'));

    it('a marcada que sai do quadro (pela API, por outro aparelho) sai das marcas e da cópia', async () => {
      const copied: string[] = [];
      spyOn(navigator.clipboard, 'writeText').and.callFake(async (t: string) => void copied.push(t));
      kanban.state.set(state(board()));
      await go(TRAB_URL);
      ctrlClick(card('nsync001').querySelector<HTMLElement>('.hit')!);
      ctrlClick(card('nlogin01').querySelector<HTMLElement>('.hit')!);
      await settle();
      expect(marked()).toEqual(['nlogin01#2', 'nsync001#1']);
      kanban.update(TRAB, (b, at) => ({ ...b, at, cards: b.cards.filter((c) => c.note !== 'nsync001') }));
      await settle();
      expect(marked()).toEqual(['nlogin01#1']);
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', ctrlKey: true, bubbles: true, cancelable: true }));
      await settle();
      expect(copied).toEqual(['TÍTULO: Corrigir o login\nDESCRIÇÃO: - [ ] Ver Sincronizar quadros']);
    });

    it('o Esc que fecha uma tira aberta por cima (popover) não desmarca', async () => {
      kanban.state.set(state(board()));
      await go(TRAB_URL);
      ctrlClick(card('nlogin01').querySelector<HTMLElement>('.hit')!);
      await settle();
      const tira = document.createElement('div');
      tira.setAttribute('popover', 'auto');
      document.body.appendChild(tira);
      tira.showPopover();
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await settle();
      expect(marked()).toEqual(['nlogin01#1']);
      tira.hidePopover();
      tira.remove();
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await settle();
      expect(marked()).toEqual([]);
    });

    it('só dependências apagadas contam como nenhuma: "Pôr dependência", sem linha de dependência', async () => {
      const props = TestBed.createComponent(KanbanProps);
      props.componentRef.setInput('board', board());
      props.componentRef.setInput('noteId', 'nlogin01');
      props.componentRef.setInput('column', 'afazer');
      props.componentRef.setInput('deps', ['nsumiu01']);
      await props.whenStable();
      const el: HTMLElement = props.nativeElement;
      expect(el.querySelectorAll('.deps .dep').length).toBe(0);
      expect(el.querySelector('.por-dep')!.textContent!.trim()).toBe('Pôr dependência');
      props.componentRef.setInput('deps', ['nsumiu01', 'nsync001']);
      await props.whenStable();
      expect(el.querySelectorAll('.deps .dep').length).toBe(1);
      expect(el.querySelector('.por-dep')!.textContent!.trim()).toBe('Outra dependência');
      props.destroy();
    });
  });
});
