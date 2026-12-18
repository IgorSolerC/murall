import { decodeText, isNoteFile, maybeNoteType, noteTitleOf, notesOfFile, splitHeader, splitText } from './note-files';
import { TEXT_MAX } from './review';
import { fenceOf } from './rich-text';

/** Um .txt ou .md vira anotação (PLANO-SOLTAR-NOTAS.md). */
describe('os textos do computador', () => {
  it('só .txt e .md, pelo nome; enquanto se arrasta, pelo tipo que o navegador diz', () => {
    expect(['a.txt', 'a.MD', 'a.markdown', 'a.md.png', 'txt', 'a.html'].map(isNoteFile)).toEqual([true, true, true, false, false, false]);
    expect(['', 'text/plain', 'text/markdown', 'image/png', 'application/pdf'].map(maybeNoteType)).toEqual([true, true, true, false, false]);
  });

  it('o título é o nome do arquivo, sem a extensão nem o código do Notion', () => {
    expect(noteTitleOf('Lista  de compras.txt')).toBe('Lista de compras');
    expect(noteTitleOf('v1.2 notas.md')).toBe('v1.2 notas');
    expect(noteTitleOf('Viagem 0123456789abcdef0123456789abcdef.md')).toBe('Viagem');
    expect(noteTitleOf('Café.txt')).toBe('Café');
    expect(noteTitleOf('.md')).toBe('Sem título');
    expect(noteTitleOf('x'.repeat(300) + '.md').length).toBe(200);
  });

  it('lê UTF-8, UTF-16 e o ANSI; o que não é texto não abre', () => {
    const utf8 = new TextEncoder().encode('﻿Ação\r\nfim\rmais');
    expect(decodeText(utf8)).toBe('Ação\nfim\nmais');
    const le = new Uint8Array([0xff, 0xfe, 0xe7, 0, 0xe3, 0]);
    expect(decodeText(le)).toBe('çã');
    expect(decodeText(new Uint8Array([0xfe, 0xff, 0, 0xe7]))).toBe('ç');
    expect(decodeText(new Uint8Array([0x41, 0xe7, 0xe3, 0x6f]))).toBe('Ação');
    expect(decodeText(new Uint8Array([0x89, 0x50, 0, 0, 1]))).toBeNull();
    expect(decodeText(new Uint8Array())).toBe('');
  });

  it('o cabeçalho do Obsidian: as tags viram tags e o resto fica num bloco de código', () => {
    expect(splitHeader('---\ntags: [estudo, "casa nova", #rpg]\n---\n\ntexto')).toEqual({ tags: ['estudo', 'casa nova', 'rpg'], text: 'texto' });
    expect(splitHeader('---\ntags:\n  - a\n  - b\ncriado: 2026-01-02\n---\ntexto')).toEqual({ tags: ['a', 'b'], text: '```yaml\ncriado: 2026-01-02\n```\n\ntexto' });
    expect(splitHeader('---\ntags: um\n---')).toEqual({ tags: ['um'], text: '' });
    expect(splitHeader('---\na: b---\ntags: x\n---\ny')).toEqual({ tags: ['x'], text: '```yaml\na: b---\n```\n\ny' });
    // a cerca comprida não faz o pedaço passar do teto
    expect(splitText('```' + 'i'.repeat(150) + '\n' + ('y'.repeat(150) + '\n').repeat(9), 400).every((p) => p.length <= 400)).toBeTrue();
    // o risco no alto não é cabeçalho, nem o que não fecha
    expect(splitHeader('---\nSó um texto\n---\nmais').text).toBe('---\nSó um texto\n---\nmais');
    expect(splitHeader('---\na: b\nsem fim').text).toBe('---\na: b\nsem fim');
    // mais tags do que cabem: as que sobram continuam escritas
    const many = Array.from({ length: 14 }, (_, i) => `t${i}`);
    const r = splitHeader(`---\ntags: [${many.join(', ')}]\n---\nx`);
    expect(r.tags.length).toBe(12);
    expect(r.text).toContain('t13');
  });

  it('a primeira linha igual ao título sai; a diferente fica; o recuo da primeira linha também', () => {
    expect(notesOfFile('Viagem.md', '# viagem\n\nMala')).toEqual([{ title: 'Viagem', text: 'Mala', tags: [] }]);
    expect(notesOfFile('Viagem.md', '---\ncriado: 2026\n---\n\n# Viagem\n\nMala')[0].text).toBe('```yaml\ncriado: 2026\n```\n\nMala');
    expect(notesOfFile('Viagem.md', '# Outra\nMala')[0].text).toBe('# Outra\nMala');
    expect(notesOfFile('a.txt', '\n\n   recuo\n\n')[0].text).toBe('   recuo');
    expect(notesOfFile('vazio.txt', '')).toEqual([{ title: 'vazio', text: '', tags: [] }]);
    // no .txt não há cabeçalho
    expect(notesOfFile('a.txt', '---\ntags: x\n---\ny')[0].tags).toEqual([]);
  });

  it('o que não cabe numa anotação vira várias, cortado num título, e nada se perde', () => {
    const sec = (i: number) => `## Parte ${i}\n\n` + Array.from({ length: 60 }, (_, k) => `linha ${i}.${k} ${'x'.repeat(40)}`).join('\n');
    const text = Array.from({ length: 100 }, (_, i) => sec(i)).join('\n\n');
    const notes = notesOfFile('Livro.md', text);
    expect(notes.length).toBeGreaterThan(1);
    expect(notes.map((n) => n.title)).toEqual(notes.map((_, i) => `Livro (${i + 1} de ${notes.length})`));
    expect(notes.every((n) => n.text.length <= TEXT_MAX)).toBeTrue();
    expect(notes.every((n) => n.text.startsWith('## Parte'))).toBeTrue();
    // o que coube até o teto vem inteiro, numa anotação só
    expect(notesOfFile('Livro.md', 'y'.repeat(TEXT_MAX)).length).toBe(1);
    const squash = (s: string) => s.replace(/\s+/g, ' ').trim();
    expect(squash(notes.map((n) => n.text).join('\n'))).toBe(squash(text));
  });

  it('o bloco de código cortado fecha num pedaço e abre no outro; a linha sem fim quebra num espaço, fora do emoji', () => {
    const code = '```js\n' + Array.from({ length: 80 }, (_, i) => `let a${i} = ${i};`).join('\n') + '\n```\nfim';
    const parts = splitText(code, 400);
    expect(parts.length).toBeGreaterThan(2);
    for (const p of parts) {
      expect(p.length).toBeLessThanOrEqual(400);
      expect(p.split('\n').filter((l) => fenceOf(l)).length % 2).toBe(0);
    }
    expect(parts[1].startsWith('```js\n')).toBeTrue();
    expect(parts.at(-1)!.endsWith('fim')).toBeTrue();
    const words = splitText(Array.from({ length: 300 }, (_, i) => `p${i}`).join(' '), 200);
    expect(words.join(' ').split(/\s+/).length).toBe(300);
    const emoji = splitText('a' + '😀'.repeat(500), 101);
    expect(emoji.every((p) => p.length <= 101 && !/[\uD800-\uDBFF]$/.test(p))).toBeTrue();
    expect(emoji.join('').replace(/\n/g, '')).toBe('a' + '😀'.repeat(500));
  });
});
