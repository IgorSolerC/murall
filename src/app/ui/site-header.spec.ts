import { Component, computed, provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Follow } from '../core/follow';
import { Kind } from '../core/review';
import { Mural } from '../core/mural';
import { SiteHeader } from './site-header';
import { CalendarStore } from '../core/calendar-store';
import { Desk } from '../core/desk';
import { ConflictQueue } from '../core/conflict-queue';

@Component({ template: '' })
class Blank {}

/**
 * Todas as larguras que o topo pode ter: de um celular de 320px (288px sem as margens) até a largura
 * máxima do site (1384px), de 2 em 2 pixels. O topo segue a própria largura (container queries), então
 * basta mudar a largura dele para ver cada resolução.
 */
const WIDTHS = Array.from({ length: (1384 - 288) / 2 + 1 }, (_, i) => 288 + i * 2);

/** Os cenários que mudam o tamanho das coisas: o botão de cada página, o mural de nome mais comprido, com e sem Amigos. */
const SCENES: { name: string; kind: Kind; url: string; friends: boolean; unseen: number; choose?: number }[] = [
  { name: 'mural de jogos, com amigos', kind: 'jogos', url: '/analises/jogos', friends: true, unseen: 12 },
  { name: 'Pra depois', kind: 'jogos', url: '/analises/jogos/pra-depois', friends: true, unseen: 3 },
  { name: 'Wishlist', kind: 'jogos', url: '/analises/jogos/wishlist', friends: true, unseen: 0 },
  { name: 'Pra depois de músicas (o nome mais comprido)', kind: 'musicas', url: '/analises/musicas/pra-depois', friends: true, unseen: 0 },
  { name: 'anotações', kind: 'anotacoes', url: '/anotacoes', friends: true, unseen: 150 },
  { name: 'Wishlist de séries, sem conta', kind: 'series', url: '/analises/series/wishlist', friends: false, unseen: 0 },
  { name: 'Ajustes', kind: 'animes', url: '/ajustes', friends: true, unseen: 7 },
  // o selo das versões para escolher no botton de Ajustes, junto do de Amigos (PLANO-CONFLITOS.md)
  { name: 'versões para escolher, com amigos', kind: 'jogos', url: '/analises/jogos', friends: true, unseen: 12, choose: 3 },
  { name: 'versões para escolher, no Ajustes e muitas', kind: 'anotacoes', url: '/ajustes', friends: true, unseen: 150, choose: 120 },
];

type Box = { name: string; r: DOMRect; el: Element };

/** A partir desta largura o topo é uma linha só (shared/topo/_topo-do-murall.scss, PLANO-TOPO.md T3). */
const ONE_ROW = 560;

describe('o topo do site', () => {
  describe('as partes do site', () => {
    let fixture: ComponentFixture<SiteHeader>;

    beforeEach(() => {
      localStorage.clear();
      TestBed.configureTestingModule({
        imports: [SiteHeader],
        providers: [
          provideZonelessChangeDetection(),
          provideRouter([{ path: '**', component: Blank }]),
          { provide: Follow, useValue: { available: signal(true), unseen: signal(0) } },
        ],
      });
      fixture = TestBed.createComponent(SiteHeader);
    });

    afterEach(() => localStorage.clear());

    const tags = () => [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>('.parte')];
    const at = async (url: string) => {
      await TestBed.inject(Router).navigateByUrl(url);
      await fixture.whenStable();
    };

    it('o nome é só "Murall", sem trocar de mural, e o topo tem as três partes', async () => {
      await at('/perfil');
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('.marca')?.textContent?.trim()).toBe('MurALL');
      // a linha na parede (PLANO-TOPO.md): nada do cartaz, do varal, dos bottons nem dos três materiais do adicionar
      expect(el.querySelector('.cartaz, .varal, .barbante, .prendedor, .botton, .stack, .anotar, .cupom, app-pin')).toBeNull();
      expect(el.querySelector('app-kind-tabs')).toBeNull();
      // as Utilidades e os Extras viraram uma parte só, Outros (PLANO-OUTROS.md)
      expect(tags().map((t) => t.textContent?.trim())).toEqual(['Anotações', 'Análises', 'Outros']);
      // as Análises abrem direto no último mural de resenhas
      expect(tags().map((t) => t.getAttribute('href'))).toEqual(['/anotacoes', '/analises/jogos', '/extras']);
      expect(tags().some((t) => t.classList.contains('on'))).withContext('no Perfil nenhuma parte acende').toBeFalse();
    });

    it('o logo é "Mur" a pincel e um recorte só com o "ALL", e o leitor de tela ouve "Murall"', async () => {
      await at('/perfil');
      const el = fixture.nativeElement as HTMLElement;
      const link = el.querySelector<HTMLAnchorElement>('.marca')!;
      expect(link.getAttribute('aria-label')).toBe('Murall');
      expect(link.getAttribute('href')).toBe('/');
      expect(el.querySelector('.mur')?.textContent).toBe('Mur');
      const cuts = el.querySelectorAll('.recorte');
      expect(cuts.length).withContext('um recorte só, não um por letra').toBe(1);
      expect(cuts[0].textContent).toBe('ALL');
      // o que se vê não é lido letra por letra: o nome do link já diz tudo
      for (const part of el.querySelectorAll('.mur, .all')) expect(part.getAttribute('aria-hidden')).toBe('true');
    });

    it('a parte aberta acende com o fio da cor dela, a mesma do nome da página (PLANO-TOPO.md, T2)', async () => {
      const el = fixture.nativeElement as HTMLElement;
      document.body.appendChild(el);
      // o fio cresce numa transição: medido já no lugar final
      const still = document.createElement('style');
      still.textContent = '*, *::before, *::after { transition: none !important; }';
      document.head.appendChild(still);
      const cores: Record<string, string> = { '/anotacoes': 'rgb(250, 193, 32)', '/analises/jogos': 'rgb(254, 132, 204)', '/extras': 'rgb(112, 205, 255)' };
      for (const [url, cor] of Object.entries(cores)) {
        await at(url);
        const on = el.querySelector<HTMLElement>('.parte.on')!;
        const fio = getComputedStyle(on, '::after');
        expect(fio.backgroundColor).withContext(url).toBe(cor);
        expect(fio.height).toBe('4px');
        expect(fio.opacity).toBe('1');
        // as outras, só o giz apagado
        const off = el.querySelector<HTMLElement>('.parte:not(.on)')!;
        expect(getComputedStyle(off, '::after').opacity).toBe('0');
        expect(getComputedStyle(off).color).not.toBe(getComputedStyle(on).color);
      }
      // o fio de giz embaixo do topo, de ponta a ponta
      expect(getComputedStyle(el.querySelector('.topo')!).borderBottomWidth).toBe('1px');
      still.remove();
      el.remove();
    });

    it('o pé do celular: as três partes com o desenho e a aberta na pílula da cor dela (PLANO-TOPO.md, T4)', async () => {
      const el = fixture.nativeElement as HTMLElement;
      document.body.appendChild(el);
      const still = document.createElement('style');
      still.textContent = '*, *::before, *::after { transition: none !important; }';
      document.head.appendChild(still);
      await at('/analises/jogos');
      const pe = [...el.querySelectorAll<HTMLAnchorElement>('.pe .pe-parte')];
      // as três partes e Amigos na ponta (o dono, 08/dez)
      expect(pe.map((a) => a.textContent?.trim())).toEqual(['Anotações', 'Análises', 'Outros', 'Amigos']);
      // os mesmos endereços das partes do alto, e a mesma aberta
      expect(pe.slice(0, 3).map((a) => a.getAttribute('href'))).toEqual(tags().map((a) => a.getAttribute('href')));
      expect(pe.map((a) => a.getAttribute('aria-current'))).toEqual([null, 'page', null, null]);
      // o "+" da página no meio, entre as Análises e Outros
      const mais = el.querySelector<HTMLButtonElement>('.pe .pe-mais')!;
      expect(mais.getAttribute('aria-label')).toBe('Nova resenha');
      expect(mais.previousElementSibling).toBe(pe[1]);
      expect(mais.nextElementSibling).toBe(pe[2]);
      expect(pe.every((a) => a.querySelector('.pilula lucide-icon svg'))).toBeTrue();
      // a pílula da aberta na cor dela (a rosa das Análises, a 55%), as outras sem fundo
      const rosa = getComputedStyle(pe[1].querySelector('.pilula')!).backgroundColor;
      expect(rosa).withContext(rosa).toMatch(/^color\(srgb 0\.99\d* 0\.51\d* 0\.8 \/ 0\.55\)$/);
      expect(getComputedStyle(pe[0].querySelector('.pilula')!).backgroundColor).toBe('rgba(0, 0, 0, 0)');
      // num computador, o pé não existe (a janela do teste é larga)
      expect(getComputedStyle(el.querySelector('.pe')!).display).toBe('none');
      expect(getComputedStyle(el.querySelector('.partes')!).display).not.toBe('none');
      still.remove();
      el.remove();
    });

    it('no celular, o pé preso embaixo no lugar das partes do alto, e o que fica preso embaixo sobe por cima dele', () => {
      const regras = [...document.styleSheets].flatMap((f) => {
        try {
          return [...f.cssRules];
        } catch {
          return [];
        }
      });
      const celular = regras.filter((r): r is CSSMediaRule => r instanceof CSSMediaRule && r.conditionText.replace(/\s/g, '') === '(max-width:639px)');
      const texto = celular.map((r) => r.cssText.replace(/\s+/g, ' ')).join('\n');
      // o topo (o desenho compartilhado): as partes do alto somem, o pé fica preso embaixo
      expect(texto).toMatch(/\.partes\[[^\]]+\] \{ display: none; \}|\.partes\[[^\]]+\] \{ display: none/);
      expect(texto).toMatch(/\.pe\[[^\]]+\] \{ position: fixed;/);
      // e a altura dele, que ergue o resto (src/styles.scss)
      expect(texto).toContain('--pe-do-site: calc(66px + env(safe-area-inset-bottom))');
    });

    it('acende a parte aberta', async () => {
      const lit: Record<string, string> = {
        '/anotacoes': 'Anotações',
        '/analises/livros': 'Análises',
        '/analises/livros/pra-depois': 'Análises',
        '/analises/livros/lado-a-lado': 'Análises',
        '/extras/muraldle': 'Outros',
        '/ranking': 'Outros',
        '/comparar/mural': 'Outros',
      };
      for (const [url, label] of Object.entries(lit)) {
        await at(url);
        expect(tags().filter((t) => t.classList.contains('on')).map((t) => t.textContent?.trim())).withContext(url).toEqual([label]);
      }
    });

    it('o botão de adicionar segue a página, não o mural aberto', async () => {
      const mural = TestBed.inject(Mural);
      const button = () => (fixture.nativeElement as HTMLElement).querySelector('button.adicionar')!.getAttribute('aria-label');
      mural.kind.set('anotacoes');
      await at('/anotacoes');
      expect(button()).toBe('Nova anotação');
      // no Perfil, em Amigos, nos Ajustes e nas Novidades não há mural para pregar: o botão some, no alto e na doca
      // (a crítica do topo, 08/dez: ali ele dizia "Nova resenha")
      for (const p of ['/perfil', '/amigos', '/ajustes', '/novidades']) {
        await at(p);
        expect((fixture.nativeElement as HTMLElement).querySelector('button.adicionar, .pe-mais')).withContext(p).toBeNull();
      }
      mural.kind.set('livros');
      await at('/analises/livros/pra-depois');
      expect(button()).toBe('Guardar livro pra depois');
      await at('/analises/livros/wishlist');
      expect(button()).toBe('Adicionar livro à wishlist');
      // um botão só para todas as páginas: o verbo e o objeto
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelectorAll('button.adicionar').length).toBe(1);
      expect(el.querySelector('button.adicionar')!.textContent!.replace(/\s+/g, ' ').trim()).toBe('Adicionar livro');
    });

    it('diz o objeto da página, ou some (PLANO-HEADER.md, rodada 5): nada nos Flashcards nem no Dicionário', async () => {
      const add = () => (fixture.nativeElement as HTMLElement).querySelector('button.adicionar');
      for (const url of ['/anotacoes/estudos', '/anotacoes/estudos/japones/verbos', '/extras/dicionario', '/extras/pomodoro', '/extras']) {
        await at(url);
        expect(add()).withContext(url).toBeNull();
      }
      await at('/extras/pixel-arts');
      expect(add()!.getAttribute('aria-label')).toBe('Nova pixel art');
      await at('/extras/gastos');
      expect(add()!.getAttribute('aria-label')).toBe('Novo gasto');
      await at('/anotacoes/kanban');
      expect(add()!.getAttribute('aria-label')).toBe('Nova anotação');
    });

    it('no Calendário, o botão marca um lembrete (e não abre o editor)', async () => {
      const calendar = TestBed.inject(CalendarStore);
      const newReview = spyOn(TestBed.inject(Desk), 'newReview');
      await at('/extras/calendario?vista=semana');
      // o Calendário mora em Outros: a etiqueta acesa é a dela
      expect(tags().filter((t) => t.classList.contains('on')).map((t) => t.textContent?.trim())).toEqual(['Outros']);
      const btn = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button.adicionar')!;
      expect(btn.getAttribute('aria-label')).toBe('Novo lembrete');
      expect(btn.textContent!.replace(/\s+/g, ' ').trim()).toBe('Novo lembrete');
      btn.click();
      expect(calendar.compose()?.day).toBeNull();
      expect(newReview).not.toHaveBeenCalled();
    });
  });

  describe('em todas as larguras', () => {
    let fixture: ComponentFixture<SiteHeader>;
    let host: HTMLElement;
    let still: HTMLStyleElement;
    const loaded: FontFace[] = [];
    const available = signal(true);
    const unseen = signal(0);
    const choose = signal(0);

    beforeAll(async () => {
      // as letras do site: o teste serve os arquivos em /media (o CSS global os pede em /base/media)
      const faces: [string, string, FontFaceDescriptors][] = [
        ['Permanent Marker', 'permanent-marker-latin-400-normal', { weight: '400' }],
        ['Kalam', 'kalam-latin-700-normal', { weight: '700' }],
        ['Abril Fatface', 'abril-fatface-latin-400-normal', { weight: '400' }],
        ['Barlow Condensed', 'barlow-condensed-latin-800-normal', { weight: '800' }],
        ['Barlow Condensed', 'barlow-condensed-latin-800-italic', { weight: '800', style: 'italic' }],
      ];
      for (const [family, file, desc] of faces) {
        const face = new FontFace(family, `url(/media/${file}.woff2)`, desc);
        document.fonts.add(await face.load());
        loaded.push(face);
      }
      // sem transições: cada largura é medida já no lugar final
      still = document.createElement('style');
      still.textContent = '*, *::before, *::after { transition: none !important; animation: none !important; }';
      document.head.appendChild(still);
    });

    // as letras saem junto: ficando, o resto da suíte mediria na letra de verdade só se viesse depois daqui
    afterAll(() => {
      still?.remove();
      for (const face of loaded) document.fonts.delete(face);
    });

    beforeEach(async () => {
      localStorage.clear();
      TestBed.configureTestingModule({
        imports: [SiteHeader],
        providers: [
          provideZonelessChangeDetection(),
          provideRouter([{ path: '**', component: Blank }]),
          { provide: Follow, useValue: { available, unseen } },
          { provide: ConflictQueue, useValue: { list: computed(() => Array.from({ length: choose() }, () => ({}))) } },
        ],
      });
      fixture = TestBed.createComponent(SiteHeader);
      host = fixture.nativeElement;
      document.body.appendChild(host);
    });

    afterEach(() => {
      host.remove();
      localStorage.clear();
    });

    const boxes = (sel: string): Box[] =>
      [...host.querySelectorAll(sel)].map((el) => ({
        el,
        r: el.getBoundingClientRect(),
        name: (el.getAttribute('aria-label') || el.textContent || el.className).toString().trim().replace(/\s+/g, ' ').slice(0, 30),
      }));

    for (const scene of SCENES) {
      it(scene.name, async () => {
        available.set(scene.friends);
        unseen.set(scene.unseen);
        choose.set(scene.choose ?? 0);
        TestBed.inject(Mural).kind.set(scene.kind);
        await TestBed.inject(Router).navigateByUrl(scene.url);
        await fixture.whenStable();
        await document.fonts.ready;
        // medido com as letras de verdade (sem elas, as larguras seriam outras)
        expect(loaded.length).toBe(5);
        expect(loaded.map((f) => f.status)).withContext('as letras do site carregaram').toEqual(loaded.map(() => 'loaded'));

        const problems: string[] = [];
        for (const w of WIDTHS) {
          host.style.width = `${w}px`;
          const top = host.getBoundingClientRect();
          // o que se toca
          const targets = boxes('.marca, .parte, .botao-voce, button.adicionar');
          const solid = targets;
          const say = (msg: string) => problems.push(`${w}px: ${msg}`);

          for (const t of targets) {
            if (t.r.left < top.left - 1 || t.r.right > top.right + 1) say(`${t.name} sai do topo`);
            const [minW, minH] = t.el.matches('.marca') ? [60, 24] : [40, 40];
            if (t.r.width < minW || t.r.height < minH) say(`${t.name} pequeno demais (${Math.round(t.r.width)}x${Math.round(t.r.height)})`);
          }
          for (let i = 0; i < solid.length; i++) {
            for (let j = i + 1; j < solid.length; j++) {
              const a = solid[i],
                b = solid[j];
              if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
              const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
              const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
              if (x > 0.5 && y > 0.5) say(`${a.name} encosta em ${b.name} (${Math.round(x)}x${Math.round(y)})`);
            }
          }

          // as partes numa fileira só, e nenhum nome é cortado
          const tags = boxes('.parte');
          if (Math.max(...tags.map((t) => t.r.top)) - Math.min(...tags.map((t) => t.r.top)) > 1) say('as partes quebraram de linha');
          for (const t of tags) if (t.el.scrollWidth > t.el.clientWidth + 1) say(`${t.name} cortada`);

          // a partir de ONE_ROW é uma linha só, de 66px; abaixo, as partes ficam embaixo do nome
          const marca = boxes('.marca')[0].r;
          const partes = boxes('.partes')[0].r;
          if (w >= ONE_ROW ? partes.top > marca.bottom || partes.bottom < marca.top : partes.top < marca.bottom - 1) {
            say(`partes fora do lugar (${w >= ONE_ROW ? 'deviam estar ao lado do nome' : 'deviam estar embaixo do nome'})`);
          }
          if (w >= ONE_ROW && Math.round(boxes('.topo')[0].r.height) !== 66) say(`a linha tem ${Math.round(boxes('.topo')[0].r.height)}px`);
          // na linha, a foto, Amigos e Ajustes com o mesmo vão: o quadrado do mouse de um não encosta no do outro
          // (o dono, 08/dez: "o hover entre o settings e amigos se encosta")
          if (w >= ONE_ROW) {
            const voce = boxes('.botao-voce').filter((b) => b.r.width > 0);
            for (let i = 1; i < voce.length; i++) {
              const vao = voce[i].r.left - voce[i - 1].r.right;
              if (vao < 3.5) say(`${voce[i - 1].name} e ${voce[i].name} com ${vao.toFixed(1)}px entre eles`);
            }
          }
          // o fio da parte aberta pousa na linha de baixo do topo
          const on = host.querySelector<HTMLElement>('.parte.on');
          if (on && Math.abs(on.getBoundingClientRect().bottom - boxes('.topo')[0].r.bottom) > 1.5) say('o fio da parte aberta fora da linha');
        }
        expect(problems).withContext(scene.name).toEqual([]);
      });
    }

    it('o nome do botão de adicionar fica no meio dele, na altura do "+" (o dono, 08/dez)', async () => {
      available.set(true);
      host.style.width = '1384px';
      await TestBed.inject(Router).navigateByUrl('/anotacoes');
      await fixture.whenStable();
      await document.fonts.ready;
      const btn = host.querySelector<HTMLElement>('button.adicionar')!;
      const nome = btn.querySelector<HTMLElement>('.verbo')!;
      const cs = getComputedStyle(nome);
      const ctx = document.createElement('canvas').getContext('2d')!;
      ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const m = ctx.measureText('NOVA');
      // a linha de base: o alto da área do texto mais a subida da letra
      const r = document.createRange();
      r.selectNodeContents(nome.firstChild!);
      const base = r.getBoundingClientRect().top + m.fontBoundingBoxAscent;
      const letras = base - m.actualBoundingBoxAscent / 2;
      const b = btn.getBoundingClientRect();
      expect(Math.abs(letras - (b.top + b.height / 2))).toBeLessThan(0.6);
    });

    // a bolinha de novidades: um pouco menor, no amarelo do Murall e com o número no meio dela (o dono, 08/dez),
    // a mesma no topo do computador e no pé do celular
    it('a bolinha de novidades é amarela, pequena e com o número no meio, no topo e no pé', async () => {
      available.set(true);
      unseen.set(3);
      choose.set(0);
      host.style.width = '1384px';
      await TestBed.inject(Router).navigateByUrl('/anotacoes');
      await fixture.whenStable();
      await document.fonts.ready;
      // o --hi do site, pintado numa sonda para comparar na mesma forma
      const sonda = document.body.appendChild(document.createElement('i'));
      sonda.style.color = 'var(--hi)';
      const amarelo = getComputedStyle(sonda).color;
      sonda.remove();
      expect(amarelo).toBe('rgb(240, 188, 49)');
      for (const selo of host.querySelectorAll<HTMLElement>('.selo')) {
        // o pé só aparece no celular: aqui ele fica à mostra só para medir
        const pe = selo.closest<HTMLElement>('.pe');
        if (pe) pe.style.display = 'grid';
        const cs = getComputedStyle(selo);
        expect(cs.backgroundColor).toBe(amarelo);
        const b = selo.getBoundingClientRect();
        expect(b.height).toBeLessThanOrEqual(16);
        const ctx = document.createElement('canvas').getContext('2d')!;
        ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        const m = ctx.measureText('3');
        const r = document.createRange();
        r.selectNodeContents(selo.firstChild!);
        const t = r.getBoundingClientRect();
        const base = t.top + m.fontBoundingBoxAscent;
        const meioY = base - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
        const meioX = t.left + (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2;
        expect(Math.abs(meioY - (b.top + b.height / 2))).withContext(`${pe ? 'no pé' : 'no topo'}, de cima a baixo: ${meioY - (b.top + b.height / 2)}`).toBeLessThan(0.4);
        expect(Math.abs(meioX - (b.left + b.width / 2))).withContext(`${pe ? 'no pé' : 'no topo'}, de lado: ${meioX - (b.left + b.width / 2)}`).toBeLessThan(0.4);
        if (pe) pe.style.display = '';
      }
      expect(host.querySelectorAll('.selo').length).toBe(2);
    });

    // o botão de adicionar muda de nome com a página (e some onde não há o que criar), mas o topo não muda de
    // altura: trocar de página não empurra nada
    it('tem a mesma altura em toda página', async () => {
      available.set(true);
      const urls = ['/analises/jogos', '/analises/jogos/pra-depois', '/analises/jogos/wishlist', '/anotacoes', '/extras'];
      const steps = WIDTHS.filter((_, i) => i % 4 === 0);
      const heights: number[][] = [];
      for (const url of urls) {
        await TestBed.inject(Router).navigateByUrl(url);
        await fixture.whenStable();
        await document.fonts.ready;
        heights.push(
          steps.map((w) => {
            host.style.width = `${w}px`;
            return Math.round(host.getBoundingClientRect().height);
          }),
        );
      }
      const problems = steps
        .map((w, i) => ({ w, hs: heights.map((h) => h[i]) }))
        .filter(({ hs }) => new Set(hs).size > 1)
        .map(({ w, hs }) => `${w}px: ${urls.map((u, j) => `${u} ${hs[j]}`).join(', ')}`);
      expect(problems).toEqual([]);
    });
  });
});
