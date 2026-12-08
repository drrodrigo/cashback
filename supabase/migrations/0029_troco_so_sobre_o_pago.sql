-- ---------------------------------------------------------------------------
-- Troco Prime -- D1: o troco é só sobre o que foi PAGO em dinheiro, Pix ou cartão.
--
-- A regra (a recomendação aprovada por ele em 08/12, `docs/2026-12-07-o-processo-do-troco-prime.md`, seção 5):
-- numa compra de 100 em que o cliente usa 30 de troco, o troco novo sai sobre 70. Quem gasta troco não ganha
-- troco em cima do troco.
--
-- O PROBLEMA QUE ISTO FECHA: o balcão tem duas operações separadas (lançar troco e cobrar troco) e nada ligava
-- as duas. Quem digitava o "valor pago" era o vendedor, e o banco aceitava qualquer número (100, 70 ou 30).
-- Regra de dinheiro no navegador é sugestão: aqui o BANCO calcula o valor pago a partir da cobrança que o
-- cliente confirmou (compra − troco usado) e não aceita outro.
--
-- COMO:
--  1. a cobrança confirmada ganha duas marcas (`troco_resolvido_em`, `troco_lancamento_id`): ela é o acordo
--     entre as duas partes e já fica guardada (0013), então é ela que diz "este troco já foi dado" ou "a loja
--     escolheu não dar";
--  2. `cash.dar_troco_da_cobranca`: dá o troco da cobrança, sobre `valor_compra − valor_em_cash`, UMA vez;
--  3. `cash.dispensar_troco_da_cobranca`: a loja escolhe não dar troco naquela compra (fecha a pendência);
--  4. enquanto houver cobrança confirmada, com valor pago, esperando troco (até 12 horas), a porta do balcão
--     que aceita valor digitado (`cash_balcao_dar_cashback`) RECUSA com `troco_da_cobranca_pendente`: o
--     vendedor não consegue lançar o troco "pelo número que quiser" naquele cliente;
--  5. a compra paga TODA em troco (valor pago zero) não deixa pendência nenhuma: não há o que dar.
--
-- O motor `cash.dar_cashback` NÃO muda (ele é puro e é a mesma conta do motor em TypeScript); a recusa mora na
-- porta do lojista, que é a única que aceita valor digitado.
--
-- Aplicada na produção como `cash_0029_troco_so_sobre_o_pago` (só com a palavra dele).
-- ---------------------------------------------------------------------------

-- 1. As marcas na cobrança. Coluna nova, nula: as cobranças de antes continuam como estavam.
alter table cash.pagamentos_pendentes
  add column if not exists troco_resolvido_em timestamptz,
  add column if not exists troco_lancamento_id uuid references cash.lancamentos(id);

-- O balcão pergunta "o que está esperando troco": a lista é pequena e o índice é parcial.
create index if not exists pagamentos_esperando_troco_idx
  on cash.pagamentos_pendentes (loja_id, cliente_id, confirmado_em)
  where confirmado_em is not null and troco_resolvido_em is null;

-- 2. O valor pago de uma cobrança: compra menos o troco usado. Uma conta só, num lugar só.
create or replace function cash.valor_pago_da_cobranca(p_valor_compra numeric, p_valor_em_cash numeric)
returns numeric
language sql immutable as $$
  select greatest(round(p_valor_compra - p_valor_em_cash, 2), 0);
$$;

-- 3. Dá o troco da cobrança confirmada: sobre o que foi PAGO, e uma vez só.
--
-- Trava a cobrança (`for update`): dois toques no botão não viram dois lançamentos. A chave de idempotência
-- é derivada da cobrança quando o balcão não manda uma, e o `ja_feito` do motor devolve o mesmo lançamento.
create or replace function cash.dar_troco_da_cobranca(
  p_loja uuid, p_pagamento uuid, p_presencial boolean default true,
  p_restrito boolean default false, p_chave text default null
) returns uuid
language plpgsql as $$
declare
  v_pag record;
  v_pago numeric;
  v_chave text;
  v_id uuid;
begin
  select * into v_pag from cash.pagamentos_pendentes
   where id = p_pagamento and loja_id = p_loja and confirmado_em is not null for update;
  if not found then
    raise exception 'cobranca_nao_encontrada' using hint = 'Cobrança não encontrada (ou ainda não confirmada).';
  end if;

  -- Já resolvida (troco dado ou dispensado): devolve o lançamento de antes, sem dar de novo.
  if v_pag.troco_resolvido_em is not null then
    if v_pag.troco_lancamento_id is not null then return v_pag.troco_lancamento_id; end if;
    raise exception 'troco_ja_resolvido' using hint = 'A loja já decidiu não dar troco nesta compra.';
  end if;

  v_pago := cash.valor_pago_da_cobranca(v_pag.valor_compra, v_pag.valor_em_cash);
  if v_pago <= 0 then
    raise exception 'compra_toda_em_troco'
      using hint = 'A compra foi paga toda em troco: não há valor pago para dar troco.';
  end if;

  v_chave := coalesce(p_chave, 'troco-da-cobranca:' || p_pagamento::text);
  v_id := cash.dar_cashback(p_loja, v_pag.cliente_id, v_pago, p_presencial, p_restrito, v_chave);

  update cash.pagamentos_pendentes
     set troco_resolvido_em = clock_timestamp(), troco_lancamento_id = v_id
   where id = p_pagamento;
  return v_id;
end $$;

-- 4. A loja escolhe NÃO dar troco naquela compra. Fecha a pendência sem mexer em dinheiro.
create or replace function cash.dispensar_troco_da_cobranca(p_loja uuid, p_pagamento uuid)
returns void
language plpgsql as $$
declare
  v_pag record;
begin
  select * into v_pag from cash.pagamentos_pendentes
   where id = p_pagamento and loja_id = p_loja and confirmado_em is not null for update;
  if not found then
    raise exception 'cobranca_nao_encontrada' using hint = 'Cobrança não encontrada (ou ainda não confirmada).';
  end if;
  if v_pag.troco_resolvido_em is not null then
    raise exception 'troco_ja_resolvido' using hint = 'O troco desta compra já foi resolvido.';
  end if;
  update cash.pagamentos_pendentes set troco_resolvido_em = clock_timestamp() where id = p_pagamento;
end $$;

-- 5. As cobranças confirmadas desta loja que ainda esperam o troco (até 12 horas e com valor pago).
create or replace function cash.cobrancas_esperando_troco(p_loja uuid, p_cliente uuid default null)
returns table(id uuid, cliente_id uuid, valor_compra numeric, valor_em_cash numeric, valor_pago numeric,
              confirmado_em timestamptz)
language sql stable as $$
  select p.id, p.cliente_id, p.valor_compra, p.valor_em_cash,
         cash.valor_pago_da_cobranca(p.valor_compra, p.valor_em_cash), p.confirmado_em
    from cash.pagamentos_pendentes p
   where p.loja_id = p_loja
     and p.confirmado_em is not null
     and p.troco_resolvido_em is null
     and p.confirmado_em > clock_timestamp() - interval '12 hours'
     and cash.valor_pago_da_cobranca(p.valor_compra, p.valor_em_cash) > 0
     and (p_cliente is null or p.cliente_id = p_cliente)
   order by p.confirmado_em;
$$;

-- --- as portas do lojista -------------------------------------------------------------------------

create or replace function public.cash_balcao_confirmadas()
returns table(id uuid, cliente_id uuid, cliente_nome text, valor_compra numeric, valor_em_cash numeric,
              valor_pago numeric, confirmado_em timestamptz)
language plpgsql security definer
set search_path to 'cash', 'public', 'pg_temp'
as $$
declare v_loja uuid := cash.loja_do_usuario();
begin
  if v_loja is null then return; end if;
  return query
    select e.id, e.cliente_id, c.nome, e.valor_compra, e.valor_em_cash, e.valor_pago, e.confirmado_em
      from cash.cobrancas_esperando_troco(v_loja) e
      join cash.clientes c on c.id = e.cliente_id
     order by e.confirmado_em;
end $$;

create or replace function public.cash_balcao_dar_troco_da_cobranca(
  p_pagamento uuid, p_restrito boolean default false, p_chave text default null, p_validacao uuid default null
) returns uuid
language plpgsql security definer
set search_path to 'cash', 'public', 'pg_temp'
as $$
declare
  v_loja uuid := cash.loja_do_usuario();
  v_id uuid;
begin
  if v_loja is null then raise exception 'nao_e_lojista'; end if;
  v_id := cash.dar_troco_da_cobranca(v_loja, p_pagamento, true, p_restrito, p_chave);
  if p_validacao is not null then
    update cash.lancamentos set clube_validacao_id = p_validacao where id = v_id;
  end if;
  return v_id;
end $$;

create or replace function public.cash_balcao_dispensar_troco(p_pagamento uuid)
returns void
language plpgsql security definer
set search_path to 'cash', 'public', 'pg_temp'
as $$
declare v_loja uuid := cash.loja_do_usuario();
begin
  if v_loja is null then raise exception 'nao_e_lojista'; end if;
  perform cash.dispensar_troco_da_cobranca(v_loja, p_pagamento);
end $$;

-- 6. A porta do valor digitado: costura da 0009. Só ganha a recusa quando há compra paga com troco esperando.
--    Mesma assinatura da 0009 (nada de parâmetro novo: sobrecarga gera ambiguidade).
create or replace function public.cash_balcao_dar_cashback(
  p_cliente uuid, p_valor_compra numeric,
  p_presencial boolean default true, p_restrito boolean default false,
  p_chave text default null, p_validacao uuid default null
) returns uuid
language plpgsql security definer
set search_path to 'cash', 'public', 'pg_temp'
as $$
declare
  v_loja uuid := cash.loja_do_usuario();
  v_id uuid;
begin
  if v_loja is null then raise exception 'nao_e_lojista'; end if;

  -- 0029 (D1): cliente com compra paga com troco ESPERANDO o troco: o troco sai pela cobrança, sobre o valor
  -- pago que o banco calcula, e não por um número digitado. A repetição de um lançamento já feito (mesma
  -- chave) passa: é o mesmo toque chegando duas vezes.
  if cash.ja_feito(p_chave) is null
     and exists (select 1 from cash.cobrancas_esperando_troco(v_loja, p_cliente)) then
    raise exception 'troco_da_cobranca_pendente'
      using hint = 'Este cliente pagou parte da compra com troco: dê o troco pela cobrança (ele sai só sobre o que foi pago).';
  end if;

  v_id := cash.dar_cashback(v_loja, p_cliente, p_valor_compra, p_presencial, p_restrito, p_chave);
  if p_validacao is not null then
    update cash.lancamentos set clube_validacao_id = p_validacao where id = v_id;
  end if;
  return v_id;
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
