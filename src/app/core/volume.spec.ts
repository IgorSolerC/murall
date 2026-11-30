import { pomodoroMusicVolume, pomodoroVolume, setSoundVolume, settleSoundVolume, soundVolume, toggleMute } from './volume';

const KEY = 'meu-mural:volume';

describe('o volume do site', () => {
  let before: string | null;
  beforeEach(() => {
    before = localStorage.getItem(KEY);
    setSoundVolume(1);
    settleSoundVolume();
  });
  afterEach(() => {
    setSoundVolume(1);
    settleSoundVolume();
    if (before === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, before);
  });

  it('vai de 0 a 1 e fica guardado neste aparelho', () => {
    setSoundVolume(0.4);
    expect(soundVolume()).toBe(0.4);
    expect(JSON.parse(localStorage.getItem(KEY)!).v).toBe(0.4);
    setSoundVolume(3);
    expect(soundVolume()).toBe(1);
    setSoundVolume(-1);
    expect(soundVolume()).toBe(0);
    setSoundVolume(Number.NaN);
    expect(soundVolume()).toBe(1);
  });

  it('o alto-falante cala e volta ao volume de antes', () => {
    setSoundVolume(0.35);
    toggleMute();
    expect(soundVolume()).toBe(0);
    toggleMute();
    expect(soundVolume()).toBe(0.35);
  });

  it('arrastado até o zero, o alto-falante volta para onde a barra foi solta antes, não para os miúdos do caminho', () => {
    setSoundVolume(0.6);
    settleSoundVolume();
    // o arrasto passa por todos os números até o zero
    for (const v of [0.5, 0.3, 0.1, 0.02, 0]) setSoundVolume(v);
    settleSoundVolume();
    expect(soundVolume()).toBe(0);
    toggleMute();
    expect(soundVolume()).toBe(0.6);
  });
});

describe('o volume da música do Pomodoro', () => {
  const MUSIC = 'meu-mural:pomodoro-volume';
  let before: string | null;
  let site: string | null;
  beforeEach(() => {
    before = localStorage.getItem(MUSIC);
    site = localStorage.getItem(KEY);
    setSoundVolume(1);
    pomodoroVolume.set(1);
    pomodoroVolume.settle();
  });
  afterEach(() => {
    setSoundVolume(1);
    settleSoundVolume();
    pomodoroVolume.set(1);
    pomodoroVolume.settle();
    for (const [k, v] of [[MUSIC, before], [KEY, site]] as const) {
      if (v === null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    }
  });

  it('fica na chave dele, neste aparelho, e não mexe no volume do site', () => {
    pomodoroVolume.set(0.4);
    expect(pomodoroVolume.value()).toBe(0.4);
    expect(JSON.parse(localStorage.getItem(MUSIC)!).v).toBe(0.4);
    expect(soundVolume()).toBe(1);
  });

  it('a música toca no volume do site vezes o dela', () => {
    pomodoroVolume.set(0.5);
    setSoundVolume(0.6);
    expect(pomodoroMusicVolume()).toBeCloseTo(0.3, 5);
    // calar o site cala a música; calar a música não cala o site
    toggleMute();
    expect(pomodoroMusicVolume()).toBe(0);
    toggleMute();
    pomodoroVolume.toggleMute();
    expect(pomodoroMusicVolume()).toBe(0);
    expect(soundVolume()).toBe(0.6);
    pomodoroVolume.toggleMute();
    expect(pomodoroVolume.value()).toBe(0.5);
  });

  it('outra aba mexeu: esta acompanha', () => {
    pomodoroVolume.value();
    localStorage.setItem(MUSIC, JSON.stringify({ v: 0.25 }));
    window.dispatchEvent(new StorageEvent('storage', { key: MUSIC }));
    expect(pomodoroVolume.value()).toBe(0.25);
  });
});
