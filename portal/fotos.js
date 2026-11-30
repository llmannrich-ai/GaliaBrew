// fotos.js — fotos do lote (seção "Fotos do lote" da receita; até 30/11/2026 ficavam dentro de Notas). Cada foto é REDUZIDA no aparelho antes de subir
// (lado maior até 1600 px, JPEG, alvo ~300 kB) para gastar pouco do Storage; o bucket recusa acima de 400 kB (0011).
// As fotos são gravadas na hora (não dependem do "Salvar" da receita) em <dono>/<receita>/<arquivo>.jpg.
import { el, preencher, avisar, mensagemErro, confirmar, numeroBR } from "./ui.js?v=20261130a";
import { sb } from "./estado.js?v=20261130a";
import { icone } from "./icones.js?v=20261130a";
import { dataExif, quandoTirada, nomeDaFoto, tempoDoNome, linhaDoTempo, descricaoDaFoto, dataTxt, horaTxt } from "./fotos-tempo.js?v=20261130a";

export const FOTOS = { bucket: "fotos-brassagem", lado: 1600, ladoMinimo: 700, alvoBytes: 300_000, tetoBytes: 400_000, porReceita: 12, qualidades: [0.78, 0.66, 0.54] };

/** Medidas finais: cabe em `lado` no lado maior, sem ampliar foto pequena. */
export function medidasFoto(largura, altura, lado) {
  const f = Math.min(1, lado / Math.max(largura, altura));
  return [Math.max(1, Math.round(largura * f)), Math.max(1, Math.round(altura * f))];
}

const tamanhoTxt = (bytes) => (bytes >= 1_000_000 ? `${numeroBR(bytes / 1_000_000, 1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} kB`);

function carregarImagem(arquivo) {
  return new Promise((resolver, rejeitar) => {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolver(img); };
    img.onerror = () => { URL.revokeObjectURL(url); rejeitar(new Error("Não consegui ler esta imagem.")); };
    img.src = url;
  });
}

const paraJpeg = (tela, q) => new Promise((resolver) => tela.toBlob(resolver, "image/jpeg", q));

/**
 * Reduz a foto: tenta 1600 px em três qualidades; se ainda passar do alvo, diminui o lado em 20% e repete.
 * O <img> já entrega a foto na orientação certa (EXIF do celular). Devolve { blob, largura, altura }.
 */
export async function comprimirFoto(arquivo) {
  const img = await carregarImagem(arquivo);
  if (!img.naturalWidth || !img.naturalHeight) throw new Error("Não consegui ler esta imagem.");
  const tela = document.createElement("canvas");
  let blob = null, largura = 0, altura = 0;
  for (let lado = FOTOS.lado; ; lado = Math.round(lado * 0.8)) {
    [largura, altura] = medidasFoto(img.naturalWidth, img.naturalHeight, lado);
    tela.width = largura;
    tela.height = altura;
    const ctx = tela.getContext("2d");
    ctx.fillStyle = "#fff";            // imagem com transparência vira fundo branco no JPEG
    ctx.fillRect(0, 0, largura, altura);
    ctx.drawImage(img, 0, 0, largura, altura);
    for (const q of FOTOS.qualidades) {
      blob = await paraJpeg(tela, q);
      if (!blob || blob.type !== "image/jpeg") throw new Error("Este aparelho não conseguiu reduzir a foto.");
      if (blob.size <= FOTOS.alvoBytes) return { blob, largura, altura };
    }
    if (lado * 0.8 < FOTOS.ladoMinimo) break;
  }
  if (blob.size <= FOTOS.tetoBytes) return { blob, largura, altura };
  throw new Error("Não consegui reduzir esta foto o bastante.");
}

const sorteio = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, "0")).join("");
const pasta = (dono, receitaId) => `${dono}/${receitaId}`;

async function listarFotos(dono, receitaId) {
  const balde = sb.storage.from(FOTOS.bucket);
  const { data, error } = await balde.list(pasta(dono, receitaId), { limit: 100, sortBy: { column: "name", order: "asc" } });
  if (error) throw error;
  const caminhos = (data ?? []).filter((x) => x.name && x.id !== null).map((x) => `${pasta(dono, receitaId)}/${x.name}`);
  if (!caminhos.length) return [];
  const { data: links, error: erro } = await balde.createSignedUrls(caminhos, 3600);
  if (erro) throw erro;
  return links.filter((x) => x.signedUrl).map((x) => ({ caminho: x.path, url: x.signedUrl }));
}

/** Ao excluir a receita: apaga as fotos dela (as políticas deixam o dono apagar o que está na própria pasta). */
export async function apagarFotosDaReceita(dono, receitaId) {
  const balde = sb.storage.from(FOTOS.bucket);
  const { data } = await balde.list(pasta(dono, receitaId), { limit: 100 });
  const caminhos = (data ?? []).filter((x) => x.name).map((x) => `${pasta(dono, receitaId)}/${x.name}`);
  if (caminhos.length) await balde.remove(caminhos);
}

/**
 * Seção "Fotos do lote" (30/11/2026): as fotos numa LINHA DO TEMPO da brassagem, em ordem de quando foram tiradas
 * (EXIF) e agrupadas pela etapa (Preparação, Brassagem, cada passo da fermentação, Envase, Pronta), pela data da
 * brassagem e pelos dias da fermentação da receita (fotos-tempo.js). Devolve as partes para o receitas.js montar a
 * seção: { conta, botao, corpo, atualizar }. atualizar() reorganiza quando a data ou a fermentação mudam (só se mudou).
 * Sem id (receita ainda não salva) só explica; leitura = só ver. aoContar(n) avisa quantas fotos há (seção some vazia
 * na leitura); aoPedirData abre a janela do lote (dica de quando falta a data da brassagem).
 */
export function blocoFotos({ receita: r, leitura, aoPedirData, aoContar }) {
  const fotos = [];                          // { caminho, url, tirada (a hora veio da foto?) }
  const conta = el("span", { class: "total-secao fotos-conta" });
  const corpo = el("div", { class: "fotos" });
  const parte = { conta, botao: null, corpo, atualizar: () => {} };
  if (!r.id) {
    corpo.append(el("p", { class: "nota", text: "Salve a receita para adicionar fotos." }));
    return parte;
  }
  const idEntrada = `fotos-entrada-${sorteio()}`;
  const entrada = leitura ? null : el("input", { type: "file", accept: "image/*", multiple: true, class: "so-leitor", id: idEntrada });
  if (entrada) {
    // "+" do título como nas outras seções; abre o seletor de fotos do aparelho (o campo de arquivo fica escondido).
    parte.botao = el("button", { type: "button", class: "adicionar fotos-adicionar", text: "+", title: "Adicionar fotos",
      "aria-label": "Adicionar fotos", on: { click: () => entrada.click() } });
  }
  const linha = el("div", { class: "fotos-linha" });
  const dica = el("button", { type: "button", class: "fotos-sem-data", hidden: true, on: { click: () => aoPedirData?.() } },
    "Informe a data da brassagem para separar as fotos por etapa", el("span", { "aria-hidden": "true", text: " ›" }));
  const estado = el("p", { class: "nota fotos-estado", role: "status" });
  corpo.append(linha, dica, estado);
  if (entrada) corpo.append(entrada);

  const minis = new Map();                   // caminho → botão (reaproveitado: a imagem não recarrega ao reorganizar)
  let grupos = [], assinatura = "", ocupado = false;
  const sequencia = () => grupos.flatMap((g) => g.fotos);
  const assinar = () => JSON.stringify([r.data_brassagem ?? null, (r.fermentacao ?? []).map((p) => [p.nome, p.dias]),
    fotos.map((f) => f.caminho), ocupado]);

  function mini(f, n, total) {
    let b = minis.get(f.caminho);
    if (!b) {
      b = el("button", { type: "button", class: "foto-mini", dataset: { caminho: f.caminho }, on: { click: () => abrirFoto(f.caminho) } },
        el("img", { src: f.url, alt: "", loading: "lazy", decoding: "async", draggable: "false" }), el("span", { class: "foto-legenda", "aria-hidden": "true" }));
      minis.set(f.caminho, b);
    }
    b.querySelector(".foto-legenda").textContent = f.legenda;
    b.setAttribute("aria-label", `Foto ${n} de ${total}: ${descricaoDaFoto(f)}. Abrir`);
    return b;
  }

  function desenhar(forcar = false) {
    const a = assinar();
    if (!forcar && a === assinatura) return;
    assinatura = a;
    grupos = linhaDoTempo(fotos, { dataBrassagem: r.data_brassagem, fermentacao: r.fermentacao });
    const total = fotos.length;
    let n = 0;
    const cheio = total >= FOTOS.porReceita;
    const mais = entrada && !cheio
      ? el("label", { class: `foto-mais${total ? "" : " vazio"}${ocupado ? " desligado" : ""}`, for: idEntrada },
        icone("foto"), el("span", { text: total ? "Mais fotos" : "Adicionar fotos do lote" }))
      : null;
    preencher(linha, grupos.map((g) => el("div", { class: "fotos-grupo", dataset: { etapa: g.chave } },
      el("div", { class: "fotos-etapa" }, el("b", { text: g.etapa }), el("span", { text: g.quando })),
      el("div", { class: "fotos-minis" }, g.fotos.map((f) => mini(f, ++n, total))))), mais);
    for (const c of [...minis.keys()]) if (!fotos.some((f) => f.caminho === c)) minis.delete(c);
    linha.classList.toggle("so-adicionar", !total);
    conta.textContent = total ? (leitura ? String(total) : `${total} de ${FOTOS.porReceita}`) : "";
    if (entrada) entrada.disabled = cheio || ocupado;
    if (parte.botao) parte.botao.disabled = cheio || ocupado;
    dica.hidden = leitura || !aoPedirData || Boolean(r.data_brassagem) || !total;
    if (leitura && !total && !estado.textContent) estado.textContent = "Sem fotos.";
    aoContar?.(total);
  }
  parte.atualizar = () => desenhar();

  async function enviar(arquivos) {
    const cabem = FOTOS.porReceita - fotos.length;
    const lista = arquivos.slice(0, cabem);
    if (arquivos.length > cabem) avisar(`Só cabem mais ${cabem} (limite de ${FOTOS.porReceita} fotos por receita).`, "erro");
    if (!lista.length) return;
    ocupado = true;
    desenhar();
    let feitas = 0, antes = 0, depois = 0, ultima = null;
    for (const [i, arquivo] of lista.entries()) {
      estado.textContent = lista.length > 1 ? `Reduzindo e enviando ${i + 1} de ${lista.length}…` : "Reduzindo e enviando…";
      try {
        // A hora em que a foto foi tirada sai do EXIF da ORIGINAL: a redução (canvas) apaga o EXIF.
        const cabeca = new Uint8Array(await arquivo.slice(0, 256 * 1024).arrayBuffer());
        const tirada = quandoTirada({ exif: dataExif(cabeca), ultimaModificacao: arquivo.lastModified });
        const { blob } = await comprimirFoto(arquivo);
        const caminho = `${pasta(r.dono, r.id)}/${nomeDaFoto(Date.now(), sorteio(), tirada)}`;
        const { error } = await sb.storage.from(FOTOS.bucket).upload(caminho, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
        if (error) throw error;
        fotos.push({ caminho, url: URL.createObjectURL(blob), tirada: tirada != null });
        feitas += 1; antes += arquivo.size; depois += blob.size; ultima = caminho;
        desenhar();
      } catch (e) {
        avisar(`${arquivo.name || "Foto"}: ${erroFoto(e)}`, "erro");
      }
    }
    ocupado = false;
    desenhar();
    const onde = feitas === 1 ? sequencia().find((f) => f.caminho === ultima)?.etapa : null;
    estado.textContent = feitas
      ? `${feitas === 1 ? `Foto gravada${onde ? ` em ${onde}` : ""}` : `${feitas} fotos gravadas`}: ${tamanhoTxt(depois)} (${feitas === 1 ? "a original tinha" : "as originais tinham"} ${tamanhoTxt(antes)}).`
      : "";
    // A linha do tempo rola até a foto nova (ela entra no lugar de quando foi tirada, não no fim).
    if (ultima) rolarAte(ultima);
  }
  const rolarAte = (caminho) => {
    const b = minis.get(caminho);
    if (!b) return;
    const caixa = linha.getBoundingClientRect(), m = b.getBoundingClientRect();
    linha.scrollLeft += m.left - caixa.left - (caixa.width - m.width) / 2;
  };
  entrada?.addEventListener("change", () => {
    const arquivos = [...entrada.files];
    entrada.value = "";
    enviar(arquivos);
  });

  // ---------- visualizador: tela inteira, deslizar para o lado, pinça/toque duplo para ampliar, tira de miniaturas ----------
  function abrirFoto(caminhoInicial) {
    if (document.querySelector("dialog.foto-janela")) return;
    let i = Math.max(0, sequencia().findIndex((f) => f.caminho === caminhoInicial));
    const img = el("img", { class: "foto-grande", alt: "", draggable: "false" });
    const etapaEl = el("strong", { class: "foto-etapa-txt" });
    const quandoEl = el("span", { class: "foto-quando" });
    const posicao = el("span", { class: "foto-posicao" });
    const anterior = el("button", { type: "button", class: "icone", "aria-label": "Foto anterior", text: "‹", on: { click: () => mostrar(i - 1, -1) } });
    const proxima = el("button", { type: "button", class: "icone", "aria-label": "Próxima foto", text: "›", on: { click: () => mostrar(i + 1, 1) } });
    const tira = el("div", { class: "foto-tira" });
    const area = el("div", { class: "foto-area" }, img);

    // Zoom e posição da foto (CSSOM: a CSP aceita). s = escala; x, y = deslocamento em px a partir do centro.
    let z = { s: 1, x: 0, y: 0 };
    const aplicar = (suave) => {
      img.style.transition = suave ? "transform .2s ease-out" : "none";
      img.style.transform = z.s === 1 && !z.x && !z.y ? "" : `translate(${z.x}px, ${z.y}px) scale(${z.s})`;
    };
    const limitar = () => {
      const a = area.getBoundingClientRect();
      const mx = Math.max(0, (img.offsetWidth * z.s - a.width) / 2), my = Math.max(0, (img.offsetHeight * z.s - a.height) / 2);
      z = { s: z.s, x: Math.max(-mx, Math.min(mx, z.x)), y: Math.max(-my, Math.min(my, z.y)) };
    };
    const centroArea = () => { const a = area.getBoundingClientRect(); return { x: a.left + a.width / 2, y: a.top + a.height / 2 }; };
    function ampliarEm(cx, cy) {
      if (z.s > 1.01) { z = { s: 1, x: 0, y: 0 }; aplicar(true); return; }
      const m = centroArea(), s = 2.5;
      z = { s, x: (cx - m.x) * (1 - s), y: (cy - m.y) * (1 - s) };
      limitar();
      aplicar(true);
    }

    function desenharTira() {
      preencher(tira, sequencia().map((f, n) => el("button", {
        type: "button", class: "foto-tira-item", "aria-label": `Foto ${n + 1}: ${f.etapa}`, title: f.etapa,
        on: { click: () => mostrar(n, Math.sign(n - i)) },
      }, el("img", { src: f.url, alt: "", loading: "lazy", draggable: "false" }))));
    }
    function mostrar(n, direcao = 0) {
      const lista = sequencia();
      if (!lista.length) return;
      i = Math.max(0, Math.min(lista.length - 1, n));
      const f = lista[i];
      z = { s: 1, x: 0, y: 0 };
      aplicar(false);
      img.src = f.url;
      img.alt = descricaoDaFoto(f);
      etapaEl.textContent = f.dia > 0 && !/^Dia /.test(f.etapa) ? `${f.etapa} · dia ${f.dia}` : f.etapa;
      quandoEl.textContent = `${f.tirada ? "" : "enviada em "}${dataTxt(f.quando)} às ${horaTxt(f.quando)}`;
      posicao.textContent = `${i + 1} de ${lista.length}`;
      anterior.disabled = i === 0;
      proxima.disabled = i === lista.length - 1;
      for (const v of [lista[i - 1], lista[i + 1]]) if (v) new Image().src = v.url;     // a vizinha já vem carregada
      [...tira.children].forEach((b, k) => {
        b.classList.toggle("atual", k === i);
        if (k === i) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current");
      });
      const atual = tira.children[i];
      if (atual) tira.scrollLeft += atual.getBoundingClientRect().left - tira.getBoundingClientRect().left - (tira.clientWidth - atual.offsetWidth) / 2;
      if (direcao && img.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        img.animate([{ transform: `translateX(${direcao * 48}px)`, opacity: 0.35 }, { transform: "none", opacity: 1 }], { duration: 200, easing: "ease-out" });
      }
    }

    // Gestos: 1 dedo = deslizar para a vizinha (sem zoom) ou mover (com zoom); 2 dedos = pinça; toque duplo = ampliar.
    const toques = new Map();
    let gesto = null, ultimoToque = { t: 0, x: 0, y: 0 };
    const pontos = () => [...toques.values()];
    const centro = (p) => ({ x: p.reduce((s, q) => s + q.x, 0) / p.length, y: p.reduce((s, q) => s + q.y, 0) / p.length });
    const distancia = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const comecar = () => {
      const p = pontos(), c = centro(p);
      gesto = { cx: c.x, cy: c.y, dist: p.length > 1 ? distancia(p[0], p[1]) : 0, z: { ...z }, n: p.length, t: performance.now(), andou: 0 };
    };
    area.addEventListener("pointerdown", (e) => {
      if (e.button > 0) return;
      area.setPointerCapture?.(e.pointerId);
      toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
      comecar();
    });
    area.addEventListener("pointermove", (e) => {
      if (!toques.has(e.pointerId) || !gesto) return;
      toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const p = pontos(), c = centro(p);
      gesto.andou = Math.max(gesto.andou, Math.hypot(c.x - gesto.cx, c.y - gesto.cy));
      if (p.length > 1 && gesto.n > 1 && gesto.dist > 0) {
        const m = centroArea(), s0 = gesto.z.s;
        const s = Math.max(1, Math.min(4, s0 * distancia(p[0], p[1]) / gesto.dist));
        const qx = (gesto.cx - m.x - gesto.z.x) / s0, qy = (gesto.cy - m.y - gesto.z.y) / s0;     // ponto da foto sob os dedos
        z = { s, x: c.x - m.x - qx * s, y: c.y - m.y - qy * s };
      } else if (gesto.z.s > 1.01) {
        z = { s: gesto.z.s, x: gesto.z.x + c.x - gesto.cx, y: gesto.z.y + c.y - gesto.cy };
      } else {
        const dx = c.x - gesto.cx;
        const borda = (dx > 0 && i === 0) || (dx < 0 && i === sequencia().length - 1);
        z = { s: 1, x: borda ? dx / 3 : dx, y: 0 };      // na primeira/última a foto resiste
      }
      aplicar(false);
    });
    const soltar = (e) => {
      if (!toques.has(e.pointerId)) return;
      toques.delete(e.pointerId);
      if (!gesto) return;
      if (toques.size) { comecar(); return; }        // ainda tem dedo na tela: o gesto continua daqui
      const g = gesto;
      gesto = null;
      if (g.n === 1 && g.andou < 10 && performance.now() - g.t < 350) {
        const agora = performance.now();
        if (agora - ultimoToque.t < 320 && Math.hypot(e.clientX - ultimoToque.x, e.clientY - ultimoToque.y) < 40) {
          ultimoToque = { t: 0, x: 0, y: 0 };
          ampliarEm(e.clientX, e.clientY);
        } else ultimoToque = { t: agora, x: e.clientX, y: e.clientY };
        return;
      }
      if (z.s <= 1.01) {
        const dx = z.x, n = sequencia().length;
        z = { s: 1, x: 0, y: 0 };
        if (dx < -60 && i < n - 1) return mostrar(i + 1, 1);
        if (dx > 60 && i > 0) return mostrar(i - 1, -1);
        aplicar(true);
        return;
      }
      limitar();
      aplicar(true);
    };
    area.addEventListener("pointerup", soltar);
    area.addEventListener("pointercancel", soltar);

    const excluir = leitura ? null : el("button", {
      type: "button", class: "perigo foto-excluir", text: "Excluir",
      on: {
        click: async () => {
          if (!(await confirmar("Excluir esta foto? Não dá para desfazer.", { ok: "Excluir", perigo: true }))) return;
          const f = sequencia()[i];
          const { data, error } = await sb.storage.from(FOTOS.bucket).remove([f.caminho]);
          if (error || !data?.length) return avisar(error ? erroFoto(error) : "Não foi possível excluir a foto.", "erro");
          fotos.splice(fotos.findIndex((x) => x.caminho === f.caminho), 1);
          estado.textContent = "Foto excluída.";
          desenhar(true);
          desenharTira();
          if (fotos.length) mostrar(i); else janela.close();
        },
      },
    });
    const janela = el("dialog", { class: "foto-janela", "aria-label": "Fotos do lote" },
      el("header", { class: "rel-topo" },
        el("button", { type: "button", class: "icone rel-fechar", "aria-label": "Fechar a foto", on: { click: () => janela.close() } }, icone("fechar")),
        el("div", { class: "rel-titulo" }, etapaEl, el("span", { class: "foto-sub" }, quandoEl, " · ", posicao)),
        excluir),
      area,
      el("footer", { class: "foto-pe" }, anterior, tira, proxima));
    janela.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") { e.preventDefault(); mostrar(i - 1, -1); }
      if (e.key === "ArrowRight") { e.preventDefault(); mostrar(i + 1, 1); }
    });
    const fecharNaRota = () => janela.close();
    window.addEventListener("hashchange", fecharNaRota);
    janela.addEventListener("close", () => {
      window.removeEventListener("hashchange", fecharNaRota);
      const f = sequencia()[i];
      janela.remove();
      // Volta para a linha do tempo na foto que estava aberta.
      if (f && minis.get(f.caminho)?.isConnected) { rolarAte(f.caminho); minis.get(f.caminho).focus({ preventScroll: true }); }
    });
    document.body.append(janela);
    desenharTira();
    mostrar(i);
    janela.showModal();
  }

  estado.textContent = "Carregando fotos…";
  listarFotos(r.dono, r.id).then((lista) => {
    fotos.unshift(...lista.map((f) => ({ ...f, tirada: tempoDoNome(f.caminho)?.tirada != null })));
    estado.textContent = "";
    desenhar(true);
  }).catch((e) => {
    estado.textContent = `Não consegui carregar as fotos: ${erroFoto(e)}`;
    desenhar(true);
  });
  desenhar(true);
  return parte;
}

function erroFoto(e) {
  const m = String(e?.message ?? e ?? "");
  if (/exceeded the maximum allowed size|too large|Payload/i.test(m)) return "a foto ficou grande demais para o limite.";
  if (/mime type/i.test(m)) return "tipo de arquivo não aceito.";
  if (/Bucket not found/i.test(m)) return "o armazenamento de fotos ainda não foi criado no servidor.";
  if (/row-level security/i.test(m)) return `limite de fotos atingido (${FOTOS.porReceita} por receita) ou sem permissão.`;
  return mensagemErro(e);
}
