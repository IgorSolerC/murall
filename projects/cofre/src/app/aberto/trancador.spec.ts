import { ESCONDIDA_MS, type MotivoDeTrancar, PARADO_MS, type Relogio, Trancador } from './trancador';

/** Um relógio que anda à mão e um documento de mentira (só os eventos que o trancador usa). */
function montar(prazoDaqui = 8 * 3_600_000) {
  let agora = 1_000_000;
  let tique: (() => void) | null = null;
  const relogio: Relogio = { agora: () => agora, aCada: (_ms, fazer) => ((tique = fazer), () => (tique = null)) };
  const janela = new EventTarget();
  const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState, defaultView: janela }) as unknown as Document & { visibilityState: DocumentVisibilityState };
  const motivos: MotivoDeTrancar[] = [];
  const t = new Trancador(agora + prazoDaqui, (m) => motivos.push(m), doc, relogio);
  t.comecar();
  const andar = (ms: number) => {
    agora += ms;
    tique?.();
  };
  const esconder = (escondida: boolean) => {
    (doc as { visibilityState: DocumentVisibilityState }).visibilityState = escondida ? 'hidden' : 'visible';
    doc.dispatchEvent(new Event('visibilitychange'));
  };
  /** O tempo passa sem o relógio de 1 s rodar (a aba escondida num aparelho dormindo). */
  const passar = (ms: number) => {
    agora += ms;
  };
  return { t, doc, janela, motivos, andar, passar, esconder, temTique: () => tique !== null };
}

describe('os gatilhos de trancar', () => {
  it('5 minutos sem mexer tranca; mexer recomeça a conta', () => {
    const { doc, motivos, andar } = montar();
    andar(PARADO_MS - 1000);
    doc.dispatchEvent(new Event('keydown'));
    andar(PARADO_MS - 1000);
    expect(motivos).toEqual([]);
    andar(1000);
    expect(motivos).toEqual(['parado']);
  });

  it('a aba escondida por 1 minuto tranca; voltar antes, não', () => {
    const a = montar();
    a.esconder(true);
    a.andar(ESCONDIDA_MS - 1000);
    a.esconder(false);
    a.andar(2000);
    expect(a.motivos).toEqual([]);
    a.esconder(true);
    a.andar(ESCONDIDA_MS);
    expect(a.motivos).toEqual(['escondida']);
  });

  it('a aba que volta depois de 1 minuto tranca, mesmo sem o relógio ter andado enquanto estava escondida', () => {
    // o celular e o notebook dormindo não rodam o setInterval da aba escondida: só a volta confere
    const a = montar();
    a.esconder(true);
    a.andar(1000);
    a.passar(3 * 60_000);
    expect(a.motivos).toEqual([]);
    a.esconder(false);
    expect(a.motivos).toEqual(['escondida']);
  });

  it('esconder duas vezes seguidas não recomeça a conta', () => {
    const a = montar();
    a.esconder(true);
    a.passar(ESCONDIDA_MS - 1000);
    a.esconder(true);
    a.passar(1000);
    a.esconder(false);
    expect(a.motivos).toEqual(['escondida']);
  });

  it('fechar a página tranca na hora', () => {
    const { janela, motivos } = montar();
    janela.dispatchEvent(new Event('pagehide'));
    expect(motivos).toEqual(['fechou']);
  });

  it('as 8 horas da sessão trancam, mesmo mexendo', () => {
    const { doc, motivos, andar } = montar(10_000);
    for (let i = 0; i < 9; i++) {
      doc.dispatchEvent(new Event('pointerdown'));
      andar(1000);
    }
    expect(motivos).toEqual([]);
    andar(1000);
    expect(motivos).toEqual(['prazo']);
  });

  it('tranca uma vez só, e para de ouvir', () => {
    const { janela, motivos, andar, temTique } = montar();
    janela.dispatchEvent(new Event('pagehide'));
    janela.dispatchEvent(new Event('pagehide'));
    andar(PARADO_MS * 2);
    expect(motivos).toEqual(['fechou']);
    expect(temTique()).toBe(false);
  });

  it('se o aparelho dormiu com a aba visível, o primeiro toque ao acordar tranca em vez de zerar os 5 minutos', () => {
    const { doc, motivos, passar } = montar();
    passar(PARADO_MS + 10_000);
    doc.dispatchEvent(new Event('pointerdown'));
    expect(motivos).toEqual(['parado']);
  });

  it('se a aba já começa escondida ao abrir, conta o minuto desde o começo', () => {
    let agora = 1_000_000;
    const tiques: (() => void)[] = [];
    const relogio: Relogio = { agora: () => agora, aCada: (_ms, fazer) => (tiques.push(fazer), () => (tiques.length = 0)) };
    const janela = new EventTarget();
    const doc = Object.assign(new EventTarget(), { visibilityState: 'hidden' as DocumentVisibilityState, defaultView: janela }) as unknown as Document & { visibilityState: DocumentVisibilityState };
    const motivos: MotivoDeTrancar[] = [];
    const t = new Trancador(agora + 8 * 3_600_000, (m) => motivos.push(m), doc, relogio);
    t.comecar();
    agora += ESCONDIDA_MS;
    tiques[0]?.();
    expect(motivos).toEqual(['escondida']);
  });

  it('focus na janela e resume no documento conferem imediatamente após sono', () => {
    const a = montar();
    a.passar(PARADO_MS);
    a.janela.dispatchEvent(new Event('focus'));
    expect(a.motivos).toEqual(['parado']);

    const b = montar();
    b.passar(PARADO_MS);
    b.doc.dispatchEvent(new Event('resume'));
    expect(b.motivos).toEqual(['parado']);
  });
});
