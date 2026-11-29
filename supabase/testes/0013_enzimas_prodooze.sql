-- Teste da 0013 (enzimas Prodooze no catálogo de outros). Roda como postgres; termina em RAISE EXCEPTION e desfaz tudo.
-- Tudo "ok".
do $$
declare
  a    uuid := gen_random_uuid();
  o_id uuid;
  r1   uuid;
  n    int;
  txt  text;
  res  text := '';
begin
  select count(*) into n from public.outros where dono is null and extras ->> 'produtor' = 'Prodooze';
  res := res || format(E'\n01 seis enzimas Prodooze no catálogo: %s', case when n = 6 then 'ok' else 'FALHOU (' || n || ')' end);

  select count(*) into n from public.outros where dono is null and extras ->> 'produtor' = 'Prodooze'
     and tipo = 'OUTRO' and uso_para ilike 'Enzima de %' and length(notas) > 80 and extras ? 'fonte'
     and extras ->> 'etapa' in ('MOSTURA', 'FERMENTACAO') and extras ->> 'unidade' in ('G', 'ML')
     and extras -> 'dose' ->> 'por' in ('KG_MOSTURA', 'HL')
     and (extras -> 'dose' ->> 'min')::numeric > 0 and (extras -> 'dose' ->> 'max')::numeric >= (extras -> 'dose' ->> 'min')::numeric
     and extras ->> 'url' like 'https://%';
  res := res || format(E'\n02 campos completos (uso, notas, fonte, etapa, unidade, dose, link): %s', case when n = 6 then 'ok' else 'FALHOU (' || n || ')' end);

  select string_agg(nome || '=' || (extras ->> 'etapa'), ' | ' order by nome) into txt from public.outros
   where dono is null and nome in ('Enzima Prodooze PLUS', 'Enzima Prodooze REDUX');
  res := res || format(E'\n03 PLUS na mostura, REDUX na fermentação: %s',
    case when txt = 'Enzima Prodooze PLUS=MOSTURA | Enzima Prodooze REDUX=FERMENTACAO' then 'ok' else 'FALHOU (' || coalesce(txt, '-') || ')' end);

  select id into o_id from public.outros where dono is null and nome = 'Enzima Prodooze PLUS';

  -- Usuário comum: enxerga o catálogo, não grava nele, e a receita copia nome e tipo (regra 5).
  insert into auth.users (id, email) values (a, 'teste-a@galiabrew.invalid');
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select count(*) into n from public.outros where extras ->> 'produtor' = 'Prodooze';
  res := res || format(E'\n04 usuário comum lê as 6: %s', case when n = 6 then 'ok' else 'FALHOU (' || n || ')' end);

  update public.outros set nome = 'X' where id = o_id;
  get diagnostics n = row_count;
  res := res || format(E'\n05 usuário comum não altera o catálogo: %s', case when n = 0 then 'ok' else 'FALHOU (' || n || ')' end);

  r1 := public.salvar_receita(jsonb_build_object('nome', 'Lote',
    'outros', jsonb_build_array(jsonb_build_object('outro_id', o_id, 'quantidade', 1.5, 'unidade', 'G', 'etapa', 'MOSTURA'))));
  select nome || ' · ' || tipo || ' · ' || etapa into txt from public.receita_outros where receita_id = r1;
  res := res || format(E'\n06 receita copia a enzima: %s',
    case when txt = 'Enzima Prodooze PLUS · OUTRO · MOSTURA' then 'ok' else 'FALHOU (' || coalesce(txt, '-') || ')' end);
  reset role;

  raise exception 'RESULTADO DO TESTE (tudo desfeito):%', res;
end $$;
