/**
 * O Dicionário Japonês na API das AIs (PLANO-WIDGETS-DICIONARIO.md, seção 5): procurar palavras, com as marcas da pessoa
 * (aprendida, favorita), e montar a linha dos widgets Palavra e Treino. As palavras são as do site, iguais para todo
 * mundo (contrato/dicionario/palavras.ts); as marcas vêm do espelho (uma linha só, `marcas-dicionario`). Só funções
 * puras: quem confere a chave e lê o banco é a API.
 */
import { LINHAS_DO_DICIONARIO } from '../dicionario/palavras';
import type { MarcasDoDicionarioV1 } from './dicionario-marcas';
import {
  COBRIR,
  DE_ONDE,
  DICAS,
  ESCRITAS,
  FORMAS_DE_TREINAR,
  JEITOS_DA_PALAVRA,
  JEITOS_DO_TREINO,
  LISTAS,
  MOSTRAR,
  ORDENS,
  PALAVRAS_DO_TREINO_MAX,
  PALAVRAS_MAX,
  PARTES,
  ERRADAS,
  QUANTAS_MAX,
  TITULO_DO_TREINO_MAX,
  escrevePalavra,
  escreveTreino,
  lePalavras,
  treinavel,
  treinoPadrao,
  type Escrita,
  type PalavraEscrita,
  type TreinoNoTexto,
} from './widgets-dicionario';
import { novoIdDeWidget } from './widget-id';

export interface PalavraV1 {
  id: string;
  palavra: string;
  leitura: string;
  romaji: string;
  sentido: string;
  jlpt: string;
  classe: string;
  tema: string;
  importancia: number;
  uso: string;
  /** Pode entrar num treino (os pedaços de gramática com 〜, não). */
  treina: boolean;
}

/** A palavra na resposta: a linha pronta do widget e, se a chave vê as marcas, as da pessoa. */
export interface PalavraAchadaV1 extends PalavraV1 {
  widget: string;
  aprendida?: boolean;
  aprendida_em?: string | null;
  favorita?: boolean;
}

interface Linha {
  v: PalavraV1;
  /** O dia em que a lista do site diz que foi aprendida (só vale para quem estuda por ela). */
  dia: string | null;
  /** Para procurar: a escrita e a leitura em hiragana, o romaji solto e o sentido dobrado. */
  ja: string;
  lido: string;
  rom: string;
  pt: string;
}

const dobra = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const hiragana = (t: string) => t.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const nu = (t: string) => t.replace(/[〜～？?\s]/g, '');
/** O romaji com ou sem a vogal longa (como o site procura, core/dictionary/kana.ts). */
const solto = (t: string) =>
  dobra(t.replace(/[āâ]/g, 'aa').replace(/[īî]/g, 'ii').replace(/[ūû]/g, 'uu').replace(/[ēê]/g, 'ee').replace(/[ōô]/g, 'ou'))
    .replace(/ou/g, 'o')
    .replace(/([aeiou])\1/g, '$1')
    .replace(/[^a-z]/g, '');

// (no módulo, e não no primeiro pedido: a CPU de começar não é a dos 10 ms do pedido)
const LINHAS: readonly Linha[] = LINHAS_DO_DICIONARIO.map(([id, palavra, leitura, romaji, sentido, jlpt, classe, tema, imp, uso, dia]) => ({
  v: { id, palavra, leitura, romaji, sentido, jlpt: jlpt || '-', classe, tema, importancia: Number(imp) || 0, uso, treina: treinavel(palavra, leitura) },
  dia: dia || null,
  ja: hiragana(nu(palavra)),
  lido: hiragana(nu(leitura)),
  rom: solto(romaji),
  pt: ` ${dobra(sentido).replace(/[^a-z0-9ç]+/g, ' ')} `,
}));

const POR_ID = new Map(LINHAS.map((l) => [l.v.id, l]));
const POR_TEXTO = new Map<string, Linha>();
const POR_LEITURA = new Map<string, Linha>();
const POR_ROMAJI = new Map<string, Linha>();
const poe = (m: Map<string, Linha>, k: string, l: Linha) => void (k && !m.has(k) && m.set(k, l));
for (const l of LINHAS) poe(POR_TEXTO, l.v.palavra, l);
for (const l of LINHAS) {
  poe(POR_TEXTO, nu(l.v.palavra), l);
  poe(POR_LEITURA, l.lido, l);
  poe(POR_ROMAJI, l.rom, l);
}

/** Quantas palavras o dicionário tem. */
export const TOTAL_DE_PALAVRAS = LINHAS.length;

/** A palavra escrita, como o site a acha: pelo id; senão, pela escrita, pela leitura e pelo romaji. */
export function acharPalavra(p: PalavraEscrita): PalavraV1 | null {
  const byId = p.id ? POR_ID.get(p.id) : undefined;
  if (byId) return byId.v;
  const t = p.texto.normalize('NFC').trim();
  if (!t) return null;
  // só o id, escrito sem o "#"
  const solo = /^JP\d{4}$/.test(t) ? POR_ID.get(t) : undefined;
  const found = solo ?? POR_TEXTO.get(t) ?? POR_TEXTO.get(nu(t)) ?? POR_LEITURA.get(hiragana(nu(t))) ?? (/^[a-zāâīîūûēêōô'?\s-]+$/i.test(t) ? POR_ROMAJI.get(solto(t)) : undefined);
  return found?.v ?? null;
}

/* ===================== As marcas da pessoa ===================== */

function marcador(m: MarcasDoDicionarioV1): (l: Linha) => { aprendida: boolean; em: string | null; favorita: boolean } {
  const byId = new Map(m.marcas.map((x) => [x.id, x]));
  return (l) => {
    const x = byId.get(l.v.id);
    const daLista = m.lista ? l.dia : null;
    const aprendida = x?.aprendida ?? !!daLista;
    return { aprendida, em: !aprendida ? null : x?.aprendida ? (x.dia ?? null) : daLista, favorita: !!x?.favorita };
  };
}

/* ===================== Procurar ===================== */

export const ORDENS_DA_BUSCA = ['estudo', 'recentes', 'aleatoria'] as const;
export const MARCADAS = ['aprendidas', 'para-aprender', 'favoritas'] as const;
export const BUSCA_MAX = 200;

export interface BuscaNoDicionario {
  q?: string;
  jlpt?: string;
  classe?: string;
  tema?: string;
  escrita?: Escrita;
  marcadas?: (typeof MARCADAS)[number];
  aprendidas_desde?: string;
  so_treinaveis?: boolean;
  ordem?: (typeof ORDENS_DA_BUSCA)[number];
  limite: number;
  depois: number;
}

/** A busca precisa das marcas da pessoa? */
export const pedeMarcas = (b: Pick<BuscaNoDicionario, 'marcadas' | 'aprendidas_desde' | 'ordem'>) => !!b.marcadas || !!b.aprendidas_desde || b.ordem === 'recentes';

const TEM: Record<Escrita, RegExp> = { kanji: /[㐀-鿿豈-﫿々]/, hiragana: /[ぁ-ゖ]/, katakana: /[ァ-ヺ]/ };

/** Quanto a palavra combina com o texto procurado (0: nada). */
function nota(l: Linha, q: { ja: string; rom: string; pt: string }): number {
  if (q.ja && (l.ja === q.ja || l.lido === q.ja)) return 5;
  if (q.rom && l.rom === q.rom) return 4;
  if (q.pt && l.pt.includes(` ${q.pt} `)) return 3;
  if (q.ja && (l.ja.includes(q.ja) || (q.ja.length > 1 && l.lido.includes(q.ja)))) return 2;
  if ((q.pt.length > 1 && l.pt.includes(` ${q.pt}`)) || (q.rom.length > 1 && l.rom.startsWith(q.rom))) return 1;
  return 0;
}

/** Os valores que cada filtro tem no dicionário, para dizer à AI quando ela pede um que não existe. */
export const VALORES: Readonly<Record<'jlpt' | 'classe' | 'tema', readonly string[]>> = {
  jlpt: [...new Set(LINHAS.map((l) => l.v.jlpt))].sort(),
  classe: [...new Set(LINHAS.map((l) => l.v.classe).filter(Boolean))].sort(),
  tema: [...new Set(LINHAS.map((l) => l.v.tema).filter(Boolean))].sort(),
};

/** O filtro pedido existe no dicionário (sem acento nem caixa)? */
export const existe = (campo: keyof typeof VALORES, pedido: string) => VALORES[campo].some((v) => dobra(v) === dobra(pedido.trim()));

const linhaDoWidget = (v: PalavraV1) => `{{palavra: ${v.palavra}#${v.id}}}`;

export function buscarNoDicionario(b: BuscaNoDicionario, marcas: MarcasDoDicionarioV1 | null, sorte: () => number = Math.random): { total: number; palavras: PalavraAchadaV1[]; depois: number | null } {
  const de = marcas ? marcador(marcas) : null;
  const q = b.q?.trim() ? { ja: hiragana(nu(b.q.normalize('NFC'))), rom: /^[\x20-\x7eāâīîūûēêōô]+$/i.test(b.q) ? solto(b.q) : '', pt: dobra(b.q).replace(/[^a-z0-9ç]+/g, ' ').trim() } : null;
  const igual = (campo: string, pedido: string | undefined) => !pedido || dobra(campo) === dobra(pedido.trim());
  let achadas: { l: Linha; n: number; em: string }[] = [];
  for (const l of LINHAS) {
    if (!igual(l.v.jlpt, b.jlpt) || !igual(l.v.classe, b.classe) || !igual(l.v.tema, b.tema)) continue;
    if (b.escrita && !TEM[b.escrita].test(l.v.palavra)) continue;
    if (b.so_treinaveis && !l.v.treina) continue;
    const m = de?.(l);
    if (b.marcadas === 'aprendidas' && !m?.aprendida) continue;
    if (b.marcadas === 'para-aprender' && m?.aprendida) continue;
    if (b.marcadas === 'favoritas' && !m?.favorita) continue;
    if (b.aprendidas_desde && !(m?.em && m.em >= b.aprendidas_desde)) continue;
    const n = q ? nota(l, q) : 1;
    if (n) achadas.push({ l, n, em: m?.em ?? (m?.aprendida ? '0' : '') });
  }
  if (b.ordem === 'aleatoria') {
    // Fisher–Yates
    for (let i = achadas.length - 1; i > 0; i--) {
      const j = Math.min(i, Math.floor(sorte() * (i + 1)));
      [achadas[i], achadas[j]] = [achadas[j]!, achadas[i]!];
    }
  } else if (b.ordem === 'recentes') achadas = achadas.sort((x, y) => y.em.localeCompare(x.em));
  else if (q) achadas = achadas.sort((x, y) => y.n - x.n);
  const page = achadas.slice(b.depois, b.depois + b.limite);
  const mais = b.ordem !== 'aleatoria' && b.depois + page.length < achadas.length;
  return {
    total: achadas.length,
    palavras: page.map(({ l }) => {
      const m = de?.(l);
      return { ...l.v, widget: linhaDoWidget(l.v), ...(m ? { aprendida: m.aprendida, aprendida_em: m.em, favorita: m.favorita } : {}) };
    }),
    depois: mais ? b.depois + page.length : null,
  };
}

/* ===================== Montar um widget ===================== */

type Conferido<T> = { ok: true; valor: T } | { ok: false; campo: string; erro: string };
const erro = (campo: string, e: string): Conferido<never> => ({ ok: false, campo, erro: e });

export interface WidgetMontadoV1 {
  /** A linha para pôr no texto, numa linha só dela. */
  linha: string;
  /** As palavras que entraram, na ordem. */
  palavras: PalavraV1[];
  /** As que não estão no dicionário, e as que estão mas não se treinam: ficaram de fora. */
  nao_achadas: string[];
  nao_se_treinam: string[];
}

const daLista = <T extends string>(v: unknown, todas: readonly T[]): T[] | null => (Array.isArray(v) && v.every((x) => todas.includes(x as T)) ? todas.filter((x) => v.includes(x)) : null);

/** O texto como cabe num parâmetro da marca: sem quebra, com o "|" escapado e sem chaves (o canvas as recusa na linha). */
const parametro = (t: string) => t.replace(/[\s{}]+/g, ' ').replace(/\|/g, '\\|').trim();
const marca = (nome: string, args: readonly string[]) => `{{${nome}: ${args.map(parametro).join(' | ')}}}`;

/** Monta a linha de um widget do dicionário a partir das opções; diz o campo do que não serve. */
export function montarWidget(raw: unknown): Conferido<WidgetMontadoV1> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return erro('corpo', 'O corpo precisa ser um objeto.');
  const r = raw as Record<string, unknown>;
  const tipo = r['tipo'];
  if (tipo !== 'palavra' && tipo !== 'treino') return erro('tipo', 'O tipo é palavra ou treino.');
  const max = tipo === 'palavra' ? PALAVRAS_MAX : PALAVRAS_DO_TREINO_MAX;
  const escritas = r['palavras'] ?? [];
  if (!Array.isArray(escritas) || !escritas.every((p) => typeof p === 'string' && p.length <= 120)) return erro('palavras', 'Uma lista de palavras (o japonês, a leitura, o romaji ou o id).');
  const refs = (escritas as string[]).flatMap((p) => lePalavras(p, max + 1));
  const achadas = new Map<string, PalavraV1>();
  const nao_achadas: string[] = [];
  for (const p of refs) {
    const v = acharPalavra(p);
    if (v) achadas.set(v.id, v);
    else nao_achadas.push(p.texto || p.id!);
  }
  const todas = [...achadas.values()];
  const nao_se_treinam = tipo === 'treino' ? todas.filter((v) => !v.treina).map((v) => v.palavra) : [];
  const palavras = tipo === 'treino' ? todas.filter((v) => v.treina) : todas;
  if (palavras.length > max) return erro('palavras', `Cabem até ${max} palavras num widget: divida em mais de um.`);
  if (refs.length && !palavras.length) return erro('palavras', `Nenhuma destas palavras serve (${[...nao_achadas.map((p) => `${p}: não está no dicionário`), ...nao_se_treinam.map((p) => `${p}: não se treina`)].slice(0, 12).join('; ')}). Procure com buscar_no_dicionario.`);
  const escritasDeVolta = palavras.map((v): PalavraEscrita => ({ texto: v.palavra, id: v.id }));

  const um = <T extends string>(campo: string, valores: readonly T[], padrao: T): T | null => {
    const v = r[campo];
    if (v === undefined || v === null) return padrao;
    return valores.includes(v as T) ? (v as T) : null;
  };

  if (tipo === 'palavra') {
    const jeito = um('jeito', JEITOS_DA_PALAVRA, 'verbete');
    if (!jeito) return erro('jeito', `Um destes: ${JEITOS_DA_PALAVRA.join(', ')}.`);
    const cobrir = um('cobrir', COBRIR, 'nada');
    if (!cobrir) return erro('cobrir', `Um destes: ${COBRIR.join(', ')}.`);
    const sem = r['sem'] === undefined || r['sem'] === null ? [] : daLista(r['sem'], PARTES);
    if (!sem) return erro('sem', `Uma lista com: ${PARTES.join(', ')}.`);
    const args = escrevePalavra({ palavras: escritasDeVolta, jeito, cobrir, sem });
    if (!args) return erro('palavras', 'Diga pelo menos uma palavra.');
    return { ok: true, valor: { linha: marca('palavra', args), palavras, nao_achadas, nao_se_treinam } };
  }

  // o treino já sai com o id: o resultado de quem treina fica com ele, mesmo que as palavras mudem depois
  const t: TreinoNoTexto = { ...treinoPadrao(), id: novoIdDeWidget() };
  if (r['titulo'] !== undefined && r['titulo'] !== null && typeof r['titulo'] !== 'string') return erro('titulo', 'O título é um texto.');
  if (typeof r['titulo'] === 'string') t.titulo = r['titulo'].replace(/\s+/g, ' ').trim().slice(0, TITULO_DO_TREINO_MAX);
  const listas = [
    ['treinar', FORMAS_DE_TREINAR],
    ['dicas', DICAS],
    ['mostrar', MOSTRAR],
  ] as const;
  for (const [campo, valores] of listas) {
    if (r[campo] === undefined || r[campo] === null) continue;
    const l = daLista(r[campo], valores as readonly string[]);
    if (!l?.length) return erro(campo, `Uma lista com um ou mais destes: ${valores.join(', ')}.`);
    (t as unknown as Record<string, string[]>)[campo] = l;
  }
  if (r['de'] !== undefined && r['de'] !== null) {
    if (!DE_ONDE.includes(r['de'] as never)) return erro('de', `Um destes: ${DE_ONDE.join(', ')}.`);
    if (refs.length) return erro('de', 'Ou as palavras, ou o "de": com as palavras escolhidas, o treino é exatamente elas.');
    t.de = r['de'] as (typeof DE_ONDE)[number];
  }
  for (const [campo, valor] of [
    ['com', 'precisa'],
    ['sem_escrita', 'sem'],
  ] as const) {
    if (r[campo] === undefined || r[campo] === null) continue;
    const l = daLista(r[campo], ESCRITAS);
    if (!l) return erro(campo, `Uma lista com: ${ESCRITAS.join(', ')}.`);
    if (refs.length && l.length) return erro(campo, 'Os filtros de escrita só valem com o "de" (com as palavras escolhidas, o treino é exatamente elas).');
    for (const e of l) {
      if (t.escrita[e] !== 'tanto') return erro(campo, `${e} está no com e no sem_escrita ao mesmo tempo.`);
      t.escrita[e] = valor;
    }
  }
  if (r['quantas'] !== undefined && r['quantas'] !== null) {
    const n = r['quantas'];
    if (!Number.isInteger(n) || (n as number) < 0 || (n as number) > QUANTAS_MAX) return erro('quantas', `Um número inteiro de 0 (todas) a ${QUANTAS_MAX}.`);
    t.quantas = n as number;
  }
  const ordem = um('ordem', ORDENS, 'sorteio');
  if (!ordem) return erro('ordem', `Um destes: ${ORDENS.join(', ')}.`);
  const erradas = um('erradas', ERRADAS, 'uma-vez');
  if (!erradas) return erro('erradas', `Um destes: ${ERRADAS.join(', ')}.`);
  const lista = um('lista', LISTAS, 'fechada');
  if (!lista) return erro('lista', `Um destes: ${LISTAS.join(', ')}.`);
  const jeito = um('jeito', JEITOS_DO_TREINO, 'folha');
  if (!jeito) return erro('jeito', `Um destes: ${JEITOS_DO_TREINO.join(', ')}.`);
  const args = escreveTreino({ ...t, ordem, erradas, lista, jeito, palavras: escritasDeVolta });
  if (!args) return erro('palavras', 'Diga as palavras do treino, ou de onde elas vêm (de).');
  return { ok: true, valor: { linha: marca('treino', args), palavras, nao_achadas, nao_se_treinam } };
}
