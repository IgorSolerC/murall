import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { ConflictQueue } from '../core/conflict-queue';
import { ICON, IconModule } from './icons';
import { filter, map } from 'rxjs';
import { addTargetOf, areaOf, listOf, pathOf, reviewPath } from '../core/areas';
import { CalendarStore } from '../core/calendar-store';
import { Desk } from '../core/desk';
import { Follow } from '../core/follow';
import { Mural } from '../core/mural';
import { ProfileStore } from '../core/profile-store';
import { Settings } from '../core/settings';
import { SpendingStore } from '../core/spending-store';
import { PixelGallery } from '../core/pixel-gallery-store';
import type { LucideIconData } from 'lucide-angular';
import { BOTTONS, DESENHOS, PARTES_DO_SITE } from '../../../shared/topo-do-murall';

/*
 * As partes do site, os botões de você e os desenhos deles moram em `shared/topo-do-murall.ts`, e o desenho do
 * topo em `shared/topo/_topo-do-murall.scss`: o topo do cofre de senhas usa os mesmos, e os dois nunca
 * se desencontram.
 */

/**
 * O topo do site, igual em todas as páginas: a linha na parede (PLANO-TOPO.md, a versão 4 do laboratório). Numa
 * linha só, sobre um fio de giz de ponta a ponta:
 * - o nome, "Mur" a pincel e o recorte ALL, que leva à última parede aberta: o único gesto à mão do topo;
 * - as partes do site (Anotações, Análises, Outros) na voz dos controles; a aberta com o fio da cor dela (a mesma do
 *   nome da página, ui/page-title.ts). O mural de resenhas e as seções de cada parte ficam na linha do nome e na barra
 *   da própria página (ui/area-bar.ts), nunca aqui;
 * - você: a sua foto, Amigos e Ajustes, botões quietos só com o desenho (o nome na dica e no leitor de tela);
 * - o botão de adicionar da página, o bloco de giz, um só para todas.
 *
 * A disposição segue a largura do próprio topo (container queries), não a da janela: assim o teste mede
 * o topo em qualquer largura sem abrir janelas (ver site-header.spec.ts).
 */
@Component({
  selector: 'app-site-header',
  imports: [IconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './site-header.html',
  styleUrl: './site-header.scss',
})
export class SiteHeader {
  protected readonly mural = inject(Mural);
  protected readonly desk = inject(Desk);
  private readonly calendar = inject(CalendarStore);
  private readonly spending = inject(SpendingStore);
  private readonly pixel = inject(PixelGallery);
  protected readonly profiles = inject(ProfileStore);
  private readonly follow = inject(Follow);
  private readonly settings = inject(Settings);
  private readonly router = inject(Router);
  private readonly conflictQueue = inject(ConflictQueue);

  protected readonly PlusIcon = ICON.adicionar;
  protected readonly GearIcon = DESENHOS.ajustes as unknown as LucideIconData;
  protected readonly FriendsIcon = DESENHOS.amigos as unknown as LucideIconData;
  /** Os bottons pelo id: o nome, a dica e o caminho de cada um. */
  protected readonly botton = Object.fromEntries(BOTTONS.map((b) => [b.id, b])) as Record<(typeof BOTTONS)[number]['id'], (typeof BOTTONS)[number]>;

  private readonly path = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => pathOf((e as NavigationEnd).urlAfterRedirects)),
    ),
    { initialValue: pathOf(this.router.url) },
  );

  /** Nas Anotações: o botão prega uma anotação, não uma resenha. */
  protected readonly notes = computed(() => areaOf(this.path()) === 'anotacoes');

  protected readonly sections = computed(() => {
    const open = areaOf(this.path());
    return PARTES_DO_SITE.map((s) => ({
      area: s.area,
      label: s.label,
      // as Análises abrem direto no último mural de resenhas (sem passar pelo redirecionamento)
      path: s.area === 'analises' ? reviewPath(this.mural.reviewKind()) : '/' + s.area,
      on: s.area === open,
      cor: `var(--stock-${s.cor})`,
      icon: DESENHOS[s.area] as unknown as LucideIconData,
    }));
  });

  /** O que o botão cria aqui (core/areas.ts, `addTargetOf`); null: a página não tem o que criar pelo topo, e ele some. */
  protected readonly addTarget = computed(() => addTargetOf(this.path()));

  /**
   * O nome do botão: "Nova resenha", "Nova anotação", no Calendário "Novo lembrete", nos Gastos "Novo gasto" e nas
   * Pixel arts "Nova pixel art".
   */
  protected readonly addLabel = computed(() => {
    switch (this.addTarget()) {
      case 'lembrete':
        return { verb: 'Novo', noun: 'lembrete' };
      case 'gasto':
        return { verb: 'Novo', noun: 'gasto' };
      case 'pixel':
        return { verb: 'Nova', noun: 'pixel art' };
      default:
        return { verb: 'Nova', noun: this.notes() ? 'anotação' : 'resenha' };
    }
  });

  /**
   * O botão de adicionar desta página: o verbo, o objeto (que some quando falta largura) e o nome inteiro para o leitor
   * de tela. No Pra depois e na Wishlist ele põe na lista; null, ele some.
   */
  protected readonly addButton = computed<{ verb: string; noun: string; say: string } | null>(() => {
    const list = this.onList();
    const one = this.mural.profile().singular;
    if (list === 'fila') return { verb: 'Guardar', noun: one, say: `Guardar ${one} pra depois` };
    if (list === 'wishlist') return { verb: 'Adicionar', noun: one, say: `Adicionar ${one} à wishlist` };
    if (!this.addTarget()) return null;
    const a = this.addLabel();
    return { verb: a.verb, noun: a.noun, say: `${a.verb} ${a.noun}` };
  });

  protected add(): void {
    const list = this.onList();
    if (list === 'fila') return this.desk.newDraft();
    if (list === 'wishlist') return this.desk.newWish();
    const t = this.addTarget();
    if (t === 'lembrete') this.calendar.ask();
    else if (t === 'gasto') this.spending.ask();
    else if (t === 'pixel') this.pixel.ask();
    else if (t === 'mural') this.desk.newReview();
  }

  /** No Pra depois ou na Wishlist: lá o botão adiciona à lista, não ao mural. */
  protected readonly onList = computed(() => listOf(this.path()));

  /** Amigos só existe com a nuvem e a conta. */
  protected readonly friends = computed(() => this.follow.available());
  /** A bolinha do botão de Amigos: quantas novidades chegaram (se a pessoa quer ver o número). */
  protected readonly unseen = computed(() => (this.settings.mailCount() && this.follow.unseen()) || 0);

  /**
   * A bolinha do botão de Ajustes: quantas versões esperam a pessoa escolher (ver core/conflict-queue.ts).
   * Some sozinho quando ela escolhe; a lista mora em Ajustes › Conta, para onde o botton leva enquanto há.
   */
  protected readonly toChoose = computed(() => this.conflictQueue.list().length);
  protected readonly settingsQuery = computed(() => (this.toChoose() ? { aba: 'conta' } : null));

  /** O seu perfil (o seu, ou editando); o perfil de outra pessoa não acende a sua foto. */
  protected readonly onProfile = computed(() => this.path() === '/perfil' || this.path() === '/perfil/editar');
  protected readonly onFriends = computed(() => this.path() === '/amigos');
  /** As Novidades se abrem pelos Ajustes: o botton fica aceso nelas também. */
  protected readonly onSettings = computed(() => this.path().startsWith('/ajustes') || this.path() === '/novidades');

  /**
   * Chegou algo dos amigos (o número apareceu ou subiu, inclusive ao abrir o site com novidades
   * guardadas): as pessoas do botão dão uma balançada, uma vez.
   */
  protected readonly nudge = signal(false);
  private lastUnseen: number | null = null;
  private nudgeTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly nudgeOnArrival = effect(() => {
    const n = this.unseen();
    const before = this.lastUnseen;
    this.lastUnseen = n;
    if (before === null || n <= before) return;
    untracked(() => {
      this.nudge.set(false);
      requestAnimationFrame(() => {
        this.nudge.set(true);
        clearTimeout(this.nudgeTimer);
        this.nudgeTimer = setTimeout(() => this.nudge.set(false), 1600);
      });
    });
  });
}
