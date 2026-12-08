-- D2 -- O ESTORNO DO TROCO (0030), medido no banco.
--
-- A regra: o cliente devolveu a compra. O sistema tira do cliente O QUE ELE AINDA TEM daquele troco (primeiro do
-- "juntando", depois do "liberado") e devolve ao CRÉDITO DA LOJA; o que ele já gastou, a loja absorve; fica no
-- extrato como "estorno", com o motivo. O motor de TypeScript (`src/nucleo/livro.ts`, `livro.test.ts`) faz a mesma
-- conta com os mesmos casos.
--
-- Roda com: bash scripts/banco-de-mentira.sh --testes

do $$
declare
  r text := E'\n';
  v_falhas int := 0;
  v_ok boolean;
  v_n int;
  v_num numeric;
  v_num2 numeric;
  v_num3 numeric;
  v_txt text;

  u_dono  uuid := '81111111-1111-1111-1111-111111111111';
  u_dono2 uuid := '82222222-2222-2222-2222-222222222222';
  u_fora  uuid := '89999999-9999-9999-9999-999999999999';

  p_a uuid; p_b uuid;
  v_a uuid; v_b uuid;
  c1 uuid; c2 uuid; c3 uuid; c4 uuid; c5 uuid; c6 uuid; c7 uuid; c8 uuid; c9 uuid; c10 uuid;
  l1 uuid; l2 uuid; l3 uuid; l4 uuid; l5 uuid; l6 uuid; l7 uuid; l8 uuid; l8b uuid; l9 uuid; l10 uuid;
  v_dep uuid;
  v_pag uuid;
  v_credito numeric;
  v_dev numeric;
  v_abs numeric;
  v_dev2 numeric;
  v_abs2 numeric;
begin
  -- --- bancada ---------------------------------------------------------------------------------------
  insert into clube.parceiros (nome, dono_id, ativo, cidade, uf) values ('Loja A D2', u_dono, true, 'Lagoa Santa', 'MG')
    returning id into p_a;
  insert into clube.parceiros (nome, dono_id, ativo, cidade, uf) values ('Loja B D2', u_dono2, true, 'Lagoa Santa', 'MG')
    returning id into p_b;
  perform set_config('teste.e_admin', 'on', true);
  v_a := public.cash_admin_ligar_parceiro(p_a, 10);
  v_b := public.cash_admin_ligar_parceiro(p_b, 10);
  perform public.cash_admin_depositar(v_a, 2000);
  perform public.cash_admin_depositar(v_b, 2000);
  perform set_config('teste.e_admin', 'off', true);
  select id into v_dep from cash.lancamentos where tipo = 'deposito' and conta_destino = cash.conta_credito(v_a) limit 1;

  c1  := cash.achar_ou_criar_cliente('31922220001', 'Um');
  c2  := cash.achar_ou_criar_cliente('31922220002', 'Dois');
  c3  := cash.achar_ou_criar_cliente('31922220003', 'Tres');
  c4  := cash.achar_ou_criar_cliente('31922220004', 'Quatro');
  c5  := cash.achar_ou_criar_cliente('31922220005', 'Cinco');
  c6  := cash.achar_ou_criar_cliente('31922220006', 'Seis');
  c7  := cash.achar_ou_criar_cliente('31922220007', 'Sete');
  c8  := cash.achar_ou_criar_cliente('31922220008', 'Oito');
  c9  := cash.achar_ou_criar_cliente('31922220009', 'Nove');
  c10 := cash.achar_ou_criar_cliente('31922220010', 'Dez');

  perform set_config('request.jwt.claim.sub', u_dono::text, true);

  -- 1. O CASO SIMPLES: o troco ainda está todo no "juntando". 20 de troco (compra de 200).
  l1 := cash.dar_cashback(v_a, c1, 200, true, false, 'd2:l1');
  v_credito := cash.saldo(cash.conta_credito(v_a));
  select devolvido, absorvido into v_dev, v_abs from public.cash_balcao_estornar_troco(l1, 'cliente devolveu a compra');
  v_ok := v_dev = 20 and v_abs = 0
          and cash.saldo(cash.conta_acumulo(c1)) = 0
          and cash.saldo(cash.conta_credito(v_a)) = v_credito + 20;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'estorno do troco que ainda esta juntando: volta tudo ao credito da loja (' || coalesce(v_dev::text,'nulo') || ' / ' || coalesce(v_abs::text,'nulo') || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 2. FICA NO EXTRATO como "estorno", com o motivo, e guardado na tabela de estornos.
  select count(*) into v_n from cash.lancamentos
   where tipo = 'estorno' and valor = 20 and conta_destino = cash.conta_credito(v_a)
     and descricao like '%cliente devolveu a compra%';
  select count(*) into v_num from cash.estornos where lancamento_id = l1 and valor_devolvido = 20 and motivo = 'cliente devolveu a compra';
  v_ok := v_n = 1 and v_num = 1;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'o extrato tem o lancamento "estorno" com o motivo, e o estorno ficou registrado (' || v_n || '/' || v_num || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 3. NÃO SE ESTORNA DUAS VEZES.
  begin
    perform public.cash_balcao_estornar_troco(l1, 'de novo');
    v_ok := false;
  exception when others then
    v_ok := sqlerrm like '%troco_ja_estornado%';
  end;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'estornar o mesmo troco de novo e recusado (troco_ja_estornado)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 4. "JUNTANDO" PRIMEIRO, "LIBERADO" DEPOIS: 40 de troco, desceu 30 (sobram 10 juntando e 30 liberados).
  l2 := cash.dar_cashback(v_a, c2, 400, true, false, 'd2:l2');
  perform cash.descer_para_gastar(c2, 30);
  v_credito := cash.saldo(cash.conta_credito(v_a));
  select devolvido, absorvido into v_dev, v_abs from public.cash_balcao_estornar_troco(l2, 'troca de produto');
  v_ok := v_dev = 40 and v_abs = 0
          and cash.saldo(cash.conta_acumulo(c2)) = 0 and cash.saldo(cash.conta_disponivel(c2)) = 0
          and cash.saldo(cash.conta_credito(v_a)) = v_credito + 40;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'tira do juntando (10) e do liberado (30): volta 40 ao credito' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 5. O QUE O CLIENTE JÁ GASTOU, A LOJA ABSORVE. 40 de troco, desceu 30, gastou 25 na loja B: sobram 10 + 5.
  l3 := cash.dar_cashback(v_a, c3, 400, true, false, 'd2:l3');
  perform cash.descer_para_gastar(c3, 30);
  v_pag := cash.pedir_pagamento(v_b, c3, 50, 25);
  perform cash.confirmar_pagamento(v_pag);
  v_credito := cash.saldo(cash.conta_credito(v_a));
  v_num := cash.saldo(cash.conta_recebido(v_b));
  select devolvido, absorvido into v_dev, v_abs from public.cash_balcao_estornar_troco(l3, 'defeito no produto');
  v_ok := v_dev = 15 and v_abs = 25
          and cash.saldo(cash.conta_acumulo(c3)) = 0 and cash.saldo(cash.conta_disponivel(c3)) = 0
          and cash.saldo(cash.conta_credito(v_a)) = v_credito + 15;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'o que o cliente ainda tinha (15) volta; o que ele gastou (25) a loja absorve (' || coalesce(v_dev::text,'nulo') || ' / ' || coalesce(v_abs::text,'nulo') || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 6. A OUTRA LOJA NÃO É COBRADA: o que o cliente gastou lá continua lá (o troco que virou recebido não se desfaz).
  v_ok := cash.saldo(cash.conta_recebido(v_b)) = v_num;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'o troco que o cliente gastou na outra loja continua la (recebido de ' || v_num || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 7. GASTOU TUDO: não há o que tirar. Fica registrado (e a loja absorve os 40), mas não nasce lançamento de zero.
  l4 := cash.dar_cashback(v_a, c4, 400, true, false, 'd2:l4');
  perform cash.descer_para_gastar(c4, 40);
  v_pag := cash.pedir_pagamento(v_b, c4, 80, 40);
  perform cash.confirmar_pagamento(v_pag);
  v_credito := cash.saldo(cash.conta_credito(v_a));
  select count(*) into v_n from cash.lancamentos where tipo = 'estorno';
  select devolvido, absorvido into v_dev, v_abs from public.cash_balcao_estornar_troco(l4, 'devolveu depois de gastar tudo');
  select count(*) into v_num from cash.lancamentos where tipo = 'estorno';
  select count(*) into v_num2 from cash.estornos where lancamento_id = l4 and valor_devolvido = 0 and valor_absorvido = 40 and estorno_lancamento_id is null;
  v_ok := v_dev = 0 and v_abs = 40 and v_num = v_n and v_num2 = 1 and cash.saldo(cash.conta_credito(v_a)) = v_credito;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'cliente que gastou tudo: nada volta, a loja absorve 40, sem lancamento de zero' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 8. SÓ O TROCO DESTA LOJA, e só do tipo troco: a outra loja não estorna o meu, e depósito não é troco.
  l5 := cash.dar_cashback(v_a, c5, 200, true, false, 'd2:l5');
  perform set_config('request.jwt.claim.sub', u_dono2::text, true);
  begin
    perform public.cash_balcao_estornar_troco(l5, 'tentando estornar o troco dos outros');
    v_ok := false;
  exception when others then
    v_ok := sqlerrm like '%troco_nao_encontrado%';
  end;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'a outra loja nao estorna o meu troco (troco_nao_encontrado)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  perform set_config('request.jwt.claim.sub', u_dono::text, true);
  begin
    perform public.cash_balcao_estornar_troco(v_dep, 'estornando um deposito');
    v_ok := false;
  exception when others then
    v_ok := sqlerrm like '%troco_nao_encontrado%';
  end;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'deposito nao e troco: nao se estorna por aqui (troco_nao_encontrado)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 9. O PRAZO é de 30 dias: com 31 dias a loja é mandada à administração; com 29 ainda dá.
  update cash.lancamentos set em = clock_timestamp() - interval '31 days' where id = l5;
  begin
    perform public.cash_balcao_estornar_troco(l5, 'fora do prazo');
    v_ok := false;
  exception when others then
    v_ok := sqlerrm like '%estorno_fora_do_prazo%';
  end;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'troco de 31 dias atras: fora do prazo (estorno_fora_do_prazo)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  update cash.lancamentos set em = clock_timestamp() - interval '29 days' where id = l5;
  select devolvido into v_dev from public.cash_balcao_estornar_troco(l5, 'ainda dentro do prazo');
  v_ok := v_dev = 20;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'troco de 29 dias atras ainda se estorna (' || coalesce(v_dev::text,'nulo') || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 10. O MOTIVO É OBRIGATÓRIO, e a recusa não mexe em nada.
  l6 := cash.dar_cashback(v_a, c6, 200, true, false, 'd2:l6');
  v_credito := cash.saldo(cash.conta_credito(v_a));
  begin
    perform public.cash_balcao_estornar_troco(l6, '  ');
    v_ok := false;
  exception when others then
    v_ok := sqlerrm like '%motivo_invalido%';
  end;
  select count(*) into v_n from cash.estornos where lancamento_id = l6;
  v_ok := v_ok and v_n = 0 and cash.saldo(cash.conta_credito(v_a)) = v_credito and cash.saldo(cash.conta_acumulo(c6)) = 20;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'sem motivo nao estorna e nao mexe em nada (motivo_invalido)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 11. O TROCO RESTRITO (vale só na loja) é tirado do restrito.
  l7 := cash.dar_cashback(v_a, c7, 400, true, true, 'd2:l7');
  select devolvido, absorvido into v_dev, v_abs from public.cash_balcao_estornar_troco(l7, 'devolucao do troco restrito');
  v_ok := v_dev = 40 and v_abs = 0 and cash.saldo(cash.conta_restrita(c7, v_a)) = 0;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'troco restrito: sai do restrito e volta ao credito (' || coalesce(v_dev::text,'nulo') || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 12. SÓ O TROCO DA LOJA QUE EMITIU: o cliente tem 20 da A e 10 da B no juntando; estornar o da A deixa o da B.
  l8 := cash.dar_cashback(v_a, c8, 200, true, false, 'd2:l8');
  perform cash.dar_cashback(v_b, c8, 100, true, false, 'd2:l8b');
  select devolvido into v_dev from public.cash_balcao_estornar_troco(l8, 'devolveu so a compra da A');
  select coalesce(sum(valor), 0) into v_num from cash.lotes where conta = cash.conta_acumulo(c8) and emissor = v_b::text;
  v_ok := v_dev = 20 and v_num = 10 and cash.saldo(cash.conta_acumulo(c8)) = 10;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'o troco de outra loja no mesmo juntando nao e tocado (sobram ' || v_num || ' da B)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 13. DOS LOTES MAIS NOVOS PARA OS MAIS VELHOS: duas compras na A (30 e depois 20); estornar a de 20 não
  --     mexe no lote de 30.
  l9 := cash.dar_cashback(v_a, c9, 300, true, false, 'd2:l9a');
  l10 := cash.dar_cashback(v_a, c9, 200, true, false, 'd2:l9b');
  select devolvido into v_dev from public.cash_balcao_estornar_troco(l10, 'devolveu a segunda compra');
  select count(*) into v_n from cash.lotes where conta = cash.conta_acumulo(c9) and valor = 30;
  v_ok := v_dev = 20 and v_n = 1 and cash.saldo(cash.conta_acumulo(c9)) = 30;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'estornar a compra mais nova deixa o lote da compra mais velha inteiro (' || v_n || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 14. LOTE VENCIDO NÃO É "O QUE ELE AINDA TEM": o vencimento já o mandou para o fundo.
  l1 := cash.dar_cashback(v_a, c10, 200, true, false, 'd2:l10');
  update cash.lotes set vence_em = current_date - 1 where conta = cash.conta_acumulo(c10);
  select devolvido, absorvido into v_dev, v_abs from public.cash_balcao_estornar_troco(l1, 'troco ja vencido');
  v_ok := v_dev = 0 and v_abs = 20;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'o troco que ja venceu nao e tirado do cliente (' || coalesce(v_dev::text,'nulo') || ' / ' || coalesce(v_abs::text,'nulo') || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 15. O TOQUE DUPLO: a mesma chave devolve o mesmo resultado e o crédito da loja sobe uma vez só.
  l1 := cash.dar_cashback(v_a, c1, 200, true, false, 'd2:l1b');
  v_credito := cash.saldo(cash.conta_credito(v_a));
  select devolvido, absorvido into v_dev, v_abs from public.cash_balcao_estornar_troco(l1, 'toque duplo', 'estorno:chave-1');
  select devolvido, absorvido into v_dev2, v_abs2 from public.cash_balcao_estornar_troco(l1, 'toque duplo', 'estorno:chave-1');
  select count(*) into v_n from cash.lancamentos where chave = 'estorno:chave-1';
  v_ok := v_dev = 20 and v_dev2 = 20 and v_abs2 = 0 and v_n = 1 and cash.saldo(cash.conta_credito(v_a)) = v_credito + 20;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'a mesma chave nao estorna duas vezes (' || v_n || ' lancamento)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- ...e a chave de OUTRA loja não devolve o resultado alheio: ela é recusada como qualquer troco que não é dela.
  perform set_config('request.jwt.claim.sub', u_dono2::text, true);
  begin
    perform * from public.cash_balcao_estornar_troco(l1, 'espiando', 'estorno:chave-1');
    v_ok := false;
  exception when others then
    v_ok := sqlerrm like '%troco_nao_encontrado%';
  end;
  perform set_config('request.jwt.claim.sub', u_dono::text, true);
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'a chave de outra loja nao devolve o resultado do estorno alheio (troco_nao_encontrado)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 16. A LISTA da loja: o que ela deu nos últimos 30 dias, com o resultado de quem já foi estornado.
  l1 := cash.dar_cashback(v_a, c1, 100, true, false, 'd2:lista');
  select count(*) into v_n from public.cash_balcao_trocos_estornaveis() where pode_estornar and lancamento_id = l1;
  select count(*) into v_num from public.cash_balcao_trocos_estornaveis()
   where not pode_estornar and lancamento_id = l3 and valor_devolvido = 15 and valor_absorvido = 25 and motivo = 'defeito no produto';
  -- (e o de 40 dias atrás, que já passou do prazo, nem aparece)
  l8b := cash.dar_cashback(v_a, c1, 100, true, false, 'd2:velho');
  update cash.lancamentos set em = clock_timestamp() - interval '40 days' where id = l8b;
  select count(*) into v_num2 from public.cash_balcao_trocos_estornaveis() where lancamento_id = l8b;
  v_ok := v_n = 1 and v_num = 1 and v_num2 = 0;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'a lista mostra o troco novo como estornavel e o antigo com o resultado; o de 40 dias nem aparece (' || v_n || '/' || v_num || '/' || v_num2 || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 17. A lista é só da loja de quem pergunta, e quem não é lojista não estorna.
  perform set_config('request.jwt.claim.sub', u_dono2::text, true);
  select count(*) into v_n from public.cash_balcao_trocos_estornaveis() where lancamento_id = l1;
  perform set_config('request.jwt.claim.sub', u_fora::text, true);
  begin
    perform public.cash_balcao_estornar_troco(l1, 'quem nao e lojista');
    v_ok := false;
  exception when others then
    v_ok := v_n = 0 and sqlerrm like '%nao_e_lojista%';
  end;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'a lista e da loja de quem pergunta, e quem nao e lojista nao estorna (nao_e_lojista)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 18. A conta da rede continua fechando, e nenhum saldo ficou negativo.
  begin
    perform cash.conferir_invariante();
    v_ok := cash.cash_existente() = cash.custodia();
  exception when others then
    v_ok := false;
  end;
  select count(*) into v_n from cash.lotes where valor <= 0;
  v_ok := v_ok and v_n = 0;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'a conta da rede continua fechando e nenhum lote ficou zerado ou negativo' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 19. As portas novas: fechadas para anon, abertas para o logado.
  select count(*) into v_n
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('cash_balcao_trocos_estornaveis', 'cash_balcao_estornar_troco')
     and has_function_privilege('anon', p.oid, 'execute');
  select count(*) into v_num from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('cash_balcao_trocos_estornaveis', 'cash_balcao_estornar_troco')
     and has_function_privilege('authenticated', p.oid, 'execute');
  v_ok := v_n = 0 and v_num = 2;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'as duas portas novas: fechadas para anon (' || v_n || ' abertas) e abertas para o logado (' || v_num || ' de 2)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  r := r || E'\n' || case when v_falhas = 0 then 'tudo certo' else v_falhas || ' FALHOU' end;
  raise exception 'RESULTADO >>> %', r;
end $$;

-- FALSIFICAÇÃO (feita em 08/12, uma por vez, devolvendo o defeito à função e rodando este arquivo; cada um deixou
-- vermelho o que está ao lado, e o original voltou verde, 22 verificações em 19 passos; os números são os dos
-- comentários "-- N." acima):
--   * lotes do mais velho para o mais novo (em vez do mais novo primeiro)              -> passo 13
--   * sem o filtro do emissor (tira também o troco de outra loja no mesmo juntando)    -> passo 12
--   * pega lote já vencido (o cliente "ainda tinha" o que o vencimento já levou)       -> passo 14
--   * sem a trava `troco_ja_estornado` (estorna duas vezes)                            -> passo 3
--   * sem o motivo obrigatório                                                         -> passo 10
--   * restrito tratado como juntando (tira do pote errado)                             -> passo 11
--   * não chega ao "liberado" (só tira do juntando)                                    -> passos 4, 5 e 16
--   * a lista sem a janela de 30 dias (o troco de 40 dias aparece)                     -> passo 16
--   * sem `conta_origem = crédito da loja` (qualquer loja, ou um depósito, estorna)    -> o teste morre no passo 9 (vermelho)
--   * sem a conferência do prazo (31 dias passa)                                       -> o teste morre no passo 9 (vermelho)
--   * lançamento de zero quando o cliente gastou tudo                                  -> o teste morre no passo 7 (vermelho)
--   * sem o `ja_feito` (o toque duplo estorna de novo)                                 -> o teste morre no passo 15 (vermelho)
--   * a chave de OUTRA loja devolvendo o resultado do estorno alheio (sem `loja_id`)    -> passo 15, segunda verificação
-- Os quatro "morre" falham de verdade e no passo certo (o banco recusa, mais adiante, uma operação que o teste
-- dava como certa), só não chegam a imprimir a linha [FALHOU]. O `for update` (o toque simultâneo) NÃO é medido aqui: uma
-- sessão só não corre contra si mesma; a repetição em sequência é medida (passo 15).
