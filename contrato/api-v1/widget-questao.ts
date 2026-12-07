/**
 * O widget Questão (PLANO-QUESTAO.md, seção 2): uma questão de múltipla escolha, numa linha do texto. Uma fonte só: o
 * site lê e escreve por aqui (core/widgets.ts), e a API monta a linha para a AI (`montarQuestao`). Só dados e funções
 * puras.
 *
 *   {{questao: Qual é a **capital** do Brasil? | certa: Brasília | por quê: Capital desde 1960. | errada: São Paulo}}
 *
 * A 1ª parte sem nome é a pergunta; `uma` (o de sempre, não se escreve) ou `várias` diz quantas podem ser certas; cada
 * alternativa é `certa: …` ou `errada: …`, e o `por quê: …` logo depois dela é a explicação dela. A pergunta, as
 * alternativas e as explicações são markdown, e podem ter várias linhas: a quebra se escreve `\n` (ver `guardaTexto`).
 * O `cor: verde` é a cor do card, a mesma dos cards do texto (sem ela, o amarelo do jeito Pergunta). O `id: k3f9a2` do fim
 * é o da resposta de quem lê (contrato/api-v1/widget-id.ts): mexer na questão não a perde.
 */
import { idDeWidget, novoIdDeWidget } from './widget-id';

/** Quantas podem ser certas: uma só (rádio) ou várias (verdadeiro ou falso: marcar todas as certas). */
export const MODOS_DA_QUESTAO = ['uma', 'varias'] as const;
export type ModoDaQuestao = (typeof MODOS_DA_QUESTAO)[number];

export interface Alternativa {
  texto: string;
  certa: boolean;
  /** Por que ela é (ou não é) a certa; vazia, sem explicação. */
  porque: string;
}

export interface Questao {
  pergunta: string;
  modo: ModoDaQuestao;
  alternativas: Alternativa[];
  /** A cor do card (`cor: …`); sem, o amarelo de sempre. */
  cor?: CorDaQuestao;
  /** O id da resposta de quem lê (`id: …`); sem, a resposta é achada pelo conteúdo. */
  id?: string;
}

/**
 * As cores da questão: as dos cards do texto (src/app/core/callouts.ts, CALLOUT_PAPERS, na mesma ordem) e a da
 * cartolina em que ela está. O amarelo é o de sempre (o do jeito Pergunta) e não se escreve.
 */
export const CORES_DA_QUESTAO = ['pardo', 'azul', 'verde-agua', 'verde', 'amarelo', 'laranja', 'vermelho', 'lilas', 'rosa', 'cinza', 'cartolina'] as const;
export type CorDaQuestao = (typeof CORES_DA_QUESTAO)[number];
export const COR_DA_QUESTAO_PADRAO: CorDaQuestao = 'amarelo';

/** De A a L. */
export const ALTERNATIVAS_MAX = 12;
export const ALTERNATIVAS_MIN = 2;
export const PERGUNTA_MAX = 6000;
export const ALTERNATIVA_MAX = 1500;
export const PORQUE_MAX = 3000;

/** A letra da alternativa `i` (0 → A). */
export const letraDa = (i: number): string => String.fromCharCode(65 + i);

/* ===================== As letras guardadas ===================== */

/**
 * O texto (com quebras de linha, recuos e o que mais for) como ele vai numa parte da linha do widget, que é uma linha
 * só e junta os espaços: a barra vira `\\`, a quebra `\n`, o tab `\t`, o espaço repetido `\ ` (o código recuado
 * continua recuado) e a chave antes de outra `\}` (o "}}" fecharia a marca). `leTexto` desfaz.
 */
export function guardaTexto(t: string): string {
  return t
    .replace(/\r\n?/g, '\n')
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/\t/g, '\\t')
    .replace(/ {2,}/g, (m) => ' ' + '\\ '.repeat(m.length - 1))
    .replace(/^ /, '\\ ')
    .replace(/ $/, '\\ ')
    .replace(/\}(?=\})/g, '}\\');
}

/** O texto de uma parte da linha de volta: `\n` é a quebra, `\\` a barra; uma barra antes de outra letra fica como está. */
export function leTexto(t: string): string {
  return t.replace(/\\([\\nt }])/g, (_, c: string) => (c === 'n' ? '\n' : c === 't' ? '\t' : c));
}

/* ===================== Ler ===================== */

/** Sem acento, sem caixa, sem espaço sobrando. */
function dobra(t: string): string {
  return t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const MODO: Readonly<Record<string, ModoDaQuestao>> = {
  uma: 'uma',
  'uma certa': 'uma',
  unica: 'uma',
  'so uma': 'uma',
  varias: 'varias',
  'varias certas': 'varias',
  multipla: 'varias',
  multiplas: 'varias',
  'v ou f': 'varias',
  'v/f': 'varias',
  'verdadeiro ou falso': 'varias',
};
export const modoDaQuestao = (t: string): ModoDaQuestao | null => (Object.hasOwn(MODO, dobra(t)) ? MODO[dobra(t)]! : null);

/** A cor escrita ("Verde água", "lilás") como a questão a guarda; null se não é uma delas. */
export function corDaQuestao(t: string): CorDaQuestao | null {
  const k = dobra(t).replace(/[\s_]+/g, '-');
  return (CORES_DA_QUESTAO as readonly string[]).includes(k) ? (k as CorDaQuestao) : null;
}

type Nome = 'pergunta' | 'certa' | 'errada' | 'porque' | 'cor' | 'id';
const NOMES: Readonly<Record<string, Nome>> = {
  id: 'id',
  cor: 'cor',
  pergunta: 'pergunta',
  questao: 'pergunta',
  enunciado: 'pergunta',
  certa: 'certa',
  certo: 'certa',
  correta: 'certa',
  correto: 'certa',
  verdadeira: 'certa',
  verdadeiro: 'certa',
  v: 'certa',
  errada: 'errada',
  errado: 'errada',
  incorreta: 'errada',
  incorreto: 'errada',
  falsa: 'errada',
  falso: 'errada',
  f: 'errada',
  'por que': 'porque',
  porque: 'porque',
  explicacao: 'porque',
  motivo: 'porque',
};

/** "certa: Brasília" → ["certa", "Brasília"], se o nome é um destes; senão, null. */
function comNome(parte: string): [Nome, string] | null {
  const m = /^([^:]{1,20}):(.*)$/s.exec(parte);
  if (!m) return null;
  const k = dobra(m[1]!);
  return Object.hasOwn(NOMES, k) ? [NOMES[k]!, m[2]!.trim()] : null;
}

/**
 * Os parâmetros escritos (já separados pelo "|", como core/widgets.ts os dá) viram a questão. Tolerante: em qualquer
 * ordem, sem acento; o que não se entende fica de fora. A pergunta é a primeira parte sem nome (ou `pergunta:`). Com
 * `uma`, só a primeira certa vale.
 */
export function leQuestao(args: readonly string[]): Questao {
  const q: Questao = { pergunta: '', modo: 'uma', alternativas: [] };
  let temPergunta = false;
  let temModo = false;
  // a última alternativa lida ficou? (a 13ª sai, e o por quê dela não pode ir parar na 12ª)
  let ficou = false;
  for (const a of args) {
    // "id:" e "cor:" só valem com um id e uma cor ("ID: o que é?" e "Cor: qual é a do céu?" continuam a pergunta)
    const lido = comNome(a);
    const nome = lido && (lido[0] === 'id' ? idDeWidget(lido[1]) : lido[0] === 'cor' ? corDaQuestao(lido[1]) : true) ? lido : null;
    if (nome) {
      const [k, v] = nome;
      if (k === 'id') {
        q.id ??= idDeWidget(v) ?? undefined;
      } else if (k === 'cor') {
        q.cor ??= corDaQuestao(v) ?? undefined;
      } else if (k === 'pergunta') {
        if (!temPergunta) q.pergunta = leTexto(v);
        temPergunta = true;
      } else if (k === 'porque') {
        const ultima = q.alternativas.at(-1);
        if (ficou && ultima && !ultima.porque) ultima.porque = leTexto(v);
      } else {
        ficou = q.alternativas.length < ALTERNATIVAS_MAX;
        if (ficou) q.alternativas.push({ texto: leTexto(v), certa: k === 'certa', porque: '' });
      }
      continue;
    }
    const modo = modoDaQuestao(a);
    if (modo && !temModo) {
      q.modo = modo;
      temModo = true;
      continue;
    }
    if (!temPergunta && a.trim()) {
      q.pergunta = leTexto(a);
      temPergunta = true;
    }
  }
  return comUmaCerta(q);
}

/** Com `uma`, só a primeira certa continua certa. */
export function comUmaCerta(q: Questao): Questao {
  if (q.modo !== 'uma') return q;
  let achou = false;
  for (const a of q.alternativas) {
    if (a.certa && achou) a.certa = false;
    if (a.certa) achou = true;
  }
  return q;
}

/* ===================== Escrever ===================== */

/** As palavras que o site lê como o tamanho do widget (core/widgets.ts), onde quer que estejam. */
const TAMANHO = /^(mini|minim[oa]|minuscul[oa]|pequen[oa]|medi[oa]|grande)$/;

/** O que falta ou está errado para a questão sair; null, ela sai. */
export function problemaDaQuestao(q: Questao): string | null {
  if (!q.pergunta.trim()) return 'Falta a pergunta.';
  const com = q.alternativas.filter((a) => a.texto.trim());
  if (com.length < ALTERNATIVAS_MIN) return 'Escreva pelo menos duas alternativas.';
  if (com.length > ALTERNATIVAS_MAX) return `No máximo ${ALTERNATIVAS_MAX} alternativas.`;
  const certas = com.filter((a) => a.certa).length;
  if (q.modo === 'uma' && certas === 0) return 'Marque qual é a alternativa certa.';
  if (q.modo === 'uma' && certas > 1) return 'Com uma certa, só uma alternativa pode ser a certa.';
  return null;
}

/**
 * Os parâmetros escritos, sempre na mesma ordem: a pergunta, o modo (só `várias`), e cada alternativa com o `por quê`
 * dela. Null quando a questão não sai (ver `problemaDaQuestao`). As alternativas sem texto ficam de fora. O texto vai
 * guardado (`guardaTexto`); quem junta as partes escapa o "|" (core/widgets.ts, `montarQuestao`).
 */
export function escreveQuestao(q: Questao): string[] | null {
  const limpa: Questao = { ...q, alternativas: q.alternativas.filter((a) => a.texto.trim()) };
  return problemaDaQuestao(limpa) ? null : partes(limpa);
}

/**
 * Os parâmetros do que já está escrito, mesmo sem tudo o que a questão precisa (o palco da folha mostra a questão
 * enquanto ela é escrita); null sem nada escrito.
 */
export function escreveRascunho(q: Questao): string[] | null {
  const limpa: Questao = { ...q, alternativas: q.alternativas.filter((a) => a.texto.trim()) };
  return limpa.pergunta.trim() || limpa.alternativas.length ? partes(limpa) : null;
}

function partes(q: Questao): string[] {
  const pergunta = guardaTexto(q.pergunta.trim());
  // a pergunta que se leria como outra coisa ("Várias", "Certa: …", "Grande") vai com o nome dela; a vazia (no
  // rascunho), também, para a primeira alternativa não virar a pergunta
  const out = [!pergunta || modoDaQuestao(pergunta) || comNome(pergunta) || TAMANHO.test(dobra(pergunta)) ? `pergunta: ${pergunta}` : pergunta];
  if (q.modo === 'varias') out.push('várias');
  for (const a of q.alternativas) {
    out.push(`${a.certa ? 'certa' : 'errada'}: ${guardaTexto(a.texto.trim())}`);
    if (a.porque.trim()) out.push(`por quê: ${guardaTexto(a.porque.trim())}`);
  }
  const cor = corDaQuestao(q.cor ?? '');
  if (cor && cor !== COR_DA_QUESTAO_PADRAO) out.push(`cor: ${cor}`);
  const id = idDeWidget(q.id ?? '');
  if (id) out.push(`id: ${id}`);
  return out;
}

/** A parte escrita de volta numa linha: sem quebra, o "|" escapado e sem "}}" (o mesmo `escapeArg` do site). */
function parte(v: string): string {
  return v
    .replace(/\s+/g, ' ')
    .replace(/\}\}/g, '} }')
    .replace(/\|/g, '\\|')
    .trim();
}

/** A linha inteira do widget, pronta para o texto; null quando a questão não sai. */
export function linhaDaQuestao(q: Questao): string | null {
  const args = escreveQuestao(q);
  return args ? `{{questao: ${args.map(parte).join(' | ')}}}` : null;
}

/* ===================== Para quem lê palavras ===================== */

/** As letras das certas ("B", "A, C"); vazio, nenhuma. */
export function certasDitas(q: Questao): string {
  return q.alternativas
    .map((a, i) => (a.certa ? letraDa(i) : ''))
    .filter(Boolean)
    .join(', ');
}

/** A questão em palavras, numa linha: "Pergunta? A) São Paulo B) Brasília · Resposta: B". */
export function questaoDita(q: Questao): string {
  const alts = q.alternativas.map((a, i) => `${letraDa(i)}) ${a.texto}`).join(' ');
  const certas = certasDitas(q);
  return [q.pergunta, alts, certas ? `Resposta: ${certas}` : ''].filter(Boolean).join(' · ');
}

/* ===================== A AI (montar_questao) ===================== */

export interface QuestaoMontadaV1 {
  /** A linha pronta: copiar sem mudar, numa linha só dela. */
  linha: string;
  /** As letras das certas ("B"), para conferir. */
  certas: string;
}

type Montada = { ok: true; valor: QuestaoMontadaV1 } | { ok: false; campo: string; erro: string };
const erro = (campo: string, e: string): Montada => ({ ok: false, campo, erro: e });

/** Monta a linha de uma questão a partir do corpo do pedido; diz o campo do que não serve. */
export function montarQuestao(raw: unknown): Montada {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return erro('corpo', 'O corpo precisa ser um objeto.');
  const r = raw as Record<string, unknown>;
  const pergunta = r['pergunta'];
  if (typeof pergunta !== 'string' || !pergunta.trim()) return erro('pergunta', 'A pergunta (markdown, pode ter várias linhas).');
  if (pergunta.length > PERGUNTA_MAX) return erro('pergunta', `Até ${PERGUNTA_MAX} letras.`);
  const modo = r['tipo'] === undefined || r['tipo'] === null ? 'uma' : r['tipo'];
  if (modo !== 'uma' && modo !== 'varias') return erro('tipo', 'uma (só uma certa) ou varias (verdadeiro ou falso: marcar todas as certas).');
  const lista = r['alternativas'];
  if (!Array.isArray(lista) || lista.length < ALTERNATIVAS_MIN || lista.length > ALTERNATIVAS_MAX) return erro('alternativas', `Uma lista de ${ALTERNATIVAS_MIN} a ${ALTERNATIVAS_MAX} alternativas.`);
  const alternativas: Alternativa[] = [];
  for (const [i, x] of lista.entries()) {
    if (!x || typeof x !== 'object' || Array.isArray(x)) return erro(`alternativas[${i}]`, 'Cada alternativa é um objeto com texto, certa e, se quiser, explicacao.');
    const a = x as Record<string, unknown>;
    if (typeof a['texto'] !== 'string' || !a['texto'].trim()) return erro(`alternativas[${i}].texto`, 'O texto da alternativa.');
    if (a['texto'].length > ALTERNATIVA_MAX) return erro(`alternativas[${i}].texto`, `Até ${ALTERNATIVA_MAX} letras.`);
    if (typeof a['certa'] !== 'boolean') return erro(`alternativas[${i}].certa`, 'true se ela é certa, false se não é.');
    const porque = a['explicacao'] ?? '';
    if (typeof porque !== 'string' || porque.length > PORQUE_MAX) return erro(`alternativas[${i}].explicacao`, `Um texto de até ${PORQUE_MAX} letras.`);
    alternativas.push({ texto: a['texto'], certa: a['certa'], porque });
  }
  const corDita = r['cor'] ?? null;
  const cor = corDita === null ? null : typeof corDita === 'string' ? corDaQuestao(corDita) : null;
  if (corDita !== null && !cor) return erro('cor', `Uma destas: ${CORES_DA_QUESTAO.join(', ')} (sem, ${COR_DA_QUESTAO_PADRAO}).`);
  // a linha já sai com o id: a resposta de quem lê fica com a questão, mesmo que ela mude depois
  const q: Questao = { pergunta, modo, alternativas, ...(cor ? { cor } : {}), id: novoIdDeWidget() };
  const certas = alternativas.filter((a) => a.certa).length;
  if (modo === 'uma' && certas !== 1) return erro('alternativas', certas ? 'Com tipo uma, só uma alternativa é certa (para várias, mande tipo varias).' : 'Marque a certa (certa: true).');
  const problema = problemaDaQuestao(q);
  const linha = linhaDaQuestao(q);
  if (problema || !linha) return erro('alternativas', problema ?? 'A questão não sai.');
  return { ok: true, valor: { linha, certas: certasDitas(q) } };
}
