// Minijogo: Robozinho (ASCII) - corrida no estilo do dinossauro do Chrome.
// Pular (cima ou A) para passar por muros e pedras; abaixar (baixo ou B) para passar por drones.
(function () {
  const COLS = 36, LIN = 12, PISO = LIN - 2, RX = 4;
  const SALTO = [1, 3, 4, 5, 5, 5, 4, 3, 2, 1];
  const aleat = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

  function novoObstaculo() {
    const r = Math.random();
    if (r < 0.35) return { tipo: "drone", x: COLS, w: 3, top: PISO - 2, bottom: PISO - 2 };
    if (r < 0.7) { const h = aleat(2, 3); return { tipo: "muro", x: COLS, w: 2, top: PISO - h + 1, bottom: PISO }; }
    return { tipo: "pedra", x: COLS, w: 3, top: PISO, bottom: PISO };
  }

  function retRobo(e) {
    const h = e.salto === null ? 0 : SALTO[e.salto];
    const agachado = e.salto === null && e.agacha > 0;
    const pe = PISO - h;
    return { x: RX, w: 3, top: agachado ? pe - 1 : pe - 2, bottom: pe, agachado };
  }

  const bate = (r, o) => r.x < o.x + o.w && o.x < r.x + r.w && r.top <= o.bottom && o.top <= r.bottom;

  function desenhar(e, api, morto) {
    const g = Array.from({ length: LIN }, () => Array(COLS).fill(" "));
    for (let i = 0; i < COLS; i++) g[LIN - 1][i] = (i + e.dist) % 7 === 0 ? "." : "=";
    const poe = (x, y, s) => {
      for (let k = 0; k < s.length; k++) {
        const cx = x + k;
        if (cx >= 0 && cx < COLS && y >= 0 && y < LIN && s[k] !== " ") g[y][cx] = s[k];
      }
    };
    for (const o of e.obst) {
      if (o.tipo === "drone") poe(o.x, o.top, e.dist % 2 ? "<o>" : ">o<");
      else if (o.tipo === "pedra") poe(o.x, PISO, "/^\\");
      else for (let y = o.top; y <= o.bottom; y++) poe(o.x, y, "##");
    }
    const r = retRobo(e);
    const cabeca = morto ? "[x]" : "[o]";
    if (r.agachado) {
      poe(RX, r.bottom - 1, cabeca);
      poe(RX, r.bottom, "/_\\");
    } else {
      poe(RX, r.top, cabeca);
      poe(RX, r.top + 1, "|#|");
      poe(RX, r.bottom, e.salto === null && e.dist % 2 ? "/ \\" : "| |");
    }
    api.desenhar(g.map(l => l.join("")).join("\n"));
  }

  registrarMinijogo({
    id: "robozinho",
    titulo: "Robozinho",
    colunas: COLS,
    linhas: LIN,
    botoes: { a: "Pular", b: "Abaixar" },

    novo(api) {
      const e = { dist: 0, salto: null, agacha: 0, obst: [], falta: 20, pts: 0, ritmo: 95 };
      api.pontos(0);
      api.intervalo(e.ritmo);
      desenhar(e, api, false);
      return e;
    },

    tecla(e, t) {
      if (t === "cima" || t === "a") {
        if (e.salto === null) { e.agacha = 0; e.salto = 0; }
      } else if (t === "baixo" || t === "b") {
        e.salto = null;
        e.agacha = 9;
      }
    },

    passo(e, api) {
      e.dist++;
      if (e.salto !== null) { e.salto++; if (e.salto >= SALTO.length) e.salto = null; }
      if (e.agacha > 0) e.agacha--;
      for (const o of e.obst) o.x -= 1;
      e.obst = e.obst.filter(o => o.x + o.w > 0);
      e.falta--;
      if (e.falta <= 0) {
        const o = novoObstaculo();
        e.obst.push(o);
        const folga = Math.max(11, 15 - Math.floor(e.dist / 250));
        e.falta = o.w + aleat(folga, folga + 12);
      }
      if (e.obst.some(o => bate(retRobo(e), o))) {
        desenhar(e, api, true);
        api.somFim();
        api.fimDeJogo("FIM DE JOGO - toque A");
        return;
      }
      const pts = Math.floor(e.dist / 4);
      if (pts !== e.pts) { e.pts = pts; api.pontos(pts); if (pts % 25 === 0) api.somPonto(); }
      const ritmo = Math.max(55, 95 - Math.floor(e.dist / 60));
      if (ritmo !== e.ritmo) { e.ritmo = ritmo; api.intervalo(ritmo); }
      desenhar(e, api, false);
    },
  });
})();
