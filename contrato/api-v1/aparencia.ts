/**
 * A aparência da cartolina de uma anotação na API pública v1 (MCP e REST): os mesmos nomes que
 * aparecem na tela de customizar a cartolina, nunca os ids internos. Só tipos, tabelas e funções
 * puras (usado pelo site no espelho/pedidos e pela API na validação/prévia/contexto).
 */

import { dobra } from './escopos';

/** Até quantas manchas ou decorações cabem numa ficha (o mesmo MAX_MARKS de core/paper.ts). */
export const MARCAS_MAX = 3;

export const CORES_TABELA = [
  ['vermelho', 'Vermelho'],
  ['laranja', 'Laranja'],
  ['amarelo', 'Amarelo'],
  ['verde', 'Verde'],
  ['azul', 'Azul'],
  ['lilas', 'Lilás'],
  ['rosa', 'Rosa'],
  ['cinza', 'Cinza'],
  ['branco', 'Branco'],
  ['vermelho-escuro', 'Vermelho escuro'],
  ['laranja-escuro', 'Laranja escuro'],
  ['amarelo-escuro', 'Amarelo escuro'],
  ['verde-escuro', 'Verde escuro'],
  ['azul-escuro', 'Azul escuro'],
  ['lilas-escuro', 'Lilás escuro'],
  ['rosa-escuro', 'Rosa escuro'],
  ['cinza-escuro', 'Cinza escuro'],
  ['preto', 'Preto'],
  ['vermelho-pastel', 'Vermelho pastel'],
  ['laranja-pastel', 'Laranja pastel'],
  ['amarelo-pastel', 'Amarelo pastel'],
  ['verde-pastel', 'Verde pastel'],
  ['azul-pastel', 'Azul pastel'],
  ['lilas-pastel', 'Lilás pastel'],
  ['rosa-pastel', 'Rosa pastel'],
  ['bege', 'Bege'],
  ['marrom', 'Marrom'],
] as const;

export const PAPEIS_TABELA = [
  ['lisa', 'Lisa'],
  ['cartolina', 'Cartolina'],
  ['canson', 'Canson'],
  ['linho', 'Linho'],
  ['feltro', 'Feltro'],
  ['verge', 'Vergê'],
  ['arroz', 'Papel de arroz'],
  ['reciclado', 'Reciclado'],
  ['ondulado', 'Ondulado'],
  ['metalizado', 'Metalizado'],
  ['perolado', 'Perolado'],
  ['glitter', 'Glitter'],
  ['desbotado', 'Desbotada no sol'],
  ['carregando', 'Carregou pela metade'],
] as const;

export const ESTAMPAS_TABELA = [
  ['pautado', 'Pautado'],
  ['quadriculado', 'Quadriculado'],
  ['pontilhado', 'Pontilhado'],
  ['milimetrado', 'Milimetrado'],
  ['caligrafia', 'Caligrafia'],
  ['vichy', 'Vichy'],
  ['escoces', 'Xadrez escocês'],
  ['listrado', 'Listrado'],
  ['ziguezague', 'Zigue-zague'],
  ['losangos', 'Losangos'],
  ['bolinhas', 'Bolinhas'],
  ['meiotom', 'Meio-tom'],
  ['dinheiro', 'Dinheiro'],
  ['compras', 'Compras'],
  ['escritorio', 'Escritório'],
  ['saude', 'Saúde'],
  ['viagem', 'Viagem'],
  ['gatinhos', 'Gatinhos'],
  ['cachorros', 'Cachorros'],
  ['corujas', 'Corujas'],
  ['aranhas', 'Aranhas'],
  ['borboletas', 'Borboletas'],
  ['abelhas', 'Abelhas'],
  ['peixes', 'Peixes e baleias'],
  ['dinossauros', 'Dinossauros'],
  ['caveiras', 'Caveiras'],
  ['fantasmas', 'Fantasminhas'],
  ['morcegos', 'Morcegos'],
  ['aboboras', 'Abóboras'],
  ['olhos', 'Olhos'],
  ['cemiterio', 'Cemitério'],
  ['bruxaria', 'Bruxaria'],
  ['magias', 'Magias'],
  ['pocoes', 'Poções'],
  ['portais', 'Portais'],
  ['bolos', 'Bolos'],
  ['festa', 'Festa'],
  ['natal', 'Natal'],
  ['casal', 'Casal'],
  ['coracoes', 'Corações'],
  ['cozinha', 'Utensílios de cozinha'],
  ['frutas', 'Frutas'],
  ['doces', 'Doces'],
  ['pizza', 'Pizza'],
  ['cafe', 'Café'],
  ['cogumelos', 'Cogumelos'],
  ['lanches', 'Lanchonete'],
  ['japonesa', 'Comida japonesa'],
  ['controles', 'Controles'],
  ['pixel', 'Pixel'],
  ['dados', 'Dados'],
  ['cartas', 'Naipes'],
  ['xadrez', 'Xadrez'],
  ['computadores', 'Computador antigo'],
  ['janelas', 'Janelas e erros'],
  ['cursores', 'Cursores'],
  ['circuitos', 'Circuitos'],
  ['binario', 'Binário'],
  ['blocos', 'Blocos caindo'],
  ['estrelas', 'Estrelas e luas'],
  ['planetas', 'Planetas'],
  ['alienigenas', 'Alienígenas'],
  ['foguetes', 'Foguetes'],
  ['raios', 'Raios'],
  ['chuva', 'Chuva'],
  ['arcoiris', 'Arco-íris e sol'],
  ['flores', 'Flores'],
  ['folhas', 'Folhas'],
  ['cactos', 'Cactos'],
  ['praia', 'Praia'],
  ['medieval', 'Armas medievais'],
  ['armas', 'Armas'],
  ['piratas', 'Piratas'],
  ['ninja', 'Ninja'],
  ['mineracao', 'Mineração'],
  ['tatuagens', 'Tatuagens de gangue'],
  ['foguinhos', 'Foguinhos'],
  ['ferramentas', 'Ferramentas'],
  ['carros', 'Carros'],
  ['robos', 'Robôs'],
  ['musica', 'Música'],
  ['esportes', 'Esportes'],
  ['escola', 'Material escolar'],
  ['carinhas', 'Carinhas'],
] as const;

export const ESTAMPA_ESPACOS = ['Amontoados', 'Encavalados', 'Grudados', 'Juntinhos', 'Normal', 'Espaçados', 'Soltos'] as const;
export const ESTAMPA_TAMANHOS = ['Miudinhos', 'Pequenos', 'Normais', 'Grandes', 'Enormes', 'Gigantes', 'Colossais', 'Quase a folha', 'Maiores que a folha'] as const;
export const ESTAMPA_ALINHAMENTOS = ['Alinhados', 'De leve', 'Tortos', 'Bagunçados', 'Espalhados'] as const;
export const ESTAMPA_TINTAS = ['Quase sumida', 'Bem clarinha', 'Clarinha', 'Normal', 'Mais escura', 'Escura', 'Carregada'] as const;
export const CORES_TINTA = ['Automática', 'Preta', 'Branca'] as const;

export const RABISCOS_TABELA = [
  ['contorno', 'Contorno'],
  ['moldura', 'Moldura'],
  ['gotica', 'Moldura gótica'],
  ['cybertribal', 'Moldura cybertribal'],
  ['arabesco', 'Arabescos'],
  ['celta', 'Nó celta'],
  ['dialogo', 'Caixa de diálogo'],
  ['hud', 'Mira de tiro'],
  ['pixelart', 'Moldura 8 bits'],
  ['janela', 'Janela do computador'],
  ['circuito', 'Placa de circuito'],
  ['runas', 'Runas'],
  ['farpado', 'Arame farpado'],
  ['corrente', 'Corrente'],
  ['ossada', 'Ossada'],
  ['renda', 'Renda'],
  ['cupom', 'Recorte aqui'],
  ['pelicula', 'Película'],
  ['partitura', 'Partitura'],
  ['regua', 'Régua'],
  ['trepadeira', 'Trepadeira'],
  ['bandeirinhas', 'Bandeirinhas'],
  ['invocacao', 'Círculo de invocação'],
  ['tesouro', 'Mapa do tesouro'],
  ['olhos', 'Olhos na margem'],
  ['chamas', 'Chamas'],
  ['acao', 'Linhas de ação'],
  ['blocos', 'Blocos empilhados'],
  ['codigo', 'Código binário'],
  ['contagem', 'Contagem na parede'],
  ['aula', 'Tédio na aula'],
  ['apaixonado', 'Apaixonado'],
  ['novelo', 'Novelo'],
  ['hachura', 'Hachura'],
  ['riscado', 'Riscado'],
] as const;

export const RABISCO_TINTAS = ['Quase sumido', 'Bem clarinho', 'Clarinho', 'Normal', 'Mais escuro', 'Escuro', 'Carregado'] as const;

export const ESTRAGOS_DESTRUTIVOS_TABELA = [
  ['rasgado', 'Rasgada'],
  ['rasgao', 'Rasgão'],
  ['partido', 'Partida ao meio'],
  ['remendado', 'Remendada'],
  ['costurado', 'Costurada'],
  ['colado', 'Colada em pedaços'],
  ['quebracabeca', 'Quebra-cabeça'],
  ['arranhado', 'Arranhada'],
  ['garras', 'Garras'],
  ['mordido', 'Mordida'],
  ['furado', 'Furada'],
  ['desgrampeado', 'Grampos arrancados'],
  ['baleado', 'Baleada'],
  ['laser', 'Cortada a laser'],
  ['queimado', 'Queimada'],
  ['raio', 'Raio'],
  ['acido', 'Ácido'],
  ['esfarelado', 'Esfarelando'],
  ['glitch', 'Glitch'],
  ['corrompido', 'Arquivo corrompido'],
  ['desintegrado', 'Desintegrando em pixels'],
] as const;

export const ESTRAGOS_ESTETICOS_TABELA = [
  ['caderno', 'Arrancada do caderno'],
  ['picotado', 'Tesoura de picote'],
  ['postal', 'Picote de selo'],
  ['recortado', 'Recortada à mão'],
  ['tirinhas', 'Tirinhas de anúncio'],
  ['cantos', 'Cantos cortados'],
  ['puido', 'Puída'],
  ['orelha', 'Orelha'],
  ['dobrado', 'Dobrada em quatro'],
  ['amassado', 'Amassada'],
  ['descascado', 'Fita arrancada'],
] as const;

export const MANCHAS_TABELA = [
  ['cafe', 'Café'],
  ['refri', 'Lata de refri'],
  ['molhado', 'Molhada'],
  ['lagrimas', 'Lágrimas'],
  ['sangue', 'Sangue'],
  ['mao', 'Mão de sangue'],
  ['nanquim', 'Nanquim'],
  ['fuligem', 'Fuligem'],
  ['gosma', 'Gosma'],
  ['salgadinho', 'Dedos de salgadinho'],
  ['pizza', 'Gordura de pizza'],
  ['mofado', 'Mofada'],
  ['tracas', 'Traças'],
  ['lama', 'Lama respingada'],
  ['pisado', 'Pisada'],
  ['pneu', 'Marca de pneu'],
  ['pegadas', 'Pegadas de gato'],
  ['passos', 'Passinhos misteriosos'],
  ['cybertribal', 'Cybertribal'],
] as const;

export const DECORACOES_TABELA = [
  ['purpurina', 'Purpurina'],
  ['confete', 'Confete'],
  ['estrelinhas', 'Estrelinhas douradas'],
  ['joias', 'Joias incrustadas'],
  ['neon', 'Néon'],
  ['laco', 'Laço de presente'],
  ['adesivos', 'Adesivos fofos'],
  ['gamer', 'Adesivos gamer'],
  ['bottons', 'Bottons'],
  ['vidas', 'Corações de vida'],
  ['beijo', 'Beijo de batom'],
  ['selo', 'Selo'],
  ['postit', 'Post-it'],
  ['rotuladora', 'Rotuladora'],
  ['lapis', 'Lápis'],
  ['ingresso', 'Ingresso'],
  ['locadora', 'Etiqueta de locadora'],
  ['promocao', 'Etiqueta de promoção'],
  ['carimbo', 'Carimbo'],
  ['medalha', 'Medalha de campeão'],
  ['lacre', 'Lacre de cera'],
  ['clipe', 'Clipe'],
  ['prendedor', 'Prendedor de papel'],
  ['pregador', 'Pregador de roupa'],
  ['grampos', 'Grampos'],
  ['alfinete', 'Alfinete'],
  ['argolas', 'Argolas'],
  ['ilhoses', 'Ilhoses'],
  ['parafusos', 'Parafusos'],
  ['cantoneiras', 'Cantoneiras'],
  ['silvertape', 'Silver tape'],
  ['curativo', 'Curativo'],
  ['cuidado', 'Fita de cuidado'],
  ['neve', 'Neve'],
  ['petalas', 'Pétalas de cerejeira'],
  ['pena', 'Pena'],
  ['teia', 'Teia de aranha'],
  ['crt', 'Filtro de TV de tubo'],
  ['barras', 'Barras de cor'],
  ['disquete', 'Disquete'],
  ['erro', 'Janela de erro'],
] as const;

type Par = readonly [string, string];

const nomesDe = (t: readonly Par[]): readonly string[] => t.map(([, nome]) => nome);

/** Os nomes aceitos em cada campo de aparência (expostos em `ver_contexto`). */
export const CATALOGO_APARENCIA = {
  cores: nomesDe(CORES_TABELA),
  papeis: nomesDe(PAPEIS_TABELA),
  estampas: nomesDe(ESTAMPAS_TABELA),
  estampa_espacos: ESTAMPA_ESPACOS,
  estampa_tamanhos: ESTAMPA_TAMANHOS,
  estampa_alinhamentos: ESTAMPA_ALINHAMENTOS,
  estampa_tintas: ESTAMPA_TINTAS,
  cores_tinta: CORES_TINTA,
  rabiscos: nomesDe(RABISCOS_TABELA),
  rabisco_tintas: RABISCO_TINTAS,
  estragos: nomesDe(ESTRAGOS_DESTRUTIVOS_TABELA),
  estragos_esteticos: nomesDe(ESTRAGOS_ESTETICOS_TABELA),
  manchas: nomesDe(MANCHAS_TABELA),
  decoracoes: nomesDe(DECORACOES_TABELA),
} as const;

/** A aparência inteira da cartolina, como a API devolve em `ler_nota` e `listar_notas`. */
export interface AparenciaV1 {
  /** Cor da cartolina (ex.: "Amarelo", "Azul escuro", "Bege"). null só antes do sorteio num pedido de criar sem cor. */
  cor: string | null;
  /** Textura do papel (ex.: "Lisa", "Cartolina", "Canson", "Linho"). */
  papel: string;
  papel_sorteio?: number;
  /** Estampa de papelaria (ex.: "Gatinhos", "Pautado"), ou null se sem estampa. */
  estampa: string | null;
  estampa_espaco?: string;
  estampa_tamanho?: string;
  estampa_alinhamento?: string;
  estampa_tinta?: string;
  estampa_cor_tinta?: string;
  estampa_sorteio?: number;
  /** Rabisco (ex.: "Moldura", "Novelo"), ou null se nenhum. */
  rabisco: string | null;
  rabisco_tinta?: string;
  rabisco_cor_tinta?: string;
  rabisco_sorteio?: number;
  /** Estrago destrutivo (rasga, fura, queima…), ou null. */
  estrago: string | null;
  estrago_sorteio?: number;
  /** Estrago estético (orelha, dobra, amassado, picote…), ou null. */
  estrago_estetico: string | null;
  estrago_estetico_sorteio?: number;
  /** Manchas (até 3 nomes da tela, ex.: ["Café", "Molhada"]). */
  manchas: string[];
  manchas_sorteios?: (number | null)[];
  /** Decorações (até 3 nomes da tela, ex.: ["Clipe", "Adesivos fofos"]). */
  decoracoes: string[];
  decoracoes_sorteios?: (number | null)[];
}

/** O que se manda em `criar_nota` ou `editar_nota` (parcial: só o que muda). */
export interface AparenciaEntradaV1 {
  cor?: string;
  papel?: string;
  papel_sorteio?: number | null;
  estampa?: string | null;
  estampa_espaco?: string | null;
  estampa_tamanho?: string | null;
  estampa_alinhamento?: string | null;
  estampa_tinta?: string | null;
  estampa_cor_tinta?: string | null;
  estampa_sorteio?: number | null;
  rabisco?: string | null;
  rabisco_tinta?: string | null;
  rabisco_cor_tinta?: string | null;
  rabisco_sorteio?: number | null;
  estrago?: string | null;
  estrago_sorteio?: number | null;
  estrago_estetico?: string | null;
  estrago_estetico_sorteio?: number | null;
  manchas?: string[];
  manchas_sorteios?: (number | null)[] | null;
  decoracoes?: string[];
  decoracoes_sorteios?: (number | null)[] | null;
}

const porNome = (t: readonly Par[]): Map<string, string> => new Map(t.map(([, nome]) => [dobra(nome), nome]));
const idPorNome = (t: readonly Par[]): Map<string, string> => new Map(t.map(([id, nome]) => [dobra(nome), id]));
const nomePorId = (t: readonly Par[]): Map<string, string> => new Map(t.map(([id, nome]) => [id, nome]));
const listaPorNome = (l: readonly string[]): Map<string, string> => new Map(l.map((nome) => [dobra(nome), nome]));

const COR_NOME = porNome(CORES_TABELA);
const PAPEL_NOME = porNome(PAPEIS_TABELA);
const ESTAMPA_NOME = porNome(ESTAMPAS_TABELA);
const RABISCO_NOME = porNome(RABISCOS_TABELA);
const ESTRAGO_NOME = porNome(ESTRAGOS_DESTRUTIVOS_TABELA);
const ESTETICO_NOME = porNome(ESTRAGOS_ESTETICOS_TABELA);
const MANCHA_NOME = porNome(MANCHAS_TABELA);
const DECOR_NOME = porNome(DECORACOES_TABELA);

const ESPACO_NOME = listaPorNome(ESTAMPA_ESPACOS);
const TAMANHO_NOME = listaPorNome(ESTAMPA_TAMANHOS);
const ALINHAMENTO_NOME = listaPorNome(ESTAMPA_ALINHAMENTOS);
const ESTAMPA_TINTA_NOME = listaPorNome(ESTAMPA_TINTAS);
const RABISCO_TINTA_NOME = listaPorNome(RABISCO_TINTAS);
const COR_TINTA_NOME = listaPorNome(CORES_TINTA);

export const COR_ID_DE_NOME = idPorNome(CORES_TABELA);
export const PAPEL_ID_DE_NOME = idPorNome(PAPEIS_TABELA);
export const ESTAMPA_ID_DE_NOME = idPorNome(ESTAMPAS_TABELA);
export const RABISCO_ID_DE_NOME = idPorNome(RABISCOS_TABELA);
export const ESTRAGO_ID_DE_NOME = idPorNome(ESTRAGOS_DESTRUTIVOS_TABELA);
export const ESTETICO_ID_DE_NOME = idPorNome(ESTRAGOS_ESTETICOS_TABELA);
export const MANCHA_ID_DE_NOME = idPorNome(MANCHAS_TABELA);
export const DECOR_ID_DE_NOME = idPorNome(DECORACOES_TABELA);

export const COR_NOME_DE_ID = nomePorId(CORES_TABELA);
export const PAPEL_NOME_DE_ID = nomePorId(PAPEIS_TABELA);
export const ESTAMPA_NOME_DE_ID = nomePorId(ESTAMPAS_TABELA);
export const RABISCO_NOME_DE_ID = nomePorId(RABISCOS_TABELA);
export const ESTRAGO_NOME_DE_ID = nomePorId(ESTRAGOS_DESTRUTIVOS_TABELA);
export const ESTETICO_NOME_DE_ID = nomePorId(ESTRAGOS_ESTETICOS_TABELA);
export const MANCHA_NOME_DE_ID = nomePorId(MANCHAS_TABELA);
export const DECOR_NOME_DE_ID = nomePorId(DECORACOES_TABELA);

const SEED_MAX = 0x7fffffff;
const lerSeed = (raw: unknown): number | null | false => {
  if (raw === null) return null;
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 1 && raw <= SEED_MAX) return raw;
  return false;
};

type Erro = { ok: false; campo: string; erro: string };
type Ok<T> = { ok: true; dados: T };

const falha = (campo: string, erro: string): Erro => ({ ok: false, campo, erro });

const CAMPOS_VALIDOS = new Set([
  'cor',
  'papel',
  'papel_sorteio',
  'estampa',
  'estampa_espaco',
  'estampa_tamanho',
  'estampa_alinhamento',
  'estampa_tinta',
  'estampa_cor_tinta',
  'estampa_sorteio',
  'rabisco',
  'rabisco_tinta',
  'rabisco_cor_tinta',
  'rabisco_sorteio',
  'estrago',
  'estrago_sorteio',
  'estrago_estetico',
  'estrago_estetico_sorteio',
  'manchas',
  'manchas_sorteios',
  'decoracoes',
  'decoracoes_sorteios',
]);

/** Confere e normaliza o objeto `aparencia` enviado em `criar_nota` ou `editar_nota`. */
export function lerAparencia(raw: unknown): Ok<AparenciaEntradaV1> | Erro {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return falha('aparencia', 'aparencia é um objeto com os campos da cartolina (cor, papel, estampa, rabisco, estrago, estrago_estetico, manchas, decoracoes).');
  }
  const r = raw as Record<string, unknown>;
  for (const k of Object.keys(r)) {
    if (!CAMPOS_VALIDOS.has(k)) {
      return falha(`aparencia.${k}`, `O campo "${k}" não existe em aparencia. Os campos aceitos são: ${[...CAMPOS_VALIDOS].join(', ')}.`);
    }
  }
  const out: AparenciaEntradaV1 = {};

  const umDe = (
    campo: string,
    valor: unknown,
    mapa: Map<string, string>,
    lista: readonly string[],
    aceitaNull: boolean,
    dica?: (v: string) => string | null,
  ): Ok<string | null> | Erro => {
    if (valor === null || valor === '') {
      if (aceitaNull) return { ok: true, dados: null };
      return falha(`aparencia.${campo}`, `${campo} é um destes: ${lista.join(', ')}.`);
    }
    if (typeof valor !== 'string') return falha(`aparencia.${campo}`, `${campo} é um texto (${lista.join(', ')}).`);
    const achado = mapa.get(dobra(valor.trim()));
    if (!achado) {
      const extra = dica?.(valor.trim());
      return falha(`aparencia.${campo}`, `${extra ? `${extra} ` : `"${valor}" não existe em ${campo}. `}Os valores são: ${lista.join(', ')}.`);
    }
    return { ok: true, dados: achado };
  };

  if (r['cor'] !== undefined) {
    const v = umDe('cor', r['cor'], COR_NOME, CATALOGO_APARENCIA.cores, false);
    if (!v.ok) return v;
    out.cor = v.dados!;
  }
  if (r['papel'] !== undefined) {
    const v = umDe('papel', r['papel'], PAPEL_NOME, CATALOGO_APARENCIA.papeis, false);
    if (!v.ok) return v;
    out.papel = v.dados!;
  }
  if (r['estampa'] !== undefined) {
    // "Lisa" ou "Nenhuma" também limpam a estampa (como o botão da tela)
    const clean = typeof r['estampa'] === 'string' && ['lisa', 'nenhuma'].includes(dobra(r['estampa'].trim())) ? null : r['estampa'];
    const v = umDe('estampa', clean, ESTAMPA_NOME, CATALOGO_APARENCIA.estampas, true);
    if (!v.ok) return v;
    out.estampa = v.dados;
  }
  if (r['estampa_espaco'] !== undefined) {
    const v = umDe('estampa_espaco', r['estampa_espaco'], ESPACO_NOME, ESTAMPA_ESPACOS, true);
    if (!v.ok) return v;
    out.estampa_espaco = v.dados;
  }
  if (r['estampa_tamanho'] !== undefined) {
    const v = umDe('estampa_tamanho', r['estampa_tamanho'], TAMANHO_NOME, ESTAMPA_TAMANHOS, true);
    if (!v.ok) return v;
    out.estampa_tamanho = v.dados;
  }
  if (r['estampa_alinhamento'] !== undefined) {
    const v = umDe('estampa_alinhamento', r['estampa_alinhamento'], ALINHAMENTO_NOME, ESTAMPA_ALINHAMENTOS, true);
    if (!v.ok) return v;
    out.estampa_alinhamento = v.dados;
  }
  if (r['estampa_tinta'] !== undefined) {
    const v = umDe('estampa_tinta', r['estampa_tinta'], ESTAMPA_TINTA_NOME, ESTAMPA_TINTAS, true);
    if (!v.ok) return v;
    out.estampa_tinta = v.dados;
  }
  if (r['estampa_cor_tinta'] !== undefined) {
    const v = umDe('estampa_cor_tinta', r['estampa_cor_tinta'], COR_TINTA_NOME, CORES_TINTA, true);
    if (!v.ok) return v;
    out.estampa_cor_tinta = v.dados;
  }
  if (r['rabisco'] !== undefined) {
    const clean = typeof r['rabisco'] === 'string' && ['nenhum', 'nenhuma'].includes(dobra(r['rabisco'].trim())) ? null : r['rabisco'];
    const v = umDe('rabisco', clean, RABISCO_NOME, CATALOGO_APARENCIA.rabiscos, true);
    if (!v.ok) return v;
    out.rabisco = v.dados;
  }
  if (r['rabisco_tinta'] !== undefined) {
    const v = umDe('rabisco_tinta', r['rabisco_tinta'], RABISCO_TINTA_NOME, RABISCO_TINTAS, true);
    if (!v.ok) return v;
    out.rabisco_tinta = v.dados;
  }
  if (r['rabisco_cor_tinta'] !== undefined) {
    const v = umDe('rabisco_cor_tinta', r['rabisco_cor_tinta'], COR_TINTA_NOME, CORES_TINTA, true);
    if (!v.ok) return v;
    out.rabisco_cor_tinta = v.dados;
  }
  if (r['estrago'] !== undefined) {
    const clean = typeof r['estrago'] === 'string' && ['nenhum', 'nenhuma'].includes(dobra(r['estrago'].trim())) ? null : r['estrago'];
    const v = umDe('estrago', clean, ESTRAGO_NOME, CATALOGO_APARENCIA.estragos, true, (val) =>
      ESTETICO_NOME.has(dobra(val)) ? `"${val}" é um estrago estético: use o campo estrago_estetico.` : null,
    );
    if (!v.ok) return v;
    out.estrago = v.dados;
  }
  if (r['estrago_estetico'] !== undefined) {
    const clean = typeof r['estrago_estetico'] === 'string' && ['nenhum', 'nenhuma'].includes(dobra(r['estrago_estetico'].trim())) ? null : r['estrago_estetico'];
    const v = umDe('estrago_estetico', clean, ESTETICO_NOME, CATALOGO_APARENCIA.estragos_esteticos, true, (val) =>
      ESTRAGO_NOME.has(dobra(val)) ? `"${val}" é um estrago destrutivo: use o campo estrago.` : null,
    );
    if (!v.ok) return v;
    out.estrago_estetico = v.dados;
  }

  for (const [campo, mapa, lista] of [
    ['manchas', MANCHA_NOME, CATALOGO_APARENCIA.manchas],
    ['decoracoes', DECOR_NOME, CATALOGO_APARENCIA.decoracoes],
  ] as const) {
    if (r[campo] === undefined) continue;
    if (!Array.isArray(r[campo])) return falha(`aparencia.${campo}`, `${campo} é uma lista de até ${MARCAS_MAX} nomes.`);
    if (r[campo].length > MARCAS_MAX) return falha(`aparencia.${campo}`, `No máximo ${MARCAS_MAX} ${campo} por anotação.`);
    const seen = new Set<string>();
    const vals: string[] = [];
    for (const item of r[campo]) {
      if (typeof item !== 'string') return falha(`aparencia.${campo}`, `Cada item de ${campo} é um nome (${lista.join(', ')}).`);
      const achado = mapa.get(dobra(item.trim()));
      if (!achado) return falha(`aparencia.${campo}`, `"${item}" não existe em ${campo}. Os valores são: ${lista.join(', ')}.`);
      if (!seen.has(achado)) {
        seen.add(achado);
        vals.push(achado);
      }
    }
    out[campo] = vals;
  }

  for (const campo of ['papel_sorteio', 'estampa_sorteio', 'rabisco_sorteio', 'estrago_sorteio', 'estrago_estetico_sorteio'] as const) {
    if (r[campo] === undefined) continue;
    const s = lerSeed(r[campo]);
    if (s === false) return falha(`aparencia.${campo}`, `${campo} é um número inteiro positivo (ou null).`);
    out[campo] = s;
  }
  for (const campo of ['manchas_sorteios', 'decoracoes_sorteios'] as const) {
    if (r[campo] === undefined) continue;
    if (r[campo] === null) {
      out[campo] = null;
      continue;
    }
    if (!Array.isArray(r[campo]) || r[campo].length > MARCAS_MAX) {
      return falha(`aparencia.${campo}`, `${campo} é uma lista de até ${MARCAS_MAX} inteiros positivos (ou null).`);
    }
    const seeds: (number | null)[] = [];
    for (const x of r[campo]) {
      const s = lerSeed(x);
      if (s === false) return falha(`aparencia.${campo}`, `Cada item de ${campo} é um número inteiro positivo ou null.`);
      seeds.push(s);
    }
    out[campo] = seeds;
  }

  return { ok: true, dados: out };
}

/** Aparência padrão de uma anotação nova (sem cor ainda até o site sortear). */
export function aparenciaPadrao(): AparenciaV1 {
  return {
    cor: null,
    papel: 'Lisa',
    estampa: null,
    rabisco: null,
    estrago: null,
    estrago_estetico: null,
    manchas: [],
    decoracoes: [],
  };
}

/** Aplica uma mudança parcial de aparência por cima da atual (para a prévia da API nos pedidos abertos). */
export function aplicarAparenciaV1(atual: AparenciaV1 | undefined, muda: AparenciaEntradaV1): AparenciaV1 {
  const base: AparenciaV1 = atual ? { ...atual, manchas: [...atual.manchas], decoracoes: [...atual.decoracoes] } : aparenciaPadrao();
  if (muda.cor !== undefined) base.cor = muda.cor;
  if (muda.papel !== undefined) {
    if (muda.papel !== base.papel) delete base.papel_sorteio;
    base.papel = muda.papel;
  }
  if (muda.papel_sorteio !== undefined) {
    if (muda.papel_sorteio === null) delete base.papel_sorteio;
    else base.papel_sorteio = muda.papel_sorteio;
  }
  if (muda.estampa !== undefined) {
    base.estampa = muda.estampa;
    if (muda.estampa === null) {
      delete base.estampa_espaco;
      delete base.estampa_tamanho;
      delete base.estampa_alinhamento;
      delete base.estampa_tinta;
      delete base.estampa_cor_tinta;
      delete base.estampa_sorteio;
    }
  }
  if (base.estampa) {
    if (muda.estampa_espaco !== undefined) {
      if (!muda.estampa_espaco || muda.estampa_espaco === 'Normal') delete base.estampa_espaco;
      else base.estampa_espaco = muda.estampa_espaco;
    }
    if (muda.estampa_tamanho !== undefined) {
      if (!muda.estampa_tamanho || muda.estampa_tamanho === 'Normais') delete base.estampa_tamanho;
      else base.estampa_tamanho = muda.estampa_tamanho;
    }
    if (muda.estampa_alinhamento !== undefined) {
      if (!muda.estampa_alinhamento || muda.estampa_alinhamento === 'De leve') delete base.estampa_alinhamento;
      else base.estampa_alinhamento = muda.estampa_alinhamento;
    }
    if (muda.estampa_tinta !== undefined) {
      if (!muda.estampa_tinta || muda.estampa_tinta === 'Normal') delete base.estampa_tinta;
      else base.estampa_tinta = muda.estampa_tinta;
    }
    if (muda.estampa_cor_tinta !== undefined) {
      if (!muda.estampa_cor_tinta || muda.estampa_cor_tinta === 'Automática') delete base.estampa_cor_tinta;
      else base.estampa_cor_tinta = muda.estampa_cor_tinta;
    }
    if (muda.estampa_sorteio !== undefined) {
      if (muda.estampa_sorteio === null) delete base.estampa_sorteio;
      else base.estampa_sorteio = muda.estampa_sorteio;
    }
  }
  if (muda.rabisco !== undefined) {
    base.rabisco = muda.rabisco;
    if (muda.rabisco === null) {
      delete base.rabisco_tinta;
      delete base.rabisco_cor_tinta;
      delete base.rabisco_sorteio;
    }
  }
  if (base.rabisco) {
    if (muda.rabisco_tinta !== undefined) {
      if (!muda.rabisco_tinta || muda.rabisco_tinta === 'Normal') delete base.rabisco_tinta;
      else base.rabisco_tinta = muda.rabisco_tinta;
    }
    if (muda.rabisco_cor_tinta !== undefined) {
      if (!muda.rabisco_cor_tinta || muda.rabisco_cor_tinta === 'Automática') delete base.rabisco_cor_tinta;
      else base.rabisco_cor_tinta = muda.rabisco_cor_tinta;
    }
    if (muda.rabisco_sorteio !== undefined) {
      if (muda.rabisco_sorteio === null) delete base.rabisco_sorteio;
      else base.rabisco_sorteio = muda.rabisco_sorteio;
    }
  }
  if (muda.estrago !== undefined) {
    base.estrago = muda.estrago;
    if (muda.estrago === null) delete base.estrago_sorteio;
  }
  if (base.estrago && muda.estrago_sorteio !== undefined) {
    if (muda.estrago_sorteio === null) delete base.estrago_sorteio;
    else base.estrago_sorteio = muda.estrago_sorteio;
  }
  if (muda.estrago_estetico !== undefined) {
    base.estrago_estetico = muda.estrago_estetico;
    if (muda.estrago_estetico === null) delete base.estrago_estetico_sorteio;
  }
  if (base.estrago_estetico && muda.estrago_estetico_sorteio !== undefined) {
    if (muda.estrago_estetico_sorteio === null) delete base.estrago_estetico_sorteio;
    else base.estrago_estetico_sorteio = muda.estrago_estetico_sorteio;
  }
  if (muda.manchas !== undefined) {
    base.manchas = [...muda.manchas];
    if (!muda.manchas.length || muda.manchas_sorteios === undefined) delete base.manchas_sorteios;
  }
  if (muda.manchas_sorteios !== undefined) {
    if (!muda.manchas_sorteios || !base.manchas.length || muda.manchas_sorteios.every((s) => s === null)) delete base.manchas_sorteios;
    else base.manchas_sorteios = base.manchas.map((_, i) => muda.manchas_sorteios![i] ?? null);
  }
  if (muda.decoracoes !== undefined) {
    base.decoracoes = [...muda.decoracoes];
    if (!muda.decoracoes.length || muda.decoracoes_sorteios === undefined) delete base.decoracoes_sorteios;
  }
  if (muda.decoracoes_sorteios !== undefined) {
    if (!muda.decoracoes_sorteios || !base.decoracoes.length || muda.decoracoes_sorteios.every((s) => s === null)) delete base.decoracoes_sorteios;
    else base.decoracoes_sorteios = base.decoracoes.map((_, i) => muda.decoracoes_sorteios![i] ?? null);
  }
  return base;
}
