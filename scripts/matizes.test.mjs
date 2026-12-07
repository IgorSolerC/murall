// Um matiz por família de cor (PLANO-MATIZES.md, pedido do dono em 07/dez/2026): tudo o que é de uma cor (a cartolina,
// os ícones da cartela, as colunas do Kanban, os grupos, as tags, os cards do texto, as etiquetas, as tintas de
// destaque, os Gastos) fica no matiz da cartolina dela, em OKLCH, a no máximo 5°. A luz e o croma variam; o matiz,
// não ("se não fica muito grotesco"). Este teste lê as cores fixas do site e falha se uma cor de destaque cair perto
// de uma família sem estar nela (entre 5° e 20° do matiz dela). Os materiais (madeira, kraft, ouro, vinil, os temas
// de código, as paletas da pixel art, os relógios de LED) imitam coisas de verdade e ficam de fora, com o porquê. Lê
// o #rrggbb e o rgb(); as pastas de cor e os post-its são de família (o dono, 07/dez: "TUDO padronizado").
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ler = (p) => readFileSync(join(root, p), 'utf8');

/** O matiz, a luz e o croma (OKLCH) de um #rrggbb. */
function oklch(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((c) => {
    c /= 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L, C: Math.hypot(A, B), H: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
}
const distancia = (a, b) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

const TOLERANCIA = 5;
/** Longe assim de toda família, a cor é outra (o verde-água, o azul-anil do link): não é um quase. */
const OUTRA_COR = 20;
/** Abaixo deste croma a cor é um cinza, um creme ou um papel: o matiz não se vê. */
const CROMA_MIN = 0.04;

const styles = ler('src/styles.scss');
const stock = (nome) => {
  const m = new RegExp(`--stock-${nome}:\\s*(#[0-9a-f]{6})`, 'i').exec(styles);
  assert.ok(m, `--stock-${nome} em styles.scss`);
  return m[1];
};
const NOMES = ['vermelho', 'laranja', 'amarelo', 'verde', 'azul', 'lilas', 'rosa'];
/** O matiz de cada família: o da cartolina clara. */
const FAMILIAS = Object.fromEntries(NOMES.map((f) => [f, oklch(stock(f)).H]));

function familiaMaisPerto(H) {
  let melhor = null;
  for (const [f, h] of Object.entries(FAMILIAS)) if (!melhor || distancia(H, h) < melhor.d) melhor = { f, d: distancia(H, h) };
  return melhor;
}
function confere(hex, familia, onde) {
  const { C, H } = oklch(hex);
  if (C < 0.02) return;
  assert.ok(distancia(H, FAMILIAS[familia]) <= TOLERANCIA, `${onde}: ${hex} está a ${distancia(H, FAMILIAS[familia]).toFixed(1)}° da cartolina ${familia} (${FAMILIAS[familia].toFixed(1)}°)`);
}

test('as três versões de cada cartolina (clara, pastel e escura) têm o mesmo matiz', () => {
  for (const f of NOMES) {
    confere(stock(`${f}-pastel`), f, `--stock-${f}-pastel`);
    confere(stock(`${f}-escuro`), f, `--stock-${f}-escuro`);
  }
});

test('a cartela (grupos, tags, colunas do Kanban, cores dos murais no perfil) fica no matiz da cartolina de cada cor', () => {
  const cartela = ler('shared/cartela-de-icones.ts');
  const cores = [...cartela.matchAll(/\{ id: '([a-z]+)', label: '[^']+', hex: '(#[0-9a-f]{6})'/gi)].map((m) => ({ id: m[1], hex: m[2] }));
  assert.ok(cores.length >= 8);
  const familia = { roxo: 'lilas', vinho: 'rosa' };
  for (const { id, hex } of cores) if (id !== 'cinza' && id !== 'preto') confere(hex, familia[id] ?? id, `cartela ${id}`);
  // as cópias dela (o SCSS e o perfil não leem o TS): a mesma cor, ou um tom mais fundo da mesma família
  const hexes = new Set(cores.map((c) => c.hex.toLowerCase()));
  for (const m of ler('src/app/ui/profile-walls.ts').matchAll(/^\s+\w+: '(#[0-9a-f]{6})',$/gim)) assert.ok(hexes.has(m[1].toLowerCase()), `profile-walls.ts: ${m[1]} não é da cartela`);
  const kanban = ler('src/app/ui/_kanban-kit.scss');
  for (const m of kanban.matchAll(/&\[data-cor='([a-z]+)'\] \{\s+--col-cor: (#[0-9a-f]{6});/g)) if (m[1] !== 'branco') confere(m[2], m[1], `_kanban-kit coluna ${m[1]}`);
});

test('as pastas de cor: a frente, o fundo e os fios da mesma família no matiz da cartolina dela', () => {
  const mapa = /\$papeis: \(([\s\S]*?)\n\);/.exec(ler('src/app/ui/_pasta-enfeites.scss'));
  assert.ok(mapa, '$papeis em _pasta-enfeites.scss');
  const papeis = Object.fromEntries([...mapa[1].matchAll(/^\s+'(\w+)': \(([^)]*)\)/gm)].map((m) => [m[1], [...m[2].matchAll(/#[0-9a-f]{6}/gi)].map((h) => h[0])]));
  for (const f of NOMES) {
    assert.ok(papeis[f], `pasta ${f}`);
    const [frente, fundo, ...linhas] = papeis[f];
    confere(frente, f, `pasta ${f}, a frente`);
    confere(fundo, f, `pasta ${f}, o fundo`);
    // o acento e o fio: da mesma família (um tom fundo) ou de outra, mas então no matiz dela
    for (const hex of linhas) {
      const { C, H } = oklch(hex);
      const perto = familiaMaisPerto(H);
      if (C >= CROMA_MIN && perto.d < OUTRA_COR) confere(hex, perto.f, `pasta ${f}, a linha ${hex}`);
    }
  }
});

test('os papéis dos cards do texto: cada cor no matiz da cartolina dela, e a cópia do canvas igual', () => {
  const mapa = /\$papeis-dos-cards: \(([\s\S]*?)\n\);/.exec(styles);
  assert.ok(mapa, '$papeis-dos-cards em styles.scss');
  const papeis = Object.fromEntries([...mapa[1].matchAll(/^\s+(\w+): \(([^)]*)\)/gm)].map((m) => [m[1], m[2].split(',').map((s) => s.trim())]));
  const familia = { info: 'azul', feito: 'verde', pergunta: 'amarelo', aviso: 'laranja', perigo: 'vermelho', exemplo: 'lilas', rosa: 'rosa' };
  for (const [jeito, f] of Object.entries(familia)) {
    assert.ok(papeis[jeito], jeito);
    for (const hex of papeis[jeito]) confere(hex, f, `card ${jeito}`);
  }
  // o canvas não lê CSS: a cópia em far-palette.ts tem de ser a mesma (o papel e a cor forte)
  const far = ler('src/app/ui/free-board/far-palette.ts');
  const tabela = (nome) => Object.fromEntries([...new RegExp(`${nome}[^{]*\\{([^}]*)\\}`).exec(far)[1].matchAll(/(\w+): '(#[0-9a-f]{6})'/g)].map((m) => [m[1], m[2]]));
  const papel = tabela('export const CALLOUT_HEX');
  const forte = tabela('export const CALLOUT_STRONG_HEX');
  for (const jeito of Object.keys(papeis).filter((j) => j !== 'kraft')) {
    assert.equal(papel[jeito], papeis[jeito][0], `far-palette CALLOUT_HEX.${jeito}`);
    assert.equal(forte[jeito], papeis[jeito][4], `far-palette CALLOUT_STRONG_HEX.${jeito}`);
  }
});

/**
 * Os materiais: imitam uma coisa de verdade, e a cor é a dela (o arquivo inteiro). Antes de pôr mais um aqui: se a cor
 * marca, destaca ou diz uma categoria, ela é de uma família, sem exceção.
 */
const MATERIAIS = [
  ['src/app/core/decor-art.ts', 'os enfeites desenhados (fitas, tachinhas, adesivos de papelaria)'],
  ['src/app/core/pixel-art.ts', 'as paletas da pixel art (Game Boy, PICO-8…), que são as delas'],
  ['src/app/core/paper-art.ts', 'os papéis e os rabiscos das fichas (aparência congelada)'],
  ['src/app/core/paper.ts', 'os papéis das fichas (aparência congelada)'],
  ['src/app/core/profile.ts', 'os temas do perfil'],
  ['src/app/core/clipping.ts', 'os recortes de revista da Wishlist'],
  ['src/app/core/tear.ts', 'o papel rasgado'],
  ['src/app/core/wall-physics.ts', 'as tachinhas'],
  ['src/app/ui/_profile-materials.scss', 'madeira, cortiça e couro do perfil'],
  ['src/app/ui/_formatado.scss', 'os temas do bloco de código (os dos editores, copiados)'],
  ['src/app/ui/pomodoro-dial.scss', 'os relógios do Pomodoro (tomate, LED, madeira)'],
  ['src/app/pages/pomodoro-page.scss', 'o tomate do Pomodoro'],
  ['src/app/ui/countdown.ts', 'os mostradores do contador (LED, neon)'],
  ['src/app/ui/free-board/far-look.ts', 'os mostradores do contador vistos de longe no canvas'],
  ['src/app/ui/section-logos.ts', 'os logos desenhados das seções'],
  ['src/app/ui/shelf-pieces.ts', 'as peças da prateleira'],
  ['src/app/ui/status-label.ts', 'os adesivos neon dos status'],
  ['src/app/ui/frame-picker.scss', 'as molduras'],
  ['src/app/ui/_madeira.scss', 'madeira'],
  ['src/app/ui/_vinyl.scss', 'o vinil'],
  ['src/app/ui/_regua-escolar.scss', 'a régua escolar'],
  ['src/app/ui/_divisorias.scss', 'as divisórias de plástico'],
  ['src/app/ui/wish-clip.ts', 'o recorte da Wishlist'],
  ['src/app/ui/folder-card.scss', 'a pasta manilha'],
  ['src/app/pages/extras-page.scss', 'os objetos dos Extras'],
  ['src/app/ui/pixel-look-art.ts', 'as molduras da pixel art'],
  ['src/app/ui/table-look-art.ts', 'os jeitos da tabela (papel quadriculado, planilha)'],
  ['src/app/ui/thumb-index.ts', 'o índice de dedo (papel)'],
  ['src/app/ui/verdict.ts', 'os vereditos (DESIGN.md, Harmonia de cor: fora do matiz das cartolinas de propósito)'],
  ['src/app/ui/judge-label.ts', 'o ouro do veredito'],
  ['src/app/ui/relevance-sticker.ts', 'os adesivos de revista da Wishlist'],
  ['src/app/ui/study-card-objetos.scss', 'os objetos das cartas de estudo'],
  ['src/app/pages/free-board-lab-data.ts', 'as amostras do laboratório do canvas'],
  ['src/app/ui/pdf-sheet.samples.ts', 'as amostras do PDF'],
  ['src/app/pages/api-usage/dias.ts', 'o kraft do gráfico de uso da API'],
  ['src/app/ui/spending-breakdown.ts', 'o kraft do quadro dos Gastos'],
  ['src/app/ui/profile-hero.scss', 'madeira do perfil'],
  ['src/app/ui/profile-section.scss', 'madeira do perfil'],
  ['src/app/ui/profile-walls.scss', 'a manilha das pastas do perfil'],
  ['src/app/ui/template-picker.scss', 'o kraft dos modelos'],
  ['src/app/pages/stats-page.scss', 'os confetes das estatísticas'],
  ['src/app/ui/api-requests-sheet.scss', 'o neon da folha dos pedidos'],
  ['src/app/ui/note-tag.ts', 'o kraft da tag sem cor'],
  ['src/app/ui/tag-colors.ts', 'o kraft da tag sem cor'],
  ['src/app/ui/study-card.ts', 'o kraft da carta neutra'],
];

/** As cores de material dentro de um arquivo que também tem cores de destaque: o arquivo, a cor e o porquê. */
const MATERIAIS_SOLTOS = [
  ['src/styles.scss', /#(7d5c00|3b2a00|c99a3c|f3d27a|d8ab48|e3b857|fff4c4|f7dc8a|0b7a3b|8a5200|7be39a|e8b86a|d6a73c|c3922c|a97c20|ffe68e|f5c93e|e2a91d|c28a0c|e9a800|eddec2|ae9a6c|5b2d8e|1f4fc4|8ab8ff|c9a6ff)/i, 'os vereditos, o ouro, o café e a manilha'],
  ['src/styles.scss', /#(ecdcb3|6a4818|423a2d|e2cfa8|e5cd99|f1e8d8)/i, 'o pardo e o kraft (o papel do Nota)'],
  ['src/app/ui/free-board/far-palette.ts', /#(ecdcb3|e5cd99|6a4818)/i, 'o pardo (o papel do Nota)'],
  ['src/app/ui/word-entry.scss', /#(e4b21b|ffdb52|fff0a8|ffd640|e9b820)/i, 'o ouro do selo do verbete'],
  ['src/app/ui/drill-widget.scss', /#dcb27a/i, 'o kraft da ficha do treino'],
  ['src/app/ui/review-reader.scss', /#fff3a6/i, 'o bilhete amarelo (papel)'],
  ['src/app/ui/_pasta-enfeites.scss', /#(d6c391|bea873|b8402f|8f3a1e|c09a72|a27d58|22385e|e4bd55|dcae4c)/i, 'a manilha, o kraft e o ouro da grafite (as pastas sem cor de família)'],
  ['src/styles.scss', /rgb\((120 70 0|160 105 0)\b/, 'o ouro do número estampado'],
  ['src/app/ui/word-entry.scss', /rgb\(122 90 0\b/, 'a borda do selo de ouro do verbete'],
  ['src/app/ui/draft-card.ts', /rgb\((150 105 30|205 160 60)\b/, 'o papel amarelado pelo tempo do rascunho'],
  ['src/app/ui/drill-widget.scss', /rgb\((120 100 70|255 236 200)\b/, 'o grão e o brilho do papel de arroz e do kraft'],
  ['src/app/ui/word-board.scss', /rgb\(120 100 70\b/, 'o grão do papel de arroz'],
  ['src/app/ui/word-drill.scss', /rgb\(120 100 70\b/, 'o grão do papel de arroz'],
  ['src/app/ui/word-widget.scss', /rgb\(120 100 70\b/, 'o grão do papel de arroz'],
  ['src/app/ui/search-strip.ts', /rgb\(60 40 10\b/, 'a sombra quente do papel'],
  ['src/app/ui/shelf.scss', /rgb\((255 240 210|255 232 196)\b/, 'a luz na madeira da prateleira'],
  ['src/app/ui/spending-grid.ts', /rgb\(168 131 80\b/, 'o kraft do mapa de calor dos Gastos'],
  ['src/app/ui/markup-guide.ts', /#(e43b44|ffcc00)/i, 'o exemplo de paleta da pixel art (cores do usuário)'],
  ['src/app/ui/_pasta-enfeites.scss', /#(ecd2a0|a9803f|5e4319|cfa865|3f2c0e|f7c9a6|c7764a|7f3f1f|e3a07a|4d230f|fde3db|d39488|8c4d45|f0bdb2|5a2b25|f6e29d|c99a3a|8a6420|e3c06a|6b5320)/i, 'o metal das cantoneiras (cobre, ouro rosé, ouro)'],
];

function arquivos(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return arquivos(p);
    return /\.(scss|ts)$/.test(n) && !n.endsWith('.spec.ts') ? [p] : [];
  });
}

test('nenhuma cor de destaque fica quase numa família: ou está no matiz dela, ou é outra cor', () => {
  const material = new Set(MATERIAIS.map(([f]) => f));
  const ruins = [];
  for (const caminho of [...arquivos(join(root, 'src/app')), join(root, 'src/styles.scss'), join(root, 'shared/cartela-de-icones.ts')]) {
    const rel = relative(root, caminho).replaceAll('\\', '/');
    if (material.has(rel)) continue;
    const texto = readFileSync(caminho, 'utf8');
    // o #rrggbb e o rgb(r g b …) (com ou sem vírgulas, com ou sem a transparência)
    const cores = [
      ...[...texto.matchAll(/#[0-9a-f]{6}\b/gi)].map((m) => [m[0], m[0]]),
      ...[...texto.matchAll(/rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/g)].map((m) => [m[0], `#${m.slice(1, 4).map((v) => (+v).toString(16).padStart(2, '0')).join('')}`]),
    ];
    for (const [escrita, hex] of cores) {
      if (MATERIAIS_SOLTOS.some(([f, re]) => f === rel && re.test(escrita))) continue;
      const m = [escrita];
      const { C, H } = oklch(hex);
      if (C < CROMA_MIN) continue;
      const { f, d } = familiaMaisPerto(H);
      if (d > TOLERANCIA && d < OUTRA_COR) ruins.push(`${rel}: ${m[0]} a ${d.toFixed(1)}° da cartolina ${f}`);
    }
  }
  assert.deepEqual(ruins, [], 'cores perto de uma família sem estar no matiz dela (PLANO-MATIZES.md)');
});

test('os materiais da lista existem (um arquivo que sumiu sai da lista)', () => {
  for (const [f] of MATERIAIS) assert.ok(statExiste(f), f);
});

function statExiste(f) {
  try {
    return statSync(join(root, f)).isFile();
  } catch {
    return false;
  }
}
