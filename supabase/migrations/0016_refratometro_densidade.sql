-- 0016_refratometro_densidade.sql — refratômetro lido na escala de DENSIDADE (20/12/2026, pedido do responsável:
-- "coloque a escala de densidade no lugar da escala de Brix" nas densidades aferidas do refratômetro).
--
-- Refratômetro de escala dupla mostra °Brix e densidade (1,050). A escala de densidade dele é o °Brix passado a SG pela
-- tabela da sacarose; o calculos.js volta ao °Brix e aplica o fator e a correção do álcool como antes. Por isso o
-- refratômetro passa a aceitar escala SG além de BRIX (°Plato continua só para densímetro). O zero na água em SG segue
-- a regra de sempre (0,99 a 1,01, constraint instrumentos_zero). Leituras antigas (cópia na receita) não mudam.
-- Uma só instrução, sem DROP de tabela/coluna: troca a constraint numa transação.

alter table public.instrumentos
  drop constraint instrumentos_refratometro_brix,
  add constraint instrumentos_refratometro_escala check (tipo <> 'REFRATOMETRO' or escala in ('BRIX', 'SG'));

comment on column public.instrumentos.escala is
  'SG (1,050), PLATO (°P) ou BRIX (°Brix). Refratômetro: SG (escala de densidade do aparelho) ou BRIX.';
