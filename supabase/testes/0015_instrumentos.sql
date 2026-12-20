-- Teste da 0015 (instrumentos de medição, sempre particulares). Roda como postgres; termina em RAISE EXCEPTION e
-- desfaz tudo. Tudo "ok".
do $$
declare
  a    uuid := gen_random_uuid();
  b    uuid := gen_random_uuid();
  i_a  uuid;
  r1   uuid;
  n    int;
  txt  text;
  res  text := '';
begin
  insert into auth.users (id, email) values (a, 'teste-a@galiabrew.invalid'), (b, 'teste-b@galiabrew.invalid');

  -- Usuário A cadastra um densímetro e um refratômetro.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.instrumentos (nome, tipo, escala, temp_calibracao_c, leitura_agua)
    values ('Densímetro A', 'DENSIMETRO', 'SG', 20, 1.002) returning id into i_a;
  insert into public.instrumentos (nome, tipo, escala, fator_brix, compensa_temperatura)
    values ('Refratômetro A', 'REFRATOMETRO', 'BRIX', 1.04, true);
  select count(*) into n from public.instrumentos;
  res := res || format(E'\n01 A cadastra e lê os seus 2: %s', case when n = 2 then 'ok' else 'FALHOU (' || n || ')' end);
  select dono::text into txt from public.instrumentos where id = i_a;
  res := res || format(E'\n02 dono = quem grava (default auth.uid()): %s', case when txt = a::text then 'ok' else 'FALHOU' end);

  begin
    insert into public.instrumentos (nome, tipo, escala) values ('Refr. errado', 'REFRATOMETRO', 'SG');
    res := res || E'\n03 refratômetro só em °Brix: FALHOU (aceitou SG)';
  exception when check_violation then res := res || E'\n03 refratômetro só em °Brix: ok';
  end;
  begin
    insert into public.instrumentos (nome, escala, leitura_agua) values ('Zero errado', 'SG', 0.5);
    res := res || E'\n04 zero na água fora da faixa é recusado: FALHOU';
  exception when check_violation then res := res || E'\n04 zero na água fora da faixa é recusado: ok';
  end;
  begin
    insert into public.instrumentos (dono, nome) values (b, 'De outro');
    res := res || E'\n05 A não cria instrumento em nome de B: FALHOU';
  exception when insufficient_privilege then res := res || E'\n05 A não cria instrumento em nome de B: ok';
  end;

  -- A leitura vai na receita (extras.medicoes) pelo salvar_receita de sempre.
  r1 := public.salvar_receita(jsonb_build_object('nome', 'Lote', 'og_medida', 1.052,
    'extras', jsonb_build_object('medicoes', jsonb_build_array(jsonb_build_object('id', 'm1', 'momento', 'OG', 'leitura', 1.054,
      'temp_c', 28, 'inst', jsonb_build_object('id', i_a, 'nome', 'Densímetro A', 'tipo', 'DENSIMETRO', 'escala', 'SG'))))));
  select extras -> 'medicoes' -> 0 ->> 'leitura' into txt from public.receitas where id = r1;
  res := res || format(E'\n06 leitura gravada na receita (extras.medicoes): %s', case when txt = '1.054' then 'ok' else 'FALHOU (' || coalesce(txt, '-') || ')' end);
  reset role;

  -- Usuário B não vê, não altera e não apaga os de A.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.instrumentos;
  res := res || format(E'\n07 B não vê os de A: %s', case when n = 0 then 'ok' else 'FALHOU (' || n || ')' end);
  update public.instrumentos set nome = 'X' where id = i_a;
  get diagnostics n = row_count;
  res := res || format(E'\n08 B não altera os de A: %s', case when n = 0 then 'ok' else 'FALHOU' end);
  delete from public.instrumentos where id = i_a;
  get diagnostics n = row_count;
  res := res || format(E'\n09 B não apaga os de A: %s', case when n = 0 then 'ok' else 'FALHOU' end);
  reset role;

  -- Anônimo: nada.
  set local role anon;
  begin
    select count(*) into n from public.instrumentos;
    res := res || E'\n10 anônimo sem acesso: FALHOU (leu)';
  exception when insufficient_privilege then res := res || E'\n10 anônimo sem acesso: ok';
  end;
  reset role;

  -- A altera e apaga o próprio; atualizado_em anda.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  update public.instrumentos set leitura_agua = 1.001 where id = i_a;
  get diagnostics n = row_count;
  res := res || format(E'\n11 A altera o próprio: %s', case when n = 1 then 'ok' else 'FALHOU' end);
  delete from public.instrumentos where id = i_a;
  get diagnostics n = row_count;
  res := res || format(E'\n12 A apaga o próprio (a leitura na receita fica com a cópia): %s', case when n = 1
    and (select extras -> 'medicoes' -> 0 -> 'inst' ->> 'nome' from public.receitas where id = r1) = 'Densímetro A' then 'ok' else 'FALHOU' end);
  reset role;

  raise exception 'RESULTADO DO TESTE (tudo desfeito):%', res;
end $$;
