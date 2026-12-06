-- Nomes em português nos maltes e lúpulos das receitas JÁ GRAVADAS (06/12/2026, pedido do responsável).
-- A 0012 traduziu só o catálogo; as receitas guardam CÓPIA do nome (regra 5), então as antigas (inclusive as 102
-- importadas do Brewfather) seguiam em inglês. Exceção à regra 5 aprovada pelo responsável: só o NOME muda; rendimento,
-- cor, alfa, quantidades etc. ficam iguais, logo nenhum cálculo (OG, IBU, cor) muda.
--
-- Rodar UMA vez pelo MCP do Supabase (papel postgres) ou no SQL Editor do painel, fora das migrações: é dado.
-- Rodar de novo: para no "create table" (a cópia já existe) e a transação não grava nada.
--
-- Regra da troca (nome comparado sem diferença de maiúsculas e de espaços repetidos):
--   1) item LIGADO a um item do catálogo (fermentavel_id / lupulo_id) cujo nome em inglês (extras.nome_original) é o
--      nome da receita → nome atual do catálogo;
--   2) item SEM ligação (importadas) cujo nome é exatamente o nome em inglês de UM nome do catálogo → esse nome.
--      Nome em inglês que leva a dois nomes diferentes em português não é trocado.
--   Nome que não é igual a nenhum nome do catálogo (ex.: grafias próprias do Brewfather) fica como está: a consulta 3
--   lista o que sobrou, para decidir caso a caso.
-- receitas.atualizado_em não muda (o gatilho de data é só em receitas).
-- Cópia do que mudou em bkp.traducao_ingredientes_20261206 (schema fora da API), para o DESFAZER no fim.

-- 1) PRÉVIA (não grava): o que vai mudar.
with mf as (
  select lower(regexp_replace(btrim(extras->>'nome_original'), '\s+', ' ', 'g')) as chave, min(nome) as nome_pt
    from public.fermentaveis where dono is null and extras ? 'nome_original'
   group by 1 having count(distinct nome) = 1),
ml as (
  select lower(regexp_replace(btrim(extras->>'nome_original'), '\s+', ' ', 'g')) as chave, min(nome) as nome_pt
    from public.lupulos where dono is null and extras ? 'nome_original'
   group by 1 having count(distinct nome) = 1)
select 'fermentavel' as parte, rf.nome as antigo, coalesce(f.nome, mf.nome_pt) as novo, count(*) as itens
  from public.receita_fermentaveis rf
  left join public.fermentaveis f on f.id = rf.fermentavel_id and f.dono is null
       and lower(regexp_replace(btrim(f.extras->>'nome_original'), '\s+', ' ', 'g'))
         = lower(regexp_replace(btrim(rf.nome), '\s+', ' ', 'g'))
  left join mf on rf.fermentavel_id is null and mf.chave = lower(regexp_replace(btrim(rf.nome), '\s+', ' ', 'g'))
 where coalesce(f.nome, mf.nome_pt) is not null and coalesce(f.nome, mf.nome_pt) <> rf.nome
 group by 1, 2, 3
union all
select 'lupulo', rl.nome, coalesce(l.nome, ml.nome_pt), count(*)
  from public.receita_lupulos rl
  left join public.lupulos l on l.id = rl.lupulo_id and l.dono is null
       and lower(regexp_replace(btrim(l.extras->>'nome_original'), '\s+', ' ', 'g'))
         = lower(regexp_replace(btrim(rl.nome), '\s+', ' ', 'g'))
  left join ml on rl.lupulo_id is null and ml.chave = lower(regexp_replace(btrim(rl.nome), '\s+', ' ', 'g'))
 where coalesce(l.nome, ml.nome_pt) is not null and coalesce(l.nome, ml.nome_pt) <> rl.nome
 group by 1, 2, 3
 order by 1, 2;

-- 2) TROCA (grava, numa transação; confere a contagem antes do commit).
begin;
create schema if not exists bkp;
revoke all on schema bkp from public, anon, authenticated;

create table bkp.traducao_ingredientes_20261206 as
with mf as (
  select lower(regexp_replace(btrim(extras->>'nome_original'), '\s+', ' ', 'g')) as chave, min(nome) as nome_pt
    from public.fermentaveis where dono is null and extras ? 'nome_original'
   group by 1 having count(distinct nome) = 1),
ml as (
  select lower(regexp_replace(btrim(extras->>'nome_original'), '\s+', ' ', 'g')) as chave, min(nome) as nome_pt
    from public.lupulos where dono is null and extras ? 'nome_original'
   group by 1 having count(distinct nome) = 1)
select 'fermentavel'::text as parte, rf.id, rf.nome as antigo, coalesce(f.nome, mf.nome_pt) as novo
  from public.receita_fermentaveis rf
  left join public.fermentaveis f on f.id = rf.fermentavel_id and f.dono is null
       and lower(regexp_replace(btrim(f.extras->>'nome_original'), '\s+', ' ', 'g'))
         = lower(regexp_replace(btrim(rf.nome), '\s+', ' ', 'g'))
  left join mf on rf.fermentavel_id is null and mf.chave = lower(regexp_replace(btrim(rf.nome), '\s+', ' ', 'g'))
 where coalesce(f.nome, mf.nome_pt) is not null and coalesce(f.nome, mf.nome_pt) <> rf.nome
union all
select 'lupulo', rl.id, rl.nome, coalesce(l.nome, ml.nome_pt)
  from public.receita_lupulos rl
  left join public.lupulos l on l.id = rl.lupulo_id and l.dono is null
       and lower(regexp_replace(btrim(l.extras->>'nome_original'), '\s+', ' ', 'g'))
         = lower(regexp_replace(btrim(rl.nome), '\s+', ' ', 'g'))
  left join ml on rl.lupulo_id is null and ml.chave = lower(regexp_replace(btrim(rl.nome), '\s+', ' ', 'g'))
 where coalesce(l.nome, ml.nome_pt) is not null and coalesce(l.nome, ml.nome_pt) <> rl.nome;

update public.receita_fermentaveis x set nome = b.novo
  from bkp.traducao_ingredientes_20261206 b where b.parte = 'fermentavel' and x.id = b.id;
update public.receita_lupulos x set nome = b.novo
  from bkp.traducao_ingredientes_20261206 b where b.parte = 'lupulo' and x.id = b.id;

select parte, count(*) as itens, count(distinct antigo) as nomes from bkp.traducao_ingredientes_20261206 group by 1;
commit;

-- 3) O QUE SOBROU EM INGLÊS (nome da receita que não é igual a nenhum nome do catálogo), do mais usado ao menos.
select rf.nome, count(*) as itens, count(distinct rf.receita_id) as receitas
  from public.receita_fermentaveis rf
 where not exists (select 1 from public.fermentaveis f where f.nome = rf.nome)
 group by 1 order by 2 desc, 1;

-- DESFAZER (volta exatamente o nome de antes, item a item):
-- update public.receita_fermentaveis x set nome = b.antigo
--   from bkp.traducao_ingredientes_20261206 b where b.parte = 'fermentavel' and x.id = b.id;
-- update public.receita_lupulos x set nome = b.antigo
--   from bkp.traducao_ingredientes_20261206 b where b.parte = 'lupulo' and x.id = b.id;
