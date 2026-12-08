-- D3 -- PONTOS FIXOS POR COMPRA (0031), medido no banco.
--
-- A regra: além do percentual, a loja pode dar um troco FIXO em cada compra ("10% + 5 pontos"), com um valor mínimo de
-- compra opcional. O fixo entra no MESMO lançamento do troco (por isso o estorno da D2 já o cobre), sai do crédito da
-- loja e é do banco: o balcão só mostra a prévia. O motor de TypeScript (`src/nucleo/livro.ts`) faz a mesma conta; os
-- casos aqui são os mesmos de `src/nucleo/livro.test.ts`.
--
-- 🔴 Cada trava é FALSIFICADA (rodapé deste arquivo): tira-se a regra, o passo fica vermelho, e só então ela volta.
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
  v_txt text;

  u_dono  uuid := '91111111-1111-1111-1111-111111111111';
  u_dono2 uuid := '92222222-2222-2222-2222-222222222222';

  p_a uuid; p_b uuid;
  v_a uuid; v_b uuid;
  c1 uuid; c2 uuid; c3 uuid; c4 uuid; c5 uuid; c6 uuid; c7 uuid; c8 uuid; c9 uuid;
  l1 uuid; l2 uuid; l3 uuid; l4 uuid; l5 uuid; l6 uuid;
  v_pag3 uuid; v_pag4 uuid;
  v_credito numeric;
  v_dev numeric;
  v_abs numeric;
begin
  -- --- bancada, como superusuário -----------------------------------------------------------------------
  insert into clube.parceiros (nome, dono_id, ativo, cidade, uf) values ('Loja A D3', u_dono, true, 'Lagoa Santa', 'MG')
    returning id into p_a;
  insert into clube.parceiros (nome, dono_id, ativo, cidade, uf) values ('Loja B D3', u_dono2, true, 'Lagoa Santa', 'MG')
    returning id into p_b;
  perform set_config('teste.e_admin', 'on', true);
  v_a := public.cash_admin_ligar_parceiro(p_a, 10);
  v_b := public.cash_admin_ligar_parceiro(p_b, 10);
  perform public.cash_admin_depositar(v_a, 2000);
  perform public.cash_admin_depositar(v_b, 22);
  perform set_config('teste.e_admin', 'off', true);

  c1 := cash.achar_ou_criar_cliente('31933330001', 'Um');
  c2 := cash.achar_ou_criar_cliente('31933330002', 'Dois');
  c3 := cash.achar_ou_criar_cliente('31933330003', 'Tres');
  c4 := cash.achar_ou_criar_cliente('31933330004', 'Quatro');
  c5 := cash.achar_ou_criar_cliente('31933330005', 'Cinco');
  c6 := cash.achar_ou_criar_cliente('31933330006', 'Seis');
  c7 := cash.achar_ou_criar_cliente('31933330007', 'Sete');
  c8 := cash.achar_ou_criar_cliente('31933330008', 'Oito');
  c9 := cash.achar_ou_criar_cliente('31933330009', 'Nove');
  -- Os clientes da D1 já chegam com 40 de troco restrito da loja A (a semente, ANTES de a loja ter fixo).
  perform cash.dar_cashback(v_a, c3, 400, true, true, 'semente:c3');
  perform cash.dar_cashback(v_a, c4, 400, true, true, 'semente:c4');

  perform set_config('request.jwt.claim.sub', u_dono::text, true);

  -- 1. SEM FIXO NADA MUDA: a loja de antes (fixo 0, mínimo 0) rende só o percentual, e a descrição não fala em fixos.
  l1 := cash.dar_cashback(v_a, c1, 200, true, false, 'd3:l1');
  select valor, descricao into v_num, v_txt from cash.lancamentos where id = l1;
  select troco_fixo into v_num2 from public.cash_minha_loja();
  v_ok := v_num = 20 and v_txt not like '%fixos%' and v_num2 = 0;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'sem fixo, a compra de 200 a 10% rende 20 e o balcao mostra fixo 0 (' || coalesce(v_num::text, 'nulo') || ' / ' || coalesce(v_num2::text, 'nulo') || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 2. O ADMINISTRADOR MUDA AS QUATRO REGRAS: fixo 5, sem mínimo. O balcão e a lista do administrador mostram.
  perform set_config('teste.e_admin', 'on', true);
  perform public.cash_admin_regras_da_loja_com_fixo(v_a, 10, 0, 5, 0);
  select troco_fixo into v_num from public.cash_admin_lojas() where loja_id = v_a;
  select compra_minima_do_troco into v_num2 from public.cash_admin_lojas() where loja_id = v_a;
  perform set_config('teste.e_admin', 'off', true);
  select count(*) into v_n from public.cash_minha_loja() where troco_fixo = 5 and compra_minima_do_troco = 0 and cashback_percentual = 10;
  v_ok := v_num = 5 and v_num2 = 0 and v_n = 1;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'o administrador poe fixo 5 sem minimo e as duas listas devolvem (' || coalesce(v_num::text, 'nulo') || ' / ' || coalesce(v_num2::text, 'nulo') || ' / ' || coalesce(v_n::text, 'nulo') || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 3. O FIXO ENTRA NO MESMO LANÇAMENTO: compra de 200 = 20 + 5 = 25, uma linha só, tirada do crédito da loja.
  v_credito := cash.saldo(cash.conta_credito(v_a));
  l2 := cash.dar_cashback(v_a, c2, 200, true, false, 'd3:l2');
  select valor, descricao into v_num, v_txt from cash.lancamentos where id = l2;
  select count(*) into v_n from cash.lancamentos where conta_destino = cash.conta_acumulo(c2) and tipo = 'cashback';
  v_ok := v_num = 25 and v_txt like '%fixos%' and v_n = 1
          and cash.saldo(cash.conta_credito(v_a)) = v_credito - 25 and cash.saldo(cash.conta_acumulo(c2)) = 25;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'a compra de 200 rende 20 + 5 fixos = 25 num lancamento so, tirado do credito da loja (' || coalesce(v_num::text, 'nulo') || ' / ' || coalesce(v_n::text, 'nulo') || ' lancamento)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 4. SEM MÍNIMO, ATÉ A COMPRA PEQUENA GANHA O FIXO: 10% de 6 = 0,60 + 5 = 5,60.
  l3 := cash.dar_cashback(v_a, c5, 6, true, false, 'd3:l3');
  select valor into v_num from cash.lancamentos where id = l3;
  v_ok := v_num = 5.6;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'sem minimo, a compra de 6 rende 0,60 + 5 = 5,60 (' || coalesce(v_num::text, 'nulo') || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 4b. O TROCO NUNCA PASSA DA COMPRA: fixo 5 sem mínimo numa compra de 3 dá 3 (0,30 + 2,70), e não um erro cru de banco.
  l1 := cash.dar_cashback(v_a, c1, 3, true, false, 'd3:pequena');
  select valor, descricao into v_num, v_txt from cash.lancamentos where id = l1;
  v_ok := v_num = 3 and v_txt like '%(2.70 fixos da loja)%';
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'o troco inteiro nao passa da compra: fixo 5 numa compra de 3 dá 3 (' || coalesce(v_num::text, 'nulo') || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 5. COM MÍNIMO DE 50: abaixo dele só o percentual; EXATAMENTE nele, o fixo entra.
  perform set_config('teste.e_admin', 'on', true);
  perform public.cash_admin_regras_da_loja_com_fixo(v_a, 10, 0, 5, 50);
  perform set_config('teste.e_admin', 'off', true);
  l1 := cash.dar_cashback(v_a, c6, 40, true, false, 'd3:min40');
  select valor into v_num from cash.lancamentos where id = l1;
  l1 := cash.dar_cashback(v_a, c7, 49.99, true, false, 'd3:min4999');
  select valor into v_num2 from cash.lancamentos where id = l1;
  v_ok := v_num = 4 and v_num2 = 5;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'minimo 50: compra de 40 rende so 4 e a de 49,99 so 5,00 (' || coalesce(v_num::text, 'nulo') || ' / ' || coalesce(v_num2::text, 'nulo') || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  l1 := cash.dar_cashback(v_a, c8, 50, true, false, 'd3:min50');
  select valor into v_num from cash.lancamentos where id = l1;
  v_ok := v_num = 10;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'minimo 50: a compra de EXATAMENTE 50 ganha o fixo (5 + 5 = ' || coalesce(v_num::text, 'nulo') || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 6. 🔴 O CONFLITO COM A D1: o mínimo olha o valor PAGO (a base do troco). Mínimo 60:
  --    compra de 100 com 30 de troco = pago 70 (passa: 7 + 5 = 12); compra de 80 com 30 = pago 50 (não passa: só 5).
  perform set_config('teste.e_admin', 'on', true);
  perform public.cash_admin_regras_da_loja_com_fixo(v_a, 10, 0, 5, 60);
  perform set_config('teste.e_admin', 'off', true);
  v_pag3 := public.cash_balcao_pedir_pagamento(c3, 100, 30);
  perform cash.confirmar_pagamento(v_pag3);
  l4 := public.cash_balcao_dar_troco_da_cobranca(v_pag3);
  v_pag4 := public.cash_balcao_pedir_pagamento(c4, 80, 30);
  perform cash.confirmar_pagamento(v_pag4);
  l5 := public.cash_balcao_dar_troco_da_cobranca(v_pag4);
  select valor into v_num from cash.lancamentos where id = l4;
  select valor into v_num2 from cash.lancamentos where id = l5;
  v_ok := v_num = 12 and v_num2 = 5;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'o minimo olha o valor PAGO: pago 70 rende 7 + 5 = 12 e pago 50 rende so 5 (' || coalesce(v_num::text, 'nulo') || ' / ' || coalesce(v_num2::text, 'nulo') || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 7. O ESTORNO DA D2 COBRE O FIXO: o troco de 25 (percentual + fixo) volta inteiro ao crédito da loja.
  v_credito := cash.saldo(cash.conta_credito(v_a));
  select devolvido, absorvido into v_dev, v_abs from public.cash_balcao_estornar_troco(l2, 'devolveu a compra');
  v_ok := v_dev = 25 and v_abs = 0 and cash.saldo(cash.conta_credito(v_a)) = v_credito + 25;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'estornar o troco de 25 devolve os 25 (percentual + fixo) ao credito da loja (' || coalesce(v_dev::text, 'nulo') || ' / ' || coalesce(v_abs::text, 'nulo') || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 8. 🔴 O FIXO TAMBÉM PRECISA DE CRÉDITO: a loja B tem 22; compra de 200 pede 20 + 5 = 25 e é recusada, sem mexer em nada.
  perform set_config('teste.e_admin', 'on', true);
  perform public.cash_admin_regras_da_loja_com_fixo(v_b, 10, 0, 5, 0);
  perform set_config('teste.e_admin', 'off', true);
  perform set_config('request.jwt.claim.sub', u_dono2::text, true);
  begin
    perform public.cash_balcao_dar_cashback(c9, 200);
    v_ok := false;
  exception when others then
    v_ok := sqlerrm like '%saldo_insuficiente%';
  end;
  v_ok := v_ok and cash.saldo(cash.conta_credito(v_b)) = 22 and cash.saldo(cash.conta_acumulo(c9)) = 0;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'sem credito para o percentual + o fixo (25 > 22): recusa e nada mexe (saldo_insuficiente)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;
  l6 := public.cash_balcao_dar_cashback(c9, 100);
  select valor into v_num from cash.lancamentos where id = l6;
  v_ok := v_num = 15 and cash.saldo(cash.conta_credito(v_b)) = 7;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'e a compra de 100 (10 + 5 = 15) cabe nos 22 e deixa 7 (' || coalesce(v_num::text, 'nulo') || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;
  perform set_config('request.jwt.claim.sub', u_dono::text, true);

  -- 9. AS RECUSAS DO ADMINISTRADOR, cada uma com o seu código, e a loja A continua com 5 e mínimo 60.
  perform set_config('teste.e_admin', 'off', true);
  begin
    perform public.cash_admin_regras_da_loja_com_fixo(v_a, 10, 0, 7, 0);
    v_ok := false;
  exception when others then
    v_ok := sqlerrm like '%so_admin%';
  end;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'quem nao e administrador nao muda o fixo (so_admin)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  perform set_config('teste.e_admin', 'on', true);
  v_ok := true;
  begin perform public.cash_admin_regras_da_loja_com_fixo(v_a, 10, 0, -1, 0); v_ok := false;
  exception when others then v_ok := v_ok and sqlerrm like '%troco_fixo_invalido%'; end;
  begin perform public.cash_admin_regras_da_loja_com_fixo(v_a, 10, 0, 1001, 0); v_ok := false;
  exception when others then v_ok := v_ok and sqlerrm like '%troco_fixo_invalido%'; end;
  begin perform public.cash_admin_regras_da_loja_com_fixo(v_a, 10, 0, null, 0); v_ok := false;
  exception when others then v_ok := v_ok and sqlerrm like '%troco_fixo_invalido%'; end;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'fixo negativo, acima de 1.000 ou vazio e recusado (troco_fixo_invalido)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  v_ok := true;
  begin perform public.cash_admin_regras_da_loja_com_fixo(v_a, 10, 0, 5, -1); v_ok := false;
  exception when others then v_ok := v_ok and sqlerrm like '%compra_minima_invalida%'; end;
  begin perform public.cash_admin_regras_da_loja_com_fixo(v_a, 10, 0, 5, 100001); v_ok := false;
  exception when others then v_ok := v_ok and sqlerrm like '%compra_minima_invalida%'; end;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'minimo negativo ou acima de 100.000 e recusado (compra_minima_invalida)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  begin
    perform public.cash_admin_regras_da_loja_com_fixo(v_a, 10, 0, 10, 5);
    v_ok := false;
  exception when others then
    v_ok := sqlerrm like '%troco_fixo_passa_do_minimo%';
  end;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'fixo 10 com minimo 5 (a loja pagaria mais que a compra) e recusado (troco_fixo_passa_do_minimo)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  v_ok := true;
  begin perform public.cash_admin_regras_da_loja_com_fixo(v_a, 0, 0, 5, 0); v_ok := false;
  exception when others then v_ok := v_ok and sqlerrm like '%percentual_invalido%'; end;
  begin perform public.cash_admin_regras_da_loja_com_fixo(v_a, 60, 50, 5, 0); v_ok := false;
  exception when others then v_ok := v_ok and sqlerrm like '%regras_passam_de_100%'; end;
  begin perform public.cash_admin_regras_da_loja_com_fixo(gen_random_uuid(), 10, 0, 5, 0); v_ok := false;
  exception when others then v_ok := v_ok and sqlerrm like '%loja_nao_encontrada%'; end;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'as regras de antes continuam valendo (percentual_invalido, regras_passam_de_100, loja_nao_encontrada)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  select count(*) into v_n from cash.lojas where id = v_a and troco_fixo = 5 and compra_minima_do_troco = 60;
  v_ok := v_n = 1;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'depois de tantas recusas a loja A continua com fixo 5 e minimo 60 (' || coalesce(v_n::text, 'nulo') || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 10. SEM FIXO, O MÍNIMO NÃO QUER DIZER NADA: fixo 0 com mínimo 80 guarda os dois em zero.
  perform public.cash_admin_regras_da_loja_com_fixo(v_a, 10, 0, 0, 80);
  select count(*) into v_n from cash.lojas where id = v_a and troco_fixo = 0 and compra_minima_do_troco = 0;
  v_ok := v_n = 1;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'fixo 0 zera o minimo guardado (nao sobra regra escondida) (' || coalesce(v_n::text, 'nulo') || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 11. A PORTA ANTIGA (três parâmetros, 0023) NÃO MEXE NO FIXO.
  perform public.cash_admin_regras_da_loja_com_fixo(v_a, 10, 0, 5, 30);
  perform public.cash_admin_regras_da_loja(v_a, 12, 3);
  select count(*) into v_n from cash.lojas
   where id = v_a and troco_fixo = 5 and compra_minima_do_troco = 30 and cashback_percentual = 12 and desconto_no_caixa = 3;
  v_ok := v_n = 1;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'a porta de tres parametros muda so os percentuais e deixa o fixo e o minimo (' || coalesce(v_n::text, 'nulo') || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;
  perform set_config('teste.e_admin', 'off', true);

  -- 12. A TRAVA DA TABELA (a última defesa, para quem escreve direto): fixo maior que o mínimo e fixo fora da faixa.
  v_ok := true;
  begin update cash.lojas set troco_fixo = 10, compra_minima_do_troco = 5 where id = v_a; v_ok := false;
  exception when check_violation then null; end;
  begin update cash.lojas set troco_fixo = 1001, compra_minima_do_troco = 0 where id = v_a; v_ok := false;
  exception when check_violation then null; end;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'a tabela recusa fixo maior que o minimo e fixo acima de 1.000' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 13. O TEXTO DO EXTRATO É HONESTO: "(dobro)" só quando o multiplicador presencial é maior que 1.
  select descricao into v_txt from cash.lancamentos where chave = 'd3:l1';
  v_ok := v_txt like '%na loja rendeu%' and v_txt not like '%dobro%';
  update cash.parametros set multiplicador_presencial = 2 where id;
  l1 := cash.dar_cashback(v_a, c1, 100, true, false, 'd3:dobro');
  select descricao into v_txt from cash.lancamentos where id = l1;
  v_ok := v_ok and v_txt like '%(dobro)%';
  update cash.parametros set multiplicador_presencial = 1 where id;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'o extrato so diz "(dobro)" quando o multiplicador e maior que 1' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 14. A conta da rede fecha, e nenhum lote ficou zerado.
  perform cash.conferir_invariante();
  select count(*) into v_n from cash.lotes where valor <= 0;
  v_ok := v_n = 0;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'a conta da rede continua fechando e nenhum lote ficou zerado' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 15. As portas: a nova e as duas refeitas, fechadas para anon e abertas para o logado.
  select count(*) into v_n
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('cash_admin_regras_da_loja_com_fixo', 'cash_minha_loja', 'cash_admin_lojas')
     and has_function_privilege('anon', p.oid, 'execute');
  select count(*) into v_num from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('cash_admin_regras_da_loja_com_fixo', 'cash_minha_loja', 'cash_admin_lojas')
     and has_function_privilege('authenticated', p.oid, 'execute');
  v_ok := v_n = 0 and v_num = 3;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'as tres portas: fechadas para anon (' || coalesce(v_n::text, 'nulo') || ' abertas) e abertas para o logado (' || coalesce(v_num::text, 'nulo') || ' de 3)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  r := r || E'\n' || case when v_falhas = 0 then 'tudo certo' else v_falhas || ' FALHOU' end;
  raise exception 'RESULTADO >>> %', r;
end $$;

-- FALSIFICAÇÃO (feita em 08/12, uma por vez, devolvendo o defeito à migration e rodando este arquivo; cada um deixou
-- vermelho o que está ao lado, e o original voltou verde, 23 verificações em 15 passos; os números são os dos
-- comentários "-- N." acima):
--   * o fixo ignora o mínimo                                                           -> passos 5 e 6
--   * o mínimo é "maior que" em vez de "maior ou igual" (a compra EXATA no mínimo perde) -> passo 5
--   * o fixo não entra no lançamento                                                   -> o teste morre no passo 8 (vermelho)
--   * o mínimo olha a compra inteira em vez do valor pago (conflito com a D1)          -> passos 5 e 6
--   * sem a recusa `troco_fixo_invalido`                                               -> passo 9
--   * sem a recusa `compra_minima_invalida`                                            -> passo 9
--   * sem a recusa `troco_fixo_passa_do_minimo`                                        -> passo 9
--   * quem não é administrador muda as regras (sem `e_admin`)                          -> passo 9
--   * fixo 0 não zera o mínimo guardado                                                -> passo 10
--   * sem a trava da tabela "o fixo cabe no mínimo"                                    -> passo 12
--   * sem a trava da tabela da faixa (fixo acima de 1.000)                             -> o teste morre no passo 13 (vermelho)
--   * o extrato diz "(dobro)" mesmo com o multiplicador 1                              -> passo 13
--   * a função do administrador guarda o mínimo sempre zero                            -> passos 5, 6 e 11
--   * `cash_minha_loja` ou `cash_admin_lojas` sem o fixo                               -> passos 1 e 2
--   * o fixo passando do que cabe na compra (sem o teto)                               -> o teste morre no passo 4b (vermelho)
-- Os "morre" falham de verdade e no passo certo (o banco recusa, mais adiante, algo que o teste dava como certo), só não
-- chegam a imprimir a linha [FALHOU].
