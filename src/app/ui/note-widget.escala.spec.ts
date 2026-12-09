import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NoteWidget } from './note-widget';

/**
 * Uma folha da nota (ui/_formatado.scss, folha-da-nota) com um widget dentro, numa unidade e numa razão: a folha de
 * 1rem é a régua; a de 1,14rem (a tela cheia do Visual) diz a razão 1,14.
 */
@Component({
  selector: 'app-folha-com-widget',
  imports: [NoteWidget],
  template: `
    <div class="folha" [style.--folha]="unidade()" [style.--folha-escala]="escala()" [style.width.px]="largura()">
      <app-note-widget name="contador" [args]="['25/12/2030 08:30', 'Embarque']" size="medio" />
    </div>
    <div class="fora">
      <app-note-widget name="contador" [args]="['25/12/2030 08:30', 'Embarque']" size="medio" />
    </div>
  `,
  styles: `
    @use 'formatado';

    .folha {
      --folha: 1rem;
      @include formatado.folha-da-nota;
    }
    /* fora de uma folha: a altura da linha não é a --line */
    .fora {
      --line: 30px;
      line-height: 20px;
      width: 600px;
    }
  `,
})
class FolhaComWidget {
  readonly unidade = signal('1rem');
  readonly escala = signal<string | null>(null);
  readonly largura = signal(600);
}

/**
 * Os widgets na unidade da folha (PLANO-TEXTO-UNICO.md, D5; pedido do dono em 08/dez: "os espaçamentos, tamanhos de
 * widgets etc deverão ser proporcionais ao tamanho da fonte"): o widget é o da folha de 1rem em escala, com tudo o que
 * tem dentro, e na folha de 1rem nada muda.
 */
describe('o widget na unidade da folha', () => {
  const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

  beforeEach(() => TestBed.configureTestingModule({ imports: [FolhaComWidget], providers: [provideZonelessChangeDetection()] }));

  async function monta(unidade: string, escala: string | null, largura: number) {
    const fixture = TestBed.createComponent(FolhaComWidget);
    fixture.componentInstance.unidade.set(unidade);
    fixture.componentInstance.escala.set(escala);
    fixture.componentInstance.largura.set(largura);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    await fixture.whenStable();
    await espera(150);
    const host = fixture.nativeElement.querySelector('.folha app-note-widget') as HTMLElement;
    // cada caixa de dentro do widget (o host, o contador, os blocos, os números, o botão de ampliar, que é em px)
    const caixas = [host, ...host.querySelectorAll<HTMLElement>('*')]
      .map((e) => e.getBoundingClientRect())
      .filter((r) => r.width > 8 && r.height > 8)
      .map((r) => [r.width, r.height]);
    return { fixture, caixas, host };
  }

  afterEach(() => document.querySelectorAll('app-folha-com-widget').forEach((e) => e.remove()));

  it('na folha de 1,14rem com a razão 1,14, cada caixa do widget é a da folha de 1rem × 1,14 (também o que é em px)', async () => {
    const regua = await monta('1rem', null, 600);
    regua.fixture.destroy();
    const maior = await monta('1.14rem', '1.14', 684);
    expect(maior.caixas.length).toBe(regua.caixas.length);
    expect(regua.caixas.length).toBeGreaterThan(5);
    regua.caixas.forEach(([w, h], i) => {
      expect(maior.caixas[i][0] / w).withContext(`largura da caixa ${i}`).toBeCloseTo(1.14, 1);
      expect(maior.caixas[i][1] / h).withContext(`altura da caixa ${i}`).toBeCloseTo(1.14, 1);
    });
    maior.fixture.destroy();
  });

  it('na folha de 1rem (a razão 1, ou sem dizer) nada muda: sem zoom, a letra e a linha da folha', async () => {
    const sem = await monta('1rem', null, 600);
    const um = sem.caixas;
    expect(getComputedStyle(sem.host).zoom).toBe('1');
    expect(getComputedStyle(sem.host).lineHeight).toBe(getComputedStyle(sem.host.parentElement!).lineHeight);
    expect(getComputedStyle(sem.host).fontSize).toBe(getComputedStyle(sem.host.parentElement!).fontSize);
    sem.fixture.destroy();
    const comUm = await monta('1rem', '1', 600);
    expect(comUm.caixas).toEqual(um);
    comUm.fixture.destroy();
  });

  it('fora de uma folha, o widget herda a altura da linha como sempre (não a troca pela --line)', async () => {
    const { fixture } = await monta('1rem', null, 600);
    const fora = fixture.nativeElement.querySelector('.fora app-note-widget') as HTMLElement;
    expect(getComputedStyle(fora).lineHeight).toBe('20px');
    expect(getComputedStyle(fora).zoom).toBe('1');
    fixture.destroy();
  });
});
