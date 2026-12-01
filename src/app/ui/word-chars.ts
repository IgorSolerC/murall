/** Os caracteres que a lousa, o Treino e o widget Palavra desenham: tudo menos o 〜 e os espaços. */
export function boardChars(text: string): string[] {
  return [...text].filter((c) => c !== '〜' && c !== '～' && c.trim() !== '');
}
