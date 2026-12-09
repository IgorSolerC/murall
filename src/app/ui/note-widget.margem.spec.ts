import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NoteWidget } from './note-widget';

/** O widget colado (a Nota) não leva o jeito da folha em volta: as listas e os títulos dele são os da folha dele. */
describe('o widget no texto que pendura as listas', () => {
  it('não pendura as listas nem aumenta os títulos do que vem dentro, em qualquer lugar (no Editar também: pedido do dono em 09/dez)', () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    // a folha do Editar no laboratório: as listas penduradas na margem e os títulos maiores, fora de um texto da leitura
    const folha = document.createElement('div');
    folha.style.cssText = '--lista-pendura: 1; --t1-mais: 1.3; --t2-mais: 1.2';
    document.body.appendChild(folha);
    const fixture = TestBed.createComponent(NoteWidget);
    fixture.componentRef.setInput('name', 'contador');
    fixture.componentRef.setInput('args', ['2030-01-01']);
    folha.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const cs = getComputedStyle(fixture.nativeElement as HTMLElement);
    expect(cs.getPropertyValue('--lista-pendura').trim()).toBe('0');
    expect(cs.getPropertyValue('--t1-mais').trim()).toBe('1');
    expect(cs.getPropertyValue('--t2-mais').trim()).toBe('1');
    fixture.destroy();
    folha.remove();
  });
});
