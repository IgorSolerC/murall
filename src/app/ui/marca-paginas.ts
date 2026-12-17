import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { CALLOUT_PAPERS } from '../core/callouts';
import { BOOKMARK_COLORS, BOOKMARK_NOTE_MAX, Bookmark, bookmarkColor, lineKeys, newBookmarkId, placeOf, sanitizeBookmarks } from '../core/bookmarks';
import { ICON, IconModule } from './icons';
import { elementFor, lineElements } from './mark-changes';

/** O que mudou numa fita (quem usa aplica na versão de agora da anotação, ver ReviewReader). */
export type BookmarkChange = { put: Bookmark } | { remove: string };

/** Uma fita à mostra: onde ela fica (no alto da folha que rola, em px) e a linha em que caiu. */
interface Placed {
  b: Bookmark;
  top: number;
  line: number;
}

/** A fita fantasma: a linha sob o mouse (ou a da margem tocada, `toque`) e onde ela fica. */
interface Ghost {
  line: number;
  top: number;
  toque?: true;
}

/** O papel dos cards de cada cor (o `data-jeito` que dá a tinta da fita, styles.scss). */
const PAPER_OF = new Map(CALLOUT_PAPERS.map((c) => [c.word, c.paper]));
const NAME_OF = new Map(CALLOUT_PAPERS.map((c) => [c.word, c.name]));

/** O fim de uma transição destas só repinta: nenhuma linha muda de lugar, não precisa medir de novo. */
const SO_PINTA = new Set(['color', 'background-color', 'border-color', 'outline-color', 'box-shadow', 'opacity', 'fill', 'stroke', 'text-decoration-color', 'filter']);

/** As linhas lidas numa linha só, para o nome da fita no leitor de tela. */
const shortLine = (s: string) => (s.length > 60 ? `${s.slice(0, 57).trimEnd()}…` : s);

/**
 * Os marca-páginas da leitura (PLANO-MARCA-PAGINAS.md): as fitas de cetim que saem da beirada esquerda da folha, na
 * altura das linhas marcadas. Mora dentro da folha que rola (a `.body` da leitura), por cima da margem; as linhas são as
 * do texto lido (`lines`, a `.text` com os `data-l` da leitura).
 *
 * Com o mouse sobre uma linha, quem pode marcar vê a fita dela apagada na margem (a fantasma): um clique marca. A fita
 * marcada se toca para abrir o bilhete dela (`opened`). Só mede as linhas marcadas e, no hover, uma linha por quadro.
 */
@Component({
  selector: 'app-marca-paginas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'marca-paginas' },
  imports: [IconModule],
  styleUrl: './marca-paginas.scss',
  template: `
    @for (p of placed(); track p.b.id) {
      <button
        type="button"
        class="fita"
        [class.nova]="p.b.id === fresh()"
        [attr.data-jeito]="paperOf(p.b)"
        [attr.data-fita]="p.b.id"
        [style.top.px]="p.top"
        [attr.aria-label]="labelOf(p)"
        [title]="p.b.note || 'Marca-página'"
        [attr.aria-expanded]="aberto() === p.b.id"
        (click)="abre(p.b.id)"
      >
        <span class="cetim" aria-hidden="true"></span>
      </button>
    }
    <!-- as de fora da vista: a mais perto acima, pendurada no alto da folha, e a mais perto abaixo, subindo do pé; tocar rola até ela -->
    @for (l of longe(); track l.lado) {
      <button
        type="button"
        class="fita longe"
        [class.acima]="l.lado === 'acima'"
        [attr.data-jeito]="paperOf(l.p.b)"
        [attr.aria-label]="(l.lado === 'acima' ? 'Ir para o marca-página acima: ' : 'Ir para o marca-página abaixo: ') + labelOf(l.p)"
        [title]="l.p.b.note || (l.lado === 'acima' ? 'Marca-página acima' : 'Marca-página abaixo')"
        (click)="vai(l.p)"
      >
        <span class="cetim" aria-hidden="true"></span>
      </button>
    }
    @if (ghost(); as g) {
      <button type="button" class="fita fantasma" [class.convite]="g.toque" tabindex="-1" aria-hidden="true" [attr.data-jeito]="paperOf({ color: nextColor() })" [style.top.px]="g.top" title="Marcar esta linha" (click)="add(g.line)">
        <span class="cetim"></span>
      </button>
    }
    <!-- o bilhete da fita: a cor, a nota curta, quem vê e Apagar (quem só lê vê a nota) -->
    @if (bilhete(); as p) {
      <div #bilhete class="bilhete" role="dialog" [attr.aria-label]="canMark() ? 'Marca-página' : (p.b.note || 'Marca-página')" [style.top.px]="p.top" (keydown)="tecla($event)">
        @if (canMark()) {
          <div class="cores" role="radiogroup" aria-label="Cor da fita">
            @for (c of cores; track c.word) {
              <button
                type="button"
                role="radio"
                class="cor"
                [attr.data-jeito]="c.paper"
                [attr.aria-checked]="bookmarkColor(p.b) === c.word"
                [attr.tabindex]="bookmarkColor(p.b) === c.word ? 0 : -1"
                [attr.aria-label]="c.name"
                [title]="c.name"
                (click)="muda(p.b, { color: c.word })"
              >
                <span class="cetim" aria-hidden="true"></span>
              </button>
            }
          </div>
          <label class="campo">
            <input #nota type="text" [maxLength]="NOTE_MAX" [value]="p.b.note ?? ''" placeholder="Uma nota curta (opcional)" aria-label="Nota do marca-página" (keydown.enter)="fecha(true)" (change)="aberto() && muda(p.b, {})" />
          </label>
          @if (canPublic()) {
            <div class="quem" role="radiogroup" aria-label="Quem vê a fita">
              <button type="button" role="radio" class="segmento" [attr.aria-checked]="!p.b.public" (click)="muda(p.b, { public: false })">
                <lucide-icon [img]="ICON.privada" [size]="16" aria-hidden="true" />Só você
              </button>
              <button type="button" role="radio" class="segmento" [attr.aria-checked]="!!p.b.public" (click)="muda(p.b, { public: true })">
                <lucide-icon [img]="ICON.publica" [size]="16" aria-hidden="true" />Quem vê a nota
              </button>
            </div>
          }
          <div class="pe">
            <button type="button" class="botao perigo" (click)="apaga(p.b)"><lucide-icon [img]="ICON.apagar" [size]="16" aria-hidden="true" />Apagar</button>
            <button type="button" class="botao principal" (click)="fecha(true)">Pronto</button>
          </div>
        } @else {
          <p class="so-le" tabindex="-1">{{ p.b.note || 'Marca-página' }}</p>
        }
      </div>
    }
  `,
})
export class MarcaPaginas {
  /** O texto da anotação (o de onde saem as linhas). */
  readonly text = input.required<string>();
  /** As fitas à mostra (as suas e as públicas; na visita, só as públicas). */
  readonly bookmarks = input<readonly Bookmark[]>([]);
  /** Quem vê pode marcar (a sua anotação ou uma compartilhada, lendo; nunca na visita). */
  readonly canMark = input(false);
  /** O texto lido, com os `data-l` das linhas. */
  readonly lines = input.required<HTMLElement | null>();

  /** Quem marca pode deixar a fita à mostra de quem vê a anotação (quem escreve nela, e ela não é só sua). */
  readonly canPublic = input(false);

  readonly changed = output<BookmarkChange>();

  protected readonly ICON = ICON;
  protected readonly NOTE_MAX = BOOKMARK_NOTE_MAX;
  protected readonly cores = BOOKMARK_COLORS;
  protected readonly bookmarkColor = bookmarkColor;
  /** A fita com o bilhete aberto. */
  protected readonly aberto = signal<string | null>(null);
  protected readonly bilhete = computed(() => {
    const id = this.aberto();
    return (id && this.placed().find((p) => p.b.id === id)) || null;
  });
  private readonly caixa = viewChild<ElementRef<HTMLElement>>('bilhete');
  private readonly campo = viewChild<ElementRef<HTMLInputElement>>('nota');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly keys = computed(() => lineKeys(this.text()));
  /** O que avisa quando a folha ou o texto mudam de tamanho (a letra que chega, um card que abre, a janela). */
  private ro: ResizeObserver | null = null;
  protected readonly placed = signal<Placed[]>([]);
  /** O pedaço da folha à vista (a rolagem e a altura dela). */
  private readonly vista = signal({ top: 0, h: 0 });
  /** As fitas de fora da vista: a mais perto de cada lado, com o lugar dela na beirada da folha. */
  protected readonly longe = computed(() => {
    const { top, h } = this.vista();
    const list = this.placed();
    if (!h || !list.length) return [];
    const folga = 14;
    let acima: Placed | null = null;
    let abaixo: Placed | null = null;
    for (const p of list) {
      if (p.top < top + folga && (!acima || p.top > acima.top)) acima = p;
      if (p.top > top + h - folga && (!abaixo || p.top < abaixo.top)) abaixo = p;
    }
    const out: { lado: 'acima' | 'abaixo'; p: Placed }[] = [];
    if (acima) out.push({ lado: 'acima', p: acima });
    if (abaixo) out.push({ lado: 'abaixo', p: abaixo });
    return out;
    // (a rolagem muda a conta a cada quadro; a lista só muda quando outra fita sai ou entra na vista)
  }, { equal: (a, b) => a.length === b.length && a.every((x, i) => x.lado === b[i].lado && x.p === b[i].p) });
  protected readonly ghost = signal<Ghost | null>(null);
  /** A fita que acabou de entrar (a entrada dela é animada uma vez). */
  protected readonly fresh = signal<string | null>(null);
  /** A cor da próxima fita: a da última mexida nesta anotação, ou o vermelho. */
  protected readonly nextColor = computed(() => {
    const list = this.bookmarks();
    const last = list.reduce<Bookmark | null>((a, b) => (!a || b.at > a.at ? b : a), null);
    return last ? bookmarkColor(last) : undefined;
  });

  constructor() {
    const destroy = inject(DestroyRef);
    // mede de novo quando as fitas ou o texto mudam (depois de a leitura desenhar)
    effect(() => {
      this.bookmarks();
      this.keys();
      const root = this.lines();
      untracked(() => {
        // o texto lido chega depois da primeira pintura (e troca com outra anotação): a medida segue o tamanho dele
        if (root) this.vigia(root);
        afterNextRender(() => this.measure(), { injector: this.injector });
      });
    });
    afterNextRender(() => {
      const body = this.host.parentElement;
      const root = this.lines();
      if (!body) return;
      // o texto muda de altura (a janela, um card que abre, a letra que chega): as fitas vão junto
      const ro = new ResizeObserver(() => this.measure());
      this.ro = ro;
      ro.observe(body);
      if (root) this.vigia(root);
      // a leitura entra crescendo, e a capa e o texto chegam se mexendo: medidas no meio de um movimento saem tortas, e
      // no fim dele nada muda de tamanho. O fim de uma animação na leitura mede de novo (uma vez por quadro)
      const palco: HTMLElement = body.closest('dialog') ?? body;
      let fim = 0;
      const assentou = (e: Event) => {
        // as da própria camada (a fantasma, a fita que cresce) e as que só pintam (a cor de um botão) não mexem nas linhas
        if (this.host.contains(e.target as Node) || (e instanceof TransitionEvent && SO_PINTA.has(e.propertyName))) return;
        if (!fim) fim = requestAnimationFrame(() => ((fim = 0), this.measure()));
      };
      palco.addEventListener('animationend', assentou);
      palco.addEventListener('transitionend', assentou);
      // a rolagem: as fitas de fora da vista ficam presas nas beiradas pela variável (no mesmo quadro, sem esperar o
      // Angular); qual fita fica lá é a conta de `longe`
      const scroll = () => this.olha(body);
      body.addEventListener('scroll', scroll, { passive: true });
      this.olha(body);
      const hover = matchMedia('(hover: hover) and (pointer: fine)');
      let frame = 0;
      let lastY = 0;
      const move = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse' || !hover.matches || !this.canMark()) return;
        lastY = e.clientY;
        if (!frame) frame = requestAnimationFrame(() => ((frame = 0), this.hoverAt(lastY)));
      };
      const leave = (e: PointerEvent) => {
        // o navegador também avisa "saiu" quando a peça sob o mouse se redesenha (sem destino): só some se saiu mesmo
        const under = document.elementFromPoint(e.clientX, e.clientY);
        if (under && body.contains(under)) return;
        cancelAnimationFrame(frame);
        frame = 0;
        this.ghost.set(null);
      };
      // tocar na margem esquerda, ao lado de uma linha (no celular não há o mouse que mostra a fantasma): o primeiro toque
      // mostra a fita de convite, o segundo na mesma linha marca. Só no vão em volta do texto, nunca no texto, numa
      // tarefa, num link ou noutra peça da folha (o sumário, a capa)
      const toque = (e: MouseEvent) => {
        const alvo = e.target as HTMLElement | null;
        if (!alvo || this.host.contains(alvo)) return;
        const root = this.lines();
        const naMargem = !!root && alvo !== root && alvo.contains(root) && e.clientX < root.getBoundingClientRect().left;
        // (o arrasto que seleciona um trecho e solta na margem não é um toque: a seleção fica, nada marca)
        if (naMargem && this.canMark() && getSelection()?.isCollapsed !== false) return this.tocaMargem(e.clientY);
        // um toque fora: o convite de um toque some (o do mouse volta no próximo movimento)
        if (this.ghost()?.toque) this.ghost.set(null);
      };
      body.addEventListener('click', toque);
      body.addEventListener('pointermove', move, { passive: true });
      body.addEventListener('pointerleave', leave);
      destroy.onDestroy(() => {
        this.solta();
        ro.disconnect();
        cancelAnimationFrame(fim);
        palco.removeEventListener('animationend', assentou);
        palco.removeEventListener('transitionend', assentou);
        cancelAnimationFrame(frame);
        clearTimeout(this.convite);
        body.removeEventListener('click', toque);
        body.removeEventListener('pointermove', move);
        body.removeEventListener('pointerleave', leave);
        body.removeEventListener('scroll', scroll);
      });
    });
  }

  protected paperOf(b: Pick<Bookmark, 'color'>): string {
    return PAPER_OF.get(bookmarkColor(b)) ?? 'perigo';
  }

  protected labelOf(p: Placed): string {
    const line = shortLine(this.keys()[p.line] ?? '');
    const color = NAME_OF.get(bookmarkColor(p.b)) ?? '';
    return `Marca-página ${color.toLowerCase()}${line ? ` na linha “${line}”` : ''}${p.b.note ? `: ${p.b.note}` : ''}${p.b.public ? ' (público)' : ''}`;
  }

  /** Marca a linha `line` (a fita entra na cor da última mexida). */
  add(line: number): void {
    if (!this.canMark()) return;
    const b: Bookmark = { id: newBookmarkId(), line, text: this.keys()[line] ?? '', at: new Date().toISOString() };
    const color = this.nextColor();
    if (color && color !== bookmarkColor({})) b.color = color;
    this.fresh.set(b.id);
    this.ghost.set(null);
    this.changed.emit({ put: b });
  }

  /**
   * Vigia o tamanho do texto e de tudo o que fica acima dele na folha (a capa, o nome, a linha da data, uma imagem que
   * carrega): crescer em cima empurra o texto sem mudar o tamanho dele, e as fitas têm de ir junto.
   */
  private vigia(root: HTMLElement): void {
    const ro = this.ro;
    const body = this.host.parentElement;
    if (!ro || !body) return;
    ro.observe(root);
    for (let el: Element | null = root; el && el !== body; el = el.parentElement) {
      for (let sib = el.previousElementSibling; sib; sib = sib.previousElementSibling) ro.observe(sib);
    }
  }

  /** Abre o bilhete da fita `id` (tocar de novo na mesma fecha). */
  abre(id: string): void {
    if (this.aberto() === id) return this.fecha(true);
    // trocar de fita (pelo teclado, o Tab até outra) guarda a nota escrita na de antes
    this.fecha(true);
    this.aberto.set(id);
    this.ghost.set(null);
    afterNextRender(
      () => {
        const box = this.caixa()?.nativeElement;
        if (!box) return;
        box.scrollIntoView({ block: 'nearest' });
        box.querySelector<HTMLElement>('[role=radio][tabindex="0"], .so-le')?.focus({ preventScroll: true });
        // fora do bilhete (e da fita dele), ele fecha guardando a nota
        const fora = (e: PointerEvent) => {
          const t = e.target as Node | null;
          if (!t || box.contains(t) || (t as Element).closest?.(`[data-fita="${id}"]`)) return;
          this.fecha(true);
        };
        document.addEventListener('pointerdown', fora, true);
        this.solta = () => document.removeEventListener('pointerdown', fora, true);
      },
      { injector: this.injector },
    );
  }

  /** Fecha o bilhete; `guarda`: a nota escrita entra na fita. O foco volta para a fita, se estava no bilhete. */
  fecha(guarda: boolean): void {
    const id = this.aberto();
    if (!id) return;
    const b = this.bookmarks().find((x) => x.id === id);
    if (guarda && b) this.muda(b, {});
    this.solta();
    this.solta = () => undefined;
    const voltar = this.caixa()?.nativeElement.contains(document.activeElement);
    this.aberto.set(null);
    this.enviada = null;
    if (voltar) this.host.querySelector<HTMLElement>(`[data-fita="${id}"]`)?.focus({ preventScroll: true });
  }
  private solta: () => void = () => undefined;

  /** Muda a fita (a cor, quem vê) levando a nota escrita no campo; sem mudança, nada sai. */
  protected muda(b: Bookmark, patch: { color?: string; public?: boolean }): void {
    const typed = this.campo()?.nativeElement.value;
    const draft = { ...b, ...(typed !== undefined ? { note: typed } : {}), ...('color' in patch ? { color: patch.color } : {}), ...('public' in patch ? { public: patch.public || undefined } : {}) };
    const [clean] = sanitizeBookmarks([draft]) ?? [];
    if (!clean) return;
    // a última que saiu desta fita (o campo guarda ao sair dele, e o Pronto logo depois: a fita da entrada ainda é a de antes)
    const base = this.enviada?.id === b.id ? this.enviada : b;
    const same = clean.note === base.note && bookmarkColor(clean) === bookmarkColor(base) && !!clean.public === !!base.public;
    if (same) return;
    this.enviada = clean;
    this.changed.emit({ put: { ...clean, at: new Date().toISOString() } });
  }
  private enviada: Bookmark | null = null;

  protected apaga(b: Bookmark): void {
    // o foco estava no bilhete: vai para a fita vizinha (a de baixo, senão a de cima), ou para o texto, e não cai no nada
    const tinha = !!this.caixa()?.nativeElement.contains(document.activeElement);
    const lista = this.placed();
    const i = lista.findIndex((p) => p.b.id === b.id);
    const vizinha = lista[i + 1] ?? lista[i - 1];
    this.fecha(false);
    this.changed.emit({ remove: b.id });
    if (!tinha) return;
    if (vizinha) {
      this.focar = vizinha.b.id;
      return this.measure();
    }
    // a última: o foco vai para o título desta leitura (o mesmo lugar onde ela começa; lado a lado, a mais perto)
    for (let n = this.host.parentElement; n; n = n.parentElement) {
      const titulo = n.querySelector<HTMLElement>('h2.title[tabindex="-1"]');
      if (titulo) return titulo.focus({ preventScroll: true });
    }
  }

  /** Esc fecha o bilhete (e só ele: a leitura fica aberta); as setas andam pelas cores. */
  protected tecla(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      return this.fecha(true);
    }
    const radio = (e.target as HTMLElement).closest<HTMLElement>('[role=radio]');
    const group = radio?.parentElement;
    if (!radio || !group || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const all = [...group.querySelectorAll<HTMLElement>('[role=radio]')];
    const step = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
    const next = all[(all.indexOf(radio) + step + all.length) % all.length];
    next.focus();
    next.click();
  }

  private olha(body: HTMLElement): void {
    const top = body.scrollTop;
    const h = body.clientHeight;
    this.host.style.setProperty('--rolagem', `${top}px`);
    this.host.style.setProperty('--vista-h', `${h}px`);
    const v = this.vista();
    if (v.top !== top || v.h !== h) this.vista.set({ top, h });
  }

  /** Rola a folha até a fita (um terço abaixo do alto, onde se lê) e a faz entrar de novo, para o olho achar. */
  protected vai(p: Placed): void {
    const body = this.host.parentElement;
    if (!body) return;
    const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
    body.scrollTo({ top: Math.max(0, p.top - body.clientHeight / 3), behavior: calmo ? 'auto' : 'smooth' });
    this.fresh.set(null);
    requestAnimationFrame(() => this.fresh.set(p.b.id));
    this.host.querySelector<HTMLElement>(`.fita[data-fita="${p.b.id}"]`)?.focus({ preventScroll: true });
  }

  /**
   * Marca a primeira linha à vista no alto da folha (o "Marcar onde estou" do Mais, para quem não usa o mouse); já
   * marcada, abre o bilhete dela. O foco vai para a fita, que o Enter abre.
   */
  marcaNoAlto(): void {
    const f = this.frame();
    if (!f || !this.canMark()) return;
    // a linha mais de dentro no alto da folha à vista (como a do mouse, ver hoverAt), descendo até achar uma
    const box = f.root.getBoundingClientRect();
    const from = Math.max(box.top, f.top) + 6;
    let line = NaN;
    for (let y = from; y < from + 240 && Number.isNaN(line); y += 8) {
      for (const x of [box.left + 12, box.left + 48, box.left + box.width / 3]) {
        const el = (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>('[data-l]');
        if (el && f.root.contains(el) && Number.isFinite(Number(el.dataset['l']))) {
          line = Number(el.dataset['l']);
          break;
        }
      }
    }
    if (Number.isNaN(line)) return;
    const there = this.at(line);
    if (there) return this.abre(there.id);
    this.add(line);
    // o foco vai para a fita quando ela estiver desenhada (ver measure)
    this.focar = this.fresh();
  }
  private focar: string | null = null;

  /** A fita que está na linha `line`, se há uma. */
  at(line: number): Bookmark | null {
    return this.placed().find((p) => p.line === line)?.b ?? null;
  }

  /** A escala da folha na tela (a entrada da leitura cresce de 0,97): as medidas voltam ao tamanho de verdade. */
  private frame(): { body: HTMLElement; root: HTMLElement; top: number; scale: number } | null {
    const body = this.host.parentElement;
    const root = this.lines();
    if (!body || !root?.isConnected) return null;
    const box = body.getBoundingClientRect();
    return { body, root, top: box.top, scale: box.height / body.offsetHeight || 1 };
  }

  /** O meio da primeira linha de `el`, no alto da folha que rola. */
  private middleOf(el: HTMLElement, f: { body: HTMLElement; top: number; scale: number }): number {
    // a linha dentro de um card fechado (ou de outra coisa escondida): a fita fica no título dele
    let shown: HTMLElement | null = el;
    while (shown && shown.getClientRects().length === 0) shown = shown.parentElement?.closest<HTMLElement>('details')?.querySelector<HTMLElement>(':scope > summary') ?? null;
    const box = (shown ?? el).getBoundingClientRect();
    const look = getComputedStyle(shown ?? el);
    const zoom = ((shown ?? el) as { currentCSSZoom?: number }).currentCSSZoom ?? 1;
    const line = parseFloat(look.lineHeight) * zoom;
    const first = Number.isFinite(line) && line > 0 ? Math.min(line, box.height) : Math.min(box.height, 32);
    return (box.top - f.top + first / 2) / f.scale + f.body.scrollTop;
  }

  /** Onde cada fita fica agora. */
  private measure(): void {
    const f = this.frame();
    const list = this.bookmarks();
    if (!f || !list.length) {
      if (this.placed().length) this.placed.set([]);
      return;
    }
    const keys = this.keys();
    const lines = lineElements(f.root);
    const out: Placed[] = [];
    const taken = new Set<number>();
    for (const b of list) {
      const line = placeOf(b, keys);
      const el = line >= 0 ? elementFor(lines, line) : null;
      if (!el) continue;
      const top = Math.round(this.middleOf(el, f) * 2) / 2;
      // duas na mesma linha (o texto mudou por baixo): a segunda desce um pouco, para as duas se verem
      let at = top;
      while (taken.has(at)) at += 8;
      taken.add(at);
      out.push({ b, top: at, line });
    }
    // na ordem do texto (o Tab e o leitor de tela andam por ela), não na em que foram criadas
    out.sort((a, z) => a.top - z.top);
    const before = this.placed();
    if (before.length !== out.length || before.some((p, i) => p.b !== out[i].b || p.top !== out[i].top || p.line !== out[i].line)) this.placed.set(out);
    const focar = this.focar;
    if (focar && out.some((p) => p.b.id === focar)) {
      this.focar = null;
      afterNextRender(() => this.host.querySelector<HTMLElement>(`.fita[data-fita="${focar}"]`)?.focus({ preventScroll: true }), { injector: this.injector });
    }
    const g = this.ghost();
    if (g) this.hoverLine(g.line, f, elementFor(lines, g.line));
    this.olha(f.body);
  }

  /** A fantasma na linha sob o mouse, na altura `y` da tela. */
  private hoverAt(y: number): void {
    const f = this.frame();
    if (!f) return;
    const at = this.lineAt(y, f);
    if (!at) return this.ghost.set(null);
    this.hoverLine(at.line, f, at.el);
  }

  /**
   * O toque na margem na altura `y`: na linha marcada, abre o bilhete; na linha do convite (o segundo toque, ou o clique
   * com a fantasma do mouse já nela), marca; senão, mostra o convite, que some sozinho se ninguém tocar de novo.
   */
  private tocaMargem(y: number): void {
    const f = this.frame();
    const at = f && this.lineAt(y, f);
    if (!f || !at) return this.ghost.set(null);
    const there = this.at(at.line);
    if (there) return this.abre(there.id);
    clearTimeout(this.convite);
    if (this.ghost()?.line === at.line) return this.add(at.line);
    this.hoverLine(at.line, f, at.el);
    const g = this.ghost();
    if (!g) return;
    this.ghost.set({ ...g, toque: true });
    this.convite = setTimeout(() => this.ghost()?.toque && this.ghost.set(null), 4000);
  }
  private convite: ReturnType<typeof setTimeout> | undefined;

  /** A linha do texto na altura `y` da tela (o mouse ou o dedo podem estar na margem): a mais de dentro. */
  private lineAt(y: number, f: { root: HTMLElement }): { line: number; el: HTMLElement } | null {
    const box = f.root.getBoundingClientRect();
    if (y < box.top || y > box.bottom) return null;
    let el: HTMLElement | null = null;
    // o mouse pode estar na margem, ou no recuo de uma lista: procura a linha em alguns pontos da largura do texto
    for (const x of [box.left + 12, box.left + 48, box.left + box.width / 3]) {
      el = (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>('[data-l]') ?? null;
      if (el && f.root.contains(el)) break;
      el = null;
    }
    const line = Number(el?.dataset['l']);
    // no vão entre dois blocos (o ar de um título, de um widget), nenhuma linha: a fantasma some
    return el && Number.isFinite(line) ? { line, el } : null;
  }

  /** A fantasma na linha `line` (`el`, o elemento dela, que quem chama já achou; sem ele, nenhuma fantasma). */
  private hoverLine(line: number, f: { body: HTMLElement; top: number; scale: number }, el: HTMLElement | null): void {
    // a linha já marcada: a fita dela já está lá
    if (!el || this.placed().some((p) => p.line === line)) return this.ghost.set(null);
    const top = Math.round(this.middleOf(el, f) * 2) / 2;
    const g = this.ghost();
    if (!g || g.line !== line || g.top !== top) this.ghost.set({ line, top });
  }
}
