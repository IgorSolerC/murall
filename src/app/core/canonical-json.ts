/** JSON com as chaves em ordem: o mesmo objeto dá sempre o mesmo texto, venha de onde vier. */
export function canonicalJson(value: unknown): string {
  return serialize(value, new Set()) as string;
}

function serialize(value: unknown, seen: Set<object>): string | undefined {
  if (value !== null && typeof value === 'object' && typeof (value as { toJSON?: unknown }).toJSON === 'function') {
    value = (value as { toJSON(): unknown }).toJSON();
  }
  if (value === null) return 'null';
  const t = typeof value;
  if (t === 'string') return JSON.stringify(value);
  if (t === 'number') return Number.isFinite(value as number) ? String(value) : 'null';
  if (t === 'boolean') return value ? 'true' : 'false';
  if (t !== 'object') return undefined;

  const obj = value as object;
  if (seen.has(obj)) throw new TypeError('Converting circular structure to JSON');
  seen.add(obj);
  try {
    if (Array.isArray(obj)) {
      let out = '[';
      for (let i = 0; i < obj.length; i++) {
        if (i > 0) out += ',';
        out += serialize(obj[i], seen) ?? 'null';
      }
      return out + ']';
    }
    const rec = obj as Record<string, unknown>;
    const keys = Object.keys(rec).sort();
    let out = '{';
    let first = true;
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const v = serialize(rec[k], seen);
      if (v === undefined) continue;
      if (!first) out += ',';
      first = false;
      out += JSON.stringify(k) + ':' + v;
    }
    return out + '}';
  } finally {
    seen.delete(obj);
  }
}
