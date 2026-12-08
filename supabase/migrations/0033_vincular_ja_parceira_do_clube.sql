-- ---------------------------------------------------------------------------
-- Troco Prime -- o "Vincular" do administrador já faz a loja NASCER parceira ativa do Clube Prime.
--
-- O QUE FALTAVA (achado em 19/11, medido de novo em 08/12): o "Vincular lojista" do /admin chamava direto
-- `cash_admin_ligar_loja_do_catalogo` (Catálogo) ou `cash_admin_vincular_qrunico` (QR Único). As duas só criam a loja no
-- Troco Prime. Sem parceiro no Clube (`cash.lojas.clube_parceiro_id` nulo), o balcão da loja não lê a carteirinha de
-- ninguém: `cash_balcao_ler_carteirinha` chama `clube.ler_carteirinha(parceiro, token)` e o Clube só deixa ler o DONO de
-- um parceiro ATIVO (`clube.parceiros.dono_id = auth.uid()`). Quem passava pelo cadastro (`cash_admin_aprovar_loja`, 0028)
-- já saía certo; quem era vinculado direto, não.
--
-- O QUE MUDA: uma porta nova, `cash_admin_vincular_loja(origem, origem_id, percentual)`, que faz as duas coisas JUNTAS:
--   1. liga a loja (a MESMA função de antes, de propósito: nada do que ela faz foi copiado);
--   2. `cash.garantir_parceiro_do_clube` (a da 0028): a loja vira parceira ATIVA do Clube, com o dono certo.
--
--   o dono: Catálogo = o dono da loja no Catálogo (`public.lojas.owner_id`, com o e-mail dele como reserva, para quem
--           ainda não tem perfil no Clube); QR Único = a conta com o MESMO e-mail da empresa (a que o `clube.ligar_dono` acharia),
--           ou só o e-mail reservado se a conta ainda não existe.
--   o WhatsApp: o do Catálogo (`whatsapp_number`, senão `contato_whatsapp`) ou o do QR Único (`phone_number`). O Clube
--           recusa telefone sem DDD (`whatsapp_invalido`); medido: 1.646 de 1.756 lojas vivas têm número, e ninguém
--           garante que sirva. Telefone ruim NÃO pode travar o vínculo, então vai sem telefone (o parceiro nasce sem).
--
-- ATOMICIDADE: é uma função só, uma transação só. Se o Clube recusar (administrador da casa que NÃO é do Clube:
-- `nao_e_admin`; parceiro de outro dono com o mesmo nome: `loja_do_clube_tem_outro_dono`), a loja do Troco Prime também
-- não nasce: nada fica pela metade.
--
-- As duas funções de antes NÃO mudam (nem uma letra): `cash_admin_aprovar_loja` (0028) chama as duas e DEPOIS o
-- `garantir_parceiro_do_clube` com o dono do PEDIDO; se o garantir morasse dentro delas, o dono do Catálogo e o dono do
-- pedido poderiam divergir e o aprovar passaria a recusar (`loja_do_clube_tem_outro_dono`) o que hoje aceita.
--
-- Mesma regra do aprovar: só quem é administrador DO CLUBE consegue (o Clube é quem cadastra o parceiro). Administrador
-- só da casa recebe uma frase clara e nada acontece. Na produção, em 08/12, `cash.lojas` tem 0 linha: não há loja velha
-- para consertar.
--
-- Aplicada na produção como `cash_0033_vincular_ja_parceira_do_clube` (só com a palavra dele: "pode corrigir e por no ar").
-- ---------------------------------------------------------------------------

create or replace function public.cash_admin_vincular_loja(p_origem text, p_origem_id uuid, p_cashback_percentual numeric)
returns uuid
language plpgsql security definer
set search_path to 'cash', 'public', 'pg_temp'
as $$
declare
  v_loja uuid;
  v_dono uuid;
  v_email text;
  v_whats text;
begin
  if not public.e_admin() then raise exception 'so_admin'; end if;
  if p_origem_id is null or p_origem not in ('catalogo', 'qrunico') then raise exception 'origem_invalida'; end if;

  if p_origem = 'catalogo' then
    v_loja := public.cash_admin_ligar_loja_do_catalogo(p_origem_id, p_cashback_percentual);
    select lo.owner_id, lower(nullif(trim(au.email), '')),
           coalesce(nullif(trim(lo.whatsapp_number), ''), nullif(trim(lo.contato_whatsapp), ''))
      into v_dono, v_email, v_whats
      from public.lojas lo
      left join auth.users au on au.id = lo.owner_id
     where lo.id = p_origem_id;
  else
    v_loja := public.cash_admin_vincular_qrunico(p_origem_id, p_cashback_percentual);
    select lower(nullif(trim(u.email), '')), nullif(trim(u.phone_number), '')
      into v_email, v_whats
      from qrunico.users u
     where u.id = p_origem_id;
    -- O login do QR Único é outro: o dono, no Clube, é a conta com o MESMO e-mail (a mesma que o `clube.ligar_dono`
    -- acharia). Saber QUEM é aqui deixa o `garantir_parceiro_do_clube` recusar o parceiro de outro dono com o mesmo nome.
    -- Conta que ainda não confirmou o e-mail não entra no sistema (o Supabase só dá sessão a e-mail confirmado).
    select au.id into v_dono
      from auth.users au
     where lower(au.email) = v_email and au.deleted_at is null
     limit 1;
  end if;

  -- Telefone sem DDD o Clube recusa; ele não pode travar o vínculo.
  if comum.miolo_do_telefone(v_whats) is null then v_whats := null; end if;

  perform cash.garantir_parceiro_do_clube(v_loja, v_dono, v_email, v_whats);
  return v_loja;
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
