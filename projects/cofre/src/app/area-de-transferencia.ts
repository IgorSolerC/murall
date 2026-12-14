import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject, Injectable } from '@angular/core';
import { SERVICOS } from './servicos';

/** Quanto tempo até a área de transferência ser limpa. */
export const LIMPAR_COPIA_MS = 30_000;

/** Onde fica a hora da limpeza, para ela sobreviver a trancar (que recarrega a página). Só a hora, nunca o texto. */
export const CHAVE_DA_LIMPEZA = 'cofre:limpar-copia';

/**
 * A área de transferência do cofre (seção 10: "Copiar (limpa em 30 s)"), num lugar só para a página
 * inteira, para a limpeza sobreviver a fechar o item. O navegador só deixa escrever na área de
 * transferência com a página em foco, e quem copia uma senha costuma ir colar em outro app: lá, a senha
 * continua no Ctrl+V até a página voltar ao foco, e só então a limpeza acontece (conferido no Chrome: fora
 * de foco, a escrita é recusada ou nem termina). Trancar recarrega a página, então a hora da limpeza fica
 * no `sessionStorage` da aba (a segunda exceção da seção 7.4) e a página nova termina o serviço. Ler a
 * área de transferência é proibido (`Permissions-Policy`), então limpar é sobrescrever: se a pessoa copiou
 * outra coisa nesse meio-tempo, isso também some. O histórico do Windows (Win+V) guarda a sua própria
 * cópia, que nenhuma página alcança.
 */
@Injectable({ providedIn: 'root' })
export class AreaDeTransferencia {
  private readonly servicos = inject(SERVICOS);
  private readonly documento = inject(DOCUMENT);
  private readonly janela = this.documento.defaultView;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private pendente = false;
  /** Quando a limpeza deve acontecer (ms desde 1970), para limpar logo no foco mesmo se o timer atrasou em background. */
  private limparEm: number | null = null;
  /** Muda a cada cópia nova: uma limpeza antiga que termine depois não cancela a limpeza da cópia nova. */
  private geracao = 0;

  constructor() {
    const tentar = () => void this.limparSePendente();
    const aoFicarVisivel = () => {
      if (this.documento.visibilityState === 'visible') void this.limparSePendente();
    };
    this.janela?.addEventListener('focus', tentar);
    this.documento.addEventListener('visibilitychange', aoFicarVisivel);
    this.documento.addEventListener('pointerdown', tentar, { capture: true, passive: true });
    this.documento.addEventListener('keydown', tentar, { capture: true, passive: true });
    inject(DestroyRef).onDestroy(() => {
      if (this.timer) clearTimeout(this.timer);
      this.timer = null;
      this.janela?.removeEventListener('focus', tentar);
      this.documento.removeEventListener('visibilitychange', aoFicarVisivel);
      this.documento.removeEventListener('pointerdown', tentar, { capture: true });
      this.documento.removeEventListener('keydown', tentar, { capture: true });
    });
    // uma limpeza que a página anterior (antes de trancar) deixou por fazer
    const hora = Number(this.ler());
    if (hora) this.marcar(hora);
  }

  /** Copia e marca a limpeza para daqui a 30 segundos. */
  async copiar(texto: string): Promise<void> {
    await this.servicos.pagina.copiar(texto);
    this.geracao++;
    const hora = Date.now() + LIMPAR_COPIA_MS;
    this.gravar(String(hora));
    this.marcar(hora);
  }

  /** Tenta limpar; sem foco, fica para quando a página voltar. */
  async limparSePendente(): Promise<void> {
    if (!this.pendente && this.limparEm !== null && Date.now() >= this.limparEm) {
      if (this.timer) clearTimeout(this.timer);
      this.timer = null;
      this.pendente = true;
    }
    if (!this.pendente) return;
    const geracao = this.geracao;
    try {
      await this.servicos.pagina.copiar('');
      if (geracao !== this.geracao) return;
      this.pendente = false;
      this.limparEm = null;
      this.gravar(null);
    } catch {
      /* sem foco agora: tenta de novo no próximo focus ou gesto */
    }
  }

  get temLimpezaPendente(): boolean {
    return this.pendente;
  }

  private marcar(hora: number): void {
    if (this.timer) clearTimeout(this.timer);
    this.pendente = false;
    this.limparEm = hora;
    this.timer = setTimeout(
      () => {
        this.timer = null;
        this.pendente = true;
        void this.limparSePendente();
      },
      Math.max(0, hora - Date.now()),
    );
  }

  private ler(): string | null {
    try {
      return this.janela?.sessionStorage.getItem(CHAVE_DA_LIMPEZA) ?? null;
    } catch {
      return null;
    }
  }

  private gravar(hora: string | null): void {
    try {
      if (hora === null) this.janela?.sessionStorage.removeItem(CHAVE_DA_LIMPEZA);
      else this.janela?.sessionStorage.setItem(CHAVE_DA_LIMPEZA, hora);
    } catch {
      /* sem sessionStorage: a limpeza vale só enquanto a página não recarregar */
    }
  }
}

/**
 * O bilhete de quando algo é copiado: diz o que é verdade. A limpeza só acontece com o cofre na frente, e
 * no Windows o Win+V guarda uma cópia que o cofre não apaga.
 */
export function avisoDaCopia(oQue: string, agente: string): string {
  const copiado = /^senha/i.test(oQue) ? 'copiada' : 'copiado';
  const windows = /Windows/.test(agente) ? ' O histórico do Win+V guarda uma cópia.' : '';
  return `${oQue} ${copiado}. Sai do Ctrl+V depois de 30 s, quando o cofre estiver na frente.${windows}`;
}
