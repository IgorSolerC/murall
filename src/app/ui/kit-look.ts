import { ChangeDetectionStrategy, Component, computed, input, output, signal, viewChild } from '@angular/core';
import { CardLook, LookChange, LookPart, sanitizeLook, withLookParts } from '../core/card-look';
import {
  DAMAGE_LABEL,
  DEFAULT_LOOK,
  DEFAULT_SCRIBBLE_INK,
  Damage,
  DecorMark,
  DECOR_LABEL,
  InkTone,
  PAPER_LABEL,
  PATTERN_LABEL,
  Paper,
  Pattern,
  PatternLook,
  SCRIBBLE_LABEL,
  STAIN_LABEL,
  Scribble,
  StainMark,
  lookOf,
  splitDamages,
} from '../core/paper';
import { STOCK_LABEL, Stock } from '../core/review';
import { CardKit, KitTab } from './card-kit';

/** O visual que um estojo edita: os sinais dele, de um `CardLook` e de volta (o Card padrão, a cartolina das marcadas). */
export class KitLook {
  readonly stock = signal<Stock>('amarelo');
  readonly paper = signal<Paper>('cartolina');
  readonly paperSeed = signal<number | null>(null);
  readonly pattern = signal<Pattern | null>(null);
  readonly patternLook = signal<PatternLook>(DEFAULT_LOOK);
  readonly patternSeed = signal<number | null>(null);
  readonly scribble = signal<Scribble | null>(null);
  readonly scribbleSeed = signal<number | null>(null);
  readonly scribbleInk = signal(DEFAULT_SCRIBBLE_INK);
  readonly scribbleTone = signal<InkTone | null>(null);
  readonly damage = signal<Damage | null>(null);
  readonly damageSeed = signal<number | null>(null);
  readonly wear = signal<Damage | null>(null);
  readonly wearSeed = signal<number | null>(null);
  readonly stains = signal<StainMark[]>([]);
  readonly decors = signal<DecorMark[]>([]);

  /** O visual como vai ser guardado (o de sempre de cada parte não vai). */
  readonly look = computed<CardLook>(() => {
    const l = this.patternLook();
    return sanitizeLook({
      stock: this.stock(),
      paper: this.paper(),
      paperSeed: this.paperSeed() ?? undefined,
      pattern: this.pattern() ?? undefined,
      patternSpacing: l.spacing,
      patternSize: l.size,
      patternJitter: l.jitter,
      patternInk: l.ink,
      patternTone: l.tone,
      patternSeed: this.patternSeed() ?? undefined,
      scribble: this.scribble() ?? undefined,
      scribbleSeed: this.scribbleSeed() ?? undefined,
      scribbleInk: this.scribbleInk(),
      scribbleTone: this.scribbleTone() ?? undefined,
      damage: this.damage() ?? undefined,
      damageSeed: this.damageSeed() ?? undefined,
      wear: this.wear() ?? undefined,
      wearSeed: this.wearSeed() ?? undefined,
      stains: this.stains(),
      decors: this.decors(),
    });
  });

  load(look: CardLook): void {
    this.stock.set(look.stock ?? 'amarelo');
    this.paper.set(look.paper ?? 'cartolina');
    this.paperSeed.set(look.paperSeed ?? null);
    this.pattern.set(look.pattern ?? null);
    this.patternLook.set(lookOf(look));
    this.patternSeed.set(look.patternSeed ?? null);
    this.scribble.set(look.scribble ?? null);
    this.scribbleSeed.set(look.scribbleSeed ?? null);
    this.scribbleInk.set(look.scribbleInk ?? DEFAULT_SCRIBBLE_INK);
    this.scribbleTone.set(look.scribbleTone ?? null);
    this.damage.set(look.damage ?? null);
    this.damageSeed.set(look.damageSeed ?? null);
    this.wear.set(look.wear ?? null);
    this.wearSeed.set(look.wearSeed ?? null);
    this.stains.set([...(look.stains ?? [])]);
    this.decors.set([...(look.decors ?? [])]);
  }
}

/** O estojo ligado a um `KitLook`. */
@Component({
  selector: 'app-look-kit',
  imports: [CardKit],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let k = kit();
    <app-card-kit
      [class.scrollable]="scroll()"
      [id]="id()"
      [pinColor]="pinColor()"
      [mixed]="mixed()"
      (touched)="touched.emit($event)"
      [(stock)]="k.stock"
      [(paper)]="k.paper"
      [(paperSeed)]="k.paperSeed"
      [(pattern)]="k.pattern"
      [(patternLook)]="k.patternLook"
      [(patternSeed)]="k.patternSeed"
      [(scribble)]="k.scribble"
      [(scribbleSeed)]="k.scribbleSeed"
      [(scribbleInk)]="k.scribbleInk"
      [(scribbleTone)]="k.scribbleTone"
      [(damage)]="k.damage"
      [(damageSeed)]="k.damageSeed"
      [(wear)]="k.wear"
      [(wearSeed)]="k.wearSeed"
      [(stains)]="k.stains"
      [(decors)]="k.decors"
    />
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    app-card-kit {
      max-width: none;
      /* a régua dos assuntos corre por dentro: não alarga o estojo */
      grid-template-columns: minmax(0, 1fr);
    }
  `,
})
export class LookKit {
  readonly kit = input.required<KitLook>();
  readonly id = input.required<string>();
  readonly pinColor = input.required<string>();
  /** O painel rola por dentro, com as abas sempre à vista (como no editor). */
  readonly scroll = input(false);
  readonly mixed = input<ReadonlySet<LookPart>>(new Set<LookPart>());
  readonly touched = output<LookPart>();
  private readonly card = viewChild.required(CardKit);

  /** Abre uma aba do estojo. */
  show(tab: KitTab): void {
    this.card().show(tab);
  }
}

/** As partes de cada aba do estojo: o que "Deixar como está" devolve de uma vez. */
export const KIT_TAB_PARTS: Readonly<Record<KitTab, readonly LookPart[]>> = {
  cor: ['stock'],
  papel: ['paper'],
  estampa: ['pattern', 'spacing', 'size', 'jitter', 'ink', 'tone'],
  rabisco: ['scribble', 'scribbleInk', 'scribbleTone'],
  estrago: ['destructive', 'aesthetic'],
  mancha: ['stains'],
  decoracao: ['decors'],
};

/** O que a mudança faz, aba por aba, em palavras: "Azul", "Sem estampa", "Café + Mofo". */
export function lookSummary(change: LookChange): { tab: KitTab; label: string }[] {
  const { look } = change;
  const parts = new Set(change.parts);
  // só o que a mudança põe (o resto do `look` é de onde o estojo partiu)
  const put = withLookParts({} as CardLook, change);
  const names: Record<KitTab, () => string> = {
    cor: () => STOCK_LABEL[look.stock ?? 'branco'],
    papel: () => PAPER_LABEL[look.paper ?? 'cartolina'],
    estampa: () => (!parts.has('pattern') ? 'Ajustes da estampa' : look.pattern ? PATTERN_LABEL[look.pattern] : 'Sem estampa'),
    rabisco: () => (!parts.has('scribble') ? 'Lápis do rabisco' : look.scribble ? SCRIBBLE_LABEL[look.scribble] : 'Sem rabisco'),
    estrago: () => {
      const d = splitDamages(put);
      const list = [d.destructive, d.aesthetic].filter((x): x is Damage => !!x).map((x) => DAMAGE_LABEL[x]);
      return list.join(' + ') || (parts.has('destructive') && parts.has('aesthetic') ? 'Sem estrago' : parts.has('destructive') ? 'Sem destrutivo' : 'Sem estético');
    },
    mancha: () => look.stains?.map((m) => STAIN_LABEL[m.stain]).join(' + ') || 'Sem manchas',
    decoracao: () => look.decors?.map((m) => DECOR_LABEL[m.decor]).join(' + ') || 'Sem decorações',
  };
  return (Object.keys(names) as KitTab[]).filter((t) => KIT_TAB_PARTS[t].some((p) => parts.has(p))).map((tab) => ({ tab, label: names[tab]() }));
}
