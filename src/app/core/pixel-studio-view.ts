import { BRUSH_MAX, BrushShape, Dither, Symmetry } from './pixel-tools';
import { readJson, writeJson } from './storage';

/**
 * Como a pessoa deixou o ateliê da pixel art arrumado (PLANO-ATELIE-LAYOUT.md): o tamanho das pastilhas, onde moram as
 * cores e as camadas (à esquerda, à direita ou embaixo, como os painéis dos editores de imagem e das IDEs), o tamanho
 * de cada doca, o que a mesa mostra (a grade, os fios, as réguas, a prévia), as opções das ferramentas e os grupos de
 * cores recolhidos. O que é do desenho ou da hora (a cor, a ferramenta, o zoom) nasce a cada abertura. É só da vista,
 * deste aparelho (`meu-mural:atelie:vista:v1`, sai na limpeza do logout): nada disto entra no desenho nem sincroniza.
 */

/** O tamanho das pastilhas da paleta. */
export type SwatchSize = 'pequenas' | 'medias' | 'grandes';

/** Os três lugares em volta da mesa onde uma parte pode morar. */
export type Doca = 'esquerda' | 'direita' | 'embaixo';

/** As partes que mudam de lugar. */
export type Parte = 'cores' | 'camadas';

/** As camadas na lista: só o nome (a densidade do Aseprite) ou com a miniatura de cada uma. */
export type LayerView = 'titulos' | 'miniaturas';

export interface StudioView {
  cores: SwatchSize;
  /** Onde mora cada parte. */
  lugar: Record<Parte, Doca>;
  /** O tamanho de cada doca: a largura das dos lados, a altura da de baixo (em pixels da tela). */
  tam: Record<Doca, number>;
  /** Com as duas partes na mesma doca, quanto dela é das cores (a primeira); o resto é das camadas. */
  divisao: Record<Doca, number>;
  /**
   * O mapa da cor na doca das cores: a altura dele nas dos lados, a largura na de baixo (em pixels da tela). Sem medida
   * (`null`, até a pessoa puxar a divisória), vale o padrão do lugar (`mapDefault`).
   */
  mapa: Record<Doca, number | null>;
  /** A lista das camadas aberta (recolhida, fica só o cabeçalho). */
  camadasAbertas: boolean;
  /** Como a lista mostra as camadas. */
  camadas: LayerView;
  /** A prévia do tamanho de verdade, boiando no canto da mesa. */
  previa: boolean;
  /** O lado maior do desenho na prévia, em pixels da tela; sem medida (`null`, até a pessoa puxar o canto), o de sempre. */
  previaTam: number | null;
  /** As réguas em volta da mesa. */
  reguas: boolean;
  /** A grade de 8 em 8 (Ctrl+') e os fios de cada ponto (Ctrl+Shift+'). */
  grade: boolean;
  fios: boolean;
  /** As opções das ferramentas, na fita de cima. */
  pincel: number;
  forma: BrushShape;
  pontilhado: Dither;
  /** O lápis de um ponto sem os cantos do L (o "pixel perfect" do Aseprite). */
  perfeito: boolean;
  /** O balde e a varinha só na mancha (contíguo) ou na cor inteira. */
  mancha: boolean;
  /** O retângulo e a elipse cheios. */
  cheia: boolean;
  simetria: Symmetry;
  /** Os grupos de cores que a pessoa recolheu (`true`) ou abriu (`false`), pelo nome, o mexido por último no fim. */
  grupos: readonly [name: string, shut: boolean][];
}

export const STUDIO_VIEW_KEY = 'meu-mural:atelie:vista:v1';

export const DOCAS: readonly Doca[] = ['esquerda', 'direita', 'embaixo'];

/** Os limites de cada medida (a tela ainda corta a de baixo pela altura da janela). */
export const DOCK_SIDE = { min: 200, max: 520 } as const;
export const DOCK_BOTTOM = { min: 64, max: 900 } as const;
export const DOCK_SPLIT = { min: 0.2, max: 0.8 } as const;
/** Os limites do mapa: dos lados, a altura em que cabem o quadrado e a linha do Hex; embaixo, a largura em que o mapa
 *  ainda fica ao lado do Hex e dos quadrados sem nada cortado. */
export const MAP_SIDE = { min: 170, max: 640 } as const;
export const MAP_BOTTOM = { min: 330, max: 720 } as const;

/** Os limites do lado da prévia (a mesa ainda corta o maior, para ela caber inteira). */
export const PREVIEW = { min: 48, max: 1600 } as const;

export const STUDIO_VIEW_DEFAULT: StudioView = {
  cores: 'medias',
  lugar: { cores: 'direita', camadas: 'embaixo' },
  tam: { esquerda: 288, direita: 288, embaixo: 160 },
  divisao: { esquerda: 0.7, direita: 0.7, embaixo: 0.6 },
  mapa: { esquerda: null, direita: null, embaixo: null },
  camadasAbertas: true,
  camadas: 'titulos',
  previa: true,
  previaTam: null,
  reguas: true,
  grade: true,
  fios: true,
  pincel: 1,
  forma: 'quadrado',
  pontilhado: 'nenhum',
  perfeito: false,
  mancha: true,
  cheia: false,
  simetria: 'nenhuma',
  grupos: [],
};

/** Quantos grupos recolhidos (ou abertos) o aparelho lembra: passando disso, saem os mexidos há mais tempo. */
export const STUDIO_GROUPS_MAX = 200;

export const LAYER_VIEWS: readonly { value: LayerView; label: string; hint: string }[] = [
  { value: 'titulos', label: 'Camadas só com o nome', hint: 'Uma fileira baixa por camada: cabem mais' },
  { value: 'miniaturas', label: 'Camadas com miniatura', hint: 'O desenho de cada camada ao lado do nome' },
];

export const SWATCH_SIZES: readonly { value: SwatchSize; label: string }[] = [
  { value: 'pequenas', label: 'Cores pequenas' },
  { value: 'medias', label: 'Cores médias' },
  { value: 'grandes', label: 'Cores grandes' },
];

/** Como cada lugar se diz ("As cores à esquerda"). */
export const DOCK_LABEL: Record<Doca, string> = { esquerda: 'à esquerda', direita: 'à direita', embaixo: 'embaixo' };

export const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** Os limites do mapa da cor numa doca. */
export function mapLimits(d: Doca): { min: number; max: number } {
  return d === 'embaixo' ? MAP_BOTTOM : MAP_SIDE;
}

/**
 * O mapa sem medida guardada: dos lados, 250 de altura, ou 170 dividindo o lado com as camadas (o mapa deita e a paleta
 * fica com o espaço, como era); embaixo, 400 de largura.
 */
export function mapDefault(d: Doca, shared: boolean): number {
  return d === 'embaixo' ? 400 : shared ? MAP_SIDE.min : 250;
}

/**
 * Quantos pixels da tela cada ponto do desenho tem na prévia. Sem medida, o maior tamanho inteiro (1×, 2×…) que cabe em
 * 112 pontos de tela (o desenho maior encolhe até caber). Com a medida da pessoa (`want`, até o `room` da mesa): o
 * desenho de até 64 anda de inteiro em inteiro, e o maior (em que cada passo seria um salto) segue a mão e gruda no
 * inteiro quando passa perto.
 */
export function previewZoom(side: number, want: number | null, room: number): number {
  if (want === null) return side > 112 ? 112 / side : Math.floor(112 / side);
  const px = clamp(want, Math.min(PREVIEW.min, room), room);
  const whole = Math.max(1, Math.min(Math.floor(room / side), Math.round(px / side)));
  return side <= 64 || (whole * side <= room && Math.abs(whole * side - px) < 8) ? whole : px / side;
}

/** Os limites da medida de uma doca. */
export function dockLimits(d: Doca): { min: number; max: number } {
  return d === 'embaixo' ? DOCK_BOTTOM : DOCK_SIDE;
}

const isDoca = (v: unknown): v is Doca => DOCAS.includes(v as Doca);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const num = (v: unknown, d: number, min: number, max: number, round = true): number =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(round ? Math.round(v) : v, min, max) : d;

const flag = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);
const one = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
const isGroup = (g: unknown): g is [string, boolean] => Array.isArray(g) && g.length === 2 && typeof g[0] === 'string' && typeof g[1] === 'boolean';

/** O grupo recolhido ou aberto (`null`: esquece), no fim da fila dos lembrados. */
export function rememberGroup(grupos: StudioView['grupos'], name: string, shut: boolean | null): StudioView['grupos'] {
  const rest = grupos.filter((g) => g[0] !== name);
  return shut === null ? rest : [...rest, [name, shut] as [string, boolean]].slice(-STUDIO_GROUPS_MAX);
}

/** O que está guardado, conferido campo a campo (o que não serve volta ao padrão). */
export function sanitizeStudioView(raw: unknown): StudioView {
  const r = obj(raw);
  const d = STUDIO_VIEW_DEFAULT;
  const lugar = obj(r['lugar']);
  const tam = obj(r['tam']);
  const divisao = obj(r['divisao']);
  const mapa = obj(r['mapa']);
  const each = <T>(f: (k: Doca) => T): Record<Doca, T> => ({ esquerda: f('esquerda'), direita: f('direita'), embaixo: f('embaixo') });
  return {
    cores: SWATCH_SIZES.some((s) => s.value === r['cores']) ? (r['cores'] as SwatchSize) : d.cores,
    lugar: {
      cores: isDoca(lugar['cores']) ? lugar['cores'] : d.lugar.cores,
      camadas: isDoca(lugar['camadas']) ? lugar['camadas'] : d.lugar.camadas,
    },
    tam: each((k) => num(tam[k], d.tam[k], dockLimits(k).min, dockLimits(k).max)),
    divisao: each((k) => num(divisao[k], d.divisao[k], DOCK_SPLIT.min, DOCK_SPLIT.max, false)),
    mapa: each((k) => (typeof mapa[k] === 'number' && Number.isFinite(mapa[k]) ? num(mapa[k], 0, mapLimits(k).min, mapLimits(k).max) : null)),
    camadasAbertas: flag(r['camadasAbertas'], d.camadasAbertas),
    camadas: LAYER_VIEWS.some((v) => v.value === r['camadas']) ? (r['camadas'] as LayerView) : d.camadas,
    previa: flag(r['previa'], d.previa),
    previaTam: typeof r['previaTam'] === 'number' && Number.isFinite(r['previaTam']) ? num(r['previaTam'], 0, PREVIEW.min, PREVIEW.max) : null,
    reguas: flag(r['reguas'], d.reguas),
    grade: flag(r['grade'], d.grade),
    fios: flag(r['fios'], d.fios),
    pincel: num(r['pincel'], d.pincel, 1, BRUSH_MAX),
    forma: one(r['forma'], ['quadrado', 'redondo'], d.forma),
    pontilhado: one(r['pontilhado'], ['nenhum', 'par', 'impar'], d.pontilhado),
    perfeito: flag(r['perfeito'], d.perfeito),
    mancha: flag(r['mancha'], d.mancha),
    cheia: flag(r['cheia'], d.cheia),
    simetria: one(r['simetria'], ['nenhuma', 'lado', 'cima', 'ambas'], d.simetria),
    grupos: Array.isArray(r['grupos']) ? r['grupos'].filter(isGroup).slice(-STUDIO_GROUPS_MAX) : d.grupos,
  };
}

/**
 * Para onde vai a parte solta neste ponto da área da mesa (`fx` e `fy` de 0 a 1, da beirada de cima e da esquerda):
 * as faixas dos lados levam para os lados, a metade de baixo do meio leva para baixo, e o resto não muda nada.
 */
export function dockAtPoint(fx: number, fy: number): Doca | null {
  if (!(fx >= 0 && fx <= 1 && fy >= 0 && fy <= 1)) return null;
  if (fx < 0.22) return 'esquerda';
  if (fx > 0.78) return 'direita';
  return fy > 0.5 ? 'embaixo' : null;
}

export function readStudioView(): StudioView {
  return sanitizeStudioView(readJson(STUDIO_VIEW_KEY));
}

export function saveStudioView(view: StudioView): void {
  writeJson(STUDIO_VIEW_KEY, view);
}

/** Guarda só o que mudou, por cima do que está guardado agora: um ateliê noutra aba não perde o que se ajustou nele. */
export function patchStudioView(patch: Partial<StudioView>): void {
  saveStudioView({ ...readStudioView(), ...patch });
}
