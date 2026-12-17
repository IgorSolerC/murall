import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TitleDock } from './page-title';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { routes } from '../app.routes';
import { Mural } from '../core/mural';
import { ReviewStore } from '../core/review-store';
import { Settings } from '../core/settings';
import { AreaBar } from './area-bar';
import { Review, sanitizeReview } from '../core/review';

@Component({ template: '' })
class Blank {}

/** As rotas de verdade (guardas e redirecionamentos), com páginas em branco. */
const BLANK_ROUTES = routes.map(function blank(r: (typeof routes)[number]): (typeof routes)[number] {
  // a guarda do Uso das APIs olha a conta; aqui só importa a barra daquela página (a guarda: core/admin.spec.ts)
  return { ...r, canActivate: r.path === 'extras/uso-das-apis' ? [] : r.canActivate, loadComponent: r.loadComponent ? () => Blank : undefined, children: r.children?.map(blank) };
});


describe('a linha do nome embaixo do topo (PLANO-HEADER.md, rodada 2)', () => {
  let fixture: ComponentFixture<AreaBar>;
  let host: HTMLElement;
  let router: Router;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [AreaBar],
      providers: [provideZonelessChangeDetection(), provideRouter(BLANK_ROUTES)],
    });
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(AreaBar);
    host = fixture.nativeElement;
    document.body.appendChild(host);
  });

  afterEach(() => {
    host.remove();
    localStorage.clear();
  });

  async function go(url: string): Promise<void> {
    await router.navigateByUrl(url);
    await fixture.whenStable();
  }

  /** Tantas análises de cada mural (só o que a contagem lê). */
  function seed(counts: Record<string, number>): void {
    const all: Review[] = [];
    for (const [kind, n] of Object.entries(counts)) {
      for (let i = 0; i < n; i++) {
        all.push(
          sanitizeReview({
            id: kind.slice(0, 2) + String(i).padStart(8, '0'),
            kind,
            game: { name: kind + ' ' + i, coverUrl: null, source: 'manual' },
            scores: { final: 7 },
            createdAt: '2026-10-01T10:00:00.000Z',
            updatedAt: '2026-10-01T10:00:00.000Z',
          }) as Review,
        );
      }
    }
    TestBed.inject(ReviewStore).reviews.set(all);
  }

  const name = () => host.querySelector('.nome-da-parte')?.textContent?.trim() ?? null;
  const back = () => host.querySelector<HTMLAnchorElement>('.volta-da-parte');
  const capsules = () => [...host.querySelectorAll<HTMLButtonElement>('app-kind-tabs .abas:not(.medida) .aba[data-mural]')];
  const sections = () => [...host.querySelectorAll<HTMLAnchorElement>('app-section-switch .secao')];

  it('nas Anotações: o nome à caneta com o fio amarelo, sem logo e sem contagem', async () => {
    await go('/anotacoes');
    expect(name()).toBe('Anotações');
    const nome = host.querySelector<HTMLElement>('.nome-da-parte')!;
    expect(getComputedStyle(nome).fontFamily).toContain('Caveat');
    expect(getComputedStyle(nome, '::before').backgroundColor).toBe('rgb(250, 193, 32)');
    expect(host.querySelector('[class*="logo"]')).toBeNull();
    expect(host.querySelector('.resumo')).toBeNull();
    expect(back()).toBeNull();
  });

  it('sem barra na página, as seções vêm na linha do nome, com a aberta marcada', async () => {
    await go('/anotacoes/kanban');
    expect(sections().map((a) => a.textContent?.trim())).toEqual(['Mural', 'Kanban', 'Flashcards']);
    expect(sections().map((a) => a.getAttribute('aria-current'))).toEqual([null, 'page', null]);
    expect(host.querySelector('app-section-switch')!.classList).toContain('na-parede');
    // só a palavra, sem desenho, em toda largura (PLANO-TOPO.md, T5)
    const primeira = sections()[0];
    expect(primeira.querySelector('lucide-icon')).toBeNull();
    const nome = getComputedStyle(primeira.querySelector('.secao-nome')!);
    expect(nome.position).not.toBe('absolute');
    // no meio da cápsula: nada de fora mexe na palavra (a classe global .rotulo empurrava 8px para cima)
    expect(nome.marginBottom).toBe('0px');

    await go('/analises/livros/pra-depois');
    expect(sections().map((a) => a.getAttribute('href'))).toEqual(['/analises/livros', '/analises/livros/pra-depois', '/analises/livros/wishlist']);
    expect(host.querySelector('app-section-switch nav')?.getAttribute('aria-label')).toBe('Seções das análises');
    // o lado a lado é uma vista do mural
    await go('/analises/livros/lado-a-lado');
    expect(sections().map((a) => a.classList.contains('on'))).toEqual([true, false, false]);
  });

  it('a barra de ferramentas da página tem as seções: a linha do nome não repete', async () => {
    await go('/analises/jogos');
    const dock = TestBed.inject(TitleDock);
    dock.sections.set(1);
    await fixture.whenStable();
    expect(host.querySelector('app-section-switch')).toBeNull();
    expect(name()).toBe('Análises');
    dock.sections.set(0);
  });

  it('a página que põe a linha do nome nela mesma (com as cápsulas dos grupos) esconde esta', async () => {
    await go('/anotacoes');
    const dock = TestBed.inject(TitleDock);
    dock.inPage.set(1);
    await fixture.whenStable();
    expect(name()).toBeNull();
    expect(getComputedStyle(host).display).toBe('none');
    dock.inPage.set(0);
  });

  it('nas Análises, os murais são cápsulas, do que tem mais análises para o que tem menos', async () => {
    seed({ filmes: 3, jogos: 2, livros: 1 });
    host.style.width = '1400px';
    await go('/analises/jogos');
    expect(name()).toBe('Análises');
    expect(capsules().map((b) => b.dataset['mural'])).toEqual(['filmes', 'jogos', 'livros', 'series', 'animes', 'musicas']);
    const open = capsules().find((b) => b.classList.contains('on'))!;
    expect(open.dataset['mural']).toBe('jogos');
    expect(open.getAttribute('aria-pressed')).toBe('true');
    expect(open.getAttribute('aria-label')).toBe('Jogos, 2 análises');
    // cápsula, não a etiqueta de papel de antes
    expect(parseFloat(getComputedStyle(open).borderTopLeftRadius)).toBeGreaterThan(100);
    expect(host.querySelector('app-kind-switcher')).toBeNull();
    // as outras no creme da barra (--paper), o mesmo fundo da janela da busca (o dono, 08/dez), não o creme rebaixado
    const other = capsules().find((b) => !b.classList.contains('on'))!;
    expect(getComputedStyle(other).backgroundColor).toBe('rgb(247, 244, 236)');
    expect(getComputedStyle(open).backgroundColor).not.toBe('rgb(247, 244, 236)');
  });

  it('tocar numa cápsula vai para o mesmo lugar do outro mural', async () => {
    host.style.width = '1400px';
    await go('/analises/jogos/wishlist');
    capsules().find((b) => b.dataset['mural'] === 'series')!.click();
    // a troca anda dentro de uma view transition: espera o endereço chegar
    for (let i = 0; i < 50 && router.url !== '/analises/series/wishlist'; i++) await new Promise((r) => setTimeout(r, 20));
    await fixture.whenStable();
    expect(router.url).toBe('/analises/series/wishlist');
    expect(TestBed.inject(Mural).kind()).toBe('series');
  });

  it('estreito, os murais que não cabem vão para o Mais de feltro (o das abas), não para o bloquinho', async () => {
    seed({ filmes: 3, jogos: 2, livros: 1 });
    host.style.width = '380px';
    await go('/analises/jogos');
    for (let i = 0; i < 20 && !host.querySelector('app-kind-tabs app-tab-more'); i++) {
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      await fixture.whenStable();
    }
    const more = host.querySelector('app-kind-tabs app-tab-more');
    expect(more).withContext('o Mais dos murais').not.toBeNull();
    expect(capsules().length).toBeLessThan(6);
    // o mais cheio fica em pé
    expect(capsules()[0].dataset['mural']).toBe('filmes');
    // o remendo de feltro: popover, como o Mais dos grupos
    expect(more!.querySelector('[popover]')).not.toBeNull();
    host.style.width = '';
  });

  it('em Outros: o nome da página, a volta para Outros e a cor dela; o Dicionário pelo nome curto', async () => {
    await go('/extras/calendario');
    expect(name()).toBe('Calendário');
    expect(back()?.getAttribute('href')).toBe('/extras');
    expect(getComputedStyle(host.querySelector('.nome-da-parte')!, '::before').backgroundColor).toBe('rgb(196, 165, 251)');
    expect(capsules().length).withContext('o Calendário não depende de mural').toBe(0);

    await go('/extras/gastos');
    expect(name()).toBe('Gastos');
    await go('/extras/dicionario');
    expect(name()).toBe('Dicionário');
    await go('/extras/pomodoro');
    expect(name()).toBe('Pomodoro');

    // as páginas de dentro que dependem do mural trazem as cápsulas dos murais (sem o de anotações)
    host.style.width = '1400px';
    await go('/extras/estatisticas');
    expect(name()).toBe('Estatísticas');
    expect(capsules().map((b) => b.dataset['mural'])).not.toContain('anotacoes');
    expect(capsules().length).toBe(6);

    // a própria página de Outros: o nome, sem volta (as cápsulas ficam dentro dela)
    await go('/extras');
    expect(name()).toBe('Outros');
    expect(back()).toBeNull();
    expect(capsules().length).toBe(0);
  });

  it('no Perfil e na visita não aparece', async () => {
    for (const url of ['/perfil', '/comparar/mural']) {
      await go(url);
      expect(name()).withContext(url).toBeNull();
      expect(getComputedStyle(host).display).withContext(url).toBe('none');
    }
  });

  it('nas páginas de parte nenhuma, o nome na parede no lugar da fita-crepe: sem volta, sem cápsulas e sem seções', async () => {
    const nomes: Record<string, string> = { '/ajustes': 'Ajustes', '/novidades': 'Novidades', '/perfil/editar': 'Seu perfil', '/amigos': 'Amigos' };
    for (const [url, nome] of Object.entries(nomes)) {
      await go(url);
      expect(name()).withContext(url).toBe(nome);
      expect(getComputedStyle(host).display).withContext(url).not.toBe('none');
      // a caneta com o fio de cor, como o das partes (ui/_titulo-na-parede.scss)
      const el = host.querySelector<HTMLElement>('.nome-da-parte')!;
      expect(getComputedStyle(el).fontFamily).withContext(url).toContain('Caveat');
      expect(getComputedStyle(el, '::before').width).withContext(url).toBe('4px');
      expect(back()).withContext(url).toBeNull();
      expect(capsules().length).withContext(url).toBe(0);
      expect(sections().length).withContext(url).toBe(0);
    }
  });

  it('em Amigos, um mural por vez: as cápsulas, com o de anotações também', async () => {
    TestBed.inject(Settings).friendKinds.set('separado');
    host.style.width = '1400px';
    await go('/amigos');
    expect(name()).toBe('Amigos');
    expect(capsules().map((b) => b.dataset['mural'])).toContain('anotacoes');
    expect(router.url).toBe('/amigos');
  });
});
