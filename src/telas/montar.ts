// ---------------------------------------------------------------------------
// AS TRÊS TELAS, prontas para montar em qualquer lugar com qualquer dado (19/11).
//
// Antes, cada página costurava a tela direto no banco (`main.ts`, `balcao.ts`, `admin.ts`). Agora a costura recebe o
// `Repositorio`: o site e o /app passam o banco de verdade, o /beta passa a demonstração. As telas são as MESMAS; só a
// resposta dos dados muda. O desenho de cada uma continua em `carteira/`, `balcao/` e `admin/`, testado montando a tela.
// ---------------------------------------------------------------------------

import { MARCA } from '../marca'
import type { Repositorio } from '../repositorio'
import { desenhar, type Acoes, type Dados } from '../carteira/tela'
import { desenharBalcao, type AcoesDoBalcao, type DadosDoBalcao, type ModoDoAtendimento } from '../balcao/tela'
import { desenharAdmin, type AcoesDoAdmin, type DadosDoAdmin } from '../admin/tela'
import { emReais, regraEmTexto } from '../admin/estado'
import { extrairToken } from '../lib/token'
import { ligarCamera, type EstadoDaCamera, type Leitor } from '../balcao/leitorQr'
import { fraseDoEstorno } from '../balcao/estado'
import { abrirFolhaDoQr, type Folha } from '../carteirinha/tela'
import { abrirFolhaDeRecarga, type FolhaDeRecarga } from '../recarga/folha'
import { rascunhoNovo } from '../loja/cadastro'

/** O que a montagem devolve: repintar quando os dados mudarem por fora, e desmontar ao sair da tela. */
export interface Montada {
  recarregar(): Promise<void>
  desmontar(): void
}

// --- a conta do cliente ------------------------------------------------------------

export interface OpcoesDaConta {
  /** Uma linha a mais na folha do QR (a demonstração explica como a loja lê sem câmera). */
  dicaDaCarteirinha?: (nome: string) => string
}

export function montarConta(onde: HTMLElement, repo: Repositorio, opcoes: OpcoesDaConta = {}): Montada {
  let folha: Folha | null = null
  const dados: Dados = {
    faltaConfigurar: repo.faltaConfigurar,
    logado: false,
    carteira: null,
    lojas: [],
    extrato: [],
    cobrancas: [],
    erro: null,
    ocupado: false,
  }
  const pintar = () => desenhar(onde, dados, acoes)

  async function carregar() {
    dados.logado = await repo.estaLogado()
    if (!dados.logado) {
      dados.carteira = null
      dados.carteirinha = null
      // AS LOJAS APARECEM ANTES DO LOGIN, de propósito: quem chegou sem conta precisa ver onde ganharia antes de
      // decidir entrar.
      dados.lojas = await repo.lerLojas().catch(() => [])
      return
    }
    dados.carteira = await repo.lerCarteira()
    dados.carteirinha = dados.carteira?.e_do_clube ? await repo.minhaCarteirinha().catch(() => null) : null
    dados.lojas = await repo.lerLojas().catch(() => [])
    dados.extrato = dados.carteira?.aderiu ? await repo.lerExtrato().catch(() => []) : []
    dados.cobrancas = dados.carteira?.aderiu ? await repo.lerMinhasCobrancas().catch(() => []) : []
  }

  /** Roda uma ação, mostra o erro em vez de engolir, e sempre repinta. */
  async function tentar(oQue: () => Promise<void>) {
    dados.ocupado = true
    dados.erro = null
    pintar()
    try {
      await oQue()
      await carregar()
    } catch (e) {
      dados.erro = repo.fraseDoErro(e)
    } finally {
      dados.ocupado = false
      pintar()
    }
  }

  const acoes: Acoes = {
    entrar: (email, senha) => tentar(() => repo.entrar(email, senha)),
    ativar: () => tentar(() => repo.ativar()),
    transferir: (valor) => tentar(() => repo.transferir(valor)),
    confirmar: (id) => tentar(() => repo.confirmarCobranca(id)),
    mostrarCarteirinha: () => {
      const c = dados.carteirinha
      if (!c || !c.ativa || folha) return
      folha = abrirFolhaDoQr({
        carteirinha: c,
        pedirQr: () => repo.qrDaCarteirinha(),
        fraseDoErro: (e) => repo.fraseDoErro(e),
        dica: opcoes.dicaDaCarteirinha?.(c.nome),
        aoFechar: () => {
          folha = null
        },
      })
    },
    sair: () =>
      tentar(async () => {
        await repo.sair()
        folha?.fechar()
        dados.carteira = null
        dados.carteirinha = null
        dados.extrato = []
        dados.cobrancas = []
      }),
  }

  const recarregar = async () => {
    pintar()
    if (repo.faltaConfigurar) return
    try {
      await carregar()
    } catch (e) {
      dados.erro = repo.fraseDoErro(e)
    }
    pintar()
  }
  void recarregar()
  return {
    recarregar,
    desmontar: () => {
      folha?.fechar()
      onde.replaceChildren()
    },
  }
}

// --- o balcão da loja --------------------------------------------------------------

export interface OpcoesDoBalcao {
  /** Sem câmera (a demonstração no computador): só o campo de digitar o código, e os atalhos de teste. */
  semCamera?: boolean
  /** Só no /beta: o botão que faz o papel do Mercado Pago avisando que o Pix foi pago. */
  simularPix?: (recargaId: string) => Promise<string>
}

export interface BalcaoMontado extends Montada {
  /** Lê um código como se a câmera tivesse lido (os atalhos da demonstração usam). */
  lerCodigo(texto: string): Promise<void>
}

export function montarBalcao(onde: HTMLElement, repo: Repositorio, opcoes: OpcoesDoBalcao = {}): BalcaoMontado {
  let folhaDaRecarga: FolhaDeRecarga | null = null
  const dados: DadosDoBalcao = {
    faltaConfigurar: repo.faltaConfigurar,
    logado: false,
    carregando: false,
    loja: null,
    cliente: null,
    modo: 'dar',
    cobrancas: [],
    confirmadas: [],
    trocosEstornaveis: [],
    estornoAberto: null,
    extrato: [],
    camera: opcoes.semCamera ? 'sem-camera' : 'ligando',
    erro: null,
    recado: null,
    ocupado: false,
  }
  let leitor: Leitor | null = null
  let montado = true
  const pintar = () => {
    if (montado) desenharBalcao(onde, dados, acoes)
  }

  async function tentar(oQue: () => Promise<void>) {
    dados.ocupado = true
    dados.erro = null
    pintar()
    try {
      await oQue()
    } catch (e) {
      dados.erro = repo.fraseDoErro(e)
    } finally {
      dados.ocupado = false
      pintar()
    }
  }

  /**
   * O token lido, seja da câmera ou do campo. 🔴 O TOKEN SE GASTA NA LEITURA (no Clube de verdade), então o atendimento
   * inteiro acontece com o cliente JÁ na tela: ler de novo exige outro QR. Por isso a câmera para assim que alguém é
   * reconhecido, e volta a ler quando o vendedor diz "atender outro".
   */
  async function lerCodigo(bruto: string) {
    const token = extrairToken(bruto)
    if (!token) {
      dados.erro = 'Isso não é um código de carteirinha. Peça para o cliente abrir a carteirinha dele.'
      pintar()
      return
    }
    await tentar(async () => {
      const cliente = await repo.lerCarteirinha(token)
      if (!cliente) {
        dados.erro = 'Não achei esse cliente. Peça para ele gerar o código de novo.'
        return
      }
      dados.cliente = cliente
      dados.modo = 'dar'
      dados.recado = null
      pararCamera()
    })
  }

  function pararCamera() {
    leitor?.parar()
    leitor = null
    acoes.video = null
  }

  async function ligar() {
    if (opcoes.semCamera || !montado || leitor || dados.cliente || !dados.loja) return
    leitor = await ligarCamera(
      (texto) => void lerCodigo(texto),
      (e: EstadoDaCamera) => {
        dados.camera = e
        pintar()
      },
    )
    acoes.video = leitor.video
    pintar()
  }

  const acoes: AcoesDoBalcao = {
    entrar: (email, senha) =>
      tentar(async () => {
        await repo.entrar(email, senha)
        await carregar()
      }),
    sair: () =>
      tentar(async () => {
        pararCamera()
        await repo.sair()
        dados.loja = null
        dados.cliente = null
        dados.cobrancas = []
        dados.confirmadas = []
        dados.trocosEstornaveis = []
        dados.estornoAberto = null
        dados.extrato = []
        dados.logado = false
      }),
    lerCodigo: (codigo) => lerCodigo(codigo),
    darCashback: (valorDaCompra) =>
      tentar(async () => {
        const c = dados.cliente
        if (!c) return
        await repo.darCashback(c.cliente_id, valorDaCompra, c.validacao_id)
        dados.recado = `${MARCA.nome} lançado para ${c.nome}.`
        dados.cliente = null
        await carregar()
        void ligar()
      }),
    cobrar: (valorDaCompra, valorEmCash) =>
      tentar(async () => {
        const c = dados.cliente
        if (!c) return
        await repo.pedirPagamento(c.cliente_id, valorDaCompra, valorEmCash)
        dados.recado = `Cobrança enviada. ${c.nome} confirma no celular dele.`
        dados.cliente = null
        await carregar()
        void ligar()
      }),
    darTrocoDaCobranca: (cobrancaId) =>
      tentar(async () => {
        const compra = dados.confirmadas.find((c) => c.id === cobrancaId)
        // Sem valor: quem calcula o que foi pago (compra menos o troco usado) é o banco.
        await repo.darTrocoDaCobranca(cobrancaId, null)
        dados.recado = `${MARCA.nome}: ${MARCA.moeda} lançado para ${compra?.cliente_nome ?? 'o cliente'}, só sobre o que foi pago.`
        await carregar()
      }),
    dispensarTroco: (cobrancaId) =>
      tentar(async () => {
        await repo.dispensarTroco(cobrancaId)
        dados.recado = `Combinado: sem ${MARCA.moeda} nessa compra.`
        await carregar()
      }),
    estornarTroco: (lancamentoId, motivo) =>
      tentar(async () => {
        const r = await repo.estornarTroco(lancamentoId, motivo)
        dados.estornoAberto = null
        dados.recado = `${MARCA.nome}: estorno feito. ${fraseDoEstorno(r.devolvido, r.absorvido)}.`
        await carregar()
      }),
    abrirEstorno: (lancamentoId) => {
      dados.estornoAberto = lancamentoId
      dados.erro = null
      pintar()
    },
    pedirSaque: (valor) =>
      tentar(async () => {
        await repo.pedirSaque(valor)
        dados.recado = 'Saque pedido. A plataforma paga e marca aqui.'
        await carregar()
      }),
    limparAtendimento: () => {
      dados.cliente = null
      dados.erro = null
      pintar()
      void ligar()
    },
    escolher: (modo: ModoDoAtendimento) => {
      dados.modo = modo
      pintar()
    },
    pedirParaSerLoja: (pedido) =>
      tentar(async () => {
        await repo.pedirParaSerLoja(pedido)
        if (dados.rascunhoDoCadastro) dados.rascunhoDoCadastro.corrigindo = false
        dados.recado = 'Pedido enviado! A resposta aparece aqui, nesta tela.'
        await carregar()
      }),
    repintar: () => pintar(),
    abrirRecarga: () => {
      if (folhaDaRecarga) return
      folhaDaRecarga = abrirFolhaDeRecarga({
        repo,
        simularPix: opcoes.simularPix,
        aoCreditar: () => {
          dados.recado = 'Crédito na conta. Já dá para dar troco.'
          void recarregar()
        },
        aoFechar: () => {
          folhaDaRecarga = null
        },
      })
    },
    video: null,
  }

  async function carregar() {
    dados.logado = await repo.estaLogado()
    if (!dados.logado) {
      dados.loja = null
      return
    }
    dados.carregando = true
    pintar()
    try {
      dados.loja = await repo.lerMinhaLoja()
      // Quem entrou e ainda não é loja vê o cadastro: o pedido dele, se já mandou.
      if (!dados.loja) {
        dados.rascunhoDoCadastro ??= rascunhoNovo()
        dados.pedidoDeLoja = await repo.meuPedidoDeLoja().catch(() => null)
      }
      if (dados.loja) {
        dados.cobrancas = await repo.lerCobrancas().catch(() => [])
        // D1: onde o banco ainda não tem a 0029, a lista vem vazia e o balcão segue como antes.
        dados.confirmadas = await repo.lerConfirmadas().catch(() => [])
        // D2: o mesmo cuidado (o banco sem a 0030 ainda não tem a lista dos trocos estornáveis).
        dados.trocosEstornaveis = await repo.lerTrocosEstornaveis().catch(() => [])
        dados.extrato = await repo.lerExtratoDaLoja().catch(() => [])
      }
    } finally {
      dados.carregando = false
    }
  }

  // A câmera NÃO fica acesa quando ninguém está olhando: luz acesa no balcão assusta cliente, e gasta bateria.
  const aoMudarVisibilidade = () => {
    if (document.hidden) pararCamera()
    else void ligar()
  }
  document.addEventListener('visibilitychange', aoMudarVisibilidade)

  /**
   * D1: enquanto há cobrança esperando o cliente confirmar, o balcão olha de novo a cada 4 s, para o troco da compra
   * aparecer sozinho quando ele confirma. Só repinta se mudou (repintar apaga o que o vendedor está digitando).
   */
  async function olharAsEsperas() {
    if (!montado || !dados.loja || dados.ocupado || dados.cobrancas.length === 0) return
    if (typeof document !== 'undefined' && document.hidden) return
    try {
      const [cobrancas, confirmadas] = await Promise.all([repo.lerCobrancas(), repo.lerConfirmadas()])
      const ids = (xs: { id: string }[]) => xs.map((x) => x.id).join(',')
      if (ids(cobrancas) === ids(dados.cobrancas) && ids(confirmadas) === ids(dados.confirmadas)) return
      const novas = confirmadas.filter((c) => !dados.confirmadas.some((x) => x.id === c.id))
      dados.cobrancas = cobrancas
      dados.confirmadas = confirmadas
      if (novas.length > 0) {
        dados.recado = `${novas[0].cliente_nome} confirmou a cobrança. Dê o ${MARCA.moeda} da compra na lista "Compras para dar o ${MARCA.moeda}".`
      }
      pintar()
    } catch {
      /* a próxima volta tenta de novo */
    }
  }
  const relogioDasEsperas = setInterval(() => void olharAsEsperas(), 4000)

  const recarregar = async () => {
    pintar()
    if (repo.faltaConfigurar) return
    try {
      await carregar()
    } catch (e) {
      dados.erro = repo.fraseDoErro(e)
    }
    pintar()
    if (dados.loja) void ligar()
  }
  void recarregar()

  return {
    recarregar,
    lerCodigo,
    desmontar: () => {
      montado = false
      clearInterval(relogioDasEsperas)
      folhaDaRecarga?.fechar()
      pararCamera()
      document.removeEventListener('visibilitychange', aoMudarVisibilidade)
      onde.replaceChildren()
    },
  }
}

// --- o administrador ---------------------------------------------------------------

export function montarAdmin(onde: HTMLElement, repo: Repositorio): Montada {
  const dados: DadosDoAdmin = {
    faltaConfigurar: repo.faltaConfigurar,
    logado: false,
    naoEAdmin: false,
    painel: null,
    busca: '',
    achados: null,
    lojas: [],
    saques: [],
    depositoPendente: null,
    erro: null,
    recado: null,
    ocupado: false,
  }
  /** A chave do depósito nasce quando a confirmação aparece: dois toques no "Confirmo" são UM depósito. */
  let chaveDoDeposito = ''
  const pintar = () => desenharAdmin(onde, dados, acoes)

  async function recarregarDados() {
    try {
      const [painel, lojas, saques] = await Promise.all([repo.lerPainel(), repo.lerLojasDoAdmin(), repo.lerSaquesPedidos()])
      dados.painel = painel
      dados.lojas = lojas
      dados.saques = saques
      // As recargas e os pedidos de loja vêm à parte: se a função ainda não existir no banco, o resto continua de pé.
      dados.recargas = await repo.lerRecargas().catch(() => undefined)
      dados.pedidosDeLoja = await repo.lerPedidosDeLoja().catch(() => undefined)
      dados.naoEAdmin = false
    } catch (e) {
      if (repo.eSoAdmin(e)) {
        dados.naoEAdmin = true
        return
      }
      throw e
    }
  }

  async function tentar(oQue: () => Promise<void>) {
    dados.ocupado = true
    dados.erro = null
    dados.recado = null
    pintar()
    try {
      await oQue()
    } catch (e) {
      dados.erro = repo.fraseDoErro(e)
    } finally {
      dados.ocupado = false
      pintar()
    }
  }

  const acoes: AcoesDoAdmin = {
    entrar: (email, senha) =>
      tentar(async () => {
        await repo.entrar(email, senha)
        dados.logado = true
        await recarregarDados()
      }),
    sair: () =>
      tentar(async () => {
        await repo.sair()
        dados.logado = false
        dados.painel = null
        dados.lojas = []
        dados.saques = []
        dados.achados = null
        dados.naoEAdmin = false
      }),
    buscar: (texto) =>
      tentar(async () => {
        dados.busca = texto.trim()
        dados.achados = await repo.buscarLojistas(dados.busca)
      }),
    vincular: (origem, origemId, troco, descontoNoCaixa) =>
      tentar(async () => {
        const lojaId = await repo.vincularLojista(origem, origemId, troco)
        // As duas porcentagens moram juntas: vincular põe o troco; as regras põem o desconto no caixa (0 = só troco).
        await repo.salvarRegrasDaLoja(lojaId, troco, descontoNoCaixa)
        const nome = dados.achados?.find((a) => a.origem_id === origemId)?.nome ?? 'A loja'
        dados.achados = dados.busca ? await repo.buscarLojistas(dados.busca) : dados.achados
        await recarregarDados()
        dados.recado = `${nome} está no ${MARCA.nome}: ${regraEmTexto(troco, descontoNoCaixa)}. Agora registre o depósito dela.`
      }),
    salvarRegras: (lojaId, troco, descontoNoCaixa, trocoFixo, compraMinima) =>
      tentar(async () => {
        await repo.salvarRegrasDaLoja(lojaId, troco, descontoNoCaixa, trocoFixo, compraMinima)
        const nome = dados.lojas.find((l) => l.loja_id === lojaId)?.nome ?? 'A loja'
        await recarregarDados()
        dados.recado = `${nome}: ${regraEmTexto(troco, descontoNoCaixa, trocoFixo, compraMinima)}. O balcão dela já mostra a regra nova.`
      }),
    prepararDeposito: (lojaId, valor) => {
      const loja = dados.lojas.find((l) => l.loja_id === lojaId)
      if (!loja) return
      chaveDoDeposito = `deposito:${lojaId}:${Date.now()}:${Math.random().toString(36).slice(2, 10)}`
      dados.depositoPendente = { loja_id: lojaId, nome: loja.nome, valor }
      dados.erro = null
      dados.recado = null
      pintar()
      onde.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
    },
    confirmarDeposito: () =>
      tentar(async () => {
        const p = dados.depositoPendente
        if (!p) return
        await repo.registrarDeposito(p.loja_id, p.valor, chaveDoDeposito)
        dados.depositoPendente = null
        await recarregarDados()
        dados.recado = `Depósito de ${emReais(p.valor)} registrado para ${p.nome}.`
      }),
    cancelarDeposito: () => {
      dados.depositoPendente = null
      pintar()
    },
    pagarSaque: (id) =>
      tentar(async () => {
        try {
          await repo.pagarSaque(id)
          dados.recado = 'Saque marcado como pago.'
        } finally {
          await recarregarDados()
        }
      }),
    procurarParaPedido: async (pedidoId, nome) => {
      dados.analise = { pedidoId, passo: 'buscar', achados: null }
      pintar()
      try {
        // Pelas palavras do nome: "Ótica Nova Visão" acha "Ótica Visão" pela primeira palavra que bater.
        const achados = await repo.buscarLojistas(nome)
        if (dados.analise?.pedidoId === pedidoId) dados.analise.achados = achados
      } catch (e) {
        dados.erro = repo.fraseDoErro(e)
        dados.analise = null
      }
      pintar()
    },
    escolherVinculo: (pedidoId, origem, origemId, rotulo) => {
      dados.analise = { pedidoId, passo: 'confirmar', escolha: { origem, origemId, rotulo } }
      pintar()
    },
    aprovarPedido: () =>
      tentar(async () => {
        const a = dados.analise
        if (!a?.escolha) return
        try {
          await repo.aprovarLoja(a.pedidoId, a.escolha.origem, a.escolha.origemId)
          dados.recado = 'Loja aprovada: já está no Troco Prime e é parceira do Clube Prime. Ela entra pelo balcão e põe crédito por Pix.'
        } finally {
          dados.analise = null
          await recarregarDados()
        }
      }),
    prepararRecusa: (pedidoId) => {
      dados.analise = { pedidoId, passo: 'recusar' }
      pintar()
    },
    recusarPedido: (motivo) =>
      tentar(async () => {
        const a = dados.analise
        if (!a) return
        try {
          await repo.recusarLoja(a.pedidoId, motivo)
          dados.recado = 'Pedido recusado. A loja vê o motivo no balcão.'
        } finally {
          dados.analise = null
          await recarregarDados()
        }
      }),
    cancelarPedido: () => {
      dados.analise = null
      pintar()
    },
    prepararRecarga: (id) => {
      dados.recargaAConfirmar = id
      pintar()
    },
    cancelarRecarga: () => {
      dados.recargaAConfirmar = null
      pintar()
    },
    confirmarRecarga: () =>
      tentar(async () => {
        const id = dados.recargaAConfirmar
        if (!id) return
        try {
          const r = await repo.confirmarRecarga(id)
          dados.recado = r === 'ja_paga' ? 'Essa recarga já estava paga.' : 'Recarga confirmada: o crédito entrou na loja.'
        } finally {
          dados.recargaAConfirmar = null
          await recarregarDados()
        }
      }),
    recusarSaque: (id) =>
      tentar(async () => {
        try {
          await repo.recusarSaque(id)
          dados.recado = 'Saque recusado. O valor continua no recebido da loja.'
        } finally {
          await recarregarDados()
        }
      }),
    vencerAgora: () =>
      tentar(async () => {
        const n = await repo.vencerAgora()
        await recarregarDados()
        dados.recado = n === 0 ? 'Nada para vencer hoje.' : `${n} ${n === 1 ? 'lote venceu' : 'lotes venceram'} e foram para o fundo.`
      }),
  }

  const recarregar = async () => {
    pintar()
    if (repo.faltaConfigurar) return
    try {
      dados.logado = await repo.estaLogado()
      if (dados.logado) await recarregarDados()
    } catch (e) {
      dados.erro = repo.fraseDoErro(e)
    }
    pintar()
  }
  void recarregar()
  return { recarregar, desmontar: () => onde.replaceChildren() }
}
