import { cleanRef, cleanLayerName, PIXEL_REFS_MAX } from '../pixel-layers';
import { InkGroup, PaletteName, PixelLook, normalHex, paletteWord, pixelLookWord, sanitizeInkGroups, INK_LIMIT } from '../pixel-art';
import { AseFile, MURALL_CHUNK } from './ase-file';

/**
 * O bloco do Murall no `.pxmurall` (PLANO-ASEPRITE.md, A4): um JSON com o que só o Murall tem e o Aseprite não. Sem ele,
 * o arquivo é um `.aseprite` inteiro. Campo que este site não conhece fica (`rest`): um site mais novo o escreveu.
 */
export interface MurallMeta {
  /** A paleta pelo nome ("Sweetie 16"), quando as cores são as dela ou partem dela. */
  palette?: PaletteName;
  /** Os grupos das cores, pelos números delas. */
  groups?: InkGroup[];
  /** A ordem das cores no ateliê, quando não é só a da paleta do arquivo (o RGBA e o cinza). */
  inks?: string[];
  /** As referências: a imagem guardada pelo Murall, e quantas camadas do arquivo ficam embaixo dela. */
  refs?: MurallRef[];
  /** A pessoa escolheu a grade do cabeçalho (só dito na de 16 × 16, que sem isto é a que ninguém escolheu: `fileGrid`). */
  grade?: true;
  /** As ferramentas ficam na zona da grade em que começaram. */
  zona?: true;
  /** Só no arquivo baixado: o jeito e o nome da obra. */
  look?: PixelLook;
  title?: string;
  rest?: Record<string, unknown>;
}

export interface MurallRef {
  id: string;
  name: string;
  hidden?: true;
  under: number;
  ref: { src: string; x: number; y: number; w: number; h: number; opacity: number };
  /** Só no arquivo baixado: a imagem inteira, em base64 (noutra conta o `murall://` não abre). */
  data?: string;
}

const KNOWN = new Set(['palette', 'groups', 'inks', 'refs', 'grade', 'zona', 'look', 'title']);

export function readMurall(file: AseFile): MurallMeta {
  const chunk = file.frames[0].chunks.find((c) => c.type === MURALL_CHUNK);
  if (!chunk) return {};
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(new TextDecoder().decode(chunk.data)) as Record<string, unknown>;
  } catch {
    return {};
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: MurallMeta = {};
  const palette = typeof raw['palette'] === 'string' ? paletteWord(raw['palette']) : null;
  if (palette) out.palette = palette;
  if (Array.isArray(raw['groups'])) out.groups = sanitizeInkGroups(raw['groups'] as InkGroup[], INK_LIMIT);
  if (Array.isArray(raw['inks'])) {
    const inks = raw['inks'].slice(0, INK_LIMIT).map((c) => (typeof c === 'string' ? normalHex(c) : null));
    if (inks.every((c): c is string => !!c)) out.inks = inks;
  }
  if (Array.isArray(raw['refs'])) {
    out.refs = (raw['refs'] as Record<string, unknown>[]).slice(0, PIXEL_REFS_MAX).flatMap((r) => {
      const ref = cleanRef(r?.['ref']);
      const id = typeof r?.['id'] === 'string' && /^[\w-]{1,64}$/.test(r['id']) ? r['id'] : null;
      if (!ref || !id) return [];
      const under = Number.isInteger(r['under']) ? Math.max(0, r['under'] as number) : 0;
      return [{ id, name: cleanLayerName(r['name']) || 'Referência', under, ref, ...(r['hidden'] === true ? { hidden: true as const } : {}), ...(typeof r['data'] === 'string' ? { data: r['data'] } : {}) }];
    });
  }
  if (raw['grade'] === true) out.grade = true;
  if (raw['zona'] === true) out.zona = true;
  const look = typeof raw['look'] === 'string' ? pixelLookWord(raw['look']) : null;
  if (look) out.look = look;
  if (typeof raw['title'] === 'string') out.title = raw['title'];
  const rest = Object.fromEntries(Object.entries(raw).filter(([k]) => !KNOWN.has(k)));
  if (Object.keys(rest).length) out.rest = rest;
  return out;
}

/** O arquivo com o bloco do Murall trocado (no fim do primeiro frame); sem nada a dizer, sem bloco. */
export function withMurall(file: AseFile, meta: MurallMeta): AseFile {
  const { rest, ...own } = meta;
  const data = { ...rest, ...own };
  const chunks = file.frames[0].chunks.filter((c) => c.type !== MURALL_CHUNK);
  if (Object.keys(data).length) chunks.push({ type: MURALL_CHUNK, data: new TextEncoder().encode(JSON.stringify(data)) });
  return { header: file.header, frames: [{ ...file.frames[0], chunks }, ...file.frames.slice(1)] };
}
