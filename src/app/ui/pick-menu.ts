import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { ContextMenu, MenuItem, MenuSections } from './context-menu';
import { ICON, IconModule } from './icons';

/** Uma opção do escolher. */
export interface PickOption {
  value: string;
  label: string;
  /** As do mesmo grupo vão juntas, separadas das outras pela costura ("Nota", no Ordenar do mural). */
  group?: string;
}

/**
 * Escolher um valor na barra da página (o Ordenar, o Nível): o campo impresso "Ordenar: Data" que abre o menu do site
 * (o remendo de feltro do botão direito, ui/context-menu.ts), com o tique na opção de agora (DESIGN.md, "Menus":
 * "Pickers of one value (sort, view, wall) are this menu too"). No lugar do `<select>` nativo, que abria a lista do
 * sistema (PLANO-HEADER.md, a varredura). Abre embaixo do botão, preso à beirada esquerda dele; pelo teclado, as setas
 * também abrem.
 */
@Component({
  selector: 'app-pick-menu',
  imports: [IconModule, ContextMenu],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      #trigger
      type="button"
      class="tinta campo"
      aria-haspopup="menu"
      [attr.aria-expanded]="open()"
      [attr.aria-controls]="menu.menuId"
      [attr.aria-label]="say() + ': ' + current()"
      (click)="toggle($event)"
      (keydown)="onTriggerKey($event)"
    >
      @if (label()) {
        <span class="campo-pre">{{ label() }}</span>
      }
      <span class="campo-val" aria-hidden="true">{{ current() }}</span>
      <lucide-icon class="campo-chev" [img]="ChevronIcon" [size]="15" aria-hidden="true" />
    </button>
    <app-context-menu #menu [caption]="say()" captionSay="" [sections]="sections()" (closed)="open.set(false)" />
  `,
  styles: `
    :host {
      display: inline-flex;
    }
  `,
})
export class PickMenu {
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly menu = viewChild.required<ContextMenu>('menu');

  /** O nome impresso antes do valor ("Ordenar"); vazio, só o valor (as seções que não cabem, ui/section-switch.ts). */
  readonly label = input.required<string>();
  /** O que se escolhe, por extenso: o leitor de tela e o alto do menu ("Ordenar por"). */
  readonly say = input.required<string>();
  readonly options = input.required<readonly PickOption[]>();
  /** O valor de agora. */
  readonly value = input.required<string>();
  readonly picked = output<string>();

  protected readonly ChevronIcon = ICON.abrir;
  protected readonly open = signal(false);
  protected readonly current = computed(() => this.options().find((o) => o.value === this.value())?.label ?? this.options()[0]?.label ?? '');
  /** Uma leva por grupo, na ordem em que aparecem; a de agora com o tique. */
  protected readonly sections = computed<MenuSections>(() => {
    const levas: { group: string | undefined; items: MenuItem[] }[] = [];
    for (const o of this.options()) {
      let leva = levas.at(-1);
      if (!leva || leva.group !== o.group) levas.push((leva = { group: o.group, items: [] }));
      leva.items.push({
        id: o.value,
        label: o.group ? `${o.group}: ${o.label}` : o.label,
        on: o.value === this.value(),
        run: () => {
          if (o.value !== this.value()) this.picked.emit(o.value);
        },
      });
    }
    return levas.map((l) => l.items);
  });

  /**
   * O aperto no botão com o menu aberto: o menu fecha no apertar (o aperto fora dele, que ele ouve no documento),
   * antes do clique, e o clique que vem depois não o reabre (como o Mais, ui/more-menu.ts).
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

  /** Abre embaixo do botão, preso à beirada esquerda dele; pelo teclado, com o foco na opção de agora. */
  private show(keyboard: boolean): void {
    const button = this.trigger().nativeElement;
    const r = button.getBoundingClientRect();
    this.open.set(true);
    this.menu().show({ key: 'escolher', x: r.left, y: r.bottom + 4, back: button, by: keyboard ? 'teclado' : 'mouse' });
  }
}
