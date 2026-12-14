import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, model, output, signal } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { LucideIconData } from 'lucide-angular';
import {
  DAMAGES,
  DAMAGE_GROUPS,
  DAMAGE_LABEL,
  DamageGroup,
  DECORS,
  DECOR_GROUPS,
  DECOR_LABEL,
  DEFAULT_PATTERN_INK,
  INK_TONES,
  INK_TONE_LABEL,
  InkTone,
  Damage,
  Decor,
  DecorMark,
  LOOK_KEYS,
  MAX_MARKS,
  LOOK_LABEL,
  LOOK_STEP_LABEL,
  LookKey,
  DEFAULT_NEW_PAPER,
  PAPERS,
  PAPER_LABEL,
  PATTERNS,
  PATTERN_GROUPS,
  PATTERN_INK_LABEL,
  PATTERN_LABEL,
  Paper,
  Pattern,
  PatternLook,
  SCRIBBLES,
  SCRIBBLE_INK_LABEL,
  SCRIBBLE_LABEL,
  STAINS,
  STAIN_LABEL,
  Scribble,
  Stain,
  StainMark,
  isAestheticDamage,
  newSeed,
  pairOf,
  splitDamages,
} from '../core/paper';
import { DAMAGE_ICON, DECOR_ICON, SCRIBBLE_ICON, STAIN_ICON, kitIcon } from '../core/kit-icons';
import type { LookPart } from '../core/card-look';
import { motifIcon, paperVars } from '../core/paper-art';
import { STOCKS, STOCK_LABEL, Stock, isDarkStock } from '../core/review';
import { ICON, IconModule } from './icons';
import { PaperArtLayer } from './paper-layer';
import { tabStep } from './focus';

/** Quantos estojos já foram abertos: cada um com o seu prefixo de ids (ver `CardKit.uid`). */
let kits = 0;

/**
 * Os desenhos das opções (as estampas e os do rabisco, do estrago, da mancha e da decoração), feitos
 * uma vez só na página: são sempre os mesmos, e o estojo abre de novo a cada ficha.
 */
let svgs: { patterns: Record<Pattern, string>; kit: Record<string, string> } | null = null;
function iconSvgs(): NonNullable<typeof svgs> {
  if (svgs) return svgs;
  const kit: Record<string, string> = {};
  // a mancha e o rabisco cybertribal têm o mesmo nome: a chave leva o tipo junto
  for (const [kind, set] of Object.entries({ rabisco: SCRIBBLE_ICON, estrago: DAMAGE_ICON, mancha: STAIN_ICON, decoracao: DECOR_ICON }))
    for (const [k, v] of Object.entries(set)) kit[`${kind}:${k}`] = kitIcon(v);
  svgs = { patterns: Object.fromEntries(PATTERNS.map((p) => [p, motifIcon(p)])) as Record<Pattern, string>, kit };
  return svgs;
}

/** As abas do estojo. */
export type KitTab = 'cor' | 'papel' | 'estampa' | 'rabisco' | 'estrago' | 'mancha' | 'decoracao';
type Tab = KitTab;

interface Option {
  value: string | null;
  label: string;
  paper?: Paper;
  pattern?: Pattern;
  scribble?: Scribble;
  damage?: Damage;
  stain?: Stain;
  decor?: Decor;
  /** No Estrago: o bloco da opção (o Nenhum de cada bloco também tem o dele). */
  slot?: DamageSlot;
  /** O nome lido pelo leitor de tela, quando o de ver se repete (os dois Nenhum do Estrago). */
  ariaLabel?: string;
}

type DamageSlot = DamageGroup['id'];

/** A parte do visual (core/card-look.ts) que cada aba e cada bloco do Estrago escolhem. */
const TAB_PARTS: Record<Tab, readonly LookPart[]> = { cor: ['stock'], papel: ['paper'], estampa: ['pattern'], rabisco: ['scribble'], estrago: ['destructive', 'aesthetic'], mancha: ['stains'], decoracao: ['decors'] };
const SLOT_PART: Record<DamageSlot, LookPart> = { destrutivos: 'destructive', esteticos: 'aesthetic' };

/** As abas de muitas opções, separadas por assunto (a régua de assuntos em cima e um bloco por assunto). */
type GroupedTab = 'estampa' | 'decoracao';
const isGroupedTab = (t: Tab): t is GroupedTab => t === 'estampa' || t === 'decoracao';
const GROUPS: Record<GroupedTab, readonly { id: string; label: string; items: readonly string[] }[]> = {
  estampa: PATTERN_GROUPS.map((g) => ({ id: g.id, label: g.label, items: g.patterns })),
  decoracao: DECOR_GROUPS.map((g) => ({ id: g.id, label: g.label, items: g.decors })),
};

/** As abas em que se escolhe mais de um: as manchas e as decorações não estragam a cartolina. */
type MultiTab = 'mancha' | 'decoracao';
const isMultiTab = (t: Tab): t is MultiTab => t === 'mancha' || t === 'decoracao';

/**
 * O estojo da ficha, na bancada do editor: a cor da cartolina, o papel, a estampa, o rabisco e o
 * estrago, um de cada, e até três manchas e três decorações, desenhadas na ordem em que foram
 * escolhidas (o número no canto mostra a ordem; tocar de novo sorteia, o x do outro canto tira). Abas de fichário em pé em réguas, como os filtros do
 * mural: sete numa fileira só, com um desenho em cima do nome, e um respiro entre o que é a cartolina
 * (cor, papel, estampa) e o que vem por cima dela (rabisco, estrago, mancha, decoração). Cada opção é
 * um retalho da ficha já com o efeito, na cor dela; a ficha ao lado muda na hora.
 */
@Component({
  selector: 'app-card-kit',
  imports: [IconModule, NgTemplateOutlet, PaperArtLayer],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="abas" role="tablist" aria-label="Personalizar a ficha" (keydown)="onTabKey($event)">
      @for (grupo of tabGroups; track $index) {
      <div class="aba-grupo" role="presentation">
      @for (t of grupo; track t.id) {
        <button
          type="button"
          role="tab"
          class="aba"
          [id]="uid + '-aba-' + t.id"
          [class.is-active]="tab() === t.id"
          [class.usada]="used(t.id)"
          [class.com-conta]="marks(t.id) > 1"
          [attr.aria-selected]="tab() === t.id"
          [attr.aria-controls]="uid + '-painel'"
          [attr.tabindex]="tab() === t.id ? 0 : -1"
          (click)="selectTab(t.id)"
        >
          <lucide-icon class="aba-icone" [img]="tabIcons[t.id]" [size]="16" aria-hidden="true" />
          <span class="aba-nome">{{ t.label }}</span>
          @if (marks(t.id) > 1) {
            <span class="aba-conta" aria-hidden="true">{{ marks(t.id) }}</span>
          }
          @if (used(t.id)) {
            <span class="sr-only">{{ partsMixed(t.id) ? '(em algumas)' : '(na ficha)' }}</span>
          }
        </button>
      }
      </div>
      }
    </div>

    <div class="painel" role="tabpanel" [id]="uid + '-painel'" [attr.aria-labelledby]="uid + '-aba-' + tab()">
      @if (tab() === 'cor') {
        <fieldset>
          <legend class="rotulo">Cor da cartolina <b>{{ isMixed('stock') ? 'Várias' : stockLabels[stock()] }}</b></legend>
          <div class="amostras">
            @for (s of stocks; track s) {
              <label class="cor" [class.on]="!isMixed('stock') && stock() === s" [class.escura]="isDark(s)" [title]="stockLabels[s]">
                <input type="radio" [name]="uid + '-cor'" [value]="s" [checked]="!isMixed('stock') && stock() === s" [attr.aria-label]="stockLabels[s]" (change)="stock.set(s); touched.emit('stock')" />
                <span class="amostra" [style.background]="'var(--stock-' + s + ')'" [attr.data-cor]="s"></span>
                @if (!isMixed('stock') && stock() === s) {
                  <lucide-icon class="visto" [img]="CheckIcon" [size]="16" aria-hidden="true" />
                }
              </label>
            }
          </div>
        </fieldset>
      } @else {
        <fieldset>
          <legend class="rotulo">
            {{ tabLabel() }} <b>{{ tabMixed() ? (tab() === 'rabisco' || tab() === 'estrago' || tab() === 'papel' ? 'Vários' : 'Várias') : multi() ? (picked().length ? picked().length + ' de ' + maxMarks : 'Nenhuma') : tab() === 'estrago' ? damageLegend() : chosen().label }}</b>
          </legend>
          @if (multi()) {
            <p class="sr-only" [id]="uid + '-dica'">Marcar de novo uma que já está na ficha sorteia ela de outro jeito; o botão Tirar, no canto, tira.</p>
          }
          <!-- os ajustes da estampa, logo à vista; na Lisa ficam apagados, para a grade não pular ao escolher -->
          @if (tab() === 'estampa') {
            <div class="ajustes" [class.apagados]="!pattern()">
              @for (k of lookKeys; track k) {
                <label class="ajuste">
                  <span class="rotulo">{{ lookLabels[k] }} <b>{{ isMixed(k) ? 'Vários' : lookSteps[k][patternLook()[k]] }}</b></span>
                  <input
                    type="range"
                    min="0"
                    [max]="lookSteps[k].length - 1"
                    step="1"
                    [disabled]="!pattern()"
                    [value]="patternLook()[k]"
                    [attr.aria-valuetext]="lookSteps[k][patternLook()[k]]"
                    (input)="setLook(k, +$any($event.target).value)"
                  />
                </label>
              }
              <!-- a força da tinta, como a do lápis do rabisco -->
              <label class="ajuste">
                <span class="rotulo">Opacidade <b>{{ isMixed('ink') ? 'Várias' : patternInkSteps[patternInk()] }}</b></span>
                <input
                  type="range"
                  min="0"
                  [max]="patternInkSteps.length - 1"
                  step="1"
                  [disabled]="!pattern()"
                  [value]="patternInk()"
                  [attr.aria-valuetext]="patternInkSteps[patternInk()]"
                  (input)="setPatternInk(+$any($event.target).value)"
                />
              </label>
              <ng-container *ngTemplateOutlet="tinta; context: { $implicit: patternLook().tone ?? null, set: setPatternTone, off: !pattern(), varias: isMixed('tone') }" />
            </div>
          }
          <!-- a força do lápis do rabisco, logo à vista; sem rabisco fica apagada, como os ajustes da estampa -->
          @if (tab() === 'rabisco') {
            <div class="ajustes um" [class.apagados]="!scribble()">
              <label class="ajuste">
                <span class="rotulo">Opacidade <b>{{ isMixed('scribbleInk') ? 'Várias' : inkSteps[scribbleInk()] }}</b></span>
                <input
                  type="range"
                  min="0"
                  [max]="inkSteps.length - 1"
                  step="1"
                  [disabled]="!scribble()"
                  [value]="scribbleInk()"
                  [attr.aria-valuetext]="inkSteps[scribbleInk()]"
                  (input)="scribbleInk.set(+$any($event.target).value); touched.emit('scribbleInk')"
                />
              </label>
              <ng-container *ngTemplateOutlet="tinta; context: { $implicit: scribbleTone(), set: setScribbleTone, off: !scribble(), varias: isMixed('scribbleTone') }" />
            </div>
          }
          <!-- a cor da tinta (da estampa ou do lápis): a automática é a de sempre, preta na clara e branca na escura -->
          <ng-template #tinta let-tone let-set="set" let-off="off" let-varias="varias">
            <div class="ajuste tinta" role="radiogroup" [attr.aria-labelledby]="uid + '-tinta-' + tab()">
              <span class="rotulo" [id]="uid + '-tinta-' + tab()">Tinta <b>{{ varias ? 'Várias' : toneName(tone) }}</b></span>
              <div class="tintas">
                @for (t of toneOptions; track t.value) {
                  <button type="button" class="assunto" role="radio" [class.on]="!varias && tone === t.value" [attr.aria-checked]="!varias && tone === t.value" [disabled]="off" (click)="set(t.value)">
                    <span class="ponto" [attr.data-tinta]="t.value ?? 'auto'" aria-hidden="true"></span>
                    {{ t.label }}
                  </button>
                }
              </div>
            </div>
          </ng-template>
          @if (tab() !== 'papel') {
            <!-- são muitas: um desenho só de cada, sem o retalho de cartolina, para caberem à vista e se
                 lerem de longe; a ficha ao lado mostra como fica -->
            <ng-template #carimbo let-o>
              @let n = orderOf(o);
              <!-- a vaga: o carimbo e, na Mancha e na Decoração, o x de tirar no canto da escolhida -->
              <div class="vaga">
              <label class="carimbo" [class.on]="isOn(o)" [class.cheia]="multi() && o.value !== null && !n && full()" [attr.title]="n ? 'Tocar de novo sorteia de outro jeito' : null">
                @if (multi()) {
                  <!-- Mancha e Decoração: várias, até três; com três, as outras esperam uma sair. Tocar
                       de novo numa escolhida sorteia de outro jeito (não tira: quem tira é o x) -->
                  <input
                    type="checkbox"
                    [checked]="isOn(o)"
                    [disabled]="o.value !== null && !n && full()"
                    (change)="toggle(o.value, $any($event.target))"
                    [attr.aria-label]="o.label"
                    [attr.aria-describedby]="o.value !== null ? uid + '-dica' : null"
                  />
                } @else {
                  <!-- no Estrago, um grupo de rádio por bloco: um destrutivo e um estético -->
                  <input type="radio" [name]="uid + '-' + tab() + (o.slot ? '-' + o.slot : '')" [checked]="isOn(o)" (click)="pick(o)" [attr.aria-label]="o.ariaLabel ?? o.label" />
                }
                @if (iconOf(o); as icon) {
                  <span class="icone" [innerHTML]="icon"></span>
                } @else {
                  <span class="icone lisa"></span>
                }
                @if (n) {
                  <span class="ordem" aria-hidden="true">{{ n }}</span>
                }
                <span class="nome">{{ o.label }}</span>
              </label>
              @if (n) {
                <button type="button" class="tirar" [attr.aria-label]="'Tirar ' + o.label" title="Tirar" (click)="unpick(n - 1)">
                  <lucide-icon [img]="CloseIcon" [size]="13" aria-hidden="true" />
                </button>
              }
              </div>
            </ng-template>
            @if (grouped()) {
              <!-- são muitas (as estampas, as decorações): os assuntos em cima, para ir direto ao que se quer;
                   Todas mostra tudo, com o assunto de cada bloco escrito antes dele. O assunto do que está na
                   ficha ganha um pontinho. Fichas que quebram linha: nada rola de lado (o dono, 13/dez) -->
              <div class="assuntos" role="group" [attr.aria-label]="tab() === 'estampa' ? 'Assunto das estampas' : 'Assunto das decorações'">
                @for (g of groupChips(); track g.id) {
                  <button
                    type="button"
                    class="assunto"
                    [attr.data-assunto]="g.id"
                    [class.on]="group() === g.id"
                    [class.usada]="usedGroups().has(g.id)"
                    [attr.aria-pressed]="group() === g.id"
                    (click)="selectGroup(g.id)"
                  >
                    {{ g.label }}
                  </button>
                }
              </div>
              @if (group() === 'todas') {
                <div class="carimbos">
                  <ng-container *ngTemplateOutlet="carimbo; context: { $implicit: options()[0] }" />
                </div>
              }
              @for (sec of sections(); track sec.id) {
                <section class="bloco" [attr.aria-label]="sec.label">
                  @if (group() === 'todas') {
                    <h3 class="rotulo bloco-titulo">{{ sec.label }}</h3>
                  }
                  <div class="carimbos">
                    @if (group() !== 'todas') {
                      <ng-container *ngTemplateOutlet="carimbo; context: { $implicit: options()[0] }" />
                    }
                    @for (o of sec.options; track o.value) {
                      <ng-container *ngTemplateOutlet="carimbo; context: { $implicit: o }" />
                    }
                  </div>
                </section>
              }
            } @else if (tab() === 'estrago') {
              <!-- os estragos em dois blocos, cada um com o seu Nenhum: um destrutivo e um estético na mesma ficha -->
              @for (sec of damageSections; track sec.id) {
                <section class="bloco" [attr.aria-label]="sec.label">
                  <h3 class="rotulo bloco-titulo">{{ sec.label }} <b>{{ slotLabel(sec.id) }}</b></h3>
                  <div class="carimbos">
                    @for (o of sec.options; track o.value) {
                      <ng-container *ngTemplateOutlet="carimbo; context: { $implicit: o }" />
                    }
                  </div>
                </section>
              }
            } @else {
              <div class="carimbos">
                @for (o of options(); track o.value) {
                  <ng-container *ngTemplateOutlet="carimbo; context: { $implicit: o }" />
                }
              </div>
            }
          } @else {
          <div class="retalhos">
            @for (o of options(); track o.value) {
              <label class="retalho" [class.on]="isOn(o)">
                <input type="radio" [name]="uid + '-' + tab()" [checked]="isOn(o)" (click)="choose(o.value)" [attr.aria-label]="o.label" />
                <span class="mini" [style]="miniVars(o)" [style.--stock]="'var(--stock-' + stock() + ')'" [attr.data-cor]="stock()">
                  <!-- só a aba Papel chega aqui: o retalho mostra o papel -->
                  <app-paper-art [id]="id()" [paper]="o.paper" [dark]="isDark(stock())" [plain]="true" />
                  @if (o.value === null) {
                    <span class="nada">nenhum</span>
                  }
                </span>
                <span class="nome">{{ o.label }}</span>
              </label>
            }
          </div>
          }
        </fieldset>
      }
    </div>
  `,
  styles: `
    @use 'a11y';

    :host {
      display: grid;
      /* a coluna na largura do estojo: a fileira de assuntos da Estampa (que rola por dentro dela) alargava a coluna até
         o fim dela, e o estojo inteiro passava da folha e rolava de lado */
      grid-template-columns: minmax(0, 1fr);
      width: 100%;
      max-width: 420px;
      min-width: 0;
    }

    :host(.scrollable) {
      height: 100%;
      min-height: 0;
      grid-template-rows: auto minmax(0, 1fr);
    }

    :host(.scrollable) .painel {
      min-height: 0;
      overflow-y: auto;
      scrollbar-width: thin;
      scrollbar-color: color-mix(in srgb, var(--kt) 25%, transparent) transparent;
    }

    @media (min-width: 1024px) {
      :host(.scrollable) .painel {
        overscroll-behavior: contain;
      }
    }

    /* ===== A mão limpa (DESIGN.md, "The two hands"; PLANO-EDITAR-NA-LEITURA.md, R5a) =====
       O estojo é máquina: abas quietas, rótulos em caixa alta, o escolhido numa lavagem de tinta, fios de 1px. Tudo
       sai da tinta de onde ele está: o giz na parede (o editor, a Estética em massa) e a tinta escura no papel (a folha
       ao lado da escrita), que quem usa diz em --kit-tinta e --kit-fundo. As amostras são o único enfeite. */
    :host {
      --kt: var(--kit-tinta, var(--wall-ink));
      --kf: var(--kit-fundo, var(--wall));
      container-type: inline-size;
      color: var(--kt);
    }

    /* ===== As abas: dois grupos (a cartolina; o que vem por cima dela), que quebram em duas linhas onde não cabem ===== */
    .abas {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 14px;
      margin-bottom: 16px;
      padding-bottom: 12px;
      border-bottom: 1px solid color-mix(in srgb, var(--kt) 11%, transparent);
    }
    .aba-grupo {
      display: flex;
      flex: 1 1 100%;
      gap: 2px;
      min-width: 0;
    }
    .aba {
      position: relative;
      display: inline-flex;
      flex: 1 1 0;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      min-width: 0;
      min-height: 52px;
      padding: 6px 4px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: inherit;
      opacity: 0.7;
      font: 700 0.72rem/1 var(--f-label);
      letter-spacing: 0.05em;
      text-transform: uppercase;
      cursor: pointer;
      transition:
        opacity var(--t-ui) var(--ease-ui),
        background-color var(--t-ui) var(--ease-ui);

      &:hover {
        opacity: 1;
        background: color-mix(in srgb, var(--kt) 9%, transparent);
      }
      &.is-active {
        opacity: 1;
        background: color-mix(in srgb, var(--kt) 14%, transparent);
      }
      &:focus-visible {
        opacity: 1;
        outline: 2.5px solid var(--focus);
        outline-offset: 1px;
      }
    }
    .aba-nome {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .aba-icone {
      display: inline-flex;
      flex: none;
    }
    @container (max-width: 310px) {
      .aba {
        padding: 6px 2px;
        font-size: 0.64rem;
        letter-spacing: 0.02em;
      }
    }
    /* com lugar, o desenho ao lado do nome, na voz dos botões (0,82rem), e os dois grupos na mesma linha se couberem */
    @container (min-width: 440px) {
      .aba-grupo {
        flex: 1 1 auto;
      }
      .aba {
        flex: 1 1 auto;
        flex-direction: row;
        gap: 6px;
        min-height: 38px;
        padding: 0 10px;
        font-size: 0.82rem;
        letter-spacing: 0.07em;
      }
      .aba.usada::after {
        top: 6px;
        right: 6px;
      }
      .aba-conta {
        right: 3px;
      }
    }
    @media (pointer: coarse) {
      .aba {
        min-height: 52px;
      }
    }
    @container (min-width: 440px) {
      @media (pointer: coarse) {
        .aba {
          min-height: 44px;
        }
      }
    }
    /* a aba de uma escolha já feita ganha um pontinho no ombro do ícone, para saber de qual aba ele é sem ambiguidade */
    .aba.usada::after {
      content: '';
      position: absolute;
      top: 6px;
      right: calc(50% - 14px);
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: currentColor;
    }
    /* com mais de uma (manchas, decorações, os dois estragos), o número no lugar do pontinho */
    .aba.com-conta::after {
      content: none;
    }
    .aba-conta {
      position: absolute;
      top: 3px;
      right: calc(50% - 18px);
      display: grid;
      place-items: center;
      min-width: 16px;
      height: 16px;
      padding: 0 4px;
      border-radius: 999px;
      background: var(--kt);
      color: var(--kf);
      font: 700 0.72rem/1 var(--f-label);
      letter-spacing: 0;
      font-variant-numeric: tabular-nums;
    }

    fieldset {
      min-width: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    legend {
      padding: 0;
    }
    /* o nome da seção em caixa alta, apagado; o valor ao lado, inteiro, na letra do texto */
    .rotulo {
      display: block;
      margin: 0 0 12px;
      font: 700 0.72rem/1.3 var(--f-label);
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: color-mix(in srgb, var(--kt) 66%, transparent);

      b {
        margin-left: 6px;
        font: 600 0.92rem/1.3 var(--f-ui);
        letter-spacing: 0;
        text-transform: none;
        color: var(--kt);
      }
    }
    input[type='radio'],
    input[type='checkbox'] {
      @include a11y.radio-escondido;
    }

    /* ===== Cor: as amostras de cartolina numa grade (as neons, as escuras, as pastéis); a escolhida com o anel e o visto ===== */
    .amostras {
      display: grid;
      grid-template-columns: repeat(9, minmax(0, 1fr));
      gap: 8px 6px;
    }
    .cor {
      position: relative;
      display: grid;
      place-items: center;
      border-radius: 10px;
      cursor: pointer;

      &:has(input:focus-visible) {
        outline: 2.5px solid var(--focus);
        outline-offset: 4px;
      }
    }
    /* a cor lisa, sem a textura do papel e sem borda (o dono, 13/dez): a escolhida se marca só pelo visto */
    .amostra {
      width: 100%;
      max-width: 40px;
      aspect-ratio: 5 / 4;
      border-radius: 8px;
      transition: scale var(--t-ui) var(--ease-ui);
    }
    .cor:hover .amostra {
      scale: 1.06;
    }
    .visto {
      position: absolute;
      display: inline-flex;
      color: #151515;
      pointer-events: none;
    }
    .cor.escura .visto {
      color: #f3ece0;
    }

    /* ===== Papel: um retalho da ficha com o papel de verdade, na cor dela ===== */
    .retalhos {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
      gap: 14px 10px;
    }
    .retalho {
      display: grid;
      justify-items: center;
      align-content: start;
      gap: 8px;
      padding: 6px 4px 4px;
      border-radius: 10px;
      cursor: pointer;

      &:has(input:focus-visible) {
        outline: 2.5px solid var(--focus);
        outline-offset: 1px;
      }
    }
    /* sem fundo próprio: o papel é a camada do app-paper-art, que rasga e queima */
    .mini {
      position: relative;
      isolation: isolate;
      display: grid;
      place-items: center;
      width: 100%;
      aspect-ratio: 7 / 5;
      /* os cantos arredondados (o dono, 13/dez): o papel desenhado dentro é cortado neles */
      border-radius: 8px;
      overflow: hidden;
      outline: 2px solid transparent;
      outline-offset: 3px;
      filter: drop-shadow(0 1px 1px rgb(0 0 0 / 0.25));
      transition: outline-color var(--t-ui) var(--ease-ui);
      /* a estampa em miniatura, para caberem vários motivos no retalho */
      --estampa-zoom: 0.5;
    }
    .retalho:hover .mini {
      outline-color: color-mix(in srgb, var(--kt) 30%, transparent);
    }
    .retalho.on .mini {
      outline-color: var(--kt);
    }
    .nada {
      font: 700 0.72rem/1 var(--f-label);
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: rgb(21 21 21 / 0.55);
    }
    /* no retalho de cartolina escura, a palavra em tinta clara */
    .mini:is([data-cor$='-escuro'], [data-cor='preto']) .nada {
      color: rgb(243 236 224 / 0.65);
    }
    .nome {
      max-width: 100%;
      font: 700 0.72rem/1.15 var(--f-label);
      letter-spacing: 0.05em;
      text-align: center;
      text-transform: uppercase;
      text-wrap: balance;
      /* a palavra comprida (Cybertribal) quebra com hífen; sem como, quebra assim mesmo: não alarga a opção */
      hyphens: auto;
      overflow-wrap: anywhere;
      color: color-mix(in srgb, var(--kt) 72%, transparent);
    }
    .retalho.on .nome,
    .carimbo.on .nome {
      color: var(--kt);
    }

    /* ===== Estampas e o resto: um desenho de traço de cada, numa grade; a escolhida na lavagem de tinta ===== */
    .carimbos {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
      gap: 4px;
    }
    .vaga {
      position: relative;
      display: grid;
      min-width: 0;
    }
    .carimbo {
      position: relative;
      display: grid;
      min-width: 0;
      justify-items: center;
      align-content: start;
      gap: 6px;
      min-height: 84px;
      padding: 10px 4px 8px;
      border-radius: 8px;
      color: color-mix(in srgb, var(--kt) 76%, transparent);
      cursor: pointer;
      transition:
        color var(--t-ui) var(--ease-ui),
        background-color var(--t-ui) var(--ease-ui);

      &:has(input:focus-visible) {
        outline: 2.5px solid var(--focus);
        outline-offset: 1px;
      }
      &:hover {
        color: var(--kt);
        background: color-mix(in srgb, var(--kt) 7%, transparent);
      }
      &.on {
        color: var(--kt);
        background: color-mix(in srgb, var(--kt) 14%, transparent);
      }
    }
    .icone {
      display: grid;
      width: 36px;
      height: 36px;
    }
    .icone ::ng-deep svg {
      width: 100%;
      height: 100%;
      overflow: visible;
    }
    .icone ::ng-deep .l * {
      fill: none;
      stroke: currentColor;
      stroke-width: 2.3;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .icone ::ng-deep .l .f,
    .icone ::ng-deep .l .f * {
      fill: currentColor;
      stroke: none;
    }
    /* a Lisa (e o Nenhum): o quadrado vazio */
    .icone.lisa {
      width: 30px;
      height: 30px;
      margin: 3px;
      border: 1.5px solid color-mix(in srgb, currentColor 55%, transparent);
      border-radius: 6px;
    }
    /* com três na ficha, as outras esperam: apagadas */
    .carimbo.cheia {
      opacity: 0.38;
      cursor: not-allowed;

      &:hover {
        color: color-mix(in srgb, var(--kt) 76%, transparent);
        background: none;
      }
    }

    /* ===== Mancha e Decoração: a ordem do desenho num selo de tinta, e o x de tirar no outro canto ===== */
    .ordem {
      position: absolute;
      top: 4px;
      right: 4px;
      display: grid;
      place-items: center;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: var(--kt);
      color: var(--kf);
      font: 700 0.72rem/1 var(--f-label);
      font-variant-numeric: tabular-nums;
    }
    .tirar {
      position: absolute;
      top: 2px;
      left: 2px;
      display: grid;
      place-items: center;
      width: 22px;
      height: 22px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: var(--kf);
      color: var(--kt);
      box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--kt) 35%, transparent);
      cursor: pointer;
      transition: background-color var(--t-ui) var(--ease-ui);

      /* a área de toque passa do desenho */
      &::before {
        content: '';
        position: absolute;
        inset: -6px;
        border-radius: 50%;
      }
      &:hover {
        background: color-mix(in srgb, var(--kt) 16%, var(--kf));
      }
      &:focus-visible {
        outline: 2.5px solid var(--focus);
        outline-offset: 1px;
      }
      lucide-icon {
        display: inline-flex;
      }
    }

    /* ===== Os assuntos (Estampa, Decoração): fichas que quebram linha; nada rola de lado ===== */
    .assuntos {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: 0 0 16px;
    }
    .assuntos .assunto {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 32px;
      padding: 0 12px;
      border: 0;
      border-radius: 999px;
      background: color-mix(in srgb, var(--kt) 6%, transparent);
      color: color-mix(in srgb, var(--kt) 80%, transparent);
      font: 600 0.86rem/1 var(--f-ui);
      white-space: nowrap;
      cursor: pointer;
      transition:
        color var(--t-ui) var(--ease-ui),
        background-color var(--t-ui) var(--ease-ui);

      &:hover {
        color: var(--kt);
        background: color-mix(in srgb, var(--kt) 10%, transparent);
      }
      &.on {
        color: var(--kt);
        background: color-mix(in srgb, var(--kt) 18%, transparent);
      }
      &:focus-visible {
        outline: 2.5px solid var(--focus);
        outline-offset: 1px;
      }
      /* o assunto do que está na ficha: o pontinho das abas, depois do nome */
      &.usada::after {
        content: '';
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: currentColor;
      }
    }
    @media (pointer: coarse) {
      .assuntos .assunto {
        min-height: 40px;
      }
    }
    .bloco + .bloco,
    .carimbos + .bloco {
      margin-top: 18px;
    }
    /* o assunto de cada bloco, com um fio até a borda */
    .bloco-titulo {
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 0 0 8px;

      &::after {
        content: '';
        flex: 1;
        height: 1px;
        background: color-mix(in srgb, var(--kt) 11%, transparent);
      }
    }

    /* ===== Os ajustes (da estampa, do lápis): réguas numa grade que quebra, e a tinta em segmentos ===== */
    .ajustes {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 14px 18px;
      margin: 0 0 16px;
      padding-bottom: 16px;
      border-bottom: 1px solid color-mix(in srgb, var(--kt) 11%, transparent);
      transition: opacity var(--t-ui) var(--ease-ui);
    }
    .ajustes.apagados {
      opacity: 0.45;

      input {
        cursor: not-allowed;
      }
    }
    .ajuste {
      display: grid;
      align-content: start;
      gap: 4px;
      min-width: 0;

      .rotulo {
        margin: 0;
      }
    }
    .ajuste input[type='range'] {
      width: 100%;
      height: 28px;
      margin: 0;
      background: transparent;
      cursor: pointer;
      appearance: none;
      accent-color: var(--kt);

      &::-webkit-slider-runnable-track {
        height: 4px;
        border-radius: 2px;
        background: color-mix(in srgb, var(--kt) 18%, transparent);
      }
      &::-webkit-slider-thumb {
        width: 16px;
        height: 16px;
        margin-top: -6px;
        border: 0;
        border-radius: 50%;
        background: var(--kt);
        box-shadow: 0 0 0 3px var(--kf);
        appearance: none;
      }
      &::-moz-range-track {
        height: 4px;
        border-radius: 2px;
        background: color-mix(in srgb, var(--kt) 18%, transparent);
      }
      &::-moz-range-thumb {
        width: 16px;
        height: 16px;
        border: 0;
        border-radius: 50%;
        background: var(--kt);
        box-shadow: 0 0 0 3px var(--kf);
      }
      &:focus-visible {
        outline: 2.5px solid var(--focus);
        outline-offset: 2px;
      }
    }
    /* a tinta: o nome e os três segmentos na mesma linha, quebrando onde não cabem */
    .ajuste.tinta {
      grid-column: 1 / -1;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 14px;
    }
    .tintas {
      display: inline-flex;
      flex-wrap: wrap;
      gap: 2px;
      padding: 3px;
      border-radius: 10px;
      background: color-mix(in srgb, var(--kt) 6%, transparent);

      .assunto {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-height: 32px;
        padding: 0 10px;
        border: 0;
        border-radius: 7px;
        background: none;
        color: color-mix(in srgb, var(--kt) 75%, transparent);
        font: 700 0.78rem/1 var(--f-label);
        letter-spacing: 0.06em;
        text-transform: uppercase;
        cursor: pointer;
        transition:
          color var(--t-ui) var(--ease-ui),
          background-color var(--t-ui) var(--ease-ui);

        &:hover:not(:disabled) {
          color: var(--kt);
        }
        &.on {
          color: var(--kt);
          background: color-mix(in srgb, var(--kt) 16%, transparent);
        }
        &:disabled {
          cursor: not-allowed;
        }
        &:focus-visible {
          outline: 2.5px solid var(--focus);
          outline-offset: 1px;
        }
      }
    }
    @media (pointer: coarse) {
      .tintas .assunto {
        min-height: 40px;
      }
    }
    .ponto {
      width: 11px;
      height: 11px;
      border-radius: 50%;
      box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--kt) 45%, transparent);
    }
    .ponto[data-tinta='preto'] {
      background: #151515;
    }
    .ponto[data-tinta='branco'] {
      background: #f3ece0;
    }
    /* a automática: metade de cada, como ela é */
    .ponto[data-tinta='auto'] {
      background: linear-gradient(135deg, #f3ece0 50%, #151515 50%);
    }
    @media (prefers-reduced-motion: reduce) {
      .aba,
      .carimbo,
      .assunto,
      .amostra,
      .mini,
      .tirar {
        transition: none;
      }
    }
  `,
})
export class CardKit {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /**
   * O prefixo dos ids e dos nomes dos grupos de rádio deste estojo: o do editor fica na página (fechado)
   * quando o Card padrão do Kanban abre o dele, e com o mesmo nome os rádios dos dois viravam um grupo
   * só (marcar a cor num desmarcava a do outro) e as abas apontavam para o painel do outro.
   */
  protected readonly uid = `kit${++kits}`;
  /** O desenho de cada estampa: só desenhos nossos, nada que a pessoa escreveu. */
  protected readonly icons: Record<Pattern, SafeHtml> = (() => {
    const sanitizer = inject(DomSanitizer);
    const svg = iconSvgs().patterns;
    return Object.fromEntries(PATTERNS.map((p) => [p, sanitizer.bypassSecurityTrustHtml(svg[p])])) as Record<Pattern, SafeHtml>;
  })();
  /** O assunto à vista nas abas de assuntos (Estampa, Decoração): Todas, ou um só. */
  protected readonly group = signal<string>('todas');
  /** A aba aberta tem assuntos (as estampas e as decorações, que são muitas). */
  protected readonly grouped = computed(() => isGroupedTab(this.tab()));
  /** Os assuntos da aba aberta, com o Todas na frente. */
  protected readonly groupChips = computed(() => {
    const t = this.tab();
    return isGroupedTab(t) ? [{ id: 'todas', label: 'Todas' }, ...GROUPS[t]] : [];
  });
  /**
   * Os blocos da aba aberta, por assunto: todos, ou só o escolhido. As opções são as da aba (a mesma
   * lista de `options`), só separadas; a primeira delas (Lisa, Nenhuma) fica fora dos blocos, sempre à vista.
   */
  protected readonly sections = computed(() => {
    const t = this.tab(),
      g = this.group();
    if (!isGroupedTab(t)) return [];
    const byValue = new Map(this.all[t].map((o) => [o.value, o]));
    return GROUPS[t].filter((x) => g === 'todas' || x.id === g).map((x) => ({ id: x.id, label: x.label, options: x.items.map((v) => byValue.get(v)!) }));
  });
  /** Os assuntos do que a ficha tem na aba aberta (a estampa, ou as decorações): cada um ganha o pontinho. */
  protected readonly usedGroups = computed(() => {
    const t = this.tab();
    const values: string[] = t === 'estampa' ? (this.pattern() ? [this.pattern()!] : []) : t === 'decoracao' ? this.decors().map((m) => m.decor) : [];
    return new Set(isGroupedTab(t) ? values.map((v) => GROUPS[t].find((x) => x.items.includes(v))?.id).filter((id): id is string => !!id) : []);
  });

  /** O desenho de cada rabisco, estrago, mancha e decoração, no mesmo traço das estampas. */
  private readonly kitIcons: Record<string, SafeHtml> = (() => {
    const sanitizer = inject(DomSanitizer);
    return Object.fromEntries(Object.entries(iconSvgs().kit).map(([k, v]) => [k, sanitizer.bypassSecurityTrustHtml(v)]));
  })();

  /** O ícone da opção: o da estampa, ou o do rabisco, do estrago, da mancha ou da decoração. */
  protected iconOf(o: Option): SafeHtml | null {
    if (o.pattern) return this.icons[o.pattern];
    const kind = o.scribble ? 'rabisco' : o.damage ? 'estrago' : o.stain ? 'mancha' : o.decor ? 'decoracao' : null;
    return kind ? (this.kitIcons[`${kind}:${o.value}`] ?? null) : null;
  }

  /**
   * Com várias fichas (PLANO-ESTETICA-EM-MASSA.md, 3): as partes em que elas diferem. Nada aparece escolhido nelas,
   * até a pessoa escolher.
   */
  readonly mixed = input<ReadonlySet<LookPart>>(new Set<LookPart>());
  /** A pessoa mexeu nesta parte (também quando escolheu o que já era o valor, como o Nenhum onde elas diferem). */
  readonly touched = output<LookPart>();

  protected isMixed(p: LookPart): boolean {
    return this.mixed().has(p);
  }

  /** A aba tem uma escolha em que as fichas diferem. */
  protected partsMixed(t: Tab): boolean {
    return TAB_PARTS[t].some((p) => this.isMixed(p));
  }
  protected readonly tabMixed = computed(() => this.partsMixed(this.tab()));

  readonly id = input.required<string>();
  /** A cor da tachinha da ficha (a amostra escolhida já não leva tachinha: o anel e o visto, R5a; fica para quem usa). */
  readonly pinColor = input.required<string>();
  readonly stock = model.required<Stock>();
  readonly paper = model.required<Paper>();
  /**
   * O sorteio do papel marcado pelo tempo: desde a build 1071 o desbotado e o carregando são iguais em
   * toda ficha, e escolher um papel limpa o sorteio que ficou guardado das fichas de antes.
   */
  readonly paperSeed = model.required<number | null>();
  readonly pattern = model.required<Pattern | null>();
  readonly scribble = model.required<Scribble | null>();
  readonly damage = model.required<Damage | null>();
  /** O sorteio do estrago: cada clique num estrago, mesmo no que já está, rasga de outro jeito. */
  readonly damageSeed = model.required<number | null>();
  /** O estrago estético quando a ficha tem os dois (ver Review.wear e `pairOf`), e o sorteio dele. */
  readonly wear = model.required<Damage | null>();
  readonly wearSeed = model.required<number | null>();
  /** As manchas por cima do papel, até três, na ordem em que foram escolhidas, cada uma com o seu sorteio. */
  readonly stains = model.required<StainMark[]>();
  /** As decorações por cima de tudo, como as manchas. */
  readonly decors = model.required<DecorMark[]>();
  /** O sorteio do rabisco, como o do estrago: cada clique rabisca de outro jeito. */
  readonly scribbleSeed = model.required<number | null>();
  /** A força do lápis do rabisco, um degrau de SCRIBBLE_INK. */
  readonly scribbleInk = model.required<number>();
  /** A cor do lápis do rabisco; null, a automática (preto na clara, branco na escura). */
  readonly scribbleTone = model.required<InkTone | null>();
  /** O espaço, o tamanho e o alinhamento dos desenhos da estampa. */
  readonly patternLook = model.required<PatternLook>();
  /** O sorteio da estampa: cada clique nela desloca e bagunça de outro jeito. */
  readonly patternSeed = model.required<number | null>();

  protected readonly tab = signal<Tab>('cor');
  protected readonly tabs: readonly { id: Tab; label: string }[] = [
    { id: 'cor', label: 'Cor' },
    { id: 'papel', label: 'Papel' },
    { id: 'estampa', label: 'Estampa' },
    { id: 'rabisco', label: 'Rabisco' },
    { id: 'estrago', label: 'Estrago' },
    { id: 'mancha', label: 'Mancha' },
    { id: 'decoracao', label: 'Decoração' },
  ];
  /** O desenho de cada aba, a traço: a amostra, a folha, o carimbo, o rabisco, o rasgo e a mancha. */
  /** O desenho de cada aba: os do estojo, no acervo de ícones do site (ver ui/icons.ts). */
  protected readonly tabIcons: Record<Tab, LucideIconData> = {
    cor: ICON.kitCor,
    papel: ICON.kitPapel,
    estampa: ICON.kitEstampa,
    rabisco: ICON.kitRabisco,
    estrago: ICON.kitEstrago,
    decoracao: ICON.kitDecoracao,
    mancha: ICON.kitMancha,
  };
  protected readonly CloseIcon = ICON.fechar;
  protected readonly CheckIcon = ICON.pronto;
  /** As abas em dois grupos: o que é a cartolina (cor, papel, estampa) e o que vem por cima dela. */
  protected readonly tabGroups: readonly (readonly { id: Tab; label: string }[])[] = [this.tabs.slice(0, 3), this.tabs.slice(3)];
  protected readonly stocks = STOCKS;
  protected readonly stockLabels = STOCK_LABEL;
  protected readonly lookKeys = LOOK_KEYS;
  protected readonly lookLabels = LOOK_LABEL;
  protected readonly lookSteps = LOOK_STEP_LABEL;
  protected readonly inkSteps = SCRIBBLE_INK_LABEL;
  protected readonly patternInkSteps = PATTERN_INK_LABEL;
  /** O nome da tinta (sem ela, a automática). */
  protected toneName(tone: InkTone | null): string {
    return tone ? INK_TONE_LABEL[tone] : 'Automática';
  }
  /** As tintas, a automática primeiro. */
  protected readonly toneOptions: readonly { value: InkTone | null; label: string }[] = [{ value: null, label: 'Automática' }, ...INK_TONES.map((t) => ({ value: t, label: INK_TONE_LABEL[t] }))];
  /** A força da tinta da estampa; sem ela no ajuste, a Normal. */
  protected readonly patternInk = computed(() => this.patternLook().ink ?? DEFAULT_PATTERN_INK);

  protected readonly isDark = isDarkStock;

  private readonly all: Record<Exclude<Tab, 'cor'>, Option[]> = {
    papel: PAPERS.map((p) => ({ value: p, label: PAPER_LABEL[p], paper: p })),
    estampa: [{ value: null, label: 'Lisa' }, ...PATTERNS.map((p) => ({ value: p, label: PATTERN_LABEL[p], pattern: p }))],
    rabisco: [{ value: null, label: 'Nenhum' }, ...SCRIBBLES.map((s) => ({ value: s, label: SCRIBBLE_LABEL[s], scribble: s }))],
    estrago: [{ value: null, label: 'Nenhum' }, ...DAMAGES.map((d) => ({ value: d, label: DAMAGE_LABEL[d], damage: d }))],
    mancha: [{ value: null, label: 'Nenhuma' }, ...STAINS.map((m) => ({ value: m, label: STAIN_LABEL[m], stain: m }))],
    decoracao: [{ value: null, label: 'Nenhuma' }, ...DECORS.map((d) => ({ value: d, label: DECOR_LABEL[d], decor: d }))],
  };

  protected readonly options = computed(() => (this.tab() === 'cor' ? [] : this.all[this.tab() as Exclude<Tab, 'cor'>]));
  protected readonly tabLabel = computed(() => this.tabs.find((t) => t.id === this.tab())!.label);
  protected readonly value = computed<string | null>(() => {
    switch (this.tab()) {
      case 'papel':
        return this.paper();
      case 'estampa':
        return this.pattern();
      case 'rabisco':
        return this.scribble();
      case 'estrago':
        return this.damage();
      default:
        return null;
    }
  });
  protected readonly chosen = computed(() => this.options().find((o) => o.value === this.value()) ?? this.options()[0] ?? { label: '' });

  /** A aba aberta é de escolher várias (Mancha, Decoração). */
  protected readonly multi = computed(() => isMultiTab(this.tab()));
  /** O que está escolhido na aba de várias, na ordem do desenho. */
  protected readonly picked = computed<{ value: string; label: string }[]>(() => {
    const t = this.tab();
    if (t === 'mancha') return this.stains().map((m) => ({ value: m.stain, label: STAIN_LABEL[m.stain] }));
    if (t === 'decoracao') return this.decors().map((m) => ({ value: m.decor, label: DECOR_LABEL[m.decor] }));
    return [];
  });
  /** Já tem as três: as outras ficam apagadas até uma sair. */
  protected readonly full = computed(() => this.picked().length >= MAX_MARKS);
  protected readonly maxMarks = MAX_MARKS;

  /** A posição da opção no desenho (1, 2, 3), ou 0 se ela não está na ficha. */
  protected orderOf(o: Option): number {
    return o.value === null ? 0 : this.picked().findIndex((p) => p.value === o.value) + 1;
  }

  /** A opção está marcada: a escolhida, ou "Nenhuma" com a lista vazia. */
  protected isOn(o: Option): boolean {
    if (o.slot ? this.isMixed(SLOT_PART[o.slot]) : this.tabMixed()) return false;
    if (o.slot) return o.value === this.slotValue(o.slot);
    if (!this.multi()) return o.value === this.value();
    return o.value === null ? !this.picked().length : this.orderOf(o) > 0;
  }

  /** Os dois blocos do Estrago, cada um com o seu Nenhum na frente. */
  protected readonly damageSections = DAMAGE_GROUPS.map((g) => ({
    id: g.id,
    label: g.label,
    options: [{ value: null, label: 'Nenhum', ariaLabel: g.id === 'destrutivos' ? 'Nenhum destrutivo' : 'Nenhum estético', slot: g.id } as Option, ...g.damages.map((d): Option => ({ value: d, label: DAMAGE_LABEL[d], damage: d, slot: g.id }))],
  }));
  /** O destrutivo e o estético da ficha, lidos do par guardado. */
  private readonly damages = computed(() =>
    splitDamages({ damage: this.damage() ?? undefined, damageSeed: this.damageSeed() ?? undefined, wear: this.wear() ?? undefined, wearSeed: this.wearSeed() ?? undefined }),
  );
  /** O estrago escolhido no bloco. */
  protected slotValue(slot: DamageSlot): Damage | null {
    return slot === 'destrutivos' ? this.damages().destructive : this.damages().aesthetic;
  }
  protected slotLabel(slot: DamageSlot): string {
    if (this.isMixed(SLOT_PART[slot])) return 'Vários';
    const d = this.slotValue(slot);
    return d ? DAMAGE_LABEL[d] : 'Nenhum';
  }
  /** O que a ficha tem de estrago, para o alto da aba: os dois juntos, ou Nenhum. */
  protected readonly damageLegend = computed(() => {
    const { destructive, aesthetic } = this.damages();
    return [destructive, aesthetic].filter((d): d is Damage => !!d).map((d) => DAMAGE_LABEL[d]).join(' + ') || 'Nenhum';
  });

  /** Um clique num carimbo de escolher um: o do Estrago vai para o bloco dele. */
  protected pick(o: Option): void {
    if (o.slot) this.chooseDamage(o.slot, o.value as Damage | null);
    else this.choose(o.value);
  }

  /**
   * Escolhe o estrago de um bloco, sem mexer no do outro. Cada clique, mesmo no escolhido, rasga de outro
   * jeito (um sorteio novo); o par vai guardado no formato de `pairOf` (um só fica em `damage`).
   */
  private chooseDamage(slot: DamageSlot, v: Damage | null): void {
    let { destructive, destructiveSeed, aesthetic, aestheticSeed } = this.damages();
    if (slot === 'destrutivos') {
      destructiveSeed = v ? newSeed(destructiveSeed) : null;
      destructive = v;
    } else {
      aestheticSeed = v ? newSeed(aestheticSeed) : null;
      aesthetic = v;
    }
    const p = pairOf(destructive, destructiveSeed, aesthetic, aestheticSeed);
    this.damage.set(p.damage ?? null);
    this.damageSeed.set(p.damageSeed ?? null);
    this.wear.set(p.wear ?? null);
    this.wearSeed.set(p.wearSeed ?? null);
    this.touched.emit(SLOT_PART[slot]);
  }

  /** Abre a aba (as etiquetas "na ficha" do editor levam direto a ela). */
  show(tab: KitTab): void {
    this.selectTab(tab);
  }

  /** Reset ao abrir outra ficha: a primeira aba de novo. */
  reset(): void {
    this.tab.set('cor');
    this.el.querySelector('.painel')?.scrollTo(0, 0);
  }

  /** Troca o assunto; se a lista já tinha descido, volta para o começo dele, logo abaixo dos assuntos. */
  protected selectGroup(id: string): void {
    this.group.set(id);
    const painel = this.el.querySelector<HTMLElement>('.painel'),
      ajustes = this.el.querySelector<HTMLElement>('.ajustes');
    if (!painel) return;
    // sem os ajustes em cima (a Decoração), o começo da lista é o alto do painel
    const past = ajustes ? ajustes.getBoundingClientRect().bottom - painel.getBoundingClientRect().top : -painel.scrollTop;
    if (past < 0) painel.scrollTo(0, painel.scrollTop + past);
  }

  protected selectTab(tab: Tab): void {
    this.tab.set(tab);
    // a Estampa e a Decoração abrem no assunto do que a ficha já tem (o da primeira decoração); sem nada, em Todas
    if (isGroupedTab(tab)) {
      const first = tab === 'estampa' ? this.pattern() : (this.decors()[0]?.decor ?? null);
      const g = (first && GROUPS[tab].find((x) => x.items.includes(first))?.id) || 'todas';
      this.group.set(g);
    }
    this.el.querySelector('.painel')?.scrollTo(0, 0);
  }

  /** A aba mostra um pontinho quando a ficha tem algo escolhido ali. */
  /** Quantas marcas da aba estão na ficha (só as de várias: manchas e decorações). */
  protected marks(t: Tab): number {
    return t === 'mancha' ? this.stains().length : t === 'decoracao' ? this.decors().length : t === 'estrago' && this.wear() ? 2 : 0;
  }

  protected used(t: Tab): boolean {
    if (t !== 'cor' && this.partsMixed(t)) return true;
    return t === 'papel' ? this.paper() !== DEFAULT_NEW_PAPER : t === 'estampa' ? !!this.pattern() : t === 'rabisco' ? !!this.scribble() : t === 'estrago' ? !!this.damage() : t === 'mancha' ? this.stains().length > 0 : t === 'decoracao' ? this.decors().length > 0 : false;
  }

  /** O retalho mostra só o que a opção muda, sobre o que a ficha já tem nas outras abas. */
  protected miniVars(o: Option): Record<string, string | null> {
    const paper = this.tab() === 'papel' ? o.paper : this.paper();
    const pattern = this.tab() === 'estampa' ? o.pattern : (this.pattern() ?? undefined);
    // o sorteio vale para a estampa escolhida; as outras aparecem centradas
    return paperVars(paper, pattern, this.patternLook(), pattern === this.pattern() ? this.patternSeed() : null, isDarkStock(this.stock()));
  }

  protected choose(v: string | null): void {
    const part = TAB_PARTS[this.tab()][0];
    this.setValue(v);
    this.touched.emit(part);
  }

  private setValue(v: string | null): void {
    switch (this.tab()) {
      case 'papel': {
        const paper = (v ?? DEFAULT_NEW_PAPER) as Paper;
        this.paper.set(paper);
        this.paperSeed.set(null);
        break;
      }
      case 'estampa':
        this.pattern.set(v as Pattern | null);
        this.patternSeed.set(v ? newSeed(this.patternSeed()) : null);
        break;
      case 'rabisco':
        this.scribble.set(v as Scribble | null);
        this.scribbleSeed.set(v ? newSeed(this.scribbleSeed()) : null);
        break;
      case 'estrago':
        this.chooseDamage(isAestheticDamage(v as Damage | null) ? 'esteticos' : 'destrutivos', v as Damage | null);
        break;
    }
  }

  /**
   * Marca uma mancha (ou decoração): a nova entra por último, por cima das outras, com um sorteio
   * novo; tocar de novo numa que já está na ficha a sorteia de outro jeito, no mesmo lugar da ordem
   * (quem tira é o x do canto, ver `unpick`); "Nenhuma" tira todas. A caixinha fica como a ficha
   * ficou (com três, a quarta não entra).
   */
  protected toggle(v: string | null, box?: HTMLInputElement): void {
    const t = this.tab();
    if (!isMultiTab(t)) return;
    const at = v === null ? -1 : this.picked().findIndex((p) => p.value === v);
    if (v === null) this.setMarks(t, () => []);
    else if (at >= 0) this.reroll(at);
    else if (!this.full()) this.setMarks(t, (list) => [...list, { value: v, seed: newSeed() }]);
    if (box) box.checked = v === null ? !this.picked().length : this.picked().some((p) => p.value === v);
  }

  /** Outro jeito para a marca na posição `i`: a mesma mancha, no mesmo lugar da ordem, sorteada de novo. */
  protected reroll(i: number): void {
    const t = this.tab();
    if (isMultiTab(t)) this.setMarks(t, (list) => list.map((m, j) => (j === i ? { ...m, seed: newSeed(m.seed) } : m)));
  }

  /** Tira a marca na posição `i`; as de cima descem uma casa na ordem. */
  protected unpick(i: number): void {
    const t = this.tab();
    if (isMultiTab(t)) this.setMarks(t, (list) => list.filter((_, j) => j !== i));
  }

  /** Muda a lista da aba sem saber se é de manchas ou de decorações. */
  private setMarks(t: MultiTab, change: (list: { value: string; seed?: number }[]) => { value: string; seed?: number }[]): void {
    if (t === 'mancha') this.stains.set(change(this.stains().map((m) => ({ value: m.stain, seed: m.seed }))).map(({ value, seed }) => ({ stain: value as Stain, ...(seed ? { seed } : {}) })));
    else this.decors.set(change(this.decors().map((m) => ({ value: m.decor, seed: m.seed }))).map(({ value, seed }) => ({ decor: value as Decor, ...(seed ? { seed } : {}) })));
    this.touched.emit(t === 'mancha' ? 'stains' : 'decors');
  }

  protected setLook(k: LookKey, step: number): void {
    this.patternLook.update((cur) => ({ ...cur, [k]: step }));
    this.touched.emit(k);
  }

  /** A tinta da estampa; a automática sai do ajuste (a estampa volta a ser a de sempre). */
  protected readonly setPatternTone = (tone: InkTone | null): void => {
    this.patternLook.update(({ tone: _, ...rest }) => (tone ? { ...rest, tone } : rest));
    this.touched.emit('tone');
  };
  protected readonly setScribbleTone = (tone: InkTone | null): void => {
    this.scribbleTone.set(tone);
    this.touched.emit('scribbleTone');
  };

  /** A Normal sai do ajuste: a estampa volta a ser exatamente a de antes. */
  protected setPatternInk(step: number): void {
    this.patternLook.update(({ ink: _, ...rest }) => (step === DEFAULT_PATTERN_INK ? rest : { ...rest, ink: step }));
    this.touched.emit('ink');
  }

  /** Setas trocam de aba, como um tablist. */
  protected onTabKey(e: KeyboardEvent): void {
    const next = tabStep(e.key, this.tabs.findIndex((t) => t.id === this.tab()), this.tabs.length, false);
    if (next < 0) return;
    e.preventDefault();
    this.selectTab(this.tabs[next].id);
    this.el.querySelector<HTMLElement>(`#${this.uid}-aba-${this.tabs[next].id}`)?.focus();
  }
}
