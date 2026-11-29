// Minijogo: Navinha (ASCII) - desvie e atire.
// Setas movem a nave; A atira; B liga e desliga o tiro automático. Você tem 3 vidas.
(function () {
  const COLS = 28, LIN = 14, ZONA = 5;
  const r = (a, b) => Math.random() < 0.5 ? a : b;
  const aleat = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const bate = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  function atirar(e) {
    if (e.balas.length < 5 && e.cd <= 0) { e.balas.push({ x: e.nave.x + 1, y: e.nave.y - 1, w: 1, h: 1 }); e.cd = 2; }
  }

  function desenhar(e, api) {
    const g = Array.from({ length: LIN }, () => Array(COLS).fill(" "));
    const poe = (x, y, s) => {
      for (let k = 0; k < s.length; k++) {
        const cx = x + k;
        if (cx >= 0 && cx < COLS && y >= 0 && y < LIN && s[k] !== " ") g[y][cx] = s[k];
      }
    };
    for (const m of e.inimigos) {
      if (m.tipo === "i") poe(m.x, m.y, "<#>");
      else { poe(m.x, m.y, "@@"); poe(m.x, m.y + 1, "@@"); }
    }
    for (const s of e.tiros) poe(s.x, s.y, "!");
    for (const b of e.balas) poe(b.x, b.y, "|");
    if (e.inv % 2 === 0) { poe(e.nave.x, e.nave.y, " ^ "); poe(e.nave.x, e.nave.y + 1, "/#\\"); }
    const hud = ("VIDAS " + "#".repeat(Math.max(0, e.vidas)) + (e.auto ? "  AUTO" : "")).padEnd(COLS, " ").slice(0, COLS);
    api.desenhar(hud + "\n" + g.slice(1).map(l => l.join("")).join("\n"));
  }

  function acertos(e, api) {
    for (const b of e.balas.slice()) {
      const m = e.inimigos.find(i => bate(b, i));
      if (!m) continue;
      e.balas.splice(e.balas.indexOf(b), 1);
      m.hp--;
      if (m.hp <= 0) {
        e.inimigos.splice(e.inimigos.indexOf(m), 1);
        e.pontos += m.pts;
        api.pontos(e.pontos);
        api.somPonto();
      }
    }
  }

  function perderVida(e, api) {
    e.vidas--;
    e.inv = 14;
    api.somFim();
    if (e.vidas <= 0) { desenhar(e, api); api.fimDeJogo("FIM DE JOGO - toque A"); return true; }
    return false;
  }

  registrarMinijogo({
    id: "navinha",
    titulo: "Navinha",
    colunas: COLS,
    linhas: LIN,
    botoes: { a: "Atirar", b: "Auto-tiro" },

    novo(api) {
      const e = { nave: { x: 12, y: LIN - 3, w: 3, h: 2 }, balas: [], inimigos: [], tiros: [], vidas: 3, inv: 0, auto: false, cd: 0, t: 0, pontos: 0, ritmo: 110 };
      api.pontos(0);
      api.intervalo(e.ritmo);
      desenhar(e, api);
      return e;
    },

    tecla(e, t) {
      const n = e.nave;
      if (t === "esq") n.x = clamp(n.x - 2, 0, COLS - 3);
      else if (t === "dir") n.x = clamp(n.x + 2, 0, COLS - 3);
      else if (t === "cima") n.y = clamp(n.y - 1, LIN - 1 - ZONA, LIN - 2);
      else if (t === "baixo") n.y = clamp(n.y + 1, LIN - 1 - ZONA, LIN - 2);
      else if (t === "a") atirar(e);
      else if (t === "b") e.auto = !e.auto;
    },

    passo(e, api) {
      e.t++;
      if (e.cd > 0) e.cd--;
      if (e.inv > 0) e.inv--;
      if (e.auto && e.t % 4 === 0) atirar(e);

      for (const b of e.balas) b.y -= 1;
      e.balas = e.balas.filter(b => b.y >= 1);
      acertos(e, api);

      for (const m of e.inimigos) {
        if (e.t % m.vel === 0) m.y += 1;
        if (m.tipo === "i" && e.t % 5 === 0) m.x = clamp(m.x + r(-1, 1), 0, COLS - m.w);
      }
      for (const s of e.tiros) s.y += 1;
      acertos(e, api);
      e.inimigos = e.inimigos.filter(m => m.y < LIN);
      e.tiros = e.tiros.filter(s => s.y < LIN);

      for (const m of e.inimigos) {
        if (m.tipo === "i" && Math.random() < 0.02 + e.pontos / 20000) e.tiros.push({ x: m.x + 1, y: m.y + 1, w: 1, h: 1 });
      }

      if (e.inv === 0) {
        const alvo = e.inimigos.find(m => bate(e.nave, m)) || e.tiros.find(s => bate(e.nave, s));
        if (alvo) {
          e.inimigos = e.inimigos.filter(m => m !== alvo);
          e.tiros = e.tiros.filter(s => s !== alvo);
          if (perderVida(e, api)) return;
        }
      }

      if (Math.random() < Math.min(0.35, 0.08 + e.pontos / 2000)) {
        if (Math.random() < 0.7) e.inimigos.push({ tipo: "i", x: aleat(0, COLS - 3), y: 1, w: 3, h: 1, hp: 1, vel: Math.max(2, 4 - Math.floor(e.pontos / 300)), pts: 10 });
        else e.inimigos.push({ tipo: "a", x: aleat(0, COLS - 2), y: 1, w: 2, h: 2, hp: 3, vel: 3, pts: 30 });
      }

      const ritmo = Math.max(70, 110 - Math.floor(e.pontos / 40));
      if (ritmo !== e.ritmo) { e.ritmo = ritmo; api.intervalo(ritmo); }
      desenhar(e, api);
    },
  });
})();
