// Fotografa o texto da mesma anotação nas três telas (a leitura maximizada, o editor Visual e a cartolina do mural)
// nas mesmas condições (a mesma largura de coluna, o mesmo fundo liso, a mesma unidade da folha, sem giro nem
// esmaecido) e compara pixel a pixel com a leitura (a régua). Pedido do dono em 08/dez: "Faça print dos 3 com cores
// de fundo iguais e tamanhos de fonte iguais e identifique pela diferença dos pixels se esta tudo certo".
//   node scripts/texto-unico-pixels.mjs <porta> <prefixo> [pc|cel]      (env SO=visual,cartolina; TEXTO=<a nota>; PENDURA=1; FOLHA=1.14rem e
//   COLUNA=684: outra unidade e outra coluna nas três)
// Saída em .angular/texto-unico/medidas/: <prefixo>-px-{leitura,visual,cartolina}.png, <prefixo>-px-dif-<tela>.png (o
// que difere em vermelho por cima da leitura apagada) e, no console, quantos pixels diferem e em que faixas (com a linha
// da leitura). Outros modos: STOCK=<cartolina> (o papel da nota); LAB=1 (o Editar no lugar: a anotação aberta como
// está, antes e depois do Editar, a mesma região; com FOTOS=1, a tela escrevendo em 2x); MURAL=1 (as fichas no mural, em
// 2x); TELA_CHEIA=<seletor> (o Visual em tela cheia); SONDA_L, SONDA, SONDA_C=<arquivo .js> (o que medir na leitura,
// no Visual e na cartolina). Ver PLANO-TEXTO-UNICO.md, D7, e o CLAUDE.md da raiz.
import { build } from 'esbuild';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => existsSync(p));
const porta = process.argv[2] ?? '4843';
const prefixo = process.argv[3] ?? 'px';
const cel = process.argv[4] === 'cel';
const out = join(root, '.angular/texto-unico/medidas');
mkdirSync(out, { recursive: true });
const so = (process.env.SO ?? 'visual,cartolina').split(',');
/** A largura da coluna de texto, igual nas três (a do celular cabe na tela de 390). */
const COLUNA = Number(process.env.COLUNA) || (cel ? 330 : 600);
/** A unidade da folha nas três (FOLHA=1.14rem: a do Visual em tela cheia, para ver o que cresce junto). */
const FOLHA = process.env.FOLHA ?? '1rem';
/** O papel em volta: o bastante para o número pendurado (PENDURA=1) caber na foto. */
const BEIRA = 48;

const tmp = mkdtempSync(join(tmpdir(), 'texto-unico-'));
const bundle = join(tmp, 'samples.mjs');
await build({ entryPoints: [join(root, 'src/app/ui/pdf-sheet.samples.ts')], bundle: true, format: 'esm', platform: 'node', outfile: bundle, logLevel: 'error' });
const { pdfSampleText, PDF_SAMPLE_CARD, PDF_REMINDER_SAMPLE } = await import(pathToFileURL(bundle).href);
rmSync(tmp, { recursive: true, force: true });

const TEXTO = process.env.TEXTO ?? pdfSampleText();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const day = '2026-10-24';
const note = (id, name, text) => ({ id, kind: 'anotacoes', game: { name }, text, tags: [], completedAt: day, createdAt: `${day}T10:00:00.000Z`, updatedAt: `${day}T10:00:00.000Z`, private: true, stock: process.env.STOCK ?? 'creme' });
const notes = [note('amostra-tudo', 'Viagem a Lisboa', TEXTO), note(PDF_SAMPLE_CARD.id, PDF_SAMPLE_CARD.title, PDF_SAMPLE_CARD.text)];
const R = PDF_REMINDER_SAMPLE;
const calendar = { reminders: [{ id: R.id, title: R.title, date: R.date, time: R.time, color: 'azul', notes: [], skip: [], createdAt: `${day}T10:00:00.000Z`, at: `${day}T10:00:00.000Z` }], removed: {} };

const perfil = mkdtempSync(join(out, 'perfil-'));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, userDataDir: perfil, args: ['--no-first-run', '--hide-scrollbars', '--font-render-hinting=none', '--disable-lcd-text'] });

async function abre() {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('ERRO', e.message));
  // alta o bastante para a nota inteira caber sem rolar (a foto é da caixa do texto, sem recortes)
  await page.setViewport(cel ? { width: 390, height: 9000, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1440, height: 9000, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument(
    (n, c) => {
      Object.defineProperty(navigator, 'serviceWorker', { get: () => undefined });
      if (localStorage.getItem('texto-unico:semeado')) return;
      localStorage.setItem('texto-unico:semeado', '1');
      localStorage.setItem('mural-de-jogos:mural:v1', '"anotacoes"');
      localStorage.setItem('mural-de-jogos:anotacoes:v1', n);
      localStorage.setItem('meu-mural:calendario:v1', c);
    },
    JSON.stringify(notes),
    JSON.stringify(calendar),
  );
  await page.goto(`http://localhost:${porta}/#/anotacoes`, { waitUntil: 'networkidle2', timeout: 120000 });
  await page.waitForSelector('app-review-card', { timeout: 60000 });
  await wait(1500);
  return page;
}

/** Abre a anotação de amostra (de novo, se o clique chegou antes do mural acordar). */
async function abreNota(page) {
  for (let vez = 0; vez < 5; vez++) {
    await page.evaluate(() => {
      const c = [...document.querySelectorAll('app-review-card')].find((c) => c.textContent.includes('Viagem a Lisboa'));
      c?.querySelector('button.hit')?.click();
    });
    if (await page.waitForSelector('dialog[open]', { timeout: 6000 }).catch(() => null)) return;
  }
  console.log('a anotação não abriu');
}

/**
 * Deixa a caixa do texto `sel` nas condições da foto e a fotografa: a coluna de COLUNA px com BEIRA de papel dos
 * lados, o fundo liso, a unidade da folha 1rem (a mesma letra nas três), sem giro, sem escala, sem esmaecer, sem
 * teto de altura (nem nela nem em volta), sem cursor. Devolve as linhas (o texto e o alto de cada uma), para dar
 * nome às faixas que diferem.
 */
async function fotografa(page, sel, arquivo) {
  const ok = await page.evaluate(
    (sel, COLUNA, BEIRA, pendura, FOLHA) => {
      const box = document.querySelector(sel);
      if (!box) return false;
      document.activeElement?.blur?.();
      getSelection()?.removeAllRanges();
      // só o texto na foto: o que mora em volta (o sumário, os comentários, um aviso) some sem mudar o lugar de nada
      box.classList.add('px-foto');
      const st = document.createElement('style');
      st.textContent = `*{caret-color:transparent!important;transition:none!important;animation:none!important}body *:not(.px-foto, .px-foto *){visibility:hidden!important}.px-foto{visibility:visible!important}*:has(.px-foto){zoom:1!important}`;
      document.head.append(st);
      for (let e = box.parentElement; e; e = e.parentElement) {
        for (const [k, v] of [['transform', 'none'], ['rotate', 'none'], ['scale', 'none'], ['zoom', '1'], ['max-height', 'none'], ['overflow', 'visible'], ['contain', 'none'], ['mask', 'none'], ['-webkit-mask', 'none'], ['filter', 'none']]) e.style.setProperty(k, v, 'important');
      }
      const forca = {
        '--folha': FOLHA,
        '--folha-escala': String(parseFloat(FOLHA)),
        '--e-texto': '1',
        '--lista-pendura': pendura,
        width: COLUNA + 'px',
        'min-width': '0',
        'max-width': 'none',
        'box-sizing': 'content-box',
        flex: 'none',
        height: 'auto',
        'min-height': '0',
        'max-height': 'none',
        overflow: 'visible',
        padding: `6px ${BEIRA}px`,
        margin: '0',
        background: '#fbf7ee',
        'background-image': 'none',
        'box-shadow': 'none',
        border: '0',
        'border-radius': '0',
        transform: 'none',
        rotate: 'none',
        scale: 'none',
        mask: 'none',
        '-webkit-mask': 'none',
        filter: 'none',
        opacity: '1',
        'line-clamp': 'none',
        '-webkit-line-clamp': 'none',
      };
      for (const [k, v] of Object.entries(forca)) box.style.setProperty(k, v, 'important');
      return true;
    },
    sel,
    COLUNA,
    BEIRA,
    process.env.PENDURA ?? '0',
    FOLHA,
  );
  if (!ok) return null;
  await wait(1200);
  // a caixa no pixel inteiro: a letra num lugar fracionário é rasterizada de outro jeito (e cada pixel da borda dela muda)
  await page.evaluate((sel) => {
    const box = document.querySelector(sel);
    box.style.setProperty('position', 'relative', 'important');
    const r = box.getBoundingClientRect();
    const fx = r.left - Math.floor(r.left), fy = r.top - Math.floor(r.top);
    box.style.setProperty('left', -fx + 'px', 'important');
    box.style.setProperty('top', -fy + 'px', 'important');
  }, sel);
  await wait(300);
  const info = await page.evaluate((sel) => {
    const box = document.querySelector(sel);
    const r = box.getBoundingClientRect();
    const linhas = [];
    const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    let visto = null;
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      if (!t.textContent.trim() || t.parentElement === visto) continue;
      visto = t.parentElement;
      const rr = t.parentElement.getBoundingClientRect();
      linhas.push({ y: Math.round(rr.top - r.top), texto: t.parentElement.textContent.trim().slice(0, 40) });
    }
    return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: box.scrollHeight, linhas };
  }, sel);
  await page.screenshot({ path: arquivo, clip: { x: info.x, y: info.y, width: info.w, height: info.h }, captureBeyondViewport: true });
  return info;
}

const nome = (s) => join(out, `${prefixo}${cel ? '-cel' : ''}-px-${s}`);
const fotos = {};

{
  const page = await abre();
  await abreNota(page);
  await page.waitForSelector('dialog[open].lendo .text, dialog[open] .lendo .text', { timeout: 30000 }).catch(() => {});
  await wait(2500);
  // o que a leitura recolhe e a escrita mostra (D4): as tarefas feitas abertas
  await page.evaluate(() => {
    // só as da nota (D4): a de dentro de um widget (a Nota colada) fica recolhida, como no Visual
    document.querySelectorAll('dialog[open] .text .resumo-btn').forEach((b) => b.closest('app-note-widget') || b.click());
    // e os cards que começam fechados (a escrita os mostra abertos)
    document.querySelectorAll('dialog[open] .text details.cartao:not([open])').forEach((d) => {
      d.open = true;
      // a setinha fica como a do fechado (é o que a escrita mostra: o card que começa fechado na leitura)
      d.querySelector('.cartao-seta')?.style.setProperty('rotate', '-90deg', 'important');
    });
  });
  await wait(800);
  fotos.leitura = await fotografa(page, 'dialog[open].lendo .text, dialog[open] .lendo .text', nome('leitura.png'));
  console.log('leitura', fotos.leitura ? `${fotos.leitura.w}×${fotos.leitura.h}` : 'não achou');
  if (process.env.SONDA_L) console.log(JSON.stringify(await page.evaluate(readFileSync(process.env.SONDA_L, 'utf8')), null, 1));
  await page.close();
}
// LAB=1: o laboratório (rodada 5). A anotação aberta como está, sem forçar nada; a foto da região do texto antes do
// Editar e a mesma região depois dele, comparadas pixel a pixel (nenhuma linha pode se mexer)
if (process.env.LAB) {
  const page = await abre();
  await abreNota(page);
  await page.waitForSelector('dialog[open] .lendo .text, dialog[open].lendo .text', { timeout: 30000 }).catch(() => {});
  await wait(3000);
  // o que a escrita mostra e a leitura não (D4): os cards que começam fechados, abertos; e sem o cursor
  await page.evaluate(() => {
    document.querySelectorAll('dialog[open] .text details.cartao:not([open])').forEach((d) => {
      d.open = true;
      d.querySelector('.cartao-seta')?.style.setProperty('rotate', '-90deg', 'important');
    });
    const st = document.createElement('style');
    st.textContent = '*{caret-color:transparent!important;transition:none!important;animation:none!important}';
    document.head.append(st);
  });
  await wait(800);
  const regiao = await page.evaluate(() => {
    const t = document.querySelector('dialog[open] .text');
    const r = t.getBoundingClientRect();
    // com a margem da esquerda: os números e as caixinhas das listas penduram nela
    return { x: Math.max(0, Math.floor(r.left) - 80), y: Math.floor(r.top), width: Math.ceil(r.width) + Math.min(80, Math.floor(r.left)), height: Math.floor(Math.min(r.height, innerHeight - r.top)) };
  });
  const sonda = () => page.evaluate(() => {
    const t = document.querySelector('dialog[open] .text, dialog[open] .texto-no-lugar');
    const rolam = [];
    for (let e = t; e; e = e.parentElement) if (e.scrollTop) rolam.push(e.tagName + '.' + [...e.classList].join('.') + ':' + e.scrollTop);
    const irmaos = [...(t.parentElement?.children ?? [])].map((c) => c.className.toString().slice(0, 30) + ':' + Math.round(c.getBoundingClientRect().top) + '/' + Math.round(c.getBoundingClientRect().height));
    return { top: t.getBoundingClientRect().top, rolam, irmaos, win: scrollY };
  });
  if (process.env.SONDA_LAB) console.log('antes', JSON.stringify(await sonda()));
  await page.screenshot({ path: nome('lab-antes.png'), clip: regiao });
  await page.evaluate(() => [...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent.trim() === 'Editar')?.click());
  await page.waitForSelector('dialog[open] .texto-no-lugar .vis-folha > .ProseMirror', { timeout: 30000 }).catch(() => console.log('sem o Visual no lugar'));
  await wait(3500);
  await page.evaluate(() => { document.activeElement?.blur?.(); getSelection()?.removeAllRanges(); });
  await wait(600);
  if (process.env.SONDA_LAB) console.log('depois', JSON.stringify(await sonda()));
  await page.screenshot({ path: nome('lab-depois.png'), clip: regiao });
  const onde = await page.evaluate(() => {
    const a = document.querySelector('dialog[open] .texto-no-lugar .ProseMirror')?.getBoundingClientRect();
    return a ? [a.left, a.top, a.width] : null;
  });
  console.log('antes', JSON.stringify(regiao), 'Visual em', JSON.stringify(onde));
  // FOTOS=1: a tela como se vê, escrevendo (2x): no alto e no meio da nota
  if (process.env.FOTOS) {
    await page.setViewport(cel ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1440, height: 900, deviceScaleFactor: 2 });
    await wait(1500);
    await page.screenshot({ path: nome('lab-tela-alto.png') });
    await page.evaluate(() => { const b = document.querySelector('dialog[open] .body'); b.scrollTop = b.scrollHeight * 0.42; });
    await wait(1200);
    await page.screenshot({ path: nome('lab-tela-meio.png') });
    await page.evaluate(() => { const b = document.querySelector('dialog[open] .body'); b.scrollTop = b.scrollHeight; });
    await wait(1200);
    await page.screenshot({ path: nome('lab-tela-fim.png') });
  }
  fotos.leitura = { w: regiao.width, h: regiao.height, linhas: [] };
  fotos.lab = { w: regiao.width, h: regiao.height };
  writeFileSync(nome('leitura.png'), readFileSync(nome('lab-antes.png')));
  writeFileSync(nome('lab.png'), readFileSync(nome('lab-depois.png')));
  await page.close();
}
// MURAL=1: as duas fichas como estão no mural (fotos 2x, para olhar de perto), sem forçar nada
if (process.env.MURAL) {
  const page = await abre();
  await page.setViewport(cel ? { width: 390, height: 1400, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { width: 1440, height: 1200, deviceScaleFactor: 2 });
  await wait(2500);
  const fichas = await page.$$('app-review-card');
  for (const [i, f] of fichas.entries()) {
    const r = await f.evaluate((e) => { const b = e.getBoundingClientRect(); return { x: b.left + scrollX - 24, y: b.top + scrollY - 24, width: b.width + 48, height: b.height + 48 }; });
    if (r.width < 60 || r.height < 60) continue;
    await page.screenshot({ path: nome(`mural-${i}.png`), clip: r, captureBeyondViewport: true });
    const alto = await f.evaluate((e) => [e.getBoundingClientRect().height, e.querySelector('.nota-texto')?.getBoundingClientRect().height]);
    console.log('ficha', i, nome(`mural-${i}.png`), JSON.stringify(alto));
  }
  await browser.close();
  process.exit(0);
}
if (so.includes('visual')) {
  const page = await abre();
  await abreNota(page);
  await wait(2000);
  await page.evaluate(() => [...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent.trim() === 'Editar')?.click());
  await page.waitForSelector('.vis-folha > .ProseMirror', { timeout: 30000 }).catch(() => console.log('sem o Visual'));
  await wait(3000);
  // TELA_CHEIA=<seletor>: o Visual em tela cheia (a folha maior, os widgets na razão dela), uma foto da tela com o que o
  // seletor acha no alto (para olhar, não para comparar)
  if (process.env.TELA_CHEIA) {
    await page.evaluate(() => document.querySelector('button[aria-label="Tela cheia"]')?.click());
    await wait(2500);
    await page.evaluate((sel) => document.querySelector(`.vis-grande ${sel}`)?.scrollIntoView({ block: 'start' }), process.env.TELA_CHEIA);
    await wait(1500);
    await page.screenshot({ path: nome('tela-cheia.png') });
    console.log('tela cheia', nome('tela-cheia.png'));
    process.exit(0);
  }
  fotos.visual = await fotografa(page, '.vis-folha > .ProseMirror', nome('visual.png'));
  console.log('visual', fotos.visual ? `${fotos.visual.w}×${fotos.visual.h}` : 'não achou');
  // SONDA=<arquivo .js>: uma expressão avaliada no Visual depois da foto, impressa (para achar a causa de uma diferença)
  if (process.env.SONDA) console.log(JSON.stringify(await page.evaluate(readFileSync(process.env.SONDA, 'utf8')), null, 1));
  await page.close();
}
if (so.includes('cartolina')) {
  const page = await abre();
  await abreNota(page);
  await wait(2000);
  await page.evaluate(() => document.querySelector('dialog[open] .ver-cartolina')?.click());
  await wait(2500);
  // as feitas abertas como na leitura (D4), só as da nota
  await page.evaluate(() => {
    document.querySelectorAll('dialog[open] app-review-card .resumo-btn').forEach((b) => b.closest('app-note-widget') || b.click());
    document.querySelectorAll('dialog[open] app-review-card details.cartao:not([open])').forEach((d) => {
      d.open = true;
      d.querySelector('.cartao-seta')?.style.setProperty('rotate', '-90deg', 'important');
    });
  });
  await wait(800);
  fotos.cartolina = await fotografa(page, 'dialog[open] app-review-card .texto-inteiro, dialog[open] app-review-card .nota-texto', nome('cartolina.png'));
  console.log('cartolina', fotos.cartolina ? `${fotos.cartolina.w}×${fotos.cartolina.h}` : 'não achou');
  if (process.env.SONDA_C) console.log(JSON.stringify(await page.evaluate(readFileSync(process.env.SONDA_C, 'utf8')), null, 1));
  await page.close();
}

// a comparação, numa página em branco: as duas fotos num canvas, pixel a pixel (um canal que mude mais de 24 conta;
// abaixo disso é o serrilhado da letra)
const cmp = await browser.newPage();
const b64 = (f) => 'data:image/png;base64,' + readFileSync(f).toString('base64');
for (const tela of ['visual', 'cartolina', 'lab']) {
  if (!fotos[tela] || !fotos.leitura) continue;
  const r = await cmp.evaluate(
    async (a, b) => {
      const img = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = src; });
      const [ia, ib] = await Promise.all([img(a), img(b)]);
      const w = Math.max(ia.width, ib.width), h = Math.max(ia.height, ib.height);
      const px = (i) => { const c = new OffscreenCanvas(w, h); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(i, 0, 0); return x.getImageData(0, 0, w, h).data; };
      const da = px(ia), db = px(ib);
      const c = new OffscreenCanvas(w, h); const x = c.getContext('2d'); const o = x.createImageData(w, h);
      let dif = 0; const linhas = new Uint32Array(h);
      for (let k = 0; k < da.length; k += 4) {
        const d = Math.max(Math.abs(da[k] - db[k]), Math.abs(da[k + 1] - db[k + 1]), Math.abs(da[k + 2] - db[k + 2]));
        if (d > 24) { dif++; linhas[(k / 4 / w) | 0]++; o.data[k] = 220; o.data[k + 1] = 20; o.data[k + 2] = 20; o.data[k + 3] = 255; }
        else { const g = 255 - (255 - (da[k] + da[k + 1] + da[k + 2]) / 3) * 0.25; o.data[k] = o.data[k + 1] = o.data[k + 2] = g; o.data[k + 3] = 255; }
      }
      x.putImageData(o, 0, 0);
      const blob = await c.convertToBlob();
      const url = await new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(blob); });
      // as faixas de linhas da foto que diferem
      const faixas = []; let ini = -1;
      for (let y = 0; y <= h; y++) { const tem = y < h && linhas[y] > 0; if (tem && ini < 0) ini = y; if (!tem && ini >= 0) { faixas.push([ini, y - 1]); ini = -1; } }
      return { w, h, dif, total: w * h, faixas, png: url, mesmas: ia.width === ib.width && ia.height === ib.height };
    },
    b64(nome('leitura.png')),
    b64(nome(tela + '.png')),
  );
  writeFileSync(nome('dif-' + tela + '.png'), Buffer.from(r.png.split(',')[1], 'base64'));
  const escala = cel ? 2 : 1;
  const linhaEm = (y) => fotos.leitura.linhas.filter((l) => l.y * escala <= y + 2).sort((a, b) => b.y - a.y)[0]?.texto ?? '(topo)';
  console.log(`\n${tela} × leitura: ${r.dif} pixels diferentes de ${r.total} (${((r.dif / r.total) * 100).toFixed(3)}%)` + (r.mesmas ? '' : `; tamanhos ${fotos.leitura.w}×${fotos.leitura.h} e ${fotos[tela].w}×${fotos[tela].h}`));
  for (const [a, z] of r.faixas.slice(0, 40)) console.log(`  y ${String(a).padStart(5)}–${String(z).padEnd(5)} ${linhaEm(a)}`);
  if (r.faixas.length > 40) console.log(`  … e mais ${r.faixas.length - 40} faixas`);
}

await browser.close();
rmSync(perfil, { recursive: true, force: true });
