import { oneTabAtATime } from './tab-lock';

describe('oneTabAtATime', () => {
  it('executa a função e devolve o resultado', async () => {
    expect(await oneTabAtATime('meu-mural:teste-lock', async () => 42)).toBe(42);
  });

  it('roda direto se navigator.locks.request recusar abrir (SecurityError em contexto restrito)', async () => {
    if (!navigator.locks) return;
    spyOn(navigator.locks, 'request').and.callFake(() => Promise.reject(new DOMException('bloqueado', 'SecurityError')));
    let calls = 0;
    const res = await oneTabAtATime('meu-mural:teste-lock', async () => {
      calls++;
      return 'ok';
    });
    expect(res).toBe('ok');
    expect(calls).toBe(1);
  });

  it('propaga o erro da própria função sem tentar rodar uma segunda vez', async () => {
    let calls = 0;
    await expectAsync(
      oneTabAtATime('meu-mural:teste-lock', async () => {
        calls++;
        throw new Error('falhou dentro');
      }),
    ).toBeRejectedWithError('falhou dentro');
    expect(calls).toBe(1);
  });
});
