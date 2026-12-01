// personagem.js - personagem que conversa com os alunos (caixa de diálogo estilo RPG).
// Falas:      personagem/falas.txt
// Expressões: personagem/expressoes/<nome>.txt  (animação em ASCII: quadros separados por [quadro])
(function () {
  const PASTA = "personagem/";
  const PADRAO = ["neutro", "feliz", "triste", "surpreso", "pensando", "duvida"];
  const EXPR_TIPO = { acerto: "feliz", erro: "triste", pulou: "pensando", tempo: "surpreso" };
  let falas = null;
  const animacoes = {};
  const ultimo = {};
  let seqAcertos = 0, seqErros = 0, estiloPronto = false;

  const limpar = (s) => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

  function parseFalas(txt) {
    const r = {}; let sec = null;
    for (const bruta of txt.split(/\r\n|\r|\n/)) {
      const l = bruta.trim();
      if (l === "" || l.startsWith(";;")) continue;
      const m = l.match(/^\[(.+)\]$/);
      if (m) { sec = limpar(m[1]); r[sec] = r[sec] || []; continue; }
      if (!sec) continue;
      const p = l.match(/^([A-Za-zÀ-ÿ_-]+)\s*\|\s*(.+)$/);
      r[sec].push(p ? { expr: limpar(p[1]), texto: p[2] } : { expr: null, texto: l });
    }
    return r;
  }

  function parseExpressao(txt) {
    let ms = 300; const quadros = []; let atual = null; const solto = [];
    for (const bruta of txt.split(/\r\n|\r|\n/)) {
      const l = bruta.replace(/\s+$/, "");
      const t = l.trim();
      if (t.startsWith(";;")) continue;
      const v = t.match(/^\[velocidade\s+(\d+)\]$/i);
      if (v) { ms = Math.max(80, parseInt(v[1], 10)); continue; }
      if (t.toLowerCase() === "[quadro]") { atual = []; quadros.push(atual); continue; }
      (atual || solto).push(l);
    }
    if (!quadros.length && solto.some(x => x.trim() !== "")) quadros.push(solto);
    for (const q of quadros) while (q.length && q[q.length - 1].trim() === "") q.pop();
    const altura = Math.max(1, ...quadros.map(q => q.length));
    const largura = Math.max(1, ...quadros.map(q => Math.max(0, ...q.map(l => l.length))));
    const texto = quadros.map(q => { const c = q.slice(); while (c.length < altura) c.push(""); return c.map(l => l.padEnd(largura, " ")).join("\n"); });
    return { quadros: texto, ms };
  }

  async function expressao(nome) {
    nome = limpar(nome || "neutro");
    if (animacoes[nome] === undefined) {
      try { const a = parseExpressao(await buscarTexto(PASTA + "expressoes/" + nome + ".txt")); animacoes[nome] = a.quadros.length ? a : null; }
      catch (e) { animacoes[nome] = null; }
    }
    return animacoes[nome] || animacoes["neutro"] || null;
  }

  async function pronto() {
    if (falas) return true;
    try { falas = parseFalas(await buscarTexto(PASTA + "falas.txt")); } catch (e) { return false; }
    await Promise.all(PADRAO.map(expressao));
    return Object.keys(falas).length > 0;
  }

  const virgula = (n) => String(n).replace(".", ",");

  function variaveis(ctx) {
    const cfg = ctx.cfg || {}, total = ctx.total || 0;
    const primeiro = String((typeof ALUNO_ATUAL !== "undefined" && ALUNO_ATUAL) || "aluno").trim().split(/\s+/)[0];
    return {
      nome: primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase(),
      quiz: ctx.nome || "", total,
      valor: cfg.pontuacao === "dez" ? virgula(fmt(10 / (total || 1))) : "1",
      escala: cfg.pontuacao === "dez" ? "de 0 a 10" : "de 0 a " + total,
      tempo: cfg.tempo > 0 ? "Você tem " + cfg.tempo + " segundos por questão" : "Sem limite de tempo",
      ganho: virgula(fmt(Number(cfg.ganho) || 0)), perda: virgula(fmt(Number(cfg.perda) || 0)), meta: cfg.meta,
      ordem: cfg.ordem === "sequencial" ? "ordem sequencial" : "ordem aleatória",
    };
  }
  const preencher = (t, v) => t.replace(/\{(\w+)\}/g, (m, k) => (v[k] !== undefined ? String(v[k]) : m));

  function sortear(chave) {
    const l = falas && falas[chave];
    if (!l || !l.length) return null;
    let i = Math.floor(Math.random() * l.length);
    if (l.length > 1 && ultimo[chave] === i) i = (i + 1) % l.length;
    ultimo[chave] = i;
    return l[i];
  }

  function garantirEstilo() {
    if (estiloPronto) return;
    estiloPronto = true;
    const s = document.createElement("style");
    s.textContent = `.dialogo { display: flex; gap: 10px; align-items: flex-start; border: 2px solid var(--destaque); background: var(--fundo-caixa); padding: 8px; margin: 10px 0; cursor: pointer; }
.dialogo .rosto { margin: 0; flex: 0 0 auto; white-space: pre; overflow: hidden; line-height: 1.1; color: var(--destaque); font-family: inherit; }
.dialogo .fala-col { flex: 1; min-width: 0; }
.dialogo .fala { white-space: pre-line; font-size: 14px; line-height: 1.4; color: var(--texto); }
.dialogo .seta { color: var(--destaque); animation: piscar-seta 0.8s step-start infinite; }
@keyframes piscar-seta { 50% { opacity: 0; } }`;
    document.head.appendChild(s);
  }

  function criarDialogo(corpo) {
    garantirEstilo();
    const caixa = document.createElement("div"); caixa.className = "dialogo";
    const rosto = document.createElement("pre"); rosto.className = "rosto";
    const col = document.createElement("div"); col.className = "fala-col";
    const fala = document.createElement("div"); fala.className = "fala";
    const seta = document.createElement("span"); seta.className = "seta"; seta.textContent = "▼ toque para continuar"; seta.style.visibility = "hidden";
    col.appendChild(fala); col.appendChild(seta);
    caixa.appendChild(rosto); caixa.appendChild(col);
    corpo.appendChild(caixa);
    return { caixa, rosto, fala, seta, parar: null };
  }

  async function pintarRosto(d, nome) {
    if (d.parar) { d.parar(); d.parar = null; }
    const a = await expressao(nome);
    if (!a) { d.rosto.style.display = "none"; return; }
    d.rosto.style.display = "";
    const cols = Math.max(...a.quadros[0].split("\n").map(l => l.length));
    const larg = (d.caixa.clientWidth || 320) * 0.38;
    const alturaLinhas = a.quadros[0].split("\n").length;
    d.rosto.style.fontSize = Math.max(6, Math.min(15, larg / (cols * 0.6), 112 / (alturaLinhas * 1.1))).toFixed(1) + "px";
    let i = 0;
    d.rosto.textContent = a.quadros[0];
    if (a.quadros.length > 1) {
      const id = setInterval(() => {
        if (d.rosto.isConnected === false) { clearInterval(id); return; }
        i = (i + 1) % a.quadros.length;
        d.rosto.textContent = a.quadros[i];
      }, a.ms);
      d.parar = () => clearInterval(id);
    }
  }

  function escrever(d, texto, rapido) {
    return new Promise(resolver => {
      d.fala.textContent = "";
      let i = 0, pular = false;
      const aoToque = () => { pular = true; };
      d.caixa.addEventListener("click", aoToque);
      const fim = () => { d.caixa.removeEventListener("click", aoToque); d.fala.textContent = texto; resolver(); };
      const base = CONFIG.velocidade;
      const ms = !base ? 0 : (rapido ? Math.max(5, Math.floor(base * 0.6)) : base);
      if (!ms) { fim(); return; }
      const passo = () => {
        if (pular || d.caixa.isConnected === false) { fim(); return; }
        i++;
        d.fala.textContent = texto.slice(0, i);
        if (i % 2 === 0) somTecla();
        if (i >= texto.length) { fim(); return; }
        setTimeout(passo, ms);
      };
      passo();
    });
  }

  function aguardarToque(d) {
    return new Promise(resolver => {
      d.seta.style.visibility = "visible";
      const f = () => { d.caixa.removeEventListener("click", f); d.seta.style.visibility = "hidden"; resolver(); };
      d.caixa.addEventListener("click", f);
    });
  }

  async function apresentar(corpo, ctx) {
    seqAcertos = 0; seqErros = 0;
    const modo = ctx.cfg && ctx.cfg.modo === "desafio" ? "desafio" : "normal";
    const v = variaveis(ctx);
    const paginas = (falas["apresentacao " + modo] || []).map(x => ({ expr: x.expr || "neutro", texto: preencher(x.texto, v) }));
    const inc = sortear("incentivo " + modo);
    if (inc) paginas.push({ expr: inc.expr || (modo === "desafio" ? "duvida" : "feliz"), texto: preencher(inc.texto, v) });
    if (!paginas.length) return;
    const d = criarDialogo(corpo);
    let fim;
    const fechou = new Promise(r => { fim = r; });
    (async () => {
      try {
        for (let i = 0; i < paginas.length; i++) {
          pintarRosto(d, paginas[i].expr);
          await escrever(d, paginas[i].texto);
          if (i < paginas.length - 1) await aguardarToque(d);
        }
        corpo.appendChild(criarBotao("Começar", () => { if (d.parar) d.parar(); fim(); }));
      } catch (e) { fim(); }
    })();
    await fechou;
  }

  function reagir(corpoQ, tipo, ctx) {
    if (!falas) return;
    const modo = ctx.cfg && ctx.cfg.modo === "desafio" ? "desafio" : "normal";
    if (tipo === "acerto") { seqAcertos++; seqErros = 0; }
    else if (tipo === "erro" || tipo === "tempo") { seqErros++; seqAcertos = 0; }
    let chave, exprPadrao = EXPR_TIPO[tipo];
    if (tipo === "acerto" && seqAcertos >= 3 && seqAcertos % 3 === 0 && falas["sequencia acertos"]) { chave = "sequencia acertos"; exprPadrao = "surpreso"; }
    else if ((tipo === "erro" || tipo === "tempo") && seqErros >= 3 && seqErros % 3 === 0 && falas["sequencia erros"]) { chave = "sequencia erros"; exprPadrao = "triste"; }
    else chave = [tipo + " " + modo, tipo].find(k => falas[k] && falas[k].length);
    const linha = chave ? sortear(chave) : null;
    if (!linha) return;
    const d = criarDialogo(corpoQ);
    pintarRosto(d, linha.expr || exprPadrao).catch(() => {});
    escrever(d, preencher(linha.texto, variaveis(ctx)), true).catch(() => {});
  }

  function espera(local, ctx) {
    if (!falas || !falas["sala de espera"]) return;
    const v = variaveis(ctx || { cfg: {}, total: 0 });
    const d = criarDialogo(local);
    let id = null;
    const falar = () => {
      if (d.caixa.isConnected === false) { clearInterval(id); if (d.parar) d.parar(); return; }
      const l = sortear("sala de espera");
      if (!l) return;
      pintarRosto(d, l.expr || "neutro").catch(() => {});
      escrever(d, preencher(l.texto, v), true).catch(() => {});
    };
    falar();
    id = setInterval(falar, 12000);
  }

  function resultado(corpo, ctx) {
    if (!falas) return;
    const base = ctx.respondidas > 0 ? ctx.respondidas : (ctx.total || 0);
    const pct = base > 0 ? (ctx.acertos || 0) / base : 0;
    let chave = pct >= 0.9 ? "resultado otimo" : pct >= 0.7 ? "resultado bom" : pct >= 0.5 ? "resultado medio" : "resultado ruim";
    if (ctx.atingiuMeta && falas["resultado meta"]) chave = "resultado meta";
    const linha = sortear(chave);
    if (!linha) return;
    const d = criarDialogo(corpo);
    pintarRosto(d, linha.expr || (ctx.atingiuMeta || pct >= 0.7 ? "feliz" : pct >= 0.5 ? "pensando" : "triste")).catch(() => {});
    escrever(d, preencher(linha.texto, variaveis(ctx)), true).catch(() => {});
  }

  window.PERSONAGEM = { pronto, apresentar, reagir, espera, resultado, _parseFalas: parseFalas, _parseExpressao: parseExpressao, _variaveis: variaveis, _preencher: preencher };
})();
