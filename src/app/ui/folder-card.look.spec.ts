import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FOLDER_COLORS, FOLDER_DECORS } from '../core/folder-looks';
import { folderDecorSvg, folderStickersSvg } from '../core/folder-art';
import type { NoteFolder } from '../core/folders';
import type { Review } from '../core/review';
import { FolderCard, FolderCardInfo } from './folder-card';
import { contraste } from '../testing/matiz';

/**
 * A pasta customizada na parede (PLANO-PASTAS-CUSTOMIZADAS.md, 3): a cor e o enfeite no host, o desenho do
 * enfeite na frente, e a pasta de sempre sem nada a mais (as medidas de antes).
 */

@Component({
  imports: [FolderCard],
  template: `<div style="width: 150px"><app-folder-card [folder]="folder()" [info]="info()" /></div>`,
})
class Host {
  readonly folder = signal<NoteFolder>({ id: 'pcust0000001', group: 'estudos', name: 'Receitas', parent: null });
  readonly info = signal<FolderCardInfo>({ notes: 2, folders: 0, peek: [] });
}

/** Uma anotação, só com o que a pasta lê. */
const nota = (id: string, stock?: string, coverUrl: string | null = null, text = 'Pagar a luz\nLigar para o dentista\nComprar pão') =>
  ({ id, stock, text, game: { name: `Nota ${id}`, coverUrl }, scores: {} }) as unknown as Review;

describe('a pasta customizada (FolderCard)', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  const card = () => fixture.nativeElement.querySelector('app-folder-card') as HTMLElement;
  const set = async (look: NoteFolder['look']) => {
    host.folder.set({ id: 'pcust0000001', group: 'estudos', name: 'Receitas', parent: null, ...(look ? { look } : {}) });
    await fixture.whenStable();
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [Host], providers: [provideZonelessChangeDetection()] });
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
  });
  afterEach(() => fixture.nativeElement.remove());

  it('a pasta de sempre: sem cor, sem enfeite, com a frente e as folgas de antes', () => {
    expect(card().hasAttribute('data-cor')).toBeFalse();
    expect(card().hasAttribute('data-enfeite')).toBeFalse();
    expect(card().querySelector('.enfeite')).toBeNull();
    const frente = getComputedStyle(card().querySelector('.frente')!);
    expect(frente.padding).toBe('9px 12px 10px');
    expect(frente.backgroundColor).toBe('rgb(214, 195, 145)');
    expect(getComputedStyle(card().querySelector('.fundo')!).backgroundColor).toBe('rgb(190, 168, 115)');
  });

  it('a cor muda a frente e o fundo; a grafite escreve em branco', async () => {
    await set({ color: 'azul' });
    // a frente troca de cor com a transição dela
    await new Promise((r) => setTimeout(r, 450));
    expect(card().getAttribute('data-cor')).toBe('azul');
    expect(getComputedStyle(card().querySelector('.frente')!).backgroundColor).toBe('rgb(157, 200, 225)');
    await set({ color: 'grafite' });
    expect(getComputedStyle(card().querySelector('.nome')!).color).toBe('rgb(243, 239, 230)');
  });

  it('cada enfeite aparece na frente, abrindo com ela', async () => {
    for (const d of FOLDER_DECORS) {
      await set({ decor: d.id });
      expect(card().getAttribute('data-enfeite')).withContext(d.id).toBe(d.id);
      expect(card().querySelector('.frente > .enfeite')).withContext(d.id).not.toBeNull();
    }
  });

  it('os adesivos numa camada por cima da frente, fora dela (as máscaras do enfeite não os cortam), com qualquer enfeite', async () => {
    await set({ stickers: ['gatinho', 'dado', 'raio'] });
    expect(card().getAttribute('data-adesivos')).toBe('3');
    expect(card().hasAttribute('data-enfeite')).toBeFalse();
    expect(card().querySelectorAll('.pasta > .adesivos svg.adesivo').length).toBe(3);
    for (const d of FOLDER_DECORS) {
      await set({ decor: d.id, stickers: ['gatinho'] });
      expect(card().getAttribute('data-enfeite')).withContext(d.id).toBe(d.id);
      expect(card().querySelectorAll('.pasta > .adesivos svg.adesivo').length).withContext(d.id).toBe(1);
      expect(card().querySelector('.frente .adesivo')).withContext(d.id).toBeNull();
    }
    // a camada tem o tamanho da frente e fica no mesmo lugar
    const frente = card().querySelector('.frente')!.getBoundingClientRect();
    const camada = card().querySelector('.adesivos')!.getBoundingClientRect();
    expect(camada.height).toBeCloseTo(frente.height, 0);
    expect(camada.bottom).toBeCloseTo(frente.bottom, 0);
    // a fita do canto e a ponta dobrada passam por cima dos adesivos (pedido do dono); nos outros, eles ficam por cima
    for (const decor of ['canto', 'orelha'] as const) {
      await set({ decor });
      expect(getComputedStyle(card().querySelector('.enfeite')!, '::before').content).withContext(decor).not.toBe('none');
      await set({ decor, stickers: ['gatinho'] });
      expect(getComputedStyle(card().querySelector('.enfeite')!, '::before').content).withContext(decor).toBe('none');
      expect(getComputedStyle(card().querySelector('.adesivos .por-cima')!, '::before').content).withContext(decor).not.toBe('none');
    }
    await set({ decor: 'xadrez', stickers: ['gatinho'] });
    expect(getComputedStyle(card().querySelector('.adesivos .por-cima')!, '::before').content).toBe('none');
    await set({ decor: 'costura' });
    expect(card().hasAttribute('data-adesivos')).toBeFalse();
    expect(card().querySelector('.adesivos')).toBeNull();
  });

  it('as estrelas vêm desenhadas; a etiqueta escreve em preto mesmo na grafite', async () => {
    await set({ color: 'rosa', decor: 'estrelas' });
    expect(card().querySelectorAll('.enfeite svg.estrelas polygon, .enfeite svg.estrelas path').length).toBeGreaterThan(3);
    await set({ color: 'grafite', decor: 'etiqueta' });
    expect(getComputedStyle(card().querySelector('.nome')!).color).toBe('rgb(21, 21, 21)');
  });

  describe('contando as pendentes (PLANO-PASTAS-PENDENTES.md, D3)', () => {
    const pill = () => card().querySelector<HTMLElement>('.pendentes');
    const said = () => card().querySelector('button')!.getAttribute('aria-label');
    const count = async (open: number, finished: number, folders = 0) => {
      host.info.set({ notes: open, folders, peek: [], open, finished });
      await fixture.whenStable();
    };

    it('sem pedir, a conta de sempre', async () => {
      await count(3, 5);
      expect(pill()).toBeNull();
      expect(card().querySelector('.qtd')!.textContent!.trim()).toBe('3 notas');
    });

    it('com pendentes, a pílula no lugar da conta; o leitor de tela ouve tudo', async () => {
      await set({ pending: true });
      await count(3, 5, 2);
      expect(pill()!.textContent!.trim()).toBe('3 pendentes');
      expect(pill()!.classList).not.toContain('feito');
      expect(said()).toBe('Pasta Receitas, 8 notas, 3 pendentes e 2 pastas');
      await count(1, 0);
      expect(pill()!.textContent!.trim()).toBe('1 pendente');
      expect(said()).toBe('Pasta Receitas, 1 nota, 1 pendente');
    });

    it('todas finalizadas: Tudo feito, no verde de feito (mesmo com elas escondidas)', async () => {
      await set({ pending: true });
      await count(0, 4);
      expect(pill()!.textContent!.trim()).toBe('Tudo feito');
      expect(pill()!.classList).toContain('feito');
      // sutil (o dono, 15/dez): a lavagem do verde sobre o papel, e a letra no verde fundo
      const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
      ctx.fillStyle = getComputedStyle(pill()!).color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
      expect(g).withContext('a letra é verde').toBeGreaterThan(r);
      expect(g).toBeGreaterThan(b);
      expect(getComputedStyle(pill()!).backgroundColor).not.toBe('rgb(50, 121, 59)');
      expect(said()).toBe('Pasta Receitas, 4 notas, todas finalizadas');
      await count(0, 1);
      expect(said()).toBe('Pasta Receitas, 1 nota, finalizada');
    });

    it('sem nenhuma anotação dentro, a conta de sempre', async () => {
      await set({ pending: true });
      await count(0, 0, 1);
      expect(pill()).toBeNull();
      expect(card().querySelector('.qtd')!.textContent!.trim()).toBe('1 pasta');
    });

    it('a pílula tem a altura da linha (a frente não cresce) e lê bem em toda cor, na Etiqueta também', async () => {
      await count(3, 1);
      // toda cor, sozinha e na Etiqueta
      const looks = FOLDER_COLORS.flatMap((c) => [{ color: c.id }, { color: c.id, decor: 'etiqueta' }]) as NoteFolder['look'][];
      for (const look of [{}, ...looks]) {
        await set(look);
        const plain = card().querySelector<HTMLElement>('.frente')!.getBoundingClientRect().height;
        // a linha da conta de sempre: a pílula fica no meio dela, nem acima nem abaixo (o dono, 15/dez: "uns 2 pixels para cima")
        const linha = card().querySelector<HTMLElement>('.qtd')!.getBoundingClientRect();
        await set({ ...look, pending: true });
        for (const [open, finished] of [
          [3, 1],
          [0, 2],
        ]) {
          await count(open, finished);
          const css = getComputedStyle(pill()!);
          expect(contraste(css.color, css.backgroundColor)).withContext(`${JSON.stringify(look)} ${open}`).toBeGreaterThanOrEqual(4.5);
          expect(card().querySelector<HTMLElement>('.frente')!.getBoundingClientRect().height).withContext(JSON.stringify(look)).toBe(plain);
          // o ícone no meio das maiúsculas (o texto aparado nelas), e as duas no meio da pílula (o dono, 15/dez)
          const mid = (e: Element) => {
            const r = e.getBoundingClientRect();
            return r.top + r.height / 2;
          };
          const texto = pill()!.querySelector<HTMLElement>('.texto')!;
          expect(Math.abs(mid(pill()!) - (linha.top + linha.height / 2))).withContext(`a pílula no meio da linha ${JSON.stringify(look)}`).toBeLessThanOrEqual(0.6);
          // o círculo com folga em cima e embaixo, não encostado na borda da pílula (o dono, 15/dez)
          const [p, ic] = [pill()!.getBoundingClientRect(), pill()!.querySelector('lucide-icon svg')!.getBoundingClientRect()];
          expect(ic.top - p.top).withContext(`a folga de cima ${JSON.stringify(look)}`).toBeGreaterThanOrEqual(1.8);
          expect(p.bottom - ic.bottom).withContext(`a folga de baixo ${JSON.stringify(look)}`).toBeGreaterThanOrEqual(1.8);
          expect(getComputedStyle(texto).getPropertyValue('text-box-trim')).withContext('o texto aparado nas maiúsculas').toBe('trim-both');
          expect(Math.abs(mid(pill()!.querySelector('lucide-icon svg')!) - mid(texto))).withContext(`o ícone ${JSON.stringify(look)}`).toBeLessThanOrEqual(0.6);
          expect(Math.abs(mid(pill()!) - mid(texto))).withContext(`a pílula ${JSON.stringify(look)}`).toBeLessThanOrEqual(0.6);
        }
      }
    });
  });
});

describe('a pasta clean (PLANO-PASTAS-CLEAN.md)', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  const card = () => fixture.nativeElement.querySelector('app-folder-card') as HTMLElement;
  const espias = () => Array.from(card().querySelectorAll<HTMLElement>('.espia'));
  async function peek(...notes: Review[]): Promise<void> {
    host.info.set({ notes: notes.length, folders: 0, peek: notes });
    // as miniaturas só montam perto da tela (ui/near-screen.ts): na suíte inteira a página pode estar rolada
    card().scrollIntoView({ block: 'center' });
    for (let i = 0; i < 40 && espias().length !== notes.length; i++) {
      window.dispatchEvent(new Event('scroll'));
      await new Promise((r) => setTimeout(r, 50));
      await fixture.whenStable();
    }
    expect(espias().length).toBe(notes.length);
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [Host], providers: [provideZonelessChangeDetection()] });
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
  });
  afterEach(() => fixture.nativeElement.remove());

  it('lisa: nenhum grão na pasta, na aba nem nos enfeites', async () => {
    for (const decor of [undefined, ...FOLDER_DECORS.map((d) => d.id)]) {
      host.folder.set({ id: 'pcust0000001', group: 'estudos', name: 'Receitas', parent: null, look: { ...(decor ? { decor } : {}), stickers: ['dado'] } });
      await fixture.whenStable();
      for (const el of card().querySelectorAll('.fundo, .frente, .enfeite, .por-cima')) {
        for (const pseudo of [null, '::before', '::after']) {
          // (o grão é uma imagem; a luz da frente e os desenhos dos enfeites são gradientes)
          expect(getComputedStyle(el, pseudo).backgroundImage).withContext(`${decor} ${el.className}${pseudo ?? ''}`).not.toContain('url(');
        }
      }
    }
  });

  it('cada miniatura é a cor da cartolina com as pílulas no lugar do texto; nas escuras, pílulas claras', async () => {
    await peek(nota('a1', 'rosa'), nota('a2', 'azul-escuro'));
    const [clara, escura] = espias();
    expect(clara.textContent!.trim()).toBe('');
    expect(clara.querySelectorAll('i').length).toBe(4);
    expect(getComputedStyle(clara).backgroundColor).toBe('rgb(254, 132, 204)');
    expect(getComputedStyle(escura).backgroundColor).toBe('rgb(4, 52, 73)');
    expect(clara.classList).not.toContain('espia-escura');
    expect(escura.classList).toContain('espia-escura');
    // sem camada reduzida nem recorte: é o que deixava a borda em escada
    expect(getComputedStyle(clara).overflow).toBe('visible');
    expect(getComputedStyle(clara).transform).toBe('none');
  });

  it('as linhas têm a largura das do texto; a anotação sem texto mostra só o título', async () => {
    await peek(nota('a1', 'rosa'), nota('a2', 'verde', null, ''));
    const [cheia, vazia] = espias();
    const [, luz, dentista, pao] = [...cheia.querySelectorAll('i')].map((i) => i.offsetWidth);
    expect(dentista).toBeGreaterThan(luz);
    expect(dentista).toBeGreaterThan(pao);
    expect(vazia.querySelectorAll('i').length).toBe(1);
  });

  it('em leque: o mesmo passo entre elas, abrindo por igual dos dois lados, o grupo no meio', async () => {
    await peek(nota('a1', 'rosa'), nota('a2', 'verde'), nota('a3', 'azul'));
    const tres = espias();
    expect(tres.map((e) => getComputedStyle(e).rotate)).toEqual(['-5deg', '0deg', '5deg']);
    expect(tres[1].offsetLeft - tres[0].offsetLeft).toBeCloseTo(tres[2].offsetLeft - tres[1].offsetLeft, -1);
    const boca = card().querySelector<HTMLElement>('.boca')!;
    expect(Math.abs(tres[1].offsetLeft + tres[1].offsetWidth / 2 - boca.offsetWidth / 2)).toBeLessThanOrEqual(1);
    await peek(nota('a1', 'rosa'));
    expect(Math.abs(espias()[0].offsetLeft + espias()[0].offsetWidth / 2 - boca.offsetWidth / 2)).toBeLessThanOrEqual(1);
  });

  it('a capa que não carrega vira a cartolina da anotação', async () => {
    await peek(nota('a1', 'rosa', 'https://x.test/nao-existe.jpg'));
    card().querySelector('.espia img')?.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    expect(espias()[0].querySelector('img')).toBeNull();
    expect(espias()[0].querySelectorAll('i').length).toBe(4);
    expect(getComputedStyle(espias()[0]).backgroundColor).toBe('rgb(254, 132, 204)');
  });
});

describe('dando nome a uma pasta com adesivos', () => {
  it('os adesivos vão dentro da frente (crescem com ela) e o campo dá lugar a eles', async () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fx = TestBed.createComponent(FolderCard);
    fx.componentRef.setInput('folder', { id: 'pcust0000001', group: 'estudos', name: 'Receitas', parent: null, look: { decor: 'costura', stickers: ['dado', 'raio'] } });
    fx.componentRef.setInput('naming', true);
    fx.componentRef.setInput('clash', 'Viagem');
    document.body.appendChild(fx.nativeElement);
    await fx.whenStable();
    const el = fx.nativeElement as HTMLElement;
    const frente = el.querySelector('.frente')!;
    expect(frente.querySelectorAll('.adesivos svg.adesivo').length).toBe(2);
    expect(getComputedStyle(el.querySelector('.nome-campo')!).paddingRight).toBe('30px');
    expect(el.querySelector('.adesivos')!.getBoundingClientRect().top).toBeCloseTo(frente.getBoundingClientRect().top, 0);
    fx.nativeElement.remove();
  });
});

describe('o desenho dos enfeites (core/folder-art.ts)', () => {
  it('só as estrelas e a meia-lua são desenho do enfeite; o resto é CSS', () => {
    expect(folderDecorSvg({ decor: 'costura' }, 'pa')).toBe('');
    expect(folderDecorSvg(undefined, 'pa')).toBe('');
    expect(folderDecorSvg({ decor: 'meia-lua' }, 'pa')).toContain('var(--sutil)');
  });

  it('as estrelas têm a cor que combina com o papel (vermelhas na manilha, azuis na amarela, ouro na grafite)', () => {
    expect(folderDecorSvg({ decor: 'estrelas' }, 'pa')).toContain('#e8323f');
    expect(folderDecorSvg({ color: 'amarelo', decor: 'estrelas' }, 'pa')).toContain('#2f7de0');
    expect(folderDecorSvg({ color: 'grafite', decor: 'estrelas' }, 'pa')).toContain('#f2c230');
  });

  it('os adesivos tortos pelo id da pasta: o mesmo em todo aparelho, diferente de outra pasta', () => {
    const a = folderStickersSvg({ stickers: ['coracao', 'dado'] }, 'pcust0000001');
    expect(folderStickersSvg({ decor: 'estrelas', stickers: ['coracao', 'dado'] }, 'pcust0000001')).toBe(a);
    expect(folderStickersSvg({ stickers: ['coracao', 'dado'] }, 'pcust0000002')).not.toBe(a);
    expect(folderStickersSvg({ decor: 'estrelas' }, 'pcust0000001')).toBe('');
  });

  it('o que não é do catálogo (sem saneamento) não derruba o desenho', () => {
    expect(folderStickersSvg({ stickers: ['foguete' as never, 'dado'] }, 'pa').match(/class='adesivo'/g)?.length).toBe(1);
    expect(folderDecorSvg({ color: 'neon' as never, decor: 'estrelas' }, 'pa')).toContain('#e8323f');
  });

  it('os ids dos gradientes são os da pasta desenhada (a mesma pasta duas vezes na página não se mistura)', () => {
    expect(folderDecorSvg({ decor: 'estrelas' }, 'pa-p1')).toContain("id='pasta-pa-p1-folha'");
  });

});

