import { defineConfig } from 'vite'
import { resolve } from 'node:path'

// DUAS PÁGINAS, e um detalhe de endereço que o BipeChat já pagou caro.
//
// `base: './'` -- caminho RELATIVO, não `/cashback/`. O aplicativo é servido em
// dois lugares: na raiz do projeto dele na Vercel (para eu depurar) e em
// `/cashback/` do Clube Prime (pelo repasse, que é o que faz a sessão do login
// atravessar -- ver a §16 da spec). Com `base` chumbado num dos dois, o outro
// pede os arquivos no lugar errado e abre BRANCO, sem erro na tela. Relativo
// funciona nos dois sem ninguém lembrar de trocar nada.
//
// Isto só é seguro porque aqui não há roteador de caminho: a tela é uma, e o que
// muda é o estado. Aplicativo com rotas de caminho precisa de `base` absoluto.
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    target: 'es2022',
    rollupOptions: {
      input: {
        // O endereço principal é a CONTA da pessoa -- é o que ele pediu.
        index: resolve(__dirname, 'index.html'),
        // O BALCÃO da loja: a outra metade do produto, a que acontece na
        // frente do cliente. Página separada de propósito -- quem atende é o
        // lojista, no aparelho dele, e ele não tem o que fazer na carteira.
        balcao: resolve(__dirname, 'balcao.html'),
        // A demonstração do modelo continua: é ela que mostra balcão, carteira,
        // rede e relógio sem depender de banco nenhum. Serve para explicar o
        // produto a quem nunca viu.
        demonstracao: resolve(__dirname, 'demonstracao.html'),
        // O ADMINISTRADOR (19/11): vincular o lojista do Catálogo ou do QR Único, registrar o depósito dele, pagar
        // o saque e conferir que a conta da rede fecha. Só abre para quem o banco diz que é administrador.
        admin: resolve(__dirname, 'admin.html'),
        // O APLICATIVO no navegador (19/11): o mesmo do celular, com a escolha cliente / loja / administração.
        app: resolve(__dirname, 'app.html'),
        // O aplicativo em DEMONSTRAÇÃO, para ele testar sem encostar em dinheiro de ninguém.
        beta: resolve(__dirname, 'beta.html'),
        // O SITE (06/12): a página de apresentação do trocoprime.com.br, servida em /inicio. O domínio manda a raiz para
        // lá (`vercel.json`); a raiz deste projeto continua sendo a CONTA, porque é ela que o /cashback do Clube repassa.
        site: resolve(__dirname, 'site.html'),
      },
    },
  },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
})
