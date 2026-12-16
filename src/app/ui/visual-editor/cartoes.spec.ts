import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DOMParser as PMDOMParser, DOMSerializer } from 'prosemirror-model';
import { TextSelection } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';
import { cardEm } from './cartoes';
import { VisualEditor } from './visual-editor';
import { medeLugarNoPe } from './controles';
import { schema } from './schema';
import { EstadoVisual } from './visual-api';

/**
 * O card no modo Visual (ver cartoes.ts): abre como linhas (a de cima e as de dentro com o papel), sai
 * igual, e as teclas e o menu "Card" escrevem o "> " do jeito do Obsidian. As teclas vão direto para a
 * vista, como nos outros specs do Visual.
 */
describe('o card no modo Visual', () => {
  let fixture: ComponentFixture<VisualEditor>;
  let view: EditorView;
  let valor: string | null;
  let estado: EstadoVisual | null;

  async function make(texto: string): Promise<void> {
    TestBed.configureTestingModule({ imports: [VisualEditor], providers: [provideZonelessChangeDetection()] });
    fixture = TestBed.createComponent(VisualEditor);
    fixture.componentRef.setInput('texto', texto);
    valor = null;
    estado = null;
    const ed = fixture.componentInstance;
    ed.mudou.subscribe((t) => {
      valor = t;
      fixture.componentRef.setInput('texto', t);
    });
    ed.estado.subscribe((e) => (estado = e));
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    await fixture.whenStable();
    view = (ed as unknown as { view: EditorView }).view;
  }

  afterEach(() => {
    fixture?.destroy();
    fixture?.nativeElement.remove();
  });

  /** As linhas: o tipo e o card (a coluna do ">", ou "-" fora dele). */
  /** As linhas na tela, sem o pé dos cards (a peça depois da última linha, que não é texto). */
  const linhasDom = () => ([...view.dom.children] as HTMLElement[]).filter((e) => !e.classList.contains('vis-cartao-pe'));
  const linhas = () => {
    const out: string[] = [];
    view.state.doc.forEach((n) => out.push(`${n.type.name}${n.attrs['cartao'] != null ? '>' : ''}:${n.textContent}`));
    return out;
  };
  /** Onde começa o nó `i`. */
  function posDe(i: number): number {
    let pos = 0;
    for (let k = 0; k < i; k++) pos += view.state.doc.child(k).nodeSize;
    return pos;
  }
  /** O cursor no fim (ou no começo, com `col` 0) do nó `i`. */
  function cursor(i: number, col?: number): void {
    const n = view.state.doc.child(i);
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, posDe(i) + 1 + (col ?? n.content.size))));
  }
  function digita(t: string): void {
    for (const ch of t) {
      const { from, to } = view.state.selection;
      if (!view.someProp('handleTextInput', (f) => f(view, from, to, ch, () => view.state.tr.insertText(ch, from, to)))) view.dispatch(view.state.tr.insertText(ch, from, to));
    }
  }
  function tecla(key: string, shiftKey = false): void {
    view.dom.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true }));
  }
  const run = (a: Parameters<VisualEditor['run']>[0]) => fixture.componentInstance.run(a);

  const T = '> [!aviso] Antes\n> uma linha\n> - item\n\nfora';

  it('abre como linhas, com o papel nas de dentro, e sai igual', async () => {
    await make(T);
    expect(linhas()).toEqual(['cartaoTopo:Antes', 'linha>:uma linha', 'item>:item', 'linha:', 'linha:fora']);
    const dom = linhasDom();
    expect(dom[0].classList).toContain('vis-cartao-topo');
    expect(dom[0].dataset['jeito']).toBe('aviso');
    expect(dom[1].classList).toContain('vis-no-cartao');
    expect(dom[2].classList).toContain('vis-cartao-fim');
    expect(dom[3].classList).not.toContain('vis-no-cartao');
    // o papel é pintado do lado de fora também (o border-image), sem fita na de cima; a de cima e a última, num
    // ::after por baixo das letras (os cantos redondos), a faixa com os de cima e a última com os de baixo; o alto da
    // folha clara, no ::before da de cima, com os cantos dela (os da leitura, por border-radius)
    expect(getComputedStyle(dom[1]).borderImageSource).toContain('gradient');
    expect(getComputedStyle(dom[0], '::before').borderTopLeftRadius).toBe('7px');
    expect(getComputedStyle(dom[0], '::after').borderTopLeftRadius).toBe('10px');
    expect(getComputedStyle(dom[0], '::after').borderBottomLeftRadius).toBe('0px');
    // o pé numa peça à parte depois da última linha (na linha, a tabela o cortava e rolava por causa dele)
    const pe = view.dom.querySelector<HTMLElement>(':scope > .vis-cartao-pe')!;
    expect(pe.previousElementSibling).toBe(dom[2]);
    expect(pe.dataset['jeito']).toBe('aviso');
    expect(getComputedStyle(pe).borderBottomRightRadius).toBe('10px');
    expect(getComputedStyle(dom[2], '::after').content).toBe('none');
    cursor(4);
    digita('!');
    expect(valor).toBe(T + '!');
  });

  it('a tabela que fecha o card: o pé vem depois dela, com a moldura, e ela não rola de lado à toa', async () => {
    await make('> [!dica]- Dia\n> | A | B |\n> | --- | --- |\n> | 1 | 2 |\n\nfora');
    const tabela = linhasDom().find((e) => e.classList.contains('tabela-rolo'))!;
    expect(tabela.classList).toContain('vis-cartao-fim');
    expect(tabela.scrollWidth).toBeLessThanOrEqual(tabela.clientWidth);
    const pe = tabela.nextElementSibling as HTMLElement;
    expect(pe.classList).toContain('vis-cartao-pe');
    expect(pe.dataset['jeito']).toBe('dica');
    // da largura do card: da beirada de fora da linha de cima até a da direita
    const topo = linhasDom()[0];
    const fora = parseFloat(getComputedStyle(topo, '::after').left);
    expect(Math.round(pe.getBoundingClientRect().left)).toBe(Math.round(topo.getBoundingClientRect().left + fora));
    expect(getComputedStyle(pe).backgroundColor).toBe('rgb(214, 239, 230)');
  });

  it('Enter: da de cima desce para dentro; dentro, a linha nova fica no card; na última vazia, sai dele', async () => {
    await make('> [!nota] Título\n> a');
    cursor(0);
    tecla('Enter');
    digita('b');
    expect(valor).toBe('> [!nota] Título\n> b\n> a');
    cursor(2);
    tecla('Enter');
    digita('c');
    expect(valor).toBe('> [!nota] Título\n> b\n> a\n> c');
    tecla('Enter');
    expect(valor).toBe('> [!nota] Título\n> b\n> a\n> c\n>');
    tecla('Enter');
    digita('fora');
    expect(valor).toBe('> [!nota] Título\n> b\n> a\n> c\nfora');
    expect(linhas().at(-1)).toBe('linha:fora');
  });

  it('a lista de dentro continua no card (o Enter do item), e o título que vira estilo também', async () => {
    await make('> [!info] L\n> - um');
    cursor(1);
    tecla('Enter');
    digita('dois');
    expect(valor).toBe('> [!info] L\n> - um\n> - dois');
    run({ estilo: 't2' });
    expect(valor).toBe('> [!info] L\n> - um\n> ## dois');
  });

  it('o card do cursor sobe só por cima das linhas da folha, nunca por cima do que fica em volta dela (o sumário preso no alto, 09/dez)', async () => {
    await make('> [!aviso] T\n> a\n> b\n\nfora');
    // (com a folha no foco: é quando o card do cursor sobe e mostra os botões)
    view.focus();
    cursor(1);
    await fixture.whenStable();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const topo = linhasDom()[0];
    expect(getComputedStyle(topo).zIndex).toBe('3');
    expect(topo.classList).toContain('vis-cartao-ativo');
    // uma barra de fora da folha (como o sumário preso no alto da anotação aberta), com z-index 2, em cima do card
    const r = topo.getBoundingClientRect();
    const barra = document.createElement('div');
    barra.style.cssText = `position: fixed; z-index: 2; left: ${r.left}px; top: ${r.top}px; width: ${r.width}px; height: ${r.height}px`;
    document.body.append(barra);
    try {
      expect(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)).toBe(barra);
      // e os botões dele, embaixo do card, também
      const pe = view.dom.querySelector<HTMLElement>('.vis-cartao-controles')!.getBoundingClientRect();
      barra.style.cssText = `position: fixed; z-index: 2; left: ${pe.left}px; top: ${pe.top}px; width: ${pe.width}px; height: ${pe.height}px`;
      expect(document.elementFromPoint(pe.left + pe.width / 2, pe.top + pe.height / 2)).toBe(barra);
    } finally {
      barra.remove();
    }
  });

  it('os botões do card do cursor: o jeito anda por todos (do último, volta ao primeiro; com Shift, para trás) e o fechar pelos três; o cursor fica', async () => {
    await make('> [!aviso] T\n> a\n> - b\n\nfora');
    const topo = () => linhasDom()[0];
    const botoes = () => Array.from(topo().querySelectorAll<HTMLButtonElement>('.vis-cartao-controles button'));
    cursor(4);
    expect(topo().classList).not.toContain('vis-cartao-ativo');
    // o cursor numa linha de dentro (a do item, no fim do card) também liga os do card
    cursor(2);
    expect(topo().classList).toContain('vis-cartao-ativo');
    expect(botoes().map((b) => b.getAttribute('aria-label'))).toEqual(['Jeito do card: Aviso. Trocar para Perigo', 'Cor do card: Padrão. Trocar para Cor da cartolina', 'Na leitura: Sempre aberto. Trocar para Fecha, começa aberto']);
    // fora do Tab: o teclado tem o menu "Card" da régua
    expect(botoes().every((b) => b.tabIndex === -1)).toBeTrue();
    const onde = view.state.selection.from;
    botoes()[0].click();
    expect(valor).toBe('> [!perigo] T\n> a\n> - b\n\nfora');
    expect(view.state.selection.from).toBe(onde);
    expect(botoes()[0].querySelector('.vis-ciclo-nome')!.textContent).toBe('Perigo');
    botoes()[2].click();
    expect(valor).toBe('> [!perigo]+ T\n> a\n> - b\n\nfora');
    expect(botoes()[2].querySelector('.vis-ciclo-nome')!.textContent).toBe('Abre e fecha');
    botoes()[2].click();
    botoes()[2].click();
    expect(valor!.split('\n')[0]).toBe('> [!perigo] T');
    botoes()[0].dispatchEvent(new MouseEvent('click', { shiftKey: true, bubbles: true }));
    expect(valor!.split('\n')[0]).toBe('> [!aviso] T');
    // o Vazio, o último, volta para a Nota
    run({ cartao: { jeito: 'vazio' } });
    botoes()[0].click();
    expect(valor!.split('\n')[0]).toBe('> [!nota] T');
    // os toques entram no histórico (os seguidos, juntos): o Ctrl+Z volta
    view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }));
    expect(valor!.split('\n')[0]).not.toBe('> [!nota] T');
  });

  it('a Fala: o balão sem desenho, "Nome: o que disse" apagado na linha vazia, e o nome de quem fala em letra de rótulo', async () => {
    await make('> [!fala|lilas]- Mio: おはよう\n> a\n\n> [!fala]\n> b');
    const topo = view.dom.querySelectorAll<HTMLElement>('.vis-cartao-topo');
    expect(topo[0].hasAttribute('data-fala')).toBeTrue();
    expect(topo[0].querySelector<HTMLElement>('.vis-cartao-icone')!.hidden).toBeTrue();
    expect(getComputedStyle(topo[0], '::after').borderTopLeftRadius).toBe('4px');
    // o nome em cima do balão, como na leitura (os dois-pontos ficam no texto, sem lugar na linha)
    const quem = topo[0].querySelector<HTMLElement>('.vis-fala-quem')!;
    expect(quem.textContent).toBe('Mio');
    expect(getComputedStyle(quem).fontWeight).toBe('800');
    expect(topo[1].querySelector('.vis-fala-quem')).toBeNull();
    expect(topo[1].querySelector<HTMLElement>('.vis-cartao-titulo')!.dataset['vazio']).toBe('Nome: o que disse');
    // o texto sai como entrou
    cursor(0);
    view.dispatch(view.state.tr.insertText('！'));
    expect(valor!.split('\n')[0]).toBe('> [!fala|lilas]- Mio: おはよう！');
    expect(view.dom.querySelector('.vis-fala-quem')!.textContent).toBe('Mio');
  });

  it('o Vazio: sem desenho, o título onde o desenho estaria; sem título, "Título (opcional)" apagado; e o botão só com o nome', async () => {
    await make('> [!nota] T\n> a\n\n> [!blank]\n> b');
    const topo = view.dom.querySelectorAll<HTMLElement>('.vis-cartao-topo');
    const icone = topo[1].querySelector<HTMLElement>('.vis-cartao-icone')!;
    expect(icone.hidden).toBeTrue();
    expect(getComputedStyle(icone).display).toBe('none');
    expect(icone.childElementCount).toBe(0);
    expect(topo[1].dataset['jeito']).toBe('citacao');
    const titulo = topo[1].querySelector<HTMLElement>('.vis-cartao-titulo')!;
    expect(titulo.dataset['vazio']).toBe('Título (opcional)');
    // como na leitura, sem a linha de cima (só o papel) e sem a sugestão, até o cursor entrar no card
    cursor(0);
    expect(topo[1].classList).toContain('vis-sem-topo');
    expect(topo[1].getBoundingClientRect().height).toBeLessThan(15);
    expect(getComputedStyle(titulo, '::before').content).toBe('none');
    // o texto no meio da folha clara (pedido do dono em 09/dez): a folga de cima igual à de baixo
    const folhaClara = (el: Element) => {
      const r = el.getBoundingClientRect();
      const antes = getComputedStyle(el, '::before');
      return { top: r.bottom - Number.parseFloat(antes.height), bottom: r.bottom - Number.parseFloat(antes.bottom) };
    };
    const texto = linhasDom()[4].getBoundingClientRect();
    const pe = view.dom.querySelectorAll<HTMLElement>('.vis-cartao-pe')[1];
    const peFolha = pe.getBoundingClientRect().bottom - Number.parseFloat(getComputedStyle(pe, '::before').bottom);
    expect(Math.abs(texto.top - folhaClara(topo[1]).top - (peFolha - texto.bottom))).withContext('centrado').toBeLessThan(1.5);
    // o cursor no texto do card a abre, para se escrever o título (pedido do dono em 09/dez), com a sugestão apagada
    cursor(4);
    expect(topo[1].getBoundingClientRect().height).toBeGreaterThan(30);
    expect(getComputedStyle(titulo, '::before').content).toBe('"Título (opcional)"');
    cursor(3);
    expect(topo[1].getBoundingClientRect().height).toBeGreaterThan(30);
    expect(getComputedStyle(titulo, '::before').content).toBe('"Título (opcional)"');
    expect(getComputedStyle(titulo, '::before').opacity).toBe('0.5');
    // o título começa quase na beirada do texto de dentro (a Nota, depois do desenho): a folga da faixa é a da leitura,
    // 0,9 da unidade, e a do texto, 1
    const dentro = linhasDom()[4];
    expect(Math.abs(titulo.getBoundingClientRect().left - dentro.getBoundingClientRect().left)).toBeLessThan(2);
    expect(topo[0].querySelector<HTMLElement>('.vis-cartao-titulo')!.getBoundingClientRect().left).toBeGreaterThan(dentro.getBoundingClientRect().left);
    cursor(4);
    const jeito = topo[1].querySelector<HTMLButtonElement>('.vis-cartao-controles button')!;
    expect(jeito.getAttribute('aria-label')).toBe('Jeito do card: Vazio. Trocar para Nota');
    // no celular, o botão do jeito fica só com o desenho: no Vazio, o quadrado tracejado (o botão não fica sem nada)
    expect(jeito.querySelector('.vis-ciclo-nome')!.previousElementSibling!.tagName.toLowerCase()).toBe('svg');
    // trocar de jeito traz o desenho de volta, e o nome apagado volta a ser o do jeito
    run({ cartao: { jeito: 'estudo' } });
    expect(valor!.split('\n')[3]).toBe('> [!estudo]');
    const novo = view.dom.querySelectorAll<HTMLElement>('.vis-cartao-topo')[1];
    expect(novo.querySelector<HTMLElement>('.vis-cartao-icone')!.hidden).toBeFalse();
    expect(novo.querySelector('.vis-cartao-icone svg')).not.toBeNull();
    expect(novo.querySelector<HTMLElement>('.vis-cartao-titulo')!.dataset['vazio']).toBe('Estudo');
    expect(novo.dataset['jeito']).toBe('rosa');
  });

  it('o Vazio sem título que fecha na leitura: a linha de cima à vista diz "Título (opcional)" apagado, sem mexer no texto (pedido do dono em 09/dez)', async () => {
    await make('> [!blank]-\n> b\n\n> [!blank]- Com nome\n> c\n\n> [!blank] Com nome\n> d\n\nfora');
    const [topo, comNome, aberto] = view.dom.querySelectorAll<HTMLElement>('.vis-cartao-topo');
    expect(topo.classList).not.toContain('vis-sem-topo');
    const titulo = topo.querySelector<HTMLElement>('.vis-cartao-titulo')!;
    // com o cursor longe do card (fechado, como o outro fechado), e com ele no texto do card (aberto, como o aberto)
    for (const [linha, igual] of [[9, comNome], [1, aberto]] as const) {
      cursor(linha);
      expect(getComputedStyle(titulo, '::before').content).toBe('"Título (opcional)"');
      expect(getComputedStyle(titulo, '::before').opacity).toBe('0.5');
      // a sugestão não ocupa lugar: a linha fica da altura da do título escrito
      expect(Math.abs(topo.getBoundingClientRect().height - igual.getBoundingClientRect().height)).toBeLessThan(1);
    }
    // escrito o título, ela sai
    expect(getComputedStyle(comNome.querySelector<HTMLElement>('.vis-cartao-titulo')!, '::before').content).toBe('none');
  });

  it('os botões aparecem só com a folha no foco, embaixo do papel, na cartela dos widgets (pedido do dono em 09/dez)', async () => {
    await make('antes\n> [!dica] T\n> a\n> b\n\ndepois');
    cursor(2);
    const controles = view.dom.querySelector<HTMLElement>('.vis-cartao-controles')!;
    const lugar = controles.parentElement!;
    view.dom.blur();
    expect(getComputedStyle(lugar).display).toBe('none');
    view.focus();
    medeLugarNoPe(view);
    expect(getComputedStyle(lugar).display).toBe('block');
    // logo abaixo do papel (sem cobrir a última linha do card)
    const pe = view.dom.querySelector<HTMLElement>(':scope > .vis-cartao-pe')!.getBoundingClientRect();
    const topo = view.dom.querySelector<HTMLElement>(':scope > .vis-cartao-topo')!.getBoundingClientRect();
    const r = controles.getBoundingClientRect();
    expect(r.top).toBeGreaterThanOrEqual(pe.bottom);
    expect(r.top - pe.bottom).toBeLessThan(12);
    expect(r.top).toBeGreaterThan(topo.bottom);
    expect(getComputedStyle(controles).position).toBe('sticky');
    // e por cima do que vem embaixo (a linha de baixo não cobre os botões)
    for (const botao of controles.querySelectorAll('button')) {
      const c = botao.getBoundingClientRect();
      expect(botao.contains(document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2))).toBeTrue();
    }
  });

  it('o ar de dentro do card (os títulos, a linha em branco, os itens, a divisória) fica no papel: nenhum buraco entre as linhas (pedido do dono em 09/dez)', async () => {
    await make('antes\n> [!nota] Links\n> Para estudar.\n> # Um\n> texto\n> ## Dois\n> texto\n>\n> ### Tres\n> - um\n>   a descrição\n> - dois\n> 1. a\n> 2. b\n> - [ ] tarefa\n> ---\n> fim\n\nfora');
    const els = ([...view.dom.children] as HTMLElement[]).filter((e) => e.classList.contains('vis-no-cartao'));
    expect(els.length).toBeGreaterThan(12);
    // o papel de cada linha: a caixa dela e o que o border-image passa para cima e para baixo
    const papel = (e: HTMLElement) => {
      const r = e.getBoundingClientRect();
      const [cima, , baixo] = getComputedStyle(e).borderImageOutset.split(' ').map(parseFloat);
      return { cima: r.top - cima, baixo: r.bottom + (baixo ?? cima) };
    };
    for (let i = 0; i + 1 < els.length; i++) {
      expect(papel(els[i]).baixo).withContext(`entre "${els[i].textContent}" e "${els[i + 1].textContent}"`).toBeGreaterThanOrEqual(papel(els[i + 1]).cima - 0.5);
    }
    // e há ar de verdade em volta dos títulos (é ele que o papel cobre)
    const titulo = els.find((e) => e.classList.contains('t2'))!;
    expect(parseFloat(getComputedStyle(titulo).marginTop)).toBeGreaterThan(5);
    // o rótulo (###) um tom atrás do texto, como na leitura
    const rotulo = els.find((e) => e.classList.contains('t3'))!;
    expect(getComputedStyle(rotulo).color).not.toBe(getComputedStyle(els[0]).color);
  });

  it('o título que abre o card fica colado na linha de cima, como o primeiro do papel na leitura', async () => {
    await make('antes\n> [!nota] Links\n> ### Escrita\n> kanji\n\nfora');
    const titulo = view.dom.querySelector<HTMLElement>(':scope > .titulo')!;
    expect(parseFloat(getComputedStyle(titulo).marginTop)).toBe(0);
    const topo = view.dom.querySelector<HTMLElement>(':scope > .vis-cartao-topo')!;
    expect(Math.abs(titulo.getBoundingClientRect().top - topo.getBoundingClientRect().bottom)).toBeLessThan(1);
  });

  it('na Fala, os botões ficam dentro da folha, embaixo do balão (antes, saíam pela esquerda)', async () => {
    await make('antes\n> [!fala|verde] Kenta: Vamos, mas depois do café.\n> [!fala|lilas] Mio: Combinado!\n\ndepois');
    cursor(1);
    view.focus();
    medeLugarNoPe(view);
    const controles = view.dom.querySelectorAll<HTMLElement>('.vis-cartao-controles')[0];
    const r = controles.getBoundingClientRect();
    const folha = view.dom.getBoundingClientRect();
    expect(r.width).toBeGreaterThan(0);
    expect(r.left).toBeGreaterThanOrEqual(folha.left);
    expect(r.right).toBeLessThanOrEqual(folha.right);
    const balao = view.dom.querySelector<HTMLElement>(':scope > .vis-cartao-topo')!.getBoundingClientRect();
    expect(r.top).toBeGreaterThan(balao.top + balao.height / 2);
  });

  it('o card fechado na leitura fica fechado até o cursor entrar, do tamanho da leitura (pedido do dono em 09/dez: a tela chacoalhava no Editar)', async () => {
    const texto = 'antes\n> [!nota]- Fechado\n> dentro um\n> dentro dois\n\n> [!fala|verde]- Kenta: Oi\n> o que vem dentro\n\nfora';
    await make(texto);
    const dom = linhasDom();
    const [nota, um, dois, , fala, dentro] = dom.slice(1);
    const folha = view.dom.getBoundingClientRect();
    // o cursor longe: as de dentro não ocupam lugar, a de cima fecha o papel, o pé sai, e a Fala fica do tamanho do que diz
    cursor(8);
    await new Promise((r) => requestAnimationFrame(r));
    for (const e of [um, dois, dentro]) {
      expect(e.classList).toContain('vis-dobrada');
      expect(e.getBoundingClientRect().height).toBe(0);
    }
    expect(nota.classList).toContain('vis-cartao-fim');
    expect(getComputedStyle(nota, '::after').borderBottomLeftRadius).toBe('10px');
    for (const pe of view.dom.querySelectorAll<HTMLElement>(':scope > .vis-cartao-pe')) expect(getComputedStyle(pe).display).toBe('none');
    const fechada = fala.getBoundingClientRect().width;
    expect(fechada).toBeLessThan(folha.width / 2);
    // o cursor na de cima: ele abre, para escrever o que vem dentro (a Fala, da largura da folha)
    cursor(1);
    await new Promise((r) => requestAnimationFrame(r));
    expect(um.getBoundingClientRect().height).toBeGreaterThan(10);
    expect(nota.classList).not.toContain('vis-cartao-fim');
    expect(dentro.getBoundingClientRect().height).toBe(0);
    cursor(5);
    await new Promise((r) => requestAnimationFrame(r));
    expect(dentro.getBoundingClientRect().height).toBeGreaterThan(10);
    expect(fala.getBoundingClientRect().width).toBeGreaterThan(fechada);
    // e o texto não muda
    cursor(8);
    digita('!');
    expect(valor).toBe(texto + '!');
  });

  it('o menu Card: o jeito, o fechar na leitura e desfazer (o que tinha dentro fica)', async () => {
    await make('> [!nota] T\n> a\n> b');
    cursor(1);
    expect(estado?.cartao).toEqual({ tipo: 'nota', jeito: 'nota', cor: '', dobra: '' });
    run({ cartao: { jeito: 'perigo' } });
    expect(valor).toBe('> [!perigo] T\n> a\n> b');
    run({ cartao: { dobra: '-' } });
    expect(valor).toBe('> [!perigo]- T\n> a\n> b');
    expect(estado?.cartao?.dobra).toBe('-');
    run({ cartao: 'desfazer' });
    expect(valor).toBe('T\na\nb');
    expect(estado?.cartao).toBeNull();
  });

  it('o menu Card: a cor muda só o papel, em todas as linhas, e fica quando o jeito ou o fechar mudam', async () => {
    await make('> [!nota] T\n> a\n> b');
    cursor(1);
    const jeitos = () => Array.from(view.dom.querySelectorAll<HTMLElement>('.vis-cartao-topo, .vis-no-cartao')).map((e) => e.dataset['jeito']);
    expect(jeitos()).toEqual(['nota', 'nota', 'nota']);
    run({ cartao: { cor: 'azul' } });
    expect(valor).toBe('> [!nota|azul] T\n> a\n> b');
    expect(estado?.cartao).toEqual({ tipo: 'nota', jeito: 'nota', cor: 'azul', dobra: '' });
    expect(jeitos()).toEqual(['info', 'info', 'info']);
    run({ cartao: { jeito: 'perigo' } });
    expect(valor).toBe('> [!perigo|azul] T\n> a\n> b');
    expect(jeitos()).toEqual(['info', 'info', 'info']);
    run({ cartao: { dobra: '-' } });
    expect(valor).toBe('> [!perigo|azul]- T\n> a\n> b');
    run({ cartao: { cor: 'cartolina' } });
    expect(valor).toBe('> [!perigo|cartolina]- T\n> a\n> b');
    expect(jeitos()).toEqual(['cartolina', 'cartolina', 'cartolina']);
    run({ cartao: { cor: '' } });
    expect(valor).toBe('> [!perigo]- T\n> a\n> b');
    expect(jeitos()).toEqual(['perigo', 'perigo', 'perigo']);
  });

  it('o botão da cor anda pelas doze, e o desenho do jeito fica; "[!aviso|azul] " escrito vira o card com a cor', async () => {
    await make('> [!aviso] T\n> a');
    cursor(1);
    const cor = () => view.dom.querySelector<HTMLButtonElement>('[data-ciclo="Cor do card"]')!;
    expect(cor().querySelector('.vis-ciclo-nome')!.textContent).toBe('Padrão');
    expect(cor().querySelector('.vis-ciclo-conta')!.textContent).toBe('1/12');
    const icone = view.dom.querySelector('.vis-cartao-icone')!.innerHTML;
    cor().click();
    expect(valor).toBe('> [!aviso|cartolina] T\n> a');
    expect(cor().querySelector('.vis-ciclo-nome')!.textContent).toBe('Cartolina');
    cor().click();
    expect(valor).toBe('> [!aviso|pardo] T\n> a');
    expect(view.dom.querySelector('.vis-cartao-icone')!.innerHTML).toBe(icone);
    cor().dispatchEvent(new MouseEvent('click', { shiftKey: true, bubbles: true }));
    cor().dispatchEvent(new MouseEvent('click', { shiftKey: true, bubbles: true }));
    expect(valor).toBe('> [!aviso] T\n> a');
    fixture.destroy();
    fixture.nativeElement.remove();
    TestBed.resetTestingModule();
    await make('');
    digita('> [!aviso|azul]- Cuidado');
    expect(valor).toBe('> [!aviso|azul]- Cuidado');
    expect(linhas()).toEqual(['cartaoTopo:Cuidado']);
    expect(view.dom.querySelector<HTMLElement>('.vis-cartao-topo')!.dataset['jeito']).toBe('info');
  });

  it('a cor escrita à mão fica como está; a palavra desconhecida mostra o Padrão e não se perde sem trocar', async () => {
    await make('> [!aviso|wide-1] T\n> a');
    cursor(1);
    expect(estado?.cartao?.cor).toBe('');
    digita('b');
    expect(valor).toBe('> [!aviso|wide-1] T\n> ab');
  });

  it('Inserir › Card: na linha vazia, no lugar dela; com linhas selecionadas, elas vão para dentro', async () => {
    await make('x\n');
    cursor(1);
    run({ cartao: 'novo' });
    digita('Novo');
    expect(valor).toBe('x\n> [!nota|cartolina] Novo\n>');
    fixture.destroy();
    fixture.nativeElement.remove();
    TestBed.resetTestingModule();
    await make('a\nb\nc');
    let fim = 0;
    view.state.doc.forEach((n, pos, i) => {
      if (i === 1) fim = pos + n.nodeSize - 1;
    });
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, fim)));
    run({ cartao: 'novo' });
    expect(valor).toBe('> [!nota|cartolina]\n> a\n> b\nc');
    expect(estado?.cartao?.jeito).toBe('nota');
    expect(estado?.cartao?.cor).toBe('cartolina');
  });

  it('Backspace no começo do título desfaz o card; "> " e "[!aviso] " escritos viram um card', async () => {
    await make('> [!dica] T\n> a');
    cursor(0, 0);
    tecla('Backspace');
    expect(valor).toBe('T\na');
    fixture.destroy();
    fixture.nativeElement.remove();
    TestBed.resetTestingModule();
    await make('');
    digita('> [!aviso] Cuidado');
    expect(valor).toBe('> [!aviso] Cuidado');
    expect(linhas()).toEqual(['cartaoTopo:Cuidado']);
  });

  it('o estilo do parágrafo não troca a linha de cima do card; a seleção que só toca o começo da linha de baixo não a leva', async () => {
    await make('> [!nota] T\n> a');
    cursor(0);
    run({ estilo: 't1' });
    expect(linhas()[0]).toBe('cartaoTopo:T');
    fixture.destroy();
    fixture.nativeElement.remove();
    TestBed.resetTestingModule();
    await make('a\nb\nc');
    // de "a" até o começo de "b"
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 4)));
    run({ cartao: 'novo' });
    expect(valor).toBe('> [!nota|cartolina]\n> a\nb\nc');
  });

  it('a linha de dentro que perde a de cima (apagada junto com a de antes) sai do card', async () => {
    await make('antes\n> [!nota] T\n> a');
    // apaga do começo do texto até o fim do título: a linha de cima some
    let fimTitulo = 0;
    view.state.doc.forEach((n, pos, i) => {
      if (i === 1) fimTitulo = pos + n.nodeSize;
    });
    view.dispatch(view.state.tr.delete(0, fimTitulo));
    expect(linhas()).toEqual(['linha:a']);
    expect(valor).toBe('a');
  });

  describe('a linha recuada dentro do card', () => {
    /** O papel de cada linha na tela: "[" a de cima, ">" a de dentro, ">_" a última (a do pé), "." fora. */
    const papel = () =>
      linhasDom().map((e) => {
        const c = e.classList;
        if (c.contains('vis-cartao-topo')) return c.contains('vis-cartao-fim') ? '[_' : '[';
        return c.contains('vis-no-cartao') ? (c.contains('vis-cartao-fim') ? '>_' : '>') : '.';
      });
    /**
     * Onde o papel da linha começa e acaba na tela: a caixa dela mais o que o border-image passa dos lados (ou, na de
     * cima e na última, pintadas no ::after, o que ele passa).
     */
    const beiradas = (e: HTMLElement): [number, number] => {
      const r = e.getBoundingClientRect();
      if (getComputedStyle(e).borderImageSource === 'none') {
        const a = getComputedStyle(e, '::after');
        return [Math.round(r.left + parseFloat(a.left)), Math.round(r.right - parseFloat(a.right))];
      }
      const [, d = '0', , l = d] = getComputedStyle(e).borderImageOutset.split(' ');
      return [Math.round(r.left - parseFloat(l)), Math.round(r.right + parseFloat(d))];
    };
    /** A linha pintada: pelo border-image ou, na de cima e na última, pelo ::after. */
    const pintada = (e: HTMLElement) => getComputedStyle(e).borderImageSource.includes('gradient') || getComputedStyle(e, '::after').content !== 'none';
    /** Cada linha de dentro no papel, de ponta a ponta como a de cima (a recuada também): ele não se parte. */
    function noPapel(): void {
      const filhos = linhasDom();
      for (const e of filhos.slice(1)) {
        expect(pintada(e)).withContext(e.textContent!).toBeTrue();
        expect(beiradas(e)).withContext(e.textContent!).toEqual(beiradas(filhos[0]));
      }
    }
    async function chega(texto: string): Promise<void> {
      fixture.componentRef.setInput('texto', texto);
      fixture.detectChanges();
      await fixture.whenStable();
    }
    const DONO = '> [!citacao]+ Leituras\n> **KUN** (i / hai)\n>   sad\n>   入る(((**hai**ru))) → Entrar\n> **ON** (Nyuu)\n>   入力(((**nyuu**ryoku))) → Input';

    it('o recuo que chega do Markdown numa linha que já estava no card: ela fica no papel, que não se parte', async () => {
      await make(DONO.replace('>   sad', '> sad'));
      expect(papel()).toEqual(['[', '>', '>', '>', '>', '>_']);
      await chega(DONO);
      expect(linhas()[2]).toBe('linha>:sad');
      expect(papel()).toEqual(['[', '>', '>', '>', '>', '>_']);
      noPapel();
      // e volta sem o recuo, do mesmo jeito
      await chega(DONO.replace('>   sad', '> sad'));
      expect(papel()).toEqual(['[', '>', '>', '>', '>', '>_']);
    });

    for (const [nome, recuo] of [
      ['dois espaços', '  '],
      ['quatro espaços', '    '],
      ['um tab', '\t'],
    ] as const)
      it(`com ${nome}, também na última linha (a do pé); escrever no card não muda as recuadas`, async () => {
        const texto = `> [!nota] T\n> a\n> ${recuo}b\n> ${recuo}c`;
        await make(`> [!nota] T\n> a\n> b\n> c`);
        await chega(texto);
        expect(papel()).toEqual(['[', '>', '>', '>_']);
        noPapel();
        cursor(1);
        digita('!');
        expect(valor).toBe(texto.replace('> a', '> a!'));
        // na última, recuada: ela continua no papel, com o pé (o recuo mexido sai em espaços, como fora do card)
        cursor(3);
        digita('?');
        expect(valor).toMatch(/\n> +c\?$/);
        expect(papel()).toEqual(['[', '>', '>', '>_']);
        noPapel();
      });

    it('Tab, Shift+Tab e Backspace no começo da linha recuada: ela anda e fica no papel', async () => {
      await make('> [!nota] T\n> a\n> b\n> c');
      cursor(2, 0);
      tecla('Tab');
      expect(valor).toBe('> [!nota] T\n> a\n>   b\n> c');
      expect(papel()).toEqual(['[', '>', '>', '>_']);
      noPapel();
      cursor(3, 0);
      tecla('Tab');
      expect(valor).toBe('> [!nota] T\n> a\n>   b\n>   c');
      expect(papel()).toEqual(['[', '>', '>', '>_']);
      tecla('Tab', true);
      expect(valor).toBe('> [!nota] T\n> a\n>   b\n> c');
      expect(papel()).toEqual(['[', '>', '>', '>_']);
      cursor(2, 0);
      tecla('Backspace');
      expect(valor).toBe('> [!nota] T\n> a\n> b\n> c');
      expect(papel()).toEqual(['[', '>', '>', '>_']);
    });

    it('Enter numa linha recuada: a nova fica no card, no mesmo recuo', async () => {
      await make(DONO);
      cursor(2);
      tecla('Enter');
      digita('x');
      expect(valor).toBe(DONO.replace('>   sad', '>   sad\n>   x'));
      expect(papel()).toEqual(['[', '>', '>', '>', '>', '>', '>_']);
      noPapel();
      // Backspace no começo da linha nova (recuada): volta o recuo, no papel
      cursor(3, 0);
      tecla('Backspace');
      expect(valor).toBe(DONO.replace('>   sad', '>   sad\n> x'));
      expect(papel()).toEqual(['[', '>', '>', '>', '>', '>', '>_']);
    });

    it('a descrição de um item no card fica no alinhamento do texto dele, como na leitura, também depois de mudar no Markdown', async () => {
      const texto = '> [!nota] T\n> - item\n>   corpo\n> fim';
      await make(texto);
      const corpo = () => linhasDom()[2];
      const item = () => linhasDom()[1];
      expect(corpo().style.getPropertyValue('--vis-corpo')).toBe('1.35');
      expect(papel()).toEqual(['[', '>', '>', '>_']);
      // o texto da descrição na coluna do texto do item, e o papel por inteiro
      const letra = (e: HTMLElement) => {
        const r = document.createRange();
        r.selectNodeContents(e.querySelector('.vis-item-texto') ?? e);
        return r.getClientRects()[0].left;
      };
      expect(Math.abs(letra(corpo()) - letra(item()))).toBeLessThan(2);
      noPapel();
      await chega(texto.replace('corpo', 'outro corpo'));
      expect(corpo().style.getPropertyValue('--vis-corpo')).toBe('1.35');
      expect(papel()).toEqual(['[', '>', '>', '>_']);
    });

    it('a descrição do item acaba com o card (a linha recuada de fora não é dela); o desenho perdido na composição volta', async () => {
      await make('> [!nota] T\n> - [x] um\n>   corpo\n\n  depois\n1. dois');
      const el = (i: number) => linhasDom()[i];
      expect(el(2).style.getPropertyValue('--vis-corpo')).toBe('1.35');
      expect(el(2).classList).toContain('vis-feita');
      expect(el(4).style.getPropertyValue('--vis-corpo')).toBe('');
      expect(el(4).classList).not.toContain('vis-feita');
      expect(el(5).dataset['n']).toBe('1.');
      // a linha trocada inteira no meio de uma composição (o teclado do celular) perde o número; na próxima mudança, ele volta
      view.dispatch(view.state.tr.setNodeMarkup(posDe(5), null, { ...view.state.doc.child(5).attrs, fonte: null }).setMeta('composition', 1));
      expect(el(5).dataset['n']).toBeUndefined();
      cursor(4);
      digita('!');
      expect(el(5).dataset['n']).toBe('1.');
    });

    it('card dentro de card: escreve no interno e sai com "> > " no Markdown (A7)', async () => {
      const texto = '> [!info] Fora\n> Antes\n> > [!dica] Interno\n> > Miolo';
      await make(texto);
      // nenhum nó cru: o card interno é cartaoTopo aninhado
      expect(view.dom.querySelector('.vis-cru')).toBeNull();
      const topos = view.dom.querySelectorAll<HTMLElement>('.vis-cartao-topo');
      expect(topos.length).toBe(2);
      expect(topos[1].classList).toContain('vis-cartao-aninhado');
      expect(topos[1].dataset['jeito']).toBe('dica');
      // escreve dentro do miolo do card interno e confere o Markdown
      cursor(3);
      digita(' editado');
      expect(valor).toBe('> [!info] Fora\n> Antes\n> > [!dica] Interno\n> > Miolo editado');
    });

    it('a Fala com linhas dentro já nasce com --fala-sobra medido antes da pintura (A8)', async () => {
      const texto = '> [!fala|lilas] Mio: Bom dia!\n> Mio pergunta cedo.';
      await make(texto);
      // logo após o microtask da montagem, sem precisar esperar novo ciclo de rAF
      await Promise.resolve();
      const topo = view.dom.querySelector<HTMLElement>('.vis-cartao-topo[data-fala]')!;
      const sobra = Number.parseFloat(topo.style.getPropertyValue('--fala-sobra'));
      expect(sobra).toBeGreaterThan(0);
    });

    it('cartaoTopo preserva dobra e recuo no roundtrip toDOM/parseDOM', () => {
      const no = schema.nodes['cartaoTopo'].create({ recuo: 2, tipo: 'aviso', cor: 'azul', dobra: '-' }, schema.text('Fechado'));
      const dom = DOMSerializer.fromSchema(schema).serializeNode(no) as HTMLElement;
      const caixa = document.createElement('div');
      caixa.append(dom);
      const lido = PMDOMParser.fromSchema(schema).parse(caixa).firstChild!;
      expect(lido.type.name).toBe('cartaoTopo');
      expect(lido.attrs['tipo']).toBe('aviso');
      expect(lido.attrs['cor']).toBe('azul');
      expect(lido.attrs['dobra']).toBe('-');
      expect(lido.attrs['recuo']).toBe(2);
      expect(lido.textContent).toBe('Fechado');
    });

    it('cardEm encontra o card local em O(tamanho do card) e retorna null fora de cards', async () => {
      await make('fora\n> [!nota] Um\n> a\n> b\nmeio\n> [!aviso] Dois\n> c\nfim');
      const doc = view.state.doc;
      expect(cardEm(doc, 0)).toBeNull();
      expect(cardEm(doc, 1)?.topo).toBe(1);
      expect(cardEm(doc, 1)?.ultimo).toBe(3);
      expect(cardEm(doc, 3)?.topo).toBe(1);
      expect(cardEm(doc, 4)).toBeNull();
      expect(cardEm(doc, 6)?.topo).toBe(5);
      expect(cardEm(doc, 6)?.ultimo).toBe(6);
      expect(cardEm(doc, 7)).toBeNull();
    });

    it('aplicar estilo e atalho de lista dentro de um card mantém a linha dentro do card', async () => {
      await make('> [!nota] T\n> linha\n> outra');
      cursor(1);
      fixture.componentInstance.run({ estilo: 't2' });
      expect(valor).toBe('> [!nota] T\n> ## linha\n> outra');
      expect(papel()).toEqual(['[', '>', '>_']);
      cursor(2, 0);
      digita('- ');
      expect(valor).toBe('> [!nota] T\n> ## linha\n> - outra');
      expect(papel()).toEqual(['[', '>', '>_']);
    });
    it('clicar na setinha de um card fechado abre o card na edição e os controles ficam abaixo do pé dele', async () => {
      await make('antes\n> [!vazio|pardo]- 13/Dez/2026\n> linha 1\n> linha 2\n\nfora');
      cursor(0);
      const topo = view.dom.querySelector<HTMLElement>(':scope > .vis-cartao-topo')!;
      expect(topo.classList).toContain('vis-dobrado');
      const seta = topo.querySelector<HTMLElement>('.vis-cartao-seta')!;
      seta.click();
      await new Promise((r) => requestAnimationFrame(r));
      expect(topo.classList).not.toContain('vis-dobrado');
      expect(topo.classList).toContain('vis-cartao-ativo');
      medeLugarNoPe(view);
      const controles = topo.querySelector<HTMLElement>('.vis-cartao-controles')!;
      const ultima = view.dom.querySelectorAll<HTMLElement>(':scope > .vis-no-cartao');
      const pe = ultima[ultima.length - 1].getBoundingClientRect();
      expect(controles.getBoundingClientRect().top).withContext('barra de controles abaixo da última linha do card').toBeGreaterThanOrEqual(pe.bottom);
    });

    it('com uma tabela ou widget ativo dentro do card, as opções do card somem para não atrapalhar', async () => {
      await make('> [!vazio]- Vocabulário\n> | A | B |\n> | --- | --- |\n> | 1 | 2 |\n> texto');
      view.focus();
      const lugar = () => view.dom.querySelector<HTMLElement>(':scope > .vis-cartao-topo > .vis-lugar-pe')!;
      // cursor no texto normal do card: opções do card aparecem
      cursor(2);
      expect(getComputedStyle(lugar()).display).withContext('no texto do card').toBe('block');
      // cursor dentro da tabela do card: opções do card somem (só ficam as da tabela)
      let posCelula = -1;
      view.state.doc.descendants((n, pos) => {
        if (posCelula < 0 && n.type.name === 'celula') posCelula = pos + 1;
      });
      expect(posCelula).toBeGreaterThan(0);
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, posCelula)));
      expect(view.dom.querySelector('.vis-tabela-ativa')).not.toBeNull();
      expect(getComputedStyle(lugar()).display).withContext('na tabela dentro do card').toBe('none');
    });
  });
});
