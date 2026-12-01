import { MAX_TAGS, cleanTag, sanitizeTags } from './note-labels';
import { closes, fenceOf } from './rich-text';
import { TEXT_MAX } from './review';
import { nameKey } from './text';

/**
 * Um .txt ou .md do computador vira uma anotação (PLANO-SOLTAR-NOTAS.md). Tudo puro: ler os bytes, o título, as tags do
 * cabeçalho do Obsidian e o texto, dividido quando não cabe numa anotação só. Quem prega é core/note-import.ts.
 */

/** O `accept` do seletor de arquivos. */
export const NOTE_FILE_ACCEPT = '.txt,.md,.markdown,text/plain,text/markdown';
/** O maior texto que vem (em várias anotações): mais que isso é um arquivo de dados, e não algo para ler no mural. */
export const NOTE_FILE_MAX = 10 * TEXT_MAX;
/** O título de uma anotação vai até aqui (o mesmo do editor). */
const TITLE_MAX = 200;

/** Uma anotação a nascer de um arquivo. */
export interface FileNote {
  title: string;
  text: string;
  tags: string[];
}

const EXT = /\.(txt|md|markdown)$/i;

export function isNoteFile(name: string): boolean {
  return EXT.test(name);
}

/** O tipo que o navegador diz de um arquivo arrastado pode ser de um texto? (O do .md costuma vir vazio no Windows.) */
export function maybeNoteType(type: string): boolean {
  return !type || type.startsWith('text/') || type === 'application/octet-stream';
}

/**
 * O texto dos bytes: UTF-8, UTF-16 (com a marca do começo) ou, quando não é UTF-8, o ANSI do Bloco de Notas antigo.
 * Null: não é texto (um arquivo de programa com o nome trocado).
 */
export function decodeText(bytes: Uint8Array): string | null {
  let text: string;
  if (bytes[0] === 0xff && bytes[1] === 0xfe) text = new TextDecoder('utf-16le').decode(bytes);
  else if (bytes[0] === 0xfe && bytes[1] === 0xff) text = new TextDecoder('utf-16be').decode(bytes);
  else {
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      text = new TextDecoder('windows-1252').decode(bytes);
    }
  }
  if (text.includes('\0')) return null;
  return text.replace(/\r\n?/g, '\n');
}

/** O título: o nome do arquivo sem a extensão e sem o código de 32 letras que o Notion põe no fim. */
export function noteTitleOf(name: string): string {
  const base = name.normalize('NFC').replace(EXT, '').replace(/ [0-9a-f]{32}$/, '');
  return base.replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX).trim() || 'Sem título';
}

/**
 * O cabeçalho do alto de um .md (o do Obsidian, entre dois `---`): as tags dele e o texto sem ele. O que não são as tags
 * fica num bloco de código no começo do texto, para nada se perder. `clean`: o que se tira do texto de baixo.
 */
export function splitHeader(text: string, clean: (body: string) => string = (body) => body): { tags: string[]; text: string } {
  const m = /^\s*---[ \t]*\n(?:([\s\S]*?)\n)?---[ \t]*(?:\n|$)/.exec(text);
  const lines = m?.[1]?.split('\n') ?? [];
  // só é um cabeçalho se começa com um campo: o "---" pode ser um risco no alto do texto
  if (!m || !/^[\p{L}_][\p{L}\p{N}_ -]*:(\s|$)/u.test(lines.find((l) => l.trim()) ?? '')) return { tags: [], text: clean(text) };
  const rest: string[] = [];
  const found: string[] = [];
  const own: string[] = [];
  const unquote = (s: string) => s.trim().replace(/^(["'])(.*)\1$/, '$2').trim();
  for (let i = 0; i < lines.length; i++) {
    const tag = /^tags?:[ \t]*(.*)$/i.exec(lines[i]);
    if (!tag) {
      rest.push(lines[i]);
      continue;
    }
    own.push(lines[i]);
    const inline = tag[1].trim().replace(/^\[|\]$/g, '');
    found.push(...inline.split(',').map(unquote));
    // a lista de baixo: "  - estudo"
    while (!inline && /^\s*-\s+\S/.test(lines[i + 1] ?? '')) {
      own.push(lines[++i]);
      found.push(unquote(lines[i].replace(/^\s*-\s+/, '')));
    }
  }
  const tags = sanitizeTags(found);
  // as que não couberam (mais que o teto, ou cortadas no tamanho) continuam escritas
  const wanted = found.map((t) => t.replace(/^[#\s]+/, '').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const lost = new Set(wanted.map(nameKey)).size > MAX_TAGS || wanted.some((t) => cleanTag(t) !== t);
  const kept = [...(lost ? own : []), ...rest].filter((l) => l.trim());
  const body = clean(text.slice(m[0].length).replace(/^\n+/, '')).replace(/^\n+/, '');
  // (a cerca maior que qualquer uma de dentro)
  const fence = '`'.repeat(Math.max(3, ...kept.map((l) => (/^\s*(`+)/.exec(l)?.[1].length ?? 0) + 1)));
  return { tags, text: kept.length ? `${fence}yaml\n${kept.join('\n')}\n${fence}\n\n${body}` : body };
}

/** A primeira linha "# Título" igual ao título sai: ele já está no alto da cartolina. */
function withoutTitle(text: string, title: string): string {
  const m = /^\s*#[ \t]+(.+?)[ \t]*#*[ \t]*(?:\n|$)/.exec(text);
  return m && nameKey(m[1]) === nameKey(title) ? text.slice(m[0].length) : text;
}

/** Tira as linhas em branco das pontas e os espaços do fim (o recuo da primeira linha fica). */
function trimLines(text: string): string {
  return text.replace(/^(?:[ \t]*\n)+/, '').trimEnd();
}

/**
 * O texto em pedaços de até `max` letras, cortado de preferência antes de um título, numa linha em branco ou no fim de
 * uma linha, sempre na segunda metade do pedaço. Um bloco de código cortado no meio fecha num pedaço e abre no outro.
 */
export function splitText(text: string, max = TEXT_MAX): string[] {
  if (text.length <= max) return [text];
  // a linha maior que um pedaço (um texto sem quebras) é quebrada num espaço
  const wide = Math.floor(max / 2);
  const lines = text.split('\n').flatMap((line) => {
    const out: string[] = [];
    while (line.length > wide) {
      let at = line.lastIndexOf(' ', wide);
      if (at < wide / 2) at = wide;
      // (nunca no meio de um emoji)
      if (/[\uD800-\uDBFF]/.test(line[at - 1])) at--;
      out.push(line.slice(0, at));
      line = line.slice(at).replace(/^ /, '');
    }
    out.push(line);
    return out;
  });
  // (o lugar de fechar o bloco de código, se o corte cair dentro dele)
  const room = max - Math.min(64, max >> 2);
  const out: string[] = [];
  let i = 0;
  /** O bloco de código aberto no começo do pedaço (a linha que o abriu), que é aberto de novo. */
  let open: string | null = null;
  while (i < lines.length) {
    let size = open === null ? 0 : open.length + 1;
    let fence: string | null = open;
    let best = -1;
    let rank = 0;
    let j = i;
    /** O bloco aberto antes de cada linha do pedaço (para saber o que fechar no corte). */
    const before: (string | null)[] = [];
    for (; j < lines.length; j++) {
      if (j > i && size + lines[j].length + 1 > room) break;
      before.push(fence);
      const good = fence !== null ? 0 : /^#{1,6}\s/.test(lines[j]) ? 3 : !lines[j].trim() ? 2 : 1;
      if (j > i && size > max / 2 && good >= rank && good) {
        best = j;
        rank = good;
      }
      size += lines[j].length + 1;
      const f = fenceOf(lines[j]);
      if (fence === null) fence = f ? lines[j] : null;
      else if (closes(lines[j], fenceOf(fence)!)) fence = null;
    }
    const end = j === lines.length ? j : best > i ? best : j;
    const cut: string | null = end === j ? fence : before[end - i];
    const part = [...(open === null ? [] : [open]), ...lines.slice(i, end), ...(cut !== null && end < lines.length ? [fenceOf(cut)!] : [])];
    const done = trimLines(part.join('\n'));
    if (done) out.push(done);
    // (a linha que abre, curta: ela se repete em cada pedaço)
    open = end < lines.length && cut !== null ? cut.slice(0, 64) : null;
    i = end;
  }
  return out;
}

/** As anotações de um arquivo: uma, ou "Título (1 de 3)" quando o texto não cabe numa só. */
export function notesOfFile(name: string, text: string): FileNote[] {
  const title = noteTitleOf(name);
  const head = /\.txt$/i.test(name) ? { tags: [], text: withoutTitle(text, title) } : splitHeader(text, (body) => withoutTitle(body, title));
  const parts = splitText(trimLines(head.text));
  if (parts.length <= 1) return [{ title, text: parts[0] ?? '', tags: head.tags }];
  return parts.map((part, i) => {
    const suffix = ` (${i + 1} de ${parts.length})`;
    return { title: title.slice(0, TITLE_MAX - suffix.length).trim() + suffix, text: part, tags: head.tags };
  });
}
