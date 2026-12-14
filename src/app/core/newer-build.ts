import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { BUILD } from './build';
import { sawNewerBuild } from './keep-unknown';
import { freezeStorage, readText, writeText } from './storage';
import { SYNC_SCHEMA } from './sync-schema';

/**
 * A aba desatualizada (PLANO-ABA-VELHA.md). Uma aba aberta antes de um deploy (ou uma versão guardada pelo service
 * worker) continua sendo usada depois que uma build mais nova abriu, aqui ou em outro aparelho. Há dois casos:
 *
 * - **build mais nova, mesmo formato**: a aba segue trabalhando e gravando. Ela só passa a ser "a velha"
 *   (`sawNewerBuild`): o que grava leva junto o que a build nova pôs e ela não conhece (core/keep-unknown.ts), e a
 *   build nova converte o que precisar quando abrir (core/migrations.ts). Nada de aviso.
 * - **formato mais novo** (`SYNC_SCHEMA`, core/sync-schema.ts): uma mudança que a aba velha não sabe guardar sem
 *   estragar. Ela para de gravar (`freezeStorage`) e recarrega, uma vez por formato; se a pessoa está nela (a aba à
 *   vista), não recarrega à força: a folha `app-outdated` cobre o site e pede para recarregar.
 *
 * Os sinais: cada site marca a build e o formato dele neste navegador na subida (`markBuild` e `markFormat`, em
 * main.ts), e o mural da nuvem diz a build e o formato de quem o gravou (ver core/cloud-sync.ts).
 */

/** A build mais nova que já abriu neste navegador (sai na limpeza do Sair: começa com `meu-mural:`). */
export const BUILD_SEEN_KEY = 'meu-mural:build';
/** O formato mais novo que já abriu neste navegador. */
export const FORMAT_SEEN_KEY = 'meu-mural:formato';
/** Até que formato esta aba já recarregou por causa da trava (no sessionStorage: é só desta aba). */
export const TRIED_KEY = 'meu-mural:recarregou-formato';

function positive(text: string | null): number {
  const n = Number(text);
  return Number.isInteger(n) && n > 0 ? n : 0;
}

/** A build mais nova que já abriu neste navegador (0: nenhuma marcada). */
export function seenBuild(): number {
  return positive(readText(BUILD_SEEN_KEY));
}

/** O formato mais novo que já abriu neste navegador (0: nenhum marcado). */
export function seenFormat(): number {
  return positive(readText(FORMAT_SEEN_KEY));
}

/**
 * Na subida (main.ts, depois da limpeza): marca esta build como a mais nova que abriu aqui, se for; se já abriu uma
 * mais nova, esta é a velha (`sawNewerBuild`). Devolve a mais nova que já tinha aberto. A marca também trava as abas
 * de antes da build 1359, que não sabem guardar o que não conhecem e recarregam ao vê-la.
 */
export function markBuild(build = BUILD): number {
  const seen = seenBuild();
  if (seen < build) writeText(BUILD_SEEN_KEY, String(build));
  else if (seen > build) sawNewerBuild();
  return seen;
}

/** Na subida: marca o formato desta build, se for o mais novo. Devolve o mais novo que já tinha aberto. */
export function markFormat(format = SYNC_SCHEMA): number {
  const seen = seenFormat();
  if (seen < format) writeText(FORMAT_SEEN_KEY, String(format));
  return seen;
}

/** Até que formato esta aba já recarregou. */
function tried(): number {
  try {
    return positive(sessionStorage.getItem(TRIED_KEY));
  } catch {
    return 0;
  }
}

export type NewerOutcome = 'nao' | 'recarregando' | 'ja-tentou';

/**
 * Um formato mais novo que o desta build foi visto (`format`): para de gravar e recarrega, uma vez por aba e por
 * formato. Devolve o que aconteceu ('ja-tentou': a página recarregada ainda é a velha, sem rede ou com o servidor
 * ainda na versão de antes; ela fica parada, e quem chamou avisa).
 */
export function newerFormatSeen(format: number, opts: { reload?: () => void; current?: number } = {}): NewerOutcome {
  const current = opts.current ?? SYNC_SCHEMA;
  if (!Number.isInteger(format) || format <= current) return 'nao';
  sawNewerBuild();
  freezeStorage();
  if (tried() >= format) return 'ja-tentou';
  try {
    // direto, e não pelo `writeText`: a trava acabou de congelar o armazenamento, e esta marca é justamente o que
    // impede a página de recarregar sem fim (é só desta aba, começa com meu-mural: e sai na limpeza do Sair)
    sessionStorage.setItem(TRIED_KEY, String(format));
  } catch {
    // sem sessionStorage, não há como saber se já tentou: não recarrega, para não girar sem fim
    return 'ja-tentou';
  }
  (opts.reload ?? (() => location.reload()))();
  return 'recarregando';
}

/**
 * O lado do app da trava: ouve as marcas de outra aba e diz quando esta não pode mais ser usada (`blocked`, que a
 * folha `app-outdated` mostra). A sincronização chama `seen` e `formatSeen` com o que veio no mural da nuvem.
 */
@Injectable({ providedIn: 'root' })
export class NewerBuild {
  /** Recarregar a página (trocado nos testes). */
  reload = () => location.reload();
  /** A aba está escondida (ninguém nela): pode recarregar sem interromper ninguém (trocado nos testes). */
  hidden = (): boolean => typeof document !== 'undefined' && document.visibilityState === 'hidden';
  /** O formato mais novo que trava esta aba (null: ela segue). */
  readonly blocked = signal<number | null>(null);

  constructor() {
    if (typeof window === 'undefined') return;
    const heard = (ev: StorageEvent) => {
      try {
        if (ev.storageArea && ev.storageArea !== localStorage) return;
      } catch {
        return;
      }
      if (ev.newValue === null) return;
      if (ev.key === BUILD_SEEN_KEY) this.seen(Number(ev.newValue));
      else if (ev.key === FORMAT_SEEN_KEY) this.formatSeen(Number(ev.newValue));
    };
    // travada e à vista: quando a pessoa sai da aba, ela recarrega sozinha (uma vez), e volta já na versão nova
    const away = () => {
      const format = this.blocked();
      if (format !== null && this.hidden()) newerFormatSeen(format, { reload: () => this.reload() });
    };
    window.addEventListener('storage', heard);
    document.addEventListener('visibilitychange', away);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('storage', heard);
      document.removeEventListener('visibilitychange', away);
    });
    // a subida já viu (main.ts) e não recarregou: já tinha tentado nesta aba
    if (seenFormat() > SYNC_SCHEMA) this.formatSeen(seenFormat());
  }

  /** Uma build mais nova foi vista (neste navegador ou na nuvem): esta aba é a velha, e segue. Devolve se é. */
  seen(build: number): boolean {
    if (!Number.isInteger(build) || build <= BUILD) return false;
    sawNewerBuild();
    return true;
  }

  /**
   * Um formato mais novo foi visto: esta aba para de gravar. Escondida, recarrega (uma vez); à vista, ou se já
   * recarregou e ainda é a velha, trava com a folha. Devolve se travou.
   */
  formatSeen(format: number): boolean {
    if (!Number.isInteger(format) || format <= SYNC_SCHEMA) return false;
    sawNewerBuild();
    freezeStorage();
    if (this.hidden() && newerFormatSeen(format, { reload: () => this.reload() }) === 'recarregando') return true;
    if ((this.blocked() ?? 0) < format) this.blocked.set(format);
    return true;
  }
}
