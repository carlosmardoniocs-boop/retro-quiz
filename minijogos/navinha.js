// Minijogo: Navinha (ASCII) - desvie e atire.
// Setas movem a nave; A atira; B liga e desliga o tiro automático. Você tem 3 vidas.
// Progressão: a cada 120 pontos sobe um nível (mais inimigos, mais rápidos, tipos novos).
// Inimigos: <#> nave (1 tiro) | [] parte-se em duas metades, as duas precisam ser atingidas | @@ asteroide (2 tiros)
//           (P) cápsula: ao acertar, dá munição especial por alguns segundos (LASER, MULTI ou GUIA).
(function () {
  const COLS = 28, LIN = 14, ZONA = 5, DURACAO_PODER = 80;
  const NOMES = { laser: "LASER", multiplo: "MULTI", teleguiado: "GUIA" };
  const aleat = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const bate = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const nivelDe = (p) => Math.floor(p / 120);
  const ritmoDe = (n) => Math.max(75, 115 - 4 * n);

  function criar(tipo, nivel) {
    if (tipo === "i") return { tipo, x: aleat(0, COLS - 3), y: 1, w: 3, h: 1, hp: 1, vel: Math.max(2, 5 - Math.floor(nivel / 2)), pts: 10 };
    if (tipo === "a") return { tipo, x: aleat(0, COLS - 2), y: 1, w: 2, h: 1, hp: 2, vel: 4, pts: 20 };
    if (tipo === "p") return { tipo, x: aleat(0, COLS - 2), y: 1, w: 2, h: 1, hp: 1, vel: Math.max(2, 4 - Math.floor(nivel / 4)), pts: 15 };
    return { tipo: "c", x: aleat(0, COLS - 3), y: 1, w: 3, h: 1, hp: 1, vel: 3, pts: 30 };
  }

  function matar(e, m, api) {
    e.inimigos.splice(e.inimigos.indexOf(m), 1);
    e.pontos += m.pts;
    api.pontos(e.pontos);
    api.somPonto();
    if (m.tipo === "p") {
      e.inimigos.push({ tipo: "f", ch: "[", x: m.x, y: m.y, w: 1, h: 1, hp: 1, vel: m.vel, dx: -1, pts: 15 },
                      { tipo: "f", ch: "]", x: m.x + 1, y: m.y, w: 1, h: 1, hp: 1, vel: m.vel, dx: 1, pts: 15 });
    } else if (m.tipo === "c") {
      const t = ["laser", "multiplo", "teleguiado"][aleat(0, 2)];
      e.poder = { tipo: t, ticks: DURACAO_PODER };
    }
  }

  function dano(e, m, api) { m.hp--; if (m.hp <= 0) matar(e, m, api); }

  function golpeLaser(e, col, api) {
    for (const m of e.inimigos.slice()) if (col >= m.x && col < m.x + m.w && m.y < e.nave.y) dano(e, m, api);
    e.tiros = e.tiros.filter(s => s.x !== col);
  }

  function atirar(e, api) {
    const n = e.nave, p = e.poder && e.poder.tipo;
    if (e.cd > 0) return;
    if (p === "laser") { e.cd = 4; e.lasers.push({ x: n.x + 1, ttl: 2 }); golpeLaser(e, n.x + 1, api); return; }
    if (e.balas.length >= (p ? 9 : 5)) return;
    e.cd = 2;
    if (p === "multiplo") { for (const dx of [-1, 0, 1]) e.balas.push({ x: n.x + 1 + dx, y: n.y - 1, w: 1, h: 1, dx }); }
    else if (p === "teleguiado") { e.balas.push({ x: n.x, y: n.y - 1, w: 1, h: 1, guia: true }, { x: n.x + 2, y: n.y - 1, w: 1, h: 1, guia: true }); }
    else e.balas.push({ x: n.x + 1, y: n.y - 1, w: 1, h: 1 });
  }

  function acertos(e, api) {
    for (const b of e.balas.slice()) {
      const m = e.inimigos.find(i => bate(b, i));
      if (!m) continue;
      e.balas.splice(e.balas.indexOf(b), 1);
      dano(e, m, api);
    }
  }

  function perderVida(e, api) {
    e.vidas--;
    e.inv = 14;
    api.somFim();
    if (e.vidas <= 0) { desenhar(e, api); api.fimDeJogo("FIM DE JOGO - toque A"); return true; }
    return false;
  }

  function desenhar(e, api) {
    const g = Array.from({ length: LIN }, () => Array(COLS).fill(" "));
    const poe = (x, y, s) => {
      for (let k = 0; k < s.length; k++) {
        const cx = x + k;
        if (cx >= 0 && cx < COLS && y >= 0 && y < LIN && s[k] !== " ") g[y][cx] = s[k];
      }
    };
    const SPR = { i: "<#>", a: "@@", p: "[]", c: "(P)" };
    for (const m of e.inimigos) poe(m.x, m.y, m.tipo === "f" ? m.ch : SPR[m.tipo]);
    for (const s of e.tiros) poe(s.x, s.y, "!");
    for (const l of e.lasers) for (let y = 1; y < e.nave.y; y++) poe(l.x, y, ":");
    for (const b of e.balas) poe(b.x, b.y, "|");
    if (e.inv % 2 === 0) { poe(e.nave.x, e.nave.y, " ^ "); poe(e.nave.x, e.nave.y + 1, "/#\\"); }
    const poder = e.poder ? " " + NOMES[e.poder.tipo] + Math.ceil(e.poder.ticks * e.ritmo / 1000) + "s" : "";
    const hud = ("V:" + "#".repeat(Math.max(0, e.vidas)) + " NV" + (e.nivel + 1) + (e.auto ? " AUTO" : "") + poder).padEnd(COLS, " ").slice(0, COLS);
    api.desenhar(hud + "\n" + g.slice(1).map(l => l.join("")).join("\n"));
  }

  registrarMinijogo({
    id: "navinha",
    titulo: "Navinha",
    colunas: COLS,
    linhas: LIN,
    botoes: { a: "Atirar", b: "Auto-tiro" },

    novo(api) {
      const e = { nave: { x: 12, y: LIN - 3, w: 3, h: 2 }, balas: [], inimigos: [], tiros: [], lasers: [], vidas: 3, inv: 0, auto: false, cd: 0, t: 0, pontos: 0, nivel: 0, ritmo: ritmoDe(0), poder: null, sp: 0 };
      api.pontos(0);
      api.intervalo(e.ritmo);
      desenhar(e, api);
      return e;
    },

    tecla(e, t, api) {
      const n = e.nave;
      if (t === "esq") n.x = clamp(n.x - 2, 0, COLS - 3);
      else if (t === "dir") n.x = clamp(n.x + 2, 0, COLS - 3);
      else if (t === "cima") n.y = clamp(n.y - 1, LIN - 1 - ZONA, LIN - 2);
      else if (t === "baixo") n.y = clamp(n.y + 1, LIN - 1 - ZONA, LIN - 2);
      else if (t === "a") atirar(e, api);
      else if (t === "b") e.auto = !e.auto;
    },

    passo(e, api) {
      e.t++;
      e.nivel = nivelDe(e.pontos);
      if (e.cd > 0) e.cd--;
      if (e.inv > 0) e.inv--;
      if (e.poder && --e.poder.ticks <= 0) e.poder = null;
      e.lasers = e.lasers.filter(l => --l.ttl >= 0);
      if (e.auto && e.t % 4 === 0) atirar(e, api);

      for (const b of e.balas) {
        b.y -= 1;
        if (b.dx && e.t % 2 === 0) b.x += b.dx;
        if (b.guia) {
          let alvo = null, melhor = 1e9;
          for (const m of e.inimigos) { if (m.y < b.y) { const d = Math.abs(m.x + (m.w - 1) / 2 - b.x) + (b.y - m.y); if (d < melhor) { melhor = d; alvo = m; } } }
          if (alvo) { const cx = alvo.x + Math.floor((alvo.w - 1) / 2); b.x += clamp(cx - b.x, -2, 2); }
        }
      }
      e.balas = e.balas.filter(b => b.y >= 1 && b.x >= 0 && b.x < COLS);
      acertos(e, api);

      for (const m of e.inimigos) {
        if (e.t % m.vel === 0) m.y += 1;
        if (m.tipo === "i" && e.t % 5 === 0) m.x = clamp(m.x + (Math.random() < 0.5 ? -1 : 1), 0, COLS - m.w);
        if (m.tipo === "f" && e.t % 2 === 0) m.x = clamp(m.x + m.dx, 0, COLS - 1);
      }
      for (const s of e.tiros) s.y += 1;
      acertos(e, api);
      e.inimigos = e.inimigos.filter(m => m.y < LIN);
      e.tiros = e.tiros.filter(s => s.y < LIN);

      if (e.nivel >= 2) {
        for (const m of e.inimigos) if (m.tipo === "i" && Math.random() < 0.008 + 0.003 * e.nivel) e.tiros.push({ x: m.x + 1, y: m.y + 1, w: 1, h: 1 });
      }

      if (e.inv === 0) {
        const alvo = e.inimigos.find(m => bate(e.nave, m)) || e.tiros.find(s => bate(e.nave, s));
        if (alvo) {
          e.inimigos = e.inimigos.filter(m => m !== alvo);
          e.tiros = e.tiros.filter(s => s !== alvo);
          if (perderVida(e, api)) return;
        }
      }

      if (Math.random() < Math.min(0.30, 0.022 + 0.012 * e.nivel)) {
        let tipo;
        if (e.sp >= 10) { tipo = "c"; e.sp = 0; }
        else {
          const sacola = ["i", "i", "i"];
          if (e.nivel >= 1) sacola.push("p", "p");
          if (e.nivel >= 2) sacola.push("a", "a");
          tipo = sacola[Math.floor(Math.random() * sacola.length)];
          e.sp++;
        }
        e.inimigos.push(criar(tipo, e.nivel));
      }

      const ritmo = ritmoDe(e.nivel);
      if (ritmo !== e.ritmo) { e.ritmo = ritmo; api.intervalo(ritmo); }
      desenhar(e, api);
    },
  });
})();
