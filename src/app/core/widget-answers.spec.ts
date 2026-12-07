import { idDeWidget, novoIdDeWidget, semId } from '../../../contrato/api-v1/widget-id';
import { escreveQuestao, leQuestao, linhaDaQuestao, montarQuestao } from '../../../contrato/api-v1/widget-questao';
import { escreveTreino, leTreino } from '../../../contrato/api-v1/widgets-dicionario';
import { ANSWERS_MAX, answerIdKey, answerKey, answersCount, answersToSync, mergeAnswers, sanitizeAnswers } from './widget-answers';
import { answerPlace, questionWhat } from './widget-answers-store';
import { parseWidgetLine, widgetDef } from './widgets';

/** As respostas aos widgets na conta (PLANO-QUESTAO.md, seção 4b). */
describe('respostas aos widgets', () => {
  const at = (s: number) => new Date(Date.UTC(2026, 11, 6, 12, 0, s)).toISOString();

  it('lê de volta sem o lixo: chave, tipo, hora, as escolhidas e o carimbo do treino conferidos', () => {
    const s = sanitizeAnswers({
      answers: [
        { id: 'q:k3f9a2', kind: 'questao', chosen: [2, 0, 2, 13, -1, 'x'], sent: true, at: at(1) },
        { id: 't:p7m2xa', kind: 'treino', right: 18, total: 20, day: '2026-12-06', at: at(2), extra: 1 },
        { id: 't:ruim', kind: 'treino', right: 21, total: 20, day: '2026-12-06', at: at(2) },
        { id: 'q:apagada', kind: 'questao', chosen: [1], gone: true, at: at(3) },
        { id: 'nome com espaço', kind: 'questao', at: at(1) },
        { id: 'q:x', kind: 'outro', at: at(1) },
        { id: 'q:y', kind: 'questao', at: 'ontem' },
        null,
      ],
    });
    expect(s.answers).toEqual([
      { id: 'q:apagada', kind: 'questao', at: at(3), gone: true },
      { id: 'q:k3f9a2', kind: 'questao', at: at(1), chosen: [0, 2], sent: true },
      { id: 't:p7m2xa', kind: 'treino', at: at(2), right: 18, total: 20, day: '2026-12-06' },
    ]);
    expect(answersCount(s)).toBe(2);
    expect(sanitizeAnswers('lixo')).toEqual({ answers: [] });
    expect(answersToSync({ answers: [] })).toBeNull();
  });

  it('junta resposta a resposta pela mais nova (a lápide também ganha), e guarda até o teto', () => {
    const a = { id: 'q:a', kind: 'questao' as const, chosen: [1], sent: true, at: at(1) };
    const gone = { id: 'q:a', kind: 'questao' as const, gone: true as const, at: at(2) };
    const b = { id: 'q:b', kind: 'questao' as const, chosen: [0], at: at(1) };
    expect(mergeAnswers({ answers: [a, b] }, { answers: [gone] }).answers).toEqual([gone, b]);
    expect(mergeAnswers({ answers: [gone] }, { answers: [a] }).answers).toEqual([gone]);
    const many = Array.from({ length: ANSWERS_MAX + 20 }, (_, i) => ({ id: `q:n${i}`, kind: 'questao', chosen: [], at: new Date(Date.UTC(2026, 0, 1) + i * 1000).toISOString() }));
    const kept = sanitizeAnswers({ answers: many }).answers;
    expect(kept.length).toBe(ANSWERS_MAX);
    // as mais velhas saem
    expect(kept.some((x) => x.id === 'q:n0')).toBeFalse();
    expect(kept.some((x) => x.id === `q:n${ANSWERS_MAX + 19}`)).toBeTrue();
  });

  it('a chave: pelo id, e sem ele pelo conteúdo (o do Treino é o carimbo de antes; o da Questão, a linha sem o id)', () => {
    expect(answerIdKey('questao', 'k3f9a2')).toBe('q:k3f9a2');
    expect(answerIdKey('treino', 'k3f9a2')).toBe('t:k3f9a2');
    expect(answerKey('treino', 'abc')).toMatch(/^t[0-9a-z]+x[0-9a-z]+$/);
    expect(answerKey('questao', 'abc')).toMatch(/^q[0-9a-z]+x[0-9a-z]+$/);
    const line = '{{questao: P? | certa: a | errada: b}}';
    const args = parseWidgetLine(line)!.args;
    const withId = parseWidgetLine(line.replace('}}', ' | id: k3f9a2}}'))!.args;
    expect(questionWhat(withId)).toBe(questionWhat(args));
    expect(answerPlace('questao', 'k3f9a2', questionWhat(withId))).toEqual({ key: 'q:k3f9a2', old: answerKey('questao', questionWhat(args)) });
    expect(answerPlace('questao', null, 'x')).toEqual({ key: answerKey('questao', 'x'), old: answerKey('questao', 'x') });
  });

  it('o id do widget: lido sem diferença de maiúsculas, escrito no fim, e o novo é sempre válido', () => {
    expect(idDeWidget(' K3F9A2 ')).toBe('k3f9a2');
    expect(idDeWidget('k3')).toBeNull();
    expect(idDeWidget('com espaço')).toBeNull();
    for (let i = 0; i < 50; i++) expect(idDeWidget(novoIdDeWidget())).not.toBeNull();
    expect(novoIdDeWidget(() => 0.999999)).toBe('999999');
    expect(semId(['P?', 'certa: a', 'ID: x1y2'])).toEqual(['P?', 'certa: a']);
  });

  it('a Questão e o Treino levam o id de ida e volta, e a folha o guarda à parte (wid)', () => {
    const q = leQuestao(['P?', 'certa: a', 'errada: b', 'id: K3F9A2']);
    expect(q.id).toBe('k3f9a2');
    expect(escreveQuestao(q)).toEqual(['P?', 'certa: a', 'errada: b', 'id: k3f9a2']);
    // a pergunta que se leria como o id vai com o nome dela
    expect(escreveQuestao({ ...q, pergunta: 'id: k3f9a2', id: undefined })![0]).toBe('pergunta: id: k3f9a2');
    expect(leQuestao(['ID: o que é?', 'certa: a', 'errada: b']).pergunta).toBe('ID: o que é?');
    expect(leTreino(['Id: dos verbos', 'palavras: 来る']).titulo).toBe('Id: dos verbos');
    const t = leTreino(['Dia', 'palavras: 来る', 'id: p7m2xa']);
    expect(t.id).toBe('p7m2xa');
    expect(escreveTreino(t)!.at(-1)).toBe('id: p7m2xa');
    for (const name of ['questao', 'treino']) {
      const def = widgetDef(name)!;
      expect(def.answers).toBe(name as 'questao' | 'treino');
      const args = name === 'questao' ? escreveQuestao(q)! : escreveTreino(t)!;
      const v = def.read(args);
      expect(v['wid']).toBe(name === 'questao' ? 'k3f9a2' : 'p7m2xa');
      expect(def.write(v)).toEqual(args);
      // mexer no widget na folha não perde o id
      expect(def.write({ ...v, wid: 'outro1' })!.at(-1)).toBe('id: outro1');
    }
  });

  it('a linha que a API monta já sai com um id', () => {
    const r = montarQuestao({ pergunta: 'P?', alternativas: [{ texto: 'a', certa: true }, { texto: 'b', certa: false }] });
    if (!r.ok) throw new Error(r.erro);
    expect(r.valor.linha).toMatch(/ \| id: [a-z0-9]{6}\}\}$/);
    expect(leQuestao(parseWidgetLine(r.valor.linha)!.args).id).toMatch(/^[a-z0-9]{6}$/);
    expect(linhaDaQuestao({ pergunta: 'P?', modo: 'uma', alternativas: [{ texto: 'a', certa: true, porque: '' }, { texto: 'b', certa: false, porque: '' }] })).not.toContain('id:');
  });
});
