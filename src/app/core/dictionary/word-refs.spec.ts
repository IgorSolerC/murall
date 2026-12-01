import {
  PALAVRAS_MAX,
  escrevePalavra,
  escrevePalavras,
  escreveTreino,
  lePalavra,
  lePalavras,
  leTreino,
  treinoPadrao,
} from '../../../../contrato/api-v1/widgets-dicionario';
import { refOfWord, resolveRefs, wordOfRef } from './word-refs';
import { dictionaryWords } from './words';
import { parseWidgetLine } from '../widgets';

import { LINHAS_DO_DICIONARIO } from '../../../../contrato/dicionario/palavras';
import { acharPalavra, buscarNoDicionario, montarWidget } from '../../../../contrato/api-v1/dicionario';

const words = dictionaryWords().words;
const find = (t: string) => wordOfRef(words, lePalavras(t)[0])?.text ?? null;

describe('widgets do Dicionário: as palavras escritas', () => {
  it('o texto com o id, só o texto, separados por vírgula (a japonesa também), sem repetir', () => {
    expect(lePalavras('来る#JP0034, 行く、食べる ; 来る#JP0034, 行く')).toEqual([
      { texto: '来る', id: 'JP0034' },
      { texto: '行く', id: null },
      { texto: '食べる', id: null },
    ]);
    expect(lePalavras(' , ,')).toEqual([]);
    expect(lePalavras('#JP0034')).toEqual([{ texto: '', id: 'JP0034' }]);
    expect(escrevePalavras(lePalavras('来る#JP0034,行く'))).toBe('来る#JP0034, 行く');
    // o que quebraria a marca ou a lista não passa
    expect(escrevePalavras([{ texto: 'a, b|c}} #d', id: null }])).toBe('a b c d');
  });

  it('acha pelo id, pela escrita, pela leitura e pelo romaji; o id ganha, e o que não existe fica de fora', () => {
    const kuru = words.find((w) => w.text === '来る')!;
    expect(find(`outra coisa#${kuru.id}`)).toBe('来る');
    expect(find('来る')).toBe('来る');
    expect(find('くる')).toBe('来る');
    expect(find('kuru')).toBe('来る');
    // o id que sumiu: vale o texto
    expect(find('来る#JP9999')).toBe('来る');
    expect(find('xyzzy')).toBeNull();
    expect(resolveRefs(words, lePalavras('来る, xyzzy, くる, 行く'))).toEqual({ found: [kuru, words.find((w) => w.text === '行く')!], lost: [{ texto: 'xyzzy', id: null }] });
  });

  it('a escrita inteira ganha da escrita sem o 〜, e toda palavra do dicionário escrita se acha de volta', () => {
    expect(find('〜人')).toBe('〜人');
    for (const w of words) {
      const back = lePalavras(escrevePalavras([refOfWord(w)]));
      expect(wordOfRef(words, back[0])?.id).withContext(w.text).toBe(w.id);
    }
  });
});

describe('o dicionário da API das AIs', () => {
  it('é o mesmo do site (senão: node scripts/dicionario-api.mjs)', () => {
    expect(LINHAS_DO_DICIONARIO.map((l) => [...l])).toEqual(
      [...words].sort((a, b) => a.order - b.order).map((w) => [w.id, w.text, w.reading, w.romaji, w.meaning, w.jlpt, w.wordClass, w.theme, String(w.importance), w.use, w.learnedOn ?? '']),
    );
  });

  it('acha cada palavra como o site acha', () => {
    for (const t of ['来る', 'くる', 'kuru', '行く#JP9999', 'テレビ', 'terebi', '〜人', '人', 'xyzzy', 'JP0242', 'JP9999', ...words.slice(0, 300).flatMap((w) => [w.text, w.reading, w.romaji])]) {
      const [ref] = lePalavras(t);
      expect(ref ? (acharPalavra(ref)?.id ?? null) : null).withContext(t).toBe(ref ? (wordOfRef(words, ref)?.id ?? null) : null);
    }
  });

  it('a linha montada se lê no site como foi pedida', () => {
    const r = montarWidget({ tipo: 'treino', titulo: 'Escrita | do dia', treinar: ['escrever', 'jp-pt'], palavras: ['来る', 'iku', 'xyzzy', '〜ます'], dicas: ['som'], mostrar: ['falado'], quantas: 5, ordem: 'lista', jeito: 'ema' });
    if (!r.ok) throw new Error(r.erro);
    expect(r.valor.nao_achadas).toEqual(['xyzzy']);
    expect(r.valor.nao_se_treinam).toEqual(['〜ます']);
    const w = parseWidgetLine(r.valor.linha)!;
    expect(w.name).toBe('treino');
    const t = leTreino(w.args);
    expect(resolveRefs(words, t.palavras).found.map((x) => x.text)).toEqual(['来る', '行く']);
    expect([t.titulo, t.treinar, t.dicas, t.mostrar, t.quantas, t.ordem, t.jeito]).toEqual(['Escrita | do dia', ['escrever', 'jp-pt'], ['som'], ['falado'], 5, 'lista', 'ema']);
    const p = montarWidget({ tipo: 'palavra', palavras: ['くる', 'JP0242'], jeito: 'tracos', cobrir: 'japones', sem: ['romaji'] });
    if (!p.ok) throw new Error(p.erro);
    expect(p.valor.linha).toBe('{{palavra: 来る#JP0242 | traços | cobrir: japonês | sem: romaji}}');
  });

  it('o título que é uma palavra de tamanho ("Grande") não vira o tamanho do widget', () => {
    const r = montarWidget({ tipo: 'treino', titulo: 'Grande', palavras: ['来る'] });
    if (!r.ok) throw new Error(r.erro);
    expect(leTreino(parseWidgetLine(r.valor.linha)!.args).titulo).toBe('Grande');
  });

  it('a busca da API acha o que se procura', () => {
    const first = (q: string) => buscarNoDicionario({ q, limite: 5, depois: 0 }, null).palavras[0]?.palavra;
    expect(first('来る')).toBe('来る');
    expect(first('kuru')).toBe('来る');
    expect(first('くる')).toBe('来る');
    expect(first('televisão')).toBe('テレビ');
  });
});

describe('widget Palavra: a linha', () => {
  it('lê em qualquer ordem, sem acento, e escreve sempre na mesma ordem, sem o que é de sempre', () => {
    const p = lePalavra(['RESUMO', 'sem: exemplos, descricao, nada', 'cobrir: Tradução', '来る, 行く']);
    expect(p).toEqual({ palavras: [{ texto: '来る', id: null }, { texto: '行く', id: null }], jeito: 'resumo', cobrir: 'traducao', sem: ['frases', 'descricao'] });
    expect(escrevePalavra(p)).toEqual(['来る, 行く', 'resumo', 'cobrir: tradução', 'sem: frases, descrição']);
    expect(escrevePalavra(lePalavra(['来る']))).toEqual(['来る']);
    expect(escrevePalavra(lePalavra(['lista']))).toBeNull();
    // a segunda de cada uma não vale
    expect(lePalavra(['来る', '行く', 'lista', 'resumo'])).toEqual({ palavras: [{ texto: '来る', id: null }], jeito: 'lista', cobrir: 'nada', sem: [] });
  });

  it('o teto de palavras de um widget', () => {
    const many = words.slice(0, PALAVRAS_MAX + 20).map(refOfWord);
    expect(lePalavra([escrevePalavras(many)]).palavras.length).toBe(PALAVRAS_MAX);
  });
});

describe('widget Treino: a linha', () => {
  it('as partes com nome em qualquer ordem; a primeira sem nome é o título', () => {
    const t = leTreino(['Escrita do dia', 'ema', 'quantas: 12', 'treinar: jp-pt, escrita', 'palavras: 来る#JP0034, 行く', 'dica: som e romaji', 'ordem: lista']);
    expect(t).toEqual({
      ...treinoPadrao(),
      titulo: 'Escrita do dia',
      treinar: ['escrever', 'jp-pt'],
      palavras: [
        { texto: '来る', id: 'JP0034' },
        { texto: '行く', id: null },
      ],
      dicas: ['som', 'romaji'],
      quantas: 12,
      ordem: 'lista',
      jeito: 'ema',
    });
    expect(escreveTreino(t)).toEqual(['Escrita do dia', 'treinar: escrever, jp-pt', 'palavras: 来る#JP0034, 行く', 'dicas: som, romaji', 'quantas: 12', 'ordem: lista', 'ema']);
  });

  it('com o de onde, vão os filtros de escrita; com palavras escolhidas, não', () => {
    const t = leTreino(['de: aprendidas', 'escrita: com kanji, sem katakana', 'treinar: pt-jp']);
    expect(t.de).toBe('aprendidas');
    expect(t.escrita).toEqual({ kanji: 'precisa', hiragana: 'tanto', katakana: 'sem' });
    expect(escreveTreino(t)).toEqual(['treinar: pt-jp', 'de: aprendidas', 'escrita: com kanji, sem katakana']);
    expect(escreveTreino({ ...t, palavras: [{ texto: '来る', id: null }] })).toEqual(['treinar: pt-jp', 'palavras: 来る']);
  });

  it('o que não muda nada não se escreve: a dica sem o Escrever, o mostrar sem o Japonês → português, a ordem sem lista', () => {
    const base = { ...treinoPadrao(), palavras: [{ texto: '来る', id: null }] };
    expect(escreveTreino({ ...base, treinar: ['pt-jp'], dicas: ['som'], mostrar: ['falado'] })).toEqual(['treinar: pt-jp', 'palavras: 来る']);
    expect(escreveTreino({ ...base, treinar: ['jp-pt'], mostrar: ['falado'] })).toEqual(['treinar: jp-pt', 'palavras: 来る', 'mostrar: falado']);
    expect(escreveTreino({ ...base, palavras: [], de: 'todas', ordem: 'lista' })).toEqual(['treinar: escrever', 'de: todas']);
    // a lista só existe na folha
    expect(escreveTreino({ ...base, lista: 'aberta' })).toEqual(['treinar: escrever', 'palavras: 来る', 'lista: aberta']);
    expect(escreveTreino({ ...base, lista: 'aberta', jeito: 'faixa' })).toEqual(['treinar: escrever', 'palavras: 来る', 'faixa']);
  });

  it('o título que se leria como outra coisa vai com o nome dele, e volta igual', () => {
    for (const titulo of ['Ema', 'Dicas: verbos', 'Lista: mercado', 'N5 | verbos', 'Treino comum']) {
      const t = { ...treinoPadrao(), titulo, palavras: [{ texto: '来る', id: null }] };
      expect(leTreino(escreveTreino(t)!).titulo).withContext(titulo).toBe(titulo);
    }
  });

  it('sem palavras e sem o de onde, não se escreve; o que não serve volta ao de sempre', () => {
    expect(escreveTreino(treinoPadrao())).toBeNull();
    expect(leTreino([])).toEqual(treinoPadrao());
    const t = leTreino(['treinar: voar', 'quantas: muitas', 'de: marte', 'dicas: nenhuma', 'mostrar: x', 'lista: y', 'ordem: z']);
    expect(t).toEqual(treinoPadrao());
    expect(leTreino(['quantas: 99999']).quantas).toBeLessThanOrEqual(500);
    // a repetida não vale
    expect(leTreino(['de: todas', 'de: favoritas']).de).toBe('todas');
  });
});
