import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { NotaRascunho } from './nota-rascunho';
import { ParteDaNota, type ParteId } from './parte-da-nota';

/**
 * O miolo das partes da ficha (PLANO-EDITAR-NA-LEITURA.md, R2): o editor e a leitura que escreve no lugar abrem a
 * mesma peça, que escreve no rascunho de quem usa.
 */
describe('ParteDaNota (o miolo das partes da ficha, sobre o rascunho)', () => {
  let r: NotaRascunho;

  function monta(parte: ParteId) {
    const f = TestBed.createComponent(ParteDaNota);
    f.componentRef.setInput('r', r);
    f.componentRef.setInput('parte', parte);
    f.detectChanges();
    return f;
  }

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    r = TestBed.runInInjectionContext(() => new NotaRascunho());
    r.kind.set('anotacoes');
  });

  afterEach(() => localStorage.clear());

  it('a Data: o dia digitado passa ao mês, o Hoje enche as três casas e a caneta lê como vai ficar', async () => {
    const f = monta('data');
    const el: HTMLElement = f.nativeElement;
    document.body.append(el);
    const dia = el.querySelector<HTMLInputElement>('#editor-data')!;
    dia.focus();
    dia.value = '1x';
    dia.dispatchEvent(new Event('input'));
    expect(r.dateDay()).toBe('1');
    expect(dia.value).toBe('1');
    expect(document.activeElement).toBe(dia);
    dia.value = '12';
    dia.dispatchEvent(new Event('input'));
    expect(document.activeElement?.id).toBe('editor-data-mes');

    el.querySelector<HTMLButtonElement>('.data-atalho')!.click();
    await f.whenStable();
    expect(r.dateValue()).toBe(r.today());
    expect(el.querySelector('.data-atalho')!.hasAttribute('disabled')).toBeTrue();
    expect(el.querySelector('.data-leitura')!.textContent!.trim()).toBe(r.dateReading());

    el.querySelectorAll<HTMLButtonElement>('.data-atalho')[1].click();
    expect(r.dateValue()).toBeNull();
    el.remove();
  });

  it('o ano anda com as setas: a anotação passa de hoje, e ao abrir o foco vai ao primeiro da parte', () => {
    const f = monta('data');
    const el: HTMLElement = f.nativeElement;
    document.body.append(el);
    r.dateYear.set('2026');
    const ano = el.querySelectorAll<HTMLInputElement>('.parte-ano input')[0];
    ano.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    expect(r.dateYear()).toBe('2027');
    f.componentInstance.focar();
    // o primeiro que se alcança na parte (o Hoje, como no editor de sempre)
    expect(document.activeElement?.textContent?.trim()).toBe('Hoje');
    el.remove();
  });

  it('Quem vê numa compartilhada diz o acesso dela: pública pelo grupo, mesmo marcada como privada (o 1344 da main)', () => {
    // a anotação privada num grupo compartilhado público: quem vê é todo mundo, e a etiqueta não pode dizer Privado
    Object.defineProperty(r, 'sharedRole', { value: () => 'dono' });
    Object.defineProperty(r, 'sharedPublic', { value: () => true });
    r.visibility.set('privada');
    const f = monta('quem');
    const tag = (f.nativeElement as HTMLElement).querySelector('.quem-tag.escolhida')!;
    expect(tag.textContent!.trim()).toBe('Público');
  });

  it('o Grupo: escolher outro tira da pasta, avisa quem usa e fecha; com o grupo compartilhado, só o diz', () => {
    r.noteCategory.set('Viagens');
    r.noteFolder.set('p1');
    const f = monta('grupo');
    const mudou = jasmine.createSpy('grupoMudou');
    const pronto = jasmine.createSpy('pronto');
    f.componentInstance.grupoMudou.subscribe(mudou);
    f.componentInstance.pronto.subscribe(pronto);
    f.debugElement.query(By.css('app-group-picker')).triggerEventHandler('categoryChange', 'Trabalho');
    expect(r.noteCategory()).toBe('Trabalho');
    expect(r.noteFolder()).toBeNull();
    expect(mudou).toHaveBeenCalledTimes(1);
    expect(pronto).toHaveBeenCalledTimes(1);

    f.componentRef.setInput('grupoPreso', 'Casa');
    f.detectChanges();
    expect(f.nativeElement.querySelector('app-group-picker')).toBeNull();
    expect(f.nativeElement.querySelector('.grupo-preso').textContent).toContain('Casa');
  });

  it('o mesmo grupo de novo não tira da pasta', () => {
    r.noteCategory.set('Viagens');
    r.noteFolder.set('p1');
    const f = monta('grupo');
    f.debugElement.query(By.css('app-group-picker')).triggerEventHandler('categoryChange', 'viagens');
    expect(r.noteFolder()).toBe('p1');
  });

  it('Quem vê: o recorte escolhido escreve no rascunho, e a dica diz o que acontece', () => {
    r.pickVisibility('publica');
    const f = monta('quem');
    const el: HTMLElement = f.nativeElement;
    const [publica, privada] = Array.from(el.querySelectorAll<HTMLInputElement>('input[name="editor-quem"]'));
    expect(publica.checked).toBeTrue();
    privada.click();
    f.detectChanges();
    expect(r.visibility()).toBe('privada');
    expect(el.querySelector('#editor-quem-dica')!.textContent!.trim()).toBe('Só você vê. Ninguém é avisado.');
  });

  it('os ids levam o sufixo de quem usa (dois editores ao lado)', () => {
    const f = monta('quem');
    f.componentRef.setInput('sx', '-2');
    f.detectChanges();
    expect(f.nativeElement.querySelector('#editor-quem-dica-2')).not.toBeNull();
    expect(f.nativeElement.querySelector('input[name="editor-quem-2"]')).not.toBeNull();
  });
});
