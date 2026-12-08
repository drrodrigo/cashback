-- ---------------------------------------------------------------------------
-- Troco Prime -- a busca de loja do administrador acha a loja pelo nome COMO ELE ESCREVE.
--
-- O QUE ACONTECEU (08/12): no "Vincular lojista" ele digitou "Variedadesdanet" e a tela respondeu "Nada com
-- "Variedadesdanet"". A loja existe no Catálogo ("Variedades da NET", slug `variedadesdanet`). Três causas, medidas:
--   1. a busca comparava o texto digitado com o nome COM os espaços: "variedadesdanet" não está dentro de
--      "variedades da net". Quem cola o nome do endereço (que não tem espaço) ou digita junto não achava nada;
--   2. a busca olhava só o nome, nunca o endereço (`slug`) da loja no Catálogo, nem o apelido (`nickname`) no QR Único
--      (que é justamente o nome sem espaço);
--   3. a loja de teste do Catálogo (`loja_teste`) ficava de fora (66 das 1.756 lojas vivas), e a "Variedades da NET" é
--      uma delas. Em 19/11 isso foi de propósito (a lista do administrador não devia trazer loja de brincadeira); agora
--      ele disse que a loja tem de aparecer para entrar na rede, então ela APARECE, marcada "(loja de teste)" no nome.
--      Voltar atrás é uma linha (`and not coalesce(lo.loja_teste, false)` no ramo do Catálogo).
--
-- A REGRA NOVA: casa o que ele digitou com o nome OU o endereço da loja, sem espaço, sem pontuação, sem acento e sem
-- diferença de maiúscula ("Bar do Cris - Filial 1" casa com "bardocris", "bar do cris" e "BAR DO CRIS FILIAL1"). Continua
-- precisando de 3 letras ou números, e a loja apagada (`excluida_em`) continua de fora.
--
-- Mesmas colunas, mesma assinatura e mesma ordem da 0020: só o miolo muda. O comparador mora numa função própria
-- (`cash.so_letras_e_numeros`) para o nome e o endereço usarem a MESMA conta.
--
-- Aplicada na produção como `cash_0032_busca_de_loja_sem_espaco` (só com a palavra dele).
-- ---------------------------------------------------------------------------

-- O texto só com letras e números, minúsculo e sem acento: "Bar do Cris - Filial 1" vira "bardocrisfilial1".
create or replace function cash.so_letras_e_numeros(p_texto text)
returns text
language sql immutable as $$
  select regexp_replace(
           lower(translate(coalesce(p_texto, ''),
                           'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ',
                           'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC')),
           '[^a-z0-9]', '', 'g');
$$;

create or replace function public.cash_admin_buscar_lojistas(p_busca text)
returns table(origem text, origem_id uuid, nome text, cidade text, uf text, contato text,
              desconto_do_clube numeric, loja_id uuid, cashback_percentual numeric, vinculada boolean)
language plpgsql security definer
set search_path to 'cash', 'public', 'pg_temp'
as $$
declare
  v_busca text := cash.so_letras_e_numeros(p_busca);
begin
  if not public.e_admin() then raise exception 'so_admin'; end if;
  -- Duas letras não acham ninguém útil entre 3 mil lojas: devolve vazio em vez de uma lista que não ajuda.
  if length(v_busca) < 3 then return; end if;

  return query
    select * from (
      select 'catalogo'::text, lo.id,
             (lo.nome || case when coalesce(lo.loja_teste, false) then ' (loja de teste)' else '' end)::text,
             nullif(trim(lo.endereco_cidade), ''), upper(nullif(trim(lo.endereco_uf), '')),
             coalesce(lo.slug, '')::text, lo.clube_desconto_percentual,
             l.id, l.cashback_percentual, coalesce(l.ativa, false)
        from public.lojas lo
        left join cash.lojas l on l.catalogo_loja_id = lo.id
       where lo.excluida_em is null
         and (cash.so_letras_e_numeros(lo.nome) like '%' || v_busca || '%'
              or cash.so_letras_e_numeros(lo.slug) like '%' || v_busca || '%')
      union all
      select 'qrunico'::text, u.id, u.name::text, nullif(trim(c.city), '')::text, upper(nullif(trim(c.uf), ''))::text,
             coalesce(u.nickname, '')::text, null::numeric,
             l.id, l.cashback_percentual, coalesce(l.ativa, false)
        from qrunico.users u
        left join lateral (
          select qc.city, qc.uf from qrunico.qr_card qc
           where qc.user_id = u.id and qc.is_active
           order by qc.created_at desc limit 1
        ) c on true
        left join cash.lojas l on l.qrunico_usuario_id = u.id
       where u.is_company and u.active and not u.is_removed
         and (cash.so_letras_e_numeros(u.name) like '%' || v_busca || '%'
              or cash.so_letras_e_numeros(u.nickname) like '%' || v_busca || '%')
    ) achados
    order by 10 desc, 3
    limit 40;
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
