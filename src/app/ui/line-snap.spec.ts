import { Component, ElementRef, inject, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { snapToLines } from './line-snap';

@Component({
  selector: 'app-peca-pauta',
  template: `<div class="peca" [style.height.px]="alto()"></div>`,
  styles: `
    :host {
      display: block;
      box-sizing: border-box;
      padding: 3px 0 7px;
      line-height: 30px;
    }
  `,
})
class PecaPauta {
  readonly alto = signal(140);
  readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  constructor() {
    snapToLines('.peca');
  }
}

/** A peça que cresce até a linha (o `fill`): a folga vai para dentro dela, no padding de baixo. */
@Component({
  selector: 'app-peca-cheia',
  template: `<div class="peca"><div class="miolo" [style.height.px]="alto()"></div></div>`,
  styles: `
    :host {
      display: block;
      box-sizing: border-box;
      padding: 3px 0 7px;
      line-height: 30px;
    }
    .peca {
      padding-bottom: var(--pauta-folga, 0px);
    }
  `,
})
class PecaCheia {
  readonly alto = signal(145);
  readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  constructor() {
    snapToLines('.peca', undefined, true);
  }
}

/** Três peças numa anotação, como os widgets do texto. */
@Component({
  selector: 'app-tres-pecas',
  imports: [PecaPauta],
  template: `@for (i of [1, 2, 3]; track i) {
    <app-peca-pauta [attr.data-peca]="i" />
  }`,
})
class TresPecas {}

/**
 * Anota quem lê a página (o getComputedStyle, com a peça) e quem escreve nela (o estilo do host das peças, onde a pauta
 * põe a altura), na ordem. Ler logo depois de outra peça escrever obriga o navegador a refazer o layout da página
 * inteira. (As escritas vêm de um MutationObserver, lido a cada leitura: as que vieram antes dela.)
 */
function espiaLerEscrever(): { log: string[]; solta: () => void } {
  const log: string[] = [];
  // (os registros que o observador já entregou, e os que ainda vai entregar: todos de antes da leitura)
  const entregues: MutationRecord[] = [];
  const mo = new MutationObserver((rs) => entregues.push(...rs));
  mo.observe(document.body, { attributes: true, attributeFilter: ['style'], subtree: true });
  const escritas = () => {
    const rs = [...entregues.splice(0), ...mo.takeRecords()];
    if (rs.some((r) => (r.target as Element).matches('app-peca-pauta'))) log.push('escreve');
  };
  const original = window.getComputedStyle;
  window.getComputedStyle = function (el: Element, p?: string | null) {
    escritas();
    const peca = el.closest('[data-peca]')?.getAttribute('data-peca');
    if (peca) log.push(`lê ${peca}`);
    return original.call(window, el, p);
  };
  return {
    log,
    solta: () => {
      escritas();
      mo.disconnect();
      window.getComputedStyle = original;
    },
  };
}

describe('A peça em linhas inteiras da pauta (snapToLines)', () => {
  const quadros = () => new Promise((r) => setTimeout(r, 80));

  async function peca(alto: number) {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(PecaPauta);
    fixture.componentInstance.alto.set(alto);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    await fixture.whenStable();
    await quadros();
    return fixture;
  }

  it('a peça já aparece na altura das linhas, sem um quadro na altura dela (a tela não chacoalha)', async () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(PecaPauta);
    fixture.componentInstance.alto.set(145);
    document.body.appendChild(fixture.nativeElement);
    // o começo do quadro seguinte ao primeiro: o que se vê nele é o que o primeiro pintou
    const segundo = new Promise<number>((r) =>
      requestAnimationFrame(() => requestAnimationFrame(() => r(fixture.componentInstance.host.getBoundingClientRect().height))),
    );
    fixture.detectChanges();
    expect(await segundo).toBe(180);
    fixture.destroy();
  });

  it('o que a peça mostra e chega num desenho seguinte do mesmo quadro já sai na altura das linhas', async () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(PecaPauta);
    fixture.componentInstance.alto.set(100);
    document.body.appendChild(fixture.nativeElement);
    const segundo = new Promise<number>((r) =>
      requestAnimationFrame(() => requestAnimationFrame(() => r(fixture.componentInstance.host.getBoundingClientRect().height))),
    );
    fixture.detectChanges();
    // (as palavras do Dicionário chegando: a peça cresce num desenho depois do primeiro, antes da pintura)
    fixture.componentInstance.alto.set(145);
    fixture.detectChanges();
    expect(await segundo).toBe(180);
    fixture.destroy();
  });

  it('a peça que passa da linha sobe até a linha seguinte', async () => {
    const f = await peca(145);
    expect(f.componentInstance.host.getBoundingClientRect().height).toBe(180);
    f.destroy();
  });

  // o padding soma 10: com 140 de peça, o total é a altura exata de cinco linhas
  for (const alto of [140, 140.3, 140.6, 140.96]) {
    it(`os décimos a mais de ${alto}px não empurram o texto de baixo: o host fica com a altura exata`, async () => {
      const f = await peca(alto);
      expect(f.componentInstance.host.getBoundingClientRect().height).toBe(150);
      f.destroy();
    });
  }

  it('a peça que cresce depois tira o desconto da margem', async () => {
    const f = await peca(140.6);
    const piece = f.nativeElement.querySelector('.peca') as HTMLElement;
    expect(piece.style.marginBottom).not.toBe('');
    f.componentInstance.alto.set(165);
    f.detectChanges();
    await f.whenStable();
    await quadros();
    expect(f.componentInstance.host.getBoundingClientRect().height).toBe(180);
    expect(piece.style.marginBottom).toBe('');
    f.destroy();
  });

  describe('com fill, o que sobra até a linha fica dentro da peça', () => {
    async function cheia(alto: number) {
      TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
      const fixture = TestBed.createComponent(PecaCheia);
      fixture.componentInstance.alto.set(alto);
      document.body.appendChild(fixture.nativeElement);
      fixture.detectChanges();
      await fixture.whenStable();
      await quadros();
      return fixture;
    }
    const alturas = (f: { componentInstance: PecaCheia; nativeElement: HTMLElement }) => ({
      host: f.componentInstance.host.getBoundingClientRect().height,
      peca: (f.nativeElement.querySelector('.peca') as HTMLElement).getBoundingClientRect().height,
    });

    it('a peça cresce até a linha seguinte, e o host não sobra embaixo dela', async () => {
      const f = await cheia(145);
      // 145 + 10 de padding = 155: cinco linhas e pouco, sobe a seis (180); a peça enche 170
      expect(alturas(f)).toEqual({ host: 180, peca: 170 });
      expect(f.componentInstance.host.style.getPropertyValue('--pauta-folga')).toBe('25px');
      f.destroy();
    });

    it('a peça que muda de altura leva a folga junto, sem ficar com a de antes (o vão embaixo é sempre o mesmo)', async () => {
      const f = await cheia(145);
      for (const [alto, host] of [
        [200, 210],
        [120, 150],
        [140, 150],
      ]) {
        f.componentInstance.alto.set(alto);
        f.detectChanges();
        await f.whenStable();
        await quadros();
        const a = alturas(f);
        expect(a.host).withContext(`${alto}px`).toBe(host);
        expect(a.host - a.peca).withContext(`${alto}px`).toBe(10);
      }
      // sem sobra, sem folga
      expect(f.componentInstance.host.style.getPropertyValue('--pauta-folga')).toBe('');
      f.destroy();
    });
  });

  describe('várias peças medem juntas: todas leem, depois todas escrevem (o Editar que demorava, 09/dez)', () => {
    let espiao: ReturnType<typeof espiaLerEscrever> | null = null;
    afterEach(() => espiao?.solta());

    /** As peças que leram a página antes da primeira escrita. */
    const leramAntes = (log: string[]) => {
      const escrita = log.indexOf('escreve');
      return [...new Set(log.slice(0, escrita < 0 ? log.length : escrita))].sort();
    };

    it('logo depois do primeiro desenho', async () => {
      TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
      espiao = espiaLerEscrever();
      const fixture = TestBed.createComponent(TresPecas);
      document.body.appendChild(fixture.nativeElement);
      fixture.detectChanges();
      await fixture.whenStable();
      espiao.solta();
      expect(espiao.log).toContain('escreve');
      expect(leramAntes(espiao.log)).toEqual(['lê 1', 'lê 2', 'lê 3']);
      fixture.destroy();
    });

    it('quando mudam de altura depois (pelo observador, num quadro só)', async () => {
      TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
      const fixture = TestBed.createComponent(TresPecas);
      document.body.appendChild(fixture.nativeElement);
      fixture.detectChanges();
      await fixture.whenStable();
      // (passado o primeiro segundo e meio, a conta depois de cada desenho para: fica só o observador)
      await new Promise((r) => setTimeout(r, 1700));
      espiao = espiaLerEscrever();
      for (const peca of fixture.nativeElement.querySelectorAll('.peca') as NodeListOf<HTMLElement>) peca.style.height = '145px';
      await quadros();
      await quadros();
      espiao.solta();
      expect(espiao.log).toContain('escreve');
      expect(leramAntes(espiao.log)).toEqual(['lê 1', 'lê 2', 'lê 3']);
      const alturas = [...fixture.nativeElement.querySelectorAll('app-peca-pauta')].map((h) => (h as HTMLElement).getBoundingClientRect().height);
      expect(alturas).toEqual([180, 180, 180]);
      fixture.destroy();
    });
  });
});
