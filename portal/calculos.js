// calculos.js — cálculos da receita do GaliaBrew (OG, FG, ABV, IBU, cor, volumes).
// Módulo puro (sem dependências), roda no navegador e no Node (testes em portal/testes/).
// Unidades: kg, g, L, °C, minutos, densidade em SG, cor em SRM, percentuais 0-100.
//
// Fórmulas públicas: polinômio °Plato da ASBC, Tinseth (IBU), Morey (cor), tabela de ABV do HMRC (Excise
// Notice 226). As regras de OG/FG seguem as do Brewtarget (GPL-3), reescritas aqui a partir da descrição —
// nenhum trecho de código foi copiado. Ver docs/PRD.md, seção 5.

// ---------------------------------------------------------------------------------------------------------------
// Constantes
// ---------------------------------------------------------------------------------------------------------------
export const DENSIDADE_SACAROSE_KG_L = 1.587;
export const ATENUACAO_PADRAO_PCT = 75;          // levedura sem atenuação informada
export const FATOR_GRAO_FORA_MOSTURA = 0.6;      // grão só em infusão (receita de extrato) rende menos
export const AJUSTE_PRIMEIRO_MOSTO = 1.1;        // lúpulo no primeiro mosto: +10% sobre a fervura inteira
export const TEMPERATURA_WHIRLPOOL_PADRAO_C = 80; // whirlpool sem temperatura informada (o mesmo do Brewfather)
const KG_PARA_LB = 1 / 0.45359237;
const L_PARA_GAL = 1 / 3.785411784;
const SG_MIN = 0.9;
const SG_MAX = 1.2;

// Tipos de fermentável cujo açúcar já existe (não depende da eficiência da mostura).
const ACUCAR_PRONTO = new Set(["EXTRATO", "EXTRATO_SECO", "ACUCAR", "FRUTA", "SUCO", "MEL"]);
// Etapas em que o ingrediente está na panela durante a fervura.
const NA_PANELA = new Set(["MOSTURA", "FERVURA"]);

// Tabela do HMRC: diferença de gravidade em excesso (OG − FG, em "pontos") × fator = ABV %.
// [de, até, fator] com os pontos em décimos (para comparar inteiros).
const FATORES_HMRC = [
  [0, 69, 0.125], [70, 104, 0.126], [105, 172, 0.127], [173, 261, 0.128], [262, 360, 0.129],
  [361, 465, 0.130], [466, 571, 0.131], [572, 679, 0.132], [680, 788, 0.133], [789, 897, 0.134],
  [898, 1007, 0.135],
];

// ---------------------------------------------------------------------------------------------------------------
// Conversões
// ---------------------------------------------------------------------------------------------------------------
const num = (v, padrao = 0) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? padrao : Number(v));

/** °Plato a partir da densidade (SG 20/20 °C), polinômio da ASBC. */
export function platoDeSg(sg) {
  return -616.868 + 1111.14 * sg - 630.272 * sg ** 2 + 135.997 * sg ** 3;
}

/** Densidade (SG) a partir do °Plato: inverso do polinômio por bisseção (a função é crescente no intervalo). */
export function sgDePlato(plato) {
  let lo = SG_MIN;
  let hi = SG_MAX;
  for (let i = 0; i < 60; i++) {
    const meio = (lo + hi) / 2;
    if (platoDeSg(meio) < plato) lo = meio;
    else hi = meio;
  }
  return (lo + hi) / 2;
}

/** °Plato de uma solução com `acucarKg` de açúcar (equivalente em sacarose) num volume total de `litros`. */
export function platoDeAcucar(acucarKg, litros) {
  const agua = litros - acucarKg / DENSIDADE_SACAROSE_KG_L;
  const total = acucarKg + agua;
  return total > 0 ? (acucarKg / total) * 100 : 0;
}

/** Densidade (SG) de `acucarKg` dissolvidos em `litros`. */
export function sgDeAcucar(acucarKg, litros) {
  return litros > 0 && acucarKg > 0 ? sgDePlato(platoDeAcucar(acucarKg, litros)) : 1;
}

/** Açúcar (kg) que dá a densidade `sg` em `litros` (inverso de sgDeAcucar). */
export function acucarDeSg(sg, litros) {
  if (!(litros > 0) || !(sg > 1)) return 0;
  const p = platoDeSg(sg);
  return (p * litros) / (100 - p * (1 - 1 / DENSIDADE_SACAROSE_KG_L));
}

export const pontos = (sg) => (sg - 1) * 1000;
export const sgDePontos = (p) => 1 + p / 1000;
export const ebcDeSrm = (srm) => srm * 1.97;
export const srmDeEbc = (ebc) => ebc / 1.97;
export const lovibondDeSrm = (srm) => (srm + 0.76) / 1.3546;
export const srmDeLovibond = (l) => 1.3546 * l - 0.76;
export const fahrenheitDeCelsius = (c) => (c * 9) / 5 + 32;
export const celsiusDeFahrenheit = (f) => ((f - 32) * 5) / 9;

// ---------------------------------------------------------------------------------------------------------------
// Fórmulas isoladas
// ---------------------------------------------------------------------------------------------------------------

/** ABV % pela tabela do HMRC; fora da tabela (diferença > 100,7 pontos), fórmula de Daniels/Hall. */
export function abv(og, fg) {
  if (!(og >= fg)) return { abv_pct: 0, metodo: "INVALIDO" };
  const difX10 = Math.round(10 * (pontos(og) - pontos(fg)));
  const faixa = FATORES_HMRC.find(([de, ate]) => de <= difX10 && difX10 <= ate);
  if (faixa) return { abv_pct: (difX10 / 10) * faixa[2], metodo: "HMRC" };
  return { abv_pct: ((76.08 * (og - fg)) / (1.775 - og)) * (fg / 0.794), metodo: "DANIELS" };
}

/** Utilização do alfa ácido (decimal) de Tinseth: fator de gravidade × fator de tempo. */
export function utilizacaoTinseth(sgMosto, minutos) {
  if (!(minutos > 0)) return 0;
  const fatorGravidade = 1.65 * 0.000125 ** (sgMosto - 1);
  const fatorTempo = (1 - Math.exp(-0.04 * minutos)) / 4.15;
  return fatorGravidade * fatorTempo;
}

/** IBU de uma adição na fervura (Tinseth). `litros` = volume de cerveja pronta (no fermentador). */
export function ibuTinseth({ alfaPct, gramas, minutos, sgMosto, litros }) {
  if (!(litros > 0)) return 0;
  const mgPorLitroAlfa = ((alfaPct / 100) * gramas * 1000) / litros;
  return utilizacaoTinseth(sgMosto, minutos) * mgPorLitroAlfa;
}

/**
 * Velocidade de isomerização do alfa ácido a `celsius`, relativa à fervura (100 °C = 1), pela equação de
 * Arrhenius publicada por Malowicz (2009): k ∝ 2,39 × 10¹¹ × e^(−9773 / K). Usada no whirlpool:
 * 90 °C ≈ 0,49; 85 °C ≈ 0,34; 80 °C ≈ 0,23; 70 °C ≈ 0,10.
 */
export function fatorIsomerizacao(celsius) {
  if (!Number.isFinite(celsius)) return 0;
  return Math.min(1, 2.39e11 * Math.exp(-9773 / (celsius + 273.15)));
}

// ---------------------------------------------------------------------------------------------------------------
// Água da mostura e priming
// ---------------------------------------------------------------------------------------------------------------
export const CALOR_ESPECIFICO_GRAO = 0.41;   // relativo à água (balanço de calor, como em Palmer, "How to Brew")

/**
 * Temperatura da água para a infusão: a mistura água + grão fica em `alvoC`.
 * Tw = alvo + (0,41 ÷ L/kg) × (alvo − grão). Não conta o calor que a tina absorve (pré-aquecer a tina, ou somar 1-2 °C).
 */
export function temperaturaAguaMostura({ graoC, alvoC, litrosPorKg }) {
  if (!(litrosPorKg > 0) || !Number.isFinite(graoC) || !Number.isFinite(alvoC)) return null;
  return alvoC + (CALOR_ESPECIFICO_GRAO / litrosPorKg) * (alvoC - graoC);
}

/** CO₂ que a cerveja já tem (volumes) depois de fermentar até `celsius` (a maior temperatura que ela atingiu). */
export function co2Residual(celsius) {
  const f = fahrenheitDeCelsius(celsius);
  return 3.0378 - 0.050062 * f + 0.00026555 * f * f;
}

/** Gramas de cada açúcar por litro para subir 1 volume de CO₂ (dextrose: 15,195 g/galão; os outros relativos a ela). */
export const PRIMING_G_L_VOL = { SACAROSE: 3.65, DEXTROSE: 4.01, EXTRATO_SECO: 5.84, MEL: 4.64 };

/** Priming: gramas de açúcar para chegar a `co2Alvo` volumes em `litros`, depois de fermentar até `temperaturaMaxC`. */
export function primingGramas({ litros, co2Alvo, temperaturaMaxC, acucar = "SACAROSE" }) {
  const fator = PRIMING_G_L_VOL[acucar];
  if (!(litros > 0) || !(co2Alvo > 0) || !fator || !Number.isFinite(temperaturaMaxC)) return null;
  const residual = co2Residual(temperaturaMaxC);
  return { gramas: Math.max(0, (co2Alvo - residual) * litros * fator), co2_residual: residual, g_por_litro: Math.max(0, (co2Alvo - residual) * fator) };
}

// ---------------------------------------------------------------------------------------------------------------
// Refratômetro e densímetro
// ---------------------------------------------------------------------------------------------------------------
export const FATOR_REFRATOMETRO_PADRAO = 1.04;   // mosto lê ~4% acima de uma solução de sacarose de mesmo °P

/** Densidade a partir da leitura do refratômetro em mosto NÃO fermentado: °Brix ÷ fator → °P → SG. */
export function sgDeBrix(brix, fator = FATOR_REFRATOMETRO_PADRAO) {
  if (!Number.isFinite(brix) || !(fator > 0)) return null;
  return sgDePlato(brix / fator);
}

/**
 * FG pelo refratômetro com a cerveja fermentando (o álcool distorce a leitura). Equação cúbica de Sean Terrill
 * (2011), com as leituras divididas pelo fator do refratômetro. Devolve OG, FG, ABV e atenuação aparente.
 */
export function refratometro({ brixInicial, brixFinal, fator = FATOR_REFRATOMETRO_PADRAO }) {
  if (!Number.isFinite(brixInicial) || !Number.isFinite(brixFinal) || !(fator > 0) || brixInicial <= 0) return null;
  const o = brixInicial / fator;
  const f = brixFinal / fator;
  const fg = 1 - 0.0044993 * o + 0.011774 * f + 0.00027581 * o * o - 0.0012717 * f * f - 0.0000072800 * o ** 3 + 0.000063293 * f ** 3;
  const og = sgDePlato(o);
  const ok = fg <= og;
  return { og, fg, abv_pct: ok ? abv(og, fg).abv_pct : null, atenuacao_pct: ok && og > 1 ? ((og - fg) / (og - 1)) * 100 : null };
}

/** Densidade da água relativa a 60 °F na temperatura `celsius` (polinômio usual da correção do densímetro). */
function fatorTemperaturaDensimetro(celsius) {
  const f = fahrenheitDeCelsius(celsius);
  return 1.00130346 - 0.000134722124 * f + 0.00000204052596 * f * f - 0.00000000232820948 * f ** 3;
}

/** Corrige a leitura do densímetro feita a `tempC` para a temperatura de calibração dele (`calibracaoC`, 20 °C). */
export function corrigirDensimetro({ sg, tempC, calibracaoC = 20 }) {
  if (!Number.isFinite(sg) || !Number.isFinite(tempC) || !Number.isFinite(calibracaoC)) return null;
  return sg * (fatorTemperaturaDensimetro(tempC) / fatorTemperaturaDensimetro(calibracaoC));
}

// ---------------------------------------------------------------------------------------------------------------
// Densidades aferidas no lote (20/12/2026, pedido do responsável): a mesma OG/FG lida em vários instrumentos
// (densímetros, refratômetro, digital) → cada leitura corrigida para SG (escala, temperatura, zero na água, fator do
// refratômetro e álcool), o resultado de cada momento (mediana das leituras válidas) e o viés de cada instrumento
// contra os outros, lote a lote. Leitura: { momento: OG | DURANTE | FG, leitura (na escala do instrumento), temp_c,
// data, ignorar, inst: { id, nome, tipo: DENSIMETRO | REFRATOMETRO | DIGITAL, escala: SG | PLATO | BRIX,
// temp_calibracao_c, compensa_temperatura, leitura_agua, fator_brix } } (cópia do cadastro, 0015).
// ---------------------------------------------------------------------------------------------------------------
export const MOMENTOS_MEDICAO = ["OG", "DURANTE", "FG"];
/** Leitura a mais de 2 pontos (0,002) do resultado do momento = fora (com 3 ou mais leituras). */
export const TOLERANCIA_PONTOS = 2;

/** Leitura na escala do instrumento → SG. °P e °Brix de densímetro são % de sacarose: a mesma conta. */
export function sgDaEscala(v, escala = "SG") {
  if (!Number.isFinite(v)) return null;
  return escala === "SG" ? v : sgDePlato(v);
}

const mediana = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Chave do instrumento: o id do cadastro; sem id (genérico), tipo + nome. */
export const chaveInstrumento = (inst) => (inst?.id ? String(inst.id) : `${inst?.tipo ?? "DENSIMETRO"}|${String(inst?.nome ?? "").trim().toLowerCase()}`);

/**
 * Uma leitura → SG corrigida, com os passos da conta (a tela mostra o que foi feito com o número lido).
 * Densímetro/digital: escala → SG; temperatura da amostra (se o aparelho não compensa: correção usual para a
 * temperatura de calibração, nula = 20 °C); menos o zero na água. Refratômetro: °Brix (lido em °Brix, ou na escala de
 * densidade do aparelho e voltado a °Brix pela sacarose) − zero; no mosto ÷ fator → °P →
 * SG; com álcool (DURANTE/FG) a cúbica de Terrill, que precisa do °Brix da OG: `ogRef` = { brix } lido no mesmo
 * refratômetro ou { sg, fonte } (resultado da OG ou planejada), convertido em °Brix pelo fator.
 * Devolve { sg, brix (refratômetro, já sem o zero), passos: [{ k, ... }], aviso }.
 */
export function corrigirLeitura(m, { ogRef = null } = {}) {
  const inst = m?.inst ?? {};
  const v = m?.leitura === null || m?.leitura === undefined || m?.leitura === "" ? NaN : Number(m.leitura);
  if (!Number.isFinite(v)) return { sg: null, brix: null, passos: [], aviso: null };
  const passos = [];
  const zero = num(inst.leitura_agua, null);
  if (inst.tipo === "REFRATOMETRO") {
    const fator = num(inst.fator_brix, 0) > 0 ? Number(inst.fator_brix) : FATOR_REFRATOMETRO_PADRAO;
    // Refratômetro de escala dupla lido na escala de DENSIDADE (20/12/2026): essa escala é o °Brix do aparelho
    // passado a densidade pela tabela da sacarose (°Brix = °P da sacarose); volta ao °Brix e segue a mesma conta.
    const emSg = inst.escala === "SG";
    const lido = emSg ? platoDeSg(v) : v;
    if (emSg) passos.push({ k: "escala_refr", sg_lida: v, brix: lido });
    const zeroBrix = zero === null ? null : emSg ? platoDeSg(zero) : zero;
    const brix = zeroBrix !== null ? lido - zeroBrix : lido;
    if (zeroBrix) passos.push({ k: "zero", zero, zero_brix: zeroBrix, brix_lido: lido, brix });
    const sgMosto = sgDePlato(brix / fator);
    if (m.momento !== "DURANTE" && m.momento !== "FG") {
      passos.push({ k: "fator", fator, plato: brix / fator, sg: sgMosto });
      return { sg: sgMosto, brix, passos, aviso: null };
    }
    const brixOg = Number.isFinite(ogRef?.brix) ? ogRef.brix : ogRef?.sg > 1 ? platoDeSg(ogRef.sg) * fator : null;
    if (!(brixOg > 0)) {
      passos.push({ k: "fator", fator, plato: brix / fator, sg: sgMosto });
      return { sg: sgMosto, brix, passos, aviso: "SEM_OG" };
    }
    const t = refratometro({ brixInicial: brixOg, brixFinal: brix, fator });
    passos.push({ k: "alcool", fator, brix_og: brixOg, fonte: Number.isFinite(ogRef?.brix) ? "MESMO" : ogRef.fonte ?? "CONSENSO", sg_sem: sgMosto, sg: t.fg });
    return { sg: t.fg, brix, passos, aviso: null };
  }
  const escala = inst.escala === "PLATO" || inst.escala === "BRIX" ? inst.escala : "SG";
  let sg = sgDaEscala(v, escala);
  if (escala !== "SG") passos.push({ k: "escala", escala, sg });
  const temp = num(m.temp_c, null);
  if (temp !== null && !(inst.tipo === "DIGITAL" && inst.compensa_temperatura)) {     // densímetro de vidro: sempre corrige
    const cal = num(inst.temp_calibracao_c, 20);
    const novo = corrigirDensimetro({ sg, tempC: temp, calibracaoC: cal });
    if (novo !== null) { passos.push({ k: "temperatura", temp_c: temp, calibracao_c: cal, delta: novo - sg, sg: novo }); sg = novo; }
  }
  if (zero !== null) {
    const delta = escala === "SG" ? zero - 1 : sgDePlato(zero) - 1;
    if (Math.abs(delta) > 1e-9) { sg -= delta; passos.push({ k: "zero", zero, escala, delta: -delta, sg }); }
  }
  return { sg, brix: null, passos, aviso: null };
}

/** Resultado de um grupo de leituras corrigidas: mediana das válidas, quantas, a distância entre a maior e a menor. */
function resumirGrupo(itens) {
  const validas = itens.filter((x) => !x.ignorar && Number.isFinite(x.sg));
  const valor = mediana(validas.map((x) => x.sg));
  const n = validas.length;
  const dispersao = n ? (Math.max(...validas.map((x) => x.sg)) - Math.min(...validas.map((x) => x.sg))) * 1000 : 0;
  return { valor, n, dispersao_pontos: dispersao, diverge: n === 2 && dispersao > TOLERANCIA_PONTOS };
}

/**
 * As leituras do lote juntas. Por momento: OG e FG = mediana das leituras válidas (não ignoradas); DURANTE = uma
 * por data. Cada leitura: SG corrigida, passos, desvio do resultado do momento (pontos) e `fora` (> 2 pontos com 3
 * ou mais leituras). O refratômetro com álcool usa a OG lida NELE MESMO; sem ela, o resultado da OG; sem leitura de
 * OG, a OG planejada (`ogPlanejada`). ABV e atenuação reais pelos resultados de OG e FG.
 */
export function consolidarMedicoes(medicoes = [], { ogPlanejada = null } = {}) {
  const lista = Array.isArray(medicoes) ? medicoes : [];
  const momento = (m) => (MOMENTOS_MEDICAO.includes(m?.momento) ? m.momento : "OG");
  const corr = lista.map(() => null);
  lista.forEach((m, i) => { if (momento(m) === "OG") corr[i] = corrigirLeitura({ ...m, momento: "OG" }); });
  const grupoDe = (filtro) => lista.map((m, i) => ({ i, m })).filter(({ m }) => filtro(m));
  const comSg = (g) => g.map(({ i, m }) => ({ i, sg: corr[i]?.sg, ignorar: Boolean(m.ignorar) }));
  const og = resumirGrupo(comSg(grupoDe((m) => momento(m) === "OG")));
  lista.forEach((m, i) => {
    if (momento(m) === "OG") return;
    let ogRef = null;
    if (m?.inst?.tipo === "REFRATOMETRO") {
      const mesmo = lista.findIndex((o, j) => momento(o) === "OG" && !o.ignorar && corr[j]?.brix != null
        && chaveInstrumento(o.inst) === chaveInstrumento(m.inst) && num(o.inst?.fator_brix, 1.04) === num(m.inst?.fator_brix, 1.04));
      ogRef = mesmo >= 0 ? { brix: corr[mesmo].brix }
        : og.valor ? { sg: og.valor, fonte: "CONSENSO" } : ogPlanejada > 1 ? { sg: ogPlanejada, fonte: "PLANEJADA" } : null;
    }
    corr[i] = corrigirLeitura(m, { ogRef });
  });
  const fg = resumirGrupo(comSg(grupoDe((m) => momento(m) === "FG")));
  const datas = [...new Set(lista.filter((m) => momento(m) === "DURANTE").map((m) => m.data ?? ""))].sort();
  const durante = datas.map((d) => ({ data: d || null, ...resumirGrupo(comSg(grupoDe((m) => momento(m) === "DURANTE" && (m.data ?? "") === d))) }));
  const doGrupo = (m) => (momento(m) === "OG" ? og : momento(m) === "FG" ? fg : durante.find((x) => (x.data ?? "") === (m.data ?? "")));
  const leituras = lista.map((m, i) => {
    const c = corr[i] ?? { sg: null, passos: [] };
    const g = doGrupo(m);
    const desvio = Number.isFinite(c.sg) && g?.valor ? (c.sg - g.valor) * 1000 : null;
    return { indice: i, momento: momento(m), ...c, ignorada: Boolean(m?.ignorar), desvio_pontos: desvio,
      fora: !m?.ignorar && desvio !== null && g.n >= 3 && Math.abs(desvio) > TOLERANCIA_PONTOS };
  });
  const ok = og.valor > 1 && fg.valor > 0 && fg.valor <= og.valor;
  return {
    leituras, og, fg, durante,
    abv_pct: ok ? abv(og.valor, fg.valor).abv_pct : null,
    atenuacao_pct: ok ? ((og.valor - fg.valor) / (og.valor - 1)) * 100 : null,
  };
}

/**
 * Viés de cada instrumento nos lotes: em cada momento (DURANTE por data), a leitura dele menos a mediana das leituras
 * dos OUTROS instrumentos no mesmo momento (sem as marcadas "fora"), em pontos. Média, desvio-padrão e nº de comparações. Refratômetro: o fator
 * observado nas OGs (°Brix sem o zero ÷ °P dos outros), mediana como fator sugerido (com 2 ou mais comparações).
 * lotes: [{ medicoes, og_planejada, receita_id, nome }]. Devolve [{ chave, id, nome, tipo, n, media_pontos, dp_pontos,
 * fator_sugerido, n_fator, comparacoes: [{ receita_id, nome, momento, pontos }] }], mais comparações primeiro.
 */
export function viesInstrumentos(lotes = []) {
  const porChave = new Map();
  for (const lote of lotes ?? []) {
    const med = Array.isArray(lote?.medicoes) ? lote.medicoes : [];
    if (med.length < 2) continue;
    const c = consolidarMedicoes(med, { ogPlanejada: lote.og_planejada });
    const grupos = new Map();
    med.forEach((m, i) => {
      const l = c.leituras[i];
      if (l.ignorada || !Number.isFinite(l.sg)) return;
      const g = `${l.momento}|${l.momento === "DURANTE" ? m.data ?? "" : ""}`;
      if (!grupos.has(g)) grupos.set(g, []);
      grupos.get(g).push({ m, l, chave: chaveInstrumento(m.inst) });
    });
    for (const itens of grupos.values()) {
      for (const x of itens) {
        // Leitura marcada "fora" no lote não serve de referência para os outros (contaminaria a calibração deles);
        // ela mesma continua comparada com os outros (é assim que o instrumento que erra aparece).
        const outros = itens.filter((y) => y.chave !== x.chave && !y.l.fora).map((y) => y.l.sg);
        if (!outros.length) continue;
        const ref = mediana(outros);
        const e = porChave.get(x.chave) ?? { chave: x.chave, id: x.m.inst?.id ?? null, nome: x.m.inst?.nome ?? "", tipo: x.m.inst?.tipo ?? "DENSIMETRO", dif: [], fatores: [], comparacoes: [] };
        const pontosDif = (x.l.sg - ref) * 1000;
        e.dif.push(pontosDif);
        e.comparacoes.push({ receita_id: lote.receita_id ?? null, nome: lote.nome ?? "", momento: x.l.momento, pontos: pontosDif });
        if (e.tipo === "REFRATOMETRO" && x.l.momento === "OG" && x.l.brix > 0 && platoDeSg(ref) > 2) e.fatores.push(x.l.brix / platoDeSg(ref));
        porChave.set(x.chave, e);
      }
    }
  }
  return [...porChave.values()].map((e) => {
    const n = e.dif.length;
    const media = e.dif.reduce((s, v) => s + v, 0) / n;
    const dp = n > 1 ? Math.sqrt(e.dif.reduce((s, v) => s + (v - media) ** 2, 0) / (n - 1)) : null;
    return { chave: e.chave, id: e.id, nome: e.nome, tipo: e.tipo, n, media_pontos: media, dp_pontos: dp,
      fator_sugerido: e.fatores.length >= 2 ? mediana(e.fatores) : null, n_fator: e.fatores.length, comparacoes: e.comparacoes };
  }).sort((a, b) => b.n - a.n || a.nome.localeCompare(b.nome));
}

// ---------------------------------------------------------------------------------------------------------------
// Levedura: inoculação (pitch rate) e starter (27/11/2026). Células em BILHÕES; taxa em milhões de células por mL
// por °Plato. Necessárias = taxa × litros × °P (o 1000 do mL e o 1000 de milhão → bilhão se anulam).
// ---------------------------------------------------------------------------------------------------------------
/** Taxas usuais (M células/mL/°P): ale 0,75, lager 1,5; acima de OG 1,060 (alta densidade) ale 1,0 e lager 2,0. */
export const TAXA_INOCULACAO = { ALE: 0.75, ALE_FORTE: 1.0, LAGER: 1.5, LAGER_FORTE: 2.0 };
export const OG_ALTA_DENSIDADE = 1.06;
/** Premissas: levedura seca 15 bi/g (os fabricantes garantem ≥ 5-6, a contagem costuma dar 10-20; com 15, 1 sachê
 *  de 11,5 g em 23 L de 1,050 = 81% do ideal, perto do mínimo que o fabricante indica: 50 g/hL), sachê de 11,5 g,
 *  pacote líquido de 100 bi na fabricação, lama (fermento coletado) ~1 bi/mL, e a perda da líquida: 0,7% ao dia. */
export const LEVEDURA_PADRAO = { bilhoes_g_seca: 15, sache_g: 11.5, bilhoes_pacote_liquido: 100, bilhoes_ml_lama: 1, perda_dia_pct: 0.7 };
/** Starter: densidade usual 1,036; extrato seco de malte (DME) com ~4% de umidade. */
export const STARTER_SG_PADRAO = 1.036;
const DME_SOLIDOS = 0.96;

/** Taxa padrão pelo tipo da levedura (lager ou o resto) e pela OG. */
export function taxaInoculacaoPadrao(tipo, og) {
  const forte = num(og) > OG_ALTA_DENSIDADE;
  if (tipo === "LAGER") return forte ? TAXA_INOCULACAO.LAGER_FORTE : TAXA_INOCULACAO.LAGER;
  return forte ? TAXA_INOCULACAO.ALE_FORTE : TAXA_INOCULACAO.ALE;
}

/** Bilhões de células para inocular `litros` de mosto na densidade `og` com a `taxa` (M/mL/°P). */
export function celulasNecessarias({ og, litros, taxa }) {
  return num(taxa) * num(litros) * Math.max(0, platoDeSg(num(og, 1)));
}

/** Viabilidade (%) da levedura líquida pela data de fabricação ("AAAA-MM-DD"); sem data = 100 (fresca). */
export function viabilidadeLiquida(fabricacao, hoje = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(fabricacao ?? ""));
  if (!m) return { pct: 100, dias: null };
  const h = hoje instanceof Date ? hoje : new Date(hoje);
  const dias = Math.max(0, Math.floor((Date.UTC(h.getFullYear(), h.getMonth(), h.getDate()) - Date.UTC(+m[1], +m[2] - 1, +m[3])) / 86400000));
  return { pct: Math.max(0, Math.min(100, 100 - LEVEDURA_PADRAO.perda_dia_pct * dias)), dias };
}

/**
 * Bilhões de células de UMA levedura da receita pela forma e unidade; null = não dá para saber (slant, cultura em
 * pacote, seca em mL). Viabilidade só na líquida/lama (a seca quase não perde se guardada fechada na geladeira).
 */
export function celulasDaLevedura(item, opcoes = {}) {
  return origemDaLevedura(item, opcoes)?.bi ?? null;
}

/**
 * De onde vem o número de células de UMA levedura (14/12/2026, pedido do responsável: a tela mostrava o total sem dizer
 * de onde vinha). { base, quantidade, por_unidade (bi por unidade: g, sachê, pacote ou mL), viab_pct (só líquida/lama),
 * bi }. base: BI (informado), SECA_G, SECA_SACHE, LIQUIDA (pacote), LAMA (mL ou g de fermento coletado), DESCONHECIDA
 * (bi = null), VAZIA (sem quantidade, bi = 0).
 */
export function origemDaLevedura(item, { viabilidadePct = 100, bilhoesPorGrama = LEVEDURA_PADRAO.bilhoes_g_seca, bilhoesPorMl = LEVEDURA_PADRAO.bilhoes_ml_lama } = {}) {
  const q = num(item?.quantidade, NaN);
  if (!(q > 0)) return { base: "VAZIA", quantidade: 0, bi: 0 };
  const u = item.unidade ?? "PACOTE";
  if (u === "BILHOES_CELULAS") return { base: "BI", quantidade: q, bi: q };
  const viabPct = Math.max(0, num(viabilidadePct, 100));
  const viab = viabPct / 100;
  const bpg = num(bilhoesPorGrama, LEVEDURA_PADRAO.bilhoes_g_seca) || LEVEDURA_PADRAO.bilhoes_g_seca;
  const bpm = num(bilhoesPorMl, LEVEDURA_PADRAO.bilhoes_ml_lama) || LEVEDURA_PADRAO.bilhoes_ml_lama;
  if (item.forma === "SECA") {
    if (u === "G") return { base: "SECA_G", quantidade: q, por_unidade: bpg, bi: q * bpg };
    if (u === "PACOTE" || u === "UN") return { base: "SECA_SACHE", quantidade: q, por_unidade: LEVEDURA_PADRAO.sache_g * bpg, bi: q * LEVEDURA_PADRAO.sache_g * bpg };
    return { base: "DESCONHECIDA", quantidade: q, bi: null };
  }
  if (u === "ML" || u === "G") return { base: "LAMA", quantidade: q, por_unidade: bpm, viab_pct: viabPct, bi: q * bpm * viab };
  if (item.forma === "LIQUIDA" || item.forma == null) {
    return { base: "LIQUIDA", quantidade: q, por_unidade: LEVEDURA_PADRAO.bilhoes_pacote_liquido, viab_pct: viabPct, bi: q * LEVEDURA_PADRAO.bilhoes_pacote_liquido * viab };
  }
  return { base: "DESCONHECIDA", quantidade: q, bi: null };
}

/**
 * Starter de um passo: `celulas` (bi) em `litros` de mosto a `sg`.
 * AGITADOR (agitador magnético): modelo de Kai Troester (Braukaiser): até 1,4 bi por grama de extrato, cresce 1,4 bi/g;
 *   acima disso, (2,33 − 0,67 × bi/g) bi por grama (nada a partir de ~3,5 bi/g).
 * AGITAR (sem agitador, agitando de vez em quando): curva de Chris White pela concentração inicial (M células/mL),
 *   fator de crescimento = 12,55 × x^−0,4595 − 1, limitado a 0-6.
 * Devolve { final_bi, crescimento_bi, extrato_g, dme_g, agua_l }.
 */
export function crescimentoStarter({ celulas, litros, sg = STARTER_SG_PADRAO, metodo = "AGITADOR" }) {
  const l = num(litros);
  const c = Math.max(0, num(celulas));
  const g = num(sg, STARTER_SG_PADRAO) > 1 ? num(sg, STARTER_SG_PADRAO) : STARTER_SG_PADRAO;
  const massa = l * 1000 * g;                                // g de mosto
  const extrato = (massa * Math.max(0, platoDeSg(g))) / 100;  // g de extrato dissolvido
  let crescimento = 0;
  if (l > 0 && c > 0) {
    if (metodo === "AGITAR") {
      const x = c / l;                                       // bi/L = M/mL
      crescimento = c * Math.min(6, Math.max(0, 12.54793776 * x ** -0.4594858324 - 0.9994994906));
    } else {
      const porGrama = c / extrato;
      crescimento = (porGrama < 1.4 ? 1.4 : Math.max(0, 2.33 - 0.67 * porGrama)) * extrato;
    }
  }
  const dme = extrato / DME_SOLIDOS;
  return { final_bi: c + crescimento, crescimento_bi: crescimento, extrato_g: extrato, dme_g: dme, agua_l: Math.max(0, (massa - dme) / 1000) };
}

/** Menor starter (0,5 a 5 L, de 0,25 em 0,25) que chega a `alvo` bi; 0 = não precisa; null = um passo não chega. */
export function starterSugerido({ celulas, alvo, sg, metodo }) {
  if (num(celulas) >= num(alvo)) return 0;
  if (!(num(celulas) > 0)) return null;
  for (let l = 0.5; l <= 5 + 1e-9; l += 0.25) {
    if (crescimentoStarter({ celulas, litros: l, sg, metodo }).final_bi >= alvo) return l;
  }
  return null;
}

/**
 * Inoculação da receita. `leveduras` = as da receita (contam as da fermentação primária); `cfg` = o que a pessoa
 * escolheu (extras.inoculacao): { taxa, fabricacao, bilhoes_g, bilhoes_ml, starter: NENHUM|AGITADOR|AGITAR, starter_l, starter_sg }.
 * Campo vazio = padrão (taxa pelo tipo e OG; starter no tamanho sugerido).
 */
export function inoculacao({ leveduras = [], og, litros, cfg = {}, hoje = new Date() }) {
  const lista = leveduras.filter((y) => (y.etapa ?? "PRIMARIA") === "PRIMARIA" && num(y.quantidade) > 0);
  if (!lista.length) return null;
  const tipo = lista.some((y) => y.tipo === "LAGER") ? "LAGER" : "ALE";
  const taxaPadrao = taxaInoculacaoPadrao(tipo, og);
  const taxa = num(cfg.taxa) > 0 ? num(cfg.taxa) : taxaPadrao;
  const plato = Math.max(0, platoDeSg(num(og, 1)));
  const necessarias = celulasNecessarias({ og, litros, taxa });
  const liquida = lista.some((y) => y.forma !== "SECA" && y.unidade !== "BILHOES_CELULAS");
  const seca = lista.some((y) => y.forma === "SECA" && y.unidade !== "BILHOES_CELULAS");
  const viab = viabilidadeLiquida(cfg.fabricacao, hoje);
  const bilhoesG = num(cfg.bilhoes_g) > 0 ? num(cfg.bilhoes_g) : LEVEDURA_PADRAO.bilhoes_g_seca;
  const bilhoesMl = num(cfg.bilhoes_ml) > 0 ? num(cfg.bilhoes_ml) : LEVEDURA_PADRAO.bilhoes_ml_lama;
  const opcoes = { viabilidadePct: viab.pct, bilhoesPorGrama: bilhoesG, bilhoesPorMl: bilhoesMl };
  const itens = lista.map((y) => ({ nome: y.nome ?? "", unidade: y.unidade ?? "PACOTE", ...origemDaLevedura(y, opcoes) }));
  const porItem = itens.map((o) => o.bi);
  const lama = itens.some((o) => o.base === "LAMA");
  const desconhecida = porItem.some((c) => c === null);
  const tem = porItem.reduce((s, c) => s + (c ?? 0), 0);
  const taxaDe = (bi) => (num(litros) > 0 && plato > 0 ? bi / (num(litros) * plato) : null);
  const pctDe = (bi) => (necessarias > 0 ? (bi / necessarias) * 100 : null);

  // Quantos pacotes/gramas bastam sem starter (uma levedura só, em pacote ou g).
  let quantidadeIdeal = null;
  if (lista.length === 1 && !desconhecida) {
    const y = lista[0];
    const um = celulasDaLevedura({ ...y, quantidade: 1 }, opcoes);
    if (um > 0 && ["PACOTE", "UN"].includes(y.unidade ?? "PACOTE")) quantidadeIdeal = Math.max(1, Math.ceil(necessarias / um - 0.05));
    else if (um > 0 && y.unidade === "G") quantidadeIdeal = Math.ceil(necessarias / um);
  }

  const metodo = cfg.starter === "AGITADOR" || cfg.starter === "AGITAR" ? cfg.starter : null;
  const sg = num(cfg.starter_sg) > 1 ? num(cfg.starter_sg) : STARTER_SG_PADRAO;
  const sugerido = starterSugerido({ celulas: tem, alvo: necessarias, sg, metodo: metodo ?? "AGITADOR" });
  let starter = null;
  if (metodo) {
    const l = num(cfg.starter_l) > 0 ? num(cfg.starter_l) : sugerido || 0;
    const s = crescimentoStarter({ celulas: tem, litros: l, sg, metodo });
    starter = { metodo, litros: l, informado: num(cfg.starter_l) > 0, sg, ...s, taxa: taxaDe(s.final_bi), pct: pctDe(s.final_bi) };
  }
  const final = starter && starter.litros > 0 ? starter.final_bi : tem;
  return {
    tipo, og: num(og, 1), plato, litros: num(litros), taxa, taxa_padrao: taxaPadrao, taxa_informada: num(cfg.taxa) > 0,
    necessarias_bi: necessarias, tem_bi: tem, desconhecida, liquida, seca, viabilidade_pct: viab.pct, dias: viab.dias,
    bilhoes_g: bilhoesG, bilhoes_ml: bilhoesMl, lama, itens, taxa_real: taxaDe(tem), pct: pctDe(tem), quantidade_ideal: quantidadeIdeal,
    starter_sugerido_l: sugerido, starter, final_bi: final, final_pct: pctDe(final), situacao: situacaoInoculacao(pctDe(final)),
  };
}

/** Inoculação da receita como o editor e o relatório mostram: OG e volume medidos no lote, se houver; senão os
 *  planejados (`res` = calcularReceita). */
export function inoculacaoDaReceita(r, res, hoje = new Date()) {
  return inoculacao({
    leveduras: r?.leveduras ?? [],
    og: num(r?.og_medida) > 1 ? num(r.og_medida) : res?.og,
    litros: num(r?.volume_final_l) > 0 ? num(r.volume_final_l) : res?.volumes?.lote_l,
    cfg: r?.extras?.inoculacao ?? {},
    hoje,
  });
}

/** OK (90-250% do ideal), BAIXA (60-90%), MUITO_BAIXA (< 60%), ALTA (> 250%). */
export function situacaoInoculacao(pct) {
  if (pct == null) return null;
  if (pct < 60) return "MUITO_BAIXA";
  if (pct < 90) return "BAIXA";
  if (pct > 250) return "ALTA";
  return "OK";
}

// ---------------------------------------------------------------------------------------------------------------
// Química da água: sais e perfil de íons
// ---------------------------------------------------------------------------------------------------------------
export const IONS = ["calcio_ppm", "magnesio_ppm", "sodio_ppm", "sulfato_ppm", "cloreto_ppm", "bicarbonato_ppm"];

// Massas molares (g/mol). 1 g de sal em 1 L dá (massa do íon × quantos ÷ massa do sal) × 1000 mg/L (ppm).
const M = { Ca: 40.078, Mg: 24.305, Na: 22.990, SO4: 96.06, Cl: 35.453, HCO3: 61.017, H2O: 18.015, Zn: 65.38, ASCORBICO: 176.12 };
const ppmPorGL = (massaSal, partes) => Object.fromEntries(Object.entries(partes).map(([ion, m]) => [ion, (m / massaSal) * 1000]));
export const SAIS = {
  GESSO:             ppmPorGL(M.Ca + M.SO4 + 2 * M.H2O,      { calcio_ppm: M.Ca, sulfato_ppm: M.SO4 }),          // CaSO₄·2H₂O
  CLORETO_CALCIO:    ppmPorGL(M.Ca + 2 * M.Cl + 2 * M.H2O,   { calcio_ppm: M.Ca, cloreto_ppm: 2 * M.Cl }),       // CaCl₂·2H₂O
  SULFATO_MAGNESIO:  ppmPorGL(M.Mg + M.SO4 + 7 * M.H2O,      { magnesio_ppm: M.Mg, sulfato_ppm: M.SO4 }),        // MgSO₄·7H₂O (sal amargo)
  CLORETO_MAGNESIO:  ppmPorGL(M.Mg + 2 * M.Cl + 6 * M.H2O,   { magnesio_ppm: M.Mg, cloreto_ppm: 2 * M.Cl }),     // MgCl₂·6H₂O
  CLORETO_SODIO:     ppmPorGL(M.Na + M.Cl,                   { sodio_ppm: M.Na, cloreto_ppm: M.Cl }),            // NaCl (sal de cozinha)
  BICARBONATO_SODIO: ppmPorGL(M.Na + M.HCO3,                 { sodio_ppm: M.Na, bicarbonato_ppm: M.HCO3 }),      // NaHCO₃
  // Sulfato de zinco (20/12/2026, pedido do responsável): nutriente da levedura. Zinco fora dos 6 íons do perfil (fica em
  // `zinco_ppm`, dose de décimos de ppm); o sulfato entra no SO₄ (quase nada nas doses usuais).
  SULFATO_ZINCO:     ppmPorGL(M.Zn + M.SO4 + 7 * M.H2O,      { zinco_ppm: M.Zn, sulfato_ppm: M.SO4 }),           // ZnSO₄·7H₂O
  // Ácido ascórbico (vitamina C, 20/12/2026): antioxidante, sem íons; na mostura é um ácido fraco e entra no pH
  // (phMostura, `ascorbico_g`).
  ACIDO_ASCORBICO:   {},                                                                                         // C₆H₈O₆
};
/**
 * Solução de sulfato de zinco (20/12/2026, pedido do responsável): a dose (centésimos de grama) não se pesa numa balança
 * de cozinha. Dissolve-se uma quantidade pesável (`gramas` de sal) e completa-se com água até `ml`; a dose vai em mL.
 * Concentração = gramas ÷ mL (o volume é o final, da solução pronta).
 */
export const SOLUCAO_ZINCO_PADRAO = { gramas: 1, ml: 100 };
/** g de sal por mL da solução; null se faltar número. */
export function concentracaoSolucao(sol) {
  const g = Number(sol?.gramas), ml = Number(sol?.ml);
  return g > 0 && ml > 0 ? g / ml : null;
}
/** mL da solução que levam `gramas` de sal (e o contrário). */
export function mlDaSolucao(gramas, sol) {
  const c = concentracaoSolucao(sol);
  return c && Number(gramas) >= 0 ? Number(gramas) / c : null;
}
export function gramasDaSolucao(ml, sol) {
  const c = concentracaoSolucao(sol);
  return c && Number(ml) >= 0 ? Number(ml) * c : null;
}
/**
 * Conta da solução para um mosto de `litros`: mg de sal e de zinco por mL, ppm de zinco que 1 mL dá, e os mL (e gramas
 * de sal) para chegar a `alvoPpm` de zinco. Aviso de solução forte demais (acima de 0,5 g/mL não dissolve bem frio).
 */
export function solucaoZinco({ sol, litros, alvoPpm = 0.2 }) {
  const c = concentracaoSolucao(sol);
  if (!c) return null;
  const mgZnPorMl = c * SAIS.SULFATO_ZINCO.zinco_ppm;           // g/mL × 227,4 mg de Zn por g de sal
  const temMosto = Number(litros) > 0;
  const mlAlvo = temMosto && alvoPpm > 0 ? (alvoPpm * Number(litros)) / mgZnPorMl : null;
  return {
    g_por_ml: c, mg_sal_por_ml: c * 1000, mg_zn_por_ml: mgZnPorMl,
    ppm_por_ml: temMosto ? mgZnPorMl / Number(litros) : null,
    ml_para_alvo: mlAlvo, gramas_para_alvo: mlAlvo == null ? null : mlAlvo * c,
    forte_demais: c > 0.5,
  };
}

/** Zinco na água toda (mosto): faixa usual para a levedura, em ppm. Acima de ~0,5 sobra (e acima de 1 atrapalha). */
export const ZINCO_IDEAL = { min: 0.1, max: 0.3, alto: 0.5 };
export function leituraZinco(ppm) {
  if (!(ppm > 0)) return null;
  if (ppm < ZINCO_IDEAL.min) return "BAIXO";
  if (ppm <= ZINCO_IDEAL.max) return "IDEAL";
  if (ppm <= ZINCO_IDEAL.alto) return "ACEITAVEL";
  return "ALTO";
}

/**
 * Perfil final da água: origem diluída com água destilada/osmose (`diluicaoPct` % do volume) + sais (gramas no
 * volume `litros`, a água toda do dia). Devolve os íons (ppm), a relação sulfato/cloreto, a alcalinidade e a
 * alcalinidade residual (Kolbach, ppm como CaCO₃: alcalinidade − Ca/1,4 − Mg/1,7).
 */
export function perfilAgua({ origem = {}, diluicaoPct = 0, sais = [], litros }) {
  const fator = 1 - Math.min(100, Math.max(0, num(diluicaoPct))) / 100;
  const ions = Object.fromEntries(IONS.map((k) => [k, num(origem[k]) * fator]));
  let zinco = 0;
  if (litros > 0) {
    for (const s of sais) {
      const tabela = SAIS[s.sal];
      if (!tabela || !(num(s.gramas) > 0)) continue;
      for (const [ion, ppm] of Object.entries(tabela)) {
        const v = (ppm * num(s.gramas)) / litros;
        if (ion === "zinco_ppm") zinco += v;
        else ions[ion] += v;
      }
    }
  }
  const alcalinidade = ions.bicarbonato_ppm * (50.04 / M.HCO3);
  return {
    ions,
    zinco_ppm: zinco,
    sulfato_cloreto: ions.cloreto_ppm > 0 ? ions.sulfato_ppm / ions.cloreto_ppm : null,
    alcalinidade,
    alcalinidade_residual: alcalinidade - ions.calcio_ppm / 1.4 - ions.magnesio_ppm / 1.7,
  };
}

/** Onde o sal vai: "MOSTURA" ou "LAVAGEM". Sal sem etapa (receita antiga) conta como mostura. */
export const etapaSal = (s) => (s?.etapa === "LAVAGEM" ? "LAVAGEM" : "MOSTURA");

/**
 * Receita antiga guardava os sais na água TOTAL (sem etapa), divididos na proporção dos volumes. Converte cada um em
 * dois: o da mostura e o da lavagem, com os mesmos gramas finais (0,1 g). Sais que já têm etapa ficam como estão.
 */
export function separarSaisAntigos(sais = [], { aguaMostura, aguaTotal }) {
  if (!sais.some((s) => !s.etapa)) return sais;
  const fracao = aguaTotal > 0 ? Math.min(1, Math.max(0, aguaMostura / aguaTotal)) : 1;
  const r1 = (v) => Math.round(v * 10) / 10;
  return sais.flatMap((s) => {
    if (s.etapa) return [s];
    const g = num(s.gramas);
    const m = r1(g * fracao), l = r1(g * (1 - fracao));
    const partes = [];
    if (m > 0 || l <= 0) partes.push({ ...s, etapa: "MOSTURA", gramas: m });
    if (l > 0) partes.push({ ...s, etapa: "LAVAGEM", gramas: l });
    return partes;
  });
}

/** Leitura da relação sulfato/cloreto (faixas usuais). */
export function leituraSulfatoCloreto(r) {
  if (r == null) return null;
  if (r < 0.4) return "MUITO_MALTADA";
  if (r < 0.77) return "MALTADA";
  if (r <= 1.3) return "EQUILIBRADA";
  if (r <= 2) return "LEVEMENTE_AMARGA";
  return "SECA_AMARGA";
}

// ---------------------------------------------------------------------------------------------------------------
// pH estimado da mostura e ácido
// ---------------------------------------------------------------------------------------------------------------
// Balanço de cargas (no espírito de Kai Troester): cada malte "puxa" o pH para o pH que daria em água destilada
// (pHDI) com uma capacidade tampão (mEq por kg e por unidade de pH); a alcalinidade da água empurra para cima;
// cálcio e magnésio (Kolbach), ácidos e malte acidificado puxam para baixo. O pH é onde tudo se equilibra.
// Parâmetros calibrados por regras práticas (100% pilsen em destilada ≈ 5,7; Kolbach: +0,03 de pH por °dH de
// alcalinidade residual; 1% de malte acidificado ≈ −0,07; cerveja escura em água mole fica ácida demais).
// É uma ESTIMATIVA (±0,1 a 0,2), em temperatura ambiente.
export const PH_ALVO_PADRAO = 5.4;
const TAMPAO = { BASE: 40, CRISTAL: 80, TORRADO: 200 };          // mEq/(kg·pH)
const ACIDO_MALTE_ACIDIFICADO = 333;                              // mEq/kg (≈ 3% de ácido lático)
const PKA_LATICO = 3.86, PKA_CARBONICO = 6.35, PKA2_FOSFORICO = 7.2, PKA_ASCORBICO = 4.17;
/** mEq que 1 g de ácido ascórbico (sólido, 176,12 g/mol, 1 próton até o pH da mostura) libera no pH `ph`. */
export const meqAscorbicoPorG = (ph) => (1000 / M.ASCORBICO) / (1 + 10 ** (PKA_ASCORBICO - ph));

// Ácidos líquidos: mmol de ácido por mL (densidade × concentração ÷ massa molar).
export const ACIDOS = {
  LATICO_88:     { mmol_ml: (1.21 * 0.88 * 1000) / 90.08, tipo: "LATICO" },       // ≈ 11,8
  FOSFORICO_10:  { mmol_ml: (1.05 * 0.10 * 1000) / 97.995, tipo: "FOSFORICO" },   // ≈ 1,07
  FOSFORICO_85:  { mmol_ml: (1.685 * 0.85 * 1000) / 97.995, tipo: "FOSFORICO" },  // ≈ 14,6
};
/** mEq que 1 mL do ácido libera no pH `ph` (lático: 1 próton; fosfórico: o 1º inteiro + fração do 2º). */
function meqPorMl(acido, ph) {
  const a = ACIDOS[acido];
  if (!a) return 0;
  if (a.tipo === "LATICO") return a.mmol_ml / (1 + 10 ** (PKA_LATICO - ph));
  return a.mmol_ml * (1 + 1 / (1 + 10 ** (PKA2_FOSFORICO - ph)));
}

/** Como o malte se comporta na mostura: pH em água destilada, capacidade tampão e acidez extra. */
export function classificarMalte(f) {
  const nome = String(f.nome ?? "").toLowerCase();
  const srm = num(f.cor_srm);
  if (/acid|sauer/.test(nome)) return { classe: "ACIDIFICADO", ph_di: 5.7, tampao: TAMPAO.BASE, acido_meq_kg: ACIDO_MALTE_ACIDIFICADO };
  if (/carafa|roast|torrad|black|preto|chocolate|choc|patent|midnight|cevada torrada/.test(nome) || srm >= 200)
    return { classe: "TORRADO", ph_di: 4.7, tampao: TAMPAO.TORRADO, acido_meq_kg: 0 };
  if (/crystal|caramel|cara|crist|special b|caramunich|caravienne/.test(nome))
    return { classe: "CRISTAL", ph_di: 5.22 - 0.00504 * lovibondDeSrm(srm), tampao: TAMPAO.CRISTAL, acido_meq_kg: 0 };
  return { classe: "BASE", ph_di: Math.max(5.2, 5.76 - 0.025 * srm), tampao: TAMPAO.BASE, acido_meq_kg: 0 };
}

/**
 * pH estimado da mostura. `maltes`: [{ nome, cor_srm, quantidade_kg }] (só os que vão na mostura); `litros`: água da
 * mostura; `ions`: perfil da água (ppm) — com os sais; `acidos`: [{ acido, ml }] na mostura.
 */
export function phMostura({ maltes, litros, ions = {}, acidos = [], ascorbico_g = 0 }) {
  const kg = maltes.reduce((s, m) => s + num(m.quantidade_kg), 0);
  if (!(kg > 0) || !(litros > 0)) return null;
  const cls = maltes.map((m) => ({ ...classificarMalte(m), kg: num(m.quantidade_kg) }));
  const hco3 = (num(ions.bicarbonato_ppm) / 61.017) * litros;                                    // mEq
  const caMg = litros * (num(ions.calcio_ppm) / 20.04 / 3.5 + num(ions.magnesio_ppm) / 12.15 / 7);
  const balanco = (ph, extraAcidoMeq = 0) => {
    const maltes_ = cls.reduce((s, c) => s + c.tampao * c.kg * (ph - c.ph_di), 0);
    const alcalinidade = hco3 * (1 - 1 / (1 + 10 ** (PKA_CARBONICO - ph)));                         // HCO₃ que vira H₂CO₃
    const acidoMalte = cls.reduce((s, c) => s + (c.acido_meq_kg * c.kg) / (1 + 10 ** (PKA_LATICO - ph)), 0);
    const acidoLiq = acidos.reduce((s, a) => s + num(a.ml) * meqPorMl(a.acido, ph), 0);
    const ascorbico = num(ascorbico_g) * meqAscorbicoPorG(ph);
    return maltes_ - alcalinidade + caMg + acidoMalte + acidoLiq + ascorbico + extraAcidoMeq;
  };
  const resolver = (extra = 0) => {
    let lo = 3.5, hi = 7.5;
    for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (balanco(m, extra) > 0) hi = m; else lo = m; }
    return (lo + hi) / 2;
  };
  const ph = resolver();
  // Ácido que falta (mEq) para chegar ao alvo: o que zera o balanço no pH alvo.
  const acidoPara = (alvo) => Math.max(0, -balanco(alvo));
  return {
    ph,
    ph_sem_acido: acidos.length ? phMostura({ maltes, litros, ions, acidos: [], ascorbico_g }).ph : ph,
    meq_para: acidoPara,
    ml_para: (alvo, acido = "LATICO_88") => acidoPara(alvo) / meqPorMl(acido, alvo),
    classes: cls.map((c) => c.classe),
  };
}

/** Cor em SRM pela fórmula de Morey, a partir das MCU (Σ lb × °L ÷ galão). */
export function srmMorey(mcu) {
  return mcu > 0 ? 1.4922 * mcu ** 0.6859 : 0;
}

// ---------------------------------------------------------------------------------------------------------------
// Receita
// ---------------------------------------------------------------------------------------------------------------

/** Açúcar (kg de sacarose equivalente) de uma adição de fermentável, antes da eficiência. */
export function acucarDoFermentavel(f) {
  let kg = num(f.quantidade_kg) * (num(f.rendimento_pct) / 100) * (1 - num(f.umidade_pct) / 100);
  if (f.tipo === "GRAO" && f.etapa !== "MOSTURA") kg *= FATOR_GRAO_FORA_MOSTURA;
  return kg;
}

/**
 * Calcula a receita. `r` usa os mesmos nomes de coluna do banco (tabela receitas + listas das adições):
 *   volume_lote_l, eficiencia_pct, fervura_min, evaporacao_l_h, perda_panela_l, absorcao_grao_l_kg,
 *   relacao_agua_grao_l_kg, perda_tina_l,
 *   fermentaveis: [{ tipo, rendimento_pct, umidade_pct, cor_srm, fermentavel_pct, quantidade_kg, etapa }],
 *   lupulos:      [{ alfa_pct, quantidade_g, etapa, tempo_min }],
 *   leveduras:    [{ atenuacao_pct }]
 */
export function calcularReceita(r) {
  const lote = num(r.volume_lote_l);
  const perdaPanela = num(r.perda_panela_l);
  const fervuraMin = num(r.fervura_min);
  const evaporacao = num(r.evaporacao_l_h);
  const eficiencia = num(r.eficiencia_pct) / 100;
  const fermentaveis = r.fermentaveis ?? [];
  const lupulos = r.lupulos ?? [];
  const leveduras = r.leveduras ?? [];

  // Volumes. Pós-fervura = lote + perda na panela (trub/chiller); a OG é a do mosto ao fim da fervura.
  const posFervura = lote + perdaPanela;
  const preFervura = posFervura + evaporacao * (fervuraMin / 60);
  const fracaoAoFermentador = posFervura > 0 ? Math.min(1, Math.max(0, lote / posFervura)) : 1;

  // Açúcares. Do amido (grão/adjunto): leva a eficiência. Pronto (extrato, açúcar, mel, fruta): não leva,
  // mas perde a parte que fica na panela (perda_panela). Não fermentável = (100 − fermentavel_pct) %.
  let doAmido = 0;
  let pronto = 0;
  let naoFermentavel = 0;
  let naPanela = 0;          // açúcar na panela durante a fervura (para a gravidade do lúpulo)
  const porItem = fermentaveis.map((f) => {
    const bruto = acucarDoFermentavel(f);
    const ehPronto = ACUCAR_PRONTO.has(f.tipo);
    const efetivo = ehPronto ? bruto * fracaoAoFermentador : bruto * eficiencia;
    const fracaoNaoFerm = 1 - num(f.fermentavel_pct, 100) / 100;
    if (ehPronto) pronto += efetivo;
    else doAmido += efetivo;
    naoFermentavel += efetivo * fracaoNaoFerm;
    if (NA_PANELA.has(f.etapa)) naPanela += ehPronto ? bruto : bruto * eficiencia;
    return { acucar_kg: efetivo };
  });
  const acucarTotal = doAmido + pronto;
  const kgTotal = fermentaveis.reduce((s, f) => s + num(f.quantidade_kg), 0);

  const og = sgDeAcucar(acucarTotal, posFervura);
  const pontosNaoFerm = naoFermentavel > 0 ? pontos(sgDeAcucar(naoFermentavel, posFervura)) : 0;

  // FG: a levedura de MAIOR atenuação manda; com levedura sem atenuação, 75%.
  let atenuacao = 0;
  for (const y of leveduras) atenuacao = Math.max(atenuacao, num(y.atenuacao_pct));
  if (leveduras.length > 0 && atenuacao <= 0) atenuacao = ATENUACAO_PADRAO_PCT;
  const pontosFg = (pontos(og) - pontosNaoFerm) * (1 - atenuacao / 100) + pontosNaoFerm;
  const fg = sgDePontos(pontosFg);
  const alcool = abv(og, fg);

  // Gravidade na panela: o volume cai com a evaporação; em t minutos antes do fim = pós-fervura + evaporação × t.
  const sgNaPanela = (minAntesDoFim) => sgDeAcucar(naPanela, posFervura + evaporacao * (minAntesDoFim / 60));
  const sgMediaNaPanela = (minutos) => {
    if (!(minutos > 0)) return sgNaPanela(0);
    const passos = 20;
    let soma = 0;
    for (let i = 0; i <= passos; i++) soma += sgNaPanela((minutos * i) / passos) * (i === 0 || i === passos ? 0.5 : 1);
    return soma / passos;
  };
  const sgPreFervura = sgNaPanela(fervuraMin);

  // IBU (Tinseth). Whirlpool: Tinseth pelos minutos do whirlpool, na gravidade do fim da fervura, × velocidade
  // de isomerização na temperatura (Malowicz; sem temperatura = 80 °C). Os lúpulos da fervura continuam na panela
  // durante o whirlpool: ganham a utilização de Tinseth entre t e t + whirlpool, × o mesmo fator. Whirlpool da
  // receita = o mais longo; temperatura = média ponderada pelos gramas. Dry hop, mostura e envase = 0.
  const tempWhirlpool = (h) => num(h.temperatura_c, TEMPERATURA_WHIRLPOOL_PADRAO_C) || TEMPERATURA_WHIRLPOOL_PADRAO_C;
  const whirlpools = lupulos.filter((h) => h.etapa === "WHIRLPOOL" && num(h.tempo_min) > 0);
  const minWhirlpool = whirlpools.reduce((m, h) => Math.max(m, num(h.tempo_min)), 0);
  const gramasWhirlpool = whirlpools.reduce((s, h) => s + num(h.quantidade_g), 0);
  const fatorWhirlpool = gramasWhirlpool > 0
    ? fatorIsomerizacao(whirlpools.reduce((s, h) => s + tempWhirlpool(h) * num(h.quantidade_g), 0) / gramasWhirlpool)
    : 0;
  const sgFimFervura = sgNaPanela(0);
  const ibuPorItem = lupulos.map((h) => {
    let minutos = 0;
    let ajuste = 1;
    let sgMosto = null;
    if (h.etapa === "FERVURA") minutos = Math.min(num(h.tempo_min), fervuraMin || num(h.tempo_min));
    else if (h.etapa === "PRIMEIRO_MOSTO") { minutos = fervuraMin; ajuste = AJUSTE_PRIMEIRO_MOSTO; }
    else if (h.etapa === "WHIRLPOOL") {
      minutos = num(h.tempo_min);
      ajuste = fatorIsomerizacao(tempWhirlpool(h));
      sgMosto = sgFimFervura;
    }
    const lup = { alfaPct: num(h.alfa_pct), gramas: num(h.quantidade_g), litros: lote };
    let ibu = minutos > 0 ? ajuste * ibuTinseth({ ...lup, minutos, sgMosto: sgMosto ?? sgMediaNaPanela(minutos) }) : 0;
    if ((h.etapa === "FERVURA" || h.etapa === "PRIMEIRO_MOSTO") && minWhirlpool > 0) {
      ibu += fatorWhirlpool * (ibuTinseth({ ...lup, minutos: minutos + minWhirlpool, sgMosto: sgFimFervura })
        - ibuTinseth({ ...lup, minutos, sgMosto: sgFimFervura }));
    }
    return { ibu, g_l: lote > 0 ? num(h.quantidade_g) / lote : 0 };
  });
  const ibu = ibuPorItem.reduce((s, x) => s + x.ibu, 0);

  // Cor (Morey): MCU = Σ lb × °L ÷ galão, no volume pós-fervura.
  let mcu = 0;
  if (posFervura > 0) {
    for (const f of fermentaveis) {
      mcu += (num(f.quantidade_kg) * KG_PARA_LB * lovibondDeSrm(num(f.cor_srm))) / (posFervura * L_PARA_GAL);
    }
  }
  const corSrm = srmMorey(mcu);

  // Água: grão na mostura absorve. Necessária = pré-fervura + absorção + perda na tina. A água da mostura e a de
  // lavagem são as que o cervejeiro informa (0010); campo vazio = sugestão: mostura = kg de grão × relação água/grão,
  // lavagem = o que falta para a necessária. Sais, pH e temperatura da água usam os litros informados.
  const graosKg = fermentaveis
    .filter((f) => f.etapa === "MOSTURA" && !ACUCAR_PRONTO.has(f.tipo))
    .reduce((s, f) => s + num(f.quantidade_kg), 0);
  const absorcao = graosKg * num(r.absorcao_grao_l_kg, 1);
  const aguaNecessaria = preFervura + absorcao + (graosKg > 0 ? num(r.perda_tina_l) : 0);
  const informado = (v) => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
  const mosturaInformada = informado(r.agua_mostura_l) && Number(r.agua_mostura_l) > 0;
  const lavagemInformada = informado(r.agua_lavagem_l) && Number(r.agua_lavagem_l) >= 0;
  const mosturaSugerida = Math.min(aguaNecessaria, graosKg * num(r.relacao_agua_grao_l_kg, 3));
  const aguaMostura = mosturaInformada ? Number(r.agua_mostura_l) : mosturaSugerida;
  const lavagemSugerida = Math.max(0, aguaNecessaria - aguaMostura);
  const aguaLavagem = lavagemInformada ? Number(r.agua_lavagem_l) : lavagemSugerida;
  const aguaTotal = aguaMostura + aguaLavagem;
  // Temperatura da água da mostura: para chegar ao 1º passo da mostura com o grão na temperatura informada.
  const primeiroPasso = (r.mostura ?? []).find((m) => Number.isFinite(Number(m.temperatura_c)) && m.temperatura_c !== null);
  const tempAguaMostura = graosKg > 0 && primeiroPasso
    ? temperaturaAguaMostura({ graoC: num(r.temp_grao_c, 20), alvoC: num(primeiroPasso.temperatura_c), litrosPorKg: aguaMostura / graosKg })
    : null;
  // Água do dia: origem (cópia na receita) + diluição; sais separados por água — os da mostura dissolvidos na água da
  // mostura, os da lavagem na água de lavagem (cada perfil é calculado à parte). "Panela" = as duas juntas (o que
  // chega à fervura: sabor, sulfato/cloreto).
  const sais =(r.sais ?? []).map((x) => ({ ...x, etapa: etapaSal(x) }));
  const temAgua = r.agua_origem || sais.length;
  const perfilDe = (lista, litros) => ({
    ...perfilAgua({ origem: r.agua_origem ?? {}, diluicaoPct: r.agua_diluicao_pct, sais: lista, litros }),
    litros,
    sais_g: lista.reduce((s, x) => s + Math.max(0, num(x.gramas)), 0),
  });
  const agua = temAgua
    ? {
        mostura: perfilDe(sais.filter((x) => x.etapa === "MOSTURA"), aguaMostura),
        lavagem: perfilDe(sais.filter((x) => x.etapa === "LAVAGEM"), aguaLavagem),
        panela: perfilDe(sais, aguaTotal),
        base: perfilDe([], aguaTotal),               // água de base sem sais (coluna "Base" do perfil)
      }
    : null;
  // pH estimado da mostura: grãos da mostura, água da mostura (só com os sais da mostura), ácidos na mostura.
  const maltesMostura = fermentaveis.filter((f) => f.etapa === "MOSTURA" && !ACUCAR_PRONTO.has(f.tipo) && num(f.quantidade_kg) > 0);
  const ionsMostura = agua?.mostura.ions ?? perfilAgua({ origem: {}, litros: aguaMostura }).ions;
  const mostura = maltesMostura.length && aguaMostura > 0
    ? phMostura({ maltes: maltesMostura, litros: aguaMostura, ions: ionsMostura, acidos: r.acidos ?? [],
        ascorbico_g: sais.filter((x) => x.etapa === "MOSTURA" && x.sal === "ACIDO_ASCORBICO").reduce((s, x) => s + Math.max(0, num(x.gramas)), 0) })
    : null;
  const phMosturaRes = mostura
    ? { ph: mostura.ph, ph_sem_acido: mostura.ph_sem_acido, alvo: PH_ALVO_PADRAO,
        latico_88_ml: mostura.ml_para(PH_ALVO_PADRAO, "LATICO_88"), fosforico_10_ml: mostura.ml_para(PH_ALVO_PADRAO, "FOSFORICO_10") }
    : null;
  // Priming do lote: volume real (ou o planejado); temperatura = a maior da fermentação (sem passos: 20 °C).
  const tempsFerm = (r.fermentacao ?? []).flatMap((f) => [f.temperatura_c, f.temperatura_fim_c]).filter((t) => t !== null && t !== undefined && t !== "").map(Number);
  const tempMaxFerm = tempsFerm.length ? Math.max(...tempsFerm) : 20;
  const priming = num(r.co2_alvo_vol) > 0
    ? { ...primingGramas({ litros: num(r.volume_final_l) || lote, co2Alvo: num(r.co2_alvo_vol), temperaturaMaxC: tempMaxFerm, acucar: r.priming_acucar || "SACAROSE" }),
        temperatura_max_c: tempMaxFerm, litros: num(r.volume_final_l) || lote, acucar: r.priming_acucar || "SACAROSE" }
    : null;

  // O que aconteceu no lote (receita = lote): OG/FG medidas e volume real no fermentador.
  // Eficiência real: açúcar que a OG medida representa no volume real pós-fervura (volume final + perda na panela),
  // menos o açúcar pronto (extrato, açúcar...), dividido pelo açúcar que o grão podia dar (sem a eficiência).
  function medido() {
    const ogM = num(r.og_medida, null);
    const fgM = num(r.fg_medida, null);
    const volM = num(r.volume_final_l, null);
    const m = { og: ogM, fg: fgM, volume_final_l: volM, eficiencia_pct: null, abv_pct: null, atenuacao_pct: null };
    if (ogM > 1 && eficiencia > 0 && doAmido > 0) {
      const amidoPossivel = doAmido / eficiencia;
      const realAmido = acucarDeSg(ogM, (volM ?? lote) + perdaPanela) - pronto;
      m.eficiencia_pct = Math.max(0, (realAmido / amidoPossivel) * 100);
    }
    if (ogM > 1 && fgM > 0 && fgM <= ogM) {
      m.abv_pct = abv(ogM, fgM).abv_pct;
      m.atenuacao_pct = ((ogM - fgM) / (ogM - 1)) * 100;
    }
    return m;
  }

  return {
    og,
    fg,
    abv_pct: alcool.abv_pct,
    abv_metodo: alcool.metodo,
    atenuacao_pct: atenuacao,
    ibu,
    cor_srm: corSrm,
    cor_ebc: ebcDeSrm(corSrm),
    bu_gu: pontos(og) > 0 ? ibu / pontos(og) : 0,
    sg_pre_fervura: sgPreFervura,
    volumes: {
      pre_fervura_l: preFervura,
      pos_fervura_l: posFervura,
      lote_l: lote,
      graos_kg: graosKg,
      fermentaveis_kg: kgTotal,
      absorcao_l: absorcao,
      agua_total_l: aguaTotal,                       // mostura + lavagem (as usadas nos cálculos)
      agua_necessaria_l: aguaNecessaria,             // para chegar ao pré-fervura planejado
      agua_diferenca_l: aguaTotal - aguaNecessaria,  // > 0 sobra, < 0 falta (só quando o cervejeiro informa)
      agua_mostura_l: aguaMostura,
      agua_mostura_sugerida_l: mosturaSugerida,
      agua_mostura_informada: mosturaInformada,
      relacao_agua_grao_l_kg: graosKg > 0 ? aguaMostura / graosKg : null,
      temperatura_agua_mostura_c: tempAguaMostura,
      agua_lavagem_l: aguaLavagem,
      agua_lavagem_sugerida_l: lavagemSugerida,
      agua_lavagem_informada: lavagemInformada,
    },
    // Por item: % do peso do grist, % do açúcar e a parte da OG que vem dele (pontos da OG × fração do açúcar).
    fermentaveis: porItem.map((x, i) => {
      const fracao = acucarTotal > 0 ? x.acucar_kg / acucarTotal : 0;
      return {
        ...x,
        pct_peso: kgTotal > 0 ? (num(fermentaveis[i].quantidade_kg) / kgTotal) * 100 : 0,
        pct_acucar: fracao * 100,
        pontos_og: fracao * pontos(og),
        indice: i,
      };
    }),
    lupulos: ibuPorItem,
    medido: medido(),
    priming,
    agua,
    ph_mostura: phMosturaRes,
    avisos: [
      ...(leveduras.length === 0 && fermentaveis.length > 0 ? ["SEM_LEVEDURA"] : []),
      ...(lote <= 0 ? ["SEM_VOLUME"] : []),
    ],
  };
}

/** Confere a receita com as faixas do estilo: para cada indicador, ABAIXO | DENTRO | ACIMA | null (sem faixa). */
export function compararComEstilo(res, e) {
  if (!e) return null;
  const faixa = (v, min, max) => {
    if (min == null && max == null) return null;
    if (min != null && v < Number(min)) return "ABAIXO";
    if (max != null && v > Number(max)) return "ACIMA";
    return "DENTRO";
  };
  return {
    og: faixa(res.og, e.og_min, e.og_max),
    fg: faixa(res.fg, e.fg_min, e.fg_max),
    ibu: faixa(res.ibu, e.ibu_min, e.ibu_max),
    cor_srm: faixa(res.cor_srm, e.cor_srm_min, e.cor_srm_max),
    abv_pct: faixa(res.abv_pct, e.abv_min_pct, e.abv_max_pct),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Ajustes automáticos (E3): chegar a uma OG ou a um IBU. Item com `travado: true` não muda.
// ---------------------------------------------------------------------------------------------------------------
/** Etapas de lúpulo que entram no IBU (Tinseth). */
export const ETAPAS_IBU = new Set(["FERVURA", "PRIMEIRO_MOSTO"]);

const comQuantidades = (r, chave, campo, fn) => ({ ...r, [chave]: (r[chave] ?? []).map((x, i) => ({ ...x, [campo]: fn(x, i) })) });
const arredonda = (v, casas) => Number(v.toFixed(casas));

/**
 * Escala os fermentáveis destravados (com quantidade > 0) pelo MESMO fator até a OG chegar ao alvo.
 * A OG cresce com o fator (função monótona): busca por bisseção. Quantidades arredondadas ao grama.
 * Devolve { ok: true, quantidades, fator, og } ou { ok: false, motivo: SEM_LIVRES | TRAVADOS_PASSAM | INALCANCAVEL }.
 */
export function ajustarParaOG(r, alvo) {
  const fs = r.fermentaveis ?? [];
  const livre = fs.map((f) => !f.travado && num(f.quantidade_kg) > 0);
  if (!livre.some(Boolean)) return { ok: false, motivo: "SEM_LIVRES" };
  const ogCom = (fator) => calcularReceita(comQuantidades(r, "fermentaveis", "quantidade_kg", (f, i) => (livre[i] ? num(f.quantidade_kg) * fator : num(f.quantidade_kg)))).og;
  if (ogCom(0) >= alvo) return { ok: false, motivo: "TRAVADOS_PASSAM" };
  let hi = 1;
  while (ogCom(hi) < alvo && hi < 1024) hi *= 2;
  if (ogCom(hi) < alvo) return { ok: false, motivo: "INALCANCAVEL" };
  let lo = 0;
  for (let k = 0; k < 60; k++) {
    const meio = (lo + hi) / 2;
    if (ogCom(meio) < alvo) lo = meio;
    else hi = meio;
  }
  const fator = (lo + hi) / 2;
  const quantidades = fs.map((f, i) => (livre[i] ? arredonda(num(f.quantidade_kg) * fator, 3) : f.quantidade_kg ?? null));
  const og = calcularReceita(comQuantidades(r, "fermentaveis", "quantidade_kg", (f, i) => quantidades[i])).og;
  return { ok: true, quantidades, fator, og };
}

/** Lúpulos que podem ser ajustados para o IBU: destravados, na fervura (tempo > 0) ou no primeiro mosto. */
export function lupulosAjustaveis(r) {
  const fervura = num(r.fervura_min);
  return (r.lupulos ?? [])
    .map((h, i) => ({ i, minutos: h.etapa === "PRIMEIRO_MOSTO" ? fervura : num(h.tempo_min) }))
    .filter(({ i, minutos }) => !r.lupulos[i].travado && ETAPAS_IBU.has(r.lupulos[i].etapa) && minutos > 0)
    .sort((a, b) => b.minutos - a.minutos);           // o de amargor (mais tempo) primeiro
}

/**
 * Muda só UM lúpulo (o de amargor = mais tempo, ou o `indice` escolhido) até o IBU total chegar ao alvo.
 * IBU é proporcional aos gramas (a gravidade não depende do lúpulo): regra de três. Gramas com 1 casa.
 * Devolve { ok: true, indice, gramas, ibu } ou { ok: false, motivo: SEM_AMARGOR | SEM_EFEITO | OUTROS_PASSAM, ibuOutros }.
 */
export function ajustarParaIBU(r, alvo, indice) {
  const ajustaveis = lupulosAjustaveis(r);
  if (!ajustaveis.length) return { ok: false, motivo: "SEM_AMARGOR" };
  const i = ajustaveis.some((a) => a.i === indice) ? indice : ajustaveis[0].i;
  // IBU é linear nos gramas DESTE lúpulo com os outros fixos (inclusive a parte que ele ganha no whirlpool):
  // mede com 0 g e com 1 g.
  const ibuCom = (g) => calcularReceita(comQuantidades(r, "lupulos", "quantidade_g", (h, j) => (j === i ? g : num(h.quantidade_g)))).ibu;
  const ibuOutros = ibuCom(0);
  const porGrama = ibuCom(1) - ibuOutros;
  if (!(porGrama > 0)) return { ok: false, motivo: "SEM_EFEITO", indice: i, ibuOutros };
  const gramas = (alvo - ibuOutros) / porGrama;
  if (gramas < 0) return { ok: false, motivo: "OUTROS_PASSAM", indice: i, ibuOutros };
  const g = arredonda(gramas, 1);
  const ibu = calcularReceita(comQuantidades(r, "lupulos", "quantidade_g", (h, j) => (j === i ? g : num(h.quantidade_g)))).ibu;
  return { ok: true, indice: i, gramas: g, ibu };
}

/**
 * Régua do estilo (barra vital): onde o valor cai em relação à faixa do estilo.
 * O eixo vai da faixa menos `folga` × largura até a faixa mais `folga` × largura (para ver o quanto está fora).
 * Estado: ABAIXO | PERTO_MIN | DENTRO | PERTO_MAX | ACIMA; "perto" = dentro, a menos de `perto` × largura da borda.
 * Arredondar o valor na precisão da tela ANTES (1,0439 aparece 1,044 e não deve sair "abaixo" de 1,044).
 * Sem mínimo E máximo, devolve null (sem régua).
 */
export function reguaDoEstilo(valor, min, max, { folga = 0.25, perto = 0.1 } = {}) {
  if (min === null || min === undefined || max === null || max === undefined || !Number.isFinite(Number(valor))) return null;
  const a = Math.min(Number(min), Number(max));
  const b = Math.max(Number(min), Number(max));
  const v = Number(valor);
  const largura = b - a > 0 ? b - a : Math.abs(a) * 0.1 || 1;
  const eixoIni = a - folga * largura;
  const eixoFim = b + folga * largura;
  const pos = (x) => Math.min(1, Math.max(0, (x - eixoIni) / (eixoFim - eixoIni)));
  let estado = "DENTRO";
  if (v < a) estado = "ABAIXO";
  else if (v > b) estado = "ACIMA";
  else if (b > a && v - a < perto * largura) estado = "PERTO_MIN";
  else if (b > a && b - v < perto * largura) estado = "PERTO_MAX";
  return { estado, pos: pos(v), ini: pos(a), fim: pos(b), eixo: [eixoIni, eixoFim], foraDoEixo: v < eixoIni || v > eixoFim };
}

/** Interpola uma cor (#rrggbb) numa escala [[valor, [r, g, b]], ...] em ordem crescente; fora dela, a ponta. */
function corNaEscala(escala, s) {
  s = Math.max(escala[0][0], Math.min(escala[escala.length - 1][0], s));
  let i = escala.findIndex(([v]) => v >= s);
  if (i <= 0) i = 1;
  const [v0, c0] = escala[i - 1];
  const [v1, c1] = escala[i];
  const t = v1 > v0 ? (s - v0) / (v1 - v0) : 0;
  const hex = c0.map((c, k) => Math.round(c + (c1[k] - c) * t).toString(16).padStart(2, "0")).join("");
  return `#${hex}`;
}

const ESCALA_CERVEJA = [
  [0, [255, 245, 200]], [2, [248, 227, 120]], [4, [234, 189, 60]], [6, [222, 155, 30]], [9, [198, 120, 20]],
  [12, [172, 90, 15]], [16, [140, 62, 12]], [20, [110, 42, 10]], [26, [80, 28, 8]], [35, [50, 18, 6]], [40, [30, 10, 4]],
];

/** Cor aproximada da CERVEJA para a tela (#rrggbb) a partir do SRM. Acima de 40 SRM a cerveja é preta. */
export function corHexDeSrm(srm) {
  return corNaEscala(ESCALA_CERVEJA, num(srm));
}

// Cor do GRÃO, não da cerveja (24/11/2026): o SRM do malte é a cor do mosto de laboratório feito só com ele, por isso
// cristal (45-160) e torrado (300-600) passavam do fim da escala da cerveja e saíam todos pretos. Escala própria, no
// logaritmo do SRM: palha (pilsen) → dourado (munique) → castanho (cristal) → marrom (chocolate) → preto (carafa).
const ESCALA_MALTE = [
  [1, [242, 228, 182]], [2, [236, 215, 158]], [4, [228, 196, 128]], [8, [214, 168, 92]], [15, [200, 142, 68]],
  [30, [180, 114, 52]], [60, [150, 86, 40]], [120, [116, 62, 30]], [250, [78, 42, 24]], [400, [48, 28, 18]],
  [600, [26, 17, 12]],
].map(([v, c]) => [Math.log(v), c]);

/** Cor aproximada do MALTE (do grão) para a tela (#rrggbb) a partir do SRM do malte. */
export function corHexDeMalte(srm) {
  return corNaEscala(ESCALA_MALTE, Math.log(Math.max(1, num(srm))));
}

/**
 * Quanto a receita cabe no estilo. `res`: { og, fg, abv_pct, ibu, cor_srm } (de calcularReceita).
 * Só conta o parâmetro que tem faixa no estilo e valor na receita.
 * dentro = quantos estão na faixa; distancia = soma do quanto cada um passa da faixa, em larguras da faixa
 * (0 = tudo dentro). Serve para ordenar estilos do mais parecido ao menos parecido.
 */
export function encaixeEstilo(estilo, res) {
  const pares = [
    [res?.og, estilo?.og_min, estilo?.og_max],
    [res?.fg, estilo?.fg_min, estilo?.fg_max],
    [res?.abv_pct, estilo?.abv_min_pct, estilo?.abv_max_pct],
    [res?.ibu, estilo?.ibu_min, estilo?.ibu_max],
    [res?.cor_srm, estilo?.cor_srm_min, estilo?.cor_srm_max],
  ];
  let dentro = 0, total = 0, distancia = 0;
  for (const [v, mn, mx] of pares) {
    if (v == null || mn == null || mx == null || !Number.isFinite(Number(v))) continue;
    const a = Math.min(Number(mn), Number(mx));
    const b = Math.max(Number(mn), Number(mx));
    const x = Number(v);
    const largura = b - a > 0 ? b - a : Math.abs(a) * 0.1 || 1;
    total++;
    if (x >= a && x <= b) dentro++;
    else distancia += (x < a ? a - x : x - b) / largura;
  }
  return { dentro, total, distancia };
}
