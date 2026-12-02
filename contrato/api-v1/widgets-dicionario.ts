/**
 * Os widgets do Dicionário Japonês como se escrevem no texto (PLANO-WIDGETS-DICIONARIO.md, seção 2): a Palavra e o
 * Treino. Uma fonte só: o site lê e escreve por aqui (core/widgets.ts), e a API monta a linha para a AI. Só dados e
 * funções puras, sem o dicionário: uma palavra aqui é o que está escrito (`来る#JP0039`); quem acha o verbete é quem usa.
 */

/* ===================== As palavras escritas ===================== */

/** Uma palavra escrita no widget: o texto e, se tiver, o id do dicionário (que ganha do texto). */
export interface PalavraEscrita {
  texto: string;
  id: string | null;
}

/** Até quantas palavras cabem num widget de cada tipo (uma linha de texto: o resto é de outro widget). */
export const PALAVRAS_MAX = 60;
export const PALAVRAS_DO_TREINO_MAX = 500;
/** Até quantas palavras um treino sorteia de uma vez. */
export const QUANTAS_MAX = 500;
export const TITULO_DO_TREINO_MAX = 80;

const COM_ID = /^(.*?)\s*#\s*([A-Za-z0-9_-]{1,64})$/;

/** "来る#JP0039, 行く" → as palavras, sem repetir, na ordem. A vírgula japonesa e o ponto e vírgula também separam. */
export function lePalavras(escrito: string, max = PALAVRAS_DO_TREINO_MAX): PalavraEscrita[] {
  const out: PalavraEscrita[] = [];
  const vistas = new Set<string>();
  for (const pedaco of escrito.split(/[,、;；]/)) {
    const t = pedaco.replace(/\s+/g, ' ').trim();
    if (!t) continue;
    const m = COM_ID.exec(t);
    const p: PalavraEscrita = m ? { texto: m[1]!.trim(), id: m[2]! } : { texto: t, id: null };
    const chave = p.id ?? `t:${p.texto}`;
    if (vistas.has(chave)) continue;
    vistas.add(chave);
    out.push(p);
    if (out.length >= max) break;
  }
  return out;
}

/** As palavras escritas de volta: `texto#id`, separadas por vírgula. */
export function escrevePalavras(palavras: readonly PalavraEscrita[]): string {
  return palavras
    .map((p) => ({ texto: p.texto.replace(/[,、;；|#{}\s]+/g, ' ').trim(), id: p.id }))
    .filter((p) => p.texto || p.id)
    .map((p) => (p.id ? `${p.texto}#${p.id}` : p.texto))
    .join(', ');
}

/** O que se lê delas fora do site: só o texto ("来る, 行く"); sem texto, o id. */
export function palavrasDitas(palavras: readonly PalavraEscrita[]): string {
  return palavras.map((p) => p.texto || p.id).join(', ');
}

/* ===================== As partes com nome ("cobrir: tradução") ===================== */

/** Sem acento, sem caixa, sem espaço sobrando. */
function dobra(t: string): string {
  return t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function valorDe<T extends string>(mapa: Readonly<Record<string, T>>, t: string): T | null {
  const k = dobra(t);
  return Object.hasOwn(mapa, k) ? mapa[k]! : null;
}

/** Os valores de uma lista ("som, romaji"), cada um pelo mapa dos nomes; o que não existe fica de fora. Na ordem de `todas`. */
function lista<T extends string>(valor: string, mapa: Readonly<Record<string, T>>, todas: readonly T[]): T[] {
  const escritos = new Set(valor.split(/[,;+]| e /).map((v) => valorDe(mapa, v)));
  return todas.filter((v) => escritos.has(v));
}

/** "cobrir: tradução" → ["cobrir", "tradução"], se o nome é um dos que este widget conhece; senão, null. */
function comNome<K extends string>(parte: string, nomes: Readonly<Record<string, K>>): [K, string] | null {
  const m = /^([^:]{1,20}):(.*)$/.exec(parte);
  if (!m) return null;
  const k = valorDe(nomes, m[1]!);
  return k ? [k, m[2]!.trim()] : null;
}

/* ===================== A Palavra ===================== */

/** Os jeitos da Palavra: o verbete inteiro, o resumo, uma linha por palavra e a ordem dos traços. */
export const JEITOS_DA_PALAVRA = ['verbete', 'resumo', 'lista', 'tracos'] as const;
export type JeitoDaPalavra = (typeof JEITOS_DA_PALAVRA)[number];
const JEITO_DA_PALAVRA: Readonly<Record<string, JeitoDaPalavra>> = {
  verbete: 'verbete',
  completo: 'verbete',
  completa: 'verbete',
  resumo: 'resumo',
  simples: 'resumo',
  lista: 'lista',
  vocabulario: 'lista',
  tracos: 'tracos',
};
export const jeitoDaPalavra = (t: string): JeitoDaPalavra | null => valorDe(JEITO_DA_PALAVRA, t);

/** O que se pode cobrir, para lembrar antes de ver: a tradução ou o japonês. */
export const COBRIR = ['nada', 'traducao', 'japones'] as const;
export type Cobrir = (typeof COBRIR)[number];
const COBRIR_NOMES: Readonly<Record<string, Cobrir>> = { nada: 'nada', traducao: 'traducao', sentido: 'traducao', portugues: 'traducao', japones: 'japones', palavra: 'japones' };
export const cobrirDe = (t: string): Cobrir | null => valorDe(COBRIR_NOMES, t);

/** As partes do verbete que se escondem (todas aparecem quando nada se diz). */
export const PARTES = ['leitura', 'romaji', 'marcas', 'gramatica', 'conjugacoes', 'frases', 'descricao', 'origem', 'ligadas', 'numeros'] as const;
export type Parte = (typeof PARTES)[number];
const PARTE_NOMES: Readonly<Record<string, Parte>> = {
  leitura: 'leitura',
  furigana: 'leitura',
  romaji: 'romaji',
  marcas: 'marcas',
  selos: 'marcas',
  gramatica: 'gramatica',
  classe: 'gramatica',
  conjugacoes: 'conjugacoes',
  frases: 'frases',
  exemplos: 'frases',
  descricao: 'descricao',
  notas: 'descricao',
  origem: 'origem',
  ligadas: 'ligadas',
  relacionadas: 'ligadas',
  numeros: 'numeros',
};
/** As partes que cada jeito tem (as caixinhas da folha; as outras não existem nele). */
export const PARTES_DO_JEITO: Readonly<Record<JeitoDaPalavra, readonly Parte[]>> = {
  verbete: PARTES,
  resumo: ['leitura', 'romaji', 'marcas', 'gramatica'],
  lista: ['leitura', 'romaji'],
  tracos: ['leitura', 'romaji'],
};

export interface PalavraNoTexto {
  palavras: PalavraEscrita[];
  jeito: JeitoDaPalavra;
  cobrir: Cobrir;
  sem: Parte[];
}

const NOMES_DA_PALAVRA = { cobrir: 'cobrir', tampar: 'cobrir', esconder: 'cobrir', sem: 'sem', palavras: 'palavras', palavra: 'palavras' } as const;

/** Os parâmetros da Palavra: a primeira parte que não é opção são as palavras; o resto, em qualquer ordem. */
export function lePalavra(args: readonly string[]): PalavraNoTexto {
  let palavras: PalavraEscrita[] | null = null;
  let jeito: JeitoDaPalavra | null = null;
  let cobrir: Cobrir | null = null;
  let sem: Parte[] | null = null;
  for (const a of args) {
    const nome = comNome(a, NOMES_DA_PALAVRA);
    if (nome) {
      const [k, v] = nome;
      if (k === 'cobrir') cobrir ??= cobrirDe(v);
      else if (k === 'sem') sem ??= lista(v, PARTE_NOMES, PARTES);
      else palavras ??= lePalavras(v, PALAVRAS_MAX);
      continue;
    }
    const j = jeitoDaPalavra(a);
    if (j) jeito ??= j;
    else if (a.trim()) palavras ??= lePalavras(a, PALAVRAS_MAX);
  }
  return { palavras: palavras ?? [], jeito: jeito ?? 'verbete', cobrir: cobrir ?? 'nada', sem: sem ?? [] };
}

const NOME_DA_PARTE: Readonly<Record<Parte, string>> = {
  leitura: 'leitura',
  romaji: 'romaji',
  marcas: 'marcas',
  gramatica: 'gramática',
  conjugacoes: 'conjugações',
  frases: 'frases',
  descricao: 'descrição',
  origem: 'origem',
  ligadas: 'ligadas',
  numeros: 'números',
};
const NOME_DO_JEITO: Readonly<Record<JeitoDaPalavra, string>> = { verbete: 'verbete', resumo: 'resumo', lista: 'lista', tracos: 'traços' };

/** Os parâmetros escritos, sempre na mesma ordem; null sem palavra nenhuma. O que é o de sempre não se escreve. */
export function escrevePalavra(p: PalavraNoTexto): string[] | null {
  const palavras = escrevePalavras(p.palavras.slice(0, PALAVRAS_MAX));
  if (!palavras) return null;
  const out = [palavras];
  if (p.jeito !== 'verbete') out.push(NOME_DO_JEITO[p.jeito]);
  if (p.cobrir !== 'nada') out.push(`cobrir: ${p.cobrir === 'traducao' ? 'tradução' : 'japonês'}`);
  const sem = PARTES.filter((x) => p.sem.includes(x));
  if (sem.length) out.push(`sem: ${sem.map((x) => NOME_DA_PARTE[x]).join(', ')}`);
  return out;
}

/* ===================== O Treino ===================== */

/** Os jeitos de treinar (os mesmos do Treino do dicionário, core/dictionary/drill.ts, que lê estas listas). */
export const FORMAS_DE_TREINAR = ['escrever', 'pt-jp', 'jp-pt'] as const;
export type FormaDeTreinar = (typeof FORMAS_DE_TREINAR)[number];
const FORMA_NOMES: Readonly<Record<string, FormaDeTreinar>> = {
  escrever: 'escrever',
  escrita: 'escrever',
  'escrever a mao': 'escrever',
  'pt-jp': 'pt-jp',
  'pt-ja': 'pt-jp',
  'portugues → japones': 'pt-jp',
  'portugues-japones': 'pt-jp',
  'jp-pt': 'jp-pt',
  'ja-pt': 'jp-pt',
  'japones → portugues': 'jp-pt',
  'japones-portugues': 'jp-pt',
};

export const DICAS = ['som', 'romaji', 'traducao'] as const;
export type Dica = (typeof DICAS)[number];
const DICA_NOMES: Readonly<Record<string, Dica>> = { som: 'som', audio: 'som', voz: 'som', romaji: 'romaji', traducao: 'traducao', portugues: 'traducao' };

export const MOSTRAR = ['escrito', 'falado'] as const;
export type Mostrar = (typeof MOSTRAR)[number];
const MOSTRAR_NOMES: Readonly<Record<string, Mostrar>> = { escrito: 'escrito', texto: 'escrito', falado: 'falado', som: 'falado' };

export const DE_ONDE = ['aprendidas', 'favoritas', 'todas'] as const;
export type DeOnde = (typeof DE_ONDE)[number];
const DE_ONDE_NOMES: Readonly<Record<string, DeOnde>> = { aprendidas: 'aprendidas', favoritas: 'favoritas', todas: 'todas', dicionario: 'todas', 'dicionario inteiro': 'todas' };

export const PRECISA = ['precisa', 'tanto', 'sem'] as const;
export type Precisa = (typeof PRECISA)[number];
export const ESCRITAS = ['kanji', 'hiragana', 'katakana'] as const;
export type Escrita = (typeof ESCRITAS)[number];

/** A ordem em que as palavras vêm: sorteadas, ou na ordem da lista. */
export const ORDENS = ['sorteio', 'lista'] as const;
export type Ordem = (typeof ORDENS)[number];
const ORDEM_NOMES: Readonly<Record<string, Ordem>> = { sorteio: 'sorteio', sorteada: 'sorteio', aleatoria: 'sorteio', lista: 'lista', 'na ordem': 'lista' };

/**
 * Nas palavras com kanji, por onde se responde: pela escrita (可愛い, o de sempre) ou pela leitura (かわいい). Muda o
 * que se escreve à mão, o japonês que se mostra e a resposta que aparece; palavra sem kanji é sempre a mesma.
 */
export const RESPONDER = ['escrita', 'leitura'] as const;
export type Responder = (typeof RESPONDER)[number];
const RESPONDER_NOMES: Readonly<Record<string, Responder>> = { escrita: 'escrita', kanji: 'escrita', leitura: 'leitura', kana: 'leitura', hiragana: 'leitura' };

/** As que se erram: uma vez só (o de sempre), ou voltam no fim até a pessoa acertar, fora da conta de quantas. */
export const ERRADAS = ['uma-vez', 'voltam'] as const;
export type Erradas = (typeof ERRADAS)[number];
const ERRADAS_NOMES: Readonly<Record<string, Erradas>> = {
  'uma-vez': 'uma-vez',
  'uma vez': 'uma-vez',
  'uma vez so': 'uma-vez',
  voltam: 'voltam',
  volta: 'voltam',
  'ate acertar': 'voltam',
  'voltam ate acertar': 'voltam',
  repetir: 'voltam',
};

/** A lista das palavras na folha do treino: atrás de um toque, à mostra, ou nenhuma (para não dar cola). */
export const LISTAS = ['fechada', 'aberta', 'sem'] as const;
export type Lista = (typeof LISTAS)[number];
const LISTA_NOMES: Readonly<Record<string, Lista>> = { fechada: 'fechada', aberta: 'aberta', sem: 'sem', nao: 'sem', escondida: 'sem' };

export const JEITOS_DO_TREINO = ['folha', 'ema', 'faixa'] as const;
export type JeitoDoTreino = (typeof JEITOS_DO_TREINO)[number];
const JEITO_DO_TREINO: Readonly<Record<string, JeitoDoTreino>> = { folha: 'folha', ema: 'ema', plaquinha: 'ema', faixa: 'faixa' };
export const jeitoDoTreino = (t: string): JeitoDoTreino | null => valorDe(JEITO_DO_TREINO, t);
export const listaDoTreino = (t: string): Lista | null => valorDe(LISTA_NOMES, t);

export interface TreinoNoTexto {
  titulo: string;
  treinar: FormaDeTreinar[];
  /** As escolhidas: o treino é exatamente elas. Vazio: as do `de`, que passam na `escrita`. */
  palavras: PalavraEscrita[];
  /** De onde vêm as palavras, de quem treina. `null`: nem `palavras` nem `de` (o widget ainda não diz com o quê). */
  de: DeOnde | null;
  escrita: Record<Escrita, Precisa>;
  dicas: Dica[];
  mostrar: Mostrar[];
  /** Quantas por treino (0: todas). */
  quantas: number;
  ordem: Ordem;
  /** Nas palavras com kanji, pela escrita ou pela leitura. */
  responder: Responder;
  /** As erradas, uma vez só ou de volta até acertar. */
  erradas: Erradas;
  lista: Lista;
  jeito: JeitoDoTreino;
}

/** O treino de quando nada se diz. */
export function treinoPadrao(): TreinoNoTexto {
  return {
    titulo: '',
    treinar: ['escrever'],
    palavras: [],
    de: null,
    escrita: { kanji: 'tanto', hiragana: 'tanto', katakana: 'tanto' },
    dicas: [...DICAS],
    mostrar: [...MOSTRAR],
    quantas: 0,
    ordem: 'sorteio',
    responder: 'escrita',
    erradas: 'uma-vez',
    lista: 'fechada',
    jeito: 'folha',
  };
}

/** "com kanji, sem katakana" → o que a palavra precisa ter e não pode ter. */
function leEscrita(valor: string): Record<Escrita, Precisa> {
  const out: Record<Escrita, Precisa> = { kanji: 'tanto', hiragana: 'tanto', katakana: 'tanto' };
  for (const pedaco of dobra(valor).split(/[,;+]| e /)) {
    const m = /^(?:(com|sem|precisa|precisa ter) )?(kanji|hiragana|katakana)$/.exec(pedaco.trim());
    if (m) out[m[2] as Escrita] = m[1] === 'sem' ? 'sem' : 'precisa';
  }
  return out;
}

const NOMES_DO_TREINO = {
  titulo: 'titulo',
  treinar: 'treinar',
  palavras: 'palavras',
  palavra: 'palavras',
  de: 'de',
  'de onde': 'de',
  escrita: 'escrita',
  dica: 'dicas',
  dicas: 'dicas',
  mostrar: 'mostrar',
  quantas: 'quantas',
  ordem: 'ordem',
  responder: 'responder',
  'responder por': 'responder',
  'responder pela': 'responder',
  erradas: 'erradas',
  'as que errar': 'erradas',
  lista: 'lista',
} as const;

/** Os parâmetros do Treino: as partes com nome em qualquer ordem, o jeito, e a primeira parte sem nome é o título. */
export function leTreino(args: readonly string[]): TreinoNoTexto {
  const t = treinoPadrao();
  const lidas = new Set<string>();
  let jeito: JeitoDoTreino | null = null;
  for (const a of args) {
    const nome = comNome(a, NOMES_DO_TREINO);
    if (!nome) {
      const j = jeitoDoTreino(a);
      if (j) jeito ??= j;
      else if (a.trim() && !lidas.has('titulo')) {
        lidas.add('titulo');
        t.titulo = a.trim();
      }
      continue;
    }
    const [k, v] = nome;
    // a repetida não vale (a primeira é a que conta)
    if (lidas.has(k)) continue;
    lidas.add(k);
    switch (k) {
      case 'titulo':
        t.titulo = v;
        break;
      case 'treinar': {
        const l = lista(v, FORMA_NOMES, FORMAS_DE_TREINAR);
        if (l.length) t.treinar = l;
        break;
      }
      case 'palavras':
        t.palavras = lePalavras(v);
        break;
      case 'de':
        t.de = valorDe(DE_ONDE_NOMES, v);
        break;
      case 'escrita':
        t.escrita = leEscrita(v);
        break;
      case 'dicas': {
        const l = lista(v, DICA_NOMES, DICAS);
        if (l.length) t.dicas = l;
        break;
      }
      case 'mostrar': {
        const l = lista(v, MOSTRAR_NOMES, MOSTRAR);
        if (l.length) t.mostrar = l;
        break;
      }
      case 'quantas': {
        const n = /^\d{1,4}/.exec(v);
        t.quantas = n ? Math.min(QUANTAS_MAX, Number(n[0])) : 0;
        break;
      }
      case 'ordem':
        t.ordem = valorDe(ORDEM_NOMES, v) ?? 'sorteio';
        break;
      case 'responder':
        t.responder = valorDe(RESPONDER_NOMES, v) ?? 'escrita';
        break;
      case 'erradas':
        t.erradas = valorDe(ERRADAS_NOMES, v) ?? 'uma-vez';
        break;
      case 'lista':
        t.lista = listaDoTreino(v) ?? 'fechada';
        break;
    }
  }
  t.jeito = jeito ?? 'folha';
  return t;
}

/** As palavras que o site lê como o tamanho do widget (core/widgets.ts), onde quer que estejam. */
const TAMANHO = /^(mini|minim[oa]|minuscul[oa]|pequen[oa]|medi[oa]|grande)$/;
const tudo = (l: readonly string[], todas: readonly string[]) => todas.every((x) => l.includes(x));

/**
 * Os parâmetros escritos, sempre na mesma ordem; null sem palavras e sem o `de`. O que é o de sempre não se escreve, nem
 * o que não muda nada (a dica sem o Escrever, o mostrar sem o Japonês → português, o `de` com palavras escolhidas).
 */
export function escreveTreino(t: TreinoNoTexto): string[] | null {
  const palavras = escrevePalavras(t.palavras.slice(0, PALAVRAS_DO_TREINO_MAX));
  if (!palavras && !t.de) return null;
  const out: string[] = [];
  const titulo = t.titulo.replace(/\s+/g, ' ').trim().slice(0, TITULO_DO_TREINO_MAX);
  // o título que se leria como outra coisa ("Ema", "Dicas: verbos") vai com o nome dele
  if (titulo) out.push(jeitoDoTreino(titulo) || comNome(titulo, NOMES_DO_TREINO) || TAMANHO.test(dobra(titulo)) ? `título: ${titulo}` : titulo);
  const formas = FORMAS_DE_TREINAR.filter((f) => t.treinar.includes(f));
  out.push(`treinar: ${(formas.length ? formas : ['escrever']).join(', ')}`);
  if (palavras) out.push(`palavras: ${palavras}`);
  else {
    out.push(`de: ${t.de}`);
    const escrita = ESCRITAS.filter((e) => t.escrita[e] !== 'tanto').map((e) => `${t.escrita[e] === 'sem' ? 'sem' : 'com'} ${e}`);
    if (escrita.length) out.push(`escrita: ${escrita.join(', ')}`);
  }
  const dicas = DICAS.filter((d) => t.dicas.includes(d));
  if (formas.includes('escrever') && dicas.length && !tudo(dicas, DICAS)) out.push(`dicas: ${dicas.map((d) => (d === 'traducao' ? 'tradução' : d)).join(', ')}`);
  const mostrar = MOSTRAR.filter((m) => t.mostrar.includes(m));
  if (formas.includes('jp-pt') && mostrar.length && !tudo(mostrar, MOSTRAR)) out.push(`mostrar: ${mostrar.join(', ')}`);
  if (t.quantas > 0) out.push(`quantas: ${Math.min(QUANTAS_MAX, Math.floor(t.quantas))}`);
  if (t.ordem === 'lista' && palavras) out.push('ordem: lista');
  // as palavras escolhidas sem kanji nenhum não mudam com a leitura, mas quem escreve não sabe: vai sempre que é a leitura
  if (t.responder === 'leitura' && t.escrita.kanji !== 'sem') out.push('responder: leitura');
  if (t.erradas === 'voltam') out.push('erradas: voltam');
  if (t.lista !== 'fechada' && t.jeito === 'folha') out.push(`lista: ${t.lista}`);
  if (t.jeito !== 'folha') out.push(t.jeito);
  return out;
}

/* ===================== O que se treina ===================== */

/** O que se escreve no treino: o texto sem o ？ do fim (本当？ → 本当). */
export function textoDoTreino(texto: string): string {
  return texto.replace(/[？?]/g, '').trim();
}

/** A palavra se treina: as de verdade, sem os pedaços de gramática com 〜, sem alternativas e sem explicação no texto. */
export function treinavel(texto: string, leitura: string): boolean {
  const t = textoDoTreino(texto);
  return !!t && !/[〜～/()（）\s]/.test(t) && !leitura.includes('/');
}
