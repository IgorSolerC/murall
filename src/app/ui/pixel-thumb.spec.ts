import { Component, provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { readPixelArt } from '../core/pixel-art';
import { PixelThumb } from './pixel-thumb';

/** Uma obra em pé (2 × 3) e uma deitada (3 × 2), nas caixas de grade em que a miniatura costuma entrar. */
@Component({
  imports: [PixelThumb],
  template: `
    @for (a of arts; track $index) {
      <span class="quadrado" style="display: grid; width: 120px; aspect-ratio: 1"><app-pixel-thumb [art]="a" /></span>
      <span class="fixa" style="display: grid; width: 52px; height: 52px"><app-pixel-thumb [art]="a" /></span>
      <span class="meio" style="display: grid; place-items: center; width: 64px; height: 64px"><app-pixel-thumb [art]="a" /></span>
      <span class="bloco" style="display: block; width: 90px; aspect-ratio: 1"><app-pixel-thumb [art]="a" /></span>
    }
  `,
})
class Caixas {
  readonly arts = [readPixelArt(['2x3', '12/21/12']), readPixelArt(['3x2', '121/212'])];
}

describe('a miniatura da pixel art (PixelThumb)', () => {
  let fixture: ComponentFixture<Caixas> | undefined;
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] }));
  afterEach(() => {
    fixture?.nativeElement.remove();
    fixture?.destroy();
    fixture = undefined;
  });

  it('toma o tamanho do lugar, nunca o do desenho: a obra em pé não estica a caixa de grade', async () => {
    fixture = TestBed.createComponent(Caixas);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const boxes = [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.quadrado, .fixa, .meio, .bloco')];
    expect(boxes.length).toBe(8);
    for (const box of boxes) {
      const b = box.getBoundingClientRect();
      const t = box.querySelector('app-pixel-thumb')!.getBoundingClientRect();
      const name = `${box.className} ${box.querySelector('svg')!.getAttribute('viewBox')}`;
      // a caixa continua quadrada, e a miniatura a enche sem passar dela (o desenho fica inteiro e no meio, pelo viewBox)
      expect(Math.abs(b.height - b.width)).withContext(name).toBeLessThan(0.5);
      expect(Math.abs(t.width - b.width)).withContext(name).toBeLessThan(0.5);
      expect(Math.abs(t.height - b.height)).withContext(name).toBeLessThan(0.5);
    }
  });
});
