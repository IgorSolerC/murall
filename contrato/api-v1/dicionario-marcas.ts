/**
 * As marcas do Dicionário Japonês no espelho da API (PLANO-WIDGETS-DICIONARIO.md, seção 5). À parte de
 * contrato/api-v1/dicionario.ts, que traz as palavras: o site manda as marcas sem carregar o dicionário.
 */

/** O id (e o tipo) da linha das marcas no espelho. */
export const MARCAS_DO_DICIONARIO = 'marcas-dicionario';

/**
 * As marcas como o site as manda: se a lista do site vale para a conta (`lista`) e o que a pessoa marcou por cima. A
 * palavra sem marca vale o que a lista diz.
 */
export interface MarcasDoDicionarioV1 {
  lista: boolean;
  marcas: { id: string; aprendida?: boolean; dia?: string; favorita?: true }[];
}

const DIA = /^\d{4}-\d{2}-\d{2}$/;

/** As marcas que o site mandou, conferidas; null, a forma não serve. */
export function conferirMarcas(raw: unknown): MarcasDoDicionarioV1 | null {
  const r = raw as Record<string, unknown> | null;
  if (!r || typeof r !== 'object' || typeof r['lista'] !== 'boolean' || !Array.isArray(r['marcas']) || r['marcas'].length > 20_000) return null;
  const marcas: MarcasDoDicionarioV1['marcas'] = [];
  for (const m of r['marcas'] as Record<string, unknown>[]) {
    if (!m || typeof m['id'] !== 'string' || !/^[\w-]{1,64}$/.test(m['id'])) return null;
    marcas.push({
      id: m['id'],
      ...(typeof m['aprendida'] === 'boolean' ? { aprendida: m['aprendida'] } : {}),
      ...(typeof m['dia'] === 'string' && DIA.test(m['dia']) ? { dia: m['dia'] } : {}),
      ...(m['favorita'] === true ? { favorita: true as const } : {}),
    });
  }
  return { lista: r['lista'], marcas };
}
