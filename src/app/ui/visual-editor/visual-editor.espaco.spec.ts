import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { VisualEditor, larguraDoEspaco } from './visual-editor';

/**
 * A largura do espaço da letra da folha (o recuo das linhas é contado em espaços, como na leitura). Ela é medida sem pôr
 * nada na página: um espaço posto na página para medir, no meio da montagem do Visual, obrigava o navegador a refazer o
 * layout da página inteira (pedido do dono em 09/dez: "Clicar em Editar demora ~2 s… tem que ser instantâneo").
 */
describe('o espaço da letra no Visual', () => {
  afterEach(() => document.querySelectorAll('.teste-espaco').forEach((el) => el.remove()));

  /** O espaço medido como antes: 40 deles na página, na letra de `estilo`. */
  function naPagina(estilo: string): { largura: number; letra: CSSStyleDeclaration; espacos: CSSStyleDeclaration } {
    const caixa = document.createElement('div');
    caixa.className = 'teste-espaco';
    caixa.style.cssText = estilo;
    const s = document.createElement('span');
    s.style.whiteSpace = 'pre';
    s.textContent = ' '.repeat(40);
    caixa.append(s);
    document.body.append(caixa);
    return { largura: s.getBoundingClientRect().width / 40, letra: getComputedStyle(caixa), espacos: getComputedStyle(caixa) };
  }

  for (const estilo of [
    'font: 16px sans-serif',
    'font: italic 700 20px Georgia, serif',
    'font: 15px monospace; letter-spacing: 1px',
    'font: 18px serif; word-spacing: 3px',
    'font-family: var(--f-hand); font-size: 17px',
  ]) {
    it(`medido sem a página é o mesmo da página (${estilo})`, () => {
      const { largura, letra, espacos } = naPagina(estilo);
      expect(largura).toBeGreaterThan(0);
      expect(larguraDoEspaco(letra, espacos)).toBeCloseTo(largura, 2);
    });
  }

  it('o segundo Visual já nasce com o espaço, sem ler a página no meio da montagem; e confere depois do primeiro desenho', async () => {
    TestBed.configureTestingModule({ imports: [VisualEditor], providers: [provideZonelessChangeDetection()] });
    const primeiro = TestBed.createComponent(VisualEditor);
    primeiro.componentRef.setInput('texto', 'um\n  dois');
    document.body.appendChild(primeiro.nativeElement);
    await primeiro.whenStable();
    const medido = (primeiro.nativeElement as HTMLElement).style.getPropertyValue('--vis-espaco');
    expect(medido).toMatch(/px$/);

    // quem lê a página durante a montagem (o ngOnInit) do segundo, e o espaço que ele tem ao fim dela
    const proto = VisualEditor.prototype as unknown as { ngOnInit: () => void };
    const montagem = proto.ngOnInit;
    const original = window.getComputedStyle;
    let montando = false;
    let leituras = 0;
    let aoMontar = '';
    window.getComputedStyle = function (el: Element, p?: string | null) {
      if (montando) leituras++;
      return original.call(window, el, p);
    };
    proto.ngOnInit = function (this: VisualEditor) {
      montando = true;
      try {
        montagem.call(this);
      } finally {
        montando = false;
      }
      aoMontar = ((this as unknown as { host: HTMLElement }).host ?? document.createElement('i')).style.getPropertyValue('--vis-espaco');
    };
    try {
      const segundo = TestBed.createComponent(VisualEditor);
      segundo.componentRef.setInput('texto', 'três\n  quatro');
      document.body.appendChild(segundo.nativeElement);
      await segundo.whenStable();
      expect(leituras).withContext('leituras da página durante a montagem').toBe(0);
      expect(aoMontar).toBe(medido);
      // conferido depois do primeiro desenho: o mesmo
      expect((segundo.nativeElement as HTMLElement).style.getPropertyValue('--vis-espaco')).toBe(medido);
      (segundo.nativeElement as HTMLElement).remove();
      segundo.destroy();
    } finally {
      window.getComputedStyle = original;
      proto.ngOnInit = montagem;
      (primeiro.nativeElement as HTMLElement).remove();
      primeiro.destroy();
    }
  });
});
