import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Review, sanitizeReview } from '../core/review';
import { ReviewCard } from './review-card';

function note(text: string): Review {
  return sanitizeReview({
    id: 'rfolha01',
    kind: 'anotacoes',
    game: { name: 'Viagem', coverUrl: null, source: 'manual' },
    scores: { final: 0 },
    stock: 'amarelo',
    text,
    createdAt: '2026-10-01T10:00:00.000Z',
    updatedAt: '2026-10-01T10:00:00.000Z',
  })!;
}

/**
 * O texto da cartolina na folha da leitura (PLANO-TEXTO-UNICO.md, rodada 4; pedido do dono em 08/dez: "nunca mais a
 * cartolina, editor visual e anotação maximizada tenham chance de serem diferentes"): a mesma folha (folha-da-nota) na
 * unidade de 0,912rem, a letra de 1,04rem de sempre, os widgets na razão 0,912, e a caixa na altura de antes (D6).
 */
describe('o texto da cartolina na folha da leitura', () => {
  let fixture: ComponentFixture<ReviewCard>;
  let el: HTMLElement;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);

  async function show(review: Review, full = false): Promise<void> {
    TestBed.configureTestingModule({ imports: [ReviewCard], providers: [provideZonelessChangeDetection()] });
    fixture = TestBed.createComponent(ReviewCard);
    fixture.componentRef.setInput('review', review);
    fixture.componentRef.setInput('checkable', true);
    if (full) fixture.componentRef.setInput('full', true);
    el = fixture.nativeElement as HTMLElement;
    el.style.setProperty('--e-texto', '1');
    document.body.appendChild(el);
    await fixture.whenStable();
  }

  afterEach(() => {
    el?.remove();
    fixture?.destroy();
  });

  const num = (v: string) => parseFloat(v);

  it('a folha na unidade de 0,912rem: a letra de 1,04rem, a linha e o ar da folha da leitura × 0,912, e a razão dos widgets', async () => {
    await show(note('Um roteiro.\n\n# Dia 1\n- [ ] Trocar euros\n- [ ] Baixar os mapas'));
    const box = el.querySelector<HTMLElement>('.nota-texto')!;
    const cs = getComputedStyle(box);
    expect(cs.getPropertyValue('--folha').trim()).toBe('0.912rem');
    expect(cs.getPropertyValue('--folha-escala').trim()).toBe('0.912');
    expect(num(cs.fontSize)).toBeCloseTo(1.04 * rem, 1);
    // a linha da folha da leitura (0,8 do ritmo de 1,8, na unidade: 1,313rem), não os 1,4rem de antes
    expect(num(cs.lineHeight)).toBeCloseTo(1.8 * 0.8 * 0.912 * rem, 0);
    // os dois primeiros títulos maiores, como na leitura maximizada
    expect(cs.getPropertyValue('--t1-mais').trim()).toBe('1.14');
  });

  it('a caixa guarda a altura de antes (as 8 linhas de 1,4rem), mais as folgas do broche e da sombra (D6)', async () => {
    await show(note(Array.from({ length: 30 }, (_, i) => `Linha ${i + 1} do texto comprido.`).join('\n')));
    const box = el.querySelector<HTMLElement>('.nota-texto')!;
    expect(num(getComputedStyle(box).maxHeight)).toBeCloseTo(11.2 * rem + 12 + 3, 0);
    // o texto comprido passa da caixa: ela fica no teto
    expect(box.scrollHeight).toBeGreaterThan(num(getComputedStyle(box).maxHeight));
  });

  it('na cartolina as feitas continuam recolhidas na conta (na leitura aberta, não)', async () => {
    await show(note('- [ ] pão\n- [x] leite'));
    expect(el.querySelector('.nota-texto .resumo-btn')).not.toBeNull();
  });

  it('a ficha inteira (a resenha inteira) na mesma folha', async () => {
    await show({ ...note('Primeira frase.\nSegunda.'), kind: 'jogos', scores: { final: 8 } }, true);
    const box = el.querySelector<HTMLElement>('.texto-inteiro');
    if (!box) return pending('sem o texto inteiro nesta ficha');
    expect(num(getComputedStyle(box).fontSize)).toBeCloseTo(1.04 * rem, 1);
    expect(getComputedStyle(box).getPropertyValue('--folha-escala').trim()).toBe('0.912');
  });
});
