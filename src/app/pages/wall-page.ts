import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { ICON, IconModule } from '../ui/icons';
import { canvasPath, reviewPath } from '../core/areas';
import { CloudSync } from '../core/cloud-sync';
import { CanvasLink } from '../core/canvas-link';
import { FreeBoardProblem } from '../core/free-board-store';
import { newNoteAudience } from '../core/mural-config';
import { Toasts } from '../ui/toast';
import { Desk } from '../core/desk';
import { isNotes } from '../core/kinds';
import { Mural } from '../core/mural';
import { NoteBulk } from '../core/note-bulk';
import { NoteFolders } from '../core/note-folders';
import { Reactions } from '../core/reactions';
import { Settings } from '../core/settings';
import { SideBySide } from '../core/side-by-side';
import { WallView } from '../core/wall-view';
import { SelectionFlow } from '../ui/selection-flow';
import { BulkEditSheet } from '../ui/bulk-edit-sheet';
import { EmptyState } from '../ui/empty-state';
import { customizeMarkedAction } from '../ui/note-selection';
import { SelectionTray, TrayAction } from '../ui/selection-tray';
import { WallToolbar } from '../ui/wall-toolbar';
import { WallAccess, WallBoard } from './wall-board';
import { WallFileDrop } from './wall-file-drop';
import { NOTE_FILE_ACCEPT, maybeNoteType } from '../core/note-files';
import { NoteImport, NotePlace } from '../core/note-import';
import { NO_CATEGORY_TAB, isGroupTab, noteTabKey } from '../core/note-tabs';
import type { Review } from '../core/review';
import { WallMotion } from '../core/wall-motion';

/** O mural: só a busca, os filtros e as fichas. Todo o resto mora nas outras abas. */
@Component({
  selector: 'app-wall-page',
  imports: [BulkEditSheet, EmptyState, IconModule, NgTemplateOutlet, RouterLink, SelectionTray, WallBoard, WallToolbar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './wall-page.html',
  styleUrl: './wall-page.scss',
})
export class WallPage {
  protected readonly mural = inject(Mural);
  protected readonly desk = inject(Desk);
  protected readonly side = inject(SideBySide);
  /** As pastas das anotações: arrastar, dar nome e os menus delas, só aqui no seu mural (a visita não tem). */
  protected readonly folders = inject(NoteFolders);
  private readonly settings = inject(Settings);
  private readonly reactions = inject(Reactions);
  private readonly view = inject(WallView);
  private readonly router = inject(Router);
  private readonly canvases = inject(CanvasLink);
  private readonly toasts = inject(Toasts);
  protected readonly cloud = inject(CloudSync);
  protected readonly bulk = inject(NoteBulk);
  protected readonly board = viewChild(WallBoard);
  private readonly byId = computed(() => new Map(this.mural.reviews().map((r) => [r.id, r])));
  /** A folha "Editar as marcadas", o Limpar e o Copiar e Editar da tira (ui/selection-flow.ts, igual nas três páginas). */
  protected readonly flow = new SelectionFlow(
    () => this.board()?.selection,
    this.byId,
    // com pastas marcadas, a folha muda também as de dentro delas (PLANO-MARCAR-PASTAS.md, D9)
    () => this.board()?.markedForEdit() ?? null,
  );

  protected readonly PlusIcon = ICON.adicionar;
  protected readonly BackupIcon = ICON.enviar;
  /** O mural de anotações: o vazio fala de anotação, não de resenha. */
  protected readonly notes = computed(() => isNotes(this.mural.kind()));
  protected readonly ghosts = [0, 1, 2];
  /** O que o dono faz nas fichas: marcar (para o lado a lado, para editar juntas), as tarefas, a chegada da nova. */
  protected readonly access = computed<WallAccess>(() => ({
    landingId: this.desk.landingId(),
    picking: this.side.picking(),
    picked: this.side.order(),
    masked: this.settings.noSpoilers(),
    secret: new Set(),
    reactCode: this.reactions.myCode(),
    // marcando, o toque na ficha é para marcar
    checkable: !this.side.picking(),
    looks: this.settings.categoryLooks(),
  }));

  /** As marcadas (ui/note-selection.ts, na parede): as fichas e as pastas. */
  protected readonly marks = computed(() => this.board()?.selection.ids() ?? []);
  protected readonly markedFolders = computed(() => this.board()?.selection.folders() ?? []);
  /** As marcadas que a busca, o filtro, a aba ou a pasta aberta escondem agora. */
  protected readonly hiddenMarks = computed(() => {
    const shown = new Set(this.view.visible().map((r) => r.id));
    const kids = new Set(this.view.folderKids().map((f) => f.id));
    return this.marks().filter((id) => !shown.has(id)).length + this.markedFolders().filter((id) => !kids.has(id)).length;
  });
  /** O que a tira diz sem nada marcado: nas anotações com pastas à mostra, que elas também marcam. */
  protected readonly trayHint = computed(() => {
    if (!this.notes()) return 'Toque nas fichas que vão pro lado a lado';
    return this.view.folderKids().length ? 'Toque nas anotações e nas pastas para marcar; dois toques abrem a pasta' : 'Toque nas anotações para marcar';
  });
  /** As da parede que ainda não estão marcadas (o "Marcar as visíveis", com a busca ou o filtro ligado). */
  private readonly unmarked = computed(() => {
    const marked = new Set(this.marks());
    return this.view.visible().filter((r) => !marked.has(r.id) && !(r.revisitOf && !this.notes()));
  });

  /** O que a tira faz com as marcadas (PLANO-SELECAO.md, 1). */
  protected readonly trayActions = computed<TrayAction[]>(() => {
    const out: TrayAction[] = [];
    const rest = this.unmarked();
    if (rest.length && this.view.isFiltered()) {
      out.push({
        id: 'visiveis',
        label: rest.length === 1 ? 'Marcar a visível' : `Marcar as ${rest.length} visíveis`,
        run: () => this.board()?.selection.add(rest.map((r) => r.id)),
      });
    }
    const n = this.board()?.selection.count() ?? 0;
    if (this.notes()) {
      const copy = this.flow.copyAction();
      if (copy) out.push(copy);
      if (n) {
        const one = this.board()?.markedGroup() !== undefined;
        out.push({
          id: 'pasta',
          label: 'Mover para pasta',
          icon: ICON.guardarNaPasta,
          disabled: !one,
          hint: one ? undefined : 'Estão em grupos diferentes: a pasta é de um grupo',
          run: () => this.board()?.moveMarked(),
        });
      }
      const looks = this.board()?.customizable().length;
      if (looks) out.push(customizeMarkedAction(looks, () => this.board()?.customizeMarked()));
      out.push(this.flow.editAction(this.markedFolders().length ? 'Também as de dentro das pastas: grupo, pasta, tags…' : 'Grupo, pasta, tags, quem vê, cartolina…'));
    } else {
      if (n) out.push(this.flow.editAction('Quem vê e a cartolina', false));
      out.push({
        id: 'lado-a-lado',
        label: 'Ver lado a lado',
        icon: ICON.ir,
        primary: true,
        run: () => this.openSide(),
      });
    }
    return out;
  });

  constructor() {
    // de volta de outra página, a aba aberta abre no padrão dela (os filtros e o "Mostrar também" do grupo)
    this.view.enterWall();
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    // soltar .txt e .md do computador: numa pasta, num pedaço do caminho, na aba de um grupo, ou na parede
    const files = new WallFileDrop({
      host,
      // (as folhas da página por cima; uma modal de fora já deixa a página inerte, e nada chega aqui)
      on: () => this.notes() && !host.querySelector('dialog[open]'),
      wall: () => host.querySelector<HTMLElement>('app-wall-board .wall, app-wall-board .no-results, app-empty-state .vazio-cartao'),
      scope: () => host.querySelector(':scope > h1'),
      openFolder: () => this.view.newNoteSubject(),
      folderName: (id) => (this.view.folders().live(id) ? this.placeOf(id, null).where : null),
      rootName: () => this.placeOf(null, null).where,
      tabs: {
        at: (hit) => {
          const el = hit.closest<HTMLElement>('app-note-tabs .abas:not(.medida) .aba[data-aba]');
          const key = el?.dataset['aba'];
          return el && key ? { el, key, name: this.placeOf(null, key).where, open: key === this.view.activeTab() } : null;
        },
        open: (key) => this.motion.run(() => this.view.setNoteTab(key)),
      },
      accepts: maybeNoteType,
      refuse: (n, folder, tab) => {
        if (!n) return 'Aqui entram .txt e .md';
        const { category } = this.placeOf(folder, tab);
        return this.texts.readOnly(category) ? `Em ${category} você só lê` : null;
      },
      label: (n, where) => `Pregar ${n === 1 ? 'o texto' : `${n} textos`} ${where}`,
      open: (id) => this.motion.run(() => this.view.enterFolder(id)),
      drop: (list, folder, tab) => this.bring(list, this.placeOf(folder, tab)),
    });
    inject(DestroyRef).onDestroy(() => {
      files.off();
      this.gone = true;
      // sair do mural encerra a marcação
      this.side.picking.set(false);
    });
  }

  // ===== Trazer textos do computador (PLANO-SOLTAR-NOTAS.md): soltar na página, ou o seletor de arquivos =====

  private readonly texts = inject(NoteImport);
  protected readonly TextIcon = ICON.anotacoes;
  protected readonly accept = NOTE_FILE_ACCEPT;
  private readonly motion = inject(WallMotion);
  private readonly filePicker = viewChild<ElementRef<HTMLInputElement>>('arquivos');
  /** O lugar de quando o seletor de arquivos abriu (os escolhidos vão para ele). */
  private pickPlace: NotePlace | null = null;
  /** A página saiu (a fila que ainda termina não mexe mais na parede). */
  private gone = false;

  /**
   * Onde uma anotação nova nasce: na pasta (com o grupo dela), na raiz da aba, ou (sem nenhuma) na raiz do grupo à
   * mostra; no Tudo e nas abas que o mural gera, sem grupo.
   */
  private placeOf(folder: string | null, tab: string | null): NotePlace {
    const tabs = this.view.noteTabs()?.tabs ?? [];
    const live = this.view.folders().live(folder);
    if (live) {
      const here = live.group === this.view.folderGroup() ? this.view.folderGroupLabel() : undefined;
      const category = live.group ? (here ?? tabs.find((t) => t.key === `c:${live.group}`)?.label ?? live.group) : null;
      return { category, folder: live.id, where: `em ${live.name}` };
    }
    if (tab !== null) {
      const category = tab === NO_CATEGORY_TAB ? null : (tabs.find((t) => t.key === tab)?.label ?? null);
      return { category, folder: null, where: category ? `em ${category}` : 'sem grupo' };
    }
    const category = this.view.folderGroup() ? this.view.folderGroupLabel() : null;
    // (com abas, dizer que vai sem grupo: no Tudo não se vê)
    return { category, folder: null, where: category ? `em ${category}` : tabs.length ? 'no mural, sem grupo' : 'no mural' };
  }

  /** O seletor de arquivos do aparelho (o jeito sem arrastar: no celular, o único); `folder`: uma pasta da parede. */
  protected pickTexts(folder: string | null = null): void {
    this.pickPlace = this.placeOf(folder ?? this.view.newNoteSubject(), null);
    this.filePicker()?.nativeElement.click();
  }

  protected pickedTexts(e: Event): void {
    const input = e.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    // (o mesmo arquivo escolhido de novo também avisa)
    input.value = '';
    if (files.length && this.pickPlace) this.bring(files, this.pickPlace);
  }

  private bring(list: FileList | readonly File[], place: NotePlace): void {
    void this.texts.bring(list, place, (first) => this.landText(first));
  }

  /** A primeira chegou: a parede vai até ela (a aba, a pasta), e a busca e os filtros que a esconderiam saem. */
  private landText(first: Review): void {
    if (this.gone || !this.notes()) return;
    const shown = () => this.view.visible().some((r) => r.id === first.id);
    if (!shown()) {
      this.motion.run(() => {
        const key = noteTabKey(first);
        const tab = this.view.activeTab();
        if (tab !== key && isGroupTab(tab)) this.view.setNoteTab(key);
        const folder = this.view.folders().of(first);
        if (!shown() && this.view.folderGroup() !== null && this.view.openFolder() !== folder) this.view.enterFolder(folder);
        if (!shown()) this.view.reveal(first);
      });
    }
    this.desk.land(first.id);
  }

  private openSide(): void {
    this.side.picking.set(false);
    void this.router.navigateByUrl(reviewPath(this.mural.kind(), 'lado-a-lado'));
  }

  /**
   * "Novo canvas aqui" (PLANO-CANVAS.md, 3.1): nasce na hora, sem formulário, no grupo e na pasta abertos (no Tudo,
   * sem grupo, como a anotação nova), com quem vê o padrão do grupo; abre em tela cheia já no Editar, com o nome
   * selecionado para escrever.
   */
  protected async newCanvas(): Promise<void> {
    const category = this.view.newNoteCategory();
    try {
      const note = await this.canvases.create({
        category,
        folder: this.view.newNoteSubject(),
        audience: newNoteAudience(this.settings.notesConfig(), category),
      });
      void this.router.navigateByUrl(`${canvasPath(note.id)}?novo=1`, { state: { voltar: this.router.url } });
    } catch (e) {
      // (o teto de quadros por conta avisa como hoje: o canvas é um quadro por dentro)
      this.toasts.show(e instanceof FreeBoardProblem ? e.message : 'Não deu para criar o canvas.');
    }
  }

}
