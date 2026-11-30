import {
  AddResult,
  DEFAULT_TRACK_ID,
  MAX_TRACKS,
  LEGACY_TRACK_ID,
  MAX_TRACK_NAME,
  TracksSave,
  addTrack,
  chooseTrack,
  drawTrack,
  fetchTrackTitle,
  isPlaylist,
  musicOf,
  readTracks,
  removeTrack,
  renameTrack,
  mergeTracks,
  readSyncedTracks,
  restoreTrack,
  sameTrack,
  sessionTrack,
  setTrackOn,
  setTrackPlace,
  setTrackTitle,
  settleTurn,
  titleLookupUrl,
  trackName,
  trackOrigin,
  trackUrl,
  tracksToSync,
} from './pomodoro-tracks';
import { DEFAULT_MUSIC } from './pomodoro';

const YT = 'https://www.youtube.com/watch?v=jfKfPfyJRdk';
const MP3 = 'https://exemplo.com/sons/chuva_forte.mp3';

const list = (...urls: string[]): TracksSave => {
  let s: TracksSave = { v: 1, tracks: [], turn: null, removed: {} };
  urls.forEach((u, i) => (s = addTrack(s, u, `m${i + 1}`).save));
  return s;
};

describe('Pomodoro: as músicas salvas', () => {
  it('sem nada guardado, a lista começa com a rádio de sempre', () => {
    const s = readTracks(null);
    expect(s.tracks.length).toBe(1);
    expect(s.tracks[0].id).toBe(DEFAULT_TRACK_ID);
    expect(s.tracks[0].url).toBe(DEFAULT_MUSIC);
    expect(trackName(s.tracks[0])).toBe('Rádio lofi de sempre');
    expect(s.tracks[0].on).toBeTrue();
  });

  it('a música única de antes da lista vira o primeiro item dela (nada se perde)', () => {
    const s = readTracks(null, ' https://exemplo.com/foco.mp3 ');
    expect(s.tracks).toEqual([jasmine.objectContaining({ url: 'https://exemplo.com/foco.mp3', name: '', title: '', on: true, at: '', place: null })]);
    // o id leva o link: a música de antes de outro aparelho, com outro link, não cai por cima desta
    expect(s.tracks[0].id).toMatch(new RegExp(`^${LEGACY_TRACK_ID}-\\w+$`));
    expect(readTracks(null, 'https://exemplo.com/outra.mp3').tracks[0].id).not.toBe(s.tracks[0].id);
    expect(trackName(s.tracks[0])).toBe('foco');
    // o link de antes que não toca cai na rádio de sempre
    expect(readTracks(null, 'https://exemplo.com/pagina').tracks[0].id).toBe(DEFAULT_TRACK_ID);
    // com a lista já guardada, o link de antes não volta
    expect(readTracks({ tracks: [] }, 'https://exemplo.com/foco.mp3').tracks).toEqual([]);
  });

  it('lê o guardado item a item: o que não toca, ou repete o id, sai', () => {
    const s = readTracks({
      tracks: [
        { id: 'a1', url: YT, name: '  Para   estudar ', title: 'Lofi', on: false },
        { id: 'a1', url: MP3 },
        { id: 'b2', url: 'https://exemplo.com/pagina' },
        { id: '../x', url: MP3 },
        { id: 'c3', url: MP3, name: 42 },
        'lixo',
      ],
      turn: { id: 'c3', session: 4 },
    });
    expect(s.tracks).toEqual([
      jasmine.objectContaining({ id: 'a1', url: YT, name: 'Para estudar', title: 'Lofi', on: false, at: '', place: null }),
      jasmine.objectContaining({ id: 'c3', url: MP3, name: '', title: '', on: true, at: '', place: null }),
    ]);
    expect(s.turn).toEqual({ id: 'c3', session: 4 });
    // a rodada de uma música que não está mais na lista não vale
    expect(readTracks({ tracks: [{ id: 'a1', url: YT }], turn: { id: 'zz', session: 1 } }).turn).toBeNull();
  });

  it('pôr na lista: entra no fim, ligada; o mesmo link escrito de outro jeito não entra de novo', () => {
    const s = list(YT, MP3);
    expect(s.tracks.map((t) => t.id)).toEqual(['m1', 'm2']);
    const again = addTrack(s, 'https://youtu.be/jfKfPfyJRdk', 'm3') as Extract<AddResult, { existed: boolean }>;
    expect(again.existed).toBeTrue();
    expect(again.save).toBe(s);
    expect(again.track.id).toBe('m1');
    expect(sameTrack(YT, 'https://m.youtube.com/watch?feature=x&v=jfKfPfyJRdk')).toBeTrue();
    // o mesmo vídeo com uma lista é outra música
    expect(sameTrack(YT, YT + '&list=PLx1234')).toBeFalse();
    // o link que não toca não entra
    expect('invalid' in addTrack(s, 'https://exemplo.com/pagina', 'mz')).toBeTrue();
    // cheia, não entra (e diz)
    const full = list(...Array.from({ length: MAX_TRACKS }, (_, i) => `https://exemplo.com/${i}.mp3`));
    const over = addTrack(full, MP3, 'mx');
    expect('full' in over).toBeTrue();
    expect(over.save).toBe(full);
  });

  it('o nome: o dado à mão, senão o título achado, senão de onde vem', () => {
    let s = list(YT);
    expect(trackName(s.tracks[0])).toBe('Vídeo do YouTube');
    s = setTrackTitle(s, 'm1', 'lofi hip hop radio');
    expect(trackName(s.tracks[0])).toBe('lofi hip hop radio');
    s = renameTrack(s, 'm1', '  Foco da manhã ');
    expect(trackName(s.tracks[0])).toBe('Foco da manhã');
    // o título que chega depois não passa por cima do nome dado
    s = setTrackTitle(s, 'm1', 'outro título');
    expect(trackName(s.tracks[0])).toBe('Foco da manhã');
    // renomear para vazio (ou para o próprio título) volta ao título
    expect(trackName(renameTrack(s, 'm1', '   ').tracks[0])).toBe('outro título');
    expect(renameTrack(s, 'm1', 'outro título').tracks[0].name).toBe('');
    // o nome tem tamanho máximo
    expect(renameTrack(s, 'm1', 'x'.repeat(500)).tracks[0].name.length).toBe(MAX_TRACK_NAME);
    // mudar para o mesmo não muda nada
    expect(renameTrack(s, 'm1', 'Foco da manhã')).toBe(s);
    // o nome de onde vem (à mostra antes do título) não vira um nome dado: o título que chega aparece
    let fresh = list(YT);
    fresh = renameTrack(fresh, 'm1', 'Vídeo do YouTube');
    expect(fresh.tracks[0].name).toBe('');
    expect(trackName(setTrackTitle(fresh, 'm1', 'lofi').tracks[0])).toBe('lofi');
  });

  it('de onde vem cada uma', () => {
    expect(trackOrigin(YT)).toBe('Vídeo do YouTube');
    expect(trackOrigin('https://vimeo.com/76979871')).toBe('Vídeo do Vimeo');
    expect(trackOrigin(MP3)).toBe('Arquivo .mp3');
    expect(trackName(list(MP3).tracks[0])).toBe('chuva forte');
  });

  it('tirar da lista e o Desfazer, que põe de volta no mesmo lugar e na rodada', () => {
    let s = chooseTrack(list(YT, MP3, 'https://exemplo.com/b.ogg'), 'm2', 3);
    const turn = s.turn;
    const track = s.tracks[1];
    s = removeTrack(s, 'm2');
    expect(s.tracks.map((t) => t.id)).toEqual(['m1', 'm3']);
    expect(s.turn).toBeNull();
    s = restoreTrack(s, track, turn);
    expect(s.tracks.map((t) => t.id)).toEqual(['m1', 'm2', 'm3']);
    expect(s.turn).toEqual({ id: 'm2', session: 3 });
    // já de volta (outra aba desfez), não entra duas vezes
    expect(restoreTrack(s, track, turn)).toBe(s);
  });

  it('a música de uma rodada: a escolhida para ela, senão a sorteada; sem nenhuma marcada, nada (a rádio de sempre)', () => {
    const s = list(YT, MP3);
    expect(sessionTrack(chooseTrack(s, 'm2', 4), 4)?.id).toBe('m2');
    // a escolha vale só para a rodada dela
    expect(sessionTrack(chooseTrack(s, 'm2', 4), 5)?.id).toBe('m1');
    expect(chooseTrack(s, 'nenhuma', 1)).toBe(s);
    expect(sessionTrack({ v: 1, tracks: [], turn: null, removed: {} }, 1)).toBeNull();
    expect(sessionTrack(setTrackOn(setTrackOn(s, 'm1', false), 'm2', false), 1)).toBeNull();
  });

  it('o título vem do oEmbed do YouTube: da playlist, quando o link tem uma lista de verdade', async () => {
    expect(titleLookupUrl(YT)).toBe(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=jfKfPfyJRdk')}`);
    expect(titleLookupUrl(YT + '&list=PLabc123')).toContain(encodeURIComponent('https://www.youtube.com/playlist?list=PLabc123'));
    // a rádio (RD…) não tem página própria: o do vídeo
    expect(titleLookupUrl(DEFAULT_MUSIC)).toContain(encodeURIComponent('watch?v=XaWjY0pGhFs'));
    expect(titleLookupUrl(MP3)).toBeNull();

    const ok = jasmine.createSpy('fetch').and.resolveTo(new Response(JSON.stringify({ title: '  lofi  hip hop ' }), { status: 200 }));
    expect(await fetchTrackTitle(YT, ok)).toBe('lofi hip hop');
    expect(ok.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({ credentials: 'omit' }));
    const gone = jasmine.createSpy('fetch').and.resolveTo(new Response('Not Found', { status: 404 }));
    expect(await fetchTrackTitle(YT, gone)).toBe('');
    const offline = jasmine.createSpy('fetch').and.rejectWith(new TypeError('Failed to fetch'));
    expect(await fetchTrackTitle(YT, offline)).toBe('');
    const never = jasmine.createSpy('fetch');
    expect(await fetchTrackTitle(MP3, never)).toBe('');
    expect(never).not.toHaveBeenCalled();
  });
});

describe('Pomodoro: as playlists do YouTube', () => {
  const PL = 'PLOHoVaTp8R7dfrJW5pumS0iD_dhlXKv17';

  it('o link só da playlist toca (a página dela, o watch só com a lista, o player da série)', () => {
    for (const url of [`https://www.youtube.com/playlist?list=${PL}`, `https://m.youtube.com/watch?list=${PL}`, `https://music.youtube.com/playlist?list=${PL}`, `https://www.youtube-nocookie.com/embed/videoseries?list=${PL}`]) {
      expect(musicOf(url)).withContext(url).toEqual({ kind: 'youtube', id: null, start: 0, list: PL });
      expect(trackUrl(url)).withContext(url).toBe(url);
    }
    // a rádio de um vídeo sem o vídeo não existe; outro site com list= não é do YouTube
    expect(musicOf('https://www.youtube.com/playlist?list=RDXaWjY0pGhFs')).toBeNull();
    expect(musicOf(`https://exemplo.com/playlist?list=${PL}`)).toBeNull();
    expect(musicOf('https://www.youtube.com/playlist')).toBeNull();
    // o vídeo com a lista: começa nele, e segue na lista
    expect(musicOf(`https://www.youtube.com/watch?v=jfKfPfyJRdk&list=${PL}`)).toEqual({ kind: 'youtube', id: 'jfKfPfyJRdk', start: 0, list: PL });
  });

  it('playlist e rádio: de onde vêm, o título e a mesma playlist aberta em outro vídeo', () => {
    expect(isPlaylist(musicOf(`https://www.youtube.com/playlist?list=${PL}`))).toBeTrue();
    expect(isPlaylist(musicOf(DEFAULT_MUSIC))).toBeFalse();
    expect(trackOrigin(`https://www.youtube.com/playlist?list=${PL}`)).toBe('Playlist do YouTube');
    expect(trackOrigin(DEFAULT_MUSIC)).toBe('Rádio do YouTube');
    expect(trackName(list(`https://www.youtube.com/playlist?list=${PL}`).tracks[0])).toBe('Playlist do YouTube');
    expect(titleLookupUrl(`https://www.youtube.com/playlist?list=${PL}`)).toContain(encodeURIComponent(`https://www.youtube.com/playlist?list=${PL}`));
    expect(sameTrack(`https://www.youtube.com/playlist?list=${PL}`, `https://www.youtube.com/watch?v=jfKfPfyJRdk&list=${PL}&index=4`)).toBeTrue();
  });

  it('onde parou: guardado e conferido, e o mesmo lugar não regrava', () => {
    let s = list(`https://www.youtube.com/playlist?list=${PL}`);
    s = setTrackPlace(s, 'm1', { video: 'xXZwZ0DolJc', index: 1, t: 30.7 });
    expect(s.tracks[0].place).toEqual({ video: 'xXZwZ0DolJc', index: 1, t: 30 });
    expect(setTrackPlace(s, 'm1', { video: 'xXZwZ0DolJc', index: 1, t: 30.2 })).toBe(s);
    expect(readTracks(JSON.parse(JSON.stringify(s))).tracks[0].place).toEqual({ video: 'xXZwZ0DolJc', index: 1, t: 30 });
    // o guardado estranho cai fora
    const odd = readTracks({ tracks: [{ id: 'a1', url: MP3, place: { video: '<script>', index: -2, t: 'x' } }, { id: 'b2', url: MP3, place: { t: 12 } }] });
    expect(odd.tracks[0].place).toBeNull();
    expect(odd.tracks[1].place).toEqual({ video: null, index: 0, t: 12 });
    // de volta ao começo
    expect(setTrackPlace(s, 'm1', null).tracks[0].place).toBeNull();
  });
});

describe('Pomodoro: o sorteio de cada estudo', () => {
  const many = () => list(...Array.from({ length: 6 }, (_, i) => `https://exemplo.com/${i}.mp3`));

  it('sorteia só entre as marcadas, e todas as abas sorteiam a mesma', () => {
    let s = many();
    s = setTrackOn(setTrackOn(s, 'm1', false), 'm4', false);
    const seen = new Set<string>();
    for (let session = 1; session <= 200; session++) {
      const t = drawTrack(s, session)!;
      expect(['m2', 'm3', 'm5', 'm6']).toContain(t.id);
      expect(drawTrack(JSON.parse(JSON.stringify(s)), session)!.id).toBe(t.id);
      seen.add(t.id);
    }
    // todas aparecem
    expect(seen.size).toBe(4);
  });

  it('não repete a do estudo de antes (com outra marcada), e a do estudo fica gravada', () => {
    let s = setTrackOn(many(), 'm3', false);
    for (let session = 1; session <= 100; session++) {
      const before = s.turn?.id;
      s = settleTurn(s, session);
      expect(s.turn!.session).toBe(session);
      if (before) expect(s.turn!.id).not.toBe(before);
      // gravada, desmarcar no meio do estudo não troca o que toca
      const now = s.turn!.id;
      expect(sessionTrack(setTrackOn(s, now, false), session)!.id).toBe(now);
      expect(settleTurn(s, session)).toBe(s);
    }
    // com uma marcada só, ela toca sempre (repetindo)
    let one = setTrackOn(setTrackOn(list(YT, MP3), 'm2', false), 'm1', true);
    one = settleTurn(one, 1);
    expect(settleTurn(one, 2).turn).toEqual({ id: 'm1', session: 2 });
    // nenhuma marcada: nada gravado
    const none = setTrackOn(setTrackOn(list(YT, MP3), 'm1', false), 'm2', false);
    expect(settleTurn(none, 1)).toBe(none);
  });

  it('a escolhida à mão para o próximo estudo vale quando ele começa, e não depois', () => {
    let s = chooseTrack(many(), 'm5', 3);
    s = settleTurn(s, 3);
    expect(s.turn).toEqual({ id: 'm5', session: 3 });
    s = settleTurn(s, 4);
    expect(s.turn!.id).not.toBe('m5');
  });
});

describe('Pomodoro: as músicas salvas em outros aparelhos (a conta)', () => {
  const PL = 'PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG';
  const other = (url: string, id: string, at: string) => ({ id, url, name: '', title: '', on: true, added: at, at });
  /** O que outro aparelho mandou para a nuvem, já conferido. */
  const from = (s: TracksSave) => readSyncedTracks(JSON.parse(JSON.stringify(tracksToSync(s))))!;

  it('a lista de todo aparelho novo (só a rádio de sempre, intocada) não vai para a nuvem', () => {
    expect(tracksToSync(readTracks(null))).toBeNull();
    // mexida, vai: desligada do sorteio, tirada, ou com outra música
    expect(tracksToSync(setTrackOn(readTracks(null), DEFAULT_TRACK_ID, false))).not.toBeNull();
    expect(tracksToSync(removeTrack(readTracks(null), DEFAULT_TRACK_ID))).not.toBeNull();
    expect(tracksToSync(addTrack(readTracks(null), YT, 'm1').save)).not.toBeNull();
    // a música de antes da lista também é da pessoa
    expect(tracksToSync(readTracks(null, MP3))).not.toBeNull();
  });

  it('o que vai: as músicas e as lápides, sem onde cada uma parou e sem a da rodada', () => {
    let s = chooseTrack(list(YT, MP3), 'm2', 3);
    s = setTrackPlace(s, 'm1', { video: null, index: 0, t: 40 });
    const out = tracksToSync(s)!;
    expect(Object.keys(out)).toEqual(['tracks', 'removed']);
    expect(out.tracks.every((t) => !('place' in t))).toBeTrue();
    // onde parou não conta como mudança: a lista vai igual
    expect(JSON.stringify(tracksToSync(setTrackPlace(s, 'm1', { video: null, index: 0, t: 90 })))).toBe(JSON.stringify(out));
  });

  it('juntar: música a música, vale a mudada por último, e os dois aparelhos chegam à mesma lista', () => {
    const base = list(YT, MP3);
    // um aparelho renomeia a primeira; o outro, depois, tira a segunda do sorteio e põe uma nova
    const a = renameTrack(base, 'm1', 'Para estudar');
    let b = setTrackOn(base, 'm2', false);
    b = addTrack(b, 'https://exemplo.com/b.ogg', 'b9').save;
    const ab = mergeTracks(a, from(b));
    const ba = mergeTracks(b, from(a));
    expect(ab.tracks.map((t) => [t.id, trackName(t), t.on])).toEqual([
      ['m1', 'Para estudar', true],
      ['m2', 'chuva forte', false],
      ['b9', 'b', true],
    ]);
    expect(tracksToSync(ba)).toEqual(tracksToSync(ab));
    // juntar de novo não muda nada (nada de envios de volta sem fim)
    expect(JSON.stringify(mergeTracks(ab, from(ba)))).toBe(JSON.stringify(ab));
  });

  it('a apagada fica apagada; o Desfazer a põe de volta, mais nova que a lápide', () => {
    const base = list(YT, MP3);
    const gone = removeTrack(base, 'm2');
    expect(mergeTracks(base, from(gone)).tracks.map((t) => t.id)).toEqual(['m1']);
    const undo = restoreTrack(gone, base.tracks[1], null);
    expect(undo.tracks.map((t) => t.id)).toEqual(['m1', 'm2']);
    expect(undo.removed['m2']).toBeUndefined();
    // o aparelho que ainda tem a lápide recebe a música de volta
    expect(mergeTracks(gone, from(undo)).tracks.map((t) => t.id)).toEqual(['m1', 'm2']);
  });

  it('a rádio de sempre, tirada num aparelho, não volta do aparelho novo', () => {
    const gone = removeTrack(readTracks(null), DEFAULT_TRACK_ID);
    expect(mergeTracks(readTracks(null), from(gone)).tracks).toEqual([]);
    // a lista de antes das lápides que já não tinha a rádio também não a recebe de volta
    const old = readTracks({ v: 1, tracks: [{ id: 'm1', url: YT }], turn: null });
    const fresh = { tracks: [{ ...readTracks(null).tracks[0] }], removed: {} };
    expect(mergeTracks(old, fresh).tracks.map((t) => t.id)).toEqual(['m1']);
  });

  it('o mesmo link posto nos dois aparelhos vira uma música só, a que entrou antes', () => {
    const here = { ...readTracks({ tracks: [other(YT, 'aa', '2026-11-29T10:00:00.000Z')], removed: {} }) };
    const there = { tracks: [other(`https://youtu.be/jfKfPfyJRdk`, 'zz', '2026-11-29T09:00:00.000Z')], removed: {} };
    const merged = mergeTracks(here, there);
    expect(merged.tracks.map((t) => t.id)).toEqual(['zz']);
    expect(merged.removed['aa']).toBeDefined();
    // a mesma playlist aberta em vídeos diferentes também
    const pl = mergeTracks(readTracks({ tracks: [other(`https://www.youtube.com/playlist?list=${PL}`, 'p1', '2026-11-29T08:00:00.000Z')], removed: {} }), {
      tracks: [other(`https://www.youtube.com/watch?v=xXZwZ0DolJc&list=${PL}`, 'p2', '2026-11-29T08:30:00.000Z')],
      removed: {},
    });
    expect(pl.tracks.map((t) => t.id)).toEqual(['p1']);
  });

  it('a ordem é a de entrada, igual nos dois; as listas de antes guardam a ordem delas', () => {
    const old = readTracks({ v: 1, tracks: [{ id: 'k', url: MP3 }, { id: 'a', url: YT }], turn: null });
    expect(old.tracks.map((t) => t.id)).toEqual(['k', 'a']);
    const s = addTrack(old, 'https://exemplo.com/b.ogg', 'b').save;
    expect(s.tracks.map((t) => t.id)).toEqual(['k', 'a', 'b']);
  });

  it('o título achado num aparelho completa o outro, sem passar por cima do nome dado', () => {
    const base = list(YT);
    const named = renameTrack(base, 'm1', 'Meu lofi');
    const found = setTrackTitle(base, 'm1', 'Lofi Girl');
    // achar o título não é uma mudança da pessoa
    expect(found.tracks[0].at).toBe(base.tracks[0].at);
    const merged = mergeTracks(named, from(found));
    expect(merged.tracks[0].name).toBe('Meu lofi');
    expect(merged.tracks[0].title).toBe('Lofi Girl');
    expect(tracksToSync(mergeTracks(found, from(named)))).toEqual(tracksToSync(merged));
  });

  it('onde parou e a da rodada continuam os daqui', () => {
    let here = chooseTrack(list(YT, MP3), 'm2', 7);
    here = setTrackPlace(here, 'm2', { video: null, index: 0, t: 12 });
    const there = renameTrack(setTrackPlace(list(YT, MP3), 'm2', { video: null, index: 0, t: 99 }), 'm2', 'Chuva');
    const merged = mergeTracks(here, from(there));
    expect(merged.turn).toEqual({ id: 'm2', session: 7 });
    expect(merged.tracks[1].place).toEqual({ video: null, index: 0, t: 12 });
    expect(trackName(merged.tracks[1])).toBe('Chuva');
    // a da rodada apagada no outro aparelho sai da rodada
    expect(mergeTracks(here, from(removeTrack(list(YT, MP3), 'm2'))).turn).toBeNull();
  });

  it('o que vem da nuvem é conferido como o daqui', () => {
    expect(readSyncedTracks(null)).toBeNull();
    expect(readSyncedTracks({ tracks: 'x' })).toBeNull();
    const r = readSyncedTracks({ tracks: [{ id: 'ok', url: YT, at: 'ontem' }, { id: '../x', url: YT }, { id: 'b', url: 'https://exemplo.com/pagina' }], removed: { ok: 'lixo', b: 3, c: '2026-11-29T10:00:00.000Z' } })!;
    expect(r.tracks.map((t) => [t.id, t.at])).toEqual([['ok', '']]);
    expect(r.removed).toEqual({ c: '2026-11-29T10:00:00.000Z' });
    // o instante em outro formato vira o de sempre (a junção compara pelo texto)
    const odd = readSyncedTracks({ tracks: [{ id: 'ok', url: YT, added: '2026-11-29T10:00:00Z', at: '2026-11-29T10:00:00Z' }], removed: { c: '2026-11-29T09:00:00Z' } })!;
    expect([odd.tracks[0].added, odd.tracks[0].at, odd.removed['c']]).toEqual(['2026-11-29T10:00:00.000Z', '2026-11-29T10:00:00.000Z', '2026-11-29T09:00:00.000Z']);
  });
});
