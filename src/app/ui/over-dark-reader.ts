/**
 * Há uma leitura no escuro aberta embaixo? Quem abre por cima dela (a pergunta de ui/confirm.ts, o aviso da aba
 * desatualizada) abre no grafite, e não num clarão creme. Olha a página uma vez, na hora de abrir: o tema da leitura não
 * muda com uma folha por cima.
 */
export function overDarkReader(): boolean {
  return document.querySelector('dialog[open] .leitura-escura') !== null;
}
