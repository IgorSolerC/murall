import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Word } from '../core/dictionary/dictionary';
import { DEFAULT_SETUP, DRILL_SETUP_KEY, DrillSetup, readSetup } from '../core/dictionary/drill';
import { DICT_MARKS_KEY, DictionaryMarks } from '../core/dictionary/marks-store';
import { dictionaryWords } from '../core/dictionary/words';
import { SPEECH, UTTERANCE, Voz } from '../core/voz';
import { FakeSpeech, GOOGLE_JA, fakeUtterance } from '../testing/fala-falsa';
import { WordDrill } from './word-drill';
import { DrillStart, WordDrillSetup } from './word-drill-setup';

const word = (text: string): Word => dictionaryWords().words.find((w) => w.text === text)!;
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

/** O Treino do dicionário (PLANO-TREINO-DICIONARIO.md): a folha de montar e a mesa. */
describe('Treino do dicionário', () => {
  let fake: FakeSpeech;
  let still: HTMLStyleElement;
  let host: HTMLElement | null = null;

  beforeEach(() => {
    localStorage.removeItem(DRILL_SETUP_KEY);
    localStorage.removeItem(DICT_MARKS_KEY);
    fake = new FakeSpeech();
    fake.setVoices([GOOGLE_JA]);
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), { provide: SPEECH, useValue: fake }, { provide: UTTERANCE, useValue: fakeUtterance }] });
    still = document.head.appendChild(document.createElement('style'));
    still.textContent = '*, *::backdrop { animation: none !important; transition: none !important; }';
  });
  afterEach(() => {
    still.remove();
    for (const d of host?.querySelectorAll<HTMLDialogElement>('dialog') ?? []) d.close();
    for (const d of document.querySelectorAll<HTMLDialogElement>('app-study-drill-picker dialog')) d.close();
    host?.remove();
    host = null;
    TestBed.inject(Voz).stop();
    localStorage.removeItem(DRILL_SETUP_KEY);
    localStorage.removeItem(DICT_MARKS_KEY);
  });

  async function settle<T>(fixture: ComponentFixture<T>): Promise<void> {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
      await wait();
    }
  }

  describe('Montar o treino', () => {
    let fixture: ComponentFixture<WordDrillSetup>;
    let el: HTMLElement;
    let started: DrillStart | null;

    async function open(ways?: DrillSetup['ways']): Promise<void> {
      fixture = TestBed.createComponent(WordDrillSetup);
      if (ways) fixture.componentRef.setInput('ways', ways);
      started = null;
      fixture.componentInstance.started.subscribe((s) => (started = s));
      el = host = fixture.nativeElement;
      document.body.appendChild(el);
      await settle(fixture);
    }
    const radio = (name: string, i: number) => el.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`)[i];
    const line = (title: string) => [...el.querySelectorAll<HTMLElement>('.linha')].find((l) => l.querySelector('.linha-titulo')?.textContent?.trim() === title);
    const conta = () => el.querySelector('.pe .conta')!.textContent!.trim();
    const comecar = () => el.querySelector<HTMLButtonElement>('.comecar')!;

    function learn(...texts: string[]): void {
      const marks = TestBed.inject(DictionaryMarks);
      for (const t of texts) marks.setLearned(word(t), true);
    }

    it('sem nenhuma aprendida, começa no dicionário inteiro, com o Aprendidas apagado e o motivo', async () => {
      await open(['pt-jp', 'jp-pt']);
      expect(radio('dt-fonte', 0).disabled).toBeTrue();
      expect(radio('dt-fonte', 2).checked).toBeTrue();
      expect(el.querySelector('.nota')?.textContent).toContain('済');
      // o jeito guardado (Escrever) não existe na mesa ainda: o primeiro que existe
      expect(el.querySelectorAll<HTMLInputElement>('.jeito input')[0].checked).toBeTrue();
      expect(comecar().disabled).toBeFalse();
      expect(document.activeElement).toBe(comecar());
    });

    it('as contas dos recortes, os filtros de escrita e o Começar apagado sem jeito', async () => {
      learn('食べる', 'テレビ', '来る');
      await open(['pt-jp', 'jp-pt']);
      expect(radio('dt-fonte', 0).checked).toBeTrue();
      expect(radio('dt-fonte', 0).closest('label')!.textContent).toContain('3');
      expect(conta()).toBe('3 palavras');
      // só katakana: kanji não pode, hiragana não pode
      radio('dt-kanji', 2).click();
      radio('dt-hiragana', 2).click();
      await settle(fixture);
      expect(conta()).toBe('1 palavra');
      expect(radio('dt-katakana', 0).closest('label')!.textContent).toContain('1');
      // sem jeito marcado: não começa, e diz por quê
      for (const i of el.querySelectorAll<HTMLInputElement>('.jeito input')) if (i.checked) i.click();
      await settle(fixture);
      expect(comecar().disabled).toBeTrue();
      expect(conta()).toBe('Marque um jeito de treinar.');
    });

    it('as dicas só aparecem com o Escrever, e o Como mostrar só com o Japonês → português', async () => {
      await open(['escrever', 'pt-jp', 'jp-pt']);
      const jeitos = el.querySelectorAll<HTMLInputElement>('.jeito input');
      expect(jeitos[0].checked).toBeTrue();
      expect(line('Dica para escrever')).toBeTruthy();
      expect(line('Como mostrar o japonês')).toBeFalsy();
      jeitos[0].click();
      jeitos[2].click();
      await settle(fixture);
      expect(line('Dica para escrever')).toBeFalsy();
      expect(line('Como mostrar o japonês')).toBeTruthy();
    });

    it('sem voz japonesa, o Som e o Falado ficam apagados', async () => {
      fake.setVoices([]);
      await open(['escrever', 'pt-jp', 'jp-pt']);
      el.querySelectorAll<HTMLInputElement>('.jeito input')[2].click();
      await settle(fixture);
      const som = [...line('Dica para escrever')!.querySelectorAll<HTMLInputElement>('input')][0];
      expect(som.disabled).toBeTrue();
      expect(som.checked).toBeFalse();
      expect(line('Como mostrar o japonês')!.querySelectorAll<HTMLInputElement>('input')[1].disabled).toBeTrue();
    });

    it('Escolher: a lista das aprendidas, as escolhidas e o Começar com elas; a montagem fica guardada', async () => {
      learn('食べる', 'テレビ', '来る');
      await open(['pt-jp', 'jp-pt']);
      radio('dt-quais', 1).click();
      await settle(fixture);
      const picker = document.querySelector<HTMLElement>('app-study-drill-picker')!;
      expect(picker.querySelector('dialog')!.open).toBeTrue();
      const rows = [...picker.querySelectorAll<HTMLElement>('.item')];
      expect(rows.map((r) => r.querySelector('.glifo')!.textContent!.trim())).toEqual(['来る', '食べる', 'テレビ'].sort((a, b) => word(a).order - word(b).order));
      rows.find((r) => r.textContent!.includes('食べる'))!.querySelector('input')!.click();
      rows.find((r) => r.textContent!.includes('テレビ'))!.querySelector('input')!.click();
      await settle(fixture);
      picker.querySelector<HTMLButtonElement>('.foot .btn-ink')!.click();
      await settle(fixture);
      expect(el.querySelector('.papelzinho')!.textContent).toContain('2 escolhidas');
      expect(conta()).toBe('2 palavras');
      comecar().click();
      await settle(fixture);
      expect(started!.pool.map((w) => w.text).sort()).toEqual(['テレビ', '食べる'].sort());
      expect(readSetup().pick).toBe('escolher');
      expect(readSetup().chosen.length).toBe(2);
    });

    it('a escrita ou a leitura não se escolhe na montagem: é de cada palavra, na mesa', async () => {
      await open(['escrever']);
      expect(line('Palavras com kanji')).toBeFalsy();
      expect(el.querySelector('input[name="dt-por"]')).toBeNull();
    });

    it('as que errar: uma vez só de começo, e o Voltam até acertar fica guardado', async () => {
      await open(['pt-jp']);
      expect(line('As que errar')).toBeTruthy();
      expect(radio('dt-erradas', 0).checked).toBeTrue();
      radio('dt-erradas', 1).click();
      await settle(fixture);
      expect(line('As que errar')!.textContent).toContain('volta no fim até você acertar');
      comecar().click();
      await settle(fixture);
      expect(started!.setup.wrong).toBe('voltam');
      expect(readSetup().wrong).toBe('voltam');
    });

    it('cancelar a lista sem nenhuma escolhida volta ao Todas', async () => {
      learn('食べる');
      await open(['pt-jp']);
      radio('dt-quais', 1).click();
      await settle(fixture);
      document.querySelector<HTMLDialogElement>('app-study-drill-picker dialog')!.close();
      await settle(fixture);
      expect(radio('dt-quais', 0).checked).toBeTrue();
    });
  });

  describe('A mesa', () => {
    let fixture: ComponentFixture<WordDrill>;
    let el: HTMLElement;

    async function open(texts: string[], over: Partial<DrillSetup>): Promise<void> {
      fixture = TestBed.createComponent(WordDrill);
      fixture.componentRef.setInput('setup', { ...DEFAULT_SETUP, size: 0, ...over });
      fixture.componentRef.setInput('pool', texts.map(word));
      el = host = fixture.nativeElement;
      document.body.appendChild(el);
      await settle(fixture);
    }
    async function type(text: string): Promise<void> {
      const input = el.querySelector<HTMLInputElement>('.campo input')!;
      input.value = text;
      input.dispatchEvent(new Event('input'));
      el.querySelector<HTMLFormElement>('.responder')!.requestSubmit();
      await settle(fixture);
    }
    async function key(k: string): Promise<void> {
      el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
      await settle(fixture);
    }
    const said = () => el.querySelector('.bateu')?.textContent?.trim();

    it('Português → japonês: o romaji bate, o foco vai para o Acertei e o 2 acerta', async () => {
      await open(['食べる'], { ways: ['pt-jp'] });
      expect(el.querySelector('.em-pt')!.textContent).toContain('comer');
      expect(el.querySelector('.baralho')!.textContent).toContain('1 de 1');
      await type('taberu');
      expect(said()).toBe('Bateu com o romaji');
      expect(el.querySelector('.certa-ja')!.textContent).toContain('食べる');
      expect(el.querySelector<HTMLInputElement>('.campo input')!.readOnly).toBeTrue();
      await wait(10);
      expect(document.activeElement).toBe(el.querySelector('.acertei'));
      await key('2');
      expect(el.querySelector('.boletim h3')!.textContent).toContain('Treino completo.');
      expect(el.querySelector('.boletim-conta')!.textContent).toContain('1');
    });

    it('Japonês → português: o que não bate diz, o 1 erra, e o Desfazer volta com o que se escreveu', async () => {
      await open(['テレビ', '来る'], { ways: ['jp-pt'], show: ['escrito'] });
      const first = el.querySelector('.em-ja')!.textContent!.trim();
      await type('banana');
      expect(said()).toBe('Não bateu');
      await key('1');
      expect(el.querySelector('[data-monte="erros"]')!.textContent).toContain('1');
      expect(el.querySelector('.em-ja')!.textContent!.trim()).not.toBe(first);
      await key('z');
      expect(el.querySelector('.em-ja')!.textContent!.trim()).toBe(first);
      expect(el.querySelector<HTMLInputElement>('.campo input')!.value).toBe('banana');
      expect(el.querySelector('.bateu')).toBeNull();
      expect(el.querySelector('.placar')).toBeNull();
    });

    it('o Enter que confirma a conversão do teclado japonês não confere', async () => {
      await open(['食べる'], { ways: ['pt-jp'] });
      const input = el.querySelector<HTMLInputElement>('.campo input')!;
      const enter = new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true });
      input.dispatchEvent(enter);
      expect(enter.defaultPrevented).toBeTrue();
      const plain = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
      input.dispatchEvent(plain);
      expect(plain.defaultPrevented).toBeFalse();
    });

    it('o sentido que bate, sem acento e sem artigo', async () => {
      await open(['テレビ'], { ways: ['jp-pt'], show: ['escrito'] });
      await type('a televisao');
      expect(said()).toContain('Bateu com');
    });

    it('falado: a voz diz a palavra ao chegar, sem o texto na tela', async () => {
      await open(['食べる'], { ways: ['jp-pt'], show: ['falado'] });
      fake.begin();
      expect(el.querySelector('.em-ja')).toBeNull();
      expect(el.querySelector('.so-som app-word-voice')).toBeTruthy();
      expect(fake.spoken.at(-1)!.text).toBe('たべる');
      expect(el.textContent).not.toContain('食べる');
    });

    async function drawIn(i: number): Promise<void> {
      const canvas = el.querySelectorAll<HTMLCanvasElement>('.quadro canvas')[i];
      const r = canvas.getBoundingClientRect();
      const at = (x: number, y: number) => ({ clientX: r.left + (x * r.width) / 109, clientY: r.top + (y * r.height) / 109, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, bubbles: true });
      canvas.dispatchEvent(new PointerEvent('pointerdown', at(20, 30)));
      for (let k = 1; k <= 5; k++) canvas.dispatchEvent(new PointerEvent('pointermove', at(20 + k * 10, 30)));
      canvas.dispatchEvent(new PointerEvent('pointerup', at(70, 30)));
      await settle(fixture);
    }

    it('Escrever à mão: um quadrado por caractere, a dica, o Desfazer de um quadrado só', async () => {
      await open(['食べる'], { ways: ['escrever'], hints: ['romaji'] });
      expect(el.querySelector('.em-romaji')!.textContent).toContain('taberu');
      expect(el.querySelectorAll('.quadro canvas').length).toBe(3);
      expect(el.textContent).toContain('3 caracteres');
      // a palavra não aparece antes de conferir
      expect(el.textContent).not.toContain('食べる');
      await drawIn(0);
      await drawIn(0);
      await drawIn(2);
      const comp = fixture.componentInstance as unknown as { drawings(): unknown[][] };
      expect(comp.drawings().map((d) => d.length)).toEqual([2, 0, 1]);
      el.querySelectorAll<HTMLButtonElement>('.desfazer-quadro')[0].click();
      await settle(fixture);
      expect(comp.drawings().map((d) => d.length)).toEqual([1, 0, 1]);
      el.querySelector<HTMLButtonElement>('.limpar')!.click();
      await settle(fixture);
      expect(comp.drawings().map((d) => d.length)).toEqual([0, 0, 0]);
    });

    it('Escrever à mão: o Enter confere, o certo aparece embaixo de cada quadrado na ordem dos traços, e o Desfazer devolve o desenho', async () => {
      await open(['食べる', '来る'], { ways: ['escrever'], hints: ['traducao'] });
      const first = el.querySelectorAll('.quadro canvas').length;
      await drawIn(0);
      await key('Enter');
      for (let i = 0; i < 40 && !el.querySelector('.quadro.certo app-stroke-replay'); i++) await settle(fixture);
      expect(el.querySelectorAll('.quadro.certo').length).toBe(first);
      expect(el.querySelector('.quadro.certo app-stroke-replay')).toBeTruthy();
      expect(el.querySelector('.bateu')).toBeNull();
      expect(el.querySelector('.desfazer-quadro')).toBeNull();
      await key('2');
      expect(el.querySelector('[data-monte="acertos"]')!.textContent).toContain('1');
      await key('z');
      const comp = fixture.componentInstance as unknown as { drawings(): unknown[][] };
      expect(comp.drawings()[0].length).toBe(1);
      expect(el.querySelector('.quadro.certo')).toBeNull();
    });

    it('a lupa: ampliar um quadrado, escrever nele grande, andar com as setas e voltar com o Esc', async () => {
      await open(['食べる'], { ways: ['escrever'], hints: ['romaji'] });
      el.querySelectorAll<HTMLButtonElement>('.ampliar')[1].click();
      await settle(fixture);
      expect(el.querySelector('.lupa')).toBeTruthy();
      expect(el.querySelector('.quadros')).toBeNull();
      expect(el.querySelector('.lupa-onde')!.textContent!.trim()).toBe('2 de 3');
      // o que se escreve no grande vai para o quadrado dele
      const canvas = el.querySelector<HTMLCanvasElement>('.quadro.grande canvas')!;
      const r = canvas.getBoundingClientRect();
      const at = (x: number, y: number) => ({ clientX: r.left + (x * r.width) / 109, clientY: r.top + (y * r.height) / 109, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, bubbles: true });
      canvas.dispatchEvent(new PointerEvent('pointerdown', at(20, 30)));
      canvas.dispatchEvent(new PointerEvent('pointermove', at(60, 30)));
      canvas.dispatchEvent(new PointerEvent('pointerup', at(60, 30)));
      await settle(fixture);
      const comp = fixture.componentInstance as unknown as { drawings(): unknown[][] };
      expect(comp.drawings().map((d) => d.length)).toEqual([0, 1, 0]);
      await key('ArrowRight');
      expect(el.querySelector('.lupa-onde')!.textContent!.trim()).toBe('3 de 3');
      el.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
      await settle(fixture);
      expect(el.querySelector('.lupa')).toBeNull();
      expect(el.querySelector('.quadros')).toBeTruthy();
      // o Esc com a lupa fechada não parou o treino
      expect(el.querySelector('dialog')!.open).toBeTrue();
    });

    /** As palavras que a pessoa responde pela leitura (a marca dela, como se tivesse trocado num treino de antes). */
    function kana(...texts: string[]): void {
      const marks = TestBed.inject(DictionaryMarks);
      for (const t of texts) marks.setKana(word(t).id, true);
    }

    it('pela leitura: cada palavra a dela; trocar fica na marca da palavra e guarda o desenho de cada lado', async () => {
      kana('東京');
      await open(['東京', '可愛い'], { ways: ['escrever'], hints: ['romaji'], order: 'lista' });
      const marks = TestBed.inject(DictionaryMarks);
      const comp = fixture.componentInstance as unknown as { drawings(): unknown[][] };
      const por = () => el.querySelectorAll<HTMLInputElement>('.por input');
      expect(el.querySelectorAll('.quadro canvas').length).toBe(5);
      expect(el.textContent).toContain('5 caracteres');
      expect(por()[1].checked).toBeTrue();
      // a troca não mostra a palavra (seria a resposta)
      expect(el.querySelector('.por')!.textContent).not.toContain('東京');
      await drawIn(0);
      por()[0].click();
      await settle(fixture);
      expect(el.querySelectorAll('.quadro canvas').length).toBe(2);
      expect(comp.drawings().map((d) => d.length)).toEqual([0, 0]);
      expect(marks.kana(word('東京').id)).toBeFalse();
      await drawIn(1);
      por()[1].click();
      await settle(fixture);
      expect(marks.kana(word('東京').id)).toBeTrue();
      expect(comp.drawings().map((d) => d.length)).toEqual([1, 0, 0, 0, 0]);
      // conferido pela leitura: os certos são os da leitura, com a escrita em kanji embaixo
      await key('Enter');
      expect(el.querySelectorAll('.quadro.certo').length).toBe(5);
      expect(el.querySelector('.por')).toBeNull();
      expect(el.querySelector('.certa-ja')!.textContent!.trim()).toBe('とうきょう');
      expect(el.querySelector('.certa-kanji')!.textContent).toContain('東京');
      await key('1');
      // a escolha é de cada palavra: a segunda, sem marca, vem pela escrita
      expect(el.querySelectorAll('.quadro canvas').length).toBe(3);
      expect(por()[0].checked).toBeTrue();
      por()[1].click();
      await settle(fixture);
      expect(el.querySelectorAll('.quadro canvas').length).toBe(4);
      expect(marks.kana(word('可愛い').id)).toBeTrue();
      // o Desfazer volta a de antes como foi respondida, pela leitura
      marks.setKana(word('東京').id, false);
      await key('z');
      expect(marks.kana(word('東京').id)).toBeTrue();
      expect(por()[1].checked).toBeTrue();
      expect(comp.drawings().map((d) => d.length)).toEqual([1, 0, 0, 0, 0]);
    });

    it('pela leitura no boletim: os quadrados certos da leitura, e diz que foi por ela', async () => {
      kana('東京');
      await open(['東京'], { ways: ['escrever'], hints: ['romaji'] });
      await drawIn(0);
      await key('Enter');
      await key('1');
      expect(el.querySelectorAll('.boletim .gabarito .mini-quadro').length).toBe(5);
      expect(el.querySelector('.boletim .pb-meta')!.textContent).toContain('pela leitura');
      expect(el.querySelector('.boletim .pb-ja')!.textContent!.trim()).toBe('とうきょう');
      expect(el.querySelector('.boletim .pb-leitura')!.textContent!.trim()).toBe('東京');
    });

    it('as erradas voltam no Escrever: o boletim mostra cada desenho numa fileira, com o X e o check, e o certo embaixo', async () => {
      await open(['食べる'], { ways: ['escrever'], hints: ['romaji'], wrong: 'voltam' });
      for (const nota of ['1', '1', '2']) {
        await drawIn(0);
        await key('Enter');
        await key(nota);
      }
      const linha = el.querySelector('.boletim .resposta-linha')!;
      expect(linha.querySelector('.pb-meta')!.textContent).toContain('acertou na 3ª vez');
      expect(linha.querySelector('.pb-meta')!.textContent).toContain('em cima as suas, na ordem, embaixo o certo');
      const fileiras = [...linha.querySelectorAll('.desenhos > li')];
      expect(fileiras.length).toBe(4);
      expect(fileiras[3].classList).toContain('gabarito');
      expect(fileiras.slice(0, 3).map((f) => f.querySelector('.marca')!.classList.contains('aceita'))).toEqual([false, false, true]);
      // cada fileira tem os três quadrados, com o desenho daquela vez; o certo, os três caracteres
      for (const f of fileiras.slice(0, 3)) expect(f.querySelectorAll('app-brush-view').length).toBe(3);
      expect([...fileiras[3].querySelectorAll('.no-pincel')].map((c) => c.textContent!.trim()).join('')).toBe('食べる');
      expect(fileiras[0].querySelector('.sr-only')!.textContent).toContain('1ª vez, errada');
    });

    it('as erradas voltam no Escrever: trocou para a escrita no meio, o boletim segue a última vez e cada fileira a sua', async () => {
      kana('東京');
      await open(['東京'], { ways: ['escrever'], hints: ['romaji'], wrong: 'voltam' });
      await drawIn(0);
      await key('Enter');
      await key('1');
      el.querySelectorAll<HTMLInputElement>('.por input')[0].click();
      await settle(fixture);
      await drawIn(0);
      await key('Enter');
      await key('2');
      const linha = el.querySelector('.boletim .resposta-linha')!;
      expect(linha.querySelector('.pb-ja')!.textContent!.trim()).toBe('東京');
      expect(linha.querySelector('.pb-meta')!.textContent).not.toContain('pela leitura');
      const fileiras = [...linha.querySelectorAll('.desenhos > li')];
      expect(fileiras.map((f) => f.querySelectorAll('.mini-quadro').length)).toEqual([5, 2, 2]);
    });

    it('pela leitura no japonês → português: a palavra aparece em kana; sem kanji, nada muda e a troca não aparece', async () => {
      kana('可愛い');
      await open(['可愛い', 'テレビ'], { ways: ['jp-pt'], show: ['escrito'], order: 'lista' });
      expect(el.querySelector('.em-ja')!.textContent!.trim()).toBe('かわいい');
      el.querySelectorAll<HTMLInputElement>('.por input')[0].click();
      await settle(fixture);
      expect(el.querySelector('.em-ja')!.textContent!.trim()).toBe('可愛い');
      await type('fofo');
      await key('2');
      expect(el.querySelector('.em-ja')!.textContent!.trim()).toBe('テレビ');
      expect(el.querySelector('.por')).toBeNull();
    });

    it('pela leitura no português → japonês: o kana e o kanji batem, e a resposta vem em kana', async () => {
      kana('可愛い');
      await open(['可愛い'], { ways: ['pt-jp'] });
      expect(el.querySelector('.por')).toBeNull();
      expect(el.querySelector<HTMLInputElement>('.campo input')!.placeholder).toContain('かな ou romaji');
      await type('kawaii');
      expect(said()).toBe('Bateu com o romaji');
      expect(el.querySelector('.certa-ja')!.textContent!.trim()).toBe('かわいい');
      expect(el.querySelector('.certa-kanji')!.textContent).toContain('可愛い');
    });

    it('as erradas voltam: no fim da fila até acertar, fora da conta; o placar e o fim contam a primeira resposta', async () => {
      await open(['食べる', 'テレビ'], { ways: ['pt-jp'], order: 'lista', wrong: 'voltam' });
      const done: { right: number; total: number }[] = [];
      fixture.componentInstance.completed.subscribe((r) => done.push(r));
      const heading = () => el.querySelector('.baralho')!.textContent!.replace(/\s+/g, ' ');
      expect(heading()).toContain('1 de 2');
      await type('banana');
      expect(el.querySelector('.errei .volta')!.textContent).toContain('volta no fim');
      await key('1');
      expect(heading()).toContain('2 de 2');
      await type('terebi');
      await key('2');
      // a errada voltou: fora da conta de quantas
      expect(heading()).toContain('Correção · falta 1');
      expect(el.querySelector('.em-pt')!.textContent).toContain('comer');
      await type('banana');
      await key('1');
      expect(heading()).toContain('Correção · falta 1');
      // o placar não muda na correção
      expect(el.querySelector('[data-monte="erros"]')!.textContent).toContain('1');
      expect(el.querySelector('[data-monte="acertos"]')!.textContent).toContain('1');
      await type('taberu');
      await key('2');
      expect(el.querySelector('.boletim h3')!.textContent).toContain('Treino completo.');
      expect(el.querySelector('.boletim-conta')!.textContent!.replace(/\s+/g, ' ')).toContain('Acertou 1 de 2');
      expect(done).toEqual([{ right: 1, total: 2 }]);
      const errou = el.querySelector('.boletim-lista .resposta-linha')!;
      expect(errou.textContent).toContain('acertou na 3ª vez');
      // cada vez que saiu, uma embaixo da outra, com o X nas erradas e o check na aceita
      const vezes = [...errou.querySelectorAll('.escritas li')];
      expect(vezes.map((v) => v.querySelector('.escrito')!.textContent!.trim())).toEqual(['banana', 'banana', 'taberu']);
      expect(vezes.map((v) => v.querySelector('.marca')!.classList.contains('aceita'))).toEqual([false, false, true]);
      expect(vezes[2].querySelector('.sr-only')!.textContent).toContain('3ª vez, certa');
      // a que acertou de primeira: uma vez só, com o check
      const acertou = el.querySelectorAll('.boletim .resposta-linha')[1];
      expect(acertou.querySelectorAll('.escritas li').length).toBe(1);
      expect(acertou.querySelector('.escritas .marca.aceita')).toBeTruthy();
      expect(el.querySelectorAll('.boletim .resposta-linha').length).toBe(2);
      // o Desfazer volta para a correção, e a conta do treino inteiro não vale mais
      let undone = 0;
      fixture.componentInstance.uncompleted.subscribe(() => undone++);
      await key('z');
      expect(undone).toBe(1);
      expect(heading()).toContain('Correção · falta 1');
      expect(el.querySelector<HTMLInputElement>('.campo input')!.value).toBe('taberu');
    });

    it('as erradas voltam: parar na correção é o fim parado, sem carimbo, e diz que ainda não acertou', async () => {
      await open(['食べる'], { ways: ['pt-jp'], wrong: 'voltam' });
      const done: unknown[] = [];
      fixture.componentInstance.completed.subscribe((r) => done.push(r));
      await type('banana');
      await key('1');
      el.querySelector<HTMLButtonElement>('.parar')!.click();
      await settle(fixture);
      expect(el.querySelector('.boletim h3')!.textContent).toContain('Treino parado.');
      expect(el.querySelector('.boletim .pb-meta')!.textContent).toContain('ainda não acertou');
      expect(done).toEqual([]);
    });

    it('uma vez só (o de sempre): a errada não volta, e o Errei não diz nada', async () => {
      await open(['食べる'], { ways: ['pt-jp'] });
      await type('banana');
      expect(el.querySelector('.errei .volta')!.textContent).not.toContain('volta');
      await key('1');
      expect(el.querySelector('.boletim h3')!.textContent).toContain('Treino completo.');
      expect(el.querySelector('.boletim .pb-meta')!.textContent).not.toContain('acertou');
    });

    it('Escrever com a dica do som: a voz diz a palavra ao chegar', async () => {
      await open(['食べる'], { ways: ['escrever'], hints: ['som'] });
      fake.begin();
      expect(fake.spoken.at(-1)!.text).toBe('たべる');
      expect(el.querySelector('.so-som app-word-voice')).toBeTruthy();
    });

    it('o boletim: as erradas primeiro, os desenhos e o que se escreveu, por jeito; Treinar as que errei e a lousa', async () => {
      await open(['食べる', 'テレビ'], { ways: ['escrever', 'jp-pt'], hints: ['romaji'], show: ['escrito'] });
      for (let k = 0; k < 2; k++) {
        if (el.querySelector('.quadros')) {
          await drawIn(0);
          await key('Enter');
          await key('1');
        } else {
          await type('qualquer');
          await key('2');
        }
      }
      // pode ter saído o mesmo jeito para as duas: o boletim conta o que saiu
      const boletim = el.querySelector('.boletim')!;
      expect(boletim.querySelector('h3')!.textContent).toContain('Treino completo.');
      const groups = [...boletim.querySelectorAll('.boletim-grupo')].map((g) => g.textContent!.replace(/\s+/g, ' ').trim());
      const comp = fixture.componentInstance as unknown as { report(): { wrong: { item: { way: string } }[]; right: unknown[] } };
      const { wrong, right } = comp.report();
      expect(groups[0]).toContain(wrong.length ? 'Errou' : 'Acertou');
      expect(boletim.querySelectorAll('.resposta-linha').length).toBe(2);
      // o desenho de quem escreveu, com o certo ao lado de cada caractere
      const drawn = [...boletim.querySelectorAll('.resposta-linha')].find((l) => l.querySelector('.desenhos'));
      if (drawn) {
        expect(drawn.querySelectorAll('app-brush-view').length).toBe(drawn.querySelectorAll('.mini-quadro.certo').length);
      }
      const typed = [...boletim.querySelectorAll('.resposta-linha')].find((l) => l.querySelector('.escreveu'));
      if (typed) expect(typed.querySelector('.escreveu')!.textContent).toContain('qualquer');
      expect(wrong.length + right.length).toBe(2);
      // a lousa abre por cima, e fecha de volta para o boletim
      boletim.querySelector<HTMLButtonElement>('.palavra-boletim')!.click();
      await settle(fixture);
      expect(el.querySelector('app-word-board')).toBeTruthy();
      el.querySelector<HTMLDialogElement>('app-word-board dialog')!.close();
      for (let i = 0; i < 20 && el.querySelector('app-word-board'); i++) await settle(fixture);
      expect(el.querySelector('app-word-board')).toBeNull();
      if (wrong.length) {
        el.querySelector<HTMLButtonElement>('.boletim .btn-ink')!.click();
        await settle(fixture);
        expect(el.querySelector('.baralho')!.textContent).toContain(`1 de ${wrong.length}`);
      }
    });

    it('Parar depois de uma resposta mostra o fim com o que já foi feito; Outro treino recomeça', async () => {
      await open(['テレビ', '来る', '食べる'], { ways: ['pt-jp'] });
      await type('xx');
      await key('2');
      el.querySelector<HTMLButtonElement>('.parar')!.click();
      await settle(fixture);
      expect(el.querySelector('.boletim h3')!.textContent).toContain('Treino parado.');
      expect(el.querySelector('.boletim-conta')!.textContent!.replace(/\s+/g, ' ')).toContain('1 de 1');
      el.querySelector<HTMLButtonElement>('.boletim .btn-ink')!.click();
      await settle(fixture);
      expect(el.querySelector('.baralho')!.textContent).toContain('1 de 3');
      expect(el.querySelector('.placar')).toBeNull();
    });
  });
});
