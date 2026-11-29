// Tamanho do texto por tipo (28/11/2026, Meu perfil → Tamanho do texto): todo font-size do style.css multiplica por
// uma das variáveis --fs-* (titulo, texto, rotulo, numero, icone). Regra nova sem a variável não acompanharia a escolha
// da pessoa. E o tema.js aplica os valores na faixa permitida.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const PORTAL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TIPOS = ["titulo", "texto", "rotulo", "numero", "icone"];

test("todo font-size do style.css usa uma variável --fs-*", () => {
  const css = fs.readFileSync(path.join(PORTAL, "style.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const ruins = [];
  for (const m of css.matchAll(/(?<![\w-])font(-size)?\s*:\s*([^;}]+)/g)) {
    const val = m[2].trim();
    if (val === "inherit") continue;
    const fs_ = [...val.matchAll(/var\(--fs-([a-z]+)\)/g)].map((x) => x[1]);
    if (fs_.length !== 1 || !TIPOS.includes(fs_[0])) ruins.push(m[0]);
  }
  assert.deepEqual(ruins, [], `font-size sem calc(... * var(--fs-<tipo>)):\n${ruins.join("\n")}`);
});

test("tema.js grava as escalas no <html>, limitadas à faixa", () => {
  const props = {};
  const atr = {};
  const raiz = { setAttribute: (k, v) => { atr[k] = v; }, removeAttribute: (k) => { delete atr[k]; }, style: { setProperty: (k, v) => { props[k] = v; } } };
  const loja = { "galiabrew.preferencias": JSON.stringify({ fonte: { titulo: 1.3, texto: 9, rotulo: "x" } }) };
  const janela = {
    localStorage: { getItem: (k) => loja[k] ?? null },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
  };
  const ctx = {
    window: janela, localStorage: janela.localStorage,
    document: { documentElement: raiz, querySelector: () => null, addEventListener() {} },
    getComputedStyle: () => ({ getPropertyValue: () => "" }),
  };
  vm.runInNewContext(fs.readFileSync(path.join(PORTAL, "tema.js"), "utf8"), ctx);
  const T = janela.GaliaTema;
  assert.equal(props["--fs-titulo"], "1.3");
  assert.equal(props["--fs-texto"], String(T.fonteMax));   // 9 → teto
  assert.equal(props["--fs-rotulo"], "1");                 // inválido → normal
  assert.equal(props["--fs-numero"], "1");                 // ausente → normal
  assert.equal(atr["data-fonte"], "grande");                // algum tipo acima de 100%: ajustes de layout ligados
  T.aplicarFonte({ numero: 0.5 });
  assert.equal(props["--fs-numero"], "1");                 // só aumenta: abaixo de 1 → 1
  assert.equal(props["--fs-titulo"], "1");
  assert.equal("data-fonte" in atr, false);                 // tudo em 100%: sem ajustes
  assert.equal(T.tiposFonte.map((t) => t.id).join(","), "titulo,texto,rotulo,numero");
});
