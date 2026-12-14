/**
 * A janela dos testes (o iframe do karma) tem uns 750px: o que só aparece numa folha larga, como os tópicos ao lado do
 * texto na leitura, se testa alargando-a. Chame `devolveJanela` no afterEach de quem alarga.
 */
export function alargaJanela(px = 1440): void {
  const frame = window.frameElement as HTMLElement | null;
  if (frame) frame.style.width = `${px}px`;
}

export function devolveJanela(): void {
  const frame = window.frameElement as HTMLElement | null;
  if (frame) frame.style.width = '';
}
