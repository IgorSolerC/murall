import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { STUDIO_VIEW_KEY, readStudioView } from '../../core/pixel-studio-view';
import { WidgetValues } from '../../core/widgets';
import { Confirm } from '../confirm';
import { PixelStudio } from './pixel-studio';

/** A vista do ateliê (PLANO-ATELIE-LAYOUT.md): as cores coladas, as camadas embaixo e o que a pessoa arruma nele. */
describe('pixel art: a vista do ateliê', () => {
  let fixture: ComponentFixture<PixelStudio>;
  let values: WidgetValues;
  let host: HTMLElement;

  async function make(start: WidgetValues, inputs: Record<string, unknown> = {}): Promise<void> {
    TestBed.configureTestingModule({
      imports: [PixelStudio],
      providers: [provideZonelessChangeDetection(), { provide: Confirm, useValue: { ask: () => Promise.resolve(true), choose: () => Promise.resolve('confirm') } }],
    });
    fixture = TestBed.createComponent(PixelStudio);
    values = { ...start };
    fixture.componentRef.setInput('values', values);
    for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
    fixture.componentInstance.changed.subscribe((p) => (values = { ...values, ...p }));
    host = fixture.nativeElement;
    document.body.appendChild(host);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  function close(): void {
    host?.querySelectorAll('dialog').forEach((d) => d.open && d.close());
    host?.remove();
    TestBed.resetTestingModule();
  }
  beforeEach(() => localStorage.removeItem(STUDIO_VIEW_KEY));
  afterEach(() => {
    close();
    localStorage.removeItem(STUDIO_VIEW_KEY);
  });

  const studio = () => fixture.componentInstance as unknown as Record<string, (...a: unknown[]) => unknown>;
  type Item = { id: string; on?: boolean; run: () => void };
  const item = (list: string, id: string) => (studio()[list]() as Item[][]).flat().find((i) => i.id === id)!;

  describe('as cores coladas (rodada 1)', () => {
    const swatches = () => [...host.querySelectorAll<HTMLElement>('.soltas .pastilha')];

    it('um fio de 1 ponto entre as pastilhas, todas quadradas e do mesmo tamanho', async () => {
      await make({ width: '2', height: '1', palette: 'completa' });
      const [a, b] = swatches().map((e) => e.getBoundingClientRect());
      expect(Math.round(b.left - a.right)).toBe(1);
      expect(Math.round(a.width)).toBe(Math.round(a.height));
      expect(getComputedStyle(swatches()[0]).borderTopLeftRadius).toBe('0px');
    });

    it('o tamanho das pastilhas fica escolhido, no "…" das cores e no Exibir, e vale na próxima abertura', async () => {
      await make({ width: '2', height: '1', palette: 'completa' });
      const side = () => swatches()[0].getBoundingClientRect().width;
      const medium = side();
      item('panelColorItems', 'cores-pequenas').run();
      fixture.detectChanges();
      expect(side()).toBeLessThan(medium);
      expect(item('panelColorItems', 'cores-pequenas').on).toBeTrue();
      expect(readStudioView().cores).toBe('pequenas');
      item('panelColorItems', 'cores-grandes').run();
      fixture.detectChanges();
      expect(side()).toBeGreaterThan(medium);
      const was = JSON.stringify(values);
      close();
      await make({ width: '2', height: '1', palette: 'completa' });
      expect(side()).toBeGreaterThan(medium);
      // a vista não entra no desenho
      expect(JSON.stringify(values)).toBe(was);
      const exibir = (studio()['barMenus']() as { id: string; sections: Item[][] }[]).find((m) => m.id === 'exibir')!;
      expect(exibir.sections.flat().filter((i) => i.id.startsWith('cores-') && i.on).map((i) => i.id)).toEqual(['cores-grandes']);
    });

    it('o campo da paleta diz quantas cores há, e o Novo grupo é uma tecla ao lado dele', async () => {
      await make({ width: '2', height: '1', palette: 'completa' });
      expect(host.querySelector('.paleta-campo')!.getAttribute('aria-label')).toBe('Paleta Completa, 61 cores. Trocar');
      expect(host.querySelector('.paleta-campo .painel-n')!.textContent).toBe('61');
      (host.querySelector('.cores-topo .novo-grupo') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(values['groups']).toContain('grupos [Grupo 1]');
    });

    it('a cor da frente que veio de longe rola para a vista, só na paleta', async () => {
      await make({ width: '2', height: '1', palette: 'completa' });
      const box = host.querySelector('.cores-paleta') as HTMLElement;
      box.style.cssText = 'height: 22px; max-height: 22px; width: 240px; overflow-y: auto; flex: none';
      const painel = host.querySelector('.painel') as HTMLElement;
      const before = painel.scrollTop;
      studio()['chooseInk'](61);
      fixture.detectChanges();
      await fixture.whenStable();
      const b = box.getBoundingClientRect();
      const r = (host.querySelector('.pastilha.on') as HTMLElement).getBoundingClientRect();
      expect(r.top).toBeGreaterThanOrEqual(b.top - 1);
      expect(r.bottom).toBeLessThanOrEqual(b.bottom + 1);
      expect(box.scrollTop).toBeGreaterThan(0);
      expect(painel.scrollTop).toBe(before);
      studio()['chooseInk'](1);
      fixture.detectChanges();
      await fixture.whenStable();
      expect(box.scrollTop).toBeLessThan(8);
    });

    it('a da frente e a do fundo são marcadas por dentro da pastilha (nada cobre a vizinha)', async () => {
      await make({ width: '2', height: '1', palette: 'completa' });
      const on = host.querySelector('.pastilha.on') as HTMLElement;
      expect(getComputedStyle(on).translate).toBe('none');
      expect(getComputedStyle(on).boxShadow).toContain('inset');
      const back = host.querySelector('.pastilha.fundo') as HTMLElement;
      expect(getComputedStyle(back).outlineStyle).toBe('none');
      expect(getComputedStyle(back, '::before').borderTopStyle).toBe('dashed');
    });
  });
});
