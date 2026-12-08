// O CAMPO DE SENHA COM O OLHINHO (08/12).
//
// Ele, ao não conseguir entrar no /admin: "coloca o olhinho nos campos de senha". Sem poder ver o que digitou, a pessoa
// erra a senha, não percebe, e acha que o sistema não funciona. Os três lugares onde se entra (conta do cliente,
// balcão e administrador) usam ESTE campo, para o olhinho ser o mesmo e nenhum ficar sem.
//
// O olhinho é um botão que NÃO envia o formulário (`type="button"`), diz o que vai fazer em voz de gente
// ("Mostrar a senha" / "Esconder a senha") e guarda o estado em `aria-pressed`. O campo continua com o rótulo "Senha".

const OLHO_ABERTO =
  '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>'
const OLHO_RISCADO =
  '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 19C5 19 1 12 1 12a18.5 18.5 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>'

export function campoDeSenha(): { caixa: HTMLElement; entrada: HTMLInputElement } {
  const caixa = document.createElement('div')
  caixa.className = 'ca-senha'

  const entrada = document.createElement('input')
  entrada.type = 'password'
  entrada.required = true
  entrada.placeholder = 'sua senha'
  entrada.autocomplete = 'current-password'
  entrada.setAttribute('aria-label', 'Senha')

  const olho = document.createElement('button')
  olho.type = 'button'
  olho.className = 'ca-olho'

  const pintar = (visivel: boolean) => {
    olho.setAttribute('aria-pressed', String(visivel))
    olho.setAttribute('aria-label', visivel ? 'Esconder a senha' : 'Mostrar a senha')
    olho.title = visivel ? 'Esconder a senha' : 'Mostrar a senha'
    olho.innerHTML = visivel ? OLHO_RISCADO : OLHO_ABERTO
  }
  pintar(false)

  olho.addEventListener('click', () => {
    const vaiMostrar = entrada.type === 'password'
    entrada.type = vaiMostrar ? 'text' : 'password'
    pintar(vaiMostrar)
    // O dedo estava no olhinho: devolve o cursor ao campo (no celular, o teclado não fecha).
    entrada.focus()
  })

  caixa.append(entrada, olho)
  return { caixa, entrada }
}
