import { lookKey } from './category-looks';
import { FOLDER_DECORS, NOTE_FOLDER_VIEWS, PIXEL_FOLDER_VIEWS, WISH_FOLDER_VIEWS, folderLookKey, patchFolderLook, revertedFolderLook, sameFolderLook, sanitizeFolderLook, viewsOfGroup } from './folder-looks';
import { GROUP_VIEWS, wishFolderGroup } from './mural-config';
import { PIXEL_FOLDER_GROUP } from './pixel-gallery';
import { TEMPLATE_FOLDER_GROUP } from './note-templates';

/** O visual das pastas (PLANO-PASTAS-CUSTOMIZADAS.md, 2): o catálogo e o saneamento do que vem guardado. */
describe('o visual das pastas (core/folder-looks.ts)', () => {
  it('as cópias das vistas e do grupo da galeria batem com as de verdade (o folder-looks não as importa, por causa do ciclo)', () => {
    expect([...NOTE_FOLDER_VIEWS]).toEqual([...GROUP_VIEWS]);
    expect(viewsOfGroup(lookKey(PIXEL_FOLDER_GROUP))).toBe(PIXEL_FOLDER_VIEWS);
  });

  it('cada grupo tem as vistas dele: anotações, Wishlist, galeria; as mini-pastas dos templates, nenhuma', () => {
    expect(viewsOfGroup('estudos')).toBe(NOTE_FOLDER_VIEWS);
    expect(viewsOfGroup('')).toBe(NOTE_FOLDER_VIEWS);
    expect(viewsOfGroup(lookKey(wishFolderGroup('jogos')))).toBe(WISH_FOLDER_VIEWS);
    expect(viewsOfGroup(lookKey(TEMPLATE_FOLDER_GROUP))).toEqual([]);
  });

  it('guarda só o que este site conhece, sem a manilha (a de sempre)', () => {
    expect(sanitizeFolderLook({ color: 'azul', decor: 'costura', view: 'lista' }, 'estudos')).toEqual({ color: 'azul', decor: 'costura', view: 'lista' });
    expect(sanitizeFolderLook({ color: 'manilha' }, 'estudos')).toBeUndefined();
    expect(sanitizeFolderLook({ color: 'neon', decor: 'purpurina', view: 'mosaico', outro: 1 }, 'estudos')).toBeUndefined();
    expect(sanitizeFolderLook('azul', 'estudos')).toBeUndefined();
    expect(sanitizeFolderLook([{ color: 'azul' }], 'estudos')).toBeUndefined();
  });

  it('a vista tem de ser uma das do grupo da pasta', () => {
    expect(sanitizeFolderLook({ view: 'grade' }, lookKey(wishFolderGroup('jogos')))).toEqual({ view: 'grade' });
    expect(sanitizeFolderLook({ view: 'grade' }, 'estudos')).toBeUndefined();
    expect(sanitizeFolderLook({ view: 'lista' }, lookKey(PIXEL_FOLDER_GROUP))).toBeUndefined();
  });

  it('os adesivos: de 1 a 3, conhecidos e sem repetir, na ordem em que foram colados, junto de qualquer enfeite', () => {
    expect(sanitizeFolderLook({ stickers: ['gatinho', 'coracao', 'gatinho', 'foguete', 'dado', 'raio'] }, 'estudos')).toEqual({
      stickers: ['gatinho', 'coracao', 'dado'],
    });
    expect(sanitizeFolderLook({ color: 'azul', decor: 'estrelas', stickers: ['gatinho'] }, 'estudos')).toEqual({ color: 'azul', decor: 'estrelas', stickers: ['gatinho'] });
    // nenhum adesivo: o campo não fica
    expect(sanitizeFolderLook({ decor: 'costura', stickers: [] }, 'estudos')).toEqual({ decor: 'costura' });
    expect(sanitizeFolderLook({ stickers: 'gatinho' }, 'estudos')).toBeUndefined();
  });

  it('o guardado quando os adesivos eram um enfeite vira só os adesivos (seção 9)', () => {
    expect(sanitizeFolderLook({ color: 'verde', decor: 'adesivos', stickers: ['dado', 'raio'] }, 'estudos')).toEqual({ color: 'verde', stickers: ['dado', 'raio'] });
    expect(sanitizeFolderLook({ decor: 'adesivos', stickers: [] }, 'estudos')).toBeUndefined();
  });

  it('são 14 enfeites (os adesivos à parte), e o mesmo visual compara igual com ou sem a manilha escrita', () => {
    expect(FOLDER_DECORS.length).toBe(14);
    expect(FOLDER_DECORS.some((d) => (d.id as string) === 'adesivos')).toBeFalse();
    expect(sameFolderLook(undefined, { color: 'manilha' })).toBeTrue();
    expect(sameFolderLook({ stickers: ['raio', 'dado'] }, { stickers: ['dado', 'raio'] })).toBeFalse();
    expect(sameFolderLook({ decor: 'costura', stickers: ['raio'] }, { decor: 'costura' })).toBeFalse();
    expect(sameFolderLook({ color: 'azul' }, { color: 'azul', view: 'lista' })).toBeFalse();
  });

  it('contar as pendentes: só nas pastas das anotações, e só o sim fica guardado (PLANO-PASTAS-PENDENTES.md, D1)', () => {
    expect(sanitizeFolderLook({ pending: true }, 'estudos')).toEqual({ pending: true });
    expect(sanitizeFolderLook({ pending: true }, '')).toEqual({ pending: true });
    expect(sanitizeFolderLook({ pending: false }, 'estudos')).toBeUndefined();
    expect(sanitizeFolderLook({ pending: 'sim' }, 'estudos')).toBeUndefined();
    // na Wishlist e na galeria nada se finaliza
    expect(sanitizeFolderLook({ color: 'azul', pending: true }, lookKey(wishFolderGroup('jogos')))).toEqual({ color: 'azul' });
    expect(sanitizeFolderLook({ pending: true }, lookKey(PIXEL_FOLDER_GROUP))).toBeUndefined();
    expect(sameFolderLook({ color: 'azul' }, { color: 'azul', pending: true })).toBeFalse();
    expect(folderLookKey({ pending: true }, 'pending')).not.toBe(folderLookKey(undefined, 'pending'));
  });

  it('contar as pendentes muda só por cima do resto, e o Desfazer volta só ela', () => {
    const look = { color: 'verde' as const, decor: 'costura' as const };
    const on = patchFolderLook(look, { pending: true });
    expect(on).toEqual({ color: 'verde', decor: 'costura', pending: true });
    expect(patchFolderLook(on, { pending: false })).toEqual(look);
    expect(patchFolderLook(on, { color: 'azul' })).toEqual({ color: 'azul', decor: 'costura', pending: true });
    // ligou; noutro aparelho trocaram a cor: o Desfazer desliga e deixa a cor nova
    expect(revertedFolderLook({ ...on, color: 'azul' }, on, look)).toEqual({ color: 'azul', decor: 'costura' });
    // ligou e alguém já desligou: nada a desfazer
    expect(revertedFolderLook(look, on, look)).toEqual(look);
  });
});
