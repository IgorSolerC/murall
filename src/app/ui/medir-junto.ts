/**
 * Medir a página e escrever o que a medida pede, separados, e todas as peças juntas: primeiro todas leem, depois todas
 * escrevem. Uma peça que lê e logo escreve obriga a peça seguinte, quando lê, a esperar o navegador refazer o layout da
 * página inteira; com vinte widgets numa anotação, eram vinte layouts antes de cada pintura, e o Editar levava meio
 * segundo para aparecer (pedido do dono em 09/dez: "Clicar em Editar demora ~2 s… tem que ser instantâneo").
 *
 * Depois de um desenho do Angular, as fases dos ganchos já fazem isso (`afterNextRender({ earlyRead, write })`); para o
 * que chega fora dele (um ResizeObserver, a fonte que chegou), `medirNoQuadro` junta as peças no quadro seguinte.
 */
export interface Medicao<T = unknown> {
  /** Só lê a página (nada de escrever: a escrita no meio obriga a próxima a refazer o layout). */
  mede(): T;
  /** Só escreve o que a medida pede. */
  aplica(medida: T): void;
}

const fila = new Set<Medicao>();
let quadro = 0;

/** No quadro seguinte, com as outras: todas medem, depois todas aplicam. */
export function medirNoQuadro<T>(m: Medicao<T>): void {
  fila.add(m as Medicao);
  if (!quadro) quadro = requestAnimationFrame(rodaFila);
}

/** A peça que saiu não mede mais (a que estava na fila sai dela). */
export function esquecerMedicao<T>(m: Medicao<T>): void {
  fila.delete(m as Medicao);
}

function rodaFila(): void {
  quadro = 0;
  const pecas = [...fila];
  fila.clear();
  const medidas = pecas.map((m) => m.mede());
  pecas.forEach((m, i) => m.aplica(medidas[i]));
}
