import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LinhaDaNota, dataCurta, etiquetasDaAnalise, etiquetasDaNota, type FonteDaLinha } from './linha-da-nota';
import { ICON } from './icons';

/** As etiquetas da linha da cabeça (PLANO-EDITAR-NA-LEITURA.md, D3): o que cada uma diz, lendo e escrevendo. */
describe('etiquetasDaNota (a linha da cabeça)', () => {
  const vazia: FonteDaLinha = {
    escrevendo: true,
    grupo: null,
    corDoGrupo: null,
    pasta: null,
    caminhoDaPasta: null,
    tags: [],
    data: null,
    dataValida: true,
    hoje: '2026-12-09',
    capa: false,
    quem: null,
  };

  it('escrevendo e vazias: o verbo de cada uma, apagadas; a capa só quando entra', () => {
    const e = etiquetasDaNota(vazia);
    expect(e.map((x) => [x.id, x.valor, x.cheia])).toEqual([
      ['grupo', 'Pôr num grupo', false],
      ['assunto', 'Pôr numa pasta', false],
      ['tags', 'Pôr tags', false],
      ['data', 'Sem data', false],
      ['capa', 'Pôr capa', false],
    ]);
    expect(etiquetasDaNota({ ...vazia, capa: null }).some((x) => x.id === 'capa')).toBeFalse();
  });

  it('cheias: o valor, a cor do grupo, o caminho da pasta no leitor de tela, e Quem vê por último', () => {
    const e = etiquetasDaNota({
      ...vazia,
      grupo: 'Viagens',
      corDoGrupo: '#e9a23b',
      pasta: 'Lisboa',
      caminhoDaPasta: 'Europa › Lisboa',
      tags: ['praia', 'férias'],
      data: '2026-03-14',
      capa: true,
      quem: { curto: 'Privada', falado: 'privada', icone: ICON.privada },
    });
    expect(e.map((x) => x.valor)).toEqual(['Viagens', 'Lisboa', 'praia, férias', '14 de mar', 'Trocar capa', 'Privada']);
    expect(e[0].cor).toBe('#e9a23b');
    expect(e[1].falado).toBe('Europa › Lisboa');
    expect(e.at(-1)!.id).toBe('quem');
  });

  it('a data errada escrevendo fica marcada; lendo, nunca', () => {
    expect(etiquetasDaNota({ ...vazia, data: '2026-02-31', dataValida: false }).find((x) => x.id === 'data')).toEqual(jasmine.objectContaining({ valor: 'Data?', errada: true }));
    expect(etiquetasDaNota({ ...vazia, escrevendo: false, data: '2026-02-31', dataValida: false }).find((x) => x.id === 'data')!.errada).toBeFalse();
  });

  it('a data curta: sem o ano no ano de hoje, com ele nos outros, e o ano ou o mês sozinhos', () => {
    expect(dataCurta('2026-03-14', true, '2026-12-09')).toBe('14 de mar');
    expect(dataCurta('2025-03-14', true, '2026-12-09')).toContain('2025');
    expect(dataCurta('2024', true, '2026-12-09')).toContain('2024');
    expect(dataCurta(null, true, '2026-12-09')).toBe('Sem data');
  });
});

describe('etiquetasDaAnalise (PLANO-ANALISE-TELA.md, D3)', () => {
  it('a Dificuldade está na lista (o nome da parte aberta), mas fora da linha: as caveiras do julgamento são a etiqueta dela', async () => {
    const e = etiquetasDaAnalise({
      status: 'Finalizado',
      nomeDaData: 'Concluído em',
      data: '2026-03-14',
      dataValida: true,
      hoje: '2026-12-09',
      quantidade: { nome: 'Horas jogadas', valor: '30 h', cheia: true, valida: true },
      dificuldade: { nome: 'Dificuldade', valor: 'Difícil', cheia: true },
      capa: false,
      quem: null,
      tentou: false,
    });
    expect(e.find((x) => x.id === 'dificuldade')?.fora).toBeTrue();
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(LinhaDaNota);
    fixture.componentRef.setInput('etiquetas', e);
    fixture.componentRef.setInput('escrevendo', true);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect([...el.querySelectorAll<HTMLElement>('.etq')].map((b) => b.dataset['parte'])).toEqual(['status', 'data', 'horas', 'capa']);
    fixture.componentRef.setInput('aberta', 'dificuldade');
    await fixture.whenStable();
    expect(el.querySelector('.parte-solta')!.getAttribute('aria-label')).toBe('Dificuldade');
    expect(fixture.componentInstance.focaEtiqueta('dificuldade')).toBeFalse();
    expect(fixture.componentInstance.mostra('dificuldade')).toBeFalse();
  });
});

describe('LinhaDaNota (a linha que rola de lado)', () => {
  it('ao entrar no Editar, as etiquetas novas entram na medida: a linha que passa a não caber ganha a borda apagada', async () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(LinhaDaNota);
    const el = fixture.nativeElement as HTMLElement;
    el.style.display = 'block';
    el.style.width = '360px';
    document.body.appendChild(el);
    const base: FonteDaLinha = { escrevendo: false, grupo: 'Viagens', corDoGrupo: null, pasta: null, caminhoDaPasta: null, tags: [], data: '2026-03-14', dataValida: true, hoje: '2026-12-09', capa: false, quem: null };
    const quadros = async () => {
      for (let i = 0; i < 3; i++) {
        await fixture.whenStable();
        await new Promise((r) => requestAnimationFrame(r));
      }
    };
    fixture.componentRef.setInput('etiquetas', etiquetasDaNota(base));
    await quadros();
    const linha = el.querySelector('.linha')!;
    expect(linha.classList).withContext('lendo, duas cabem').not.toContain('rola');
    fixture.componentRef.setInput('escrevendo', true);
    fixture.componentRef.setInput('etiquetas', etiquetasDaNota({ ...base, escrevendo: true }));
    await quadros();
    expect(linha.scrollWidth).toBeGreaterThan(linha.clientWidth);
    expect(linha.classList).withContext('escrevendo, cinco não cabem').toContain('rola');
    el.remove();
  });
});
