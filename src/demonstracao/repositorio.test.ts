// A DEMONSTRAÇÃO (/beta) faz o caminho inteiro do dinheiro com as MESMAS regras do banco, cada papel com o seu login e
// os três olhando o mesmo mundo. É o teste que diz que o /beta não mente para quem testa.
import { describe, expect, it } from 'vitest'
import { CARTEIRINHAS_DE_TESTE, criarDemonstracao, type Armazem } from './repositorio'

function armazemDeTeste(): Armazem {
  const m = new Map<string, string>()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) }
}

function tres() {
  const a = armazemDeTeste()
  return { cliente: criarDemonstracao('cliente', a), loja: criarDemonstracao('loja', a), admin: criarDemonstracao('admin', a) }
}

describe('o caminho inteiro do dinheiro, no /beta', () => {
  it('ativar, ganhar troco, liberar, pagar na outra loja com a confirmação, sacar, e a conta fecha', async () => {
    const { cliente, loja, admin } = tres()

    // A Ana entra e ativa.
    await cliente.entrarComo('ana@trocoprime.teste')
    expect((await cliente.lerCarteira())!.aderiu).toBe(false)
    await cliente.ativar()
    expect((await cliente.lerCarteira())!.aderiu).toBe(true)

    // A Ótica (10%, só troco) lê a carteirinha da Ana e lança R$ 200: 20 de troco, sem dobro.
    await loja.entrarComo('otica@trocoprime.teste')
    const ana = await loja.lerCarteirinha(CARTEIRINHAS_DE_TESTE.ana)
    expect(ana!.nome).toBe('Ana Souza')
    await loja.darCashback(ana!.cliente_id, 200, ana!.validacao_id)
    const c1 = await cliente.lerCarteira()
    expect(c1!.acumulado).toBe(20)
    expect(c1!.falta_para_liberar).toBe(10)
    // 500 depositados, menos os 40 que o Bruno já tinha ganhado no começo, menos os 20 de agora.
    expect((await loja.lerMinhaLoja())!.credito).toBe(440)

    // Mais R$ 150: 35 juntados, libera os 35.
    const ana2 = await loja.lerCarteirinha(CARTEIRINHAS_DE_TESTE.ana)
    await loja.darCashback(ana2!.cliente_id, 150, ana2!.validacao_id)
    await cliente.transferir(35)
    expect((await cliente.lerCarteira())!.disponivel).toBe(35)

    // A Padaria cobra 30 numa compra de 80: só sai com a confirmação da Ana.
    await loja.sair()
    await loja.entrarComo('padaria@trocoprime.teste')
    const ana3 = await loja.lerCarteirinha(CARTEIRINHAS_DE_TESTE.ana)
    expect(ana3!.pode_usar_aqui).toBe(35)
    await loja.pedirPagamento(ana3!.cliente_id, 80, 30)
    expect((await cliente.lerCarteira())!.disponivel).toBe(35) // ainda não saiu
    const [cobranca] = await cliente.lerMinhasCobrancas()
    expect(cobranca.loja_nome).toBe('Padaria Pão Quente')
    await cliente.confirmarCobranca(cobranca.id)
    expect((await cliente.lerCarteira())!.disponivel).toBe(5)
    expect((await loja.lerMinhaLoja())!.recebido).toBe(30)

    // A Padaria pede o saque e o administrador paga: 5% vão para o fundo.
    await loja.pedirSaque(30)
    await admin.entrarComo('admin@trocoprime.teste')
    const [saque] = await admin.lerSaquesPedidos()
    await admin.pagarSaque(saque.id)
    const painel = await admin.lerPainel()
    expect(painel!.fecha).toBe(true)
    expect(painel!.fundo_de_promocao).toBe(1.5)
  })

  it('cada papel tem o seu login: a Ana no celular e a Padaria no balcão, ao mesmo tempo', async () => {
    const { cliente, loja } = tres()
    await cliente.entrarComo('ana@trocoprime.teste')
    await loja.entrarComo('padaria@trocoprime.teste')
    expect(cliente.contaAtual()!.nome).toBe('Ana Souza')
    expect(loja.contaAtual()!.nome).toBe('Padaria Pão Quente')
    expect((await loja.lerMinhaLoja())!.desconto_no_caixa).toBe(10)
  })
})

describe('as recusas, com os MESMOS códigos do banco', () => {
  it('quem não ativou não é atendido no balcão', async () => {
    const { loja } = tres()
    await loja.entrarComo('otica@trocoprime.teste')
    await expect(loja.lerCarteirinha(CARTEIRINHAS_DE_TESTE.ana)).rejects.toThrow('membro_nao_ativou')
  })

  it('liberar menos que 30 é recusado (abaixo_do_minimo); a cobrança não passa do valor da compra', async () => {
    const { cliente, loja } = tres()
    await cliente.entrarComo('bruno@trocoprime.teste')
    await expect(cliente.transferir(10)).rejects.toThrow('abaixo_do_minimo')
    await cliente.transferir(40)
    await loja.entrarComo('otica@trocoprime.teste')
    await expect(loja.pedirPagamento('bruno', 20, 30)).rejects.toThrow('cash_passa_da_compra')
  })

  it('quem não é administrador toma so_admin, e regras acima de 100% são recusadas', async () => {
    const { admin } = tres()
    await expect(admin.lerPainel()).rejects.toThrow('so_admin')
    await admin.entrarComo('ana@trocoprime.teste')
    await expect(admin.lerPainel()).rejects.toThrow('so_admin')
    await admin.sair()
    await admin.entrarComo('admin@trocoprime.teste')
    await expect(admin.salvarRegrasDaLoja('otica', 60, 50)).rejects.toThrow('regras_passam_de_100')
  })

  it('erro no meio não deixa o mundo pela metade', async () => {
    const { cliente, admin } = tres()
    await admin.entrarComo('admin@trocoprime.teste')
    const antes = await admin.lerPainel()
    await cliente.entrarComo('bruno@trocoprime.teste')
    await expect(cliente.transferir(999)).rejects.toThrow()
    expect(await admin.lerPainel()).toEqual(antes)
  })
})

describe('o administrador, na demonstração', () => {
  it('acha a loja pelo nome sem acento e vincula com as duas porcentagens', async () => {
    const { admin } = tres()
    await admin.entrarComo('admin@trocoprime.teste')
    const [acai] = await admin.buscarLojistas('acai')
    expect(acai.nome).toBe('Açaí da Praça')
    expect(acai.vinculada).toBe(false)
    const id = await admin.vincularLojista(acai.origem, acai.origem_id, 15)
    await admin.salvarRegrasDaLoja(id, 15, 5)
    const loja = (await admin.lerLojasDoAdmin()).find((l) => l.loja_id === id)!
    expect(loja.cashback_percentual).toBe(15)
    expect(loja.desconto_no_caixa).toBe(5)
    expect((await admin.buscarLojistas('acai'))[0].vinculada).toBe(true)
  })

  it('"Passar 30 dias" vence o troco liberado e manda para o fundo; recomeçar volta ao começo', async () => {
    const { cliente, admin } = tres()
    await cliente.entrarComo('bruno@trocoprime.teste')
    await cliente.transferir(40)
    expect(cliente.passarDias(31)).toBeGreaterThan(0)
    expect((await cliente.lerCarteira())!.disponivel).toBe(0)
    await admin.entrarComo('admin@trocoprime.teste')
    expect((await admin.lerPainel())!.fundo_de_promocao).toBe(40)
    admin.recomecar()
    expect(await admin.estaLogado()).toBe(false)
    await admin.entrarComo('admin@trocoprime.teste')
    expect((await admin.lerPainel())!.fundo_de_promocao).toBe(0)
  })
})

describe('D1 no /beta: o troco é só sobre o que foi pago', () => {
  /** A Ana ativa, junta 35 na Ótica e libera: tem 35 de troco para gastar em qualquer loja. */
  async function anaComTroco() {
    const t = tres()
    await t.cliente.entrarComo('ana@trocoprime.teste')
    await t.cliente.ativar()
    await t.loja.entrarComo('otica@trocoprime.teste')
    const ana = await t.loja.lerCarteirinha(CARTEIRINHAS_DE_TESTE.ana)
    await t.loja.darCashback(ana!.cliente_id, 350, ana!.validacao_id) // 10% = 35
    await t.cliente.transferir(35)
    await t.loja.sair()
    await t.loja.entrarComo('padaria@trocoprime.teste')
    return t
  }

  it('confirmada a cobrança (100 com 30 de troco), o troco sai sobre 70 e o valor digitado é recusado', async () => {
    const { cliente, loja } = await anaComTroco()
    const ana = (await loja.lerCarteirinha(CARTEIRINHAS_DE_TESTE.ana))!
    await loja.pedirPagamento(ana.cliente_id, 100, 30)
    expect(await loja.lerConfirmadas()).toHaveLength(0) // ainda não confirmou
    const [cobranca] = await cliente.lerMinhasCobrancas()
    await cliente.confirmarCobranca(cobranca.id)

    const [espera] = await loja.lerConfirmadas()
    expect(espera.valor_pago).toBe(70)
    expect(espera.cliente_id).toBe(ana.cliente_id)

    // O número digitado é recusado, com o MESMO código do banco.
    await expect(loja.darCashback(ana.cliente_id, 100, ana.validacao_id)).rejects.toThrow('troco_da_cobranca_pendente')

    const antes = (await loja.lerMinhaLoja())!.credito
    const acumuladoAntes = (await cliente.lerCarteira())!.acumulado
    await loja.darTrocoDaCobranca(espera.id)
    // 10% de 70 = 7: sai do crédito da loja e entra no "juntando" da Ana.
    expect((await loja.lerMinhaLoja())!.credito).toBe(antes - 7)
    expect((await cliente.lerCarteira())!.acumulado).toBe(acumuladoAntes + 7)
    expect(await loja.lerConfirmadas()).toHaveLength(0)

    // Resolvida a compra, o valor digitado volta a valer.
    await loja.darCashback(ana.cliente_id, 100, ana.validacao_id)
    expect((await loja.lerMinhaLoja())!.credito).toBe(antes - 7 - 10)
  })

  it('pedir o troco da mesma cobrança de novo não dá outra vez; dispensar não mexe em dinheiro', async () => {
    const { cliente, loja } = await anaComTroco()
    const ana = (await loja.lerCarteirinha(CARTEIRINHAS_DE_TESTE.ana))!
    await loja.pedirPagamento(ana.cliente_id, 100, 30)
    await cliente.confirmarCobranca((await cliente.lerMinhasCobrancas())[0].id)
    const [espera] = await loja.lerConfirmadas()

    await loja.darTrocoDaCobranca(espera.id)
    const credito = (await loja.lerMinhaLoja())!.credito
    await loja.darTrocoDaCobranca(espera.id) // o toque duplo
    expect((await loja.lerMinhaLoja())!.credito).toBe(credito)

    await loja.pedirPagamento(ana.cliente_id, 20, 5)
    await cliente.confirmarCobranca((await cliente.lerMinhasCobrancas())[0].id)
    const [outra] = await loja.lerConfirmadas()
    await loja.dispensarTroco(outra.id)
    expect((await loja.lerMinhaLoja())!.credito).toBe(credito)
    expect(await loja.lerConfirmadas()).toHaveLength(0)
    await expect(loja.darTrocoDaCobranca(outra.id)).rejects.toThrow(/já decidiu não dar troco/)
  })

  it('a compra paga toda em troco não espera troco; a pendência dura o dia da confirmação', async () => {
    const { cliente, loja } = await anaComTroco()
    const ana = (await loja.lerCarteirinha(CARTEIRINHAS_DE_TESTE.ana))!
    await loja.pedirPagamento(ana.cliente_id, 30, 30)
    await cliente.confirmarCobranca((await cliente.lerMinhasCobrancas())[0].id)
    expect(await loja.lerConfirmadas()).toHaveLength(0)
    // ...e o valor digitado segue livre: não há o que dar sobre o troco inteiro.
    await loja.darCashback(ana.cliente_id, 50, ana.validacao_id)

    await loja.pedirPagamento(ana.cliente_id, 5, 5 - 1)
    await cliente.confirmarCobranca((await cliente.lerMinhasCobrancas())[0].id)
    expect(await loja.lerConfirmadas()).toHaveLength(1)
    loja.passarDias(1)
    expect(await loja.lerConfirmadas()).toHaveLength(0)
  })

  it('o mundo salvo antes da D1 abre normalmente (a lista das confirmadas nasce vazia)', async () => {
    const a = armazemDeTeste()
    const antes = criarDemonstracao('loja', a)
    await antes.entrarComo('padaria@trocoprime.teste')
    expect(await antes.lerConfirmadas()).toHaveLength(0)
    const m = JSON.parse(a.getItem('trocoprime:demonstracao:v1')!)
    delete m.livro.pagamentosConfirmados
    a.setItem('trocoprime:demonstracao:v1', JSON.stringify(m))
    const depois = criarDemonstracao('loja', a)
    expect(await depois.lerConfirmadas()).toHaveLength(0)
  })
})
