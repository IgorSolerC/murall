import { columnKind, columnOrder } from './table-sort';

describe('a ordem de uma coluna da tabela (core/table-sort.ts)', () => {
  const asc = (...cells: string[]) => columnOrder(cells, 'asc').map((i) => cells[i]);
  const desc = (...cells: string[]) => columnOrder(cells, 'desc').map((i) => cells[i]);

  it('números como números, não como letras', () => {
    expect(asc('10', '9', '100', '1')).toEqual(['1', '9', '10', '100']);
    expect(desc('10', '9', '100', '1')).toEqual(['100', '10', '9', '1']);
    expect(asc('-3', '2', '−10', '+1')).toEqual(['−10', '-3', '+1', '2']);
    expect(columnKind(['10', '9'])).toBe('number');
  });

  it('a porcentagem vale o número dela', () => {
    expect(asc('94%', '87%', '100%', '89%', '9%')).toEqual(['9%', '87%', '89%', '94%', '100%']);
    expect(desc('94 %', '87%', '100%')).toEqual(['100%', '94 %', '87%']);
    expect(asc('12,5%', '12,25%', '2%')).toEqual(['2%', '12,25%', '12,5%']);
  });

  it('a moeda, a unidade e o ordinal não atrapalham', () => {
    expect(asc('R$ 1.200,50', 'R$ 90', 'R$ 1.200')).toEqual(['R$ 90', 'R$ 1.200', 'R$ 1.200,50']);
    expect(asc('18 €', '9 €', '100 €')).toEqual(['9 €', '18 €', '100 €']);
    expect(asc('-R$ 5', 'R$ 3', 'R$ -10')).toEqual(['R$ -10', '-R$ 5', 'R$ 3']);
    expect(asc('40 horas', '9 horas', '100 horas')).toEqual(['9 horas', '40 horas', '100 horas']);
    expect(asc('10º', '2º', '1º')).toEqual(['1º', '2º', '10º']);
    expect(asc('2 mil', '900', '1,5 mi')).toEqual(['900', '2 mil', '1,5 mi']);
    expect(asc('１０', '９')).toEqual(['９', '１０']);
  });

  it('unidades da mesma família se convertem; com uma sem unidade no meio, vale o número', () => {
    expect(asc('1 GB', '500 MB', '20 KB')).toEqual(['20 KB', '500 MB', '1 GB']);
    expect(asc('2 h', '90 min', '1 dia')).toEqual(['90 min', '2 h', '1 dia']);
    expect(asc('40 h', '22', '61 h')).toEqual(['22', '40 h', '61 h']);
  });

  it('o ponto e a vírgula: à brasileira, e pela coluna quando ela não deixa dúvida', () => {
    expect(asc('1.234', '999', '12.000')).toEqual(['999', '1.234', '12.000']);
    expect(asc('9.5', '9.125', '10')).toEqual(['9.125', '9.5', '10']);
    expect(asc('1,234.50', '999', '1,100')).toEqual(['999', '1,100', '1,234.50']);
    expect(asc('1 234', '900', '1 100')).toEqual(['900', '1 100', '1 234']);
    expect(asc('0.125', '0.5', '0.25')).toEqual(['0.125', '0.25', '0.5']);
    // a versão tem pontos demais: é texto, com os números dela na ordem
    expect(asc('1.10.0', '1.2.0', '1.9.3')).toEqual(['1.2.0', '1.9.3', '1.10.0']);
  });

  it('o que não é número no meio da coluna entra como texto, depois dos números', () => {
    expect(asc('94%', 'pendente', '87%', 'a ver', '100%')).toEqual(['87%', '94%', '100%', 'a ver', 'pendente']);
    expect(desc('94%', 'pendente', '87%', 'a ver', '100%')).toEqual(['pendente', 'a ver', '100%', '94%', '87%']);
    expect(columnKind(['94%', 'pendente', '87%'])).toBe('number');
  });

  it('as vazias ficam no fim nos dois sentidos', () => {
    expect(asc('', '3', '—', '1', 'n/d')).toEqual(['1', '3', '', '—', 'n/d']);
    expect(desc('', '3', '—', '1', 'n/d')).toEqual(['3', '1', '', '—', 'n/d']);
    expect(desc('b', '', 'a')).toEqual(['b', 'a', '']);
  });

  it('texto na ordem do português, com os números de dentro dele contados', () => {
    expect(asc('Uva', 'água', 'Banana', 'abacate')).toEqual(['abacate', 'água', 'Banana', 'Uva']);
    expect(asc('Fase 10', 'Fase 2', 'Fase 1')).toEqual(['Fase 1', 'Fase 2', 'Fase 10']);
    expect(asc('16 de 17', '13 de 15', '8 de 9', '17 de 17')).toEqual(['8 de 9', '13 de 15', '16 de 17', '17 de 17']);
    expect(asc('を', 'か', 'で')).toEqual(['か', 'で', 'を']);
    // os títulos que são números não puxam a coluna de títulos para fora da ordem deles
    expect(asc('Duna', '1984', '2001: Uma odisseia', '12 homens e uma sentença', 'Alien')).toEqual(['12 homens e uma sentença', '1984', '2001: Uma odisseia', 'Alien', 'Duna']);
    expect(columnKind(['Duna', 'Alien'])).toBe('text');
  });

  it('datas do mais antigo ao mais recente', () => {
    expect(asc('02/01/2026', '15/12/2025', '01/02/2026')).toEqual(['15/12/2025', '02/01/2026', '01/02/2026']);
    expect(asc('24/12', '02/03', '10/01')).toEqual(['10/01', '02/03', '24/12']);
    expect(asc('2026-10-02', '2025-12-31')).toEqual(['2025-12-31', '2026-10-02']);
    expect(asc('24 de out de 2026', '3 de março de 2026', '1º de jan. de 2027')).toEqual(['3 de março de 2026', '24 de out de 2026', '1º de jan. de 2027']);
    expect(asc('dez/25', 'mar/26', 'jan/26')).toEqual(['dez/25', 'jan/26', 'mar/26']);
    expect(asc('Abril', 'Janeiro', 'Março')).toEqual(['Janeiro', 'Março', 'Abril']);
    expect(asc('02/01/2026 9:00', '02/01/2026 10h30', '02/01/2026')).toEqual(['02/01/2026', '02/01/2026 9:00', '02/01/2026 10h30']);
    expect(columnKind(['24/10/2026', '01/02/2026'])).toBe('date');
  });

  it('os dias da semana, da segunda ao domingo', () => {
    expect(asc('Dom', 'Qua', 'Seg', 'Sáb', 'Ter')).toEqual(['Seg', 'Ter', 'Qua', 'Sáb', 'Dom']);
    expect(asc('sexta-feira', 'segunda-feira')).toEqual(['segunda-feira', 'sexta-feira']);
  });

  it('durações e notas', () => {
    expect(asc('1h30', '45min', '2h', '1h 5min')).toEqual(['45min', '1h 5min', '1h30', '2h']);
    expect(asc('1:30', '10:00', '9:45')).toEqual(['1:30', '9:45', '10:00']);
    expect(asc('1:02:10', '3:45', '59:00')).toEqual(['3:45', '59:00', '1:02:10']);
    expect(asc('10/10', '8/10', '9,5/10')).toEqual(['8/10', '9,5/10', '10/10']);
    expect(asc('16/17', '13/15', '8/9')).toEqual(['13/15', '8/9', '16/17']);
  });

  it('as iguais ficam na ordem escrita, nos dois sentidos; coluna vazia não quebra', () => {
    expect(columnOrder(['100%', '94%', '100%'], 'desc')).toEqual([0, 2, 1]);
    expect(columnOrder(['b', 'a', 'B'], 'desc')).toEqual([0, 2, 1]);
    expect(columnOrder(['', ''], 'asc')).toEqual([0, 1]);
    expect(columnOrder([], 'asc')).toEqual([]);
  });
});
