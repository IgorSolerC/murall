import { Component, provideZonelessChangeDetection, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import type { FolderLook, FolderLookPatch } from '../core/folder-looks';
import type { NoteFolder } from '../core/folders';
import { Confirm } from './confirm';
import { ICON } from './icons';
import { FolderSheet, FolderSheetOpen } from './folder-sheet';
import { resetPace } from './pace';
import { Toasts } from './toast';

/**
 * A folha Customizar (PLANO-PASTAS-CUSTOMIZADAS.md, 4): o nome, a cor e o enfeite, a pasta ao vivo na mesa, os
 * adesivos (até três, junto de qualquer enfeite: seção 9), o nome de uma irmã, e salvar só o que mudou, com o Desfazer.
 */

@Component({ imports: [FolderSheet], template: `<app-folder-sheet />` })
class Host {
  readonly sheet = viewChild.required(FolderSheet);
}

const FOLDER: NoteFolder = { id: 'preceitas0001', group: 'estudos', name: 'Receitas', parent: null, look: { color: 'verde', view: 'lista' } };

describe('a folha Customizar (FolderSheet)', () => {
  let fixture: ComponentFixture<Host>;
  let applied: { name?: string; look: FolderLook | undefined }[];
  let undone: number;
  /** A pasta como está agora (outra pessoa pode mudar enquanto a folha está aberta). */
  let live: NoteFolder;
  const el = () => document.querySelector('dialog.pasta-custom') as HTMLDialogElement;
  const q = <T extends HTMLElement>(sel: string) => el().querySelector<T>(sel)!;
  const stable = () => fixture.whenStable();
  const preview = () => q('.previa app-folder-card');

  async function open(over: Partial<FolderSheetOpen> = {}): Promise<void> {
    fixture.componentInstance.sheet().open({
      folder: FOLDER,
      info: { notes: 3, folders: 0, peek: [] },
      current: () => live,
      clash: (name) => (name.toLowerCase() === 'viagem' ? 'Viagem' : null),
      apply: (change) => {
        applied.push(change);
        return () => undone++;
      },
      ...over,
    });
    await stable();
  }
  async function pickProp(id: 'cor' | 'enfeite' | 'adesivos' | 'vista' | 'pendentes'): Promise<void> {
    q<HTMLButtonElement>(`.prop[data-prop="${id}"]`).click();
    await stable();
  }
  async function radio(label: string): Promise<void> {
    const input = Array.from(el().querySelectorAll<HTMLInputElement>('.parte input[type="radio"]')).find((i) => i.getAttribute('aria-label') === label)!;
    input.click();
    await stable();
  }
  async function sticker(label: string): Promise<void> {
    // (o colado diz a ordem: "Dado, colado em 2º")
    Array.from(el().querySelectorAll<HTMLButtonElement>('.adesivo-op')).find((b) => b.getAttribute('aria-label')!.split(',')[0] === label)!.click();
    await stable();
  }
  async function typeName(v: string): Promise<void> {
    const i = q<HTMLInputElement>('#pasta-nome');
    i.value = v;
    i.dispatchEvent(new Event('input'));
    await stable();
  }
  async function save(): Promise<void> {
    q<HTMLButtonElement>('button[type="submit"]').click();
    await stable();
  }

  beforeEach(async () => {
    applied = [];
    live = FOLDER;
    undone = 0;
    TestBed.configureTestingModule({ imports: [Host], providers: [provideZonelessChangeDetection()] });
    fixture = TestBed.createComponent(Host);
    document.body.appendChild(fixture.nativeElement);
    await stable();
  });
  afterEach(() => {
    // (milhares de pastas deixam o ritmo da página lento para os testes seguintes)
    resetPace();
    if (el()?.open) el().close();
    fixture.nativeElement.remove();
  });

  it('abre com o nome e o visual da pasta, e a pasta na mesa como está na parede', async () => {
    await open();
    expect(el().open).toBeTrue();
    expect(q<HTMLInputElement>('#pasta-nome').value).toBe('Receitas');
    expect(preview().getAttribute('data-cor')).toBe('verde');
    expect(q('.prop[data-prop="cor"]').textContent).toContain('Cor: Verde');
    expect(q('.masthead').getAttribute('data-cor')).toBe('verde');
  });

  it('a cor e o enfeite mudam a pasta da mesa na hora; salvar grava só isso (a vista fica como estava)', async () => {
    await open();
    await pickProp('cor');
    await radio('Azul');
    await pickProp('enfeite');
    await radio('Pontilhado');
    expect(preview().getAttribute('data-cor')).toBe('azul');
    expect(preview().getAttribute('data-enfeite')).toBe('costura');
    await save();
    expect(applied).toEqual([{ look: { color: 'azul', decor: 'costura', view: 'lista' } }]);
    expect(el().open).toBeFalse();
  });

  it('cada enfeite aparece desenhado numa pasta com o nome dele, na cor escolhida', async () => {
    await open();
    await pickProp('enfeite');
    const names = Array.from(el().querySelectorAll('.enfeite-op .nome')).map((n) => n.textContent!.trim());
    expect(names[0]).toBe('Nenhum');
    expect(names).toContain('Borda picotada');
    // os 14 e o Nenhum (os adesivos têm a etiqueta deles)
    expect(names.length).toBe(15);
    expect(names).not.toContain('Adesivos');
    expect(Array.from(el().querySelectorAll('.enfeite-op app-folder-card')).every((c) => c.getAttribute('data-cor') === 'verde')).toBeTrue();
  });

  it('os adesivos: a etiqueta deles, até três, na ordem em que foram colados, junto do enfeite', async () => {
    await open();
    expect(q('.prop[data-prop="adesivos"]').getAttribute('aria-label')).toBe('Adesivos: nenhum');
    await pickProp('enfeite');
    await radio('Estrelinhas');
    await pickProp('adesivos');
    await sticker('Gatinho');
    await sticker('Dado');
    await sticker('Raio');
    expect(q('.adesivo-op[aria-label="Dado, colado em 2º"]')).not.toBeNull();
    expect(q<HTMLButtonElement>('.adesivo-op[aria-label="Coração"]').disabled).toBeTrue();
    // a ordem de cada um: o raio (3º colado) vem antes na cartela, depois o gatinho (1º) e o dado (2º)
    expect(Array.from(el().querySelectorAll('.adesivo-n')).map((n) => n.textContent!.trim())).toEqual(['3', '1', '2']);
    await sticker('Dado');
    expect(q<HTMLButtonElement>('.adesivo-op[aria-label="Coração"]').disabled).toBeFalse();
    expect(q('.prop[data-prop="adesivos"]').textContent).toContain('Adesivos: 2');
    expect(q('.prop[data-prop="enfeite"]').textContent).toContain('Estrelinhas');
    // a pasta da mesa com os dois: o enfeite e os adesivos
    expect(preview().getAttribute('data-enfeite')).toBe('estrelas');
    expect(preview().querySelectorAll('.adesivos svg.adesivo').length).toBe(2);
    await save();
    expect(applied).toEqual([{ look: { color: 'verde', decor: 'estrelas', stickers: ['gatinho', 'raio'], view: 'lista' } }]);
  });

  it('descolar todos os adesivos tira os adesivos e deixa o enfeite', async () => {
    live = { ...FOLDER, look: { color: 'verde', decor: 'costura', stickers: ['dado'] } };
    await open({ folder: live });
    expect(q('.prop[data-prop="adesivos"]').getAttribute('aria-label')).toBe('Adesivos: 1 colado');
    await pickProp('adesivos');
    await sticker('Dado');
    await save();
    expect(applied).toEqual([{ look: { color: 'verde', decor: 'costura' } }]);
  });

  it('o enfeite e os adesivos são salvos cada um por si: o adesivo que outra pessoa colou fica quando este troca o enfeite', async () => {
    await open();
    live = { ...FOLDER, look: { color: 'verde', stickers: ['coracao'], view: 'lista' } };
    await pickProp('enfeite');
    await radio('Pesponto');
    await save();
    expect(applied).toEqual([{ look: { color: 'verde', stickers: ['coracao'], view: 'lista', decor: 'pesponto' } }]);
  });

  it('o nome de uma irmã avisa e para o Salvar; outro nome vai junto, com o Desfazer no bilhete', async () => {
    const shown: { text: string; run?: () => void }[] = [];
    spyOn(TestBed.inject(Toasts), 'show').and.callFake((text: string, action?: { label: string; run: () => void }) => shown.push({ text, run: action?.run }));
    await open();
    await typeName('viagem');
    expect(q('.aviso-nome').textContent).toContain('Já existe a pasta Viagem aqui');
    await save();
    expect(applied).toEqual([]);
    await typeName('Receitas da vó');
    await save();
    expect(applied).toEqual([{ name: 'Receitas da vó', look: { color: 'verde', view: 'lista' } }]);
    expect(shown[0].text).toBe('A pasta Receitas da vó foi customizada.');
    shown[0].run!();
    expect(undone).toBe(1);
  });

  it('só o que se mexeu na folha vai por cima: o enfeite que outra pessoa pôs enquanto ela estava aberta fica', async () => {
    await open();
    live = { ...FOLDER, look: { color: 'verde', decor: 'costura', view: 'inteira' } };
    await pickProp('cor');
    await radio('Azul');
    await save();
    expect(applied).toEqual([{ look: { color: 'azul', decor: 'costura', view: 'inteira' } }]);
  });

  it('a vista do que está dentro: Como o grupo (com o nome dela) ou uma do mural; sem as vistas, sem a etiqueta', async () => {
    const views = [
      { value: 'completa', label: 'Fichas comuns', icon: ICON.completas },
      { value: 'lista', label: 'Lista', icon: ICON.lista },
    ];
    await open({ views, inherited: 'Fichas comuns' });
    expect(q('.prop[data-prop="vista"]').textContent).toContain('Vista: Lista');
    await pickProp('vista');
    expect(q('.vista-op .vista-dica').textContent).toContain('Fichas comuns');
    q<HTMLInputElement>('input[name="pasta-vista"]').click();
    await fixture.whenStable();
    await save();
    expect(applied).toEqual([{ look: { color: 'verde' } }]);
    el().close();
    await open();
    expect(el().querySelector('.prop[data-prop="vista"]')).toBeNull();
  });

  it('Pendentes (PLANO-PASTAS-PENDENTES.md, D4): só onde o que mora na pasta se finaliza; a pasta da mesa conta na hora', async () => {
    await open();
    expect(el().querySelector('.prop[data-prop="pendentes"]')).toBeNull();
    el().close();
    await open({ pending: true, info: { notes: 2, folders: 0, peek: [], open: 2, finished: 3 } });
    expect(q('.prop[data-prop="pendentes"]').textContent!.trim()).toBe('Pendentes');
    expect(preview().querySelector('.pendentes')).toBeNull();
    await pickProp('pendentes');
    expect(q<HTMLInputElement>('input[name="pasta-pendentes"]:checked').closest('label')!.textContent).toContain('Não contar');
    el().querySelectorAll<HTMLInputElement>('input[name="pasta-pendentes"]')[1].click();
    await stable();
    expect(preview().querySelector('.pendentes')!.textContent!.trim()).toBe('2 pendentes');
    expect(q('.prop[data-prop="pendentes"]').textContent!.trim()).toBe('Pendentes: contando');
    await save();
    // só o pedido de contar vai por cima do resto do visual
    expect(applied).toEqual([{ look: { color: 'verde', view: 'lista', pending: true } }]);
  });

  it('fechar sem mudar nada fecha; com algo mudado, pergunta antes de descartar', async () => {
    const ask = spyOn(TestBed.inject(Confirm), 'ask').and.resolveTo(false);
    await open();
    q<HTMLButtonElement>('.fechar').click();
    await stable();
    expect(ask).not.toHaveBeenCalled();
    expect(el().open).toBeFalse();
    await open();
    await pickProp('cor');
    await radio('Rosa');
    q<HTMLButtonElement>('.fechar').click();
    await stable();
    expect(ask).toHaveBeenCalled();
    expect(el().open).toBeTrue();
    expect(applied).toEqual([]);
  });

  describe('com várias pastas (PLANO-ESTETICA-EM-MASSA.md)', () => {
    let patches: FolderLookPatch[];
    const A: NoteFolder = { id: 'pa0000000001', group: 'estudos', name: 'Arte', parent: null, look: { color: 'verde', stickers: ['dado'] } };
    const B: NoteFolder = { id: 'pb0000000001', group: 'estudos', name: 'Bolos', parent: null, look: { color: 'azul', decor: 'costura' } };
    const C: NoteFolder = { id: 'pc0000000001', group: 'estudos', name: 'Cinema', parent: null, look: { color: 'azul', decor: 'costura' } };
    const info = { notes: 2, folders: 0, peek: [] };

    async function openMany(list: NoteFolder[], done: { changed: number; undo: () => void } | null = { changed: list.length, undo: () => undone++ }): Promise<void> {
      patches = [];
      fixture.componentInstance.sheet().openMany({
        folders: list,
        info: () => info,
        views: [{ value: 'lista', label: 'Lista', icon: ICON.completas }],
        apply: (patch) => {
          patches.push(patch);
          return done;
        },
      });
      await stable();
    }
    const label = (id: string) => q(`.prop[data-prop="${id}"] .prop-txt`).textContent!.trim();
    const cards = () => Array.from(el().querySelectorAll<HTMLElement>('.previas app-folder-card'), (c) => `${c.getAttribute('data-cor')}/${c.getAttribute('data-enfeite')}/${c.getAttribute('data-adesivos')}`);
    const buttonNamed = (t: string) => Array.from(el().querySelectorAll('button')).find((b) => b.textContent!.trim() === t);

    it('sem o nome; o que difere diz várias, o igual aparece, e nenhuma opção nasce escolhida no que difere', async () => {
      await openMany([A, B, C]);
      expect(q('h2').textContent).toBe('Customizar 3 pastas');
      expect(el().querySelector('#pasta-nome')).toBeNull();
      expect([label('cor'), label('enfeite'), label('adesivos'), label('vista')]).toEqual(['Cor: várias', 'Enfeite: vários', 'Adesivos: vários', 'Vista']);
      await pickProp('cor');
      expect(el().querySelectorAll('.cor-op input:checked').length).toBe(0);
      el().close();
      await stable();
      await openMany([B, C]);
      expect([label('cor'), label('enfeite')]).toEqual(['Cor: Azul', 'Pontilhado']);
    });

    it('todas na mesa ao vivo: só o escolhido muda em cada uma', async () => {
      await openMany([A, B]);
      expect(cards()).toEqual(['verde/null/1', 'azul/costura/null']);
      await pickProp('cor');
      await radio('Rosa');
      expect(cards()).toEqual(['rosa/null/1', 'rosa/costura/null']);
      expect(label('cor')).toBe('Cor: Rosa');
      await save();
      expect(patches).toEqual([{ color: 'rosa' }]);
      expect(TestBed.inject(Toasts).current()?.text).toBe('2 pastas customizadas.');
    });

    it('escolher o de sempre (manilha, nenhum) onde elas diferem também vale', async () => {
      await openMany([A, B]);
      await pickProp('cor');
      await radio('Manilha');
      await pickProp('enfeite');
      await radio('Nenhum');
      await save();
      expect(patches).toEqual([{ color: 'manilha', decor: null }]);
    });

    it('os adesivos diferentes: o primeiro colado troca os de todas, e o Tirar de todas descola', async () => {
      await openMany([A, B]);
      await pickProp('adesivos');
      await sticker('Gatinho');
      expect(cards()).toEqual(['verde/null/1', 'azul/costura/1']);
      expect(buttonNamed('Tirar de todas')).toBeUndefined();
      buttonNamed('Deixar como está')!.click();
      await stable();
      expect(cards()).toEqual(['verde/null/1', 'azul/costura/null']);
      buttonNamed('Tirar de todas')!.click();
      await stable();
      expect(cards()).toEqual(['verde/null/null', 'azul/costura/null']);
      await save();
      expect(patches).toEqual([{ stickers: [] }]);
    });

    it('Pendentes em várias: diz várias onde diferem, e ligar vale para todas', async () => {
      patches = [];
      fixture.componentInstance.sheet().openMany({
        folders: [A, { ...B, look: { ...B.look, pending: true } }],
        info: () => info,
        pending: true,
        apply: (patch) => {
          patches.push(patch);
          return { changed: 2, undo: () => undone++ };
        },
      });
      await stable();
      expect(label('pendentes')).toBe('Pendentes: várias');
      await pickProp('pendentes');
      expect(el().querySelectorAll('input[name="pasta-pendentes"]:checked').length).toBe(0);
      el().querySelectorAll<HTMLInputElement>('input[name="pasta-pendentes"]')[1].click();
      await stable();
      await save();
      expect(patches).toEqual([{ pending: true }]);
    });

    it('Deixar como está volta ao que cada uma tem, e sem nada mexido salvar só fecha', async () => {
      await openMany([A, B]);
      await pickProp('cor');
      await radio('Rosa');
      buttonNamed('Deixar como está')!.click();
      await stable();
      expect(label('cor')).toBe('Cor: várias');
      expect(el().querySelectorAll('.cor-op input:checked').length).toBe(0);
      await save();
      expect(patches).toEqual([]);
      expect(el().open).toBeFalse();
    });

    it('onde são iguais, voltar ao mesmo valor não é mudança', async () => {
      await openMany([B, C]);
      await pickProp('cor');
      await radio('Rosa');
      await radio('Azul');
      expect(buttonNamed('Deixar como está')).toBeUndefined();
      await save();
      expect(patches).toEqual([]);
    });

    it('com 2000 pastas, só as que estão à vista montam, e só delas se pergunta o conteúdo', async () => {
      const many = Array.from({ length: 2000 }, (_, i): NoteFolder => ({ ...A, id: `pm${String(i).padStart(10, '0')}` }));
      await openMany(many);
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
      await stable();
      const n = cards().length;
      expect(n).toBeGreaterThan(1);
      expect(n).toBeLessThan(40);
      await pickProp('cor');
      await radio('Rosa');
      expect(cards()).toEqual(Array(n).fill('rosa/null/1'));
      // rolando até o fim, entram as de baixo
      const box = q('.previas');
      box.scrollTop = box.scrollHeight;
      box.dispatchEvent(new Event('scroll'));
      await stable();
      expect(el().querySelector(`.previas app-folder-card[data-pasta="${many[1999].id}"]`)).not.toBeNull();
      expect(cards().length).toBeLessThan(40);
    });

    it('depois de várias, a de uma só abre com o nome de novo', async () => {
      await openMany([A, B]);
      el().close();
      await stable();
      await open();
      expect(q<HTMLInputElement>('#pasta-nome').value).toBe('Receitas');
      expect(q('h2').textContent).toBe('Customizar pasta');
    });
  });
});
