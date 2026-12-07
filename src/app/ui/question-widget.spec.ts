import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CORES_DA_QUESTAO, escreveQuestao, leQuestao, linhaDaQuestao, montarQuestao } from '../../../contrato/api-v1/widget-questao';
import { CALLOUT_CARTOLINA, CALLOUT_PAPERS } from '../core/callouts';
import { parseWidgetLine, widgetDef } from '../core/widgets';
import { answerPlace, questionWhat } from '../core/widget-answers-store';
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

  it('com o id, pôr, tirar ou mudar de lugar as alternativas desfaz a resposta (as escolhidas são posições)', async () => {
    const COM_ID = UMA.replace('}}', ' | id: k3f9a2}}');
    await open(COM_ID);
    await pick(1);
    send().click();
    await settle();
    expect(alts()[1]!.dataset['estado']).toBe('acertou');
    // a São Paulo sai: a Brasília vira a A, e a escolhida (a B) seria a Salvador
    fixture.componentRef.setInput('args', args(COM_ID.replace(/errada: São Paulo \| por quê: [^|]*\| /, '')));
    await settle();
    expect(alts().length).toBe(2);
    expect(alts().every((x) => !x.dataset['estado'])).toBeTrue();
    expect(send()).not.toBeNull();
  });

  it('o verdadeiro ou falso sem nenhuma marcada diz no botão que responde "nenhuma"', async () => {
    await open(VARIAS);
    expect(send().textContent!.trim()).toBe('Responder: nenhuma é certa');
    await pick(0);
    expect(send().textContent!.trim()).toBe('Responder');
  });

  it('dentro de uma Nota colada na leitura escura, só a questão escurece, com a tinta clara dela', async () => {
    const box = document.createElement('div');
    box.className = 'cartolina leitura-escura';
    box.innerHTML = '<app-note-widget><div class="de-fora"><span class="marca">x</span></div></app-note-widget>';
    document.body.appendChild(box);
    await open(UMA);
    box.querySelector('.de-fora')!.appendChild(el);
    await settle();
    // a peça de fora (sem data-escurece) segura o @scope: o marca-texto dela é o de sempre
    expect(getComputedStyle(box.querySelector('.de-fora .marca')!).getPropertyValue('--marca-cor').trim()).not.toBe('rgb(40 108 126 / 0.64)');
    expect(getComputedStyle(el.querySelector('.questao')!).color).toBe('rgb(236, 230, 219)');
    box.remove();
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

  it('a cor: as dos cards do texto, de ida e volta na linha (o amarelo não se escreve), e trocá-la não perde a resposta', async () => {
    // a lista do contrato é a dos cards, na mesma ordem, e a da cartolina
    expect<string[]>([...CORES_DA_QUESTAO]).toEqual([...CALLOUT_PAPERS, CALLOUT_CARTOLINA].map((c) => c.word));
    const q = leQuestao(['P?', 'certa: a', 'errada: b', 'cor: Verde água', 'id: k3f9a2']);
    expect(q.cor).toBe('verde-agua');
    expect(escreveQuestao(q)).toEqual(['P?', 'certa: a', 'errada: b', 'cor: verde-agua', 'id: k3f9a2']);
    expect(escreveQuestao({ ...q, cor: 'amarelo' })).toEqual(['P?', 'certa: a', 'errada: b', 'id: k3f9a2']);
    // "Cor: …" que não é uma cor continua sendo a pergunta
    expect(leQuestao(['Cor: qual é a do céu?', 'certa: azul', 'errada: verde']).pergunta).toBe('Cor: qual é a do céu?');
    expect(escreveQuestao({ pergunta: 'cor: azul', modo: 'uma', alternativas: [{ texto: 'a', certa: true, porque: '' }, { texto: 'b', certa: false, porque: '' }] })![0]).toBe('pergunta: cor: azul');
    // a folha: o campo da cor, com o amarelo quando nada se escreveu
    const def = widgetDef('questao')!;
    expect(def.fields.find((f) => f.key === 'cor')?.display).toBe('colors');
    expect(def.read(['P?', 'certa: a', 'errada: b'])['cor']).toBe('amarelo');
    expect(def.write({ ...def.read(['P?', 'certa: a', 'errada: b']), cor: 'rosa' })).toEqual(['P?', 'certa: a', 'errada: b', 'cor: rosa']);
    // a API
    const m = montarQuestao({ pergunta: 'P?', cor: 'lilás', alternativas: [{ texto: 'a', certa: true }, { texto: 'b', certa: false }] });
    expect(m.ok && m.valor.linha).toContain('| cor: lilas |');
    expect(montarQuestao({ pergunta: 'P?', cor: 'roxo', alternativas: [{ texto: 'a', certa: true }, { texto: 'b', certa: false }] })).toEqual(jasmine.objectContaining({ ok: false, campo: 'cor' }));
    // a resposta da questão sem id não se perde quando a cor muda
    expect(questionWhat(['P?', 'certa: a', 'cor: verde'])).toBe(questionWhat(['P?', 'certa: a']));
    expect(answerPlace('questao', null, questionWhat(['P?', 'cor: rosa'])).key).toBe(answerPlace('questao', null, questionWhat(['P?'])).key);

    // o papel do card é o da cor
    await open(UMA.replace('}}', ' | cor: verde}}'));
    expect(el.querySelector('.questao')!.getAttribute('data-jeito')).toBe('feito');
    el.remove();
    await open(UMA.replace('}}', ' | cor: cartolina}}'));
    expect(el.querySelector('.questao')!.getAttribute('data-jeito')).toBe('cartolina');
  });

  it('na leitura no escuro, o card escuro dos cards: a faixa no tom do jeito, a folha grafite e o texto claro', async () => {
    const box = document.createElement('div');
    box.className = 'cartolina leitura-escura';
    document.body.appendChild(box);
    await open(UMA);
    box.appendChild(el);
    await settle();
    const card = getComputedStyle(el.querySelector('.questao')!);
    // o --c-escuro do jeito Pergunta (src/styles.scss)
    expect(card.backgroundColor).toBe('rgb(67, 62, 43)');
    const miolo = getComputedStyle(el.querySelector('.miolo')!).backgroundColor;
    const [r, g, b] = miolo.match(/[\d.]+/g)!.map(Number);
    expect(r + g + b).toBeLessThan(150);
    // a tinta da faixa, a pastel clara do jeito
    expect(getComputedStyle(el.querySelector('.faixa')!).color).toBe('rgb(228, 214, 158)');
    box.remove();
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
