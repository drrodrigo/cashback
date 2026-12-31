# CLAUDE.md — Troco Prime

## 🔴 DIRETRIZ PERMANENTE — FIDELIDADE ÀS ORDENS DA PRESIDÊNCIA

1. Execute exatamente o que a Presidência solicitou, respeitando integralmente o escopo aprovado.
2. É proibido inventar, acrescentar, remover, substituir ou modificar funcionalidades, textos, imagens, cores, posições, comportamentos ou regras sem autorização.
3. Se a Presidência aprovar um modelo, imagem, protótipo ou descrição, reproduza fielmente o que foi aprovado.
4. Não interprete a aprovação de uma alteração como autorização para modificar outras partes do sistema.
5. Sugestões de melhoria são permitidas, mas devem ser apresentadas separadamente e nunca implementadas sem aprovação.
6. Se houver dúvida, contradição, impossibilidade técnica ou informação essencial faltando, pergunte antes de executar.
7. Preserve tudo que não foi expressamente solicitado para alteração.
8. Antes de entregar, compare o resultado com a solicitação original, item por item, inclusive visualmente quando aplicável.
9. Corrija qualquer divergência antes de declarar a tarefa concluída. Nunca confirme uma entrega que não corresponde ao pedido.
10. Esta regra é obrigatória para todos os executores, agentes, subagentes, skills e automações.
11. A Coordenação Geral deverá incorporar esta diretriz ao CLAUDE.md de todos os projetos, preservando as regras existentes, sem duplicação, e verificar sua aplicação.
12. Autonomia para executar não significa autonomia para decidir pelo Presidente. Sincronização: 7972234856.

> **O processo (07/12):** [`docs/2026-12-07-o-processo-do-troco-prime.md`](docs/2026-12-07-o-processo-do-troco-prime.md): a conta
> corrente, o ciclo do troco passo a passo, o sistema de desconto, e o que **não tinha regra** (troco sobre compra paga com
> troco, estorno, pontos fixos), cada um com a recomendação. Ele aprovou em 08/12 e **D1, D2 e D3 estão no ar desde 08/12**
> (migrations `0029`, `0030`, `0031`, aplicadas com o "pode por no ar" dele e conferidas função por função).

> **Começando aqui? Leia a passagem:**
> [`docs/2026-12-04-passagem-troco-prime.md`](docs/2026-12-04-passagem-troco-prime.md) — onde o
> sistema parou em 04/12, medido (o site, o banco, as travas e as pendências dele).

> **Este repositório nasceu em 08/11/2026**, por `git subtree split` da pasta `cash/` do
> [`drrodrigo/catologoonline`](https://github.com/drrodrigo/catologoonline), guardando os 10
> commits de história. O motivo foi dele: *"eu quero separado do catálogo pq tá aumentando meu
> custo que toda vez que atualiza um atualiza o outro e eu pago mais caro"*.
>
> **Em 19/11 ele pediu a vida nova** (*"troca o cashback para ele e vamos começar a vida nova"*): o projeto da Vercel
> virou `trocoprime`, e o site é **https://www.trocoprime.com.br**, **no ar desde 06/12** (ver "O site", abaixo). 🔴 **O
> repositório AINDA é `drrodrigo/cashback`** (medido em 06/12 pela API do GitHub): a troca para `drrodrigo/trocoprime`
> só ele faz (Settings → Repository name). Os nomes internos do banco (`cash.*`, `public.cash_*`) ficam como estão.

## 🔴 Quem cuida (19/11, à noite)

**A conversa própria do Troco Prime** (a que nasceu como "Resumo decisões Troco Prime"), a pedido dele: *"pode usar o
repositório cashback nesta conversa"*. Ela cuida deste repositório, da gaveta `cash` (`cash.*` e `public.cash_*`), do
balcão, dos lojistas e do domínio.

**A conversa do QR Bio** (`drrodrigo/qrbio`) cuida do perfil e da carteirinha do Clube Prime, e **mostra** o saldo do Troco
Prime ao lado da carteirinha, pela fronteira `public.cash_*`. Ela não muda `cash.*` nem `public.cash_*`: quando precisar de
função nova, pede para a conversa do Troco Prime. (Antes, ainda em 19/11, a ordem tinha sido o contrário: *"você vai ser o
Troco Prime"*, dito à conversa do QR Bio. A de agora é a que vale.)

**O que o Troco Prime é, na voz dele (19/11):** *"O Troco Prime, ele é uma composição do Clube Prime. Ele é um gerenciamento
do desconto do Clube Prime. Então, a pessoa, para ter o Troco Prime, ela tem que fazer parte do Clube Prime. E o perfil, a
carteirinha do Clube Prime, é gerida pelo QR Bio."* E: *"uma conta corrente (...) adicionar e subtrair saldo (...) funcionando
como se fosse um Pix"* — entre o cliente e a loja; o saldo **não** passa de uma pessoa para outra (é o que mantém isto como
programa de fidelidade). O mapa dos produtos: `drrodrigo/qrbio`, `docs/O-CAMINHO.md`.

### 🔴 O contrato com o QR Bio (no ar desde 19/11; conferido no banco vivo em 19/11)

O QR Bio tem login próprio, então a ponte dele (`public.qrbio_troco*`, no `drrodrigo/qrbio.me` #26) **não** usa as
`public.cash_*` do cliente (que acham a pessoa por `auth.uid()`). Ela acha o sócio pelo e-mail e chama, por dentro:

- as 7 internas "por sócio" da migration `0019`, só `service_role`: `cash.carteira_do_membro(uuid)`,
  `cash.aderir_membro(uuid)`, `cash.descer_do_membro(uuid, numeric, text)`, `cash.cobrancas_do_membro(uuid)`,
  `cash.confirmar_do_membro(uuid, uuid, text)`, `cash.extrato_do_membro(uuid, integer)`, `cash.restritos_do_membro(uuid)`;
- `public.cash_lojas_da_rede(p_busca text)` (`loja_id, nome, cashback_percentual, cidade, uf, catalogo_slug`).
- `public.cash_lojas_da_rede_com_regras(p_busca text)` (`0024`, pedido dele em 19/11): as mesmas colunas, mais
  `desconto_no_caixa`. A busca é a da irmã (ela lê a `cash_lojas_da_rede`). A nossa tela do cliente também usa esta.

**Os códigos de erro que a ponte lê pelo texto** (`sqlerrm`): `precisa_ser_do_clube`, `gatilho_nao_alcancado`,
`abaixo_do_minimo`, `saldo_insuficiente`, `valor_invalido`, `precisa_entrar`, `cobranca_nao_encontrada`,
`cash_passa_da_compra`. A chave de idempotência que ela manda começa com `qrbio:`.

**Mudar nome, assinatura, coluna devolvida ou código de erro de qualquer um desses = avisar a conversa do QR Bio ANTES**
(`send_message`), para a ponte mudar junto. E a regra do cliente agora **mora na interna**: as 7 `public.cash_*` do cliente
são uma linha que chama a interna com `auth.uid()`. Arquivo velho que der `create or replace` numa delas põe a regra de volta
em dois lugares (a regra 7, abaixo) — mude a interna.

## O que é

Cashback com moeda própria: em vez de dar desconto, a loja devolve **cash**, que o cliente
gasta em qualquer loja da rede. Desconto sai do caixa hoje; cash só é pago quando o cliente
volta.

O cliente **é o membro do Clube Prime** — não existe cadastro novo, nem login novo. A conta
corrente dele nasce de um clique ("ativar"), com saldo zero, e o cashback é um **módulo dentro
do Clube**: palavras dele, *"estão juntos, mas estão separados"*.

**A regra do ciclo, na voz dele:** *"toda vez que ele tirar R$ 30 ele tem que botar R$ 30 (...)
ele tem que juntar, criar a vontade de juntar os 30. Quando ele estiver com 20, ele fala: falta
só 10, vou gastar na loja que tem cashback."* Juntar não tem teto; a transferência tem piso (o
gatilho, hoje 30); e o que foi transferido se gasta em **qualquer** loja parceira, não só na que
deu o crédito.

## O estado, e como conferir (não acredite neste arquivo)

O banco está **no ar** desde 08/11: a gaveta `cash` e as funções da fronteira (45 em 22/11, contadas no banco vivo)
(`public.cash_*`). O que exatamente subiu, o nome de cada migration na produção e **o SQL da
conferência** estão em [`supabase/APLICADO-NA-PRODUCAO.md`](supabase/APLICADO-NA-PRODUCAO.md).

🔴 **A conferência que vale é comparar o MIOLO de cada função do repositório com a função
VIVA** (md5 sem comentário, espaço colapsado). Em 08/11 ela achou três consertos que tinham
voltado atrás — e o teste do repositório estava **verde** nos três, porque ele planta os
arquivos na ordem e a produção não tinha a mesma ordem.

## Comandos

```bash
npm install                 # na 1a vez precisa de --legacy-peer-deps (ver vitest.config.ts)
npm test                    # 387 testes (o motor, as telas, o /app e o /beta, a carteirinha, a logo, a recarga, o cadastro, o site, as travas)
npm run build               # com as VITE_*; sem elas o `assets/dados-*.js` sai com 2,8 kB
                            # em vez de 219 kB (olhe ESSE arquivo, não o index-*.js)
npm run dev

bash scripts/banco-de-mentira.sh --testes   # 252 passos num Postgres descartável, de graça
```

## O banco é COMPARTILHADO, e isso tem regras

O cashback usa o mesmo projeto Supabase de todos os produtos da casa (`ymszgqpgxtprkqxjhtwb`),
numa **gaveta própria**: o schema `cash`. Quebrar uma destas transforma "separar um dia" numa
migração de dado de gente:

1. **A gaveta é fechada.** Nem `anon` nem `authenticated` têm `usage` em `cash`. Quem serve a
   tela é a lista curta de funções `security definer` em `public` (`public.cash_*`) — a
   fronteira. No dia de separar o produto, é ela que vira chamada de API.
2. **Nenhuma chave estrangeira atravessa schema.** O elo com o Clube e com o Catálogo é `uuid`
   solto, com índice, mais a **cópia** do que a tela mostra (nome, cidade, UF, telefone).
3. **Dado de referência se copia**, não se lê do vizinho.
4. **Fechar função é `from public, anon`, as duas**, e se confere com
   `has_function_privilege('anon', '...', 'execute')` = `false` — nunca lendo o arquivo.
5. **Migration primeiro no banco de mentira**, de graça. Destrutivo (`drop`, `delete` sem
   `where`) só com confirmação dele no chat.
6. 🔴 **`apply_migration` com `drop` PARA E ESPERA GENTE**, e estoura em 60 s. O que ela recusa
   é comando que **começa** com `drop`: dentro de um `execute`, passa. Foi isso que matou a
   `confirmar_pagamento` sete vezes em 04/10 — e o desvio saiu melhor que o plano (a cobrança
   se **carimba** em vez de ser apagada, e fica como prova do acordo).
7. 🔴 **`create or replace` numa migration aplicada FORA DE ORDEM desfaz conserto novo.** A
   última a subir ganha, o Postgres não reclama, e o teste do repositório fica verde.

## Travas e testes

- **Toda trava nova é FALSIFICADA**, pelo caminho mais esperto. Se passou verde, a primeira
  pergunta é se o defeito chegou a existir.
- **Caso de teste com CONFLITO**, não caminho feliz: o `falta_para_liberar` só foi medido de
  verdade com alguém que ADERIU e tem saldo abaixo do gatilho — os dois casos anteriores
  passavam com o cálculo zerado à força.
- **Regra que mora em dois lugares muda nos DOIS na mesma entrega.** A busca de lojas existe no
  banco e no navegador; pôr o "ignora acento" só no banco fez a lista **pular** na mão dela.
- **Leia a saída, não o código de saída.** Em 08/11, sem o `jsdom` declarado aqui, o `npm test`
  dizia "Test Files 1 passed" com **25 testes desaparecidos** (saía com 1, mas a linha verde
  enganava).
- **O dinheiro tem dois motores de propósito** (`src/nucleo/livro.ts` e as funções `cash.*`), com
  os mesmos casos. **Quem manda é o banco** — regra de dinheiro no navegador é sugestão.

## Como falar com ele

- **Sempre em português do Brasil.** Ele não lê inglês — toda linha que ele vê, inclusive o
  recado curto entre um passo e outro.
- **O PASSO PRIMEIRO, O PORQUÊ DEPOIS.** Quando ele tem que fazer algo: 👉 a ação no
  imperativo na primeira linha, com o link da tela exata; passos numerados, um clique por
  passo, com o nome do botão como está na tela; o valor pronto para copiar num bloco; e a
  palavra que ele manda de volta. **Uma ação por resposta.**
- 🔴 **Chave não vai pelo chat**: o aplicativo mascara (`eyJhbGci•••`) e ele copia a máscara.
  Valor com cara de chave ele copia de uma TELA que mostra o valor inteiro.
- **Terminou e está no ar: mande o link da PÁGINA afetada**, nunca de GitHub, PR ou commit.
  Sem página para mostrar, diga isso.
- **Modo autônomo:** pesquise, escreva a spec, execute tudo sem parar para perguntar, e volte
  quando terminar, com o relatório do que foi testado. Pare só em bloqueio real.

## O que ele decidiu em 19/11 (na conversa do QR Bio)

> *"O Clube Prime, ele oferece desconto (...) é 10% de desconto. E aí a gente tem um Clube de Oferta Prime, que é acima de
> 15% de desconto. E boa parte disso aí, a ideia era transformar isso em cashback, ou seja (...) ele paga o 100, tá? E
> recebe 20 reais dentro da conta do cashback, que seria uma carteira (...) seria em pontos. Aí ele poderia pegar esse
> dinheiro e comprar em outras lojas (...) ele tem que chegar a 30 para poder gastar (...) Chegou em 30, 40, 50, ele libera
> e gasta, e aí ele junta de novo."*

- 🟢 **Fechado em 19/11, à noite (na conversa do Troco Prime), e já no banco (`0023`):** *"em vez de dar o desconto em
  dinheiro, a gente vai dar em crédito para gastar dentro da nossa rede (...) se um produto custa 100 e ele colocou 20%
  de desconto, ele coloca 20% no saldo do associado do clube (...) ele pode também ter uma versão que ele dá o desconto e
  ainda dá o troco (...) aqui você ganha 10% de desconto e ainda ganha mais 10% de cashback."*
  - **O troco é o % da loja, SEM DOBRO.** A regra de 06/09 do dobro na compra presencial estava ligada
    (`multiplicador_presencial = 2`) e o balcão manda toda compra como presencial: R$ 200 numa loja de 10% lançaria 40,
    com a tela dizendo 20. Desligada (1). O botão segue em `cash.parametros`, para uma campanha um dia.
  - **Duas formas de a loja premiar**, nas regras de cada loja (`cash_admin_regras_da_loja`, tela `/admin`):
    **só troco** (`desconto_no_caixa` = 0, troco 20%) ou **desconto no caixa + troco** (10% + 10%). O desconto no caixa
    a loja aplica no preço; o Troco Prime guarda e MOSTRA (o balcão diz "Dá 10% de desconto no caixa e ainda devolve 10%
    em troco" e pede o **valor pago**, já com o desconto). O troco é o % sobre o valor que o vendedor digita.
  - Desconto + troco passando de 100% é recusado (`regras_passam_de_100`).
- **O percentual é o DESCONTO DO CLUBE, da loja inteira** (não por produto): o Clube Prime dá 10%, o Clube de Ofertas Prime
  15% ou mais. Em vez de abater, a loja cobra o preço cheio e devolve o percentual em pontos (paga 100, ganha 20). É o
  percentual da LOJA que já existe no motor.
- **Ponto = R$ 1**, e se fala **"pontos"** (na voz dele: *"seria em pontos"*). Dois saldos: o que **junta** (travado) e o
  que **libera** para gastar, a partir de **30** (pode esperar 40, 50), em qualquer loja da rede; depois volta a juntar. É
  a regra que o motor já tem.
- **O parceiro pode dar MAIS pontos além do desconto** (caminho, ainda em desenho; na voz dele: *"eu dou 10% mais 5 (...)
  todo produto que você comprar aqui, você tem, além do 10%, você tem ainda mais 5 (...) ou mais 10 (...) a gente tem que
  ir bolando isso aí, porque isso ainda não está muito bem estruturado não, mas esse é o caminho"*). Ou seja, duas formas
  de o parceiro premiar:
  - o desconto do Clube **vira pontos** (paga 100, ganha 10 ou 20);
  - **ou dá o desconto E pontos a mais**, fixos por produto ou por compra (10% + 5 pontos).

  O "desconto + troco" em percentual da loja inteira está feito (`0023`, acima). **"Pontos fixos por produto"** (o "+5
  pontos" em cada produto) continua regra nova: desenhar com ele antes de programar.
  O §5 do desenho já tem uma parente ("cashback em dobro na loja") e o terceiro saldo do §1 (o extra que só vale naquela
  loja).
- **A porta do cliente é o QR Bio** (a captação do Clube): a conta do cashback aparece ao lado da carteirinha. A escada
  inteira (QR Bio → QR Único → Catálogo) está em `drrodrigo/qrbio`, `docs/2026-11-19-a-escada.md`.
- **O nome:** "QR Cash" ele achou registrado; ele pensou em **"QR Coin"**, e pediu para ver a legalidade.
  - Medido em 19/11: **"QR Coin" já é o nome de uma criptomoeda** (o token `$QR` da rede Base, listado no CoinGecko, sem
    contrato auditado), e "QR Capital" é uma gestora de criptoativos grande no Brasil. O nome puxa para cripto, que é
    justamente o que este programa NÃO é.
  - A regra do §7 do desenho continua: **o que mantém isto como programa de fidelidade são os fatos** (o cliente não compra
    pontos com dinheiro, não saca, não transfere), e na comunicação se fala **"pontos"**, nunca "moeda" ou "meio de
    pagamento".
  - 🟢 **Escolhido em 19/11: TROCO PRIME** (*"faz sentido"*, à recomendação). "Troco" é o que volta da compra, todo
    brasileiro entende, sem cara de cripto nem de banco; "Troco Prime" junto é registrável (só "troco" seria palavra
    comum). Na frase do balcão: *"você tem 30 de troco; paga 70 e usa o troco"*. O domínio **trocoprime.com.br foi
    REGISTRADO por ele em 19/11** (registro.br; titular Rodrigo Rodrigues; DNS ainda os do registro.br, `a/b.auto.dns.br`;
    no dia, "aguardando ativação", o pagamento). Apontar para o site (Vercel) é pôr no ar: só com o OK dele, quando o
    projeto da Vercel existir. O `detroco.com.br` (o "de troco" da fala) ficou livre e sem registro. Antes de imprimir: a busca no
    INPI e um advogado.
  - No código: `src/marca.ts` (nome "Troco Prime", unidade "troco", "30,00 de troco"). **Toda frase de tela lê o nome
    de lá**: em 19/11 havia 11 frases e 3 títulos com "cash" à mão, e a trava `src/aMarcaMoraNumLugarSo.test.ts`
    (falsificada) reprova a próxima. E desde 19/11 à noite (*"troca o cashback para ele"*) a mesma trava reprova a
    PALAVRA "cashback" em frase de tela: a tela diz "Ativar o Troco Prime", "Dar troco", "Lançar o troco", "Onde ganhar
    troco". Nome de função, coluna e chave (`cash_balcao_dar_cashback`, `cashback_percentual`) ficam. Os nomes internos (a gaveta `cash`, `public.cash_*`, `valor_em_cash`) ficam: são do
    banco, não da tela.

## Decisões dele que ainda estão abertas

- **A sobra conta para o ciclo seguinte?** Quem junta 45 e transfere 30 fica com 15. Hoje esses
  15 contam para os próximos 30 (a fala de 19/11, *"ele tem que estar sempre juntando"*, combina com isso).
- **Quais 3–5 parceiros começam** (o percentual é o do Clube: 10% no Prime, 15%+ no de Ofertas).

## O que falta para alguém usar (corrigido em 19/11, pela passagem da conversa "Cashback prime")

> A passagem inteira da conversa antiga: [`docs/2026-11-19-passagem-do-cashback-prime.md`](docs/2026-11-19-passagem-do-cashback-prime.md).

1. ~~A tela do balcão~~: feita em 08/11 (`balcao.html`).
2. ~~O projeto da Vercel~~: **existe desde 08/11**; em 19/11 passou de `cashback` para **`trocoprime`**
   (https://cashback-snowy.vercel.app continua valendo). O OK dele para o domínio veio em 19/11 (*"vamos usar ele"*):
   **trocoprime.com.br** e **www** já estão **cadastrados no projeto** (medido em 06/12 pela API da Vercel: o sem www
   redireciona para o **www**). ✅ **Apontado por ele em 06/12** no registro.br (`A @ 216.150.1.1` e
   `CNAME www 5ec964930b98043b.vercel-dns-016.com`): a Vercel passou a dizer `misconfigured = false` nos dois, e o
   `https://www.trocoprime.com.br/` abre (medido de dentro do proxy e de fora, por `pg_net`).
   🔴 **O certificado do HTTPS NÃO saiu sozinho**: com o DNS certo havia mais de 20 min, o HTTPS dava `SSL connect error`
   (a Vercel tinha tentado em 19/11, sem DNS, e não tentou de novo). Foi emitido por
   `POST /v7/certs` com `{"cns":["trocoprime.com.br","www.trocoprime.com.br"]}` (`cert_5rFuONIKK78FAG9mtBalm5g9`,
   renovação automática, vale até 06/03/2027). Se um dia o HTTPS cair de novo, é o mesmo caminho (ou **Refresh** na tela Domains
   do projeto `trocoprime` na Vercel).
   Conferir de fora: `curl -s "https://dns.google/resolve?name=trocoprime.com.br&type=A"`.
3. O item "Meu cashback" no Clube Prime: **feito e mesclado** (`drrodrigo/clubeprime` #104, 08/11), **não publicado**
   (esperando "publica o clube"). Agora que a porta é o QR Bio, decidir se ele continua, e se passa a dizer "Troco Prime".
4. ~~A porta no QR Bio~~: **no ar desde 19/11** (a `0019` e a ponte `qrbio_troco_*`; ver "O contrato com o QR Bio").
5. ~~A tela do administrador~~: **feita em 19/11**, `/admin` (`admin.html`). Ele pediu: *"digita o nome dele lá e vincula"*.
   - **Vincular lojista:** digita o nome; a busca olha no **Catálogo Online** e no **QR Único**, e diz quem já
     está vinculado. 🟢 **Desde a `0032` (08/12) ela casa o nome COMO ELE ESCREVE**: sem espaço, hífen, acento nem maiúscula
     ("Variedadesdanet", "Bar do Cris", "bardocris filial 2" acham a mesma loja), olha também o **endereço** da loja no
     Catálogo (`slug`) e o **apelido** da empresa do QR Único, e mostra a loja de **teste** do Catálogo, marcada "(loja de
     teste)" (antes ela ficava escondida; voltar é uma linha no ramo do Catálogo). O mínimo de 3 conta letras e números. **No ar desde 08/12** (`cash_0032_busca_de_loja_sem_espaco`, md5 igual ao banco de mentira). O percentual já vem escrito: o desconto do Clube que a loja do Catálogo declara, senão 10%.
   🟢 **O "Vincular" já faz a loja nascer parceira ATIVA do Clube** (`0033`, **no ar desde 08/12**, com o "pode corrigir e por no ar" dele): o botão chama `cash_admin_vincular_loja`, que liga a loja e chama `cash.garantir_parceiro_do_clube` (dono = dono da loja no Catálogo; no QR Único, a conta com o mesmo e-mail). Uma transação só. 🔴 **Só o administrador DO CLUBE consegue** (o Clube é quem cadastra o parceiro): o administrador só da casa recebe "Para aprovar ou vincular uma loja, entre com a conta de administrador do Clube Prime" e nada fica pela metade. Medido: na casa há 1 administrador das duas coisas. Não chame `cash_admin_ligar_loja_do_catalogo` nem `cash_admin_vincular_qrunico` direto da tela (a trava `src/vincularLoja.test.ts` reprova).
   - **Depósito em dois passos:** "Registrar depósito" só prepara; a confirmação diz valor e loja por extenso (trava
     falsificada em `src/admin/tela.test.ts`).
   - Saques pedidos (marcar pago / recusar), a conferência da rede ("bate" / "NÃO BATE") e "vencer agora".
   - 🔴 **A loja do QR Único tem login próprio** (nenhum id igual ao `auth.users`). O balcão dela abre para a conta do
     Supabase com o **mesmo e-mail, confirmado** (`cash.loja_do_usuario`, `0020`). Sem conta com esse e-mail, o lojista
     precisa criar uma (é o mesmo login do Clube) e confirmar o e-mail.
   - A mesma loja pode existir nos dois (medido: "Ágape Jóias" está no Catálogo e no QR Único). Vincule **uma** vez.
6. ~~O vencimento automático~~: **feito em 19/11**, rotina `troco-prime-vencer` (04:11 em Brasília). Falta o **aviso** de
   vencimento (7 e 2 dias): precisa de um canal (push do QR Bio, WhatsApp ou e-mail).
7. O primeiro parceiro de verdade (zero loja, zero cliente em 19/11).
8. ~~A loja vinculada não lê a carteirinha~~: **resolvido em 22/11 pelo cadastro (`0028`) e, para o "Vincular" direto do `/admin`, em 08/12 (`0033`)**: a loja aprovada ou vinculada vira parceira ativa do Clube (ver "O cadastro da loja"). O que segue é o retrato de 19/11. 🔴 **A loja vinculada pelo Catálogo ou pelo QR Único NÃO lê a carteirinha do Clube** (medido em 19/11, no banco vivo):
   `cash_balcao_ler_carteirinha` chama `clube.ler_carteirinha(parceiro, token)`, e o Clube só deixa ler o **dono de um
   parceiro ATIVO do Clube** (`clube.parceiros.dono_id = auth.uid()`, `ativo`). A loja que nasceu no `/admin` pelo
   Catálogo ou pelo QR Único não tem `clube_parceiro_id`: o balcão dela dá `loja_sem_carteirinha` (desde 19/11 com frase
   de gente). Medido: 45 parceiros no Clube, 9 ativos, 4 com dono. Conserto depende do Clube (`drrodrigo/clubeprime`):
   ou a loja do Troco Prime vira parceira do Clube ao ser vinculada, ou o Clube dá uma leitura para a loja do Troco Prime.

## O site: `trocoprime.com.br` → `/inicio` (06/12)

Ele, em 06/12, depois de apontar o domínio: *"vc ja pode criar o site"*. A página de apresentação é o `site.html`
(estilo em `src/site/site.css`), servida em **`/inicio`**: **https://www.trocoprime.com.br** (a raiz desvia para lá) e
https://cashback-snowy.vercel.app/inicio. Medido no ar em 06/12: `trocoprime.com.br/` → 308 → `www.trocoprime.com.br/` →
307 → `/inicio` (200); `/app`, `/balcao` e `/beta` abrem no domínio novo; o `/cashback` do Clube continua abrindo a conta.

- 🔴 **A raiz deste projeto continua sendo a CONTA** (`index.html`), porque é ela que o `/cashback` do Clube repassa. Só no
  domínio novo a raiz vai para o site: um **desvio** (`redirects` do `vercel.json`, com `has` de `host`) manda
  `www.trocoprime.com.br/` e `trocoprime.com.br/` para `/inicio`. Desvio, e não repasse (`rewrites`), porque na Vercel o
  arquivo que existe (`/` = `index.html`) ganha do repasse; o desvio vem antes. As outras portas (`/app`, `/balcao`,
  `/admin`, `/beta`) funcionam no domínio novo como estão.
- 🔴 **O site DIZ que é cashback** (ele, 06/12: *"é um sistema de cashback (...) tem que estar dentro do contexto do
  site lá, a gente tem que destacar isso aí"*): o título é *"Troco Prime — o cashback do Clube Prime"*, o topo diz
  *"O cashback do Clube Prime."*, e o cupom diz *"Cashback 10% / +10 de troco"*. O nome é Troco Prime e a unidade
  continua "troco"; "cashback" é o que o produto É. Vale só para o site: as telas do aplicativo seguem com a trava de
  19/11 (sem a palavra). E é cashback **em pontos** (o §7): nunca "moeda" nem "meio de pagamento".
- **A ideia do desenho é o cupom do caixa**: a linha "troco" do fim do cupom vira "+10 de troco". O laranja só pinta
  valor de troco. O cupom "sai impresso" ao abrir (respeita `prefers-reduced-motion`). No topo, ele pousa no balcão da
  **ilustração** (uma padaria: o cupom é da "PADARIA PÃO QUENTE"), como se saísse da maquininha; nas duas formas de
  premiar, os cupons são pequenos e soltos.
- O texto é HTML parado (o Google lê), então os números estão escritos à mão: **30**, **R$ 100**, **1 ano** e
  **30 dias**. A trava `src/site/site.test.ts` (falsificada) reprova o site que ficar diferente de `CONFIG_PADRAO` e de
  `RECARGA_MINIMA`, o desvio da raiz sem o domínio e o `/inicio` depois do "pega tudo". A imagem do link
  compartilhado (`public/og-troco-prime.png`, 1200×630) também tem o "juntou 30": mudou o gatilho, refaça a imagem.
- 🔴 **O cliente se cadastra no QR Bio** (ele, 06/12): o QR Bio é o **cadastro principal** (o perfil digital, com nome e
  o resto), e a conta de troco fica **dentro dele**, ao lado da carteirinha do Clube (*"jogou para a direita, ficaria
  junto com o Clube Prime e o QR Bio"*). Quem cria o QR Bio entra de graça no Clube Prime. O **BipeChat**, que também
  vai trabalhar com o Troco Prime, fica só com o número e a ligação ao QR Bio. No site: **Quero me cadastrar para
  ganhar** → `https://www.qrbio.com.br/cadastro`; **Entrar** → `https://www.qrbio.com.br/entrar`; **Quero ser loja** →
  `/app#loja` (a loja continua no aplicativo do Troco Prime). A ponte do QR Bio (`public.qrbio_troco*`: ver, ativar,
  liberar, confirmar e lojas) está no banco desde 19/11; a tela de lá é da conversa do QR Bio.
- 🟢 **O SITE JÁ DIZ (NO AR desde 08/12, com o "pode por no ar" dele; ele: *"Troco Prime, a gente pode lançar que ele é um sistema de cashback do BipChat (...) ele está dentro do BipChat (...) a pessoa tem que ter o BipChat para participar. (...) E a loja tem que ter uma loja dentro da plataforma, que é o catálogo online, onde ela vai divulgar as ofertas"*):** título e topo são **"o cashback do BipeChat"**; o cliente é mandado a **baixar o BipeChat** (`https://www.bipechat.com.br/#baixar`) ou abri-lo no navegador (`/app`), e o site **não fala mais em QR Bio**; a **loja precisa estar no Catálogo Online** (aviso no topo, na parte "Cashback na sua loja" e nas dúvidas, com o botão **Criar minha loja no Catálogo Online** → `https://www.catalogoonline.net.br/cadastro`, e "Já tenho loja: quero ser loja" → `/app#loja`). A imagem do WhatsApp (`og-troco-prime.png`) foi refeita com o mesmo texto. 🔴 **Atenção:** o BipeChat hoje só mostra o cartão de divulgação, sem saldo (a página do troco dentro dele ainda não existe), então quem baixa o BipeChat pelo site cai num app sem o saldo; ele mandou publicar assim mesmo. O desenho de como ficaria lá dentro (cliente e loja) está num artefato privado da conversa de 08/12.
- 🔴 **O CLIENTE ENTRA PELO BIPECHAT (ele, 08/12; muda a decisão de 06/12 acima, que fazia do QR Bio o cadastro principal):**
  *"Para entrar no Troco Prime, é pelo BipChat. Nós vamos como usuário final, BipChat. Tem que baixar o BipChat. Dentro do
  BipChat ele vai entrar com a conta dele do BipChat (...) Nós vamos criar dentro do BipChat o saldo. Ele vai ver o saldo,
  ele vai ver o extrato, ele vai ver tudo lá. (...) Aí a gente pode até colocar no site, ele pode entrar lá no site, mas
  entrando, lendo o QR Code, a gente vai fazer igual a gente está fazendo o CRM."* Ou seja: a porta do cliente é o **app
  BipeChat** (saldo, extrato e o resto lá dentro), e o site também pode ter entrada, por **leitura de QR Code**, no mesmo
  jeito do CRM do BipeChat. 🔴 **Nada disto foi programado ainda**: é decisão de produto, registrada para a próxima
  conversa. O que existe hoje e serve de base: as 7 funções internas "por sócio" da `0019` (`cash.carteira_do_membro`,
  `aderir_membro`, `descer_do_membro`, `cobrancas_do_membro`, `confirmar_do_membro`, `extrato_do_membro`,
  `restritos_do_membro`, só `service_role`), que o QR Bio já usa por uma ponte; o BipeChat usaria o mesmo caminho (a
  ponte do lado dele acha o sócio e chama a interna; a chave de idempotência começaria com `bipechat:`). A tela do cliente
  aqui (`/app`, `/beta`) continua servindo de reserva, como ele pediu em 19/11 (*"se der algum problema (...) ele pode
  entrar pela web"*). **Em aberto, para ele:** (1) como o BipeChat acha o membro do Clube Prime: pelo e-mail ou pelo
  telefone? (2) o QR Bio continua sendo uma porta também, ou o BipeChat passa a ser a única? (3) o "QR Code" do site é o
  da carteirinha, para a loja ler, ou um QR para o cliente entrar no BipeChat? Quem programa as telas é a conversa do
  BipeChat; mudar nome, assinatura ou coluna das funções acima é avisar essa conversa e a do QR Bio ANTES.
- Rodapé da casa: *Desenvolvido por Soluções da Web · QR Único Ltda · CNPJ 43.115.644/0001-38*.
- **As imagens do site** (em `public/`). A **ilustração** (`ilustracao-balcao.webp`, 1200×900) veio do ChatGPT em 06/12: a cliente
  mostrando o QR e o padeiro lendo, com a seta laranja do troco voltando; vai no **alto**. Ela não tem texto nem moeda (regra
  do pedido: o produto é fidelidade, não dinheiro) e o fundo dela (`#F1F8F8`) é o fundo do site (`--papel`).
- 🟢 **A logo nova (07/12)**: o símbolo redondo (o T dentro do anel laranja de atualizar) mais o nome, "Troco" em verde e "Prime"
  em laranja, um sobre o outro. Foi desenhada em **vetor** (o nome em contorno, letra Archivo ExtraBold; **o desenho da letra é
  provisório**: a da logo antiga era mais arredondada) em `docs/marca/logo-troco-prime.svg` (+ PNG de 1262×512). Dela saíram
  `public/logo-troco-prime-grande.png` (552×224: o topo E o rodapé do site, o mesmo arquivo), `public/logo-troco-prime.png`
  (446×181: a entrada do aplicativo, `MARCA.logo`, mostrada com 224×91) e a imagem do WhatsApp (`og-troco-prime.png`). Ele,
  sobre o rascunho: *"mais ou menos a ideia (...) nesse verde aí, já não gostei"*: por isso o **rodapé é claro** (a mesma cor
  do site, `--papel`, com uma linha em cima), a imagem do WhatsApp também é de fundo claro, e **a logo branca para fundo verde
  deixou de existir**. As logos antigas (o T de retorno com a seta aberta) saíram do site e do aplicativo. A trava
  `src/site/site.test.ts` (falsificada) reprova a logo esticada (a largura/altura do `<img>` têm de seguir a proporção do
  arquivo) e a logo branca que voltar.

## O aplicativo: `/app` e `/beta` (19/11)

Ele, sobre o Aviso de Entrega: *"a gente fez um /app (...) o app mesmo que o cliente pode entrar por ali (...) se der
algum problema ou sair uma atualização (...) ele pode entrar pela web e usar. E aí a gente fez também o app beta (...)
você vai me mostrando e eu vou testando e vou te falando o que mudar"*.

- **`/app`** (`app.html`, `src/app.ts`): o aplicativo de verdade, no navegador, com o banco. Entrada com três portas
  (**Sou cliente do Clube / Sou loja / Administração**), e cada uma abre a MESMA tela do site (`src/telas/montar.ts`:
  `montarConta`, `montarBalcao`, `montarAdmin`). No computador, uma coluna de celular no meio.
- **`/beta`** (`beta.html`, `src/beta.ts`): o mesmo aplicativo em **modo demonstração**, sem banco: os dados ficam no
  navegador (`localStorage`, `trocoprime:demonstracao:v1`) e o dinheiro anda pelo motor `src/nucleo/livro.ts`, com os
  MESMOS códigos de erro do banco (`src/demonstracao/repositorio.ts`). Faixa "Modo demonstração" com **Passar 30 dias**
  (vence o que tem de vencer) e **Recomeçar**.
- **Contas de teste do `/beta`** (senha `123456`, ou um toque em "Entrar como"): `ana@trocoprime.teste` (cliente sem
  ativar), `bruno@trocoprime.teste` (cliente com 40 juntados), `otica@trocoprime.teste` (QR Único, 10% só troco),
  `padaria@trocoprime.teste` (Catálogo, 10% de desconto no caixa + 10% de troco), `nova@trocoprime.teste` (ainda não é loja: faz o cadastro), `admin@trocoprime.teste`. No balcão,
  "Ler a carteirinha de Ana/Bruno" faz o papel da câmera.
- 🔴 **Toda tela tem a setinha de voltar** no topo, à esquerda (regra dele, 18/11, no Aviso de Entrega: *"todo aplicativo
  tem que ter setinha em cima pra voltar. Aprende, é regra."*). Trava em `src/app/casca.test.ts`.
- **A ponte entre tela e dados é `src/repositorio.ts`** (`Repositorio`): `repositorioDoBanco` (o `dados.ts`) ou
  `criarDemonstracao(papel)`. Tela nova fala com o `Repositorio`, nunca direto com o `dados.ts`, senão some do `/beta`.
- **Regra que mora em dois lugares**: a demonstração imita as travas do banco. Mudou uma regra de dinheiro no banco, muda
  no motor (`livro.ts`) e o teste da demonstração (`src/demonstracao/repositorio.test.ts`) tem de continuar verde.
- **A carteirinha do Clube no aplicativo (19/11, `0025`).** Ele: *"Carteirinha, número tal, ela clica, aí a carteirinha
  aparece (...) com o QR Code para fazer a transferência do troco"*. No alto da conta: o cartão (número em grupos de 4,
  titular, "Prime até" ou "Desde"). Tocar sobe a **folha** (`src/carteirinha/tela.ts`) com o QR de 90 s que o balcão lê
  (o MESMO endereço do Clube, `https://www.clubeprime.com.br/validar#<token>`, `enderecoDoQr` em `src/lib/token.ts`). O
  QR se renova sozinho 30 s antes de vencer, só com a folha aberta e a tela à vista; a folha tem a setinha, e o "voltar"
  do celular fecha a folha. Banco: `public.cash_minha_carteirinha()` e `public.cash_qr_da_carteirinha()`, portas para as
  funções FECHADAS do Clube (`clube.carteirinha_de`, `clube.emitir_token_de`), como o QR Bio faz; nada do Clube se copia.
  No `/beta`, o QR leva o token de teste e a folha explica que a loja lê pelo atalho.
- **A logo (19/11):** ele escolheu, entre 4 que o ChatGPT desenhou, o **"T de retorno"** (o T verde com a seta laranja
  que faz a volta). Originais e o 1024 em `docs/marca/`; servidos de `public/`: `icone-48/192/512.png` (redondo, cantos
  transparentes), `icone-cheio-512.png` e `apple-touch-icon.png` (cheio: o celular arredonda), `logo-troco-prime.png` (a
  deitada, fundo transparente) e o `manifest.webmanifest` do `/app` (instalar na tela do celular). O caminho mora em
  `MARCA.icone` e `MARCA.logo`. A moedinha 🪙 que era o ícone do navegador saiu: a trava `src/icone.test.ts`
  (falsificada) reprova a página que voltar a ter moeda ou ficar sem o ícone. A logo é de imagem (PNG); para gráfica e
  placa, pedir a versão em vetor (SVG).
  🟢 **O símbolo do ícone mudou em 06/12** (ele: *"a setinha redondinha de atualização com um T dentro (...) mais discretinho"*,
  e depois, do desenho do GPT: *"eu queria uma coisa arredondada (...) a seta ficou sobrando"*): é o **T verde dentro de um
  anel laranja aberto, com a ponta de seta no alto à direita** (a opção C, que ele escolheu entre 4). O GPT só fazia o anel
  oval e com a seta para fora, então o desenho foi feito **em vetor**, com o círculo exato: `docs/marca/simbolo-redondo.svg`
  (cantos transparentes, com um disco branco por dentro do anel, para o T aparecer em aba escura) e
  `docs/marca/simbolo-redondo-cheio.svg` (fundo branco, símbolo a 84% para a margem do celular), mais os dois PNG de 1024.
  Daí saíram `public/icone-48/192/512.png` (transparentes), `icone-cheio-512.png` e `apple-touch-icon.png` (cheios, sem
  transparência), com os MESMOS nomes de antes (as páginas e o manifesto não mudaram). A **logo deitada** foi trocada em 07/12 pela
  que usa este símbolo (ver "A logo nova", no site). O tamanho de cada PNG
  está travado em `src/icone.test.ts` (falsificada). Sobre ser vetor: o SVG de `docs/marca` serve para gráfica e placa.
- **A recarga da loja por Pix (19/11, `0027`).** Ele: *"para ele dar o troco, ele tem que ter saldo (...) ele tem que
  pagar por esse troco (...) pelo menos os R$ 100 para começar (...) esse Pix cai na conta dele"*, e *"Vamos montar no
  automático"*. No balcão, **"Adicionar crédito"** abre a folha (`src/recarga/folha.ts`): R$ 100/200/500 ou outro valor
  (mínimo **R$ 100**, `cash.parametros.recarga_minima` E `RECARGA_MINIMA` em `src/recarga/estado.ts`: regra em dois
  lugares), o QR e o "copia e cola", e a folha pergunta de 4 em 4 s se caiu. O Pix é do **Mercado Pago**, na conta da casa
  (`MERCADOPAGO_ACCESS_TOKEN`, a mesma do Catálogo e do Mapps; `TROCO_MP_TOKEN`, se existir, tem preferência). Caminho:
  `troco-recarga` (borda) pede a recarga COM O LOGIN DA LOJA (`cash_pedir_recarga`), cria o Pix e guarda a cobrança como
  servidor; o Mercado Pago avisa a `troco-pix-webhook`, que **confere na fonte** (GET `/v1/payments/<id>` com o nosso
  token) e dá a baixa (`cash_servidor_baixa_da_recarga`, crédito CHEIO pelo `cash.depositar` com chave `recarga:<id>`).
  🔴 As `cash_servidor_*` estão na fronteira (a varredura abre ao logado), mas recusam quem não é o servidor
  (`cash.e_servidor`): é o que impede o lojista de se dar crédito (falsificado no `supabase/testes/recarga.sql`). A
  **taxa do Mercado Pago** de cada recarga (`fee_details`, `net_received_amount`) fica guardada, e o `/admin` mostra o
  total ("O Mercado Pago cobrou R$ X de taxa em R$ Y recebidos"): página oficial diz 0,99% no Pix de checkout. A loja
  recebe o crédito cheio; a taxa fica com a casa. **Aberto:** a mensalidade da loja (ele quer cobrar; pode embutir a taxa).
  No `/admin`, "Confirmar na mão" (dois passos) para quando o aviso não chegar. No `/beta`, "Simular o Pix pago".
  Publicar as funções com `verify_jwt: false` e com `supabase/functions/_troco/mercadopago.ts` como `../_troco/mercadopago.ts`.
- **O cadastro da loja (22/11, `0028`).** Ele: *"Ela vai fazer um cadastro com a gente (...) E aí a gente vai vincular
  (...) ou o Troco Prime ou a loja do catálogo ou a loja do QR."* Quem entra em **Sou loja** e ainda não é loja vê
  **"Quero ser loja Troco Prime"** (`src/loja/cadastro.ts`): nome, CPF ou CNPJ (dígito verificador conferido nos DOIS
  lugares, `cash.documento_valido` e `src/loja/estado.ts`), WhatsApp, cidade, UF, troco e desconto no caixa. O pedido
  cai no `/admin` ("Pedidos para ser loja"): **Aprovar só no Troco Prime**, **Ligar a uma loja que já existe** (busca no
  Catálogo e no QR Único) ou **Recusar** com motivo (a loja vê). Aprovar pede confirmação, que DIZ o efeito: a loja vira
  **parceira ATIVA do Clube Prime**, com quem pediu como dono (`cash.garantir_parceiro_do_clube`), e é isso que faz o
  balcão dela ler a carteirinha. 🔴 Quem cria o parceiro é o PRÓPRIO CLUBE (`clube.criar_loja_pelo_admin`,
  `clube.ligar_dono`, `clube.aprovar_parceiro`), e ele exige o **administrador do Clube** (`clube.perfis.papel = 'admin'`;
  em 22/11, 1 dos 5 administradores da casa): administrador só da casa não aprova, e nada fica pela metade. Parceiro do
  Clube com o mesmo nome e OUTRO dono: recusa (`loja_do_clube_tem_outro_dono`), sem mexer no dono de ninguém. No `/beta`,
  a conta **Sorveteria Nova** (`nova@trocoprime.teste`) faz o caminho inteiro: pede, a Administração aprova, o balcão abre.
- **O mapa das lojas com a marca Troco Prime (22/11, `0026`).** Ele: *"nós vamos classificar as lojas como clube de
  oferta, ofertas Prime e talvez troco Prime também (...) para ele correr atrás das lojas onde ele sabe que ele vai
  ganhar"*. O mapa é o **Mapps** (regra da casa), que já marca os pinos com `desconto_clube` e `oferta_prime`
  (`public.portal_empresas`). A marca Troco Prime quem põe é o Mapps, lendo `cash.lojas_para_o_mapa()` (só
  `service_role`): as lojas ativas, com os elos (Catálogo = `reivindicado_por_loja_id`, QR Único, parceiro do Clube) e as
  duas regras. Pedido feito à conversa do Mapps em 22/11. **Falta:** a marca e o filtro do lado do Mapps, e então a porta
  "Mapa" no aplicativo, embutindo o Mapps com o filtro Troco Prime.
- **As três regras do processo (08/12, `0029`, `0030`, `0031`): NO AR.** Ele aprovou as recomendações
  de `docs/2026-12-07-o-processo-do-troco-prime.md` (seção 5, com o "Como ficou" de cada uma) e, em 08/12, mandou pôr no ar
  ("pode por no ar"). Subiram como `cash_0029_troco_so_sobre_o_pago`, `cash_0030_estorno_do_troco` e
  `cash_0031_pontos_fixos_por_compra`; as 97 funções bateram com o banco de mentira (md5) e o detalhe está em
  `supabase/APLICADO-NA-PRODUCAO.md`.
  - **D1 (`0029`): o troco é só sobre o pago.** O BANCO calcula o valor pago (compra − troco usado) a partir da cobrança
    confirmada; enquanto ela espera troco, a porta do balcão que aceita valor digitado recusa
    (`troco_da_cobranca_pendente`). O balcão mostra "Compras para dar o troco" e olha de novo a cada 4 s.
  - **D2 (`0030`): o estorno.** `cash.estornar_troco` tira do cliente o que ele ainda tem DAQUELA loja (lotes mais novos
    primeiro; "juntando" e depois "liberado"), devolve ao crédito da loja, a loja absorve o que já foi gasto; extrato tipo
    `estorno` com o motivo. Decisões minhas: prazo de 30 dias (`cash.parametros.prazo_estorno_dias`), motivo obrigatório, só
    o troco inteiro, o troco usado para pagar a compra devolvida não volta. Idempotência por chave **e por loja** (a chave
    de uma loja não devolve o resultado de outra: defeito achado por falsificação).
  - **D3 (`0031`): pontos fixos por compra** (`cash.lojas.troco_fixo`, `compra_minima_do_troco`). O fixo entra NO MESMO
    lançamento (o estorno já o leva junto); o mínimo é "a partir de" e olha o valor PAGO; o total nunca passa do valor da
    compra (defeito achado por falsificação). Porta nova `cash_admin_regras_da_loja_com_fixo` (a de três parâmetros não mexe
    no fixo). **Fora, de propósito:** os contratos com o QR Bio (`cash_lojas_da_rede*`) e `cash.lojas_para_o_mapa()` não mudam,
    então "Onde ganhar troco" e o Mapps ainda não mostram o "+X fixo" (mudar é avisar a conversa do QR Bio).
- **Todo código de erro do banco tem frase** em `FRASES` (`src/dados.ts`): a trava `src/frasesDoBanco.test.ts` lê cada
  `raise exception` das migrations e reprova o código que chegaria cru na tela (falsificada).
