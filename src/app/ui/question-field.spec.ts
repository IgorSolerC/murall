import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Questao } from '../../../contrato/api-v1/widget-questao';
import { questionOf, widgetDef } from '../core/widgets';
import { QuestionField } from './question-field';

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

@Component({
  imports: [QuestionField],
  template: '<app-question-field [value]="value()" [missing]="missing()" ids="t" (changed)="value.set($event)" />',
})
class Host {
  readonly value = signal('');
  readonly missing = signal(false);
}

/** A questão na folha do widget (PLANO-QUESTAO.md, seção 4). */
describe('campo da Questão na folha', () => {
  let fixture: ComponentFixture<Host>;
  let el: HTMLElement;
  const q = (): Questao => questionOf({ question: fixture.componentInstance.value() });

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    fixture = TestBed.createComponent(Host);
    el = fixture.nativeElement;
    document.body.appendChild(el);
    await settle();
  });
  afterEach(() => el.remove());

  async function settle(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
      await wait();
    }
  }
  async function type(target: HTMLInputElement | HTMLTextAreaElement, text: string): Promise<void> {
    target.value = text;
    target.dispatchEvent(new Event('input'));
    await settle();
  }
  const alts = () => [...el.querySelectorAll<HTMLInputElement>('.alt input')];
  const certas = () => [...el.querySelectorAll<HTMLButtonElement>('.marca-certa')];

  it('a nova começa com quatro alternativas em branco, uma certa', () => {
    expect(alts().length).toBe(4);
    expect(q().alternativas.length).toBe(4);
    expect(q().modo).toBe('uma');
    expect(el.querySelector('.alternativas')!.getAttribute('role')).toBe('radiogroup');
  });

  it('com uma certa, marcar uma tira a outra; com várias, marca quantas quiser; voltar a uma deixa só a primeira', async () => {
    certas()[1]!.click();
    await settle();
    certas()[2]!.click();
    await settle();
    expect(q().alternativas.map((a) => a.certa)).toEqual([false, false, true, false]);
    expect(certas().map((b) => b.getAttribute('aria-checked'))).toEqual(['false', 'false', 'true', 'false']);
    el.querySelectorAll<HTMLInputElement>('.segmento input')[1]!.click();
    await settle();
    certas()[0]!.click();
    await settle();
    expect(q().alternativas.map((a) => a.certa)).toEqual([true, false, true, false]);
    expect(certas()[0]!.getAttribute('aria-pressed')).toBe('true');
    el.querySelectorAll<HTMLInputElement>('.segmento input')[0]!.click();
    await settle();
    expect(q().modo).toBe('uma');
    expect(q().alternativas.map((a) => a.certa)).toEqual([true, false, false, false]);
  });

  it('escreve a pergunta, as alternativas e o por quê, e a questão sai pelo registro', async () => {
    await type(el.querySelector('textarea')!, 'Qual é a **capital**?\nPense bem.');
    await type(alts()[0]!, 'São Paulo');
    await type(alts()[1]!, 'Brasília');
    certas()[1]!.click();
    await settle();
    el.querySelectorAll<HTMLButtonElement>('.alt')[1]!.querySelector<HTMLButtonElement>('.icone-btn')!.click();
    await settle();
    await type(el.querySelector<HTMLTextAreaElement>('#t-pq-1')!, 'Desde 1960.');
    const args = widgetDef('questao')!.write({ question: fixture.componentInstance.value() })!;
    expect(args).toEqual(['Qual é a **capital**?\\nPense bem.', 'errada: São Paulo', 'certa: Brasília', 'por quê: Desde 1960.']);
  });

  it('acrescenta (até doze) e tira (até ficarem duas); o Enter vai para a próxima', async () => {
    el.querySelector<HTMLButtonElement>('.mais')!.click();
    await settle();
    expect(alts().length).toBe(5);
    expect(document.activeElement).toBe(alts()[4]!);
    const tirar = () => [...el.querySelectorAll<HTMLButtonElement>('.alt .icone-btn:last-of-type')];
    for (let i = 0; i < 3; i++) {
      tirar()[0]!.click();
      await settle();
    }
    expect(alts().length).toBe(2);
    expect(tirar().every((b) => b.disabled)).toBeTrue();
    alts()[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await settle();
    expect(document.activeElement).toBe(alts()[1]!);
  });

  it('o que falta, depois de tentar pôr: dito, marcado, e o foco do Pôr vai para o lugar', async () => {
    fixture.componentInstance.missing.set(true);
    await settle();
    expect(el.querySelector('.aviso')!.textContent).toContain('pergunta');
    expect(el.querySelector('[data-campo="question"]')).toBe(el.querySelector('textarea'));
    await type(el.querySelector('textarea')!, 'P?');
    await type(alts()[0]!, 'a');
    expect(el.querySelector('.aviso')!.textContent).toContain('duas');
    expect(el.querySelector('[data-campo="question"]')).toBe(alts()[1]!);
    await type(alts()[1]!, 'b');
    expect(el.querySelector('.aviso')!.textContent).toContain('certa');
    expect(el.querySelector('[data-campo="question"]')).toBe(certas()[0]!);
  });
});
