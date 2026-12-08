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
