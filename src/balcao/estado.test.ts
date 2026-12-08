// As contas do balcão, sem tela e sem rede.
//
// 🔴 Os valores esperados aqui são escritos À MÃO, nunca lidos da constante do
// código: teste espelho não mede nada -- ele repete o defeito.

import { describe, expect, it } from 'vitest'
import {
  cashbackDaCompra,
  emReais,
  fraseDoAtendimento,
  lerValor,
  qualTelaDoBalcao,
  regraDaLoja,
  tetoDaCobranca,
  trocoDaCompra,
  type Cliente,
  type MinhaLoja,
} from './estado'
import { extrairToken } from '../lib/token'

const LOJA: MinhaLoja = {
  loja_id: 'l1',
  nome: 'Joalheria Sol',
  cashback_percentual: 10,
  desconto_no_caixa: 0,
  credito: 1000,
  recebido: 0,
  saque_pedido: 0,
}
const CLIENTE: Cliente = {
  cliente_id: 'c1',
  nome: 'Ana',
  pode_usar_aqui: 40,
  acumulado: 12,
  validacao_id: 'v1',
  nivel: 'prime',
}

describe('qual tela', () => {
  it('a falta de configuração ganha de tudo, inclusive de estar logado', () => {
    expect(qualTelaDoBalcao({ logado: true, faltaConfigurar: true }, LOJA, false).qual).toBe(
      'falta-configurar',
    )
  })

  it('sem login, entrar -- mesmo enquanto carrega', () => {
    expect(qualTelaDoBalcao({ logado: false }, null, true).qual).toBe('entrar')
  })

  // 🔴 O CASO COM CONFLITO. "Sem loja" e "ainda carregando" dariam a mesma tela
  // vazia se a ordem estivesse errada -- e aí quem é lojista de verdade leria
  // "esta conta não tem loja" por um instante, no balcão, na frente do cliente.
  it('logado e carregando é CARREGANDO, não "não é lojista"', () => {
    expect(qualTelaDoBalcao({ logado: true }, null, true).qual).toBe('carregando')
    expect(qualTelaDoBalcao({ logado: true }, null, false).qual).toBe('nao-e-lojista')
  })

  it('com loja, é o balcão, e a loja vem junto', () => {
    const t = qualTelaDoBalcao({ logado: true }, LOJA, false)
    expect(t.qual).toBe('balcao')
    expect(t.qual === 'balcao' && t.loja.nome).toBe('Joalheria Sol')
  })
})

describe('o dinheiro, do jeito que ele lê', () => {
  it('escreve em reais com milhar e dois dígitos', () => {
    expect(emReais(1234.5)).toBe('R$ 1.234,50')
    expect(emReais(0)).toBe('R$ 0,00')
  })

  it('10% de 200 são 20', () => {
    expect(cashbackDaCompra(200, 10)).toBe(20)
  })

  it('arredonda em dois dígitos, igual ao banco', () => {
    expect(cashbackDaCompra(33.33, 7)).toBe(2.33)
  })

  it('compra zerada ou percentual zerado não rendem nada', () => {
    expect(cashbackDaCompra(0, 10)).toBe(0)
    expect(cashbackDaCompra(100, 0)).toBe(0)
    expect(cashbackDaCompra(-5, 10)).toBe(0)
  })
})

describe('ler o que foi digitado', () => {
  it('aceita vírgula, ponto de milhar, R$ e espaço', () => {
    expect(lerValor('12,50')).toBe(12.5)
    expect(lerValor('12.50')).toBe(12.5)
    expect(lerValor('R$ 1.234,50')).toBe(1234.5)
    expect(lerValor(' 80 ')).toBe(80)
  })

  // 🔴 NULO NÃO É ZERO, e a diferença é o botão ficar desligado em vez de lançar
  // zero calado.
  it('o que não é número vira nulo, não zero', () => {
    expect(lerValor('')).toBeNull()
    expect(lerValor('abc')).toBeNull()
    expect(lerValor('R$')).toBeNull()
    expect(lerValor('1,2,3')).toBeNull()
  })

  it('zero digitado é zero mesmo, e quem decide o que fazer é a tela', () => {
    expect(lerValor('0')).toBe(0)
  })
})

describe('o teto da cobrança são DOIS', () => {
  it('o saldo que serve aqui', () => {
    expect(tetoDaCobranca(100, 40)).toBe(40)
  })

  it('e a própria compra: ninguém paga 60 numa compra de 50', () => {
    expect(tetoDaCobranca(50, 500)).toBe(50)
  })

  it('saldo negativo não vira crédito', () => {
    expect(tetoDaCobranca(100, -5)).toBe(0)
  })
})

describe('a frase que o vendedor fala', () => {
  it('quem tem saldo ouve o valor', () => {
    expect(fraseDoAtendimento(CLIENTE, LOJA)).toBe('Ana tem R$ 40,00 para usar aqui agora.')
  })

  it('quem só juntou ouve que ainda não dá', () => {
    expect(fraseDoAtendimento({ ...CLIENTE, pode_usar_aqui: 0 }, LOJA)).toBe(
      'Ana está juntando: R$ 12,00. Ainda não dá para gastar.',
    )
  })

  it('quem está começando ouve o convite, com o percentual da loja', () => {
    expect(fraseDoAtendimento({ ...CLIENTE, pode_usar_aqui: 0, acumulado: 0 }, LOJA)).toBe(
      'Ana ainda não tem saldo. Esta compra rende 10%.',
    )
  })
})

describe('o que o QR carrega', () => {
  const T = 'a'.repeat(32)

  it('o endereço novo do Clube', () => {
    expect(extrairToken(`https://clubeprime.com.br/validar#${T}`)).toBe(T)
  })

  it('o token puro, que ainda existe em aba antiga', () => {
    expect(extrairToken(T)).toBe(T)
  })

  it('o leitor do caixa manda espaço e quebra de linha junto', () => {
    expect(extrairToken(`  ${T}\n`)).toBe(T)
  })

  // 🔴 QR de cardápio, de Pix, de site: recusado AQUI, sem gastar chamada ao
  // banco -- e sem gastar o token de ninguém.
  it('QR de outro site com 32 hexadecimais depois do # é recusado', () => {
    expect(extrairToken(`https://outrolugar.com/qualquer#${T}`)).toBeNull()
  })

  it('texto que não é token nenhum é recusado', () => {
    expect(extrairToken('https://exemplo.com')).toBeNull()
    expect(extrairToken('00000000-0000-0000-0000-000000000000')).toBeNull()
    expect(extrairToken('')).toBeNull()
  })
})

// D3 (0031): o "10% + R$ 5 fixos". Valores à mão; a conta é a mesma de `cash.dar_cashback`.
describe('D3: o troco fixo por compra, na prévia do balcão', () => {
  it('10% de 200 + 5 fixos = 25: a prévia separa o que vem de cada um', () => {
    expect(trocoDaCompra(200, 10, 5, 0)).toEqual({ doPercentual: 20, fixo: 5, total: 25 })
    expect(cashbackDaCompra(200, 10, 5, 0)).toBe(25)
  })

  it('sem fixo (ou fixo zero) nada muda: a conta de antes', () => {
    expect(trocoDaCompra(200, 10)).toEqual({ doPercentual: 20, fixo: 0, total: 20 })
    expect(trocoDaCompra(200, 10, 0, 100)).toEqual({ doPercentual: 20, fixo: 0, total: 20 })
  })

  // 🔴 O mínimo é "a partir de": compra IGUAL ao mínimo leva o fixo, uma moeda abaixo não leva.
  it('o fixo só vale com a compra no mínimo, e exatamente no mínimo vale', () => {
    expect(trocoDaCompra(49.99, 10, 5, 50).fixo).toBe(0)
    expect(trocoDaCompra(50, 10, 5, 50)).toEqual({ doPercentual: 5, fixo: 5, total: 10 })
    expect(trocoDaCompra(120, 10, 5, 50).total).toBe(17)
  })

  // 🔴 O troco nunca passa do valor da compra. Numa compra de R$ 10 o fixo de 5 cabe inteiro (0,10 + 5 = 5,10); numa
  // compra de R$ 3 ele é cortado em 3 - 0,03 = 2,97 e o total é a própria compra.
  it('o fixo é cortado para o total não passar do valor da compra', () => {
    expect(trocoDaCompra(10, 1, 5, 0)).toEqual({ doPercentual: 0.1, fixo: 5, total: 5.1 })
    expect(trocoDaCompra(3, 1, 5, 0)).toEqual({ doPercentual: 0.03, fixo: 2.97, total: 3 })
  })

  it('compra zerada, negativa ou percentual zerado não rendem nem o fixo', () => {
    expect(trocoDaCompra(0, 10, 5, 0).total).toBe(0)
    expect(trocoDaCompra(-5, 10, 5, 0).total).toBe(0)
    expect(trocoDaCompra(100, 0, 5, 0).total).toBe(0)
  })
})

describe('D3: a regra da loja numa frase, com o fixo', () => {
  const base = { cashback_percentual: 10, desconto_no_caixa: 0 }
  it('sem fixo, a frase é a de antes', () => {
    expect(regraDaLoja(base, 'troco')).toBe('Devolve 10% em troco a cada compra.')
    expect(regraDaLoja({ ...base, troco_fixo: 0, compra_minima_do_troco: 50 }, 'troco')).toBe('Devolve 10% em troco a cada compra.')
  })
  it('com fixo e sem mínimo: "Mais R$ 5,00 de troco fixos em cada compra."', () => {
    expect(regraDaLoja({ ...base, troco_fixo: 5 }, 'troco')).toBe('Devolve 10% em troco a cada compra. Mais R$ 5,00 de troco fixos em cada compra.')
  })
  it('com fixo e mínimo: diz a partir de quanto', () => {
    expect(regraDaLoja({ ...base, troco_fixo: 5, compra_minima_do_troco: 50 }, 'troco')).toBe(
      'Devolve 10% em troco a cada compra. Mais R$ 5,00 de troco fixos em cada compra de R$ 50,00 ou mais.',
    )
  })
  it('junto com o desconto no caixa', () => {
    expect(regraDaLoja({ cashback_percentual: 10, desconto_no_caixa: 5, troco_fixo: 2 }, 'troco')).toBe(
      'Dá 5% de desconto no caixa e ainda devolve 10% em troco. Mais R$ 2,00 de troco fixos em cada compra.',
    )
  })
})
