import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { LucideIconData } from 'lucide-angular';
import { ContextMenu, MenuItem, MenuSections } from './context-menu';
import { ICON, IconModule } from './icons';

/** Um caminho do "Mais". */
export interface MoreItem {
  id: string;
  label: string;
  icon: LucideIconData;
  /** Um ligar e desligar (Lado a lado): a opção leva o tique quando ligada, e o leitor de tela ouve marcada ou não. */
  pressed?: boolean;
  /** Apagar, sair: vai por último, depois da costura, na tinta vermelha. */
  danger?: boolean;
  /** Abre outra folha (Compartilhar). */
  dialog?: boolean;
  /** O que acontece, para quem para o mouse em cima ("Marcar pra comparar com outros jogos"). */
  hint?: string;
}

/**
 * O "Mais" do pé de uma folha: as ações de vez em quando (fixar, compartilhar, escrever outra vez, apagar) guardadas
 * num menu, para o pé ficar só com o que se usa toda hora. O menu é o do site (o remendo de feltro do botão direito,
 * ui/context-menu.ts, PLANO-PE-DA-LEITURA.md, rodada 4): o nome da folha no alto, as ações numa leva e o apagar
 * sozinho no fim, depois da costura; abre em cima do botão, preso à beirada esquerda dele. Na leitura escura, o feltro
 * grafite (dark).
 */
@Component({
  selector: 'app-more-menu',
  imports: [IconModule, ContextMenu],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      #trigger
      type="button"
      class="btn-quiet mais"
      aria-haspopup="menu"
      [attr.aria-expanded]="open()"
      [attr.aria-controls]="menu.menuId"
      [attr.aria-label]="label()"
      (click)="toggle($event)"
      (keydown)="onTriggerKey($event)"
    >
      <lucide-icon [img]="MoreIcon" [size]="16" aria-hidden="true" />
      <span class="mais-txt">Mais</span>
    </button>
    <app-context-menu #menu [caption]="caption() || label()" [sections]="sections()" [dark]="dark()" (closed)="onClosed()" />
  `,
  styles: `
    :host {
      display: inline-flex;
    }

    /* o botão é um dos discretos do pé da leitura (PLANO-PE-DA-LEITURA.md, rodada 2): a letra de etiqueta, o desenho de
       16px da barra de cima, a tinta a 70% que acende com a mão */
    .mais {
      gap: 7px;
      min-height: 38px;
      padding: 0 12px;
      border-radius: 8px;
      font: 700 0.82rem/1 var(--f-label);
      letter-spacing: 0.07em;
      opacity: 0.72;
      transition:
        opacity var(--t-ui) var(--ease-ui),
        background-color var(--t-ui) var(--ease-ui);
    }
    .mais:hover,
    .mais:focus-visible,
    .mais[aria-expanded='true'] {
      opacity: 1;
    }
    .mais:hover,
    .mais[aria-expanded='true'] {
      background: color-mix(in srgb, currentColor 9%, transparent);
    }
    .mais:focus-visible {
      outline: 2.5px solid var(--focus);
      outline-offset: 1px;
    }
    .mais lucide-icon {
      display: inline-flex;
    }
    @media (pointer: coarse) {
      .mais {
        min-height: 44px;
      }
    }

    /* no celular, o Mais é só o desenho, na caixa de 44px dos botões da barra de cima (PLANO-PE-DA-LEITURA.md, rodada 3) */
    @media (max-width: 560px) {
      :host(:not(.com-nome)) .mais {
        width: 44px;
        padding: 0;
        justify-content: center;
      }
      :host(:not(.com-nome)) .mais-txt {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
    }

  `,
})
export class MoreMenu {
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly menu = viewChild.required<ContextMenu>('menu');

  readonly items = input.required<readonly MoreItem[]>();
  /** O nome do botão para o leitor de tela ("Mais ações da anotação"). */
  readonly label = input('Mais ações');
  /** O nome da folha, impresso miúdo no alto do menu (sem ele, o do botão). */
  readonly caption = input('');
  /** A folha está no escuro: o menu abre no feltro grafite. */
  readonly dark = input(false);
  /** Escolheu um caminho: o id dele. */
  readonly picked = output<string>();

  protected readonly MoreIcon = ICON.maisOpcoes;
  protected readonly open = signal(false);
  /** As levas do menu: as ações, e o que apaga sozinho no fim. */
  protected readonly sections = computed<MenuSections>(() => {
    const as = (x: MoreItem): MenuItem => ({
      id: x.id,
      label: x.label,
      icon: x.icon,
      danger: x.danger,
      dialog: x.dialog,
      hint: x.hint,
      checked: x.pressed,
      run: () => this.picked.emit(x.id),
    });
    const all = this.items();
    return [all.filter((x) => !x.danger).map(as), all.filter((x) => x.danger).map(as)];
  });
  /**
   * O aperto no botão com o menu aberto: o menu fecha no apertar (o aperto fora dele, que ele ouve no documento),
   * antes do clique, e o clique que vem depois não o reabre. Ouvido na janela, antes do documento.
   */
  private pressedOpen = false;
  private readonly onPress = (e: PointerEvent) => {
    this.pressedOpen = this.open() && e.target instanceof Node && this.trigger().nativeElement.contains(e.target);
  };

  constructor() {
    addEventListener('pointerdown', this.onPress, true);
    inject(DestroyRef).onDestroy(() => removeEventListener('pointerdown', this.onPress, true));
  }

  protected toggle(e: MouseEvent): void {
    const closing = this.pressedOpen;
    this.pressedOpen = false;
    if (this.open()) this.menu().close(true);
    else if (!closing) this.show(e.detail === 0);
  }

  protected onTriggerKey(e: KeyboardEvent): void {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      this.show(true);
    }
  }

  protected onClosed(): void {
    this.open.set(false);
  }

  /** Abre em cima do botão, preso à beirada esquerda dele (o pé fica embaixo da tela); pelo teclado, com o foco na primeira opção. */
  private show(keyboard: boolean): void {
    const button = this.trigger().nativeElement;
    const r = button.getBoundingClientRect();
    this.open.set(true);
    this.menu().show({ key: 'mais', x: r.left, y: r.top - 4, back: button, by: keyboard ? 'teclado' : 'mouse' });
  }
}
