import { Injectable, inject } from '@angular/core';
import { PixelPiece, pieceSrc } from '../core/pixel-gallery';
import { PixelGallery } from '../core/pixel-gallery-store';
import { PixelUseList, PixelUses, artKey } from '../core/pixel-uses';
import { ViewTransitions } from '../core/view-transitions';
import { Toasts } from './toast';

/** O recado com uma escolha fica mais tempo que o que só avisa. */
const OFFER_MS = 12000;

/**
 * O aviso de uma obra salva na galeria, com o Desfazer. Se anotações mostram o desenho de antes, ele oferece
 * "Atualizar nelas": nenhuma muda sem o toque no botão, e a troca também se desfaz.
 */
@Injectable({ providedIn: 'root' })
export class PixelUsesOffer {
  private readonly gallery = inject(PixelGallery);
  private readonly uses = inject(PixelUses);
  private readonly toasts = inject(Toasts);
  private readonly transitions = inject(ViewTransitions);

  /** `said`: o que houve com a obra ("“Gato” mudou na galeria"); `before`: ela antes; `undo`: desfaz na galeria. */
  async saved(said: string, before: PixelPiece, undo: () => void): Promise<void> {
    const back = { label: 'Desfazer', run: () => this.transitions.run(undo) };
    this.toasts.show(said, back);
    const told = this.toasts.current()!.id;
    const to = pieceSrc(this.gallery.get(before.id) ?? before);
    // (só o jeito, o nome ou a pasta mudou: as anotações já mostram o desenho de agora)
    if (!to || artKey(before.art) === to) return;
    // uma cópia que começa a mudar: as anotações mostram a outra, que continua na galeria como era
    const others = this.gallery.pieces().filter((p) => p.id !== before.id);
    const list = await this.uses
      .known([before.art], others)
      .then((same) => (same.size ? null : this.uses.find(before.art)))
      .catch(() => null);
    // (o aviso já saiu, já foi desfeito, ou outro tomou o lugar dele: não volta sozinho)
    if (list && this.toasts.current()?.id === told) this.offer(said, before.id, to, list, back);
  }

  private offer(said: string, id: string, to: string, list: PixelUseList, back: { label: string; run: () => void }): void {
    const one = list.count === 1;
    const update = async () => {
      // mudou de novo no meio (aqui ou noutro aparelho): não põe nas anotações um desenho que já não é o da obra
      const now = this.gallery.get(id);
      if (!now || pieceSrc(now) !== to) {
        this.toasts.show('A pixel art mudou de novo: as anotações ficaram como eram.');
        return;
      }
      const { done, undo } = await list.swap(to);
      const text = !done ? 'Nenhuma anotação mudou' : done === list.count ? (one ? '1 anotação atualizada' : `${done} anotações atualizadas`) : `${done} de ${list.count} anotações atualizadas`;
      const undoNotes = async () => {
        await undo();
        // a obra continua mudada: o aviso volta, com as duas escolhas
        this.offer(said, id, to, list, back);
      };
      this.toasts.show(text, done ? { label: 'Desfazer', run: () => void undoNotes() } : undefined);
    };
    this.toasts.show(`${said}. Está em ${one ? '1 anotação' : `${list.count} anotações`}.`, { label: one ? 'Atualizar nela' : 'Atualizar nelas', run: () => void update() }, OFFER_MS, back);
  }
}
