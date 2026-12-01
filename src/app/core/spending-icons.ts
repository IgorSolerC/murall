import { CARTELA_DE_ICONES } from '../../../shared/cartela-de-icones';
import type { IconChoice } from './icon-choices';
import type { SpendingCategory } from './spending';
import { fold } from './text';

/** O desenho de quem não tem outro (e do lançamento sem categoria). */
export const NO_ICON: IconChoice = 'etiqueta';

/**
 * O desenho recomendado para cada nome de categoria, dos jeitos que as pessoas escrevem: sem acento, em
 * minúsculas, no singular (o plural se acha sozinho), separados por vírgula. Um nome de mais de uma
 * palavra ganha do de uma só ("conta de luz" é a energia, "conta" é o recibo). Serve à categoria nova e à que
 * já existia: nada é guardado, então um nome novo aqui já vale para todo mundo.
 */
export const RECOMMENDED: readonly (readonly [icon: IconChoice, names: string])[] = [
  // comer e beber
  ['comida', 'comida, alimentacao, alimento, refeicao, restaurante, almoco, jantar, janta, comer fora, rodizio, self service, marmita, quentinha, vale refeicao, vr, rango, bandejao, buffet'],
  ['pizza', 'pizza, pizzaria, ifood, i food, delivery, rappi, ze delivery, pedido, entrega de comida, fast food, fastfood, lanche rapido, besteira'],
  ['sanduiche', 'lanche, lanchonete, sanduiche, hamburguer, hamburgueria, burger, mcdonalds, mc donalds, burger king, subway, salgado, cachorro quente, hot dog, pastel, pastelaria, petisco'],
  ['cafe', 'cafe, cafeteria, cafezinho, cafe da manha, starbucks, capsula de cafe, cha, desjejum, brunch, padaria, padoca, pao, confeitaria'],
  ['doce', 'doce, bala, chocolate, guloseima, sobremesa, doceria, bomboniere, brigadeiro'],
  ['sorvete', 'sorvete, sorveteria, acai, gelato, picole, milk shake'],
  ['carne', 'carne, acougue, churrasco, churrascaria, peixaria, peixe, frango'],
  ['cerveja', 'cerveja, bar, boteco, bebida, bebida alcoolica, chope, chopp, happy hour, balada, pub, role, birita, drink, coquetel, energetico, refrigerante, monster, redbull'],
  ['vinho', 'vinho, adega, vinheria, espumante, champanhe'],
  ['cigarro', 'cigarro, tabaco, tabacaria, fumo, vape, pod, narguile, essencia'],
  // compras
  ['carrinho', 'mercado, supermercado, compra do mes, compras do mes, atacado, atacadao, atacarejo, assai, rancho, despensa, vale alimentacao, va, mantimento, mercearia'],
  ['cesta', 'feira, hortifruti, sacolao, quitanda, verdura, fruta, legume, cesta basica, mercadinho, conveniencia'],
  ['sacola', 'compra, item, shopping, shopee, mercado livre, aliexpress, amazon, shein, compra online, coisa, bobeira, superfluo, luxo, consumo, achadinho'],
  ['loja', 'loja, lojinha, comercio, papelaria, 1 99, variedade, departamento'],
  ['roupa', 'roupa, vestuario, moda, camiseta, camisa, calca, blusa, vestido, tenis, sapato, calcado, bolsa, acessorio, look, uniforme, lingerie, brecho'],
  ['joia', 'joia, bijuteria, semijoia, relojoaria, anel, alianca, brinco'],
  ['oculos', 'oculos, otica, lente, lente de contato, oftalmologista'],
  // casa e contas
  ['casa', 'casa, aluguel, moradia, condominio, imovel, apartamento, ape, lar, financiamento imobiliario, financiamento da casa, prestacao da casa, iptu, caucao, habitacao, kitnet, republica'],
  ['recibo', 'conta, boleto, conta fixa, gasto fixo, despesa fixa, fatura, conta da casa, conta de casa, despesa, obrigacao, duplicata, crediario, prestacao, parcela'],
  ['energia', 'luz, energia, conta de luz, conta de energia, eletricidade, enel, cemig, cpfl, copel, light'],
  ['agua', 'agua, conta de agua, saneamento, sabesp, esgoto, galao de agua'],
  ['chama', 'gas, botijao, conta de gas, gas de cozinha, comgas, ultragaz'],
  ['wifi', 'internet, wifi, wi fi, banda larga, fibra, conta de internet, provedor, roteador, vivo fibra'],
  ['celular', 'celular, telefonia, plano de celular, conta de celular, conta do celular, recarga, chip, credito de celular, claro, vivo, tim'],
  ['telefone', 'telefone, telefone fixo, conta de telefone, ligacao'],
  ['sofa', 'movel, moveis, mobilia, decoracao, sofa, cama mesa e banho, enxoval, reforma da sala, casa nova'],
  ['geladeira', 'eletrodomestico, geladeira, fogao, microondas, utilidade domestica, cozinha, panela, utensilio, air fryer'],
  ['lavanderia', 'lavanderia, lava roupa, maquina de lavar, lavar roupa, costureira'],
  ['limpeza', 'limpeza, produto de limpeza, faxina, faxineira, diarista, empregada, domestica, material de limpeza, dedetizacao'],
  ['ferramenta', 'manutencao, conserto, reparo, ferramenta, pedreiro, encanador, eletricista, marceneiro, marido de aluguel, oficina, mecanico, assistencia tecnica'],
  ['martelo', 'reforma, obra, construcao, material de construcao, tinta, pintura da casa'],
  ['planta', 'planta, jardim, jardinagem, horta, adubo, paisagismo'],
  ['flor', 'flor, floricultura, buque, floricultor'],
  ['caminhao', 'mudanca, frete, carreto, transportadora, caminhao'],
  ['caixa', 'encomenda, correio, sedex, entrega, embalagem, importacao, taxa de importacao'],
  ['seguranca', 'seguranca, camera de seguranca, alarme, portaria, monitoramento'],
  // assinaturas e telas
  ['assinatura', 'mensalidade, assinatura, plano, recorrente, recorrencia, todo mes, clube, clube de assinatura, anuidade, renovacao, fixo, mensal, plano mensal'],
  ['streaming', 'streaming, netflix, prime video, disney, disney plus, hbo, max, globoplay, crunchyroll, youtube, youtube premium, twitch, paramount, apple tv, serie'],
  ['musica', 'musica, spotify, deezer, apple music, instrumento, instrumento musical, violao, guitarra, aula de musica, banda'],
  ['nuvem', 'nuvem, icloud, google one, google drive, dropbox, armazenamento, backup'],
  ['servidor', 'servidor, hospedagem de site, dominio, hosting, vps, cloudflare, aws'],
  ['chip', 'hardware, peca de computador, placa de video, eletronico, eletronica, tecnologia, gadget, periferico, setup'],
  ['computador', 'computador, notebook, pc, informatica, monitor, laptop'],
  ['codigo', 'software, aplicativo, app, licenca, saas, programacao'],
  ['brilho', 'ia, ai, inteligencia artificial, chatgpt, claude, gpt, maquiagem, beleza, estetica, cosmetico, skincare, unha, manicure, pedicure, perfume, perfumaria, depilacao, sobrancelha'],
  ['tv', 'tv, televisao, tv a cabo, sky, conta de tv'],
  ['jogos', 'jogo, game, videogame, steam, playstation, psn, xbox, nintendo, console, skin, gacha, fliperama'],
  ['dados', 'loteria, mega sena, aposta, bet, bets, cassino, rifa, bingo, jogo de tabuleiro, board game, rpg, baralho'],
  // ir e vir
  ['carro', 'carro, transporte, uber, 99, taxi dog, aplicativo de transporte, corrida, locomocao, mobilidade, automovel, veiculo, ipva, dpvat, licenciamento, multa, estacionamento, pedagio, sem parar, financiamento do carro, seguro do carro, lava jato, autoescola, cnh, conducao, carona'],
  ['taxi', 'taxi, cabify, 99 taxi'],
  ['moto', 'moto, motocicleta, uber moto, 99 moto, motoboy, scooter'],
  ['combustivel', 'combustivel, gasolina, etanol, alcool, diesel, posto, abastecimento, gnv, oleo do carro'],
  ['onibus', 'onibus, bilhete unico, passagem de onibus, vale transporte, vt, transporte publico, van, fretado, rodoviaria'],
  ['trem', 'trem, metro, cptm, vlt, passagem de metro'],
  ['bicicleta', 'bicicleta, bike, ciclismo, patinete'],
  ['aviao', 'aviao, voo, passagem aerea, passagem, aeroporto, milha, latam, gol, azul'],
  ['barco', 'barco, navio, cruzeiro, balsa, lancha, pesca, pescaria'],
  ['mala', 'viagem, ferias, mala, bagagem, turismo, passeio, excursao, viajar, trip, intercambio'],
  ['hotel', 'hotel, hospedagem, pousada, airbnb, hostel, motel, resort, booking, diaria'],
  ['praia', 'praia, litoral, piscina, parque aquatico, verao'],
  ['mundo', 'exterior, passaporte, visto, cambio, dolar, euro, internacional'],
  ['lugar', 'lugar, parque, museu, zoologico, ponto turistico'],
  // saúde e corpo
  ['saude', 'saude, plano de saude, convenio, hospital, unimed, cirurgia, pronto socorro, emergencia medica, exame, laboratorio, vacina'],
  ['medico', 'medico, consulta, consulta medica, clinica, dentista, dente, plano dentario, plano odontologico, odonto, odontologia, aparelho dental, dermatologista, ginecologista, fisioterapia, fisioterapeuta, nutricionista, nutri, fono, pediatra, checkup'],
  ['remedio', 'farmacia, remedio, medicamento, drogaria, medicacao, vitamina, suplemento, whey, creatina, drogasil, droga raia, manipulado'],
  ['cerebro', 'terapia, psicologo, psicologa, psicologia, psiquiatra, psicanalise, saude mental, analise'],
  ['academia', 'academia, gym, treino, crossfit, smart fit, smartfit, gympass, wellhub, totalpass, total pass, personal, personal trainer, pilates, yoga, musculacao, natacao, luta, jiu jitsu, muay thai, boxe, danca'],
  ['esporte', 'esporte, futebol, futsal, volei, basquete, tenis de mesa, quadra, corrida de rua, campeonato, ingresso de jogo, time, surf, skate, beach tennis'],
  ['tesoura', 'cabelo, cabeleireiro, cabeleireira, barbeiro, barbearia, salao, salao de beleza, corte, corte de cabelo, barba, costura, armarinho'],
  ['banho', 'higiene, higiene pessoal, banho, cuidado pessoal, cuidados pessoais, autocuidado, spa, massagem, sabonete, shampoo'],
  // estudo e trabalho
  ['capelo', 'estudo, faculdade, universidade, curso, pos graduacao, pos, mestrado, mba, graduacao, educacao, fies, formatura, curso online, udemy, alura, concurso, cursinho, enem'],
  ['escola', 'escola, colegio, creche, mensalidade escolar, material escolar, matricula, aula, aula particular, professor, reforco, transporte escolar, perua'],
  ['livro', 'livro, leitura, livraria, kindle, manga, quadrinho, hq, gibi, ebook, sebo'],
  ['mundo', 'idioma, ingles, japones, espanhol, frances, curso de ingles, curso de idioma'],
  ['caderno', 'caderno, material de estudo, apostila, xerox'],
  ['impressora', 'impressao, impressora, cartucho, grafica'],
  ['jornal', 'jornal, revista, noticia, assinatura de jornal'],
  ['maleta', 'trabalho, emprego, empresa, negocio, escritorio, freela, freelance, freelancer, bico, servico, mei, pj, coworking, cliente, projeto, renda extra'],
  ['megafone', 'publicidade, anuncio, marketing, trafego pago, propaganda, divulgacao'],
  // lazer
  ['ingresso', 'evento, ingresso, show, teatro, festival, espetaculo, lazer, diversao, entretenimento, passeio cultural, sympla, programa, saida, sair, date, encontro, fim de semana'],
  ['filme', 'cinema, filme, cinemark, pipoca'],
  ['festa', 'festa, comemoracao, confraternizacao, carnaval, reveillon, ano novo, casamento, cha de bebe, decoracao de festa, festa junina, halloween'],
  ['bolo', 'aniversario, bolo, festa de aniversario, buffet infantil'],
  ['presente', 'presente, presentes, lembrancinha, natal, amigo secreto, dia das maes, dia dos pais, dia dos namorados, pascoa, gift, vale presente'],
  ['paleta', 'hobby, hobbie, arte, artesanato, pintura, desenho, croche, trico, colecao, colecionavel, miniatura, funko, lego, tatuagem, piercing'],
  ['camera', 'fotografia, foto, camera, ensaio, ensaio fotografico, filmagem'],
  ['fones', 'podcast, fone, fone de ouvido, audio, som, caixa de som, audiobook'],
  // gente e bichos
  ['pessoas', 'familia, pai e mae, parente, amigo, amigos, dividido, racha, vaquinha, grupo, republica dos amigos'],
  ['coracao', 'namoro, namorada, namorado, esposa, marido, casal, amor, noiva, noivo, lua de mel'],
  ['pessoa', 'pessoal, eu, mae, pai, irmao, irma, avo, filho adulto, mesada, pensao'],
  ['bebe', 'bebe, filho, filha, crianca, fralda, brinquedo, enxoval do bebe, baba, pensao alimenticia, infantil, kids, gravidez'],
  ['cachorro', 'pet, pets, cachorro, cao, veterinario, veterinaria, petshop, pet shop, racao, banho e tosa, animal, bicho, dog, cobasi, petz'],
  ['gato', 'gato, gatinho, areia de gato, cat'],
  ['doacao', 'doacao, caridade, ajuda, solidariedade, ong, apoio, apoia se, padrim, patreon, contribuicao, ajuda de custo, gorjeta'],
  ['igreja', 'igreja, dizimo, oferta, religiao, missa, templo, culto, promessa'],
  // dinheiro
  ['cedula', 'renda, salario, ordenado, pagamento, holerite, adiantamento, vale, decimo terceiro, 13, 13 salario, ferias recebidas, bonus, plr, comissao, hora extra, aposentadoria, beneficio, bolsa de estudo, bolsa familia, estagio, dinheiro, especie, saque'],
  ['recebido', 'pix, transferencia, ted, doc, recebimento, recebido, ganho, entrada, venda, vendas, olx, enjoei, vendi, emprestado, quem me deve'],
  ['devolucao', 'reembolso, estorno, devolucao, cashback, troco, restituicao, restituicao do ir, ressarcimento, chargeback'],
  ['cartao', 'cartao, cartao de credito, credito, fatura do cartao, anuidade do cartao, nubank, nu bank, inter, c6, mastercard, visa, compra no cartao'],
  ['predio', 'banco, tarifa, tarifa bancaria, taxa, taxa bancaria, imposto, tributo, ir, irpf, imposto de renda, inss, darf, das, governo, cartorio, documento publico, juros, iof, cheque especial'],
  ['moedas', 'emprestimo, divida, financiamento, consorcio, acordo, renegociacao, agiota, credito consignado, devendo'],
  ['cofrinho', 'poupanca, economia, reserva, reserva de emergencia, emergencia, guardar, cofrinho, caixinha, meta, sonho, previdencia, objetivo, resgate, resgate de investimento, resgatado'],
  ['grafico', 'investimento, acao, acoes, bolsa de valores, tesouro, tesouro direto, cdb, renda fixa, fii, fundo, fundo imobiliario, cripto, criptomoeda, bitcoin, dividendo, rendimento, corretora'],
  ['carteira', 'carteira, gasto, gastos diversos, gasto variavel, variavel, dia a dia, cotidiano'],
  ['escudo', 'seguro, seguro de vida, seguro residencial, seguro do celular, protecao, sinistro'],
  ['balanca', 'advogado, advocacia, justica, juridico, processo, contador, contabilidade, honorario, divorcio'],
  ['documento', 'documento, rg, certidao, segunda via, carteirinha'],
  ['etiqueta', 'outro, outros, outra, diverso, diversos, geral, misc, variado, aleatorio, resto, sem categoria, extra, extras, imprevisto, nada'],
];

/** O nome dobrado, só com letras e números, uma palavra por espaço, cada uma no singular ("Presentes!" → "presente"). */
function words(name: string): string[] {
  return fold(name)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map(singular);
}

/** O singular, pelo fim da palavra ("doacoes" → "doacao", "viagens" → "viagem", "flores" → "flor"). */
function singular(w: string): string {
  if (w.length < 4 || !w.endsWith('s')) return w;
  if (/oes$/.test(w)) return w.slice(0, -3) + 'ao';
  if (/ens$/.test(w)) return w.slice(0, -2) + 'm';
  if (w.length > 4 && /[ae]is$/.test(w)) return w.slice(0, -2) + 'l';
  if (w.length > 4 && /[rz]es$/.test(w)) return w.slice(0, -2);
  return w.slice(0, -1);
}

/** Cada nome do dicionário, do jeito que `words` deixa, para o desenho dele (o primeiro que aparece ganha). */
let byName: Map<string, IconChoice> | undefined;
function dictionary(): Map<string, IconChoice> {
  if (byName) return byName;
  const out = new Map<string, IconChoice>();
  for (const [icon, names] of RECOMMENDED) {
    for (const n of names.split(',')) {
      const key = words(n).join(' ');
      if (key && !out.has(key)) out.set(key, icon);
    }
  }
  // o nome de cada desenho também vale, sem o que vem entre parênteses
  for (const i of CARTELA_DE_ICONES) {
    const key = words(i.label.replace(/\(.*\)/, '')).join(' ');
    if (!out.has(key)) out.set(key, i.id);
  }
  return (byName = out);
}

const known = new Map<string, IconChoice>();

/**
 * O desenho recomendado para um nome: o nome inteiro no dicionário; senão, o pedaço mais comprido dele que
 * está lá ("Conta de luz da casa": "conta de luz"); senão, uma palavra dele. O nome de cada
 * desenho da cartela também vale. Sem nada, a etiqueta.
 */
export function recommendedIcon(name: string): IconChoice {
  const key = words(name).join(' ');
  const before = known.get(key);
  if (before) return before;
  const icon = find(key.split(' ')) ?? NO_ICON;
  if (known.size < 500) known.set(key, icon);
  return icon;
}

/** As palavras que dizem pouco: numa frase, só valem se nenhuma outra disser mais ("Compras de roupa", a roupa). */
const VAGUE = new Set('conta compra gasto despesa item coisa plano taxa parcela pagamento mensalidade assinatura curso aula servico pessoal geral outro extra fixo mensal casa trabalho saida programa pedido dinheiro material produto projeto'.split(' '));
/** As que numa frase querem dizer outra coisa ("Coisas das crianças" não é o DAS): só valem sozinhas. */
const ALONE = new Set('das ir doc max pod gol claro date eu ia ai va vt vr pj sair entrada time pos light inter azul vale meta visto role nada apoio oferta sonho'.split(' '));

function find(all: string[]): IconChoice | undefined {
  for (let size = all.length; size > 1; size--) {
    for (let i = 0; i + size <= all.length; i++) {
      const hit = dictionary().get(all.slice(i, i + size).join(' '));
      if (hit) return hit;
    }
  }
  if (all.length === 1) return dictionary().get(all[0]);
  const hits = all.filter((w) => dictionary().has(w) && !ALONE.has(w));
  const best = hits.find((w) => !VAGUE.has(w)) ?? hits[0];
  return best ? dictionary().get(best) : undefined;
}

/**
 * O desenho de uma categoria: o escolhido na cartela ou, sem escolha, o recomendado para o nome dela. O
 * recomendado não é guardado: vale para a categoria nova e para as que já existiam, em todo aparelho, e
 * renomear a categoria muda o desenho dela.
 */
export function categoryIconId(c: Pick<SpendingCategory, 'name' | 'icon'> | undefined): IconChoice {
  return c ? (c.icon ?? recommendedIcon(c.name)) : NO_ICON;
}
