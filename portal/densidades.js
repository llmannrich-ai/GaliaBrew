// densidades.js — seção "Densidades aferidas" do editor de receita (20/12/2026, pedido do responsável: "consertar os
// problemas com as medições de densidade": a mesma OG/FG lida em vários instrumentos dá números diferentes).
//
// Cada LEITURA = momento (OG, durante a fermentação, FG) + instrumento (cópia do cadastro, 0015) + o número lido na
// escala dele (+ temperatura da amostra no densímetro de vidro). O calculos.js corrige cada uma (escala, temperatura,
// zero na água, fator e álcool no refratômetro) e junta: resultado do momento = mediana das leituras válidas. O
// resultado vira a OG/FG medida do lote (Brassagem), que dá eficiência real, ABV real e atenuação.
// Na tela: OG · FG · ABV real no topo; uma régua por momento com cada leitura no lugar dela (forma = tipo de
// instrumento, número = linha da lista) e a faixa de ±2 pontos do resultado; curva da fermentação com as leituras de
// "durante"; a lista; a janela da leitura com a conta passo a passo; e "Seus instrumentos": o viés de cada um contra os
// outros nos seus lotes, com o fator do refratômetro sugerido.
// Leituras em receitas.extras.medicoes (o salvar_receita já grava o extras). Texto do usuário só por textContent.
import { el, svg, preencher, numeroBR, avisar, campoNumero, campoTexto, editarCampo, info, carregando, mensagemErro } from "./ui.js?v=20261220f";
import { roletaAberta, fecharRoleta } from "./roleta.js?v=20261220f";
import { FAIXAS_LUGAR } from "./faixas.js?v=20261220f";
import { sb, sessao, preferencias, salvarPreferencias } from "./estado.js?v=20261220f";
import { consolidarMedicoes, viesInstrumentos, chaveInstrumento, TOLERANCIA_PONTOS, FATOR_REFRATOMETRO_PADRAO, sgDePlato } from "./calculos.js?v=20261220f";
import { abrirFormulario, esquecerCatalogo, resumoInstrumento } from "./cadastros.js?v=20261220f";
import { icone } from "./icones.js?v=20261220f";
import * as O from "./opcoes.js?v=20261220f";

const n3 = (v) => numeroBR(v, 3);
const n4 = (v) => numeroBR(v, 4);
/** Pontos com sinal: "+1,2 pt", "−0,4 pt" (sinal de menos de verdade). */
const pts = (p, casas = 1) => `${p > 0.05 ? "+" : p < -0.05 ? "−" : ""}${numeroBR(Math.abs(p), casas)} pt`;
const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const dataCurta = (iso) => (iso ? iso.split("-").reverse().slice(0, 2).join("/") : "");
const dias = (a, b) => Math.round((Date.parse(`${b}T12:00:00`) - Date.parse(`${a}T12:00:00`)) / 86400000);
const ORDEM = { OG: 0, DURANTE: 1, FG: 2 };
const NOME_TIPO = Object.fromEntries(O.TIPO_INSTRUMENTO);

/** Instrumentos sem cadastro, para lançar sem cadastrar antes (o refratômetro usa o fator das Ferramentas). */
const genericos = () => [
  { gid: "DENSIMETRO", nome: "Densímetro", tipo: "DENSIMETRO", escala: "SG", temp_calibracao_c: Number(preferencias.calibracao_densimetro_c) || 20 },
  // Refratômetro sem cadastro: na escala de DENSIDADE (20/12/2026, pedido do responsável); o de °Brix fica como opção.
  { gid: "REFRATOMETRO", nome: "Refratômetro", tipo: "REFRATOMETRO", escala: "SG", compensa_temperatura: true, fator_brix: Number(preferencias.fator_refratometro) || FATOR_REFRATOMETRO_PADRAO },
  { gid: "REFRATOMETRO_BRIX", nome: "Refratômetro em °Brix", tipo: "REFRATOMETRO", escala: "BRIX", compensa_temperatura: true, fator_brix: Number(preferencias.fator_refratometro) || FATOR_REFRATOMETRO_PADRAO },
  { gid: "DIGITAL", nome: "Densímetro digital", tipo: "DIGITAL", escala: "SG", compensa_temperatura: true },
];
const numOuNulo = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
/** Cópia do instrumento que vai na leitura (regra 5: recalibrar depois não muda leitura antiga sozinho). */
function copiaInstrumento(i) {
  return {
    id: i.id ?? null, nome: String(i.nome ?? "").trim() || NOME_TIPO[i.tipo] || "Instrumento", tipo: i.tipo ?? "DENSIMETRO",
    escala: i.tipo === "REFRATOMETRO" ? (i.escala === "SG" ? "SG" : "BRIX") : i.escala ?? "SG", temp_calibracao_c: numOuNulo(i.temp_calibracao_c),
    compensa_temperatura: Boolean(i.compensa_temperatura), leitura_agua: numOuNulo(i.leitura_agua), fator_brix: numOuNulo(i.fator_brix),
  };
}
const CAMPOS_COPIA = ["nome", "tipo", "escala", "temp_calibracao_c", "compensa_temperatura", "leitura_agua", "fator_brix"];
const mesmaCopia = (a, b) => CAMPOS_COPIA.every((k) => JSON.stringify(a?.[k] ?? null) === JSON.stringify(b?.[k] ?? null));
const unidade = (inst) => O.UNIDADE_ESCALA[inst?.escala] ?? "";
const casasLeitura = (inst) => (inst?.escala === "SG" ? 3 : 1);
/** Leitura como a pessoa leu: "1,054", "12,4 °P", "13,1 °Brix". */
const textoLeitura = (m) => (m.leitura == null ? "—" : `${numeroBR(m.leitura, casasLeitura(m.inst))}${unidade(m.inst) ? ` ${unidade(m.inst)}` : ""}`);

/** Forma do ponto pelo tipo de instrumento (densímetro ●, refratômetro ◆, digital ■) com o número da linha dentro. */
function marca(tipo, x, y, r, classe, numero) {
  const forma = tipo === "REFRATOMETRO"
    ? svg("path", { d: `M${x} ${y - r * 1.2}L${x + r * 1.2} ${y}L${x} ${y + r * 1.2}L${x - r * 1.2} ${y}z`, class: "dens-forma" })
    : tipo === "DIGITAL"
      ? svg("rect", { x: x - r * 0.95, y: y - r * 0.95, width: r * 1.9, height: r * 1.9, rx: 3, class: "dens-forma" })
      : svg("circle", { cx: x, cy: y, r, class: "dens-forma" });
  return svg("g", { class: `dens-marca ${classe}`.trim() }, forma,
    svg("text", { x, y: y + 4, "text-anchor": "middle", class: "dens-marca-num", text: String(numero) }));
}

/** Chip da lista com a mesma forma e o mesmo número do gráfico. */
function chip(tipo, numero, classe) {
  return svg("svg", { class: `dens-chip ${classe}`.trim(), viewBox: "0 0 28 28", width: 28, height: 28, "aria-hidden": "true" }, marca(tipo, 14, 14, 10.5, "", numero));
}

/** Passos da correção em texto (janela da leitura e relatório). */
export function textoPassos(m, c) {
  const linhas = [];
  for (const p of c.passos ?? []) {
    if (p.k === "escala") linhas.push(`${textoLeitura(m)} = ${n4(p.sg)}`);
    else if (p.k === "escala_refr") linhas.push(`Escala de densidade do refratômetro ${n3(p.sg_lida)} = ${numeroBR(p.brix, 1)} °Brix`);
    else if (p.k === "zero" && m.inst?.tipo === "REFRATOMETRO" && m.inst?.escala === "SG") linhas.push(`Zero na água ${n3(p.zero)} (${numeroBR(p.zero_brix, 1)} °Brix): ${numeroBR(p.brix_lido, 1)} − ${numeroBR(p.zero_brix, 1)} = ${numeroBR(p.brix, 1)} °Brix`);
    else if (p.k === "temperatura") linhas.push(`Amostra a ${numeroBR(p.temp_c, 1).replace(/,0$/, "")} °C (calibrado a ${numeroBR(p.calibracao_c, 1).replace(/,0$/, "")} °C): ${p.delta >= 0 ? "+" : "−"}${n4(Math.abs(p.delta))}`);
    else if (p.k === "zero" && m.inst?.tipo === "REFRATOMETRO") linhas.push(`Zero na água ${numeroBR(p.zero, 1)}: ${numeroBR(m.leitura, 1)} − ${numeroBR(p.zero, 1)} = ${numeroBR(p.brix, 1)} °Brix`);
    else if (p.k === "zero") linhas.push(`Zero na água ${p.escala === "SG" ? n3(p.zero) : `${numeroBR(p.zero, 1)} ${O.UNIDADE_ESCALA[p.escala]}`}: ${p.delta >= 0 ? "+" : "−"}${n4(Math.abs(p.delta))}`);
    else if (p.k === "fator") linhas.push(`${numeroBR(c.brix, 1)} °Brix ÷ ${n3(p.fator)} = ${numeroBR(p.plato, 2)} °P = ${n4(p.sg)}`);
    else if (p.k === "alcool") {
      const fonte = p.fonte === "MESMO" ? "lida neste refratômetro" : p.fonte === "PLANEJADA" ? "planejada (sem leitura de OG)" : "do resultado das leituras de OG";
      linhas.push(`Sem corrigir o álcool seria ${n4(p.sg_sem)}`);
      linhas.push(`Com álcool (Terrill), OG ${numeroBR(p.brix_og, 1)} °Brix ${fonte}: ${n4(p.sg)}`);
    }
  }
  if (c.aviso === "SEM_OG") linhas.push("Sem a OG, a leitura com álcool fica alta: lance a OG (de qualquer instrumento).");
  return linhas;
}

/**
 * Seção do editor. ctx: { r, cat, leitura, mudou, acao, tituloSecao, aoRecalcular, aoMudarMedido }.
 * aoMudarMedido(): redesenha o cartão da Brassagem quando a OG/FG medida muda pelas leituras.
 */
export function secaoDensidades({ r, cat, leitura, mudou, acao, tituloSecao, aoRecalcular, aoMudarMedido }) {
  if (!r.extras || typeof r.extras !== "object") r.extras = {};
  const medicoes = () => { if (!Array.isArray(r.extras.medicoes)) r.extras.medicoes = []; return r.extras.medicoes; };
  if (!cat.instrumentos) cat.instrumentos = [];
  let res = null;           // último cálculo da receita (OG/FG planejadas)
  let cons = null;          // consolidação das leituras

  const totalEl = el("span", { class: "total-secao" });
  const resumo = el("div", { class: "dens-resumo" });
  const avisoLote = el("div", { class: "dens-aviso-lote", "aria-live": "polite" });
  const graficos = el("div", { class: "dens-graficos" });
  const lista = el("ol", { class: "dens-lista" });
  const vazio = el("p", { class: "nota dens-vazio", text: "Nenhuma leitura. Toque em + e lance a OG ou a FG de cada instrumento que você usou: o GaliaBrew corrige a temperatura, o zero e o álcool, junta tudo num resultado e mostra quem está fora." });
  const bInstrumentos = el("button", { type: "button", class: "secundario pequeno dens-instrumentos", "aria-haspopup": "dialog", on: { click: () => abrirInstrumentos() } },
    icone("densimetro"), "Seus instrumentos", el("span", { class: "param-seta", "aria-hidden": "true", text: "›" }));
  const bAdicionar = leitura ? null : el("button", { type: "button", class: "adicionar", text: "+", title: "Lançar leitura", "aria-label": "Adicionar leitura de densidade", on: { click: () => novaLeitura() } });
  const sec = el("section", { class: "cartao densidades", dataset: { secao: "densidades" } },
    el("div", { class: "titulo-linha" }, tituloSecao("densidades", "Densidades aferidas", " ", totalEl), bAdicionar),
    resumo, avisoLote, graficos, vazio, lista, el("div", { class: "dens-pe" }, bInstrumentos));

  // Números da lista e do gráfico: na ordem de exibição (OG, durante por data, FG).
  const ordenadas = () => medicoes().map((m, i) => ({ m, i, l: cons.leituras[i] }))
    .sort((a, b) => ORDEM[a.l.momento] - ORDEM[b.l.momento] || (a.l.momento === "DURANTE" ? String(a.m.data ?? "").localeCompare(String(b.m.data ?? "")) : 0) || a.i - b.i);
  const numeroDe = new Map();

  function consolidar() {
    cons = consolidarMedicoes(medicoes(), { ogPlanejada: res?.og });
    numeroDe.clear();
    ordenadas().forEach((x, k) => numeroDe.set(x.m, k + 1));
    return cons;
  }

  /** O resultado das leituras vira a OG/FG medida do lote (só depois de mudar uma leitura: abrir a receita não muda nada). */
  function sincronizar() {
    consolidar();
    const mudados = [];
    for (const [k, g, rot] of [["og_medida", cons.og, "OG"], ["fg_medida", cons.fg, "FG"]]) {
      if (!g.valor) continue;
      const v = Number(g.valor.toFixed(3));
      if (r[k] !== v) { r[k] = v; mudados.push(`${rot} ${n3(v)}`); }
    }
    if (mudados.length) aoMudarMedido?.();
    return mudados;
  }
  const mudouLeituras = () => { const m = sincronizar(); mudou(); return m; };

  // ---------- desenho ----------
  let assinatura = "";
  function desenhar(resCalc, forcar = false) {
    if (resCalc) res = resCalc;
    const a = JSON.stringify([medicoes(), r.og_medida, r.fg_medida, r.data_brassagem, res && Number(res.og?.toFixed(4)), res && Number(res.fg?.toFixed(4)), largura()]);
    if (!forcar && a === assinatura) return;
    assinatura = a;
    consolidar();
    const n = medicoes().length;
    totalEl.textContent = n ? `${n} ${n === 1 ? "leitura" : "leituras"}` : "";
    vazio.hidden = n > 0;
    bInstrumentos.hidden = !cat.instrumentos.length && n < 2;
    desenharResumo();
    desenharAvisoLote();
    desenharGraficos();
    desenharLista();
  }

  function celula(rot, valor, linhas, estado, plan) {
    return el("div", { class: `dens-celula ${estado ? `estado-${estado}` : ""}`.trim() },
      el("span", { class: "dens-cel-rot", text: rot }),
      el("b", { class: "dens-cel-valor", text: valor }),
      ...linhas.filter(Boolean).map((t) => el("span", { class: "dens-cel-sub", text: t })),
      plan ? el("span", { class: "dens-cel-plan", text: plan }) : null);
  }
  function desenharResumo() {
    const grupo = (g, rot, planejado) => {
      if (!g.valor) return celula(rot, "—", [g.n === 0 && medicoes().some((m) => (m.momento ?? "OG") === rot) ? "leituras não usadas" : "sem leitura"], null,
        planejado ? `plan. ${n3(planejado)}` : null);
      const estado = g.n >= 2 && (g.dispersao_pontos > TOLERANCIA_PONTOS) ? "alerta" : g.n >= 2 ? "ok" : null;
      const dif = planejado ? (g.valor - planejado) * 1000 : null;
      return celula(rot, n3(g.valor), [
        `${g.n} ${g.n === 1 ? "leitura" : "leituras"}`,
        g.n >= 2 ? `variam ${numeroBR(g.dispersao_pontos, 1)} pt` : null,
      ], estado, planejado ? `plan. ${n3(planejado)} · ${pts(dif, 0)}` : null);
    };
    preencher(resumo,
      grupo(cons.og, "OG", res?.og),
      grupo(cons.fg, "FG", res?.fg),
      celula("ABV real", cons.abv_pct != null ? `${numeroBR(cons.abv_pct, 1)}%` : "—",
        [cons.atenuacao_pct != null ? `atenuação ${numeroBR(cons.atenuacao_pct, 0)}%` : "precisa de OG e FG"], null,
        res?.abv_pct ? `plan. ${numeroBR(res.abv_pct, 1)}%` : null));
  }

  function desenharAvisoLote() {
    const itens = [];
    for (const [k, g, rot] of [["og_medida", cons.og, "OG"], ["fg_medida", cons.fg, "FG"]]) {
      if (!g.valor) continue;
      const v = Number(g.valor.toFixed(3));
      if (r[k] == null || Math.abs(Number(r[k]) - v) < 0.0005) continue;
      itens.push(el("p", { class: "dens-aviso" },
        `${rot} do lote (Brassagem): ${n3(r[k])}; as leituras dão ${n3(v)}.`,
        leitura ? null : el("button", { type: "button", class: "secundario pequeno", text: `Usar ${n3(v)}`, on: { click: () => acao(() => { r[k] = v; aoMudarMedido?.(); mudou(); }) } })));
    }
    preencher(avisoLote, itens);
    avisoLote.hidden = !itens.length;
  }

  // ---------- gráficos (SVG na largura da seção; redesenha quando a largura muda) ----------
  function largura() { return Math.max(260, Math.round(lista.clientWidth || sec.clientWidth || 340)); }
  if (typeof ResizeObserver !== "undefined") {
    let ultima = 0;
    new ResizeObserver(() => { const w = largura(); if (w !== ultima) { ultima = w; if (res) desenhar(); } }).observe(sec);
  }

  function desenharGraficos() {
    const figs = [];
    for (const mom of ["OG", "FG"]) {
      const itens = ordenadas().filter((x) => x.l.momento === mom && Number.isFinite(x.l.sg));
      if (itens.length) figs.push(regua(mom, itens, mom === "OG" ? cons.og : cons.fg, mom === "OG" ? res?.og : res?.fg));
    }
    const curva = curvaFermentacao();
    if (curva) figs.push(curva);
    preencher(graficos, figs);
    graficos.hidden = !figs.length;
  }

  /** Régua de um momento: cada leitura no lugar dela, o resultado (linha cheia), ±2 pontos (faixa) e a planejada (▲). */
  function regua(mom, itens, g, planejado) {
    const W = largura();
    const R = 11;
    const valores = itens.map((x) => x.l.sg).concat(g.valor ? [g.valor] : [], planejado ? [planejado] : []);
    let lo = Math.min(...valores); let hi = Math.max(...valores);
    const meio = (lo + hi) / 2;
    const span = Math.max(hi - lo, 0.006);
    lo = meio - span * 0.62; hi = meio + span * 0.62;
    const x0 = 14; const x1 = W - 14;
    const X = (v) => x0 + ((v - lo) / (hi - lo)) * (x1 - x0);
    // Pontos que se encostariam sobem uma faixa (até 4).
    const ultimos = [];
    const pos = [...itens].sort((a, b) => a.l.sg - b.l.sg).map((x) => {
      const px = X(x.l.sg);
      let faixa = ultimos.findIndex((u) => px - u >= R * 2 + 3);
      if (faixa < 0) faixa = Math.min(ultimos.length, 3);
      ultimos[faixa] = px;
      return { ...x, px, faixa };
    });
    const faixas = Math.max(1, ...pos.map((p) => p.faixa + 1));
    const topo = 20;
    const eixo = topo + faixas * (R * 2 + 6) + 4;
    const H = eixo + 34;
    // Marcas do eixo a cada 1, 2, 5 ou 10 pontos (no máximo 5).
    const passo = [1, 2, 5, 10, 20].find((p) => ((hi - lo) * 1000) / p <= 5) ?? 20;
    const ticks = [];
    for (let p = Math.ceil((lo * 1000) / passo) * passo; p <= hi * 1000 + 1e-6; p += passo) ticks.push(p / 1000);
    const desc = `${mom}: ${itens.length} ${itens.length === 1 ? "leitura" : "leituras"}${g.valor ? `, resultado ${n3(g.valor)}` : ""}${planejado ? `, planejada ${n3(planejado)}` : ""}. `
      + itens.map((x) => `${numeroDe.get(x.m)} ${x.m.inst?.nome ?? ""} ${n3(x.l.sg)}${x.l.fora ? " fora" : x.l.ignorada ? " não usada" : ""}`).join("; ");
    const s = svg("svg", { class: "dens-regua-svg", width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": desc },
      g.valor ? svg("rect", { class: "dens-banda", x: X(g.valor - TOLERANCIA_PONTOS / 1000), y: topo - 6, width: Math.max(2, X(g.valor + TOLERANCIA_PONTOS / 1000) - X(g.valor - TOLERANCIA_PONTOS / 1000)), height: eixo - topo + 6, rx: 4 }) : null,
      svg("line", { class: "dens-eixo", x1: x0, y1: eixo, x2: x1, y2: eixo }),
      ticks.map((t) => [svg("line", { class: "dens-tick", x1: X(t), y1: eixo, x2: X(t), y2: eixo + 5 }),
        svg("text", { class: "dens-tick-txt", x: X(t), y: eixo + 17, "text-anchor": "middle", text: n3(t) })]),
      g.valor ? [svg("line", { class: "dens-mediana", x1: X(g.valor), y1: topo - 8, x2: X(g.valor), y2: eixo }),
        svg("text", { class: "dens-mediana-txt", x: Math.min(x1 - 20, Math.max(x0 + 20, X(g.valor))), y: topo - 10, "text-anchor": "middle", text: `resultado ${n3(g.valor)}` })] : null,
      planejado ? [svg("path", { class: "dens-plan", d: `M${X(planejado)} ${eixo + 21}l5 9h-10z` }),
        svg("text", { class: "dens-plan-txt", x: X(planejado) + (X(planejado) > W - 60 ? -8 : 8), y: eixo + 30, "text-anchor": X(planejado) > W - 60 ? "end" : "start", text: "planejada" })] : null,
      pos.map((p) => {
        const y = eixo - 6 - R - p.faixa * (R * 2 + 6);
        const g2 = marca(p.m.inst?.tipo, p.px, y, R, p.l.ignorada ? "ignorada" : p.l.fora ? "fora" : "", numeroDe.get(p.m));
        g2.append(svg("title", { text: `${numeroDe.get(p.m)} · ${p.m.inst?.nome ?? ""}: ${n4(p.l.sg)}` }));
        g2.addEventListener("click", () => abrirLeitura(p.m));
        return g2;
      }));
    return el("figure", { class: "dens-regua" }, el("figcaption", { text: mom === "OG" ? "OG · cada leitura" : "FG · cada leitura" }), s);
  }

  /** Curva da fermentação: OG no dia da brassagem, as leituras de "durante" por data e a FG; FG planejada tracejada. */
  function curvaFermentacao() {
    if (!cons.durante.some((d) => d.valor && d.data)) return null;
    const datasOg = medicoes().filter((m) => (m.momento ?? "OG") === "OG" && m.data).map((m) => m.data).sort();
    const inicio = r.data_brassagem || datasOg[0] || cons.durante.find((d) => d.data)?.data;
    const pontos = [];
    if (cons.og.valor) pontos.push({ dia: 0, sg: cons.og.valor, rot: "OG" });
    for (const d of cons.durante) if (d.valor && d.data) pontos.push({ dia: Math.max(0, dias(inicio, d.data)), sg: d.valor, rot: dataCurta(d.data) });
    const datasFg = medicoes().filter((m) => m.momento === "FG" && m.data).map((m) => m.data).sort();
    if (cons.fg.valor) pontos.push({ dia: datasFg.length ? Math.max(0, dias(inicio, datasFg.at(-1))) : Math.max(0, ...pontos.map((p) => p.dia)) + 1, sg: cons.fg.valor, rot: "FG" });
    pontos.sort((a, b) => a.dia - b.dia);
    if (pontos.length < 2) return null;
    const W = largura(); const H = 150;
    const x0 = 44; const x1 = W - 12; const y0 = 14; const y1 = H - 26;
    const fgPlan = res?.fg;
    const sgs = pontos.map((p) => p.sg).concat(fgPlan ? [fgPlan] : []);
    const lo = Math.min(...sgs) - 0.002; const hi = Math.max(...sgs) + 0.002;
    const maxDia = Math.max(1, ...pontos.map((p) => p.dia));
    const X = (d) => x0 + (d / maxDia) * (x1 - x0);
    const Y = (v) => y0 + ((hi - v) / (hi - lo)) * (y1 - y0);
    let ultimoX = -99;
    const rotulos = pontos.map((p) => { const x = X(p.dia); if (x - ultimoX < 34) return null; ultimoX = x; return svg("text", { class: "dens-tick-txt", x, y: H - 8, "text-anchor": "middle", text: `dia ${p.dia}` }); });
    const desc = `Curva da fermentação: ${pontos.map((p) => `dia ${p.dia} ${n3(p.sg)}`).join(", ")}${fgPlan ? `; FG planejada ${n3(fgPlan)}` : ""}.`;
    const s = svg("svg", { class: "dens-curva-svg", width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": desc },
      svg("line", { class: "dens-eixo", x1: x0, y1: y1, x2: x1, y2: y1 }),
      [hi - 0.002, lo + 0.002].map((v) => svg("text", { class: "dens-tick-txt", x: x0 - 6, y: Y(v) + 4, "text-anchor": "end", text: n3(v) })),
      fgPlan ? [svg("line", { class: "dens-fg-plan", x1: x0, y1: Y(fgPlan), x2: x1, y2: Y(fgPlan) }),
        svg("text", { class: "dens-plan-txt", x: x1, y: Y(fgPlan) - 5, "text-anchor": "end", text: `FG planejada ${n3(fgPlan)}` })] : null,
      svg("polyline", { class: "dens-linha-curva", points: pontos.map((p) => `${X(p.dia)},${Y(p.sg)}`).join(" ") }),
      pontos.map((p) => svg("circle", { class: "dens-ponto-curva", cx: X(p.dia), cy: Y(p.sg), r: 4.5 }, svg("title", { text: `${p.rot} · dia ${p.dia}: ${n3(p.sg)}` }))),
      rotulos);
    const ult = pontos.at(-1);
    const aten = cons.og.valor && ult.sg < cons.og.valor ? ((cons.og.valor - ult.sg) / (cons.og.valor - 1)) * 100 : null;
    return el("figure", { class: "dens-curva" },
      el("figcaption", { text: `Fermentação${aten != null ? ` · atenuação até agora ${numeroBR(aten, 0)}%` : ""}` }), s);
  }

  function desenharLista() {
    const itens = [];
    let momentoAtual = null;
    for (const { m, l } of ordenadas()) {
      if (l.momento !== momentoAtual) {
        momentoAtual = l.momento;
        itens.push(el("li", { class: "dens-grupo", text: O.MOMENTO_LONGO[l.momento] }));
      }
      const estado = l.ignorada ? "ignorada" : l.fora ? "fora" : "";
      const sub = [textoLeitura(m), m.temp_c != null && m.inst?.tipo !== "REFRATOMETRO" && !(m.inst?.tipo === "DIGITAL" && m.inst?.compensa_temperatura) ? `${numeroBR(m.temp_c, 1).replace(/,0$/, "")} °C` : null,
        dataCurta(m.data), String(m.nota ?? "").trim() || null].filter(Boolean).join(" · ");
      const desvio = l.ignorada ? "não usada" : l.desvio_pontos == null ? (l.aviso === "SEM_OG" ? "sem OG" : "") : `${l.fora ? "fora " : ""}${pts(l.desvio_pontos)}`;
      itens.push(el("li", { class: `dens-linha ${estado}`.trim() },
        el("button", { type: "button", class: "dens-abrir", "aria-haspopup": "dialog",
          "aria-label": `Leitura ${numeroDe.get(m)}: ${m.inst?.nome ?? ""}, ${O.rotulo(O.MOMENTO_MEDICAO, l.momento)}, ${l.sg ? n3(l.sg) : "sem valor"}. Abrir`,
          on: { click: () => abrirLeitura(m) } },
        chip(m.inst?.tipo, numeroDe.get(m), estado),
        el("span", { class: "dens-texto" }, el("strong", { class: "dens-inst", text: m.inst?.nome ?? "Instrumento" }), el("span", { class: "dens-sub", text: sub })),
        el("span", { class: "dens-num" }, el("b", { class: "dens-valor", text: Number.isFinite(l.sg) ? n3(l.sg) : "—" }),
          desvio ? el("span", { class: `dens-desvio ${estado}`.trim(), text: desvio }) : null))));
    }
    preencher(lista, itens);
  }

  // ---------- lançar / editar uma leitura ----------
  function proximaLeitura() {
    const lst = medicoes();
    const ult = lst.at(-1);
    const momento = ult?.momento ?? "OG";
    const ativos = cat.instrumentos.filter((i) => i.ativo !== false);
    const usados = new Set(lst.filter((m) => (m.momento ?? "OG") === momento).map((m) => chaveInstrumento(m.inst)));
    // Mesmo momento com o próximo instrumento ainda não usado nele (a sequência "OG em cada instrumento").
    let inst = ativos.find((i) => !usados.has(String(i.id)));
    let mom = momento;
    if (!inst && ult) {          // todos os instrumentos já leram este momento: vai para o próximo
      mom = momento === "OG" ? "FG" : momento;
      const usados2 = new Set(lst.filter((m) => (m.momento ?? "OG") === mom).map((m) => chaveInstrumento(m.inst)));
      inst = ativos.find((i) => !usados2.has(String(i.id)));
    }
    inst ??= ativos.find((i) => String(i.id) === String(preferencias.ultimo_instrumento)) ?? ativos[0] ?? genericos()[0];
    return { id: `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, momento: mom, data: mom === "OG" ? r.data_brassagem || hoje() : hoje(),
      leitura: null, temp_c: null, ignorar: false, nota: "", inst: copiaInstrumento(inst) };
  }

  function novaLeitura() {
    if (document.querySelector("dialog.item-janela")) return;
    abrirLeitura(proximaLeitura(), { nova: true });
  }

  function abrirLeitura(m, { nova = false } = {}) {
    if (document.querySelector("dialog.item-janela")) return;
    let anexada = !nova;
    const des = leitura;
    const titulo = el("strong", { class: "item-nome" });
    const sub = el("span", { class: "item-sub" });
    const icoTopo = el("span", { class: "dens-janela-ico", "aria-hidden": "true" });
    const corpo = el("div", { class: "item-corpo" });
    const conta = el("div", { class: "dens-conta", "aria-live": "polite" });
    const fechar = () => { if (d.open) d.close(); };

    const posicao = () => medicoes().indexOf(m);
    const atualizarTopo = () => {
      preencher(icoTopo, icone(O.ICONE_INSTRUMENTO[m.inst?.tipo] ?? "densimetro"));
      titulo.textContent = nova && !anexada ? "Nova leitura" : `Leitura ${numeroDe.get(m) ?? ""}`.trim();
      sub.textContent = `${O.MOMENTO_LONGO[m.momento ?? "OG"]} · ${m.inst?.nome ?? ""}`;
    };
    /** Mudou um campo: a leitura nova entra na receita no 1º número (sem número, fechar não deixa leitura vazia). */
    const aoMudar = () => {
      if (!anexada && m.leitura != null) { anexada = true; acao(() => { medicoes().push(m); }); }
      if (anexada) mudouLeituras();      // a OG/FG do lote seguem o resultado (o resumo da seção mostra; sem aviso solto)
      desenharConta();
      atualizarTopo();
    };

    function desenharConta() {
      const lst = anexada ? medicoes() : [...medicoes(), m];
      const c = consolidarMedicoes(lst, { ogPlanejada: res?.og });
      const l = c.leituras[lst.indexOf(m)];
      const g = l.momento === "OG" ? c.og : l.momento === "FG" ? c.fg : c.durante.find((x) => (x.data ?? "") === (m.data ?? ""));
      const passos = textoPassos(m, l);
      const situacao = !Number.isFinite(l.sg) ? null
        : l.ignorada ? "Não entra no resultado."
          : g?.n >= 2 ? `${l.fora ? "Fora: " : ""}${pts(l.desvio_pontos)} do resultado (${n3(g.valor)}, mediana de ${g.n})`
            : "Única leitura deste momento: é o resultado.";
      preencher(conta,
        el("div", { class: "dens-conta-topo" }, el("span", { class: "item-rotulo", text: "Densidade corrigida" }),
          el("b", { class: `dens-conta-valor ${l.fora ? "fora" : ""}`.trim(), text: Number.isFinite(l.sg) ? n4(l.sg) : "—" })),
        passos.length ? el("ol", { class: "dens-passos" }, passos.map((t) => el("li", { text: t }))) : Number.isFinite(l.sg) ? el("p", { class: "nota", text: "Sem correção: lida como está." }) : null,
        situacao ? el("p", { class: `dens-situacao ${l.fora ? "fora" : ""}`.trim(), text: situacao }) : null);
    }

    // Momento: três botões (rádio).
    const momentos = el("div", { class: "dens-momentos", role: "radiogroup", "aria-label": "Momento da leitura" },
      O.MOMENTO_MEDICAO.map(([v, t]) => el("button", {
        type: "button", role: "radio", disabled: des, dataset: { valor: v }, "aria-checked": String((m.momento ?? "OG") === v), text: t,
        on: { click: () => { m.momento = v; if (v === "OG" && r.data_brassagem && !anexada) m.data = r.data_brassagem; montar(); aoMudar(); } },
      })));

    // Instrumento: os do cadastro (em uso), os sem cadastro, a cópia antiga se não estiver na lista; e "Novo".
    function seletorInstrumento() {
      const ativos = cat.instrumentos.filter((i) => i.ativo !== false || String(i.id) === String(m.inst?.id));
      const atual = m.inst?.id ? `i:${m.inst.id}` : `g:${m.inst?.tipo}|${m.inst?.nome}|${m.inst?.escala}`;
      const gen = genericos();
      const opcoes = [
        ...ativos.map((i) => [`i:${i.id}`, i.nome, i]),
        ...gen.map((i) => [`g:${i.tipo}|${i.nome}|${i.escala}`, `${i.nome} (sem cadastro)`, i]),
      ];
      if (!opcoes.some(([v]) => v === atual)) opcoes.unshift([atual, `${m.inst?.nome ?? "Instrumento"} (da leitura)`, m.inst]);
      const s = el("select", { "aria-label": "Instrumento", disabled: des,
        on: { change: () => {
          const novo = opcoes.find(([v]) => v === s.value)?.[2];
          if (!novo) return;
          const antes = m.inst?.escala;
          m.inst = copiaInstrumento(novo);
          if (novo.id) { preferencias.ultimo_instrumento = novo.id; salvarPreferencias(); }
          if ((antes === "SG") !== (m.inst.escala === "SG")) m.leitura = null;      // 1,050 não é °Brix
          montar(); aoMudar();
        } } },
      cat.instrumentos.length ? el("optgroup", { label: "Meus instrumentos" }, opcoes.filter(([, , i]) => i?.id && ativos.includes(i)).map(([v, t]) => el("option", { value: v, text: t, selected: v === atual }))) : null,
      el("optgroup", { label: "Sem cadastro" }, opcoes.filter(([, , i]) => !i?.id && gen.includes(i)).map(([v, t]) => el("option", { value: v, text: t, selected: v === atual }))),
      opcoes.filter(([, , i]) => i === m.inst).map(([v, t]) => el("option", { value: v, text: t, selected: true })));
      return s;
    }

    function montar() {
      const inst = m.inst ?? {};
      const doCadastro = inst.id ? cat.instrumentos.find((i) => String(i.id) === String(inst.id)) : null;
      const desatualizada = doCadastro && !mesmaCopia(copiaInstrumento(doCadastro), inst);
      const alvoMomento = () => (m.momento === "FG" ? res?.fg : m.momento === "DURANTE" ? (res?.og + res?.fg) / 2 : res?.og);
      // °Brix esperado: no mosto, °P × fator (refratômetro); com álcool o refratômetro lê bem acima do °P (aprox.
      // metade da queda). Densímetro em °P/°Brix: o próprio °P.
      const brixEsperado = () => {
        const alvo = alvoMomento();
        if (!(alvo > 1)) return null;
        const fator = inst.fator_brix || FATOR_REFRATOMETRO_PADRAO;
        const p = (x) => { let lo = 0; let hi = 40; for (let k = 0; k < 40; k++) { const md = (lo + hi) / 2; if (sgDePlato(md) < x) lo = md; else hi = md; } return lo; };
        const pOg = p(res.og);
        return (m.momento === "OG" ? pOg : pOg - (pOg - p(alvo)) * 0.55) * (inst.tipo === "REFRATOMETRO" ? fator : 1);
      };
      const faixa = inst.escala === "SG"
        ? { ...FAIXAS_LUGAR.sg, inicial: () => {
          // Refratômetro na escala de densidade: o que ele mostra = °Brix esperado passado a densidade (sacarose).
          if (inst.tipo === "REFRATOMETRO") { const b = brixEsperado(); return b === null ? 1.05 : Number(sgDePlato(b).toFixed(3)); }
          return Number(alvoMomento()?.toFixed(3)) || 1.05;
        } }
        : { ...FAIXAS_LUGAR.brix, inicial: () => { const b = brixEsperado(); return b === null ? 12 : Number(b.toFixed(1)); } };
      const campoLeitura = campoNumero(m, "leitura", {
        casas: casasLeitura(inst), aoMudar, desabilitado: des, rotulo: `Leitura${unidade(inst) ? ` (${unidade(inst)})` : ""}`, roleta: faixa,
        placeholder: inst.escala === "SG" ? "1,050" : "12,5", unidade: unidade(inst),
        para: inst.escala === "SG" ? (v) => (v >= 900 ? v / 1000 : v > 2 && v < 200 ? 1 + v / 1000 : v) : (v) => v,
      });
      campoLeitura.classList.add("dens-leitura-campo");
      const usaTemp = inst.tipo === "DENSIMETRO" || (inst.tipo === "DIGITAL" && !inst.compensa_temperatura);
      const dataCampo = el("input", { type: "date", value: m.data ?? "", disabled: des, "aria-label": "Data da leitura",
        on: { change: (e) => { m.data = e.target.value || null; aoMudar(); } } });
      const ignorar = el("input", { type: "checkbox", checked: m.ignorar, disabled: des, "aria-label": "Não usar no resultado",
        on: { change: (e) => { m.ignorar = e.target.checked; aoMudar(); } } });
      const bNovo = des ? null : el("button", { type: "button", class: "secundario pequeno", text: "Novo", title: "Cadastrar instrumento", "aria-label": "Cadastrar instrumento",
        on: { click: () => abrirFormulario("instrumentos", { tipo: m.inst?.tipo ?? "DENSIMETRO", escala: m.inst?.escala ?? "SG", temp_calibracao_c: 20, compensa_temperatura: m.inst?.tipo !== "DENSIMETRO", ativo: true }, (novo) => {
          if (!novo) return;
          cat.instrumentos = [...cat.instrumentos.filter((i) => i.id !== novo.id), novo].sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
          esquecerCatalogo("instrumentos");
          const antes = m.inst?.escala;
          m.inst = copiaInstrumento(novo);
          preferencias.ultimo_instrumento = novo.id; salvarPreferencias();
          if ((antes === "SG") !== (m.inst.escala === "SG")) m.leitura = null;
          montar(); aoMudar();
        }) } });
      preencher(corpo,
        el("div", { class: "item-bloco" }, el("span", { class: "item-rotulo", text: "Momento" }), momentos),
        el("label", { class: "dens-inst-campo" }, el("span", {}, "Instrumento"),
          el("span", { class: "dens-inst-linha" }, seletorInstrumento(), bNovo),
          el("small", { class: "dens-inst-resumo", text: `${NOME_TIPO[inst.tipo] ?? ""} · ${resumoInstrumento(inst)}` })),
        desatualizada && !des ? el("p", { class: "dens-desatualizada" }, "O cadastro deste instrumento mudou depois desta leitura.",
          el("button", { type: "button", class: "secundario pequeno", text: "Usar a calibração atual", on: { click: () => { m.inst = copiaInstrumento(doCadastro); montar(); aoMudar(); } } })) : null,
        el("div", { class: "dens-grade" },
          el("label", { class: "dens-leitura" }, el("span", {}, `Leitura (${unidade(inst) || "densidade"})`), campoLeitura),
          usaTemp ? el("label", {}, el("span", {}, "Temp. da amostra (°C)", info("Densímetro de vidro lê certo só na temperatura de calibração. Informe a temperatura da amostra na hora da leitura: a correção é feita.")),
            campoNumero(m, "temp_c", { casas: 1, aoMudar, desabilitado: des, rotulo: "Temperatura da amostra (°C)", roleta: FAIXAS_LUGAR.temp_amostra, placeholder: String(inst.temp_calibracao_c ?? 20).replace(".", ",") })) : null,
          el("label", {}, el("span", {}, "Data"), dataCampo)),
        conta,
        el("label", {}, el("span", {}, "Nota"), campoTexto(m, "nota", { aoMudar, desabilitado: des, rotulo: "Nota da leitura", placeholder: "Ex.: amostra com espuma, depois do cold crash…", max: 200 })),
        el("label", { class: "linha dens-ignorar" }, ignorar, "Não usar no resultado (leitura com problema)"));
      desenharConta();
      atualizarTopo();
    }

    const d = el("dialog", { class: "item-janela dens-janela", "aria-label": "Leitura de densidade" },
      el("div", { class: "item-topo" }, icoTopo, el("div", { class: "item-titulo" }, titulo, sub),
        el("button", { type: "button", class: "item-fechar", "aria-label": "Fechar", title: "Fechar", text: "×", on: { click: fechar } })),
      corpo,
      el("div", { class: "item-acoes" },
        des ? null : el("button", { type: "button", class: "perigo pequeno", text: nova ? "Descartar" : "Remover", on: { click: () => {
          if (anexada) acao(() => { const i = posicao(); if (i >= 0) medicoes().splice(i, 1); mudouLeituras(); });
          anexada = false;
          fechar();
        } } }),
        el("button", { type: "button", class: "item-pronto", text: "Pronto", on: { click: fechar } })));
    let roletaNoToque = false;
    d.addEventListener("pointerdown", () => { roletaNoToque = roletaAberta(); }, true);
    d.addEventListener("click", (e) => {
      if (e.target !== d || roletaNoToque) return;
      const b = d.getBoundingClientRect();
      if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) fechar();
    });
    d.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.defaultPrevented && e.target.matches?.("input:not([type=checkbox])") && !roletaAberta()) { e.preventDefault(); fechar(); }
    });
    d.addEventListener("cancel", (e) => { if (roletaAberta()) { e.preventDefault(); fecharRoleta(false); } });
    window.addEventListener("hashchange", fechar);
    d.addEventListener("close", () => {
      window.removeEventListener("hashchange", fechar);
      if (roletaAberta()) fecharRoleta(true);
      d.remove();
      desenhar(null, true);
      const k = ordenadas().findIndex((x) => x.m === m);
      (k >= 0 ? lista.querySelectorAll("button.dens-abrir")[k] : bAdicionar)?.focus({ preventScroll: true });
    });
    montar();
    document.body.append(d);
    d.showModal();
    if (nova && !des) editarCampo(d.querySelector("input.dens-leitura-campo"));
    else d.querySelector(".item-fechar").focus({ preventScroll: true });
  }

  // ---------- seus instrumentos: viés de cada um contra os outros, nos lotes ----------
  async function abrirInstrumentos() {
    if (document.querySelector("dialog.item-janela")) return;
    const fechar = () => { if (d.open) d.close(); };
    const corpo = el("div", { class: "item-corpo dens-inst-corpo" }, carregando("Conferindo as leituras dos seus lotes…"));
    const d = el("dialog", { class: "item-janela dens-janela dens-inst-janela", "aria-label": "Seus instrumentos" },
      el("div", { class: "item-topo" }, el("span", { class: "dens-janela-ico", "aria-hidden": "true" }, icone("densimetro")),
        el("div", { class: "item-titulo" }, el("strong", { class: "item-nome", text: "Seus instrumentos" }),
          el("span", { class: "item-sub", text: "Quanto cada um lê acima ou abaixo dos outros" })),
        el("button", { type: "button", class: "item-fechar", "aria-label": "Fechar", title: "Fechar", text: "×", on: { click: fechar } })),
      corpo,
      el("div", { class: "item-acoes" },
        el("a", { class: "dens-link-cadastro", href: "#/cadastros/instrumentos", text: "Abrir o cadastro" }),
        el("button", { type: "button", class: "item-pronto", text: "Pronto", on: { click: fechar } })));
    d.addEventListener("click", (e) => { if (e.target === d) fechar(); });
    window.addEventListener("hashchange", fechar);
    d.addEventListener("close", () => { window.removeEventListener("hashchange", fechar); d.remove(); bInstrumentos.focus({ preventScroll: true }); });
    document.body.append(d);
    d.showModal();
    d.querySelector(".item-fechar").focus({ preventScroll: true });

    let lotes = [];
    try {
      const { data, error } = await sb.from("receitas").select("id, nome, lote_numero, og_calc, extras").eq("dono", sessao.usuario.id);
      if (error) throw error;
      lotes = (data ?? []).filter((x) => x.id !== r.id).map((x) => ({ receita_id: x.id, nome: x.nome, og_planejada: x.og_calc, medicoes: x.extras?.medicoes ?? [] }));
    } catch (e) {
      corpo.prepend(el("p", { class: "erro-form", text: `Não foi possível ler os outros lotes: ${mensagemErro(e)}. Mostrando só esta receita.` }));
    }
    lotes.push({ receita_id: r.id, nome: r.nome, og_planejada: res?.og, medicoes: medicoes() });
    const vies = viesInstrumentos(lotes);
    const nLotes = new Set(vies.flatMap((v) => v.comparacoes.map((c) => c.receita_id))).size;
    const cartoes = vies.map((v) => {
      const doCadastro = v.id ? cat.instrumentos.find((i) => String(i.id) === String(v.id)) : null;
      const dir = Math.abs(v.media_pontos) < 0.5 ? "lê junto com os outros" : v.media_pontos > 0 ? "lê ACIMA dos outros" : "lê ABAIXO dos outros";
      const estado = Math.abs(v.media_pontos) < 1 ? "ok" : Math.abs(v.media_pontos) <= TOLERANCIA_PONTOS ? "alerta" : "fora";
      const lim = 6;
      const pos = Math.max(-lim, Math.min(lim, v.media_pontos));
      const barra = el("div", { class: "dens-vies-barra", "aria-hidden": "true" },
        el("span", { class: "dens-vies-zero" }), el("span", { class: `dens-vies-marca ${estado}` }));
      barra.lastChild.style.left = `${50 + (pos / lim) * 50}%`;
      if (v.dp_pontos != null) { const faixa = el("span", { class: "dens-vies-faixa" }); const a = Math.max(-lim, pos - v.dp_pontos); const b = Math.min(lim, pos + v.dp_pontos); faixa.style.left = `${50 + (a / lim) * 50}%`; faixa.style.width = `${((b - a) / lim) * 50}%`; barra.prepend(faixa); }
      const dica = [];
      if (v.n >= 3 && Math.abs(v.media_pontos) >= 1 && v.tipo !== "REFRATOMETRO" && (v.dp_pontos ?? 0) < Math.abs(v.media_pontos)) {
        dica.push(`Erro constante: meça água destilada a ${numeroBR(doCadastro?.temp_calibracao_c ?? 20, 0)} °C. Se marcar perto de ${n3(1 + v.media_pontos / 1000)}, registre em “Leitura em água destilada” no cadastro.`);
      }
      if (v.n >= 3 && (v.dp_pontos ?? 0) > TOLERANCIA_PONTOS) dica.push("Espalha muito de um lote para outro: confira bolhas na haste, leitura no fundo do menisco e a temperatura anotada.");
      const fatorAtual = doCadastro?.fator_brix ?? FATOR_REFRATOMETRO_PADRAO;
      const podeAplicar = v.fator_sugerido && doCadastro && !leitura && Math.abs(v.fator_sugerido - fatorAtual) >= 0.005;
      return el("li", { class: "dens-vies" },
        el("div", { class: "dens-vies-topo" },
          el("span", { class: "dens-vies-ico", "aria-hidden": "true" }, icone(O.ICONE_INSTRUMENTO[v.tipo] ?? "densimetro")),
          el("span", { class: "dens-texto" }, el("strong", { class: "dens-inst", text: v.nome || NOME_TIPO[v.tipo] }),
            el("span", { class: "dens-sub", text: `${dir} · ${v.n} ${v.n === 1 ? "comparação" : "comparações"}${v.dp_pontos != null ? ` · espalha ±${numeroBR(v.dp_pontos, 1)}` : ""}` })),
          el("b", { class: `dens-vies-valor ${estado}`, text: pts(v.media_pontos) })),
        barra,
        v.fator_sugerido ? el("p", { class: "dens-vies-fator" },
          `Fator observado nas OGs: ${n3(v.fator_sugerido)} (${v.n_fator} ${v.n_fator === 1 ? "leitura" : "leituras"}); no cadastro: ${n3(fatorAtual)}.`,
          podeAplicar ? el("button", { type: "button", class: "secundario pequeno", text: `Usar ${n3(v.fator_sugerido)}`, on: { click: async (e) => {
            e.target.disabled = true;
            const novo = Number(v.fator_sugerido.toFixed(3));
            const { data, error } = await sb.from("instrumentos").update({ fator_brix: novo }).eq("id", v.id).select("*");
            if (error || !data?.length) { avisar(error ? mensagemErro(error) : "Sem permissão para alterar o instrumento.", "erro"); e.target.disabled = false; return; }
            Object.assign(doCadastro, data[0]);
            esquecerCatalogo("instrumentos");
            avisar(`Fator de “${v.nome}” = ${n3(novo)}. Leituras antigas mantêm o fator delas (na leitura: “Usar a calibração atual”).`);
            e.target.replaceWith(el("span", { class: "dens-ok", text: "aplicado" }));
          } } }) : null) : null,
        dica.map((t) => el("p", { class: "nota dens-vies-dica", text: t })));
    });
    preencher(corpo,
      cartoes.length
        ? [el("p", { class: "nota", text: `Em ${nLotes} ${nLotes === 1 ? "lote" : "lotes"} com mais de um instrumento no mesmo momento: a leitura de cada um menos a dos outros (mediana), já com as correções. 1 ponto = 0,001.` }),
          el("ol", { class: "dens-vies-lista" }, cartoes)]
        : el("p", { class: "nota", text: "Ainda não há comparação: lance a mesma OG (ou FG) em pelo menos dois instrumentos num lote. Com alguns lotes, aqui aparece quanto cada um erra e, no refratômetro, o fator certo." }),
      cat.instrumentos.length ? el("div", { class: "dens-cadastrados" }, el("span", { class: "item-rotulo", text: "Cadastrados" }),
        el("ul", {}, cat.instrumentos.map((i) => el("li", {}, el("strong", { text: i.nome }), ` · ${NOME_TIPO[i.tipo] ?? ""} · ${resumoInstrumento(i)}${i.ativo === false ? " · fora de uso" : ""}`)))) : null);
  }

  aoRecalcular.push((x) => desenhar(x));
  return sec;
}
