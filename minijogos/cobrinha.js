// Minijogo: Cobrinha (ASCII).
// Padrão dos minijogos: o arquivo só declara os dados e a lógica; o app desenha a moldura, os botões,
// o placar, os sons e a pausa. Para criar outro jogo, copie este arquivo, mude a lógica e
// acrescente uma linha em minijogos/lista.txt  (formato:  id - Título).
(function () {
  const COLS = 22, LIN = 12;

  function sortear(cobra) {
    let p;
    do { p = { x: Math.floor(Math.random() * COLS), y: Math.floor(Math.random() * LIN) }; }
    while (cobra.some(c => c.x === p.x && c.y === p.y));
    return p;
  }

  function desenhar(e, api) {
    const g = Array.from({ length: LIN }, () => Array(COLS).fill(" "));
    g[e.comida.y][e.comida.x] = "*";
    e.cobra.forEach((c, i) => { g[c.y][c.x] = i === 0 ? "@" : "o"; });
    api.desenhar(g.map(l => l.join("")).join("\n"));
  }

  function ritmo(e) { return e.rapido ? Math.max(60, e.ritmo / 2) : e.ritmo; }

  registrarMinijogo({
    id: "cobrinha",
    titulo: "Cobrinha",
    colunas: COLS,
    linhas: LIN,
    botoes: { a: "Acelerar", b: "-" },

    novo(api) {
      const e = { cobra: [{ x: 6, y: 6 }, { x: 5, y: 6 }, { x: 4, y: 6 }], dir: { x: 1, y: 0 }, prox: { x: 1, y: 0 }, pontos: 0, rapido: false, ritmo: 220 };
      e.comida = sortear(e.cobra);
      api.pontos(0);
      api.intervalo(ritmo(e));
      desenhar(e, api);
      return e;
    },

    tecla(e, t, api) {
      const v = { cima: { x: 0, y: -1 }, baixo: { x: 0, y: 1 }, esq: { x: -1, y: 0 }, dir: { x: 1, y: 0 } }[t];
      if (v) { if (!(v.x === -e.dir.x && v.y === -e.dir.y)) e.prox = v; }
      else if (t === "a") { e.rapido = !e.rapido; api.intervalo(ritmo(e)); }
    },

    passo(e, api) {
      e.dir = e.prox;
      const cab = { x: e.cobra[0].x + e.dir.x, y: e.cobra[0].y + e.dir.y };
      const bateu = cab.x < 0 || cab.x >= COLS || cab.y < 0 || cab.y >= LIN ||
        e.cobra.slice(0, -1).some(c => c.x === cab.x && c.y === cab.y);
      if (bateu) { api.somFim(); api.fimDeJogo("FIM DE JOGO - toque A"); return; }
      e.cobra.unshift(cab);
      if (cab.x === e.comida.x && cab.y === e.comida.y) {
        e.pontos++;
        api.pontos(e.pontos);
        api.somPonto();
        if (e.cobra.length >= COLS * LIN) { desenhar({ cobra: e.cobra, comida: cab }, api); api.fimDeJogo("VOCE VENCEU - toque A"); return; }
        e.comida = sortear(e.cobra);
        e.ritmo = Math.max(90, e.ritmo - 6);
        api.intervalo(ritmo(e));
      } else {
        e.cobra.pop();
      }
      desenhar(e, api);
    },
  });
})();
