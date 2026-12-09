import { nomeEmDois, ondeSeEsta, sumarioDe, topicosDe } from './leitura-topicos';

describe('A capa e os tópicos da leitura (leitura-topicos)', () => {
  it('o nome em dois andares só quando os dois-pontos vêm cedo e sobra um subtítulo de verdade', () => {
    expect(nomeEmDois('Conversa 38: Sufixo de coisa, Sufixo de loja')).toEqual({ nome: 'Conversa 38', sub: 'Sufixo de coisa, Sufixo de loja' });
    expect(nomeEmDois('Hora: 10h')).toEqual({ nome: 'Hora: 10h', sub: null });
    expect(nomeEmDois(': começa com dois-pontos')).toEqual({ nome: ': começa com dois-pontos', sub: null });
    expect(nomeEmDois('Uma lista de coisas para lembrar: pão e leite').sub).toBeNull();
    expect(nomeEmDois('Mercado')).toEqual({ nome: 'Mercado', sub: null });
    // o hífen do subtítulo não quebra a linha
    expect(nomeEmDois('Verbos: Tornar-se e mais')).toEqual({ nome: 'Verbos', sub: 'Tornar‑se e mais' });
  });

  it('os tópicos são os títulos do texto, fora dos cards e das peças coladas', () => {
    const text = document.createElement('div');
    text.innerHTML = `<app-rich-text>
      <h1 class="titulo t1">Um</h1>
      <div class="cartao"><h2 class="titulo t2">No card</h2></div>
      <h3 class="titulo t3">Três</h3>
      <p class="titulo t4">Quatro</p>
    </app-rich-text>`;
    expect(topicosDe(text).map((t) => t.textContent)).toEqual(['Um', 'Três']);
  });

  it('no Visual que está no lugar do texto (o Editar da anotação aberta), os tópicos são as linhas de título, fora das de um card', () => {
    const text = document.createElement('div');
    text.innerHTML = `<app-rich-editor><div class="ProseMirror">
      <div class="linha paragrafo">Antes</div>
      <div class="linha titulo t1">Um</div>
      <div class="linha titulo t2 vis-no-cartao">No card</div>
      <div class="linha titulo t2">Dois</div>
    </div></app-rich-editor>`;
    expect(topicosDe(text).map((t) => t.textContent)).toEqual(['Um', 'Dois']);
    expect(sumarioDe(text).map((t) => [t.nome, t.nivel])).toEqual([
      ['Início', 0],
      ['Um', 0],
      ['Dois', 1],
    ]);
  });

  it('o sumário: "Início" só com texto antes do primeiro título, e os níveis contados do maior que há', () => {
    const text = document.createElement('div');
    text.innerHTML = `<app-rich-text>
      <p class="linha">Antes</p>
      <div class="titulo t2">Dois</div>
      <div class="titulo t3">Três</div>
    </app-rich-text>`;
    expect(sumarioDe(text).map((t) => [t.nome, t.nivel, !!t.el])).toEqual([
      ['Início', 0, false],
      ['Dois', 0, true],
      ['Três', 1, true],
    ]);
    text.querySelector('p')!.remove();
    expect(sumarioDe(text).map((t) => t.nome)).toEqual(['Dois', 'Três']);
    text.innerHTML = '<app-rich-text><p>Sem títulos</p></app-rich-text>';
    expect(sumarioDe(text)).toEqual([]);
  });

  it('onde se está: o último que passou da linha de leitura (um terço, até 220px), e a faixa dos que estão na tela', () => {
    const caixa = { top: 0, bottom: 900, height: 900 };
    // a linha de leitura fica a 220px (um terço de 900 passaria disso)
    expect(ondeSeEsta([-Infinity, 100, 250, 1200], caixa, false)).toEqual({ aqui: 1, naTela: [0, 2] });
    // nada passou ainda: o primeiro
    expect(ondeSeEsta([400, 800], caixa, false)).toEqual({ aqui: 0, naTela: [0, 1] });
    // a que já saiu por cima não conta como na tela
    expect(ondeSeEsta([-900, -500, 600, 700], caixa, true)).toEqual({ aqui: 1, naTela: [1, 3] });
  });
});
