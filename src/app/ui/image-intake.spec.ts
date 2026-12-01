import { EnvironmentInjector, createEnvironmentInjector, provideZonelessChangeDetection, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { deleteDatabase } from '../core/erase-save';
import { IMAGES_DB } from '../core/image-store';
import { samplePng } from '../core/images.spec';
import { LeftOut } from '../core/left-out';
import { ImageIntake, StoredPicture, intakeText } from './image-intake';
import { Toasts } from './toast';

describe('trazer imagens pela fila (ui/image-intake.ts)', () => {
  let env: EnvironmentInjector;
  let intake: ImageIntake;
  let toasts: Toasts;
  let gone = false;

  beforeEach(async () => {
    await deleteDatabase(IMAGES_DB);
    gone = false;
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    env = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
    intake = runInInjectionContext(env, () => new ImageIntake());
    toasts = TestBed.inject(Toasts);
  });
  afterEach(async () => {
    if (!gone) env.destroy();
    toasts.dismiss();
    await deleteDatabase(IMAGES_DB);
  });

  /** `n` imagens diferentes (a mesma guardaria um id só). */
  async function files(n: number): Promise<File[]> {
    const out: File[] = [];
    for (let i = 0; i < n; i++) out.push(new File([await samplePng(20 + i, 10)], `foto${i}.png`, { type: 'image/png' }));
    return out;
  }

  it('o aviso conta as que entraram, onde, e as de fora', () => {
    expect(intakeText(1, 'no texto', 0)).toBe('1 imagem entrou no texto.');
    expect(intakeText(38, 'no canvas', 2)).toBe('38 imagens entraram no canvas (2 ficaram de fora).');
    expect(intakeText(0, 'no canvas', 1)).toBe('Nenhuma imagem entrou (1 ficou de fora).');
  });

  it('muitas entram em lotes, na ordem, com o andamento e o Parar; o aviso do fim tem o Desfazer e o "Ver quais"', async () => {
    const lots: number[] = [];
    const got: StoredPicture[] = [];
    const seen: string[] = [];
    let undone = 0;
    const list = await files(14);
    list.splice(5, 0, new File(['oi'], 'nota.txt', { type: 'text/plain' }), new File(['x'], 'quebrada.png', { type: 'image/png' }));
    await intake.bring(list, {
      where: 'no canvas',
      undo: () => undone++,
      land: (p) => {
        lots.push(p.length);
        got.push(...p);
        TestBed.tick();
        seen.push(`${toasts.progress()?.title} ${toasts.progress()?.stop?.label}`);
        return p.length;
      },
    });
    expect(lots).toEqual([6, 6, 2]);
    expect(got.map((p) => (p.kind === 'imagem' ? p.w : 0))).toEqual(Array.from({ length: 14 }, (_, i) => 20 + i));
    expect(seen.at(-1)).toBe('Guardando 15 imagens Parar');
    TestBed.tick();
    expect(toasts.progress()).toBeNull();
    expect(toasts.current()!.text).toBe('14 imagens entraram no canvas (2 ficaram de fora).');
    toasts.current()!.action!.run();
    expect(undone).toBe(1);
    toasts.current()!.also!.run();
    const left = TestBed.inject(LeftOut).opened()!;
    expect(left.left.map((l) => [l.name, l.why]).sort()).toEqual([['nota.txt', 'nao-imagem'], ['quebrada.png', 'nao-abriu']]);
    expect(left.icon).toBe('imagem');
  });

  it('uma só entra calada; a que não abre diz por quê', async () => {
    const [one] = await files(1);
    let n = 0;
    await intake.bring([one], { where: 'no texto', land: (p) => (n += p.length) });
    expect(n).toBe(1);
    expect(toasts.current()).toBeNull();
    await intake.bring([new File(['x'], 'quebrada.png', { type: 'image/png' })], { where: 'no texto', land: (p) => p.length });
    expect(toasts.current()!.text).toContain('imagem');
  });

  it('a tela que fecha para a fila: o que entrou fica, e o aviso diz das outras', async () => {
    let n = 0;
    await intake.bring(await files(14), {
      where: 'no canvas',
      land: (p) => {
        n += p.length;
        env.destroy();
        gone = true;
        return p.length;
      },
    });
    expect(n).toBe(6);
    expect(toasts.current()!.text).toBe('6 imagens entraram no canvas (8 ficaram de fora).');
    TestBed.tick();
    expect(toasts.progress()).toBeNull();
  });

  it('o lugar cheio fica com as que couberam', async () => {
    await intake.bring(await files(4), { where: 'no canvas', land: () => 3 });
    expect(toasts.current()!.text).toBe('3 imagens entraram no canvas (1 ficou de fora).');
  });
});
