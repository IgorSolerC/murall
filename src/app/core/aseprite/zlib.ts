/**
 * O zlib dos blocos do .aseprite (as cels e os tilesets), pelo próprio navegador (`CompressionStream('deflate')` é o
 * formato zlib, o do Aseprite). Sem dependência nenhuma.
 */
async function through(bytes: Uint8Array, stream: ReadableWritablePair<Uint8Array, BufferSource>, max: number): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  // (o erro de um zlib quebrado chega pela leitura: aqui ele só não vira uma promessa solta)
  writer.write(bytes as BufferSource).catch(() => undefined);
  writer.close().catch(() => undefined);
  const reader = stream.readable.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      // o arquivo que diz ser pequeno e abre enorme: para antes de encher a memória
      void reader.cancel().catch(() => undefined);
      throw new Error('zlib: passou do tamanho esperado');
    }
    parts.push(value);
  }
  if (parts.length === 1) return parts[0];
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Abre um bloco comprimido; `size` é quantos bytes ele tem de ter (menos, completa com zeros; mais, erro). */
export async function inflate(bytes: Uint8Array, size: number): Promise<Uint8Array> {
  const out = await through(bytes, new DecompressionStream('deflate') as unknown as ReadableWritablePair<Uint8Array, BufferSource>, size);
  if (out.length === size) return out;
  const full = new Uint8Array(size);
  full.set(out);
  return full;
}

export function deflate(bytes: Uint8Array): Promise<Uint8Array> {
  return through(bytes, new CompressionStream('deflate') as unknown as ReadableWritablePair<Uint8Array, BufferSource>, Infinity);
}
