/* A capa, os tópicos e o sumário da leitura maximizada (PLANO-LEITURA-FINAL.md, a ★ Final aprovada pelo dono, rodadas 6 e 7). */

/** O nome em dois andares: o que vem antes do primeiro ":" vira a fita grande, e o resto o subtítulo. Só quando os
 *  dois-pontos vêm até o 28º caractere e sobram mais de 6 depois ("Conversa 38: Sufixo de coisa…"); senão, o nome
 *  inteiro, sem subtítulo ("Hora: 10h" fica como está). Os hífens do subtítulo não quebram a linha. */
export function nomeEmDois(nome: string, cru = false): { nome: string; sub: string | null } {
  const i = nome.indexOf(':');
  // (`cru`: o subtítulo como foi escrito, para a escrita; na leitura, os hífens não quebram a linha)
  if (i > 0 && i <= 28 && nome.length - i > 6) {
    const sub = nome.slice(i + 1).trim();
    return { nome: nome.slice(0, i).trim(), sub: cru ? sub : sub.replace(/-/g, '‑') };
  }
  return { nome, sub: null };
}

/** Os tópicos do texto: os títulos H1, H2 e H3, fora dos cards e das peças coladas nele. Também no Visual que está no
 *  lugar do texto (o Editar da anotação aberta): lá, os títulos são linhas da folha, e as de dentro de um card levam
 *  `vis-no-cartao`. */
export function topicosDe(text: HTMLElement): HTMLElement[] {
  // só os do texto desta anotação: os de outra mostrada dentro dele (um widget, um card ligado) ficam de fora
  const proprio = text.querySelector('.ProseMirror, app-rich-text');
  if (proprio?.classList.contains('ProseMirror')) return [...proprio.querySelectorAll<HTMLElement>(':scope > .titulo:is(.t1, .t2, .t3):not(.vis-no-cartao)')];
  return [...text.querySelectorAll<HTMLElement>('app-rich-text .titulo:is(.t1, .t2, .t3)')].filter(
    (t) => t.closest('app-rich-text') === proprio && !t.parentElement?.closest('.cartao, .widget, app-note-widget'),
  );
}

/** Um item do sumário "Nesta nota": o nome, o nível (0 é o maior título que há no texto) e o título (null no "Início"). */
export interface Topico {
  nome: string;
  nivel: number;
  el: HTMLElement | null;
}

/** O sumário do texto: os tópicos, com o "Início" na frente quando há texto antes do primeiro título. */
export function sumarioDe(text: HTMLElement): Topico[] {
  const ts = topicosDe(text);
  if (!ts.length) return [];
  const nivel = (t: HTMLElement) => (t.classList.contains('t1') ? 1 : t.classList.contains('t2') ? 2 : 3);
  const menor = Math.min(...ts.map(nivel));
  const rt = ts[0].closest('.ProseMirror, app-rich-text');
  const filhos = rt ? [...rt.children] : [];
  const primeiro = filhos.findIndex((x) => x === ts[0] || x.contains(ts[0]));
  const antes = filhos.slice(0, Math.max(0, primeiro)).some((x) => x.textContent?.trim());
  return [...(antes ? [{ nome: 'Início', nivel: 0, el: null }] : []), ...ts.map((t) => ({ nome: t.textContent?.trim() ?? '', nivel: nivel(t) - menor, el: t }))];
}

/** Onde se está, pelo alto de cada tópico na tela (`-Infinity` no "Início"): "aqui" é o último que passou da linha
 *  de leitura (um terço da folha, no máximo 220px abaixo do alto), e `naTela` vai do primeiro ao último cujo trecho
 *  está na tela. No fim da folha, a linha de leitura não chega às últimas: fica a primeira da tela. */
export function ondeSeEsta(altos: readonly number[], caixa: { top: number; bottom: number; height: number }, fim: boolean): { aqui: number; naTela: [number, number] | null } {
  const leitura = caixa.top + Math.min(caixa.height / 3, 220);
  let aqui = 0;
  const tela: number[] = [];
  altos.forEach((cima, i) => {
    const baixo = i + 1 < altos.length ? altos[i + 1] : Infinity;
    if (cima <= leitura) aqui = i;
    if (baixo > caixa.top + 8 && cima < caixa.bottom - 8) tela.push(i);
  });
  if (fim && tela.length && !tela.includes(aqui)) aqui = tela[0];
  return { aqui, naTela: tela.length ? [tela[0], tela[tela.length - 1]] : null };
}
