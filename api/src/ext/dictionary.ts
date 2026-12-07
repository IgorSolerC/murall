import { Context, Hono } from 'hono';
import {
  BUSCA_MAX,
  MARCADAS,
  ORDENS_DA_BUSCA,
  TOTAL_DE_PALAVRAS,
  VALORES,
  buscarNoDicionario,
  existe,
  montarWidget,
  pedeMarcas,
  type BuscaNoDicionario,
} from '../../../contrato/api-v1/dicionario';
import { MARCAS_DO_DICIONARIO, type MarcasDoDicionarioV1 } from '../../../contrato/api-v1/dicionario-marcas';
import { ESCRITAS } from '../../../contrato/api-v1/widgets-dicionario';
import { montarQuestao } from '../../../contrato/api-v1/widget-questao';
import { authenticateKey, requireScope } from '../domain/api-key';
import { HttpError } from '../errors';
import { Deps } from '../ports';
import { readJson } from '../routes/http';
import { OFFSET_MAX, intQuery } from './routes';

/**
 * O Dicionário Japonês com a chave (PLANO-WIDGETS-DICIONARIO.md, seção 5): procurar palavras e montar a linha dos widgets
 * Palavra e Treino. O dicionário é o do site, igual para todo mundo: qualquer chave lê. As marcas da pessoa (aprendidas,
 * favoritas) vêm do espelho e só aparecem para a chave que vê os estudos (`estudos:ler`). Nada aqui escreve: quem põe a
 * linha numa nota é o pedido de sempre.
 */
export function dictionaryRoutes(app: Hono, deps: Deps): void {
  const one = <T extends string>(c: Context, name: string, values: readonly T[]): T | undefined => {
    const v = c.req.query(name);
    if (v === undefined || v === '') return undefined;
    if (!values.includes(v as T)) throw new HttpError(400, 'consulta-invalida', `O ${name} é um destes: ${values.join(', ')}.`);
    return v as T;
  };

  app.get('/ext/v1/dicionario/palavras', async (c) => {
    const me = await authenticateKey(deps, c.req.header('Authorization'), c.req.raw);
    const desde = c.req.query('aprendidas_desde');
    if (desde && !/^\d{4}-\d{2}-\d{2}$/.test(desde)) throw new HttpError(400, 'consulta-invalida', 'O aprendidas_desde é um dia, AAAA-MM-DD.');
    const busca: BuscaNoDicionario = {
      q: c.req.query('q')?.slice(0, 100),
      jlpt: c.req.query('jlpt'),
      classe: c.req.query('classe'),
      tema: c.req.query('tema'),
      escrita: one(c, 'escrita', ESCRITAS),
      marcadas: one(c, 'marcadas', MARCADAS),
      aprendidas_desde: desde,
      so_treinaveis: ['sim', 'true', '1'].includes(c.req.query('so_treinaveis') ?? ''),
      ordem: one(c, 'ordem', ORDENS_DA_BUSCA),
      limite: intQuery(c.req.query('limite'), 50, 1, BUSCA_MAX),
      depois: intQuery(c.req.query('depois'), 0, 0, OFFSET_MAX),
    };
    for (const campo of ['jlpt', 'classe', 'tema'] as const) {
      if (busca[campo]?.trim() && !existe(campo, busca[campo])) throw new HttpError(400, 'consulta-invalida', `O ${campo} é um destes: ${VALORES[campo].join(', ')}.`);
    }
    const needs = pedeMarcas(busca);
    if (needs) requireScope(me, 'estudos:ler');
    const row = me.key.scopes.includes('estudos:ler')
      ? await deps.db.first<{ dados: string }>('SELECT dados FROM api_espelho WHERE usuario_id = ? AND tipo = ? AND id = ?', [me.key.userId, MARCAS_DO_DICIONARIO, MARCAS_DO_DICIONARIO])
      : null;
    const marcas = row ? (JSON.parse(row.dados) as MarcasDoDicionarioV1) : null;
    if (needs && !marcas) throw new HttpError(409, 'marcas-nao-chegaram', 'As palavras aprendidas e favoritas ainda não chegaram à API: abra o Murall em algum aparelho da pessoa e tente de novo em um minuto.');
    const out = buscarNoDicionario(busca, marcas);
    return c.json({ total: out.total, do_dicionario: TOTAL_DE_PALAVRAS, palavras: out.palavras, ...(out.depois !== null ? { depois: String(out.depois) } : {}) });
  });

  app.post('/ext/v1/dicionario/widget', async (c) => {
    await authenticateKey(deps, c.req.header('Authorization'), c.req.raw);
    const r = montarWidget(await readJson(c, 64_000));
    if (!r.ok) throw new HttpError(422, 'widget-invalido', `${r.erro} (campo ${r.campo})`);
    return c.json(r.valor);
  });

  // a Questão (PLANO-QUESTAO.md, seção 5): monta a linha, como a dos widgets do dicionário; nada aqui escreve
  app.post('/ext/v1/widgets/questao', async (c) => {
    await authenticateKey(deps, c.req.header('Authorization'), c.req.raw);
    const r = montarQuestao(await readJson(c, 128_000));
    if (!r.ok) throw new HttpError(422, 'widget-invalido', `${r.erro} (campo ${r.campo})`);
    return c.json(r.valor);
  });
}
