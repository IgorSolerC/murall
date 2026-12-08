import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { NoteFolder } from '../core/folders';
import { FolderPath } from './folder-path';

@Component({
  imports: [FolderPath],
  template: `<div class="pasta" style="width: 640px"><app-folder-path group="Japones" [path]="caminho" /></div>`,
})
class Host {
  readonly caminho = [
    { id: 'p1', name: 'Conversas' },
    { id: 'p2', name: 'Explicação Frases' },
  ] as unknown as NoteFolder[];
}

/** O caminho da pasta, como o dono pediu em 08/dez/2026: a seta de subir longe da borda da barra e as setinhas
 *  entre os pedaços no meio da altura do texto (antes, o svg sentava na linha de base e subia). */
describe('FolderPath: as setas do caminho', () => {
  let host: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [Host], providers: [provideZonelessChangeDetection()] });
    const f = TestBed.createComponent(Host);
    host = f.nativeElement as HTMLElement;
    document.body.append(host);
    await f.whenStable();
  });

  afterEach(() => host.remove());

  it('as setinhas entre os pedaços ficam no meio do texto', () => {
    const seps = [...host.querySelectorAll('lucide-icon.sep')];
    expect(seps.length).toBe(2);
    for (const sep of seps) {
      const svg = sep.querySelector('svg')!.getBoundingClientRect();
      const nome = sep.nextElementSibling!.getBoundingClientRect();
      expect(Math.abs(svg.top + svg.height / 2 - (nome.top + nome.height / 2))).toBeLessThan(1);
    }
  });

  it('a seta de subir não encosta na borda da barra', () => {
    const barra = host.querySelector('.pasta')!.getBoundingClientRect();
    const seta = host.querySelector('.subir svg')!.getBoundingClientRect();
    expect(seta.left - barra.left).toBeGreaterThanOrEqual(14);
  });
});
