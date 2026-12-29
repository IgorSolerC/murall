import { provideZonelessChangeDetection, signal } from '@angular/core';
import { SPEECH } from '../core/voz';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Cloud } from '../core/cloud-config';
import { CloudAccount } from '../core/cloud-account';
import { LocalData } from '../core/local-data';
import { Settings } from '../core/settings';
import { Review, Stock, sanitizeReview } from '../core/review';
import { SHARED_AUTO } from '../core/shared-store';
import { CARD_ZOOM_MAX, CARD_ZOOM_MIN, ReviewReader, cardZoomFor } from './review-reader';
import { distanciaDeMatiz, matiz, matizPintado } from '../testing/matiz';
import { alargaJanela, devolveJanela } from '../testing/janela-larga';

/**
 * Os jeitos de ver a ficha aberta: a leitura de sempre, a tela cheia (só o nome e o texto, para ler
 * uma anotação comprida) e só a cartolina (a ficha como fica no mural, grande, no meio da tela). Os
 * dois botões ficam na faixa, antes do X.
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
  })!;
}

function note(id: string, name: string, extra: Partial<Review> = {}): Review {
  return review(id, name, { kind: 'anotacoes', scores: { final: 0 }, text: '- [ ] Pão\n- [x] Leite', ...extra });
}

/** Um texto comprido: 40 parágrafos, cada um numa linha da fonte. */
const LONG = Array.from({ length: 40 }, (_, i) => `Parágrafo ${i + 1}. A manhã começou com neblina, e o trem das nove já ia cheio de gente com mochila e câmera.`).join('\n\n');

describe('Os jeitos de ver a ficha aberta (ReviewReader)', () => {
  let fixture: ComponentFixture<ReviewReader>;
  let el: HTMLElement;
  /** Sem as animações de entrada (a folha que sobe, a vista que cresce): as medidas são as de repouso. */
  let still: HTMLStyleElement;

  beforeEach(() => {
    localStorage.clear();
    still = document.head.appendChild(document.createElement('style'));
    still.textContent = '*, *::backdrop { animation: none !important; transition: none !important; }';
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        // sem voz: a faixa é a de sempre em qualquer máquina (ouvir a nota tem o spec dele, voz-fita.spec)
        { provide: SPEECH, useValue: null },
        provideRouter([]),
        { provide: LocalData, useClass: MemoryData },
        { provide: SHARED_AUTO, useValue: false },
        { provide: Cloud, useValue: { ready: Promise.resolve(), config: signal({ api: 'https://api.teste', googleClientId: 'x' }) } },
        { provide: CloudAccount, useValue: { account: signal<{ codigo: string; nome: string } | null>(null), signedIn: signal(false), request: async () => ({}), refresh: async () => undefined } },
      ],
    });
    fixture = TestBed.createComponent(ReviewReader);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    devolveJanela();
    const d = el.querySelector('dialog');
    if (d?.open) fixture.componentInstance.close();
    still.remove();
    localStorage.clear();
  });

  const q = <T extends HTMLElement>(selector: string) => el.querySelector<T>(selector);
  const qa = (selector: string) => [...el.querySelectorAll<HTMLElement>(selector)];
  const wait = (ms = 0) => new Promise((res) => setTimeout(res, ms));
  const dialog = () => q<HTMLDialogElement>('dialog.reader')!;
  async function settle(): Promise<void> {
    await wait();
    fixture.detectChanges();
    await fixture.whenStable();
    await wait();
  }
  const band = (selector: string) => q<HTMLButtonElement>(`.faixa-nome ${selector}`)!;

  it('na faixa, antes do X, só o "Ver só a cartolina": a leitura já é a tela cheia (PLANO-LEITURA-UNIFICADA.md, D1)', async () => {
    fixture.componentInstance.open(note('n-1', 'Mercado'));
    await settle();
    const buttons = qa('.faixa-nome button');
    // o tamanho do texto (o A−, o número e o A+) vem antes, no grupo dele
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['Diminuir o texto', 'Texto em 100%: voltar a 100%', 'Aumentar o texto', 'Ler no escuro', 'Ver só a cartolina', 'Fechar']);
    expect(band('.ver-cartolina').title).toBe('Ver só a cartolina');
    expect(q('.ler-tela-cheia')).toBeNull();
    // menor que o X: só muda o jeito de ver
    expect(band('.ver-cartolina').querySelector('svg')!.getAttribute('width')).toBe('16');
    expect(band('.fecha').querySelector('svg')!.getAttribute('width')).toBe('22');
    // o traço do X tem a finura dos de 16px: 2 × 16/22 no desenho de 22
    expect(Number(band('.fecha').querySelector('svg')!.getAttribute('stroke-width'))).toBeCloseTo((2 * 16) / 22, 2);
    expect(q('.faixa-nome .vistas')?.getAttribute('role')).toBe('group');
  });

  it('com a nota aberta, a parede atrás fica desfocada e não rola; ao fechar, volta a rolar (o dono, 08/dez)', async () => {
    const html = document.documentElement;
    expect(getComputedStyle(html).overflowY).not.toBe('hidden');
    // (na suíte inteira, o que o karma escreve na página pode fazê-la rolar)
    const rolava = html.scrollHeight > html.clientHeight;
    fixture.componentInstance.open(note('n-1', 'Mercado'));
    await settle();
    expect(dialog().matches(':modal')).toBeTrue();
    expect(getComputedStyle(dialog(), '::backdrop').backdropFilter).toBe('blur(20px)');
    expect(getComputedStyle(html).overflowY).toBe('hidden');
    // a página que não rola: o vão da barra não é guardado (a folha não estreita)
    expect(getComputedStyle(html).scrollbarGutter).toBe(rolava ? 'stable' : 'auto');
    fixture.componentInstance.close();
    await settle();
    expect(getComputedStyle(html).overflowY).not.toBe('hidden');
  });

  it('com a parede rolando, a nota aberta guarda o vão da barra de rolagem: a parede não pula de lado', async () => {
    const alta = document.body.appendChild(Object.assign(document.createElement('div'), { style: 'height: 3000px' }));
    try {
      fixture.componentInstance.open(note('n-1', 'Mercado'));
      await settle();
      expect(getComputedStyle(document.documentElement).scrollbarGutter).toBe('stable');
    } finally {
      fixture.componentInstance.close();
      alta.remove();
    }
  });

  it('a leitura tem a faixa fina, a letra da ★ Final, e o pé fino com o trilho', async () => {
    fixture.componentInstance.open(note('n-1', 'Mercado', { category: 'Casa', tags: ['Feira'], doneAt: '2026-01-02T00:00:00.000Z' }));
    await settle();
    expect(dialog().classList.contains('lendo')).toBeTrue();
    expect(q('.foot')).not.toBeNull();
    expect(q('.trilho')).not.toBeNull();
    expect(q('app-done-stamp')).toBeNull();
    // a letra da anotação é 6% menor: a escala do papel "texto da anotação", --e-texto-nota em styles.scss
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const nota = 0.94;
    expect(innerWidth).toBeGreaterThan(600);
    expect(parseFloat(getComputedStyle(q('.text')!).fontSize)).toBeCloseTo(1.14 * rem * nota, 1);
    // o ritmo da Final (1,8rem), com a linha do texto mais junta (0,8 dele, o dono em 02/dez)
    const sonda = document.createElement('div');
    sonda.style.cssText = 'position:absolute;visibility:hidden;height:var(--ritmo)';
    q('.text')!.appendChild(sonda);
    expect(parseFloat(getComputedStyle(sonda).height) / rem).toBeCloseTo(1.8, 3);
    sonda.remove();
    expect(parseFloat(getComputedStyle(q('.text')!).lineHeight)).toBeCloseTo(1.8 * 0.8 * rem, 1);
    // a faixa fina (a barra da ★ Final, de 54px, com o nome na capa), com os botões do mesmo tamanho, inteiros nela
    const faixa = q('.faixa-nome')!.getBoundingClientRect();
    expect(faixa.height).toBeLessThanOrEqual(54);
    for (const b of qa('.faixa-nome .icon-btn')) {
      const r = b.getBoundingClientRect();
      expect(r.height).toBeCloseTo(44, 0);
      expect(r.top).toBeGreaterThanOrEqual(faixa.top);
      expect(r.bottom).toBeLessThanOrEqual(faixa.bottom);
    }
    // o pé (PLANO-PE-DA-LEITURA.md, rodada 2): a barra de 54px, irmã da de cima, com os botões de 38px (no mouse)
    expect(q('.foot .btn-ink')!.getBoundingClientRect().height).toBeCloseTo(38, 0);
    expect(q('.foot')!.getBoundingClientRect().height).toBeCloseTo(54, 0);
  });

  // PLANO-PE-DA-LEITURA.md, rodada 2 (o dono, 07/dez): o pé tinha quatro vozes, desenhos de 18 a 20px e o Editar amarelo
  it('o pé fala numa voz só, com os desenhos de 16px da barra de cima, e o Editar sem o amarelo (claro e escuro)', async () => {
    for (const escura of [false, true]) {
      TestBed.inject(Settings).readerDark.set(escura);
      try {
        fixture.componentInstance.open(note('n-voz-' + escura, 'Mercado', { doneAt: '2026-01-02T12:00:00.000Z' }));
        await settle();
        const pe = q('.foot')!;
        const botoes = [q('app-more-menu .mais')!, q('.foot .finalizar')!, q('.foot .actions .btn-ink')!];
        const fonte = getComputedStyle(botoes[0]);
        for (const b of [...botoes, q('.foot .pe-feita')!]) {
          const c = getComputedStyle(b);
          expect(c.fontFamily).withContext(b.className).toBe(fonte.fontFamily);
          expect(c.fontSize).withContext(b.className).toBe(fonte.fontSize);
          expect(c.textTransform).withContext(b.className).toBe('uppercase');
        }
        // os desenhos do tamanho dos da barra de cima (o visto do aviso também)
        for (const svg of [...pe.querySelectorAll<SVGElement>('.mais svg, .finalizar svg, .actions .btn-ink svg, .pe-feita .visto')]) {
          expect(svg.getBoundingClientRect().width).toBeCloseTo(16, 0);
        }
        // o Editar: a tinta do papel, num fundo leve dela (nada de amarelo, nada de bloco de tinta)
        const editar = getComputedStyle(q('.foot .actions .btn-ink')!);
        expect(editar.color).toBe(getComputedStyle(q('.par > article')!).color);
        expect(editar.boxShadow).toBe('none');
        // (no pé verde da finalizada, o fundo leve é do verde dela, não o cinza translúcido: PLANO-MATIZES.md)
        const verde = matiz(getComputedStyle(document.documentElement).getPropertyValue('--verde-feito'));
        expect(distanciaDeMatiz(matiz(editar.backgroundColor), verde)).withContext(editar.backgroundColor).toBeLessThan(3);
        // os discretos na tinta a 70%, como os da barra de cima
        expect(Number(getComputedStyle(q('.foot .finalizar')!).opacity)).toBeLessThan(0.8);
        expect(Number(getComputedStyle(q('app-more-menu .mais')!).opacity)).toBeLessThan(0.8);
      } finally {
        TestBed.inject(Settings).readerDark.set(false);
      }
    }
  });

  // PLANO-PE-DA-LEITURA.md, rodada 3 (o dono, 07/dez: "os botões de Detalhes e Comentários não precisam estar em caixas"):
  // deitado no pé (abaixo de 900px, a janela do test:ci, e com duas anotações) o trilho é dos botões do pé
  it('o trilho deitado no pé tem os desenhos de 16px do pé, sem a etiqueta de tinta, e o aceso num fundo leve (claro e escuro)', async () => {
    if (innerWidth >= 900) {
      pending('o trilho só deita no pé abaixo de 900px (o test:ci abre com 800px)');
      return;
    }
    for (const escura of [false, true]) {
      TestBed.inject(Settings).readerDark.set(escura);
      try {
        fixture.componentInstance.open(note('n-deitado-' + escura, 'Mercado', { stock: 'azul-escuro' }));
        await settle();
        const tinta = getComputedStyle(q('.par > article')!).color;
        const etiquetas = qa('.foot .etq-trilho').filter((b) => b.offsetWidth > 0);
        expect(etiquetas.length).toBeGreaterThan(0);
        for (const b of etiquetas) {
          const c = getComputedStyle(b);
          expect(c.backgroundColor).withContext(b.dataset['trilho'] ?? '').toBe('rgba(0, 0, 0, 0)');
          expect(c.boxShadow).toBe('none');
          expect(c.color).toBe(tinta);
          expect(Number(c.opacity)).toBeLessThan(0.8);
          expect(b.querySelector('svg')!.getBoundingClientRect().width).toBeCloseTo(16, 0);
          // da altura dos botões do pé
          expect(b.getBoundingClientRect().height).toBeCloseTo(q('.foot .actions .btn-ink')!.getBoundingClientRect().height, 0);
        }
        // a fileira não fica torta, como a das etiquetas dos cards
        expect(getComputedStyle(q('.foot .trilho')!).rotate).toBe('none');
        // a da folha aberta: acesa, inteira, num fundo leve da tinta (a folha cobre a leitura aqui, mas o estado é o mesmo)
        const det = q<HTMLButtonElement>('.foot .etq-trilho[data-trilho="detalhes"]')!;
        det.click();
        await settle();
        const acesa = getComputedStyle(det);
        expect(acesa.opacity).toBe('1');
        expect(acesa.color).toBe(tinta);
        const alfa = acesa.backgroundColor.match(/[\d.]+/g)!.map(Number)[3] ?? 1;
        expect(alfa).toBeGreaterThan(0.05);
        expect(alfa).toBeLessThan(0.3);
      } finally {
        TestBed.inject(Settings).readerDark.set(false);
      }
    }
  });

  // PLANO-SELO-FINALIZADA.md (a D do laboratório, escolhida pelo dono em 07/dez): sem carimbo, o aviso mora no pé
  it('a finalizada diz no pé, junto do "Abrir de novo": o visto, FINALIZADA e o dia curto, com o pé num verde fraco', async () => {
    fixture.componentInstance.open(note('n-pe', 'Mercado', { doneAt: '2026-01-02T12:00:00.000Z' }));
    await settle();
    const pe = q('.foot')!;
    expect(pe.classList).toContain('feita');
    const aviso = q('.foot .pe-feita')!;
    expect(aviso.querySelector('.visto')).not.toBeNull();
    expect(aviso.querySelector('.pe-nome')!.textContent!.trim()).toBe('Finalizada');
    expect(aviso.querySelector('.pe-dia')!.textContent!.trim()).toBe('· 2 de jan');
    // o dia inteiro no title e no leitor de tela
    expect(aviso.title).toBe('Finalizada em 2 de janeiro de 2026');
    expect(aviso.querySelector('.sr-only')!.textContent!.trim()).toBe('Finalizada em 2 de janeiro de 2026');
    expect(getComputedStyle(aviso).color).toBe('rgb(50, 121, 59)');
    expect(getComputedStyle(pe).backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
    // antes das ações, e o "Abrir de novo" numa linha só: o pé continua fino
    expect(aviso.compareDocumentPosition(q('.foot .actions')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const abrir = q('.foot .finalizar')!;
    expect(abrir.textContent).toContain('Abrir de novo');
    expect(abrir.getBoundingClientRect().height).toBeCloseTo(38, 0);
    expect(aviso.getBoundingClientRect().right).toBeLessThanOrEqual(abrir.getBoundingClientRect().left);
    expect(pe.getBoundingClientRect().height).toBeCloseTo(54, 0);
  });

  it('a aberta não tem o aviso; a finalizada só para você diz "Finalizada para você"', async () => {
    fixture.componentInstance.open(note('n-aberta', 'Mercado'));
    await settle();
    expect(q('.foot')!.classList).not.toContain('feita');
    expect(q('.pe-feita')).toBeNull();
    // (o doneMine é só da vista de quem lê: o sanitize não o guarda)
    fixture.componentInstance.open({ ...note('n-minha', 'Mercado'), doneMine: '2026-01-02T12:00:00.000Z' });
    await settle();
    const aviso = q('.foot .pe-feita')!;
    expect(aviso.querySelector('.pe-nome')!.textContent!.trim()).toBe('Finalizada para você');
    expect(aviso.title).toBe('Finalizada para você em 2 de janeiro de 2026');
  });

  it('na visita, o mesmo aviso no pé, sem o "Abrir de novo"', async () => {
    fixture.componentInstance.open(note('n-visita', 'Mercado', { doneAt: '2026-01-02T12:00:00.000Z' }), 'Bia', [], false, null, null, false, 'visita');
    await settle();
    expect(q('.foot .finalizar')).toBeNull();
    const aviso = q('.foot .pe-feita')!;
    expect(aviso.querySelector('.pe-nome')!.textContent!.trim()).toBe('Finalizada');
    expect(q('.foot')!.textContent).toContain('Anotação de Bia');
    // de quem é, na voz do pé: a letra de etiqueta dos botões e do aviso
    const de = getComputedStyle(q('.foot > p:not(.pe-feita)')!);
    const voz = getComputedStyle(aviso);
    expect(de.fontFamily).toBe(voz.fontFamily);
    expect(de.fontSize).toBe(voz.fontSize);
    expect(de.textTransform).toBe('uppercase');
  });

  it('na leitura escura, o aviso no verde claro', async () => {
    TestBed.inject(Settings).readerDark.set(true);
    try {
      fixture.componentInstance.open(note('n-pe-e', 'Mercado', { doneAt: '2026-01-02T12:00:00.000Z' }));
      await settle();
      expect(getComputedStyle(q('.foot .pe-feita')!).color).toBe('rgb(157, 225, 161)');
    } finally {
      TestBed.inject(Settings).readerDark.set(false);
    }
  });

  // PLANO-MATIZES.md (o dono, 07/dez): oito verdes diferentes numa anotação verde; os tons da cartolina ficam no matiz dela
  it('um matiz só: a fita do título, os tópicos e o fio dos Detalhes no matiz da cartolina; o pé da finalizada, fundo e fio, no verde dela', async () => {
    alargaJanela(); // os tópicos só ficam ao lado do texto, numa folha larga (sem os Detalhes abertos ao lado)
    // as 21 cartolinas de cor; o matiz é o pintado (o corte do sRGB fazia o fio da amarela e das escuras escorregar)
    const familias = ['vermelho', 'laranja', 'amarelo', 'verde', 'azul', 'lilas', 'rosa'];
    try {
    for (const escura of [false, true])
    for (const stock of familias.flatMap((f) => [f, f + '-pastel', f + '-escuro']) as Stock[]) {
      TestBed.inject(Settings).readerDark.set(escura);
      fixture.componentInstance.open(note('n-mat-' + stock, 'Palavras aprendidas', { stock, doneAt: '2026-01-02T12:00:00.000Z', text: '## Dezembro\n\nTexto.\n\n## Teste\n\nMais.' }));
      await settle();
      const faixaDosTopicos = getComputedStyle(q('.sum-tela')!).backgroundColor;
      q<HTMLElement>('.etq-trilho[data-trilho="detalhes"]')!.click();
      await settle();
      const cartolina = matiz(getComputedStyle(document.documentElement).getPropertyValue('--stock-' + stock.replace(/-(pastel|escuro)$/, '')).trim());
      const tons = {
        fita: getComputedStyle(q('.capa-fita') ?? q('.capa-nome')!).backgroundColor,
        faixaDosTopicos,
        fio: getComputedStyle(q('.lado-titulo')!, '::before').backgroundColor,
      };
      for (const [peca, cor] of Object.entries(tons)) {
        const quem = `${stock}${escura ? ' (escura)' : ''}: ${peca} ${cor}`;
        expect(cor).withContext(quem).not.toMatch(/^(transparent|rgba\(0, 0, 0, 0\))$/);
        // quase cinza (os tópicos da escura numa cartolina escura): o matiz não se vê
        const h = matizPintado(cor);
        if (!Number.isNaN(h)) expect(distanciaDeMatiz(h, cartolina)).withContext(quem).toBeLessThan(5);
      }
      const verde = matiz(getComputedStyle(document.documentElement).getPropertyValue('--verde-feito').trim());
      const pe = getComputedStyle(q('.foot.feita')!);
      for (const cor of [pe.backgroundColor, pe.borderTopColor, getComputedStyle(q('.foot .pe-feita')!).color]) {
        expect(distanciaDeMatiz(matiz(cor), verde)).withContext(`${stock}: o pé ${cor}`).toBeLessThan(3);
      }
      // o verde é o da cartolina verde
      expect(distanciaDeMatiz(verde, matiz(getComputedStyle(document.documentElement).getPropertyValue('--stock-verde').trim()))).toBeLessThan(3);
      fixture.componentInstance.close();
      await settle();
    }
    } finally {
      // um erro no meio não deixa a leitura escura ligada para os testes seguintes
      TestBed.inject(Settings).readerDark.set(false);
    }
  // (42 fichas abertas uma a uma: com a máquina carregada, passa dos 5 s de sempre, e o resto do laço seguia sobre a ficha já desmontada)
  }, 60000);

  it('nas neutras (cinza, branco, cinza escuro e preto), a fita, os tópicos e os fios ficam no cinza do card Citação, nunca rosados', async () => {
    alargaJanela(); // os tópicos só ficam ao lado do texto, numa folha larga (sem os Detalhes abertos ao lado)
    // o Chrome lê essas cartolinas com o matiz `none`, e o `h` de oklch(from …) virava 0°, o magenta
    // (PLANO-LEITURA-ACABAMENTO.md, rodada 1); o fio somava ainda 0,035 de croma
    try {
      for (const escura of [false, true])
      for (const stock of ['cinza', 'branco', 'cinza-escuro', 'preto'] as Stock[]) {
        TestBed.inject(Settings).readerDark.set(escura);
        fixture.componentInstance.open(note('n-neutra-' + stock, 'Prova', { stock, text: '## Dezembro\n\nTexto.\n\n## Teste\n\nMais.' }));
        await settle();
        const faixaDosTopicos = getComputedStyle(q('.sum-tela')!).backgroundColor;
        const traco = getComputedStyle(q('.sumario li button')!, '::before').backgroundColor;
        q<HTMLElement>('.etq-trilho[data-trilho="detalhes"]')!.click();
        await settle();
        const tons = {
          fita: getComputedStyle(q('.capa-fita') ?? q('.capa-nome')!).backgroundColor,
          faixaDosTopicos,
          traco,
          fio: getComputedStyle(q('.lado-titulo')!, '::before').backgroundColor,
        };
        for (const [peca, cor] of Object.entries(tons)) {
          const quem = `${stock}${escura ? ' (escura)' : ''}: ${peca} ${cor}`;
          expect(cor).withContext(quem).not.toMatch(/^(transparent|rgba\(0, 0, 0, 0\))$/);
          // pintado, um cinza (croma abaixo de 0,02: sem matiz que se veja)
          expect(matizPintado(cor)).withContext(quem).toBeNaN();
        }
        // uma cartolina de cor dentro da neutra (a ficha colada) volta ao matiz dela
        const colada = document.createElement('div');
        colada.dataset['cor'] = 'verde';
        q('.par > article .body')!.append(colada);
        expect(getComputedStyle(colada).getPropertyValue('--tom-h').trim()).toBe('h');
        colada.remove();
        fixture.componentInstance.close();
        await settle();
      }
    } finally {
      TestBed.inject(Settings).readerDark.set(false);
    }
  });

  it('a folha é a coluna do texto com as margens da ★ Final, iguais dos dois lados sem o sumário ao lado (deixando o lugar do trilho), e da altura da tela toda', async () => {
    const cm = 96 / 2.54;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const wide = document.head.appendChild(document.createElement('style'));
    try {
      fixture.componentInstance.open(note('n-1', 'Mercado'));
      await settle();
      // o celular (até 600px) é a página inteira; aqui, a janela do teste é o computador
      expect(innerWidth).toBeGreaterThan(600);
      const sheet = () => q('.par > .ficha')!.getBoundingClientRect();
      const text = () => q('.body .text')!.getBoundingClientRect();
      // sem o sumário ao lado (a nota sem títulos), a folha simétrica: a margem larga da ★ Final (5,4rem, em que as
      // listas ficam penduradas) e a da direita (o maior entre 1cm e 3rem) viram a média das duas, dos dois lados
      const largas = 5.4 * rem + Math.max(cm, 3 * rem);
      const esq = largas / 2;
      const dir = largas / 2;
      expect(text().left - sheet().left).toBeCloseTo(esq, 0);
      expect(sheet().right - text().right).toBeCloseTo(dir, 0);
      // a folha enche a tela até o teto da coluna mais as margens (a soma das duas é a mesma com e sem o sumário); de
      // 900px, menos o lugar do trilho dos dois lados
      // (a tela sem o vão da barra, guardado quando a página atrás rola)
      const tela = document.documentElement.getBoundingClientRect().width;
      const room = innerWidth >= 900 ? tela - 244 : tela - 48;
      expect(dialog().getBoundingClientRect().width).toBeCloseTo(Math.min(room, 52 * rem + largas), 0);
      // o trilho cabe na tela, de pé na beirada direita
      if (innerWidth >= 900) expect(q('.trilho')!.getBoundingClientRect().right).toBeLessThanOrEqual(innerWidth);
      // a letra da fita pequena da barra começa onde começa a letra do texto (a fita tem 1,1rem de borda)
      expect(parseFloat(getComputedStyle(q('.faixa-nome')!).paddingLeft)).toBeCloseTo(esq - 1.1 * rem, 0);
      // a nota curta também ocupa a tela toda (pedido do dono, 07/dez: a folha baixinha ficava feia), com o pé embaixo
      expect(sheet().height).toBeCloseTo(innerHeight - 48, 0);
      expect(q('.foot')!.getBoundingClientRect().bottom).toBeCloseTo(sheet().bottom, 0);
      expect(q('.body')!.scrollHeight).toBeLessThanOrEqual(q('.body')!.clientHeight);

      // numa tela larga, a folha não cresce além da coluna: as margens continuam as mesmas
      wide.textContent = 'dialog.reader.lendo { --medida: 20rem !important; }';
      await settle();
      expect(text().left - sheet().left).toBeCloseTo(esq, 0);
      expect(sheet().right - text().right).toBeCloseTo(dir, 0);
      expect(text().width).toBeCloseTo(20 * rem, 0);
    } finally {
      wide.remove();
    }
  });

  it('com a seta de volta de um link, a seta fica na margem e o nome perto da letra do texto', async () => {
    fixture.componentInstance.open(note('n-mercado', 'Mercado'), null, [], false, null, note('n-tudo', 'Lista de tudo'));
    await settle();
    const sheet = q('.par > .ficha')!.getBoundingClientRect();
    const arrow = q('.faixa-nome .voltar-elo')!.getBoundingClientRect();
    const title = q('#leitura-titulo')!.getBoundingClientRect();
    const letter = q('.body .text')!.getBoundingClientRect().left + 8;
    // a seta na margem da esquerda (antes da letra do texto), e o nome perto da letra
    expect(arrow.left - sheet.left).toBeGreaterThanOrEqual(0);
    expect(arrow.right).toBeLessThanOrEqual(letter);
    expect(Math.abs(title.left - letter)).toBeLessThanOrEqual(8);
  });

  it('o A+ e o A− mudam o tamanho do texto inteiro (um zoom), sem mexer na barra, e o número volta a 100%', async () => {
    fixture.componentInstance.open(note('n-z', 'Mercado', { text: LONG }));
    await settle();
    const text = q('.body > .text')!;
    const largura = text.getBoundingClientRect().width;
    const altura = text.getBoundingClientRect().height;
    const botao = band('.ver-cartolina').getBoundingClientRect().height;
    const num = () => band('.tamanho-num');
    expect(num().textContent!.trim()).toBe('100%');
    expect(num().getAttribute('aria-disabled')).toBe('true');
    // os desenhos na mesma altura dos de sempre da barra
    const alto = (b: HTMLElement) => b.querySelector('svg')!.getBoundingClientRect().top;
    expect(alto(band('[aria-label="Aumentar o texto"]'))).toBeCloseTo(alto(band('.ver-cartolina')), 0);
    band('[aria-label="Aumentar o texto"]').click();
    band('[aria-label="Aumentar o texto"]').click();
    await settle();
    expect(num().textContent!.trim()).toBe('120%');
    expect(getComputedStyle(text).zoom).toBe('1.2');
    // a coluna continua da mesma largura na tela (o texto quebra de novo), e cresce para baixo
    expect(Math.abs(text.getBoundingClientRect().width - largura)).toBeLessThan(2);
    expect(text.getBoundingClientRect().height).toBeGreaterThan(altura * 1.1);
    // a barra fica do tamanho de sempre
    expect(band('.ver-cartolina').getBoundingClientRect().height).toBe(botao);
    // por aparelho, nos Ajustes guardados
    expect(JSON.parse(localStorage.getItem('mural-de-jogos:config:v1')!).tamanhoLeitura).toBe(1.2);
    num().click();
    await settle();
    expect(num().textContent!.trim()).toBe('100%');
    expect(text.style.zoom).toBe('');
    // nos degraus: de 60% a 170%, e o botão da ponta se apaga
    for (let i = 0; i < 6; i++) band('[aria-label="Diminuir o texto"]').click();
    await settle();
    expect(num().textContent!.trim()).toBe('60%');
    expect(band('[aria-label="Diminuir o texto"]').getAttribute('aria-disabled')).toBe('true');
    // no limite o botão continua focável (quem usa o teclado não perde o foco), e o clique não passa de 60%
    band('[aria-label="Diminuir o texto"]').click();
    await settle();
    expect(num().textContent!.trim()).toBe('60%');
  });

  it('a lua da barra põe a folha no escuro (papel grafite, tinta creme, o card escurecido), guardado por aparelho', async () => {
    fixture.componentInstance.open(note('n-e', 'Mercado', { text: '> [!dica] Lembrete\n> leite\n\n' + LONG }));
    await settle();
    const ficha = q('.par > .ficha')!;
    const tema = () => band('.tema');
    const luz = (cor: string) => {
      const [r, g, b] = cor.match(/[\d.]+/g)!.map(Number);
      return (r + g + b) / 3;
    };
    expect(tema().getAttribute('aria-pressed')).toBe('false');
    expect(tema().getAttribute('aria-label')).toBe('Ler no escuro');
    expect(ficha.classList).not.toContain('leitura-escura');
    expect(luz(getComputedStyle(ficha).backgroundColor)).toBeGreaterThan(200);
    tema().click();
    await settle();
    expect(tema().getAttribute('aria-pressed')).toBe('true');
    expect(ficha.classList).toContain('leitura-escura');
    expect(luz(getComputedStyle(ficha).backgroundColor)).toBeLessThan(40);
    expect(luz(getComputedStyle(q('.body > .text')!).color)).toBeGreaterThan(200);
    // o card no matiz do jeito, escuro, com o texto claro
    const cartao = q('.body .cartao')!;
    expect(luz(getComputedStyle(cartao).backgroundColor)).toBeLessThan(90);
    expect(luz(getComputedStyle(cartao).color)).toBeGreaterThan(200);
    // a barra: os desenhos na tinta creme
    expect(luz(getComputedStyle(tema()).color)).toBeGreaterThan(200);
    expect(JSON.parse(localStorage.getItem('mural-de-jogos:config:v1')!).leituraEscura).toBeTrue();
    tema().click();
    await settle();
    expect(ficha.classList).not.toContain('leitura-escura');
    expect(JSON.parse(localStorage.getItem('mural-de-jogos:config:v1')!).leituraEscura).toBeFalse();
  });

  it('só a maximizada fica no escuro: a ficha que não está sendo lida continua no papel', async () => {
    TestBed.inject(Settings).readerDark.set(true);
    try {
      fixture.componentInstance.open(note('n-e2', 'Mercado', { text: LONG }));
      await settle();
      expect(q('.par > .ficha')!.classList).toContain('leitura-escura');
      band('.ver-cartolina').click();
      await settle();
      expect(q('.par > .ficha')?.classList.contains('leitura-escura') ?? false).toBeFalse();
    } finally {
      TestBed.inject(Settings).readerDark.set(false);
    }
  });

  it('no escuro: o menu do Mais, etiqueta acesa do trilho e elementos da análise mantêm contraste', async () => {
    const luz = (cor: string) => {
      const [r, g, b] = cor.match(/[\d.]+/g)!.map(Number);
      const avg = (r + g + b) / 3;
      // (o oklch dos tons da cartolina: a luz, de 0 a 1)
      if (cor.startsWith('oklch(')) return r * 255;
      return cor.startsWith('color(') ? avg * 255 : avg;
    };
    TestBed.inject(Settings).readerDark.set(true);
    try {
      // anotação finalizada na cartolina amarela: o menu do Mais no feltro grafite, etiqueta acesa com tinta escura
      fixture.componentInstance.open(note('n-e3', 'Mercado', { stock: 'amarelo', doneAt: '2026-01-02T00:00:00.000Z' }));
      await settle();
      expect(band('.tema').title).toBe('Ler no claro');

      q<HTMLButtonElement>('app-more-menu .mais')!.click();
      await settle();
      // o Mais abre o remendo do site no feltro grafite (PLANO-PE-DA-LEITURA.md, rodada 4)
      const menu = q('app-more-menu .menu-contexto:popover-open')!;
      expect(menu.classList).toContain('escuro');
      expect(luz(getComputedStyle(menu).backgroundColor)).toBeLessThan(60);
      expect(menu.querySelector('.legenda')!.textContent).toContain('Mercado');
      const item = q('app-more-menu .escolha:not(.perigo)')!;
      expect(luz(getComputedStyle(item).color)).toBeGreaterThan(200);
      const perigo = q('app-more-menu .escolha.perigo')!;
      expect(luz(getComputedStyle(perigo).color)).toBeGreaterThan(150);

      q<HTMLButtonElement>('.etq-trilho[data-trilho="detalhes"]')!.click();
      await settle();
      const etq = q('.etq-trilho[data-trilho="detalhes"]')!;
      expect(etq.getAttribute('aria-pressed')).toBe('true');
      // acesa, o desenho creme da leitura escura: deitada no pé (abaixo de 900px), num fundo leve dele; de pé, na janela
      // do trilho, no tom escuro da cartolina do sumário (PLANO-LEITURA-ACABAMENTO.md, rodada 3)
      const deitado = innerWidth < 900;
      expect(luz(getComputedStyle(etq).color)).toBeGreaterThan(200);

      // cartolina escura: a acesa continua com o creme sobre um fundo escuro (nada de papel claro com tinta escura)
      fixture.componentInstance.open(note('n-e4', 'Noite', { stock: 'azul-escuro' }));
      await settle();
      q<HTMLButtonElement>('.etq-trilho[data-trilho="detalhes"]')!.click();
      await settle();
      const acesa = getComputedStyle(q('.etq-trilho[data-trilho="detalhes"]')!);
      expect(luz(acesa.color)).toBeGreaterThan(200);
      if (!deitado) expect(luz(acesa.backgroundColor)).toBeLessThan(90);

      // análise no escuro: adesivos de veredito e bônus não invertem; fita rasgada fica preta; borda do pé clara
      const r1 = review('r-e1', 'Hades', {
        scores: { final: 8.5, historia: 1, diversao: 9, jogabilidade: 8, visual: 8 },
        verdict: 'masterpiece',
        difficulty: 'infernal',
        bonuses: [
          { id: 'b1', kind: 'favor', label: 'Trilha' },
          { id: 'b2', kind: 'contra', label: 'Repetitivo' },
        ],
      });
      const r2 = review('r-e2', 'Hades', { completedAt: '2026-02-01', revisitOf: 'r-e1' });
      fixture.componentInstance.open(r1, 'Ana', [r1, r2]);
      await settle();
      const grade = q('app-judge-label .grade')!;
      const verdictBand = q('app-judge-label .band')!;
      expect(luz(getComputedStyle(grade).backgroundColor)).toBeGreaterThan(220);
      expect(luz(getComputedStyle(grade).color)).toBeLessThan(40);
      expect(luz(getComputedStyle(verdictBand).backgroundColor)).toBeLessThan(40);
      expect(luz(getComputedStyle(q('app-bonus-sticker.favor')!).backgroundColor)).toBeGreaterThan(220);
      expect(luz(getComputedStyle(q('app-bonus-sticker.contra')!).backgroundColor)).toBeLessThan(40);
      expect(luz(getComputedStyle(q('.vez-seta:not(:disabled)')!).color)).toBeLessThan(40);
      expect(luz(getComputedStyle(q('.foot')!).borderTopColor)).toBeGreaterThan(200);
    } finally {
      TestBed.inject(Settings).readerDark.set(false);
    }
  });

  it('no escuro: botão Copiar do código, widgets soltos no papel e tabelas mantêm tinta e contraste certos', async () => {
    const luz = (cor: string) => {
      const [r, g, b] = cor.match(/[\d.]+/g)!.map(Number);
      const avg = (r + g + b) / 3;
      return cor.startsWith('color(') ? avg * 255 : avg;
    };
    TestBed.inject(Settings).readerDark.set(true);
    try {
      const md = [
        'Prosa com ||segredo||.',
        '',
        '```ts',
        'const x = 1;',
        '```',
        '',
        '{{contador: 19/11/2026 | Lançamento}}',
        '',
        '{{contador: data-invalida}}',
        '',
        '{{pixel: }}',
        '',
        '{{audio: }}',
        '',
        '| Col | Segredo |',
        '| --- | --- |',
        '| A | >!escondido!< |',
        '',
        '{{tabela: caneta}}',
        '| Caneta | Valor |',
        '| --- | --- |',
        '| B | 2 |',
      ].join('\n');
      fixture.componentInstance.open(note('n-w', 'Widgets', { text: md }));
      await settle();
      await wait(80);
      fixture.detectChanges();

      // botão Copiar do code-block: tinta escura no papel branco (nunca creme sobre branco)
      const copiar = q('.codigo-copiar')!;
      expect(luz(getComputedStyle(copiar).backgroundColor)).toBeGreaterThan(220);
      expect(luz(getComputedStyle(copiar).color)).toBeLessThan(40);

      // spoiler fechado na prosa: tarja grafite calma (não retângulo branco estourado)
      const spoilerProsa = q('.body .linha .spoiler')!;
      expect(luz(getComputedStyle(spoilerProsa).backgroundColor)).toBeLessThan(90);

      // widgets cujo texto apoia direto no papel grafite ficam em tinta clara
      const lado = q('app-countdown .lado')!;
      expect(luz(getComputedStyle(lado).color)).toBeGreaterThan(200);
      const quebrado = q('app-countdown .quebrado')!;
      expect(luz(getComputedStyle(quebrado).color)).toBeGreaterThan(200);
      const vazioPixel = q('app-pixel-art .vazio')!;
      expect(luz(getComputedStyle(vazioPixel).color)).toBeGreaterThan(200);
      const falhaAudio = q('app-audio-track .falha')!;
      expect(luz(getComputedStyle(falhaAudio).color)).toBeGreaterThan(200);

      // tabela branca: a folha escurece junto (um tom acima do grafite), com a tinta clara; tabela caneta: tinta clara no grafite
      const tabBranca = q('.tabela-peca[data-papel-proprio]')!;
      const papelBranca = tabBranca.querySelector<HTMLElement>('.tabela-papel')!;
      expect(luz(getComputedStyle(papelBranca).color)).toBeGreaterThan(200);
      expect(luz(getComputedStyle(papelBranca).backgroundColor)).toBeLessThan(50);
      const spoilerTab = tabBranca.querySelector<HTMLElement>('.spoiler')!;
      expect(luz(getComputedStyle(spoilerTab).backgroundColor)).toBeLessThan(90);
      const tabCaneta = q('.tabela-peca:not([data-papel-proprio])')!;
      expect(luz(getComputedStyle(tabCaneta).color)).toBeGreaterThan(200);
      // ampliada, a Caneta sobe numa folha escura, com a mesma tinta clara (não escuro no escuro)
      tabCaneta.querySelector<HTMLButtonElement>('app-zoom-knob button')!.click();
      expect(tabCaneta.classList).toContain('erguida-papel');
      expect(luz(getComputedStyle(tabCaneta).color)).toBeGreaterThan(200);
      expect(luz(getComputedStyle(tabCaneta).backgroundColor)).toBeLessThan(50);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      await wait(450);
    } finally {
      TestBed.inject(Settings).readerDark.set(false);
    }
  });

  it('no escuro: callouts têm saturação distinta, balões de fala ficam sem sombra e marca-texto usa azul-petróleo', async () => {
    const rgb = (cor: string) => cor.match(/[\d.]+/g)!.map(Number);
    TestBed.inject(Settings).readerDark.set(true);
    try {
      const md = [
        'Texto com ==marca-texto calmo== no escuro.',
        '',
        '> [!perigo] Perguntas',
        '> - [ ] Em qual etapa deixar tarefas?',
        '',
        '> [!vazio|amarelo]- 1. Amarelo',
        '> corpo 1',
        '> [!vazio|verde]- 2. Verde',
        '> corpo 2',
        '> [!vazio|rosa]- 3. Rosa',
        '> corpo 3',
        '> [!vazio|azul]- 4. Azul',
        '> corpo 4',
        '> [!vazio|lilas]- 5. Lilás',
        '> corpo 5',
        '> [!vazio|laranja]- 6. Laranja',
        '> corpo 6',
        '',
        '> [!fala|azul]- Aさん: こんにちは！',
        '> Olá!',
        '> [!fala|rosa]- ハナちゃん: はい！',
        '> Sim!',
      ].join('\n');
      fixture.componentInstance.open(note('n-c', 'Callouts', { text: md }));
      await settle();

      // perigo: vinho fosco-esfumaçado (R bem acima de G e B, sem berrar), título pastel claro
      const perigo = q('.cartao[data-jeito="perigo"]')!;
      const [pr, pg, pb] = rgb(getComputedStyle(perigo).backgroundColor);
      expect(pr - pg).toBeGreaterThan(20);
      expect(pr - pb).toBeGreaterThan(20);
      expect((pr + pg + pb) / 3).toBeLessThan(65);
      const topoCor = rgb(getComputedStyle(perigo.querySelector('.cartao-topo')!).color);
      expect((topoCor[0] + topoCor[1] + topoCor[2]) / 3).toBeGreaterThan(175);

      // pilha de callouts: cada cor distinta e cada card independente (cantos arredondados e pequeno vão entre eles)
      const pilha = qa('.cartao:not(.fala)');
      const fundos = new Set(pilha.map((c) => getComputedStyle(c).backgroundColor));
      expect(fundos.size).toBe(7);
      expect(parseFloat(getComputedStyle(pilha[2]).borderTopLeftRadius)).toBeGreaterThan(0);
      expect(parseFloat(getComputedStyle(pilha[2]).marginTop)).toBeGreaterThan(0);

      // falas: sem sombra, cada balão na sua cor
      const falas = qa('.cartao.fala');
      expect(falas.length).toBe(2);
      expect(getComputedStyle(falas[0]).boxShadow).toBe('none');
      expect(getComputedStyle(falas[0]).backgroundColor).not.toBe(getComputedStyle(falas[1]).backgroundColor);

      // marca-texto no escuro: azul-petróleo (G e B maiores que R, não amarelo)
      const marcaVar = getComputedStyle(q('.body .marca')!).getPropertyValue('--marca-cor').trim();
      const [mr, mg, mb] = rgb(marcaVar);
      expect(mb).toBeGreaterThan(mr + 40);
      expect(mg).toBeGreaterThan(mr + 40);
    } finally {
      TestBed.inject(Settings).readerDark.set(false);
    }
  });

  it('tocar no nome de uma coluna ordena a tabela, na sua anotação e na de quem se visita; nada muda no texto', async () => {
    const text = '| Partícula | Uso |\n| --- | --- |\n| で | 94% |\n| か | 9% |\n| は | 100% |';
    const uso = () => qa('.text[data-citavel] .tabela tbody tr').map((r) => r.lastElementChild!.textContent);
    const nota = note('n-ord', 'Partículas', { text });
    fixture.componentInstance.open(nota);
    await settle();
    qa('.text[data-citavel] .tabela th')[1].click();
    await settle();
    expect(uso()).toEqual(['9%', '94%', '100%']);
    expect(nota.text).toBe(text);
    // aberta de novo, a ordem é a escrita
    fixture.componentInstance.close();
    await wait(400);
    fixture.componentInstance.openLoose(nota, 'Ana', [], 'ANA', false);
    await settle();
    expect(uso()).toEqual(['94%', '9%', '100%']);
    qa('.text[data-citavel] .tabela th')[1].click();
    await settle();
    qa('.text[data-citavel] .tabela th')[1].click();
    await settle();
    expect(uso()).toEqual(['100%', '94%', '9%']);
  });

  it('H1 e H2 ganham margem inferior generosa (claro e escuro); Nesta nota usa a cor da cartolina no escuro', async () => {
    alargaJanela(); // os tópicos só ficam ao lado do texto, numa folha larga
    const settings = TestBed.inject(Settings);
    const md = '# FRONT ou BACK\n1. Mergear branch HML na MAIN\n\n## Apple\nTexto do subtópico.\n\n## Android\nMais texto.';
    try {
      // claro: H1 e H2 têm respiro amplo abaixo da linha automática
      settings.readerDark.set(false);
      fixture.componentInstance.open(note('n-h', 'Deploy', { stock: 'amarelo', text: md }));
      await settle();
      expect(parseFloat(getComputedStyle(q('.titulo.t1')!).marginBottom)).toBeGreaterThanOrEqual(15);
      expect(parseFloat(getComputedStyle(q('.titulo.t2')!).marginBottom)).toBeGreaterThanOrEqual(15);

      // claro: o traço vertical do sumário também na cor da cartolina (o dono, 07/dez: era preto)
      const barraClara = getComputedStyle(q('.sumario li.aqui button')!, '::before').backgroundColor;
      expect(distanciaDeMatiz(matizPintado(barraClara), matiz('#f0bc31'))).toBeLessThanOrEqual(5);

      // escuro: mantém margem generosa e o traço vertical do sumário pega o amarelo da cartolina
      settings.readerDark.set(true);
      await settle();
      expect(parseFloat(getComputedStyle(q('.titulo.t1')!).marginBottom)).toBeGreaterThanOrEqual(15);
      const barra = getComputedStyle(q('.sumario li.aqui button')!, '::before').backgroundColor;
      const [br, bg, bb] = barra.match(/[\d.]+/g)!.map(Number);
      expect(br).toBeGreaterThan(200);
      expect(bg).toBeGreaterThan(180);
      expect(bb).toBeLessThan(120);

      // cartolina escura: traço vertical usa a tinta pastel clara do matiz (nunca escuro sobre grafite)
      fixture.componentInstance.open(note('n-h2', 'Noite', { stock: 'azul-escuro', text: md }));
      await settle();
      const barraEscura = getComputedStyle(q('.sumario li.aqui button')!, '::before').backgroundColor;
      const [er, eg, eb] = barraEscura.match(/[\d.]+/g)!.map(Number);
      expect((er + eg + eb) / 3).toBeGreaterThan(170);
    } finally {
      settings.readerDark.set(false);
    }
  });

  it('Detalhes acompanha o tema escuro e o padrão ★ Final (claro e escuro, inclusive em cartolina escura)', async () => {
    const settings = TestBed.inject(Settings);
    const luz = (cor: string) => {
      const [r, g, b] = cor.match(/[\d.]+/g)!.map(Number);
      const avg = (r + g + b) / 3;
      return cor.startsWith('color(') ? avg * 255 : avg;
    };
    try {
      settings.readerDark.set(true);
      fixture.componentInstance.open(note('n-det', 'Projeto', { stock: 'amarelo', tags: ['ui'], text: '- [x] Um\n- [ ] Dois' }));
      await settle();
      q<HTMLButtonElement>('.etq-trilho[data-trilho="detalhes"]')!.click();
      await settle();

      const aside = q('.detalhes-lado')!;
      expect(aside.classList).toContain('leitura-escura');
      expect(aside.classList).toContain('com-capa');
      expect(luz(getComputedStyle(aside).backgroundColor)).toBeLessThan(50);
      expect(getComputedStyle(aside.querySelector('.head')!).backgroundColor).toBe('rgba(0, 0, 0, 0)');
      expect(luz(getComputedStyle(aside.querySelector('.lado-titulo')!).color)).toBeGreaterThan(200);
      expect(luz(getComputedStyle(aside.querySelector('.gomos i.acesa')!).backgroundColor)).toBeGreaterThan(150);

      // claro em cartolina escura: topo transparente continua com tinta escura legível (nunca branco no creme)
      settings.readerDark.set(false);
      fixture.componentInstance.open(note('n-det2', 'Noite', { stock: 'azul-escuro' }));
      await settle();
      q<HTMLButtonElement>('.etq-trilho[data-trilho="detalhes"]')!.click();
      await settle();
      const asideClaro = q('.detalhes-lado')!;
      expect(asideClaro.classList).not.toContain('leitura-escura');
      expect(luz(getComputedStyle(asideClaro).backgroundColor)).toBeGreaterThan(220);
      expect(luz(getComputedStyle(asideClaro.querySelector('.lado-titulo')!).color)).toBeLessThan(40);
    } finally {
      settings.readerDark.set(false);
    }
  });

  // PLANO-PE-DA-LEITURA.md, rodada 1 (o dono, 07/dez): o "Detalhes" ficava colado na direita, e a emenda das duas
  // folhas era uma sombra que parecia sobra de papel (e o tracejado que a trocou, "terrível")
  it('a folha ao lado tem o título à esquerda e, ao lado da leitura, é outra janela, perto, de canto redondo, sem tracejado', async () => {
    for (const escura of [false, true]) {
      TestBed.inject(Settings).readerDark.set(escura);
      try {
        fixture.componentInstance.open(note('n-lado-' + escura, 'Projeto', { stock: 'azul-escuro' }));
        await settle();
        q<HTMLButtonElement>('.etq-trilho[data-trilho="detalhes"]')!.click();
        await settle();
        const aside = q('.detalhes-lado')!;
        const titulo = aside.querySelector<HTMLElement>('.lado-titulo')!;
        // a letra começa perto da beirada esquerda da folha (o filete e a folga), nunca empurrada para a direita; na tela
        // estreita a folha cobre a leitura, e o título vem logo depois do "Voltar para a ficha"
        const volta = aside.querySelector<HTMLElement>('.volta-ficha')!;
        const desde = getComputedStyle(volta).display === 'none' ? aside.getBoundingClientRect().left : volta.getBoundingClientRect().right;
        const range = document.createRange();
        range.selectNodeContents(titulo);
        expect(range.getBoundingClientRect().left - desde).toBeLessThan(60);
        // (só numa janela de 1180px ou mais: o test:ci abre com 800px, então conferido com a janela larga à parte)
        if (innerWidth >= 1180) {
          // duas janelas perto, separadas (o dono, 07/dez): da mesma altura, com um vão entre elas, cada uma com a sua
          // sombra, e nada de tracejado nem da sombra em degradê na emenda
          const lado = getComputedStyle(aside);
          const ficha = q('.par > article')!.getBoundingClientRect();
          const caixa = aside.getBoundingClientRect();
          expect(caixa.left - ficha.right).toBeGreaterThanOrEqual(10);
          expect(caixa.top).toBeCloseTo(ficha.top, 0);
          expect(caixa.height).toBeCloseTo(ficha.height, 0);
          expect(lado.borderLeftStyle).toBe('none');
          expect(getComputedStyle(aside, '::before').content).toBe('none');
          expect(lado.boxShadow).not.toBe('none');
          expect(lado.backgroundColor).toBe(getComputedStyle(q('.par > article')!).backgroundColor);
          // o trilho continua fora, depois da folha ao lado
          expect(q('.trilho')!.getBoundingClientRect().left).toBeGreaterThan(caixa.right);
        }
        // as janelas têm o canto redondo (o dono, 07/dez), e o pé pintado (o verde da finalizada) segue o canto de baixo
        if (innerWidth > 600) {
          for (const x of [q('.par > article')!, aside]) {
            expect(parseFloat(getComputedStyle(x).borderTopLeftRadius)).withContext(x.className).toBeGreaterThanOrEqual(12);
          }
          expect(getComputedStyle(q('.foot')!).borderBottomRightRadius).toBe(getComputedStyle(q('.par > article')!).borderBottomRightRadius);
        }
        // nenhum tracejado na folha ao lado nem no pé
        for (const x of [aside, ...aside.querySelectorAll<HTMLElement>('*'), q('.foot')!]) {
          const c = getComputedStyle(x);
          for (const lado of ['Top', 'Right', 'Bottom', 'Left'] as const) {
            expect(c.getPropertyValue(`border-${lado.toLowerCase()}-style`)).withContext(x.className).not.toBe('dashed');
          }
        }
      } finally {
        TestBed.inject(Settings).readerDark.set(false);
      }
    }
  });

  it('Comentários acompanha o tema escuro e o padrão ★ Final (conversa, campo e cartolina escura)', async () => {
    const settings = TestBed.inject(Settings);
    const cloud = TestBed.inject(CloudAccount) as unknown as { account: { set(v: { codigo: string; nome: string } | null): void }; signedIn: { set(v: boolean): void }; request: (...args: unknown[]) => Promise<unknown> };
    const luz = (cor: string) => {
      const [r, g, b] = cor.match(/[\d.]+/g)!.map(Number);
      const avg = (r + g + b) / 3;
      return cor.startsWith('color(') ? avg * 255 : avg;
    };
    cloud.account.set({ codigo: 'EEEE-0000', nome: 'Eu' });
    cloud.signedIn.set(true);
    (spyOn(cloud, 'request') as jasmine.Spy).and.callFake(async (path: string) => {
      if (path.includes('/comentarios/')) {
        return {
          comentarios: [
            { id: '00000000-0000-4000-8000-000000000001', autor: { codigo: 'BBBB-2222', nome: 'Bia', foto: null }, texto: 'Ficou **ótimo**!', em: new Date().toISOString(), reacoes: [] },
          ],
          maisAntigos: false,
          quem: 'seguidores',
          pode: true,
          fechados: false,
        };
      }
      return {};
    });
    try {
      settings.readerDark.set(true);
      fixture.componentInstance.open(note('n-com', 'Debate', { stock: 'amarelo' }), 'Ana', [], false, 'AAAA-1111');
      await settle();
      q<HTMLButtonElement>('.etq-trilho[data-trilho="comentarios"]')!.click();
      await settle();
      await wait(20);
      await settle();

      const aside = q('.comentarios-lado')!;
      expect(aside.classList).toContain('leitura-escura');
      expect(aside.classList).toContain('com-capa');
      expect(luz(getComputedStyle(aside).backgroundColor)).toBeLessThan(50);
      expect(luz(getComputedStyle(aside.querySelector('#comentarios-titulo')!).color)).toBeGreaterThan(200);
      expect(luz(getComputedStyle(aside.querySelector('.comentario .texto')!).color)).toBeGreaterThan(200);
      expect(luz(getComputedStyle(aside.querySelector('.abrir')!).backgroundColor)).toBeLessThan(65);
      // o pé dos comentários, fechado, tem a altura e o tracejado do pé da leitura (rodada 2 do PLANO-PE-DA-LEITURA.md)
      const escrever = aside.querySelector<HTMLElement>('.escrever')!;
      expect(escrever.getBoundingClientRect().height).toBeCloseTo(q('.par > article > .foot')!.getBoundingClientRect().height, 0);
      expect(getComputedStyle(escrever).borderTopStyle).toBe('solid');
      expect(getComputedStyle(escrever).borderTopWidth).toBe(getComputedStyle(q('.par > article > .foot')!).borderTopWidth);
      if (innerWidth >= 1180) expect(escrever.getBoundingClientRect().top).toBeCloseTo(q('.par > article > .foot')!.getBoundingClientRect().top, 0);
      // abrir o campo de comentário e conferir que o botão ativo da régua (amarelo) mantém tinta escura legível
      aside.querySelector<HTMLButtonElement>('.abrir')!.click();
      await settle();
      const abaAtiva = aside.querySelector<HTMLButtonElement>('app-rich-editor .ferramenta[aria-pressed="true"]');
      if (abaAtiva) expect(luz(getComputedStyle(abaAtiva).color)).toBeLessThan(60);

      // claro em cartolina escura: folha creme e título escuro legível
      settings.readerDark.set(false);
      fixture.componentInstance.open(note('n-com2', 'Noite', { stock: 'azul-escuro' }), 'Ana', [], false, 'AAAA-1111');
      await settle();
      q<HTMLButtonElement>('.etq-trilho[data-trilho="comentarios"]')!.click();
      await settle();
      const asideClaro = q('.comentarios-lado')!;
      expect(asideClaro.classList).not.toContain('leitura-escura');
      expect(luz(getComputedStyle(asideClaro).backgroundColor)).toBeGreaterThan(220);
      expect(luz(getComputedStyle(asideClaro.querySelector('#comentarios-titulo')!).color)).toBeLessThan(40);
    } finally {
      cloud.account.set(null);
      cloud.signedIn.set(false);
      settings.readerDark.set(false);
    }
  });

  it('símbolos japoneses nas anotações usam Zen Maru Gothic em título, subtítulo, H1, H2, H3 e texto', async () => {
    const md = '# 日本語のタイトル\n## サブ見出し\n### 第三見出し\nこんにちは！\n> [!fala|azul]- ソウタくん: おはよう！';
    fixture.componentInstance.open(note('n-jp', '日本語ノート: 会話の練習', { text: md }));
    await settle();
    expect(document.getElementById('folha-zen-maru-gothic')).not.toBeNull();
    for (const sel of ['.capa-nome', '.capa-sub', '.titulo.t1', '.titulo.t2', '.titulo.t3', '.body .text', '.fala-quem']) {
      const node = q(sel);
      expect(node).withContext(sel).not.toBeNull();
      expect(getComputedStyle(node!).fontFamily).withContext(sel).toContain('Zen Maru Gothic');
    }
  });

  it('o texto comprido vai até a tela (menos 24px em cima e embaixo) e rola por dentro', async () => {
    fixture.componentInstance.open(note('n-longa', 'Diário', { text: LONG }));
    await settle();
    const sheet = q('.par > .ficha')!.getBoundingClientRect();
    expect(sheet.height).toBeCloseTo(innerHeight - 48, 0);
    expect(q('.body')!.scrollHeight).toBeGreaterThan(q('.body')!.clientHeight);
  });

  it('a análise fica na folha larga com tudo o que ela é: a capa, a nota, o boletim e o texto', async () => {
    fixture.componentInstance.open(review('r-hades', 'Hades'));
    await settle();
    expect(dialog().classList.contains('lendo')).toBeTrue();
    expect(q('app-boletim')).not.toBeNull();
    expect(q('app-judge-label')).not.toBeNull();
    expect(q('.body .text')?.textContent).toContain('Valeu cada hora');
    // a resenha não tem Detalhes (PLANO-LEITURA-UNIFICADA.md, D8)
    expect(q('.etq-trilho[data-trilho="detalhes"]')).toBeNull();
  });

  it('só a cartolina: a ficha do mural no meio da tela, com os mesmos botões; tocar nela volta à leitura', async () => {
    fixture.componentInstance.open(note('n-1', 'Mercado', { stock: 'lilas', category: 'Casa' }));
    await settle();
    band('.ver-cartolina').click();
    await settle();
    await wait(60);
    expect(dialog().classList.contains('so-a-cartolina')).toBeTrue();
    expect(dialog().open).toBeTrue();
    // a leitura fica guardada, escondida
    expect(getComputedStyle(q('.par')!).display).toBe('none');
    const card = q('.na-parede app-review-card')!;
    expect(card).not.toBeNull();
    expect(card.getAttribute('data-cor')).toBe('lilas');
    expect(card.textContent).toContain('Mercado');
    // fora das transições do mural (a ficha de verdade continua lá com o nome dela)
    expect(card.style.viewTransitionName || '').toBe('');
    const buttons = qa('.na-parede .vistas-giz button');
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['Voltar à leitura', 'Fechar']);
    expect(document.activeElement).toBe(buttons[0]);
    // tocar na ficha volta à leitura, com o foco no botão que a mostra de novo
    card.querySelector<HTMLButtonElement>('.hit')!.click();
    await settle();
    expect(dialog().classList.contains('so-a-cartolina')).toBeFalse();
    expect(q('.na-parede')).toBeNull();
    expect(getComputedStyle(q('.par')!).display).not.toBe('none');
    expect(document.activeElement).toBe(band('.ver-cartolina'));
  });

  it('da cartolina, o voltar e o fechar; e o toque no escuro em volta fecha', async () => {
    fixture.componentInstance.open(note('n-1', 'Mercado'));
    await settle();
    band('.ver-cartolina').click();
    await settle();
    q<HTMLButtonElement>('.na-parede .fecha')!.click();
    await settle();
    expect(dialog().open).toBeFalse();
    // o fundo: o toque que começa e acaba nele
    fixture.componentInstance.open(note('n-1', 'Mercado'));
    await settle();
    band('.ver-cartolina').click();
    await settle();
    const wall = q('.na-parede')!;
    wall.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    wall.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await settle();
    expect(dialog().open).toBeFalse();
  });

  it('a ficha cresce até 1,8 vez a da parede, e encolhe só para caber inteira', async () => {
    expect(cardZoomFor(400, 400, 1300, 900)).toBe(CARD_ZOOM_MAX);
    expect(cardZoomFor(330, 400, 358, 700)).toBe(1.08);
    expect(cardZoomFor(400, 1000, 1300, 700)).toBe(0.7);
    expect(cardZoomFor(400, 4000, 1300, 700)).toBe(CARD_ZOOM_MIN);
    expect(cardZoomFor(0, 0, 1300, 700)).toBe(1);
    // na tela: a medida da ficha cabe na janela
    fixture.componentInstance.open(note('n-1', 'Mercado', { text: LONG }));
    await settle();
    band('.ver-cartolina').click();
    await settle();
    await wait(100);
    fixture.detectChanges();
    await wait(50);
    const box = q('.cartolina-grande')!.getBoundingClientRect();
    expect(box.height).toBeLessThanOrEqual(innerHeight);
    expect(box.width).toBeLessThanOrEqual(document.documentElement.clientWidth);
  });

  it('cada ficha abre na leitura, e o Esc fecha', async () => {
    fixture.componentInstance.open(note('n-1', 'Mercado'));
    await settle();
    const esc = new Event('cancel', { cancelable: true });
    dialog().dispatchEvent(esc);
    expect(esc.defaultPrevented).toBeFalse();
    await new Promise((res) => {
      dialog().addEventListener('close', res, { once: true });
      dialog().close();
    });
    await settle();
    fixture.componentInstance.open(note('n-2', 'Feira'));
    await settle();
    expect(dialog().classList.contains('lendo')).toBeTrue();
    expect(q('.foot')).not.toBeNull();
    // abrir outra ficha por cima da cartolina também volta à leitura
    band('.ver-cartolina').click();
    await settle();
    fixture.componentInstance.open(note('n-3', 'Outra'));
    await settle();
    expect(dialog().classList.contains('so-a-cartolina')).toBeFalse();
    expect(q('.na-parede')).toBeNull();
  });

  it('sem texto, a cartolina tem o voltar e o fechar; e as setas só viram as vezes na leitura', async () => {
    fixture.componentInstance.open(note('n-1', 'Só o título', { text: '' }));
    await settle();
    expect(q('.faixa-nome .ver-cartolina')).not.toBeNull();
    band('.ver-cartolina').click();
    await settle();
    expect(qa('.na-parede .vistas-giz button').map((b) => b.getAttribute('aria-label'))).toEqual(['Voltar à leitura', 'Fechar']);
    fixture.componentInstance.close();
    await settle();
    // uma obra jogada duas vezes: na cartolina, a seta não troca a ficha sem dizer
    const original = review('r-hades', 'Hades');
    const revisit = review('r-hades-2', 'Hades', { revisitOf: 'r-hades', completedAt: '2026-02-01' });
    fixture.componentInstance.open(original, 'Ana', [original, revisit]);
    await settle();
    band('.ver-cartolina').click();
    await settle();
    dialog().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await settle();
    expect(q('.na-parede app-review-card')?.getAttribute('data-cor')).toBeTruthy();
    q<HTMLButtonElement>('.na-parede .ver-cartolina')!.click();
    await settle();
    expect(q('.vez-nome')?.textContent).toBe('Original');
    dialog().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await settle();
    expect(q('.vez-nome')?.textContent).toBe('Rejogada');
  });

  it('pelo link, o minimizar no lugar do "só a cartolina" (a página mostra a ficha no mural); o Esc não fecha', async () => {
    fixture.componentInstance.openLoose(review('r-hades', 'Hades'), 'Ana', [], 'ANA', false);
    await settle();
    expect(q('.faixa-nome .ver-cartolina')).toBeNull();
    expect(qa('.faixa-nome button').map((b) => b.getAttribute('aria-label'))).toEqual(['Diminuir o texto', 'Texto em 100%: voltar a 100%', 'Aumentar o texto', 'Ler no escuro', 'Minimizar: ver como fica no mural']);
    expect(q('.assinatura')).not.toBeNull();
    const esc = new Event('cancel', { cancelable: true });
    dialog().dispatchEvent(esc);
    await settle();
    expect(esc.defaultPrevented).toBeTrue();
    expect(dialog().open).toBeTrue();
    expect(q('.assinatura')).not.toBeNull();
  });
  it('no celular, a barra fica sem o "só a cartolina" e sem o minimizar (o dono: "não precisa estar no cel"); no computador, ficam', async () => {
    fixture.componentInstance.open(review('r-hades', 'Hades'));
    await settle();
    // a janela dos testes é de computador: o botão está lá
    expect(getComputedStyle(q('.faixa-nome .ver-cartolina')!).display).not.toBe('none');
    // e a regra do celular (até 600px) o esconde, ao do link também, deixando o grupo que empurra o X para a direita
    const achadas: string[] = [];
    const walk = (list: CSSRuleList, media: string) => {
      for (const r of Array.from(list)) {
        if (r instanceof CSSStyleRule && media.includes('600px') && /\.vistas\S*\s*>\s*\.vista-btn/.test(r.selectorText) && r.style.display === 'none') achadas.push(r.selectorText);
        if (r instanceof CSSMediaRule) walk(r.cssRules, media + r.conditionText);
        else if ('cssRules' in r) walk((r as CSSGroupingRule).cssRules, media);
      }
    };
    for (const sheet of [...Array.from(document.styleSheets), ...document.adoptedStyleSheets]) walk(sheet.cssRules, '');
    expect(achadas.length).toBeGreaterThan(0);
    // o grupo fica (vazio no celular), para o X continuar na beirada mesmo sem o zoom e o ouvir antes dele
    expect(getComputedStyle(q('.faixa-nome .vistas')!).display).toBe('flex');
  });
  /**
   * A altura de cada linha de texto (fora dos cards e dos widgets, e sem as que têm um corpo, a linha em branco e
   * os títulos, que na folha lisa têm a altura da letra deles: a ★ Final), em linhas: a folha não tem pauta, mas
   * nenhuma peça na linha pode esticá-la (o texto de baixo pularia 1 ou 2px, e o ritmo ficaria torto).
   */
  function heights(): { line: number; off: { what: string; height: number }[] } {
    const box = q('.text[data-citavel]')!;
    const line = parseFloat(getComputedStyle(box).lineHeight);
    const off = qa('.text[data-citavel] .linha')
      .filter((e) => !e.closest('.cartao, app-note-widget') && !e.matches('.cartao-topo, .paragrafo:empty, .titulo') && !e.querySelector('.corpo'))
      .map((e) => ({ what: (e.textContent ?? '').trim().slice(0, 24), height: e.getBoundingClientRect().height / line }));
    return { line, off };
  }

  it('na leitura, nada estica a linha: o código, o sutil e as marcas na linha, o bloco de código e a tabela', async () => {
    const F = '```';
    const text = [
      '# Apple',
      '1. Inserir no banco de **PROD**',
      '   1.1. Verificar a tabela VersoesApp (==1 = App; 3 = Totem==)',
      '   1.2. Inserir a linha ((mude o 0.0.0 para a versão))',
      '   ' + F + 'sql',
      "   INSERT INTO VersoesApp VALUES ('0.0.0', getdate(), 0, 0, 1, 'uma linha bem comprida que passa da folha de um lado ao outro')",
      '   ' + F,
      '',
      '2. Conectar na VM',
      '   2.1. Aumentar a versão no `pubspec.yaml`',
      '   2.2. Rodar `source ~/.zshrc` na pasta `pontodigital/Front/AppFlutter/app_flutter`',
      '-# Preços de outubro, podem mudar.',
      'Com [[Mercado]], [o site](https://example.com), ||segredo|| e emoji 🎮 e kanji 漢字.',
      '| a | b | c | d | e | f | g | h | i | j | k | l | m | n | o | p | q | r | s |',
      '| - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - |',
      '| um | dois | três | quatro | cinco | seis | sete | oito | nove | dez | onze | doze | treze | catorze | quinze | dezesseis | dezessete | dezoito | dezenove |',
      'Depois da tabela.',
      'A última.',
    ].join('\n');
    // a barra de rolar que ocupa lugar (a do Windows), do mesmo tamanho em toda máquina de teste
    const bars = document.head.appendChild(document.createElement('style'));
    bars.textContent = '.codigo, .tabela-rolo { scrollbar-width: auto !important; scrollbar-color: auto !important; } .codigo::-webkit-scrollbar, .tabela-rolo::-webkit-scrollbar { height: 12px; background: #ccc; }';
    try {
      fixture.componentInstance.open(note('n-pauta', 'Publicar versão', { text }));
      await settle();
      for (const view of ['leitura']) {
        await wait(50);
        const { off } = heights();
        expect(off.length).toBeGreaterThanOrEqual(8);
        for (const o of off) {
          expect(Math.abs(o.height - Math.round(o.height))).withContext(`${view}: altura de "${o.what}" (${o.height.toFixed(3)} linhas)`).toBeLessThan(0.03);
        }
        // a barra da tabela fica numa linha só dela, e ocupa lugar (sem ela, a conta acima não provaria nada)
        const tabela = q('.tabela-rolo')!;
        expect(tabela.scrollWidth).withContext(`${view}: a tabela rola de lado`).toBeGreaterThan(tabela.clientWidth);
        expect(tabela.offsetHeight - tabela.clientHeight).withContext(`${view}: a barra da tabela`).toBeGreaterThan(5);
        expect(parseFloat(getComputedStyle(tabela).getPropertyValue('--sobra-barra'))).withContext(`${view}: a sobra da tabela`).toBeGreaterThan(0);
        // a do código é a fina desenhada, por cima do pé da última linha: a de verdade não ocupa nada
        const codigo = q('.codigo')!;
        expect(codigo.scrollWidth).withContext(`${view}: o código rola de lado`).toBeGreaterThan(codigo.clientWidth);
        expect(codigo.offsetHeight - codigo.clientHeight).withContext(`${view}: sem a barra de verdade no código`).toBe(0);
      }
    } finally {
      bars.remove();
    }
  });
});
