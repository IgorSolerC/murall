import { LookChange, withLookParts } from '../core/card-look';
import { resetPace } from './pace';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BulkPatch } from '../core/note-bulk';
import { Review, sanitizeReview } from '../core/review';
import { BulkEditSheet } from './bulk-edit-sheet';
import { Confirm } from './confirm';
import { NoteFolders } from '../core/note-folders';
import { SharedStore } from '../core/shared-store';

const T0 = '2026-10-01T10:00:00.000Z';
const note = (id: string, extra: Record<string, unknown> = {}): Review => ({
  ...sanitizeReview({ kind: 'anotacoes', game: { name: id, coverUrl: null, source: 'manual' }, text: '', completedAt: '2026-10-01', createdAt: T0, updatedAt: T0, ...extra })!,
  id,
});

/** A folha "Editar as marcadas" (PLANO-SELECAO.md, 3): o que difere diz "Vários", e Aplicar manda só o que mudou. */
describe('editar as marcadas (BulkEditSheet)', () => {
  let el: HTMLElement;
  let applied: BulkPatch[];
  let acted: string[];
  let instance: { createFolder(e: { parent: string | null; name: string }): void };

  async function mount(notes: Review[], place: 'mural' | 'kanban' | 'estudos' = 'mural'): Promise<void> {
    localStorage.clear();
    applied = [];
    acted = [];
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(BulkEditSheet);
    fixture.componentRef.setInput('notes', notes);
    fixture.componentRef.setInput('place', place);
    fixture.componentInstance.apply.subscribe((p) => applied.push(p));
    fixture.componentInstance.act.subscribe((a) => acted.push(a));
    instance = fixture.componentInstance as unknown as typeof instance;
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    el = fixture.nativeElement as HTMLElement;
  }
  const tick = async () => {
    TestBed.tick();
    await new Promise((r) => setTimeout(r));
    TestBed.tick();
  };
  const apply = () => el.querySelector<HTMLButtonElement>('[data-acao="aplicar"]')!;
  const op = (label: string) => [...el.querySelectorAll<HTMLButtonElement>('.op')].find((b) => b.textContent!.trim() === label)!;

  afterEach(() => {
    // (milhares de fichas deixam o ritmo da página lento para os testes seguintes)
    resetPace();
    el?.remove();
    localStorage.clear();
  });

  it('diz "Vários" no que difere, com como está, e o Aplicar começa desligado', async () => {
    await mount([note('nfol00001', { category: 'Estudos', private: true, stock: 'azul' }), note('nfol00002', { category: 'Trabalho', stock: 'rosa' })]);
    expect(el.querySelector('h2')!.textContent).toContain('Editar 2 anotações');
    const text = el.textContent!;
    expect(text).toContain('Vários');
    expect(text).toContain('Estudos, Trabalho');
    expect(text).toContain('1 pública, 1 privada');
    expect(text).toContain('2 cores');
    // em grupos diferentes, a pasta espera o grupo
    expect(text).toContain('escolha o grupo antes');
    expect(apply().disabled).toBeTrue();
    expect(op('Público').getAttribute('aria-checked')).toBe('false');
    expect(op('Privado').getAttribute('aria-checked')).toBe('false');
  });

  describe('a cartolina (PLANO-ESTETICA-EM-MASSA.md, 3)', () => {
    const sheet = () => el.querySelector<HTMLDialogElement>('dialog.modelo');
    const inSheet = <T extends HTMLElement>(s: string) => sheet()!.querySelector<T>(s)!;
    const named = (s: string, t: string) => [...sheet()!.querySelectorAll<HTMLElement>(s)].find((b) => b.textContent!.trim().startsWith(t))!;
    const tab = async (t: string) => {
      named('[role="tab"]', t).click();
      await tick();
    };
    const pick = async (label: string, n = 0) => {
      [...sheet()!.querySelectorAll<HTMLInputElement>('.painel input')].filter((i) => i.getAttribute('aria-label') === label)[n].click();
      await tick();
    };
    async function open(): Promise<void> {
      el.querySelector<HTMLButtonElement>('.cartolinas')!.click();
      for (let i = 0; i < 60 && !sheet()?.open; i++) await new Promise((r) => setTimeout(r, 20));
      await tick();
      expect(sheet()!.open).toBeTrue();
    }
    const chips = () => [...sheet()!.querySelectorAll('.mudanca-nome')].map((c) => c.textContent!.trim());
    const ready = async () => {
      named('button', 'Pronto').click();
      // (o close do diálogo chega depois)
      for (let i = 0; i < 20 && sheet(); i++) await tick();
      await tick();
    };
    const A = note('ncart00001', { stock: 'azul', pattern: 'vichy', patternSeed: 7, stains: [{ stain: 'cafe', seed: 1 }] });
    const B = note('ncart00002', { stock: 'rosa', pattern: 'vichy', patternSeed: 9, stains: [{ stain: 'cafe', seed: 2 }] });

    it('não há mais amostras na linha; o que difere diz Várias e nada nasce escolhido nele', async () => {
      await mount([A, B]);
      expect(el.querySelector('.amostra-cor')).toBeNull();
      await open();
      expect(inSheet('.painel .rotulo b').textContent).toBe('Várias');
      expect(sheet()!.querySelectorAll('.amostras input:checked').length).toBe(0);
      await tab('Estampa');
      expect(inSheet('.painel .rotulo b').textContent!.trim()).toBe('Vichy');
      expect(chips()).toEqual([]);
    });

    it('o estojo aparece inteiro: as abas e as cores à vista, não encolhidas a nada (o dono, 15/dez: "completamente bugada")', async () => {
      await mount([A, B]);
      await open();
      const kit = inSheet('.estojo-todas').getBoundingClientRect();
      expect(kit.height).withContext('a altura do estojo').toBeGreaterThan(200);
      const swatch = sheet()!.querySelector<HTMLElement>('.amostras label, .amostras input + *')!.getBoundingClientRect();
      expect(swatch.height).withContext('uma cor da cartela').toBeGreaterThan(20);
      expect(swatch.bottom).withContext('a cartela dentro do estojo').toBeLessThanOrEqual(kit.bottom);
      // a causa: a folha carregava também o SCSS novo do Card padrão do Kanban (a janela limpa), que prende a .corpo pelo
      // alto; no computador, com o estojo ao lado, ele encolhia a nada (a janela do teste é estreita e empilha as duas)
      expect(getComputedStyle(inSheet('.corpo')).alignItems).withContext('a parede e o estojo esticam juntos').not.toBe('start');
    });

    it('só o escolhido vai no Aplicar: a estampa, as manchas e a cor da outra ficam', async () => {
      await mount([A, B]);
      await open();
      await pick('Amarelo');
      expect(chips()).toEqual(['Amarelo']);
      await ready();
      expect(sheet()).toBeNull();
      expect(el.querySelector('.linha.mexida')!.textContent).toContain('Vai mudar: Amarelo');
      apply().click();
      expect(applied.length).toBe(1);
      const c = (applied[0] as { look: LookChange }).look;
      expect(c.parts).toEqual(['stock']);
      expect(withLookParts(A, c)).toEqual({ ...A, stock: 'amarelo' });
      expect(withLookParts(B, c)).toEqual({ ...B, stock: 'amarelo' });
    });

    it('o × da etiqueta deixa como está; sem nada mudado, Pronto não liga o Aplicar', async () => {
      await mount([A, B]);
      await open();
      await pick('Amarelo');
      await tab('Rabisco');
      await pick(inSheet<HTMLInputElement>('.carimbo:nth-child(1) input, .vaga:nth-child(2) input').getAttribute('aria-label')!);
      inSheet<HTMLButtonElement>('.mudanca-tira').click();
      await tick();
      expect(chips()).not.toContain('Amarelo');
      for (let b = sheet()!.querySelector<HTMLButtonElement>('.mudanca-tira'); b; b = sheet()!.querySelector('.mudanca-tira')) {
        b.click();
        await tick();
      }
      await ready();
      expect(apply().disabled).toBeTrue();
    });

    it('o Nenhum onde elas diferem também vale; abrir de novo mostra o que já se escolheu', async () => {
      await mount([A, note('ncart00003', { stock: 'azul', damage: 'queimado', damageSeed: 3 })]);
      await open();
      await tab('Estrago');
      await pick('Nenhum destrutivo');
      expect(chips()).toEqual(['Sem destrutivo']);
      await ready();
      await open();
      expect(chips()).toEqual(['Sem destrutivo']);
      await ready();
      apply().click();
      const c = (applied[0] as { look: LookChange }).look;
      expect(c.parts).toEqual(['destructive']);
    });

    it('escolhida uma estampa onde elas diferem, os ajustes ficam iguais em todas', async () => {
      const big = note('ncart00005', { stock: 'azul', pattern: 'vichy', patternSize: 4 });
      await mount([big, note('ncart00006', { stock: 'azul', pattern: 'pautado' })]);
      await open();
      await tab('Estampa');
      await pick('Vichy');
      await ready();
      apply().click();
      const c = (applied[0] as { look: LookChange }).look;
      expect(withLookParts(big, c).patternSize).toBe(withLookParts(note('ncart00006'), c).patternSize);
    });

    it('a mesma estampa em todas, trocada por outra: os ajustes que diferiam não dizem mais Vários', async () => {
      await mount([note('ncart00005', { pattern: 'vichy', patternSize: 4 }), note('ncart00006', { pattern: 'vichy', patternSize: 2 })]);
      await open();
      await tab('Estampa');
      const size = () => Array.from(sheet()!.querySelectorAll('app-card-kit .ajuste .rotulo'), (g) => g.textContent!.trim()).find((t) => t.startsWith('Tamanho'));
      expect(size()).toContain('Vários');
      await pick('Pautado');
      expect(size()).not.toContain('Vários');
    });

    it('os canvas ficam de fora: a linha diz, e só com canvas ela some', async () => {
      const canvas = { ...note('ncart00004'), canvas: 'q000000001' } as Review;
      await mount([A, B, canvas]);
      expect(el.textContent).toContain('Vale para 2 delas: os canvas');
      el.remove();
      TestBed.resetTestingModule();
      await mount([canvas]);
      expect(el.querySelector('.cartolinas')).toBeNull();
    });

    it('com milhares, só as miniaturas à vista montam', async () => {
      await mount(Array.from({ length: 3000 }, (_, i) => ({ ...A, id: `nmil${String(i).padStart(6, '0')}` })));
      await open();
      await new Promise((r) => setTimeout(r, 60));
      await tick();
      const n = sheet()!.querySelectorAll('app-mini-cartolina').length;
      expect(n).toBeGreaterThan(0);
      expect(n).toBeLessThan(120);
      // rolando longe, a escolhida continua montada: é por ela que o Tab entra na grade
      const grid = inSheet('app-window-grid');
      grid.scrollTop = grid.scrollHeight;
      grid.dispatchEvent(new Event('scroll'));
      await tick();
      expect(sheet()!.querySelector('.vaga[data-i="0"] .mini[tabindex="0"]')).not.toBeNull();
    });
  });

  it('mexer num campo marca a linha e manda só ele; "Deixar como está" desfaz', async () => {
    await mount([note('nfol00003', { private: true }), note('nfol00004')]);
    op('Privado').click();
    await tick();
    expect(op('Privado').getAttribute('aria-checked')).toBe('true');
    expect(el.querySelectorAll('.linha.mexida').length).toBe(1);
    expect(apply().disabled).toBeFalse();
    el.querySelector<HTMLButtonElement>('.linha.mexida .volta')!.click();
    await tick();
    expect(apply().disabled).toBeTrue();
    op('Privado').click();
    await tick();
    apply().click();
    expect(applied).toEqual([{ audience: 'privada' }]);
  });

  it('sair com mudanças por aplicar pergunta antes; a linha Agora espera o Aplicar', async () => {
    await mount([note('nfol00009', { private: true }), note('nfol00010')]);
    const confirm = TestBed.inject(Confirm);
    // sem nada mexido, Cancelar fecha direto
    expect(el.querySelector<HTMLButtonElement>('.agora .papel')!.disabled).toBeFalse();
    op('Público').click();
    await tick();
    expect(el.querySelector<HTMLButtonElement>('.agora .papel')!.disabled).toBeTrue();
    [...el.querySelectorAll<HTMLButtonElement>('.fim .btn-quiet')].find((b) => b.textContent!.trim() === 'Cancelar')!.click();
    await tick();
    expect(confirm.current()?.title).toBe('Sair sem aplicar?');
    expect(el.querySelector('dialog')!.open).toBeTrue();
    confirm.current()!.resolve(null);
    await tick();
    expect(el.querySelector('dialog')!.open).toBeTrue();
    expect(applied).toEqual([]);
  });

  it('as tags de só algumas aparecem com quantas; tocar põe em todas, o X tira de todas', async () => {
    await mount([note('nfol00005', { tags: ['Prova', 'Resumo'] }), note('nfol00006', { tags: ['Prova', 'Código'] })]);
    const partial = () =>
      [...el.querySelectorAll('.alguma')].map((li) => `${li.querySelector('app-note-tag')!.textContent!.trim()} ${li.querySelector('.em')!.textContent!.trim()}`);
    expect(partial()).toEqual(['Resumo em 1 de 2', 'Código em 1 de 2']);
    el.querySelector<HTMLButtonElement>('.alguma .por')!.click();
    await tick();
    el.querySelector<HTMLButtonElement>('.alguma .tirar')!.click();
    await tick();
    expect(partial()).toEqual([]);
    apply().click();
    expect(applied).toEqual([{ tags: { all: ['Prova', 'Resumo'], drop: ['Código'] } }]);
  });

  it('apagar fica no pé, à esquerda, como no editor: diz quantas e vale mesmo com mudanças por aplicar', async () => {
    await mount([note('nfol00013'), note('nfol00014'), note('nfol00015')]);
    const del = () => el.querySelector<HTMLButtonElement>('.foot > .apagar');
    expect(del()!.textContent!.trim()).toBe('Apagar as 3 anotações');
    expect(del()!.classList).toContain('danger');
    // o primeiro do pé, antes do Cancelar e do Aplicar
    expect(el.querySelector('.foot')!.firstElementChild).toBe(del());
    // a linha Agora não tem mais o apagar
    expect([...el.querySelectorAll('.agora button')].map((b) => b.textContent!.trim())).toEqual(['Finalizar todas']);
    op('Público').click();
    await tick();
    expect(del()!.disabled).toBeFalse();
    del()!.click();
    await tick();
    expect(acted).toEqual(['apagar']);
    expect(applied).toEqual([]);
  });

  it('o apagar de uma só diz "a anotação"', async () => {
    await mount([note('nfol00016')]);
    expect(el.querySelector('.foot > .apagar')!.textContent!.trim()).toBe('Apagar a anotação');
  });

  it('as compartilhadas também se apagam daqui: o botão aparece e diz quantas (antes, sumia)', async () => {
    const shared = new Map([
      ['nshr00001', { papel: 'dono', grupo: null, criadoPor: null }],
      ['nshr00002', { papel: 'dono', grupo: null, criadoPor: null }],
    ]);
    spyOn(SharedStore.prototype, 'get').and.callFake((id: string) => shared.get(id) as never);
    await mount([note('nshr00001'), note('nshr00002'), note('nshr00003')]);
    expect(el.querySelector('.foot > .apagar')!.textContent!.trim()).toBe('Apagar as 3 anotações');
    el.querySelector<HTMLButtonElement>('.foot > .apagar')!.click();
    expect(acted).toEqual(['apagar']);
  });

  it('das compartilhadas de outras pessoas você só sai, e o botão diz isso', async () => {
    spyOn(SharedStore.prototype, 'get').and.returnValue({ papel: 'editor', grupo: null, criadoPor: null } as never);
    await mount([note('nshr00004'), note('nshr00005')]);
    expect(el.querySelector('.foot > .apagar')!.textContent!.trim()).toBe('Sair das 2 anotações');
  });

  it('o apagar de duas diz "as duas"', async () => {
    await mount([note('nfol00017'), note('nfol00018')]);
    expect(el.querySelector('.foot > .apagar')!.textContent!.trim()).toBe('Apagar as duas anotações');
  });

  it('nos Flashcards: a fala no masculino; sem apagar a anotação inteira', async () => {
    await mount([note('nfol00007'), note('nfol00008')], 'estudos');
    expect(el.querySelector('h2')!.textContent).toContain('Editar 2 flashcards');
    expect(el.textContent).toContain('vale para os dois');
    expect(el.textContent).not.toContain('Apagar');
    // o fixar no topo é do mural
    expect([...el.querySelectorAll('.linha .nome')].map((x) => x.textContent!.trim())).not.toContain('No mural');
    expect(apply().textContent!.trim()).toBe('Nada mudou ainda');
    op('Privado').click();
    await tick();
    expect(apply().textContent!.trim()).toBe('Aplicar aos dois');
  });

  it('a pasta criada no seletor só nasce no Aplicar (cancelando, nenhuma pasta vazia fica)', async () => {
    await mount([note('nfol00011', { category: 'Estudos' }), note('nfol00012', { category: 'Estudos' })]);
    const folders = TestBed.inject(NoteFolders);
    instance.createFolder({ parent: null, name: 'Scripts' });
    await tick();
    expect(folders.tree().kids('estudos', null).some((f) => f.name === 'Scripts')).toBeFalse();
    expect(el.textContent).toContain('Scripts');
    apply().click();
    const made = folders.tree().kids('estudos', null).find((f) => f.name === 'Scripts');
    expect(made).toBeDefined();
    expect(applied).toEqual([{ folder: made!.id }]);
  });

  it('nas análises: só quem vê e a cartolina', async () => {
    const r = (id: string) => ({ ...note(id), kind: 'jogos' as const });
    await mount([r('gfol00001'), r('gfol00002')]);
    expect(el.querySelector('h2')!.textContent).toContain('Editar 2 fichas');
    const names = [...el.querySelectorAll('.linha .nome')].map((n) => n.textContent!.trim());
    // a linha Agora é de finalizar e reabrir (das anotações); o apagar fica no pé
    expect(names).toEqual(['Quem vê', 'Cartolina']);
    expect(el.querySelector('.foot > .apagar')!.textContent!.trim()).toBe('Apagar as duas fichas');
  });
});
