-- 0015_instrumentos.sql — instrumentos de medição de densidade (densímetros, refratômetros, densímetros digitais).
-- 20/12/2026, pedido do responsável: "controle das densidades aferidas nos diferentes métodos (refratômetro e os
-- densímetros que eu tenho), com cadastro dos equipamentos de aferição pelo próprio usuário".
--
-- Instrumento é SEMPRE particular (como equipamentos): cada pessoa cadastra os seus. As LEITURAS ficam na receita
-- (receitas.extras.medicoes, gravadas pelo salvar_receita de sempre) com a CÓPIA dos dados do instrumento no momento
-- da leitura (regra 5): recalibrar o instrumento depois não muda leitura antiga sem a pessoa pedir.
--
-- Unidades (regra 4): a leitura do instrumento fica na escala dele (SG, °P ou °Brix), porque é o que a pessoa lê na
-- haste/visor; a conversão para SG é do calculos.js. Temperatura em °C.
--   escala            SG (1,050), PLATO (°P) ou BRIX (°Brix). Refratômetro é sempre BRIX.
--   temp_calibracao_c temperatura de calibração do densímetro (a haste traz: 20 °C ou 15,56 °C = 60 °F). Nula = 20.
--   compensa_temperatura  o próprio aparelho corrige a temperatura (digital, refratômetro ATC): não aplicar a correção.
--   leitura_agua      o que o instrumento lê em água destilada na temperatura de calibração (zero). SG: ~1,000;
--                     °P/°Brix: ~0. Nula = sem correção de zero. Descontado de toda leitura.
--   fator_brix        fator do refratômetro (°Brix do mosto ÷ °P real; usual 1,02-1,06). Nulo = 1,04.

create table public.instrumentos (
  id                   uuid primary key default gen_random_uuid(),
  dono                 uuid not null references auth.users (id) on delete cascade default auth.uid(),
  nome                 text not null check (length(trim(nome)) between 1 and 80),
  tipo                 text not null default 'DENSIMETRO' check (tipo in ('DENSIMETRO', 'REFRATOMETRO', 'DIGITAL')),
  escala               text not null default 'SG' check (escala in ('SG', 'PLATO', 'BRIX')),
  temp_calibracao_c    numeric check (temp_calibracao_c between 0 and 40),
  compensa_temperatura boolean not null default false,
  leitura_agua         numeric,
  fator_brix           numeric check (fator_brix between 0.85 and 1.25),
  ativo                boolean not null default true,
  notas                text check (length(notas) <= 4000),
  extras               jsonb not null default '{}'::jsonb,
  criado_em            timestamptz not null default now(),
  atualizado_em        timestamptz not null default now(),
  constraint instrumentos_refratometro_brix check (tipo <> 'REFRATOMETRO' or escala = 'BRIX'),
  constraint instrumentos_zero check (leitura_agua is null
    or (escala = 'SG' and leitura_agua between 0.99 and 1.01)
    or (escala <> 'SG' and leitura_agua between -3 and 3))
);

comment on table public.instrumentos is
  'Instrumentos de medição de densidade do usuário (sempre particular). Leituras ficam em receitas.extras.medicoes com cópia destes dados.';

create index instrumentos_dono on public.instrumentos (dono);

create trigger instrumentos_atualizado_em before update on public.instrumentos
  for each row execute function public.tocar_atualizado_em();

alter table public.instrumentos enable row level security;
create policy instrumentos_ler on public.instrumentos for select to authenticated
  using (dono = (select auth.uid()));
create policy instrumentos_incluir on public.instrumentos for insert to authenticated
  with check (dono = (select auth.uid()));
create policy instrumentos_editar on public.instrumentos for update to authenticated
  using (dono = (select auth.uid())) with check (dono = (select auth.uid()));
create policy instrumentos_excluir on public.instrumentos for delete to authenticated
  using (dono = (select auth.uid()));

revoke all on public.instrumentos from anon, authenticated;
grant select, insert, update, delete on public.instrumentos to authenticated;
