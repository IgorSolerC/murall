import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Weight } from '../core/review';
import { ScorePicker } from './score-picker';

describe('ScorePicker', () => {
  let fixture: ComponentFixture<ScorePicker>;
  let el: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [ScorePicker], providers: [provideZonelessChangeDetection()] });
    fixture = TestBed.createComponent(ScorePicker);
    fixture.componentRef.setInput('label', 'História');
    fixture.componentRef.setInput('weight', 'normal');
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('escolhe a nota de 0 a 10 e esconde a fileira quando o peso é Não tem', async () => {
    const radios = el.querySelectorAll<HTMLInputElement>('input[type="radio"]');
    expect(radios.length).toBe(11);
    radios[8].click();
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toBe(8);
    expect(el.querySelector('.nums')!.hasAttribute('hidden')).toBeFalse();

    fixture.componentRef.setInput('weight', 'nao-tem');
    await fixture.whenStable();
    expect(el.classList.contains('off')).toBeTrue();
    expect(el.querySelector('.nums')!.hasAttribute('hidden')).toBeTrue();
  });

  it('na mão limpa (DESIGN.md, "The two hands"; o dono, 15/dez): números em Barlow, a escolhida em tinta cheia, sem o círculo de caneta; o peso mudado reto, sem sombra', async () => {
    document.body.appendChild(el);
    try {
      el.querySelectorAll<HTMLInputElement>('input[type="radio"]')[7].click();
      fixture.componentRef.setInput('weight', 'relevante');
      await fixture.whenStable();
      // a cor chega numa transição: vale a do fim dela
      getComputedStyle(el).color;
      for (const t of el.getAnimations({ subtree: true })) t.finish();
      const on = el.querySelector<HTMLElement>('.num.on')!;
      expect(on.textContent!.trim()).toBe('7');
      expect(on.querySelector('svg')).toBeNull();
      expect(getComputedStyle(on).fontFamily).not.toContain('Permanent Marker');
      expect(getComputedStyle(on).backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
      const peso = el.querySelector<HTMLElement>('.peso')!;
      expect(getComputedStyle(peso).rotate).toBe('none');
      expect(getComputedStyle(el.querySelector('select.weight')!).boxShadow).toBe('none');
    } finally {
      el.remove();
    }
  });

  it('sincroniza o <select> de peso quando o input muda programaticamente depois de interação do usuário', async () => {
    const emitted: Weight[] = [];
    fixture.componentInstance.weightChange.subscribe((w) => emitted.push(w));
    const select = el.querySelector<HTMLSelectElement>('select.weight')!;

    // usuário muda para Relevante
    select.value = 'relevante';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(emitted).toEqual(['relevante']);

    // componente pai atualiza o peso (ex.: abriu outra ficha no mesmo editor ou usou Manter notas)
    fixture.componentRef.setInput('weight', 'relevante');
    await fixture.whenStable();
    fixture.componentRef.setInput('weight', 'normal');
    await fixture.whenStable();
    expect(select.value).toBe('normal');
  });

  it('os números e a setinha do peso seguem a tinta de quem usa: na leitura escura, creme (o dono, 15/dez: sumiam no grafite)', async () => {
    document.body.appendChild(el);
    el.style.setProperty('--ink', 'rgb(236, 230, 219)');
    el.style.setProperty('--ink-2', 'rgb(236, 230, 219)');
    await fixture.whenStable();
    const claro = (cor: string) => Number(cor.match(/[\d.]+/g)![0]) > 150 || /^color\(srgb 0\.9/.test(cor);
    const num = getComputedStyle(el.querySelector('.num')!).color;
    expect(claro(num)).withContext(num).toBeTrue();
    const seta = getComputedStyle(el.querySelector('.peso')!, '::after').backgroundColor;
    expect(claro(seta)).withContext(seta).toBeTrue();
    el.remove();
  });
});
