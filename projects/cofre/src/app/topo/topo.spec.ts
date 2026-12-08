import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BOTTONS, PARTES_DO_SITE } from '../../../../../shared/topo-do-murall';
import { Topo } from './topo';

describe('o topo do cofre', () => {
  afterEach(() => TestBed.resetTestingModule());

  async function montar(): Promise<HTMLElement> {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(Topo);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const textos = (el: HTMLElement, seletor: string) => [...el.querySelectorAll<HTMLElement>(seletor)].map((a) => a.textContent!.trim());
  const enderecos = (el: HTMLElement, seletor: string) => [...el.querySelectorAll<HTMLAnchorElement>(seletor)].map((a) => a.getAttribute('href'));

  it('as partes do site, da mesma lista do topo do Murall, com Outros aberto (o cofre mora lá) e o fio da cor dela', async () => {
    const el = await montar();
    expect(textos(el, '.parte')).toEqual(PARTES_DO_SITE.map((p) => p.label));
    expect(enderecos(el, '.parte')).toEqual(['https://murall.igorsc.com.br/#/anotacoes', 'https://murall.igorsc.com.br/#/analises', 'https://murall.igorsc.com.br/#/extras']);
    expect(textos(el, '.parte.on')).toEqual(['Outros']);
    // a cor de cada parte vem da mesma lista (PLANO-TOPO.md, T2)
    expect([...el.querySelectorAll<HTMLElement>('.parte')].map((a) => a.style.getPropertyValue('--cor'))).toEqual(PARTES_DO_SITE.map((p) => `var(--stock-${p.cor})`));
    // a linha na parede: nada do varal de antes
    expect(el.querySelector('.cartaz, .barbante, .prendedor, .tachinha')).toBeNull();
  });

  it('o pé do celular: as três partes com o desenho e o nome, Outros aberta, links para o Murall (PLANO-TOPO.md, T6)', async () => {
    const el = await montar();
    expect(textos(el, '.pe .pe-parte')).toEqual([...PARTES_DO_SITE.map((p) => p.label), 'Amigos']);
    expect(enderecos(el, '.pe .pe-parte').slice(0, 3)).toEqual(enderecos(el, '.partes .parte'));
    expect(enderecos(el, '.pe .pe-parte').at(-1)).toBe('https://murall.igorsc.com.br/#/amigos');
    expect(textos(el, '.pe .pe-parte.on')).toEqual(['Outros']);
    // o desenho de cada parte: o caderno, a estrela e as formas (a de Outros tem o quadrado)
    expect(el.querySelectorAll('.pe .pilula svg').length).toBe(4);
    expect(el.querySelector('.pe .pe-parte.on svg rect')).not.toBeNull();
  });

  it('você: Perfil com uma pessoa no lugar da foto, Amigos sem número, Ajustes', async () => {
    const el = await montar();
    expect(textos(el, '.botao-voce .legenda')).toEqual(BOTTONS.map((b) => b.label));
    expect(enderecos(el, '.botao-voce')).toEqual(['https://murall.igorsc.com.br/#/perfil', 'https://murall.igorsc.com.br/#/amigos', 'https://murall.igorsc.com.br/#/ajustes']);
    const desenhos = [...el.querySelectorAll('.botao-voce svg.desenho')];
    expect(desenhos.length).toBe(3);
    // a pessoa do Perfil: a cabeça e os ombros
    expect([...desenhos[0]!.children].map((c) => c.tagName)).toEqual(['circle', 'path']);
    expect(el.querySelector('.selo, .emoji, .foto')).toBeNull();
    expect(el.querySelector('.adicionar')).toBeNull();
  });

  it('embaixo do topo, sem abas: a volta para Outros (como nas páginas de dentro dela no Murall) e o logo do Cofre', async () => {
    const el = await montar();
    expect(textos(el, '.secao')).toEqual(['Outros']);
    expect(enderecos(el, '.secao.volta')).toEqual(['https://murall.igorsc.com.br/#/extras']);
    expect(el.querySelectorAll('.volta svg.seta path').length).toBe(2);
    expect(el.querySelector('[aria-current="page"]')).toBeNull();
    expect(el.querySelector('.logo-cofre')!.textContent!.trim()).toBe('Cofre');
  });

  it('o cartaz leva de volta ao Murall; os links para fora não levam o endereço daqui nem abrem outra aba', async () => {
    const el = await montar();
    const cartaz = el.querySelector<HTMLAnchorElement>('.marca')!;
    expect(cartaz.getAttribute('href')).toBe('https://murall.igorsc.com.br/');
    expect(cartaz.getAttribute('aria-label')).toBe('Murall');
    const fora = [...el.querySelectorAll<HTMLAnchorElement>('a')];
    // o nome, as 3 partes, os 3 de você, as 3 partes e Amigos no pé do celular, e a volta para Outros
    expect(fora.length).toBe(1 + 3 + 3 + 4 + 1);
    expect(fora.every((a) => a.getAttribute('rel') === 'noreferrer' && !a.hasAttribute('target'))).toBe(true);
  });
});
