# Troco Prime: transferência de conhecimento e diagnóstico (24/12/2026)

> **Origem:** Vice-Presidência Executiva, sincronização 7972234856. **Destino:** projeto 13 — Ecossistema Prime (apoio do projeto 07 nas integrações comerciais) e Coordenação Geral.
> **Natureza:** documento. Nenhum código, migration, merge, publicação, gasto ou movimentação financeira acompanha este arquivo.
> **Posição do conhecimento:** o relatório (parte 1) vale até 09/12/2026; o diagnóstico (parte 2) usa medições de 23/12/2026.
> 🔴 **Limite:** quem escreveu não leu a OS-260 nem a OS-268 (estão em `drrodrigo/solucoesdaweb`, não anexado à sessão). Sobre a OS-268 só se sabe o que a ordem dizia: suspende desenvolvimento, financeiro, merges, migrations e publicações. Quem assumir deve cruzar este documento com as duas.

# Parte 1 — Relatório de transferência

## 0. Como ler este relatório
- **[FEITO]** = está no código e, quando diz "no ar", está na produção (conferido no banco vivo ou no site).
- **[DECIDIDO, NÃO FEITO]** = o Presidente (Rodrigo) falou, mas não foi programado.
- **[PROPOSTA]** = ideia minha ou em debate, sem decisão dele.
- **[NÃO SEI]** = não consta nesta conversa. Não inventei.
- 🔴 **Limites desta conversa.** Não tenho acesso à **OS-260**, à **OS-268**, ao papel da **DIR-004** nem aos sistemas **SelinhoFidelidade**, **PDV Único** e **Bip Token**. Não aparecem em nada que li ou fiz aqui. Não descrevi nenhum deles. A Coordenação precisa cruzar este relatório com esses documentos.
- A conversão de cashback em **Bip Token** não existe aqui, nem como proposta nem como decisão. Fica como **não autorizada**, conforme a ordem.
- OS-268: nada foi iniciado depois desta ordem (sem código, migration, merge, publicação, gasto ou movimentação financeira).

## 1. História e conceito original
- **Origem técnica.** O repositório nasceu em 08/11/2026 por `git subtree split` da pasta `cash/` do `drrodrigo/catologoonline`, com 10 commits de história. Motivo dado pelo Presidente: separar do Catálogo para não pagar mais caro a cada atualização conjunta.
- **Nome.** Começou como "cashback" / "QR Cash". Em 19/11 ele pediu "a vida nova" e escolheu **TROCO PRIME**.
  - "QR Coin" foi descartado porque é nome de criptomoeda, e o produto não é cripto.
  - "Troco" é o que volta da compra. Na fala do balcão: *"você tem 30 de troco; paga 70 e usa o troco"*.
- **Conceito, nas palavras dele (19/11):** *"O Troco Prime é uma composição do Clube Prime. É um gerenciamento do desconto do Clube Prime."* Quem quer o troco precisa ser do Clube Prime. É uma **conta corrente** entre cliente e loja, *"funcionando como se fosse um Pix"*, mas o saldo **não passa de pessoa para pessoa**.
- **Ideia central.** Em vez de a loja dar desconto no preço, ela cobra cheio e devolve a porcentagem em **pontos**. Quem paga 100 numa loja de 20% ganha 20 pontos. Os pontos se gastam em **qualquer** loja da rede.
- **Posicionamento em 08/12 (mudou).** Ele disse que o Troco Prime pode ser lançado como o **cashback do BipeChat**: o cliente precisa ter o BipeChat, e a loja precisa ter uma loja no **Catálogo Online**, onde divulga as ofertas. Isso substituiu a decisão de 06/12, que fazia do QR Bio o cadastro principal do cliente.

## 2. Modelo de negócios e monetização
**[FEITO]**
- A loja **compra crédito** por Pix automático (Mercado Pago). Recarga mínima de **R$ 100**. O crédito cheio vai para a loja, e a **taxa do Mercado Pago** (cerca de 0,99% no Pix, segundo a página oficial) fica com a casa e aparece no `/admin`.
- **Saque** da loja com taxa de **5%** (parâmetro do banco).

**[PROPOSTA / EM ABERTO]**
- Mensalidade da loja: ele quer cobrar, talvez embutindo a taxa. Sem valor definido.
- Taxa sobre a recarga (5% ou mensalidade): indefinida.
- Preço e plano para a loja entrar: **[NÃO SEI]**.
- Como o Troco Prime entra na estratégia de monetização do ecossistema (**OS-260**): **[NÃO SEI]**. Não vi o documento.

## 3. Sistema de cashback e recompensas
**[FEITO, no ar desde 08/11 e seguintes]**
- **Ponto = R$ 1.** Fala-se "pontos", nunca "moeda" nem "meio de pagamento". É isso que mantém o produto como **programa de fidelidade**: o cliente não compra pontos com dinheiro, não saca e não transfere.
- **Dois saldos.** O que **junta** (travado) e o que **libera** para gastar.
  - O gatilho é **30**: ao juntar 30, o cliente pode transferir para o saldo liberado.
  - O liberado vale **30 dias**. O que está juntando vale **1 ano (365 dias)**.
  - A sobra de uma transferência conta para o ciclo seguinte (hoje é assim; a decisão ainda consta como aberta).
- **O troco é a % da loja, sem dobro** (a regra antiga do dobro na compra presencial foi desligada em 19/11).
- **Duas formas de a loja premiar:** só troco (ex.: 20%) ou **desconto no caixa + troco** (ex.: 10% + 10%). Passar de 100% é recusado.
- **D1 (08/12):** o troco é só sobre o **valor pago** (compra menos o troco usado).
- **D2 (08/12):** **estorno** do troco quando a compra é devolvida (prazo de 30 dias, motivo obrigatório).
- **D3 (08/12):** **pontos fixos por compra**, com mínimo opcional. Exemplo: +5 pontos, a partir de R$ X.
- **Vencimento automático** do troco (rotina diária às 04:11 de Brasília). **Falta** o aviso de vencimento (7 e 2 dias), que precisa de um canal (push, WhatsApp ou e-mail).
- **Dois motores de dinheiro de propósito:** TypeScript (`src/nucleo/livro.ts`) e SQL (`cash.*`), com os mesmos casos de teste. **Quem manda é o banco.**

**[DECIDIDO, NÃO FEITO]**
- **Troco por produto.** Produto em **Oferta Prime** (desconto de 15% ou mais) devolve aquele % como troco. Depende da lista de itens da compra, que só existe no pedido/PDV do Catálogo.
- Pontos a mais além do desconto, fixos por produto (o "10% mais 5"): ele disse que "ainda não está bem estruturado".

## 4. Participação dos estabelecimentos parceiros
**[FEITO]**
- **Cadastro da loja** (`0028`): quem entra em "Sou loja" faz o pedido ("Quero ser loja Troco Prime"). O administrador aprova ou recusa (com motivo que a loja vê).
- **Vincular lojista** no `/admin`: busca a loja no Catálogo Online ou no QR Único e a vincula, com % de troco e % de desconto no caixa.
  - A busca (`0032`, no ar) acha o nome sem espaço, acento ou maiúscula, olha o endereço (slug) e o apelido, e mostra loja de teste marcada.
  - O **Vincular** (`0033`, no ar em 08/12) faz a loja nascer **parceira ativa do Clube Prime**, e é isso que deixa o balcão ler a carteirinha do cliente.
  - Só o administrador **do Clube** consegue vincular e aprovar. O administrador só da casa recebe uma frase clara e nada fica pela metade.
- **Balcão da loja** (`/balcao`): ler a carteirinha, dar troco, pedir pagamento com troco, estornar, extrato, adicionar crédito por Pix, pedir saque.
- **Painel do administrador** (`/admin`): lojas e saldos, depósito em dois passos, saques, conferência da rede, recargas (com "confirmar na mão") e "vencer agora".
- O que o Presidente descreveu para a loja (08/12): ela entra, **pede para participar de dentro do Catálogo Online**, põe saldo (Pix) e define as regras e os produtos em Oferta Prime.
- Nesta conversa o Presidente estava para vincular a **"Variedades da NET" (loja de teste)** com 9% de troco e 0% de desconto no caixa. **Não sei se a vinculação foi concluída.**

**[PENDENTE / PLANEJADO]**
- "Participar do Troco Prime" como botão **dentro do Catálogo** (pedido já ligado à loja do Catálogo).
- Menu **"Troco Prime"** no painel do Catálogo (comprar crédito, gerenciar produtos que dão troco). Isso é do repositório do Catálogo.
- O botão do `/admin` **"Aprovar só no Troco Prime"** contradiz a regra "a loja precisa ter loja no Catálogo". **Decisão dele pendente** sobre remover.
- O primeiro parceiro real. Em 19/11 e 08/12 havia **zero loja, zero cliente e zero movimento** no banco.

## 5. Integrações
| Sistema | Situação |
|---|---|
| **Clube Prime** | **[FEITO]** O cliente **é** o membro do Clube, sem cadastro novo. A loja precisa ser parceira ativa do Clube para ler a carteirinha. O Troco Prime chama funções fechadas do Clube (`clube.ler_carteirinha`, `clube.emitir_token_de`, `clube.criar_loja_pelo_admin`, `clube.ligar_dono`, `clube.aprovar_parceiro`). O QR da carteirinha é o do próprio Clube (`clubeprime.com.br/validar#<token>`, validade de 90 s). |
| **QR Bio** | **[FEITO]** É uma ponte (`public.qrbio_troco*`) mantida pela conversa do QR Bio, que mostra o saldo ao lado da carteirinha. 🔴 **Contrato congelado:** as 7 funções `*_do_membro`, `cash_lojas_da_rede*` e os códigos de erro (`precisa_ser_do_clube`, `gatilho_nao_alcancado`, `abaixo_do_minimo`, `saldo_insuficiente`, `valor_invalido`, `precisa_entrar`, `cobranca_nao_encontrada`, `cash_passa_da_compra`) **não mudam sem avisar essa conversa**. Desde 08/12 o QR Bio deixou de ser a porta principal do cliente. |
| **BipeChat** | **[DECIDIDO, NÃO FEITO]** O cliente entra pelo app BipeChat (saldo e extrato lá dentro). Pode haver entrada pelo site com leitura de QR Code, "igual ao CRM". O desenho da página (cliente e loja) existe só como protótipo visual (artefato privado), **sem código**. Hoje o BipeChat mostra só o cartão de divulgação, **sem saldo**, e o site manda o cliente para lá mesmo assim (ele autorizou). **Aberto:** como achar o membro (BipeChat entra por telefone, o Clube acha por e-mail), se o QR Bio continua como porta e qual é o "QR Code do site". |
| **Catálogo Online** (`catalogoonline.net.br`) | **[FEITO em parte]** O vínculo por loja existe. A Oferta Prime (desconto ≥ 15%, `DESCONTO_OFERTA_PRIME = 15`) existe no Catálogo, e o Troco Prime ainda não lê isso. Os pedidos e o PDV do Catálogo teriam os itens necessários para o troco por produto. |
| **QR Único** | **[FEITO]** A empresa do QR Único pode ser vinculada. O login dela é separado, e o balcão abre para a conta com o **mesmo e-mail**. |
| **Mapps** (mapa das lojas) | **[PEDIDO FEITO em 22/11]** `cash.lojas_para_o_mapa()` está pronta; **falta** a marca e o filtro do lado do Mapps. |
| **SelinhoFidelidade, PDV Único, Bip Token** | **[NÃO SEI]** Nada nesta conversa. |

## 6. Repositórios, domínios e aplicativos
- **Repositório:** `drrodrigo/cashback`. ⚠️ O nome ainda é o antigo. Renomear para `trocoprime` é feito **só por ele** (Settings → Repository name).
- **Outros repositórios tocados:** `drrodrigo/catologoonline` (origem, só leitura), `drrodrigo/qrbio` (ponte), `drrodrigo/bipechat`, `drrodrigo/clubeprime`.
- **Domínio:** `trocoprime.com.br` (registrado por ele em 19/11 no registro.br) e `www`. DNS apontado por ele em 06/12. O certificado HTTPS foi emitido à mão em 06/12 (`cert_5rFuONIKK78FAG9mtBalm5g9`, válido até 06/03/2027, renovação automática). Também abre `cashback-snowy.vercel.app`.
- **Hospedagem:** projeto Vercel `trocoprime` (só `main` faz deploy). **Banco:** Supabase `ymszgqpgxtprkqxjhtwb`, **compartilhado** com todos os produtos da casa (gaveta `cash`, fechada; fronteira `public.cash_*`).
- **Páginas:**
  - `/inicio`: site de divulgação ("o cashback do BipeChat"). A raiz do domínio novo desvia para cá.
  - `/app`: aplicativo web, com as portas cliente, loja e administração.
  - `/balcao`: balcão da loja.
  - `/admin`: administração.
  - `/beta`: demonstração sem banco, com contas de teste.
- **Aplicativo de celular nativo:** não existe. O Presidente ainda não decidiu se haverá app próprio. Eu levantei a ideia de um app só para ler QR e dar baixa, e ele disse que ainda não sabe.
- **Funções Pix** (Supabase): `troco-recarga` e `troco-pix-webhook` (Mercado Pago, conta da casa).
- **Marca:** ícone redondo (T verde em anel laranja) e logo vetorial em `docs/marca/`. O desenho da letra da logo é **provisório**.
- **Documentos de passagem no repositório:** `CLAUDE.md` (o mais completo), `docs/2026-12-04-passagem-troco-prime.md`, `docs/2026-12-07-o-processo-do-troco-prime.md`, `docs/2026-11-19-passagem-do-cashback-prime.md`, `supabase/APLICADO-NA-PRODUCAO.md` (registro de tudo que subiu no banco).
- **Testes:** 387 de TypeScript e 252 passos de SQL num banco descartável (`bash scripts/banco-de-mentira.sh --testes`).

## 7. Regras financeiras, jurídicas e operacionais
**Financeiras (no código)**
- O crédito da loja é dinheiro dela, depositado por Pix. O banco tem **conferência da rede**, e uma invariante financeira que o `/admin` mostra ("bate" / "NÃO BATE").
- Idempotência por chave em toda operação de dinheiro. Estorno devolve ao crédito da loja, e a loja absorve o que já foi gasto.
- O troco **não** sai do cliente para outra pessoa, e o cliente **não** saca.

**Jurídicas (do que foi dito, sem parecer jurídico nesta conversa)**
- A regra do projeto é falar sempre "pontos". "Moeda" e "meio de pagamento" são evitados para não parecer produto financeiro.
- **Pendente:** busca no **INPI** e consulta a advogado antes de imprimir a marca. "Troco Prime" junto é registrável, e "troco" sozinho é palavra comum.
- **Pendente:** termos para a loja (mensalidade e regras de saque) e eventual enquadramento do saque da loja. **Nada foi analisado por advogado aqui.**
- Rodapé padrão da casa: *"Desenvolvido por Soluções da Web · QR Único Ltda · CNPJ 43.115.644/0001-38"*.

**Operacionais**
- **Regras de banco:** nunca desfazer conserto com `create or replace` fora de ordem. Antes de aplicar, comparar o md5 de cada função com a viva. Migration vai primeiro ao banco descartável, e toda trava nova é falsificada (plantar defeito e ver o teste vermelho). Aplicar em produção só com a palavra dele.
- **Linguagem:** as telas dizem **"troco"**. Só o site de divulgação diz "cashback".
- **Quem cuida:** esta conversa cuida do repositório, da gaveta `cash`, do balcão, dos lojistas e do domínio. A conversa do QR Bio cuida do perfil e da carteirinha.

## 8. Decisões da Presidência
- 19/11: nome **Troco Prime**. Ponto = R$ 1. Troco sem dobro. Duas formas de premiar. O percentual é por loja, não por produto. Recarga mínima de R$ 100, via Pix automático.
- 22/11: a loja faz cadastro e é aprovada pela administração. Ao aprovar, vira parceira do Clube.
- 06/12: domínio apontado. Site no ar.
- 08/12: aprovou as três regras do processo (D1, D2, D3) e mandou pôr no ar. O Troco Prime é o cashback do BipeChat, o cliente entra pelo BipeChat, e a loja precisa ter loja no Catálogo Online. Mandou publicar o site e a busca de loja, e depois a correção do Vincular ("pode corrigir e por no ar").
- 08/12, sobre o Vincular: ele vincula a loja, ela depois pede para participar de dentro do Catálogo, põe saldo, e o produto em Oferta Prime de 15% devolve 15% de troco.
- **Preferências permanentes dele:**
  - Responder em português, sem jargão.
  - Passo a passo numerado quando ele precisa agir.
  - Sem pedir autorização para commit, push, PR e merge.
  - **Pedir antes de:** pôr no ar para usuários, mexer em domínio, servidor ou banco de produção, e qualquer gasto.

## 9. Pendências, ordens de serviço e oportunidades
**Pendências abertas**
1. Concluir e conferir a vinculação da "Variedades da NET" e o teste do balcão.
2. Decidir se remove o botão "Aprovar só no Troco Prime".
3. Construir "Participar do Troco Prime" no Catálogo. Ordem proposta por mim: (2) botão/pedido no Catálogo, (3) menu de saldo e recarga, (5) troco por produto a partir dos pedidos do Catálogo. **Não confirmada por ele.**
4. Página do Troco Prime **dentro do BipeChat** (cliente e loja). Falta definir como o BipeChat acha o membro.
5. Aviso de vencimento do troco (7 e 2 dias) e o canal.
6. Taxa de recarga ou mensalidade.
7. Marca e filtro "Troco Prime" no Mapps.
8. A "+X fixo" aparecer em "Onde ganhar troco" e no Mapps. Isso exige avisar a conversa do QR Bio, por causa do contrato.
9. Renomear o repositório para `trocoprime`. Só ele faz.
10. Busca no INPI e consulta a advogado. Primeiro parceiro real.
11. Possível app nativo. Sem decisão.

**Ordens de serviço:** **OS-260** e **OS-268**: **[NÃO SEI]**, além do que a própria ordem informa (OS-268 suspende desenvolvimento, financeiro, merges, migrations e publicações).

**Oportunidades:** Oferta Prime com troco automático por produto. Pontos diferenciados que a loja dá a mais que a concorrência. Mapa com a marca Troco Prime. Mensalidade da loja. A porta pelo BipeChat dá escala sem app novo. **Qualquer ligação com Bip Token exige decisão explícita da Presidência.**

## 10. Para não duplicar
- **Não recriar:** o motor de pontos, a recarga por Pix, o cadastro e a aprovação de loja, a busca e o vínculo de loja, o estorno, os pontos fixos. Tudo isso existe e está no `CLAUDE.md` e no `APLICADO-NA-PRODUCAO.md`.
- A recarga usa a conta Mercado Pago da casa, a mesma do Catálogo e do Mapps. Qualquer novo sistema financeiro deve reaproveitá-la.
- **Último estado do banco de produção:** 99 funções `cash` e `public.cash_*`, migrations até `0033`.

---

# Parte 2 — Diagnóstico dos dez pontos (medido em 23/12/2026)

**Medido no banco de produção:** 0 lojas (nenhuma ativa), 4 clientes que ativaram, 0 lançamentos de troco, 0 pedidos de loja, **100** funções `cash` e `public.cash_*`. Na conferência de 09/12 eram 99, e a centésima **não foi investigada**: conferir antes de qualquer migration. Os dois últimos commits do `main` eram #39 (Google Analytics no site) e #38 (Vincular).

**Maturidade geral:** motor e telas **prontos**, operação **zero**, jurídico e contábil **não iniciados**.

1. **Repositório e documentação** — maturidade alta no código, zero em uso real. `drrodrigo/cashback` (nome antigo; só o Presidente renomeia), 387 testes de TypeScript, 252 passos de SQL, passagens em `docs/` e `CLAUDE.md`. A ligação ao projeto 13 é organizacional e não existe no repositório.
2. **Funcionalidades** — operacional: conta de troco, balcão, `/admin`, cadastro de loja, vincular lojista, recarga por Pix, estorno, pontos fixos, vencimento automático, site e `/beta`. Pendente: pedir participação de dentro do Catálogo, troco por produto da Oferta Prime, página no BipeChat, aviso de vencimento, marca no mapa.
3. **Modelo de cashback** — implementado: 1 ponto = R$ 1, gatilho 30, liberado por 30 dias, juntando por 1 ano, troco = % da loja sem dobro, só troco ou desconto mais troco. Troco por produto: só decidido.
4. **Lojas parceiras** — fluxo pronto (cadastro, aprovação, vínculo, parceira ativa do Clube), mas nenhuma loja entrou. A "Variedades da NET" não foi vinculada.
5. **Saldos, transações e resgates** — livro-razão com idempotência por chave, dois motores com os mesmos casos (quem manda é o banco), saque da loja a 5%, cliente não saca nem transfere. Nunca teve movimento real: nada foi provado com dinheiro de verdade.
6. **Segurança e conciliação** — existem a gaveta `cash` fechada, portas só para logado, administrador do Clube conferido, conferência da rede e Pix conferido na fonte antes da baixa. **Faltam** limites e alertas antifraude (cliente repetido, lojista dando troco para si) e conciliação contábil externa (extrato do Mercado Pago contra o livro). **Não projetados.**
7. **Integrações** — Clube Prime: feita. QR Bio: ponte feita, contrato congelado. BipeChat: decidido, sem código. PDV: **a confirmar** (o PDV Único não é conhecido; o do Catálogo é onde se veem os itens da compra).
8. **Conversão opcional em Bip Token** — **não existe, nem como proposta, e não está autorizada.** O risco é de produto e jurídico: o Troco Prime se sustenta como programa de fidelidade por não ser dinheiro, moeda nem transferível, e a conversão em token tende a quebrar isso. Exige parecer jurídico antes de qualquer desenho.
9. **Requisitos jurídicos, financeiros e contábeis** — nada validado por profissional. Faltam busca no INPI, termos de uso e da loja, enquadramento do crédito pré-pago e do saque, tratamento contábil do crédito recebido (passivo até o troco ser dado), tributação da taxa e da mensalidade, e LGPD (CPF/CNPJ das lojas).
10. **Modelo comercial e finalização** — hoje: taxa de recarga, saque a 5% (implementado) e talvez mensalidade; o resto são **propostas não aprovadas**. Plano, em ordem: (1) fechar o jurídico; (2) loja-piloto com valor mínimo; (3) pedido de participação e menu dentro do Catálogo; (4) página no BipeChat; (5) troco por produto; (6) antifraude e conciliação; (7) só então Bip Token, se a Presidência quiser.

**Próxima ação (não executada):** o projeto 13 assume, com autorização excepcional da Presidência; o primeiro passo é o parecer jurídico em paralelo ao piloto com uma loja de teste.
