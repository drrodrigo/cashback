-- ---------------------------------------------------------------------------
-- Troco Prime -- D3: pontos fixos por compra (o "10% + 5 pontos").
--
-- A regra (a recomendação aprovada por ele em 08/12, `docs/2026-12-07-o-processo-do-troco-prime.md`, seção 5): além
-- do percentual, a loja pode dar um troco FIXO em cada compra ("+5 de troco por compra"), com um valor mínimo de compra
-- opcional (para não dar 5 numa compra de 6). Sai do crédito da loja como o resto, e é a terceira forma de premiar da
-- tabela da seção 4. "Por produto" fica para depois (só faz sentido onde existe a lista de produtos).
--
-- COMO: o fixo entra NO MESMO lançamento do troco (uma linha só, "rendeu 15 (5 fixos da loja)"). Assim o estorno da D2
-- (que tira "o troco daquele lançamento") já cobre o fixo, sem regra nova, e o extrato não ganha uma linha a mais.
--   1. duas colunas em `cash.lojas`: `troco_fixo` (0 = sem fixo) e `compra_minima_do_troco` (0 = sem mínimo);
--   2. `cash.dar_cashback` soma o fixo quando a compra (a base do troco: com a D1, o valor PAGO) chega no mínimo;
--   3. `cash_admin_regras_da_loja_com_fixo`: o administrador muda as quatro regras da loja. A porta de três
--      parâmetros (0023) continua como está e NÃO mexe no fixo: função nova, porque parâmetro novo com padrão numa
--      função que já existe vira sobrecarga ambígua;
--   4. `cash_minha_loja` (o balcão) e `cash_admin_lojas` (o administrador) devolvem as duas colunas novas.
--
-- O QUE FICA DE FORA, DE PROPÓSITO: o contrato com o QR Bio (`cash_lojas_da_rede` e `cash_lojas_da_rede_com_regras`)
-- NÃO muda: ele mostra a mesma frase nas duas portas (pedido de lá, 19/11), e mexer nele é avisar a conversa do QR Bio
-- antes. Então a lista "Onde ganhar troco" ainda não mostra o "+X fixo", e `cash.lojas_para_o_mapa()` (o Mapps) também não.
--
-- DECISÕES DESTA MIGRATION QUE NÃO ESTAVAM NA RECOMENDAÇÃO (para ele confirmar; uma linha cada, e dá para mudar):
--   * o fixo vale de 0 a 1.000 por compra, e o mínimo vai até 100.000 (trava contra erro de digitação: 5 virar 500);
--   * com mínimo, o fixo não pode passar do mínimo (a loja pagaria mais que a compra mínima);
--   * o percentual continua obrigatório (maior que zero): a loja de "só pontos fixos" não existe ainda;
--   * o mínimo olha o valor que serve de base para o troco: numa compra paga com troco, o valor PAGO (D1);
--   * o fixo não depende de presencial ou internet, e o multiplicador presencial (hoje 1) não o multiplica;
--   * o troco inteiro (percentual + fixo) nunca passa do valor da compra: numa compra menor que o fixo, a loja dá a compra toda.
--
-- Aplicada na produção como `cash_0031_pontos_fixos_por_compra` (só com a palavra dele).
-- ---------------------------------------------------------------------------

do $migracao$
begin
  -- 1. As duas regras novas de cada loja. Nulas não: o padrão 0 é "sem fixo" e "sem mínimo", e as lojas de antes ficam como estavam.
  execute 'alter table cash.lojas add column if not exists troco_fixo numeric(12,2) not null default 0';
  execute 'alter table cash.lojas add column if not exists compra_minima_do_troco numeric(12,2) not null default 0';
  if not exists (select 1 from pg_constraint where conname = 'lojas_troco_fixo_faixa') then
    execute 'alter table cash.lojas add constraint lojas_troco_fixo_faixa
               check (troco_fixo >= 0 and troco_fixo <= 1000 and compra_minima_do_troco >= 0 and compra_minima_do_troco <= 100000)';
  end if;
  -- A última trava: com mínimo, o fixo cabe nele (a função do administrador recusa antes, com frase de gente).
  if not exists (select 1 from pg_constraint where conname = 'lojas_troco_fixo_cabe_no_minimo') then
    execute 'alter table cash.lojas add constraint lojas_troco_fixo_cabe_no_minimo
               check (compra_minima_do_troco = 0 or troco_fixo <= compra_minima_do_troco)';
  end if;

  -- 4. As duas funções que mudam de forma (a lista de colunas): o `drop` vai dentro de `execute` (regra 6). Nenhuma
  --    das duas está no contrato com o QR Bio, e a varredura das portas no fim devolve os grants.
  execute 'drop function if exists public.cash_minha_loja()';
  execute 'drop function if exists public.cash_admin_lojas()';
end $migracao$;

-- 2. A venda com troco, agora com o fixo da loja. A assinatura é a mesma da 0003 (nada de parâmetro novo).
--    O texto do extrato também ficou honesto: "(dobro)" só aparece quando o multiplicador presencial é maior que 1.
create or replace function cash.dar_cashback(
  p_loja uuid,
  p_cliente uuid,
  p_valor_compra numeric,
  p_presencial boolean default false,
  p_restrito boolean default false,
  p_chave text default null
) returns uuid
language plpgsql as $$
declare
  v_id uuid;
  v_loja record;
  v_par record;
  v_mult numeric;
  v_valor numeric;
  v_extra numeric := 0;
  v_destino text;
  v_prazo int;
begin
  v_id := cash.ja_feito(p_chave);
  if v_id is not null then return v_id; end if;

  select * into v_loja from cash.lojas where id = p_loja;
  if not found then raise exception 'loja_nao_encontrada'; end if;
  if not v_loja.ativa then raise exception 'loja_inativa'; end if;
  if not exists (select 1 from cash.clientes where id = p_cliente) then
    raise exception 'cliente_nao_encontrado';
  end if;
  if p_valor_compra is null or p_valor_compra <= 0 then
    raise exception 'valor_invalido' using hint = 'Valor da compra precisa ser maior que zero.';
  end if;

  select * into v_par from cash.parametros where id;

  -- Compra no balcão ganha o multiplicador; pela internet, não (hoje o multiplicador é 1).
  v_mult := case when p_presencial then v_par.multiplicador_presencial else 1 end;
  v_valor := round(p_valor_compra * v_loja.cashback_percentual / 100 * v_mult, 2);

  -- 0031 (D3): o troco FIXO da loja, quando a compra chega no mínimo. Entra no mesmo lançamento. Nunca passa do que
  -- ainda cabe na compra: o lançamento não pode valer mais que a compra (`valor_compra >= valor`), e a loja de fixo
  -- 5 sem mínimo, numa compra de 3, dá 3 (e não um erro cru de banco na cara do vendedor).
  if v_loja.troco_fixo > 0 and round(p_valor_compra, 2) >= v_loja.compra_minima_do_troco then
    v_extra := greatest(least(v_loja.troco_fixo, round(p_valor_compra, 2) - v_valor), 0);
  end if;
  v_valor := v_valor + v_extra;

  if v_valor <= 0 then
    raise exception 'cashback_zero' using hint = 'O cashback calculado ficou em zero.';
  end if;

  v_destino := case when p_restrito then cash.conta_restrita(p_cliente, p_loja)
                    else cash.conta_acumulo(p_cliente) end;
  v_prazo := case when p_restrito then v_par.prazo_restrito_dias else v_par.prazo_acumulo_dias end;

  perform cash.mover(cash.conta_credito(p_loja), v_destino, v_valor,
                     false, current_date + v_prazo, p_loja::text);

  v_id := cash.registrar(
    p_chave, 'cashback', cash.conta_credito(p_loja), v_destino, v_valor,
    format('%s: compra de R$ %s%s rendeu %s%s%s',
      v_loja.nome, round(p_valor_compra,2),
      case when p_presencial then ' na loja' || case when v_mult > 1 then ' (dobro)' else '' end
           else ' pela internet' end,
      v_valor,
      case when v_extra > 0 then format(' (%s fixos da loja)', v_extra) else '' end,
      case when p_restrito then ' só para usar aqui' else '' end),
    round(p_valor_compra, 2));

  perform cash.conferir_invariante();
  return v_id;
end $$;

-- 3. As quatro regras da loja, de uma vez: % de troco, % de desconto no caixa, troco fixo e compra mínima do fixo.
create or replace function public.cash_admin_regras_da_loja_com_fixo(
  p_loja uuid, p_troco numeric, p_desconto_no_caixa numeric, p_troco_fixo numeric, p_compra_minima numeric
) returns void
language plpgsql security definer
set search_path to 'cash', 'public', 'pg_temp'
as $$
declare
  v_fixo numeric := round(coalesce(p_troco_fixo, -1), 2);
  v_minimo numeric := round(coalesce(p_compra_minima, -1), 2);
begin
  if not public.e_admin() then raise exception 'so_admin'; end if;
  if p_troco is null or p_troco <= 0 or p_troco > 100
     or p_desconto_no_caixa is null or p_desconto_no_caixa < 0 or p_desconto_no_caixa >= 100 then
    raise exception 'percentual_invalido';
  end if;
  if p_troco + p_desconto_no_caixa > 100 then raise exception 'regras_passam_de_100'; end if;
  if v_fixo < 0 or v_fixo > 1000 then raise exception 'troco_fixo_invalido'; end if;
  if v_minimo < 0 or v_minimo > 100000 then raise exception 'compra_minima_invalida'; end if;
  -- Sem fixo, mínimo não quer dizer nada: guarda zero, para não sobrar regra escondida.
  if v_fixo = 0 then v_minimo := 0; end if;
  if v_minimo > 0 and v_fixo > v_minimo then raise exception 'troco_fixo_passa_do_minimo'; end if;

  update cash.lojas
     set cashback_percentual = p_troco, desconto_no_caixa = p_desconto_no_caixa,
         troco_fixo = v_fixo, compra_minima_do_troco = v_minimo
   where id = p_loja;
  if not found then raise exception 'loja_nao_encontrada'; end if;
end $$;

-- 4a. O balcão: a loja de quem está logado, agora com o fixo e o mínimo.
create function public.cash_minha_loja()
returns table(loja_id uuid, nome text, cashback_percentual numeric, desconto_no_caixa numeric,
              troco_fixo numeric, compra_minima_do_troco numeric,
              credito numeric, recebido numeric, saque_pedido numeric)
language plpgsql security definer
set search_path to 'cash', 'public', 'pg_temp'
as $$
declare v_loja uuid := cash.loja_do_usuario();
begin
  if v_loja is null then return; end if;
  return query
    select l.id, l.nome, l.cashback_percentual, l.desconto_no_caixa, l.troco_fixo, l.compra_minima_do_troco,
           cash.saldo(cash.conta_credito(l.id)),
           cash.saldo(cash.conta_recebido(l.id)),
           coalesce((select sum(s.valor) from cash.saques_pedidos s
                      where s.loja_id = l.id and s.situacao = 'pedido'), 0)
      from cash.lojas l where l.id = v_loja;
end $$;

-- 4b. O administrador: as lojas com o dinheiro e as regras.
create function public.cash_admin_lojas()
returns table(loja_id uuid, nome text, origem text, cashback_percentual numeric, desconto_no_caixa numeric,
              troco_fixo numeric, compra_minima_do_troco numeric,
              ativa boolean, cidade text, uf text, credito numeric, recebido numeric, saque_pedido numeric)
language plpgsql security definer
set search_path to 'cash', 'public', 'pg_temp'
as $$
begin
  if not public.e_admin() then raise exception 'so_admin'; end if;
  return query
    select l.id, l.nome,
           case when l.qrunico_usuario_id is not null then 'qrunico'
                when l.catalogo_loja_id is not null then 'catalogo'
                when l.clube_parceiro_id is not null then 'clube'
                else 'avulsa' end,
           l.cashback_percentual, l.desconto_no_caixa, l.troco_fixo, l.compra_minima_do_troco,
           l.ativa, l.cidade, l.uf::text,
           cash.saldo(cash.conta_credito(l.id)),
           cash.saldo(cash.conta_recebido(l.id)),
           coalesce((select sum(s.valor) from cash.saques_pedidos s
                      where s.loja_id = l.id and s.situacao = 'pedido'), 0)
      from cash.lojas l
     order by l.ativa desc, lower(l.nome);
end $$;

-- As portas: a varredura de sempre sobre as `public.cash_*`, menos as de extensão (a `cash_dist` do btree_gist).
do $portas$
declare f record;
begin
  for f in
    select p.oid::regprocedure as assinatura
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname like 'cash\_%'
       and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('revoke all on function %s from public, anon', f.assinatura);
    execute format('grant execute on function %s to authenticated, service_role', f.assinatura);
  end loop;
end $portas$;
