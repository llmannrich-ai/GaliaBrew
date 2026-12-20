// beerxml.js — lê um arquivo BeerXML 1.0 (exportado do BeerSmith, Brewtarget, Brewer's Friend, Brewfather...) e devolve
// receitas no formato do editor (o mesmo de salvar_receita). Módulo puro, sem DOM: testado em testes/beerxml.test.mjs.
//
// Unidades do BeerXML já são as do banco (kg, L, °C, min, SG); exceções: lúpulo em kg (→ g), cor do malte em °L
// (→ SRM), evaporação em % por hora. Os números do arquivo (OG, IBU, cor) ficam em extras.arquivo, para comparar.
// Programas diferentes usam a eficiência e a umidade do malte de jeitos diferentes; quando o arquivo traz a OG
// estimada, o leitor escolhe a combinação que reproduz essa OG (ver `calibrar`).
import { calcularReceita, srmDeLovibond, sgDePlato } from "./calculos.js?v=20261220f";

// ---------------------------------------------------------------------------------------------------------------
// XML mínimo (o BeerXML não usa atributos nem espaços de nome): árvore { nome, filhos, texto }.
// ---------------------------------------------------------------------------------------------------------------
const ENTIDADES = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'", nbsp: " " };
const desescapar = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] === "#") {
    const c = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return Number.isFinite(c) && c > 0 && c < 0x110000 ? String.fromCodePoint(c) : m;
  }
  return ENTIDADES[e.toLowerCase()] ?? m;
});

/** Lê o XML numa árvore. Tolerante: tag sem fechamento é fechada no fim do pai; "&" solto fica como está. */
export function lerXml(texto) {
  const raiz = { nome: "#raiz", filhos: [], texto: "" };
  const pilha = [raiz];
  let i = 0;
  const n = texto.length;
  while (i < n) {
    const lt = texto.indexOf("<", i);
    const topo = pilha[pilha.length - 1];
    if (lt < 0) { topo.texto += desescapar(texto.slice(i)); break; }
    if (lt > i) topo.texto += desescapar(texto.slice(i, lt));
    if (texto.startsWith("<!--", lt)) { const f = texto.indexOf("-->", lt + 4); i = f < 0 ? n : f + 3; continue; }
    if (texto.startsWith("<![CDATA[", lt)) {
      const f = texto.indexOf("]]>", lt + 9);
      topo.texto += texto.slice(lt + 9, f < 0 ? n : f);
      i = f < 0 ? n : f + 3;
      continue;
    }
    if (texto[lt + 1] === "?" || texto[lt + 1] === "!") { const f = texto.indexOf(">", lt); i = f < 0 ? n : f + 1; continue; }
    const f = texto.indexOf(">", lt);
    if (f < 0) break;
    const dentro = texto.slice(lt + 1, f).trim();
    i = f + 1;
    if (dentro[0] === "/") {
      const nome = dentro.slice(1).trim().toUpperCase();
      const k = pilha.map((x) => x.nome).lastIndexOf(nome);
      if (k > 0) pilha.length = k;               // fecha também o que ficou aberto dentro dela
      continue;
    }
    const auto = dentro.endsWith("/");
    const nome = (auto ? dentro.slice(0, -1) : dentro).trim().split(/\s/)[0].toUpperCase();
    if (!nome) continue;
    const no = { nome, filhos: [], texto: "" };
    topo.filhos.push(no);
    if (!auto) pilha.push(no);
  }
  return raiz;
}

/** Texto do arquivo a partir dos bytes, pela codificação declarada (BeerSmith 2 grava ISO-8859-1). */
export function decodificar(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (u8[0] === 0xef && u8[1] === 0xbb && u8[2] === 0xbf) return new TextDecoder("utf-8").decode(u8.subarray(3));
  if (u8[0] === 0xff && u8[1] === 0xfe) return new TextDecoder("utf-16le").decode(u8.subarray(2));
  if (u8[0] === 0xfe && u8[1] === 0xff) return new TextDecoder("utf-16be").decode(u8.subarray(2));
  const cabeca = new TextDecoder("latin1").decode(u8.subarray(0, 200));
  const cod = cabeca.match(/encoding\s*=\s*["']([\w.:-]+)["']/i)?.[1]?.toLowerCase();
  try {
    if (cod && cod !== "utf-8" && cod !== "utf8") return new TextDecoder(cod).decode(u8);
  } catch { /* codificação desconhecida: tenta UTF-8 */ }
  const utf8 = new TextDecoder("utf-8").decode(u8);
  // Sem declaração e com bytes que não são UTF-8 válido: quase sempre Windows-1252.
  return !cod && utf8.includes("�") ? new TextDecoder("windows-1252").decode(u8) : utf8;
}

const filho = (no, nome) => no?.filhos.find((f) => f.nome === nome) ?? null;
const txt = (no, nome) => { const t = filho(no, nome)?.texto.trim(); return t ? t : null; };
const lista = (no, grupo, item) => filho(no, grupo)?.filhos.filter((f) => f.nome === item) ?? [];
/** Número do campo; aceita "1.052 SG", "35,2 IBUs" e vírgula decimal. */
const num = (no, nome) => {
  const t = txt(no, nome);
  if (!t) return null;
  const m = t.replace(",", ".").match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
};
const sim = (no, nome) => /^(true|1|yes|sim)$/i.test(txt(no, nome) ?? "");
const pos = (x) => (x != null && x > 0 ? x : null);
const limitar = (x, a, b) => Math.min(b, Math.max(a, x));
const arred = (x, c) => Number(x.toFixed(c));
/** Minúsculas, sem acento, só letras e números separados por espaço (para comparar nomes). */
export const normalizar = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function todos(no, nome, acc = []) {
  for (const f of no.filhos) {
    if (f.nome === nome) acc.push(f);
    else todos(f, nome, acc);
  }
  return acc;
}

// ---------------------------------------------------------------------------------------------------------------
// BeerXML → receita
// ---------------------------------------------------------------------------------------------------------------
const TIPO_RECEITA = { "all grain": "ALL_GRAIN", "partial mash": "PARCIAL", extract: "EXTRATO" };
const TIPO_FERM = { grain: "GRAO", adjunct: "GRAO", sugar: "ACUCAR", extract: "EXTRATO", "dry extract": "EXTRATO_SECO" };
const FORMA_LUP = { pellet: "PELLET", plug: "PLUG", leaf: "FLOR", whole: "FLOR", cryo: "CRIO", extract: "EXTRATO" };
const TIPO_LEV = { ale: "ALE", lager: "LAGER", wheat: "TRIGO", wine: "VINHO", champagne: "VINHO", kveik: "KVEIK" };
const FORMA_LEV = { dry: "SECA", liquid: "LIQUIDA", slant: "SLANT", culture: "CULTURA" };
const TIPO_OUTRO = { spice: "TEMPERO", fining: "CLARIFICANTE", "water agent": "SAL_AGUA", herb: "ERVA", flavor: "SABOR", other: "OUTRO" };
const ETAPA_OUTRO = { mash: "MOSTURA", sparge: "MOSTURA", boil: "FERVURA", primary: "FERMENTACAO", secondary: "FERMENTACAO", bottling: "ENVASE" };

// Sal da água pelo nome (inglês e português) → código do banco (jsonb `sais`).
const SAIS_NOME = [
  [/zinc sulfate|zinc sulphate|sulfato de zinco|znso4/, "SULFATO_ZINCO"],
  [/ascorbic|ascorbico|vitamin c|vitamina c/, "ACIDO_ASCORBICO"],
  [/gypsum|gesso|calcium sulfate|sulfato de calcio|caso4/, "GESSO"],
  [/calcium chloride|cloreto de calcio|cacl/, "CLORETO_CALCIO"],
  [/epsom|magnesium sulfate|sulfato de magnesio|sal amargo|mgso4/, "SULFATO_MAGNESIO"],
  [/magnesium chloride|cloreto de magnesio|mgcl/, "CLORETO_MAGNESIO"],
  [/baking soda|sodium bicarbonate|bicarbonato de sodio|nahco3/, "BICARBONATO_SODIO"],
  [/sodium chloride|table salt|canning salt|kosher salt|cloreto de sodio|sal de cozinha|^salt$|nacl/, "CLORETO_SODIO"],
];
const ACIDOS_NOME = [[/lactic|latico/, () => "LATICO_88"], [/phosphoric|fosforico/, (n) => (/\b85\b/.test(n) ? "FOSFORICO_85" : "FOSFORICO_10")]];

/** Estilo do arquivo → estilo do catálogo (pelo nome; o BJCP 2021 pelo código também). Nulo = não achou. */
// Nomes do BJCP 2015 (ou de outros guias) que mudaram no BJCP 2021 do catálogo.
const ESTILO_ALIAS = { "english barleywine": "english barley wine", "red ipa": "specialty ipa", "black ipa": "specialty ipa",
  "white ipa": "specialty ipa", "rye ipa": "specialty ipa", "brown ipa": "specialty ipa", "belgian ipa": "specialty ipa",
  "english ipa": "english ipa", "american wheat or rye beer": "american wheat beer", "standard american lager": "american lager" };
export function acharEstilo(estilos, s) {
  if (!s?.nome && !s?.codigo) return null;
  const nome = normalizar(s.nome);
  const alvo = ESTILO_ALIAS[nome] ?? nome;
  const porNome = estilos.filter((e) => normalizar(e.nome) === alvo);
  if (porNome.length) return porNome.find((e) => e.dono == null) ?? porNome[0];
  if (s.codigo && /2021/.test(s.guia ?? "")) {
    const c = String(s.codigo).toUpperCase();
    return estilos.find((e) => String(e.codigo ?? "").toUpperCase() === c) ?? null;
  }
  return null;
}

function fermentavel(f, tipoReceita) {
  const kg = pos(num(f, "AMOUNT"));
  if (!kg) return null;
  const nome = txt(f, "NAME") ?? "Fermentável";
  const n = normalizar(nome);
  const t = normalizar(txt(f, "TYPE"));
  // Tipos fora do padrão (Brewtoad, Brewer's Friend): "Base Malt", "Caramel/Crystal Malt", "Liquid Extract"...
  let tipo = TIPO_FERM[t] ?? (/malt|grain|malte|grao/.test(t) ? "GRAO" : /dry extract|dme/.test(t) ? "EXTRATO_SECO"
    : /extract|lme|extrato/.test(t) ? "EXTRATO" : /sugar|acucar|syrup|xarope/.test(t) ? "ACUCAR" : /fruit|fruta/.test(t) ? "FRUTA"
      : /juice|suco/.test(t) ? "SUCO" : /honey|mel/.test(t) ? "MEL" : !t && /malt|malte/.test(n) ? "GRAO" : "OUTRO");
  if (tipo === "ACUCAR" && /\bhoney\b|\bmel\b/.test(n)) tipo = "MEL";
  if (tipo === "OUTRO" && /fruit|fruta|puree|polpa/.test(n)) tipo = "FRUTA";
  const grao = tipo === "GRAO";
  const naMostura = grao && (tipoReceita !== "EXTRATO" || sim(f, "RECOMMEND_MASH"));
  return {
    nome, tipo,
    rendimento_pct: limitar(num(f, "YIELD") ?? (grao ? 75 : 100), 0, 100),
    umidade_pct: grao ? limitar(num(f, "MOISTURE") ?? 0, 0, 50) : 0,
    cor_srm: arred(Math.max(0, srmDeLovibond(num(f, "COLOR") ?? 0)), 2),
    fermentavel_pct: /lactose|lactos/.test(n) ? 0 : 100,
    quantidade_kg: arred(kg, 4),
    etapa: sim(f, "ADD_AFTER_BOIL") ? "FERMENTACAO" : naMostura ? "MOSTURA" : "FERVURA",
  };
}

function lupulo(h) {
  const g = pos(num(h, "AMOUNT"));
  if (!g) return null;
  const uso = normalizar(txt(h, "USE"));
  const tempo = num(h, "TIME");
  const base = { nome: txt(h, "NAME") ?? "Lúpulo", forma: FORMA_LUP[normalizar(txt(h, "FORM"))] ?? "PELLET",
    alfa_pct: limitar(num(h, "ALPHA") ?? 0, 0, 100), quantidade_g: arred(g * 1000, 2) };
  // Dry hop: o BeerXML guarda a DURAÇÃO (min), não o dia em que entra; o dia fica para o cervejeiro.
  if (uso === "dry hop") return { ...base, etapa: "DRY_HOP", tempo_min: null, temperatura_c: null, dia: null };
  if (uso === "aroma" || uso === "whirlpool") return { ...base, etapa: "WHIRLPOOL", tempo_min: tempo != null && tempo >= 0 ? tempo : 0, temperatura_c: null, dia: null };
  if (uso === "first wort") return { ...base, etapa: "PRIMEIRO_MOSTO", tempo_min: tempo != null && tempo >= 0 ? tempo : null, temperatura_c: null, dia: null };
  if (uso === "mash") return { ...base, etapa: "MOSTURA", tempo_min: tempo != null && tempo >= 0 ? tempo : null, temperatura_c: null, dia: null };
  return { ...base, etapa: "FERVURA", tempo_min: Math.max(0, tempo ?? 0), temperatura_c: null, dia: null };
}

function levedura(y) {
  let nome = txt(y, "NAME") ?? "Levedura";
  const cod = txt(y, "PRODUCT_ID");
  if (cod && !normalizar(nome).includes(normalizar(cod))) nome += ` (${cod})`;
  const n = normalizar(nome);
  let tipo = TIPO_LEV[normalizar(txt(y, "TYPE"))] ?? "OUTRO";
  if (/brett/.test(n)) tipo = "BRETT"; else if (/kveik/.test(n)) tipo = "KVEIK"; else if (/lacto/.test(n)) tipo = "LACTO";
  const forma = FORMA_LEV[normalizar(txt(y, "FORM"))] ?? "SECA";
  // Quantidade: "1 pkg" do BeerSmith (DISPLAY_AMOUNT) = pacotes; senão g (seca, por peso) ou mL; líquida até 200 mL = 1 pacote.
  let quantidade = null, unidade = null;
  const pkg = txt(y, "DISPLAY_AMOUNT")?.replace(",", ".").match(/(\d+(\.\d+)?)\s*(pkg|pack|pacote|vial|smack)/i);
  const q = pos(num(y, "AMOUNT"));
  if (pkg && Number(pkg[1]) > 0) { quantidade = Number(pkg[1]); unidade = "PACOTE"; }
  else if (q && sim(y, "AMOUNT_IS_WEIGHT")) { quantidade = arred(q * 1000, 1); unidade = "G"; }
  else if (q && forma === "LIQUIDA" && q <= 0.2) { quantidade = 1; unidade = "PACOTE"; }
  else if (q) { quantidade = arred(q * 1000, 0); unidade = "ML"; }
  else { quantidade = 1; unidade = "PACOTE"; }      // sem quantidade no arquivo: 1 pacote (o mais comum)
  const at = num(y, "ATTENUATION");
  return { nome, tipo, forma, atenuacao_pct: at != null && at > 0 ? limitar(at, 0, 100) : null, quantidade, unidade,
    etapa: sim(y, "ADD_TO_SECONDARY") ? "SECUNDARIA" : "PRIMARIA" };
}

/** Item "misc": sal da água (mostura/lavagem) → sais; ácido na mostura → ácidos; o resto → outros. */
function diverso(m, destino) {
  const q = pos(num(m, "AMOUNT"));
  const nome = txt(m, "NAME") ?? "Outro";
  if (!q) { destino.avisos.push(`“${nome}” sem quantidade: ficou de fora.`); return; }
  const n = normalizar(nome);
  const uso = normalizar(txt(m, "USE"));
  const peso = sim(m, "AMOUNT_IS_WEIGHT");
  const tipo = TIPO_OUTRO[normalizar(txt(m, "TYPE"))] ?? (/whirlfloc|irish moss|musgo|clarific|gelatin|biofine|polyclar/.test(n) ? "CLARIFICANTE"
    : /nutrient|nutriente|servomyces/.test(n) ? "NUTRIENTE" : "OUTRO");
  if (tipo === "SAL_AGUA" || /acid|acido|zinc|zinco/.test(n)) {
    const sal = SAIS_NOME.find(([re]) => re.test(n))?.[1];
    if (sal && peso && (uso === "mash" || uso === "sparge")) {
      destino.sais.push({ sal, gramas: arred(q * 1000, 3), etapa: uso === "sparge" ? "LAVAGEM" : "MOSTURA" });
      return;
    }
    const acido = ACIDOS_NOME.find(([re]) => re.test(n));
    if (acido && !peso && uso === "mash") { destino.acidos.push({ acido: acido[1](n), ml: arred(q * 1000, 2) }); return; }
  }
  // "1.00 Items" (BeerSmith) ou só o número, sem unidade (Brewtoad): unidades.
  const itens = txt(m, "DISPLAY_AMOUNT")?.replace(",", ".").match(/^\s*(\d+(\.\d+)?)\s*(items?|un|unid|tablets?)?\s*$/i);
  const [quantidade, unidade] = itens ? [Number(itens[1]), "UN"]
    : peso ? (q < 1 ? [arred(q * 1000, 2), "G"] : [arred(q, 3), "KG"])
      : q < 1 ? [arred(q * 1000, 1), "ML"] : [arred(q, 3), "L"];
  if (!(quantidade > 0)) return;
  const etapa = ETAPA_OUTRO[uso] ?? "FERVURA";
  const tempo = num(m, "TIME");
  destino.outros.push({ nome, tipo: /acid|acido/.test(n) && tipo === "SAL_AGUA" ? "ACIDO" : tipo, quantidade, unidade, etapa,
    tempo_min: (etapa === "FERVURA" || etapa === "MOSTURA") && tempo != null && tempo >= 0 ? tempo : null });
}

function passosMostura(mash) {
  return lista(mash, "MASH_STEPS", "MASH_STEP").filter((s) => num(s, "STEP_TEMP") != null).map((s, i) => {
    const nome = txt(s, "NAME") ?? `Rampa ${i + 1}`;
    const n = normalizar(nome);
    return {
      nome,
      tipo: /mash ?out/.test(n) ? "MASH_OUT" : /sparge|lavagem/.test(n) ? "LAVAGEM" : "TEMPERATURA",
      temperatura_c: arred(limitar(num(s, "STEP_TEMP"), 0, 100), 1),
      tempo_min: Math.max(0, Math.round(num(s, "STEP_TIME") ?? 0)),
      rampa_min: pos(num(s, "RAMP_TIME")) ? Math.round(num(s, "RAMP_TIME")) : null,
    };
  });
}

function passosFermentacao(r) {
  const etapas = num(r, "FERMENTATION_STAGES");
  const passos = [];
  for (const [prefixo, nome, ordem] of [["PRIMARY", "Primária", 1], ["SECONDARY", "Secundária", 2], ["TERTIARY", "Terciária", 3]]) {
    const temp = num(r, `${prefixo}_TEMP`);
    const dias = num(r, `${prefixo}_AGE`);
    if (temp == null || (etapas != null && ordem > etapas) || (ordem > 1 && !(dias > 0))) continue;
    passos.push({ nome, temperatura_c: arred(limitar(temp, -5, 50), 1), dias: Math.max(0, dias ?? 0) });
  }
  const age = num(r, "AGE"), ageTemp = num(r, "AGE_TEMP");
  if (age > 0 && ageTemp != null) passos.push({ nome: "Maturação", temperatura_c: arred(limitar(ageTemp, -5, 50), 1), dias: age });
  return passos;
}

/** Densidade de um campo de exibição: "1.052 SG", "1052", "12,9 °P". */
function densidade(r, ...nomes) {
  for (const nome of nomes) {
    const t = txt(r, nome);
    const v = num(r, nome);
    if (v == null || v <= 0) continue;
    if (/°?\s*p\b|plato/i.test(t ?? "") || (v > 1.2 && v < 40)) return arred(sgDePlato(v), 4);
    if (v > 900) return arred(v / 1000, 4);
    if (v >= 0.98 && v <= 1.2) return v;
  }
  return null;
}

/**
 * Programas diferentes, contas diferentes: o BeerSmith aplica a eficiência ao volume do fermentador (eficiência da
 * brassagem) e ignora a umidade do malte; o Brewtarget (e o GaliaBrew) aplicam a eficiência ao pós-fervura e descontam
 * a umidade. Com a OG estimada do arquivo, fica a combinação que chega mais perto dela.
 */
function calibrar(r, ogArquivo) {
  const lote = r.volume_lote_l, perda = r.perda_panela_l;
  const efArquivo = r.eficiencia_pct;
  const umidades = r.fermentaveis.map((f) => f.umidade_pct);
  const opcoes = [];
  for (const fator of [1, (lote + perda) / lote]) {
    for (const comUmidade of [true, false]) {
      opcoes.push({ eficiencia: arred(limitar(efArquivo * fator, 0, 100), 2), umidade: comUmidade });
    }
  }
  const aplicar = (o) => {
    r.eficiencia_pct = o.eficiencia;
    r.fermentaveis.forEach((f, i) => { f.umidade_pct = o.umidade ? umidades[i] : 0; });
  };
  if (!ogArquivo || r.tipo === "EXTRATO" || !r.fermentaveis.length) { aplicar(opcoes[0]); return; }
  let melhor = opcoes[0], dif = Infinity;
  for (const o of opcoes) {
    aplicar(o);
    const d = Math.abs(calcularReceita(r).og - ogArquivo);
    if (d < dif - 1e-6) { melhor = o; dif = d; }
  }
  aplicar(melhor);
}

function receita(no, avisos) {
  const nomeReceita = txt(no, "NAME") ?? "Receita importada";
  const eq = filho(no, "EQUIPMENT");
  const mash = filho(no, "MASH");
  const st = filho(no, "STYLE");
  const tipo = TIPO_RECEITA[normalizar(txt(no, "TYPE"))] ?? "ALL_GRAIN";
  const lote = pos(num(no, "BATCH_SIZE")) ?? pos(num(eq, "BATCH_SIZE")) ?? 20;
  const fervura = Math.round(pos(num(no, "BOIL_TIME")) ?? pos(num(eq, "BOIL_TIME")) ?? 60);
  const perda = Math.max(0, num(eq, "TRUB_CHILLER_LOSS") ?? 1);
  // Evaporação: pelos volumes do arquivo (pré-fervura − pós-fervura), que é o que o cervejeiro mede; senão a taxa em %/h.
  const preFervura = pos(num(no, "BOIL_SIZE")) ?? pos(num(eq, "BOIL_SIZE"));
  const pelaConta = preFervura ? (preFervura - lote - perda) / (fervura / 60 || 1) : null;
  const taxa = num(eq, "EVAP_RATE");
  const evaporacao = pelaConta != null && pelaConta >= 0 && pelaConta <= preFervura * 0.3 ? pelaConta
    : taxa != null && preFervura ? (preFervura * taxa) / 100 : 3;
  const local = { avisos: [], sais: [], acidos: [], outros: [] };

  const r = {
    nome: nomeReceita.slice(0, 200), tipo,
    autor: txt(no, "BREWER")?.slice(0, 80) ?? null,
    estilo_arquivo: st ? { nome: txt(st, "NAME"), codigo: [txt(st, "CATEGORY_NUMBER"), txt(st, "STYLE_LETTER")].filter(Boolean).join(""), guia: txt(st, "STYLE_GUIDE") } : null,
    volume_lote_l: arred(lote, 2),
    eficiencia_pct: limitar(num(no, "EFFICIENCY") ?? 72, 0, 100),
    fervura_min: fervura,
    evaporacao_l_h: arred(evaporacao, 2),
    perda_panela_l: arred(perda, 2),
    perda_tina_l: arred(Math.max(0, num(eq, "LAUTER_DEADSPACE") ?? 0), 2),
    temp_grao_c: limitar(num(mash, "GRAIN_TEMP") ?? 20, -10, 60),
    notas: [txt(no, "NOTES"), txt(no, "TASTE_NOTES")].filter(Boolean).join("\n\n") || null,
  };
  r.fermentaveis = lista(no, "FERMENTABLES", "FERMENTABLE").map((f) => fermentavel(f, tipo)).filter(Boolean);
  r.lupulos = lista(no, "HOPS", "HOP").map(lupulo).filter(Boolean);
  r.leveduras = lista(no, "YEASTS", "YEAST").map(levedura);
  for (const m of lista(no, "MISCS", "MISC")) diverso(m, local);
  r.outros = local.outros;
  r.sais = local.sais;
  r.acidos = local.acidos;
  const mostura = passosMostura(mash);
  if (mostura.length || tipo === "EXTRATO") r.mostura = mostura;
  const ferm = passosFermentacao(no);
  if (ferm.length) r.fermentacao = ferm;
  // Relação água/grão pela água do 1º passo (o resto vai para a lavagem, como no editor).
  const graos = r.fermentaveis.filter((f) => f.etapa === "MOSTURA").reduce((s, f) => s + f.quantidade_kg, 0);
  const infusao = pos(num(lista(mash, "MASH_STEPS", "MASH_STEP")[0], "INFUSE_AMOUNT"));
  const relacao = infusao && graos ? infusao / graos : null;
  r.relacao_agua_grao_l_kg = relacao >= 1.5 && relacao <= 6 ? arred(relacao, 2) : 3;

  const arquivo = {
    og: densidade(no, "EST_OG", "OG"), fg: densidade(no, "EST_FG", "FG"),
    ibu: num(no, "IBU"), cor_srm: num(no, "EST_COLOR"), abv: num(no, "EST_ABV") ?? num(no, "ABV"),
    eficiencia: r.eficiencia_pct, estilo: r.estilo_arquivo?.nome ?? null, equipamento: txt(eq, "NAME"),
  };
  // EST_COLOR vem em SRM no BeerXML ("12.5 SRM"), mas há quem grave em EBC.
  if (/ebc/i.test(txt(no, "EST_COLOR") ?? "") && arquivo.cor_srm != null) arquivo.cor_srm = arred(arquivo.cor_srm / 1.97, 1);
  calibrar(r, arquivo.og);
  r.extras = { fonte: "beerxml", importado_em: new Date().toISOString().slice(0, 10),
    arquivo: Object.fromEntries(Object.entries(arquivo).filter(([, v]) => v != null)) };
  for (const a of local.avisos) avisos.push(`${nomeReceita}: ${a}`);
  return r;
}

/**
 * Lê o texto de um arquivo BeerXML. Devolve { receitas, avisos }; receitas vazias = não é BeerXML (ou não tem receita).
 * Cada receita tem os campos do editor + `estilo_arquivo` ({ nome, codigo, guia }, para `acharEstilo`).
 */
export function lerBeerXML(texto) {
  const avisos = [];
  const raiz = lerXml(String(texto ?? ""));
  // Só conta RECIPE com cara de BeerXML (o .bsmx do BeerSmith também tem <Recipe>, mas com F_R_NAME...).
  const receitas = todos(raiz, "RECIPE").filter((no) => filho(no, "NAME") || filho(no, "FERMENTABLES")).map((no) => receita(no, avisos));
  return { receitas, avisos };
}
