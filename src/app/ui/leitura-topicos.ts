/* A capa e os tópicos da leitura maximizada (PLANO-LEITURA-FINAL.md, a ★ Final aprovada pelo dono, rodadas 6 e 7). */

/** O nome em dois andares: o que vem antes do primeiro ":" vira a fita grande, e o resto o subtítulo. Só quando os
 *  dois-pontos vêm até o 28º caractere e sobram mais de 6 depois ("Conversa 38: Sufixo de coisa…"); senão, o nome
 *  inteiro, sem subtítulo ("Hora: 10h" fica como está). Os hífens do subtítulo não quebram a linha. */
export function nomeEmDois(nome: string): { nome: string; sub: string | null } {
  const i = nome.indexOf(':');
  if (i > 0 && i <= 28 && nome.length - i > 6) return { nome: nome.slice(0, i).trim(), sub: nome.slice(i + 1).trim().replace(/-/g, '‑') };
  return { nome, sub: null };
}

/** Os tópicos do texto: os títulos H1, H2 e H3, fora dos cards e das peças coladas nele. */
export function topicosDe(text: HTMLElement): HTMLElement[] {
  return [...text.querySelectorAll<HTMLElement>('app-rich-text .titulo:is(.t1, .t2, .t3)')].filter((t) => !t.parentElement?.closest('.cartao, .widget, app-note-widget'));
}

/** O tópico em que se está: o último cujo alto já passou da linha de leitura (`linha`, na altura da tela). */
export function topicoNaLinha(topicos: readonly HTMLElement[], linha: number): HTMLElement | null {
  let aqui: HTMLElement | null = null;
  for (const t of topicos) {
    if (t.getBoundingClientRect().top > linha) break;
    aqui = t;
  }
  return aqui;
}
