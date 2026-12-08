# O processo do Troco Prime: a conta corrente, o ciclo e o desconto

> Escrito em 07/12/2026, a pedido dele (*"agora temos que estruturar o processo do cashback e conta corrente e o sistema
> de desconto"*). **Nada aqui veio de memória**: as regras foram lidas no motor (`src/nucleo/livro.ts`), no banco vivo
> (`cash.parametros`, medido em 07/12) e nas telas. O que **não existe** está marcado com 🔴, e as decisões que só ele
> toma estão na seção 5, cada uma com a recomendação.

## 1. Quem é quem

| Quem | O que é | Onde mexe |
|---|---|---|
| **Cliente** | membro do Clube Prime, com perfil no QR Bio. Não tem cadastro nem login novo | a conta de troco, ao lado da carteirinha, no QR Bio (e no `/app`) |
| **Loja parceira** | pediu para entrar, a casa aprovou, virou parceira ativa do Clube | o balcão (`/balcao`) |
| **A casa** | a administração do Troco Prime | o `/admin` |

**O que isto é e o que não é** (o que mantém o programa como fidelidade, e não como dinheiro): o cliente **não compra**
pontos, **não saca** e **não passa** para outra pessoa. Fala-se "troco" e "pontos"; nunca "moeda" nem "meio de pagamento".
**1 ponto = R$ 1.**

> **08/12 (ele): o cliente entra pelo BipeChat**, o app que baixa no celular: *"Dentro do BipChat ele vai entrar com a conta
> dele do BipChat (...) Nós vamos criar dentro do BipChat o saldo. Ele vai ver o saldo, ele vai ver o extrato, ele vai ver
> tudo lá"*, e no site também pode entrar, lendo o QR Code, *"igual a gente está fazendo o CRM"*. Isto muda o "cadastro
> principal no QR Bio" de 06/12. **Ainda não foi programado**; o que já existe (as funções internas "por sócio" da `0019`) é a
> base. As três perguntas em aberto estão no `CLAUDE.md`, na seção do site.

## 2. A conta corrente

Uma conta é só um nome; quem guarda valor é o **lote**, e cada lote sabe **quem pagou** por ele (`emissor`) e **quando
morre** (`vence_em`). Valor nunca é criado nem destruído dentro do sistema: só **muda de conta**.

| Conta | O que tem | Vence? |
|---|---|---|
| `loja:crédito` | o que a loja carregou por Pix e ainda pode dar de troco | não |
| `loja:recebido` | o troco que clientes gastaram naquela loja | não |
| `cliente:juntando` | o troco ganho, ainda travado | **365 dias** depois de ganhar |
| `cliente:liberado` | o troco liberado para gastar | **30 dias** depois de liberar |
| `cliente:só desta loja` | a parte que só vale numa loja (existe no banco e no motor; não tem tela de loja ainda) | 30 dias |
| `plataforma:fundo` | a taxa de saque e tudo o que venceu. Banca campanha. **É fundo, não lucro** | não |

**A regra de ouro:** a soma de **todas** as contas é igual ao **dinheiro em custódia**, sempre. O dinheiro de verdade só
entra pelo **Pix da recarga** e só sai pelo **saque**; cada operação confere isso e se recusa a gravar se não fechar
(`invariante_quebrada`). Nenhum ponto nasce do nada: brinde ou campanha, quem paga deposita antes.

**O extrato** é o livro de lançamentos: depósito, troco, liberação, pagamento, reciclagem, saque, taxa e vencimento. Toda
operação tem uma **chave de idempotência** (o vendedor que toca duas vezes não lança duas). A cobrança confirmada não se
apaga: fica carimbada, como prova do acordo.

## 3. O ciclo do troco, passo a passo

```
 LOJA                              CLIENTE                             CASA
 ────                              ───────                             ────
 0. pede para entrar  ───────────────────────────────────────────────▶ aprova (vira parceira do Clube)
 1. carrega crédito (Pix ≥ R$ 100)
        │ crédito da loja
 2.                                ativa a conta de troco (1 toque, saldo zero)
 3. lê o QR da carteirinha (90 s)
    digita o valor PAGO
        │ troco = % da loja × valor pago, sai do crédito da loja
        ▼
                                   JUNTANDO  (vence em 365 dias)
 4.                                      │ junta até 30 ("falta só X")
                                         ▼
 5.                                escolhe quanto liberar (de 30 em diante)
                                         ▼
                                   LIBERADO  (vence em 30 dias)
 6. pede a cobrança: valor da compra + valor em troco (≤ compra)
                                   confirma no celular os DOIS números
        │ sai primeiro o "só desta loja", depois o que vence antes
        ▼
 RECEBIDO da loja
 7. recicla (vira crédito, sem taxa)  ou  saca (taxa de 5% vai para o fundo)
                                                                       8. todo dia (04:11): o que venceu vai
                                                                          para o fundo → campanha
```

**Os números** (medidos em `cash.parametros`, 07/12): gatilho **30**, gastar em **30 dias**, juntar vale **365 dias**,
"só desta loja" **30 dias**, taxa de saque **5%**, recarga mínima **R$ 100**, dobro no balcão **desligado (1)**.

**O que o cliente decide:** quanto liberar (quem junta 45 e libera 30 fica com 15 juntando, que contam para o próximo
ciclo). **O que a loja decide:** o percentual dela, e se dá desconto no caixa junto. **O que protege os dois:** a cobrança
só vale depois que o cliente confirma no celular a compra e o troco; e quem diz quem é o cliente é só o QR da carteirinha
(sem campo de telefone nem CPF).

## 4. O sistema de desconto

**A origem:** o Clube Prime dá **10%** de desconto e o Clube de Ofertas Prime, **15% ou mais**. O Troco Prime é o jeito
de a loja devolver esse desconto **em troco**, que o cliente gasta em qualquer loja da rede (a loja ganha a volta dele).

**O percentual é da loja inteira**, não por produto. Cada loja tem duas regras no banco (`cash.lojas`), que a casa
confere na aprovação e muda no `/admin`:

| Forma | Regra | Compra de R$ 100 |
|---|---|---|
| **Só troco** | troco T% sobre o valor pago | paga **100**, ganha **+20** (com T = 20%) |
| **Desconto no caixa + troco** | a loja tira D% do preço (ela aplica, no caixa); o troco é T% sobre o **valor já com desconto** | paga **90**, ganha **+9** (D = 10%, T = 10%) |
| **Troco + pontos fixos por compra** (D3, 08/12) | além do percentual, a loja dá **+X de troco fixo** em cada compra, com compra mínima opcional | paga **100**, ganha **+15** (T = 10%, fixo X = 5) |

Trava: **D + T não passa de 100%** (o fixo é à parte: vale de R$ 0 a R$ 1.000, e com mínimo ele não passa do mínimo). O desconto no caixa a loja aplica no preço; o Troco Prime só **guarda e mostra** (o
balcão diz "dá 10% de desconto no caixa e ainda devolve 10% em troco" e pede o valor **pago**). O troco, esse sim, sai do
**crédito** que a loja carregou: por isso a loja não consegue fraudar, já que para dar 1.000 ela depositou 1.000. Sem
crédito, o balcão avisa antes ("Faltou crédito: a loja tem R$ X para dar") e não deixa lançar.

**Quem paga o quê:** o **desconto no caixa** é custo da loja no preço (não passa pelo sistema). O **troco** é custo da
loja na emissão, pago adiantado; o que o cliente não usa e vence vai para o **fundo da rede**. A casa não fica com nada
disso.

## 5. O que não estava estruturado (e a recomendação)

Procurei no código e nas 24 migrations. Estas eram as quatro coisas **sem regra**, e a cada uma a minha recomendação.

> **08/12:** ele aprovou as recomendações ("Ok") e depois mandou pôr no ar ("pode por no ar"). **D1, D2 e D3 estão no ar**
> (migrations `0029`, `0030` e `0031`, aplicadas nessa ordem no banco de verdade e conferidas função por função). O que cada
> uma ficou fazendo e o que decidi onde a recomendação não dizia está abaixo, em **Como ficou**.

### 🔴 D1. Troco sobre a compra paga **com troco**

Hoje o balcão tem duas operações separadas (*lançar troco* e *cobrar troco*) e **nada liga as duas**: quem digita o "valor
pago" é o vendedor. Numa compra de 100 em que o cliente usa 30 de troco, o vendedor pode lançar troco sobre 100, sobre 70
ou sobre 30, e o sistema aceita qualquer um.

- **Recomendo:** o troco é **só sobre o que foi pago em dinheiro, Pix ou cartão** (70, no exemplo). Quem gasta troco não
  ganha troco em cima do troco. É a regra mais simples de explicar, evita o ponto girando sozinho dentro da loja, e é a
  que o exemplo do site já sugere ("você paga 70 e usa 30").
- **Para pôr no sistema:** depois de confirmada a cobrança, o balcão já preenche o "valor pago" com compra − troco usado.
- **Como ficou (`0029`):** quem calcula é o **banco**, não o vendedor: o valor pago sai da cobrança que o cliente confirmou
  (compra − troco usado). Enquanto houver cobrança confirmada esperando o troco, a porta do balcão que aceita valor
  digitado **recusa** (`troco_da_cobranca_pendente`), e o balcão mostra a lista **"Compras para dar o troco"** com o botão
  "Dar R$ X" (e "Não dar troco", para a loja que escolhe não dar naquela compra). Compra paga toda em troco não deixa pendência. O balcão olha de novo a cada
  4 segundos enquanto há cobrança aberta.

### 🔴 D2. Estorno (o cliente devolve a compra)

**Não existe** função, tela nem regra de estorno. Se a loja lançou +20 de troco e a compra foi devolvida, o troco fica
com o cliente.

- **Recomendo:** a loja pede o estorno do lançamento; o sistema tira do cliente **o que ele ainda tem** daquela compra
  (primeiro do "juntando", depois do "liberado") e devolve ao **crédito da loja**. **O que o cliente já gastou, a loja
  absorve** (não se cobra o cliente nem se deixa o saldo negativo). Fica registrado no extrato como "estorno", com o
  motivo.
- **Como ficou (`0030`):** no balcão, o cartão **"Compra devolvida? Estorne o troco"** lista os trocos que a loja deu, e o
  "Estornar" pede o motivo. O estorno tira do cliente o que ele ainda tem **daquela loja** (começando pelos lotes mais
  novos, o mais provável de ser o da compra devolvida), devolve ao crédito da loja e o que já foi gasto a loja absorve.
  **Decisões minhas, onde a recomendação não dizia** (ele confirma ou muda, uma linha cada): o prazo é de **30 dias**
  depois do lançamento (depois, a loja fala com a administração); o **motivo é obrigatório** (3 a 200 letras); o estorno
  é do troco **inteiro** (sem devolução parcial); o troco que o cliente **usou** para pagar a compra devolvida **não volta**
  para ele.

### 🔴 D3. Pontos fixos (o "10% + 5 pontos")

Regra nova, dita por ele em 19/11 (*"eu dou 10% mais 5 (...) todo produto que você comprar aqui, além do 10%, mais 5"*),
**ainda sem desenho**. Duas leituras: **por compra** (+5 pontos em cada compra) ou **por produto** (+5 em cada item).

- **Recomendo começar por compra**: "+X de troco fixo por compra", com um valor mínimo de compra opcional (para não dar 5
  numa compra de 6). Sai do crédito da loja como o resto, e é uma **terceira forma** na tabela da seção 4.
- **Por produto** só faz sentido onde existe a lista de produtos (a loja do Catálogo): fica para depois.
- **Como ficou (`0031`):** o administrador, na lista das lojas, ganhou **"Troco fixo por compra (R$)"** e **"Compra mínima
  para o fixo (R$)"** (vazio = sem). O fixo entra **no mesmo lançamento** do troco ("rendeu 15 (5,00 fixos da loja)"), então o
  estorno da D2 já o devolve junto. O balcão soma o fixo na prévia ("ganha R$ 25,00 ... inclui R$ 5,00 fixos da loja").
  **Decisões minhas, onde a recomendação não dizia:** o fixo vai de R$ 0 a R$ 1.000 e o mínimo até R$ 100.000 (trava contra
  erro de digitação); com mínimo, o fixo não passa do mínimo; o **mínimo é "a partir de"** e olha o valor **pago** (D1); o
  percentual continua obrigatório (a loja de "só fixo" ainda não existe); o troco inteiro nunca passa do valor da compra
  (numa compra menor que o fixo, a loja dá a compra toda). **Fica de fora, de propósito:** a lista "Onde ganhar troco" (QR
  Bio) e o mapa ainda **não mostram o "+X fixo"**, porque mexer nesse contrato é avisar a conversa do QR Bio antes.

### 🟡 D4. Fica como está (só confirmar)

- **A sobra continua juntando** (45 juntados, libera 30, ficam 15): é o que o motor faz e combina com *"ele tem que estar
  sempre juntando"*.

### Já estavam abertas, só dele (não mudaram)

O canal do **aviso de vencimento** (7 e 2 dias: ainda não existe), a **mensalidade da loja**, **qual loja começa e com
quanto**, e **contador e advogado antes do primeiro depósito**.

## 6. Como está no ar (07/12)

| Peça | Situação |
|---|---|
| Conta corrente, depósito, troco, liberação, pagamento, reciclar, sacar, vencer | **feito** e travado por teste (motor e banco com os mesmos casos) |
| Recarga da loja por Pix | **feito** (Mercado Pago, automático) |
| Cadastro e aprovação da loja | **feito** |
| Desconto no caixa + troco (as duas formas) | **feito** (`0023`) |
| Vencimento automático | **feito** (todo dia, 04:11 em Brasília) |
| Banco hoje | **0 lojas, 3 clientes, 0 lançamentos** (08/12): ninguém usou ainda |
| D1 (troco só sobre o pago), D2 (estorno), D3 (pontos fixos) | 🟢 **no ar desde 08/12** |
| Aviso de vencimento, mensalidade | 🔴 **sem regra** (dele) |

**Ordem em que foram programadas e postas no ar (08/12):** **D1** (`0029`), **D2** (`0030`), **D3** (`0031`). Cada uma foi para o
banco de mentira primeiro, com defeitos plantados para provar que o teste pega, e só depois para o banco de verdade, com o OK dele.
