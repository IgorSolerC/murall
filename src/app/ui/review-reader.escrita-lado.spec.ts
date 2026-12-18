import { SPEECH } from '../core/voz';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { By } from '@angular/platform-browser';
import { Cloud } from '../core/cloud-config';
import { CloudAccount } from '../core/cloud-account';
import { LocalData } from '../core/local-data';
import { NAME_MAX, Review, sanitizeReview } from '../core/review';
import { Reactions } from '../core/reactions';
import { ReviewStore } from '../core/review-store';
import { Settings } from '../core/settings';
import { SHARED_AUTO, SharedEntry, SharedStore } from '../core/shared-store';
import { KanbanStore } from '../core/kanban-store';
import { StudyStore } from '../core/study-store';
import { Confirm, ConfirmOptions } from './confirm';
import { AQUECE_ATE, ReviewReader } from './review-reader';
import { Toasts } from './toast';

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
        { provide: CloudAccount, useValue: { account: signal(null), signedIn: signal(false), request: async () => ({}), refresh: async () => undefined } },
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

  /** Espera a medida do lugar livre (um ResizeObserver) assentar. */
  async function assenta(): Promise<void> {
    for (let i = 0; i < 4; i++) {
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      await settle();
    }
  }

  it('escrevendo, a folha do texto vai até o pé do que rola: o vazio embaixo das linhas também é onde se escreve', async () => {
    store.add(note('encher1', 'Daily', { category: 'Receitas', text: '- [ ] Revisar o quadro' }));
    await abre('encher1');
    // a janela do Karma é baixa: o corpo com a altura de uma tela de verdade, para sobrar lugar embaixo do texto
    q('.body')!.style.flex = 'none';
    q('.body')!.style.height = '760px';
    await editar();
    await assenta();
    const corpo = q('.body')!;
    const pm = q('.texto-no-lugar .ProseMirror')!;
    const caixa = pm.getBoundingClientRect();
    const fundo = corpo.getBoundingClientRect().bottom - parseFloat(getComputedStyle(corpo).paddingBottom);
    expect(corpo.scrollHeight).withContext('cabe sem rolar').toBeLessThanOrEqual(corpo.clientHeight + 1);
    expect(Math.abs(caixa.bottom - fundo)).withContext('a folha acaba no pé do que rola').toBeLessThanOrEqual(2);
    expect(caixa.height).withContext('mais que as seis linhas de antes').toBeGreaterThan(190);
  });

  it('escrevendo uma anotação mais longa que a tela, a folha cresce com o texto e o lugar dela também', async () => {
    const longo = Array.from({ length: 60 }, (_, i) => `- [ ] Tarefa ${i + 1}`).join('\n');
    store.add(note('encher2', 'Longa', { category: 'Receitas', text: longo }));
    await abre('encher2');
    await editar();
    await assenta();
    const corpo = q('.body')!;
    const lugar = q('.texto-no-lugar')!.getBoundingClientRect();
    const pm = q('.texto-no-lugar .ProseMirror')!.getBoundingClientRect();
    expect(corpo.scrollHeight).withContext('rola').toBeGreaterThan(corpo.clientHeight);
    expect(pm.bottom).withContext('o texto não passa do lugar dele').toBeLessThanOrEqual(lugar.bottom + 1);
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

  // ===== O Mais da escrita, Ctrl+S e Esc (PLANO-EDITAR-NA-LEITURA.md, R6 e D7) =====

  const rascunho = (t: string) => (reader as unknown as { rascunho: { set(v: string): void } }).rascunho.set(t);
  const maisEscrevendo = () => (reader as unknown as { maisEscrevendo(): { id: string; label: string; danger?: boolean }[] }).maisEscrevendo();
  const escolhe = (id: string) => (reader as unknown as { onMaisEscrevendo(id: string): Promise<void> }).onMaisEscrevendo(id);
  const nomeNaFita = async (nome: string) => {
    const fita = q<HTMLElement>('.capa-fita')!;
    fita.textContent = nome;
    fita.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    return fita;
  };

  it('escrevendo, o Mais do pé tem Salvar e finalizar e Apagar; finalizar grava o que se escreveu e finaliza', async () => {
    store.add(note('mais1', 'Pão', { category: 'Receitas' }));
    await abre('mais1');
    await editar();
    expect(q('.foot.escrevendo .actions app-more-menu')).withContext('o Mais no pé da escrita').not.toBeNull();
    expect(maisEscrevendo().map((m) => m.label)).toEqual(['Salvar e finalizar', 'Apagar anotação']);
    expect(maisEscrevendo()[1].danger).toBeTrue();
    rascunho('Farinha, água, sal e fermento.');
    await escolhe('finalizar');
    for (let i = 0; i < 6; i++) await settle();
    expect(store.get('mais1')!.text).toBe('Farinha, água, sal e fermento.');
    expect(store.get('mais1')!.doneAt).withContext('finalizada').toBeTruthy();
    expect(q('.texto-no-lugar')).withContext('saiu da escrita').toBeNull();
  });

  it('Salvar e finalizar com o nome apagado não finaliza: o nome pede, e continua escrevendo', async () => {
    store.add(note('mais2', 'Pão', { category: 'Receitas' }));
    await abre('mais2');
    await editar();
    const fita = await nomeNaFita('');
    await escolhe('finalizar');
    for (let i = 0; i < 4; i++) await settle();
    expect(store.get('mais2')!.doneAt).toBeFalsy();
    expect(q('.texto-no-lugar')).withContext('continua escrevendo').not.toBeNull();
    expect(document.activeElement).withContext('o foco no nome').toBe(fita);
  });

  it('Apagar, escrevendo, pede como na leitura; apagada, a leitura fecha sem perguntar pelo que se escrevia', async () => {
    store.add(note('mais3', 'Pão', { category: 'Receitas' }));
    await abre('mais3');
    await editar();
    rascunho('Mudou e não salvou.');
    const pedidos: string[] = [];
    reader.remove.subscribe((id) => pedidos.push(id));
    await escolhe('remover');
    expect(pedidos).toEqual(['mais3']);
    // (como o app faz depois da pergunta de apagar)
    store.remove('mais3');
    reader.forget('mais3');
    await settle();
    expect(asked.length).withContext('nenhuma pergunta de descartar').toBe(0);
    expect(dialog().open).toBeFalse();
  });

  it('Ctrl+S salva tudo o que mudou, não só o texto: o nome novo vai junto; e o Esc com só o nome mudado pergunta antes', async () => {
    store.add(note('mais4', 'Pão', { category: 'Receitas' }));
    await abre('mais4');
    await editar();
    await nomeNaFita('Pão de fermentação natural');
    q('.foot.escrevendo')!.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true, cancelable: true }));
    for (let i = 0; i < 6; i++) await settle();
    expect(store.get('mais4')!.game.name).toBe('Pão de fermentação natural');
    expect(q('.texto-no-lugar')).withContext('salvou e saiu da escrita').toBeNull();
    await editar();
    await nomeNaFita('Outro nome');
    const cancel = new Event('cancel', { cancelable: true });
    dialog().dispatchEvent(cancel);
    await settle();
    expect(cancel.defaultPrevented).toBeTrue();
    expect(asked.map((a) => a.options.confirm)).toEqual(['Descartar']);
    asked[0].answer(true);
    await settle();
    expect(store.get('mais4')!.game.name).toBe('Pão de fermentação natural');
  });

  it('na compartilhada, o que outra pessoa mudou enquanto se escrevia não se perde: fica guardado como versão, e o seu vale', async () => {
    const n = note('comp1', 'Roteiro', { category: 'Viagem' });
    store.add(n);
    const shared = TestBed.inject(SharedStore);
    spyOn(shared, 'get').and.callFake((id: string) => (id === 'comp1' ? ({ id, papel: 'editor', dono: { nome: 'Ana', codigo: 'AAAA-1111' }, membros: [], conflito: null, view: store.get(id) ?? n } as unknown as SharedEntry) : undefined));
    await abre('comp1');
    await editar();
    const guardadas: Review[][] = [];
    spyOn(store as unknown as { keep(rs: Review[], why: string): void }, 'keep').and.callFake((rs: Review[]) => guardadas.push(rs));
    // a Ana salvou no meio (chega pela nuvem)
    store.update({ ...store.get('comp1')!, text: 'A Ana escreveu isto.', updatedAt: new Date(Date.now() + 1000).toISOString() });
    rascunho('Eu escrevi isto.');
    q<HTMLButtonElement>('.pe-salvar')!.click();
    for (let i = 0; i < 6; i++) await settle();
    expect(store.get('comp1')!.text).toBe('Eu escrevi isto.');
    expect(guardadas.map((rs) => rs[0].text)).withContext('a versão da Ana, guardada').toEqual(['A Ana escreveu isto.']);
  });

  it('a folha ao lado que não baixou não segura o Salvar: o texto, o nome e até o grupo de uma carta ficam salvos (a aba de antes de um deploy)', async () => {
    const study = TestBed.inject(StudyStore);
    store.add(note('semfolha1', 'Pão', { category: 'Receitas' }));
    study.addCard('semfolha1', [study.addDeck('Cozinha', 'amarelo', null, undefined, 'Receitas')]);
    await abre('semfolha1');
    await editar();
    const dentro = reader as unknown as { escritaLado: () => unknown; ladoMontado: { set(v: boolean): void; (): boolean }; ladoPronto: () => Promise<null>; nota: { noteCategory: { set(v: string): void } } };
    dentro.ladoMontado.set(true);
    Object.defineProperty(reader, 'escritaLado', { value: () => undefined });
    dentro.ladoPronto = async () => null;
    dentro.nota.noteCategory.set('Viagem');
    rascunho('Escrito numa aba de ontem.');
    await salvar();
    expect(store.get('semfolha1')!.text).toBe('Escrito numa aba de ontem.');
    expect(store.get('semfolha1')!.category).toBe('Viagem');
    expect(study.state().cards.some((c) => c.note === 'semfolha1')).withContext('a carta guardada').toBeTrue();
    expect(q('.foot.escrevendo')).withContext('voltou a ler').toBeNull();
  });

  it('a nota muito comprida não monta as abas às escondidas (travava a escrita): a aba se monta no clique', async () => {
    const montada = () => (reader as unknown as { ladoMontado: () => boolean }).ladoMontado();
    store.add(note('curta1', 'Curta'));
    store.add(note('comprida1', 'Comprida', { text: 'uma linha de texto\n'.repeat(Math.ceil(AQUECE_ATE / 19) + 1) }));
    await abre('comprida1');
    await editar();
    await wait(900);
    expect(montada()).withContext('a comprida, sem pedir').toBeFalse();
    await parte('cartolina');
    expect(montada()).withContext('a comprida, no clique').toBeTrue();
    fixture.destroy();

    fixture = TestBed.createComponent(ReviewReader);
    reader = fixture.componentInstance;
    el = fixture.nativeElement;
    document.body.append(el);
    await abre('curta1');
    await editar();
    for (let i = 0; i < 60 && !montada(); i++) await wait(50);
    expect(montada()).withContext('a curta aquece como sempre').toBeTrue();
  });

  it('o nome acima do limite não é salvo pela metade: o Salvar avisa e volta à fita', async () => {
    store.add(note('nomelongo1', 'Pão', { category: 'Receitas' }));
    await abre('nomelongo1');
    await editar();
    await nomeNaFita('x'.repeat(NAME_MAX + 1));
    await salvar();
    expect(TestBed.inject(Toasts).current()?.text).toContain('O nome passou do limite');
    expect(store.get('nomelongo1')!.game.name).toBe('Pão');
    expect(q('.foot.escrevendo')).withContext('continua escrevendo').not.toBeNull();
    expect(document.activeElement).toBe(q('.capa-fita'));
  });

  it('quem passou a só ler enquanto escrevia não perde o texto calado: o Salvar avisa e a escrita fica, para copiar', async () => {
    const n = note('papel1', 'Roteiro', { category: 'Viagem' });
    store.add(n);
    const papel = signal('editor');
    spyOn(TestBed.inject(SharedStore), 'get').and.callFake((id: string) => (id === 'papel1' ? ({ id, papel: papel(), dono: { nome: 'Ana', codigo: 'AAAA-1111' }, membros: [], conflito: null, view: store.get(id) ?? n } as unknown as SharedEntry) : undefined));
    await abre('papel1');
    await editar();
    rascunho('Escrevi isto.');
    papel.set('leitor');
    await salvar();
    expect(TestBed.inject(Toasts).current()?.text).toContain('só lê');
    expect(store.get('papel1')!.text).toBe(n.text);
    expect(q('.foot.escrevendo')).withContext('continua escrevendo').not.toBeNull();
    expect(q('.texto-no-lugar')).withContext('o texto à mão').not.toBeNull();
  });

  it('escrevendo no lugar, a linha de reagir some (só aparece lendo) e o corpo não cria barra de rolagem à toa', async () => {
    store.add(note('reagir1', 'Peteleco', { category: 'Online Card Game', text: 'Linha 1\n\nLinha 2' }));
    const rx = TestBed.inject(Reactions);
    spyOn(rx, 'canReact').and.returnValue(true);
    spyOn(TestBed.inject(SharedStore), 'get').and.callFake((id: string) =>
      id === 'reagir1'
        ? ({ id, papel: 'editor', dono: { nome: 'Soler', codigo: 'AAAA-1111' }, membros: [], conflito: null, view: store.get(id)! } as unknown as SharedEntry)
        : undefined,
    );
    await abre('reagir1');
    expect(q('.reagir-linha')).withContext('lendo, o Reagir aparece').not.toBeNull();
    q('.body')!.style.flex = 'none';
    q('.body')!.style.height = '760px';
    await editar();
    await assenta();
    expect(q('.reagir-linha')).withContext('escrevendo, o Reagir não aparece').toBeNull();
    expect(q('.body')!.scrollHeight).withContext('sem barra de rolagem espúria').toBeLessThanOrEqual(q('.body')!.clientHeight + 1);
  });
});
