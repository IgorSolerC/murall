import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { Toast, Toasts } from './toast';

describe('Toasts.copy', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] }));

  it('copiou: o bilhete de feito', async () => {
    const write = spyOn(navigator.clipboard, 'writeText').and.resolveTo();
    const toasts = TestBed.inject(Toasts);
    await toasts.copy('ABC123', 'Código copiado', 'Não deu para copiar. O seu código é ABC123');
    expect(write).toHaveBeenCalledWith('ABC123');
    expect(toasts.current()?.text).toBe('Código copiado');
    toasts.dismiss();
  });

  it('o navegador não deixou: o bilhete de falha', async () => {
    spyOn(navigator.clipboard, 'writeText').and.rejectWith(new Error('NotAllowedError'));
    const toasts = TestBed.inject(Toasts);
    await toasts.copy('ABC123', 'Código copiado', 'Não deu para copiar. O seu código é ABC123');
    expect(toasts.current()?.text).toBe('Não deu para copiar. O seu código é ABC123');
    toasts.dismiss();
  });

  it('com dois botões ("Ver · Desfazer"), os dois aparecem e cada um faz o seu', async () => {
    const fixture = TestBed.createComponent(Toast);
    const toasts = TestBed.inject(Toasts);
    const ran: string[] = [];
    toasts.show('3 pedidos de Claude entraram', { label: 'Ver', run: () => ran.push('ver') }, 9000, { label: 'Desfazer', run: () => ran.push('desfazer') });
    await fixture.whenStable();
    const buttons = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')];
    expect(buttons.map((b) => b.textContent!.trim())).toEqual(['Ver', 'Desfazer']);
    buttons[1]!.click();
    expect(ran).toEqual(['desfazer']);
    expect(toasts.current()).toBeNull();
  });

  it('com uma folha modal aberta, o bilhete aparece dentro dela e volta quando ela fecha', async () => {
    const fixture = TestBed.createComponent(Toast);
    document.body.appendChild(fixture.nativeElement);
    const toasts = TestBed.inject(Toasts);
    // folhas que outros testes deixaram abertas ficariam por cima desta
    document.querySelectorAll('dialog[open]').forEach((d) => (d as HTMLDialogElement).close());
    const sheet = document.createElement('dialog');
    document.body.appendChild(sheet);
    sheet.showModal();
    try {
      let undone = false;
      toasts.show('Coluna ordenada', { label: 'Desfazer', run: () => (undone = true) });
      await fixture.whenStable();
      const live = sheet.querySelector<HTMLElement>('.live');
      expect(live).not.toBeNull();
      const undo = live!.querySelector('button')!;
      // o bilhete entra recortado (a animação print começa com clip-path de 100%), e o recorte vale
      // para o toque também: no começo dela, o ponto acha a folha de trás. Esperar ela acabar.
      await Promise.all(live!.querySelector('.bilhete')!.getAnimations().map((a) => a.finished));
      const r = undo.getBoundingClientRect();
      // o que está por cima naquele ponto é o bilhete, não a folha nem o fundo dela
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      expect(live!.contains(hit)).toBeTrue();
      undo.click();
      expect(undone).toBeTrue();
      toasts.show('De novo');
      await fixture.whenStable();
      expect(sheet.querySelector('.live')).not.toBeNull();
      // o evento close chega numa tarefa depois
      const closed = new Promise((r) => sheet.addEventListener('close', () => setTimeout(r), { once: true }));
      sheet.close();
      await closed;
      expect((fixture.nativeElement as HTMLElement).querySelector(':scope > .live')).not.toBeNull();
    } finally {
      toasts.dismiss();
      sheet.remove();
      fixture.destroy();
    }
  });

  it('com uma peça ampliada no lado (um véu na camada de cima, dentro da folha), o bilhete fica por cima do véu', async () => {
    const fixture = TestBed.createComponent(Toast);
    document.body.appendChild(fixture.nativeElement);
    const toasts = TestBed.inject(Toasts);
    document.querySelectorAll('dialog[open]').forEach((d) => (d as HTMLDialogElement).close());
    const sheet = document.createElement('dialog');
    document.body.appendChild(sheet);
    sheet.showModal();
    // o véu da peça ampliada: um popover dentro da folha, da tela inteira (no app, só do lado)
    const veil = document.createElement('div');
    veil.setAttribute('popover', 'manual');
    veil.style.cssText = 'inset: 0; width: 100vw; height: 100vh; margin: 0; border: 0; background: rgb(0 0 0 / 0.6)';
    sheet.append(veil);
    veil.showPopover();
    try {
      let undone = false;
      toasts.show('Anotação atualizada', { label: 'Desfazer', run: () => (undone = true) });
      await fixture.whenStable();
      const live = sheet.querySelector<HTMLElement>('.live')!;
      await Promise.all(live.querySelector('.bilhete')!.getAnimations().map((a) => a.finished));
      const undo = live.querySelector('button')!;
      const r = undo.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      expect(live.contains(hit)).withContext('o véu cobria o bilhete').toBeTrue();
      undo.click();
      expect(undone).toBeTrue();
      // a peça ampliada de novo depois do bilhete: o próximo aviso sobe por cima dela também
      veil.hidePopover();
      veil.showPopover();
      toasts.show('De novo');
      await fixture.whenStable();
      await Promise.all(live.querySelector('.bilhete')!.getAnimations().map((a) => a.finished));
      const p = live.querySelector('p')!.getBoundingClientRect();
      expect(live.contains(document.elementFromPoint(p.x + p.width / 2, p.y + p.height / 2))).toBeTrue();
    } finally {
      toasts.dismiss();
      veil.remove();
      sheet.remove();
      fixture.destroy();
    }
  });

  it('o bilhete de andamento fica até quem o pôs tirar, com a régua e o Parar; o aviso de agora vem por cima dele', async () => {
    const fixture = TestBed.createComponent(Toast);
    document.body.appendChild(fixture.nativeElement);
    const toasts = TestBed.inject(Toasts);
    const stop = jasmine.createSpy('parar');
    toasts.progress.set({ title: 'Trazendo 333 imagens', line: '120 chegaram · faltam 213', done: 120, total: 333, stop: { label: 'Parar', run: stop } });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const card = el.querySelector<HTMLElement>('.andamento')!;
    expect(card.textContent).toContain('Trazendo 333 imagens');
    expect(card.textContent).toContain('120 chegaram · faltam 213');
    // o passo a passo não é lido sozinho; a régua diz quanto falta
    expect(card.getAttribute('aria-live')).toBe('off');
    const bar = card.querySelector<HTMLElement>('[role="progressbar"]')!;
    expect([bar.getAttribute('aria-valuenow'), bar.getAttribute('aria-valuemax'), bar.getAttribute('aria-valuetext')]).toEqual(['120', '333', '120 chegaram · faltam 213']);
    expect(parseFloat(card.querySelector<HTMLElement>('.fita')!.style.width)).toBeCloseTo((120 / 333) * 100, 1);
    // um aviso no meio aparece por cima, e o andamento fica
    toasts.show('“Gato” saiu da galeria');
    await fixture.whenStable();
    const bilhetes = [...el.querySelectorAll('.bilhete')];
    expect(bilhetes.length).toBe(2);
    expect(bilhetes[0].getBoundingClientRect().bottom).toBeLessThanOrEqual(bilhetes[1].getBoundingClientRect().top);
    toasts.dismiss();
    await fixture.whenStable();
    expect(el.querySelector('.andamento')).not.toBeNull();
    el.querySelector<HTMLButtonElement>('.andamento button')!.click();
    expect(stop).toHaveBeenCalled();
    toasts.progress.set(null);
    await fixture.whenStable();
    expect(el.querySelector('.andamento')).toBeNull();
    fixture.destroy();
  });

  it('sem folha aberta, fica no lugar dele', async () => {
    const fixture = TestBed.createComponent(Toast);
    document.body.appendChild(fixture.nativeElement);
    const toasts = TestBed.inject(Toasts);
    toasts.show('Resenha atualizada');
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector(':scope > .live .bilhete')).not.toBeNull();
    toasts.dismiss();
    fixture.destroy();
  });
});
