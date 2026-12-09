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
import { distanciaDeMatiz, matiz } from '../testing/matiz';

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

  const deu = () => ({
    nota: el.querySelector('.deu-nota')!.textContent!.trim(),
    tom: el.querySelector('.deu-nota')!.getAttribute('data-tom'),
    resto: el.querySelector('.deu-resto')?.textContent!.trim() ?? '',
    restoTom: el.querySelector('.deu-resto')?.getAttribute('data-tom') ?? null,
    lido: el.querySelector('[aria-live]')!.textContent!.trim(),
  });

  it('desenha a pergunta formatada no título da faixa, as letras "a)" e o que se pede, no papel do card Pergunta', async () => {
    await open(UMA);
    expect(el.querySelector('.questao')!.getAttribute('data-jeito')).toBe('pergunta');
    expect(el.querySelector('.faixa .enunciado .negrito')?.textContent).toBe('capital');
    // a pergunta dá o nome à questão; e não usa a classe .pergunta (a do editor de fichas, global, vazava a letra de pincel)
    const id = el.querySelector('.enunciado')!.id;
    expect(el.querySelector('.questao')!.getAttribute('aria-labelledby')).toBe(id);
    expect(el.querySelector('.pergunta')).toBeNull();
    // nenhum desenho na faixa, nem "Questão 1"
    expect(el.querySelector('.faixa lucide-icon, .faixa svg')).toBeNull();
    expect(el.querySelector('.faixa')!.textContent).not.toContain('Questão');
    expect(alts().map((a) => a.querySelector('.alt-marca')!.textContent!.trim())).toEqual(['a)', 'b)', 'c)']);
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
    expect(deu()).toEqual({ nota: 'Correto!', tom: 'certo', resto: '', restoTom: null, lido: 'Correto!' });
    expect([...el.querySelectorAll('.porque')].map((p) => p.textContent!.trim())).toEqual(['A maior cidade, mas não a capital.', 'Capital desde 1960.']);
    expect(alts().every((a) => a.querySelector('input')!.disabled)).toBeTrue();
  });

  it('uma certa: errar mostra a escolhida vermelha e a certa; Tentar de novo volta ao começo', async () => {
    await open(UMA);
    await pick(2);
    send().click();
    await settle();
    expect(alts().map((a) => a.dataset['estado'])).toEqual(['neutra', 'faltou', 'errou']);
    expect(deu()).toEqual({ nota: 'Incorreto', tom: 'errado', resto: '· A certa era a B', restoTom: null, lido: 'Incorreto · A certa era a B' });
    // o marca-texto da errada é vermelho, no matiz da cartolina vermelha (era o rosa magenta; o dono, 07/dez)
    const vermelho = matiz(getComputedStyle(document.documentElement).getPropertyValue('--stock-vermelho').trim());
    expect(distanciaDeMatiz(matiz(getComputedStyle(alts()[2]).getPropertyValue('--q-mt')), vermelho)).toBeLessThan(5);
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
    // a conta das certas sublinhada em vermelho (faltou uma), as erradas marcadas em vermelho depois do ponto
    expect(deu()).toEqual({ nota: '1/2 certas', tom: 'errado', resto: '· 1 errada marcada', restoTom: 'errado', lido: '1/2 certas · 1 errada marcada' });
  });

  it('várias: achar todas as certas deixa a conta verde, mesmo com erradas marcadas; sem nenhuma errada, só a conta', async () => {
    await open(VARIAS);
    await pick(0);
    await pick(1);
    await pick(2);
    send().click();
    await settle();
    expect(deu()).toEqual({ nota: '2/2 certas', tom: 'certo', resto: '· 1 errada marcada', restoTom: 'errado', lido: '2/2 certas · 1 errada marcada' });
    el.querySelector<HTMLButtonElement>('.de-novo')!.click();
    await settle();
    await pick(0);
    await pick(2);
    send().click();
    await settle();
    expect(deu()).toEqual({ nota: '2/2 certas', tom: 'certo', resto: '', restoTom: null, lido: '2/2 certas' });
  });

  it('a correção vem na letra: o visto e o xis no lugar dela, o círculo na certa que faltou; nenhum contorno de outra cor', async () => {
    const box = document.createElement('div');
    box.className = 'cartolina leitura-escura';
    document.body.appendChild(box);
    await open(VARIAS);
    box.appendChild(el);
    await pick(0);
    await pick(1);
    send().click();
    await settle();
    await wait(700); // a cor da letra e os riscos terminam de correr
    const [certa, errada, faltou] = alts();
    const marca = (a: HTMLElement) => getComputedStyle(a.querySelector('.alt-marca')!, '::after');
    // a letra some debaixo do visto e do xis (ela continua para o leitor de tela); a que faltou fica com a letra
    expect(getComputedStyle(certa!.querySelector('.alt-marca')!).color).toBe('rgba(0, 0, 0, 0)');
    expect(marca(certa!).maskImage).toContain('svg');
    expect(marca(errada!).maskImage).toContain('svg');
    expect(marca(faltou!).maskImage).toContain('svg');
    expect(getComputedStyle(faltou!.querySelector('.alt-marca')!).color).not.toBe('rgba(0, 0, 0, 0)');
    // a errada riscada
    expect(getComputedStyle(errada!.querySelector('.alt-texto > app-rich-text')!).textDecorationLine).toBe('line-through');
    // o que o dono pediu: no escuro, nada de caixa com a borda de outra cor em volta das fileiras nem da folha
    for (const a of alts()) expect(getComputedStyle(a).boxShadow).toBe('none');
    expect(getComputedStyle(el.querySelector('.miolo')!).boxShadow).toBe('none');
    box.remove();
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

  it('a alternativa de várias linhas continua quebrando, com o marca-texto', async () => {
    await open(UMA.replace('Brasília', 'Brasília\\nno Planalto Central'));
    await pick(1);
    await wait(400);
    const linhas = [...alts()[1]!.querySelectorAll('.alt-texto > app-rich-text .linha')];
    expect(linhas.length).toBe(2);
    expect(linhas[1]!.getBoundingClientRect().top).toBeGreaterThan(linhas[0]!.getBoundingClientRect().top + 5);
  });

  it('sem nenhuma certa, as erradas marcadas continuam contadas', async () => {
    await open(linhaDaQuestao({ pergunta: 'Algum é par?', modo: 'varias', alternativas: [{ texto: '1', certa: false, porque: '' }, { texto: '3', certa: false, porque: '' }] })!);
    await pick(0);
    await pick(1);
    send().click();
    await settle();
    expect(deu().lido).toBe('Incorreto · Nenhuma era certa · 2 erradas marcadas');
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
    // a letra da certa continua à vista, na chave (o visto no lugar dela é só para quem respondeu)
    expect(getComputedStyle(alts()[0]!.querySelector('.alt-marca')!).color).not.toBe('rgba(0, 0, 0, 0)');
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
    expect(card.backgroundColor).toBe('rgb(70, 61, 43)');
    const miolo = getComputedStyle(el.querySelector('.miolo')!).backgroundColor;
    const [r, g, b] = miolo.match(/[\d.]+/g)!.map(Number);
    expect(r + g + b).toBeLessThan(150);
    // a tinta da faixa, a pastel clara do jeito
    expect(getComputedStyle(el.querySelector('.faixa')!).color).toBe('rgb(235, 211, 158)');
    box.remove();
  });

  it('no texto, o vão entre duas questões é o mesmo, respondidas ou não, e embaixo do pé só o ar dos lados (pedido do dono em 09/dez)', async () => {
    const TERCEIRA = UMA.replace('Qual é a **capital** do Brasil?', 'E a maior cidade?');
    @Component({ imports: [RichText], template: '<div style="width: 640px; line-height: 23px"><app-rich-text [text]="text()" /></div>' })
    class Host {
      readonly text = signal(`${UMA}\n\n${VARIAS}\n\n${TERCEIRA}`);
    }
    const f = TestBed.createComponent(Host);
    el = f.nativeElement;
    document.body.appendChild(el);
    for (let i = 0; i < 6 && el.querySelectorAll('app-question-widget .questao').length < 3; i++) await settle(f);
    const vaos = async () => {
      await wait(120);
      const cards = [...el.querySelectorAll('app-question-widget')].map((w) => ({ host: w.getBoundingClientRect(), card: w.querySelector('.questao')!.getBoundingClientRect() }));
      // o card enche a peça inteira: nada sobra embaixo dele
      for (const c of cards) expect(Math.abs(c.host.bottom - c.card.bottom)).toBeLessThan(1);
      // embaixo do Responder (e do Tentar de novo), o mesmo ar dos lados da folha clara, sem a sobra até a linha
      for (const w of el.querySelectorAll('app-question-widget')) {
        const miolo = w.querySelector<HTMLElement>('.miolo')!;
        const pe = w.querySelector<HTMLElement>('.pe')!;
        const lado = parseFloat(getComputedStyle(miolo).paddingLeft);
        expect(Math.abs(miolo.getBoundingClientRect().bottom - pe.getBoundingClientRect().bottom - lado)).toBeLessThan(1);
      }
      return [cards[1].card.top - cards[0].card.bottom, cards[2].card.top - cards[1].card.bottom];
    };
    const [antes] = await vaos();
    expect((await vaos())[1]).toBeCloseTo(antes, 0);
    // a primeira respondida (fica mais alta, com as explicações e o resultado): o vão não muda
    const primeira = el.querySelector('app-question-widget')!;
    (primeira.querySelectorAll('.alt input')[1] as HTMLElement).click();
    await settle(f);
    (primeira.querySelector('.responder') as HTMLElement).click();
    await settle(f);
    expect(primeira.querySelector('.respondida')).not.toBeNull();
    for (const v of await vaos()) expect(v).toBeCloseTo(antes, 0);
  });

  it('no texto, o que se pede fica à direita, na primeira linha da pergunta, e o Responder à esquerda do pé', async () => {
    @Component({ imports: [RichText], template: '<div style="width: 640px"><app-rich-text [text]="text()" /></div>' })
    class Host {
      readonly text = signal(`Primeira:\n${UMA.replace('Qual é a **capital** do Brasil?', 'Qual é a **capital** do Brasil, a cidade planejada que virou a sede do governo nos anos sessenta, longe do mar?')}`);
    }
    const f = TestBed.createComponent(Host);
    el = f.nativeElement;
    document.body.appendChild(el);
    for (let i = 0; i < 6 && !el.querySelector('app-question-widget .questao'); i++) await settle(f);
    const faixa = el.querySelector('.faixa')!.getBoundingClientRect();
    const pede = el.querySelector('.pede')!.getBoundingClientRect();
    const enunciado = el.querySelector('.enunciado')!;
    const caixa = enunciado.getBoundingClientRect();
    const altura = parseFloat(getComputedStyle(enunciado).lineHeight);
    // a pergunta quebra em mais de uma linha, e o que se pede fica na direita da primeira
    expect(caixa.height).toBeGreaterThan(altura * 1.5);
    expect(pede.bottom).toBeLessThan(caixa.top + altura * 1.5);
    expect(faixa.right - pede.right).toBeLessThan(24);
    // o Responder à esquerda do pé, na coluna das letras
    const pe = el.querySelector('.pe')!.getBoundingClientRect();
    expect(el.querySelector('.responder')!.getBoundingClientRect().left - pe.left).toBeLessThan(12);
  });
});
