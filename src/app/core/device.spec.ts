import { DEVICE_KEY, deviceName, sanitizeDevice, thisDevice } from './device';
import { freezeStorage, thawStorage } from './storage';

describe('device', () => {
  it('thisDevice não falha se o armazenamento estiver bloqueado ou cheio', () => {
    const broken = {
      getItem: () => {
        throw new DOMException('SecurityError', 'SecurityError');
      },
      setItem: () => {
        throw new DOMException('QuotaExceededError', 'QuotaExceededError');
      },
    };
    const tag = thisDevice(broken);
    expect(tag.id).toMatch(/^[\w-]{4,64}$/);
    expect(tag.nome.length).toBeGreaterThan(0);
  });

  it('thisDevice não grava quando o armazenamento está congelado', () => {
    const map = new Map<string, string>();
    const kv = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
    freezeStorage();
    try {
      const tag = thisDevice(kv);
      expect(tag.id).toMatch(/^[\w-]{4,64}$/);
      expect(map.has(DEVICE_KEY)).toBeFalse();
    } finally {
      thawStorage();
    }
  });

  it('deviceName e sanitizeDevice tratam entradas normais e inválidas', () => {
    expect(deviceName('Mozilla/5.0 (Windows NT 10.0) Chrome/120.0')).toBe('Chrome no Windows');
    expect(sanitizeDevice({ id: 'dev123', nome: '  Chrome  ' })).toEqual({ id: 'dev123', nome: 'Chrome' });
    expect(sanitizeDevice({ id: 'x', nome: 'curto' })).toBeNull();
  });
});
