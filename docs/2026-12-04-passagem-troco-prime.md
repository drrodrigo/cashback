# Passagem: Troco Prime, 04/12/2026

> Escrita pela conversa **Troco Prime**, medindo o banco vivo, o site no ar e o repositório em
> `f994dce`. Nada aqui veio de memória: a conversa anterior desta linha parou em 08/11, e entre
> 19/11 e 03/12 outras conversas entregaram 21 commits. Tudo abaixo foi conferido em 04/12.
>
> A passagem anterior (19/11, da conversa "Cashback prime") continua valendo para o **porquê**
> das regras de dinheiro, do jurídico e da receita:
> [`docs/2026-11-19-passagem-do-cashback-prime.md`](2026-11-19-passagem-do-cashback-prime.md).
> Esta aqui é o **estado**.

## Onde está

| | |
|---|---|
| repositório | `drrodrigo/trocoprime` (era `cashback` até 19/11; o GitHub redireciona o nome antigo) |
| ramo | `main` — **não há beta**. O que está em `main` é o que está no ar |
| no ar | **https://cashback-snowy.vercel.app** (projeto da Vercel `trocoprime`) |
| pelo Clube | **https://www.clubeprime.com.br/cashback** — repasse de 3 regras no `vercel.json` do Clube |
| banco | projeto `ymszgqpgxtprkqxjhtwb`, gaveta `cash` + fronteira `public.cash_*` |
| domínio dele | `trocoprime.com.br` — registrado e **não resolve ainda** (ver pendências) |

🔴 **O endereço que funciona ainda é o `cashback-snowy.vercel.app`.** Medido em 04/12 por
`pg_net`, de fora deste proxy:

| endereço | resposta |
|---|---|
| `https://www.trocoprime.com.br/` | **não resolve** (DNS) |
| `https://trocoprime.com.br/` | **não resolve** (DNS) |
| `https://trocoprime.vercel.app/` | **404** |
| `https://cashback-snowy.vercel.app/` | **200** — "Troco Prime — minha conta" |
| `https://www.clubeprime.com.br/cashback` | **200** — "Troco Prime — minha conta" |
| `https://www.clubeprime.com.br/cashback/balcao.html` | **200** — "Troco Prime — balcão da loja" |

O repasse do Clube aponta para `cashback-snowy.vercel.app`: **ligar o domínio exige mexer nos
dois lugares**, o DNS e o `vercel.json` do Clube.

## O que existe

Seis páginas, cada uma com entrada própria no `vite.config.ts`:

| página | para quem |
|---|---|
| `index.html` | a conta da pessoa (a que o Clube serve em `/cashback`) |
| `app.html` | o aplicativo com o banco |
| `beta.html` | a demonstração para testar, sem banco |
| `balcao.html` | o balcão da loja: lê a carteirinha, lança o troco, cobra |
| `admin.html` | o administrador: lojistas, pedidos de loja, recargas, saques |
| `demonstracao.html` | o modelo rodando, para explicar o produto a quem nunca viu |

**24 migrations** e **10 tabelas** na gaveta (`clientes, lancamentos, lojas, lotes,
movimentos_de_caixa, pagamentos_pendentes, parametros, pedidos_de_loja, recargas,
saques_pedidos`).

O que entrou depois de 08/11, por outras conversas: o **nome Troco Prime** lido de um lugar só, a
**logo** ("T de retorno"), as **regras por sócio** (a ponte do QR Bio), o **troco sem dobro** e o
**desconto no caixa**, a **carteirinha dentro do aplicativo**, a **recarga por Pix** (0027), o
**cadastro da loja** (pedir, aprovar, virar parceira do Clube — 0028) e a **lista para o mapa**
(0026).

## O banco, medido em 04/12

| medida | valor |
|---|---|
| funções da fronteira (`public.cash_*`) | **45** |
| abertas ao `anon` | **0** |
| `anon` / `authenticated` com `usage` na gaveta | **não** |
| lojas | **0** (nenhuma ligada ainda) |
| clientes | **2**, e os 2 ativaram |
| lançamentos, lotes, cobranças abertas, saques, pedidos de loja, recargas | **0** |
| a conta fecha (soma dos lotes = custódia) | **sim** |
| membros do Clube Prime | **3.925** |
| sondas de diagnóstico que sobravam | **0** (apagadas pela 0022) |

Os parâmetros do dinheiro: **gatilho 30**, **prazo para gastar 30 dias**, e
🔴 **`multiplicador_presencial` = 1,00** — o "dobro no balcão" que a passagem de 19/11 descreve
está **desligado** (migration 0023, *"troco sem dobro"*).

O vencimento **deixou de ser à mão**: a rotina `troco-prime-vencer` roda todo dia às **07:11**.

### 🔴 O repositório prova a produção (conferido em 04/12)

As **85 funções** de `cash.*` e `public.cash_*` batem, uma a uma, entre o banco de mentira
plantado pelos arquivos e o banco vivo — mesma impressão digital do conjunto inteiro
(`21615c2871b468c109354b24eed15166`), comparando o miolo de cada função (md5 sem comentário,
espaço colapsado). O SQL dos dois lados:

```sql
with viva as (
  select n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')  ==>  '
         || md5(regexp_replace(regexp_replace(pg_get_functiondef(p.oid), '--[^\n]*', '', 'g'), '\s+', ' ', 'g')) as linha
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'cash' or (n.nspname = 'public' and p.proname like 'cash\_%')
)
select md5(string_agg(linha, E'\n' order by linha)), count(*)
from viva where linha not like 'public.cash_dist%';   -- a `cash_dist` é do Postgres, não nossa
```

Esta conferência existe porque em 08/11 ela achou **três consertos que tinham voltado atrás**,
com o teste do repositório **verde** nos três: o teste planta os arquivos na ordem, e a produção
não tinha a mesma ordem. Depois de aplicar migration fora de ordem, é a única leitura que vale.

### As travas, em 04/12

- `npm test` — **246 testes**, 15 arquivos, todos verdes
- `bash scripts/banco-de-mentira.sh --testes` — **24 migrations, 0 falhas** e **160 passos**:
  administrador 30, cadastro 11, carteirinha 10, fronteira 43, gaveta 12, operações 26, por
  sócio 18, recarga 10

## Pendências

### 🔴 Dele (só ele pode)

1. **Ligar o `trocoprime.com.br`.** O domínio está registrado e **não resolve**. O DNS certo
   (regra dele, 28/10): `@` → **A `216.150.1.1`**, e `www` → **CNAME do PROJETO**, o valor que a
   tela Domains da Vercel mostra para o `trocoprime` (nunca `cname.vercel-dns.com`). Depois de
   ligar, testar o `https://` na hora.
2. **Decidir se o `/cashback` do Clube vira `/troco`.** Hoje o item do menu do Clube ainda diz
   **"Meu cashback — o dinheiro que volta quando você compra"** e o caminho é `/cashback`. A
   palavra "cashback" já saiu das telas do produto (commit `dfa2c7a`), mas ficou aqui. Mudar o
   caminho mexe em três lugares do `drrodrigo/clubeprime`: `src/lib/menu.ts`
   (`CAMINHOS_POR_REPASSE` e o item), o `vercel.json` (as 3 regras do repasse) e a trava
   `testes/menu.test.ts`, que cobra as duas pontas.
3. **Qual loja começa, e com quanto.** Zero lojas ligadas. Sem loja ligada, o balcão não tem o
   que atender e o mapa abre vazio.
4. **Contador e advogado antes do primeiro depósito** (pendência aberta desde 06/09, na passagem
   de 19/11): o depósito entra como valor de terceiro em custódia, não como receita.

### Técnicas (de quem pegar)

5. **O aviso de 7 e 2 dias do vencimento não existe.** É uma das quatro travas do prazo
   combinadas com ele; as outras três estão de pé. O vencimento já roda sozinho (07:11), mas
   ninguém avisa a pessoa antes.
6. **A barra de baixo do Clube não é montada por teste.** O conserto do `externo`/`saiDoRoteador`
   (08/11) está de pé e a regra mora num lugar só (`oRoteadorLeva`), mas se alguém apagar a
   chamada dentro da barra nenhum teste pega — não há ferramenta de montar componente no
   `clubeprime`, e instalar uma é decisão dele.

## Para continuar

- **Quem cuida do quê** está no `CLAUDE.md` deste repositório, e é contrato: a conversa do Troco
  Prime cuida de `cash.*`, `public.cash_*`, balcão, lojistas e domínio; a conversa do **QR Bio**
  (`drrodrigo/qrbio`) mostra o saldo ao lado da carteirinha e **não muda** `cash.*`.
- 🔴 **Mudar nome, assinatura, coluna devolvida ou código de erro das funções da ponte = avisar a
  conversa do QR Bio ANTES** (`send_message`). A lista das 7 internas "por sócio" e dos 8 códigos
  de erro que ela lê por texto está no `CLAUDE.md`.
- **`apply_migration` com `drop` para e espera gente**, e estoura em 60 s. O que ela recusa é
  comando que **começa** com `drop`: dentro de um `execute`, passa.
- **Migration primeiro no banco de mentira**, de graça: `bash scripts/banco-de-mentira.sh --testes`.
- **`npm install` aqui precisa de `--legacy-peer-deps`** para gerar o lockfile (defeito do npm
  resolvendo os peers do vitest 4). Com o `package-lock.json` versionado, `npm ci` e
  `npm install` passam os dois.
- **O sintoma de "variável faltando" mora no `assets/dados-*.js`**, não no `index-*.js`: sem as
  `VITE_` ele sai com ~2,8 kB em vez de ~219 kB.

## Como fazer a próxima passagem

1. **Meça, não lembre.** A versão no ar (por `pg_net`, de graça), o que a `main` tem, os números
   do banco e as pendências. Pendência que só ele decide vai marcada como dele.
2. **Escreva `docs/AAAA-MM-DD-passagem-troco-prime.md`** com estas mesmas seções: *Onde está*,
   *O que existe*, *O banco medido em DD/MM*, *Pendências* (as dele primeiro), *Para continuar* e
   *Como fazer a próxima passagem*. Ponha o link no topo do `CLAUDE.md`, no lugar do anterior.
   Testes verdes: commit, PR e mescle sem perguntar.
3. **Registre o cartão**, sempre com o mesmo apelido `troco-prime`:

```sql
select comum.registrar_passagem(
  'troco-prime', 'Troco Prime', 'drrodrigo/trocoprime',
  'docs/AAAA-MM-DD-passagem-troco-prime.md',
  'A situação, em 1 a 3 frases.',
  '[{"texto":"...","dele":true},{"texto":"..."}]'::jsonb,
  'https://www.trocoprime.com.br'
);
```

4. **Responda curto**, com a frase pronta e o link da tela
   (`https://www.solucoesdaweb.com.br/admin/passagens`).
