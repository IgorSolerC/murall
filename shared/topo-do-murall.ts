/**
 * O topo do Murall em dados, num lugar só (PLANO-COFRE.md, 17.12 e 17.14): as partes do site e as cores delas, os bottons,
 * os desenhos deles e as seções das Anotações. O Murall monta o topo e a barra das Anotações com isto
 * (`src/app/ui/site-header.ts`, `src/app/core/areas.ts`, `src/app/ui/area-bar.ts`), e o cofre, o topo dele
 * (`projects/cofre/src/app/topo`): mudar aqui muda nos dois. O desenho mora ao lado, em
 * `shared/topo/_topo-do-murall.scss`, também dos dois.
 *
 * Só dados, sem nenhum import: é a única coisa de fora que o cofre pode usar, porque não traz código de
 * ninguém (a regra está em `projects/cofre/regras.test.mjs`).
 */

/** O endereço do Murall (as rotas dele são com `#`). */
export const MURALL_URL = 'https://murall.igorsc.com.br';

/** O endereço do cofre de senhas, uma origem só dele. */
export const COFRE_URL = 'https://cofre.murall.igorsc.com.br/';

/** O endereço completo de uma página do Murall, para quem está fora dele (o cofre). */
export function enderecoNoMurall(caminho: string): string {
  return `${MURALL_URL}/#${caminho}`;
}

/** Uma parte do site, no topo. */
export interface ParteDoSite {
  readonly area: 'anotacoes' | 'analises' | 'extras';
  readonly label: string;
  /**
   * A cor da parte (o nome da cartolina, `--stock-<cor>`): o fio de 4px dela no topo e o fio do nome da página
   * (`src/app/ui/page-title.ts`) são a mesma cor (PLANO-TOPO.md, T2).
   */
  readonly cor: 'amarelo' | 'rosa' | 'azul';
}

/**
 * As três partes do site, na ordem do topo. A terceira se chama Outros (PLANO-OUTROS.md): o Calendário, os Gastos,
 * o Cofre, o Pomodoro, as Pixel arts, os jogos e os números, que antes se dividiam entre as Utilidades e os Extras.
 * No código e nos endereços ela continua `extras` (`/extras/...`), para nenhum link guardado quebrar.
 */
export const PARTES_DO_SITE: readonly ParteDoSite[] = [
  { area: 'anotacoes', label: 'Anotações', cor: 'amarelo' },
  { area: 'analises', label: 'Análises', cor: 'rosa' },
  { area: 'extras', label: 'Outros', cor: 'azul' },
];

/** A parte de Outros, a do cofre: a volta da barra dele e das páginas de dentro dela. */
export const PARTE_OUTROS: ParteDoSite = PARTES_DO_SITE.find((p) => p.area === 'extras')!;

export interface SecaoDasAnotacoes {
  /** O pedaço do caminho depois de `/anotacoes`; vazio é o próprio mural. */
  readonly slug: string;
  readonly label: string;
}

/**
 * Mural, Kanban e Estudos, nesta ordem (o Calendário mudou para Outros; o Quadro livre virou o canvas, que mora no
 * mural, PLANO-CANVAS.md).
 */
export const SECOES_DAS_ANOTACOES: readonly SecaoDasAnotacoes[] = [
  { slug: '', label: 'Mural' },
  { slug: 'kanban', label: 'Kanban' },
  { slug: 'estudos', label: 'Flashcards' },
];

/** Um desenho de traço (o formato dos ícones Lucide): a lista de elementos do SVG, 24×24. */
export type Desenho = readonly (readonly [string, Readonly<Record<string, string>>])[];

/**
 * Os desenhos do topo, copiados dos ícones Lucide (os mesmos do acervo do Murall): os botões de você e as partes no pé
 * do celular (pela `area` de cada parte).
 */
export const DESENHOS = {
  /** A volta para Outros, na barra do cofre (a mesma seta da barra do Murall). Lucide ArrowLeft. */
  voltar: [
    ['path', { d: 'm12 19-7-7 7-7' }],
    ['path', { d: 'M19 12H5' }],
  ],
  /** O Perfil sem a foto (no cofre, que não tem a conta do Murall): uma pessoa. Lucide UserRound. */
  pessoa: [
    ['circle', { cx: '12', cy: '8', r: '5' }],
    ['path', { d: 'M20 21a8 8 0 0 0-16 0' }],
  ],
  /** As Anotações, no pé do celular. Lucide NotebookPen. */
  anotacoes: [
    ['path', { d: 'M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4' }],
    ['path', { d: 'M2 6h4' }],
    ['path', { d: 'M2 10h4' }],
    ['path', { d: 'M2 14h4' }],
    ['path', { d: 'M2 18h4' }],
    ['path', { d: 'M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z' }],
  ],
  /** As Análises, no pé do celular. Lucide Star. */
  analises: [
    [
      'path',
      {
        d: 'M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z',
      },
    ],
  ],
  /** Outros, no pé do celular. Lucide Shapes. */
  extras: [
    ['path', { d: 'M8.3 10a.7.7 0 0 1-.626-1.079L11.4 3a.7.7 0 0 1 1.198-.043L16.3 8.9a.7.7 0 0 1-.572 1.1Z' }],
    ['rect', { x: '3', y: '14', width: '7', height: '7', rx: '1' }],
    ['circle', { cx: '17.5', cy: '17.5', r: '3.5' }],
  ],
  /** Amigos. Lucide UsersRound. */
  amigos: [
    ['path', { d: 'M18 21a8 8 0 0 0-16 0' }],
    ['circle', { cx: '10', cy: '8', r: '5' }],
    ['path', { d: 'M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3' }],
  ],
  /** Ajustes. Lucide Settings. */
  ajustes: [
    [
      'path',
      {
        d: 'M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915',
      },
    ],
    ['circle', { cx: '12', cy: '12', r: '3' }],
  ],
} satisfies Record<string, Desenho>;

/** Um botton: o que é da pessoa e vale para todos os murais. */
export interface Botton {
  readonly id: 'perfil' | 'amigos' | 'ajustes';
  readonly label: string;
  readonly title: string;
  readonly caminho: string;
}

/** Os bottons, na ordem do topo. */
export const BOTTONS: readonly Botton[] = [
  { id: 'perfil', label: 'Perfil', title: 'Seu perfil', caminho: '/perfil' },
  { id: 'amigos', label: 'Amigos', title: 'Amigos', caminho: '/amigos' },
  { id: 'ajustes', label: 'Ajustes', title: 'Ajustes', caminho: '/ajustes' },
];
