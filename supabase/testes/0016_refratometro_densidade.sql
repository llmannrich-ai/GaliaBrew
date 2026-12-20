-- Teste da 0016 (refratômetro em densidade). Roda como postgres; termina em RAISE EXCEPTION e desfaz tudo. Tudo "ok".
do $$
declare
  a    uuid := gen_random_uuid();
  res  text := '';
begin
  insert into auth.users (id, email) values (a, 'teste-a@galiabrew.invalid');
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  begin
    insert into public.instrumentos (nome, tipo, escala, leitura_agua, fator_brix) values ('Refr. densidade', 'REFRATOMETRO', 'SG', 1.001, 1.04);
    res := res || E'\n01 refratômetro em densidade (SG) com zero 1,001: ok';
  exception when check_violation then res := res || E'\n01 refratômetro em densidade (SG): FALHOU (recusou)';
  end;
  begin
    insert into public.instrumentos (nome, tipo, escala) values ('Refr. brix', 'REFRATOMETRO', 'BRIX');
    res := res || E'\n02 refratômetro em °Brix continua: ok';
  exception when check_violation then res := res || E'\n02 refratômetro em °Brix continua: FALHOU';
  end;
  begin
    insert into public.instrumentos (nome, tipo, escala) values ('Refr. plato', 'REFRATOMETRO', 'PLATO');
    res := res || E'\n03 refratômetro em °P é recusado: FALHOU (aceitou)';
  exception when check_violation then res := res || E'\n03 refratômetro em °P é recusado: ok';
  end;
  begin
    insert into public.instrumentos (nome, tipo, escala, leitura_agua) values ('Refr. zero', 'REFRATOMETRO', 'SG', 0.5);
    res := res || E'\n04 zero em SG fora de 0,99-1,01 é recusado: FALHOU';
  exception when check_violation then res := res || E'\n04 zero em SG fora de 0,99-1,01 é recusado: ok';
  end;
  reset role;
  raise exception 'Resultado (tudo desfeito):%', res;
end $$;
