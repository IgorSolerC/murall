import { SPEECH } from '../core/voz';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { By } from '@angular/platform-browser';
import { Cloud } from '../core/cloud-config';
import { CloudAccount } from '../core/cloud-account';
import { LocalData } from '../core/local-data';
import { Review, sanitizeReview } from '../core/review';
import { ReviewStore } from '../core/review-store';
import { Settings } from '../core/settings';
import { SHARED_AUTO } from '../core/shared-store';
import { KanbanStore } from '../core/kanban-store';
import { StudyStore } from '../core/study-store';
import { Confirm, ConfirmOptions } from './confirm';
import { ReviewReader } from './review-reader';

/**
 * O trilho da escrita e a folha ao lado (PLANO-EDITAR-NA-LEITURA.md, R4 e D4): escrevendo, o trilho é Anotação,
 * Cartolina, Kanban e Flashcards; cada parte abre na folha ao lado com a prévia dela e a peça de sempre, e o Salvar grava
 * tudo (a cartolina pelo rascunho, o lugar no quadro e a carta pelas peças deles). O que só mudou ali também pergunta
 * antes de se perder, e o Esc fecha a folha antes de sair da escrita.
 */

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

function note(id: string, name: string, extra: Partial<Review> = {}): Review {
  return sanitizeReview({
    id,
    kind: 'anotacoes',
    game: { name, coverUrl: null, source: 'manual' },
    scores: { final: 0 },
    status: 'finalizado',
    difficulty: 'nenhuma',
    verdict: null,
    text: 'Farinha, água e sal.\n\nSovar por dez minutos.',
    completedAt: '2026-03-14',
    stock: 'amarelo',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...extra,
  })!;
}

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('O trilho da escrita e a folha ao lado (ReviewReader, PLANO-EDITAR-NA-LEITURA.md, R4)', () => {
  let fixture: ComponentFixture<ReviewReader>;
  let reader: ReviewReader;
  let el: HTMLElement;
  let store: ReviewStore;
  let asked: { options: ConfirmOptions; answer: (yes: boolean) => void }[];

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: SPEECH, useValue: null },
        provideRouter([]),
        { provide: LocalData, useClass: MemoryData },
        { provide: SHARED_AUTO, useValue: false },
        { provide: Cloud, useValue: { ready: Promise.resolve(), config: signal(null) } },
        { provide: CloudAccount, useValue: { account: signal(null), signedIn: signal(false), request: async () => ({}) } },
      ],
    });
    asked = [];
    spyOn(TestBed.inject(Confirm), 'ask').and.callFake((options: ConfirmOptions) => new Promise<boolean>((answer) => asked.push({ options, answer })));
    fixture = TestBed.createComponent(ReviewReader);
    reader = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    store = TestBed.inject(ReviewStore);
  });

  afterEach(() => {
    el.querySelectorAll('dialog').forEach((d) => d.open && d.close());
    localStorage.clear();
  });

  const dialog = () => el.querySelector<HTMLDialogElement>('dialog.reader')!;
  const q = <T extends HTMLElement = HTMLElement>(s: string) => dialog().querySelector<T>(s);
  const trilho = () => [...dialog().querySelectorAll<HTMLButtonElement>('.trilho-escrita .etq-trilho')];
  const etq = (id: string) => q<HTMLButtonElement>(`.trilho-escrita .etq-trilho[data-trilho="${id}"]`)!;
  /** A etiqueta à vista de uma parte: a do trilho de pé, ou a da barra do alto, na janela estreita. */
  const aVista = (id: string) => [...dialog().querySelectorAll<HTMLElement>(`:is(.trilho-escrita, .partes-escrita) [data-trilho="${id}"]`)].find((e) => e.getClientRects().length > 0);
  const folha = () => q<HTMLElement>('aside.escrita-lado');
  const botao = (raiz: Element | null, texto: RegExp) => [...(raiz?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find((b) => texto.test(b.textContent ?? ''));

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => null)));
    await wait(30);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  async function abre(id: string): Promise<void> {
    reader.open(store.get(id)!);
    await settle();
  }

  async function editar(): Promise<void> {
    [...dialog().querySelectorAll<HTMLButtonElement>('.foot .btn-ink')].find((b) => b.textContent?.includes('Editar'))!.click();
    await settle();
    for (let i = 0; i < 40 && !q('.texto-no-lugar .ProseMirror'); i++) await wait(50);
    await settle();
  }

  /** Abre uma parte pelo trilho e espera a folha (ela chega num pedaço à parte). */
  async function parte(id: 'cartolina' | 'kanban' | 'flashcard'): Promise<HTMLElement> {
    etq(id).click();
    await settle();
    for (let i = 0; i < 60 && !folha()?.querySelector('app-escrita-lado .parte:not([hidden])'); i++) {
      await wait(50);
      fixture.detectChanges();
    }
    await settle();
    return folha()!;
  }

  async function salvar(): Promise<void> {
    q<HTMLButtonElement>('.pe-salvar')!.click();
    for (let i = 0; i < 20; i++) await settle();
  }

  it('escrevendo, o trilho é Anotação, Cartolina, Kanban e Flashcards; a Anotação acesa, e os Detalhes abertos fecham', async () => {
    store.add(note('trilho1', 'Pão', { category: 'Receitas' }));
    await abre('trilho1');
    q<HTMLButtonElement>('.trilho .etq-trilho[data-trilho="detalhes"]')!.click();
    await settle();
    expect(q('aside.detalhes-lado')).withContext('os Detalhes da leitura abertos').not.toBeNull();
    await editar();
    expect(q('aside.detalhes-lado')).withContext('o Editar fecha a folha da leitura').toBeNull();
    expect(trilho().map((b) => b.dataset['trilho']).filter((id) => id !== 'ao-lado')).toEqual(['anotacao', 'cartolina', 'kanban', 'flashcard']);
    expect(etq('anotacao').getAttribute('aria-pressed')).toBe('true');
    expect(folha()).withContext('a folha só monta quando uma parte abre').toBeNull();
  });

  it('a Cartolina abre a prévia e o estojo ao lado; a cor escolhida acende o pontinho e o Salvar a grava', async () => {
    store.add(note('cartolina1', 'Pão', { category: 'Receitas' }));
    await abre('cartolina1');
    await editar();
    const lado = await parte('cartolina');
    expect(etq('cartolina').getAttribute('aria-pressed')).toBe('true');
    expect(dialog().classList).toContain('com-lado');
    expect(lado.querySelector('app-review-card')).withContext('a prévia da ficha').not.toBeNull();
    expect(lado.querySelector('app-card-kit')).withContext('o estojo').not.toBeNull();
    // um papel por cima da cor: a ficha fica enfeitada (o pontinho) e "Só a cartolina" aparece
    const papel = botao(lado.querySelector('app-card-kit'), /papel/i);
    papel!.click();
    await settle();
    const opcoes = [...lado.querySelectorAll<HTMLInputElement>('app-card-kit input[type="radio"]')];
    opcoes[opcoes.length - 1].click();
    await settle();
    expect(etq('cartolina').querySelector('.etq-marca')).withContext('o pontinho da ficha enfeitada').not.toBeNull();
    expect(botao(lado, /só a cartolina/i)).toBeDefined();
    await salvar();
    expect(q('.foot.escrevendo')).withContext('salvou e voltou a ler').toBeNull();
    expect(store.get('cartolina1')!.paper).withContext('o papel gravado').toBeDefined();
    expect(store.get('cartolina1')!.text).toBe('Farinha, água e sal.\n\nSovar por dez minutos.');
  });

  it('o Kanban põe a anotação numa coluna do quadro do grupo ao salvar', async () => {
    store.add(note('kanban1', 'Pão', { category: 'Receitas' }));
    const kanban = TestBed.inject(KanbanStore);
    await abre('kanban1');
    await editar();
    const lado = await parte('kanban');
    expect(lado.querySelector('app-kanban-preview')).withContext('a coluna com a anotação').not.toBeNull();
    botao(lado, /transformar em tarefa/i)!.click();
    await settle();
    expect(etq('kanban').querySelector('.etq-marca')).withContext('o pontinho da coluna').not.toBeNull();
    expect(kanban.cardOf('kanban1')).withContext('nada vai para o quadro antes do Salvar').toBeNull();
    await salvar();
    const lugar = kanban.cardOf('kanban1');
    expect(lugar).withContext('no quadro de Receitas').not.toBeNull();
    expect(lugar!.board.category.toLowerCase()).toBe('receitas');
  });

  it('trocando de grupo, o Kanban é o do quadro do grupo novo: a tarefa vai para ele ao salvar', async () => {
    store.add(note('mudagrupo1', 'Pão', { category: 'Receitas' }));
    const kanban = TestBed.inject(KanbanStore);
    await abre('mudagrupo1');
    await editar();
    botao(await parte('kanban'), /transformar em tarefa/i)!.click();
    await settle();
    await salvar();
    expect(kanban.cardOf('mudagrupo1')!.board.category.toLowerCase()).toBe('receitas');
    await editar();
    (reader as unknown as { abreParte(p: string): void }).abreParte('grupo');
    await settle();
    fixture.debugElement.query(By.css('app-parte-da-nota app-group-picker')).triggerEventHandler('categoryChange', 'Viagens');
    await settle();
    const lado = await parte('kanban');
    const vira = botao(lado, /transformar em tarefa/i);
    expect(vira).withContext('no quadro de Viagens, ainda não é tarefa').toBeDefined();
    vira!.click();
    await settle();
    // a etapa é uma coluna do quadro de Viagens (com a de Receitas, o botão não fazia nada)
    expect(etq('kanban').querySelector('.etq-marca')).withContext('virou tarefa no quadro novo: o pontinho acende').not.toBeNull();
    await salvar();
    expect(kanban.cardOf('mudagrupo1')!.board.category.toLowerCase()).withContext('a tarefa no quadro do grupo novo').toBe('viagens');
  });

  it('sem grupo, o "Escolher o grupo" do Kanban fecha a folha e abre o Grupo na linha', async () => {
    store.add(note('semgrupo1', 'Pão', { category: undefined }));
    await abre('semgrupo1');
    await editar();
    const lado = await parte('kanban');
    botao(lado, /escolher o grupo/i)!.click();
    await settle();
    expect(folha()!.hidden).withContext('a folha fecha (montada)').toBeTrue();
    expect(q('.parte-solta')).withContext('a parte do Grupo aberta').not.toBeNull();
  });

  it('virando carta sem baralho, o Salvar abre a folha da carta e continua escrevendo; com o baralho, a carta é criada', async () => {
    store.add(note('carta1', 'Pão', { category: 'Receitas' }));
    const study = TestBed.inject(StudyStore);
    await abre('carta1');
    await editar();
    const lado = await parte('flashcard');
    botao(lado.querySelector('app-flashcard-tab'), /transformar em flashcard/i)!.click();
    await settle();
    expect(etq('flashcard').querySelector('.etq-marca')).withContext('o pontinho da carta').not.toBeNull();
    // de volta ao texto e Salvar: falta o baralho
    etq('anotacao').click();
    await settle();
    expect(folha()!.hidden).toBeTrue();
    await salvar();
    expect(q('.foot.escrevendo')).withContext('continua escrevendo').not.toBeNull();
    expect(folha()!.hidden).withContext('a folha da carta volta').toBeFalse();
    expect(etq('flashcard').getAttribute('aria-pressed')).toBe('true');
    expect(study.cardOf().has('carta1')).toBeFalse();
    // com um baralho do grupo, a carta entra nele
    const deck = study.addDeck('Pães', 'amarelo', null, undefined, 'Receitas');
    await settle();
    botao(lado.querySelector('app-flashcard-tab'), /^\s*Pães\s*$/)?.click();
    await settle();
    await salvar();
    expect(q('.foot.escrevendo')).toBeNull();
    expect(study.cardOf().get('carta1')?.decks).toEqual([deck]);
  });

  it('o Esc fecha a folha ao lado antes; com só o Kanban mudado, sair da escrita pergunta, e descartar não grava', async () => {
    store.add(note('esc1', 'Pão', { category: 'Receitas' }));
    const kanban = TestBed.inject(KanbanStore);
    await abre('esc1');
    await editar();
    const lado = await parte('kanban');
    botao(lado, /transformar em tarefa/i)!.click();
    await settle();
    dialog().dispatchEvent(new Event('cancel', { cancelable: true }));
    await settle();
    expect(folha()!.hidden).withContext('o primeiro Esc fecha a folha').toBeTrue();
    expect(q('.foot.escrevendo')).withContext('e continua escrevendo').not.toBeNull();
    expect(document.activeElement).withContext('o foco na etiqueta dela, a que está à vista').toBe(aVista('kanban')!);
    dialog().dispatchEvent(new Event('cancel', { cancelable: true }));
    await settle();
    expect(asked.length).withContext('o lugar no quadro mudou: pergunta antes de descartar').toBe(1);
    asked[0].answer(true);
    for (let i = 0; i < 5; i++) await settle();
    expect(q('.foot.escrevendo')).toBeNull();
    expect(kanban.cardOf('esc1')).withContext('descartado, nada vai para o quadro').toBeNull();
  });

  it('a parte fechada guarda o que se escolheu: a carta continua ligada ao voltar para ela', async () => {
    store.add(note('guarda1', 'Pão', { category: 'Receitas' }));
    await abre('guarda1');
    await editar();
    let lado = await parte('flashcard');
    botao(lado.querySelector('app-flashcard-tab'), /transformar em flashcard/i)!.click();
    await settle();
    await parte('cartolina');
    lado = await parte('flashcard');
    expect(botao(lado.querySelector('app-flashcard-tab'), /deixar de ser flashcard/i)).withContext('a carta continua ligada').toBeDefined();
  });

  it('a folha não rola de lado: com a Estampa aberta, o estojo cabe na largura dela', async () => {
    store.add(note('largura1', 'Pão', { category: 'Receitas' }));
    await abre('largura1');
    await editar();
    const lado = await parte('cartolina');
    for (const nome of ['Estampa', 'Decoração']) {
      [...lado.querySelectorAll<HTMLElement>('app-card-kit [role="tab"]')].find((t) => t.textContent?.trim() === nome)!.click();
      await settle();
      const corpo = lado.querySelector<HTMLElement>('.escrita-corpo')!;
      expect(corpo.scrollWidth).withContext(`${nome}: a folha rolava de lado (a fileira de assuntos alargava o estojo)`).toBeLessThanOrEqual(corpo.clientWidth + 1);
      const kit = lado.querySelector('app-card-kit')!.getBoundingClientRect();
      const abas = lado.querySelector('app-card-kit .abas')!.getBoundingClientRect();
      expect(abas.right).withContext(`${nome}: as abas dentro do estojo`).toBeLessThanOrEqual(kit.right + 1);
    }
  });

  it('na leitura escura, a prévia é a ficha do mural nas cores dela: a tinta, o marca-texto e a tarja não escurecem (o dono, 13/dez)', async () => {
    store.add(note('escura1', 'Pão', { category: 'Receitas', text: 'Sovar por ==dez minutos== e ||descansar||.' }));
    await abre('escura1');
    await editar();
    const cores = async (escura: boolean) => {
      TestBed.inject(Settings).readerDark.set(escura);
      await settle();
      const lado = await parte('cartolina');
      const palco = lado.querySelector<HTMLElement>('.palco')!;
      const ficha = palco.querySelector<HTMLElement>('.formatado, .corpo, p') ?? palco;
      const marca = palco.querySelector<HTMLElement>('.marca');
      const tarja = palco.querySelector<HTMLElement>('.spoiler');
      return {
        escura: !!lado.closest('.leitura-escura') || lado.classList.contains('leitura-escura'),
        tinta: getComputedStyle(ficha).color,
        marca: marca ? getComputedStyle(marca).getPropertyValue('--marca-cor').trim() : null,
        tarja: tarja ? getComputedStyle(tarja).getPropertyValue('--tarja').trim() : null,
      };
    };
    const claro = await cores(false);
    const escuro = await cores(true);
    expect(escuro.escura).withContext('a folha ao lado está no escuro').toBeTrue();
    expect(claro.marca).withContext('a prévia mostra o marca-texto').not.toBeNull();
    expect(claro.tarja).withContext('a prévia mostra a tarja').not.toBeNull();
    expect({ ...escuro, escura: false }).toEqual({ ...claro, escura: false });
  });

  it('fechando, a folha fica à vista saindo (sem receber clique) e só então some; a anotação aparece embaixo', async () => {
    store.add(note('sai1', 'Pão', { category: 'Receitas' }));
    await abre('sai1');
    await editar();
    const lado = await parte('cartolina');
    etq('anotacao').click();
    fixture.detectChanges();
    expect(lado.hidden).withContext('para quem lê a tela, já fechou').toBeTrue();
    expect(lado.classList).withContext('mas ainda se vê, saindo').toContain('saindo');
    expect(lado.getClientRects().length).toBeGreaterThan(0);
    expect(lado.hasAttribute('inert')).withContext('sem clique nem foco no caminho').toBeTrue();
    expect(getComputedStyle(q('.par > article')!).visibility).withContext('a anotação já à vista embaixo').toBe('visible');
    await settle();
    await settle();
    expect(lado.classList).not.toContain('saindo');
    expect(lado.getClientRects().length).withContext('chegou atrás da anotação e saiu').toBe(0);
    expect(dialog().classList).not.toContain('com-lado');
    expect(document.getAnimations().length).withContext('nenhuma animação presa').toBe(0);
  });
});

