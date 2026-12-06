import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { GeradorPainel } from './gerador-painel';
import { emGrupos, emTrechos, urlSegura } from './item';

describe('o item: o endereço e a senha para digitar', () => {
  it('abre só http e https; sem esquema, entende como https', () => {
    expect(urlSegura('https://banco.exemplo/login')).toBe('https://banco.exemplo/login');
    expect(urlSegura('http://192.168.0.1')).toBe('http://192.168.0.1/');
    expect(urlSegura('mail.google.com')).toBe('https://mail.google.com/');
    expect(urlSegura('  banco.exemplo  ')).toBe('https://banco.exemplo/');
    for (const ruim of ['javascript:alert(1)', 'data:text/html,oi', 'file:///C:/x', 'vbscript:x', '', '   ', 'https://']) {
      expect(urlSegura(ruim)).withContext(ruim).toBeNull();
    }
  });

  it('a senha em grupos de 4, o último com o que sobrar', () => {
    expect(emGrupos('Xk9#mQ2$vL')).toEqual(['Xk9#', 'mQ2$', 'vL']);
    expect(emGrupos('abcd')).toEqual(['abcd']);
    expect(emGrupos('')).toEqual([]);
  });

  it('a senha em trechos de letras, números e símbolos, para pintar cada tipo', () => {
    expect(emTrechos('Xk9#mQ2$vL')).toEqual([
      { tipo: 'letra', texto: 'Xk' },
      { tipo: 'numero', texto: '9' },
      { tipo: 'simbolo', texto: '#' },
      { tipo: 'letra', texto: 'mQ' },
      { tipo: 'numero', texto: '2' },
      { tipo: 'simbolo', texto: '$' },
      { tipo: 'letra', texto: 'vL' },
    ]);
    expect(emTrechos('ação 42')).toEqual([
      { tipo: 'letra', texto: 'ação' },
      { tipo: 'simbolo', texto: ' ' },
      { tipo: 'numero', texto: '42' },
    ]);
    expect(emTrechos('')).toEqual([]);
    expect(emTrechos('a😀b').map((t) => t.texto).join('')).toBe('a😀b');
  });
});

describe('o painel do gerador', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('clicar no modo já selecionado não troca a senha na tela', async () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(GeradorPainel);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const texto = () => el.querySelector('.gerada')!.textContent!;
    const inicial = texto();
    const botoes = [...el.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
    botoes[0]!.click();
    await fixture.whenStable();
    expect(texto()).toBe(inicial);
    botoes[1]!.click();
    await fixture.whenStable();
    const frase = texto();
    expect(frase).not.toBe(inicial);
    botoes[1]!.click();
    await fixture.whenStable();
    expect(texto()).toBe(frase);
  });
});
