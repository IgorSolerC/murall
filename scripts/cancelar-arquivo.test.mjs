// Fechar o seletor de arquivo sem escolher nada manda um `cancel`, que sobe até o <dialog> em volta: a folha que ouvia
// `(cancel)` saía como se fosse o Esc, e o ateliê levava o desenho junto (14/dez/2026). Toda folha ouve o dela pelo
// `(ownCancel)` de src/app/ui/backdrop-close.ts, que só deixa passar o da própria folha.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Quem ouve o `cancel` por conta própria, e o porquê. */
const PERMITIDOS = {
  'src/app/ui/backdrop-close.ts': 'a própria diretiva',
  'src/app/ui/reactions.ts': 'ouve a folha em volta, que não é dela, e confere o alvo',
  'src/app/ui/free-board/board-editing.ts': 'ouve o seletor de arquivo, que é o alvo certo',
};

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return files(path);
    return /\.(html|ts)$/.test(e.name) && !e.name.endsWith('.spec.ts') ? [path] : [];
  });
}

const OUVE = /\(cancel\)['"]?\s*[=:]|addEventListener\(\s*['"]cancel['"]|\boncancel\s*=/;

test('toda folha ouve o Esc dela pelo (ownCancel), nunca pelo (cancel)', () => {
  const achados = files(join(root, 'src'))
    .filter((f) => OUVE.test(readFileSync(f, 'utf8')))
    .map((f) => relative(root, f).replaceAll('\\', '/'));
  assert.deepEqual(achados.filter((f) => !PERMITIDOS[f]), [], 'troque (cancel) por (ownCancel), com OwnCancel nos imports');
  // o que a lista permite ainda existe (senão sai dela)
  assert.deepEqual(achados.sort(), Object.keys(PERMITIDOS).sort());
});
