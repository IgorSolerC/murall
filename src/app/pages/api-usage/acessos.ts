import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { when } from '../../core/api-usage';
import { CloudAccount, CloudError } from '../../core/cloud-account';
import { normalizeCode } from '../../core/cloud-murals';
import { Busy } from '../../ui/busy';
import { ICON, IconModule } from '../../ui/icons';

/** Uma conta que pode usar a API das AIs, como a nuvem manda (`GET /v1/admin/acessos`). */
export interface AccessPerson {
  id: string;
  codigo: string;
  nome: string;
  /** Está em API_CODIGOS, no wrangler.toml: só sai de lá. */
  fixa: boolean;
  liberadaEm?: string;
  liberadaPor?: string;
}

export interface AccessList {
  /** API_CODIGOS tem `*`: todo mundo já pode. */
  todos: boolean;
  pessoas: AccessPerson[];
}

const text = (v: unknown): string => (typeof v === 'string' ? v : '');

/** A resposta da nuvem, conferida: o que não serve fica de fora (null se nem a lista vier). */
export function parseAccess(raw: unknown): AccessList | null {
  const r = raw as { todos?: unknown; pessoas?: unknown } | null;
  if (!r || typeof r !== 'object' || !Array.isArray(r.pessoas)) return null;
  const pessoas = r.pessoas.flatMap((p: Record<string, unknown>): AccessPerson[] => {
    if (!p || typeof p !== 'object' || !text(p['id']) || !text(p['codigo'])) return [];
    const at = text(p['liberadaEm']);
    const by = text(p['liberadaPor']);
    return [{ id: text(p['id']), codigo: text(p['codigo']), nome: text(p['nome']) || text(p['codigo']), fixa: p['fixa'] === true, ...(at ? { liberadaEm: at } : {}), ...(by ? { liberadaPor: by } : {}) }];
  });
  return { todos: r.todos === true, pessoas };
}

/** A frase de baixo do campo: o que aconteceu, ou o que deu errado e o que fazer. */
interface Note {
  text: string;
  bad: boolean;
}

/**
 * Quem usa a API das AIs (o MCP, os conectores e as chaves), no Uso das APIs: as contas fixas do wrangler.toml e
 * as que um admin liberou, presas ao id da conta (trocar de código não tira ninguém). Liberar é pelo código; tirar
 * para as chaves da pessoa na hora, sem apagá-las: liberada de novo, elas voltam a valer. Quem trava é a API.
 */
@Component({
  selector: 'app-uso-acessos',
  imports: [Busy, IconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="nota">
      @if (list()?.todos) {
        A configuração da API está aberta para todo mundo: qualquer conta já usa o MCP, os conectores e as chaves.
      } @else {
        Estas contas usam o MCP, os conectores e as chaves. Quem entra na lista vê Ajustes › Acessos depois de recarregar o Murall.
      }
    </p>

    @if (list(); as l) {
      @if (l.pessoas.length) {
        <ul class="pessoas">
          @for (p of l.pessoas; track p.id) {
            <li class="pessoa">
              <span class="quem">
                <span class="nome">{{ p.nome }}</span>
                <span class="codigo">{{ p.codigo }}</span>
              </span>
              <span class="origem">{{ origin(p) }}</span>
              @if (!p.fixa) {
                <button type="button" class="botao tirar" [disabled]="!!busy()" [appBusy]="busy() === p.id" (click)="remove(p)" [attr.aria-label]="'Tirar ' + p.nome + ' da lista'">
                  <lucide-icon [img]="RemoveIcon" [size]="16" aria-hidden="true" />
                  {{ busy() === p.id ? 'Tirando…' : 'Tirar' }}
                </button>
              }
            </li>
          }
        </ul>
      } @else {
        <p class="vazio">Ninguém na lista ainda.</p>
      }
    } @else if (failed()) {
      <p class="vazio" role="alert">
        Não deu para buscar a lista agora.
        <button type="button" class="botao" (click)="load()">
          <lucide-icon [img]="RetryIcon" [size]="16" aria-hidden="true" />
          Tentar de novo
        </button>
      </p>
    } @else {
      <div class="linhas-vazias" aria-hidden="true">
        <div class="esqueleto"></div>
        <div class="esqueleto"></div>
      </div>
    }

    <form class="liberar" (submit)="add($event)" novalidate>
      <label class="rotulo" for="acesso-codigo">Liberar uma conta</label>
      <div class="linha">
        <span class="campo" [class.erro]="note()?.bad">
          <input
            id="acesso-codigo"
            name="codigo"
            type="text"
            autocomplete="off"
            autocapitalize="characters"
            spellcheck="false"
            maxlength="12"
            placeholder="ABCD-1234"
            aria-describedby="acesso-codigo-msg"
            [attr.aria-invalid]="note()?.bad ? 'true' : null"
            [value]="typed()"
            (input)="typed.set($any($event.target).value)"
          />
        </span>
        <button type="submit" class="botao" [disabled]="!!busy() || !typed().trim()" [appBusy]="busy() === 'liberar'">
          <lucide-icon [img]="AddIcon" [size]="16" aria-hidden="true" />
          {{ busy() === 'liberar' ? 'Liberando…' : 'Liberar' }}
        </button>
      </div>
      <p class="msg" id="acesso-codigo-msg" [class.ruim]="note()?.bad" [attr.role]="note()?.bad ? 'alert' : 'status'">
        {{ note()?.text ?? 'O código da pessoa está em Ajustes › Conta, ou no endereço do mural dela.' }}
      </p>
    </form>
  `,
  styles: `
    @use '../../ui/paper-kit' as kit;

    :host {
      display: block;
    }
    .nota {
      max-width: 62ch;
      margin: 10px 0 0;
      color: var(--ink-2);
      font-family: var(--f-ui);
      font-size: 0.94rem;
      line-height: 1.4;
    }
    .botao {
      @include kit.botao-papel;
    }
    .pessoas {
      display: grid;
      grid-template-columns: minmax(0, auto) minmax(0, 1fr) auto;
      column-gap: 18px;
      margin: 14px 0 0;
      padding: 0;
      list-style: none;
    }
    /* cada linha herda as três colunas da lista: os códigos e as origens alinham entre as pessoas */
    .pessoa {
      display: grid;
      grid-column: 1 / -1;
      grid-template-columns: subgrid;
      align-items: center;
      min-height: 56px;
      padding: 6px 0;

      & + & {
        border-top: 1.5px dashed rgb(21 21 21 / 0.25);
      }
    }
    .quem {
      display: flex;
      align-items: baseline;
      flex-wrap: wrap;
      gap: 2px 10px;
      min-width: 0;
    }
    .nome {
      font-family: var(--f-label);
      font-weight: 800;
      font-size: 1.08rem;
      line-height: 1.15;
      overflow-wrap: anywhere;
    }
    .codigo {
      font-family: var(--f-label);
      font-weight: 700;
      font-size: 0.92rem;
      letter-spacing: 0.04em;
      font-variant-numeric: tabular-nums;
      color: var(--ink-2);
      white-space: nowrap;
    }
    .origem {
      color: var(--ink-2);
      font-family: var(--f-ui);
      font-size: 0.9rem;
      line-height: 1.25;
    }
    .tirar {
      grid-column: 3;
      justify-self: end;
    }
    .vazio {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px 16px;
      margin: 16px 0 0;
      font-family: var(--f-hand);
      font-size: 1.1rem;
    }
    .linhas-vazias {
      display: grid;
      gap: 12px;
      margin-top: 16px;
    }
    .esqueleto {
      height: 44px;
      border-radius: 2px;
      background: rgb(21 21 21 / 0.1);
    }
    .liberar {
      margin-top: 22px;
      padding-top: 18px;
      border-top: 2px solid var(--ink);
    }
    .rotulo {
      display: block;
      margin-bottom: 8px;
      font-family: var(--f-label);
      font-weight: 800;
      font-size: 1.02rem;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    .linha {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px 12px;
    }
    .campo {
      @include kit.campo;
      flex: 0 1 15rem;

      input {
        font-family: var(--f-label);
        font-weight: 700;
        letter-spacing: 0.06em;
        text-transform: uppercase;
      }
      &.erro {
        @include kit.campo-erro;
      }
    }
    .msg {
      min-height: 1.3em;
      margin: 8px 0 0;
      color: var(--ink-2);
      font-family: var(--f-ui);
      font-size: 0.9rem;
      line-height: 1.3;

      &.ruim {
        color: var(--red-deep);
      }
    }
    /* estreito: o nome e o código em cima, de onde veio embaixo, o Tirar à direita das duas linhas */
    @container (max-width: 560px) {
      .pessoas {
        grid-template-columns: minmax(0, 1fr) auto;
      }
      .quem {
        grid-column: 1;
      }
      .origem {
        grid-column: 1;
        grid-row: 2;
      }
      .tirar {
        grid-column: 2;
        grid-row: 1 / span 2;
      }
      .campo {
        flex-basis: 100%;
      }
    }
  `,
})
export class UsoAcessos {
  private readonly account = inject(CloudAccount);
  private gone = false;

  protected readonly list = signal<AccessList | null>(null);
  protected readonly failed = signal(false);
  protected readonly typed = signal('');
  /** O que está a caminho: 'liberar', ou o id de quem está saindo. */
  protected readonly busy = signal<string | null>(null);
  protected readonly note = signal<Note | null>(null);

  protected readonly AddIcon = ICON.adicionar;
  protected readonly RemoveIcon = ICON.tirar;
  protected readonly RetryIcon = ICON.atualizar;

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.gone = true));
    void this.load();
  }

  protected origin(p: AccessPerson): string {
    if (p.fixa) return 'Fixa na configuração da API';
    const at = p.liberadaEm ? when(p.liberadaEm, new Date()) : '';
    if (p.liberadaPor && at) return `Liberada por ${p.liberadaPor}, ${at}`;
    return at ? `Liberada ${at}` : 'Liberada';
  }

  protected async load(): Promise<void> {
    this.failed.set(false);
    try {
      const l = parseAccess(await this.account.request('/v1/admin/acessos'));
      if (this.gone) return;
      if (l) this.list.set(l);
      else this.failed.set(true);
    } catch {
      if (!this.gone) this.failed.set(true);
    }
  }

  protected async add(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) return;
    const code = normalizeCode(this.typed());
    if (!code) {
      this.note.set({ text: 'Um código tem 8 letras e números, como K7QF-M2XA.', bad: true });
      return;
    }
    this.busy.set('liberar');
    this.note.set(null);
    try {
      const res = await this.account.request<{ pessoa?: { nome?: string; fixa?: boolean }; nova?: boolean }>('/v1/admin/acessos', { method: 'POST', body: { codigo: code } });
      if (this.gone) return;
      const name = res?.pessoa?.nome || code;
      this.typed.set('');
      this.note.set({ text: res?.nova ? `${name} já pode usar o MCP.` : `${name} já estava na lista.`, bad: false });
      await this.load();
    } catch (e) {
      if (this.gone) return;
      const text =
        e instanceof CloudError && e.code === 'conta-nao-encontrada'
          ? `Nenhuma conta usa o código ${code}. Confira com a pessoa.`
          : e instanceof CloudError && e.status && e.status < 500 && e.message
            ? e.message
            : 'Não deu para liberar agora. Tente de novo.';
      this.note.set({ text, bad: true });
    } finally {
      if (!this.gone) this.busy.set(null);
    }
  }

  protected async remove(p: AccessPerson): Promise<void> {
    if (this.busy()) return;
    this.busy.set(p.id);
    this.note.set(null);
    try {
      await this.account.request(`/v1/admin/acessos/${encodeURIComponent(p.id)}`, { method: 'DELETE' });
      if (this.gone) return;
      this.note.set({ text: `${p.nome} saiu da lista. As chaves dela pararam; liberada de novo, voltam a valer.`, bad: false });
      await this.load();
    } catch (e) {
      if (this.gone) return;
      // já tinha saído (em outra aba, por outro admin): a lista de agora diz
      if (e instanceof CloudError && e.status === 404) await this.load();
      this.note.set({ text: e instanceof CloudError && e.status === 404 ? `${p.nome} já não estava na lista.` : `Não deu para tirar ${p.nome} agora. Tente de novo.`, bad: e instanceof CloudError ? e.status !== 404 : true });
    } finally {
      if (!this.gone) this.busy.set(null);
    }
  }
}
