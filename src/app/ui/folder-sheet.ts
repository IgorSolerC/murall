import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import type { LucideIconData } from 'lucide-angular';
import { stickerIcon } from '../core/folder-art';
import {
  DEFAULT_FOLDER_COLOR,
  FOLDER_COLORS,
  FOLDER_DECORS,
  FOLDER_STICKERS,
  FolderColor,
  FolderDecor,
  FolderLook,
  FolderLookField,
  FolderLookPatch,
  FolderSticker,
  MAX_FOLDER_STICKERS,
  folderLookKey,
  patchFolderLook,
  sanitizeFolderLook,
} from '../core/folder-looks';
import { NoteFolder, cleanFolderName, lookedFolder } from '../core/folders';
import { LABEL_MAX } from '../core/note-labels';
import { plural } from '../core/text';
import { BackdropClose, OwnCancel } from './backdrop-close';
import { Confirm } from './confirm';
import { FolderCard, FolderCardInfo } from './folder-card';
import { ICON, IconModule } from './icons';
import { mediaSignal } from './media';
import { SaveKey } from './save-key';
import { Toasts } from './toast';
import { WindowGrid } from './window-grid';

/** As etiquetas da folha. */
export type FolderSheetProp = 'cor' | 'enfeite' | 'adesivos' | 'vista' | 'pendentes';

/** Uma vista do que está dentro da pasta (a do mural dela). */
export interface FolderSheetView {
  value: string;
  label: string;
  icon: LucideIconData;
}

/** O campo do visual que cada etiqueta escolhe. */
const FIELD: Record<FolderSheetProp, FolderLookField> = { cor: 'color', enfeite: 'decor', adesivos: 'stickers', vista: 'view', pendentes: 'pending' };
const PROPS = Object.keys(FIELD) as FolderSheetProp[];

/** O que vale para uma pasta e para várias. */
interface FolderSheetBase {
  /** "nota"/"notas", "recorte"/"recortes", "pixel art"/"pixel arts". */
  units?: readonly [string, string];
  /** As vistas do mural da pasta (sem: a folha não tem a etiqueta Vista). */
  views?: readonly FolderSheetView[];
  /** O nome da vista que vale sem escolher (a do grupo, ou a do mural). */
  inherited?: string;
  /** O que mora na pasta se finaliza (as anotações): a etiqueta Pendentes (PLANO-PASTAS-PENDENTES.md, D4). */
  pending?: boolean;
  /** A linha do pé (quem vê a pasta assim). */
  note?: string;
}

/** O que a página entrega ao abrir: a pasta, o que ela mostra e como gravar. */
export interface FolderSheetOpen extends FolderSheetBase {
  folder: NoteFolder;
  /** O que espia na pasta e a conta (a mesma da parede). */
  info: FolderCardInfo;
  /** O nome de uma irmã com o nome escrito (o Salvar para e avisa), ou null. */
  clash: (name: string) => string | null;
  /** A pasta como ela está agora (o que outra pessoa ou outro aparelho mudou enquanto a folha estava aberta). */
  current: () => NoteFolder | undefined;
  /** Grava (o nome e o visual): devolve o Desfazer, ou null se nada mudou (ou não pode). */
  apply: (change: { name?: string; look: FolderLook | undefined }) => (() => void) | null;
}

/** Várias pastas de uma vez (PLANO-ESTETICA-EM-MASSA.md, 2): as marcadas, e como gravar só o que se mexeu. */
export interface FolderSheetMany extends FolderSheetBase {
  folders: readonly NoteFolder[];
  /** O que espia em cada uma e a conta: só se pergunta da que está à vista (podem ser milhares). */
  info: (f: NoteFolder) => FolderCardInfo;
  apply: (patch: FolderLookPatch) => { changed: number; undo: () => void } | null;
}

/**
 * Customizar uma pasta (PLANO-PASTAS-CUSTOMIZADAS.md, 4): o Customizar… do menu da pasta nos três murais que têm
 * pastas. O leiaute da folha do recorte da Wishlist e da pixel art (o mesmo arquivo, `wish-adder.scss`), com a faixa
 * de cima no papel da pasta e, na mesa, a pasta ao vivo como ela fica na parede. Nos campos: o Nome e a fileira de
 * etiquetas do editor das anotações (Cor, Enfeite, Adesivos, Vista e, nas anotações, Pendentes), cada uma abrindo a parte dela embaixo; o
 * enfeite se escolhe pelas próprias pastas desenhadas (como os jeitos da pixel art), e os Adesivos (com qualquer
 * enfeite, PLANO-PASTAS-CUSTOMIZADAS.md, 9) na cartela com os doze.
 *
 * A folha só escolhe: quem abre grava (`apply`, da página do dono: a parede é a mesma da visita e não importa nada
 * que escreve). Salvar grava só o que mudou, com o Desfazer; fechar com algo mudado pergunta antes.
 *
 * A mesma folha serve para várias pastas marcadas (`openMany`, PLANO-ESTETICA-EM-MASSA.md): sem o Nome, com todas
 * na mesa. O que elas têm igual aparece escolhido; o que difere diz "Várias" e fica como está em cada uma até alguém
 * escolher, e "Deixar como está" volta atrás.
 */
@Component({
  selector: 'app-folder-sheet',
  imports: [BackdropClose, OwnCancel, FolderCard, IconModule, SaveKey, WindowGrid],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './folder-sheet.html',
  // o leiaute da folha da Wishlist, o mesmo arquivo (não uma cópia), e o que muda nesta por cima
  styleUrls: ['./wish-adder.scss', './folder-sheet.scss'],
})
export class FolderSheet {
  private readonly confirm = inject(Confirm);
  private readonly toasts = inject(Toasts);
  private readonly sanitizer = inject(DomSanitizer);

  protected readonly CloseIcon = ICON.fechar;
  protected readonly SaveIcon = ICON.pronto;
  protected readonly DoneIcon = ICON.pronto;
  protected readonly UndoIcon = ICON.desfazer;
  protected readonly nameMax = LABEL_MAX;
  /** No celular, as pastas da mesa correm para o lado. */
  protected readonly narrow = mediaSignal('(max-width: 600px)');
  protected readonly cell = [124, 116] as const;
  protected readonly colors = FOLDER_COLORS;
  protected readonly maxStickers = MAX_FOLDER_STICKERS;

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** O que a página deu ao abrir (null: fechada). */
  protected readonly ctx = signal<FolderSheetOpen | FolderSheetMany | null>(null);
  /** A pasta da folha, quando é uma só (a de sempre, com o nome); null com várias. */
  protected readonly one = computed<FolderSheetOpen | null>(() => {
    const c = this.ctx();
    return c && 'folder' in c ? c : null;
  });
  /** As pastas da folha: a de sempre, ou as marcadas. */
  protected readonly items = computed<readonly NoteFolder[]>(() => {
    const c = this.ctx();
    return !c ? [] : 'folder' in c ? [c.folder] : c.folders;
  });
  /** O que espia em cada pasta, perguntado uma vez. */
  private readonly infos = new Map<string, FolderCardInfo>();
  protected infoOf(f: NoteFolder): FolderCardInfo {
    const c = this.ctx();
    let info = this.infos.get(f.id);
    if (!info) this.infos.set(f.id, (info = !c ? { notes: 0, folders: 0, peek: [] } : 'folder' in c ? c.info : c.info(f)));
    return info;
  }
  protected readonly title = computed(() => (this.ctx() && !this.one() ? `Customizar ${this.items().length} pastas` : 'Customizar pasta'));
  /** As etiquetas em que as pastas diferem (com uma só, nenhuma). */
  private readonly differ = computed<ReadonlySet<FolderSheetProp>>(() => {
    const looks = this.items().map((f) => f.look);
    return new Set(PROPS.filter((p) => looks.some((l) => folderLookKey(l, FIELD[p]) !== folderLookKey(looks[0], FIELD[p]))));
  });
  /** As etiquetas em que a pessoa já escolheu (as que diferem só valem para todas depois disso). */
  private readonly touched = signal<ReadonlySet<FolderSheetProp>>(new Set());
  /** As que ainda dizem "Várias": as pastas diferem e ninguém escolheu. */
  protected readonly mixed = computed<ReadonlySet<FolderSheetProp>>(() => new Set([...this.differ()].filter((p) => !this.touched().has(p))));
  protected readonly name = signal('');
  protected readonly color = signal<FolderColor>(DEFAULT_FOLDER_COLOR);
  /** O enfeite (null: nenhum). */
  protected readonly decor = signal<FolderDecor | null>(null);
  /** A vista do que está dentro (null: a do grupo). */
  protected readonly view = signal<string | null>(null);
  /** Os adesivos colados, na ordem em que foram escolhidos. */
  protected readonly stickers = signal<FolderSticker[]>([]);
  /** A pasta conta as pendentes de dentro. */
  protected readonly pending = signal(false);
  /** A etiqueta aberta (a parte dela logo embaixo da fileira), ou nenhuma. */
  protected readonly prop = signal<FolderSheetProp | null>(null);
  /** Tentou salvar com o nome de uma irmã. */
  protected readonly attempted = signal(false);
  private askingDiscard = false;

  /** Só o que mudou: onde as pastas diferem, o que se escolheu; onde são iguais, o que ficou diferente do que elas têm. */
  protected readonly patch = computed<FolderLookPatch>(() => {
    const base = this.items()[0]?.look;
    const all: Required<FolderLookPatch> = { color: this.color(), decor: this.decor(), stickers: this.stickers(), view: this.view(), pending: this.pending() };
    const chosen = patchFolderLook(undefined, all);
    const changed = (p: FolderSheetProp) => (this.differ().has(p) ? this.touched().has(p) : folderLookKey(chosen, FIELD[p]) !== folderLookKey(base, FIELD[p]));
    return Object.fromEntries(PROPS.filter(changed).map((p) => [FIELD[p], all[FIELD[p]]])) as FolderLookPatch;
  });

  /** As pastas como vão ficar na parede (as da mesa). */
  protected readonly previews = computed(() => {
    const patch = this.patch();
    const name = this.one() ? cleanFolderName(this.name()) : '';
    return this.items().map((f) => ({ ...lookedFolder(f, sanitizeFolderLook(patchFolderLook(f.look, patch), f.group)), name: name || f.name }));
  });

  /** Cada enfeite desenhado numa pasta com o nome dele, na cor escolhida (a primeira, sem enfeite); os adesivos
   *  colados ficam só na pasta da mesa, para o enfeite aparecer inteiro na opção. */
  protected readonly decorOptions = computed(() => {
    const f = this.items()[0];
    if (!f) return [];
    const color = this.color();
    const base = (decor: FolderDecor | null, name: string): NoteFolder => {
      const look = sanitizeFolderLook({ color, ...(decor ? { decor } : {}) }, f.group);
      // um id só da opção: o da pasta de verdade fica só na parede (e na mesa)
      return { id: `${f.id}-${decor ?? 'nenhum'}`, group: f.group, name, parent: null, ...(look ? { look } : {}) };
    };
    return [{ id: null as FolderDecor | null, label: 'Nenhum', folder: base(null, 'Nenhum') }, ...FOLDER_DECORS.map((d) => ({ id: d.id as FolderDecor | null, label: d.label, folder: base(d.id, d.label) }))];
  });

  /** As opções de enfeite com a conta da pasta, sem as de dentro espiando (o enfeite aparece sozinho). */
  protected readonly optionInfo = computed<FolderCardInfo>(() => {
    const f = this.items()[0];
    const info = f && this.infoOf(f);
    return { notes: info?.notes ?? 0, folders: info?.folders ?? 0, peek: [] };
  });

  /** Os doze adesivos da cartela, desenhados. */
  protected readonly stickerOptions = FOLDER_STICKERS.map((s) => ({ ...s, art: this.trust(stickerIcon(s.id)) }));

  /** A irmã com o nome escrito, ou null. */
  protected readonly clash = computed(() => {
    const c = this.one();
    const clean = cleanFolderName(this.name());
    if (!c || !clean || clean === c.folder.name) return null;
    return c.clash(clean);
  });

  protected readonly props = computed(() => {
    const color = FOLDER_COLORS.find((c) => c.id === this.color())?.label ?? 'Manilha';
    const decor = this.decor();
    const mixed = this.mixed();
    const decorLabel = mixed.has('enfeite') ? 'Enfeite: vários' : decor ? (FOLDER_DECORS.find((d) => d.id === decor)?.label ?? 'Enfeite') : null;
    const stickers = this.stickers().length;
    const manyStickers = mixed.has('adesivos');
    const manyColors = mixed.has('cor');
    const out: { id: FolderSheetProp; name: string; icon: LucideIconData; value: string; spoken: string; filled: boolean }[] = [
      { id: 'cor', name: 'Cor', icon: ICON.paleta, value: manyColors ? 'Cor: várias' : `Cor: ${color}`, spoken: manyColors ? 'várias' : color, filled: true },
      {
        id: 'enfeite',
        name: 'Enfeite',
        icon: ICON.brilho,
        value: decorLabel ?? 'Enfeite',
        spoken: mixed.has('enfeite') ? 'vários' : (decorLabel ?? 'nenhum'),
        filled: !!decorLabel,
      },
      {
        id: 'adesivos',
        name: 'Adesivos',
        icon: ICON.adesivo,
        value: manyStickers ? 'Adesivos: vários' : stickers ? `Adesivos: ${stickers}` : 'Adesivos',
        spoken: manyStickers ? 'vários' : stickers ? `${stickers} colado${stickers > 1 ? 's' : ''}` : 'nenhum',
        filled: manyStickers || !!stickers,
      },
    ];
    const views = this.ctx()?.views;
    if (views?.length) {
      const v = views.find((x) => x.value === this.view());
      const inherited = this.ctx()?.inherited;
      out.push({
        id: 'vista',
        name: 'Vista',
        icon: v?.icon ?? ICON.completas,
        value: mixed.has('vista') ? 'Vista: várias' : v ? `Vista: ${v.label}` : 'Vista',
        spoken: mixed.has('vista') ? 'várias' : v ? v.label : `como o grupo${inherited ? `, ${inherited}` : ''}`,
        filled: mixed.has('vista') || !!v,
      });
    }
    if (this.ctx()?.pending) {
      const many = mixed.has('pendentes');
      const on = this.pending();
      out.push({
        id: 'pendentes',
        name: 'Pendentes',
        icon: ICON.emAndamento,
        value: many ? 'Pendentes: várias' : on ? 'Pendentes: contando' : 'Pendentes',
        spoken: many ? 'várias' : on ? 'conta as pendentes' : 'não conta',
        filled: many || on,
      });
    }
    return out;
  });
  protected readonly propNames: Record<FolderSheetProp, string> = { cor: 'Cor', enfeite: 'Enfeite', adesivos: 'Adesivos', vista: 'Vista', pendentes: 'Pendentes' };
  protected readonly PendingIcon = ICON.emAndamento;

  private trust(svg: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(svg);
  }

  /** Abre a folha com a pasta (o nome e o visual dela de agora). */
  open(ctx: FolderSheetOpen): void {
    this.show(ctx);
  }

  /** Abre a folha com várias pastas (com uma só marcada, quem chama abre a dela, com o nome). */
  openMany(ctx: FolderSheetMany): void {
    if (ctx.folders.length) this.show(ctx);
  }

  private show(ctx: FolderSheetOpen | FolderSheetMany): void {
    this.infos.clear();
    this.ctx.set(ctx);
    this.name.set(this.one()?.folder.name ?? '');
    this.touched.set(new Set());
    for (const p of PROPS) this.load(p);
    this.prop.set(null);
    this.attempted.set(false);
    this.dialog().nativeElement.showModal();
    if (matchMedia('(pointer: fine)').matches) setTimeout(() => this.dialog().nativeElement.querySelector<HTMLElement>('#pasta-nome, .prop')?.focus());
  }

  /** A etiqueta como as pastas a têm: o valor de todas, ou o de sempre, quando elas diferem. */
  private load(p: FolderSheetProp): void {
    const look = this.differ().has(p) ? undefined : this.items()[0]?.look;
    if (p === 'cor') this.color.set(look?.color ?? DEFAULT_FOLDER_COLOR);
    else if (p === 'enfeite') this.decor.set(look?.decor ?? null);
    else if (p === 'adesivos') this.stickers.set([...(look?.stickers ?? [])]);
    else if (p === 'pendentes') this.pending.set(!!look?.pending);
    else this.view.set(look?.view ?? null);
  }

  private touch(p: FolderSheetProp): void {
    this.touched.update((t) => new Set(t).add(p));
  }

  /** "Deixar como está": a etiqueta volta ao que cada pasta tem. */
  protected keep(p: FolderSheetProp): void {
    this.touched.update((t) => new Set([...t].filter((x) => x !== p)));
    this.load(p);
    // o botão some: o foco fica na etiqueta
    setTimeout(() => this.dialog().nativeElement.querySelector<HTMLElement>(`.prop[data-prop="${p}"]`)?.focus());
  }

  /** A etiqueta mexida, com várias pastas: dá para deixar como está. */
  protected canKeep(p: FolderSheetProp): boolean {
    return !this.one() && FIELD[p] in this.patch();
  }

  close(): void {
    this.dialog().nativeElement.close();
  }

  /** Fechou (o evento chega depois do close): esvazia, a não ser que ela já tenha aberto de novo nesse meio-tempo. */
  protected closed(): void {
    const dialog = this.dialog().nativeElement;
    if (dialog.open) return;
    const id = this.items()[0]?.id;
    const many = !this.one();
    this.ctx.set(null);
    // várias: o foco já voltou para o botão da tira; só o do menu, que sumiu, vai para a pasta
    if (many && document.activeElement !== document.body) return;
    // o foco volta para a pasta na parede (o item do menu que abriu a folha já não existe)
    if (id) {
      const card = Array.from(document.querySelectorAll<HTMLElement>(`app-folder-card[data-pasta="${CSS.escape(id)}"]`)).find((el) => !dialog.contains(el));
      card?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    }
  }

  protected pickColor(c: FolderColor): void {
    this.color.set(c);
    this.touch('cor');
  }

  protected pickDecor(d: FolderDecor | null): void {
    this.decor.set(d);
    this.touch('enfeite');
  }

  protected pickView(v: string | null): void {
    this.view.set(v);
    this.touch('vista');
  }

  protected pickPending(on: boolean): void {
    this.pending.set(on);
    this.touch('pendentes');
  }

  /** Cola ou descola um adesivo (até três, na ordem em que foram colados). */
  protected toggleSticker(id: FolderSticker): void {
    this.stickers.update((list) => (list.includes(id) ? list.filter((s) => s !== id) : list.length < MAX_FOLDER_STICKERS ? [...list, id] : list));
    this.touch('adesivos');
  }

  /** Com adesivos diferentes em cada pasta: descola os de todas. */
  protected dropStickers(): void {
    this.stickers.set([]);
    this.touch('adesivos');
    // o botão some: o foco vai para a cartela
    setTimeout(() => this.dialog().nativeElement.querySelector<HTMLElement>('#pasta-parte .adesivo-op')?.focus());
  }

  /** A ordem do adesivo colado (1 a 3), ou 0. */
  protected order(id: FolderSticker): number {
    return this.stickers().indexOf(id) + 1;
  }

  /** Abre a parte da etiqueta (de novo: fecha). O foco desce para a escolhida; fechando, volta para a etiqueta. */
  protected toggleProp(id: FolderSheetProp): void {
    if (this.prop() === id) {
      this.closeProp();
      return;
    }
    this.prop.set(id);
    // a escolhida (nos adesivos, o primeiro que dá para tocar)
    setTimeout(() => this.dialog().nativeElement.querySelector<HTMLElement>('#pasta-parte input:checked, #pasta-parte .adesivo-op:not(:disabled)')?.focus());
  }

  protected closeProp(e?: Event): void {
    const id = this.prop();
    if (!id) return;
    e?.preventDefault();
    e?.stopPropagation();
    this.prop.set(null);
    setTimeout(() => this.dialog().nativeElement.querySelector<HTMLElement>(`.prop[data-prop="${id}"]`)?.focus());
  }

  /** Mudou algo desde que abriu? */
  private changed(): boolean {
    const name = cleanFolderName(this.name());
    const one = this.one();
    return (!!one && !!name && name !== one.folder.name) || Object.keys(this.patch()).length > 0;
  }

  /** Fechar (X, Cancelar, Esc, o fundo): com algo mudado, a pergunta de descartar antes. */
  protected requestClose(e?: Event): void {
    if (this.changed()) {
      e?.preventDefault();
      void this.askDiscard();
      return;
    }
    if (e?.type !== 'cancel') this.close();
  }

  private async askDiscard(): Promise<void> {
    if (this.askingDiscard) return;
    this.askingDiscard = true;
    try {
      const sure = await this.confirm.ask({
        title: 'Descartar o que você mudou?',
        text: this.one() ? 'A pasta ainda não foi salva. Fechando agora, o que você mudou nela se perde.' : 'As pastas ainda não foram salvas. Fechando agora, o que você mudou nelas se perde.',
        confirm: 'Descartar',
        cancel: 'Continuar',
      });
      if (sure) this.close();
    } finally {
      this.askingDiscard = false;
    }
  }

  /** Salva só o que mudou, numa gravação só, com o Desfazer; sem nada mudado, só fecha. */
  protected save(e: Event): void {
    e.preventDefault();
    const c = this.one();
    if (!c) {
      this.saveMany();
      return;
    }
    if (this.clash()) {
      this.attempted.set(true);
      this.dialog().nativeElement.querySelector<HTMLElement>('#pasta-nome')?.focus();
      return;
    }
    const name = cleanFolderName(this.name());
    if (!c.current()) {
      this.close();
      this.toasts.show(`A pasta ${c.folder.name} foi desfeita noutro lugar: o que você mudou não foi salvo.`);
      return;
    }
    // só o que a pessoa mexeu na folha vai por cima do visual de agora (o resto que mudou no meio fica); o enfeite e
    // os adesivos, cada um por si
    const look = patchFolderLook(c.current()?.look, this.patch());
    const undo = c.apply({ ...(name && name !== c.folder.name ? { name } : {}), look });
    this.close();
    if (undo) this.toasts.show(`A pasta ${name || c.folder.name} foi customizada.`, { label: 'Desfazer', run: undo });
  }

  /** Várias: só os campos mexidos, numa gravação só, com um Desfazer só. */
  private saveMany(): void {
    const c = this.ctx();
    if (!c || 'folder' in c) return;
    const patch = this.patch();
    const some = Object.keys(patch).length > 0;
    const done = some ? c.apply(patch) : null;
    this.close();
    if (done) this.toasts.show(`${plural(done.changed, 'pasta customizada', 'pastas customizadas')}.`, { label: 'Desfazer', run: done.undo }, 8000);
    else if (some) this.toasts.show('Nada mudou: as pastas já estavam assim, ou foram desfeitas noutro lugar.');
  }
}
