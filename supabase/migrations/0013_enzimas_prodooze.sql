-- 0013_enzimas_prodooze.sql — catálogo do sistema (dono nulo): enzimas da linha Prodooze em "Outros ingredientes".
-- 29/11/2026, pedido do responsável (usa o Prodooze PLUS na mostura).
--
-- Linha Prodooze (enzimas em frasco de 30 g vendidas nas lojas brasileiras): PLUS, ALFA, AMG, BG, REDUX e NOLO.
-- De onde vêm os dados: descrição e dose do fabricante como as lojas publicam (o NOLO cita a ficha técnica oficial);
-- o site prodooze.net e as lojas não abriram deste ambiente: dados levantados pela busca, não por ficha lida. Por
-- isso o selo é "Genérico" (fontes.js), não "Fabricante". Lojas divergem em algumas doses: entra a faixa mais citada,
-- com aviso nas notas para conferir o rótulo. Notas curtas próprias, em português.
-- Tipo OUTRO (o CHECK não tem "enzima"; mudar o CHECK exigiria drop de constraint em duas tabelas). O uso diz que é
-- enzima e a busca acha por "enzima", "amilase", "glucanase", "ALDC"...
-- extras: etapa (onde entra na receita), unidade e dose = { por: KG_MOSTURA | HL, min, max } — o editor usa os três
-- ao adicionar (etapa e unidade) e para a quantidade inicial da roleta (presetOutro no faixas.js). Sem coluna nova.
-- Contagem esperada: 6 itens.

insert into public.outros (dono, nome, tipo, uso_para, notas, extras)
select null, v.nome, 'OUTRO', v.uso, v.nota,
       jsonb_build_object('fonte', 'Descrição e dose do fabricante publicadas por lojas brasileiras, consultadas em 29/11/2026',
                          'produtor', 'Prodooze', 'etapa', v.etapa, 'unidade', v.unidade,
                          'dose', jsonb_build_object('por', v.por, 'min', v.dmin::numeric, 'max', v.dmax::numeric))
       || case when v.url is null then '{}'::jsonb else jsonb_build_object('url', v.url) end
from (values
  ('Enzima Prodooze PLUS', 'Enzima de mostura: beta-glucanase, alfa-amilase e protease neutra',
   'Blend para a mostura: ajuda a conversão do amido, solta nitrogênio para a levedura, baixa a viscosidade e melhora a extração. Indicada com muito adjunto (trigo, aveia, cevada não maltada), cervejas fortes e malte pouco modificado. Entra no início da mostura. Dose: 100 a 500 g por tonelada de malte (1 a 5 g para 10 kg); cevada não maltada 1 a 2 kg/t. Guardar abaixo de 20 °C.',
   'MOSTURA', 'G', 'KG_MOSTURA', 0.1, 0.5, 'https://prodooze.net/ingrediente/prodooze-plus/'),
  ('Enzima Prodooze ALFA', 'Enzima de mostura: alfa-amilase (adjuntos)',
   'Alfa-amilase: liquefaz o amido e baixa a viscosidade; para mostura com adjunto (milho, arroz, mandioca). Dose: 50 a 200 mL por tonelada de cereal (malte + adjunto); outra loja cita 100 a 600 mL por tonelada só do adjunto. Conferir o rótulo.',
   'MOSTURA', 'ML', 'KG_MOSTURA', 0.05, 0.2, 'https://estacaobrewshop.com.br/produtos/enzima-prodooze-alfa-frasco-30gr-alfa-amilase/'),
  ('Enzima Prodooze AMG', 'Enzima de mostura: glucoamilase (mais atenuação)',
   'Glucoamilase: quebra dextrinas em açúcar fermentável; cerveja mais seca e de FG baixa (Brut IPA, light). Temperatura ótima 60 °C. Dose: 0,25 a 1,2 mL por kg de malte (250 a 1.200 mL/t). A FG calculada não considera a enzima.',
   'MOSTURA', 'ML', 'KG_MOSTURA', 0.25, 1.2, 'https://estacaobrewshop.com.br/produtos/enzima-prodooze-amg-frasco-30gr/'),
  ('Enzima Prodooze BG', 'Enzima de mostura: beta-glucanase (filtração)',
   'Beta-glucanase: quebra os beta-glucanos; mosto menos viscoso, lavagem e filtração mais fáceis (trigo, aveia, centeio). Entra no início da mostura. Dose: 0,2 a 0,3 g por kg de malte (uma loja cita 3 a 5 gotas por kg).',
   'MOSTURA', 'G', 'KG_MOSTURA', 0.2, 0.3, 'https://estacaobrewshop.com.br/produtos/enzima-prodooze-bg-frasco-30gr-beta-glucanase/'),
  ('Enzima Prodooze REDUX', 'Enzima de fermentação: ALDC (reduz o diacetil)',
   'Acetolactato descarboxilase (ALDC): evita a formação de diacetil e encurta a maturação. Entra no mosto resfriado, antes de inocular a levedura. Dose: 0,5 a 1,0 g por hL de mosto a 12 °P (mais em mosto denso ou com dry hop).',
   'FERMENTACAO', 'G', 'HL', 0.5, 1.0, 'https://www.bhbrew.com.br/prodooze-redux'),
  ('Enzima Prodooze NOLO', 'Enzima de mostura: transglucosidase (sem/baixo álcool)',
   'Transglucosidase: transforma açúcar fermentável em não fermentável; menos álcool e menos dulçor, para cerveja sem álcool ou de baixo teor. Dose (ficha técnica do fabricante): 2 a 4 kg por tonelada de matéria-prima. A OG/FG calculadas não consideram a enzima.',
   'MOSTURA', 'G', 'KG_MOSTURA', 2, 4, 'https://prodooze.net/wp-content/uploads/2026/06/Prodooze-NOLO-Ficha-Tecnica.pdf')
) as v(nome, uso, nota, etapa, unidade, por, dmin, dmax, url)
where not exists (select 1 from public.outros o where o.dono is null and o.nome = v.nome);
