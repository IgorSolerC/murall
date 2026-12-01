import { isIconChoice } from './icon-choices';
import { DEFAULT_CATEGORIES, EMPTY_SPENDING, SpendingCategory, mergeSpending, moneyParts, plainMoney, sanitizeSpending } from './spending';
import { NO_ICON, RECOMMENDED, categoryIconId, recommendedIcon } from './spending-icons';
import { fold } from './text';

const cat = (over: Partial<SpendingCategory>): SpendingCategory => ({ id: 'nova', name: 'Nova', flow: 'saida', color: 'azul', at: '2026-12-01T10:00:00.000Z', ...over });

describe('Gastos: o ícone da categoria', () => {
  it('as de sempre nascem cada uma com o seu, da cartela do site', () => {
    const icons = DEFAULT_CATEGORIES.map((c) => categoryIconId(c));
    expect(icons.every(isIconChoice)).toBeTrue();
    expect(Object.fromEntries(DEFAULT_CATEGORIES.map((c, i) => [c.id, icons[i]]))).toEqual({
      comida: 'comida',
      mercado: 'carrinho',
      conta: 'recibo',
      aluguel: 'casa',
      luxo: 'sacola',
      eventos: 'ingresso',
      presente: 'presente',
      estudos: 'capelo',
      transporte: 'carro',
      mensalidade: 'assinatura',
      investimento: 'grafico',
      outros: 'etiqueta',
      renda: 'cedula',
      pix: 'recebido',
      reembolso: 'devolucao',
      resgate: 'cofrinho',
      'outras-entradas': 'etiqueta',
    });
  });

  it('o dicionário: mais de 200 nomes, sem acento, sem um nome em dois lugares, e cada um com um desenho da cartela', () => {
    const all = RECOMMENDED.flatMap(([icon, names]) => names.split(',').map((n) => [icon, n.trim()] as const));
    expect(all.length).toBeGreaterThan(400);
    for (const [icon, n] of all) {
      expect(isIconChoice(icon)).withContext(n).toBeTrue();
      expect(n).withContext(n).toBe(fold(n));
      // todo nome do dicionário se acha por ele mesmo: nenhum foi engolido por outro
      expect(recommendedIcon(n)).withContext(n).toBe(icon);
    }
    expect(new Set(all.map(([, n]) => n)).size).toBe(all.length);
  });

  it('acha o nome como a pessoa escreve: acento, caixa, plural, frase; o pedaço mais comprido ganha', () => {
    const cases: Record<string, string> = {
      Farmácia: 'remedio',
      'REMÉDIOS': 'remedio',
      Gasolina: 'combustivel',
      'Conta de luz': 'energia',
      'Conta de luz da casa': 'energia',
      Contas: 'recibo',
      'Plano de saúde': 'saude',
      'Cartão de crédito': 'cartao',
      'Pet shop': 'cachorro',
      'Banho e tosa': 'cachorro',
      Banho: 'banho',
      'Salão de beleza': 'tesoura',
      'Imposto de Renda': 'predio',
      Renda: 'cedula',
      'Renda extra': 'maleta',
      'Curso de japonês': 'mundo',
      'Compras de roupa': 'roupa',
      'Coisas das crianças': 'bebe',
      'Gás da casa': 'chama',
      'Gastos da Bruna': 'carteira',
      'Conta do bar': 'cerveja',
      'Material escolar': 'escola',
      'Doações': 'doacao',
      Viagens: 'mala',
      Flores: 'flor',
      'Combustíveis': 'combustivel',
      'Ônibus': 'onibus',
      'Uber/99': 'carro',
      'iFood 🍔': 'pizza',
      'Presentes de Natal': 'presente',
      'Academia e suplementos': 'academia',
      'Dízimo': 'igreja',
      'Cama elástica': NO_ICON,
      'Gente do andar': NO_ICON,
      Xyzw: NO_ICON,
      '🎮': NO_ICON,
      '': NO_ICON,
    };
    for (const [name, icon] of Object.entries(cases)) expect(recommendedIcon(name)).withContext(name).toBe(icon as never);
  });

  it('o escolhido ganha do recomendado; renomear muda o recomendado; sem categoria, a etiqueta', () => {
    expect(categoryIconId(cat({ name: 'Farmácia' }))).toBe('remedio');
    expect(categoryIconId(cat({ name: 'Farmácia', icon: 'pizza' }))).toBe('pizza');
    expect(categoryIconId(cat({ id: 'eventos', name: 'Academia' }))).toBe('academia');
    expect(categoryIconId(cat({ name: 'Xyzw' }))).toBe(NO_ICON);
    expect(categoryIconId(undefined)).toBe(NO_ICON);
  });

  it('é guardado e junta entre aparelhos com a categoria; um que não é da cartela cai', () => {
    const at = (h: number) => `2026-12-01T1${h}:00:00.000Z`;
    const book = (...categories: SpendingCategory[]) => sanitizeSpending({ ...EMPTY_SPENDING, categories });
    const icon = (s: ReturnType<typeof book>) => s.categories.find((c) => c.id === 'comida')?.icon;
    const a = book(cat({ id: 'comida', name: 'Comida', icon: 'pizza', at: at(1) }));
    const b = book(cat({ id: 'comida', name: 'Comida', icon: 'cerveja', at: at(2) }));
    expect(icon(a)).toBe('pizza');
    expect(icon(mergeSpending(a, b))).toBe('cerveja');
    expect(icon(mergeSpending(b, a))).toBe('cerveja');
    expect(icon(book(cat({ id: 'comida', name: 'Comida', icon: 'nave' as never, at: at(1) })))).toBeUndefined();
  });

  it('o valor nas listas: sem o R$, com os centavos à parte', () => {
    expect(moneyParts(123456)).toEqual({ whole: '1.234', cents: ',56' });
    expect(moneyParts(5)).toEqual({ whole: '0', cents: ',05' });
    expect(moneyParts(-5000)).toEqual({ whole: '−50', cents: ',00' });
    expect(plainMoney(70000)).toBe('700,00');
  });
});
