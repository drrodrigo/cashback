// @vitest-environment jsdom
//
// A TELA DO ADMINISTRADOR MONTADA DE VERDADE (a tela + o repositório da demonstração), lida como ele lê.
//
// Nasceu com a D3 (08/12): o troco fixo por compra é digitado na lista das lojas, passa pela tela, pelo repositório e
// chega na regra que o balcão da loja usa. Cada elo precisa estar de pé, senão o "10% + R$ 5" some no caminho.
import { describe, expect, it, vi } from 'vitest'
import { CARTEIRINHAS_DE_TESTE, criarDemonstracao, type Armazem } from '../demonstracao/repositorio'
import { montarAdmin } from './montar'

function armazemDeTeste(): Armazem {
  const m = new Map<string, string>()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) }
}

describe('D3: o administrador define o troco fixo pela tela, e a loja passa a dar', () => {
  async function cena() {
    vi.useFakeTimers()
    const a = armazemDeTeste()
    const admin = criarDemonstracao('admin', a)
    const loja = criarDemonstracao('loja', a)
    const cliente = criarDemonstracao('cliente', a)
    await admin.entrarComo('admin@trocoprime.teste')
    const onde = document.createElement('div')
    const tela = montarAdmin(onde, admin)
    await tela.recarregar()
    return { a, admin, loja, cliente, onde, tela }
  }
  const campo = (onde: HTMLElement, rotulo: string) => onde.querySelector<HTMLInputElement>(`input[aria-label="${rotulo}"]`)!
  const digitar = (c: HTMLInputElement, v: string) => {
    c.value = v
    c.dispatchEvent(new Event('input'))
  }
  const botao = (onde: HTMLElement, parte: string) =>
    [...onde.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes(parte))

  it('digita 5 de fixo e 50 de mínimo na Ótica, salva, e o balcão da Ótica já dá 10% + 5', async () => {
    const { admin, loja, cliente, onde, tela } = await cena()
    digitar(campo(onde, 'Troco fixo por compra de Ótica Visão'), '5')
    digitar(campo(onde, 'Compra mínima para o fixo de Ótica Visão'), '50')
    botao(onde, 'Salvar: 10% de troco + R$ 5,00 fixos (compras de R$ 50,00 ou mais)')!.click()
    await vi.advanceTimersByTimeAsync(10)

    expect(onde.textContent).toContain('10% de troco + R$ 5,00 fixos (compras de R$ 50,00 ou mais). O balcão dela já mostra a regra nova.')
    expect((await admin.lerLojasDoAdmin()).find((l) => l.nome === 'Ótica Visão')).toMatchObject({ troco_fixo: 5, compra_minima_do_troco: 50 })

    await cliente.entrarComo('ana@trocoprime.teste')
    await cliente.ativar()
    await loja.entrarComo('otica@trocoprime.teste')
    const ana = (await loja.lerCarteirinha(CARTEIRINHAS_DE_TESTE.ana))!
    await loja.darCashback(ana.cliente_id, 200, ana.validacao_id)
    expect((await cliente.lerCarteira())!.acumulado).toBe(25)
    tela.desmontar()
    vi.useRealTimers()
  })

  it('o fixo maior que o mínimo não salva: o botão avisa e nada muda no banco', async () => {
    const { admin, onde, tela } = await cena()
    digitar(campo(onde, 'Troco fixo por compra de Ótica Visão'), '10')
    digitar(campo(onde, 'Compra mínima para o fixo de Ótica Visão'), '5')
    const b = botao(onde, 'Fixo passa do mínimo')!
    expect(b.disabled).toBe(true)
    b.click()
    await vi.advanceTimersByTimeAsync(10)
    expect((await admin.lerLojasDoAdmin()).find((l) => l.nome === 'Ótica Visão')).toMatchObject({ troco_fixo: 0, compra_minima_do_troco: 0 })
    tela.desmontar()
    vi.useRealTimers()
  })
})
