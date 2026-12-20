import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CloudAccount, CloudError } from '../../core/cloud-account';
import { UsoAcessos, parseAccess } from './acessos';

const HOJE = new Date(Date.now() - 60_000).toISOString();
const dona = { id: 'u-dona', codigo: 'G11T-G00D', nome: 'Igor', fixa: true };
const bia = { id: 'u-bia', codigo: '9TY3-KRMA', nome: 'Bia', fixa: false, liberadaEm: HOJE, liberadaPor: 'Igor' };

describe('quem usa a API das AIs (Uso das APIs)', () => {
  /** `answer`: o que a nuvem responde a cada chamada (o caminho e o resto). */
  function setup(answer: (path: string, init?: { method?: string; body?: unknown }) => Promise<unknown>) {
    TestBed.configureTestingModule({
      imports: [UsoAcessos],
      providers: [provideZonelessChangeDetection(), { provide: CloudAccount, useValue: { request: jasmine.createSpy('request').and.callFake(answer) } }],
    });
    const fixture = TestBed.createComponent(UsoAcessos);
    const host: HTMLElement = fixture.nativeElement;
    const settle = async () => {
      for (let i = 0; i < 3; i++) {
        await new Promise((r) => setTimeout(r));
        await fixture.whenStable();
      }
    };
    const text = (sel: string) => host.querySelector(sel)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    const rows = () => [...host.querySelectorAll<HTMLElement>('.pessoa')];
    const input = () => host.querySelector<HTMLInputElement>('#acesso-codigo')!;
    const type = (value: string) => {
      input().value = value;
      input().dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const submit = () => host.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    return { fixture, host, settle, text, rows, input, type, submit, request: (TestBed.inject(CloudAccount) as unknown as { request: jasmine.Spy }).request };
  }

  it('lista as fixas sem Tirar e as liberadas com quem liberou, quando e o Tirar', async () => {
    const t = setup(async () => ({ todos: false, pessoas: [dona, bia] }));
    await t.settle();
    expect(t.request).toHaveBeenCalledWith('/v1/admin/acessos');
    const [fixa, liberada] = t.rows();
    expect(fixa!.querySelector('.nome')!.textContent).toBe('Igor');
    expect(fixa!.querySelector('.codigo')!.textContent).toBe('G11T-G00D');
    expect(fixa!.querySelector('.origem')!.textContent).toBe('Fixa na configuração da API');
    expect(fixa!.querySelector('button')).toBeNull();
    expect(liberada!.querySelector('.origem')!.textContent).toMatch(/^Liberada por Igor, hoje \d\d:\d\d$/);
    expect(liberada!.querySelector('button')!.getAttribute('aria-label')).toBe('Tirar Bia da lista');
  });

  it('liberar pelo código como se digita: a nuvem recebe o código certo, e a lista vem de novo', async () => {
    let list = [dona];
    const t = setup(async (path, init) => {
      if (init?.method === 'POST') {
        list = [dona, bia];
        return { pessoa: { ...bia }, nova: true };
      }
      return { todos: false, pessoas: list };
    });
    await t.settle();
    t.type(' 9ty3krma ');
    t.submit();
    await t.settle();
    expect(t.request).toHaveBeenCalledWith('/v1/admin/acessos', { method: 'POST', body: { codigo: '9TY3-KRMA' } });
    expect(t.text('.msg')).toBe('Bia já pode usar o MCP.');
    expect(t.input().value).toBe('');
    expect(t.rows().length).toBe(2);
  });

  it('quem já estava, o código mal escrito e o que não existe', async () => {
    const t = setup(async (path, init) => {
      if (init?.method !== 'POST') return { todos: false, pessoas: [dona] };
      if ((init.body as { codigo: string }).codigo === 'ZZZZ-ZZZZ') throw new CloudError('Nenhuma conta usa esse código.', 'conta-nao-encontrada', 404);
      return { pessoa: { nome: 'Igor', fixa: true }, nova: false };
    });
    await t.settle();

    t.type('abc');
    t.submit();
    await t.settle();
    expect(t.request).not.toHaveBeenCalledWith('/v1/admin/acessos', jasmine.objectContaining({ method: 'POST' }));
    expect(t.text('.msg')).toBe('Um código tem 8 letras e números, como K7QF-M2XA.');
    expect(t.input().getAttribute('aria-invalid')).toBe('true');
    expect(t.host.querySelector('.msg')!.getAttribute('role')).toBe('alert');

    t.type('zzzz-zzzz');
    t.submit();
    await t.settle();
    expect(t.text('.msg')).toBe('Nenhuma conta usa o código ZZZZ-ZZZZ. Confira com a pessoa.');

    t.type('G11T-G00D');
    t.submit();
    await t.settle();
    expect(t.text('.msg')).toBe('Igor já estava na lista.');
    expect(t.input().getAttribute('aria-invalid')).toBeNull();
  });

  it('tirar: a nuvem apaga pelo id, a frase diz o que acontece com as chaves, e a lista vem de novo', async () => {
    let list = [dona, bia];
    const t = setup(async (path, init) => {
      if (init?.method === 'DELETE') {
        list = [dona];
        return null;
      }
      return { todos: false, pessoas: list };
    });
    await t.settle();
    t.rows()[1]!.querySelector('button')!.click();
    await t.settle();
    expect(t.request).toHaveBeenCalledWith('/v1/admin/acessos/u-bia', { method: 'DELETE' });
    expect(t.text('.msg')).toBe('Bia saiu da lista. As chaves dela pararam; liberada de novo, voltam a valer.');
    expect(t.rows().length).toBe(1);
  });

  it('a lista que não veio deixa tentar de novo; o campo continua de pé', async () => {
    let fail = true;
    const t = setup(async () => {
      if (fail) throw new CloudError('Sem conexão com a nuvem agora.', 'sem-rede', 0);
      return { todos: false, pessoas: [dona] };
    });
    await t.settle();
    expect(t.text('[role=alert]')).toContain('Não deu para buscar a lista agora.');
    expect(t.input()).not.toBeNull();
    fail = false;
    (t.host.querySelector('[role=alert] button') as HTMLButtonElement).click();
    await t.settle();
    expect(t.rows().length).toBe(1);
  });

  it('com `*` na configuração, avisa que todo mundo já pode', async () => {
    const t = setup(async () => ({ todos: true, pessoas: [] }));
    await t.settle();
    expect(t.text('.nota')).toContain('aberta para todo mundo');
    expect(t.text('.vazio')).toBe('Ninguém na lista ainda.');
  });

  it('a resposta da nuvem é conferida: sem a lista, nada; a pessoa sem id ou código fica de fora', () => {
    expect(parseAccess(null)).toBeNull();
    expect(parseAccess({ todos: true })).toBeNull();
    expect(parseAccess({ pessoas: [{ id: 'a' }, { id: 'b', codigo: 'K7QF-M2XA' }, null] })).toEqual({ todos: false, pessoas: [{ id: 'b', codigo: 'K7QF-M2XA', nome: 'K7QF-M2XA', fixa: false }] });
  });
});
