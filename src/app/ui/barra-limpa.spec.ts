import { CUSTOM_ELEMENTS_SCHEMA, Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FilterTags } from './filter-sheet';
import { FolderPath } from './folder-path';
import { SearchStrip } from './search-strip';
import { SectionSwitch } from './section-switch';
import { Router, provideRouter } from '@angular/router';
import { pick, pickButton, pickLabels } from '../testing/pick';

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
          <div class="pasta-grupo"><button type="button" class="tinta hoje" aria-current="date" aria-disabled="true">Hoje</button></div>
          <div class="pasta-grupo"><button type="button" class="tinta principal">Estudar</button></div>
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

/** A barra em três larguras (PLANO-HEADER.md, H6): as seções, uma ferramenta com o nome e o Ordenar. */
@Component({
  selector: 'app-larguras-teste',
  imports: [SectionSwitch],
  // (o lucide-icon vazio: a regra só quer o elemento ao lado do nome)
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <div class="pasta">
      <div class="pasta-linha">
        <app-section-switch />
        <div class="pasta-controles">
          <div class="pasta-grupo">
            <button type="button" class="tinta filtrar"><lucide-icon aria-hidden="true"></lucide-icon><span>Filtrar</span><span class="tinta-n">2</span></button>
            <button type="button" class="tinta treinar"><span class="novo-dentro"><lucide-icon aria-hidden="true"></lucide-icon><span class="tinta-nome">Treinar</span></span></button>
            <button type="button" class="tinta campo"><span class="campo-pre">Ordenar</span><span class="campo-val">Data</span></button>
          </div>
          <div class="pasta-grupo">
            <button type="button" class="tinta principal"><lucide-icon aria-hidden="true"></lucide-icon>Estudar tudo</button>
          </div>
        </div>
      </div>
    </div>
  `,
})
class LargurasTeste {}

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
      .some((r) => r.cssText.includes("[aria-pressed=\"true\"]:hover:not(:disabled)") && r.cssText.includes('14%'));
    expect(regra).toBeTrue();
    expect(fundo).not.toBe('rgba(0, 0, 0, 0)');
  });

  it('o principal e o ligado são objetos diferentes (a crítica de 08/dez, 16:38): o fio em volta contra o tique embaixo', () => {
    const ligado = host.querySelector<HTMLElement>('.ligado')!;
    const principal = host.querySelector<HTMLElement>('.principal')!;
    // o ligado: o tique de 3px embaixo, sem o fio
    const tique = getComputedStyle(ligado, '::after');
    expect(tique.content).not.toBe('none');
    expect(tique.height).toBe('3px');
    expect(getComputedStyle(ligado).boxShadow).toBe('none');
    // o principal: a tinta inteira, o fio de tinta em volta, sem o tique
    expect(getComputedStyle(principal).opacity).toBe('1');
    expect(getComputedStyle(principal).boxShadow).toContain('inset');
    expect(getComputedStyle(principal, '::after').content).toBe('none');
    // e o fundo deles não é o mesmo
    expect(getComputedStyle(principal).backgroundColor).not.toBe(getComputedStyle(ligado).backgroundColor);
    // o principal fica na ponta da barra
    const controles = [...host.querySelectorAll('.pasta-controles .tinta')];
    expect(controles.at(-1)).toBe(principal);
  });

  it('o que leva aonde já se está (o Hoje no período de hoje) fica quieto e apagado, sem fundo nem tique', () => {
    const hoje = getComputedStyle(host.querySelector('.hoje')!);
    expect(hoje.opacity).toBe('0.4');
    expect(hoje.backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(host.querySelector('.hoje')!, '::after').content).toBe('none');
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

describe('a barra mede a si mesma (PLANO-HEADER.md, H6; PLANO-TOPO.md, T5)', () => {
  let host: HTMLElement;
  const escondido = (sel: string) => host.querySelector<HTMLElement>(sel)!.getBoundingClientRect().width <= 1;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideRouter([{ path: '**', children: [] }])] });
    // as seções das anotações aparecem pelo endereço
    await TestBed.inject(Router).navigateByUrl('/anotacoes');
    const f = TestBed.createComponent(LargurasTeste);
    host = f.nativeElement;
    document.body.appendChild(host);
    await f.whenStable();
  });

  afterEach(() => host.remove());

  async function largura(px: number): Promise<void> {
    host.querySelector<HTMLElement>('.pasta')!.style.width = `${px}px`;
    await new Promise((r) => requestAnimationFrame(r));
  }

  it('larga: as ferramentas com o nome, e o "Ordenar" antes do valor', async () => {
    await largura(1200);
    expect(escondido('.filtrar > span:not(.tinta-n)')).toBeFalse();
    expect(escondido('.treinar .tinta-nome')).toBeFalse();
    expect(escondido('.campo-pre')).toBeFalse();
  });

  it('média: só os desenhos (o nome escondido, mas lido), a conta e o valor do Ordenar ficam; as seções com o nome', async () => {
    await largura(1000);
    expect(escondido('.filtrar > span:not(.tinta-n)')).toBeTrue();
    expect(host.querySelector('.filtrar')!.textContent).toContain('Filtrar');
    expect(escondido('.filtrar .tinta-n')).toBeFalse();
    expect(escondido('.treinar .tinta-nome')).toBeTrue();
    expect(escondido('.campo-pre')).toBeTrue();
    expect(escondido('.campo-val')).toBeFalse();
    // o principal guarda o nome em toda largura
    expect(host.querySelector<HTMLElement>('.principal')!.getBoundingClientRect().width).toBeGreaterThan(80);
    const nomes = [...host.querySelectorAll<HTMLElement>('.secao-nome')];
    expect(nomes.length).toBe(3);
    expect(nomes.every((n) => n.getBoundingClientRect().width > 1)).toBeTrue();
  });

  it('estreita: as seções continuam com o nome (PLANO-TOPO.md, T5: "como no PC também")', async () => {
    await largura(800);
    await new Promise((r) => requestAnimationFrame(r));
    const nomes = [...host.querySelectorAll<HTMLElement>('.secao-nome')];
    expect(nomes.length).toBe(3);
    expect(nomes.every((n) => n.getBoundingClientRect().width > 1)).toBeTrue();
    expect(host.querySelector('app-section-switch app-pick-menu')).toBeNull();
    expect(host.querySelector<HTMLElement>('.principal')!.getBoundingClientRect().width).toBeGreaterThan(80);
  });

  it('se os três nomes não cabem, vira o escolher: o nome da tela aberta, que abre o menu com o tique', async () => {
    const quadro = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    await largura(200);
    await quadro();
    const sw = host.querySelector<HTMLElement>('app-section-switch')!;
    const botao = pickButton(sw, 'Seções das anotações');
    expect(botao).withContext('o escolher no lugar do seletor de três').not.toBeNull();
    expect(botao!.textContent!.trim()).toBe('Mural');
    expect(botao!.querySelector('.campo-pre')).withContext('sem nome antes do valor').toBeNull();
    // o seletor de três fica como a régua: fora da vista, do teclado e do leitor de tela
    const seg = sw.querySelector<HTMLElement>('.seg')!;
    expect(getComputedStyle(seg).visibility).toBe('hidden');
    expect(seg.inert).toBeTrue();
    expect(seg.getAttribute('aria-hidden')).toBe('true');
    expect(await pickLabels(sw, 'Seções das anotações', quadro)).toEqual(['Mural', 'Kanban', 'Flashcards']);
    await pick(sw, 'Seções das anotações', '/anotacoes/kanban', quadro);
    expect(TestBed.inject(Router).url).toBe('/anotacoes/kanban');

    // cabendo de novo, volta o seletor de três
    await largura(800);
    await quadro();
    expect(sw.querySelector('app-pick-menu')).toBeNull();
    expect(getComputedStyle(seg).visibility).toBe('visible');
    expect(seg.inert).toBeFalse();
  });
});
