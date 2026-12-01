import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ACCOUNT_KEY, SESSION_KEY } from './cloud-account';
import { Cloud } from './cloud-config';
import { deleteDatabase } from './erase-save';
import { IMAGES_DB, ImageStore, StoredImage } from './image-store';
import { ImageSync, shortReason } from './image-sync';
import { samplePng } from './images.spec';

const API = 'https://api.teste';
const TOKEN = 'A'.repeat(43);
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Uma colada aqui, com um id que ordena pela data. */
function pasted(n: number, estado: StoredImage['estado'] = 'local'): StoredImage {
  return {
    id: `imagem${String(n).padStart(2, '0')}` + 'x'.repeat(14),
    blob: new Blob([`bytes ${n}`], { type: 'image/webp' }),
    tipo: 'image/webp',
    largura: 10,
    altura: 10,
    bytes: 7,
    hash: `h${n}`,
    criada: `2026-10-28T10:00:0${n}.000Z`,
    estado,
  };
}

describe('as imagens coladas e a nuvem (core/image-sync.ts)', () => {
  let calls: { url: string; init: RequestInit }[];
  let answer: (url: string, init: RequestInit) => Response | Promise<Response>;

  async function setup(signedIn = true): Promise<{ sync: ImageSync; store: ImageStore }> {
    await deleteDatabase(IMAGES_DB);
    localStorage.clear();
    if (signedIn) {
      localStorage.setItem(SESSION_KEY, TOKEN);
      localStorage.setItem(ACCOUNT_KEY, JSON.stringify({ id: 'conta-1', codigo: 'K7QF-M2XA', nome: 'Igor' }));
    }
    calls = [];
    answer = () => json({ id: 'x' }, 201);
    spyOn(window, 'fetch').and.callFake(async (url: RequestInfo | URL, init?: RequestInit) => {
      // só as imagens contam: a conferência da sessão e o que outro teste ainda vivo pedir (a
      // sincronização dele) ficam de fora, com um 404 rápido
      if (String(url).endsWith('/v1/eu')) return json({ id: 'conta-1', codigo: 'K7QF-M2XA', nome: 'Igor' });
      if (!String(url).includes('/v1/imagens/')) return json({ erro: 'nao-achei', mensagem: 'x' }, 404);
      calls.push({ url: String(url), init: init ?? {} });
      return answer(String(url), init ?? {});
    });
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), { provide: Cloud, useValue: { ready: Promise.resolve(), config: () => ({ api: API, googleClientId: 'x' }) } }],
    });
    return { sync: TestBed.inject(ImageSync), store: TestBed.inject(ImageStore) };
  }

  afterEach(async () => {
    localStorage.clear();
    await deleteDatabase(IMAGES_DB);
  });

  it('uma aba por vez: espera a outra e não manda de novo a imagem que ela já mandou', async () => {
    const { sync, store } = await setup();
    await store.restore([pasted(1), pasted(2)]);
    let release!: () => void;
    const otherTab = navigator.locks.request('meu-mural:imagens', () => new Promise<void>((r) => (release = r)));
    const sending = sync.send();
    await new Promise((r) => setTimeout(r, 20));
    expect(calls).toEqual([]);
    await store.mark(pasted(1).id, 'na-nuvem');
    release();
    await otherTab;
    await sending;
    expect(calls.map((c) => c.url.split('/').at(-1))).toEqual([pasted(2).id]);
  });

  it('manda as que só estão aqui, uma por vez, das mais velhas, com os bytes e o tipo; elas ficam na nuvem', async () => {
    const { sync, store } = await setup();
    await store.restore([pasted(2), pasted(1), pasted(3, 'na-nuvem')]);
    await sync.send();
    expect(calls.map((c) => `${c.init.method} ${c.url}`)).toEqual([`PUT ${API}/v1/imagens/${pasted(1).id}`, `PUT ${API}/v1/imagens/${pasted(2).id}`]);
    expect((calls[0].init.headers as Record<string, string>)['Content-Type']).toBe('image/webp');
    expect((calls[0].init.headers as Record<string, string>)['Authorization']).toBe(`Bearer ${TOKEN}`);
    expect(await (calls[0].init.body as Blob).text()).toBe('bytes 1');
    expect((await store.all()).every((i) => i.estado === 'na-nuvem')).toBeTrue();
    expect(await store.unsent()).toBe(0);
    expect(sync.problem()).toBeNull();
  });

  it('fora da conta, nada sobe', async () => {
    const { sync, store } = await setup(false);
    await store.restore([pasted(1)]);
    await sync.send();
    expect(calls).toEqual([]);
  });

  it('o limite do dia para a fila por uma hora (sem insistir a cada rodada); pedir agora tenta de novo', async () => {
    const { sync, store } = await setup();
    await store.restore([pasted(1), pasted(2)]);
    answer = () => json({ erro: 'imagens-hoje', mensagem: 'Chegou ao limite de 30 imagens por dia.' }, 429);
    await sync.send();
    expect(calls.length).toBe(1);
    expect(sync.problem()?.code).toBe('imagens-hoje');
    expect(shortReason(sync.problem())).toBe('chegou ao limite de imagens do dia');
    await sync.send();
    await sync.send(Date.now() + 30 * 60_000);
    expect(calls.length).withContext('meia hora depois, ainda espera').toBe(1);
    answer = () => json({ id: 'x' }, 201);
    await sync.send(Date.now() + 61 * 60_000);
    expect(calls.length).toBe(3);
    expect(await store.unsent()).toBe(0);
    expect(sync.problem()).toBeNull();
    // e o retry (o botão, o Sair) não espera
    await store.restore([pasted(4)]);
    answer = () => json({ erro: 'imagens-hoje', mensagem: 'x' }, 429);
    await sync.send();
    sync.retry();
    answer = () => json({ id: 'x' }, 201);
    await sync.send();
    expect(await store.unsent()).toBe(0);
  });

  it('o que a nuvem nunca aceita fica recusado (só aqui) e a fila segue com as outras', async () => {
    const { sync, store } = await setup();
    await store.restore([pasted(1), pasted(2)]);
    answer = (url) => (url.includes(pasted(1).id) ? json({ erro: 'imagem-tipo', mensagem: 'Só imagens WebP, JPEG ou PNG.' }, 415) : json({ id: 'x' }, 201));
    await sync.send();
    expect((await store.get(pasted(1).id))?.estado).toBe('recusada');
    expect((await store.get(pasted(2).id))?.estado).toBe('na-nuvem');
    expect(await store.unsent()).withContext('a recusada só existe aqui').toBe(1);
    await sync.send();
    expect(calls.length).withContext('a recusada não vai de novo').toBe(2);
  });

  it('sem conexão: para, e a próxima rodada tenta de novo na hora', async () => {
    const { sync, store } = await setup();
    await store.restore([pasted(1)]);
    answer = () => Promise.reject(new TypeError('Failed to fetch'));
    await sync.send();
    expect(shortReason(sync.problem())).toBe('sem conexão');
    answer = () => json({ id: 'x' }, 201);
    await sync.send();
    expect(await store.unsent()).toBe(0);
  });

  it('a que a nuvem perdeu (apagada como solta) e está aqui volta para a fila e sobe de novo; a alheia e a ausente, não', async () => {
    const { sync, store } = await setup();
    const alheia = { ...pasted(3, 'na-nuvem'), alheia: true as const };
    await store.restore([pasted(1, 'na-nuvem'), alheia]);
    expect(await sync.lost([pasted(1).id, alheia.id, 'naoestaaqui' + 'x'.repeat(11)])).toBe(1);
    expect((await store.get(pasted(1).id))?.estado).toBe('local');
    expect((await store.get(alheia.id))?.estado).toBe('na-nuvem');
    await sync.send();
    expect(calls.map((c) => c.url)).toEqual([`${API}/v1/imagens/${pasted(1).id}`]);
  });

  it('duas chamadas ao mesmo tempo mandam cada imagem uma vez', async () => {
    const { sync, store } = await setup();
    await store.restore([pasted(1)]);
    await Promise.all([sync.send(), sync.send()]);
    expect(calls.length).toBe(1);
  });

  it('a que falta neste aparelho desce da nuvem, fica guardada (já na nuvem, com o tamanho) e não desce de novo', async () => {
    const { sync, store } = await setup();
    const png = await samplePng(300, 200);
    const id = 'deoutroaparelho' + 'y'.repeat(7);
    answer = () => new Response(png, { headers: { 'Content-Type': 'image/png' } });
    const url = await sync.fetch(id);
    expect(url).toMatch(/^blob:/);
    expect(calls.map((c) => `${c.init.method ?? 'GET'} ${c.url}`)).toEqual([`GET ${API}/v1/imagens/${id}`]);
    const stored = await store.get(id);
    expect(stored).toEqual(jasmine.objectContaining({ estado: 'na-nuvem', largura: 300, altura: 200, tipo: 'image/png' }));
    expect(await store.url(id)).toBe(url);
  });

  it('a de outra pessoa (a nuvem diz Imagem-Sua: 0) fica para mostrar, mas não conta como mural seu nem vai no backup', async () => {
    const { sync, store } = await setup();
    await store.ready;
    const png = await samplePng(120, 80);
    const id = 'deoutrapessoa' + 'y'.repeat(9);
    answer = () => new Response(png, { headers: { 'Content-Type': 'image/png', 'Imagem-Sua': '0' } });
    expect(await sync.fetch(id)).toMatch(/^blob:/);
    expect((await store.get(id))?.alheia).toBeTrue();
    expect(store.count()).toBe(0);
    expect(await store.forBackup()).toEqual([]);
    expect(await store.unsent()).toBe(0);
    expect(sync.publicUrl(id)).toBe(`${API}/v1/imagens/${id}`);
  });

  it('a que a nuvem não tem (ou não é sua) só é pedida de novo depois de um minuto', async () => {
    const { sync } = await setup();
    const id = 'naoestanuvem' + 'z'.repeat(10);
    answer = () => json({ erro: 'imagem-nao-encontrada', mensagem: 'x' }, 404);
    expect(await sync.fetch(id)).toBeNull();
    expect(await sync.fetch(id)).toBeNull();
    expect(calls.length).toBe(1);
    expect(await sync.fetch(id, Date.now() + 61_000)).toBeNull();
    expect(calls.length).toBe(2);
  });

  it('desce no máximo quatro ao mesmo tempo, e o mesmo id uma vez só', async () => {
    const { sync } = await setup();
    let open = 0;
    let most = 0;
    answer = async () => {
      open++;
      most = Math.max(most, open);
      await new Promise((r) => setTimeout(r, 20));
      open--;
      return json({ erro: 'imagem-nao-encontrada', mensagem: 'x' }, 404);
    };
    const ids = Array.from({ length: 10 }, (_, i) => `paralelo${String(i).padStart(2, '0')}` + 'w'.repeat(12));
    await Promise.all([...ids.map((id) => sync.fetch(id)), sync.fetch(ids[0])]);
    expect(calls.length).toBe(10);
    expect(most).toBe(4);
  });

  describe('muitas de uma vez (PLANO-GRANDES-VOLUMES.md)', () => {
    const id = (p: string, i: number) => `${p}${String(i).padStart(2, '0')}`.padEnd(22, 'k');
    const gate = () => {
      const open: (() => void)[] = [];
      answer = () => new Promise<Response>((r) => open.push(() => r(json({ erro: 'imagem-nao-encontrada', mensagem: 'x' }, 404))));
      return { one: async () => (open.shift()?.(), await new Promise((r) => setTimeout(r, 2))) };
    };

    it('a tela mais nova passa na frente; dentro dela, a ordem em que se pediu', async () => {
      const { sync } = await setup();
      const g = gate();
      const t = Date.now();
      const all = Array.from({ length: 8 }, (_, i) => sync.fetch(id('velha', i), t));
      const fresh = Array.from({ length: 2 }, (_, i) => sync.fetch(id('nova', i), t + 5_000));
      await new Promise((r) => setTimeout(r, 2));
      for (let i = 0; i < 12; i++) await g.one();
      await Promise.all([...all, ...fresh]);
      expect(calls.map((c) => c.url.split('/').at(-1)!.slice(0, 7))).toEqual(['velha00', 'velha01', 'velha02', 'velha03', 'nova00k', 'nova01k', 'velha04', 'velha05', 'velha06', 'velha07']);
    });

    it('a que saiu da tela antes da vez não desce, e não fica dada por perdida; a pedida de outro jeito desce sempre', async () => {
      const { sync } = await setup();
      const g = gate();
      const first = Array.from({ length: 4 }, (_, i) => sync.want(id('tela', i)));
      const gone = sync.want(id('rolou', 0));
      const kept = sync.want(id('rolou', 1));
      const both = sync.want(id('rolou', 2));
      const plain = sync.fetch(id('rolou', 2));
      gone.release();
      gone.release();
      both.release();
      await new Promise((r) => setTimeout(r, 2));
      for (let i = 0; i < 8; i++) await g.one();
      await Promise.all([...first.map((x) => x.url), gone.url, kept.url, both.url, plain]);
      expect(calls.map((c) => c.url.split('/').at(-1)!.slice(0, 7))).toEqual(['tela00k', 'tela01k', 'tela02k', 'tela03k', 'rolou01', 'rolou02']);
      // voltou para a tela: pede de novo, sem esperar o minuto
      const back = sync.want(id('rolou', 0));
      await new Promise((r) => setTimeout(r, 2));
      await g.one();
      await back.url;
      expect(calls.length).toBe(7);
      expect(sync.downloading()).toBeNull();
    });

    it('quem solta e pede de novo no meio da desistência ainda recebe a imagem', async () => {
      const { sync } = await setup();
      const png = await samplePng(30, 20);
      const open: (() => void)[] = [];
      answer = () => new Promise<Response>((r) => open.push(() => r(new Response(png, { headers: { 'Content-Type': 'image/png' } }))));
      const first = Array.from({ length: 4 }, (_, i) => sync.want(id('tela', i)));
      const before = sync.want(id('volta', 0));
      before.release();
      await new Promise((r) => setTimeout(r, 2));
      open.shift()!();
      // a vez dela chega sem ninguém querendo; a peça volta antes de a desistência se espalhar
      await first[0].url;
      const again = sync.want(id('volta', 0));
      for (let i = 0; i < 20 && !calls.some((c) => c.url.includes('volta')); i++) await new Promise((r) => setTimeout(r, 2));
      while (open.length) open.shift()!();
      expect(await again.url).toMatch(/^blob:/);
      await Promise.all(first.map((x) => x.url));
    });

    it('o "devagar" da nuvem espera e tenta de novo: a imagem não fica dada por perdida', async () => {
      const { sync } = await setup();
      sync.slowMs = 5;
      const png = await samplePng(30, 20);
      let n = 0;
      answer = () => (++n <= 2 ? json({ erro: 'imagens-devagar', mensagem: 'x' }, 429) : new Response(png, { headers: { 'Content-Type': 'image/png' } }));
      expect(await sync.fetch(id('devagar', 0))).toMatch(/^blob:/);
      expect(calls.length).toBe(3);
    });

    it('o andamento conta as que descem e as que sobem, e some no fim', async () => {
      const { sync, store } = await setup();
      const seen: string[] = [];
      answer = () => {
        seen.push(JSON.stringify(sync.uploading() ?? sync.downloading()));
        return json({ erro: 'imagem-nao-encontrada', mensagem: 'x' }, 404);
      };
      await Promise.all([0, 1, 2].map((i) => sync.fetch(id('desce', i))));
      expect(seen[0]).toBe('{"done":0,"total":3}');
      expect(sync.downloading()).toBeNull();
      seen.length = 0;
      answer = () => (seen.push(JSON.stringify(sync.uploading())), json({ id: 'x' }, 201));
      await store.restore([1, 2, 3, 4, 5].map((n) => pasted(n)));
      await sync.send();
      expect(seen[0]).toBe('{"done":0,"total":5}');
      expect(calls.length).toBe(8);
      expect(await store.unsent()).toBe(0);
      expect(sync.uploading()).toBeNull();
    });

    it('cada imagem guardada só acorda quem a espera', async () => {
      const { store } = await setup();
      await store.ready;
      const a = store.at(pasted(1).id);
      const b = store.at(pasted(2).id);
      const heard: string[] = [];
      const off = store.onChange((x) => heard.push(x));
      await store.restore([pasted(1)]);
      expect([a(), b()]).toEqual([1, 0]);
      expect(heard).toEqual([pasted(1).id]);
      off();
      await store.restore([pasted(2)]);
      expect([a(), b()]).toEqual([1, 1]);
      expect(heard.length).toBe(1);
    });
  });

  it('fora da conta, nada desce', async () => {
    const { sync } = await setup(false);
    expect(await sync.fetch('qualquerum' + 'q'.repeat(12))).toBeNull();
    expect(calls).toEqual([]);
  });
});
