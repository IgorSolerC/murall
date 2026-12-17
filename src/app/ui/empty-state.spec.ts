import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { expectVazioPadrao } from '../testing/vazio.spec';
import { EmptyState } from './empty-state';

@Component({
  imports: [EmptyState],
  template: `
    <app-empty-state titulo="Seu mural está vazio">
      <p>O que é e de onde vem.</p>
      <div vazio-acoes>
        <button type="button" class="principal">Começar</button>
        <a href="#/ajustes">Tenho um backup</a>
      </div>
      <ol vazio-vagas><li class="vazio-vaga"></li></ol>
    </app-empty-state>
    <app-empty-state titulo="Nada com “x”" tom="nada" [anuncia]="true">
      <p>Nenhuma anotação fala de “x”.</p>
    </app-empty-state>
  `,
})
class Host {}

describe('EmptyState (o cartão do mural vazio)', () => {
  let el: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(Host);
    el = fixture.nativeElement;
    document.body.appendChild(el);
    await fixture.whenStable();
  });

  afterEach(() => el.remove());

  it('o primeiro uso: a cartolina verde, o texto, os botões no padrão e as vagas ao lado', () => {
    const [comeco, nada] = [...el.querySelectorAll<HTMLElement>('app-empty-state')];
    expectVazioPadrao(comeco);
    const cartao = comeco.querySelector<HTMLElement>('.vazio-cartao')!;
    expect(cartao.dataset['cor']).toBe('verde');
    expect(cartao.getAttribute('aria-live')).toBeNull();
    expect(comeco.querySelector('.vazio-texto p')!.textContent).toBe('O que é e de onde vem.');
    // as vagas ficam fora do cartão, na fileira dele (da altura dele)
    const vagas = comeco.querySelector<HTMLElement>('[vazio-vagas]')!;
    expect(vagas.parentElement).toBe(comeco);
    if (innerWidth >= 900) expect(vagas.getBoundingClientRect().height).toBeCloseTo(cartao.offsetHeight, -1);
    expect(nada.querySelector('.vazio-acoes')!.childElementCount).toBe(0);
    expect(getComputedStyle(nada.querySelector('.vazio-acoes')!).display).withContext('sem botões, sem o vão deles').toBe('none');
  });

  it('o "nada aqui": a laranja, no meio, e o leitor de tela diz quando aparece', () => {
    const nada = el.querySelectorAll<HTMLElement>('app-empty-state')[1];
    expectVazioPadrao(nada, 'nada');
    const cartao = nada.querySelector<HTMLElement>('.vazio-cartao')!;
    expect(cartao.dataset['cor']).toBe('laranja');
    expect(cartao.getAttribute('aria-live')).toBe('polite');
    // dois cartões na página: cada título com o seu id
    const ids = [...el.querySelectorAll('app-empty-state h2')].map((h) => h.id);
    expect(new Set(ids).size).toBe(2);
  });
});
