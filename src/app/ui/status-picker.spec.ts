import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StatusPicker } from './status-picker';

/** O Status do filtro "Como foi?" e do editor, no papel claro ou no grafite (a tinta de fora vem de quem usa). */
@Component({
  imports: [StatusPicker],
  template: `
    <div [style.--ink]="escura ? '#ece6db' : null" [style.background]="escura ? '#2b2825' : '#fffdf8'" style="padding: 14px">
      <app-status-picker kind="musicas" [value]="null" />
    </div>
  `,
})
class NoPapel {
  escura = false;
}

/** O brilho de "rgb(…)", "rgba(…)" ou "color(srgb …)", com o alfa por cima do fundo dado. */
function brilho(cor: string, fundo: [number, number, number]): number {
  const n = cor.match(/[\d.]+/g)!.map(Number);
  const srgb = cor.startsWith('color(');
  const rgb = n.slice(0, 3).map((v) => (srgb ? v * 255 : v));
  const a = n.length > 3 ? n[3] : 1;
  const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const [R, G, B] = rgb.map((v, i) => lin(v * a + fundo[i] * (1 - a)));
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}
function contraste(cor: string, fundo: [number, number, number]): number {
  const [a, b] = [brilho(cor, fundo), brilho(`rgb(${fundo.join(',')})`, fundo)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

describe('StatusPicker', () => {
  /**
   * O dono, 15/dez: no escuro, Pulei, Ouvi e No repeat sumiam no grafite. Os soltos são da tinta de quem está em volta
   * (`opcao-solta`, _mao-limpa.scss), sem recorte picotado.
   */
  for (const escura of [false, true]) {
    it(`no papel ${escura ? 'escuro' : 'claro'}, a opção não escolhida lê`, async () => {
      TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
      const fixture = TestBed.createComponent(NoPapel);
      fixture.componentInstance.escura = escura;
      document.body.appendChild(fixture.nativeElement);
      fixture.detectChanges();
      await fixture.whenStable();
      const fundo: [number, number, number] = escura ? [43, 40, 37] : [255, 253, 248];
      const soltas = [...fixture.nativeElement.querySelectorAll('.solta')] as HTMLElement[];
      expect(soltas.length).withContext('os três status').toBe(3);
      for (const r of soltas) expect(contraste(getComputedStyle(r).color, fundo)).withContext(`a letra de ${r.textContent}`).toBeGreaterThan(4.5);
      fixture.nativeElement.remove();
    });
  }
});
