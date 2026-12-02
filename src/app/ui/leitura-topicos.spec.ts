import { nomeEmDois, topicoNaLinha, topicosDe } from './leitura-topicos';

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

  it('o tópico em que se está é o último que passou da linha de leitura', () => {
    const at = (top: number) => ({ getBoundingClientRect: () => ({ top }) }) as HTMLElement;
    const ts = [at(-300), at(-20), at(400)];
    expect(topicoNaLinha(ts, 100)).toBe(ts[1]);
    expect(topicoNaLinha(ts, -400)).toBeNull();
    expect(topicoNaLinha(ts, 500)).toBe(ts[2]);
  });
});
