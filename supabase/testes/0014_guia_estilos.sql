-- Teste da 0014 (guia de estilos). Roda como postgres; termina em RAISE EXCEPTION e desfaz tudo. Tudo "ok".
-- Vale antes ou depois da carga do texto: grava linhas de teste com guia 'TESTE' (apagadas no fim pelo rollback).
do $$
declare
  a    uuid := gen_random_uuid();
  n    int;
  txt  text;
  res  text := '';
  deu  boolean;
begin
  insert into public.guia_estilos (guia, codigo, variante, tipo, nome, conteudo, fonte) values
    ('TESTE', '21', '', 'CATEGORIA', 'IPA', '{"descricao": "Categoria"}', 'teste'),
    ('TESTE', '21B', '', 'ESTILO', 'Specialty IPA', '{"secoes": {"impressao_geral": "IG"}}', 'teste'),
    ('TESTE', '21B', 'Belgian IPA', 'ESTILO', 'Specialty IPA', '{"secoes": {"aroma": "A"}}', 'teste');

  begin
    insert into public.guia_estilos (guia, codigo, tipo, nome, fonte) values ('TESTE', '21', 'ESTILO', 'x', 'teste');
    deu := true;
  exception when check_violation then deu := false;
  end;
  res := res || format(E'\n01 código só de número é categoria: %s', case when not deu then 'ok' else 'FALHOU' end);

  -- Usuário comum logado: lê, não grava.
  insert into auth.users (id, email) values (a, 'teste-a@galiabrew.invalid');
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select count(*) into n from public.guia_estilos where guia = 'TESTE' and codigo in ('21', '21B');
  res := res || format(E'\n02 logado lê categoria, estilo e variante: %s', case when n = 3 then 'ok' else 'FALHOU (' || n || ')' end);

  select conteudo #>> '{secoes,impressao_geral}' into txt from public.guia_estilos where guia = 'TESTE' and codigo = '21B' and variante = '';
  res := res || format(E'\n03 conteúdo legível: %s', case when txt = 'IG' then 'ok' else 'FALHOU (' || coalesce(txt, '-') || ')' end);

  begin
    insert into public.guia_estilos (guia, codigo, tipo, nome, fonte) values ('TESTE', '1A', 'ESTILO', 'x', 'teste');
    deu := true;
  exception when insufficient_privilege then deu := false;
  end;
  res := res || format(E'\n04 logado não inclui: %s', case when not deu then 'ok' else 'FALHOU' end);

  begin
    update public.guia_estilos set nome = 'mudou' where guia = 'TESTE';
    deu := true;
  exception when insufficient_privilege then deu := false;
  end;
  res := res || format(E'\n05 logado não altera: %s', case when not deu then 'ok' else 'FALHOU' end);

  begin
    delete from public.guia_estilos where guia = 'TESTE';
    deu := true;
  exception when insufficient_privilege then deu := false;
  end;
  res := res || format(E'\n06 logado não apaga: %s', case when not deu then 'ok' else 'FALHOU' end);
  reset role;

  -- Anônimo: nada.
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  set local role anon;
  begin
    select count(*) into n from public.guia_estilos;
    deu := true;
  exception when insufficient_privilege then deu := false;
  end;
  res := res || format(E'\n07 anônimo não lê: %s', case when not deu then 'ok' else 'FALHOU (' || n || ')' end);
  reset role;

  -- Depois da carga (pula antes dela): 34 categorias e 123 estilos/variantes; todo estilo com impressão geral.
  select count(*) into n from public.guia_estilos where guia = 'BJCP 2021';
  if n > 0 then
    select count(*) into n from public.guia_estilos where guia = 'BJCP 2021' and tipo = 'CATEGORIA';
    res := res || format(E'\n08 carga: 34 categorias: %s', case when n = 34 then 'ok' else 'FALHOU (' || n || ')' end);
    select count(*) into n from public.guia_estilos where guia = 'BJCP 2021' and tipo = 'ESTILO';
    res := res || format(E'\n09 carga: 123 estilos e variantes: %s', case when n = 123 then 'ok' else 'FALHOU (' || n || ')' end);
    select count(*) into n from public.guia_estilos g where g.guia = 'BJCP 2021' and g.tipo = 'ESTILO'
       and coalesce(g.conteudo #>> '{secoes,impressao_geral}', '') = '';
    res := res || format(E'\n10 carga: todo estilo com impressão geral: %s', case when n = 0 then 'ok' else 'FALHOU (' || n || ')' end);
    select count(*) into n from public.estilos e where e.dono is null and e.guia = 'BJCP 2021'
       and not exists (select 1 from public.guia_estilos g where g.guia = e.guia and g.codigo = e.codigo);
    res := res || format(E'\n11 carga: estilos do catálogo sem texto (esperado: só os locais X1-X5, fora da tradução): %s', n);
  else
    res := res || E'\n08-11 carga ainda não feita: pulado';
  end if;

  raise exception 'Resultado (tudo desfeito):%', res;
end $$;
