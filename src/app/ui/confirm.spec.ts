import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Confirm, ConfirmDialog } from './confirm';

describe('a pergunta antes de apagar', () => {
  afterEach(() => document.querySelectorAll('app-confirm').forEach((e) => e.remove()));

  it('o foco começa no Cancelar, também numa pergunta nova com a folha ainda aberta', async () => {
    TestBed.configureTestingModule({ imports: [ConfirmDialog], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(ConfirmDialog);
    document.body.appendChild(fixture.nativeElement);
    const confirm = TestBed.inject(Confirm);
    const el = fixture.nativeElement as HTMLElement;
    const first = confirm.ask({ text: 'Apagar a resenha?', confirm: 'Apagar' });
    await fixture.whenStable();
    expect(document.activeElement?.hasAttribute('data-cancelar')).toBeTrue();
    // a pessoa foi até o botão vermelho, e chegou outra pergunta no lugar
    el.querySelector<HTMLElement>('[data-confirmar]')!.focus();
    void confirm.ask({ text: 'Apagar a outra?', confirm: 'Apagar' });
    await fixture.whenStable();
    expect(await first).toBeFalse();
    expect(el.querySelector('#confirma-texto')!.textContent).toBe('Apagar a outra?');
    expect(document.activeElement?.hasAttribute('data-cancelar')).toBeTrue();
    confirm.answer(false);
    await fixture.whenStable();
  });

  it('com a caixinha: marcar pelo rótulo volta junto com a resposta', async () => {
    TestBed.configureTestingModule({ imports: [ConfirmDialog], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(ConfirmDialog);
    document.body.appendChild(fixture.nativeElement);
    const confirm = TestBed.inject(Confirm);
    const el = fixture.nativeElement as HTMLElement;
    void confirm.ask({ text: 'Apagar?', confirm: 'Apagar' });
    await fixture.whenStable();
    expect(el.querySelector('.nunca')).toBeNull();
    const answer = confirm.askChecked({ text: 'Salvar sem?', confirm: 'Salvar assim', check: 'Nunca mais me perguntar isso', tone: 'neutro' });
    await fixture.whenStable();
    const label = el.querySelector<HTMLLabelElement>('.nunca')!;
    expect(label.textContent!.trim()).toBe('Nunca mais me perguntar isso');
    expect(label.querySelector('input')!.checked).toBeFalse();
    // o foco continua no Voltar/Cancelar: salvar nunca é o padrão
    expect(document.activeElement?.hasAttribute('data-cancelar')).toBeTrue();
    label.querySelector('span')!.click();
    await fixture.whenStable();
    el.querySelector<HTMLButtonElement>('[data-confirmar]')!.click();
    expect(await answer).toEqual({ ok: true, checked: true });
  });

  it('a escolha: uma resposta por linha, e o Cancelar sozinho no pé; apagando, a que leva tudo por último', async () => {
    TestBed.configureTestingModule({ imports: [ConfirmDialog], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(ConfirmDialog);
    document.body.appendChild(fixture.nativeElement);
    const confirm = TestBed.inject(Confirm);
    const el = fixture.nativeElement as HTMLElement;
    const names = (sel: string) => [...el.querySelectorAll(`${sel} button`)].map((b) => b.textContent!.trim());
    // sem perigo, a principal (a recomendada) vem primeiro
    void confirm.choose({ text: 'Qual?', confirm: 'Todos', secondary: 'Só este' });
    await fixture.whenStable();
    expect(names('.respostas')).toEqual(['Todos', 'Só este']);
    expect(names('.pe')).toEqual(['Agora não']);
    // a pergunta de sim ou não não tem lista
    void confirm.ask({ text: 'Apagar?', confirm: 'Apagar' });
    await fixture.whenStable();
    expect(el.querySelector('.respostas')).toBeNull();
    expect(names('.pe')).toEqual(['Cancelar', 'Apagar']);
    const answer = confirm.choose({ text: 'Qual?', confirm: 'Apagar todos', secondary: 'Só neste dia', third: 'Daqui em diante', tone: 'perigo' });
    await fixture.whenStable();
    expect(names('.respostas')).toEqual(['Só neste dia', 'Daqui em diante', 'Apagar todos']);
    expect(names('.pe')).toEqual(['Agora não']);
    const rows = [...el.querySelectorAll<HTMLButtonElement>('.respostas button')];
    // todas da mesma largura, uma embaixo da outra; só a que apaga tudo em vermelho
    expect(new Set(rows.map((r) => Math.round(r.getBoundingClientRect().width))).size).toBe(1);
    expect(rows[1].getBoundingClientRect().top).toBeGreaterThanOrEqual(rows[0].getBoundingClientRect().bottom);
    expect(rows.map((r) => r.classList.contains('perigo'))).toEqual([false, false, true]);
    expect(document.activeElement?.hasAttribute('data-cancelar')).toBeTrue();
    rows[1].click();
    expect(await answer).toBe('third');
  });

  it('a mão limpa: reta, sem tachinha nem faixa; vermelha só a que apaga; grafite por cima da leitura escura', async () => {
    TestBed.configureTestingModule({ imports: [ConfirmDialog], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(ConfirmDialog);
    document.body.appendChild(fixture.nativeElement);
    const confirm = TestBed.inject(Confirm);
    const el = fixture.nativeElement as HTMLElement;
    const janela = () => el.querySelector<HTMLElement>('.janela')!;
    const tinta = (sel: string) => getComputedStyle(el.querySelector(sel)!).color;
    // responde e espera o close da folha, que chega numa tarefa depois
    const fecha = async () => {
      confirm.answer(false);
      await fixture.whenStable();
      await new Promise((r) => setTimeout(r, 20));
    };
    void confirm.ask({ title: 'Sem tag', text: 'Salvar sem?', confirm: 'Pregar assim', tone: 'neutro', icon: null });
    await fixture.whenStable();
    expect(el.querySelector('app-pin, .cartolina')).toBeNull();
    expect(getComputedStyle(janela()).rotate).toBe('none');
    expect(getComputedStyle(janela()).borderTopLeftRadius).toBe('14px');
    const neutra = tinta('[data-confirmar]');
    const creme = getComputedStyle(janela()).backgroundColor;
    void confirm.ask({ text: 'Apagar?', confirm: 'Apagar' });
    await fixture.whenStable();
    expect(tinta('[data-confirmar]')).not.toBe(neutra);
    await fecha();
    // uma leitura no escuro aberta embaixo
    const leitura = document.createElement('dialog');
    leitura.innerHTML = '<div class="leitura-escura"></div>';
    document.body.appendChild(leitura);
    leitura.showModal();
    try {
      void confirm.ask({ text: 'Descartar?', confirm: 'Descartar' });
      await fixture.whenStable();
      expect(janela().classList).toContain('escura');
      expect(getComputedStyle(janela()).backgroundColor).not.toBe(creme);
      await fecha();
    } finally {
      leitura.remove();
    }
    void confirm.ask({ text: 'Apagar?', confirm: 'Apagar' });
    await fixture.whenStable();
    expect(janela().classList).not.toContain('escura');
    await fecha();
  });

  it('o close atrasado de uma pergunta que fechou não cancela a pergunta nova aberta logo em seguida', async () => {
    TestBed.configureTestingModule({ imports: [ConfirmDialog], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(ConfirmDialog);
    document.body.appendChild(fixture.nativeElement);
    const confirm = TestBed.inject(Confirm);
    const el = fixture.nativeElement as HTMLElement;
    const dialog = el.querySelector('dialog')!;
    const first = confirm.ask({ text: 'Primeira?', confirm: 'Sim' });
    await fixture.whenStable();
    confirm.answer(true);
    expect(await first).toBeTrue();
    const second = confirm.ask({ text: 'Segunda?', confirm: 'Sim' });
    await fixture.whenStable();
    // simula o evento close atrasado da primeira pergunta chegando com a segunda já aberta
    dialog.dispatchEvent(new Event('close'));
    await fixture.whenStable();
    expect(confirm.current()?.text).toBe('Segunda?');
    expect(dialog.open).toBeTrue();
    confirm.answer(true);
    expect(await second).toBeTrue();
  });
});

// (veio de review-editor.labels.spec.ts: é da Confirm, e fica quando o editor de sempre sai, PLANO-TELA-UNICA-EM-TUDO.md R3b)
describe('a caixinha da fichinha de confirmação', () => {
  it('começa desmarcada em cada pergunta e volta junto com a resposta', async () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const confirm = TestBed.inject(Confirm);
    const first = confirm.askChecked({ text: 'Pergunta', confirm: 'Sim', check: 'Nunca mais' });
    expect(confirm.checked()).toBeFalse();
    confirm.checked.set(true);
    confirm.answer(false);
    expect(await first).toEqual({ ok: false, checked: true });
    const second = confirm.askChecked({ text: 'Outra', confirm: 'Sim', check: 'Nunca mais' });
    expect(confirm.checked()).toBeFalse();
    confirm.answer(true);
    expect(await second).toEqual({ ok: true, checked: false });
    // a pergunta de sempre não tem caixinha
    void confirm.ask({ text: 'Apagar?', confirm: 'Apagar' });
    expect(confirm.current()!.check).toBeNull();
    confirm.answer(false);
  });
});
