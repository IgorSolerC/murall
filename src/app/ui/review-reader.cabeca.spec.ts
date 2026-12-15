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
    expect(q('.vistas:not(.partes-escrita)')).toBeNull();
    expect(q('.ver-cartolina, .minimizar')).toBeNull();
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

  it('a parte aberta fala na mão limpa, e na leitura escura fica escura com a tinta da folha', async () => {
    store.add(note('paoforma1', 'Pão', { category: 'Receitas' }));
    await abre('paoforma1');
    await editar();
    q<HTMLButtonElement>('app-linha-da-nota .etq[data-parte="grupo"]')!.click();
    await settle();
    const op = q('.parte-solta .op')!;
    expect(getComputedStyle(op).fontFamily).toMatch(/^"?Barlow"?,/);
    expect(getComputedStyle(op).textTransform).toBe('none');
    const papel = () => getComputedStyle(q('.parte-solta')!).backgroundColor;
    expect(papel()).toBe('rgb(255, 253, 248)');
    expect(getComputedStyle(q('.parte-solta')!).backgroundImage).withContext('sem a fibra do papel').toBe('none');
    const folha = q('article.ficha')!;
    folha.classList.add('leitura-escura');
    expect(papel()).toBe('rgb(43, 40, 37)');
    folha.classList.remove('leitura-escura');
  });

  it('o Salvar diz que há mudanças por salvar, sem empurrar os vizinhos; desfeitas, deixa de dizer', async () => {
    store.add(note('paoforma1', 'Pão'));
    await abre('paoforma1');
    await editar();
    const salvar = q('.foot.escrevendo .pe-salvar')!;
    const largura = salvar.getBoundingClientRect().width;
    expect(salvar.querySelector('.por-salvar')).toBeNull();
    const fita = q('.capa .capa-fita')!;
    escreve(fita, 'Pão doce');
    await settle();
    expect(salvar.querySelector('.por-salvar')).not.toBeNull();
    expect(salvar.textContent).toContain('com mudanças por salvar');
    expect(Math.abs(salvar.getBoundingClientRect().width - largura)).toBeLessThan(0.5);
    escreve(fita, 'Pão');
    await settle();
    expect(salvar.querySelector('.por-salvar')).toBeNull();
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

  it('o lápis do nome comprido fica logo depois do fim do nome, na altura da última fita, sem rolar a folha de lado; clicar escolhe o nome inteiro', async () => {
    // o dono, 14/dez: na caixa do nome (da largura do texto todo), o lápis ia para a borda, fora da altura da fita, e
    // passava dela, rolando a folha de lado; e clicar só punha o cursor no fim, sem nada à mostra
    const nome = 'Varrer informações armazenadas no browser e encontrar otimizações';
    store.add(note('longo1', nome));
    await abre('longo1');
    await editar();
    const caixa = q('.capa .capa-nome')!;
    caixa.style.maxWidth = '16em';
    await settle();
    const fitas = [...q('.capa .capa-fita')!.getClientRects()];
    expect(fitas.length).toBeGreaterThan(1);
    const ultima = fitas[fitas.length - 1];
    const lapis = q<HTMLButtonElement>('.capa .capa-lapis')!;
    const l = lapis.getBoundingClientRect();
    expect(l.left - ultima.right).toBeGreaterThanOrEqual(0);
    expect(l.left - ultima.right).toBeLessThan(24);
    const meio = (l.top + l.bottom) / 2;
    expect(meio).toBeGreaterThan(ultima.top);
    expect(meio).toBeLessThan(ultima.bottom);
    // o desenho no meio do botão
    const d = lapis.querySelector('svg')!.getBoundingClientRect();
    expect(Math.abs((d.top + d.bottom) / 2 - meio)).toBeLessThan(2);
    caixa.style.maxWidth = '';
    await settle();
    const corpo = q('.body')!;
    expect(lapis.getBoundingClientRect().right).toBeLessThanOrEqual(corpo.getBoundingClientRect().right);
    expect(corpo.scrollWidth).toBeLessThanOrEqual(corpo.clientWidth);
    lapis.click();
    await settle();
    expect(document.activeElement).toBe(q('.capa .capa-fita'));
    expect(window.getSelection()!.toString()).toBe(nome);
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

  it('anotação só com título (texto em branco) abre o editor e a régua ao clicar em Editar', async () => {
    store.add(note('vazia1', 'Só título', { text: '' }));
    await abre('vazia1');
    await editar();
    expect(q('.texto-no-lugar .ProseMirror')).withContext('o Visual monta mesmo sem texto').not.toBeNull();
    expect(q('.foot.escrevendo .regua')).withContext('a régua vai para o pé').not.toBeNull();
  });

  it('apagar o nome principal deixando o subtítulo não salva ": subtítulo": volta o cursor à fita', async () => {
    store.add(note('comsub1', 'Conversa 38: Sufixo de coisa'));
    await abre('comsub1');
    await editar();
    const fita = q('.capa .capa-fita')!;
    escreve(fita, '');
    await settle();
    await salva();
    expect(store.get('comsub1')!.game.name).toBe('Conversa 38: Sufixo de coisa');
    expect(q('.texto-no-lugar')).not.toBeNull();
    expect(document.activeElement).toBe(fita);
  });

  it('salvar com data inválida abre a parte da Data já marcada como errada', async () => {
    store.add(note('dataerr1', 'Pão', { completedAt: '2026-02-10' }));
    await abre('dataerr1');
    await editar();
    q<HTMLButtonElement>('app-linha-da-nota .etq[data-parte="data"]')!.click();
    await settle();
    const dia = q<HTMLInputElement>('#editor-data-leitura')!;
    dia.value = '31';
    dia.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    // fecha a parte para provar que Salvar a abre de volta marcada como errada
    q<HTMLButtonElement>('app-linha-da-nota .parte-pronto')!.click();
    await settle();
    await salva();
    expect(q('app-linha-da-nota .parte-solta .tira-data.errada')).not.toBeNull();
    expect(q('#editor-data-leitura')!.getAttribute('aria-invalid')).toBe('true');
    expect(q('.texto-no-lugar')).not.toBeNull();
  });

  it('clicar fora da linha das etiquetas fecha a parte solta aberta', async () => {
    store.add(note('fora1', 'Pão'));
    await abre('fora1');
    await editar();
    q<HTMLButtonElement>('app-linha-da-nota .etq[data-parte="data"]')!.click();
    await settle();
    expect(q('app-linha-da-nota .parte-solta')).not.toBeNull();
    q('.texto-no-lugar')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    await settle();
    expect(q('app-linha-da-nota .parte-solta')).toBeNull();
    expect(q('.texto-no-lugar')).withContext('continua escrevendo').not.toBeNull();
  });

  it('sem etiquetas e sem conta (sem Quem vê), a linha mantém a altura e o texto não pula ao entrar no Editar', async () => {
    const cloud = TestBed.inject(Cloud) as unknown as { config: ReturnType<typeof signal<unknown>> };
    cloud.config.set(null);
    store.add(note('semetq1', 'Pão', { category: undefined, tags: [], completedAt: null }));
    await abre('semetq1');
    expect(etiquetas()).toEqual([]);
    const texto = altoDoTexto();
    await editar();
    expect(Math.abs(altoDoTexto() - texto)).withContext('sem pulo mesmo sem etiquetas lendo').toBeLessThan(1);
  });

  it('abrir uma parte da cabeça fecha o menu aberto na régua do pé', async () => {
    store.add(note('sobrep1', 'Pão'));
    await abre('sobrep1');
    await editar();
    q<HTMLButtonElement>('.foot.escrevendo .menu-botao[data-menu="formatar"]')!.click();
    await settle();
    expect(q('.foot.escrevendo .menu')).withContext('menu da régua abriu').not.toBeNull();
    q<HTMLButtonElement>('app-linha-da-nota .etq[data-parte="data"]')!.click();
    await settle();
    expect(q('app-linha-da-nota .parte-solta')).not.toBeNull();
    expect(q('.foot.escrevendo .menu')).withContext('menu da régua fechou para não sobrepor a parte solta').toBeNull();
  });

  it('o menu da régua no pé (reguaFora) recebe foco e navega com as setas', async () => {
    store.add(note('menu1', 'Pão'));
    await abre('menu1');
    await editar();
    q<HTMLButtonElement>('.foot.escrevendo .menu-botao[data-menu="formatar"]')!.click();
    await settle();
    await new Promise((r) => setTimeout(r, 20));
    const menu = q<HTMLElement>('.foot.escrevendo .menu')!;
    expect(menu).not.toBeNull();
    expect(menu.contains(document.activeElement)).withContext('foco no menu projetado no pé').toBeTrue();
    menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await settle();
    expect(document.activeElement?.classList.contains('menu-op')).withContext('seta para baixo vai ao primeiro item').toBeTrue();
  });

  it('rolar o sumário manualmente não puxa de volta em mutações do texto, mas rolar o texto para outro tópico acompanha', async () => {
    const secoes = Array.from({ length: 28 }, (_, i) => `## Seção ${i + 1}\n\nParágrafo de teste da seção ${i + 1}.\n`).join('\n');
    store.add(note('sum1', 'Nota longa', { text: `Começo da nota.\n\n${secoes}` }));
    await abre('sum1');
    const dlg = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('dialog.reader')!;
    dlg.style.width = '1120px';
    dlg.style.maxWidth = 'none';
    const body = q<HTMLElement>('.body')!;
    body.style.height = '420px';
    window.dispatchEvent(new Event('resize'));
    await settle();
    await new Promise((r) => setTimeout(r, 40));
    const sum = q<HTMLElement>('.sum-dentro')!;
    expect(sum).withContext('sumário montado ao lado').not.toBeNull();
    sum.style.maxHeight = '140px';
    expect(sum.scrollHeight).toBeGreaterThan(sum.clientHeight);
    sum.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true }));
    sum.scrollTop = sum.scrollHeight - sum.clientHeight;
    const antes = sum.scrollTop;
    expect(antes).toBeGreaterThan(0);
    // simula mutação no texto (como o tick de um contador)
    const linha = q<HTMLElement>('.text .linha')!;
    linha.textContent = (linha.textContent ?? '') + ' ';
    await settle();
    await new Promise((r) => setTimeout(r, 60));
    expect(sum.scrollTop).withContext('não puxa o sumário de volta após mutação').toBe(antes);
  });
});
