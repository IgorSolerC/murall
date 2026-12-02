import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { escreveTreino, leTreino } from '../../../contrato/api-v1/widgets-dicionario';
import { DEFAULT_SETUP, DRILL_SETUP_KEY, DrillSetup } from '../core/dictionary/drill';
import { DRILL_RESULTS_KEY, DrillResults, RESULTS_MAX, drillKey, mergeResults, sanitizeResults } from '../core/dictionary/drill-results';
import { detailsSaid, drillIdentity, poolOf, setupOf, withSetup, wordsSaid } from '../core/dictionary/drill-widget';
import { NO_MARK_LOOKUP } from '../core/dictionary/dictionary';
import { DICT_MARKS_KEY, DictionaryMarks } from '../core/dictionary/marks-store';
import { dictionaryWords } from '../core/dictionary/words';
import { SPEECH, UTTERANCE, Voz } from '../core/voz';
import { FakeSpeech, GOOGLE_JA, fakeUtterance } from '../testing/fala-falsa';
import { DrillField } from './drill-field';
import { DrillWidget } from './drill-widget';
import { WordDrillSetup } from './word-drill-setup';

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const words = dictionaryWords().words;
const word = (text: string) => words.find((w) => w.text === text)!;
const texts = (l: readonly { text: string }[]) => l.map((w) => w.text);

/** O widget Treino (PLANO-WIDGETS-DICIONARIO.md, seção 4). */
describe('widget Treino', () => {
  let fixture: ComponentFixture<DrillWidget>;
  let el: HTMLElement;
  const KEYS = [DICT_MARKS_KEY, DRILL_RESULTS_KEY, DRILL_SETUP_KEY];

  beforeEach(() => {
    KEYS.forEach((k) => localStorage.removeItem(k));
    const fake = new FakeSpeech();
    fake.setVoices([GOOGLE_JA]);
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideRouter([]), { provide: SPEECH, useValue: fake }, { provide: UTTERANCE, useValue: fakeUtterance }] });
  });
  afterEach(() => {
    for (const d of document.querySelectorAll<HTMLDialogElement>('.mesa-de-palavras dialog, app-word-drill-setup dialog, app-study-drill-picker dialog')) d.close();
    document.querySelectorAll('.mesa-de-palavras').forEach((n) => n.remove());
    el?.remove();
    TestBed.inject(Voz).stop();
    KEYS.forEach((k) => localStorage.removeItem(k));
  });

  async function settle(f: ComponentFixture<unknown> = fixture): Promise<void> {
    for (let i = 0; i < 3; i++) {
      f.detectChanges();
      await f.whenStable();
      await wait();
    }
  }
  async function open(...args: string[]): Promise<void> {
    fixture = TestBed.createComponent(DrillWidget);
    fixture.componentRef.setInput('args', args);
    el = fixture.nativeElement;
    document.body.appendChild(el);
    await settle();
  }
  const train = () => el.querySelector<HTMLButtonElement>('.treinar')!;

  describe('o que ele treina', () => {
    it('as palavras escolhidas são exatamente elas, na ordem escrita, sem passar pelas marcas; as que não se treinam ficam de fora', () => {
      const t = leTreino(['palavras: 行く, 来る, 〜ます, xyzzy']);
      const p = poolOf(t, words, NO_MARK_LOOKUP);
      expect(texts(p.pool)).toEqual(['行く', '来る']);
      expect(p.lost).toEqual(['xyzzy']);
      expect(texts(p.untrainable)).toEqual(['〜ます']);
    });

    it('o De onde são as de quem treina, com os filtros de escrita', () => {
      const t = leTreino(['de: aprendidas', 'escrita: sem kanji']);
      const marks = { learned: (w: { text: string }) => ['来る', 'テレビ'].includes(w.text), favorite: () => false };
      expect(texts(poolOf(t, words, marks).pool)).toEqual(['テレビ']);
      expect(poolOf(t, words, NO_MARK_LOOKUP).pool).toEqual([]);
      expect(poolOf(leTreino([]), words, marks).pool).toEqual([]);
    });

    it('a montagem vai e volta sem perder nada', () => {
      for (const args of [
        ['treinar: escrever, jp-pt', `palavras: 行く#${word('行く').id}, 来る#${word('来る').id}`, 'dicas: som', 'mostrar: falado', 'quantas: 12', 'ordem: lista'],
        ['treinar: pt-jp', 'de: favoritas', 'escrita: com kanji, sem katakana', 'quantas: 20'],
        ['treinar: escrever', 'de: aprendidas', 'responder: leitura', 'erradas: voltam'],
      ]) {
        const t = leTreino(args);
        expect(escreveTreino(withSetup(t, setupOf(t, words), words))).toEqual(args);
      }
    });

    it('pela leitura: escreve-se só quando muda alguma coisa, lê-se com outros nomes, e a peça diz', () => {
      expect(leTreino(['de: todas', 'responder: kana']).responder).toBe('leitura');
      expect(leTreino(['de: todas', 'responder: hiragana']).responder).toBe('leitura');
      expect(leTreino(['de: todas', 'responder: voar']).responder).toBe('escrita');
      expect(escreveTreino(leTreino(['de: todas', 'responder: escrita']))).toEqual(['treinar: escrever', 'de: todas']);
      // sem kanji nenhum, a leitura não muda nada
      expect(escreveTreino(leTreino(['de: todas', 'escrita: sem kanji', 'responder: leitura']))).toEqual(['treinar: escrever', 'de: todas', 'escrita: sem kanji']);
      expect(setupOf(leTreino(['palavras: 可愛い', 'responder: leitura']), words).by).toBe('leitura');
      expect(detailsSaid(leTreino(['palavras: 可愛い', 'responder: leitura']))).toEqual(['pela leitura']);
      // um título que se leria como a opção vai com o nome dele
      expect(escreveTreino({ ...leTreino(['palavras: 可愛い']), titulo: 'Responder: leitura' })![0]).toBe('título: Responder: leitura');
    });

    it('as erradas voltam: escreve-se só quando voltam, lê-se com outros nomes, e a peça diz', () => {
      expect(leTreino(['de: todas', 'erradas: até acertar']).erradas).toBe('voltam');
      expect(leTreino(['de: todas', 'as que errar: repetir']).erradas).toBe('voltam');
      expect(leTreino(['de: todas', 'erradas: uma vez']).erradas).toBe('uma-vez');
      expect(leTreino(['de: todas', 'erradas: talvez']).erradas).toBe('uma-vez');
      expect(escreveTreino(leTreino(['de: todas', 'erradas: uma vez']))).toEqual(['treinar: escrever', 'de: todas']);
      expect(setupOf(leTreino(['palavras: 来る', 'erradas: voltam']), words).wrong).toBe('voltam');
      expect(detailsSaid(leTreino(['palavras: 来る', 'erradas: voltam']))).toEqual(['as erradas voltam']);
    });

    it('o que se diz dele', () => {
      expect(wordsSaid(leTreino(['palavras: 来る']), 1)).toBe('1 palavra');
      expect(wordsSaid(leTreino(['palavras: 来る', 'quantas: 10']), 65)).toBe('10 de 65 palavras');
      expect(wordsSaid(leTreino(['de: aprendidas']), 30)).toBe('30 palavras, das suas aprendidas');
    });
  });

  it('mostra o título, os jeitos, quantas, e a lista que abre', async () => {
    await open('Escrita do dia', 'treinar: escrever, pt-jp', 'palavras: 来る, 行く', 'dicas: som');
    expect(el.querySelector('.nome-treino')!.textContent!.trim()).toBe('Escrita do dia');
    expect(el.querySelectorAll('.selo').length).toBe(2);
    expect(el.querySelector('.conta')!.textContent).toContain('2 palavras · dica: som');
    expect(el.querySelector('.palavras')).toBeNull();
    el.querySelector<HTMLButtonElement>('.abre-lista')!.click();
    await settle();
    expect([...el.querySelectorAll('.pal-ja')].map((b) => b.textContent)).toEqual(['来る', '行く']);
    fixture.componentRef.setInput('args', ['palavras: 来る', 'lista: sem']);
    await settle();
    expect(el.querySelector('.lista')).toBeNull();
    expect(el.querySelector('.nome-treino')!.textContent!.trim()).toBe('Treino de japonês');
  });

  it('a ema e a faixa têm o mesmo botão; no Visual, o título é um campo', async () => {
    for (const jeito of ['ema', 'faixa']) {
      await open('Revisão', 'palavras: 来る', jeito);
      expect(el.querySelector(`.jeito-${jeito}`)).not.toBeNull();
      expect(train().disabled).toBeFalse();
      fixture.componentRef.setInput('editavel', true);
      await settle();
      expect(el.querySelector<HTMLInputElement>('input.campo-peca')!.value).toBe('Revisão');
      el.remove();
    }
  });

  it('sem palavras para treinar, o botão apaga e diz por quê; marcar uma como aprendida acende', async () => {
    await open('de: aprendidas');
    expect(train().disabled).toBeTrue();
    expect(el.querySelector('.problema')!.textContent).toContain('aprendida');
    TestBed.inject(DictionaryMarks).setLearned(word('来る'), true);
    await settle();
    expect(train().disabled).toBeFalse();
    fixture.componentRef.setInput('args', ['palavras: xyzzy']);
    await settle();
    expect(train().disabled).toBeTrue();
    expect(el.querySelector('.problema')!.textContent).toContain('xyzzy');
    fixture.componentRef.setInput('args', []);
    await settle();
    expect(el.querySelector('.problema code')!.textContent).toContain('{{treino:');
  });

  it('Treinar abre a mesa por cima com as palavras dele; terminado inteiro, o carimbo fica; parado no meio, não', async () => {
    await open('Escrita', 'treinar: pt-jp', 'palavras: 来る, 行く', 'ordem: lista');
    const desk = async () => {
      train().click();
      let d: HTMLElement | null = null;
      for (let i = 0; i < 100 && !(d = document.querySelector('.mesa-de-palavras dialog[open] .folha')); i++) await wait(25);
      return document.querySelector<HTMLElement>('.mesa-de-palavras')!;
    };
    const answer = async (box: HTMLElement, ok: boolean) => {
      box.querySelector<HTMLButtonElement>('.mostrar')!.click();
      await wait(30);
      box.querySelector<HTMLButtonElement>(ok ? '.acertei' : '.errei')!.click();
      await wait(30);
    };
    let box = await desk();
    expect(box.querySelector('.baralho')!.textContent).toContain('Escrita');
    expect(box.querySelector('.em-pt')!.textContent).toBe(word('来る').meaning);
    // o treino não mexe na montagem guardada do dicionário
    expect(localStorage.getItem(DRILL_SETUP_KEY)).toBeNull();
    await answer(box, true);
    box.querySelector<HTMLButtonElement>('.parar')!.click();
    await wait(30);
    box.querySelector<HTMLButtonElement>('.parar')!.click();
    for (let i = 0; i < 40 && document.querySelector('.mesa-de-palavras'); i++) await wait(25);
    await settle();
    expect(el.querySelector('.feito')).toBeNull();

    box = await desk();
    await answer(box, true);
    await answer(box, false);
    await settle();
    expect(el.querySelector('.feito b')!.textContent).toBe('1 de 2');
    expect(el.querySelector('.feito')!.textContent).toContain('hoje');
    expect(train().textContent).toContain('Treinar de novo');
    // o Desfazer do fim: o carimbo volta ao de antes (nenhum), e responder de novo bate outra vez
    box.querySelector<HTMLButtonElement>('.desfazer')!.click();
    await wait(30);
    await settle();
    expect(el.querySelector('.feito')).toBeNull();
    expect(Object.keys(JSON.parse(localStorage.getItem(DRILL_RESULTS_KEY)!))).toEqual([]);
    await answer(box, false);
    await settle();
    expect(el.querySelector('.feito b')!.textContent).toBe('1 de 2');
    // só as que errou: o resultado do treino continua o dele
    [...box.querySelectorAll('button')].find((b) => b.textContent!.includes('as que errei'))!.click();
    await wait(30);
    await answer(box, true);
    await settle();
    expect(el.querySelector('.feito b')!.textContent).toBe('1 de 2');
    expect([...box.querySelectorAll('button')].some((b) => b.textContent!.trim() === 'Voltar')).toBeTrue();
  });

  describe('o resultado', () => {
    it('é do que se treina: o título e o jeito não mudam a chave; as palavras, sim', () => {
      const key = (...a: string[]) => drillKey(drillIdentity(leTreino(a)));
      const base = key('Um', `palavras: 来る#JP0242`);
      expect(key('Outro', 'ema', `palavras: くる#JP0242`)).toBe(base);
      expect(key('Um', `palavras: 来る#JP0242, 行く`)).not.toBe(base);
      expect(key('Um', `palavras: 来る#JP0242`, 'treinar: pt-jp')).not.toBe(base);
    });

    it('guarda, lê de volta sem o lixo, junta pelo mais novo e tem um teto', () => {
      const r = TestBed.inject(DrillResults);
      r.put('t1x1', 18, 20, new Date(2026, 10, 30, 10));
      expect(sanitizeResults(JSON.parse(localStorage.getItem(DRILL_RESULTS_KEY)!))['t1x1']).toEqual(jasmine.objectContaining({ right: 18, total: 20, day: '2026-11-30' }));
      expect(sanitizeResults({ a: { right: 3, total: 2, day: '2026-01-01', at: 1 }, b: null, 'C!': { right: 1, total: 2, day: '2026-01-01', at: 1 }, d: { right: 1, total: 2, day: 'ontem', at: 1 } })).toEqual({});
      const one = (at: number, right: number) => ({ right, total: 5, day: '2026-11-30', at });
      expect(mergeResults({ a: one(2, 1) }, { a: one(1, 5), b: one(3, 2) })).toEqual({ b: one(3, 2), a: one(2, 1) });
      const many = Object.fromEntries(Array.from({ length: RESULTS_MAX + 30 }, (_, i) => [`k${i}`, one(i + 1, 1)]));
      expect(Object.keys(sanitizeResults(many)).length).toBe(RESULTS_MAX);
      expect(sanitizeResults(many)['k0']).toBeUndefined();
    });
  });

  describe('montar', () => {
    let setup: ComponentFixture<WordDrillSetup>;
    let made: DrillSetup | null;
    async function make(start: DrillSetup): Promise<void> {
      setup = TestBed.createComponent(WordDrillSetup);
      setup.componentRef.setInput('start', start);
      made = null;
      setup.componentInstance.made.subscribe((s) => (made = s));
      el = setup.nativeElement;
      document.body.appendChild(el);
      await settle(setup);
    }
    const ok = () => el.querySelector<HTMLButtonElement>('.comecar')!;

    it('na folha do widget: Pronto, a ordem, outra quantia, e não guarda a montagem do dicionário', async () => {
      await make({ ...DEFAULT_SETUP, source: 'todas', pick: 'escolher', chosen: [word('行く').id, word('来る').id], size: 0 });
      expect(ok().textContent!.trim()).toBe('Pronto');
      const outra = el.querySelector<HTMLInputElement>('.outra input')!;
      for (const v of ['1', '10', '12']) {
        outra.value = v;
        outra.dispatchEvent(new Event('input'));
        await settle(setup);
        expect(outra.value).toBe(v);
      }
      // zero são todas: o recorte fica marcado
      const todas = [...el.querySelectorAll<HTMLInputElement>('input[name="dt-quantas"]')].at(-1)!;
      outra.value = '0';
      outra.dispatchEvent(new Event('input'));
      await settle(setup);
      expect(todas.checked).toBeTrue();
      outra.value = '12';
      outra.dispatchEvent(new Event('input'));
      await settle(setup);
      expect(todas.checked).toBeFalse();
      el.querySelectorAll<HTMLInputElement>('input[name="dt-ordem"]')[1].click();
      await settle(setup);
      ok().click();
      expect(made!.size).toBe(12);
      expect(made!.order).toBe('lista');
      expect(made!.chosen).toEqual([word('行く').id, word('来る').id]);
      expect(localStorage.getItem(DRILL_SETUP_KEY)).toBeNull();
    });

    it('sem palavras escolhidas não termina; as aprendidas valem mesmo sem nenhuma hoje (são as de quem treinar)', async () => {
      await make({ ...DEFAULT_SETUP, source: 'todas', pick: 'escolher', chosen: [], size: 0 });
      expect(ok().disabled).toBeTrue();
      // os recortes contam o que há para escolher
      expect(el.querySelectorAll('.recorte.zero input[name="dt-fonte"]').length).toBe(2);
      const fonte = el.querySelectorAll<HTMLInputElement>('input[name="dt-fonte"]')[0];
      expect(fonte.disabled).toBeFalse();
      fonte.click();
      el.querySelectorAll<HTMLInputElement>('input[name="dt-quais"]')[0].click();
      await settle(setup);
      expect(ok().disabled).toBeFalse();
      ok().click();
      expect(made!.source).toBe('aprendidas');
      expect(made!.pick).toBe('todas');
    });

    it('na folha do widget: as palavras com kanji pela leitura, e a linha some quando kanji não pode', async () => {
      await make({ ...DEFAULT_SETUP, source: 'todas', pick: 'todas', size: 0 });
      const por = () => el.querySelectorAll<HTMLInputElement>('input[name="dt-por"]');
      expect(por()[0].checked).toBeTrue();
      por()[1].click();
      await settle(setup);
      ok().click();
      expect(made!.by).toBe('leitura');
      await make({ ...DEFAULT_SETUP, source: 'todas', pick: 'todas', size: 0, needs: { kanji: 'sem', hiragana: 'tanto', katakana: 'tanto' } });
      expect(por().length).toBe(0);
    });

    it('o campo da folha do widget lê e devolve os parâmetros, e diz o que treina', async () => {
      const f = TestBed.createComponent(DrillField);
      f.componentRef.setInput('value', ['treinar: escrever', 'palavras: 来る, 行く'].join('\u001f'));
      let value = '';
      f.componentInstance.changed.subscribe((v) => (value = v));
      el = f.nativeElement;
      document.body.appendChild(el);
      await settle(f);
      expect(el.querySelector('.nome')!.textContent).toBe('Escrever à mão');
      expect(el.querySelector('.desc')!.textContent).toContain('2 palavras');
      f.componentInstance['make']({ ...DEFAULT_SETUP, pick: 'escolher', chosen: [word('食べる').id], size: 0 });
      expect(value.split('\u001f')).toEqual(['treinar: escrever', `palavras: 食べる#${word('食べる').id}`]);
    });
  });
});
