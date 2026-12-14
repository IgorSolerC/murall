import { ImageSync } from '../core/image-sync';
import { ApiRequests } from '../core/api-requests';
import { SharedGroupsStore } from '../core/shared-groups-store';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CloudSync } from '../core/cloud-sync';
import { SharedStore } from '../core/shared-store';
import { SyncProgress, incomingLine } from './sync-progress';
import { QUIET_AFTER, QUIET_STAY, Toasts } from './toast';

describe('o andamento da sincronização', () => {
  it('a linha fala primeiro do que está na tela', () => {
    expect(incomingLine({ done: 0, total: 2 }, { done: 0, total: 342 })).toBe('Este grupo: faltam 2 · ao todo, faltam 342');
    expect(incomingLine({ done: 1, total: 2 }, { done: 25, total: 26 })).toBe('25 chegaram · falta 1');
    expect(incomingLine({ done: 2, total: 2 }, { done: 25, total: 342 })).toBe('Este grupo já está pronto · faltam 317 de outros');
    expect(incomingLine({ done: 0, total: 0 }, { done: 25, total: 342 })).toBe('O que está aberto já está pronto · faltam 317 de outros');
    expect(incomingLine({ done: 2, total: 2 }, { done: 342, total: 342 })).toBe('Terminando');
  });

  it('as anotações chegando e o mural descendo são linhas do bilhete, e somem no fim', () => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2026-12-01T12:00:00Z'));
    try {
      const incoming = signal<unknown>(null);
      const firstDownload = signal(false);
      const uploading = signal<unknown>(null);
      const downloading = signal<unknown>(null);
      const moving = signal<unknown>(null);
      const applying = signal<unknown>(null);
      TestBed.configureTestingModule({
        providers: [provideZonelessChangeDetection(), { provide: SharedStore, useValue: { incoming } }, { provide: SharedGroupsStore, useValue: { moving, names: () => new Map([['g1', 'Casa']]) } }, { provide: ApiRequests, useValue: { applying } }, { provide: ImageSync, useValue: { uploading, downloading } }, { provide: CloudSync, useValue: { firstDownload } }],
      });
      const toasts = TestBed.inject(Toasts);
      TestBed.inject(SyncProgress);
      firstDownload.set(true);
      incoming.set({ done: 0, total: 342, here: { done: 0, total: 2 } });
      TestBed.tick();
      expect(toasts.works()).toEqual([]);
      jasmine.clock().tick(QUIET_AFTER);
      expect(toasts.works().map((w) => [w.title, w.total, w.stop!.label])).toEqual([['Atualizando as anotações', 342, 'Esconder'], ['Trazendo o seu mural', 0, 'Esconder']]);
      firstDownload.set(false);
      incoming.set(null);
      TestBed.tick();
      jasmine.clock().tick(QUIET_STAY);
      expect(toasts.works()).toEqual([]);
      uploading.set({ done: 3, total: 30 });
      downloading.set({ done: 10, total: 300 });
      TestBed.tick();
      jasmine.clock().tick(1_500);
      expect(toasts.works().map((w) => [w.title, w.line])).toEqual([
        ['Enviando as imagens para a nuvem', '3 de 30 subiram'],
        ['Baixando as imagens', '10 de 300 chegaram · as da tela primeiro'],
      ]);
      uploading.set(null);
      downloading.set(null);
      TestBed.tick();
      jasmine.clock().tick(QUIET_STAY);
      moving.set({ grupo: 'g1', faltam: 150 });
      applying.set({ done: 10, total: 100 });
      TestBed.tick();
      moving.set({ grupo: 'g1', faltam: 110 });
      TestBed.tick();
      jasmine.clock().tick(QUIET_AFTER);
      expect(toasts.works().map((w) => [w.title, w.line, w.done, w.total])).toEqual([
        ['Levando para Casa', 'Faltam 110', 40, 150],
        ['Recebendo os pedidos das AIs', '10 de 100 entraram', 10, 100],
      ]);
      moving.set(null);
      applying.set(null);
      TestBed.tick();
      jasmine.clock().tick(QUIET_STAY);
      expect(toasts.works()).toEqual([]);
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('mantém o botão Esconder durante QUIET_STAY e limpa os bilhetes ao ser destruído', () => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2026-12-01T12:00:00Z'));
    try {
      const uploading = signal<unknown>(null);
      TestBed.configureTestingModule({
        providers: [
          provideZonelessChangeDetection(),
          { provide: SharedStore, useValue: { incoming: signal(null) } },
          { provide: SharedGroupsStore, useValue: { moving: signal(null), names: () => new Map() } },
          { provide: ApiRequests, useValue: { applying: signal(null) } },
          { provide: ImageSync, useValue: { uploading, downloading: signal(null) } },
          { provide: CloudSync, useValue: { firstDownload: signal(false) } },
        ],
      });
      const toasts = TestBed.inject(Toasts);
      TestBed.inject(SyncProgress);
      uploading.set({ done: 5, total: 30 });
      TestBed.tick();
      jasmine.clock().tick(QUIET_AFTER);
      expect(toasts.works().length).toBe(1);
      // terminou rápido: durante QUIET_STAY continua mostrando 30/30 com o botão Esconder clicável
      uploading.set(null);
      TestBed.tick();
      expect(toasts.works().length).toBe(1);
      expect(toasts.works()[0].done).toBe(30);
      expect(toasts.works()[0].stop?.label).toBe('Esconder');
      toasts.works()[0].stop!.run();
      expect(toasts.works()).toEqual([]);
    } finally {
      jasmine.clock().uninstall();
    }
  });
});
