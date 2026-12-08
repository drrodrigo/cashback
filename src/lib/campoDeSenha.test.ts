// @vitest-environment jsdom
//
// O OLHINHO DA SENHA (08/12), lido como a pessoa usa: o campo nasce escondido, o toque mostra, outro toque esconde, e o
// toque NUNCA envia o formulário (senão "só quero ver o que digitei" vira um login com a senha errada).
import { describe, expect, it, vi } from 'vitest'
import { campoDeSenha } from './campoDeSenha'

function montar() {
  const form = document.createElement('form')
  const { caixa, entrada } = campoDeSenha()
  form.appendChild(caixa)
  document.body.appendChild(form)
  const olho = caixa.querySelector<HTMLButtonElement>('button')!
  return { form, caixa, entrada, olho }
}

describe('o campo de senha com olhinho', () => {
  it('nasce escondido, com o rótulo "Senha" e o olhinho dizendo o que faz', () => {
    const { entrada, olho } = montar()
    expect(entrada.type).toBe('password')
    expect(entrada.getAttribute('aria-label')).toBe('Senha')
    expect(entrada.required).toBe(true)
    expect(olho.getAttribute('aria-label')).toBe('Mostrar a senha')
    expect(olho.getAttribute('aria-pressed')).toBe('false')
  })

  it('tocar no olhinho mostra a senha digitada, e tocar de novo esconde', () => {
    const { entrada, olho } = montar()
    entrada.value = 'minha-senha-123'
    olho.click()
    expect(entrada.type).toBe('text')
    expect(entrada.value).toBe('minha-senha-123')
    expect(olho.getAttribute('aria-label')).toBe('Esconder a senha')
    expect(olho.getAttribute('aria-pressed')).toBe('true')
    olho.click()
    expect(entrada.type).toBe('password')
    expect(entrada.value).toBe('minha-senha-123')
    expect(olho.getAttribute('aria-label')).toBe('Mostrar a senha')
  })

  // 🔴 O CASO COM CONFLITO: o olhinho está DENTRO do formulário, e botão dentro de formulário envia por padrão.
  it('tocar no olhinho não envia o formulário', () => {
    const { form, olho } = montar()
    const enviou = vi.fn((e: Event) => e.preventDefault())
    form.addEventListener('submit', enviou)
    olho.click()
    olho.click()
    expect(enviou).not.toHaveBeenCalled()
    expect(olho.type).toBe('button')
  })

  it('o ícone muda com o estado (olho aberto, olho riscado)', () => {
    const { olho } = montar()
    const aberto = olho.innerHTML
    olho.click()
    expect(olho.innerHTML).not.toBe(aberto)
    expect(olho.querySelector('line')).not.toBeNull() // o risco do olho cortado
    olho.click()
    expect(olho.innerHTML).toBe(aberto)
  })

  it('o cursor volta para o campo (no celular o teclado não fecha)', () => {
    const { entrada, olho } = montar()
    olho.click()
    expect(document.activeElement).toBe(entrada)
  })
})
