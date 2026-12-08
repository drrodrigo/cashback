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

  it('acha a loja pelo nome COMO ELE ESCREVE: junto, separado, com hífen ou pelo endereço (0032)', async () => {
    const { admin } = tres()
    await admin.entrarComo('admin@trocoprime.teste')
    // O caso dele (08/12): "Variedadesdanet", junto, tem de achar "Variedades da NET".
    expect((await admin.buscarLojistas('Variedadesdanet')).map((a) => a.nome)).toEqual(['Variedades da NET'])
    // As filiais: o nome é escrito de dois jeitos ("Filial 1" e "- Filial 2") e a busca acha as duas.
    expect((await admin.buscarLojistas('Bar do Cris')).map((a) => a.nome).sort()).toEqual([
      'Bar do Cris - Filial 2',
      'Bar do Cris Filial 1',
    ])
    expect((await admin.buscarLojistas('bardocris')).length).toBe(2)
    expect((await admin.buscarLojistas('bardocris filial 2')).map((a) => a.nome)).toEqual(['Bar do Cris - Filial 2'])
    // O endereço da loja (o "contato") só casa sem o hífen, como no banco.
    expect((await admin.buscarLojistas('bardocris-2')).map((a) => a.nome)).toEqual(['Bar do Cris - Filial 2'])
    // Maiúscula, acento e espaço de sobra não atrapalham.
    expect((await admin.buscarLojistas('  AÇAÍ   da praça ')).map((a) => a.nome)).toEqual(['Açaí da Praça'])
  })

  it('o mínimo de 3 conta letras e números, não espaços nem pontuação (0032)', async () => {
    const { admin } = tres()
    await admin.entrarComo('admin@trocoprime.teste')
    expect(await admin.buscarLojistas('ot')).toEqual([])
    expect(await admin.buscarLojistas('o - t')).toEqual([])
    expect(await admin.buscarLojistas(' - - - ')).toEqual([])
    expect((await admin.buscarLojistas('o t i')).length).toBeGreaterThan(0)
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

describe('D2 no /beta: a compra devolvida, a loja estorna o troco', () => {
  /** A Ana ativa; a Ótica (10%) lança 350 e dá 35 de troco, que ficam juntando. */
  async function anaComTrocoDaOtica() {
    const t = tres()
    await t.cliente.entrarComo('ana@trocoprime.teste')
    await t.cliente.ativar()
    await t.loja.entrarComo('otica@trocoprime.teste')
    const ana = (await t.loja.lerCarteirinha(CARTEIRINHAS_DE_TESTE.ana))!
    await t.loja.darCashback(ana.cliente_id, 350, ana.validacao_id)
    return { ...t, ana }
  }

  it('o troco do "juntando" volta inteiro ao crédito da loja, com o motivo, e a lista mostra o resultado', async () => {
    const { cliente, loja } = await anaComTrocoDaOtica()
    const [troco] = await loja.lerTrocosEstornaveis()
    expect(troco).toMatchObject({ valor: 35, valor_compra: 350, pode_estornar: true, cliente_nome: 'Ana Souza' })
    const credito = (await loja.lerMinhaLoja())!.credito

    const r = await loja.estornarTroco(troco.lancamento_id, 'produto devolvido')

    expect(r).toEqual({ devolvido: 35, absorvido: 0 })
    expect((await loja.lerMinhaLoja())!.credito).toBe(credito + 35)
    expect((await cliente.lerCarteira())!.acumulado).toBe(0)
    const [depois] = await loja.lerTrocosEstornaveis()
    expect(depois).toMatchObject({ pode_estornar: false, valor_devolvido: 35, valor_absorvido: 0, motivo: 'produto devolvido' })
    // O cliente vê o estorno no extrato dele (como no banco: `like 'cliente:<id>%'`).
    expect((await cliente.lerExtrato()).some((l) => l.tipo === 'estorno' && l.descricao.includes('produto devolvido'))).toBe(true)
  })

  it('o que a Ana já gastou, a Ótica absorve; o saldo dela não fica negativo', async () => {
    const { cliente, loja, ana } = await anaComTrocoDaOtica()
    await cliente.transferir(35)
    await loja.sair()
    await loja.entrarComo('padaria@trocoprime.teste')
    await loja.pedirPagamento(ana.cliente_id, 20, 20) // gastou 20 na padaria
    await cliente.confirmarCobranca((await cliente.lerMinhasCobrancas())[0].id)
    await loja.sair()
    await loja.entrarComo('otica@trocoprime.teste')
    const [troco] = await loja.lerTrocosEstornaveis()

    expect(await loja.estornarTroco(troco.lancamento_id, 'devolveu')).toEqual({ devolvido: 15, absorvido: 20 })
    const carteira = (await cliente.lerCarteira())!
    expect(carteira.acumulado).toBe(0)
    expect(carteira.disponivel).toBe(0)
  })

  it('as recusas (outra loja, sem motivo, depois do prazo) e o toque duplo, que não estorna de novo', async () => {
    const { loja, ana } = await anaComTrocoDaOtica()
    const [troco] = await loja.lerTrocosEstornaveis()

    await expect(loja.estornarTroco(troco.lancamento_id, '')).rejects.toThrow(/motivo do estorno/)
    await expect(loja.estornarTroco('lanc999', 'devolveu')).rejects.toThrow(/não é um troco dado por esta loja/)
    expect(await loja.estornarTroco(troco.lancamento_id, 'devolveu')).toMatchObject({ devolvido: 35 })
    // O toque duplo (a mesma chave) devolve o mesmo resultado e não mexe em nada outra vez, como no banco.
    const credito = (await loja.lerMinhaLoja())!.credito
    expect(await loja.estornarTroco(troco.lancamento_id, 'devolveu')).toEqual({ devolvido: 35, absorvido: 0 })
    expect((await loja.lerMinhaLoja())!.credito).toBe(credito)

    // A outra loja não vê nem estorna o troco da Ótica.
    await loja.sair()
    await loja.entrarComo('padaria@trocoprime.teste')
    expect(await loja.lerTrocosEstornaveis()).toHaveLength(0)
    await loja.darCashback(ana.cliente_id, 100, ana.validacao_id)
    await expect(loja.estornarTroco(troco.lancamento_id, 'devolveu')).rejects.toThrow(/não é um troco dado por esta loja/)

    // Depois de 30 dias o troco sai da lista e o estorno é recusado.
    const [novo] = await loja.lerTrocosEstornaveis()
    loja.passarDias(31)
    expect(await loja.lerTrocosEstornaveis()).toHaveLength(0)
    await expect(loja.estornarTroco(novo.lancamento_id, 'tarde demais')).rejects.toThrow(/vale até 30 dias/)
  })

  it('o mundo salvo antes da D2 abre normalmente (sem a lista dos estornos nem o prazo na configuração)', async () => {
    const a = armazemDeTeste()
    const antes = criarDemonstracao('loja', a)
    await antes.entrarComo('otica@trocoprime.teste')
    // Abre o mundo (ele nasce na primeira leitura). A Ótica já traz um troco de 40 dado ao Bruno.
    expect(await antes.lerTrocosEstornaveis()).toHaveLength(1)
    const m = JSON.parse(a.getItem('trocoprime:demonstracao:v1')!)
    delete m.livro.estornos
    delete m.livro.config.prazoEstornoDias
    a.setItem('trocoprime:demonstracao:v1', JSON.stringify(m))
    const depois = criarDemonstracao('loja', a)
    await depois.entrarComo('otica@trocoprime.teste')
    const [troco] = await depois.lerTrocosEstornaveis()
    expect(troco).toMatchObject({ cliente_nome: 'Bruno Lima', valor: 40, pode_estornar: true })
    // E o estorno funciona nele: o prazo vale 30 sem o campo na configuração.
    expect(await depois.estornarTroco(troco.lancamento_id, 'devolveu')).toMatchObject({ devolvido: 40, absorvido: 0 })
  })
})

describe('D3 no /beta: o troco fixo por compra ("10% + R$ 5")', () => {
  async function otica(t = tres()) {
    await t.admin.entrarComo('admin@trocoprime.teste')
    const idDaOtica = (await t.admin.lerLojasDoAdmin()).find((l) => l.nome.includes('tica'))!.loja_id
    return { ...t, idDaOtica }
  }

  it('a loja com fixo dá o percentual MAIS o fixo, e o cliente recebe o total', async () => {
    const { cliente, loja, admin, idDaOtica } = await otica()
    await admin.salvarRegrasDaLoja(idDaOtica, 10, 0, 5, 50)
    await cliente.entrarComo('ana@trocoprime.teste')
    await cliente.ativar()
    await loja.entrarComo('otica@trocoprime.teste')
    const minha = (await loja.lerMinhaLoja())!
    expect(minha).toMatchObject({ cashback_percentual: 10, troco_fixo: 5, compra_minima_do_troco: 50 })
    const credito = minha.credito
    const ana = (await loja.lerCarteirinha(CARTEIRINHAS_DE_TESTE.ana))!
    await loja.darCashback(ana.cliente_id, 200, ana.validacao_id)
    expect((await cliente.lerCarteira())!.acumulado).toBe(25)
    expect((await loja.lerMinhaLoja())!.credito).toBe(credito - 25)
  })

  it('abaixo do mínimo não leva o fixo', async () => {
    const { cliente, loja, admin, idDaOtica } = await otica()
    await admin.salvarRegrasDaLoja(idDaOtica, 10, 0, 5, 50)
    await cliente.entrarComo('ana@trocoprime.teste')
    await cliente.ativar()
    await loja.entrarComo('otica@trocoprime.teste')
    const ana = (await loja.lerCarteirinha(CARTEIRINHAS_DE_TESTE.ana))!
    await loja.darCashback(ana.cliente_id, 40, ana.validacao_id)
    expect((await cliente.lerCarteira())!.acumulado).toBe(4)
  })

  it('o estorno devolve o total (percentual + fixo) à loja', async () => {
    const { cliente, loja, admin, idDaOtica } = await otica()
    await admin.salvarRegrasDaLoja(idDaOtica, 10, 0, 5, 0)
    await cliente.entrarComo('ana@trocoprime.teste')
    await cliente.ativar()
    await loja.entrarComo('otica@trocoprime.teste')
    const ana = (await loja.lerCarteirinha(CARTEIRINHAS_DE_TESTE.ana))!
    await loja.darCashback(ana.cliente_id, 200, ana.validacao_id)
    const credito = (await loja.lerMinhaLoja())!.credito
    const [troco] = await loja.lerTrocosEstornaveis()
    expect(troco.valor).toBe(25)
    expect(await loja.estornarTroco(troco.lancamento_id, 'devolveu')).toEqual({ devolvido: 25, absorvido: 0 })
    expect((await loja.lerMinhaLoja())!.credito).toBe(credito + 25)
  })

  it('a porta de três valores (sem o fixo) não mexe no fixo que já estava', async () => {
    const { admin, idDaOtica } = await otica()
    await admin.salvarRegrasDaLoja(idDaOtica, 10, 0, 5, 50)
    await admin.salvarRegrasDaLoja(idDaOtica, 12, 0)
    const l = (await admin.lerLojasDoAdmin()).find((x) => x.loja_id === idDaOtica)!
    expect(l).toMatchObject({ cashback_percentual: 12, troco_fixo: 5, compra_minima_do_troco: 50 })
  })

  it('fixo zero zera também o mínimo', async () => {
    const { admin, idDaOtica } = await otica()
    await admin.salvarRegrasDaLoja(idDaOtica, 10, 0, 5, 50)
    await admin.salvarRegrasDaLoja(idDaOtica, 10, 0, 0, 80)
    const l = (await admin.lerLojasDoAdmin()).find((x) => x.loja_id === idDaOtica)!
    expect(l).toMatchObject({ troco_fixo: 0, compra_minima_do_troco: 0 })
  })

  it('recusas com os MESMOS códigos do banco: fixo fora da faixa, mínimo fora da faixa, fixo maior que o mínimo', async () => {
    const { admin, idDaOtica } = await otica()
    await expect(admin.salvarRegrasDaLoja(idDaOtica, 10, 0, 1001, 0)).rejects.toThrow('troco_fixo_invalido')
    await expect(admin.salvarRegrasDaLoja(idDaOtica, 10, 0, -1, 0)).rejects.toThrow('troco_fixo_invalido')
    await expect(admin.salvarRegrasDaLoja(idDaOtica, 10, 0, 5, 100001)).rejects.toThrow('compra_minima_invalida')
    await expect(admin.salvarRegrasDaLoja(idDaOtica, 10, 0, 10, 5)).rejects.toThrow('troco_fixo_passa_do_minimo')
    // Nada foi salvo pela metade.
    const l = (await admin.lerLojasDoAdmin()).find((x) => x.loja_id === idDaOtica)!
    expect(l).toMatchObject({ troco_fixo: 0, compra_minima_do_troco: 0 })
  })

  it('um mundo salvo antes da D3 (sem os campos do fixo) abre com fixo zero', async () => {
    const t = tres()
    await t.loja.entrarComo('otica@trocoprime.teste')
    const m = (await t.loja.lerMinhaLoja())!
    expect(m.troco_fixo).toBe(0)
    expect(m.compra_minima_do_troco).toBe(0)
  })
})
