// @vitest-environment jsdom
//
// O BALCÃO MONTADO, lido como o vendedor lê.
//
// Não é teste de componente: é a tela de verdade no DOM, com os dados que o
// banco devolveria, e a conferência é o TEXTO e os BOTÕES que aparecem. É a
// lição de 01/10 -- consertei a loja de temas quatro vezes lendo o código,
// quando o defeito era a tela abrir sem nenhum botão.

import { describe, expect, it, vi } from 'vitest'
import { desenharBalcao, type AcoesDoBalcao, type DadosDoBalcao } from './tela'
import type { Cliente, CompraConfirmada, MinhaLoja, TrocoEstornavel } from './estado'

const LOJA: MinhaLoja = {
  loja_id: 'l1',
  nome: 'Joalheria Sol',
  cashback_percentual: 10,
  desconto_no_caixa: 0,
  credito: 1000,
  recebido: 250,
  saque_pedido: 0,
}

const CLIENTE: Cliente = {
  cliente_id: 'c1',
  nome: 'Ana do Clube',
  pode_usar_aqui: 40,
  acumulado: 12,
  validacao_id: 'v1',
  nivel: 'prime',
}

function acoes(sobre: Partial<AcoesDoBalcao> = {}): AcoesDoBalcao {
  return {
    entrar: vi.fn(async () => undefined),
    sair: vi.fn(async () => undefined),
    lerCodigo: vi.fn(async () => undefined),
    darCashback: vi.fn(async () => undefined),
    cobrar: vi.fn(async () => undefined),
    darTrocoDaCobranca: vi.fn(async () => undefined),
    dispensarTroco: vi.fn(async () => undefined),
    estornarTroco: vi.fn(async () => undefined),
    abrirEstorno: vi.fn(),
    pedirSaque: vi.fn(async () => undefined),
    limparAtendimento: vi.fn(),
    escolher: vi.fn(),
    ...sobre,
  }
}

function montar(sobre: Partial<DadosDoBalcao> = {}, a: AcoesDoBalcao = acoes()): HTMLElement {
  const onde = document.createElement('div')
  const d: DadosDoBalcao = {
    logado: true,
    carregando: false,
    loja: LOJA,
    cliente: null,
    modo: 'dar',
    cobrancas: [],
    confirmadas: [],
    trocosEstornaveis: [],
    extrato: [],
    camera: 'lendo',
    erro: null,
    recado: null,
    ocupado: false,
    ...sobre,
  }
  desenharBalcao(onde, d, a)
  return onde
}

const texto = (n: HTMLElement) => n.textContent ?? ''
const botoes = (n: HTMLElement) => [...n.querySelectorAll('button')].map((b) => b.textContent ?? '')
const acharBotao = (n: HTMLElement, parte: string) =>
  [...n.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes(parte))
const digitar = (n: HTMLElement, rotulo: string, valor: string) => {
  const i = n.querySelector<HTMLInputElement>(`input[aria-label="${rotulo}"]`)!
  i.value = valor
  i.dispatchEvent(new Event('input'))
  return i
}

describe('antes do balcão', () => {
  it('publicado sem as variáveis manda PUBLICAR DE NOVO, em vez de abrir branco', () => {
    const t = montar({ faltaConfigurar: true, logado: false })
    expect(texto(t)).toContain('Falta configuração')
    expect(texto(t)).toContain('publicar de novo')
  })

  it('sem login, pede o login e DIZ que é o mesmo do Clube', () => {
    const t = montar({ logado: false })
    expect(texto(t)).toContain('Entrar no balcão')
    expect(texto(t)).toContain('mesmo e-mail e a mesma senha do Clube Prime')
  })

  it('o campo de senha tem o olhinho para ver o que digitou', () => {
    const t = montar({ logado: false })
    const senha = t.querySelector<HTMLInputElement>('input[aria-label="Senha"]')!
    const olho = t.querySelector<HTMLButtonElement>('button[aria-label="Mostrar a senha"]')!
    expect(olho).not.toBeNull()
    expect(olho.type).toBe('button')
    senha.value = 'abc123'
    olho.click()
    expect(senha.type).toBe('text')
  })

  // 🔴 O CASO QUE EVITA O BALCÃO VAZIO. Quem entrou e não tem loja precisa ler
  // isso, não uma tela sem botão -- inclusive quem VENDEU a loja, porque quem
  // decide é o banco a cada chamada.
  it('entrou e não é lojista: diz isso, e não mostra balcão nenhum', () => {
    const t = montar({ loja: null })
    expect(texto(t)).toContain('Esta conta não tem loja no Troco Prime')
    expect(texto(t)).not.toContain('Ler a carteirinha')
  })
})

describe('a loja no balcão', () => {
  it('mostra o nome, o percentual e os dois números que importam', () => {
    const t = montar()
    expect(texto(t)).toContain('Joalheria Sol')
    expect(texto(t)).toContain('Devolve 10%')
    expect(texto(t)).toContain('R$ 1.000,00')
    expect(texto(t)).toContain('para dar de troco')
    expect(texto(t)).toContain('R$ 250,00')
  })

  // Sem crédito, `cash.dar_cashback` recusa. O recado tem que vir ANTES de o
  // vendedor tentar, não como erro vermelho na frente do cliente.
  it('crédito zerado avisa antes de alguém tentar atender', () => {
    const t = montar({ loja: { ...LOJA, credito: 0 } })
    expect(texto(t)).toContain('Sem crédito para dar troco')
  })

  it('o saque pedido aparece, e o botão oferece só o que sobrou', () => {
    const t = montar({ loja: { ...LOJA, recebido: 250, saque_pedido: 100 } })
    expect(texto(t)).toContain('Saque de R$ 100,00 pedido')
    expect(botoes(t).some((b) => b.includes('Pedir saque de R$ 150,00'))).toBe(true)
  })

  it('sem nada recebido, não oferece saque', () => {
    const t = montar({ loja: { ...LOJA, recebido: 0 } })
    expect(botoes(t).some((b) => b.includes('Pedir saque'))).toBe(false)
  })
})

describe('ler a carteirinha', () => {
  // 🔴 NÃO EXISTE CAMPO PARA DIGITAR QUEM É O CLIENTE, e isto é a trava disso:
  // se um dia alguém acrescentar um, este caso fica vermelho. É o que impede o
  // vendedor de creditar ou debitar a conta de um terceiro.
  it('não oferece nenhum jeito de dizer QUEM é o cliente', () => {
    const t = montar()
    const rotulos = [...t.querySelectorAll('input')].map((i) => i.getAttribute('aria-label') ?? '')
    expect(rotulos).toEqual(['Código da carteirinha'])
    expect(texto(t)).not.toContain('telefone')
    expect(texto(t)).not.toContain('CPF')
  })

  it('o campo de digitar o código aparece MESMO com a câmera lendo', () => {
    const t = montar({ camera: 'lendo' })
    expect(t.querySelector('input[aria-label="Código da carteirinha"]')).toBeTruthy()
    expect(texto(t)).toContain('Lendo. Aponte para o QR.')
  })

  it('câmera negada explica e manda digitar, em vez de ficar preta', () => {
    const t = montar({ camera: 'negada' })
    expect(texto(t)).toContain('câmera foi bloqueada')
    expect(t.querySelector('input[aria-label="Código da carteirinha"]')).toBeTruthy()
  })

  it('digitar o código e enviar chama a leitura com o que foi digitado', () => {
    const a = acoes()
    const t = montar({}, a)
    const i = t.querySelector<HTMLInputElement>('input[aria-label="Código da carteirinha"]')!
    i.value = 'abc'
    t.querySelector('form')!.dispatchEvent(new Event('submit'))
    expect(a.lerCodigo).toHaveBeenCalledWith('abc')
  })
})

describe('o atendimento, depois de ler', () => {
  it('mostra o nome e a frase que o vendedor fala em voz alta', () => {
    const t = montar({ cliente: CLIENTE })
    expect(texto(t)).toContain('Ana do Clube')
    expect(texto(t)).toContain('tem R$ 40,00 para usar aqui agora')
  })

  it('quem só está juntando ouve isso, não "tem saldo"', () => {
    const t = montar({ cliente: { ...CLIENTE, pode_usar_aqui: 0, acumulado: 12 } })
    expect(texto(t)).toContain('está juntando: R$ 12,00')
    expect(texto(t)).toContain('Ainda não dá para gastar')
  })

  // A pílula é ESCOLHA, não ação: `aria-pressed` diz qual está escolhida.
  it('as duas opções vêm numa pílula, com a escolhida marcada', () => {
    const t = montar({ cliente: CLIENTE, modo: 'dar' })
    const p = [...t.querySelectorAll('.ca-escolha button')]
    expect(p.map((b) => b.textContent)).toEqual(['Dar troco', 'Cobrar'])
    expect(p.map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false'])
  })

  it('clicar na outra opção só ESCOLHE: não lança nem cobra nada', () => {
    const a = acoes()
    const t = montar({ cliente: CLIENTE, modo: 'dar' }, a)
    acharBotao(t, 'Cobrar')!.click()
    expect(a.escolher).toHaveBeenCalledWith('cobrar')
    expect(a.darCashback).not.toHaveBeenCalled()
    expect(a.cobrar).not.toHaveBeenCalled()
  })
})

describe('dar cashback', () => {
  it('o botão diz o VALOR que vai ser lançado, não "confirmar"', () => {
    const t = montar({ cliente: CLIENTE })
    digitar(t, 'Valor da compra', '200')
    expect(texto(t)).toContain('Ana do Clube ganha R$ 20,00 de troco nesta compra')
    expect(botoes(t).some((b) => b === 'Lançar R$ 20,00')).toBe(true)
  })

  it('aceita o valor com vírgula, como gente digita', () => {
    const t = montar({ cliente: CLIENTE })
    digitar(t, 'Valor da compra', 'R$ 1.234,50')
    expect(botoes(t).some((b) => b === 'Lançar R$ 123,45')).toBe(true)
  })

  it('sem valor digitado, o botão fica desligado', () => {
    const t = montar({ cliente: CLIENTE })
    expect(acharBotao(t, 'Lançar')!.disabled).toBe(true)
  })

  // 🔴 O CASO COM CONFLITO: a compra é válida, mas o cashback dela passa do que
  // a loja tem para dar. Sem este caso, a trava mediria só "digitou ou não".
  it('cashback maior que o crédito da loja: explica e não deixa lançar', () => {
    const t = montar({ cliente: CLIENTE, loja: { ...LOJA, credito: 5 } })
    digitar(t, 'Valor da compra', '200')
    expect(texto(t)).toContain('Faltou crédito: a loja tem R$ 5,00 para dar')
    expect(acharBotao(t, 'Lançar')!.disabled).toBe(true)
  })

  it('lançar chama a ação com o valor da COMPRA (quem calcula é o banco)', () => {
    const a = acoes()
    const t = montar({ cliente: CLIENTE }, a)
    digitar(t, 'Valor da compra', '200')
    acharBotao(t, 'Lançar')!.click()
    expect(a.darCashback).toHaveBeenCalledWith(200)
  })
})

describe('cobrar', () => {
  it('diz o teto desta compra e deixa cobrar dentro dele', () => {
    const a = acoes()
    const t = montar({ cliente: CLIENTE, modo: 'cobrar' }, a)
    digitar(t, 'Valor da compra', '100')
    expect(texto(t)).toContain('Pode usar até R$ 40,00 nesta compra')
    digitar(t, 'Quanto em troco', '40')
    acharBotao(t, 'Pedir confirmação')!.click()
    expect(a.cobrar).toHaveBeenCalledWith(100, 40)
  })

  // 🔴 OS DOIS TETOS, medidos separados. Este é o saldo.
  it('passar do saldo do cliente é recusado na tela', () => {
    const t = montar({ cliente: CLIENTE, modo: 'cobrar' })
    digitar(t, 'Valor da compra', '100')
    digitar(t, 'Quanto em troco', '60')
    expect(texto(t)).toContain('Passou do limite: o máximo aqui é R$ 40,00')
    expect(acharBotao(t, 'Pedir confirmação')!.disabled).toBe(true)
  })

  // E este é a própria compra: ninguém paga 60 numa compra de 50, mesmo tendo
  // saldo de sobra. Sem este caso, o teto da compra nunca seria medido.
  it('ninguém paga mais que a compra, mesmo com saldo sobrando', () => {
    const t = montar({ cliente: { ...CLIENTE, pode_usar_aqui: 500 }, modo: 'cobrar' })
    digitar(t, 'Valor da compra', '50')
    expect(texto(t)).toContain('Pode usar até R$ 50,00 nesta compra')
    digitar(t, 'Quanto em troco', '60')
    expect(acharBotao(t, 'Pedir confirmação')!.disabled).toBe(true)
  })

  it('a tela DIZ que quem confirma é o cliente, no celular dele', () => {
    const t = montar({ cliente: CLIENTE, modo: 'cobrar' })
    expect(texto(t)).toContain('O cliente confirma no celular dele')
  })
})

describe('as listas', () => {
  it('cobrança esperando aparece com os dois valores e o nome', () => {
    const t = montar({
      cobrancas: [
        {
          id: 'p1',
          cliente_nome: 'Bruno',
          valor_compra: 80,
          valor_em_cash: 20,
          criado_em: '2026-11-08T14:30:00',
        },
      ],
    })
    expect(texto(t)).toContain('Esperando o cliente confirmar')
    expect(texto(t)).toContain('Bruno')
    expect(texto(t)).toContain('R$ 20,00 de troco numa compra de R$ 80,00')
    expect(texto(t)).toContain('08/11 14:30')
  })

  it('sem cobrança nenhuma, a lista nem aparece', () => {
    expect(texto(montar())).not.toContain('Esperando o cliente confirmar')
  })

  it('extrato vazio diz o que esperar, em vez de ficar em branco', () => {
    expect(texto(montar())).toContain('O primeiro atendimento aparece aqui')
  })
})

describe('D3: a loja que dá troco fixo por compra', () => {
  const COM_FIXO = { ...LOJA, troco_fixo: 5, compra_minima_do_troco: 50 }

  it('a prévia e o botão já somam o fixo, e a prévia diz quanto é do fixo', () => {
    const t = montar({ loja: COM_FIXO, cliente: CLIENTE })
    digitar(t, 'Valor da compra', '200')
    expect(texto(t)).toContain('Ana do Clube ganha R$ 25,00 de troco nesta compra (inclui R$ 5,00 fixos da loja).')
    expect(botoes(t).some((b) => b === 'Lançar R$ 25,00')).toBe(true)
  })

  it('compra abaixo do mínimo: só o percentual, sem a frase do fixo', () => {
    const t = montar({ loja: COM_FIXO, cliente: CLIENTE })
    digitar(t, 'Valor da compra', '40')
    expect(texto(t)).toContain('Ana do Clube ganha R$ 4,00 de troco nesta compra.')
    expect(texto(t)).not.toContain('fixos da loja')
    expect(botoes(t).some((b) => b === 'Lançar R$ 4,00')).toBe(true)
  })

  it('o crédito da loja é conferido contra o total COM o fixo', () => {
    const t = montar({ loja: { ...COM_FIXO, credito: 22 }, cliente: CLIENTE })
    digitar(t, 'Valor da compra', '200') // 20 + 5 = 25 > 22
    expect(texto(t)).toContain('Faltou crédito: a loja tem R$ 22,00 para dar')
    expect(acharBotao(t, 'Lançar')!.disabled).toBe(true)
  })

  it('a regra da loja, na tela, fala do fixo', () => {
    const t = montar({ loja: COM_FIXO, cliente: CLIENTE, modo: 'dar' })
    expect(texto(t)).toContain('Mais R$ 5,00 de troco fixos em cada compra de R$ 50,00 ou mais.')
  })
})

describe('a loja de desconto + troco (19/11)', () => {
  it('diz as duas coisas: o desconto no caixa e o troco', () => {
    const t = montar({ loja: { ...LOJA, desconto_no_caixa: 10 } })
    expect(texto(t)).toContain('Dá 10% de desconto no caixa e ainda devolve 10% em troco.')
  })

  it('ao dar troco, manda dar o desconto e digitar o valor PAGO', () => {
    const t = montar({ loja: { ...LOJA, desconto_no_caixa: 10 }, cliente: CLIENTE, modo: 'dar' })
    expect(texto(t)).toContain('Dê os 10% de desconto no caixa e digite abaixo o valor que o cliente pagou.')
    expect(texto(t)).toContain('Valor pago (já com o desconto)')
  })

  it('a loja de só troco continua como antes', () => {
    const t = montar({ loja: LOJA, cliente: CLIENTE, modo: 'dar' })
    expect(texto(t)).toContain('Devolve 10% em troco a cada compra.')
    expect(texto(t)).not.toContain('desconto no caixa')
  })
})

// --- D1 (0029): o troco é só sobre o que foi pago --------------------------------------------------------

const CONFIRMADA: CompraConfirmada = {
  id: 'p1',
  cliente_id: 'c1',
  cliente_nome: 'Ana do Clube',
  valor_compra: 100,
  valor_em_cash: 30,
  valor_pago: 70,
  confirmado_em: '2026-12-08T14:30:00Z',
}

describe('D1: a compra paga com troco, depois que o cliente confirma', () => {
  it('aparece numa lista, com o que foi pago (100 - 30 = 70) e o troco que isso rende', () => {
    const t = montar({ confirmadas: [CONFIRMADA] })
    expect(texto(t)).toContain('Compras para dar o troco')
    expect(texto(t)).toContain('usou R$ 30,00 de troco numa compra de R$ 100,00 e pagou R$ 70,00')
    // 10% de 70 = 7: o botão diz o valor e NÃO tem campo para digitar.
    expect(botoes(t)).toContain('Dar R$ 7,00 de troco')
    expect(t.querySelector('.ca-confirmadas input')).toBeNull()
  })

  it('"Dar" chama a ação só com a cobrança (o valor pago é do banco); "Não dar troco" dispensa', () => {
    const a = acoes()
    const t = montar({ confirmadas: [CONFIRMADA] }, a)
    acharBotao(t, 'Dar R$ 7,00')!.click()
    expect(a.darTrocoDaCobranca).toHaveBeenCalledWith('p1')
    acharBotao(t, 'Não dar troco')!.click()
    expect(a.dispensarTroco).toHaveBeenCalledWith('p1')
    expect(a.darCashback).not.toHaveBeenCalled()
  })

  it('sem crédito na loja: explica e não deixa dar', () => {
    const t = montar({ confirmadas: [CONFIRMADA], loja: { ...LOJA, credito: 5 } })
    expect(texto(t)).toContain('Faltou crédito: a loja tem R$ 5,00 para dar')
    expect(acharBotao(t, 'Dar R$ 7,00')!.disabled).toBe(true)
  })

  it('sem compra esperando, a lista nem aparece', () => {
    const t = montar({ confirmadas: [] })
    expect(texto(t)).not.toContain('Compras para dar o troco')
  })

  // 🔴 O CASO COM CONFLITO: o mesmo cliente que acabou de usar troco volta a ser atendido. O banco recusa o valor
  // digitado; a tela nem oferece o campo e manda para a lista.
  it('o cliente com compra esperando troco NÃO ganha o campo de digitar o valor', () => {
    const t = montar({ cliente: CLIENTE, confirmadas: [CONFIRMADA] })
    expect(t.querySelector('input[aria-label="Valor da compra"]')).toBeNull()
    expect(acharBotao(t, 'Lançar')).toBeUndefined()
    expect(texto(t)).toContain('pagou parte da compra com troco')
    expect(texto(t)).toContain('Compras para dar o troco')
  })

  it('e a compra de OUTRO cliente não trava este: ele segue com o campo normal', () => {
    const t = montar({ cliente: CLIENTE, confirmadas: [{ ...CONFIRMADA, cliente_id: 'c2', cliente_nome: 'Beto' }] })
    expect(t.querySelector('input[aria-label="Valor da compra"]')).toBeTruthy()
  })

  it('o modo Cobrar continua livre mesmo com troco esperando (cobrar não dá troco)', () => {
    const t = montar({ cliente: CLIENTE, modo: 'cobrar', confirmadas: [CONFIRMADA] })
    expect(t.querySelector('input[aria-label="Valor da compra"]')).toBeTruthy()
    expect(t.querySelector('input[aria-label="Quanto em troco"]')).toBeTruthy()
  })
})

// --- D2 (0030): o estorno do troco quando a compra é devolvida -------------------------------------------

const TROCO: TrocoEstornavel = {
  lancamento_id: 'l9',
  em: '2026-12-08T10:00:00Z',
  cliente_nome: 'Ana do Clube',
  valor: 20,
  valor_compra: 200,
  pode_estornar: true,
  estornado_em: null,
  valor_devolvido: null,
  valor_absorvido: null,
  motivo: null,
}

describe('D2: compra devolvida, a loja estorna o troco', () => {
  it('lista os trocos dos últimos 30 dias, cada um com o seu botão "Estornar"', () => {
    const t = montar({ trocosEstornaveis: [TROCO, { ...TROCO, lancamento_id: 'l10', cliente_nome: 'Beto', valor: 5 }] })
    expect(texto(t)).toContain('Compra devolvida? Estorne o troco')
    expect(texto(t)).toContain('R$ 20,00 de troco numa compra de R$ 200,00')
    expect(botoes(t).filter((b) => b === 'Estornar')).toHaveLength(2)
  })

  it('sem troco nenhum para estornar, o cartão nem aparece', () => {
    expect(texto(montar({ trocosEstornaveis: [] }))).not.toContain('Compra devolvida?')
  })

  it('"Estornar" só abre o formulário daquele troco (ainda não mexe em dinheiro)', () => {
    const a = acoes()
    const t = montar({ trocosEstornaveis: [TROCO] }, a)
    acharBotao(t, 'Estornar')!.click()
    expect(a.abrirEstorno).toHaveBeenCalledWith('l9')
    expect(a.estornarTroco).not.toHaveBeenCalled()
  })

  it('com o formulário aberto: pede o motivo e só estorna ao confirmar, mandando o motivo digitado', () => {
    const a = acoes()
    const t = montar({ trocosEstornaveis: [TROCO], estornoAberto: 'l9' }, a)
    expect(t.querySelector('input[aria-label="Motivo do estorno"]')).toBeTruthy()
    digitar(t, 'Motivo do estorno', 'produto com defeito')
    acharBotao(t, 'Estornar R$ 20,00 de troco')!.click()
    expect(a.estornarTroco).toHaveBeenCalledWith('l9', 'produto com defeito')
    acharBotao(t, 'Voltar')!.click()
    expect(a.abrirEstorno).toHaveBeenCalledWith(null)
  })

  it('o formulário aberto é só do troco escolhido: o outro continua com o botão simples', () => {
    const t = montar({
      trocosEstornaveis: [TROCO, { ...TROCO, lancamento_id: 'l10', cliente_nome: 'Beto' }],
      estornoAberto: 'l9',
    })
    expect(t.querySelectorAll('input[aria-label="Motivo do estorno"]')).toHaveLength(1)
    expect(botoes(t).filter((b) => b === 'Estornar')).toHaveLength(1)
  })

  it('o troco já estornado mostra o resultado e o motivo, e NÃO oferece estornar de novo', () => {
    const t = montar({
      trocosEstornaveis: [
        { ...TROCO, pode_estornar: false, estornado_em: '2026-12-08', valor_devolvido: 15, valor_absorvido: 5, motivo: 'devolveu' },
      ],
      estornoAberto: 'l9',
    })
    expect(texto(t)).toContain('Estornado: Voltaram R$ 15,00 ao crédito da loja; R$ 5,00 o cliente já tinha gasto e a loja absorveu.')
    expect(texto(t)).toContain('Motivo: devolveu.')
    expect(botoes(t)).not.toContain('Estornar')
    expect(t.querySelector('input[aria-label="Motivo do estorno"]')).toBeNull()
  })

  it('a tela não usa a palavra proibida (a marca mora num lugar só)', () => {
    const t = montar({ trocosEstornaveis: [TROCO], estornoAberto: 'l9' })
    expect(texto(t).toLowerCase()).not.toMatch(/cash/)
  })
})
