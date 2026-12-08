-- ---------------------------------------------------------------------------
-- Troco Prime -- D2: o estorno (o cliente devolve a compra).
--
-- A regra (a recomendação aprovada por ele em 08/12, `docs/2026-12-07-o-processo-do-troco-prime.md`, seção 5): a loja
-- pede o estorno do troco que lançou; o sistema tira do cliente O QUE ELE AINDA TEM daquela compra (primeiro do
-- "juntando", depois do "liberado") e devolve ao CRÉDITO DA LOJA. O que o cliente já gastou, a loja ABSORVE: não se
-- cobra o cliente nem se deixa o saldo negativo. Fica no extrato como "estorno", com o motivo.
--
-- O QUE O BANCO NÃO SABE, e o que isto faz a respeito: o lote do cliente não guarda de qual compra ele veio (só quem
-- emitiu e quando vence). Então o estorno tira, do que o cliente ainda tem DAQUELA LOJA, até o valor daquele troco,
-- começando pelos lotes mais novos (o mais provável é ser o da compra devolvida). Troco de OUTRA loja nunca é tocado:
-- o estorno é da loja que emitiu.
--
-- DECISÕES DESTA MIGRATION QUE NÃO ESTAVAM NA RECOMENDAÇÃO (para ele confirmar; uma linha cada, e dá para mudar):
--   * o prazo do estorno é de 30 dias depois do lançamento (`cash.parametros.prazo_estorno_dias`; depois disso, a loja
--     fala com a administração);
--   * o motivo é obrigatório (de 3 a 200 letras);
--   * o estorno é do troco INTEIRO daquela compra (não existe devolução parcial);
--   * o troco que o cliente USOU para pagar a compra devolvida não volta para ele (a recomendação não fala disso).
--
-- Aplicada na produção como `cash_0030_estorno_do_troco` (só com a palavra dele).
-- ---------------------------------------------------------------------------

-- O novo tipo de lançamento. Sozinho no começo e sem usar o valor novo aqui dentro: o Postgres não deixa USAR um
-- valor de enum na mesma transação que o criou (as funções abaixo só o leem na hora de rodar).
alter type cash.tipo_lancamento add value if not exists 'estorno';

alter table cash.parametros add column if not exists prazo_estorno_dias integer not null default 30
  check (prazo_estorno_dias between 1 and 3650);

-- O registro de cada estorno. A chave única no lançamento é o que impede estornar duas vezes.
create table if not exists cash.estornos (
  id uuid primary key default gen_random_uuid(),
  lancamento_id uuid not null unique references cash.lancamentos(id),
  loja_id uuid not null references cash.lojas(id),
  cliente_id uuid not null references cash.clientes(id),
  valor_troco numeric(12,2) not null check (valor_troco > 0),
  valor_devolvido numeric(12,2) not null check (valor_devolvido >= 0),
  valor_absorvido numeric(12,2) not null check (valor_absorvido >= 0),
  motivo text not null,
  -- O lançamento "estorno" que moveu o dinheiro. Nulo quando o cliente já tinha gastado tudo (não há o que mover).
  estorno_lancamento_id uuid references cash.lancamentos(id),
  em timestamptz not null default clock_timestamp(),
  constraint estorno_fecha check (abs(valor_devolvido + valor_absorvido - valor_troco) < 0.005)
);

alter table cash.estornos enable row level security;
grant all privileges on cash.estornos to service_role;

-- Tira, de UMA conta do cliente, até `p_valor` dos lotes de UM emissor que ainda valem, do mais novo para o mais
-- velho, e põe no crédito da loja (que não vence). Devolve quanto tirou.
create or replace function cash.tirar_do_emissor(p_conta text, p_emissor text, p_valor numeric, p_para text)
returns numeric
language plpgsql as $$
declare
  v_restante numeric := round(coalesce(p_valor, 0), 2);
  v_usado numeric;
  v_tirado numeric := 0;
  l record;
begin
  if v_restante <= 0 then return 0; end if;

  -- Trava as linhas antes de ler (o mesmo cuidado do `cash.mover`: duas operações no mesmo saldo não se atropelam).
  perform 1 from cash.lotes where conta = p_conta and emissor = p_emissor for update;

  for l in
    select id, valor from cash.lotes
     where conta = p_conta and emissor = p_emissor and (vence_em is null or vence_em >= current_date)
     order by criado_em desc, id desc
  loop
    exit when v_restante <= 0;
    v_usado := least(l.valor, v_restante);

    -- Apaga em vez de zerar (o `check (valor > 0)` da tabela).
    if v_usado >= l.valor then
      delete from cash.lotes where id = l.id;
    else
      update cash.lotes set valor = round(valor - v_usado, 2) where id = l.id;
    end if;

    insert into cash.lotes (conta, valor, emissor, vence_em) values (p_para, v_usado, p_emissor, null);
    v_restante := round(v_restante - v_usado, 2);
    v_tirado := round(v_tirado + v_usado, 2);
  end loop;
  return v_tirado;
end $$;

-- O estorno. Devolve quanto voltou ao crédito da loja e quanto a loja absorveu.
create or replace function cash.estornar_troco(
  p_loja uuid, p_lancamento uuid, p_motivo text, p_chave text default null
) returns table(devolvido numeric, absorvido numeric)
language plpgsql as $$
declare
  v_id uuid;
  v_lanc record;
  v_loja record;
  v_motivo text := btrim(coalesce(p_motivo, ''));
  v_prazo int;
  v_cli uuid;
  v_restrito boolean;
  v_dev numeric := 0;
  v_juntando numeric := 0;
  v_liberado numeric := 0;
  v_do_restrito numeric := 0;
  v_abs numeric;
  v_lanc_estorno uuid;
begin
  -- O toque duplo: a mesma chave devolve o resultado de antes. SÓ para a loja que fez o estorno: a chave de outra loja
  -- não devolve o resultado alheio (cai na conferência de baixo, que recusa o troco que não é dela).
  v_id := cash.ja_feito(p_chave);
  if v_id is not null then
    return query select e.valor_devolvido, e.valor_absorvido from cash.estornos e
                  where e.estorno_lancamento_id = v_id and e.loja_id = p_loja;
    if found then return; end if;
  end if;

  if char_length(v_motivo) < 3 or char_length(v_motivo) > 200 then
    raise exception 'motivo_invalido' using hint = 'Escreva o motivo do estorno, de 3 a 200 letras.';
  end if;

  select * into v_loja from cash.lojas where id = p_loja;
  if not found then raise exception 'loja_nao_encontrada'; end if;

  -- Só o troco que ESTA loja deu (saiu do crédito dela), e do tipo troco: nada de estornar depósito ou pagamento.
  select * into v_lanc from cash.lancamentos
   where id = p_lancamento and tipo = 'cashback' and conta_origem = cash.conta_credito(p_loja) for update;
  if not found then
    raise exception 'troco_nao_encontrado' using hint = 'Esse lançamento não é um troco dado por esta loja.';
  end if;

  if exists (select 1 from cash.estornos where lancamento_id = p_lancamento) then
    raise exception 'troco_ja_estornado' using hint = 'Esse troco já foi estornado.';
  end if;

  select prazo_estorno_dias into v_prazo from cash.parametros where id;
  if v_lanc.em < clock_timestamp() - make_interval(days => v_prazo) then
    raise exception 'estorno_fora_do_prazo'
      using hint = format('O estorno vale até %s dias depois do troco. Fale com a administração.', v_prazo);
  end if;

  -- O cliente e o "pote" onde o troco caiu estão no nome da conta: 'cliente:<id>:acumulo' ou ':restrito:<loja>'.
  v_cli := split_part(v_lanc.conta_destino, ':', 2)::uuid;
  v_restrito := split_part(v_lanc.conta_destino, ':', 3) = 'restrito';

  if v_restrito then
    -- O restrito só se gasta, nunca desce: o que ele ainda tem daquela compra está só ali.
    v_do_restrito := cash.tirar_do_emissor(v_lanc.conta_destino, p_loja::text, v_lanc.valor, cash.conta_credito(p_loja));
    v_dev := v_do_restrito;
  else
    -- Primeiro o "juntando", depois o "liberado" (o que ele já desceu para gastar).
    v_juntando := cash.tirar_do_emissor(cash.conta_acumulo(v_cli), p_loja::text, v_lanc.valor, cash.conta_credito(p_loja));
    v_liberado := cash.tirar_do_emissor(cash.conta_disponivel(v_cli), p_loja::text,
                                        round(v_lanc.valor - v_juntando, 2), cash.conta_credito(p_loja));
    v_dev := round(v_juntando + v_liberado, 2);
  end if;
  v_abs := round(v_lanc.valor - v_dev, 2);

  if v_dev > 0 then
    v_lanc_estorno := cash.registrar(
      p_chave, 'estorno', 'cliente:' || v_cli::text, cash.conta_credito(p_loja), v_dev,
      format('%s: compra de R$ %s devolvida (%s). Voltaram %s de troco ao crédito da loja%s',
        v_loja.nome, v_lanc.valor_compra, v_motivo, v_dev,
        case when v_abs > 0 then format('; %s o cliente já tinha gasto e a loja absorveu', v_abs) else '' end),
      v_lanc.valor_compra);
  end if;

  insert into cash.estornos (lancamento_id, loja_id, cliente_id, valor_troco, valor_devolvido, valor_absorvido,
                             motivo, estorno_lancamento_id)
  values (p_lancamento, p_loja, v_cli, v_lanc.valor, v_dev, v_abs, v_motivo, v_lanc_estorno);

  perform cash.conferir_invariante();
  return query select v_dev, v_abs;
end $$;

-- --- as portas do lojista -------------------------------------------------------------------------

-- Os trocos que esta loja deu dentro do prazo do estorno, com o que já foi estornado. É daqui que sai o botão.
create or replace function public.cash_balcao_trocos_estornaveis(p_limite int default 30)
returns table(lancamento_id uuid, em timestamptz, cliente_nome text, valor numeric, valor_compra numeric,
              pode_estornar boolean, estornado_em timestamptz, valor_devolvido numeric, valor_absorvido numeric,
              motivo text)
language plpgsql security definer
set search_path to 'cash', 'public', 'pg_temp'
as $$
declare
  v_loja uuid := cash.loja_do_usuario();
  v_prazo int;
begin
  if v_loja is null then return; end if;
  select prazo_estorno_dias into v_prazo from cash.parametros where id;
  return query
    select l.id, l.em, coalesce(c.nome, ''), l.valor, l.valor_compra,
           e.id is null, e.em, e.valor_devolvido, e.valor_absorvido, e.motivo
      from cash.lancamentos l
      left join cash.clientes c on c.id = split_part(l.conta_destino, ':', 2)::uuid
      left join cash.estornos e on e.lancamento_id = l.id
     where l.tipo = 'cashback' and l.conta_origem = cash.conta_credito(v_loja)
       and l.em >= clock_timestamp() - make_interval(days => v_prazo)
     order by l.em desc
     limit greatest(1, least(p_limite, 200));
end $$;

create or replace function public.cash_balcao_estornar_troco(
  p_lancamento uuid, p_motivo text, p_chave text default null
) returns table(devolvido numeric, absorvido numeric)
language plpgsql security definer
set search_path to 'cash', 'public', 'pg_temp'
as $$
declare v_loja uuid := cash.loja_do_usuario();
begin
  if v_loja is null then raise exception 'nao_e_lojista'; end if;
  return query select * from cash.estornar_troco(v_loja, p_lancamento, p_motivo, p_chave);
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
