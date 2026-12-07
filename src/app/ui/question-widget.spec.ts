import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { linhaDaQuestao } from '../../../contrato/api-v1/widget-questao';
import { parseWidgetLine } from '../core/widgets';
import { WIDGET_ANSWERS_KEY, WidgetAnswers } from '../core/widget-answers-store';
import { QuestionWidget } from './question-widget';
import { RichText } from './rich-text';

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

const UMA = linhaDaQuestao({
  pergunta: 'Qual é a **capital** do Brasil?',
  modo: 'uma',
  alternativas: [
    { texto: 'São Paulo', certa: false, porque: 'A maior cidade, mas não a capital.' },
    { texto: 'Brasília', certa: true, porque: 'Capital desde 1960.' },
    { texto: 'Salvador', certa: false, porque: '' },
  ],
})!;
const VARIAS = linhaDaQuestao({
  pergunta: 'Quais são primos?',
  modo: 'varias',
  alternativas: [
    { texto: '2', certa: true, porque: '' },
    { texto: '9', certa: false, porque: '9 = 3 × 3.' },
    { texto: '13', certa: true, porque: '' },
  ],
})!;
const args = (line: string) => parseWidgetLine(line)!.args;

/** O widget Questão (PLANO-QUESTAO.md, seção 3). */
describe('widget Questão', () => {
  let fixture: ComponentFixture<QuestionWidget>;
  let el: HTMLElement;

  beforeEach(() => {
    localStorage.removeItem(WIDGET_ANSWERS_KEY);
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideRouter([])] });
  });
  afterEach(() => {
    el?.remove();
    localStorage.removeItem(WIDGET_ANSWERS_KEY);
  });

  async function settle(f: ComponentFixture<unknown> = fixture): Promise<void> {
    for (let i = 0; i < 3; i++) {
      f.detectChanges();
      await f.whenStable();
      await wait();
    }
  }
  async function open(line: string, editavel = false): Promise<void> {
    fixture = TestBed.createComponent(QuestionWidget);
    fixture.componentRef.setInput('args', args(line));
    fixture.componentRef.setInput('editavel', editavel);
    el = fixture.nativeElement;
    document.body.appendChild(el);
    await settle();
  }
  const alts = () => [...el.querySelectorAll<HTMLLabelElement>('.alt')];
  const send = () => el.querySelector<HTMLButtonElement>('.responder')!;
  async function pick(i: number): Promise<void> {
    alts()[i]!.querySelector('input')!.click();
    await settle();
  }

  it('desenha a pergunta formatada, as letras e o que se pede, no papel do card Pergunta', async () => {
    await open(UMA);
    expect(el.querySelector('.questao')!.getAttribute('data-jeito')).toBe('pergunta');
    expect(el.querySelector('.pergunta .negrito')?.textContent).toBe('capital');
    expect(alts().map((a) => a.querySelector('.alt-marca')!.textContent!.trim())).toEqual(['A', 'B', 'C']);
    expect(el.querySelector('.pede')!.textContent).toBe('Uma certa');
    expect(el.querySelector('.alternativas')!.getAttribute('role')).toBe('radiogroup');
    expect(el.querySelectorAll('input[type="radio"]').length).toBe(3);
    // as explicações só depois de responder
    expect(el.querySelector('.porque')).toBeNull();
  });

  it('uma certa: Responder só com uma escolhida; escolher outra troca; acertar deixa a certa verde', async () => {
    await open(UMA);
    expect(send().disabled).toBeTrue();
    await pick(0);
    await pick(1);
    expect(alts().map((a) => a.classList.contains('marcada'))).toEqual([false, true, false]);
    expect(send().disabled).toBeFalse();
    send().click();
    await settle();
    expect(alts().map((a) => a.dataset['estado'])).toEqual(['neutra', 'acertou', 'neutra']);
    expect(el.querySelector('.deu')!.textContent).toContain('Acertou!');
    expect([...el.querySelectorAll('.porque')].map((p) => p.textContent!.trim())).toEqual(['A maior cidade, mas não a capital.', 'Capital desde 1960.']);
    expect(alts().every((a) => a.querySelector('input')!.disabled)).toBeTrue();
  });

  it('uma certa: errar mostra a escolhida vermelha e a certa; Tentar de novo volta ao começo', async () => {
    await open(UMA);
    await pick(2);
    send().click();
    await settle();
    expect(alts().map((a) => a.dataset['estado'])).toEqual(['neutra', 'faltou', 'errou']);
    expect(el.querySelector('.deu')!.textContent).toContain('a certa é a B');
    // o foco não cai no começo da página: vai para o Tentar de novo e, dele, de volta às alternativas
    expect(document.activeElement).toBe(el.querySelector('.de-novo'));
    el.querySelector<HTMLButtonElement>('.de-novo')!.click();
    await settle();
    expect(document.activeElement).toBe(el.querySelector('.alt input'));
    expect(alts().some((a) => a.dataset['estado'])).toBeFalse();
    expect(alts().some((a) => a.classList.contains('marcada'))).toBeFalse();
    expect(send().disabled).toBeTrue();
  });

  it('várias: caixinhas, marcar várias; o que faltou e o errado marcado', async () => {
    await open(VARIAS);
    expect(el.querySelector('.pede')!.textContent).toBe('Marque as certas');
    expect(el.querySelectorAll('input[type="checkbox"]').length).toBe(3);
    await pick(0);
    await pick(1);
    send().click();
    await settle();
    expect(alts().map((a) => a.dataset['estado'])).toEqual(['acertou', 'errou', 'faltou']);
    expect(el.querySelector('.deu')!.textContent).toContain('1 de 2 certas · 1 errada marcada');
  });

  it('a resposta continua quando a peça se desenha de novo (a rolagem, a ficha e a leitura), e some se a questão muda', async () => {
    await open(UMA);
    await pick(1);
    send().click();
    await settle();
    el.remove();
    fixture.destroy();
    await open(UMA);
    expect(alts()[1]!.dataset['estado']).toBe('acertou');
    fixture.componentRef.setInput('args', args(UMA.replace('Salvador', 'Recife')));
    await settle();
    expect(alts()[1]!.dataset['estado']).toBeUndefined();
  });

  it('com o id, mexer na questão não perde a resposta; ela fica guardada neste navegador', async () => {
    const COM_ID = UMA.replace('}}', ' | id: k3f9a2}}');
    await open(COM_ID);
    await pick(2);
    send().click();
    await settle();
    fixture.componentRef.setInput('args', args(COM_ID.replace('Salvador', 'Recife')));
    await settle();
    expect(alts().map((a) => a.dataset['estado'])).toEqual(['neutra', 'faltou', 'errou']);
    const saved = JSON.parse(localStorage.getItem(WIDGET_ANSWERS_KEY)!).answers;
    expect(saved).toEqual([jasmine.objectContaining({ id: 'q:k3f9a2', kind: 'questao', chosen: [2], sent: true })]);
  });

  it('a questão que ganhou um id continua com a resposta de antes; o Tentar de novo apaga as duas', async () => {
    await open(UMA);
    await pick(1);
    send().click();
    await settle();
    const COM_ID = UMA.replace('}}', ' | id: k3f9a2}}');
    fixture.componentRef.setInput('args', args(COM_ID));
    await settle();
    expect(alts()[1]!.dataset['estado']).toBe('acertou');
    el.querySelector<HTMLButtonElement>('.de-novo')!.click();
    await settle();
    expect(alts().some((a) => a.dataset['estado'])).toBeFalse();
    // a de antes do id não volta, nem na questão sem o id
    fixture.componentRef.setInput('args', args(UMA));
    await settle();
    expect(alts().some((a) => a.dataset['estado'])).toBeFalse();
    expect(TestBed.inject(WidgetAnswers).count()).toBe(0);
  });

  it('na peça do Visual mostra a chave e não responde', async () => {
    await open(VARIAS, true);
    expect(alts().map((a) => a.dataset['estado'])).toEqual(['acertou', 'neutra', 'acertou']);
    expect(el.querySelector('.pe')).toBeNull();
    expect(el.querySelector('.porque')!.textContent).toContain('9 = 3 × 3.');
  });

  it('o toque numa alternativa não sobe (na ficha do mural, abriria a leitura)', async () => {
    await open(UMA);
    let up = 0;
    el.parentElement!.addEventListener('click', () => up++);
    alts()[0]!.click();
    await settle();
    expect(up).toBe(0);
    expect(alts()[0]!.classList.contains('marcada')).toBeTrue();
  });

  it('as questões de um texto se numeram sozinhas', async () => {
    @Component({ imports: [RichText], template: '<app-rich-text [text]="text()" />' })
    class Host {
      readonly text = signal(`Primeira:\n${UMA}\n\nSegunda:\n${VARIAS}`);
    }
    const f = TestBed.createComponent(Host);
    el = f.nativeElement;
    document.body.appendChild(el);
    for (let i = 0; i < 6 && el.querySelectorAll('app-question-widget .questao').length < 2; i++) await settle(f);
    // (o número é do contador do CSS: zerado no texto, somado em cada questão; o ::after diz "Questão 1", "Questão 2")
    expect(getComputedStyle(el.querySelector('app-rich-text')!).counterReset).toBe('questao 0');
    expect([...el.querySelectorAll('app-question-widget .questao')].map((q) => getComputedStyle(q).counterIncrement)).toEqual(['questao 1', 'questao 1']);
  });
});
