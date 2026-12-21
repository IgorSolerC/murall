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

/** Uma fita de fora da vista, presa na beirada do alto (`acima`) ou do pé. */
interface Longe {
  lado: 'acima' | 'abaixo';
  p: Placed;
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

/**
 * A faixa de cada beirada da folha à vista que é da fita presa (a altura dela, 22px, e o alvo do toque): a fita da linha
 * que chega nela já conta como de fora da vista.
 */
const BEIRADA = 32;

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
    <!-- o trecho a que se chegou pela fita presa: acende uma vez na cor dela e apaga -->
    @if (aceso(); as a) {
      <span class="acende" aria-hidden="true" [attr.data-jeito]="a.jeito" [style.top.px]="a.top" [style.left.px]="a.left" [style.width.px]="a.width" [style.height.px]="a.height"></span>
    }
    @for (p of placed(); track p.b.id) {
      <button
        type="button"
        class="fita"
        [class.nova]="p.b.id === fresh()"
        [class.na-beirada]="naBeirada().has(p.b.id)"
        [class.chegou]="p.b.id === chegou()"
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
    @if (ghost(); as g) {
      <button type="button" class="fita fantasma" [class.convite]="g.toque" tabindex="-1" aria-hidden="true" [attr.data-jeito]="paperOf({ color: nextColor() })" [style.top.px]="g.top" title="Marcar esta linha" (click)="add(g.line)">
        <span class="cetim"></span>
      </button>
    }
    <!-- as de fora da vista: a mais perto acima, pendurada no alto da folha, e a mais perto abaixo, subindo do pé; tocar
         rola até ela. O trilho é sticky: quem as segura na beirada é o navegador, no mesmo passo em que rola o texto -->
    <div class="trilho">
      @for (l of longe(); track l.lado + l.p.b.id) {
        <button
          type="button"
          class="fita longe"
          [class.acima]="l.lado === 'acima'"
          animate.enter="entra"
          animate.leave="sai"
          [attr.data-jeito]="paperOf(l.p.b)"
          [attr.aria-label]="(l.lado === 'acima' ? 'Ir para o marca-página acima: ' : 'Ir para o marca-página abaixo: ') + labelOf(l.p)"
          [title]="l.p.b.note || (l.lado === 'acima' ? 'Marca-página acima' : 'Marca-página abaixo')"
          (click)="vai(l.p)"
        >
          <span class="cetim" aria-hidden="true"></span>
        </button>
      }
    </div>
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
  /** O pedaço da folha à vista: a rolagem e a altura dela (a altura vai para o CSS, onde fica a fita do pé). */
  private vista = { top: 0, h: -1 };
  /**
   * As fitas de fora da vista: a mais perto de cada lado. Quem as segura na beirada é o trilho sticky (o navegador, no
   * mesmo passo da rolagem); esta conta só diz qual fita fica lá, e só muda quando outra fita sai ou entra na vista.
   */
  protected readonly longe = signal<readonly Longe[]>([], { equal: (a, b) => a.length === b.length && a.every((x, i) => x.lado === b[i].lado && x.p === b[i].p) });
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
      // um bloco que entra ou sai da folha depois (as reações que chegam da nuvem, a fita da voz): vigia e mede de novo
      const filhos = new MutationObserver(() => {
        const r = this.lines();
        if (r) this.vigia(r);
        this.measure();
      });
      filhos.observe(body, { childList: true });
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
      const hover = matchMedia('(hover: hover) and (pointer: fine)');
      let frame = 0;
      let lastY = 0;
      // o mouse está sobre a folha (a fantasma acompanha a rolagem só enquanto ele está nela)
      let dentro = false;
      const segue = () => {
        if (!frame) frame = requestAnimationFrame(() => ((frame = 0), this.hoverAt(lastY)));
      };
      const move = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse' || !hover.matches || !this.canMark()) return;
        dentro = true;
        lastY = e.clientY;
        // com o botão apertado (selecionando um trecho), a fantasma não fica seguindo o arrasto
        if (e.buttons) {
          cancelAnimationFrame(frame);
          frame = 0;
          if (this.ghost() && !this.ghost()?.toque) this.ghost.set(null);
          return;
        }
        segue();
      };
      const leave = (e: PointerEvent) => {
        // o navegador também avisa "saiu" quando a peça sob o mouse se redesenha (sem destino): só some se saiu mesmo
        const under = document.elementFromPoint(e.clientX, e.clientY);
        if (under && body.contains(under)) return;
        dentro = false;
        cancelAnimationFrame(frame);
        frame = 0;
        this.ghost.set(null);
      };
      // a rolagem: qual fita fica presa em cada beirada (o lugar dela é do trilho sticky, não desta conta); e, com o mouse
      // parado sobre a folha, a fantasma vai para a linha que passou a estar debaixo dele (senão ia embora com o texto)
      const scroll = () => {
        this.olha(body);
        if (dentro && !this.ghost()?.toque) segue();
      };
      body.addEventListener('scroll', scroll, { passive: true });
      this.olha(body);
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
        filhos.disconnect();
        cancelAnimationFrame(fim);
        palco.removeEventListener('animationend', assentou);
        palco.removeEventListener('transitionend', assentou);
        cancelAnimationFrame(frame);
        clearTimeout(this.convite);
        clearTimeout(this.apagaAceso);
        this.largaChegada();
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
   * carrega): crescer em cima empurra o texto sem mudar o tamanho dele, e as fitas têm de ir junto. E o que vem depois
   * dele (as reações que chegam da nuvem, a fita da voz): muda a altura do que rola, e com ela o caminho do trilho.
   */
  private vigia(root: HTMLElement): void {
    const ro = this.ro;
    const body = this.host.parentElement;
    if (!ro || !body) return;
    ro.observe(root);
    for (let el: Element | null = root; el && el !== body; el = el.parentElement) {
      for (let sib = el.previousElementSibling; sib; sib = sib.previousElementSibling) ro.observe(sib);
    }
    for (const filho of body.children) if (filho !== this.host) ro.observe(filho);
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
        this.ondeCabe(box, id);
        const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
        box.scrollIntoView({ block: 'nearest', behavior: calmo ? 'auto' : 'smooth' });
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

  /**
   * O bilhete abre logo abaixo da primeira linha do trecho marcado, para ela continuar à vista (quem marca quer ler onde
   * parou); sem lugar embaixo na folha à vista, abre logo acima; sem lugar nos dois, embaixo, e a folha rola até ele.
   * Direto no elemento, antes de ele aparecer: nada pula de um lado para o outro.
   */
  private ondeCabe(box: HTMLElement, id: string): void {
    const f = this.frame();
    const p = this.placed().find((x) => x.b.id === id);
    if (!f || !p) return;
    const el = elementFor(lineElements(f.root), p.line);
    const look = el && getComputedStyle(el);
    const zoom = (el as { currentCSSZoom?: number } | null)?.currentCSSZoom ?? 1;
    const linha = look ? parseFloat(look.lineHeight) * zoom : NaN;
    const alto = el ? Math.min(Number.isFinite(linha) && linha > 0 ? linha : 24, el.getBoundingClientRect().height || 24) : 24;
    // da fita (no meio da linha) até a beirada da linha, mais um respiro
    const meia = alto / 2 / f.scale + 6;
    const h = box.offsetHeight;
    const vistaTopo = f.body.scrollTop;
    const vistaPe = vistaTopo + f.body.clientHeight;
    const cabeEmbaixo = p.top + meia + h <= vistaPe - 8;
    const cabeEmCima = p.top - meia - h >= vistaTopo + 8;
    const cima = !cabeEmbaixo && cabeEmCima;
    box.dataset['lado'] = cima ? 'cima' : 'baixo';
    box.style.setProperty('--bilhete-y', cima ? `calc(-100% - ${meia}px)` : `${meia}px`);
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

  /**
   * A folha rolou (ou mudou de tamanho): qual fita fica presa em cada beirada. Nada aqui mexe na posição de nada (o
   * trilho é sticky); só a altura da vista, quando muda, vai para o CSS (a fita do pé fica nela).
   */
  private olha(body: HTMLElement): void {
    const top = body.scrollTop;
    const h = body.clientHeight;
    if (h !== this.vista.h) this.host.style.setProperty('--vista-h', `${h}px`);
    this.vista = { top, h };
    const list = this.placed();
    const out: Longe[] = [];
    const naBeirada = new Set<string>();
    if (h > 0 && list.length) {
      let acima: Placed | null = null;
      let abaixo: Placed | null = null;
      for (const p of list) {
        const cima = p.top < top + BEIRADA;
        const pe = p.top > top + h - BEIRADA;
        if (cima && (!acima || p.top > acima.top)) acima = p;
        if (pe && (!abaixo || p.top < abaixo.top)) abaixo = p;
      }
      // a fita da linha que chegou na faixa da beirada (ainda à vista) cede o lugar à presa, que já a mostra; só a que
      // está presa (duas linhas seguidas na faixa: a outra continua na linha dela)
      if (acima && acima.top > top - 10) naBeirada.add(acima.b.id);
      if (abaixo && abaixo.top < top + h + 10) naBeirada.add(abaixo.b.id);
      if (acima) out.push({ lado: 'acima', p: acima });
      if (abaixo) out.push({ lado: 'abaixo', p: abaixo });
    }
    this.longe.set(out);
    this.naBeirada.set(naBeirada);
  }
  /** As fitas da linha que estão na faixa de uma beirada: somem enquanto a presa as mostra (nunca uma sobre a outra). */
  protected readonly naBeirada = signal<ReadonlySet<string>>(new Set(), { equal: (a, b) => a.size === b.size && [...a].every((x) => b.has(x)) });

  /**
   * A camada das fitas tem a altura do que rola menos a da vista: o trilho sticky só anda dentro dela, e assim chega ao
   * fim da folha sem aumentar a rolagem. Medida sem a própria camada (que senão seguraria a altura velha quando o
   * texto encolhe).
   */
  private alturaDaCamada(body: HTMLElement): void {
    const antes = this.host.style.height;
    this.host.style.height = '0px';
    const alto = `${Math.max(0, body.scrollHeight - body.clientHeight)}px`;
    this.host.style.height = alto === antes ? antes : alto;
    // o sticky se prende na beirada de dentro do recuo da folha (o padding dela): o trilho sobe esse recuo, para a fita
    // ficar na beirada de verdade
    const recuo = getComputedStyle(body).paddingTop;
    if (this.host.style.getPropertyValue('--recuo') !== recuo) this.host.style.setProperty('--recuo', recuo);
  }

  /**
   * Rola a folha até a fita (um terço abaixo do alto, onde se lê). O sinal de chegada (a fita que dá um toque para fora e
   * o trecho que acende) espera a rolagem parar: tocado antes, ele acontecia com a fita ainda fora da vista.
   */
  protected vai(p: Placed): void {
    const body = this.host.parentElement;
    if (!body) return;
    const id = p.b.id;
    const alvo = Math.round(Math.max(0, Math.min(p.top - body.clientHeight / 3, body.scrollHeight - body.clientHeight)));
    this.host.querySelector<HTMLElement>(`.fita[data-fita="${id}"]`)?.focus({ preventScroll: true });
    this.largaChegada();
    if (Math.abs(body.scrollTop - alvo) < 2) return this.chega(id);
    let feito = false;
    const chegou = () => {
      if (feito) return;
      feito = true;
      this.largaChegada();
      this.chega(id);
    };
    // o fim da rolagem (`scrollend`); sem ele (o Safari antigo), a rolagem que fica quieta por um instante; e, se nada
    // disso vier, uma folga maior que uma rolagem suave
    body.addEventListener('scrollend', chegou, { once: true });
    let quieta: ReturnType<typeof setTimeout> | undefined;
    const rolou = () => {
      clearTimeout(quieta);
      quieta = setTimeout(chegou, 150);
    };
    const semFim = !('onscrollend' in window);
    if (semFim) {
      body.addEventListener('scroll', rolou, { passive: true });
      rolou();
    }
    const folga = setTimeout(chegou, 1600);
    this.largaChegada = () => {
      body.removeEventListener('scrollend', chegou);
      body.removeEventListener('scroll', rolou);
      clearTimeout(quieta);
      clearTimeout(folga);
      this.largaChegada = () => undefined;
    };
    const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
    body.scrollTo({ top: alvo, behavior: calmo ? 'auto' : 'smooth' });
  }
  /** Desiste da chegada que esperava a rolagem (outra fita tocada, a leitura fechada). */
  private largaChegada: () => void = () => undefined;

  /** O trecho que acende ao chegar numa fita: onde ele está na folha e a cor da fita. */
  protected readonly aceso = signal<{ id: string; top: number; left: number; width: number; height: number; jeito: string } | null>(null);
  private apagaAceso: ReturnType<typeof setTimeout> | undefined;

  /**
   * Chegou na fita `id`: ela dá um toque para fora e o trecho marcado acende uma vez na cor dela e apaga (o gesto do
   * "chegou" do Kanban: uma vez, para o olho achar onde ela foi).
   */
  private chega(id: string): void {
    const f = this.frame();
    const p = this.placed().find((x) => x.b.id === id);
    if (!f || !p) return;
    const el = elementFor(lineElements(f.root), p.line);
    const box = el?.getBoundingClientRect();
    const folha = f.body.getBoundingClientRect();
    // a rolagem parou noutro lugar (a pessoa rolou no meio do caminho): a linha não está à vista, nada acende
    if (!box || box.bottom <= folha.top || box.top >= folha.bottom) return;
    clearTimeout(this.apagaAceso);
    this.aceso.set(null);
    this.chegou.set(null);
    // (no quadro seguinte: tocar de novo na mesma fita refaz o gesto)
    requestAnimationFrame(() => {
      this.chegou.set(id);
      if (box && box.height > 0)
        this.aceso.set({
          id,
          top: (box.top - f.top) / f.scale + f.body.scrollTop,
          left: (box.left - folha.left) / f.scale,
          width: box.width / f.scale,
          height: box.height / f.scale,
          jeito: this.paperOf(p.b),
        });
      this.apagaAceso = setTimeout(() => (this.aceso.set(null), this.chegou.set(null)), 1400);
    });
  }
  /** A fita a que se acabou de chegar (o toque para fora). */
  protected readonly chegou = signal<string | null>(null);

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
      this.longe.set([]);
      return;
    }
    this.alturaDaCamada(f.body);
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
    // com o bilhete aberto, a fantasma não disputa o olho com ele
    if (!f || this.aberto()) return this.ghost.set(null);
    const at = this.lineAt(y, f);
    if (!at) {
      // no vão entre dois blocos (o ar de um título, de um parágrafo), ela fica onde estava se está ali do lado do
      // mouse: nada pisca ao descer pelo texto. Longe dele (a folha rolou e levou a linha) ou fora do texto, some
      const g = this.ghost();
      const naTela = g ? f.top + (g.top - f.body.scrollTop) * f.scale : NaN;
      if (!(Math.abs(naTela - y) <= 40)) this.ghost.set(null);
      return;
    }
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
