// cadastros.js — telas de cadastro (ingredientes, estilos, águas, equipamentos), todas pelo mesmo formulário.
import { el, limpar, preencher, avisar, mensagemErro, confirmar, numeroBR, campoNumero, campoTexto, campoSelect, info, carregando } from "./ui.js?v=20261220f";
import { sb, sessao } from "./estado.js?v=20261220f";
import * as O from "./opcoes.js?v=20261220f";
import { faixaCor } from "./faixas.js?v=20261220f";
import { corHexDeSrm, corHexDeMalte } from "./calculos.js?v=20261220f";
import { buscarItens, ordemCodigo } from "./busca.js?v=20261220f";
import { fonteDados, seloFonte, blocoFonte } from "./fontes.js?v=20261220f";

// Cadastros de ingrediente: mostram de onde vêm os dados (fabricante, genérico, análise, meu).
const INGREDIENTES = new Set(["fermentaveis", "lupulos", "leveduras", "outros"]);

// Tipos de campo: texto | numero (casas) | cor (SRM no banco) | select (opcoes) | bool | area
export const CADASTROS = {
  fermentaveis: {
    titulo: "Fermentáveis", catalogo: true,
    campos: [
      { k: "nome", r: "Nome", t: "texto", obrig: true, largo: true },
      { k: "tipo", r: "Tipo", t: "select", opcoes: O.TIPO_FERMENTAVEL, obrig: true },
      { k: "grupo", r: "Grupo", t: "select", opcoes: O.GRUPO_FERMENTAVEL },
      { k: "produtor", r: "Produtor", t: "texto" },
      { k: "origem", r: "Origem", t: "texto" },
      { k: "rendimento_pct", r: "Rendimento (% base seca)", t: "numero", casas: 1, obrig: true },
      { k: "umidade_pct", r: "Umidade (%)", t: "numero", casas: 1 },
      { k: "cor_srm", r: "Cor", t: "cor", casas: 1, obrig: true },
      { k: "fermentavel_pct", r: "Fermentável (%)", t: "numero", casas: 0, dica: "Malte base 100 · cristal 65–85 · torrado 40–60 · lactose 0 (estimativa)" },
      { k: "max_lote_pct", r: "Máx. no lote (%)", t: "numero", casas: 0 },
      { k: "precisa_mostura", r: "Precisa de mostura", t: "bool" },
      { k: "notas", r: "Notas", t: "area" },
    ],
    novo: () => ({ tipo: "GRAO", rendimento_pct: 80, umidade_pct: 4, cor_srm: 2, fermentavel_pct: 100, precisa_mostura: true }),
    colunas: [["nome", "Nome"], ["tipo", "Tipo", (v) => O.rotulo(O.TIPO_FERMENTAVEL, v)], ["cor_srm", "Cor", "cor"], ["rendimento_pct", "Rend. %", 1], ["produtor", "Produtor"]],
  },
  lupulos: {
    titulo: "Lúpulos", catalogo: true,
    campos: [
      { k: "nome", r: "Nome", t: "texto", obrig: true, largo: true },
      { k: "forma", r: "Forma", t: "select", opcoes: O.FORMA_LUPULO, obrig: true },
      { k: "alfa_pct", r: "Alfa ácido (%)", t: "numero", casas: 1, obrig: true },
      { k: "beta_pct", r: "Beta ácido (%)", t: "numero", casas: 1 },
      { k: "uso", r: "Uso", t: "select", opcoes: O.USO_LUPULO },
      { k: "origem", r: "Origem", t: "texto" },
      { k: "produtor", r: "Produtor", t: "texto" },
      { k: "ano", r: "Safra", t: "numero", casas: 0 },
      { k: "oleo_ml_100g", r: "Óleos (mL/100 g)", t: "numero", casas: 1 },
      { k: "substitutos", r: "Substitutos", t: "texto", largo: true },
      { k: "notas", r: "Notas", t: "area" },
    ],
    novo: () => ({ forma: "PELLET", alfa_pct: 5 }),
    colunas: [["nome", "Nome"], ["alfa_pct", "Alfa %", 1], ["forma", "Forma", (v) => O.rotulo(O.FORMA_LUPULO, v)], ["uso", "Uso", (v) => O.rotulo(O.USO_LUPULO, v)], ["origem", "Origem"]],
  },
  leveduras: {
    titulo: "Leveduras", catalogo: true,
    campos: [
      { k: "nome", r: "Nome", t: "texto", obrig: true, largo: true },
      { k: "produtor", r: "Produtor", t: "texto" },
      { k: "codigo_produto", r: "Código", t: "texto" },
      { k: "tipo", r: "Tipo", t: "select", opcoes: O.TIPO_LEVEDURA, obrig: true },
      { k: "forma", r: "Forma", t: "select", opcoes: O.FORMA_LEVEDURA, obrig: true },
      { k: "atenuacao_min_pct", r: "Atenuação mín. (%)", t: "numero", casas: 0 },
      { k: "atenuacao_max_pct", r: "Atenuação máx. (%)", t: "numero", casas: 0 },
      { k: "temp_min_c", r: "Temp. mín. (°C)", t: "numero", casas: 1 },
      { k: "temp_max_c", r: "Temp. máx. (°C)", t: "numero", casas: 1 },
      { k: "floculacao", r: "Floculação", t: "select", opcoes: O.FLOCULACAO },
      { k: "tolerancia_alcool_pct", r: "Tolerância ao álcool (%)", t: "numero", casas: 1 },
      { k: "pof", r: "POF+ (fenólica)", t: "bool" },
      { k: "notas", r: "Notas", t: "area" },
    ],
    novo: () => ({ tipo: "ALE", forma: "SECA" }),
    colunas: [["nome", "Nome"], ["produtor", "Produtor"], ["tipo", "Tipo", (v) => O.rotulo(O.TIPO_LEVEDURA, v)],
      ["atenuacao_min_pct", "Atenuação", (v, x) => faixa(x.atenuacao_min_pct, x.atenuacao_max_pct, 0, "%")],
      ["temp_min_c", "Temp.", (v, x) => faixa(x.temp_min_c, x.temp_max_c, 0, " °C")]],
  },
  outros: {
    titulo: "Outros", catalogo: true,
    campos: [
      { k: "nome", r: "Nome", t: "texto", obrig: true, largo: true },
      { k: "tipo", r: "Tipo", t: "select", opcoes: O.TIPO_OUTRO, obrig: true },
      { k: "uso_para", r: "Uso", t: "texto", largo: true },
      { k: "notas", r: "Notas", t: "area" },
    ],
    novo: () => ({ tipo: "OUTRO" }),
    colunas: [["nome", "Nome"], ["tipo", "Tipo", (v) => O.rotulo(O.TIPO_OUTRO, v)], ["uso_para", "Uso"]],
  },
  estilos: {
    titulo: "Estilos", catalogo: true, ordem: ["codigo", "nome"],
    campos: [
      { k: "nome", r: "Nome", t: "texto", obrig: true, largo: true },
      { k: "guia", r: "Guia", t: "texto" },
      { k: "codigo", r: "Código", t: "texto" },
      { k: "categoria", r: "Categoria", t: "texto", largo: true },
      { k: "tipo", r: "Tipo", t: "select", opcoes: O.TIPO_ESTILO },
      { k: "og_min", r: "OG mín.", t: "numero", casas: 3 }, { k: "og_max", r: "OG máx.", t: "numero", casas: 3 },
      { k: "fg_min", r: "FG mín.", t: "numero", casas: 3 }, { k: "fg_max", r: "FG máx.", t: "numero", casas: 3 },
      { k: "ibu_min", r: "IBU mín.", t: "numero", casas: 0 }, { k: "ibu_max", r: "IBU máx.", t: "numero", casas: 0 },
      { k: "cor_srm_min", r: "Cor mín.", t: "cor", casas: 1 }, { k: "cor_srm_max", r: "Cor máx.", t: "cor", casas: 1 },
      { k: "abv_min_pct", r: "ABV mín. (%)", t: "numero", casas: 1 }, { k: "abv_max_pct", r: "ABV máx. (%)", t: "numero", casas: 1 },
      { k: "co2_min_vol", r: "CO₂ mín. (vol)", t: "numero", casas: 1 }, { k: "co2_max_vol", r: "CO₂ máx. (vol)", t: "numero", casas: 1 },
      { k: "notas", r: "Notas", t: "area" },
    ],
    novo: () => ({ guia: "Próprio", tipo: "CERVEJA" }),
    colunas: [["codigo", "Código"], ["nome", "Nome"], ["og_min", "OG", (v, x) => faixa(x.og_min, x.og_max, 3)],
      ["ibu_min", "IBU", (v, x) => faixa(x.ibu_min, x.ibu_max, 0)], ["guia", "Guia"]],
  },
  aguas: {
    titulo: "Águas", catalogo: true,
    campos: [
      { k: "nome", r: "Nome", t: "texto", obrig: true, largo: true },
      { k: "calcio_ppm", r: "Cálcio (ppm)", t: "numero", casas: 1 }, { k: "magnesio_ppm", r: "Magnésio (ppm)", t: "numero", casas: 1 },
      { k: "sodio_ppm", r: "Sódio (ppm)", t: "numero", casas: 1 }, { k: "sulfato_ppm", r: "Sulfato (ppm)", t: "numero", casas: 1 },
      { k: "cloreto_ppm", r: "Cloreto (ppm)", t: "numero", casas: 1 }, { k: "bicarbonato_ppm", r: "Bicarbonato (ppm)", t: "numero", casas: 1 },
      { k: "ph", r: "pH", t: "numero", casas: 2 },
      { k: "notas", r: "Notas", t: "area" },
    ],
    novo: () => ({ calcio_ppm: 0, magnesio_ppm: 0, sodio_ppm: 0, sulfato_ppm: 0, cloreto_ppm: 0, bicarbonato_ppm: 0 }),
    colunas: [["nome", "Nome"], ["calcio_ppm", "Ca", 0], ["sulfato_ppm", "SO₄", 0], ["cloreto_ppm", "Cl", 0], ["bicarbonato_ppm", "HCO₃", 0]],
  },
  equipamentos: {
    titulo: "Equipamentos", catalogo: false,
    campos: [
      { k: "nome", r: "Nome", t: "texto", obrig: true, largo: true },
      { k: "volume_lote_l", r: "Volume no fermentador (L)", t: "numero", casas: 1, obrig: true },
      { k: "volume_panela_l", r: "Volume da panela (L)", t: "numero", casas: 1 },
      { k: "eficiencia_pct", r: "Eficiência (%)", t: "numero", casas: 0, obrig: true },
      { k: "evaporacao_l_h", r: "Evaporação (L/h)", t: "numero", casas: 1, obrig: true },
      { k: "perda_panela_l", r: "Perda na panela (L)", t: "numero", casas: 1 },
      { k: "perda_tina_l", r: "Perda na tina (L)", t: "numero", casas: 1 },
      { k: "perda_fermentador_l", r: "Perda no fermentador (L)", t: "numero", casas: 1 },
      { k: "absorcao_grao_l_kg", r: "Absorção do grão (L/kg)", t: "numero", casas: 2 },
      { k: "relacao_agua_grao_l_kg", r: "Água/grão na mostura (L/kg)", t: "numero", casas: 1 },
      { k: "notas", r: "Notas", t: "area" },
    ],
    novo: () => ({ volume_lote_l: 20, eficiencia_pct: 72, evaporacao_l_h: 3, perda_panela_l: 1, perda_tina_l: 0, perda_fermentador_l: 0.5, absorcao_grao_l_kg: 1, relacao_agua_grao_l_kg: 3 }),
    colunas: [["nome", "Nome"], ["volume_lote_l", "Fermentador (L)", 1], ["eficiencia_pct", "Efic. %", 0], ["evaporacao_l_h", "Evap. L/h", 1]],
  },
  // Instrumentos de medição de densidade (0015, 20/12/2026): sempre particulares. Os campos aparecem conforme o tipo
  // (`quando`); trocar o tipo ou a escala redesenha o formulário (`refaz`). As leituras ficam na receita (densidades.js).
  instrumentos: {
    titulo: "Instrumentos", catalogo: false,
    campos: [
      { k: "nome", r: "Nome", t: "texto", obrig: true, largo: true, dica: "Como você chama o instrumento: “Densímetro Alla”, “Refratômetro azul”…" },
      { k: "tipo", r: "Tipo", t: "select", opcoes: O.TIPO_INSTRUMENTO, obrig: true, refaz: (d) => {
        if (d.tipo === "REFRATOMETRO") { if (d.escala !== "BRIX") d.escala = "SG"; d.compensa_temperatura = true; d.temp_calibracao_c = null; }
        else if (d.tipo === "DIGITAL") { if (d.escala === "BRIX") d.escala = "SG"; d.compensa_temperatura = true; }
        else { if (d.escala === "BRIX") d.escala = "SG"; d.compensa_temperatura = false; if (d.temp_calibracao_c == null) d.temp_calibracao_c = 20; }
        if (d.leitura_agua != null && (d.escala === "SG") !== (d.leitura_agua > 0.5)) d.leitura_agua = null;   // zero de outra escala
      } },
      // Refratômetro (20/12/2026): escala de densidade (padrão) ou °Brix, a que ele mostra no visor/escala dupla.
      { k: "escala", r: (d) => (d.tipo === "REFRATOMETRO" ? "Escala em que você lê" : "Escala"), t: "select", obrig: true,
        opcoes: (d) => (d.tipo === "REFRATOMETRO" ? O.ESCALA_REFRATOMETRO : O.ESCALA_INSTRUMENTO),
        ajuda: (d) => (d.tipo === "REFRATOMETRO" ? O.AJUDA_INSTRUMENTO.escala_refratometro : undefined),
        refaz: (d) => { if (d.leitura_agua != null && (d.escala === "SG") !== (d.leitura_agua > 0.5)) d.leitura_agua = null; } },
      { k: "temp_calibracao_c", r: "Temperatura de calibração (°C)", t: "numero", casas: 1, quando: (d) => d.tipo === "DENSIMETRO" || (d.tipo === "DIGITAL" && !d.compensa_temperatura), ajuda: O.AJUDA_INSTRUMENTO.temp_calibracao_c },
      { k: "compensa_temperatura", r: "Corrige a temperatura sozinho", t: "bool", quando: (d) => d.tipo === "DIGITAL", ajuda: O.AJUDA_INSTRUMENTO.compensa_temperatura, refaz: () => {} },
      { k: "leitura_agua", r: (d) => `Leitura em água destilada${d.escala === "SG" ? "" : ` (${O.UNIDADE_ESCALA[d.escala]})`}`, t: "numero",
        casas: (d) => (d.escala === "SG" ? 3 : 1), sg: (d) => d.escala === "SG", ajuda: O.AJUDA_INSTRUMENTO.leitura_agua,
        placeholder: (d) => (d.escala === "SG" ? "1,000" : "0,0") },
      { k: "fator_brix", r: "Fator do refratômetro", t: "numero", casas: 3, quando: (d) => d.tipo === "REFRATOMETRO", ajuda: O.AJUDA_INSTRUMENTO.fator_brix, placeholder: () => "1,040" },
      { k: "ativo", r: "Em uso (aparece ao lançar leituras)", t: "bool" },
      { k: "notas", r: "Notas", t: "area" },
    ],
    novo: () => ({ tipo: "DENSIMETRO", escala: "SG", temp_calibracao_c: 20, compensa_temperatura: false, ativo: true }),
    validar: (d) => {
      if (d.leitura_agua != null && d.escala === "SG" && !(d.leitura_agua >= 0.99 && d.leitura_agua <= 1.01)) return "Leitura em água destilada: use como 1,000 (entre 0,990 e 1,010).";
      if (d.leitura_agua != null && d.escala !== "SG" && !(d.leitura_agua >= -3 && d.leitura_agua <= 3)) return "Leitura em água destilada: entre −3 e 3.";
      if (d.fator_brix != null && !(d.fator_brix >= 0.85 && d.fator_brix <= 1.25)) return "Fator do refratômetro: entre 0,850 e 1,250 (comum 1,02 a 1,06).";
      if (d.temp_calibracao_c != null && !(d.temp_calibracao_c >= 0 && d.temp_calibracao_c <= 40)) return "Temperatura de calibração: entre 0 e 40 °C.";
      return null;
    },
    colunas: [["nome", "Nome"], ["tipo", "Tipo", (v) => O.rotulo(O.TIPO_INSTRUMENTO, v)], ["escala", "Escala", (v) => O.UNIDADE_ESCALA[v] || "SG"],
      ["leitura_agua", "Calibração", (v, x) => resumoInstrumento(x)], ["ativo", "Em uso", (v) => (v === false ? "não" : "sim")]],
  },
};

/** Calibração do instrumento numa linha: "20 °C · zero 1,002" / "fator 1,040 · zero 0,2". */
export function resumoInstrumento(x) {
  const zero = x.leitura_agua == null ? null : `zero ${numeroBR(x.leitura_agua, x.escala === "SG" ? 3 : 1)}`;
  if (x.tipo === "REFRATOMETRO") return [x.escala === "SG" ? "lê em densidade" : "lê em °Brix", `fator ${numeroBR(x.fator_brix ?? 1.04, 3)}`, zero].filter(Boolean).join(" · ");
  const temp = x.tipo === "DIGITAL" && x.compensa_temperatura ? "compensa a temperatura" : `${numeroBR(x.temp_calibracao_c ?? 20, 1).replace(/,0$/, "")} °C`;
  return [temp, zero].filter(Boolean).join(" · ");
}

function faixa(a, b, casas, suf = "") {
  if (a == null && b == null) return "";
  return `${numeroBR(a, casas)}–${numeroBR(b, casas)}${suf}`;
}

// O Supabase devolve no máximo 1.000 linhas por pedido (as leveduras já são 897): lê em páginas, com o id no fim da
// ordem para a paginação não pular nem repetir linha.
const PAGINA = 1000;
async function lerTudo(tabela, colunas) {
  const ordem = CADASTROS[tabela]?.ordem ?? ["nome"];
  const todas = [];
  for (let ini = 0; ; ini += PAGINA) {
    let q = sb.from(tabela).select(colunas);
    for (const c of ordem) q = q.order(c, { ascending: true, nullsFirst: false });
    const { data, error } = await q.order("id", { ascending: true }).range(ini, ini + PAGINA - 1);
    if (error) throw error;
    todas.push(...data);
    if (data.length < PAGINA) return todas;
  }
}

/** Lista completa (sistema + do usuário) de um cadastro, para a tela de Cadastros (o formulário edita as notas). */
export function listarCadastro(tabela) {
  return lerTudo(tabela, "*");
}

// Catálogo do EDITOR de receita (27/11/2026, carregamento lento): antes cada receita aberta baixava as 7 tabelas
// inteiras (~1,9 MB, quase metade de notas que o editor não mostra). Agora: só as colunas que o editor usa (sem notas
// nem datas; o malte guarda as notas porque o link da ficha da The Swaen está nelas, ver fontes.js) e uma leitura por
// sessão, guardada em memória por 30 min. Gravar/excluir nos Cadastros e trocar de usuário apagam a cópia.
const COLUNAS_EDITOR = {
  estilos: "id,dono,guia,categoria,codigo,nome,tipo,og_min,og_max,fg_min,fg_max,ibu_min,ibu_max,cor_srm_min,cor_srm_max,abv_min_pct,abv_max_pct,co2_min_vol,co2_max_vol,extras",
  fermentaveis: "id,dono,nome,tipo,grupo,produtor,origem,rendimento_pct,cor_srm,fermentavel_pct,precisa_mostura,max_lote_pct,umidade_pct,notas,extras",
  lupulos: "id,dono,nome,produtor,origem,ano,forma,alfa_pct,beta_pct,uso,oleo_ml_100g,substitutos,extras",
  leveduras: "id,dono,nome,produtor,codigo_produto,tipo,forma,temp_min_c,temp_max_c,atenuacao_min_pct,atenuacao_max_pct,floculacao,tolerancia_alcool_pct,pof,extras",
  outros: "id,dono,nome,tipo,uso_para,extras",
};
const VALIDADE_MS = 30 * 60 * 1000;
const guardado = new Map(); // tabela → { quando, promessa }

/** Lista de um cadastro para o editor de receita (da memória, se ainda vale). */
export function catalogoDoEditor(tabela) {
  const g = guardado.get(tabela);
  if (g && Date.now() - g.quando < VALIDADE_MS) return g.promessa;
  const promessa = lerTudo(tabela, COLUNAS_EDITOR[tabela] ?? "*");
  guardado.set(tabela, { quando: Date.now(), promessa });
  promessa.catch(() => { if (guardado.get(tabela)?.promessa === promessa) guardado.delete(tabela); });
  return promessa;
}

/** Apaga a cópia do catálogo do editor (uma tabela ou todas). */
export function esquecerCatalogo(tabela) {
  if (tabela) guardado.delete(tabela); else guardado.clear();
}

export const TABELAS_EDITOR = ["estilos", "equipamentos", "fermentaveis", "lupulos", "leveduras", "outros", "aguas"];

/** Catálogo inteiro do editor de receita (objeto por tabela) + os instrumentos de medição da pessoa (0015; se a
 * leitura falhar, a receita abre assim mesmo, sem instrumentos). */
export function carregarCatalogoEditor() {
  return Promise.all([...TABELAS_EDITOR.map((t) => catalogoDoEditor(t)), catalogoDoEditor("instrumentos").catch(() => [])])
    .then((listas) => Object.fromEntries([...TABELAS_EDITOR, "instrumentos"].map((t, i) => [t, listas[i]])));
}

/** Começa a baixar o catálogo do editor em segundo plano (a 1ª receita aberta já o encontra pronto). */
export function preCarregarCatalogo() {
  for (const t of [...TABELAS_EDITOR, "instrumentos"]) catalogoDoEditor(t).catch(() => {});
}

const podeEditar = (item) => item.dono === sessao.usuario.id || (item.dono === null && sessao.admin);

export async function telaCadastros(conteudo, chave) {
  const def = CADASTROS[chave];
  const filtro = { texto: "" };
  const abas = el("nav", { class: "abas" },
    Object.entries(CADASTROS).map(([k, d]) => el("a", { href: `#/cadastros/${k}`, class: k === chave ? "ativo" : "", text: d.titulo })));
  const corpo = el("div", { class: "tabela-rolagem" }, carregando());
  preencher(conteudo, 
    el("h2", { text: "Cadastros" }), abas,
    el("div", { class: "barra" },
      el("input", { type: "search", placeholder: chave === "estilos" ? "Buscar estilo: 21A, pils, trigo, belga…" : `Buscar em ${def.titulo.toLowerCase()}`, "aria-label": "Buscar", on: { input: (e) => { filtro.texto = e.target.value; desenhar(); } } }),
      el("button", { type: "button", text: "Novo", on: { click: () => abrirFormulario(chave, def.novo(), recarregar) } })),
    chave === "instrumentos" ? el("p", { class: "nota", text: "Densímetros, refratômetros e densímetros digitais que você usa (só você vê). As leituras de cada lote são lançadas na receita, em “Densidades aferidas”: lá o GaliaBrew corrige temperatura, zero e álcool e mostra quanto cada instrumento erra em relação aos outros." }) : null,
    def.catalogo ? el("p", { class: "nota", text: INGREDIENTES.has(chave)
      ? "Fonte: “Fabricante” = ficha técnica da própria marca; “Análise” = laboratório/pesquisa; “Genérico” = valores típicos, não de uma marca; “Meu” = cadastrado por você (só você vê). Itens do catálogo comum só o admin altera."
      : "Itens “Sistema” são do catálogo comum (todos veem; só o admin altera). Os seus só você vê." }) : null,
    corpo);

  let itens = [];
  async function recarregar() {
    try {
      itens = await listarCadastro(chave);
      desenhar();
    } catch (e) {
      preencher(corpo, el("p", { class: "erro-form", text: mensagemErro(e) }));
    }
  }
  function desenhar() {
    const t = filtro.texto.trim().toLowerCase();
    // Estilos: a mesma busca do editor (código, nome, categoria, termos em português, sem acento), em ordem de código.
    const lista = chave === "estilos" ? buscarItens([...itens].sort(ordemCodigo), "estilos", t)
      : t ? itens.filter((x) => def.colunas.some(([k]) => String(x[k] ?? "").toLowerCase().includes(t))
          || String(x.extras?.nome_original ?? "").toLowerCase().includes(t)) : itens;   // nome em inglês (0012)
    const cab = el("tr", {}, def.colunas.map(([, r, f]) => el("th", { class: typeof f === "number" || f === "cor" ? "num" : "", text: f === "cor" ? `${r} (${O.unidadeCor()})` : r })),
      def.catalogo ? el("th", { text: INGREDIENTES.has(chave) ? "Fonte" : "Origem" }) : null);
    const linhas = lista.map((x) => el("tr", { class: "clicavel", tabindex: 0, on: { click: () => abrirFormulario(chave, x, recarregar), keydown: (e) => { if (e.key === "Enter") abrirFormulario(chave, x, recarregar); } } },
      // data-rotulo: no celular a linha vira cartão e cada dado leva o nome da coluna na frente (style.css).
      def.colunas.map(([k, r, f]) => {
        if (f === "cor") return el("td", { class: "num", "data-rotulo": `${r} (${O.unidadeCor()})` }, amostraCor(x[k], corHexDeMalte), numeroBR(O.corParaTela(x[k]), 1));
        if (typeof f === "number") return el("td", { class: "num", "data-rotulo": r, text: numeroBR(x[k], f) });
        if (typeof f === "function") return el("td", { "data-rotulo": r, text: f(x[k], x) });
        return el("td", { "data-rotulo": r, text: x[k] ?? "" });
      }),
      def.catalogo ? el("td", { class: "origem" }, INGREDIENTES.has(chave) ? seloFonte(fonteDados(x))
        : el("span", { class: x.dono ? "selo meu" : "selo", text: x.dono ? "Meu" : "Sistema" })) : null));
    preencher(corpo, lista.length
      ? el("table", { class: "tabela lista-cad" }, el("thead", {}, cab), el("tbody", {}, linhas))
      : el("p", { class: "nota", text: itens.length ? "Nada encontrado." : "Nenhum item ainda. Use “Novo”." }));
  }
  await recarregar();
}

/** Amostra de cor. Padrão = cor da cerveja; para malte, passar corHexDeMalte (cor do grão). */
export function amostraCor(srm, corDe = corHexDeSrm) {
  const s = el("span", { class: "amostra", "aria-hidden": "true" });
  s.style.background = corDe(srm);   // CSSOM (não é atributo style): permitido pela CSP
  return s;
}

// Propriedade do campo que pode depender dos dados (formulário dos instrumentos): valor ou função (dados) → valor.
const prop = (v, obj) => (typeof v === "function" ? v(obj) : v);
// Densidade digitada como 1002 ou 1,002 → 1,002 (mesma regra das densidades medidas).
const deSg = (v) => (v >= 900 ? v / 1000 : v);

function campo(obj, c, desabilitado, aoRefazer) {
  const comum = { desabilitado, rotulo: prop(c.r, obj) };
  if (c.t === "texto") return campoTexto(obj, c.k, comum);
  if (c.t === "numero") return campoNumero(obj, c.k, { ...comum, casas: prop(c.casas, obj) ?? 2, placeholder: prop(c.placeholder, obj),
    ...(prop(c.sg, obj) ? { para: deSg, roleta: { min: 0.99, max: 1.01, passo: 0.001, inicial: 1 } } : {}) });
  if (c.t === "cor") return campoNumero(obj, c.k, { ...comum, casas: c.casas ?? 1, de: O.corParaTela, para: O.corDaTela, roleta: faixaCor(O.unidadeCor()) });
  if (c.t === "select") return campoSelect(obj, c.k, prop(c.opcoes, obj), { ...comum, vazio: c.obrig ? undefined : "—", aoMudar: c.refaz ? () => { c.refaz(obj); aoRefazer?.(); } : undefined });
  if (c.t === "bool") return el("input", { type: "checkbox", checked: obj[c.k], disabled: desabilitado, "aria-label": comum.rotulo, on: { change: (e) => { obj[c.k] = e.target.checked; if (c.refaz) { c.refaz(obj); aoRefazer?.(); } } } });
  if (c.t === "area") return el("textarea", { rows: 3, disabled: desabilitado, maxlength: 4000, "aria-label": comum.rotulo, value: obj[c.k] ?? "", on: { input: (e) => { obj[c.k] = e.target.value; } } });
  return null;
}

/** Formulário de um cadastro (novo ou edição). aoSalvar(linha gravada | null se excluída). Usado também pela receita
 * (densidades.js: "Novo instrumento" sem sair da leitura). */
export function abrirFormulario(chave, item, aoSalvar) {
  const def = CADASTROS[chave];
  const novo = !item.id;
  const editavel = novo || podeEditar(item);
  const dados = structuredClone(item);
  const sistema = { valor: false };
  const msg = el("p", { class: "erro-form", role: "alert" });
  // Grade dos campos: redesenhada quando um campo com `refaz` muda (instrumentos: os campos dependem do tipo).
  const grade = el("div", { class: "grade-form" });
  const desenharGrade = () => preencher(grade, def.campos.filter((c) => !c.quando || c.quando(dados)).map((c) =>
    el("label", { class: c.largo || c.t === "area" ? "largo" : c.t === "bool" ? "linha" : "" },
      el("span", {}, prop(c.r, dados), c.obrig ? " *" : "", c.t === "cor" ? ` (${O.unidadeCor()})` : "", chave === "equipamentos" ? info(O.AJUDA_VOLUME[c.k]) : info(prop(c.ajuda, dados))),
      campo(dados, c, !editavel, desenharGrade),
      c.dica ? el("small", { text: c.dica }) : null)));
  desenharGrade();

  const d = el("dialog", { class: "formulario" },
    el("form", {
      method: "dialog",
      on: {
        submit: async (e) => {
          e.preventDefault();
          const visivel = (c) => !c.quando || c.quando(dados);
          const falta = def.campos.filter((c) => c.obrig && visivel(c) && (dados[c.k] === null || dados[c.k] === undefined || String(dados[c.k]).trim() === ""));
          if (falta.length) { msg.textContent = `Preencha: ${falta.map((c) => prop(c.r, dados)).join(", ")}.`; return; }
          const problema = def.validar?.(dados);
          if (problema) { msg.textContent = problema; return; }
          // Campo escondido pelo tipo (ex.: fator num densímetro) vai vazio: não fica valor que a tela não mostra.
          const registro = Object.fromEntries(def.campos.map((c) => [c.k, !visivel(c) && c.t !== "bool" && c.t !== "select" ? null
            : typeof dados[c.k] === "string" ? dados[c.k].trim() || null : dados[c.k] ?? null]));
          for (const c of def.campos) if (c.t === "bool") registro[c.k] = Boolean(dados[c.k]);
          let resp;
          if (novo) {
            if (def.catalogo && sessao.admin && sistema.valor) registro.dono = null;
            resp = await sb.from(chave).insert(registro).select("*");
          } else {
            resp = await sb.from(chave).update(registro).eq("id", item.id).select("*");
          }
          if (resp.error) { msg.textContent = mensagemErro(resp.error); return; }
          if (!resp.data?.length) { msg.textContent = "Não foi possível salvar (sem permissão)."; return; }
          esquecerCatalogo(chave);
          d.close();
          avisar("Salvo.");
          aoSalvar({ ...registro, ...resp.data[0] });
        },
      },
    },
    el("h3", { text: `${novo ? "Novo" : editavel ? "Editar" : "Ver"} — ${def.titulo}` }),
    !novo && INGREDIENTES.has(chave) ? blocoFonte(fonteDados(item)) : null,
    !editavel ? el("p", { class: "nota", text: "Item do catálogo do sistema: só o admin altera. Para mudar algo, crie um seu." }) : null,
    grade,
    novo && def.catalogo && sessao.admin
      ? el("label", { class: "linha" }, el("input", { type: "checkbox", on: { change: (e) => { sistema.valor = e.target.checked; } } }), "Catálogo do sistema (todos os usuários veem)")
      : null,
    msg,
    el("div", { class: "acoes" },
      !novo && editavel ? el("button", {
        type: "button", class: "perigo", text: "Excluir",
        on: {
          click: async () => {
            if (!(await confirmar(chave === "instrumentos"
              ? `Excluir “${item.nome}”? As leituras já lançadas nas receitas mantêm a cópia dos dados. Para só tirar da lista, desmarque “Em uso”.`
              : `Excluir “${item.nome}”? Receitas que usam este item mantêm a cópia dos dados.`, { ok: "Excluir", perigo: true }))) return;
            const { error, data } = await sb.from(chave).delete().eq("id", item.id).select("id");
            if (error) { msg.textContent = mensagemErro(error); return; }
            if (!data?.length) { msg.textContent = "Não foi possível excluir (sem permissão)."; return; }
            esquecerCatalogo(chave);
            d.close();
            avisar("Excluído.");
            aoSalvar(null);
          },
        },
      }) : null,
      el("span", { class: "espaco" }),
      el("button", { type: "button", class: "secundario", text: editavel ? "Cancelar" : "Fechar", on: { click: () => d.close() } }),
      editavel ? el("button", { type: "submit", text: "Salvar" }) : null)));
  d.addEventListener("close", () => d.remove());
  document.body.append(d);
  d.showModal();
}
