// ---------------------------------------------------------------------------
// O LIVRO-RAZÃO DO CASH
//
// Este arquivo é o produto. Tela se refaz numa tarde; dinheiro errado não se
// desfaz. Por isso o motor mora separado da interface, sem depender de
// navegador, de banco nem de rede -- o que permite testá-lo de verdade.
//
// A regra que sustenta tudo, e que todo o resto existe para proteger:
//
//     a soma de TODO o cash que existe  ==  o dinheiro parado em custódia
//
// Um lojista deposita reais e recebe cash; outro lojista recebe cash e saca
// reais. Se essa conta não fechar, alguém saca dinheiro que não existe. Por
// isso aqui não existe `saldo = saldo - x`: valor só se move de uma conta para
// outra, e só entra ou sai do sistema em dois lugares (depositar e sacar), que
// mexem na custódia na mesma operação.
// ---------------------------------------------------------------------------

import { MARCA } from '../marca'

/** Reais do jeito brasileiro: "R$ 400,00". As frases do motor aparecem no extrato da demonstração (/beta, 19/11). */
const rs = (n: number) => `R$ ${n.toFixed(2).replace('.', ',')}`
/** Troco do jeito que ele fala: "40 de troco" (de `marca.ts`). */
const tr = (n: number) => MARCA.valor(n)

export interface Config {
  /** Quanto o cliente precisa juntar antes de poder descer o saldo para gastar. */
  gatilho: number
  /** Prazo para gastar depois de descer. É o motor do produto: crédito parado não gera visita. */
  prazoGastoDias: number
  /** Prazo do que está acumulado, esperando o gatilho. */
  prazoAcumuloDias: number
  /** Prazo do saldo que só vale numa loja -- curto de propósito: ele existe para trazer de volta. */
  prazoRestritoDias: number
  /** Taxa cobrada quando o lojista saca em dinheiro. Reciclar é de graça, de propósito. */
  taxaSaquePercentual: number
  /** Compra presencial ganha mais cashback que compra pela internet. */
  multiplicadorPresencial: number
  /** D2 (0030): até quantos dias depois do troco a loja pode estornar. Mundo salvo antes de 08/12 não tem: vale 30. */
  prazoEstornoDias: number
}

export const CONFIG_PADRAO: Config = {
  gatilho: 30,
  prazoGastoDias: 30,
  prazoAcumuloDias: 365,
  prazoRestritoDias: 30,
  taxaSaquePercentual: 5,
  // 19/11: 1, sem o dobro (decisão dele: o troco é o percentual da loja). O banco tem o mesmo (`0023`).
  multiplicadorPresencial: 1,
  // 08/12 (D2): 30 dias. O banco tem o mesmo (`cash.parametros.prazo_estorno_dias`, 0030).
  prazoEstornoDias: 30,
}

export interface Loja {
  id: string
  nome: string
  /** Quanto por cento da compra ela devolve em cash. */
  cashbackPercentual: number
  /** D3 (0031): o troco FIXO que ela dá em cada compra, além do percentual (0 ou ausente = sem fixo). */
  trocoFixo?: number
  /** D3: a compra mínima (o valor que serve de base ao troco) para ganhar o fixo (0 ou ausente = sem mínimo). */
  compraMinimaDoTroco?: number
}

export interface Cliente {
  id: string
  nome: string
  telefone: string
}

/**
 * Um pedaço de cash com identidade. Saldo aqui não é um número: é um monte de
 * lotes, porque cada real precisa saber DE QUEM veio e QUANDO morre -- sem isso
 * não há como vencer na data certa nem mostrar ao lojista o que ele emitiu.
 */
export interface Lote {
  id: string
  conta: string
  valor: number
  /** A loja que pagou por esse cash. `plataforma` quando veio do fundo de promoção. */
  emissor: string
  /** Data (AAAA-MM-DD) em que o lote morre. `null` = não vence. */
  venceEm: string | null
  criadoEm: string
}

export type TipoLancamento =
  | 'deposito'
  | 'cashback'
  | 'liberacao'
  | 'pagamento'
  | 'saque'
  | 'taxa'
  | 'reciclagem'
  | 'vencimento'
  | 'estorno'

export interface Lancamento {
  id: string
  /** Chave de idempotência: a mesma operação enviada duas vezes só vale uma. */
  chave: string | null
  em: string
  tipo: TipoLancamento
  de: string
  para: string
  valor: number
  /** Só em pagamento: o valor da compra declarado no balcão. É daqui que sai todo o painel. */
  valorCompra?: number
  descricao: string
}

/** Uma cobrança esperando o cliente confirmar na tela dele. */
export interface Pagamento {
  id: string
  lojaId: string
  clienteId: string
  valorCompra: number
  valorEmCash: number
  criadoEm: string
  /** O dia em que o cliente confirmou (só nas confirmadas). */
  confirmadoEm?: string
  /** O dia em que o troco da compra foi resolvido: dado ou dispensado (só nas confirmadas). */
  trocoResolvidoEm?: string
  /** O lançamento do troco que saiu desta compra (`undefined` se a loja dispensou). */
  trocoLancamentoId?: string
}

/** D2: o registro de um estorno (o banco guarda em `cash.estornos`). Um troco só se estorna uma vez. */
export interface Estorno {
  /** O lançamento do troco que foi estornado. */
  lancamentoId: string
  lojaId: string
  clienteId: string
  valorTroco: number
  valorDevolvido: number
  valorAbsorvido: number
  motivo: string
  /** O lançamento "estorno" que moveu o valor. Vazio quando o cliente já tinha gastado tudo (não há o que mover). */
  estornoLancamentoId?: string
  em: string
}

export interface Estado {
  config: Config
  /** Data de hoje no mundo da demonstração (AAAA-MM-DD). Avança no botão, para dar para ver o vencimento acontecer. */
  hoje: string
  lojas: Loja[]
  clientes: Cliente[]
  lotes: Lote[]
  lancamentos: Lancamento[]
  pagamentosPendentes: Pagamento[]
  /**
   * As cobranças que o cliente já confirmou. O banco não as apaga, carimba (0013); o motor guarda a lista à parte,
   * e é nela que a D1 (o troco é só sobre o que foi pago) e a D2 (o estorno) acham a compra. Mundo salvo antes de
   * 08/12 não tem o campo: `confirmadas()` o cria vazio.
   */
  pagamentosConfirmados: Pagamento[]
  /** D2: os estornos já feitos. Mundo salvo antes de 08/12 não tem o campo: `estornos()` o cria vazio. */
  estornos: Estorno[]
  /** Dinheiro de verdade parado: tudo que os lojistas depositaram, menos tudo que sacaram. */
  custodia: number
  proximoId: number
}

// --- contas -----------------------------------------------------------------
// Conta é só um nome. Quem guarda valor é o lote; a conta é o lugar onde ele está.

export const PROMOCIONAL = 'plataforma:promocional'
export const contaCredito = (lojaId: string) => `loja:${lojaId}:credito`
export const contaRecebido = (lojaId: string) => `loja:${lojaId}:recebido`
export const contaAcumulo = (clienteId: string) => `cliente:${clienteId}:acumulo`
export const contaDisponivel = (clienteId: string) => `cliente:${clienteId}:disponivel`
export const contaRestrita = (clienteId: string, lojaId: string) => `cliente:${clienteId}:restrito:${lojaId}`

// --- datas ------------------------------------------------------------------
// Data como texto AAAA-MM-DD e aritmética em dias inteiros: sem fuso, sem hora,
// sem horário de verão. Vencimento é assunto de dia, não de relógio.

export function somarDias(data: string, dias: number): string {
  const d = new Date(`${data}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

export function diasEntre(de: string, ate: string): number {
  const a = Date.parse(`${de}T12:00:00Z`)
  const b = Date.parse(`${ate}T12:00:00Z`)
  return Math.round((b - a) / 86400000)
}

// --- erros ------------------------------------------------------------------

export class ErroDeRegra extends Error {
  constructor(mensagem: string) {
    super(mensagem)
    this.name = 'ErroDeRegra'
  }
}

// --- leitura -----------------------------------------------------------------

export function saldo(estado: Estado, conta: string): number {
  return arredondar(estado.lotes.filter((l) => l.conta === conta).reduce((s, l) => s + l.valor, 0))
}

export function saldoTotal(estado: Estado): number {
  return arredondar(estado.lotes.reduce((s, l) => s + l.valor, 0))
}

/**
 * A conferência que decide se o sistema está são. Roda depois de toda operação:
 * um bug que desequilibre isso precisa parar a demonstração na hora, não aparecer
 * três telas depois como um saldo esquisito.
 */
export function invarianteFecha(estado: Estado): boolean {
  return Math.abs(saldoTotal(estado) - arredondar(estado.custodia)) < 0.005
}

export function contasDoCliente(estado: Estado, clienteId: string) {
  const restritos = estado.lojas
    .map((loja) => ({ loja, valor: saldo(estado, contaRestrita(clienteId, loja.id)) }))
    .filter((r) => r.valor > 0)
  return {
    acumulo: saldo(estado, contaAcumulo(clienteId)),
    disponivel: saldo(estado, contaDisponivel(clienteId)),
    restritos,
  }
}

/** Quando morre o saldo que já está liberado para gastar (o que vence primeiro). */
export function venceEmDisponivel(estado: Estado, clienteId: string): string | null {
  const datas = estado.lotes
    .filter((l) => l.conta === contaDisponivel(clienteId) && l.venceEm)
    .map((l) => l.venceEm as string)
    .sort()
  return datas[0] ?? null
}

export function podeDescer(estado: Estado, clienteId: string): boolean {
  return saldo(estado, contaAcumulo(clienteId)) >= estado.config.gatilho
}

function arredondar(valor: number): number {
  return Math.round(valor * 100) / 100
}

// --- o motor -----------------------------------------------------------------

function novoId(estado: Estado, prefixo: string): string {
  estado.proximoId += 1
  return `${prefixo}${estado.proximoId}`
}

/**
 * Ordem de consumo, e ela importa mais do que parece: sai primeiro o que vence
 * antes. O contrário deixaria o cliente perder saldo tendo gasto -- a reclamação
 * mais cara que um programa desses pode gerar.
 */
function lotesParaConsumir(estado: Estado, conta: string): Lote[] {
  return estado.lotes
    .filter((l) => l.conta === conta)
    .sort((a, b) => {
      if (a.venceEm === b.venceEm) return a.criadoEm.localeCompare(b.criadoEm)
      if (a.venceEm === null) return 1
      if (b.venceEm === null) return -1
      return a.venceEm.localeCompare(b.venceEm)
    })
}

interface OpcoesMovimento {
  /** `'manter'` conserva a data do lote de origem; uma data nova a substitui. */
  venceEm: 'manter' | string | null
  /** `'manter'` conserva quem pagou pelo cash; útil para saber de quem era o dinheiro que venceu. */
  emissor?: string
}

/**
 * Move valor de uma conta para outra consumindo lotes. Nunca cria nem destrói
 * valor: o que sai de um lado entra do outro, sempre.
 */
function mover(estado: Estado, de: string, para: string, valor: number, opcoes: OpcoesMovimento): void {
  if (valor <= 0) throw new ErroDeRegra('Valor precisa ser maior que zero.')
  const disponivel = saldo(estado, de)
  if (disponivel + 0.005 < valor) {
    throw new ErroDeRegra(`Saldo insuficiente: a conta tem ${tr(disponivel)} e a operação pede ${tr(valor)}.`)
  }

  let restante = arredondar(valor)
  for (const lote of lotesParaConsumir(estado, de)) {
    if (restante <= 0) break
    const usado = Math.min(lote.valor, restante)
    lote.valor = arredondar(lote.valor - usado)
    restante = arredondar(restante - usado)
    estado.lotes.push({
      id: novoId(estado, 'lote'),
      conta: para,
      valor: usado,
      emissor: opcoes.emissor ?? lote.emissor,
      venceEm: opcoes.venceEm === 'manter' ? lote.venceEm : opcoes.venceEm,
      criadoEm: estado.hoje,
    })
  }
  estado.lotes = estado.lotes.filter((l) => l.valor > 0)
}

function registrar(
  estado: Estado,
  dados: Omit<Lancamento, 'id' | 'em' | 'chave'> & { chave?: string | null },
): Lancamento {
  const lancamento: Lancamento = {
    id: novoId(estado, 'lanc'),
    em: estado.hoje,
    chave: dados.chave ?? null,
    tipo: dados.tipo,
    de: dados.de,
    para: dados.para,
    valor: arredondar(dados.valor),
    valorCompra: dados.valorCompra,
    descricao: dados.descricao,
  }
  estado.lancamentos.push(lancamento)
  return lancamento
}

/**
 * Idempotência não é preciosismo aqui: a operação acontece no balcão, num
 * celular com sinal ruim, e o vendedor toca duas vezes. Sem isto, o cliente
 * ganha cashback dobrado -- ou paga duas vezes.
 */
function jaFeito(estado: Estado, chave?: string): Lancamento | null {
  if (!chave) return null
  return estado.lancamentos.find((l) => l.chave === chave) ?? null
}

function conferirInvariante(estado: Estado): void {
  if (!invarianteFecha(estado)) {
    throw new Error(
      `Invariante quebrada: existe ${saldoTotal(estado).toFixed(2)} em ${MARCA.moeda} para ${estado.custodia.toFixed(2)} em custódia.`,
    )
  }
}

// --- operações ----------------------------------------------------------------

/** O lojista põe dinheiro de verdade e recebe cash para distribuir. É a única porta de entrada. */
export function depositar(estado: Estado, lojaId: string, valor: number, chave?: string): Lancamento {
  const repetido = jaFeito(estado, chave)
  if (repetido) return repetido
  if (valor <= 0) throw new ErroDeRegra('Depósito precisa ser maior que zero.')

  estado.lotes.push({
    id: novoId(estado, 'lote'),
    conta: contaCredito(lojaId),
    valor: arredondar(valor),
    emissor: lojaId,
    venceEm: null,
    criadoEm: estado.hoje,
  })
  estado.custodia = arredondar(estado.custodia + valor)

  const lancamento = registrar(estado, {
    chave,
    tipo: 'deposito',
    de: 'externo:banco',
    para: contaCredito(lojaId),
    valor,
    descricao: `Depósito de ${rs(valor)} vira ${tr(valor)} para dar`,
  })
  conferirInvariante(estado)
  return lancamento
}

/**
 * D3 (0031): o troco FIXO que a loja dá nesta compra, além do percentual. Só quando a compra (a base do troco: com a
 * D1, o valor PAGO) chega no mínimo da loja, e nunca passa do que ainda cabe na compra (o lançamento não vale mais que
 * a compra). O banco (`cash.dar_cashback`, 0031) faz a mesma conta.
 */
export function trocoFixoDaCompra(loja: Loja, valorCompra: number, doPercentual: number): number {
  const fixo = loja.trocoFixo ?? 0
  if (!(fixo > 0) || arredondar(valorCompra) < (loja.compraMinimaDoTroco ?? 0)) return 0
  return arredondar(Math.max(Math.min(fixo, arredondar(valorCompra) - doPercentual), 0))
}

export interface OpcoesCashback {
  /** Compra no balcão ganha o multiplicador; pela internet, não. */
  presencial?: boolean
  /** Parte do cashback pode valer só naquela loja -- é o que traz o cliente de volta. */
  restrito?: boolean
  chave?: string
}

/**
 * A venda com cashback. Sai do crédito que o lojista já pagou -- é por isso que
 * a loja de fachada não consegue fraudar: para dar 1.000 ela depositou 1.000.
 */
export function darCashback(
  estado: Estado,
  lojaId: string,
  clienteId: string,
  valorCompra: number,
  opcoes: OpcoesCashback = {},
): Lancamento {
  const repetido = jaFeito(estado, opcoes.chave)
  if (repetido) return repetido

  const loja = estado.lojas.find((l) => l.id === lojaId)
  if (!loja) throw new ErroDeRegra('Loja não encontrada.')
  if (valorCompra <= 0) throw new ErroDeRegra('Valor da compra precisa ser maior que zero.')

  const multiplicador = opcoes.presencial ? estado.config.multiplicadorPresencial : 1
  const doPercentual = arredondar((valorCompra * loja.cashbackPercentual) / 100 * multiplicador)
  const fixo = trocoFixoDaCompra(loja, valorCompra, doPercentual)
  const valor = arredondar(doPercentual + fixo)
  if (valor <= 0) throw new ErroDeRegra(`O ${MARCA.moeda} calculado ficou em zero.`)

  const destino = opcoes.restrito ? contaRestrita(clienteId, lojaId) : contaAcumulo(clienteId)
  const prazo = opcoes.restrito ? estado.config.prazoRestritoDias : estado.config.prazoAcumuloDias

  mover(estado, contaCredito(lojaId), destino, valor, {
    venceEm: somarDias(estado.hoje, prazo),
    emissor: lojaId,
  })

  const lancamento = registrar(estado, {
    chave: opcoes.chave,
    tipo: 'cashback',
    de: contaCredito(lojaId),
    para: destino,
    valor,
    valorCompra,
    descricao: `${loja.nome}: compra de ${rs(valorCompra)}${opcoes.presencial ? ' na loja' : ' pela internet'} rendeu ${tr(valor)}${fixo > 0 ? ` (${fixo.toFixed(2).replace('.', ',')} fixos da loja)` : ''}${opcoes.restrito ? ' só para usar aqui' : ''}`,
  })
  conferirInvariante(estado)
  return lancamento
}

/**
 * O cliente desce o saldo para gastar -- e nesse instante começa o relógio. Ele
 * escolhe quanto desce, de propósito: quem desce 30 e deixa 70 guardados não
 * está correndo risco nenhum com os 70.
 */
export function descerParaGastar(estado: Estado, clienteId: string, valor: number, chave?: string): Lancamento {
  const repetido = jaFeito(estado, chave)
  if (repetido) return repetido

  const acumulado = saldo(estado, contaAcumulo(clienteId))
  if (acumulado < estado.config.gatilho) {
    throw new ErroDeRegra(
      `Ainda não dá para liberar: são ${tr(acumulado)} juntados e o mínimo é ${estado.config.gatilho}.`,
    )
  }
  if (valor > acumulado + 0.005) throw new ErroDeRegra('Não dá para descer mais do que está juntado.')

  const vence = somarDias(estado.hoje, estado.config.prazoGastoDias)
  mover(estado, contaAcumulo(clienteId), contaDisponivel(clienteId), valor, { venceEm: vence })

  const lancamento = registrar(estado, {
    chave,
    tipo: 'liberacao',
    de: contaAcumulo(clienteId),
    para: contaDisponivel(clienteId),
    valor,
    descricao: `Liberou ${tr(valor)} para gastar até ${vence.split('-').reverse().join('/')}`,
  })
  conferirInvariante(estado)
  return lancamento
}

/** Quanto desse cliente pode ser usado nesta loja: o restrito dela mais o disponível. */
export function podeUsarNaLoja(estado: Estado, clienteId: string, lojaId: string): number {
  return arredondar(saldo(estado, contaRestrita(clienteId, lojaId)) + saldo(estado, contaDisponivel(clienteId)))
}

/**
 * O balcão pede a cobrança; ela só vale depois que o cliente confirma na tela
 * dele. São os dois números (a compra e o cash) acordados pelas duas partes --
 * é isso que protege o cliente de um débito errado e o que transforma o valor
 * declarado em dado que sustenta relatório.
 */
export function pedirPagamento(
  estado: Estado,
  lojaId: string,
  clienteId: string,
  valorCompra: number,
  valorEmCash: number,
): Pagamento {
  if (valorCompra <= 0) throw new ErroDeRegra('Valor da compra precisa ser maior que zero.')
  if (valorEmCash <= 0) throw new ErroDeRegra(`Valor em ${MARCA.moeda} precisa ser maior que zero.`)
  // Aceitação é incondicional: loja da rede aceita cash sem compra mínima e sem
  // teto. O único limite é o valor da própria compra -- ninguém paga 60 numa
  // compra de 50.
  if (valorEmCash > valorCompra + 0.005) {
    throw new ErroDeRegra(`O ${MARCA.moeda} usado não pode passar do valor da compra.`)
  }
  const pode = podeUsarNaLoja(estado, clienteId, lojaId)
  if (pode + 0.005 < valorEmCash) {
    throw new ErroDeRegra(`O cliente tem ${tr(pode)} para usar aqui.`)
  }

  const pagamento: Pagamento = {
    id: novoId(estado, 'pag'),
    lojaId,
    clienteId,
    valorCompra,
    valorEmCash,
    criadoEm: estado.hoje,
  }
  estado.pagamentosPendentes.push(pagamento)
  return pagamento
}

export function confirmarPagamento(estado: Estado, pagamentoId: string, chave?: string): Lancamento {
  const repetido = jaFeito(estado, chave)
  if (repetido) return repetido

  const pagamento = estado.pagamentosPendentes.find((p) => p.id === pagamentoId)
  if (!pagamento) throw new ErroDeRegra('Cobrança não encontrada (ou já confirmada).')

  const { lojaId, clienteId, valorCompra, valorEmCash } = pagamento
  const loja = estado.lojas.find((l) => l.id === lojaId)

  // Restrito da loja primeiro, depois o disponível: o contrário deixaria o
  // saldo restrito preso para sempre.
  const restrito = saldo(estado, contaRestrita(clienteId, lojaId))
  const doRestrito = Math.min(restrito, valorEmCash)
  const doDisponivel = arredondar(valorEmCash - doRestrito)

  if (doRestrito > 0) {
    mover(estado, contaRestrita(clienteId, lojaId), contaRecebido(lojaId), doRestrito, { venceEm: null })
  }
  if (doDisponivel > 0) {
    mover(estado, contaDisponivel(clienteId), contaRecebido(lojaId), doDisponivel, { venceEm: null })
  }

  estado.pagamentosPendentes = estado.pagamentosPendentes.filter((p) => p.id !== pagamentoId)
  // O banco carimba a cobrança e a guarda (0013): aqui ela vai para a lista das confirmadas.
  confirmadas(estado).push({ ...pagamento, confirmadoEm: estado.hoje })

  const emDinheiro = arredondar(valorCompra - valorEmCash)
  const lancamento = registrar(estado, {
    chave,
    tipo: 'pagamento',
    de: `cliente:${clienteId}`,
    para: contaRecebido(lojaId),
    valor: valorEmCash,
    valorCompra,
    descricao: `${loja?.nome ?? lojaId}: compra de ${rs(valorCompra)} paga com ${tr(valorEmCash)} e ${rs(emDinheiro)} em dinheiro`,
  })
  conferirInvariante(estado)
  return lancamento
}

// --- D1: o troco é só sobre o que foi PAGO ------------------------------------------------------
//
// Compra de 100 com 30 de troco: o troco novo sai sobre 70. Quem gasta troco não ganha troco em cima do troco.
// O banco (`cash.dar_troco_da_cobranca`, 0029) calcula o valor pago a partir da cobrança confirmada e recusa o
// número digitado enquanto o troco da compra espera: o motor faz o mesmo, com os mesmos casos.

/** A lista das cobranças confirmadas (cria vazia no mundo salvo antes dela). */
export function confirmadas(estado: Estado): Pagamento[] {
  if (!Array.isArray(estado.pagamentosConfirmados)) estado.pagamentosConfirmados = []
  return estado.pagamentosConfirmados
}

/** O que foi pago em dinheiro, Pix ou cartão: a compra menos o troco usado (nunca negativo). */
export function valorPagoDaCobranca(valorCompra: number, valorEmCash: number): number {
  return Math.max(arredondar(valorCompra - valorEmCash), 0)
}

/**
 * As cobranças desta loja que esperam o troco: confirmadas, ainda sem decisão e com valor pago. No banco a espera
 * dura 12 horas; a demonstração só conta dias, então aqui vale o dia da confirmação.
 */
export function cobrancasEsperandoTroco(estado: Estado, lojaId: string, clienteId?: string): Pagamento[] {
  return confirmadas(estado).filter(
    (p) =>
      p.lojaId === lojaId &&
      (clienteId === undefined || p.clienteId === clienteId) &&
      p.trocoResolvidoEm === undefined &&
      p.confirmadoEm === estado.hoje &&
      valorPagoDaCobranca(p.valorCompra, p.valorEmCash) > 0,
  )
}

export interface OpcoesTrocoDaCobranca {
  /** Parte do troco pode valer só naquela loja. */
  restrito?: boolean
  chave?: string
}

/** Dá o troco da compra confirmada: sobre o valor pago, uma vez só (repetir devolve o mesmo lançamento). */
export function darTrocoDaCobranca(
  estado: Estado,
  lojaId: string,
  pagamentoId: string,
  opcoes: OpcoesTrocoDaCobranca = {},
): Lancamento {
  const cobranca = confirmadas(estado).find((p) => p.id === pagamentoId && p.lojaId === lojaId)
  if (!cobranca) throw new ErroDeRegra('Cobrança não encontrada (ou ainda não confirmada).')

  if (cobranca.trocoResolvidoEm !== undefined) {
    const feito = cobranca.trocoLancamentoId
      ? estado.lancamentos.find((l) => l.id === cobranca.trocoLancamentoId)
      : undefined
    if (feito) return feito
    throw new ErroDeRegra('A loja já decidiu não dar troco nesta compra.')
  }

  const pago = valorPagoDaCobranca(cobranca.valorCompra, cobranca.valorEmCash)
  if (pago <= 0) throw new ErroDeRegra('A compra foi paga toda em troco: não há valor pago para dar troco.')

  const lancamento = darCashback(estado, lojaId, cobranca.clienteId, pago, {
    presencial: true,
    restrito: opcoes.restrito,
    chave: opcoes.chave ?? `troco-da-cobranca:${pagamentoId}`,
  })
  cobranca.trocoResolvidoEm = estado.hoje
  cobranca.trocoLancamentoId = lancamento.id
  return lancamento
}

/** A loja escolhe não dar troco naquela compra: fecha a pendência sem mexer em dinheiro. */
export function dispensarTroco(estado: Estado, lojaId: string, pagamentoId: string): void {
  const cobranca = confirmadas(estado).find((p) => p.id === pagamentoId && p.lojaId === lojaId)
  if (!cobranca) throw new ErroDeRegra('Cobrança não encontrada (ou ainda não confirmada).')
  if (cobranca.trocoResolvidoEm !== undefined) throw new ErroDeRegra('O troco desta compra já foi resolvido.')
  cobranca.trocoResolvidoEm = estado.hoje
}

// --- D2: o estorno (o cliente devolve a compra) ---------------------------------------------------------------
//
// A loja pede o estorno do troco que lançou; o motor tira do cliente O QUE ELE AINDA TEM daquela compra (primeiro do
// "juntando", depois do "liberado") e devolve ao crédito da loja. O que ele já gastou, a loja ABSORVE: não se cobra o
// cliente nem se deixa o saldo negativo. O lote não guarda de qual compra veio (só quem emitiu e quando vence), então
// o estorno tira, do que o cliente ainda tem DAQUELA LOJA, até o valor daquele troco, dos lotes mais novos para os
// mais velhos. O banco (`cash.estornar_troco`, 0030) faz a mesma conta com os mesmos casos.

/** A lista dos estornos (cria vazia no mundo salvo antes dela). */
export function estornos(estado: Estado): Estorno[] {
  if (!Array.isArray(estado.estornos)) estado.estornos = []
  return estado.estornos
}

/** O prazo do estorno em dias (30 quando o mundo salvo não tem o campo). */
export function prazoDoEstorno(estado: Estado): number {
  return estado.config.prazoEstornoDias ?? CONFIG_PADRAO.prazoEstornoDias
}

/** O troco foi dado por esta loja, está no prazo e ainda não foi estornado? (É o que acende o botão "Estornar".) */
export function podeEstornar(estado: Estado, lojaId: string, lancamentoId: string): boolean {
  const l = estado.lancamentos.find((x) => x.id === lancamentoId)
  if (!l || l.tipo !== 'cashback' || l.de !== contaCredito(lojaId)) return false
  if (estornos(estado).some((e) => e.lancamentoId === lancamentoId)) return false
  return diasEntre(l.em, estado.hoje) <= prazoDoEstorno(estado)
}

/**
 * Tira de UMA conta do cliente até `valor` dos lotes de UM emissor que ainda valem (não vencidos), do mais novo para o
 * mais velho, e põe no crédito da loja (que não vence). Devolve quanto tirou.
 */
function tirarDoEmissor(estado: Estado, conta: string, emissor: string, valor: number, para: string): number {
  let restante = arredondar(valor)
  let tirado = 0
  if (restante <= 0) return 0
  const lotes = estado.lotes
    .filter((l) => l.conta === conta && l.emissor === emissor && (l.venceEm === null || l.venceEm >= estado.hoje))
    // Mais novo primeiro; no mesmo dia, o lote criado por último (o id cresce a cada lote novo).
    .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm) || numeroDoId(b.id) - numeroDoId(a.id))
  for (const lote of lotes) {
    if (restante <= 0) break
    const usado = Math.min(lote.valor, restante)
    lote.valor = arredondar(lote.valor - usado)
    restante = arredondar(restante - usado)
    tirado = arredondar(tirado + usado)
    estado.lotes.push({
      id: novoId(estado, 'lote'),
      conta: para,
      valor: usado,
      emissor,
      venceEm: null,
      criadoEm: estado.hoje,
    })
  }
  estado.lotes = estado.lotes.filter((l) => l.valor > 0)
  return tirado
}

/** O número depois das letras do id ("lote12" → 12): a ordem em que os lotes nasceram. */
function numeroDoId(id: string): number {
  return Number(id.replace(/\D+/g, '')) || 0
}

/** Um troco que a loja deu e que ainda está dentro do prazo do estorno (estornado ou não). */
export interface TrocoDaLoja {
  lancamento: Lancamento
  clienteId: string
  /** Quando já foi estornado, o registro do estorno. */
  estorno?: Estorno
  podeEstornar: boolean
}

/** Os trocos que esta loja deu dentro do prazo do estorno, do mais novo para o mais velho (é daqui que sai o botão). */
export function trocosEstornaveis(estado: Estado, lojaId: string, limite = 30): TrocoDaLoja[] {
  const prazo = prazoDoEstorno(estado)
  return [...estado.lancamentos]
    .reverse()
    .filter((l) => l.tipo === 'cashback' && l.de === contaCredito(lojaId) && diasEntre(l.em, estado.hoje) <= prazo)
    .slice(0, Math.max(1, Math.min(limite, 200)))
    .map((l) => {
      const estorno = estornos(estado).find((e) => e.lancamentoId === l.id)
      return { lancamento: l, clienteId: l.para.split(':')[1], estorno, podeEstornar: estorno === undefined }
    })
}

export interface ResultadoEstorno {
  /** O lançamento "estorno" (`null` quando o cliente já tinha gastado tudo: não há o que mover). */
  lancamento: Lancamento | null
  devolvido: number
  absorvido: number
}

/** Estorna o troco de uma compra devolvida. Uma vez só, dentro do prazo, com motivo, e só da loja que o deu. */
export function estornarTroco(
  estado: Estado,
  lojaId: string,
  lancamentoId: string,
  motivo: string,
  opcoes: { chave?: string } = {},
): ResultadoEstorno {
  // O toque duplo devolve o resultado de antes, mas SÓ para a loja que fez o estorno: a chave de outra loja cai na
  // conferência de baixo, que recusa o troco que não é dela (o banco faz o mesmo, `cash.estornar_troco`).
  const repetido = jaFeito(estado, opcoes.chave)
  if (repetido) {
    const e = estornos(estado).find((x) => x.estornoLancamentoId === repetido.id && x.lojaId === lojaId)
    if (e) return { lancamento: repetido, devolvido: e.valorDevolvido, absorvido: e.valorAbsorvido }
  }

  const texto = motivo.trim()
  if (texto.length < 3 || texto.length > 200) throw new ErroDeRegra('Escreva o motivo do estorno, de 3 a 200 letras.')

  const loja = estado.lojas.find((l) => l.id === lojaId)
  if (!loja) throw new ErroDeRegra('Loja não encontrada.')

  const troco = estado.lancamentos.find((l) => l.id === lancamentoId)
  if (!troco || troco.tipo !== 'cashback' || troco.de !== contaCredito(lojaId)) {
    throw new ErroDeRegra(`Esse lançamento não é um ${MARCA.moeda} dado por esta loja.`)
  }
  if (estornos(estado).some((e) => e.lancamentoId === lancamentoId)) {
    throw new ErroDeRegra(`Esse ${MARCA.moeda} já foi estornado.`)
  }
  const prazo = prazoDoEstorno(estado)
  if (diasEntre(troco.em, estado.hoje) > prazo) {
    throw new ErroDeRegra(`O estorno vale até ${prazo} dias depois do ${MARCA.moeda}. Fale com a administração.`)
  }

  // O cliente e o "pote" onde o troco caiu estão no nome da conta: 'cliente:<id>:acumulo' ou ':restrito:<loja>'.
  const [, clienteId, pote] = troco.para.split(':')
  const credito = contaCredito(lojaId)
  let devolvido: number
  if (pote === 'restrito') {
    // O restrito só se gasta, nunca desce: o que ele ainda tem daquela compra está só ali.
    devolvido = tirarDoEmissor(estado, troco.para, lojaId, troco.valor, credito)
  } else {
    // Primeiro o "juntando", depois o "liberado" (o que ele já desceu para gastar).
    const juntando = tirarDoEmissor(estado, contaAcumulo(clienteId), lojaId, troco.valor, credito)
    const liberado = tirarDoEmissor(estado, contaDisponivel(clienteId), lojaId, arredondar(troco.valor - juntando), credito)
    devolvido = arredondar(juntando + liberado)
  }
  const absorvido = arredondar(troco.valor - devolvido)

  let lancamento: Lancamento | null = null
  if (devolvido > 0) {
    lancamento = registrar(estado, {
      chave: opcoes.chave,
      tipo: 'estorno',
      de: `cliente:${clienteId}`,
      para: credito,
      valor: devolvido,
      valorCompra: troco.valorCompra,
      descricao:
        `${loja.nome}: compra de ${rs(troco.valorCompra ?? 0)} devolvida (${texto}). Voltaram ${tr(devolvido)} ao crédito da loja` +
        (absorvido > 0 ? `; ${tr(absorvido)} o cliente já tinha gasto e a loja absorveu` : ''),
    })
  }
  estornos(estado).push({
    lancamentoId,
    lojaId,
    clienteId,
    valorTroco: troco.valor,
    valorDevolvido: devolvido,
    valorAbsorvido: absorvido,
    motivo: texto,
    estornoLancamentoId: lancamento?.id,
    em: estado.hoje,
  })
  conferirInvariante(estado)
  return { lancamento, devolvido, absorvido }
}

/** Reciclar é de graça, de propósito: é o que mantém o cash girando na rede em vez de virar saque. */
export function reciclar(estado: Estado, lojaId: string, valor: number, chave?: string): Lancamento {
  const repetido = jaFeito(estado, chave)
  if (repetido) return repetido

  mover(estado, contaRecebido(lojaId), contaCredito(lojaId), valor, { venceEm: null })

  const lancamento = registrar(estado, {
    chave,
    tipo: 'reciclagem',
    de: contaRecebido(lojaId),
    para: contaCredito(lojaId),
    valor,
    descricao: `Reciclou ${tr(valor)} para dar de novo (sem taxa)`,
  })
  conferirInvariante(estado)
  return lancamento
}

export interface ResultadoSaque {
  lancamento: Lancamento
  taxa: number
  recebeEmReais: number
}

/**
 * A saída de dinheiro. A taxa não vira lucro escondido: ela continua existindo
 * como cash, no fundo de promoção -- ou seja, volta para a rede em campanha.
 * Só o que o lojista leva embora sai da custódia.
 */
export function sacar(estado: Estado, lojaId: string, valor: number, chave?: string): ResultadoSaque {
  const repetido = jaFeito(estado, chave)
  if (repetido) {
    const taxa = arredondar((repetido.valor * estado.config.taxaSaquePercentual) / 100)
    return { lancamento: repetido, taxa, recebeEmReais: arredondar(repetido.valor - taxa) }
  }

  const recebido = saldo(estado, contaRecebido(lojaId))
  if (valor <= 0) throw new ErroDeRegra('Saque precisa ser maior que zero.')
  if (recebido + 0.005 < valor) {
    throw new ErroDeRegra(`A loja recebeu ${tr(recebido)} de clientes; não dá para sacar ${tr(valor)}.`)
  }

  const taxa = arredondar((valor * estado.config.taxaSaquePercentual) / 100)
  const emReais = arredondar(valor - taxa)

  if (taxa > 0) {
    mover(estado, contaRecebido(lojaId), PROMOCIONAL, taxa, { venceEm: null, emissor: 'plataforma' })
    registrar(estado, {
      chave: null,
      tipo: 'taxa',
      de: contaRecebido(lojaId),
      para: PROMOCIONAL,
      valor: taxa,
      descricao: `Taxa de ${estado.config.taxaSaquePercentual}% do saque foi para o fundo de promoção`,
    })
  }

  // O que o lojista leva some do sistema: os lotes são destruídos e a custódia
  // cai exatamente o mesmo tanto. É o espelho do depósito.
  let restante = emReais
  for (const lote of lotesParaConsumir(estado, contaRecebido(lojaId))) {
    if (restante <= 0) break
    const usado = Math.min(lote.valor, restante)
    lote.valor = arredondar(lote.valor - usado)
    restante = arredondar(restante - usado)
  }
  estado.lotes = estado.lotes.filter((l) => l.valor > 0)
  estado.custodia = arredondar(estado.custodia - emReais)

  const lancamento = registrar(estado, {
    chave,
    tipo: 'saque',
    de: contaRecebido(lojaId),
    para: 'externo:banco',
    valor,
    descricao: `Sacou ${tr(valor)} e recebeu ${rs(emReais)} (taxa de ${rs(taxa)})`,
  })
  conferirInvariante(estado)
  return { lancamento, taxa, recebeEmReais: emReais }
}

/**
 * Passa o tempo. O que venceu sai do bolso de quem não usou e vira fundo de
 * promoção -- decisão do dono, e o dinheiro que dava lastro continua na
 * custódia, então a conta segue fechando.
 */
export function avancarPara(estado: Estado, novaData: string): Lancamento[] {
  if (diasEntre(estado.hoje, novaData) < 0) throw new ErroDeRegra('O relógio não anda para trás.')
  estado.hoje = novaData

  const vencidos = estado.lotes.filter(
    (l) => l.venceEm !== null && l.venceEm <= novaData && l.conta !== PROMOCIONAL,
  )

  const lancamentos: Lancamento[] = []
  for (const lote of vencidos) {
    const valor = lote.valor
    const conta = lote.conta
    lote.valor = 0
    estado.lotes.push({
      id: novoId(estado, 'lote'),
      conta: PROMOCIONAL,
      valor,
      emissor: 'plataforma',
      venceEm: null,
      criadoEm: novaData,
    })
    lancamentos.push(
      registrar(estado, {
        chave: null,
        tipo: 'vencimento',
        de: conta,
        para: PROMOCIONAL,
        valor,
        descricao: `Venceram ${tr(valor)} sem uso e foram para o fundo de promoção`,
      }),
    )
  }
  estado.lotes = estado.lotes.filter((l) => l.valor > 0)
  conferirInvariante(estado)
  return lancamentos
}

export function avancarDias(estado: Estado, dias: number): Lancamento[] {
  return avancarPara(estado, somarDias(estado.hoje, dias))
}

/**
 * Distribuir brinde é a única operação que parece criar cash do nada -- e não
 * cria: sai do fundo de promoção, que tem lastro. Se um dia a plataforma emitir
 * cash sem dinheiro atrás, o saque vira promessa e o modelo inteiro cai.
 */
export function distribuirPromocao(
  estado: Estado,
  clienteId: string,
  valor: number,
  chave?: string,
): Lancamento {
  const repetido = jaFeito(estado, chave)
  if (repetido) return repetido

  const fundo = saldo(estado, PROMOCIONAL)
  if (fundo + 0.005 < valor) {
    throw new ErroDeRegra(
      `O fundo tem ${tr(fundo)}. Para dar mais que isso, a plataforma precisa depositar dinheiro de verdade antes.`,
    )
  }

  mover(estado, PROMOCIONAL, contaAcumulo(clienteId), valor, {
    venceEm: somarDias(estado.hoje, estado.config.prazoAcumuloDias),
    emissor: 'plataforma',
  })

  const lancamento = registrar(estado, {
    chave,
    tipo: 'cashback',
    de: PROMOCIONAL,
    para: contaAcumulo(clienteId),
    valor,
    descricao: `Campanha da rede: ${tr(valor)} de brinde`,
  })
  conferirInvariante(estado)
  return lancamento
}

// --- estado inicial ------------------------------------------------------------

export function estadoVazio(hoje: string, config: Config = CONFIG_PADRAO): Estado {
  return {
    config: { ...config },
    hoje,
    lojas: [],
    clientes: [],
    lotes: [],
    lancamentos: [],
    pagamentosPendentes: [],
    pagamentosConfirmados: [],
    estornos: [],
    custodia: 0,
    proximoId: 0,
  }
}
