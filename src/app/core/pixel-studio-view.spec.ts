import { DOCK_BOTTOM, DOCK_SIDE, DOCK_SPLIT, MAP_BOTTOM, MAP_SIDE, PREVIEW, STUDIO_GROUPS_MAX, STUDIO_VIEW_DEFAULT, STUDIO_VIEW_KEY, StudioView, dockAtPoint, patchStudioView, previewZoom, readStudioView, rememberGroup, sanitizeStudioView, saveStudioView } from './pixel-studio-view';
import { freezeStorage, thawStorage } from './storage';

/** Como a pessoa deixou o ateliê arrumado (PLANO-ATELIE-LAYOUT.md). */
describe('a vista do ateliê', () => {
  beforeEach(() => localStorage.removeItem(STUDIO_VIEW_KEY));
  afterEach(() => {
    thawStorage();
    localStorage.removeItem(STUDIO_VIEW_KEY);
  });

  it('sem nada guardado, ou com o ilegível, vale o padrão', () => {
    expect(readStudioView()).toEqual(STUDIO_VIEW_DEFAULT);
    for (const raw of [null, 7, 'x', [], { cores: 'gigantes' }]) expect(sanitizeStudioView(raw)).withContext(JSON.stringify(raw)).toEqual(STUDIO_VIEW_DEFAULT);
    localStorage.setItem(STUDIO_VIEW_KEY, '{quebrado');
    expect(readStudioView()).toEqual(STUDIO_VIEW_DEFAULT);
  });

  it('guarda e volta como ficou; o campo que não serve não leva os outros', () => {
    saveStudioView({ ...STUDIO_VIEW_DEFAULT, cores: 'pequenas' });
    expect(readStudioView().cores).toBe('pequenas');
    expect(sanitizeStudioView({ cores: 'grandes', outro: 1 })).toEqual({ ...STUDIO_VIEW_DEFAULT, cores: 'grandes' });
  });

  it('as docas: o lugar de cada parte, o tamanho e a divisão, sempre dentro dos limites', () => {
    expect(STUDIO_VIEW_DEFAULT.lugar).toEqual({ cores: 'direita', camadas: 'embaixo' });
    expect(STUDIO_VIEW_DEFAULT.camadas).toBe('titulos');
    const v = sanitizeStudioView({
      lugar: { cores: 'esquerda', camadas: 'teto' },
      tam: { esquerda: 9999, direita: 10, embaixo: 180.6 },
      divisao: { esquerda: 0.05, direita: 2, embaixo: 'meio' },
      camadasAbertas: false,
    });
    expect(v.lugar).toEqual({ cores: 'esquerda', camadas: 'embaixo' });
    expect(v.tam).toEqual({ esquerda: DOCK_SIDE.max, direita: DOCK_SIDE.min, embaixo: 181 });
    expect(v.divisao).toEqual({ esquerda: DOCK_SPLIT.min, direita: DOCK_SPLIT.max, embaixo: STUDIO_VIEW_DEFAULT.divisao.embaixo });
    expect(v.camadasAbertas).toBeFalse();
    expect(sanitizeStudioView({ tam: { embaixo: -5 } }).tam.embaixo).toBe(DOCK_BOTTOM.min);
    expect(sanitizeStudioView({ camadas: 'miniaturas' }).camadas).toBe('miniaturas');
    expect(STUDIO_VIEW_DEFAULT.mapa).toEqual({ esquerda: null, direita: null, embaixo: null });
    expect(sanitizeStudioView({ mapa: { esquerda: 9999, direita: 12, embaixo: 'x' } }).mapa).toEqual({ esquerda: MAP_SIDE.max, direita: MAP_SIDE.min, embaixo: null });
    expect(sanitizeStudioView({ mapa: { embaixo: 100.4 } }).mapa.embaixo).toBe(MAP_BOTTOM.min);
    expect(sanitizeStudioView({ previa: false, reguas: false })).toEqual({ ...STUDIO_VIEW_DEFAULT, previa: false, reguas: false });
    expect(sanitizeStudioView({ previa: 'nao', reguas: 0 })).toEqual(STUDIO_VIEW_DEFAULT);
    for (const raw of [{ lugar: 3 }, { tam: [] }, { divisao: null }, { camadasAbertas: 'sim' }, { camadas: 'grandes' }, { tam: { esquerda: NaN, direita: Infinity } }])
      expect(sanitizeStudioView(raw)).withContext(JSON.stringify(raw)).toEqual(STUDIO_VIEW_DEFAULT);
  });

  it('a grade, os fios e as opções das ferramentas voltam como ficaram; a que não serve volta sozinha ao padrão', () => {
    const mine: StudioView = { ...STUDIO_VIEW_DEFAULT, grade: false, fios: false, pincel: 5, forma: 'redondo', pontilhado: 'impar', perfeito: true, mancha: false, cheia: true, simetria: 'ambas', grupos: [['Pele', true], ['Verdes', false]] };
    saveStudioView(mine);
    expect(readStudioView()).toEqual(mine);
    expect(sanitizeStudioView({ pincel: 99 }).pincel).toBe(16);
    expect(sanitizeStudioView({ pincel: -2 }).pincel).toBe(1);
    expect(sanitizeStudioView({ grade: 0, fios: 'nao', pincel: 'x', forma: 'oval', pontilhado: 1, perfeito: null, mancha: 'sim', cheia: [], simetria: 'torta', grupos: { Pele: true } })).toEqual(STUDIO_VIEW_DEFAULT);
    expect(sanitizeStudioView({ grupos: [['Pele', true], ['x'], 3, [4, true], ['Azuis', 'sim']] }).grupos).toEqual([['Pele', true]]);
  });

  it('os grupos recolhidos: o mexido por último no fim, esquecer tira, e há um limite', () => {
    const two = rememberGroup(rememberGroup([], 'Pele', true), 'Verdes', true);
    expect(rememberGroup(two, 'Pele', false)).toEqual([['Verdes', true], ['Pele', false]]);
    expect(rememberGroup(two, 'Pele', null)).toEqual([['Verdes', true]]);
    let many: StudioView['grupos'] = [];
    for (let i = 0; i <= STUDIO_GROUPS_MAX; i++) many = rememberGroup(many, 'g' + i, true);
    expect(many.length).toBe(STUDIO_GROUPS_MAX);
    expect(many[0][0]).toBe('g1');
  });

  it('guardar um pedaço não leva por cima o que outra aba ajustou', () => {
    patchStudioView({ grade: false });
    patchStudioView({ pincel: 3 });
    expect(readStudioView()).toEqual({ ...STUDIO_VIEW_DEFAULT, grade: false, pincel: 3 });
  });

  it('a prévia sem medida é a de sempre; com ela, anda de inteiro em inteiro, e o desenho grande segue a mão', () => {
    expect([16, 64, 112, 128].map((s) => previewZoom(s, null, 0))).toEqual([7, 1, 1, 112 / 128]);
    expect(previewZoom(16, 200, 600)).toBe(13);
    expect(previewZoom(16, 9999, 600)).toBe(37);
    expect(previewZoom(16, 1, 600)).toBe(3);
    expect(previewZoom(64, 1, 600)).toBe(1);
    // o de 128: livre no meio do caminho, e gruda perto do inteiro
    expect(previewZoom(128, 192, 600)).toBe(1.5);
    expect(previewZoom(128, 250, 600)).toBe(2);
    expect(previewZoom(128, 250, 252)).toBe(250 / 128);
    // um passo do teclado (8) sai do inteiro
    expect(previewZoom(128, 264, 600)).toBe(264 / 128);
    expect(previewZoom(128, 248, 600)).toBe(248 / 128);
    expect(previewZoom(256, 60, 600)).toBe(60 / 256);
    expect(sanitizeStudioView({ previaTam: 240.4 }).previaTam).toBe(240);
    expect(sanitizeStudioView({ previaTam: 1 }).previaTam).toBe(PREVIEW.min);
    for (const t of ['x', NaN, null, undefined]) expect(sanitizeStudioView({ previaTam: t }).previaTam).toBeNull();
  });

  it('soltar a pega: as faixas dos lados levam para os lados, a metade de baixo do meio leva para baixo', () => {
    expect(dockAtPoint(0.05, 0.5)).toBe('esquerda');
    expect(dockAtPoint(0.95, 0.1)).toBe('direita');
    expect(dockAtPoint(0.5, 0.8)).toBe('embaixo');
    expect(dockAtPoint(0.5, 0.2)).toBeNull();
    for (const [x, y] of [[-0.1, 0.5], [0.5, 1.2], [NaN, 0.5]]) expect(dockAtPoint(x, y)).toBeNull();
  });

  it('com o navegador sendo limpo (saiu da conta), nada se grava', () => {
    freezeStorage();
    saveStudioView({ ...STUDIO_VIEW_DEFAULT, cores: 'grandes' });
    expect(localStorage.getItem(STUDIO_VIEW_KEY)).toBeNull();
  });
});
