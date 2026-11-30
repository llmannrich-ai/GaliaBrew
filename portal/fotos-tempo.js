// fotos-tempo.js — quando cada foto do lote foi tirada e em que etapa da brassagem ela cai (30/11/2026).
// Módulo puro (sem DOM, sem Supabase): testado em portal/testes/fotos-tempo.test.mjs.
//
// - A hora vem do EXIF da foto ORIGINAL (DateTimeOriginal), lida antes de reduzir: o canvas da redução apaga o EXIF.
//   Sem EXIF, vale a data do arquivo (se não for "agora") e, por fim, a hora do envio.
// - A hora tirada vai no NOME do arquivo no Storage (sem migração, sem tabela): <envio>-<sorteio>-t<tirada>.jpg, os
//   dois em base 36 (ms). Fotos antigas (<envio>-<sorteio>.jpg) usam a hora do envio.
// - A etapa é calculada na hora de mostrar, pela data da brassagem e pelos passos da fermentação da receita: mudar a
//   data ou os dias da fermentação reorganiza as fotos sem regravar nada.

const DIA = 86_400_000;

/** Lê "AAAA:MM:DD HH:MM:SS" (+ fuso "±HH:MM" opcional) do EXIF. Sem fuso = hora local do aparelho. */
function dataDoTextoExif(txt, fuso) {
  const m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(txt ?? "").trim());
  if (!m) return null;
  const [a, me, d, h, mi, s] = m.slice(1).map((x) => Number(x ?? 0));
  if (a < 1990 || a > 2100 || me < 1 || me > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  const f = /^([+-])(\d{2}):?(\d{2})$/.exec(String(fuso ?? "").trim());
  if (f) {
    const deslocamento = (f[1] === "-" ? -1 : 1) * (Number(f[2]) * 60 + Number(f[3])) * 60_000;
    return Date.UTC(a, me - 1, d, h, mi, s) - deslocamento;
  }
  return new Date(a, me - 1, d, h, mi, s).getTime();
}

/**
 * Data em que a foto foi tirada, pelo EXIF de um JPEG (primeiros bytes do arquivo bastam: o EXIF vem no começo).
 * Ordem: DateTimeOriginal (0x9003) → DateTimeDigitized (0x9004) → DateTime do IFD0 (0x0132). Devolve ms ou null.
 */
export function dataExif(bytes) {
  try {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    if (v.getUint16(0) !== 0xffd8) return null;                    // não é JPEG
    let p = 2;
    while (p + 4 <= b.length) {
      if (b[p] !== 0xff) return null;
      const marca = b[p + 1];
      if (marca === 0xda || marca === 0xd9) return null;           // começou a imagem: não há EXIF
      const tam = v.getUint16(p + 2);
      if (marca === 0xe1 && tam > 8 && String.fromCharCode(...b.subarray(p + 4, p + 8)) === "Exif") return lerTiff(b, v, p + 10);
      p += 2 + tam;
    }
  } catch { /* arquivo cortado ou estranho: sem data */ }
  return null;
}

function lerTiff(b, v, base) {
  const le = v.getUint16(base) === 0x4949;                         // "II" = little endian; "MM" = big endian
  const u16 = (o) => v.getUint16(base + o, le);
  const u32 = (o) => v.getUint32(base + o, le);
  if (u16(2) !== 42) return null;
  const texto = (e) => {                                           // valor ASCII da entrada e (offset da entrada)
    const n = u32(e + 4);
    const ini = n <= 4 ? base + e + 8 : base + u32(e + 8);
    let s = "";
    for (let i = 0; i < n && ini + i < b.length && b[ini + i]; i++) s += String.fromCharCode(b[ini + i]);
    return s;
  };
  const entradas = (ifd) => {
    const m = new Map();
    const n = u16(ifd);
    for (let i = 0; i < n && i < 500; i++) {
      const e = ifd + 2 + i * 12;
      m.set(u16(e), e);
    }
    return m;
  };
  const ifd0 = entradas(u32(4));
  let original = null, digitada = null, fuso = null;
  if (ifd0.has(0x8769)) {
    const exif = entradas(u32(ifd0.get(0x8769) + 8));
    if (exif.has(0x9003)) original = texto(exif.get(0x9003));
    if (exif.has(0x9004)) digitada = texto(exif.get(0x9004));
    if (exif.has(0x9011)) fuso = texto(exif.get(0x9011));
  }
  return dataDoTextoExif(original, fuso) ?? dataDoTextoExif(digitada, fuso)
    ?? (ifd0.has(0x0132) ? dataDoTextoExif(texto(ifd0.get(0x0132)), null) : null);
}

/**
 * Quando a foto foi tirada: EXIF > data do arquivo (se tiver mais de 5 min: o iPhone às vezes põe "agora") > null.
 * `agora` só para teste.
 */
export function quandoTirada({ exif, ultimaModificacao }, agora = Date.now()) {
  if (Number.isFinite(exif) && exif <= agora + DIA) return exif;
  if (Number.isFinite(ultimaModificacao) && ultimaModificacao > 0 && ultimaModificacao < agora - 5 * 60_000) return ultimaModificacao;
  return null;
}

/** Nome do arquivo no Storage: <envio>-<sorteio>[-t<tirada>].jpg (ms em base 36; o envio vem primeiro: ordem de envio). */
export function nomeDaFoto(enviada, sorteio, tirada) {
  const t = Number.isFinite(tirada) && tirada > 0 ? `-t${Math.round(tirada).toString(36)}` : "";
  return `${Math.round(enviada).toString(36).padStart(9, "0")}-${sorteio}${t}.jpg`;
}

/** Lê o nome (ou caminho) do arquivo: { enviada, tirada, quando } em ms; quando = tirada ?? enviada. Nome estranho = null. */
export function tempoDoNome(caminho) {
  const nome = String(caminho ?? "").split("/").pop();
  const m = /^([0-9a-z]+)-[0-9a-z]+(?:-t([0-9a-z]+))?\.jpg$/.exec(nome);
  if (!m) return null;
  const enviada = parseInt(m[1], 36);
  const tirada = m[2] ? parseInt(m[2], 36) : null;
  if (!Number.isFinite(enviada)) return null;
  return { enviada, tirada: Number.isFinite(tirada) ? tirada : null, quando: Number.isFinite(tirada) ? tirada : enviada };
}

/** Dia do calendário (local) como número de dias desde 1970, para contar "dia N" sem erro de fuso. */
const diaLocal = (ms) => { const d = new Date(ms); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DIA); };
const diaDaData = (iso) => {                                       // "AAAA-MM-DD" (data_brassagem) → dias desde 1970
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ""));
  return m ? Math.round(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / DIA) : null;
};
const dd = (n) => String(n).padStart(2, "0");
export const horaTxt = (ms) => { const d = new Date(ms); return `${dd(d.getHours())}:${dd(d.getMinutes())}`; };
export const dataTxt = (ms, ano = true) => { const d = new Date(ms); return `${dd(d.getDate())}/${dd(d.getMonth() + 1)}${ano ? `/${d.getFullYear()}` : ""}`; };
const diaTxt = (n) => `dia ${n}`;

/** Passos da fermentação em faixas de dias depois da brassagem: [{ nome, ini, fim }] (dia ini+1 até fim). */
function faixasFermentacao(fermentacao) {
  const faixas = [];
  let ini = 0;
  for (const p of fermentacao ?? []) {
    const dias = Math.round(Number(p?.dias));
    if (!Number.isFinite(dias) || dias <= 0) continue;
    faixas.push({ nome: String(p.nome ?? "").trim() || "Fermentação", ini, fim: ini + dias });
    ini += dias;
  }
  return faixas;
}

export const DIAS_ENVASE = 7;          // depois do último passo: "Envase" por 7 dias, depois "Pronta"
const FERMENTACAO_SEM_PASSOS = 21;     // receita sem passos de fermentação: 3 semanas de "Fermentação"

/**
 * Etapa de uma foto: { chave, etapa, legenda } (legenda = o que vai embaixo da miniatura).
 * Com data da brassagem: Preparação (antes) · Brassagem (o dia, legenda = hora) · cada passo da fermentação
 * (Primária, Cold crash...; legenda = "dia N" contado da brassagem) · Envase (até 7 dias depois) · Pronta.
 * Sem data da brassagem: "Dia N" contado do dia da 1ª foto (`diaInicial`), legenda = hora.
 */
export function etapaDaFoto(quando, { dataBrassagem, fermentacao, diaInicial } = {}) {
  const hoje = diaLocal(quando);
  const base = diaDaData(dataBrassagem);
  if (base == null) {
    const n = hoje - (diaInicial ?? hoje) + 1;
    return { chave: `d${hoje}`, etapa: `Dia ${n}`, legenda: horaTxt(quando), dia: n };
  }
  const n = hoje - base;
  if (n < 0) return { chave: "antes", etapa: "Preparação", legenda: dataTxt(quando, false), dia: n };
  if (n === 0) return { chave: "brassagem", etapa: "Brassagem", legenda: horaTxt(quando), dia: 0 };
  const faixas = faixasFermentacao(fermentacao);
  if (!faixas.length) faixas.push({ nome: "Fermentação", ini: 0, fim: FERMENTACAO_SEM_PASSOS });
  const i = faixas.findIndex((f) => n > f.ini && n <= f.fim);
  if (i >= 0) return { chave: `f${i}`, etapa: faixas[i].nome, legenda: diaTxt(n), dia: n };
  const fim = faixas[faixas.length - 1].fim;
  if (n <= fim + DIAS_ENVASE) return { chave: "envase", etapa: "Envase", legenda: diaTxt(n), dia: n };
  return { chave: "pronta", etapa: "Pronta", legenda: diaTxt(n), dia: n };
}

/**
 * Linha do tempo: fotos (com `caminho`) em ordem de quando foram tiradas, agrupadas por etapa.
 * Devolve [{ chave, etapa, quando (texto: data ou faixa), fotos: [{ ...foto, quando, legenda, etapa, dia }] }].
 */
export function linhaDoTempo(fotos, { dataBrassagem, fermentacao } = {}) {
  const comTempo = fotos.map((f, i) => ({ ...f, quando: tempoDoNome(f.caminho)?.quando ?? f.quando ?? 0, ordem: i }))
    .sort((a, b) => a.quando - b.quando || a.ordem - b.ordem);
  const diaInicial = comTempo.length ? diaLocal(comTempo[0].quando) : null;
  const grupos = [];
  for (const f of comTempo) {
    const e = etapaDaFoto(f.quando, { dataBrassagem, fermentacao, diaInicial });
    let g = grupos[grupos.length - 1];
    if (!g || g.chave !== e.chave) grupos.push(g = { chave: e.chave, etapa: e.etapa, fotos: [] });
    g.fotos.push({ ...f, legenda: e.legenda, etapa: e.etapa, dia: e.dia });
  }
  for (const g of grupos) {
    const a = g.fotos[0], z = g.fotos[g.fotos.length - 1];
    const d1 = dataTxt(a.quando, false), d2 = dataTxt(z.quando, false);
    g.quando = d1 === d2 ? d1 : `${d1} a ${d2}`;
  }
  return grupos;
}

/** Texto completo de uma foto para o visualizador: "Primária · dia 5 · 25/04/2026 às 14:32". */
export function descricaoDaFoto(f) {
  const partes = [f.etapa];
  if (f.dia != null && f.dia > 0 && !/^Dia /.test(f.etapa)) partes.push(diaTxt(f.dia));
  partes.push(`${dataTxt(f.quando)} às ${horaTxt(f.quando)}`);
  return partes.join(" · ");
}
