// opcoes.js — listas de valores (iguais aos CHECK do banco) e conversão de cor para a tela.
import { preferencias } from "./estado.js?v=20261220f";
import { ebcDeSrm, srmDeEbc, LEVEDURA_PADRAO } from "./calculos.js?v=20261220f";

export const TIPO_FERMENTAVEL = [
  ["GRAO", "Grão / malte"], ["EXTRATO", "Extrato líquido"], ["EXTRATO_SECO", "Extrato seco"], ["ACUCAR", "Açúcar"],
  ["FRUTA", "Fruta"], ["SUCO", "Suco"], ["MEL", "Mel"], ["OUTRO", "Adjunto / outro"],
];
export const GRUPO_FERMENTAVEL = [
  ["BASE", "Base"], ["CARAMELO", "Caramelo / cristal"], ["FLOCO", "Flocos"], ["TORRADO", "Torrado"],
  ["ESPECIAL", "Especial"], ["DEFUMADO", "Defumado"], ["ADJUNTO", "Adjunto"],
];
export const ETAPA_FERMENTAVEL = [["MOSTURA", "Mostura"], ["FERVURA", "Fervura"], ["FERMENTACAO", "Fermentação"], ["ENVASE", "Envase"]];
export const FORMA_LUPULO = [["PELLET", "Pellet"], ["FLOR", "Flor"], ["PLUG", "Plug"], ["EXTRATO", "Extrato"], ["CRIO", "Crio"], ["OUTRO", "Outro"]];
export const USO_LUPULO = [["AMARGOR", "Amargor"], ["AROMA", "Aroma"], ["DUPLO", "Duplo"]];
export const ETAPA_LUPULO = [
  ["FERVURA", "Fervura"], ["PRIMEIRO_MOSTO", "Primeiro mosto"], ["WHIRLPOOL", "Whirlpool"], ["DRY_HOP", "Dry hop"],
  ["MOSTURA", "Mostura"], ["ENVASE", "Envase"],
];
export const TIPO_LEVEDURA = [
  ["ALE", "Ale"], ["LAGER", "Lager"], ["KVEIK", "Kveik"], ["TRIGO", "Trigo"], ["BRETT", "Brett"], ["LACTO", "Lacto"],
  ["PEDIO", "Pedio"], ["MISTA", "Mista"], ["VINHO", "Vinho"], ["HIDROMEL", "Hidromel"], ["SIDRA", "Sidra"], ["OUTRO", "Outro"],
];
export const FORMA_LEVEDURA = [["SECA", "Seca"], ["LIQUIDA", "Líquida"], ["SLANT", "Slant"], ["CULTURA", "Cultura"]];
export const FLOCULACAO = [
  ["BAIXA", "Baixa"], ["MEDIA_BAIXA", "Média-baixa"], ["MEDIA", "Média"], ["MEDIA_ALTA", "Média-alta"], ["ALTA", "Alta"], ["MUITO_ALTA", "Muito alta"],
];
export const UNIDADE_LEVEDURA = [["PACOTE", "pacote"], ["G", "g"], ["ML", "mL"], ["BILHOES_CELULAS", "bi células"], ["UN", "un"]];
export const ETAPA_LEVEDURA = [["PRIMARIA", "Primária"], ["SECUNDARIA", "Secundária"], ["ENVASE", "Envase"]];
export const TIPO_OUTRO = [
  ["TEMPERO", "Tempero"], ["CLARIFICANTE", "Clarificante"], ["SAL_AGUA", "Sal p/ água"], ["ERVA", "Erva"], ["SABOR", "Sabor"],
  ["NUTRIENTE", "Nutriente"], ["ACIDO", "Ácido"], ["OUTRO", "Outro"],
];
export const UNIDADE_OUTRO = [["G", "g"], ["KG", "kg"], ["ML", "mL"], ["L", "L"], ["UN", "un"], ["COLHER_CHA", "colher (chá)"], ["COLHER_SOPA", "colher (sopa)"]];
export const ETAPA_OUTRO = ETAPA_FERMENTAVEL;
export const TIPO_RECEITA = [["ALL_GRAIN", "All grain"], ["EXTRATO", "Extrato"], ["PARCIAL", "Parcial"]];
export const TIPO_ESTILO = [["CERVEJA", "Cerveja"], ["HIDROMEL", "Hidromel"], ["SIDRA", "Sidra"], ["KOMBUCHA", "Kombucha"], ["OUTRO", "Outro"]];
// Passo da mostura (24/11/2026, pedido do responsável): na tela só Rampa (numerada pela ordem: Rampa 1, 2, 3...),
// Mash out e Lavagem. Rampa grava "TEMPERATURA" (o tipo genérico do BeerJSON); INFUSAO e DECOCCAO antigos (receitas
// importadas) continuam no banco e aparecem como rampa. O tipo não entra em nenhum cálculo.
export const TIPO_MOSTURA = [["TEMPERATURA", "Rampa"], ["MASH_OUT", "Mash out"], ["LAVAGEM", "Lavagem"]];
export const tipoPasso = (t) => (t === "MASH_OUT" || t === "LAVAGEM" ? t : "TEMPERATURA");
/** Número de rampa de cada passo (só conta as rampas; mash out e lavagem = null). */
export const numerosRampa = (passos) => { let n = 0; return passos.map((m) => (tipoPasso(m.tipo) === "TEMPERATURA" ? ++n : null)); };
/** Rótulo do tipo do passo i: "Rampa 2", "Mash out", "Lavagem". */
export const rotuloPasso = (passos, i) => {
  const n = numerosRampa(passos)[i];
  return n ? `Rampa ${n}` : rotulo(TIPO_MOSTURA, tipoPasso(passos[i].tipo));
};

// Passo da fermentação (pedido do responsável; 1ª versão em 27/11/2026 ficou numa branch sem publicar, refeita em
// 29/11/2026 com 6 tipos): lista controlada. Não há coluna de tipo: o rótulo escolhido é gravado em `nome` (sem migração).
// Nome antigo fora da lista aparece como opção a mais SÓ nesse passo, para abrir e salvar sem mudar nada; trocado, some.
export const PASSOS_FERMENTACAO = ["Primária", "Secundária", "Terciária", "Descanso de diacetil", "Cold crash", "Free rise"];
export const opcoesPassoFermentacao = (nome) => {
  const n = String(nome ?? "").trim(), lista = PASSOS_FERMENTACAO.map((p) => [p, p]);
  return n && !PASSOS_FERMENTACAO.includes(n) ? [...lista, [n, n]] : lista;
};

// Explicação de cada volume (ícone ⓘ ao lado do campo). Mesmas regras de calculos.js.
export const AJUDA_VOLUME = {
  volume_lote_l: "Cerveja que entra no fermentador, já sem o trub e o que ficou no chiller. É o tamanho do lote: o IBU é calculado neste volume. A perda no fermentador (levedura no fundo) não é descontada.",
  volume_panela_l: "Capacidade total da panela de fervura. Só para referência: não entra nos cálculos.",
  evaporacao_l_h: "Quanto mosto a fervura evapora por hora. Pré-fervura = pós-fervura + evaporação × tempo de fervura.",
  perda_panela_l: "Mosto que fica na panela e não chega ao fermentador: trub, lúpulo, chiller e mangueiras. Pós-fervura = volume no fermentador + esta perda.",
  perda_tina_l: "Água que fica presa na tina de mostura (abaixo do fundo falso, na torneira) e nunca sai. Entra na água total.",
  perda_fermentador_l: "Cerveja que fica no fundo do fermentador com a levedura e não vai para o envase. Só para referência: não entra nos cálculos.",
  absorcao_grao_l_kg: "Água que cada kg de grão segura depois da lavagem e não chega à panela. Entra na água total.",
  relacao_agua_grao_l_kg: "Litros de água da mostura por kg de grão. O restante da água total vai para a lavagem.",
  volume_final_l: "Quanto entrou de fato no fermentador nesta brassagem. Junto com a OG medida, dá a eficiência real.",
  agua_total_l: "Toda a água do dia: água da mostura + água de lavagem.",
  agua_necessaria_l: "Água para chegar à pré-fervura planejada: pré-fervura + absorção do grão + perda na tina. Aparece quando a mostura + lavagem informadas não somam isso.",
  agua_mostura_l: "Litros de água em que o grão é misturado (o que você mede). Os sais da mostura, o pH e a temperatura da água usam este volume. Vazio = sugestão: kg de grão × relação água/grão dos parâmetros.",
  agua_lavagem_l: "Litros de água para lavar o grão (o que você mede). Os sais da lavagem usam este volume. Zero = sem lavagem (BIAB). Vazio = sugestão: o que falta para a água necessária.",
  volumes_agua: "Informe as duas águas como você separa no dia: é nelas que os sais dissolvem. A tela avisa se a soma não fecha com a água que a receita precisa.",
  pre_fervura_l: "Mosto na panela ao começar a fervura: pós-fervura + o que evapora.",
  pos_fervura_l: "Mosto na panela ao fim da fervura: volume no fermentador + perda na panela. A OG prevista é deste volume.",
  temperatura_agua_mostura_c: "Temperatura da água para o grão + água chegar ao 1º passo da mostura, com o grão na temperatura dos parâmetros. Não conta o calor que a tina absorve.",
  co2_alvo_vol: "Carbonatação desejada em volumes de CO₂ (litros de gás por litro de cerveja). Ex.: ales inglesas 1,5-2,0; maioria das ales e lagers 2,2-2,7; belgas e trigo 3,0-4,0.",
  priming_acucar: "Açúcar usado no priming. Os gramas usam o volume real (ou o planejado) e a maior temperatura da fermentação.",
  agua_origem: "A água que você usa. Aparecem só as águas que você cadastrou (Cadastros → Águas, com os números da análise, da companhia de água ou do rótulo da mineral). Fica copiada na receita.",
  agua_alvo: "Perfil que você quer atingir, só para comparar: perfis do catálogo por tipo de cerveja.",
  agua_diluicao_pct: "Parte da água trocada por destilada ou de osmose (sem íons). 50% corta pela metade todos os íons da origem.",
  sais_agua: "Gramas de cada sal, separados por água: os da mostura dissolvem na água da mostura (e entram no pH), os da lavagem na água de lavagem. Cada perfil é calculado no próprio volume; Total = as duas águas juntas, o que chega à fervura. Sulfato de zinco (ZnSO₄·7H₂O): nutriente da levedura, faixa usual 0,1 a 0,3 ppm de zinco no mosto (≈ 0,015 a 0,04 g de sal em 30 L de água); parte fica no bagaço, por isso muitos põem no fim da fervura. Ácido ascórbico: antioxidante, uso comum de 10 a 30 mg por litro; na mostura entra no pH como ácido fraco.",
  zinco: "Zinco do sulfato de zinco na água toda do dia, em ppm. A levedura precisa de 0,1 a 0,3 ppm no mosto; acima de 0,5 sobra e acima de 1 atrapalha a fermentação. Estimativa: parte do zinco fica no bagaço e no trub.",
  sulfato_cloreto: "Sulfato realça o amargor e seca; cloreto arredonda e dá corpo. Abaixo de 0,8: maltada; 0,8 a 1,3: equilibrada; acima de 2: seca e amarga.",
  alcalinidade_residual: "Alcalinidade (como CaCO₃) menos o efeito do cálcio e do magnésio. Alta (acima de ~50) puxa o pH da mostura para cima: combina com maltes escuros; para cervejas claras, quanto mais baixa melhor.",
  acidos: "Ácido colocado na água da mostura, em mL. Baixa o pH. Para acidificar a água de lavagem, anote em Notas.",
  ph_mostura: "Estimativa (±0,1 a 0,2) em temperatura ambiente, pelo balanço entre maltes, alcalinidade, cálcio/magnésio, malte acidificado e ácido. Faixa boa: 5,2 a 5,6 (ideal 5,3 a 5,5). Malte acidificado é reconhecido pelo nome (acid/sauer), cristal por cara/crystal/caramel e torrado por roast/black/chocolate/carafa ou cor alta.",
  temperatura_max_ferm: "A maior temperatura que a cerveja atingiu depois de fermentar (antes do cold crash). Quanto mais quente, menos CO₂ ficou nela.",
};

export const SAL_AGUA = [
  ["GESSO", "Sulfato de cálcio"], ["CLORETO_CALCIO", "Cloreto de cálcio"], ["SULFATO_MAGNESIO", "Sal amargo (sulfato de magnésio)"],
  ["CLORETO_MAGNESIO", "Cloreto de magnésio"], ["CLORETO_SODIO", "Sal de cozinha (cloreto de sódio)"], ["BICARBONATO_SODIO", "Bicarbonato de sódio"],
  ["SULFATO_ZINCO", "Sulfato de zinco"], ["ACIDO_ASCORBICO", "Ácido ascórbico (vitamina C)"],
];
/** Nome curto (fichas da água, janela) e para que serve cada sal (lista do "+"). */
export const NOME_SAL = { GESSO: "Sulfato de cálcio", CLORETO_CALCIO: "Cloreto de cálcio", SULFATO_MAGNESIO: "Sal amargo", CLORETO_MAGNESIO: "Cloreto de magnésio",
  CLORETO_SODIO: "Sal de cozinha", BICARBONATO_SODIO: "Bicarbonato de sódio", SULFATO_ZINCO: "Sulfato de zinco", ACIDO_ASCORBICO: "Ácido ascórbico" };
export const USO_SAL = { SULFATO_ZINCO: "Zn · nutriente da levedura", ACIDO_ASCORBICO: "antioxidante (vitamina C) · baixa um pouco o pH" };
export const LEITURA_ZINCO = { BAIXO: "baixo", IDEAL: "ideal", ACEITAVEL: "um pouco alto", ALTO: "alto" };
export const NOME_ION = { calcio_ppm: "Cálcio (Ca)", magnesio_ppm: "Magnésio (Mg)", sodio_ppm: "Sódio (Na)", sulfato_ppm: "Sulfato (SO₄)", cloreto_ppm: "Cloreto (Cl)", bicarbonato_ppm: "Bicarbonato (HCO₃)" };
export const SIMBOLO_ION = { calcio_ppm: "Ca", magnesio_ppm: "Mg", sodio_ppm: "Na", sulfato_ppm: "SO₄", cloreto_ppm: "Cl", bicarbonato_ppm: "HCO₃" };
export const LEITURA_SO4_CL = {
  MUITO_MALTADA: "muito maltada", MALTADA: "maltada", EQUILIBRADA: "equilibrada", LEVEMENTE_AMARGA: "levemente amarga", SECA_AMARGA: "seca e amarga",
};

export const ACIDO = [["LATICO_88", "Ácido lático 88%"], ["FOSFORICO_10", "Ácido fosfórico 10%"], ["FOSFORICO_85", "Ácido fosfórico 85%"]];

export const ACUCAR_PRIMING = [["SACAROSE", "Açúcar comum (sacarose)"], ["DEXTROSE", "Dextrose"], ["EXTRATO_SECO", "Extrato seco (DME)"], ["MEL", "Mel"]];

// Faixas usuais de carbonatação (volumes de CO₂), só como referência.
export const CO2_TIPICO = [
  ["Ales inglesas, stouts e bitters", "1,5 – 2,0"], ["Porter, stout americana", "1,8 – 2,3"], ["Ales americanas, IPAs", "2,2 – 2,7"],
  ["Lagers e pilsners", "2,4 – 2,7"], ["Belgas", "2,5 – 3,5"], ["Saison", "2,8 – 3,5"], ["Weizen e witbier", "3,0 – 4,0"],
  ["Sours e lambics", "2,4 – 3,0"],
];

// Densidades aferidas (0015, 20/12/2026): instrumentos de medição e momento da leitura.
export const TIPO_INSTRUMENTO = [["DENSIMETRO", "Densímetro de vidro"], ["DIGITAL", "Densímetro digital"], ["REFRATOMETRO", "Refratômetro"]];
export const ESCALA_INSTRUMENTO = [["SG", "Densidade (1,050)"], ["PLATO", "°Plato"], ["BRIX", "°Brix"]];
export const UNIDADE_ESCALA = { SG: "", PLATO: "°P", BRIX: "°Brix" };
/** Refratômetro: lido na escala de densidade (padrão desde 20/12/2026) ou em °Brix. */
export const ESCALA_REFRATOMETRO = [["SG", "Densidade (1,050)"], ["BRIX", "°Brix"]];
export const MOMENTO_MEDICAO = [["OG", "OG"], ["DURANTE", "Durante"], ["FG", "FG"]];
export const MOMENTO_LONGO = { OG: "OG · início da fermentação", DURANTE: "Durante a fermentação", FG: "FG · final" };
export const ICONE_INSTRUMENTO = { DENSIMETRO: "densimetro", DIGITAL: "digital", REFRATOMETRO: "refratometro" };
export const AJUDA_INSTRUMENTO = {
  temp_calibracao_c: "Temperatura em que o densímetro lê certo: vem escrita na haste ou no papel de dentro (20 °C, ou 15,6 °C = 60 °F). Amostra mais quente lê baixo; a leitura é corrigida para esta temperatura.",
  leitura_agua: "O que ele marca em água destilada na temperatura de calibração. Certo = 1,000 (ou 0 em °P/°Brix). Se marca 1,002, toda leitura é descontada em 2 pontos. Vazio = sem correção.",
  fator_brix: "O refratômetro lê o mosto um pouco acima do °Plato real. Fator = °Brix ÷ °P do densímetro no MESMO mosto (comum 1,02 a 1,06). Vazio = 1,04. O GaliaBrew sugere o seu pelas leituras dos lotes.",
  escala_refratometro: "Refratômetro de escala dupla: escolha a escala que você lê, densidade (1,050) ou °Brix. Na densidade, o GaliaBrew volta ao °Brix da mesma escala e aplica o fator e a correção do álcool como sempre.",
  compensa_temperatura: "O aparelho corrige a temperatura sozinho (ATC). Densímetro digital com compensação: a temperatura da amostra não é usada.",
};

export const rotulo = (lista, v) => (lista.find(([k]) => k === v) ?? [v, v ?? ""])[1];

// Cor: o banco guarda SRM; a tela mostra na unidade escolhida no perfil (EBC por padrão).
export const unidadeCor = () => preferencias.cor;
export const corParaTela = (srm) => (preferencias.cor === "EBC" ? ebcDeSrm(srm) : srm);
export const corDaTela = (v) => (preferencias.cor === "EBC" ? srmDeEbc(v) : v);

// Levedura em texto (14/12/2026): usado na janela da inoculação e no relatório em PDF.
const nBR = (x, casas) => Number(x).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas, useGrouping: false });
/** "1 pacote", "2 pacotes", "150 mL", "11,5 g"; sem quantidade = "—". */
export function quantidadeLevedura(item) {
  const q = Number(item?.quantidade);
  if (item?.quantidade == null || item.quantidade === "" || !Number.isFinite(q)) return "—";
  const n = nBR(q, 1).replace(/,0$/, "");
  const u = item.unidade === "PACOTE" && q !== 1 ? "pacotes" : rotulo(UNIDADE_LEVEDURA, item.unidade);
  return u ? `${n} ${u}` : n;
}
/** De onde vem o número de células de uma levedura (item de inoculacao().itens), como conta:
 *  "150 mL × 1 bi/mL = 150 bi", "1 pacote × 11,5 g × 15 bi/g = 173 bi". */
export function contaLevedura(o, inoc) {
  const q = quantidadeLevedura(o);
  const bi = (x) => `${nBR(x, 0)} bi`;
  const fator = (x) => nBR(x, 2).replace(/,?0+$/, "");
  const viab = o.viab_pct != null && o.viab_pct < 100 ? ` × ${nBR(o.viab_pct, 0)}% viáveis` : "";
  switch (o.base) {
    case "BI": return `${bi(o.bi)} informados`;
    case "SECA_G": return `${q} × ${fator(inoc.bilhoes_g)} bi/g = ${bi(o.bi)}`;
    case "SECA_SACHE": return `${q} × ${fator(LEVEDURA_PADRAO.sache_g)} g × ${fator(inoc.bilhoes_g)} bi/g = ${bi(o.bi)}`;
    case "LIQUIDA": return `${q} × ${fator(o.por_unidade)} bi${viab} = ${bi(o.bi)}`;
    case "LAMA": return `${q} × ${fator(o.por_unidade)} bi/${o.unidade === "G" ? "g" : "mL"}${viab} = ${bi(o.bi)}`;
    case "DESCONHECIDA": return `${q}: não dá para contar (informe em bi células)`;
    default: return "—";
  }
}
