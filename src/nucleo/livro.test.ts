import { describe, expect, it } from 'vitest'
import {
  CONFIG_PADRAO,
  ErroDeRegra,
  PROMOCIONAL,
  avancarDias,
  cobrancasEsperandoTroco,
  confirmarPagamento,
  contaAcumulo,
  contaCredito,
  contaDisponivel,
  contaRecebido,
  contaRestrita,
  darCashback,
  darTrocoDaCobranca,
  depositar,
  descerParaGastar,
  dispensarTroco,
  distribuirPromocao,
  estadoVazio,
  estornarTroco,
  estornos,
  invarianteFecha,
  pedirPagamento,
  podeDescer,
  podeEstornar,
  prazoDoEstorno,
  reciclar,
  sacar,
  saldo,
  saldoTotal,
  somarDias,
  valorPagoDaCobranca,
  trocoFixoDaCompra,
  type Estado,
} from './livro'

const HOJE = '2026-09-14'

function cena(): Estado {
  const estado = estadoVazio(HOJE)
  estado.lojas = [
    { id: 'padaria', nome: 'Padaria da Esquina', cashbackPercentual: 10 },
    { id: 'pizzaria', nome: 'Pizzaria do Zé', cashbackPercentual: 20 },
  ]
  estado.clientes = [{ id: 'ana', nome: 'Ana', telefone: '+5531999990000' }]
  return estado
}

/** Paga direto, juntando os dois passos do balcão -- só para os testes que não são sobre a confirmação. */
function pagar(estado: Estado, lojaId: string, clienteId: string, compra: number, cash: number, chave?: string) {
  const pedido = pedirPagamento(estado, lojaId, clienteId, compra, cash)
  return confirmarPagamento(estado, pedido.id, chave)
}

describe('a invariante', () => {
  it('fecha no estado vazio', () => {
    expect(invarianteFecha(estadoVazio(HOJE))).toBe(true)
  })

  it('depósito cria cash e dinheiro em custódia na mesma medida', () => {
    const estado = cena()
    depositar(estado, 'padaria', 1000)
    expect(saldo(estado, contaCredito('padaria'))).toBe(1000)
    expect(estado.custodia).toBe(1000)
    expect(invarianteFecha(estado)).toBe(true)
  })

  it('continua fechando depois de uma volta completa do dinheiro', () => {
    const estado = cena()
    depositar(estado, 'padaria', 1000)
    depositar(estado, 'pizzaria', 500)
    // 10% de 600 na loja = 60 (sem o dobro desde 19/11; antes eram 300 com o dobro).
    darCashback(estado, 'padaria', 'ana', 600, { presencial: true })
    descerParaGastar(estado, 'ana', 60)
    pagar(estado, 'pizzaria', 'ana', 80, 60)
    sacar(estado, 'pizzaria', 40)
    avancarDias(estado, 400)
    expect(invarianteFecha(estado)).toBe(true)
  })
})

describe('cashback', () => {
  it('sai do crédito que o lojista já pagou -- não nasce do nada', () => {
    const estado = cena()
    depositar(estado, 'padaria', 100)
    darCashback(estado, 'padaria', 'ana', 200)

    expect(saldo(estado, contaCredito('padaria'))).toBe(80)
    expect(saldo(estado, contaAcumulo('ana'))).toBe(20)
    expect(saldoTotal(estado)).toBe(100)
  })

  it('sem o dobro (19/11): compra na loja rende o mesmo que pela internet, o percentual da loja', () => {
    const estado = cena()
    depositar(estado, 'padaria', 100)
    darCashback(estado, 'padaria', 'ana', 100, { presencial: true })
    const naLoja = saldo(estado, contaAcumulo('ana'))

    const outro = cena()
    depositar(outro, 'padaria', 100)
    darCashback(outro, 'padaria', 'ana', 100, { presencial: false })
    const naInternet = saldo(outro, contaAcumulo('ana'))

    expect(CONFIG_PADRAO.multiplicadorPresencial).toBe(1)
    expect(naLoja).toBe(naInternet)
  })

  it('recusa quando o lojista não tem crédito suficiente', () => {
    const estado = cena()
    depositar(estado, 'padaria', 5)
    expect(() => darCashback(estado, 'padaria', 'ana', 1000)).toThrow(ErroDeRegra)
    expect(invarianteFecha(estado)).toBe(true)
  })

  it('o saldo restrito fica numa conta separada, da loja que deu', () => {
    const estado = cena()
    depositar(estado, 'padaria', 100)
    darCashback(estado, 'padaria', 'ana', 100, { restrito: true })

    expect(saldo(estado, contaRestrita('ana', 'padaria'))).toBe(10)
    expect(saldo(estado, contaAcumulo('ana'))).toBe(0)
  })
})

describe('o gatilho e o relógio', () => {
  it('não deixa descer antes de juntar o gatilho', () => {
    const estado = cena()
    depositar(estado, 'padaria', 100)
    darCashback(estado, 'padaria', 'ana', 100) // 10, abaixo do gatilho de 30

    expect(podeDescer(estado, 'ana')).toBe(false)
    expect(() => descerParaGastar(estado, 'ana', 10)).toThrow(/o mínimo é 30/)
  })

  it('deixa o cliente escolher quanto desce, e só o que desceu ganha prazo curto', () => {
    const estado = cena()
    depositar(estado, 'padaria', 1000)
    darCashback(estado, 'padaria', 'ana', 1000) // 100 no acúmulo

    descerParaGastar(estado, 'ana', 30)

    expect(saldo(estado, contaDisponivel('ana'))).toBe(30)
    expect(saldo(estado, contaAcumulo('ana'))).toBe(70)

    const disponivel = estado.lotes.find((l) => l.conta === contaDisponivel('ana'))
    expect(disponivel?.venceEm).toBe(somarDias(HOJE, CONFIG_PADRAO.prazoGastoDias))
  })

  it('o que desceu e não foi gasto vence e vira fundo de promoção', () => {
    const estado = cena()
    depositar(estado, 'padaria', 1000)
    darCashback(estado, 'padaria', 'ana', 1000)
    descerParaGastar(estado, 'ana', 50)

    avancarDias(estado, CONFIG_PADRAO.prazoGastoDias + 1)

    expect(saldo(estado, contaDisponivel('ana'))).toBe(0)
    expect(saldo(estado, PROMOCIONAL)).toBe(50)
    expect(invarianteFecha(estado)).toBe(true)
  })

  it('o saldo restrito morre antes do saldo da rede', () => {
    const estado = cena()
    depositar(estado, 'padaria', 1000)
    darCashback(estado, 'padaria', 'ana', 500, { restrito: true }) // vence em 30
    darCashback(estado, 'padaria', 'ana', 500) // acúmulo, vence em 365

    avancarDias(estado, CONFIG_PADRAO.prazoRestritoDias + 1)

    expect(saldo(estado, contaRestrita('ana', 'padaria'))).toBe(0)
    expect(saldo(estado, contaAcumulo('ana'))).toBe(50)
  })

  it('o relógio não anda para trás', () => {
    const estado = cena()
    expect(() => avancarDias(estado, -1)).toThrow(ErroDeRegra)
  })
})

describe('pagamento no balcão', () => {
  it('só move dinheiro depois que o cliente confirma', () => {
    const estado = cena()
    depositar(estado, 'padaria', 1000)
    darCashback(estado, 'padaria', 'ana', 1000)
    descerParaGastar(estado, 'ana', 100)

    const pedido = pedirPagamento(estado, 'pizzaria', 'ana', 80, 50)
    expect(saldo(estado, contaDisponivel('ana'))).toBe(100)
    expect(estado.pagamentosPendentes).toHaveLength(1)

    confirmarPagamento(estado, pedido.id)
    expect(saldo(estado, contaDisponivel('ana'))).toBe(50)
    expect(saldo(estado, contaRecebido('pizzaria'))).toBe(50)
    expect(estado.pagamentosPendentes).toHaveLength(0)
  })

  it('guarda o valor da compra junto -- é daqui que sai o painel do lojista', () => {
    const estado = cena()
    depositar(estado, 'padaria', 1000)
    darCashback(estado, 'padaria', 'ana', 1000)
    descerParaGastar(estado, 'ana', 100)

    const lancamento = pagar(estado, 'pizzaria', 'ana', 80, 50)

    expect(lancamento.valorCompra).toBe(80)
    expect(lancamento.valor).toBe(50)
  })

  it('gasta primeiro o restrito da própria loja, depois o da rede', () => {
    const estado = cena()
    depositar(estado, 'padaria', 1000)
    darCashback(estado, 'padaria', 'ana', 200, { restrito: true }) // 20 restritos na padaria
    darCashback(estado, 'padaria', 'ana', 1000) // 100 no acúmulo
    descerParaGastar(estado, 'ana', 100)

    pagar(estado, 'padaria', 'ana', 60, 30)

    expect(saldo(estado, contaRestrita('ana', 'padaria'))).toBe(0)
    expect(saldo(estado, contaDisponivel('ana'))).toBe(90)
  })

  it('o restrito de uma loja não vale na outra', () => {
    const estado = cena()
    depositar(estado, 'padaria', 1000)
    darCashback(estado, 'padaria', 'ana', 500, { restrito: true }) // 50 restritos na padaria

    expect(() => pedirPagamento(estado, 'pizzaria', 'ana', 100, 50)).toThrow(ErroDeRegra)
  })

  it('aceita pagar a compra inteira em cash -- a loja da rede não pode restringir', () => {
    const estado = cena()
    depositar(estado, 'padaria', 1000)
    darCashback(estado, 'padaria', 'ana', 1000)
    descerParaGastar(estado, 'ana', 100)

    const lancamento = pagar(estado, 'pizzaria', 'ana', 30, 30)

    expect(lancamento.valor).toBe(30)
    expect(saldo(estado, contaRecebido('pizzaria'))).toBe(30)
  })

  it('não deixa pagar mais cash do que o valor da compra', () => {
    const estado = cena()
    depositar(estado, 'padaria', 1000)
    darCashback(estado, 'padaria', 'ana', 1000)
    descerParaGastar(estado, 'ana', 100)

    expect(() => pedirPagamento(estado, 'pizzaria', 'ana', 30, 60)).toThrow(ErroDeRegra)
  })

  it('não deixa gastar o que está travado no acúmulo', () => {
    const estado = cena()
    depositar(estado, 'padaria', 1000)
    darCashback(estado, 'padaria', 'ana', 1000) // 100, tudo no acúmulo

    expect(() => pedirPagamento(estado, 'pizzaria', 'ana', 50, 50)).toThrow(ErroDeRegra)
  })
})

describe('saque e reciclagem', () => {
  it('a taxa vira fundo de promoção e só o líquido sai da custódia', () => {
    const estado = cena()
    depositar(estado, 'padaria', 1000)
    darCashback(estado, 'padaria', 'ana', 1000)
    descerParaGastar(estado, 'ana', 100)
    pagar(estado, 'pizzaria', 'ana', 200, 100)

    const antes = estado.custodia
    const { taxa, recebeEmReais } = sacar(estado, 'pizzaria', 100)

    expect(taxa).toBe(5)
    expect(recebeEmReais).toBe(95)
    expect(saldo(estado, PROMOCIONAL)).toBe(5)
    expect(estado.custodia).toBe(antes - 95)
    expect(invarianteFecha(estado)).toBe(true)
  })

  it('não deixa sacar mais do que recebeu de clientes', () => {
    const estado = cena()
    depositar(estado, 'padaria', 1000)
    expect(() => sacar(estado, 'padaria', 100)).toThrow(ErroDeRegra)
  })

  it('crédito depositado não vira saque por acidente', () => {
    const estado = cena()
    depositar(estado, 'padaria', 500)
    expect(saldo(estado, contaRecebido('padaria'))).toBe(0)
    expect(() => sacar(estado, 'padaria', 1)).toThrow(ErroDeRegra)
  })

  it('reciclar devolve ao crédito sem cobrar taxa', () => {
    const estado = cena()
    depositar(estado, 'padaria', 1000)
    darCashback(estado, 'padaria', 'ana', 1000)
    descerParaGastar(estado, 'ana', 100)
    pagar(estado, 'pizzaria', 'ana', 200, 100)

    reciclar(estado, 'pizzaria', 100)

    expect(saldo(estado, contaCredito('pizzaria'))).toBe(100)
    expect(saldo(estado, contaRecebido('pizzaria'))).toBe(0)
    expect(saldo(estado, PROMOCIONAL)).toBe(0)
  })
})

describe('idempotência (o balcão com sinal ruim)', () => {
  it('o mesmo cashback enviado duas vezes só conta uma', () => {
    const estado = cena()
    depositar(estado, 'padaria', 1000)

    darCashback(estado, 'padaria', 'ana', 100, { chave: 'venda-123' })
    darCashback(estado, 'padaria', 'ana', 100, { chave: 'venda-123' })

    expect(saldo(estado, contaAcumulo('ana'))).toBe(10)
    expect(estado.lancamentos.filter((l) => l.tipo === 'cashback')).toHaveLength(1)
  })

  it('o mesmo depósito enviado duas vezes não dobra a custódia', () => {
    const estado = cena()
    depositar(estado, 'padaria', 1000, 'pix-abc')
    depositar(estado, 'padaria', 1000, 'pix-abc')

    expect(estado.custodia).toBe(1000)
    expect(invarianteFecha(estado)).toBe(true)
  })

  it('o mesmo pagamento confirmado duas vezes não cobra dobrado', () => {
    const estado = cena()
    depositar(estado, 'padaria', 1000)
    darCashback(estado, 'padaria', 'ana', 1000)
    descerParaGastar(estado, 'ana', 100)

    const pedido = pedirPagamento(estado, 'pizzaria', 'ana', 80, 50)
    confirmarPagamento(estado, pedido.id, 'pag-xyz')
    confirmarPagamento(estado, pedido.id, 'pag-xyz')

    expect(saldo(estado, contaDisponivel('ana'))).toBe(50)
  })
})

describe('promoção da rede', () => {
  it('sai do fundo, que tem lastro', () => {
    const estado = cena()
    depositar(estado, 'padaria', 1000)
    darCashback(estado, 'padaria', 'ana', 1000)
    descerParaGastar(estado, 'ana', 100)
    avancarDias(estado, CONFIG_PADRAO.prazoGastoDias + 1) // os 100 vencem e viram fundo

    distribuirPromocao(estado, 'ana', 40)

    expect(saldo(estado, PROMOCIONAL)).toBe(60)
    expect(saldo(estado, contaAcumulo('ana'))).toBe(40)
    expect(invarianteFecha(estado)).toBe(true)
  })

  it('não deixa distribuir mais do que o fundo tem -- cash sem dinheiro atrás é saque que não acontece', () => {
    const estado = cena()
    depositar(estado, 'padaria', 1000)
    expect(() => distribuirPromocao(estado, 'ana', 50)).toThrow(/depositar dinheiro de verdade/)
  })
})

describe('nenhum saldo fica negativo', () => {
  it('em nenhuma conta, depois de uma sequência longa de operações', () => {
    const estado = cena()
    depositar(estado, 'padaria', 800)
    depositar(estado, 'pizzaria', 400)

    for (let i = 0; i < 12; i++) {
      darCashback(estado, 'padaria', 'ana', 120, { presencial: i % 2 === 0 })
      if (podeDescer(estado, 'ana')) descerParaGastar(estado, 'ana', 30)
      try {
        pagar(estado, 'pizzaria', 'ana', 45, 20)
      } catch {
        // sem saldo liberado nesta volta -- é resposta válida, não erro do teste
      }
      avancarDias(estado, 5)
    }

    for (const lote of estado.lotes) expect(lote.valor).toBeGreaterThan(0)
    expect(invarianteFecha(estado)).toBe(true)
  })
})

// --- D1: o troco é só sobre o que foi PAGO (os mesmos casos de `supabase/testes/troco_so_sobre_o_pago.sql`) -----

describe('D1: o troco é só sobre o que foi pago', () => {
  /** A Ana com 40 de troco para gastar na pizzaria, e a pizzaria com crédito para dar. */
  function comTrocoParaGastar(): Estado {
    const estado = cena()
    depositar(estado, 'pizzaria', 1000)
    darCashback(estado, 'pizzaria', 'ana', 200, { presencial: true, restrito: true }) // 20% de 200 = 40, só da pizzaria
    return estado
  }

  /** Cobra e confirma: compra `compra`, `cash` de troco usado. */
  function cobrarEConfirmar(estado: Estado, compra: number, cash: number) {
    const pedido = pedirPagamento(estado, 'pizzaria', 'ana', compra, cash)
    confirmarPagamento(estado, pedido.id)
    return pedido
  }

  it('o valor pago é a compra menos o troco usado, nunca negativo', () => {
    expect(valorPagoDaCobranca(100, 30)).toBe(70)
    expect(valorPagoDaCobranca(40, 40)).toBe(0)
    expect(valorPagoDaCobranca(40.1, 40)).toBe(0.1)
  })

  it('a cobrança ainda não confirmada não espera troco nem dá troco', () => {
    const estado = comTrocoParaGastar()
    const pedido = pedirPagamento(estado, 'pizzaria', 'ana', 100, 30)
    expect(cobrancasEsperandoTroco(estado, 'pizzaria')).toHaveLength(0)
    expect(() => darTrocoDaCobranca(estado, 'pizzaria', pedido.id)).toThrow(/não encontrada/)
  })

  it('confirmada, espera o troco, e o troco sai sobre o valor pago (100 - 30 = 70)', () => {
    const estado = comTrocoParaGastar()
    const pedido = cobrarEConfirmar(estado, 100, 30)

    const esperando = cobrancasEsperandoTroco(estado, 'pizzaria')
    expect(esperando).toHaveLength(1)
    expect(valorPagoDaCobranca(esperando[0].valorCompra, esperando[0].valorEmCash)).toBe(70)

    const antes = saldo(estado, contaCredito('pizzaria'))
    const lancamento = darTrocoDaCobranca(estado, 'pizzaria', pedido.id)
    // 20% (a pizzaria) de 70 = 14: a compra do lançamento é 70, não 100.
    expect(lancamento.valorCompra).toBe(70)
    expect(lancamento.valor).toBe(14)
    expect(saldo(estado, contaCredito('pizzaria'))).toBe(antes - 14)
    expect(invarianteFecha(estado)).toBe(true)
  })

  it('pedir o troco da mesma cobrança de novo devolve o mesmo lançamento, sem dar outra vez', () => {
    const estado = comTrocoParaGastar()
    const pedido = cobrarEConfirmar(estado, 100, 30)
    const um = darTrocoDaCobranca(estado, 'pizzaria', pedido.id)
    const credito = saldo(estado, contaCredito('pizzaria'))
    const dois = darTrocoDaCobranca(estado, 'pizzaria', pedido.id)

    expect(dois.id).toBe(um.id)
    expect(saldo(estado, contaCredito('pizzaria'))).toBe(credito)
    expect(estado.lancamentos.filter((l) => l.tipo === 'cashback' && l.valorCompra === 70)).toHaveLength(1)
    expect(cobrancasEsperandoTroco(estado, 'pizzaria')).toHaveLength(0)
  })

  it('a cobrança guarda de onde veio o troco (é por aqui que o estorno acha a compra)', () => {
    const estado = comTrocoParaGastar()
    const pedido = cobrarEConfirmar(estado, 100, 30)
    const lancamento = darTrocoDaCobranca(estado, 'pizzaria', pedido.id)
    const guardada = estado.pagamentosConfirmados.find((p) => p.id === pedido.id)
    expect(guardada?.trocoLancamentoId).toBe(lancamento.id)
    expect(guardada?.trocoResolvidoEm).toBe(HOJE)
  })

  it('dispensar fecha a pendência sem mexer em dinheiro, e não se dá nem se dispensa depois', () => {
    const estado = comTrocoParaGastar()
    const pedido = cobrarEConfirmar(estado, 100, 30)
    const credito = saldo(estado, contaCredito('pizzaria'))

    dispensarTroco(estado, 'pizzaria', pedido.id)

    expect(saldo(estado, contaCredito('pizzaria'))).toBe(credito)
    expect(cobrancasEsperandoTroco(estado, 'pizzaria')).toHaveLength(0)
    expect(() => darTrocoDaCobranca(estado, 'pizzaria', pedido.id)).toThrow(/já decidiu não dar troco/)
    expect(() => dispensarTroco(estado, 'pizzaria', pedido.id)).toThrow(/já foi resolvido/)
  })

  it('a compra paga toda em troco não espera troco, e dar troco dela é recusado', () => {
    const estado = comTrocoParaGastar()
    const pedido = cobrarEConfirmar(estado, 40, 40)
    expect(cobrancasEsperandoTroco(estado, 'pizzaria')).toHaveLength(0)
    expect(() => darTrocoDaCobranca(estado, 'pizzaria', pedido.id)).toThrow(/toda em troco/)
  })

  it('a cobrança é da loja que cobrou: a outra loja não a vê nem a resolve', () => {
    const estado = comTrocoParaGastar()
    depositar(estado, 'padaria', 500)
    const pedido = cobrarEConfirmar(estado, 100, 30)

    expect(cobrancasEsperandoTroco(estado, 'padaria')).toHaveLength(0)
    expect(() => darTrocoDaCobranca(estado, 'padaria', pedido.id)).toThrow(/não encontrada/)
    expect(() => dispensarTroco(estado, 'padaria', pedido.id)).toThrow(/não encontrada/)
  })

  it('a espera dura o dia da confirmação: no dia seguinte a pendência some', () => {
    const estado = comTrocoParaGastar()
    cobrarEConfirmar(estado, 100, 30)
    expect(cobrancasEsperandoTroco(estado, 'pizzaria')).toHaveLength(1)
    avancarDias(estado, 1)
    expect(cobrancasEsperandoTroco(estado, 'pizzaria')).toHaveLength(0)
  })

  it('o mundo salvo antes da D1 (sem a lista das confirmadas) continua funcionando', () => {
    const estado = comTrocoParaGastar()
    delete (estado as Partial<Estado>).pagamentosConfirmados
    expect(cobrancasEsperandoTroco(estado, 'pizzaria')).toHaveLength(0)
    cobrarEConfirmar(estado, 100, 30)
    expect(cobrancasEsperandoTroco(estado, 'pizzaria')).toHaveLength(1)
  })
})

describe('D2: o estorno (o cliente devolve a compra)', () => {
  /** A padaria (10%) e a pizzaria (20%) com crédito para dar; a Ana sem nada. */
  function comLojasComCredito(): Estado {
    const estado = cena()
    depositar(estado, 'padaria', 2000)
    depositar(estado, 'pizzaria', 2000)
    return estado
  }

  it('o caso simples: o troco ainda está todo no "juntando" e volta inteiro ao crédito da loja', () => {
    const estado = comLojasComCredito()
    const credito = saldo(estado, contaCredito('padaria'))
    const troco = darCashback(estado, 'padaria', 'ana', 200, { presencial: true }) // 20

    const r = estornarTroco(estado, 'padaria', troco.id, 'o cliente devolveu a compra')

    expect(r.devolvido).toBe(20)
    expect(r.absorvido).toBe(0)
    expect(saldo(estado, contaAcumulo('ana'))).toBe(0)
    expect(saldo(estado, contaCredito('padaria'))).toBe(credito)
    expect(invarianteFecha(estado)).toBe(true)
  })

  it('fica no extrato como "estorno", com o motivo, e no registro dos estornos', () => {
    const estado = comLojasComCredito()
    const troco = darCashback(estado, 'padaria', 'ana', 200, { presencial: true })
    const r = estornarTroco(estado, 'padaria', troco.id, '  produto com defeito ')

    expect(r.lancamento?.tipo).toBe('estorno')
    expect(r.lancamento?.de).toBe('cliente:ana')
    expect(r.lancamento?.para).toBe(contaCredito('padaria'))
    expect(r.lancamento?.valor).toBe(20)
    expect(r.lancamento?.valorCompra).toBe(200)
    expect(r.lancamento?.descricao).toContain('produto com defeito')
    expect(estornos(estado)).toHaveLength(1)
    expect(estornos(estado)[0]).toMatchObject({
      lancamentoId: troco.id,
      valorTroco: 20,
      valorDevolvido: 20,
      valorAbsorvido: 0,
      motivo: 'produto com defeito',
      estornoLancamentoId: r.lancamento?.id,
    })
  })

  it('não se estorna o mesmo troco duas vezes', () => {
    const estado = comLojasComCredito()
    const troco = darCashback(estado, 'padaria', 'ana', 200, { presencial: true })
    estornarTroco(estado, 'padaria', troco.id, 'devolveu')
    const credito = saldo(estado, contaCredito('padaria'))

    expect(() => estornarTroco(estado, 'padaria', troco.id, 'devolveu de novo')).toThrow(/já foi estornado/)
    expect(saldo(estado, contaCredito('padaria'))).toBe(credito)
    expect(estornos(estado)).toHaveLength(1)
  })

  it('tira primeiro do "juntando" e depois do "liberado": 40 de troco, 30 já desceram', () => {
    const estado = comLojasComCredito()
    const troco = darCashback(estado, 'padaria', 'ana', 400, { presencial: true }) // 40
    descerParaGastar(estado, 'ana', 30)
    expect(saldo(estado, contaAcumulo('ana'))).toBe(10)
    expect(saldo(estado, contaDisponivel('ana'))).toBe(30)

    const r = estornarTroco(estado, 'padaria', troco.id, 'devolveu')

    expect(r.devolvido).toBe(40)
    expect(r.absorvido).toBe(0)
    expect(saldo(estado, contaAcumulo('ana'))).toBe(0)
    expect(saldo(estado, contaDisponivel('ana'))).toBe(0)
    expect(invarianteFecha(estado)).toBe(true)
  })

  it('o que o cliente já gastou, a loja absorve: o saldo dele não fica negativo e a outra loja não é cobrada', () => {
    const estado = comLojasComCredito()
    const troco = darCashback(estado, 'padaria', 'ana', 400, { presencial: true }) // 40
    descerParaGastar(estado, 'ana', 30)
    pagar(estado, 'pizzaria', 'ana', 25, 25) // gastou 25 na pizzaria: sobram 10 juntando + 5 liberado
    const recebidoPizzaria = saldo(estado, contaRecebido('pizzaria'))

    const r = estornarTroco(estado, 'padaria', troco.id, 'devolveu')

    expect(r.devolvido).toBe(15)
    expect(r.absorvido).toBe(25)
    expect(saldo(estado, contaAcumulo('ana'))).toBe(0)
    expect(saldo(estado, contaDisponivel('ana'))).toBe(0)
    expect(saldo(estado, contaRecebido('pizzaria'))).toBe(recebidoPizzaria) // o que virou recebido não se desfaz
    expect(estornos(estado)[0]).toMatchObject({ valorDevolvido: 15, valorAbsorvido: 25 })
    expect(r.lancamento?.descricao).toContain('a loja absorveu')
    expect(invarianteFecha(estado)).toBe(true)
  })

  it('se o cliente gastou tudo, fica registrado (a loja absorve os 40) mas não nasce lançamento de zero', () => {
    const estado = comLojasComCredito()
    const troco = darCashback(estado, 'padaria', 'ana', 400, { presencial: true }) // 40
    descerParaGastar(estado, 'ana', 40)
    pagar(estado, 'pizzaria', 'ana', 40, 40)
    const lancamentos = estado.lancamentos.length

    const r = estornarTroco(estado, 'padaria', troco.id, 'devolveu')

    expect(r.lancamento).toBeNull()
    expect(r.devolvido).toBe(0)
    expect(r.absorvido).toBe(40)
    expect(estado.lancamentos).toHaveLength(lancamentos)
    expect(estornos(estado)[0]).toMatchObject({ valorDevolvido: 0, valorAbsorvido: 40, estornoLancamentoId: undefined })
    expect(() => estornarTroco(estado, 'padaria', troco.id, 'de novo')).toThrow(/já foi estornado/)
  })

  it('a outra loja não estorna o meu troco, e depósito não é troco', () => {
    const estado = comLojasComCredito()
    const troco = darCashback(estado, 'padaria', 'ana', 200, { presencial: true })
    const deposito = estado.lancamentos.find((l) => l.tipo === 'deposito' && l.para === contaCredito('padaria'))!

    expect(() => estornarTroco(estado, 'pizzaria', troco.id, 'devolveu')).toThrow(/não é um troco dado por esta loja/)
    expect(() => estornarTroco(estado, 'padaria', deposito.id, 'devolveu')).toThrow(/não é um troco dado por esta loja/)
    expect(() => estornarTroco(estado, 'padaria', 'nao-existe', 'devolveu')).toThrow(/não é um troco dado por esta loja/)
    expect(saldo(estado, contaAcumulo('ana'))).toBe(20)
    expect(estornos(estado)).toHaveLength(0)
  })

  it('o prazo é de 30 dias: com 31 a loja é mandada à administração; com 29 ainda dá', () => {
    const velho = comLojasComCredito()
    const trocoVelho = darCashback(velho, 'padaria', 'ana', 200, { presencial: true })
    avancarDias(velho, 31)
    expect(podeEstornar(velho, 'padaria', trocoVelho.id)).toBe(false)
    expect(() => estornarTroco(velho, 'padaria', trocoVelho.id, 'devolveu')).toThrow(/vale até 30 dias/)
    expect(saldo(velho, contaAcumulo('ana'))).toBe(20)

    const novo = comLojasComCredito()
    const trocoNovo = darCashback(novo, 'padaria', 'ana', 200, { presencial: true })
    avancarDias(novo, 29)
    expect(podeEstornar(novo, 'padaria', trocoNovo.id)).toBe(true)
    expect(estornarTroco(novo, 'padaria', trocoNovo.id, 'devolveu').devolvido).toBe(20)
  })

  it('o prazo vem da configuração, e o mundo salvo sem o campo vale 30', () => {
    const estado = comLojasComCredito()
    expect(CONFIG_PADRAO.prazoEstornoDias).toBe(30)
    expect(prazoDoEstorno(estado)).toBe(30)

    // Mundo salvo antes de 08/12: sem o campo na configuração e sem a lista dos estornos.
    const salvo = JSON.parse(JSON.stringify(estado)) as Estado
    delete (salvo.config as Partial<typeof salvo.config>).prazoEstornoDias
    delete (salvo as Partial<Estado>).estornos
    expect(prazoDoEstorno(salvo)).toBe(30)
    expect(estornos(salvo)).toEqual([])

    estado.config.prazoEstornoDias = 7
    const troco = darCashback(estado, 'padaria', 'ana', 200, { presencial: true })
    avancarDias(estado, 8)
    expect(() => estornarTroco(estado, 'padaria', troco.id, 'devolveu')).toThrow(/vale até 7 dias/)
  })

  it('o motivo é obrigatório (de 3 a 200 letras) e a recusa não mexe em nada', () => {
    const estado = comLojasComCredito()
    const troco = darCashback(estado, 'padaria', 'ana', 200, { presencial: true })
    const credito = saldo(estado, contaCredito('padaria'))

    for (const motivo of ['', '  ', 'ab', 'x'.repeat(201)]) {
      expect(() => estornarTroco(estado, 'padaria', troco.id, motivo)).toThrow(/motivo do estorno/)
    }
    expect(saldo(estado, contaCredito('padaria'))).toBe(credito)
    expect(saldo(estado, contaAcumulo('ana'))).toBe(20)
    expect(estornos(estado)).toHaveLength(0)
    expect(estornarTroco(estado, 'padaria', troco.id, 'x'.repeat(200)).devolvido).toBe(20)
  })

  it('o troco restrito (vale só na loja) é tirado do restrito, e nunca do "juntando"', () => {
    const estado = comLojasComCredito()
    darCashback(estado, 'padaria', 'ana', 300, { presencial: true }) // 30 juntando (outra compra)
    const restrito = darCashback(estado, 'padaria', 'ana', 200, { presencial: true, restrito: true }) // 20 restrito

    const r = estornarTroco(estado, 'padaria', restrito.id, 'devolveu')

    expect(r.devolvido).toBe(20)
    expect(saldo(estado, contaRestrita('ana', 'padaria'))).toBe(0)
    expect(saldo(estado, contaAcumulo('ana'))).toBe(30) // o juntando de outra compra fica
    expect(invarianteFecha(estado)).toBe(true)
  })

  it('o restrito já gasto também é absorvido pela loja', () => {
    const estado = comLojasComCredito()
    const restrito = darCashback(estado, 'padaria', 'ana', 200, { presencial: true, restrito: true }) // 20
    pagar(estado, 'padaria', 'ana', 15, 15) // gastou 15 do restrito na própria padaria

    const r = estornarTroco(estado, 'padaria', restrito.id, 'devolveu')

    expect(r.devolvido).toBe(5)
    expect(r.absorvido).toBe(15)
  })

  it('só o troco da loja que emitiu: o da outra loja, no mesmo "juntando", não é tocado', () => {
    const estado = comLojasComCredito()
    const daPadaria = darCashback(estado, 'padaria', 'ana', 200, { presencial: true }) // 20
    darCashback(estado, 'pizzaria', 'ana', 50, { presencial: true }) // 10 da pizzaria
    expect(saldo(estado, contaAcumulo('ana'))).toBe(30)

    const r = estornarTroco(estado, 'padaria', daPadaria.id, 'devolveu')

    expect(r.devolvido).toBe(20)
    expect(saldo(estado, contaAcumulo('ana'))).toBe(10)
    expect(estado.lotes.find((l) => l.conta === contaAcumulo('ana'))?.emissor).toBe('pizzaria')
  })

  it('dos lotes mais novos para os mais velhos: estornar a compra de 20 deixa o lote de 30 inteiro', () => {
    for (const mesmoDia of [false, true]) {
      const estado = comLojasComCredito()
      darCashback(estado, 'padaria', 'ana', 300, { presencial: true }) // 30
      if (!mesmoDia) avancarDias(estado, 1)
      const nova = darCashback(estado, 'padaria', 'ana', 200, { presencial: true }) // 20

      const r = estornarTroco(estado, 'padaria', nova.id, 'devolveu a compra mais nova')

      expect(r.devolvido).toBe(20)
      const lotes = estado.lotes.filter((l) => l.conta === contaAcumulo('ana'))
      expect(lotes.map((l) => l.valor)).toEqual([30])
    }
  })

  it('o troco que já venceu não é "o que o cliente ainda tem"', () => {
    const estado = comLojasComCredito()
    const troco = darCashback(estado, 'padaria', 'ana', 200, { presencial: true })
    for (const lote of estado.lotes.filter((l) => l.conta === contaAcumulo('ana'))) lote.venceEm = somarDias(HOJE, -1)

    const r = estornarTroco(estado, 'padaria', troco.id, 'devolveu')

    expect(r.devolvido).toBe(0)
    expect(r.absorvido).toBe(20)
    expect(saldo(estado, contaAcumulo('ana'))).toBe(20) // o vencimento cuida dele (vai para o fundo)
  })

  it('o estorno parcial: o cliente tinha só parte do troco daquela loja', () => {
    const estado = comLojasComCredito()
    const troco = darCashback(estado, 'padaria', 'ana', 200, { presencial: true }) // 20
    // Ana gasta 12 do juntando? Não dá: o juntando só desce com o gatilho. Então tira o resto da conta à mão.
    const lote = estado.lotes.find((l) => l.conta === contaAcumulo('ana'))!
    lote.valor = 8
    estado.lotes.push({ id: 'lote-fora', conta: PROMOCIONAL, valor: 12, emissor: 'plataforma', venceEm: null, criadoEm: HOJE })

    const r = estornarTroco(estado, 'padaria', troco.id, 'devolveu')

    expect(r.devolvido).toBe(8)
    expect(r.absorvido).toBe(12)
    expect(r.devolvido + r.absorvido).toBe(20)
  })

  it('o toque duplo: a mesma chave devolve o mesmo resultado e o crédito sobe uma vez só', () => {
    const estado = comLojasComCredito()
    const troco = darCashback(estado, 'padaria', 'ana', 200, { presencial: true })
    const um = estornarTroco(estado, 'padaria', troco.id, 'devolveu', { chave: `estorno:${troco.id}` })
    const credito = saldo(estado, contaCredito('padaria'))
    const dois = estornarTroco(estado, 'padaria', troco.id, 'devolveu', { chave: `estorno:${troco.id}` })

    expect(dois.lancamento?.id).toBe(um.lancamento?.id)
    expect(dois).toMatchObject({ devolvido: 20, absorvido: 0 })
    expect(saldo(estado, contaCredito('padaria'))).toBe(credito)
    expect(estado.lancamentos.filter((l) => l.tipo === 'estorno')).toHaveLength(1)
    expect(estornos(estado)).toHaveLength(1)

    // A chave de OUTRA loja não devolve o resultado alheio: o troco não é dela, e é recusado.
    expect(() => estornarTroco(estado, 'pizzaria', troco.id, 'espiando', { chave: `estorno:${troco.id}` })).toThrow(
      /não é um troco dado por esta loja/,
    )
  })

  it('o crédito que voltou serve para dar troco de novo, e a conta da rede fecha sem lote zerado', () => {
    const estado = comLojasComCredito()
    const troco = darCashback(estado, 'padaria', 'ana', 400, { presencial: true })
    descerParaGastar(estado, 'ana', 30)
    estornarTroco(estado, 'padaria', troco.id, 'devolveu')

    expect(darCashback(estado, 'padaria', 'ana', 100, { presencial: true }).valor).toBe(10)
    expect(estado.lotes.every((l) => l.valor > 0)).toBe(true)
    expect(invarianteFecha(estado)).toBe(true)
  })

  it('a lista da loja: só diz que pode estornar o que é dela, está no prazo e ainda não foi estornado', () => {
    const estado = comLojasComCredito()
    const troco = darCashback(estado, 'padaria', 'ana', 200, { presencial: true })
    expect(podeEstornar(estado, 'padaria', troco.id)).toBe(true)
    expect(podeEstornar(estado, 'pizzaria', troco.id)).toBe(false)
    expect(podeEstornar(estado, 'padaria', 'nao-existe')).toBe(false)
    estornarTroco(estado, 'padaria', troco.id, 'devolveu')
    expect(podeEstornar(estado, 'padaria', troco.id)).toBe(false)
  })
})

describe('D3: pontos fixos por compra (o "10% + 5 pontos")', () => {
  /** A padaria (10%) com crédito e o fixo/mínimo que o teste pedir. */
  function padariaComFixo(fixo: number, minimo = 0): Estado {
    const estado = cena()
    depositar(estado, 'padaria', 2000)
    depositar(estado, 'pizzaria', 2000)
    estado.lojas[0].trocoFixo = fixo
    estado.lojas[0].compraMinimaDoTroco = minimo
    return estado
  }

  it('sem fixo nada muda: a compra de 200 a 10% rende 20 (a loja de antes, sem os campos)', () => {
    const estado = cena()
    depositar(estado, 'padaria', 2000)
    expect(darCashback(estado, 'padaria', 'ana', 200, { presencial: true }).valor).toBe(20)
    expect(estado.lancamentos.at(-1)?.descricao).not.toContain('fixos')
  })

  it('o fixo entra no MESMO lançamento: 200 a 10% + 5 = 25, uma linha só, tirada do crédito da loja', () => {
    const estado = padariaComFixo(5)
    const credito = saldo(estado, contaCredito('padaria'))
    const antes = estado.lancamentos.length

    const l = darCashback(estado, 'padaria', 'ana', 200, { presencial: true })

    expect(l.valor).toBe(25)
    expect(l.descricao).toContain('(5,00 fixos da loja)')
    expect(estado.lancamentos).toHaveLength(antes + 1)
    expect(saldo(estado, contaCredito('padaria'))).toBe(credito - 25)
    expect(saldo(estado, contaAcumulo('ana'))).toBe(25)
    expect(invarianteFecha(estado)).toBe(true)
  })

  it('sem mínimo, até a compra pequena ganha o fixo: 10% de 6 = 0,60 + 5 = 5,60', () => {
    const estado = padariaComFixo(5)
    expect(darCashback(estado, 'padaria', 'ana', 6, { presencial: true }).valor).toBe(5.6)
  })

  it('o troco inteiro nunca passa da compra: fixo 5 numa compra de 3 dá 3 (0,30 + 2,70)', () => {
    const estado = padariaComFixo(5)
    const l = darCashback(estado, 'padaria', 'ana', 3, { presencial: true })
    expect(l.valor).toBe(3)
    expect(l.descricao).toContain('(2,70 fixos da loja)')
    expect(invarianteFecha(estado)).toBe(true)
  })

  it('com mínimo de 50: abaixo dele só o percentual; EXATAMENTE nele o fixo entra', () => {
    const estado = padariaComFixo(5, 50)
    expect(darCashback(estado, 'padaria', 'ana', 40, { presencial: true }).valor).toBe(4)
    expect(darCashback(estado, 'padaria', 'ana', 49.99, { presencial: true }).valor).toBe(5)
    expect(darCashback(estado, 'padaria', 'ana', 50, { presencial: true }).valor).toBe(10)
  })

  it('o mínimo olha o valor PAGO (D1): pago 70 rende 7 + 5 = 12; pago 50 rende só 5', () => {
    const estado = padariaComFixo(5, 60)
    darCashback(estado, 'padaria', 'ana', 400, { presencial: true, restrito: true }) // 40 + 5 fixos = 45 de troco restrito
    const um = pedirPagamento(estado, 'padaria', 'ana', 100, 30)
    confirmarPagamento(estado, um.id)
    expect(darTrocoDaCobranca(estado, 'padaria', um.id).valor).toBe(12)
    const dois = pedirPagamento(estado, 'padaria', 'ana', 65, 15) // pago 65 - 15 = 50: abaixo do mínimo de 60
    confirmarPagamento(estado, dois.id)
    expect(darTrocoDaCobranca(estado, 'padaria', dois.id).valor).toBe(5)
  })

  it('o estorno da D2 cobre o fixo: o troco de 25 volta inteiro ao crédito da loja', () => {
    const estado = padariaComFixo(5)
    const credito = saldo(estado, contaCredito('padaria'))
    const l = darCashback(estado, 'padaria', 'ana', 200, { presencial: true })
    const r = estornarTroco(estado, 'padaria', l.id, 'devolveu')
    expect(r).toMatchObject({ devolvido: 25, absorvido: 0 })
    expect(saldo(estado, contaCredito('padaria'))).toBe(credito)
  })

  it('o fixo também precisa de crédito: 20 + 5 = 25 não cabe em 22 e nada mexe', () => {
    const estado = cena()
    depositar(estado, 'padaria', 22)
    estado.lojas[0].trocoFixo = 5
    expect(() => darCashback(estado, 'padaria', 'ana', 200, { presencial: true })).toThrow(/Saldo insuficiente/)
    expect(saldo(estado, contaCredito('padaria'))).toBe(22)
    expect(saldo(estado, contaAcumulo('ana'))).toBe(0)
    expect(darCashback(estado, 'padaria', 'ana', 100, { presencial: true }).valor).toBe(15)
    expect(saldo(estado, contaCredito('padaria'))).toBe(7)
  })

  it('o fixo não depende de presencial ou internet', () => {
    const estado = padariaComFixo(5)
    expect(darCashback(estado, 'padaria', 'ana', 200, { presencial: false }).valor).toBe(25)
  })

  it('a conta pura: trocoFixoDaCompra devolve só o fixo que cabe, e zero abaixo do mínimo', () => {
    const loja = { id: 'x', nome: 'X', cashbackPercentual: 10, trocoFixo: 5, compraMinimaDoTroco: 50 }
    expect(trocoFixoDaCompra(loja, 49.99, 5)).toBe(0)
    expect(trocoFixoDaCompra(loja, 50, 5)).toBe(5)
    expect(trocoFixoDaCompra({ ...loja, compraMinimaDoTroco: 0 }, 3, 0.3)).toBe(2.7)
    expect(trocoFixoDaCompra({ id: 'y', nome: 'Y', cashbackPercentual: 10 }, 100, 10)).toBe(0) // a loja de antes
  })
})
