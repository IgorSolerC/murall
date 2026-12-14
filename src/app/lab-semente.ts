import { PDF_LOCAL_IMAGE, PDF_REMINDER_SAMPLE, PDF_SAMPLE_CARD, pdfSampleText } from './ui/pdf-sheet.samples';
import { SESSION_KEY } from './core/cloud-account';

/*
 * SÓ DO LABORATÓRIO (branch lab/tela-unica-em-tudo; nasceu em lab/editar-na-leitura, PLANO-TEXTO-UNICO.md, rodada 5):
 * não vai para a main.
 * Com `?semente` no endereço e sem conta, põe no mural de Anotações a nota de teste com um de cada (cada bloco, cada
 * marca na linha, cada widget em cada jeito, cada card e a Fala, a tabela nos cinco jeitos, listas aninhadas,
 * tarefas com corpo, código com linguagem, links de nota, de lembrete e para fora, a imagem colada do aparelho),
 * mais as notas e o lembrete que ela liga. O que já está no mural fica; o que tem o mesmo id não se repete.
 *
 * PLANO-TELA-UNICA-EM-TUDO.md (R0): também uma análise de cada mural (a do jogo com bônus, a nota na mão, o veredito e
 * uma rejogada; a do livro sem dia; a música, um álbum com artista), um pendente e um desejo.
 */

const NOTAS = 'mural-de-jogos:anotacoes:v1';
const CALENDARIO = 'meu-mural:calendario:v1';
const MURAL = 'mural-de-jogos:mural:v1';
const RESENHAS = 'mural-de-jogos:resenhas:v1';
const MUSICAS = 'mural-de-jogos:musicas:v1';
const PENDENTES = 'mural-de-jogos:pendentes:v1';
const DESEJOS = 'mural-de-jogos:desejos:v1';

/** Junta na lista guardada em `chave` o que ainda não está nela (pelo id). */
function junta(chave: string, novas: ({ id: string } & Record<string, unknown>)[]): void {
  let antes: { id: string }[] = [];
  try {
    antes = JSON.parse(localStorage.getItem(chave) ?? '[]');
  } catch {
    antes = [];
  }
  const tem = new Set(antes.map((n) => n.id));
  localStorage.setItem(chave, JSON.stringify([...antes, ...novas.filter((n) => !tem.has(n.id))]));
}

/** Uma análise de cada mural, um pendente e um desejo (PLANO-TELA-UNICA-EM-TUDO.md, R0). */
function semearAnalises(dia: string): void {
  const quando = `${dia}T10:00:00.000Z`;
  const obra = (name: string, by: string, year: string, extra: Record<string, unknown> = {}) => ({ name, by, year, coverUrl: null, source: 'manual', ...extra });
  const analise = (id: string, kind: string, game: object, scores: Record<string, number>, extra: Record<string, unknown> = {}) => ({
    id,
    kind,
    game,
    scores,
    status: 'finalizado',
    difficulty: 'nenhuma',
    verdict: null,
    weights: {},
    bonuses: [],
    hoursPlayed: null,
    text: '',
    completedAt: dia,
    createdAt: quando,
    updatedAt: quando,
    private: true,
    ...extra,
  });
  junta(RESENHAS, [
    analise('lab-jogo', 'jogos', obra('Laboratório: o jogo', 'Estúdio de Teste', '2024'), { final: 8.6, historia: 8, diversao: 9, jogabilidade: 9, visual: 7 }, {
      status: 'platinado',
      difficulty: 'dificil',
      verdict: 'recomendo',
      weights: { visual: 'pouco' },
      bonuses: [
        { id: 'trilha', label: 'Trilha sonora', kind: 'favor' },
        { id: 'bugs', label: 'Bugs no fim', kind: 'contra' },
      ],
      finalOverride: 9,
      hoursPlayed: 42.5,
      stock: 'verde',
      text: 'Um jogo de teste com **tudo**: bônus, a nota na mão, o veredito e uma rejogada.\n\n- O começo é lento\n- O fim compensa',
    }),
    analise('lab-jogo-de-novo', 'jogos', obra('Laboratório: o jogo', 'Estúdio de Teste', '2024'), { final: 7.5, historia: 7, diversao: 8, jogabilidade: 8, visual: 7 }, {
      status: 'incompleto',
      revisitOf: 'lab-jogo',
      hoursPlayed: 6,
      completedAt: '2026-12-12',
      text: 'A segunda vez, pela metade.',
    }),
    analise('lab-livro', 'livros', obra('Laboratório: o livro', 'Autora de Teste', '1999'), { final: 7.2, historia: 7, envolvimento: 8, personagens: 6, escrita: 7 }, {
      completedAt: null,
      hoursPlayed: 320,
      difficulty: 'media',
      stock: 'azul',
      text: 'Lido aos poucos.',
    }),
    analise('lab-filme', 'filmes', obra('Laboratório: o filme', 'Diretora de Teste', '2021'), { final: 6.4, roteiro: 6, envolvimento: 7, atuacao: 6, visual: 7 }, { verdict: 'legalzinho', stock: 'amarelo' }),
    analise('lab-serie', 'series', obra('Laboratório: a série', 'Canal de Teste', '2019'), { final: 9.1, roteiro: 9, envolvimento: 10, personagens: 9, visual: 8 }, { verdict: 'masterpiece', stock: 'lilas' }),
    analise('lab-anime', 'animes', obra('Laboratório: o anime', 'Estúdio de Teste', '2023'), { final: 5.5, roteiro: 5, envolvimento: 6, personagens: 5, animacao: 6 }, { status: 'incompleto', verdict: 'meh', stock: 'rosa' }),
  ]);
  junta(MUSICAS, [
    analise('lab-album', 'musicas', obra('Laboratório: o álbum', 'Banda de Teste', '2020', { form: 'album' }), { final: 8, envolvimento: 8, letra: 7, vocal: 8, instrumental: 9 }, {
      category: 'Banda de Teste',
      verdict: 'recomendo',
      stock: 'laranja',
    }),
  ]);
  junta(PENDENTES, [{ id: 'lab-pendente', kind: 'jogos', game: obra('Laboratório: o pendente', 'Estúdio de Teste', '2025'), createdAt: quando, updatedAt: quando }]);
  junta(DESEJOS, [{ id: 'lab-desejo', kind: 'jogos', game: obra('Laboratório: o desejo', 'Estúdio de Teste', '2026'), relevance: 'must', createdAt: quando, updatedAt: quando }]);
}

/** A amostra do PDF tem um de cada (os tipos obrigam); aqui, o que só a nota de teste pede a mais. */
function textoDoLaboratorio(): string {
  return [
    pdfSampleText(),
    '',
    '## Os outros cards e jeitos',
    '> [!nota] Uma nota',
    '> O papel pardo, para o que vale guardar.',
    '',
    '> [!info] Info',
    '> - Azul, para explicar',
    '> - ou listar o que falta',
    '',
    '> [!feito] Feito',
    '> Deu certo, com **negrito** e `código`.',
    '',
    '> [!perigo] Perigo',
    '> 1. Um erro',
    '> 2. Um risco',
    '',
    '{{nota: #amostra-malas | Lista de malas | tira}}',
  ].join('\n');
}

export async function semearLaboratorio(): Promise<void> {
  const url = new URL(location.href);
  if (!url.searchParams.has('semente')) return;
  url.searchParams.delete('semente');
  history.replaceState(history.state, '', url.href);
  // numa conta, nada: a semente iria para ela
  if (localStorage.getItem(SESSION_KEY)) {
    console.warn('Laboratório: com uma conta aberta, a nota de teste não entra (saia da conta para semear).');
    return;
  }
  const dia = '2026-12-09';
  const nota = (id: string, nome: string, texto: string) => ({ id, kind: 'anotacoes', game: { name: nome }, text: texto, tags: [], createdAt: `${dia}T10:00:00.000Z`, updatedAt: `${dia}T10:00:00.000Z`, private: true, stock: 'creme' });
  const novas = [
    nota('laboratorio-um-de-cada', 'Laboratório: um de cada', textoDoLaboratorio()),
    nota(PDF_SAMPLE_CARD.id, PDF_SAMPLE_CARD.title, PDF_SAMPLE_CARD.text),
    nota('amostra-restaurantes', 'Restaurantes', '- Cervejaria Ramiro\n- Taberna da Rua das Flores'),
  ];
  let antes: { id: string }[] = [];
  try {
    antes = JSON.parse(localStorage.getItem(NOTAS) ?? '[]');
  } catch {
    antes = [];
  }
  const tem = new Set(antes.map((n) => n.id));
  localStorage.setItem(NOTAS, JSON.stringify([...antes, ...novas.filter((n) => !tem.has(n.id))]));
  if (!localStorage.getItem(MURAL)) localStorage.setItem(MURAL, '"anotacoes"');
  semearAnalises(dia);

  const R = PDF_REMINDER_SAMPLE;
  let cal: { reminders: { id: string }[]; removed: Record<string, unknown> } = { reminders: [], removed: {} };
  try {
    cal = JSON.parse(localStorage.getItem(CALENDARIO) ?? 'null') ?? cal;
  } catch {
    /* fica o vazio */
  }
  if (!cal.reminders.some((r) => r.id === R.id)) {
    cal.reminders.push({ id: R.id, title: R.title, date: R.date, time: R.time, color: 'azul', notes: [], skip: [], createdAt: `${dia}T10:00:00.000Z`, at: `${dia}T10:00:00.000Z` } as { id: string });
    localStorage.setItem(CALENDARIO, JSON.stringify(cal));
  }

  // a foto colada do aparelho (murall://), guardada como o colar guarda
  const canvas = new OffscreenCanvas(900, 600);
  const ctx = canvas.getContext('2d')!;
  const ceu = ctx.createLinearGradient(0, 0, 0, 600);
  ceu.addColorStop(0, '#f2b880');
  ceu.addColorStop(0.55, '#e07a5f');
  ceu.addColorStop(0.56, '#3d5a80');
  ceu.addColorStop(1, '#293241');
  ctx.fillStyle = ceu;
  ctx.fillRect(0, 0, 900, 600);
  ctx.fillStyle = '#fbe3a1';
  ctx.beginPath();
  ctx.arc(450, 330, 90, Math.PI, 0);
  ctx.fill();
  const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.8 });
  const db = await new Promise<IDBDatabase>((ok, no) => {
    const req = indexedDB.open('meu-mural:imagens', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('imagens', { keyPath: 'id' }).createIndex('hash', 'hash');
    req.onsuccess = () => ok(req.result);
    req.onerror = () => no(req.error);
  });
  await new Promise((ok, no) => {
    const tx = db.transaction('imagens', 'readwrite');
    tx.objectStore('imagens').put({ id: PDF_LOCAL_IMAGE.id, blob, tipo: blob.type, largura: 900, altura: 600, bytes: blob.size, hash: 'laboratorio', criada: new Date().toISOString(), estado: 'local' });
    tx.oncomplete = ok;
    tx.onerror = () => no(tx.error);
  });
  db.close();
}
