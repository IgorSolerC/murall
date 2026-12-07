import { studyGroupId } from '../core/study';
import { SPEECH } from '../core/voz';
import { Settings } from '../core/settings';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Cloud } from '../core/cloud-config';
import { CloudAccount } from '../core/cloud-account';
import { LocalData } from '../core/local-data';
import { BUILD } from '../core/build';
import { Review, sanitizeReview } from '../core/review';
import { ReviewStore } from '../core/review-store';
import { SHARED_AUTO } from '../core/shared-store';
import { SideBySide } from '../core/side-by-side';
import { KanbanStore } from '../core/kanban-store';
import { CalendarStore } from '../core/calendar-store';
import { StudyStore } from '../core/study-store';
import { boardIdFor, freshBoard } from '../core/kanban';
import { ReviewReader } from './review-reader';

/**
 * A ficha aberta, arrumada para ler: o nome escrito na faixa da cartolina, quem vê como um desenho
 * antes da data (sem a frase comprida de antes), e o pé com uma fileira só, o que se faz de vez em
 * quando guardado no menu do "Mais".
 */

class MemoryData {
  private readonly map = new Map<string, string>();
  readonly where = 'local';
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  onExternalChange(): void {
    /* sem outras abas */
  }
  takeForeign(): null {
    return null;
  }
}

function review(id: string, name: string, extra: Partial<Review> = {}): Review {
  return sanitizeReview({
    id,
    kind: 'jogos',
    game: { name, coverUrl: null, source: 'manual' },
    scores: { historia: 8, diversao: 8, jogabilidade: 8, visual: 8 },
    status: 'finalizado',
    difficulty: 'nenhuma',
    verdict: null,
    text: 'Valeu cada hora, mesmo com o final corrido.',
    completedAt: '2026-01-01',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...extra,
  }, BUILD)!;
}

function note(id: string, name: string, extra: Partial<Review> = {}): Review {
  return review(id, name, { kind: 'anotacoes', scores: { final: 0 }, text: '- [ ] Pão\n- [x] Leite', ...extra });
}

/** O ritmo da folha, em px: o passo de onde sai todo o ar (na folha lisa, a linha do texto é uma fração dele). */
function ritmoDe(el: Element): number {
  return parseFloat(getComputedStyle(el).getPropertyValue('--ritmo')) * parseFloat(getComputedStyle(document.documentElement).fontSize);
}

describe('A ficha aberta, arrumada para ler (ReviewReader)', () => {
  let fixture: ComponentFixture<ReviewReader>;
  let el: HTMLElement;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        // sem voz: a faixa é a de sempre em qualquer máquina (ouvir a nota tem o spec dele, voz-fita.spec)
        { provide: SPEECH, useValue: null },
        provideRouter([]),
        { provide: LocalData, useClass: MemoryData },
        { provide: SHARED_AUTO, useValue: false },
        { provide: Cloud, useValue: { ready: Promise.resolve(), config: signal({ api: 'https://api.teste', googleClientId: 'x' }) } },
        { provide: CloudAccount, useValue: { account: signal(null), signedIn: signal(false), request: async () => ({}) } },
      ],
    });
    fixture = TestBed.createComponent(ReviewReader);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    el.querySelector('dialog')?.close();
    localStorage.clear();
  });

  const q = <T extends HTMLElement>(selector: string) => el.querySelector<T>(selector);
  const qa = (selector: string) => [...el.querySelectorAll<HTMLElement>(selector)];
  const wait = (ms = 0) => new Promise((res) => setTimeout(res, ms));
  async function settle(): Promise<void> {
    await wait();
    fixture.detectChanges();
    await fixture.whenStable();
  }
  const words = (node: Element | null) => node?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  /** Abre os Detalhes pelo trilho (PLANO-LEITURA-UNIFICADA.md), se ainda não estão abertos. */
  async function openDetails(): Promise<void> {
    if (!q('app-reader-details')) q<HTMLButtonElement>('.etq-trilho[data-trilho="detalhes"]')!.click();
    await settle();
  }
  /** Uma linha dos Detalhes, pelo dado ("grupo", "data", "kanban"…), ou null. */
  const det = (k: string) => q(`app-reader-details [data-k="${k}"]`);

  /** Abre o "Mais" do pé (se ainda não está aberto) e devolve os caminhos do menu, na ordem. */
  async function openMore(): Promise<HTMLButtonElement[]> {
    if (!q('app-more-menu .menu-contexto:popover-open')) q<HTMLButtonElement>('app-more-menu .mais')!.click();
    await settle();
    await wait();
    return qa('app-more-menu .escolha') as HTMLButtonElement[];
  }

  it('o nome vai escrito na faixa da cartolina, no alto, e não se repete na folha', async () => {
    fixture.componentInstance.open(review('r-hades', 'Hades'));
    await settle();
    const title = q('#leitura-titulo')!;
    expect(title.textContent?.trim()).toBe('Hades');
    expect(title.closest('header.head')).not.toBeNull();
    expect(qa('.body .title').length).toBe(0);
    // o X continua na ponta da faixa
    expect(q('header.head .fecha')?.getAttribute('aria-label')).toBe('Fechar');
  });

  it('o papel da cartolina fica só na fita do nome: a folha é creme lisa nas claras e nas escuras, e o nome é menor que o do editor', async () => {
    for (const stock of ['amarelo', 'branco', 'lilas-escuro'] as const) {
      fixture.componentInstance.open(note(`n-${stock}`, 'Mercado', { stock, paper: 'linho', pattern: 'estrelas' }));
      await settle();
      const ficha = q('article.ficha')!;
      expect(getComputedStyle(ficha).backgroundImage).withContext(stock).toBe('none');
      // na ★ Final, a barra é da folha e a cartolina vai na fita da capa (e na fita pequena da barra)
      expect(getComputedStyle(q('header.faixa-nome')!).backgroundColor).withContext(stock).toBe('rgba(0, 0, 0, 0)');
      expect(getComputedStyle(q('.capa .capa-fita')!).backgroundImage).withContext(stock).not.toBe('none');
      expect(getComputedStyle(q('header.faixa-nome .mini-nome')!).backgroundImage).withContext(stock).not.toBe('none');
    }
    // a capa no tamanho da ★ Final (1,9rem na escala dos títulos), a fita pequena da barra bem menor
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const escala = parseFloat(getComputedStyle(q('article.ficha')!).getPropertyValue('--titulo-escala')) || 1;
    expect(parseFloat(getComputedStyle(q('.capa .capa-nome')!).fontSize)).toBeCloseTo(1.9 * rem * escala, 0);
    expect(parseFloat(getComputedStyle(q('header.faixa-nome .mini-nome')!).fontSize)).toBeLessThan(1.4 * rem);
  });

  it('a capa da ★ Final: o nome em dois andares pelo ":", e a barra mostra a fita pequena e o tópico só depois que a capa passa', async () => {
    const corpo = ['Começo', '# Primeiro', ...Array<string>(40).fill('Linha de texto'), '## Segundo', ...Array<string>(60).fill('Mais texto')].join('\n\n');
    fixture.componentInstance.open(note('n-capa', 'Viagem a Kyoto: roteiro de 4 dias', { text: corpo }));
    await settle();
    expect(words(q('.capa .capa-nome'))).toBe('Viagem a Kyoto');
    expect(words(q('.capa .capa-sub'))).toBe('roteiro de 4 dias');
    // o título diz o nome inteiro uma vez só (a fita pequena e o tópico são desenho), para o leitor de tela
    expect(words(q('#leitura-titulo'))).toBe('Viagem a Kyoto: roteiro de 4 dias');
    expect(q('.capa-nome')!.getAttribute('aria-hidden')).toBe('true');
    const faixa = q('header.faixa-nome')!;
    expect(faixa.classList).not.toContain('rolou');
    // rolar: a capa passa e a barra ganha a fita pequena com o tópico em que se está
    const body = q('.body')!;
    const rola = async (top: number) => {
      body.scrollTop = top;
      body.dispatchEvent(new Event('scroll'));
      // a medida e, com a lista nova, a da faixa do sumário: dois quadros
      for (let i = 0; i < 2; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        await settle();
      }
    };
    // até o primeiro título passar do alto (a linha de leitura muda com o tamanho da janela)
    const primeiro = q('.text .titulo.t1')!;
    await rola(primeiro.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop + 10);
    expect(faixa.classList).toContain('rolou');
    expect(q('.mini-nome')!.dataset['texto']).toBe('Viagem a Kyoto');
    expect(q('.mini-secao')?.dataset['texto']).toBe('Primeiro');
    await rola(body.scrollHeight);
    expect(q('.mini-secao')?.dataset['texto']).toBe('Segundo');
    // de volta ao alto, a barra fica só com os botões
    await rola(0);
    expect(faixa.classList).not.toContain('rolou');
    expect(q('.mini-secao')).toBeNull();
  });

  it('a capa com o nome comprido: uma fita por linha, cada uma com as pontas rasgadas, e as linhas equilibradas', async () => {
    const nome = 'Dar sequência ao projeto do jardim e da horta: o que falta plantar';
    fixture.componentInstance.open(note('n-longo', nome));
    await settle();
    const caixa = q('.capa .capa-nome')!;
    const fita = q('.capa .capa-fita')!;
    expect(words(caixa)).toBe(nome);
    if (!CSS.supports('-webkit-mask-box-image', 'none') || !CSS.supports('text-box-trim', 'trim-both')) return;
    // o papel e o rasgado são de cada pedaço da linha, não da caixa toda (que ficava enorme e vazia depois da 2ª linha)
    expect(getComputedStyle(caixa).backgroundImage).toBe('none');
    expect(getComputedStyle(fita).boxDecorationBreak).toBe('clone');
    expect(getComputedStyle(fita).getPropertyValue('-webkit-mask-box-image-source')).toContain('svg');
    // estreita a caixa até o nome quebrar: as linhas ficam parecidas (equilibradas), não uma cheia e um toco
    caixa.style.maxWidth = '22em';
    const linhas = [...fita.getClientRects()];
    expect(linhas.length).toBeGreaterThan(1);
    const larguras = linhas.map((r) => r.width);
    expect(Math.min(...larguras) / Math.max(...larguras)).toBeGreaterThan(0.6);
    // todas começam na mesma beirada (a menos da inclinação da capa, -1,2°, que desloca as de baixo uns pixels)
    for (const r of linhas) expect(Math.abs(r.left - linhas[0].left)).toBeLessThan(10);
  });

  it('a capa sem subtítulo: dois-pontos no fim do nome, longe do começo ou sem nada depois deixam o nome inteiro', async () => {
    for (const nome of ['Hora: 10h', 'Uma lista de coisas para lembrar antes de sair: pão e leite', 'Mercado']) {
      fixture.componentInstance.open(note('n-' + nome.length, nome));
      await settle();
      expect(words(q('.capa .capa-nome'))).withContext(nome).toBe(nome);
      expect(q('.capa .capa-sub')).withContext(nome).toBeNull();
    }
  });

  it('o sumário "Nesta nota": os títulos do texto (os dos cards não), marca onde se está, e clicar leva ao título', async () => {
    const frase = 'Uma linha de texto comprida o bastante para a folha rolar.';
    const corpo = ['Começo', '# Primeiro', ...Array<string>(30).fill(frase), '> [!info]- Card', '> ## No card', '## Segundo', ...Array<string>(40).fill(frase), '## Terceiro', ...Array<string>(40).fill(frase)].join('\n\n');
    fixture.componentInstance.open(note('n-sum', 'Roteiro', { text: corpo }));
    const quadros = async () => {
      for (let i = 0; i < 3; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        await settle();
      }
    };
    await settle();
    await quadros();
    const nav = q('.body > nav.sumario')!;
    expect(nav).not.toBeNull();
    expect(nav.getAttribute('aria-label')).toBe('Nesta nota');
    const itens = () => qa('.sumario li');
    expect(itens().map((li) => words(li))).toEqual(['Início', 'Primeiro', 'Segundo', 'Terceiro']);
    expect(itens().map((li) => li.dataset['nivel'])).toEqual(['0', '0', '1', '1']);
    expect(q('.sumario li.aqui')).toBe(itens()[0]);
    // numa folha larga, ao lado do texto, sem tirar o texto do lugar: a vaga tem altura zero e a lista fica à direita
    const body = q('.body')!;
    if (body.clientWidth >= 900) {
      expect(body.classList).toContain('sum-lado');
      expect(nav.getBoundingClientRect().height).toBe(0);
      expect(q('.sum-dentro')!.getBoundingClientRect().left).toBeGreaterThan(q('.body .text')!.getBoundingClientRect().right);
    }
    // clicar em "Segundo": a folha rola até o título e ele fica marcado
    const segundo = itens()[2].querySelector('button')!;
    segundo.click();
    await new Promise((r) => setTimeout(r, 900));
    await quadros();
    expect(itens()[2].classList).toContain('aqui');
    expect(segundo.getAttribute('aria-current')).toBe('location');
    const titulo = qa('.text .titulo').find((t) => words(t) === 'Segundo')!;
    const alto = titulo.getBoundingClientRect().top - body.getBoundingClientRect().top;
    // (o título para 12px abaixo do alto, ou das fichas paradas no alto numa folha estreita, a não ser que a folha acabe antes)
    const fim = body.scrollTop + body.clientHeight >= body.scrollHeight - 4;
    const fichas = body.classList.contains('sum-lado') ? 0 : nav.offsetHeight;
    expect(alto).withContext('abaixo das fichas').toBeGreaterThanOrEqual(fichas);
    expect(fim || alto < fichas + body.clientHeight / 3).withContext(`a ${alto}px do alto`).toBeTrue();
    // a fita pequena da barra diz o mesmo tópico
    expect(q('.mini-secao')?.dataset['texto']).toBe('Segundo');
  });

  it('o sumário já vem no primeiro desenho, e nada se mexe por ele: a capa e o alto do texto no mesmo lugar sem ele', async () => {
    const corpo = ['Começo', '# Primeiro', 'Texto', '## Segundo', 'Mais'].join('\n\n');
    // sem esperar quadro nenhum: o sumário e a coluna dele já estão lá quando a tela mostra a folha
    fixture.componentInstance.open(note('n-com', 'Mercado', { text: corpo, doneAt: '2026-11-01T12:00:00.000Z' }));
    TestBed.tick();
    expect(qa('.sumario li').length).toBe(3);
    expect(q('.body')!.classList).toContain('com-sumario');
    const medida = () => {
      // da beirada de dentro da folha (sem a barra de rolar, que só a nota mais longa tem)
      const body = q('.body')!;
      const capa = q('.capa')!.getBoundingClientRect();
      const text = q('.text')!.getBoundingClientRect();
      return { capa: Math.round(body.getBoundingClientRect().left + body.clientWidth - capa.right), alto: Math.round(text.top - capa.bottom) };
    };
    await settle();
    const com = medida();
    const lado = q('.body')!.classList.contains('sum-lado');
    fixture.componentInstance.open(note('n-sem-titulos', 'Mercado', { text: 'Começo\n\nTexto', doneAt: '2026-11-01T12:00:00.000Z' }));
    await settle();
    expect(q('.sumario')).toBeNull();
    // ao lado, a capa vai até a mesma beirada e o texto começa à mesma distância dela; nas fichas do
    // alto, o texto desce o que elas ocupam
    // (um pixel de arredondamento)
    const sem = medida();
    expect(Math.abs(com.capa - sem.capa)).toBeLessThanOrEqual(1);
    if (lado) expect(Math.abs(com.alto - sem.alto)).toBeLessThanOrEqual(1);
  });

  it('sem títulos, ou com um título só, sem sumário', async () => {
    for (const [id, text] of [['n-sem', '- [ ] Pão'], ['n-um', '## Só este\n\nO texto.']]) {
      fixture.componentInstance.open(note(id, 'Mercado', { text }));
      await settle();
      await new Promise((r) => requestAnimationFrame(r));
      await settle();
      expect(q('.sumario')).withContext(id).toBeNull();
      expect(q('.body')!.classList).withContext(id).not.toContain('com-sumario');
    }
  });

  it('a análise privada mostra só o cadeado antes da data, sem a frase comprida', async () => {
    fixture.componentInstance.open(review('r-hades', 'Hades', { private: true }));
    await settle();
    const mark = q('.meta .quem-ve')!;
    expect(mark.getAttribute('title')).toBe('Privada: só você vê');
    // o leitor de tela ainda ouve o que o desenho quer dizer
    expect(words(mark)).toBe('Privada: só você vê.');
    expect(el.textContent).not.toContain('Ninguém foi avisado');
  });

  it('a análise pública leva o olho', async () => {
    fixture.componentInstance.open(review('r-hades', 'Hades'));
    await settle();
    expect(q('.meta .quem-ve')?.getAttribute('title')).toBe('Publicada: quem abre o seu mural vê');
  });

  it('quem vê a anotação está nos Detalhes: a privada, só você; a publicada, qualquer pessoa; a sem aviso, sem ir para o Feed', async () => {
    fixture.componentInstance.open(note('n-mercado', 'Mercado', { private: true }));
    await settle();
    // na folha, nada da linha da data de antes (PLANO-LEITURA-UNIFICADA.md, D7)
    expect(q('.body .meta')).toBeNull();
    await openDetails();
    expect(words(det('quem'))).toBe('Quem vêSó você');

    fixture.componentInstance.open(note('n-mercado-2', 'Mercado'));
    await settle();
    await openDetails();
    expect(words(det('quem'))).toBe('Quem vêQualquer pessoa vê no seu mural');

    fixture.componentInstance.open(note('n-mercado-3', 'Mercado', { quiet: true }));
    await settle();
    await openDetails();
    expect(words(det('quem'))).toContain('sem ir para o Feed');
  });

  it('a ficha de outra pessoa não diz quem vê (só o dono sabe)', async () => {
    fixture.componentInstance.open(review('r-hades', 'Hades', { private: true }), 'Ana');
    await settle();
    expect(q('.quem-ve')).toBeNull();
    expect(q('app-more-menu')).toBeNull();
    expect(words(q('.foot p'))).toBe('Resenha de Ana');
  });

  it('o pé de quem visita: "de quem é" na voz do pé, com o nome do perfil nas mesmas maiúsculas, e o Fechar na ponta direita', async () => {
    fixture.componentInstance.open(review('r-hades', 'Hades'), 'Ana', [], false, 'ANA1-0000');
    await settle();
    const de = q('.foot > p:not(.pe-feita)')!;
    expect(getComputedStyle(de).textTransform).toBe('uppercase');
    expect(getComputedStyle(de.querySelector('.dono-link')!).textTransform).toBe('uppercase');
    const pe = q('.foot')!.getBoundingClientRect();
    const fechar = q('.foot > .btn-ink')!.getBoundingClientRect();
    // a folga da direita do pé, a mesma do Editar de quem escreveu (não colado ao texto)
    expect(pe.right - fechar.right).toBeLessThan(40);
    expect(fechar.left - de.getBoundingClientRect().right).toBeGreaterThan(100);
  });

  it('a nota é a nota: sem "dada na mão", sem a média que daria e sem a conta sem os bônus, para o dono e para quem visita', async () => {
    const bonuses = [{ id: 'trilha-sonora', label: 'Trilha sonora incrível', kind: 'favor' as const }];
    const r = review('r-hades', 'Hades', { bonuses, finalOverride: 6 });
    for (const owner of [undefined, 'Ana']) {
      fixture.componentInstance.open(r, owner);
      await settle();
      const page = words(q('article.ficha'));
      expect(q('app-judge-label')).withContext(owner ?? 'dono').not.toBeNull();
      // os adesivos dos bônus continuam
      expect(qa('.bonus app-bonus-sticker').length).withContext(owner ?? 'dono').toBe(1);
      expect(page).withContext(owner ?? 'dono').not.toContain('na mão');
      expect(page).withContext(owner ?? 'dono').not.toContain('a média daria');
      expect(page).withContext(owner ?? 'dono').not.toContain('Sem eles');
      expect(q('.na-mao, .bonus-block .sem')).withContext(owner ?? 'dono').toBeNull();
    }
  });

  it('o pé da análise tem só o "Mais" e o Editar; o resto mora no menu do Mais', async () => {
    const reader = fixture.componentInstance;
    const removed: string[] = [];
    const revisits: string[] = [];
    reader.remove.subscribe((id) => removed.push(id));
    reader.revisit.subscribe((id) => revisits.push(id));
    // o Lado a lado só marca o que está no mural
    TestBed.inject(ReviewStore).add(review('r-hades', 'Hades'));
    reader.open(review('r-hades', 'Hades'));
    await settle();

    const foot = q('.foot')!;
    expect(qa('.foot .actions button').map(words)).toEqual(['Editar']);
    expect(foot.textContent).not.toContain('Remover do mural');

    const items = await openMore();
    expect(items.map(words)).toEqual(['Escrever rejogada', 'Lado a lado', 'Link da ficha', 'Salvar como PDF', 'Remover do mural']);
    // o Lado a lado é um ligar e desligar; o link abre uma folha; o que apaga vai por último, na tinta vermelha
    expect(items[1].getAttribute('role')).toBe('menuitemcheckbox');
    expect(items[1].getAttribute('aria-checked')).toBe('false');
    expect(items[2].getAttribute('aria-haspopup')).toBe('dialog');
    expect(items[3].classList.contains('perigo')).toBeFalse();
    expect(items[4].classList.contains('perigo')).toBeTrue();

    items[1].click();
    await settle();
    expect(TestBed.inject(SideBySide).has('r-hades')).toBeTrue();
    expect((await openMore())[1].getAttribute('aria-checked')).toBe('true');

    (await openMore())[0].click();
    await settle();
    expect(revisits).toEqual(['r-hades']);

    (await openMore())[4].click();
    await settle();
    expect(removed).toEqual(['r-hades']);
    // escolher fecha o menu
    expect(q('app-more-menu .menu-contexto:popover-open')).toBeNull();
  });

  it('a rejogada não oferece o Lado a lado', async () => {
    fixture.componentInstance.open(review('r-hades-2', 'Hades', { revisitOf: 'r-hades' }));
    await settle();
    expect((await openMore()).map(words)).toEqual(['Escrever rejogada', 'Link da ficha', 'Salvar como PDF', 'Remover do mural']);
  });

  it('a anotação deixa o Finalizar à mão; fixar, compartilhar e apagar ficam no "Mais"', async () => {
    const store = TestBed.inject(ReviewStore);
    const n = note('n-mercado', 'Mercado');
    store.add(n);
    fixture.componentInstance.open(store.get('n-mercado')!);
    await settle();

    expect(qa('.foot .actions button').map(words)).toEqual(['Finalizar', 'Editar']);
    const items = await openMore();
    expect(items.map(words)).toEqual(['Fixar no topo', 'Compartilhar', 'Link da anotação', 'Salvar como PDF', 'Apagar anotação']);
    expect(items[1].getAttribute('aria-haspopup')).toBe('dialog');

    items[0].click();
    await settle();
    expect(store.get('n-mercado')?.noteRank).toBe('fixada');
    // os Detalhes dizem o lugar dela no mural, e o Mais oferece desafixar
    await openDetails();
    expect(words(det('data'))).toContain('fixada no topo');
    q<HTMLButtonElement>('.etq-trilho[data-trilho="detalhes"]')!.click();
    await settle();
    expect((await openMore())[0].textContent?.trim()).toBe('Desafixar');
  });

  it('as tarefas feitas viram a conta no texto, que se abre tocando nela (sem botão à parte)', async () => {
    fixture.componentInstance.open(note('n-mercado', 'Mercado'));
    await settle();
    expect(el.textContent).not.toContain('Mostrar a tarefa feita');
    const folded = q<HTMLButtonElement>('.text .resumo-btn')!;
    expect(words(folded)).toContain('1 tarefa feita');
    folded.click();
    await settle();
    expect(q('.text .resumo-btn')).toBeNull();
    expect(el.querySelector('.text')?.textContent).toContain('Leite');
  });

  it('a conta das tarefas fica nos Detalhes, com um gomo por tarefa', async () => {
    fixture.componentInstance.open(note('n-mercado', 'Mercado'));
    await settle();
    await openDetails();
    expect(words(det('tarefas'))).toBe('Tarefas1 de 2 feitas');
    expect(qa('app-reader-details .gomos i').map((i) => i.classList.contains('acesa'))).toEqual([true, false]);
  });

  it('a finalizada não leva mais o carimbo redondo, nem na capa nem na barra (PLANO-SELO-FINALIZADA.md)', async () => {
    fixture.componentInstance.open(note('n-mercado', 'Mercado', { doneAt: '2026-01-02T10:00:00.000Z' }));
    await settle();
    expect(q('app-done-stamp')).toBeNull();
    expect(q('.carimbo')).toBeNull();
    await openDetails();
    expect(words(det('data'))).toContain('finalizada em 2 de janeiro de 2026');
  });

  it('o "Mais" é o menu do site (o nome da anotação no alto, o apagar depois da costura), e o botão abre e fecha', async () => {
    fixture.componentInstance.open(note('n-mais', 'Mercado'));
    await settle();
    const botao = q<HTMLButtonElement>('app-more-menu .mais')!;
    const items = await openMore();
    const menu = q('app-more-menu .menu-contexto:popover-open')!;
    expect(menu.querySelector('.legenda')!.textContent).toContain('Mercado');
    // o apagar sozinho na última leva, depois da costura
    const levas = [...menu.querySelectorAll('.leva')];
    expect(levas.at(-1)!.classList).toContain('costurada');
    expect(levas.at(-1)!.querySelectorAll('.escolha').length).toBe(1);
    expect(levas.at(-1)!.querySelector('.escolha.perigo')).toBe(items.at(-1)!);
    expect(botao.getAttribute('aria-expanded')).toBe('true');
    expect(botao.getAttribute('aria-controls')).toBe(menu.id);
    // o mouse no botão com o menu aberto: o aperto fecha (o menu ouve o aperto fora dele) e o clique não reabre
    botao.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
    botao.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    await settle();
    expect(q('app-more-menu .menu-contexto:popover-open')).toBeNull();
    expect(botao.getAttribute('aria-expanded')).toBe('false');
    // e o próximo clique abre de novo
    botao.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
    botao.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    await settle();
    expect(q('app-more-menu .menu-contexto:popover-open')).not.toBeNull();
  });

  it('o "Mais" anda pelas setas (parando nas pontas) e o Esc fecha só o menu, com o foco de volta no botão', async () => {
    fixture.componentInstance.open(review('r-hades', 'Hades'));
    await settle();
    const items = await openMore();
    // o menu leva o foco ao primeiro caminho depois de desenhar e medir: esperar ele chegar, senão as teclas abaixo
    // saem antes dele
    for (let i = 0; i < 50 && document.activeElement !== items[0]; i++) await wait(10);
    expect(document.activeElement).toBe(items[0]);
    const key = (k: string) => (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    key('ArrowDown');
    expect(document.activeElement).toBe(items[1]);
    key('End');
    expect(document.activeElement).toBe(items[items.length - 1]);
    // como todo menu do site (ui/context-menu.ts): as setas param nas pontas
    key('ArrowDown');
    expect(document.activeElement).toBe(items[items.length - 1]);
    key('Home');
    expect(document.activeElement).toBe(items[0]);

    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    (document.activeElement as HTMLElement).dispatchEvent(esc);
    await settle();
    expect(esc.defaultPrevented).toBeTrue();
    expect(q('app-more-menu .menu-contexto:popover-open')).toBeNull();
    expect(document.activeElement).toBe(q('app-more-menu .mais'));
    expect(el.querySelector('dialog')!.open).toBeTrue();
  });

  it('veio por um link: a volta é a seta na ponta da faixa, com o nome de onde veio', async () => {
    // (uma que não está no seu mural, como a ficha de outra pessoa colada numa sua: volta como foi vista)
    const from = note('n-tudo', 'Lista de tudo');
    fixture.componentInstance.open(note('n-mercado', 'Mercado'), null, [], false, null, from);
    await settle();
    const back = q('header.head .voltar-elo')!;
    expect(back.getAttribute('aria-label')).toBe('Voltar para “Lista de tudo”');
    back.click();
    await settle();
    expect(q('#leitura-titulo')?.textContent?.trim()).toBe('Lista de tudo');
    expect(q('.voltar-elo')).toBeNull();
  });

  it('a de onde veio foi apagada (em outro aparelho): o Voltar pula ela, para a de antes, e some sem nenhuma', async () => {
    const store = TestBed.inject(ReviewStore);
    const tudo = note('n-tudo', 'Lista de tudo', { text: '[[Feira]]' });
    const feira = note('n-feira', 'Feira', { text: '[[Mercado]]' });
    const mercado = note('n-mercado', 'Mercado');
    for (const n of [tudo, feira, mercado]) store.add(n);
    fixture.componentInstance.open(feira, null, [], false, null, tudo);
    await settle();
    // o link "[[Mercado]]" do texto da Feira
    q<HTMLElement>('.elo[role="link"]')!.click();
    await settle();
    expect(q('#leitura-titulo')?.textContent?.trim()).toBe('Mercado');
    expect(q('header.head .voltar-elo')!.getAttribute('aria-label')).toBe('Voltar para “Feira”');
    store.remove('n-feira');
    await settle();
    expect(q('header.head .voltar-elo')!.getAttribute('aria-label')).toBe('Voltar para “Lista de tudo”');
    // renomeada no caminho: o Voltar diz o nome de agora
    store.update({ ...store.get('n-tudo')!, game: { ...tudo.game, name: 'Tudo da casa' } });
    await settle();
    expect(q('header.head .voltar-elo')!.getAttribute('aria-label')).toBe('Voltar para “Tudo da casa”');
    q<HTMLElement>('header.head .voltar-elo')!.click();
    await settle();
    expect(q('#leitura-titulo')?.textContent?.trim()).toBe('Tudo da casa');
    expect(q('.voltar-elo')).toBeNull();

    fixture.componentInstance.open(mercado, null, [], false, null, store.get('n-tudo')!);
    await settle();
    expect(q('.voltar-elo')).not.toBeNull();
    store.remove('n-tudo');
    await settle();
    expect(q('.voltar-elo')).toBeNull();
  });

  it('o grupo e as tags estão nos Detalhes (sem a orelha de cima), cada tag com o quadradinho da cor dela', async () => {
    fixture.componentInstance.open(note('n-mercado', 'Mercado', { category: 'Casa', tags: ['Feira'] }));
    await settle();
    expect(q('.orelha-grupo')).toBeNull();
    await openDetails();
    expect(words(det('grupo'))).toBe('GrupoCasa');
    expect(words(det('tags'))).toBe('TagsTags: FeiraFeira');
    expect(q('app-reader-details app-wish-tags')!.classList).toContain('tom-papel');

    // sem grupo, sem a linha
    fixture.componentInstance.open(note('n-mercado-2', 'Mercado'));
    await settle();
    await openDetails();
    expect(det('grupo')).toBeNull();
    expect(det('tags')).toBeNull();
  });

  it('a pasta da anotação está nos Detalhes, e tocar nela abre a parede nela', async () => {
    TestBed.inject(Settings).setNotesConfig({ folders: [{ id: 'phistoria01', group: 'estudos', name: 'História', parent: null }] });
    fixture.componentInstance.open(note('n-revol', 'Revolução Francesa', { category: 'Estudos', folder: 'phistoria01' }));
    await settle();
    await openDetails();
    expect(words(det('pasta'))).toBe('PastaHistória');
    const go = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    det('pasta')!.querySelector<HTMLButtonElement>('.elo')!.click();
    expect(go).toHaveBeenCalled();
    fixture.componentInstance.open(note('n-revol-2', 'Era Vargas', { category: 'Estudos' }));
    await settle();
    await openDetails();
    expect(det('pasta')).toBeNull();
  });

  it('a anotação no quadro do Kanban diz a coluna, a importância e o status; tocar na coluna abre o quadro', async () => {
    const store = TestBed.inject(ReviewStore);
    store.add(note('n-mercado', 'Mercado', { category: 'Casa' }));
    const kanban = TestBed.inject(KanbanStore);
    const id = boardIdFor('Casa');
    const board = freshBoard('Casa');
    kanban.state.update((st) => ({
      ...st,
      boards: [{ ...board, cards: [{ note: 'n-mercado', column: board.columns[1].id, importance: 'importante', status: 'Com o Caio' }] }],
    }));
    fixture.componentInstance.open(store.get('n-mercado')!);
    await settle();
    await openDetails();
    const line = det('kanban')!;
    expect(words(line.querySelector('.coluna'))).toBe('Coluna: Fazendo');
    expect(words(line.querySelector('.prioridade'))).toBe('Importância: Importante');
    // a seta de prioridade: importante são duas setinhas para cima
    expect(line.querySelectorAll('.prioridade .seta path').length).toBe(2);
    expect(line.querySelector('.prioridade .seta')!.classList).not.toContain('desce');
    expect(words(line)).toContain('Observação: “Com o Caio”');

    const router = TestBed.inject(Router);
    const go = spyOn(router, 'navigate').and.resolveTo(true);
    line.querySelector<HTMLButtonElement>('.coluna')!.click();
    expect(go).toHaveBeenCalledWith(['/anotacoes/kanban', id]);
  });

  it('a carta dos Estudos: o baralho (e quantos mais), o nível e quando volta; o baralho abre nos Estudos', async () => {
    const study = TestBed.inject(StudyStore);
    const kanji = study.addDeck('Kanjis', 'amarelo', null, undefined, 'Estudos');
    const extra = study.addDeck('Revisão', 'azul', null, undefined, 'Estudos');
    // a carta só vale nos baralhos do grupo da anotação, que está no mural
    const r = note('n-sol', 'Sol', { category: 'Estudos' });
    TestBed.inject(ReviewStore).reviews.update((list) => [...list, r]);
    study.addCard(r.id, [kanji, extra], { title: '日' });
    fixture.componentInstance.open(r);
    await settle();
    await openDetails();
    // a carta nunca estudada não repete o nível ("Desconhecido"): o "ainda não estudado" já diz
    expect(words(det('flashcards'))).toBe('FlashcardsKanjise mais 1ainda não estudado');
    const go = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    det('flashcards')!.querySelector<HTMLButtonElement>('.elo')!.click();
    expect(go).toHaveBeenCalledWith(`/anotacoes/estudos/${studyGroupId('Estudos')}/${kanji}`);
  });

  it('os lembretes do Calendário em que a anotação foi presa: o mais perto, e o "e mais N" mostra os outros', async () => {
    const calendar = TestBed.inject(CalendarStore);
    calendar.today.set('2026-10-19');
    const base = { color: 'azul' as const, notes: ['n-mercado'], skip: [], createdAt: '2026-10-01T00:00:00.000Z', at: '2026-10-01T00:00:00.000Z' };
    calendar.state.set({
      reminders: [
        { ...base, id: 'rfeira0001', title: 'Feira', date: '2026-10-20', time: '08:30' },
        { ...base, id: 'rmercado01', title: 'Mercado grande', date: '2026-11-02' },
        { ...base, id: 'routra0001', title: 'De outra', date: '2026-10-19', notes: ['n-outra'] },
      ],
      removed: {},
    });
    fixture.componentInstance.open(note('n-mercado', 'Mercado'));
    await settle();
    await openDetails();
    expect(words(det('agenda'))).toBe('AgendaAmanhã, 8h30 Feira · e mais 1');
    det('agenda')!.querySelector<HTMLButtonElement>('.mais')!.click();
    await settle();
    expect(qa('app-reader-details .lembrete .miudo').map(words)).toEqual(['Feira', 'Mercado grande']);

    const go = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    det('agenda')!.querySelector<HTMLButtonElement>('.lembrete .elo')!.click();
    expect(go).toHaveBeenCalledWith(['/extras/calendario'], { queryParams: { vista: 'dia', dia: '2026-10-20' } });
  });

  it('com a Pauta na leitura nos Ajustes, volta a folha pautada: as linhas claras, tudo em linhas inteiras e a letra 6px abaixo', async () => {
    const settings = TestBed.inject(Settings);
    settings.rulingReader.set(true);
    try {
      fixture.componentInstance.open(note('n-pautada', 'Feira', { text: ['Pão', '', 'Queijo', 'Solto `cod`', '## Logo depois', '- Leite', '  Corpo do item', '- Ovos'].join('\n') }));
      await settle();
      const box = q('.text[data-citavel]')!;
      expect(box.classList).toContain('pautada');
      const style = getComputedStyle(box);
      const line = parseFloat(style.lineHeight);
      // 0,2 (a do editor é 0,32); o navegador guarda a transparência em 1/255
      expect(Number(/rgba\(64, 110, 190, ([\d.]+)\)/.exec(style.backgroundImage)?.[1])).toBeCloseTo(0.2, 2);
      expect(style.paddingTop).toBe(style.backgroundPositionY);
      // o texto comum desce 6px para sentar na linha (a coluna larga); o título não
      expect(getComputedStyle(qa('.linha.paragrafo').find((e) => words(e) === 'Pão')!).top).toBe('6px');
      expect(getComputedStyle(qa('.titulo')[0]).top).not.toBe('6px');
      // sem os respiros da folha lisa: a linha em branco inteira, o título sem margem, o item sem afastar
      const vazia = qa('.text .linha.paragrafo').find((e) => !e.textContent)!;
      expect(vazia.offsetHeight / line).toBeCloseTo(1, 1);
      expect(getComputedStyle(qa('.titulo')[0]).marginTop).toBe('0px');
      expect(getComputedStyle(qa('.lista > li').find((e) => words(e).startsWith('Leite'))!).marginBottom).toBe('0px');
      // o código na linha desce até a linha da pauta
      expect(getComputedStyle(q('.text code.cod')!).top).toBe('2px');
      // e a tachinha continua fora (ela é da ficha pregada, não da pauta)
      expect(q('app-pin')).toBeNull();
    } finally {
      settings.rulingReader.set(false);
      // o ajuste se grava num efeito: sem rodá-lo, o ligado ficava guardado para os testes seguintes
      TestBed.tick();
    }
  });

  it('a divisória é um traço fino que some nas pontas: na folha lisa, só a altura do traço com ar dos dois lados; com a pauta, uma linha inteira', async () => {
    const settings = TestBed.inject(Settings);
    const texto = ['Antes', '', '---', '', 'Depois', '## Título', '---', 'Fim'].join('\n');
    const medir = async (id: string) => {
      fixture.componentInstance.open(note(id, 'Divisórias', { text: texto }));
      await settle();
      const line = ritmoDe(q('.text[data-citavel]')!);
      const [solta, depoisDoTitulo] = qa('.text .divisoria');
      const vazias = qa('.text .linha.paragrafo').filter((e) => !e.textContent);
      const s = getComputedStyle(solta);
      return { line, s, solta, depoisDoTitulo, vazias };
    };
    // a folha lisa: 8px de traço, pouco mais de meia linha de ar em cima e embaixo, um terço logo depois de um
    // título, e as linhas em branco encostadas nela não somam mais ar
    const lisa = await medir('n-div-lisa');
    expect(lisa.solta.offsetHeight).toBe(8);
    expect(parseFloat(lisa.s.marginTop) / lisa.line).toBeCloseTo(0.54, 2);
    expect(parseFloat(lisa.s.marginBottom) / lisa.line).toBeCloseTo(0.54, 2);
    expect(parseFloat(getComputedStyle(lisa.depoisDoTitulo).marginTop) / lisa.line).toBeCloseTo(0.33, 2);
    expect(lisa.vazias.length).toBe(2);
    expect(lisa.vazias.map((e) => e.offsetHeight)).toEqual([0, 0]);
    // o traço: esmaecido, numa máscara com o degradê do próprio traço (some nas pontas)
    expect(Number(lisa.s.opacity)).toBeCloseTo(0.34, 2);
    expect(lisa.s.maskImage || lisa.s.getPropertyValue('-webkit-mask-image')).toContain('linearGradient');
    el.querySelector('dialog')?.close();
    settings.rulingReader.set(true);
    try {
      // com a pauta: a divisória e as linhas em branco em linhas inteiras dela, sem margem (o passo não quebra)
      const pauta = await medir('n-div-pauta');
      expect(pauta.solta.offsetHeight / pauta.line).toBeCloseTo(1, 1);
      expect(pauta.s.marginTop).toBe('0px');
      expect(pauta.s.marginBottom).toBe('0px');
      expect(getComputedStyle(pauta.depoisDoTitulo).marginTop).toBe('0px');
      expect(pauta.vazias.map((e) => Math.round(e.offsetHeight / pauta.line))).toEqual([1, 1]);
    } finally {
      settings.rulingReader.set(false);
      TestBed.tick();
    }
  });

  it('a Fala: na folha lisa, os vãos da leitura do laboratório; com a pauta, o balão fechado em duas linhas e o nome numa linha dela', async () => {
    const settings = TestBed.inject(Settings);
    const texto = ['## O diálogo', '---', '> [!fala|lilas]- Mio: おはよう', '> [!fala|verde]- Kenta: うん', '> [!fala|verde]- Kenta: 元気？', '> [!nota] Cena', '> a', '> [!fala|lilas]- Mio: 元気！'].join('\n');
    const medir = async (id: string) => {
      fixture.componentInstance.open(note(id, 'Conversa', { text: texto }));
      await settle();
      const line = parseFloat(getComputedStyle(q('.text[data-citavel]')!).lineHeight);
      const falas = qa('.text .cartao.fala');
      return { line, falas, ar: falas.map((f) => getComputedStyle(f).marginTop) };
    };
    const lisa = await medir('n-fala-lisa');
    // a primeira depois da divisória, a que muda de pessoa, a mesma pessoa e a que vem depois de um card
    expect(lisa.ar).toEqual(['38.4px', '36.8px', '4.8px', '39.2px']);
    el.querySelector('dialog')?.close();
    settings.rulingReader.set(true);
    try {
      const pauta = await medir('n-fala-pauta');
      const passo = (px: number) => px / pauta.line;
      // o balão fechado tem as duas linhas do card, e o ar de cima (o nome) uma linha inteira
      // (a da mesma pessoa dá o vão de dentro dela: com ele, as mesmas duas linhas)
      for (const f of pauta.falas) {
        const vao = f.classList.contains('mesma') ? parseFloat(getComputedStyle(f).marginTop) : 0;
        expect(passo(f.offsetHeight + vao)).withContext(f.textContent!).toBeCloseTo(2, 1);
      }
      for (const i of [0, 1, 3]) expect(passo(parseFloat(pauta.ar[i]))).withContext(`fala ${i}`).toBeCloseTo(1, 2);
      // a mesma pessoa: o vão sai de dentro do balão, então o balão de baixo começa e acaba numa linha da pauta
      const [, kenta, deNovo] = pauta.falas;
      // (pelo layout: a ficha pode estar chegando, inclinada ou em escala, o que muda o retângulo na tela)
      expect(passo(deNovo.offsetTop + deNovo.offsetHeight - kenta.offsetTop - kenta.offsetHeight)).toBeCloseTo(2, 1);
    } finally {
      settings.rulingReader.set(false);
      TestBed.tick();
    }
  });

  it('o miolo da ★ Final: as listas penduradas na margem, o terceiro título um rótulo cinza, o card justo e pastel; com a pauta, tudo volta às linhas inteiras', async () => {
    const settings = TestBed.inject(Settings);
    const texto = ['## Antes de ir', '- Um', '- Dois', '', '### Onde comer', '> [!dica] Dica', '> dentro', '> [!dica] Outra', '> mais', 'Depois', '1. Primeiro'].join('\n');
    const medir = async (id: string) => {
      fixture.componentInstance.open(note(id, 'Miolo', { text: texto }));
      await settle();
      const box = q('.text[data-citavel]')!;
      const [a, b] = qa('.text .cartao');
      return {
        box,
        line: ritmoDe(box),
        font: parseFloat(getComputedStyle(box).fontSize),
        t2: qa('.titulo').find((e) => words(e) === 'Antes de ir')!,
        t3: qa('.titulo').find((e) => words(e) === 'Onde comer')!,
        lista: q('.text app-rich-text > .lista:not(.numerada)')!,
        numerada: q('.text app-rich-text > .lista.numerada')!,
        a,
        b,
        depois: qa('.linha.paragrafo').find((e) => words(e) === 'Depois')!,
      };
    };
    const lisa = await medir('n-miolo-lisa');
    // a lista recua o lugar do marcador: o texto do item na beirada do texto, embaixo do título (no celular, sem
    // margem para pendurar, ela fica na coluna)
    const estreita = matchMedia('(max-width: 600px)').matches;
    const recuo = (l: HTMLElement) => parseFloat(getComputedStyle(l).marginLeft) + parseFloat(getComputedStyle(l.querySelector('li')!).paddingLeft);
    if (estreita) {
      expect(getComputedStyle(lisa.lista).marginLeft).toBe('0px');
    } else {
      expect(recuo(lisa.lista)).toBeCloseTo(0, 1);
      expect(recuo(lisa.numerada)).toBeCloseTo(0, 1);
      // e os dois primeiros títulos maiores, como na Final
      expect(getComputedStyle(lisa.box).getPropertyValue('--t2-mais').trim()).toBe('1.09');
    }
    // o terceiro: pequeno, espaçado, a 62% da tinta do texto, na altura da letra
    const t3 = getComputedStyle(lisa.t3);
    expect(parseFloat(t3.fontSize) / lisa.font).toBeCloseTo(0.75, 2);
    expect(parseFloat(t3.letterSpacing) / parseFloat(t3.fontSize)).toBeCloseTo(0.12, 2);
    expect(t3.color).toMatch(/[/,] 0\.62\)$/);
    expect(parseFloat(t3.marginTop) / lisa.line).toBeCloseTo(0.94, 2);
    expect(lisa.t3.offsetHeight).toBeLessThan(lisa.line);
    // o card: a faixa justa (0,55 / 0,5rem) e a folha clara (1 / 0,7rem), sem fio entre os dois seguidos
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const topo = getComputedStyle(lisa.a.querySelector('.cartao-topo')!);
    const corpo = getComputedStyle(lisa.a.querySelector('.cartao-corpo')!);
    expect(parseFloat(topo.paddingTop) / rem).toBeCloseTo(0.55, 2);
    expect(parseFloat(topo.paddingBottom) / rem).toBeCloseTo(0.5, 2);
    expect(parseFloat(corpo.paddingLeft) / rem).toBeCloseTo(1, 2);
    expect(parseFloat(corpo.paddingBottom) / rem).toBeCloseTo(0.7, 2);
    expect(getComputedStyle(lisa.b, '::before').content).toBe('none');
    // e um respiro curto depois dele
    expect(parseFloat(getComputedStyle(lisa.depois).marginTop) / rem).toBeCloseTo(0.4, 2);
    el.querySelector('dialog')?.close();
    settings.rulingReader.set(true);
    try {
      const pauta = await medir('n-miolo-pauta');
      // com a pauta, os títulos e os cards em linhas inteiras dela, sem margem (o passo não quebra)
      for (const t of [pauta.t2, pauta.t3]) {
        expect(getComputedStyle(t).marginTop).withContext(words(t)).toBe('0px');
        expect(t.offsetHeight / pauta.line).withContext(words(t)).toBeCloseTo(1, 1);
      }
      expect(getComputedStyle(pauta.depois).marginTop).toBe('0px');
      for (const c of [pauta.a, pauta.b]) {
        const h = c.offsetHeight / pauta.line;
        expect(Math.abs(h - Math.round(h))).toBeLessThan(0.05);
      }
      // e a lista continua pendurada (ela não muda o passo)
      if (!estreita) expect(recuo(pauta.lista)).toBeCloseTo(0, 1);
    } finally {
      settings.rulingReader.set(false);
      TestBed.tick();
    }
  });

  it('o texto vai de uma beirada da folha à outra: nenhum vão em branco à direita das linhas', async () => {
    const longo = 'Vamos supor que vou viajar e não quero ter que lidar com meus flashcards por um mês inteiro. '.repeat(4);
    fixture.componentInstance.open(note('n-largo', 'Viagem', { text: `${longo}\n\nCurta.` }));
    await settle();
    const body = q('.body')!;
    const text = q<HTMLElement>('.text[data-citavel]')!;
    const pad = getComputedStyle(body);
    // a largura de layout (a ficha aberta pode estar inclinada ou chegando, o que muda o retângulo na tela)
    const folha = body.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight);
    // o texto enche a largura que a folha dá (era 68ch, e sobrava um vão de ~150px à direita); a folha tem a medida
    // da coluna (PLANO-LEITURA-UNIFICADA.md), então o teto dela nunca deixa vão
    expect(text.offsetWidth).toBeCloseTo(folha, 0);
    // e a linha comprida quebra perto da beirada, não antes: a letra mais à direita fica no último décimo
    const linha = qa('.text .linha.paragrafo').find((e) => words(e).startsWith('Vamos'))!;
    const range = document.createRange();
    range.selectNodeContents(linha);
    const caixa = text.getBoundingClientRect();
    const maisLonge = Math.max(...[...range.getClientRects()].map((r) => r.right));
    expect((caixa.right - maisLonge) / caixa.width).toBeLessThan(0.1);
  });

  it('a folha da leitura é papel liso, no ritmo da ★ Final: um respiro entre parágrafos, o ar do título todo em cima, os marcadores em cinza e a caixinha da tarefa 3px acima', async () => {
    fixture.componentInstance.open(note('n-mercado', 'Mercado', { text: ['Pão', '', 'Queijo', '', '# Feira', '- Leite', '  Corpo do item', '- Ovos', 'Solto `cod`', '## Logo depois', '1. Um', '---', '- [ ] Lavar o carro'].join('\n') }));
    await settle();
    const box = q('.text[data-citavel]')!;
    const style = getComputedStyle(box);
    const line = ritmoDe(box);
    // a linha do texto mais junta que o ritmo (o dono, 02/dez), e de um parágrafo ao outro a mesma distância de antes:
    // a linha e o respiro somam 1,39 do ritmo
    expect(parseFloat(style.lineHeight) / line).toBeCloseTo(0.8, 2);
    // o código na linha não desce para a pauta que não há: um tico acima, alinhado com o texto
    expect(getComputedStyle(q('.text code.cod')!).top).toBe('-1px');
    // sem pauta: nenhum risco no fundo, e o texto no lugar dele (nada desce para sentar numa linha)
    expect(style.backgroundImage).toBe('none');
    // e sem tachinha: a folha aberta é um documento, não a ficha pregada no mural
    expect(q('app-pin')).toBeNull();
    const pao = qa('.linha.paragrafo').find((e) => words(e) === 'Pão')!;
    expect(getComputedStyle(pao).top).toBe('0px');
    // a linha em branco entre parágrafos é um respiro (1,06rem no ritmo de 1,8rem: o 0,7rem de antes mais o que a linha
    // do texto encolheu); a de antes do título some, e o ar dela vai para cima do título. A altura de layout: a folha
    // pode estar chegando, numa escala
    const vazias = qa('.text .linha.paragrafo').filter((e) => !e.textContent);
    expect(vazias.length).toBe(2);
    expect(vazias[0].offsetHeight / line).toBeCloseTo(0.59, 1);
    // de "Pão" a "Queijo", a mesma distância de antes da linha mais junta (1,39 do ritmo)
    const queijo = qa('.linha.paragrafo').find((e) => words(e) === 'Queijo')!;
    expect((queijo.offsetTop - pao.offsetTop) / line).toBeCloseTo(1.39, 1);
    expect(vazias[1].offsetHeight).toBe(0);
    const feira = qa('.titulo').find((e) => words(e) === 'Feira')!;
    expect(parseFloat(getComputedStyle(feira).marginTop) / line).toBeCloseTo(1.17, 2);
    // o título sem linha em branco antes: o mesmo ar em cima, e respiro generoso embaixo da linha automática (claro e escuro)
    const logo = qa('.titulo').find((e) => words(e) === 'Logo depois')!;
    const cima = parseFloat(getComputedStyle(logo).marginTop);
    const baixo = parseFloat(getComputedStyle(logo).marginBottom);
    expect(cima / line).toBeCloseTo(1.17, 2);
    expect(baixo / line).toBeCloseTo(0.85, 2);
    expect(cima).toBeGreaterThan(baixo);
    // na altura da letra dele, sem ocupar uma linha inteira
    expect(parseFloat(getComputedStyle(logo).lineHeight) / parseFloat(getComputedStyle(logo).fontSize)).toBeCloseTo(1.2, 2);
    // o item com algo embaixo se afasta do próximo, e entre dois itens um fio de ar
    const leite = qa('.lista > li').find((e) => words(e).startsWith('Leite'))!;
    expect(parseFloat(getComputedStyle(leite).marginBottom) / line).toBeCloseTo(0.25, 2);
    const ovos = qa('.lista > li').find((e) => words(e) === 'Ovos')!;
    expect(parseFloat(getComputedStyle(ovos).marginTop) / line).toBeCloseTo(0.22, 2);
    // o mesmo ar entre a linha de texto e a lista
    expect(parseFloat(getComputedStyle(ovos.parentElement!.nextElementSibling!).marginTop) / line).toBeCloseTo(0.22, 2);
    // os marcadores um tom atrás do texto: o número em cinza, o ponto mais claro (da tinta do texto)
    // (o color-mix sai como color(srgb r g b / a))
    const alfa = (c: string) => Number(/(?:\/|,)\s*([\d.]+)\)$/.exec(c)?.[1] ?? 1);
    const numero = getComputedStyle(q('.numerada > li')!, '::before').color;
    const ponto = getComputedStyle(leite, '::before').color;
    expect(alfa(numero)).toBeCloseTo(0.55, 2);
    expect(alfa(ponto)).toBeCloseTo(0.42, 2);
    // a caixinha da tarefa sobe 3px para ficar no meio das letras
    const caixa = () => q('.tarefas input, .tarefas .caixa')!.getBoundingClientRect().top;
    const raised = caixa();
    box.style.setProperty('--caixa-sobe', '0px');
    expect(Math.round(caixa() - raised)).toBe(3);
    box.style.removeProperty('--caixa-sobe');
    expect(getComputedStyle(q('.divisoria')!).top).toBe('auto');
  });
});
