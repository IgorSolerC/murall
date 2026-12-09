import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { linhaDaQuestao } from '../../../contrato/api-v1/widget-questao';
import { parseWidgetLine } from '../core/widgets';
import { NoteWidget, lazyWidgetLoaded } from './note-widget';

const QUESTAO = parseWidgetLine(
  linhaDaQuestao({
    pergunta: 'Qual é a capital do Brasil?',
    modo: 'uma',
    alternativas: [
      { texto: 'São Paulo', certa: false, porque: '' },
      { texto: 'Brasília', certa: true, porque: '' },
    ],
  })!,
)!.args;

/** A questão e a ficha colada vêm por um import() à parte (ver `NoteWidget.lazy`). */
describe('o widget que vem à parte (a questão, a ficha colada)', () => {
  function monta() {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideRouter([])] });
    const fixture = TestBed.createComponent(NoteWidget);
    fixture.componentRef.setInput('name', 'questao');
    fixture.componentRef.setInput('args', QUESTAO);
    return fixture;
  }

  it('já carregada uma vez, a questão desenha no primeiro quadro, sem o lugar de espera (pedido do dono em 09/dez)', async () => {
    const primeira = monta();
    primeira.detectChanges();
    const deadline = Date.now() + 4000;
    while (!lazyWidgetLoaded('questao') && Date.now() < deadline) await new Promise((r) => setTimeout(r, 20));
    expect(lazyWidgetLoaded('questao')).toBeTrue();
    primeira.destroy();
    TestBed.resetTestingModule();

    // a segunda (abrir a anotação de novo, entrar no Editar): na primeira passada, sem esperar nada
    const segunda = monta();
    segunda.detectChanges();
    const el = segunda.nativeElement as HTMLElement;
    expect(el.querySelector('.esperando')).toBeNull();
    expect(el.querySelector('app-question-widget')).not.toBeNull();
    segunda.destroy();
  });

  it('o primeiro widget que aparece já traz as duas peças à parte, num momento calmo', async () => {
    const f = monta();
    f.componentRef.setInput('name', 'contador');
    f.componentRef.setInput('args', ['2030-01-01']);
    f.detectChanges();
    const deadline = Date.now() + 4000;
    while (!(lazyWidgetLoaded('questao') && lazyWidgetLoaded('nota')) && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 20));
    }
    expect(lazyWidgetLoaded('nota')).toBeTrue();
    expect(lazyWidgetLoaded('questao')).toBeTrue();
    f.destroy();
  });
});
