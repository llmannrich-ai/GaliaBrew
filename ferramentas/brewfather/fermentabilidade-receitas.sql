-- "Fermentável (%)" dos maltes especiais nas receitas JÁ GRAVADAS (20/12/2026, pedido do responsável: "atualiza as
-- receitas antigas também"). A 0014 mudou só o catálogo; as receitas guardam CÓPIA do valor (regra 5) e as 102
-- importadas do Brewfather vinham com 100 em tudo. Exceção à regra 5 aprovada pelo responsável: só fermentavel_pct.
--
-- RODADO em 20/12/2026 pelo MCP (papel postgres), em passos separados: cópia (create table ... as select já filtrado,
-- sem delete/revoke: o MCP pede confirmação para eles e ela não chega ao responsável) e depois o update dos itens.
-- O schema bkp não é lido por anon/authenticated (conferido). Os números da lista (passo calc) também foram
-- regravados no mesmo dia (80 receitas; atualizado_em igual à cópia, gatilho de data desligado só na transação).
-- Rodar de novo: para no "create table" (a cópia já existe) e a transação não grava nada.
--
-- Regra (a mesma da 0014, aplicada pelo nome e pela cor gravados na receita, que não tem a coluna grupo):
--   só tipo GRAO com fermentavel_pct = 100 (valor escolhido à mão não é tocado);
--   item LIGADO ao catálogo com regra da 0014 → valor do catálogo; ligado sem regra → fica;
--   sem ligação: Carafa / Black Swaen → torrado; nome de caramelo/cristal (crystal, caramel, Special B, Special "W",
--   Carapils, Carafoam, Cara...) → caramelo; Roast/Chocolate/Black/Patent... com 100 SRM ou mais → torrado;
--   200 SRM ou mais → torrado; 20 SRM ou mais → especial.
--   Caramelo < 20 SRM 85 · 20-59 75 · ≥ 60 65; torrado < 200 SRM 60 · ≥ 200 40; especial 90.
-- Resultado de 20/12/2026: 162 itens em 80 receitas (40%: 38 · 65%: 66 · 75%: 4 · 85%: 5 · 90%: 49). Special "W"
-- (206 SRM) é caramelo (65), não torrado. "Blumenauer I" (47 SRM, malte desconhecido) entrou como especial (90).
-- O "Roasted Barley - Capped mash" que já estava em 0 não mudou.
--
-- Números da lista (receitas.fg_calc / abv_calc_pct): o portal só os regrava ao salvar. Na mesma transação foram
-- regravados com o calculos.js (receitas exportadas, recalculadas no Node; antes, conferido que o recálculo com os
-- valores ANTIGOS dava a FG gravada nas 80). Gatilho de data desligado só na transação: atualizado_em não muda.
-- Efeito: FG mediana +0,0012 (máx. +0,0089, RIS nº 62); ABV mediana −0,16 (máx. −1,19).
-- Cópia do que mudou em bkp.fermentabilidade_*_20261220 (schema fora da API), para o DESFAZER no fim.

-- 1) PRÉVIA (não grava).
with base as (
  select rf.id, rf.receita_id, rf.nome, rf.cor_srm, rf.fermentavel_id, lower(rf.nome) as n,
         cat.fermentavel_pct as pct_cat, cat.extras ? 'fermentavel_regra' as cat_regra
    from public.receita_fermentaveis rf
    left join public.fermentaveis cat on cat.id = rf.fermentavel_id
   where rf.tipo = 'GRAO' and rf.fermentavel_pct = 100
), fam as (
  select b.*,
    case
      when b.fermentavel_id is not null and b.cat_regra then 'CATALOGO'
      when b.fermentavel_id is not null then null
      when b.n ~ 'carafa' or (b.n ~ 'black swaen' and b.n !~ 'biscuit') then 'TORRADO'
      when b.n ~ '(gold swaen|crystal|caramel|cristal|special ?b|special ?"?w|carapils|carafoam|cara ?body|dextrin|\mcara)'
        then 'CARAMELO'
      when b.n !~ 'biscuit' and b.cor_srm >= 100
       and b.n ~ '(roast|torrad|chocolate|black|preto|patent|coffee|caf[eé]|midnight)' then 'TORRADO'
      when b.cor_srm >= 200 then 'TORRADO'
      when b.cor_srm >= 20 then 'ESPECIAL'
    end as familia
  from base b
), novo as (
  select f.*,
    case f.familia
      when 'CATALOGO' then f.pct_cat
      when 'CARAMELO' then case when f.cor_srm < 20 then 85 when f.cor_srm < 60 then 75 else 65 end
      when 'TORRADO' then case when f.cor_srm < 200 then 60 else 40 end
      when 'ESPECIAL' then 90
    end as pct
  from fam f where f.familia is not null
)
select familia, nome, round(cor_srm) as srm, pct::int, count(*) as itens
  from novo where pct is not null and pct <> 100
 group by 1, 2, 3, 4 order by 4, 1, 2;

-- 2) TROCA (numa transação). Os números da lista entraram como valores calculados fora (passo "calc" abaixo).
begin;
create schema if not exists bkp;
revoke all on schema bkp from public, anon, authenticated;
create table bkp.fermentabilidade_itens_20261220 as
with base as (
  select rf.id, rf.receita_id, rf.fermentavel_pct, rf.cor_srm, rf.fermentavel_id, lower(rf.nome) as n,
         cat.fermentavel_pct as pct_cat, cat.extras ? 'fermentavel_regra' as cat_regra
    from public.receita_fermentaveis rf
    left join public.fermentaveis cat on cat.id = rf.fermentavel_id
   where rf.tipo = 'GRAO' and rf.fermentavel_pct = 100
), fam as (
  select b.*,
    case
      when b.fermentavel_id is not null and b.cat_regra then 'CATALOGO'
      when b.fermentavel_id is not null then null
      when b.n ~ 'carafa' or (b.n ~ 'black swaen' and b.n !~ 'biscuit') then 'TORRADO'
      when b.n ~ '(gold swaen|crystal|caramel|cristal|special ?b|special ?"?w|carapils|carafoam|cara ?body|dextrin|\mcara)'
        then 'CARAMELO'
      when b.n !~ 'biscuit' and b.cor_srm >= 100
       and b.n ~ '(roast|torrad|chocolate|black|preto|patent|coffee|caf[eé]|midnight)' then 'TORRADO'
      when b.cor_srm >= 200 then 'TORRADO'
      when b.cor_srm >= 20 then 'ESPECIAL'
    end as familia
  from base b
)
select f.id, f.receita_id, f.fermentavel_pct as pct_antigo,
       case f.familia
         when 'CATALOGO' then f.pct_cat
         when 'CARAMELO' then case when f.cor_srm < 20 then 85 when f.cor_srm < 60 then 75 else 65 end
         when 'TORRADO' then case when f.cor_srm < 200 then 60 else 40 end
         when 'ESPECIAL' then 90
       end as pct_novo
  from fam f
 where f.familia is not null;
delete from bkp.fermentabilidade_itens_20261220 where pct_novo is null or pct_novo = 100;

create table bkp.fermentabilidade_receitas_20261220 as
select r.id, r.fg_calc, r.abv_calc_pct, r.atualizado_em
  from public.receitas r
 where r.id in (select receita_id from bkp.fermentabilidade_itens_20261220);

update public.receita_fermentaveis rf set fermentavel_pct = b.pct_novo
  from bkp.fermentabilidade_itens_20261220 b where b.id = rf.id;

-- calc: create temp table calc_novo (id uuid, fg_calc numeric, abv_calc_pct numeric) on commit drop;
--       insert into calc_novo values (...);  -- 80 linhas do calculos.js
--       alter table public.receitas disable trigger receitas_atualizado_em;
--       update public.receitas r set fg_calc = c.fg_calc, abv_calc_pct = c.abv_calc_pct from calc_novo c where c.id = r.id;
--       alter table public.receitas enable trigger receitas_atualizado_em;
commit;

-- 3) DESFAZER (se precisar).
-- begin;
-- update public.receita_fermentaveis rf set fermentavel_pct = b.pct_antigo
--   from bkp.fermentabilidade_itens_20261220 b where b.id = rf.id;
-- alter table public.receitas disable trigger receitas_atualizado_em;
-- update public.receitas r set fg_calc = b.fg_calc, abv_calc_pct = b.abv_calc_pct, atualizado_em = b.atualizado_em
--   from bkp.fermentabilidade_receitas_20261220 b where b.id = r.id;
-- alter table public.receitas enable trigger receitas_atualizado_em;
-- commit;
