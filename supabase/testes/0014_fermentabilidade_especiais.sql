-- Teste da 0014 ("Fermentável (%)" dos maltes especiais do catálogo). Roda como postgres; termina em RAISE EXCEPTION
-- e desfaz tudo. Tudo "ok".
do $$
declare
  a    uuid := gen_random_uuid();
  f_id uuid;
  r1   uuid;
  n    int;
  txt  text;
  res  text := '';
begin
  select string_agg(v || ':' || q, ' ' order by v) into txt from (
    select fermentavel_pct::int as v, count(*) as q from public.fermentaveis
     where dono is null and extras ? 'fermentavel_regra' group by 1) x;
  res := res || format(E'\n01 160 maltes alterados por valor: %s',
    case when txt = '40:34 60:4 65:45 75:24 85:24 90:29' then 'ok' else 'FALHOU (' || coalesce(txt, '-') || ')' end);

  select string_agg(nome || '=' || fermentavel_pct::int, ' | ' order by nome) into txt from public.fermentaveis
   where dono is null and nome in ('Weyermann Carafa Tipo 2', 'Weyermann Caramunich Tipo 3', 'Weyermann Carapils',
                                    'Weyermann Malte Melanoidina', 'Weyermann Malte Pilsner', 'Lactose (Açúcar do Leite)');
  res := res || format(E'\n02 exemplos (Carafa 40, Caramunich III 65, Carapils 85, Melanoidina 90, Pilsner 100, lactose 0): %s',
    case when txt = 'Lactose (Açúcar do Leite)=0 | Weyermann Carafa Tipo 2=40 | Weyermann Caramunich Tipo 3=65 | '
                 || 'Weyermann Carapils=85 | Weyermann Malte Melanoidina=90 | Weyermann Malte Pilsner=100'
         then 'ok' else 'FALHOU (' || coalesce(txt, '-') || ')' end);

  select count(*) into n from public.fermentaveis
   where dono is null and tipo = 'GRAO' and cor_srm >= 20 and fermentavel_pct = 100;
  res := res || format(E'\n03 nenhum grão do catálogo com 20 SRM ou mais ficou em 100: %s', case when n = 0 then 'ok' else 'FALHOU (' || n || ')' end);

  select count(*) into n from public.fermentaveis
   where dono is null and (tipo <> 'GRAO' or grupo in ('BASE', 'FLOCO', 'DEFUMADO')) and extras ? 'fermentavel_regra';
  res := res || format(E'\n04 base, flocos, defumados e não-grãos não mudaram: %s', case when n = 0 then 'ok' else 'FALHOU (' || n || ')' end);

  select id into f_id from public.fermentaveis where dono is null and nome = 'Weyermann Carafa Tipo 2';

  -- Usuário comum: a receita copia o valor novo do catálogo (gatilho receita_fermentaveis_copiar, regra 5).
  insert into auth.users (id, email) values (a, 'teste-a@galiabrew.invalid');
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  r1 := public.salvar_receita(jsonb_build_object('nome', 'Lote',
    'fermentaveis', jsonb_build_array(jsonb_build_object('fermentavel_id', f_id, 'quantidade_kg', 0.25, 'etapa', 'MOSTURA'))));
  select nome || ' · ' || fermentavel_pct::int into txt from public.receita_fermentaveis where receita_id = r1;
  res := res || format(E'\n05 receita copia o Carafa com 40: %s',
    case when txt = 'Weyermann Carafa Tipo 2 · 40' then 'ok' else 'FALHOU (' || coalesce(txt, '-') || ')' end);
  reset role;

  raise exception 'RESULTADO DO TESTE (tudo desfeito):%', res;
end $$;
