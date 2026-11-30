import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { STUDIO_VIEW_KEY, readStudioView } from '../../core/pixel-studio-view';
import { WidgetValues } from '../../core/widgets';
import { Confirm } from '../confirm';
import { PixelStudio } from './pixel-studio';

/** A vista do ateliê (PLANO-ATELIE-LAYOUT.md): as cores coladas, as camadas embaixo e o que a pessoa arruma nele. */
describe('pixel art: a vista do ateliê', () => {
  let fixture: ComponentFixture<PixelStudio>;
  let values: WidgetValues;
  let host: HTMLElement;

  async function make(start: WidgetValues, inputs: Record<string, unknown> = {}): Promise<void> {
    TestBed.configureTestingModule({
      imports: [PixelStudio],
      providers: [provideZonelessChangeDetection(), { provide: Confirm, useValue: { ask: () => Promise.resolve(true), choose: () => Promise.resolve('confirm') } }],
    });
    fixture = TestBed.createComponent(PixelStudio);
    values = { ...start };
    fixture.componentRef.setInput('values', values);
    for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
    fixture.componentInstance.changed.subscribe((p) => (values = { ...values, ...p }));
    host = fixture.nativeElement;
    document.body.appendChild(host);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  function close(): void {
    host?.querySelectorAll('dialog').forEach((d) => d.open && d.close());
    host?.remove();
    TestBed.resetTestingModule();
  }
  beforeEach(() => localStorage.removeItem(STUDIO_VIEW_KEY));
  afterEach(() => {
    close();
    localStorage.removeItem(STUDIO_VIEW_KEY);
  });

  const studio = () => fixture.componentInstance as unknown as Record<string, (...a: unknown[]) => unknown>;
  type Item = { id: string; on?: boolean; run: () => void };
  const item = (list: string, id: string) => (studio()[list]() as Item[][]).flat().find((i) => i.id === id)!;

  describe('as cores coladas (rodada 1)', () => {
    const swatches = () => [...host.querySelectorAll<HTMLElement>('.soltas .pastilha')];

    it('um fio de 1 ponto entre as pastilhas, todas quadradas e do mesmo tamanho', async () => {
      await make({ width: '2', height: '1', palette: 'completa' });
      const [a, b] = swatches().map((e) => e.getBoundingClientRect());
      expect(Math.round(b.left - a.right)).toBe(1);
      expect(Math.round(a.width)).toBe(Math.round(a.height));
      expect(getComputedStyle(swatches()[0]).borderTopLeftRadius).toBe('0px');
    });

    it('o tamanho das pastilhas fica escolhido, no "…" das cores e no Exibir, e vale na próxima abertura', async () => {
      await make({ width: '2', height: '1', palette: 'completa' });
      const side = () => swatches()[0].getBoundingClientRect().width;
      const medium = side();
      item('panelColorItems', 'cores-pequenas').run();
      fixture.detectChanges();
      expect(side()).toBeLessThan(medium);
      expect(item('panelColorItems', 'cores-pequenas').on).toBeTrue();
      expect(readStudioView().cores).toBe('pequenas');
      item('panelColorItems', 'cores-grandes').run();
      fixture.detectChanges();
      expect(side()).toBeGreaterThan(medium);
      const was = JSON.stringify(values);
      close();
      await make({ width: '2', height: '1', palette: 'completa' });
      expect(side()).toBeGreaterThan(medium);
      // a vista não entra no desenho
      expect(JSON.stringify(values)).toBe(was);
      const exibir = (studio()['barMenus']() as { id: string; sections: Item[][] }[]).find((m) => m.id === 'exibir')!;
      expect(exibir.sections.flat().filter((i) => i.id.startsWith('cores-') && i.on).map((i) => i.id)).toEqual(['cores-grandes']);
    });

    it('o campo da paleta diz quantas cores há, e o Novo grupo é uma tecla ao lado dele', async () => {
      await make({ width: '2', height: '1', palette: 'completa' });
      expect(host.querySelector('.paleta-campo')!.getAttribute('aria-label')).toBe('Paleta Completa, 61 cores. Trocar');
      expect(host.querySelector('.paleta-campo .painel-n')!.textContent).toBe('61');
      (host.querySelector('.cores-topo .novo-grupo') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(values['groups']).toContain('grupos [Grupo 1]');
    });

    it('a cor da frente que veio de longe rola para a vista, só na paleta', async () => {
      await make({ width: '2', height: '1', palette: 'completa' });
      const box = host.querySelector('.cores-paleta') as HTMLElement;
      box.style.cssText = 'height: 22px; max-height: 22px; width: 240px; overflow-y: auto; flex: none';
      const painel = host.querySelector('.painel') as HTMLElement;
      const before = painel.scrollTop;
      studio()['chooseInk'](61);
      fixture.detectChanges();
      await fixture.whenStable();
      const b = box.getBoundingClientRect();
      const r = (host.querySelector('.pastilha.on') as HTMLElement).getBoundingClientRect();
      expect(r.top).toBeGreaterThanOrEqual(b.top - 1);
      expect(r.bottom).toBeLessThanOrEqual(b.bottom + 1);
      expect(box.scrollTop).toBeGreaterThan(0);
      expect(painel.scrollTop).toBe(before);
      studio()['chooseInk'](1);
      fixture.detectChanges();
      await fixture.whenStable();
      expect(box.scrollTop).toBeLessThan(8);
    });

    it('a da frente e a do fundo são marcadas por dentro da pastilha (nada cobre a vizinha)', async () => {
      await make({ width: '2', height: '1', palette: 'completa' });
      const on = host.querySelector('.pastilha.on') as HTMLElement;
      expect(getComputedStyle(on).translate).toBe('none');
      expect(getComputedStyle(on).boxShadow).toContain('inset');
      const back = host.querySelector('.pastilha.fundo') as HTMLElement;
      expect(getComputedStyle(back).outlineStyle).toBe('none');
      expect(getComputedStyle(back, '::before').borderTopStyle).toBe('dashed');
    });
  });

  describe('as docas: as cores e as camadas onde a pessoa deixar (rodada 2)', () => {
    const layered = { layered: true };
    const art = { width: '4', height: '4', palette: 'completa' };
    const docaOf = (parte: string) => host.querySelector(`.parte[data-parte="${parte}"]`)?.closest('.doca')?.getAttribute('data-doca');
    const key = (k: string, extra: KeyboardEventInit = {}, on: Element = host.querySelector('svg.folha')!) => {
      on.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...extra }));
      fixture.detectChanges();
    };
    const exibir = () => (studio()['barMenus']() as { id: string; sections: Item[][] }[]).find((m) => m.id === 'exibir')!.sections.flat();

    it('no começo, as cores à direita e as camadas embaixo; sem camadas (o widget), só as cores', async () => {
      await make(art, layered);
      expect(docaOf('cores')).toBe('direita');
      expect(docaOf('camadas')).toBe('embaixo');
      expect(host.querySelectorAll('.doca').length).toBe(2);
      close();
      await make(art);
      expect(docaOf('cores')).toBe('direita');
      expect(host.querySelector('.parte[data-parte="camadas"]')).toBeNull();
      expect(exibir().some((i) => i.id.startsWith('lugar-camadas-'))).toBeFalse();
    });

    it('o Exibir leva cada parte para a esquerda, a direita ou embaixo; fica assim na próxima abertura, e o desenho não muda', async () => {
      await make(art, layered);
      const was = JSON.stringify(values);
      exibir().find((i) => i.id === 'lugar-cores-esquerda')!.run();
      fixture.detectChanges();
      expect(docaOf('cores')).toBe('esquerda');
      expect(exibir().find((i) => i.id === 'lugar-cores-esquerda')!.on).toBeTrue();
      exibir().find((i) => i.id === 'lugar-camadas-esquerda')!.run();
      fixture.detectChanges();
      // as duas na mesma doca: a divisória entre elas
      expect(host.querySelectorAll('.doca').length).toBe(1);
      expect(host.querySelector('.doca.dupla > .doca-meio')).toBeTruthy();
      expect(readStudioView().lugar).toEqual({ cores: 'esquerda', camadas: 'esquerda' });
      close();
      await make(art, layered);
      expect(docaOf('camadas')).toBe('esquerda');
      expect(JSON.stringify(values)).toBe(was);
      // a pastilha, o mapa e a lista seguem de pé depois da mudança
      expect(host.querySelectorAll('.cores-paleta .pastilha').length).toBeGreaterThan(60);
      expect(host.querySelector('app-color-map')).toBeTruthy();
      expect(host.querySelectorAll('.camada-linha').length).toBe(1);
    });

    it('a pega: um clique abre o menu do lugar; arrastar e soltar leva a parte, e o clique depois do arrasto não abre nada', async () => {
      await make(art, layered);
      const pega = host.querySelector('.parte[data-parte="camadas"] .pega') as HTMLButtonElement;
      expect(pega.getAttribute('aria-label')).toBe('Lugar das camadas: embaixo. Arraste ou escolha');
      pega.click();
      fixture.detectChanges();
      const options = [...host.querySelectorAll('.menu-contexto button')].map((b) => b.textContent?.trim() ?? '');
      expect(options.some((t) => t.includes('As camadas à direita'))).toBeTrue();
      (host.querySelectorAll('.menu-contexto button') as NodeListOf<HTMLButtonElement>).forEach((b) => b.textContent?.includes('As camadas à direita') && b.click());
      fixture.detectChanges();
      expect(docaOf('camadas')).toBe('direita');

      // arrastar: a doca debaixo do ponteiro decide (a conta da área é de dockAtPoint, testada à parte)
      (studio() as unknown as { dockUnder: () => string }).dockUnder = () => 'esquerda';
      const cores = host.querySelector('.parte[data-parte="cores"] .pega') as HTMLButtonElement;
      const ev = (type: string, x: number) => cores.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: 300, pointerId: 7, button: 0, pointerType: 'mouse' }));
      ev('pointerdown', 500);
      ev('pointermove', 502);
      fixture.detectChanges();
      expect(host.querySelector('.alvos-doca')).withContext('um tremido não é arrasto').toBeNull();
      ev('pointermove', 60);
      fixture.detectChanges();
      expect(host.querySelector('.alvo-doca[data-doca="esquerda"].on')).toBeTruthy();
      ev('pointerup', 60);
      cores.click();
      fixture.detectChanges();
      expect(host.querySelector('.alvos-doca')).toBeNull();
      expect(docaOf('cores')).toBe('esquerda');
      expect(host.querySelector('.menu-contexto:popover-open')).toBeNull();
    });

    it('o Esc durante o arrasto deixa a parte onde estava (e não fecha o ateliê)', async () => {
      await make(art, layered);
      (studio() as unknown as { dockUnder: () => string }).dockUnder = () => 'esquerda';
      const pega = host.querySelector('.parte[data-parte="cores"] .pega') as HTMLButtonElement;
      const ev = (type: string, x: number) => pega.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: 300, pointerId: 3, button: 0, pointerType: 'mouse' }));
      ev('pointerdown', 500);
      ev('pointermove', 60);
      fixture.detectChanges();
      host.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
      fixture.detectChanges();
      ev('pointerup', 60);
      fixture.detectChanges();
      expect(host.querySelector('dialog')!.open).toBeTrue();
      expect(docaOf('cores')).toBe('direita');
      expect(host.querySelector('.alvos-doca')).toBeNull();
    });

    it('o Esc no teclado também solta o arrasto antes de tudo, e as cores marcadas continuam marcadas', async () => {
      await make(art, layered);
      (studio() as unknown as { marked: { set: (v: Set<number>) => void } }).marked.set(new Set([2, 3]));
      fixture.detectChanges();
      (studio() as unknown as { dockUnder: () => string }).dockUnder = () => 'esquerda';
      const pega = host.querySelector('.parte[data-parte="cores"] .pega') as HTMLButtonElement;
      const ev = (type: string, x: number) => pega.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: 300, pointerId: 4, button: 0, pointerType: 'mouse' }));
      ev('pointerdown', 500);
      ev('pointermove', 60);
      fixture.detectChanges();
      key('Escape', {}, pega);
      ev('pointerup', 60);
      fixture.detectChanges();
      expect(host.querySelector('.alvos-doca')).toBeNull();
      expect(docaOf('cores')).toBe('direita');
      expect(host.querySelectorAll('.pastilha.marcada').length).toBe(2);
    });

    it('a borda da doca se puxa pelo teclado (separador, Shift: quatro vezes), guarda ao soltar e dois cliques voltam ao padrão', async () => {
      await make(art, layered);
      const borda = host.querySelector('.doca[data-doca="embaixo"] > .doca-borda') as HTMLElement;
      expect(borda.getAttribute('role')).toBe('separator');
      expect(borda.getAttribute('aria-orientation')).toBe('horizontal');
      expect(borda.getAttribute('aria-valuenow')).toBe('160');
      // embaixo, a seta para cima aumenta (a borda sobe)
      key('ArrowUp', {}, borda);
      expect(readStudioView().tam.embaixo).toBe(168);
      key('ArrowDown', { shiftKey: true }, borda);
      expect(readStudioView().tam.embaixo).toBe(136);
      key('Home', {}, borda);
      expect(borda.getAttribute('aria-valuenow')).toBe('64');
      borda.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      fixture.detectChanges();
      expect(readStudioView().tam.embaixo).toBe(160);
      // à direita, a seta para a esquerda alarga
      const lado = host.querySelector('.doca[data-doca="direita"] > .doca-borda') as HTMLElement;
      expect(lado.getAttribute('aria-orientation')).toBe('vertical');
      key('ArrowLeft', {}, lado);
      expect(readStudioView().tam.direita).toBe(296);
    });

    it('a divisória entre as duas partes na mesma doca muda a divisão, de 20% a 80%', async () => {
      localStorage.setItem(STUDIO_VIEW_KEY, JSON.stringify({ lugar: { cores: 'direita', camadas: 'direita' } }));
      await make(art, layered);
      const meio = host.querySelector('.doca-meio') as HTMLElement;
      expect(meio.getAttribute('aria-valuenow')).toBe('70');
      key('ArrowDown', {}, meio);
      expect(readStudioView().divisao.direita).toBeCloseTo(0.75, 5);
      key('End', {}, meio);
      expect(meio.getAttribute('aria-valuenow')).toBe('80');
    });

    it('Shift+L recolhe e abre a lista das camadas; o foco que estava nela vai para a seta, à vista', async () => {
      await make(art, layered);
      // (a janela do Karma é estreita, com o CSS do celular: aqui a lista e a seta ficam à vista como no computador)
      const show = document.createElement('style');
      show.textContent = '.parte-camadas { display: flex !important } .parte-camadas .painel-nome { display: flex !important } .camadas-seta { display: inline-flex !important }';
      host.appendChild(show);
      const seta = host.querySelector('.camadas-seta') as HTMLButtonElement;
      expect(seta.getAttribute('aria-expanded')).toBe('true');
      (host.querySelector('.camada-escolher') as HTMLButtonElement).focus();
      key('L', { shiftKey: true });
      await fixture.whenStable();
      expect(readStudioView().camadasAbertas).toBeFalse();
      expect(host.querySelector('.camadas.camadas-recolhidas')).toBeTruthy();
      expect(document.activeElement).toBe(seta);
      expect(seta.getAttribute('aria-expanded')).toBe('false');
      // recolhida sozinha embaixo: sem a borda de puxar
      expect(host.querySelector('.doca[data-doca="embaixo"].recolhida > .doca-borda')).toBeNull();
      seta.click();
      fixture.detectChanges();
      expect(readStudioView().camadasAbertas).toBeTrue();
      // o L sozinho continua a Linha
      key('l');
      expect(host.querySelector('.ferr-atual-nome')?.textContent).toContain('Linha');
      expect(readStudioView().camadasAbertas).toBeTrue();
    });

    it('a folha dos atalhos diz o Shift+L e a pega', async () => {
      await make(art, layered);
      const keys = (fixture.componentInstance as unknown as { KEYS: { items: string[][] }[] }).KEYS.flatMap((g) => g.items.map((i) => i[0]));
      expect(keys).toContain('Shift+L');
      expect(keys.some((k) => k.includes('pega'))).toBeTrue();
    });
  });

  describe('as camadas só com o nome ou com miniatura (rodada 3)', () => {
    const art = { width: '4', height: '4', pixels: '1000/0000/0000/0000', palette: 'completa' };
    const layered = { layered: true };
    const list = () => host.querySelector('.camadas-lista') as HTMLElement;
    const drawn = () => list().querySelectorAll('app-pixel-thumb, app-layers-canvas, .camada-miniatura img').length;
    const exibir = () => (studio()['barMenus']() as { id: string; sections: Item[][] }[]).find((m) => m.id === 'exibir')!.sections.flat();

    it('no começo, só o nome: nenhuma miniatura é montada (nem calculada), e o que ela dizia vira a nota miúda', async () => {
      await make(art, layered);
      expect(host.querySelector('.camadas')!.getAttribute('data-vista')).toBe('titulos');
      expect(drawn()).toBe(0);
      expect(list().querySelector('.camada-miniatura')).toBeNull();
      const rows = studio()['layerRows']() as { art: unknown; paint: unknown }[];
      expect(rows.every((r) => r.art === null && r.paint === null)).toBeTrue();
      // a camada nova é vazia; esconder uma diz "escondida"
      studio()['addLayer']();
      fixture.detectChanges();
      expect(list().querySelector('.camada-linha.on .camada-nota')?.textContent?.trim()).toBe('vazia');
      (host.querySelectorAll('.camada-olho')[1] as HTMLButtonElement).click();
      fixture.detectChanges();
      const note = host.querySelectorAll('.camada-nota')[1] as HTMLElement;
      expect(note.textContent?.trim()).toBe('escondida');
      // o leitor de tela já ouve isso no nome do botão: a nota fica fora dele
      expect(note.getAttribute('aria-hidden')).toBe('true');
      expect(note.closest('.camada-escolher')!.getAttribute('aria-label')).toContain('escondida');
    });

    it('a nota diz a referência com a opacidade, o grupo e os ladrilhos guardados, e junta com "escondida"', async () => {
      await make(art, layered);
      const note = studio()['layerNote'] as unknown as (l: unknown) => string;
      expect(note.call(studio(), { kind: 'ref', hidden: false, ref: { opacity: 0.5 } })).toBe('referência 50%');
      expect(note.call(studio(), { kind: 'guardada', what: 'ladrilhos', hidden: true })).toBe('ladrilhos · escondida');
      expect(note.call(studio(), { kind: 'guardada', what: 'grupo', hidden: false })).toBe('grupo');
      expect(note.call(studio(), { kind: 'pontos', rows: ['01', '00'], hidden: false })).toBe('');
    });

    it('o "…" do cabeçalho troca para a miniatura e diz onde as camadas ficam; a escolha fica, e o Exibir diz qual vale', async () => {
      await make(art, layered);
      // o cabeçalho fica enxuto: a pega, o nome que recolhe, e três teclas
      expect(host.querySelector('.camadas-vista')).toBeNull();
      const head = host.querySelector('.parte-camadas .cores-topo') as HTMLElement;
      expect(head.querySelectorAll('button').length).toBe(6);
      expect(head.querySelector('h3 .camadas-seta')!.textContent).toContain('Camadas');
      (head.querySelector('[aria-label="Mais sobre as camadas"]') as HTMLButtonElement).click();
      fixture.detectChanges();
      const options = () => [...host.querySelectorAll<HTMLButtonElement>('.menu-contexto:popover-open button')];
      expect(options().some((b) => b.textContent?.includes('As camadas à esquerda'))).toBeTrue();
      options().find((b) => b.textContent?.includes('Camadas com miniatura'))!.click();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(host.querySelector('.camadas')!.getAttribute('data-vista')).toBe('miniaturas');
      expect(drawn()).toBe(1);
      expect(list().querySelector('.camada-nota')).toBeNull();
      expect(readStudioView().camadas).toBe('miniaturas');
      expect(exibir().find((i) => i.id === 'vista-miniaturas')!.on).toBeTrue();
      // o "…" de uma fileira (botão direito) é só da camada
      (host.querySelector('.camada-linha') as HTMLElement).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
      fixture.detectChanges();
      expect(options().some((b) => b.textContent?.includes('miniatura'))).toBeFalse();
      const was = JSON.stringify(values);
      close();
      await make(art, layered);
      expect(drawn()).toBe(1);
      expect(JSON.stringify(values)).toBe(was);
      exibir().find((i) => i.id === 'vista-titulos')!.run();
      fixture.detectChanges();
      expect(drawn()).toBe(0);
    });
  });

  describe('as barras no computador (rodada 4)', () => {
    const art = { width: '2', height: '1', palette: 'completa' };
    const wide = (on: boolean) => {
      (studio() as unknown as { wide: { set: (v: boolean) => void } }).wide.set(on);
      fixture.detectChanges();
    };

    it('a divisória entre a paleta e o mapa muda a altura do mapa (a largura, com as cores embaixo), sem o card em volta', async () => {
      await make(art);
      expect(host.querySelector('.mapa-borda')).withContext('no celular, sem divisória').toBeNull();
      wide(true);
      const press = (k: string, on: Element) => {
        on.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
        fixture.detectChanges();
      };
      const borda = host.querySelector('.parte[data-parte="cores"] > .mapa-borda') as HTMLElement;
      expect(borda.getAttribute('aria-orientation')).toBe('horizontal');
      expect(borda.getAttribute('aria-valuenow')).toBe('250');
      expect(borda.nextElementSibling!.classList).toContain('editor-cor');
      expect((host.querySelector('.doca[data-doca="direita"]') as HTMLElement).style.getPropertyValue('--mapa')).toBe('250px');
      // puxar para cima cresce o mapa; End vai ao máximo; dois cliques voltam ao de antes
      press('ArrowUp', borda);
      expect(readStudioView().mapa.direita).toBe(258);
      press('End', borda);
      expect(borda.getAttribute('aria-valuenow')).toBe('640');
      borda.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      fixture.detectChanges();
      expect(readStudioView().mapa.direita).withContext('sem medida: o padrão do lugar').toBeNull();
      expect(borda.getAttribute('aria-valuenow')).toBe('250');
      // as cores embaixo: a divisória fica em pé e a medida é a de lá
      studio()['placePart']('cores', 'embaixo');
      fixture.detectChanges();
      const deitada = host.querySelector('.parte[data-parte="cores"] > .mapa-borda') as HTMLElement;
      expect(deitada.getAttribute('aria-orientation')).toBe('vertical');
      expect(deitada.getAttribute('aria-valuenow')).toBe('400');
      press('ArrowLeft', deitada);
      expect(readStudioView().mapa.embaixo).toBe(408);
      expect(readStudioView().mapa.direita).toBeNull();
      press('Home', deitada);
      expect(deitada.getAttribute('aria-valuenow')).withContext('embaixo, o mapa nunca fica cortado ao lado do Hex').toBe('330');
    });

    it('dividindo o lado com as camadas, o mapa começa deitado; ao soltar, guarda o tamanho que coube', async () => {
      localStorage.setItem(STUDIO_VIEW_KEY, JSON.stringify({ lugar: { cores: 'direita', camadas: 'direita' } }));
      await make(art, { layered: true });
      wide(true);
      const borda = host.querySelector('.parte[data-parte="cores"] > .mapa-borda') as HTMLElement;
      expect(borda.getAttribute('aria-valuenow')).withContext('a paleta fica com o espaço, como era').toBe('170');
      // (a janela do Karma é estreita: aqui a doca fica de pé, com 520px, como no computador)
      const desk = document.createElement('style');
      desk.textContent =
        '.doca[data-doca="direita"] { display: flex !important; flex-direction: column; height: 520px } ' +
        '.doca[data-doca="direita"] > .parte { display: flex !important; flex-direction: column; flex: 1 1 0; min-height: 0; overflow: hidden } ' +
        '.doca[data-doca="direita"] .editor-cor { display: grid; flex: 0 1 var(--mapa) !important; min-height: 0 }';
      host.appendChild(desk);
      borda.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }));
      fixture.detectChanges();
      const saved = readStudioView().mapa.direita!;
      expect(saved).withContext('não guarda os 640 que não cabem').toBeLessThan(640);
      expect(saved).toBeGreaterThanOrEqual(170);
      expect(borda.getAttribute('aria-valuenow')).toBe(String(saved));
    });

    it('no computador, a frente e o fundo saem da tira e vão para a ponta da linha do Hex, nos mesmos dois quadrados', async () => {
      await make(art);
      expect(host.querySelector('nav.ferramentas .ff')).withContext('no celular, na tira').toBeTruthy();
      wide(true);
      expect(host.querySelector('nav.ferramentas .ff')).toBeNull();
      const ff = host.querySelectorAll('.ff');
      expect(ff.length).withContext('um molde só: nunca duas').toBe(1);
      expect(ff[0].closest('.frente-linha')).withContext('na linha do Hex').toBeTruthy();
      expect(ff[0].previousElementSibling!.classList).toContain('hex-campo');
      expect(ff[0].textContent!.trim()).withContext('sem nome escrito: a cor fala').toBe('');
      const front = host.querySelector('.ff-cor.frente') as HTMLElement;
      const name = (studio()['inkName'] as unknown as (n: number) => string).call(studio(), 1);
      expect(front.getAttribute('aria-label')).toContain('Cor da frente: ' + name);
      expect(front.title).toContain('Frente: ' + name);
      // a frente vem antes no Tab; o fundo diz o que o clique faz
      expect([...host.querySelectorAll('.ff-cor')].map((b) => b.classList.contains('frente'))).toEqual([true, false]);
      expect(host.querySelector('.ff-cor.fundo')!.getAttribute('aria-label')).toContain('Trazer para a frente');
      // o trocar continua trocando
      (host.querySelector('.ff-trocar') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(host.querySelector('.ff-cor.frente')!.classList).toContain('vazia');
      expect(host.querySelector('.ff-cor.frente')!.getAttribute('aria-label')).toContain('transparente');
      wide(false);
      expect(host.querySelector('nav.ferramentas .ff')).toBeTruthy();
      expect(host.querySelectorAll('.ff').length).toBe(1);
    });

    it('no computador, o voltar à da paleta é uma tecla entre o Hex e os quadrados; no celular, o link', async () => {
      await make(art);
      const st = studio();
      (st['setInkColor'] as unknown as (c: string) => void).call(st, '#123456');
      fixture.detectChanges();
      expect(host.querySelector('.voltar-paleta')!.textContent).toContain('Voltar à da paleta');
      wide(true);
      const key = host.querySelector<HTMLButtonElement>('.frente-linha > .hex-campo + .voltar-paleta + .ff')!.previousElementSibling as HTMLButtonElement;
      expect(key.getAttribute('aria-label')).toBe('Voltar à da paleta');
      expect(key.textContent!.trim()).toBe('');
      expect(host.querySelectorAll('.voltar-paleta').length).toBe(1);
      key.click();
      fixture.detectChanges();
      expect(host.querySelector('.voltar-paleta')).toBeNull();
    });

    it('no computador, o aviso do transparente cobre o mapa apagado, inteiro (o mapa não pula); no celular, embaixo do mapa', async () => {
      await make(art);
      studio()['chooseInk'](0);
      fixture.detectChanges();
      expect(host.querySelector('.mapa-caixa + .mapa-dica')).toBeTruthy();
      wide(true);
      expect(host.querySelector('.mapa-caixa .mapa-dica')).toBeTruthy();
      expect(host.querySelectorAll('.mapa-dica').length).toBe(1);
    });
  });

  describe('a prévia que boia, as réguas e a folha maior (rodada 4c)', () => {
    const art = { width: '4', height: '4', pixels: '1000/0000/0000/0000', palette: 'completa' };
    const key = (k: string) => {
      host.querySelector('svg.folha')!.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
      fixture.detectChanges();
    };

    it('a prévia mora na mesa, sem pegar o ponteiro; o F7 a esconde e a escolha fica', async () => {
      await make(art);
      const previa = () => host.querySelector('.mesa .previa') as HTMLElement | null;
      expect(previa()).toBeTruthy();
      expect(host.querySelector('.painel .previa')).toBeNull();
      key('F7');
      expect(previa()).toBeNull();
      expect(readStudioView().previa).toBeFalse();
      close();
      await make(art);
      expect(previa()).toBeNull();
      key('F7');
      expect(previa()).toBeTruthy();
    });

    it('com o ponteiro debaixo dela, a prévia esmaece; longe, volta', async () => {
      await make(art);
      const previa = host.querySelector('.mesa .previa') as HTMLElement;
      // (a janela do Karma tem o CSS do celular, que esconde a prévia: aqui ela aparece num canto conhecido)
      previa.style.cssText = 'display: block; position: fixed; left: 10px; top: 10px; width: 60px; height: 60px';
      const mesa = host.querySelector('.mesa') as HTMLElement;
      place(true);
      const at = (x: number, y: number) => {
        mesa.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: x, clientY: y, pointerType: 'mouse' }));
        fixture.detectChanges();
      };
      at(30, 30);
      expect(previa.classList).toContain('timida');
      at(300, 300);
      expect(previa.classList).not.toContain('timida');
      // longe do desenho ela não esmaece: é dela que se puxa
      place(false);
      at(30, 30);
      expect(previa.classList).not.toContain('timida');
    });

    /** Põe a prévia por cima da folha (a mesa pequena) ou longe dela (a mesa larga, a folha no meio). */
    function place(over: boolean): void {
      const st = studio() as unknown as Record<string, { set: (v: unknown) => void }>;
      st['view'].set(over ? { w: 200, h: 200 } : { w: 1200, h: 800 });
      st['zoom'].set(4);
      st['panX'].set(0);
      st['panY'].set(0);
      st['wide'].set(true);
      fixture.detectChanges();
    }
    const corner = () => host.querySelector<HTMLElement>('.previa-tam')!;
    const pointer = (type: string, x: number, y: number, button = 0) => {
      corner().dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, button, pointerId: 7, pointerType: 'mouse', clientX: x, clientY: y }));
      fixture.detectChanges();
    };
    const side = () => parseFloat(host.querySelector<HTMLElement>('.previa .previa-arte')!.style.width);

    it('puxar a prévia em diagonal muda o tamanho (de inteiro em inteiro), só grava ao soltar e volta na próxima abertura', async () => {
      await make({ width: '16', height: '16' });
      place(false);
      expect(side()).toBe(112);
      const before = values['pixels'];
      pointer('pointerdown', 500, 200);
      pointer('pointermove', 400, 300);
      // 100 para a esquerda e 100 para baixo: 112 + 100 = 212, e o inteiro mais perto é 13 × 16
      expect(side()).toBe(208);
      expect(readStudioView().previaTam).toBeNull();
      pointer('pointerup', 400, 300);
      expect(readStudioView().previaTam).toBe(208);
      // nada foi pintado embaixo
      expect(values['pixels']).toBe(before);
      expect(studio()['canUndo']()).toBeFalse();
      close();
      await make({ width: '16', height: '16' });
      place(false);
      expect(side()).toBe(208);
      corner().dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      fixture.detectChanges();
      expect(side()).toBe(112);
      expect(readStudioView().previaTam).toBeNull();
    });

    it('o clique tremido, que não muda o tamanho, não fixa uma medida', async () => {
      await make({ width: '16', height: '16' });
      place(false);
      pointer('pointerdown', 500, 200);
      pointer('pointermove', 498, 201);
      pointer('pointerup', 498, 201);
      expect(side()).toBe(112);
      expect(readStudioView().previaTam).toBeNull();
    });

    it('o canto só se mostra com o ponteiro perto da prévia, e não no meio de um traço', async () => {
      await make({ width: '16', height: '16' });
      place(true);
      const st = studio() as unknown as Record<string, { set: (v: unknown) => void }>;
      expect(corner().classList).not.toContain('perto');
      st['previewShy'].set(true);
      fixture.detectChanges();
      expect(corner().classList).toContain('perto');
      st['busy'].set(true);
      fixture.detectChanges();
      expect(corner().classList).not.toContain('perto');
      st['busy'].set(false);
      host.querySelector('.mesa')!.dispatchEvent(new PointerEvent('pointerleave'));
      fixture.detectChanges();
      expect(corner().classList).not.toContain('perto');
    });

    it('o Esc no meio do puxão volta ao tamanho de antes, sem sair do ateliê', async () => {
      await make({ width: '16', height: '16' });
      place(false);
      pointer('pointerdown', 500, 200);
      pointer('pointermove', 400, 300);
      expect(side()).toBe(208);
      const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
      corner().dispatchEvent(esc);
      fixture.detectChanges();
      expect(esc.defaultPrevented).toBeTrue();
      expect(side()).toBe(112);
      expect(readStudioView().previaTam).toBeNull();
      // o puxão acabou: andar com o ponteiro não muda mais nada, e o Esc seguinte é do ateliê
      pointer('pointermove', 300, 400);
      expect(side()).toBe(112);
      expect(host.querySelector('dialog')!.open).toBeTrue();
    });

    it('puxar e voltar ao lugar, sem soltar no meio, deixa a prévia sem medida', async () => {
      await make({ width: '16', height: '16' });
      place(false);
      pointer('pointerdown', 500, 200);
      pointer('pointermove', 400, 300);
      pointer('pointermove', 500, 200);
      pointer('pointerup', 500, 200);
      expect((studio()['look']() as { previaTam: number | null }).previaTam).toBeNull();
    });

    it('longe do desenho, a prévia inteira se puxa; por cima dele (ou com alças), só o canto', async () => {
      await make({ width: '16', height: '16' });
      place(false);
      expect(corner().classList).not.toContain('so-canto');
      place(true);
      expect(corner().classList).toContain('so-canto');
      place(false);
      studio()['selectAll']?.();
      studio()['pickTool']('selecao');
      fixture.detectChanges();
      expect(corner().classList).toContain('so-canto');
    });

    it('o outro botão segue para a mesa, e o da prévia não pinta embaixo', async () => {
      await make({ width: '16', height: '16' });
      place(true);
      const downs: number[] = [];
      host.querySelector('.mesa')!.addEventListener('pointerdown', (e) => downs.push((e as PointerEvent).button));
      pointer('pointerdown', 10, 10, 0);
      pointer('pointerup', 10, 10, 0);
      pointer('pointerdown', 10, 10, 1);
      expect(downs).toEqual([1]);
    });

    it('a prévia nunca passa da mesa; pelo teclado, as setas mudam um passo que se vê', async () => {
      await make({ width: '16', height: '32' });
      place(false);
      pointer('pointerdown', 500, 200);
      pointer('pointermove', -4000, 4000);
      pointer('pointerup', -4000, 4000);
      const h = parseFloat(host.querySelector<HTMLElement>('.previa .previa-arte')!.style.height);
      expect(h).toBeLessThanOrEqual(800 - 28 - 12);
      expect(h % 32).toBe(0);
      corner().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
      fixture.detectChanges();
      expect(parseFloat(host.querySelector<HTMLElement>('.previa .previa-arte')!.style.height)).toBe(h - 32);
      expect(readStudioView().previaTam).toBe(h - 32);
      corner().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
      fixture.detectChanges();
      expect(readStudioView().previaTam).toBe(h);
    });

    it('no celular, a prévia não tem o que puxar', async () => {
      await make({ width: '16', height: '16' });
      (studio() as unknown as { wide: { set: (v: boolean) => void } }).wide.set(false);
      fixture.detectChanges();
      expect(corner()).toBeNull();
    });

    it('as réguas saem pelo Exibir, e a mesa vai até a beirada; voltam como estavam', async () => {
      await make(art);
      expect(host.querySelectorAll('.regua').length).toBe(2);
      const exibir = () => (studio()['barMenus']() as { id: string; sections: Item[][] }[]).find((m) => m.id === 'exibir')!.sections.flat();
      exibir().find((i) => i.id === 'reguas')!.run();
      fixture.detectChanges();
      expect(host.querySelectorAll('.regua').length).toBe(0);
      expect(host.querySelector('.mesa.sem-reguas')).toBeTruthy();
      expect(readStudioView().reguas).toBeFalse();
      exibir().find((i) => i.id === 'reguas')!.run();
      fixture.detectChanges();
      expect(host.querySelectorAll('.regua').length).toBe(2);
    });

    it('o Caber na tela deixa 28 pontos de folga no computador (o bastante para as réguas)', async () => {
      await make({ width: '32', height: '32' });
      const st = studio() as unknown as { view: { set: (v: { w: number; h: number }) => void }; zoom: () => number; fit: () => void };
      // 32 pontos a 1200% = 384, + 2 × 28 = 440: cabe numa mesa de 450 com a folga de 28 (com a de 48, 480, não)
      st.view.set({ w: 450, h: 450 });
      st.fit();
      expect(st.zoom()).toBe(12);
    });
  });

  describe('o ateliê abre como ficou (30/nov)', () => {
    const art = { width: '16', height: '16', palette: 'completa', groups: 'grupos [Pele]34 [Verdes]56' };
    const again = async () => {
      close();
      await make(art);
    };
    const click = (q: string) => {
      const el = host.querySelector<HTMLElement>(q)!;
      el.click();
      fixture.detectChanges();
    };
    const key = (k: string, o: KeyboardEventInit = {}) => {
      host.querySelector('dialog')!.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o }));
      fixture.detectChanges();
    };

    it('a grade e os fios, pelo Exibir ou pelo atalho', async () => {
      await make(art);
      const exibir = (id: string) => (studio()['barMenus']() as { id: string; sections: Item[][] }[]).find((m) => m.id === 'exibir')!.sections.flat().find((i) => i.id === id)!;
      exibir('grade').run();
      exibir('fios').run();
      await again();
      expect(exibir('grade').on).toBeFalse();
      expect(exibir('fios').on).toBeFalse();
      expect(host.querySelector('.fios')).toBeNull();
      exibir('fios').run();
      fixture.detectChanges();
      expect(host.querySelector('.fios')).toBeTruthy();
    });

    it('as opções das ferramentas: o pincel, o jeito, o pontilhado, o pixel perfeito, a mancha, a cheia e a simetria', async () => {
      await make(art);
      click('button[aria-label="Pincel maior"]');
      click('button[aria-label="Redondo"]');
      click('.interruptor');
      click('.sim[title="Simetria: ' + (studio()['SYMMETRIES'] as unknown as { label: string }[])[1].label + '"]');
      studio()['pickTool']('balde');
      fixture.detectChanges();
      click('.interruptor');
      studio()['pickTool']('retangulo');
      fixture.detectChanges();
      click('.interruptor');
      await again();
      expect(studio()['brush']()).toBe(2);
      expect(studio()['shape']()).toBe('redondo');
      expect(studio()['perfect']()).toBeTrue();
      expect(studio()['contiguous']()).toBeFalse();
      expect(studio()['filled']()).toBeTrue();
      expect(studio()['symmetry']()).toBe('lado');
      // a ferramenta e a cor são do desenho da hora: começam no lápis
      expect(studio()['tool']()).toBe('lapis');
      click('.tecla[aria-label="Par"]');
      await again();
      expect(studio()['dither']()).toBe('par');
      key('+');
      expect(readStudioView().pincel).toBe(3);
    });

    it('o grupo novo, ou renomeado para um nome já lembrado, não nasce recolhido', async () => {
      await make(art);
      studio()['toggleFold'](0);
      studio()['dissolveGroup'](0);
      expect(readStudioView().grupos).toEqual([]);
      localStorage.setItem(STUDIO_VIEW_KEY, JSON.stringify({ grupos: [['Rosto', true]] }));
      await again();
      studio()['startGroupRename'](0);
      studio()['finishGroupRename'](0, 'Rosto');
      expect(readStudioView().grupos).toEqual([['Rosto', false]]);
    });

    it('o grupo de cores recolhido continua recolhido, com o nome novo também; agrupar pelo tom começa de novo', async () => {
      await make(art);
      const shut = () => [...(studio()['folded']() as Set<string>)];
      studio()['toggleFold'](0);
      await again();
      expect(shut()).toEqual(['Pele']);
      studio()['startGroupRename'](0);
      studio()['finishGroupRename'](0, 'Rosto');
      expect(readStudioView().grupos).toEqual([['Rosto', true]]);
      await again();
      expect(shut()).toEqual([]);
      studio()['toggleFold'](1);
      studio()['toggleFold'](1);
      await again();
      expect(shut()).toEqual([]);
      expect(readStudioView().grupos).toEqual([['Rosto', true], ['Verdes', false]]);
      studio()['groupByHue']();
      const name = (studio()['groups']() as { name: string }[])[0].name;
      studio()['toggleFold'](0);
      expect(readStudioView().grupos).toContain([name, true]);
      studio()['groupByHue']();
      expect(readStudioView().grupos.some((g) => g[0] === name)).toBeFalse();
    });
  });
});
