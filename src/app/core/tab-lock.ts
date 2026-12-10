/**
 * Uma aba por vez, entre as abas do Murall neste navegador (a trava do navegador, que solta sozinha se a
 * aba fechar). Sem o `navigator.locks` (navegadores antigos, ou contexto restrito em que ele nega acesso),
 * roda direto.
 */
export async function oneTabAtATime<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  if (!locks?.request) return fn();
  let ran = false;
  try {
    return (await locks.request(name, () => {
      ran = true;
      return fn();
    })) as T;
  } catch (err) {
    // a própria função falhou: devolve o erro dela; a trava que recusou abrir (SecurityError, etc.): roda direto
    if (ran) throw err;
    return fn();
  }
}
