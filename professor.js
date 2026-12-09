// Painel do professor - só é carregado depois da senha. Usa as funções do index.html.

window.telaProfessor = function () {
  const corpo = cabecalho("Professor");
  corpo.appendChild(criarBotao('<span class="rotulo">›</span>Configurar quizzes', profListaQuizzes));
  corpo.appendChild(criarBotao('<span class="rotulo">›</span>Organizar quizzes', profOrganizarTurma));
  corpo.appendChild(criarBotao('<span class="rotulo">›</span>Acompanhar turma', profEscolherTurma));
  corpo.appendChild(criarBotao('<span class="rotulo">›</span>Gerar planilha', profEscolherTurmaPlanilha));
  corpo.appendChild(criarBotao('<span class="rotulo">›</span>Ranking dos minijogos', profRanking));
  corpo.appendChild(criarBotao('<span class="rotulo">›</span>Diagnóstico do sistema', profDiagnostico));
  corpo.appendChild(criarBotao('<span class="rotulo">›</span>Erros recentes', profErros));
  corpo.appendChild(criarBotao("Sair do painel", telaLogin));
  const versao = document.createElement("p");
  versao.className = "rodape-dica";
  versao.textContent = "painel v18 (diagnóstico e erros)";
  corpo.appendChild(versao);
};

async function profListaQuizzes() {
  const corpo = cabecalho("Configurar quizzes");
  let arquivos = [];
  try {
    arquivos = await buscarLista("perguntas/lista.txt");
  } catch (e) {
    await digitarParagrafo(corpo, "Não encontrei perguntas/lista.txt.", "erro-texto");
  }
  for (const arquivo of arquivos) {
    const nome = arquivo.replace(".txt", "");
    corpo.appendChild(criarBotao('<span class="rotulo">›</span>' + nome, () => profConfigQuiz(nome, null)));
  }
  corpo.appendChild(criarBotao("Voltar", window.telaProfessor));
}

const contagemQuestoes = {};

async function profConfigQuiz(nome, cfgEmEdicao) {
  const corpo = cabecalho("Config: " + nome);
  const cfg = cfgEmEdicao || await carregarConfigQuiz(nome);

  if (contagemQuestoes[nome] === undefined) {
    try { contagemQuestoes[nome] = carregarQuestoes(await buscarTexto("perguntas/" + nome + ".txt")).length; }
    catch (e) { contagemQuestoes[nome] = null; }
  }
  const n = contagemQuestoes[nome];

  const ciclo = (rotulo, campo, valores, formatar) => {
    corpo.appendChild(criarBotao(
      '<span class="rotulo">›</span>' + rotulo + ": " + formatar(cfg[campo]),
      () => {
        const i = valores.indexOf(cfg[campo]);
        cfg[campo] = valores[(i + 1) % valores.length];
        profConfigQuiz(nome, cfg);
      }
    ));
  };

  ciclo("Ordem das questões", "ordem", ["aleatoria", "sequencial"], v => v === "aleatoria" ? "Aleatória" : "Sequencial");
  ciclo("Modo", "modo", ["normal", "desafio"], v => v === "normal" ? "Normal" : "Desafio (pode pular)");
  if (cfg.modo === "normal") {
    ciclo("Pontuação", "pontuacao", ["dez", "pontos"], v => v === "dez" ? "Nota de 0 a 10" : "1 ponto por questão");
  }
  ciclo("Tempo por questão", "tempo", [0, 15, 30, 45, 60, 90, 120], v => v ? v + "s" : "Livre");
  ciclo("Se o aluno sair no meio", "retomar", ["auto", "liberacao"], v => v === "liberacao" ? "Só com a minha liberação" : "Retoma sozinho");
  ciclo("Prazo para voltar sozinho", "prazoRetomar", [0, 2, 5, 10, 15, 30], v => v ? v + " min" : "Sem prazo");
  if (cfg.modo === "desafio") {
    ciclo("Pontos por acerto", "ganho", [0.5, 1, 2, 5], v => "+" + v);
    ciclo("Pontos por erro", "perda", [0, 0.5, 1, 2, 5], v => "-" + v);
    ciclo("Meta para terminar", "meta", [5, 10, 15, 20, 25, 30, 50], v => v + " pontos");
    if (n) {
      const precisa = Math.ceil(cfg.meta / cfg.ganho);
      const info = document.createElement("p");
      info.className = precisa > n ? "erro-texto" : "destaque-texto";
      info.textContent = precisa > n
        ? `ATENÇÃO: o quiz tem ${n} questões e a meta exige ${precisa} acertos. Não dá para atingir.`
        : `O quiz tem ${n} questões; a meta exige ${precisa} acertos (${Math.round(precisa / n * 100)}% das questões).`;
      corpo.appendChild(info);
    }
  }

  const aviso = document.createElement("p");
  aviso.className = "rodape-dica";
  corpo.appendChild(aviso);

  corpo.appendChild(criarBotao("Salvar", async () => {
    if (!window.firebasePronto) { aviso.textContent = "Firebase não está pronto."; return; }
    try {
      await window.firestoreSetDoc(window.firestoreDoc(window.firestoreDB, "configuracoes", nome), cfg);
      aviso.textContent = "Configuração salva.";
    } catch (e) {
      console.error(e);
      aviso.textContent = "Não foi possível salvar" + profMotivoErro(e);
    }
  }));
  corpo.appendChild(criarBotao("Voltar", profListaQuizzes));
}


// ===== ACOMPANHAR TURMA AO VIVO + CONTROLES =====

function profMotivoErro(e) {
  const cod = e && e.code ? e.code : "";
  if (cod === "permission-denied") return " (permission-denied): atualize as regras do Firebase.";
  return (cod ? " (" + cod + ")" : "") + ". Verifique a internet.";
}

let PROF_FS_URL = "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
let profParar = null;

function profEstadoAluno(s, agora) {
  const OFF = "var(--linha)", AMBAR = "#ffb000", ERRO = "var(--erro)", ON = "var(--destaque)";
  if (!s) return { quiz: "—", acao: "offline", codigo: "offline", pontos: "—", cor: OFF, corQuiz: OFF, on: false };
  const quiz = s.quizAtual || "—";
  const pontos = s.pontos !== undefined ? fmt(s.pontos) : "—";
  const sufixo = s.saidas ? " ⚠" + s.saidas : "";
  const est = (acao, codigo, cor, corQuiz, on) => ({ quiz, acao: acao + sufixo, codigo, pontos, cor, corQuiz, on });
  if (s.bloqueado) return { quiz, acao: "bloqueado", codigo: "bloqueado", pontos, cor: ERRO, corQuiz: ERRO, on: false };
  if (!s.ativo) return est("offline", "offline", OFF, OFF, false);
  if (s.fora) return est("fora do app", "fora", AMBAR, AMBAR, false);
  const parado = !s.ultimoPing || (agora - new Date(s.ultimoPing).getTime()) > 60000;
  if (parado) {
    const seg = s.ultimoPing ? Math.round((agora - new Date(s.ultimoPing).getTime()) / 1000) : 0;
    return est("sem sinal" + (seg ? " há " + (seg < 90 ? seg + "s" : Math.round(seg / 60) + " min") : ""), "offline", OFF, OFF, false);
  }
  if (!s.acao) return { quiz: "—", acao: "no menu", codigo: "menu", pontos: "—", cor: "var(--texto)", corQuiz: ON, on: true };
  const cores = { lendo: "var(--texto)", acertou: ON, errou: ERRO, pulou: AMBAR, tempo: AMBAR, terminou: ON, espera: AMBAR };
  const nomes = { tempo: "tempo esgotado", espera: "na espera", minijogo: "no minijogo" };
  return est(nomes[s.acao] || s.acao, s.acao, cores[s.acao] || "var(--texto)", ON, true);
}

function profInjetarEstilo() {
  if (document.getElementById("estilo-prof")) return;
  const s = document.createElement("style");
  s.id = "estilo-prof";
  s.textContent = ".tab-prof{width:100%;border-collapse:collapse;font-size:12px}.tab-prof th,.tab-prof td{text-align:left;padding:6px 4px;border-bottom:1px solid var(--linha)}.tab-prof th{color:var(--destaque);font-weight:normal}.tab-wrap{overflow-x:auto}.tab-prof tr.lin-aluno td{border-bottom:none;padding-bottom:2px}.acoes-prof{padding:2px 4px 10px!important}.mini-prof{background:var(--fundo-caixa);border:1px solid var(--linha);color:var(--texto);font-family:inherit;font-size:13px;padding:6px 12px;margin-right:6px;cursor:pointer}";
  document.head.appendChild(s);
}

function profMiniBotao(texto, aoClicar) {
  const b = document.createElement("button");
  b.className = "mini-prof";
  b.textContent = texto;
  b.onclick = (ev) => { ev.stopPropagation(); aoClicar(); };
  return b;
}

async function profEscolherTurma() {
  if (profParar) { profParar(); profParar = null; }
  const corpo = cabecalho("Acompanhar turma");
  const turmas = (await carregarTurmasCache()).filter(t => t.arquivo);
  if (!turmas.length) await digitarParagrafo(corpo, "Nenhuma turma com lista de alunos em turmas.txt.", "erro-texto");
  for (const t of turmas) corpo.appendChild(criarBotao('<span class="rotulo">›</span>' + t.titulo, () => profAcompanhar(t)));
  corpo.appendChild(criarBotao("Voltar", window.telaProfessor));
}

async function profAcompanhar(turma) {
  profInjetarEstilo();
  const corpo = cabecalho(turma.titulo);
  if (!window.firebasePronto) {
    await digitarParagrafo(corpo, "Firebase não está pronto.", "erro-texto");
    corpo.appendChild(criarBotao("Voltar", profEscolherTurma));
    return;
  }
  const fs = await import(PROF_FS_URL);
  const db = window.firestoreDB;
  const roster = await carregarRoster(turma.arquivo);

  const resumo = document.createElement("p");
  resumo.className = "destaque-texto";
  corpo.appendChild(resumo);

  let bloqueada = false;
  const refSala = fs.doc(db, "salas", idSessao(turma.titulo));
  const btnSala = criarBotao("", async () => {
    try { await fs.setDoc(refSala, { turma: turma.titulo, bloqueada: !bloqueada }); }
    catch (e) { resumo.textContent = "Não consegui alterar a sala" + profMotivoErro(e); }
  }, false, { semSom: true });
  const pintarSala = () => {
    btnSala.className = "opcao" + (bloqueada ? " selecionada" : "");
    btnSala.textContent = bloqueada ? "Sala BLOQUEADA: toque para liberar todos" : "Sala LIBERADA: toque para bloquear (sala de espera)";
  };
  pintarSala();
  corpo.appendChild(btnSala);

  const wrap = document.createElement("div");
  wrap.className = "tab-wrap";
  const tabela = document.createElement("table");
  tabela.className = "tab-prof";
  wrap.appendChild(tabela);
  corpo.appendChild(wrap);

  const cab = document.createElement("tr");
  for (const t of ["Aluno", "Quiz", "Ação", "Nota"]) { const th = document.createElement("th"); th.textContent = t; cab.appendChild(th); }
  tabela.appendChild(cab);

  let cache = {};
  const linhas = roster.map(aluno => {
    const id = idSessao(aluno.nome);
    const tr = document.createElement("tr");
    tr.className = "lin-aluno";
    const cel = [0, 1, 2, 3].map(() => { const td = document.createElement("td"); tr.appendChild(td); return td; });
    cel[0].textContent = aluno.nome;
    const btnBloq = profMiniBotao("Bloquear", () => {
      const s = cache[id];
      fs.setDoc(fs.doc(db, "sessoes", id), { bloqueado: !(s && s.bloqueado) }, { merge: true }).catch(() => {});
    });
    const trAcoes = document.createElement("tr");
    const tdAcoes = document.createElement("td");
    tdAcoes.colSpan = 4;
    tdAcoes.className = "acoes-prof";
    tdAcoes.appendChild(btnBloq);
    tdAcoes.appendChild(profMiniBotao("Resultados", () => profResultadosAluno(turma, aluno)));
    trAcoes.appendChild(tdAcoes);
    tabela.appendChild(tr);
    tabela.appendChild(trAcoes);
    return { id, cel, btnBloq };
  });

  const atualizar = () => {
    const agora = Date.now();
    let online = 0, terminaram = 0, espera = 0;
    for (const l of linhas) {
      const s = cache[l.id];
      const e = profEstadoAluno(s, agora);
      if (e.on) online++;
      if (e.codigo === "terminou") terminaram++;
      if (e.codigo === "espera") espera++;
      l.cel[1].textContent = e.quiz;
      l.cel[2].textContent = e.acao;
      l.cel[3].textContent = e.pontos;
      l.cel[0].style.color = e.corQuiz;
      l.cel[1].style.color = e.corQuiz;
      l.cel[2].style.color = e.cor;
      l.cel[3].style.color = e.cor;
      l.btnBloq.textContent = (s && s.bloqueado) ? "Liberar" : "Bloquear";
    }
    resumo.textContent = "Online: " + online + " de " + roster.length + " | Na espera: " + espera + " | Terminaram: " + terminaram;
  };
  atualizar();

  const cancelar = fs.onSnapshot(fs.collection(db, "sessoes"),
    (snap) => { cache = {}; snap.forEach(d => { cache[d.id] = d.data(); }); atualizar(); },
    () => { resumo.textContent = "Erro ao ouvir o Firebase."; });
  const relogio = setInterval(atualizar, 5000);
  const cancelarSala = fs.onSnapshot(refSala, (snap) => { bloqueada = snap.exists() && (snap.data() || {}).bloqueada === true; pintarSala(); }, () => {});
  profParar = () => { cancelar(); cancelarSala(); clearInterval(relogio); };

  corpo.appendChild(criarBotao("Voltar", () => { profParar(); profParar = null; profEscolherTurma(); }));
}

async function profResultadosAluno(turma, aluno) {
  if (profParar) { profParar(); profParar = null; }
  const corpo = cabecalho(aluno.nome);
  const fs = await import(PROF_FS_URL);
  const docs = [];
  try {
    const snap = await fs.getDocs(fs.query(fs.collection(window.firestoreDB, "resultados"), fs.where("aluno", "==", aluno.nome)));
    snap.forEach(d => docs.push(d));
  } catch (e) {
    await digitarParagrafo(corpo, "Erro ao ler os resultados.", "erro-texto");
  }
  if (!docs.length) await digitarParagrafo(corpo, "Nenhum resultado registrado.");
  for (const d of docs) {
    const r = d.data();
    const emAndamento = r.status === "andamento";
    const completo = emAndamento && Array.isArray(r.respostas) && r.respostas.length > 0 && !r.respostas.some(x => x == null || x === "-");
    const extra = (r.saidas ? " ⚠" + r.saidas + " saídas" : "") + (r.retomadas ? " ↺" + r.retomadas + " retomadas" : "");
    const rotulo = r.quiz + (completo ? " — RESPONDEU TUDO, falta o envio final (" : emAndamento ? " — NÃO CONCLUÍDO (parcial " : " — nota ") + fmt(r.nota) + (emAndamento ? ")" : "") + extra;
    if (emAndamento) {
      const lib = criarBotao("", async () => {
        try { await fs.setDoc(d.ref, { liberadoRetomar: true }, { merge: true }); lib.textContent = "Liberado: o aluno já pode continuar ✓"; }
        catch (e) { lib.textContent = "Não consegui liberar" + profMotivoErro(e); }
      }, false, { semSom: true });
      lib.textContent = (completo ? "Liberar para finalizar: " : "Liberar para continuar: ") + r.quiz;
      corpo.appendChild(lib);
    }
    let pendente = false;
    const b = criarBotao("", async () => {
      if (!pendente) { pendente = true; b.textContent = "Toque de novo para APAGAR: " + rotulo; return; }
      await fs.deleteDoc(d.ref);
      profResultadosAluno(turma, aluno);
    }, false, { semSom: true });
    b.textContent = "Apagar: " + rotulo;
    corpo.appendChild(b);
  }
  corpo.appendChild(criarBotao("Voltar", () => profAcompanhar(turma)));
}


// ===== ETAPA 4: PLANILHA (.xlsx) =====

const PROF_CORES = {
  ok: "FFE2F0D9", erro: "FFFADBD8", gabarito: "FFFFF2CC", media: "FFD9EAD3",
  adequado: "FF1B5E20", intermediario: "FFA9D18E", critico: "FFFFD966", muito_critico: "FFFF0000",
};
const PROF_FAIXAS = [["adequado", "Adequado (75% ou mais)"], ["intermediario", "Intermediário (50 a 75%)"], ["critico", "Crítico (25 a 50%)"], ["muito_critico", "Muito crítico (abaixo de 25%)"]];

function profFaixa(p) { return p >= 75 ? "adequado" : p >= 50 ? "intermediario" : p >= 25 ? "critico" : "muito_critico"; }

function profMontarPlanilha(roster, docs, quiz, turma) {
  const gabarito = docs[0].gabarito || [];
  const n = gabarito.length;
  const porNome = {};
  docs.forEach(d => { porNome[d.aluno] = d; });
  const nomes = roster.map(a => a.nome);
  docs.forEach(d => { if (!nomes.includes(d.aluno)) nomes.push(d.aluno); });

  const cfg0 = Object.assign({ modo: "normal", pontuacao: "dez", ganho: 1, perda: 1, meta: 10 }, docs[0].config || {});
  const rotuloNota = (cfg0.modo === "desafio" || cfg0.pontuacao === "pontos") ? "Pontos" : "Nota";

  const linhas = [];
  const certos = new Array(n).fill(0), validos = new Array(n).fill(0);
  const contagemFaixas = { adequado: 0, intermediario: 0, critico: 0, muito_critico: 0 };
  let somaNotas = 0, respondentes = 0;

  for (const nome of nomes) {
    const d = porNome[nome];
    if (!d) { linhas.push({ nome, feito: false }); continue; }
    const cfg = Object.assign({}, cfg0, d.config || {});
    const desafio = cfg.modo === "desafio";
    const resp = d.respostas || [];
    const estados = [], celulas = [];
    let acertos = 0, erros = 0;
    for (let i = 0; i < n; i++) {
      const r = resp[i] === undefined ? "-" : resp[i];
      celulas.push(r);
      let est = "branco";
      const letra = /^[A-E]$/.test(r);
      if (letra) est = r === gabarito[i] ? "ok" : "erro";
      else if (r === "T" && !desafio) est = "erro";
      estados.push(est);
      if (est === "ok") acertos++;
      if (est === "erro" && letra) erros++;
      if (est !== "branco") { validos[i]++; if (est === "ok") certos[i]++; }
    }
    let pontos, percentual;
    if (desafio) { pontos = acertos * cfg.ganho - erros * cfg.perda; percentual = cfg.meta > 0 ? Math.max(0, pontos) / cfg.meta * 100 : 0; }
    else if (cfg.pontuacao === "pontos") { pontos = acertos; percentual = n ? acertos / n * 100 : 0; }
    else { pontos = n ? acertos * 10 / n : 0; percentual = pontos * 10; }
    pontos = Math.round(pontos * 100) / 100;
    const faixa = profFaixa(percentual);
    contagemFaixas[faixa]++;
    somaNotas += pontos;
    respondentes++;
    linhas.push({ nome, feito: true, parcial: d.status === "andamento" && (d.respostas || []).some(x => x == null || x === "-"), celulas, estados, acertos, pontos, faixa });
  }
  const percentuais = certos.map((c, i) => validos[i] ? Math.round(c / validos[i] * 1000) / 10 : null);
  const media = respondentes ? Math.round(somaNotas / respondentes * 100) / 100 : null;
  return { titulo: quiz + " - " + turma, n, gabarito, rotuloNota, linhas, percentuais, media, contagemFaixas, respondentes };
}

function profCarregarExcelJS() {
  if (window.ExcelJS) return Promise.resolve();
  const urls = ["https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js", "https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js"];
  return new Promise((resolve, reject) => {
    const tentar = (i) => {
      if (i >= urls.length) { reject(new Error("biblioteca de planilha indisponível")); return; }
      const s = document.createElement("script");
      s.src = urls[i];
      s.onload = () => (window.ExcelJS ? resolve() : tentar(i + 1));
      s.onerror = () => tentar(i + 1);
      document.head.appendChild(s);
    };
    tentar(0);
  });
}

async function profBaixarPlanilha(plan) {
  await profCarregarExcelJS();
  const wb = new window.ExcelJS.Workbook();
  const ws = wb.addWorksheet(plan.titulo.replace(/[:\\\/?*\[\]]/g, "-").slice(0, 31));
  const pintar = (cel, argb) => { cel.fill = { type: "pattern", pattern: "solid", fgColor: { argb } }; };
  const claro = (faixa) => (faixa === "adequado" || faixa === "muito_critico") ? "FFFFFFFF" : "FF000000";
  const n = plan.n;

  const titulo = ws.addRow([plan.titulo]);
  ws.mergeCells(1, 1, 1, n + 3);
  titulo.font = { bold: true, size: 14 };
  titulo.alignment = { horizontal: "center" };

  ws.addRow(["Aluno"].concat(Array.from({ length: n }, (_, i) => "Q" + (i + 1))).concat(["Acertos", plan.rotuloNota])).font = { bold: true };
  const gab = ws.addRow(["GABARITO"].concat(plan.gabarito).concat(["", ""]));
  gab.font = { bold: true };
  gab.eachCell(c => pintar(c, PROF_CORES.gabarito));

  for (const l of plan.linhas) {
    if (!l.feito) { ws.addRow([l.nome].concat(new Array(n).fill("-")).concat(["-", "-"])); continue; }
    const row = ws.addRow([l.nome + (l.parcial ? " (não concluiu)" : "")].concat(l.celulas).concat([l.acertos, l.pontos]));
    l.estados.forEach((est, i) => { if (est === "ok" || est === "erro") pintar(row.getCell(2 + i), PROF_CORES[est]); });
    const cn = row.getCell(3 + n);
    pintar(cn, PROF_CORES[l.faixa]);
    cn.font = { bold: true, color: { argb: claro(l.faixa) } };
  }

  const rp = ws.addRow(["% Acertos"].concat(plan.percentuais.map(p => p === null ? "-" : p + "%")).concat(["Média", plan.media === null ? "-" : plan.media]));
  rp.font = { bold: true };
  pintar(rp.getCell(n + 2), PROF_CORES.media);
  pintar(rp.getCell(n + 3), PROF_CORES.media);
  ws.addRow([]);
  for (const [chave, rotulo] of PROF_FAIXAS) {
    const r = ws.addRow([rotulo, plan.contagemFaixas[chave]]);
    pintar(r.getCell(1), PROF_CORES[chave]);
    r.getCell(1).font = { bold: true, color: { argb: claro(chave) } };
  }
  ws.getColumn(1).width = 30;
  for (let i = 2; i <= n + 3; i++) ws.getColumn(i).width = 8;

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = plan.titulo.replace(/[\\\/:*?"<>|]/g, "-") + ".xlsx";
  document.body.appendChild(a);
  a.click();
  if (a.remove) a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function profEscolherTurmaPlanilha() {
  const corpo = cabecalho("Gerar planilha");
  const turmas = (await carregarTurmasCache()).filter(t => t.arquivo);
  if (!turmas.length) await digitarParagrafo(corpo, "Nenhuma turma com lista de alunos em turmas.txt.", "erro-texto");
  for (const t of turmas) corpo.appendChild(criarBotao('<span class="rotulo">›</span>' + t.titulo, () => profEscolherQuizPlanilha(t)));
  corpo.appendChild(criarBotao("Voltar", window.telaProfessor));
}

async function profEscolherQuizPlanilha(turma) {
  const corpo = cabecalho(turma.titulo);
  let arquivos = [];
  try { arquivos = await buscarLista("perguntas/lista.txt"); } catch (e) {}
  for (const arq of arquivos) {
    const nome = arq.replace(".txt", "");
    corpo.appendChild(criarBotao('<span class="rotulo">›</span>' + nome, () => profGerarPlanilha(turma, nome)));
  }
  corpo.appendChild(criarBotao("Voltar", profEscolherTurmaPlanilha));
}

async function profGerarPlanilha(turma, quiz) {
  const corpo = cabecalho("Planilha");
  const aviso = document.createElement("p");
  aviso.textContent = "Buscando resultados...";
  corpo.appendChild(aviso);
  try {
    const fs = await import(PROF_FS_URL);
    const snap = await fs.getDocs(fs.query(fs.collection(window.firestoreDB, "resultados"), fs.where("quiz", "==", quiz)));
    const docs = [];
    snap.forEach(d => { const x = d.data(); if (x.turma === turma.titulo) docs.push(x); });
    if (!docs.length) {
      aviso.textContent = "Nenhum aluno desta turma fez este quiz ainda.";
    } else {
      const roster = await carregarRoster(turma.arquivo);
      const plan = profMontarPlanilha(roster, docs, quiz, turma.titulo);
      await profBaixarPlanilha(plan);
      aviso.className = "destaque-texto";
      aviso.textContent = "Planilha gerada: " + plan.titulo + ".xlsx (veja em Downloads). " + plan.respondentes + " de " + roster.length + " alunos já fizeram. Média: " + (plan.media === null ? "-" : fmt(plan.media)) + ".";
    }
  } catch (e) {
    console.error(e);
    aviso.className = "erro-texto";
    aviso.textContent = "Não consegui gerar a planilha. Verifique a internet e tente de novo.";
  }
  corpo.appendChild(criarBotao("Gerar de novo", () => profGerarPlanilha(turma, quiz)));
  corpo.appendChild(criarBotao("Voltar", () => profEscolherQuizPlanilha(turma)));
}


// ===== ETAPA 9: ORGANIZAR QUIZZES POR TURMA =====

async function profOrganizarTurma() {
  const corpo = cabecalho("Organizar quizzes");
  const turmas = (await carregarTurmasCache()).filter(t => t.arquivo);
  if (!turmas.length) await digitarParagrafo(corpo, "Nenhuma turma com lista de alunos em turmas.txt.", "erro-texto");
  for (const t of turmas) corpo.appendChild(criarBotao('<span class="rotulo">›</span>' + t.titulo, () => profOrganizar(t)));
  corpo.appendChild(criarBotao("Voltar", window.telaProfessor));
}

async function profOrganizar(turma) {
  const corpo = cabecalho(turma.titulo);
  if (!window.firebasePronto) {
    await digitarParagrafo(corpo, "Firebase não está pronto.", "erro-texto");
    corpo.appendChild(criarBotao("Voltar", profOrganizarTurma));
    return;
  }
  let nomes = [];
  try { nomes = (await buscarLista("perguntas/lista.txt")).map(a => a.replace(".txt", "")); } catch (e) {}
  const fs = await import(PROF_FS_URL);
  const ref = fs.doc(window.firestoreDB, "liberacoes", idSessao(turma.titulo));
  let visiveis = nomes.slice();
  let configurado = false;
  try {
    const snap = await fs.getDoc(ref);
    const v = snap.exists() ? (snap.data() || {}).visiveis : null;
    if (Array.isArray(v)) { visiveis = v.filter(n => nomes.includes(n)); configurado = true; }
  } catch (e) {}

  const info = document.createElement("p");
  info.className = "rodape-dica";
  corpo.appendChild(info);
  const estado = document.createElement("p");
  corpo.appendChild(estado);
  const botoes = [];

  const desenhar = () => {
    info.textContent = configurado
      ? "Os alunos desta turma veem só os quizzes marcados com ✔."
      : "Turma ainda não organizada: todos os quizzes aparecem. Toque para escolher.";
    for (const b of botoes) {
      const vis = visiveis.includes(b.nome);
      b.el.className = "opcao" + (vis ? " selecionada" : "");
      b.el.textContent = (vis ? "✔ " : "✘ ") + b.nome + (vis ? "" : " (oculto)");
    }
  };
  const salvar = async () => {
    estado.className = "destaque-texto";
    estado.textContent = "Salvando...";
    try {
      await fs.setDoc(ref, { turma: turma.titulo, visiveis: visiveis });
      configurado = true;
      estado.textContent = "Salvo.";
    } catch (e) {
      estado.className = "erro-texto";
      estado.textContent = "Não consegui salvar" + profMotivoErro(e);
    }
    desenhar();
  };

  for (const nome of nomes) {
    const el = criarBotao("", () => {
      visiveis = visiveis.includes(nome) ? visiveis.filter(n => n !== nome) : visiveis.concat(nome);
      salvar();
    }, false, { semSom: true });
    botoes.push({ nome, el });
    corpo.appendChild(el);
  }
  corpo.appendChild(criarBotao("Mostrar todos", () => { visiveis = nomes.slice(); salvar(); }));
  corpo.appendChild(criarBotao("Ocultar todos", () => { visiveis = []; salvar(); }));
  corpo.appendChild(criarBotao("Voltar", profOrganizarTurma));
  desenhar();
}


// ===== ETAPA 15: MODERAÇÃO DO RANKING DOS MINIJOGOS =====

async function profRanking() {
  const corpo = cabecalho("Ranking dos minijogos");
  let itens = [];
  try {
    itens = (await buscarLista("minijogos/lista.txt")).map(l => { const p = l.split(" - "); return { id: p[0].trim(), titulo: (p[1] || p[0]).trim() }; });
  } catch (e) {}
  if (!itens.length) await digitarParagrafo(corpo, "Nenhum minijogo na lista.", "erro-texto");
  for (const it of itens) corpo.appendChild(criarBotao('<span class="rotulo">›</span>' + it.titulo, () => profRankingJogo(it)));
  corpo.appendChild(criarBotao("Voltar", window.telaProfessor));
}

async function profRankingJogo(jogo) {
  const corpo = cabecalho("Ranking: " + jogo.titulo);
  const voltar = criarBotao("Voltar", profRanking);
  const fs = await import(PROF_FS_URL);
  const db = window.firestoreDB;
  const recs = []; const aps = {};
  try {
    const rs = await fs.getDocs(fs.query(fs.collection(db, "recordes"), fs.where("jogo", "==", jogo.id)));
    rs.forEach(d => recs.push(Object.assign({ id: d.id }, d.data())));
    const as = await fs.getDocs(fs.collection(db, "apelidos"));
    as.forEach(d => { aps[d.id] = (d.data() || {}).apelido || ""; });
  } catch (e) {
    await digitarParagrafo(corpo, "Não consegui carregar" + profMotivoErro(e), "erro-texto");
    corpo.appendChild(voltar);
    return;
  }
  recs.sort((a, b) => (Number(b.melhor) || 0) - (Number(a.melhor) || 0));
  const semana = semanaAtual();
  if (!recs.length) await digitarParagrafo(corpo, "Ainda não há recordes neste jogo.");
  for (const r of recs) {
    const p = document.createElement("p");
    p.textContent = (aps[r.idAluno] || "(sem apelido)") + " | " + r.aluno + " (" + r.turma + ") | semana: " + (r.semana === semana ? r.semanaMelhor : 0) + " | sempre: " + r.melhor;
    corpo.appendChild(p);
    const apagar = criarBotao("Apagar este recorde", async () => {
      try { await fs.deleteDoc(fs.doc(db, "recordes", r.id)); apagar.textContent = "Recorde apagado ✓"; }
      catch (e) { apagar.textContent = "Não consegui apagar" + profMotivoErro(e); }
    }, false, { semSom: true });
    const novo = criarBotao("Pedir novo apelido", async () => {
      try { await fs.setDoc(fs.doc(db, "apelidos", r.idAluno), { apelido: "" }, { merge: true }); novo.textContent = "Apelido liberado ✓ (o aluno escolhe de novo)"; }
      catch (e) { novo.textContent = "Não consegui" + profMotivoErro(e); }
    }, false, { semSom: true });
    corpo.appendChild(apagar);
    corpo.appendChild(novo);
  }
  if (recs.length) {
    let armado = false;
    const zerar = criarBotao("Zerar o ranking deste jogo", async () => {
      if (!armado) { armado = true; zerar.textContent = "Toque de novo para APAGAR TODOS os recordes deste jogo"; return; }
      try { for (const r of recs) await fs.deleteDoc(fs.doc(db, "recordes", r.id)); zerar.textContent = "Ranking zerado ✓"; }
      catch (e) { zerar.textContent = "Não consegui zerar" + profMotivoErro(e); }
    }, false, { semSom: true });
    corpo.appendChild(zerar);
  }
  corpo.appendChild(voltar);
}


// ===== ETAPA 18: DIAGNÓSTICO DO SISTEMA E ERROS RECENTES =====

function profVerificarQuiz(texto) {
  const qs = carregarQuestoes(texto);
  const problemas = [];
  const imagens = [];
  const itens = (texto.match(/^\s*ITEM:/gm) || []).length;
  const respostas = (texto.match(/^\s*RESPOSTA:/gm) || []).length;
  if (respostas !== itens) problemas.push("o arquivo tem " + itens + " ITEM: e " + respostas + " RESPOSTA: (falta alguma?)");
  const vistos = new Set();
  qs.forEach((q, i) => {
    const n = i + 1;
    const alts = q.alternativas;
    if (!q.item.trim()) problemas.push("Questão " + n + ": sem enunciado (ITEM)");
    if (alts.length < 2) problemas.push("Questão " + n + ": menos de 2 alternativas");
    if (alts.length > 5) problemas.push("Questão " + n + ": mais de 5 alternativas");
    const r = normalizarAlternativa(q.resposta);
    if (!r || +r > alts.length) problemas.push("Questão " + n + ": RESPOSTA inválida (" + JSON.stringify(q.resposta) + ")");
    if (q.textos.length > 1) problemas.push("Questão " + n + ": mais de um TEXTO (falta ===?)");
    const textos = alts.map(a => a.texto.trim().toLowerCase());
    if (new Set(textos).size < textos.length) problemas.push("Questão " + n + ": alternativas repetidas");
    const chave = (q.textos[0] || "").slice(0, 80) + "##" + q.item.trim();
    if (vistos.has(chave)) problemas.push("Questão " + n + ": igual a outra (mesmo texto e enunciado)");
    vistos.add(chave);
    for (const bloco of q.textos.concat(q.explicacao ? [q.explicacao] : [])) {
      for (const l of bloco.split("\n")) { const m = l.trim().match(RE_IMAGEM); if (m) imagens.push(m[1].split("|")[0].trim()); }
    }
  });
  return { total: qs.length, problemas, imagens: [...new Set(imagens)] };
}

async function profDiagnostico() {
  const corpo = cabecalho("Diagnóstico");
  const relatorio = [];
  const area = document.createElement("div");
  corpo.appendChild(area);
  const status = document.createElement("p");
  status.className = "rodape-dica";
  status.textContent = "verificando...";
  corpo.appendChild(status);
  const add = (texto, classe) => {
    relatorio.push(texto);
    const p = document.createElement("p");
    if (classe) p.className = classe;
    p.textContent = texto;
    p.style.margin = "0 0 6px";
    area.appendChild(p);
  };
  const ok = (t) => add("✔ " + t, "destaque-texto");
  const ruim = (t) => add("✘ " + t, "erro-texto");
  const aten = (t) => add("⚠ " + t);
  const existe = async (caminho) => { try { const r = await fetch(caminho, { method: "HEAD", cache: "no-store" }); return r.ok; } catch (e) { return false; } };
  const limite = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error("demorou mais de " + ms / 1000 + " s")), ms));

  add("RETRO QUIZ v" + VERSAO_APP + " | " + new Date().toLocaleString("pt-BR"), "rodape-dica");
  relatorio.push(String(typeof navigator !== "undefined" ? navigator.userAgent : "").slice(0, 120));

  // 1) Firebase
  const t0 = Date.now();
  try {
    const fs = await import(PROF_FS_URL);
    const ref = fs.doc(window.firestoreDB, "configuracoes", "_diagnostico");
    await Promise.race([fs.setDoc(ref, { quando: new Date().toISOString() }), limite(8000)]);
    await Promise.race([fs.getDoc(ref), limite(8000)]);
    ok("Firebase: leitura e gravação funcionando (" + (Date.now() - t0) + " ms)");
  } catch (e) { ruim("Firebase falhou" + profMotivoErro(e) + " (" + (e && e.message) + ")"); }

  // 2) arquivos essenciais
  const essenciais = [["telas/intro.txt", "introdução", false], ["telas/creditos.txt", "créditos", false], ["turmas/turmas.txt", "lista de turmas", true], ["perguntas/lista.txt", "lista de quizzes", true], ["personagem/falas.txt", "falas do personagem", false], ["minijogos/lista.txt", "lista de minijogos", false], ["trilhas/lista.txt", "lista de trilhas", false], ["ranking/bloqueadas.txt", "apelidos bloqueados", false]];
  for (const [caminho, nome, obrigatorio] of essenciais) {
    if (await existe(caminho)) ok(caminho + " (" + nome + ")");
    else if (obrigatorio) ruim(caminho + " não encontrado (" + nome + ")");
    else aten(caminho + " ausente (" + nome + ", opcional)");
  }

  // 3) turmas e alunos
  try {
    const turmas = await carregarTurmasCache();
    for (const t of turmas) {
      if (!t.arquivo) { ok("Turma/entrada '" + t.titulo + "': acesso direto"); continue; }
      const roster = await carregarRoster(t.arquivo);
      if (!roster.length) { ruim("Turma '" + t.titulo + "': arquivo " + t.arquivo + " vazio ou ausente"); continue; }
      const nomes = roster.map(a => a.nome.toLowerCase());
      const repetidos = nomes.filter((n, i) => nomes.indexOf(n) !== i);
      if (repetidos.length) aten("Turma '" + t.titulo + "': " + roster.length + " alunos, nome repetido: " + [...new Set(repetidos)].join(", "));
      else ok("Turma '" + t.titulo + "': " + roster.length + " alunos");
    }
  } catch (e) { ruim("Não consegui ler as turmas"); }

  // 4) quizzes
  let arquivos = [];
  try { arquivos = await buscarLista("perguntas/lista.txt"); } catch (e) {}
  for (const arq of arquivos) {
    let texto;
    try { texto = await buscarTexto("perguntas/" + arq); } catch (e) { ruim("Quiz " + arq + ": arquivo não encontrado"); continue; }
    const r = profVerificarQuiz(texto);
    for (const img of r.imagens) if (!(await existe("imagens/" + img))) r.problemas.push("imagem não encontrada: imagens/" + img);
    if (!r.total) { ruim("Quiz " + arq + ": nenhuma questão lida"); continue; }
    if (r.problemas.length) { aten("Quiz " + arq + ": " + r.total + " questões, " + r.problemas.length + " problema(s)"); r.problemas.slice(0, 8).forEach(p => add("      - " + p, "erro-texto")); }
    else ok("Quiz " + arq + ": " + r.total + " questões, sem problemas");
  }

  // 5) minijogos e trilhas
  try {
    for (const l of await buscarLista("minijogos/lista.txt")) { const id = l.split(" - ")[0].trim(); if (await existe("minijogos/" + id + ".js")) ok("Minijogo " + id); else ruim("Minijogo " + id + ": arquivo minijogos/" + id + ".js não encontrado"); }
  } catch (e) {}
  try {
    for (const nome of await buscarLista("trilhas/lista.txt")) { if (await existe("trilhas/" + nome)) ok("Trilha " + nome); else ruim("Trilha " + nome + ": arquivo não encontrado"); }
  } catch (e) {}

  const problemas = relatorio.filter(l => l.startsWith("✘")).length, avisos = relatorio.filter(l => l.startsWith("⚠")).length;
  status.className = problemas ? "erro-texto" : "destaque-texto";
  status.textContent = problemas ? problemas + " problema(s) para corrigir e " + avisos + " aviso(s)." : (avisos ? "Tudo funcionando, com " + avisos + " aviso(s)." : "Tudo funcionando.");
  const copiar = criarBotao("Copiar relatório", async () => {
    try { await navigator.clipboard.writeText(relatorio.join("\n")); copiar.textContent = "Relatório copiado ✓"; } catch (e) { copiar.textContent = "Não consegui copiar"; }
  }, false, { semSom: true });
  corpo.appendChild(copiar);
  corpo.appendChild(criarBotao("Verificar de novo", profDiagnostico));
  corpo.appendChild(criarBotao("Voltar", window.telaProfessor));
}

async function profErros() {
  const corpo = cabecalho("Erros recentes");
  const voltar = criarBotao("Voltar", window.telaProfessor);
  const fs = await import(PROF_FS_URL);
  const db = window.firestoreDB;
  const lista = [];
  try { const snap = await fs.getDocs(fs.collection(db, "erros")); snap.forEach(d => lista.push(Object.assign({ id: d.id }, d.data()))); }
  catch (e) { await digitarParagrafo(corpo, "Não consegui carregar" + profMotivoErro(e), "erro-texto"); corpo.appendChild(voltar); return; }
  lista.sort((a, b) => String(b.quando).localeCompare(String(a.quando)));
  const quando = (q) => { try { return new Date(q).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); } catch (e) { return String(q); } };
  const linhas = lista.slice(0, 40).map(e => quando(e.quando) + " | " + (e.aluno || "?") + " (" + (e.turma || "?") + ") | v" + (e.versao || "?") + " | tela: " + (e.tela || "?") + " | " + (e.msg || ""));
  if (!lista.length) await digitarParagrafo(corpo, "Nenhum erro registrado. Tudo certo por enquanto.", "destaque-texto");
  for (const l of linhas) { const p = document.createElement("p"); p.textContent = l; p.style.margin = "0 0 8px"; p.style.fontSize = "13px"; corpo.appendChild(p); }
  if (lista.length) {
    const copiar = criarBotao("Copiar erros", async () => { try { await navigator.clipboard.writeText(linhas.join("\n")); copiar.textContent = "Copiado ✓"; } catch (e) { copiar.textContent = "Não consegui copiar"; } }, false, { semSom: true });
    corpo.appendChild(copiar);
    let armado = false;
    const apagar = criarBotao("Apagar todos os erros", async () => {
      if (!armado) { armado = true; apagar.textContent = "Toque de novo para APAGAR TODOS"; return; }
      try { for (const e of lista) await fs.deleteDoc(fs.doc(db, "erros", e.id)); apagar.textContent = "Erros apagados ✓"; }
      catch (e) { apagar.textContent = "Não consegui apagar" + profMotivoErro(e); }
    }, false, { semSom: true });
    corpo.appendChild(apagar);
  }
  corpo.appendChild(voltar);
}
