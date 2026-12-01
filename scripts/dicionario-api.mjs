// Gera contrato/dicionario/palavras.ts (as palavras do Dicionário Japonês para a API das AIs) do CSV do site.
// Rode depois de mudar o CSV: node scripts/dicionario-api.mjs (um teste do site falha se ficar para trás).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'src/app/core/dictionary/vocabulario-japones.csv'), 'utf8').replace(/^﻿/, '');

const rows = [];
let row = [];
let field = '';
let quoted = false;
for (let i = 0; i < src.length; i++) {
  const c = src[i];
  if (quoted) {
    if (c === '"' && src[i + 1] === '"') (field += '"'), i++;
    else if (c === '"') quoted = false;
    else field += c;
  } else if (c === '"') quoted = true;
  else if (c === ',') row.push(field), (field = '');
  else if (c === '\n') row.push(field.replace(/\r$/, '')), rows.push(row), (row = []), (field = '');
  else field += c;
}
if (field || row.length) row.push(field), rows.push(row);

const [head, ...body] = rows;
const get = (r, name) => (r[head.indexOf(name)] ?? '').trim();
const COLS = ['id', 'japones', 'leitura', 'romaji', 'portugues', 'jlpt', 'classe', 'tema', 'importancia', 'uso', 'aprendida'];
const words = body
  .filter((r) => get(r, 'id') && (get(r, 'japones') || get(r, 'leitura')))
  .sort((a, b) => Number(get(a, 'prioridade')) - Number(get(b, 'prioridade')))
  .map((r) => COLS.map((c) => get(r, c)));

const out = `/**
 * GERADO por scripts/dicionario-api.mjs do CSV do site (src/app/core/dictionary/vocabulario-japones.csv). Não edite à mão:
 * mude o CSV e rode \`node scripts/dicionario-api.mjs\`. Na ordem de estudo; cada linha: id, palavra, leitura, romaji,
 * sentido, JLPT, classe, tema, importância, uso e o dia em que a lista do site diz que ela foi aprendida.
 */
export const LINHAS_DO_DICIONARIO: readonly (readonly [string, string, string, string, string, string, string, string, string, string, string])[] = [
${words.map((w) => '  ' + JSON.stringify(w) + ',').join('\n')}
];
`;
writeFileSync(join(root, 'contrato/dicionario/palavras.ts'), out);
console.log(`${words.length} palavras em contrato/dicionario/palavras.ts (${Math.round(out.length / 1024)} kB)`);
