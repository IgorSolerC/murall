import { Injectable, inject } from '@angular/core';
import { Backup } from './backup';
import { lookKey } from './category-looks';
import { CloudAccount } from './cloud-account';
import { todayISO } from './dates';
import { freshNote } from './fresh-note';
import { ImportQueue, LeftFile, LoteLanded, Lote, QueueDone, QueueRead } from './import-queue';
import { newNoteAudience } from './mural-config';
import { NoteBulk } from './note-bulk';
import { FileNote, NOTE_FILE_MAX, decodeText, isNoteFile, notesOfFile } from './note-files';
import { NoteFolders } from './note-folders';
import { LeftOut } from './left-out';
import { linkedAudience } from './note-links';
import { Audience, Review, newId } from './review';
import { ReviewStore } from './review-store';
import { Settings } from './settings';
import { intoGroupAsk, intoPublicGroupAsk } from './shared-group-ask';
import { SharedGroupsStore } from './shared-groups-store';
import { canWrite } from './shared-notes';
import { listWords, plural } from './text';
import { Confirm } from '../ui/confirm';
import type { LeftWhy } from '../ui/left-sheet';
import { QueueProgress } from '../ui/queue-progress';
import { Toasts } from '../ui/toast';

/** Onde as anotações de uma leva nascem. */
export interface NotePlace {
  /** O grupo (null: sem grupo). */
  category: string | null;
  /** A pasta (o id), dentro do grupo. */
  folder: string | null;
  /** Como o aviso fala do lugar: "em Trabalho", "no mural". */
  where: string;
}

interface Leva extends NotePlace {
  audience: Audience;
  /** A primeira anotação chegou: a parede vai até ela. */
  landed?: (first: Review) => void;
}

/** Os motivos de um arquivo não virar anotação, na ordem em que o "Ver quais" mostra. */
export const NOTE_LEFT: readonly LeftWhy[] = [
  { why: 'nao-texto', title: 'Não são .txt nem .md', text: 'O mural traz só arquivos de texto: .txt e .md. Uma pasta do computador não entra; abra e solte os arquivos dela.' },
  { why: 'nao-abriu', title: 'Não abriram', text: 'O navegador não conseguiu ler o arquivo como texto: ele pode estar quebrado, ou ser de outro tipo com o nome trocado.' },
  { why: 'grande', title: 'Grandes demais', text: `Passam de ${NOTE_FILE_MAX.toLocaleString('pt-BR')} letras. Divida o arquivo em partes menores para trazer.` },
  { why: 'parou', title: 'Não vieram: você parou', text: 'Ficaram na fila quando você tocou em Parar. Traga de novo para continuar.' },
];

/**
 * O que uma pessoa muda numa anotação: o Desfazer não apaga a que alguém (você, ou outra pessoa do grupo) já escreveu,
 * arrumou ou finalizou. Quem vê e a hora ficam de fora: entrar num grupo compartilhado os muda sozinho.
 */
function face(r: Review | undefined): string {
  if (!r) return '';
  // (campo a campo: a que volta da nuvem tem os outros noutra ordem, e a marca de quem compartilhou)
  return JSON.stringify([r.game.name, r.game.coverUrl, r.text, r.category, r.folder, r.tags, r.stock, r.paper, r.pattern, r.scribble, r.damage, r.completedAt, r.doneAt, r.noteRank]);
}

/** O aviso do fim: quantas chegaram e onde, e o que ficou de fora. `files`: os arquivos que deram anotação. */
export function broughtText(made: readonly Review[], files: number, places: readonly string[], left: readonly LeftFile[]): string {
  const n = (why: LeftFile['why'], one: string, many: string) => {
    const k = left.filter((l) => l.why === why).length;
    return k ? [`${k} ${k === 1 ? one : many}`] : [];
  };
  const out = [
    ...n('nao-texto', 'não é .txt nem .md', 'não são .txt nem .md'),
    ...n('nao-abriu', 'não abriu', 'não abriram'),
    ...n('grande', 'é grande demais', 'são grandes demais'),
    ...n('parou', 'não veio: você parou', 'não vieram: você parou'),
  ];
  const where = places.length === 1 ? places[0] : 'em lugares diferentes';
  // (o texto grande que virou várias: é dito, para ninguém estranhar a conta)
  const head = !made.length
    ? 'Nenhum arquivo virou anotação'
    : made.length === 1
      ? `“${made[0].game.name}” pregada ${where}`
      : files < made.length
        ? `${plural(files, 'arquivo virou', 'arquivos viraram')} ${made.length} anotações ${where}, porque passa de uma só`
        : `${made.length} anotações pregadas ${where}`;
  return `${head}${out.length ? ` (${listWords(out)})` : ''}.`;
}

/**
 * Os .txt e .md do computador viram anotações (PLANO-SOLTAR-NOTAS.md): soltos no mural (pages/wall-page.ts, com o soltar
 * da galeria) ou escolhidos no seletor. Entram na fila das imagens (core/import-queue.ts), são pregados em lotes, e o
 * aviso do fim tem o Desfazer de todos e o "Ver quais". Num grupo compartilhado, pergunta antes, como o editor, e cada
 * uma sobe pela fila de sempre (`SharedGroupsStore.adopt`).
 */
@Injectable({ providedIn: 'root' })
export class NoteImport {
  private readonly store = inject(ReviewStore);
  private readonly settings = inject(Settings);
  private readonly folders = inject(NoteFolders);
  private readonly groups = inject(SharedGroupsStore);
  private readonly account = inject(CloudAccount);
  private readonly backup = inject(Backup);
  private readonly bulk = inject(NoteBulk);
  private readonly confirm = inject(Confirm);
  private readonly toasts = inject(Toasts);
  private readonly leftOut = inject(LeftOut);

  private readonly queue = new ImportQueue<FileNote[], Review, Leva>({
    read: (file) => this.read(file),
    land: async (lote) => this.land(lote),
    full: () => false,
    done: (r) => this.done(r),
  });
  private readonly progress = new QueueProgress(this.queue, { title: (n) => (n === 1 ? 'Trazendo o texto' : `Trazendo ${n} textos`) });
  readonly running = this.queue.running;

  /** Como cada anotação chegou (o Desfazer só tira as que continuam assim). */
  private readonly faces = new Map<string, string>();
  /** Os arquivos que deram anotação e os lugares desta leva. */
  private files = 0;
  private places = new Set<string>();
  /** A hora da próxima anotação: cada uma um instante antes da anterior, para a primeira da lista ficar no alto. */
  private clock = 0;

  /** O grupo compartilhado em que você só lê: nada de novo entra nele por aqui. */
  readOnly(category: string | null): boolean {
    const g = this.groups.ofCategory(category);
    return !!g && !canWrite(g.papel);
  }

  /** Traz os arquivos para o lugar (a promessa acaba quando a fila esvazia). */
  async bring(list: FileList | readonly File[], place: NotePlace, landed?: (first: Review) => void): Promise<void> {
    const all = Array.from(list);
    const files = all.filter((f) => isNoteFile(f.name));
    const left: LeftFile[] = all.filter((f) => !files.includes(f)).map((f) => ({ name: f.name, why: 'nao-texto' }));
    if (!files.length) {
      this.toasts.show(all.length === 1 ? 'Isso não é um texto: traga um .txt ou .md.' : 'Nenhum desses arquivos é um texto: traga .txt ou .md.');
      return;
    }
    const audience = await this.audienceIn(place.category, files.length);
    if (!audience) return;
    this.progress.starting(files.length);
    if (!this.running()) this.clock = Date.now();
    return this.queue.add(files, { ...place, audience, landed }, left);
  }

  /**
   * Quem vê as novas: como o grupo pede, fora do Feed (muitas de uma vez não viram muitos posts). Num grupo
   * compartilhado, pergunta antes, uma vez só; null: não vão (a pessoa voltou, ou só lê o grupo).
   */
  private async audienceIn(category: string | null, n: number): Promise<Audience | null> {
    const audience = linkedAudience({ audience: newNoteAudience(this.settings.notesConfig(), category) });
    const g = this.groups.ofCategory(category);
    if (!g || !category) return audience;
    if (!canWrite(g.papel)) {
      this.toasts.show(`Em ${category} você só lê: quem cuida do grupo pode deixar você editar.`);
      return null;
    }
    const intoPublic = g.publico && audience === 'privada';
    const ask = intoPublic ? intoPublicGroupAsk(category, n) : intoGroupAsk(g, category, this.account.account()?.codigo ?? null, n);
    if (ask && !(await this.confirm.ask({ ...ask, confirm: n === 1 ? 'Pregar assim' : 'Pregar todas', cancel: 'Voltar', icon: null, tone: 'neutro' }))) return null;
    return intoPublic ? 'visivel' : audience;
  }

  private async read(file: File): Promise<QueueRead<FileNote[]>> {
    // (cada letra ocupa até 4 bytes: acima disso nem é lido)
    if (file.size > NOTE_FILE_MAX * 4) return { fail: 'grande' };
    const text = decodeText(new Uint8Array(await file.arrayBuffer()));
    if (text === null) return { fail: 'nao-abriu' };
    if (text.length > NOTE_FILE_MAX) return { fail: 'grande' };
    return { image: notesOfFile(file.name, text), bytes: text.length * 2 };
  }

  private land(lote: Lote<FileNote[], Leva>): LoteLanded<Review> {
    const { category, where, landed, audience } = lote.folder;
    // a pasta pode ter saído enquanto os arquivos eram lidos (aqui, ou noutro aparelho): elas ficam na raiz do grupo
    const live = this.folders.tree().live(lote.folder.folder);
    const folder = live && live.group === lookKey(category ?? '') ? live.id : null;
    const made: Review[] = [];
    for (const { title, text, tags } of lote.images.flat()) {
      const now = new Date(this.clock--).toISOString();
      const note = freshNote(title, { id: newId(), now, today: todayISO(), category, folder, text, tags, audience });
      if (note) made.push(note);
    }
    // de trás para a frente: a primeira fica no alto, e a cartolina sorteada de cada uma não repete a da vizinha
    for (const note of [...made].reverse()) {
      this.store.add(note);
      this.faces.set(note.id, face(this.store.get(note.id)));
    }
    this.files += lote.images.length;
    this.places.add(folder === lote.folder.folder ? where : category ? `em ${category}` : 'no mural');
    if (lote.first && made.length) landed?.(made[0]);
    return { made, left: [] };
  }

  private done({ made, left }: QueueDone<Review>): void {
    this.progress.ended();
    const text = broughtText(made, this.files, [...this.places], left);
    // (aqui, e não ao começar: a leva solta logo depois do Parar já espera na fila)
    this.files = 0;
    this.places = new Set();
    const see = left.length ? { label: 'Ver quais', run: () => this.leftOut.opened.set({ left, reasons: NOTE_LEFT }) } : undefined;
    if (!made.length) {
      this.toasts.show(text, see, 9000);
      return;
    }
    // como toda ficha nova pregada: o navegador não apaga o mural quando faltar espaço
    void this.backup.protect();
    this.toasts.show(text, { label: 'Desfazer', run: () => void this.undo(made) }, 9000, see);
  }

  /** Desfazer: saem as que ninguém mexeu desde então, também as que já subiram para um grupo compartilhado. */
  private async undo(made: readonly Review[]): Promise<void> {
    const untouched = () => made.filter((r) => face(this.store.get(r.id)) === this.faces.get(r.id)).map((r) => r.id);
    let { failed } = await this.bulk.removeNow(this.bulk.plan(untouched()));
    // a que estava subindo para o grupo bem agora volta quando a nuvem responde: sai também
    if (this.groups.moving()) {
      for (let i = 0; i < 60 && this.groups.moving(); i++) await new Promise((r) => setTimeout(r, 250));
      const again = untouched();
      if (again.length) failed = (await this.bulk.removeNow(this.bulk.plan(again))).failed ?? failed;
    }
    const stayed = made.filter((r) => this.store.get(r.id)).length;
    if (!stayed) return;
    const kept = plural(stayed, 'anotação ficou', 'anotações ficaram');
    const why = failed ?? (untouched().length ? 'não deu para apagar agora.' : `${stayed === 1 ? 'ela mudou' : 'elas mudaram'} depois de chegar.`);
    this.toasts.show(`${kept} no mural: ${why}`);
  }
}
