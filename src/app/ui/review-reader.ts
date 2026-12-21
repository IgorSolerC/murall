import { BESIDE_MEDIA, DICTIONARY_ROW } from './beside';
import { NgTemplateOutlet } from '@angular/common';
import { Router } from '@angular/router';
import { NoteFolders } from '../core/note-folders';
import { NO_FOLDERS, pathLabel } from '../core/folders';
import {
  ApplicationRef,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  EnvironmentInjector,
  Injector,
  afterNextRender,
  computed,
  effect,
  forwardRef,
  inject,
  input,
  linkedSignal,
  untracked,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { BackdropClose, OwnCancel } from './backdrop-close';
import { nomeEmDois, ondeSeEsta, sumarioDe, Topico } from './leitura-topicos';
import { ROOM, Room } from './room';
import { LucideIconData } from 'lucide-angular';
import { ICON, ICON_CHOICE, IconModule } from './icons';
import { Kind, NOTES, cap, g, isMusic, isNotes, profileOf } from '../core/kinds';
import { Draft, Wish, artIdOf, BONUS_KIND_LABEL, DIFFICULTY_LABEL, MUSIC_FORM_LABEL, NO_DAY_LABEL, PickedGame, Review, doneCount, newId, doneDate, isDone, SCORE_LABEL, TEXT_MAX, VERDICT_LABEL, ratedKeys, scoreOf, weightOf, NAME_MAX, isCanvas, isMusicReview, isNote, musicFormOf, dayLabel, formatAmount, formatReviewDate, formatReviewDateLong, formatScore, isDarkStock, isPrivate, sortBonuses, timesOf, todayISO } from '../core/review';
import { ReviewStore } from '../core/review-store';
import { SideBySide } from '../core/side-by-side';
import { DEFAULT_NEW_PAPER, lookOf } from '../core/paper';
import type { CardLook } from '../core/card-look';
import { paperVars } from '../core/paper-art';
import { pinningFor } from '../core/wall-physics';
import { READER_ZOOM, Settings } from '../core/settings';
import { scramble } from '../core/spoiler';
import { Rabisco } from './rabisco';
import { Boletim } from './boletim';
import { BonusSticker } from './bonus';
import { CoverSleeve } from './cover-sleeve';
import { RecordCover } from './record-cover';
import { Skulls } from './difficulty';
import { JudgeLabel } from './judge-label';
import { loadZenMaruGothicIfNeeded } from './font-sheet';
import { Luz } from './luz';
import { Pin } from './pin';
import { MoreItem, MoreMenu } from './more-menu';
import { FeedMenu } from './feed-menu';
import type { PdfDoc } from './pdf-sheet';
import { Toasts } from './toast';
import { StatusLabel } from './status-label';
import { RichText } from './rich-text';
import { RichEditor } from './rich-editor';
import { Confirm } from './confirm';
import { ReviewCard } from './review-card';
import { ReactionBubble, ReactionPicker } from './reactions';
import { ReactionTarget, Reactions } from '../core/reactions';
import { checkCount, plainText, tickTask } from '../core/rich-text';
import { SpoilerShield } from '../core/spoiler-shield';
import { NoteLinks, TextSpot, linkSpot, linkedNote, notesOf, placesOf, resolveNote, spotTitle, tableRowLine } from '../core/note-links';
import { newNoteAudience } from '../core/mural-config';
import { Backup } from '../core/backup';
import { SAVE_KEY } from './save-key';
import { ReminderLinks } from '../core/reminder-links';
import { KanbanDeps } from '../core/kanban-deps';
import { KanbanStore } from '../core/kanban-store';
import { CalendarStore } from '../core/calendar-store';
import { nearDayLabel, remindersOfNote, timeLabel } from '../core/calendar';
import { KanbanDepsBadge } from './kanban-deps';
import { DoneScope, NoteDone } from '../core/note-done';
import { NotePin } from '../core/note-pin';
import { napWall } from '../core/wall-settle';
import { WallState, WallView } from '../core/wall-view';
import { doneDayShort, doneSaid } from './done-stamp';
import { categoryColorHex, lookKey, tagColorHex } from '../core/category-looks';
import { CloudAccount } from '../core/cloud-account';
import { CommentTarget, Comments, QuoteRequest } from '../core/comments';
// só usada dentro do @defer do molde, e num import só dela: assim a folha (com o editor) chega num pedaço à parte
import { CommentsPanel } from './comments-panel';
// as folhas das anotações compartilhadas, também em pedaços à parte (cada uma num import só dela)
import { ShareSheet } from './share-sheet';
// o "Escolher a nota" do "+" (abrir outra ao lado), num pedaço à parte, só quando abre
import { CardPicker } from './card-picker';
// a folhinha da nota nova a partir de um trecho (PLANO-NOTA-DE-REFERENCIA.md), num pedaço à parte, só quando abre
import { QuickNoteSheet } from './quick-note-sheet';
import type { Word } from '../core/dictionary/dictionary';
import { DictionaryMarks } from '../core/dictionary/marks-store';
import { markLearned } from './word-marking';
import { WordSheet } from './word-sheet';
import type { QuickNoteLinked } from './quick-note-sheet';
import { ConflictSheet } from './conflict-sheet';
import { LinkSheet } from './link-sheet';
import { CardConfig } from './card-config';
import { VozFita } from './voz-fita';
import { Voz } from '../core/voz';
import { CALENDAR_PATH, DICTIONARY_PATH, canvasPath, studyPath, wallPath } from '../core/areas';
import { FreeBoardStore } from '../core/free-board-store';
import type { FreeBoard } from '../core/free-board';
import { boardIdOfNote } from '../core/canvas-id';
import { FreeBoardView } from './free-board/free-board-view';
import { DictionaryView } from './dictionary-view';
import { LEVEL_LABEL, cardDecks, levelOf, studyGroupId, whenLabel } from '../core/study';
import { StudyStore } from '../core/study-store';
import { FichaLinks } from '../core/ficha-link';
import { OrganizeSheet } from './organize-sheet';
import type { SavedEvent } from './saved-event';
import { EtiquetaDaNota, LinhaDaNota, etiquetasDaAnalise, etiquetasDaNota } from './linha-da-nota';
import { GameSearch } from './game-search';
import { BoletimNoLugar, JulgamentoNoLugar } from './julgamento-no-lugar';
import { ParteDaNota, type ParteId } from './parte-da-nota';
import { NotaRascunho } from './nota-rascunho';
import { isCatalogSample } from '../core/game-lookup';
import { AnaliseRascunho } from './analise-rascunho';
import { EscritaLado, type ParteDoLado } from './escrita-lado';
import { FolhaAoLadoMotion, type PecasDoLado } from './folha-ao-lado-motion';
import { whenIdle } from '../core/idle';
import { categoryLibrary, tagLibrary } from '../core/note-labels';
import { Cloud } from '../core/cloud-config';
import { SharedStore } from '../core/shared-store';
import { SyncConflicts } from '../core/sync-conflicts';
import { accessSummary, namesOf } from '../core/access';
import { DetailsPerson, ReaderDetails, ReaderDetailsData } from './reader-details';
import { SharedGroupsStore } from '../core/shared-groups-store';
import { SharedDone } from '../core/shared-done';
import { plural } from '../core/text';
import { canManage, canWrite, removalOf } from '../core/shared-notes';
import { Bookmark } from '../core/bookmarks';
import { BookmarkChange, MarcaPaginas } from './marca-paginas';


/** O vão entre o trecho selecionado e o remendo "Citar" (e entre o remendo e o rodapé). */
const PATCH_GAP = 8;
/** Até este tamanho do texto, as abas da folha ao lado se montam às escondidas logo depois do Editar (ver `agendaAquecimentoLado`). */
export const AQUECE_ATE = 20_000;

/** As linhas do texto onde se lê (as de dentro de uma lista também), para guardar o trecho no alto da folha. */
const LINES = ':is(.linha, pre, .widget, .tabela-peca)';

// (a medida mora em ui/beside.ts, com o que o editor também usa; daqui ela segue para quem já a lia)
export { BESIDE_MEDIA } from './beside';

/**
 * Como a ficha aberta se mostra: a leitura (com a medida da tela cheia de antes:
 * a faixa fina e a coluna larga, PLANO-LEITURA-UNIFICADA.md); ou só a cartolina, a ficha como fica pregada no mural, grande, para ver o
 * papel dela. Cada ficha abre na leitura (nada fica guardado).
 */
export type ReaderView = 'leitura' | 'cartolina';

/** Só a cartolina: até quanto a ficha do mural cresce, e o menos que ela encolhe para caber inteira. */
export const CARD_ZOOM_MAX = 1.8;
export const CARD_ZOOM_MIN = 0.5;

/**
 * O zoom que põe a ficha do mural (de `w` × `h` px) do maior tamanho que cabe em `roomW` × `roomH`,
 * entre CARD_ZOOM_MIN e CARD_ZOOM_MAX, em centésimos (a medida que volta igual não muda nada).
 */
export function cardZoomFor(w: number, h: number, roomW: number, roomH: number): number {
  if (!(w > 0) || !(h > 0)) return 1;
  const fit = Math.min(roomW / w, roomH / h, CARD_ZOOM_MAX);
  return Math.max(CARD_ZOOM_MIN, Math.floor(fit * 100) / 100);
}

/** Onde se lia: o trecho do texto no alto da folha, onde ele estava e a rolagem de então. */
/** Uma anotação do caminho dos links da leitura (ver `trail`): a sua volta como está agora, ou some se foi apagada. */
interface TrailStop {
  review: Review;
  own: boolean;
}

interface ReadingPlace {
  block: HTMLElement | null;
  /**
   * A posição da linha entre as do texto, para achá-la em outra folha com o mesmo texto (a segunda anotação
   * que fica sozinha: a folha dela some, e a de fora desenha o mesmo texto); -1 sem linha.
   */
  index: number;
  /** A distância do alto da folha até o começo da linha (a linha que começa abaixo do alto). */
  offset: number;
  /** Quanto da linha já passou do alto, de 0 a 1 (a linha alta, que começa acima dele). */
  passed: number;
  scrollTop: number;
}

/** O trecho selecionado e os remendos dele (ver `picked`). */
interface PickedPiece {
  text: string;
  left: number;
  top: number;
  quote: boolean;
  spot: TextSpot | null;
  /** As palavras do Dicionário Japonês que o trecho é (vazio: não é nenhuma). */
  words: Word[];
}

/** A folhinha da nota nova pedida: onde o trecho está, o texto em que ele foi achado e a anotação de onde saiu. */
interface QuickNoteAsk {
  spot: TextSpot;
  shown: string;
  from: Review;
  shared: boolean;
}

/**
 * A segunda anotação como está, para ficar sozinha no lugar da primeira que fechou (PLANO-LADO-A-LADO.md, D2): ela, o
 * caminho dos links por onde chegou, o jeito, o trecho onde se lia, a folha aberta e o segredo da nota.
 */
interface Handover {
  review: Review;
  trail: readonly TrailStop[];
  view: ReaderView;
  place: ReadingPlace | null;
  comments: boolean;
  /** O trecho que ela mandou citar, ainda na folha de comentários. */
  quote: string | null;
  details: boolean;
  masked: boolean;
  revealed: boolean;
}

/**
 * Uma linha do texto lido: a ordem dela entre as âncoras da leitura (`data-l`: uma por linha do Visual, o código e a
 * tabela inteiros numa só), quantas há, e a distância dela ao alto de quem rola.
 */
interface Ancora {
  ordem: number;
  total: number;
  alto: number;
}

/** A primeira linha à vista no texto lido (a de dentro: a linha do card, não o card). */
function ancoraDaLeitura(corpo: HTMLElement, lido: HTMLElement): Ancora | null {
  const topo = corpo.getBoundingClientRect().top;
  const todas = [...lido.querySelectorAll<HTMLElement>('[data-l]')].sort((a, b) => +a.dataset['l']! - +b.dataset['l']!);
  const ordem = todas.findIndex((e) => {
    const r = e.getBoundingClientRect();
    return !e.querySelector('[data-l]') && r.height > 0 && r.bottom > topo + 4;
  });
  if (ordem < 0) return null;
  // a linha dentro de um card: o card inteiro, pelo alto do papel (a linha de cima dele no Visual). O título da leitura
  // fica dentro da faixa, com a folga dela em cima, e a linha de cima do Visual começa na beirada do papel: alinhar um
  // pelo outro deixava tudo uns pixels abaixo no Editar
  const card = todas[ordem].closest<HTMLElement>('.cartao');
  if (card && lido.contains(card)) {
    const primeira = todas.findIndex((e) => card.contains(e));
    return { ordem: primeira, total: todas.length, alto: card.getBoundingClientRect().top - topo };
  }
  return { ordem, total: todas.length, alto: todas[ordem].getBoundingClientRect().top - topo };
}

/** A mesma linha no Visual (a mesma ordem entre as linhas dele), se as contas batem. */
function linhaDaAncora(pm: HTMLElement, a: Ancora): Element | null {
  const linhas = linhasDoVisual(pm);
  return linhas.length === a.total ? (linhas[a.ordem] ?? null) : null;
}

function linhasDoVisual(pm: HTMLElement): HTMLElement[] {
  return [...pm.children].filter((e): e is HTMLElement => e instanceof HTMLElement && !e.classList.contains('ProseMirror-widget'));
}

/** A volta do Editar: a primeira linha à vista no Visual, com o texto dela (salvando, as contas podem mudar). */
interface AncoraDaEscrita extends Ancora {
  texto: string;
}

function ancoraDaEscrita(corpo: HTMLElement, pm: HTMLElement): AncoraDaEscrita | null {
  const topo = corpo.getBoundingClientRect().top;
  const linhas = linhasDoVisual(pm);
  const ordem = linhas.findIndex((e) => {
    const r = e.getBoundingClientRect();
    return r.height > 0 && r.bottom > topo + 4;
  });
  if (ordem < 0) return null;
  const linha = linhas[ordem];
  return { ordem, total: linhas.length, alto: linha.getBoundingClientRect().top - topo, texto: (linha.textContent ?? '').trim() };
}

/**
 * A mesma linha no texto lido: pela ordem, se as contas batem (cancelou, ou salvou mexendo só dentro das linhas); se não,
 * a de mesmo texto mais perto da ordem dela.
 */
function linhaDaLeitura(lido: HTMLElement, a: AncoraDaEscrita): HTMLElement | null {
  const todas = [...lido.querySelectorAll<HTMLElement>('[data-l]')].sort((x, y) => +x.dataset['l']! - +y.dataset['l']!);
  if (todas.length === a.total) return todas[a.ordem] ?? null;
  if (!a.texto) return null;
  let melhor: HTMLElement | null = null;
  let longe = Infinity;
  todas.forEach((e, i) => {
    if (e.querySelector('[data-l]') || (e.textContent ?? '').trim() !== a.texto || Math.abs(i - a.ordem) >= longe) return;
    melhor = e;
    longe = Math.abs(i - a.ordem);
  });
  return melhor;
}

/** Uma análise (de todo mural, a música também), que se escreve na leitura como a anotação (PLANO-TELA-UNICA-EM-TUDO.md). */
function analiseAqui(r: Review): boolean {
  return !isNotes(r.kind);
}

@Component({
  selector: 'app-review-reader',
  imports: [NgTemplateOutlet, MarcaPaginas, GameSearch, JulgamentoNoLugar, BoletimNoLugar, RichEditor, BackdropClose, OwnCancel, EscritaLado, CardConfig, CardPicker, DictionaryView, FreeBoardView, QuickNoteSheet, WordSheet, CommentsPanel, ReaderDetails, ConflictSheet, LinkSheet, ShareSheet, OrganizeSheet, IconModule, LinhaDaNota, ParteDaNota, KanbanDepsBadge, MoreMenu, FeedMenu, Rabisco, Boletim, BonusSticker, CoverSleeve, RecordCover, JudgeLabel, Luz, Pin, ReactionBubble, ReactionPicker, RichText, ReviewCard, Skulls, StatusLabel, VozFita],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // cada leitura é a sala das peças ampliadas dela (ui/room.ts): com duas abertas, o zoom fica no lado dela
  providers: [{ provide: ROOM, useExisting: forwardRef(() => ReviewReader) }],
  template: `
    <dialog
      #dialog
      class="sheet reader"
      [class.com-lado]="sideOpen()"
      [class.com-escrita]="noLugar()"
      [class.escrita-sozinha]="noLugar() && sozinhaAoLado()"
      [class.solta]="!!solta()"
      [class.lendo]="lendo()"
      [class.so-a-cartolina]="vista() === 'cartolina'"
      [class.dupla]="!!segunda() && !!review()"
      [class.so-o-lado]="!!segunda() && !review()"
      [class.lado-primeiro]="sideFirst() && !!segunda() && !!review()"
      [class.e-dicionario]="dictionary()"
      [class.ao-lado]="aoLado()"
      [class.sem-vao]="aoLado() && lugar() === 'sozinha'"
      [class.vao-a-direita]="aoLado() && lugar() === 'esquerda'"
      [attr.aria-labelledby]="review() || dictionary() ? 'leitura-titulo' + sufixo() : null"
      [attr.aria-label]="review() || dictionary() ? null : 'Lado a lado'"
      (backdropClose)="solta() || aoLado() || close()"
      (ownCancel)="onCancel($event)"
      (keydown)="onKey($event)"
      (pointerdown)="foraDaParte($event)"
      (close)="onClosed()"
    >
      @if (review(); as r) {
        <!-- a linha das etiquetas com a parte aberta: na anotação, na capa; na análise escrevendo, no lugar das palavras dela
             (PLANO-TELA-UNICA-EM-TUDO.md, D3: o que a escrita acrescenta ocupa o lugar do que a leitura tira) -->
        <ng-template #linhaDaFicha>
                  <app-linha-da-nota [class.quebra]="escreveAnalise()" [etiquetas]="etiquetas()" [escrevendo]="noLugar() && !soDoLado()" [aberta]="parteAberta()" [sx]="sxDaEscrita()" (alterna)="alternaParte($event)" (fecha)="fechaParte()">
                    @if (noLugar() && !soDoLado() && parteAberta(); as p) {
                      <app-parte-da-nota
                        [r]="nota"
                        [analise]="escreveAnalise() ? analise : null"
                        [parte]="p"
                        [sx]="sxDaEscrita()"
                        (problemaMusica)="musicaComProblema.set($event)"
                        [rotuloData]="escreveAnalise() ? analise.dateLabel() : 'Data'"
                        [artistas]="escreveAnalise() && analise.music() ? artistasDoMural() : []"
                        [sessao]="sessaoDaEscrita()"
                        [obraNova]="obraNova()"
                        [tentou]="tentouSalvar()"
                        [grupoPreso]="nota.lockedGroup()"
                        [grupos]="gruposAMao()"
                        [tagsAMao]="tagsAMao()"
                        [jogo]="nota.game()"
                        [kind]="nota.kind()"
                        [resumo]="nota.sharedSummary()"
                        [travada]="nota.structureLocked()"
                        [comFeed]="comFeed()"
                        (pronto)="fechaParte()"
                        (grupoMudou)="nota.kanban.sync()"
                        (capa)="escreveAnalise() ? nota.game.set($event) : nota.setNoteCover($event.coverUrl)"
                        (compartilhar)="openShare()"
                      />
                    }
                  </app-linha-da-nota>
        </ng-template>
        <!-- a ficha e, puxada de baixo dela pela orelha, a folha de comentários (só a cartolina: a dupla
             fica guardada, escondida, com o lugar onde se lia) -->
        <div class="par">
        <article class="ficha cartolina" [class.leitura-escura]="escura()" [class.e-canvas]="!!canvasBoard() && lendo()" [style.--stock]="'var(--stock-' + pin().stock + ')'" [attr.data-cor]="pin().stock">
          @if (!lendo()) {<app-pin class="pin" [color]="pin().pinColor" />}
          <!-- a faixa da cartolina é a orelha da ficha de fichário: o nome vai escrito nela, a pincel, e
               o resto da folha fica para o que se lê -->
          <header class="head faixa-nome" [class.com-volta]="!!backTo()" [class.com-capa]="comCapa()" [class.rolou]="comCapa() && rolou()" [style]="headPaper()">
            <!-- veio por um link de outra anotação: o caminho de volta, na ponta da faixa -->
            @if (backTo(); as from) {
              <button type="button" class="icon-btn voltar-elo" (click)="back()" [attr.aria-label]="'Voltar para “' + from.game.name + '”'" [title]="'Voltar para “' + from.game.name + '”'">
                <lucide-icon [img]="BackIcon" [size]="22" aria-hidden="true" />
              </button>
            }
            <!-- na leitura maximizada (★ Final, PLANO-LEITURA-FINAL.md, rodada 6), a faixa é só a barra dos botões: o nome
                 grande fica na capa, no alto da folha, e aqui aparece a fita pequena com o tópico em que se está, só
                 depois que a capa passou. O nome inteiro continua no título, para o leitor de tela; a fita e o tópico se
                 desenham pelo CSS (data-texto), para o título dizer o nome uma vez só -->
            @if (comCapa()) {
              <h2 #nomeFicha [id]="'leitura-titulo' + sufixo()" class="title mini" [title]="r.game.name" tabindex="-1">
                <span class="sr-only">{{ r.game.name }}</span>
                @if (nomeDaFitaPequena(); as mini) {<span class="mini-nome" aria-hidden="true" [attr.data-texto]="mini"></span>}
                @if (secao()) {<span class="mini-secao" aria-hidden="true" [attr.data-texto]="secao()"></span>}
              </h2>
            } @else {
              <h2 #nomeFicha [id]="'leitura-titulo' + sufixo()" class="title" [title]="r.game.name" [class.longo]="r.game.name.length > 44" tabindex="-1">{{ r.game.name }}</h2>
            }
            <!-- o jeito de ver a ficha, pequeno, antes do X: só a cartolina (como fica no mural). A
                 ficha aberta pelo link é a página inteira: não há para onde fechar, então não tem o X, e
                 o botão é o minimizar dela (a página mostra a ficha pregada no mural de quem
                 escreveu), no mesmo lugar e do mesmo jeito que o "só a cartolina" -->
            <!-- o tamanho do que se lê (o A− e o A+): um zoom do texto inteiro, com os widgets, os cards e a pauta; a barra
                 e os botões ficam do tamanho de sempre. O número do meio volta a 100%. Por aparelho (core/settings.ts) -->
            @if (comCapa() && r.text.trim() && !masked()) {
              @let zoom = settings.readerZoom();
              @let pct = zoomPct();
              <div class="tamanho" role="group" aria-label="Tamanho do texto">
                <button type="button" class="icon-btn vista-btn" aria-label="Diminuir o texto" title="Diminuir o texto" [attr.aria-disabled]="zoom <= READER_ZOOM.min" (click)="zoomText(-1)">
                  <lucide-icon [img]="ZoomOutIcon" [size]="16" aria-hidden="true" />
                </button>
                <button type="button" class="vista-btn tamanho-num" [attr.aria-label]="'Texto em ' + pct + '%: voltar a 100%'" title="Voltar a 100%" [attr.aria-disabled]="zoom === 1" (click)="zoomText(0)">{{ pct }}%</button>
                <button type="button" class="icon-btn vista-btn" aria-label="Aumentar o texto" title="Aumentar o texto" [attr.aria-disabled]="zoom >= READER_ZOOM.max" (click)="zoomText(1)">
                  <lucide-icon [img]="ZoomInIcon" [size]="16" aria-hidden="true" />
                </button>
              </div>
            }
            <!-- claro ou escuro: a folha da maximizada no escuro (a grafite com a tinta creme), por aparelho. O desenho é o do
                 tema que vem: a lua no claro, o sol no escuro -->
            @if (comCapa()) {
              <button type="button" class="icon-btn vista-btn tema" [attr.aria-pressed]="settings.readerDark()" aria-label="Ler no escuro" [title]="settings.readerDark() ? 'Ler no claro' : 'Ler no escuro'" (click)="settings.readerDark.set(!settings.readerDark())">
                <lucide-icon [img]="settings.readerDark() ? SunIcon : MoonIcon" [size]="16" aria-hidden="true" />
              </button>
            }
            <!-- ouvir a nota em voz alta (PLANO-VOZ.md): o menu das três línguas abre sempre; a fita vai ao pé
                 da folha. Sem texto, ou com o texto escondido, ou num navegador sem voz, não aparece -->
            @if (voz.speaks() && r.text.trim() && !masked() && vista() !== 'cartolina' && !noLugar()) {
              <button #ouvir type="button" class="icon-btn vista-btn ouvir" aria-haspopup="menu" [class.ligado]="!!fita()?.reading()" aria-label="Ouvir a nota" title="Ouvir a nota" (click)="fita()?.choose($event, ouvir)">
                <lucide-icon [img]="ListenIcon" [size]="16" aria-hidden="true" />
              </button>
            }
            <!-- escrevendo, sem Minimizar e sem Ver só a cartolina (D5 de PLANO-EDITAR-NA-LEITURA.md). Onde o trilho da
                 escrita não cabe de pé (abaixo de 900px), as partes da anotação vêm aqui, só com o desenho (D4) -->
            @if (noLugar()) {
              <div class="vistas partes-escrita" role="group" aria-label="Partes da anotação">
                @for (x of trilhoEscrita(); track x.id) {
                  @if (x.id !== 'ao-lado') {
                    <button
                      type="button"
                      class="icon-btn vista-btn parte-btn"
                      [attr.data-trilho]="x.id"
                      [attr.aria-pressed]="(ladoEscrita() ?? 'anotacao') === x.id"
                      [attr.aria-controls]="x.id === 'anotacao' ? null : 'leitura-escrita' + sufixo()"
                      [attr.aria-label]="x.label"
                      [title]="x.label"
                      (click)="trilhoEscritaPicked(x.id)"
                      (pointerenter)="preparaLado(x.id)"
                      (focus)="preparaLado(x.id)"
                    >
                      <lucide-icon [img]="x.icon" [size]="16" aria-hidden="true" />
                      @if (x.marca) {
                        <span class="etq-marca" aria-hidden="true"></span>
                      }
                    </button>
                  }
                }
              </div>
            } @else {
            <div class="vistas" role="group" aria-label="Jeito de ver a ficha">
              @if (solta()) {
                <button type="button" class="icon-btn vista-btn minimizar" (click)="minimize()" aria-label="Minimizar: ver como fica no mural" title="Ver como fica no mural">
                  <lucide-icon [img]="MinimizeIcon" [size]="16" aria-hidden="true" />
                </button>
              } @else {
                <button type="button" class="icon-btn vista-btn ver-cartolina" (click)="setView('cartolina')" aria-label="Ver só a cartolina" title="Ver só a cartolina">
                  <lucide-icon [img]="MinimizeIcon" [size]="16" aria-hidden="true" />
                </button>
              }
            </div>
            }
            @if (!solta()) {
              <!-- com duas abertas, o X de cada uma fecha só ela, e a outra fica sozinha (PLANO-LADO-A-LADO.md, D2) -->
              @let rotulo = split() ? 'Fechar só esta' : 'Fechar';
              <button type="button" class="icon-btn fecha" (click)="closeOwn()" [attr.aria-label]="rotulo" [attr.title]="split() ? rotulo : null">
                <!-- o traço da mesma finura dos desenhos de 16px da barra (o 2 do Lucide é na escala do desenho) -->
                <lucide-icon [img]="CloseIcon" [size]="22" [strokeWidth]="X_TRACO" aria-hidden="true" />
              </button>
            }
          </header>

          <div #corpo class="body" appLuz [class.com-sumario]="comCapa() && temSumario()" [class.sum-lado]="sumLado()">
            <!-- a capa (rodada 6): o nome na fita grande e o subtítulo (o que vem depois do ":") embaixo (a finalizada
                 diz isso no pé); rola junto com o texto, e nada muda de tamanho (a fita pequena só aparece por cima) -->
            @if (comCapa()) {
              <div #capaFicha class="capa" [class.escrevendo]="noLugar() && !soDoLado()" (keydown)="teclaNoLugar($event)">
                @if (escreveAnalise()) {
                  <!-- a análise escrevendo (PLANO-TELA-UNICA-EM-TUDO.md, D3): a fita é o nome da obra, que não se digita;
                       ela (ou o lápis) abre a busca num papel solto embaixo, para trocar a obra. Na rejogada, presa -->
                  <span class="capa-nome">
                    <button type="button" class="capa-fita fita-obra" [class.vazia]="!nota.game()" [class.presa]="obraPresa()" [attr.aria-disabled]="obraPresa() ? 'true' : null" [attr.aria-expanded]="obraPresa() ? null : buscaDaObra()" [title]="obraPresa() ? 'A obra de ' + analise.profile().revisit.one + ' não muda' : 'Trocar a obra'" (click)="abreBuscaDaObra()">{{ nota.game()?.name || 'Qual ' + analise.profile().singular + '?' }}</button>@if (!obraPresa()) {<button type="button" class="capa-lapis" aria-label="Trocar a obra" title="Trocar a obra" (click)="abreBuscaDaObra()"><lucide-icon [img]="EditIcon" [size]="15" aria-hidden="true" /></button>}
                  </span>
                  @if (buscaDaObra()) {
                    <div class="busca-da-obra parte-limpa" (keydown.escape)="fechaBuscaDaObra($event)">
                      <app-game-search [kind]="nota.kind()" [initialQuery]="nota.game()?.name ?? ''" (picked)="escolheObra($event)" />
                    </div>
                  }
                } @else if (noLugar() && !soDoLado()) {
                  <!-- escrevendo (D3 de PLANO-EDITAR-NA-LEITURA.md, a E3): o nome na própria fita, com um lápis solto logo
                       depois do fim dele (na mesma linha da última fita, nunca na borda), e o subtítulo no lugar dele; nada muda de tamanho. Enter no nome vai ao subtítulo; nele, ao texto -->
                  <span class="capa-nome"><span #fitaNome class="capa-fita" contenteditable="plaintext-only" role="textbox" aria-label="Nome da anotação" title="Clique para mudar o nome" data-vazio="Nome da anotação" [class.vazia]="!nomeEscrito()" [textContent]="nomeDoComeco().nome" (input)="escreveuNome()" (keydown)="teclaNoNome($event, 'nome')"></span><button type="button" class="capa-lapis" aria-label="Mudar o nome" title="Mudar o nome" (click)="mudaNome()"><lucide-icon [img]="EditIcon" [size]="15" aria-hidden="true" /></button></span>
                  @if (subAberto()) {
                    <span #subNome class="capa-sub" contenteditable="plaintext-only" role="textbox" aria-label="Subtítulo" data-vazio="Subtítulo" [class.vazia]="!subEscrito()" [textContent]="nomeDoComeco().sub" (input)="escreveuNome()" (keydown)="teclaNoNome($event, 'sub')" (blur)="saiuDoSub()"></span>
                  }
                } @else {
                  <span class="capa-nome" aria-hidden="true" data-voz><span class="capa-fita">{{ partesDoNome().nome }}</span></span>
                  @if (partesDoNome().sub; as sub) {<span class="capa-sub" aria-hidden="true" data-voz>{{ sub }}</span>}
                }
                <!-- a linha das etiquetas (D3): a mesma lendo e escrevendo; escrevendo, cada uma abre a sua parte por cima do texto -->
                @if (note()) {
                  <ng-container [ngTemplateOutlet]="linhaDaFicha" />
                  <!-- a compartilhada que só se lê (PLANO-TELA-UNICA-EM-TUDO.md, D9): escrevendo, só o seu lado; o nome, as
                       etiquetas e o texto ficam como lidos -->
                  @if (soDoLado()) {
                    <p class="so-do-lado"><lucide-icon [img]="LockIcon" [size]="14" aria-hidden="true" /><span>Só quem escreve nela muda isso. O Kanban e o flashcard são seus.</span></p>
                  }
                }
              </div>
              <!-- o sumário (rodada 7): os títulos do texto; o traço marca o tópico em que se está e a faixa, os que estão
                   na tela. Ao lado do texto numa folha larga (parado no alto enquanto rola). Onde não cabe ao lado (estreita, o
                   celular, o lado a lado), não aparece (o dono, 09/dez: "Pode deixar de mostrar o tópico nesses casos que não
                   cabe mostrar do lado"), lendo e escrevendo, para o texto não pular ao entrar no Editar -->
              @if (temSumario() && sumLado()) {
                <nav class="sumario" aria-label="Nesta nota">
                  <div class="sum-dentro">
                    <p class="sum-rotulo" aria-hidden="true">Nesta nota</p>
                    <div class="sum-tela" aria-hidden="true" [class.vista]="!!faixaSum()" [style.translate]="'0 ' + (faixaSum()?.y ?? 0) + 'px'" [style.height.px]="faixaSum()?.h ?? 0"></div>
                    <ol>
                      @for (t of topicos(); track $index) {
                        <li [attr.data-nivel]="t.nivel" [class.aqui]="aqui() === $index" [class.na-tela]="naTelaTem($index)">
                          <button type="button" (click)="irPara($index)" [attr.aria-current]="aqui() === $index ? 'location' : null">{{ t.nome }}</button>
                        </li>
                      }
                    </ol>
                  </div>
                </nav>
              }
            }
            <!-- na leitura, o aviso, as vezes, a resenha (a capa, as notas) e o texto; os dados da anotação ficam nos
                 Detalhes (PLANO-LEITURA-UNIFICADA.md) -->
            @if (lendo()) {
            <!-- duas versões brigando (de duas pessoas numa compartilhada, ou de dois aparelhos seus): escolher uma -->
            @if (conflictHere()) {
              <div class="aviso-conflito" role="status">
                <lucide-icon class="aviso-icone" [img]="ConflictIcon" [size]="22" aria-hidden="true" />
                <p class="aviso-texto"><strong>Duas versões.</strong> {{ conflictLine() }}</p>
                <button type="button" class="btn-ink aviso-btn" aria-haspopup="dialog" (click)="openConflict()">Escolher a versão</button>
              </div>
            }
            <!-- A obra jogada mais de uma vez: as vezes viram páginas, a original e cada rejogada -->
            @if (times().length > 1) {
              <nav class="vezes" [attr.aria-label]="'As vezes de ' + r.game.name">
                <button type="button" class="vez-seta" [disabled]="at() === 0" (click)="go(-1)" [attr.aria-label]="prevLabel()">
                  <lucide-icon [img]="PrevIcon" [size]="22" aria-hidden="true" />
                </button>
                <p class="vez" aria-live="polite">
                  <span class="vez-nome">{{ timeLabel(at()) }}</span>
                  <span class="vez-conta">{{ at() + 1 }} de {{ times().length }}</span>
                </p>
                <button type="button" class="vez-seta" [disabled]="at() === times().length - 1" (click)="go(1)" [attr.aria-label]="nextLabel()">
                  <lucide-icon [img]="NextIcon" [size]="22" aria-hidden="true" />
                </button>
              </nav>
            }

            <!-- A ficha vista de perto. A análise: a foto colada e, ao lado, a data, a etiqueta do julgamento
                 e os bônus, em equilíbrio com a foto. A anotação: uma linha só (a data, o grupo e as tags),
                 e o texto logo embaixo, que é o que importa -->
            <!-- a anotação: só a capa, se tiver (a data, o grupo, as tags e os lugares estão nos Detalhes, PLANO-LEITURA-UNIFICADA.md) -->
            @if (!note() || r.game.coverUrl) {
            <div class="top" [class.nota]="note()">
              @if (!note() || r.game.coverUrl) {
              <div class="cover" [class.disco]="music()">
                @if (music()) {
                  <!-- a música: o vinil que toca a amostra, com a barra de arrastar quando começa -->
                  <app-record-cover [game]="obraAVista()" [bar]="true" />
                  @if (r.status !== 'finalizado') {
                    <app-status-label class="faixa faixa-disco" [status]="r.status" [kind]="r.kind" [band]="true" />
                  }
                } @else {
                <app-cover-sleeve [game]="obraAVista()" [size]="note() ? 'card' : 'big'">
                  @if (r.status !== 'finalizado' && !note()) {
                    <app-status-label class="faixa" [status]="r.status" [kind]="r.kind" [band]="true" />
                  }
                </app-cover-sleeve>
                @if (escreveAnalise()) {
                  <!-- escrevendo (PLANO-ANALISE-TELA.md, D4): a capa abre a parte da Capa, a mesma da etiqueta -->
                  @let temCapa = !!nota.game()?.coverUrl;
                  <button type="button" class="capa-btn" data-abre-parte="capa" [attr.aria-expanded]="parteAberta() === 'capa'" [attr.aria-label]="temCapa ? 'Trocar a capa' : 'Pôr capa'" (click)="alternaDeFora('capa')">
                    <span class="capa-btn-chip" aria-hidden="true"><lucide-icon [img]="ImagemIcon" [size]="15" />{{ temCapa ? 'Trocar capa' : 'Pôr capa' }}</span>
                  </button>
                }
                }
              </div>
              }

              @if (!note()) {
              <div class="words" [class.escrevendo]="escreveAnalise()">
                @if (music()) {
                  <!-- o que é e de quem: "Álbum de Radiohead"; a música solta diz de qual álbum saiu -->
                  <p class="by">{{ formLabel() }}@if (artist()) { de {{ artist() }} }</p>
                  @if (r.game.album) {
                    <p class="meta">Do álbum {{ r.game.album }}</p>
                  }
                  @if (r.game.sampleTitle) {
                    <p class="meta">No vinil: {{ r.game.sampleTitle }}</p>
                  }
                } @else if (r.game.by) {
                  <p class="by">de {{ r.game.by }}</p>
                }
                <p class="meta">
                  <!-- quem vê, como na ficha do mural: só o desenho antes da data (o que ele quer dizer fica
                       no título e para o leitor de tela) -->
                  @if (audience(); as a) {
                    <span class="quem-ve" [title]="a.title"><lucide-icon class="quem-ve-icone" [img]="a.icon" [size]="15" aria-hidden="true" /><span class="sr-only">{{ a.title }}. </span></span>
                  }
                  <!-- cada pedaço inteiro numa linha (PLANO-ANALISE-TELA.md, D7): a quebra cai entre eles, nunca no meio do dia
                       ou de "71 h jogadas" -->
                  @if (r.completedAt === null) {
                    {{ noDay }}
                  } @else {
                    {{ dayLabel(r.kind, r.status) }} <span class="meta-inteiro">{{ date() }}</span>
                  }
                  @if (!masked() && hours(); as h) {
                    <span aria-hidden="true"> · </span><span class="meta-inteiro">{{ h }}</span>
                  }
                  @if (sharedHere(); as s) {
                    <!-- compartilhada: com quem (ou de quem) e o seu papel; o nome abre a folha das pessoas -->
                    <span aria-hidden="true"> · </span>
                    <span class="compartilhada">
                      <lucide-icon class="quem-ve-icone" [img]="SharedIcon" [size]="15" aria-hidden="true" />
                      <button type="button" class="parte-de" aria-haspopup="dialog" [title]="s.title" (click)="openShare()">{{ s.line }}<span class="sr-only">. {{ s.title }}</span></button>
                    </span>
                  }
                </p>
                <!-- escrevendo, a linha das etiquetas toma o lugar do dia e das horas (D3) -->
                @if (escreveAnalise()) {
                  <ng-container [ngTemplateOutlet]="linhaDaFicha" />
                }
                @if (r.game.year) {
                  <p class="meta year">{{ profile().released }} {{ r.game.year }}</p>
                }
              </div>

              @if (escreveAnalise()) {
                <!-- o julgamento escrevendo (PLANO-TELA-UNICA-EM-TUDO.md, D4): a média ao vivo, a nota final e o veredito, as
                     caveiras e os bônus, no lugar deles -->
                <app-julgamento-no-lugar class="judgement no-lugar" [a]="analise" [nome]="nota.game()?.name ?? ''" [sx]="sxDaEscrita()" [tentou]="tentouSalvar()" [dificuldadeAberta]="parteAberta() === 'dificuldade'" (dificuldade)="alternaDeFora('dificuldade')" />
                <!-- o boletim escrevendo (D4): cada linha vira a nota dela, com o peso e o "Não tem"; mora na cabeça, ao lado
                     da capa (PLANO-ANALISE-TELA.md, D6) -->
                <app-boletim-no-lugar class="boletim-no-lugar" [a]="analise" [tentou]="tentouSalvar()" />
              } @else {
              <div class="judgement">
                <app-judge-label [value]="r.scores.final" [verdict]="r.verdict" size="big" [masked]="masked()" />
                @if (profile().difficulty && !masked()) {
                  <app-skulls class="skulls" [value]="r.difficulty" [size]="18" />
                }
                <!-- a ficha de outra pessoa em segredo: revelada aqui, fica revelada no mural de quem abriu (ver revealedChange) -->
                @if (forceMask()) {
                  <button type="button" class="btn-quiet revelar" [attr.aria-pressed]="revealed()" (click)="toggleReveal()">
                    <lucide-icon [img]="revealed() ? HideIcon : RevealIcon" [size]="18" aria-hidden="true" />
                    {{ revealed() ? 'Esconder a nota' : 'Revelar a nota' }}
                  </button>
                }
              </div>

              <!-- Os bônus: os mesmos adesivos da ficha, todos. Sem a conta sem eles nem a média que a nota dada na mão
                   trocou (pedido do dono: "Quero apenas que minha nota seja minha nota"); essas ficam só no editor -->
              @if (bonuses().length) {
                <div class="bonus-block">
                  <ul class="bonus" aria-label="Bônus">
                    @for (b of bonuses(); track b.id; let i = $index) {
                      <li>
                        <app-bonus-sticker [bonus]="b" [index]="i" [masked]="masked()" [seed]="r.id" />
                        @if (!masked()) {
                          <span class="sr-only">({{ kindLabels[b.kind].toLowerCase() }})</span>
                        }
                      </li>
                    }
                  </ul>
                </div>
              }
              }
              }
            </div>
            }

            @if (!note() && !escreveAnalise()) {
              <app-boletim [review]="r" size="big" [masked]="masked()" />
            }
            }

            @if (canvasBoard(); as board) {
              <!-- o canvas: o quadro dele, só de ver (o arrastar, o zoom e o Ver tudo; editar é na página dele), do
                   tamanho da folha (PLANO-LADO-A-LADO.md, D4) -->
              <div class="canvas-leitura">
                @if (noLugar()) {
                  <!-- escrevendo (D8): o quadro fica parado, e o "Editar o quadro" leva à página dele -->
                  <button type="button" class="btn-quiet editar-quadro" (click)="editarQuadro()">
                    <lucide-icon [img]="CanvasIcon" [size]="16" aria-hidden="true" />
                    <span class="nome-acao">Editar o quadro</span>
                  </button>
                }
                @defer (on immediate) {
                  <app-free-board #quadroLeitura class="quadro-leitura" [board]="board" [links]="noteLinks()" />
                } @placeholder {
                  <p class="abrindo" role="status"><span class="carregando" aria-hidden="true"></span>Abrindo o canvas…</p>
                }
              </div>
            } @else if (canvas()) {
              <p class="no-text">O quadro deste canvas ainda não chegou.</p>
              @if (noLugar()) {
                <button type="button" class="btn-quiet editar-quadro" (click)="editarQuadro()">
                  <lucide-icon [img]="CanvasIcon" [size]="16" aria-hidden="true" />
                  <span class="nome-acao">Editar o quadro</span>
                </button>
              }
            } @else if (r.text.trim() || noLugar()) {
              @if (masked()) {
                <div class="text" [style.zoom]="textZoom()"><app-rabisco [text]="text()" /><span class="sr-only">Texto escondido</span></div>
              } @else {
                <!-- com a formatação do editor; as tarefas se marcam aqui mesmo, na sua ficha. As feitas viram
                     uma conta, como no mural, e tocar nela mostra a sequência -->
                @if (noLugar() && !soDoLado()) {
                  <!-- o laboratório (PLANO-TEXTO-UNICO.md, rodada 5): o Editar troca o texto pelo Visual, no mesmo lugar -->
                  <!-- a folha vai até o pé do que rola (pisoNoLugar): o lugar vazio embaixo do texto também é onde se escreve -->
                  <div #textoNoLugar class="texto-no-lugar" [style.min-height.px]="pisoNoLugar() || null" (keydown)="teclaNoLugar($event)">
                    @if (escreveAnalise()) {<p class="rotulo rotulo-analise" aria-hidden="true">Sua análise</p>}
                    <app-rich-editor #editorNoLugar class="anotacao" [label]="escreveAnalise() ? 'Sua análise' : 'Anotação'" [placeholder]="escreveAnalise() ? 'Escreva aqui o que achou: o que ficou com você, o que pesou na nota…' : ''" [naLeitura]="true" [grows]="true" [fill]="true" [notes]="linkNotes()" [createNote]="soDoLado() ? null : criaLigada" [selfId]="r.id" [ownTitles]="[nota.noteTitle(), r.game.name]" [templates]="true" [dock]="true" [reguaFora]="true" [zoomDoTexto]="textZoom()" [(value)]="rascunho" />
                  </div>
                } @else {
                <div #textoFicha class="text" [style.zoom]="textZoom()" data-citavel><app-rich-text [text]="r.text" [checkable]="owner() === null && writable() && !editedAside()" [links]="noteLinks()" [anchors]="true" (toggled)="toggleTask($event)" /></div>
                <!-- os marca-páginas (PLANO-MARCA-PAGINAS.md): as fitas na margem, e a da linha sob o mouse para marcar -->
                @if (comFitas()) {
                  <app-marca-paginas #fitas [text]="r.text" [bookmarks]="r.bookmarks ?? []" [canMark]="podeMarcar()" [canPublic]="podePublicar()" [lines]="textoLido()?.nativeElement ?? null" (changed)="mudaFita($event)" />
                }
                }
              }
            } @else if (!note()) {
              <!-- a anotação pode ser só o título: sem aviso de texto em branco -->
              <p class="no-text">{{ owner() ? 'Sem texto nessa ficha.' : 'Sem texto nessa ficha. Dá para escrever depois, em Editar.' }}</p>
            }

            <!-- as reações: o balão com quem reagiu e, na ficha de quem você segue, o reagir; só lendo (escrevendo não faz sentido reagir) -->
            @if (lendo() && !noLugar() && reactTarget(); as t) {
              @if (reactions.canReact(t.code) || reactions.of(t.code, t.ref).length) {
                <div class="reagir-linha">
                  @if (reactions.canReact(t.code)) {
                    <app-reaction-picker [target]="t" />
                  }
                  <app-reaction-bubble [target]="t" />
                </div>
              }
            }
            <!-- a fita da voz que lê a nota, presa ao pé da folha (só aparece lendo) -->
            <app-voz-fita #vozFita [roots]="voiceRoots()" [scroller]="bodyEl()" [key]="r.id" [active]="vista() !== 'cartolina' && !noLugar()" />
          </div>

          @if (lendo() && noLugar()) {
          <!-- escrevendo no lugar: o mesmo pé, fora do que rola, com a régua do Visual (o molde é do RichEditor, que a
               deixa para quem a desenha: reguaFora) e, na ponta, o Cancelar e o Salvar na voz do Finalizar e do Editar -->
          <footer class="foot escrevendo" (keydown)="teclaNoLugar($event)">
            <!-- o trilho da escrita (D4): no lugar de Detalhes, Comentários e Ao lado, a Anotação (o texto sozinho), a
                 Cartolina, o Kanban e os Flashcards, que abrem a folha ao lado, e o Ao lado, à parte -->
            <nav class="trilho trilho-escrita" aria-label="Partes da anotação">
              @for (x of trilhoEscrita(); track x.id) {
                <button
                  type="button"
                  class="etq-trilho"
                  [attr.data-trilho]="x.id"
                  [attr.aria-pressed]="x.id === 'ao-lado' ? null : (ladoEscrita() ?? 'anotacao') === x.id"
                  [attr.aria-haspopup]="x.id === 'ao-lado' ? 'dialog' : null"
                  [attr.aria-controls]="x.id === 'ao-lado' || x.id === 'anotacao' ? null : 'leitura-escrita' + sufixo()"
                  [attr.aria-label]="x.label"
                  [title]="x.label"
                  (click)="trilhoEscritaPicked(x.id)"
                  (pointerenter)="preparaLado(x.id)"
                  (focus)="preparaLado(x.id)"
                >
                  <lucide-icon [img]="x.icon" [size]="16" aria-hidden="true" />
                  <span class="etq-nome" aria-hidden="true">{{ x.name }}</span>
                  @if (x.marca) {
                    <span class="etq-marca" aria-hidden="true"></span>
                  }
                </button>
              }
            </nav>
            @if (editorNoLugar()?.regua(); as regua) {
              <ng-container *ngTemplateOutlet="regua.tpl; context: regua.ctx" />
            } @else {
              <span class="regua-vaga" aria-hidden="true"></span>
            }
            <div class="actions">
              <!-- o Mais da escrita (D7): Finalizar, que salva antes, e Apagar (a nova, que ainda não está no mural, não tem) -->
              @if (maisEscrevendo().length) {
                <app-more-menu class="mais-menu" [items]="maisEscrevendo()" [label]="note() ? 'Mais ações da anotação' : 'Mais ações da ficha'" [caption]="review()?.game?.name ?? ''" [dark]="escura()" (picked)="onMaisEscrevendo($event)" />
              }
              <button type="button" class="btn-quiet pe-cancelar" title="Cancelar (Esc)" (click)="cancelarNoLugar()">
                <lucide-icon [img]="CloseIcon" [size]="16" aria-hidden="true" />
                <span class="nome-acao">Cancelar</span>
              </button>
              @if (praDepois()) {
                <button type="button" class="btn-quiet pe-depois" title="Guarda só o nome e a capa, fora do mural" (click)="guardaPraDepois()">
                  <lucide-icon [img]="LaterIcon" [size]="16" aria-hidden="true" />
                  <span class="nome-acao">Salvar pra depois</span>
                </button>
              }
              <!-- o salvar e a setinha do outro jeito (sem o Feed, ou com ele), como no editor de sempre (ui/feed-menu.ts) -->
              <span class="pregar" [class.dividido]="comFeed()">
                <button type="button" class="btn-ink pe-salvar" [title]="(nova() ? pregar() : 'Salvar') + ' (' + saveKey + ')'" aria-keyshortcuts="Control+S Meta+S" (click)="salvarNoLugar()">
                  <lucide-icon [img]="nova() ? PinIcon : SaveIcon" [size]="16" aria-hidden="true" />
                  <span class="nome-acao">{{ nova() ? pregar() : 'Salvar' }}</span>
                  @if (porSalvar()) {
                    <span class="por-salvar"><span class="sr-only">, com mudanças por salvar</span></span>
                  }
                </button>
                @if (comFeed()) {
                  @defer (on idle) {
                    <app-feed-menu pe [dark]="escura()" [verb]="nova() ? 'pregar' : 'salvar'" [label]="feedOutro().label" [hint]="feedOutro().hint" [announce]="!nota.announces()" (picked)="salvarNoLugar(true)" />
                  } @placeholder {
                    <span class="seta-vaga" aria-hidden="true"></span>
                  }
                }
              </span>
            </div>
          </footer>
          } @else if (lendo()) {
          <footer class="foot" [class.feita]="note() && !!doneOf(r)" [class.acendeu]="stampedNow()">
            <!-- o trilho (PLANO-LEITURA-UNIFICADA.md, D5): as etiquetas de tinta que abrem a folha ao lado. Mora no pé: no
                 computador sai pela beirada direita da ficha; no celular (e com duas anotações) fica deitado nele -->
            @if (rail().length) {
              <nav class="trilho" [attr.aria-label]="note() ? 'Mais da anotação' : 'Mais da ficha'">
                @for (x of rail(); track x.id) {
                  <button
                    type="button"
                    class="etq-trilho"
                    [attr.data-trilho]="x.id"
                    [attr.aria-pressed]="x.id === 'ao-lado' ? null : sideShown() === x.id"
                    [attr.aria-haspopup]="x.id === 'ao-lado' ? 'dialog' : null"
                    [attr.aria-controls]="x.id === 'ao-lado' ? null : 'leitura-' + x.id + sufixo()"
                    [attr.aria-label]="x.label"
                    (click)="railPicked(x.id)"
                  >
                    <lucide-icon [img]="x.icon" [size]="16" aria-hidden="true" />
                    <span class="etq-nome" aria-hidden="true">{{ x.name }}</span>
                    @if (x.count; as n) {
                      <span class="etq-n" aria-hidden="true">{{ n }}</span>
                    }
                  </button>
                }
              </nav>
            }
            @if (owner(); as ownerName) {
              @let name = r.sharedBy?.nome ?? ownerName;
              @if (name === 'Você') {
                <p>{{ note() ? 'Sua anotação' : 'Sua resenha' }}</p>
              } @else if (solta() !== 'visita' && (r.sharedBy?.codigo ?? ownerCode()); as code) {
                <!-- o nome leva ao perfil de quem escreveu (a compartilhada, ao do dono dela) -->
                <p>
                  {{ note() ? 'Anotação de' : 'Resenha de' }}
                  <button type="button" class="dono-link" [attr.aria-label]="'Ver o perfil de ' + name" (click)="openOwner(code)">{{ name }}</button>
                </p>
              } @else {
                <p>{{ (note() ? 'Anotação de ' : 'Resenha de ') + name }}</p>
              }
              <ng-container *ngTemplateOutlet="peFeitaTpl; context: { $implicit: r }" />
              @if (!solta()) {
                <button type="button" class="btn-ink" (click)="closeOwn()">Fechar</button>
              }
            } @else {
            <!-- o que se faz de vez em quando (fixar, compartilhar, escrever outra vez, lado a lado, apagar)
                 fica guardado no menu do "Mais" (o remendo do site); no pé, só o que se usa toda hora -->
            <app-more-menu class="mais-menu" [items]="moreItems()" [label]="note() ? 'Mais ações da anotação' : 'Mais ações da ficha'" [caption]="r.game.name" [dark]="escura()" (picked)="onMore($event)" />
            <ng-container *ngTemplateOutlet="peFeitaTpl; context: { $implicit: r }" />
            <div class="actions">
              <!-- o check da anotação inteira: finaliza (e ela sai do mural com a fita) ou abre de novo -->
              @if (note() && writable()) {
                <button type="button" class="btn-quiet finalizar" [attr.aria-pressed]="!!doneOf(r)" (click)="finish()">
                  <lucide-icon [img]="doneOf(r) ? ReopenIcon : CheckedIcon" [size]="16" aria-hidden="true" />
                  <span class="nome-acao">{{ doneOf(r) ? 'Abrir de novo' : 'Finalizar' }}</span>
                </button>
              }
              @if (canvas()) {
                <!-- o canvas se edita na página dele (aqui ele só se vê) -->
                <button type="button" class="btn-ink" (click)="openCanvas()">
                  <lucide-icon [img]="CanvasIcon" [size]="16" aria-hidden="true" />
                  <span class="nome-acao">Abrir o canvas</span>
                </button>
              } @else if (writable() || note()) {
                <!-- a compartilhada que só se lê também: o Editar escreve só o seu lado (o Kanban e o flashcard, D9) -->
                <button type="button" class="btn-ink" [attr.title]="writable() ? null : 'Editar o seu Kanban e flashcard'" (click)="editHere()">
                  <lucide-icon [img]="EditIcon" [size]="16" aria-hidden="true" />
                  <span class="nome-acao">Editar</span>
                </button>
              } @else {
                <p class="so-leitura">Você só lê esta anotação</p>
              }
            </div>
            }
          </footer>
          }
          <!-- finalizada (PLANO-SELO-FINALIZADA.md, a D do laboratório): o aviso no pé, junto do "Abrir de novo" (ou do
               Fechar, na visita), com o visto, FINALIZADA e o dia curto; o dia inteiro no title e no leitor de tela -->
          <ng-template #peFeitaTpl let-r>
            @if (note() && doneOf(r); as at) {
              <p class="pe-feita" [title]="doneSaid(r, 'Finalizada')">
                <svg class="visto" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.2 12.9c1.9 1.4 3.5 3 4.9 5 2.9-5.3 6.6-9.4 10.8-12.2" /></svg>
                <span class="pe-nome" aria-hidden="true">Finalizada@if (!r.doneAt) {<span class="pe-para"> para você</span>}</span>
                <span class="pe-dia" aria-hidden="true">· {{ doneDayShort(at) }}</span>
                <span class="sr-only">{{ doneSaid(r, 'Finalizada') }}</span>
              </p>
            }
          </ng-template>
        </article>

        <!-- a folha ao lado da escrita (PLANO-EDITAR-NA-LEITURA.md, D4): a Cartolina, o Kanban e os Flashcards, cada um com a
             prévia dele. Montada na primeira vez que abre, e fica (escondida na Anotação) até a escrita acabar: a carta
             mora na peça dela, e nada se perde ao trocar de parte -->
        @if (noLugar() && ladoMontado()) {
          <aside [id]="'leitura-escrita' + sufixo()" class="ficha cartolina lado escrita-lado" [hidden]="!ladoEscrita()" [class.saindo]="ladoSaindo()" [class.chegando]="ladoChegando()" [class.aquecendo]="aquecendoLado() && !ladoEscrita()" [attr.inert]="!ladoEscrita() || ladoSaindo() ? '' : null" [class.com-capa]="comCapa()" [class.leitura-escura]="escura()" tabindex="-1" [style.--stock]="'var(--stock-' + pin().stock + ')'" [attr.data-cor]="pin().stock" [attr.aria-labelledby]="'escrita-titulo' + sufixo()" (keydown)="teclaNoLugar($event)">
            <header class="head" [style]="comCapa() ? null : headPaper()">
              <button type="button" class="btn-quiet volta-ficha" (click)="abreLado(null)">
                <lucide-icon [img]="BackIcon" [size]="18" aria-hidden="true" />
                Voltar para o texto
              </button>
              <h3 class="lado-titulo" [id]="'escrita-titulo' + sufixo()">{{ nomeDoLado() }}</h3>
              <button type="button" class="icon-btn fecha-lado" (click)="abreLado(null)" [attr.aria-label]="'Fechar ' + nomeDoLado()">
                <lucide-icon [img]="CloseIcon" [size]="22" aria-hidden="true" />
              </button>
            </header>
            <div class="lado-corpo escrita-corpo">
              @defer (on immediate) {
                <app-escrita-lado #escritaLado [nota]="nota" [parte]="ultimaParte()" [idSuffix]="sufixo()" [texto]="ladoEscrita() ? rascunho() : null" (chooseGroup)="escolheGrupo()" (editBack)="voltaAoTexto()" />
              } @placeholder {
                <p class="abrindo" role="status"><span class="carregando" aria-hidden="true"></span>Abrindo…</p>
              }
            </div>
          </aside>
        }
        <!-- a folha ao lado (PLANO-LEITURA-UNIFICADA.md, D6): os Detalhes da anotação, do trilho -->
        @if (lendo() && (detailsOpen() || leituraLadoSaindo() === 'detalhes') && details(); as dt) {
          <aside [id]="'leitura-detalhes' + sufixo()" class="ficha cartolina lado detalhes-lado" [class.saindo]="leituraLadoSaindo() === 'detalhes'" [attr.inert]="leituraLadoSaindo() === 'detalhes' ? '' : null" [class.com-capa]="comCapa()" [class.leitura-escura]="escura()" tabindex="-1" [style.--stock]="'var(--stock-' + pin().stock + ')'" [attr.data-cor]="pin().stock" [attr.aria-labelledby]="'detalhes-titulo' + sufixo()">
            <header class="head" [style]="comCapa() ? null : headPaper()">
              <button type="button" class="btn-quiet volta-ficha" (click)="toggleDetails(false)">
                <lucide-icon [img]="BackIcon" [size]="18" aria-hidden="true" />
                Voltar para a ficha
              </button>
              <h3 class="lado-titulo" [id]="'detalhes-titulo' + sufixo()">Detalhes</h3>
              <button type="button" class="icon-btn fecha-lado" (click)="toggleDetails(false)" aria-label="Fechar os detalhes">
                <lucide-icon [img]="CloseIcon" [size]="22" aria-hidden="true" />
              </button>
            </header>
            <app-reader-details
              class="lado-corpo"
              [data]="dt"
              (folderOpened)="openFolder($event)"
              (peopleOpened)="openShare()"
              (boardOpened)="openBoard($event)"
              (deckOpened)="openDeck($event)"
              (dayOpened)="openDay($event)"
              (moreReminders)="allRemindersShown.set(true)"
            >
              <!-- um @if só, com o selo como raiz: dentro de dois blocos o select do ng-content não o casava e ele sumia -->
              @if (board()?.deps; as deps) {
                <app-kanban-deps detalhes-deps class="dependencias" [noteId]="r.id" [owner]="r.game.name" [deps]="deps" (opened)="openDep($event)" (edit)="editHere('kanban')" />
              }
            </app-reader-details>
          </aside>
        }
        @if (lendo() && commentable()) {
          @if (commentTarget(); as ct) {
            @if (commentsOpen() || leituraLadoSaindo() === 'comentarios') {
              <aside [id]="'leitura-comentarios' + sufixo()" class="ficha cartolina lado comentarios-lado" [class.saindo]="leituraLadoSaindo() === 'comentarios'" [attr.inert]="leituraLadoSaindo() === 'comentarios' ? '' : null" [class.com-capa]="comCapa()" [class.leitura-escura]="escura()" tabindex="-1" [style.--stock]="'var(--stock-' + pin().stock + ')'" [attr.data-cor]="pin().stock" aria-labelledby="comentarios-titulo">
                <header class="head" [style]="comCapa() ? null : headPaper()">
                  <!-- em tela estreita a folha cobre a ficha: o caminho de volta fica à esquerda, escrito -->
                  <button type="button" class="btn-quiet volta-ficha" (click)="toggleComments(false)">
                    <lucide-icon [img]="BackIcon" [size]="18" aria-hidden="true" />
                    Voltar para a ficha
                  </button>
                  <button type="button" class="icon-btn fecha-lado" (click)="toggleComments(false)" aria-label="Fechar os comentários">
                    <lucide-icon [img]="CloseIcon" [size]="22" aria-hidden="true" />
                  </button>
                </header>
                @if (masked() && !spoilersOk()) {
                  <!-- a ficha está em segredo: a conversa sobre ela conta o que a ficha esconde -->
                  <div class="guarda">
                    <p>Os comentários podem contar o que esta ficha está escondendo.</p>
                    <button type="button" class="btn-ink" (click)="spoilersOk.set(true)">
                      <lucide-icon [img]="RevealIcon" [size]="19" aria-hidden="true" />
                      Ver os comentários
                    </button>
                  </div>
                } @else {
                  <!-- a folha em si (com o editor de texto) chega num pedaço à parte, só para quem abre -->
                  @defer (on immediate) {
                    <app-comments-panel [target]="ct" [ownerName]="commentOwner()" [own]="(owner() === null && !leaves()) || (!!ownerCode() && ownerCode() === comments.myCode())" [audience]="commentAudience()" [quote]="quote()" (leave)="leaveTo($event)" />
                  } @placeholder {
                    <p class="abrindo" role="status"><span class="carregando" aria-hidden="true"></span>Abrindo os comentários…</p>
                  }
                }
              </aside>
            }
          }
        }

        <!-- selecionou um trecho do texto: os remendos aparecem no fim da seleção, cada um o seu. O "Citar" (só na
             leitura de sempre, com a folha de comentários aberta ao lado; na tela estreita, com ela fechada) leva o trecho aos comentários; o "Nova nota" (na anotação em
             que você escreve) cria uma anotação sobre ele, e o trecho vira link para ela (PLANO-NOTA-DE-REFERENCIA.md) -->
        @if (vista() !== 'cartolina' && picked(); as p) {
          <div class="remendos" [style.left.px]="p.left" [style.top.px]="p.top">
            @if (p.quote) {
              <button type="button" class="citar" (pointerdown)="$event.preventDefault()" (click)="quoteSelection()">
                <lucide-icon [img]="QuoteIcon" [size]="17" aria-hidden="true" />
                Citar
              </button>
            }
            @if (podeMarcar()) {
              <button type="button" class="marcar" (pointerdown)="$event.preventDefault()" (click)="marcaSelecao()" title="Pôr um marca-página na linha do trecho">
                <lucide-icon [img]="MarcaIcon" [size]="17" aria-hidden="true" />
                Marcar
              </button>
            }
            @if (p.spot) {
              <button type="button" class="anotar" (pointerdown)="$event.preventDefault()" (click)="referSelection()" title="Criar uma anotação sobre o trecho, que vira um link para ela">
                <lucide-icon [img]="NewNoteIcon" [size]="17" aria-hidden="true" />
                Nova nota
              </button>
            }
            <!-- o trecho é uma palavra do Dicionário Japonês: o resumo dela e, se é uma só e falta aprender, marcar -->
            @if (p.words.length) {
              <button type="button" class="consultar" (pointerdown)="$event.preventDefault()" (click)="consultSelection()" title="Ver o que o Dicionário Japonês sabe sobre a palavra">
                <lucide-icon [img]="DictIcon" [size]="17" aria-hidden="true" />
                No dicionário
              </button>
              @if (toLearn(p.words); as w) {
                <button type="button" class="aprender" (pointerdown)="$event.preventDefault()" (click)="learnSelection(w)" [title]="'Marcar ' + w.text + ' como aprendida'">
                  <span class="mini-selo" lang="ja" aria-hidden="true">済</span>
                  Aprendida
                </button>
              }
            }
          </div>
        }
        <!-- a folhinha do verbete do trecho, num pedaço à parte, só quando abre -->
        @if (wordSheet(); as ws) {
          @defer (on immediate) {
            <app-word-sheet [words]="ws.words" [query]="ws.query" (closed)="wordSheet.set(null)" />
          }
        }
        </div>

        <!-- só a cartolina: a ficha como fica pregada no mural, grande, no meio da tela, com os mesmos
             botões da faixa em cima dela (o primeiro volta à leitura). Um toque na ficha também volta, e
             o toque no escuro em volta fecha, como na leitura. Com duas abertas, ela fica no lado dela (PLANO-LADO-A-LADO.md,
             D1), e o toque no vazio em volta não fecha nada -->
        @if (vista() === 'cartolina') {
          <div class="na-parede" (backdropClose)="split() || close()">
            <div class="em-pe">
              <div class="vistas vistas-giz" role="group" aria-label="Jeito de ver a ficha">
                <button type="button" class="giz-btn ver-cartolina" (click)="setView('leitura')" aria-label="Voltar à leitura" title="Voltar à leitura">
                  <lucide-icon [img]="ReadIcon" [size]="20" aria-hidden="true" />
                </button>
                <button type="button" class="giz-btn fecha" (click)="closeOwn()" [attr.aria-label]="split() ? 'Fechar só esta' : 'Fechar'" [title]="split() ? 'Fechar só esta' : 'Fechar'">
                  <lucide-icon [img]="CloseIcon" [size]="22" aria-hidden="true" />
                </button>
              </div>
              <div class="cartolina-grande" [style.zoom]="cardZoom()">
                <app-review-card [review]="r" [canvasBoard]="canvasBoard()" [preview]="true" [masked]="masked()" [looks]="cardLooks()" [times]="r.revisitOf ? 1 : times().length || 1" (opened)="setView('leitura')" />
              </div>
            </div>
          </div>
        }

        <!-- a folhinha da nota nova (o trecho é o título), num pedaço à parte, só quando abre -->
        @if (quickNote(); as qn) {
          @defer (on immediate) {
            <app-quick-note-sheet [piece]="qn.spot.text" [from]="qn.from" [shared]="qn.shared" (linked)="linkPiece($event)" (closed)="quickNoteClosed()" />
          }
        }
        <!-- o que a nota nova fez, para o leitor de tela (os olhos veem o link aparecer no texto) -->
        <p class="sr-only" role="status">{{ said() }}</p>

        <!-- a ficha aberta pelo link: a assinatura do site, a giz na parede, embaixo dela -->
        @if (solta() && vista() === 'leitura') {
          <a class="assinatura" href="./">feito no <span class="assinatura-nome">Murall</span></a>
        }
        <!-- quem abriu pelo link não tem o Mais: o PDF é um remendo de feltro (o do menu da anotação)
             pregado no canto da página -->
        @if (solta() && !masked() && vista() === 'leitura') {
          <button type="button" class="baixar-pdf" [attr.aria-busy]="pdfBusy()" title="Abre a impressão: escolha “Salvar como PDF”" (click)="savePdf()">
            <lucide-icon class="baixar-pdf-ico" [img]="PdfIcon" [size]="18" aria-hidden="true" />
            <span class="baixar-pdf-nome">{{ pdfBusy() ? 'Preparando…' : 'Baixar em PDF' }}</span>
          </button>
        }

        <!-- o link da ficha, num pedaço à parte, só quando abre -->
        @if (linkOpen()) {
          @defer (on immediate) {
            <app-link-sheet [review]="r" [code]="linkCode()" (closed)="linkOpen.set(false)" (left)="close()" />
          }
        }

        <!-- as configurações da ficha (os comentários), num pedaço à parte, só quando abre -->
        @if (configOpen()) {
          @defer (on immediate) {
            <app-card-config [review]="r" (closed)="configOpen.set(false)" />
          }
        }

        <!-- as folhas das compartilhadas: cada uma num pedaço à parte, só quando abre -->
        @if (shareOpen()) {
          @defer (on immediate) {
            <app-share-sheet [noteId]="r.id" (closed)="closeShare()" (left)="leave()" />
          }
        }
        @if (conflictOpen()) {
          @defer (on immediate) {
            <app-conflict-sheet [noteId]="r.id" (closed)="conflictOpen.set(false)" (resolved)="afterConflict()" />
          }
        }
        @if (organizeOpen()) {
          @defer (on immediate) {
            <app-organize-sheet [noteId]="r.id" (closed)="closeOrganize()" />
          }
        }
      } @else if (dictionary()) {
        <!-- o Dicionário Japonês ao lado (PLANO-LADO-A-LADO.md, D5): a ficha de fichário dele, com a faixa (o nome e o X),
             e a mesma peça da página, com o estado só dela; sozinho (a primeira saiu), o trilho com o Ao lado -->
        <div class="par">
          <article class="ficha cartolina dicionario-lado" style="--stock: var(--stock-rosa-escuro)" data-cor="rosa-escuro">
            <header class="head faixa-nome">
              <h2 [id]="'leitura-titulo' + sufixo()" class="title" tabindex="-1"><span class="selo-dic" lang="ja" aria-hidden="true">辞</span>Dicionário Japonês</h2>
              <button type="button" class="icon-btn fecha" (click)="closeOwn()" [attr.aria-label]="dictionaryAlone() ? 'Fechar' : 'Fechar só esta'" [attr.title]="dictionaryAlone() ? null : 'Fechar só esta'">
                <lucide-icon [img]="CloseIcon" [size]="22" aria-hidden="true" />
              </button>
            </header>
            <div class="body corpo-dicionario">
              @defer (on immediate) {
                <app-dictionary-view [local]="true" />
              } @placeholder {
                <p class="abrindo" role="status"><span class="carregando" aria-hidden="true"></span>Abrindo o dicionário…</p>
              }
            </div>
            @if (dictionaryAlone()) {
              <footer class="foot">
                <nav class="trilho" aria-label="Mais do dicionário">
                  <button type="button" class="etq-trilho" data-trilho="ao-lado" aria-haspopup="dialog" aria-label="Abrir outra coisa ao lado" (click)="askBeside()">
                    <lucide-icon [img]="AddIcon" [size]="16" aria-hidden="true" />
                    <span class="etq-nome" aria-hidden="true">Ao lado</span>
                  </button>
                </nav>
              </footer>
            }
          </article>
        </div>
      }
        <!-- o "Escolher a nota" do Ao lado (PLANO-LADO-A-LADO.md, D3): as fichas de quem é a leitura (as suas, ou as que
             a pessoa visitada publicou), sem a aberta, e, em cima, o Dicionário Japonês (quando ele ainda não está
             aberto). Fora da ficha: com o dicionário sozinho (a primeira saiu), é ele quem o abre -->
        @if (pickBeside()) {
          @defer (on immediate) {
            <app-card-picker
              [(open)]="pickBeside"
              [withCanvas]="true"
              [selfId]="pickerSelf()"
              [source]="owner() === null ? null : pool()"
              [folderTree]="owner() === null ? null : folderTree()"
              [extra]="segunda() === 'dicionario' || !review() ? null : dictionaryRow"
              heading="Abrir ao lado"
              [hint]="segunda() === 'dicionario' ? 'Uma anotação, análise ou canvas, para ver ao lado do dicionário.' : !review() ? 'Uma anotação, análise ou canvas, para ver ao lado desta.' : 'Uma anotação, análise, canvas ou o dicionário, para ver ao lado desta.'"
              footHint="Toque numa para abrir ao lado."
              [emptyText]="owner() === null ? 'Você ainda não tem outras fichas.' : 'Não há outras fichas à mostra aqui.'"
              (picked)="pickedBeside($event)"
              (extraPicked)="pickedDictionary()"
            />
          }
        }
        <!-- a segunda anotação, lado a lado (PLANO-DUAS-NOTAS.md): a mesma leitura, no modo ao lado, dentro
             desta. O que ela faz que é da página (o editor, apagar) passa por aqui; as folhas, a cartolina e o
             zoom dela ficam nela (PLANO-LADO-A-LADO.md, D1). Fora da ficha desta: se esta sai com a segunda editando
             (D8), a segunda fica, sozinha, sem perder o que se escreve -->
        @if (segunda()) {
          <app-review-reader
            #ladoB
            [aoLado]="true"
            (edit)="edit.emit($event)"
            (editBoard)="editBoard.emit($event)"
            (saved)="sideSaved($event)"
            (remove)="sideRemove($event)"
            (revisit)="sideRevisit($event)"
            (createNote)="sideCreate($event)"
            (revealedChange)="revealedChange.emit($event)"
            (closeAll)="close()"
            (left)="closeBeside()"
          />
        }

    </dialog>
  `,
  styleUrls: ['./review-reader.scss', './review-reader-pe.scss', './review-reader-escuro.scss'],
})
export class ReviewReader implements Room {
  readonly edit = output<string>();
  /** "Mudar as dependências": o editor da anotação, na aba Kanban. */
  readonly editBoard = output<string>();
  readonly remove = output<string>();
  /** Pediu para escrever mais uma vez da obra (rejogada, releitura, reassistida). */
  readonly revisit = output<string>();
  /** Tocou num link para uma anotação que não existe: criar uma com esse título. */
  readonly createNote = output<{ title: string; from: string }>();
  /** "Revelar a nota" (ou "Esconder a nota") na ficha em segredo: as vezes da obra, para o mural de quem abriu seguir. */
  readonly revealedChange = output<{ ids: string[]; revealed: boolean }>();

  // ===== Duas anotações lado a lado (PLANO-DUAS-NOTAS.md) =====
  /**
   * A segunda anotação, aberta à direita da primeira: esta leitura é ela, dentro da de fora (um `<dialog>`
   * aberto sem ser modal, no fluxo do de fora). O que ela faz que é da página passa pela de fora.
   */
  readonly aoLado = input(false);
  /** (Ao lado) A leitura inteira fecha, as duas (um caminho para fora dela: o quadro, a pasta, o perfil). */
  readonly closeAll = output<void>();
  /** (Ao lado) Só ela sai (o X dela, finalizada, saiu do mural, a pessoa saiu da compartilhada): a primeira fica. */
  readonly left = output<void>();
  /**
   * (Ao lado, no editor de sempre que saiu da frente: PLANO-LADO-A-LADO-REVISAO.md, R3) Onde esta fica: à direita (o
   * de sempre), à esquerda da outra, ou sozinha no lugar da folha.
   */
  readonly lugar = input<'direita' | 'esquerda' | 'sozinha'>('direita');
  /** (Ao lado, sem a leitura de fora) O editor daqui ficou sozinho e pediu o Ao lado: quem usa abre o seletor. */
  readonly besideAsked = output<void>();
  /**
   * Há duas abertas e esta é uma delas (PLANO-LADO-A-LADO.md): cada uma é um lugar, e o que ela abre (as folhas, a
   * cartolina, o zoom) fica no lado dela; o X dela fecha só ela.
   */
  protected readonly split = computed(() => this.aoLado() || !!this.segunda());

  // ===== Editar ao lado (PLANO-LADO-A-LADO.md, D7 e D8) =====
  /** Salvou: quem usa faz o que faz com qualquer ficha salva (ela cai no mural, o aviso). */
  readonly saved = output<SavedEvent>();
  /** (Ao lado) A leitura de fora, onde esta mora. */
  private readonly outer = inject(ReviewReader, { skipSelf: true, optional: true });
  /** A anotação que se escreve aqui, ou null. */
  editingId(): string | null {
    return this.noLugar() ? (this.review()?.id ?? null) : null;
  }
  /** Está escrevendo aqui. */
  escreve(): boolean {
    return this.noLugar();
  }
  /** Sai da escrita no lugar sem perguntar (a anotação saiu daqui: não há mais onde salvar). */
  private largaEscrita(): void {
    if (this.noLugar()) this.saiDoLugar();
  }
  /** A outra das duas: a de fora (desta, ao lado) ou a de dentro (da de fora). */
  private other(): ReviewReader | null {
    return this.aoLado() ? this.outer : (this.ladoB() ?? null);
  }

  /**
   * O Editar: sozinha, o editor de sempre (quem usa fecha a leitura e abre o editor); com duas abertas, o editor aqui,
   * no lugar da ficha, e a outra continua. A mesma anotação não se edita nos dois lados: o foco vai para o editor que
   * já está aberto, com o aviso.
   */
  protected editHere(tab?: 'kanban'): void {
    const r = this.review();
    if (!r) return;
    const other = this.split() ? this.other() : null;
    if (other?.editingId() === r.id) {
      other.focusEditor();
      this.toasts.show('Esta anotação já está aberta para editar no outro lado.');
      return;
    }
    // tela única: a sua anotação se edita ali mesmo, no lugar do texto (também lado a lado, D9)
    if (this.editaNoLugar()) {
      this.editarNoLugar();
      if (tab) this.abreLado(tab, true);
      return;
    }
    // o resto (só com a trava da análise desligada) vai para o editor de sempre: o editor embutido de um lado saiu (D11)
    return tab ? this.editBoard.emit(r.id) : this.edit.emit(r.id);
  }

  // ===== O Editar de fora da leitura (PLANO-EDITAR-NA-LEITURA.md, R11) =====
  /**
   * O Editar de uma anotação vindo de fora da leitura (o menu da ficha, o quadro, os Flashcards): ela abre na leitura e já
   * escreve no lugar, com a parte pedida aberta ao lado. false: não é uma que se escreve aqui (o canvas, a compartilhada
   * que só se lê escreve só o seu lado, D9), e quem usa abre o editor de sempre. `fechaAoSair`: quem pediu é a página da
   * anotação (o Detalhes do canvas, D8), e o Salvar e o Cancelar voltam para ela, fechando a leitura. `progresso`: o "Ver o progresso" de uma carta, a folha dos
   * Flashcards com o progresso aberto e o foco nele (PLANO-TELA-UNICA-EM-TUDO.md, D10).
   */
  escrever(r: Review, parte?: ParteDoLado, progresso = false, fechaAoSair = false): boolean {
    // (a compartilhada que só se lê também: escreve só o seu lado, D9; e o canvas, o nome e a linha, D8)
    if (!isNote(r) && !analiseAqui(r)) return false;
    this.whenFree(() => {
      this.open(r);
      this.editarNoLugar();
      this.fechaAoSair = fechaAoSair;
      if (progresso) {
        this.abreLado('flashcard');
        void this.mostraProgresso();
      } else if (parte && !(parte === 'cartolina' && this.soDoLado())) this.abreLado(parte, true);
    });
    return true;
  }

  /** O progresso da carta aberto na folha dos Flashcards, quando ela chegar à vista (o foco vai para ele, não para a folha). */
  private async mostraProgresso(): Promise<void> {
    const lado = await this.ladoPronto();
    if (!lado || this.ladoEscrita() !== 'flashcard' || !(await this.ladoAVista())) return;
    lado.showProgress();
  }

  // ===== Criar na mesma tela (PLANO-EDITAR-NA-LEITURA.md, R7 e D8) =====
  /** A anotação que se escreve é nova: ainda não está no mural (Cancelar a larga; o Salvar a prega). */
  protected readonly nova = signal(false);
  /** A nova saiu sem ser pregada: quem usa larga o que tinha pedido para ela (o lugar no quadro, o lembrete). */
  readonly novaLargada = output<void>();
  /** A análise nova guardada pra depois (R8): quem usa avisa e mostra a fila, como no editor de sempre. */
  readonly drafted = output<SavedEvent>();
  /** O pendente ou o desejo de onde a análise nova vinha, tirado da fila ou da wishlist (o Mais da escrita, R8). */
  readonly draftRemoved = output<string>();
  readonly wishRemoved = output<string>();
  /** O Salvar da nova: "Pregar no mural", ou "Pregar só pra mim" na privada (como o editor de sempre). */
  protected readonly pregar = computed(() => (this.nota.isPrivate() ? 'Pregar só pra mim' : 'Pregar no mural'));
  /** O outro jeito, no bilhete da setinha ao lado do salvar (o mesmo do editor de sempre). */
  protected readonly feedOutro = computed(() => {
    const verb = this.nova() ? 'Pregar' : 'Salvar';
    return this.nota.announces()
      ? { label: `${verb} sem publicar no Feed`, hint: 'Fica no seu mural e no seu perfil, mas não aparece no Feed de quem segue você.' }
      : { label: `${verb} e publicar no Feed`, hint: 'Continua no seu mural e aparece no Feed de quem segue você, como nova a partir de hoje.' };
  });

  /**
   * Uma anotação nova, escrevendo desde o começo, na leitura (D8): a fita com o nome dado (ou vazia, com o cursor nela),
   * o grupo e a pasta de onde se criou, a cartolina pedida (a do card padrão de uma coluna). Veio de outra anotação (um
   * link para uma que não existe): ela é o Voltar, e Cancelar volta para ela.
   */
  criar(o: NovaPedida = {}): void {
    // escrevendo outra com coisa por salvar: pergunta antes
    this.quandoLivreAqui(() => this.criaJa(o));
  }

  /**
   * Como `whenFree`, para a nova que abre nesta leitura: sozinha, pergunta por tudo; com duas abertas, a nova abre só neste
   * lado (D11), e só ele pergunta pelo que se escreve nele: o outro lado fica, com o que se escreve lá.
   */
  private quandoLivreAqui(then: () => void): void {
    if (!this.split()) return this.whenFree(then);
    if (!this.temRascunho()) return then();
    void this.perguntaDescartar().then((ok) => {
      if (!ok) return;
      this.parteAberta.set(null);
      this.noLugar.set(false);
      then();
    });
  }

  private criaJa(o: NovaPedida): void {
    const id = newId();
    const agora = new Date().toISOString();
    const title = o.title?.trim() ?? '';
    const category = o.category?.trim() || null;
    // (a pasta guardada que virou lápide sobe até a viva, como no editor de sempre)
    const folder = category && o.folder ? this.ownFolders.tree().resolve(o.folder, lookKey(category)) : null;
    // (o que a leitura mostra até a escrita começar, no mesmo instante: o rascunho, D2, é quem vale)
    const r = {
      id,
      kind: NOTES,
      game: { name: title, coverUrl: null, source: 'manual' },
      scores: { final: 0 },
      status: 'finalizado',
      difficulty: 'nenhuma',
      verdict: null,
      text: '',
      completedAt: todayISO(),
      stock: o.look?.stock ?? this.store.nextStock(NOTES),
      paper: DEFAULT_NEW_PAPER,
      private: true,
      createdAt: agora,
      updatedAt: agora,
      ...(category ? { category } : {}),
      ...(folder ? { folder } : {}),
    } as Review;
    // (a nova de antes, trocada por esta, sai calada: quem usa já pediu o lugar desta, e largar apagaria o pedido)
    this.nova.set(false);
    this.novaPedida = null;
    this.abreNovaAqui(r, o.from ?? null);
    this.nova.set(true);
    this.novaPedida = { id, title, category, folder, look: o.look ?? null, linkTitle: o.link && title ? title : null };
    this.editarNoLugar();
    // a Nova carta de um baralho: a folha dos Flashcards já aberta, com o baralho pedido (D10); o cursor fica no nome
    // (depois de desenhada: a folha de antes, desmontada pelo começo da escrita, monta de novo e lê o pedido desta)
    const parte = o.parte;
    const aqui = () => this.nova() && this.review()?.id === id;
    if (parte)
      afterNextRender(
        () => {
          if (!aqui()) return;
          this.abreLado(parte);
          // (a folha chegando tira o foco do lugar: sem nome, ele volta à fita quando ela aparece; na janela estreita,
          // onde a folha cobre o texto, fica nela)
          if (!title)
            void this.ladoAVista().then((lado) => {
              if (!aqui()) return;
              this.focaNome();
              if (lado && document.activeElement !== this.fitaNome()?.nativeElement) lado.focus({ preventScroll: true });
            });
        },
        { injector: this.injector },
      );
    // sem nome, o cursor na fita (com o nome do link, ele vai ao texto quando o Visual chega: `voltaAoLugar`)
    if (!title) afterNextRender(() => this.focaNome(), { injector: this.injector });
  }
  /**
   * Uma análise nova, escrevendo desde o começo, na leitura (PLANO-TELA-UNICA-EM-TUDO.md, R8 e D5): a de um mural, com a
   * busca da obra já aberta; a do pendente ou do desejo, com a obra deles (e o mesmo id, que os tira de lá ao pregar); a
   * rejogada, com a obra e a cartolina da original, presa, e Cancelar volta a ler a de onde veio. A música fica no editor
   * de sempre até a R9.
   */
  criarAnalise(o: AnalisePedida): void {
    this.quandoLivreAqui(() => this.criaAnaliseJa(o));
  }

  private criaAnaliseJa(o: AnalisePedida): void {
    const kind = o.draft?.kind ?? o.wish?.kind ?? o.revisitOf?.kind ?? o.kind ?? 'jogos';
    // a rejogada de uma rejogada é mais uma vez da mesma original
    const root = o.revisitOf ? (o.revisitOf.revisitOf ?? o.revisitOf.id) : null;
    const original = root ? (this.store.get(root) ?? o.revisitOf ?? null) : null;
    const id = o.draft?.id ?? o.wish?.id ?? newId();
    const game = o.draft?.game ?? o.wish?.game ?? original?.game ?? null;
    const agora = new Date().toISOString();
    // (o que a leitura mostra até a escrita começar, no mesmo instante: o rascunho é quem vale)
    const r = {
      ...(original ? lookOf(original) : { paper: DEFAULT_NEW_PAPER }),
      id,
      kind,
      game: game ?? { name: '', coverUrl: null, source: 'manual' },
      scores: { final: 0 },
      status: 'finalizado',
      difficulty: 'nenhuma',
      verdict: null,
      text: '',
      completedAt: todayISO(),
      stock: original?.stock ?? this.store.nextStock(kind),
      createdAt: agora,
      updatedAt: agora,
      ...(root ? { revisitOf: root } : {}),
    } as Review;
    this.nova.set(false);
    this.novaPedida = null;
    this.abreNovaAqui(r, o.revisitOf ?? null);
    this.nova.set(true);
    this.novaPedida = {
      id,
      title: game?.name ?? '',
      category: null,
      folder: null,
      look: null,
      linkTitle: null,
      analise: { kind, game, root, original, artId: root ? (original ? artIdOf(original) : root) : id, draft: o.draft ?? null, wish: o.wish ?? null },
    };
    this.editarNoLugar();
    // sem obra, a busca dela já aberta, com o cursor nela
    if (!game) afterNextRender(() => this.nova() && this.review()?.id === id && this.abreBuscaDaObra(), { injector: this.injector });
  }

  /**
   * A nova abre nesta leitura. Sozinha, como qualquer ficha (`open`). Com duas abertas, só neste lado (D11 de
   * PLANO-TELA-UNICA-EM-TUDO.md): o outro lado fica, e o que este mostrava (ou a de onde ela veio) é o Voltar, para onde o
   * Cancelar volta e onde ela fica lida depois de pregada.
   */
  private abreNovaAqui(r: Review, from: Review | null): void {
    if (!this.split()) return this.open(r, null, [], false, null, from);
    this.noLugar.set(false);
    this.largaNova();
    const antes = from ?? this.review();
    if (antes && antes.id !== r.id) this.trail.update((t) => [...t, this.stop(antes)]);
    this.vista.set('leitura');
    this.show(r);
  }

  /**
   * A nova pedida por um link da ficha deste lado (com duas abertas): no grupo e na pasta da anotação do link, como o App
   * faz com a sozinha (`newNote`), escrevendo aqui.
   */
  criarDoLink(title: string, fromId: string): void {
    const origem = this.store.get(fromId) ?? null;
    const nota = origem && isNote(origem) ? origem : null;
    this.criar({ title, category: nota?.category ?? null, folder: nota ? this.ownFolders.of(nota) : null, from: nota, link: true });
  }

  /** O que `criar` (ou `criarAnalise`) pediu, para o rascunho começar dele (ver `comecaCabeca`). */
  private novaPedida: {
    id: string;
    title: string;
    category: string | null;
    folder: string | null;
    look: CardLook | null;
    linkTitle: string | null;
    analise?: { kind: Kind; game: PickedGame | null; root: string | null; original: Review | null; artId: string; draft: Draft | null; wish: Wish | null };
  } | null = null;

  /** A análise nova: sai do mural só com o nome e a capa, na fila do pra depois (como no editor de sempre). */
  protected readonly praDepois = computed(() => this.nova() && this.escreveAnalise() && !this.nota.revisitRoot());

  protected async guardaPraDepois(): Promise<void> {
    const game = this.nota.game();
    const a = this.analise;
    if (!game) {
      this.toasts.show(`Escolha ${this.palavrasDaObra().o} antes de guardar pra depois.`);
      return this.abreBuscaDaObra();
    }
    this.nota.text.set(this.rascunho());
    if (a.hasContent()) {
      const sure = await this.confirmar.ask({ text: 'Pra depois fica só o nome e a capa. As notas e o texto se perdem.', confirm: `Guardar só ${this.palavrasDaObra().o}` });
      if (!sure || !this.nova()) return;
    }
    const now = new Date().toISOString();
    const prev = a.fromDraft();
    const id = this.nota.id();
    this.store.saveDraft({ id, kind: this.nota.kind(), game, createdAt: prev?.createdAt ?? now, updatedAt: now });
    // da wishlist para a fila: o desejo sai de lá com o mesmo id, sem ficar marcado como apagado
    const wish = a.fromWish();
    if (wish) this.store.removeWish(wish.id, false);
    this.saiDaNovaCalada();
    this.drafted.emit({ id, isNew: !prev });
  }

  /** "o jogo", "a série": a obra no gênero do mural. */
  protected readonly palavrasDaObra = computed(() => {
    const p = this.analise.profile();
    return { o: `${g(p, 'o', 'a')} ${p.singular}` };
  });

  /** A nova sai sem pregar e sem perguntar (guardada pra depois, tirada da fila): a leitura fecha. */
  private saiDaNovaCalada(): void {
    const volta = this.backTo();
    this.nova.set(false);
    this.novaPedida = null;
    this.saiDoLugar();
    // com duas abertas, este lado volta ao que mostrava (D11)
    if (this.split() && volta && this.store.get(volta.id)) return this.back();
    this.leaving = true;
    try {
      this.close();
    } finally {
      this.leaving = false;
    }
  }

  /** Tirar da fila ou da wishlist a obra de onde a análise nova vinha: pergunta, e avisa se o escrito se perde. */
  private async tiraDeOndeVeio(): Promise<void> {
    const a = this.analise;
    const draft = a.fromDraft();
    const wish = draft ? null : a.fromWish();
    const de = draft ? 'da fila' : 'da wishlist';
    const obra = draft ?? wish;
    if (!obra) return;
    this.nota.text.set(this.rascunho());
    const text = a.hasContent() ? `“${obra.game.name}” sai ${de}, e as notas e o texto que você escreveu se perdem.` : `“${obra.game.name}” sai ${de}.`;
    const sure = await this.confirmar.ask({ text, confirm: draft ? 'Tirar da fila' : 'Tirar da wishlist' });
    if (!sure || !this.nova() || this.nota.id() !== obra.id) return;
    this.saiDaNovaCalada();
    if (draft) this.draftRemoved.emit(draft.id);
    else this.wishRemoved.emit(obra.id);
  }

  /** A nova sai sem ser pregada: quem usa larga o que pediu para ela. */
  private largaNova(): void {
    if (!this.nova()) return;
    this.nova.set(false);
    this.novaPedida = null;
    this.novaLargada.emit();
  }

  // ===== O Editar no lugar (o laboratório, PLANO-TEXTO-UNICO.md, rodada 5) =====
  /** O texto da anotação está sendo escrito ali mesmo, no lugar dele. */
  protected readonly noLugar = signal(false);
  /** O que se escreve, até Salvar. */
  protected readonly rascunho = signal('');
  /** As anotações que os links podem abrir. */
  protected readonly linkNotes = computed(() => this.store.reviews());
  /** O atalho do Salvar como está no teclado de quem usa (Ctrl+S, ou ⌘S no Mac). */
  protected readonly saveKey = SAVE_KEY;
  /**
   * O link para uma anotação que ainda não existe, criado sem sair da escrita (como no editor de sempre): ela nasce vazia,
   * no grupo e na pasta desta, como o grupo manda (sem o Feed; dentro de uma compartilhada, só sua), com o aviso e o
   * Desfazer que a tira enquanto ninguém mexeu nela.
   */
  protected readonly criaLigada = (title: string): Review | null => {
    const there = resolveNote(this.linkNotes(), title);
    if (there) return there;
    const n = this.nota;
    const category = n.noteCategory();
    const now = new Date().toISOString();
    const note = linkedNote(title, { category, folder: n.noteFolder(), audience: newNoteAudience(this.settings.notesConfig(), category), shared: !!n.sharedRole() }, newId(), now, todayISO());
    if (!note) return null;
    this.store.add(note);
    // como toda ficha nova pregada: o navegador não apaga o mural quando faltar espaço
    void this.backup.protect();
    this.toasts.show(`Anotação criada: “${note.game.name}”`, {
      label: 'Desfazer',
      run: () => {
        // só a que ninguém mexeu desde então (a escrita, a renomeada ou a apagada fica como está)
        const agora = this.store.get(note.id);
        if (agora && agora.updatedAt === note.updatedAt) this.store.remove(note.id);
      },
    });
    return this.store.get(note.id) ?? note;
  };

  /** A linha da análise escrevendo (PLANO-TELA-UNICA-EM-TUDO.md, D3). */
  private etiquetasDaAnalise(): EtiquetaDaNota[] {
    const n = this.nota;
    const a = this.analise;
    const p = a.profile();
    const st = a.status();
    const q = p.amount;
    const h = a.hoursValue();
    const temH = typeof h === 'number' && !Number.isNaN(h);
    const d = a.difficulty();
    const meu = this.owner() === null;
    const comQuem = meu && (!!this.sharedEntry() || !!this.cloud.config());
    return etiquetasDaAnalise({
      status: st ? p.status[st] : null,
      nomeDaData: a.dateLabel(),
      data: n.dateValue(),
      dataValida: n.dateValid(),
      hoje: n.today(),
      quantidade: q ? { nome: q.label, valor: temH ? `${String(h).replace('.', ',')} ${q.unit}` : cap(q.unit), cheia: temH, valida: a.hoursValid() } : null,
      dificuldade: p.difficulty ? { nome: p.difficulty, valor: d === 'nenhuma' ? 'Dificuldade' : DIFFICULTY_LABEL[d], cheia: d !== 'nenhuma' } : null,
      capa: !!n.game()?.coverUrl,
      quem: !comQuem ? null : this.quemDe(n.isPrivate()),
      tentou: this.tentouSalvar(),
      musica: a.music() ? this.musicaDaLinha() : null,
    });
  }

  /** A música escrevendo (R9, D12): quem toca e o que toca no vinil, como a linha diz. */
  private musicaDaLinha(): { artista: string | null; vinil: string; tocaAlgo: boolean; vinilErrado: boolean } {
    const g = this.nota.game();
    const sample = g?.sample ?? null;
    const vinil = !sample ? 'Vinil sem som' : isCatalogSample(sample) ? (g?.sampleTitle ? `No vinil: ${g.sampleTitle}` : 'Trecho do catálogo') : 'Um link meu';
    const errado = this.tentouSalvar() && this.musicaComProblema();
    return { artista: this.nota.noteCategory()?.trim() || null, vinil, tocaAlgo: !!sample, vinilErrado: errado };
  }

  /** A obra como está agora: escrevendo uma análise, a do rascunho (o vinil toca a amostra escolhida, a capa é a nova). */
  protected readonly obraAVista = computed<PickedGame>(() => {
    const r = this.review();
    const g = this.escreveAnalise() ? this.nota.game() : null;
    return g ?? r?.game ?? ({ name: '', coverUrl: null, source: 'manual' } as PickedGame);
  });
  /** Quantas vezes a escrita começou: os campos da música recomeçam a cada vez. */
  protected readonly sessaoDaEscrita = signal(0);
  /** A obra acabou de ser escolhida na busca (a música traz do catálogo o artista e o trecho). */
  protected readonly obraNova = signal(false);
  /** Os artistas que o mural de músicas já tem, os com mais fichas primeiro: as sugestões do Artista. */
  protected readonly artistasDoMural = computed(() => {
    const seen = new Map<string, { name: string; n: number }>();
    for (const r of this.store.reviews()) {
      if (!isMusicReview(r) || !r.category) continue;
      const k = r.category.toLocaleLowerCase('pt-BR');
      const hit = seen.get(k);
      if (hit) hit.n++;
      else seen.set(k, { name: r.category, n: 1 });
    }
    return [...seen.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'pt-BR')).map((x) => x.name);
  });

  /** O Editar desta escreve no lugar do texto: a sua anotação (sozinha ou lado a lado, D9). */
  protected readonly editaNoLugar = computed(() => {
    const r = this.review();
    return !!r && this.lendo() && this.owner() === null && (isNote(r) || analiseAqui(r));
  });
  /**
   * Escrevendo a compartilhada que só se lê (PLANO-TELA-UNICA-EM-TUDO.md, D9): só o seu lado (o lugar no quadro e a carta);
   * o nome, as etiquetas e o texto ficam como lidos, e o Salvar não toca na anotação.
   */
  protected readonly soDoLado = computed(() => this.noLugar() && this.soLiaNoComeco());
  /** Decidido ao entrar na escrita: quem passa a só ler no meio continua com o que escreveu na tela (ver `salvarNoLugar`). */
  private readonly soLiaNoComeco = signal(false);

  // ===== A cabeça da escrita (PLANO-EDITAR-NA-LEITURA.md, R3 e D3) =====
  /**
   * O rascunho da anotação que se escreve no lugar: o nome, as etiquetas e quem vê (o mesmo do editor de sempre, D2).
   * Começa no Editar (`startFrom`); o texto fica em `rascunho` até salvar.
   */
  protected readonly nota = new NotaRascunho();
  /** A parte da análise do rascunho (as notas, o status, as horas): escrevendo uma análise (PLANO-TELA-UNICA-EM-TUDO.md, D2). */
  protected readonly analise = new AnaliseRascunho(this.nota);
  /** Escrevendo uma análise, e não uma anotação. */
  protected readonly escreveAnalise = computed(() => this.noLugar() && !this.nota.notes());
  /** A parte aberta de uma etiqueta da linha (escrevendo), ou null. */
  protected readonly parteAberta = signal<ParteId | null>(null);
  /** O sufixo dos ids da escrita: cada lado o seu, para as duas escrevendo ao mesmo tempo (o rótulo e os rádios não se cruzam). */
  protected readonly sxDaEscrita = computed(() => (this.aoLado() ? '-leitura-b' : '-leitura'));
  /** O link do Vinil que não toca (a parte o diz, e o aviso fica depois de ela fechar): impede salvar, e a etiqueta acende. */
  protected readonly musicaComProblema = signal(false);
  /** Já tentou salvar no lugar: a data errada fica vermelha na parte aberta. */
  protected readonly tentouSalvar = signal(false);
  private readonly linhaDaNota = viewChild(LinhaDaNota);
  private readonly parteDaNota = viewChild(ParteDaNota);
  private readonly fitaNome = viewChild<ElementRef<HTMLElement>>('fitaNome');
  private readonly subNome = viewChild<ElementRef<HTMLElement>>('subNome');
  /** O nome e o subtítulo como estavam no Editar (o que a fita e o subtítulo mostram ao começar). */
  protected readonly nomeDoComeco = signal({ nome: '', sub: '' });
  /** O que está escrito na fita e no subtítulo agora. */
  protected readonly nomeEscrito = signal('');
  protected readonly subEscrito = signal('');
  /** O subtítulo à mostra: o da anotação, ou o aberto pelo Enter no nome (vazio, some ao sair dele). */
  protected readonly subAberto = signal(false);
  /** A cabeça como estava no Editar (o "mudou?" do nome, das etiquetas e de quem vê). */
  private cabecaDoComeco = '';
  private readonly cloud = inject(Cloud);

  /**
   * As etiquetas da linha da cabeça: lendo, as da anotação aberta (as vazias não aparecem); escrevendo, as do rascunho,
   * com a Capa. Quem vê só nas suas, com conta (ou numa compartilhada), como no editor.
   */
  protected readonly etiquetas = computed(() => {
    const r = this.review();
    if (r && this.escreveAnalise()) return this.etiquetasDaAnalise();
    if (!r || !this.note()) return [];
    const meu = this.owner() === null;
    const comQuem = meu && (!!this.sharedEntry() || !!this.cloud.config());
    if (this.noLugar()) {
      const n = this.nota;
      const c = n.noteCategory();
      const pasta = n.noteFolder();
      const caminho = n.folders.tree().path(pasta);
      const resumo = n.sharedSummary();
      return etiquetasDaNota({
        escrevendo: true,
        grupo: c,
        corDoGrupo: c ? categoryColorHex(this.settings.categoryLook(c).color) : null,
        pasta: n.folders.nameOf(pasta),
        caminhoDaPasta: caminho.length ? pathLabel(caminho) : null,
        tags: n.noteTags(),
        data: n.dateValue(),
        dataValida: n.dateValid(),
        hoje: n.today(),
        capa: !!n.game()?.coverUrl,
        quem: !comQuem ? null : resumo ? { curto: resumo.short, falado: resumo.line, icone: this.SharedIcon } : this.quemDe(n.isPrivate()),
      });
    }
    const pasta = meu ? this.ownFolders.of(r) : null;
    const caminho = this.ownFolders.tree().path(pasta);
    const s = this.sharedHere();
    return etiquetasDaNota({
      escrevendo: false,
      grupo: r.category?.trim() || null,
      corDoGrupo: this.groupEar()?.color ?? null,
      pasta: this.ownFolders.nameOf(pasta),
      caminhoDaPasta: caminho.length ? pathLabel(caminho) : null,
      tags: r.tags ?? [],
      data: r.completedAt,
      dataValida: true,
      hoje: todayISO(),
      capa: null,
      quem: !comQuem ? null : s ? { curto: s.line, falado: s.title, icone: this.SharedIcon } : this.quemDe(isPrivate(r)),
    });
  });

  private quemDe(privada: boolean): { curto: string; falado: string; icone: LucideIconData } {
    return privada ? { curto: 'Privada', falado: 'privada: só você vê', icone: this.PrivateIcon } : { curto: 'Pública', falado: 'pública: quem abre o seu mural vê', icone: this.PublicIcon };
  }

  /** Os grupos e as tags que a Parte sugere (as tags, das anotações do mesmo grupo). */
  protected readonly gruposAMao = computed(() => categoryLibrary(this.store.notes(), this.settings.madeGroups()));
  protected readonly tagsAMao = computed(() => tagLibrary(this.notasDoMesmoLugar(), this.settings.pinnedTags(), this.nota.noteCategory()));
  /**
   * As anotações do lugar onde esta fica (o mural, o Kanban ou os dois), como no editor de sempre: a tag de uma tarefa do
   * quadro não aparece para a do mural, nem a do mural para a que vive só no quadro.
   */
  private readonly notasDoMesmoLugar = computed(() => {
    const k = this.nota.kanban;
    const board = !!k.board() && k.column() !== null;
    return this.kanban.notesAt({ board, wall: !board || k.wall() });
  });
  /** A pública que vai ao Feed ao salvar (a setinha do editor; aqui, a dica em Quem vê). */
  protected readonly comFeed = computed(() => !this.nota.readOnly() && !!this.cloud.config() && !this.nota.isPrivate() && this.nota.wasAudience() !== 'publicar');

  /** Abre (ou fecha) a parte de uma etiqueta, com o foco nela. */
  protected alternaParte(id: ParteId): void {
    const abrir = this.parteAberta() !== id;
    if (abrir) this.editorNoLugar()?.fecharPaineis();
    this.abertaDeFora = null;
    this.parteAberta.set(abrir ? id : null);
    if (abrir) afterNextRender(() => this.parteDaNota()?.focar(), { injector: this.injector });
  }

  /** Abre a parte que falta (o "Voltar" de uma pergunta do salvar). */
  protected abreParte(id: ParteId): void {
    this.editorNoLugar()?.fecharPaineis();
    this.abertaDeFora = null;
    const linha = this.linhaDaNota();
    // a etiqueta que mora fora da linha (as caveiras da análise): a parte abre embaixo dela
    const fora = linha && !linha.mostra(id) ? this.dialog().nativeElement.querySelector<HTMLElement>(`[data-abre-parte="${id}"]`) : null;
    if (fora) linha!.mostraSob(fora);
    this.parteAberta.set(id);
    afterNextRender(() => this.parteDaNota()?.focar(), { injector: this.injector });
  }

  /**
   * Quem abre uma parte de fora da linha (PLANO-ANALISE-TELA.md, D3 e D4): as caveiras do julgamento, a etiqueta da
   * Dificuldade da análise (a parte abre embaixo delas), e a capa da escrita (a parte da Capa, embaixo da etiqueta dela).
   * Abre, ou fecha, se já aberta.
   */
  protected alternaDeFora(id: ParteId): void {
    if (this.parteAberta() === id) this.fechaParte();
    else {
      this.abreParte(id);
      this.abertaDeFora = id;
    }
  }
  /** A parte aberta veio de quem mora fora da linha (a capa, as caveiras): o foco volta a ele ao fechar. */
  private abertaDeFora: ParteId | null = null;

  /** O Pronto (ou o Esc) da parte aberta: ela fecha, e o foco volta à etiqueta (ou a quem a abriu fora da linha). */
  protected fechaParte(): void {
    const id = this.parteAberta();
    const deFora = !!id && this.abertaDeFora === id;
    this.abertaDeFora = null;
    this.parteAberta.set(null);
    if (!id) return;
    afterNextRender(
      () => {
        const quem = this.dialog().nativeElement.querySelector<HTMLElement>(`[data-abre-parte="${id}"]`);
        if (deFora && quem) quem.focus();
        else if (!this.linhaDaNota()?.focaEtiqueta(id)) quem?.focus();
      },
      { injector: this.injector },
    );
  }

  /** Clicou fora da linha das etiquetas (no texto, na barra, no pé): a parte solta fecha. Quem a abre de fora (as
   *  caveiras, a capa) cuida dela no clique. */
  protected foraDaParte(e: PointerEvent): void {
    if (!this.noLugar() || !this.parteAberta()) return;
    const alvo = e.target as Element | null;
    if (!alvo || alvo.closest('app-linha-da-nota, [data-abre-parte]')) return;
    this.parteAberta.set(null);
  }

  // ===== O trilho da escrita e a folha ao lado (PLANO-EDITAR-NA-LEITURA.md, R4 e D4) =====
  /** A parte aberta na folha ao lado da escrita (a Cartolina, o Kanban ou os Flashcards), ou null: só o texto. */
  protected readonly ladoEscrita = signal<ParteDoLado | null>(null);
  /** A última parte aberta: a folha fechada guarda a dela (o Kanban sai, a carta e o estojo ficam montados). */
  protected readonly ultimaParte = signal<ParteDoLado>('cartolina');
  /** A folha já foi montada nesta escrita (fica até ela acabar). */
  protected readonly ladoMontado = signal(false);
  /** A folha fechando: ainda à vista, voltando para trás da anotação (folha-ao-lado-motion.ts). */
  protected readonly ladoSaindo = signal(false);
  /** A folha abrindo pela primeira vez: escondida até a peça dela chegar e se desenhar, para andar já pronta. */
  protected readonly ladoChegando = signal(false);
  /** Pré-aquecendo Cartolina/Kanban/Flashcards em tempo ocioso (visibility:hidden) para 0 lag no 1º clique. */
  protected readonly aquecendoLado = signal(false);
  /** Cancela o pré-aquecimento se o usuário sair do Editar ou abrir uma aba antes. */
  private paraAquecimento: (() => void) | null = null;
  /** As partes já pintadas visíveis ao menos uma vez (com layout/ResizeObserver feitos: reabrir desliza sem lag). */
  private readonly partesPintadas = new Set<ParteDoLado>();
  private readonly movLado = new FolhaAoLadoMotion();
  private readonly paraOLado = inject(DestroyRef).onDestroy(() => {
    this.cancelaAquecimento();
    this.movLado.para();
  });
  // pela marca do template, não pela classe: citar a classe traria o estojo e as peças dos Estudos ao bundle da leitura
  private readonly escritaLado = viewChild<EscritaLado>('escritaLado');
  /** O lugar no Kanban como estava no Editar (o "mudou?" dele). */
  private kanbanDoComeco = '';
  protected readonly WriteIcon = ICON.escrever;
  protected readonly KitIcon = ICON.paleta;
  protected readonly CardsIcon = ICON.camadas;
  protected readonly BoardIcon = ICON.colunas;
  /** A carta guardada desta anotação (o pontinho dos Flashcards antes de a folha abrir). */
  private readonly cartaGuardada = computed(() => {
    const r = this.review();
    return !!r && this.study.cardOf().has(r.id);
  });

  /**
   * As etiquetas do trilho escrevendo: Anotação (o texto sozinho), Cartolina, Kanban e Flashcards, com o pontinho de
   * quando têm algo (a ficha enfeitada, a coluna, a carta), e o Ao lado onde cabem duas.
   */
  protected readonly trilhoEscrita = computed(() => {
    const n = this.nota;
    const carta = this.escritaLado()?.flashcardOn() ?? this.cartaGuardada();
    type Etq = { id: 'anotacao' | ParteDoLado | 'ao-lado'; name: string; label: string; icon: LucideIconData; marca: boolean };
    const aoLado: Etq[] = this.canBeside() || this.sozinhaAoLado() ? [{ id: 'ao-lado', name: 'Ao lado', label: 'Abrir outra coisa ao lado, para consultar', icon: this.AddIcon, marca: false }] : [];
    // o canvas (D8): o nome e a linha, sem a Cartolina, o Kanban e os Flashcards (o quadro se escreve na página dele)
    if (this.canvas()) return [{ id: 'anotacao', name: 'Canvas', label: 'Canvas: o nome, o grupo, as tags e quem vê', icon: this.CanvasIcon, marca: false } as Etq, ...aoLado];
    // a análise (D6): a Ficha (o julgamento e o texto), a Cartolina e o Ao lado; o Kanban e os Flashcards são das anotações
    if (!n.notes())
      return [
        { id: 'anotacao', name: 'Ficha', label: 'Ficha: o julgamento e o texto', icon: this.WriteIcon, marca: false } as Etq,
        { id: 'cartolina', name: 'Cartolina', label: n.decorated() ? 'Cartolina: com papel, estampa ou enfeites' : 'Cartolina', icon: this.KitIcon, marca: n.decorated() } as Etq,
        ...aoLado,
      ];
    const out: Etq[] = [
      { id: 'anotacao', name: 'Anotação', label: 'Anotação: só o texto', icon: this.WriteIcon, marca: false },
      ...(this.soDoLado() ? [] : [{ id: 'cartolina' as const, name: 'Cartolina', label: n.decorated() ? 'Cartolina: com papel, estampa ou enfeites' : 'Cartolina', icon: this.KitIcon, marca: n.decorated() }]),
      { id: 'kanban', name: 'Kanban', label: n.kanban.label(), icon: this.BoardIcon, marca: !!n.kanban.columnNow() },
      { id: 'flashcard', name: 'Flashcards', label: carta ? 'Flashcards: esta anotação é um flashcard' : 'Flashcards: ainda não é um flashcard', icon: this.CardsIcon, marca: carta },
    ];
    return [...out, ...aoLado];
  });
  /** A segunda escrevendo, com a primeira fora da frente dela (PLANO-LADO-A-LADO-REVISAO.md, R2): ela pode abrir outra ao lado. */
  protected readonly sozinhaAoLado = computed(() => this.aoLado() && (this.outer ? !this.outer.review() : this.lugar() === 'sozinha'));

  /** O nome da folha aberta, no alto dela. */
  protected readonly nomeDoLado = computed(() => ({ cartolina: 'Cartolina', kanban: 'Kanban', flashcard: 'Flashcards' })[this.ultimaParte()]);

  protected trilhoEscritaPicked(id: 'anotacao' | ParteDoLado | 'ao-lado'): void {
    if (id === 'ao-lado') {
      this.abreLado(null);
      // (a segunda sozinha: o seletor é o da de fora, e a escolhida entra à direita dela)
      if (this.aoLado()) this.editorAsksBeside();
      else this.pickBeside.set(true);
      return;
    }
    if (id === 'anotacao') return this.voltaAoTexto();
    // a etiqueta acesa fecha a folha, como no trilho da leitura
    this.abreLado(this.ladoEscrita() === id ? null : id, true);
  }

  /**
   * A mão chegou na etiqueta de uma parte (ou o foco): a folha se monta já, escondida, para o clique só a mostrar. A
   * primeira Cartolina (o estojo e a prévia da ficha) levava meio segundo se montando depois do clique, antes de andar.
   */
  protected preparaLado(id: 'anotacao' | ParteDoLado | 'ao-lado'): void {
    if (id === 'anotacao' || id === 'ao-lado' || !this.noLugar() || this.ladoEscrita() || this.ladoSaindo()) return;
    if (this.ladoMontado() && this.ultimaParte() === id) return;
    this.escritaLado()?.flush();
    this.ultimaParte.set(id);
    this.ladoMontado.set(true);
  }

  /** Abre a folha ao lado numa parte (ou fecha, com null). Abrindo pelo trilho, o foco vai para a folha. */
  protected abreLado(p: ParteDoLado | null, foco = false): void {
    this.cancelaAquecimento();
    // a observação do Kanban que está sendo escrita passa a valer antes de a parte sair
    this.escritaLado()?.flush();
    this.editorNoLugar()?.fecharPaineis();
    this.parteAberta.set(null);
    const de = this.ladoEscrita();
    if (p) {
      this.ultimaParte.set(p);
      this.ladoMontado.set(true);
    }
    this.ladoEscrita.set(p);
    this.moveOLado(de, p);
    if (foco && p) void this.focaNoLado();
  }

  /** O foco na folha aberta, desenhada: a que se desenha escondida (`ladoChegando`) ganha o foco quando aparecer. */
  private async focaNoLado(): Promise<void> {
    (await this.ladoAVista())?.focus({ preventScroll: true });
  }

  /** A folha aberta, quando ela aparecer (a que se desenha escondida, `ladoChegando`, espera); null se fechou antes. */
  private async ladoAVista(): Promise<HTMLElement | null> {
    const ate = performance.now() + 3000;
    let lado: HTMLElement | null = null;
    do {
      await umQuadro();
      lado = this.dialog().nativeElement.querySelector<HTMLElement>(`#leitura-escrita${this.sufixo()}`);
    } while ((!lado || lado.classList.contains('chegando')) && this.ladoEscrita() && performance.now() < ate);
    return lado && this.ladoEscrita() && !lado.classList.contains('chegando') ? lado : null;
  }

  /**
   * O movimento da folha entre `de` e `para` (folha-ao-lado-motion.ts). Abrindo, mede a anotação antes e anda depois de
   * desenhada; fechando, a folha fica à vista (`ladoSaindo`) até chegar atrás da anotação, e só então sai.
   */
  private moveOLado(de: ParteDoLado | null, para: ParteDoLado | null): void {
    const nuncaApareceu = this.ladoChegando();
    if (!para) this.ladoChegando.set(false);
    if (!this.noLugar() || !FolhaAoLadoMotion.pode()) return;
    const mov = this.movLado;
    const dialog = this.dialog().nativeElement;
    const pecas = (): PecasDoLado | null => {
      const artigo = dialog.querySelector<HTMLElement>(':scope > .par > article');
      if (!artigo) return null;
      return { artigo, lado: dialog.querySelector<HTMLElement>(`#leitura-escrita${this.sufixo()}`), trilho: dialog.querySelector<HTMLElement>('.foot.escrevendo .trilho-escrita') };
    };
    if (para && this.ladoSaindo()) {
      // abriu de novo no meio do fechar: volta pelo mesmo caminho
      mov.volta();
      this.ladoSaindo.set(false);
      if (de !== para) afterNextRender(() => mov.troca(pecas()?.lado ?? null), { injector: this.injector });
      return;
    }
    if (para && !de) {
      const agora = pecas();
      if (!agora) return;
      mov.medeFechada(agora.artigo, agora.trilho);
      const anda = (): void => {
        afterNextRender(() => {
          const depois = pecas();
          if (!depois || !this.ladoEscrita()) return;
          this.acertaSumario();
          mov.abre(depois);
        }, { injector: this.injector });
      };
      if (this.escritaLado()?.jaViu(para) && this.partesPintadas.has(para)) {
        // parte já pintada visível antes: zero layout/paint inicial, desliza já no próximo quadro a 120fps
        anda();
        return;
      }
      // primeira exibição desta parte (Cartolina, Kanban ou Flashcards): desenha com visibility:hidden (não display:none)
      // por 2 quadros para o navegador concluir layout, ResizeObserver e decodificação antes de o deslize em GPU começar
      this.ladoChegando.set(true);
      void this.ladoPronto().then(async () => {
        await umQuadro();
        await umQuadro();
        if (!this.ladoChegando()) return;
        this.partesPintadas.add(para);
        this.ladoChegando.set(false);
        if (this.ladoEscrita()) anda();
      });
      return;
    }
    if (para && de !== para) {
      this.partesPintadas.add(para);
      afterNextRender(() => mov.troca(pecas()?.lado ?? null), { injector: this.injector });
      return;
    }
    if (!para && de) {
      // fechou antes de aparecer (ainda se desenhando escondida): só some, sem andar nem passar à vista
      if (nuncaApareceu) return;
      const agora = pecas();
      if (!agora) return;
      mov.medeAberta(agora);
      this.ladoSaindo.set(true);
      afterNextRender(() => {
        const depois = pecas();
        if (!depois || !this.ladoSaindo()) return;
        const saiu = mov.fecha(depois, () => this.ladoSaindo.set(false));
        if (!saiu) this.ladoSaindo.set(false);
      }, { injector: this.injector });
    }
  }

  /** A etiqueta de uma parte à vista: a do trilho do pé, ou (abaixo de 900px, e com duas abertas) a da barra do alto. */
  private etiquetaDaParte(dialog: HTMLElement, p: string): HTMLElement | null {
    return [...dialog.querySelectorAll<HTMLElement>(`:is(.trilho-escrita, .partes-escrita) [data-trilho="${p}"]`)].find((e) => e.getClientRects().length > 0) ?? null;
  }

  /** De volta ao texto (a Anotação do trilho, o verso da carta): a folha fecha e o cursor volta onde estava. */
  protected voltaAoTexto(): void {
    this.abreLado(null);
    this.editorNoLugar()?.focus();
  }

  /** O Kanban e a carta sem grupo levam ao Grupo, na linha das etiquetas. */
  protected escolheGrupo(): void {
    this.abreLado(null);
    this.abreParte('grupo');
  }

  /**
   * Trocado o grupo de uma anotação que é carta, a peça da carta precisa estar montada para o salvar (os baralhos de
   * mesmo nome no grupo novo, a carta que fica guardada fora deles): ela chega escondida, sem abrir a folha.
   */
  private readonly montaPelaCarta = effect(() => {
    if (!this.noLugar() || this.ladoMontado()) return;
    const antes = this.nota.editing()?.category ?? null;
    if ((this.nota.noteCategory() ?? null) !== antes && untracked(() => this.cartaGuardada())) {
      this.ultimaParte.set('flashcard');
      this.ladoMontado.set(true);
    }
  });

  /** A folha montada, quando ela chegar (o pedaço dela vem à parte); null se não foi montada ou não chegou a tempo. */
  private async ladoPronto(limite = 3000): Promise<EscritaLado | null> {
    if (!this.ladoMontado()) return null;
    const ate = performance.now() + limite;
    while (!this.escritaLado() && this.ladoMontado() && performance.now() < ate) await new Promise((ok) => setTimeout(ok, 16));
    return this.escritaLado() ?? null;
  }

  /**
   * A folha ao lado para o Salvar. O que se escolhe nela já mora no rascunho, e a carta só muda na peça montada: sem a
   * peça, não há o que esperar. Só a carta de uma anotação que mudou de grupo precisa dela (os baralhos de mesmo nome do
   * grupo novo), e espera o pedaço baixar; se ele não vier (sem rede, ou a aba de antes de um deploy), salva assim mesmo,
   * e a carta fica guardada com o progresso, como em qualquer outra troca de grupo.
   */
  private async ladoParaSalvar(): Promise<EscritaLado | null> {
    const aqui = this.escritaLado();
    if (aqui) return aqui;
    const mudouGrupo = (this.nota.noteCategory() ?? null) !== (this.nota.editing()?.category ?? null);
    // (a Nova carta de um baralho: sem a folha, a carta não entraria nele)
    const novaCarta = this.nova() && !!this.study.pending();
    if (!this.ladoMontado() || !((mudouGrupo && this.cartaGuardada()) || novaCarta)) return null;
    const veio = import('./escrita-lado').then(() => true, () => false);
    const limite = new Promise<boolean>((ok) => setTimeout(() => ok(false), 15000));
    return (await Promise.race([veio, limite])) ? this.ladoPronto() : null;
  }

  /** O lugar no Kanban ou a carta mudaram desde o Editar. */
  private ladoMudou(): boolean {
    return this.nota.kanban.snapshot() !== this.kanbanDoComeco || !!this.escritaLado()?.flashcardMudou();
  }

  /**
   * Salvou a anotação `id`: o lugar no quadro e a carta, como ficaram na folha ao lado (como o `finishNote` do editor).
   * A carta que ficou guardada fora dos baralhos e a privada que entrou num baralho público avisam como no editor; `acted`:
   * o quadro ou a carta já deram o aviso deles, com o Desfazer. A nova cai no quadro pelo pedido (`KanbanStore.pending`,
   * ver App.onSaved): a etapa escolhida aqui vale por cima da coluna de onde ela foi pedida.
   */
  private aplicaLado(id: string, lado: EscritaLado | null): Partial<SavedEvent> {
    const antes = this.toasts.current();
    if (this.nova()) this.nota.kanban.apply(id, true);
    else if (this.nota.kanban.snapshot() !== this.kanbanDoComeco) this.nota.kanban.apply(id, false);
    const carta = lado?.applyFlashcard(id);
    return {
      ...(carta?.slept ? { slept: carta.slept } : {}),
      ...(carta?.privateInPublic ? { privateInPublic: true } : {}),
      ...(this.toasts.current() !== antes ? { acted: true } : {}),
    };
  }

  /**
   * Salvou no lugar: sozinha, calado (a leitura já mostra a de agora), a não ser pelo que pede aviso (a carta guardada
   * fora dos baralhos, a privada num baralho público); com duas, quem usa ouve como no editor de sempre (D8), e a
   * de fora, da segunda, mostra a de agora nos dois lados (`sideSaved`).
   */
  private avisaSalvou(id: string, avisos: Partial<SavedEvent>, relinked = 0): void {
    if (!avisos.slept && !avisos.privateInPublic && !this.split()) return;
    this.saved.emit({ id, isNew: false, ...(relinked ? { relinked } : {}), ...avisos });
  }

  /** O nome inteiro, juntando a fita e o subtítulo ("Nome: subtítulo"); sem mexer, o de antes, como estava escrito. */
  private nomeJunto(): string {
    const inicio = this.nomeDoComeco();
    const nome = this.nomeEscrito().trim();
    const sub = this.subEscrito().trim();
    if (!nome) return '';
    if (nome === inicio.nome.trim() && sub === inicio.sub.trim()) return this.baseNoLugar?.game.name ?? nome;
    return sub ? `${nome}: ${sub}` : nome;
  }

  /** A fita ou o subtítulo mudou: o nome do rascunho acompanha (as quebras de linha viram espaço). */
  protected escreveuNome(): void {
    const ler = (el: HTMLElement | undefined) => (el?.textContent ?? '').replace(/\s*\n\s*/g, ' ');
    this.nomeEscrito.set(ler(this.fitaNome()?.nativeElement));
    if (this.subAberto()) this.subEscrito.set(ler(this.subNome()?.nativeElement));
    this.nota.setNoteTitle(this.nomeJunto());
  }

  /** Enter no nome vai ao subtítulo (abrindo-o); no subtítulo, ao texto. */
  protected teclaNoNome(e: KeyboardEvent, onde: 'nome' | 'sub'): void {
    if (e.key !== 'Enter' || e.isComposing) return;
    if (e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (onde === 'sub') {
      this.editorNoLugar()?.focus();
      return;
    }
    this.subAberto.set(true);
    afterNextRender(() => this.cursorNoFim(this.subNome()?.nativeElement), { injector: this.injector });
  }

  /** O subtítulo vazio some ao sair dele (a cabeça volta ao tamanho de antes). */
  protected saiuDoSub(): void {
    if (!this.subEscrito().trim() && !this.nomeDoComeco().sub) this.subAberto.set(false);
  }

  /** O salvar sem nome (ou a nova sem nome): o cursor no fim da fita. */
  protected focaNome(): void {
    this.cursorNoFim(this.fitaNome()?.nativeElement);
  }

  /** O lápis: o nome inteiro escolhido, pronto para ser trocado (o dono, 14/dez: o cursor no fim "não fazia nada"). */
  protected mudaNome(): void {
    const el = this.fitaNome()?.nativeElement;
    if (!el) return;
    el.focus({ preventScroll: true });
    if (el.textContent) window.getSelection()?.selectAllChildren(el);
  }

  private cursorNoFim(el: HTMLElement | undefined): void {
    if (!el) return;
    el.focus({ preventScroll: true });
    const sel = window.getSelection();
    sel?.selectAllChildren(el);
    sel?.collapseToEnd();
  }

  /** O nome, as etiquetas ou quem vê mudaram desde o Editar. */
  private cabecaMudou(): boolean {
    return this.noLugar() && JSON.stringify(this.estadoDaCabeca()) !== this.cabecaDoComeco;
  }

  /** Começa a cabeça do Editar: o rascunho como a anotação está, a fita e o subtítulo, nenhuma parte aberta. */
  /** O que mora na ficha e se escreve na cabeça: o do rascunho e, na análise, o dela (as notas, o status, as horas). */
  private estadoDaCabeca(): unknown[] {
    return this.nota.notes() ? this.nota.state() : [...this.nota.state(), ...this.analise.state()];
  }

  // ===== A obra da análise escrevendo (PLANO-TELA-UNICA-EM-TUDO.md, D3) =====
  /** A busca da obra aberta, num papel solto embaixo da fita (trocar a obra). */
  protected readonly buscaDaObra = signal(false);
  private readonly julgamento = viewChild(JulgamentoNoLugar);
  private readonly boletimNoLugar = viewChild(BoletimNoLugar);
  /** A obra presa: a rejogada é mais uma vez da mesma (sem trocar). */
  protected readonly obraPresa = computed(() => !!this.nota.revisitRoot());

  protected abreBuscaDaObra(): void {
    if (this.obraPresa()) return;
    this.fechaParte();
    this.buscaDaObra.set(true);
    afterNextRender(() => this.dialog().nativeElement.querySelector<HTMLInputElement>('.busca-da-obra input')?.focus(), { injector: this.injector });
  }

  protected escolheObra(game: PickedGame): void {
    this.analise.pick(game);
    this.buscaDaObra.set(false);
    // a música: o Vinil abre já, com o artista e o trecho que o catálogo trouxe (como os campos do editor de sempre)
    if (this.analise.music()) {
      this.obraNova.set(true);
      return this.abreParte('vinil');
    }
    afterNextRender(() => this.dialog().nativeElement.querySelector<HTMLElement>('.capa .fita-obra')?.focus(), { injector: this.injector });
  }

  protected fechaBuscaDaObra(e?: Event): void {
    if (!this.buscaDaObra()) return;
    e?.preventDefault();
    e?.stopPropagation();
    this.buscaDaObra.set(false);
    this.dialog().nativeElement.querySelector<HTMLElement>('.capa .fita-obra')?.focus();
  }

  private comecaCabeca(now: Review): void {
    const pedida = this.nova() && this.novaPedida?.id === now.id ? this.novaPedida : null;
    if (pedida?.analise) this.nota.startNovaAnalise({ id: pedida.id, kind: pedida.analise.kind, game: pedida.analise.game, revisitRoot: pedida.analise.root, look: pedida.analise.original, artId: pedida.analise.artId });
    else if (pedida) this.nota.startNew(pedida);
    else this.nota.startFrom(now);
    const p = nomeEmDois(now.game.name, true);
    this.nomeDoComeco.set({ nome: p.nome, sub: p.sub ?? '' });
    this.nomeEscrito.set(p.nome);
    this.subEscrito.set(p.sub ?? '');
    this.subAberto.set(!!p.sub);
    this.parteAberta.set(null);
    this.tentouSalvar.set(false);
    this.sessaoDaEscrita.update((n) => n + 1);
    this.obraNova.set(false);
    if (pedida?.analise) this.analise.start(null, pedida.analise.draft, pedida.analise.wish);
    else if (!isNote(now)) this.analise.start(now);
    this.buscaDaObra.set(false);
    this.cabecaDoComeco = JSON.stringify(this.estadoDaCabeca());
    // o lugar no quadro como está agora; a folha ao lado começa fechada (e desmontada)
    this.nota.kanban.sync();
    this.kanbanDoComeco = this.nota.kanban.snapshot();
    this.ladoEscrita.set(null);
    this.ladoMontado.set(false);
    this.ladoSaindo.set(false);
    this.ladoChegando.set(false);
    this.partesPintadas.clear();
    this.leituraLadoSaindo.set(null);
    this.movLado.para();
    this.agendaAquecimentoLado();
  }

  private cancelaAquecimento(): void {
    this.paraAquecimento?.();
    this.paraAquecimento = null;
    this.aquecendoLado.set(false);
  }

  /**
   * Pré-carrega e pré-renderiza Cartolina, Kanban e Flashcards em fatias ociosas (requestIdleCallback / setTimeout)
   * logo após entrar no Editar, usando visibility:hidden (não display:none), para que o 1º clique em qualquer aba
   * abra sem lagspike. A nota muito comprida (`AQUECE_ATE`) não aquece: montar as três às escondidas travava a escrita
   * por segundos, logo nas primeiras letras; nela, a aba se monta no clique.
   */
  private agendaAquecimentoLado(): void {
    this.cancelaAquecimento();
    if (this.rascunho().length > AQUECE_ATE) return;
    let cancelado = false;
    const timers: number[] = [];
    this.paraAquecimento = () => {
      cancelado = true;
      for (const id of timers) clearTimeout(id);
    };
    const agendar = (ms: number, fn: () => void): void => {
      const id = window.setTimeout(() => {
        if (cancelado || !this.noLugar() || this.ladoEscrita()) return;
        const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
        if (ric) ric(() => { if (!cancelado && this.noLugar() && !this.ladoEscrita()) fn(); }, { timeout: 250 });
        else fn();
      }, ms);
      timers.push(id);
    };
    agendar(260, () => {
      this.aquecendoLado.set(true);
      this.ultimaParte.set('cartolina');
      this.ladoMontado.set(true);
      agendar(220, () => {
        if (this.escritaLado()?.jaViu('cartolina')) this.partesPintadas.add('cartolina');
        this.ultimaParte.set('kanban');
        agendar(200, () => {
          if (this.escritaLado()?.jaViu('kanban')) this.partesPintadas.add('kanban');
          this.ultimaParte.set('flashcard');
          agendar(200, () => {
            if (this.escritaLado()?.jaViu('flashcard')) this.partesPintadas.add('flashcard');
            this.ultimaParte.set('cartolina');
            this.aquecendoLado.set(false);
          });
        });
      });
    });
  }

  /** A anotação como estava ao apertar Editar (a base do Salvar, como o `prev` do editor de sempre). */
  private baseNoLugar: Review | null = null;
  /** Escrevendo no lugar, com o texto diferente do de quando se começou. */
  private temRascunho(): boolean {
    const r = this.review();
    return this.noLugar() && !!r && (this.rascunho() !== (this.baseNoLugar ?? this.store.get(r.id) ?? r).text || this.cabecaMudou() || this.ladoMudou());
  }

  /** O Salvar diz que há o que salvar (o pontinho dele). */
  protected readonly porSalvar = computed(() => this.temRascunho());

  /** O que se escreveu e não se salvou se perde: pergunta antes (true: pode descartar). */
  private perguntaDescartar(): Promise<boolean> {
    // com duas abertas, diz de qual (como o editor de sempre, PLANO-LADO-A-LADO.md, D8)
    const nome = this.split() ? this.review()?.game.name : null;
    return this.confirmar.ask({
      title: 'Descartar o que você mudou?',
      text: nome
        ? `A anotação “${nome}” ainda não foi salva. Saindo agora, o que você mudou nela se perde.`
        : 'A anotação ainda não foi salva. Saindo agora, o que você mudou nela se perde.',
      confirm: 'Descartar',
      cancel: 'Continuar',
    });
  }

  /** Ctrl+S (ou Ctrl+Enter) salva; o Esc é tratado pelo cancel do diálogo (onCancel). */
  protected teclaNoLugar(e: KeyboardEvent): void {
    if (!this.noLugar()) return;
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    if (e.key.toLowerCase() !== 's' && e.key !== 'Enter') return;
    e.preventDefault();
    this.salvarNoLugar();
  }

  private editarNoLugar(): void {
    const r = this.review();
    if (!r) return;
    this.fechaAoSair = false;
    const now = this.store.get(r.id) ?? r;
    this.fita()?.stop();
    this.picked.set(null);
    this.quote.set(null);
    this.quickNote.set(null);
    // a folha ao lado da leitura (os Detalhes, os comentários) fecha: escrevendo, o trilho é outro
    this.detailsOpen.set(false);
    this.commentsOpen.set(false);
    // onde se estava lendo: o Visual chega depois (o @defer), e a página, mais curta nesse meio tempo, voltaria ao
    // alto; o lugar guarda a altura do texto até ele chegar, e a rolagem volta ao que era (as linhas são as mesmas)
    const corpo = this.dialog().nativeElement.querySelector<HTMLElement>('.body');
    const rolagem = corpo?.scrollTop ?? 0;
    const lido = this.textoLido()?.nativeElement;
    const alto = lido?.getBoundingClientRect().height ?? 0;
    // a linha que se lia no alto: o card que começa fechado abre na escrita (D4), e o que está em cima dela cresce
    const ancora = corpo && lido ? ancoraDaLeitura(corpo, lido) : null;
    this.alturaDaLeitura.set(alto);
    this.baseNoLugar = now;
    this.rascunho.set(now.text);
    this.comecaCabeca(now);
    this.soLiaNoComeco.set(!this.writable());
    this.noLugar.set(true);
    // a peça da folha ao lado (a Cartolina, o Kanban, os Flashcards) baixa à toa: a primeira parte abre sem esperar a rede
    whenIdle(() => void import('./escrita-lado'), 2000, { after: 600, deadline: { timeRemaining: () => 0 } });
    // (só o seu lado da que só se lê: o texto fica como lido, sem o Visual para esperar)
    if (this.writable()) afterNextRender(() => this.voltaAoLugar(corpo, rolagem, alto * 0.95, ancora), { injector: this.injector });
  }

  /** A altura do texto lido, guardada no lugar do Visual enquanto ele chega (ver `editarNoLugar`). */
  protected readonly alturaDaLeitura = signal(0);

  /**
   * O que sobra embaixo do texto escrevendo no lugar, até o pé do que rola (ver `encheOLugar`): a folha do Visual vai
   * até ali, e o clique no vazio embaixo das linhas já escreve. Com o texto maior que a tela, não conta.
   */
  private readonly alturaLivre = signal(0);
  /** A altura mínima do lugar do texto escrevendo: a do texto lido enquanto o Visual chega, e a da tela até o pé. */
  protected readonly pisoNoLugar = computed(() => Math.max(this.alturaDaLeitura(), this.alturaLivre()));

  /**
   * Escrevendo no lugar, a folha enche o que rola até o pé (pedido do dono em 14/dez: o campo era de seis linhas, com a
   * tela vazia embaixo). Mede o alto do lugar do texto no que rola e o que vem depois dele (a altura que eles têm não
   * depende do piso, então a conta não corre atrás de si mesma) e refaz quando a janela, a capa ou o texto mudam.
   */
  private readonly encheOLugar = effect((onCleanup) => {
    const lugar = this.textoNoLugar()?.nativeElement;
    const corpo = this.bodyEl();
    if (!lugar || !corpo || typeof ResizeObserver === 'undefined') return untracked(() => this.alturaLivre.set(0));
    const mede = () => {
      if (!lugar.isConnected) return;
      const caixa = corpo.getBoundingClientRect();
      const meu = lugar.getBoundingClientRect();
      let depois = meu.bottom;
      for (const filho of corpo.children) {
        if (filho === lugar || !(filho instanceof HTMLElement)) continue;
        const r = filho.getBoundingClientRect();
        if (r.height > 0 && r.top >= meu.bottom - 1 && getComputedStyle(filho).position !== 'fixed') depois = Math.max(depois, r.bottom + parseFloat(getComputedStyle(filho).marginBottom || '0'));
      }
      const pe = parseFloat(getComputedStyle(corpo).paddingBottom || '0');
      const alto = meu.top - caixa.top - corpo.clientTop + corpo.scrollTop;
      // arredonda para cima o que desconta (subpixel não pode criar barra de rolagem e oscilar)
      this.alturaLivre.set(Math.max(0, corpo.clientHeight - Math.ceil(alto) - Math.ceil(depois - meu.bottom) - Math.ceil(pe)));
    };
    const olho = new ResizeObserver(mede);
    olho.observe(corpo);
    // não observa o próprio `lugar`: mudar `alturaLivre` muda a altura dele e dispararia um laço de medição
    for (const filho of corpo.children) if (filho !== lugar) olho.observe(filho);
    // o que entra no corpo depois do Editar (a linha das reações, um aviso) também conta
    const filhos = new MutationObserver((mudancas) => {
      for (const m of mudancas) for (const n of m.addedNodes) if (n instanceof Element && n !== lugar) olho.observe(n);
      mede();
    });
    filhos.observe(corpo, { childList: true });
    onCleanup(() => {
      olho.disconnect();
      filhos.disconnect();
      this.alturaLivre.set(0);
    });
  });

  /**
   * Quando o Visual chega: a rolagem de antes do Editar, e o cursor na primeira linha à vista (não no começo da nota,
   * que, na primeira letra, levaria a página de volta ao alto). Quem rolar no meio tempo fica onde rolou.
   */
  private voltaAoLugar(corpo: HTMLElement | null, rolagem: number, alvo: number, ancora: Ancora | null): void {
    const ate = performance.now() + 4000;
    let mexeu = false;
    // (a volta do Editar que ainda acerta a leitura para de mexer na rolagem)
    this.pararVolta?.();
    const parou = () => (mexeu = true);
    const opcoes = { passive: true, once: true } as const;
    corpo?.addEventListener('wheel', parou, opcoes);
    corpo?.addEventListener('touchstart', parou, opcoes);
    const fim = () => {
      corpo?.removeEventListener('wheel', parou);
      corpo?.removeEventListener('touchstart', parou);
      this.alturaDaLeitura.set(0);
    };
    const passo = () => {
      if (!this.noLugar() || !corpo) return fim();
      const pm = corpo.querySelector<HTMLElement>('.texto-no-lugar .ProseMirror');
      if (!mexeu) corpo.scrollTop = rolagem;
      // (o Visual chegou quando tem quase a altura do texto lido: os widgets também se desenham depois)
      if ((!pm || pm.getBoundingClientRect().height < alvo) && performance.now() < ate) {
        setTimeout(passo, 16);
        return;
      }
      fim();
      if (!mexeu) {
        corpo.scrollTop = rolagem;
        // a mesma linha no mesmo lugar da tela
        const linha = pm && ancora ? linhaDaAncora(pm, ancora) : null;
        if (linha) corpo.scrollTop += linha.getBoundingClientRect().top - corpo.getBoundingClientRect().top - ancora!.alto;
      }
      // a nova (R7): sem nome, o cursor fica na fita; com o nome do link, vai ao começo do texto
      if (pm && this.nova()) {
        const naFita = this.fitaNome()?.nativeElement.contains(document.activeElement);
        if (this.nomeEscrito().trim() && !naFita) pm.focus({ preventScroll: true });
      } else if (pm) this.cursorNaVista(corpo, pm);
    };
    passo();
  }

  /** O cursor no começo da primeira linha de texto à vista do Visual, sem rolar. */
  private cursorNaVista(corpo: HTMLElement, pm: HTMLElement): void {
    const alto = corpo.getBoundingClientRect().top;
    // (nunca numa linha de card: com o cursor dentro, o card fechado abre, o Vazio sem título mostra a linha do título e
    // a Fala muda o ar de cima, e tudo embaixo desce sozinho)
    const linha = [...pm.children].find(
      (l) => l.getBoundingClientRect().bottom > alto + 4 && (l as HTMLElement).isContentEditable && !l.matches('.vis-cartao-topo, .vis-no-cartao') && /\S/.test(l.textContent ?? ''),
    );
    pm.focus({ preventScroll: true });
    if (!linha) return;
    const texto = document.createTreeWalker(linha, NodeFilter.SHOW_TEXT).nextNode();
    // (o Visual guarda 120px embaixo do cursor, e a linha à vista perto do pé da folha o faria rolar: com a cabeça mais
    // alta, numa janela baixa, o texto pulava ao entrar no Editar. Pôr o cursor não rola nada)
    // (o ProseMirror rola no selectionchange, depois deste quadro: a rolagem volta no próprio evento, antes da pintura)
    // Só essa rolagem volta: a da pessoa, logo depois, fica
    const rolagem = corpo.scrollTop;
    const solta = () => corpo.removeEventListener('scroll', volta);
    const volta = () => {
      solta();
      if (this.noLugar() && corpo.scrollTop !== rolagem) corpo.scrollTop = rolagem;
    };
    corpo.addEventListener('scroll', volta, { passive: true });
    setTimeout(solta, 250);
    window.getSelection()?.collapse(texto ?? linha, 0);
  }

  /** O salvar da cabeça está esperando (uma pergunta, a nuvem): não vai duas vezes. */
  private salvando = false;

  /** Salva a escrita. `outro`: pelo outro jeito da setinha, que troca o Feed (ver `NotaRascunho.announces`). */
  protected async salvarNoLugar(outro = false): Promise<void> {
    const r = this.review();
    const now = r && (this.store.get(r.id) ?? r);
    if (!now) return this.noLugar.set(false);
    if (this.salvando) return;
    this.tentouSalvar.set(true);
    // a observação do Kanban que está sendo escrita vale; virando carta sem baralho, a folha da carta diz o que falta
    this.escritaLado()?.flush();
    this.salvando = true;
    let lado: EscritaLado | null;
    try {
      lado = await this.ladoParaSalvar();
    } finally {
      this.salvando = false;
    }
    if (!this.noLugar()) return;
    if (lado && !lado.flashcardValid()) return this.abreLado('flashcard', true);
    // só o seu lado (D9): o lugar no quadro e a carta, sem tocar na anotação nem na nuvem dela
    if (this.soDoLado()) {
      const mudou = this.ladoMudou();
      const avisos = this.aplicaLado(now.id, lado);
      // (o que chegou de quem escreve nela enquanto isso aparece na leitura)
      if (now !== r) this.review.set(now);
      this.other()?.refreshFrom(now.id);
      this.saiDoLugar();
      if (mudou) this.saved.emit({ id: now.id, isNew: false, ...avisos, onlyPlace: true });
      this.fechaSeVeioDeFora();
      return;
    }
    if (this.rascunho().trim().length > TEXT_MAX) {
      const tirar = (this.rascunho().trim().length - TEXT_MAX).toLocaleString('pt-BR');
      this.toasts.show(`O texto passou de ${TEXT_MAX.toLocaleString('pt-BR')} caracteres. Tire ${tirar} para salvar.`);
      this.editorNoLugar()?.focus();
      return;
    }
    if (this.nomeJunto().length > NAME_MAX) {
      this.toasts.show(`O nome passou do limite de ${NAME_MAX} caracteres.`);
      return this.focaNome();
    }
    // quem passou a só ler enquanto escrevia: a nuvem recusaria a mudança, então ela fica na tela, para copiar
    if (!this.writable() && (this.rascunho() !== (this.baseNoLugar ?? now).text || this.cabecaMudou())) {
      this.toasts.show('Agora você só lê esta anotação, e o que escreveu não pode ser salvo nela. Copie o texto antes de sair.', undefined, 8000);
      return;
    }
    // a análise (PLANO-TELA-UNICA-EM-TUDO.md, D2): grava pelo rascunho dela, com a base de quando se começou
    if (this.escreveAnalise()) return this.salvaAnalise(outro);
    // o nome, as etiquetas ou quem vê mudaram (ou a setinha trocou o Feed): grava tudo pelo rascunho, como o editor de
    // sempre (as perguntas, a base de quando se começou, os links que passam para o nome novo, o grupo compartilhado que
    // muda na nuvem)
    const audience = this.nota.isPrivate() ? 'privada' : this.nota.announces() !== outro ? 'publicar' : 'visivel';
    if (this.nova() || this.cabecaMudou() || (outro && audience !== this.nota.wasAudience())) {
      if (!this.nota.noteTitle().trim()) return this.focaNome();
      if (!this.nota.dateValid()) return this.abreParte('data');
      const textoAntes = this.nota.text();
      const escrito = this.rascunho();
      this.nota.text.set(escrito);
      this.salvando = true;
      let gravada;
      try {
        // a nova de um link com outro nome: o link de onde veio passa para o nome novo (como no editor de sempre)
        const linkTitle = this.nova() ? (this.novaPedida?.linkTitle ?? null) : null;
        // (a Nova carta de um baralho fica só nos Estudos e não pergunta o grupo nem a tag, como no editor de sempre)
        gravada = await this.nota.saveNote({ audience, studyOnly: this.nova() && !!lado?.studyOnly(), linkTitle, voltar: (parte) => this.abreParte(parte) });
      } finally {
        this.salvando = false;
      }
      if (!gravada) {
        this.nota.text.set(textoAntes);
        return;
      }
      if (!this.noLugar() || (gravada.viaNuvem && this.review()?.id !== gravada.id)) return;
      // o que se escreveu enquanto a nuvem mudava o grupo vai junto
      const agora = this.store.get(gravada.id);
      if (agora && this.rascunho() !== escrito) this.store.update({ ...agora, text: this.rascunho().trim(), updatedAt: new Date().toISOString() }, agora);
      const next = this.store.get(gravada.id);
      if (next) this.review.set(next);
      const avisos = this.aplicaLado(gravada.id, lado);
      this.other()?.refreshFrom(gravada.id);
      const nova = this.nova();
      this.nova.set(false);
      this.novaPedida = null;
      this.saiDoLugar();
      // a nova: quem usa a prega no mural (o lugar pedido no quadro, o lembrete, o Quadro livre) e dá o aviso; a leitura
      // fecha e deixa o mural à mão, como o editor de sempre (o dono, 14/dez), ou volta à anotação do link de onde veio
      if (nova) {
        const volta = this.backTo();
        this.saved.emit({ id: gravada.id, isNew: true, ...avisos });
        // com duas abertas, ela fica lida no lado dela (D11): o outro lado continua
        if (this.split()) return;
        if (volta && this.store.get(volta.id)) return this.back();
        this.leaving = true;
        try {
          this.close();
        } finally {
          this.leaving = false;
        }
      } else {
        this.avisaSalvou(gravada.id, avisos, gravada.relinked);
        this.fechaSeVeioDeFora();
      }
      return;
    }
    // como o editor de sempre: a de quando se começou vai junto, e o que chegou de outro aparelho enquanto se escrevia
    // fica guardado como uma versão (não some calado)
    const base = this.baseNoLugar ?? now;
    const mudouTexto = this.rascunho() !== base.text;
    if (mudouTexto) {
      const next: Review = { ...now, text: this.rascunho(), updatedAt: new Date().toISOString() };
      this.store.update(next, base);
      this.review.set(next);
    } else if (now !== r) this.review.set(now);
    // só o lugar no quadro ou a carta mudaram: a anotação fica como está, com a hora dela
    const avisos = this.aplicaLado(now.id, lado);
    this.other()?.refreshFrom(now.id);
    this.saiDoLugar();
    this.avisaSalvou(now.id, { ...avisos, ...(mudouTexto ? {} : { onlyPlace: true }) });
    this.fechaSeVeioDeFora();
  }

  /**
   * Salva a análise que se escreve no lugar: o rascunho dela monta e grava (`AnaliseRascunho.saveReview`, o mesmo salvar do
   * editor de sempre). Faltando algo, a parte dele abre, com o que falta aceso.
   */
  private salvaAnalise(outro: boolean): void {
    const audience = this.nota.isPrivate() ? 'privada' : this.nota.announces() !== outro ? 'publicar' : 'visivel';
    const textoAntes = this.nota.text();
    this.nota.text.set(this.rascunho());
    const gravada = this.analise.saveReview(audience, this.musicaComProblema());
    if (!gravada) {
      this.nota.text.set(textoAntes);
      return this.mostraOQueFalta();
    }
    const next = this.store.get(gravada.review.id) ?? gravada.review;
    this.review.set(next);
    this.other()?.refreshFrom(next.id);
    const nova = this.nova();
    this.nova.set(false);
    this.novaPedida = null;
    this.saiDoLugar();
    // a nova: quem usa a prega (o mural dela, o aviso) e a leitura fecha, como no editor de sempre
    if (nova) {
      this.saved.emit({ id: next.id, isNew: true, ...(gravada.swap ? { swap: gravada.swap } : {}) });
      // com duas abertas, ela fica lida no lado dela (D11)
      if (this.split()) return;
      this.leaving = true;
      try {
        this.close();
      } finally {
        this.leaving = false;
      }
      return;
    }
    // a troca da original (a rejogada mais antiga) avisa como no editor de sempre; com duas abertas, os dois lados ouvem
    if (gravada.swap || gravada.isNew || this.split()) this.saved.emit({ id: next.id, isNew: gravada.isNew, ...(gravada.swap ? { swap: gravada.swap } : {}) });
    this.fechaSeVeioDeFora();
  }

  /** O que falta na análise, na ordem da ficha: a obra, o status, a data, a quantidade, as notas e a nota na mão. */
  private mostraOQueFalta(): void {
    const n = this.nota;
    const a = this.analise;
    if (!n.game()) return this.abreBuscaDaObra();
    if (!a.status()) return this.abreParte('status');
    if (!n.dateValid()) return this.abreParte('data');
    if (!a.hoursValid()) return this.abreParte('horas');
    // (o link que não toca: a parte do Vinil abre de novo, com o que o vinil tem, para escolher outra vez)
    if (this.musicaComProblema()) return this.abreParte('vinil');
    // as notas que faltam acendem no boletim, com o cursor na primeira; a nota na mão errada abre a parte dela
    if (a.missingScores().length || a.noneCounts()) return this.boletimNoLugar()?.focaOQueFalta();
    if (a.overrideOn() && a.overrideValue() === null) return this.julgamento()?.abre('nota');
    if (this.rascunho().trim().length > TEXT_MAX) return this.editorNoLugar()?.focus();
  }

  /**
   * Escrevendo pedido pela página da anotação (o Detalhes do canvas, D8): pensar em ler não tem vez, a leitura fecha e a
   * página fica à mão. false: não veio de fora.
   */
  private fechaAoSair = false;
  private fechaSeVeioDeFora(): boolean {
    if (!this.fechaAoSair) return false;
    this.fechaAoSair = false;
    if (this.noLugar()) this.saiDoLugar();
    this.leaving = true;
    try {
      this.close();
    } finally {
      this.leaving = false;
    }
    return true;
  }

  /** Para a volta do Editar em curso (ver `saiDoLugar`). */
  private pararVolta: (() => void) | null = null;

  /**
   * Sai do Editar com a mesma linha no mesmo lugar da tela (pedido do dono em 09/dez: "cancelar/salvar uma edição não volta
   * a exibição para onde o scroll estava na edição… que seja completamente imperceptível essa transição"). A rolagem é
   * acertada antes da primeira pintura da leitura e, enquanto ela assenta (um segundo), de novo a cada quadro, até
   * quem lê rolar.
   */
  private saiDoLugar(): void {
    const corpo = this.dialog().nativeElement.querySelector<HTMLElement>('.body');
    const pm = corpo?.querySelector<HTMLElement>('.texto-no-lugar .ProseMirror');
    const ancora = corpo && pm ? ancoraDaEscrita(corpo, pm) : null;
    const rolagem = corpo?.scrollTop ?? 0;
    this.parteAberta.set(null);
    this.musicaComProblema.set(false);
    // (a capa da Steam ou o artista que ainda chegava não escreve mais no rascunho)
    this.analise.stopLookup();
    this.ladoEscrita.set(null);
    this.ladoMontado.set(false);
    this.cancelaAquecimento();
    this.ladoSaindo.set(false);
    this.ladoChegando.set(false);
    this.partesPintadas.clear();
    this.leituraLadoSaindo.set(null);
    this.movLado.para();
    this.noLugar.set(false);
    if (!corpo) return;
    this.pararVolta?.();
    let mexeu = false;
    let quadro = 0;
    const parou = () => (mexeu = true);
    const opcoes = { passive: true, once: true } as const;
    corpo.addEventListener('wheel', parou, opcoes);
    corpo.addEventListener('touchstart', parou, opcoes);
    corpo.addEventListener('keydown', parou, opcoes);
    const ate = performance.now() + 1000;
    const fim = () => {
      cancelAnimationFrame(quadro);
      corpo.removeEventListener('wheel', parou);
      corpo.removeEventListener('touchstart', parou);
      corpo.removeEventListener('keydown', parou);
      if (this.pararVolta === fim) this.pararVolta = null;
    };
    this.pararVolta = fim;
    const acerta = () => {
      if (mexeu || this.noLugar()) return fim();
      const lido = this.textoLido()?.nativeElement;
      const linha = lido && ancora ? linhaDaLeitura(lido, ancora) : null;
      if (!linha) corpo.scrollTop = rolagem;
      else {
        const falta = linha.getBoundingClientRect().top - corpo.getBoundingClientRect().top - ancora!.alto;
        if (Math.abs(falta) >= 0.5) corpo.scrollTop += falta;
      }
      if (performance.now() < ate) quadro = requestAnimationFrame(acerta);
      else fim();
    };
    afterNextRender(acerta, { injector: this.injector });
  }

  private perguntando = false;
  protected async cancelarNoLugar(): Promise<void> {
    if (this.perguntando) return;
    if (this.temRascunho()) {
      this.perguntando = true;
      try {
        if (!(await this.perguntaDescartar())) return;
      } finally {
        this.perguntando = false;
      }
    }
    if (this.nova()) return this.desisteDaNova();
    this.saiDoLugar();
    this.fechaSeVeioDeFora();
  }

  /** Cancelar a nova: não há o que ler, então volta à anotação de onde veio (o link), ou a leitura fecha. */
  private desisteDaNova(): void {
    const volta = this.backTo();
    this.saiDoLugar();
    this.largaNova();
    if (volta && this.store.get(volta.id)) return this.back();
    this.leaving = true;
    try {
      this.close();
    } finally {
      this.leaving = false;
    }
  }

  /** O foco no texto que se escreve aqui. */
  focusEditor(): void {
    if (this.noLugar()) this.editorNoLugar()?.focus();
  }

  /** Um dos editores ao lado salvou: as duas leituras mostram a de agora (a que lê a mesma, também). */
  protected sideSaved(e: SavedEvent): void {
    this.refreshFrom(e.id);
    this.ladoB()?.refreshFrom(e.id);
    this.saved.emit(e);
  }

  /** A anotação `id` mudou (salva no editor do lado): se é a aberta aqui, só lendo, ela passa a ser a de agora. */
  refreshFrom(id: string): void {
    const r = this.review();
    if (!r || r.id !== id || this.owner() !== null || this.noLugar()) return;
    const now = this.store.get(id);
    if (now && now !== r) this.review.set(now);
  }

  /**
   * (Ao lado) A sua ficha daqui saiu do mural (o Apagar, outro aparelho, a compartilhada que se deixou): este lado sai,
   * e o outro fica.
   */
  private readonly goneBeside = effect(() => {
    const r = this.review();
    if (!this.aoLado() || !r || this.owner() !== null) return;
    const here = !!this.store.get(r.id);
    untracked(() => {
      if (here) this.seenHere = r.id;
      else if (this.seenHere === r.id) {
        this.largaEscrita();
        this.leave();
      }
    });
  });
  /** A ficha ao lado que já esteve no mural (uma que nunca esteve, como a de um link de outra pessoa, não sai). */
  private seenHere: string | null = null;

  /**
   * Faz `then` (fechar a leitura, abrir outra por cima) depois de perguntar por cada lado com coisa por salvar (D8);
   * sem nenhum, na hora. Da segunda, quem pergunta é a de fora.
   */
  protected whenFree(then: () => void): void {
    if (this.aoLado() && this.outer) return this.outer.whenFree(then);
    if (!this.temRascunho() && !this.ladoB()?.temRascunho()) return then();
    void this.release().then((ok) => ok && then());
  }

  /**
   * O que se escreve aqui (e no outro lado) com coisa por salvar pergunta antes; true: pode fechar.
   */
  async release(): Promise<boolean> {
    // o texto escrito no lugar (o laboratório) também
    if (this.temRascunho()) {
      if (!(await this.perguntaDescartar())) return false;
      this.parteAberta.set(null);
      this.noLugar.set(false);
    }
    if (this.ladoB()?.temRascunho()) {
      if (!(await this.ladoB()!.release())) return false;
    }
    return true;
  }

  /** Apagar a segunda: sai só ela (ver `forget`), sem perguntar pelo editor desta (R1). */
  protected sideRemove(id: string): void {
    this.remove.emit(id);
  }
  /** A rejogada e a nova de um link pedidas pelo lado de dentro abrem nele, escrevendo (D11): este lado fica. */
  protected sideRevisit(id: string): void {
    const r = this.store.get(id);
    const lado = this.ladoB();
    if (r && lado) lado.criarAnalise({ revisitOf: r });
  }
  protected sideCreate(e: { title: string; from: string }): void {
    this.ladoB()?.criarDoLink(e.title, e.from);
  }

  /**
   * A primeira sai da frente da segunda que está editando (o X dela, a tela que estreitou): a segunda fica sozinha,
   * com o editor e o que se escrevia; quando ele fechar, ela vira a leitura de sempre (ver `adoptWhenSettled`).
   */
  private stepAside(): void {
    this.fita()?.stop();
    this.commentsOpen.set(false);
    this.detailsOpen.set(false);
    this.quote.set(null);
    this.picked.set(null);
    this.quickNote.set(null);
    this.vista.set('leitura');
    this.place = null;
    this.trail.set([]);
    this.review.set(null);
    this.watchShared(null);
    afterNextRender(() => this.ladoB()?.focusEditor(), { injector: this.injector });
  }

  /** Sozinha com a segunda (ver `stepAside`): o editor dela fechou, e ela vira a leitura de sempre, aqui. */
  private readonly adoptWhenSettled = effect(() => {
    // (o dicionário fica sozinho como está: ele não vira uma ficha)
    if (this.review() || !this.segunda() || this.segunda() === 'dicionario') return;
    const b = this.ladoB();
    if (!b || b.escreve()) return;
    untracked(() => {
      const other = b.handOver();
      if (other) this.takeOver(other);
      else this.close();
    });
  });
  /**
   * A sala desta anotação (ui/room.ts): com duas abertas, o lado dela (a ficha, ou a parede da cartolina), onde a peça
   * e a foto ampliadas ficam (PLANO-LADO-A-LADO.md, D9); sozinha, nenhuma (o zoom vai para o meio da tela).
   */
  room(): HTMLElement | null {
    if (!this.split()) return null;
    const dialog = this.dialog().nativeElement;
    return dialog.querySelector<HTMLElement>(':scope > .na-parede') ?? dialog.querySelector<HTMLElement>(':scope > .par');
  }
  // ===== O canvas na leitura (PLANO-LADO-A-LADO.md, D4) =====
  /** A ficha aberta é um canvas. */
  protected readonly canvas = computed(() => isCanvas(this.review()));
  private readonly freeBoards = inject(FreeBoardStore);
  /** O quadro do canvas aberto: o seu (FreeBoardStore), ou o público de quem você visita (a vista da visita). */
  protected readonly canvasBoard = computed<FreeBoard | null>(() => {
    const r = this.review();
    if (!r || !isCanvas(r)) return null;
    const id = r.canvas ?? boardIdOfNote(r.id);
    if (!id) return null;
    if (this.owner() !== null) return this.visitFolders?.canvasBoard()(id) ?? null;
    this.freeBoards.boards();
    return this.freeBoards.get(id);
  });
  protected readonly CanvasIcon = ICON.canvas;
  private readonly boardView = viewChild<FreeBoardView>('quadroLeitura');
  /**
   * A outra abrindo ou fechando muda a largura do lado: depois que ela assenta (a leitura anda 320 ms), o quadro volta ao
   * Ver tudo, para o canvas inteiro caber no lugar novo.
   */
  private readonly refitBoard = effect((onCleanup) => {
    this.split();
    const view = untracked(this.boardView);
    if (!view) return;
    const timer = setTimeout(() => this.boardView()?.fitAll(), 360);
    onCleanup(() => clearTimeout(timer));
  });
  /**
   * O "Editar o quadro" do canvas escrevendo (D8): a página dele, onde o quadro se escreve (o nome e a linha por salvar
   * perguntam antes); vindo dela (o Detalhes), a leitura só fecha.
   */
  protected editarQuadro(): void {
    if (!this.fechaAoSair) return this.openCanvas();
    this.whenFree(() => this.fechaSeVeioDeFora());
  }
  /** "Abrir o canvas": a leitura fecha e a página do canvas abre (onde ele se edita); fechar ali volta para cá. */
  protected openCanvas(): void {
    const r = this.review();
    if (!r) return;
    const back = this.router.url;
    this.whenFree(() => {
      this.close();
      void this.router.navigateByUrl(canvasPath(r.id), { state: { voltar: back } });
    });
  }
  /** O "Escolher a nota" do "+" está aberto. */
  protected readonly pickBeside = signal(false);
  protected readonly AddIcon = ICON.adicionar;
  /**
   * O "+" aparece: na leitura de sempre de uma anotação (as resenhas têm o Lado a lado delas), na primeira e só
   * com ela sozinha, fora da ficha aberta pelo link. A largura (onde cabem as duas) fica no CSS.
   */
  protected readonly canBeside = computed(() => {
    // (a análise e o canvas também, e há sempre o dicionário para abrir: PLANO-LADO-A-LADO.md, D3)
    return this.lendo() && !this.aoLado() && !this.segunda() && !this.solta();
  });
  /** O Ao lado da escrita sozinha: o seletor desta leitura (da primeira), o da de fora (da segunda) ou o de quem usa. */
  protected editorAsksBeside(): void {
    if (!this.aoLado()) return this.pickBeside.set(true);
    if (this.outer) return this.outer.pickBeside.set(true);
    this.besideAsked.emit();
  }
  /** A ficha que o seletor deixa de fora: a aberta aqui, ou (só a segunda, editando) a dela. */
  protected readonly pickerSelf = computed(() => this.review()?.id ?? this.ladoB()?.review()?.id ?? null);
  /** As pastas de quem é a ficha: as suas, ou as de quem você visita. */
  protected readonly folderTree = computed(() => (this.owner() === null ? this.ownFolders.tree() : (this.visitFolders?.folders() ?? NO_FOLDERS)));
  /** Ainda cabem duas: a tela pode ter estreitado com o seletor aberto. */
  protected fitsBeside(): boolean {
    return typeof matchMedia === 'undefined' || matchMedia(BESIDE_MEDIA).matches;
  }
  /** Escolheu no seletor do "+": abre ao lado, se ainda couber; senão, abre no lugar desta. */
  protected pickedBeside(r: Review): void {
    // o dicionário (ou a segunda que se edita) sozinho: a escolhida entra à direita dele (D6, R2)
    if (!this.review() && this.segunda()) return this.adoptBeside(r);
    if (this.fitsBeside()) this.openBeside(r);
    // (o editor sozinho com a tela que estreitou, ou a escrita no lugar: a escolhida não toma o lugar do que se escreve)
    else if (this.noLugar()) return;
    else this.followCard(r);
  }

  /** Com o dicionário (ou a segunda que se edita) sozinho, a escolhida vira a leitura desta, à direita dele. */
  private adoptBeside(r: Review): void {
    const owner = this.owner();
    this.forceMask.set(owner !== null && this.shield.hiddenIn([r]).has(r.id));
    this.revealed.set(false);
    this.trail.set([]);
    this.vista.set('leitura');
    this.place = null;
    this.sideFirst.set(true);
    this.review.set(r);
    this.stampedNow.set(false);
    this.watchShared(owner === null ? r.id : null);
    afterNextRender(() => this.focusName(), { injector: this.injector });
  }
  /** Os ids da página: os da segunda ganham o "-2" (o nome dela é quem a anuncia). */
  protected readonly sufixo = computed(() => (!this.aoLado() ? '' : this.lugar() === 'esquerda' ? '-3' : '-2'));
  /** O que está aberto ao lado desta (só na de fora): uma ficha, o Dicionário Japonês, ou nada. */
  protected readonly segunda = signal<Review | 'dicionario' | null>(null);
  /**
   * O lado de dentro vem antes, à esquerda (PLANO-LADO-A-LADO.md, D6): o dicionário ficou sozinho e a escolhida entrou
   * à direita dele (a ficha desta leitura, desenhada depois dele).
   */
  protected readonly sideFirst = signal(false);

  // ===== O Dicionário Japonês ao lado (PLANO-LADO-A-LADO.md, D5) =====
  /** (Ao lado) Esta mostra o dicionário, e não uma ficha. */
  protected readonly dictionary = signal(false);
  /** A linha do dicionário no seletor do Ao lado. */
  protected readonly dictionaryRow = DICTIONARY_ROW;
  /** (Ao lado) O dicionário está sozinho (a primeira saiu da frente dele): tem o Ao lado para escolher outra coisa. */
  protected readonly dictionaryAlone = computed(() => this.dictionary() && !!this.outer && !this.outer.review());
  /** (Ao lado) Abre o dicionário aqui (no lugar de uma ficha). */
  openDictionary(): void {
    this.review.set(null);
    this.dictionary.set(true);
    this.vista.set('leitura');
    this.trail.set([]);
    this.watchShared(null);
    const el = this.dialog().nativeElement;
    if (!el.open) el.show();
    // a consulta começa na busca (o dicionário, chegando depois, também a foca); sem ela ainda, o nome
    afterNextRender(() => (el.querySelector<HTMLElement>('app-dictionary-view app-search-strip input') ?? el.querySelector<HTMLElement>(`#leitura-titulo${this.sufixo()}`))?.focus({ preventScroll: true }), { injector: this.injector });
  }
  /** (Ao lado, sozinho) O Ao lado do dicionário: o seletor é o da leitura de fora. */
  protected askBeside(): void {
    this.outer?.pickBeside.set(true);
  }
  /** Escolheu o dicionário no seletor: ele abre ao lado desta. */
  protected pickedDictionary(): void {
    const a = this.review();
    if (!a || this.segunda() === 'dicionario' || this.vista() !== 'leitura' || this.solta()) return;
    // a tela estreitou com o seletor aberto: não cabem duas, e o dicionário abre na página dele
    if (!this.fitsBeside()) {
      this.whenFree(() => {
        this.close();
        void this.router.navigateByUrl(DICTIONARY_PATH);
      });
      return;
    }
    this.commentsOpen.set(false);
    this.detailsOpen.set(false);
    this.picked.set(null);
    this.quote.set(null);
    this.sideFirst.set(false);
    this.segunda.set('dicionario');
    afterNextRender(() => this.ladoB()?.openDictionary(), { injector: this.injector });
  }
  private readonly ladoB = viewChild<ReviewReader>('ladoB');

  protected readonly side = inject(SideBySide);
  /** Os ajustes (a pauta da leitura, no molde). */
  protected readonly settings = inject(Settings);
  protected readonly READER_ZOOM = READER_ZOOM;
  /** O traço do X (22px) da mesma finura dos botões de 16px da barra: 2 × 16/22. */
  protected readonly X_TRACO = (2 * 16) / 22;
  protected readonly ZoomInIcon = ICON.aproximar;
  protected readonly ZoomOutIcon = ICON.afastar;
  /** O zoom do texto na ficha aberta (null em 100%: nada a mais no estilo). */
  protected readonly textZoom = computed(() => (this.comCapa() && this.settings.readerZoom() !== 1 ? this.settings.readerZoom() : null));

  /** A folha no escuro: só na maximizada (a ficha aberta pequena e o canvas ficam no papel de sempre). */
  protected readonly escura = computed(() => this.comCapa() && this.settings.readerDark());
  private readonly jpFont = effect(() => {
    const r = this.review();
    if (r) loadZenMaruGothicIfNeeded(r.game.name, r.text, r.category, ...(r.tags ?? []));
  });
  protected readonly MoonIcon = ICON.lua;
  protected readonly SunIcon = ICON.sol;

  protected readonly zoomPct = computed(() => Math.round(this.settings.readerZoom() * 100));

  /** O A−, o 100% e o A+ (o lugar de leitura fica pelo `guardaLugar`). */
  protected zoomText(passo: -1 | 0 | 1): void {
    this.settings.zoomReader(passo);
  }

  private zoomVisto = this.settings.readerZoom();
  /**
   * O tamanho mudou (aqui ou na outra anotação aberta ao lado, que usa o mesmo): a linha que estava no alto da folha
   * continua lá. O effect roda antes de a folha se desenhar de novo, então ainda mede o lugar no tamanho de antes.
   */
  private readonly guardaLugar = effect(() => {
    const zoom = this.settings.readerZoom();
    if (zoom === this.zoomVisto) return;
    this.zoomVisto = zoom;
    if (!untracked(this.comCapa)) return;
    const place = untracked(() => this.readingPlace());
    afterNextRender(() => this.restorePlace(place), { injector: this.injector });
  });
  protected readonly CloseIcon = ICON.fechar;
  protected readonly CheckedIcon = ICON.marcado;
  protected readonly UncheckedIcon = ICON.desmarcado;
  protected readonly EditIcon = ICON.editar;
  protected readonly ImagemIcon = ICON.imagem;
  protected readonly SaveIcon = ICON.pronto;
  protected readonly TrashIcon = ICON.apagar;
  protected readonly LaterIcon = ICON.marcador;
  protected readonly KeepIcon = ICON.copiar;
  protected readonly RevisitIcon = ICON.repetir;
  protected readonly PrevIcon = ICON.anterior;
  protected readonly NextIcon = ICON.proximo;
  protected readonly RevealIcon = ICON.ver;
  protected readonly HideIcon = ICON.esconder;
  protected readonly PrivateIcon = ICON.privada;
  protected readonly LockIcon = ICON.privada;
  protected readonly PublicIcon = ICON.publica;
  protected readonly QuietIcon = ICON.silenciar;
  protected readonly BackIcon = ICON.voltar;
  protected readonly ReopenIcon = ICON.recomecar;
  /**
   * A orelha do grupo da anotação: o nome, o desenho e a cor dele, os que você escolheu (só nas suas;
   * nas dos outros, o desenho de sempre), como a orelha da ficha no mural.
   */
  protected readonly groupEar = computed(() => {
    const r = this.review();
    const label = r && this.note() ? r.category?.trim() : '';
    if (!label) return null;
    const look = this.owner() === null ? this.settings.categoryLook(label) : {};
    return { label, look, color: categoryColorHex(look.color) };
  });
  /** A cor da tag, só nas suas anotações (como o desenho da categoria). */
  protected tagColor(tag: string): string | null {
    return this.owner() === null ? tagColorHex(this.settings.categoryLooks(), tag, this.review()?.category ?? '') : null;
  }
  protected readonly PinIcon = ICON.fixar;
  protected readonly UnpinIcon = ICON.desafixar;
  protected readonly SharedIcon = ICON.pessoas;
  protected readonly GroupIcon = ICON.pasta;
  protected readonly LeaveIcon = ICON.sair;
  protected readonly ConflictIcon = ICON.aviso;
  protected readonly LinkIcon = ICON.link;
  protected readonly PdfIcon = ICON.pdf;
  protected readonly ConfigIcon = ICON.configurar;
  protected readonly MinimizeIcon = ICON.diminuir;
  /** Voltar à leitura, da cartolina: a folha escrita (os cantos eram da tela cheia, que virou a leitura). */
  protected readonly ReadIcon = ICON.documento;
  protected readonly ListenIcon = ICON.fones;
  protected readonly voz = inject(Voz);
  protected readonly fita = viewChild<VozFita>('vozFita');
  private readonly nameEl = viewChild<ElementRef<HTMLElement>>('nomeFicha');
  protected readonly textoLido = viewChild<ElementRef<HTMLElement>>('textoFicha');

  // ===== Os marca-páginas (PLANO-MARCA-PAGINAS.md, ui/marca-paginas.ts) =====
  private readonly fitas = viewChild<MarcaPaginas>('fitas');
  protected readonly MarcaIcon = ICON.marcaPagina;
  /**
   * Quem lê marca: na sua anotação de texto (e na compartilhada, a privada até quem só lê), nunca na de outra pessoa
   * (a visita, o link) nem no canvas.
   */
  protected readonly podeMarcar = computed(() => {
    const r = this.review();
    return !!r && isNote(r) && !isCanvas(r) && this.owner() === null && this.solta() === null && !this.dictionary();
  });
  /** A camada das fitas: quando há fita à mostra ou quem lê pode marcar. */
  protected readonly comFitas = computed(() => this.podeMarcar() || !!this.review()?.bookmarks?.length);

  /** Uma fita mudou: grava na versão de agora da anotação (a nuvem pode ter trazido outra com a leitura aberta). */
  protected mudaFita(c: BookmarkChange): void {
    const shown = this.review();
    const r = shown && (this.store.get(shown.id) ?? shown);
    if (!r || !this.podeMarcar()) return;
    // a pública só de quem pode (ver podePublicar): a de quem só lê fica dele
    if ('put' in c && c.put.public && !this.podePublicar()) {
      const { public: _p, ...own } = c.put;
      c = { put: own };
    }
    const list = r.bookmarks ?? [];
    if ('remove' in c) {
      const tirada = list.find((b) => b.id === c.remove);
      if (!tirada) return;
      this.gravaFitas(r, list.filter((b) => b.id !== c.remove));
      // apagar uma fita é desfeito pelo aviso, como o resto do Murall: ela volta igual, no mesmo lugar do texto
      this.toasts.show('Marca-página apagado.', { label: 'Desfazer', run: () => this.devolveFita(r.id, tirada) });
      return;
    }
    const next = list.some((b) => b.id === c.put.id) ? list.map((b) => (b.id === c.put.id ? c.put : b)) : [...list, c.put];
    this.gravaFitas(r, next);
    this.said.set(list.some((b) => b.id === c.put.id) ? 'Marca-página mudado.' : 'Linha marcada.');
  }

  /** As fitas `next` na anotação `r`, com a hora de agora (a sincronização e o lugar da compartilhada só veem como nova a anotação com hora nova). */
  private gravaFitas(r: Review, next: Bookmark[]): void {
    const { bookmarks: _b, ...rest } = r;
    const updated: Review = { ...rest, ...(next.length ? { bookmarks: next } : {}), updatedAt: new Date().toISOString() };
    this.store.update(updated);
    if (this.review()?.id === r.id) this.review.set(this.store.get(r.id) ?? updated);
  }

  /** O Desfazer do Apagar: a fita volta na versão de agora da anotação (aberta ou não), se ainda não voltou. */
  private devolveFita(id: string, b: Bookmark): void {
    const shown = this.review();
    const r = this.store.get(id) ?? (shown?.id === id ? shown : null);
    if (!r || r.bookmarks?.some((x) => x.id === b.id)) return;
    this.gravaFitas(r, [...(r.bookmarks ?? []), b]);
    if (this.review()?.id === id) this.said.set('Marca-página de volta.');
  }

  /**
   * A fita à mostra de quem vê a anotação: só quem escreve nela (a de quem só lê guarda as fitas dele no lugar dele, e
   * a pública iria para o conteúdo, que ele não grava) e numa que outras pessoas veem (a compartilhada, ou a sua que
   * não é privada; na privada, "quem vê" é só você).
   */
  protected readonly podePublicar = computed(() => {
    const r = this.review();
    return !!r && this.podeMarcar() && this.writable() && (!!this.sharedEntry() || !isPrivate(r));
  });

  /** O remendo "Marcar" do trecho selecionado: a linha onde ele começa ganha a fita (já marcada, abre o bilhete dela). */
  protected marcaSelecao(): void {
    const sel = getSelection();
    const root = this.textoLido()?.nativeElement;
    const fitas = this.fitas();
    if (!sel?.rangeCount || !root || !fitas) return;
    const start = sel.getRangeAt(0).startContainer;
    const el = (start instanceof Element ? start : start.parentElement)?.closest<HTMLElement>('[data-l]');
    if (!el || !root.contains(el)) return;
    const line = Number(el.dataset['l']);
    if (!Number.isFinite(line)) return;
    sel.removeAllRanges();
    this.picked.set(null);
    const there = fitas.at(line);
    if (there) fitas.abre(there.id);
    else fitas.add(line);
  }
  private readonly textoNoLugar = viewChild<ElementRef<HTMLElement>>('textoNoLugar');
  /** O Visual no lugar do texto: a régua dele vai para o pé (`regua()`). */
  protected readonly editorNoLugar = viewChild<RichEditor>('editorNoLugar');
  /** O texto à vista: o da leitura, ou o Visual no lugar dele (o sumário e a medida da leitura seguem o que se vê). */
  private readonly textEl = computed(() => this.textoNoLugar() ?? this.textoLido());
  protected readonly bodyEl = computed(() => this.bodyRef()?.nativeElement ?? null);
  private readonly bodyRef = viewChild<ElementRef<HTMLElement>>('corpo');
  /** O que a voz lê: o nome da ficha e o texto desenhado (ver ui/voz-fita.ts). */
  /** A capa da leitura maximizada: com ela, a voz lê o nome dali (no título, ele fica só para o leitor de tela). */
  private readonly capaEl = viewChild<ElementRef<HTMLElement>>('capaFicha');
  protected readonly voiceRoots = computed(() => [(this.comCapa() ? this.capaEl() : this.nameEl())?.nativeElement, this.textoLido()?.nativeElement]);
  private readonly fichaLinks = inject(FichaLinks);
  private readonly store = inject(ReviewStore);
  private readonly confirmar = inject(Confirm);

  // ===== As anotações compartilhadas (ver core/shared-store.ts) =====
  private readonly shared = inject(SharedStore);
  private readonly syncConflicts = inject(SyncConflicts);
  /** A anotação aberta é compartilhada, no seu mural: como ela está aqui. */
  protected readonly sharedEntry = computed(() => {
    const r = this.review();
    return r && this.owner() === null ? (this.shared.get(r.id) ?? null) : null;
  });
  private readonly sharedGroups = inject(SharedGroupsStore);
  /** Quem abriu escreve nela (a sua, ou a compartilhada em que você é dono, gestor ou editor). */
  protected readonly writable = computed(() => {
    const e = this.sharedEntry();
    return !e || canWrite(e.papel);
  });
  /**
   * O pedaço da linha da data: quem vê, no resumo curto (com quem está, ou de quem é e o que você pode, e se é
   * pública), e a frase inteira no título (ver core/access.ts).
   */
  protected readonly sharedHere = computed(() => {
    const e = this.sharedEntry();
    if (!e) return null;
    const s = accessSummary(this.sharedGroups.accessOf(e, this.account.account()?.codigo ?? null));
    return { line: s.short, title: s.line, manages: canManage(e.papel) };
  });
  /**
   * Quem vê, como na ficha do mural: só um desenho antes da data, e o que ele quer dizer no título e
   * para o leitor de tela. Em toda ficha, anotação ou análise: o cadeado da privada, o olho da
   * publicada; a sem aviso, o sino cortado. Só no seu mural; a compartilhada diz com quem está na
   * mesma linha.
   */
  protected readonly audience = computed<{ icon: LucideIconData; title: string } | null>(() => {
    const r = this.review();
    if (!r || this.owner() !== null || this.sharedEntry()) return null;
    if (r.quiet) return { icon: this.QuietIcon, title: 'Pública, sem aviso: está no seu mural, mas não foi para o Feed' };
    if (isPrivate(r)) return { icon: this.PrivateIcon, title: 'Privada: só você vê' };
    return { icon: this.PublicIcon, title: 'Publicada: quem abre o seu mural vê' };
  });

  // ===== Onde mais a anotação está: o quadro do Kanban e os dias do Calendário =====
  private readonly kanban = inject(KanbanStore);
  private readonly calendar = inject(CalendarStore);
  private readonly study = inject(StudyStore);
  protected readonly CalendarIcon = ICON.calendario;
  /** O desenho de cada escolha da cartela (o ícone do lembrete, no lugar do calendário). */
  protected readonly choiceIcon = ICON_CHOICE;
  /** As tarefas do texto da anotação: quantas já foram feitas (como na linha da data da ficha do mural). */
  protected readonly tasks = computed(() => {
    const r = this.review();
    if (!r || !this.note()) return null;
    const c = checkCount(r.text);
    return c.total ? c : null;
  });
  /**
   * A anotação no quadro do grupo dela (no seu mural): a coluna (com o desenho e a cor dela), a
   * importância, a observação e as dependências, as mesmas etiquetas da ficha no quadro.
   */
  protected readonly board = computed(() => {
    const r = this.review();
    if (!r || !this.note() || this.owner() !== null) return null;
    const spot = this.kanban.cardOf(r.id);
    if (!spot) return null;
    const column = spot.board.columns.find((c) => c.id === spot.card.column) ?? null;
    return {
      id: spot.board.id,
      column: column?.name ?? 'No quadro',
      // a coluna que não está mais no quadro (ou um desenho que não existe): o do quadro, nunca o do Calendário ao lado
      icon: (column && ICON_CHOICE[column.icon]) || ICON.colunas,
      color: column?.color ?? null,
      importance: spot.card.importance,
      status: spot.card.status ?? null,
      deps: this.deps.progress(spot.card.deps).total ? spot.card.deps! : null,
    };
  });
  /**
   * A carta dos Estudos (PLANO-ESTUDOS.md, 6.9): o primeiro baralho dela (e quantos mais), o nível e quando
   * volta. Só na sua anotação, como o Kanban.
   */
  protected readonly studyCard = computed(() => {
    const r = this.review();
    if (!r || !this.note() || this.owner() !== null) return null;
    const card = this.study.cardOf().get(r.id);
    const decks = card ? cardDecks(card, this.study.decks()) : [];
    if (!card || !decks.length) return null;
    const level = levelOf(card.srs);
    // (a parada num baralho pausado: a volta de quando ele for retomado)
    const when = card.srs.state === 'nova' ? 'ainda não estudado' : `revisão ${whenLabel(this.study.shown(card).srs, this.study.now())}`;
    return {
      deckId: decks[0].id,
      deck: decks[0].name,
      more: decks.length - 1,
      icon: (decks[0].icon && ICON_CHOICE[decks[0].icon]) || ICON.camadas,
      color: decks[0].color,
      level,
      levelLabel: LEVEL_LABEL[level],
      when,
      fresh: card.srs.state === 'nova',
    };
  });
  /** Os lembretes do Calendário com a anotação presa: até dois, os mais perto primeiro, e quantos mais há. */
  private readonly allReminders = computed(() => {
    const r = this.review();
    return r && this.note() && this.owner() === null ? remindersOfNote(this.calendar.reminders(), r.id, this.calendar.today()) : [];
  });
  /** Todos os lembretes à mostra (o "+2"), só até trocar de anotação. */
  protected readonly allRemindersShown = linkedSignal({ source: () => this.reviewId(), computation: () => false });
  /** Os lembretes à mostra: o mais perto (todos, depois do "+2"), com o dia dito perto de quem lê. */
  protected readonly reminders = computed(() =>
    this.allReminders()
      .slice(0, this.allRemindersShown() ? undefined : 1)
      .map((x) => ({ ...x, when: `${nearDayLabel(x.day, this.calendar.today())}${x.time ? `, ${timeLabel(x.time)}` : ''}` })),
  );
  protected readonly moreReminders = computed(() => (this.allRemindersShown() ? 0 : Math.max(0, this.allReminders().length - 1)));

  /** O quadro do grupo da anotação, no Kanban: a leitura fecha e o quadro abre. */
  protected openBoard(id: string): void {
    this.close();
    void this.router.navigate(['/anotacoes/kanban', id]);
  }

  /** O baralho da carta, nos Estudos (no grupo dele). */
  protected openDeck(id: string): void {
    this.close();
    const group = this.study.deck(id)?.group;
    void this.router.navigateByUrl(group ? studyPath(studyGroupId(group), id) : studyPath());
  }

  private readonly reminderLinks = inject(ReminderLinks);

  /** O link de lembrete do texto: a leitura fecha e o Calendário abre no dia dele, com ele em destaque. */
  private openReminder(id: string): void {
    if (!this.reminderLinks.info(id)) return;
    this.close();
    this.reminderLinks.open(id);
  }

  /** O dia do lembrete, no Calendário (na vista do dia). */
  protected openDay(day: string): void {
    this.close();
    void this.router.navigate([CALENDAR_PATH], { queryParams: { vista: 'dia', dia: day } });
  }

  /** Uma dependência tocada na tira do selo: ela abre aqui mesmo, com o "Voltar" para esta. */
  protected openDep(id: string): void {
    const n = this.store.get(id);
    if (n) this.follow(n);
  }

  /** O menu do "Mais": o que se faz de vez em quando com a ficha aberta, o que apaga por último. */
  protected readonly moreItems = computed<MoreItem[]>(() => {
    const r = this.review();
    if (!r) return [];
    // a anotação finalizada também sai do mural; apagar é outra coisa (ver `removalOf`)
    const removal = removalOf(this.sharedEntry(), this.note());
    const remove: MoreItem = { id: 'remover', label: removal.label, icon: removal.leaves ? this.LeaveIcon : this.TrashIcon, danger: true };
    // o link que abre só esta ficha, para quem não usa o Murall (a privada diz por que não tem)
    const link: MoreItem = { id: 'link', label: this.note() ? 'Link da anotação' : 'Link da ficha', icon: this.LinkIcon, dialog: true };
    // a ficha como documento, pela impressão do navegador (ver ui/pdf-sheet.ts); a ficha em segredo
    // (a nota e o texto riscados aqui) não sai no papel: revelada, sim
    const pdf: MoreItem[] = this.masked() ? [] : [{ id: 'pdf', label: 'Salvar como PDF', icon: this.PdfIcon, hint: 'Abre a impressão: escolha “Salvar como PDF”' }];
    // o que vale só para esta ficha (aceitar comentários): de quem é dono dela, com a conta aberta
    const config: MoreItem[] = this.configurable() ? [{ id: 'configurar', label: 'Configurações', icon: this.ConfigIcon, dialog: true }] : [];
    if (this.note()) {
      const pinned = r.noteRank === 'fixada';
      const shared = this.sharedHere();
      return [
        { id: 'fixar', label: pinned ? 'Desafixar' : 'Fixar no topo', icon: pinned ? this.UnpinIcon : this.PinIcon },
        // o marca-página sem mouse nem seleção (o teclado, o leitor de tela): a primeira linha à vista
        ...(this.podeMarcar() && this.lendo() && !this.masked() ? [{ id: 'marcar', label: 'Marcar onde estou', icon: this.MarcaIcon, hint: 'Um marca-página na primeira linha à vista' }] : []),
        // quem só lê não abre o editor: o grupo, o assunto e as tags (que são de cada um) mudam numa folha
        ...(this.writable() ? [] : [{ id: 'organizar', label: 'Grupo e tags', icon: this.GroupIcon, dialog: true }]),
        // dividir com outras pessoas (ou ver quem está, para quem não gere a anotação)
        { id: 'compartilhar', label: !shared || shared.manages ? 'Compartilhar' : 'Pessoas', icon: this.SharedIcon, dialog: true },
        link,
        ...pdf,
        ...config,
        remove,
      ];
    }
    return [
      { id: 'outra-vez', label: `Escrever ${this.profile().revisit.one}`, icon: this.RevisitIcon },
      // as rejogadas não entram no lado a lado: lá é uma ficha por obra
      ...(r.revisitOf ? [] : [{ id: 'lado-a-lado', label: 'Lado a lado', icon: this.side.has(r.id) ? this.CheckedIcon : this.UncheckedIcon, pressed: this.side.has(r.id), hint: `Marcar pra comparar com ${this.others()}` }]),
      link,
      ...pdf,
      ...config,
      remove,
    ];
  });

  /**
   * O Mais da escrita (PLANO-EDITAR-NA-LEITURA.md, D7): Finalizar (ou Abrir de novo), que salva o que se escreveu antes, e
   * Apagar (ou sair da compartilhada), que pergunta como na leitura. O resto do Mais da leitura volta ao sair da escrita.
   */
  protected readonly maisEscrevendo = computed<MoreItem[]>(() => {
    const r = this.review();
    if (!r) return [];
    // a análise nova (R8): usar as notas da original, na rejogada; tirar da fila ou da wishlist, a que veio de lá
    if (this.nova()) {
      if (this.note()) return [];
      const a = this.analise;
      const itens: MoreItem[] = [];
      if (this.nota.revisitRoot()) itens.push({ id: 'manter-notas', label: 'Usar as notas da original', icon: this.KeepIcon });
      if (a.fromDraft()) itens.push({ id: 'tirar', label: 'Tirar da fila', icon: this.TrashIcon, danger: true });
      else if (a.fromWish()) itens.push({ id: 'tirar', label: 'Tirar da wishlist', icon: this.TrashIcon, danger: true });
      return itens;
    }
    const removal = removalOf(this.sharedEntry(), this.note());
    // a análise escrevendo (PLANO-TELA-UNICA-EM-TUDO.md, R7): só o Remover, que pergunta como na leitura
    if (!this.note()) return [{ id: 'remover', label: removal.label, icon: this.TrashIcon, danger: true }];
    // (a que só se lê não se finaliza daqui: finalizar muda a anotação, D9)
    if (this.soDoLado()) return [{ id: 'remover', label: removal.label, icon: removal.leaves ? this.LeaveIcon : this.TrashIcon, danger: true }];
    const feita = isDone(r);
    return [
      { id: 'finalizar', label: feita ? 'Salvar e abrir de novo' : 'Salvar e finalizar', icon: feita ? this.ReopenIcon : this.CheckedIcon },
      { id: 'remover', label: removal.label, icon: removal.leaves ? this.LeaveIcon : this.TrashIcon, danger: true },
    ];
  });

  protected async onMaisEscrevendo(id: string): Promise<void> {
    const r = this.review();
    if (!r) return;
    if (id === 'remover') return this.remove.emit(r.id);
    if (id === 'tirar') return this.tiraDeOndeVeio();
    if (id === 'manter-notas') {
      const o = this.nota.revisitRoot() ? this.store.get(this.nota.revisitRoot()!) : null;
      if (o) this.analise.keepNotes(o);
      return;
    }
    if (id !== 'finalizar') return;
    // salva antes: o que faltar (o nome, a data, o baralho) fica à vista, escrevendo, e não finaliza
    await this.salvarNoLugar();
    if (!this.noLugar()) this.finish();
  }

  protected onMore(id: string): void {
    const r = this.review();
    if (!r) return;
    if (id === 'fixar') this.togglePin();
    else if (id === 'marcar') this.fitas()?.marcaNoAlto();
    else if (id === 'compartilhar') this.openShare();
    else if (id === 'link') this.linkOpen.set(true);
    else if (id === 'organizar') this.organizeOpen.set(true);
    else if (id === 'outra-vez') this.whenFree(() => this.revisit.emit(r.id));
    else if (id === 'lado-a-lado') this.side.toggle(r.id);
    // (apagar esta não pergunta pelo editor da outra: ela fica, R1)
    else if (id === 'remover') this.remove.emit(r.id);
    else if (id === 'pdf') void this.savePdf();
    else if (id === 'configurar') this.configOpen.set(true);
  }

  private readonly env = inject(EnvironmentInjector);
  private readonly app = inject(ApplicationRef);
  private readonly toasts = inject(Toasts);
  private readonly backup = inject(Backup);
  /** A folha do PDF está sendo montada (um segundo pedido espera; o botão da ficha pelo link diz). */
  protected readonly pdfBusy = signal(false);

  /**
   * Salva a ficha aberta em PDF: a folha (ui/pdf-sheet.ts, num pedaço à parte, carregado só agora)
   * com o que se lê aqui: o nome, quem fez, as informações, as tags e o texto com os widgets.
   */
  protected async savePdf(): Promise<void> {
    const r = this.review();
    if (!r || this.pdfBusy()) return;
    this.pdfBusy.set(true);
    this.toasts.show('Preparando o PDF…', undefined, 20000);
    try {
      const m = await import('./pdf-sheet');
      await m.exportPdf(this.pdfDoc(r), this.env, this.app, () => this.toasts.dismiss());
    } catch {
      this.toasts.show('Não deu para preparar o PDF. Tente de novo.');
    } finally {
      this.pdfBusy.set(false);
    }
  }

  /** A ficha aberta, como o PDF a mostra. */
  private pdfDoc(r: Review): PdfDoc {
    const note = isNote(r);
    const meta: string[] = [];
    if (note && this.folderPath()) meta.push(this.folderPath()!.label);
    if (r.completedAt === null) meta.push(this.noDay);
    else meta.push(note ? this.date() : `${dayLabel(r.kind, r.status)} ${this.date()}`);
    if (this.hours()) meta.push(this.hours());
    const g = this.groupEar();
    const by = this.music() ? `${this.formLabel()}${this.artist() ? ` de ${this.artist()}` : ''}` : r.game.by ? `de ${r.game.by}` : '';
    const notes = this.linkable();
    return {
      title: r.game.name,
      by: note ? '' : by,
      meta,
      group: g ? { label: g.label, color: g.color } : null,
      tags: note ? (r.tags ?? []).map((t) => ({ label: t, color: this.tagColor(t) })) : [],
      score: note
        ? null
        : {
            value: formatScore(r.scores.final),
            verdict: r.verdict ? VERDICT_LABEL[r.verdict] : null,
            marks: ratedKeys(r.kind)
              .filter((k) => weightOf(r.weights, k) !== 'nao-tem')
              .map((k) => ({ label: SCORE_LABEL[k], value: formatScore(scoreOf(r.scores, k)) })),
          },
      cover: r.game.coverUrl || null,
      text: r.text,
      stock: this.pin().stock,
      // os links entre anotações só se mostram (no papel não se toca); o de lembrete leva a data
      links: { resolve: (title) => resolveNote(notes, title), ...(this.owner() === null ? { reminder: (id: string) => this.reminderLinks.info(id) } : {}) },
    };
  }

  /** Quem não é o dono sai da anotação (em vez de apagar). */
  protected readonly leaves = computed(() => removalOf(this.sharedEntry(), true).leaves);
  /** Há um conflito que quem abriu pode resolver. */
  protected readonly conflictHere = computed(() => {
    const e = this.sharedEntry();
    if (e) return !!e.conflito && canWrite(e.papel);
    return !!this.ownConflict();
  });
  /** O conflito da conta nesta ficha (ela mudou em dois aparelhos seus; ver core/sync-conflicts.ts). */
  private readonly ownConflict = computed(() => {
    const r = this.review();
    return r && this.owner() === null ? this.syncConflicts.forFicha(r.id) : null;
  });
  /** A frase do aviso, de quem é o conflito. */
  protected readonly conflictLine = computed(() => {
    const c = this.ownConflict();
    const what = this.review() && isNote(this.review()!) ? 'esta anotação' : 'esta ficha';
    if (!c) return 'Esta anotação mudou de dois jeitos ao mesmo tempo: falta escolher qual versão fica.';
    if (c.a === null || c.b === null) return `Você apagou ${what} num aparelho e mudou no outro: falta escolher qual fica.`;
    return `${what.charAt(0).toUpperCase()}${what.slice(1)} mudou em dois aparelhos seus ao mesmo tempo: falta escolher qual versão fica.`;
  });
  /**
   * A ficha aberta, pelo id: as folhas fecham quando abre outra ficha, não quando chega uma versão nova
   * da mesma (a compartilhada que mudou na nuvem ou no seu mural).
   */
  private readonly openId = computed(() => this.review()?.id);
  protected readonly shareOpen = linkedSignal({ source: this.openId, computation: () => false });
  protected readonly conflictOpen = linkedSignal({ source: this.openId, computation: () => false });
  /** A folha do grupo, do assunto e das tags de quem só lê a compartilhada. */
  protected readonly organizeOpen = linkedSignal({ source: this.openId, computation: () => false });
  /** As configurações da ficha (ver ui/card-config.ts). */
  protected readonly configOpen = linkedSignal({ source: this.openId, computation: () => false });
  /**
   * A ficha tem Configurações: é sua (no seu mural, e não a compartilhada de outra pessoa) e a conta
   * está aberta (os comentários moram na nuvem).
   */
  protected readonly configurable = computed(() => this.owner() === null && !this.leaves() && !!this.comments.myCode());
  /** A folha do link da ficha (ver ui/link-sheet.ts). */
  protected readonly linkOpen = linkedSignal({ source: this.openId, computation: () => false });
  /** De quem é o link: o dono da compartilhada de outra pessoa, ou você. */
  protected readonly linkCode = computed(() => {
    const e = this.sharedEntry();
    return e && e.papel !== 'dono' ? e.dono.codigo : this.reactions.myCode();
  });

  protected closeOrganize(): void {
    this.organizeOpen.set(false);
    // a orelha do grupo e as tags mostram os de agora
    const r = this.review();
    if (r && this.owner() === null) this.review.set(this.store.get(r.id) ?? r);
  }

  protected openShare(): void {
    this.shareOpen.set(true);
  }

  protected closeShare(): void {
    this.shareOpen.set(false);
    // a anotação pode ter mudado (privada, pública): a leitura mostra a de agora
    const r = this.review();
    if (r && this.owner() === null) this.review.set(this.store.get(r.id) ?? r);
  }

  protected openConflict(): void {
    this.conflictOpen.set(true);
  }

  /** Escolheu uma versão: a leitura mostra a de agora (e fecha, se a escolhida foi apagar). */
  protected afterConflict(): void {
    const r = this.review();
    if (!r || this.owner() !== null) return;
    const now = this.store.get(r.id);
    if (now) this.review.set(now);
    else this.leave();
  }

  /** A compartilhada aberta acompanha o que chega da nuvem (outra pessoa escrevendo). */
  private readonly followShared = effect(() => {
    const e = this.sharedEntry();
    if (!e) return;
    untracked(() => {
      const r = this.review();
      if (r && r.id === e.id && r !== e.view && this.store.get(e.id) === e.view) this.review.set(e.view);
    });
  });
  /** A anotação aberta é conferida mais seguido enquanto está aberta. */
  private watched: string | null = null;
  private watchShared(id: string | null): void {
    if (this.watched) this.shared.watch(this.watched, false);
    this.watched = id && this.shared.get(id) ? id : null;
    if (this.watched) this.shared.watch(this.watched, true);
  }
  protected readonly profile = computed(() => profileOf(this.review()?.kind ?? 'jogos'));
  protected readonly hours = computed(() => {
    const r = this.review();
    return r ? formatAmount(r.kind, r.hoursPlayed, true) : '';
  });
  /** "outros jogos", "outras séries". */
  protected readonly others = computed(() => `${g(this.profile(), 'outros', 'outras')} ${this.profile().plural}`);
  protected readonly bonuses = computed(() => sortBonuses(this.review()?.bonuses ?? []));
  protected readonly kindLabels = BONUS_KIND_LABEL;
  protected readonly dayLabel = dayLabel;
  protected readonly noDay = NO_DAY_LABEL;

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly review = signal<Review | null>(null);
  /** Backups de colegas são somente leitura e nunca acionam as ações do mural pessoal. */
  protected readonly owner = signal<string | null>(null);
  /** As pastas de quem é a ficha: as suas, ou as públicas de quem você visita (a vista da visita). */
  private readonly visitFolders = inject(WallState, { optional: true });
  private readonly ownFolders = inject(NoteFolders);
  /** A pasta da anotação aberta (o id, o nome e o caminho, "Programação › Funcional"), ou null solta na raiz. */
  protected readonly folderPath = computed(() => {
    const r = this.review();
    if (!r || !isNote(r)) return null;
    const tree = this.folderTree();
    const path = tree.path(tree.of(r));
    const last = path.at(-1);
    return last ? { id: last.id, name: last.name, label: pathLabel(path), parts: path.map((f) => f.name) } : null;
  });

  /** Tocou no caminho: a leitura fecha e a parede abre naquela pasta (no seu mural, ou no de quem você visita). */
  protected openFolder(id: string): void {
    this.close();
    if (this.owner() === null) void this.router.navigate([wallPath(NOTES)], { queryParams: { pasta: id } });
    else this.visitFolders?.openFolderFrom(id);
  }
  /** O código na nuvem do dono da ficha de outra pessoa (para as reações); null num backup. */
  protected readonly ownerCode = signal<string | null>(null);
  private readonly injector = inject(Injector);
  /** Aberta pelo link: a página é só ela (`conta`: quem abriu tem conta; `visita`: não tem). */
  protected readonly solta = signal<'conta' | 'visita' | null>(null);
  private readonly router = inject(Router);

  /** O perfil de quem escreveu a ficha: a leitura fecha e a página da pessoa abre. */
  protected openOwner(code: string): void {
    this.close();
    void this.router.navigate(['/perfil', code]);
  }
  protected readonly reactions = inject(Reactions);
  /** A ficha aberta como alvo das reações: a de quem tem código, ou a sua com a conta aberta. */
  protected readonly reactTarget = computed<ReactionTarget | null>(() => {
    const r = this.review();
    // a compartilhada de outra pessoa: as reações e os comentários são os da ficha do dono
    const e = this.sharedEntry();
    const code = e && e.papel !== 'dono' ? e.dono.codigo : this.owner() === null ? this.reactions.myCode() : (r?.sharedBy?.codigo ?? this.ownerCode());
    // pelo link, sem conta: só a ficha (nem as reações nem os comentários)
    if (this.solta() === 'visita') return null;
    return r && code ? { code, ref: r.id, titulo: r.game.name, mural: r.kind } : null;
  });
  /** Pedido por quem abriu: a ficha de outra pessoa sobre algo que você ainda não avaliou ("Evitar spoilers de outros murais"). */
  protected readonly forceMask = signal(false);
  /** "Revelar a nota": a ficha em segredo à mostra (quem abriu guarda, ver `revealedChange`). */
  protected readonly revealed = signal(false);

  protected toggleReveal(): void {
    const r = this.review();
    if (!r) return;
    const revealed = !this.revealed();
    this.revealed.set(revealed);
    // as setas andam entre as vezes da obra com a nota à mostra: todas ficam reveladas
    const ids = this.times().map((x) => x.id);
    this.revealedChange.emit({ ids: ids.length ? ids : [r.id], revealed });
  }
  /** Sem spoilers, a leitura do seu mural esconde o mesmo que a ficha. O mural de um colega não, a não ser quando pedido. */
  protected readonly masked = computed(
    () => !this.note() && ((this.forceMask() && !this.revealed()) || (this.settings.noSpoilers() && this.owner() === null)),
  );
  /** Uma anotação: sem nota, veredito, rejogada nem lado a lado; as categorias e o texto. */
  protected readonly note = computed(() => !!this.review() && isNote(this.review()!));
  /** Uma ficha de música: o vinil no lugar da foto, e o artista embaixo do nome. */
  protected readonly music = computed(() => !!this.review() && isMusicReview(this.review()!));
  /** "Álbum" ou "Música". */
  protected readonly formLabel = computed(() => (this.review() ? MUSIC_FORM_LABEL[musicFormOf(this.obraAVista())] : ''));
  /** De quem é a música: o crédito inteiro do catálogo ("Milton Nascimento & Lô Borges"); sem ele, o artista da aba. */
  protected readonly artist = computed(() => (this.escreveAnalise() ? (this.nota.noteCategory()?.trim() ?? '') : (this.review()?.game.by ?? this.review()?.category ?? '')));
  /** A anotação aberta. Num `computed`: marcar uma tarefa troca a `review` (salva), mas não a anotação. */
  private readonly reviewId = computed(() => this.review()?.id);

  // ===== Os comentários: a folha presa ao lado da ficha (ver ui/comments-panel.ts) =====
  protected readonly comments = inject(Comments);
  private readonly account = inject(CloudAccount);
  protected readonly CommentIcon = ICON.comentar;
  protected readonly QuoteIcon = ICON.citacao;
  /**
   * A ficha aberta como alvo dos comentários: a de quem tem código (ou a sua, com a conta aberta). A
   * privada também: o dono escreve nela para si, e numa anotação compartilhada fala com quem está nela.
   */
  protected readonly commentTarget = computed<CommentTarget | null>(() => this.reactTarget());
  /** Quem lê os comentários de uma ficha privada, para a folha dizer (null: a ficha está à mostra). */
  protected readonly commentAudience = computed(() => {
    if (!this.review()?.private) return null;
    const e = this.sharedEntry();
    return e && (e.papel !== 'dono' || e.membros.length) ? 'Anotação privada: só quem está nela vê os comentários.' : 'Ficha privada: só você vê os comentários.';
  });
  protected readonly commentCount = computed(() => {
    const t = this.commentTarget();
    return t ? this.comments.countOf(t.code, t.ref) : 0;
  });
  /** A folha de comentários à mostra; trocar de ficha (as vezes da obra, um link) fecha. */
  protected readonly commentsOpen = linkedSignal({ source: this.reviewId, computation: () => false });
  /**
   * Os comentários têm porta nesta ficha: há algum para ler, ou você tem conta para escrever o
   * primeiro (na ficha de outra pessoa ou na sua: o dono também comenta nas dele).
   */
  protected readonly commentable = computed(() => {
    const t = this.commentTarget();
    if (!t) return false;
    // fechados pelo dono: só ele, e só para ler (e apagar) os que já estavam
    if (this.commentsClosed()) return t.code === this.comments.myCode() && (this.commentCount() > 0 || this.commentsOpen());
    return this.commentCount() > 0 || this.commentsOpen() || !!this.comments.myCode();
  });
  /** O dono fechou os comentários desta ficha (Configurações, no Mais). */
  protected readonly commentsClosed = computed(() => {
    const t = this.commentTarget();
    return !!t && this.comments.closedOf(t.code, t.ref);
  });
  /** Quem escreveu a ficha, para a folha dizer quem precisa ser seguido. */
  protected readonly commentOwner = computed(() => this.owner() ?? this.account.account()?.nome ?? 'Você');
  /** A ficha em segredo: a pessoa aceitou ver os comentários mesmo assim (só nesta ficha). */
  protected readonly spoilersOk = linkedSignal({ source: this.reviewId, computation: () => false });
  /** O trecho que a pessoa mandou citar, para a folha pôr no comentário. */
  protected readonly quote = linkedSignal<string | undefined, QuoteRequest | null>({ source: this.reviewId, computation: () => null });
  private quoteCount = 0;
  /**
   * O trecho selecionado no texto da ficha e onde ficam os remendos (em px, dentro da dupla): o "Citar" (`quote`) e o
   * "Nova nota" (`spot`, onde o trecho está escrito), cada um só quando vale.
   */
  protected readonly picked = signal<PickedPiece | null>(null);
  /**
   * Dá para citar: há porta para os comentários, você tem conta e o texto não está em segredo; e a folha de comentários
   * está aberta ao lado (pedido do dono, 24/nov: fechada, o "Citar" só atrapalhava quem selecionava para ler ou procurar
   * no dicionário). Na tela estreita (abaixo de BESIDE_MEDIA), a folha aberta cobre a ficha e não há texto para
   * selecionar: ali o "Citar" continua com a folha fechada, e tocar nele a abre com o trecho. Lido na hora da seleção
   * (a largura da tela não é um sinal).
   */
  private canQuote(): boolean {
    if (!this.lendo() || !this.commentable() || this.commentsClosed() || !this.comments.myCode() || this.masked()) return false;
    // com duas abertas, a folha cobre a ficha do lado dela, como na tela estreita
    return this.fitsBeside() && !this.split() ? this.sideShown() === 'comentarios' : !this.sideOpen();
  }
  /**
   * Dá para criar uma nota a partir do trecho (PLANO-NOTA-DE-REFERENCIA.md, D1): na leitura de uma
   * anotação do seu mural em que você escreve, fora do link solto e com o texto à mostra.
   */
  private readonly canRefer = computed(
    () => this.lendo() && this.note() && this.owner() === null && !this.solta() && this.writable() && !this.masked(),
  );
  protected readonly NewNoteIcon = ICON.novaNota;
  protected readonly DictIcon = ICON.livros;
  // ===== O Dicionário Japonês na seleção (PLANO-DICIONARIO.md, 4.3) =====
  private readonly dictMarks = inject(DictionaryMarks);
  /** Achar as palavras de um trecho: o dicionário chega sob demanda, na primeira seleção (ver loadDictionary). */
  private readonly findWords = signal<((text: string) => Word[]) | null>(null);
  private dictionaryAsked = false;
  /** A folhinha do verbete aberta: as palavras e o trecho (trocar de ficha fecha). */
  protected readonly wordSheet = linkedSignal<string | undefined, { words: Word[]; query: string } | null>({ source: this.reviewId, computation: () => null });
  /** A folhinha da nota nova aberta: o trecho, o texto de onde ele saiu e a anotação (trocar de ficha fecha). */
  protected readonly quickNote = linkedSignal<string | undefined, QuickNoteAsk | null>({ source: this.reviewId, computation: () => null });
  /** O que a nota nova fez, dito ao leitor de tela. */
  protected readonly said = signal('');
  private selectionTimer: ReturnType<typeof setTimeout> | undefined;
  /** A seleção de texto da página, ouvida só com a leitura aberta (ver `open`). */
  private readonly onSelectionChange = () => this.watchSelection();
  /** A página saiu com a leitura aberta: a seleção deixa de ser ouvida. */
  private readonly stopWatching = inject(DestroyRef).onDestroy(() => {
    document.removeEventListener('selectionchange', this.onSelectionChange);
    clearTimeout(this.selectionTimer);
    // a segunda anotação some sem fechar: a compartilhada dela deixa de ser olhada por ela
    this.watchShared(null);
  });

  /** Quem abriu a folha de comentários (a etiqueta do trilho): é para onde o foco volta ao fechar. */
  private commentsOpener: HTMLElement | null = null;

  // ===== O trilho e os Detalhes (PLANO-LEITURA-UNIFICADA.md, D5–D7) =====
  /** A folha dos Detalhes à mostra; trocar de ficha fecha, como a dos comentários. */
  protected readonly detailsOpen = linkedSignal({ source: this.reviewId, computation: () => false });
  /** A folha de leitura (Detalhes ou Comentários) voltando para trás da anotação ao fechar. */
  protected readonly leituraLadoSaindo = linkedSignal({ source: this.reviewId, computation: (): 'detalhes' | 'comentarios' | null => null });
  /** Alguma folha ao lado está aberta (os Detalhes, os comentários ou a folha da escrita; .saindo já libera a largura final). */
  protected readonly sideOpen = computed(
    () =>
      this.commentsOpen() ||
      this.detailsOpen() ||
      (this.noLugar() && this.ladoEscrita() !== null && !this.ladoChegando()),
  );
  /** Qual: a etiqueta do trilho dela fica acesa. */
  protected readonly sideShown = computed<'detalhes' | 'comentarios' | null>(() => (this.detailsOpen() ? 'detalhes' : this.commentsOpen() ? 'comentarios' : null));
  protected readonly InfoIcon = ICON.informacao;
  /**
   * As etiquetas do trilho: Detalhes (só nas anotações), Comentários (com quantos, quando há porta para eles) e Ao lado
   * (o "+" de antes: só onde cabem duas, o CSS esconde abaixo de 1180px).
   */
  protected readonly rail = computed(() => {
    const out: { id: 'detalhes' | 'comentarios' | 'ao-lado'; label: string; name: string; icon: LucideIconData; count: number }[] = [];
    if (this.note()) out.push({ id: 'detalhes', label: 'Detalhes da anotação', name: 'Detalhes', icon: this.InfoIcon, count: 0 });
    if (this.commentable() && this.commentTarget()) {
      const n = this.commentCount();
      out.push({ id: 'comentarios', label: n ? `Comentários: ${n}` : 'Comentários', name: 'Comentários', icon: this.CommentIcon, count: n });
    }
    if (this.canBeside()) out.push({ id: 'ao-lado', label: 'Abrir outra coisa ao lado', name: 'Ao lado', icon: this.AddIcon, count: 0 });
    return out;
  });

  protected railPicked(id: 'detalhes' | 'comentarios' | 'ao-lado'): void {
    if (id === 'detalhes') this.toggleDetails();
    else if (id === 'comentarios') this.toggleComments();
    else this.pickBeside.set(true);
  }

  /** Abre ou fecha a folha dos Detalhes (fecha a dos comentários): o foco vai para ela e, fechando, volta à etiqueta. */
  protected toggleDetails(open = !this.detailsOpen()): void {
    const de = this.sideShown();
    const para: 'detalhes' | 'comentarios' | null = open ? 'detalhes' : null;
    // (com duas abertas, a folha cobre a ficha do lado dela, e a outra fica: PLANO-LADO-A-LADO.md, D1)
    const dialog = this.dialog().nativeElement;
    if (para && !de && !this.leituraLadoSaindo()) this.medeFechadaLeitura(dialog);
    if (open) {
      this.commentsOpen.set(false);
      this.quote.set(null);
    }
    this.detailsOpen.set(open);
    this.picked.set(null);
    this.moveLadoLeitura(de, para);
    setTimeout(() => {
      if (open) return dialog.querySelector<HTMLElement>(`#leitura-detalhes${this.sufixo()}`)?.focus({ preventScroll: true });
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.isConnected && dialog.contains(active) && !active.closest('.detalhes-lado')) return;
      dialog.querySelector<HTMLElement>('.etq-trilho[data-trilho="detalhes"]')?.focus({ preventScroll: true });
    });
  }

  private pecasLeitura(dialog: HTMLElement, qual: 'detalhes' | 'comentarios' | null): PecasDoLado | null {
    const artigo = dialog.querySelector<HTMLElement>(':scope > .par > article');
    if (!artigo) return null;
    const sel = qual === 'detalhes' ? `#leitura-detalhes${this.sufixo()}` : qual === 'comentarios' ? `#leitura-comentarios${this.sufixo()}` : null;
    return {
      artigo,
      lado: sel ? dialog.querySelector<HTMLElement>(sel) : null,
      trilho: dialog.querySelector<HTMLElement>('.foot .trilho:not(.trilho-escrita)'),
    };
  }

  private medeFechadaLeitura(dialog: HTMLElement): void {
    if (!this.lendo() || this.noLugar() || !FolhaAoLadoMotion.pode()) return;
    const agora = this.pecasLeitura(dialog, null);
    if (agora) this.movLado.medeFechada(agora.artigo, agora.trilho);
  }

  private moveLadoLeitura(de: 'detalhes' | 'comentarios' | null, para: 'detalhes' | 'comentarios' | null): void {
    if (!this.lendo() || this.noLugar() || !FolhaAoLadoMotion.pode()) {
      this.leituraLadoSaindo.set(null);
      return;
    }
    const mov = this.movLado;
    const dialog = this.dialog().nativeElement;
    if (para && this.leituraLadoSaindo()) {
      const saindo = this.leituraLadoSaindo();
      this.leituraLadoSaindo.set(null);
      if (saindo === para) {
        mov.volta();
      } else {
        mov.para();
        afterNextRender(() => mov.troca(this.pecasLeitura(dialog, para)?.lado ?? null), { injector: this.injector });
      }
      return;
    }
    if (para && !de) {
      afterNextRender(() => {
        const depois = this.pecasLeitura(dialog, para);
        if (!depois || this.sideShown() !== para) return;
        mov.abre(depois);
      }, { injector: this.injector });
      return;
    }
    if (para && de !== para) {
      afterNextRender(() => mov.troca(this.pecasLeitura(dialog, para)?.lado ?? null), { injector: this.injector });
      return;
    }
    if (!para && de) {
      const agora = this.pecasLeitura(dialog, de);
      if (!agora) return;
      mov.medeAberta(agora);
      this.leituraLadoSaindo.set(de);
      afterNextRender(() => {
        const depois = this.pecasLeitura(dialog, de);
        if (!depois || this.leituraLadoSaindo() !== de) return;
        const saiu = mov.fecha(depois, () => this.leituraLadoSaindo.set(null));
        if (!saiu) this.leituraLadoSaindo.set(null);
      }, { injector: this.injector });
    }
  }

  /**
   * Quem vê, nos Detalhes: a sua anotação diz se é só sua ou pública; a compartilhada, as pessoas (com a foto delas) e
   * a frase de quem vê e quem edita. A de outra pessoa (a visita, o link) não diz: é a que ela publicou.
   */
  private readonly who = computed<ReaderDetailsData['who']>(() => {
    const r = this.review();
    if (!r || this.owner() !== null) return null;
    const e = this.sharedEntry();
    if (!e) {
      if (isPrivate(r)) return { icon: this.PrivateIcon, line: 'Só você', people: [], sub: null, opens: false };
      return { icon: r.quiet ? this.QuietIcon : this.PublicIcon, line: 'Qualquer pessoa vê no seu mural', people: [], sub: r.quiet ? 'sem ir para o Feed' : null, opens: false };
    }
    const me = this.account.account()?.codigo ?? null;
    const state = this.sharedGroups.accessOf(e, me);
    const seen = new Set<string>();
    const all = [...(e.papel !== 'dono' ? [{ codigo: e.dono.codigo, nome: e.dono.nome }] : []), ...state.members];
    // a foto do perfil de cada uma (o emoji na cartolina) vem com a anotação; quem entrou pelo grupo e não está nela, a inicial
    const faces = new Map([e.dono, ...e.membros].flatMap((x) => (x.foto ? [[x.codigo, x.foto] as const] : [])));
    const people: DetailsPerson[] = [];
    for (const m of all) {
      if (m.codigo === me || seen.has(m.codigo)) continue;
      seen.add(m.codigo);
      people.push({ code: m.codigo, name: m.nome, face: faces.get(m.codigo) ?? null });
    }
    const summary = accessSummary(state);
    // embaixo, curto: se é privada ou pública, e o seu papel efetivo nela (contando o grupo)
    const sub = `${state.public ? 'pública' : 'privada'} · você é ${state.me}`;
    return { icon: this.SharedIcon, line: namesOf(people.map((x) => x.name)) || summary.short, people, sub, opens: true };
  });
  private readonly sharedDone = inject(SharedDone);
  /**
   * Quem finalizou para si, nos Detalhes (PLANO-FINALIZAR-PARA-MIM.md, D11): só numa compartilhada em que mais gente
   * escreve (e com a lista inteira de quem escreve). Os rostos de quem finalizou, quantos de quantos e quem falta.
   */
  private readonly finished = computed<ReaderDetailsData['finished']>(() => {
    const e = this.sharedEntry();
    const writers = e ? this.sharedDone.writers(e.id) : null;
    if (!e || !writers || writers.length < 2) return null;
    const me = this.account.account()?.codigo ?? null;
    const state = this.sharedGroups.accessOf(e, me);
    // o nome de cada um (quem entrou pelo grupo também) e a foto (que vem com a anotação)
    const names = new Map<string, string>([[e.dono.codigo, e.dono.nome], ...state.members.map((m) => [m.codigo, m.nome] as const)]);
    const faces = new Map([e.dono, ...e.membros].flatMap((x) => (x.foto ? [[x.codigo, x.foto] as const] : [])));
    const nameOf = (code: string) => (code === me ? 'você' : (names.get(code) ?? code));
    const { done, missing } = doneCount(e.view, writers);
    const people: DetailsPerson[] = done.map((code) => ({ code, name: code === me ? 'Você' : nameOf(code), face: faces.get(code) ?? null }));
    // (uma data que não se lê fica sem o dia, como antes: o formatador lançaria um erro e levaria os Detalhes junto)
    const iso = /^\d{4}-\d{2}-\d{2}/.exec(e.view.doneAt ?? '')?.[0];
    const day = iso && !Number.isNaN(Date.parse(iso)) ? formatReviewDateLong(iso) : null;
    const sub = day
      ? `${missing.length ? 'finalizada para todos' : 'todos finalizaram'} em ${day}`
      : missing.length
        ? `${missing.length === 1 ? 'falta' : 'faltam'} ${namesOf(missing.map(nameOf))}`
        : null;
    const by = done.length ? `: ${namesOf(done.map(nameOf), done.length)}` : '';
    const left = missing.length ? ` ${missing.length === 1 ? 'Falta' : 'Faltam'} ${namesOf(missing.map(nameOf), missing.length)}.` : '';
    const said = `Finalizada por ${done.length} de ${plural(writers.length, 'pessoa', 'pessoas')}${by}.${left}${day ? ` Finalizada para todos em ${formatReviewDateLong(e.view.doneAt!.slice(0, 10))}.` : ''}`;
    return { people, done: done.length, total: writers.length, sub, said };
  });
  /** O que os Detalhes mostram (só nas anotações). */
  protected readonly details = computed<ReaderDetailsData | null>(() => {
    const r = this.review();
    if (!r || !this.note()) return null;
    const folder = this.folderPath();
    const notes: string[] = [];
    const doneAt = doneDate(r);
    const finished = this.finished();
    // (a finalizada para todos de uma compartilhada com mais gente: a linha Finalizada já diz o dia)
    if (doneAt && !(finished && r.doneAt)) notes.push(`finalizada${r.doneAt ? '' : ' para você'} em ${formatReviewDateLong(doneAt.slice(0, 10))}`);
    const b = this.board();
    const s = this.studyCard();
    return {
      group: this.groupEar(),
      folder: folder ? { id: folder.id, label: folder.label, parts: folder.parts, opens: !this.solta() } : null,
      date: { long: r.completedAt === null ? this.noDay : this.date(), pinned: this.owner() === null && r.noteRank === 'fixada', notes },
      who: this.who(),
      finished,
      tasks: this.tasks(),
      tags: (r.tags ?? []).map((t) => ({ label: t, color: this.tagColor(t) })),
      board: b ? { id: b.id, column: b.column, color: b.color, importance: b.importance ?? null, status: b.status, deps: !!b.deps } : null,
      study: s ? { deckId: s.deckId, deck: s.deck, more: s.more, icon: s.icon, color: s.color, level: s.level, levelLabel: s.levelLabel, when: s.when, fresh: s.fresh } : null,
      reminders: this.reminders().map((x) => ({ id: x.id, day: x.day, when: x.when, title: x.title, past: x.past, icon: x.icon ? this.choiceIcon[x.icon] : this.CalendarIcon, color: x.color ?? null })),
      moreReminders: this.moreReminders(),
    };
  });

  /**
   * Abre ou fecha a folha de comentários. O foco vai para a folha ao abrir e, ao fechar, volta para
   * quem a abriu, sempre sem rolar a ficha: ela fica onde a pessoa estava lendo.
   */
  protected toggleComments(open = !this.commentsOpen()): void {
    const de = this.sideShown();
    const para: 'detalhes' | 'comentarios' | null = open ? 'comentarios' : null;
    // (com duas abertas, a folha cobre a ficha do lado dela, e a outra fica: PLANO-LADO-A-LADO.md, D1)
    const dialog = this.dialog().nativeElement;
    if (para && !de && !this.leituraLadoSaindo()) this.medeFechadaLeitura(dialog);
    if (open) this.detailsOpen.set(false);
    const active = document.activeElement instanceof HTMLElement && dialog.contains(document.activeElement) ? document.activeElement : null;
    if (open) this.commentsOpener = active?.matches('.etq-trilho') ? active : null;
    this.commentsOpen.set(open);
    this.picked.set(null);
    if (!open) this.quote.set(null);
    this.moveLadoLeitura(de, para);
    setTimeout(() => {
      if (open) return dialog.querySelector<HTMLElement>(`#leitura-comentarios${this.sufixo()}`)?.focus({ preventScroll: true });
      // fechou pela própria porta (a etiqueta do trilho): o foco já está nela, e fica
      if (active?.isConnected && !active.closest(`#leitura-comentarios${this.sufixo()}`)) return;
      // o foco estava dentro da folha, que sumiu: volta para quem abriu; sem saber quem foi (a ficha
      // já abriu com os comentários), para a etiqueta dos comentários
      const doors = [...dialog.querySelectorAll<HTMLElement>('.etq-trilho[data-trilho="comentarios"]')];
      const opener = this.commentsOpener?.isConnected ? this.commentsOpener : null;
      (opener ?? doors.find((d) => d.offsetParent !== null) ?? doors[0])?.focus({ preventScroll: true });
    });
  }

  /**
   * Com a folha de comentários ao lado, a faixa dela tem a altura da faixa da ficha (que cresce com o
   * nome escrito nela): a emenda das duas fica sem degrau.
   */
  private readonly bandSync = effect((onCleanup) => {
    if (!this.sideOpen()) return;
    const dialog = this.dialog().nativeElement;
    const measure = () => {
      const head = dialog.querySelector<HTMLElement>('.par > article > .head');
      const pair = dialog.querySelector<HTMLElement>('.par');
      if (head && pair) pair.style.setProperty('--faixa-h', `${head.offsetHeight}px`);
    };
    const watcher = new ResizeObserver(measure);
    // a faixa e a folha só existem depois do desenho
    const timer = setTimeout(() => {
      const head = dialog.querySelector('.par > article > .head');
      if (head) watcher.observe(head);
    });
    onCleanup(() => {
      clearTimeout(timer);
      watcher.disconnect();
    });
  });

  /** A seleção mudou (ou a ficha rolou): confere daqui a pouco, quando a pessoa parar de arrastar. */
  protected watchSelection(): void {
    if (!this.review()) return;
    clearTimeout(this.selectionTimer);
    this.selectionTimer = setTimeout(() => {
      this.picked.set(this.readSelection());
      if (this.picked()) afterNextRender(() => this.fitPatches(), { injector: this.injector });
    }, 180);
  }

  /** O trecho selecionado dentro do texto da ficha (e só dele), com o lugar dos remendos logo abaixo do fim. */
  private readSelection(rescrolled = false): PickedPiece | null {
    const quote = this.canQuote();
    // o dicionário vale em toda leitura com o texto à mostra (marcar como aprendida é do leitor, não da ficha), e só
    // para um trecho do tamanho de uma palavra: selecionar um parágrafo não baixa o dicionário
    const dictionary = this.lendo() && !this.masked() && (document.getSelection()?.toString().trim().length ?? 99) <= 40;
    // o "Marcar" (o marca-página da linha do trecho) vale para quem marca, lendo
    const mark = this.podeMarcar() && this.lendo() && !this.masked();
    if (!quote && !this.canRefer() && !dictionary && !mark) return null;
    const sel = document.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const range = sel.getRangeAt(0);
    const dialog = this.dialog().nativeElement;
    const zone = dialog.querySelector('[data-citavel]');
    const pair = dialog.querySelector('.par');
    const text = sel.toString().trim();
    if (!zone || !pair || !text || !zone.contains(range.startContainer) || !zone.contains(range.endContainer)) return null;
    const rects = range.getClientRects();
    const last = rects[rects.length - 1];
    const body = zone.closest<HTMLElement>('.body');
    const view = body?.getBoundingClientRect();
    // o fim da seleção rolou para fora da ficha: o remendo não fica solto no ar
    if (!last || !body || !view || last.bottom < view.top || last.bottom > view.bottom) return null;
    // o remendo vai logo abaixo do fim do trecho, e nunca em cima do rodapé: se não cabe ali, a ficha
    // rola o que falta; no fim da ficha (sem mais o que rolar), ele sobe para cima da última linha
    const height = (matchMedia('(pointer: coarse)').matches ? 44 : 36) + PATCH_GAP;
    const lack = last.bottom + PATCH_GAP + height - view.bottom;
    let top = last.bottom + PATCH_GAP;
    // (meio pixel de sobra não conta: a rolagem anda em pixels inteiros)
    if (lack > 1) {
      const canScroll = body.scrollHeight - body.clientHeight - body.scrollTop;
      if (canScroll >= lack && !rescrolled) {
        body.scrollTop += Math.ceil(lack);
        return this.readSelection(true);
      }
      top = last.top - height;
    }
    const spot = this.canRefer() ? this.spotOf(range) : null;
    const find = this.findWords();
    if (dictionary && !find) this.loadDictionary();
    const words = dictionary && find ? find(text) : [];
    if (!quote && !spot && !words.length && !mark) return null;
    const box = pair.getBoundingClientRect();
    const article = zone.closest('.ficha')?.getBoundingClientRect() ?? box;
    // a largura dos remendos à mostra (medida de novo depois de desenhar, ver `fitPatches`)
    const widths = [quote ? 104 : 0, mark ? 118 : 0, spot ? 136 : 0, words.length ? 170 : 0, this.toLearn(words) ? 140 : 0].filter(Boolean);
    const width = widths.reduce((a, b) => a + b, 0) + Math.max(widths.length - 1, 0) * 8;
    const left = Math.max(Math.min(last.right - box.left - 44, article.right - box.left - width), 8);
    return { text, left, top: top - box.top, quote, spot, words };
  }

  /**
   * Onde o trecho selecionado está escrito, se ele pode virar título e link (PLANO-NOTA-DE-REFERENCIA.md, D2): numa
   * linha só do texto (o título de um card e a célula de uma tabela também: eles desenham links), fora de link, código
   * e widget, e escrito no texto (a mesma vez dele na linha; o "→" lido pode estar escrito "->"). Senão, null.
   */
  private spotOf(range: Range): TextSpot | null {
    const r = this.review();
    if (!r) return null;
    const el = (n: Node) => (n instanceof Element ? n : n.parentElement);
    const start = el(range.startContainer);
    const end = el(range.endContainer);
    // numa célula de tabela, a linha é a fileira dela (a tabela inteira leva o `data-l` da primeira linha); o trecho
    // fica numa célula só
    const cell = start?.closest('td, th');
    let lineEl: HTMLElement | null;
    let line: number | null;
    if (cell) {
      const table = cell.closest<HTMLElement>('.tabela-peca[data-l]');
      const tr = cell.closest('tr');
      if (!table || !tr?.parentElement || end?.closest('td, th') !== cell) return null;
      const row = tr.closest('thead') ? 0 : [...tr.parentElement.children].indexOf(tr) + 1;
      lineEl = tr as HTMLElement;
      line = tableRowLine(r.text, Number(table.dataset['l']), row);
    } else {
      lineEl = start?.closest<HTMLElement>('[data-l]') ?? null;
      if (!lineEl || !lineEl.matches('.linha') || end?.closest('[data-l]') !== lineEl) return null;
      line = Number(lineEl.dataset['l']);
    }
    // dentro de um link, de um código, de um widget, do corpo de uma tarefa: não é texto comum da linha. O spoiler
    // revelado vale (o link fica dentro dele); o coberto não: não dá para ver o que se selecionou
    const inside = el(range.commonAncestorContainer)?.closest('.elo, a, code, pre, .spoiler:not(.revelado), .widget, app-note-widget, .corpo');
    if (inside && lineEl.contains(inside)) return null;
    const raw = range.toString();
    const text = raw.trim();
    if (!text || !spotTitle(text)) return null;
    // a linha como se lê (sem o corpo da tarefa, que são outras linhas) e onde o trecho começa nela
    const all = document.createRange();
    all.selectNodeContents(lineEl);
    const body = lineEl.querySelector(':scope > .corpo');
    if (body) all.setEndBefore(body);
    const before = document.createRange();
    before.setStart(all.startContainer, all.startOffset);
    before.setEnd(range.startContainer, range.startOffset);
    const at = before.toString().length + (raw.length - raw.trimStart().length);
    const places = placesOf(all.toString(), text);
    const nth = places.indexOf(at);
    if (nth === -1 || line === null || !Number.isInteger(line)) return null;
    const spot: TextSpot = { line, text, nth, count: places.length };
    return linkSpot(r.text, r.text, spot, text) === null ? null : spot;
  }

  /** Os remendos desenhados: se passaram da beirada da ficha (a letra é outra), voltam para dentro dela. */
  private fitPatches(): void {
    const dialog = this.dialog().nativeElement;
    const patches = dialog.querySelector<HTMLElement>('.par > .remendos');
    const article = dialog.querySelector('.par > .ficha');
    if (!patches || !article) return;
    const over = patches.getBoundingClientRect().right - article.getBoundingClientRect().right;
    if (over > 0) patches.style.left = `${Math.max(patches.offsetLeft - over, 8)}px`;
  }

  /**
   * O Dicionário Japonês, carregado uma vez (o pedaço com o CSV), na primeira seleção da leitura: quando chega, a
   * seleção de agora é lida de novo, e o "No dicionário" aparece se o trecho é uma palavra.
   */
  private loadDictionary(): void {
    if (this.dictionaryAsked) return;
    this.dictionaryAsked = true;
    import('../core/dictionary/words')
      .then((m) => {
        this.findWords.set(m.findWords);
        this.watchSelection();
      })
      .catch(() => (this.dictionaryAsked = false));
  }

  /** A palavra para o "Aprendida": só quando o trecho é uma palavra só, e ela ainda falta aprender. */
  protected toLearn(words: readonly Word[]): Word | null {
    return words.length === 1 && !this.dictMarks.learned(words[0]) ? words[0] : null;
  }

  /** "No dicionário": a folhinha com o verbete inteiro do trecho. */
  protected consultSelection(): void {
    const p = this.picked();
    if (!p?.words.length) return;
    this.picked.set(null);
    document.getSelection()?.removeAllRanges();
    this.wordSheet.set({ words: p.words, query: p.text });
  }

  /** "Aprendida": marca na hora, com o Desfazer no bilhete. */
  protected learnSelection(w: Word): void {
    markLearned(this.dictMarks, this.toasts, w, true);
    this.picked.set(null);
    document.getSelection()?.removeAllRanges();
  }

  /** "Nova nota": a folhinha abre com o trecho como título; o link só entra quando ela cria (ou liga). */
  protected referSelection(): void {
    const p = this.picked();
    const r = this.review();
    if (!p?.spot || !r || !this.canRefer()) return;
    this.picked.set(null);
    document.getSelection()?.removeAllRanges();
    this.said.set('');
    this.quickNote.set({ spot: p.spot, shown: r.text, from: r, shared: !!this.sharedEntry() });
  }

  /**
   * A folhinha criou a anotação (ou escolheu uma que já existia): o trecho vira o link para ela, na versão de agora da
   * anotação aberta (a nuvem pode ter trazido outra com a folha aberta), sem sair do lugar onde se lia.
   */
  protected linkPiece(e: QuickNoteLinked): void {
    const ask = this.quickNote();
    const shown = this.review();
    const r = shown && (this.store.get(shown.id) ?? shown);
    if (!ask || !r || r.id !== ask.from.id || this.owner() !== null || !this.writable()) return;
    const text = linkSpot(ask.shown, r.text, ask.spot, e.title);
    if (text === null) {
      if (r !== shown) this.review.set(r);
      this.said.set(e.created ? `Anotação “${e.title}” criada. O trecho mudou no texto e ficou sem o link.` : 'O trecho mudou no texto: não deu para ligar.');
      return;
    }
    const next: Review = { ...r, text, updatedAt: new Date().toISOString() };
    this.store.update(next);
    this.review.set(next);
    this.said.set(e.created ? `Anotação “${e.title}” criada e ligada ao trecho.` : `Trecho ligado a “${e.title}”.`);
  }

  /** A folhinha fechou (criando ou não): o foco volta para o nome da ficha, sem rolar o texto de onde se lia. */
  protected quickNoteClosed(): void {
    this.quickNote.set(null);
    afterNextRender(() => this.dialog().nativeElement.querySelector<HTMLElement>(`#leitura-titulo${this.sufixo()}`)?.focus({ preventScroll: true }), { injector: this.injector });
  }

  /** "Citar": o trecho vai para o campo da folha de comentários, que abre se estava fechada (na tela estreita). */
  protected quoteSelection(): void {
    const p = this.picked();
    if (!p) return;
    this.picked.set(null);
    document.getSelection()?.removeAllRanges();
    this.detailsOpen.set(false);
    this.commentsOpen.set(true);
    this.quote.set({ text: p.text, n: ++this.quoteCount });
  }

  /** Um caminho para fora da leitura, tocado na folha de comentários (o perfil de alguém, Ajustes › Conta). */
  protected leaveTo(commands: string[]): void {
    this.close();
    void this.router.navigate(commands, commands[0] === '/ajustes' ? { queryParams: { aba: 'conta' } } : {});
  }

  /** A leitura fechou (pelo X, por Esc ou pelo fundo): a ficha sai e a seleção deixa de ser ouvida. */
  protected onClosed(): void {
    // o aviso de que fechou chega depois: se outra ficha já abriu no lugar, ele não é dela
    const el = this.dialog().nativeElement;
    if (el.open) return;
    // a ficha aberta pelo link é a página: o Esc logo ao abrir (o Chrome só deixa recusar o cancel
    // depois de um toque) ou o voltar do Android não a fecham. Só fecha quem pediu (`close`)
    if (this.solta() && !this.closing) {
      el.showModal();
      return;
    }
    this.closing = false;
    this.largaNova();
    this.fita()?.stop();
    this.dictionary.set(false);
    this.sideFirst.set(false);
    this.segunda.set(null);
    this.pickBeside.set(false);
    this.solta.set(null);
    this.vista.set('leitura');
    this.place = null;
    document.removeEventListener('selectionchange', this.onSelectionChange);
    clearTimeout(this.selectionTimer);
    this.picked.set(null);
    this.quickNote.set(null);
    this.said.set('');
    this.review.set(null);
    this.watchShared(null);
  }
  /** O texto embaralhado do mesmo tamanho, sem as marcas de formatação, para o modo sem spoilers. */
  protected readonly text = computed(() => {
    const r = this.review();
    return r ? scramble(plainText(r.text), r.id) : '';
  });

  /** Marcou uma tarefa do texto na leitura: a ficha (sua) é salva com ela marcada, sem abrir o editor. */
  /**
   * A anotação daqui está aberta no editor do outro lado (D8): daqui ela só se lê. Marcar uma tarefa, fixar ou finalizar
   * gravaria por baixo do editor, e o Salvar dele gravaria por cima, com a versão que ele abriu.
   */
  protected readonly editedAside = computed(() => {
    const id = this.review()?.id;
    if (!id) return false;
    const other = this.aoLado() ? this.outer : this.ladoB();
    return !!other && other.editingId() === id;
  });

  /** Fixar ou finalizar com a anotação no editor do outro lado: o aviso, e nada muda. */
  private blockedAside(): boolean {
    if (!this.editedAside()) return false;
    this.toasts.show('Esta anotação está aberta para editar no outro lado: salve ou feche o editor antes.');
    return true;
  }

  protected toggleTask(line: number): void {
    if (this.editedAside()) return;
    const shown = this.review();
    // a anotação como está agora (a nuvem pode ter trazido uma versão mais nova com a leitura aberta)
    const r = shown && (this.store.get(shown.id) ?? shown);
    if (!shown || !r || this.owner() !== null || !this.writable()) return;
    // a linha é a do texto desenhado: a tarefa tocada, achada no de agora pelo que ela diz
    const text = tickTask(r.text, shown.text, line);
    if (text === r.text) {
      // nada a marcar (já estava, ou sumiu na versão nova): a leitura mostra a de agora
      if (r !== shown) this.review.set(r);
      return;
    }
    const next: Review = { ...r, text, updatedAt: new Date().toISOString() };
    this.store.update(next);
    this.review.set(next);
    // a tarefa com link para outra anotação: oferece finalizar aquela também (o bilhete ficaria por baixo da leitura)
    void this.noteDone.offerLinked(r.id, text, line, { quiet: true });
  }
  private readonly noteDone = inject(NoteDone);
  private readonly deps = inject(KanbanDeps);
  private readonly notePin = inject(NotePin);
  /** Fixa (ou desafixa) a sua anotação no topo do mural; a leitura continua aberta. */
  protected togglePin(): void {
    if (this.blockedAside()) return;
    const r = this.review();
    if (!r || this.owner() !== null || !this.note()) return;
    // o bilhete com Desfazer ficaria por baixo da leitura: o próprio botão desfaz
    this.notePin.set(r.id, r.noteRank !== 'fixada', { quiet: true });
    this.review.set(this.store.get(r.id) ?? r);
  }
  /** O dia em que ficou finalizada para quem lê (para todos, ou só para você numa compartilhada), ou null. */
  protected readonly doneOf = doneDate;

  /**
   * O check da sua anotação inteira. Finalizar fecha a leitura: a ficha ganha a fita no mural e sai
   * dele (ver ReviewCard). Abrir de novo fica aqui, com a anotação sem a fita.
   */
  protected finish(): void {
    if (this.blockedAside()) return;
    const r = this.review();
    if (!r || this.owner() !== null || !this.note() || !this.writable()) return;
    const done = !isDone(r);
    // finalizar com dependência ainda aberta (no quadro) pergunta antes; sem o sim, nada muda
    const ok = done ? this.deps.allowFinish([r.id]) : true;
    // numa compartilhada com mais gente que escreve, pergunta para quem (PLANO-FINALIZAR-PARA-MIM.md, D5)
    const go = () => {
      const now = this.store.get(r.id) ?? r;
      const scope = this.noteDone.scopeOf([r.id], done);
      if (typeof scope === 'string') this.applyFinish(now, done, scope);
      else void scope.then((s) => s && this.applyFinish(this.store.get(r.id) ?? now, done, s));
    };
    if (ok === true) go();
    else void ok.then((yes) => yes && go());
  }

  private applyFinish(r: Review, done: boolean, scope: DoneScope): void {
    if (isDone(r) === done) return;
    // mostrando as finalizadas, ela fica no mural: o pé acende aqui mesmo, e a leitura continua
    const stay = !done || this.view.showDone();
    // veio por um link: volta para a anotação de antes (o bilhete com Desfazer ficaria por baixo da leitura)
    const backTo = !stay && !!this.backTo();
    // a segunda que sai deixa a primeira aberta: o bilhete com Desfazer também ficaria por baixo dela (a primeira que
    // sai com a segunda aberta mostra o Desfazer, como sozinha: o bilhete fica na camada de cima)
    this.noteDone.set(r.id, done, { quiet: stay || backTo || this.aoLado(), scope });
    if (stay) {
      this.review.set(this.store.get(r.id) ?? r);
      this.stampedNow.set(done);
    } else if (backTo) this.back();
    else this.leave();
  }
  /** Acabou de finalizar com a leitura aberta: o pé acende em verde. */
  protected readonly stampedNow = signal(false);
  /** O aviso no pé da finalizada: "Finalizada (para você) em …" e o dia curto. */
  protected readonly doneSaid = doneSaid;
  protected readonly doneDayShort = doneDayShort;
  private readonly view = inject(WallView);
  /**
   * As anotações por onde se chegou até aqui, pelos links (a última é a de "Voltar"). Abrir a
   * leitura de novo começa do zero.
   */
  protected readonly trail = signal<readonly TrailStop[]>([]);
  /**
   * Para onde o "Voltar" leva: a última do caminho, como ela está agora. A sua que foi apagada no
   * caminho (em outro aparelho, por quem divide a compartilhada) fica de fora: voltar para ela abriria
   * uma anotação que não existe mais; sem nenhuma, não há "Voltar". (A de outra pessoa, colada numa sua,
   * volta como foi vista.)
   */
  private readonly backAt = computed(() => {
    const t = this.trail();
    let i = t.length - 1;
    while (i >= 0 && t[i].own && !this.store.get(t[i].review.id)) i--;
    return i;
  });
  protected readonly backTo = computed<Review | null>(() => {
    const stop = this.trail()[this.backAt()];
    if (!stop) return null;
    return stop.own ? (this.store.get(stop.review.id) ?? null) : stop.review;
  });
  /** Uma parada do caminho dos links: é sua se está no seu mural (no da leitura aberta para `owner`). */
  private stop(review: Review, owner = this.owner()): TrailStop {
    return { review, own: owner === null && !!this.store.get(review.id) };
  }

  /** As anotações que os links do texto podem abrir: as suas, ou as que a pessoa publicou. */
  private readonly linkable = computed(() => notesOf(this.owner() === null ? this.store.reviews() : this.pool()));

  /** Os links da ficha aberta (anotação ou resenha) para anotações: abrem aqui mesmo; no seu mural, o que não existe se cria. */
  protected readonly noteLinks = computed<NoteLinks | null>(() => {
    if (!this.review()) return null;
    const notes = this.linkable();
    const mine = this.owner() === null;
    return {
      resolve: (title) => resolveNote(notes, title),
      open: (n) => this.follow(n),
      // a ficha colada no texto (o widget Nota), de qualquer mural: abre aqui mesmo, com o "Voltar"
      openCard: (card) => this.followCard(card),
      // a anotação aberta é de onde o link veio: depois de criar a nova, a leitura volta para ela
      ...(mine ? { create: (title: string) => this.whenFree(() => this.createNote.emit({ title, from: this.review()!.id })) } : {}),
      // o link de lembrete (só no seu mural: o Calendário é seu): a leitura fecha e o dia dele abre
      ...(mine ? { reminder: (id: string) => this.reminderLinks.info(id), openReminder: (id: string) => this.openReminder(id) } : {}),
    };
  });

  /**
   * Abre a ficha colada no texto (o widget Nota), de qualquer mural, com o "Voltar". No mural de outra
   * pessoa, a obra que você ainda não resenhou abre com a nota escondida, como no mural dela.
   */
  private followCard(card: Review): void {
    if (this.owner() !== null) {
      const secret = this.shield.hiddenIn([card]).has(card.id);
      this.forceMask.set(secret);
      this.revealed.set(false);
    }
    this.follow(card);
  }
  private readonly shield = inject(SpoilerShield);

  /** Segue um link: a anotação de agora vira o "Voltar". */
  private follow(n: Review): void {
    const r = this.review();
    if (!r || n.id === r.id) return;
    this.trail.update((t) => [...t, this.stop(r)]);
    this.show(n);
  }

  /** Volta pelo caminho dos links, para a anotação como ela está agora. */
  protected back(): void {
    const prev = this.backTo();
    if (!prev) return;
    // (as apagadas depois dela saem do caminho junto)
    this.trail.set(this.trail().slice(0, this.backAt()));
    this.show(prev);
  }

  /** Troca a anotação da leitura, do alto, com o foco no título (ou no "Voltar"). */
  private show(n: Review): void {
    this.review.set(n);
    this.stampedNow.set(false);
    // a conferida mais seguido passa para a que abriu (a de antes, fora da tela, volta ao normal)
    this.watchShared(this.owner() === null ? n.id : null);
    const dialog = this.dialog().nativeElement;
    dialog.scrollTop = 0;
    // o foco no título: o leitor de tela anuncia a anotação que abriu
    setTimeout(() => dialog.querySelector<HTMLElement>(`#leitura-titulo${this.sufixo()}`)?.focus());
  }

  protected readonly pin = computed(() => pinningFor(this.review()?.id ?? 'x', this.review()?.stock));
  /** A faixa do cabeçalho é a cartolina da ficha, no papel dela. */
  protected readonly headPaper = computed(() => paperVars(this.review()?.paper, this.review()?.pattern, lookOf(this.review() ?? {}), this.review()?.patternSeed, isDarkStock(this.pin().stock), this.review()?.id));
  protected readonly date = computed(() => {
    const r = this.review();
    return formatReviewDateLong(r?.completedAt ?? null);
  });

  /** As fichas de um colega, para andar entre as vezes de uma obra no mural dele. */
  protected readonly pool = signal<readonly Review[]>([]);
  /** Todas as vezes da obra aberta: a original e as rejogadas, na ordem. */
  protected readonly times = computed(() => {
    const r = this.review();
    if (!r) return [];
    return timesOf(this.owner() === null ? this.store.reviews() : this.pool(), r);
  });
  protected readonly at = computed(() => Math.max(0, this.times().findIndex((x) => x.id === this.review()?.id)));

  /** "Original", "Rejogada" ou, com mais de uma, "Rejogada 2". */
  protected timeLabel(i: number): string {
    const list = this.times();
    const x = list[i];
    if (!x) return '';
    if (!x.revisitOf) return 'Original';
    const word = cap(this.profile().revisit.one);
    const revisits = list.filter((y) => y.revisitOf);
    return revisits.length > 1 ? `${word} ${revisits.indexOf(x) + 1}` : word;
  }

  protected readonly prevLabel = computed(() => this.stepLabel(this.at() - 1));
  protected readonly nextLabel = computed(() => this.stepLabel(this.at() + 1));

  private stepLabel(i: number): string {
    const x = this.times()[i];
    if (!x) return '';
    return x.completedAt ? `${this.timeLabel(i)}, ${formatReviewDate(x.completedAt)}` : this.timeLabel(i);
  }

  /** Vira a página: a vez anterior ou a seguinte da mesma obra. */
  protected go(step: number): void {
    const next = this.times()[this.at() + step];
    if (!next) return;
    this.review.set(next);
    const dialog = this.dialog().nativeElement;
    dialog.scrollTop = 0;
    // a seta da ponta some de uso: o foco fica na outra, para seguir virando pelo teclado
    setTimeout(() => {
      const arrows = dialog.querySelectorAll<HTMLButtonElement>(':scope > .par .vez-seta');
      if (document.activeElement instanceof HTMLButtonElement && document.activeElement.disabled) arrows[step < 0 ? 1 : 0]?.focus();
    });
  }

  /** As setas do teclado viram a página, fora de um campo de texto. */
  protected onKey(e: KeyboardEvent): void {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    // com a fita da voz à mostra (nesta ficha ou na do lado), as setas andam as frases dela (ui/voz-fita.ts)
    if (this.voz.owner() !== null && !this.voz.saysTitle()) return;
    // as teclas de dentro da segunda anotação são dela (ela as ouve no diálogo dela)
    if (!this.aoLado() && (e.target as HTMLElement | null)?.closest?.('dialog.ao-lado')) return;
    // as da folhinha da nota nova (o texto dela, no Visual) são dela
    if ((e.target as HTMLElement | null)?.closest?.('app-quick-note-sheet')) return;
    // só na leitura de sempre, onde a tira das vezes mostra qual é a de agora
    if (!this.lendo()) return;
    if ((e.target as HTMLElement | null)?.closest('input, textarea, select')) return;
    if (this.times().length < 2) return;
    e.preventDefault();
    this.go(e.key === 'ArrowLeft' ? -1 : 1);
  }

  // ===== Os jeitos de ver: a leitura e só a cartolina =====
  /** O jeito de agora (ver ReaderView). Abrir outra ficha (ou a mesma de novo) volta à leitura. */
  protected readonly vista = signal<ReaderView>('leitura');
  /** A leitura de sempre, com tudo: a data, as notas, as reações, os comentários e o pé. */
  protected readonly lendo = computed(() => this.vista() === 'leitura');

  // ===== A capa, a fita pequena e o sumário (★ Final, PLANO-LEITURA-FINAL.md, rodadas 6 e 7) =====
  /** Na leitura maximizada, o nome vai na capa, no alto da folha; o canvas, que enche a folha, fica com a faixa de sempre. */
  // (o canvas escrevendo também: a fita do nome e a linha sobre o quadro, D8)
  protected readonly comCapa = computed(() => this.lendo() && !!this.review() && (!this.canvasBoard() || this.noLugar()));
  /** O nome em dois andares: a fita e o subtítulo (o que vem depois do ":"). */
  protected readonly partesDoNome = computed(() => nomeEmDois(this.review()?.game.name ?? ''));
  /** A fita pequena da barra: o nome da obra que se escreve, na análise (a nova ainda sem obra não tem fita). */
  protected readonly nomeDaFitaPequena = computed(() => (this.escreveAnalise() ? nomeEmDois(this.nota.game()?.name ?? '').nome : this.partesDoNome().nome));
  /** A capa já passou por cima da folha: a fita pequena aparece na barra. */
  protected readonly rolou = signal(false);
  /** O sumário "Nesta nota": os H1, H2 e H3 do texto (fora dos cards), com o "Início" quando há texto antes. */
  protected readonly topicos = signal<Topico[]>([]);
  /**
   * O sumário "Nesta nota" ao lado do texto: só na anotação. Na análise, não (o dono, 15/dez: "Remova a coluna de seleção
   * de tópicos e use esse espaço", PLANO-ANALISE-TELA.md, D7): a folha fica simétrica, e a cabeça e o boletim ganham a
   * largura. A fita pequena da barra continua dizendo o tópico em que se está.
   */
  protected readonly temSumario = computed(() => this.note() && this.topicos().length > 0);
  /** O tópico em que se está (o índice em `topicos`) e os que estão na tela, do primeiro ao último. */
  protected readonly aqui = signal(-1);
  private readonly naTela = signal<[number, number] | null>(null);
  /** O sumário ao lado do texto, numa folha larga; na estreita (o celular, duas lado a lado), não aparece (D3). */
  protected readonly sumLado = signal(true);
  /** A faixa atrás dos tópicos que estão na tela: onde começa e a altura, medidas nos itens. */
  protected readonly faixaSum = signal<{ y: number; h: number } | null>(null);
  /** O nome do tópico em que se está, para a fita pequena da barra (nada antes do primeiro título). */
  protected readonly secao = computed(() => {
    const t = this.topicos()[this.aqui()];
    return t?.el ? t.nome : '';
  });
  /** O tópico escolhido no sumário: fica marcado enquanto a folha rola até ele, até a pessoa mexer na rolagem. */
  private escolhido = -1;
  /** Último tópico que o sumário trouxe à vista (evita puxar de novo a cada mutação do texto, ex.: contador). */
  private ultimoAquiNoSumario = -1;
  /** A pessoa rolou o sumário na mão: só volta a acompanhar quando o texto rolar de novo ou escolher um tópico. */
  private sumarioLivre = false;
  private quadroDaLeitura = 0;
  /** Os títulos precisam ser lidos de novo (o texto mudou, a folha mudou de tamanho, outra anotação); ao rolar, não:
   * só as posições, para a rolagem ficar leve. */
  private refazTopicos = true;
  protected naTelaTem(i: number): boolean {
    const tela = this.naTela();
    return !!tela && i >= tela[0] && i <= tela[1];
  }
  /** A folha rolou (ou o texto mudou, ou a tela): mede no próximo quadro, uma vez por quadro. */
  private leituraRolou(): void {
    if (!this.comCapa() || this.quadroDaLeitura) return;
    this.quadroDaLeitura = requestAnimationFrame(() => {
      this.quadroDaLeitura = 0;
      this.medeLeitura();
    });
  }
  /** A pessoa mexeu na rolagem: o tópico escolhido deixa de mandar. */
  private soltaEscolhido(): void {
    this.escolhido = -1;
  }
  /**
   * O sumário ao lado ou não, já: a folha ao lado da escrita abriu ou fechou, e a largura do texto mudou de uma vez. Pela
   * observação do tamanho, ele mudava quadros depois, com o texto espremido entre o sumário e a beirada no caminho.
   */
  private acertaSumario(): void {
    const body = this.bodyRef()?.nativeElement;
    if (body && this.comCapa() && !this.sideOpen()) this.sumLado.set(body.clientWidth >= 900);
  }
  private medeLeitura(): void {
    const body = this.bodyRef()?.nativeElement;
    if (!body || !this.comCapa()) return;
    const caixa = body.getBoundingClientRect();
    const nome = body.querySelector<HTMLElement>(':scope > .capa > .capa-nome');
    this.rolou.set(!!nome && nome.getBoundingClientRect().bottom <= caixa.top);
    const velhos = this.topicos();
    let novos = velhos;
    let mudou = false;
    if (this.refazTopicos) {
      this.refazTopicos = false;
      // mantém sumLado estável enquanto a folha ao lado está aberta: o CSS já esconde a coluna de tópicos no mesmo
      // quadro e devolve exatamente --sum-espaco, mantendo a coluna de texto na mesma largura (zero reflow)
      if (!this.sideOpen()) this.sumLado.set(body.clientWidth >= 900);
      const text = this.textEl()?.nativeElement;
      // um título só não faz sumário (o "Início" conta: a nota com um título no meio tem os dois lugares)
      const achados = text ? sumarioDe(text) : [];
      novos = achados.length >= 2 ? achados : [];
      mudou = novos.length !== velhos.length || novos.some((t, i) => t.nome !== velhos[i].nome || t.nivel !== velhos[i].nivel || t.el !== velhos[i].el);
      if (mudou) this.topicos.set(novos);
    }
    if (!novos.length) {
      this.aqui.set(-1);
      this.naTela.set(null);
      this.faixaSum.set(null);
      return;
    }
    const fim = body.scrollTop + body.clientHeight >= body.scrollHeight - 4;
    const onde = ondeSeEsta(novos.map((t) => t.el?.getBoundingClientRect().top ?? -Infinity), caixa, fim);
    this.aqui.set(this.escolhido >= 0 && this.escolhido < novos.length ? this.escolhido : onde.aqui);
    const tela = this.naTela();
    if (!onde.naTela || !tela || tela[0] !== onde.naTela[0] || tela[1] !== onde.naTela[1]) this.naTela.set(onde.naTela);
    // a faixa e as fichas do alto se medem nos itens, que só existem depois do desenho: com a lista nova, logo depois
    // do desenho (antes de a tela mostrar)
    if (mudou) afterNextRender({ read: () => this.medeSumario(body) }, { injector: this.injector });
    else this.medeSumario(body);
  }
  private medeSumario(body: HTMLElement): void {
    const lis = [...body.querySelectorAll<HTMLElement>(':scope > .sumario li')];
    const tela = this.naTela();
    const a = tela ? lis[tela[0]] : undefined;
    const z = tela ? lis[tela[1]] : undefined;
    // os itens se medem na lista (ela é a referência deles); a faixa, na caixa do sumário, onde a lista começa depois do rótulo
    const ol = body.querySelector<HTMLElement>(':scope > .sumario ol');
    const faixa = a && z && ol ? { y: ol.offsetTop + a.offsetTop, h: z.offsetTop + z.offsetHeight - a.offsetTop } : null;
    const antes = this.faixaSum();
    if (faixa?.y !== antes?.y || faixa?.h !== antes?.h) this.faixaSum.set(faixa);
    const aqui = this.aqui();
    const li = lis[aqui];
    // ao lado, numa lista mais alta que a tela (muitos títulos), o tópico em que se está fica à vista quando muda,
    // sem puxar de volta se a pessoa rolou o sumário na mão nem a cada mutação do texto (ex.: contador)
    const caixa = ol?.parentElement;
    if (this.sumLado() && !this.sumarioLivre && aqui !== this.ultimoAquiNoSumario && ol && li && caixa && caixa.scrollHeight > caixa.clientHeight) {
      this.ultimoAquiNoSumario = aqui;
      const cima = ol.offsetTop + li.offsetTop;
      if (cima < caixa.scrollTop || cima + li.offsetHeight > caixa.scrollTop + caixa.clientHeight) caixa.scrollTo({ top: cima - caixa.clientHeight / 3, behavior: 'smooth' });
    } else if (!this.sumarioLivre) {
      this.ultimoAquiNoSumario = aqui;
    }
  }
  /** Um tópico do sumário: a folha rola até o título (o "Início", até o alto). */
  protected irPara(i: number): void {
    const body = this.bodyRef()?.nativeElement;
    const t = this.topicos()[i];
    if (!body || !t) return;
    this.escolhido = i;
    this.sumarioLivre = false;
    this.ultimoAquiNoSumario = -1;
    this.aqui.set(i);
    const top = t.el ? t.el.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop - 12 : 0;
    body.scrollTo({ top: Math.max(0, top), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    this.leituraRolou();
  }
  /** Outra anotação, ou a volta para a leitura: a barra começa sem a fita pequena e mede de novo. */
  private readonly capaDeNovo = effect(() => {
    this.review();
    if (!this.comCapa()) return;
    untracked(() => {
      this.rolou.set(false);
      this.escolhido = -1;
      this.ultimoAquiNoSumario = -1;
      this.sumarioLivre = false;
      // o sumário da anotação de antes não fica nem um quadro na nova
      this.topicos.set([]);
      this.aqui.set(-1);
      this.naTela.set(null);
      this.faixaSum.set(null);
      this.refazTopicos = true;
      // a primeira medida logo depois do desenho, antes de a tela mostrar: a folha já abre com o sumário e a coluna dele,
      // sem o texto pular quando ele chega (o dono, 02/dez)
      afterNextRender({ read: () => this.medeLeitura() }, { injector: this.injector });
    });
  });
  /** O texto mudou (uma tarefa marcada, um card aberto, uma imagem que chegou) ou a folha mudou de tamanho: mede de novo. */
  private readonly vigiaLeitura = effect((onCleanup) => {
    const body = this.bodyRef()?.nativeElement;
    const text = this.textEl()?.nativeElement;
    if (!body || !text || !this.comCapa()) return;
    const mede = () => {
      this.refazTopicos = true;
      this.leituraRolou();
    };
    const mudou = new MutationObserver(mede);
    mudou.observe(text, { childList: true, subtree: true, characterData: true });
    const tamanho = new ResizeObserver(mede);
    tamanho.observe(body);
    tamanho.observe(text);
    onCleanup(() => {
      mudou.disconnect();
      tamanho.disconnect();
    });
  });
  /** A rolagem da folha, fora do Angular e sem segurar o navegador (passiva): a seleção, a medida da leitura e a mão
   * que mexe na rolagem (a roda, o dedo, as teclas) soltando o tópico escolhido. Um ouvinte de roda no molde não é
   * passivo, e o navegador esperava por ele antes de rolar. */
  private readonly ouveRolagem = effect((onCleanup) => {
    const body = this.bodyRef()?.nativeElement;
    if (!body) return;
    const rolou = () => {
      this.sumarioLivre = false;
      this.watchSelection();
      this.leituraRolou();
    };
    const solta = (e: Event) => {
      if ((e.target as Element | null)?.closest('.sum-dentro')) {
        this.sumarioLivre = true;
        return;
      }
      this.soltaEscolhido();
    };
    const passiva = { passive: true };
    body.addEventListener('scroll', rolou, passiva);
    body.addEventListener('wheel', solta, passiva);
    body.addEventListener('touchstart', solta, passiva);
    body.addEventListener('keydown', solta, passiva);
    onCleanup(() => {
      body.removeEventListener('scroll', rolou);
      body.removeEventListener('wheel', solta);
      body.removeEventListener('touchstart', solta);
      body.removeEventListener('keydown', solta);
    });
  });
  private readonly paraDeMedir = inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.quadroDaLeitura));
  /** Só a cartolina: o zoom da ficha do mural, medido para ela caber inteira na tela (ver fitCard). */
  protected readonly cardZoom = signal(1);
  /** O desenho e a cor dos grupos na ficha do mural: os seus, nas suas; nas dos outros, os de sempre. */
  protected readonly cardLooks = computed(() => (this.owner() === null ? this.settings.categoryLooks() : {}));
  /** Onde se lia, guardado ao ir para só a cartolina (a folha escondida), para voltar ao mesmo lugar. */
  private place: ReadingPlace | null = null;

  /**
   * Troca o jeito de ver. Da leitura para a cartolina e de volta, o trecho que estava no alto da folha
   * continua no alto (a folha muda de largura e o texto quebra em outras linhas); a cartolina guarda o
   * lugar e o devolve na volta. O foco fica no botão que foi tocado ou no que faz o caminho de volta.
   */
  protected setView(next: ReaderView, given?: ReadingPlace | null): void {
    const now = this.vista();
    if (next === now || !this.review()) return;
    // (com duas abertas, cada uma muda de jeito no lado dela, e a outra fica: PLANO-LADO-A-LADO.md, D1)
    if (now !== 'cartolina') this.place = given !== undefined ? given : this.readingPlace();
    // os remendos do trecho ficariam no lugar de antes (o texto quebra em outras linhas)
    this.picked.set(null);
    // a folha de comentários e o "Citar" são da leitura de sempre
    if (next !== 'leitura') {
      this.commentsOpen.set(false);
      this.detailsOpen.set(false);
      this.picked.set(null);
      this.quote.set(null);
    }
    this.vista.set(next);
    const place = this.place;
    afterNextRender(
      () => {
        const dialog = this.dialog().nativeElement;
        if (next === 'cartolina') this.fitCardNow();
        else this.restorePlace(place);
        // o foco: na cartolina, o "Voltar à leitura"; dela de volta, o botão que leva a ela de novo
        const target = next === 'cartolina' ? '.na-parede .ver-cartolina' : now === 'cartolina' ? '.faixa-nome .ver-cartolina' : null;
        if (target) dialog.querySelector<HTMLElement>(target)?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  /** A folha que rola, à mostra (na cartolina ela está escondida). */
  private sheetBody(): HTMLElement | null {
    const body = this.dialog().nativeElement.querySelector<HTMLElement>('.par > article > .body');
    return body && body.clientHeight > 0 ? body : null;
  }

  /** A escala da folha na tela (uma entrada que cresce de 0,97): as medidas voltam ao layout. */
  private sheetScale(body: HTMLElement): number {
    return body.getBoundingClientRect().height / body.offsetHeight || 1;
  }

  /**
   * O trecho do texto no alto da folha (ou null: a folha está no começo). É a linha mais de dentro que
   * está ali (o item de uma lista, não a lista inteira com os de dentro). Se ela começa acima do alto
   * (um parágrafo comprido, quebrado em muitas linhas), guarda quanto dela já passou, em proporção:
   * na outra largura, ela quebra em outras linhas.
   */
  private readingPlace(): ReadingPlace | null {
    const body = this.sheetBody();
    if (!body || body.scrollTop < 2) return null;
    const top = body.getBoundingClientRect().top;
    const scale = this.sheetScale(body);
    const first = (lines: readonly HTMLElement[]): HTMLElement | null => lines.find((b) => b.getBoundingClientRect().bottom > top + 1) ?? null;
    const all = [...(body.querySelector('.text') ?? body).querySelectorAll<HTMLElement>(LINES)];
    let block = first(all);
    // desce para a linha de dentro que está no alto, enquanto houver
    const inside = (b: HTMLElement) => first([...b.querySelectorAll<HTMLElement>(LINES)]);
    for (let inner = block && inside(block); inner; inner = inside(inner)) block = inner;
    if (!block) return { block: null, index: -1, offset: 0, passed: 0, scrollTop: body.scrollTop };
    const box = block.getBoundingClientRect();
    const passed = box.top < top && box.height > 0 ? (top - box.top) / box.height : 0;
    const index = all.indexOf(block);
    return { block, index, offset: passed ? 0 : (box.top - top) / scale, passed, scrollTop: body.scrollTop };
  }

  /**
   * Põe a folha de volta no trecho guardado: à mesma distância do alto ou, se ele já tinha começado acima
   * do alto, na mesma proporção, arredondada para linhas inteiras (na outra largura, a proporção cairia no
   * meio de uma linha, e a primeira ficaria cortada).
   */
  private restorePlace(place: ReadingPlace | null): void {
    const body = this.sheetBody();
    if (!body) return;
    if (!place) {
      body.scrollTop = 0;
      return;
    }
    // a linha guardada é de outra folha (a segunda anotação que ficou sozinha): a mesma linha, achada nesta
    const block = place.block?.isConnected
      ? place.block
      : place.index >= 0
        ? ([...(body.querySelector('.text') ?? body).querySelectorAll<HTMLElement>(LINES)][place.index] ?? null)
        : null;
    if (!block) {
      body.scrollTop = place.scrollTop;
      return;
    }
    const scale = this.sheetScale(body);
    const box = block.getBoundingClientRect();
    const at = (box.top - body.getBoundingClientRect().top) / scale;
    const line = parseFloat(getComputedStyle(block).lineHeight) * ((block as { currentCSSZoom?: number }).currentCSSZoom ?? 1);
    const lines = place.passed * (box.height / scale);
    const passed = line > 0 ? Math.round(lines / line) * line : lines;
    body.scrollTop += at + passed - place.offset;
  }

  /**
   * Só a cartolina: a ficha do mural do maior tamanho que cabe inteira na tela (até 1,8 vez a da
   * parede), medida de novo quando a tela muda ou a ficha muda de altura (a foto que chega).
   */
  private readonly fitCard = effect((onCleanup) => {
    if (this.vista() !== 'cartolina' || !this.review()) return;
    // com a outra chegando ou saindo, o lugar muda (o lado, ou a tela inteira): mede de novo
    this.split();
    const dialog = this.dialog().nativeElement;
    let frame = 0;
    const fit = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => this.fitCardNow());
    };
    const watcher = new ResizeObserver(fit);
    // a ficha só existe depois do desenho
    const timer = setTimeout(() => {
      const card = dialog.querySelector(':scope > .na-parede .cartolina-grande app-review-card');
      if (card) watcher.observe(card);
      fit();
    });
    addEventListener('resize', fit);
    onCleanup(() => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      watcher.disconnect();
      removeEventListener('resize', fit);
    });
  });

  /** Mede a ficha do mural e põe o zoom que a faz caber inteira na tela (ver cardZoomFor). */
  private fitCardNow(): void {
    const dialog = this.dialog().nativeElement;
    const box = dialog.querySelector<HTMLElement>(':scope > .na-parede .cartolina-grande');
    const bar = dialog.querySelector<HTMLElement>(':scope > .na-parede .vistas-giz');
    if (!box) return;
    // a medida da ficha na parede: a da caixa sem o zoom dela e sem a escala da entrada (o offset* é
    // o do layout, antes de um e de outra)
    const zoom = untracked(this.cardZoom);
    // com duas abertas, o lugar é o do lado dela (PLANO-LADO-A-LADO.md, D1); sozinha, a tela
    const wall = this.split() ? dialog.querySelector<HTMLElement>(':scope > .na-parede') : null;
    // (no celular, a folga leva em conta o giro da ficha, que põe um canto para fora)
    const gutter = wall ? 16 : innerWidth < 600 ? 20 : 32;
    const roomW = (wall?.clientWidth ?? document.documentElement.clientWidth) - 2 * gutter;
    const roomH = (wall?.clientHeight ?? innerHeight) - (bar?.offsetHeight ?? 44) - 2 * gutter - 16;
    const next = cardZoomFor(box.offsetWidth, box.offsetHeight, roomW, roomH);
    if (Math.abs(next - zoom) >= 0.01) this.cardZoom.set(next);
  }

  /**
   * Abre a ficha. A de um colega (`owner`) pode vir com as outras fichas dele (`pool`), para andar
   * entre as vezes; `masked` esconde notas, bônus e texto, como no modo sem spoilers, e `revealed` é
   * a ficha em segredo que já foi revelada (abre à mostra, com "Esconder a nota").
   */
  open(
    review: Review,
    owner: string | null = null,
    pool: readonly Review[] = [],
    masked = false,
    code: string | null = null,
    from: Review | null = null,
    revealed = false,
    solta: 'conta' | 'visita' | null = null,
  ): void {
    this.noLugar.set(false);
    // (a nova que se escrevia, trocada por outra, sai sem ser pregada)
    this.largaNova();
    this.solta.set(solta);
    // abrir de novo (a mesma, ou outra) é com uma só, e lendo
    this.segunda.set(null);
    this.dictionary.set(false);
    this.sideFirst.set(false);
    // toda ficha abre na leitura de sempre
    this.vista.set('leitura');
    this.place = null;
    this.cardZoom.set(1);
    // pediram a ficha já com os comentários (o remendo da ficha, o "Comentar" do Feed)
    const withComments = this.comments.take(review.id);
    // tocou num link na ficha do mural: a anotação de onde veio é o "Voltar"
    this.trail.set(from ? [this.stop(from, owner)] : []);
    this.ownerCode.set(owner === null ? null : code);
    if (code && owner !== null) {
      void this.reactions.load(code);
      void this.comments.loadCounts(code);
    }
    // a compartilhada: as reações e os comentários são os da ficha do dono
    const dono = owner === null ? this.shared.get(review.id)?.dono.codigo : review.sharedBy?.codigo;
    if (dono && dono !== code) {
      void this.reactions.load(dono);
      void this.comments.loadCounts(dono);
    }
    this.forceMask.set(masked);
    this.revealed.set(masked && revealed);
    this.owner.set(owner);
    this.pool.set(pool);
    this.review.set(review);
    this.stampedNow.set(false);
    this.commentsOpen.set(withComments && this.commentTarget() !== null);
    this.spoilersOk.set(false);
    this.quote.set(null);
    this.picked.set(null);
    // a seleção de texto (para o "Citar") só é ouvida com a leitura aberta, e sem passar pelo Angular:
    // ela muda a cada tecla em qualquer campo do site
    document.removeEventListener('selectionchange', this.onSelectionChange);
    document.addEventListener('selectionchange', this.onSelectionChange);
    // as fichas montadas fora da tela dormem: o navegador recalcula a página inteira quando um diálogo abre
    napWall();
    const el = this.dialog().nativeElement;
    if (!this.aoLado()) {
      // a parede trava atrás da nota (styles.scss): se ela rolava, o vão da barra fica, para não pular de lado
      const html = document.documentElement;
      html.toggleAttribute('data-rolava', html.scrollHeight > html.clientHeight);
      el.showModal();
    } else {
      // ao lado: no fluxo do diálogo de fora (que é o modal), com o foco no nome dela
      if (!el.open) el.show();
      afterNextRender(() => el.querySelector<HTMLElement>(`#leitura-titulo${this.sufixo()}`)?.focus({ preventScroll: true }), { injector: this.injector });
    }
    this.watchShared(owner === null ? review.id : null);
    // uma compartilhada com conflito: a pergunta abre já (para quem escreve nela)
    if (this.conflictHere()) setTimeout(() => this.conflictOpen.set(true), 120);
  }

  /**
   * Abre `review` ao lado da anotação aberta (PLANO-DUAS-NOTAS.md): a segunda leitura, com o mesmo dono, as
   * mesmas fichas para os links e o mesmo código (na visita, as da pessoa). Só na leitura de sempre.
   */
  openBeside(review: Review): void {
    const a = this.review();
    if (this.aoLado() || !a || review.id === a.id || this.vista() !== 'leitura' || this.solta()) return;
    // a folha ao lado e o "Citar" são da anotação sozinha
    this.commentsOpen.set(false);
    this.detailsOpen.set(false);
    this.picked.set(null);
    this.quote.set(null);
    const owner = this.owner();
    const pool = this.pool();
    const code = this.ownerCode();
    // a análise de outra pessoa sobre o que você ainda não avaliou abre em segredo, como no mural dela
    const masked = owner !== null && this.shield.hiddenIn([review]).has(review.id);
    this.sideFirst.set(false);
    this.segunda.set(review);
    afterNextRender(() => this.ladoB()?.open(review, owner, pool, masked, code), { injector: this.injector });
  }

  /** O que esta mostra: a ficha, o dicionário, ou nada. */
  shown(): Review | 'dicionario' | null {
    return this.review() ?? (this.dictionary() ? 'dicionario' : null);
  }

  /**
   * Abre as duas de uma vez, na ordem dada (o editor de sempre que saiu da frente passa o que tinha para a leitura:
   * PLANO-LADO-A-LADO-REVISAO.md, R3). O dicionário entra ao lado da ficha, antes dela se veio primeiro; sozinho, não abre.
   */
  openPair(first: Review | 'dicionario' | null, second: Review | 'dicionario' | null): void {
    const main = first && first !== 'dicionario' ? first : second && second !== 'dicionario' ? second : null;
    if (!main) return;
    const other = main === first ? second : first;
    this.open(main);
    if (!other || !this.fitsBeside()) return;
    if (other !== 'dicionario') return this.openBeside(other);
    this.segunda.set('dicionario');
    this.sideFirst.set(other === first);
    afterNextRender(() => this.ladoB()?.openDictionary(), { injector: this.injector });
  }

  /** Só a segunda sai (ela pediu, ou a tela estreitou): a primeira fica, com o foco nela. */
  protected closeBeside(): void {
    if (!this.segunda()) return;
    this.segunda.set(null);
    // sozinha (a primeira saiu da frente dela): sem ela, a leitura fecha
    if (!this.review()) return this.close();
    afterNextRender(() => this.focusName(), { injector: this.injector });
  }

  /** O foco no nome da anotação (na cartolina, no "Voltar à leitura"), sem rolar a folha. */
  private focusName(): void {
    const dialog = this.dialog().nativeElement;
    const target = this.vista() === 'cartolina' ? ':scope > .na-parede .ver-cartolina' : `#leitura-titulo${this.sufixo()}`;
    dialog.querySelector<HTMLElement>(target)?.focus({ preventScroll: true });
  }

  /**
   * O X desta anotação (PLANO-LADO-A-LADO.md, D2): sozinha, fecha a leitura; com duas, fecha só esta. A segunda sai
   * (`left`); a primeira dá o lugar à segunda, que fica sozinha como estava (o jeito, o trecho, a folha aberta).
   */
  protected closeOwn(): void {
    // com duas, o X fecha só esta: o que se escreve nela (no lugar) pergunta antes, e sai junto
    if (this.split() && this.noLugar()) {
      if (this.temRascunho()) {
        void this.perguntaDescartar().then((ok) => {
          if (!ok || !this.noLugar()) return;
          this.largaEscrita();
          this.closeOwn();
        });
        return;
      }
      this.largaEscrita();
    }
    if (this.aoLado()) return this.leave();
    if (!this.segunda()) return this.close();
    // a segunda está editando, ou é o dicionário: ela fica, e esta sai da frente (D8, D5)
    if (this.ladoB()?.noLugar() || this.segunda() === 'dicionario') return this.stepAside();
    const other = this.ladoB()?.handOver();
    // (a segunda ainda nem se desenhou: ela só sai, e esta fica)
    if (other) this.takeOver(other);
    else this.closeBeside();
  }

  /** (Ao lado) Como esta anotação está, para ficar sozinha no lugar da primeira (ver `closeOwn`). */
  handOver(): Handover | null {
    const r = this.review();
    if (!r) return null;
    this.fita()?.stop();
    const cartolina = this.vista() === 'cartolina';
    return {
      review: r,
      trail: this.trail(),
      view: this.vista(),
      place: cartolina ? this.place : this.readingPlace(),
      comments: this.commentsOpen(),
      quote: this.quote()?.text ?? null,
      details: this.detailsOpen(),
      masked: this.forceMask(),
      revealed: this.revealed(),
    };
  }

  /**
   * Esta anotação sai da leitura (finalizada, a pessoa saiu da compartilhada, a versão escolhida foi apagar): com duas
   * abertas, sai só ela, sem perguntar pelo editor da outra (PLANO-LADO-A-LADO-REVISAO.md, R1); sozinha, a leitura fecha.
   */
  protected leave(): void {
    if (this.aoLado()) this.left.emit();
    else if (this.segunda() && this.review()) {
      // (a escrita desta anotação, se aberta, vai junto: ela não está mais aqui para salvar)
      this.largaEscrita();
      this.closeOwn();
    } else this.close();
  }

  /** Esta leitura mostra a ficha `id`. */
  shows(id: string): boolean {
    return this.review()?.id === id;
  }

  /**
   * A ficha `id` saiu do mural (apagada aqui, ou a pessoa saiu da compartilhada): com duas abertas, sai só o lado que a
   * mostra, sem perguntar pelo outro (R1); o editor dela fecha sem perguntar (não há mais onde salvar). Sozinha, ou com
   * ela nos dois lados, a leitura fecha.
   */
  forget(id: string): void {
    if (!this.dialog().nativeElement.open) return;
    const b = this.segunda() ? this.ladoB() : undefined;
    const here = this.shows(id);
    const there = !!b?.shows(id);
    // (outra ficha saiu, não uma daqui: nada muda)
    if (!here && !there) return;
    // (a segunda sozinha, a primeira já fora da frente dela: sem ela, não sobra nada)
    if (!b || (here && there) || (there && !this.review())) {
      // (sem perguntar: o editor aberto aqui era o da que saiu)
      this.leaving = true;
      try {
        this.close();
      } finally {
        this.leaving = false;
      }
      return;
    }
    if (here) this.leave();
    else if (there) this.closeBeside();
  }

  /**
   * A primeira fechou com a segunda aberta: a segunda fica sozinha, aqui, no lugar dela (PLANO-LADO-A-LADO.md, D2), no
   * jeito e no trecho em que estava, com a folha que estava aberta.
   */
  private takeOver(p: Handover): void {
    this.fita()?.stop();
    this.segunda.set(null);
    this.trail.set(p.trail);
    this.forceMask.set(p.masked);
    this.revealed.set(p.revealed);
    this.review.set(p.review);
    this.stampedNow.set(false);
    this.watchShared(this.owner() === null ? p.review.id : null);
    this.picked.set(null);
    this.quickNote.set(null);
    // começa da leitura (a primeira podia estar na cartolina) e vai para o jeito em que a segunda estava
    this.vista.set('leitura');
    this.place = null;
    if (p.view !== 'leitura') {
      this.setView(p.view, p.place);
      return;
    }
    // as folhas são as da segunda (com a mesma anotação nas duas, as desta não se desligariam sozinhas)
    this.commentsOpen.set(false);
    this.detailsOpen.set(false);
    this.quote.set(null);
    afterNextRender(
      () => {
        this.restorePlace(p.place);
        if (!p.comments && !p.details) this.focusName();
      },
      { injector: this.injector },
    );
    if (p.comments) {
      this.toggleComments(true);
      if (p.quote) this.quote.set({ text: p.quote, n: ++this.quoteCount });
    } else if (p.details) this.toggleDetails(true);
  }

  /** A tela estreitou para não caberem duas: a segunda fecha (PLANO-DUAS-NOTAS.md, D6). */
  private readonly narrowCloses = effect((onCleanup) => {
    if (!this.segunda() || typeof matchMedia === 'undefined') return;
    const mq = matchMedia(BESIDE_MEDIA);
    // (o lado que está editando não fecha: D8)
    const check = () => {
      if (mq.matches || !this.review()) return;
      const sideEdits = !!this.ladoB()?.noLugar();
      if (sideEdits && !this.noLugar()) this.stepAside();
      else if (!sideEdits) this.closeBeside();
    };
    mq.addEventListener('change', check);
    onCleanup(() => mq.removeEventListener('change', check));
  });

  close(): void {
    // da segunda, o caminho para fora da leitura fecha as duas (o X dela fecha só ela: `leave`, PLANO-DUAS-NOTAS.md, D5)
    if (this.aoLado()) return this.closeAll.emit();
    const el = this.dialog().nativeElement;
    if (!el.open) return;
    // o texto escrito no lugar, em qualquer dos lados, com coisa por salvar pergunta antes (D8)
    if (!this.leaving && (this.temRascunho() || this.ladoB()?.temRascunho())) {
      this.whenFree(() => {
        this.leaving = true;
        try {
          this.close();
        } finally {
          this.leaving = false;
        }
      });
      return;
    }
    this.closing = true;
    this.parteAberta.set(null);
    this.noLugar.set(false);
    el.close();
  }
  /** Já perguntou aos editores ao lado: fecha de vez. */
  private leaving = false;
  /** Quem fechou foi o site (`close`), não o Esc nem o voltar: a ficha aberta pelo link pode sair. */
  private closing = false;

  /**
   * A ficha aberta pelo link (ver pages/ficha-page.ts): ela é a página inteira, sem fechar. `signedIn`:
   * quem abriu tem conta, e vê as reações e os comentários; sem, só a ficha. As outras fichas do dono
   * (`pool`) servem aos links e às notas coladas no texto.
   */
  openLoose(review: Review, owner: string, pool: readonly Review[], code: string, signedIn: boolean): void {
    this.open(review, owner, pool, false, code, null, false, signedIn ? 'conta' : 'visita');
    // sem o X, o foco começaria num link do texto (ou na assinatura): começa pelo nome da ficha
    afterNextRender(() => this.dialog().nativeElement.querySelector<HTMLElement>('#leitura-titulo')?.focus({ preventScroll: true }), { injector: this.injector });
  }

  /** A ficha aberta pelo link vira a ficha do mural (ver pages/ficha-page.ts), que abre de novo num toque. */
  protected minimize(): void {
    this.fichaLinks.minimized.set(true);
    this.close();
  }

  /** O Esc não fecha a ficha aberta pelo link (só as folhas e os menus de cima dela). */
  protected onCancel(e: Event): void {
    // a segunda escrevendo no lugar (o Esc chega no diálogo da primeira): o Esc é dela, se ela tem o foco ou se esta
    // não escreve; sem isso, o diálogo fechava sem perguntar e o que se escrevia ao lado se perdia (D9)
    const b = this.ladoB();
    if (b?.noLugar() && (!this.noLugar() || b.temOFoco())) {
      e.preventDefault();
      b.escNoLugar();
      return;
    }
    if (this.noLugar()) {
      e.preventDefault();
      this.escNoLugar();
      return;
    }
    if (!this.solta()) return;
    e.preventDefault();
    // a que não fecha: o Esc sai de só a cartolina, de volta à leitura
    this.setView('leitura');
  }

  /** O foco está nesta leitura (com duas abertas, no lado dela). */
  temOFoco(): boolean {
    const a = document.activeElement;
    return a instanceof Node && this.dialog().nativeElement.contains(a);
  }

  /**
   * O Esc escrevendo no lugar cancela a escrita (perguntando, se mudou algo), não fecha a leitura; com um menu do editor
   * aberto (também os que não são role="menu", como a grade do tamanho da tabela), ele fecha só o menu.
   */
  escNoLugar(): void {
    if (this.noLugar()) {
      if (this.parteAberta()) return this.fechaParte();
      if (this.buscaDaObra()) return this.fechaBuscaDaObra();
      if (this.julgamento()?.fecha()) return;
      // a folha ao lado aberta: o Esc fecha só ela, e o foco volta à etiqueta dela
      const aberta = this.ladoEscrita();
      if (aberta) {
        const p = aberta;
        this.abreLado(null);
        const dialog = this.dialog().nativeElement;
        afterNextRender(() => this.etiquetaDaParte(dialog, p)?.focus({ preventScroll: true }), { injector: this.injector });
        return;
      }
      // (um menu aberto fica com o Esc; o do Mais fica montado, escondido pelo popover, e só conta aberto)
      if (!this.dialog().nativeElement.querySelector(':is(.texto-no-lugar, .foot.escrevendo) :is([role="menu"]:not([popover]), [role="menu"]:popover-open, [role="listbox"], .painel:not([hidden])), .foot.escrevendo .menu')) void this.cancelarNoLugar();
    }
  }

}

/**
 * O que se pede para uma anotação nova na leitura (`ReviewReader.criar`): o nome, o grupo e a pasta, a cartolina (a do card
 * padrão de uma coluna), a anotação de onde veio (o Voltar) e se veio de um link (o link passa para o nome que ela ganhar).
 */
/** A análise nova que se pede à leitura (ver `ReviewReader.criarAnalise`). */
export interface AnalisePedida {
  kind?: Kind;
  draft?: Draft;
  wish?: Wish;
  /** A rejogada: a ficha de onde ela se pediu (a original, ou outra vez dela). */
  revisitOf?: Review;
}

export interface NovaPedida {
  title?: string;
  category?: string | null;
  folder?: string | null;
  look?: CardLook | null;
  from?: Review | null;
  link?: boolean;
  /** A folha ao lado já aberta (a Nova carta de um baralho abre na dos Flashcards). */
  parte?: ParteDoLado;
}

/** O próximo quadro (ou, sem quadros, como na janela coberta, um instante depois: o que vier antes). */
function umQuadro(): Promise<void> {
  return new Promise((ok) => {
    const t = setTimeout(ok, 100);
    requestAnimationFrame(() => {
      clearTimeout(t);
      ok();
    });
  });
}
