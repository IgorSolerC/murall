import { readJson, writeJson } from './storage';

/**
 * Como a pessoa deixou o ateliê da pixel art arrumado (PLANO-ATELIE-LAYOUT.md): o tamanho das pastilhas. É só da vista,
 * deste aparelho (`meu-mural:atelie:vista:v1`, sai na limpeza do logout): nada disto entra no desenho nem sincroniza.
 */

/** O tamanho das pastilhas da paleta. */
export type SwatchSize = 'pequenas' | 'medias' | 'grandes';

export interface StudioView {
  cores: SwatchSize;
}

export const STUDIO_VIEW_KEY = 'meu-mural:atelie:vista:v1';

export const STUDIO_VIEW_DEFAULT: StudioView = { cores: 'medias' };

export const SWATCH_SIZES: readonly { value: SwatchSize; label: string }[] = [
  { value: 'pequenas', label: 'Cores pequenas' },
  { value: 'medias', label: 'Cores médias' },
  { value: 'grandes', label: 'Cores grandes' },
];

/** O que está guardado, conferido campo a campo (o que não serve volta ao padrão). */
export function sanitizeStudioView(raw: unknown): StudioView {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const d = STUDIO_VIEW_DEFAULT;
  return {
    cores: SWATCH_SIZES.some((s) => s.value === r['cores']) ? (r['cores'] as SwatchSize) : d.cores,
  };
}

export function readStudioView(): StudioView {
  return sanitizeStudioView(readJson(STUDIO_VIEW_KEY));
}

export function saveStudioView(view: StudioView): void {
  writeJson(STUDIO_VIEW_KEY, view);
}
