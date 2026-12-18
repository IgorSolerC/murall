import { ASE_MAGIC, writeAse } from './aseprite/ase-file';
import { blankDoc, writeDoc } from './aseprite/pixel-doc';
import {
  IMPORTED_PALETTES_KEY,
  PaletteImportError,
  findImportedPalette,
  paletteFromRgba,
  parseAct,
  parseAdobeAse,
  parseGpl,
  parseHexList,
  parseJascPal,
  parsePaletteBytes,
  parsePaletteFile,
  parseRiffPal,
  readImportedPalettes,
  removeImportedPalette,
  saveImportedPalette,
} from './pixel-palette-import';

const enc = (s: string) => new TextEncoder().encode(s);

describe('importar paletas de fora (pixel-palette-import)', () => {
  beforeEach(() => localStorage.removeItem(IMPORTED_PALETTES_KEY));
  afterEach(() => localStorage.removeItem(IMPORTED_PALETTES_KEY));

  it('lê .gpl (GIMP / Lospec) com nome e comentários', () => {
    const gpl = [
      'GIMP Palette',
      'Name: Minha Paleta',
      'Columns: 4',
      '# comentário',
      '26  28  44\tEscuro',
      '93  39  93\tRoxo',
      '244 244 244',
    ].join('\n');
    expect(parseGpl(gpl)).toEqual({ name: 'Minha Paleta', colors: ['#1a1c2c', '#5d275d', '#f4f4f4'] });
    expect(parsePaletteBytes(enc(gpl), 'qualquer.gpl')).toEqual({ label: 'Minha Paleta', colors: ['#1a1c2c', '#5d275d', '#f4f4f4'] });
  });

  it('lê .gpl do Aseprite com Channels: RGBA (pula transparente e guarda semitransparente)', () => {
    const gpl = [
      'GIMP Palette',
      'Channels: RGBA',
      '0 0 0 0 Transparente',
      '255 0 128 255 Rosa',
      '16 32 48 128 Sombra',
    ].join('\n');
    expect(parseGpl(gpl)).toEqual({ name: undefined, colors: ['#ff0080', '#10203080'] });
  });

  it('lê .hex (Lospec) com ou sem # e ignora comentários', () => {
    const hex = [
      '# paleta de teste',
      '1a1c2c',
      '#5d275d',
      'abc',
      'ff004d80',
      '00000000',
    ].join('\n');
    expect(parseHexList(hex)).toEqual(['#1a1c2c', '#5d275d', '#aabbcc', '#ff004d80']);
    expect(parsePaletteBytes(enc(hex), 'endesga-32.hex')).toEqual({
      label: 'endesga 32',
      colors: ['#1a1c2c', '#5d275d', '#aabbcc', '#ff004d80'],
    });
  });

  it('lê .txt do Paint.NET (comentário ; e AARRGGBB)', () => {
    const txt = [
      '; paint.net Palette File',
      'FF1A1C2C',
      '80FF0000',
      '00FFFFFF',
    ].join('\n');
    expect(parsePaletteBytes(enc(txt), 'paintnet.txt')).toEqual({
      label: 'paintnet',
      colors: ['#1a1c2c', '#ff000080'],
    });
  });

  it('lê JASC-PAL (.pal em texto)', () => {
    const pal = ['JASC-PAL', '0100', '3', '15 56 15', '48 98 48', '155 188 15'].join('\r\n');
    expect(parseJascPal(pal)).toEqual(['#0f380f', '#306230', '#9bbc0f']);
    expect(parsePaletteBytes(enc(pal), 'gameboy.pal')).toEqual({
      label: 'gameboy',
      colors: ['#0f380f', '#306230', '#9bbc0f'],
    });
  });

  it('lê Microsoft RIFF .pal (binário)', () => {
    const buf = new Uint8Array(12 + 8 + 4 + 2 * 4);
    const v = new DataView(buf.buffer);
    buf.set(enc('RIFF'), 0);
    v.setUint32(4, buf.length - 8, true);
    buf.set(enc('PAL '), 8);
    buf.set(enc('data'), 12);
    v.setUint32(16, 4 + 2 * 4, true);
    v.setUint16(20, 0x0300, true);
    v.setUint16(22, 2, true);
    buf.set([255, 0, 0, 0, 0, 255, 128, 0], 24);
    expect(parseRiffPal(buf)).toEqual(['#ff0000', '#00ff80']);
    expect(parsePaletteBytes(buf, 'win.pal')).toEqual({ label: 'win', colors: ['#ff0000', '#00ff80'] });
  });

  it('lê Adobe Color Table (.act de 768 e 772 bytes)', () => {
    const act768 = new Uint8Array(768);
    act768.set([10, 20, 30, 255, 128, 0], 0);
    expect(parseAct(act768)).toEqual(['#0a141e', '#ff8000']);

    const act772 = new Uint8Array(772);
    act772.set([0, 0, 0, 17, 34, 51, 200, 100, 50], 0);
    const v = new DataView(act772.buffer);
    v.setUint16(768, 3, false); // 3 cores
    v.setUint16(770, 0, false); // índice 0 transparente
    expect(parseAct(act772)).toEqual(['#112233', '#c86432']);
    expect(parsePaletteBytes(act772, 'tabela.act')).toEqual({ label: 'tabela', colors: ['#112233', '#c86432'] });
  });

  it('lê Adobe Swatch Exchange (.ase ASEF em RGB e GRAY)', () => {
    // 2 blocos: um RGB (1, 0, 0.5) e um GRAY (0.5)
    const block1Len = 2 + 2 + 4 + 12 + 2; // nameLen(1 UTF16 null) + model + 3 floats + type
    const block2Len = 2 + 2 + 4 + 4 + 2;
    const buf = new Uint8Array(12 + 6 + block1Len + 6 + block2Len);
    const v = new DataView(buf.buffer);
    buf.set(enc('ASEF'), 0);
    v.setUint16(4, 1, false);
    v.setUint16(6, 0, false);
    v.setUint32(8, 2, false);
    let at = 12;
    // bloco 1: RGB
    v.setUint16(at, 0x0001, false);
    v.setUint32(at + 2, block1Len, false);
    at += 6;
    v.setUint16(at, 1, false);
    v.setUint16(at + 2, 0, false);
    buf.set(enc('RGB '), at + 4);
    v.setFloat32(at + 8, 1, false);
    v.setFloat32(at + 12, 0, false);
    v.setFloat32(at + 16, 0.5, false);
    at += block1Len;
    // bloco 2: GRAY
    v.setUint16(at, 0x0001, false);
    v.setUint32(at + 2, block2Len, false);
    at += 6;
    v.setUint16(at, 1, false);
    v.setUint16(at + 2, 0, false);
    buf.set(enc('GRAY'), at + 4);
    v.setFloat32(at + 8, 0.5, false);

    expect(parseAdobeAse(buf)).toEqual(['#ff0080', '#808080']);
    expect(parsePaletteBytes(buf, 'adobe.ase')).toEqual({ label: 'adobe', colors: ['#ff0080', '#808080'] });
  });

  it('lê paleta de um arquivo .aseprite', async () => {
    const doc = blankDoc(4, 4);
    doc.palette = 'propria';
    doc.colors = { 1: '#112233', 2: '#445566', 3: '#ffaa00' };
    const bytes = writeAse(await writeDoc(doc), ASE_MAGIC);
    const parsed = parsePaletteBytes(bytes, 'heroi.aseprite');
    expect(parsed?.label).toBe('heroi');
    expect(parsed?.colors).toEqual(['#112233', '#445566', '#ffaa00']);
  });

  it('extrai cores de RGBA na ordem de leitura e pula transparentes', () => {
    const data = new Uint8ClampedArray([
      0, 0, 0, 0, // transparente
      255, 0, 0, 255, // vermelho
      0, 255, 0, 255, // verde
      255, 0, 0, 255, // repetido
      0, 0, 255, 255, // azul
    ]);
    expect(paletteFromRgba({ data, w: 5, h: 1 })).toEqual(['#ff0000', '#00ff00', '#0000ff']);
  });

  it('rejeita arquivo desconhecido com PaletteImportError', async () => {
    const blob = new Blob(['isso não é uma paleta válida!'], { type: 'text/plain' });
    await expectAsync(parsePaletteFile(blob, 'notas.txt')).toBeRejectedWithError(PaletteImportError);
  });

  it('guarda, deduplica, acha e remove paletas importadas no localStorage', () => {
    const a = saveImportedPalette({ label: 'Teste A', colors: ['#111111', '#222222'] });
    expect(readImportedPalettes().length).toBe(1);
    const b = saveImportedPalette({ label: 'Teste B', colors: ['#ff0000'] });
    expect(readImportedPalettes().map((p) => p.label)).toEqual(['Teste B', 'Teste A']);

    // reimportar a mesma sobe para o topo sem duplicar
    const a2 = saveImportedPalette({ label: 'Teste A', colors: ['#111111', '#222222'] });
    expect(a2.item.id).toBe(a.item.id);
    expect(readImportedPalettes().map((p) => p.label)).toEqual(['Teste A', 'Teste B']);

    expect(findImportedPalette(['#111111', '#222222'], readImportedPalettes())?.id).toBe(a.item.id);
    expect(findImportedPalette(['#999999'], readImportedPalettes())).toBeNull();

    removeImportedPalette(b.item.id);
    expect(readImportedPalettes().map((p) => p.label)).toEqual(['Teste A']);
  });
});
