import { catchUpOtherTabs, freezeStorage, onOtherTab, readJson, readText, removeKey, thawStorage, tookFromOtherTab, writeJson, writeText } from './storage';

describe('storage', () => {
  const KEY = 'meu-mural:teste-storage';
  afterEach(() => localStorage.removeItem(KEY));

  it('guarda e lê texto e JSON', () => {
    writeText(KEY, 'oi');
    expect(readText(KEY)).toBe('oi');
    writeJson(KEY, { a: [1, 2] });
    expect(localStorage.getItem(KEY)).toBe('{"a":[1,2]}');
    expect(readJson<{ a: number[] }>(KEY)).toEqual({ a: [1, 2] });
    removeKey(KEY);
    expect(readText(KEY)).toBeNull();
    expect(readJson(KEY)).toBeNull();
  });

  it('JSON ilegível vira null', () => {
    localStorage.setItem(KEY, '{quebrado');
    expect(readJson(KEY)).toBeNull();
  });

  it('sem armazenamento, nada sobe: ler dá null e gravar ou tirar não faz nada', () => {
    spyOn(Storage.prototype, 'getItem').and.throwError('SecurityError');
    spyOn(Storage.prototype, 'setItem').and.throwError('QuotaExceededError');
    const remove = spyOn(Storage.prototype, 'removeItem').and.throwError('SecurityError');
    expect(readText(KEY)).toBeNull();
    expect(readJson(KEY)).toBeNull();
    expect(() => writeText(KEY, 'x')).not.toThrow();
    expect(() => writeJson(KEY, { x: 1 })).not.toThrow();
    expect(() => removeKey(KEY)).not.toThrow();
    // o afterEach ainda roda com o espião
    remove.and.callThrough();
  });

  it('um valor que não vira JSON também não sobe', () => {
    const loop: Record<string, unknown> = {};
    loop['eu'] = loop;
    expect(() => writeJson(KEY, loop)).not.toThrow();
    expect(readText(KEY)).toBeNull();
  });

  it('removeKey respeita freezeStorage', () => {
    writeText(KEY, 'fica');
    freezeStorage();
    try {
      removeKey(KEY);
    } finally {
      thawStorage();
    }
    expect(readText(KEY)).toBe('fica');
  });

  it('onOtherTab entrega o mesmo before para vários ouvintes e ignora aviso atrasado já acompanhado por catchUpOtherTabs', () => {
    writeJson(KEY, { a: 1 });
    const a: (string | null)[] = [];
    const b: (string | null)[] = [];
    const stopA = onOtherTab(KEY, (before) => a.push(before));
    const stopB = onOtherTab(KEY, (before) => b.push(before));
    try {
      localStorage.setItem(KEY, '{"a":2}');
      window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: '{"a":2}', storageArea: localStorage }));
      expect(a).toEqual(['{"a":1}']);
      expect(b).toEqual(['{"a":1}']);

      // outra aba grava e catchUpOtherTabs acompanha antes do evento storage chegar
      localStorage.setItem(KEY, '{"a":3}');
      catchUpOtherTabs();
      expect(a).toEqual(['{"a":1}', '{"a":2}']);
      expect(b).toEqual(['{"a":1}', '{"a":2}']);

      // evento atrasado não dispara os ouvintes uma segunda vez
      window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: '{"a":3}', storageArea: localStorage }));
      expect(a).toEqual(['{"a":1}', '{"a":2}']);
      expect(b).toEqual(['{"a":1}', '{"a":2}']);
    } finally {
      stopA();
      stopB();
    }
  });

  it('writeText limpa tookFromOtherTab para não suprimir a próxima gravação', () => {
    writeJson(KEY, { a: 1 });
    const stop = onOtherTab(KEY, () => undefined);
    try {
      tookFromOtherTab(KEY, { a: 1 });
      writeText(KEY, '{"a":2}');
      expect(writeJson(KEY, { a: 1 })).toBeTrue();
      expect(localStorage.getItem(KEY)).toBe('{"a":1}');
    } finally {
      stop();
    }
  });
});
