// menu.js — menu lateral do portal: recolhível no computador, gaveta no celular.
// Ícones do icones.js; marca = logo "Gália" (menu de ícones: o livro da logo); arte do pé = ilustração do responsável por tema.
import { el } from "./ui.js?v=20261206a";
import { sessao, preferencias, salvarPreferencias } from "./estado.js?v=20261206a";
import { icone } from "./icones.js?v=20261206a";

const LARGURA_CELULAR = "(max-width: 959px)";
const LARGURA_EDITOR_ESTREITO = 1180;
// Tela média: o menu fica só com ícones, sem a pessoa escolher (o editor precisa da largura).
const LARGURA_COMPACTA = "(min-width: 960px) and (max-width: 1180px)";

const LINKS = [
  ["#/receitas", "Receitas", "receitas", "receitas"],
  ["#/cadastros/fermentaveis", "Cadastros", "cadastros", "malte"],
  ["#/ferramentas", "Ferramentas", "ferramentas", "ferramentas"],
  ["#/perfil", "Perfil", "perfil", "perfil"],
];

/** Marca do menu de ícones (recolhido / 960–1180 px): o livro da logo, o mesmo do ícone do app (27/11/2026; era o copinho). */
const marcaIcone = () => el("img", { class: "marca-icone", src: "icones/icone-180.png", alt: "", width: 180, height: 180, decoding: "async" });

/** Arte do pé do menu: a ilustração do responsável (lúpulo, espiga e livro), uma imagem por cor de tema, escolhida no CSS
 *  (background-image: só a do tema em uso é baixada). Decorativa. */
const arte = () => el("div", { class: "arte", "aria-hidden": "true" });

const casca = () => document.querySelector(".casca");

export function abrirMenu() {
  const c = casca();
  if (!c) return;
  c.classList.add("menu-aberto");
  document.body.classList.add("travado");
  for (const b of document.querySelectorAll(".abrir-menu")) b.setAttribute("aria-expanded", "true");
  c.querySelector(".lateral nav a.ativo, .lateral nav a")?.focus({ preventScroll: true });
}

export function fecharMenu() {
  document.body.classList.remove("travado");
  const c = casca();
  if (!c || !c.classList.contains("menu-aberto")) return;
  c.classList.remove("menu-aberto");
  for (const b of document.querySelectorAll(".abrir-menu")) b.setAttribute("aria-expanded", "false");
}

function rotuloRecolher(b, recolhido) {
  const t = recolhido ? "Expandir menu" : "Recolher menu";
  b.setAttribute("aria-expanded", String(!recolhido));
  b.setAttribute("aria-label", t);
  b.title = t;
}

function alternarRecolhido(e) {
  preferencias.menu_recolhido = !preferencias.menu_recolhido;
  salvarPreferencias();
  casca()?.classList.toggle("recolhido", preferencias.menu_recolhido);
  rotuloRecolher(e.currentTarget, preferencias.menu_recolhido);
}

/** Marca o item da rota atual. */
export function marcarMenu() {
  const rota = location.hash.split("/")[1] || "receitas";
  for (const a of document.querySelectorAll(".lateral nav a")) {
    const r = a.dataset.rota;
    const ativo = r === rota || (r === "receitas" && rota === "receita");
    a.classList.toggle("ativo", ativo);
    if (ativo) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
}

/** Estrutura da página logada: menu lateral + barra do celular + área de conteúdo (#conteudo). */
export function montarCasca({ sair }) {
  const nome = sessao.perfil?.nome || sessao.usuario?.email || "";
  const recolhido = Boolean(preferencias.menu_recolhido);

  const recolher = el("button", { type: "button", class: "recolher", "aria-controls": "menu-lateral", on: { click: alternarRecolhido } },
    icone("recolher"), el("span", { class: "rotulo", text: "Recolher" }));
  rotuloRecolher(recolher, recolhido);

  const lateral = el("aside", { class: "lateral", id: "menu-lateral" },
    el("div", { class: "lateral-topo" },
      el("a", { href: "#/receitas", class: "marca", title: "Gália", "aria-label": "Gália: receitas" }, marcaIcone(),
        el("img", { class: "marca-logo", src: "icones/logo-galia-escuro.png", alt: "", width: 538, height: 300, decoding: "async" })),
      el("button", { type: "button", class: "fechar-menu", "aria-label": "Fechar menu", title: "Fechar menu", on: { click: fecharMenu } }, icone("fechar"))),
    el("nav", { "aria-label": "Menu principal" },
      LINKS.map(([h, t, r, ic]) => el("a", { href: h, title: t, dataset: { rota: r } }, icone(ic), el("span", { class: "rotulo", text: t })))),
    arte(),
    el("div", { class: "quem" },
      el("span", { class: "avatar", "aria-hidden": "true", title: nome, text: (nome.trim()[0] || "?").toUpperCase() }),
      el("span", { class: "rotulo nome" }, el("span", { text: nome }), sessao.admin ? el("span", { class: "selo", text: "admin" }) : null),
      el("button", { type: "button", class: "sair", title: "Sair", on: { click: sair } }, icone("sair"), el("span", { class: "so-leitor", text: "Sair" }))),
    recolher);

  // No celular, escolher um item fecha a gaveta.
  lateral.addEventListener("click", (e) => {
    if (window.matchMedia(LARGURA_CELULAR).matches && e.target.closest("nav a, .marca")) fecharMenu();
  });

  const barra = el("header", { class: "barra-movel" },
    el("button", { type: "button", class: "abrir-menu", "aria-label": "Abrir menu", "aria-controls": "menu-lateral", "aria-expanded": "false", on: { click: abrirMenu } }, icone("menu")),
    el("a", { href: "#/receitas", class: "marca", "aria-label": "Gália: receitas" },
      el("img", { class: "marca-logo", src: "icones/logo-galia-escuro.png", alt: "", width: 538, height: 300, decoding: "async" })));

  const raiz = el("div", { class: `casca${recolhido ? " recolhido" : ""}${window.matchMedia(LARGURA_COMPACTA).matches ? " compacto" : ""}` },
    lateral,
    el("div", { class: "veu", "aria-hidden": "true", on: { click: fecharMenu } }),
    el("div", { class: "principal" }, barra, el("main", { id: "conteudo", class: "conteudo" })));
  // O editor passa a uma coluna pela largura que sobra ao lado do menu (até 1180 px), não pela largura da tela.
  const principal = raiz.querySelector(".principal");
  const medir = () => raiz.classList.toggle("estreito", principal.getBoundingClientRect().width <= LARGURA_EDITOR_ESTREITO);
  if (window.ResizeObserver) new ResizeObserver(medir).observe(principal);
  else raiz.classList.add("estreito");
  return { raiz, barra };
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && casca()?.classList.contains("menu-aberto")) {
    fecharMenu();
    casca().querySelector(".abrir-menu")?.focus();
  }
});
// Voltou para a largura de computador com a gaveta aberta: fecha (e destrava a rolagem).
window.matchMedia(LARGURA_CELULAR).addEventListener("change", (e) => { if (!e.matches) fecharMenu(); });
window.matchMedia(LARGURA_COMPACTA).addEventListener("change", (e) => casca()?.classList.toggle("compacto", e.matches));
