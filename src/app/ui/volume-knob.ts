import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { siteVolume } from '../core/volume';
import { Falante, VolumeSlider, speakerLevel } from './volume-slider';

let uid = 0;

/**
 * O botão de volume dos widgets que fazem som (a faixa de áudio, o vídeo, o vinil das músicas): um
 * broche de lata, como os do topo, com o alto-falante desenhado a tinta na estampa, que aparece com o mouse em cima da peça (quem o usa
 * põe a classe `som` no que conta como "em cima") ou com o foco do teclado. O toque abre a tira de
 * papel do volume, presa com fita crepe: o alto-falante que cala e a barra, que valem para todo som
 * do site (ver core/volume.ts).
 *
 * A tira é um `popover`: fica por cima de tudo, fora do corte da ficha e do giro da peça, e fecha
 * tocando fora ou com Esc. Ela é posta embaixo do botão (ou em cima, sem lugar embaixo) e o
 * acompanha enquanto a página rola.
 */
@Component({
  selector: 'app-volume-knob',
  imports: [Falante, VolumeSlider],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.aberto]': 'open()' },
  template: `
    <button
      #knob
      type="button"
      class="botao tocavel"
      [attr.popovertarget]="panelId"
      [attr.aria-label]="'Volume: ' + percent() + '%'"
      [title]="'Volume: ' + percent() + '%'"
      (click)="$event.stopPropagation()"
    >
      <span class="face"><app-falante [level]="level()" /></span>
    </button>
    <div
      #panel
      class="folha"
      popover="auto"
      [id]="panelId"
      role="group"
      aria-label="Volume do site"
      [class.posta]="placed()"
      (beforetoggle)="placed.set(false)"
      (toggle)="onToggle($event)"
      (click)="$event.stopPropagation()"
      (pointerdown)="$event.stopPropagation()"
      (keydown)="$event.stopPropagation()"
    >
      <span class="fita" aria-hidden="true"></span>
      <span class="cabeca">
        <span class="titulo">Volume</span>
        <span class="numero" aria-hidden="true">{{ percent() }}%</span>
      </span>
      <app-volume-slider [channel]="site" label="Volume de todo som do site" />
      <span class="nota">Vale para todo som do site, neste aparelho.</span>
    </div>
  `,
  styles: `
    @use 'broche';

    /* escondido até o mouse chegar na peça (ou o foco, no botão) */
    :host {
      display: block;
      width: 30px;
      height: 30px;
      @include broche.escondido;
    }
    :host-context(.som:hover),
    :host(:focus-within),
    :host(.aberto) {
      @include broche.a-mostra;
    }
    /* sem mouse (só o toque): o volume é o dos botões do aparelho */
    @media (hover: none) {
      :host {
        display: none;
      }
    }
    button {
      -webkit-tap-highlight-color: transparent;
    }

    /* ===== O broche: lata redonda com a estampa creme sob a cúpula, como os do topo (ui/_broche.scss) ===== */
    .botao {
      @include broche.lata;
    }
    /* 18 de 30: a mesma folga dos dois lados, em pixel inteiro (com 17, o navegador arredonda o meio
       pixel e o desenho escorrega para baixo e para a direita). E meio pixel acima do meio: a sombra da
       cúpula pesa embaixo, e o meio que o olho vê no broche fica mais alto que o da conta */
    .face {
      --falante-y: -0.5px;
    }
    /* aberto: o aro do broche fica amarelo, a cor de estado (como os do topo) */
    :host(.aberto) .face {
      @include broche.aro-aceso;
    }


    /* ===== A tira do volume: papel branco preso com um pedaço de fita crepe ===== */
    .folha {
      position: fixed;
      inset: auto;
      margin: 0;
      box-sizing: border-box;
      width: 224px;
      padding: 14px 14px 11px;
      overflow: visible;
      border: 0;
      border-radius: 2px;
      background:
        repeating-linear-gradient(94deg, rgb(0 0 0 / 0.018) 0 1px, transparent 1px 4px),
        #fbfaf6;
      color: #151515;
      font-size: 16px;
      line-height: 1.2;
      text-align: left;
      white-space: normal;
      rotate: -0.8deg;
      box-shadow:
        0 1px 1px rgb(0 0 0 / 0.3),
        0 8px 18px -6px rgb(0 0 0 / 0.42);
      /* dentro da ficha, o texto deixa o toque passar: a tira, não */
      pointer-events: auto;
    }
    .folha:popover-open {
      display: grid;
      gap: 6px;
    }
    /* aberta e ainda sem lugar (o aviso de aberta chega um instante depois): não aparece no canto */
    .folha:popover-open:not(.posta) {
      visibility: hidden;
    }
    .folha.posta {
      animation: tira-chega 200ms var(--ease-ui);
    }
    @keyframes tira-chega {
      from {
        opacity: 0;
        translate: 0 -4px;
      }
    }
    .fita {
      position: absolute;
      top: -9px;
      left: 50%;
      width: 58px;
      height: 18px;
      translate: -50% 0;
      rotate: 3deg;
      background: rgb(222 205 160 / 0.86);
      clip-path: polygon(2% 8%, 98% 0, 100% 92%, 0 100%);
      box-shadow: 0 1px 1px rgb(0 0 0 / 0.08);
    }
    .cabeca {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
    }
    .titulo {
      font-family: var(--f-hand);
      font-size: 1.15rem;
      line-height: 1;
    }
    .numero {
      font-family: var(--f-label);
      font-weight: 800;
      font-size: 0.95rem;
      letter-spacing: 0.02em;
      font-variant-numeric: tabular-nums;
    }
    .nota {
      font-family: var(--f-ui);
      font-size: 0.74rem;
      line-height: 1.3;
      color: rgb(21 21 21 / 0.72);
    }


    @media (prefers-reduced-motion: reduce) {
      :host,
      :host-context(.som:hover),
      :host(:focus-within),
      :host(.aberto) {
        scale: 1;
        transition: opacity 120ms linear;
      }
      .folha.posta {
        animation: none;
      }
    }
  `,
})
export class VolumeKnob {
  protected readonly panelId = `volume-${++uid}`;
  protected readonly open = signal(false);
  /** A tira aberta já foi posta no lugar, junto do botão. */
  protected readonly placed = signal(false);
  protected readonly site = siteVolume;
  protected readonly percent = computed(() => Math.round(siteVolume.value() * 100));
  /** O desenho do alto-falante: calado (um X), baixo (a onda de fora clarinha) ou alto. */
  protected readonly level = computed(() => speakerLevel(siteVolume.value()));

  private readonly knob = viewChild.required<ElementRef<HTMLButtonElement>>('knob');
  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  private frame = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.follow(false));
  }

  protected onToggle(e: Event): void {
    const open = (e as ToggleEvent).newState === 'open';
    this.open.set(open);
    if (open) this.place();
    this.placed.set(open);
    this.follow(open);
  }

  /** Embaixo do botão, alinhada pela direita dele; sem lugar embaixo, em cima. Sempre dentro da tela. */
  private place(): void {
    const b = this.knob().nativeElement.getBoundingClientRect();
    const panel = this.panel().nativeElement;
    const w = panel.offsetWidth;
    const h = panel.offsetHeight;
    const gap = 12;
    const edge = 8;
    const below = b.bottom + gap;
    const top = below + h <= innerHeight - edge || b.top - gap - h < edge ? below : b.top - gap - h;
    const left = Math.min(Math.max(edge, b.right - w), innerWidth - w - edge);
    panel.style.top = `${Math.round(top)}px`;
    panel.style.left = `${Math.round(left)}px`;
  }

  private readonly onMove = (): void => {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      if (this.open()) this.place();
    });
  };

  private follow(on: boolean): void {
    if (on) {
      window.addEventListener('scroll', this.onMove, { capture: true, passive: true });
      window.addEventListener('resize', this.onMove);
    } else {
      window.removeEventListener('scroll', this.onMove, { capture: true });
      window.removeEventListener('resize', this.onMove);
      cancelAnimationFrame(this.frame);
      this.frame = 0;
    }
  }
}
