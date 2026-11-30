// Linha do tempo das fotos do lote (fotos-tempo.js): EXIF, nome do arquivo e etapa da brassagem.
process.env.TZ = "America/Sao_Paulo";        // as contas de dia/hora são no fuso do aparelho
import { test } from "node:test";
import assert from "node:assert/strict";
import { dataExif, quandoTirada, nomeDaFoto, tempoDoNome, etapaDaFoto, linhaDoTempo, descricaoDaFoto } from "../fotos-tempo.js";

/** JPEG mínimo com EXIF: IFD0 (DateTime + ponteiro do Exif IFD) e Exif IFD (DateTimeOriginal e fuso, se houver). */
function jpegComExif({ original, fuso, ifd0, bigEndian = false } = {}) {
  const le = !bigEndian;
  const corpo = [];
  const ascii = (s) => [...Buffer.from(`${s}\0`, "latin1")];
  // TIFF: cabeçalho 8 + IFD0 (2 + 2×12 + 4) = 38; Exif IFD em 38: (2 + n×12 + 4); dados depois.
  const exifEntradas = [original && [0x9003, ascii(original)], fuso && [0x9011, ascii(fuso)]].filter(Boolean);
  const exifIfd = 38, dados0 = exifIfd + 2 + exifEntradas.length * 12 + 4;
  const t = Buffer.alloc(dados0 + 80);
  const u16 = (o, x) => (le ? t.writeUInt16LE(x, o) : t.writeUInt16BE(x, o));
  const u32 = (o, x) => (le ? t.writeUInt32LE(x, o) : t.writeUInt32BE(x, o));
  t.write(le ? "II" : "MM", 0, "latin1"); u16(2, 42); u32(4, 8);
  let dados = dados0;
  const entrada = (o, tag, tipo, valor) => {
    u16(o, tag); u16(o + 2, tipo);
    if (tipo === 2) { u32(o + 4, valor.length); if (valor.length <= 4) Buffer.from(valor).copy(t, o + 8); else { Buffer.from(valor).copy(t, dados); u32(o + 8, dados); dados += valor.length; } }
    else { u32(o + 4, 1); u32(o + 8, valor); }
  };
  u16(8, 2);
  entrada(10, 0x0132, 2, ascii(ifd0 ?? "2000:01:01 00:00:00"));
  entrada(22, 0x8769, 4, exifIfd);
  u16(exifIfd, exifEntradas.length);
  exifEntradas.forEach(([tag, v], i) => entrada(exifIfd + 2 + i * 12, tag, 2, v));
  const tiff = t.subarray(0, dados);
  const app1 = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff]);
  corpo.push(Buffer.from([0xff, 0xd8]), Buffer.from([0xff, 0xe0, 0, 4, 0, 0]),       // APP0 qualquer antes
    Buffer.from([0xff, 0xe1, (app1.length + 2) >> 8, (app1.length + 2) & 255]), app1, Buffer.from([0xff, 0xda, 0, 2]));
  return new Uint8Array(Buffer.concat(corpo));
}

test("EXIF: DateTimeOriginal na hora local, com fuso e em big endian", () => {
  assert.equal(dataExif(jpegComExif({ original: "2026:04:20 08:15:30" })), new Date(2026, 3, 20, 8, 15, 30).getTime());
  assert.equal(dataExif(jpegComExif({ original: "2026:04:20 08:15:30", fuso: "+02:00" })), Date.UTC(2026, 3, 20, 6, 15, 30));
  assert.equal(dataExif(jpegComExif({ original: "2026:04:20 08:15:30", bigEndian: true })), new Date(2026, 3, 20, 8, 15, 30).getTime());
});

test("EXIF: sem DateTimeOriginal usa o DateTime do IFD0; sem nada ou não JPEG = null", () => {
  assert.equal(dataExif(jpegComExif({ ifd0: "2025:12:31 23:59:00" })), new Date(2025, 11, 31, 23, 59).getTime());
  assert.equal(dataExif(jpegComExif({ ifd0: "0000:00:00 00:00:00" })), null);
  assert.equal(dataExif(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2])), null);
  assert.equal(dataExif(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), null);
  assert.equal(dataExif(jpegComExif({ original: "2026:04:20 08:15:30" }).subarray(0, 40)), null);   // cortado
});

test("quando tirada: EXIF, depois data do arquivo (se não for agora), senão nada", () => {
  const agora = Date.UTC(2026, 10, 30, 12);
  assert.equal(quandoTirada({ exif: 111, ultimaModificacao: 222 }, agora), 111);
  assert.equal(quandoTirada({ exif: null, ultimaModificacao: agora - 3_600_000 }, agora), agora - 3_600_000);
  assert.equal(quandoTirada({ exif: null, ultimaModificacao: agora - 60_000 }, agora), null);
  assert.equal(quandoTirada({ exif: agora + 10 * 86_400_000, ultimaModificacao: 0 }, agora), null);       // relógio errado
});

test("nome do arquivo guarda o envio e a hora tirada; nome antigo usa o envio", () => {
  const nome = nomeDaFoto(1_796_000_000_000, "a1b2c3d4", 1_790_000_000_000);
  assert.match(nome, /^[0-9a-z]{9}-a1b2c3d4-t[0-9a-z]+\.jpg$/);
  assert.deepEqual(tempoDoNome(`u/r/${nome}`), { enviada: 1_796_000_000_000, tirada: 1_790_000_000_000, quando: 1_790_000_000_000 });
  const antigo = `${(1_796_000_000_000).toString(36).padStart(9, "0")}-0f0f0f0f.jpg`;
  assert.deepEqual(tempoDoNome(antigo), { enviada: 1_796_000_000_000, tirada: null, quando: 1_796_000_000_000 });
  assert.equal(nomeDaFoto(1_796_000_000_000, "ab", null).includes("-t"), false);
  assert.equal(tempoDoNome("capa.png"), null);
});

const RECEITA = { dataBrassagem: "2026-04-20", fermentacao: [{ nome: "Primária", dias: 14 }, { nome: "Cold crash", dias: 3 }] };
const em = (d, h = 12, mi = 0) => new Date(2026, 3, d, h, mi).getTime();

test("etapa pela data da brassagem e pelos dias da fermentação", () => {
  const e = (q) => { const x = etapaDaFoto(q, RECEITA); return `${x.etapa}|${x.legenda}`; };
  assert.equal(e(em(18)), "Preparação|18/04");
  assert.equal(e(em(20, 8, 5)), "Brassagem|08:05");
  assert.equal(e(em(20, 23, 59)), "Brassagem|23:59");
  assert.equal(e(em(21, 0, 30)), "Primária|dia 1");
  assert.equal(e(new Date(2026, 4, 4).getTime()), "Primária|dia 14");        // 04/05 = dia 14
  assert.equal(e(new Date(2026, 4, 5).getTime()), "Cold crash|dia 15");
  assert.equal(e(new Date(2026, 4, 7).getTime()), "Cold crash|dia 17");
  assert.equal(e(new Date(2026, 4, 8).getTime()), "Envase|dia 18");
  assert.equal(e(new Date(2026, 4, 14).getTime()), "Envase|dia 24");
  assert.equal(e(new Date(2026, 4, 15).getTime()), "Pronta|dia 25");
  // Sem passos de fermentação: 3 semanas de "Fermentação"; passo sem dias não conta.
  assert.equal(etapaDaFoto(em(30), { dataBrassagem: "2026-04-20", fermentacao: [{ nome: "Primária", dias: null }] }).etapa, "Fermentação");
});

test("sem data da brassagem: Dia N desde a 1ª foto", () => {
  const g = linhaDoTempo([{ caminho: "x" , quando: em(22, 9) }, { caminho: "y", quando: em(20, 10) }, { caminho: "z", quando: em(20, 18, 40) }], {});
  assert.deepEqual(g.map((x) => [x.etapa, x.quando, x.fotos.map((f) => f.legenda).join(",")]),
    [["Dia 1", "20/04", "10:00,18:40"], ["Dia 3", "22/04", "09:00"]]);
});

test("linha do tempo: ordem de quando tirada, grupos por etapa, nome do arquivo manda", () => {
  const nome = (tirada, envio = Date.UTC(2026, 10, 1)) => `u/r/${nomeDaFoto(envio, "ab", tirada)}`;
  const fotos = [nome(em(25)), nome(em(20, 15)), nome(em(20, 9)), nome(new Date(2026, 4, 20).getTime()), nome(em(26))];
  const g = linhaDoTempo(fotos.map((caminho) => ({ caminho })), RECEITA);
  assert.deepEqual(g.map((x) => `${x.etapa} (${x.quando}): ${x.fotos.map((f) => f.legenda).join(", ")}`), [
    "Brassagem (20/04): 09:00, 15:00",
    "Primária (25/04 a 26/04): dia 5, dia 6",
    "Pronta (20/05): dia 30",
  ]);
  assert.equal(descricaoDaFoto(g[1].fotos[0]), "Primária · dia 5 · 25/04/2026 às 12:00");
  assert.equal(descricaoDaFoto(g[0].fotos[0]), "Brassagem · 20/04/2026 às 09:00");
});
