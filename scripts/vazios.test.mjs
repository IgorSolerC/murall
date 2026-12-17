// Os murais vazios num padrão só (PLANO-VAZIOS.md): todo mural sem nada à mostra (o primeiro uso, a busca que não
// achou, a pasta ou o grupo vazio, o "Tudo finalizado") é a peça ui/empty-state.ts. Este teste varre os moldes e o
// CSS e falha se alguém voltar a desenhar à mão um cartão de vazio: a cartolina com fita, o cartão do
// _sem-resultados, a folha de caderno, o cupom, o bilhete, o papel milimetrado.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const app = join(root, 'src/app');

function* files(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* files(p);
    else if (/\.(ts|html|scss)$/.test(e.name) && !e.name.endsWith('.spec.ts')) yield p;
  }
}

/** As marcas de um cartão de vazio feito à mão: cada uma foi um dos desenhos que a peça substituiu. */
const A_MAO = [
  { marca: /class="fita-vazio"/, o: 'a cartolina de vazio com fita (era do mural do colega, do Kanban da visita e da Comparação)' },
  { marca: /class="no-results cartolina/, o: 'o cartão do "nada aqui" à mão (agora <app-empty-state tom="nada">)' },
  { marca: /class="vazio cartolina/, o: 'a cartolina de vazio à mão' },
  { marca: /sem-resultados/, o: 'o mixin ui/_sem-resultados.scss, que saiu' },
  { marca: /class="acoes-vazio"/, o: 'os botões do vazio à mão (agora [vazio-acoes] na peça)' },
  { marca: /class="(?:primeiro-ficha|acoes-convite)"/, o: 'um primeiro uso à mão (o Kanban, as Pixel arts)' },
];

test('nenhum mural desenha o próprio vazio: todos usam a peça ui/empty-state.ts', () => {
  const peca = join(app, 'ui/empty-state.ts');
  const erros = [];
  for (const f of files(app)) {
    if (f === peca) continue;
    const texto = readFileSync(f, 'utf8');
    for (const { marca, o } of A_MAO) if (marca.test(texto)) erros.push(`${relative(root, f)}: ${o}`);
  }
  assert.deepEqual(erros, [], 'use <app-empty-state> (PLANO-VAZIOS.md):\n' + erros.join('\n'));
});

test('o mixin do "nada aqui" à mão não volta', () => {
  assert.equal(existsSync(join(app, 'ui/_sem-resultados.scss')), false);
});

test('a peça não traz pincel, Kalam nem botão amarelo', () => {
  const css = readFileSync(join(app, 'ui/empty-state.scss'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const proibido of ['--f-marker', '--f-hand', 'btn-ink', '--hi']) assert.ok(!css.includes(proibido), `empty-state.scss usa ${proibido}`);
});
