import { Injectable, Signal, WritableSignal, signal } from '@angular/core';
import { ImageProblem, MAX_BYTES, MAX_SIDE, PIXEL_MAX_BYTES, PIXEL_TYPE, hashOf, localImageId, localImageUrl, newImageId, shrinkImage } from './images';
import { storageFrozen } from './storage';

/** O banco do IndexedDB com as imagens coladas nas anotações (sai na limpeza do Sair: core/browser-reset.ts). */
export const IMAGES_DB = 'meu-mural:imagens';
const STORE = 'imagens';

/**
 * Uma imagem guardada neste aparelho: os bytes já encolhidos e o que se sabe deles. `estado` diz se
 * ela já está na nuvem (ver core/image-sync.ts): `local` ainda não subiu; `na-nuvem` subiu daqui ou
 * desceu de lá; `recusada`, a nuvem não aceitou de jeito nenhum (não tenta de novo, e só existe aqui).
 */
export interface StoredImage {
  id: string;
  blob: Blob;
  tipo: string;
  largura: number;
  altura: number;
  bytes: number;
  /** SHA-256 dos bytes: a mesma imagem colada de novo reaproveita o id. */
  hash: string;
  criada: string;
  estado: ImageState;
  /**
   * A pixel art da galeria impressa nesta imagem (a capa, ver core/pixel-cover.ts): o id da obra, para a folha da
   * galeria marcar a escolhida e a capa dizer o nome. Só deste aparelho (não sobe nem vai no backup).
   */
  pixel?: string;
  /**
   * De outra pessoa (de uma anotação compartilhada, ou do mural de quem você visita), baixada para mostrar:
   * não vai no backup baixado nem conta como mural seu.
   */
  alheia?: true;
}

export type ImageState = 'local' | 'na-nuvem' | 'recusada';

/** Uma imagem no backup baixado: os bytes em base64 (o backup é um JSON). */
export interface BackupImage {
  id: string;
  tipo: string;
  largura: number;
  altura: number;
  criada: string;
  dados: string;
}

const TYPES = ['image/webp', 'image/jpeg', 'image/png'];
/** O maior arquivo de pixel art que um backup traz de volta (os que passam do teto da nuvem também). */
const BACKUP_PIXEL_MAX = 64 * 1024 * 1024;

/**
 * As imagens coladas (PLANO-IMAGENS.md, rodada 2): encolhe, guarda no IndexedDB e devolve o endereço
 * que a tela mostra (um `blob:` desta aba). Sem conta, elas ficam só aqui (e no backup baixado), como o
 * resto do mural de quem nunca entrou.
 */
@Injectable({ providedIn: 'root' })
export class ImageStore {
  /** Sobe a cada imagem guardada aqui: quem procurou uma que faltava procura de novo. */
  readonly version = signal(0);
  /**
   * Muda quando esta imagem chega aqui, ou sai: quem a mostra ouve só ela. Com `version`, cada uma das 300 que chegam
   * acordava as 300 que esperam.
   */
  at(id: string): Signal<number> {
    let s = this.stamps.get(id);
    if (!s) this.stamps.set(id, (s = signal(0)));
    return s;
  }
  private readonly stamps = new Map<string, WritableSignal<number>>();
  private readonly listeners = new Set<(id: string) => void>();

  /** Avisa cada imagem que chega aqui (ou sai); devolve como parar de ouvir. */
  onChange(listener: (id: string) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private changed(ids: readonly string[]): void {
    this.version.update((v) => v + 1);
    for (const id of ids) {
      this.stamps.get(id)?.update((n) => n + 1);
      for (const l of this.listeners) l(id);
    }
  }

  /** Quantas estão guardadas aqui (o mural de ninguém com imagens tem conteúdo: ver core/cloud-sync.ts). */
  readonly count = signal(0);
  private database: Promise<IDBDatabase> | undefined;
  /** Os endereços `blob:` já feitos nesta aba, por id. */
  private readonly urls = new Map<string, string>();
  /** A contagem lida pela primeira vez (ao criar, nunca no nível do módulo; depois dos campos de cima). */
  readonly ready: Promise<void> = this.recount();

  /** Encolhe e guarda a imagem colada; devolve a guardada (a mesma de antes, se já estava aqui). */
  async add(file: Blob): Promise<StoredImage> {
    const shrunk = await shrinkImage(file);
    // a página está recarregando para limpar o navegador (ver core/browser-reset.ts): nada se grava
    if (storageFrozen()) throw new ImageProblem('O Murall está recarregando. Cole a imagem de novo daqui a pouco.');
    const hash = await hashOf(shrunk.blob);
    return this.keepOnce(hash, () => ({ id: newImageId(), blob: shrunk.blob, tipo: shrunk.tipo, largura: shrunk.largura, altura: shrunk.altura, bytes: shrunk.blob.size, hash, criada: new Date().toISOString(), estado: 'local' }));
  }

  /**
   * Guarda um PNG feito pelo próprio Murall (a pixel art de capa, core/pixel-cover.ts) como está, sem encolher: o
   * WebP borraria as bordas dos pontos. Ele já vem no tamanho e no teto que a nuvem confere (900 px e 200 KB).
   */
  async addPng(blob: Blob, largura: number, altura: number, pixel?: string): Promise<StoredImage> {
    if (blob.type !== 'image/png' || blob.size > MAX_BYTES || Math.max(largura, altura) > MAX_SIDE) throw new ImageProblem('Essa imagem não coube. Tente outra.');
    if (storageFrozen()) throw new ImageProblem('O Murall está recarregando. Tente de novo daqui a pouco.');
    const hash = await hashOf(blob);
    return this.keepOnce(hash, () => ({ id: newImageId(), blob, tipo: 'image/png', largura, altura, bytes: blob.size, hash, criada: new Date().toISOString(), estado: 'local', ...(pixel ? { pixel } : {}) }));
  }

  /**
   * Guarda o arquivo de uma pixel art (`.pxmurall`, PLANO-ASEPRITE.md), como está. Com `id` (a conversão de uma obra de
   * antes, que dá o mesmo id em todo aparelho da conta), guarda com ele; sem, o mesmo desenho reaproveita o que já está.
   * O que passa do teto da nuvem fica só aqui (`recusada`).
   */
  async addFile(bytes: Uint8Array<ArrayBuffer>, largura: number, altura: number, id?: string): Promise<StoredImage> {
    if (storageFrozen()) throw new ImageProblem('O Murall está recarregando. Tente de novo daqui a pouco.');
    const blob = new Blob([bytes], { type: PIXEL_TYPE });
    const hash = await hashOf(blob);
    const image = (): StoredImage => ({ id: id ?? newImageId(), blob, tipo: PIXEL_TYPE, largura, altura, bytes: blob.size, hash, criada: new Date().toISOString(), estado: blob.size > PIXEL_MAX_BYTES ? 'recusada' : 'local' });
    if (!id) return this.keepOnce(hash, image);
    const had = await this.get(id);
    if (had) return had;
    const made = image();
    await this.write(await this.open(), (store) => store.put(made));
    this.changed([made.id]);
    this.count.update((n) => n + 1);
    return made;
  }

  /**
   * A imagem de outra pessoa (de uma anotação compartilhada) vira sua: os mesmos bytes com um id novo, que
   * sobe como sua (PLANO-IMAGENS.md, decisão D3). Colada numa anotação sua, ela não some quando você sai
   * da compartilhada. A que já é sua volta como está; a que não está aqui (ou com a página congelada), null.
   */
  async adopt(id: string): Promise<StoredImage | null> {
    const theirs = await this.get(id);
    if (!theirs?.alheia) return theirs;
    if (storageFrozen()) return null;
    const { alheia: _, ...rest } = theirs;
    return this.keepOnce(theirs.hash, () => ({ ...rest, id: newImageId(), criada: new Date().toISOString(), estado: 'local' }));
  }

  /** A fila de `keepOnce`: uma de cada vez. */
  private keeping: Promise<unknown> = Promise.resolve();

  /**
   * Guarda uma imagem nova, sua, se ainda não há uma sua com estes bytes (a de outra pessoa com a mesma
   * foto não serve: ela some quando você sai da compartilhada); senão, devolve a que já está. Uma de cada
   * vez: dois colares juntos da mesma imagem não guardam duas.
   */
  private keepOnce(hash: string, make: () => StoredImage): Promise<StoredImage> {
    const job = this.keeping.then(async () => {
      const db = await this.open();
      const same = await request<StoredImage[]>(db.transaction(STORE).objectStore(STORE).index('hash').getAll(hash));
      const own = same.find((i) => !i.alheia);
      if (own) return own;
      const image = make();
      await this.write(db, (store) => store.put(image));
      this.changed([image.id]);
      this.count.update((n) => n + 1);
      return image;
    });
    this.keeping = job.catch(() => undefined);
    return job;
  }

  /** As que ainda não subiram para a nuvem, das mais velhas para as mais novas. */
  async pending(): Promise<StoredImage[]> {
    return (await this.all()).filter((i) => i.estado === 'local').sort((a, b) => a.criada.localeCompare(b.criada));
  }

  /** Muda o estado de uma guardada (subiu, ou a nuvem recusou). */
  async mark(id: string, estado: ImageState): Promise<void> {
    if (storageFrozen()) return;
    const image = await this.get(id);
    if (!image || image.estado === estado) return;
    await this.write(await this.open(), (store) => store.put({ ...image, estado }));
    // quem mostra onde ela está (a folha da imagem) olha de novo
    this.version.update((v) => v + 1);
  }

  /** Guarda a que desceu da nuvem (de outro aparelho, ou de outra pessoa: `alheia`), já como `na-nuvem`. */
  async fromCloud(id: string, blob: Blob, largura: number, altura: number, alheia = false): Promise<void> {
    if (storageFrozen() || (await this.get(id))) return;
    const image: StoredImage = {
      id,
      blob,
      tipo: blob.type,
      largura,
      altura,
      bytes: blob.size,
      hash: await hashOf(blob),
      criada: new Date().toISOString(),
      estado: 'na-nuvem',
      ...(alheia ? { alheia: true as const } : {}),
    };
    await this.write(await this.open(), (store) => store.put(image));
    this.changed([id]);
    if (!alheia) this.count.update((n) => n + 1);
  }

  /** A imagem guardada aqui, ou null. */
  async get(id: string): Promise<StoredImage | null> {
    try {
      const db = await this.open();
      return (await request<StoredImage | undefined>(db.transaction(STORE).objectStore(STORE).get(id))) ?? null;
    } catch {
      return null;
    }
  }

  /** O endereço para mostrar a imagem nesta aba (`blob:`), ou null se ela não está neste aparelho. */
  async url(id: string): Promise<string | null> {
    const known = this.urls.get(id);
    if (known) return known;
    const image = await this.get(id);
    if (!image) return null;
    const url = this.urls.get(id) ?? URL.createObjectURL(image.blob);
    this.urls.set(id, url);
    return url;
  }

  /** Quantas estão só neste aparelho (não subiram, ou a nuvem recusou): sair da conta as leva junto. */
  async unsent(): Promise<number> {
    return (await this.all()).filter((i) => i.estado !== 'na-nuvem').length;
  }

  /** Tira a imagem deste aparelho (apagada em Ajustes › Imagens). */
  async remove(id: string): Promise<void> {
    if (storageFrozen()) return;
    const image = await this.get(id);
    if (!image) return;
    await this.write(await this.open(), (store) => store.delete(id));
    const url = this.urls.get(id);
    if (url) URL.revokeObjectURL(url);
    this.urls.delete(id);
    this.changed([id]);
    if (!image.alheia) this.count.update((n) => Math.max(0, n - 1));
  }

  /** Todas as guardadas aqui (para o backup baixado). */
  async all(): Promise<StoredImage[]> {
    try {
      const db = await this.open();
      return await request<StoredImage[]>(db.transaction(STORE).objectStore(STORE).getAll());
    } catch {
      return [];
    }
  }

  /** As guardadas aqui, para irem no backup baixado (nunca no mural da nuvem: elas sobem à parte). */
  async forBackup(): Promise<BackupImage[]> {
    // as de outras pessoas (só baixadas para mostrar) ficam de fora
    const all = (await this.all()).filter((i) => !i.alheia);
    return Promise.all(
      all.map(async (i) => ({ id: i.id, tipo: i.tipo, largura: i.largura, altura: i.altura, criada: i.criada, dados: toBase64(new Uint8Array(await i.blob.arrayBuffer())) })),
    );
  }

  /**
   * As imagens de um backup restaurado (o campo `imagens` do JSON): as que servem e ainda não estão aqui
   * entram. Devolve quantas entraram.
   */
  async fromBackup(object: unknown): Promise<number> {
    const raw = (object as { imagens?: unknown } | null)?.imagens;
    if (!Array.isArray(raw)) return 0;
    const images: StoredImage[] = [];
    for (const item of raw.slice(0, 20_000) as Partial<BackupImage>[]) {
      const { id, tipo, largura, altura, criada, dados } = item ?? {};
      if (typeof id !== 'string' || !localImageId(localImageUrlSafe(id))) continue;
      const art = tipo === PIXEL_TYPE;
      if (typeof tipo !== 'string' || (!art && !TYPES.includes(tipo)) || typeof dados !== 'string' || dados.length > ((art ? BACKUP_PIXEL_MAX : MAX_BYTES) * 4) / 3 + 8) continue;
      if (!Number.isInteger(largura) || !Number.isInteger(altura) || largura! < 1 || altura! < 1 || Math.max(largura!, altura!) > (art ? 16_384 : MAX_SIDE)) continue;
      let bytes: Uint8Array<ArrayBuffer>;
      try {
        bytes = fromBase64(dados);
      } catch {
        continue;
      }
      const blob = new Blob([bytes], { type: tipo });
      images.push({ id, blob, tipo, largura: largura!, altura: altura!, bytes: blob.size, hash: await hashOf(blob), criada: typeof criada === 'string' ? criada : new Date().toISOString(), estado: art && blob.size > PIXEL_MAX_BYTES ? 'recusada' : 'local' });
    }
    const before = (await this.all()).length;
    await this.restore(images);
    return (await this.all()).length - before;
  }

  /** Guarda as que vieram de fora (um backup restaurado), sem trocar as que já estão aqui. */
  async restore(images: readonly StoredImage[]): Promise<void> {
    if (images.length === 0 || storageFrozen()) return;
    const db = await this.open();
    const known = new Set(await request<IDBValidKey[]>(db.transaction(STORE).objectStore(STORE).getAllKeys()));
    const fresh = images.filter((i) => !known.has(i.id));
    if (fresh.length === 0) return;
    await this.write(db, (store) => fresh.forEach((i) => store.put(i)));
    this.changed(fresh.map((i) => i.id));
    this.count.update((n) => n + fresh.length);
  }

  /** Conta de novo: as que outra aba guardou não passam por aqui (ver `firstSync` em core/cloud-sync.ts). */
  async recount(): Promise<void> {
    try {
      const db = await this.open();
      this.count.set((await request<StoredImage[]>(db.transaction(STORE).objectStore(STORE).getAll())).filter((i) => !i.alheia).length);
    } catch {
      this.count.set(0);
    }
  }

  private open(): Promise<IDBDatabase> {
    if (!this.database) {
      this.database = new Promise<IDBDatabase>((resolve, reject) => {
        if (typeof indexedDB === 'undefined') return reject(new ImageProblem('Este navegador não deixa guardar imagens (aba anônima?).'));
        const req = indexedDB.open(IMAGES_DB, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' }).createIndex('hash', 'hash');
        req.onsuccess = () => {
          // a limpeza do Sair apaga o banco: esta aba solta a conexão para não segurar
          req.result.onversionchange = () => {
            req.result.close();
            this.database = undefined;
          };
          resolve(req.result);
        };
        req.onerror = () => reject(new ImageProblem('Este navegador não deixa guardar imagens (aba anônima?).'));
        req.onblocked = () => reject(new ImageProblem('Feche as outras abas do Murall e tente de novo.'));
      }).catch((error) => {
        this.database = undefined;
        throw error;
      });
    }
    return this.database;
  }

  private write(db: IDBDatabase, put: (store: IDBObjectStore) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.oncomplete = () => resolve();
      // sem espaço (o navegador cheio) ou outro erro: a imagem não entra, e o texto fica sem ela
      const fail = () => reject(new ImageProblem('O navegador não deixou guardar a imagem. Libere espaço e tente de novo.'));
      tx.onabort = fail;
      tx.onerror = fail;
      put(tx.objectStore(STORE));
    });
  }
}

function request<T>(req: IDBRequest): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result as T);
    req.onerror = () => reject(req.error);
  });
}

/** O endereço de um id que veio de fora, ou '' se ele não é um id (sem lançar). */
function localImageUrlSafe(id: string): string {
  try {
    return localImageUrl(id);
  } catch {
    return '';
  }
}

function toBase64(bytes: Uint8Array): string {
  let text = '';
  // em pedaços: um String.fromCharCode com 100 mil argumentos estoura a pilha
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const raw = atob(text);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
