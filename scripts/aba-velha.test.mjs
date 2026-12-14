// A aba desatualizada (PLANO-ABA-VELHA.md; a regra está no CLAUDE.md): uma aba aberta antes de uma atualização segue
// gravando, e o que ela grava leva junto o que a build nova pôs e ela não conhece. Para isso, cada loja que é gravada
// por mais de uma aba registra o saneamento dela (`keepsUnknown`, ou `keepsUnknownData` no IndexedDB). Este teste
// falha se uma loja nova ouvir as outras abas sem registrar o saneamento, ou se um registro que já existe sumir.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const app = join(root, 'src/app');

/**
 * O que ouve as outras abas sem ser dado que uma build nova muda: o arquivo, a chave e o porquê. Antes de pôr mais
 * um aqui: se a chave guarda dados da pessoa (e sincroniza), ela registra o saneamento, sem exceção.
 */
const FORA = [['src/app/core/backup.ts', 'KEY', 'a marca de quando a pessoa baixou o último backup: um número só, sem campos']];

/** Os registros no IndexedDB (as fichas, as anotações, as compartilhadas, os conflitos): não podem sumir. */
const NO_INDEXEDDB = [
  ['src/app/core/review-store.ts', 'SHELF_KEY[shelf]'],
  ['src/app/core/review-store.ts', 'DRAFTS_KEY'],
  ['src/app/core/review-store.ts', 'WISHES_KEY'],
  ['src/app/core/review-store.ts', 'DELETED_KEY'],
  ['src/app/core/review-store.ts', 'VERSIONS_KEY'],
  ['src/app/core/shared-store.ts', 'SHARED_KEY'],
  ['src/app/core/sync-conflicts.ts', 'CONFLICTS_KEY'],
];

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return files(path);
    return e.name.endsWith('.ts') && !e.name.endsWith('.spec.ts') ? [path] : [];
  });
}

const sources = files(app).map((path) => ({ file: relative(root, path).replace(/\\/g, '/'), text: readFileSync(path, 'utf8') }));

test('toda loja que ouve as outras abas registra o saneamento (keepsUnknown)', () => {
  const missing = [];
  for (const { file, text } of sources) {
    if (file === 'src/app/core/storage.ts') continue;
    for (const m of text.matchAll(/onOtherTab\(\s*([\w.[\]]+)/g)) {
      const key = m[1];
      if (FORA.some(([f, k]) => f === file && k === key)) continue;
      if (!text.includes(`keepsUnknown(${key},`)) missing.push(`${file}: onOtherTab(${key}) sem keepsUnknown(${key}, ...)`);
    }
  }
  assert.deepEqual(missing, [], 'uma loja nova grava numa aba velha jogando fora o que a build nova pôs: registre o saneamento');
});

test('os registros do IndexedDB continuam lá (keepsUnknownData)', () => {
  const missing = NO_INDEXEDDB.filter(([file, key]) => !sources.find((s) => s.file === file)?.text.includes(`keepsUnknownData(${key},`));
  assert.deepEqual(missing, []);
});

test('as exceções ainda existem (senão saem daqui)', () => {
  const stale = FORA.filter(([file, key]) => !sources.find((s) => s.file === file)?.text.includes(`onOtherTab(${key}`));
  assert.deepEqual(stale, []);
});
