// Testes do leitor de BeerXML (portal/beerxml.js): XML, codificação, unidades, mapeamento e calibração da eficiência.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lerXml, decodificar, lerBeerXML, acharEstilo, normalizar } from "../beerxml.js";
import { calcularReceita } from "../calculos.js";

// Arquivo no jeito do BeerSmith 3: campos de exibição com unidade, quantidades em kg, cor do malte em °L.
const arquivo = ({ estOg = "1.055 SG", efic = 75, extra = "" } = {}) => `<?xml version="1.0" encoding="UTF-8"?>
<!-- BeerSmith 3 BeerXML export -->
<RECIPES>
<RECIPE>
 <NAME>Galia &amp; Cia IPA</NAME><VERSION>1</VERSION><TYPE>All Grain</TYPE><BREWER>Leo</BREWER>
 <BATCH_SIZE>20.0000000</BATCH_SIZE><BOIL_SIZE>26.0000000</BOIL_SIZE><BOIL_TIME>60.0000000</BOIL_TIME>
 <EFFICIENCY>${efic}.0000000</EFFICIENCY>
 <NOTES><![CDATA[Lupulagem <forte> no fim.]]></NOTES>
 <EST_OG>${estOg}</EST_OG><EST_FG>1.012 SG</EST_FG><EST_COLOR>7.5 SRM</EST_COLOR><IBU>55.2 IBUs</IBU>
 <PRIMARY_AGE>10</PRIMARY_AGE><PRIMARY_TEMP>19</PRIMARY_TEMP><SECONDARY_AGE>0</SECONDARY_AGE><SECONDARY_TEMP>19</SECONDARY_TEMP>
 <FERMENTATION_STAGES>2</FERMENTATION_STAGES><AGE>14</AGE><AGE_TEMP>2</AGE_TEMP>
 <STYLE><NAME>American IPA</NAME><CATEGORY_NUMBER>21</CATEGORY_NUMBER><STYLE_LETTER>A</STYLE_LETTER><STYLE_GUIDE>BJCP 2015</STYLE_GUIDE></STYLE>
 <EQUIPMENT><NAME>Panela 30 L</NAME><BATCH_SIZE>20</BATCH_SIZE><BOIL_SIZE>26</BOIL_SIZE><TRUB_CHILLER_LOSS>2.0</TRUB_CHILLER_LOSS>
  <EVAP_RATE>15</EVAP_RATE><LAUTER_DEADSPACE>0.5</LAUTER_DEADSPACE></EQUIPMENT>
 <FERMENTABLES>
  <FERMENTABLE><NAME>Pale Malt (2 Row) US</NAME><TYPE>Grain</TYPE><AMOUNT>5.0</AMOUNT><YIELD>79.0</YIELD><COLOR>2.0</COLOR><MOISTURE>4.0</MOISTURE></FERMENTABLE>
  <FERMENTABLE><NAME>Caramel/Crystal Malt - 40L</NAME><TYPE>Grain</TYPE><AMOUNT>0.4</AMOUNT><YIELD>74.0</YIELD><COLOR>40.0</COLOR><MOISTURE>4.0</MOISTURE></FERMENTABLE>
  <FERMENTABLE><NAME>Corn Sugar (Dextrose)</NAME><TYPE>Sugar</TYPE><AMOUNT>0.3</AMOUNT><YIELD>100.0</YIELD><COLOR>0.0</COLOR></FERMENTABLE>
  <FERMENTABLE><NAME>Milk Sugar (Lactose)</NAME><TYPE>Sugar</TYPE><AMOUNT>0.2</AMOUNT><YIELD>76.0</YIELD><COLOR>0.0</COLOR></FERMENTABLE>
  <FERMENTABLE><NAME>Vazio</NAME><TYPE>Grain</TYPE><AMOUNT>0</AMOUNT><YIELD>70</YIELD><COLOR>3</COLOR></FERMENTABLE>
 </FERMENTABLES>
 <HOPS>
  <HOP><NAME>Magnum</NAME><ALPHA>12.0</ALPHA><AMOUNT>0.025</AMOUNT><USE>Boil</USE><TIME>60.0</TIME><FORM>Pellet</FORM></HOP>
  <HOP><NAME>Cascade</NAME><ALPHA>5.5</ALPHA><AMOUNT>0.030</AMOUNT><USE>Aroma</USE><TIME>20.0</TIME><FORM>Leaf</FORM></HOP>
  <HOP><NAME>Citra</NAME><ALPHA>12.0</ALPHA><AMOUNT>0.050</AMOUNT><USE>Dry Hop</USE><TIME>4320.0</TIME><FORM>Pellet</FORM></HOP>
  <HOP><NAME>Saaz</NAME><ALPHA>3.5</ALPHA><AMOUNT>0.010</AMOUNT><USE>First Wort</USE><TIME>60</TIME></HOP>
 </HOPS>
 <YEASTS>
  <YEAST><NAME>Safale American</NAME><TYPE>Ale</TYPE><FORM>Dry</FORM><LABORATORY>DCL/Fermentis</LABORATORY><PRODUCT_ID>US-05</PRODUCT_ID>
   <AMOUNT>0.0115</AMOUNT><AMOUNT_IS_WEIGHT>TRUE</AMOUNT_IS_WEIGHT><ATTENUATION>77.0</ATTENUATION><DISPLAY_AMOUNT>1.0 pkg</DISPLAY_AMOUNT></YEAST>
  <YEAST><NAME>Brett Blend</NAME><TYPE>Ale</TYPE><FORM>Liquid</FORM><AMOUNT>0.125</AMOUNT><ADD_TO_SECONDARY>TRUE</ADD_TO_SECONDARY></YEAST>
 </YEASTS>
 <MISCS>
  <MISC><NAME>Gypsum (Calcium Sulfate)</NAME><TYPE>Water Agent</TYPE><USE>Mash</USE><TIME>60</TIME><AMOUNT>0.005</AMOUNT><AMOUNT_IS_WEIGHT>TRUE</AMOUNT_IS_WEIGHT></MISC>
  <MISC><NAME>Calcium Chloride</NAME><TYPE>Water Agent</TYPE><USE>Sparge</USE><AMOUNT>0.002</AMOUNT><AMOUNT_IS_WEIGHT>TRUE</AMOUNT_IS_WEIGHT></MISC>
  <MISC><NAME>Lactic Acid</NAME><TYPE>Water Agent</TYPE><USE>Mash</USE><AMOUNT>0.003</AMOUNT><AMOUNT_IS_WEIGHT>FALSE</AMOUNT_IS_WEIGHT></MISC>
  <MISC><NAME>Whirlfloc Tablet</NAME><TYPE>Fining</TYPE><USE>Boil</USE><TIME>15</TIME><AMOUNT>0.0025</AMOUNT><AMOUNT_IS_WEIGHT>TRUE</AMOUNT_IS_WEIGHT><DISPLAY_AMOUNT>1.00 Items</DISPLAY_AMOUNT></MISC>
  <MISC><NAME>Irish Moss</NAME><TYPE>Fining</TYPE><USE>Boil</USE><TIME>10</TIME><AMOUNT>0.004</AMOUNT><AMOUNT_IS_WEIGHT>TRUE</AMOUNT_IS_WEIGHT></MISC>
 </MISCS>
 <MASH><NAME>Single Infusion</NAME><GRAIN_TEMP>22</GRAIN_TEMP><MASH_STEPS>
  <MASH_STEP><NAME>Mash In</NAME><TYPE>Infusion</TYPE><INFUSE_AMOUNT>16.0</INFUSE_AMOUNT><STEP_TEMP>66.0</STEP_TEMP><STEP_TIME>60</STEP_TIME></MASH_STEP>
  <MASH_STEP><NAME>Mash Out</NAME><TYPE>Temperature</TYPE><STEP_TEMP>76.0</STEP_TEMP><STEP_TIME>10</STEP_TIME><RAMP_TIME>8</RAMP_TIME></MASH_STEP>
 </MASH_STEPS></MASH>
 ${extra}
</RECIPE>
<RECIPE><NAME>Extrato simples</NAME><TYPE>Extract</TYPE><BATCH_SIZE>19</BATCH_SIZE><BOIL_TIME>45</BOIL_TIME>
 <FERMENTABLES>
  <FERMENTABLE><NAME>Light Dry Extract</NAME><TYPE>Dry Extract</TYPE><AMOUNT>2.5</AMOUNT><YIELD>95</YIELD><COLOR>8</COLOR></FERMENTABLE>
  <FERMENTABLE><NAME>Crystal 60</NAME><TYPE>Grain</TYPE><AMOUNT>0.25</AMOUNT><YIELD>74</YIELD><COLOR>60</COLOR><RECOMMEND_MASH>FALSE</RECOMMEND_MASH></FERMENTABLE>
 </FERMENTABLES>
 <HOPS/>
</RECIPE>
</RECIPES>`;

test("XML: entidades, CDATA, comentários, tag vazia e maiúsculas", () => {
  const r = lerXml('<?xml version="1.0"?><!-- x --><a><B>1 &lt; 2 &#233; &#xE9;</B><c/><d><![CDATA[<i>&amp;</i>]]></d><e>R&D</e></a>');
  const a = r.filhos[0];
  assert.equal(a.nome, "A");
  assert.deepEqual(a.filhos.map((f) => f.nome), ["B", "C", "D", "E"]);
  assert.equal(a.filhos[0].texto, "1 < 2 é é");
  assert.equal(a.filhos[2].texto, "<i>&amp;</i>");
  assert.equal(a.filhos[3].texto, "R&D", "“&” solto fica como está");
});

test("codificação: UTF-8 com BOM, ISO-8859-1 declarada e Windows-1252 sem declaração", () => {
  const latin = Uint8Array.from([...Buffer.from('<?xml version="1.0" encoding="ISO-8859-1"?><N>L'), 0xfa, ...Buffer.from("pulo</N>")]);
  assert.match(decodificar(latin), /Lúpulo/);
  const bom = Uint8Array.from([0xef, 0xbb, 0xbf, ...Buffer.from("<N>Lúpulo</N>")]);
  assert.equal(decodificar(bom), "<N>Lúpulo</N>");
  const semDecl = Uint8Array.from([...Buffer.from("<N>Cerveja de cora"), 0xe7, 0xe3, ...Buffer.from("o</N>")]);
  assert.match(decodificar(semDecl), /coração/);
});

test("BeerXML: cabeçalho, volumes, estilo e números do arquivo", () => {
  const { receitas } = lerBeerXML(arquivo());
  assert.equal(receitas.length, 2);
  const r = receitas[0];
  assert.equal(r.nome, "Galia & Cia IPA");
  assert.equal(r.tipo, "ALL_GRAIN");
  assert.equal(r.autor, "Leo");
  assert.equal(r.volume_lote_l, 20);
  assert.equal(r.fervura_min, 60);
  assert.equal(r.perda_panela_l, 2);
  assert.equal(r.perda_tina_l, 0.5);
  assert.equal(r.evaporacao_l_h, 4, "pré-fervura 26 − (20 + 2) em 1 h");
  assert.equal(r.temp_grao_c, 22);
  assert.equal(r.relacao_agua_grao_l_kg, 2.96, "16 L ÷ 5,4 kg de grão");
  assert.equal(r.notas, "Lupulagem <forte> no fim.");
  assert.deepEqual(r.estilo_arquivo, { nome: "American IPA", codigo: "21A", guia: "BJCP 2015" });
  assert.equal(r.extras.fonte, "beerxml");
  assert.deepEqual({ og: r.extras.arquivo.og, fg: r.extras.arquivo.fg, ibu: r.extras.arquivo.ibu, cor: r.extras.arquivo.cor_srm, eq: r.extras.arquivo.equipamento },
    { og: 1.055, fg: 1.012, ibu: 55.2, cor: 7.5, eq: "Panela 30 L" });
});

test("BeerXML: fermentáveis (°L → SRM, lactose, quantidade zero fora) e extrato com grão em infusão", () => {
  const [r, ex] = lerBeerXML(arquivo()).receitas;
  assert.deepEqual(r.fermentaveis.map((f) => [f.nome, f.tipo, f.etapa, f.quantidade_kg]), [
    ["Pale Malt (2 Row) US", "GRAO", "MOSTURA", 5], ["Caramel/Crystal Malt - 40L", "GRAO", "MOSTURA", 0.4],
    ["Corn Sugar (Dextrose)", "ACUCAR", "FERVURA", 0.3], ["Milk Sugar (Lactose)", "ACUCAR", "FERVURA", 0.2]]);
  assert.equal(r.fermentaveis[1].cor_srm, 53.42, "40 °L = 53,4 SRM");
  assert.equal(r.fermentaveis[3].fermentavel_pct, 0, "lactose não fermenta");
  assert.equal(r.fermentaveis[2].umidade_pct, 0, "açúcar não tem umidade");
  assert.equal(ex.tipo, "EXTRATO");
  assert.deepEqual(ex.fermentaveis.map((f) => [f.tipo, f.etapa]), [["EXTRATO_SECO", "FERVURA"], ["GRAO", "FERVURA"]], "grão de receita de extrato = infusão");
  assert.deepEqual(ex.mostura, [], "extrato sem mostura");
  assert.equal(ex.lupulos.length, 0);
  assert.equal(ex.fermentacao, undefined, "sem passos no arquivo: fica o padrão do editor");
});

test("BeerXML: lúpulos (kg → g, etapas) e leveduras (pacote, nome com código, secundária)", () => {
  const r = lerBeerXML(arquivo()).receitas[0];
  assert.deepEqual(r.lupulos.map((h) => [h.nome, h.etapa, h.quantidade_g, h.tempo_min, h.forma]), [
    ["Magnum", "FERVURA", 25, 60, "PELLET"], ["Cascade", "WHIRLPOOL", 30, 20, "FLOR"],
    ["Citra", "DRY_HOP", 50, null, "PELLET"], ["Saaz", "PRIMEIRO_MOSTO", 10, 60, "PELLET"]]);
  assert.deepEqual(r.leveduras[0], { nome: "Safale American (US-05)", tipo: "ALE", forma: "SECA", atenuacao_pct: 77, quantidade: 1, unidade: "PACOTE", etapa: "PRIMARIA" });
  assert.deepEqual([r.leveduras[1].tipo, r.leveduras[1].forma, r.leveduras[1].quantidade, r.leveduras[1].unidade, r.leveduras[1].etapa], ["BRETT", "LIQUIDA", 1, "PACOTE", "SECUNDARIA"]);
});

test("BeerXML: sais e ácido vão para a água (mostura/lavagem); o resto para Outros", () => {
  const r = lerBeerXML(arquivo()).receitas[0];
  assert.deepEqual(r.sais, [{ sal: "GESSO", gramas: 5, etapa: "MOSTURA" }, { sal: "CLORETO_CALCIO", gramas: 2, etapa: "LAVAGEM" }]);
  assert.deepEqual(r.acidos, [{ acido: "LATICO_88", ml: 3 }]);
  assert.deepEqual(r.outros.map((o) => [o.nome, o.tipo, o.quantidade, o.unidade, o.etapa, o.tempo_min]), [
    ["Whirlfloc Tablet", "CLARIFICANTE", 1, "UN", "FERVURA", 15], ["Irish Moss", "CLARIFICANTE", 4, "G", "FERVURA", 10]]);
});

test("BeerXML: sulfato de zinco e ácido ascórbico na mostura vão para os sais; no envase ficam em Outros", () => {
  const xml = arquivo().replace("</MISCS>", `
  <MISC><NAME>Zinc Sulfate</NAME><TYPE>Other</TYPE><USE>Mash</USE><AMOUNT>0.000025</AMOUNT><AMOUNT_IS_WEIGHT>TRUE</AMOUNT_IS_WEIGHT></MISC>
  <MISC><NAME>Ascorbic Acid</NAME><TYPE>Water Agent</TYPE><USE>Sparge</USE><AMOUNT>0.0004</AMOUNT><AMOUNT_IS_WEIGHT>TRUE</AMOUNT_IS_WEIGHT></MISC>
  <MISC><NAME>Vitamin C</NAME><TYPE>Other</TYPE><USE>Bottling</USE><AMOUNT>0.0005</AMOUNT><AMOUNT_IS_WEIGHT>TRUE</AMOUNT_IS_WEIGHT></MISC>
 </MISCS>`);
  const r = lerBeerXML(xml).receitas[0];
  assert.deepEqual(r.sais.slice(2), [{ sal: "SULFATO_ZINCO", gramas: 0.025, etapa: "MOSTURA" }, { sal: "ACIDO_ASCORBICO", gramas: 0.4, etapa: "LAVAGEM" }]);
  assert.ok(r.outros.some((o) => o.nome === "Vitamin C" && o.etapa === "ENVASE"), "vitamina C no envase fica em Outros");
});

test("BeerXML: mostura (mash out reconhecido) e fermentação (primária + maturação; secundária de 0 dias fora)", () => {
  const r = lerBeerXML(arquivo()).receitas[0];
  assert.deepEqual(r.mostura.map((m) => [m.tipo, m.temperatura_c, m.tempo_min, m.rampa_min]), [["TEMPERATURA", 66, 60, null], ["MASH_OUT", 76, 10, 8]]);
  assert.deepEqual(r.fermentacao, [{ nome: "Primária", temperatura_c: 19, dias: 10 }, { nome: "Maturação", temperatura_c: 2, dias: 14 }]);
});

test("calibração: a eficiência do arquivo é convertida para chegar à OG que o programa estimou", () => {
  // Arquivo "tipo BeerSmith": eficiência no fermentador e sem umidade → aqui = 75 × (20 + 2) ÷ 20 = 82,5%.
  const base = lerBeerXML(arquivo({ estOg: "" })).receitas[0];
  assert.equal(base.eficiencia_pct, 75, "sem OG no arquivo: eficiência como está");
  assert.equal(base.fermentaveis[0].umidade_pct, 4, "sem OG no arquivo: umidade como está");
  const tipoBeerSmith = { ...structuredClone(base), eficiencia_pct: 82.5 };
  tipoBeerSmith.fermentaveis.forEach((f) => { f.umidade_pct = 0; });
  const ogBs = calcularReceita(tipoBeerSmith).og;
  const r = lerBeerXML(arquivo({ estOg: `${ogBs.toFixed(3)} SG` })).receitas[0];
  assert.equal(r.eficiencia_pct, 82.5);
  assert.ok(r.fermentaveis.every((f) => f.umidade_pct === 0));
  assert.ok(Math.abs(calcularReceita(r).og - ogBs) < 0.001);
  // Arquivo "tipo Brewtarget": a OG dele bate sem conversão → fica 75% com a umidade.
  const ogBt = calcularReceita(base).og;
  const bt = lerBeerXML(arquivo({ estOg: ogBt.toFixed(4) })).receitas[0];
  assert.equal(bt.eficiencia_pct, 75);
  assert.equal(bt.fermentaveis[0].umidade_pct, 4);
  // OG em pontos ou em °P também vale.
  assert.equal(lerBeerXML(arquivo({ estOg: "1055" })).receitas[0].extras.arquivo.og, 1.055);
  assert.ok(Math.abs(lerBeerXML(arquivo({ estOg: "13.6 °P" })).receitas[0].extras.arquivo.og - 1.0553) < 0.001);
});

test("estilo do arquivo → catálogo: nome, nome antigo do BJCP 2015 e código do 2021", () => {
  const estilos = [{ id: "a", dono: null, nome: "American IPA", codigo: "21A" }, { id: "b", dono: null, nome: "Specialty IPA", codigo: "21B" },
    { id: "c", dono: null, nome: "Czech Pale Lager", codigo: "3A" }];
  assert.equal(acharEstilo(estilos, { nome: "american ipa", codigo: "14B", guia: "BJCP 2008" })?.id, "a");
  assert.equal(acharEstilo(estilos, { nome: "Red IPA", codigo: "21B", guia: "BJCP 2015" })?.id, "b");
  assert.equal(acharEstilo(estilos, { nome: "Bohemian Pilsener", codigo: "3A", guia: "BJCP 2021" })?.id, "c");
  assert.equal(acharEstilo(estilos, { nome: "Bohemian Pilsener", codigo: "2B", guia: "BJCP 2008" }), null);
  assert.equal(normalizar("  Märzen / Oktoberfest "), "marzen oktoberfest");
});

test("arquivo que não é BeerXML: nenhuma receita", () => {
  assert.equal(lerBeerXML("<Recipe><F_R_NAME>bsmx</F_R_NAME></Recipe>").receitas.length, 0, ".bsmx do BeerSmith não é BeerXML");
  assert.equal(lerBeerXML("texto qualquer").receitas.length, 0);
  assert.equal(lerBeerXML("").receitas.length, 0);
});
