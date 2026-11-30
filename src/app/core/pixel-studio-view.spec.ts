import { STUDIO_VIEW_DEFAULT, STUDIO_VIEW_KEY, readStudioView, sanitizeStudioView, saveStudioView } from './pixel-studio-view';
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

  it('com o navegador sendo limpo (saiu da conta), nada se grava', () => {
    freezeStorage();
    saveStudioView({ ...STUDIO_VIEW_DEFAULT, cores: 'grandes' });
    expect(localStorage.getItem(STUDIO_VIEW_KEY)).toBeNull();
  });
});
