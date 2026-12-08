-- D1 -- O TROCO É SÓ SOBRE O QUE FOI PAGO (0029), medido no banco.
--
-- A regra: numa compra de 100 em que o cliente usa 30 de troco, o troco novo sai sobre 70, e quem calcula é o
-- BANCO, a partir da cobrança que o cliente confirmou. O vendedor não escolhe o número. O motor de TypeScript
-- (`src/nucleo/livro.ts`, testado em `src/nucleo/livro.test.ts`) faz a mesma conta; os casos aqui são os mesmos.
--
-- 🔴 Cada recusa é FALSIFICADA (cabeçalho de `docs/` e o rodapé deste arquivo): tira-se a trava, o passo fica
-- vermelho, e só então ela volta.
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

  u_dono  uuid := '71111111-1111-1111-1111-111111111111';
  u_dono2 uuid := '72222222-2222-2222-2222-222222222222';
  u_fora  uuid := '79999999-9999-9999-9999-999999999999';

  p_clube1 uuid;
  p_clube2 uuid;
  v_loja uuid;
  v_loja2 uuid;
  v_c1 uuid;  -- o fluxo principal
  v_c2 uuid;  -- o que a loja dispensa
  v_c3 uuid;  -- a compra paga toda em troco
  v_c4 uuid;  -- o que nunca esperou nada
  v_c5 uuid;  -- a cobrança antiga (13 horas)
  v_pag1 uuid;
  v_pag2 uuid;
  v_pag3 uuid;
  v_pag5 uuid;
  v_aberta uuid;
  v_lanc uuid;
  v_lanc2 uuid;
begin
  -- --- bancada, como superusuário -----------------------------------------------------------------------
  insert into clube.parceiros (nome, dono_id, ativo, cidade, uf) values ('Loja D1', u_dono, true, 'Lagoa Santa', 'MG')
    returning id into p_clube1;
  insert into clube.parceiros (nome, dono_id, ativo, cidade, uf) values ('Outra D1', u_dono2, true, 'Lagoa Santa', 'MG')
    returning id into p_clube2;
  perform set_config('teste.e_admin', 'on', true);
  v_loja  := public.cash_admin_ligar_parceiro(p_clube1, 10);
  v_loja2 := public.cash_admin_ligar_parceiro(p_clube2, 10);
  perform public.cash_admin_depositar(v_loja, 1000);
  perform public.cash_admin_depositar(v_loja2, 1000);
  perform set_config('teste.e_admin', 'off', true);

  -- Cinco clientes, cada um com 40 de troco para gastar aqui (compra de 400 a 10%, restrito: já vale nesta loja).
  v_c1 := cash.achar_ou_criar_cliente('31911110001', 'Cliente Um');
  v_c2 := cash.achar_ou_criar_cliente('31911110002', 'Cliente Dois');
  v_c3 := cash.achar_ou_criar_cliente('31911110003', 'Cliente Tres');
  v_c4 := cash.achar_ou_criar_cliente('31911110004', 'Cliente Quatro');
  v_c5 := cash.achar_ou_criar_cliente('31911110005', 'Cliente Cinco');
  perform cash.dar_cashback(v_loja, v_c1, 400, true, true, 'semente:c1');
  perform cash.dar_cashback(v_loja, v_c2, 400, true, true, 'semente:c2');
  perform cash.dar_cashback(v_loja, v_c3, 400, true, true, 'semente:c3');
  perform cash.dar_cashback(v_loja, v_c4, 400, true, true, 'semente:c4');
  perform cash.dar_cashback(v_loja, v_c5, 400, true, true, 'semente:c5');
  -- (restrito: vale só nesta loja e já está pronto para gastar, sem precisar descer)

  perform set_config('request.jwt.claim.sub', u_dono::text, true);

  -- 1. A COMPRA PAGA COM TROCO FICA ESPERANDO O TROCO. Compra de 100, 30 de troco: pago 70.
  v_pag1 := public.cash_balcao_pedir_pagamento(v_c1, 100, 30);
  select count(*) into v_n from public.cash_balcao_confirmadas();
  v_ok := v_n = 0;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'cobranca ainda nao confirmada nao espera troco (' || v_n || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 2. A cobrança ABERTA não dá troco: só a confirmada. (cobranca_nao_encontrada)
  begin
    perform public.cash_balcao_dar_troco_da_cobranca(v_pag1);
    v_ok := false;
  exception when others then
    v_ok := sqlerrm like '%cobranca_nao_encontrada%';
  end;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'cobranca aberta nao da troco (nao encontrada)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- O cliente confirma (a porta do cliente é a de sempre: aqui o motor, como superusuário).
  perform cash.confirmar_pagamento(v_pag1);
  select valor_pago into v_num from public.cash_balcao_confirmadas() where id = v_pag1;
  v_ok := v_num = 70;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'confirmada: o banco calcula o valor pago, 100 - 30 = 70 (' || coalesce(v_num::text, 'nulo') || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 3. 🔴 O NÚMERO DIGITADO É RECUSADO enquanto o troco da compra espera. É o buraco que a D1 fecha: o vendedor
  --    lançava sobre 100, sobre 70 ou sobre 30, e o banco aceitava qualquer um.
  begin
    perform public.cash_balcao_dar_cashback(v_c1, 100);
    v_ok := false;
  exception when others then
    v_ok := sqlerrm like '%troco_da_cobranca_pendente%';
  end;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'valor digitado e recusado com a compra esperando troco (troco_da_cobranca_pendente)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  select count(*) into v_n from cash.lancamentos where tipo = 'cashback' and conta_destino like 'cliente:' || v_c1::text || '%'
     and chave is distinct from 'semente:c1';
  v_ok := v_n = 0;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'e a recusa nao deixou lancamento nenhum (' || v_n || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 4. O TROCO SAI SOBRE O PAGO: 70 a 10% = 7. A compra do lançamento é 70, não 100.
  select cash.saldo(cash.conta_credito(v_loja)) into v_num;
  select cash.saldo(cash.conta_acumulo(v_c1)) into v_num2;
  v_lanc := public.cash_balcao_dar_troco_da_cobranca(v_pag1);
  select valor, valor_compra into v_num, v_num2 from cash.lancamentos where id = v_lanc;
  v_ok := v_num = 7 and v_num2 = 70;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'o troco saiu sobre o pago: 7 de troco numa compra de 70 (' || coalesce(v_num::text,'nulo') || ' sobre '
         || coalesce(v_num2::text,'nulo') || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 5. O toque duplo não vira dois troços: devolve o MESMO lançamento e o saldo não mexe.
  select cash.saldo(cash.conta_credito(v_loja)) into v_num;
  v_lanc2 := public.cash_balcao_dar_troco_da_cobranca(v_pag1);
  select cash.saldo(cash.conta_credito(v_loja)) into v_num2;
  v_ok := v_lanc2 = v_lanc and v_num = v_num2;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'pedir o troco da mesma cobranca de novo devolve o mesmo lancamento, sem dar outra vez' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  select count(*) into v_n from cash.lancamentos where tipo = 'cashback' and valor_compra = 70;
  v_ok := v_n = 1;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'so existe UM lancamento de troco sobre 70 (' || v_n || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 6. A cobrança guarda de onde veio o troco (a D2 acha o troco da compra por aqui).
  select count(*) into v_n from cash.pagamentos_pendentes
   where id = v_pag1 and troco_lancamento_id = v_lanc and troco_resolvido_em is not null;
  v_ok := v_n = 1;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'a cobranca guarda o lancamento do troco e o carimbo (' || v_n || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 7. Resolvida a compra, o valor digitado volta a valer (outra compra, sem troco usado).
  begin
    perform public.cash_balcao_dar_cashback(v_c1, 200);
    v_ok := true;
  exception when others then
    v_ok := false;
  end;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'com o troco da compra resolvido, o valor digitado volta a valer' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 8. DISPENSAR: a loja escolhe não dar troco naquela compra. Fecha a pendência sem mexer em dinheiro.
  v_pag2 := public.cash_balcao_pedir_pagamento(v_c2, 100, 30);
  perform cash.confirmar_pagamento(v_pag2);
  select cash.saldo(cash.conta_credito(v_loja)) into v_num;
  perform public.cash_balcao_dispensar_troco(v_pag2);
  select cash.saldo(cash.conta_credito(v_loja)) into v_num2;
  select count(*) into v_n from public.cash_balcao_confirmadas() where id = v_pag2;
  v_ok := v_num = v_num2 and v_n = 0;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'dispensar fecha a pendencia sem mexer em dinheiro' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  begin
    perform public.cash_balcao_dar_troco_da_cobranca(v_pag2);
    v_ok := false;
  exception when others then
    v_ok := sqlerrm like '%troco_ja_resolvido%';
  end;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'depois de dispensar, nao da mais o troco daquela compra (troco_ja_resolvido)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  begin
    perform public.cash_balcao_dispensar_troco(v_pag2);
    v_ok := false;
  exception when others then
    v_ok := sqlerrm like '%troco_ja_resolvido%';
  end;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'e nao se dispensa duas vezes (troco_ja_resolvido)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 9. A COMPRA PAGA TODA EM TROCO não deixa pendência: não há valor pago para dar troco.
  v_pag3 := public.cash_balcao_pedir_pagamento(v_c3, 40, 40);
  perform cash.confirmar_pagamento(v_pag3);
  select count(*) into v_n from public.cash_balcao_confirmadas() where id = v_pag3;
  v_ok := v_n = 0;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'compra paga toda em troco nao espera troco (' || v_n || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  begin
    perform public.cash_balcao_dar_troco_da_cobranca(v_pag3);
    v_ok := false;
  exception when others then
    v_ok := sqlerrm like '%compra_toda_em_troco%';
  end;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'e dar troco dela e recusado (compra_toda_em_troco)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  begin
    perform public.cash_balcao_dar_cashback(v_c3, 50);
    v_ok := true;
  exception when others then
    v_ok := false;
  end;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'sem pendencia, o cliente da compra toda em troco recebe valor digitado normalmente' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 10. A PENDÊNCIA É DO CLIENTE DELA: outro cliente da mesma loja segue normal.
  v_aberta := public.cash_balcao_pedir_pagamento(v_c5, 100, 20);
  perform cash.confirmar_pagamento(v_aberta);
  begin
    perform public.cash_balcao_dar_cashback(v_c4, 100);
    v_ok := true;
  exception when others then
    v_ok := false;
  end;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'a pendencia de um cliente nao trava o troco de outro cliente' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 11. E é DA LOJA dela: o dono de outra loja não vê nem resolve a cobrança alheia.
  perform set_config('request.jwt.claim.sub', u_dono2::text, true);
  select count(*) into v_n from public.cash_balcao_confirmadas();
  begin
    perform public.cash_balcao_dar_troco_da_cobranca(v_aberta);
    v_ok := false;
  exception when others then
    v_ok := v_n = 0 and sqlerrm like '%cobranca_nao_encontrada%';
  end;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'a cobranca de uma loja nao aparece nem se resolve na outra' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  begin
    perform public.cash_balcao_dar_cashback(v_c5, 100);
    v_ok := true;
  exception when others then
    v_ok := false;
  end;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'a outra loja segue dando troco ao mesmo cliente (a pendencia e da loja que cobrou)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 12. Quem não é lojista não resolve nada.
  perform set_config('request.jwt.claim.sub', u_fora::text, true);
  begin
    perform public.cash_balcao_dar_troco_da_cobranca(v_aberta);
    v_ok := false;
  exception when others then
    v_ok := sqlerrm like '%nao_e_lojista%';
  end;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'quem nao e lojista nao da troco por cobranca (nao_e_lojista)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 13. A PENDÊNCIA VENCE EM 12 HORAS: cobrança confirmada há 13 horas não trava mais o valor digitado, e some
  --     da lista (não fica pendência eterna por esquecimento do vendedor).
  perform set_config('request.jwt.claim.sub', u_dono::text, true);
  update cash.pagamentos_pendentes set confirmado_em = clock_timestamp() - interval '13 hours' where id = v_aberta;
  select count(*) into v_n from public.cash_balcao_confirmadas() where id = v_aberta;
  begin
    perform public.cash_balcao_dar_cashback(v_c5, 100);
    v_ok := v_n = 0;
  exception when others then
    v_ok := false;
  end;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'a pendencia de 13 horas atras ja nao trava nem aparece' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 14. A mesma chave de antes não é recusada: o toque que chega duas vezes passa pela regra de sempre.
  v_aberta := public.cash_balcao_pedir_pagamento(v_c4, 100, 10);
  v_lanc := public.cash_balcao_dar_cashback(v_c4, 100, true, false, 'chave-repetida');
  perform cash.confirmar_pagamento(v_aberta);
  v_lanc2 := public.cash_balcao_dar_cashback(v_c4, 100, true, false, 'chave-repetida');
  v_ok := v_lanc2 = v_lanc;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'a repeticao do mesmo toque (mesma chave) devolve o lancamento de antes' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 15. O dinheiro fecha: nada nasceu nem sumiu.
  begin
    perform cash.conferir_invariante();
    v_ok := cash.cash_existente() = cash.custodia();
  exception when others then
    v_ok := false;
  end;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'a conta da rede continua fechando (cash existente = custodia)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 16. As portas novas: fechadas para o visitante, abertas para o logado.
  select count(*) into v_n
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('cash_balcao_confirmadas', 'cash_balcao_dar_troco_da_cobranca', 'cash_balcao_dispensar_troco')
     and has_function_privilege('anon', p.oid, 'execute');
  select count(*) into v_txt from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('cash_balcao_confirmadas', 'cash_balcao_dar_troco_da_cobranca', 'cash_balcao_dispensar_troco')
     and has_function_privilege('authenticated', p.oid, 'execute');
  v_ok := v_n = 0 and v_txt::int = 3;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'as tres portas novas: fechadas para anon (' || v_n || ' abertas) e abertas para o logado (' || v_txt || ' de 3)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  r := r || E'\n' || case when v_falhas = 0 then 'tudo certo' else v_falhas || ' FALHOU' end;
  raise exception 'RESULTADO >>> %', r;
end $$;

-- FALSIFICAÇÃO (feita em 08/12, uma por vez, devolvendo o defeito à função e rodando este arquivo; cada um deixou
-- vermelho o que está ao lado, e o original voltou verde, 24 passos):
--   * sem a recusa do valor digitado (`troco_da_cobranca_pendente`)                  -> passos 4 e 5
--   * troco sobre a compra inteira (100) em vez do valor pago (70)                    -> passos 6, 8 e 15
--   * sem a marca de resolvido e sem a chave derivada da cobrança (dá o troco 2 vezes) -> passos 7, 8, 9 e 12
--   * sem a conferência da compra paga toda em troco                                  -> passo 15
--   * sem `loja_id` nas duas funções (a loja ao lado vê e resolve a cobrança alheia)   -> passo 18
--   * sem o `interval '12 hours'`                                                     -> passo 21
--   * sem deixar passar a mesma chave na recusa                                       -> o teste morre no passo 22 (vermelho)
-- O `for update` (o toque simultâneo) NÃO é medido aqui: uma sessão só não corre contra si mesma. A repetição
-- em sequência é medida (passos 7 e 8) e o `ja_feito` do motor tem o próprio lock de aviso.
