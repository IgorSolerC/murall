import { noteSkeleton } from './note-skeleton';

describe('as linhas mudas de uma anotação (core/note-skeleton.ts)', () => {
  const of = (title: string, text?: string) => noteSkeleton({}, title, text);

  it('sem texto, só o título', () => {
    expect(of('Compras').lines).toEqual([]);
    expect(of('Compras', '').lines).toEqual([]);
    expect(of('Compras', ' \n\n ').lines).toEqual([]);
  });

  it('o título curto é mais curto que o comprido, que não passa da folha', () => {
    expect(of('Oi').title).toBe(30);
    expect(of('Compras').title).toBeLessThan(of('Compras do mês').title);
    expect(of('Um título bem comprido que não cabe na folha').title).toBe(100);
  });

  it('as linhas seguem o texto: cada item de lista é uma, e as larguras são as dele', () => {
    const lista = of('Compras', '- pão\n- leite integral\n- café').lines;
    expect(lista.length).toBe(3);
    expect(lista[1]).toBeGreaterThan(lista[0]);
    expect(lista[1]).toBeGreaterThan(lista[2]);
  });

  it('o parágrafo quebra palavra por palavra, em no máximo três linhas', () => {
    const p = of('Nota', 'Hoje choveu o dia inteiro e eu fiquei em casa lendo o livro que ganhei de presente no Natal.').lines;
    expect(p.length).toBe(3);
    expect(p.every((w) => w > 50 && w <= 100)).toBeTrue();
    expect(of('Nota', 'Uma frase só.').lines.length).toBe(1);
  });

  it('textos diferentes dão linhas diferentes; as marcas do markdown não contam', () => {
    expect(of('Nota', 'Ligar para o dentista\nPagar a luz').lines).not.toEqual(of('Nota', 'Pagar a luz\nLigar para o dentista').lines);
    expect(of('Nota', '**Pagar** a _luz_').lines).toEqual(of('Nota', 'Pagar a luz').lines);
  });

  it('a palavra maior que a linha e o texto enorme não travam', () => {
    expect(of('Nota', 'x'.repeat(500)).lines).toEqual([100, 100, 100]);
    expect(of('Nota', '日本語'.repeat(20)).lines).toEqual([100, 100, 100]);
    expect(of('Nota', 'uma linha\n'.repeat(50_000)).lines.length).toBe(3);
  });
});
