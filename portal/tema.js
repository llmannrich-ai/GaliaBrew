// tema.js — tema de cores escolhido no perfil (23/11/2026, pedido do responsável).
// Script comum (não módulo), carregado no <head> SEM defer: põe data-tema e data-modo no <html> antes da primeira
// pintura, para a tela não piscar na cor errada. As cores ficam no style.css ([data-tema="..."]); aqui só a lista,
// o modo-base de cada tema (claro/escuro) e a troca. A escolha fica em galiabrew.preferencias.tema (localStorage),
// como as outras preferências do aparelho.
(function () {
  "use strict";
  var PREF = "galiabrew.preferencias";
  // modo: base de cores (claro/escuro) sobre a qual o tema muda o que precisa. "auto" segue o aparelho.
  var TEMAS = [
    { id: "auto", nome: "Automático", descricao: "Claro de dia, escuro à noite: segue o celular.", modo: "auto" },
    { id: "classico", nome: "Clássico", descricao: "Branco com creme de malte e cobre.", modo: "claro" },
    { id: "adega", nome: "Adega", descricao: "Escuro café com cobre.", modo: "escuro" },
    { id: "pilsen", nome: "Pilsen", descricao: "Claro, dourado palha.", modo: "claro" },
    { id: "ipa", nome: "IPA", descricao: "Claro, verde lúpulo.", modo: "claro" },
    { id: "red-ale", nome: "Red Ale", descricao: "Claro, vermelho rubi.", modo: "claro" },
    { id: "stout", nome: "Stout", descricao: "Preto com creme de espuma.", modo: "escuro" },
    { id: "black-ipa", nome: "Black IPA", descricao: "Preto com verde lúpulo.", modo: "escuro" },
    { id: "sol", nome: "Sol forte", descricao: "Alto contraste, para ler ao ar livre.", modo: "claro" },
  ];
  // Layout da receita (24/11/2026, pedido do responsável; plano em docs/PLANO-CLEAN.md): "clean" = receita como ficha,
  // tom neutro, sem papel de parede/espuma. Vale com qualquer tema; fica em galiabrew.preferencias.layout.
  var LAYOUTS = [
    { id: "completo", nome: "Completo", descricao: "Como sempre: campos à vista, papel de parede por seção." },
    { id: "clean", nome: "Clean", descricao: "Ficha enxuta, tom sóbrio. Toque no número para mudar." },
  ];
  // Tamanho do texto por tipo (28/11/2026, pedido do responsável): multiplicadores das variáveis --fs-* do style.css,
  // de 1 (normal) a FONTE_MAX, gravados no style do <html> antes da 1ª pintura. Ficam em galiabrew.preferencias.fonte.
  var TIPOS_FONTE = [
    { id: "titulo", nome: "Títulos", descricao: "Telas, seções, janelas e o nome da receita.", exemplo: "Fermentáveis" },
    { id: "texto", nome: "Texto e campos", descricao: "Nomes dos ingredientes, campos, botões e tabelas.", exemplo: "Malte Pilsner" },
    { id: "rotulo", nome: "Rótulos e notas", descricao: "Rótulos dos campos, notas e dados secundários.", exemplo: "Grão · 3,5 EBC" },
    { id: "numero", nome: "Números", descricao: "Barra de números, quantidades e totais.", exemplo: "1,048 · 5,2 kg" },
  ];
  var FONTE_MAX = 1.5;
  var fonte = {};
  function escalaValida(v) {
    var n = Number(v);
    if (!isFinite(n) || n <= 1) return 1;
    return Math.min(FONTE_MAX, Math.round(n * 100) / 100);
  }
  function aplicarFonte(valores) {
    valores = valores || {};
    var raiz = document.documentElement, grande = false;
    for (var i = 0; i < TIPOS_FONTE.length; i++) {
      var id = TIPOS_FONTE[i].id;
      fonte[id] = escalaValida(valores[id]);
      raiz.style.setProperty("--fs-" + id, String(fonte[id]));
      if (fonte[id] > 1) grande = true;
    }
    // Ajustes de layout que só valem com a letra aumentada (fim do style.css).
    if (grande) raiz.setAttribute("data-fonte", "grande");
    else raiz.removeAttribute("data-fonte");
  }
  var escuroSistema = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

  function lerPreferencia(chave) {
    try { return (JSON.parse(localStorage.getItem(PREF) || "{}") || {})[chave || "tema"]; } catch (e) { return undefined; }
  }
  // Padrão de quem nunca escolheu (27/11/2026, pedido do responsável): tema Pilsen + layout Clean. Quem já escolheu
  // no perfil segue com a escolha salva.
  var TEMA_PADRAO = "pilsen";
  var LAYOUT_PADRAO = "clean";
  function aplicarLayout(id) {
    layout = id === "completo" || id === "clean" ? id : LAYOUT_PADRAO;
    document.documentElement.setAttribute("data-layout", layout);
  }
  var layout = LAYOUT_PADRAO;
  aplicarLayout(lerPreferencia("layout"));
  aplicarFonte(lerPreferencia("fonte"));
  function achar(id) {
    var padrao = TEMAS[0];
    for (var i = 0; i < TEMAS.length; i++) {
      if (TEMAS[i].id === id) return TEMAS[i];
      if (TEMAS[i].id === TEMA_PADRAO) padrao = TEMAS[i];
    }
    return padrao;
  }
  function modoDe(tema) {
    if (tema.modo !== "auto") return tema.modo;
    return escuroSistema && escuroSistema.matches ? "escuro" : "claro";
  }
  /** Aplica o tema no <html>. "auto" vira "classico" ou "adega" conforme o aparelho. */
  function aplicar(id) {
    var tema = achar(id);
    var modo = modoDe(tema);
    var raiz = document.documentElement;
    raiz.setAttribute("data-tema", tema.modo === "auto" ? (modo === "escuro" ? "adega" : "classico") : tema.id);
    raiz.setAttribute("data-modo", modo);
    raiz.setAttribute("data-tema-escolhido", tema.id);
    atual = tema.id;
    // Cor da barra do sistema (Android e navegadores que leem theme-color) = fundo da página do tema (decisão do
    // responsável em 25/11/2026; o iOS 26 ignora a theme-color e usa o próprio fundo da página).
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta && document.body) {
      var cor = getComputedStyle(raiz).getPropertyValue("--fundo").trim();
      if (cor) meta.setAttribute("content", cor);
    }
  }
  var atual = lerPreferencia() || TEMA_PADRAO;
  aplicar(atual);
  // No "auto", acompanha o celular quando ele troca de claro para escuro (sem recarregar).
  if (escuroSistema) {
    var mudou = function () { if (achar(atual).modo === "auto") aplicar(atual); };
    if (escuroSistema.addEventListener) escuroSistema.addEventListener("change", mudou);
    else if (escuroSistema.addListener) escuroSistema.addListener(mudou);
  }
  document.addEventListener("DOMContentLoaded", function () { aplicar(atual); });

  window.GaliaTema = {
    lista: TEMAS,
    atual: function () { return atual; },
    aplicar: aplicar,
    layouts: LAYOUTS,
    layout: function () { return layout; },
    aplicarLayout: aplicarLayout,
    tiposFonte: TIPOS_FONTE,
    fonteMax: FONTE_MAX,
    fonte: function () { var c = {}; for (var k in fonte) c[k] = fonte[k]; return c; },
    aplicarFonte: aplicarFonte,
  };
})();
