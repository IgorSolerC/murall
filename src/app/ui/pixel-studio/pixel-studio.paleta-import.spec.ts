import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PIXEL_CLIP_KEY } from '../../core/pixel-clipboard';
import { PIXEL_GALLERY_KEY } from '../../core/pixel-gallery-store';
import { IMPORTED_PALETTES_KEY } from '../../core/pixel-palette-import';
import { STUDIO_VIEW_KEY } from '../../core/pixel-studio-view';
import { WidgetValues } from '../../core/widgets';
import { PixelStudio } from './pixel-studio';

describe('pixel art: importar paletas de fora no ateliê', () => {
  let fixture: ComponentFixture<PixelStudio>;
  let values: WidgetValues;
  let host: HTMLElement;

  async function make(start: WidgetValues): Promise<void> {
    TestBed.configureTestingModule({ imports: [PixelStudio], providers: [provideZonelessChangeDetection()] });
    fixture = TestBed.createComponent(PixelStudio);
    values = { ...start };
    fixture.componentRef.setInput('values', values);
    fixture.componentInstance.changed.subscribe((p) => (values = { ...values, ...p }));
    host = fixture.nativeElement;
    document.body.appendChild(host);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    localStorage.removeItem(STUDIO_VIEW_KEY);
    localStorage.removeItem(PIXEL_CLIP_KEY);
    localStorage.removeItem(IMPORTED_PALETTES_KEY);
    localStorage.removeItem(PIXEL_GALLERY_KEY);
  });

  afterEach(() => {
    host?.querySelectorAll('dialog').forEach((d) => d.open && d.close());
    host?.remove();
    TestBed.resetTestingModule();
    localStorage.removeItem(STUDIO_VIEW_KEY);
    localStorage.removeItem(PIXEL_CLIP_KEY);
    localStorage.removeItem(IMPORTED_PALETTES_KEY);
    localStorage.removeItem(PIXEL_GALLERY_KEY);
  });

  it('o menu Cores oferece Importar paleta… e importar um .gpl converte as cores do desenho para as mais perto e desfaz com Ctrl+Z', async () => {
    // na Clássica: 1 = #1d1b22 (escuro), 2 = #f7f3e8 (claro)
    await make({ width: '2', height: '2', pixels: '12/21' });
    const coresBtn = host.querySelector('.barra-menus [data-menu="cores"]') as HTMLButtonElement;
    coresBtn.click();
    fixture.detectChanges();
    const opts = [...host.querySelectorAll<HTMLButtonElement>('.menu-contexto .escolha')].map((b) => b.textContent?.trim() ?? '');
    expect(opts.some((t) => t.includes('Importar paleta'))).toBeTrue();

    // na paleta importada: 1 = claro (#ffffff), 2 = escuro (#111111), 3 = vermelho (#ff0000)
    // trocando pelas cores mais perto (e não pelo índice), 12/21 vira 21/12
    const gpl = new File(['GIMP Palette\nName: Lospec Teste\n255 255 255\n17 17 17\n255 0 0\n'], 'lospec.gpl', { type: 'text/plain' });
    await fixture.componentInstance.importPaletteFile(gpl);
    fixture.detectChanges();

    expect(values['palette']).toBe('propria');
    expect(values['colors']).toBe('1#ffffff 2#111111 3#ff0000');
    expect(values['pixels']).toBe('21/12');
    expect(host.querySelector('.paleta-nome')?.textContent?.trim()).toBe('Lospec Teste');
    expect(host.querySelector('.paleta-campo .painel-n')?.textContent?.trim()).toBe('3');

    // Ctrl+Z volta à paleta e aos pontos anteriores
    const board = host.querySelector('svg.folha') as SVGSVGElement;
    board.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(values['palette']).toBe('classica');
    expect(values['pixels']).toBe('12/21');
  });

  it('a folha de Paletas mostra a seção Importadas, converte para as cores mais perto ao importar e permite remover', async () => {
    await make({ width: '2', height: '1', pixels: '12' });
    const hex = new File(['ffffff\n111111\n'], 'claro-escuro.hex', { type: 'text/plain' });
    await fixture.componentInstance.importPaletteFile(hex);
    fixture.detectChanges();
    expect(values['pixels']).toBe('21');

    // abre a folha de Paletas
    (host.querySelector('.paleta-campo') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const sheet = host.querySelector('dialog.paletas') as HTMLDialogElement;
    expect(sheet).not.toBeNull();
    expect(sheet.querySelector('.importar')).not.toBeNull();
    const titles = [...sheet.querySelectorAll('.secao-nome')].map((e) => e.textContent?.trim());
    expect(titles[0]).toBe('Suas paletas');
    expect(sheet.querySelector('.cartao.agora .cartao-titulo')?.textContent?.trim()).toBe('claro escuro');

    // remove a paleta importada
    (sheet.querySelector('.cartao-tirar') as HTMLButtonElement).click();
    fixture.detectChanges();
    const titlesAfter = [...sheet.querySelectorAll('.secao-nome')].map((e) => e.textContent?.trim());
    expect(titlesAfter).not.toContain('Suas paletas');
  });
});
