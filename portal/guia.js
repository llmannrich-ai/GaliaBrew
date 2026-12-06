// guia.js — janela do GUIA DO ESTILO (06/12/2026, pedido do responsável): o texto do Guia de Estilos BJCP 2021 em
// português (tradução oficial pt-BR do BJCP, tabela guia_estilos, migração 0014), aberto em tela cheia pelo botão de
// maximizar ao lado de cada estilo na busca de estilo e ao lado do estilo da receita.
// O texto vem do banco SÓ quando a janela abre (um estilo por vez, ~5-15 kB) e fica em memória na sessão.
// Termos do BJCP para usar o guia em app: dizer NA TELA que é usado com permissão, o copyright de 2021 e que a versão
// atual está em www.bjcp.org (ATRIBUICAO, no pé do texto). Texto só por textContent (el()), como todo o app.
import { el, preencher, carregando, numeroBR } from "./ui.js?v=20261206b";
import { sb } from "./estado.js?v=20261206b";
import { corHexDeSrm } from "./calculos.js?v=20261206b";
import * as O from "./opcoes.js?v=20261206b";
import { icone } from "./icones.js?v=20261206b";

export const ATRIBUICAO = "Guia de Estilos BJCP 2021, na tradução oficial para o português do Brasil (v1.1, 2023). " +
  "Copyright 2021, Beer Judge Certification Program, Inc. Usado com permissão do BJCP. " +
  "A versão mais atual do guia está em www.bjcp.org.";

// Ordem e nome das partes do texto de cada estilo (impressão geral vai em destaque, antes das faixas).
const SECOES = [
  ["aroma", "Aroma"], ["aparencia", "Aparência"], ["sabor", "Sabor"], ["sensacao_boca", "Sensação na boca"],
  ["comentarios", "Comentários"], ["historia", "História"], ["ingredientes", "Ingredientes"],
  ["comparacao", "Comparação de estilos"], ["inscricao", "Instruções para inscrição (concursos)"],
  ["exemplos", "Exemplos comerciais"],
];

// Atributos do estilo (tags do BJCP, em inglês no próprio guia): nomes da tabela "Referências de Atributos de Estilo"
// da tradução, sem os hífens (e com Europa Ocidental/Oriental na ordem certa: a tabela traz as duas trocadas).
const ATRIBUTOS = {
  "session-strength": "Teor alcoólico leve (< 4%)", "standard-strength": "Teor alcoólico padrão (4-6%)",
  "high-strength": "Teor alcoólico alto (6-9%)", "very-high-strength": "Teor alcoólico muito alto (> 9%)",
  "pale-color": "Cor clara", "amber-color": "Cor âmbar", "dark-color": "Cor escura",
  "top-fermented": "Alta fermentação (ale)", "bottom-fermented": "Baixa fermentação (lager)",
  "any-fermentation": "Qualquer fermentação", "wild-fermented": "Fermentação selvagem", "wild-fermentation": "Fermentação selvagem",
  lagered: "Condicionada a frio", aged: "Maturada",
  "british-isles": "Ilhas Britânicas", "western-europe": "Europa Ocidental", "central-europe": "Europa Central",
  "eastern-europe": "Europa Oriental", "north-america": "América do Norte", "south-america": "América do Sul", pacific: "Pacífico",
  "ipa-family": "Família das IPAs", "brown-ale-family": "Família das brown ales", "pale-ale-family": "Família das pale ales",
  "pale-lager-family": "Família das pale lagers", "pilsner-family": "Família das pilsners", "amber-ale-family": "Família das amber ales",
  "amber-lager-family": "Família das amber lagers", "dark-lager-family": "Família das dark lagers", "porter-family": "Família das porters",
  "stout-family": "Família das stouts", "bock-family": "Família das bocks", "strong-ale-family": "Família das strong ales",
  "wheat-beer-family": "Família das cervejas de trigo", "sour-ale-family": "Família das sour ales",
  "specialty-beer": "Cerveja de especialidade", "specialty-family": "Família de especialidade",
  "craft-style": "Era artesanal", "traditional-style": "Tradicional", "historical-style": "Histórica",
  malty: "Maltada", bitter: "Amarga", balanced: "Equilibrada", hoppy: "Lupulada", roasty: "Tostada", sweet: "Adocicada",
  smoke: "Defumada", sour: "Ácida", wood: "Madeira", fruit: "Fruta", spice: "Especiaria",
};

/** O estilo tem texto no guia? (catálogo BJCP 2021, código de categoria + letra; os locais X1-X5 não estão na tradução) */
export function temGuia(estilo) {
  return Boolean(estilo && (estilo.guia ?? "BJCP 2021") === "BJCP 2021" && /^\d{1,2}[A-Z]$/.test(String(estilo.codigo ?? "").trim().toUpperCase()));
}

const guardado = new Map();   // "guia|código" → promessa das linhas
function lerGuia(estilo) {
  const guia = estilo.guia ?? "BJCP 2021";
  const codigo = String(estilo.codigo).trim().toUpperCase();
  const chave = `${guia}|${codigo}`;
  if (!guardado.has(chave)) {
    const p = sb.from("guia_estilos").select("codigo,variante,tipo,nome,ordem,conteudo")
      .eq("guia", guia).in("codigo", [codigo, codigo.replace(/[A-Z]$/, "")]).order("ordem")
      .then(({ data, error }) => { if (error) throw error; return data ?? []; });
    p.catch(() => guardado.delete(chave));
    guardado.set(chave, p);
  }
  return guardado.get(chave);
}

const semAcento = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const faixaTxt = (a, b, casas, suf = "") => (a == null && b == null ? null
  : a != null && b != null && a !== b ? `${numeroBR(a, casas)} – ${numeroBR(b, casas)}${suf}` : `${numeroBR(a ?? b, casas)}${suf}`);
const numDoGuia = (t) => (t == null ? null : Number(String(t).replace(",", ".")));

/** Faixas: do catálogo (as mesmas da barra de números) no estilo; do texto do guia nas variantes (21B, 27A). */
function faixas(estilo, entrada) {
  const est = entrada?.conteudo?.estatisticas ?? {};
  const doGuia = entrada?.variante;
  const par = (k) => (est[k] ? est[k].map(numDoGuia) : [null, null]);
  const f = doGuia
    ? { og: par("og"), fg: par("fg"), abv: par("abv"), ibu: par("ibu"), srm: par("srm") }
    : { og: [estilo.og_min, estilo.og_max], fg: [estilo.fg_min, estilo.fg_max], abv: [estilo.abv_min_pct, estilo.abv_max_pct],
      ibu: [estilo.ibu_min, estilo.ibu_max], srm: [estilo.cor_srm_min, estilo.cor_srm_max] };
  const cor = f.srm[0] == null && f.srm[1] == null ? [null, null] : f.srm.map((x) => (x == null ? null : O.corParaTela(x)));
  const itens = [
    ["OG", faixaTxt(f.og[0], f.og[1], 3)], ["FG", faixaTxt(f.fg[0], f.fg[1], 3)], ["ABV", faixaTxt(f.abv[0], f.abv[1], 1, "%")],
    ["IBU", faixaTxt(f.ibu[0], f.ibu[1], 0)], [O.unidadeCor(), faixaTxt(cor[0], cor[1], 0)],
  ].filter(([, v]) => v);
  // Texto do guia quando as faixas variam por tipo (Saison) ou dependem do estilo base (especialidades).
  const nota = est.nota ?? null;
  const amostra = f.srm[0] != null && f.srm[1] != null
    ? `linear-gradient(to right, ${corHexDeSrm(f.srm[0])}, ${corHexDeSrm(f.srm[1])})` : null;
  return { itens, nota, amostra };
}

function blocoFaixas(estilo, entrada) {
  const { itens, nota, amostra } = faixas(estilo, entrada);
  if (!itens.length && !nota) return null;
  const barra = amostra ? el("div", { class: "guia-cor", "aria-hidden": "true" }) : null;
  if (barra) barra.style.background = amostra;
  return el("section", { class: "guia-faixas", "aria-label": "Faixas do estilo" },
    itens.length ? el("dl", { class: "guia-numeros" },
      itens.map(([r, v]) => el("div", { class: "guia-numero" }, el("dt", { text: r }), el("dd", { text: v })))) : null,
    barra,
    nota ? el("p", { class: "guia-nota-faixas", text: nota }) : null);
}

function blocoTexto(estilo, entrada) {
  const c = entrada.conteudo ?? {};
  const s = c.secoes ?? {};
  return [
    c.intro ? el("p", { class: "guia-intro", text: c.intro }) : null,
    s.impressao_geral ? el("section", { class: "guia-impressao" },
      el("h3", { text: "Impressão geral" }), el("p", { text: s.impressao_geral })) : null,
    blocoFaixas(estilo, entrada),
    SECOES.filter(([k]) => s[k]).map(([k, titulo]) =>
      el("section", { class: `guia-secao ${k}` }, el("h3", { text: titulo }), el("p", { text: s[k] }))),
    c.atributos?.length ? el("section", { class: "guia-secao atributos" },
      el("h3", { text: "Atributos do estilo" }),
      el("ul", { class: "guia-atributos" }, c.atributos.map((t) => el("li", { title: t, text: ATRIBUTOS[t] ?? t })))) : null,
    c.ultima_revisao ? el("p", { class: "guia-revisao", text: `Última revisão no guia: ${c.ultima_revisao}.` }) : null,
  ];
}

/**
 * Abre o guia do estilo em tela cheia.
 * aoEscolher(): botão "Usar este estilo" no pé (busca de estilo); atual: o estilo já é o da receita (só "Fechar").
 */
export function abrirGuiaEstilo(estilo, { aoEscolher = null, atual = false, botao = null } = {}) {
  if (document.querySelector("dialog.guia-janela")) return;
  const codigo = String(estilo.codigo ?? "").trim().toUpperCase();
  const idTitulo = `guia-titulo-${codigo || "x"}`;
  const fechar = () => { if (d.open) d.close(); };
  const faixaCor = el("span", { class: "guia-faixa-cor", "aria-hidden": "true" });
  if (estilo.cor_srm_min != null && estilo.cor_srm_max != null) {
    faixaCor.style.background = `linear-gradient(to bottom, ${corHexDeSrm(estilo.cor_srm_min)}, ${corHexDeSrm(estilo.cor_srm_max)})`;
  } else faixaCor.hidden = true;
  const linhaCat = el("span", { class: "guia-categoria", text: [codigo, estilo.categoria].filter(Boolean).join(" · ") });
  const corpo = el("div", { class: "guia-corpo", tabindex: "-1" }, carregando("Abrindo o guia…"));
  const usar = aoEscolher && !atual
    ? el("button", { type: "button", class: "guia-usar", text: "Usar este estilo", on: { click: () => { fechar(); aoEscolher(); } } }) : null;

  const d = el("dialog", { class: "guia-janela", "aria-labelledby": idTitulo, dataset: { codigo } },
    el("header", { class: "guia-cabeca" },
      faixaCor,
      el("div", { class: "guia-titulo" }, linhaCat, el("h2", { id: idTitulo, text: estilo.nome })),
      el("button", { type: "button", class: "item-fechar", "aria-label": "Fechar o guia", title: "Fechar", text: "×", on: { click: fechar } })),
    corpo,
    el("footer", { class: "guia-pe" },
      atual ? el("span", { class: "selo", text: "estilo da receita" }) : null,
      usar,
      el("button", { type: "button", class: usar ? "secundario guia-fechar" : "guia-fechar", text: "Fechar", on: { click: fechar } })));

  d.addEventListener("click", (e) => {
    if (e.target !== d) return;
    const b = d.getBoundingClientRect();
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) fechar();
  });
  window.addEventListener("hashchange", fechar);
  d.addEventListener("close", () => {
    window.removeEventListener("hashchange", fechar);
    d.remove();
    if (botao?.isConnected) botao.focus({ preventScroll: true });
  });
  document.body.append(d);
  d.showModal();

  const carregar = () => {
    preencher(corpo, carregando("Abrindo o guia…"));
    if (!temGuia(estilo)) { mostrar([]); return; }
    lerGuia(estilo).then(mostrar, () => {
      preencher(corpo, el("div", { class: "guia-aviso" },
        el("p", { text: "Não foi possível abrir o guia agora. Confira a internet." }),
        el("button", { type: "button", class: "secundario", text: "Tentar de novo", on: { click: carregar } })));
    });
  };

  function mostrar(linhas) {
    const categoria = linhas.find((x) => x.tipo === "CATEGORIA");
    const doEstilo = linhas.filter((x) => x.tipo === "ESTILO");
    if (!doEstilo.length) {
      preencher(corpo,
        el("div", { class: "guia-aviso" },
          el("p", { text: estilo.dono ? "Estilo cadastrado por você: não tem texto do guia BJCP." : "O texto deste estilo não está na tradução do guia." })),
        blocoFaixas(estilo, null));
      return;
    }
    // Estilos com variantes (21B Specialty IPA, 27A Historical Beer): o texto geral (se houver) e um seletor das
    // variantes; abre na variante que o nome do estilo cita (ex.: "Belgian IPA"), senão no geral/na 1ª.
    const geral = doEstilo.find((x) => !x.variante);
    const variantes = doEstilo.filter((x) => x.variante);
    const nomeEst = semAcento(estilo.nome);
    let escolhida = variantes.find((v) => nomeEst.includes(semAcento(v.variante))) ?? geral ?? variantes[0];
    const area = el("div", { class: "guia-texto" });
    const desenhar = () => preencher(area, blocoTexto(estilo, escolhida));
    let seletor = null;
    if (variantes.length) {
      const opcoes = [...(geral ? [geral] : []), ...variantes];
      seletor = el("div", { class: "guia-variantes", role: "group", "aria-label": "Tipos dentro do estilo" },
        opcoes.map((v) => el("button", {
          type: "button", class: "guia-variante", "aria-pressed": String(v === escolhida), text: v.variante || "Geral",
          on: { click: (e) => {
            escolhida = v;
            seletor.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === e.currentTarget)));
            desenhar();
            corpo.scrollTop = 0;
          } },
        })));
    }
    desenhar();
    preencher(corpo,
      seletor, area,
      categoria?.conteudo?.descricao ? el("details", { class: "guia-categoria-sobre" },
        el("summary", { text: `Sobre a categoria ${categoria.codigo}. ${categoria.nome}` }),
        el("p", { text: categoria.conteudo.descricao })) : null,
      el("p", { class: "guia-fonte" },
        el("span", { text: ATRIBUICAO }), " ",
        el("a", { href: "https://www.bjcp.org/bjcp-style-guidelines/", target: "_blank", rel: "noopener", text: "Abrir bjcp.org" })));
  }

  carregar();
  corpo.focus({ preventScroll: true });
}

/** Botão de maximizar (abre o guia). Rótulo para leitor de tela com o nome do estilo. */
export function botaoGuia(estilo, opcoes = {}) {
  const b = el("button", {
    type: "button", class: "guia-abrir", "aria-haspopup": "dialog",
    "aria-label": `Abrir o guia do estilo ${estilo.nome}`, title: "Guia do estilo (BJCP)",
    on: { click: (e) => { e.stopPropagation(); abrirGuiaEstilo(estilo, { ...opcoes, botao: b }); } },
  }, icone("expandir"));
  return b;
}
