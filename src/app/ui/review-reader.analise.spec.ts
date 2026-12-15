import { SPEECH } from '../core/voz';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Cloud } from '../core/cloud-config';
import { CloudAccount } from '../core/cloud-account';
import { LocalData } from '../core/local-data';
import { Review, sanitizeReview } from '../core/review';
import { ReviewStore } from '../core/review-store';
import { SHARED_AUTO } from '../core/shared-store';
import { Confirm, ConfirmOptions } from './confirm';
import { ReviewReader } from './review-reader';

/**
 * A cabeça da análise escrevendo na leitura (PLANO-TELA-UNICA-EM-TUDO.md, R5 e D3): a fita é o nome da obra, que abre a
 * busca (presa na rejogada); no lugar das palavras da análise, a linha das etiquetas com o Status, a Data (com a palavra
 * do status), as Horas, a Dificuldade, a Capa e Quem vê, cada uma abrindo a sua parte; o trilho é Ficha, Cartolina e Ao
 * lado; o Salvar grava pelo rascunho da análise e abre o que falta.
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

function jogo(id: string, extra: Partial<Review> = {}): Review {
  return sanitizeReview({
    id,
    kind: 'jogos',
    game: { name: 'Hollow Knight', coverUrl: null, source: 'manual', by: 'Team Cherry', year: '2017' },
    scores: { final: 9, historia: 9, diversao: 9, jogabilidade: 9, visual: 9 },
    status: 'finalizado',
    difficulty: 'dificil',
    verdict: 'recomendo',
    hoursPlayed: 30,
    text: 'Um dos melhores.',
    completedAt: '2026-03-14',
    stock: 'azul',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...extra,
  })!;
}

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('A cabeça da análise escrevendo na leitura (ReviewReader, PLANO-TELA-UNICA-EM-TUDO.md, R5)', () => {
  let fixture: ComponentFixture<ReviewReader>;
  let reader: ReviewReader;
  let el: HTMLElement;
  let store: ReviewStore;
  let asked: { options: ConfirmOptions; answer: (yes: boolean) => void }[];
  let edits: string[];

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
    document.body.appendChild(el);
    fixture.detectChanges();
    store = TestBed.inject(ReviewStore);
    edits = [];
    reader.edit.subscribe((id) => edits.push(id));
  });

  afterEach(() => {
    el.querySelectorAll('dialog').forEach((d) => d.open && d.close());
    el.remove();
    localStorage.clear();
  });

  const dialog = () => el.querySelector<HTMLDialogElement>('dialog.reader')!;
  const q = <T extends HTMLElement = HTMLElement>(s: string) => dialog().querySelector<T>(s);
  const etiqueta = (id: string) => q<HTMLButtonElement>(`app-linha-da-nota .etq[data-parte="${id}"]`);
  const etiquetas = () => [...dialog().querySelectorAll<HTMLElement>('app-linha-da-nota .etq')].map((e) => e.dataset['parte']);
  const parte = () => q<HTMLElement>('app-linha-da-nota app-parte-da-nota');
  const trilho = () => [...dialog().querySelectorAll<HTMLElement>('.trilho-escrita .etq-trilho')].map((e) => e.dataset['trilho']);
  const escrevendo = () => !!q('.foot.escrevendo');

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    await Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null)));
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
  async function abreParte(id: string): Promise<HTMLElement> {
    etiqueta(id)!.click();
    await settle();
    return parte()!;
  }
  async function salvar(): Promise<void> {
    q<HTMLButtonElement>('.pe-salvar')!.click();
    for (let i = 0; i < 6; i++) await settle();
  }

  it('o Editar escreve ali mesmo: a fita é a obra, a linha toma o lugar do dia e das horas, e o trilho é Ficha, Cartolina e Ao lado', async () => {
    store.add(jogo('hkni'));
    await abre('hkni');
    expect(q('app-linha-da-nota')).withContext('lendo, as palavras de sempre').toBeNull();
    expect(q('.words .meta:not(.year)')!.textContent).toContain('30');
    await editar();
    expect(escrevendo()).toBeTrue();
    expect(edits).toEqual([]);
    expect(q('.capa .fita-obra')!.textContent!.trim()).toBe('Hollow Knight');
    expect(q('.capa [contenteditable]')).withContext('o nome da obra não se digita').toBeNull();
    expect(etiquetas()).withContext('a Dificuldade são as caveiras do julgamento').toEqual(['status', 'data', 'horas', 'capa']);
    expect(etiqueta('status')!.textContent).toContain('Finalizado');
    expect(etiqueta('horas')!.textContent).toContain('30');
    expect(q('.words app-linha-da-nota')).withContext('no lugar das palavras').not.toBeNull();
    expect(getComputedStyle(q('.words .meta:not(.year)')!).display).toBe('none');
    expect(trilho()).toEqual(['anotacao', 'cartolina', 'ao-lado']);
    expect(q('.trilho-escrita .etq-trilho[data-trilho="anotacao"]')!.textContent).toContain('Ficha');
  });

  it('cada parte abre, muda e salva: o status, as horas, a dificuldade e a data; as notas e o texto ficam', async () => {
    store.add(jogo('hkni'));
    await abre('hkni');
    await editar();
    let p = await abreParte('status');
    [...p.querySelectorAll<HTMLInputElement>('input[type=radio]')].find((i) => i.value === 'platinado')!.click();
    await settle();
    expect(etiqueta('status')!.textContent).toContain('Platinado');
    p = await abreParte('horas');
    const h = p.querySelector<HTMLInputElement>('input')!;
    h.value = '42,5';
    h.dispatchEvent(new Event('input'));
    await settle();
    expect(etiqueta('horas')!.textContent).toContain('42,5');
    // a Dificuldade abre pelas caveiras, embaixo delas (PLANO-ANALISE-TELA.md, D3)
    const caveiras = q<HTMLButtonElement>('app-julgamento-no-lugar .caveiras-btn')!;
    caveiras.click();
    await settle();
    p = parte()!;
    expect(caveiras.getAttribute('aria-expanded')).toBe('true');
    [...p.querySelectorAll<HTMLInputElement>('input[type=radio]')].find((i) => i.value === 'facil')!.click();
    await settle();
    p = await abreParte('data');
    p.querySelector<HTMLButtonElement>('.data-atalho')!.click();
    await settle();
    expect(etiqueta('data')!.getAttribute('aria-label') ?? etiqueta('data')!.textContent).toBeTruthy();
    await salvar();
    expect(escrevendo()).toBeFalse();
    const r = store.get('hkni')!;
    expect(r.status).toBe('platinado');
    expect(r.hoursPlayed).toBe(42.5);
    expect(r.difficulty).toBe('facil');
    expect(r.completedAt).not.toBe('2026-03-14');
    expect(r.scores.final).toBe(9);
    expect(r.text).toBe('Um dos melhores.');
    expect(q('.words .meta:not(.year)')!.textContent).toContain('42,5');
  });

  it('a fita abre a busca da obra num papel solto; o Esc fecha só ela, e a obra escolhida troca a fita', async () => {
    store.add(jogo('hkni'));
    await abre('hkni');
    await editar();
    q<HTMLButtonElement>('.capa .fita-obra')!.click();
    await settle();
    expect(q('.busca-da-obra app-game-search')).not.toBeNull();
    expect(q('.capa .fita-obra')!.getAttribute('aria-expanded')).toBe('true');
    dialog().dispatchEvent(new Event('cancel', { cancelable: true }));
    await settle();
    expect(q('.busca-da-obra')).toBeNull();
    expect(escrevendo()).withContext('o Esc fecha só a busca').toBeTrue();
    expect(asked.length).toBe(0);
    q<HTMLButtonElement>('.capa .capa-lapis')!.click();
    await settle();
    (reader as unknown as { escolheObra(g: Review['game']): void }).escolheObra({ name: 'Silksong', coverUrl: null, source: 'manual' });
    await settle();
    expect(q('.busca-da-obra')).toBeNull();
    expect(q('.capa .fita-obra')!.textContent!.trim()).toBe('Silksong');
    await salvar();
    expect(store.get('hkni')!.game.name).toBe('Silksong');
  });

  it('a busca da obra fica embaixo da fita, no fluxo: nada por cima da linha das etiquetas, e a pergunta é a da fita (o dono, 15/dez)', async () => {
    store.add(jogo('hkni'));
    await abre('hkni');
    await editar();
    q<HTMLButtonElement>('.capa .fita-obra')!.click();
    await settle();
    const busca = q('.busca-da-obra')!;
    expect(getComputedStyle(busca).position).not.toBe('absolute');
    const linha = q('app-linha-da-nota')!;
    expect(busca.getBoundingClientRect().bottom).withContext('a linha das etiquetas desce').toBeLessThanOrEqual(linha.getBoundingClientRect().top + 0.5);
    const fita = q('.capa .fita-obra')!;
    expect(busca.getBoundingClientRect().top - fita.getBoundingClientRect().bottom).withContext('colada à fita (PLANO-ANALISE-TELA.md, D1)').toBeLessThan(16);
    const pergunta = q('.busca-da-obra .pergunta')!;
    expect(pergunta.getBoundingClientRect().width).withContext('só para o leitor de tela').toBeLessThanOrEqual(1);
  });

  it('o texto da análise tem nome e diz o que pede, embaixo das notas (o dono, 15/dez: "nenhum indicador")', async () => {
    store.add(jogo('hkni', { text: '' }));
    await abre('hkni');
    await editar();
    const rotulo = q('.texto-no-lugar .rotulo-analise')!;
    expect(rotulo.textContent!.trim()).toBe('Sua análise');
    expect(rotulo.getBoundingClientRect().top).withContext('depois do boletim').toBeGreaterThan(q('app-boletim-no-lugar')!.getBoundingClientRect().bottom);
    expect(q('.texto-no-lugar .vis-vazia')?.getAttribute('data-placeholder')).toContain('Escreva aqui o que achou');
  });

  it('na rejogada a obra fica presa: sem lápis, e a fita não abre a busca', async () => {
    store.add(jogo('hkni'));
    store.add(jogo('hkn2', { revisitOf: 'hkni', completedAt: '2026-06-01' }));
    await abre('hkn2');
    await editar();
    expect(q('.capa .capa-lapis')).toBeNull();
    expect(q('.capa .fita-obra')!.getAttribute('aria-disabled')).toBe('true');
    q<HTMLButtonElement>('.capa .fita-obra')!.click();
    await settle();
    expect(q('.busca-da-obra')).toBeNull();
  });

  it('as horas erradas não salvam: o Salvar abre a parte delas, com o erro, e nada se grava', async () => {
    store.add(jogo('hkni'));
    await abre('hkni');
    await editar();
    const p = await abreParte('horas');
    const h = p.querySelector<HTMLInputElement>('input')!;
    h.value = 'muitas';
    h.dispatchEvent(new Event('input'));
    await settle();
    (reader as unknown as { fechaParte(): void }).fechaParte();
    await settle();
    expect(etiqueta('horas')!.classList.contains('errada') || !!etiqueta('horas')!.closest('.errada') || etiqueta('horas')!.getAttribute('aria-invalid') === 'true').toBeTrue();
    await salvar();
    expect(escrevendo()).toBeTrue();
    expect(parte()!.querySelector('.field-error')!.textContent).toContain('números');
    expect(store.get('hkni')!.hoursPlayed).toBe(30);
  });

  it('com o status mudado, o Esc pergunta antes de descartar; descartado, nada muda', async () => {
    store.add(jogo('hkni'));
    await abre('hkni');
    await editar();
    const p = await abreParte('status');
    [...p.querySelectorAll<HTMLInputElement>('input[type=radio]')].find((i) => i.value === 'incompleto')!.click();
    await settle();
    dialog().dispatchEvent(new Event('cancel', { cancelable: true }));
    await settle();
    dialog().dispatchEvent(new Event('cancel', { cancelable: true }));
    await settle();
    expect(asked.length).toBe(1);
    asked[0].answer(true);
    for (let i = 0; i < 4; i++) await settle();
    expect(escrevendo()).toBeFalse();
    expect(store.get('hkni')!.status).toBe('finalizado');
  });

  // ===== R6: o julgamento no lugar (D4) =====
  const julgamento = () => q<HTMLElement>('app-julgamento-no-lugar');
  const nota = (k: string) => q<HTMLElement>(`app-boletim-no-lugar [data-nota="${k}"]`)!;
  const daNota = async (k: string, n: number) => {
    nota(k).querySelector<HTMLInputElement>(`input[type=radio][value="${n}"]`)!.click();
    await settle();
  };
  const etiquetaDaNota = () => julgamento()!.querySelector('app-judge-label')!.textContent!.replace(/\s+/g, ' ');

  it('escrevendo, o boletim vira as notas na ordem dele, e a etiqueta do julgamento mostra a média ao vivo; o Salvar as grava', async () => {
    store.add(jogo('hkni'));
    await abre('hkni');
    await editar();
    expect(q('app-boletim:not(.card)')).withContext('o boletim de ler sai').toBeNull();
    const ordem = [...dialog().querySelectorAll<HTMLElement>('app-boletim-no-lugar app-score-picker')].map((e) => e.dataset['nota']);
    expect(ordem).toEqual(['historia', 'diversao', 'jogabilidade', 'visual']);
    expect(etiquetaDaNota()).toContain('9');
    await daNota('diversao', 5);
    expect(etiquetaDaNota()).not.toContain('9,0');
    const media = etiquetaDaNota();
    await salvar();
    expect(escrevendo()).toBeFalse();
    const r = store.get('hkni')!;
    expect(r.scores['diversao']).toBe(5);
    expect(r.scores.final).toBeLessThan(9);
    expect(q('.judgement app-judge-label')!.textContent!.replace(/\s+/g, ' ')).toBe(media.replace(/\s+/g, ' '));
  });

  it('o "Não tem" tira a categoria da média e vai para a ficha; com todas fora, o Salvar diz o que falta', async () => {
    store.add(jogo('hkni'));
    await abre('hkni');
    await editar();
    const peso = nota('historia').querySelector<HTMLSelectElement>('select')!;
    peso.value = 'nao-tem';
    peso.dispatchEvent(new Event('change'));
    await settle();
    expect(nota('historia').classList).toContain('off');
    for (const k of ['diversao', 'jogabilidade', 'visual']) {
      const w = nota(k).querySelector<HTMLSelectElement>('select')!;
      w.value = 'nao-tem';
      w.dispatchEvent(new Event('change'));
    }
    await settle();
    await salvar();
    expect(escrevendo()).toBeTrue();
    expect(q('app-boletim-no-lugar .field-error')!.textContent).toContain('Não tem');
    expect(store.get('hkni')!.weights).toEqual({});
  });

  it('a nota que falta acende a linha dela, o cursor vai para ela, e nada se grava', async () => {
    store.add(jogo('hkni'));
    await abre('hkni');
    await editar();
    (reader as unknown as { analise: { setScore(k: string, v: number | null): void } }).analise.setScore('visual', null);
    await settle();
    await salvar();
    expect(escrevendo()).toBeTrue();
    expect(nota('visual').classList).toContain('falta');
    expect(nota('historia').classList).not.toContain('falta');
    expect(nota('visual').contains(document.activeElement)).withContext('o cursor na nota que falta').toBeTrue();
    expect(q('app-boletim-no-lugar .field-error')!.textContent).toContain('cada categoria');
    expect(store.get('hkni')!.scores['visual']).toBe(9);
  });

  it('a etiqueta do julgamento abre a nota final e o veredito: a nota na mão começa na média, vale no lugar dela, e o Esc fecha só a parte', async () => {
    store.add(jogo('hkni'));
    await abre('hkni');
    await editar();
    julgamento()!.querySelector<HTMLButtonElement>('.nota-btn')!.click();
    await settle();
    const p = julgamento()!.querySelector<HTMLElement>('.parte-nota')!;
    expect(p.textContent).toContain('A média das notas: 9');
    [...p.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.includes('Dar a nota final na mão'))!.click();
    await settle();
    const campo = julgamento()!.querySelector<HTMLInputElement>('#leitura-nota-final-leitura')!;
    expect(campo.value).toBe('9');
    campo.value = '10,5';
    campo.dispatchEvent(new Event('input'));
    await settle();
    expect(etiquetaDaNota()).toContain('10,5');
    [...julgamento()!.querySelectorAll<HTMLInputElement>('app-verdict-picker input[type=radio]')].find((i) => i.value === 'masterpiece')!.click();
    await settle();
    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    campo.dispatchEvent(esc);
    await settle();
    expect(esc.defaultPrevented).toBeTrue();
    expect(julgamento()!.querySelector('.parte-nota')).toBeNull();
    expect(escrevendo()).toBeTrue();
    expect(document.activeElement).toBe(julgamento()!.querySelector('.nota-btn'));
    await salvar();
    const r = store.get('hkni')!;
    expect(r.finalOverride).toBe(10.5);
    expect(r.scores.final).toBe(10.5);
    expect(r.verdict).toBe('masterpiece');
  });

  it('a nota na mão errada não salva: a parte dela abre, com o erro', async () => {
    store.add(jogo('hkni'));
    await abre('hkni');
    await editar();
    const a = (reader as unknown as { analise: { setOverride(on: boolean): void; overrideText: { set(v: string): void } } }).analise;
    a.setOverride(true);
    a.overrideText.set('15');
    await settle();
    await salvar();
    expect(escrevendo()).toBeTrue();
    expect(julgamento()!.querySelector('.parte-nota .field-error')!.textContent).toContain('0 a 11');
    expect(julgamento()!.querySelector('.nota-btn')!.classList).toContain('errada');
    expect(store.get('hkni')!.finalOverride).toBeUndefined();
  });

  it('os bônus ficam onde estão, e o "Bônus" abre o seletor deles; as caveiras abrem a Dificuldade', async () => {
    store.add(jogo('hkni'));
    await abre('hkni');
    await editar();
    julgamento()!.querySelector<HTMLButtonElement>('.bonus-btn')!.click();
    await settle();
    expect(julgamento()!.querySelector('.parte-bonus app-bonus-picker')).not.toBeNull();
    julgamento()!.querySelector<HTMLButtonElement>('.parte-bonus .parte-pronto')!.click();
    await settle();
    expect(julgamento()!.querySelector('.parte-bonus')).toBeNull();
    julgamento()!.querySelector<HTMLButtonElement>('.caveiras-btn')!.click();
    await settle();
    expect(parte()!.querySelector('app-difficulty-picker')).not.toBeNull();
  });

  it('as caveiras são a etiqueta da Dificuldade (PLANO-ANALISE-TELA.md, D3): a parte abre embaixo delas, fecha no segundo toque, e o Pronto devolve o foco a elas', async () => {
    store.add(jogo('hkni'));
    await abre('hkni');
    await editar();
    expect(etiqueta('dificuldade')).withContext('não está na linha').toBeNull();
    const caveiras = julgamento()!.querySelector<HTMLButtonElement>('.caveiras-btn')!;
    expect(caveiras.getAttribute('aria-expanded')).toBe('false');
    caveiras.click();
    await settle();
    const solta = q<HTMLElement>('app-linha-da-nota .parte-solta')!;
    expect(solta.getAttribute('aria-label')).withContext('o nome da parte').toBeTruthy();
    expect(solta.getBoundingClientRect().top).withContext('embaixo das caveiras').toBeGreaterThanOrEqual(caveiras.getBoundingClientRect().bottom - 0.5);
    // o segundo toque: o pointerdown fora da linha não a fecha antes do clique (senão o clique a abriria de novo)
    caveiras.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    caveiras.click();
    await settle();
    expect(parte()).withContext('fechou').toBeNull();
    caveiras.click();
    await settle();
    q<HTMLButtonElement>('app-linha-da-nota .parte-pronto')!.click();
    await settle();
    expect(parte()).toBeNull();
    expect(document.activeElement).withContext('o foco de volta nas caveiras').toBe(caveiras);
  });

  it('a capa da escrita abre a parte da Capa, embaixo da etiqueta dela (PLANO-ANALISE-TELA.md, D4)', async () => {
    store.add(jogo('hkni'));
    await abre('hkni');
    await editar();
    const capa = q<HTMLButtonElement>('.cover .capa-btn')!;
    expect(capa.getAttribute('aria-label')).toBe('Pôr capa');
    capa.click();
    await settle();
    expect(capa.getAttribute('aria-expanded')).toBe('true');
    expect(etiqueta('capa')!.getAttribute('aria-expanded')).toBe('true');
    expect(parte()).not.toBeNull();
    capa.click();
    await settle();
    expect(parte()).toBeNull();
    // aberta pela capa, o Pronto devolve o foco a ela (não à etiqueta, mais embaixo)
    capa.click();
    await settle();
    q<HTMLButtonElement>('.parte-pronto')!.click();
    await settle();
    await new Promise((r) => requestAnimationFrame(r));
    expect(document.activeElement).toBe(capa);
  });

  it('os adesivos e o Bônus num fluxo só (PLANO-ANALISE-TELA.md, D5): a lista some como caixa, e o botão vem depois do último', async () => {
    store.add(jogo('hkni', { bonuses: [{ id: 'trilha-sonora', label: 'Trilha sonora incrível', kind: 'favor' }] }));
    await abre('hkni');
    await editar();
    const ul = julgamento()!.querySelector<HTMLElement>('ul.bonus')!;
    expect(getComputedStyle(ul).display).toBe('contents');
    expect(ul.getAttribute('role')).toBe('list');
    const ultimo = ul.querySelector('li:last-child')!.getBoundingClientRect();
    const botao = julgamento()!.querySelector('.bonus-btn')!.getBoundingClientRect();
    // na mesma fileira, logo depois
    expect(Math.abs(botao.top + botao.height / 2 - (ultimo.top + ultimo.height / 2))).toBeLessThan(8);
    expect(botao.left - ultimo.right).toBeLessThan(16);
  });

  it('a cabeça no desenho do dono (PLANO-ANALISE-TELA.md, D9): a linha em cima, a capa com o boletim ao lado, quem fez embaixo da capa com o canhoto à direita, e os bônus na largura toda', async () => {
    store.add(jogo('hkni', { bonuses: [{ id: 'trilha-sonora', label: 'Trilha sonora incrível', kind: 'favor' }] }));
    await abre('hkni');
    await editar();
    const r = (s: string) => q(s)!.getBoundingClientRect();
    const linha = r('app-linha-da-nota');
    const capa = r('.top > .cover');
    const boletim = r('app-boletim-no-lugar');
    const by = r('.words > .by');
    const canhoto = r('app-julgamento-no-lugar .cabeca-julgamento');
    const bonus = r('app-julgamento-no-lugar .bonus-linha');
    // a linha das etiquetas logo embaixo da fita, antes da capa, na largura da cabeça
    expect(linha.bottom).toBeLessThanOrEqual(capa.top + 1);
    expect(Math.abs(linha.left - r('.top').left)).toBeLessThanOrEqual(1);
    // quem fez embaixo da capa, com o canhoto à direita dele
    expect(by.top).toBeGreaterThanOrEqual(capa.bottom - 1);
    expect(canhoto.left).toBeGreaterThan(by.left);
    // os bônus embaixo de tudo, começando na beirada da capa
    expect(bonus.top).toBeGreaterThanOrEqual(canhoto.bottom - 1);
    expect(Math.abs(bonus.left - r('.top').left)).toBeLessThanOrEqual(1);
    if (innerWidth > 600) {
      // o boletim ao lado da capa, no alto dela
      expect(boletim.left).toBeGreaterThanOrEqual(capa.right);
      expect(Math.abs(boletim.top - capa.top)).toBeLessThan(8);
      expect(canhoto.top).toBeGreaterThanOrEqual(boletim.bottom - 1);
    } else {
      // no celular, o boletim embaixo dos bônus, na largura toda
      expect(boletim.top).toBeGreaterThanOrEqual(bonus.bottom - 1);
    }
  });

  it('lendo, a capa não é botão', async () => {
    store.add(jogo('hkni'));
    await abre('hkni');
    expect(q('.cover .capa-btn')).toBeNull();
  });

  it('só a nota mudada também pergunta antes de descartar', async () => {
    store.add(jogo('hkni'));
    await abre('hkni');
    await editar();
    await daNota('historia', 3);
    dialog().dispatchEvent(new Event('cancel', { cancelable: true }));
    await settle();
    expect(asked.length).toBe(1);
    asked[0].answer(true);
    for (let i = 0; i < 4; i++) await settle();
    expect(store.get('hkni')!.scores['historia']).toBe(9);
  });

  // ===== R7: o texto, o trilho e o pé da análise (D6, D7) =====
  const removes: string[] = [];
  const mais = async () => {
    q<HTMLButtonElement>('.foot.escrevendo app-more-menu button')!.click();
    await settle();
    return [...dialog().querySelectorAll<HTMLElement>('.foot.escrevendo app-more-menu [role="menuitem"]')];
  };

  it('o Mais da análise escrevendo tem só o "Remover do mural", que pergunta como na leitura (review-editor.remove)', async () => {
    store.add(jogo('hkni'));
    await abre('hkni');
    reader.remove.subscribe((id) => removes.push(id));
    await editar();
    const itens = await mais();
    expect(itens.map((i) => i.textContent!.replace(/\s+/g, ' ').trim())).toEqual(['Remover do mural']);
    itens[0].click();
    await settle();
    expect(removes).toEqual(['hkni']);
    removes.length = 0;
  });

  it('o Ctrl+S salva a análise com o que acabou de ser escrito, e volta a ler (review-editor.save-key)', async () => {
    store.add(jogo('hkni'));
    await abre('hkni');
    await editar();
    await daNota('visual', 6);
    const pm = q<HTMLElement>('.texto-no-lugar .ProseMirror')!;
    pm.focus();
    const e = new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true, cancelable: true });
    pm.dispatchEvent(e);
    for (let i = 0; i < 6; i++) await settle();
    expect(e.defaultPrevented).toBeTrue();
    expect(escrevendo()).toBeFalse();
    expect(store.get('hkni')!.scores['visual']).toBe(6);
  });

  it('a cartolina da análise se muda na folha ao lado e salva com ela', async () => {
    store.add(jogo('hkni'));
    await abre('hkni');
    await editar();
    q<HTMLButtonElement>('.trilho-escrita .etq-trilho[data-trilho="cartolina"]')!.click();
    await settle();
    let folha: HTMLElement | null = null;
    for (let i = 0; i < 60 && !(folha = q<HTMLElement>('aside.escrita-lado'))?.querySelector('app-card-kit'); i++) {
      await wait(50);
      fixture.detectChanges();
    }
    await settle();
    expect(folha!.querySelector('app-review-card')).withContext('a prévia da ficha').not.toBeNull();
    const papel = [...folha!.querySelectorAll<HTMLButtonElement>('app-card-kit button')].find((b) => /papel/i.test(b.textContent ?? ''))!;
    papel.click();
    await settle();
    const opcoes = [...folha!.querySelectorAll<HTMLInputElement>('app-card-kit input[type="radio"]')];
    opcoes[opcoes.length - 1].click();
    await settle();
    await salvar();
    expect(escrevendo()).toBeFalse();
    const r = store.get('hkni')!;
    expect(r.paper).withContext('o papel gravado').toBeDefined();
    expect(r.scores.final).toBe(9);
  });

  // ===== R8: criar a análise (D5) =====
  type Leitor = {
    criarAnalise(o: { kind?: Review['kind']; draft?: unknown; wish?: unknown; revisitOf?: Review }): void;
    analise: { setScore(k: string, v: number | null): void; status: { set(v: string): void } };
    nota: { setDateParts(iso: string): void };
    escolheObra(g: Review['game']): void;
  };
  const leitor = () => reader as unknown as Leitor;
  const savedEv: { id: string; isNew: boolean; swap?: unknown }[] = [];
  const pronta = async (todas = 9) => {
    const a = leitor().analise;
    a.status.set('finalizado');
    for (const k of ['historia', 'diversao', 'jogabilidade', 'visual']) a.setScore(k, todas);
    await settle();
  };
  async function cria(o: Parameters<Leitor['criarAnalise']>[0]): Promise<void> {
    reader.saved.subscribe((e) => savedEv.push(e as never));
    leitor().criarAnalise(o);
    await settle();
    for (let i = 0; i < 40 && !q('.texto-no-lugar .ProseMirror'); i++) await wait(50);
    await settle();
  }
  const pede = (o: object) => ({ id: 'pend01', kind: 'jogos', game: { name: 'Celeste', coverUrl: null, source: 'manual' }, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', ...o });

  it('a nova de um mural nasce escrevendo, com a busca da obra aberta; escolhida a obra e dadas as notas, o Pregar a põe no mural e a leitura fecha', async () => {
    savedEv.length = 0;
    await cria({ kind: 'jogos' });
    expect(escrevendo()).toBeTrue();
    expect(q('.busca-da-obra app-game-search')).withContext('a busca já aberta').not.toBeNull();
    expect(q('.capa .fita-obra')!.textContent).toContain('Qual');
    expect(q('.pe-salvar')!.textContent).toContain('Pregar');
    expect(q('.pe-depois')).withContext('o Salvar pra depois').not.toBeNull();
    leitor().escolheObra({ name: 'Celeste', coverUrl: null, source: 'manual' });
    await pronta(8);
    const antes = store.reviews().length;
    await salvar();
    expect(store.reviews().length).toBe(antes + 1);
    const nova = store.reviews().find((r) => r.game.name === 'Celeste')!;
    expect(nova.kind).toBe('jogos');
    expect(nova.scores.final).toBe(8);
    expect(nova.private).toBeFalsy();
    expect(savedEv.at(-1)).toEqual(jasmine.objectContaining({ id: nova.id, isNew: true }));
    expect(dialog().open).toBeFalse();
  });

  it('sem obra, o Pregar abre a busca dela, e nada se grava', async () => {
    await cria({ kind: 'jogos' });
    dialog().dispatchEvent(new Event('cancel', { cancelable: true }));
    await settle();
    expect(q('.busca-da-obra')).toBeNull();
    const antes = store.reviews().length;
    await salvar();
    expect(q('.busca-da-obra app-game-search')).not.toBeNull();
    expect(store.reviews().length).toBe(antes);
  });

  it('o pendente vira a análise com o mesmo id: a obra dele na fita, e ele sai da fila ao pregar', async () => {
    store.saveDraft(pede({}) as never);
    await cria({ draft: store.getDraft('pend01') });
    expect(q('.busca-da-obra')).toBeNull();
    expect(q('.capa .fita-obra')!.textContent!.trim()).toBe('Celeste');
    await pronta();
    await salvar();
    expect(store.get('pend01')!.game.name).toBe('Celeste');
    expect(store.getDraft('pend01')).toBeUndefined();
  });

  it('o desejo cancelado fica na wishlist; o "Tirar da wishlist" do Mais pergunta e o tira', async () => {
    store.saveWish(pede({ id: 'desejo01' }) as never);
    const tirados: string[] = [];
    reader.wishRemoved.subscribe((id) => tirados.push(id));
    await cria({ wish: store.getWish('desejo01') });
    q<HTMLButtonElement>('.pe-cancelar')!.click();
    for (let i = 0; i < 3; i++) await settle();
    expect(dialog().open).toBeFalse();
    expect(store.getWish('desejo01')).toBeDefined();
    expect(store.get('desejo01')).toBeUndefined();
    await cria({ wish: store.getWish('desejo01') });
    const itens = await mais();
    expect(itens.map((i) => i.textContent!.trim())).toEqual(['Tirar da wishlist']);
    itens[0].click();
    await settle();
    expect(asked.at(-1)!.options.text).toContain('Celeste');
    asked.at(-1)!.answer(true);
    for (let i = 0; i < 3; i++) await settle();
    expect(tirados).toEqual(['desejo01']);
    expect(dialog().open).toBeFalse();
  });

  it('o Salvar pra depois guarda só a obra na fila (com o escrito, pergunta antes) e a leitura fecha', async () => {
    const guardadas: { id: string; isNew: boolean }[] = [];
    reader.drafted.subscribe((e) => guardadas.push(e));
    await cria({ kind: 'filmes' });
    leitor().escolheObra({ name: 'Paprika', coverUrl: null, source: 'manual' });
    await settle();
    leitor().analise.setScore('roteiro', 7);
    await settle();
    q<HTMLButtonElement>('.pe-depois')!.click();
    await settle();
    expect(asked.length).toBe(1);
    expect(asked[0].options.text).toContain('se perdem');
    asked[0].answer(true);
    for (let i = 0; i < 3; i++) await settle();
    expect(guardadas.length).toBe(1);
    const d = store.getDraft(guardadas[0].id)!;
    expect(d.game.name).toBe('Paprika');
    expect(d.kind).toBe('filmes');
    expect(store.get(guardadas[0].id)).toBeUndefined();
    expect(dialog().open).toBeFalse();
  });

  it('a rejogada nasce com a obra presa e a cartolina da original; o Mais usa as notas dela; Cancelar volta a ler a original', async () => {
    store.add(jogo('hkni', { stock: 'verde' }));
    await abre('hkni');
    await cria({ revisitOf: store.get('hkni')! });
    expect(q('.capa .fita-obra')!.getAttribute('aria-disabled')).toBe('true');
    expect(q('.pe-depois')).withContext('a rejogada não vai pra depois').toBeNull();
    const itens = await mais();
    expect(itens.map((i) => i.textContent!.trim())).toEqual(['Usar as notas da original']);
    itens[0].click();
    await settle();
    expect(etiquetaDaNota()).toContain('9');
    q<HTMLButtonElement>('.pe-cancelar')!.click();
    for (let i = 0; i < 3; i++) await settle();
    if (asked.length) {
      asked.at(-1)!.answer(true);
      for (let i = 0; i < 3; i++) await settle();
    }
    expect(escrevendo()).toBeFalse();
    expect(dialog().open).toBeTrue();
    expect(q('.capa')!.textContent).toContain('Hollow Knight');
    expect(store.reviews().filter((r) => r.revisitOf === 'hkni').length).toBe(0);
  });

  it('a rejogada pregada fica ligada à original, com a cartolina dela; mais antiga que ela, troca as duas', async () => {
    store.add(jogo('hkni', { stock: 'verde' }));
    await abre('hkni');
    savedEv.length = 0;
    await cria({ revisitOf: store.get('hkni')! });
    await pronta(6);
    leitor().nota.setDateParts('2025-01-10');
    await settle();
    await salvar();
    const ultimo = savedEv.at(-1)!;
    expect(ultimo.isNew).toBeTrue();
    expect(ultimo.swap).withContext('a mais antiga vira a original').toBeDefined();
    const nova = store.get(ultimo.id)!;
    expect(nova.stock).toBe('verde');
    expect(store.reviews().some((r) => r.revisitOf === nova.id || r.revisitOf === 'hkni' || nova.revisitOf === 'hkni')).toBeTrue();
  });

  // ===== R13: os casos do editor de sempre que a leitura ainda não provava (PLANO-TELA-UNICA-EM-TUDO.cobertura.md) =====
  type Escrita = {
    nota: { setDateParts(d: string): void; dateYear: { set(v: string): void }; dateProblem(): string; stepYear(d: number): void; noteCategory(): string | null };
    analise: { setOverride(on: boolean): void; overrideText: { set(v: string): void } };
  };
  const escrita = () => reader as unknown as Escrita;

  it('todas as categorias como "Não tem": sem a nota na mão não salva; com ela, salva', async () => {
    store.add(jogo('hkni'));
    await abre('hkni');
    await editar();
    for (const k of ['historia', 'diversao', 'jogabilidade', 'visual']) {
      const w = nota(k).querySelector<HTMLSelectElement>('select')!;
      w.value = 'nao-tem';
      w.dispatchEvent(new Event('change'));
    }
    await settle();
    await salvar();
    expect(escrevendo()).withContext('sem a nota na mão').toBeTrue();
    escrita().analise.setOverride(true);
    escrita().analise.overrideText.set('7,5');
    await settle();
    await salvar();
    expect(escrevendo()).toBeFalse();
    expect(store.get('hkni')!.scores.final).toBe(7.5);
    expect(store.get('hkni')!.finalOverride).toBe(7.5);
  });

  it('a data da análise vai só até hoje (a anotação pode ir ao futuro)', async () => {
    store.add(jogo('hkni'));
    await abre('hkni');
    await editar();
    const ano = Number(new Date().toISOString().slice(0, 4));
    escrita().nota.setDateParts(`${ano}`);
    escrita().nota.stepYear(1);
    await settle();
    expect(escrita().nota.dateProblem()).withContext('a seta do ano para em hoje').toBe('');
    escrita().nota.dateYear.set(String(ano + 1));
    await settle();
    expect(escrita().nota.dateProblem()).toContain('O ano vai de');
    await salvar();
    expect(escrevendo()).toBeTrue();
    expect(store.get('hkni')!.completedAt).toBe('2026-03-14');
  });

  it('a anotação nova pelo link de dentro de uma análise nasce sem grupo, como o mural manda', async () => {
    store.add(jogo('hkni'));
    await abre('hkni');
    reader.criarDoLink('Nota do jogo', 'hkni');
    await settle();
    for (let i = 0; i < 40 && !q('.texto-no-lugar .ProseMirror'); i++) await wait(50);
    await settle();
    expect(escrevendo()).toBeTrue();
    expect(escrita().nota.noteCategory()).toBeNull();
  });
});
