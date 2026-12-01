import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CloudSync } from '../core/cloud-sync';
import { SharedStore } from '../core/shared-store';
import { SyncProgress, incomingLine } from './sync-progress';
import { QUIET_AFTER, QUIET_STAY, Toasts } from './toast';

describe('o andamento da sincronização', () => {
  it('a linha fala primeiro do que está na tela', () => {
    expect(incomingLine({ done: 0, total: 2 }, { done: 0, total: 342 })).toBe('Este grupo: faltam 2 · ao todo, faltam 342');
    expect(incomingLine({ done: 1, total: 2 }, { done: 25, total: 26 })).toBe('Este grupo: falta 1 · ao todo, falta 1');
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
      TestBed.configureTestingModule({
        providers: [provideZonelessChangeDetection(), { provide: SharedStore, useValue: { incoming } }, { provide: CloudSync, useValue: { firstDownload } }],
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
    } finally {
      jasmine.clock().uninstall();
    }
  });
});
