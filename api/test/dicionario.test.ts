import { describe, expect, it } from 'vitest';
import { FERRAMENTAS } from '../../contrato/api-v1/ferramentas';
import { TOTAL_DE_PALAVRAS, acharPalavra, buscarNoDicionario, montarWidget } from '../../contrato/api-v1/dicionario';
import { conferirMarcas, type MarcasDoDicionarioV1 } from '../../contrato/api-v1/dicionario-marcas';
import { PALAVRAS_MAX } from '../../contrato/api-v1/widgets-dicionario';

/** O Dicionário Japonês na API das AIs (PLANO-WIDGETS-DICIONARIO.md, seção 5): procurar e montar os widgets. */

const busca = (b: object, m: MarcasDoDicionarioV1 | null = null) => buscarNoDicionario({ limite: 50, depois: 0, ...b }, m);
const kuru = acharPalavra({ texto: '来る', id: null })!;
const iku = acharPalavra({ texto: '行く', id: null })!;
const marcas: MarcasDoDicionarioV1 = {
  lista: false,
  marcas: [
    { id: kuru.id, aprendida: true, dia: '2026-11-20' },
    { id: iku.id, aprendida: true, dia: '2026-11-28', favorita: true },
  ],
};
const monta = (o: object) => {
  const r = montarWidget(o);
  if (!r.ok) throw new Error(`${r.campo}: ${r.erro}`);
  return r.valor;
};
const campo = (o: unknown) => {
  const r = montarWidget(o);
  return r.ok ? null : r.campo;
};

describe('o Dicionário na API', () => {
  it('procura e filtra, e cada palavra vem com a linha do widget', () => {
    expect(busca({ q: 'vir' }).palavras[0]).toEqual(expect.objectContaining({ id: kuru.id, widget: `{{palavra: 来る#${kuru.id}}}`, treina: true }));
    expect(busca({ jlpt: 'N5', classe: 'verbo' }).palavras.every((p) => p.jlpt === 'N5' && p.classe === 'verbo')).toBe(true);
    expect(busca({ classe: 'ADVERBIO' }).total).toBeGreaterThan(0);
    expect(busca({ escrita: 'katakana', so_treinaveis: true }).palavras.every((p) => /[ァ-ヺ]/.test(p.palavra) && p.treina)).toBe(true);
    expect(busca({ q: 'zzzzz' })).toEqual({ total: 0, palavras: [], depois: null });
  });

  it('pagina até o fim, sem repetir', () => {
    const ids = new Set<string>();
    for (let depois: number | null = 0; depois !== null; ) {
      const p = busca({ limite: 200, depois });
      p.palavras.forEach((x) => ids.add(x.id));
      depois = p.depois;
    }
    expect(ids.size).toBe(TOTAL_DE_PALAVRAS);
  });

  it('sem as marcas, nada se diz delas; com elas, filtra pelas da pessoa e pelo dia', () => {
    expect(busca({ q: '来る' }).palavras[0]).not.toHaveProperty('aprendida');
    expect(busca({ marcadas: 'aprendidas' }, marcas).palavras.map((p) => p.palavra).sort()).toEqual(['来る', '行く'].sort());
    expect(busca({ marcadas: 'favoritas' }, marcas).palavras.map((p) => p.palavra)).toEqual(['行く']);
    expect(busca({ aprendidas_desde: '2026-11-25' }, marcas).palavras.map((p) => p.palavra)).toEqual(['行く']);
    expect(busca({ marcadas: 'aprendidas', ordem: 'recentes' }, marcas).palavras.map((p) => p.palavra)).toEqual(['行く', '来る']);
    expect(busca({ marcadas: 'para-aprender' }, marcas).total).toBe(TOTAL_DE_PALAVRAS - 2);
    expect(busca({ q: '来る' }, marcas).palavras[0]).toEqual(expect.objectContaining({ aprendida: true, aprendida_em: '2026-11-20', favorita: false }));
  });

  it('a lista do site só vale para quem estuda por ela, e a marca da pessoa ganha', () => {
    const lista = busca({ marcadas: 'aprendidas' }, { lista: true, marcas: [] });
    expect(lista.total).toBeGreaterThan(100);
    const sem = lista.palavras[0]!;
    expect(busca({ marcadas: 'aprendidas' }, { lista: true, marcas: [{ id: sem.id, aprendida: false }] }).total).toBe(lista.total - 1);
    expect(busca({ marcadas: 'aprendidas' }, { lista: false, marcas: [] }).total).toBe(0);
  });

  it('o sorteio traz as mesmas, noutra ordem', () => {
    let n = 0;
    const p = busca({ marcadas: 'aprendidas', ordem: 'aleatoria' }, { lista: true, marcas: [] });
    const q = buscarNoDicionario({ marcadas: 'aprendidas', ordem: 'aleatoria', limite: 200, depois: 0 }, { lista: true, marcas: [] }, () => (n = (n * 7 + 0.37) % 1));
    expect(p.total).toBe(q.total);
    expect(new Set(q.palavras.map((x) => x.id)).size).toBe(q.palavras.length);
  });

  it('as marcas do espelho: só a forma certa, só os campos dela', () => {
    expect(conferirMarcas({ lista: true, marcas: [{ id: 'JP0001', aprendida: true, dia: '2026-11-30', favorita: true, x: 1 }] })).toEqual({ lista: true, marcas: [{ id: 'JP0001', aprendida: true, dia: '2026-11-30', favorita: true }] });
    for (const x of [null, {}, { lista: 1, marcas: [] }, { lista: true, marcas: [{ id: 'a b' }] }, { lista: true }]) expect(conferirMarcas(x)).toBeNull();
  });

  it('monta a Palavra e o Treino, dizendo o que ficou de fora', () => {
    expect(monta({ tipo: 'palavra', palavras: ['来る, 行く', 'xyzzy'], jeito: 'lista', cobrir: 'traducao', sem: ['romaji'] })).toEqual(
      expect.objectContaining({ linha: `{{palavra: 来る#${kuru.id}, 行く#${iku.id} | lista | cobrir: tradução | sem: romaji}}`, nao_achadas: ['xyzzy'] }),
    );
    expect(monta({ tipo: 'treino', titulo: 'Dia', palavras: ['来る', '〜ます'] })).toEqual(expect.objectContaining({ linha: `{{treino: Dia | treinar: escrever | palavras: 来る#${kuru.id}}}`, nao_se_treinam: ['〜ます'] }));
    expect(monta({ tipo: 'treino', de: 'aprendidas', com: ['kanji'], sem_escrita: ['katakana'], treinar: ['pt-jp'], quantas: 20 }).linha).toBe('{{treino: treinar: pt-jp | de: aprendidas | escrita: com kanji, sem katakana | quantas: 20}}');
    expect(monta({ tipo: 'treino', titulo: 'a | b }} c', palavras: ['来る'] }).linha).toContain('a \\| b c');
    expect(monta({ tipo: 'treino', titulo: 'Verbos {N5}', palavras: ['来る'] }).linha).toContain('{{treino: Verbos N5 |');
    expect(monta({ tipo: 'treino', palavras: ['来る'], responder: 'leitura' }).linha).toBe(`{{treino: treinar: escrever | palavras: 来る#${kuru.id} | responder: leitura}}`);
    expect(monta({ tipo: 'treino', palavras: ['来る'], erradas: 'voltam' }).linha).toBe(`{{treino: treinar: escrever | palavras: 来る#${kuru.id} | erradas: voltam}}`);
    expect(monta({ tipo: 'treino', palavras: ['来る'], responder: 'escrita' }).linha).toBe(`{{treino: treinar: escrever | palavras: 来る#${kuru.id}}}`);
  });

  it('recusa dizendo o campo', () => {
    expect(campo(null)).toBe('corpo');
    expect(campo({ tipo: 'nota' })).toBe('tipo');
    expect(campo({ tipo: 'palavra' })).toBe('palavras');
    expect(campo({ tipo: 'palavra', palavras: ['xyzzy'] })).toBe('palavras');
    expect(campo({ tipo: 'palavra', palavras: ['来る'], jeito: 'ema' })).toBe('jeito');
    expect(campo({ tipo: 'palavra', palavras: ['来る'], sem: ['tudo'] })).toBe('sem');
    expect(campo({ tipo: 'palavra', palavras: busca({ limite: 200 }).palavras.slice(0, PALAVRAS_MAX + 1).map((p) => p.id) })).toBe('palavras');
    expect(campo({ tipo: 'treino' })).toBe('palavras');
    expect(campo({ tipo: 'treino', palavras: ['来る'], de: 'todas' })).toBe('de');
    expect(campo({ tipo: 'treino', palavras: ['来る'], com: ['kanji'] })).toBe('com');
    expect(campo({ tipo: 'treino', de: 'todas', com: ['kanji'], sem_escrita: ['kanji'] })).toBe('sem_escrita');
    expect(campo({ tipo: 'treino', palavras: ['来る'], titulo: 5 })).toBe('titulo');
    expect(campo({ tipo: 'treino', palavras: ['来る'], treinar: ['voar'] })).toBe('treinar');
    expect(campo({ tipo: 'treino', palavras: ['来る'], quantas: 1.5 })).toBe('quantas');
    expect(campo({ tipo: 'treino', palavras: ['〜ます'] })).toBe('palavras');
    expect(campo({ tipo: 'treino', palavras: ['来る'], responder: 'kanji' })).toBe('responder');
    expect(campo({ tipo: 'treino', palavras: ['来る'], erradas: 'sempre' })).toBe('erradas');
  });

  it('as duas ferramentas não escrevem nada e valem para qualquer chave', () => {
    for (const nome of ['buscar_no_dicionario', 'montar_widget_do_dicionario']) expect(FERRAMENTAS.find((f) => f.nome === nome)).toEqual(expect.objectContaining({ escopo: null, somenteLeitura: true, destrutiva: false }));
  });
});
