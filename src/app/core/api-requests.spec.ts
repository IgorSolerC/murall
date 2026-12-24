import { NoteFolders } from './note-folders';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StudyStore } from './study-store';
import { ApiMirror, aparenciaV1 } from './api-mirror';
import { CATALOGO_APARENCIA } from '../../../contrato/api-v1/aparencia';
import { DAMAGES, DAMAGE_LABEL, DECORS, DECOR_LABEL, LOOK_STEP_LABEL, PAPERS, PAPER_LABEL, PATTERNS, PATTERN_INK_LABEL, PATTERN_LABEL, SCRIBBLES, SCRIBBLE_INK_LABEL, SCRIBBLE_LABEL, STAINS, STAIN_LABEL } from './paper';
import { STOCKS, STOCK_LABEL } from './review';
import {
  APPLIED_KEY,
  ApiRequests,
  IDLE_MS,
  SiteRequest,
  appliedWords,
  applyNoteRequest,
  fieldChanges,
  fits,
  requestWords,
  textDiff,
  undoable,
  waitingWords,
  type ApplyContext,
} from './api-requests';
import type { NotaV1 } from '../../../contrato/api-v1/notas';
import { TEXTO_DA_FICHA_MAX } from '../../../contrato/api-v1/murais';
import { TEXTO_MAX } from '../../../contrato/api-v1/operacoes';
import { CloudAccount, CloudError } from './cloud-account';
import { LocalData } from './local-data';
import { Review, TEXT_MAX, sanitizeReview } from './review';
import { ReviewStore } from './review-store';
import { ApiReach } from './api-reach';
import { BoardPerson, BoardTeam } from './board-people';
import { SpendingStore } from './spending-store';
import { deleteDatabase } from './erase-save';
import { BOARDS_DB } from './free-board-store';
import { boardIdFor } from './kanban';
import { KanbanStore } from './kanban-store';

/**
 * Os pedidos da API das AIs pelo lado do site (core/api-requests.ts): cada operação aplicada pelas
 * lojas, como a tela faria; e o serviço que pega, guarda o que aplicou e só conclui depois de
 * sincronizar, sem aplicar duas vezes.
 */

const note = (id: string, title: string, extra: Record<string, unknown> = {}): Review => ({
  ...sanitizeReview({
    kind: 'anotacoes',
    game: { name: title },
    completedAt: '2026-10-01',
    createdAt: '2026-10-01T10:00:00.000Z',
    updatedAt: '2026-10-02T10:00:00.000Z',
    ...extra,
  })!,
  id,
});

const NOW = '2026-10-27T15:00:00.000Z';

describe('os pedidos da API: aplicar nas Anotações', () => {
  let store: ReviewStore;
  let ctx: ApplyContext;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    store = TestBed.inject(ReviewStore);
    store.add(note('r0001', 'Reunião', { category: 'Trabalho', subject: 'Time', tags: ['Urgente'], text: 'Pauta\n- [ ] Ligar\n- [ ] Mandar ata' }));
    store.add(note('r0002', 'Compras', { text: 'Ver [[Reunião]]' }));
    // a pasta pedida pelo mesmo caminho do ApiRequests (NoteFolders.forRequest), não uma cópia
    ctx = { now: NOW, today: '2026-10-27', stamps: new Map(), v1: (r) => TestBed.inject(ApiMirror).notaOf(r), folder: (c, p) => TestBed.inject(NoteFolders).forRequest(c, p) };
  });
  afterEach(() => localStorage.clear());

  const apply = (op: string, alvo: string, dados: unknown = {}) => applyNoteRequest(store, { op, alvo, dados }, ctx);

  it('a pasta pedida: o caminho no grupo da nota, com as que faltam criadas (sem caixa nem acento), ou o id', () => {
    const out = apply('nota.criar', 'rnovaid0000000001', { titulo: 'Atas', grupo: 'trabalho', pasta: 'Reunioes / Semanais' });
    expect(out.estado).toBe('aplicado');
    const folders = TestBed.inject(NoteFolders);
    const n = store.get('rnovaid0000000001')!;
    expect(folders.tree().path(folders.of(n)).map((f) => f.name)).toEqual(['Reunioes', 'Semanais']);
    expect((out.resultado as { nota: NotaV1 }).nota.pasta).toEqual({ id: folders.of(n), caminho: ['Reunioes', 'Semanais'] });
    // a mesma, de outro jeito de escrever: não repete
    apply('nota.criar', 'rnovaid0000000002', { titulo: 'Outra', grupo: 'Trabalho', pasta: 'reuniões›semanais' });
    expect(folders.tree().kids('trabalho', null).length).toBe(1);
    expect(folders.of(store.get('rnovaid0000000002')!)).toBe(folders.of(n));
    // pelo id; e null tira da pasta
    const top = folders.tree().kids('trabalho', null)[0].id;
    const r = store.get('r0001')!;
    expect(apply('nota.editar', 'r0001', { versao: r.updatedAt, pasta: top }).estado).toBe('aplicado');
    expect(folders.of(store.get('r0001')!)).toBe(top);
    expect(apply('nota.editar', 'r0001', { versao: store.get('r0001')!.updatedAt, pasta: null }).estado).toBe('aplicado');
    expect(folders.of(store.get('r0001')!)).toBeNull();
  });

  it('a pasta pedida pelo id de outro grupo não vira nome: a nota fica na raiz, com o aviso', () => {
    const folders = TestBed.inject(NoteFolders);
    const estudos = folders.create('Estudos', null, 'Programação')!;
    const out = apply('nota.criar', 'rnovaid0000000003', { titulo: 'Atas', grupo: 'Trabalho', pasta: estudos.id });
    expect(out.estado).toBe('aplicado');
    expect(folders.of(store.get('rnovaid0000000003')!)).toBeNull();
    expect((out.resultado as { aviso?: string }).aviso).toContain('é de outro grupo');
    // e nenhuma pasta com o nome do id
    expect(folders.tree().kids('trabalho', null).map((f) => f.name)).not.toContain(jasmine.stringMatching(/^p/i));
    expect(folders.tree().kids('trabalho', null).length).toBe(0);
    // no editar, o mesmo
    const r = store.get('r0001')!;
    const e = apply('nota.editar', 'r0001', { versao: r.updatedAt, pasta: estudos.id });
    expect(folders.of(store.get('r0001')!)).toBeNull();
    expect((e.resultado as { aviso?: string }).aviso).toContain('é de outro grupo');
    // a desfeita do grupo vale pela viva
    const dentro = folders.create('Estudos', estudos.id, 'Funcional')!;
    folders.dissolve(dentro.id);
    apply('nota.criar', 'rnovaid0000000004', { titulo: 'Mônadas', grupo: 'Estudos', pasta: dentro.id });
    expect(folders.of(store.get('rnovaid0000000004')!)).toBe(estudos.id);
  });

  it('o criar que não passa nas conferências não deixa pastas criadas', () => {
    const folders = TestBed.inject(NoteFolders);
    const before = folders.tree().all.length;
    const out = apply('nota.criar', 'id inválido!', { titulo: 'Atas', grupo: 'Trabalho', pasta: 'Reuniões/Semanais' });
    expect(out.estado).toBe('falhou');
    expect(folders.tree().all.length).toBe(before);
  });

  it('a prévia do pedido mostra a pasta pedida pelo id com o caminho de verdade', () => {
    const folders = TestBed.inject(NoteFolders);
    const top = folders.create('Trabalho', null, 'Reuniões')!;
    const sub = folders.create('Trabalho', top.id, 'Semanais')!;
    const requests = TestBed.inject(ApiRequests);
    const criar = requests.preview({ op: 'nota.criar', alvo: 'rnovaid0000000005', dados: { titulo: 'Ata', grupo: 'Trabalho', pasta: sub.id } });
    expect(criar.after!.pasta).toEqual({ id: sub.id, caminho: ['Reuniões', 'Semanais'] });
    expect(criar.after!.assunto).toBe('Reuniões');
    const r = store.get('r0001')!;
    const editar = requests.preview({ op: 'nota.editar', alvo: 'r0001', dados: { versao: r.updatedAt, pasta: top.id } });
    expect(editar.after!.pasta).toEqual({ id: top.id, caminho: ['Reuniões'] });
    // de outro grupo: na raiz, como vai ficar
    expect(requests.preview({ op: 'nota.criar', alvo: 'rnovaid0000000006', dados: { titulo: 'X', grupo: 'Estudos', pasta: sub.id } }).after!.pasta).toBeNull();
  });

  it('criar: nasce privada, com o id da API, a data de hoje e os nomes como o mural já escreve', () => {
    const out = apply('nota.criar', 'rnovaid0000000000', { titulo: 'Ideia', texto: 'Algo', grupo: 'trabalho', assunto: 'time', tags: ['urgente', 'Nova'] });
    expect(out.estado).toBe('aplicado');
    const n = store.get('rnovaid0000000000')!;
    expect(n.kind).toBe('anotacoes');
    expect(n.private).toBeTrue();
    expect(n.completedAt).toBe('2026-10-27');
    expect(n.category).toBe('Trabalho');
    expect(n.subject).toBe('Time');
    expect(n.tags).toEqual(['Urgente', 'Nova']);
    expect(n.stock).withContext('a cartolina sorteada pela loja').toBeDefined();
    expect((out.resultado as { nota: { id: string } }).nota.id).toBe('rnovaid0000000000');
    expect(out.antes).toBeNull();
    expect(out.carimbo).toBe(NOW);
  });

  it('criar num grupo novo com "#" na frente: o grupo nasce sem ele (a chave da cor das tags começa com "#")', () => {
    apply('nota.criar', 'rhash000000000000', { titulo: 'Com hash', grupo: '#viagens' });
    expect(store.get('rhash000000000000')!.category).toBe('Viagens');
    // só "#" não vira "sem grupo"
    apply('nota.criar', 'rhash000000000001', { titulo: 'Só hash', grupo: '#' });
    expect(store.get('rhash000000000001')!.category).toBe('#');
  });

  it('criar de novo (a aba fechou sem concluir) não faz outra nota', () => {
    apply('nota.criar', 'rnovaid0000000000', { titulo: 'Ideia' });
    const again = apply('nota.criar', 'rnovaid0000000000', { titulo: 'Ideia' });
    expect(again.estado).toBe('aplicado');
    expect(store.notes().filter((n) => n.id === 'rnovaid0000000000').length).toBe(1);
  });

  it('criar pública só com a visibilidade dita (a chave com publicar); data null fica sem data', () => {
    apply('nota.criar', 'rpub0000000000000', { titulo: 'Aberta', visibilidade: 'publica', data: null, fixada: true });
    const n = store.get('rpub0000000000000')!;
    expect(n.private).toBeUndefined();
    expect(n.completedAt).toBeNull();
    expect(n.noteRank).toBe('fixada');
  });

  it('aparência: catálogo 1-para-1 com a tela, cria igualzinha (cópia) e edita só o que muda', () => {
    expect(CATALOGO_APARENCIA.cores).toEqual(STOCKS.map((s) => STOCK_LABEL[s]));
    expect(CATALOGO_APARENCIA.papeis).toEqual(PAPERS.map((p) => PAPER_LABEL[p]));
    expect(CATALOGO_APARENCIA.estampas).toEqual(PATTERNS.map((p) => PATTERN_LABEL[p]));
    expect<readonly string[]>(CATALOGO_APARENCIA.estampa_espacos).toEqual(LOOK_STEP_LABEL.spacing);
    expect<readonly string[]>(CATALOGO_APARENCIA.estampa_tamanhos).toEqual(LOOK_STEP_LABEL.size);
    expect<readonly string[]>(CATALOGO_APARENCIA.estampa_alinhamentos).toEqual(LOOK_STEP_LABEL.jitter);
    expect<readonly string[]>(CATALOGO_APARENCIA.estampa_tintas).toEqual(PATTERN_INK_LABEL);
    expect<readonly string[]>(CATALOGO_APARENCIA.rabiscos).toEqual(SCRIBBLES.map((s) => SCRIBBLE_LABEL[s]));
    expect<readonly string[]>(CATALOGO_APARENCIA.rabisco_tintas).toEqual(SCRIBBLE_INK_LABEL);
    expect([...CATALOGO_APARENCIA.estragos, ...CATALOGO_APARENCIA.estragos_esteticos].sort()).toEqual(DAMAGES.map((d) => DAMAGE_LABEL[d]).sort());
    expect(CATALOGO_APARENCIA.manchas).toEqual(STAINS.map((s) => STAIN_LABEL[s]));
    expect(CATALOGO_APARENCIA.decoracoes).toEqual(DECORS.map((d) => DECOR_LABEL[d]));

    const full = {
      cor: 'Azul escuro',
      papel: 'Linho',
      estampa: 'Gatinhos',
      estampa_espaco: 'Espaçados',
      estampa_tamanho: 'Grandes',
      estampa_alinhamento: 'Tortos',
      estampa_tinta: 'Escura',
      estampa_cor_tinta: 'Branca',
      estampa_sorteio: 42,
      rabisco: 'Moldura gótica',
      rabisco_tinta: 'Clarinho',
      rabisco_cor_tinta: 'Preta',
      rabisco_sorteio: 7,
      estrago: 'Queimada',
      estrago_sorteio: 11,
      estrago_estetico: 'Orelha',
      estrago_estetico_sorteio: 13,
      manchas: ['Café', 'Molhada'],
      manchas_sorteios: [5, null],
      decoracoes: ['Clipe', 'Adesivos fofos'],
      decoracoes_sorteios: [null, 9],
    };
    const created = apply('nota.criar', 'rapar000000000001', { titulo: 'Original', aparencia: full });
    expect(created.estado).toBe('aplicado');
    const orig = store.get('rapar000000000001')!;
    expect(aparenciaV1(orig)).toEqual(full);

    // copiar lendo e criando devolve exatamente a mesma aparência
    const copied = apply('nota.criar', 'rapar000000000002', { titulo: 'Cópia', aparencia: aparenciaV1(orig) });
    expect(copied.estado).toBe('aplicado');
    expect(aparenciaV1(store.get('rapar000000000002')!)).toEqual(aparenciaV1(orig));

    // editar mandando só o que muda preserva o resto
    const edited = apply('nota.editar', orig.id, { versao: orig.updatedAt, aparencia: { cor: 'Bege', papel: 'Cartolina', estampa: null, manchas: ['Sangue'] } });
    expect(edited.estado).toBe('aplicado');
    expect(aparenciaV1(store.get(orig.id)!)).toEqual({
      cor: 'Bege',
      papel: 'Cartolina',
      estampa: null,
      rabisco: 'Moldura gótica',
      rabisco_tinta: 'Clarinho',
      rabisco_cor_tinta: 'Preta',
      rabisco_sorteio: 7,
      estrago: 'Queimada',
      estrago_sorteio: 11,
      estrago_estetico: 'Orelha',
      estrago_estetico_sorteio: 13,
      manchas: ['Sangue'],
      decoracoes: ['Clipe', 'Adesivos fofos'],
      decoracoes_sorteios: [null, 9],
    });
  });

  it('a data de um dia que ainda vem fica como foi pedida, ao criar e ao editar', () => {
    apply('nota.criar', 'rfut0000000000000', { titulo: 'Aniversário', data: '2099-05-02' });
    const n = store.get('rfut0000000000000')!;
    expect(n.completedAt).toBe('2099-05-02');
    apply('nota.editar', n.id, { versao: n.updatedAt, data: '2099-06' });
    expect(store.get(n.id)!.completedAt).toBe('2099-06');
  });

  it('editar: com a versão lida, muda; o título novo leva os [[links]] junto; a de antes vai no antes', () => {
    const out = apply('nota.editar', 'r0001', { versao: '2026-10-02T10:00:00.000Z', titulo: 'Reunião geral', grupo: null, tags: [] });
    expect(out.estado).toBe('aplicado');
    const n = store.get('r0001')!;
    expect(n.game.name).toBe('Reunião geral');
    expect(n.category).toBeUndefined();
    expect(n.tags).toBeUndefined();
    expect(n.updatedAt).toBe(NOW);
    expect(store.get('r0002')!.text).toBe('Ver [[Reunião geral|Reunião]]');
    expect((out.antes as Review).game.name).toBe('Reunião');
    expect((out.antes as Record<string, unknown>)['scores']).withContext('guardada como no armazenamento').toBeUndefined();
  });

  it('editar com a versão velha (a pessoa mexeu depois) é conflito e não muda nada', () => {
    const out = apply('nota.editar', 'r0001', { versao: '2026-09-01T10:00:00.000Z', texto: 'outro' });
    expect(out.estado).toBe('conflito');
    expect(store.get('r0001')!.text).toContain('Pauta');
    expect((out.resultado as { nota: { texto: string } }).nota.texto).toContain('Pauta');
  });

  it('editar depois de um pedido aplicado aqui (com a versão de antes dele) não é conflito', () => {
    const first = apply('nota.acrescentar', 'r0001', { texto: 'Fim' });
    ctx = { ...ctx, now: '2026-10-27T15:00:01.000Z', stamps: new Map([[`r0001@${first.carimbo}`, first.desde ?? null]]) };
    const out = apply('nota.editar', 'r0001', { versao: '2026-10-02T10:00:00.000Z', assunto: 'Outro' });
    expect(out.estado).toBe('aplicado');
    expect(store.get('r0001')!.subject).toBe('Outro');
  });

  it('com uma mudança sua entre a leitura da AI e o pedido dela aplicado aqui, a versão velha é conflito', () => {
    // a AI leu a de 02/10; você mexeu depois; um pedido dela entrou por cima da sua
    store.update({ ...store.get('r0001')!, text: 'Pauta sua', updatedAt: '2026-10-20T10:00:00.000Z' });
    const first = apply('nota.acrescentar', 'r0001', { texto: 'Fim' });
    expect(first.desde).toBe('2026-10-20T10:00:00.000Z');
    ctx = { ...ctx, now: '2026-10-27T15:00:01.000Z', stamps: new Map([[`r0001@${first.carimbo}`, first.desde ?? null]]) };
    const stale = apply('nota.editar', 'r0001', { versao: '2026-10-02T10:00:00.000Z', texto: 'por cima' });
    expect(stale.estado).withContext('a sua mudança venceu').toBe('conflito');
    expect(store.get('r0001')!.text).toBe('Pauta sua\nFim');
    // com a versão que já tinha a sua mudança, a corrente é só de pedidos daqui: entra
    expect(apply('nota.editar', 'r0001', { versao: '2026-10-20T10:00:00.000Z', assunto: 'Outro' }).estado).toBe('aplicado');
  });

  it('o que vai à nuvem cabe no teto: sem o texto grande no resultado, e sem o antes grande (sem Desfazer)', () => {
    const big = 'x'.repeat(70_000);
    const item = {
      id: 'pd_a', op: 'coluna.apagar', alvo: 'c1', chave: 'Claude', chaveId: 'k1', estado: 'aplicado' as const,
      resultado: { coluna: null }, antes: { quadro: 'q', column: { id: 'c1' }, index: 0, cards: [{ note: big }] },
    };
    const out = fits(item);
    expect(out.antes).toBeNull();
    expect(undoable(out)).toBeFalse();
    const nota = { id: 'r1', texto: big } as unknown as NotaV1;
    const trimmed = fits({ ...item, op: 'nota.editar', resultado: { nota }, antes: { text: 'pequeno' } });
    expect((trimmed.resultado as { nota: NotaV1 }).nota.texto).toBe('');
    expect(trimmed.antes).toEqual({ text: 'pequeno' });
    expect(fits({ ...item, antes: { small: true } })).withContext('o que cabe vai como está').toEqual({ ...item, antes: { small: true } });
  });

  it('o teto do texto é o mesmo no site e no contrato da API (senão uma nota comprida travaria o espelho)', () => {
    expect(TEXTO_MAX).toBe(TEXT_MAX);
    expect(TEXTO_DA_FICHA_MAX).toBe(TEXT_MAX);
  });

  it('acrescentar no fim e no começo; passar do teto de letras falha', () => {
    apply('nota.acrescentar', 'r0002', { texto: 'Depois' });
    apply('nota.acrescentar', 'r0002', { texto: 'Antes', onde: 'inicio' });
    expect(store.get('r0002')!.text).toBe('Antes\nVer [[Reunião]]\nDepois');
    const big = apply('nota.acrescentar', 'r0002', { texto: 'x'.repeat(TEXTO_MAX - 10) });
    expect(big.estado).toBe('falhou');
  });

  it('tarefas: marca pelo texto (sem acento nem caixa), acrescenta; a que não existe falha', () => {
    const out = apply('nota.tarefas', 'r0001', { marcar: ['ligar'], novas: ['Revisar'] });
    expect(out.estado).toBe('aplicado');
    expect(store.get('r0001')!.text).toBe('Pauta\n- [x] Ligar\n- [ ] Mandar ata\n- [ ] Revisar');
    const bad = apply('nota.tarefas', 'r0001', { marcar: ['Voar'] });
    expect(bad.estado).toBe('falhou');
    expect((bad.resultado as { erro: string }).erro).toContain('Voar');
  });

  it('finalizar, reabrir, fixar e desafixar; o que já está assim não muda nada', () => {
    expect(apply('nota.finalizar', 'r0001').estado).toBe('aplicado');
    expect(store.get('r0001')!.doneAt).toBe(NOW);
    const again = apply('nota.finalizar', 'r0001');
    expect(again.antes).withContext('nada mudou').toBeNull();
    apply('nota.reabrir', 'r0001');
    expect(store.get('r0001')!.doneAt).toBeUndefined();
    apply('nota.fixar', 'r0002');
    expect(store.get('r0002')!.noteRank).toBe('fixada');
    apply('nota.desafixar', 'r0002');
    expect(store.get('r0002')!.noteRank).toBeUndefined();
  });

  it('para: mim numa nota que não é compartilhada é o de sempre (para todos); um para estranho falha', () => {
    expect(apply('nota.finalizar', 'r0001', { para: 'mim' }).estado).toBe('aplicado');
    expect(store.get('r0001')!.doneAt).toBe(NOW);
    expect(store.get('r0001')!.doneBy).toBeUndefined();
    apply('nota.reabrir', 'r0001', { para: 'mim' });
    expect(store.get('r0001')!.doneAt).toBeUndefined();
    expect(apply('nota.finalizar', 'r0001', { para: 'eu' }).estado).toBe('falhou');
  });

  it('apagar: sai do mural e fica em Versões guardadas (motivo api)', () => {
    const out = apply('nota.apagar', 'r0002');
    expect(out.estado).toBe('aplicado');
    expect(store.get('r0002')).toBeUndefined();
    expect(store.versions().map((v) => [v.ficha.id, v.motivo])).toEqual([['r0002', 'api']]);
    expect((out.antes as Review).id).toBe('r0002');
  });

  it('a nota que não existe (ou é compartilhada) falha; dados fora da forma também', () => {
    expect(apply('nota.fixar', 'rnada').estado).toBe('falhou');
    expect(apply('nota.editar', 'r0001', { titulo: 'sem versão' }).estado).toBe('falhou');
  });
});

describe('os pedidos da API: o serviço (ApiRequests)', () => {
  let calls: { path: string; method: string; body: any }[];
  let open: SiteRequest[];
  let busy: Set<string>;
  let concluded: any[];
  let failConclude: boolean;
  let conta: string;

  const req = (id: string, op: string, alvo: string, dados: unknown = {}, estado = 'pendente'): SiteRequest =>
    ({ id, op, alvo, dados, estado, criado_em: NOW, expira_em: NOW, resolvido_em: null, chave: { id: 'k1', nome: 'Claude' } }) as SiteRequest;

  function setup(): { s: ApiRequests; store: ReviewStore } {
    localStorage.clear();
    calls = [];
    busy = new Set();
    concluded = [];
    failConclude = false;
    conta = 'conta-igor';
    open = [];
    const account = {
      account: () => ({ id: conta, codigo: 'G11T-G00D', nome: 'Igor', api: true }),
      signedIn: () => true,
      request: async (path: string, init: { method?: string; body?: any } = {}) => {
        calls.push({ path, method: init.method ?? 'GET', body: init.body });
        if (path === '/v1/eu/pedidos') return { itens: structuredClone(open) };
        if (path === '/v1/eu/pedidos/pegar') return { pegos: init.body.ids.filter((id: string) => !busy.has(id)) };
        const pegar = /^\/v1\/eu\/pedidos\/(.+)\/pegar$/.exec(path);
        if (pegar) {
          if (busy.has(pegar[1]!)) throw new CloudError('Outro aparelho.', 'pedido-ocupado', 409);
          return { pedido: open.find((r) => r.id === pegar[1]) };
        }
        if (path === '/v1/eu/pedidos/concluir') {
          if (failConclude) throw new CloudError('Sem rede.', 'sem-rede', 0);
          concluded.push(...init.body.itens);
          open = open.filter((r) => !init.body.itens.some((i: { id: string }) => i.id === r.id));
          return { itens: init.body.itens.map((i: { id: string }) => ({ id: i.id, ok: true })) };
        }
        throw new Error(path);
      },
    };
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), { provide: CloudAccount, useValue: account }] });
    const store = TestBed.inject(ReviewStore);
    store.add(note('r0001', 'Reunião', { text: 'Pauta' }));
    return { s: TestBed.inject(ApiRequests), store };
  }
  afterEach(() => localStorage.clear());

  const heads = (pendentes: number, aprovar = 0) => new Headers({ 'Mural-Pedidos': String(pendentes), 'Mural-Pedidos-Aprovar': String(aprovar) });

  it('na anotação de um grupo em que a conta é dona ou gestora, cada pedido devolve a nota já mudada, e o seguinte parte dela', async () => {
    const { s, store } = setup();
    // como o SharedStore: a anotação salva só chega à lista quando ele a põe (o efeito, ou `settle`)
    let waiting: Review | null = null;
    let settled = 0;
    store.attachShared({
      save: (r) => (waiting = r),
      owned: () => new Set(),
      settle: () => {
        settled++;
        if (waiting) store.setShared([waiting]);
        waiting = null;
      },
    });
    store.setShared([note('g0001', 'ください', { category: 'Japonês', text: 'Por favor' })]);
    TestBed.inject(ApiReach).attach({ managed: () => new Set(['g0001']), closed: () => new Set() });
    open = [req('pd_a', 'nota.acrescentar', 'g0001', { texto: 'Um' }), req('pd_b', 'nota.acrescentar', 'g0001', { texto: 'Dois' })];
    s.noteHeads(heads(2));
    expect(await s.applyOpen('aparelho1')).toBeTrue();
    expect(store.get('g0001')!.text).toBe('Por favor\nUm\nDois');
    const itens = JSON.parse(TestBed.inject(LocalData).getItem(APPLIED_KEY)!).itens as { resultado: { nota: NotaV1 }; carimbo: string }[];
    expect(itens.map((i) => i.resultado.nota.texto)).toEqual(['Por favor\nUm', 'Por favor\nUm\nDois']);
    // o carimbo é a versão que o pedido deixou (antes, a de antes dele)
    expect(itens[0]!.carimbo).toBe(itens[0]!.resultado.nota.versao);
    // um por pedido, na hora de salvar (o resultado já é a nota mudada)
    expect(settled).toBe(2);
  });

  it('sem o cabeçalho dizer que há pedidos, nem pergunta à nuvem', async () => {
    const { s } = setup();
    s.noteHeads(new Headers());
    expect(await s.applyOpen('aparelho1')).toBeFalse();
    expect(calls).toEqual([]);
  });

  it('pega, aplica na ordem, guarda e só conclui quando a sincronização manda', async () => {
    const { s, store } = setup();
    open = [req('pd_a', 'nota.acrescentar', 'r0001', { texto: 'Um' }), req('pd_b', 'nota.acrescentar', 'r0001', { texto: 'Dois' }), req('pd_c', 'nota.apagar', 'r0001', {}, 'aguardando-aprovacao')];
    s.noteHeads(heads(2, 1));
    expect(await s.applyOpen('aparelho1')).toBeTrue();
    expect(store.get('r0001')!.text).toBe('Pauta\nUm\nDois');
    expect(calls.filter((c) => c.path.endsWith('/pegar')).map((c) => [c.path, c.body])).toEqual([['/v1/eu/pedidos/pegar', { aparelho: 'aparelho1', ids: ['pd_a', 'pd_b'] }]]);
    expect(s.open().map((r) => r.id)).withContext('o que espera aprovação fica para a folha').toContain('pd_c');
    expect(concluded).withContext('nada concluído antes de subir').toEqual([]);
    expect(JSON.parse(TestBed.inject(LocalData).getItem(APPLIED_KEY)!).itens.length).toBe(2);
    await s.conclude();
    expect(concluded.map((i) => [i.id, i.estado])).toEqual([
      ['pd_a', 'aplicado'],
      ['pd_b', 'aplicado'],
    ]);
    expect(concluded[0].antes.text).toBe('Pauta');
    expect(s.lastApplied()!.itens.length).toBe(2);
    expect(JSON.parse(TestBed.inject(LocalData).getItem(APPLIED_KEY)!).itens).toEqual([]);
  });

  it('aplicado e não concluído (sem rede, ou a aba fechou) não é aplicado de novo', async () => {
    const { s, store } = setup();
    open = [req('pd_a', 'nota.acrescentar', 'r0001', { texto: 'Um' })];
    s.noteHeads(heads(1));
    await s.applyOpen('aparelho1');
    failConclude = true;
    await s.conclude();
    // o pedido voltou a ficar livre (o prazo de 2 minutos passou): a próxima rodada não acrescenta outra vez
    s.noteHeads(heads(1));
    expect(await s.applyOpen('aparelho1')).toBeFalse();
    expect(store.get('r0001')!.text).toBe('Pauta\nUm');
    failConclude = false;
    await s.conclude();
    expect(concluded.map((i) => i.id)).toEqual(['pd_a']);
  });

  it('a nota comprida que um pedido muda não cabe no Desfazer: a de antes vai para Versões guardadas', async () => {
    const { s, store } = setup();
    const long = 'linha\n'.repeat(20_000) + 'fim';
    store.add(note('rlonga', 'Livro', { text: long }));
    open = [req('pd_a', 'nota.acrescentar', 'rlonga', { texto: 'mais' }), req('pd_b', 'nota.acrescentar', 'r0001', { texto: 'mais' })];
    s.noteHeads(heads(2));
    await s.applyOpen('aparelho1');
    expect(store.get('rlonga')!.text).toBe(long + '\nmais');
    expect(store.versions().map((v) => [v.ficha.id, v.motivo, v.ficha.text === long])).withContext('a curta tem o Desfazer, não precisa').toEqual([['rlonga', 'api', true]]);
    await s.conclude();
    expect(concluded.map((c) => c.antes === null)).toEqual([true, false]);
  });

  it('os pedidos dos Gastos também: o lançamento entra no livro e o resultado diz como ficou', async () => {
    const { s } = setup();
    open = [req('pd_g', 'gasto.lancar', 'rg0001', { titulo: 'Padaria', centavos: 1850, envelope: 'comida' })];
    s.noteHeads(heads(1));
    expect(await s.applyOpen('aparelho1')).toBeTrue();
    const book = TestBed.inject(SpendingStore);
    expect(book.get('rg0001')).toEqual(jasmine.objectContaining({ title: 'Padaria', amount: 1850, category: 'comida' }));
    await s.conclude();
    expect(concluded.map((i) => [i.id, i.estado, i.resultado.lancamento.titulo])).toEqual([['pd_g', 'aplicado', 'Padaria']]);
  });

  it('os pedidos do Kanban também: a coluna nova, o cartão que vai para ela e a nota que já nasce numa coluna', async () => {
    const { s, store } = setup();
    store.add(note('r0002', 'Relatório', { category: 'Trabalho' }));
    const quadro = boardIdFor('Trabalho');
    open = [
      req('pd_k1', 'coluna.criar', 'rcolrev', { quadro, nome: 'Revisão' }),
      req('pd_k2', 'cartao.mover', 'r0002', { quadro, coluna: 'rcolrev' }),
      req('pd_k3', 'nota.criar', 'r0003', { titulo: 'Reunião', grupo: 'Trabalho', kanban: { coluna: `${quadro}-fazendo`, importancia: 'critico' } }),
    ];
    s.noteHeads(heads(3));
    expect(await s.applyOpen('aparelho1')).toBeTrue();
    const b = TestBed.inject(KanbanStore).boardFor('Trabalho');
    expect(b.columns.map((c) => c.name)).toEqual(['A fazer', 'Fazendo', 'Feito', 'Revisão']);
    expect(b.cards.map((c) => [c.note, c.column, c.importance])).toEqual([
      ['r0002', 'rcolrev', null],
      ['r0003', `${quadro}-fazendo`, 'critico'],
    ]);
    await s.conclude();
    expect(concluded.map((i) => [i.id, i.estado])).toEqual([
      ['pd_k1', 'aplicado'],
      ['pd_k2', 'aplicado'],
      ['pd_k3', 'aplicado'],
    ]);
    expect(concluded[1].resultado.cartao).toEqual(jasmine.objectContaining({ nota: 'r0002', coluna: 'rcolrev', titulo: 'Relatório' }));
    expect(concluded[2].resultado.nota.kanban).toEqual(jasmine.objectContaining({ coluna: 'Fazendo', importancia: 'critico' }));
  });

  it('alocar pessoas: entra no quadro do grupo compartilhado, com o resultado e a frase com os nomes', async () => {
    const { s, store } = setup();
    store.add(note('r0002', 'Relatório', { category: 'Trabalho' }));
    const quadro = boardIdFor('Trabalho');
    const bia: BoardPerson = { codigo: 'BBBB-2222', nome: 'Bia', foto: null, papel: 'editor', role: 'Editor', eu: false };
    const team: BoardTeam = { people: [bia], byCode: new Map([[bia.codigo, bia]]), canAssign: true };
    TestBed.inject(ApiReach).attach({ managed: () => new Set(), closed: () => new Set(), teams: () => new Map([[quadro, team]]) });
    const pedido = req('pd_p', 'cartao.alocar', 'r0002', { quadro, alocar: [bia.codigo] });
    open = [req('pd_m', 'cartao.mover', 'r0002', { quadro }), pedido];
    expect(requestWords(pedido.op, pedido.dados, s.titleOf(pedido), false, s.columnNames(pedido))).toBe('Alocar Bia em “Relatório”');
    s.noteHeads(heads(2));
    expect(await s.applyOpen('aparelho1')).toBeTrue();
    expect(TestBed.inject(KanbanStore).boardFor('Trabalho').cards.map((c) => c.people)).toEqual([[bia.codigo]]);
    await s.conclude();
    expect(concluded.map((i) => [i.id, i.estado])).toEqual([['pd_m', 'aplicado'], ['pd_p', 'aplicado']]);
    expect(concluded[1].resultado.cartao.pessoas).toEqual([{ codigo: 'BBBB-2222', nome: 'Bia' }]);
  });

  it('a operação que este site não conhece (de uma versão nova) fica esperando, sem se perder nem parar as outras', async () => {
    const { s, store } = setup();
    open = [req('pd_x', 'cartao.do-futuro', 'r0001', { quadro: 'x' }), req('pd_a', 'nota.fixar', 'r0001')];
    s.noteHeads(heads(2));
    expect(await s.applyOpen('aparelho1')).toBeTrue();
    await s.conclude();
    expect(concluded.map((i) => i.id)).toEqual(['pd_a']);
    expect(store.get('r0001')!.noteRank).toBeDefined();
    expect(open.map((r) => r.id)).toEqual(['pd_x']);
  });

  it('o guardado de outra conta não vale aqui', async () => {
    const { s } = setup();
    open = [req('pd_a', 'nota.fixar', 'r0001')];
    s.noteHeads(heads(1));
    await s.applyOpen('aparelho1');
    conta = 'conta-outra';
    await s.conclude();
    expect(concluded).toEqual([]);
  });

  it('o pedido que outro aparelho pegou fica com ele', async () => {
    const { s, store } = setup();
    open = [req('pd_a', 'nota.fixar', 'r0001')];
    busy.add('pd_a');
    s.noteHeads(heads(1));
    expect(await s.applyOpen('aparelho1')).toBeFalse();
    expect(store.get('r0001')!.noteRank).toBeUndefined();
  });

  it('muitos de uma vez: um pedido à nuvem por 50, na ordem, com o andamento, e a lista no teto pede outra rodada (PLANO-GRANDES-VOLUMES.md)', async () => {
    const { s, store } = setup();
    open = Array.from({ length: 100 }, (_, i) => req(`pd_${i}`, 'nota.acrescentar', 'r0001', { texto: `linha ${i}` }));
    s.noteHeads(heads(130));
    const write = spyOn(TestBed.inject(LocalData), 'setItem').and.callThrough();
    const seen: string[] = [];
    const applying = s.applying.set.bind(s.applying);
    spyOn(s.applying, 'set').and.callFake((v) => {
      seen.push(v ? `${v.done}/${v.total}` : 'fim');
      applying(v);
    });
    expect(await s.applyOpen('aparelho1')).toBeTrue();
    expect(calls.filter((c) => c.path.endsWith('/pegar')).map((c) => c.body.ids.length)).toEqual([50, 50]);
    expect(store.get('r0001')!.text).toBe(['Pauta', ...Array.from({ length: 100 }, (_, i) => `linha ${i}`)].join('\n'));
    expect(seen.at(-1)).toBe('fim');
    expect(seen).toContain('25/100');
    expect(write.calls.all().filter((c) => c.args[0] === APPLIED_KEY).length).toBeLessThanOrEqual(6);
    expect(JSON.parse(TestBed.inject(LocalData).getItem(APPLIED_KEY)!).itens.length).toBe(100);
    expect(s.more()).toBeTrue();
    await s.conclude();
    // ainda há o que pegar: a rodada seguinte pergunta de novo
    expect(s.counts().pendentes).toBe(1);
    open = [req('pd_100', 'nota.acrescentar', 'r0001', { texto: 'fim' })];
    expect(await s.applyOpen('aparelho1')).toBeTrue();
    expect(s.more()).toBeFalse();
  });

  it('um pedido que lança no meio não faz os de antes entrarem de novo; a lista cheia sem nada a entrar não repete a rodada', async () => {
    const { s, store } = setup();
    open = ['a', 'b', 'c'].map((x) => req(`pd_${x}`, 'nota.acrescentar', 'r0001', { texto: x }));
    s.noteHeads(heads(3));
    const real = store.update.bind(store);
    let n = 0;
    const spy = spyOn(store, 'update').and.callFake((r, from) => {
      if (++n === 3) throw new Error('quebrou');
      return real(r, from);
    });
    await expectAsync(s.applyOpen('aparelho1')).toBeRejected();
    expect(JSON.parse(TestBed.inject(LocalData).getItem(APPLIED_KEY)!).itens.map((i: { id: string }) => i.id)).toEqual(['pd_a', 'pd_b']);
    expect(s.applying()).toBeNull();
    spy.and.callFake(real);
    expect(await s.applyOpen('aparelho1')).toBeTrue();
    expect(store.get('r0001')!.text).toBe('Pauta\na\nb\nc');
    open = Array.from({ length: 100 }, (_, i) => req(`pe_${i}`, 'nota.apagar', 'r0001', {}, 'aguardando-aprovacao'));
    s.noteHeads(heads(1, 100));
    expect(await s.applyOpen('aparelho1')).toBeFalse();
    expect(s.more()).toBeFalse();
  });

  it('o outro aparelho pegou um do meio: entram só os de antes dele', async () => {
    const { s, store } = setup();
    open = ['a', 'b', 'c'].map((x) => req(`pd_${x}`, 'nota.acrescentar', 'r0001', { texto: x }));
    busy.add('pd_b');
    s.noteHeads(heads(3));
    expect(await s.applyOpen('aparelho1')).toBeTrue();
    expect(store.get('r0001')!.text).toBe('Pauta\na');
  });

  it('o pedido que outro aparelho pegou segura os de depois (a ordem de chegada vale)', async () => {
    const { s, store } = setup();
    store.add(note('r0002', 'Lista', { text: 'Itens' }));
    open = [req('pd_a', 'nota.tarefas', 'r0002', { novas: ['Pão'] }), req('pd_b', 'nota.tarefas', 'r0002', { marcar: ['Pão'] })];
    busy.add('pd_a');
    s.noteHeads(heads(2));
    expect(await s.applyOpen('aparelho1')).toBeFalse();
    expect(calls.filter((c) => c.path.endsWith('/pegar')).map((c) => c.path)).toEqual(['/v1/eu/pedidos/pegar']);
    expect(store.get('r0002')!.text).toBe('Itens');
    // o outro aparelho largou (ou o prazo passou): os dois entram, na ordem
    busy.clear();
    s.noteHeads(heads(2));
    expect(await s.applyOpen('aparelho1')).toBeTrue();
    expect(store.get('r0002')!.text).toBe('Itens\n- [x] Pão');
  });

  it('o relógio: confere com a aba à mostra; escondida, para depois de 2 horas sem nada novo', async () => {
    const { s } = setup();
    const t = Date.now();
    expect(s.watching(true, t)).toBeTrue();
    expect(s.watching(false, t + IDLE_MS - 1)).toBeTrue();
    expect(s.watching(false, t + IDLE_MS + 1)).toBeFalse();
    open = [req('pd_a', 'nota.fixar', 'r0001')];
    expect(await s.peek()).toBeTrue();
    expect(s.counts()).toEqual({ pendentes: 1, aprovar: 0 });
  });

  it('pedidos de quadro-livre (criar/acrescentar) entram em due() e applyOpen()', async () => {
    const { s } = setup();
    open = [req('pd_ql1', 'quadro-livre.criar', 'abcdefghijklmnopqrstuv', { nome: 'Mapa', grupo: 'Trabalho' })];
    expect(await s.peek()).toBeTrue();
    s.noteHeads(heads(1));
    expect(await s.applyOpen('aparelho1')).toBeTrue();
    await s.conclude();
    const sent = calls.find((c) => c.path === '/v1/eu/pedidos/concluir')!.body.itens;
    expect(sent.map((i: { id: string; estado: string }) => [i.id, i.estado])).toEqual([['pd_ql1', 'aplicado']]);
    // o quadro criado não fica para o teste seguinte (o mural vazio de outro spec ganhava a nota dele)
    TestBed.resetTestingModule();
    await deleteDatabase(BOARDS_DB);
  });
});

describe('os pedidos da API: em palavras e o que muda', () => {
  it('a frase de cada pedido, esperando e no histórico', () => {
    expect(requestWords('nota.criar', { titulo: 'Ideia' }, 'Ideia')).toBe('Criar a nota “Ideia”');
    expect(requestWords('nota.editar', { versao: 'x', titulo: 'B', texto: 't' }, 'A')).toBe('Mudar o título e o texto de “A”');
    expect(requestWords('nota.editar', { versao: 'x', grupo: null }, 'A', true)).toBe('mudou o grupo de “A”');
    expect(requestWords('nota.tarefas', { marcar: ['a', 'b'], novas: ['c'] }, 'A')).toBe('Marcar 2 tarefas e acrescentar 1 tarefa em “A”');
    expect(requestWords('nota.acrescentar', { texto: 'x', onde: 'inicio' }, 'A', true)).toBe('acrescentou um trecho no começo de “A”');
    expect(requestWords('nota.apagar', {}, 'A')).toBe('Apagar “A”');
    expect(requestWords('nota.finalizar', {}, 'A')).toBe('Finalizar “A”');
    expect(requestWords('nota.finalizar', { para: 'mim' }, 'A')).toBe('Finalizar “A” para você');
    expect(requestWords('nota.reabrir', { para: 'mim' }, 'A', true)).toBe('abriu de novo “A” para você');
  });

  it('o que espera e o que entrou, numa frase', () => {
    const w = (op: string, nome = 'Claude') => ({ estado: 'aguardando-aprovacao' as const, op, chave: { id: nome, nome } });
    expect(waitingWords([w('nota.editar'), w('nota.apagar')])).toBe('Claude quer mudar 2 anotações');
    expect(waitingWords([w('nota.criar')])).toBe('Claude quer criar 1 anotação');
    expect(waitingWords([w('nota.editar'), w('nota.editar', 'Script')])).toBe('2 pedidos esperam você aprovar');
    expect(waitingWords([])).toBeNull();
    expect(waitingWords([], 3)).withContext('só a contagem do cabeçalho').toBe('3 pedidos esperam você aprovar');
    expect(appliedWords([{ estado: 'aplicado', chave: 'Claude' }, { estado: 'aplicado', chave: 'Claude' }, { estado: 'aplicado', chave: 'Claude' }])).toBe(
      '3 pedidos de Claude entraram',
    );
    expect(appliedWords([{ estado: 'aplicado', chave: 'Claude' }, { estado: 'falhou', chave: 'Claude' }])).toBe('1 pedido de Claude entrou; 1 não');
    expect(appliedWords([{ estado: 'conflito', chave: 'Claude' }])).toBe('1 pedido de Claude não entrou');
  });

  it('a diferença do texto: o que sai, o que entra, e o igual de longe vira um aviso', () => {
    const before = ['a', 'b', 'c', 'd', 'e', 'f'].join('\n');
    const after = ['a', 'b', 'c', 'd', 'E', 'f', 'g'].join('\n');
    expect(textDiff(before, after)).toEqual([
      { kind: 'gap', text: '3 linhas iguais' },
      { kind: 'same', text: 'd' },
      { kind: 'del', text: 'e' },
      { kind: 'add', text: 'E' },
      { kind: 'same', text: 'f' },
      { kind: 'add', text: 'g' },
    ]);
    expect(textDiff('', 'x\ny')).toEqual([
      { kind: 'add', text: 'x' },
      { kind: 'add', text: 'y' },
    ]);
    const long = Array.from({ length: 60 }, (_, i) => `l${i}`).join('\n');
    const rows = textDiff('', long);
    expect(rows.length).toBe(41);
    expect(rows.at(-1)).toEqual({ kind: 'gap', text: 'e mais 20 linhas' });
  });

  it('os campos que mudam; na nota nova, os que vêm preenchidos', () => {
    const n: NotaV1 = {
      id: 'r1', titulo: 'A', texto: '', grupo: 'Trabalho', pasta: null, assunto: null, tags: [], data: '2026-10-27', finalizada_em: null, finalizada_para_mim: null, fixada: false,
      visibilidade: 'privada', capa: null, tarefas: { feitas: 0, total: 0 }, kanban: null, criada_em: NOW, versao: NOW,
    };
    expect(fieldChanges(n, { ...n, titulo: 'B', grupo: null, fixada: true })).toEqual([
      { label: 'Título', before: 'A', after: 'B' },
      { label: 'Grupo', before: 'Trabalho', after: 'sem' },
      { label: 'No topo', before: null, after: 'Fixada' },
    ]);
    expect(fieldChanges(null, { ...n, tags: ['x', 'y'] }).map((f) => f.label)).toEqual(['Grupo', 'Tags', 'Data']);
    expect(fieldChanges(n, { ...n, finalizada_para_mim: NOW })).toEqual([{ label: 'Situação', before: 'Aberta', after: 'Finalizada para você' }]);
  });

  it('dá para desfazer só o que entrou e mudou algo', () => {
    expect(undoable({ estado: 'aplicado', op: 'nota.criar', antes: null })).toBeTrue();
    expect(undoable({ estado: 'aplicado', op: 'quadro-livre.criar', antes: null })).toBeTrue();
    expect(undoable({ estado: 'aplicado', op: 'nota.fixar', antes: null })).toBeFalse();
    expect(undoable({ estado: 'aplicado', op: 'nota.fixar', antes: {} })).toBeTrue();
    expect(undoable({ estado: 'recusado', op: 'nota.criar' })).toBeFalse();
  });
});

describe('os pedidos da API: aprovar, recusar e desfazer', () => {
  let calls: string[];

  function setup(): { s: ApiRequests; store: ReviewStore } {
    localStorage.clear();
    calls = [];
    const account = {
      account: () => ({ id: 'conta-igor', codigo: 'G11T-G00D', nome: 'Igor', api: true }),
      request: async (path: string, init: { method?: string } = {}) => {
        calls.push(`${init.method ?? 'GET'} ${path}`);
        if (path.startsWith('/v1/eu/pedidos?')) return { itens: [] };
        return { ok: true };
      },
    };
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), { provide: CloudAccount, useValue: account }] });
    const store = TestBed.inject(ReviewStore);
    store.add(note('r0001', 'Reunião', { text: 'Pauta' }));
    return { s: TestBed.inject(ApiRequests), store };
  }
  afterEach(() => localStorage.clear());

  const site = (id: string, op: string, alvo: string, extra: Partial<SiteRequest> = {}): SiteRequest =>
    ({ id, op, alvo, dados: {}, estado: 'aplicado', criado_em: NOW, expira_em: NOW, resolvido_em: NOW, chave: { id: 'k1', nome: 'Claude' }, ...extra }) as SiteRequest;

  it('aprovar conta à nuvem, vira pendente e pede uma rodada já', async () => {
    const { s } = setup();
    s.open.set([site('pd_a', 'nota.fixar', 'r0001', { estado: 'aguardando-aprovacao' })]);
    s.counts.set({ pendentes: 0, aprovar: 1 });
    const wake = s.wake();
    await s.approve('pd_a');
    expect(calls).toEqual(['POST /v1/eu/pedidos/pd_a/aprovar']);
    expect(s.open()[0]!.estado).toBe('pendente');
    expect(s.counts()).toEqual({ pendentes: 1, aprovar: 0 });
    expect(s.wake()).toBe(wake + 1);
  });

  it('recusar tira da lista', async () => {
    const { s } = setup();
    s.open.set([site('pd_a', 'nota.fixar', 'r0001', { estado: 'aguardando-aprovacao' })]);
    await s.refuse('pd_a');
    expect(calls).toEqual(['POST /v1/eu/pedidos/pd_a/recusar']);
    expect(s.open()).toEqual([]);
  });

  it('desfazer uma edição põe a nota de antes de volta (carimbada agora)', async () => {
    const { s, store } = setup();
    const before = store.get('r0001')!;
    const changed = { ...before, text: 'Pauta\nMais', updatedAt: '2026-10-27T15:00:00.000Z' };
    store.update(changed);
    const { scores: _s, ...antes } = before;
    await s.undo(site('pd_a', 'nota.acrescentar', 'r0001', { antes, resultado: { nota: { versao: changed.updatedAt } } }));
    expect(calls).toEqual(['POST /v1/eu/pedidos/pd_a/desfazer']);
    expect(store.get('r0001')!.text).toBe('Pauta');
    expect(store.get('r0001')!.updatedAt > changed.updatedAt).toBeTrue();
    expect(store.versions()).withContext('a de agora era a do pedido: nada a guardar').toEqual([]);
  });

  it('desfazer a troca de título volta os [[links]] das outras notas para o título de antes', async () => {
    const { s, store } = setup();
    const before = store.get('r0001')!;
    // o link como a troca deixou: o título novo por trás, e o que se lia antes
    store.add(note('r0002', 'Compras', { text: 'Ver [[Reunião geral|Reunião]]' }));
    const changed = { ...before, game: { ...before.game, name: 'Reunião geral' }, updatedAt: '2026-10-27T15:00:00.000Z' };
    store.update(changed);
    const { scores: _s, ...antes } = before;
    await s.undo(site('pd_a', 'nota.editar', 'r0001', { antes, resultado: { nota: { versao: changed.updatedAt } } }));
    expect(store.get('r0001')!.game.name).toBe('Reunião');
    expect(store.get('r0002')!.text).toBe('Ver [[Reunião]]');
  });

  it('desfazer um criar apaga a nota; mexida depois, a de agora fica guardada', async () => {
    const { s, store } = setup();
    store.update({ ...store.get('r0001')!, text: 'mexida por você', updatedAt: '2026-10-27T16:00:00.000Z' });
    await s.undo(site('pd_a', 'nota.criar', 'r0001', { resultado: { nota: { versao: '2026-10-27T15:00:00.000Z' } } }));
    expect(store.get('r0001')).toBeUndefined();
    expect(store.versions().map((v) => [v.ficha.text, v.motivo])).toEqual([['mexida por você', 'api']]);
  });

  it('desfazer um criar que nasceu carta tira a carta dos Estudos junto (sem carta órfã)', async () => {
    const { s, store } = setup();
    const study = TestBed.inject(StudyStore);
    const deck = study.addDeck('Kanji', 'amarelo');
    study.addCard('r0001', [deck]);
    await s.undo(site('pd_a', 'nota.criar', 'r0001', { resultado: { nota: { versao: store.get('r0001')!.updatedAt } } }));
    expect(store.get('r0001')).toBeUndefined();
    expect(study.cardOf().has('r0001')).toBeFalse();
  });

  it('desfazer um apagar devolve a nota', async () => {
    const { s, store } = setup();
    const before = store.get('r0001')!;
    store.remove('r0001');
    await s.undo(site('pd_a', 'nota.apagar', 'r0001', { antes: before, resultado: { nota: null } }));
    expect(store.get('r0001')?.game.name).toBe('Reunião');
  });

  it('sem rede, desfazer não mexe em nada aqui', async () => {
    const { s, store } = setup();
    const account = TestBed.inject(CloudAccount) as unknown as { request: () => Promise<never> };
    account.request = async () => {
      throw new CloudError('Sem rede.', 'sem-rede', 0);
    };
    await expectAsync(s.undo(site('pd_a', 'nota.criar', 'r0001'))).toBeRejected();
    expect(store.get('r0001')).toBeDefined();
  });

  it('o histórico de uma chave pede só os resolvidos dela', async () => {
    const { s } = setup();
    await s.history('ch_A B');
    expect(calls).toEqual(['GET /v1/eu/pedidos?estado=historico&chave=ch_A%20B']);
  });
});
