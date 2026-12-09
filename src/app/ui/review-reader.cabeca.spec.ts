import { SPEECH } from '../core/voz';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Cloud } from '../core/cloud-config';
import { CloudAccount } from '../core/cloud-account';
import { LocalData } from '../core/local-data';
import { Review, sanitizeReview } from '../core/review';
import { ReviewStore } from '../core/review-store';
import { SHARED_AUTO, SharedStore } from '../core/shared-store';
import { SharedGroupsStore } from '../core/shared-groups-store';
import { Confirm, ConfirmOptions } from './confirm';
import { ReviewReader } from './review-reader';

/**
 * A cabeça da escrita na leitura (PLANO-EDITAR-NA-LEITURA.md, R3 e D3): a linha das etiquetas, quieta lendo e a mesma
 * escrevendo; o nome na fita e o subtítulo, escritos no lugar; cada etiqueta abre a sua parte por cima do texto; o
 * salvar grava a cabeça pelo rascunho; nada no texto se mexe ao entrar no Editar.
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
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...extra,
  })!;
}

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('A cabeça da escrita na leitura (ReviewReader, PLANO-EDITAR-NA-LEITURA.md, R3)', () => {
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
        { provide: Cloud, useValue: { ready: Promise.resolve(), config: signal({ api: 'https://api.teste', googleClientId: 'x' }) } },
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
  const etiquetas = () => [...dialog().querySelectorAll<HTMLElement>('app-linha-da-nota .etq')].map((e) => e.dataset['parte']);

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

  function escreve(alvo: HTMLElement, texto: string): void {
    alvo.textContent = texto;
    alvo.dispatchEvent(new Event('input', { bubbles: true }));
  }

  async function salva(): Promise<void> {
    q<HTMLButtonElement>('.foot.escrevendo .pe-salvar')!.click();
    await settle();
  }

  /** O alto da primeira linha do texto (lida ou escrita). */
  function altoDoTexto(): number {
    const linha = q('.text app-rich-text .linha, .texto-no-lugar .ProseMirror > .linha')!;
    return linha.getBoundingClientRect().top;
  }

  it('lendo, a linha quieta: só as etiquetas com algo, e Quem vê na ponta direita', async () => {
    store.add(note('paoforma1', 'Pão', { category: 'Receitas', tags: ['forno'], private: true }));
    await abre('paoforma1');
    // sem pasta e sem capa (a capa só escrevendo): não aparecem
    expect(etiquetas()).toEqual(['grupo', 'tags', 'data', 'quem']);
    expect(q('app-linha-da-nota .etq')!.tagName).toBe('SPAN');
    expect(q('app-linha-da-nota .dir .etq')!.dataset['parte']).toBe('quem');
    expect(q('app-linha-da-nota .dir')!.textContent).toContain('Privada');
    // o leitor de tela ouve o nome de cada uma
    expect(q('app-linha-da-nota .etq[data-parte="grupo"] .sr-only')!.textContent).toContain('Grupo: Receitas');
  });

  it('o Editar não mexe no texto: a linha das etiquetas fica no mesmo lugar e vira botões, com as vazias e a Capa', async () => {
    store.add(note('paoforma1', 'Pão', { category: 'Receitas' }));
    await abre('paoforma1');
    const texto = altoDoTexto();
    const linha = q('app-linha-da-nota')!.getBoundingClientRect().top;
    await editar();
    expect(Math.abs(altoDoTexto() - texto)).withContext('o texto não pula').toBeLessThan(1);
    expect(Math.abs(q('app-linha-da-nota')!.getBoundingClientRect().top - linha)).toBeLessThan(1);
    expect(etiquetas()).toEqual(['grupo', 'assunto', 'tags', 'data', 'capa', 'quem']);
    const pasta = q<HTMLButtonElement>('app-linha-da-nota .etq[data-parte="assunto"]')!;
    expect(pasta.tagName).toBe('BUTTON');
    expect(pasta.classList).toContain('vazia');
    expect(pasta.textContent).toContain('Pôr numa pasta');
    // sem Ouvir e sem Ver só a cartolina (D5)
    expect(q('.vista-btn.ouvir')).toBeNull();
    expect(q('.vistas')).toBeNull();
  });

  it('o nome na fita e o subtítulo se escrevem no lugar; o Enter no nome abre o subtítulo; Salvar grava "nome: subtítulo"', async () => {
    store.add(note('paoforma1', 'Pão'));
    await abre('paoforma1');
    await editar();
    const fita = q('.capa .capa-fita')!;
    expect(fita.getAttribute('contenteditable')).toBe('plaintext-only');
    expect(fita.getAttribute('aria-label')).toBe('Nome da anotação');
    expect(q('.capa .capa-sub')).withContext('sem subtítulo, nada a mais na cabeça').toBeNull();
    escreve(fita, 'Pão de forma');
    fita.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await settle();
    const sub = q('.capa .capa-sub')!;
    expect(sub).not.toBeNull();
    expect(document.activeElement).toBe(sub);
    escreve(sub, 'com fermento natural');
    await salva();
    expect(store.get('paoforma1')!.game.name).toBe('Pão de forma: com fermento natural');
    expect(q('.texto-no-lugar')).withContext('saiu do Editar').toBeNull();
  });

  it('sem mexer no nome, ele fica como estava escrito (mesmo com espaços), e salvar só o texto não passa pelo rascunho', async () => {
    store.add(note('conversa1', 'Conversa 38:   Sufixo de coisa'));
    await abre('conversa1');
    await editar();
    expect(q('.capa .capa-sub')!.textContent).toBe('Sufixo de coisa');
    await salva();
    expect(store.get('conversa1')!.game.name).toBe('Conversa 38:   Sufixo de coisa');
  });

  it('a etiqueta abre a sua parte por cima do texto; o Esc fecha só a parte (o Editar fica) e o foco volta à etiqueta', async () => {
    store.add(note('paoforma1', 'Pão'));
    await abre('paoforma1');
    await editar();
    const texto = altoDoTexto();
    const data = q<HTMLButtonElement>('app-linha-da-nota .etq[data-parte="data"]')!;
    data.click();
    await settle();
    expect(data.getAttribute('aria-expanded')).toBe('true');
    const parte = q('app-linha-da-nota .parte-solta')!;
    expect(parte).not.toBeNull();
    expect(parte.querySelector('#editor-data-leitura')).withContext('os ids da leitura, sem bater com os do editor').not.toBeNull();
    expect(Math.abs(altoDoTexto() - texto)).withContext('a parte não empurra o texto').toBeLessThan(1);
    dialog().dispatchEvent(new Event('cancel', { cancelable: true }));
    await settle();
    expect(q('app-linha-da-nota .parte-solta')).toBeNull();
    expect(q('.texto-no-lugar')).withContext('ainda escrevendo').not.toBeNull();
    expect(asked.length).toBe(0);
    expect(document.activeElement).toBe(q('app-linha-da-nota .etq[data-parte="data"]'));
  });

  it('Quem vê escolhido na parte vale ao salvar', async () => {
    store.add(note('paoforma1', 'Pão', { category: 'Receitas', tags: ['forno'] }));
    await abre('paoforma1');
    await editar();
    expect(q('app-linha-da-nota .etq[data-parte="quem"]')!.textContent).toContain('Pública');
    q<HTMLButtonElement>('app-linha-da-nota .etq[data-parte="quem"]')!.click();
    await settle();
    const privada = [...dialog().querySelectorAll<HTMLInputElement>('.parte-solta input[type="radio"]')].find((r) => r.closest('label')?.textContent?.includes('Privado'))!;
    privada.click();
    await settle();
    expect(q('app-linha-da-nota .etq[data-parte="quem"]')!.textContent).toContain('Privada');
    await salva();
    expect(store.get('paoforma1')!.private).toBeTrue();
  });

  it('o Cancelar com só o nome mudado pergunta antes; não: continua escrevendo', async () => {
    store.add(note('paoforma1', 'Pão'));
    await abre('paoforma1');
    await editar();
    escreve(q('.capa .capa-fita')!, 'Pão doce');
    q<HTMLButtonElement>('.foot.escrevendo .pe-cancelar')!.click();
    await settle();
    expect(asked.length).toBe(1);
    expect(asked[0].options.title).toContain('Descartar');
    asked[0].answer(false);
    await settle();
    expect(q('.texto-no-lugar')).not.toBeNull();
    expect(store.get('paoforma1')!.game.name).toBe('Pão');
  });

  it('o nome apagado não salva: o cursor volta para a fita', async () => {
    store.add(note('paoforma1', 'Pão'));
    await abre('paoforma1');
    await editar();
    const fita = q('.capa .capa-fita')!;
    escreve(fita, '');
    await settle();
    expect(fita.classList).toContain('vazia');
    await salva();
    expect(store.get('paoforma1')!.game.name).toBe('Pão');
    expect(q('.texto-no-lugar')).not.toBeNull();
    expect(document.activeElement).toBe(fita);
  });

  it('a anotação de um grupo compartilhado de outra pessoa mostra o grupo travado, como no editor', async () => {
    store.add(note('nagrupo1', 'No grupo', { category: 'Trabalho' }));
    const shared = TestBed.inject(SharedStore);
    const real = shared.get.bind(shared);
    const eu = { codigo: 'EU000001', nome: 'Eu', foto: null };
    spyOn(shared, 'get').and.callFake((id: string) => (id === 'nagrupo1' ? ({ id, grupo: 'gTrabalho001', papel: 'dono', dono: eu, membros: [], view: store.get('nagrupo1') } as never) : real(id)));
    const groups = TestBed.inject(SharedGroupsStore);
    spyOn(groups, 'names').and.returnValue(new Map([['gTrabalho001', 'Trabalho']]));
    spyOn(groups, 'movesNotesOf').and.returnValue(false);
    await abre('nagrupo1');
    await editar();
    q<HTMLButtonElement>('app-linha-da-nota .etq[data-parte="grupo"]')!.click();
    await settle();
    const parte = q('app-linha-da-nota .parte-solta')!;
    expect(parte.querySelector('.grupo-preso')!.textContent).toContain('só pelo dono dele');
    expect(parte.querySelector('app-group-picker')).toBeNull();
  });
});
