// Testes do calculos.js. Rodar: node --test portal/testes/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  platoDeSg, sgDePlato, platoDeAcucar, abv, utilizacaoTinseth, ibuTinseth, srmMorey, ebcDeSrm,
  lovibondDeSrm, srmDeLovibond, calcularReceita, compararComEstilo, corHexDeSrm, corHexDeMalte, reguaDoEstilo, ajustarParaOG, ajustarParaIBU, lupulosAjustaveis, fatorIsomerizacao, acucarDeSg, sgDeAcucar,
  temperaturaAguaMostura, co2Residual, primingGramas,
  sgDeBrix, refratometro, corrigirDensimetro, corrigirLeitura, consolidarMedicoes, viesInstrumentos, sgDaEscala, chaveInstrumento, TOLERANCIA_PONTOS,
  SAIS, perfilAgua, leituraSulfatoCloreto, etapaSal, separarSaisAntigos, leituraZinco, meqAscorbicoPorG, solucaoZinco, mlDaSolucao, gramasDaSolucao, concentracaoSolucao, SOLUCAO_ZINCO_PADRAO,
  phMostura, classificarMalte, ACIDOS, encaixeEstilo,
} from "../calculos.js";

const perto = (real, esperado, tol, msg) =>
  assert.ok(Math.abs(real - esperado) <= tol, `${msg ?? ""} esperado ${esperado} ± ${tol}, veio ${real}`);

test("°Plato × SG (polinômio da ASBC) e volta", () => {
  perto(platoDeSg(1.040), 10.0, 0.05, "1,040 →");
  perto(platoDeSg(1.000), 0, 0.01, "água →");
  for (const sg of [1.010, 1.048, 1.075, 1.110]) perto(sgDePlato(platoDeSg(sg)), sg, 1e-6, `ida e volta ${sg}`);
});

test("°Plato pela massa de açúcar: 1 kg em 10 L", () => {
  // água = 10 − 1/1,587 = 9,3699 L ≈ 9,3699 kg; °P = 1 / 10,3699 × 100 = 9,643
  perto(platoDeAcucar(1, 10), 9.643, 0.001);
  assert.equal(platoDeAcucar(0, 0), 0);
});

test("OG e FG batem com o Brewtarget nas 28 receitas de exemplo", () => {
  const { receitas } = JSON.parse(readFileSync(new URL("./gabarito-brewtarget.json", import.meta.url), "utf8"));
  assert.equal(receitas.length, 28);
  for (const g of receitas) {
    const r = calcularReceita(g.receita);
    perto(r.og, g.og, 0.0005, `${g.nome} OG`);
    perto(r.fg, g.fg, 0.0005, `${g.nome} FG`);
  }
});

test("Açúcar não fermentável (lactose) fica todo na FG", () => {
  const base = {
    volume_lote_l: 20, perda_panela_l: 0, eficiencia_pct: 100, fervura_min: 60,
    leveduras: [{ atenuacao_pct: 100 }],
  };
  const sem = calcularReceita({ ...base, fermentaveis: [{ tipo: "ACUCAR", rendimento_pct: 100, quantidade_kg: 1, etapa: "FERVURA" }] });
  perto(sem.fg, 1.0, 1e-9, "100% fermentável e atenuação 100% → FG 1,000");
  const com = calcularReceita({
    ...base,
    fermentaveis: [
      { tipo: "ACUCAR", rendimento_pct: 100, quantidade_kg: 1, etapa: "FERVURA" },
      { tipo: "ACUCAR", rendimento_pct: 100, quantidade_kg: 0.5, etapa: "FERVURA", fermentavel_pct: 0 },
    ],
  });
  assert.ok(com.fg > 1.009 && com.fg < 1.011, `lactose 0,5 kg em 20 L deixa ~10 pontos, veio ${com.fg}`);
});

test("Eficiência só no grão da mostura; grão fora da mostura rende 60%", () => {
  const base = { volume_lote_l: 20, perda_panela_l: 0, fervura_min: 60, leveduras: [] };
  const grao = { tipo: "GRAO", rendimento_pct: 80, quantidade_kg: 4, etapa: "MOSTURA" };
  const a = calcularReceita({ ...base, eficiencia_pct: 70, fermentaveis: [grao] });
  const b = calcularReceita({ ...base, eficiencia_pct: 100, fermentaveis: [{ ...grao, quantidade_kg: 2.8 }] });
  perto(a.og, b.og, 1e-9, "4 kg a 70% = 2,8 kg a 100%");
  const extrato = calcularReceita({ ...base, eficiencia_pct: 10, fermentaveis: [{ tipo: "EXTRATO_SECO", rendimento_pct: 95, quantidade_kg: 2, etapa: "FERVURA" }] });
  const extrato100 = calcularReceita({ ...base, eficiencia_pct: 100, fermentaveis: [{ tipo: "EXTRATO_SECO", rendimento_pct: 95, quantidade_kg: 2, etapa: "FERVURA" }] });
  perto(extrato.og, extrato100.og, 1e-9, "extrato não depende da eficiência");
  const infusao = calcularReceita({ ...base, eficiencia_pct: 100, fermentaveis: [{ ...grao, etapa: "FERVURA" }] });
  const equivalente = calcularReceita({ ...base, eficiencia_pct: 100, fermentaveis: [{ ...grao, quantidade_kg: 2.4 }] });
  perto(infusao.og, equivalente.og, 1e-9, "4 kg em infusão = 2,4 kg na mostura");
  assert.deepEqual(a.avisos, ["SEM_LEVEDURA"]);
});

test("ABV: tabela do HMRC e fórmula de reserva", () => {
  const a = abv(1.050, 1.010);          // 40,0 pontos × 0,130
  perto(a.abv_pct, 5.2, 1e-9);
  assert.equal(a.metodo, "HMRC");
  perto(abv(1.040, 1.010).abv_pct, 30 * 0.129, 1e-9);
  const forte = abv(1.130, 1.020);      // 110 pontos: fora da tabela → (76,08 × 0,11 ÷ 0,645) × (1,02 ÷ 0,794)
  assert.equal(forte.metodo, "DANIELS");
  perto(forte.abv_pct, 16.668, 0.001);
  assert.equal(abv(1.010, 1.020).metodo, "INVALIDO");
});

test("Tinseth: utilização bate com a tabela publicada", () => {
  perto(utilizacaoTinseth(1.050, 60), 0.231, 0.0015, "1,050 / 60 min");
  perto(utilizacaoTinseth(1.030, 15), 0.137, 0.0015, "1,030 / 15 min");
  perto(utilizacaoTinseth(1.080, 30), 0.135, 0.0015, "1,080 / 30 min");
  perto(utilizacaoTinseth(1.100, 90), 0.157, 0.0015, "1,100 / 90 min");
  assert.equal(utilizacaoTinseth(1.050, 0), 0);
  // 28,35 g a 6,4% em 18,93 L, 60 min, 1,050: 0,2307 × 95,85 mg/L ≈ 22,1 IBU
  perto(ibuTinseth({ alfaPct: 6.4, gramas: 28.35, minutos: 60, sgMosto: 1.050, litros: 18.93 }), 22.1, 0.1);
});

test("Fator de isomerização por temperatura (Malowicz)", () => {
  perto(fatorIsomerizacao(100), 1, 0.02, "100 °C");
  perto(fatorIsomerizacao(90), 0.49, 0.01, "90 °C");
  perto(fatorIsomerizacao(85), 0.337, 0.005, "85 °C");
  perto(fatorIsomerizacao(80), 0.229, 0.005, "80 °C");
  assert.ok(fatorIsomerizacao(70) < 0.11);
  assert.equal(fatorIsomerizacao(110), 1, "nunca passa de 1");
});

test("IBU do whirlpool: Tinseth × fator da temperatura; sem temperatura = 80 °C", () => {
  const base = {
    volume_lote_l: 20, perda_panela_l: 0, evaporacao_l_h: 0, eficiencia_pct: 75, fervura_min: 60,
    fermentaveis: [{ tipo: "GRAO", rendimento_pct: 80, quantidade_kg: 4.5, etapa: "MOSTURA", cor_srm: 2 }],
    leveduras: [{ atenuacao_pct: 75 }],
  };
  const h = { alfa_pct: 10, quantidade_g: 25, etapa: "WHIRLPOOL", tempo_min: 30 };
  const a85 = calcularReceita({ ...base, lupulos: [{ ...h, temperatura_c: 85 }] });
  const tinseth = ibuTinseth({ alfaPct: 10, gramas: 25, minutos: 30, sgMosto: a85.og, litros: 20 });
  perto(a85.ibu, tinseth * fatorIsomerizacao(85), 1e-6);
  // Caso real do Brewfather (NEAPA 83a): 25 g a 10% por 30 min a 85 °C deu 7,7 IBU.
  perto(a85.ibu, 7.7, 0.6, "perto do Brewfather");
  const semTemp = calcularReceita({ ...base, lupulos: [{ ...h, temperatura_c: null }] });
  perto(semTemp.ibu, tinseth * fatorIsomerizacao(80), 1e-6);
  const semTempo = calcularReceita({ ...base, lupulos: [{ ...h, tempo_min: 0, temperatura_c: 90 }] });
  assert.equal(semTempo.ibu, 0);
  // Lúpulo da fervura continua isomerizando no whirlpool: Tinseth de t a t + whirlpool, × fator da temperatura.
  const ferv = { alfa_pct: 13, quantidade_g: 30, etapa: "FERVURA", tempo_min: 5 };
  const so = calcularReceita({ ...base, lupulos: [ferv] });
  const com = calcularReceita({ ...base, lupulos: [ferv, { ...h, tempo_min: 10, temperatura_c: 90 }] });
  const lup = { alfaPct: 13, gramas: 30, sgMosto: so.og, litros: 20 };
  const extra = fatorIsomerizacao(90) * (ibuTinseth({ ...lup, minutos: 15 }) - ibuTinseth({ ...lup, minutos: 5 }));
  perto(com.lupulos[0].ibu, so.lupulos[0].ibu + extra, 1e-6);
  assert.ok(com.lupulos[0].ibu / so.lupulos[0].ibu > 1.5, "lúpulo de 5 min ganha muito num whirlpool de 10 min a 90 °C");
});

test("IBU da receita: fervura conta, primeiro mosto +10%, dry hop não", () => {
  const base = {
    volume_lote_l: 20, perda_panela_l: 0, evaporacao_l_h: 0, eficiencia_pct: 75, fervura_min: 60,
    fermentaveis: [{ tipo: "GRAO", rendimento_pct: 80, quantidade_kg: 4.5, etapa: "MOSTURA", cor_srm: 2 }],
    leveduras: [{ atenuacao_pct: 75 }],
  };
  const h = { alfa_pct: 10, quantidade_g: 30 };
  const fervura = calcularReceita({ ...base, lupulos: [{ ...h, etapa: "FERVURA", tempo_min: 60 }] });
  const esperado = ibuTinseth({ alfaPct: 10, gramas: 30, minutos: 60, sgMosto: fervura.og, litros: 20 });
  perto(fervura.ibu, esperado, 1e-6, "sem evaporação a gravidade da panela = OG");
  const fwh = calcularReceita({ ...base, lupulos: [{ ...h, etapa: "PRIMEIRO_MOSTO" }] });
  perto(fwh.ibu, esperado * 1.1, 1e-6);
  const semAmargor = calcularReceita({
    ...base,
    lupulos: [{ ...h, etapa: "DRY_HOP", dia: 3 }, { ...h, etapa: "ENVASE" }, { ...h, etapa: "MOSTURA", tempo_min: 60 }],
  });
  assert.equal(semAmargor.ibu, 0);
  // Com evaporação a panela começa mais diluída: utilização maior, IBU maior.
  const comEvaporacao = calcularReceita({ ...base, evaporacao_l_h: 4, lupulos: [{ ...h, etapa: "FERVURA", tempo_min: 60 }] });
  assert.ok(comEvaporacao.ibu > fervura.ibu);
  assert.ok(comEvaporacao.sg_pre_fervura < comEvaporacao.og);
});

test("Cor: Morey, conversões e cor da tela", () => {
  perto(srmMorey(10), 7.24, 0.01);
  perto(ebcDeSrm(10), 19.7, 1e-9);
  perto(srmDeLovibond(lovibondDeSrm(12)), 12, 1e-9);
  // 5 lb de malte 2 °L em 5 gal → MCU 2 → SRM 2,40
  const r = calcularReceita({
    volume_lote_l: 18.9270589, perda_panela_l: 0, fervura_min: 60, eficiencia_pct: 75,
    fermentaveis: [{ tipo: "GRAO", rendimento_pct: 80, quantidade_kg: 2.26796185, etapa: "MOSTURA", cor_srm: srmDeLovibond(2) }],
  });
  perto(r.cor_srm, srmMorey(2), 1e-6);
  assert.match(corHexDeSrm(r.cor_srm), /^#[0-9a-f]{6}$/);
  assert.equal(corHexDeSrm(0), "#fff5c8");
});

test("Cor do malte (grão): cristal não fica preto e maltes acima de 40 SRM se distinguem", () => {
  const brilho = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return 0.299 * r + 0.587 * g + 0.114 * b; };
  for (const s of [0, 1.6, 9, 45, 76, 350, 500, 1000]) assert.match(corHexDeMalte(s), /^#[0-9a-f]{6}$/);
  // Mais SRM = grão mais escuro, sem empatar (na cerveja tudo acima de 40 vira o mesmo preto).
  const srms = [1.6, 4, 9, 20, 45, 76, 150, 350, 550];
  for (let i = 1; i < srms.length; i++) assert.ok(brilho(corHexDeMalte(srms[i])) < brilho(corHexDeMalte(srms[i - 1])), `${srms[i]} SRM mais escuro que ${srms[i - 1]}`);
  assert.equal(corHexDeSrm(45), corHexDeSrm(350), "a escala da cerveja empata acima de 40");
  assert.ok(brilho(corHexDeMalte(45)) > 90, "Caramunich Type 1 é castanho, não preto");
  assert.ok(brilho(corHexDeMalte(500)) < 40, "Carafa é quase preto");
  assert.equal(corHexDeMalte(0), corHexDeMalte(1));
});

test("Volumes de água", () => {
  const r = calcularReceita({
    volume_lote_l: 20, perda_panela_l: 1, evaporacao_l_h: 3, fervura_min: 60, eficiencia_pct: 72,
    absorcao_grao_l_kg: 1, relacao_agua_grao_l_kg: 3, perda_tina_l: 0.5,
    fermentaveis: [{ tipo: "GRAO", rendimento_pct: 80, quantidade_kg: 5, etapa: "MOSTURA" }],
  });
  perto(r.volumes.pos_fervura_l, 21, 1e-9);
  perto(r.volumes.pre_fervura_l, 24, 1e-9);
  perto(r.volumes.agua_total_l, 24 + 5 + 0.5, 1e-9);
  perto(r.volumes.agua_mostura_l, 15, 1e-9);
  perto(r.volumes.agua_lavagem_l, 14.5, 1e-9);
  perto(r.volumes.agua_necessaria_l, 29.5, 1e-9);
  perto(r.volumes.agua_diferenca_l, 0, 1e-9, "sem volumes informados, a soma é a necessária");
  assert.equal(r.volumes.agua_mostura_informada, false);
});

test("Volumes de água informados pelo cervejeiro (0010)", () => {
  const base = {
    volume_lote_l: 20, perda_panela_l: 1, evaporacao_l_h: 3, fervura_min: 60, eficiencia_pct: 72,
    absorcao_grao_l_kg: 1, relacao_agua_grao_l_kg: 3, perda_tina_l: 0.5, temp_grao_c: 20,
    fermentaveis: [{ nome: "Pilsner", tipo: "GRAO", rendimento_pct: 80, quantidade_kg: 5, etapa: "MOSTURA", cor_srm: 2 }],
    mostura: [{ temperatura_c: 66 }],
    agua_origem: { calcio_ppm: 20, bicarbonato_ppm: 100 },
  };
  // Só a mostura informada: lavagem sugerida = necessária − mostura.
  const so = calcularReceita({ ...base, agua_mostura_l: 18 }).volumes;
  perto(so.agua_mostura_l, 18, 1e-12); perto(so.agua_lavagem_l, 29.5 - 18, 1e-9); perto(so.agua_total_l, 29.5, 1e-9);
  assert.equal(so.agua_mostura_informada, true); assert.equal(so.agua_lavagem_informada, false);
  perto(so.agua_mostura_sugerida_l, 15, 1e-9); perto(so.relacao_agua_grao_l_kg, 3.6, 1e-9);
  perto(so.temperatura_agua_mostura_c, temperaturaAguaMostura({ graoC: 20, alvoC: 66, litrosPorKg: 3.6 }), 1e-9, "temperatura da água pela mostura informada");
  // As duas informadas: total = soma; diferença com a necessária (falta 1,5 L).
  const r = calcularReceita({ ...base, agua_mostura_l: 16, agua_lavagem_l: 12, sais: [{ sal: "GESSO", gramas: 4, etapa: "MOSTURA" }, { sal: "CLORETO_CALCIO", gramas: 2, etapa: "LAVAGEM" }] });
  perto(r.volumes.agua_total_l, 28, 1e-12); perto(r.volumes.agua_diferenca_l, -1.5, 1e-9);
  perto(r.agua.mostura.litros, 16, 1e-12); perto(r.agua.lavagem.litros, 12, 1e-12); perto(r.agua.panela.litros, 28, 1e-12);
  perto(r.agua.mostura.ions.sulfato_ppm, (557.9 * 4) / 16, 0.05, "ppm do gesso na água da mostura informada");
  perto(r.agua.lavagem.ions.cloreto_ppm, (482.3 * 2) / 12, 0.05, "ppm do cloreto de cálcio na lavagem informada");
  perto(r.ph_mostura.ph, phMostura({ maltes: base.fermentaveis, litros: 16, ions: r.agua.mostura.ions }).ph, 1e-9, "pH na água da mostura informada");
  // Mais água na mostura dilui a alcalinidade por litro, mas soma mais bicarbonato: o pH sobe.
  assert.ok(calcularReceita({ ...base, agua_mostura_l: 25 }).ph_mostura.ph > calcularReceita({ ...base, agua_mostura_l: 12 }).ph_mostura.ph);
  // Sem lavagem (BIAB): lavagem 0 vale; mostura 0 ou vazia = sugestão.
  const biab = calcularReceita({ ...base, agua_mostura_l: 29.5, agua_lavagem_l: 0 }).volumes;
  perto(biab.agua_lavagem_l, 0, 1e-12); assert.equal(biab.agua_lavagem_informada, true); perto(biab.agua_diferenca_l, 0, 1e-9);
  perto(calcularReceita({ ...base, agua_mostura_l: 0 }).volumes.agua_mostura_l, 15, 1e-9);
  perto(calcularReceita({ ...base, agua_mostura_l: "" }).volumes.agua_mostura_l, 15, 1e-9);
});

test("Faixa do estilo", () => {
  const res = { og: 1.050, fg: 1.012, ibu: 40, cor_srm: 8, abv_pct: 5 };
  const e = { og_min: 1.045, og_max: 1.060, fg_min: 1.010, fg_max: 1.015, ibu_min: 30, ibu_max: 50, cor_srm_min: 5, cor_srm_max: 10 };
  assert.deepEqual(compararComEstilo(res, e), { og: "DENTRO", fg: "DENTRO", ibu: "DENTRO", cor_srm: "DENTRO", abv_pct: null });
  assert.equal(compararComEstilo({ ...res, ibu: 60 }, e).ibu, "ACIMA");
  assert.equal(compararComEstilo(res, null), null);
});

test("Contribuição por item: % do peso, % do açúcar, pontos da OG e g/L", () => {
  const r = calcularReceita({
    volume_lote_l: 20, perda_panela_l: 0, eficiencia_pct: 75, fervura_min: 60, evaporacao_l_h: 0,
    fermentaveis: [
      { tipo: "GRAO", rendimento_pct: 80, umidade_pct: 0, cor_srm: 2, quantidade_kg: 4, etapa: "MOSTURA" },
      { tipo: "ACUCAR", rendimento_pct: 100, umidade_pct: 0, cor_srm: 0, quantidade_kg: 1, etapa: "FERVURA" },
    ],
    lupulos: [{ alfa_pct: 10, quantidade_g: 30, etapa: "FERVURA", tempo_min: 60 }],
  });
  const [g, a] = r.fermentaveis;
  perto(g.pct_peso, 80, 1e-9);
  perto(a.pct_peso, 20, 1e-9);
  // Grão: 4 × 0,8 × 0,75 = 2,4 kg de açúcar; açúcar: 1 kg (sem perda na panela) → 70,6% e 29,4%.
  perto(g.pct_acucar, (2.4 / 3.4) * 100, 1e-9);
  perto(g.pontos_og + a.pontos_og, (r.og - 1) * 1000, 1e-9);           // as partes somam a OG
  perto(a.pontos_og / g.pontos_og, 1 / 2.4, 1e-9);
  perto(r.lupulos[0].g_l, 1.5, 1e-12);
  perto(r.volumes.fermentaveis_kg, 5, 1e-12);
  // Sem fermentáveis nem volume: zeros, sem divisão por zero.
  const vazio = calcularReceita({ fermentaveis: [{ quantidade_kg: 0 }], lupulos: [{ quantidade_g: 10 }] });
  assert.equal(vazio.fermentaveis[0].pct_peso, 0);
  assert.equal(vazio.lupulos[0].g_l, 0);
});

test("Chegar à OG: escala os fermentáveis destravados na mesma proporção", () => {
  const base = {
    volume_lote_l: 20, perda_panela_l: 1, eficiencia_pct: 72, fervura_min: 60, evaporacao_l_h: 3,
    fermentaveis: [
      { tipo: "GRAO", rendimento_pct: 81, umidade_pct: 4, cor_srm: 2, quantidade_kg: 4, etapa: "MOSTURA" },
      { tipo: "GRAO", rendimento_pct: 78, umidade_pct: 4, cor_srm: 9, quantidade_kg: 0.5, etapa: "MOSTURA" },
    ],
  };
  const a = ajustarParaOG(base, 1.052);
  assert.equal(a.ok, true);
  perto(a.og, 1.052, 0.0002);                                     // quantidades arredondadas ao grama
  perto(a.quantidades[0] / a.quantidades[1], 8, 0.01);              // proporção mantida
  // Para baixo também.
  perto(ajustarParaOG(base, 1.040).og, 1.040, 0.0002);
  // Travado não muda; o outro compensa.
  const travado = { ...base, fermentaveis: [{ ...base.fermentaveis[0] }, { ...base.fermentaveis[1], travado: true }] };
  const t = ajustarParaOG(travado, 1.052);
  assert.equal(t.quantidades[1], 0.5);
  perto(t.og, 1.052, 0.0002);
  // Casos impossíveis.
  assert.equal(ajustarParaOG({ ...base, fermentaveis: base.fermentaveis.map((f) => ({ ...f, travado: true })) }, 1.05).motivo, "SEM_LIVRES");
  const grande = { ...base, fermentaveis: [{ ...base.fermentaveis[0], quantidade_kg: 8, travado: true }, base.fermentaveis[1]] };
  assert.equal(ajustarParaOG(grande, 1.040).motivo, "TRAVADOS_PASSAM");
  assert.equal(ajustarParaOG(base, 1.25).motivo, "INALCANCAVEL");
});

test("Chegar ao IBU: muda só o lúpulo de amargor (o de mais tempo)", () => {
  const base = {
    volume_lote_l: 20, perda_panela_l: 1, eficiencia_pct: 72, fervura_min: 60, evaporacao_l_h: 3,
    fermentaveis: [{ tipo: "GRAO", rendimento_pct: 81, umidade_pct: 4, cor_srm: 2, quantidade_kg: 4.5, etapa: "MOSTURA" }],
    lupulos: [
      { alfa_pct: 5, quantidade_g: 20, etapa: "FERVURA", tempo_min: 10 },
      { alfa_pct: 12, quantidade_g: 15, etapa: "FERVURA", tempo_min: 60 },
      { alfa_pct: 10, quantidade_g: 50, etapa: "DRY_HOP", dia: 3 },
    ],
  };
  assert.deepEqual(lupulosAjustaveis(base).map((x) => x.i), [1, 0]);
  const a = ajustarParaIBU(base, 40);
  assert.equal(a.ok, true);
  assert.equal(a.indice, 1);
  perto(a.ibu, 40, 0.1);
  // Escolhendo o de 10 min, ele precisa de muito mais gramas.
  const b = ajustarParaIBU(base, 40, 0);
  assert.equal(b.indice, 0);
  assert.ok(b.gramas > a.gramas);
  perto(b.ibu, 40, 0.1);
  // Travado sai da lista; dry hop nunca entra.
  const t = ajustarParaIBU({ ...base, lupulos: [base.lupulos[0], { ...base.lupulos[1], travado: true }, base.lupulos[2]] }, 40);
  assert.equal(t.indice, 0);
  assert.equal(ajustarParaIBU({ ...base, lupulos: [base.lupulos[2]] }, 40).motivo, "SEM_AMARGOR");
  // Com whirlpool na receita (o lúpulo da fervura ganha IBU no whirlpool também): ainda chega ao alvo.
  const comWp = { ...base, lupulos: [...base.lupulos, { alfa_pct: 9, quantidade_g: 40, etapa: "WHIRLPOOL", tempo_min: 20, temperatura_c: 85 }] };
  const w = ajustarParaIBU(comWp, 45);
  assert.equal(w.indice, 1);
  perto(w.ibu, 45, 0.1);
  // Os outros já passam do alvo.
  const o = ajustarParaIBU(base, 1, 1);
  assert.equal(o.motivo, "OUTROS_PASSAM");
  assert.ok(o.ibuOutros > 1);
});

test("Régua do estilo (barra vital)", () => {
  // Faixa 30–50 IBU: eixo 25–55 (folga de 25% de cada lado); "perto" = a menos de 2 IBU da borda.
  const meio = reguaDoEstilo(40, 30, 50);
  assert.equal(meio.estado, "DENTRO");
  perto(meio.pos, 0.5, 1e-12);
  perto(meio.ini, 5 / 30, 1e-12);
  perto(meio.fim, 25 / 30, 1e-12);
  assert.deepEqual(meio.eixo, [25, 55]);
  assert.equal(reguaDoEstilo(31, 30, 50).estado, "PERTO_MIN");
  assert.equal(reguaDoEstilo(49, 30, 50).estado, "PERTO_MAX");
  assert.equal(reguaDoEstilo(30, 30, 50).estado, "PERTO_MIN");      // na borda ainda está dentro
  assert.equal(reguaDoEstilo(29, 30, 50).estado, "ABAIXO");
  assert.equal(reguaDoEstilo(51, 30, 50).estado, "ACIMA");
  // Muito fora: marcador preso na ponta do eixo, com aviso.
  const longe = reguaDoEstilo(90, 30, 50);
  assert.equal(longe.pos, 1);
  assert.equal(longe.foraDoEixo, true);
  assert.equal(reguaDoEstilo(1.041, 1.044, 1.05).estado, "ABAIXO");
  // Sem faixa completa ou sem valor: sem régua.
  assert.equal(reguaDoEstilo(40, null, 50), null);
  assert.equal(reguaDoEstilo(40, 30, undefined), null);
  assert.equal(reguaDoEstilo(NaN, 30, 50), null);
  // Faixa de largura zero não divide por zero.
  assert.equal(reguaDoEstilo(5, 5, 5).estado, "DENTRO");
});

test("Lote medido: eficiência, ABV e atenuação reais", () => {
  perto(acucarDeSg(sgDeAcucar(1, 10), 10), 1, 1e-6, "acucarDeSg é o inverso de sgDeAcucar");
  const base = {
    volume_lote_l: 20, perda_panela_l: 1, evaporacao_l_h: 3, eficiencia_pct: 70, fervura_min: 60,
    fermentaveis: [
      { tipo: "GRAO", rendimento_pct: 80, quantidade_kg: 5, etapa: "MOSTURA", cor_srm: 2 },
      { tipo: "ACUCAR", rendimento_pct: 100, quantidade_kg: 0.5, etapa: "FERVURA", cor_srm: 0 },
    ],
    leveduras: [{ atenuacao_pct: 75 }],
  };
  const plano = calcularReceita(base);
  assert.equal(plano.medido.eficiencia_pct, null, "sem medidas não calcula");
  // OG medida igual à planejada, no volume planejado = eficiência planejada.
  const igual = calcularReceita({ ...base, og_medida: plano.og, fg_medida: plano.fg });
  perto(igual.medido.eficiencia_pct, 70, 0.01);
  perto(igual.medido.abv_pct, plano.abv_pct, 1e-9);
  perto(igual.medido.atenuacao_pct, ((plano.og - plano.fg) / (plano.og - 1)) * 100, 1e-9);
  // OG mais baixa = eficiência menor; mais volume com a mesma OG = eficiência maior.
  const baixa = calcularReceita({ ...base, og_medida: plano.og - 0.004 });
  assert.ok(baixa.medido.eficiencia_pct < 70);
  const maisVolume = calcularReceita({ ...base, og_medida: plano.og, volume_final_l: 22 });
  assert.ok(maisVolume.medido.eficiencia_pct > 70);
  assert.equal(calcularReceita({ ...base, og_medida: 1.050, fg_medida: 1.060 }).medido.abv_pct, null, "FG acima da OG não dá ABV");
});

test("Água da mostura: temperatura da infusão (balanço de calor de Palmer)", () => {
  // Palmer: 1,5 qt/lb (3,13 L/kg), grão a 70 °F, alvo 154 °F → 165,2 °F (73,9 °C).
  perto(temperaturaAguaMostura({ graoC: 21.11, alvoC: 67.78, litrosPorKg: 3.13 }), 73.89, 0.05);
  // Mais água por kg = menos acima do alvo; grão na temperatura do alvo = água no alvo.
  assert.ok(temperaturaAguaMostura({ graoC: 20, alvoC: 66, litrosPorKg: 4 }) < temperaturaAguaMostura({ graoC: 20, alvoC: 66, litrosPorKg: 2.5 }));
  perto(temperaturaAguaMostura({ graoC: 66, alvoC: 66, litrosPorKg: 3 }), 66, 1e-9);
  assert.equal(temperaturaAguaMostura({ graoC: 20, alvoC: 66, litrosPorKg: 0 }), null);
  // Na receita: 1º passo da mostura, grão da receita, água da mostura ÷ kg de grão.
  const r = calcularReceita({
    volume_lote_l: 20, perda_panela_l: 1, evaporacao_l_h: 3, eficiencia_pct: 72, fervura_min: 60, relacao_agua_grao_l_kg: 3, temp_grao_c: 20,
    fermentaveis: [{ tipo: "GRAO", rendimento_pct: 80, quantidade_kg: 5, etapa: "MOSTURA", cor_srm: 2 }],
    mostura: [{ temperatura_c: 66, tempo_min: 60 }, { temperatura_c: 76, tempo_min: 10 }],
  });
  perto(r.volumes.temperatura_agua_mostura_c, temperaturaAguaMostura({ graoC: 20, alvoC: 66, litrosPorKg: 3 }), 1e-9);
});

test("Priming: CO₂ residual pela temperatura e gramas por açúcar", () => {
  perto(co2Residual(20), 0.861, 0.002, "20 °C");
  assert.ok(co2Residual(10) > co2Residual(20), "mais frio retém mais CO₂");
  // 5 galões (18,93 L), 2,4 vol, 20 °C: ~117 g de dextrose, ~106 g de sacarose (calculadoras usuais).
  perto(primingGramas({ litros: 18.93, co2Alvo: 2.4, temperaturaMaxC: 20, acucar: "DEXTROSE" }).gramas, 116.8, 0.5);
  perto(primingGramas({ litros: 18.93, co2Alvo: 2.4, temperaturaMaxC: 20 }).gramas, 106.3, 0.5);
  assert.equal(primingGramas({ litros: 20, co2Alvo: 0.5, temperaturaMaxC: 20 }).gramas, 0, "alvo abaixo do residual = 0");
  // Na receita: volume real, maior temperatura da fermentação.
  const r = calcularReceita({
    volume_lote_l: 20, volume_final_l: 18, co2_alvo_vol: 2.5, priming_acucar: "DEXTROSE",
    fermentacao: [{ temperatura_c: 18, dias: 10 }, { temperatura_c: 21, temperatura_fim_c: 22, dias: 3 }, { temperatura_c: 2, dias: 3 }],
  });
  perto(r.priming.gramas, primingGramas({ litros: 18, co2Alvo: 2.5, temperaturaMaxC: 22, acucar: "DEXTROSE" }).gramas, 1e-9);
  assert.equal(r.priming.temperatura_max_c, 22);
  assert.equal(calcularReceita({ volume_lote_l: 20 }).priming, null, "sem CO₂ desejado não calcula");
});

test("Refratômetro: mosto (°Brix ÷ fator) e cerveja fermentando (Terrill)", () => {
  perto(sgDeBrix(12, 1), sgDePlato(12), 1e-12, "fator 1: °Brix = °P");
  perto(sgDeBrix(12), sgDePlato(12 / 1.04), 1e-12, "fator padrão 1,04");
  // Terrill (cúbica): 12 → 6 °Brix com fator 1 dá FG ~1,0117 (calculadoras usuais).
  const r = refratometro({ brixInicial: 12, brixFinal: 6, fator: 1 });
  perto(r.og, 1.0484, 0.0002);
  perto(r.fg, 1.0117, 0.0002);
  perto(r.abv_pct, abv(r.og, r.fg).abv_pct, 1e-12);
  perto(r.atenuacao_pct, ((r.og - r.fg) / (r.og - 1)) * 100, 1e-9);
  // Fator maior = leituras menores = OG e FG menores.
  assert.ok(refratometro({ brixInicial: 12, brixFinal: 6, fator: 1.04 }).og < r.og);
  assert.equal(refratometro({ brixInicial: 0, brixFinal: 0 }), null);
});

test("Densímetro: correção pela temperatura da amostra", () => {
  // 1,050 lido a 100 °F num densímetro de 60 °F → ~1,056.
  perto(corrigirDensimetro({ sg: 1.050, tempC: 37.78, calibracaoC: 15.56 }), 1.0561, 0.0003);
  perto(corrigirDensimetro({ sg: 1.050, tempC: 30, calibracaoC: 20 }), 1.0526, 0.0003, "30 °C, calibrado a 20 °C");
  perto(corrigirDensimetro({ sg: 1.050, tempC: 20 }), 1.050, 1e-12, "na temperatura de calibração não muda");
  assert.ok(corrigirDensimetro({ sg: 1.050, tempC: 10 }) < 1.050, "amostra fria lê alto: correção baixa");
});

test("Água: sais em ppm, diluição, sulfato/cloreto e alcalinidade residual", () => {
  // Tabelas usuais: 1 g/L de gesso = 232,8 ppm Ca + 557,9 ppm SO₄; 1 g/L de CaCl₂·2H₂O = 272,6 Ca + 482,3 Cl.
  perto(SAIS.GESSO.calcio_ppm, 232.8, 0.1); perto(SAIS.GESSO.sulfato_ppm, 557.9, 0.1);
  perto(SAIS.CLORETO_CALCIO.calcio_ppm, 272.6, 0.1); perto(SAIS.CLORETO_CALCIO.cloreto_ppm, 482.3, 0.1);
  perto(SAIS.SULFATO_MAGNESIO.magnesio_ppm, 98.6, 0.1); perto(SAIS.CLORETO_SODIO.sodio_ppm, 393.4, 0.1);
  perto(SAIS.BICARBONATO_SODIO.bicarbonato_ppm, 726.3, 0.2);
  // 5 g de gesso em 25 L sobre água destilada = 46,6 Ca e 111,6 SO₄.
  const p = perfilAgua({ sais: [{ sal: "GESSO", gramas: 5 }], litros: 25 });
  perto(p.ions.calcio_ppm, 46.56, 0.05); perto(p.ions.sulfato_ppm, 111.6, 0.1);
  assert.equal(p.sulfato_cloreto, null, "sem cloreto não há relação");
  // Diluição 50% corta todos os íons da origem pela metade.
  const o = { calcio_ppm: 80, magnesio_ppm: 10, sodio_ppm: 20, sulfato_ppm: 40, cloreto_ppm: 40, bicarbonato_ppm: 244 };
  const d = perfilAgua({ origem: o, diluicaoPct: 50, litros: 20 });
  perto(d.ions.bicarbonato_ppm, 122, 1e-9); perto(d.sulfato_cloreto, 1, 1e-9);
  // Alcalinidade: 244 ppm HCO₃ = 200 ppm como CaCO₃; RA = 200 − 80/1,4 − 10/1,7.
  const full = perfilAgua({ origem: o, litros: 20 });
  perto(full.alcalinidade, 200.1, 0.1);
  perto(full.alcalinidade_residual, full.alcalinidade - 80 / 1.4 - 10 / 1.7, 1e-9);
  assert.equal(leituraSulfatoCloreto(3), "SECA_AMARGA"); assert.equal(leituraSulfatoCloreto(1), "EQUILIBRADA"); assert.equal(leituraSulfatoCloreto(0.5), "MALTADA");
  // Na receita: sais da mostura na água da mostura, da lavagem na água de lavagem; panela = tudo na água total.
  const base = {
    volume_lote_l: 20, perda_panela_l: 1, evaporacao_l_h: 3, eficiencia_pct: 72, fervura_min: 60, relacao_agua_grao_l_kg: 3,
    fermentaveis: [{ nome: "Pilsner", tipo: "GRAO", rendimento_pct: 80, quantidade_kg: 5, etapa: "MOSTURA", cor_srm: 2 }],
    agua_origem: o,
  };
  const r = calcularReceita({ ...base, sais: [{ sal: "GESSO", gramas: 4, etapa: "MOSTURA" }, { sal: "CLORETO_CALCIO", gramas: 2, etapa: "LAVAGEM" }] });
  const v = r.volumes;
  perto(r.agua.mostura.litros, v.agua_mostura_l, 1e-9); perto(r.agua.lavagem.litros, v.agua_lavagem_l, 1e-9); perto(r.agua.panela.litros, v.agua_total_l, 1e-9);
  perto(r.agua.mostura.ions.sulfato_ppm, 40 + (557.9 * 4) / v.agua_mostura_l, 0.05);
  perto(r.agua.mostura.ions.cloreto_ppm, 40, 1e-9, "cloreto da lavagem não entra na mostura");
  perto(r.agua.lavagem.ions.sulfato_ppm, 40, 1e-9, "gesso da mostura não entra na lavagem");
  perto(r.agua.lavagem.ions.cloreto_ppm, 40 + (482.3 * 2) / v.agua_lavagem_l, 0.05);
  perto(r.agua.panela.ions.sulfato_ppm, 40 + (557.9 * 4) / v.agua_total_l, 0.05);
  perto(r.agua.mostura.sais_g, 4, 1e-9); perto(r.agua.lavagem.sais_g, 2, 1e-9);
  // pH usa só a água da mostura: sal na lavagem não muda o pH; sal na mostura muda.
  const semSal = calcularReceita(base).ph_mostura.ph;
  perto(calcularReceita({ ...base, sais: [{ sal: "CLORETO_CALCIO", gramas: 5, etapa: "LAVAGEM" }] }).ph_mostura.ph, semSal, 1e-9, "sal da lavagem não mexe no pH");
  assert.ok(calcularReceita({ ...base, sais: [{ sal: "CLORETO_CALCIO", gramas: 5, etapa: "MOSTURA" }] }).ph_mostura.ph < semSal - 0.02, "cálcio na mostura baixa o pH");
  // Sal sem etapa conta como mostura; receita antiga (água total) vira mostura + lavagem com os mesmos gramas.
  perto(calcularReceita({ ...base, sais: [{ sal: "GESSO", gramas: 4 }] }).agua.mostura.ions.sulfato_ppm, r.agua.mostura.ions.sulfato_ppm, 1e-9);
  assert.equal(etapaSal({}), "MOSTURA"); assert.equal(etapaSal({ etapa: "LAVAGEM" }), "LAVAGEM");
  const antigos = separarSaisAntigos([{ sal: "GESSO", gramas: 6 }, { sal: "CLORETO_SODIO", gramas: 1, etapa: "LAVAGEM" }], { aguaMostura: 15, aguaTotal: 30 });
  assert.deepEqual(antigos, [{ sal: "GESSO", gramas: 3, etapa: "MOSTURA" }, { sal: "GESSO", gramas: 3, etapa: "LAVAGEM" }, { sal: "CLORETO_SODIO", gramas: 1, etapa: "LAVAGEM" }]);
  assert.deepEqual(separarSaisAntigos([{ sal: "GESSO", gramas: 5 }], { aguaMostura: 20, aguaTotal: 20 }), [{ sal: "GESSO", gramas: 5, etapa: "MOSTURA" }], "sem lavagem: tudo na mostura");
  assert.equal(calcularReceita({ volume_lote_l: 20 }).agua, null, "sem água nem sais não calcula");
});

test("Água: sulfato de zinco (zinco em ppm fora dos 6 íons) e ácido ascórbico (sem íons, baixa o pH da mostura)", () => {
  // ZnSO₄·7H₂O (287,56 g/mol): 1 g/L = 227,4 ppm de Zn e 334,1 ppm de SO₄.
  perto(SAIS.SULFATO_ZINCO.zinco_ppm, 227.4, 0.1); perto(SAIS.SULFATO_ZINCO.sulfato_ppm, 334.1, 0.1);
  const z = perfilAgua({ sais: [{ sal: "SULFATO_ZINCO", gramas: 0.03 }], litros: 30 });
  perto(z.zinco_ppm, 0.2274, 0.001); perto(z.ions.sulfato_ppm, 0.334, 0.001);
  assert.equal(z.ions.zinco_ppm, undefined, "zinco não entra na lista dos 6 íons");
  assert.equal(perfilAgua({ litros: 30 }).zinco_ppm, 0);
  assert.equal(leituraZinco(0), null); assert.equal(leituraZinco(0.05), "BAIXO"); assert.equal(leituraZinco(0.2), "IDEAL");
  assert.equal(leituraZinco(0.4), "ACEITAVEL"); assert.equal(leituraZinco(0.8), "ALTO");
  // Ascórbico: nenhum íon; ácido fraco (pKa 4,17): 1 g ≈ 5,4 mEq no pH 5,4 (≈ 0,47 mL de lático 88%).
  const a = perfilAgua({ sais: [{ sal: "ACIDO_ASCORBICO", gramas: 2 }], litros: 20 });
  assert.deepEqual(Object.values(a.ions), [0, 0, 0, 0, 0, 0]);
  perto(meqAscorbicoPorG(5.4), 5.38, 0.02);
  const base = { volume_lote_l: 20, perda_panela_l: 1, evaporacao_l_h: 3, eficiencia_pct: 72, fervura_min: 60, relacao_agua_grao_l_kg: 3,
    fermentaveis: [{ nome: "Pilsner", tipo: "GRAO", rendimento_pct: 80, quantidade_kg: 5, etapa: "MOSTURA", cor_srm: 2 }] };
  const sem = calcularReceita(base).ph_mostura.ph;
  const com = calcularReceita({ ...base, sais: [{ sal: "ACIDO_ASCORBICO", gramas: 2, etapa: "MOSTURA" }] });
  assert.ok(com.ph_mostura.ph < sem - 0.02 && com.ph_mostura.ph > sem - 0.2, `2 g de ascórbico baixam pouco o pH (${sem} → ${com.ph_mostura.ph})`);
  perto(calcularReceita({ ...base, sais: [{ sal: "ACIDO_ASCORBICO", gramas: 2, etapa: "LAVAGEM" }] }).ph_mostura.ph, sem, 1e-9, "na lavagem não mexe no pH");
  // Ácido que falta para 5,4 já desconta o ascórbico.
  assert.ok(com.ph_mostura.latico_88_ml < calcularReceita(base).ph_mostura.latico_88_ml);
  // Zinco na receita: na água toda (panela) e na água onde foi posto.
  const rz = calcularReceita({ ...base, sais: [{ sal: "SULFATO_ZINCO", gramas: 0.03, etapa: "MOSTURA" }] });
  perto(rz.agua.panela.zinco_ppm, (227.36 * 0.03) / rz.volumes.agua_total_l, 1e-3);
  perto(rz.agua.mostura.zinco_ppm, (227.36 * 0.03) / rz.volumes.agua_mostura_l, 1e-3);
  assert.equal(rz.agua.lavagem.zinco_ppm, 0);
});

test("Solução de sulfato de zinco: dose em mL", () => {
  assert.deepEqual(SOLUCAO_ZINCO_PADRAO, { gramas: 1, ml: 100 });
  perto(concentracaoSolucao({ gramas: 1, ml: 100 }), 0.01, 1e-12);
  assert.equal(concentracaoSolucao({ gramas: 1, ml: 0 }), null); assert.equal(concentracaoSolucao(null), null);
  perto(mlDaSolucao(0.028, { gramas: 1, ml: 100 }), 2.8, 1e-9);
  perto(gramasDaSolucao(2.8, { gramas: 1, ml: 100 }), 0.028, 1e-12);
  assert.equal(mlDaSolucao(0.028, { gramas: 0, ml: 100 }), null);
  // 25 L a 0,2 ppm: 5 mg de Zn; 1 mL tem 10 mg de sal × 0,2274 = 2,274 mg de Zn → 2,2 mL (0,022 g de sal).
  const z = solucaoZinco({ sol: { gramas: 1, ml: 100 }, litros: 25, alvoPpm: 0.2 });
  perto(z.mg_sal_por_ml, 10, 1e-9); perto(z.mg_zn_por_ml, 2.2736, 1e-3);
  perto(z.ml_para_alvo, 2.199, 0.002); perto(z.gramas_para_alvo, 0.02199, 0.00002); perto(z.ppm_por_ml, 0.0909, 0.0002);
  assert.equal(z.forte_demais, false);
  assert.equal(solucaoZinco({ sol: { gramas: 60, ml: 100 }, litros: 25 }).forte_demais, true);
  const semMosto = solucaoZinco({ sol: { gramas: 1, ml: 100 }, litros: 0 });
  assert.equal(semMosto.ml_para_alvo, null); assert.equal(semMosto.ppm_por_ml, null);
  assert.equal(solucaoZinco({ sol: {}, litros: 25 }), null);
});

test("pH da mostura: estimativa calibrada por regras práticas", () => {
  const pils = (kg) => ({ nome: "Pilsner", cor_srm: 1.8, quantidade_kg: kg });
  const ph = (maltes, ions = {}, acidos = []) => phMostura({ maltes, litros: maltes.reduce((s, x) => s + x.quantidade_kg, 0) * 3, ions, acidos });
  perto(ph([pils(5)]).ph, 5.72, 0.05, "100% pilsen em destilada");
  // ~0,07 de pH a menos por 1% de malte acidificado.
  const acid = ph([pils(4.9), { nome: "Acidulated", cor_srm: 1.7, quantidade_kg: 0.1 }]).ph;
  perto(ph([pils(5)]).ph - acid, 0.15, 0.04, "2% de malte acidificado");
  // Escura em destilada fica ácida; com água alcalina (tipo Dublin) volta para a faixa.
  const stout = [{ nome: "Pale", cor_srm: 3.5, quantidade_kg: 4 }, { nome: "Flaked barley", cor_srm: 2, quantidade_kg: 0.5 }, { nome: "Roasted Barley", cor_srm: 677, quantidade_kg: 0.5 }];
  assert.ok(ph(stout).ph < 5.4, "stout em destilada abaixo de 5,4");
  assert.ok(ph(stout, { bicarbonato_ppm: 300, calcio_ppm: 120 }).ph > ph(stout).ph + 0.1, "alcalinidade sobe o pH");
  // Kolbach: alcalinidade residual de 10 °dH (178 ppm como CaCO₃) sobe ~0,3 (aqui ~0,25) a 4 L/kg.
  const kol = phMostura({ maltes: [pils(5)], litros: 20, ions: { bicarbonato_ppm: 217 } }).ph - phMostura({ maltes: [pils(5)], litros: 20 }).ph;
  assert.ok(kol > 0.2 && kol < 0.35, `Kolbach: +${kol.toFixed(2)}`);
  // Cálcio baixa o pH; ácido baixa o pH; "quanto ácido para 5,4" leva exatamente a 5,4.
  assert.ok(ph([pils(5)], { calcio_ppm: 150 }).ph < ph([pils(5)]).ph);
  const base = ph([pils(5)]);
  const ml = base.ml_para(5.4, "LATICO_88");
  perto(ph([pils(5)], {}, [{ acido: "LATICO_88", ml }]).ph, 5.4, 0.005, "ácido sugerido chega ao alvo");
  perto(ACIDOS.LATICO_88.mmol_ml, 11.82, 0.05);
  // Classificação dos maltes pelo nome/cor.
  assert.equal(classificarMalte({ nome: "Carafa Special III", cor_srm: 600 }).classe, "TORRADO");
  assert.equal(classificarMalte({ nome: "Caramunich II", cor_srm: 60 }).classe, "CRISTAL");
  assert.equal(classificarMalte({ nome: "Acid Malt", cor_srm: 3 }).classe, "ACIDIFICADO");
  assert.equal(classificarMalte({ nome: "Munich I", cor_srm: 8 }).classe, "BASE");
  // Na receita: grãos da mostura e água da mostura.
  const r = calcularReceita({
    volume_lote_l: 20, perda_panela_l: 1, evaporacao_l_h: 3, eficiencia_pct: 72, fervura_min: 60, relacao_agua_grao_l_kg: 3,
    fermentaveis: [{ nome: "Pilsner", tipo: "GRAO", rendimento_pct: 80, quantidade_kg: 5, etapa: "MOSTURA", cor_srm: 1.8 },
      { nome: "Açúcar", tipo: "ACUCAR", rendimento_pct: 100, quantidade_kg: 0.5, etapa: "FERVURA", cor_srm: 0 }],
    acidos: [{ acido: "LATICO_88", ml: 2 }],
  });
  perto(r.ph_mostura.ph, phMostura({ maltes: [{ nome: "Pilsner", cor_srm: 1.8, quantidade_kg: 5 }], litros: r.volumes.agua_mostura_l, acidos: [{ acido: "LATICO_88", ml: 2 }] }).ph, 1e-9);
  assert.ok(r.ph_mostura.ph_sem_acido > r.ph_mostura.ph);
  assert.equal(calcularReceita({ volume_lote_l: 20 }).ph_mostura, null);
});

test("Receita vazia não quebra", () => {
  const r = calcularReceita({});
  assert.equal(r.og, 1);
  assert.equal(r.ibu, 0);
  assert.deepEqual(r.avisos, ["SEM_VOLUME"]);
});

test("Encaixe no estilo: quantos parâmetros cabem e quanto passa da faixa", () => {
  const pils = { og_min: 1.044, og_max: 1.050, fg_min: 1.008, fg_max: 1.013, ibu_min: 22, ibu_max: 40, cor_srm_min: 2, cor_srm_max: 4, abv_min_pct: 4.4, abv_max_pct: 5.2 };
  const dentro = encaixeEstilo(pils, { og: 1.048, fg: 1.010, abv_pct: 5.0, ibu: 30, cor_srm: 3 });
  assert.deepEqual(dentro, { dentro: 5, total: 5, distancia: 0 });
  // IBU 49: passa 9 de uma faixa de 18 → 0,5 largura; cor 5: passa 1 de 2 → 0,5.
  const fora = encaixeEstilo(pils, { og: 1.048, fg: 1.010, abv_pct: 5.0, ibu: 49, cor_srm: 5 });
  assert.equal(fora.dentro, 3);
  perto(fora.distancia, 1, 1e-9, "distância");
  // Estilo sem faixa de cor e receita sem IBU: só conta o que tem dos dois lados.
  const parcial = encaixeEstilo({ ...pils, cor_srm_min: null }, { og: 1.048, fg: 1.010, abv_pct: 5.0, ibu: null, cor_srm: 3 });
  assert.equal(parcial.total, 3);
  assert.equal(encaixeEstilo(null, { og: 1.05 }).total, 0);
});

test("inoculação: células necessárias, seca e líquida com viabilidade", async () => {
  const c = await import("../calculos.js");
  // 0,75 × 23 L × 12,39 °P = 213,7 bi
  perto(c.celulasNecessarias({ og: 1.050, litros: 23, taxa: 0.75 }), 213.7, 0.1);
  assert.equal(c.taxaInoculacaoPadrao("ALE", 1.050), 0.75);
  assert.equal(c.taxaInoculacaoPadrao("ALE", 1.070), 1.0);
  assert.equal(c.taxaInoculacaoPadrao("LAGER", 1.050), 1.5);
  assert.equal(c.taxaInoculacaoPadrao("LAGER", 1.080), 2.0);
  // Seca: sachê 11,5 g × 15 bi/g; 11 g × 15
  assert.equal(c.celulasDaLevedura({ forma: "SECA", quantidade: 1, unidade: "PACOTE" }), 172.5);
  assert.equal(c.celulasDaLevedura({ forma: "SECA", quantidade: 11, unidade: "G" }), 165);
  assert.equal(c.celulasDaLevedura({ forma: "SECA", quantidade: 11, unidade: "ML" }), null);
  // Líquida: 100 bi × viabilidade; 30 dias × 0,7% = 79%
  const v = c.viabilidadeLiquida("2026-10-28", new Date(2026, 10, 27));
  assert.deepEqual(v, { pct: 79, dias: 30 });
  assert.equal(c.viabilidadeLiquida(null).pct, 100);
  assert.equal(c.viabilidadeLiquida("2025-01-01", new Date(2026, 10, 27)).pct, 0);
  assert.equal(c.celulasDaLevedura({ forma: "LIQUIDA", quantidade: 2, unidade: "PACOTE" }, { viabilidadePct: 79 }), 158);
  assert.equal(c.celulasDaLevedura({ forma: "LIQUIDA", quantidade: 200, unidade: "ML" }), 200);
  assert.equal(c.celulasDaLevedura({ forma: "SLANT", quantidade: 1, unidade: "UN" }), null);
  assert.equal(c.celulasDaLevedura({ forma: "SLANT", quantidade: 50, unidade: "BILHOES_CELULAS" }), 50);
  // De onde vem o número (14/12/2026): lama de 150 mL × 1 bi/mL; com 1,5 bi/mL e 90% viáveis = 202,5
  assert.deepEqual(c.origemDaLevedura({ forma: "CULTURA", quantidade: 150, unidade: "ML" }), { base: "LAMA", quantidade: 150, por_unidade: 1, viab_pct: 100, bi: 150 });
  assert.equal(c.origemDaLevedura({ forma: "CULTURA", quantidade: 150, unidade: "ML" }, { bilhoesPorMl: 1.5, viabilidadePct: 90 }).bi, 202.5);
  assert.equal(c.origemDaLevedura({ forma: "SECA", quantidade: 1, unidade: "PACOTE" }).base, "SECA_SACHE");
  assert.equal(c.origemDaLevedura({ forma: "SLANT", quantidade: 1, unidade: "UN" }).bi, null);
});

test("starter: agitador (Braukaiser), sem agitador (White) e tamanho sugerido", async () => {
  const c = await import("../calculos.js");
  // 1 L a 1,036: 1036 g × 9,02 °P = 93,5 g de extrato; 100 bi = 1,07 bi/g < 1,4 → +1,4 × 93,5 = 130,9
  const a = c.crescimentoStarter({ celulas: 100, litros: 1, sg: 1.036, metodo: "AGITADOR" });
  perto(a.extrato_g, 93.5, 0.1);
  perto(a.final_bi, 230.9, 0.2);
  perto(a.dme_g, 97.4, 0.2);
  perto(a.agua_l, 0.94, 0.01);
  // Muita levedura para o extrato: 400 bi em 1 L = 4,3 bi/g → não cresce
  perto(c.crescimentoStarter({ celulas: 400, litros: 1 }).crescimento_bi, 0, 1e-9);
  // White: 100 M/mL → fator 0,51; 2 L (50 M/mL) → 1,08
  perto(c.crescimentoStarter({ celulas: 100, litros: 1, metodo: "AGITAR" }).final_bi, 151.3, 0.2);
  perto(c.crescimentoStarter({ celulas: 100, litros: 2, metodo: "AGITAR" }).final_bi, 208.0, 0.2);
  // Fator limitado a 6
  perto(c.crescimentoStarter({ celulas: 1, litros: 5, metodo: "AGITAR" }).final_bi, 7, 1e-9);
  assert.equal(c.starterSugerido({ celulas: 300, alvo: 200 }), 0);
  assert.equal(c.starterSugerido({ celulas: 100, alvo: 230 }), 1);
  assert.equal(c.starterSugerido({ celulas: 10, alvo: 2000 }), null);
});

test("inoculação da receita: tipo, sugestão de pacotes, starter e situação", async () => {
  const c = await import("../calculos.js");
  const hoje = new Date(2026, 10, 27);
  const seca = c.inoculacao({ leveduras: [{ forma: "SECA", tipo: "ALE", quantidade: 1, unidade: "PACOTE", etapa: "PRIMARIA" }], og: 1.050, litros: 23, hoje });
  perto(seca.pct, 80.7, 0.1);
  assert.equal(seca.situacao, "BAIXA");
  assert.equal(seca.quantidade_ideal, 2);
  assert.equal(seca.starter, null);
  // Lager líquida de 30 dias em 20 L: 371,6 bi; tem 79 → starter de 2,25 L no agitador
  const lager = c.inoculacao({
    leveduras: [{ forma: "LIQUIDA", tipo: "LAGER", quantidade: 1, unidade: "PACOTE" }, { forma: "SECA", tipo: "ALE", quantidade: 1, unidade: "PACOTE", etapa: "ENVASE" }],
    og: 1.050, litros: 20, cfg: { starter: "AGITADOR", fabricacao: "2026-10-28" }, hoje,
  });
  assert.equal(lager.tipo, "LAGER");
  perto(lager.necessarias_bi, 371.6, 0.1);
  assert.equal(lager.tem_bi, 79);
  assert.equal(lager.starter_sugerido_l, 2.25);
  assert.equal(lager.starter.litros, 2.25);
  assert.equal(lager.situacao, "OK");
  // Starter informado e taxa informada
  const inf = c.inoculacao({ leveduras: [{ forma: "LIQUIDA", tipo: "ALE", quantidade: 1, unidade: "PACOTE" }], og: 1.050, litros: 20, cfg: { taxa: 1, starter: "AGITAR", starter_l: 1 }, hoje });
  assert.equal(inf.taxa, 1);
  assert.equal(inf.starter.informado, true);
  perto(inf.final_bi, 151.3, 0.2);
  assert.equal(c.situacaoInoculacao(300), "ALTA");
  assert.equal(c.situacaoInoculacao(50), "MUITO_BAIXA");
  assert.equal(c.inoculacao({ leveduras: [], og: 1.05, litros: 20 }), null);
  // Lama: a receita leva a origem por item e a densidade da lama vem da escolha (bilhoes_ml)
  const lama = c.inoculacao({ leveduras: [{ nome: "Lama W-34/70", forma: "CULTURA", tipo: "LAGER", quantidade: 150, unidade: "ML" }], og: 1.047, litros: 25, cfg: { bilhoes_ml: 2 }, hoje });
  assert.equal(lama.lama, true);
  assert.equal(lama.tem_bi, 300);
  assert.deepEqual(lama.itens.map((o) => [o.nome, o.base, o.por_unidade, o.bi]), [["Lama W-34/70", "LAMA", 2, 300]]);
});

// ---------- Densidades aferidas (20/12/2026) ----------
const DENS = { id: "d1", nome: "Densímetro de vidro", tipo: "DENSIMETRO", escala: "SG", temp_calibracao_c: 20 };
const PLATO = { id: "d2", nome: "Densímetro °P", tipo: "DENSIMETRO", escala: "PLATO", temp_calibracao_c: 20 };
const REFR = { id: "r1", nome: "Refratômetro", tipo: "REFRATOMETRO", escala: "BRIX", fator_brix: 1.04, compensa_temperatura: true };
const DIG = { id: "g1", nome: "Digital", tipo: "DIGITAL", escala: "SG", compensa_temperatura: true };
// (compensa_temperatura só vale no digital: o densímetro de vidro sempre recebe a correção)

test("Leitura do densímetro: escala, temperatura da amostra e zero na água", () => {
  perto(corrigirLeitura({ momento: "OG", leitura: 1.050, inst: DENS }).sg, 1.050, 1e-12, "sem temperatura nem zero: igual");
  perto(corrigirLeitura({ momento: "OG", leitura: 1.050, temp_c: 30, inst: DENS }).sg, corrigirDensimetro({ sg: 1.05, tempC: 30, calibracaoC: 20 }), 1e-12);
  const z = corrigirLeitura({ momento: "OG", leitura: 1.050, inst: { ...DENS, leitura_agua: 1.002 } });
  perto(z.sg, 1.048, 1e-9, "lê 1,002 na água: desconta 2 pontos");
  assert.deepEqual(z.passos.map((p) => p.k), ["zero"]);
  const p = corrigirLeitura({ momento: "OG", leitura: 12.4, inst: PLATO });
  perto(p.sg, sgDePlato(12.4), 1e-12, "°P → SG");
  perto(corrigirLeitura({ momento: "OG", leitura: 12.4, inst: { ...PLATO, leitura_agua: 0.4 } }).sg, sgDePlato(12.4) - (sgDePlato(0.4) - 1), 1e-9, "zero em °P");
  perto(corrigirLeitura({ momento: "OG", leitura: 1.050, temp_c: 35, inst: DIG }).sg, 1.050, 1e-12, "digital compensa: sem correção");
  assert.equal(corrigirLeitura({ momento: "OG", leitura: null, inst: DENS }).sg, null);
  assert.equal(corrigirLeitura({ momento: "OG", leitura: "", inst: DENS }).sg, null);
  perto(sgDaEscala(10, "BRIX"), sgDePlato(10), 1e-12);
});

test("Leitura do refratômetro: mosto pelo fator e cerveja com álcool por Terrill", () => {
  const og = corrigirLeitura({ momento: "OG", leitura: 13, inst: REFR });
  perto(og.sg, sgDeBrix(13, 1.04), 1e-12);
  assert.equal(og.brix, 13);
  const comZero = corrigirLeitura({ momento: "OG", leitura: 13.2, inst: { ...REFR, leitura_agua: 0.2 } });
  perto(comZero.sg, og.sg, 1e-12, "zero de 0,2 °Brix descontado");
  const fg = corrigirLeitura({ momento: "FG", leitura: 6.5, inst: REFR }, { ogRef: { brix: 13 } });
  perto(fg.sg, refratometro({ brixInicial: 13, brixFinal: 6.5, fator: 1.04 }).fg, 1e-12, "FG com a OG do mesmo refratômetro");
  assert.ok(fg.sg < sgDeBrix(6.5, 1.04) - 0.01, "o álcool faz o °Brix ler alto: a correção baixa muito");
  const pelaSg = corrigirLeitura({ momento: "FG", leitura: 6.5, inst: REFR }, { ogRef: { sg: og.sg, fonte: "CONSENSO" } });
  perto(pelaSg.sg, fg.sg, 1e-6, "OG em SG convertida pelo fator = mesmo resultado");
  assert.equal(pelaSg.passos.at(-1).fonte, "CONSENSO");
  const sem = corrigirLeitura({ momento: "FG", leitura: 6.5, inst: REFR });
  assert.equal(sem.aviso, "SEM_OG", "sem OG nenhuma: avisa");
});

test("Refratômetro lido na escala de densidade: volta ao °Brix (sacarose) e segue a mesma conta", () => {
  const REFR_SG = { ...REFR, id: "r2", escala: "SG" };
  const sgDe13 = sgDePlato(13);                                  // o que o visor de densidade mostra com 13 °Brix
  const og = corrigirLeitura({ momento: "OG", leitura: sgDe13, inst: REFR_SG });
  perto(og.brix, 13, 1e-6, "1,05x na escala de densidade = 13 °Brix");
  perto(og.sg, corrigirLeitura({ momento: "OG", leitura: 13, inst: REFR }).sg, 1e-9, "mesmo resultado da leitura em °Brix");
  assert.deepEqual(og.passos.map((p) => p.k), ["escala_refr", "fator"]);
  assert.ok(og.sg < sgDe13, "o fator baixa a densidade do visor (°Brix lê acima do °P)");
  const z = corrigirLeitura({ momento: "OG", leitura: sgDePlato(13.2), inst: { ...REFR_SG, leitura_agua: sgDePlato(0.2) } });
  perto(z.brix, 13, 1e-6, "zero na água em densidade descontado em °Brix");
  const fg = corrigirLeitura({ momento: "FG", leitura: sgDePlato(6.5), inst: REFR_SG }, { ogRef: { brix: og.brix } });
  perto(fg.sg, refratometro({ brixInicial: 13, brixFinal: 6.5, fator: 1.04 }).fg, 1e-6, "FG com álcool (Terrill) igual à de °Brix");
  // No lote: OG e FG no mesmo refratômetro em densidade, a FG usa a OG lida nele.
  const c = consolidarMedicoes([
    { momento: "OG", leitura: sgDe13, inst: REFR_SG },
    { momento: "FG", leitura: sgDePlato(6.5), inst: REFR_SG },
  ]);
  perto(c.fg.valor, fg.sg, 1e-6);
  assert.equal(c.leituras[1].passos.at(-1).fonte, "MESMO");
});

test("Lote com várias leituras: mediana por momento, fora da tolerância, ignoradas e refratômetro com a própria OG", () => {
  const med = [
    { momento: "OG", leitura: 1.052, inst: DENS },
    { momento: "OG", leitura: 1.051, inst: DIG },
    { momento: "OG", leitura: 1.058, inst: { ...DENS, id: "d3", nome: "Quebrado" } },
    { momento: "OG", leitura: 13, inst: REFR },
    { momento: "OG", leitura: 1.070, inst: DIG, ignorar: true },
    { momento: "DURANTE", data: "2026-12-22", leitura: 1.030, inst: DENS },
    { momento: "DURANTE", data: "2026-12-24", leitura: 1.015, inst: DENS },
    { momento: "FG", leitura: 1.011, inst: DENS },
    { momento: "FG", leitura: 6.5, inst: REFR },
  ];
  const c = consolidarMedicoes(med, { ogPlanejada: 1.050 });
  const sgs = [1.052, 1.051, 1.058, sgDeBrix(13, 1.04)].sort();
  perto(c.og.valor, (sgs[1] + sgs[2]) / 2, 1e-12, "OG = mediana das 4 válidas (a ignorada fica fora)");
  assert.equal(c.og.n, 4);
  assert.ok(c.leituras[2].fora, "1,058 está a mais de 2 pontos: fora");
  assert.ok(!c.leituras[0].fora && !c.leituras[4].fora, "a ignorada não é marcada fora");
  assert.equal(c.durante.length, 2);
  assert.deepEqual(c.durante.map((d) => d.data), ["2026-12-22", "2026-12-24"]);
  perto(c.leituras[8].sg, refratometro({ brixInicial: 13, brixFinal: 6.5, fator: 1.04 }).fg, 1e-12, "FG do refratômetro com a OG dele");
  perto(c.fg.valor, (1.011 + c.leituras[8].sg) / 2, 1e-12);
  assert.ok(c.fg.n === 2 && c.fg.diverge === (c.fg.dispersao_pontos > TOLERANCIA_PONTOS));
  perto(c.abv_pct, abv(c.og.valor, c.fg.valor).abv_pct, 1e-12);
  assert.ok(c.atenuacao_pct > 60 && c.atenuacao_pct < 90);
  // Sem leitura de OG: o refratômetro usa a OG planejada.
  const s = consolidarMedicoes([{ momento: "FG", leitura: 6.5, inst: REFR }], { ogPlanejada: 1.050 });
  assert.equal(s.leituras[0].passos.at(-1).fonte, "PLANEJADA");
  assert.equal(consolidarMedicoes([]).og.valor, null);
  assert.equal(consolidarMedicoes(null).abv_pct, null);
});

test("Viés dos instrumentos nos lotes e fator sugerido do refratômetro", () => {
  // Densímetro que lê 2 pontos acima do digital; refratômetro de fator real 1,02 cadastrado com 1,04.
  const lote = (ogReal, k, vies = 0.002) => ({ receita_id: `r${k}`, og_planejada: ogReal, medicoes: [
    { momento: "OG", leitura: ogReal + vies, inst: DENS },
    { momento: "OG", leitura: ogReal, inst: DIG },
    { momento: "OG", leitura: platoDeSg(ogReal) * 1.02, inst: REFR },
  ] });
  const v = viesInstrumentos([lote(1.048, 1), lote(1.055, 2), lote(1.062, 3), { medicoes: [{ momento: "OG", leitura: 1.05, inst: DENS }] }]);
  const d = v.find((x) => x.chave === "d1");
  assert.equal(d.n, 3);
  assert.ok(d.media_pontos > 1.5 && d.media_pontos < 3, `densímetro lê alto (${d.media_pontos})`);
  const r = viesInstrumentos([lote(1.048, 1, 0), lote(1.055, 2, 0), lote(1.062, 3, 0)]).find((x) => x.chave === "r1");
  perto(r.fator_sugerido, 1.02, 0.002, "fator observado");
  assert.equal(r.n_fator, 3);
  // Leitura "fora" num lote não entra na referência dos outros (mas ela mesma é comparada).
  const comFora = (k) => { const l = lote(1.048 + k * 0.007, k, 0); l.medicoes.push({ momento: "OG", leitura: 1.058 + k * 0.007, inst: { tipo: "DENSIMETRO", nome: "Torto" } }); return l; };
  const semX = viesInstrumentos([lote(1.055, 1, 0), lote(1.062, 2, 0)]).find((x) => x.chave === "g1");
  const comX = viesInstrumentos([comFora(1), comFora(2)]);
  perto(comX.find((x) => x.chave === "g1").media_pontos, semX.media_pontos, 1e-9, "a leitura fora não mexe no viés do digital");
  assert.ok(comX.find((x) => x.chave === "DENSIMETRO|torto").media_pontos > 8, "o instrumento que erra aparece");
  assert.equal(chaveInstrumento({ tipo: "DENSIMETRO", nome: " Vidro " }), "DENSIMETRO|vidro", "genérico pelo tipo + nome");
  assert.deepEqual(viesInstrumentos([]), []);
});
