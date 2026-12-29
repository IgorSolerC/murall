import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, InjectionToken, Injector, afterNextRender, computed, effect, inject, input, linkedSignal, output, signal } from '@angular/core';
import { LucideIconData } from 'lucide-angular';
import { calloutFallbackTitle, calloutLook, calloutPaper, falaNaConversa, falaSplit } from '../core/callouts';
import { Block, Span, blockLine, blocksHaveFormatting, foldDone, linesOf, linkLastWord, parseRich, reminderLinkId, snapshotDone } from '../core/rich-text';
import { ReminderLinkInfo, reminderLinkTitle } from '../core/reminder-links';
import { NoteLinks } from '../core/note-links';
import { ShownDone } from '../core/shown-done';
import { ColumnKind, SortDir, columnKind, columnOrder } from '../core/table-sort';
import { reducedMotion } from '../core/motion';
import { Review } from '../core/review';
import { calloutIcon } from './callout-looks';
import { codeHighlightReady, codeRanges, codeTokens, CodeToken } from '../core/code-highlight';
import { codeLangName, codeThemeOf } from '../core/code-langs';
import { Settings } from '../core/settings';
import { ICON, IconModule, iconMask } from './icons';
import { BarOnRuling } from './bar-on-ruling';
import { CodePaper } from './code-paper';
import { Toasts } from './toast';
import { NoteWidget } from './note-widget';
import { PieceLift } from './piece-lift';
import { ROOM } from './room';
import { ZoomKnob } from './zoom-knob';
import { loadZenMaruGothicIfNeeded } from './font-sheet';

/**
 * Se o código na linha copia com um clique em tudo o que está dentro de quem dá (o padrão é sim). A ficha do
 * mural (onde o clique abre a anotação, como o Copiar do bloco, que lá não existe) e as peças do quadro livre
 * (que se pegam e se arrastam pelo texto) dão `false`, e o texto dos widgets dentro delas também não copia.
 */
export const CODE_COPY = new InjectionToken<boolean>('CODE_COPY');

/** A Fala, como ela aparece: ver `RichText.fala`. */
interface Fala {
  quem: string;
  titulo: Span[];
  primeira: boolean;
  mesma: boolean;
}

type TableBlock = Extract<Block, { kind: 'table' }>;

/** A ordem que uma coluna deu à tabela (ver `RichText.sortable`). */
interface TableSort {
  col: number;
  dir: SortDir;
}

/** O que cada sentido quer dizer, pelo que a coluna é. */
const SORT_WORDS: Record<ColumnKind, Record<SortDir, string>> = {
  number: { asc: 'do menor para o maior', desc: 'do maior para o menor' },
  date: { asc: 'do mais antigo para o mais recente', desc: 'do mais recente para o mais antigo' },
  text: { asc: 'de A a Z', desc: 'de Z a A' },
};

/** Até quantas fileiras deslizam para o lugar novo quando a ordem muda (mais que isso, elas só trocam). */
const GLIDE_ROWS = 80;

const cellText = (cell: readonly Span[]): string => cell.map((s) => s.text).join('');

/** O parágrafo só de linhas em branco. */
function linhaEmBranco(b: Block): boolean {
  return b.kind === 'p' && b.lines.every((l) => l.every((s) => !s.text.trim()));
}

/** As marcas do título a partir da letra `from` (o que vem depois do nome de quem fala), cortando a que estiver no meio. */
function spansFrom(spans: readonly Span[], from: number): Span[] {
  const out: Span[] = [];
  let at = 0;
  for (const s of spans) {
    const end = at + s.text.length;
    if (end > from) out.push(at >= from ? s : { ...s, text: s.text.slice(from - at) });
    at = end;
  }
  return out;
}

/**
 * O texto da ficha na leitura, com a formatação do editor (ver core/rich-text.ts): negrito, itálico,
 * listas e checklists. Quem desenha é o Angular, nunca HTML vindo do texto. Sem nenhuma marca, o
 * texto sai como foi escrito, sem ler marca nenhuma; com marcas, formatado. Dos dois jeitos, linha a
 * linha, cada uma numa linha da pauta, e cada linha de texto corrido é um parágrafo, na margem.
 *
 * O pai dá a letra, o tamanho e a altura da linha (`--line`); as tarefas só marcam com `checkable`.
 * Quem não tem pauta (a cartolina do mural) dá também o respiro em volta dos títulos e entre as
 * tarefas (`--titulo-antes`, `--titulo-depois`, `--tarefa-respiro`).
 *
 * Os links "[[título]]" só valem com `links` (nas anotações, ver core/note-links.ts): tracejados na tinta do
 * texto, abrem a outra anotação; mais apagado, o que aponta para uma anotação que não existe.
 * Sem `links` (as resenhas), os colchetes ficam como foram escritos. O link para um lembrete do
 * Calendário ("[texto](murall://lembrete/ID)") tem o mesmo tracejado, com o desenho do calendário (ou o
 * ícone do lembrete) depois, e abre o dia dele no Calendário (com `links.openReminder`); tracejado, o
 * lembrete que não está lá.
 *
 * Os widgets ("{{contador: …}}", ver core/widgets.ts) viram a peça deles, numa linha só.
 *
 * O card ("> [!aviso] Título", ver core/callouts.ts) é um papel colorido colado no texto, com a beirada
 * de baixo rasgada: o desenho do jeito e o título a pincel em cima,
 * e o que tem dentro como o resto do texto. O que fecha ("[!aviso]-") é um <details>: tocar no título
 * abre e fecha (só ele age, a ficha embaixo não abre). A Fala ("> [!fala|lilas]- Mio: おはよう") é um balão sem
 * desenho, do tamanho do que diz, com o nome de quem fala pequeno em cima (só quando muda quem fala).
 *
 * O que vem embaixo de um item, recuado (a descrição, a foto, outra lista), fica no alinhamento do
 * texto dele, e o próximo item vem logo embaixo (a linha em branco só se foi escrita). Na tarefa feita, é riscado
 * junto: o texto a lápis, como o da tarefa, e a foto com um risco de caneta vermelha de ponta a ponta.
 *
 * O spoiler ("||texto||") é uma tarja de caneta preta por cima das letras, como num documento
 * censurado: o texto embaixo não aparece, não é lido pelo leitor de tela nem achado pelo teclado
 * (`inert`), e tocar (ou Enter) tira a tarja, como no Discord. Revelado, fica uma sombra clara para
 * dizer que ali era um spoiler, até a página desenhar o texto de novo.
 */
@Component({
  selector: 'app-rich-text',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // cada linha guarda os próprios espaços: os do molde entre os blocos não contam
  host: { class: 'formatado' },
  template: `
    @if (!formatted()) {
      <!-- sem marcas: as linhas como foram escritas (nada vira link, lista nem negrito) -->
      @for (l of plainLines(); track $index) {
        <div class="linha paragrafo" [attr.data-l]="anchors() ? $index : null">{{ l }}</div>
      }
    } @else {
      <ng-container *ngTemplateOutlet="blocos; context: { $implicit: blocks() }" />
    }
    <!-- os blocos: o texto inteiro e, do mesmo jeito, o que vem embaixo de um item (o corpo dele) -->
    <ng-template #blocos let-bs>
      @for (b of asBlocks(bs); track $index) {
        @switch (b.kind) {
          @case ('p') {
            @for (l of b.lines; track $index) {
              <div class="linha paragrafo" [attr.data-l]="at(b, $index)">@for (s of l; track $index) {<ng-container *ngTemplateOutlet="span; context: { $implicit: s }" />}</div>
            }
          }
          @case ('ul') {
            <ul class="lista">
              @for (it of b.items; track it.line) {
                <li class="linha" [attr.data-l]="anchors() ? it.line : null">@for (s of it.spans; track $index) {<ng-container *ngTemplateOutlet="span; context: { $implicit: s }" />}@if (it.body) {<div class="corpo"><ng-container *ngTemplateOutlet="blocos; context: { $implicit: it.body }" /></div>}</li>
              }
            </ul>
          }
          @case ('ol') {
            <!-- a de dentro com o número do pai ("1.1.", "1.2."): ele vai antes do número de cada item -->
            <ol class="lista numerada" [start]="b.start" [style.counter-reset]="'item ' + (b.start - 1)" [style.--pre-n]="b.pre?.length ?? null">
              @for (it of b.items; track it.line) {
                <li class="linha" [attr.data-pre]="b.pre ?? null" [attr.data-l]="anchors() ? it.line : null">@for (s of it.spans; track $index) {<ng-container *ngTemplateOutlet="span; context: { $implicit: s }" />}@if (it.body) {<div class="corpo"><ng-container *ngTemplateOutlet="blocos; context: { $implicit: it.body }" /></div>}</li>
              }
            </ol>
          }
          @case ('h') {
            <!-- o título: um dos níveis abaixo do título da ficha (4, 5, 6) -->
            <div [class]="'linha titulo t' + b.level" [attr.data-l]="at(b)" role="heading" [attr.aria-level]="3 + b.level">@for (s of b.spans; track $index) {<ng-container *ngTemplateOutlet="span; context: { $implicit: s }" />}</div>
          }
          @case ('quote') {
            <blockquote class="citacao">
              @for (l of b.lines; track $index) {
                <div class="linha paragrafo" [attr.data-l]="at(b, $index)">@for (s of l; track $index) {<ng-container *ngTemplateOutlet="span; context: { $implicit: s }" />}</div>
              }
            </blockquote>
          }
          @case ('subtle') {
            <!-- o texto sutil: a letra menor e mais clara, sentada na mesma linha da pauta -->
            @for (l of b.lines; track $index) {
              <div class="linha paragrafo sutil" [attr.data-l]="at(b, $index)"><span class="sutil-texto">@for (s of l; track $index) {<ng-container *ngTemplateOutlet="span; context: { $implicit: s }" />}</span></div>
            }
          }
          @case ('hr') {
            <div class="linha divisoria" role="separator" [attr.data-l]="at(b)"></div>
          }
          @case ('code') {
            <!-- o bloco de código: a folha de formulário contínuo (o papel fica na peça; as letras rolam de
                 lado por cima dele), a linguagem impressa no canto da primeira linha e Copiar no lugar dela (ui/code-paper.ts) -->
            @let lingua = codeName(b);
            <div class="codigo-peca" appCodePaper [attr.data-l]="at(b)" [attr.data-tema]="codeTheme(b)" [style.--recuo]="b.indent ?? null" role="group" [attr.aria-label]="lingua ? 'Código em ' + lingua : 'Código'">
              @if (lingua) {
                <span class="codigo-lingua" data-canto aria-hidden="true">{{ lingua }}</span>
              }
              <pre class="codigo" [attr.data-lingua]="b.lang ?? null"><code>@for (t of codeTokens(b); track $index) {@if (t.c) {<span [class]="t.c">{{ t.t }}</span>} @else {{{ t.t }}}}</code></pre>
              <button type="button" class="codigo-copiar tocavel" data-canto aria-label="Copiar o código" title="Copiar o código" (click)="copyCode($event, b.text)"><lucide-icon [img]="CopyIcon" [size]="13" aria-hidden="true" /><span class="codigo-copiar-nome" aria-hidden="true">Copiar</span><span class="codigo-copiado" aria-hidden="true">Copiado</span></button>
            </div>
          }
          @case ('widget') {
            <app-note-widget class="widget" [attr.data-l]="at(b)" [name]="b.name" [args]="b.args" [size]="b.size" [links]="links()" />
          }
          @case ('table') {
            <!-- a tabela no jeito dela (sem a marca, a branca): o papel por dentro do rolo, que rola de lado.
                 A peça em volta é do tamanho do papel (até a largura da linha) e leva o broche de ampliar
                 no canto: ela sobe inteira para o meio da tela, a larga com todas as colunas (até 2,5 vezes,
                 como o contador: mais, ela vira letreiro) -->
            <!-- na leitura, tocar no nome de uma coluna ordena as fileiras por ela (ver sortable): o botão com a
                 setinha é o do teclado, e não ocupa lugar nenhum na linha -->
            @let look = b.look ?? 'branca';
            @let ordena = canSort(b);
            @let ordem = sortOf(b);
            <div #tabela class="tabela-peca amplia" [attr.data-l]="at(b)" data-zoom-min="1" data-zoom-max="2.5" [attr.data-papel-proprio]="look === 'caneta' ? null : ''">
            <div [class]="'tabela-rolo jeito-' + look" appBarOnRuling="fora">
              <div class="tabela-papel">
              <table class="tabela">
                <thead>
                  <tr>
                    @for (c of b.head; track $index; let i = $index) {
                      @let dica = ordena ? sortHint(b, i) : null;
                      <th scope="col" [style.text-align]="b.align[i]" [class.ordenavel]="ordena" [attr.aria-sort]="ordem?.col !== i ? null : ordem?.dir === 'asc' ? 'ascending' : 'descending'" [attr.title]="dica" (mousedown)="sortPress($event, b)" (click)="sortBy($event, b, i)"><span class="th-texto">@for (s of c; track $index) {<ng-container *ngTemplateOutlet="span; context: { $implicit: s }" />}</span>@if (ordena) {<button type="button" class="ordena" [attr.aria-label]="dica"><lucide-icon [img]="ordem?.col !== i ? SortIcon : ordem?.dir === 'asc' ? AscIcon : DescIcon" [size]="11" aria-hidden="true" /></button>}</th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (r of rowsOf(b); track r.i) {
                    <tr [attr.data-fileira]="ordena ? r.i : null">
                      @for (c of r.cells; track $index; let i = $index) {
                        <td [style.text-align]="b.align[i]">@for (s of c; track $index) {<ng-container *ngTemplateOutlet="span; context: { $implicit: s }" />}</td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
              </div>
            </div>
            <app-zoom-knob class="ampliar" [label]="tableLabel(b)" (pressed)="liftTable(tabela)" />
            </div>
          }
          @case ('callout') {
            <!-- o card: o papel do jeito dele, com o desenho e o título (sem título, o nome do jeito) em
                 cima e o que tem dentro embaixo; o que fecha abre e fecha pelo título. O Vazio sem título
                 não tem linha de cima: é só o papel (o que fecha fica com a setinha, para ter onde tocar) -->
            <!-- a Fala é um balão (core/callouts.ts): o nome de quem fala em cima dele, só quando muda quem fala -->
            @let f = fala(b, $index, bs);
            @if (b.fold) {
              <details class="cartao" [class.fala]="!!f" [class.mesma]="!!f?.mesma" [class.fala-1]="!!f?.primeira" [attr.data-jeito]="cardPaper(b.type, b.color)" [open]="b.fold === '+'">
                <summary class="linha cartao-topo tocavel" [attr.data-l]="at(b)" (pointerdown)="foldPress()" (click)="foldClick($event)">
                  <ng-container *ngTemplateOutlet="cartaoTopo; context: { $implicit: b, f: f }" />
                  <span class="cartao-seta" aria-hidden="true"><lucide-icon [img]="ChevronIcon" [size]="16" /></span>
                </summary>
                @if (b.body.length) {
                  <div class="cartao-corpo"><ng-container *ngTemplateOutlet="blocos; context: { $implicit: b.body }" /></div>
                }
              </details>
            } @else {
              <div class="cartao" [class.fala]="!!f" [class.mesma]="!!f?.mesma" [class.fala-1]="!!f?.primeira" role="note" [attr.data-jeito]="cardPaper(b.type, b.color)" [attr.aria-label]="cardTitle(b) || null" [attr.data-l]="cardHasTop(b) ? null : at(b)">
                @if (cardHasTop(b)) {
                  <div class="linha cartao-topo" [attr.data-l]="at(b)"><ng-container *ngTemplateOutlet="cartaoTopo; context: { $implicit: b, f: f }" /></div>
                }
                @if (b.body.length) {
                  <div class="cartao-corpo"><ng-container *ngTemplateOutlet="blocos; context: { $implicit: b.body }" /></div>
                }
              </div>
            }
          }
          @case ('check') {
            <ul class="lista tarefas">
              @for (it of b.items; track it.line) {
                <li class="linha" [class.feita]="it.done" [attr.data-l]="anchors() ? it.line : null">
                  <label>
                    @if (checkable()) {
                      <input type="checkbox" [checked]="it.done" (change)="tick($event, it)" />
                    } @else {
                      <span class="caixa" [class.marcada]="it.done" aria-hidden="true"></span>
                      <span class="sr-only">{{ it.done ? 'Feito:' : 'A fazer:' }}</span>
                    }
                    <span class="tarefa">@for (s of it.spans; track $index) {<ng-container *ngTemplateOutlet="span; context: { $implicit: s }" />}</span>
                  </label>
                  <!-- a descrição, a foto, a lista de dentro: fora do rótulo (tocar nelas não marca a
                       tarefa), no alinhamento do texto dela; feita, riscadas junto -->
                  @if (it.body) {
                    <div class="corpo"><ng-container *ngTemplateOutlet="blocos; context: { $implicit: it.body }" /></div>
                  }
                </li>
              }
              <!-- as feitas escondidas: uma linha só, no fim da sequência, com o tique delas; tocar
                   nela mostra as feitas como são (até a página recarregar) -->
              @if (b.folded; as n) {
                <li class="linha resumo">
                  <button type="button" class="resumo-btn tocavel" [title]="n === 1 ? 'Mostrar a tarefa feita' : 'Mostrar as tarefas feitas'" (click)="unfold($event, b.seq)">
                    <span class="tique" aria-hidden="true"></span>
                    <span class="resumo-nome">{{ n === 1 ? '1 tarefa feita' : n + ' tarefas feitas' }}<span class="sr-only">{{ n === 1 ? ' (escondida): mostrar' : ' (escondidas): mostrar' }}</span></span>
                  </button>
                </li>
              }
            </ul>
          }
        }
      }
    </ng-template>
    <!-- a linha de cima do card: o desenho do jeito (o Vazio não tem) e o título escrito (com as marcas), ou
         o nome do jeito; no Vazio que fecha sem título, só o nome para o leitor de tela (a setinha é o toque) -->
    <ng-template #cartaoTopo let-b let-f="f">
      @if (cardIcon(b.type); as icone) {
        <span class="cartao-icone" aria-hidden="true"><lucide-icon [img]="icone" [size]="18" /></span>
      }
      @if (f?.quem) {
        <!-- quem fala: em cima do balão; quando é a mesma pessoa da fala de cima, só para o leitor de tela -->
        <span class="fala-quem" [class.sr-only]="f.mesma">{{ f.quem }}<span class="sr-only">: </span></span>
        <span class="cartao-titulo">@for (s of f.titulo; track $index) {<ng-container *ngTemplateOutlet="span; context: { $implicit: s }" />}</span>
      } @else if (b.title.length) {
        <span class="cartao-titulo">@for (s of b.title; track $index) {<ng-container *ngTemplateOutlet="span; context: { $implicit: s }" />}</span>
      } @else if (cardName(b.type); as nome) {
        <span class="cartao-titulo">{{ nome }}</span>
      } @else {
        <span class="sr-only">Card sem título</span>
      }
    </ng-template>
    <!-- o spoiler: a tarja preta por cima do pedaço (o pedaço por dentro, com as marcas dele, fica inerte até revelar) -->
    <ng-template #span let-s>@if (s.spoiler) {<span class="spoiler" role="button" tabindex="0" aria-label="Spoiler escondido: revelar" title="Spoiler: toque para revelar" (click)="reveal($event)" (keydown.enter)="reveal($event)" (keydown.space)="reveal($event)"><span class="spoiler-texto" inert><ng-container *ngTemplateOutlet="pedaco; context: { $implicit: s }" /></span></span>} @else {<ng-container *ngTemplateOutlet="pedaco; context: { $implicit: s }" />}</ng-template>
    <ng-template #pedaco let-s>@if (s.link) {<ng-container *ngTemplateOutlet="elo; context: { $implicit: s }" />} @else if (s.href) {@let rid = reminderId(s.href); @if (rid) {<ng-container *ngTemplateOutlet="lembrete; context: { $implicit: s, id: rid }" />} @else {<a class="elo url" [class.negrito]="s.bold" [class.italico]="s.italic" [class.riscado]="s.strike" [class.marca]="s.mark" [class.sutil]="s.subtle" [href]="s.href" target="_blank" rel="noopener noreferrer" [title]="s.href" (click)="$event.stopPropagation()">{{ s.text }}<span class="sr-only"> (abre em outra aba)</span></a>}} @else if (s.code) {<code class="cod" [class.negrito]="s.bold" [class.italico]="s.italic" [class.marca]="s.mark" [class.riscado]="s.strike" [class.sutil]="s.subtle" [class.copia]="codeCopy()" [attr.role]="codeCopy() ? 'button' : null" [attr.tabindex]="codeCopy() ? 0 : null" [attr.title]="codeCopy() ? 'Copiar' : null" [attr.aria-label]="codeCopy() ? 'Copiar: ' + s.text : null" (click)="copyInline($event, s.text)" (keydown.enter)="copyInline($event, s.text)" (keydown.space)="copyInline($event, s.text)">{{ s.text }}</code>} @else if (s.bold || s.italic || s.strike || s.mark || s.subtle) {<span class="enf" [class.negrito]="s.bold" [class.italico]="s.italic" [class.sutil]="s.subtle" [class.riscado]="s.strike" [class.marca]="s.mark">{{ s.text }}</span>} @else {{{ s.text }}}</ng-template>
    <!-- o link de lembrete ("[texto](murall://lembrete/ID)", ver core/reminder-links.ts): a caneta do link
         com o desenho do calendário depois; o dia no title e no leitor de tela (e no PDF, pelo data-quando).
         Tracejado, o que não está no seu Calendário; sem como saber (o mural de outra pessoa), só aparece -->
    <ng-template #lembrete let-s let-id="id">@let info = reminderOf(id); @if (info && links()?.openReminder) {<span class="elo lembrete" [style.--lembrete-desenho]="maskOf(info)" [class.negrito]="s.bold" [class.italico]="s.italic" [class.riscado]="s.strike" [class.marca]="s.mark" [class.sutil]="s.subtle" role="link" tabindex="0" [attr.aria-label]="s.text + ': abrir o lembrete ' + info.title + ', ' + info.when + (info.past ? ', já passou' : '')" [title]="reminderTitle(info)" [attr.data-quando]="info.date" (click)="openReminder($event, id)" (keydown.enter)="openReminder($event, id)"><ng-container *ngTemplateOutlet="lembreteTexto; context: { $implicit: s.text }" /></span>} @else if (info) {<span class="elo lembrete" [style.--lembrete-desenho]="maskOf(info)" [class.negrito]="s.bold" [class.italico]="s.italic" [class.riscado]="s.strike" [class.marca]="s.mark" [class.sutil]="s.subtle" [title]="reminderTitle(info)" [attr.data-quando]="info.date"><ng-container *ngTemplateOutlet="lembreteTexto; context: { $implicit: s.text }" /><span class="sr-only"> (lembrete: {{ info.when }})</span></span>} @else if (info === null) {<span class="elo lembrete quebrado" [class.negrito]="s.bold" [class.italico]="s.italic" [class.riscado]="s.strike" [class.marca]="s.mark" [class.sutil]="s.subtle" title="Esse lembrete não está no seu Calendário (foi apagado, ou é de outra pessoa)"><ng-container *ngTemplateOutlet="lembreteTexto; context: { $implicit: s.text }" /><span class="sr-only"> (lembrete que não está no seu Calendário)</span></span>} @else {<span class="elo lembrete" [class.negrito]="s.bold" [class.italico]="s.italic" [class.riscado]="s.strike" [class.marca]="s.mark" [class.sutil]="s.subtle" title="Um lembrete do Calendário de quem escreveu"><ng-container *ngTemplateOutlet="lembreteTexto; context: { $implicit: s.text }" /><span class="sr-only"> (lembrete do Calendário)</span></span>}</ng-template>
    <!-- o texto do link de lembrete: a última palavra presa ao desenho do calendário (ele não cai sozinho na linha de baixo) -->
    <ng-template #lembreteTexto let-t>@let p = lastWord(t);{{ p[0] }}<span class="elo-fim">{{ p[1] }}</span></ng-template>
    <!-- o link: um span com papel de link (quebra a linha junto com o texto, o que um botão não faz) -->
    <ng-template #elo let-s>@let l = links(); @let title = s.ref ?? s.text; @if (!l) {{{ '[[' + (s.ref ? s.ref + '|' : '') + s.text + ']]' }}} @else if (!l.resolve) {<span class="elo" [class.negrito]="s.bold" [class.italico]="s.italic" [class.riscado]="s.strike" [class.marca]="s.mark" [class.sutil]="s.subtle" [attr.title]="s.ref ?? null">{{ s.text }}</span>} @else {@let note = l.resolve(title); @if (note && l.open) {<span class="elo" [class.negrito]="s.bold" [class.italico]="s.italic" [class.riscado]="s.strike" [class.marca]="s.mark" [class.sutil]="s.subtle" role="link" tabindex="0" [attr.aria-label]="(s.ref ? s.text + ': ' : '') + 'abrir a anotação ' + note.game.name" (click)="go($event, note)" (keydown.enter)="go($event, note)">{{ s.text }}</span>} @else if (note) {<span class="elo" [class.negrito]="s.bold" [class.italico]="s.italic" [class.riscado]="s.strike" [class.marca]="s.mark" [class.sutil]="s.subtle">{{ s.text }}</span>} @else if (l.create) {<span class="elo quebrado" [class.negrito]="s.bold" [class.italico]="s.italic" [class.riscado]="s.strike" [class.marca]="s.mark" [class.sutil]="s.subtle" role="button" tabindex="0" [attr.aria-label]="'Criar a anotação ' + title" [title]="'Ainda não tem uma anotação ' + title + '. Toque para criar.'" (click)="make($event, title)" (keydown.enter)="make($event, title)" (keydown.space)="make($event, title)">{{ s.text }}</span>} @else {<span class="elo quebrado" [class.negrito]="s.bold" [class.italico]="s.italic" [class.riscado]="s.strike" [class.marca]="s.mark" [class.sutil]="s.subtle" title="Essa anotação não existe ou não está à mostra">{{ s.text }}</span>}}</ng-template>
  `,
  imports: [NgTemplateOutlet, NoteWidget, ZoomKnob, IconModule, BarOnRuling, CodePaper],
  styleUrl: './rich-text-codigo.scss',
  styles: `
    @use 'formatado';

    :host {
      display: block;
    }
    :host(.formatado) {
      white-space: normal;
    }
    @include formatado.linha;
    /* cada linha de texto é uma camada própria (o marcador da lista se pendura nela) */
    .linha:where(:not(.titulo, .divisoria, .cartao-topo)) {
      position: relative;
    }
    /* O título também é uma camada própria, como toda linha (a divisória já é, pela máscara), só que sem
       descer. Era a única linha pintada direto na caixa do texto, e era o que sumia na ficha girada do
       mural (num giro sim, noutro não): o parágrafo de cima e a tarefa de baixo, com camada, ficavam.
       Daqui não se reproduziu; essa era a única diferença do título para as linhas que não sumiam */
    .titulo {
      position: relative;
    }
    .corpo {
      position: relative;
    }
    @include formatado.pecas-na-linha;
    /* o parágrafo começa na margem: quem quer o recuo escreve os espaços (a linha os guarda) */
    @include formatado.enfases;
    :host-context(app-review-card[data-cor='amarelo']) .marca:not(.cartao *),
    :host-context(.verso.cartolina[data-cor='amarelo']) .marca:not(.cartao *) {
      --marca-cor: rgb(246 115 194 / 0.45);
    }
    :host-context(app-review-card[data-cor$='-escuro']) .marca:not(.cartao *),
    :host-context(.verso.cartolina[data-cor$='-escuro']) .marca:not(.cartao *),
    :host-context(app-review-card[data-cor='preto']) .marca:not(.cartao *),
    :host-context(.verso.cartolina[data-cor='preto']) .marca:not(.cartao *) {
      --marca-cor: rgb(240 188 49 / 0.32);
    }
    /* o spoiler: a tarja de caneta preta da altura das letras (como a do marca-texto, só que cobrindo
       tudo), cada linha com a sua; o texto embaixo fica transparente, com as marcas dele. Numa
       cartolina escura, a tarja é de corretivo claro */
    .spoiler {
      --tarja: #151515;
      background: linear-gradient(var(--tarja), var(--tarja)) no-repeat 0 56% / 100% 1.08em;
      -webkit-box-decoration-break: clone;
      box-decoration-break: clone;
      padding: 0 0.12em;
      border-radius: 3px 2px 3px 2px;
      cursor: pointer;
      transition: color var(--t-ui, 160ms) var(--ease-ui, ease-out);
    }
    .spoiler:not(.revelado) {
      color: transparent;
      user-select: none;
    }
    /* os pedaços colados do mesmo spoiler (um negrito no meio) são uma tarja só, sem emenda */
    .spoiler:has(+ .spoiler) {
      padding-right: 0;
      border-top-right-radius: 0;
      border-bottom-right-radius: 0;
    }
    .spoiler + .spoiler {
      padding-left: 0;
      border-top-left-radius: 0;
      border-bottom-left-radius: 0;
    }
    /* o que vem dentro (negrito, marca-texto, link, código) também some embaixo da tarja */
    .spoiler:not(.revelado) .spoiler-texto * {
      color: transparent !important;
      background: none !important;
      box-shadow: none !important;
      text-decoration-color: transparent !important;
    }
    @media (hover: hover) {
      .spoiler:not(.revelado):hover {
        --tarja: #3a3a3a;
      }
    }
    .spoiler:focus-visible {
      outline: 2.5px solid var(--focus, #151515);
      outline-offset: 2px;
    }
    .spoiler.revelado {
      --tarja: rgb(21 21 21 / 0.09);
      cursor: auto;
    }
    /* (no card, o papel é claro em toda cartolina: a tarja, o link e o marca-texto ficam os de sempre) */
    :host-context(app-review-card[data-cor$='-escuro']) .spoiler:not(.cartao *),
    :host-context(.verso.cartolina[data-cor$='-escuro']) .spoiler:not(.cartao *),
    :host-context(app-review-card[data-cor='preto']) .spoiler:not(.cartao *),
    :host-context(.verso.cartolina[data-cor='preto']) .spoiler:not(.cartao *) {
      --tarja: #f1f1ec;
    }
    :host-context(app-review-card[data-cor$='-escuro']) .spoiler:not(.revelado, .cartao *):hover,
    :host-context(.verso.cartolina[data-cor$='-escuro']) .spoiler:not(.revelado, .cartao *):hover,
    :host-context(app-review-card[data-cor='preto']) .spoiler:not(.revelado, .cartao *):hover,
    :host-context(.verso.cartolina[data-cor='preto']) .spoiler:not(.revelado, .cartao *):hover {
      --tarja: #cfcfc8;
    }
    :host-context(app-review-card[data-cor$='-escuro']) .spoiler.revelado:not(.cartao *),
    :host-context(.verso.cartolina[data-cor$='-escuro']) .spoiler.revelado:not(.cartao *),
    :host-context(app-review-card[data-cor='preto']) .spoiler.revelado:not(.cartao *),
    :host-context(.verso.cartolina[data-cor='preto']) .spoiler.revelado:not(.cartao *) {
      --tarja: rgb(241 241 236 / 0.14);
    }
    @media (prefers-reduced-motion: reduce) {
      .spoiler {
        transition: none;
      }
    }
    /* (o código mora em rich-text-codigo.scss: o orçamento de 24 kB por folha de estilo) */

    @include formatado.titulos;

    @include formatado.citacao;

    @include formatado.sutil;

    @include formatado.divisoria;

    /* ===== A tabela, nos cinco jeitos (ver core/tables.ts e ui/_formatado.scss) ===== */
    .tabela-rolo {
      @include formatado.tabela-rolo;
    }
    /* a peça da tabela: do tamanho do papel (a estreita não ocupa a linha toda), no mínimo o do papel
       (min(100%, 16em)) e no máximo a linha, onde a larga rola; o broche de ampliar no canto de cima
       dela, metade para fora, como o do contador */
    .tabela-peca {
      display: flow-root;
      position: relative;
      width: fit-content;
      min-width: min(100%, 16em);
      max-width: 100%;
    }
    /* (mais para fora que o das outras peças: no toque, onde ele está sempre à mostra, o nome da última coluna fica
       bem embaixo do canto) */
    .tabela-peca > .ampliar {
      position: absolute;
      z-index: 3;
      top: calc(var(--tabela-ar, 0px) - 15px);
      right: -13px;
    }
    /* a Caneta, sem papel, sobe na folha creme (ui/piece-lift.ts): a tinta é a escura, mesmo vinda
       da cartolina escura, onde ela era clara */
    .tabela-peca.erguida-papel {
      --ink: #151515;
      --ink-2: rgb(21 21 21 / 0.78);
      color: var(--ink);
      border-radius: var(--raio-cartolina, 14px);
    }
    /* no alto, a peça é a folha, sem o ar que ela tem no meio do texto (o X vai no canto do papel) */
    .tabela-peca.erguida {
      --tabela-ar: 0px;
    }
    /* e a larga que não cabe nem do tamanho do texto rola de lado (a ficha do mural a corta) */
    .tabela-peca.erguida .tabela-rolo {
      overflow-x: auto;
    }
    /* a comprida e larga: a peça rola para os dois lados (as duas barras na beirada dela; a de lado
       no rolo ficaria no pé da tabela, depois de todas as fileiras) */
    .tabela-peca.erguida-estreita.erguida-rola .tabela-rolo {
      overflow: visible;
    }
    .tabela-papel {
      @include formatado.tabela-papel;
    }
    .tabela {
      @include formatado.tabela;
    }
    .tabela tr {
      @include formatado.tabela-fileira;
    }
    .tabela tr::before {
      @include formatado.tabela-fileira-pintura;
    }
    .tabela th,
    .tabela td {
      @include formatado.tabela-celula;
    }
    .tabela th {
      @include formatado.tabela-cabeca;
    }
    /* a coluna que ordena (só na leitura): a setinha logo depois do nome, no respiro da célula (fora da conta: com ela
       ou sem ela, a tabela tem a mesma largura no Visual e na cartolina). Com o mouse na tabela, aparece fraca em todos
       os nomes, e forte no que está embaixo dele; no toque fica sempre, fraca; a da coluna que ordena, sempre inteira */
    .ordenavel {
      cursor: pointer;
    }
    .ordena {
      position: absolute;
      display: inline-flex;
      align-items: center;
      height: var(--line, 1.5em);
      margin: 0 0 0 1px;
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      cursor: inherit;
      opacity: 0;
      transition: opacity 120ms;
    }
    @media (hover: none) {
      .ordena {
        opacity: 0.4;
      }
    }
    @media (hover: hover) {
      .tabela-peca:hover .ordena {
        opacity: 0.35;
      }
      .ordenavel:hover .ordena {
        opacity: 0.8;
      }
      .jeito-branca .ordenavel:hover {
        color: var(--t-tinta);
      }
    }
    .ordenavel[aria-sort] .ordena {
      opacity: 1;
    }
    .jeito-branca .ordenavel[aria-sort] {
      color: var(--t-tinta);
    }
    .ordena:focus-visible {
      outline: none;
      opacity: 1;
    }
    .ordenavel:has(.ordena:focus-visible) {
      outline: 2px solid var(--focus, currentColor);
      outline-offset: -3px;
      border-radius: #{formatado.$tabela-canto-dentro};
    }
    @media (prefers-reduced-motion: reduce) {
      .ordena {
        transition: none;
      }
    }
    /* A tabela que enche a caixa (\`encher\`, a peça do Quadro livre): o papel ocupa a caixa inteira, as linhas
       quebram na largura dela e as fileiras se esticam até a altura dela; a larga rola de lado. Com \`medindo\`,
       por um instante, nada estica: quem usa lê a altura que o conteúdo pede (a caixa nunca fica menor) */
    :host(.encher) {
      display: flex;
      flex-direction: column;
    }
    :host(.encher) .tabela-peca,
    :host(.encher) .tabela-rolo,
    :host(.encher) .tabela-papel {
      display: flex;
      flex-direction: column;
      flex: 1 0 auto;
      width: auto;
      min-width: 0;
      max-width: none;
    }
    /* nada rola dentro da peça (a barra brigaria com o arrasto dela): a célula estreita quebra a palavra */
    :host(.encher) .tabela-rolo {
      overflow: visible;
    }
    :host(.encher) .tabela {
      flex: 1 0 auto;
    }
    /* esticada, a fileira tem o texto no meio dela (no alto, a sobra embaixo parecia um buraco) */
    :host(.encher) .tabela th,
    :host(.encher) .tabela td {
      min-width: 0;
      overflow-wrap: anywhere;
      vertical-align: middle;
    }
    :host(.encher.medindo) {
      height: auto;
    }
    :host(.encher.medindo) .tabela-peca,
    :host(.encher.medindo) .tabela-rolo,
    :host(.encher.medindo) .tabela-papel,
    :host(.encher.medindo) .tabela {
      flex-grow: 0;
    }

    /* --- Branca: a folha lisa, um fio fino entre as fileiras e outro, mais forte, embaixo do cabeçalho --- */
    .jeito-branca {
      @include formatado.branca-tintas;
    }
    .jeito-listrada {
      @include formatado.listrada-tintas;
    }
    .jeito-branca .tabela-papel,
    .jeito-listrada .tabela-papel,
    .jeito-quadriculada .tabela-papel {
      @include formatado.tabela-folha;
    }
    .jeito-branca .tabela,
    .jeito-listrada .tabela {
      @include formatado.branca-listrada-tabela;
    }
    .jeito-branca tr:not(:last-child)::before {
      @include formatado.tabela-fio;
    }
    .jeito-branca thead tr::before {
      @include formatado.tabela-fio(var(--t-fio-cabeca));
    }

    /* --- Listrada: o cabeçalho numa faixa da cor da cartolina, as fileiras uma sim, uma não numa faixa de papel --- */
    .jeito-listrada tbody tr:nth-child(even)::before {
      @include formatado.listrada-faixa;
    }
    .jeito-listrada thead tr::before {
      @include formatado.listrada-faixa(var(--t-cabeca));
    }
    /* dentro de um card, a faixa é da cor dele, e não a da cartolina */
    .cartao .jeito-listrada {
      @include formatado.listrada-no-card;
    }

    /* --- Quadriculada: a folha do caderno de quadrinhos, o cabeçalho passado com marca-texto --- */
    .jeito-quadriculada {
      @include formatado.quadriculada-tintas;
    }
    .jeito-quadriculada .tabela-papel {
      @include formatado.quadriculada-papel;
    }
    .jeito-quadriculada .tabela::before {
      @include formatado.quadriculada-contorno;
    }
    .jeito-quadriculada tbody tr:not(:last-child)::before,
    .jeito-quadriculada thead tr::before {
      @include formatado.tabela-fio(var(--t-grade));
    }
    .jeito-quadriculada :is(th, td):not(:last-child) {
      @include formatado.quadriculada-coluna;
    }
    /* o marca-texto passado só no que está escrito (como o ==marca-texto== do texto) */
    .jeito-quadriculada .th-texto {
      @include formatado.quadriculada-cabeca-texto;
    }

    /* --- Caneta: riscada direto na cartolina, na tinta dela, sem papel --- */
    .jeito-caneta {
      @include formatado.caneta-tintas;
    }
    .jeito-caneta .tabela-papel {
      @include formatado.caneta-papel;
    }
    .jeito-caneta tbody tr:not(:last-child)::before {
      @include formatado.tabela-fio;
    }
    .jeito-caneta thead tr::before {
      @include formatado.caneta-cabeca-pintura;
    }
    .jeito-caneta :is(th, td):not(:last-child) {
      @include formatado.caneta-coluna;
    }

    /* --- Recibo: a bobina do cupom, picotada em cima e embaixo, com o tracejado da impressora --- */
    .jeito-recibo {
      @include formatado.recibo-tintas;
      @include formatado.recibo-rolo;
    }
    .jeito-recibo .tabela-papel {
      @include formatado.recibo-papel;
    }
    .jeito-recibo .tabela {
      @include formatado.recibo-tabela;
    }
    .jeito-recibo th {
      @include formatado.recibo-cabeca;
    }
    .jeito-recibo :is(thead tr, tbody tr:last-child)::before {
      @include formatado.recibo-tracejado;
    }

    @include formatado.seta-url;
    @include formatado.marca-lembrete;

    /* ===== O card: papel sobre papel (ver ui/_formatado.scss). A folha da cor do jeito com o título na faixa de
       cima (duas linhas da pauta); o que tem dentro numa folha clara colada por cima, com a moldura da cor em volta
       (mais uma linha). Fechado, só a faixa ===== */
    .cartao {
      @include formatado.cartao-folha;
      position: relative;
      margin: 0;
      padding: 0 formatado.$cartao-moldura formatado.$cartao-moldura;
    }
    details.cartao:not([open]),
    .cartao:not(:has(> .cartao-corpo)) {
      padding-bottom: 0;
    }
    /* sem a faixa (o Vazio sem título): a moldura em cima também, descontada da folga do texto */
    .cartao:not(:has(> .cartao-topo)) {
      padding-top: formatado.$cartao-moldura;
    }
    .cartao-topo {
      @include formatado.cartao-topo;
      /* a linha do título tem a altura de uma linha mesmo sem letras (o Vazio sem título que fecha, só com a
         setinha): a folga vem por fora dela, e a faixa fica sempre com duas linhas da pauta */
      box-sizing: content-box;
      /* (a folha lisa diz as folgas dela: --cartao-topo-*, ui/_formatado.scss) */
      padding: var(--cartao-topo-cima, calc(var(--line, 1.5em) * #{formatado.$cartao-topo-cima}))
        var(--cartao-topo-lado, calc(#{formatado.$cartao-lado} - #{formatado.$cartao-moldura}))
        var(--cartao-topo-baixo, calc(var(--line, 1.5em) * #{formatado.$cartao-topo-baixo}));
    }
    .cartao-corpo {
      @include formatado.cartao-miolo;
      padding: var(--cartao-miolo-cima, calc(var(--line, 1.5em) * #{formatado.$cartao-miolo-cima}))
        var(--cartao-miolo-lado, calc(#{formatado.$cartao-lado} - #{formatado.$cartao-moldura}))
        var(--cartao-miolo-baixo, #{formatado.cartao-miolo-baixo(var(--line, 1.5em))});
    }
    /* e o texto no meio da folha clara: a mesma folga em cima e embaixo dele */
    .cartao:not(:has(> .cartao-topo)) > .cartao-corpo {
      padding-top: formatado.cartao-sem-topo-folga(var(--line, 1.5em));
      padding-bottom: formatado.cartao-sem-topo-folga(var(--line, 1.5em));
    }
    /* o que vem logo depois de um card (não outro card, nem um título, que tem o ar dele): o respiro que quem usa
       pedir (a folha lisa) */
    :where(.cartao + :not(.cartao, .titulo, .divisoria)) {
      margin-top: var(--cartao-depois, 0px);
    }
    /* cards em sequência continuam independentes, com um respiro curto entre eles (sem virar um bloco só) */
    .cartao:not(.fala) + .cartao:not(.fala) {
      margin-top: var(--cartao-entre, 0.35rem);
    }
    .cartao-titulo {
      @include formatado.cartao-titulo;
    }
    .cartao-icone {
      @include formatado.cartao-icone;
    }
    /* o desenho na unidade da folha (o <svg> é do Lucide, sem o atributo deste molde) */
    .cartao-icone ::ng-deep svg {
      @include formatado.cartao-icone-desenho;
    }
    /* a setinha presa na beirada da direita, onde quer que o título acabe */
    .cartao-seta {
      @include formatado.cartao-seta;
      margin-left: auto;
    }
    .cartao-seta ::ng-deep svg {
      @include formatado.cartao-seta-desenho;
    }
    /* o que fecha: o título é o botão (sem o triângulo do navegador), a setinha vira com ele fechado */
    summary.cartao-topo {
      list-style: none;
      cursor: pointer;
    }
    summary.cartao-topo::-webkit-details-marker {
      display: none;
    }
    .cartao:not([open]) > summary .cartao-seta {
      rotate: -90deg;
    }
    summary.cartao-topo:focus-visible {
      outline: 2.5px solid var(--c-tinta);
      outline-offset: -3px;
      border-radius: 8px;
    }
    @media (hover: hover) {
      summary.cartao-topo:hover .cartao-seta {
        opacity: 1;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .cartao-seta {
        transition: none;
      }
    }

    /* ===== A Fala (core/callouts.ts; PLANO-LEITURA-FINAL.md, a ★ Final do dono): um balão sem sombra, do tamanho
       do que diz (até a beirada da direita), começando junto do texto, com o canto de cima da esquerda fechado
       (o bico) e o nome de quem fala pequeno em cima dele, na tinta do papel dele. Não se une aos cards vizinhos.
       As distâncias são da folha (ui/_formatado.scss: na pauta, linhas inteiras; sem ela, as do laboratório) ===== */
    .cartao.fala {
      width: fit-content;
      max-width: 100%;
      box-sizing: border-box;
      border-radius: 4px 16px 16px 16px;
      box-shadow: none;
      /* o ar de cima é o lugar do nome */
      margin-top: var(--fala-ar, 1.9rem);
    }
    .cartao.fala > .cartao-corpo {
      border-radius: 4px 12px 12px 12px;
      box-shadow: none;
    }
    .cartao.fala > .cartao-topo {
      padding-top: var(--fala-topo-cima, 0.45rem);
      padding-bottom: var(--fala-topo-baixo, 0.5rem);
      /* o texto da fala mais para dentro que o título de um card (sem desenho na frente, ele ficaria no canto) */
      padding-inline: var(--fala-topo-lado, 0.85rem);
    }
    .fala .cartao-titulo {
      flex: 0 1 auto;
      min-width: 0;
      font-size: 1em;
      font-weight: 500;
    }
    .fala .cartao-seta {
      margin-left: 0.35em;
      opacity: 0.42;
    }
    @media (hover: hover) {
      .fala > summary.cartao-topo:hover .cartao-seta {
        opacity: 0.8;
      }
    }
    /* a mesma pessoa de novo (ou o balão sem nome): perto do de cima. Na pauta, o vão sai de dentro do balão, que
       continua com as duas linhas dele */
    .cartao.fala.mesma {
      margin-top: var(--fala-ar-mesma, 0.3rem);
    }
    .cartao.fala.mesma > .cartao-topo {
      padding-top: calc(var(--fala-topo-cima, 0.45rem) - var(--fala-encosta, 0px));
    }
    /* a primeira da conversa (depois de um título ou da divisória), e a que vem depois de um card que não é fala */
    .cartao.fala.fala-1 {
      margin-top: var(--fala-ar-1, 1.7rem);
    }
    .divisoria + .cartao.fala.fala-1 {
      margin-top: var(--fala-ar-divisoria, var(--fala-ar-1, 1.7rem));
    }
    .cartao:not(.fala) + .cartao.fala {
      margin-top: var(--fala-ar-card, 2.1rem);
    }
    .cartao.fala + .cartao:not(.fala) {
      margin-top: var(--fala-depois, 1.1rem);
    }
    .fala-quem {
      position: absolute;
      left: var(--fala-quem-lado, 0.45rem);
      bottom: calc(100% + var(--fala-quem-vao, 0.22rem));
      /* passa por cima da largura do balão curto ("うん" embaixo de "ケンタくん"); o teto só segura um nome
         comprido no celular */
      max-width: min(22rem, calc(100vw - 3rem));
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font: 800 0.74rem/1.25 var(--f-label);
      letter-spacing: 0.06em;
      color: var(--c-tinta);
    }
    /* nas escuras: o nome fica na cartolina, fora do balão, então vai na tinta clara dela */
    :host-context(app-review-card[data-cor$='-escuro']) .fala-quem:not(.cartao-corpo *),
    :host-context(.verso.cartolina[data-cor$='-escuro']) .fala-quem:not(.cartao-corpo *),
    :host-context(app-review-card[data-cor='preto']) .fala-quem:not(.cartao-corpo *),
    :host-context(.verso.cartolina[data-cor='preto']) .fala-quem:not(.cartao-corpo *) {
      color: rgb(243 236 224 / 0.86);
    }

    .lista {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    /* pendurada (a ★ Final; quem usa diz, com --lista-pendura: 1, a leitura maximizada, onde a folha tem margem):
       a lista de fora recua o lugar do marcador dela, e o texto do item fica na beirada do texto, embaixo do título */
    :host > .lista {
      margin-left: calc(var(--lista-pendura, 0) * #{formatado.$item-lugar} * -1);
    }
    :host > .lista.numerada {
      margin-left: calc(var(--lista-pendura, 0) * (1.7em + var(--pre-n, 0) * 0.33em) * -1);
    }
    /* (o widget colado no texto não pendura as listas nem aumenta os títulos: quem diz é ele, ver ui/note-widget.ts) */
    /* o que vem embaixo do item: no alinhamento do texto dele; o respiro antes do próximo item só
       quando quem usa pede (o PDF): aqui, a linha em branco só aparece se foi escrita */
    .corpo {
      white-space: normal;
    }
    .tarefas .corpo {
      padding-left: formatado.$item-lugar;
    }
    .lista > li:has(> .corpo):not(:last-child) {
      @include formatado.respiro-do-corpo;
    }
    /* o respiro entre uma tarefa e a seguinte: quem usa diz quanto (a ficha do mural, onde não há
       pauta para seguir); sem dizer, nenhum, e cada tarefa fica na linha dela */
    .tarefas > li + li {
      margin-top: var(--tarefa-respiro, 0);
    }
    /* e entre dois itens das outras listas (a folha lisa: um fio de ar, como na Final) */
    .lista:not(.tarefas) > li + li {
      margin-top: var(--item-respiro, 0);
    }
    /* e o mesmo ar entre uma linha de texto e a lista que vem antes ou depois dela */
    .linha.paragrafo:not(:empty) + .lista:not(.tarefas),
    .lista:not(.tarefas) + .linha.paragrafo:not(:empty) {
      margin-top: var(--item-respiro, 0);
    }
    /* a tarefa feita risca o que vem embaixo dela: o texto a lápis, como o dela, e a foto ou o vídeo
       com o risco de caneta (ver ui/glued-media.ts, --riscado) */
    .feita > .corpo {
      @include formatado.corpo-feito;
    }
    .feita > .corpo :is(.linha, th, td, .codigo) {
      @include formatado.corpo-feito-risco;
    }
    /* o item fica pendurado: a segunda linha começa onde o texto começa, não embaixo do marcador */
    .lista > li {
      position: relative;
      padding-left: formatado.$item-lugar;
    }
    /* só na lista comum: a numerada tem o número no lugar, e a de tarefas, a caixinha */
    .lista:not(.tarefas, .numerada) > li::before {
      @include formatado.marcador-ponto;
    }
    /* o número do pai na frente ("1.1.") pede mais lugar: um terço de em por sinal dele */
    .numerada > li {
      counter-increment: item;
      @include formatado.numero-lugar;
    }
    .numerada > li::before {
      content: attr(data-pre) counter(item) '.';
      @include formatado.marcador-numero;
    }
    .tarefas > li {
      padding-left: 0;
    }
    .tarefas label {
      display: grid;
      grid-template-columns: formatado.$item-lugar minmax(0, 1fr);
      align-items: start;
    }
    /* a caixinha desenhada a caneta, sentada na linha da pauta; quem usa pode subi-la (--caixa-sobe), para
       ela ficar no meio das letras quando o texto desce na linha (a leitura) */
    .tarefas input,
    .tarefas .caixa {
      @include formatado.caixa;
    }
    .tarefas input:focus-visible {
      /* na cor da tinta: o amarelo sumia na cartolina amarela */
      outline: 3px solid currentColor;
      outline-offset: 2px;
    }
    /* feita: o tique vermelho de caneta por cima da caixinha, e o texto riscado a lápis */
    .tarefas input:checked,
    .tarefas .caixa.marcada {
      @include formatado.caixa-marcada;
    }
    /* as feitas escondidas: o tique vermelho solto (sem caixinha, que ali não há o que marcar) e a
       conta a lápis, miúda e apagada, para não parecer mais uma tarefa */
    .resumo-btn {
      display: grid;
      width: fit-content;
      max-width: 100%;
      grid-template-columns: 1.35em minmax(0, 1fr);
      align-items: start;
      margin: 0;
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      text-align: start;
      cursor: pointer;
    }
    /* é um botão: com o mouse em cima, a conta escurece e ganha o risco pontilhado do lápis */
    .resumo-btn:hover .resumo-nome {
      opacity: 0.9;
      text-decoration: underline dotted 1.5px;
      text-underline-offset: 3px;
    }
    .resumo-btn:focus-visible {
      outline: 3px solid currentColor;
      outline-offset: 2px;
      border-radius: 2px;
    }
    .resumo .tique {
      width: 0.86em;
      height: 0.86em;
      margin: calc((var(--line, 1.5em) - 0.86em) / 2 + 0.06em - var(--caixa-sobe, 0px)) 0 0;
      rotate: -3deg;
      background:
        no-repeat center / 120% 120%
        url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'%3E%3Cpath d='M3 10.5 8 15.5 18 2' fill='none' stroke='%23c4302b' stroke-width='3.2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
    }
    .resumo-nome {
      font-size: 0.86em;
      font-style: italic;
      opacity: 0.68;
    }
    .feita .tarefa {
      @include formatado.tarefa-feita;
    }
    @include formatado.elo;
    /* nas escuras: o marca-texto azul-céu, mais fraco (o tracejado já é da tinta clara do texto) */
    :host-context(app-review-card[data-cor$='-escuro']) .elo:not(.cartao *),
    :host-context(.verso.cartolina[data-cor$='-escuro']) .elo:not(.cartao *),
    :host-context(app-review-card[data-cor='preto']) .elo:not(.cartao *),
    :host-context(.verso.cartolina[data-cor='preto']) .elo:not(.cartao *) {
      --elo-marca: rgb(143 211 255 / 0.26);
    }
    :host-context(.cartolina[data-cor$='-escuro']) .feita .tarefa:not(.cartao *),
    :host-context(.cartolina[data-cor='preto']) .feita .tarefa:not(.cartao *),
    :host-context(.cartolina[data-cor$='-escuro']) .feita > .corpo .linha:not(.cartao *),
    :host-context(.cartolina[data-cor='preto']) .feita > .corpo .linha:not(.cartao *) {
      text-decoration-color: rgb(243 236 224 / 0.5);
    }
  `,
})
export class RichText {
  readonly text = input.required<string>();
  /** As tarefas podem ser marcadas aqui (a ficha é sua); senão, a caixinha só mostra. */
  readonly checkable = input(false);
  /** Marcou ou desmarcou a tarefa da linha dada. */
  readonly toggled = output<number>();
  /** Os links para outras anotações; null, os colchetes ficam no texto (as resenhas). */
  readonly links = input<NoteLinks | null>(null);

  /**
   * As tarefas feitas viram uma conta no fim de cada sequência (as anotações, no mural e na leitura).
   * Só as que estavam feitas quando a ficha apareceu: a que você marca agora continua à vista até a
   * página recarregar ou o texto mudar de verdade (não só as marcas).
   */
  readonly fold = input(false);
  /**
   * De quem é o texto (o id da anotação): as feitas que a pessoa abriu tocando na conta ficam abertas
   * em todo lugar onde ela aparece, até a página recarregar (ver core/shown-done.ts). Sem ele, só aqui.
   */
  readonly foldKey = input<string | null>(null);
  /**
   * Cada linha desenhada leva o número da linha do texto de onde saiu (`data-l`): a prévia do editor
   * acha nelas o trecho onde está o cursor (ver ReviewEditor.followCaret). Só lá.
   */
  readonly anchors = input(false);
  /**
   * O código na linha copia com um clique (PLANO-CODIGO-COMPACTO.md, D6): a fita vira um botão. O padrão vem
   * de quem está em volta (`CODE_COPY`): a ficha do mural e as peças do quadro livre dizem não, e vale também
   * para o texto dos widgets dentro delas (o Nota).
   */
  readonly codeCopy = input(inject(CODE_COPY, { optional: true }) ?? true);

  /**
   * De quem são as tabelas que se ordenam (o id da ficha aberta na leitura): tocar no nome de uma coluna ordena as
   * fileiras por ela (core/table-sort.ts), de novo inverte, e a terceira vez volta à ordem escrita. Só o jeito de ver:
   * nada muda no texto nem fica guardado, e fechar a leitura esquece. Sem ele (a cartolina, a prévia, o PDF), não.
   */
  readonly sortable = input<string | null>(null);
  private readonly sorts = signal<ReadonlyMap<string, TableSort>>(new Map());
  private readonly injector = inject(Injector);
  protected readonly SortIcon = ICON.maiorOuMenor;
  protected readonly AscIcon = ICON.acima;
  protected readonly DescIcon = ICON.abaixo;

  /** (com uma fileira só, não há o que ordenar) */
  protected canSort(b: TableBlock): boolean {
    return this.sortable() !== null && b.rows.length > 1;
  }

  /** A tabela, mesmo com o texto lido de novo (marcar uma tarefa refaz os blocos): a linha e o cabeçalho dela. */
  private sortKey(b: TableBlock): string {
    return [this.sortable(), blockLine(b), ...b.head.map(cellText)].join('|');
  }

  protected sortOf(b: TableBlock): TableSort | null {
    if (!this.canSort(b) || !this.sorts().size) return null;
    const sort = this.sorts().get(this.sortKey(b));
    return sort && sort.col < b.head.length ? sort : null;
  }

  // as fileiras na ordem da vista e o que cada coluna é (refeitos quando a ordem da tabela muda)
  private readonly rowsCache = new WeakMap<TableBlock, { by: string; rows: { i: number; cells: Span[][] }[] }>();
  private readonly kindsCache = new WeakMap<TableBlock, ColumnKind[]>();

  /** As fileiras da tabela na ordem da vista, cada uma com o lugar dela no texto. */
  protected rowsOf(b: TableBlock): { i: number; cells: Span[][] }[] {
    const sort = this.sortOf(b);
    const by = sort ? `${sort.col} ${sort.dir}` : '';
    const hit = this.rowsCache.get(b);
    if (hit?.by === by) return hit.rows;
    const order = sort ? columnOrder(b.rows.map((r) => cellText(r[sort.col] ?? [])), sort.dir) : b.rows.map((_, i) => i);
    const rows = order.map((i) => ({ i, cells: b.rows[i] }));
    this.rowsCache.set(b, { by, rows });
    return rows;
  }

  /** O que o próximo toque no nome da coluna faz. */
  private nextSort(b: TableBlock, col: number): SortDir | null {
    const now = this.sortOf(b);
    return now?.col !== col ? 'asc' : now.dir === 'asc' ? 'desc' : null;
  }

  protected sortHint(b: TableBlock, col: number): string {
    const next = this.nextSort(b, col);
    if (!next) return 'Voltar à ordem em que a tabela foi escrita';
    let kinds = this.kindsCache.get(b);
    if (!kinds) this.kindsCache.set(b, (kinds = b.head.map((_, i) => columnKind(b.rows.map((r) => cellText(r[i] ?? []))))));
    const name = cellText(b.head[col]).trim();
    return `Ordenar por ${name || `coluna ${col + 1}`}, ${SORT_WORDS[kinds[col]][next]}`;
  }

  /** O segundo aperto de um clique duplo selecionaria a palavra, e o clique dele não ordenaria (ver `sortBy`). */
  protected sortPress(e: MouseEvent, b: TableBlock): void {
    if (e.detail > 1 && this.canSort(b)) e.preventDefault();
  }

  protected sortBy(e: Event, b: TableBlock, col: number): void {
    if (!this.canSort(b)) return;
    // o que age sozinho dentro do nome (um link, um código, um spoiler) faz só o dele, e quem arrastou para
    // selecionar o nome continua selecionando
    const own = (e.target as Element).closest('a, button, summary, .cod, .spoiler, .elo');
    if (own && !own.classList.contains('ordena')) return;
    const th = e.currentTarget as HTMLElement;
    const picked = getSelection();
    if (picked && !picked.isCollapsed && picked.containsNode(th, true)) return;
    const dir = this.nextSort(b, col);
    const rows = [...(th.closest('table')?.tBodies[0]?.rows ?? [])];
    const was = rows.map((r) => r.offsetTop);
    this.sorts.update((m) => {
      const next = new Map(m);
      if (dir) next.set(this.sortKey(b), { col, dir });
      else next.delete(this.sortKey(b));
      return next;
    });
    if (rows.length > GLIDE_ROWS || reducedMotion() || typeof th.animate !== 'function') return;
    // cada fileira desliza de onde estava até o lugar novo dela
    afterNextRender(
      () => {
        rows.forEach((r, i) => {
          const dy = was[i] - r.offsetTop;
          if (dy) r.animate([{ translate: `0 ${dy}px` }, { translate: '0 0' }], { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
        });
      },
      { injector: this.injector },
    );
  }

  /** O número da linha do texto da `i`-ésima linha do bloco (só com `anchors`). */
  protected at(b: Block, i = 0): number | null {
    if (!this.anchors()) return null;
    const start = blockLine(b);
    return start === null ? null : start + i;
  }

  /** A tabela no meio da tela (o broche de ampliar dela): feito só quando uma sobe, não em todo texto. */
  private lift: PieceLift | null = null;
  private readonly destroyRef = inject(DestroyRef);
  private readonly settings = inject(Settings);
  private readonly toasts = inject(Toasts);
  /** O lado do texto, com duas coisas abertas lado a lado (ui/room.ts): a tabela ampliada fica nele. */
  private readonly rooms = inject(ROOM, { optional: true });

  /**
   * Copiar o código na linha (só as letras) e dizer no bilhete. Quem arrastou para selecionar um pedaço dele
   * continua selecionando: o clique que termina uma seleção não copia.
   */
  protected copyInline(e: Event, text: string): void {
    if (!this.codeCopy()) return;
    if (e.type === 'click' && getSelection()?.isCollapsed === false) return;
    // a tecla segurada não copia de novo a cada repetição, e a tecla com Ctrl, Alt ou ⌘ é de outro atalho
    if (e instanceof KeyboardEvent && (e.repeat || e.ctrlKey || e.altKey || e.metaKey)) return;
    e.preventDefault();
    e.stopPropagation();
    void this.toasts.copy(text, 'Código copiado', 'O navegador não deixou copiar o código');
  }
  protected liftTable(peca: HTMLElement): void {
    if (!this.lift) {
      const lift = (this.lift = new PieceLift(this.rooms));
      this.destroyRef.onDestroy(() => lift.close(true));
    }
    // sobe com a largura do que ela desenha, também a parte que rola: o papel (ele começa no canto
    // da peça). A do layout: na ficha do mural, a caixa na tela vem torta e maior (o giro e o hover)
    const drawn = peca.querySelector<HTMLElement>('.tabela-papel');
    // a rolagem de lado de quando ela subiu volta quando ela desce (no alto, ela cabe e volta ao começo)
    const rolo = peca.querySelector<HTMLElement>('.tabela-rolo');
    const left = rolo?.scrollLeft ?? 0;
    this.lift.toggle(peca, { width: drawn ? layoutWidth(drawn) : undefined, closed: () => rolo?.scrollTo({ left }) });
  }
  protected readonly ChevronIcon = ICON.abrir;
  protected readonly CopyIcon = ICON.copiar;

  /** O nome da linguagem do bloco ("JavaScript", ou a palavra escrita); "" sem nenhuma. */
  protected codeName(b: Block): string {
    return b.kind === 'code' && b.lang ? codeLangName(b.lang) : '';
  }

  /** O tema do bloco: o escrito nele ou o padrão dos Ajustes; o Papel, o de sempre, não leva marca. */
  protected codeTheme(b: Block): string | null {
    const tema = (b.kind === 'code' && b.lang ? codeThemeOf(b.lang) : null) ?? this.settings.notesConfig().codeTheme;
    return tema === 'papel' ? null : tema;
  }

  // os pedaços coloridos de cada bloco (refeitos quando o colorir chega: a versão dele vai junto)
  private readonly codeCache = new WeakMap<Block, { v: number; t: CodeToken[] }>();
  /** O texto do bloco em pedaços com a tinta de cada um (sem linguagem, ou com o colorir chegando: um pedaço só). */
  protected codeTokens(b: Block): CodeToken[] {
    if (b.kind !== 'code') return [];
    const v = codeHighlightReady();
    const hit = this.codeCache.get(b);
    if (hit && hit.v === v) return hit.t;
    const t = codeTokens(b.text, b.lang ? codeRanges(b.text, b.lang) : null);
    this.codeCache.set(b, { v, t });
    return t;
  }

  /** Copiar o bloco (só as letras, sem as crases nem a linguagem): o botão diz "Copiado" por um instante. */
  protected async copyCode(e: Event, text: string): Promise<void> {
    e.preventDefault();
    e.stopPropagation();
    const btn = e.currentTarget as HTMLElement;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      btn.setAttribute('aria-label', 'O navegador não deixou copiar');
      this.toasts.show('O navegador não deixou copiar o código');
      return;
    }
    btn.classList.add('copiado');
    btn.setAttribute('aria-label', 'Código copiado');
    // (cada botão com a sua volta: copiar outro bloco logo depois não deixa este preso no "Copiado")
    clearTimeout(this.copiedTimers.get(btn));
    this.copiedTimers.set(
      btn,
      setTimeout(() => {
        btn.classList.remove('copiado');
        btn.setAttribute('aria-label', 'Copiar o código');
      }, 1600),
    );
  }
  private readonly copiedTimers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();
  protected cardPaper(type: string, color: string): string {
    return calloutPaper(type, color);
  }
  protected cardIcon(type: string): LucideIconData | null {
    return calloutIcon(type);
  }
  protected cardName(type: string): string {
    return calloutFallbackTitle(type);
  }
  /**
   * A Fala (o jeito `fala`, core/callouts.ts): quem fala (o título até os dois-pontos), o que disse (o resto do título,
   * com as marcas) e se é a mesma pessoa da fala logo acima (o nome não se repete) ou a primeira de uma conversa.
   * Guardada por bloco e pela lista em que ele está (a mesma fala numa lista com as tarefas feitas recolhidas tem
   * outro bloco antes dela): o mesmo texto não se divide de novo a cada desenho.
   */
  protected fala(b: Block, i: number, bs: unknown): Fala | null {
    if (b.kind !== 'callout' || calloutLook(b.type) !== 'fala') return null;
    const lista = this.asBlocks(bs);
    const feita = this.falas.get(b);
    if (feita?.de === lista) return feita.f;
    const corte = falaSplit(b.title.map((s) => s.text).join(''));
    // a linha em branco entre duas falas não acaba a conversa (é o jeito de separar os cards, como no Obsidian)
    let j = i - 1;
    while (j >= 0 && linhaEmBranco(lista[j])) j--;
    const antes = j >= 0 ? this.fala(lista[j], j, bs) : null;
    const quem = corte?.quem ?? '';
    // sem nome, o balão também fica perto do de cima (não há nome para pôr em cima dele)
    const f: Fala = { quem, titulo: corte ? spansFrom(b.title, corte.fim) : b.title, ...falaNaConversa(quem, antes ? antes.quem : null) };
    this.falas.set(b, { de: lista, f });
    return f;
  }
  private readonly falas = new WeakMap<Block, { de: readonly Block[]; f: Fala }>();

  /** O card sempre aberto tem linha de cima: com título escrito ou com o nome do jeito (sem ela, o Vazio é só o papel, e a âncora da linha fica nele). */
  protected cardHasTop(b: Block): boolean {
    return b.kind === 'callout' && (b.title.length > 0 || !!calloutFallbackTitle(b.type));
  }
  /** O nome do card para o leitor de tela: o título escrito (sem as marcas), ou o nome do jeito; o Vazio sem título, nenhum. */
  protected cardTitle(b: Block): string {
    if (b.kind !== 'callout') return '';
    return b.title.map((s) => s.text).join('').trim() || calloutFallbackTitle(b.type);
  }

  /** O que o leitor de tela diz no broche: "Ampliar a tabela: Jogo, Horas, Nota". */
  protected tableLabel(b: Block): string {
    if (b.kind !== 'table') return 'Ampliar a tabela';
    const head = b.head.map((c) => c.map((s) => s.text).join('').trim()).filter(Boolean).join(', ');
    return 'Ampliar a tabela' + (head ? ': ' + (head.length > 60 ? head.slice(0, 59).trimEnd() + '…' : head) : '');
  }

  // lê uma vez só: `formatted` e `blocks` compartilham o mesmo resultado de `parseRich`
  private readonly parsed = computed(() => parseRich(this.text()));
  protected readonly formatted = computed(() => blocksHaveFormatting(this.parsed(), this.text()));
  private readonly jpFont = effect(() => loadZenMaruGothicIfNeeded(this.text()));
  // contadas como no texto formatado (o "\r" sozinho também quebra a linha, ver core/rich-text.ts)
  protected readonly plainLines = computed(() => linesOf(this.text()));
  private readonly doneThen = linkedSignal({ source: this.text, computation: snapshotDone });
  protected readonly blocks = computed(() => {
    const blocks = this.parsed();
    // lido sempre, mesmo sem recolher: o retrato precisa ver cada marca (a desmarcada sai dele)
    const hide = this.doneThen().lines;
    return this.fold() ? foldDone(blocks, hide, this.shown()) : blocks;
  });

  /** O molde dos blocos recebe a lista sem tipo (é o mesmo para o texto e para o corpo de um item). */
  protected asBlocks(bs: unknown): readonly Block[] {
    return bs as readonly Block[];
  }

  private readonly shownDone = inject(ShownDone);
  /** Só aqui, sem `foldKey`. */
  private readonly shownHere = signal<ReadonlySet<number>>(new Set());
  private readonly shown = computed(() => {
    const key = this.foldKey();
    return key ? this.shownDone.of(key) : this.shownHere();
  });

  /**
   * Tira a tarja do spoiler tocado (e dos pedaços colados a ele do mesmo spoiler, como um negrito no
   * meio). O toque não chega à ficha (não abre a leitura); revelado, ele vira texto comum, fora da
   * ordem do Tab, mas com o foco onde estava.
   */
  protected reveal(e: Event): void {
    const el = e.currentTarget as HTMLElement;
    if (el.classList.contains('revelado')) return;
    e.preventDefault();
    e.stopPropagation();
    const group = [el];
    // entre dois pedaços seguidos, o Angular deixa só comentários
    const next = (n: Node | null, dir: 'previousSibling' | 'nextSibling'): HTMLElement | null => {
      while (n && n.nodeType === Node.COMMENT_NODE) n = n[dir];
      return n instanceof HTMLElement && n.classList.contains('spoiler') ? n : null;
    };
    for (let n = next(el.previousSibling, 'previousSibling'); n; n = next(n.previousSibling, 'previousSibling')) group.push(n);
    for (let n = next(el.nextSibling, 'nextSibling'); n; n = next(n.nextSibling, 'nextSibling')) group.push(n);
    for (const g of group) {
      g.classList.add('revelado');
      g.removeAttribute('role');
      g.removeAttribute('aria-label');
      g.removeAttribute('title');
      g.setAttribute('tabindex', '-1');
      g.querySelector('.spoiler-texto')?.removeAttribute('inert');
    }
  }

  /**
   * Tocou na caixinha: quem usa salva o texto com a tarefa marcada (ou desmarcada), e a caixinha mostra
   * o que o texto diz. Ela volta a como estava até o texto novo chegar: se nada for salvo (a nuvem
   * trocou o texto por baixo, a tarefa sumiu), ela não fica marcada sem estar.
   */
  protected tick(e: Event, it: { line: number; done?: boolean }): void {
    (e.target as HTMLInputElement).checked = !!it.done;
    this.toggled.emit(it.line);
  }

  /** O que estava selecionado quando o dedo (ou o mouse) desceu no título do card que fecha. */
  private foldPressed = '';

  protected foldPress(): void {
    this.foldPressed = document.getSelection()?.toString() ?? '';
  }

  /**
   * Tocou no título do card que fecha: abre ou fecha na hora, e só ele age (nada de abrir a ficha). Selecionar o
   * título não é tocar (pedido do dono, 24/nov): o gesto que deixa uma seleção nova nele (arrastar por cima) deixa o
   * card como estava, e o foco sai do título para a folha (o teclado abriria o card). O toque duplo (e o triplo)
   * abre no primeiro toque e escolhe as palavras sem fechar de novo. Até 02/dez, o toque de mouse nas palavras
   * esperava um instante pelo segundo, para o duplo não abrir; o dono pediu o card abrindo na hora: "não vale a pena".
   */
  protected foldClick(e: MouseEvent): void {
    e.stopPropagation();
    const summary = e.currentTarget as HTMLElement;
    const target = e.target as HTMLElement | null;
    // clicar na setinha ou fora do texto do título sempre abre/fecha, mesmo em cliques rápidos
    if (!target?.closest('.cartao-titulo')) return;
    const sel = document.getSelection();
    const text = sel && !sel.isCollapsed ? sel.toString() : '';
    const selecting = e.detail >= 1 && !!text && text !== this.foldPressed && summary.contains(sel!.anchorNode) && summary.contains(sel!.focusNode);
    if (!selecting && e.detail <= 1) return;
    e.preventDefault();
    if (document.activeElement !== summary) return;
    const home = summary.parentElement?.parentElement?.closest<HTMLElement>('[tabindex], dialog');
    if (home) home.focus({ preventScroll: true });
    else summary.blur();
  }

  /** Tocou na conta das feitas: a sequência dela aparece inteira. Só ela age (nada de abrir a ficha). */
  protected unfold(e: Event, seq: number | undefined): void {
    e.preventDefault();
    e.stopPropagation();
    if (seq === undefined) return;
    const key = this.foldKey();
    if (key) this.shownDone.show(key, seq);
    else this.shownHere.set(new Set([...this.shownHere(), seq]));
  }

  /** Tocou num link: só ele age (a ficha embaixo, a caixinha da tarefa, nada mais). */
  protected go(e: Event, note: Review): void {
    e.preventDefault();
    e.stopPropagation();
    this.links()?.open?.(note);
  }

  protected readonly reminderId = reminderLinkId;

  /** O lembrete do link: o que mostrar dele, null se não está no seu Calendário, undefined sem como saber. */
  protected reminderOf(id: string): ReminderLinkInfo | null | undefined {
    const find = this.links()?.reminder;
    return find ? find(id) : undefined;
  }

  /**
   * O texto do link de lembrete partido antes da última palavra, que vai presa ao desenho do calendário.
   * Uma palavra comprida demais leva só as duas últimas letras (presa inteira, ela não quebraria nunca).
   */
  protected lastWord(text: string): [string, string] {
    return linkLastWord(text);
  }

  /** O desenho depois do link: o ícone do lembrete, quando ele tem (sem, o calendário do CSS). */
  protected maskOf(info: ReminderLinkInfo): string | null {
    return iconMask(info.icon);
  }

  /** A dica do link de lembrete: o nome e quando ("Lembrete: Reunião · Amanhã, 9h"). */
  protected reminderTitle(info: ReminderLinkInfo): string {
    return reminderLinkTitle(info);
  }

  /** Tocou num link de lembrete: só ele age (o Calendário abre no dia dele). */
  protected openReminder(e: Event, id: string): void {
    e.preventDefault();
    e.stopPropagation();
    this.links()?.openReminder?.(id);
  }

  protected make(e: Event, title: string): void {
    e.preventDefault();
    e.stopPropagation();
    this.links()?.create?.(title);
  }
}


/**
 * A largura do elemento no layout (sem o giro nem a escala de quem está em volta), com a fração para
 * cima: o `offsetWidth` arredonda para baixo, e a tabela no alto rolaria 1px de lado.
 */
function layoutWidth(el: HTMLElement): number | undefined {
  const s = getComputedStyle(el);
  const n = (v: string) => parseFloat(v) || 0;
  const w = s.boxSizing === 'border-box' ? n(s.width) : n(s.width) + n(s.paddingLeft) + n(s.paddingRight) + n(s.borderLeftWidth) + n(s.borderRightWidth);
  return w > 0 ? Math.ceil(w) : undefined;
}
