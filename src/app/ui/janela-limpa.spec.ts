import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FolderMoveSheet } from './folder-move-sheet';
import { LeftSheet } from './left-sheet';

/** As folhas simples na mão limpa (ui/_janela-limpa.scss): uma que perde o estilo abre transparente, e nada mais avisa. */
describe('as folhas simples na mão limpa (_janela-limpa.scss)', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] }));

  /** A janela lisa: o papel inteiro, o canto de 14px, reta, com o título à caneta e o fio da cor do lado. */
  const expectLimpa = (host: HTMLElement) => {
    const janela = host.querySelector<HTMLElement>('dialog[open] .janela')!;
    const css = getComputedStyle(janela);
    expect(css.backgroundColor).withContext('o papel').toBe('rgb(247, 244, 236)');
    expect(css.backgroundImage).withContext('sem grão').toBe('none');
    expect(css.borderRadius).toBe('14px');
    const titulo = janela.querySelector<HTMLElement>('.titulo')!;
    expect(getComputedStyle(titulo).fontFamily).toContain('Caveat');
    const fio = getComputedStyle(titulo, '::before');
    expect(fio.width).toBe('4px');
    expect(fio.backgroundColor).withContext('o fio da cor').not.toBe('rgba(0, 0, 0, 0)');
    const corpo = janela.querySelector<HTMLElement>('.corpo')!;
    expect(parseFloat(getComputedStyle(corpo).paddingLeft)).withContext('o respiro do corpo').toBeGreaterThan(12);
  };

  it('Mover para pasta, com a cor da anotação no fio', async () => {
    const fixture = TestBed.createComponent(FolderMoveSheet);
    fixture.componentRef.setInput('title', 'Mover “Redes”');
    fixture.componentRef.setInput('sub', 'Está em Dev');
    fixture.componentRef.setInput('stock', 'verde');
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    expectLimpa(fixture.nativeElement);
    fixture.destroy();
    fixture.nativeElement.remove();
  });

  it('O que ficou de fora', async () => {
    const fixture = TestBed.createComponent(LeftSheet);
    fixture.componentRef.setInput('left', [{ name: 'contrato.pdf', why: 'nao-abriu' }]);
    fixture.componentRef.setInput('reasons', [{ why: 'nao-abriu', title: 'Não abriram', text: 'O navegador não leu o arquivo.' }]);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    expectLimpa(fixture.nativeElement);
    fixture.nativeElement.querySelector('[data-entendi]').click();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('dialog').open).toBeFalse();
    fixture.destroy();
    fixture.nativeElement.remove();
  });
});
