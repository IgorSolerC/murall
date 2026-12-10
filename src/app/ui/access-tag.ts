import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { accessSummary } from '../core/access';
import { CloudAccount } from '../core/cloud-account';
import { SharedGroupsStore } from '../core/shared-groups-store';
import { ICON, IconModule } from './icons';
import { PersonPhoto } from './person-photo';

/**
 * Quem vê o grupo, sem abrir nada (PLANO-COMPARTILHAR.md, 4.3): um controle de tinta na barra do mural e do
 * Kanban, ao lado da engrenagem, com as fotos de quem está (até três) e o resumo curto ("Com Ana e Bia",
 * "De Ana · você edita"). Tocar abre a engrenagem na parte Compartilhar. Só aparece quando o grupo não é
 * só seu: o estado de sempre não ganha marca (regra do dono: estado raro não ganha ícone em lugar nobre).
 */
@Component({
  selector: 'app-access-tag',
  imports: [IconModule, PersonPhoto],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.vazia]': '!view()' },
  template: `
    @if (view(); as v) {
      <button type="button" class="tinta etiqueta" [class.sem-rostos]="!v.faces.length" aria-haspopup="dialog" [attr.aria-label]="v.line + ' Abrir Compartilhar.'" [title]="v.line" (click)="open.emit()">
        @if (v.faces.length) {
          <span class="rostos" aria-hidden="true">
            @for (p of v.faces; track p.codigo) {
              <app-person-photo class="rosto" [code]="p.codigo" [name]="p.nome" [face]="p.foto" />
            }
          </span>
        } @else {
          <lucide-icon class="icone-publico" [img]="PublicIcon" [size]="16" aria-hidden="true" />
        }
        <span class="texto" aria-hidden="true">{{ v.short }}</span>
        @if (v.tiny) {
          <span class="texto-curto" aria-hidden="true">{{ v.tiny }}</span>
        }
      </button>
    }
  `,
  styles: `
    :host {
      display: contents;
    }
    /* um controle da barra como os vizinhos (o .tinta da .pasta, a voz do pé): as fotos no lugar do desenho, sem
       papel, sem giro e sem sombra (PLANO-HEADER.md) */
    .etiqueta {
      gap: 8px;
      max-width: 260px;
      padding-left: 6px;
    }
    .etiqueta.sem-rostos {
      gap: 6px;
      padding-left: 10px;
    }
    .icone-publico {
      display: inline-flex;
      flex: none;
    }
    .rostos {
      display: inline-flex;
      flex: none;
    }
    .rosto {
      --foto: 24px;
    }
    .rosto + .rosto {
      margin-left: -8px;
    }
    .texto {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .texto-curto {
      display: none;
    }
    @media (max-width: 560px) {
      .texto {
        display: none;
      }
      /* no celular, só os rostos: o público (e o grupo sem ninguém) ainda dizem o que são */
      .texto-curto {
        display: inline;
      }
      .etiqueta {
        padding-right: 6px;
      }
    }
  `,
})
export class AccessTag {
  /** O grupo aberto, pelo nome que ele tem no mural. */
  readonly name = input<string | null>(null);
  readonly open = output<void>();

  protected readonly PublicIcon = ICON.publica;
  private readonly groups = inject(SharedGroupsStore);
  private readonly account = inject(CloudAccount);

  protected readonly view = computed(() => {
    const g = this.groups.ofCategory(this.name());
    if (!g) return null;
    const me = this.account.account()?.codigo ?? null;
    const s = accessSummary({ me: g.papel, meCode: me, ownerName: g.dono.nome, members: g.membros, public: g.publico });
    const people = [g.dono, ...g.membros].filter((p) => p.codigo !== me);
    // o que fica escrito no celular, onde a etiqueta mostra só os rostos
    const tiny = g.publico ? 'Público' : people.length ? null : s.short;
    return { ...s, faces: people.slice(0, 3), tiny };
  });
}
