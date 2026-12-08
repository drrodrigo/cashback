// ---------------------------------------------------------------------------
// A TELA DO BALCÃO. DOM na mão, sem framework, igual à da carteira.
//
// Não fala com a rede: as ações chegam como funções, e é isso que deixa a trava
// montar a tela de verdade e LER o que aparece.
//
// O desenho segue o padrão que ele aprovou em 02/10 (o Atacado de Alianças):
// **escolha é ALTERNADOR, ação é BOTÃO**. "Dar cashback | Cobrar" são duas
// opções coladas numa pílula, com `aria-pressed`; clicar ali só escolhe, não
// lança nada. Quem lança é o botão de baixo, que diz o valor.
// ---------------------------------------------------------------------------

import { blocoDoCadastro, type Rascunho } from '../loja/cadastro'
import type { DadosDoPedidoDeLoja, MeuPedidoDeLoja } from '../loja/estado'
import { tituloComIcone } from '../lib/marcaNaTela'
import { MARCA } from '../marca'
import {
  cashbackDaCompra,
  trocoDaCompra,
  dataCurta,
  emReais,
  fraseDoAtendimento,
  fraseDoEstorno,
  lerValor,
  regraDaLoja,
  qualTelaDoBalcao,
  tetoDaCobranca,
  type Cliente,
  type Cobranca,
  type CompraConfirmada,
  type Lancamento,
  type MinhaLoja,
  type TrocoEstornavel,
} from './estado'
import type { EstadoDaCamera } from './leitorQr'

export interface AcoesDoBalcao {
  entrar(email: string, senha: string): Promise<void>
  sair(): Promise<void>
  lerCodigo(codigo: string): Promise<void>
  darCashback(valorDaCompra: number): Promise<void>
  cobrar(valorDaCompra: number, valorEmCash: number): Promise<void>
  /** D1: dá o troco da compra que o cliente confirmou. Não leva valor: o banco calcula o que foi pago. */
  darTrocoDaCobranca(cobrancaId: string): Promise<void>
  /** D1: a loja escolhe não dar troco naquela compra. */
  dispensarTroco(cobrancaId: string): Promise<void>
  /** D2: estorna o troco de uma compra devolvida (com o motivo). */
  estornarTroco(lancamentoId: string, motivo: string): Promise<void>
  /** D2: abre (ou fecha, com `null`) o formulário do estorno daquele troco. */
  abrirEstorno(lancamentoId: string | null): void
  pedirSaque(valor: number): Promise<void>
  limparAtendimento(): void
  escolher(modo: ModoDoAtendimento): void
  /** Abre a folha "Adicionar crédito" (a recarga por Pix, 19/11). */
  abrirRecarga?(): void
  /** "Quero ser loja Troco Prime" (22/11): manda o pedido. */
  pedirParaSerLoja?(dados: DadosDoPedidoDeLoja): void
  /** Repinta sem buscar nada (o formulário abre ou fecha). */
  repintar?(): void
  /** Onde pendurar o vídeo da câmera, quando houver. */
  video?: HTMLVideoElement | null
}

export type ModoDoAtendimento = 'dar' | 'cobrar'

export interface DadosDoBalcao {
  faltaConfigurar?: boolean
  logado: boolean
  carregando: boolean
  loja: MinhaLoja | null
  cliente: Cliente | null
  modo: ModoDoAtendimento
  cobrancas: Cobranca[]
  /** D1: as compras pagas com troco que o cliente já confirmou e esperam o troco novo. */
  confirmadas: CompraConfirmada[]
  /** D2: os trocos que a loja deu nos últimos 30 dias, para estornar se a compra for devolvida. */
  trocosEstornaveis: TrocoEstornavel[]
  /** D2: o troco que está com o formulário do estorno aberto. */
  estornoAberto?: string | null
  extrato: Lancamento[]
  camera: EstadoDaCamera
  erro: string | null
  recado: string | null
  ocupado: boolean
  /** O pedido para ser loja, de quem entrou e ainda não é (22/11). */
  pedidoDeLoja?: MeuPedidoDeLoja | null
  /** O que a pessoa está digitando no cadastro (sobrevive à repintura). */
  rascunhoDoCadastro?: Rascunho
}

/** Para onde o "voltar" leva. Um lugar só, e é o de verdade. */
export const VOLTAR_AO_CLUBE = '/carteirinha'

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: { classe?: string; texto?: string } = {},
  filhos: (Node | null)[] = [],
): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag)
  if (props.classe) n.className = props.classe
  if (props.texto !== undefined) n.textContent = props.texto
  for (const f of filhos) if (f) n.appendChild(f)
  return n
}

function campo(rotulo: string, dica: string): { volta: HTMLElement; entrada: HTMLInputElement } {
  const entrada = el('input')
  entrada.type = 'text'
  entrada.inputMode = 'decimal'
  entrada.placeholder = dica
  entrada.setAttribute('aria-label', rotulo)
  const volta = el('label', { classe: 'ca-campo' }, [el('span', { texto: rotulo }), entrada])
  return { volta, entrada }
}

function aviso(texto: string, tipo: 'erro' | 'recado' = 'erro'): HTMLElement {
  const p = el('p', { classe: tipo === 'erro' ? 'ca-erro' : 'ca-recado', texto })
  p.setAttribute('role', tipo === 'erro' ? 'alert' : 'status')
  return p
}

function cabecalho(loja: MinhaLoja | null, acoes: AcoesDoBalcao): HTMLElement {
  const h = el('header', { classe: 'ca-topo' })
  h.appendChild(tituloComIcone(`${MARCA.nome} — Balcão`))
  h.appendChild(el('p', { classe: 'ca-tagline', texto: loja ? loja.nome : MARCA.tagline }))
  const voltar = el('a', { classe: 'ca-voltar', texto: '← Voltar ao Clube' })
  voltar.setAttribute('href', VOLTAR_AO_CLUBE)
  h.appendChild(voltar)
  if (loja) {
    const sair = el('button', { classe: 'ca-link', texto: 'Sair' })
    sair.addEventListener('click', () => void acoes.sair())
    h.appendChild(sair)
  }
  return h
}

// --- as telas de antes do balcão ----------------------------------------------

function telaFaltaConfigurar(): HTMLElement {
  const s = el('section', { classe: 'ca-cartao' })
  s.appendChild(el('h2', { texto: 'Falta configuração' }))
  s.appendChild(
    el('p', {
      texto:
        'Este endereço foi publicado sem as variáveis do banco (VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY).',
    }),
  )
  s.appendChild(
    el('p', {
      classe: 'ca-dica',
      texto:
        'Variável VITE_ só entra no pacote durante o build: depois de preencher no painel, é preciso publicar de novo.',
    }),
  )
  return s
}

function telaEntrar(acoes: AcoesDoBalcao, d: DadosDoBalcao): HTMLElement {
  const s = el('section', { classe: 'ca-cartao' })
  s.appendChild(el('h2', { texto: 'Entrar no balcão' }))
  s.appendChild(
    el('p', {
      classe: 'ca-dica',
      texto: 'Use o mesmo e-mail e a mesma senha do Clube Prime. É a mesma conta.',
    }),
  )

  const form = el('form', { classe: 'ca-form' })
  const email = el('input')
  email.type = 'email'
  email.required = true
  email.placeholder = 'seu@email.com'
  email.setAttribute('aria-label', 'E-mail')
  const senha = el('input')
  senha.type = 'password'
  senha.required = true
  senha.placeholder = 'sua senha'
  senha.setAttribute('aria-label', 'Senha')
  const botao = el('button', { classe: 'ca-botao', texto: d.ocupado ? 'Entrando…' : 'Entrar' })
  botao.type = 'submit'
  botao.disabled = d.ocupado
  form.append(email, senha, botao)
  form.addEventListener('submit', (e) => {
    e.preventDefault()
    void acoes.entrar(email.value, senha.value)
  })
  s.appendChild(form)
  return s
}

/**
 * 🔴 ENTROU E NÃO É LOJISTA. Dizer isso é melhor que mostrar um balcão vazio: o
 * balcão vazio faz a pessoa tentar, falhar e chamar alguém. Quem decide é o
 * banco a cada chamada -- `cash.loja_do_usuario()` --, então esta tela também
 * aparece para quem VENDEU a loja, que é o certo.
 */
function telaNaoEhLojista(acoes?: AcoesDoBalcao, d?: DadosDoBalcao): HTMLElement {
  // O CADASTRO DA LOJA (22/11): quem entrou e ainda não é loja pede aqui mesmo.
  if (acoes?.pedirParaSerLoja && d?.rascunhoDoCadastro) {
    return blocoDoCadastro(
      { pedido: d.pedidoDeLoja ?? null, rascunho: d.rascunhoDoCadastro, ocupado: d.ocupado },
      (dados) => acoes.pedirParaSerLoja!(dados),
      () => acoes.repintar?.(),
    )
  }
  const s = el('section', { classe: 'ca-cartao' })
  s.appendChild(el('h2', { texto: `Esta conta não tem loja no ${MARCA.nome}` }))
  s.appendChild(
    el('p', {
      texto:
        `O balcão é de quem tem loja na rede. Se a sua loja já é parceira, peça para ligarem o ${MARCA.nome} nela.`,
    }),
  )
  const ir = el('a', { classe: 'ca-botao', texto: 'Ver minha carteira' })
  ir.setAttribute('href', '/')
  s.appendChild(ir)
  return s
}

// --- o balcão -----------------------------------------------------------------

function cartaoDaLoja(loja: MinhaLoja, acoes: AcoesDoBalcao, d: DadosDoBalcao): HTMLElement {
  const s = el('section', { classe: 'ca-cartao' })
  s.appendChild(el('h2', { texto: loja.nome }))
  s.appendChild(
    el('p', { classe: 'ca-dica', texto: regraDaLoja(loja, MARCA.moeda) }),
  )

  const linha = el('div', { classe: 'ca-numeros' })
  linha.appendChild(
    el('div', { classe: 'ca-numero' }, [
      el('strong', { texto: emReais(loja.credito) }),
      el('span', { texto: `para dar de ${MARCA.moeda}` }),
    ]),
  )
  linha.appendChild(
    el('div', { classe: 'ca-numero' }, [
      el('strong', { texto: emReais(loja.recebido) }),
      el('span', { texto: 'recebido de clientes' }),
    ]),
  )
  s.appendChild(linha)

  // 🔴 CRÉDITO ZERADO É O BALCÃO PARADO, e tem que doer na tela ANTES de o
  // vendedor tentar: sem crédito, `cash.dar_cashback` recusa -- é o que mata a
  // fraude da loja de fachada, e aqui vira recado em vez de erro vermelho na
  // frente do cliente.
  if (loja.credito <= 0) {
    s.appendChild(
      aviso(
        acoes.abrirRecarga
          ? `Sem crédito para dar ${MARCA.moeda}. Toque em "Adicionar crédito" e faça um Pix (mínimo R$ 100,00).`
          : `Sem crédito para dar ${MARCA.moeda}. Fale com a plataforma para depositar antes de atender.`,
        'recado',
      ),
    )
  }

  // A RECARGA POR PIX (19/11): a loja põe o próprio crédito, sem esperar ninguém. Com crédito zerado, o botão é o
  // principal da tela; com crédito, fica discreto.
  if (acoes.abrirRecarga) {
    const recarregar = el('button', {
      classe: loja.credito <= 0 ? 'ca-botao' : 'ca-botao-fraco',
      texto: 'Adicionar crédito',
    })
    recarregar.type = 'button'
    recarregar.addEventListener('click', () => acoes.abrirRecarga!())
    s.appendChild(recarregar)
  }

  if (loja.saque_pedido > 0) {
    s.appendChild(aviso(`Saque de ${emReais(loja.saque_pedido)} pedido, esperando pagamento.`, 'recado'))
  }

  const livre = loja.recebido - loja.saque_pedido
  if (livre > 0) {
    const pedir = el('button', { classe: 'ca-botao-fraco', texto: `Pedir saque de ${emReais(livre)}` })
    pedir.disabled = d.ocupado
    pedir.addEventListener('click', () => void acoes.pedirSaque(livre))
    s.appendChild(pedir)
  }
  return s
}

/** O leitor: a câmera, e o campo de digitar que SEMPRE funciona. */
function cartaoDeLeitura(acoes: AcoesDoBalcao, d: DadosDoBalcao): HTMLElement {
  const s = el('section', { classe: 'ca-cartao' })
  s.appendChild(el('h2', { texto: 'Ler a carteirinha' }))
  s.appendChild(
    el('p', {
      classe: 'ca-dica',
      texto: 'Aponte para o QR na tela do cliente. O código dele vale 90 segundos e uma vez só.',
    }),
  )

  if (acoes.video && (d.camera === 'lendo' || d.camera === 'ligando')) {
    const moldura = el('div', { classe: 'ca-camera' })
    moldura.appendChild(acoes.video)
    s.appendChild(moldura)
  }

  const recadoDaCamera: Record<EstadoDaCamera, string> = {
    ligando: 'Ligando a câmera…',
    lendo: 'Lendo. Aponte para o QR.',
    negada: 'A câmera foi bloqueada neste navegador. Digite o código abaixo, ou libere a câmera e recarregue.',
    'sem-camera': 'Este aparelho não tem câmera. Digite o código abaixo.',
    falhou: 'A câmera não abriu. Digite o código abaixo.',
  }
  s.appendChild(
    aviso(recadoDaCamera[d.camera], d.camera === 'lendo' || d.camera === 'ligando' ? 'recado' : 'erro'),
  )

  // O SEGUNDO CAMINHO, que não é enfeite: computador de balcão sem câmera,
  // permissão negada sem querer, iPhone com a aba sem permissão. Ele sempre
  // aparece, não só quando a câmera falha -- esconder faria o vendedor procurar.
  const form = el('form', { classe: 'ca-form' })
  const codigo = el('input')
  codigo.type = 'text'
  codigo.placeholder = 'ou digite o código da carteirinha'
  codigo.setAttribute('aria-label', 'Código da carteirinha')
  const ler = el('button', { classe: 'ca-botao', texto: d.ocupado ? 'Lendo…' : 'Ler código' })
  ler.type = 'submit'
  ler.disabled = d.ocupado
  form.append(codigo, ler)
  form.addEventListener('submit', (e) => {
    e.preventDefault()
    void acoes.lerCodigo(codigo.value)
  })
  s.appendChild(form)
  return s
}

/** O atendimento: quem é o cliente, e as duas coisas que o balcão faz. */
function cartaoDoAtendimento(
  cliente: Cliente,
  loja: MinhaLoja,
  acoes: AcoesDoBalcao,
  d: DadosDoBalcao,
): HTMLElement {
  const s = el('section', { classe: 'ca-cartao ca-atendimento' })
  s.appendChild(el('h2', { texto: cliente.nome }))
  s.appendChild(el('p', { classe: 'ca-frase', texto: fraseDoAtendimento(cliente, loja) }))

  // A PÍLULA DE ESCOLHA. Clicar aqui só escolhe -- não lança, não cobra.
  const pilula = el('div', { classe: 'ca-escolha' })
  const fazerBotao = (modo: ModoDoAtendimento, texto: string) => {
    const b = el('button', { texto })
    b.setAttribute('aria-pressed', String(d.modo === modo))
    if (d.modo === modo) b.classList.add('escolhido')
    b.addEventListener('click', () => acoes.escolher(modo))
    return b
  }
  pilula.append(fazerBotao('dar', `Dar ${MARCA.moeda}`), fazerBotao('cobrar', 'Cobrar'))
  s.appendChild(pilula)

  const esperando = d.confirmadas.filter((c) => c.cliente_id === cliente.cliente_id)
  if (d.modo === 'dar' && esperando.length > 0) {
    // D1 (0029): este cliente pagou parte da compra com troco e o troco novo ainda não saiu. O banco recusa o valor
    // digitado; a tela nem oferece o campo, e manda para a lista (o valor pago é o do banco: compra menos o troco usado).
    s.appendChild(
      el('p', {
        classe: 'ca-dica',
        texto: `${cliente.nome} pagou parte da compra com ${MARCA.moeda}. O ${MARCA.moeda} novo sai só sobre o que foi pago: use a lista "${TITULO_DAS_CONFIRMADAS}", logo abaixo.`,
      }),
    )
  } else if (d.modo === 'dar') {
    // Loja de "desconto + troco" (19/11): o vendedor dá o desconto no caixa e digita o que o cliente PAGOU; o troco é
    // o percentual sobre esse valor.
    const desconto = Number(loja.desconto_no_caixa) || 0
    if (desconto > 0) {
      s.appendChild(
        el('p', {
          classe: 'ca-dica',
          texto: `Dê os ${desconto}% de desconto no caixa e digite abaixo o valor que o cliente pagou.`,
        }),
      )
    }
    const { volta, entrada } = campo(desconto > 0 ? 'Valor pago (já com o desconto)' : 'Valor da compra', 'R$ 0,00')
    const previa = el('p', { classe: 'ca-dica', texto: ' ' })
    const lancar = el('button', { classe: 'ca-botao', texto: `Lançar o ${MARCA.moeda}` })
    lancar.disabled = true

    const recalcular = () => {
      const valor = lerValor(entrada.value)
      const troco =
        valor === null
          ? { doPercentual: 0, fixo: 0, total: 0 }
          : trocoDaCompra(valor, loja.cashback_percentual, loja.troco_fixo, loja.compra_minima_do_troco)
      const rende = troco.total
      previa.textContent =
        valor === null
          ? 'Digite o valor da compra.'
          : `${cliente.nome} ganha ${emReais(rende)} de ${MARCA.moeda} nesta compra` +
            (troco.fixo > 0 ? ` (inclui ${emReais(troco.fixo)} fixos da loja).` : '.')
      lancar.textContent = valor === null ? `Lançar o ${MARCA.moeda}` : `Lançar ${emReais(rende)}`
      lancar.disabled = d.ocupado || valor === null || rende <= 0 || rende > loja.credito
      if (valor !== null && rende > loja.credito) {
        previa.textContent = `Faltou crédito: a loja tem ${emReais(loja.credito)} para dar.`
      }
    }
    entrada.addEventListener('input', recalcular)
    recalcular()

    lancar.addEventListener('click', () => {
      const valor = lerValor(entrada.value)
      if (valor !== null) void acoes.darCashback(valor)
    })
    s.append(volta, previa, lancar)
  } else {
    const compra = campo('Valor da compra', 'R$ 0,00')
    const emCash = campo(`Quanto em ${MARCA.moeda}`, 'R$ 0,00')
    const previa = el('p', { classe: 'ca-dica', texto: ' ' })
    const cobrar = el('button', { classe: 'ca-botao', texto: 'Pedir confirmação' })
    cobrar.disabled = true

    const recalcular = () => {
      const vCompra = lerValor(compra.entrada.value)
      const vCash = lerValor(emCash.entrada.value)
      const teto = vCompra === null ? 0 : tetoDaCobranca(vCompra, cliente.pode_usar_aqui)
      if (vCompra === null) {
        previa.textContent = 'Digite o valor da compra.'
      } else if (teto <= 0) {
        previa.textContent = `${cliente.nome} não tem saldo para usar aqui nesta compra.`
      } else {
        previa.textContent = `Pode usar até ${emReais(teto)} nesta compra.`
      }
      const serve = vCompra !== null && vCash !== null && vCash > 0 && vCash <= teto + 0.005
      if (vCompra !== null && vCash !== null && vCash > teto + 0.005) {
        previa.textContent = `Passou do limite: o máximo aqui é ${emReais(teto)}.`
      }
      cobrar.disabled = d.ocupado || !serve
    }
    compra.entrada.addEventListener('input', recalcular)
    emCash.entrada.addEventListener('input', recalcular)
    recalcular()

    cobrar.addEventListener('click', () => {
      const vCompra = lerValor(compra.entrada.value)
      const vCash = lerValor(emCash.entrada.value)
      if (vCompra !== null && vCash !== null) void acoes.cobrar(vCompra, vCash)
    })
    s.append(compra.volta, emCash.volta, previa, cobrar)
    // 🔴 O BALCÃO NÃO DEBITA SOZINHO, e a tela diz isso: os dois números viram
    // acordo entre as duas partes, e quem confirma é o cliente no celular dele.
    s.appendChild(
      el('p', {
        classe: 'ca-dica',
        texto: `O cliente confirma no celular dele. Só depois o ${MARCA.moeda} sai da conta.`,
      }),
    )
  }

  const outro = el('button', { classe: 'ca-link', texto: 'Atender outro cliente' })
  outro.addEventListener('click', () => acoes.limparAtendimento())
  s.appendChild(outro)
  return s
}

const TITULO_DAS_CONFIRMADAS = `Compras para dar o ${MARCA.moeda}`

/**
 * D1: as compras que o cliente confirmou com troco. O valor pago e o troco que ele rende são do banco (compra menos
 * o troco usado); o vendedor só escolhe: dar ou não dar. Nada de digitar.
 */
function cartaoDasConfirmadas(
  confirmadas: CompraConfirmada[],
  loja: MinhaLoja,
  acoes: AcoesDoBalcao,
  d: DadosDoBalcao,
): HTMLElement | null {
  if (confirmadas.length === 0) return null
  const s = el('section', { classe: 'ca-cartao ca-confirmadas' })
  s.appendChild(el('h2', { texto: TITULO_DAS_CONFIRMADAS }))
  s.appendChild(
    el('p', {
      classe: 'ca-dica',
      texto: `Quem usa ${MARCA.moeda} não ganha ${MARCA.moeda} em cima do ${MARCA.moeda}: o novo sai só sobre o que foi pago em dinheiro, Pix ou cartão.`,
    }),
  )
  const lista = el('ul', { classe: 'ca-lista' })
  for (const c of confirmadas) {
    const rende = cashbackDaCompra(c.valor_pago, loja.cashback_percentual, loja.troco_fixo, loja.compra_minima_do_troco)
    const faltaCredito = rende > loja.credito
    const dar = el('button', { classe: 'ca-botao', texto: `Dar ${emReais(rende)} de ${MARCA.moeda}` })
    dar.disabled = d.ocupado || rende <= 0 || faltaCredito
    dar.addEventListener('click', () => void acoes.darTrocoDaCobranca(c.id))
    const dispensar = el('button', { classe: 'ca-link', texto: `Não dar ${MARCA.moeda}` })
    dispensar.disabled = d.ocupado
    dispensar.addEventListener('click', () => void acoes.dispensarTroco(c.id))
    lista.appendChild(
      el('li', {}, [
        el('strong', { texto: c.cliente_nome }),
        el('span', {
          texto: ` usou ${emReais(c.valor_em_cash)} de ${MARCA.moeda} numa compra de ${emReais(c.valor_compra)} e pagou ${emReais(c.valor_pago)}.`,
        }),
        faltaCredito ? el('span', { classe: 'ca-erro', texto: ` Faltou crédito: a loja tem ${emReais(loja.credito)} para dar.` }) : null,
        dar,
        dispensar,
      ]),
    )
  }
  s.appendChild(lista)
  return s
}

const TITULO_DO_ESTORNO = 'Compra devolvida? Estorne o troco'

/**
 * D2: os trocos que a loja deu nos últimos 30 dias. Compra devolvida: a loja estorna, o banco tira do cliente o que ele
 * ainda tem daquela compra e devolve ao crédito da loja. O que ele já gastou, a loja absorve. Com o motivo.
 */
function cartaoDosTrocos(trocos: TrocoEstornavel[], acoes: AcoesDoBalcao, d: DadosDoBalcao): HTMLElement | null {
  if (trocos.length === 0) return null
  const s = el('section', { classe: 'ca-cartao ca-estornos' })
  s.appendChild(el('h2', { texto: TITULO_DO_ESTORNO }))
  s.appendChild(
    el('p', {
      classe: 'ca-dica',
      texto: `O cliente devolveu a compra? O ${MARCA.moeda} dela volta para o crédito da loja: sai do que o cliente ainda tem; o que ele já gastou, a loja absorve. Vale por 30 dias.`,
    }),
  )
  const lista = el('ul', { classe: 'ca-lista' })
  for (const t of trocos) {
    const compra = t.valor_compra ? ` numa compra de ${emReais(t.valor_compra)}` : ''
    const linha: (Node | null)[] = [
      el('strong', { texto: t.cliente_nome || 'Cliente' }),
      el('span', { texto: ` ${emReais(t.valor)} de ${MARCA.moeda}${compra}` }),
      el('span', { classe: 'ca-quando', texto: dataCurta(t.em) }),
    ]
    if (!t.pode_estornar) {
      linha.push(
        el('span', {
          classe: 'ca-recado',
          texto: ` Estornado: ${fraseDoEstorno(t.valor_devolvido ?? 0, t.valor_absorvido ?? 0)}.${t.motivo ? ` Motivo: ${t.motivo}.` : ''}`,
        }),
      )
    } else if (d.estornoAberto === t.lancamento_id) {
      const motivo = el('input')
      motivo.type = 'text'
      motivo.maxLength = 200
      motivo.placeholder = 'Por que a compra foi devolvida?'
      motivo.setAttribute('aria-label', 'Motivo do estorno')
      const confirmar = el('button', { classe: 'ca-botao', texto: `Estornar ${emReais(t.valor)} de ${MARCA.moeda}` })
      confirmar.disabled = d.ocupado
      confirmar.addEventListener('click', () => void acoes.estornarTroco(t.lancamento_id, motivo.value))
      const voltar = el('button', { classe: 'ca-link', texto: 'Voltar' })
      voltar.addEventListener('click', () => acoes.abrirEstorno(null))
      linha.push(
        el('label', { classe: 'ca-campo' }, [el('span', { texto: 'Motivo do estorno' }), motivo]),
        confirmar,
        voltar,
      )
    } else {
      const estornar = el('button', { classe: 'ca-link', texto: 'Estornar' })
      estornar.disabled = d.ocupado
      estornar.addEventListener('click', () => acoes.abrirEstorno(t.lancamento_id))
      linha.push(estornar)
    }
    lista.appendChild(el('li', {}, linha))
  }
  s.appendChild(lista)
  return s
}

function cartaoDasCobrancas(cobrancas: Cobranca[]): HTMLElement | null {
  if (cobrancas.length === 0) return null
  const s = el('section', { classe: 'ca-cartao' })
  s.appendChild(el('h2', { texto: 'Esperando o cliente confirmar' }))
  const lista = el('ul', { classe: 'ca-lista' })
  for (const c of cobrancas) {
    lista.appendChild(
      el('li', {}, [
        el('strong', { texto: c.cliente_nome }),
        el('span', {
          texto: ` ${emReais(c.valor_em_cash)} de ${MARCA.moeda} numa compra de ${emReais(c.valor_compra)}`,
        }),
        el('span', { classe: 'ca-quando', texto: dataCurta(c.criado_em) }),
      ]),
    )
  }
  s.appendChild(lista)
  return s
}

function cartaoDoExtrato(extrato: Lancamento[]): HTMLElement {
  const s = el('section', { classe: 'ca-cartao' })
  s.appendChild(el('h2', { texto: 'O que passou por aqui' }))
  if (extrato.length === 0) {
    s.appendChild(el('p', { classe: 'ca-dica', texto: 'Nada ainda. O primeiro atendimento aparece aqui.' }))
    return s
  }
  const lista = el('ul', { classe: 'ca-lista' })
  for (const l of extrato) {
    lista.appendChild(
      el('li', {}, [
        el('strong', { texto: emReais(l.valor) }),
        el('span', { texto: ` ${l.descricao}` }),
        el('span', { classe: 'ca-quando', texto: dataCurta(l.em) }),
      ]),
    )
  }
  s.appendChild(lista)
  return s
}

/** Desenha o balcão inteiro dentro de `onde`. */
export function desenharBalcao(onde: HTMLElement, d: DadosDoBalcao, acoes: AcoesDoBalcao): void {
  onde.textContent = ''
  const tela = qualTelaDoBalcao({ logado: d.logado, faltaConfigurar: d.faltaConfigurar }, d.loja, d.carregando)

  onde.appendChild(cabecalho(tela.qual === 'balcao' ? tela.loja : null, acoes))
  if (d.erro) onde.appendChild(aviso(d.erro))
  if (d.recado) onde.appendChild(aviso(d.recado, 'recado'))

  if (tela.qual === 'falta-configurar') {
    onde.appendChild(telaFaltaConfigurar())
    return
  }
  if (tela.qual === 'entrar') {
    onde.appendChild(telaEntrar(acoes, d))
    return
  }
  if (tela.qual === 'carregando') {
    onde.appendChild(el('p', { classe: 'ca-dica', texto: 'Abrindo o balcão…' }))
    return
  }
  if (tela.qual === 'nao-e-lojista') {
    onde.appendChild(telaNaoEhLojista(acoes, d))
    return
  }

  onde.appendChild(cartaoDaLoja(tela.loja, acoes, d))
  onde.appendChild(
    d.cliente ? cartaoDoAtendimento(d.cliente, tela.loja, acoes, d) : cartaoDeLeitura(acoes, d),
  )
  const confirmadas = cartaoDasConfirmadas(d.confirmadas, tela.loja, acoes, d)
  if (confirmadas) onde.appendChild(confirmadas)
  const cobrancas = cartaoDasCobrancas(d.cobrancas)
  if (cobrancas) onde.appendChild(cobrancas)
  onde.appendChild(cartaoDoExtrato(d.extrato))
  const trocos = cartaoDosTrocos(d.trocosEstornaveis, acoes, d)
  if (trocos) onde.appendChild(trocos)
}
