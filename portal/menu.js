// menu.js — menu lateral do portal: recolhível no computador, gaveta no celular.
// Ícones do icones.js; marca = logo "Gália" (menu de ícones: o livro da logo); arte do pé (lúpulo, espiga e livro).
import { el, svg } from "./ui.js?v=20261129b";
import { sessao, preferencias, salvarPreferencias } from "./estado.js?v=20261129b";
import { icone } from "./icones.js?v=20261129b";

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

/** Arte do pé do menu (29/11/2026, a partir da ilustração do responsável): cone de lúpulo com brácteas e folhas, espiga com
 *  barbas, vapor, fitas, bolhas e o livro da logo sobre a linha. Vetor na cor do tema (sem arquivo e sem style inline). */
function arte() {
  const s = svg;

  const f = (n) => +n.toFixed(1);
  const p = (d, c) => s("path", { d, class: c });
  // Faixa afilada: curva central (cúbica) com largura máxima no meio e pontas finas.
  const faixa = (p0, c1, c2, p3, larg, c = "cheio-forte") => {
    const pt = (t) => {
      const u = 1 - t;
      return [0, 1].map((k) => u * u * u * p0[k] + 3 * u * u * t * c1[k] + 3 * u * t * t * c2[k] + t * t * t * p3[k]);
    };
    const tan = (t) => {
      const u = 1 - t;
      return [0, 1].map((k) => 3 * u * u * (c1[k] - p0[k]) + 6 * u * t * (c2[k] - c1[k]) + 3 * t * t * (p3[k] - c2[k]));
    };
    const N = 24, ida = [], volta = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, [x, y] = pt(t), [dx, dy] = tan(t), m = Math.hypot(dx, dy) || 1;
      const w = larg * Math.sin(Math.PI * t) ** 0.8 / 2;
      ida.push([x - dy / m * w, y + dx / m * w]);
      volta.push([x + dy / m * w, y - dx / m * w]);
    }
    const pts = ida.concat(volta.reverse());
    return p("M" + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join("L") + "Z", c);
  };

  // Fundo: vapor em S que sobe, gavinhas e as fitas que abraçam a cena.
  const fitas = [
    faixa([126, 4], [100, 12], [98, 34], [112, 46], 3.4),
    faixa([112, 46], [128, 60], [120, 80], [100, 94], 3.6),
    faixa([44, 214], [30, 196], [26, 176], [36, 160], 4),                 // fita esquerda subindo
    faixa([40, 224], [62, 240], [84, 236], [102, 226], 4.2),             // fita esquerda até o livro
    faixa([106, 226], [130, 214], [160, 214], [172, 196], 4.6),          // fita direita
  ];
  const gavinha = [
    p("M74 102c-4-14-16-24-30-22-11 2-14 15-6 20 6 4 13-1 10-7-2-4-7-3-7 0", "linha"),
    p("M36 160c-6-6-6-15 1-17 5-1 7 5 3 7", "linha"),
  ];

  // Espiga de trigo/cevada: haste curva, grãos em pares e barbas longas.
  const H = [[104, 226], [110, 180], [130, 120], [158, 36]];
  const ponto = (t) => { const u = 1 - t; return [0, 1].map((k) => u * u * u * H[0][k] + 3 * u * u * t * H[1][k] + 3 * u * t * t * H[2][k] + t * t * t * H[3][k]); };
  const dir = (t) => { const u = 1 - t; const d = [0, 1].map((k) => 3 * u * u * (H[1][k] - H[0][k]) + 6 * u * t * (H[2][k] - H[1][k]) + 3 * t * t * (H[3][k] - H[2][k])); const m = Math.hypot(...d); return [d[0] / m, d[1] / m]; };
  const gira = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  const grao = (b, d, comp, larg) => {
    const t = [b[0] + d[0] * comp, b[1] + d[1] * comp], n = [-d[1], d[0]];
    const m1 = [b[0] + d[0] * comp * .45 + n[0] * larg, b[1] + d[1] * comp * .45 + n[1] * larg];
    const m2 = [b[0] + d[0] * comp * .45 - n[0] * larg, b[1] + d[1] * comp * .45 - n[1] * larg];
    const v = [b[0] + d[0] * comp * .72, b[1] + d[1] * comp * .72];
    return [
      p(`M${f(b[0])} ${f(b[1])}Q${f(m1[0])} ${f(m1[1])} ${f(t[0])} ${f(t[1])}Q${f(m2[0])} ${f(m2[1])} ${f(b[0])} ${f(b[1])}Z`, "cheio claro"),
      p(`M${f(b[0] + d[0] * comp * .18)} ${f(b[1] + d[1] * comp * .18)}L${f(v[0])} ${f(v[1])}`, "veio"),
      t,
    ];
  };
  const espiga = [p("M104 226C110 180 130 120 158 36", "linha forte")];
  const barbas = [];
  const NG = 6;
  for (let i = 0; i < NG; i++) {
    const t = 0.4 + i * 0.095, b = ponto(t), d = dir(t);
    const esc = 1 - i * 0.07;
    for (const lado of [-1, 1]) {
      const dg = gira(d, lado * 0.46);
      const [g, v, ponta] = grao(b, dg, 27 * esc, 8 * esc);
      espiga.push(g, v);
      const db = gira(d, lado * 0.3);
      const lb = 22 + i * 3;
      barbas.push(p(`M${f(ponta[0])} ${f(ponta[1])}l${f(db[0] * lb)} ${f(db[1] * lb)}`, "barba"));
    }
  }
  { const b = ponto(0.93), d = dir(0.93); const [g, v, ponta] = grao(b, d, 20, 6); espiga.push(g, v);
    barbas.push(p(`M${f(ponta[0])} ${f(ponta[1])}l${f(d[0] * 24)} ${f(d[1] * 24)}`, "barba")); }

  // Cone de lúpulo: fileiras de brácteas pontudas, desenhadas de baixo para cima (a de cima cobre a de baixo).
  const eixo = (y) => 72 + (y - 110) * 0.06;
  const fileiras = [[106, 18, 2], [116, 28, 3], [127, 34, 3], [138, 36, 4], [149, 35, 3], [160, 31, 3], [171, 25, 2], [182, 17, 2], [192, 8, 1]];
  const bracteas = [];
  for (const [y, meia, n] of fileiras.slice().reverse()) {
    const bw = Math.min((meia * 2) / n * 1.18, 30), bh = 24;
    for (let k = 0; k < n; k++) {
      const x = eixo(y) - meia + (meia * 2) * (k + 0.5) / n;
      const l = x - bw / 2, r = x + bw / 2;
      const tx = x + (x - eixo(y)) * 0.28, ty = y + bh, sh = bw * 0.1;
      bracteas.push(p(`M${f(l)} ${f(y)}Q${f(x)} ${f(y - 7)} ${f(r)} ${f(y)}C${f(r + sh)} ${f(y + bh * .5)} ${f(tx + bw * .14)} ${f(y + bh * .8)} ${f(tx)} ${f(ty)}C${f(tx - bw * .14)} ${f(y + bh * .8)} ${f(l - sh)} ${f(y + bh * .5)} ${f(l)} ${f(y)}Z`, "cheio cone"));
      const ix = (x + tx) / 2;
      bracteas.push(p(`M${f(x - bw * .28)} ${f(y + bh * .28)}C${f(x - bw * .28)} ${f(y + bh * .58)} ${f(ix - bw * .06)} ${f(y + bh * .72)} ${f(tx)} ${f(y + bh * .84)}C${f(ix + bw * .06)} ${f(y + bh * .72)} ${f(x + bw * .28)} ${f(y + bh * .58)} ${f(x + bw * .28)} ${f(y + bh * .28)}`, "veio"));
    }
  }
  // Folhas no alto do cone, com nervuras.
  const folha = (b, t, larg) => {
    const d = [t[0] - b[0], t[1] - b[1]], m = Math.hypot(...d), u = [d[0] / m, d[1] / m], n = [-u[1], u[0]];
    const q = (a, w) => [b[0] + d[0] * a + n[0] * w, b[1] + d[1] * a + n[1] * w];
    const [a1, a2, a3, a4] = [q(.25, larg), q(.75, larg * .7), q(.25, -larg), q(.75, -larg * .7)];
    const nerv = [];
    for (const a of [.3, .52, .72]) for (const s2 of [1, -1]) {
      const o = q(a, 0), e = q(a + .16, s2 * larg * (0.85 - a * .5));
      nerv.push(p(`M${f(o[0])} ${f(o[1])}L${f(e[0])} ${f(e[1])}`, "veio"));
    }
    return [
      p(`M${f(b[0])} ${f(b[1])}C${f(a1[0])} ${f(a1[1])} ${f(a2[0])} ${f(a2[1])} ${f(t[0])} ${f(t[1])}C${f(a4[0])} ${f(a4[1])} ${f(a3[0])} ${f(a3[1])} ${f(b[0])} ${f(b[1])}Z`, "cheio"),
      p(`M${f(b[0])} ${f(b[1])}L${f(b[0] + d[0] * .86)} ${f(b[1] + d[1] * .86)}`, "veio"), nerv,
    ];
  };
  const folhas = [folha([70, 112], [36, 96], 12), folha([72, 110], [56, 74], 11), folha([76, 110], [114, 80], 15)];

  // Livro aberto sobre a linha, como na logo.
  const livro = [
    p("M24 238H70M130 238H176", "linha forte"),
    p("M100 230c-9-5-20-6-28-3v16c8-3 19-2 28 3zM100 230c9-5 20-6 28-3v16c-8-3-19-2-28 3z", "cheio forte"),
    p("M100 230v16", "linha"),
    p("M77 233c5-1.4 11-1 17 1M77 237c5-1.4 11-1 17 1M106 234c6-2 12-2.4 17-1M106 238c6-2 12-2.4 17-1", "veio"),
  ];
  const bolhas = [[146, 30, 3.4], [156, 18, 2.2], [136, 44, 4.6], [24, 196, 3.6], [32, 206, 2.2], [178, 150, 2.6]]
    .map(([cx, cy, r]) => s("circle", { cx, cy, r, class: "linha" }));

  const grad = s("defs", {}, s("linearGradient", { id: "arte-cone", gradientUnits: "userSpaceOnUse", x1: 40, y1: 100, x2: 100, y2: 220 },
    s("stop", { offset: 0, class: "g-claro" }), s("stop", { offset: 1, class: "g-escuro" })));
  return s("svg", { viewBox: "0 0 200 250", class: "arte", "aria-hidden": "true", focusable: "false" },
    grad, fitas, gavinha, bolhas, barbas, espiga, bracteas, folhas, livro);
}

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
