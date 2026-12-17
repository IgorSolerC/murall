// Os títulos sem fita-crepe (o cartão "Remover títulos de durex antigos", 17/dez/2026): o nome da página mora na linha
// do nome, na parede (ui/page-title.ts: a caneta e o fio da cor da parte); a seção, na cabeça das seções da parede
// (ui/section-head.ts); o placar dos jogos, em `.titulo-na-parede`. Este teste falha se a fita-crepe de título voltar.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function* files(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* files(p);
    else if (/\.(ts|html|scss)$/.test(e.name)) yield p;
  }
}

test('nenhuma tela usa a fita-crepe de título (tape-label)', () => {
  const erros = [];
  for (const dir of ['src', 'projects', 'shared']) {
    for (const f of files(join(root, dir))) if (readFileSync(f, 'utf8').includes('tape-label')) erros.push(relative(root, f));
  }
  assert.deepEqual(erros, [], 'o título vai na linha do nome (ui/page-title.ts) ou na cabeça da seção (ui/section-head.ts)');
});
