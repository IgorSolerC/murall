import { SPEECH } from '../core/voz';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { Cloud } from '../core/cloud-config';
import { CloudAccount } from '../core/cloud-account';
import { GameLookup } from '../core/game-lookup';
import { LocalData } from '../core/local-data';
import { PickedGame, Review } from '../core/review';
import { ReviewStore } from '../core/review-store';
import { SHARED_AUTO } from '../core/shared-store';
import { Confirm, ConfirmOptions } from './confirm';
import { RecordCover } from './record-cover';
import { ReviewReader } from './review-reader';

/**
 * A música escrevendo na leitura (PLANO-TELA-UNICA-EM-TUDO.md, R9 e D12): o Artista e o Vinil na linha abrem os campos da
 * música (os mesmos do editor de sempre); o vinil da capa toca a amostra escolhida. Os casos de `review-editor.music`.
 */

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
    /* sem outras abas */
  }
  takeForeign(): null {
    return null;
  }
}

const preview = (n: number) => `https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview1/v4/aa/bb/cc/faixa${n}.plus.aac.p.m4a`;
const TRACKS = [
  { n: 1, name: 'Airbag', sample: preview(1) },
  { n: 2, name: 'Paranoid Android', sample: preview(2) },
];
const album = (extra: Partial<PickedGame> = {}): PickedGame => ({ name: 'OK Computer', coverUrl: null, source: 'itunes', sourceId: 'album/10', form: 'album', by: 'Radiohead', year: '1997', ...extra });
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

type Leitor = {
  criarAnalise(o: { kind?: Review['kind'] }): void;
  escolheObra(g: PickedGame): void;
  analise: { setScore(k: string, v: number | null): void; status: { set(v: string): void } };
  nota: { noteCategory: { (): string | null; set(v: string | null): void }; game(): PickedGame | null };
};

describe('A música escrevendo na leitura (ReviewReader, PLANO-TELA-UNICA-EM-TUDO.md, R9)', () => {
  let fixture: ComponentFixture<ReviewReader>;
  let reader: ReviewReader;
  let el: HTMLElement;
  let store: ReviewStore;
  let primary: jasmine.Spy;
  const leitor = () => reader as unknown as Leitor;

  beforeEach(() => {
    localStorage.clear();
    primary = jasmine.createSpy('primaryArtist').and.resolveTo(null);
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: SPEECH, useValue: null },
        provideRouter([]),
        { provide: LocalData, useClass: MemoryData },
        { provide: SHARED_AUTO, useValue: false },
        { provide: Cloud, useValue: { ready: Promise.resolve(), config: signal(null) } },
        { provide: CloudAccount, useValue: { account: signal(null), signedIn: signal(false), request: async () => ({}), refresh: async () => undefined } },
        { provide: GameLookup, useValue: { sampleChoices: async (g: PickedGame) => (g.source === 'itunes' ? TRACKS : []), primaryArtist: primary, sourceName: () => 'loja do iTunes', search: async () => [] } },
      ],
    });
    spyOn(TestBed.inject(Confirm), 'ask').and.callFake((_o: ConfirmOptions) => Promise.resolve(true));
    fixture = TestBed.createComponent(ReviewReader);
    reader = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    fixture.detectChanges();
    store = TestBed.inject(ReviewStore);
  });

  afterEach(() => {
    el.querySelectorAll('dialog').forEach((d) => d.open && d.close());
    el.remove();
    localStorage.clear();
  });

  const dialog = () => el.querySelector<HTMLDialogElement>('dialog.reader')!;
  const q = <T extends HTMLElement = HTMLElement>(s: string) => dialog().querySelector<T>(s);
  const etiqueta = (id: string) => q<HTMLButtonElement>(`app-linha-da-nota .etq[data-parte="${id}"]`);
  const escrevendo = () => !!q('.foot.escrevendo');
  const saved = (): Review | undefined => store.reviews().find((r) => r.kind === 'musicas');

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    await wait(30);
    fixture.detectChanges();
    await fixture.whenStable();
  }
  async function campos(): Promise<HTMLElement> {
    for (let i = 0; i < 60 && !q('app-music-fields'); i++) {
      await wait(20);
      await settle();
    }
    await wait(20);
    await settle();
    return q('app-music-fields')!;
  }
  async function nova(): Promise<void> {
    leitor().criarAnalise({ kind: 'musicas' });
    await settle();
    for (let i = 0; i < 40 && !q('.texto-no-lugar .ProseMirror'); i++) await wait(50);
    await settle();
  }
  async function preenche(): Promise<void> {
    const a = leitor().analise;
    a.status.set('platinado');
    for (const [k, v] of [['envolvimento', 10], ['letra', 9], ['vocal', 9], ['instrumental', 10]] as const) a.setScore(k, v);
    await settle();
  }
  async function salvar(): Promise<void> {
    q<HTMLButtonElement>('.pe-salvar')!.click();
    for (let i = 0; i < 6; i++) await settle();
  }
  const vinil = () => fixture.debugElement.query(By.directive(RecordCover)).componentInstance as RecordCover;

  it('escolher um álbum abre o Vinil com o artista e a primeira faixa; o vinil da capa já toca ela; pregar vai ao mural de músicas', async () => {
    await nova();
    leitor().escolheObra(album());
    const f = await campos();
    expect(f.closest('app-linha-da-nota')).withContext('na parte do Vinil, na linha').not.toBeNull();
    expect(etiqueta('artista')!.textContent).toContain('Radiohead');
    expect(etiqueta('vinil')!.textContent).toContain('Airbag');
    expect(vinil().game().sample).withContext('o vinil toca a amostra escolhida').toBe(preview(1));
    // a outra faixa: o vinil troca junto
    const faixa = f.querySelector<HTMLSelectElement>('select')!;
    faixa.value = preview(2);
    faixa.dispatchEvent(new Event('change'));
    await settle();
    expect(vinil().game().sample).toBe(preview(2));
    expect(etiqueta('vinil')!.textContent).toContain('Paranoid Android');
    await preenche();
    await salvar();
    expect(escrevendo()).toBeFalse();
    expect(saved()).toEqual(jasmine.objectContaining({ kind: 'musicas', category: 'Radiohead', status: 'platinado' }));
    expect(saved()!.game).toEqual(jasmine.objectContaining({ name: 'OK Computer', form: 'album', sample: preview(2), sampleTitle: 'Paranoid Android', by: 'Radiohead' }));
    expect(saved()!.scores).toEqual({ final: 9.6, envolvimento: 10, letra: 9, vocal: 9, instrumental: 10 });
  });

  it('o artista apagado deixa a ficha sem artista; o Artista abre os mesmos campos', async () => {
    await nova();
    leitor().escolheObra(album());
    await campos();
    etiqueta('artista')!.click();
    await settle();
    const f = await campos();
    const campo = f.querySelector<HTMLInputElement>('input[id$="-artista"]')!;
    campo.value = '';
    campo.dispatchEvent(new Event('input'));
    await settle();
    expect(etiqueta('artista')!.textContent).toContain('Artista');
    await preenche();
    await salvar();
    expect(saved()!.category).toBeUndefined();
    expect(saved()!.game.by).toBe('Radiohead');
  });

  it('o crédito de vários nomes vai para a aba do artista principal', async () => {
    primary.and.resolveTo('Daft Punk');
    await nova();
    leitor().escolheObra(album({ name: 'Get Lucky', sourceId: 'song/20', form: 'faixa', by: 'Daft Punk, Pharrell Williams & Nile Rodgers', sample: preview(1) }));
    await campos();
    expect(primary).toHaveBeenCalledTimes(1);
    expect(leitor().nota.noteCategory()).toBe('Daft Punk');
  });

  it('um link que não toca não deixa pregar: a parte mostra o erro e o Vinil acende; com um que toca, prega', async () => {
    await nova();
    leitor().escolheObra({ name: 'Fita demo', coverUrl: null, source: 'manual' });
    const f = await campos();
    [...f.querySelectorAll<HTMLLabelElement>('label.opcao')].find((l) => l.textContent!.trim() === 'Um link meu')!.querySelector('input')!.click();
    await settle();
    const link = f.querySelector<HTMLInputElement>('input.link')!;
    link.value = 'https://exemplo.com/pagina';
    link.dispatchEvent(new Event('input'));
    await settle();
    await preenche();
    await salvar();
    expect(saved()).toBeUndefined();
    expect(escrevendo()).toBeTrue();
    expect(etiqueta('vinil')!.classList).toContain('errada');
    link.value = 'https://youtu.be/dQw4w9WgXcQ';
    link.dispatchEvent(new Event('input'));
    await settle();
    await salvar();
    expect(saved()!.game).toEqual(jasmine.objectContaining({ name: 'Fita demo', form: 'album', sample: 'https://youtu.be/dQw4w9WgXcQ' }));
  });

  it('o link que não toca, com a parte do Vinil fechada, ainda não deixa pregar: o Salvar a abre de novo', async () => {
    await nova();
    leitor().escolheObra({ name: 'Fita demo', coverUrl: null, source: 'manual' });
    const f = await campos();
    [...f.querySelectorAll<HTMLLabelElement>('label.opcao')].find((l) => l.textContent!.trim() === 'Um link meu')!.querySelector('input')!.click();
    await settle();
    const link = f.querySelector<HTMLInputElement>('input.link')!;
    link.value = 'https://exemplo.com/pagina';
    link.dispatchEvent(new Event('input'));
    await settle();
    (reader as unknown as { fechaParte(): void }).fechaParte();
    await settle();
    expect(q('app-music-fields')).withContext('a parte fechou').toBeNull();
    await preenche();
    await salvar();
    expect(saved()).withContext('não pregou calado sem o link').toBeUndefined();
    expect(escrevendo()).toBeTrue();
    expect(await campos()).withContext('o Vinil abriu de novo, com o que o vinil tem, para escolher outra vez').not.toBeNull();
  });

  it('o Editar de uma que já existia escreve na leitura, com o artista dela, e não troca o som sozinho', async () => {
    const { sample: _s, ...quieto } = album();
    store.add({
      id: 'disco001',
      kind: 'musicas',
      bonuses: [],
      weights: {},
      hoursPlayed: null,
      game: quieto,
      category: 'Radiohead (UK)',
      scores: { final: 9.6, envolvimento: 10, letra: 9, vocal: 9, instrumental: 10 },
      status: 'finalizado',
      difficulty: 'nenhuma',
      verdict: null,
      text: '',
      completedAt: '2026-03-01',
      createdAt: '2026-03-01T00:00:00.000Z',
      updatedAt: '2026-03-01T00:00:00.000Z',
    } as Review);
    reader.open(store.get('disco001')!);
    await settle();
    expect(reader.escrever(store.get('disco001')!)).toBeTrue();
    await settle();
    for (let i = 0; i < 40 && !q('.texto-no-lugar .ProseMirror'); i++) await wait(50);
    expect(etiqueta('artista')!.textContent).toContain('Radiohead (UK)');
    expect(etiqueta('vinil')!.textContent).toContain('sem som');
    etiqueta('vinil')!.click();
    await settle();
    await campos();
    expect(leitor().nota.game()!.sample).toBeUndefined();
  });
});
