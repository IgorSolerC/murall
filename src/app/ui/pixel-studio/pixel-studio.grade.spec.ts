import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PixelFiles } from '../../core/pixel-files';
import { GRID_DEFAULT, PixelGrid } from '../../core/pixel-grid';
import { STUDIO_VIEW_KEY, patchStudioView, readStudioView } from '../../core/pixel-studio-view';
import { WidgetValues } from '../../core/widgets';
import { Confirm } from '../confirm';
import { PixelStudio, StudioResult } from './pixel-studio';

/** A grade sob medida (PLANO-ATELIE-ASEPRITE.md, rodada G): o tamanho que a pessoa quiser, guardado na pixel art. */
describe('pixel art: a grade do ateliê', () => {
  let fixture: ComponentFixture<PixelStudio>;
  let host: HTMLElement;
  let saved: StudioResult[];
  let asked: number;

  async function make(values: WidgetValues): Promise<void> {
    asked = 0;
    TestBed.configureTestingModule({
      imports: [PixelStudio],
      providers: [provideZonelessChangeDetection(), { provide: Confirm, useValue: { ask: () => Promise.resolve(true), choose: () => (asked++, Promise.resolve('confirm')) } }],
    });
    fixture = TestBed.createComponent(PixelStudio);
    fixture.componentRef.setInput('values', values);
    saved = [];
    fixture.componentInstance.saved.subscribe((r) => saved.push(r));
    host = fixture.nativeElement;
    document.body.appendChild(host);
    await settle();
  }
  async function settle(): Promise<void> {
    for (let i = 0; i < 4; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
      await new Promise((r) => setTimeout(r));
    }
    fixture.detectChanges();
  }
  function shut(): void {
    host?.querySelectorAll('dialog').forEach((d) => d.open && d.close());
    host?.remove();
  }
  beforeEach(() => localStorage.removeItem(STUDIO_VIEW_KEY));
  afterEach(() => {
    shut();
    TestBed.resetTestingModule();
    localStorage.removeItem(STUDIO_VIEW_KEY);
  });

  const studio = () => fixture.componentInstance as unknown as Record<string, (...a: unknown[]) => unknown>;
  const grade = () => studio()['grade']() as PixelGrid;
  const lines = () => host.querySelector('.fios.fortes')?.getAttribute('d') ?? '';
  type Item = { id: string; label: string; run: () => void };
  const item = (id: string) => (studio()['barMenus']() as { sections: Item[][] }[]).flatMap((m) => m.sections.flat()).find((i) => i.id === id)!;
  const sheet = () => host.querySelector<HTMLDialogElement>('dialog.folha-grade');
  async function openSheet(): Promise<HTMLInputElement[]> {
    item('tamanho-grade').run();
    await settle();
    return [...sheet()!.querySelectorAll('input')];
  }
  function type(el: HTMLInputElement, v: string): void {
    el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  }
  async function submit(): Promise<void> {
    sheet()!.querySelector<HTMLButtonElement>('[type=submit]')!.click();
    await settle();
  }

  it('a de 8 em 8 continua a de quem nunca mexeu', async () => {
    await make({ width: '32', height: '16', pixels: '1' });
    expect(lines()).toBe('M8 0V16M16 0V16M24 0V16M0 8H32');
    expect(item('grade').label).toBe('Grade de 8 × 8');
  });

  it('a folha muda a largura, a altura e o começo: a mesa mostra enquanto se escolhe, e Cancelar volta', async () => {
    await make({ width: '32', height: '32', pixels: '1' });
    let [w, h, x, y] = await openSheet();
    type(w, '10');
    type(h, '20');
    type(x, '2');
    type(y, '24');
    expect(lines()).toBe('M2 0V32M12 0V32M22 0V32M0 4H32M0 24H32');
    expect(grade()).toEqual(GRID_DEFAULT);
    sheet()!.querySelector<HTMLButtonElement>('.tamanho-pe .papel')!.click();
    await settle();
    expect(sheet()).toBeNull();
    expect(lines()).toContain('M8 0V32');
    [w, h, x, y] = await openSheet();
    type(w, '10');
    type(h, '20');
    type(x, '2');
    type(y, '24');
    await submit();
    expect(grade()).toEqual({ x: 2, y: 4, w: 10, h: 20 });
    expect(item('grade').label).toBe('Grade de 10 × 20');
    studio()['undo']();
    expect(grade()).toEqual(GRID_DEFAULT);
    studio()['redo']();
    expect(grade().w).toBe(10);
  });

  it('um campo vazio no meio da escrita não muda a mesa nem deixa aplicar', async () => {
    await make({ width: '32', height: '32', pixels: '1' });
    const [w] = await openSheet();
    type(w, '');
    expect(w.value).toBe('');
    expect(lines()).toContain('M8 0V32');
    expect(sheet()!.querySelector<HTMLButtonElement>('[type=submit]')!.disabled).toBeTrue();
    // (e diz por quê, no lugar da dica)
    expect(w.getAttribute('aria-invalid')).toBe('true');
    expect(sheet()!.querySelector('.grade-erro')!.textContent).toContain('de 1 a 16.384 pontos');
    type(w, '15.6');
    expect(lines()).toContain('M16 0V32M0 8H32');
    expect(sheet()!.querySelector<HTMLButtonElement>('[type=submit]')!.disabled).toBeFalse();
    expect(sheet()!.querySelector('.grade-erro')).toBeNull();
    expect(w.getAttribute('aria-invalid')).toBe('false');
  });

  it('com a grade escondida, mudar o tamanho a mostra; a seleção vira a primeira zona', async () => {
    patchStudioView({ grade: false });
    await make({ width: '32', height: '32', pixels: '1' });
    expect(lines()).toBe('');
    const bits = new Uint8Array(32 * 32);
    for (let y = 5; y < 17; y++) for (let x = 3; x < 13; x++) bits[y * 32 + x] = 1;
    (fixture.componentInstance as unknown as { sel: { set(v: unknown): void } }).sel.set({ w: 32, h: 32, bits });
    await openSheet();
    sheet()!.querySelector<HTMLButtonElement>('.grade-selecao')!.click();
    await submit();
    expect(grade()).toEqual({ x: 3, y: 5, w: 10, h: 12 });
    expect(readStudioView().grade).toBeTrue();
  });

  it('acompanha o desenho que cresce e que gira; a de sempre fica no canto', async () => {
    await make({ width: '20', height: '10', pixels: '1' });
    studio()['rotate']('cw');
    expect(grade()).toEqual(GRID_DEFAULT);
    studio()['undo']();
    studio()['change']({ grade: { x: 2, y: 0, w: 6, h: 5 } }, '');
    studio()['rotate']('cw');
    expect(grade()).toEqual({ x: 0, y: 2, w: 5, h: 6 });
    studio()['undo']();
    expect(grade()).toEqual({ x: 2, y: 0, w: 6, h: 5 });
  });

  it('de longe, a grade de zonas pequenas não vira uma mancha, e os fios não ficam com buracos', async () => {
    await make({ width: '32', height: '32', pixels: '1' });
    studio()['change']({ grade: { x: 0, y: 0, w: 1, h: 16 } }, '');
    (fixture.componentInstance as unknown as { zoom: { set(v: number): void } }).zoom.set(6);
    fixture.detectChanges();
    expect(lines()).toBe('M0 16H32');
    expect(host.querySelector('.fios:not(.fortes)')!.getAttribute('d')).toContain('M1 0V32');
  });

  it('só a grade mudada já é uma mudança: sair pergunta, e a obra abre de novo com ela', async () => {
    await make({ width: '16', height: '16', pixels: '1' });
    const [w] = await openSheet();
    type(w, '5');
    await submit();
    await studio()['close']();
    await settle();
    expect(asked).toBe(1);
    const src = saved[0].values['pixels'];
    const doc = await TestBed.inject(PixelFiles).doc([src]);
    expect(doc!.grade).toEqual({ x: 0, y: 0, w: 5, h: 8 });
    shut();
    TestBed.resetTestingModule();
    await make(saved[0].values);
    for (let i = 0; i < 50 && studio()['opening'](); i++) await settle();
    expect(grade()).toEqual({ x: 0, y: 0, w: 5, h: 8 });
    await studio()['close']();
    expect(asked).toBe(0);
  });
});
