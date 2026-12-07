import type { ConjGroup, Conjugated, FormDef, FormId } from './conjugation';
import type { Word, WordExample } from './dictionary';

/**
 * As conjugações dos adjetivos do Dicionário Japonês (PLANO-CONJUGACOES.md, 8): as formas dos adjetivos-i (高い) e
 * dos adjetivos-na (静か), nos mesmos grupos e no mesmo formato das dos verbos, para a mesma folha. Saem de uma regra
 * (a classe e o fim da palavra), não de dados. Puro. Só importa tipos de `conjugation.ts` (que importa daqui).
 */

export type AdjFormId =
  | 'ai'
  | 'aidesu'
  | 'akunai'
  | 'akunaidesu'
  | 'akuarimasen'
  | 'akatta'
  | 'akattadesu'
  | 'akunakatta'
  | 'akunakattadesu'
  | 'akuarimasendeshita'
  | 'akute'
  | 'akunakute'
  | 'arentai'
  | 'aku'
  | 'akunaru'
  | 'akusuru'
  | 'adarou'
  | 'adeshou'
  | 'asou'
  | 'asoudesu'
  | 'asugiru'
  | 'asugimasu'
  | 'akereba'
  | 'akunakereba'
  | 'akattara'
  | 'akunakattara'
  | 'anara'
  | 'akunainara';

/** A forma de um adjetivo: o uso e o exemplo do adjetivo-i, e os do adjetivo-na (que conjuga de outro jeito). */
export interface AdjFormDef extends FormDef {
  id: AdjFormId;
  na: { use: string; example: WordExample };
}

const ex = (ja: string, pt: string): WordExample => ({ ja, pt });

export const ADJ_FORMS: readonly AdjFormDef[] = [
  // ===== Tempos básicos =====
  {
    id: 'ai',
    group: 'basicos',
    tags: 'Presente • Informal • Afirmativo',
    use: 'A forma de dicionário. Na fala casual, diz como algo é agora. O adjetivo-i já é um predicado sozinho: não leva だ (高いだ não se diz).',
    example: ex('この店のラーメンは[美味しい]。', 'O ramen desta loja é gostoso.'),
    na: {
      use: 'Na fala casual, diz como algo é agora: a palavra + だ. Em perguntas e entre amigos, o だ costuma cair (静か？).',
      example: ex('この公園はいつも[静かだ]。', 'Este parque é sempre tranquilo.'),
    },
  },
  {
    id: 'aidesu',
    group: 'basicos',
    tags: 'Presente • Polido • Afirmativo',
    use: 'A versão polida: a forma de dicionário + です. O です só deixa a frase educada; o adjetivo não muda.',
    example: ex('このケーキは[美味しいです]。', 'Este bolo é gostoso.'),
    na: {
      use: 'A versão polida: a palavra + です, no lugar do だ.',
      example: ex('この町はとても[綺麗です]。', 'Esta cidade é muito bonita.'),
    },
  },
  {
    id: 'akunai',
    group: 'basicos',
    tags: 'Presente • Informal • Negativo',
    use: 'A negação casual: o い final vira く + ない. O ない conjuga como adjetivo-i (なかった, なくて). いい vira よくない.',
    example: ex('今日はあまり[寒くない]。', 'Hoje não está muito frio.'),
    na: {
      use: 'A negação casual: じゃない depois da palavra. Na escrita, ではない soa mais firme.',
      example: ex('この問題は[簡単じゃない]。', 'Esta questão não é fácil.'),
    },
  },
  {
    id: 'akunaidesu',
    group: 'basicos',
    tags: 'Presente • Polido • Negativo',
    use: 'A negação polida mais comum na fala: a negativa casual + です.',
    example: ex('この服はそんなに[高くないです]。', 'Esta roupa não é tão cara.'),
    na: {
      use: 'A negação polida mais comum na fala: じゃない + です.',
      example: ex('辛い物はあまり[好きじゃないです]。', 'Não gosto muito de comida apimentada.'),
    },
  },
  {
    id: 'akuarimasen',
    group: 'basicos',
    tags: 'Presente • Polido • Negativo formal',
    use: 'A negação polida mais formal, dos livros, do trabalho e dos avisos: く + ありません.',
    example: ex('この仕事は[難しくありません]。', 'Este trabalho não é difícil.'),
    na: {
      use: 'A negação polida mais formal: では + ありません. Na fala, じゃありません.',
      example: ex('ここは[安全ではありません]。', 'Aqui não é seguro.'),
    },
  },
  {
    id: 'akatta',
    group: 'basicos',
    tags: 'Passado • Informal • Afirmativo',
    use: 'O passado casual: o い final vira かった. いい vira よかった.',
    example: ex('昨日の映画は[面白かった]。', 'O filme de ontem foi interessante.'),
    na: {
      use: 'O passado casual: だった depois da palavra.',
      example: ex('子供の頃、野菜が[嫌いだった]。', 'Quando criança, não gostava de legumes.'),
    },
  },
  {
    id: 'akattadesu',
    group: 'basicos',
    tags: 'Passado • Polido • Afirmativo',
    use: 'O passado polido: かった + です. O passado fica no adjetivo, não no です (高いでした não se diz).',
    example: ex('旅行はとても[楽しかったです]。', 'A viagem foi muito divertida.'),
    na: {
      use: 'O passado polido: でした depois da palavra.',
      example: ex('昨日は本当に[大変でした]。', 'Ontem foi realmente puxado.'),
    },
  },
  {
    id: 'akunakatta',
    group: 'basicos',
    tags: 'Passado • Informal • Negativo',
    use: 'O passado negativo casual: くなかった.',
    example: ex('テストは思ったより[難しくなかった]。', 'A prova não foi tão difícil quanto parecia.'),
    na: {
      use: 'O passado negativo casual: じゃなかった.',
      example: ex('昔はこの町も[有名じゃなかった]。', 'Antigamente esta cidade também não era famosa.'),
    },
  },
  {
    id: 'akunakattadesu',
    group: 'basicos',
    tags: 'Passado • Polido • Negativo',
    use: 'O passado negativo polido mais comum na fala: くなかった + です.',
    example: ex('パーティーはあまり[楽しくなかったです]。', 'A festa não foi muito divertida.'),
    na: {
      use: 'O passado negativo polido mais comum na fala: じゃなかった + です.',
      example: ex('ホテルの部屋は[綺麗じゃなかったです]。', 'O quarto do hotel não estava limpo.'),
    },
  },
  {
    id: 'akuarimasendeshita',
    group: 'basicos',
    tags: 'Passado • Polido • Negativo formal',
    use: 'O passado negativo mais formal: くありませんでした.',
    example: ex('試験はそれほど[難しくありませんでした]。', 'O exame não foi tão difícil.'),
    na: {
      use: 'O passado negativo mais formal: ではありませんでした.',
      example: ex('説明はあまり[丁寧ではありませんでした]。', 'A explicação não foi muito cuidadosa.'),
    },
  },
  // ===== Forma -te =====
  {
    id: 'akute',
    group: 'te',
    tags: 'Forma -te • Afirmativo • Ligação/Causa',
    use: 'A forma que liga: junta adjetivos e frases ("barato e gostoso") e dá a causa ("de tão frio, não saí"). O い final vira くて; いい vira よくて.',
    example: ex('この店は[安くて]美味しい。', 'Esta loja é barata e gostosa.'),
    na: {
      use: 'A forma que liga: で depois da palavra junta adjetivos e frases e dá a causa.',
      example: ex('この部屋は[静かで]明るい。', 'Este quarto é tranquilo e claro.'),
    },
  },
  {
    id: 'akunakute',
    group: 'te',
    tags: 'Forma -te • Negativo • Ligação/Causa',
    use: 'Liga pela negação ("não é... e") ou dá a causa ("por não ser..."). Aparece em 〜なくてもいい (não precisa ser).',
    example: ex('部屋が[広くなくて]、少し困った。', 'O quarto não era espaçoso, e fiquei meio sem jeito.'),
    na: {
      use: 'Liga pela negação ou dá a causa: じゃなくて. Também corrige: "não é X, é Y".',
      example: ex('[好きじゃなくて]、大好きなんだ。', 'Não é que eu goste: eu adoro.'),
    },
  },
  // ===== Com substantivos e verbos =====
  {
    id: 'arentai',
    group: 'ligada',
    tags: 'Atributiva • Antes do substantivo',
    use: 'Antes de um substantivo, o adjetivo-i fica como está: 高い山 (uma montanha alta).',
    example: ex('[新しい]靴を買いました。', 'Comprei sapatos novos.'),
    na: {
      use: 'Antes de um substantivo, a palavra ganha な: 静かな部屋 (um quarto silencioso). É daí que vem o nome adjetivo-na.',
      example: ex('[静かな]場所で勉強したい。', 'Quero estudar num lugar tranquilo.'),
    },
  },
  {
    id: 'aku',
    group: 'ligada',
    tags: 'Adverbial • Modo',
    use: 'Vira advérbio e diz como a ação acontece: o い final vira く (早く起きる = acordar cedo). いい vira よく.',
    example: ex('もう少し[早く]来てください。', 'Venha um pouco mais cedo, por favor.'),
    na: {
      use: 'Vira advérbio e diz como a ação acontece: に depois da palavra.',
      example: ex('図書館では[静かに]話してください。', 'Na biblioteca, fale baixo, por favor.'),
    },
  },
  {
    id: 'akunaru',
    group: 'ligada',
    tags: 'Mudança • Ficar',
    use: 'A mudança de estado: "ficar", "tornar-se". く + なる, que conjuga como verbo (なった, なります).',
    example: ex('冬は日が[短くなる]。', 'No inverno os dias ficam curtos.'),
    na: {
      use: 'A mudança de estado: に + なる, que conjuga como verbo (なった, なります).',
      example: ex('練習すれば、日本語が[上手になる]よ。', 'Com treino, o japonês fica bom.'),
    },
  },
  {
    id: 'akusuru',
    group: 'ligada',
    tags: 'Mudança • Deixar',
    use: 'Alguém muda o estado de algo: "deixar", "tornar". く + する, que conjuga como verbo (した, します).',
    example: ex('テレビの音を[小さくする]。', 'Abaixo o volume da televisão.'),
    na: {
      use: 'Alguém muda o estado de algo: に + する, que conjuga como verbo (した, します).',
      example: ex('週末に部屋を[綺麗にする]。', 'No fim de semana, deixo o quarto limpo.'),
    },
  },
  // ===== Formas modais =====
  {
    id: 'adarou',
    group: 'modais',
    tags: 'Presuntiva • Informal • Afirmativo',
    use: 'A suposição casual: "deve ser", "provavelmente é". A forma de dicionário + だろう.',
    example: ex('明日はたぶん[暑いだろう]。', 'Amanhã provavelmente vai fazer calor.'),
    na: {
      use: 'A suposição casual: a palavra + だろう (sem o だ antes).',
      example: ex('あの人なら[大丈夫だろう]。', 'Com aquela pessoa, deve dar tudo certo.'),
    },
  },
  {
    id: 'adeshou',
    group: 'modais',
    tags: 'Presuntiva • Polido • Afirmativo',
    use: 'A suposição polida: でしょう. Com o tom subindo no fim, pede que o outro confirme ("não é?").',
    example: ex('このかばんは[高いでしょう]。', 'Esta bolsa deve ser cara.'),
    na: {
      use: 'A suposição polida: a palavra + でしょう. Com o tom subindo no fim, pede que o outro confirme.',
      example: ex('週末の公園は[にぎやかでしょう]。', 'O parque no fim de semana deve estar animado.'),
    },
  },
  {
    id: 'asou',
    group: 'modais',
    tags: 'Aparência • Informal • Parece',
    use: 'O que parece pelo que se vê: "parece gostoso". O い final sai e entra そう; いい vira よさそう e ない vira なさそう.',
    example: ex('このケーキ、[美味しそう]！', 'Este bolo parece gostoso!'),
    na: {
      use: 'O que parece pelo que se vê: a palavra + そう.',
      example: ex('彼はいつも[元気そう]だね。', 'Ele sempre parece animado, né.'),
    },
  },
  {
    id: 'asoudesu',
    group: 'modais',
    tags: 'Aparência • Polido • Parece',
    use: 'A aparência, polida: そう + です.',
    example: ex('この問題は[難しそうです]ね。', 'Esta questão parece difícil, né.'),
    na: {
      use: 'A aparência, polida: a palavra + そう + です.',
      example: ex('新しい仕事は[大変そうです]ね。', 'O trabalho novo parece puxado, né.'),
    },
  },
  {
    id: 'asugiru',
    group: 'modais',
    tags: 'Excesso • Informal • Demais',
    use: 'O excesso: "demais". O い final sai e entra すぎる, que conjuga como verbo (すぎた, すぎない).',
    example: ex('この靴は[高すぎる]。', 'Estes sapatos são caros demais.'),
    na: {
      use: 'O excesso: a palavra + すぎる, que conjuga como verbo (すぎた, すぎない).',
      example: ex('この説明は[複雑すぎる]。', 'Esta explicação é complicada demais.'),
    },
  },
  {
    id: 'asugimasu',
    group: 'modais',
    tags: 'Excesso • Polido • Demais',
    use: 'O excesso, polido: すぎます.',
    example: ex('このスープは[辛すぎます]。', 'Esta sopa está apimentada demais.'),
    na: {
      use: 'O excesso, polido: a palavra + すぎます.',
      example: ex('夜のこの町は[静かすぎます]。', 'Esta cidade, à noite, é quieta demais.'),
    },
  },
  // ===== Condicionais =====
  {
    id: 'akereba',
    group: 'condicionais',
    tags: 'Condicional -ba • Neutro • Afirmativo',
    use: 'A condição: "se for...". O い final vira ければ; いい vira よければ, que também oferece ("se quiser").',
    example: ex('[安ければ]買います。', 'Se for barato, eu compro.'),
    na: {
      use: 'A condição mais formal: であれば. Na fala, なら é mais comum.',
      example: ex('[必要であれば]連絡してください。', 'Se for necessário, entre em contato.'),
    },
  },
  {
    id: 'akunakereba',
    group: 'condicionais',
    tags: 'Condicional -ba • Neutro • Negativo',
    use: 'A condição negativa: "se não for...". くなければ.',
    example: ex('[忙しくなければ]、手伝ってくれる？', 'Se não estiver ocupado, me ajuda?'),
    na: {
      use: 'A condição negativa: でなければ. Também em 〜でなければならない (tem que ser).',
      example: ex('[好きでなければ]、続けられない。', 'Sem gostar, não dá para continuar.'),
    },
  },
  {
    id: 'akattara',
    group: 'condicionais',
    tags: 'Condicional -tara • Neutro • Afirmativo',
    use: 'A condição mais usada na fala: "se for", "quando for". かったら; いい vira よかったら, que também oferece ("se quiser").',
    example: ex('[寒かったら]、窓を閉めてね。', 'Se estiver frio, feche a janela.'),
    na: {
      use: 'A condição mais usada na fala: だったら.',
      example: ex('[暇だったら]、遊びに来て。', 'Se estiver livre, venha passear.'),
    },
  },
  {
    id: 'akunakattara',
    group: 'condicionais',
    tags: 'Condicional -tara • Neutro • Negativo',
    use: 'A condição negativa na fala: くなかったら.',
    example: ex('[高くなかったら]買いたい。', 'Se não for caro, quero comprar.'),
    na: {
      use: 'A condição negativa na fala: じゃなかったら.',
      example: ex('[嫌じゃなかったら]、一緒に行こう。', 'Se não se importar, vamos juntos.'),
    },
  },
  {
    id: 'anara',
    group: 'condicionais',
    tags: 'Condicional -nara • Neutro • Afirmativo',
    use: 'A condição sobre o que se ouviu ou se supõe: "se é assim, então...". A forma de dicionário + なら.',
    example: ex('そんなに[眠いなら]、もう寝たら？', 'Se está com tanto sono, por que não vai dormir?'),
    na: {
      use: 'A condição mais comum com adjetivos-na: a palavra + なら, sem o だ.',
      example: ex('[大丈夫なら]、始めましょう。', 'Se está tudo bem, vamos começar.'),
    },
  },
  {
    id: 'akunainara',
    group: 'condicionais',
    tags: 'Condicional -nara • Neutro • Negativo',
    use: 'A condição negativa sobre o que se ouviu ou se supõe: くないなら.',
    example: ex('[忙しくないなら]、手伝って。', 'Se não está ocupado, ajuda aqui.'),
    na: {
      use: 'A condição negativa: じゃないなら.',
      example: ex('[好きじゃないなら]、食べなくてもいいよ。', 'Se não gosta, não precisa comer.'),
    },
  },
];

/** A forma como o adjetivo-na a mostra: o uso e o exemplo dele. Feitas uma vez. */
const NA_FORMS: ReadonlyMap<AdjFormId, FormDef> = new Map(ADJ_FORMS.map((f) => [f.id, { id: f.id, group: f.group, tags: f.tags, use: f.na.use, example: f.na.example }]));

/** A tabela dos adjetivos, no formato da dos verbos: os pares informal/polido lado a lado. */
export const ADJ_TABLE: readonly ConjGroup[] = [
  {
    id: 'basicos',
    title: 'Tempos básicos',
    short: 'Tempos básicos',
    cols: ['Informal', 'Polido'],
    rows: [
      { label: 'Presente', sub: 'afirmativo', cells: ['ai', 'aidesu'] },
      { label: 'Presente', sub: 'negativo', cells: ['akunai', 'akunaidesu'] },
      { label: 'Presente', sub: 'negativo formal', cells: [null, 'akuarimasen'] },
      { label: 'Passado', sub: 'afirmativo', cells: ['akatta', 'akattadesu'] },
      { label: 'Passado', sub: 'negativo', cells: ['akunakatta', 'akunakattadesu'] },
      { label: 'Passado', sub: 'negativo formal', cells: [null, 'akuarimasendeshita'] },
    ],
  },
  {
    id: 'te',
    title: 'Forma -te',
    short: 'Forma -te',
    cols: [],
    rows: [
      { label: 'Afirmativa', sub: 'ligação, causa', cells: ['akute'] },
      { label: 'Negativa', sub: 'ligação, causa', cells: ['akunakute'] },
    ],
  },
  {
    id: 'ligada',
    title: 'Com substantivos e verbos',
    short: 'Substantivos e verbos',
    cols: [],
    rows: [
      { label: 'Atributiva', sub: 'antes do substantivo', cells: ['arentai'] },
      { label: 'Adverbial', sub: 'modo', cells: ['aku'] },
      { label: 'Mudança', sub: 'ficar', cells: ['akunaru'] },
      { label: 'Mudança', sub: 'deixar', cells: ['akusuru'] },
    ],
  },
  {
    id: 'modais',
    title: 'Formas modais',
    short: 'Modais',
    cols: ['Informal', 'Polido'],
    rows: [
      { label: 'Presuntiva', sub: 'provavelmente', cells: ['adarou', 'adeshou'] },
      { label: 'Aparência', sub: 'parece', cells: ['asou', 'asoudesu'] },
      { label: 'Excesso', sub: 'demais', cells: ['asugiru', 'asugimasu'] },
    ],
  },
  {
    id: 'condicionais',
    title: 'Condicionais',
    short: 'Condicionais',
    cols: ['Afirmativa', 'Negativa'],
    rows: [
      { label: 'Condicional -ba', cells: ['akereba', 'akunakereba'] },
      { label: 'Condicional -tara', cells: ['akattara', 'akunakattara'] },
      { label: 'Condicional -nara', cells: ['anara', 'akunainara'] },
    ],
  },
];

/* ===================== As regras ===================== */

/** De onde a forma sai (a palavra inteira, ou o radical sem o い) e o que vai depois. */
type Piece = readonly ['word' | 'stem', string];

/** Os adjetivos-i: 高い → 高 + くない. */
const I_ENDINGS: Readonly<Record<AdjFormId, Piece>> = {
  ai: ['word', ''],
  aidesu: ['word', 'です'],
  akunai: ['stem', 'くない'],
  akunaidesu: ['stem', 'くないです'],
  akuarimasen: ['stem', 'くありません'],
  akatta: ['stem', 'かった'],
  akattadesu: ['stem', 'かったです'],
  akunakatta: ['stem', 'くなかった'],
  akunakattadesu: ['stem', 'くなかったです'],
  akuarimasendeshita: ['stem', 'くありませんでした'],
  akute: ['stem', 'くて'],
  akunakute: ['stem', 'くなくて'],
  arentai: ['word', ''],
  aku: ['stem', 'く'],
  akunaru: ['stem', 'くなる'],
  akusuru: ['stem', 'くする'],
  adarou: ['word', 'だろう'],
  adeshou: ['word', 'でしょう'],
  asou: ['stem', 'そう'],
  asoudesu: ['stem', 'そうです'],
  asugiru: ['stem', 'すぎる'],
  asugimasu: ['stem', 'すぎます'],
  akereba: ['stem', 'ければ'],
  akunakereba: ['stem', 'くなければ'],
  akattara: ['stem', 'かったら'],
  akunakattara: ['stem', 'くなかったら'],
  anara: ['word', 'なら'],
  akunainara: ['stem', 'くないなら'],
};

/** Os adjetivos-na: tudo vai depois da palavra (静か + じゃない). */
const NA_ENDINGS: Readonly<Record<AdjFormId, string>> = {
  ai: 'だ',
  aidesu: 'です',
  akunai: 'じゃない',
  akunaidesu: 'じゃないです',
  akuarimasen: 'ではありません',
  akatta: 'だった',
  akattadesu: 'でした',
  akunakatta: 'じゃなかった',
  akunakattadesu: 'じゃなかったです',
  akuarimasendeshita: 'ではありませんでした',
  akute: 'で',
  akunakute: 'じゃなくて',
  arentai: 'な',
  aku: 'に',
  akunaru: 'になる',
  akusuru: 'にする',
  adarou: 'だろう',
  adeshou: 'でしょう',
  asou: 'そう',
  asoudesu: 'そうです',
  asugiru: 'すぎる',
  asugimasu: 'すぎます',
  akereba: 'であれば',
  akunakereba: 'でなければ',
  akattara: 'だったら',
  akunakattara: 'じゃなかったら',
  anara: 'なら',
  akunainara: 'じゃないなら',
};

const NEGATIVES: readonly AdjFormId[] = ['akunai', 'akunaidesu', 'akuarimasen', 'akunakatta', 'akunakattadesu', 'akuarimasendeshita', 'akunakute', 'akunakereba', 'akunakattara', 'akunainara'];
const LOOKS: readonly AdjFormId[] = ['asou', 'asoudesu'];

/** As exceções de verdade, pela leitura: o que muda (o que vai depois da palavra, no lugar da regra) e o que não se usa. */
interface AdjQuirk {
  ending?: Partial<Record<AdjFormId, string>>;
  unused?: readonly AdjFormId[];
}

/**
 * ない ("não haver") não tem negativa (a de ある é ない); 可愛い não "parece" (かわいそう é outra palavra: "coitado"); os adjetivos-na que vão com の antes do substantivo (本当の話,
 * 普通の日) ou com nada (同じ人); かわいそう já termina em そう; 同じ e 本当 não "parecem".
 */
const I_QUIRKS: Readonly<Record<string, AdjQuirk>> = {
  ない: { unused: NEGATIVES },
  かわいい: { unused: LOOKS },
};
const NA_QUIRKS: Readonly<Record<string, AdjQuirk>> = {
  おなじ: { ending: { arentai: '' }, unused: LOOKS },
  ほんとう: { ending: { arentai: 'の' }, unused: LOOKS },
  ふつう: { ending: { arentai: 'の' } },
  さいこう: { ending: { arentai: 'の' } },
  さいあく: { ending: { arentai: 'の' } },
  かわいそう: { unused: LOOKS },
};

/** O adjetivo é de uma das duas classes. */
export function adjectiveKind(w: Word): 'i' | 'na' | null {
  if (w.wordClass === 'adjetivo-i') return 'i';
  if (w.wordClass === 'adjetivo-na') return 'na';
  return null;
}

/**
 * A いい (e as que terminam nela: かっこいい, 気持ちいい) conjuga pela よい: よくない, よかった. A 可愛い (かわいい)
 * não: o いい dela não é a palavra いい.
 */
function isIi(text: string, reading: string): boolean {
  return reading === 'いい' || (text.endsWith('いい') && !reading.endsWith('かわいい'));
}

/** As formas de um adjetivo, na ordem da tabela; null onde a forma não se usa; null inteiro quando não é adjetivo. */
export function conjugateAdjective(w: Word): Map<FormId, Conjugated | null> | null {
  const kind = adjectiveKind(w);
  if (!kind) return null;
  const text = w.text.trim();
  const reading = (w.reading || w.text).trim();
  if (!text || !reading) return null;
  const out = new Map<FormId, Conjugated | null>();
  if (kind === 'na') {
    const quirk = NA_QUIRKS[reading];
    for (const def of ADJ_FORMS) {
      if (quirk?.unused?.includes(def.id)) {
        out.set(def.id, null);
        continue;
      }
      const end = quirk?.ending?.[def.id] ?? NA_ENDINGS[def.id];
      out.set(def.id, { form: NA_FORMS.get(def.id)!, text: text + end, reading: reading + end });
    }
    return out;
  }
  if (!text.endsWith('い') || !reading.endsWith('い')) return null;
  const quirk = I_QUIRKS[reading];
  const ii = isIi(text, reading);
  // o radical: 高い → 高; いい → よ (a escrita com kanji da いい é 良い, que já conjuga pela regra)
  const textStem = ii ? text.slice(0, -2) + 'よ' : text.slice(0, -1);
  const readStem = ii ? reading.slice(0, -2) + 'よ' : reading.slice(0, -1);
  // "parece": いい → よさそう, ない → なさそう (o resto só tira o い: 高そう)
  const sa = ii || reading === 'よい' || reading === 'ない';
  for (const def of ADJ_FORMS) {
    if (quirk?.unused?.includes(def.id)) {
      out.set(def.id, null);
      continue;
    }
    const [from, rule] = I_ENDINGS[def.id];
    const end = quirk?.ending?.[def.id] ?? (sa && LOOKS.includes(def.id) ? 'さ' + rule : rule);
    out.set(def.id, from === 'word' ? { form: def, text: text + end, reading: reading + end } : { form: def, text: textStem + end, reading: readStem + end });
  }
  return out;
}

/** A classe do adjetivo, como a folha diz. */
export function adjectiveSaid(kind: 'i' | 'na'): string {
  return kind === 'i' ? 'Adjetivo-i' : 'Adjetivo-na';
}
