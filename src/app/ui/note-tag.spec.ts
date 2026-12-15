import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NoteTag } from './note-tag';
import { TagPicker } from './tag-picker';

/** A tag é papel claro (com cor) ou pardo (sem cor): a tinta dela não muda com a cartolina por baixo. */

@Component({
  imports: [NoteTag],
  template: `
    <div style="--ink: rgb(243 236 224 / 0.8); color: var(--ink)">
      <app-note-tag label="urgente" color="#2d8bd6" />
      <app-note-tag label="casa" />
    </div>
  `,
})
class NaCartolinaEscura {}

/** O seletor de tags na parte Tags da leitura que escreve (o papel solto, ui/_parte-limpa.scss), no claro ou no escuro. */
@Component({
  imports: [TagPicker],
  template: `
    <div class="parte-limpa" [style.--ink]="escura ? '#ece6db' : null" [style.background]="escura ? '#2b2825' : '#fffdf8'" style="width: 26rem; padding: 14px">
      <app-tag-picker [tags]="['Grande']" [library]="[{ label: 'Grande', n: 4 }, { label: 'Rápido', n: 7 }, { label: 'Médio', n: 2 }]" />
    </div>
  `,
})
class NaParteDaLeitura {
  escura = false;
}

/** O brilho de "rgb(…)", "rgba(…)" ou "color(srgb …)", com o alfa (e a opacidade) por cima do fundo dado. */
function brilho(cor: string, fundo: [number, number, number], opacidade = 1): number {
  const n = cor.match(/[\d.]+/g)!.map(Number);
  const srgb = cor.startsWith('color(');
  const rgb = n.slice(0, 3).map((v) => (srgb ? v * 255 : v));
  const a = (n.length > 3 ? n[3] : 1) * opacidade;
  const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const [R, G, B] = rgb.map((v, i) => lin(v * a + fundo[i] * (1 - a)));
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}
function contraste(cor: string, fundo: [number, number, number], opacidade = 1): number {
  const [a, b] = [brilho(cor, fundo, opacidade), brilho(`rgb(${fundo.join(',')})`, fundo)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

describe('NoteTag', () => {
  it('na cartolina escura, a tag com cor e a sem cor continuam em tinta escura', () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(NaCartolinaEscura);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const [comCor, semCor] = [...fixture.nativeElement.querySelectorAll('app-note-tag')] as HTMLElement[];
    expect(comCor.classList).toContain('cor');
    expect(getComputedStyle(comCor).color).toBe('rgb(21, 21, 21)');
    expect(getComputedStyle(semCor).color).toBe('rgb(58, 42, 20)');
    fixture.nativeElement.remove();
  });

  /**
   * O dono, 15/dez: no escuro, as tags não marcadas ("Rápido", "Médio") ficavam pretas no grafite. A regra da etiqueta
   * não marcada na parte limpa nunca pegava (o Angular a compilava para a própria etiqueta com as duas classes).
   */
  for (const escura of [false, true]) {
    it(`no seletor da parte Tags ${escura ? 'escura' : 'clara'}, a tag não marcada lê no papel, e a lista não rola de lado`, async () => {
      TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
      const fixture = TestBed.createComponent(NaParteDaLeitura);
      fixture.componentInstance.escura = escura;
      document.body.appendChild(fixture.nativeElement);
      fixture.detectChanges();
      await fixture.whenStable();
      const fundo: [number, number, number] = escura ? [43, 40, 37] : [255, 253, 248];
      const soltas = [...fixture.nativeElement.querySelectorAll('app-note-tag.ghost')] as HTMLElement[];
      expect(soltas.length).withContext('Rápido e Médio, não marcadas').toBe(2);
      for (const t of soltas) {
        const css = getComputedStyle(t);
        expect(contraste(css.color, fundo)).withContext(`a letra de ${t.textContent}`).toBeGreaterThan(4.5);
        expect(contraste(css.outlineColor, fundo)).withContext(`o contorno de ${t.textContent}`).toBeGreaterThan(1.8);
      }
      // no claro, a mesma tinta de antes
      if (!escura) expect(brilho(getComputedStyle(soltas[0]).color, fundo)).toBeCloseTo(brilho('rgba(21, 21, 21, 0.74)', fundo), 3);
      const marcada = fixture.nativeElement.querySelector('app-note-tag:not(.ghost)') as HTMLElement;
      expect(marcada.textContent).toContain('Grande');
      const n = fixture.nativeElement.querySelector('.n') as HTMLElement;
      expect(contraste(getComputedStyle(n).color, fundo, +getComputedStyle(n).opacity)).withContext('o número').toBeGreaterThan(4.5);
      // a barra de rolar de lado só aparece quando algo passa da largura (a estrela passava 2px)
      const lista = fixture.nativeElement.querySelector('.lista') as HTMLElement;
      expect(lista.scrollWidth).withContext('nada passa da largura da lista').toBeLessThanOrEqual(lista.clientWidth);
      fixture.nativeElement.remove();
    });
  }
});
