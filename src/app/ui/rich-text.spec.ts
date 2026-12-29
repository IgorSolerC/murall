import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CODE_COPY, RichText } from './rich-text';
import { iconMask } from './icons';
import { Toasts } from './toast';
import { NoteLinks } from '../core/note-links';
import { Review, sanitizeReview } from '../core/review';

describe('o texto formatado na leitura', () => {
  /** As tarefas marcadas na última renderização (com `checkable`, elas se marcam). */
  let toggled: number[] = [];
  async function render(text: string, links: NoteLinks | null = null, checkable = false): Promise<HTMLElement> {
    TestBed.configureTestingModule({ imports: [RichText], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(RichText);
    fixture.componentRef.setInput('text', text);
    fixture.componentRef.setInput('links', links);
    fixture.componentRef.setInput('checkable', checkable);
    toggled = [];
    fixture.componentInstance.toggled.subscribe((line) => toggled.push(line));
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    return fixture.nativeElement;
  }
  const marker = (li: Element) => getComputedStyle(li, '::before').content;

  afterEach(() => document.querySelectorAll('app-rich-text').forEach((e) => e.remove()));

  it('a divisória, sem a folha lisa em volta (a ficha, os widgets): uma linha inteira, com o traço no meio e as linhas em branco de sempre', async () => {
    const el = await render('Antes\n\n---\n\nDepois');
    el.style.setProperty('--line', '20px');
    const div = el.querySelector<HTMLElement>('.divisoria')!;
    expect(div.offsetHeight).toBe(20);
    expect(getComputedStyle(div).marginTop).toBe('0px');
    expect(Number(getComputedStyle(div).opacity)).toBeCloseTo(0.34, 2);
    const vazias = Array.from(el.querySelectorAll<HTMLElement>('.linha.paragrafo')).filter((e) => !e.textContent);
    expect(vazias.map((e) => e.offsetHeight)).toEqual([20, 20]);
  });

  it('o card: o papel do jeito, o desenho e o título (sem título, o nome do jeito) em cima, e o que tem dentro embaixo', async () => {
    const el = await render('> [!warning] Antes de **ir**\n> - [ ] passaporte\n> fim\n\n> [!pergunta]\n> vale?', null, true);
    const cards = Array.from(el.querySelectorAll<HTMLElement>('.cartao'));
    expect(cards.length).toBe(2);
    // o nome do Obsidian dá na cara do Aviso; o papel é o do jeito, com a tinta escura
    expect(cards[0].dataset['jeito']).toBe('aviso');
    expect(cards[0].getAttribute('role')).toBe('note');
    expect(cards[0].getAttribute('aria-label')).toBe('Antes de ir');
    expect(getComputedStyle(cards[0]).backgroundColor).toBe('rgb(255, 221, 197)');
    expect(cards[0].querySelector('.cartao-topo .cartao-icone svg')).not.toBeNull();
    expect(cards[0].querySelector('.cartao-titulo .negrito')?.textContent).toBe('ir');
    expect(cards[1].querySelector('.cartao-titulo')!.textContent!.trim()).toBe('Pergunta');
    // papel sobre papel, sem fita e sem rasgo: o que tem dentro numa folha clara, com a moldura da cor em volta
    expect(getComputedStyle(cards[0], '::before').content).toBe('none');
    expect(getComputedStyle(cards[0], '::after').content).toBe('none');
    const corpo = cards[0].querySelector<HTMLElement>('.cartao-corpo')!;
    expect(getComputedStyle(corpo).backgroundColor).not.toBe(getComputedStyle(cards[0]).backgroundColor);
    const [fora, dentro] = [cards[0].getBoundingClientRect(), corpo.getBoundingClientRect()];
    expect(dentro.left - fora.left).toBe(5);
    expect(fora.right - dentro.right).toBe(5);
    expect(fora.bottom - dentro.bottom).toBe(5);
    expect(getComputedStyle(cards[0]).borderTopLeftRadius).toBe('10px');
    // a tarefa de dentro marca a linha certa do texto
    cards[0].querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    expect(toggled).toEqual([1]);
  });

  it('o título do card é na letra do título da cartolina, na escala dela, numa faixa de duas linhas da pauta', async () => {
    const el = await render('> [!nota] Ingredientes\n> tilápia');
    el.style.cssText = 'display: block; width: 420px; font-size: 16px; --line: 24px';
    const topo = el.querySelector<HTMLElement>('.cartao-topo')!;
    const titulo = topo.querySelector<HTMLElement>('.cartao-titulo')!;
    const raiz = getComputedStyle(document.documentElement);
    const familia = raiz.getPropertyValue('--f-caneta').trim().split(',')[0].replace(/['"]/g, '');
    expect(getComputedStyle(titulo).fontFamily).toContain(familia);
    expect(getComputedStyle(titulo).fontWeight).toBe(raiz.getPropertyValue('--w-titulo-ficha').trim());
    const escala = Number(raiz.getPropertyValue('--e-titulo-ficha'));
    expect(parseFloat(getComputedStyle(titulo).fontSize)).toBeCloseTo(16 * escala, 1);
    expect(topo.getBoundingClientRect().height).toBeCloseTo(48, 0);
  });

  it('o card abre e fecha na pauta: fechado é só a faixa (duas linhas), aberto soma duas linhas ao que tem dentro', async () => {
    const el = await render('> [!nota] T\n> a\n> b\n\n> [!dica]- F\n> c\n\n> [!vazio]\n> d');
    el.style.cssText = 'display: block; width: 420px; font-size: 16px; --line: 24px';
    const [aberto, fechado, semTopo] = Array.from(el.querySelectorAll<HTMLElement>('.cartao'));
    expect(aberto.getBoundingClientRect().height).toBeCloseTo(24 * 5, 1);
    expect(fechado.getBoundingClientRect().height).toBeCloseTo(24 * 2, 1);
    // sem a faixa (o Vazio sem título): a moldura em cima também, e mesmo assim uma linha a mais que o texto
    expect(semTopo.getBoundingClientRect().height).toBeCloseTo(24 * 2, 1);
    expect(semTopo.querySelector<HTMLElement>('.cartao-corpo')!.getBoundingClientRect().top - semTopo.getBoundingClientRect().top).toBe(5);
  });

  it('os cards seguidos ficam independentes, com cantos arredondados e um pequeno vão entre eles', async () => {
    const el = await render('> [!dica]- A\n> a\n> [!dica]- B\n> b\n> [!nota]- C\n> c\n\n> [!nota]- D\n> d');
    const [a, b, c, d] = Array.from(el.querySelectorAll<HTMLElement>('.cartao'));
    const css = (e: HTMLElement) => getComputedStyle(e);
    // cada card mantém os 4 cantos arredondados e um vão curto entre seguidos (menor que o da linha em branco)
    const vaoAB = b.getBoundingClientRect().top - a.getBoundingClientRect().bottom;
    const vaoBC = c.getBoundingClientRect().top - b.getBoundingClientRect().bottom;
    const vaoCD = d.getBoundingClientRect().top - c.getBoundingClientRect().bottom;
    expect(vaoAB).toBeGreaterThan(0);
    expect(vaoBC).toBeGreaterThan(0);
    expect(vaoAB).toBeLessThan(vaoCD);
    expect(css(a).borderTopLeftRadius).toBe('10px');
    expect(css(a).borderBottomLeftRadius).toBe('10px');
    expect(css(b).borderTopRightRadius).toBe('10px');
    expect(css(b).borderBottomRightRadius).toBe('10px');
    expect(css(c).borderTopLeftRadius).toBe('10px');
    expect(css(c).borderBottomLeftRadius).toBe('10px');
    // sem o fio claro entre eles
    expect(getComputedStyle(b, '::before').content).toBe('none');
    expect(getComputedStyle(c, '::before').content).toBe('none');
    // depois da linha em branco, outro card, solto
    expect(css(d).borderTopLeftRadius).toBe('10px');
    expect(getComputedStyle(d, '::before').content).toBe('none');
  });

  it('o Estudo: o livro no papel rosa, com o nome no lugar do título', async () => {
    const el = await render('> [!study]\n> a');
    const card = el.querySelector<HTMLElement>('.cartao')!;
    expect(card.dataset['jeito']).toBe('rosa');
    expect(card.getAttribute('aria-label')).toBe('Estudo');
    expect(card.querySelector('.cartao-icone svg')).not.toBeNull();
    expect(card.querySelector('.cartao-titulo')!.textContent!.trim()).toBe('Estudo');
  });

  it('o Vazio: sem desenho, o título começa na mesma beirada do texto de dentro', async () => {
    const el = await render('> [!nota] Título\n> texto\n\n> [!blank] Título\n> texto');
    const [nota, card] = Array.from(el.querySelectorAll<HTMLElement>('.cartao'));
    const comDesenho = nota.querySelector<HTMLElement>('.cartao-titulo')!.getBoundingClientRect().left;
    expect(card.dataset['jeito']).toBe('citacao');
    expect(card.querySelector('.cartao-icone')).toBeNull();
    const titulo = card.querySelector<HTMLElement>('.cartao-titulo')!.getBoundingClientRect().left;
    expect(titulo).toBe(card.querySelector<HTMLElement>('.cartao-corpo .linha')!.getBoundingClientRect().left);
    expect(titulo).toBeLessThan(comDesenho);
  });

  it('o Vazio sem título é só o papel: sem a linha de cima, sem a palavra "Vazio" e sem nome para o leitor de tela', async () => {
    const el = await render('> [!vazio]\n> só o texto');
    const card = el.querySelector<HTMLElement>('.cartao')!;
    expect(card.querySelector('.cartao-topo')).toBeNull();
    expect(card.textContent!.trim()).toBe('só o texto');
    expect(card.getAttribute('role')).toBe('note');
    expect(card.hasAttribute('aria-label')).toBeFalse();
  });

  describe('a Fala', () => {
    const conversa = ['> [!fala|lilas]- Mio: おはよう！', '> Ohayou!', '> [!fala|verde]- Kenta: **うん**、おはよう', '> [!fala|verde]- Kenta: 元気？', '> [!fala|lilas] Mio：元気！'].join('\n');

    it('um balão sem desenho e sem a palavra "Fala": quem fala pequeno em cima, e o que disse dentro, com as marcas', async () => {
      const el = await render(conversa);
      const falas = Array.from(el.querySelectorAll<HTMLElement>('.cartao.fala'));
      expect(falas.length).toBe(4);
      expect(el.querySelector('.cartao-icone')).toBeNull();
      expect(falas.map((f) => f.querySelector('.fala-quem')!.textContent)).toEqual(['Mio: ', 'Kenta: ', 'Kenta: ', 'Mio: ']);
      expect(falas.map((f) => f.querySelector('.cartao-titulo')!.textContent!.trim())).toEqual(['おはよう！', 'うん、おはよう', '元気？', '元気！']);
      expect(falas[1].querySelector('.cartao-titulo .enf.negrito')?.textContent).toBe('うん');
      // o nome fica em cima do balão, fora dele, na tinta do papel
      const quem = falas[0].querySelector<HTMLElement>('.fala-quem')!;
      expect(quem.getBoundingClientRect().bottom).toBeLessThanOrEqual(falas[0].getBoundingClientRect().top);
      expect(getComputedStyle(quem).color).toBe(getComputedStyle(falas[0].querySelector('.cartao-titulo')!).color);
      // o leitor de tela lê "Mio: おはよう！" (os dois-pontos escondidos da vista)
      expect(getComputedStyle(quem.querySelector('.sr-only')!).position).toBe('absolute');
    });

    it('o nome inteiro, mesmo em cima de um balão mais estreito que ele', async () => {
      const curto = (await render('> [!fala|verde]- ケンタくんのお父さん: うん')).querySelector<HTMLElement>('.cartao.fala')!;
      const nome = curto.querySelector<HTMLElement>('.fala-quem')!;
      expect(nome.offsetWidth).toBeGreaterThan(curto.offsetWidth);
      expect(nome.scrollWidth).toBeLessThanOrEqual(nome.clientWidth);
    });

    it('a linha em branco entre duas falas (o jeito de separar cards do Obsidian) não acaba a conversa', async () => {
      const el = await render(['> [!fala|verde]- Kenta: oi', '', '> [!fala|verde]- Kenta: tudo bem?', '', '> [!fala|lilas]- Mio: tudo!'].join('\n'));
      const falas = Array.from(el.querySelectorAll<HTMLElement>('.cartao.fala'));
      expect(falas.map((f) => f.classList.contains('mesma'))).toEqual([false, true, false]);
      expect(falas.map((f) => f.classList.contains('fala-1'))).toEqual([true, false, false]);
    });

    it('a mesma pessoa de novo: o nome só para o leitor de tela, e o balão perto do de cima', async () => {
      const el = await render(conversa);
      const falas = Array.from(el.querySelectorAll<HTMLElement>('.cartao.fala'));
      expect(falas.map((f) => f.classList.contains('mesma'))).toEqual([false, false, true, false]);
      expect(falas.map((f) => f.classList.contains('fala-1'))).toEqual([true, false, false, false]);
      expect(falas[2].querySelector('.fala-quem')!.classList).toContain('sr-only');
      expect(getComputedStyle(falas[2]).marginTop).toBe('4.8px');
      // a primeira e a que muda de pessoa com o ar do nome em cima (os números da ficha, no laboratório)
      expect(getComputedStyle(falas[0]).marginTop).toBe('27.2px');
      expect(getComputedStyle(falas[1]).marginTop).toBe('30.4px');
    });

    it('do tamanho do que diz, com o bico no canto de cima da esquerda, sem sombra, sem se unir ao card vizinho', async () => {
      const el = await render(['> [!nota] Cena', '> a', '> [!fala|lilas]- Mio: oi', '> [!fala|lilas]- ' + 'palavra '.repeat(80), '> [!nota] Depois', '> b'].join('\n'));
      el.style.width = '600px';
      const [cena, curta, longa, depois] = Array.from(el.querySelectorAll<HTMLElement>('.cartao'));
      expect(curta.offsetWidth).toBeLessThan(300);
      expect(longa.offsetWidth).toBe(600);
      const s = getComputedStyle(curta);
      expect([s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomLeftRadius]).toEqual(['4px', '16px', '16px']);
      expect(s.boxShadow).toBe('none');
      // sem nome escrito, o balão não diz quem fala e fica perto do de cima
      expect(longa.querySelector('.fala-quem')).toBeNull();
      expect(longa.classList).toContain('mesma');
      // os cards em volta ficam com os cantos deles e com ar
      expect(getComputedStyle(cena).borderBottomLeftRadius).toBe('10px');
      expect(getComputedStyle(depois).borderTopLeftRadius).toBe('10px');
      expect(getComputedStyle(curta).marginTop).toBe('33.6px');
      expect(getComputedStyle(depois).marginTop).toBe('17.6px');
    });

    it('a fala fechada abre com o toque, e mostra o que tem dentro', async () => {
      const el = await render('> [!fala]- Mio: おはよう\n> Ohayou');
      const d = el.querySelector<HTMLDetailsElement>('details.cartao.fala')!;
      expect(d.open).toBeFalse();
      d.querySelector<HTMLElement>('summary')!.click();
      expect(d.open).toBeTrue();
      expect(d.querySelector('.cartao-corpo')!.textContent!.trim()).toBe('Ohayou');
    });
  });

  it('o Vazio com um título só de marcas, sem letra nenhuma, continua com a linha de cima', async () => {
    const el = await render('> [!vazio] ****\n> x');
    expect(el.querySelector('.cartao-topo')).not.toBeNull();
  });

  it('o Vazio sem título leva no papel a âncora da linha de cima: a prévia acompanha o cursor nela', async () => {
    TestBed.configureTestingModule({ imports: [RichText], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(RichText);
    fixture.componentRef.setInput('text', 'a\n> [!vazio]\n> b\n\n> [!vazio] T\n> c');
    fixture.componentRef.setInput('anchors', true);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const [sem, com] = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.cartao'));
    expect(sem.dataset['l']).toBe('1');
    expect(sem.querySelector<HTMLElement>('.cartao-corpo .linha')!.dataset['l']).toBe('2');
    expect(com.hasAttribute('data-l')).toBeFalse();
    expect(com.querySelector<HTMLElement>('.cartao-topo')!.dataset['l']).toBe('4');
  });

  it('o Vazio que fecha, sem título: a setinha na beirada da direita é o toque, com o nome só para o leitor de tela', async () => {
    const el = await render('> [!vazio]-\n> dentro');
    const details = el.querySelector<HTMLDetailsElement>('details.cartao')!;
    const summary = details.querySelector<HTMLElement>('summary')!;
    expect(summary.querySelector('.cartao-titulo')).toBeNull();
    expect(summary.querySelector('.cartao-icone')).toBeNull();
    expect(summary.textContent!.trim()).toBe('Card sem título');
    // a setinha presa na beirada da direita (como em todo card que fecha), e a faixa de duas linhas da pauta para tocar
    const seta = summary.querySelector<HTMLElement>('.cartao-seta')!.getBoundingClientRect();
    expect(summary.getBoundingClientRect().right - seta.right).toBeCloseTo(parseFloat(getComputedStyle(summary).paddingRight), 0);
    expect(summary.getBoundingClientRect().height).toBeCloseTo(2 * parseFloat(getComputedStyle(summary).minHeight), 0);
    expect(parseFloat(getComputedStyle(summary).minHeight)).toBeGreaterThan(20);
    expect(details.open).toBeFalse();
    summary.click();
    expect(details.open).toBeTrue();
  });

  it('a caixinha mostra o que o texto diz: sem o texto novo (nada salvo), ela não fica marcada; com ele, fica', async () => {
    TestBed.configureTestingModule({ imports: [RichText], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(RichText);
    fixture.componentRef.setInput('text', '- [ ] leite');
    fixture.componentRef.setInput('checkable', true);
    let save = false;
    fixture.componentInstance.toggled.subscribe(() => save && fixture.componentRef.setInput('text', '- [x] leite'));
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const box = () => (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    box().click();
    await fixture.whenStable();
    expect(box().checked).toBeFalse();
    save = true;
    box().click();
    await fixture.whenStable();
    expect(box().checked).toBeTrue();
  });

  it('o card que fecha: o título abre e fecha (o "-" começa fechado, o "+", aberto), e o toque fica nele', async () => {
    const el = await render('> [!dica]- Fechado\n> dentro\n\n> [!dica]+ Aberto\n> também');
    const [fechado, aberto] = Array.from(el.querySelectorAll<HTMLDetailsElement>('details.cartao'));
    expect(fechado.open).toBeFalse();
    expect(aberto.open).toBeTrue();
    let reached = 0;
    el.addEventListener('click', () => reached++);
    fechado.querySelector('summary')!.click();
    await new Promise((r) => setTimeout(r));
    expect(fechado.open).toBeTrue();
    expect(reached).toBe(0);
    expect(getComputedStyle(fechado.querySelector('summary')!).listStyleType).toBe('none');
  });

  it('o título do card que fecha abre na hora com um toque; arrastar por cima não abre, e o toque duplo e o triplo não fecham de novo', async () => {
    const el = await render('> [!dica]- ごはんは何ですか？\n> dentro');
    const details = el.querySelector<HTMLDetailsElement>('details.cartao')!;
    const summary = details.querySelector<HTMLElement>('summary')!;
    const title = summary.querySelector<HTMLElement>('.cartao-titulo')!;
    /** O mouse desce e sobe no título, e o navegador conta o toque (`detail`); `pick` é o que fica selecionado depois. */
    const press = (detail: number, pick?: () => void) => {
      summary.focus();
      title.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' }));
      pick?.();
      title.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }));
    };
    const selectTitle = () => getSelection()!.selectAllChildren(title);
    const selectWord = () => {
      const range = document.createRange();
      range.setStart(title.firstChild!, 0);
      range.setEnd(title.firstChild!, 3);
      getSelection()!.removeAllRanges();
      getSelection()!.addRange(range);
    };

    // arrastou por cima do título: a seleção fica, o card não abre, e o foco não fica no título
    getSelection()!.removeAllRanges();
    press(1, selectTitle);
    expect(details.open).withContext('arrastou').toBeFalse();
    expect(getSelection()!.toString()).toBe('ごはんは何ですか？');
    expect(document.activeElement).not.toBe(summary);

    // um toque só abre na hora, sem esperar o segundo (pedido do dono, 02/dez)
    getSelection()!.removeAllRanges();
    press(1);
    expect(details.open).withContext('um toque').toBeTrue();

    // o toque duplo escolhe uma palavra e o triplo, a linha: o primeiro toque abriu, e eles não fecham de novo
    press(2, selectWord);
    expect(details.open).withContext('toque duplo').toBeTrue();
    press(3, selectTitle);
    expect(details.open).withContext('toque triplo').toBeTrue();

    // um toque no título já selecionado (ele só desfaz a seleção) fecha
    selectTitle();
    press(1);
    expect(details.open).withContext('tocou no título selecionado').toBeFalse();

    // o teclado abre na hora, mesmo com o título selecionado
    selectTitle();
    summary.click();
    expect(details.open).withContext('Enter no título selecionado').toBeTrue();

    // clicar rápido (detail >= 2) na setinha ou na área vazia sem texto selecionado abre/fecha normalmente
    getSelection()!.removeAllRanges();
    const seta = summary.querySelector<HTMLElement>('.cartao-seta')!;
    seta.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' }));
    seta.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 2 }));
    expect(details.open).withContext('clique rápido na setinha fecha').toBeFalse();
    seta.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' }));
    seta.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 2 }));
    expect(details.open).withContext('clique rápido na setinha abre').toBeTrue();
  });

  it('dois cards tocados um logo depois do outro abrem os dois', async () => {
    const el = await render('> [!dica]- Um\n> dentro\n\n> [!dica]- Dois\n> também');
    const cards = Array.from(el.querySelectorAll<HTMLDetailsElement>('details.cartao'));
    for (const d of cards) {
      const title = d.querySelector<HTMLElement>('.cartao-titulo')!;
      title.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' }));
      title.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    }
    await new Promise((r) => setTimeout(r, 400));
    expect(cards.map((d) => d.open)).toEqual([true, true]);
  });

  it('o spoiler é uma tarja: o texto fica de fora do leitor de tela e do Tab até tocar, e o toque não chega à ficha', async () => {
    const el = await render('O fim: ||ele **volta**|| e pronto.');
    const parts = Array.from(el.querySelectorAll<HTMLElement>('.spoiler'));
    // o negrito no meio é outro pedaço do mesmo spoiler
    expect(parts.length).toBe(2);
    expect(parts[0].getAttribute('role')).toBe('button');
    expect(parts[0].getAttribute('tabindex')).toBe('0');
    expect(parts[0].getAttribute('aria-label')).toBe('Spoiler escondido: revelar');
    expect(parts.every((p) => p.querySelector('.spoiler-texto')!.hasAttribute('inert'))).toBeTrue();
    expect(getComputedStyle(parts[0]).color).toBe('rgba(0, 0, 0, 0)');
    let reached = 0;
    el.addEventListener('click', () => reached++);
    parts[1].click();
    // os dois pedaços revelam juntos, e o clique parou no spoiler
    expect(parts.every((p) => p.classList.contains('revelado'))).toBeTrue();
    expect(parts.every((p) => !p.querySelector('.spoiler-texto')!.hasAttribute('inert') && !p.hasAttribute('role') && p.getAttribute('tabindex') === '-1')).toBeTrue();
    expect(reached).toBe(0);
    // (a tinta volta numa transição curta)
    await new Promise((r) => setTimeout(r, 400));
    expect(getComputedStyle(parts[0]).color).not.toBe('rgba(0, 0, 0, 0)');
    // revelado, o toque segue o caminho de sempre
    parts[0].click();
    expect(reached).toBe(1);
  });

  it('o texto sem marcas quebra a linha no "\\r" sozinho, como o formatado (cada linha a sua)', async () => {
    const plain = await render('um\rdois\r\ntrês');
    expect(Array.from(plain.querySelectorAll('.linha')).map((l) => l.textContent)).toEqual(['um', 'dois', 'três']);
    document.querySelectorAll('app-rich-text').forEach((e) => e.remove());
    TestBed.resetTestingModule();
    const formatted = await render('**um**\rdois\r\ntrês');
    expect(Array.from(formatted.querySelectorAll('.linha')).map((l) => l.textContent)).toEqual(['um', 'dois', 'três']);
  });

  it('o spoiler revela também com Enter; outro spoiler na linha continua escondido', async () => {
    const el = await render('||um|| e ||dois||');
    const [a, b] = Array.from(el.querySelectorAll<HTMLElement>('.spoiler'));
    a.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(a.classList).toContain('revelado');
    expect(b.classList).not.toContain('revelado');
  });

  it('a lista numerada mostra o número, e a comum, o ponto (não o ponto nas duas)', async () => {
    const el = await render('- leite\n- ovos\n\n3. três\n4. quatro');
    const [bullet] = Array.from(el.querySelectorAll('ul.lista li'));
    const numbered = Array.from(el.querySelectorAll('ol li'));
    expect(marker(bullet)).toBe('"•"');
    expect(marker(numbered[0])).not.toBe('"•"');
    expect(el.querySelector('ol')!.getAttribute('start')).toBe('3');
  });

  it('a lista de dentro com o número do pai escreve "1.1.", "1.2.", com mais lugar para o número', async () => {
    const el = await render('1. teste 1\n  1.1. teste 11\n  1.2. teste 12\n2. teste 2');
    const inner = Array.from(el.querySelectorAll<HTMLElement>('ol ol > li'));
    expect(inner.map((li) => li.getAttribute('data-pre'))).toEqual(['1.', '1.']);
    expect(marker(inner[0])).toContain('1.');
    const outer = el.querySelector<HTMLElement>('ol > li')!;
    expect(outer.hasAttribute('data-pre')).toBeFalse();
    expect(parseFloat(getComputedStyle(inner[0]).paddingLeft)).toBeGreaterThan(parseFloat(getComputedStyle(outer).paddingLeft));
  });

  it('a tabela no jeito dela (sem a marca, a branca): cada fileira com uma linha e meia, e o ar da folha em volta', async () => {
    const T = '| A | B |\n| --- | --- |\n| 1 | 2 |\n| 3 | 4 |';
    TestBed.configureTestingModule({ imports: [RichText], providers: [provideZonelessChangeDetection()] });
    for (const look of ['', 'listrada', 'quadriculada', 'caneta', 'recibo']) {
      const fixture = TestBed.createComponent(RichText);
      fixture.componentRef.setInput('text', `antes\n${look ? `{{tabela: ${look}}}\n` : ''}${T}\ndepois`);
      const el: HTMLElement = fixture.nativeElement;
      el.style.setProperty('--line', '24px');
      el.style.setProperty('--tabela-ar', '6px');
      document.body.appendChild(el);
      await fixture.whenStable();
      const rolo = el.querySelector<HTMLElement>('.tabela-rolo')!;
      expect(rolo.classList).withContext(look).toContain('jeito-' + (look || 'branca'));
      // a marca não aparece
      expect(el.textContent).not.toContain('{{');
      const rows = Array.from(el.querySelectorAll<HTMLElement>('.tabela tr'));
      expect(rows.length).withContext(look).toBe(3);
      for (const r of rows) expect(Math.round(r.getBoundingClientRect().height)).withContext(look).toBe(36);
      // o ar pedido por quem usa, igual em cima e embaixo da folha
      const papel = el.querySelector('.tabela-papel')!.getBoundingClientRect();
      const [antes, depois] = Array.from(el.querySelectorAll<HTMLElement>('.linha.paragrafo'), (l) => l.getBoundingClientRect());
      expect(papel.top - antes.bottom).withContext(look).toBeCloseTo(6, 0);
      expect(depois.top - papel.bottom).withContext(look).toBeCloseTo(6, 0);
      el.remove();
    }
  });

  it('nada da tabela vaza do papel: as faixas e os fios são uma caixa só da fileira, por dentro da moldura', async () => {
    const T = '| Partícula | Dias em que apareceu | Uso |\n| --- | --- | ---: |\n| で | 16 de 17 | 94% |\n| か | 13 de 15 | 87% |\n| は | 17 de 17 | 100% |';
    TestBed.configureTestingModule({ imports: [RichText], providers: [provideZonelessChangeDetection()] });
    for (const look of ['branca', 'listrada', 'quadriculada', 'caneta', 'recibo']) {
      const fixture = TestBed.createComponent(RichText);
      fixture.componentRef.setInput('text', `{{tabela: ${look}}}\n${T}`);
      const el: HTMLElement = fixture.nativeElement;
      // um lugar que não cai num pixel inteiro: era onde a célula e o papel paravam em pixels diferentes
      el.style.cssText = 'position:absolute;left:10.37px;top:8.61px;width:600px;font-size:17.3px;--line:24.7px';
      document.body.appendChild(el);
      await fixture.whenStable();
      const papel = el.querySelector('.tabela-papel')!.getBoundingClientRect();
      // a Caneta não tem papel: a moldura é o próprio contorno
      const moldura = look === 'caneta' ? 1 : 4.9;
      for (const tr of Array.from(el.querySelectorAll<HTMLElement>('.tabela tr'))) {
        const r = tr.getBoundingClientRect();
        expect(r.left - papel.left).withContext(look).toBeGreaterThanOrEqual(moldura);
        expect(papel.right - r.right).withContext(look).toBeGreaterThanOrEqual(moldura);
        expect(getComputedStyle(tr, '::before').position).withContext(look).toBe('absolute');
        for (const c of Array.from(tr.children)) {
          expect(getComputedStyle(c).backgroundColor).withContext(look).toBe('rgba(0, 0, 0, 0)');
          expect(getComputedStyle(c).backgroundImage).withContext(look).toBe('none');
        }
      }
      expect(papel.bottom - el.querySelector('.tabela')!.getBoundingClientRect().bottom).withContext(look).toBeGreaterThanOrEqual(moldura);
      // e o rolo não ganha barra nenhuma com a tabela que cabe
      const rolo = el.querySelector<HTMLElement>('.tabela-rolo')!;
      expect(rolo.scrollWidth).withContext(look).toBe(rolo.clientWidth);
      el.remove();
    }
  });

  describe('ordenar a tabela por uma coluna (só na leitura: `sortable`)', () => {
    const T = '| Jogo [[Lista]] | Uso | Quando |\n| --- | ---: | --- |\n| Hades | 94% | 02/01/2026 |\n| Celeste | a ver | 15/12/2025 |\n| Tunic | 100% |  |\n| Ori | 9% | 01/02/2026 |';
    let fixture: ComponentFixture<RichText>;
    let el: HTMLElement;
    beforeEach(async () => {
      TestBed.configureTestingModule({ imports: [RichText], providers: [provideZonelessChangeDetection()] });
      fixture = TestBed.createComponent(RichText);
      el = fixture.nativeElement;
      fixture.componentRef.setInput('text', T + '\n\n- [ ] tarefa');
      fixture.componentRef.setInput('links', { resolve: (title) => sanitizeReview({ id: 'n1', kind: 'anotacoes', game: { name: title } } as Review), open: () => opened++ } satisfies NoteLinks);
      fixture.componentRef.setInput('sortable', 'nota-1');
      opened = 0;
      document.body.appendChild(el);
      await fixture.whenStable();
    });
    let opened = 0;
    const th = (i: number) => el.querySelectorAll<HTMLElement>('.tabela th')[i];
    const col = (i: number) => Array.from(el.querySelectorAll('.tabela tbody tr'), (r) => r.children[i].textContent);
    const press = async (target: HTMLElement) => {
      target.click();
      await fixture.whenStable();
    };

    it('tocar no nome ordena, de novo inverte, e a terceira vez volta à ordem escrita', async () => {
      await press(th(1));
      expect(col(1)).toEqual(['9%', '94%', '100%', 'a ver']);
      expect(th(1).getAttribute('aria-sort')).toBe('ascending');
      expect(th(0).hasAttribute('aria-sort')).toBeFalse();
      await press(th(1));
      expect(col(1)).toEqual(['a ver', '100%', '94%', '9%']);
      expect(th(1).getAttribute('aria-sort')).toBe('descending');
      await press(th(1));
      expect(col(0)).toEqual(['Hades', 'Celeste', 'Tunic', 'Ori']);
      expect(th(1).hasAttribute('aria-sort')).toBeFalse();
    });

    it('outra coluna ordena por ela, a vazia no fim; cada fileira lembra a linha dela no texto', async () => {
      await press(th(1));
      await press(th(2));
      expect(col(2)).toEqual(['15/12/2025', '02/01/2026', '01/02/2026', '']);
      expect(Array.from(el.querySelectorAll<HTMLElement>('.tabela tbody tr'), (r) => r.dataset['fileira'])).toEqual(['1', '0', '3', '2']);
      expect(th(1).hasAttribute('aria-sort')).toBeFalse();
    });

    it('o botão do teclado diz o que vai fazer, e não ocupa lugar na linha', async () => {
      const button = th(1).querySelector<HTMLButtonElement>('button.ordena')!;
      expect(button.getAttribute('aria-label')).toBe('Ordenar por Uso, do menor para o maior');
      expect(th(2).querySelector('button.ordena')!.getAttribute('aria-label')).toBe('Ordenar por Quando, do mais antigo para o mais recente');
      expect(th(0).querySelector('button.ordena')!.getAttribute('aria-label')).toBe('Ordenar por Jogo Lista, de A a Z');
      const width = () => el.querySelector('.tabela')!.getBoundingClientRect().width;
      const before = width();
      await press(button);
      expect(col(1)[0]).toBe('9%');
      expect(button.getAttribute('aria-label')).toBe('Ordenar por Uso, do maior para o menor');
      await press(button);
      expect(button.getAttribute('aria-label')).toBe('Voltar à ordem em que a tabela foi escrita');
      expect(width()).toBe(before);
      fixture.componentRef.setInput('sortable', null);
      await fixture.whenStable();
      expect(width()).toBe(before);
    });

    it('o link do nome abre a anotação dele, sem ordenar', async () => {
      await press(th(0).querySelector<HTMLElement>('.elo')!);
      expect(opened).toBe(1);
      expect(col(0)).toEqual(['Hades', 'Celeste', 'Tunic', 'Ori']);
    });

    it('marcar uma tarefa guarda a ordem; outra anotação começa na escrita', async () => {
      await press(th(1));
      fixture.componentRef.setInput('text', T + '\n\n- [x] tarefa');
      await fixture.whenStable();
      expect(col(1)[0]).toBe('9%');
      fixture.componentRef.setInput('sortable', 'nota-2');
      await fixture.whenStable();
      expect(col(1)[0]).toBe('94%');
    });

    it('numa tabela grande, o que cabe na tela troca na hora, e o resto logo depois do último toque', async () => {
      const N = 900;
      const of = (i: number) => (i * 7919) % 10007;
      const big = (n: number) => '| N | Nome |\n| --- | --- |\n' + Array.from({ length: n }, (_, i) => `| ${of(i)} | jogo ${i} |`).join('\n');
      const up = Array.from({ length: N }, (_, i) => of(i)).sort((a, b) => a - b);
      const all = () => col(0).map(Number);
      const settle = async (want: number[]) => {
        for (let i = 0; i < 100 && all().join() !== want.join(); i++) await new Promise((r) => setTimeout(r, 20));
        expect(all()).toEqual(want);
      };
      fixture.componentRef.setInput('text', big(N));
      await fixture.whenStable();
      const row = el.querySelector('.tabela tbody tr')!;
      const screen = Math.ceil(innerHeight / 20);
      th(0).click();
      fixture.detectChanges();
      // na mesma volta, sem esperar quadro nenhum
      expect(all().slice(0, screen)).toEqual(up.slice(0, screen));
      await settle(up);
      // tocar sem parar, com a troca de baixo por fazer: vale o último toque, também depois de passar pela ordem escrita
      const now = (want: number[]) => {
        th(0).click();
        fixture.detectChanges();
        expect(all().slice(0, screen)).toEqual(want.slice(0, screen));
      };
      const written = Array.from({ length: N }, (_, i) => of(i));
      now([...up].reverse());
      now(written);
      now(up);
      await settle(up);
      now([...up].reverse());
      now(written);
      await settle(written);
      // as fileiras são as mesmas da página, só noutro lugar (nada é desenhado de novo)
      expect(el.querySelector('.tabela tbody tr')).toBe(row);
    });

    it('o texto muda com a tabela ordenada: a fileira nova entra no lugar dela, a tirada sai, e a ordem escrita volta', async () => {
      const t = (...v: number[]) => '| N |\n| --- |\n' + v.map((n) => `| ${n} |`).join('\n');
      const of = () => Array.from(el.querySelectorAll<HTMLElement>('.tabela tbody tr'), (r) => `${r.textContent!.trim()}@${r.dataset['fileira']}`);
      fixture.componentRef.setInput('text', t(5, 3, 9));
      await fixture.whenStable();
      await press(th(0));
      expect(of()).toEqual(['3@1', '5@0', '9@2']);
      fixture.componentRef.setInput('text', t(5, 3, 9, 1, 7));
      await fixture.whenStable();
      expect(of()).toEqual(['1@3', '3@1', '5@0', '7@4', '9@2']);
      fixture.componentRef.setInput('text', t(8, 2));
      await fixture.whenStable();
      expect(of()).toEqual(['2@1', '8@0']);
      await press(th(0));
      await press(th(0));
      expect(of()).toEqual(['8@0', '2@1']);
      fixture.componentRef.setInput('text', t(8, 2, 4));
      await fixture.whenStable();
      expect(of()).toEqual(['8@0', '2@1', '4@2']);
    });

    it('fora da leitura (a cartolina, a prévia, o PDF) e com uma fileira só, a tabela não ordena', async () => {
      fixture.componentRef.setInput('sortable', null);
      await fixture.whenStable();
      expect(el.querySelector('.ordena, .ordenavel')).toBeNull();
      await press(th(1));
      expect(col(1)[0]).toBe('94%');
      fixture.componentRef.setInput('sortable', 'nota-1');
      fixture.componentRef.setInput('text', '| A |\n| --- |\n| 1 |');
      await fixture.whenStable();
      expect(el.querySelector('.ordena')).toBeNull();
    });
  });

  it('todo bloco logo depois de um card tem o respiro pedido por quem usa (`--cartao-depois`)', async () => {
    // (a citação colada no card é dele, e as listas têm a margem delas; as outras vêm logo embaixo, sem linha em branco)
    const DEPOIS = ['texto', '-# sutil', '```\ncódigo\n```', '{{contador: 2027-01-01}}', '| A |\n| --- |\n| 1 |'];
    const el = await render(DEPOIS.map((text, i) => `> [!aviso] Card ${i}\n> dentro\n${text}`).join('\n'));
    el.style.setProperty('--cartao-depois', '13px');
    const cards = [...el.querySelectorAll('.cartao')];
    expect(cards.length).toBe(DEPOIS.length);
    cards.forEach((card, i) => {
      const next = card.nextElementSibling!;
      expect(next.classList.contains('cartao')).withContext(DEPOIS[i]).toBeFalse();
      expect(getComputedStyle(next).marginTop).withContext(DEPOIS[i]).toBe('13px');
    });
  });

  it('a tabela tem o broche de ampliar no canto do papel, e sobe para o meio da tela (a Caneta na folha creme)', async () => {
    const T = '| Jogo | Horas |\n| --- | --- |\n| Hades | 40 |';
    TestBed.configureTestingModule({ imports: [RichText], providers: [provideZonelessChangeDetection()] });
    for (const look of ['', 'listrada', 'quadriculada', 'caneta', 'recibo']) {
      const fixture = TestBed.createComponent(RichText);
      fixture.componentRef.setInput('text', `antes\n${look ? `{{tabela: ${look}}}\n` : ''}${T}\ndepois`);
      const el: HTMLElement = fixture.nativeElement;
      document.body.appendChild(el);
      await fixture.whenStable();
      el.style.width = '600px';
      el.style.fontSize = '16px';
      const peca = el.querySelector<HTMLElement>('.tabela-peca')!;
      expect(peca.classList).toContain('amplia');
      expect(peca.querySelector('.tabela-rolo')).not.toBeNull();
      const knob = peca.querySelector<HTMLButtonElement>(':scope > app-zoom-knob button')!;
      expect(knob.getAttribute('aria-label')).toBe('Ampliar a tabela: Jogo, Horas');
      // a peça é do tamanho do papel (a tabela curta não ocupa a linha toda), que continua com 16em no mínimo
      const papel = peca.querySelector<HTMLElement>('.tabela-papel')!;
      expect(Math.abs(peca.getBoundingClientRect().width - papel.getBoundingClientRect().width)).withContext(look).toBeLessThan(1);
      expect(Math.round(papel.getBoundingClientRect().width)).withContext(look).toBe(256);
      // o broche em cima do canto, para não cobrir o nome da última coluna (o meio dele a 2px da beirada, para dentro)
      const k = peca.querySelector('app-zoom-knob')!.getBoundingClientRect();
      const r = peca.getBoundingClientRect();
      expect(Math.round(k.left + k.width / 2 - r.right)).withContext(look).toBe(-2);
      expect(Math.round(k.top + k.height / 2 - r.top)).withContext(look).toBe(0);

      let bubbled = 0;
      el.addEventListener('click', () => bubbled++);
      knob.click();
      expect(bubbled).toBe(0);
      expect(peca.classList).withContext(look).toContain('erguida');
      // os jeitos de papel sobem com o papel deles; a Caneta, escrita na cartolina, ganha a folha creme
      expect(peca.classList.contains('erguida-papel')).withContext(look).toBe(look === 'caneta');
      // da largura do que ela desenha (na Caneta, com a margem da folha creme, igual dos dois lados), e da altura do que tem dentro
      const drawn = papel.offsetWidth + (look === 'caneta' ? 24 : 0);
      expect(Math.abs(parseFloat(peca.style.width) - drawn)).withContext(look).toBeLessThanOrEqual(1);
      expect(peca.style.height).withContext(look).toBe('fit-content');
      if (look === 'caneta') {
        const t = papel.getBoundingClientRect();
        const p = peca.getBoundingClientRect();
        expect(Math.abs(t.left - p.left - (p.right - t.right))).withContext('margens da folha').toBeLessThan(1);
      }
      // maior, mas não um letreiro: até 2,5 vezes, como o contador
      expect(Number(peca.style.getPropertyValue('--erguida-zoom'))).withContext(look).toBeGreaterThan(1);
      expect(Number(peca.style.getPropertyValue('--erguida-zoom'))).withContext(look).toBeLessThanOrEqual(2.5);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      for (let i = 0; i < 100 && peca.classList.contains('erguida'); i++) await new Promise((res) => setTimeout(res, 20));
      expect(peca.classList).withContext(look).not.toContain('erguida');
      el.remove();
    }
  });

  it('tabelas coladas, sem linha em branco: cada uma com o ar dela, e o texto de baixo também', async () => {
    const T = '| A | B |\n| --- | --- |\n| 1 | 2 |';
    const LOOKS = ['recibo', 'listrada', 'quadriculada', 'caneta', 'branca'];
    TestBed.configureTestingModule({ imports: [RichText], providers: [provideZonelessChangeDetection()] });
    for (const de of LOOKS) {
      for (const para of LOOKS) {
        const fixture = TestBed.createComponent(RichText);
        fixture.componentRef.setInput('text', `{{tabela: ${de}}}\n${T}\n{{tabela: ${para}}}\n${T}\nfim`);
        const el: HTMLElement = fixture.nativeElement;
        el.style.cssText = 'display:block;width:600px;font-size:16px;line-height:24px;--line:24px;--tabela-ar:6px';
        document.body.appendChild(el);
        await fixture.whenStable();
        const papeis = Array.from(el.querySelectorAll('.tabela-papel'), (p) => p.getBoundingClientRect());
        const pecas = Array.from(el.querySelectorAll<HTMLElement>('.tabela-peca'));
        expect(pecas.length).withContext(`${de} e ${para}`).toBe(2);
        const fim = Array.from(el.querySelectorAll<HTMLElement>('.linha')).at(-1)!;
        expect(papeis[1].top - papeis[0].bottom).withContext(`${de} e ${para}`).toBeCloseTo(12, 0);
        expect(fim.getBoundingClientRect().top - papeis[1].bottom).withContext(`${de} e ${para}`).toBeCloseTo(6, 0);
        el.remove();
      }
    }
  });

  it('a tabela larga sobe inteira, sem encolher a letra: maior que a tela, ela rola de lado no alto', async () => {
    const cells = (n: number, w: string) => '| ' + Array.from({ length: n }, (_, i) => `${w}${i}`).join(' | ') + ' |';
    const T = [cells(12, 'Coluna comprida '), '| ' + Array(12).fill('---').join(' | ') + ' |', cells(12, 'valor bem longo ')].join('\n');
    const el = await render(T);
    el.style.width = '300px';
    const peca = el.querySelector<HTMLElement>('.tabela-peca')!;
    const rolo = peca.querySelector<HTMLElement>('.tabela-rolo')!;
    const papel = peca.querySelector<HTMLElement>('.tabela-papel')!;
    // no texto, a peça vai até a linha e a tabela rola
    expect(Math.round(peca.getBoundingClientRect().width)).toBe(300);
    rolo.scrollLeft = 200;
    const full = papel.scrollWidth;
    peca.querySelector<HTMLButtonElement>('app-zoom-knob button')!.click();
    expect(peca.classList).toContain('erguida');
    // do zoom 1 para cima, e da largura da tabela inteira (a rolada também) ou da tela
    const zoom = Number(peca.style.getPropertyValue('--erguida-zoom'));
    expect(zoom).toBeGreaterThanOrEqual(1);
    const w = parseFloat(peca.style.width);
    expect(w).toBeGreaterThan(300);
    expect(w).toBeLessThanOrEqual(Math.max(full, innerWidth));
    if (full * zoom > innerWidth) {
      expect(w * zoom).toBeLessThanOrEqual(innerWidth);
      expect(getComputedStyle(rolo).overflowX).toBe('auto');
      // o papel para na beirada da peça, e rola de lado
      expect(peca.classList).toContain('erguida-estreita');
      expect(Math.round(rolo.getBoundingClientRect().right)).toBe(Math.round(peca.getBoundingClientRect().right));
      expect(rolo.scrollWidth).toBeGreaterThan(rolo.clientWidth);
    }
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    for (let i = 0; i < 100 && peca.classList.contains('erguida'); i++) await new Promise((res) => setTimeout(res, 20));
    expect(peca.style.width).toBe('');
    // a rolagem de lado de antes volta
    expect(rolo.scrollLeft).toBe(200);
  });

  it('o texto sutil ("-# ") é menor e mais claro, na mesma altura de linha', async () => {
    const el = await render('normal\n-# um **detalhe**');
    const [plain, subtle] = Array.from(el.querySelectorAll<HTMLElement>('.linha'));
    expect(subtle.classList).toContain('sutil');
    expect(subtle.textContent).toBe('um detalhe');
    const small = subtle.querySelector<HTMLElement>('.sutil-texto')!;
    expect(parseFloat(getComputedStyle(small).fontSize)).toBeLessThan(parseFloat(getComputedStyle(plain).fontSize));
    expect(getComputedStyle(subtle).color).not.toBe(getComputedStyle(plain).color);
    expect(subtle.getBoundingClientRect().height).toBe(plain.getBoundingClientRect().height);
  });

  it('o sutil no meio da frase ("((texto))") é menor e mais claro só no trecho, e não encolhe de novo na linha sutil', async () => {
    const el = await render('zerei ((no fácil)) ontem\n-# tudo ((sutil))');
    const [line, subtleLine] = Array.from(el.querySelectorAll<HTMLElement>('.linha'));
    const piece = line.querySelector<HTMLElement>('.enf.sutil')!;
    expect(piece.textContent).toBe('no fácil');
    expect(parseFloat(getComputedStyle(piece).fontSize)).toBeLessThan(parseFloat(getComputedStyle(line).fontSize));
    expect(getComputedStyle(piece).color).not.toBe(getComputedStyle(line).color);
    const inner = subtleLine.querySelector<HTMLElement>('.enf.sutil')!;
    const box = subtleLine.querySelector<HTMLElement>('.sutil-texto')!;
    expect(getComputedStyle(inner).fontSize).toBe(getComputedStyle(box).fontSize);
    expect(getComputedStyle(inner).color).toBe(getComputedStyle(box).color);
  });

  it('o que vem embaixo da tarefa fica no alinhamento do texto dela, sem linha em branco que não foi escrita; feita, é riscado junto', async () => {
    const el = await render('- [x] **Mandolin**\n      Descrição: adaptável\n      {{imagem: https://ex.com/m.jpg}}\n- [ ] Panelas\n      fundo triplo\n- [ ] Cola', null, true);
    const items = Array.from(el.querySelectorAll<HTMLElement>('.tarefas > li'));
    expect(items.length).toBe(3);
    const [done, open, last] = items;
    const body = done.querySelector<HTMLElement>(':scope > .corpo')!;
    // fora do rótulo: tocar na descrição não marca a tarefa
    expect(body.closest('label')).toBeNull();
    expect(body.querySelector('.linha')!.textContent).toBe('Descrição: adaptável');
    expect(body.querySelector('app-note-widget')).not.toBeNull();
    // no alinhamento do texto da tarefa, sem o recuo de parágrafo
    const left = (n: Element) => n.getBoundingClientRect().left;
    expect(Math.abs(left(body.querySelector('.linha')!) - left(done.querySelector('.tarefa')!))).toBeLessThan(1.5);
    expect(parseFloat(getComputedStyle(body.querySelector('.linha')!).textIndent)).toBe(0);
    // uma linha da pauta inteira entre a tarefa com corpo e a de baixo; a última, sem
    expect(parseFloat(getComputedStyle(done).marginBottom)).toBe(0);
    expect(parseFloat(getComputedStyle(open).marginBottom)).toBe(0);
    expect(parseFloat(getComputedStyle(last).marginBottom)).toBe(0);
    // feita: o texto de baixo riscado e a foto com o risco ligado; a por fazer, não
    expect(getComputedStyle(body.querySelector('.linha')!).textDecorationLine).toBe('line-through');
    expect(getComputedStyle(body.querySelector('app-note-widget')!).getPropertyValue('--riscado').trim()).toBe('1');
    const openBody = open.querySelector(':scope > .corpo .linha')!;
    expect(getComputedStyle(openBody).textDecorationLine).toBe('none');
    body.querySelector<HTMLElement>('.linha')!.click();
    expect(toggled).toEqual([]);
    done.querySelector<HTMLInputElement>('input')!.click();
    expect(toggled).toEqual([0]);
  });

  it('a lista recuada vira a lista de dentro, e a tarefa de dentro marca a linha dela', async () => {
    const el = await render('- [ ] mala\n  - [ ] roupa\n  - [ ] escova', null, true);
    const inner = el.querySelectorAll('.tarefas > li > .corpo .tarefas > li');
    expect(Array.from(inner).map((li) => li.textContent!.trim())).toEqual(['roupa', 'escova']);
    inner[1].querySelector<HTMLInputElement>('input')!.click();
    expect(toggled).toEqual([2]);
  });

  it('texto sem marca nenhuma sai como foi escrito, cada linha um parágrafo na margem, sem espaço sobrando', async () => {
    const el = await render('Linha um\n\n  Linha dois: 2 * 3 = 6');
    const lines = Array.from(el.querySelectorAll('.linha'));
    expect(lines.map((l) => l.textContent)).toEqual(['Linha um', '', '  Linha dois: 2 * 3 = 6']);
    expect(lines.every((l) => l.classList.contains('paragrafo'))).toBeTrue();
    expect(parseFloat(getComputedStyle(lines[0]).textIndent)).toBe(0);
  });

  it('nenhuma linha entra sozinha; os espaços escritos no começo do parágrafo ficam', async () => {
    const el = await render('# Título\nPrimeira **linha**\n  Segunda linha\n- item');
    const indent = (sel: string) => parseFloat(getComputedStyle(el.querySelector(sel)!).textIndent);
    const paragraphs = Array.from(el.querySelectorAll<HTMLElement>('.paragrafo'));
    expect(paragraphs.map((l) => l.textContent)).toEqual(['Primeira linha', '  Segunda linha']);
    expect(indent('.paragrafo')).toBe(0);
    expect(indent('.titulo')).toBe(0);
    expect(indent('ul.lista li')).toBe(0);
    // os dois espaços empurram a segunda linha para dentro (white-space: pre-wrap)
    const firstLetter = (l: HTMLElement) => {
      const node = document.createTreeWalker(l, NodeFilter.SHOW_TEXT).nextNode() as Text;
      const at = node.data.search(/\S/);
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + 1);
      return range.getBoundingClientRect().left - l.getBoundingClientRect().left;
    };
    expect(firstLetter(paragraphs[0])).toBeLessThan(1);
    expect(firstLetter(paragraphs[1])).toBeGreaterThan(2);
  });

  describe('o respiro em volta do título', () => {
    const gaps = (el: HTMLElement) => {
      const t = getComputedStyle(el.querySelector('.titulo')!);
      return [parseFloat(t.marginTop), parseFloat(t.marginBottom)];
    };

    it('sem quem diga quanto (a leitura), nenhum: o título fica na linha dele', async () => {
      expect(gaps(await render('Antes\n## Título\nDepois'))).toEqual([0, 0]);
    });

    it('a cartolina diz quanto: em cima e embaixo do título', async () => {
      const el = await render('Antes\n## Título\nDepois');
      el.style.setProperty('--titulo-antes', '11px');
      el.style.setProperty('--titulo-depois', '6px');
      expect(gaps(el)).toEqual([11, 6]);
    });

    it('mas não no começo nem no fim do texto', async () => {
      const alone = await render('## Título');
      alone.style.setProperty('--titulo-antes', '11px');
      alone.style.setProperty('--titulo-depois', '6px');
      expect(gaps(alone)).toEqual([0, 0]);
    });

    it('a linha em branco já é o respiro: não soma com o do título', async () => {
      const el = await render('Antes\n\n## Título\n\nDepois');
      el.style.setProperty('--titulo-antes', '11px');
      el.style.setProperty('--titulo-depois', '6px');
      expect(gaps(el)).toEqual([0, 0]);
    });
  });

  it('as feitas de quando a ficha apareceu viram a conta; a marcada agora fica até o texto mudar de verdade', async () => {
    TestBed.configureTestingModule({ imports: [RichText], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(RichText);
    const set = async (text: string) => {
      fixture.componentRef.setInput('text', text);
      await fixture.whenStable();
    };
    const el: HTMLElement = fixture.nativeElement;
    const shown = () => Array.from(el.querySelectorAll('.tarefa')).map((t) => t.textContent);
    const counts = () => Array.from(el.querySelectorAll('.resumo-nome')).map((t) => t.textContent);
    fixture.componentRef.setInput('fold', true);
    document.body.appendChild(el);
    await set('Lista 1\n- [x] um\n- [ ] dois\n- [x] três\nLista 2\n- [x] quatro');
    expect(shown()).toEqual(['dois']);
    expect(counts()).toEqual(['2 tarefas feitas (escondidas): mostrar', '1 tarefa feita (escondida): mostrar']);

    // marcou a "dois" e desmarcou a "três": as duas à vista
    await set('Lista 1\n- [x] um\n- [x] dois\n- [ ] três\nLista 2\n- [x] quatro');
    expect(shown()).toEqual(['dois', 'três']);
    expect(counts()).toEqual(['1 tarefa feita (escondida): mostrar', '1 tarefa feita (escondida): mostrar']);

    // o texto mudou de verdade (uma edição): o retrato é refeito
    await set('Lista 1\n- [x] um\n- [x] dois\n- [ ] três!\nLista 2\n- [x] quatro');
    expect(shown()).toEqual(['três!']);

    // sem a dobra, a anotação como ela é
    fixture.componentRef.setInput('fold', false);
    await fixture.whenStable();
    expect(shown()).toEqual(['um', 'dois', 'três!', 'quatro']);
    expect(counts()).toEqual([]);
  });

  describe('os links para outras anotações', () => {
    const console: Review = { ...sanitizeReview({ kind: 'anotacoes', game: { name: 'Comprar um console' }, createdAt: '2026-01-01T00:00:00.000Z' })!, id: 'n1' };
    const resolve = (t: string) => (t.toLowerCase() === 'comprar um console' ? console : null);

    it('abre a anotação; o que não existe, cria; tocar no link não marca a tarefa', async () => {
      const opened: Review[] = [];
      const created: string[] = [];
      const el = await render('- [ ] [[comprar um console]]\n- [[Vender a TV]]', { resolve, open: (n) => opened.push(n), create: (t) => created.push(t) }, true);
      const [ok, broken] = Array.from(el.querySelectorAll<HTMLElement>('.elo'));
      expect(ok.textContent).toBe('comprar um console');
      expect(ok.getAttribute('role')).toBe('link');
      ok.click();
      expect(opened.map((n) => n.id)).toEqual(['n1']);
      // a tarefa tem caixinha de marcar, e o toque no link não chega nela
      expect(el.querySelector('.tarefas input[type="checkbox"]')).not.toBeNull();
      expect(toggled).toEqual([]);
      expect(broken.classList).toContain('quebrado');
      broken.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      expect(created).toEqual(['Vender a TV']);
    });

    it('sem abrir nem criar (a prévia), o link só aparece; nas resenhas, os colchetes ficam', async () => {
      let el = await render('[[Comprar um console]] e [[Nada]]', { resolve });
      expect(el.querySelectorAll('.elo[tabindex]').length).toBe(0);
      expect(el.querySelectorAll('.elo.quebrado').length).toBe(1);
      document.querySelectorAll('app-rich-text').forEach((e) => e.remove());
      TestBed.resetTestingModule();
      el = await render('veja [[Hades]]');
      expect(el.querySelector('.elo')).toBeNull();
      expect(el.textContent).toContain('veja [[Hades]]');
    });

    it('sem achar as anotações, o link com outro nome mostra o da anotação no title; o sem, não tem title (nada de "null")', async () => {
      const el = await render('[[Hades]] e [[Celeste|o jogo]]', {});
      const [plain, named] = Array.from(el.querySelectorAll<HTMLElement>('.elo'));
      expect(plain.hasAttribute('title')).toBeFalse();
      expect(named.getAttribute('title')).toBe('Celeste');
    });

    it('o risco é um tracejado na tinta do próprio texto, que engrossa com a letra, logo abaixo da linha de base, e dá a volta nas pernas da letra', async () => {
      const el = await render('[[comprar um console]] e [[Vender a TV]]', { resolve, open: () => {}, create: () => {} });
      el.style.color = 'rgb(10, 20, 30)';
      const [ok, broken] = Array.from(el.querySelectorAll<HTMLElement>('.elo'));
      const s = getComputedStyle(ok);
      // o sublinhado da letra (segue a linha de base, e não o pé da caixa da fonte, que fica longe do
      // japonês), tracejado, de 0.09em (nunca menos de 1,6px), a 0.2em da letra, e com vão nas pernas do g, do p e do q
      expect(s.textDecorationLine).toBe('underline');
      expect(s.textDecorationStyle).toBe('dashed');
      expect(parseFloat(s.textDecorationThickness)).toBeCloseTo(Math.max(1.6, parseFloat(s.fontSize) * 0.09), 1);
      expect(parseFloat(s.textUnderlineOffset) / parseFloat(s.fontSize)).toBeCloseTo(0.2, 2);
      expect(s.textDecorationSkipInk).toBe('auto');
      // a tinta: a do texto (nada de azul próprio), e nenhum desenho no fundo
      expect(s.textDecorationColor).toBe('rgb(10, 20, 30)');
      expect(s.backgroundImage).not.toContain('svg');
      expect(s.paddingBottom).toBe('0px');
      // o quebrado: o mesmo tracejado, no mesmo lugar, na tinta do texto mais apagada
      const q = getComputedStyle(broken);
      expect(q.textDecorationStyle).toBe('dashed');
      expect(q.textDecorationColor).toMatch(/^(rgba\(10, 20, 30, 0\.45\)|color\(srgb [\d. ]+ \/ 0\.45\))$/);
      expect(q.textUnderlineOffset).toBe(s.textUnderlineOffset);
    });
  });

  it('todo texto fica numa camada própria, o dos títulos também (na ficha girada, os títulos sumiam), e nada desce na linha', async () => {
    const el = await render(
      'texto antes\n# Copos\n### Gosto de ter um copo pra cada coisa...\n- [ ] Copo Stanley\n  o corpo\n---\n' +
        '> [!nota] O card\n> dentro\n\n> uma citação\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n```js\nconst a = 1\n```\n\n1. um\ntexto depois',
    );
    // pintado direto na caixa do texto, o que não tem camada própria some quando o Chrome erra o recorte da ficha
    // girada; dentro de algo com posição (ou máscara, giro, filtro, opacidade, que também dão a camada), não
    const camada = (e: HTMLElement) => {
      const s = getComputedStyle(e);
      return s.position !== 'static' || s.maskImage !== 'none' || s.webkitMaskImage !== 'none' || s.transform !== 'none' || s.filter !== 'none' || s.opacity !== '1';
    };
    const soltos: string[] = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.textContent!.trim()) continue;
      let e = n.parentElement;
      while (e && e !== el && !camada(e)) e = e.parentElement;
      if (e === el) soltos.push(n.textContent!.trim());
    }
    expect(soltos).toEqual([]);
    const titulos = Array.from(el.querySelectorAll<HTMLElement>('.titulo'));
    expect(titulos.length).toBe(2);
    for (const t of titulos) expect(getComputedStyle(t).top).withContext(t.textContent!).toBe('0px');
    // nem o texto comum (descer na linha era só para sentar na pauta, que saiu)
    expect(getComputedStyle(el.querySelector('.linha.paragrafo')!).top).toBe('0px');
  });
});

const DONE_TEXT = 'Compras\n- [ ] pão\n- [x] leite\n- [x] café\nResto\n- [x] ovos';

describe('a conta das tarefas feitas', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [RichText], providers: [provideZonelessChangeDetection()] }));

  async function make(key: string | null): Promise<ComponentFixture<RichText>> {
    const f = TestBed.createComponent(RichText);
    f.componentRef.setInput('text', DONE_TEXT);
    f.componentRef.setInput('fold', true);
    f.componentRef.setInput('foldKey', key);
    await f.whenStable();
    return f;
  }
  const tasks = (f: ComponentFixture<RichText>) => [...(f.nativeElement as HTMLElement).querySelectorAll('.tarefas .tarefa')].map((t) => t.textContent!.trim());
  const counts = (f: ComponentFixture<RichText>) => [...(f.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.resumo-btn')];

  it('é um botão que mostra as feitas da sua sequência, sem passar o clique adiante', async () => {
    const f = await make('n1');
    expect(tasks(f)).toEqual(['pão']);
    expect(counts(f).map((b) => b.textContent!.trim())).toEqual(['2 tarefas feitas (escondidas): mostrar', '1 tarefa feita (escondida): mostrar']);
    const outside = jasmine.createSpy('fora');
    (f.nativeElement as HTMLElement).addEventListener('click', outside);
    counts(f)[0].click();
    await f.whenStable();
    expect(tasks(f)).toEqual(['pão', 'leite', 'café']);
    expect(counts(f).length).toBe(1);
    expect(outside).not.toHaveBeenCalled();
  });

  it('a mesma anotação em outro lugar (o mural e a leitura) também abre; outra anotação, não', async () => {
    const wall = await make('n1');
    const reader = await make('n1');
    const other = await make('n2');
    counts(wall)[1].click();
    await reader.whenStable();
    await other.whenStable();
    expect(tasks(reader)).toEqual(['pão', 'ovos']);
    expect(tasks(other)).toEqual(['pão']);
  });

  it('sem chave, abre só ali', async () => {
    const a = await make(null);
    const b = await make(null);
    counts(a)[0].click();
    await a.whenStable();
    await b.whenStable();
    expect(tasks(a)).toEqual(['pão', 'leite', 'café']);
    expect(tasks(b)).toEqual(['pão']);
  });
});

describe('o link de lembrete na leitura ("[texto](murall://lembrete/ID)")', () => {
  async function render(text: string, links: NoteLinks | null): Promise<HTMLElement> {
    TestBed.configureTestingModule({ imports: [RichText], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(RichText);
    fixture.componentRef.setInput('text', text);
    fixture.componentRef.setInput('links', links);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    return fixture.nativeElement;
  }
  afterEach(() => document.querySelectorAll('app-rich-text').forEach((e) => e.remove()));
  const info = { title: 'Reunião da empresa', when: 'Amanhã, 9h', date: '02/11/2026, 9h', past: false, day: '2026-11-02' };

  it('no seu mural: a caneta do link com o desenho do calendário; o dia no title e no leitor de tela; tocar abre o lembrete', async () => {
    const opened: string[] = [];
    const el = await render('- [ ] Ir para a [reunião](murall://lembrete/rk2x9abc)\n- [ ] [ração](murall://lembrete/sumido)', {
      reminder: (id) => (id === 'rk2x9abc' ? info : null),
      openReminder: (id) => opened.push(id),
    });
    const [ok, gone] = Array.from(el.querySelectorAll<HTMLElement>('.elo.lembrete'));
    expect(el.querySelector('a.url')).withContext('não é um link para fora').toBeNull();
    expect(ok.textContent!.trim()).toBe('reunião');
    expect(ok.getAttribute('role')).toBe('link');
    expect(ok.tabIndex).toBe(0);
    expect(ok.title).toBe('Lembrete: Reunião da empresa · Amanhã, 9h');
    expect(ok.getAttribute('aria-label')).toBe('reunião: abrir o lembrete Reunião da empresa, Amanhã, 9h');
    expect(ok.dataset['quando']).toBe('02/11/2026, 9h');
    // o desenho do calendário depois do texto, na cor da letra, preso à última palavra (não cai sozinho na linha de baixo)
    const fim = ok.querySelector<HTMLElement>('.elo-fim')!;
    expect(fim.textContent).toBe('reunião');
    expect(getComputedStyle(fim).whiteSpace).toBe('nowrap');
    expect(getComputedStyle(fim, '::after').maskImage).toContain('svg');
    expect(getComputedStyle(ok, '::after').content).toBe('none');
    // o toque não chega à tarefa (nem à ficha)
    const box = el.querySelector<HTMLInputElement>('input[type="checkbox"]');
    ok.click();
    expect(opened).toEqual(['rk2x9abc']);
    expect(box?.checked ?? false).toBeFalse();
    ok.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(opened).toEqual(['rk2x9abc', 'rk2x9abc']);
    // o que não está no Calendário: tracejado, sem abrir nada
    expect(gone.classList).toContain('quebrado');
    expect(gone.getAttribute('role')).toBeNull();
    expect(gone.title).toContain('não está no seu Calendário');
    gone.click();
    expect(opened.length).toBe(2);
  });

  it('sem abrir (o PDF, a prévia): mostra e diz quando, sem papel de link; no mural de outra pessoa, só aparece', async () => {
    let el = await render('[reunião](murall://lembrete/rk2x9abc)', { reminder: () => info });
    let link = el.querySelector<HTMLElement>('.elo.lembrete')!;
    expect(link.getAttribute('role')).toBeNull();
    expect(link.dataset['quando']).toBe('02/11/2026, 9h');
    expect(link.textContent).toContain('(lembrete: Amanhã, 9h)');
    document.querySelectorAll('app-rich-text').forEach((e) => e.remove());
    TestBed.resetTestingModule();
    el = await render('[reunião](murall://lembrete/rk2x9abc)', {});
    link = el.querySelector<HTMLElement>('.elo.lembrete')!;
    expect(link.classList).not.toContain('quebrado');
    expect(link.title).toBe('Um lembrete do Calendário de quem escreveu');
    expect(link.dataset['quando']).toBeUndefined();
  });
});

describe('o link de lembrete com o ícone do lembrete', () => {
  afterEach(() => document.querySelectorAll('app-rich-text').forEach((e) => e.remove()));

  it('o desenho depois do texto é o ícone dele; sem ícone, o calendário de sempre', async () => {
    TestBed.configureTestingModule({ imports: [RichText], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(RichText);
    const base = { title: 'Bolo da Bia', when: 'Amanhã', date: '02/11/2026', past: false, day: '2026-11-02' };
    fixture.componentRef.setInput('text', '[bolo](murall://lembrete/rbolo) e [aula](murall://lembrete/raula)');
    fixture.componentRef.setInput('links', { reminder: (id: string) => (id === 'rbolo' ? { ...base, icon: 'bolo' as const } : base), openReminder: () => undefined });
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const [bolo, aula] = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.elo.lembrete'));
    expect(bolo.style.getPropertyValue('--lembrete-desenho')).toBe(iconMask('bolo')!);
    const fimBolo = getComputedStyle(bolo.querySelector('.elo-fim')!, '::after').maskImage;
    const fimAula = getComputedStyle(aula.querySelector('.elo-fim')!, '::after').maskImage;
    expect(fimBolo).toContain('svg');
    expect(fimAula).toContain('svg');
    expect(fimBolo).not.toBe(fimAula);
    expect(aula.style.getPropertyValue('--lembrete-desenho')).toBe('');
  });
});

describe('o texto do link de lembrete partido para o desenho', () => {
  it('a última palavra vai presa ao desenho; uma palavra comprida, só as duas últimas letras', () => {
    const split = (RichText.prototype as unknown as { lastWord(t: string): [string, string] }).lastWord;
    expect(split('reunião da empresa')).toEqual(['reunião da ', 'empresa']);
    expect(split('feira')).toEqual(['', 'feira']);
    expect(split('ver a otorrinolaringologista')).toEqual(['ver a otorrinolaringologis', 'ta']);
    // o espaço do fim vai com a última palavra (o desenho nunca fica sozinho)
    expect(split('Reunião ')).toEqual(['', 'Reunião ']);
    expect(split('a reunião  ')).toEqual(['a ', 'reunião  ']);
  });
});

describe('os títulos que abrem um assunto e o código na linha', () => {
  afterEach(() => document.querySelectorAll('app-rich-text').forEach((e) => e.remove()));

  it('o # e o ## com um fio fino embaixo (o ### não); o código na linha cinza, da própria letra', async () => {
    TestBed.configureTestingModule({ imports: [RichText], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(RichText);
    fixture.componentRef.setInput('text', ['# Um', '## Dois', '### Três', '---', 'linha com `x` nela'].join('\n'));
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const divMask = getComputedStyle(el.querySelector('.divisoria')!).maskImage;
    for (const t of ['.t1', '.t2']) {
      const after = getComputedStyle(el.querySelector(t)!, '::after');
      expect(after.content).withContext(t).toBe('""');
      expect(after.maskImage).withContext(t).toBe(divMask);
      expect(after.opacity).withContext(t).toBe(getComputedStyle(el.querySelector('.divisoria')!).opacity);
    }
    expect(getComputedStyle(el.querySelector('.t3')!, '::after').content).toBe('none');
    const cod = getComputedStyle(el.querySelector('.cod')!);
    const [r, g, b] = cod.backgroundColor.match(/[\d.]+/g)!.map(Number);
    expect(Math.max(r, g, b) - Math.min(r, g, b)).withContext(cod.backgroundColor).toBeLessThan(4);
    expect(parseFloat(cod.paddingLeft)).toBeGreaterThan(parseFloat(cod.fontSize) * 0.45);
  });
});

describe('o código na leitura', () => {
  async function render(text: string): Promise<HTMLElement> {
    TestBed.configureTestingModule({ imports: [RichText], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(RichText);
    fixture.componentRef.setInput('text', text);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    return fixture.nativeElement;
  }
  afterEach(() => document.querySelectorAll('app-rich-text').forEach((e) => e.remove()));

  it('o bloco: um card simples com respiro, a linguagem impressa, as cores e o Copiar', async () => {
    const { loadCodeHighlight } = await import('../core/code-highlight');
    await loadCodeHighlight();
    const el = await render('```js\nconst a = 1 // um\n```');
    const peca = el.querySelector<HTMLElement>('.codigo-peca')!;
    expect(peca.getAttribute('aria-label')).toBe('Código em JavaScript');
    expect(peca.querySelector('.codigo-lingua')!.textContent!.trim()).toBe('JavaScript');
    // um card simples de cantos redondos, sem os furos do formulário, com meia linha de respiro em cima e embaixo
    const papel = getComputedStyle(peca, '::before');
    expect(papel.backgroundColor).toBe('rgb(244, 243, 240)');
    expect(papel.backgroundImage).toBe('none');
    expect(papel.maskImage).toBe('none');
    expect(papel.borderRadius).toBe('8px');
    expect(getComputedStyle(peca).filter).toBe('none');
    const rola = getComputedStyle(peca.querySelector<HTMLElement>('pre.codigo')!);
    expect(parseFloat(rola.paddingTop)).toBeCloseTo(parseFloat(rola.lineHeight) / 2, 0);
    expect(rola.paddingBottom).toBe(rola.paddingTop);
    expect(parseFloat(rola.paddingLeft)).toBe(16);
    const pre = peca.querySelector<HTMLElement>('pre.codigo')!;
    expect(getComputedStyle(pre).fontFamily).toContain('Cascadia Mono');
    expect(getComputedStyle(pre).whiteSpace).toBe('pre');
    expect(getComputedStyle(pre).overflowX).toBe('auto');
    expect(pre.textContent).toBe('const a = 1 // um');
    expect(pre.querySelector('.tk-pal')!.textContent).toBe('const');
    expect(getComputedStyle(pre.querySelector('.tk-pal')!).color).toBe('rgb(91, 45, 142)');
    expect(pre.querySelector('.tk-com')!.textContent).toBe('// um');
    // a linha dele e meia linha de respiro em cima e embaixo: sem a linha do cabeçalho (a linguagem fica no canto)
    const line = parseFloat(getComputedStyle(pre).lineHeight);
    expect(pre.getBoundingClientRect().height).toBeCloseTo(line * 2, 0);
  });

  it('o papel fecha linhas da pauta: N linhas de código e uma de respiro', async () => {
    const el = await render('```js\na\nb\nc\n```');
    const peca = el.querySelector<HTMLElement>('.codigo-peca')!;
    const pre = peca.querySelector<HTMLElement>('pre.codigo')!;
    const line = parseFloat(getComputedStyle(pre).lineHeight);
    expect(peca.getBoundingClientRect().height).toBeCloseTo(line * 4, 0);
    expect(pre.getBoundingClientRect().top).toBeCloseTo(peca.getBoundingClientRect().top, 0);
    expect(parseFloat(getComputedStyle(pre).paddingTop)).toBeCloseTo(line / 2, 0);
  });

  it('a linguagem no canto direito da primeira linha, sobre o esmaecido da faixa, e o Copiar no mesmo canto', async () => {
    const el = await render('```ts\nlet a = 1\nlet b = 2\n```');
    // como na leitura, a pauta é dita por quem usa (sem ela, cada peça teria a linha da própria letra)
    el.style.setProperty('--line', '24px');
    const peca = el.querySelector<HTMLElement>('.codigo-peca')!;
    const pre = peca.querySelector<HTMLElement>('pre.codigo')!;
    const line = parseFloat(getComputedStyle(pre).lineHeight);
    const lingua = peca.querySelector<HTMLElement>('.codigo-lingua')!;
    const copiar = peca.querySelector<HTMLElement>('.codigo-copiar')!;
    const p = peca.getBoundingClientRect();
    const l = lingua.getBoundingClientRect();
    // na primeira linha de código, depois do respiro de cima
    expect(l.top - p.top).toBeCloseTo(line / 2, 0);
    expect(l.height).toBeCloseTo(line - 1, 0);
    expect(p.right - l.right).toBeLessThan(20);
    expect(getComputedStyle(lingua).backgroundImage).toContain('linear-gradient');
    const c = copiar.getBoundingClientRect();
    expect(c.top).toBeGreaterThanOrEqual(p.top - 1);
    expect(c.bottom).toBeLessThanOrEqual(p.top + line * 1.5 + 1);
    expect(p.right - c.right).toBeLessThan(20);
    expect(lingua.hasAttribute('data-canto')).toBeTrue();
    expect(copiar.hasAttribute('data-canto')).toBeTrue();
  });

  it('a primeira linha comprida ganha a largura do canto (rolando até o fim ela aparece inteira); a curta, não', async () => {
    const { fitCodePaper, firstLineEnd } = await import('./code-paper');
    const longa1 = 'const primeira = "uma linha bem comprida que passa do canto";';
    const longa2 = 'const segunda = "uma linha bem comprida que passa do canto";';
    const el = await render('```ts\n' + longa1 + '\nb\n```\n\n```ts\na\n' + longa2 + '\n```');
    el.style.cssText = 'display: block; width: 320px';
    const [longa, curta] = [...el.querySelectorAll<HTMLElement>('.codigo-peca')];
    fitCodePaper(longa);
    fitCodePaper(curta);
    const reserva = parseFloat(longa.style.getPropertyValue('--cod-reserva'));
    expect(reserva).toBeGreaterThan(30);
    const pre = longa.querySelector<HTMLElement>('pre.codigo')!;
    expect(parseFloat(getComputedStyle(pre).paddingRight)).toBeCloseTo(reserva, 0);
    pre.scrollLeft = pre.scrollWidth;
    const fim = pre.getBoundingClientRect().left + firstLineEnd(pre) - pre.scrollLeft;
    const canto = Math.min(...[...longa.querySelectorAll<HTMLElement>('[data-canto]')].map((e) => e.getBoundingClientRect().left));
    expect(fim).toBeLessThanOrEqual(canto);
    // a primeira linha curta não paga nada, mesmo com a segunda comprida
    expect(curta.style.getPropertyValue('--cod-reserva')).toBe('');
    // ficou curta: a reserva sai
    el.style.width = '2000px';
    fitCodePaper(longa);
    expect(longa.style.getPropertyValue('--cod-reserva')).toBe('');
  });

  it('sem linguagem, sem etiqueta nem cores; o Copiar leva só as letras e diz que copiou', async () => {
    const el = await render('```\nlinha **crua**\n```');
    const peca = el.querySelector<HTMLElement>('.codigo-peca')!;
    expect(peca.querySelector('.codigo-lingua')).toBeNull();
    expect(peca.getAttribute('aria-label')).toBe('Código');
    const copied = spyOn(navigator.clipboard, 'writeText').and.resolveTo();
    const btn = peca.querySelector<HTMLButtonElement>('.codigo-copiar')!;
    btn.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(copied).toHaveBeenCalledWith('linha **crua**');
    expect(btn.classList).toContain('copiado');
    expect(btn.getAttribute('aria-label')).toBe('Código copiado');
  });

  it('o código na linha: a fita no tom da própria letra, de cantos redondos, na Cascadia Mono', async () => {
    const el = await render('a senha `tejo-2026` e mais');
    el.style.color = 'rgb(200, 10, 20)';
    const cod = el.querySelector<HTMLElement>('code.cod')!;
    const s = getComputedStyle(cod);
    expect(s.fontFamily).toContain('Cascadia Mono');
    // sem nenhuma cor escrita: a letra é a da frase, e o fundo, a letra diluída
    expect(s.color).toBe('rgb(200, 10, 20)');
    expect(s.backgroundColor).toMatch(/0\.13\)$/);
    expect(s.backgroundColor).toMatch(/0\.78\d* 0\.03\d* 0\.07\d*/);
    // os cantos redondos, sem as pontas cortadas em diagonal (saíram em 02/dez)
    expect(s.maskImage || s.getPropertyValue('-webkit-mask-image')).toBe('none');
    expect(parseFloat(s.borderTopLeftRadius)).toBeGreaterThan(2);
    expect(s.borderBottomRightRadius).toBe(s.borderTopLeftRadius);
  });

  it('o código na linha copia com um clique: um botão com a mão, só as letras, e o bilhete diz que copiou', async () => {
    const el = await render('a senha `tejo-2026` e mais');
    const cod = el.querySelector<HTMLElement>('code.cod')!;
    expect(cod.getAttribute('role')).toBe('button');
    expect(cod.tabIndex).toBe(0);
    expect(cod.title).toBe('Copiar');
    expect(cod.getAttribute('aria-label')).toBe('Copiar: tejo-2026');
    expect(getComputedStyle(cod).cursor).toBe('pointer');
    const copiou = spyOn(TestBed.inject(Toasts), 'copy').and.resolveTo();
    let subiu = false;
    el.addEventListener('click', () => (subiu = true));
    cod.click();
    expect(copiou).toHaveBeenCalledWith('tejo-2026', 'Código copiado', 'O navegador não deixou copiar o código');
    // o clique é dele: quem está em volta (a carta do flashcard, a frase lida em voz alta) não o recebe
    expect(subiu).toBeFalse();
    // pelo teclado também
    cod.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    cod.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(copiou).toHaveBeenCalledTimes(3);
    // a tecla segurada e a tecla com Ctrl não copiam
    cod.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true }));
    cod.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }));
    expect(copiou).toHaveBeenCalledTimes(3);
  });

  it('o código na linha: o clique que termina uma seleção não copia, e o bilhete diz quando o navegador não deixa', async () => {
    const el = await render('a senha `tejo-2026` e mais');
    const cod = el.querySelector<HTMLElement>('code.cod')!;
    const range = document.createRange();
    range.setStart(cod.firstChild!, 1);
    range.setEnd(cod.firstChild!, 4);
    getSelection()!.removeAllRanges();
    getSelection()!.addRange(range);
    const escrito = spyOn(navigator.clipboard, 'writeText').and.rejectWith(new Error('negado'));
    const disse = spyOn(TestBed.inject(Toasts), 'show');
    cod.click();
    expect(escrito).not.toHaveBeenCalled();
    getSelection()!.removeAllRanges();
    cod.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(escrito).toHaveBeenCalledWith('tejo-2026');
    expect(disse).toHaveBeenCalledWith('O navegador não deixou copiar o código');
  });

  it('quem está em volta diz que não copia (CODE_COPY): vale para todo texto de dentro, também o dos widgets', async () => {
    TestBed.configureTestingModule({ imports: [RichText], providers: [provideZonelessChangeDetection(), { provide: CODE_COPY, useValue: false }] });
    const fixture = TestBed.createComponent(RichText);
    fixture.componentRef.setInput('text', 'a senha `tejo-2026` e mais');
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const cod = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('code.cod')!;
    expect(cod.hasAttribute('role')).toBeFalse();
    expect(cod.classList).not.toContain('copia');
  });

  it('a linguagem que chega depois (o texto mudou, a primeira linha não) ganha a reserva do canto', async () => {
    const { fitCodePaper } = await import('./code-paper');
    TestBed.configureTestingModule({ imports: [RichText], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(RichText);
    const longa = 'const primeira = "uma linha bem comprida que passa do canto e mais";';
    fixture.componentRef.setInput('text', '```\n' + longa + '\n```');
    const el = fixture.nativeElement as HTMLElement;
    el.style.cssText = 'display: block; width: 420px; --line: 24px';
    document.body.appendChild(el);
    await fixture.whenStable();
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    const peca = el.querySelector<HTMLElement>('.codigo-peca')!;
    fitCodePaper(peca);
    const antes = parseFloat(peca.style.getPropertyValue('--cod-reserva')) || 0;
    fixture.componentRef.setInput('text', '```powershell\n' + longa + '\n```');
    await fixture.whenStable();
    // o observador do papel pede a medida no quadro seguinte
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
    expect(el.querySelector('.codigo-peca')).toBe(peca);
    expect(parseFloat(peca.style.getPropertyValue('--cod-reserva'))).toBeGreaterThan(antes);
  });

  it('sem o copiar (a ficha do mural): a fita é só desenho, e o clique chega a quem está em volta', async () => {
    TestBed.configureTestingModule({ imports: [RichText], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(RichText);
    fixture.componentRef.setInput('text', 'a senha `tejo-2026` e mais');
    fixture.componentRef.setInput('codeCopy', false);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const cod = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('code.cod')!;
    expect(cod.hasAttribute('role')).toBeFalse();
    expect(cod.hasAttribute('tabindex')).toBeFalse();
    expect(cod.classList).not.toContain('copia');
    const copiou = spyOn(TestBed.inject(Toasts), 'copy');
    let subiu = false;
    fixture.nativeElement.addEventListener('click', () => (subiu = true));
    cod.click();
    expect(copiou).not.toHaveBeenCalled();
    expect(subiu).toBeTrue();
  });

  it('o código com marca-texto ou sutil: o mesmo respiro e os mesmos cantos da fita, e o sutil só diminui', async () => {
    const el = await render('`comum` e ==`grifado`== e ((`baixo`))');
    const [comum, grifado, baixo] = [...el.querySelectorAll<HTMLElement>('code.cod')].map((c) => getComputedStyle(c));
    expect(grifado.paddingLeft).toBe(comum.paddingLeft);
    expect(grifado.paddingRight).toBe(comum.paddingRight);
    expect(grifado.borderTopLeftRadius).toBe(comum.borderTopLeftRadius);
    expect(grifado.backgroundImage).toContain('linear-gradient');
    expect(grifado.backgroundColor).toBe(comum.backgroundColor);
    expect(parseFloat(baixo.fontSize)).toBeLessThan(parseFloat(comum.fontSize));
  });

});

describe('o Copiar de dois blocos de código', () => {
  afterEach(() => document.querySelectorAll('app-rich-text').forEach((e) => e.remove()));

  it('cada botão volta sozinho: copiar o segundo logo depois não deixa o primeiro preso no "Copiado"', async () => {
    jasmine.clock().install();
    try {
      TestBed.configureTestingModule({ imports: [RichText], providers: [provideZonelessChangeDetection()] });
      const fixture = TestBed.createComponent(RichText);
      fixture.componentRef.setInput('text', '```\na\n```\n\n```\nb\n```');
      document.body.appendChild(fixture.nativeElement);
      fixture.detectChanges();
      spyOn(navigator.clipboard, 'writeText').and.resolveTo();
      const [a, b] = Array.from(fixture.nativeElement.querySelectorAll('.codigo-copiar') as NodeListOf<HTMLButtonElement>);
      a.click();
      await Promise.resolve();
      await Promise.resolve();
      b.click();
      await Promise.resolve();
      await Promise.resolve();
      expect(a.classList).toContain('copiado');
      jasmine.clock().tick(1700);
      expect(a.classList).not.toContain('copiado');
      expect(b.classList).not.toContain('copiado');
    } finally {
      jasmine.clock().uninstall();
    }
  });
});

describe('os temas do bloco de código', () => {
  /** A primeira letra de um valor "#rrggbb" em luminância (WCAG). */
  function lum(hex: string): number {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contraste(a: string, b: string): number {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  }

  async function peca(texto: string): Promise<HTMLElement> {
    TestBed.configureTestingModule({ imports: [RichText], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(RichText);
    fixture.componentRef.setInput('text', texto);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture.nativeElement.querySelector('.codigo-peca') as HTMLElement;
  }
  afterEach(() => document.querySelectorAll('app-rich-text').forEach((e) => e.remove()));

  it('o código na linha: a letra com 4,5:1 ou mais em cima da fita, em toda cartolina do site', () => {
    const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const hex = (c: number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
    const fita = (letra: string, papel: string) => hex(rgb(papel).map((v, i) => rgb(letra)[i] * 0.13 + v * 0.87));
    const claras = ['#fe84cc', '#fac120', '#68e176', '#ffa358', '#70cdff', '#c4a5fb', '#ff8173', '#c9c3bc', '#f6f1e7', '#f7f4ec'];
    const escuras = ['#581410', '#4a2603', '#3e2e04', '#083b14', '#0a334b', '#36264e', '#50173b', '#403c38', '#100f0e'];
    for (const papel of claras) expect(contraste('#151515', fita('#151515', papel))).withContext(papel).toBeGreaterThanOrEqual(4.5);
    for (const papel of escuras) expect(contraste('#f4f0e6', fita('#f4f0e6', papel))).withContext(papel).toBeGreaterThanOrEqual(4.5);
  });

  it('sem tema, o papel de sempre, sem marca nenhuma', async () => {
    const el = await peca('```js\nlet a\n```');
    expect(el.hasAttribute('data-tema')).toBeFalse();
    expect(getComputedStyle(el, '::before').backgroundColor).toBe('rgb(244, 243, 240)');
    expect(getComputedStyle(el.querySelector('.codigo')!).color).toBe('rgb(27, 25, 22)');
  });

  for (const [tema, fundo, tinta] of [
    ['vscode', 'rgb(31, 31, 31)', 'rgb(204, 204, 204)'],
    ['dracula', 'rgb(40, 42, 54)', 'rgb(248, 248, 242)'],
    ['xcode', 'rgb(31, 31, 36)', 'rgb(223, 223, 224)'],
  ]) {
    it(`${tema}: o fundo e a tinta dele, com a linguagem e as letras como eram`, async () => {
      const el = await peca(`\`\`\`js tema=${tema}\nlet a\n\`\`\``);
      expect(el.getAttribute('data-tema')).toBe(tema);
      expect(getComputedStyle(el, '::before').backgroundColor).toBe(fundo);
      expect(getComputedStyle(el.querySelector('.codigo')!).color).toBe(tinta);
      expect(el.querySelector('.codigo-lingua')!.textContent).toBe('JavaScript');
      expect(el.querySelector('.codigo')!.textContent).toBe('let a');
    });

    it(`${tema}: toda tinta com 4,5:1 ou mais no fundo e na faixa`, async () => {
      const el = await peca(`\`\`\`js tema=${tema}\nlet a\n\`\`\``);
      const st = getComputedStyle(el);
      const v = (n: string) => st.getPropertyValue(n).trim();
      for (const papel of ['--cod-fundo', '--cod-faixa']) {
        for (const tinta of ['--cod-tinta', '--cod-etiqueta', '--tk-pal', '--tk-txt', '--tk-num', '--tk-fun', '--tk-tip', '--tk-atr', '--tk-com', '--tk-met', '--tk-del', '--tk-add']) {
          expect(contraste(v(tinta), v(papel))).withContext(`${tema} ${tinta} em ${papel}`).toBeGreaterThanOrEqual(4.5);
        }
        // a palavra de controle, e o removido em cima da própria tarja (10% do vermelho por cima do papel)
        expect(contraste(v('--tk-ctl'), v(papel))).withContext(`${tema} --tk-ctl em ${papel}`).toBeGreaterThanOrEqual(4.5);
        const cor = (i: number) => parseInt(v(papel).slice(i, i + 2), 16);
        const tarja = [[255, 1], [90, 3], [90, 5]].map(([t, i]) => Math.round(t * 0.1 + cor(i) * 0.9).toString(16).padStart(2, '0')).join('');
        expect(contraste(v('--tk-del'), '#' + tarja)).withContext(`${tema} --tk-del na tarja em ${papel}`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }

  it('a cerca recuada empurra o bloco inteiro; a de dentro de um item, não', async () => {
    const el = await peca('    ```\n    a\n    ```');
    expect(el.style.getPropertyValue('--recuo')).toBe('4');
    expect(parseFloat(getComputedStyle(el).marginLeft)).toBeGreaterThan(0);
  });

  it('formatação aninhada em links (riscado/marca-texto) e código inline (negrito/itálico) é preservada na leitura', async () => {
    TestBed.configureTestingModule({ imports: [RichText], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(RichText);
    const nota = sanitizeReview({ id: 'n1', game: { name: 'Guia' } } as Review);
    const links: NoteLinks = { resolve: (t) => (t === 'Guia' ? nota : null), open: () => {} };
    fixture.componentRef.setInput('text', '~~[site](https://exemplo.com)~~ ==[outro](https://exemplo.com)== ~~[[Guia]]~~ ==[[Guia]]== **`cmd`** *`flag`*');
    fixture.componentRef.setInput('links', links);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    try {
      const root = fixture.nativeElement as HTMLElement;
      const urls = Array.from(root.querySelectorAll<HTMLAnchorElement>('a.elo.url'));
      expect(urls.length).toBe(2);
      expect(urls[0].classList.contains('riscado')).toBeTrue();
      expect(urls[1].classList.contains('marca')).toBeTrue();
      const elos = Array.from(root.querySelectorAll<HTMLElement>('span.elo'));
      expect(elos.length).toBe(2);
      expect(elos[0].classList.contains('riscado')).toBeTrue();
      expect(elos[1].classList.contains('marca')).toBeTrue();
      const codes = Array.from(root.querySelectorAll<HTMLElement>('code.cod'));
      expect(codes.length).toBe(2);
      expect(codes[0].classList.contains('negrito')).toBeTrue();
      expect(codes[1].classList.contains('italico')).toBeTrue();
    } finally {
      fixture.nativeElement.remove();
    }
  });
});
