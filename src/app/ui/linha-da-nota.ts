import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { LucideIconData } from 'lucide-angular';
import { ICON, IconModule } from './icons';
import { formatReviewDate, isValidReviewDate } from '../core/review';
import type { ParteId } from './parte-da-nota';

/** Uma etiqueta da linha: o que a parte dela guarda, dito numa palavra. */
export interface EtiquetaDaNota {
  id: ParteId;
  /** O nome da parte ("Grupo"), para o leitor de tela e a parte aberta. */
  nome: string;
  icone: LucideIconData;
  /** O que se lê: o valor, ou, vazia e escrevendo, o verbo ("Pôr capa"). */
  valor: string;
  /** O que o leitor de tela diz depois do nome. */
  falado: string;
  /** Tem algo escolhido. Lendo, a vazia não aparece; escrevendo, ela fica apagada. */
  cheia: boolean;
  /** A cor do grupo (o quadradinho no lugar do desenho), ou nada. */
  cor?: string | null;
  errada?: boolean;
  /** A parte é desta linha, mas a etiqueta dela mora em outro lugar (na análise, a Dificuldade são as caveiras do
   *  julgamento): não se desenha na linha, e a parte abre embaixo de quem a chamou (`mostraSob`). */
  fora?: boolean;
}

/** O que a linha mostra, de onde vier (a anotação lida ou o rascunho que se escreve). */
export interface FonteDaLinha {
  escrevendo: boolean;
  grupo: string | null;
  corDoGrupo: string | null;
  pasta: string | null;
  /** O caminho da pasta, para o leitor de tela ("Viagens › Lisboa"). */
  caminhoDaPasta: string | null;
  tags: readonly string[];
  /** A data como está escrita (null: sem data) e se ela vale. */
  data: string | null;
  dataValida: boolean;
  hoje: string;
  /** Tem capa; null: a capa não entra (a leitura). */
  capa: boolean | null;
  /** Quem vê, numa palavra e na frase; null: não entra (quem não tem conta, ou a visita). */
  quem: { curto: string; falado: string; icone: LucideIconData } | null;
}

/** A data curta da etiqueta ("9 dez", "2 set 2025", "Sem data"). */
export function dataCurta(v: string | null, valida: boolean, hoje: string): string {
  if (v === null) return 'Sem data';
  if (!valida || !isValidReviewDate(v)) return 'Data?';
  // deste ano, sem o ano: a etiqueta fica curta
  return formatReviewDate(v, v.length === 10 && v.startsWith(hoje.slice(0, 4)));
}

/**
 * As etiquetas da linha da cabeça (D3 de PLANO-EDITAR-NA-LEITURA.md): Grupo, Pasta, Tags, Data e, escrevendo, Capa; Quem
 * vê por último (a linha o põe na ponta direita).
 */
export function etiquetasDaNota(f: FonteDaLinha): EtiquetaDaNota[] {
  const out: EtiquetaDaNota[] = [];
  out.push({
    id: 'grupo',
    nome: 'Grupo',
    icone: ICON.pasta,
    valor: f.grupo ?? 'Pôr num grupo',
    falado: f.grupo ?? 'sem grupo',
    cheia: !!f.grupo,
    cor: f.grupo ? f.corDoGrupo : null,
  });
  out.push({ id: 'assunto', nome: 'Pasta', icone: ICON.pastaDeNotas, valor: f.pasta ?? 'Pôr numa pasta', falado: f.caminhoDaPasta ?? f.pasta ?? 'sem pasta', cheia: !!f.pasta });
  out.push({ id: 'tags', nome: 'Tags', icone: ICON.etiquetas, valor: f.tags.length ? f.tags.join(', ') : 'Pôr tags', falado: f.tags.length ? f.tags.join(', ') : 'nenhuma', cheia: f.tags.length > 0 });
  const dia = dataCurta(f.data, f.dataValida, f.hoje);
  out.push({ id: 'data', nome: 'Data', icone: ICON.calendario, valor: dia, falado: dia, cheia: f.data !== null, errada: f.escrevendo && !f.dataValida });
  if (f.capa !== null) out.push({ id: 'capa', nome: 'Capa', icone: ICON.imagem, valor: f.capa ? 'Trocar capa' : 'Pôr capa', falado: f.capa ? 'com capa' : 'sem capa', cheia: f.capa });
  if (f.quem) out.push({ id: 'quem', nome: 'Quem vê', icone: f.quem.icone, valor: f.quem.curto, falado: f.quem.falado, cheia: true });
  return out;
}

/** O que a linha da análise mostra escrevendo (PLANO-TELA-UNICA-EM-TUDO.md, D3). */
export interface FonteDaAnalise {
  /** O status numa palavra ("Terminei"), ou null sem status. */
  status: string | null;
  /** O nome da data pelo status ("Concluído em"). */
  nomeDaData: string;
  data: string | null;
  dataValida: boolean;
  hoje: string;
  /** A quantidade do mural (as horas, as páginas): o nome, o que se lê, se tem e se vale; null: o mural não conta. */
  quantidade: { nome: string; valor: string; cheia: boolean; valida: boolean } | null;
  /** A dificuldade (o nome da parte e o que se lê); null: o mural não tem. */
  dificuldade: { nome: string; valor: string; cheia: boolean } | null;
  capa: boolean;
  quem: FonteDaLinha['quem'];
  /** Já tentou salvar: o que falta acende. */
  tentou: boolean;
  /** A música (D12): o artista (a aba dela no mural) e o que toca no vinil; null: não é música. */
  musica?: { artista: string | null; vinil: string; tocaAlgo: boolean; vinilErrado: boolean } | null;
}

/**
 * As etiquetas da linha da análise escrevendo (D3): Status, Data (com a palavra do status), a quantidade do mural e a
 * Capa, com Quem vê logo depois. A Dificuldade é a parte das caveiras do julgamento (PLANO-ANALISE-TELA.md, D3): está na
 * lista (o nome da parte aberta), mas não na linha. Lendo, a análise mostra as palavras de sempre (`.words`).
 */
export function etiquetasDaAnalise(f: FonteDaAnalise): EtiquetaDaNota[] {
  const out: EtiquetaDaNota[] = [];
  out.push({ id: 'status', nome: 'Como foi?', icone: ICON.bandeira, valor: f.status ?? 'Como foi?', falado: f.status ?? 'sem status', cheia: !!f.status, errada: f.tentou && !f.status });
  if (f.musica) {
    const m = f.musica;
    out.push({ id: 'artista', nome: 'Artista ou banda', icone: ICON.vocal, valor: m.artista ?? 'Artista', falado: m.artista ?? 'sem artista', cheia: !!m.artista });
    out.push({ id: 'vinil', nome: 'O que toca no vinil', icone: ICON.som, valor: m.vinil, falado: m.vinil, cheia: m.tocaAlgo, errada: m.vinilErrado });
  }
  const dia = dataCurta(f.data, f.dataValida, f.hoje);
  out.push({ id: 'data', nome: f.nomeDaData, icone: ICON.calendario, valor: dia, falado: dia, cheia: f.data !== null, errada: !f.dataValida });
  if (f.quantidade) {
    const q = f.quantidade;
    out.push({ id: 'horas', nome: q.nome, icone: ICON.relogio, valor: q.valor, falado: q.cheia ? q.valor : 'em branco', cheia: q.cheia, errada: !q.valida });
  }
  if (f.dificuldade) {
    const d = f.dificuldade;
    out.push({ id: 'dificuldade', nome: d.nome, icone: ICON.caveira, valor: d.valor, falado: d.valor, cheia: d.cheia, fora: true });
  }
  out.push({ id: 'capa', nome: 'Capa', icone: ICON.imagem, valor: f.capa ? 'Trocar capa' : 'Pôr capa', falado: f.capa ? 'com capa' : 'sem capa', cheia: f.capa });
  if (f.quem) out.push({ id: 'quem', nome: 'Quem vê', icone: f.quem.icone, valor: f.quem.curto, falado: f.quem.falado, cheia: true });
  return out;
}

/**
 * A linha das etiquetas da cabeça da anotação (D3 de PLANO-EDITAR-NA-LEITURA.md, a V1 com a E3 aprovadas pelo dono em
 * 09/dez): presa à coluna do texto, a mesma lendo e escrevendo, sem caixa nenhuma, com Quem vê sozinho na ponta direita
 * e um fio fechando a fatia. Lendo, quieta (o ícone e o valor; as vazias não aparecem). Escrevendo, cada uma abre a sua
 * parte (`ParteDaNota`, que quem usa projeta aqui dentro) num papel solto por cima do texto, sem empurrar nada. Quando
 * não cabe, a linha rola de lado.
 */
@Component({
  selector: 'app-linha-da-nota',
  imports: [IconModule, NgTemplateOutlet],
  templateUrl: './linha-da-nota.html',
  styleUrl: './linha-da-nota.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LinhaDaNota {
  readonly etiquetas = input.required<readonly EtiquetaDaNota[]>();
  readonly escrevendo = input(false);
  /** A parte aberta (escrevendo), ou null. */
  readonly aberta = input<ParteId | null>(null);
  /** O sufixo dos ids (duas leituras lado a lado). */
  readonly sx = input('');
  /** Abre (ou fecha, se já aberta) a parte de uma etiqueta. */
  readonly alterna = output<ParteId>();
  /** O Pronto da parte aberta. */
  readonly fecha = output<void>();

  protected readonly SetaIcon = ICON.abrir;
  protected readonly esquerda = computed(() => this.etiquetas().filter((e) => e.id !== 'quem' && !e.fora && (this.escrevendo() || e.cheia)));
  protected readonly quem = computed(() => this.etiquetas().find((e) => e.id === 'quem') ?? null);
  protected readonly nomeDaAberta = computed(() => this.etiquetas().find((e) => e.id === this.aberta())?.nome ?? '');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly linha = viewChild.required<ElementRef<HTMLElement>>('linha');
  /** A linha não cabe: rola de lado, e a borda direita se apaga. */
  protected readonly rola = signal(false);
  /** Onde a parte aberta começa: embaixo da etiqueta dela (a linha a segura dentro da largura). */
  protected readonly x = signal(0);
  /** O alto da parte aberta, quando ela abre embaixo de quem a chamou fora da linha (`mostraSob`); null: embaixo da linha. */
  protected readonly y = signal<number | null>(null);

  /** Quem abriu a parte de fora da linha (`mostraSob`): a parte se acerta embaixo dele quando a cabeça muda de forma. */
  private sob: HTMLElement | null = null;
  private readonly ro = new ResizeObserver(() => this.mede());

  constructor() {
    const ro = this.ro;
    // (lendo e escrevendo as etiquetas são outras: a cada troca, as novas entram na medida, e a linha se mede de novo)
    const injector = inject(Injector);
    effect(() => {
      this.etiquetas();
      this.escrevendo();
      afterNextRender(
        () => {
          ro.disconnect();
          const l = this.linha().nativeElement;
          ro.observe(l);
          for (const c of l.querySelectorAll('.etq')) ro.observe(c);
          if (this.sob) ro.observe(this.sob);
          this.mede();
        },
        { injector },
      );
    });
    inject(DestroyRef).onDestroy(() => ro.disconnect());
  }

  private mede(): void {
    const l = this.linha().nativeElement;
    this.rola.set(l.scrollWidth > l.clientWidth + 1);
    if (this.sob?.isConnected) this.poeSob(this.sob);
  }

  protected clica(e: EtiquetaDaNota, botao: HTMLElement): void {
    const host = this.host.nativeElement.getBoundingClientRect();
    this.x.set(Math.max(0, botao.getBoundingClientRect().left - host.left));
    this.soltaSob();
    this.alterna.emit(e.id);
  }

  /** O foco de volta na etiqueta da parte (o Pronto, o Esc). false: a etiqueta não está na linha (`fora`). */
  focaEtiqueta(id: ParteId): boolean {
    const b = this.host.nativeElement.querySelector<HTMLElement>(`.etq[data-parte="${id}"]`);
    b?.focus();
    return !!b;
  }

  /** A parte abre embaixo de quem a chamou fora da linha (as caveiras do julgamento), na mesma coluna. */
  mostraSob(quem: HTMLElement): void {
    if (this.sob !== quem) {
      if (this.sob) this.ro.unobserve(this.sob);
      this.sob = quem;
      this.ro.observe(quem);
    }
    this.poeSob(quem);
  }

  private poeSob(quem: HTMLElement): void {
    const host = this.host.nativeElement.getBoundingClientRect();
    const r = quem.getBoundingClientRect();
    this.x.set(Math.max(0, r.left - host.left));
    this.y.set(Math.round(r.bottom - host.top + 4));
  }

  /** A etiqueta de uma parte aparece na linha (rolando até ela, se preciso). false: ela não está na linha (`fora`). */
  mostra(id: ParteId): boolean {
    const b = this.host.nativeElement.querySelector<HTMLElement>(`.etq[data-parte="${id}"]`);
    if (!b) return false;
    b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const host = this.host.nativeElement.getBoundingClientRect();
    this.x.set(Math.max(0, b.getBoundingClientRect().left - host.left));
    this.soltaSob();
    return true;
  }

  private soltaSob(): void {
    if (this.sob) this.ro.unobserve(this.sob);
    this.sob = null;
    this.y.set(null);
  }
}
