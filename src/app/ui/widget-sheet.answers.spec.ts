import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { widgetDef } from '../core/widgets';
import { WidgetSheet } from './widget-sheet';

/** O id da resposta de quem lê, posto pela folha (PLANO-QUESTAO.md, seção 4b). */
describe('a folha do widget e o id da resposta', () => {
  let fixture: ComponentFixture<WidgetSheet>;

  async function open(name: string, values: Record<string, string>): Promise<{ values: () => Record<string, string>; args: () => string[] | null }> {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    fixture = TestBed.createComponent(WidgetSheet);
    fixture.componentRef.setInput('start', { name, values });
    fixture.componentRef.setInput('onCard', false);
    fixture.componentRef.setInput('swap', true);
    document.body.appendChild(fixture.nativeElement);
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
    return fixture.componentInstance as unknown as { values: () => Record<string, string>; args: () => string[] | null };
  }
  afterEach(() => document.querySelectorAll('app-widget-sheet').forEach((e) => e.remove()));

  it('a questão e o treino sem id ganham um; o que já tem continua com o dele; o contador não ganha nada', async () => {
    const q = widgetDef('questao')!;
    let sheet = await open('questao', q.read(['P?', 'certa: a', 'errada: b']));
    expect(sheet.values()['wid']).toMatch(/^[a-z0-9]{6}$/);
    expect(sheet.args()!.at(-1)).toBe(`id: ${sheet.values()['wid']}`);
    fixture.nativeElement.remove();
    TestBed.resetTestingModule();

    sheet = await open('questao', q.read(['P?', 'certa: a', 'errada: b', 'id: k3f9a2']));
    expect(sheet.args()!.at(-1)).toBe('id: k3f9a2');
    fixture.nativeElement.remove();
    TestBed.resetTestingModule();

    sheet = await open('treino', widgetDef('treino')!.read(['Dia', 'palavras: 来る']));
    expect(sheet.args()!.at(-1)).toMatch(/^id: [a-z0-9]{6}$/);
    fixture.nativeElement.remove();
    TestBed.resetTestingModule();

    sheet = await open('contador', { date: '2026-12-24', title: 'Natal' });
    expect(sheet.values()['wid']).toBeUndefined();
  });
});
