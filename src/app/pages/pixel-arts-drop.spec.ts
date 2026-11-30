import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ViewTransitions } from '../core/view-transitions';
import { provideZonelessChangeDetection } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { inkOf } from '../core/pixel-art';
import { PixelFolders } from '../core/pixel-folders';
import { PixelPiece, pixelArtOf } from '../core/pixel-gallery';
import { PixelGallery } from '../core/pixel-gallery-store';
import { PIXEL_PREFS_KEY } from '../core/pixel-gallery-view';
import { Toasts } from '../ui/toast';
import { PixelArtsPage, droppedText, progressLine, skipsOf } from './pixel-arts-page';
import { LOTE_MAX } from '../core/import-queue';
import { PIXEL_GALLERY_MAX } from '../core/pixel-gallery';
import { expectEtiquetaPadrao } from '../testing/etiqueta-acoes.spec';

/** Soltar imagens do computador na galeria (PLANO-SOLTAR-IMAGENS.md, rodada 3). */

const at = (h: number) => new Date(Date.UTC(2026, 10, 24, h)).toISOString();
const piece = (id: string, title: string, extra: Partial<PixelPiece> = {}): PixelPiece => ({ id, title, art: ['2x2', '12/21'], createdAt: at(1), at: at(1), ...extra });

const COLORS: Record<string, string> = { k: '#14121e', r: '#e43b44', y: '#fee761' };
const HEART = ['.kk.kk.', 'krrkrrk', 'krryrrk', 'krrrrrk', '.krrrk.', '..krk..', '...k...'];

/** Um PNG de verdade: cada caractere um ponto de `k` × `k` pixels (o "." é o transparente). */
function png(rows: string[], name: string, k = 1): Promise<File> {
  const c = document.createElement('canvas');
  c.width = rows[0].length * k;
  c.height = rows.length * k;
  const g = c.getContext('2d')!;
  rows.forEach((r, y) =>
    [...r].forEach((ch, x) => {
      if (ch === '.') return;
      g.fillStyle = COLORS[ch];
      g.fillRect(x * k, y * k, k, k);
    }),
  );
  return new Promise((res) => c.toBlob((b) => res(new File([b!], name, { type: 'image/png' })), 'image/png'));
}

describe('soltar imagens do computador na galeria de pixel arts', () => {
  let host: HTMLElement;
  let gallery: PixelGallery;
  let fixture: ComponentFixture<PixelArtsPage>;
  let bichos: string;

  async function settle(): Promise<void> {
    for (let i = 0; i < 4; i++) {
      await new Promise((r) => setTimeout(r, 0));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      TestBed.tick();
    }
  }
  async function mount(): Promise<void> {
    fixture = TestBed.createComponent(PixelArtsPage);
    host = fixture.nativeElement;
    document.body.appendChild(host);
    await settle();
  }
  /** O arrastar do navegador com os arquivos, até o ponto do elemento. */
  function drag(type: 'dragenter' | 'dragover' | 'drop', el: Element, files: File[]): DragEvent {
    const data = new DataTransfer();
    for (const f of files) data.items.add(f);
    const r = el.getBoundingClientRect();
    const e = new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data, clientX: r.left + r.width / 2, clientY: r.top + Math.min(r.height / 2, 40) });
    el.dispatchEvent(e);
    return e;
  }
  /** Espera as imagens serem lidas (o createImageBitmap é de verdade). */
  async function until(ok: () => boolean): Promise<void> {
    for (let i = 0; i < 60 && !ok(); i++) await settle();
  }
  const toast = () => TestBed.inject(Toasts).current();

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(PIXEL_PREFS_KEY, JSON.stringify({ vista: 'grade' }));
    // a troca direta, sem a View Transition de verdade (como nas specs da parede): uma transição ainda no meio quando a página
    // de um teste sai e a do outro começa derruba o Chrome sem tela
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideRouter([]), { provide: ViewTransitions, useValue: { run: (change: () => void) => change() } }] });
    gallery = TestBed.inject(PixelGallery);
    gallery.state.set({ pieces: [piece('pa', 'Gato')], removed: {} });
    bichos = TestBed.inject(PixelFolders).create(null, 'Bichos')!.id;
  });

  afterEach(async () => {
    host?.remove();
    TestBed.inject(Toasts).dismiss();
    await TestBed.inject(Router).navigate([], { queryParams: {} });
    localStorage.clear();
  });

  it('o aviso diz quantas chegaram, onde, e o que ficou de fora', () => {
    expect(droppedText([{ title: 'Mario' }], null, { others: 0, broken: 0, big: 0 })).toBe('“Mario” chegou à galeria.');
    expect(droppedText([{ title: '' }, { title: 'b' }], 'Bichos', { others: 1, broken: 0, big: 2, blank: 0, full: 0 })).toBe('2 pixel arts chegaram em Bichos (1 não é imagem, 2 são grandes demais).');
    expect(droppedText([], null, { others: 0, broken: 1, big: 0, blank: 1, full: 3 })).toBe('Nenhuma imagem virou pixel art (1 não abriu, 1 é toda transparente, 3 não couberam: a galeria encheu).');
  });

  it('arrastando imagens por cima, a parede acende e a etiqueta diz para onde vão; soltar traz com o nome do arquivo e as cores dela', async () => {
    await mount();
    const wall = host.querySelector('.grade')!;
    const file = await png(HEART, 'Coração vermelho.png');
    expect(drag('dragover', wall, [file]).defaultPrevented).toBeTrue();
    expect(wall.hasAttribute('data-alvo')).toBeTrue();
    expect(host.querySelector('.arrasto-dica')!.textContent).toBe('Trazer a imagem para a galeria');
    drag('drop', wall, [file]);
    expect(wall.hasAttribute('data-alvo')).toBeFalse();
    expect(host.querySelector('.arrasto-dica')).toBeNull();
    await until(() => gallery.count() === 2);
    const made = gallery.pieces().find((p) => p.title === 'Coração vermelho')!;
    const art = pixelArtOf(made);
    expect([art.w, art.h, art.palette]).toEqual([7, 7, 'propria']);
    expect(inkOf(art.palette, art.colors).slice(1, 4)).toEqual(['#14121e', '#e43b44', '#fee761']);
    expect(made.folder).toBeUndefined();
    expect(toast()?.text).toBe('“Coração vermelho” chegou à galeria.');
    // o Desfazer tira o que chegou
    toast()!.action!.run();
    await settle();
    expect(gallery.count()).toBe(1);
  });

  it('soltar numa pasta guarda nela, e a parede vai até ela', async () => {
    await mount();
    const card = host.querySelector(`app-folder-card[data-pasta="${bichos}"]`)!;
    const files = [await png(HEART, 'um.png'), await png(['rr', 'ry'], 'dois.png')];
    drag('dragover', card, files);
    expect(card.hasAttribute('data-alvo')).toBeTrue();
    expect(host.querySelector('.arrasto-dica')!.textContent).toBe('Trazer 2 imagens para Bichos');
    drag('drop', card, files);
    await until(() => gallery.count() === 3);
    expect(gallery.pieces().filter((p) => p.folder === bichos).map((p) => p.title).sort()).toEqual(['dois', 'um']);
    await settle();
    expect(toast()?.text).toBe('2 pixel arts chegaram em Bichos.');
    expect(host.querySelector('app-folder-path')?.textContent).toContain('Bichos');
  });

  /** A folha das grandes, aberta. */
  const sheet = () => document.querySelector<HTMLDialogElement>('app-pixel-drop-sheet dialog[open]');
  /** As escolhas da selecionada, no painel ao lado: a original, a reduzida (quando há) e o descartar. */
  const cards = () => [...sheet()!.querySelectorAll<HTMLElement>('.ao-lado .trazer-cartao')];
  const tiles = () => [...sheet()!.querySelectorAll<HTMLElement>('.solta')];
  /** Toca na imagem `i` da grade (ela vai para o painel ao lado). */
  async function pick(i: number): Promise<void> {
    tiles()[i].querySelector<HTMLButtonElement>('.obra')!.click();
    await settle();
  }
  const sheetButton = (text: string) => [...sheet()!.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.trim() === text)!;

  it('um lote com uma pixel art ampliada abre a galeria de importação com todas as imagens; a reduzida já vem escolhida e volta ao tamanho de verdade', async () => {
    await mount();
    drag('drop', host.querySelector('.grade')!, [await png(HEART, 'grande.png', 12), await png(['rr', 'ry'], 'pequena.png')]);
    await until(() => !!sheet());
    // as pequenas esperam a resposta, e aparecem também (qualquer uma pode ficar de fora)
    expect(gallery.count()).toBe(1);
    expect(sheet()!.querySelector('h2')!.textContent).toBe('Importar 2 imagens');
    expect(sheet()!.querySelector('.sub')!.textContent).toContain('para a galeria');
    expect(sheet()!.querySelectorAll('.solta').length).toBe(2);
    expect(sheet()!.querySelector('.grande-tam')!.textContent).toContain('84 × 84 pixels');
    // a selecionada é a que tem o que decidir; a escolha de cada uma embaixo da miniatura
    expect(tiles()[0].querySelector('.obra')!.getAttribute('aria-current')).toBe('true');
    expect(tiles().map((t) => t.querySelector('.como-vem')!.textContent!.trim())).toEqual(['Reduzida · 7 × 7', 'Original · 2 × 2']);
    const [original, reduzida, descartar] = cards();
    expect(original.textContent).toContain('Importar original');
    expect(original.querySelector('.trazer-desc')!.textContent).toContain('vira 84 × 84 pontos');
    expect(reduzida.classList).toContain('on');
    expect(reduzida.textContent).toContain('o site achou');
    expect(reduzida.querySelector('.passo-n')!.textContent).toBe('12 × 12');
    expect(reduzida.querySelector('.trazer-desc')!.textContent).toContain('vira 7 × 7 pontos');
    expect(descartar.textContent).toContain('Descartar');
    // a pequena já está no tamanho dela: nada a reduzir, nem a escolha aparece
    await pick(1);
    expect(sheet()!.querySelector('.grande-nome')!.textContent).toBe('pequena');
    expect(cards().map((c) => c.querySelector('.trazer-titulo')!.textContent!.trim())).toEqual(['Importar original', 'Descartar']);
    expect(cards()[0].classList).toContain('on');
    sheetButton('Importar 2 pixel arts').click();
    await settle();
    expect(gallery.count()).toBe(3);
    const art = pixelArtOf(gallery.pieces().find((p) => p.title === 'grande')!);
    expect([art.w, art.h]).toEqual([7, 7]);
    expect(toast()?.text).toBe('2 pixel arts chegaram à galeria.');
  });

  it('Descartar deixa só aquela de fora (a pequena também); o passo traz de volta como reduzida; as prévias saem na mesma medida', async () => {
    await mount();
    drag('drop', host.querySelector('.grade')!, [await png(HEART, 'grande.png', 12), await png(['rr', 'ry'], 'pequena.png'), await png(['yy', 'yr'], 'outra.png')]);
    await until(() => !!sheet());
    const thumbs = [...cards()[0].querySelectorAll<HTMLElement>('app-pixel-thumb'), ...cards()[1].querySelectorAll<HTMLElement>('app-pixel-thumb')].map((t) => t.getBoundingClientRect().width);
    // a original de 84 × 84 enche a caixa, e a reduzida de 7 × 7 fica bem menor
    expect(thumbs[0]).toBeCloseTo(56, 0);
    expect(thumbs[1]).toBeLessThan(30);
    // o passo fica fora do rótulo do rádio
    expect(sheet()!.querySelector('label .passo-btn')).toBeNull();
    cards()[2].querySelector('input')!.click();
    await settle();
    expect(cards()[2].classList).toContain('on');
    expect(cards()[1].classList).not.toContain('on');
    expect(sheetButton('Importar 2 pixel arts')).toBeDefined();
    // o − escolhe a reduzida de novo (com o passo mudado), e a descartada volta
    cards()[1].querySelectorAll<HTMLButtonElement>('.passo-btn')[0].click();
    await settle();
    expect(cards()[1].classList).toContain('on');
    expect(cards()[1].querySelector('.passo-n')!.textContent).toBe('11 × 11');
    // a pequena descartada
    await pick(1);
    cards()[1].querySelector('input')!.click();
    await settle();
    expect(tiles()[1].classList).toContain('fora');
    expect(tiles()[1].querySelector('.como-vem')!.textContent!.trim()).toBe('Fica de fora');
    expect(sheet()!.querySelector('.conta')!.textContent).toBe('1 fica de fora');
    sheetButton('Importar 2 pixel arts').click();
    await settle();
    const titles = gallery.pieces().map((p) => p.title);
    expect(titles).toContain('grande');
    expect(titles).toContain('outra');
    expect(titles).not.toContain('pequena');
  });

  it('com todas descartadas não há o que importar (o Cancelar fecha)', async () => {
    await mount();
    drag('drop', host.querySelector('.grade')!, [await png(HEART, 'grande.png', 12)]);
    await until(() => !!sheet());
    cards()[2].querySelector('input')!.click();
    await settle();
    expect(sheetButton('Nenhuma para importar').disabled).toBeTrue();
    sheetButton('Cancelar').click();
    await settle();
    expect(gallery.count()).toBe(1);
  });

  it('a etiqueta de cada imagem descarta e traz de volta sem mudar a selecionada; é a etiqueta padrão dos cards', async () => {
    await mount();
    drag('drop', host.querySelector('.grade')!, [await png(HEART, 'grande.png', 12), await png(['rr', 'ry'], 'pequena.png')]);
    await until(() => !!sheet());
    expectEtiquetaPadrao(tiles()[1].querySelector<HTMLElement>('.acoes')!);
    const botao = tiles()[1].querySelector<HTMLButtonElement>('.acoes .botao')!;
    expect(botao.getAttribute('aria-label')).toBe('Descartar pequena');
    botao.click();
    await settle();
    expect(tiles()[1].classList).toContain('fora');
    expect(tiles()[0].querySelector('.obra')!.getAttribute('aria-current')).toBe('true');
    expect(botao.getAttribute('aria-label')).toBe('Trazer de volta pequena');
    // o Delete com o foco na etiqueta dela vale para ela (não para a selecionada)
    botao.focus();
    botao.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }));
    await settle();
    expect(tiles()[1].classList).not.toContain('fora');
    expect(tiles()[0].classList).not.toContain('fora');
    botao.click();
    await settle();
    botao.click();
    await settle();
    expect(tiles()[1].classList).not.toContain('fora');
    expect(sheetButton('Importar 2 pixel arts')).toBeDefined();
  });

  it('a grande ao lado mostra a selecionada como vai ficar; a descartada, apagada com a fita', async () => {
    await mount();
    drag('drop', host.querySelector('.grade')!, [await png(HEART, 'grande.png', 12)]);
    await until(() => !!sheet());
    const big = () => sheet()!.querySelector<HTMLElement>('.grande')!;
    expect(big().getBoundingClientRect().width).toBeGreaterThan(100);
    expect(big().querySelector('app-pixel-thumb svg')!.getAttribute('viewBox')).toBe('0 0 7 7');
    cards()[0].querySelector('input')!.click();
    await settle();
    expect(big().querySelector('app-pixel-thumb svg')!.getAttribute('viewBox')).toBe('0 0 84 84');
    expect(big().querySelector('.fita')).toBeNull();
    cards()[2].querySelector('input')!.click();
    await settle();
    expect(big().classList).toContain('fora');
    expect(big().querySelector('.fita')!.textContent).toBe('Fica de fora');
  });

  it('a imagem em pé cabe no quadrado dela: não estica a grade, não invade as vizinhas, nem alarga a grande ao lado', async () => {
    await mount();
    const tall = [...HEART, ...HEART];
    drag('drop', host.querySelector('.grade')!, [await png(tall, 'em-pe.png', 12), await png(HEART, 'deitada.png', 12), await png(['rr', 'ry'], 'pequena.png')]);
    await until(() => !!sheet());
    expect(tiles()[0].querySelector('.como-vem')!.textContent!.trim()).toBe('Reduzida · 7 × 14');
    for (const t of tiles()) {
      const box = t.querySelector('.desenho')!.getBoundingClientRect();
      const art = t.querySelector('.desenho svg')!.getBoundingClientRect();
      const cell = t.getBoundingClientRect();
      expect(Math.abs(box.height - box.width)).withContext(t.textContent!).toBeLessThan(1);
      expect(box.width).withContext(t.textContent!).toBeLessThanOrEqual(cell.width + 0.5);
      expect(art.height).withContext(t.textContent!).toBeLessThanOrEqual(box.height + 0.5);
    }
    const big = sheet()!.querySelector<HTMLElement>('.grande')!;
    const bigBox = big.getBoundingClientRect();
    expect(Math.abs(bigBox.height - bigBox.width)).toBeLessThan(1);
    expect(big.querySelector('svg')!.getBoundingClientRect().height).toBeLessThanOrEqual(bigBox.height + 0.5);
    // (no Karma a folha cai no layout de celular; a coluna de 360px do computador se confere na build, com fotos)
    const side = sheet()!.querySelector<HTMLElement>('.body.galeria')!;
    expect(side.scrollWidth).toBeLessThanOrEqual(side.clientWidth);
  });

  it('pelo teclado: as setas andam pela grade e o Delete descarta a selecionada', async () => {
    await mount();
    drag('drop', host.querySelector('.grade')!, [await png(HEART, 'a.png', 12), await png(['rr', 'ry'], 'b.png'), await png(['yy', 'yr'], 'c.png')]);
    await until(() => !!sheet());
    const key = (k: string) => {
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    };
    tiles()[0].querySelector<HTMLButtonElement>('.obra')!.focus();
    key('ArrowRight');
    await settle();
    expect(sheet()!.querySelector('.grande-nome')!.textContent).toBe('b');
    expect(document.activeElement).toBe(tiles()[1].querySelector('.obra'));
    // para baixo, uma fileira: na grade de duas colunas (a folha larga), de a para a de baixo dela
    const grid = sheet()!.querySelector<HTMLElement>('.soltas')!;
    grid.style.cssText = 'display: grid; grid-auto-flow: row; grid-template-columns: repeat(2, 120px); overflow: visible';
    key('Home');
    await settle();
    key('ArrowDown');
    await settle();
    expect(sheet()!.querySelector('.grande-nome')!.textContent).toBe('c');
    key('ArrowUp');
    await settle();
    expect(sheet()!.querySelector('.grande-nome')!.textContent).toBe('a');
    grid.style.cssText = '';
    key('End');
    await settle();
    expect(sheet()!.querySelector('.grande-nome')!.textContent).toBe('c');
    key('Delete');
    await settle();
    expect(tiles()[2].classList).toContain('fora');
    key('Delete');
    await settle();
    expect(tiles()[2].classList).not.toContain('fora');
    // uma só imagem pega o Tab (a selecionada): as setas fazem o resto
    expect(tiles().map((t) => t.querySelector('.obra')!.getAttribute('tabindex'))).toEqual(['-1', '-1', '0']);
  });

  it('a de 65 a 256 que não parece ampliada já está no tamanho dela: nada a escolher, chega direto', async () => {
    await mount();
    const c = document.createElement('canvas');
    c.width = 100;
    c.height = 90;
    const g = c.getContext('2d')!;
    for (let x = 0; x < 100; x++)
      for (let y = 0; y < 90; y++) {
        g.fillStyle = `rgb(${(x * 37 + y * 11) % 256} ${(x * 13 + y * 53) % 256} ${(x * y) % 256})`;
        g.fillRect(x, y, 1, 1);
      }
    const noisy = await new Promise<File>((res) => c.toBlob((b) => res(new File([b!], 'ruido.png', { type: 'image/png' })), 'image/png'));
    drag('drop', host.querySelector('.grade')!, [noisy]);
    await until(() => gallery.count() === 2);
    expect(document.querySelector('app-pixel-drop-sheet')).toBeNull();
    const art = pixelArtOf(gallery.pieces().find((p) => p.title === 'ruido')!);
    expect([art.w, art.h]).toEqual([100, 90]);
  });

  it('a barra da galeria tem o Trazer (sem arrastar), para a pasta aberta', async () => {
    await mount();
    const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
    const clicked = spyOn(input, 'click');
    host.querySelector<HTMLButtonElement>('.pasta button[aria-label="Trazer imagens do computador"]')!.click();
    expect(clicked).toHaveBeenCalled();
  });

  it('"Importar original" deixa cada pixel um ponto; o passo à mão muda o tamanho; Cancelar não traz nenhuma', async () => {
    await mount();
    drag('drop', host.querySelector('.grade')!, [await png(HEART, 'grande.png', 12)]);
    await until(() => !!sheet());
    // o + muda o passo (e escolhe a reduzida)
    const more = cards()[1].querySelectorAll<HTMLButtonElement>('.passo-btn')[1];
    more.click();
    await settle();
    expect(cards()[1].querySelector('.passo-n')!.textContent).toBe('13 × 13');
    expect(cards()[1].querySelector('.trazer-desc')!.textContent).toContain('vira 7 × 7 pontos');
    cards()[0].querySelector('input')!.click();
    await settle();
    expect(cards()[0].classList).toContain('on');
    sheetButton('Importar 1 pixel art').click();
    await settle();
    const art = pixelArtOf(gallery.pieces().find((p) => p.title === 'grande')!);
    expect([art.w, art.h]).toEqual([84, 84]);
    // de novo, e Cancelar
    drag('drop', host.querySelector('.grade')!, [await png(HEART, 'outra.png', 12)]);
    await until(() => !!sheet());
    sheetButton('Cancelar').click();
    await settle();
    expect(sheet()).toBeNull();
    expect(gallery.pieces().some((p) => p.title === 'outra')).toBeFalse();
  });

  it('com uma folha aberta por cima, soltar não traz nada, e o navegador não abre o arquivo no lugar do site', async () => {
    await mount();
    const dialog = document.createElement('dialog');
    host.append(dialog);
    dialog.show();
    const wall = host.querySelector('.grade')!;
    const file = await png(HEART, 'nao.png');
    expect(drag('dragover', wall, [file]).defaultPrevented).toBeTrue();
    expect(wall.hasAttribute('data-alvo')).toBeFalse();
    expect(drag('drop', wall, [file]).defaultPrevented).toBeTrue();
    await settle();
    dialog.remove();
    expect(gallery.count()).toBe(1);
  });

  it('a pasta que saiu enquanto as imagens eram lidas: elas vão para a raiz (nunca para uma pasta que não existe)', async () => {
    await mount();
    const card = host.querySelector(`app-folder-card[data-pasta="${bichos}"]`)!;
    drag('drop', card, [await png(HEART, 'orfa.png')]);
    TestBed.inject(PixelFolders).dissolve(bichos);
    await until(() => gallery.count() === 2);
    expect(gallery.pieces().find((p) => p.title === 'orfa')!.folder).toBeUndefined();
  });

  it('a foto grande (sem palpite) espera a resposta já encolhida, e a folha diz o tamanho de como veio', async () => {
    await mount();
    const c = document.createElement('canvas');
    c.width = 1500;
    c.height = 1000;
    const g = c.getContext('2d')!;
    const grad = g.createLinearGradient(0, 0, 1500, 1000);
    grad.addColorStop(0, '#2a6fdb');
    grad.addColorStop(1, '#d1495b');
    g.fillStyle = grad;
    g.fillRect(0, 0, 1500, 1000);
    const photo = await new Promise<File>((res) => c.toBlob((b) => res(new File([b!], 'foto.png', { type: 'image/png' })), 'image/png'));
    drag('drop', host.querySelector('.grade')!, [photo]);
    await until(() => !!sheet());
    expect(sheet()!.querySelector('.grande-tam')!.textContent).toContain('1500 × 1000 pixels');
    // maior que 256: reduzir aparece, mas sem a ampliação achada vem a original
    expect(cards()[0].classList).toContain('on');
    expect(cards()[0].querySelector('.trazer-desc')!.textContent).toContain('vira 256 × 171 pontos');
    expect(cards()[1].textContent).toContain('Importar reduzida');
    expect(cards()[1].textContent).not.toContain('o site achou');
    // a guardada para a resposta tem no máximo 1024 de lado
    const page = fixture.componentInstance as unknown as { dropAsk: () => { images: { img: { w: number; h: number } }[] } };
    expect(Math.max(page.dropAsk().images[0].img.w, page.dropAsk().images[0].img.h)).toBe(1024);
    sheetButton('Importar 1 pixel art').click();
    await settle();
    const art = pixelArtOf(gallery.pieces().find((p) => p.title === 'foto')!);
    expect([art.w, art.h]).toEqual([256, 171]);
  });

  it('a etiqueta conta só as imagens do arrasto', async () => {
    await mount();
    const wall = host.querySelector('.grade')!;
    drag('dragover', wall, [await png(HEART, 'a.png'), new File(['x'], 'b.txt', { type: 'text/plain' })]);
    expect(host.querySelector('.arrasto-dica')!.textContent).toBe('Trazer a imagem para a galeria');
  });

  it('o que não é imagem fica de fora, com o aviso', async () => {
    await mount();
    drag('drop', host.querySelector('.grade')!, [new File(['oi'], 'nota.txt', { type: 'text/plain' })]);
    await settle();
    expect(gallery.count()).toBe(1);
    expect(toast()?.text).toContain('não é uma imagem');
  });

  it('o texto arrastado (não arquivo) não acende nada', async () => {
    await mount();
    const wall = host.querySelector('.grade')!;
    const data = new DataTransfer();
    data.setData('text/plain', 'oi');
    const r = wall.getBoundingClientRect();
    const e = new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: data, clientX: r.left + 10, clientY: r.top + 10 });
    wall.dispatchEvent(e);
    expect(e.defaultPrevented).toBeFalse();
    expect(wall.hasAttribute('data-alvo')).toBeFalse();
  });

  // ===== A fila (PLANO-FILA-IMAGENS.md) =====

  /** `n` cópias da mesma imagem, cada uma com o seu nome. */
  async function many(n: number, prefix: string, rows = HEART, k = 1): Promise<File[]> {
    const one = await png(rows, 'x.png', k);
    return Array.from({ length: n }, (_, i) => new File([one], `${prefix}${i}.png`, { type: 'image/png' }));
  }
  const progress = () => TestBed.inject(Toasts).progress();
  /** Pelo seletor de arquivos (com uma folha modal aberta, o soltar não chega à página). */
  const takeFilesOf = (files: File[]) => void (fixture.componentInstance as PixelArtsPage).takeFiles(files, null);
  /** Segura a leitura da imagem número `at` até `release` (imagens pequenas são lidas rápido demais para ver o meio). */
  function holdRead(at: number): { release: () => void } {
    const real = window.createImageBitmap.bind(window) as (b: ImageBitmapSource) => Promise<ImageBitmap>;
    let n = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    spyOn(window, 'createImageBitmap').and.callFake((async (b: ImageBitmapSource) => {
      if (++n === at) await gate;
      return real(b);
    }) as unknown as typeof createImageBitmap);
    return { release };
  }
  const page = () => fixture.componentInstance as unknown as { reading: () => boolean };
  const button = (text: string) => [...sheet()!.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.trim() === text)!;

  it('o andamento e o aviso: a linha diz quantas chegaram e quantas faltam; o fim conta cada motivo de fora', () => {
    expect(progressLine(0, 26)).toBe('0 chegaram · faltam 26');
    expect(progressLine(1, 1)).toBe('1 chegou · falta 1');
    expect(progressLine(24, 0)).toBe('24 chegaram · terminando');
    const left = skipsOf([
      { name: 'a', why: 'nao-imagem' },
      { name: 'b', why: 'parou' },
      { name: 'c', why: 'parou' },
      { name: 'd', why: 'saiu' },
      { name: 'e', why: 'cancelou' },
    ]);
    expect(droppedText([{ title: 'a' }, { title: 'b' }], null, left)).toBe('2 pixel arts chegaram à galeria (1 não é imagem, 2 não vieram: você parou, 1 não veio: você cancelou, 1 não veio: você saiu da galeria).');
  });

  it('uma leva maior que um lote: as obras chegam lote a lote, o bilhete de andamento fica até o fim, e o aviso de sempre desfaz todas', async () => {
    await mount();
    const hold = holdRead(LOTE_MAX + 1);
    drag('drop', host.querySelector('.grade')!, await many(LOTE_MAX + 2, 'sprite'));
    // o primeiro lote chega com o resto ainda na fila, e o bilhete diz quantas
    await until(() => gallery.count() > 1 && !!progress());
    expect(gallery.count()).toBe(1 + LOTE_MAX);
    expect(progress()!.title).toBe(`Trazendo ${LOTE_MAX + 2} imagens`);
    expect(progress()!.line).toBe(`${LOTE_MAX} chegaram · faltam 2`);
    expect([progress()!.done, progress()!.total]).toEqual([LOTE_MAX, LOTE_MAX + 2]);
    expect(progress()!.stop!.label).toBe('Parar');
    hold.release();
    await until(() => !page().reading());
    expect(gallery.count()).toBe(1 + LOTE_MAX + 2);
    expect(progress()).toBeNull();
    // na ordem dos arquivos
    expect(gallery.pieces().slice(1, 4).map((p) => p.title)).toEqual(['sprite0', 'sprite1', 'sprite2']);
    expect(toast()?.text).toBe(`${LOTE_MAX + 2} pixel arts chegaram à galeria.`);
    toast()!.action!.run();
    await settle();
    expect(gallery.count()).toBe(1);
  });

  it('soltar outra leva no meio entra na fila (nunca é ignorada calada), e tudo acaba num aviso só', async () => {
    await mount();
    const wall = host.querySelector('.grade')!;
    drag('drop', wall, await many(5, 'a'));
    expect(page().reading()).toBeTrue();
    // a parede ainda acende para a leva nova
    const more = await many(3, 'b');
    expect(drag('dragover', wall, more).defaultPrevented).toBeTrue();
    expect(wall.hasAttribute('data-alvo')).toBeTrue();
    drag('drop', wall, more);
    await until(() => !page().reading() && gallery.count() === 9);
    expect(gallery.count()).toBe(9);
    expect(toast()?.text).toBe('8 pixel arts chegaram à galeria.');
  });

  it('Parar: o que chegou fica, e o aviso diz quantas não vieram', async () => {
    await mount();
    const hold = holdRead(LOTE_MAX + 1);
    drag('drop', host.querySelector('.grade')!, await many(LOTE_MAX + 4, 'p'));
    await until(() => gallery.count() > 1 && !!progress());
    progress()!.stop!.run();
    hold.release();
    await until(() => !page().reading());
    expect(gallery.count()).toBe(1 + LOTE_MAX);
    expect(toast()?.text).toBe(`${LOTE_MAX} pixel arts chegaram à galeria (4 não vieram: você parou).`);
    expect(progress()).toBeNull();
  });

  it('sair da galeria no meio para a fila, e o aviso diz o que chegou e o que não veio', async () => {
    await mount();
    const hold = holdRead(LOTE_MAX + 1);
    drag('drop', host.querySelector('.grade')!, await many(LOTE_MAX + 4, 's'));
    await until(() => gallery.count() > 1);
    fixture.destroy();
    expect(progress()).toBeNull();
    hold.release();
    for (let i = 0; i < 100 && !toast()?.text.includes('saiu'); i++) await new Promise((r) => setTimeout(r, 20));
    expect(toast()?.text).toBe(`${LOTE_MAX} pixel arts chegaram à galeria (4 não vieram: você saiu da galeria).`);
    expect(gallery.count()).toBe(1 + LOTE_MAX);
  });

  it('fechar a aba com a fila andando: o navegador pergunta antes', async () => {
    // (o evento de verdade faria o Karma achar que a página recarregou: o ouvinte é chamado direto)
    const listen = spyOn(window, 'addEventListener').and.callThrough();
    await mount();
    const handler = listen.calls.all().find((c) => c.args[0] === 'beforeunload')!.args[1] as (e: Event) => void;
    const unload = () => {
      const e = new Event('teste', { cancelable: true });
      handler(e);
      return e.defaultPrevented;
    };
    expect(unload()).toBeFalse();
    drag('drop', host.querySelector('.grade')!, await many(6, 'u'));
    expect(unload()).toBeTrue();
    await until(() => !page().reading());
    expect(unload()).toBeFalse();
  });

  it('as grandes de uma leva grande perguntam por lote; "Nas próximas, sem perguntar" traz o resto com o palpite', async () => {
    await mount();
    drag('drop', host.querySelector('.grade')!, await many(LOTE_MAX + 1, 'g', HEART, 12));
    await until(() => !!sheet());
    // a folha só com o lote (e nada do andamento por cima dela)
    expect(sheet()!.querySelectorAll('.solta').length).toBe(LOTE_MAX);
    expect(sheet()!.querySelector('.sub')!.textContent).toContain('1 outra espera na fila');
    expect(progress()).toBeNull();
    // com fila depois, fechar a pergunta para a fila toda: o botão diz
    expect(button('Parar aqui')).toBeDefined();
    expect(button('Cancelar')).toBeUndefined();
    const box = sheet()!.querySelector<HTMLInputElement>('.sem-perguntar input')!;
    expect(box.closest('label')!.textContent).toContain('Nas próximas, sem perguntar');
    box.click();
    button(`Importar ${LOTE_MAX} pixel arts`).click();
    await until(() => !page().reading());
    expect(sheet()).toBeNull();
    expect(gallery.count()).toBe(1 + LOTE_MAX + 1);
    // o último veio com o palpite (12 × 12), de volta ao 7 × 7
    const last = pixelArtOf(gallery.pieces().find((p) => p.title === `g${LOTE_MAX}`)!);
    expect([last.w, last.h]).toEqual([7, 7]);
    expect(toast()?.text).toBe(`${LOTE_MAX + 1} pixel arts chegaram à galeria.`);
  });

  it('Cancelar no segundo lote para a fila: o primeiro fica, e o aviso diz o que não veio', async () => {
    await mount();
    drag('drop', host.querySelector('.grade')!, await many(LOTE_MAX + 1, 'c', HEART, 12));
    await until(() => !!sheet());
    button(`Importar ${LOTE_MAX} pixel arts`).click();
    await until(() => !!sheet() && sheet()!.querySelectorAll('.solta').length === 1);
    // o último lote não tem fila depois dele: sem a caixinha
    expect(sheet()!.querySelector('.sem-perguntar')).toBeNull();
    button('Cancelar').click();
    await until(() => !page().reading());
    expect(gallery.count()).toBe(1 + LOTE_MAX);
    expect(toast()?.text).toBe(`${LOTE_MAX} pixel arts chegaram à galeria (1 não veio: você cancelou).`);
  });

  it('com outra folha aberta (a fila anda enquanto se usa a galeria), a pergunta das grandes espera ela fechar', async () => {
    await mount();
    const other = document.createElement('dialog');
    document.body.append(other);
    other.showModal();
    try {
      takeFilesOf(await many(1, 'espera', HEART, 12));
      await until(() => !!document.querySelector('app-pixel-drop-sheet'));
      expect(document.querySelector('app-pixel-drop-sheet')).toBeNull();
      expect(page().reading()).toBeTrue();
      other.close();
      await until(() => !!sheet());
      expect(sheet()).not.toBeNull();
      button('Cancelar').click();
      await until(() => !page().reading());
    } finally {
      other.remove();
    }
  });

  it('a galeria que enche no meio: as que couberam chegam, e a cheia para a fila sem ler nada', async () => {
    gallery.state.set({ pieces: Array.from({ length: PIXEL_GALLERY_MAX - 1 }, (_, i) => piece(`cheia${String(i).padStart(4, '0')}`, `${i}`)), removed: {} });
    await mount();
    const wall = () => host.querySelector('.grade, .mostra')!;
    drag('drop', wall(), await many(3, 'z'));
    await until(() => !page().reading());
    expect(gallery.count()).toBe(PIXEL_GALLERY_MAX);
    expect(toast()?.text).toBe('“z0” chegou à galeria (2 não couberam: a galeria encheu).');
    drag('drop', wall(), await many(2, 'y'));
    await until(() => !page().reading() && !!toast()?.text.startsWith('Nenhuma'));
    expect(toast()?.text).toBe('Nenhuma imagem virou pixel art (2 não couberam: a galeria encheu).');
  });

  it('"Ver quais": o aviso do fim abre a folha com cada arquivo que ficou de fora, pelo nome e pelo motivo', async () => {
    await mount();
    const broken = new File(['não sou png'], 'quebrado.png', { type: 'image/png' });
    drag('drop', host.querySelector('.grade')!, [await png(HEART, 'boa.png'), broken, new File(['oi'], 'nota.txt', { type: 'text/plain' })]);
    await until(() => !page().reading() && !!toast());
    expect(toast()!.text).toBe('“boa” chegou à galeria (1 não é imagem, 1 não abriu).');
    expect(toast()!.action!.label).toBe('Desfazer');
    expect(toast()!.also!.label).toBe('Ver quais');
    toast()!.also!.run();
    await until(() => !!document.querySelector('app-pixel-left-sheet dialog[open]'));
    const left = document.querySelector('app-pixel-left-sheet dialog[open]')!;
    const groups = [...left.querySelectorAll('.motivo')].map((g) => [g.querySelector('h3')!.textContent!.replace(/\s+/g, ' ').trim(), [...g.querySelectorAll('li')].map((li) => li.textContent!.trim())]);
    expect(groups).toEqual([
      ['Não abriram 1', ['quebrado.png']],
      ['Não são imagens 1', ['nota.txt']],
    ]);
    left.querySelector<HTMLButtonElement>('.aplicar')!.click();
    await until(() => !document.querySelector('app-pixel-left-sheet'));
    expect(document.querySelector('app-pixel-left-sheet')).toBeNull();
  });

  it('o navegador sem espaço para guardar a galeria: o aviso do fim diz (nunca calado)', async () => {
    await mount();
    const real = Storage.prototype.setItem;
    spyOn(Storage.prototype, 'setItem').and.callFake(function (this: Storage, k: string, v: string) {
      if (k === 'meu-mural:pixel-arts:v1') throw new DOMException('cheio', 'QuotaExceededError');
      real.call(this, k, v);
    });
    drag('drop', host.querySelector('.grade')!, [await png(HEART, 'sem-lugar.png')]);
    await until(() => !page().reading() && !!toast());
    expect(toast()!.text).toBe('“sem-lugar” chegou à galeria. Mas o navegador não deixou guardar a galeria neste aparelho (está sem espaço): sem conta, o que chegou some ao recarregar.');
    expect(gallery.unsaved()).toBeTrue();
  });

  it('sem arrastar: o seletor de arquivos traz para a pasta aberta (o menu do vão e o cartaz vazio o abrem)', async () => {
    gallery.state.set({ pieces: [], removed: {} });
    TestBed.inject(PixelFolders).dissolve(bichos);
    await mount();
    const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
    const clicked = spyOn(input, 'click');
    const button = [...host.querySelectorAll<HTMLButtonElement>('.vazio button')].find((b) => b.textContent!.includes('Trazer do computador'))!;
    button.click();
    expect(clicked).toHaveBeenCalled();
    const data = new DataTransfer();
    data.items.add(await png(HEART, 'escolhida.png'));
    input.files = data.files;
    input.dispatchEvent(new Event('change'));
    await until(() => gallery.count() === 1);
    expect(gallery.pieces()[0].title).toBe('escolhida');
    expect(input.value).toBe('');
  });
});
