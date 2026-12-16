import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Bonus, sanitizeReview } from '../core/review';
import { Cloud } from '../core/cloud-config';
import { CloudAccount } from '../core/cloud-account';
import { SHARED_AUTO } from '../core/shared-store';
import { BonusTally } from './bonus';
import { StudyReport } from './study-report';
import { VerdictPicker } from './verdict';
import { StudyStore } from '../core/study-store';
import { ReviewStore } from '../core/review-store';
import { LocalData } from '../core/local-data';

class MemoryData {
  private readonly map = new Map<string, string>();
  readonly where = 'local';
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  onExternalChange(): void {
    // nada
  }
  takeForeign(): null {
    return null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

/** O brilho relativo de "rgb(…)", "rgba(…)" ou "color(srgb …)" sobre um fundo dado. */
function brilho(cor: string, fundo: [number, number, number]): number {
  const n = cor.match(/[\d.]+/g)!.map(Number);
  const srgb = cor.startsWith('color(');
  const rgb = n.slice(0, 3).map((v) => (srgb ? v * 255 : v));
  const a = n.length > 3 ? n[3] : 1;
  const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const [R, G, B] = rgb.map((v, i) => lin(v * a + fundo[i] * (1 - a)));
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

function contraste(cor: string, fundo: [number, number, number]): number {
  const [a, b] = [brilho(cor, fundo), brilho(`rgb(${fundo.join(',')})`, fundo)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

/** Peças e diálogos montados dentro de `.leitura-escura`: contraste garantido sobre o grafite e reset nas folhas claras. */
@Component({
  imports: [VerdictPicker, BonusTally, StudyReport],
  template: `
    <div
      class="leitura-escura"
      style="--paper: #1f1d1b; --papel-ficha: #1f1d1b; --ink: #ece6db; --ink-2: rgb(236 230 219 / 0.74); --campo-papel: #2b2825; background: #1f1d1b; padding: 16px"
    >
      <app-verdict-picker [value]="'chato'" />
      <app-bonus-tally [bonuses]="bonuses" />
      <app-study-report note="nota-escura-1" />
      <dialog class="sheet folha-bonus" open>
        <div class="ficha"><button type="button" class="btn-ink">Pronto</button></div>
      </dialog>
      <dialog class="atelie" open>
        <div class="corpo"><span>Ateliê</span></div>
      </dialog>
    </div>
  `,
})
class NaLeituraEscura {
  readonly bonuses: Bonus[] = [
    { id: 'trilha', label: 'Trilha', kind: 'favor' },
    { id: 'longo', label: 'Longo demais', kind: 'contra' },
  ];
}

describe('Pequenas telas e peças dentro da leitura escura', () => {
  it('diálogos (sheet e atelie) resetam o papel claro, e vereditos/bônus/progresso mantêm contraste legível', async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: LocalData, useClass: MemoryData },
        { provide: SHARED_AUTO, useValue: false },
        { provide: Cloud, useValue: { ready: Promise.resolve(), config: signal(null) } },
        { provide: CloudAccount, useValue: { account: signal(null), signedIn: signal(false), request: async () => ({}), refresh: async () => undefined } },
      ],
    });
    const reviews = TestBed.inject(ReviewStore);
    reviews.add(
      sanitizeReview({
        id: 'nota-escura-1',
        kind: 'anotacoes',
        game: { name: 'Carta', coverUrl: null, source: 'manual' },
        scores: { final: 0 },
        status: 'finalizado',
        difficulty: 'nenhuma',
        verdict: null,
        category: 'Grupo',
        text: 'verso',
        completedAt: '2026-03-14',
        stock: 'amarelo',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      })!,
    );
    const study = TestBed.inject(StudyStore);
    const deck = study.addDeck('Baralho', 'amarelo', null, undefined, 'Grupo');
    expect(reviews.get('nota-escura-1')?.category).withContext('nota com grupo').toBe('Grupo');
    expect(deck).withContext('baralho criado').toBeTruthy();
    study.addCard('nota-escura-1', [deck], { title: 'Frente' }, true);
    study.answer('nota-escura-1', true, deck);
    study.answer('nota-escura-1', false, deck);
    expect(study.cardOf().get('nota-escura-1')).withContext('carta cadastrada').toBeDefined();

    const fixture = TestBed.createComponent(NaLeituraEscura);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const preto: [number, number, number] = [21, 21, 21];
    const creme: [number, number, number] = [247, 244, 236];
    const grafite: [number, number, number] = [31, 29, 27];

    // 1. Diálogos de folha clara (.sheet:not(.reader) e .atelie) não herdam o grafite de .leitura-escura
    const folha = root.querySelector<HTMLElement>('dialog.sheet.folha-bonus')!;
    const atelie = root.querySelector<HTMLElement>('dialog.atelie')!;
    expect(getComputedStyle(folha).getPropertyValue('--paper').trim()).toBe('#f7f4ec');
    expect(getComputedStyle(folha).getPropertyValue('--ink').trim()).toBe('#151515');
    expect(getComputedStyle(atelie).getPropertyValue('--papel-ficha').trim()).toBe('#fbf9f2');
    expect(getComputedStyle(atelie).getPropertyValue('--ink').trim()).toBe('#151515');

    // 2. Veredito "Chato" selecionado mantém texto claro sobre a tarja preta (antes era grafite sobre preto)
    const chato = root.querySelector<HTMLElement>('app-verdict-picker .canhoto.colado.tarja-rasgada')!;
    expect(contraste(getComputedStyle(chato).color, preto)).withContext('texto de Chato sobre tarja preta').toBeGreaterThan(10);

    // 3. Resumo de bônus (BonusTally) mantém papel claro no .favor e preto no .contra
    const favor = root.querySelector<HTMLElement>('app-bonus-tally .favor')!;
    const contra = root.querySelector<HTMLElement>('app-bonus-tally .contra')!;
    expect(contraste(getComputedStyle(favor).color, creme)).withContext('bônus a favor legível').toBeGreaterThan(10);
    expect(contraste(getComputedStyle(contra).color, preto)).withContext('bônus contra legível').toBeGreaterThan(10);

    // 4. Progresso de estudo (StudyReport) mantém o selo de nível legível sobre o grafite
    const nivel = root.querySelector<HTMLElement>('app-study-report .nivel')!;
    expect(contraste(getComputedStyle(nivel).color, grafite)).withContext('selo de nível sobre grafite').toBeGreaterThan(4.5);

    fixture.nativeElement.remove();
  });
});
