import { SPEECH } from '../core/voz';
import { Component, provideZonelessChangeDetection, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Cloud } from '../core/cloud-config';
import { CloudAccount } from '../core/cloud-account';
import { LocalData } from '../core/local-data';
import { Review, sanitizeReview } from '../core/review';
import { ReviewStore } from '../core/review-store';
import { SHARED_AUTO } from '../core/shared-store';
import { BESIDE_MEDIA } from './beside';
import { Desk } from '../core/desk';
import { Confirm, ConfirmOptions } from './confirm';
import { ReviewEditor } from './review-editor';
import { ReviewReader } from './review-reader';

/**
 * Uma ficha ao lado do editor (pedido do dono, 30/nov/2026): escrevendo uma anotação nova (ou editando uma), o "Ao lado"
 * do pé abre, à direita da folha, a leitura de outra ficha ou o dicionário, para consultar; o que se escreve fica.
 * Montado como no app.html: a leitura no modo ao lado, posta dentro do editor de sempre.
 */
@Component({
  imports: [ReviewEditor, ReviewReader],
  template: `
    <app-review-editor #ed (closed)="closed = closed + 1" (handedOff)="handed.push($event)">
      @if (ed.left()) {
        <app-review-reader
          #esquerda
          data-lado="esquerda"
          [aoLado]="true"
          [lugar]="ed.beside() ? 'esquerda' : 'sozinha'"
          (besideAsked)="ed.openBesidePicker()"
          (left)="ed.closeLeft()"
          (closeAll)="ed.closeLeft()"
        />
      }
      @if (ed.beside()) {
        <app-review-reader
          #lado
          data-lado="direita"
          [aoLado]="true"
          [lugar]="ed.aside() && !ed.left() ? 'sozinha' : 'direita'"
          (besideAsked)="ed.openBesidePicker()"
          (left)="ed.closeBeside()"
          (closeAll)="ed.closeBeside()"
          (revisit)="ed.whenFree(revisit)"
        />
      }
    </app-review-editor>
  `,
})
class Host {
  readonly editor = viewChild.required(ReviewEditor);
  closed = 0;
  readonly handed: { first: Review | 'dicionario' | null; second: Review | 'dicionario' | null }[] = [];
  revisited = 0;
  readonly revisit = () => this.revisited++;
}

class MemoryData {
  private readonly map = new Map<string, string>();
  readonly where = 'local';
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  onExternalChange(): void {
    /* sem outras abas */
  }
  takeForeign(): null {
    return null;
  }
}

function note(id: string, name: string, text: string): Review {
  return sanitizeReview({
    id,
    kind: 'anotacoes',
    game: { name, coverUrl: null, source: 'manual' },
    scores: { final: 0 },
    status: 'finalizado',
    difficulty: 'nenhuma',
    verdict: null,
    text,
    completedAt: '2026-01-01',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  })!;
}

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('uma ficha ao lado do editor (para consultar enquanto se escreve)', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;
  let store: ReviewStore;
  let asked: { options: ConfirmOptions; answer: (yes: boolean) => void }[];
  let wide = true;

  beforeEach(() => {
    localStorage.clear();
    wide = true;
    // a janela dos testes é estreita: o "cabem duas" é dito aqui
    const real = window.matchMedia.bind(window);
    spyOn(window, 'matchMedia').and.callFake((q: string) =>
      q === BESIDE_MEDIA ? ({ get matches() { return wide; }, media: q, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as MediaQueryList) : real(q),
    );
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: SPEECH, useValue: null },
        provideRouter([]),
        { provide: LocalData, useClass: MemoryData },
        { provide: SHARED_AUTO, useValue: false },
        { provide: Cloud, useValue: { ready: Promise.resolve(), config: signal({ api: 'https://api.teste', googleClientId: 'x' }) } },
        { provide: CloudAccount, useValue: { account: signal(null), signedIn: signal(false), request: async () => ({}) } },
      ],
    });
    asked = [];
    spyOn(TestBed.inject(Confirm), 'ask').and.callFake((options: ConfirmOptions) => new Promise<boolean>((answer) => asked.push({ options, answer })));
    // (a anotação nova sem grupo nem tag pergunta antes: aqui, sempre "Pregar assim")
    spyOn(TestBed.inject(Confirm), 'askChecked').and.resolveTo({ ok: true, checked: false });
    store = TestBed.inject(ReviewStore);
    store.add(note('nota-a', 'Receita de pão', 'Farinha e água.'));
    store.add(note('nota-b', 'Cronograma', 'Oito horas.'));
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    el.querySelectorAll('dialog').forEach((d) => d.open && d.close());
    localStorage.clear();
  });

  async function settle(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
      await wait(20);
    }
  }

  const editor = () => el.querySelector<HTMLDialogElement>('app-review-editor:not(.no-lado) > dialog.editor')!;
  const side = () => el.querySelector<HTMLDialogElement>('app-review-editor > dialog.editor > app-review-reader[data-lado="direita"] > dialog.reader.ao-lado');
  const leftSide = () => el.querySelector<HTMLDialogElement>('app-review-editor > dialog.editor > app-review-reader[data-lado="esquerda"] > dialog.reader.ao-lado');
  const shell = () => el.querySelector<HTMLElement>('app-review-editor:not(.no-lado)')!;
  /** A ficha ao lado escreve no lugar (a tela única, PLANO-EDITAR-NA-LEITURA.md, D9): o Editar e um nome novo na fita. */
  const editSide = async () => {
    [...side()!.querySelectorAll<HTMLButtonElement>('.par .foot .btn-ink')].find((b) => b.textContent?.includes('Editar'))!.click();
    await settle();
    for (let i = 0; i < 40 && !side()!.querySelector('.texto-no-lugar .ProseMirror'); i++) await wait(50);
    await settle();
    const fita = sideFita()!;
    fita.textContent = 'Cronograma novo';
    fita.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
  };
  /** A ficha ao lado está escrevendo no lugar. */
  const sideWrites = () => !!side()?.classList.contains('com-escrita');
  const sideFita = () => side()?.querySelector<HTMLElement>(':scope > .par .capa-fita') ?? null;
  /** O Ao lado do trilho da escrita da ficha ao lado (no DOM: à vista só onde cabem duas). */
  const sideBeside = () => side()?.querySelector<HTMLButtonElement>(':scope > .par .trilho-escrita [data-trilho="ao-lado"]') ?? null;
  const title = () => editor().querySelector<HTMLTextAreaElement>(':scope > .ficha #editor-titulo-nota')!;
  const besideBtn = () => editor().querySelector<HTMLButtonElement>(':scope > .ficha .etq-ao-lado');

  function retitle(field: HTMLTextAreaElement, text: string): void {
    field.value = text;
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }

  /** Escreve uma anotação nova e abre `name` ao lado pelo seletor (ou o dicionário). */
  async function writeWithBeside(name: string | 'dicionario'): Promise<void> {
    host.editor().openNote('Plano da fornada');
    await settle();
    besideBtn()!.click();
    for (let i = 0; i < 40 && !document.querySelector('app-card-picker dialog[open]'); i++) await settle();
    const rows = [...document.querySelectorAll<HTMLButtonElement>('app-card-picker .escolha')];
    const row = name === 'dicionario' ? rows.find((r) => r.classList.contains('extra')) : rows.find((r) => r.textContent?.includes(name));
    expect(row).withContext('a linha de ' + name).toBeDefined();
    row!.click();
    await settle();
  }

  it('o Ao lado está no pé do editor de sempre, e abre a ficha escolhida à direita sem perder o que se escreve', async () => {
    host.editor().openNote('Plano da fornada');
    await settle();
    expect(besideBtn()).withContext('o Ao lado').not.toBeNull();
    expect(besideBtn()!.getAttribute('aria-haspopup')).toBe('dialog');
    retitle(title(), 'Plano da fornada de sábado');
    await settle();
    besideBtn()!.click();
    for (let i = 0; i < 40 && !document.querySelector('app-card-picker dialog[open]'); i++) await settle();
    const picker = document.querySelector('app-card-picker dialog[open]')!;
    expect(picker.textContent).toContain('Abrir ao lado');
    expect(picker.textContent).toContain('Dicionário Japonês');
    [...picker.querySelectorAll<HTMLButtonElement>('.escolha')].find((r) => r.textContent?.includes('Cronograma'))!.click();
    await settle();
    expect(side()?.open).withContext('a leitura ao lado').toBeTrue();
    expect(side()!.querySelector('.par > article h2')!.textContent!.trim()).toBe('Cronograma');
    expect(side()!.matches(':modal')).toBeFalse();
    // dentro do editor (o modal), à direita da folha
    expect(editor().contains(side())).toBeTrue();
    expect(el.querySelector('app-review-editor:not(.no-lado)')!.classList).toContain('com-lado');
    expect(document.activeElement?.id).toBe('leitura-titulo-2');
    // o que se escrevia, intacto; e com uma ao lado, o Ao lado sai
    expect(title().value).toBe('Plano da fornada de sábado');
    expect(besideBtn()).toBeNull();
  });

  it('o X da ficha ao lado fecha só ela: o editor fica, e o foco volta ao Ao lado', async () => {
    await writeWithBeside('Receita de pão');
    side()!.querySelector<HTMLButtonElement>('.par .faixa-nome .fecha')!.click();
    await settle();
    expect(side()).toBeNull();
    expect(editor().open).toBeTrue();
    expect(host.closed).toBe(0);
    // (o foco volta ao Ao lado: a janela dos testes é estreita e o esconde; o roteiro de fotos confere, a 1280px e mais)
    expect(besideBtn()).not.toBeNull();
  });

  it('o Dicionário Japonês também abre ao lado', async () => {
    await writeWithBeside('dicionario');
    expect(side()?.open).toBeTrue();
    expect(side()!.classList).toContain('e-dicionario');
  });

  it('fechar o editor leva a ficha ao lado junto; abrir de novo começa sozinho', async () => {
    await writeWithBeside('Receita de pão');
    editor().querySelector<HTMLButtonElement>('.cancelar')!.click();
    await settle();
    // (o título dado pelo link não é coisa por salvar)
    expect(editor().open).toBeFalse();
    expect(side()).toBeNull();
    host.editor().openNote('Outra');
    await settle();
    expect(side()).toBeNull();
    expect(besideBtn()).not.toBeNull();
  });

  it('editando a ficha ao lado, salvar o editor de sempre não pergunta por ela: a folha sai da frente, e a salva abre à esquerda', async () => {
    await writeWithBeside('Cronograma');
    await editSide();
    editor().querySelector<HTMLButtonElement>(':scope > .ficha button[type=submit]')!.click();
    await settle();
    expect(asked.length).withContext('nenhuma pergunta').toBe(0);
    const saved = store.reviews().find((r) => r.game.name === 'Plano da fornada');
    expect(saved).withContext('a folha salvou').toBeDefined();
    // o editor fica, só com as duas leituras: a salva à esquerda, lendo; a de lá, editando, com o que se escrevia
    expect(editor().open).toBeTrue();
    expect(host.closed).toBe(0);
    expect(shell().classList).toContain('so-o-lado');
    expect(shell().classList).toContain('com-lado');
    expect(getComputedStyle(editor().querySelector(':scope > .ficha')!).display).toBe('none');
    expect(leftSide()?.open).withContext('a salva, à esquerda').toBeTrue();
    expect(leftSide()!.querySelector('.par > article h2')!.textContent!.trim()).toBe('Plano da fornada');
    expect(leftSide()!.classList).toContain('vao-a-direita');
    expect(sideWrites()).toBeTrue();
    expect(sideFita()!.textContent).toBe('Cronograma novo');
    // (ids que não se repetem entre as duas)
    expect(leftSide()!.querySelector('#leitura-titulo-3')).not.toBeNull();
    // a de lá salva: ninguém mais escreve, e as duas passam para a leitura de sempre, na mesma ordem
    [...side()!.querySelectorAll<HTMLButtonElement>(':scope > .par .foot.escrevendo .actions button')].find((x) => x.textContent?.includes('Salvar'))!.click();
    await settle();
    await wait(50);
    await settle();
    expect(store.get('nota-b')!.game.name).toBe('Cronograma novo');
    expect(editor().open).toBeFalse();
    expect(host.handed.length).toBe(1);
    expect((host.handed[0].first as Review).id).toBe(saved!.id);
    expect((host.handed[0].second as Review).id).toBe('nota-b');
  });

  it('cancelar a folha com a ficha ao lado em edição: ela fica sozinha, com o Ao lado, e a escolhida abre à esquerda dela', async () => {
    await writeWithBeside('Cronograma');
    await editSide();
    editor().querySelector<HTMLButtonElement>('.cancelar')!.click();
    await settle();
    expect(asked.length).toBe(0);
    expect(editor().open).toBeTrue();
    expect(shell().classList).toContain('so-o-lado');
    expect(shell().classList).not.toContain('com-lado');
    expect(leftSide()).toBeNull();
    expect(side()!.classList).toContain('sem-vao');
    // o Ao lado do editor que ficou sozinho abre o seletor deste editor, sem a que se edita
    const ask = sideBeside();
    expect(ask).withContext('o Ao lado').not.toBeNull();
    ask!.click();
    for (let i = 0; i < 40 && !document.querySelector('app-card-picker dialog[open]'); i++) await settle();
    const rows = [...document.querySelectorAll<HTMLButtonElement>('app-card-picker .escolha')];
    expect(rows.some((r) => r.textContent?.includes('Cronograma'))).toBeFalse();
    rows.find((r) => r.textContent?.includes('Receita de pão'))!.click();
    await settle();
    expect(leftSide()?.open).toBeTrue();
    expect(leftSide()!.querySelector('.par > article h2')!.textContent!.trim()).toBe('Receita de pão');
    expect(sideWrites()).withContext('o que se escreve, intacto').toBeTrue();
    expect(sideFita()!.textContent).toBe('Cronograma novo');
    expect(sideBeside()).withContext('com duas, o Ao lado sai').toBeNull();
  });

  it('com a folha fora da frente, o que troca o editor pergunta pelo de lá e não passa para a leitura no meio', async () => {
    await writeWithBeside('Cronograma');
    await editSide();
    editor().querySelector<HTMLButtonElement>('.cancelar')!.click();
    await settle();
    // o foco foi para o que se escreve ao lado (a folha sumiu com ele)
    expect(side()!.contains(document.activeElement)).withContext('o foco no que se escreve lá').toBeTrue();
    host.editor().whenFree(() => {
      host.revisit();
      host.editor().openNote('Outra vez');
    });
    await settle();
    expect(asked.length).toBe(1);
    asked[0].answer(true);
    await settle();
    await wait(50);
    await settle();
    expect(host.revisited).toBe(1);
    expect(host.handed.length).withContext('a leitura não assumiu').toBe(0);
    expect(editor().open).toBeTrue();
    expect(shell().classList).not.toContain('so-o-lado');
  });

  it('com a folha fora da frente, o Esc pergunta pelo que se edita ao lado e fecha tudo, sem passar para a leitura', async () => {
    await writeWithBeside('Cronograma');
    await editSide();
    editor().querySelector<HTMLButtonElement>('.cancelar')!.click();
    await settle();
    editor().dispatchEvent(new Event('cancel', { cancelable: true }));
    await settle();
    expect(asked.length).toBe(1);
    expect(asked[0].options.text).toContain('Cronograma');
    asked[0].answer(false);
    await settle();
    expect(editor().open).toBeTrue();
    expect(sideWrites()).toBeTrue();
    editor().dispatchEvent(new Event('cancel', { cancelable: true }));
    await settle();
    asked[1].answer(true);
    await settle();
    await wait(50);
    await settle();
    expect(editor().open).toBeFalse();
    expect(store.get('nota-b')!.game.name).toBe('Cronograma');
    expect(host.handed.length).toBe(0);
  });

  it('o Esc que fecha o editor mesmo cancelado (o segundo, seguido) não leva o que se edita ao lado: a folha sai da frente dele', async () => {
    await writeWithBeside('Cronograma');
    await editSide();
    // o Chrome fecha a folha no segundo Esc seguido, mesmo com o cancel desfeito
    editor().close();
    await settle();
    expect(editor().open).withContext('o editor abre de novo').toBeTrue();
    expect(sideWrites()).toBeTrue();
    expect(shell().classList).toContain('so-o-lado');
    expect(asked.length).toBe(0);
  });

  it('o Apagar do pé, com a ficha ao lado em edição, não pergunta por ela: a folha sai da frente', async () => {
    const removed = spyOn(TestBed.inject(Desk), 'removeReview').and.callFake((id: string) => host.editor().forget(id));
    store.add(note('nota-c', 'Lista de compras', 'Fermento.'));
    host.editor().open(store.get('nota-c')!);
    await settle();
    besideBtn()!.click();
    for (let i = 0; i < 40 && !document.querySelector('app-card-picker dialog[open]'); i++) await settle();
    [...document.querySelectorAll<HTMLButtonElement>('app-card-picker .escolha')].find((r) => r.textContent?.includes('Cronograma'))!.click();
    await settle();
    await editSide();
    editor().querySelector<HTMLButtonElement>(':scope > .ficha .apagar')!.click();
    await settle();
    expect(asked.length).toBe(0);
    expect(removed).toHaveBeenCalledWith('nota-c');
    expect(editor().open).toBeTrue();
    expect(leftSide()).toBeNull();
    expect(sideWrites()).toBeTrue();
    expect(sideFita()!.textContent).toBe('Cronograma novo');
  });

  it('o que a ficha ao lado pede que troca o editor (escrever outra vez) pergunta antes pelo que não foi salvo', async () => {
    await writeWithBeside('Receita de pão');
    retitle(title(), 'Plano mudado');
    await settle();
    host.editor().whenFree(host.revisit);
    await settle();
    expect(asked.length).toBe(1);
    expect(host.revisited).toBe(0);
    asked[0].answer(true);
    await settle();
    expect(host.revisited).toBe(1);
  });

  it('a ficha ao lado que sai do mural (apagada aqui ou em outro aparelho) fecha só ela', async () => {
    await writeWithBeside('Receita de pão');
    store.remove('nota-a');
    await settle();
    expect(side()).toBeNull();
    expect(editor().open).toBeTrue();
  });

  it('onde não cabem duas, não há Ao lado', async () => {
    wide = false;
    host.editor().openNote('Plano');
    await settle();
    const nav = editor().querySelector<HTMLElement>('.trilho-editor');
    expect(nav).not.toBeNull();
    // o CSS esconde abaixo de 1180px (a janela dos testes é estreita)
    expect(getComputedStyle(nav!).display).toBe('none');
  });
});
