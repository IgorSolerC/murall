import { ADJ_FORMS, ADJ_TABLE, AdjFormId } from './adjective-conjugation';
import { FORMS, FORM_BY_ID, conjugate, conjugatedKeys, formCount, formOf, isConjugable, kindNoun, kindSaid, tableOf } from './conjugation';
import { Word, lookupWords, searchedForm } from './dictionary';
import { dictionaryWords } from './words';

function adj(text: string, reading: string, wordClass: 'adjetivo-i' | 'adjetivo-na'): Word {
  return {
    order: 1,
    id: `A-${text}`,
    text,
    reading,
    romaji: '',
    meaning: '',
    importance: 5,
    frequency: 3,
    use: 'Médio',
    jlpt: 'N5',
    registers: ['neutro'],
    wordClass,
    theme: 'qualidade',
    script: 'kanji+kana',
    verbGroup: null,
    rank: null,
    composition: '',
    notes: '',
    examples: [],
    origin: '',
    learnedOn: null,
  };
}
const i = (text: string, reading = text) => adj(text, reading, 'adjetivo-i');
const na = (text: string, reading = text) => adj(text, reading, 'adjetivo-na');

/** As formas de um adjetivo, em escrita, na ordem da tabela ('—' onde não se usa). */
function texts(w: Word): string[] {
  return [...conjugate(w)!.values()].map((f) => f?.text ?? '—');
}
const form = (w: Word, id: AdjFormId) => conjugate(w)!.get(id)?.text;

/** As conjugações dos adjetivos (PLANO-CONJUGACOES.md, 8): as formas de 高い e de 静か, pela mesma folha dos verbos. */
describe('Conjugações dos adjetivos do Dicionário Japonês', () => {
  it('o adjetivo-i: 高い inteiro, na ordem da tabela', () => {
    expect(texts(i('高い', 'たかい'))).toEqual([
      '高い', '高いです', '高くない', '高くないです', '高くありません', '高かった', '高かったです', '高くなかった', '高くなかったです', '高くありませんでした',
      '高くて', '高くなくて',
      '高い', '高く', '高くなる', '高くする',
      '高いだろう', '高いでしょう', '高そう', '高そうです', '高すぎる', '高すぎます',
      '高ければ', '高くなければ', '高かったら', '高くなかったら', '高いなら', '高くないなら',
    ]);
    // a leitura segue a escrita
    expect(conjugate(i('高い', 'たかい'))!.get('akunakatta')!.reading).toBe('たかくなかった');
  });

  it('o adjetivo-na: 静か inteiro, com だ, な, に e じゃない', () => {
    expect(texts(na('静か', 'しずか'))).toEqual([
      '静かだ', '静かです', '静かじゃない', '静かじゃないです', '静かではありません', '静かだった', '静かでした', '静かじゃなかった', '静かじゃなかったです', '静かではありませんでした',
      '静かで', '静かじゃなくて',
      '静かな', '静かに', '静かになる', '静かにする',
      '静かだろう', '静かでしょう', '静かそう', '静かそうです', '静かすぎる', '静かすぎます',
      '静かであれば', '静かでなければ', '静かだったら', '静かじゃなかったら', '静かなら', '静かじゃないなら',
    ]);
  });

  it('いい conjuga pela よい (e as que terminam nela); 可愛い não', () => {
    const ii = i('いい');
    expect([form(ii, 'ai'), form(ii, 'akunai'), form(ii, 'akatta'), form(ii, 'aku'), form(ii, 'akute'), form(ii, 'akereba'), form(ii, 'akattara')]).toEqual(['いい', 'よくない', 'よかった', 'よく', 'よくて', 'よければ', 'よかったら']);
    expect([form(ii, 'aidesu'), form(ii, 'anara'), form(ii, 'asou'), form(ii, 'asugiru')]).toEqual(['いいです', 'いいなら', 'よさそう', 'よすぎる']);
    expect(form(i('かっこいい'), 'akunai')).toBe('かっこよくない');
    expect(conjugate(i('気持ちいい', 'きもちいい'))!.get('akatta')!.reading).toBe('きもちよかった');
    expect(form(i('可愛い', 'かわいい'), 'akunai')).toBe('可愛くない');
    expect(form(i('かわいい'), 'akatta')).toBe('かわいかった');
    expect(form(i('よい'), 'asou')).toBe('よさそう');
  });

  it('as exceções: ない sem negativa e com なさそう; 同じ e 本当 antes do substantivo; かわいそう não "parece"', () => {
    const nai = i('ない');
    expect(form(nai, 'akatta')).toBe('なかった');
    expect(form(nai, 'asou')).toBe('なさそう');
    expect(conjugate(nai)!.get('akunai')).toBeNull();
    expect(conjugate(nai)!.get('akunakatta')).toBeNull();
    // os que terminam em ない não são o ない
    expect(form(i('つまらない'), 'asou')).toBe('つまらなそう');
    expect(form(i('少ない', 'すくない'), 'akunai')).toBe('少なくない');
    expect(form(na('同じ', 'おなじ'), 'arentai')).toBe('同じ');
    expect(conjugate(na('同じ', 'おなじ'))!.get('asou')).toBeNull();
    expect(form(na('本当', 'ほんとう'), 'arentai')).toBe('本当の');
    expect(form(na('普通', 'ふつう'), 'arentai')).toBe('普通の');
    expect(conjugate(na('かわいそう'))!.get('asou')).toBeNull();
    expect(form(na('かわいそう'), 'arentai')).toBe('かわいそうな');
    // 可愛い não "parece": かわいそう é outra palavra (coitado), e a busca por ela não acha 可愛い
    expect(conjugate(i('可愛い', 'かわいい'))!.get('asou')).toBeNull();
    expect(formOf(i('可愛い', 'かわいい'), 'かわいそう')).toBeNull();
  });

  it('cada forma tem as etiquetas, o uso e um exemplo marcado, dos dois tipos; o exemplo marca a forma da regra', () => {
    expect(ADJ_FORMS.length).toBe(28);
    for (const f of ADJ_FORMS) {
      for (const [use, example] of [
        [f.use, f.example],
        [f.na.use, f.na.example],
      ] as const) {
        expect(use.length).withContext(f.id).toBeGreaterThan(15);
        expect(use).withContext(f.id).not.toMatch(/\bvocê\b/i);
        expect(example.ja).withContext(f.id).toMatch(/\[[^\]]+\]/);
        expect(example.pt).withContext(f.id).toBeTruthy();
      }
      expect(f.tags.split(' • ').length).withContext(f.id).toBeGreaterThanOrEqual(2);
    }
    // cada exemplo marca uma forma que a regra faz (com o adjetivo dele): a marcada é a forma, não um pedaço
    const all = dictionaryWords().words.filter((w) => w.wordClass === 'adjetivo-i' || w.wordClass === 'adjetivo-na');
    const made = new Set(all.flatMap((w) => [...conjugate(w)!.values()].flatMap((c) => (c ? [`${c.form.id}:${c.text}`] : []))));
    for (const f of ADJ_FORMS) {
      for (const [kind, ja] of [
        ['i', f.example.ja],
        ['na', f.na.example.ja],
      ] as const) {
        const marked = ja.match(/\[([^\]]+)\]/)![1];
        expect(made.has(`${f.id}:${marked}`)).withContext(`${f.id} (${kind}): ${marked}`).toBeTrue();
      }
    }
  });

  it('a tabela tem cada forma uma vez só, nos grupos dela, e os nomes não se repetem com os dos verbos', () => {
    const cells = ADJ_TABLE.flatMap((g) => g.rows.flatMap((r) => r.cells)).filter(Boolean);
    expect(cells.length).toBe(ADJ_FORMS.length);
    expect(new Set(cells).size).toBe(ADJ_FORMS.length);
    expect(ADJ_TABLE.map((g) => g.title)).toEqual(['Tempos básicos', 'Forma -te', 'Com substantivos e verbos', 'Formas modais', 'Condicionais']);
    for (const g of ADJ_TABLE) for (const r of g.rows) expect(r.cells.length).withContext(`${g.id} ${r.label}`).toBe(Math.max(1, g.cols.length));
    for (const g of ADJ_TABLE) for (const id of g.rows.flatMap((r) => r.cells)) if (id) expect(ADJ_FORMS.find((f) => f.id === id)!.group).toBe(g.id);
    expect(FORM_BY_ID.size).toBe(FORMS.length + ADJ_FORMS.length);
  });

  it('todos os adjetivos do dicionário conjugam, sem forma vazia e com a leitura em kana', () => {
    const all = dictionaryWords().words.filter((w) => w.wordClass === 'adjetivo-i' || w.wordClass === 'adjetivo-na');
    expect(all.length).toBeGreaterThanOrEqual(152);
    for (const w of all) {
      expect(isConjugable(w)).withContext(w.text).toBeTrue();
      for (const f of conjugate(w)!.values()) {
        if (!f) continue;
        expect(f.text).withContext(`${w.text} ${f.form.id}`).toBeTruthy();
        expect(f.reading).withContext(`${w.text} ${f.form.id}`).toMatch(/^[ぁ-ゖー]+$/);
      }
    }
  });

  it('a folha sabe o que é a palavra: a tabela, a conta e o nome', () => {
    const takai = i('高い', 'たかい');
    expect(tableOf(takai)).toBe(ADJ_TABLE);
    expect(formCount(takai)).toBe(28);
    expect(kindSaid(takai)).toBe('Adjetivo-i');
    expect(kindSaid(na('静か', 'しずか'))).toBe('Adjetivo-na');
    expect(kindNoun(takai)).toBe('adjetivo');
    // o uso e o exemplo do adjetivo-na são os dele
    expect(conjugate(na('静か', 'しずか'))!.get('arentai')!.form.use).toContain('ganha な');
    expect(conjugate(takai)!.get('arentai')!.form.use).toContain('fica como está');
  });

  it('a busca e a seleção acham o adjetivo pela forma; a própria palavra não é "achada como"', () => {
    const takai = i('高い', 'たかい');
    const shizuka = na('静か', 'しずか');
    expect(formOf(takai, '高くなかった')?.form.id).toBe('akunakatta');
    expect(formOf(takai, 'たかくなかった')?.form.id).toBe('akunakatta');
    expect(formOf(takai, '高い')).toBeNull();
    expect(formOf(shizuka, '静かだ')?.form.id).toBe('ai');
    expect(formOf(shizuka, '静かな')?.form.id).toBe('arentai');
    expect(formOf(shizuka, '静か')).toBeNull();
    expect(conjugatedKeys(takai)).not.toContain('たかい');
    expect(conjugatedKeys(takai)).toContain('たかくない');
    const { words, keys } = dictionaryWords();
    expect(searchedForm(words.find((w) => w.text === '高い')!, '高くない')?.text).toBe('高くない');
    expect(lookupWords(words, keys, '綺麗じゃなかった。').map((w) => w.text)).toContain('綺麗');
  });
});
