// receitas.js — lista de receitas e editor com cálculo ao vivo (calculos.js).
import { el, limpar, preencher, avisar, mensagemErro, confirmar, decidir, numeroBR, campoNumero, campoTexto, campoSelect, campoQuantidade, editarCampo, info, carregando } from "./ui.js?v=20261220d";
import { roletaAberta, fecharRoleta } from "./roleta.js?v=20261220d";
import { FAIXAS_LUGAR, faixaCor, presetFermentavel, presetLupulo, presetOutro, medidaSal, faixaSal } from "./faixas.js?v=20261220d";
import { sb, sessao, preferencias, salvarPreferencias } from "./estado.js?v=20261220d";
import { calcularReceita, platoDeSg, corHexDeSrm, corHexDeMalte, TEMPERATURA_WHIRLPOOL_PADRAO_C, IONS, inoculacaoDaReceita, SAIS, leituraSulfatoCloreto, leituraZinco, perfilAgua, etapaSal, separarSaisAntigos, SOLUCAO_ZINCO_PADRAO, concentracaoSolucao, mlDaSolucao, gramasDaSolucao } from "./calculos.js?v=20261220d";
import { abrirBusca } from "./busca.js?v=20261220d";
import { abrirAlvoOG, abrirAlvoIBU } from "./alvos.js?v=20261220d";
import { catalogoDoEditor, TABELAS_EDITOR, amostraCor } from "./cadastros.js?v=20261220d";
import { fonteNaReceita, blocoFonte } from "./fontes.js?v=20261220d";
import * as O from "./opcoes.js?v=20261220d";
import { criarBarraVital, manterAcimaDaBarra, copo } from "./vital.js?v=20261220d";
import { icone } from "./icones.js?v=20261220d";
import { abrirMenu } from "./menu.js?v=20261220d";
import { barraGrist, linhaFervura } from "./graficos.js?v=20261220d";
import { abrirRelatorio } from "./relatorio.js?v=20261220d";
import { blocoFotos, apagarFotosDaReceita } from "./fotos.js?v=20261220d";
import { lerBeerXML, decodificar, acharEstilo, normalizar } from "./beerxml.js?v=20261220d";

// sujo = há alteração não salva; salvar = a gravação do editor aberto (null fora dele ou na só leitura).
const editor = { sujo: false, salvar: null };
export const haAlteracoes = () => editor.sujo;

/**
 * Pode sair da receita? Sem alteração pendente, sim. Com alteração, a janela do app (29/11/2026; antes era o
 * window.confirm do navegador, só com "Cancelar/OK"): Salvar e sair · Sair sem salvar · Continuar editando.
 * Devolve true se a pessoa pode seguir para a outra tela (gravou ou descartou).
 */
let perguntaSaida = null;
export function podeSairDoEditor() {
  if (!editor.sujo) return Promise.resolve(true);
  perguntaSaida ??= (async () => {
    const escolha = await decidir({
      titulo: "Salvar antes de sair?",
      texto: "Esta receita tem alterações que ainda não foram salvas.",
      classe: "sair-receita",
      opcoes: [
        editor.salvar ? { valor: "salvar", texto: "Salvar e sair", tipo: "principal" } : null,
        { valor: "descartar", texto: "Sair sem salvar", tipo: "secundario perigo-texto" },
        { valor: "ficar", texto: "Continuar editando", tipo: "secundario" },
      ].filter(Boolean),
    });
    if (escolha === "descartar") { editor.sujo = false; return true; }
    if (escolha === "salvar") return editor.salvar({ navegar: false });
    return false;
  })().finally(() => { perguntaSaida = null; });
  return perguntaSaida;
}

const PARTES = "receita_fermentaveis(*), receita_lupulos(*), receita_leveduras(*), receita_outros(*), receita_mostura_passos(*), receita_fermentacao_passos(*)";

// =====================================================================================================
// Lista
// =====================================================================================================
export async function telaReceitas(conteudo) {
  editor.sujo = false;
  editor.salvar = null;
  const filtro = { quais: "minhas", texto: "" };
  const corpo = el("div", { class: "tabela-rolagem" }, carregando("Carregando as receitas…"));
  // Topo da página principal (25/11/2026, pedido do responsável): logo "Gália" grande, centrada, sobre o fundo do tema,
  // no lugar da barra escura (que some nesta tela no celular; o ≡ do menu fica no canto). Duas versões da logo: letras
  // verdes nos temas claros, creme nos escuros (o CSS mostra uma pelo data-modo).
  const logo = (versao) => el("img", { class: `logo-${versao}`, src: `icones/logo-galia${versao === "escuro" ? "-escuro" : ""}.png`, alt: "Gália", width: 538, height: 300, decoding: "async", loading: "lazy" });
  preencher(conteudo,
    el("header", { class: "inicio-topo" },
      el("button", { type: "button", class: "abrir-menu inicio-menu", "aria-label": "Abrir menu", "aria-controls": "menu-lateral", "aria-expanded": "false", on: { click: abrirMenu } }, icone("menu")),
      el("a", { href: "#/receitas", class: "inicio-logo" }, logo("claro"), logo("escuro"))),
    el("div", { class: "titulo-linha" },
      el("h2", { text: "Receitas" }),
      el("div", { class: "receitas-acoes" },
        // Importar BeerXML (28/11/2026): receitas do BeerSmith, Brewfather, Brewer's Friend, Brewtarget...
        el("button", { type: "button", class: "secundario importar-receita", text: "Importar", title: "Importar receitas de um arquivo BeerXML (.xml)",
          on: { click: () => arquivoImportar.click() } }),
        el("a", { href: "#/receita/nova", class: "botao", text: "Nova receita" }))),
    el("div", { class: "barra" },
      el("div", { class: "segmentos", role: "group", "aria-label": "Quais receitas" },
        [["minhas", "Minhas"], ["publicas", "Públicas"]].map(([v, t]) => el("button", {
          type: "button", class: v === filtro.quais ? "ativo" : "", text: t, dataset: { v },
          on: { click: (e) => { filtro.quais = v; for (const b of e.target.parentNode.children) b.classList.toggle("ativo", b.dataset.v === v); desenhar(); } },
        }))),
      el("input", { type: "search", placeholder: "Buscar por nome ou estilo", "aria-label": "Buscar", on: { input: (e) => { filtro.texto = e.target.value; desenhar(); } } })),
    corpo);

  const arquivoImportar = el("input", { type: "file", accept: ".xml,text/xml,application/xml", hidden: true, "aria-label": "Arquivo BeerXML",
    on: { change: (e) => { const f = e.target.files?.[0]; e.target.value = ""; importarArquivo(f, receitas ?? [], () => telaReceitas(conteudo)); } } });
  conteudo.append(arquivoImportar);
  let receitas = null;
  const { data, error } = await sb.from("receitas")
    .select("id, nome, tipo, dono, publica, lote_numero, data_brassagem, og_calc, fg_calc, abv_calc_pct, ibu_calc, cor_srm_calc, atualizado_em, estilo:estilos(nome, codigo)")
    .order("lote_numero", { ascending: false, nullsFirst: false }).order("atualizado_em", { ascending: false }).range(0, 1999);
  if (error) { preencher(corpo, el("p", { class: "erro-form", text: mensagemErro(error) })); return; }
  receitas = data;

  function desenhar() {
    const t = filtro.texto.trim().toLowerCase();
    // "Públicas" (28/11/2026, pedido do responsável; era "Públicas de outros"): todas as públicas, as minhas também.
    const minha = (r) => r.dono === sessao.usuario.id;
    const lista = receitas.filter((r) => (filtro.quais === "minhas" ? minha(r) : r.publica === true))
      .filter((r) => !t || `${r.lote_numero ?? ""} ${r.nome} ${r.estilo?.nome ?? ""} ${r.estilo?.codigo ?? ""}`.toLowerCase().includes(t));
    if (!lista.length) {
      preencher(corpo, el("p", { class: "nota", text: filtro.quais === "minhas" ? (t ? "Nada encontrado." : "Nenhuma receita ainda. Use “Nova receita”.") : t ? "Nada encontrado." : "Nenhuma receita pública." }));
      return;
    }
    const abrir = (r) => { location.hash = `#/receita/${r.id}`; };
    // Selo ao lado do nome: em "Minhas", "pública"; em "Públicas", "minha" (as dos outros ficam sem selo).
    const selo = (r) => (filtro.quais === "minhas" ? (r.publica ? el("span", { class: "selo", text: "pública" }) : null)
      : minha(r) ? el("span", { class: "selo", text: "minha" }) : null);
    const estiloTxt = (r) => (r.estilo ? `${r.estilo.codigo ? r.estilo.codigo + " " : ""}${r.estilo.nome}` : "");

    // Celular: cartões (copo na cor da cerveja, nº e nome, estilo e data, números principais). Computador: tabela.
    if (celular.matches) {
      preencher(corpo, el("ol", { class: "lista-receitas" }, lista.map((r) => {
        const vidro = copo();
        vidro.cerveja.setAttribute("fill", corHexDeSrm(r.cor_srm_calc ?? 0));
        const numeros = [
          r.og_calc != null ? `OG ${numeroBR(r.og_calc, 3)}` : null,
          r.abv_calc_pct != null ? `${numeroBR(r.abv_calc_pct, 1)}%` : null,
          r.ibu_calc != null ? `${numeroBR(r.ibu_calc, 0)} IBU` : null,
          r.cor_srm_calc != null ? `${numeroBR(O.corParaTela(r.cor_srm_calc), 0)} ${O.unidadeCor()}` : null,
        ].filter(Boolean).join(" · ");
        return el("li", {
          class: "receita-cartao", tabindex: 0, role: "link", "aria-label": `${r.lote_numero ? "Nº " + r.lote_numero + ", " : ""}${r.nome}`,
          on: { click: () => abrir(r), keydown: (e) => { if (e.key === "Enter") abrir(r); } },
        },
        el("span", { class: "rc-copo" }, vidro),
        el("div", { class: "rc-corpo" },
          el("div", { class: "rc-topo" },
            r.lote_numero ? el("span", { class: "rc-num", text: `#${r.lote_numero}` }) : null,
            el("strong", { class: "rc-nome", text: r.nome }),
            selo(r)),
          el("div", { class: "rc-sub", text: [estiloTxt(r), dataDoDia(r.data_brassagem)].filter(Boolean).join(" · ") }),
          numeros ? el("div", { class: "rc-numeros", text: numeros }) : null));
      })));
      return;
    }
    preencher(corpo, el("table", { class: "tabela" },
      el("thead", {}, el("tr", {}, ["", "Nº", "Nome", "Estilo", "Brassagem", "OG", "FG", "ABV", "IBU", `Cor (${O.unidadeCor()})`].map((h, i) => el("th", { class: i === 1 || (i >= 5 && i <= 9) ? "num" : "", text: h })))),
      el("tbody", {}, lista.map((r) => el("tr", {
        class: "clicavel", tabindex: 0,
        on: { click: () => abrir(r), keydown: (e) => { if (e.key === "Enter") abrir(r); } },
      },
      el("td", {}, amostraCor(r.cor_srm_calc ?? 0)),
      el("td", { class: "num", text: r.lote_numero ?? "" }),
      el("td", {}, el("strong", { text: r.nome }), selo(r)),
      el("td", { text: estiloTxt(r) }),
      el("td", { text: dataDoDia(r.data_brassagem) }),
      el("td", { class: "num", text: numeroBR(r.og_calc, 3) }),
      el("td", { class: "num", text: numeroBR(r.fg_calc, 3) }),
      el("td", { class: "num", text: r.abv_calc_pct == null ? "" : `${numeroBR(r.abv_calc_pct, 1)}%` }),
      el("td", { class: "num", text: numeroBR(r.ibu_calc, 0) }),
      el("td", { class: "num", text: r.cor_srm_calc == null ? "" : numeroBR(O.corParaTela(r.cor_srm_calc), 1) }))))));
  }
  // Troca tabela ↔ cartões quando a tela muda de largura (girar o celular, janela do computador).
  const celular = window.matchMedia("(max-width: 640px)");
  const aoMudarTela = () => { if (corpo.isConnected) desenhar(); else celular.removeEventListener("change", aoMudarTela); };
  celular.addEventListener("change", aoMudarTela);
  desenhar();
}

// =====================================================================================================
// Editor
// =====================================================================================================
const PADRAO = () => ({
  id: null, nome: "", tipo: "ALL_GRAIN", autor: sessao.perfil?.nome || "", estilo_id: null, equipamento_id: null,
  volume_lote_l: 20, eficiencia_pct: 72, fervura_min: 60, evaporacao_l_h: 3, perda_panela_l: 1, absorcao_grao_l_kg: 1,
  relacao_agua_grao_l_kg: 3, perda_tina_l: 0, temp_grao_c: 20, publica: false, notas: "",
  lote_numero: null, data_brassagem: null, og_medida: null, fg_medida: null, volume_final_l: null, co2_alvo_vol: null, priming_acucar: null,
  agua_origem: null, agua_alvo: null, agua_diluicao_pct: null, agua_mostura_l: null, agua_lavagem_l: null, sais: [], acidos: [],
  fermentaveis: [], lupulos: [], leveduras: [], outros: [], extras: {},
  mostura: [{ nome: "Rampa 1", tipo: "TEMPERATURA", temperatura_c: 66, tempo_min: 60 }],
  fermentacao: [{ nome: "Primária", temperatura_c: 19, dias: 14 }],
});

/**
 * Fermentáveis do maior para o menor em quantidade (27/11/2026, pedido do responsável). Ordem estável: empate e
 * itens sem quantidade (novo, ainda sem kg) mantêm a ordem entre si; sem quantidade vai para o fim. Devolve true se mudou.
 */
function ordenarFermentaveis(lista) {
  const kg = (f) => (Number(f.quantidade_kg) > 0 ? Number(f.quantidade_kg) : -1);
  const antes = [...lista];
  lista.sort((a, b) => kg(b) - kg(a));
  return lista.some((f, i) => f !== antes[i]);
}

const PARAMETROS_EQUIPAMENTO = ["volume_lote_l", "eficiencia_pct", "evaporacao_l_h", "perda_panela_l", "perda_tina_l", "absorcao_grao_l_kg", "relacao_agua_grao_l_kg"];

async function carregarReceita(id) {
  const { data, error } = await sb.from("receitas").select(`*, ${PARTES}`).eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const ord = (a) => (a ?? []).sort((x, y) => x.ordem - y.ordem);
  const r = { ...data };
  r.fermentaveis = ord(data.receita_fermentaveis);
  r.lupulos = ord(data.receita_lupulos);
  r.leveduras = ord(data.receita_leveduras);
  r.outros = ord(data.receita_outros);
  r.mostura = ord(data.receita_mostura_passos);
  r.fermentacao = ord(data.receita_fermentacao_passos);
  r.sais = Array.isArray(data.sais) ? data.sais : [];
  r.acidos = Array.isArray(data.acidos) ? data.acidos : [];
  // Receita antiga: sais na água total, sem etapa → um sal na mostura e outro na lavagem (mesmos gramas de antes).
  if (r.sais.some((x) => !x.etapa)) {
    const v = calcularReceita({ ...r, sais: [] }).volumes;
    r.sais = separarSaisAntigos(r.sais, { aguaMostura: v.agua_mostura_l, aguaTotal: v.agua_total_l });
  }
  for (const k of ["receita_fermentaveis", "receita_lupulos", "receita_leveduras", "receita_outros", "receita_mostura_passos", "receita_fermentacao_passos"]) delete r[k];
  return r;
}

/** Rotas: #/receita/<id>, #/receita/nova (em branco) e #/receita/nova/<id da receita de origem>. */
export async function telaEditor(conteudo, id, origemId) {
  editor.sujo = false;
  editor.salvar = null;
  preencher(conteudo, carregando(id && id !== "nova" ? "Abrindo a receita…" : "Preparando a receita…"));
  if (id === "importar") return telaImportada(conteudo);
  const nova = !id || id === "nova";
  const buscar = nova ? origemId : id;
  const [cat, rec] = await Promise.all([
    Promise.all(TABELAS_EDITOR.map((t) => catalogoDoEditor(t)))
      .then(([estilos, equipamentos, fermentaveis, lupulos, leveduras, outros, aguas]) => ({ estilos, equipamentos, fermentaveis, lupulos, leveduras, outros, aguas })),
    buscar ? carregarReceita(buscar) : Promise.resolve(null),
  ]);
  if (buscar && !rec) {
    preencher(conteudo, el("p", { class: "erro-form", text: "Receita não encontrada (ou sem acesso)." }), el("a", { href: "#/receitas", text: "Voltar às receitas" }));
    return;
  }
  let r;
  if (nova && rec) {
    r = copiaDe(rec, cat);
    editor.sujo = true;
  } else {
    r = rec ?? PADRAO();
    if (!rec && cat.equipamentos.length === 1) aplicarEquipamento(r, cat.equipamentos[0]);
  }
  const leitura = !nova && rec.dono !== sessao.usuario.id;
  ordenarFermentaveis(r.fermentaveis);
  // Tentativas: histórico para desfazer/refazer. Vive enquanto a receita está aberta
  // (inclusive depois de salvar uma receita que já existia); não vai para o banco.
  const t = { passado: [], futuro: [], base: structuredClone(r), timer: null, atalhos: null };
  montarEditor(conteudo, r, cat, leitura, t, { origem: nova ? rec : null });
  if (!leitura) instalarAtalhos(t);
}

// =====================================================================================================
// Importar BeerXML (28/11/2026): uma receita abre no editor para conferir e salvar; várias, numa janela de escolha.
// =====================================================================================================
let importacao = null;            // { receita, arquivo }: a receita que o editor (#/receita/importar) abre

/** Receita do arquivo no formato do editor: o padrão + o que veio no arquivo, com o estilo do catálogo. */
function receitaImportada(imp, estilos) {
  const { estilo_arquivo: estilo, ...resto } = structuredClone(imp);
  const r = { ...PADRAO(), ...Object.fromEntries(Object.entries(resto).filter(([, v]) => v != null)) };
  r.estilo_id = acharEstilo(estilos, estilo)?.id ?? null;
  ordenarFermentaveis(r.fermentaveis);
  return r;
}

async function importarArquivo(arquivo, existentes, recarregar) {
  if (!arquivo) return;
  if (/\.bsmx$/i.test(arquivo.name)) {
    avisar("Este é o arquivo próprio do BeerSmith (.bsmx). No BeerSmith, exporte a receita em BeerXML (.xml) e importe esse arquivo.", "erro");
    return;
  }
  let lido = { receitas: [] };
  try { lido = lerBeerXML(decodificar(new Uint8Array(await arquivo.arrayBuffer()))); } catch { /* arquivo ilegível = sem receitas */ }
  if (!lido.receitas.length) {
    avisar("Não achei receitas neste arquivo. Use um arquivo BeerXML (.xml) exportado do BeerSmith, Brewfather, Brewer's Friend ou Brewtarget.", "erro");
    return;
  }
  if (lido.receitas.length === 1) {
    importacao = { receita: lido.receitas[0], arquivo: arquivo.name };
    location.hash = "#/receita/importar";
    return;
  }
  escolherImportacao(lido.receitas, arquivo.name, existentes, recarregar);
}

/** Janela com as receitas do arquivo: marca quais entram (as que já tenho com o mesmo nome vêm desmarcadas). */
function escolherImportacao(lista, nomeArquivo, existentes, recarregar) {
  const minhas = new Set(existentes.filter((x) => x.dono === sessao.usuario.id).map((x) => normalizar(x.nome)));
  const marcadas = lista.map((r) => !minhas.has(normalizar(r.nome)));
  const botao = el("button", { type: "button", class: "item-pronto" });
  const contar = () => { const n = marcadas.filter(Boolean).length; botao.textContent = `Importar ${n}`; botao.disabled = n === 0; };
  const msg = el("p", { class: "erro-form", role: "alert" });
  let gravando = false;
  const itens = lista.map((r, i) => {
    const a = r.extras?.arquivo ?? {};
    const sub = [r.estilo_arquivo?.nome, a.og ? `OG ${numeroBR(a.og, 3)}` : null, `${numeroBR(r.volume_lote_l, 1)} L`].filter(Boolean).join(" · ");
    return el("li", {},
      el("label", { class: "importar-item" },
        el("input", { type: "checkbox", checked: marcadas[i], on: { change: (e) => { marcadas[i] = e.target.checked; contar(); } } }),
        el("span", { class: "importar-texto" },
          el("strong", { text: r.nome }),
          el("span", { class: "ing-sub", text: minhas.has(normalizar(r.nome)) ? `${sub} · já existe uma com este nome` : sub }))));
  });
  const d = el("dialog", { class: "item-janela importar-janela", "aria-label": "Importar receitas" },
    el("div", { class: "item-topo" },
      el("div", { class: "item-titulo" }, el("strong", { class: "item-nome", text: "Importar receitas" }),
        el("span", { class: "importar-arquivo", text: `${nomeArquivo} · ${lista.length} receitas` })),
      el("button", { type: "button", class: "item-fechar", "aria-label": "Fechar", title: "Fechar", text: "×", on: { click: () => { if (!gravando) d.close(); } } })),
    el("div", { class: "item-corpo" }, el("ul", { class: "importar-lista" }, itens), msg),
    el("div", { class: "item-acoes" },
      el("button", { type: "button", class: "secundario", text: "Cancelar", on: { click: () => { if (!gravando) d.close(); } } }), botao));
  botao.addEventListener("click", async () => {
    gravando = true;
    botao.disabled = true;
    msg.textContent = "";
    const estilos = await catalogoDoEditor("estilos").catch(() => []);
    const escolhidas = lista.filter((_, i) => marcadas[i]);
    const falhas = [];
    let feitas = 0;
    for (const imp of escolhidas) {
      botao.textContent = `Importando ${feitas + falhas.length + 1} de ${escolhidas.length}…`;
      const r = receitaImportada(imp, estilos);
      const problemas = validar(r).map((x) => x.texto);
      const { error } = problemas.length ? { error: problemas.join(" ") } : await sb.rpc("salvar_receita", { p: montarPayload(r, calcularReceita(r)) });
      if (error) falhas.push(`${r.nome}: ${typeof error === "string" ? error : mensagemErro(error)}`);
      else feitas++;
    }
    gravando = false;
    if (falhas.length) {
      msg.textContent = `${feitas} importada(s). Não entraram: ${falhas.join(" | ")}`;
      botao.textContent = "Fechar";
      botao.disabled = false;
      botao.onclick = () => d.close();
      return;
    }
    avisar(feitas === 1 ? "1 receita importada." : `${feitas} receitas importadas.`);
    d.close();
  });
  d.addEventListener("cancel", (e) => { if (gravando) e.preventDefault(); });
  d.addEventListener("close", () => { d.remove(); recarregar(); });
  contar();
  document.body.append(d);
  d.showModal();
}

/** #/receita/importar: a receita lida do arquivo, como receita nova ainda não salva. */
async function telaImportada(conteudo) {
  if (!importacao) { location.hash = "#/receitas"; return; }
  const cat = await Promise.all(TABELAS_EDITOR.map((t) => catalogoDoEditor(t)))
    .then(([estilos, equipamentos, fermentaveis, lupulos, leveduras, outros, aguas]) => ({ estilos, equipamentos, fermentaveis, lupulos, leveduras, outros, aguas }));
  const imp = importacao;
  importacao = null;              // voltar a esta rota depois de salvar não importa de novo
  const r = receitaImportada(imp.receita, cat.estilos);
  const t = { passado: [], futuro: [], base: structuredClone(r), timer: null, atalhos: null };
  editor.sujo = true;
  montarEditor(conteudo, r, cat, false, t, { importada: imp });
  instalarAtalhos(t);
}

/**
 * Receita nova a partir de outra (cada receita é um lote; a anterior não muda). Copia ingredientes, parâmetros,
 * mostura, fermentação e estilo; dados do lote, notas e "pública" ficam em branco; número = automático ao salvar.
 * Ligação com cadastro/equipamento que eu não enxergo (receita pública de outro) cai, mas os dados copiados vão.
 */
function copiaDe(o, cat) {
  const visivel = (lista, id) => (id && lista.some((x) => x.id === id) ? id : null);
  const sem = (x) => { const c = { ...x }; delete c.id; delete c.receita_id; delete c.criado_em; return c; };
  return {
    ...PADRAO(),
    ...Object.fromEntries(["nome", "tipo", ...PARAMETROS_EQUIPAMENTO, "fervura_min", "temp_grao_c"].map((k) => [k, o[k]])),
    estilo_id: visivel(cat.estilos, o.estilo_id),
    equipamento_id: visivel(cat.equipamentos, o.equipamento_id),
    fermentaveis: o.fermentaveis.map((x) => ({ ...sem(x), fermentavel_id: visivel(cat.fermentaveis, x.fermentavel_id) })),
    lupulos: o.lupulos.map((x) => ({ ...sem(x), lupulo_id: visivel(cat.lupulos, x.lupulo_id) })),
    leveduras: o.leveduras.map((x) => ({ ...sem(x), levedura_id: visivel(cat.leveduras, x.levedura_id) })),
    outros: o.outros.map((x) => ({ ...sem(x), outro_id: visivel(cat.outros, x.outro_id) })),
    mostura: o.mostura.map(sem),
    agua_origem: o.agua_origem ?? null, agua_alvo: o.agua_alvo ?? null, agua_diluicao_pct: o.agua_diluicao_pct ?? null,
    agua_mostura_l: o.agua_mostura_l ?? null, agua_lavagem_l: o.agua_lavagem_l ?? null,
    sais: (o.sais ?? []).map((x) => ({ ...x })),
    acidos: (o.acidos ?? []).map((x) => ({ ...x })),
    fermentacao: o.fermentacao.map(sem),
    // Inoculação: a escolha (taxa, starter...) vai junto; a data de fabricação é do pacote deste lote, não.
    extras: o.extras?.inoculacao ? { inoculacao: Object.fromEntries(Object.entries(o.extras.inoculacao).filter(([k]) => k !== "fabricacao")) } : {},
  };
}

/** Ctrl+Z desfaz, Ctrl+Shift+Z (ou Ctrl+Y) refaz — em qualquer campo do editor (o histórico cobre todos). */
let atalhoAtual = null;
function instalarAtalhos(t) {
  if (atalhoAtual) document.removeEventListener("keydown", atalhoAtual);
  atalhoAtual = (e) => {
    if (!t.atalhos || !document.contains(t.atalhos.marcador)) {      // saiu do editor
      document.removeEventListener("keydown", atalhoAtual);
      atalhoAtual = null;
      return;
    }
    if (!(e.ctrlKey || e.metaKey) || e.altKey || document.querySelector("dialog[open]")) return;
    const k = e.key.toLowerCase();
    if (k === "z" && !e.shiftKey) { e.preventDefault(); t.atalhos.desfazer(); }
    else if ((k === "z" && e.shiftKey) || k === "y") { e.preventDefault(); t.atalhos.refazer(); }
  };
  document.addEventListener("keydown", atalhoAtual);
}

function aplicarEquipamento(r, eq) {
  r.equipamento_id = eq.id;
  for (const k of PARAMETROS_EQUIPAMENTO) if (eq[k] !== null && eq[k] !== undefined) r[k] = Number(eq[k]);
}

function montarEditor(conteudo, r, cat, leitura, t, { resAnterior = null, origem = null, importada = null } = {}) {
  const calculados = new Map();      // item → função que escreve os valores calculados da linha (% do grist, IBU...)
  let janelaItem = null;             // janela de detalhes aberta: { chave, item, aoCalcular }
  const totais = [];                 // funções que escrevem o total no cabeçalho de cada seção
  const estiloAtual = () => cat.estilos.find((e) => e.id === r.estilo_id);
  // Layout Clean (perfil → Aparência; docs/PLANO-CLEAN.md): malte e lúpulo viram ficha de uma linha.
  const ficha = document.documentElement.dataset.layout === "clean";
  /** Título de seção com ícone. No Clean, o ícone mínimo da seção (`<nome>_min`, 25/11/2026) no lugar do círculo. */
  const tituloSecao = (nomeIcone, titulo, ...resto) => el("h3", { class: "titulo-secao" },
    ficha ? el("span", { class: "titulo-icone-min" }, icone(`${nomeIcone}_min`)) : el("span", { class: "titulo-icone" }, icone(nomeIcone)),
    titulo, ...resto);

  // ---------- tentativas: desfazer/refazer (Ctrl+Z / Ctrl+Shift+Z; ↶ na barra do app do celular) ----------
  const HISTORICO_MAX = 50;
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  /** Fecha o passo atual do histórico (se a receita mudou desde o último). */
  function registrar() {
    clearTimeout(t.timer);
    t.timer = null;
    // A quantidade mudou na linha (±, roleta): o malte vai para o lugar dele quando o passo fecha, no mesmo passo do
    // desfazer. A base também fica na ordem (todo estado aparece ordenado), para não sobrar um passo "só de ordem".
    if (!leitura) { ordenarFermentaveis(t.base.fermentaveis); reordenar.fermentaveis?.(); }
    if (!leitura && !igual(r, t.base)) {
      t.passado.push(t.base);
      if (t.passado.length > HISTORICO_MAX) t.passado.shift();
      t.futuro = [];
      t.base = structuredClone(r);
    }
    atualizarFerramentas();
  }
  /** Digitação: vira um passo quando a pessoa para (0,8 s) ou muda de campo. Roleta aberta = um passo só, ao fechar. */
  const registrarQuandoLivre = () => { if (roletaAberta()) t.timer = setTimeout(registrarQuandoLivre, 300); else registrar(); };
  function agendarRegistro() {
    clearTimeout(t.timer);
    t.timer = setTimeout(registrarQuandoLivre, 800);
    bDesfazerApp.disabled = false;
  }
  /** Ação inteira (adicionar, remover, mover, ajuste automático) = um passo próprio. */
  function acao(fn) { registrar(); fn(); registrar(); }
  function irPara(estado) {
    for (const d of document.querySelectorAll("dialog.parametros-janela, dialog.lote-janela, dialog.pitch-janela")) d.close();   // mostrariam os números de antes
    const antes = calcularReceita(r);
    Object.assign(r, structuredClone(estado));
    ordenarFermentaveis(r.fermentaveis);
    t.base = structuredClone(r);
    editor.sujo = true;
    const y = window.scrollY;
    montarEditor(conteudo, r, cat, leitura, t, { resAnterior: antes, origem });
    window.scrollTo(0, y);
  }
  function desfazer() {
    registrar();
    if (!t.passado.length) return;
    t.futuro.push(structuredClone(r));
    irPara(t.passado.pop());
  }
  function refazer() {
    registrar();
    if (!t.futuro.length) return;
    t.passado.push(structuredClone(r));
    irPara(t.futuro.pop());
  }
  const bDesfazerApp = el("button", { type: "button", class: "icone app-desfazer", title: "Desfazer", "aria-label": "Desfazer", on: { click: desfazer } }, icone("desfazer"));
  // Os botões Desfazer/Refazer e a referência fixada saíram da barra de números (26/11/2026, pedido do responsável).
  function atualizarFerramentas() {
    bDesfazerApp.disabled = !t.passado.length && !t.timer;
  }

  const ajustarOG = () => abrirAlvoOG({
    r, estilo: estiloAtual(),
    aoAplicar: (qs) => acao(() => { r.fermentaveis.forEach((f, i) => { f.quantidade_kg = qs[i]; }); secoes.fermentaveis(); mudou("ajuste-og"); avisar("Fermentáveis ajustados. Ctrl+Z desfaz."); }),
  });
  const ajustarIBU = () => abrirAlvoIBU({
    r, estilo: estiloAtual(),
    aoAplicar: (a) => acao(() => { r.lupulos[a.indice].quantidade_g = a.gramas; secoes.lupulos(); mudou("ajuste-ibu"); avisar("Lúpulo ajustado. Ctrl+Z desfaz."); }),
  });
  // Clean no celular: números num cartão no topo; ao rolar, linha fina no rodapé (vital.js, "noTopo").
  const vital = criarBarraVital({ aoAjustar: leitura ? {} : { og: ajustarOG, ibu: ajustarIBU },
    noTopo: ficha && window.matchMedia("(max-width: 640px)").matches });
  const grist = barraGrist();
  const tempo = linhaFervura({
    aoTocar: (i) => {          // leva à linha do lúpulo e a destaca (sem abrir o teclado)
      const li = document.querySelectorAll('[data-secao="lupulos"] li.ing')[i];
      if (!li) return;
      li.scrollIntoView({ block: "center" });
      li.classList.remove("destaque");
      void li.offsetWidth;
      li.classList.add("destaque");
    },
  });
  t.atalhos = { desfazer, refazer, marcador: vital.elemento };
  const painel = el("aside", { class: "painel-lote" });
  const metaTopo = el("button", {
    type: "button", class: "topo-meta", "aria-haspopup": "dialog", title: "Nº, data, medidas e priming",
    on: { click: () => abrirLote() },
  });
  const secoes = {};
  const reordenar = {};           // seções de ordem automática (fermentáveis): põe na ordem quando a mudança termina
  const des = leitura;
  let montado = false;            // antes de montar, os cálculos não contam como "mudança" (sem diferença na barra)

  /** campo = o campo que mudou (os botões ± não ficam com o foco); sem ele, a barra vital usa o campo em foco. */
  const mudou = (campo) => {
    if (!leitura) { editor.sujo = true; agendarRegistro(); marcarPendente(); }
    atualizarResultados(campo);
  };

  // ---------- resultados: barra vital + painel "Lote e água" ----------
  const blocoPainel = (titulo, aberto) => el("details", { class: "cartao bloco-painel", open: aberto }, el("summary", { text: titulo }));
  const celular = window.matchMedia("(max-width: 640px)").matches;
  const pMedido = blocoPainel("Medido no lote", true);
  const pPriming = blocoPainel("Priming", true);
  const pNumeros = blocoPainel("Mais números", !celular);
  const pVolumes = blocoPainel("Volumes", !celular);
  const pAgua = blocoPainel("Água", !celular);
  const pNotas = el("div", { class: "notas-painel" });
  preencher(painel, pMedido, pPriming, pNumeros, pVolumes, pAgua, pNotas);
  const corpoBloco = (bloco, ...linhas) => { while (bloco.children.length > 1) bloco.lastChild.remove(); bloco.append(...linhas.filter(Boolean)); };
  const linha = (rot, valor, ajuda) => el("div", { class: "metrica" }, el("span", { class: "rot" }, rot, info(ajuda)), el("span", { class: "val", text: valor }));

  const aoRecalcular = [];   // partes do editor que mostram resultado fora do painel (ex.: perfil da água)
  function atualizarResultados(campo) {
    const res = calcularReceita(r);
    sincronizarRelacao(res.volumes);
    for (const f of aoRecalcular) f(res);
    res.fermentaveis.forEach((x, i) => calculados.get(r.fermentaveis[i])?.(x));
    res.lupulos.forEach((x, i) => calculados.get(r.lupulos[i])?.(x));
    if (janelaItem) {
      const x = res[janelaItem.chave]?.[r[janelaItem.chave].indexOf(janelaItem.item)];
      if (x) janelaItem.aoCalcular(x);
    }
    for (const t of totais) t(res);
    const estilo = estiloAtual();
    vital.atualizar(res, estilo, { mudanca: montado && !leitura, campo: campo ?? document.activeElement });
    grist.atualizar(res, r.fermentaveis);
    tempo.atualizar(res, r.lupulos, r.fervura_min);
    const v = res.volumes;
    corpoBloco(pNumeros,
      linha("OG em °Plato", `${numeroBR(platoDeSg(res.og), 1)} °P`),
      linha("FG em °Plato", `${numeroBR(platoDeSg(res.fg), 1)} °P`),
      linha("Gravidade pré-fervura", numeroBR(res.sg_pre_fervura, 3)));
    const medidas = linhasMedido(res, linha);
    pMedido.hidden = !medidas.length;
    corpoBloco(pMedido, ...medidas);
    const priming = painelPriming(res, linha).slice(1);      // sem o título: o bloco já tem
    pPriming.hidden = !priming.length;
    corpoBloco(pPriming, ...priming);
    corpoBloco(pVolumes,
      linha("Pré-fervura", `${numeroBR(v.pre_fervura_l, 1)} L`, O.AJUDA_VOLUME.pre_fervura_l),
      linha("Pós-fervura", `${numeroBR(v.pos_fervura_l, 1)} L`, O.AJUDA_VOLUME.pos_fervura_l),
      linha("No fermentador", `${numeroBR(v.lote_l, 1)} L`, O.AJUDA_VOLUME.volume_lote_l),
      linha("Grãos na mostura", `${numeroBR(v.graos_kg, 2)} kg`));
    corpoBloco(pAgua,
      linha("Água total", `${numeroBR(v.agua_total_l, 1)} L`, O.AJUDA_VOLUME.agua_total_l),
      linha("Água da mostura", `${numeroBR(v.agua_mostura_l, 1)} L`, O.AJUDA_VOLUME.agua_mostura_l),
      v.temperatura_agua_mostura_c != null ? linha("Temperatura da água da mostura", `${numeroBR(v.temperatura_agua_mostura_c, 1)} °C`, O.AJUDA_VOLUME.temperatura_agua_mostura_c) : null,
      linha("Água de lavagem", `${numeroBR(v.agua_lavagem_l, 1)} L`, O.AJUDA_VOLUME.agua_lavagem_l),
      Math.abs(v.agua_diferenca_l) >= 0.05 ? linha("Água necessária", `${numeroBR(v.agua_necessaria_l, 1)} L`, O.AJUDA_VOLUME.agua_necessaria_l) : null);
    preencher(pNotas,
      estilo ? el("p", { class: "nota", text: `Comparando com ${estilo.codigo ? estilo.codigo + " " : ""}${estilo.nome}.` }) : el("p", { class: "nota", text: "Escolha um estilo no topo para ver as faixas." }),
      el("p", { class: "nota", text: `IBU pelo Tinseth. Whirlpool conta menos quanto mais frio (sem temperatura = ${TEMPERATURA_WHIRLPOOL_PADRAO_C} °C); dry hop não conta.` }));
    janelaParam?.aoCalcular(res);
    janelaLote?.aoCalcular(res);
    atualizarLote(res);
    const nomeTxt = String(r.nome ?? "").trim();
    tituloApp.textContent = nomeTxt || (r.id ? "Sem nome" : "Receita nova");
    nomeApp.classList.toggle("sem-nome", !nomeTxt);
    copoApp.cerveja.setAttribute("fill", corHexDeSrm(res.cor_srm ?? 0));
    if (ficha) nomeApp.setAttribute("aria-label", `${nomeTxt || "Receita sem nome"}. Nome, tipo, autor e pública`);
    // Clean: "Lote nº 104 · 29/11/2026" acima do nome, sempre com a data da brassagem ao lado ("sem data" se vazia).
    const nLote = r.lote_numero != null && r.lote_numero !== "" ? `Lote nº ${r.lote_numero}` : r.id ? "Lote sem nº" : "Lote novo";
    const dataLote = r.data_brassagem ? dataDoDia(r.data_brassagem) : "sem data";
    metaTopo.setAttribute("aria-label", `${nLote}, brassagem ${dataLote}. Dados do lote`);
    preencher(metaTopo, el("span", { class: "meta-lote", text: nLote }), el("span", { class: "meta-sep", "aria-hidden": "true", text: "·" }),
      el("span", { class: "meta-data", text: dataLote }));
    return res;
  }

  /** Arrastar pela alça ⠿ (mouse e toque): a linha (li ou tr) segue o ponteiro; ao soltar, vai para a posição. */
  function arrastarPelaAlca(e, i, mover, linhas) {
    if (e.button !== 0) return;
    const alca = e.currentTarget;
    const li = alca.closest("li, tr");
    const centros = linhas.map((l) => { const b = l.getBoundingClientRect(); return b.top + b.height / 2; });
    const y0 = e.clientY;
    let destino = i;
    let moveu = false;
    alca.setPointerCapture?.(e.pointerId);
    const aoMover = (ev) => {
      const dy = ev.clientY - y0;
      if (!moveu && Math.abs(dy) < 4) return;
      moveu = true;
      li.classList.add("arrastando");
      li.style.transform = `translateY(${dy}px)`;
      destino = centros.filter((c, k) => k !== i && c < centros[i] + dy).length;
    };
    const fim = (ev) => {
      alca.removeEventListener("pointermove", aoMover);
      alca.removeEventListener("pointerup", fim);
      alca.removeEventListener("pointercancel", fim);
      li.classList.remove("arrastando");
      li.style.transform = "";
      // Solta a captura e só redesenha no próximo quadro: remover a alça ainda capturada deixa o Chrome sem
      // gerar o "click" do toque seguinte.
      if (alca.hasPointerCapture?.(ev.pointerId)) alca.releasePointerCapture(ev.pointerId);
      if (moveu && destino !== i) requestAnimationFrame(() => mover(destino, false));
    };
    alca.addEventListener("pointermove", aoMover);
    alca.addEventListener("pointerup", fim);
    alca.addEventListener("pointercancel", fim);
  }

  // ---------- seção genérica de lista ----------
  // `linhaUnica` (24/11/2026, pedido do responsável, mostura e fermentação): o passo inteiro numa linha, com a alça ⠿ à ESQUERDA
  // (como nos maltes e lúpulos) e o × no fim; no celular a unidade (`u`) vai depois do número, sem rótulo em cima.
  // No layout Clean vale a ficha (`resumo`).
  function secaoLista(chave, titulo, { colunas, adicionar, vazio, iconeSecao, resumo, linhaUnica = false }) {
    if (ficha && resumo) return secaoListaFicha(chave, titulo, { colunas, adicionar, vazio, resumo, iconeSecao });
    const corpo = el("tbody");
    const alcaNaFrente = linhaUnica && !leitura;
    const sec = el("section", { class: "cartao", dataset: { secao: chave } },
      el("div", { class: "titulo-linha" }, tituloSecao(iconeSecao, titulo), leitura ? null : adicionar()),
      el("div", { class: "tabela-rolagem" },
        el("table", { class: `tabela editavel${linhaUnica ? " passos-linha" : ""}` },
          el("thead", {}, el("tr", {}, alcaNaFrente ? el("th", { class: "alca-linha" }) : null,
            colunas.map((c) => el("th", { class: c.num ? "num" : "", text: c.r })), leitura ? null : el("th"))),
          corpo)));
    const desenhar = () => {
      limpar(corpo);
      if (!r[chave].length) corpo.append(el("tr", {}, el("td", { colspan: colunas.length + 1 + (alcaNaFrente ? 1 : 0), class: "nota", text: vazio })));
      r[chave].forEach((item, i) => {
        // Alça ⠿ (24/11/2026, pedido do responsável: no lugar do ↑), a mesma dos maltes e lúpulos: arrastar ou ↑/↓.
        const alca = leitura ? null : el("button", {
          type: "button", class: "icone ing-alca", text: "⠿", title: "Arraste para mudar a ordem (ou use as setas ↑ ↓)",
          "aria-label": `Mover ${rotuloItem(item, i)}, posição ${i + 1} de ${r[chave].length} (setas ↑ ↓)`,
          on: {
            keydown: (e) => { if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); mover(i, i + (e.key === "ArrowUp" ? -1 : 1), true); } },
            pointerdown: (e) => arrastarPelaAlca(e, i, (para, focar) => mover(i, para, focar), [...corpo.querySelectorAll(":scope > tr")]),
          },
        });
        const remover = leitura ? null : el("button", { type: "button", class: "icone perigo", title: "Remover", "aria-label": "Remover", text: "×", on: { click: () => acao(() => { r[chave].splice(i, 1); desenhar(); mudou(); }) } });
        corpo.append(el("tr", {},
          alcaNaFrente ? el("td", { class: "alca-linha" }, alca) : null,
          colunas.map((c) => el("td", { class: c.num ? "num" : "", dataset: { rotulo: c.r, ...(c.u ? { unidade: c.u } : {}) } }, comRotulo(c.campo(item, i), c.r))),
          leitura ? null : el("td", { class: "acoes-linha" }, alcaNaFrente ? null : alca, remover)));
      });
      atualizarResultados();
    };
    const rotuloItem = (item, i) => (chave === "mostura" ? O.rotuloPasso(r.mostura, i) : String(item.nome ?? "").trim() || "item");
    /** Muda o passo de posição (um passo do desfazer); no teclado o foco acompanha a alça. */
    function mover(de, para, focar) {
      if (para < 0 || para >= r[chave].length || para === de) return;
      acao(() => { const [x] = r[chave].splice(de, 1); r[chave].splice(para, 0, x); desenhar(); mudou(); });
      if (focar) corpo.querySelectorAll(".ing-alca")[para]?.focus();
    }
    secoes[chave] = desenhar;
    desenhar();
    return sec;
  }

  /**
   * Clean (K4): leveduras, outros, mostura e fermentação em FICHA, uma linha por item: nome e um dado à esquerda, o
   * número principal à direita (resumo(item, i) → { nome, sub, valor, valor2 }). Tocar abre a janela do passo com os
   * MESMOS campos das colunas da tabela; ordem e remover ficam no pé da janela.
   */
  const abrirPassoDe = {};
  function secaoListaFicha(chave, titulo, { colunas, adicionar, vazio, resumo, iconeSecao = "geral" }) {
    const lista = el("ol", { class: "linhas-ing passos" });
    const sec = el("section", { class: "cartao", dataset: { secao: chave } },
      el("div", { class: "titulo-linha" }, tituloSecao(iconeSecao, titulo), leitura ? null : adicionar()),
      lista);
    const desenhar = () => {
      limpar(lista);
      if (!r[chave].length) lista.append(el("li", { class: "nota ing-vazio", text: vazio }));
      r[chave].forEach((item, i) => {
        const x = resumo(item, i);
        const li = el("li", { class: "ing ficha passo" },
          el("button", {
            type: "button", class: "ing-nome", "aria-haspopup": "dialog", "aria-label": `Detalhes de ${x.nome}`,
            on: { click: () => abrir(item) },
          }, el("span", { class: "ing-nome-linha" }, el("strong", { class: "ing-nome-txt", text: x.nome })),
          x.sub ? el("span", { class: "ing-sub", text: x.sub }) : null),
          el("div", { class: "ficha-num" }, el("b", { class: "ficha-valor", text: x.valor ?? "" }),
            x.valor2 ? el("span", { class: "ficha-valor2", text: x.valor2 }) : null));
        li.addEventListener("click", (e) => { if (!e.target.closest("button")) abrir(item); });
        lista.append(li);
      });
      atualizarResultados();
    };
    function abrir(item, focar = null) {
      if (!r[chave].includes(item) || document.querySelector("dialog.item-janela")) return;
      const posicao = () => r[chave].indexOf(item);
      const titulo = () => resumo(item, posicao()).nome;
      const nome = el("strong", { class: "item-nome", text: titulo() });
      const campos = el("div", { class: "grade-form" });
      const montar = () => preencher(campos, colunas.map((c) => el("label", {}, el("span", { text: c.r }), comRotulo(c.campo(item, posicao()), c.r))));
      const fechar = () => { if (d.open) d.close(); };
      const bSubir = el("button", { type: "button", class: "secundario pequeno item-mover", text: "↑", title: "Subir na lista", "aria-label": "Subir", on: { click: () => deslocar(-1) } });
      const bDescer = el("button", { type: "button", class: "secundario pequeno item-mover", text: "↓", title: "Descer na lista", "aria-label": "Descer", on: { click: () => deslocar(1) } });
      const botoesPosicao = () => { bSubir.disabled = posicao() <= 0; bDescer.disabled = posicao() >= r[chave].length - 1; };
      const deslocar = (n) => {
        const de = posicao(); const para = de + n;
        if (para < 0 || para >= r[chave].length) return;
        acao(() => { const [y] = r[chave].splice(de, 1); r[chave].splice(para, 0, y); desenhar(); mudou(); });
        nome.textContent = titulo();
        montar();          // o rótulo do passo (Rampa N) depende da posição
        botoesPosicao();
      };
      const d = el("dialog", { class: "item-janela passo-janela", "aria-label": `Detalhes de ${titulo()}` },
        el("div", { class: "item-topo" }, el("div", { class: "item-titulo" }, nome),
          el("button", { type: "button", class: "item-fechar", "aria-label": "Fechar", title: "Fechar", text: "×", on: { click: fechar } })),
        el("div", { class: "item-corpo" }, campos),
        el("div", { class: "item-acoes" },
          leitura ? null : [bSubir, bDescer, el("button", { type: "button", class: "perigo pequeno", text: "Remover", on: { click: () => {
            acao(() => { r[chave].splice(posicao(), 1); desenhar(); mudou(); });
            fechar();
          } } })],
          el("button", { type: "button", class: "item-pronto", text: "Pronto", on: { click: fechar } })));
      let roletaNoToque = false;
      d.addEventListener("pointerdown", () => { roletaNoToque = roletaAberta(); }, true);
      d.addEventListener("click", (e) => {
        if (e.target !== d || roletaNoToque) return;
        const b = d.getBoundingClientRect();
        if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) fechar();
      });
      d.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.defaultPrevented && e.target.matches?.("input") && !roletaAberta()) { e.preventDefault(); fechar(); }
      });
      d.addEventListener("cancel", (e) => { if (roletaAberta()) { e.preventDefault(); fecharRoleta(false); } });
      // Campo que muda o título (nome, tipo do passo): o topo acompanha.
      d.addEventListener("input", () => { nome.textContent = titulo(); });
      d.addEventListener("change", () => { nome.textContent = titulo(); });
      window.addEventListener("hashchange", fechar);
      d.addEventListener("close", () => {
        window.removeEventListener("hashchange", fechar);
        if (roletaAberta()) fecharRoleta(true);
        d.remove();
        desenhar();
        const k = posicao();
        if (k >= 0 && lista.isConnected) lista.querySelectorAll(":scope > li.ing button.ing-nome")[k]?.focus({ preventScroll: true });
      });
      montar();
      botoesPosicao();
      document.body.append(d);
      d.showModal();
      if (focar && !leitura) editarCampo(d.querySelector(`[aria-label="${focar}"]`));
      else d.querySelector(".item-fechar").focus({ preventScroll: true });
    }
    abrirPassoDe[chave] = abrir;
    secoes[chave] = desenhar;
    desenhar();
    return sec;
  }

  /**
   * Clean (K5): Água, Lote e Notas viram um cartão de resumo (linhas(res) → [{ nome, sub, valor, valor2, estado }]);
   * tocar abre a seção inteira de sempre (conteudo, os mesmos nós e campos) numa janela. Ao fechar, o resumo é refeito.
   */
  const ICONE_RESUMO = { agua: "agua", notas: "notas", lote: "brassagem" };
  function secaoResumida(chave, titulo, conteudo, linhas) {
    const lista = el("ol", { class: "linhas-ing passos resumo" });
    const sec = el("section", { class: "cartao resumida", dataset: { secao: chave } },
      el("div", { class: "titulo-linha" }, tituloSecao(chave in ICONE_RESUMO ? ICONE_RESUMO[chave] : "geral", titulo), el("span", { class: "resumo-seta", "aria-hidden": "true", text: "›" })),
      lista);
    const desenhar = (res) => preencher(lista, linhas(res).map((x) => el("li", { class: "ing ficha passo" },
      el("button", { type: "button", class: "ing-nome", "aria-haspopup": "dialog", "aria-label": `${titulo}: ${x.nome}. Abrir`, on: { click: abrir } },
        el("span", { class: "ing-nome-linha" }, el("strong", { class: "ing-nome-txt", text: x.nome })),
        x.sub ? el("span", { class: "ing-sub", text: x.sub }) : null),
      el("div", { class: "ficha-num" },
        x.valor ? el("b", { class: `ficha-valor ${x.estado ? "estado-" + x.estado : ""}`.trim(), text: x.valor }) : null,
        x.valor2 ? el("span", { class: "ficha-valor2", text: x.valor2 }) : null))));
    sec.addEventListener("click", (e) => { if (!e.target.closest("button, a")) abrir(); });
    function abrir() {
      if (document.querySelector("dialog.item-janela")) return;
      const fechar = () => { if (d.open) d.close(); };
      const d = el("dialog", { class: "item-janela resumo-janela", dataset: { secao: chave }, "aria-label": titulo },
        el("div", { class: "item-topo" }, el("div", { class: "item-titulo" }, el("strong", { class: "item-nome", text: titulo })),
          el("button", { type: "button", class: "item-fechar", "aria-label": "Fechar", title: "Fechar", text: "×", on: { click: fechar } })),
        el("div", { class: "item-corpo" }, conteudo),
        el("div", { class: "item-acoes" }, el("button", { type: "button", class: "item-pronto", text: "Pronto", on: { click: fechar } })));
      let roletaNoToque = false;
      d.addEventListener("pointerdown", () => { roletaNoToque = roletaAberta(); }, true);
      d.addEventListener("click", (e) => {
        if (e.target !== d || roletaNoToque) return;
        const b = d.getBoundingClientRect();
        if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) fechar();
      });
      d.addEventListener("cancel", (e) => { if (roletaAberta()) { e.preventDefault(); fecharRoleta(false); } });
      window.addEventListener("hashchange", fechar);
      d.addEventListener("close", () => {
        window.removeEventListener("hashchange", fechar);
        if (roletaAberta()) fecharRoleta(true);
        d.remove();                                    // os nós da seção saem junto; seguem ligados à receita
        desenhar(calcularReceita(r));
        sec.querySelector("button.ing-nome")?.focus({ preventScroll: true });
      });
      document.body.append(d);
      d.showModal();
      d.querySelector(".item-fechar").focus({ preventScroll: true });
    }
    aoRecalcular.push(desenhar);
    return sec;
  }

  /** Botão "+" (só o sinal, sem borda) que abre a busca do cadastro (sistema + meus) com a opção de item livre. */
  const botaoAdicionar = (tipo, aoEscolher, aoLivre) => () => el("button", {
    type: "button", class: "adicionar", text: "+", title: "Adicionar", "aria-label": "Adicionar",
    on: { click: () => abrirBusca({ tipo, itens: cat[tipo], aoEscolher, aoLivre }) },
  });

  const num = (k, casas, extra = {}) => (item) => campoNumero(item, k, { casas, aoMudar: mudou, desabilitado: des, ...extra });
  const txt = (k, extra = {}) => (item) => campoTexto(item, k, { aoMudar: mudou, desabilitado: des, classe: "nome", ...extra });
  const sel = (k, opcoes, extra = {}) => (item) => campoSelect(item, k, opcoes, { aoMudar: mudou, desabilitado: des, ...extra });
  // Textos da ficha (Clean): número com vírgula e sem casas vazias.
  const n0 = (v, casas = 1) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : numeroBR(Number(v), casas).replace(/,0+$/, ""));
  const juntar = (...partes) => partes.filter(Boolean).join(" · ");

  // ---------- cabeçalho ----------
  const nomeInput = ficha ? campoNomeQuebra()
    : campoTexto(r, "nome", { aoMudar: mudou, desabilitado: des, classe: "titulo-receita", placeholder: "Nome da receita", rotulo: "Nome da receita", max: 120 });
  /** Clean: o nome quebra linha (os botões de ação ficam ao lado dele) e a altura acompanha o texto; Enter não cria linha. */
  function campoNomeQuebra() {
    const t = el("textarea", {
      class: "titulo-receita", rows: 1, value: r.nome ?? "", disabled: des, placeholder: "Nome da receita", maxlength: 120,
      "aria-label": "Nome da receita",
      on: {
        input: () => {
          if (/\n/.test(t.value)) t.value = t.value.replace(/\s*\n\s*/g, " ");
          r.nome = t.value; ajustar(); mudou();
        },
        keydown: (e) => { if (e.key === "Enter") { e.preventDefault(); t.blur(); } },
      },
    });
    const ajustar = () => { t.style.height = "auto"; t.style.height = `${t.scrollHeight + t.offsetHeight - t.clientHeight}px`; };
    t.ajustar = ajustar;
    requestAnimationFrame(ajustar);
    document.fonts?.ready.then(ajustar);
    let largura = 0;            // só a largura muda a quebra de linha (a altura é a própria conta)
    if (window.ResizeObserver) new ResizeObserver(([e]) => {
      const w = Math.round(e.contentRect.width);
      if (w !== largura) { largura = w; ajustar(); }
    }).observe(t);
    return t;
  }
  // Relatório em PDF (ao lado do nome): mostra a receita como está na tela, salva ou não; também na só leitura.
  const botaoRelatorio = el("button", {
    type: "button", class: "secundario botao-relatorio", title: "Relatório da receita (PDF)", "aria-label": "Relatório da receita em PDF", "aria-haspopup": "dialog",
    on: { click: () => abrirRelatorio(r, calcularReceita(r), { estilo: estiloAtual(), equipamento: cat.equipamentos.find((e) => e.id === r.equipamento_id), solucaoZinco: { gramas: solucaoZn.gramas, ml: solucaoZn.ml } }) },
  }, icone("relatorio"));
  const msg = el("p", { class: "erro-form", role: "alert" });
  const botaoSalvar = el("button", { type: "button", class: "so-largo", text: "Salvar", on: { click: () => salvar() } });
  const botaoSalvarApp = el("button", { type: "button", class: "app-salvar", text: "Salvar", on: { click: () => salvar() } });
  /** Salvar com ponto = há alteração não salva. */
  function marcarPendente() {
    for (const b of [botaoSalvar, botaoSalvarApp]) b.classList.toggle("pendente", editor.sujo);
  }

  /**
   * Grava a receita; devolve true se gravou. Quando não grava (falta preencher algo ou o servidor recusou), a janela
   * "A receita não foi salva" diz o porquê e leva até a parte a corrigir. Antes (até 29/11/2026) a mensagem ficava
   * só no topo da página, fora da vista com a tela rolada: o Salvar parecia não fazer nada e, ao sair, o navegador
   * avisava de alterações não salvas. navegar: false = não abre a receita gravada ("Salvar e sair" vai para outra tela).
   */
  let gravando = false;
  async function salvar({ navegar = true } = {}) {
    if (gravando) return false;               // dois toques no Salvar não gravam duas vezes (receita nova = 2 cópias)
    msg.textContent = "";
    const problemas = validar(r);
    if (problemas.length) {
      msg.textContent = problemas.map((x) => x.texto).join(" ");
      naoSalvou(problemas);
      return false;
    }
    const gravada = JSON.stringify(r);        // o que vai ao banco (mudança feita durante a gravação continua pendente)
    const p = montarPayload(r, calcularReceita(r));
    gravando = true;
    for (const b of [botaoSalvar, botaoSalvarApp]) { b.disabled = true; b.setAttribute("aria-busy", "true"); }
    let resposta;
    try { resposta = await sb.rpc("salvar_receita", { p }); } catch (e) { resposta = { error: e }; }
    gravando = false;
    for (const b of [botaoSalvar, botaoSalvarApp]) { b.disabled = false; b.removeAttribute("aria-busy"); }
    const { data, error } = resposta;
    if (error) {
      msg.textContent = mensagemErro(error);
      return (await naoSalvou([{ texto: mensagemErro(error) }], { podeTentar: true })) ? salvar({ navegar }) : false;
    }
    editor.sujo = JSON.stringify(r) !== gravada;    // antes de pôr o id (receita nova ganha id agora)
    r.id = data;
    marcarPendente();
    avisar("Receita salva.");
    if (navegar && location.hash !== `#/receita/${data}`) location.hash = `#/receita/${data}`;   // recarrega o editor
    return true;
  }
  editor.salvar = leitura ? null : salvar;

  /**
   * Janela "A receita não foi salva": a lista do que falta, cada item tocável leva à seção dele (e "Corrigir" ao 1º).
   * Erro do servidor (sem seção): "Tentar de novo" devolve true.
   */
  async function naoSalvou(problemas, { podeTentar = false } = {}) {
    const comSecao = problemas.filter((x) => x.secao);
    const escolha = await decidir({
      titulo: "A receita não foi salva",
      texto: podeTentar ? "O servidor não aceitou a gravação. Suas alterações continuam aqui." : "Falta corrigir:",
      classe: "nao-salvou",
      conteudo: (fechar) => el("ul", { class: "decisao-lista" }, problemas.map((x) => el("li", {},
        x.secao
          ? el("button", { type: "button", class: "decisao-item", on: { click: () => fechar(`ir:${x.secao}`) } },
            el("span", { text: x.texto }), el("span", { class: "decisao-ir", "aria-hidden": "true", text: "›" }))
          : el("span", { class: "decisao-item", text: x.texto })))),
      opcoes: podeTentar
        ? [{ valor: "tentar", texto: "Tentar de novo", tipo: "principal" }, { valor: "fechar", texto: "Fechar" }]
        : comSecao.length ? [{ valor: `ir:${comSecao[0].secao}`, texto: "Corrigir", tipo: "principal" }] : [{ valor: "fechar", texto: "Entendi", tipo: "principal" }],
    });
    if (escolha?.startsWith("ir:")) irParaSecao(escolha.slice(3));
    return escolha === "tentar";
  }
  /** Leva a tela à seção (abaixo das barras presas no topo) e a marca por 2,5 s; "nome" = o campo do nome. */
  function irParaSecao(secao) {
    if (secao === "nome") {
      if (!nomeInput.checkVisibility()) { abrirInformacoes({ focoNome: true }); return; }
      nomeInput.scrollIntoView({ block: "center", behavior: "instant" });
      nomeInput.focus({ preventScroll: true });
      return;
    }
    const sec = conteudo.querySelector(`section[data-secao="${secao}"]`);
    if (!sec) return;
    const presas = [...document.querySelectorAll(".barra-app, .vital:not(.no-topo):not(.com-teclado)")]
      .map((n) => n.getBoundingClientRect()).filter((b) => b.height && b.top < 8);
    const topo = Math.max(0, ...presas.map((b) => b.bottom));
    window.scrollTo({ top: Math.max(0, sec.getBoundingClientRect().top + window.scrollY - topo - 8), behavior: "instant" });
    sec.classList.remove("com-problema");
    void sec.offsetWidth;                     // reinicia a animação se a mesma seção for marcada de novo
    sec.classList.add("com-problema");
    setTimeout(() => sec.classList.remove("com-problema"), 2600);
    const alvo = sec.querySelector("h3, summary") ?? sec;
    if (!alvo.hasAttribute("tabindex")) alvo.setAttribute("tabindex", "-1");
    alvo.focus({ preventScroll: true });      // leitor de tela anuncia a seção
  }

  const acoes = el("div", { class: "acoes-receita" },
    leitura ? el("span", { class: "selo", text: "Somente leitura (receita de outro usuário)" }) : botaoSalvar,
    r.id ? el("button", { type: "button", class: "secundario nova-a-partir", text: "Nova a partir desta", on: { click: async () => {
      if (!leitura && editor.sujo && !(await confirmar("Há alterações não salvas. A receita nova é feita do que está salvo. Continuar?"))) return;
      editor.sujo = false;
      location.hash = `#/receita/nova/${r.id}`;
    } } }) : null,
    // Excluir só existe aqui dentro (a lista não tem botão de excluir): receita salva e do próprio usuário.
    r.id && !leitura ? el("button", { type: "button", class: "secundario excluir-receita", text: "Excluir receita", on: { click: async () => {
      if (!(await confirmar(`Excluir a receita “${r.nome || "sem nome"}”? Não dá para desfazer.`, { ok: "Excluir", perigo: true }))) return;
      const { error: erro } = await sb.from("receitas").delete().eq("id", r.id);
      if (erro) { msg.textContent = mensagemErro(erro); return; }
      apagarFotosDaReceita(r.dono, r.id).catch(() => {});      // as fotos saem do Storage junto (sem travar a tela)
      editor.sujo = false;
      avisar("Receita excluída.");
      location.hash = "#/receitas";
    } } }) : null,
    el("a", { href: "#/receitas", class: "botao secundario so-largo", text: "Voltar" }));

  // Clean: Relatório, Nova a partir desta, Informações e Excluir em ícones AO LADO DO NOME (26/11/2026, pedido do
  // responsável: o menu ⋯ da barra do app saiu). Chamam os mesmos botões/funções de sempre.
  const acaoNome = (texto, nomeIcone, acao, classe = "") => el("button", {
    type: "button", class: `icone acao-nome ${classe}`.trim(), title: texto, "aria-label": texto, on: { click: acao },
  }, icone(nomeIcone));
  const acoesNome = ficha ? el("div", { class: "nome-acoes" },
    acaoNome("Relatório (PDF)", "relatorio", () => botaoRelatorio.click()),
    r.id ? acaoNome("Nova a partir desta", "copiar", () => acoes.querySelector("button.nova-a-partir").click()) : null,
    acaoNome("Informações (tipo, autor, pública)", "info", () => abrirInformacoes()),
    r.id && !leitura ? acaoNome("Excluir receita", "lixeira", () => acoes.querySelector("button.excluir-receita").click(), "perigo") : null) : null;
  /** Informações (Dados gerais) numa janela: os MESMOS campos da seção, que no Clean não fica na página. */
  function abrirInformacoes({ focoNome = false } = {}) {
    const campos = geral.querySelector(".grade-form");
    const fechar = () => { if (d.open) d.close(); };
    // Nome (27/11/2026): no celular o nome fica na barra do app e é editado aqui; o campo do topo acompanha.
    const nome = campoTexto(r, "nome", {
      aoMudar: () => { nomeInput.value = r.nome ?? ""; nomeInput.ajustar?.(); mudou(); },
      desabilitado: des, placeholder: "Nome da receita", rotulo: "Nome da receita", max: 120, classe: "info-nome",
    });
    nome.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); fechar(); } });
    const d = el("dialog", { class: "item-janela informacoes", "aria-label": "Informações da receita" },
      el("div", { class: "item-topo" }, el("div", { class: "item-titulo" }, el("strong", { class: "item-nome", text: "Informações" })),
        el("button", { type: "button", class: "item-fechar", "aria-label": "Fechar", title: "Fechar", text: "×", on: { click: fechar } })),
      el("div", { class: "item-corpo" }, el("label", { class: "info-nome-rot" }, el("span", { text: "Nome" }), nome), campos),
      el("div", { class: "item-acoes" }, el("button", { type: "button", class: "item-pronto", text: "Pronto", on: { click: fechar } })));
    window.addEventListener("hashchange", fechar);
    d.addEventListener("close", () => { window.removeEventListener("hashchange", fechar); geral.append(campos); d.remove(); });
    document.body.append(d);
    d.showModal();
    (focoNome && !des ? nome : d.querySelector(".item-fechar")).focus({ preventScroll: true });
  }

  // Celular: barra do app no topo (voltar, nome, desfazer, salvar), sempre à vista; o menu geral some no editor.
  // Nome da cerveja com o copo na cor dela (27/11/2026, pedido do responsável). No Clean o nome sai do cabeçalho no
  // celular e fica só aqui: tocar abre Informações, onde está o campo do nome.
  const tituloApp = el("span", { class: "app-titulo-texto" });
  const copoApp = copo();
  const nomeApp = ficha
    ? el("button", { type: "button", class: "app-titulo app-nome", "aria-haspopup": "dialog", on: { click: () => abrirInformacoes({ focoNome: true }) } },
      el("span", { class: "app-copo" }, copoApp), tituloApp)
    : el("span", { class: "app-titulo" }, el("span", { class: "app-copo" }, copoApp), tituloApp);
  const barraApp = el("div", { class: "barra-app" },
    el("a", { href: "#/receitas", class: "app-voltar", "aria-label": "Voltar às receitas" }, icone("voltar")),
    nomeApp,
    leitura ? el("span", { class: "selo", text: "só leitura" }) : bDesfazerApp,
    leitura ? null : botaoSalvarApp);

  // Estilo em destaque (27/11/2026, pedido do responsável): cartão que abre a busca, com a faixa de cor do estilo à
  // esquerda (cor da cerveja do mínimo ao máximo) e o nome grande. Sem o código BJCP e sem a contagem de números no
  // estilo (retirados no mesmo dia, a pedido: a barra de números já mostra cada faixa).
  const estiloCor = el("span", { class: "estilo-cor", "aria-hidden": "true" });
  const estiloNome = el("span", { class: "estilo-nome" });
  const mostrarEstilo = () => {
    const e = estiloAtual();
    botaoEstilo.classList.toggle("vazio", !e);
    estiloNome.textContent = e ? `${e.nome}${e.dono ? " (meu)" : ""}` : des ? "Sem estilo" : "Escolher estilo";
    const temCor = e && e.cor_srm_min != null && e.cor_srm_max != null;
    estiloCor.hidden = !temCor;
    estiloCor.style.background = temCor ? `linear-gradient(to bottom, ${corHexDeSrm(e.cor_srm_min)}, ${corHexDeSrm(e.cor_srm_max)})` : "";
    botaoEstilo.setAttribute("aria-label", `Estilo: ${e ? e.nome : "sem estilo"}`);
  };
  const trocarEstilo = (id) => {
    if (r.estilo_id !== id) { r.estilo_id = id; mostrarEstilo(); mudou(); }
    botaoEstilo.focus();
  };
  const botaoEstilo = el("button", {
    type: "button", class: "escolha estilo-botao", disabled: des, "aria-haspopup": "dialog",
    on: { click: () => abrirBusca({
      tipo: "estilos", itens: cat.estilos, contexto: calcularReceita(r), atualId: r.estilo_id,
      aoEscolher: (e) => trocarEstilo(e.id), aoLivre: () => trocarEstilo(null),
    }) },
  }, estiloCor,
  el("span", { class: "estilo-corpo" }, estiloNome),
  el("span", { class: "escolha-seta", "aria-hidden": "true", text: "›" }));
  mostrarEstilo();
  const estiloCampo = el("div", { class: "estilo-topo" }, botaoEstilo);

  const geral = el("section", { class: "cartao", dataset: { secao: "geral" } },
    tituloSecao("geral", "Dados gerais"),
    el("div", { class: "grade-form" },
      el("label", {}, el("span", { text: "Tipo" }), campoSelect(r, "tipo", O.TIPO_RECEITA, { aoMudar: mudou, desabilitado: des, rotulo: "Tipo" })),
      el("label", {}, el("span", { text: "Autor" }), campoTexto(r, "autor", { aoMudar: mudou, desabilitado: des, max: 80, rotulo: "Autor" })),
      el("label", { class: "linha" }, el("input", { type: "checkbox", checked: r.publica, disabled: des, on: { change: (e) => { r.publica = e.target.checked; mudou(); } } }),
        "Pública (outros usuários podem ver e duplicar)")));

  const inicio = !r.id && !leitura ? el("section", { class: "cartao", dataset: { secao: "inicio" } },
    importada ? notaImportada()
      : origem
        ? el("p", { class: "nota", text: `Receita nova a partir de ${origem.lote_numero ? "nº " + origem.lote_numero + " – " : ""}${origem.nome}. A anterior não muda; dados do lote e notas começam em branco.` })
        : seletorOrigem()) : null;

  /** Receita do arquivo BeerXML: de onde veio, os números do programa de origem × os daqui e o estilo que faltou. */
  function notaImportada() {
    const a = importada.receita.extras?.arquivo ?? {};
    const c = calcularReceita(r);
    const par = (rot, arq, aqui) => (arq != null ? `${rot} ${arq} → ${aqui}` : null);
    const comparar = [
      par("OG", a.og != null ? numeroBR(a.og, 3) : null, numeroBR(c.og, 3)),
      par("IBU", a.ibu != null ? numeroBR(a.ibu, 0) : null, numeroBR(c.ibu, 0)),
      par(O.unidadeCor(), a.cor_srm != null ? numeroBR(O.corParaTela(a.cor_srm), 0) : null, numeroBR(O.corParaTela(c.cor_srm), 0)),
    ].filter(Boolean);
    const est = importada.receita.estilo_arquivo;
    return el("div", { class: "importada" },
      el("p", { class: "nota", text: `Importada de “${importada.arquivo}”. Confira e toque em Salvar.` }),
      comparar.length ? el("p", { class: "nota importada-numeros", text: `No arquivo → aqui: ${comparar.join(" · ")}` }) : null,
      est?.nome && !r.estilo_id ? el("p", { class: "nota", text: `Estilo “${est.nome}”${est.guia ? " (" + est.guia + ")" : ""} não está no catálogo: escolha no topo.` }) : null);
  }

  function seletorOrigem() {
    const s = el("select", { "aria-label": "Começar a partir de", on: { change: (e) => { if (e.target.value) { editor.sujo = false; location.hash = `#/receita/nova/${e.target.value}`; } } } },
      el("option", { value: "", text: "Carregando receitas…" }));
    sb.from("receitas").select("id, nome, lote_numero, data_brassagem").eq("dono", sessao.usuario.id)
      .order("lote_numero", { ascending: false, nullsFirst: false }).order("atualizado_em", { ascending: false }).range(0, 1999)
      .then(({ data }) => preencher(s, el("option", { value: "", text: data?.length ? "— em branco —" : "— nenhuma receita ainda —" }),
        (data ?? []).map((x) => el("option", { value: x.id, text: [x.lote_numero, x.nome, dataDoDia(x.data_brassagem)].filter(Boolean).join(" · ") }))));
    return el("label", { class: "origem" }, el("span", { text: "Começar a partir de uma receita anterior" }), s);
  }

  // Água/grão e água da mostura são a mesma informação: com a água da mostura informada, a relação = litros ÷ kg de
  // grão (sincronizada a cada cálculo e gravada); mudar a relação recalcula os litros da mostura.
  let campoRelacao = null;
  let campoAguaMostura = null;
  const graosMostura = () => calcularReceita(r).volumes.graos_kg;
  const relacaoMudou = (campo) => {
    const kg = graosMostura();
    if (r.agua_mostura_l != null && kg > 0 && Number(r.relacao_agua_grao_l_kg) > 0) {
      r.agua_mostura_l = Number((Number(r.relacao_agua_grao_l_kg) * kg).toFixed(1));
      if (campoAguaMostura && document.activeElement !== campoAguaMostura) campoAguaMostura.value = numeroBR(r.agua_mostura_l, 1);
    }
    mudou(campo);
  };
  const sincronizarRelacao = (v) => {
    if (!v.agua_mostura_informada || !(v.graos_kg > 0)) return;
    if (campoRelacao && document.activeElement === campoRelacao) return;
    r.relacao_agua_grao_l_kg = Number((v.agua_mostura_l / v.graos_kg).toFixed(2));
    if (campoRelacao) campoRelacao.value = numeroBR(r.relacao_agua_grao_l_kg, 2);
  };

  // Parâmetros (24/11/2026, pedido do responsável): na receita ficam à vista os 3 números principais, tocáveis como a
  // quantidade do malte/lúpulo (celular: roleta direto; computador: campo). "Todos" abre a JANELA com o equipamento e
  // os 9 campos numa grade de 3 colunas (rótulo curto em cima, número + unidade embaixo: cada número tem ≤ 5 dígitos).
  // [chave, rótulo curto, unidade, casas, rótulo completo = aria-label e nome da roleta]
  const CAMPOS_PARAM = [
    ["volume_lote_l", "Volume Fermentador", "L", 1, "Volume no fermentador (L)"],
    ["eficiencia_pct", "Eficiência", "%", 0, "Eficiência (%)"],
    ["fervura_min", "Fervura", "min", 0, "Fervura (min)"],
    ["evaporacao_l_h", "Evaporação", "L/h", 1, "Evaporação (L/h)"],
    ["perda_panela_l", "Perda panela", "L", 1, "Perda na panela (L)"],
    ["perda_tina_l", "Perda tina", "L", 1, "Perda na tina (L)"],
    ["absorcao_grao_l_kg", "Absorção", "L/kg", 2, "Absorção do grão (L/kg)"],
    ["relacao_agua_grao_l_kg", "Água/grão", "L/kg", 2, "Água/grão na mostura (L/kg)"],
    ["temp_grao_c", "Temp. grão", "°C", 1, "Temperatura do grão (°C)"],
  ];
  // Rótulo curto em cima com o ⓘ preso à última palavra: no 320 px o rótulo quebra ("Perda / panela ⓘ"), mas o ⓘ
  // nunca fica sozinho na linha.
  const rotParam = (curto, ajuda) => {
    const ajudaEl = ajuda ? info(ajuda) : null;
    const palavras = curto.split(" ");
    const fim = palavras.pop();
    return el("span", { class: "param-rot" }, palavras.length ? palavras.join(" ") + " " : null, ajudaEl ? el("span", { class: "param-rot-fim" }, fim, ajudaEl) : fim);
  };
  // extra: opções a mais do campoNumero (placeholder, conversão da densidade, roleta...).
  const campoParam = ([k, curto, un, casas, completo, extra], { ajuda = false } = {}) => {
    const aoMudar = k === "relacao_agua_grao_l_kg" ? relacaoMudou : mudou;
    const input = campoNumero(r, k, { casas, desabilitado: des, rotulo: completo, unidade: un, classe: "num param-num", ...extra, aoMudar: () => aoMudar(input) });
    return el("label", { class: "param", dataset: { campo: k } }, rotParam(curto, ajuda ? O.AJUDA_VOLUME[k] : null),
      el("span", { class: "param-valor" }, input, un ? el("span", { class: "unidade", text: un, "aria-hidden": "true" }) : null));
  };
  // Célula de 2 colunas na grade (data, seletor): mesmo rótulo em cima, campo embaixo.
  const celulaLarga = (k, curto, campo) => el("label", { class: "param param-largo", dataset: { campo: k } },
    rotParam(curto, O.AJUDA_VOLUME[k]), el("span", { class: "param-valor" }, campo));
  const metricasJanela = (alvo, pares) => preencher(alvo, pares.map(([rot, val]) =>
    el("div", { class: "metrica" }, el("span", { class: "rot", text: rot }), el("span", { class: "val", text: val }))));

  /**
   * Janela dos Parâmetros e da Brassagem (molde das Ferramentas): cabeça presa com os resultados ao vivo (a barra de
   * números fica atrás), campos e "Pronto". Fecha por ×, Pronto, Enter num campo, Esc, toque no fundo ou troca de rota
   * (com a roleta aberta, Esc/toque no fundo fecham só a roleta). Devolve { aoCalcular(res) }.
   */
  function abrirJanelaCampos({ classe, titulo, iconeNome, corpo, resultados, aoFechar }) {
    const metricas = el("div", { class: "fj-metricas", "aria-live": "polite" });
    const fechar = () => { if (d.open) d.close(); };
    const d = el("dialog", { class: classe, "aria-labelledby": `${classe}-titulo` },
      el("div", { class: "fj-cabeca" },
        el("div", { class: "fj-topo" },
          el("span", { class: "fb-icone" }, icone(iconeNome)),
          el("div", { class: "fj-titulo" }, el("h2", { id: `${classe}-titulo`, text: titulo })),
          el("button", { type: "button", class: "item-fechar", "aria-label": "Fechar", title: "Fechar", text: "×", on: { click: fechar } })),
        el("div", { class: "fj-resultado" }, metricas)),
      el("div", { class: "fj-corpo" }, ...corpo),
      el("div", { class: "fj-pe" }, el("button", { type: "button", class: "item-pronto", text: "Pronto", on: { click: fechar } })));
    // Tocar no fundo escuro fecha; com a roleta aberta, o toque só fecha a roleta (como na janela do item).
    let roletaNoToque = false;
    d.addEventListener("pointerdown", () => { roletaNoToque = roletaAberta(); }, true);
    d.addEventListener("click", (e) => {
      if (e.target !== d || roletaNoToque) return;
      const b = d.getBoundingClientRect();
      if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) fechar();
    });
    d.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.defaultPrevented && e.target.matches?.("input") && !roletaAberta()) { e.preventDefault(); fechar(); }
    });
    d.addEventListener("cancel", (e) => { if (roletaAberta()) { e.preventDefault(); fecharRoleta(false); } });
    window.addEventListener("hashchange", fechar);
    d.addEventListener("close", () => {
      window.removeEventListener("hashchange", fechar);
      if (roletaAberta()) fecharRoleta(true);
      d.remove();
      aoFechar();
    });
    const janela = { aoCalcular: (res) => metricasJanela(metricas, resultados(res)) };
    janela.aoCalcular(calcularReceita(r));
    document.body.append(d);
    d.showModal();
    d.querySelector(".item-fechar").focus({ preventScroll: true });   // no celular não abre teclado nem roleta sozinho
    return janela;
  }

  const nomeEquipamento = () => cat.equipamentos.find((e) => e.id === r.equipamento_id)?.nome ?? "";
  const equipResumo = el("span", { class: "total-extra" });
  const paramResumo = el("div", { class: "param-grade param-resumo" });
  const desenharParamResumo = () => {
    preencher(paramResumo, CAMPOS_PARAM.slice(0, 3).map((c) => campoParam(c)));
    equipResumo.textContent = nomeEquipamento();
  };
  desenharParamResumo();
  const bParametros = el("button", {
    type: "button", class: "secundario pequeno param-todos", "aria-haspopup": "dialog", title: "Equipamento e todos os parâmetros",
    "aria-label": "Todos os parâmetros", on: { click: () => abrirParametros() } }, "Todos", el("span", { class: "param-seta", "aria-hidden": "true", text: "›" }));
  let janelaParam = null;     // janela aberta: { aoCalcular(res) } (volumes ao vivo)

  function abrirParametros() {
    if (document.querySelector("dialog.parametros-janela, dialog.lote-janela, dialog.pitch-janela")) return;
    const grade = el("div", { class: "param-grade" });
    const desenharGrade = () => {
      preencher(grade, CAMPOS_PARAM.map((c) => campoParam(c, { ajuda: true })));
      campoRelacao = grade.querySelector('[data-campo="relacao_agua_grao_l_kg"] input');
    };
    const equip = el("label", { class: "param-equip" }, el("span", { class: "param-rot", text: "Equipamento" }), campoSelect(r, "equipamento_id",
      cat.equipamentos.map((e) => [e.id, e.nome]), {
        desabilitado: des, vazio: cat.equipamentos.length ? "— nenhum —" : "— cadastre em Cadastros —", rotulo: "Equipamento",
        aoMudar: () => acao(() => {
          const eq = cat.equipamentos.find((e) => e.id === r.equipamento_id);
          if (eq) { aplicarEquipamento(r, eq); desenharGrade(); avisar("Parâmetros copiados do equipamento."); }
          mudou();
        }),
      }));
    desenharGrade();
    janelaParam = abrirJanelaCampos({
      classe: "parametros-janela", titulo: "Parâmetros", iconeNome: "parametros",
      // Clean: o antigo painel lateral (Mais números, Volumes, Água) fica aqui, abaixo dos campos.
      corpo: [equip, grade, ficha ? el("div", { class: "parametros-numeros" }, pNumeros, pVolumes, pAgua) : null],
      resultados: (res) => [["Pré-fervura", res.volumes.pre_fervura_l], ["Pós-fervura", res.volumes.pos_fervura_l], ["Água total", res.volumes.agua_total_l]]
        .map(([rot, l]) => [rot, `${numeroBR(l, 1)} L`]),
      aoFechar: () => {
        janelaParam = null;
        campoRelacao = null;
        desenharParamResumo();          // a seção mostra o que mudou na janela (volume, eficiência, equipamento...)
        if (bParametros.isConnected) bParametros.focus({ preventScroll: true });
      },
    });
  }

  // Brassagem (receita = lote; 24/11/2026, pedido do responsável: "a mesma coisa dos parâmetros"): na receita ficam à
  // vista o nº e a data (no título) e os 3 números medidos no dia (OG, FG, volume real), tocáveis como os parâmetros
  // (celular: roleta, começando no planejado). "Todos" abre a janela com nº, data, medidas, CO₂ e açúcar do priming, e
  // a eficiência real, o ABV real e o priming ao vivo na cabeça. Densidade aceita 1,050, 1050 e 50 (pontos).
  const sg = { de: (x) => x, para: (v) => (v >= 900 ? v / 1000 : v > 2 && v < 200 ? 1 + v / 1000 : v) };
  const CAMPOS_LOTE = [
    ["og_medida", "OG medida", "", 3, "OG medida", { placeholder: "1,050", ...sg, roleta: { inicial: () => Number(calcularReceita(r).og?.toFixed(3)) } }],
    ["fg_medida", "FG medida", "", 3, "FG medida", { placeholder: "1,010", ...sg, roleta: { inicial: () => Number(calcularReceita(r).fg?.toFixed(3)) } }],
    ["volume_final_l", "Volume real", "L", 1, "Volume real no fermentador (L)", { roleta: { inicial: () => Number(r.volume_lote_l) } }],
    ["lote_numero", "Nº do lote", "", 0, "Nº do lote", { placeholder: "auto", roleta: false }],
    ["co2_alvo_vol", "CO₂ desejado", "vol", 1, "CO₂ desejado (vol)", { placeholder: "2,4" }],
  ];
  const campoLote = (k, opcoes) => campoParam(CAMPOS_LOTE.find((c) => c[0] === k), opcoes);
  const loteExtra = el("span", { class: "total-extra" });
  const loteResumo = el("div", { class: "param-grade param-resumo" });
  const loteMedido = el("p", { class: "nota lote-medido", "aria-live": "polite" });
  const desenharLoteResumo = () => preencher(loteResumo, CAMPOS_LOTE.slice(0, 3).map((c) => campoParam(c)));
  desenharLoteResumo();
  const pctBR = (v) => `${numeroBR(v, 0)}%`;
  const resultadosLote = (res) => [
    ["Eficiência real", res.medido.eficiencia_pct != null ? pctBR(res.medido.eficiencia_pct) : "—"],
    ["ABV real", res.medido.abv_pct != null ? `${numeroBR(res.medido.abv_pct, 1)}%` : "—"],
    ["Priming", res.priming?.gramas != null ? `${numeroBR(res.priming.gramas, 0)} g` : "—"]];
  function atualizarLote(res) {
    loteExtra.textContent = [r.lote_numero != null && r.lote_numero !== "" ? `nº ${r.lote_numero}` : null, dataDoDia(r.data_brassagem) || null].filter(Boolean).join(" · ");
    loteMedido.textContent = resultadosLote(res).filter(([, v]) => v !== "—").map(([rot, v]) => `${rot} ${v}`).join(" · ");
    loteMedido.hidden = !loteMedido.textContent;
  }
  const bLote = el("button", {
    type: "button", class: "secundario pequeno param-todos", "aria-haspopup": "dialog", title: "Nº, data, medidas e priming",
    "aria-label": "Todos os dados do lote", on: { click: () => abrirLote() } }, "Todos", el("span", { class: "param-seta", "aria-hidden": "true", text: "›" }));
  let janelaLote = null;

  function abrirLote() {
    if (document.querySelector("dialog.parametros-janela, dialog.lote-janela, dialog.pitch-janela")) return;
    // Grade de 3 colunas: Nº | Data (2) · OG | FG | Volume · CO₂ | Açúcar do priming (2).
    const data = el("input", {
      type: "date", value: r.data_brassagem ?? "", disabled: des, "aria-label": "Data da brassagem",
      on: { change: (e) => { r.data_brassagem = e.target.value || null; mudou(); } },
    });
    const acucar = campoSelect(r, "priming_acucar", O.ACUCAR_PRIMING, { aoMudar: mudou, desabilitado: des, vazio: "Açúcar comum", rotulo: "Açúcar do priming" });
    const grade = el("div", { class: "param-grade" },
      campoLote("lote_numero", { ajuda: true }), celulaLarga("data_brassagem", "Data da brassagem", data),
      ...CAMPOS_LOTE.slice(0, 3).map((c) => campoParam(c, { ajuda: true })),
      campoLote("co2_alvo_vol", { ajuda: true }), celulaLarga("priming_acucar", "Açúcar do priming", acucar));
    janelaLote = abrirJanelaCampos({
      classe: "lote-janela", titulo: "Brassagem (lote)", iconeNome: "brassagem",
      // Clean (sem painel lateral): o que foi medido (com o planejado ao lado) e o priming ficam abaixo dos campos.
      corpo: [grade, ficha ? el("div", { class: "parametros-numeros" }, pMedido, pPriming) : null],
      resultados: resultadosLote,
      aoFechar: () => {
        janelaLote = null;
        desenharLoteResumo();
        atualizarLote(calcularReceita(r));
        if (bLote.isConnected) bLote.focus({ preventScroll: true });
      },
    });
  }

  // ---------- linhas de ingrediente (fermentáveis e lúpulos): a quantidade é o campo principal ----------
  const rotular = (texto, campo) => el("label", {}, el("span", { text: texto }), campo);
  const dado = (rot, val, classe) => el("div", { class: `ing-dado ${classe}` }, el("span", { class: "ing-dado-rot", text: rot }), val);
  const passo = (k, padrao) => (Number(preferencias[k]) > 0 ? Number(preferencias[k]) : padrao);

  function secaoLinhas(chave, titulo, { classe, vazio, adicionar, ferramenta, total, extra, destaque, montarLinha, iconeSecao, grafico, editarAoAdicionar = true, ordenar = null }) {
    const lista = el("ol", { class: `linhas-ing ${classe}` });
    const totalEl = el("span", { class: destaque ? "total-secao destaque" : "total-secao" });
    // extra: dado complementar ao lado do total (ex.: água/malte nos fermentáveis); some quando não há valor.
    const extraEl = extra ? el("span", { class: "total-extra" }) : null;
    const sec = el("section", { class: "cartao", dataset: { secao: chave } },
      el("div", { class: "titulo-linha" }, tituloSecao(iconeSecao, titulo, " ", totalEl, extraEl),
        leitura ? null : el("div", { class: "titulo-acoes" }, ferramenta ?? null, adicionar())),
      grafico ?? null,
      lista);
    totais.push((res) => {
      totalEl.textContent = r[chave].length ? total(res) : "";
      if (extraEl) extraEl.textContent = r[chave].length ? (extra(res) ?? "") : "";
    });

    function linha(item, i) {
      const nome = el("strong", { class: "ing-nome-txt" });
      const ctx = { mudou: (campo) => { refrescar(); mudou(campo); } };
      const partes = montarLinha(item, ctx);
      // Linha de dados abaixo do nome só quando a seção a define (fermentáveis: só a cor, desde 23/11/2026).
      const textoSub = ficha && partes.subFicha ? partes.subFicha : partes.sub;
      const sub = textoSub ? el("span", { class: "ing-sub" }) : null;
      function refrescar() {
        nome.textContent = String(item.nome ?? "").trim() || "(sem nome)";
        if (sub) sub.textContent = textoSub().filter(Boolean).join(" · ");
        partes.refrescar?.();
      }
      /** focar = true no teclado (o foco acompanha o item); com dedo/mouse não mexe no foco. */
      const mover = (para, focar = true) => moverItem(i, para, focar);
      const nomeItem = String(item.nome ?? "").trim() || "item sem nome";
      // Detalhes numa janela (24/11/2026, pedido do responsável; antes abriam embutidos na linha): tocar no item
      // (nome, cor ou números; não nos campos) abre a janela com a quantidade em cima e os dados do item.
      const botaoNome = el("button", {
        type: "button", class: "ing-nome", title: "Toque para ver os detalhes", "aria-haspopup": "dialog",
        "aria-label": `Detalhes de ${nomeItem}`,
        on: { click: () => abrirItem(item) },
      }, el("span", { class: "ing-nome-linha" }, nome, el("span", { class: "ing-seta", "aria-hidden": "true", text: "›" })), sub ?? null);
      // ordenar: a seção tem ordem automática (fermentáveis: maior quantidade em cima), sem alça nem ↑ ↓.
      const alca = ordenar ? null : leitura ? el("span", { class: "ing-alca", "aria-hidden": "true" }) : el("button", {
        type: "button", class: "ing-alca", text: "⠿", title: "Arraste para mudar a ordem (ou use as setas ↑ ↓)",
        "aria-label": `Mover ${String(item.nome ?? "").trim() || "item"}, posição ${i + 1} de ${r[chave].length} (setas ↑ ↓)`,
        on: {
          keydown: (e) => { if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); mover(i + (e.key === "ArrowUp" ? -1 : 1)); } },
          pointerdown: (e) => arrastarPelaAlca(e, i, mover, [...lista.querySelectorAll(":scope > li.ing")]),
        },
      });
      const pega = (classe) => partes.colunas.find((n) => n.classList.contains(classe)) ?? null;
      // fixo: a linha só MOSTRA os valores (texto, sem campo); editar é só na janela do item (leveduras, 24/11/2026).
      const fixo = partes.fixo?.() ?? null;
      // Clean: ficha de uma linha (amostra · nome e um dado · quantidade e um resultado). A quantidade é o mesmo campo
      // (toque = roleta direto; computador = digitar/setas); o ± e o "quando" ficam na janela do item; sem alça (a
      // ordem muda pelo Subir/Descer da janela).
      const li = ficha
        ? el("li", { class: "ing ficha" },
          partes.visual ?? el("span", { class: "ing-cor ficha-ponto", "aria-hidden": "true" }),
          botaoNome,
          el("div", { class: "ficha-num" }, fixo ?? [pega("ing-qtd"), pega("d1"), pega("d2")]))
        : el("li", { class: "ing" }, alca ?? null, partes.visual ?? null, botaoNome, fixo ?? partes.colunas);
      // Tocar fora dos campos (amostra de cor, números calculados) também abre os detalhes.
      li.addEventListener("click", (e) => {
        if (e.target.closest("input, select, textarea, button, a, label, .ing-qtd, .ing-quando")) return;
        abrirItem(item);
      });
      refrescar();
      calculados.set(item, partes.aoCalcular);
      return li;
    }

    /** Muda o item de posição (um passo do desfazer). */
    function moverItem(de, para, focar) {
      if (de < 0 || para < 0 || para >= r[chave].length || para === de) return;
      acao(() => {
        const [x] = r[chave].splice(de, 1);
        r[chave].splice(para, 0, x);
        desenhar();
        mudou();
      });
      if (focar) lista.querySelectorAll(".ing-alca")[para]?.focus();
    }

    /**
     * Janela do item: nome e dados no topo, QUANTIDADE em destaque (lúpulo: etapa e tempo junto), os números do item e
     * da receita ao vivo (a barra de números fica atrás da janela), os dados copiados do cadastro e subir/descer/remover.
     * Os campos são os mesmos da linha (montarLinha), ligados ao mesmo item; ao fechar, a seção é redesenhada.
     */
    function abrirItem(item, { focarNome = false, editarQtd = false } = {}) {
      if (!r[chave].includes(item) || document.querySelector("dialog.item-janela")) return;
      const nome = el("strong", { class: "item-nome" });
      // reabrir: fecha e abre de novo a janela (a levedura trocada pelo cadastro muda campos fixos, como o tipo).
      let reabrirDepois = false;
      const ctx = { mudou: (campo) => { refrescar(); mudou(campo); }, reabrir: () => { reabrirDepois = true; fechar(); } };
      const partes = montarLinha(item, ctx);
      const sub = el("span", { class: "item-sub" });
      function refrescar() {
        nome.textContent = String(item.nome ?? "").trim() || "(sem nome)";
        sub.textContent = (partes.sub?.() ?? []).filter(Boolean).join(" · ");
        partes.refrescar?.();
      }
      const pega = (classe) => partes.colunas.find((n) => n.classList.contains(classe)) ?? null;
      // Rótulo do bloco; na quantidade, os números do item (grist e OG / IBU e g/L) ficam na mesma linha do rótulo.
      const rotuloBloco = (texto, n, extra = null) => (n ? el("div", { class: "item-bloco" },
        el("div", { class: "item-rotulo-linha" }, el("span", { class: "item-rotulo", text: texto }), extra), n) : null);
      // Pé numa linha só (24/11/2026, janela mais baixa): ↑ ↓ só com a seta.
      const bSubir = el("button", { type: "button", class: "secundario pequeno item-mover", text: "↑", title: "Subir na lista", "aria-label": "Subir", on: { click: () => deslocar(-1) } });
      const bDescer = el("button", { type: "button", class: "secundario pequeno item-mover", text: "↓", title: "Descer na lista", "aria-label": "Descer", on: { click: () => deslocar(1) } });
      // Fonte dos dados recolhida (o texto é longo): o resumo mostra o selo; tocar abre.
      const detalhes = partes.detalhes();
      const fonteEl = detalhes.find((n) => n?.classList?.contains("fonte-dados")) ?? null;
      const fonte = fonteEl ? el("details", { class: "item-fonte" },
        el("summary", {}, "Fonte dos dados ", fonteEl.querySelector(".selo")?.cloneNode(true) ?? null), fonteEl) : null;
      const posicao = () => r[chave].indexOf(item);
      const botoesPosicao = () => { bSubir.disabled = posicao() <= 0; bDescer.disabled = posicao() >= r[chave].length - 1; };
      const deslocar = (n) => { moverItem(posicao(), posicao() + n, false); botoesPosicao(); };
      const fechar = () => { if (d.open) d.close(); };
      const titulo = String(item.nome ?? "").trim() || "item sem nome";
      const d = el("dialog", { class: `item-janela ${classe}`, "aria-label": `Detalhes de ${titulo}` },
        el("div", { class: "item-topo" },
          partes.visual ?? null,
          el("div", { class: "item-titulo" }, nome, sub),
          el("button", { type: "button", class: "item-fechar", "aria-label": "Fechar", title: "Fechar", text: "×", on: { click: fechar } })),
        el("div", { class: "item-corpo" },
          el("div", { class: "item-principal" },
            rotuloBloco("Quando", pega("ing-quando")),
            rotuloBloco("Quantidade", pega("ing-qtd"), el("div", { class: "item-dados" }, partes.colunas.filter((n) => n.classList.contains("ing-dado"))))),
          el("div", { class: "grade-form" }, detalhes.filter((n) => n !== fonteEl)),
          fonte),
        el("div", { class: "item-acoes" },
          leitura ? null : [ordenar ? null : [bSubir, bDescer], el("button", { type: "button", class: "perigo pequeno", text: "Remover", on: { click: () => {
            acao(() => { r[chave].splice(posicao(), 1); desenhar(); mudou(); });
            fechar();
          } } })],
          el("button", { type: "button", class: "item-pronto", text: "Pronto", on: { click: fechar } })));

      // Tocar no fundo escuro fecha; se a roleta estava aberta, o toque só fecha a roleta.
      let roletaNoToque = false;
      d.addEventListener("pointerdown", () => { roletaNoToque = roletaAberta(); }, true);
      d.addEventListener("click", (e) => {
        if (e.target !== d || roletaNoToque) return;
        const b = d.getBoundingClientRect();
        if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) fechar();
      });
      // Enter num campo de digitar (computador: digitou a quantidade) = Pronto.
      d.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.defaultPrevented && e.target.matches?.("input") && !roletaAberta()) { e.preventDefault(); fechar(); }
      });
      // Esc com a roleta aberta fecha só a roleta.
      d.addEventListener("cancel", (e) => { if (roletaAberta()) { e.preventDefault(); fecharRoleta(false); } });
      window.addEventListener("hashchange", fechar);
      d.addEventListener("close", () => {
        window.removeEventListener("hashchange", fechar);
        if (roletaAberta()) fecharRoleta(true);
        janelaItem = null;
        d.remove();
        desenhar();                  // a linha mostra o que mudou na janela (quantidade, nome, cor...)
        // O foco volta ao item (a linha foi refeita); item removido ou outra tela: fica onde estiver.
        const k = posicao();
        if (reabrirDepois && k >= 0) { abrirItem(item); return; }
        if (k >= 0 && lista.isConnected) lista.querySelectorAll(":scope > li.ing button.ing-nome")[k]?.focus({ preventScroll: true });
      });

      janelaItem = { chave, item, aoCalcular: partes.aoCalcular };
      refrescar();
      botoesPosicao();
      document.body.append(d);
      d.showModal();
      const x = calcularReceita(r)[chave]?.[posicao()];
      if (x) partes.aoCalcular(x);
      // Item livre (sem cadastro): foco no nome. Item novo do cadastro: direto na quantidade (celular: roleta no valor
      // mais provável). Senão o foco fica no × (no celular não abre teclado nem roleta).
      if (focarNome && !leitura) d.querySelector('.grade-form input[aria-label="Nome"]')?.focus();
      else if (editarQtd && !leitura) editarCampo(d.querySelector("input.qtd"));
      else d.querySelector(".item-fechar").focus({ preventScroll: true });
    }

    /** manterFoco: o campo em foco na lista (digitando a quantidade) volta ao mesmo item na linha refeita. */
    function desenhar({ manterFoco = false } = {}) {
      const ativo = manterFoco ? document.activeElement : null;
      const liAtivo = ativo && lista.contains(ativo) ? ativo.closest("li.ing") : null;
      const itemAtivo = liAtivo ? r[chave][[...lista.children].indexOf(liAtivo)] : null;
      const rotuloAtivo = ativo?.getAttribute?.("aria-label");
      if (ordenar) ordenar(r[chave]);
      limpar(lista);
      if (!r[chave].length) lista.append(el("li", { class: "nota ing-vazio", text: vazio }));
      r[chave].forEach((item, i) => lista.append(linha(item, i)));
      if (itemAtivo && rotuloAtivo) {
        const k = r[chave].indexOf(itemAtivo);
        const campo = k >= 0 ? lista.children[k]?.querySelector(`[aria-label="${CSS.escape(rotuloAtivo)}"]`) : null;
        campo?.focus({ preventScroll: true });
      }
      atualizarResultados();
    }
    secoes[chave] = desenhar;
    if (ordenar) {
      // Reordena se preciso; com a quantidade sendo DIGITADA (computador), espera o campo perder o foco.
      reordenar[chave] = () => {
        const a = document.activeElement;
        if (a && lista.contains(a) && a.matches("input:not([readonly]), select, textarea")) return;
        if (ordenar([...r[chave]])) desenhar({ manterFoco: true });
      };
      lista.addEventListener("focusout", (e) => {
        if (!lista.contains(e.relatedTarget)) setTimeout(() => { if (!roletaAberta() && lista.isConnected) reordenar[chave](); }, 0);
      });
    }
    /** Depois de adicionar, abre a janela do item (24/11/2026, pedido do responsável): do cadastro → na quantidade;
     *  item livre → no nome. */
    // editarAoAdicionar = false (leveduras: a quantidade já vem 1 pacote): abre a janela sem a roleta.
    focos[chave] = (item, livre) => abrirItem(item, livre ? { focarNome: true } : { editarQtd: editarAoAdicionar });
    desenhar();
    return sec;
  }
  const focos = {};
  const adicionarItem = (chave, item, livre) => {
    acao(() => {
      r[chave].push(item);
      secoes[chave]();
      mudou();
    });
    focos[chave]?.(item, livre);
  };

  const cor = { de: O.corParaTela, para: O.corDaTela };
  const fermentaveis = secaoLinhas("fermentaveis", "Fermentáveis", {
    iconeSecao: "malte", grafico: grist.elemento,
    classe: "ferm", ordenar: ordenarFermentaveis,
    vazio: "Nenhum fermentável. Toque em “+” para adicionar.",
    total: (res) => `${numeroBR(res.volumes.fermentaveis_kg, 2)} kg`,
    destaque: true,
    // Razão efetiva (água da mostura ÷ grão da mostura): já considera o limite da água total.
    extra: (res) => (res.volumes.graos_kg > 0 ? `${numeroBR(res.volumes.agua_mostura_l / res.volumes.graos_kg, 1)} L/kg água/malte` : null),
    // Sem botão "Chegar à OG" na seção (retirado em 23/11/2026, pedido do responsável): abre pelo número da OG na barra.
    adicionar: botaoAdicionar("fermentaveis",
      (f) => adicionarItem("fermentaveis", { fermentavel_id: f.id, nome: f.nome, tipo: f.tipo, rendimento_pct: num0(f.rendimento_pct), umidade_pct: num0(f.umidade_pct), cor_srm: num0(f.cor_srm), fermentavel_pct: num0(f.fermentavel_pct, 100), quantidade_kg: null, etapa: ["GRAO", "OUTRO"].includes(f.tipo) ? "MOSTURA" : "FERVURA" }),
      () => adicionarItem("fermentaveis", { fermentavel_id: null, nome: "", tipo: "GRAO", rendimento_pct: 80, umidade_pct: 4, cor_srm: 2, fermentavel_pct: 100, quantidade_kg: null, etapa: "MOSTURA" }, true)),
    montarLinha: (item, ctx) => {
      const amostra = el("span", { class: "amostra ing-cor", "aria-hidden": "true" });
      const pct = el("span", { class: "ing-dado-val" });
      const pts = el("span", { class: "ing-dado-val" });
      const passoG = passo("passo_fermentavel_g", 250);
      const campo = { desabilitado: des, aoMudar: ctx.mudou };
      return {
        visual: amostra,
        // Linha pequena abaixo do nome: só a cor do malte, na unidade do perfil (EBC padrão). Pedido do responsável, 23/11/2026.
        sub: () => [item.cor_srm != null && item.cor_srm !== "" ? `${numeroBR(O.corParaTela(Number(item.cor_srm)), 1).replace(/,0$/, "")} ${O.unidadeCor()}` : null],
        // Clean: o tipo só quando não é grão (açúcar, extrato, fruta...) e a cor.
        subFicha: () => [item.tipo && item.tipo !== "GRAO" ? O.rotulo(O.TIPO_FERMENTAVEL, item.tipo) : null,
          item.cor_srm != null && item.cor_srm !== "" ? `${numeroBR(O.corParaTela(Number(item.cor_srm)), 1).replace(/,0$/, "")} ${O.unidadeCor()}` : null],
        refrescar: () => { amostra.style.background = corHexDeMalte(item.cor_srm ?? 0); },
        colunas: [
          el("div", { class: "ing-qtd" }, campoQuantidade(item, "quantidade_kg", { casas: 3, passo: passoG / 1000, passoTxt: `${numeroBR(passoG, 0)} g`, unidade: "kg", rotulo: "Qtd (kg)", desabilitado: des, aoMudar: (c) => mudou(c), roleta: { inicial: () => presetFermentavel(item, r) } })),
          dado("grist", pct, "d1"), dado("OG", pts, "d2")],
        detalhes: () => [
          rotular("Nome", campoTexto(item, "nome", { ...campo, rotulo: "Nome", max: 120 })),
          rotular("Tipo", campoSelect(item, "tipo", O.TIPO_FERMENTAVEL, { ...campo, rotulo: "Tipo" })),
          rotular("Etapa", campoSelect(item, "etapa", O.ETAPA_FERMENTAVEL, { ...campo, rotulo: "Etapa" })),
          rotular("Rendimento (% base seca)", campoNumero(item, "rendimento_pct", { ...campo, casas: 1, rotulo: "Rendimento (%)" })),
          rotular("Umidade (%)", campoNumero(item, "umidade_pct", { ...campo, casas: 1, rotulo: "Umidade (%)" })),
          rotular(`Cor (${O.unidadeCor()})`, campoNumero(item, "cor_srm", { ...campo, ...cor, casas: 1, rotulo: `Cor (${O.unidadeCor()})`, roleta: faixaCor(O.unidadeCor()) })),
          rotular("Fermentável (%) — torrado 40, lactose 0", campoNumero(item, "fermentavel_pct", { ...campo, casas: 0, rotulo: "Fermentável (%)" })),
          blocoFonte(fonteNaReceita(item, cat.fermentaveis, "fermentavel_id"), { classe: "largo" })],
        aoCalcular: (x) => {
          pct.textContent = `${numeroBR(x.pct_peso, 1)}%`;
          pts.textContent = `+${numeroBR(x.pontos_og, 0)}`;
          pts.title = `${numeroBR(x.pontos_og, 1)} pontos da OG (${numeroBR(x.pct_acucar, 0)}% do açúcar)`;
        },
      };
    },
  });

  const DA_IBU = new Set(["FERVURA", "PRIMEIRO_MOSTO", "WHIRLPOOL"]);     // etapas que entram no IBU
  const lupulos = secaoLinhas("lupulos", "Lúpulos", {
    iconeSecao: "lupulo", grafico: tempo.elemento,
    classe: "lup",
    vazio: "Nenhum lúpulo. Toque em “+” para adicionar.",
    // Total em destaque, como o kg dos fermentáveis (25/11/2026, pedido do responsável): gramas e IBU final.
    total: (res) => `${numeroBR(r.lupulos.reduce((s, h) => s + (Number(h.quantidade_g) || 0), 0), 0)} g · ${numeroBR(res.ibu, 0)} IBU`,
    destaque: true,
    // Sem botão "Chegar ao IBU" na seção (retirado em 23/11/2026, pedido do responsável): abre pelo número do IBU na barra.
    adicionar: botaoAdicionar("lupulos",
      (h) => adicionarItem("lupulos", { lupulo_id: h.id, nome: h.nome, forma: h.forma, alfa_pct: num0(h.alfa_pct), quantidade_g: null, etapa: "FERVURA", tempo_min: 60, dia: null }),
      () => adicionarItem("lupulos", { lupulo_id: null, nome: "", forma: "PELLET", alfa_pct: 5, quantidade_g: null, etapa: "FERVURA", tempo_min: 60, dia: null }, true)),
    montarLinha: (item, ctx) => {
      const ibu = el("span", { class: "ing-dado-val" });
      const gl = el("span", { class: "ing-dado-val" });
      const passoG = passo("passo_lupulo_g", 5);
      const campo = { desabilitado: des, aoMudar: ctx.mudou };
      const tempo = el("span", { class: "ing-tempo" });
      const desenharTempo = () => {
        if (["FERVURA", "WHIRLPOOL", "MOSTURA"].includes(item.etapa)) {
          preencher(tempo, campoNumero(item, "tempo_min", { ...campo, casas: 0, rotulo: "Tempo (min)", classe: "num curto", unidade: "min", roleta: { inicial: item.etapa === "WHIRLPOOL" ? 20 : 60 } }), el("span", { class: "sufixo", text: "min" }),
            item.etapa === "WHIRLPOOL" ? [campoNumero(item, "temperatura_c", { ...campo, casas: 0, rotulo: "Temperatura do whirlpool (°C)", classe: "num curto", unidade: "°C", placeholder: String(TEMPERATURA_WHIRLPOOL_PADRAO_C), roleta: FAIXAS_LUGAR.temp_whirlpool }), el("span", { class: "sufixo", text: "°C" })] : null);
        } else if (item.etapa === "DRY_HOP") {
          preencher(tempo, el("span", { class: "sufixo", text: "dia" }), campoNumero(item, "dia", { ...campo, casas: 0, rotulo: "Dia", classe: "num curto", unidade: "º dia" }));
        } else limpar(tempo);
      };
      desenharTempo();
      const etapa = campoSelect(item, "etapa", O.ETAPA_LUPULO, {
        desabilitado: des, rotulo: "Etapa", classe: "etapa",
        aoMudar: () => {
          if (item.etapa === "FERVURA" && item.tempo_min == null) item.tempo_min = 60;
          desenharTempo();
          ctx.mudou();
        },
      });
      return {
        // Sem a forma (pellet, flor...) na receita (25/11/2026, pedido do responsável): só o alfa. A forma segue no banco.
        sub: () => [item.alfa_pct != null ? `alfa ${numeroBR(item.alfa_pct, 1)}%` : null],
        // Clean: quando entra (o seletor fica na janela) e o alfa. Ex.: "Fervura 60 min · alfa 12,5%".
        subFicha: () => [quandoLupulo(item), item.alfa_pct != null ? `alfa ${numeroBR(item.alfa_pct, 1)}%` : null],
        colunas: [
          el("div", { class: "ing-quando" }, etapa, tempo),
          el("div", { class: "ing-qtd" }, campoQuantidade(item, "quantidade_g", { casas: 1, passo: passoG, passoTxt: `${numeroBR(passoG, 0)} g`, unidade: "g", rotulo: "Qtd (g)", desabilitado: des, aoMudar: (c) => mudou(c), roleta: { inicial: () => presetLupulo(item, r) } })),
          dado("IBU", ibu, "d1"), dado("g/L", gl, "d2")],
        detalhes: () => [
          rotular("Nome", campoTexto(item, "nome", { ...campo, rotulo: "Nome", max: 120 })),
          rotular("Alfa ácido (%)", campoNumero(item, "alfa_pct", { ...campo, casas: 1, rotulo: "Alfa (%)" })),
          blocoFonte(fonteNaReceita(item, cat.lupulos, "lupulo_id"), { classe: "largo" })],
        aoCalcular: (x) => {
          const conta = DA_IBU.has(item.etapa);
          ibu.textContent = conta ? numeroBR(x.ibu, 1) : "—";
          ibu.parentElement?.classList.toggle("sem-valor", !conta);      // Clean: no dry hop mostra o g/L no lugar
          ibu.title = conta ? "" : "Dry hop, mostura e envase não dão amargor no cálculo";
          gl.textContent = numeroBR(x.g_l, 1);
        },
      };
    },
  });

  /** Outros ingredientes (tabela): acrescenta e põe o foco no campo indicado da linha nova. */
  const adicionarLinhaTabela = (chave, item, focar) => {
    acao(() => { r[chave].push(item); secoes[chave](); mudou(); });
    if (abrirPassoDe[chave]) abrirPassoDe[chave](item, focar);          // Clean: abre a janela do item novo
    else editarCampo(document.querySelector(`[data-secao="${chave}"] tbody tr:last-child [aria-label="${focar}"]`));
  };

  // Leveduras (24/11/2026, pedido do responsável): a linha da receita só MOSTRA os valores (nome · tipo · forma ·
  // atenuação | quantidade e etapa); tudo se edita na janela do item, a mesma dos maltes e lúpulos.
  const qtdLevedura = O.quantidadeLevedura;
  /** Dados que a receita copia do cadastro da levedura (regra 5): nome, tipo, forma e atenuação média. */
  const copiaLevedura = (y) => ({
    levedura_id: y.id, nome: y.nome, tipo: y.tipo, forma: y.forma,
    atenuacao_pct: y.atenuacao_min_pct != null && y.atenuacao_max_pct != null ? (Number(y.atenuacao_min_pct) + Number(y.atenuacao_max_pct)) / 2 : num0(y.atenuacao_min_pct ?? y.atenuacao_max_pct, null),
  });
  /** Texto inicial da busca ao ligar uma levedura antiga ao cadastro: o código entre parênteses ("US-05") ou o nome
   *  sem "yeast"/"levedura" ("Nottingham Yeast" → "Nottingham"). */
  const buscaDaLevedura = (nome) => {
    const n = String(nome ?? "");
    const cod = n.match(/\(([A-Za-z]{1,4}[- ]?\d[\w/-]*)\)/);
    return cod ? cod[1] : n.replace(/\(.*?\)/g, " ").replace(/\b(yeast|levedura|fermento)\b/gi, " ").replace(/\s+/g, " ").trim();
  };
  /** Ligada a um cadastro que a pessoa enxerga (o catálogo ou um seu). */
  const ligadaAoCadastro = (item) => item.levedura_id != null && cat.leveduras.some((y) => y.id === item.levedura_id);
  const atenLevedura = (item) => (item.atenuacao_pct != null && item.atenuacao_pct !== "" ? `${numeroBR(Number(item.atenuacao_pct), 0)}% aten.` : null);
  const leveduras = secaoLinhas("leveduras", "Leveduras", {
    iconeSecao: "levedura",
    classe: "lev",
    editarAoAdicionar: false,
    vazio: "Nenhuma levedura (a FG fica igual à OG). Toque em “+” para adicionar.",
    total: () => "",
    adicionar: botaoAdicionar("leveduras", (y) => {
      adicionarItem("leveduras", { ...copiaLevedura(y), quantidade: 1, unidade: "PACOTE", etapa: "PRIMARIA" });
    }, () => adicionarItem("leveduras", { levedura_id: null, nome: "", tipo: "ALE", forma: "SECA", atenuacao_pct: 75, quantidade: 1, unidade: "PACOTE", etapa: "PRIMARIA" }, true)),
    montarLinha: (item, ctx) => {
      const campo = { desabilitado: des, aoMudar: ctx.mudou };
      return {
        sub: () => [item.tipo ? O.rotulo(O.TIPO_LEVEDURA, item.tipo) : null, item.forma ? O.rotulo(O.FORMA_LEVEDURA, item.forma) : null, atenLevedura(item)],
        subFicha: () => [item.forma ? O.rotulo(O.FORMA_LEVEDURA, item.forma) : null, atenLevedura(item)],
        // Na receita: só texto. Quantidade em destaque e a etapa embaixo.
        fixo: () => el("div", { class: "ing-fixo" },
          el("strong", { class: "ing-fixo-qtd", text: qtdLevedura(item) }),
          el("span", { class: "ing-fixo-sub", text: item.etapa ? O.rotulo(O.ETAPA_LEVEDURA, item.etapa) : "" })),
        // Na janela: quantidade (± de 1, roleta no comum para a unidade: 1 pacote, 11 g de seco, 100 mL de líquido) e unidade.
        colunas: [
          el("div", { class: "ing-qtd lev-qtd" },
            campoQuantidade(item, "quantidade", { casas: 1, passo: 1, passoTxt: "1", rotulo: "Quantidade", desabilitado: des, aoMudar: (c) => ctx.mudou(c),
              roleta: { min: 0, max: 1000, segmentos: [[10, 0.5], [200, 1], [1000, 10]], inicial: () => ({ G: 11, ML: 100, BILHOES_CELULAS: 200 })[item.unidade] ?? 1 } }),
            campoSelect(item, "unidade", O.UNIDADE_LEVEDURA, { ...campo, vazio: "—", rotulo: "Unidade" }))],
        detalhes: () => [
          rotular("Nome", campoTexto(item, "nome", { ...campo, rotulo: "Nome", max: 120 })),
          // Tipo (24/11/2026, pedido do responsável): vem do CADASTRO, não se escolhe à mão. Levedura ligada ao cadastro =
          // tipo fixo (copiado ao escolher). Sem ligação (importadas do Brewfather, item livre) o tipo fica no seletor
          // até a levedura ser ligada ao cadastro pelo botão abaixo.
          ligadaAoCadastro(item)
            ? el("div", { class: "campo-fixo-bloco" }, el("span", { text: "Tipo" }),
              el("span", { class: "campo-fixo", "aria-label": "Tipo", title: "Vem do cadastro da levedura", text: O.rotulo(O.TIPO_LEVEDURA, item.tipo) || "—" }))
            : rotular("Tipo", campoSelect(item, "tipo", O.TIPO_LEVEDURA, { ...campo, rotulo: "Tipo" })),
          rotular("Forma", campoSelect(item, "forma", O.FORMA_LEVEDURA, { ...campo, rotulo: "Forma" })),
          rotular("Atenuação (%)", campoNumero(item, "atenuacao_pct", { ...campo, casas: 0, rotulo: "Atenuação %" })),
          rotular("Etapa", campoSelect(item, "etapa", O.ETAPA_LEVEDURA, { ...campo, rotulo: "Etapa" })),
          leitura || !ctx.reabrir ? null : el("button", {
            type: "button", class: "secundario pequeno largo ligar-cadastro", "aria-haspopup": "dialog",
            text: ligadaAoCadastro(item) ? "Trocar por outra do cadastro" : "Ligar ao cadastro (tipo, forma e atenuação)",
            on: { click: () => abrirBusca({
              tipo: "leveduras", itens: cat.leveduras, atualId: item.levedura_id, texto: ligadaAoCadastro(item) ? "" : buscaDaLevedura(item.nome),
              titulo: "Levedura do cadastro",
              aoEscolher: (y) => { acao(() => { Object.assign(item, copiaLevedura(y)); mudou(); }); ctx.reabrir(); },
            }) },
          }),
          blocoFonte(fonteNaReceita(item, cat.leveduras, "levedura_id"), { classe: "largo" })],
        aoCalcular: () => {},
      };
    },
  });

  // ---------- inoculação (pitch rate) e starter, dentro da seção Leveduras (27/11/2026, pedido do responsável) ----------
  // Resumo tocável no pé da seção ("Precisa 214 bi · tem 173 bi" + % do ideal) e a JANELA (molde dos Parâmetros):
  // taxa (vazia = pela levedura e OG), fabricação da líquida (viabilidade), bi/g da seca, starter (agitador ou não),
  // volume (vazio = o menor que chega) e densidade do starter. Fica em extras.inoculacao (sem migração); o cálculo é o
  // inoculacao() do calculos.js. OG e volume: os medidos no lote, se houver; senão os planejados.
  const cfgInoc = () => {
    if (!r.extras || typeof r.extras !== "object") r.extras = {};
    if (!r.extras.inoculacao || typeof r.extras.inoculacao !== "object") r.extras.inoculacao = {};
    return r.extras.inoculacao;
  };
  const calcInoc = (res) => inoculacaoDaReceita(r, res);
  const bi = (x) => `${numeroBR(x, 0)} bi`;
  const litrosTxt = (l) => numeroBR(l, 2).replace(/,?0+$/, "");
  const SITUACAO_INOC = { OK: ["ok", "Na medida"], BAIXA: ["perto", "Um pouco abaixo"], MUITO_BAIXA: ["fora", "Abaixo"], ALTA: ["perto", "Acima"] };
  const METODO_STARTER = [["AGITADOR", "Agitador magnético"], ["AGITAR", "Sem agitador"]];
  /** Levedura que a sugestão "Usar N pacotes" muda: a única da primária com quantidade. */
  const levPrimaria = () => {
    const l = r.leveduras.filter((y) => (y.etapa ?? "PRIMARIA") === "PRIMARIA" && Number(y.quantidade) > 0);
    return l.length === 1 ? l[0] : null;
  };
  const qtdIdealTxt = (inoc) => {
    const y = levPrimaria();
    if (!y || inoc.quantidade_ideal == null) return null;
    return qtdLevedura({ ...y, quantidade: inoc.quantidade_ideal });
  };
  /** Dica curta do resumo: o que fazer para chegar ao ideal. */
  const dicaInoc = (inoc) => {
    if (inoc.desconhecida) return "Informe a quantidade em bi células para calcular";
    if (inoc.starter && inoc.starter.litros > 0) return `Starter de ${litrosTxt(inoc.starter.litros)} L · ${numeroBR(inoc.starter.dme_g, 0)} g de DME`;
    if (inoc.situacao === "OK" || inoc.situacao === "ALTA") return null;
    const ideal = qtdIdealTxt(inoc);
    if (inoc.seca) return ideal ? `Use ${ideal}` : null;
    const st = inoc.starter_sugerido_l ? `starter de ${litrosTxt(inoc.starter_sugerido_l)} L` : null;
    return [st ? `Faça um ${st}` : null, ideal ? `use ${ideal}` : null].filter(Boolean).join(" ou ").replace(/^use/, "Use") || null;
  };
  const contaLevedura = O.contaLevedura;
  /** Linha do resumo: a conta da levedura (uma só) ou o total (várias). */
  const origemResumo = (inoc) => {
    const itens = inoc.itens.filter((o) => o.base !== "VAZIA");
    if (itens.length === 1) return `Levedura: ${contaLevedura(itens[0], inoc)}`;
    return inoc.desconhecida ? `Levedura: ${itens.length} itens, um sem contagem` : `Levedura: ${itens.length} itens = ${bi(inoc.tem_bi)}`;
  };
  const pitchOrigem = el("span", { class: "pitch-origem" });
  const pitchLinha = el("span", { class: "pitch-linha" });
  const pitchDica = el("span", { class: "pitch-dica" });
  const pitchSelo = el("span", { class: "pitch-selo" });
  const bPitch = el("button", {
    type: "button", class: "pitch-resumo", "aria-haspopup": "dialog", title: "Calcular a inoculação e o starter",
    on: { click: () => abrirPitch() },
  },
  el("span", { class: "pitch-texto" }, el("span", { class: "pitch-rot", text: "Inoculação e starter" }), pitchLinha, pitchOrigem, pitchDica),
  pitchSelo, el("span", { class: "param-seta", "aria-hidden": "true", text: "›" }));
  function atualizarPitch(res) {
    const inoc = calcInoc(res);
    bPitch.hidden = !inoc;
    if (!inoc) return;
    const comStarter = inoc.starter && inoc.starter.litros > 0;
    pitchLinha.textContent = inoc.desconhecida && !inoc.tem_bi
      ? `Precisa ${bi(inoc.necessarias_bi)}`
      : `Precisa ${bi(inoc.necessarias_bi)} · ${comStarter ? "com o starter" : "tem"} ${bi(inoc.final_bi)}`;
    pitchOrigem.textContent = origemResumo(inoc);
    const dica = dicaInoc(inoc);
    pitchDica.textContent = dica ?? "";
    pitchDica.hidden = !dica;
    const [estado, texto] = SITUACAO_INOC[inoc.situacao] ?? ["", ""];
    pitchSelo.className = `pitch-selo estado-${estado || "nenhum"}`;
    pitchSelo.textContent = inoc.final_pct != null && !(inoc.desconhecida && !inoc.tem_bi) ? `${numeroBR(inoc.final_pct, 0)}%` : "—";
    bPitch.setAttribute("aria-label", `Inoculação e starter: ${pitchLinha.textContent}${texto ? ", " + texto.toLowerCase() : ""}. ${pitchOrigem.textContent}${dica ? ". " + dica : ""}`);
  }
  leveduras.append(bPitch);
  aoRecalcular.push((res) => { atualizarPitch(res); janelaPitch?.aoCalcular(res); });
  let janelaPitch = null;

  function abrirPitch() {
    if (document.querySelector("dialog.parametros-janela, dialog.lote-janela, dialog.pitch-janela")) return;
    const cfg = leitura ? { ...(r.extras?.inoculacao ?? {}) } : cfgInoc();
    const base = el("p", { class: "nota pitch-base" });
    const grade = el("div", { class: "param-grade pitch-grade" });
    const detalhe = el("div", { class: "pitch-detalhe", "aria-live": "polite" });
    const acoes = el("div", { class: "pitch-acoes" });
    const celula = (curto, ajuda, input, un, largo = false) => el("label", { class: largo ? "param param-largo" : "param" }, rotParam(curto, ajuda),
      el("span", { class: "param-valor" }, input, un ? el("span", { class: "unidade", text: un, "aria-hidden": "true" }) : null));
    const sgConv = { de: (x) => x, para: (v) => (v >= 900 ? v / 1000 : v > 2 && v < 200 ? 1 + v / 1000 : v) };
    let campos = {};
    const desenharGrade = () => {
      const inoc = calcInoc(calcularReceita(r));
      campos = {
        taxa: campoNumero(cfg, "taxa", { casas: 2, desabilitado: des, rotulo: "Taxa de inoculação (milhões de células por mL por °Plato)", classe: "num param-num",
          roleta: { min: 0.25, max: 3, passo: 0.05, inicial: () => calcInoc(calcularReceita(r))?.taxa_padrao ?? 0.75, vazio: "Automática" }, aoMudar: () => mudou(campos.taxa) }),
        bilhoes_g: campoNumero(cfg, "bilhoes_g", { casas: 0, desabilitado: des, rotulo: "Células da levedura seca (bilhões por grama)", classe: "num param-num",
          roleta: { min: 4, max: 25, passo: 1, inicial: 15, vazio: "Usar 15" }, aoMudar: () => mudou(campos.bilhoes_g) }),
        bilhoes_ml: campoNumero(cfg, "bilhoes_ml", { casas: 1, desabilitado: des, rotulo: "Células da lama (bilhões por mL)", classe: "num param-num",
          roleta: { min: 0.2, max: 3, passo: 0.1, inicial: 1, vazio: "Usar 1" }, aoMudar: () => mudou(campos.bilhoes_ml) }),
        starter_l: campoNumero(cfg, "starter_l", { casas: 2, desabilitado: des, rotulo: "Volume do starter (L)", classe: "num param-num",
          roleta: { min: 0.25, max: 5, passo: 0.25, inicial: () => calcInoc(calcularReceita(r))?.starter_sugerido_l || 1, vazio: "Usar a sugestão" }, aoMudar: () => mudou(campos.starter_l) }),
        starter_sg: campoNumero(cfg, "starter_sg", { casas: 3, ...sgConv, desabilitado: des, rotulo: "Densidade do starter", classe: "num param-num", placeholder: "1,036",
          roleta: { min: 1.02, max: 1.05, passo: 0.002, inicial: 1.036, vazio: "Usar 1,036" }, aoMudar: () => mudou(campos.starter_sg) }),
      };
      // Só lama (sem pacote líquido): a data é a da coleta do fermento, não a de fabricação.
      const soLama = inoc?.lama && !inoc.itens.some((o) => o.base === "LIQUIDA");
      const fab = el("input", {
        type: "date", value: cfg.fabricacao ?? "", disabled: des, "aria-label": soLama ? "Data de coleta da lama" : "Data de fabricação da levedura líquida",
        on: { change: (e) => { cfg.fabricacao = e.target.value || null; mudou(); } },
      });
      const metodo = campoSelect(cfg, "starter", METODO_STARTER, {
        desabilitado: des, vazio: "Sem starter", rotulo: "Starter",
        aoMudar: () => { desenharGrade(); mudou(); grade.querySelector('select[aria-label="Starter"]')?.focus({ preventScroll: true }); },
      });
      const comStarter = cfg.starter === "AGITADOR" || cfg.starter === "AGITAR";
      preencher(grade,
        celula("Taxa (M/mL/°P)", "Milhões de células por mL de mosto por °Plato. Vazio = automática: ale 0,75, lager 1,5; acima de OG 1,060, ale 1,0 e lager 2,0.", campos.taxa),
        inoc?.liquida ? (soLama
          ? celula("Coleta", "Data em que a lama foi coletada. A viabilidade cai cerca de 0,7% por dia. Vazio = fresca.", fab, null, true)
          : celula("Fabricação", "Data no pacote da levedura líquida (ou da coleta da lama). A viabilidade cai cerca de 0,7% por dia (100 bilhões de células por pacote na fabricação). Vazio = fresca.", fab, null, true)) : null,
        inoc?.lama ? celula("Lama", "Bilhões de células por mL de lama (fermento coletado de outra brassagem). Lama grossa e decantada: 1 a 2; com muito líquido ou trub, 0,5 ou menos. Vazio = 1.", campos.bilhoes_ml, "bi/mL") : null,
        inoc?.seca ? celula("Seca", "Bilhões de células por grama da levedura seca (sachê de 11,5 g). Os fabricantes garantem ao menos 5-6; a contagem costuma dar 10-20. Vazio = 15.", campos.bilhoes_g, "bi/g") : null,
        celula("Starter", "Agitador magnético: modelo de Kai Troester (Braukaiser). Sem agitador (agitar de vez em quando): curva de Chris White. Estimativa de um passo, com a levedura que a receita tem.", metodo, null, true),
        comStarter ? celula("Volume", "Volume final do starter. Vazio = o menor que chega ao número de células da receita.", campos.starter_l, "L") : null,
        comStarter ? celula("Densidade", "Densidade do mosto do starter. Vazio = 1,036 (cerca de 100 g de DME por litro).", campos.starter_sg) : null);
      atualizarCorpo(calcularReceita(r));
    };
    function atualizarCorpo(res) {
      const inoc = calcInoc(res);
      if (!inoc) { preencher(base, "Sem levedura na fermentação primária."); preencher(detalhe); preencher(acoes); return; }
      const tipo = inoc.tipo === "LAGER" ? "lager" : "ale";
      preencher(base, [`OG ${numeroBR(inoc.og, 3)} (${numeroBR(inoc.plato, 1)} °P)`, `${numeroBR(inoc.litros, 1)} L`, tipo,
        inoc.liquida ? `viabilidade ${numeroBR(inoc.viabilidade_pct, 0)}%${inoc.dias != null ? ` (${inoc.dias} ${inoc.dias === 1 ? "dia" : "dias"})` : ""}` : null].filter(Boolean).join(" · "));
      if (campos.taxa) campos.taxa.placeholder = numeroBR(inoc.taxa_padrao, 2);
      if (campos.starter_l) campos.starter_l.placeholder = inoc.starter_sugerido_l ? numeroBR(inoc.starter_sugerido_l, 2) : "—";
      if (campos.bilhoes_g) campos.bilhoes_g.placeholder = "15";
      if (campos.bilhoes_ml) campos.bilhoes_ml.placeholder = "1";
      const st = inoc.starter;
      // De onde vem a levedura da receita: uma conta por item (quantidade × células por unidade × viabilidade).
      const origens = inoc.itens.filter((o) => o.base !== "VAZIA").map((o) => el("div", { class: "pitch-origem-item" },
        el("span", { class: "pitch-origem-nome", text: o.nome || "Levedura" }),
        el("span", { class: "pitch-origem-conta", text: contaLevedura(o, inoc) })));
      const linhas = [...origens, linha("Levedura da receita", inoc.desconhecida && !inoc.tem_bi ? "—" : bi(inoc.tem_bi)),
        linha("Taxa sem starter", inoc.taxa_real != null && !inoc.desconhecida ? numeroBR(inoc.taxa_real, 2) : "—")];
      if (st && st.litros > 0) {
        linhas.push(
          linha("DME no starter", `${numeroBR(st.dme_g, 0)} g + ${numeroBR(st.agua_l, 2)} L de água`),
          linha("O starter cresce", `+${bi(st.crescimento_bi)} → ${bi(st.final_bi)}`),
          linha("Taxa com o starter", st.taxa != null ? numeroBR(st.taxa, 2) : "—"));
      }
      const avisos = [];
      if (inoc.desconhecida) avisos.push("Slant, cultura ou seca em mL: informe a quantidade em “bi células” na levedura para contar.");
      else if (st && inoc.starter_sugerido_l === null) avisos.push("Um starter só não chega: faça em duas etapas ou use mais levedura.");
      if (st && inoc.seca && !inoc.liquida) avisos.push("Levedura seca costuma ir sem starter: mais um sachê sai mais barato.");
      preencher(detalhe, ...linhas, ...avisos.map((a) => el("p", { class: "nota pitch-aviso", text: a })));
      const y = levPrimaria();
      const ideal = inoc.quantidade_ideal;
      const usar = !leitura && y && ideal != null && Number(y.quantidade) !== ideal && !(st && st.litros > 0)
        ? el("button", { type: "button", class: "secundario pequeno pitch-usar", text: `Usar ${qtdLevedura({ ...y, quantidade: ideal })}`,
          on: { click: () => acao(() => { y.quantidade = ideal; secoes.leveduras(); mudou(); }) } })
        : null;
      preencher(acoes, usar);
    }
    desenharGrade();
    const j = abrirJanelaCampos({
      classe: "pitch-janela", titulo: "Inoculação e starter", iconeNome: "levedura",
      corpo: [base, grade, detalhe, acoes],
      resultados: (res) => {
        const inoc = calcInoc(res);
        if (!inoc) return [["Precisa", "—"], ["Tem", "—"], ["Do ideal", "—"]];
        const comSt = inoc.starter && inoc.starter.litros > 0;
        const sem = inoc.desconhecida && !inoc.tem_bi;
        return [["Precisa", bi(inoc.necessarias_bi)], [comSt ? "Com o starter" : "Tem", sem ? "—" : bi(inoc.final_bi)],
          ["Do ideal", sem || inoc.final_pct == null ? "—" : `${numeroBR(inoc.final_pct, 0)}%`]];
      },
      aoFechar: () => {
        janelaPitch = null;
        // Nada escolhido: não deixa um objeto vazio em extras.
        if (r.extras?.inoculacao && !Object.values(r.extras.inoculacao).some((v) => v != null && v !== "")) delete r.extras.inoculacao;
        atualizarPitch(calcularReceita(r));
        if (bPitch.isConnected) bPitch.focus({ preventScroll: true });
      },
    });
    janelaPitch = { aoCalcular: (res) => { j.aoCalcular(res); atualizarCorpo(res); } };
  }

  /** Solução de sulfato de zinco do cervejeiro (fica no aparelho, como o fator do refratômetro). */
  const solucaoZn = {
    get gramas() { return preferencias.solucao_zinco?.gramas ?? SOLUCAO_ZINCO_PADRAO.gramas; },
    set gramas(v) { preferencias.solucao_zinco = { ml: this.ml, gramas: v }; salvarPreferencias(); },
    get ml() { return preferencias.solucao_zinco?.ml ?? SOLUCAO_ZINCO_PADRAO.ml; },
    set ml(v) { preferencias.solucao_zinco = { gramas: this.gramas, ml: v }; salvarPreferencias(); },
  };
  const textoSolucaoZn = () => (concentracaoSolucao(solucaoZn)
    ? `${numeroBR(solucaoZn.gramas, solucaoZn.gramas < 1 ? 2 : Number.isInteger(solucaoZn.gramas) ? 0 : 1)} g completado até ${numeroBR(solucaoZn.ml, 0)} mL (${numeroBR(concentracaoSolucao(solucaoZn) * 1000, 1)} mg/mL)`
    : "solução sem números");
  /** "0,028 g = 2,8 mL da solução"; null sem quantidade ou sem solução. */
  const mlZnTxt = (gramas) => { const ml = mlDaSolucao(gramas, solucaoZn); return Number(gramas) > 0 && ml != null ? `${numeroBR(ml, ml < 10 ? 1 : 0)} mL` : null; };

  /** Faixa da roleta do sal (zinco, ascórbico), com a dose usual nos litros da água certa; null = a faixa padrão. */
  function faixaSalDe(x, etapa) {
    const f = faixaSal(x.sal, {});
    if (!f) return null;
    return { ...f, inicial: () => {
      const v = calcularReceita(r).volumes;
      return faixaSal(x.sal, { litrosAgua: etapa === "LAVAGEM" ? v.agua_lavagem_l : v.agua_mostura_l, litrosTotal: v.agua_total_l }).inicial;
    } };
  }

  // ---------- água: base, alvo, sais e perfil final (diluição fora da tela desde 24/11/2026) ----------
  function secaoAgua() {
    // Sais separados: os da mostura vão na água da mostura, os da lavagem na água de lavagem (perfis calculados à parte).
    const grupos = Object.fromEntries(["MOSTURA", "LAVAGEM"].map((etapa) => [etapa, { corpo: el("tbody"), nota: el("p", { class: "nota agua-solucao-nota", hidden: true }) }]));
    const desenharSais = () => {
      for (const [etapa, g] of Object.entries(grupos)) {
        const zn = r.sais.filter((x) => etapaSal(x) === etapa && x.sal === "SULFATO_ZINCO" && Number(x.gramas) > 0);
        preencher(g.nota, zn.length ? `Sulfato de zinco: ${zn.map((x) => `${numeroBR(Number(x.gramas), 3)} g = ${mlZnTxt(x.gramas) ?? "—"}`).join(" · ")} da solução (${textoSolucaoZn()}; mude em Ferramentas → Solução de zinco).` : null);
        g.nota.hidden = !zn.length;
        limpar(g.corpo);
        const lista = r.sais.filter((x) => etapaSal(x) === etapa);
        if (!lista.length) g.corpo.append(el("tr", {}, el("td", { colspan: 3, class: "nota", text: "Nenhum sal." })));
        for (const x of lista) {
          g.corpo.append(el("tr", {},
            el("td", { dataset: { rotulo: "Sal" } }, comRotulo(campoSelect(x, "sal", O.SAL_AGUA, { aoMudar: () => { desenharSais(); mudou(); }, desabilitado: des }), "Sal")),
            el("td", { class: "num", dataset: { rotulo: "Gramas", unidade: "g" } }, comRotulo(campoNumero(x, "gramas", { casas: medidaSal(x.sal).casas, aoMudar: mudou, desabilitado: des,
              roleta: faixaSalDe(x, etapa) ?? undefined, rotulo: etapa === "MOSTURA" ? "Gramas na mostura" : "Gramas na lavagem" }), "Gramas")),
            leitura ? null : el("td", { class: "acoes-linha" },
              el("button", { type: "button", class: "icone perigo", title: "Remover", "aria-label": "Remover sal", text: "×", on: { click: () => { r.sais.splice(r.sais.indexOf(x), 1); desenharSais(); mudou(); } } }))));
        }
      }
      atualizarResultados();
    };
    const novoSal = (etapa) => { r.sais.push({ sal: "GESSO", gramas: null, etapa }); desenharSais(); mudou(); };
    let ultimoRes = null;
    const lavagemIgualMostura = () => { if (copiarSaisParaLavagem(ultimoRes?.volumes)) { desenharSais(); mudou(); } };
    const tabelaSais = (etapa, extra) => el("div", {},
      el("div", { class: "titulo-linha" }, el("h5", {}, etapa === "MOSTURA" ? "Sais na mostura" : "Sais na lavagem", info(O.AJUDA_VOLUME.sais_agua)),
        leitura ? null : el("div", { class: "acoes-sais" }, extra, el("button", { type: "button", class: "secundario pequeno", text: etapa === "MOSTURA" ? "+ Sal na mostura" : "+ Sal na lavagem", on: { click: () => novoSal(etapa) } }))),
      el("div", { class: "tabela-rolagem" }, el("table", { class: "tabela editavel linha-unica" },
        el("thead", {}, el("tr", {}, ["Sal", "Gramas"].map((h, i) => el("th", { class: i ? "num" : "", text: h })), leitura ? null : el("th"))),
        grupos[etapa].corpo)),
      grupos[etapa].nota);

    const corpoAcidos = el("tbody");
    const desenharAcidos = () => {
      limpar(corpoAcidos);
      if (!r.acidos.length) corpoAcidos.append(el("tr", {}, el("td", { colspan: 3, class: "nota", text: "Nenhum ácido." })));
      r.acidos.forEach((x, i) => corpoAcidos.append(el("tr", {},
        el("td", { dataset: { rotulo: "Ácido" } }, comRotulo(campoSelect(x, "acido", O.ACIDO, { aoMudar: mudou, desabilitado: des }), "Ácido")),
        el("td", { class: "num", dataset: { rotulo: "mL", unidade: "mL" } }, comRotulo(campoNumero(x, "ml", { casas: 1, aoMudar: mudou, desabilitado: des }), "mL")),
        leitura ? null : el("td", { class: "acoes-linha" },
          el("button", { type: "button", class: "icone perigo", title: "Remover", "aria-label": "Remover ácido", text: "×", on: { click: () => { r.acidos.splice(i, 1); desenharAcidos(); mudou(); } } })))));
      atualizarResultados();
    };
    const caixaPh = caixaPhMostura(desenharAcidos);

    // Volumes das duas águas: o cervejeiro informa; vazio = sugestão (aparece como texto de fundo do campo).
    const campoMostura = campoNumero(r, "agua_mostura_l", { casas: 1, aoMudar: mudou, desabilitado: des, rotulo: "Água da mostura (L)" });
    campoAguaMostura = campoMostura;
    const campoLavagem = campoNumero(r, "agua_lavagem_l", { casas: 1, aoMudar: mudou, desabilitado: des, rotulo: "Água de lavagem (L)" });
    const notaVolumes = el("p", { class: "nota largo", "aria-live": "polite" });
    aoRecalcular.push((res) => {
      const v = res.volumes;
      // Campo único no topo de cada bloco (24/11/2026): sem espaço para "(sugestão)"; o número de fundo (itálico) é a sugestão.
      campoMostura.placeholder = numeroBR(v.agua_mostura_sugerida_l, 1);
      campoLavagem.placeholder = numeroBR(v.agua_lavagem_sugerida_l, 1);
      campoMostura.title = `Sugestão: ${numeroBR(v.agua_mostura_sugerida_l, 1)} L`;
      campoLavagem.title = `Sugestão: ${numeroBR(v.agua_lavagem_sugerida_l, 1)} L`;
      const partes = [`Total ${numeroBR(v.agua_total_l, 1)} L`];
      if (v.relacao_agua_grao_l_kg != null) partes.push(`${numeroBR(v.relacao_agua_grao_l_kg, 1)} L/kg na mostura`);
      const informou = v.agua_mostura_informada || v.agua_lavagem_informada;
      const dif = v.agua_diferenca_l;
      const longe = informou && Math.abs(dif) >= 0.5;
      if (longe) partes.push(`necessária ${numeroBR(v.agua_necessaria_l, 1)} L: ${dif > 0 ? "sobram" : "faltam"} ${numeroBR(Math.abs(dif), 1)} L`);
      notaVolumes.classList.toggle("alerta", longe);
      notaVolumes.textContent = partes.join(" · ");
    });

    // Alcalinidade residual e sulfato/cloreto só na tabela do perfil (24/11/2026, pedido do responsável), em linhas
    // abaixo dos íons, para base, mostura, lavagem, panela e alvo; a leitura do SO₄/Cl fica no pé da tabela.
    const perfil = el("div", { class: "tabela-rolagem" });
    aoRecalcular.push((res) => {
      ultimoRes = res;
      preencher(perfil, tabelaPerfilAgua(res));
      for (const [etapa, g] of Object.entries(grupos)) {
        const zn = r.sais.filter((x) => etapaSal(x) === etapa && x.sal === "SULFATO_ZINCO" && Number(x.gramas) > 0);
        g.nota.hidden = !zn.length;
        if (zn.length) g.nota.textContent = `Sulfato de zinco: ${zn.map((x) => `${numeroBR(Number(x.gramas), 3)} g = ${mlZnTxt(x.gramas) ?? "—"}`).join(" · ")} da solução (${textoSolucaoZn()}; mude em Ferramentas → Solução de zinco).`;
      }
    });

    const sec = el("section", { class: "cartao", dataset: { secao: "agua" } },
      el("div", { class: "titulo-linha" }, tituloSecao("agua", "Água")),
      el("div", { class: "agua-perfis" },
        escolhaPerfilAgua("agua_origem", "Água de base", O.AJUDA_VOLUME.agua_origem, "— nenhuma —"),
        escolhaPerfilAgua("agua_alvo", "Perfil alvo", O.AJUDA_VOLUME.agua_alvo, "— sem alvo —")),
      // Cada água num bloco próprio, com tudo o que vai nela (litros, sais, ácido) e o que resulta dela.
      el("div", { class: "bloco-agua mostura" },
        el("div", { class: "bloco-agua-topo" }, el("h4", { class: "bloco-agua-titulo" }, "Água da mostura", info(O.AJUDA_VOLUME.agua_mostura_l)),
          el("label", { class: "bloco-agua-litros" }, campoMostura, el("span", { class: "sufixo", text: "L" }))),
        tabelaSais("MOSTURA"),
        el("div", { class: "titulo-linha" }, el("h5", {}, "Ácido na mostura", info(O.AJUDA_VOLUME.acidos)),
          leitura ? null : el("button", { type: "button", class: "secundario pequeno", text: "+ Ácido", on: { click: () => { r.acidos.push({ acido: "LATICO_88", ml: null }); desenharAcidos(); mudou(); } } })),
        el("div", { class: "tabela-rolagem" }, el("table", { class: "tabela editavel linha-unica" },
          el("thead", {}, el("tr", {}, ["Ácido", "mL"].map((h, i) => el("th", { class: i ? "num" : "", text: h })), leitura ? null : el("th"))),
          corpoAcidos)),
        caixaPh),
      el("div", { class: "bloco-agua lavagem" },
        el("div", { class: "bloco-agua-topo" }, el("h4", { class: "bloco-agua-titulo" }, "Água de lavagem", info(O.AJUDA_VOLUME.agua_lavagem_l)),
          el("label", { class: "bloco-agua-litros" }, campoLavagem, el("span", { class: "sufixo", text: "L" }))),
        tabelaSais("LAVAGEM",
          el("button", { type: "button", class: "secundario pequeno", text: "Igual à mostura", title: "Troca os sais da lavagem pelos da mostura, na proporção dos volumes", on: { click: lavagemIgualMostura } }))),
      el("h4", { text: "Total do dia" }),
      notaVolumes,
      el("h4", { text: "Perfil: mostura, lavagem e total" }),
      perfil);
    desenharSais();
    desenharAcidos();
    return sec;
  }

  // ---------- partes da água usadas pelos dois layouts (Completo e Clean) ----------
  /** Seletor do perfil da água (base ou alvo): grava a CÓPIA do cadastro (nome + íons), como a regra 5. */
  function escolhaPerfilAgua(chave, rot, ajuda, vazio) {
    const copiaPerfil = (a) => (a ? { nome: a.nome, ...Object.fromEntries(IONS.map((k) => [k, a[k] == null ? 0 : Number(a[k])])) } : null);
    const atual = r[chave];
    const s = el("select", {
      disabled: des, "aria-label": rot,
      on: { change: (e) => {
        const v = e.target.value;
        if (v === "__atual") return;
        r[chave] = v ? copiaPerfil(cat.aguas.find((x) => x.id === v)) : null;
        mudou();
      } },
    },
    el("option", { value: "", text: vazio, selected: !atual }),
    atual ? el("option", { value: "__atual", text: atual.nome ?? "Perfil", selected: true }) : null,
    ...gruposPerfilAgua(chave));
    const semBase = chave === "agua_origem" && !des && !cat.aguas.some((x) => x.dono);
    return el("label", {}, el("span", {}, rot, info(ajuda)), s,
      semBase ? el("span", { class: "nota agua-sem-base", text: "Nenhuma água sua. Cadastre em Cadastros → Águas." }) : null);
  }

  /** Base = só as águas que a pessoa cadastrou (a dela). Alvo = só os perfis do catálogo; a água de torneira de cidades
   *  estrangeiras do catálogo ("Torneira — …") não aparece em nenhum dos dois (não é a água de ninguém aqui nem um alvo). */
  function gruposPerfilAgua(chave) {
    const grupo = (rotulo, lista, prefixo) => (lista.length
      ? el("optgroup", { label: rotulo }, lista.map((x) => el("option", { value: x.id, text: prefixo ? x.nome.replace(prefixo, "") : x.nome })))
      : null);
    if (chave === "agua_origem") return [grupo("Minhas águas", cat.aguas.filter((x) => x.dono))];
    const catalogo = cat.aguas.filter((x) => !x.dono && !/^Torneira — /.test(x.nome));
    const porTipo = catalogo.filter((x) => /^Alvo — /.test(x.nome));
    return [grupo("Por tipo de cerveja", porTipo, /^Alvo — /), grupo("Catálogo", catalogo.filter((x) => !porTipo.includes(x)))];
  }

  /** Lavagem com a mesma concentração da mostura: cada sal da mostura × (água de lavagem ÷ água da mostura). */
  function copiarSaisParaLavagem(v) {
    if (!v || !(v.agua_mostura_l > 0)) return false;
    const fator = v.agua_lavagem_l / v.agua_mostura_l;
    r.sais = [...r.sais.filter((x) => etapaSal(x) === "MOSTURA"),
      ...r.sais.filter((x) => etapaSal(x) === "MOSTURA" && Number(x.gramas) > 0).map((x) => ({ sal: x.sal, gramas: Number((Number(x.gramas) * fator).toFixed(1)), etapa: "LAVAGEM" }))]
      .filter((x) => x.etapa !== "LAVAGEM" || x.gramas > 0);
    return true;
  }

  // pH estimado da mostura (24/11/2026, 2ª rodada pedida pelo responsável: "muito grande"): uma linha com rótulo,
  // número e selo do estado; escala fina de 5,0 a 5,8 embaixo (faixa boa 5,2–5,6, ideal 5,3–5,5). Sem fundo próprio
  // (fica no papel do bloco) e sem texto: a sugestão de ácido é só o botão com a quantidade. aoAcido = redesenha a
  // lista de ácidos de quem usa a caixa.
  function caixaPhMostura(aoAcido) {
    const caixaPh = el("div", { class: "ph-cartao", "aria-live": "polite", hidden: true });
    const posicaoPh = (ph) => `${(Math.min(1, Math.max(0, (ph - 5.0) / 0.8)) * 100).toFixed(1)}%`;
    aoRecalcular.push((res) => {
      const m = res.ph_mostura;
      caixaPh.hidden = !m;
      if (!m) { preencher(caixaPh); return; }
      const [estado, rotulo] = m.ph < 5.2 ? ["fora", "baixo"] : m.ph > 5.6 ? ["fora", "alto"] : m.ph >= 5.3 && m.ph <= 5.5 ? ["ideal", "ideal"] : ["perto", "aceitável"];
      caixaPh.className = `ph-cartao estado-${estado}`;
      const marca = el("span", { class: "ph-marca" });
      marca.style.left = posicaoPh(m.ph);
      const ml = Number(m.latico_88_ml.toFixed(1));
      preencher(caixaPh,
        el("div", { class: "ph-topo" },
          el("span", { class: "ph-rot" }, "pH da mostura", info(O.AJUDA_VOLUME.ph_mostura)),
          el("span", { class: "ph-valor", text: numeroBR(m.ph, 2) }),
          el("span", { class: "ph-estado", text: rotulo })),
        el("div", { class: "ph-escala", role: "img", "aria-label": `pH estimado ${numeroBR(m.ph, 2)}: ${rotulo}. Faixa boa 5,2 a 5,6; ideal 5,3 a 5,5.` },
          el("span", { class: "ph-trilho" }), marca),
        ml >= 0.1 && estado !== "ideal" && !leitura   // já ideal (5,3–5,5): sem botão (24/11/2026, pedido do responsável)
          ? el("button", { type: "button", class: "secundario pequeno ph-acido", text: `+ ${numeroBR(ml, 1)} mL de lático 88%`,
              title: `Leva o pH a ${numeroBR(m.alvo, 1)}`, on: { click: () => {
                const ja = r.acidos.find((x) => x.acido === "LATICO_88");
                if (ja) ja.ml = Number(((Number(ja.ml) || 0) + ml).toFixed(1)); else r.acidos.push({ acido: "LATICO_88", ml });
                aoAcido(); mudou();
              } } })
          : null);
    });
    return caixaPh;
  }

  // Alcalinidade residual e sulfato/cloreto só na tabela do perfil (24/11/2026, pedido do responsável), em linhas
  // abaixo dos íons, para base, mostura, lavagem, panela e alvo; a leitura do SO₄/Cl fica no pé da tabela.
  function tabelaPerfilAgua(res) {
    {
      const a = res.agua;
      if (!a) return null;
      const alvo = r.agua_alvo;
      const pAlvo = alvo ? perfilAgua({ origem: alvo, litros: 1 }) : null;
      const longe = (v, k) => alvo && Math.abs(v - Number(alvo[k] ?? 0)) > Math.max(15, 0.25 * Number(alvo[k] ?? 0));
      const nome = (longo, curto, ajuda) => el("td", {}, el("span", { class: "ion-longo", text: longo }), el("abbr", { class: "ion-curto", title: longo, text: curto }), ajuda ? info(ajuda) : null);
      const linhaIndice = (longo, curto, ajuda, valor) => el("tr", {}, nome(longo, curto, ajuda),
        [a.base, a.mostura, a.lavagem, a.panela, pAlvo].filter((p, i) => i < 4 || alvo).map((p) => el("td", { class: "num", text: valor(p) })));
      const so4cl = (p) => (p.sulfato_cloreto == null ? "—" : numeroBR(p.sulfato_cloreto, 2));
      const leituraSo4 = (p) => (p.sulfato_cloreto == null ? "—" : O.LEITURA_SO4_CL[leituraSulfatoCloreto(p.sulfato_cloreto)]);
      const colunas = alvo ? 6 : 5;
      return el("table", { class: "tabela perfil-agua" },
        el("thead", {}, el("tr", {}, [["Íon (ppm)", "ppm"], ["Base", "Base"], ["Mostura", "Most."], ["Lavagem", "Lav."], ["Total", "Total"], alvo ? ["Alvo", "Alvo"] : null].filter(Boolean)
          .map(([longo, curto], i) => el("th", { class: i ? "num" : "" }, el("span", { class: "ion-longo", text: longo }), el("abbr", { class: "ion-curto", title: longo, text: curto }))))),
        el("tbody", {}, IONS.map((k) => el("tr", {},
          nome(O.NOME_ION[k], O.SIMBOLO_ION[k]),
          el("td", { class: "num", text: numeroBR(a.base.ions[k], 0) }),
          el("td", { class: `num${longe(a.mostura.ions[k], k) ? " longe" : ""}`, text: numeroBR(a.mostura.ions[k], 0) }),
          el("td", { class: "num", text: numeroBR(a.lavagem.ions[k], 0) }),
          el("td", { class: `num${longe(a.panela.ions[k], k) ? " longe" : ""}`, text: numeroBR(a.panela.ions[k], 0) }),
          alvo ? el("td", { class: "num", text: numeroBR(Number(alvo[k] ?? 0), 0) }) : null))),
        el("tbody", { class: "perfil-indices" },
          linhaIndice("Alcalinidade residual (ppm)", "Alc. res.", O.AJUDA_VOLUME.alcalinidade_residual, (p) => numeroBR(p.alcalinidade_residual, 0)),
          linhaIndice("Sulfato/cloreto", "SO₄/Cl", O.AJUDA_VOLUME.sulfato_cloreto, so4cl),
          a.panela.zinco_ppm > 0 ? linhaIndice("Zinco (ppm)", "Zn", O.AJUDA_VOLUME.zinco, (p) => numeroBR(p.zinco_ppm ?? 0, 2)) : null),
        el("tfoot", {}, el("tr", {}, el("td", { colspan: colunas, class: "leitura-so4" },
          "Sulfato/cloreto: mostura ", el("b", { text: leituraSo4(a.mostura) }), " · total ", el("b", { text: leituraSo4(a.panela) })))));
    }
  }

  // ---------- Clean (25/11/2026, pedido do responsável): Água no molde dos fermentáveis ----------
  // Base e alvo numa linha (tocar = escolher). Depois DOIS blocos separados, cada um com a sua cor e os litros no topo
  // (tocar = roleta): Água da mostura (uma ficha por sal e por ácido: nome · o que ele põe na água │ quantidade, tocar
  // na quantidade = roleta; no nome = janela do item) com a escala do pH embaixo; Água de lavagem (fichas dos sais).
  // Abaixo da lavagem, a tabela curta da concentração final na água toda (íons em ppm, alvo, SO₄/Cl e alcalinidade
  // residual) e "Perfil completo ›" (a tabela de sempre, numa janela).
  const NOME_SAL = O.NOME_SAL;
  const NOME_ACIDO = { LATICO_88: "Ácido lático 88%", FOSFORICO_10: "Ácido fosfórico 10%", FOSFORICO_85: "Ácido fosfórico 85%" };

  /** Janela simples no molde da janela do item (topo com ×, corpo, pé com ações e Pronto). Devolve { fechar }. */
  function abrirJanelaAgua({ classe, titulo, sub = null, corpo, acoes = [], aoFechar, focar = null }) {
    let depois = null;
    const fechar = (fn = null) => { depois = typeof fn === "function" ? fn : null; if (d.open) d.close(); };
    const nome = el("strong", { class: "item-nome", text: titulo });
    const d = el("dialog", { class: `item-janela agua-janela ${classe}`, "aria-label": titulo },
      el("div", { class: "item-topo" }, el("div", { class: "item-titulo" }, nome, sub),
        el("button", { type: "button", class: "item-fechar", "aria-label": "Fechar", title: "Fechar", text: "×", on: { click: () => fechar() } })),
      el("div", { class: "item-corpo" }, corpo),
      el("div", { class: "item-acoes" }, acoes, el("button", { type: "button", class: "item-pronto", text: "Pronto", on: { click: () => fechar() } })));
    let roletaNoToque = false;
    d.addEventListener("pointerdown", () => { roletaNoToque = roletaAberta(); }, true);
    d.addEventListener("click", (e) => {
      if (e.target !== d || roletaNoToque) return;
      const b = d.getBoundingClientRect();
      if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) fechar();
    });
    d.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.defaultPrevented && e.target.matches?.("input") && !roletaAberta()) { e.preventDefault(); fechar(); }
    });
    d.addEventListener("cancel", (e) => { if (roletaAberta()) { e.preventDefault(); fecharRoleta(false); } });
    const aoTrocarRota = () => fechar();
    window.addEventListener("hashchange", aoTrocarRota);
    d.addEventListener("close", () => {
      window.removeEventListener("hashchange", aoTrocarRota);
      if (roletaAberta()) fecharRoleta(true);
      d.remove();
      aoFechar?.();
      depois?.();
    });
    document.body.append(d);
    d.showModal();
    if (focar && !leitura) editarCampo(focar);
    else d.querySelector(".item-fechar").focus({ preventScroll: true });
    return { fechar, nome };
  }

  function secaoAguaClean() {
    const ETAPA = { MOSTURA: "mostura", LAVAGEM: "lavagem" };
    let refrescos = [];          // (res) → escreve o que é calculado em cada linha (aporte do sal, efeito do ácido)
    let janelaAberta = null;     // (res) → atualiza a janela do item aberta
    let ultimoRes = null;
    const litrosDe = (res, etapa) => (etapa === "LAVAGEM" ? res.volumes.agua_lavagem_l : res.volumes.agua_mostura_l);
    const itensDe = (etapa) => [
      ...r.sais.filter((x) => etapaSal(x) === etapa).map((x) => ({ x, tipo: "sal" })),
      ...(etapa === "MOSTURA" ? r.acidos.map((x) => ({ x, tipo: "acido" })) : [])];
    const nomeDe = ({ x, tipo }) => (tipo === "sal" ? NOME_SAL[x.sal] ?? x.sal : NOME_ACIDO[x.acido] ?? x.acido);
    const qtdDe = ({ x, tipo }) => Number(tipo === "sal" ? x.gramas : x.ml);
    /** O que o sal põe nesta água: "+61 Ca · +147 SO₄ ppm"; zinco com 2 casas ("+0,45 Zn ppm", o SO₄ dele só se
     *  passar de 1 ppm); ácido ascórbico: "antioxidante" (na mostura, com o quanto baixa o pH). */
    const aporte = (x, litros, res = null) => {
      const t = SAIS[x.sal];
      const g = Number(x.gramas);
      if (!t || !(g > 0) || !(litros > 0)) return null;
      if (x.sal === "ACIDO_ASCORBICO") {
        const e = res && etapaSal(x) === "MOSTURA" ? efeitoNoPh(x, res) : null;
        return e ? `antioxidante · ${e}` : "antioxidante";
      }
      const partes = Object.entries(t).map(([ion, ppm]) => {
        const v = (ppm * g) / litros;
        if (ion === "zinco_ppm") return `+${numeroBR(v, 2)} Zn`;
        if (x.sal === "SULFATO_ZINCO" && v < 1) return null;
        return `+${numeroBR(v, 0)} ${O.SIMBOLO_ION[ion]}`;
      }).filter(Boolean);
      return `${partes.join(" · ")} ppm`;
    };
    /** Quanto o item (ácido ou sal ácido, como o ascórbico) baixa o pH da mostura, com os outros mantidos. */
    const efeitoNoPh = (x, res) => {
      const m = res.ph_mostura;
      if (!m) return null;
      const sem = calcularReceita({ ...r, sais: r.sais.filter((a) => a !== x), acidos: r.acidos.filter((a) => a !== x) }).ph_mostura?.ph;
      return sem == null ? null : `pH ${numeroBR(m.ph - sem, 2)}`;
    };
    /** Quanto o ácido baixa o pH da mostura (com os outros ácidos mantidos). */
    const efeitoAcido = (x, res) => {
      const m = res.ph_mostura;
      if (!m || !(Number(x.ml) > 0)) return null;
      const sem = r.acidos.length === 1 ? m.ph_sem_acido : calcularReceita({ ...r, acidos: r.acidos.filter((a) => a !== x) }).ph_mostura?.ph;
      return sem == null ? null : `pH ${numeroBR(m.ph - sem, 2)}`;
    };
    const descricao = (it, etapa, res) => (it.tipo === "sal" ? aporte(it.x, litrosDe(res, etapa), res) : efeitoAcido(it.x, res)) ?? (qtdDe(it) > 0 ? "" : "Toque para pôr a quantidade");
    const campoQtd = (it, etapa, rotulo) => {
      const sal = it.tipo === "sal";
      const md = sal ? medidaSal(it.x.sal) : { casas: 1, passo: 0.5, passoTxt: "0,5 mL" };
      return campoQuantidade(it.x, sal ? "gramas" : "ml", {
        casas: md.casas, passo: md.passo, passoTxt: md.passoTxt, unidade: sal ? "g" : "mL", desabilitado: des, aoMudar: (c) => mudou(c),
        roleta: sal ? faixaSalDe(it.x, etapa) ?? undefined : undefined,
        rotulo: rotulo ?? `${nomeDe(it)} ${etapa === "LAVAGEM" ? "na lavagem" : "na mostura"} (${sal ? "g" : "mL"})`,
      });
    };
    /** Quantidade por litro: g/L; abaixo de 0,1 g/L (zinco, ascórbico) em mg/L. */
    const porLitroTxt = (g, litros) => (g / litros < 0.1 ? `${numeroBR((g * 1000) / litros, g * 1000 / litros < 10 ? 1 : 0)} mg/L` : `${numeroBR(g / litros, 2)} g/L`);

    // ---- linha de um sal ou ácido (ficha) ----
    const linhaItem = (it, etapa) => {
      const sub = el("span", { class: "ing-sub" });
      const porLitro = el("span", { class: "ficha-valor2" });
      const li = el("li", { class: `ing ficha agua-item ${it.tipo}${it.tipo === "sal" && it.x.sal === "ACIDO_ASCORBICO" ? " acido" : ""}` },
        el("span", { class: "ing-cor ficha-ponto", "aria-hidden": "true" }),
        el("button", { type: "button", class: "ing-nome", "aria-haspopup": "dialog", "aria-label": `Detalhes de ${nomeDe(it)}`, on: { click: () => abrirItem(it, etapa) } },
          el("span", { class: "ing-nome-linha" }, el("strong", { class: "ing-nome-txt", text: nomeDe(it) })), sub),
        el("div", { class: "ficha-num" }, el("div", { class: "ing-qtd" }, campoQtd(it, etapa)), porLitro));
      li.addEventListener("click", (e) => { if (!e.target.closest("input, button, .ing-qtd")) abrirItem(it, etapa); });
      refrescos.push((res) => {
        sub.textContent = descricao(it, etapa, res);
        const litros = litrosDe(res, etapa);
        porLitro.textContent = it.tipo === "sal" && it.x.sal === "SULFATO_ZINCO" && mlZnTxt(qtdDe(it)) ? `${mlZnTxt(qtdDe(it))} solução`
          : it.tipo === "sal" && litros > 0 && qtdDe(it) > 0 ? porLitroTxt(qtdDe(it), litros) : "";
      });
      return li;
    };

    // ---- bloco de uma água: título e litros no topo, "+", fichas; mostura com o pH, lavagem com "Igual à mostura" ----
    const blocos = {};
    for (const etapa of ["MOSTURA", "LAVAGEM"]) {
      const m = etapa === "MOSTURA";
      const litros = campoNumero(r, m ? "agua_mostura_l" : "agua_lavagem_l", { casas: 1, aoMudar: mudou, desabilitado: des, rotulo: m ? "Água da mostura (L)" : "Água de lavagem (L)" });
      if (m) campoAguaMostura = litros;
      const sub = el("span", { class: "agua-bloco-sub" });
      const lista = el("ol", { class: "linhas-ing agua-itens" });
      const igual = m || leitura ? null : el("button", { type: "button", class: "agua-link agua-igual", text: "Igual à mostura",
        title: "Troca os sais da lavagem pelos da mostura, na proporção dos volumes",
        on: { click: () => acao(() => { if (copiarSaisParaLavagem(ultimoRes?.volumes)) { desenhar(); mudou(); } }) } });
      const no = el("div", { class: `agua-bloco ${ETAPA[etapa]}`, role: "group", "aria-label": m ? "Água da mostura" : "Água de lavagem" },
        el("div", { class: "agua-bloco-topo" },
          el("h4", { class: "agua-bloco-titulo" }, el("span", {}, el("span", { class: "agua-longo", text: m ? "Água da " : "Água de " }), m ? "mostura" : "lavagem"), sub),
          el("label", { class: "agua-bloco-litros" }, litros, el("span", { class: "sufixo", text: "L" })),
          leitura ? null : el("button", { type: "button", class: "adicionar", text: "+", title: "Adicionar",
            "aria-label": m ? "Adicionar sal ou ácido na mostura" : "Adicionar sal na lavagem", on: { click: () => abrirEscolha(etapa) } })),
        lista,
        m ? caixaPhMostura(() => desenhar()) : null,
        igual);
      blocos[etapa] = { no, lista, litros, sub, igual };
    }

    // ---- linha da base e do alvo ----
    const perfisNome = el("strong", { class: "ing-nome-txt" });
    const perfisSub = el("span", { class: "ing-sub" });
    const linhaPerfis = el("ol", { class: "linhas-ing passos agua-perfis-linha" },
      el("li", { class: "ing ficha passo" },
        el("button", { type: "button", class: "ing-nome", "aria-haspopup": "dialog", "aria-label": "Água de base e perfil alvo", on: { click: () => abrirPerfis() } },
          el("span", { class: "ing-nome-linha" }, perfisNome), perfisSub),
        el("span", { class: "agua-seta", "aria-hidden": "true", text: "›" })));
    linhaPerfis.addEventListener("click", (e) => { if (!e.target.closest("button")) abrirPerfis(); });
    const desenharPerfis = () => {
      perfisNome.textContent = r.agua_origem ? `Base: ${r.agua_origem.nome ?? "perfil"}` : "Sem água de base";
      perfisSub.textContent = r.agua_alvo ? `Alvo: ${r.agua_alvo.nome ?? "perfil"}` : "Sem perfil alvo";
    };
    function abrirPerfis() {
      if (document.querySelector("dialog.item-janela")) return;
      abrirJanelaAgua({ classe: "agua-perfis-janela", titulo: "Água de base e alvo",
        corpo: el("div", { class: "grade-form" },
          escolhaPerfilAgua("agua_origem", "Água de base", O.AJUDA_VOLUME.agua_origem, "— nenhuma —"),
          escolhaPerfilAgua("agua_alvo", "Perfil alvo", O.AJUDA_VOLUME.agua_alvo, "— sem alvo —")),
        aoFechar: () => { desenharPerfis(); atualizarResultados(); linhaPerfis.querySelector("button")?.focus({ preventScroll: true }); } });
    }

    // ---- concentração final (água toda do dia, todos os sais) ----
    const aviso = el("p", { class: "nota alerta agua-aviso", "aria-live": "polite", hidden: true });
    const corpoTotal = el("div", { class: "agua-total-corpo" });
    const total = el("div", { class: "agua-total" },
      el("div", { class: "agua-total-topo" },
        el("h4", { class: "agua-total-titulo" }, "Concentração final", info("Íons na água toda do dia (mostura + lavagem, com todos os sais), em ppm: o que chega à fervura.")),
        el("button", { type: "button", class: "agua-link", "aria-haspopup": "dialog", text: "Perfil completo ›", on: { click: () => abrirPerfil() } })),
      corpoTotal);
    const desenharTotal = (res) => {
      const a = res.agua;
      if (!a) { preencher(corpoTotal, el("p", { class: "nota", text: "Escolha a água de base ou ponha um sal." })); return; }
      const alvo = r.agua_alvo;
      const longe = (v, k) => alvo && Math.abs(v - Number(alvo[k] ?? 0)) > Math.max(15, 0.25 * Number(alvo[k] ?? 0));
      const pAlvo = alvo ? perfilAgua({ origem: alvo, litros: 1 }) : null;
      const t = a.panela;
      const leituraSo4 = t.sulfato_cloreto == null ? null : O.LEITURA_SO4_CL[leituraSulfatoCloreto(t.sulfato_cloreto)];
      preencher(corpoTotal,
        el("table", { class: "agua-total-tabela" },
          el("thead", {}, el("tr", {}, el("th", { scope: "col", text: "ppm" }),
            IONS.map((k) => el("th", { scope: "col" }, el("abbr", { title: O.NOME_ION[k], text: O.SIMBOLO_ION[k] }))))),
          el("tbody", {},
            el("tr", { class: "total" }, el("th", { scope: "row", text: "Total" }),
              IONS.map((k) => el("td", longe(t.ions[k], k) ? { class: "longe", title: "Longe do alvo", text: numeroBR(t.ions[k], 0) } : { text: numeroBR(t.ions[k], 0) }))),
            alvo ? el("tr", { class: "alvo" }, el("th", { scope: "row", text: "Alvo" }),
              IONS.map((k) => el("td", { text: numeroBR(Number(alvo[k] ?? 0), 0) }))) : null)),
        el("p", { class: "agua-total-indices" },
          el("span", {}, "SO₄/Cl ", el("b", { text: t.sulfato_cloreto == null ? "—" : numeroBR(t.sulfato_cloreto, 2) }),
            leituraSo4 ? ` ${leituraSo4}` : "", pAlvo?.sulfato_cloreto != null ? ` (alvo ${numeroBR(pAlvo.sulfato_cloreto, 2)})` : ""),
          el("span", {}, "Alc. residual ", el("b", { text: `${numeroBR(t.alcalinidade_residual, 0)} ppm` })),
          t.zinco_ppm > 0 ? el("span", { class: `agua-zinco ${leituraZinco(t.zinco_ppm) === "IDEAL" ? "ok" : leituraZinco(t.zinco_ppm) === "ACEITAVEL" ? "perto" : "fora"}` },
            "Zinco ", el("b", { text: `${numeroBR(t.zinco_ppm, 2)} ppm` }), ` ${O.LEITURA_ZINCO[leituraZinco(t.zinco_ppm)]}`, info(O.AJUDA_VOLUME.zinco)) : null));
    };
    function abrirPerfil() {
      if (document.querySelector("dialog.item-janela") || !ultimoRes) return;
      abrirJanelaAgua({ classe: "agua-perfil-janela", titulo: "Perfil da água",
        sub: el("span", { class: "item-sub", text: "Base, mostura, lavagem, total e alvo (ppm)" }),
        corpo: el("div", { class: "tabela-rolagem" }, tabelaPerfilAgua(ultimoRes) ?? el("p", { class: "nota", text: "Sem água de base nem sais." })) });
    }

    // ---- adicionar: escolher o sal (ou o ácido, na mostura) e abrir a janela já na quantidade ----
    function abrirEscolha(etapa) {
      if (document.querySelector("dialog.item-janela")) return;
      const opcoes = [
        ...O.SAL_AGUA.map(([v, rot]) => ({ tipo: "sal", v, rot, sub: O.USO_SAL[v] ?? Object.keys(SAIS[v]).map((k) => O.SIMBOLO_ION[k]).join(" + ") })),
        ...(etapa === "MOSTURA" ? O.ACIDO.map(([v, rot]) => ({ tipo: "acido", v, rot, sub: "baixa o pH da mostura" })) : [])];
      const janela = abrirJanelaAgua({ classe: "agua-escolha", titulo: etapa === "MOSTURA" ? "Adicionar na mostura" : "Adicionar na lavagem",
        corpo: el("ul", { class: "agua-opcoes" }, opcoes.map((o) => el("li", {},
          el("button", { type: "button", class: "agua-opcao", on: { click: () => {
            const x = o.tipo === "sal" ? { sal: o.v, gramas: null, etapa } : { acido: o.v, ml: null };
            acao(() => { (o.tipo === "sal" ? r.sais : r.acidos).push(x); desenhar(); mudou(); });
            janela.fechar(() => abrirItem({ x, tipo: o.tipo }, etapa, { editar: true }));
          } } }, el("strong", { text: o.rot }), el("span", { text: o.sub }))))),
        aoFechar: () => blocos[etapa].no.querySelector("button.adicionar")?.focus({ preventScroll: true }) });
    }

    // ---- janela do item: quantidade em destaque (±, roleta), o sal/ácido, o efeito ao vivo; Remover e Pronto ----
    function abrirItem(it, etapa, { editar = false } = {}) {
      if (document.querySelector("dialog.item-janela")) return;
      const { x, tipo } = it;
      const lista = tipo === "sal" ? r.sais : r.acidos;
      if (!lista.includes(x)) return;
      const efeito = el("p", { class: "agua-efeito", "aria-live": "polite" });
      const qtd = campoQtd(it, etapa, "Quantidade");
      const caixaQtd = el("div", { class: "ing-qtd" }, qtd);
      const caixaSolucao = el("div", { class: "agua-solucao" });
      // Dose em mL da solução: o MESMO x.gramas, pela conversão de/para do campo (1 casa em mL; gramas com 4 casas).
      let campoMl = null;
      const desenharSolucao = () => {
        if (tipo !== "sal" || x.sal !== "SULFATO_ZINCO") { preencher(caixaSolucao); caixaSolucao.hidden = true; campoMl = null; return; }
        caixaSolucao.hidden = false;
        const c = () => concentracaoSolucao(solucaoZn);
        campoMl = campoNumero(x, "gramas", { casas: 1, desabilitado: des || !c(), rotulo: "Dose em mL da solução", classe: "num qtd",
          de: (g) => mlDaSolucao(g, solucaoZn) ?? 0, para: (ml) => Number((gramasDaSolucao(ml, solucaoZn) ?? 0).toFixed(4)),
          roleta: { min: 0, max: 100, segmentos: [[10, 0.1], [30, 0.5], [100, 1]],
            inicial: () => { const v = calcularReceita(r).volumes; const g = faixaSal("SULFATO_ZINCO", { litrosTotal: v.agua_total_l }).inicial; return Number((mlDaSolucao(g, solucaoZn) ?? 0).toFixed(1)); } },
          aoMudar: () => mudou() });
        const campoSol = (k, rot, casas, faixa) => el("label", {}, el("span", { text: rot }),
          campoNumero(solucaoZn, k, { casas, rotulo: rot, desabilitado: des, roleta: faixa, aoMudar: () => { campoMl.disabled = des || !c(); receitaSol.textContent = textoSolucaoZn(); atualizarResultados(); } }));
        const receitaSol = el("span", { text: textoSolucaoZn() });
        preencher(caixaSolucao,
          el("div", { class: "item-rotulo-linha" }, el("span", { class: "item-rotulo", text: "Dose em mL da solução" }),
            info("A dose de sulfato de zinco não se pesa numa balança de cozinha. Dissolva uma quantidade que dá para pesar (ex.: 1 g) e complete com água até o volume (ex.: 100 mL); meça a dose em mL com uma seringa. Guarde a solução fechada, longe de crianças.")),
          el("div", { class: "agua-solucao-ml" }, campoMl, el("span", { class: "sufixo", text: "mL" })),
          el("details", { class: "agua-solucao-receita" }, el("summary", {}, "Solução: ", receitaSol),
            el("div", { class: "grade-form" },
              campoSol("gramas", "Sulfato de zinco (g)", 2, { min: 0.1, max: 50, segmentos: [[1, 0.05], [10, 0.5], [50, 1]], inicial: 1 }),
              campoSol("ml", "Completar até (mL)", 0, { min: 10, max: 1000, segmentos: [[100, 5], [1000, 50]], inicial: 100 })),
            el("p", { class: "nota", text: "A solução fica salva neste aparelho e vale para todas as receitas." })));
      };
      desenharSolucao();
      const escolha = campoSelect(x, tipo === "sal" ? "sal" : "acido", tipo === "sal" ? O.SAL_AGUA : O.ACIDO,
        { aoMudar: () => {
          janela.nome.textContent = nomeDe(it);
          // Cada sal tem a sua medida (zinco em milésimos de grama): o campo é refeito com as casas e a roleta dele.
          if (tipo === "sal") { preencher(caixaQtd, campoQtd(it, etapa, "Quantidade")); desenharSolucao(); }
          mudou();
        }, desabilitado: des, rotulo: tipo === "sal" ? "Sal" : "Ácido" });
      const janela = abrirJanelaAgua({
        classe: `agua-item-janela ${ETAPA[etapa]}`, titulo: nomeDe(it),
        sub: el("span", { class: "item-sub", text: etapa === "LAVAGEM" ? "Na água de lavagem" : "Na água da mostura" }),
        corpo: [
          el("div", { class: "item-principal" }, el("div", { class: "item-bloco" },
            el("div", { class: "item-rotulo-linha" }, el("span", { class: "item-rotulo", text: "Quantidade" })), caixaQtd), caixaSolucao),
          el("div", { class: "grade-form" }, el("label", {}, el("span", { text: tipo === "sal" ? "Sal" : "Ácido" }), escolha)),
          efeito],
        acoes: leitura ? [] : [el("button", { type: "button", class: "perigo pequeno", text: "Remover", on: { click: () => {
          acao(() => { lista.splice(lista.indexOf(x), 1); desenhar(); mudou(); });
          janela.fechar();
        } } })],
        aoFechar: () => {
          janelaAberta = null;
          desenhar();
          const k = itensDe(etapa).findIndex((y) => y.x === x);
          if (k >= 0) blocos[etapa].lista.querySelectorAll(":scope > li.ing button.ing-nome")[k]?.focus({ preventScroll: true });
        },
        focar: editar ? qtd.querySelector("input") : null,
      });
      janelaAberta = (res) => {
        if (tipo === "sal") {
          const g = Number(x.gramas);
          const qIn = caixaQtd.querySelector("input");
          if (qIn && document.activeElement !== qIn) qIn.value = Number.isFinite(g) && x.gramas != null ? numeroBR(g, medidaSal(x.sal).casas) : "";
          if (campoMl && document.activeElement !== campoMl) { const ml = mlDaSolucao(g, solucaoZn); campoMl.value = x.gramas != null && ml != null ? numeroBR(ml, 1) : ""; }
          const litros = litrosDe(res, etapa);
          const a = aporte(x, litros, res);
          let txt = a ? `Nesta água (${numeroBR(litros, 1)} L): ${a} · ${porLitroTxt(Number(x.gramas), litros)}` : "";
          const zn = res.agua?.panela?.zinco_ppm;
          if (a && x.sal === "SULFATO_ZINCO" && zn > 0) txt += ` · na água toda ${numeroBR(zn, 2)} ppm de zinco: ${O.LEITURA_ZINCO[leituraZinco(zn)]} (faixa 0,1–0,3)`;
          if (a && x.sal === "ACIDO_ASCORBICO" && etapa === "LAVAGEM") txt += " · na lavagem não entra no pH";
          efeito.textContent = txt;
        } else {
          const m = res.ph_mostura;
          const e = efeitoAcido(x, res);
          efeito.textContent = m ? `pH da mostura ${numeroBR(m.ph, 2)}${e ? ` (${e.replace("pH ", "")})` : ""}` : "";
        }
      };
      janelaAberta(calcularReceita(r));
    }

    // ---- seção ----
    const totalEl = el("span", { class: "total-secao destaque" });
    const sec = el("section", { class: "cartao agua-clean", dataset: { secao: "agua" } },
      el("div", { class: "titulo-linha" }, tituloSecao("agua", "Água", " ", totalEl)),
      linhaPerfis, blocos.MOSTURA.no, blocos.LAVAGEM.no, aviso, total);
    function desenhar() {
      refrescos = [];
      for (const etapa of ["MOSTURA", "LAVAGEM"]) {
        const itens = itensDe(etapa);
        preencher(blocos[etapa].lista, itens.length
          ? itens.map((it) => linhaItem(it, etapa))
          : el("li", { class: "nota ing-vazio", text: etapa === "MOSTURA" ? "Sem sais nem ácido." : "Sem sais." }));
      }
      if (blocos.LAVAGEM.igual) blocos.LAVAGEM.igual.hidden = !r.sais.some((s) => etapaSal(s) === "MOSTURA" && Number(s.gramas) > 0);
      desenharPerfis();
      atualizarResultados();
    }
    aoRecalcular.push((res) => {
      ultimoRes = res;
      const v = res.volumes;
      totalEl.textContent = `${numeroBR(v.agua_total_l, 1)} L`;
      for (const [etapa, b] of Object.entries(blocos)) {
        const sug = etapa === "MOSTURA" ? v.agua_mostura_sugerida_l : v.agua_lavagem_sugerida_l;
        b.litros.placeholder = numeroBR(sug, 1);
        b.litros.title = `Sugestão: ${numeroBR(sug, 1)} L`;
      }
      blocos.MOSTURA.sub.textContent = v.relacao_agua_grao_l_kg != null ? `${numeroBR(v.relacao_agua_grao_l_kg, 1)} L/kg` : "";
      blocos.LAVAGEM.sub.textContent = v.agua_lavagem_l > 0 ? "" : "sem lavagem";
      const informou = v.agua_mostura_informada || v.agua_lavagem_informada;
      const dif = v.agua_diferenca_l;
      aviso.hidden = !(informou && Math.abs(dif) >= 0.5);
      aviso.textContent = aviso.hidden ? "" : `Água necessária ${numeroBR(v.agua_necessaria_l, 1)} L: ${dif > 0 ? "sobram" : "faltam"} ${numeroBR(Math.abs(dif), 1)} L`;
      for (const f of refrescos) f(res);
      janelaAberta?.(res);
      desenharTotal(res);
    });
    secoes.aguaClean = desenhar;
    desenhar();
    return sec;
  }

  const agua = ficha ? null : secaoAgua();
  const aguaClean = ficha ? secaoAguaClean() : null;

  // Item do catálogo pode trazer etapa, unidade e dose em extras (enzimas Prodooze, 0013): ao adicionar entra na etapa
  // certa (ex.: mostura) e a roleta começa na dose para o malte/volume da receita (presetOutro do faixas.js).
  const doCatalogoOutro = (item) => (item.outro_id ? cat.outros.find((c) => c.id === item.outro_id) : null);
  const unidadeDoCatalogo = (item) => {
    const u = doCatalogoOutro(item)?.extras?.unidade;
    return O.UNIDADE_OUTRO.some(([v]) => v === u) ? u : null;
  };
  const outros = secaoLista("outros", "Outros ingredientes", {
    iconeSecao: "outros",
    vazio: "Nenhum.",
    colunas: [
      { r: "Nome", campo: txt("nome") },
      { r: "Tipo", campo: sel("tipo", O.TIPO_OUTRO) },
      { r: "Qtd", num: true, campo: (item) => num("quantidade", 2, { roleta: { inicial: () => (item.unidade === unidadeDoCatalogo(item) ? presetOutro(doCatalogoOutro(item)?.extras?.dose, r) : null)
        ?? ({ G: 5, KG: 0.5, ML: 5, L: 1 })[item.unidade] ?? 1 } })(item) },
      { r: "Unidade", campo: sel("unidade", O.UNIDADE_OUTRO) },
      { r: "Etapa", campo: sel("etapa", O.ETAPA_OUTRO) },
      { r: "Tempo (min)", num: true, campo: num("tempo_min", 0, { roleta: FAIXAS_LUGAR.tempo_outro }) },
    ],
    resumo: (o) => ({
      nome: String(o.nome ?? "").trim() || "(sem nome)",
      sub: juntar(o.etapa ? `${O.rotulo(O.ETAPA_OUTRO, o.etapa)}${n0(o.tempo_min, 0) ? ` ${n0(o.tempo_min, 0)} min` : ""}` : null),
      valor: o.quantidade != null ? `${n0(o.quantidade, 2)} ${O.rotulo(O.UNIDADE_OUTRO, o.unidade)}`.trim() : "—",
    }),
    adicionar: botaoAdicionar("outros",
      (o) => adicionarLinhaTabela("outros", { outro_id: o.id, nome: o.nome, tipo: o.tipo, quantidade: null, unidade: unidadeDoCatalogo({ outro_id: o.id }) ?? "G",
        etapa: O.ETAPA_OUTRO.some(([v]) => v === o.extras?.etapa) ? o.extras.etapa : "FERVURA", tempo_min: null }, "Qtd"),
      () => adicionarLinhaTabela("outros", { outro_id: null, nome: "", tipo: "OUTRO", quantidade: null, unidade: "G", etapa: "FERVURA", tempo_min: null }, "Nome")),
  });

  const botaoPasso = (chave, novo) => () => el("button", { type: "button", class: "adicionar", text: "+", title: "Adicionar passo", "aria-label": "Adicionar passo", on: { click: () => {
    const item = novo();
    acao(() => { r[chave].push(item); secoes[chave](); mudou(); });
    abrirPassoDe[chave]?.(item);                                          // Clean: abre a janela do passo novo
  } } });
  const mostura = secaoLista("mostura", "Mostura", {
    iconeSecao: "mostura",
    vazio: "Sem passos.",
    colunas: [
      // Passo = tipo (24/11/2026, pedido do responsável: o nome só repetia o tipo). Rampa com o número que ela tem (ou
      // teria) pela ordem; trocar o tipo renumera as outras. O nome gravado é o próprio rótulo (montarPayload).
      { r: "Passo", campo: (item, i) => {
        const antes = O.numerosRampa(r.mostura.slice(0, i)).filter(Boolean).length;
        const opcoes = O.TIPO_MOSTURA.map(([v, t]) => [v, v === "TEMPERATURA" ? `Rampa ${antes + 1}` : t]);
        const vista = { tipo: O.tipoPasso(item.tipo) };
        return campoSelect(vista, "tipo", opcoes, { desabilitado: des, rotulo: "Passo da mostura",
          aoMudar: () => { item.tipo = vista.tipo; secoes.mostura(); mudou(); } });
      } },
      { r: "Temp. (°C)", u: "°C", num: true, campo: num("temperatura_c", 1, { roleta: FAIXAS_LUGAR.temp_mostura }) },
      { r: "Tempo (min)", u: "min", num: true, campo: num("tempo_min", 0, { roleta: FAIXAS_LUGAR.tempo_mostura }) },
    ],
    linhaUnica: true,
    resumo: (p, i) => ({
      nome: O.rotuloPasso(r.mostura, i),
      valor: n0(p.temperatura_c) != null ? `${n0(p.temperatura_c)} °C` : "—",
      valor2: n0(p.tempo_min, 0) != null ? `${n0(p.tempo_min, 0)} min` : null,
    }),
    adicionar: botaoPasso("mostura", () => ({ nome: "", tipo: "TEMPERATURA", temperatura_c: 72, tempo_min: 10 })),
  });
  const fermentacao = secaoLista("fermentacao", "Fermentação", {
    iconeSecao: "fermentacao",
    vazio: "Sem passos.",
    colunas: [
      // Passo da lista controlada (O.PASSOS_FERMENTACAO); o nome gravado é o próprio rótulo.
      { r: "Passo", campo: (item) => campoSelect(item, "nome", O.opcoesPassoFermentacao(item.nome), { desabilitado: des,
        rotulo: "Passo da fermentação", vazio: String(item.nome ?? "").trim() ? undefined : "Escolher",
        aoMudar: mudou }) },
      { r: "Temp. (°C)", u: "°C", num: true, campo: num("temperatura_c", 1, { roleta: FAIXAS_LUGAR.temp_fermentacao }) },
      { r: "Dias", u: "dias", num: true, campo: num("dias", 0) },
    ],
    linhaUnica: true,
    resumo: (p, i) => ({
      nome: String(p.nome ?? "").trim() || `Passo ${i + 1}`,
      valor: n0(p.temperatura_c) != null ? `${n0(p.temperatura_c)} °C` : "—",
      valor2: n0(p.dias, 0) != null ? `${n0(p.dias, 0)} ${Number(p.dias) === 1 ? "dia" : "dias"}` : null,
    }),
    // 1º passo = Primária 19 °C 14 dias; os seguintes = Cold crash 2 °C 3 dias (o que o + já criava, agora com nome).
    adicionar: botaoPasso("fermentacao", () => (r.fermentacao.length
      ? { nome: "Cold crash", temperatura_c: 2, dias: 3 } : { nome: "Primária", temperatura_c: 19, dias: 14 })),
  });

  const notas = el("section", { class: "cartao", dataset: { secao: "notas" } }, tituloSecao("notas", "Notas"),
    el("textarea", { rows: 4, maxlength: 8000, disabled: des, value: r.notas ?? "", "aria-label": "Notas", on: { input: (e) => { r.notas = e.target.value; mudou(); } } }),
    // Fotos da brassagem: gravadas na hora no Storage (fora do Salvar e do desfazer); não vão na cópia "a partir de".
    blocoFotos({ receitaId: r.id, dono: r.dono, leitura }));

  // Brassagem: nº e data no título, OG/FG/volume real à vista; "Todos" abre a janela com o resto.
  const brassagem = el("section", { class: "cartao parametros", dataset: { secao: "brassagem" } },
    el("div", { class: "titulo-linha" }, tituloSecao("brassagem", "Brassagem (lote)", " ", loteExtra), bLote),
    loteResumo, loteMedido);

  // Parâmetros: os 3 números principais à vista (tocar = roleta no celular); "Todos" abre a janela com o resto.
  const lote = el("section", { class: "cartao parametros", dataset: { secao: "parametros" } },
    el("div", { class: "titulo-linha" }, tituloSecao("parametros", "Parâmetros", " ", equipResumo), bParametros),
    paramResumo);

  // Clean (K5): Notas em resumo (a Água tem seção própria no molde dos fermentáveis, 25/11/2026); o painel lateral
  // (Mais números, Volumes, Água) vai para os Parâmetros e o
  // Medido/Priming para a janela da Brassagem (o Lote saiu do resumo em 24/11/2026: usa o cartão da Brassagem).
  let resumos = null;
  if (ficha) {
    for (const b of [pNumeros, pVolumes, pAgua]) b.open = true;
    resumos = {
      agua: aguaClean,
      notas: secaoResumida("notas", "Notas e fotos", notas, () => {
        const t = String(r.notas ?? "").trim().replace(/\s+/g, " ");
        return [{ nome: t ? (t.length > 90 ? `${t.slice(0, 90)}…` : t) : "Sem notas", sub: "Notas e fotos da brassagem" }];
      }),
    };
  }

  conteudo.classList.add("com-vital");
  // Clean (K1): lote e data em cima (tocar = janela da Brassagem) com Relatório/Nova a partir desta/Informações/Excluir
  // em ícones NA MESMA LINHA (27/11/2026); o nome (campo sem moldura) abaixo só no computador: no celular ele fica na
  // barra do app, com o copo; estilo em cartão; Dados gerais saem da página. Parâmetros = o cartão de sempre (3 números e
  // "Todos ›"), 1º do corpo, logo abaixo dos números.
  const topo = ficha
    ? el("div", { class: "editor-topo topo-clean" }, el("div", { class: "topo-linha" }, metaTopo, acoesNome),
      nomeInput, estiloCampo, acoes)
    : el("div", { class: "editor-topo" }, el("div", { class: "nome-linha" }, nomeInput, botaoRelatorio), estiloCampo, acoes);
  const corpo = el("div", { class: "editor" },
    el("div", { class: "editor-corpo" },
      ...(resumos
        ? [inicio, lote, fermentaveis, lupulos, leveduras, mostura, fermentacao, resumos.agua, outros, brassagem, resumos.notas]
        : [inicio, lote, fermentaveis, lupulos, leveduras, agua, outros, mostura, fermentacao, brassagem, geral, notas])),
    ficha ? null : painel);
  // Mudar de campo fecha o passo do histórico (cada campo editado = um passo).
  for (const n of [topo, corpo]) {
    n.addEventListener("focusin", (e) => {
      if (t.timer) registrar();
      // Celular: depois que o teclado abre, o campo não pode ficar atrás da barra de números.
      if (window.matchMedia("(max-width: 640px)").matches && e.target.matches("input, select, textarea")) {
        setTimeout(() => manterAcimaDaBarra(e.target, vital.elemento), 350);
      }
    });
  }
  document.body.classList.add("no-editor");
  preencher(conteudo, barraApp, topo, msg, vital.lugar, corpo);
  marcarPendente();
  if (resAnterior) vital.atualizar(resAnterior, estiloAtual());     // desfazer/refazer: a barra mostra a diferença
  else atualizarResultados();
  montado = true;
  if (resAnterior) atualizarResultados("historico");
  atualizarFerramentas();
  if (!r.id && !leitura && !resAnterior && nomeInput.checkVisibility()) nomeInput.focus();
}

/** Quando o lúpulo entra, em texto (ficha do layout Clean): "Fervura 60 min", "Whirlpool 20 min a 80 °C", "Dry hop · dia 3". */
function quandoLupulo(h) {
  const etapa = O.rotulo(O.ETAPA_LUPULO, h.etapa);
  const n = (v) => v != null && v !== "" && Number.isFinite(Number(v));
  if (h.etapa === "DRY_HOP") return n(h.dia) ? `${etapa} · dia ${numeroBR(Number(h.dia), 0)}` : etapa;
  if (["FERVURA", "WHIRLPOOL", "MOSTURA"].includes(h.etapa) && n(h.tempo_min)) {
    const temp = h.etapa === "WHIRLPOOL" && n(h.temperatura_c) ? ` a ${numeroBR(Number(h.temperatura_c), 0)} °C` : "";
    return `${etapa} ${numeroBR(Number(h.tempo_min), 0)} min${temp}`;
  }
  return etapa;
}

/** Dá nome acessível ao campo da tabela (o cabeçalho da coluna). */
function comRotulo(n, rot) {
  if (n instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA)$/.test(n.tagName) && !n.getAttribute("aria-label")) n.setAttribute("aria-label", rot);
  return n;
}

const num0 = (v, padrao = 0) => (v === null || v === undefined ? padrao : Number(v));

/** Data sem hora ("2026-04-20") em dd/mm/aaaa, sem passar por fuso (new Date daria o dia anterior no Brasil). */
const dataDoDia = (d) => (d ? d.split("-").reverse().join("/") : "");

/** Linhas do que foi medido no lote, ao lado do planejado (vazio sem OG/FG medida). */
function linhasMedido(res, linha) {
  const m = res.medido;
  if (m.og == null && m.fg == null) return [];
  const pct = (v) => (v == null ? "—" : `${numeroBR(v, 0)}%`);
  return [
    m.og != null ? linha("OG medida", `${numeroBR(m.og, 3)} (plan. ${numeroBR(res.og, 3)})`) : null,
    m.fg != null ? linha("FG medida", `${numeroBR(m.fg, 3)} (plan. ${numeroBR(res.fg, 3)})`) : null,
    m.eficiencia_pct != null ? linha("Eficiência real", pct(m.eficiencia_pct)) : null,
    m.abv_pct != null ? linha("ABV real", `${numeroBR(m.abv_pct, 1)}%`) : null,
    m.atenuacao_pct != null ? linha("Atenuação aparente real", pct(m.atenuacao_pct)) : null,
  ].filter(Boolean);
}

/** Priming do lote (só com CO₂ desejado preenchido). */
function painelPriming(res, linha) {
  const p = res.priming;
  if (!p || p.gramas == null) return [];
  return [
    el("h4", { text: "Priming" }),
    linha(O.rotulo(O.ACUCAR_PRIMING, p.acucar), `${numeroBR(p.gramas, 0)} g`),
    linha("Por litro", `${numeroBR(p.g_por_litro, 2)} g/L`),
    el("p", { class: "nota", text: `Para ${numeroBR(p.litros, 1)} L; CO₂ que a cerveja já tem: ${numeroBR(p.co2_residual, 2)} vol (fermentou até ${numeroBR(p.temperatura_max_c, 0)} °C).` }),
  ];
}

/**
 * Problemas que impedem gravar: [{ texto, secao }]. `secao` = data-secao da parte do editor onde se corrige ("nome" =
 * o nome da receita), para a janela "A receita não foi salva" levar a pessoa até lá.
 */
function validar(r) {
  const p = [];
  const ponha = (secao, texto) => p.push({ secao, texto });
  if (!String(r.nome ?? "").trim()) ponha("nome", "Dê um nome à receita.");
  if (!(r.volume_lote_l > 0)) ponha("parametros", "Volume no fermentador deve ser maior que zero.");
  if (r.lote_numero != null && !(Number.isInteger(r.lote_numero) && r.lote_numero > 0)) ponha("brassagem", "Nº do lote: número inteiro maior que zero.");
  for (const [k, rot] of [["og_medida", "OG medida"], ["fg_medida", "FG medida"]]) {
    if (r[k] != null && !(r[k] >= 0.98 && r[k] <= 1.2)) ponha("brassagem", `${rot}: use densidade como 1,050 (ou 1050, ou 50).`);
  }
  if (r.volume_final_l != null && !(r.volume_final_l > 0)) ponha("brassagem", "Volume real deve ser maior que zero.");
  if (r.co2_alvo_vol != null && !(r.co2_alvo_vol > 0 && r.co2_alvo_vol <= 6)) ponha("brassagem", "CO₂ desejado: entre 0 e 6 volumes (ex.: 2,4).");
  if (r.agua_diluicao_pct != null && !(r.agua_diluicao_pct >= 0 && r.agua_diluicao_pct <= 100)) ponha("agua", "Diluição: de 0 a 100%.");
  if (r.agua_mostura_l != null && !(r.agua_mostura_l > 0 && r.agua_mostura_l <= 1000)) ponha("agua", "Água da mostura: maior que zero (ou deixe vazio para usar a sugestão).");
  if (r.agua_lavagem_l != null && !(r.agua_lavagem_l >= 0 && r.agua_lavagem_l <= 1000)) ponha("agua", "Água de lavagem: zero ou mais (0 = sem lavagem; vazio = sugestão).");
  if (r.agua_lavagem_l === 0 && (r.sais ?? []).some((x) => etapaSal(x) === "LAVAGEM")) ponha("agua", "Há sais na lavagem, mas a água de lavagem está em 0 L.");
  if ((r.sais ?? []).some((x) => !x.sal || !(x.gramas > 0))) ponha("agua", "Sais: escolha o sal e os gramas (> 0).");
  if ((r.acidos ?? []).some((x) => !x.acido || !(x.ml > 0))) ponha("agua", "Ácidos: escolha o ácido e os mL (> 0).");
  const falta = (lista, teste) => lista.some((x) => !teste(x));
  if (falta(r.fermentaveis, (f) => String(f.nome ?? "").trim() && f.quantidade_kg > 0 && f.rendimento_pct != null && f.cor_srm != null)) ponha("fermentaveis", "Fermentáveis: preencha nome, quantidade (> 0), rendimento e cor.");
  if (falta(r.lupulos, (h) => String(h.nome ?? "").trim() && h.quantidade_g > 0 && h.alfa_pct != null && (h.etapa !== "FERVURA" || h.tempo_min != null))) ponha("lupulos", "Lúpulos: preencha nome, quantidade (> 0), alfa e o tempo na fervura.");
  if (falta(r.leveduras, (y) => String(y.nome ?? "").trim() && (y.quantidade == null || y.quantidade > 0))) ponha("leveduras", "Leveduras: preencha o nome.");
  if (falta(r.outros, (o) => String(o.nome ?? "").trim() && o.quantidade > 0)) ponha("outros", "Outros: preencha nome e quantidade (> 0).");
  if (falta(r.mostura, (m) => m.temperatura_c != null && m.tempo_min != null)) ponha("mostura", "Mostura: preencha temperatura e tempo de cada passo.");
  if (falta(r.fermentacao, (f) => String(f.nome ?? "").trim() && f.temperatura_c != null && f.dias != null)) ponha("fermentacao", "Fermentação: escolha o passo e preencha temperatura e dias.");
  return p;
}

/** extras da receita como vão ao banco: o que já havia (ex.: brewfather_id) + inoculação sem campos vazios. */
function extrasParaGravar(extras) {
  const e = { ...(extras && typeof extras === "object" ? extras : {}) };
  if (e.inoculacao) {
    const i = Object.fromEntries(Object.entries(e.inoculacao).filter(([, v]) => v != null && v !== ""));
    if (Object.keys(i).length) e.inoculacao = i;
    else delete e.inoculacao;
  }
  return e;
}

function montarPayload(r, res) {
  const so = (obj, chaves) => Object.fromEntries(chaves.map((k) => [k, typeof obj[k] === "string" ? obj[k].trim() : obj[k] ?? null]));
  const arred = (v, c) => (Number.isFinite(v) ? Number(v.toFixed(c)) : null);
  return {
    ...so(r, ["id", "nome", "tipo", "autor", "estilo_id", "equipamento_id", "volume_lote_l", "eficiencia_pct", "fervura_min", "evaporacao_l_h",
      "perda_panela_l", "absorcao_grao_l_kg", "relacao_agua_grao_l_kg", "perda_tina_l", "temp_grao_c", "publica", "notas",
      "lote_numero", "data_brassagem", "og_medida", "fg_medida", "volume_final_l", "co2_alvo_vol", "priming_acucar",
      "agua_origem", "agua_alvo", "agua_diluicao_pct", "agua_mostura_l", "agua_lavagem_l"]),
    extras: extrasParaGravar(r.extras),
    sais: (r.sais ?? []).map((x) => ({ sal: x.sal, gramas: x.gramas, etapa: etapaSal(x) })),
    acidos: (r.acidos ?? []).map((x) => ({ acido: x.acido, ml: x.ml })),
    fervura_min: Math.round(r.fervura_min ?? 60),
    og_calc: arred(res.og, 4), fg_calc: arred(res.fg, 4), abv_calc_pct: arred(res.abv_pct, 2), ibu_calc: arred(res.ibu, 1), cor_srm_calc: arred(res.cor_srm, 1),
    fermentaveis: r.fermentaveis.map((x) => so(x, ["fermentavel_id", "nome", "tipo", "rendimento_pct", "umidade_pct", "cor_srm", "fermentavel_pct", "quantidade_kg", "etapa"])),
    lupulos: r.lupulos.map((x) => so(x, ["lupulo_id", "nome", "forma", "alfa_pct", "quantidade_g", "etapa", "tempo_min", "temperatura_c", "dia"])),
    leveduras: r.leveduras.map((x) => so(x, ["levedura_id", "nome", "tipo", "forma", "atenuacao_pct", "quantidade", "unidade", "etapa"])),
    outros: r.outros.map((x) => so(x, ["outro_id", "nome", "tipo", "quantidade", "unidade", "etapa", "tempo_min"])),
    mostura: r.mostura.map((x, i) => ({ ...so(x, ["tipo", "temperatura_c", "rampa_min", "volume_agua_l", "temperatura_infusao_c"]), nome: O.rotuloPasso(r.mostura, i), tempo_min: Math.round(x.tempo_min ?? 0) })),
    fermentacao: r.fermentacao.map((x) => so(x, ["nome", "temperatura_c", "temperatura_fim_c", "dias"])),
  };
}
