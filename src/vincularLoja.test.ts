// O "VINCULAR" DO ADMINISTRADOR FAZ A LOJA NASCER PARCEIRA DO CLUBE (0033, 08/12).
//
// Até 08/12 o botão chamava direto `cash_admin_ligar_loja_do_catalogo` (Catálogo) ou `cash_admin_vincular_qrunico` (QR
// Único): as duas só criam a loja no Troco Prime, sem o parceiro do Clube, e o balcão dela dava `loja_sem_carteirinha`.
// A porta certa é `cash_admin_vincular_loja`, que faz as duas coisas numa transação só.
//
// Esta trava mede o que o NAVEGADOR manda para o banco (a regra em si é medida em `supabase/testes/vincular.sql`).
//
// Falsificada em 08/12: voltar `vincularLojista` para as duas funções soltas deixa os testes abaixo vermelhos.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()

vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ rpc }) }))

async function carregar() {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://exemplo.supabase.co')
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'chave-de-mentira')
  vi.resetModules()
  return await import('./dados')
}

describe('vincularLojista', () => {
  beforeEach(() => {
    rpc.mockReset()
    rpc.mockResolvedValue({ data: 'loja-1', error: null })
  })

  it('vincula a loja do Catálogo pela porta que também a faz parceira do Clube', async () => {
    const { vincularLojista } = await carregar()
    const id = await vincularLojista('catalogo', 'cat-1', 12)
    expect(id).toBe('loja-1')
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('cash_admin_vincular_loja', {
      p_origem: 'catalogo',
      p_origem_id: 'cat-1',
      p_cashback_percentual: 12,
    })
  })

  it('vincula a empresa do QR Único pela MESMA porta', async () => {
    const { vincularLojista } = await carregar()
    await vincularLojista('qrunico', 'qr-1', 9)
    expect(rpc).toHaveBeenCalledWith('cash_admin_vincular_loja', {
      p_origem: 'qrunico',
      p_origem_id: 'qr-1',
      p_cashback_percentual: 9,
    })
  })

  it('nunca chama as duas funções soltas (elas criam a loja sem o parceiro do Clube)', async () => {
    const { vincularLojista } = await carregar()
    await vincularLojista('catalogo', 'cat-1', 10)
    await vincularLojista('qrunico', 'qr-1', 10)
    const chamadas = rpc.mock.calls.map((c) => c[0])
    expect(chamadas).not.toContain('cash_admin_ligar_loja_do_catalogo')
    expect(chamadas).not.toContain('cash_admin_vincular_qrunico')
  })

  it('o erro do banco sobe (a tela mostra a frase, nada fica pela metade)', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'só a administração do clube cadastra loja por aqui', hint: 'nao_e_admin' } })
    const { vincularLojista, fraseDoErro } = await carregar()
    const erro = await vincularLojista('catalogo', 'cat-1', 10).catch((e) => e)
    expect(erro.hint).toBe('nao_e_admin')
    expect(fraseDoErro(erro)).toContain('administrador do Clube Prime')
    expect(fraseDoErro(erro)).toContain('vincular')
  })
})
