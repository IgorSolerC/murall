import { reducedMotion } from '../core/motion';

/** O abrir: a curva física do site, que chega quase lá cedo e assenta devagar. */
const ABRE = 360;
const CURVA_ABRE = 'cubic-bezier(0.22, 1, 0.36, 1)';
/** O fechar, um tanto mais curto: quem volta ao texto quer o texto. */
const FECHA = 300;
const CURVA_FECHA = 'cubic-bezier(0.65, 0, 0.35, 1)';
/** O que sobra no fim do fechar (a anotação mudou de altura, a janela mudou de tamanho): um ajuste curto. */
const ASSENTA = 180;

/** A anotação, a folha da escrita e o trilho de pé (fora da ficha, mas filho dela: anda com ela). */
export type PecasDoLado = { artigo: HTMLElement; lado: HTMLElement | null; trilho: HTMLElement | null };
type Lugar = { artigo: DOMRect; trilho: DOMRect | null };

const aVista = (el: HTMLElement | null): el is HTMLElement => !!el && el.getClientRects().length > 0;
const anda = (dx: number, dy: number): string => (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 ? 'none' : `translate3d(${dx}px, ${dy}px, 0)`);
/** A folha ao lado da anotação (de 1180px), e não por cima dela (no celular, e com duas abertas). */
const aoLado = (artigo: DOMRect, lado: DOMRect): boolean => lado.left >= artigo.right - 1;

/**
 * A folha ao lado da escrita (a Cartolina, o Kanban, os Flashcards) entrando e saindo (PLANO-EDITAR-NA-LEITURA.md, R4).
 * O dono, 13/dez: a animação "bem bugada" — abrindo, a anotação espremia num quadro e crescia; fechando, a folha sumia
 * e a anotação encolhia aos pulos (a largura da leitura andava, e o texto se rearrumava a cada quadro).
 *
 * Agora o texto se rearruma uma vez só, escondido: abrindo, no primeiro quadro, com a folha atrás da anotação no lugar
 * dela (o mesmo papel, o contorno não muda); fechando, no último, com a folha já atrás. No caminho, só translação (no
 * compositor): a anotação desliza para o lugar novo, a folha sai de trás dela (ou volta para trás), e o trilho de pé
 * acompanha a beirada. Abaixo de 1180px a folha cobre a ficha, e só aparece e some.
 */
export class FolhaAoLadoMotion {
  private correndo: Animation[] = [];
  private promovidos: HTMLElement[] = [];
  /** O fim do fechar, esperando as peças chegarem atrás da anotação. */
  private aoFechar: (() => void) | null = null;
  /** Onde a anotação e o trilho estavam com a folha fechada: o fechar volta para lá. */
  private fechada: Lugar | null = null;
  /** Onde o fechar deixou cada uma (para o ajuste do fim). */
  private chegada: Lugar | null = null;

  /** Sem pedido de menos movimento, e com animações no navegador. */
  static pode(): boolean {
    return !reducedMotion() && typeof Element.prototype.animate === 'function';
  }

  /** A folha está voltando para trás da anotação (ainda à vista). */
  get fechando(): boolean {
    return this.aoFechar !== null;
  }

  /** Para tudo onde está, sem terminar o fechar: a escrita acabou, ou a leitura saiu. */
  para(): void {
    this.aoFechar = null;
    this.chegada = null;
    this.limpa();
  }

  /** Antes de abrir: onde a anotação está, com a folha fechada. */
  medeFechada(artigo: HTMLElement, trilho: HTMLElement | null): void {
    this.limpa();
    this.fechada = { artigo: artigo.getBoundingClientRect(), trilho: aVista(trilho) ? trilho.getBoundingClientRect() : null };
  }

  /** Aberta (já desenhada no lugar novo): cada peça parte de onde estava. */
  abre(p: PecasDoLado): void {
    const antes = this.fechada;
    if (!aVista(p.lado) || !antes) return;
    const a = p.artigo.getBoundingClientRect();
    const s = p.lado.getBoundingClientRect();
    if (!aoLado(a, s)) {
      this.vai(p.lado, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], 260, CURVA_ABRE);
      return;
    }
    const dx = antes.artigo.left - a.left;
    const dy = antes.artigo.top - a.top;
    const vao = Math.max(0, s.left - a.right);
    this.vai(p.artigo, [{ transform: anda(dx, dy) }, { transform: 'none' }], ABRE, CURVA_ABRE);
    // a folha parte completamente atrás da anotação (alinhada à beirada direita atual dela: a.right + dx), evitando
    // que um pedaço em branco apareça sobrando quando a anotação encolhe ao abrir a folha ao lado
    this.vai(p.lado, [{ transform: anda(Math.min(0, a.right + dx - s.right), dy) }, { transform: 'none' }], ABRE, CURVA_ABRE);
    if (aVista(p.trilho) && antes.trilho) {
      const t = p.trilho.getBoundingClientRect();
      // o trilho (filho da anotação) parte colado à beirada direita da anotação e desliza junto com a folha
      this.vai(p.trilho, [{ transform: anda(a.right + vao - t.left, antes.trilho.top - t.top - dy) }, { transform: 'none' }], ABRE, CURVA_ABRE);
    }
    // o que está escrito na folha chega depois do papel, sem brigar com o texto que se mexe
    for (const c of p.lado.children) this.vai(c as HTMLElement, [{ opacity: 0 }, { opacity: 1 }], 220, 'linear', 90);
    this.depoisDoPeso(Math.abs(antes.artigo.width - a.width) >= 1 ? 2 : 1);
  }

  /**
   * Segura a animação no ponto de partida até o quadro de layout passar (1 rAF quando a largura não muda; 2 rAFs se
   * houve rearranjo pesado), e limpa o will-change ao terminar.
   */
  private depoisDoPeso(quadros = 1): void {
    const estes = this.correndo;
    for (const x of estes) x.pause();
    let foi = false;
    const anda = (): void => {
      if (foi) return;
      foi = true;
      if (this.correndo === estes) {
        for (const x of estes) x.play();
        void Promise.all(estes.map((x) => x.finished)).then(
          () => {
            if (this.correndo === estes) this.limpa();
          },
          () => undefined,
        );
      }
    };
    let n = 0;
    const quadro = (): void => {
      if (++n < quadros) requestAnimationFrame(quadro);
      else anda();
    };
    requestAnimationFrame(quadro);
    // sem quadros (a janela coberta), andam assim mesmo
    setTimeout(anda, 300);
  }

  /** Trocou de parte com a folha aberta: só o miolo, num esmaecer curto. */
  troca(lado: HTMLElement | null): void {
    const corpo = lado?.querySelector<HTMLElement>(':scope > .lado-corpo');
    if (aVista(corpo ?? null)) corpo!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'linear' });
  }

  /**
   * Fechando: a folha volta para trás da anotação e a anotação desliza para onde estava, ainda na largura de aberta.
   * Chegando, `fim` fecha de vez (e quem chama, desenhado o fechado, chama `assenta`).
   */
  fecha(p: PecasDoLado, fim: () => void): boolean {
    const alvo = this.fechada;
    if (!aVista(p.lado) || !alvo) return false;
    // de onde cada peça está agora (no meio do abrir, inclusive) para o lugar de fechada
    const visto = [p.artigo, p.lado, p.trilho].map((el) => (aVista(el) ? el.getBoundingClientRect() : null));
    this.limpa();
    const a = p.artigo.getBoundingClientRect();
    const s = p.lado.getBoundingClientRect();
    const de = (el: HTMLElement, i: number): [number, number] => {
      const v = visto[i];
      const r = el.getBoundingClientRect();
      return v ? [v.left - r.left, v.top - r.top] : [0, 0];
    };
    const [ax, ay] = de(p.artigo, 0);
    const [sx, sy] = de(p.lado, 1);
    if (!aoLado(a, s)) {
      this.vai(p.lado, [{ opacity: 1, transform: anda(sx, sy) }, { opacity: 0, transform: 'translateY(10px)' }], 200, CURVA_FECHA, 0, 'forwards');
    } else {
      const dx = alvo.artigo.left - a.left;
      const dy = alvo.artigo.top - a.top;
      const vao = Math.max(0, s.left - a.right);
      this.vai(p.artigo, [{ transform: anda(ax, ay) }, { transform: anda(dx, dy) }], FECHA, CURVA_FECHA, 0, 'forwards');
      this.vai(p.lado, [{ transform: anda(sx, sy) }, { transform: anda(Math.min(0, a.right + dx - s.right), dy) }], FECHA, CURVA_FECHA, 0, 'forwards');
      if (aVista(p.trilho) && alvo.trilho) {
        const t = p.trilho.getBoundingClientRect();
        const [tx, ty] = de(p.trilho, 2);
        this.vai(p.trilho, [{ transform: anda(tx, ty) }, { transform: anda(a.right + vao - t.left, alvo.trilho.top - t.top - dy) }], FECHA, CURVA_FECHA, 0, 'forwards');
      }
      for (const c of p.lado.children) this.vai(c as HTMLElement, [{ opacity: 1 }, { opacity: 0 }], 150, 'linear', 0, 'forwards');
      this.chegada = alvo;
    }
    this.aoFechar = fim;
    const estes = this.correndo;
    void Promise.all(estes.map((x) => x.finished)).then(
      () => {
        // um abrir no meio do caminho trocou as animações: este fechar não termina mais
        if (this.correndo !== estes || this.aoFechar !== fim) return;
        this.aoFechar = null;
        fim();
      },
      () => undefined,
    );
    return true;
  }

  /** Abriu de novo no meio do fechar: as peças voltam pelo mesmo caminho. */
  volta(): void {
    this.aoFechar = null;
    this.chegada = null;
    const estes = this.correndo;
    for (const x of estes) x.reverse();
    void Promise.all(estes.map((x) => x.finished)).then(
      () => {
        if (this.correndo === estes) this.limpa();
      },
      () => undefined,
    );
  }

  /**
   * Fechada (já desenhada como era): as peças saem do lugar em que o fechar as segurou. Se a anotação não ficou bem
   * ali (mudou de altura escrevendo, a janela mudou de tamanho), o resto do caminho é curto.
   */
  assenta(p: PecasDoLado | null): void {
    const chegou = this.chegada;
    this.chegada = null;
    this.limpa();
    if (!p || !chegou) return;
    const a = p.artigo.getBoundingClientRect();
    const dx = chegou.artigo.left - a.left;
    const dy = chegou.artigo.top - a.top;
    this.vai(p.artigo, [{ transform: anda(dx, dy) }, { transform: 'none' }], ASSENTA, CURVA_ABRE);
    if (aVista(p.trilho) && chegou.trilho) {
      const t = p.trilho.getBoundingClientRect();
      this.vai(p.trilho, [{ transform: anda(chegou.trilho.left - t.left - dx, chegou.trilho.top - t.top - dy) }, { transform: 'none' }], ASSENTA, CURVA_ABRE);
    }
  }

  private vai(el: HTMLElement, quadros: Keyframe[], duration: number, easing: string, delay = 0, fill: FillMode = 'backwards'): void {
    if (quadros.every((q) => (q['transform'] ?? 'none') === 'none' && q['opacity'] === undefined)) return;
    const prop = quadros.some((q) => q['transform'] !== undefined) ? 'transform' : 'opacity';
    if (!this.promovidos.includes(el)) {
      el.style.willChange = prop;
      this.promovidos.push(el);
    }
    this.correndo.push(el.animate(quadros, { duration, easing, delay, fill }));
  }

  private limpa(): void {
    for (const x of this.correndo) x.cancel();
    this.correndo = [];
    for (const el of this.promovidos) el.style.willChange = '';
    this.promovidos = [];
  }
}
