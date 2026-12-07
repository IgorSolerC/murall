/**
 * O id dos widgets que guardam a resposta de quem lê (a Questão e o Treino; PLANO-QUESTAO.md, seção 4b): a parte
 * `id: k3f9a2` no fim da linha. A resposta é achada por ele, então mexer no texto da questão ou nas palavras do treino
 * não a perde. A folha do widget põe um no widget novo (e no que abre sem), e a API, nas linhas que monta. Puro: o
 * site e a API usam o mesmo.
 */

/** O id como se escreve: letras minúsculas e números, de 4 a 16. */
export const ID_DE_WIDGET = /^[a-z0-9]{4,16}$/;

/** O id lido de uma parte `id: …` (minúsculas, sem espaços); null se não é um id. */
export function idDeWidget(valor: string): string | null {
  const v = valor.trim().toLowerCase();
  return ID_DE_WIDGET.test(v) ? v : null;
}

/** Um id novo: seis letras e números, sem os que se confundem (l, o, 0, 1). */
export function novoIdDeWidget(sorteio: () => number = Math.random): string {
  const abc = 'abcdefghijkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += abc[Math.min(abc.length - 1, Math.floor(sorteio() * abc.length))];
  return out;
}

/** Os parâmetros sem a parte do id (a conta do conteúdo, para o widget achar a resposta de antes do id). */
export function semId(args: readonly string[]): string[] {
  return args.filter((a) => !/^\s*id\s*:/i.test(a));
}
