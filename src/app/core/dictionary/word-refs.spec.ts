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
