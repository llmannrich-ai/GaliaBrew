-- 0014_fermentabilidade_especiais.sql — catálogo do sistema (dono nulo): "Fermentável (%)" dos maltes especiais.
-- 20/12/2026, pedido do responsável ("por que o Carafa é 100% fermentável?"). Só UPDATE de dados; nada é apagado.
--
-- O que o campo quer dizer no calculos.js: a parte do extrato do malte que a levedura fermenta NA MESMA atenuação
-- do resto do mosto; o restante fica inteiro na FG (como a lactose, 0%). Até aqui todo malte do catálogo tinha 100%
-- (o Brewtarget não traz o dado e a 0009 gravou 100 fixo), ou seja: Carafa fermentando igual ao Pilsner.
--
-- O que se sabe (pesquisa de 20/12/2026; nenhum fabricante publica fermentabilidade, por isso são estimativas):
--  * Cristal/caramelo em infusão sozinho: atenuação aparente ~50% (claro, C10) e ~38-40% (C40 a C120), contra ~75-80%
--    do mosto de malte base (BYO "Fermentability": 40-60%; testes caseiros publicados na HomeBrewTalk/beertech).
--  * Cristal MOSTURADO com malte base (o caso das receitas): metade cristal, metade base deu 67-75% contra 80% do só
--    base → o extrato do cristal fermenta ~70-90% do que fermenta o do base, menos quanto mais escuro.
--  * Torrados (chocolate, preto, Carafa, cevada torrada): mosto deles atenua ~25-30% → ~30-40% do base; o malte
--    preto quase não tem extrato fermentável.
--  * Castro, Affonso e Lehman (Fermentation 7:137, 2021): 20% de cristal ou de Victory (biscoito) no lugar do base
--    baixou os açúcares fermentáveis e o ABV de forma significativa; a queda de atenuação fica em ~1-10%.
--
-- Valores escolhidos (relativos ao malte base, que fica 100), por família e cor (SRM, como gravado no banco):
--   Caramelo/cristal e dextrina (Carapils, Carafoam, Cara Body, Gold Swaen...): < 20 SRM 85 · 20-59 SRM 75 · ≥ 60 SRM 65
--   Torrado (grupo TORRADO, Carafa, Black Swaen, ou ≥ 200 SRM fora da família caramelo): < 200 SRM 60 · ≥ 200 SRM 40
--   Outros grãos de 20 SRM ou mais (melanoidina, biscoito, âmbar, aromático, abbey, trigo torrado escuro): 90
--   Malte base, claros, flocos, adjuntos, defumados, acidificado: continuam 100.
-- Conferência: 20% de cristal 60L → atenuação ~5% menor; 10% de torrado numa stout → ~6% menor (dentro dos 1-10%).
--
-- Só muda quem ainda está com 100 (valor escolhido à mão não é tocado). Receitas já gravadas NÃO mudam: guardam a
-- cópia do valor (regra 5); só o malte adicionado daqui em diante vem com o valor novo. A regra aplicada fica em
-- extras.fermentavel_regra. Nome testado no nome em português E no original (extras.nome_original, desde a 0012).
-- Contagem esperada (catálogo de 20/12/2026): 160 maltes alterados (85: 24 · 75: 24 · 65: 45 · 90: 29 · 60: 4 · 40: 34).

with c as (
  select f.id, f.cor_srm,
         lower(f.nome || ' ' || coalesce(f.extras ->> 'nome_original', '')) as n,
         f.grupo
  from public.fermentaveis f
  where f.dono is null and f.tipo = 'GRAO' and f.fermentavel_pct = 100
), fam as (
  select c.*,
         case
           when c.grupo = 'TORRADO' or c.n ~ 'carafa' or (c.n ~ 'black swaen' and c.n !~ 'biscuit') then 'TORRADO'
           when c.grupo = 'CARAMELO'
             or c.n ~ '(gold swaen|crystal|caramel|cristal|special b|carapils|carafoam|cara ?body|dextrin|\mcara)'
             then 'CARAMELO'
           when c.cor_srm >= 200 then 'TORRADO'
           when c.cor_srm >= 20 then 'ESPECIAL'
         end as familia
  from c
), novo as (
  select fam.id,
         case fam.familia
           when 'CARAMELO' then case when fam.cor_srm < 20 then 85 when fam.cor_srm < 60 then 75 else 65 end
           when 'TORRADO' then case when fam.cor_srm < 200 then 60 else 40 end
           when 'ESPECIAL' then 90
         end as pct,
         fam.familia
  from fam
  where fam.familia is not null
)
update public.fermentaveis f
set fermentavel_pct = novo.pct,
    extras = f.extras || jsonb_build_object('fermentavel_regra',
      '0014: ' || lower(novo.familia) || ' ' || novo.pct || '% (estimativa por família e cor; ver a migração)')
from novo
where f.id = novo.id;
