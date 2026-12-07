import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DICT_MARKS_KEY, DictionaryMarks } from '../core/dictionary/marks-store';
import { dictionaryWords } from '../core/dictionary/words';
import { SPEECH, UTTERANCE } from '../core/voz';
import { FakeSpeech, GOOGLE_JA, fakeUtterance } from '../testing/fala-falsa';
import { WordPicker } from './word-picker';
import { WordWidget } from './word-widget';
import { WordsField } from './words-field';

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const word = (text: string) => dictionaryWords().words.find((w) => w.text === text)!;

/** O widget Palavra (PLANO-WIDGETS-DICIONARIO.md, seção 3). */
describe('widget Palavra', () => {
  let fixture: ComponentFixture<WordWidget>;
  let el: HTMLElement;

  beforeEach(() => {
    localStorage.removeItem(DICT_MARKS_KEY);
    const fake = new FakeSpeech();
    fake.setVoices([GOOGLE_JA]);
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideRouter([]), { provide: SPEECH, useValue: fake }, { provide: UTTERANCE, useValue: fakeUtterance }] });
  });
  afterEach(() => {
    for (const d of document.querySelectorAll<HTMLDialogElement>('.mesa-de-palavras dialog, app-study-drill-picker dialog')) d.close();
    document.querySelectorAll('.mesa-de-palavras').forEach((n) => n.remove());
    el?.remove();
    localStorage.removeItem(DICT_MARKS_KEY);
  });

  async function settle(f: ComponentFixture<unknown> = fixture): Promise<void> {
    for (let i = 0; i < 3; i++) {
      f.detectChanges();
      await f.whenStable();
      await wait();
    }
  }
  async function open(...args: string[]): Promise<void> {
    fixture = TestBed.createComponent(WordWidget);
    fixture.componentRef.setInput('args', args);
    el = fixture.nativeElement;
    document.body.appendChild(el);
    await settle();
  }
  const btn = (text: string) => [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === text)!;

  it('o verbete é o do dicionário, com as partes escolhidas', async () => {
    await open('来る');
    expect(el.querySelector('.verbete .palavra')!.textContent).toContain('来');
    expect(el.querySelector('.frases')).not.toBeNull();
    expect(el.querySelector('.numeros')).not.toBeNull();
    fixture.componentRef.setInput('args', ['来る', 'sem: frases, números, marcas, leitura']);
    await settle();
    expect(el.querySelector('.frases')).toBeNull();
    expect(el.querySelector('.numeros')).toBeNull();
    expect(el.querySelector('.sumi')).toBeNull();
    expect(el.querySelector('rt')).toBeNull();
    expect(el.querySelector('.sentido')!.textContent).toBe(word('来る').meaning);
  });

  it('o resumo mostra só a faixa, o sentido e a gramática, uma por palavra', async () => {
    await open('来る, 大きい', 'resumo');
    expect(el.querySelectorAll('.verbete').length).toBe(2);
    expect(el.querySelector('.frases, .nota, .ligadas, .numeros, .conjugar')).toBeNull();
    expect(el.querySelectorAll('.gramatica').length).toBe(2);
  });

  it('a lista tem uma linha por palavra, sem o romaji quando desligado', async () => {
    await open('来る, 行く, 食べる', 'lista');
    expect(el.querySelectorAll('.item').length).toBe(3);
    expect(el.querySelector('.item-romaji')!.textContent).toBe('kuru');
    fixture.componentRef.setInput('args', ['来る', 'lista', 'sem: romaji']);
    await settle();
    expect(el.querySelector('.item-romaji')).toBeNull();
  });

  it('coberta a tradução, ela nem está na página até o toque; coberto o japonês, nem a voz nem as frases dizem qual é', async () => {
    await open('来る', 'cobrir: tradução');
    expect(el.textContent).not.toContain(word('来る').meaning + ' ');
    expect(el.querySelector('.sentido')).toBeNull();
    btn('Mostrar a tradução').click();
    await settle();
    expect(el.querySelector('.sentido')!.textContent).toBe(word('来る').meaning);

    fixture.componentRef.setInput('args', ['来る', 'cobrir: japonês']);
    await settle();
    expect(el.querySelector('.palavra, app-word-voice, .frases, .ligadas, .sumi, .fita')).toBeNull();
    btn('Mostrar a palavra').click();
    await settle();
    expect(el.querySelector('.palavra')!.textContent).toContain('来');

    fixture.componentRef.setInput('args', ['来る, 行く', 'lista', 'cobrir: japonês']);
    await settle();
    expect(el.querySelector('app-word-voice, .abre')).toBeNull();
    // o toque descobre só a dela
    el.querySelector<HTMLButtonElement>('.tapa')!.click();
    await settle();
    expect(el.querySelectorAll('.abre').length).toBe(1);
    expect(el.querySelectorAll('.tapa').length).toBe(1);
  });

  it('os traços: um quadrado por caractere, e o que está coberto não se desenha', async () => {
    await open('来る', 'traços');
    expect(el.querySelectorAll('.quadrado').length).toBe(2);
    for (let i = 0; i < 80 && !el.querySelector('app-stroke-replay'); i++) {
      await wait(25);
      await settle();
    }
    const replay = el.querySelector('app-stroke-replay')!;
    // parado, inteiro
    expect(replay.querySelectorAll('path.feito').length).toBeGreaterThan(3);
    fixture.componentRef.setInput('args', ['来る', 'traços', 'cobrir: japonês']);
    await settle();
    expect(el.querySelectorAll('.quadrado').length).toBe(2);
    expect(el.querySelector('app-stroke-replay')).toBeNull();
  });

  it('a palavra que não existe vira um papelzinho, e as outras aparecem; sem nenhuma, como se escreve', async () => {
    await open('来る, xyzzy', 'lista');
    expect(el.querySelectorAll('.item').length).toBe(1);
    expect(el.querySelector('.perdida')!.textContent).toContain('xyzzy');
    fixture.componentRef.setInput('args', []);
    await settle();
    expect(el.querySelector('.peca')).toBeNull();
    expect(el.querySelector('.perdida')!.textContent).toContain('{{palavra: 来る}}');
  });

  it('marcar aprendida vale para quem lê, e o toque nos botões não sobe para a ficha', async () => {
    await open('来る');
    let up = 0;
    document.body.addEventListener('click', () => up++, { once: true });
    el.querySelector<HTMLButtonElement>('.sumi')!.click();
    expect(TestBed.inject(DictionaryMarks).learned(word('来る'))).toBeTrue();
    expect(up).toBe(0);
    el.querySelector<HTMLElement>('.sentido')!.click();
    expect(up).toBe(1);
  });

  it('a palavra abre a lousa por cima de tudo, no corpo da página, e as teclas dela não saem de lá', async () => {
    await open('来る');
    // o toque duplo abre uma só
    el.querySelector<HTMLButtonElement>('.palavra.lousa')!.click();
    el.querySelector<HTMLButtonElement>('.palavra.lousa')!.click();
    let box: HTMLElement | null = null;
    for (let i = 0; i < 80 && !(box = document.querySelector('.mesa-de-palavras dialog[open]')); i++) await wait(25);
    expect(document.querySelectorAll('.mesa-de-palavras').length).toBe(1);
    let keys = 0;
    const count = () => keys++;
    document.addEventListener('keydown', count);
    box!.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', bubbles: true }));
    document.removeEventListener('keydown', count);
    expect(keys).toBe(0);
    (box as unknown as HTMLDialogElement).close();
    for (let i = 0; i < 40 && document.querySelector('.mesa-de-palavras'); i++) await wait(25);
    expect(document.querySelector('.mesa-de-palavras')).toBeNull();
  });

  it('um adjetivo no widget tem as Conjugações, que abrem a folha dele por cima de tudo', async () => {
    await open('大きい');
    el.querySelector<HTMLButtonElement>('.conjugar')!.click();
    let box: HTMLElement | null = null;
    for (let i = 0; i < 80 && !(box = document.querySelector('.mesa-de-palavras dialog.folha-conjugacoes[open]')); i++) await wait(25);
    expect(box).not.toBeNull();
    expect(box!.querySelector('.grupo-verbo')!.textContent).toContain('Adjetivo-i');
    expect(box!.querySelector('[data-forma="akunai"] .escrita')!.textContent).toBe('大きくない');
    (box as unknown as HTMLDialogElement).close();
    for (let i = 0; i < 40 && document.querySelector('.mesa-de-palavras'); i++) await wait(25);
  });

  describe('escolher as palavras', () => {
    it('os filtros do dicionário juntos com a busca, e o teto', async () => {
      const f = TestBed.createComponent(WordPicker);
      f.componentRef.setInput('words', dictionaryWords().words);
      f.componentRef.setInput('max', 2);
      let chosen: string[] = [];
      f.componentInstance.chosen.subscribe((ids) => (chosen = ids));
      el = f.nativeElement;
      document.body.appendChild(el);
      await settle(f);
      const total = el.querySelectorAll('.item').length;
      expect(total).toBe(dictionaryWords().words.length);
      const idx = [...el.querySelectorAll<HTMLButtonElement>('.idx')].find((b) => b.textContent!.trim().startsWith('N4'))!;
      idx.click();
      await settle(f);
      const n4 = dictionaryWords().words.filter((w) => w.jlpt === 'N4').length;
      expect(el.querySelectorAll('.item').length).toBe(n4);
      idx.click();
      const search = el.querySelector<HTMLInputElement>('.busca input')!;
      search.value = 'kuru';
      search.dispatchEvent(new Event('input'));
      await settle(f);
      expect(el.querySelector('.item .glifo')!.textContent).toBe('来る');
      el.querySelector<HTMLInputElement>('.item input')!.click();
      search.value = '';
      search.dispatchEvent(new Event('input'));
      await settle(f);
      const items = el.querySelectorAll<HTMLInputElement>('.item input');
      items[0].click();
      items[1].click();
      await settle(f);
      const ok = el.querySelector<HTMLButtonElement>('.foot .btn-ink')!;
      expect(ok.disabled).toBeTrue();
      expect(el.querySelector('.conta')!.textContent).toContain('até 2');
      items[1].click();
      await settle(f);
      ok.click();
      await settle(f);
      // a escolhida na busca continua, mesmo fora do que a lista mostrava
      expect(chosen.length).toBe(2);
      expect(chosen).toContain(word('来る').id);
    });

    it('o campo da folha guarda a ordem de antes, põe as novas no fim e diz as que não existem', async () => {
      const f = TestBed.createComponent(WordsField);
      f.componentRef.setInput('value', '行く, xyzzy, 来る');
      let value = '';
      f.componentInstance.changed.subscribe((v) => (value = v));
      el = f.nativeElement;
      document.body.appendChild(el);
      await settle(f);
      expect([...el.querySelectorAll('.papelinho [lang=ja]')].map((x) => x.textContent)).toEqual(['行く', '来る']);
      expect(el.querySelector('.perdidas')!.textContent).toContain('xyzzy');
      f.componentInstance['pick']([word('食べる').id, word('来る').id, word('行く').id]);
      expect(value).toBe(`行く#${word('行く').id}, 来る#${word('来る').id}, 食べる#${word('食べる').id}`);
    });
  });
});
