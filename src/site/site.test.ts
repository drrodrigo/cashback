// O SITE DO trocoprime.com.br (06/12). Três travas:
//
// 1. A raiz só vai para o site NO DOMÍNIO NOVO. A raiz deste projeto é a CONTA da pessoa, e é ela que o /cashback do
//    Clube Prime repassa (`cashback-snowy.vercel.app`). Um desvio da raiz sem a condição do domínio troca a conta pelo
//    site dentro do Clube, sem erro nenhum na tela.
// 2. O /inicio vem ANTES do "pega tudo" (`/(.*)` → conta). Depois dele, nunca é alcançado.
// 3. Os números que o site escreve são os das regras: regra que mora em dois lugares muda nos DOIS. Mudou o gatilho, a
//    recarga mínima ou um prazo, este teste fica vermelho até o texto do site mudar junto.
//
// Falsificada em 06/12: tirar o `has` do primeiro desvio, pôr o /inicio depois do `/(.*)` e trocar o gatilho para 40
// deixam, cada um, o seu teste vermelho.
/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import site from '../../site.html?raw'
import vercelBruto from '../../vercel.json?raw'
import { CONFIG_PADRAO } from '../nucleo/livro'
import { RECARGA_MINIMA } from '../recarga/estado'
import { rotaDoEndereco } from '../app/casca'

interface Regra {
  source: string
  destination: string
  has?: { type: string; value: string }[]
}
const vercel = JSON.parse(vercelBruto) as { redirects?: Regra[]; rewrites: Regra[] }

const DOMINIOS = ['www.trocoprime.com.br', 'trocoprime.com.br']
const PUBLICOS = import.meta.glob('../../public/*', { query: '?url', import: 'default', eager: true })

/** Os desvios da raiz que valeriam para um endereço (sem `has`, valem para todos). */
export function desviosDaRaizPara(regras: Regra[], host: string): Regra[] {
  return regras.filter((r) => r.source === '/' && (!r.has || r.has.some((h) => h.type === 'host' && h.value === host)))
}

/** Para onde o endereço vai pelos repasses, na ordem (o primeiro que casa ganha). */
export function repasseDe(regras: Regra[], caminho: string): string | null {
  for (const r of regras) {
    const padrao = new RegExp(`^${r.source.replace('(.*)', '.*')}$`)
    if (padrao.test(caminho)) return r.destination
  }
  return null
}

describe('o site do trocoprime.com.br', () => {
  it('a raiz vai para o site no domínio novo, e só nele', () => {
    const desvios = vercel.redirects ?? []
    for (const host of DOMINIOS) {
      const d = desviosDaRaizPara(desvios, host)
      expect(d, host).toHaveLength(1)
      expect(d[0].destination, host).toMatch(/\/inicio$/)
    }
    // a raiz do projeto, que o /cashback do Clube repassa, continua sendo a conta
    expect(desviosDaRaizPara(desvios, 'cashback-snowy.vercel.app')).toEqual([])
  })

  it('a trava da raiz pega o desvio sem domínio (falsificada)', () => {
    const semDominio: Regra[] = [{ source: '/', destination: '/inicio' }]
    expect(desviosDaRaizPara(semDominio, 'cashback-snowy.vercel.app')).toHaveLength(1)
  })

  it('o /inicio abre o site, e a raiz e o resto continuam na conta', () => {
    expect(repasseDe(vercel.rewrites, '/inicio')).toBe('/site.html')
    expect(repasseDe(vercel.rewrites, '/qualquer-coisa')).toBe('/index.html')
    expect(repasseDe(vercel.rewrites, '/app')).toBe('/app.html')
  })

  it('a trava da ordem pega o /inicio depois do "pega tudo" (falsificada)', () => {
    const foraDeOrdem: Regra[] = [
      { source: '/(.*)', destination: '/index.html' },
      { source: '/inicio', destination: '/site.html' },
    ]
    expect(repasseDe(foraDeOrdem, '/inicio')).toBe('/index.html')
  })

  // 08/12, ele: *"Troco Prime, a gente pode lançar que ele é um sistema de cashback do BipChat (...) ele está dentro do
  // BipChat, ele funciona com o BipChat, a pessoa tem que ter o BipChat para participar"*. (Isto troca a decisão de 06/12,
  // que mandava o cliente se cadastrar no QR Bio.) O cliente vai para o BipeChat (baixar ou abrir no navegador); a loja
  // continua indo para a porta dela no aplicativo do Troco Prime.
  it('o cliente vai para o BipeChat (nunca mais para o cadastro do QR Bio), e a loja vai para a porta dela no aplicativo', () => {
    expect(site).toContain('<a class="botao" href="https://www.bipechat.com.br/#baixar">Baixar o BipeChat</a>')
    expect(site).toContain('<a class="botao botao-pequeno" href="https://www.bipechat.com.br/app">Entrar</a>')
    expect(site).toContain('para participar, você precisa ter o BipeChat')
    expect(site).not.toMatch(/qrbio/i)
    expect(site).not.toContain('QR Bio')
    expect(site).not.toContain('/app#cliente')
    const portas = [...site.matchAll(/href="\/app#(\w+)"/g)].map((m) => m[1])
    expect(portas).toContain('loja')
    for (const p of portas) expect(rotaDoEndereco(`#${p}`), p).toBe(p)
  })

  // 08/12, ele: *"para o cara ser associado, ele tem que ter uma conta com a gente (...) um catálogo de produtos no catálogo
  // online. Aí, se você ainda não tem, cadastre-se. Crie o seu aqui agora. Na parte inicial do site, na divulgação, a gente
  // já tem que deixar isso escrito"*. A loja só entra no Troco Prime tendo loja no Catálogo Online (é de lá que vêm os
  // produtos e as ofertas), e o site diz isso no topo, na parte da loja e nas dúvidas, com o caminho para criar a dela.
  it('o site diz que a loja precisa estar no Catálogo Online e leva ao cadastro de lá', () => {
    // no TOPO (a divulgação, o que ele pediu primeiro), antes da parte da loja
    const topo = site.slice(0, site.indexOf('id="para-lojas"'))
    expect(topo).toContain('<strong>É loja?</strong> Para participar do Troco Prime, a sua loja precisa estar no Catálogo Online')
    expect(site).toContain('Para entrar, a sua loja precisa estar no Catálogo Online.')
    expect(site).toContain('Como a minha loja entra no Troco Prime?')
    expect(site).not.toContain('Entrar é pelo aplicativo')
    // o cadastro do Catálogo Online aparece no topo, na parte da loja (botão) e nas dúvidas
    const cadastros = site.match(/href="https:\/\/www\.catalogoonline\.net\.br\/cadastro"/g) ?? []
    expect(cadastros.length).toBe(3)
    expect(site).toContain('>Criar minha loja no Catálogo Online</a>')
    // quem já tem loja continua indo para a porta da loja no aplicativo
    expect(site).toContain('href="/app#loja">Já tenho loja: quero ser loja</a>')
  })

  it('os números do site são os das regras', () => {
    expect(CONFIG_PADRAO.gatilho).toBe(30)
    expect(site).toContain(`Juntou ${CONFIG_PADRAO.gatilho}, gasta em`)
    expect(site).toContain(`Quando juntar ${CONFIG_PADRAO.gatilho} de troco.`)
    expect(RECARGA_MINIMA).toBe(100)
    expect(site).toContain(`Crédito por Pix, a partir de R$ ${RECARGA_MINIMA}.`)
    expect(CONFIG_PADRAO.prazoAcumuloDias).toBe(365)
    expect(site).toContain('O que está juntando vale por 1 ano.')
    expect(CONFIG_PADRAO.prazoGastoDias).toBe(30)
    expect(site).toContain(`O que você liberou vale ${CONFIG_PADRAO.prazoGastoDias} dias`)
    // sem o dobro (0023): o exemplo do cupom é o percentual da loja, e nada mais
    expect(CONFIG_PADRAO.multiplicadorPresencial).toBe(1)
  })

  // 06/12, ele: *"é um sistema de cashback (...) tem que estar dentro do contexto do site lá, a gente tem que destacar
  // isso aí"*. O site DIZ que é cashback: no título (aba e Google), na descrição, no topo e no cupom. O aplicativo segue
  // falando "troco" (a trava de `aMarcaMoraNumLugarSo.test.ts` continua valendo para as telas).
  it('diz que é cashback: no título, na descrição, no topo e no cupom', () => {
    expect(site).toContain('<title>Troco Prime — o cashback do BipeChat</title>')
    expect(site).toMatch(/<meta\s+name="description"\s+content="Troco Prime é o cashback do BipeChat/)
    expect(site).toContain('<h1>O cashback do BipeChat.</h1>')
    expect(site).toContain('<span>Cashback 10%</span>')
  })

  it('o cashback é em pontos: nunca "moeda" nem "meio de pagamento"', () => {
    const texto = site.replace(/<[^>]+>/g, ' ')
    expect(texto).toContain('é cashback em pontos de fidelidade')
    expect(texto).not.toMatch(/\bmoeda\b/i)
    expect(texto).not.toMatch(/meio de pagamento/i)
  })

  it('a imagem do link compartilhado (WhatsApp) existe e tem o tamanho que o site declara', () => {
    expect(site).toContain('content="https://www.trocoprime.com.br/og-troco-prime.png"')
    expect(Object.keys(PUBLICOS)).toContain('../../public/og-troco-prime.png')
    expect(site).toContain('og:image:width" content="1200"')
    expect(site).toContain('og:image:height" content="630"')
  })

  // 06/12: a ilustração veio do ChatGPT; a logo e o ícone são do desenho em vetor (T dentro do anel redondo, o "T da
  // seta redonda"), em `docs/marca/logo-troco-prime.svg`. A MESMA logo colorida vai no topo e no rodapé: o rodapé é claro
  // (ele não gostou do verde escuro com a logo branca). Falsificada em 06/12: pôr a largura 106 (a da logo antiga) no
  // `<img>` do topo deixa o teste da proporção vermelho; pôr a logo branca de volta no rodapé deixa o do rodapé vermelho.
  it('as imagens existem e estão no lugar: a mesma logo colorida no topo e no rodapé, e a ilustração no alto', () => {
    for (const f of ['logo-troco-prime-grande.png', 'ilustracao-balcao.webp']) {
      expect(Object.keys(PUBLICOS), f).toContain(`../../public/${f}`)
    }
    const cabeca = site.slice(site.indexOf('<header class="cabeca">'), site.indexOf('</header>'))
    const rodape = site.slice(site.indexOf('<footer class="rodape">'), site.indexOf('</footer>'))
    expect(cabeca).toContain('src="/logo-troco-prime-grande.png"')
    expect(rodape).toContain('src="/logo-troco-prime-grande.png"')
    // a logo branca (fundo verde) e a de 336 px da logo antiga não voltam
    expect(site).not.toContain('logo-troco-prime-branca')
    expect(site).not.toContain('src="/logo-troco-prime.png"')
    expect(Object.keys(PUBLICOS)).not.toContain('../../public/logo-troco-prime-branca.png')
  })

  it('a logo do topo e a do rodapé declaram a proporção do arquivo (não saem esticadas)', () => {
    const b = readFileSync(new URL('../../public/logo-troco-prime-grande.png', import.meta.url))
    const proporcao = b.readUInt32BE(16) / b.readUInt32BE(20)
    const tags = [...site.matchAll(/<img\s[^>]*src="\/logo-troco-prime-grande\.png"[^>]*>/g)].map((m) => m[0])
    expect(tags).toHaveLength(2)
    for (const tag of tags) {
      const w = Number(tag.match(/width="(\d+)"/)?.[1])
      const h = Number(tag.match(/height="(\d+)"/)?.[1])
      expect(Math.abs(w / h - proporcao) / proporcao, tag).toBeLessThan(0.02)
    }
  })

  it('a ilustração tem descrição de verdade, tamanho declarado e carrega primeiro (é a imagem do alto)', () => {
    const tag = site.match(/<img\s[^>]*src="\/ilustracao-balcao\.webp"[^>]*>/)?.[0] ?? ''
    expect(tag).toContain('width="1200"')
    expect(tag).toContain('height="900"')
    expect(tag).toContain('fetchpriority="high"')
    expect(tag).not.toContain('loading="lazy"')
    const alt = tag.match(/alt="([^"]*)"/)?.[1] ?? ''
    expect(alt.length).toBeGreaterThan(40)
    expect(alt).toMatch(/QR/)
  })

  it('tem a assinatura da casa no rodapé', () => {
    expect(site).toContain('Desenvolvido por <a href="https://www.solucoesdaweb.com.br">Soluções da Web</a> · QR Único Ltda · CNPJ')
    expect(site).toContain('43.115.644/0001-38')
  })
})
