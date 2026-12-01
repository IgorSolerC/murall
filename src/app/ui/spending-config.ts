import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { todayISO } from '../core/dates';
import { isDay, monthLabel, monthOfDay } from '../core/spending';
import { SpendingStore } from '../core/spending-store';
import { BackdropClose } from './backdrop-close';
import { focusAfterRender, tabStep } from './focus';
import { ICON, ICON_CHOICE, IconModule } from './icons';
import { Pin } from './pin';
import { SpendingAcertos } from './spending-acertos';
import { SpendingCategories } from './spending-categories';
import { SpendingPeopleList } from './spending-people-list';

/** As partes da folha, uma por vez. Para crescer, uma entrada aqui e o bloco dela no template. */
const SECTIONS = [
  { id: 'geral', label: 'Geral', hint: 'Início e investimentos', icon: ICON.ajustar },
  { id: 'categorias', label: 'Categorias', hint: 'Cor, ícone, nome e limite', icon: ICON.etiquetas },
  { id: 'pessoas', label: 'Pessoas', hint: 'Com quem você gasta', icon: ICON.pessoas },
  { id: 'guardado', label: 'Guardado', hint: 'Quanto rende e quanto tem', icon: ICON_CHOICE.moedas },
] as const;
/** O primeiro dia que vale: o ano digitado algarismo a algarismo passa por 0002, 0020 e 0202. */
const FIRST_DAY = '1970-01-01';
export type SpendingConfigSection = (typeof SECTIONS)[number]['id'];

/**
 * As configurações dos Gastos (a engrenagem da pasta), na folha das do mural de anotações: o índice na faixa
 * de manilha e uma parte por vez. Geral tem a data de início: os meses antes do mês dela não aparecem em lugar
 * nenhum da página, e nada é apagado. Categorias e Pessoas são o que o "Ajustar" das peças abre, e
 * Guardado (o rendimento e os acertos), o que o da peça dele abre. Vale na hora.
 */
@Component({
  selector: 'app-spending-config',
  imports: [BackdropClose, IconModule, Pin, SpendingAcertos, SpendingCategories, SpendingPeopleList],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialog class="sheet config" aria-labelledby="gcfg-titulo" (close)="closed.emit()" (backdropClose)="close()">
      <div class="ficha cartolina" style="--stock: var(--stock-azul)" data-cor="azul">
        <app-pin class="pin" />
        <header class="head">
          <div class="titulos">
            <h2 id="gcfg-titulo">Configurações dos gastos</h2>
            <p class="sub">Gastos · vale na hora e fica salvo</p>
          </div>
          <button type="button" class="icon-btn" aria-label="Fechar" (click)="close()">
            <lucide-icon [img]="CloseIcon" [size]="22" aria-hidden="true" />
          </button>
        </header>

        <div class="corpo">
          <div class="indice" role="tablist" aria-label="Partes das configurações" aria-orientation="vertical" (keydown)="onIndexKey($event)">
            @for (s of sections; track s.id) {
              <button
                type="button"
                class="parte"
                role="tab"
                [id]="'gcfg-aba-' + s.id"
                [attr.aria-selected]="section() === s.id"
                [attr.aria-controls]="'gcfg-parte-' + s.id"
                [attr.tabindex]="section() === s.id ? 0 : -1"
                (click)="picked.set(s.id)"
              >
                <lucide-icon class="parte-icone" [img]="s.icon" [size]="18" aria-hidden="true" />
                <span class="parte-nome">{{ s.label }}</span>
                <span class="parte-dica">{{ s.hint }}</span>
              </button>
            }
          </div>

          <div class="conteudo" role="tabpanel" [id]="'gcfg-parte-' + section()" [attr.aria-labelledby]="'gcfg-aba-' + section()" tabindex="-1">
            @switch (section()) {
              @case ('geral') {
                <h3>Geral</h3>
                <div class="grupo">
                  <p class="grupo-titulo">O livro</p>
                  <fieldset class="linha">
                    <legend class="linha-titulo" id="gcfg-inicio">Data de início</legend>
                    <p class="linha-desc" id="gcfg-inicio-desc" aria-live="polite">{{ startText() }}</p>
                    <div class="inicio">
                      <span class="campo">
                        <input #inicio type="date" aria-labelledby="gcfg-inicio" aria-describedby="gcfg-inicio-desc" [min]="first" [max]="today" [value]="store.startDay() ?? ''" (change)="setStart(inicio)" (blur)="settle(inicio)" />
                      </span>
                      @if (store.startDay()) {
                        <button type="button" class="link" (click)="clearStart(inicio)">Tirar</button>
                      }
                    </div>
                  </fieldset>
                  <!-- investir e resgatar: à parte (o padrão) ou nos totais, como o dinheiro que passou pela conta -->
                  <fieldset class="linha">
                    <legend class="linha-titulo">Investimentos nos totais</legend>
                    <p class="linha-desc" aria-live="polite">{{ realText() }}</p>
                    <div class="segmentos dois">
                      <label class="segmento">
                        <input type="radio" name="gcfg-real" [checked]="!store.real()" (change)="store.setReal(false)" />
                        <span class="seg-nome">À parte</span>
                      </label>
                      <label class="segmento">
                        <input type="radio" name="gcfg-real" [checked]="store.real()" (change)="store.setReal(true)" />
                        <span class="seg-nome">100% reais</span>
                      </label>
                    </div>
                  </fieldset>
                </div>
              }
              @case ('categorias') {
                <h3>Categorias</h3>
                <app-spending-categories />
              }
              @case ('pessoas') {
                <h3>Pessoas</h3>
                <app-spending-people-list />
              }
              @case ('guardado') {
                <h3>Guardado</h3>
                <app-spending-acertos />
              }
            }
          </div>
        </div>
      </div>
    </dialog>
  `,
  styleUrl: './spending-config.scss',
})
export class SpendingConfig {
  protected readonly store = inject(SpendingStore);
  private readonly injector = inject(Injector);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** A parte em que a folha abre (o "Ajustar" das peças abre na dele). */
  readonly start = input<SpendingConfigSection>('geral');
  readonly closed = output<void>();

  protected readonly CloseIcon = ICON.fechar;
  protected readonly sections = SECTIONS;
  protected readonly first = FIRST_DAY;
  protected readonly today = todayISO();

  protected readonly picked = signal<SpendingConfigSection | null>(null);
  protected readonly section = computed(() => this.picked() ?? this.start());

  protected readonly startText = computed(() => {
    const day = this.store.startDay();
    return day
      ? `Os meses antes de ${monthLabel(monthOfDay(day))} não aparecem. Nada é apagado.`
      : 'O dia em que você começou a anotar. Os meses antes dele deixam de aparecer, sem apagar nada.';
  });

  protected readonly realText = computed(() =>
    this.store.real()
      ? 'Investir conta no que saiu e resgatar no que entrou: o saldo é o dinheiro que passou pela conta.'
      : 'Investir não conta como gasto, nem resgatar como entrada. Os dois aparecem à parte no mês a mês.',
  );

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }

  close(): void {
    const el = this.dialog().nativeElement;
    if (el.open) el.close();
  }

  /** Um dia pela metade, que não existe ou que ainda vem não vale (vazio, tira). */
  protected setStart(el: HTMLInputElement): void {
    const day = el.value;
    if (!day && !el.validity.badInput) this.store.setStart(null);
    else if (isDay(day) && day >= FIRST_DAY && day <= todayISO()) this.store.setStart(day);
  }

  /** Saiu do campo: ele mostra o que está valendo. */
  protected settle(el: HTMLInputElement): void {
    const day = this.store.startDay() ?? '';
    if (el.value !== day || el.validity.badInput) el.value = day;
  }

  protected clearStart(el: HTMLInputElement): void {
    this.store.setStart(null);
    el.value = '';
    el.focus();
  }

  /** ←/→ (e ↑/↓), Home e End andam pelas partes, como numa lista de abas. */
  protected onIndexKey(e: KeyboardEvent): void {
    const next = tabStep(
      e.key,
      SECTIONS.findIndex((s) => s.id === this.section()),
      SECTIONS.length,
    );
    if (next < 0) return;
    e.preventDefault();
    this.picked.set(SECTIONS[next].id);
    focusAfterRender(this.injector, () => this.dialog().nativeElement.querySelector<HTMLElement>('.parte[aria-selected="true"]'));
  }
}
