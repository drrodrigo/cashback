// A LOGO EM TODA PÁGINA (19/11). Ele escolheu o "T de retorno" (o T com a seta laranja) e disse: nada com cara de
// moeda. Até 19/11 o ícone do navegador era a moedinha 🪙. Esta trava reprova a página que voltar a ter a moeda, ou que
// fique sem o ícone da marca, e o manifesto que aponte para ícone que não existe.
//
// Falsificada em 19/11: devolver a moedinha ao `balcao.html` deixa este teste vermelho, apontando a página.
//
// 06/12: o símbolo do ícone (aba, celular, aplicativo) passou a ser o "T com a seta redonda" (o T dentro de um anel
// laranja de atualizar), desenhado em vetor: o anel é um círculo de verdade (o GPT só fazia oval). A logo deitada
// continua a de 19/11. Os tamanhos abaixo travam o conjunto: um PNG trocado por um de tamanho errado fica vermelho.
// Falsificada em 06/12: pôr o `icone-48.png` antigo de volta (ou um de 64 px) deixa o teste dos tamanhos vermelho.
/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MARCA } from './marca'
import paginaDaConta from '../index.html?raw'
import paginaDoBalcao from '../balcao.html?raw'
import paginaDoAdmin from '../admin.html?raw'
import paginaDoApp from '../app.html?raw'
import paginaDoBeta from '../beta.html?raw'
import paginaDaDemonstracao from '../demonstracao.html?raw'
import paginaDoSite from '../site.html?raw'
import manifesto from '../public/manifest.webmanifest?raw'

const PAGINAS: Record<string, string> = {
  'index.html': paginaDaConta,
  'balcao.html': paginaDoBalcao,
  'admin.html': paginaDoAdmin,
  'app.html': paginaDoApp,
  'beta.html': paginaDoBeta,
  'demonstracao.html': paginaDaDemonstracao,
  'site.html': paginaDoSite,
}

const PUBLICOS = import.meta.glob('../public/*', { query: '?url', import: 'default', eager: true })
const existe = (caminho: string) => Object.keys(PUBLICOS).includes(`../public${caminho}`)

describe('a logo em toda página', () => {
  it.each(Object.keys(PAGINAS))('%s tem o ícone da marca, e não a moedinha', (nome) => {
    const html = PAGINAS[nome]
    expect(html).toContain('rel="icon" type="image/png" sizes="48x48" href="/icone-48.png"')
    expect(html).toContain('rel="apple-touch-icon" href="/apple-touch-icon.png"')
    expect(html).not.toContain('🪙')
  })

  it('os arquivos que as páginas e a marca pedem existem', () => {
    for (const f of ['/icone-48.png', '/icone-192.png', '/icone-512.png', '/icone-cheio-512.png', '/apple-touch-icon.png', MARCA.icone, MARCA.logo]) {
      expect(existe(f), f).toBe(true)
    }
  })

  it('o aplicativo instalável (/app) tem o manifesto, com nome, cor e ícones que existem', () => {
    expect(paginaDoApp).toContain('rel="manifest" href="/manifest.webmanifest"')
    const m = JSON.parse(manifesto) as { name: string; start_url: string; theme_color: string; icons: { src: string; purpose: string }[] }
    expect(m.name).toBe(MARCA.nome)
    expect(m.start_url).toBe('/app')
    expect(m.theme_color).toBe(MARCA.cor)
    expect(m.icons.some((i) => i.purpose === 'maskable')).toBe(true)
    for (const i of m.icons) expect(existe(i.src), i.src).toBe(true)
  })

  // O PNG diz o tamanho nos bytes 16-23 (largura e altura) e o tipo de cor no byte 25 (6 = com transparência).
  const png = (arquivo: string) => {
    const b = readFileSync(new URL(`../public/${arquivo}`, import.meta.url))
    return { largura: b.readUInt32BE(16), altura: b.readUInt32BE(20), cor: b[25] }
  }

  it('os ícones têm o tamanho certo; os redondos têm cantos transparentes e os cheios, não', () => {
    for (const [arquivo, lado] of [['icone-48.png', 48], ['icone-192.png', 192], ['icone-512.png', 512]] as const) {
      const p = png(arquivo)
      expect([arquivo, p.largura, p.altura, p.cor]).toEqual([arquivo, lado, lado, 6])
    }
    for (const [arquivo, lado] of [['icone-cheio-512.png', 512], ['apple-touch-icon.png', 180]] as const) {
      const p = png(arquivo)
      expect([arquivo, p.largura, p.altura]).toEqual([arquivo, lado, lado])
      expect(p.cor, `${arquivo} não pode ter transparência (o celular põe preto)`).not.toBe(6)
    }
  })

  it('o símbolo em vetor, que dá origem aos PNG, está guardado em docs/marca com as duas cores da marca', () => {
    for (const f of ['simbolo-redondo.svg', 'simbolo-redondo-cheio.svg']) {
      const svg = readFileSync(new URL(`../docs/marca/${f}`, import.meta.url), 'utf8')
      expect(svg, f).toContain('#056E68')
      expect(svg, f).toContain('#F45F06')
    }
  })
})
