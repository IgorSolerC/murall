import { scopeOf } from '../ui/drag-pile';
import { carriesFiles } from '../ui/image-pixels';
import { SPRING_MS } from './wall-drag';

/**
 * Soltar arquivos do computador numa parede de pastas (PLANO-SOLTAR-IMAGENS.md, rodada 3; o mural de anotações,
 * PLANO-SOLTAR-NOTAS.md): o mesmo que se vê arrastando uma obra da própria parede (pages/wall-drag.ts), com o arrastar
 * do navegador. O alvo debaixo do ponteiro acende (`data-alvo`: uma pasta, um pedaço do caminho, uma aba ou a parede da
 * pasta aberta), a etiqueta amarela de marca-texto (`.arrasto-dica`, ui/_arrasto.scss) diz para onde vai, e parar em
 * cima de uma pasta (ou de uma aba) abre ela. A parede decide o que fazer com os arquivos.
 */
export interface WallFileDropConfig {
  /** A página: os alvos ficam dentro dela. */
  host: HTMLElement;
  /** Se soltar vale agora (sem uma folha aberta por cima, por exemplo). */
  on: () => boolean;
  /** A parede da pasta aberta (o alvo de quando não se está em cima de uma pasta): o elemento que acende. */
  wall: () => HTMLElement | null;
  /** O elemento de onde a etiqueta copia o escopo dos estilos. */
  scope: () => Element | null;
  /** A pasta aberta (null: a raiz). */
  openFolder: () => string | null;
  /** O nome de uma pasta viva, ou null; e o da raiz ("a galeria"; no mural, muda com a aba). */
  folderName: (id: string) => string | null;
  rootName: string | (() => string);
  /** As abas que também são alvo (o mural de anotações): a debaixo do ponteiro, e abrir uma parando em cima. */
  tabs?: {
    at: (hit: Element) => { el: HTMLElement; key: string; name: string; open: boolean } | null;
    open: (key: string) => void;
  };
  /**
   * O arquivo deste tipo serve? (O navegador só diz o tipo de cada um enquanto se arrasta, e às vezes nem isso: o tipo
   * vazio costuma servir.)
   */
  accepts: (type: string) => boolean;
  /**
   * Por que não dá para soltar ali (a etiqueta diz, e o navegador mostra o "não"), ou null. `n`: quantos servem (0:
   * nenhum dos que se arrasta). `folder` e `tab`: o lugar.
   */
  refuse?: (n: number, folder: string | null, tab: string | null) => string | null;
  /** O que se diz de `n` arquivos indo para `where` ("Trazer 3 imagens para Bichos"). */
  label: (n: number, where: string) => string;
  /** Parou em cima de uma pasta ou de um pedaço do caminho: abre ela (null: a raiz). */
  open: (id: string | null) => void;
  /** Soltou: os arquivos, a pasta (null: a raiz) e a aba (null: a aberta). */
  drop: (files: FileList, folder: string | null, tab: string | null) => void;
}

interface Target {
  el: HTMLElement;
  folder: string | null;
  /** A aba em cima da qual se está (a raiz dela), com o nome. */
  tab?: { key: string; name: string };
  /** O que abre parando em cima (undefined: nada): a pasta (null: a raiz) ou a aba. */
  spring?: { folder: string | null } | { tab: string };
}

export class WallFileDrop {
  private target: Target | null = null;
  private tip: HTMLElement | null = null;
  private springTimer: ReturnType<typeof setTimeout> | undefined;
  private springFor: string | undefined = undefined;
  /** O último ponto do ponteiro (a parede troca embaixo dele quando uma pasta abre). */
  private at = { x: 0, y: 0 };
  /** Quantos dos arquivos arrastados servem (o navegador que não diz os tipos no meio, como o Safari, conta como um). */
  private count = 0;
  /** O arrasto nasceu na própria página (uma imagem de uma ficha também diz que traz arquivos): não é do computador. */
  private inside = false;
  /**
   * Quantos elementos da página o arrasto entrou e não saiu: chega a 0 só quando ele sai da página (o Safari manda o
   * dragleave de um filho para outro sem dizer para onde).
   */
  private depth = 0;

  constructor(private readonly cfg: WallFileDropConfig) {
    const host = cfg.host;
    const over = (e: DragEvent) => this.over(e);
    const enter = (e: DragEvent) => {
      if (this.brings(e)) this.depth++;
      this.over(e);
    };
    const leave = (e: DragEvent) => {
      if (!this.brings(e)) return;
      // saiu da página (e não só de um filho dela para outro)
      this.depth = Math.max(0, this.depth - 1);
      if (!this.depth) this.clear();
    };
    const drop = (e: DragEvent) => this.dropped(e);
    // (o ponteiro só anda solto fora de um arrasto: o que foi cancelado no começo, ou perdeu o elemento no meio, não
    // manda o dragend)
    const loose = () => {
      this.inside = false;
      removeEventListener('pointermove', loose);
    };
    const start = () => {
      this.inside = true;
      addEventListener('pointermove', loose);
    };
    const end = () => {
      loose();
      this.clear();
    };
    host.addEventListener('dragenter', enter);
    host.addEventListener('dragover', over);
    host.addEventListener('dragleave', leave);
    host.addEventListener('drop', drop);
    document.addEventListener('dragstart', start);
    // o Esc no meio do arrasto, ou soltar fora da janela
    document.addEventListener('dragend', end);
    document.addEventListener('drop', end);
    this.off = () => {
      host.removeEventListener('dragenter', enter);
      host.removeEventListener('dragover', over);
      host.removeEventListener('dragleave', leave);
      host.removeEventListener('drop', drop);
      document.removeEventListener('dragstart', start);
      loose();
      document.removeEventListener('dragend', end);
      document.removeEventListener('drop', end);
      this.clear();
    };
  }

  /** Larga tudo (a página saiu). */
  readonly off: () => void;

  /** O arrasto traz arquivos do computador. */
  private brings(e: DragEvent): boolean {
    return !this.inside && carriesFiles(e.dataTransfer);
  }

  /** A imagem da própria página arrastada: não entra, nem abre no lugar do site. */
  private hush(e: DragEvent): void {
    if (e.defaultPrevented || !carriesFiles(e.dataTransfer)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'none';
  }

  private over(e: DragEvent): void {
    if (!this.brings(e)) {
      this.hush(e);
      return;
    }
    // (sem o preventDefault, soltar abriria o arquivo no lugar do site: quando não vale, o navegador mostra o "não";
    // o ateliê aberto, que tem o soltar dele, já disse o que vale)
    const taken = e.defaultPrevented;
    e.preventDefault();
    if (!this.cfg.on()) {
      if (e.dataTransfer && !taken) e.dataTransfer.dropEffect = 'none';
      this.clear();
      return;
    }
    // (o navegador só diz o tipo de cada arquivo, não qual, enquanto se arrasta: contam os que servem)
    const items = Array.from(e.dataTransfer?.items ?? []).filter((i) => i.kind === 'file');
    const fit = items.filter((i) => this.cfg.accepts(i.type)).length;
    this.count = fit || (this.cfg.refuse && items.length ? 0 : items.length || 1);
    this.at = { x: e.clientX, y: e.clientY };
    const ok = this.follow(e.target instanceof Element ? e.target : null);
    if (e.dataTransfer) e.dataTransfer.dropEffect = ok ? 'copy' : 'none';
  }

  /** O alvo de agora: o elemento debaixo do ponteiro (o do evento; depois de abrir uma pasta, o do ponto). Vale soltar? */
  private follow(under: Element | null = null): boolean {
    const next = this.targetAt(under ?? document.elementFromPoint(this.at.x, this.at.y));
    const no = next ? this.refusal(next) : null;
    // (o lugar que não aceita não acende: só a etiqueta diz por quê; parar em cima dele ainda abre, para chegar a outro)
    const lit = next && no === null ? next : null;
    if (lit?.el !== this.target?.el || lit?.folder !== this.target?.folder) {
      this.target?.el.removeAttribute('data-alvo');
      lit?.el.setAttribute('data-alvo', '');
      this.target = lit;
    }
    const tip = this.ensureTip();
    if (tip) {
      tip.hidden = !next;
      if (next) {
        const where = next.tab ? next.tab.name : next.folder ? (this.cfg.folderName(next.folder) ?? this.rootName()) : this.rootName();
        // (o leitor de tela lê de novo a cada mudança: só quando o texto muda)
        const text = no ?? this.cfg.label(this.count, where);
        if (tip.textContent !== text) tip.textContent = text;
        const w = tip.offsetWidth;
        const h = tip.offsetHeight;
        tip.style.translate = `${Math.max(8, Math.min(this.at.x + 18, innerWidth - w - 8))}px ${Math.min(this.at.y + 22, innerHeight - h - 8)}px`;
      }
    }
    this.springTo(next?.spring);
    return lit !== null;
  }

  /** Parado em cima de uma pasta, de um pedaço do caminho ou de uma aba: depois de um tempo, abre. */
  private springTo(spring: Target['spring']): void {
    const key = spring && ('tab' in spring ? `aba:${spring.tab}` : `pasta:${spring.folder ?? ''}`);
    if (key === this.springFor) return;
    clearTimeout(this.springTimer);
    this.springFor = key;
    if (!spring) return;
    this.springTimer = setTimeout(() => {
      this.springFor = undefined;
      if ('tab' in spring) this.cfg.tabs?.open(spring.tab);
      else this.cfg.open(spring.folder);
      // a parede trocou embaixo do ponteiro: o alvo é refeito quando ela desenhar
      requestAnimationFrame(() => requestAnimationFrame(() => this.tip && this.follow()));
    }, SPRING_MS);
  }

  private rootName(): string {
    return typeof this.cfg.rootName === 'string' ? this.cfg.rootName : this.cfg.rootName();
  }

  private refusal(t: Target): string | null {
    return this.cfg.refuse?.(this.count, t.folder, t.tab?.key ?? null) ?? null;
  }

  /** O alvo debaixo do ponteiro: um pedaço do caminho, uma pasta, uma aba, ou a parede da pasta aberta. */
  private targetAt(hit: Element | null): Target | null {
    if (!hit || !this.cfg.host.contains(hit)) return null;
    const open = this.cfg.openFolder();
    const crumb = hit.closest<HTMLElement>('app-folder-path [data-caminho]');
    if (crumb) {
      const id = crumb.dataset['caminho'] || null;
      if (id && !this.cfg.folderName(id)) return null;
      return { el: crumb, folder: id, spring: id === open ? undefined : { folder: id } };
    }
    const card = hit.closest<HTMLElement>('app-folder-card[data-pasta]');
    if (card) {
      const id = card.dataset['pasta']!;
      return this.cfg.folderName(id) ? { el: card, folder: id, spring: { folder: id } } : null;
    }
    const tab = this.cfg.tabs?.at(hit);
    if (tab) return { el: tab.el, folder: null, tab: { key: tab.key, name: tab.name }, spring: tab.open ? undefined : { tab: tab.key } };
    const wall = this.cfg.wall();
    return wall ? { el: wall, folder: open } : null;
  }

  private dropped(e: DragEvent): void {
    if (!this.brings(e)) {
      this.hush(e);
      return;
    }
    e.preventDefault();
    if (!this.cfg.on()) {
      this.clear();
      return;
    }
    const target = this.targetAt(e.target instanceof Element ? e.target : document.elementFromPoint(e.clientX, e.clientY));
    const files = e.dataTransfer?.files;
    this.clear();
    if (target && files?.length) this.cfg.drop(files, target.folder, target.tab?.key ?? null);
  }

  private ensureTip(): HTMLElement | null {
    if (this.tip) return this.tip;
    const scope = this.cfg.scope();
    if (!scope) return null;
    const tip = document.createElement('div');
    for (const a of scopeOf(scope)) tip.setAttribute(a, '');
    tip.className = 'arrasto-dica';
    tip.setAttribute('role', 'status');
    tip.hidden = true;
    this.cfg.host.append(tip);
    this.tip = tip;
    return tip;
  }

  private clear(): void {
    this.depth = 0;
    clearTimeout(this.springTimer);
    this.springFor = undefined;
    this.target?.el.removeAttribute('data-alvo');
    this.target = null;
    this.tip?.remove();
    this.tip = null;
  }
}
