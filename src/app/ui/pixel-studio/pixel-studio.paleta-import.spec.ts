import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PIXEL_CLIP_KEY } from '../../core/pixel-clipboard';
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
  });

  afterEach(() => {
    host?.querySelectorAll('dialog').forEach((d) => d.open && d.close());
    host?.remove();
    TestBed.resetTestingModule();
    localStorage.removeItem(STUDIO_VIEW_KEY);
    localStorage.removeItem(PIXEL_CLIP_KEY);
    localStorage.removeItem(IMPORTED_PALETTES_KEY);
  });

  it('o menu Cores oferece Importar paleta… e importar um .gpl aplica a paleta, guarda nas Importadas e desfaz com Ctrl+Z', async () => {
    await make({ width: '2', height: '2', pixels: '12/21' });
    const coresBtn = host.querySelector('.barra-menus [data-menu="cores"]') as HTMLButtonElement;
    coresBtn.click();
    fixture.detectChanges();
    const opts = [...host.querySelectorAll<HTMLButtonElement>('.menu-contexto .escolha')].map((b) => b.textContent?.trim() ?? '');
    expect(opts.some((t) => t.includes('Importar paleta'))).toBeTrue();

    const gpl = new File(['GIMP Palette\nName: Lospec Teste\n255 0 0\n0 255 0\n0 0 255\n'], 'lospec.gpl', { type: 'text/plain' });
    await fixture.componentInstance.importPaletteFile(gpl);
    fixture.detectChanges();

    expect(values['palette']).toBe('propria');
    expect(values['colors']).toBe('1#ff0000 2#00ff00 3#0000ff');
    expect(host.querySelector('.paleta-nome')?.textContent?.trim()).toBe('Lospec Teste');
    expect(host.querySelector('.paleta-campo .painel-n')?.textContent?.trim()).toBe('3');

    // Ctrl+Z volta à paleta anterior
    const board = host.querySelector('svg.folha') as SVGSVGElement;
    board.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(values['palette']).toBe('classica');
  });

  it('a folha de Paletas mostra a seção Importadas, permite trocar mantendo as cores do desenho e remover', async () => {
    await make({ width: '2', height: '1', pixels: '12' });
    const hex = new File(['ff0000\n00ff00\n'], 'vermelho-verde.hex', { type: 'text/plain' });
    await fixture.componentInstance.importPaletteFile(hex);
    fixture.detectChanges();

    // abre a folha de Paletas
    (host.querySelector('.paleta-campo') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const sheet = host.querySelector('dialog.paletas') as HTMLDialogElement;
    expect(sheet).not.toBeNull();
    expect(sheet.querySelector('.importar')).not.toBeNull();
    const titles = [...sheet.querySelectorAll('.secao-nome')].map((e) => e.textContent?.trim());
    expect(titles[0]).toBe('Importadas');
    expect(sheet.querySelector('.cartao.agora .cartao-titulo')?.textContent?.trim()).toBe('vermelho verde');

    // remove a paleta importada
    (sheet.querySelector('.cartao-tirar') as HTMLButtonElement).click();
    fixture.detectChanges();
    const titlesAfter = [...sheet.querySelectorAll('.secao-nome')].map((e) => e.textContent?.trim());
    expect(titlesAfter).not.toContain('Importadas');
  });
});
