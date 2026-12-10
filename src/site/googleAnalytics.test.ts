// O GOOGLE ANALYTICS SÓ NO SITE (o /inicio do trocoprime.com.br), 10/12/2026.
//
// A regra é a dos outros sites da casa: o código da conta dele, `G-L6448P151R`, ESCRITO no <head> (o Google lê sem
// rodar JavaScript), um carregador só, nada de Tag Manager (os dois juntos contam cada visita em dobro), e só conta no
// endereço de verdade (trocoprime.com.br e www): o localhost e as prévias da Vercel (cashback-snowy.vercel.app e as
// dos ramos) não viram visita.
//
// Medido: só o `site.html`, a página de apresentação que o /inicio abre. Fora, de propósito:
// - a CONTA (`index.html`, a raiz do projeto, que o Clube repassa), o `/app`, o `/balcao` e o `/admin`: têm login e
//   gente logada, e a conta e o balcão mostram saldo e carteirinha;
// - o `/beta`: o aplicativo em demonstração, com entrada por conta (de teste);
// - a demonstração do modelo (`demonstracao.html`): sem login e sem dado de ninguém, mas nenhuma página do site leva até
//   ela (só abre em /demonstracao.html); é a ferramenta de explicar o motor, e medir lá só contaria as visitas da casa.
//
// Falsificado em 10/12 (cada um deixou o teste vermelho antes de voltar): tirar a trava do nome do site; trocar uma
// letra do código (no config e no carregador); pôr um Tag Manager (GTM-) junto; levar o `config` para antes da trava; a
// trava sem o `$`; o código na conta (index.html) e no /app; o código num arquivo de src/ (o que monta as telas); uma
// página nova sem decisão; o /inicio abrindo outra página.
import { describe, expect, it } from 'vitest'
import site from '../../site.html?raw'
import vercelBruto from '../../vercel.json?raw'

const CODIGO = 'G-L6448P151R'
const CARREGADOR = `<script async src="https://www.googletagmanager.com/gtag/js?id=${CODIGO}"></script>`

/** As páginas da raiz (o que o Vite monta), pelo nome do arquivo. */
const PAGINAS = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../../*.html', { query: '?raw', import: 'default', eager: true })).map(
    ([caminho, html]) => [caminho.split('/').pop() as string, html],
  ),
)
const MEDIDAS = ['site.html']
const DE_FORA = ['index.html', 'app.html', 'admin.html', 'balcao.html', 'beta.html', 'demonstracao.html']

const cabeca = site.slice(site.indexOf('<head>'), site.indexOf('</head>'))
const semComentarios = (html: string) => html.replace(/<!--[\s\S]*?-->/g, '')
/** O que o servidor manda ESCRITO, sem os comentários e sem o que só existe dentro de um <script> sem `src`. */
const escrito = semComentarios(cabeca).replace(/<script>[\s\S]*?<\/script>/g, '')
const regra = site.match(/if \(!\/(.+)\/\.test\(location\.hostname\)\) return/)?.[1] ?? ''
const vale = (host: string) => regra !== '' && new RegExp(regra).test(host)
const doGoogle = /googletagmanager\.com|google-analytics\.com|gtag\(|L6448P151R/

describe('o Google Analytics no site (trocoprime.com.br/inicio)', () => {
  it('o carregador do código está ESCRITO no <head>, e o config existe', () => {
    expect(escrito).toContain(CARREGADOR)
    expect(cabeca).toContain(`gtag('config', '${CODIGO}')`)
  })

  it('um carregador só, um config só e nada de Tag Manager', () => {
    expect(site.match(/googletagmanager\.com\/gtag\/js/g) ?? []).toHaveLength(1)
    expect(site.match(/gtag\('config'/g) ?? []).toHaveLength(1)
    expect(site).not.toMatch(/gtm\.js|GTM-[A-Z0-9]/)
    expect(site).not.toMatch(/\bG-(?!L6448P151R\b)[A-Z0-9]{6,}/)
  })

  it('só conta no endereço de verdade', () => {
    expect(regra).not.toBe('')
    expect(vale('trocoprime.com.br')).toBe(true)
    expect(vale('www.trocoprime.com.br')).toBe(true)
    for (const host of [
      'localhost',
      '127.0.0.1',
      'cashback-snowy.vercel.app',
      'trocoprime.vercel.app',
      'trocoprime-git-x-rodrigo-rodrigues-projects-ae8715d3.vercel.app',
      'outrodominio.com.br',
      'outrotrocoprime.com.br',
      'trocoprime.com.br.mal.com',
    ]) {
      expect(vale(host), host).toBe(false)
    }
  })

  it('o config vem DEPOIS da trava, no mesmo script', () => {
    const trava = site.indexOf('.test(location.hostname)) return')
    expect(trava).toBeGreaterThan(-1)
    for (const m of site.matchAll(/gtag\('config'/g)) expect(m.index).toBeGreaterThan(trava)
    const bloco = [...semComentarios(cabeca).matchAll(/<script>([\s\S]*?)<\/script>/g)]
      .map((m) => m[1])
      .find((s) => s.includes('location.hostname'))
    expect(bloco).toContain(`gtag('config', '${CODIGO}')`)
  })

  it('a página medida é a que o /inicio abre', () => {
    const repasses = (JSON.parse(vercelBruto) as { rewrites: { source: string; destination: string }[] }).rewrites
    expect(repasses.find((r) => r.source === '/inicio')?.destination).toBe('/' + MEDIDAS[0])
  })
})

describe('fora do site, nada de Google (a conta, o aplicativo, o balcão, o admin, a beta e a demonstração)', () => {
  it('toda página da raiz tem decisão: medida ou de fora', () => {
    expect(Object.keys(PAGINAS).sort()).toEqual([...MEDIDAS, ...DE_FORA].sort())
  })

  it('as páginas de fora não têm o código', () => {
    for (const nome of DE_FORA) expect(PAGINAS[nome], nome).not.toMatch(doGoogle)
  })

  it('nenhum arquivo de src/ (o que monta as telas) tem o código', () => {
    const fontes = Object.entries(
      import.meta.glob<string>('../**/*.ts', { query: '?raw', import: 'default', eager: true }),
    ).filter(([caminho]) => !caminho.endsWith('.test.ts'))
    expect(fontes.length).toBeGreaterThan(10) // leu os arquivos de verdade
    expect(fontes.filter(([, fonte]) => doGoogle.test(fonte)).map(([caminho]) => caminho)).toEqual([])
  })
})
