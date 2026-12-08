import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FilterTags } from './filter-sheet';
import { FolderPath } from './folder-path';
import { SearchStrip } from './search-strip';

/**
 * A barra das páginas (a `.pasta` de styles.scss) desde 08/dez/2026 (PLANO-HEADER.md, H1 e H2): a janela da leitura
 * maximizada, com a busca lisa e os controles na voz do pé; o ligado no fundo de tinta, nunca o marca-texto amarelo.
 */
@Component({
  selector: 'app-barra-teste',
  imports: [FilterTags, FolderPath, SearchStrip],
  template: `
    <div class="pasta">
      <app-folder-path group="Japones" [path]="caminho" />
      <div class="pasta-linha">
        <app-search-strip class="pasta-busca" inputId="busca-teste" [glued]="true" label="Procurar" placeholder="Procurar…" />
        <div class="pasta-controles">
          <div class="pasta-grupo">
            <button type="button" class="tinta so-icone desligado" aria-pressed="false">A</button>
            <button type="button" class="tinta so-icone ligado" aria-pressed="true">B</button>
          </div>
          <div class="pasta-grupo"><button type="button" class="tinta marcar">Marcar</button></div>
        </div>
      </div>
      <div class="pasta-linha pasta-baixo">
        <div class="pasta-filtros"><app-filter-tags class="atalhos" [tags]="ligados" /></div>
        <div class="pasta-estado"><p class="achados"><span>Mostrando 3 de 4</span><button type="button" class="tinta-link">Limpar</button></p></div>
      </div>
    </div>
  `,
})
class BarraTeste {
  readonly ligados = [{ key: 'tag', value: 'app', label: '#app' }];
  readonly caminho = [{ id: 'pf', group: 'japones', name: 'Frases', parent: null }] as never[];
}

/** O aviso do topo (o app.scss desenha o de backup e os do site com este mixin). */
@Component({
  selector: 'app-aviso-teste',
  template: `<aside class="aviso"><p>Você ainda não baixou nenhum backup.</p><button type="button">Baixar backup</button></aside>`,
  styles: `
    @use 'mao-limpa' as limpa;
    .aviso {
      @include limpa.aviso;
    }
  `,
})
class AvisoTeste {}

describe('o aviso do topo: a janela lisa, não o bilhete serrilhado (PLANO-HEADER.md, 3b)', () => {
  it('cantos de 14px, sem máscara nem giro, o texto na letra comum', async () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const f = TestBed.createComponent(AvisoTeste);
    document.body.appendChild(f.nativeElement);
    await f.whenStable();
    const aviso = getComputedStyle(f.nativeElement.querySelector('.aviso'));
    expect(aviso.borderTopLeftRadius).toBe('14px');
    expect(aviso.maskImage).toBe('none');
    expect(aviso.rotate).toMatch(/^(none|0deg)$/);
    expect(aviso.backgroundColor).toBe('rgb(247, 244, 236)');
    expect(getComputedStyle(f.nativeElement.querySelector('.aviso p')).fontFamily).toMatch(/^"?Barlow"?,/);
    f.nativeElement.remove();
  });
});

describe('a barra das páginas: a janela da leitura (PLANO-HEADER.md)', () => {
  let host: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const f = TestBed.createComponent(BarraTeste);
    host = f.nativeElement;
    document.body.appendChild(host);
    await f.whenStable();
  });

  afterEach(() => host.remove());

  it('é a janela creme lisa: cantos de 14px, sem grão, sem picote entre os grupos', () => {
    const pasta = getComputedStyle(host.querySelector('.pasta')!);
    expect(pasta.borderTopLeftRadius).toBe('14px');
    expect(pasta.backgroundImage).toBe('none');
    expect(pasta.backgroundColor).toBe('rgb(247, 244, 236)');
    const segundo = getComputedStyle(host.querySelectorAll('.pasta-grupo')[1]);
    expect(segundo.borderLeftStyle).toBe('none');
  });

  it('o ligado ganha o fundo de tinta e a tinta cheia; nada de marca-texto amarelo', () => {
    const ligado = host.querySelector<HTMLElement>('.ligado')!;
    const desligado = host.querySelector<HTMLElement>('.desligado')!;
    expect(getComputedStyle(ligado).backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(ligado).opacity).toBe('1');
    expect(getComputedStyle(desligado).opacity).toBe('0.72');
    // o traço amarelo antigo morava no ::before
    expect(getComputedStyle(ligado, '::before').content).toBe('none');
  });

  it('o ligado continua ligado com o mouse em cima', () => {
    const ligado = host.querySelector<HTMLElement>('.ligado')!;
    const fundo = getComputedStyle(ligado).backgroundColor;
    // o mesmo seletor do hover, aplicado à mão (o Karma não passa o mouse)
    const regra = [...document.styleSheets]
      .flatMap((f) => { try { return [...f.cssRules]; } catch { return []; } })
      .some((r) => r.cssText.includes("[aria-pressed=\"true\"]:hover:not(:disabled)") && r.cssText.includes('13%'));
    expect(regra).toBeTrue();
    expect(fundo).not.toBe('rgba(0, 0, 0, 0)');
  });

  it('os botões falam a voz do pé da leitura', () => {
    const marcar = getComputedStyle(host.querySelector('.marcar')!);
    expect(marcar.fontFamily).toContain('Barlow Condensed');
    expect(marcar.fontWeight).toBe('700');
    expect(marcar.textTransform).toBe('uppercase');
    expect(marcar.borderTopLeftRadius).toBe('8px');
  });

  it('a busca é o campo liso: reto, cantos de 10px, sem sombra de papel', () => {
    const busca = getComputedStyle(host.querySelector('app-search-strip')!);
    expect(busca.borderTopLeftRadius).toBe('10px');
    expect(busca.rotate).toMatch(/^(none|0deg)$/);
    expect(busca.boxShadow).toBe('none');
  });

  it('o caminho da pasta: os pedaços em Barlow (nada de marcador) e um fio de 1px embaixo, nunca o tracejado', () => {
    const caminho = getComputedStyle(host.querySelector('app-folder-path')!);
    expect(caminho.borderBottomStyle).toBe('solid');
    expect(caminho.borderBottomWidth).toBe('1px');
    const [grupo, aqui] = [...host.querySelectorAll<HTMLElement>('app-folder-path .migalha')];
    expect(grupo.textContent!.trim()).toBe('Japones');
    expect(getComputedStyle(grupo).fontFamily).toMatch(/^"?Barlow"?,/);
    expect(getComputedStyle(grupo).fontWeight).toBe('600');
    expect(aqui.textContent!.trim()).toBe('Frases');
    expect(getComputedStyle(aqui).fontWeight).toBe('700');
    expect(getComputedStyle(aqui).color).toBe('rgb(21, 21, 21)');
  });

  it('os filtros ligados são pílulas lisas (o dono, 08/dez: "Os campos de filtro são muito feios"): retas, sem papel', () => {
    const tag = getComputedStyle(host.querySelector('app-filter-tags .tag')!);
    expect(tag.borderTopLeftRadius).toBe('999px');
    expect(tag.rotate).toMatch(/^(none|0deg)$/);
    expect(tag.boxShadow).toBe('none');
    expect(tag.fontFamily).toMatch(/^"?Barlow"?,/);
    expect(tag.textTransform).toBe('none');
    // o que achou fala na linha de baixo da leitura, não em maiúsculas de etiqueta
    const achados = getComputedStyle(host.querySelector('.achados')!);
    expect(achados.fontFamily).toMatch(/^"?Barlow"?,/);
    expect(achados.textTransform).toBe('none');
  });
});
