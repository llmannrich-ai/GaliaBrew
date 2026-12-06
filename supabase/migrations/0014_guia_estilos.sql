-- 0014_guia_estilos.sql — texto do guia de estilos (BJCP 2021 em português) para a janela "guia do estilo".
-- 06/12/2026, pedido do responsável: informação de referência ao escolher o estilo da receita, aberta por um botão de
-- maximizar na busca de estilo e no cartão do estilo da receita.
--
-- Fonte: tradução OFICIAL para o português do Brasil do Guia de Estilos BJCP 2021 (v1.1, 01/09/2023), publicada no
-- site do BJCP (bjcp-2021-pt-br-1.1.pdf). Uma linha por categoria (codigo = '21', tipo CATEGORIA), por estilo
-- (codigo = '21B', variante '') e por variante dentro de um estilo (21B Belgian IPA..., 27A Kellerbier...).
--
-- O TEXTO NÃO ESTÁ NO REPOSITÓRIO (o repositório é público e o BJCP não permite republicar o guia em outro site):
-- esta migração só cria a tabela; a carga é feita à parte, pelo leitor do PDF, gravando como postgres.
-- Uso no app exige (termos do BJCP): aviso na própria tela de que o guia é usado com permissão do BJCP,
-- "Copyright 2021, Beer Judge Certification Program, Inc.", e de que a versão atual está em www.bjcp.org; app gratuito.
--
-- conteudo (jsonb): { descricao (categoria), intro, secoes { impressao_geral, aroma, aparencia, sabor, sensacao_boca,
-- comentarios, historia, ingredientes, comparacao, inscricao, exemplos }, estatisticas { og, fg, ibu, srm, abv: [min, max]
-- como no texto, nota }, atributos [..], ultima_revisao }.
-- Acesso: leitura por qualquer logado; ninguém grava pela API (só postgres/service_role).

create table public.guia_estilos (
  guia      text not null,
  codigo    text not null check (codigo ~ '^[0-9]{1,2}[A-Z]?$'),
  variante  text not null default '',
  tipo      text not null check (tipo in ('CATEGORIA', 'ESTILO')),
  nome      text not null check (length(trim(nome)) > 0),
  ordem     int  not null default 0,
  conteudo  jsonb not null default '{}'::jsonb,
  fonte     text not null,
  criado_em timestamptz not null default now(),
  primary key (guia, codigo, variante),
  check ((tipo = 'CATEGORIA') = (codigo ~ '^[0-9]{1,2}$'))
);

comment on table public.guia_estilos is
  'Texto do guia de estilos (BJCP 2021, tradução oficial pt-BR). Copyright 2021, Beer Judge Certification Program, Inc. Versão atual em www.bjcp.org.';

alter table public.guia_estilos enable row level security;

create policy guia_estilos_ler on public.guia_estilos for select to authenticated using (true);

revoke all on public.guia_estilos from public, anon, authenticated;
grant select on public.guia_estilos to authenticated;
