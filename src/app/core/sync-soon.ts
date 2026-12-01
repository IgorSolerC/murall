import { Injectable, signal } from '@angular/core';

/**
 * "Sobe já": uma mudança grande que a pessoa acabou de fazer (apagar muitas) não espera os segundos de costume da
 * sincronização (core/cloud-sync.ts ouve). À parte para quem muda não depender dela.
 */
@Injectable({ providedIn: 'root' })
export class SyncSoon {
  readonly asked = signal(0);

  ask(): void {
    this.asked.update((n) => n + 1);
  }
}
