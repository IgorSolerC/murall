import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { altoAVista } from './alto-a-vista';
import type { Bonus, Kind, PickedGame } from '../core/review';
import type { AccessSummary } from '../core/access';
import type { TagEntry } from '../core/note-labels';
import { lookKey } from '../core/category-looks';
import { MONTHS_LONG } from '../core/dates';
import { NOTES } from '../core/kinds';
import { ICON, IconModule } from './icons';
import { NgTemplateOutlet } from '@angular/common';
import { MusicFields } from './music-fields';
import { GroupPicker } from './group-picker';
import { FolderPicker } from './folder-picker';
import { TagPicker } from './tag-picker';
import { CoverPicker } from './cover-picker';
import { StatusPicker } from './status-picker';
import { DifficultyPicker } from './difficulty';
import type { NotaRascunho } from './nota-rascunho';
import type { AnaliseRascunho } from './analise-rascunho';

/** As partes que se abrem de uma etiqueta da ficha e escrevem no rascunho dela. */
export type ParteId = 'grupo' | 'assunto' | 'tags' | 'data' | 'capa' | 'quem' | 'status' | 'horas' | 'dificuldade' | 'artista' | 'vinil';

/**
 * O miolo de uma parte da ficha (o Grupo, a Pasta, as Tags, a Data, a Capa ou Quem vê), lendo e escrevendo no
 * `NotaRascunho` de quem usa. Quem usa decide a etiqueta que a abre e o papel em volta (o editor, a fileira de papel
 * com o Pronto; a leitura que escreve no lugar, a linha da cabeça): o miolo é um só (PLANO-EDITAR-NA-LEITURA.md, R2).
 */
@Component({
  selector: 'app-parte-da-nota',
  imports: [IconModule, NgTemplateOutlet, GroupPicker, FolderPicker, TagPicker, CoverPicker, StatusPicker, DifficultyPicker, MusicFields],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './parte-da-nota.html',
  styleUrl: './parte-da-nota.scss',
})
export class ParteDaNota {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly r = input.required<NotaRascunho>();
  /** A parte da análise do rascunho (o Status, as Horas, a Dificuldade: PLANO-TELA-UNICA-EM-TUDO.md, D3), ou null na anotação. */
  readonly analise = input<AnaliseRascunho | null>(null);
  /** A música (R9): os artistas do mural, as sugestões; e quantas vezes a escrita começou (os campos recomeçam). */
  readonly artistas = input<readonly string[]>([]);
  readonly sessao = input(0);
  /** A obra acabou de ser escolhida na busca (o catálogo traz o artista e o trecho). */
  readonly obraNova = input(false);
  /** Os campos da música, quando a parte deles está aberta, dizem se o link escrito não toca (o que impede salvar). */
  readonly problemaDaMusica = signal(false);
  /** O mesmo, para quem usa: a parte sai quando fecha, e o link que não toca não pode sumir calado com ela. */
  readonly problemaMusica = output<boolean>();
  readonly parte = input.required<ParteId>();
  /** O sufixo dos ids (o editor ao lado tem o seu): os campos se acham por eles, de fora também. */
  readonly sx = input('');
  /** O nome da data ("Data"; na resenha, "Terminei em"…). */
  readonly rotuloData = input('Data');
  /** Já tentou salvar: a data errada fica vermelha. */
  readonly tentou = input(false);
  /** O grupo compartilhado que prende o Grupo desta anotação, ou null. */
  readonly grupoPreso = input<string | null>(null);
  /** A cartela de grupos e as tags à mão (as do mesmo lugar). */
  readonly grupos = input<readonly Bonus[]>([]);
  readonly tagsAMao = input<readonly TagEntry[]>([]);
  /** A capa: o item (na anotação, ela mesma) e o tipo. */
  readonly jogo = input<PickedGame | null>(null);
  readonly kind = input<Kind>(NOTES);
  /** Quem vê a compartilhada (o resumo de core/access.ts), se só o dono e os gestores mudam, e se há a setinha do Feed. */
  readonly resumo = input<AccessSummary | null>(null);
  readonly travada = input(false);
  readonly comFeed = input(false);

  /** O grupo mudou (o editor acerta o lugar no quadro do grupo novo). */
  readonly grupoMudou = output<void>();
  /** Escolheu (o grupo, a pasta): a parte pode fechar. */
  readonly pronto = output<void>();
  readonly capa = output<PickedGame>();
  /** "Mudar em Compartilhar", na compartilhada. */
  readonly compartilhar = output<void>();

  private readonly groupPicker = viewChild<GroupPicker>('grupo');
  private readonly folderPicker = viewChild<FolderPicker>('assunto');
  private readonly tagPicker = viewChild<TagPicker>('tags');

  protected readonly months = MONTHS_LONG;
  protected readonly visibilities = [
    { value: 'publica', label: 'Público', icon: ICON.pessoas },
    { value: 'privada', label: 'Privado', icon: ICON.privada },
  ] as const;
  protected readonly PrivateIcon = ICON.privada;
  protected readonly EveryoneIcon = ICON.publica;
  protected readonly SharedIcon = ICON.pessoas;

  /** O grupo da anotação (a chave das pastas) e quantas anotações cada pasta dele tem. */
  protected readonly grupoChave = computed(() => lookKey(this.r().noteCategory() ?? ''));
  protected readonly contas = computed(() => this.r().folders.countsIn(this.r().noteCategory()));

  /** O status ou a dificuldade tocada com o mouse ou o dedo já é a resposta: a parte fecha (no teclado, as setas passeiam). */
  protected escolheu(e: MouseEvent): void {
    if (e.detail > 0 && (e.target as Element).closest('label')) this.pronto.emit();
  }

  /** O foco no primeiro campo da parte (ao abrir). */
  focar(): void {
    const p = this.parte();
    if (p === 'grupo' && this.groupPicker()) this.groupPicker()!.focus();
    else if (p === 'assunto' && this.folderPicker()) this.folderPicker()!.focus();
    else if (p === 'tags' && this.tagPicker()) this.tagPicker()!.focus();
    else (this.host.nativeElement.querySelector<HTMLElement>(':is(input:checked, input:not([type=radio]), select, button)') ?? this.host.nativeElement.querySelector<HTMLElement>('input'))?.focus();
    altoAVista(this.host.nativeElement.closest<HTMLElement>('.parte-solta'));
  }

  /** A busca das tags volta vazia (outra anotação). */
  reiniciar(): void {
    this.tagPicker()?.reset();
  }

  /** O grupo escolhido: mudou de grupo, sai da pasta (PLANO-PASTAS.md, P2). */
  protected pickGroup(category: string | null): void {
    const r = this.r();
    if (lookKey(r.noteCategory() ?? '') !== lookKey(category ?? '')) r.noteFolder.set(null);
    r.noteCategory.set(category);
    this.grupoMudou.emit();
    this.pronto.emit();
  }

  /** A pasta escolhida (o id; null: solta na raiz do grupo). */
  protected pickFolder(id: string | null): void {
    this.r().noteFolder.set(id);
    this.pronto.emit();
  }

  /** "Criar 'Scripts' em Programação": a pasta nasce agora, já escolhida. */
  protected createFolder(e: { parent: string | null; name: string }): void {
    const made = this.r().folders.create(this.r().noteCategory(), e.parent, e.name);
    if (made) this.pickFolder(made.id);
  }

  protected setToday(): void {
    this.r().setDateParts(this.r().today());
  }

  protected clearDate(): void {
    this.r().setDateParts(null);
    this.host.nativeElement.querySelector<HTMLElement>(`#editor-data${this.sx()}`)?.focus();
  }

  /** Só algarismos nos campos de dia e ano; o dia completo passa a vez para o mês. */
  protected typeDate(el: HTMLInputElement, part: 'day' | 'year'): void {
    const v = el.value.replace(/\D/g, '').slice(0, part === 'day' ? 2 : 4);
    if (el.value !== v) el.value = v;
    (part === 'day' ? this.r().dateDay : this.r().dateYear).set(v);
    if (part === 'day' && (v.length === 2 || Number(v) > 3)) this.host.nativeElement.querySelector<HTMLElement>(`#editor-data-mes${this.sx()}`)?.focus();
  }
}

