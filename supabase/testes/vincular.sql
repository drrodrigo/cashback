-- O "VINCULAR" JÁ FAZ A LOJA NASCER PARCEIRA DO CLUBE (0033, 08/12/2026).
--
-- Ele, olhando o /admin: *"o vincular é aquilo que eu te falei. Eu vou vincular o cara, autorizo"*, e, ao saber que a loja
-- vinculada direto não lia a carteirinha: *"pode corrigir e por no ar"*.
--
-- O que este teste mede, e por quê:
--   1. quem não é administrador toma `so_admin`; origem que não existe toma `origem_invalida`; as portas fechadas ao anon;
--   2. 🔴 administrador da casa que NÃO é do Clube não vincula, e NADA fica pela metade (nem loja, nem parceiro): o Clube só
--      deixa a administração DELE cadastrar parceiro;
--   3. 🔴 A VOLTA QUE IMPORTA: vinculada pelo Catálogo, a loja vira parceira ATIVA do Clube com o dono da loja do Catálogo,
--      e o balcão dele LÊ A CARTEIRINHA de um cliente (antes: `loja_sem_carteirinha`);
--   4. dono do Catálogo sem perfil no Clube vira dono pelo e-mail;
--   5. a empresa do QR Único: dono é a conta com o MESMO e-mail, e o balcão dela lê a carteirinha; sem conta nenhuma ainda
--      (ou só uma conta apagada), o parceiro nasce ativo com o e-mail RESERVADO (o dono entra quando criar a conta);
--   6. parceiro do Clube com o mesmo nome e OUTRO dono: recusa (pelo Catálogo E pelo QR Único), sem mexer no dono de ninguém
--      e sem deixar loja;
--   7. telefone ruim (sem DDD) NÃO trava o vínculo;
--   8. vincular de novo é seguro: mesma loja, mesmo parceiro, percentual novo;
--   9. quem já foi vinculado é lojista: não pede para ser loja de novo (`ja_e_lojista`).
-- Roda com: bash scripts/banco-de-mentira.sh --testes

do $$
declare
  r text := E'\n';
  v_falhas int := 0;
  v_ok boolean;
  v_txt text;
  v_n int;
  v_n2 int;
  v_loja uuid;
  v_loja2 uuid;
  v_parc uuid;
  v_token text;
  v_dono uuid;
  cat1 uuid; cat2 uuid; cat3 uuid; cat4 uuid;
  qr1 uuid; qr2 uuid; qr3 uuid; qr4 uuid;
  u_admin   uuid := 'f1111111-1111-1111-1111-111111111111';  -- administrador da casa E do Clube
  u_so_casa uuid := 'f2222222-2222-2222-2222-222222222222';  -- administrador da casa, NÃO do Clube
  u_dono1   uuid := 'f3333333-3333-3333-3333-333333333333';  -- dono de loja no Catálogo, com perfil no Clube
  u_dono2   uuid := 'f4444444-4444-4444-4444-444444444444';  -- dono de loja no Catálogo, SEM perfil no Clube
  u_outro   uuid := 'f5555555-5555-5555-5555-555555555555';  -- dono de um parceiro que já existe no Clube
  u_dono3   uuid := 'f6666666-6666-6666-6666-666666666666';  -- dono de loja no Catálogo com nome igual ao do parceiro
  u_qr      uuid := 'f7777777-7777-7777-7777-777777777777';  -- a conta do dono da empresa do QR Único (confirmada)
  u_cli     uuid := 'f9999999-9999-9999-9999-999999999999';  -- cliente do Clube com carteirinha
  u_comum   uuid := 'fa111111-1111-1111-1111-111111111111';  -- um logado qualquer
  u_apagado uuid := 'fb111111-1111-1111-1111-111111111111';  -- conta APAGADA (com perfil no Clube) com o e-mail da empresa qr4
begin
  -- --- bancada ---------------------------------------------------------------------------------------------------
  insert into auth.users (id, email, email_confirmed_at) values
    (u_admin, 'admin@casa.com', now()), (u_so_casa, 'funcionario@casa.com', now()),
    (u_dono1, 'lanchonete@bairro.com', now()), (u_dono2, 'sem.perfil@bairro.com', now()),
    (u_outro, 'outro@dono.com', now()), (u_dono3, 'sorvete@bairro.com', now()),
    (u_qr, 'dono@otica.com', now()),
    (u_cli, 'cliente@clube.com', now()), (u_comum, 'comum@x.com', now()), (u_apagado, 'apagado@loja.com', now())
  on conflict (id) do nothing;
  update auth.users set deleted_at = now() where id = u_apagado;
  insert into clube.perfis (id, nome, papel) values
    (u_admin, 'Admin', 'admin'), (u_so_casa, 'Funcionário', 'membro'), (u_dono1, 'Dono da Lanchonete', 'membro'),
    (u_outro, 'Outro Dono', 'membro'), (u_dono3, 'Dono do Sorvete', 'membro'), (u_qr, 'Dono da Ótica', 'membro'),
    (u_cli, 'Cliente do Clube', 'membro'), (u_apagado, 'Conta Apagada', 'membro');
  insert into clube.carteirinhas (membro_id, codigo_publico) values (u_cli, 'CLI0000002');
  insert into clube.parceiros (nome, slug, dono_id, ativo) values ('Sorveteria Gelada', 'sorveteria-gelada', u_outro, true);

  insert into public.lojas (owner_id, nome, slug, endereco_cidade, endereco_uf, whatsapp_number)
    values (u_dono1, 'Lanchonete do Zé', 'lanchonetedoze', 'Lagoa Santa', 'MG', '(31) 98888-7777') returning id into cat1;
  insert into public.lojas (owner_id, nome, slug, endereco_cidade, endereco_uf, contato_whatsapp)
    values (u_dono2, 'Mercadinho Sem Perfil', 'mercadinhosemperfil', 'Belo Horizonte', 'MG', '31977776666') returning id into cat2;
  insert into public.lojas (owner_id, nome, slug, endereco_cidade, endereco_uf, whatsapp_number)
    values (u_dono3, 'Sorveteria Gelada', 'sorveteriagelada', 'Contagem', 'MG', '31966665555') returning id into cat3;
  insert into public.lojas (owner_id, nome, slug, endereco_cidade, endereco_uf, whatsapp_number)
    values (u_comum, 'Banca do Telefone Ruim', 'bancadotelefoneruim', 'Contagem', 'MG', '3333') returning id into cat4;

  insert into qrunico.users (name, nickname, email, is_company, phone_number)
    values ('Ótica Visão', 'oticavisao', 'dono@otica.com', true, '31955554444') returning id into qr1;
  -- A segunda empresa do QR Único NÃO tem conta nenhuma no Supabase ainda.
  insert into qrunico.users (name, nickname, email, is_company, phone_number)
    values ('Relojoaria do Tempo', 'relojoariadotempo', 'dono@relojoaria.com', true, '31944443333') returning id into qr2;
  -- Uma empresa do QR Único com o MESMO nome de um parceiro que já existe no Clube, de outro dono.
  insert into qrunico.users (name, nickname, email, is_company, phone_number)
    values ('Sorveteria Gelada', 'sorveteriagelada', 'dono@otica.com', true, '31933332222') returning id into qr3;
  -- Uma empresa do QR Único cujo e-mail só existe numa conta APAGADA: é como se não tivesse conta.
  insert into qrunico.users (name, nickname, email, is_company, phone_number)
    values ('Papelaria Nova', 'papelarianova', 'apagado@loja.com', true, '31922221111') returning id into qr4;
  insert into qrunico.qr_card (user_id, city, uf) values (qr1, 'Lagoa Santa', 'MG'), (qr2, 'Belo Horizonte', 'MG');

  -- Este teste roda como dono do banco: ele CONFERE o resultado lendo as tabelas (a gaveta fechada recusaria o logado).
  -- Quem é quem vem do `auth.uid()` (o `request.jwt.claim.sub`).

  -- 1. Quem não é administrador, origem que não existe, e as portas.
  perform set_config('request.jwt.claim.sub', u_comum::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u_comum, 'role', 'authenticated')::text, true);
  begin
    perform public.cash_admin_vincular_loja('catalogo', cat1, 10); v_ok := false;
  exception when others then v_ok := sqlerrm = 'so_admin';
  end;
  -- A recusa de quem não é administrador vem ANTES de qualquer outra (nem a origem errada se revela a ele).
  begin
    perform public.cash_admin_vincular_loja('troco', cat1, 10); v_ok := false;
  exception when others then v_ok := v_ok and sqlerrm = 'so_admin';
  end;
  perform set_config('request.jwt.claim.sub', u_admin::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u_admin, 'role', 'authenticated')::text, true);
  perform set_config('teste.e_admin', 'on', true);
  begin
    perform public.cash_admin_vincular_loja('troco', cat1, 10); v_ok := false;
  exception when others then v_ok := v_ok and sqlerrm = 'origem_invalida';
  end;
  begin
    perform public.cash_admin_vincular_loja('catalogo', null, 10); v_ok := false;
  exception when others then v_ok := v_ok and sqlerrm = 'origem_invalida';
  end;
  perform set_config('teste.e_admin', 'off', true);
  select count(*) into v_n from cash.lojas;
  v_ok := v_ok and v_n = 0 and not has_function_privilege('anon', 'public.cash_admin_vincular_loja(text, uuid, numeric)', 'execute')
          and has_function_privilege('authenticated', 'public.cash_admin_vincular_loja(text, uuid, numeric)', 'execute');
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end || 'quem nao e administrador toma so_admin; origem errada toma origem_invalida; fechada ao anon' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 2. 🔴 Administrador da casa que não é do Clube: não vincula, e nada fica pela metade.
  perform set_config('request.jwt.claim.sub', u_so_casa::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u_so_casa, 'role', 'authenticated')::text, true);
  perform set_config('teste.e_admin', 'on', true);
  begin
    perform public.cash_admin_vincular_loja('catalogo', cat1, 10); v_txt := 'vinculou';
  exception when others then
    get stacked diagnostics v_txt = pg_exception_hint;
  end;
  perform set_config('teste.e_admin', 'off', true);
  select count(*) into v_n from cash.lojas;
  select count(*) into v_n2 from clube.parceiros where nome = 'Lanchonete do Zé';
  v_ok := v_txt = 'nao_e_admin' and v_n = 0 and v_n2 = 0;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end
         || 'administrador que nao e do Clube nao vincula, e nada fica pela metade (' || coalesce(v_txt,'?') || ', lojas ' || v_n || ', parceiros ' || v_n2 || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 3. 🔴 A volta que importa: vincula pelo Catálogo; vira parceira ATIVA do Clube, dono = dono da loja; o balcão LÊ A CARTEIRINHA.
  perform set_config('request.jwt.claim.sub', u_admin::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u_admin, 'role', 'authenticated')::text, true);
  perform set_config('teste.e_admin', 'on', true);
  v_loja := public.cash_admin_vincular_loja('catalogo', cat1, 12);
  perform set_config('teste.e_admin', 'off', true);
  select cp.ativo and cp.dono_id = u_dono1 and l.cashback_percentual = 12 and l.catalogo_loja_id = cat1 and l.ativa
         and cp.whatsapp = '31988887777'
    into v_ok
    from cash.lojas l join clube.parceiros cp on cp.id = l.clube_parceiro_id where l.id = v_loja;
  v_ok := coalesce(v_ok, false);
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end || 'vinculada pelo Catalogo: parceira ATIVA do Clube, dono o da loja, 12% e o WhatsApp dela' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  perform set_config('request.jwt.claim.sub', u_cli::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u_cli, 'role', 'authenticated')::text, true);
  perform public.cash_aderir();
  v_token := clube.emitir_token_carteirinha();
  perform set_config('request.jwt.claim.sub', u_dono1::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u_dono1, 'role', 'authenticated')::text, true);
  select nome into v_txt from public.cash_minha_loja();
  v_ok := v_txt = 'Lanchonete do Zé';
  select nome into v_txt from public.cash_balcao_ler_carteirinha(v_token);
  v_ok := v_ok and v_txt = 'Cliente do Clube';
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end || 'o balcao da loja vinculada abre E LE A CARTEIRINHA do cliente' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 4. Dono do Catálogo sem perfil no Clube: dono pelo e-mail (e o telefone vem do reserva).
  perform set_config('request.jwt.claim.sub', u_admin::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u_admin, 'role', 'authenticated')::text, true);
  perform set_config('teste.e_admin', 'on', true);
  v_loja := public.cash_admin_vincular_loja('catalogo', cat2, 8);
  perform set_config('teste.e_admin', 'off', true);
  select cp.dono_id = u_dono2 and cp.ativo and cp.whatsapp = '31977776666' into v_ok
    from cash.lojas l join clube.parceiros cp on cp.id = l.clube_parceiro_id where l.id = v_loja;
  perform set_config('request.jwt.claim.sub', u_dono2::text, true);
  select nome into v_txt from public.cash_minha_loja();
  v_ok := coalesce(v_ok, false) and v_txt = 'Mercadinho Sem Perfil';
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end || 'dono do Catalogo sem perfil no Clube vira dono pelo e-mail, e o balcao abre' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 5. A empresa do QR Único: dono é a conta com o MESMO e-mail confirmado; o balcão lê a carteirinha.
  perform set_config('request.jwt.claim.sub', u_admin::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u_admin, 'role', 'authenticated')::text, true);
  perform set_config('teste.e_admin', 'on', true);
  v_loja := public.cash_admin_vincular_loja('qrunico', qr1, 9);
  v_loja2 := public.cash_admin_vincular_loja('qrunico', qr2, 7);
  perform set_config('teste.e_admin', 'off', true);
  select cp.dono_id = u_qr and cp.ativo and cp.whatsapp = '31955554444' and l.qrunico_usuario_id = qr1 into v_ok
    from cash.lojas l join clube.parceiros cp on cp.id = l.clube_parceiro_id where l.id = v_loja;
  v_ok := coalesce(v_ok, false);
  perform set_config('request.jwt.claim.sub', u_cli::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u_cli, 'role', 'authenticated')::text, true);
  v_token := clube.emitir_token_carteirinha();
  perform set_config('request.jwt.claim.sub', u_qr::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u_qr, 'email', 'dono@otica.com', 'role', 'authenticated')::text, true);
  select nome into v_txt from public.cash_balcao_ler_carteirinha(v_token);
  v_ok := v_ok and v_txt = 'Cliente do Clube';
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end || 'a empresa do QR Unico vira parceira do Clube com a conta do MESMO e-mail como dona, e o balcao dela le a carteirinha' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  select cp.ativo and cp.dono_id is null and cp.dono_email_reservado = 'dono@relojoaria.com' and cp.whatsapp = '31944443333' into v_ok
    from cash.lojas l join clube.parceiros cp on cp.id = l.clube_parceiro_id where l.id = v_loja2;
  r := r || case when coalesce(v_ok, false) then '[ok]     ' else '[FALHOU] ' end || 'empresa do QR Unico sem conta ainda: parceira ATIVA com o e-mail reservado para o dono' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 5b. Conta apagada não é dona de nada: o e-mail fica RESERVADO, como se a conta não existisse.
  perform set_config('request.jwt.claim.sub', u_admin::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u_admin, 'role', 'authenticated')::text, true);
  perform set_config('teste.e_admin', 'on', true);
  v_loja := public.cash_admin_vincular_loja('qrunico', qr4, 10);
  perform set_config('teste.e_admin', 'off', true);
  select cp.ativo and cp.dono_id is null and cp.dono_email_reservado = 'apagado@loja.com' into v_ok
    from cash.lojas l join clube.parceiros cp on cp.id = l.clube_parceiro_id where l.id = v_loja;
  r := r || case when coalesce(v_ok, false) then '[ok]     ' else '[FALHOU] ' end || 'conta apagada nao vira dona: o e-mail da empresa fica reservado' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 6. Parceiro do Clube com o mesmo nome e outro dono: recusa, e o dono continua o dele, sem deixar loja.
  perform set_config('request.jwt.claim.sub', u_admin::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u_admin, 'role', 'authenticated')::text, true);
  perform set_config('teste.e_admin', 'on', true);
  begin
    perform public.cash_admin_vincular_loja('catalogo', cat3, 10); v_txt := 'vinculou';
  exception when others then v_txt := sqlerrm;
  end;
  perform set_config('teste.e_admin', 'off', true);
  select count(*) into v_n from cash.lojas where nome = 'Sorveteria Gelada';
  v_ok := v_txt = 'loja_do_clube_tem_outro_dono' and v_n = 0
          and (select dono_id from clube.parceiros where slug = 'sorveteria-gelada') = u_outro;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end || 'parceiro do Clube com outro dono (pelo Catalogo): recusa, nao mexe no dono e nao deixa loja (' || v_txt || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  perform set_config('teste.e_admin', 'on', true);
  begin
    perform public.cash_admin_vincular_loja('qrunico', qr3, 10); v_txt := 'vinculou';
  exception when others then v_txt := sqlerrm;
  end;
  perform set_config('teste.e_admin', 'off', true);
  select count(*) into v_n from cash.lojas where qrunico_usuario_id = qr3;
  v_ok := v_txt = 'loja_do_clube_tem_outro_dono' and v_n = 0
          and (select dono_id from clube.parceiros where slug = 'sorveteria-gelada') = u_outro;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end || 'parceiro do Clube com outro dono (pelo QR Unico): recusa, nao mexe no dono e nao deixa loja (' || v_txt || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 7. Telefone sem DDD não trava o vínculo.
  perform set_config('request.jwt.claim.sub', u_admin::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u_admin, 'role', 'authenticated')::text, true);
  perform set_config('teste.e_admin', 'on', true);
  begin
    v_loja := public.cash_admin_vincular_loja('catalogo', cat4, 10); v_txt := 'vinculou';
  exception when others then v_txt := sqlerrm;
  end;
  perform set_config('teste.e_admin', 'off', true);
  select cp.ativo and cp.whatsapp is null into v_ok
    from cash.lojas l join clube.parceiros cp on cp.id = l.clube_parceiro_id where l.id = v_loja;
  v_ok := v_txt = 'vinculou' and coalesce(v_ok, false);
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end || 'telefone sem DDD nao trava o vinculo: o parceiro nasce sem telefone (' || v_txt || ')' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 8. Vincular de novo: mesma loja, mesmo parceiro, percentual novo.
  select clube_parceiro_id into v_parc from cash.lojas where catalogo_loja_id = cat1;
  perform set_config('teste.e_admin', 'on', true);
  v_loja2 := public.cash_admin_vincular_loja('catalogo', cat1, 15);
  perform set_config('teste.e_admin', 'off', true);
  select count(*) into v_n from cash.lojas where catalogo_loja_id = cat1;
  select count(*) into v_n2 from clube.parceiros where nome = 'Lanchonete do Zé';
  v_ok := v_loja2 = (select id from cash.lojas where catalogo_loja_id = cat1) and v_n = 1 and v_n2 = 1
          and (select clube_parceiro_id from cash.lojas where catalogo_loja_id = cat1) = v_parc
          and (select cashback_percentual from cash.lojas where catalogo_loja_id = cat1) = 15;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end || 'vincular de novo e seguro: 1 loja, 1 parceiro, percentual novo (15)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  -- 9. A aprovação do cadastro (0028) continua aceitando o que aceitava: pedido de quem é dono da loja do Catálogo.
  perform set_config('request.jwt.claim.sub', u_dono2::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u_dono2, 'email', 'sem.perfil@bairro.com', 'role', 'authenticated')::text, true);
  begin
    perform public.cash_pedir_para_ser_loja('Mercadinho Sem Perfil', '52998224725', '31977776666', 'Belo Horizonte', 'MG', 8, 0);
    v_ok := false;  -- já é lojista: tem de recusar
  exception when others then v_ok := sqlerrm = 'ja_e_lojista';
  end;
  r := r || case when v_ok then '[ok]     ' else '[FALHOU] ' end || 'quem ja foi vinculado nao pede para ser loja de novo (ja_e_lojista)' || E'\n';
  if v_ok is not true then v_falhas := v_falhas + 1; end if;

  r := r || E'\n' || case when v_falhas = 0 then 'tudo certo' else v_falhas || ' FALHOU' end;
  raise exception 'RESULTADO >>> %', r;
end $$;
