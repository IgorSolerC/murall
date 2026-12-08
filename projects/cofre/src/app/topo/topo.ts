import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BOTTONS, DESENHOS, type Desenho, MURALL_URL, PARTES_DO_SITE, PARTE_OUTROS, enderecoNoMurall } from '../../../../../shared/topo-do-murall';

/** O desenho de cada botão de você: o Perfil sem a foto (o cofre não tem a conta do Murall) é uma pessoa. */
const DESENHO_DO_BOTTON: Record<(typeof BOTTONS)[number]['id'], Desenho> = { perfil: DESENHOS.pessoa, amigos: DESENHOS.amigos, ajustes: DESENHOS.ajustes };

/** O tamanho dos desenhos nos botões de você, e o traço de 2px em qualquer tamanho (como o acervo do Murall). */
const TAMANHO = 20;
const TRACO = (2 * 24) / TAMANHO;

/**
 * O topo do cofre (PLANO-COFRE.md, 17.14; PLANO-OUTROS.md; PLANO-TOPO.md, T6): o mesmo do Murall, com Outros aberto e, embaixo,
 * a volta para Outros, como nas páginas de dentro dela no Murall. Os textos, os links e os desenhos vêm de
 * `shared/topo-do-murall.ts`, e o desenho
 * de `shared/topo/_topo-do-murall.scss`, os mesmos do topo do Murall: os dois nunca se desencontram.
 *
 * O que depende da conta do Murall fica de fora, porque o cofre não tem o login dele e não deve ter: a
 * foto do Perfil vira uma pessoa, Amigos fica sem o número de novidades, e não há o botão de adicionar.
 * À direita da fileira, o logo do Cofre, como os logos das seções do Murall.
 *
 * Todo link aqui sai do cofre: são links comuns para o Murall, na mesma aba, e sair tranca o cofre (o
 * `pagehide` do Trancador).
 */
@Component({
  selector: 'cofre-topo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="topo">
      <!-- Murall: o mural (a pincel, na parede) de tudo ("all", um recorte de revista colado por cima) -->
      <a class="marca" [href]="murall" rel="noreferrer" aria-label="Murall"
        ><span class="mur" aria-hidden="true">Mur</span><span class="all" aria-hidden="true"><span class="recorte">ALL</span></span></a
      >

      <!-- as partes do site; o cofre mora em Outros -->
      <nav class="partes" aria-label="Partes do site">
        <ul>
          @for (p of partes; track p.area) {
            <li>
              <a class="parte" [href]="p.href" rel="noreferrer" [class.on]="p.on" [style.--cor]="p.cor">{{ p.label }}</a>
            </li>
          }
        </ul>
      </nav>

      <!-- você: o que vale para todos os murais -->
      <nav class="voce" aria-label="Você">
        @for (b of bottons; track b.id) {
          <a class="botao-voce" [class.amigos]="b.id === 'amigos'" [href]="b.href" rel="noreferrer" [title]="b.title">
            <svg
              class="desenho"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              [attr.width]="tamanho"
              [attr.height]="tamanho"
              fill="none"
              stroke="currentColor"
              [attr.stroke-width]="traco"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              @for (n of b.desenho; track $index) {
                @switch (n[0]) {
                  @case ('path') {
                    <path [attr.d]="n[1]['d']" />
                  }
                  @case ('circle') {
                    <circle [attr.cx]="n[1]['cx']" [attr.cy]="n[1]['cy']" [attr.r]="n[1]['r']" />
                  }
                }
              }
            </svg>
            <span class="legenda">{{ b.label }}</span>
          </a>
        }
      </nav>
    </div>

    <!-- o pé do celular, como no Murall: a doca com as três partes (Outros aberta) e Amigos (PLANO-TOPO.md, T4 e T6) -->
    <nav class="pe" aria-label="Partes do site">
      @for (p of partes; track p.area) {
        <a class="pe-parte" [href]="p.href" rel="noreferrer" [class.on]="p.on" [style.--cor]="p.cor">
          <span class="pilula">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" [attr.stroke-width]="tracoPe" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              @for (n of p.desenho; track $index) {
                @switch (n[0]) {
                  @case ('path') {
                    <path [attr.d]="n[1]['d']" />
                  }
                  @case ('circle') {
                    <circle [attr.cx]="n[1]['cx']" [attr.cy]="n[1]['cy']" [attr.r]="n[1]['r']" />
                  }
                  @case ('rect') {
                    <rect [attr.x]="n[1]['x']" [attr.y]="n[1]['y']" [attr.width]="n[1]['width']" [attr.height]="n[1]['height']" [attr.rx]="n[1]['rx']" />
                  }
                }
              }
            </svg>
          </span>
          <span class="pe-nome">{{ p.label }}</span>
        </a>
      }
      <!-- Amigos desce para o pé, como no Murall -->
      <a class="pe-parte" [href]="amigos.href" rel="noreferrer">
        <span class="pilula">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" [attr.stroke-width]="tracoPe" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            @for (n of amigos.desenho; track $index) {
              @switch (n[0]) {
                @case ('path') {
                  <path [attr.d]="n[1]['d']" />
                }
                @case ('circle') {
                  <circle [attr.cx]="n[1]['cx']" [attr.cy]="n[1]['cy']" [attr.r]="n[1]['r']" />
                }
              }
            }
          </svg>
        </span>
        <span class="pe-nome">{{ amigos.label }}</span>
      </a>
    </nav>

    <!-- embaixo do topo, como a barra das páginas de dentro de Outros no Murall: a volta e o logo do Cofre -->
    <div class="indice">
      <nav class="secoes" aria-label="Voltar">
        <a class="secao volta" [href]="outros.href" rel="noreferrer">
          <svg
            class="seta"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            @for (n of voltar; track $index) {
              <path [attr.d]="n[1]['d']" />
            }
          </svg>
          {{ outros.label }}
        </a>
      </nav>
      <div class="pagina">
        <!-- o logo do Cofre: a porta de um cofre de aço, com o disco do segredo -->
        <span class="logo-cofre" aria-hidden="true">
          <span class="disco"></span>
          <span class="nome">Cofre</span>
        </span>
      </div>
    </div>
  `,
  styleUrl: './topo.scss',
})
export class Topo {
  protected readonly murall = MURALL_URL + '/';
  protected readonly tamanho = TAMANHO;
  protected readonly traco = TRACO;
  protected readonly partes = PARTES_DO_SITE.map((p) => ({
    area: p.area,
    label: p.label,
    href: enderecoNoMurall('/' + p.area),
    on: p.area === 'extras',
    cor: `var(--stock-${p.cor})`,
    desenho: DESENHOS[p.area] as Desenho,
  }));
  /** O traço de 2px nos desenhos de 19px do pé. */
  protected readonly tracoPe = (2 * 24) / 19;
  protected readonly bottons = BOTTONS.map((b) => ({ ...b, href: enderecoNoMurall(b.caminho), desenho: DESENHO_DO_BOTTON[b.id] }));
  /** Amigos, no pé do celular. */
  protected readonly amigos = this.bottons.find((b) => b.id === 'amigos')!;
  /** A volta para Outros, a parte onde o cofre mora, com a seta da barra do Murall. */
  protected readonly outros = { label: PARTE_OUTROS.label, href: enderecoNoMurall('/' + PARTE_OUTROS.area) };
  protected readonly voltar = DESENHOS.voltar;
}
