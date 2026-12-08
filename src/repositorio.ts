// ---------------------------------------------------------------------------
// TUDO O QUE AS TELAS PEDEM AOS DADOS, numa interface só (19/11).
//
// Duas respostas para a mesma pergunta, como no Aviso de Entrega (`src/lib/dados/tipos.ts` de lá):
//   - o BANCO (`repositorioDoBanco`, abaixo): o site, o /app e o balcão de verdade, pela fronteira `public.cash_*`;
//   - a DEMONSTRAÇÃO (`demonstracao/repositorio.ts`): o /beta, com o motor de dinheiro do navegador
//     (`nucleo/livro.ts`, as mesmas regras do banco) e os dados de teste guardados só neste aparelho.
//
// As telas não sabem de qual dos dois vem a resposta. É isso que deixa ele testar o aplicativo inteiro no /beta sem
// encostar em dinheiro de ninguém.
// ---------------------------------------------------------------------------

import type { Carteira, CobrancaDoCliente, Lancamento, LojaDaRede } from './carteira/estado'
import type { Cliente, Cobranca, CompraConfirmada, MinhaLoja, ResultadoDoEstorno, TrocoEstornavel } from './balcao/estado'
import type { Achado, LojaAdmin, Painel, SaquePedido } from './admin/estado'
import type { CarteirinhaDoClube, QrDaCarteirinha } from './carteirinha/estado'
import type { Recarga, RecargaAdmin, RecargaCriada } from './recarga/estado'
import type { DadosDoPedidoDeLoja, MeuPedidoDeLoja, OrigemDaAprovacao, PedidoDeLojaAdmin } from './loja/estado'
import * as banco from './dados'

export interface Repositorio {
  readonly modo: 'banco' | 'demonstracao'
  /** Só no banco: publicado sem as variáveis do Supabase. */
  readonly faltaConfigurar: boolean
  fraseDoErro(e: unknown): string

  // a conta
  estaLogado(): Promise<boolean>
  entrar(email: string, senha: string): Promise<void>
  sair(): Promise<void>

  // o cliente
  lerCarteira(): Promise<Carteira | null>
  ativar(): Promise<void>
  transferir(valor: number): Promise<void>
  lerLojas(busca?: string): Promise<LojaDaRede[]>
  lerExtrato(): Promise<Lancamento[]>
  lerMinhasCobrancas(): Promise<CobrancaDoCliente[]>
  confirmarCobranca(id: string): Promise<void>
  /** A carteirinha do Clube de quem está logado; `null` para quem não é do Clube. */
  minhaCarteirinha(): Promise<CarteirinhaDoClube | null>
  /** O QR de 90 s que a loja lê. */
  qrDaCarteirinha(): Promise<QrDaCarteirinha>

  // o balcão
  lerMinhaLoja(): Promise<MinhaLoja | null>
  lerCarteirinha(token: string): Promise<Cliente | null>
  darCashback(clienteId: string, valorDaCompra: number, validacaoId: string | null): Promise<void>
  pedirPagamento(clienteId: string, valorDaCompra: number, valorEmCash: number): Promise<void>
  lerCobrancas(): Promise<Cobranca[]>
  /** D1: as compras pagas com troco que o cliente já confirmou e esperam o troco novo (sobre o valor pago). */
  lerConfirmadas(): Promise<CompraConfirmada[]>
  /** D1: dá o troco da compra confirmada. Não leva valor: quem calcula o que foi pago é o banco. */
  darTrocoDaCobranca(cobrancaId: string, validacaoId?: string | null): Promise<void>
  /** D1: a loja escolhe não dar troco naquela compra. */
  dispensarTroco(cobrancaId: string): Promise<void>
  /** D2: os trocos que a loja deu dentro do prazo do estorno (30 dias), com o que já foi estornado. */
  lerTrocosEstornaveis(): Promise<TrocoEstornavel[]>
  /** D2: estorna o troco de uma compra devolvida. Devolve quanto voltou ao crédito da loja e quanto ela absorveu. */
  estornarTroco(lancamentoId: string, motivo: string): Promise<ResultadoDoEstorno>
  lerExtratoDaLoja(): Promise<Lancamento[]>
  pedirSaque(valor: number): Promise<void>
  /** A recarga por Pix (19/11): abre o Pix do valor pedido (mínimo R$ 100). */
  pedirRecarga(valor: number): Promise<RecargaCriada>
  lerMinhasRecargas(): Promise<Recarga[]>
  /** O cadastro da loja (22/11, 0028): quem ainda não é loja pede, e acompanha o pedido. */
  pedirParaSerLoja(dados: DadosDoPedidoDeLoja): Promise<string>
  meuPedidoDeLoja(): Promise<MeuPedidoDeLoja | null>

  // o administrador
  eSoAdmin(e: unknown): boolean
  lerPainel(): Promise<Painel | null>
  buscarLojistas(busca: string): Promise<Achado[]>
  vincularLojista(origem: Achado['origem'], origemId: string, percentual: number): Promise<string>
  /**
   * As regras da loja. Com `trocoFixo` e `compraMinima` (D3, 0031) muda as quatro; sem eles, só as duas porcentagens e o
   * fixo que a loja já tem fica como está (é o que o "vincular" faz).
   */
  salvarRegrasDaLoja(
    lojaId: string,
    troco: number,
    descontoNoCaixa: number,
    trocoFixo?: number,
    compraMinima?: number,
  ): Promise<void>
  lerLojasDoAdmin(): Promise<LojaAdmin[]>
  registrarDeposito(lojaId: string, valor: number, chave: string): Promise<void>
  lerSaquesPedidos(): Promise<SaquePedido[]>
  pagarSaque(id: string): Promise<void>
  recusarSaque(id: string): Promise<void>
  vencerAgora(): Promise<number>
  lerRecargas(): Promise<RecargaAdmin[]>
  /** Para quando o aviso do Mercado Pago não chegou: o administrador conferiu no extrato. */
  confirmarRecarga(id: string): Promise<string>
  lerPedidosDeLoja(): Promise<PedidoDeLojaAdmin[]>
  /** Aprova: vincula (Troco Prime, Catálogo ou QR Único) e a loja vira parceira do Clube. Devolve o id da loja. */
  aprovarLoja(pedidoId: string, origem: OrigemDaAprovacao, origemId?: string | null): Promise<string>
  recusarLoja(pedidoId: string, motivo: string): Promise<void>
}

/** O banco de verdade: as mesmas funções de `dados.ts`, que o site já usava. */
export const repositorioDoBanco: Repositorio = {
  modo: 'banco',
  faltaConfigurar: banco.faltaConfigurar,
  fraseDoErro: banco.fraseDoErro,
  estaLogado: banco.estaLogado,
  entrar: banco.entrar,
  sair: banco.sair,
  lerCarteira: banco.lerCarteira,
  ativar: banco.ativar,
  transferir: banco.transferir,
  lerLojas: banco.lerLojas,
  lerExtrato: banco.lerExtrato,
  lerMinhasCobrancas: banco.lerMinhasCobrancas,
  confirmarCobranca: banco.confirmarCobranca,
  minhaCarteirinha: banco.lerMinhaCarteirinha,
  qrDaCarteirinha: banco.pedirQrDaCarteirinha,
  lerMinhaLoja: banco.lerMinhaLoja,
  lerCarteirinha: banco.lerCarteirinha,
  darCashback: banco.darCashback,
  pedirPagamento: banco.pedirPagamento,
  lerCobrancas: banco.lerCobrancas,
  lerConfirmadas: banco.lerConfirmadas,
  darTrocoDaCobranca: banco.darTrocoDaCobranca,
  dispensarTroco: banco.dispensarTroco,
  lerTrocosEstornaveis: banco.lerTrocosEstornaveis,
  estornarTroco: banco.estornarTroco,
  lerExtratoDaLoja: banco.lerExtratoDaLoja,
  pedirSaque: banco.pedirSaque,
  eSoAdmin: banco.eSoAdmin,
  lerPainel: banco.lerPainel,
  buscarLojistas: banco.buscarLojistas,
  vincularLojista: banco.vincularLojista,
  salvarRegrasDaLoja: banco.salvarRegrasDaLoja,
  lerLojasDoAdmin: banco.lerLojasDoAdmin,
  registrarDeposito: banco.registrarDeposito,
  lerSaquesPedidos: banco.lerSaquesPedidos,
  pagarSaque: banco.pagarSaque,
  recusarSaque: banco.recusarSaque,
  vencerAgora: banco.vencerAgora,
  pedirRecarga: banco.pedirRecarga,
  lerMinhasRecargas: banco.lerMinhasRecargas,
  lerRecargas: banco.lerRecargasDoAdmin,
  confirmarRecarga: banco.confirmarRecarga,
  pedirParaSerLoja: banco.pedirParaSerLoja,
  meuPedidoDeLoja: banco.meuPedidoDeLoja,
  lerPedidosDeLoja: banco.lerPedidosDeLoja,
  aprovarLoja: banco.aprovarLoja,
  recusarLoja: banco.recusarLoja,
}
