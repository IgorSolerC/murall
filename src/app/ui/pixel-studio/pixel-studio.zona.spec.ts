import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PixelFiles } from '../../core/pixel-files';
import { STUDIO_VIEW_KEY, patchStudioView, readStudioView } from '../../core/pixel-studio-view';
import { Confirm } from '../confirm';
import { PixelStudio, StudioResult } from './pixel-studio';

/** "Só na zona" (PLANO-ATELIE-ASEPRITE.md, rodada G): o que começa numa zona da grade não sai dela. */
describe('pixel art: as ferramentas presas à zona da grade', () => {
  let fixture: ComponentFixture<PixelStudio>;
  let saved: StudioResult[];
  let asked: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const s = () => fixture.componentInstance as any;
  const at = (x: number, y: number) => ({ x, y });
  const rows = () => s().rows().map((r: string) => r.slice(0, 8)) as string[];
  async function settle(): Promise<void> {
    for (let i = 0; i < 4; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
      await new Promise((r) => setTimeout(r));
    }
  }
  /** Uma tela vazia de 8 × 4, com zonas de 4 × 4. */
  beforeEach(async () => {
    localStorage.removeItem(STUDIO_VIEW_KEY);
    patchStudioView({ grade: false });
    asked = 0;
    TestBed.configureTestingModule({
      imports: [PixelStudio],
      providers: [provideZonelessChangeDetection(), { provide: Confirm, useValue: { ask: () => Promise.resolve(true), choose: () => (asked++, Promise.resolve('confirm')) } }],
    });
    fixture = TestBed.createComponent(PixelStudio);
    fixture.componentRef.setInput('values', { width: '8', height: '4', pixels: '' });
    saved = [];
    fixture.componentInstance.saved.subscribe((r) => saved.push(r));
    document.body.appendChild(fixture.nativeElement);
    await settle();
    s().change({ grade: { x: 0, y: 0, w: 4, h: 4 } }, '');
    s().toggleZone();
  });
  afterEach(() => {
    fixture.nativeElement.querySelectorAll('dialog').forEach((d: HTMLDialogElement) => d.open && d.close());
    fixture.nativeElement.remove();
    TestBed.resetTestingModule();
    localStorage.removeItem(STUDIO_VIEW_KEY);
  });

  it('o balde pinta só a zona, pela mancha ou pela cor; desligado, a tela toda', () => {
    expect(readStudioView().grade).toBeTrue();
    s().press(at(5, 1), 'balde', false, false);
    expect(rows()).toEqual(Array(4).fill('00001111'));
    s().undo();
    expect(s().zona()).toBeTrue();
    s().setLook({ mancha: false });
    s().press(at(1, 1), 'balde', false, false);
    expect(rows()).toEqual(Array(4).fill('11110000'));
    s().undo();
    s().toggleZone();
    s().press(at(1, 1), 'balde', false, false);
    expect(rows()).toEqual(Array(4).fill('11111111'));
  });

  it('a varinha escolhe só na zona', () => {
    s().press(at(6, 2), 'varinha', false, false);
    const { bits } = s().sel();
    expect([...bits].filter(Boolean).length).toBe(16);
    expect(bits[4]).toBe(1);
    expect(bits[3]).toBe(0);
  });

  it('o traço que atravessa a zona para na beirada dela, e o seguinte começa em outra', () => {
    s().tool.set('lapis');
    s().press(at(2, 0), 'lapis', false, false);
    s().stroke([at(3, 0), at(4, 0), at(5, 0)]);
    s().endStroke();
    expect(rows()[0]).toBe('00110000');
    s().press(at(5, 0), 'lapis', false, false);
    s().endStroke();
    expect(rows()[0]).toBe('00110100');
  });

  it('com a simetria, o balde pinta a zona e a do outro lado', () => {
    s().setLook({ simetria: 'lado' });
    s().press(at(1, 1), 'balde', false, false);
    expect(rows()).toEqual(Array(4).fill('11111111'));
  });

  it('fica na pixel art: sair pergunta, e o arquivo guarda', async () => {
    s().press(at(1, 1), 'balde', false, false);
    await s().close();
    await settle();
    expect(asked).toBe(1);
    const doc = await TestBed.inject(PixelFiles).doc([saved[0].values['pixels']]);
    expect(doc!.zona).toBeTrue();
  });
});
