import { Questao, guardaTexto, leQuestao, leTexto, linhaDaQuestao, montarQuestao, problemaDaQuestao, questaoDita } from '../../../contrato/api-v1/widget-questao';
import { copyText, parseRich, plainText } from './rich-text';
import { parseWidgetLine, widgetDef, widgetLine, widgetSized, widgetSpoken } from './widgets';

/** A linha como o texto a guarda e de volta, pelo caminho do site (o registro e a marca). */
function idaEVolta(q: Questao): Questao {
  const def = widgetDef('questao')!;
  const args = def.write({ question: JSON.stringify(q) })!;
  const w = parseWidgetLine(widgetLine('questao', args))!;
  return JSON.parse(def.read(w.args)['question']!) as Questao;
}

const BRASIL: Questao = {
  pergunta: 'Qual é a **capital** do Brasil?',
  modo: 'uma',
  alternativas: [
    { texto: 'São Paulo', certa: false, porque: 'A maior cidade, mas não a capital.' },
    { texto: 'Brasília', certa: true, porque: 'Capital desde 1960.' },
    { texto: 'Salvador', certa: false, porque: '' },
  ],
};

describe('widget Questão: a linha', () => {
  it('passou de doze, a 13ª sai, e o por quê dela não vai parar na 12ª', () => {
    const args = ['P?', ...Array.from({ length: 13 }, (_, i) => `${i ? 'errada' : 'certa'}: ${i + 1}`), 'por quê: da 13ª'];
    const q = leQuestao(args);
    expect(q.alternativas.length).toBe(12);
    expect(q.alternativas.every((a) => !a.porque)).toBeTrue();
  });

  it('lê a pergunta, o modo, as alternativas e o por quê de cada uma', () => {
    const w = parseWidgetLine('{{questao: Qual é a capital? | certa: Brasília | por quê: Desde 1960. | errada: São Paulo}}')!;
    expect(w.name).toBe('questao');
    const q = leQuestao(w.args);
    expect(q.pergunta).toBe('Qual é a capital?');
    expect(q.modo).toBe('uma');
    expect(q.alternativas).toEqual([
      { texto: 'Brasília', certa: true, porque: 'Desde 1960.' },
      { texto: 'São Paulo', certa: false, porque: '' },
    ]);
  });

  it('é tolerante: sem acento, outros nomes, em qualquer ordem', () => {
    const q = leQuestao(['Verdadeiro ou falso', 'correta: 2', 'explicação: É par.', 'incorreta: 9', 'Quais são primos?', 'v: 13']);
    expect(q.modo).toBe('varias');
    expect(q.pergunta).toBe('Quais são primos?');
    expect(q.alternativas.map((a) => [a.texto, a.certa, a.porque])).toEqual([
      ['2', true, 'É par.'],
      ['9', false, ''],
      ['13', true, ''],
    ]);
  });

  it('com uma certa, só a primeira certa vale', () => {
    const q = leQuestao(['P?', 'certa: a', 'certa: b']);
    expect(q.alternativas.map((a) => a.certa)).toEqual([true, false]);
  });

  it('o por quê antes de qualquer alternativa, e o que não se entende, ficam de fora', () => {
    const q = leQuestao(['por quê: solto', 'P?', 'qualquer: coisa', 'certa: a']);
    expect(q.pergunta).toBe('P?');
    expect(q.alternativas).toEqual([{ texto: 'a', certa: true, porque: '' }]);
  });

  it('vai e volta sem mudar nada, com markdown, quebras, recuos, barras, "|" e "}}"', () => {
    const q: Questao = {
      pergunta: 'Leia o código:\n```js\nif (a || b) {\n    return {x: {y: 1}};\n}\n```\nO que **acontece**? C:\\pasta\\novo',
      modo: 'varias',
      alternativas: [
        { texto: 'Devolve `{x: {y: 1}}`', certa: true, porque: 'Linha 1\nLinha 2' },
        { texto: '  Erro  de  sintaxe', certa: false, porque: 'Não: a | b é válido.' },
      ],
    };
    const volta = idaEVolta(q);
    expect(volta.pergunta).toBe(q.pergunta);
    expect(volta.modo).toBe('varias');
    expect(volta.alternativas[0]).toEqual(q.alternativas[0]);
    // (as pontas de cada parte saem, como em todo widget)
    expect(volta.alternativas[1]).toEqual({ texto: 'Erro  de  sintaxe', certa: false, porque: 'Não: a | b é válido.' });
  });

  it('a linha escrita é uma linha só, e o "}}" do texto não fecha a marca', () => {
    const line = linhaDaQuestao({ ...BRASIL, pergunta: 'a\nb }} c' })!;
    expect(line).not.toContain('\n');
    expect(parseWidgetLine(line)).not.toBeNull();
    expect(leQuestao(parseWidgetLine(line)!.args).pergunta).toBe('a\nb }} c');
  });

  it('guardar e ler o texto: só \\n, \\t, \\\\, "\\ " e "\\}" mudam; outra barra fica', () => {
    for (const t of ['a\\b', '\\n literal', 'x   y', ' começa', '}}', '\ttab']) expect(leTexto(guardaTexto(t))).toBe(t);
    expect(leTexto('uma\\nduas')).toBe('uma\nduas');
    expect(leTexto('C:\\Users')).toBe('C:\\Users');
  });

  it('a pergunta que se leria como outra coisa vai com o nome dela', () => {
    for (const p of ['Várias', 'Certa: qual?', 'Grande']) expect(idaEVolta({ ...BRASIL, pergunta: p }).pergunta).toBe(p);
  });

  it('não sai sem pergunta, com menos de duas alternativas ou sem a certa (com uma certa)', () => {
    expect(problemaDaQuestao({ ...BRASIL, pergunta: '  ' })).toContain('pergunta');
    expect(problemaDaQuestao({ ...BRASIL, alternativas: [BRASIL.alternativas[1]!, { texto: ' ', certa: false, porque: '' }] })).toContain('duas');
    expect(problemaDaQuestao({ ...BRASIL, alternativas: BRASIL.alternativas.map((a) => ({ ...a, certa: false })) })).toContain('certa');
    expect(problemaDaQuestao({ ...BRASIL, modo: 'varias', alternativas: BRASIL.alternativas.map((a) => ({ ...a, certa: false })) })).toBeNull();
    expect(widgetDef('questao')!.write({ question: JSON.stringify({ ...BRASIL, pergunta: '' }) })).toBeNull();
  });

  it('no texto, é um widget sem tamanho; a busca lê tudo; a cópia diz as alternativas e a resposta', () => {
    const line = linhaDaQuestao(BRASIL)!;
    expect(parseRich(line)[0]!.kind).toBe('widget');
    expect(widgetSized('questao', parseWidgetLine(line)!.args)).toBeFalse();
    expect(plainText(line)).toContain('Brasília');
    expect(plainText(line)).toContain('Capital desde 1960.');
    expect(copyText(line, { now: 0 })).toBe('{questao: Qual é a **capital** do Brasil? · A) São Paulo B) Brasília C) Salvador · Resposta: B}');
    expect(questaoDita(BRASIL)).toContain('Resposta: B');
    expect(widgetSpoken('questao', parseWidgetLine(line)!.args)).toBe('Questão, 3 alternativas · uma certa · resposta: B');
  });
});

describe('widget Questão: montar_questao (a AI)', () => {
  const pedido = { pergunta: 'Qual é a capital?', alternativas: [{ texto: 'Brasília', certa: true, explicacao: 'Desde 1960.' }, { texto: 'São Paulo', certa: false }] };

  it('devolve a linha pronta, que o site lê igual', () => {
    const r = montarQuestao(pedido);
    if (!r.ok) fail(r.erro);
    else {
      expect(r.valor.certas).toBe('A');
      const q = leQuestao(parseWidgetLine(r.valor.linha)!.args);
      expect(q.alternativas[0]).toEqual({ texto: 'Brasília', certa: true, porque: 'Desde 1960.' });
    }
  });

  it('recusa duas certas com tipo uma, nenhuma certa, e menos de duas alternativas', () => {
    const duas = montarQuestao({ ...pedido, alternativas: pedido.alternativas.map((a) => ({ ...a, certa: true })) });
    expect(duas.ok ? '' : duas.erro).toContain('varias');
    const nenhuma = montarQuestao({ ...pedido, alternativas: pedido.alternativas.map((a) => ({ ...a, certa: false })) });
    expect(nenhuma.ok).toBeFalse();
    expect(montarQuestao({ ...pedido, alternativas: [pedido.alternativas[0]] }).ok).toBeFalse();
    expect(montarQuestao({ ...pedido, tipo: 'varias', alternativas: pedido.alternativas.map((a) => ({ ...a, certa: true })) }).ok).toBeTrue();
  });
});
