// @vitest-environment jsdom
//
// O BALCÃO MONTADO DE VERDADE (a tela + o repositório da demonstração + o relógio), lido como o vendedor lê.
//
// Nasceu com a D1 (08/12): o balcão não tinha como saber que o cliente confirmou a cobrança no celular dele (nada o
// avisava), e sem isso o troco "só sobre o que foi pago" ficaria esperando um refresh. Agora ele olha de novo a cada
// 4 segundos enquanto há cobrança aberta, e só repinta quando mudou (repintar apaga o que o vendedor está digitando).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CARTEIRINHAS_DE_TESTE, criarDemonstracao, type Armazem } from '../demonstracao/repositorio'
import { montarBalcao } from './montar'

function armazemDeTeste(): Armazem {
  const m = new Map<string, string>()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) }
}

afterEach(() => {
  vi.useRealTimers()
})

/** A Ana com 35 de troco para gastar; a Padaria logada no balcão, com uma cobrança de 100 usando 30 aberta. */
async function cenaDaCobranca() {
  const a = armazemDeTeste()
  const cliente = criarDemonstracao('cliente', a)
  const loja = criarDemonstracao('loja', a)
  await cliente.entrarComo('ana@trocoprime.teste')
  await cliente.ativar()
  await loja.entrarComo('otica@trocoprime.teste')
  const ana = (await loja.lerCarteirinha(CARTEIRINHAS_DE_TESTE.ana))!
  await loja.darCashback(ana.cliente_id, 350, ana.validacao_id)
  await cliente.transferir(35)
  await loja.sair()
  await loja.entrarComo('padaria@trocoprime.teste')
  await loja.pedirPagamento(ana.cliente_id, 100, 30)
  return { cliente, loja, ana }
}

describe('o balcão olha de novo enquanto há cobrança esperando o cliente', () => {
  it('quando o cliente confirma no celular, a lista "Compras para dar o troco" aparece sozinha', async () => {
    vi.useFakeTimers()
    const { cliente, loja } = await cenaDaCobranca()
    const onde = document.createElement('div')
    const balcao = montarBalcao(onde, loja, { semCamera: true })
    await balcao.recarregar()
    expect(onde.textContent).toContain('Esperando o cliente confirmar')
    expect(onde.textContent).not.toContain('Compras para dar o troco')

    await cliente.confirmarCobranca((await cliente.lerMinhasCobrancas())[0].id)
    await vi.advanceTimersByTimeAsync(4100)

    expect(onde.textContent).toContain('Compras para dar o troco')
    expect(onde.textContent).toContain('pagou R$ 70,00')
    expect(onde.textContent).toContain('Ana Souza confirmou a cobrança')
    expect(onde.textContent).not.toContain('Esperando o cliente confirmar')
    balcao.desmontar()
  })

  it('o botão da lista dá o troco sobre o valor pago, sem digitar nada', async () => {
    vi.useFakeTimers()
    const { cliente, loja } = await cenaDaCobranca()
    const onde = document.createElement('div')
    const balcao = montarBalcao(onde, loja, { semCamera: true })
    await balcao.recarregar()
    await cliente.confirmarCobranca((await cliente.lerMinhasCobrancas())[0].id)
    await vi.advanceTimersByTimeAsync(4100)

    const creditoAntes = (await loja.lerMinhaLoja())!.credito
    const dar = [...onde.querySelectorAll('button')].find((b) => (b.textContent ?? '').startsWith('Dar R$ 7,00'))
    expect(dar).toBeTruthy() // 10% de 70
    dar!.click()
    await vi.advanceTimersByTimeAsync(10)

    expect((await loja.lerMinhaLoja())!.credito).toBe(creditoAntes - 7)
    expect(onde.textContent).not.toContain('Compras para dar o troco')
    expect(onde.textContent).toContain('só sobre o que foi pago')
    balcao.desmontar()
  })

  it('sem mudança, não repinta: o que o vendedor está digitando continua lá', async () => {
    vi.useFakeTimers()
    const { loja } = await cenaDaCobranca()
    const onde = document.createElement('div')
    const balcao = montarBalcao(onde, loja, { semCamera: true })
    await balcao.recarregar()
    await balcao.lerCodigo(CARTEIRINHAS_DE_TESTE.bruno)
    const campo = onde.querySelector<HTMLInputElement>('input[aria-label="Valor pago (já com o desconto)"]')!
    campo.value = '123'
    campo.dispatchEvent(new Event('input'))

    await vi.advanceTimersByTimeAsync(9000) // duas voltas do relógio, a cobrança continua aberta e igual

    expect(onde.querySelector<HTMLInputElement>('input[aria-label="Valor pago (já com o desconto)"]')!.value).toBe('123')
    balcao.desmontar()
  })

  it('depois de desmontar o balcão, o relógio para: ninguém pergunta mais nada ao banco', async () => {
    vi.useFakeTimers()
    const { loja } = await cenaDaCobranca()
    const onde = document.createElement('div')
    const balcao = montarBalcao(onde, loja, { semCamera: true })
    await balcao.recarregar()
    expect(vi.getTimerCount()).toBe(1) // o relógio das esperas
    balcao.desmontar()
    expect(vi.getTimerCount()).toBe(0) // e ele para: relógio solto vazaria a cada vez que a tela troca
    const olhar = vi.spyOn(loja, 'lerCobrancas')
    await vi.advanceTimersByTimeAsync(20000)
    expect(olhar).not.toHaveBeenCalled()
  })

  it('sem cobrança aberta, o relógio não pergunta nada (balcão parado não gasta rede)', async () => {
    vi.useFakeTimers()
    const a = armazemDeTeste()
    const loja = criarDemonstracao('loja', a)
    await loja.entrarComo('padaria@trocoprime.teste')
    const onde = document.createElement('div')
    const balcao = montarBalcao(onde, loja, { semCamera: true })
    await balcao.recarregar()
    const olhar = vi.spyOn(loja, 'lerCobrancas')
    await vi.advanceTimersByTimeAsync(20000)
    expect(olhar).not.toHaveBeenCalled()
    balcao.desmontar()
  })
})

describe('D2: o estorno, no balcão montado de verdade', () => {
  /** A Ótica logada no balcão, com 35 de troco que ela acabou de dar à Ana. */
  async function cenaDoEstorno() {
    const a = armazemDeTeste()
    const cliente = criarDemonstracao('cliente', a)
    const loja = criarDemonstracao('loja', a)
    await cliente.entrarComo('ana@trocoprime.teste')
    await cliente.ativar()
    await loja.entrarComo('otica@trocoprime.teste')
    const ana = (await loja.lerCarteirinha(CARTEIRINHAS_DE_TESTE.ana))!
    await loja.darCashback(ana.cliente_id, 350, ana.validacao_id)
    const onde = document.createElement('div')
    const balcao = montarBalcao(onde, loja, { semCamera: true })
    await balcao.recarregar()
    return { cliente, loja, onde, balcao }
  }
  const botao = (onde: HTMLElement, parte: string) =>
    [...onde.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes(parte))

  it('abre o formulário, pede o motivo e estorna: o recado diz quanto voltou e a lista mostra o resultado', async () => {
    vi.useFakeTimers()
    const { cliente, loja, onde, balcao } = await cenaDoEstorno()
    expect(onde.textContent).toContain('Compra devolvida? Estorne o troco')
    const credito = (await loja.lerMinhaLoja())!.credito

    botao(onde, 'Estornar')!.click()
    await vi.advanceTimersByTimeAsync(10)
    const motivo = onde.querySelector<HTMLInputElement>('input[aria-label="Motivo do estorno"]')!
    expect(motivo).toBeTruthy()
    motivo.value = 'produto com defeito'
    botao(onde, 'Estornar R$ 35,00 de troco')!.click()
    await vi.advanceTimersByTimeAsync(10)

    expect((await loja.lerMinhaLoja())!.credito).toBe(credito + 35)
    expect((await cliente.lerCarteira())!.acumulado).toBe(0)
    expect(onde.textContent).toContain('estorno feito. Voltaram R$ 35,00 ao crédito da loja')
    expect(onde.textContent).toContain('Estornado: Voltaram R$ 35,00')
    expect(onde.textContent).toContain('Motivo: produto com defeito')
    expect(onde.querySelector('input[aria-label="Motivo do estorno"]')).toBeNull()
    balcao.desmontar()
  })

  it('sem motivo, a frase do banco aparece na tela, o formulário continua aberto e nada se mexe', async () => {
    vi.useFakeTimers()
    const { loja, onde, balcao } = await cenaDoEstorno()
    const credito = (await loja.lerMinhaLoja())!.credito

    botao(onde, 'Estornar')!.click()
    await vi.advanceTimersByTimeAsync(10)
    botao(onde, 'Estornar R$ 35,00 de troco')!.click()
    await vi.advanceTimersByTimeAsync(10)

    expect(onde.textContent).toContain('motivo do estorno')
    expect(onde.querySelector('input[aria-label="Motivo do estorno"]')).toBeTruthy()
    expect((await loja.lerMinhaLoja())!.credito).toBe(credito)
    balcao.desmontar()
  })

  it('"Voltar" fecha o formulário sem estornar', async () => {
    vi.useFakeTimers()
    const { loja, onde, balcao } = await cenaDoEstorno()
    const credito = (await loja.lerMinhaLoja())!.credito
    botao(onde, 'Estornar')!.click()
    await vi.advanceTimersByTimeAsync(10)
    botao(onde, 'Voltar')!.click()
    await vi.advanceTimersByTimeAsync(10)
    expect(onde.querySelector('input[aria-label="Motivo do estorno"]')).toBeNull()
    expect(botao(onde, 'Estornar')).toBeTruthy()
    expect((await loja.lerMinhaLoja())!.credito).toBe(credito)
    balcao.desmontar()
  })

  it('onde o banco ainda não tem a 0030, a lista vem vazia e o balcão abre como antes', async () => {
    vi.useFakeTimers()
    const { loja } = await cenaDoEstorno()
    vi.spyOn(loja, 'lerTrocosEstornaveis').mockRejectedValue(new Error('function public.cash_balcao_trocos_estornaveis does not exist'))
    const onde = document.createElement('div')
    const balcao = montarBalcao(onde, loja, { semCamera: true })
    await balcao.recarregar()
    expect(onde.textContent).not.toContain('Compra devolvida?')
    // O resto do balcão abriu inteiro: o extrato foi lido (tem o troco que a Ótica deu) e não há erro na tela.
    expect(onde.textContent).not.toContain('Nada ainda')
    expect(onde.textContent).toContain('rendeu 35 de troco')
    expect(onde.textContent).not.toContain('does not exist') // o erro do banco não chega à tela
    balcao.desmontar()
  })

  // O mesmo cuidado da D1 (0029): onde o banco ainda não tem a lista das compras confirmadas, o balcão abre como antes.
  it('onde o banco ainda não tem a 0029, a lista das compras confirmadas vem vazia e o balcão abre como antes', async () => {
    vi.useFakeTimers()
    const { loja } = await cenaDoEstorno()
    vi.spyOn(loja, 'lerConfirmadas').mockRejectedValue(new Error('function public.cash_balcao_confirmadas does not exist'))
    const onde = document.createElement('div')
    const balcao = montarBalcao(onde, loja, { semCamera: true })
    await balcao.recarregar()
    expect(onde.textContent).not.toContain('Compras para dar o troco')
    expect(onde.textContent).not.toContain('Nada ainda')
    expect(onde.textContent).toContain('Compra devolvida? Estorne o troco')
    expect(onde.textContent).not.toContain('does not exist') // o erro do banco não chega à tela
    balcao.desmontar()
  })
})
