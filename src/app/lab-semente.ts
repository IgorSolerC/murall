import { PDF_LOCAL_IMAGE, PDF_REMINDER_SAMPLE, PDF_SAMPLE_CARD, pdfSampleText } from './ui/pdf-sheet.samples';
import { SESSION_KEY } from './core/cloud-account';

/*
 * SÓ DO LABORATÓRIO (branch lab/editar-na-leitura, PLANO-TEXTO-UNICO.md, rodada 5): não vai para a main.
 * Com `?semente` no endereço e sem conta, põe no mural de Anotações a nota de teste com um de cada (cada bloco, cada
 * marca na linha, cada widget em cada jeito, cada card e a Fala, a tabela nos cinco jeitos, listas aninhadas,
 * tarefas com corpo, código com linguagem, links de nota, de lembrete e para fora, a imagem colada do aparelho),
 * mais as notas e o lembrete que ela liga. O que já está no mural fica; o que tem o mesmo id não se repete.
 */

const NOTAS = 'mural-de-jogos:anotacoes:v1';
const CALENDARIO = 'meu-mural:calendario:v1';
const MURAL = 'mural-de-jogos:mural:v1';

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
