// Ruas do DF inteiro. Ordem da rota pela distância de RUA (com mão única), sem internet, usando o mapa guardado em ruas.js.
// Ponto longe de qualquer rua do mapa: usa linha reta x 1,4.
(function () {
  let G = null;
  const MX = 110574, RAD = Math.PI / 180;
  const metros = (a, b) => { const x = (b.lon - a.lon) * 111320 * Math.cos((a.lat + b.lat) / 2 * RAD), y = (b.lat - a.lat) * MX; return Math.hypot(x, y); };
  // monta só o pedaço do mapa em volta da rota (o DF inteiro seria lento no celular)
  function preparar(pts) {
    const la = pts.map(p => p.lat * 1e5), lo = pts.map(p => p.lon * 1e5), m = 4500; // ~5 km de folga
    const c = [Math.min(...la) - m, Math.max(...la) + m, Math.min(...lo) - m, Math.max(...lo) + m];
    if (G && c[0] >= G.c[0] - m / 2 && c[1] <= G.c[1] + m / 2 && c[2] >= G.c[2] - m / 2 && c[3] <= G.c[3] + m / 2) return;
    G = null; grafo(c);
  }
  function grafo(c) {
    if (G) return G;
    const id = new Map(), X = [], Y = [], viz = [], seg = [], grade = new Map();
    const fx = 111320 * Math.cos(15.9 * RAD) / 1e5, fy = MX / 1e5;
    const no = (la, lo) => { const k = la + ',' + lo; let i = id.get(k); if (i === undefined) { i = X.length; id.set(k, i); X.push(lo * fx); Y.push(la * fy); viz.push([]); } return i; };
    self.RUAS.split(';').forEach(l => {
      const i1 = l.indexOf(' ', 2), i2 = l.indexOf(' ', i1 + 1), a0 = +l.slice(2, i1), o0 = +l.slice(i1 + 1, i2);
      if (a0 < c[0] || a0 > c[1] || o0 < c[2] || o0 > c[3]) return;
      const v = l.split(' ').map(Number); let la = v[1], lo = v[2], u = no(la, lo);
      for (let i = 3; i < v.length; i += 2) {
        la += v[i]; lo += v[i + 1]; const w = no(la, lo); if (w === u) continue;
        const L = Math.hypot(X[u] - X[w], Y[u] - Y[w]), s = seg.length;
        seg.push([u, w, L, v[0]]); viz[u].push([w, L]); if (!v[0]) viz[w].push([u, L]);
        const n = Math.max(1, Math.ceil(L / 100));
        for (let q = 0; q <= n; q++) { const c = Math.floor((X[u] + (X[w] - X[u]) * q / n) / 200) + ',' + Math.floor((Y[u] + (Y[w] - Y[u]) * q / n) / 200); let g = grade.get(c); if (!g) grade.set(c, g = new Set()); g.add(s); }
        u = w;
      }
    });
    return G = { X, Y, viz, seg, grade, fx, fy, c };
  }
  // ruas coladas no ponto (a mais perto e as que ficam até 12 m a mais)
  function encaixar(p) {
    const g = grafo(), x = p.lon * 1e5 * g.fx, y = p.lat * 1e5 * g.fy, cx = Math.floor(x / 200), cy = Math.floor(y / 200), vistos = new Set(), c = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) (g.grade.get((cx + i) + ',' + (cy + j)) || []).forEach(s => vistos.add(s));
    vistos.forEach(s => {
      const [u, w, L] = g.seg[s], dx = g.X[w] - g.X[u], dy = g.Y[w] - g.Y[u];
      const t = Math.max(0, Math.min(1, ((x - g.X[u]) * dx + (y - g.Y[u]) * dy) / (L * L)));
      const d = Math.hypot(x - g.X[u] - t * dx, y - g.Y[u] - t * dy); if (d <= 200) c.push({ s, t, d });
    });
    if (!c.length) return c;
    const m = Math.min(...c.map(e => e.d)); return c.filter(e => e.d <= m + 12);
  }
  function dijkstra(ini, alvos, ant) { // ant (opcional): guarda de onde veio cada nó, para desenhar o caminho
    const g = grafo(), dist = new Float64Array(g.X.length).fill(Infinity), hN = [], hD = [], falta = new Set(alvos);
    const sobe = (n, d) => { let i = hN.length; hN.push(n); hD.push(d); while (i) { const p = (i - 1) >> 1; if (hD[p] <= d) break; hN[i] = hN[p]; hD[i] = hD[p]; i = p; } hN[i] = n; hD[i] = d; };
    const tira = () => { const r = [hN[0], hD[0]], n = hN.pop(), d = hD.pop(), m = hN.length; if (m) { let i = 0; for (;;) { let f = 2 * i + 1; if (f >= m) break; if (f + 1 < m && hD[f + 1] < hD[f]) f++; if (hD[f] >= d) break; hN[i] = hN[f]; hD[i] = hD[f]; i = f; } hN[i] = n; hD[i] = d; } return r; };
    ini.forEach(([n, d]) => { if (d < dist[n]) { dist[n] = d; sobe(n, d); } });
    while (hN.length && falta.size) {
      const [u, d] = tira(); if (d > dist[u]) continue; falta.delete(u);
      for (const [w, L] of g.viz[u]) if (d + L < dist[w]) { dist[w] = d + L; if (ant) ant[w] = u; sobe(w, d + L); }
    }
    return dist;
  }
  // metros de rua de cada ponto para cada ponto
  function matriz(pts) {
    const reta = (a, b) => metros(a, b) * 1.4;
    if (!self.RUAS) return pts.map(a => pts.map(b => reta(a, b)));
    preparar(pts);
    const g = grafo(), enc = pts.map(encaixar), alvos = new Set();
    enc.forEach(l => l.forEach(e => { alvos.add(g.seg[e.s][0]); alvos.add(g.seg[e.s][1]); }));
    return pts.map((a, i) => {
      const ini = [];
      enc[i].forEach(e => { const [u, w, L, mao] = g.seg[e.s]; ini.push([w, e.d + (1 - e.t) * L]); if (!mao) ini.push([u, e.d + e.t * L]); });
      const dist = ini.length ? dijkstra(ini, alvos) : null;
      return pts.map((b, j) => {
        if (i === j) return 0;
        let m = Infinity;
        if (dist) enc[j].forEach(e => {
          const [u, w, L, mao] = g.seg[e.s];
          m = Math.min(m, dist[u] + e.t * L + e.d); if (!mao) m = Math.min(m, dist[w] + (1 - e.t) * L + e.d);
          enc[i].forEach(f => { if (f.s === e.s && (!mao || e.t >= f.t)) m = Math.min(m, f.d + e.d + Math.abs(e.t - f.t) * L); });
        });
        const r = metros(a, b);
        if (!Number.isFinite(m)) m = reta(a, b);
        // bem perto em linha reta (outro lado da avenida): dá para atravessar em vez de ir até o retorno
        if (r < 150) m = Math.min(m, r * 2.5);
        return Math.max(m, r);
      });
    });
  }
  // Desenho do caminho pelas ruas entre dois pontos: [[lat, lon], ...]
  const feitos = new Map(); let gFeitos = null;
  function caminho(a, b) {
    const g = grafo(); if (gFeitos !== g) { feitos.clear(); gFeitos = g; }
    const ch = [a.lat, a.lon, b.lat, b.lon].join(); let r = feitos.get(ch); if (r) return r;
    const ea = encaixar(a), eb = encaixar(b), ll = (x, y) => [y / g.fy / 1e5, x / g.fx / 1e5];
    const noTrecho = e => { const [u, w] = g.seg[e.s]; return ll(g.X[u] + (g.X[w] - g.X[u]) * e.t, g.Y[u] + (g.Y[w] - g.Y[u]) * e.t); };
    let m = Infinity; r = [[a.lat, a.lon], [b.lat, b.lon]];
    if (ea.length && eb.length) {
      const ini = new Map(), alvos = new Set(), ant = new Int32Array(g.X.length).fill(-1);
      const poe = (n, d, f) => { if (!ini.has(n) || ini.get(n).d > d) ini.set(n, { d, f }); };
      ea.forEach(f => { const [u, w, L, mao] = g.seg[f.s]; poe(w, f.d + (1 - f.t) * L, f); if (!mao) poe(u, f.d + f.t * L, f); });
      eb.forEach(e => { alvos.add(g.seg[e.s][0]); alvos.add(g.seg[e.s][1]); });
      const dist = dijkstra([...ini].map(([n, v]) => [n, v.d]), alvos, ant);
      let fim = -1, chega = null;
      eb.forEach(e => {
        const [u, w, L, mao] = g.seg[e.s];
        ea.forEach(f => { const c = f.d + e.d + Math.abs(e.t - f.t) * L; if (f.s === e.s && (!mao || e.t >= f.t) && c < m) { m = c; fim = -1; r = [noTrecho(f), noTrecho(e)]; } });
        if (dist[u] + e.t * L + e.d < m) { m = dist[u] + e.t * L + e.d; fim = u; chega = e; }
        if (!mao && dist[w] + (1 - e.t) * L + e.d < m) { m = dist[w] + (1 - e.t) * L + e.d; fim = w; chega = e; }
      });
      if (fim >= 0) {
        const c = [noTrecho(chega)]; let n = fim;
        for (;;) { c.push(ll(g.X[n], g.Y[n])); if (ant[n] < 0) break; n = ant[n]; }
        c.push(noTrecho(ini.get(n).f)); r = c.reverse();
      }
    }
    if (feitos.size > 2000) feitos.clear();
    feitos.set(ch, r); return r;
  }
  // Um desenho para cada trecho de pts[i] até pts[i+1]. "todos": pontos que o mapa precisa cobrir
  function trajeto(pts, todos) {
    try { if (self.RUAS && pts.length > 1) { preparar(todos || pts); return pts.slice(1).map((b, i) => caminho(pts[i], b)); } } catch (e) {}
    return pts.slice(1).map((b, i) => [[pts[i].lat, pts[i].lon], [b.lat, b.lon]]);
  }
  // Menor caminho aberto começando em "ini" (ou livre, se não tiver GPS)
  function ordenarRuas(pts, ini, ms) {
    const n = pts.length; if (!n) return [];
    const D = matriz(ini ? pts.concat([ini]) : pts), S = n;
    const d = (a, b) => b < 0 ? 0 : a < 0 ? (ini ? D[S][b] : 0) : D[a][b];
    const total = o => { let t = d(-1, o[0]); for (let i = 1; i < n; i++) t += D[o[i - 1]][o[i]]; return t; };
    const guloso = s => { const o = [s], r = new Set(pts.keys()); r.delete(s); while (r.size) { const u = o[o.length - 1]; let m = -1; r.forEach(j => { if (m < 0 || D[u][j] < D[u][m]) m = j; }); o.push(m); r.delete(m); } return o; };
    function melhorar(o) {
      for (let mudou = true; mudou;) {
        mudou = false;
        // tira um pedaço de 1 a 3 paradas e põe onde ficar mais curto (direto ou invertido)
        for (let q = 1; q <= 3 && q < n; q++) for (let i = 0; i + q <= n; i++) {
          const a = i ? o[i - 1] : -1, p = o.slice(i, i + q), z = i + q < n ? o[i + q] : -1;
          let den = 0, inv = 0; for (let x = 1; x < q; x++) { den += D[p[x - 1]][p[x]]; inv += D[p[x]][p[x - 1]]; }
          const ganho = d(a, p[0]) + den + d(p[q - 1], z) - (z < 0 ? 0 : d(a, z));
          let mel = -1e-6, onde = -1, vira = false;
          for (let j = 0; j <= n; j++) {
            if (j >= i && j <= i + q) continue;
            const u = j ? o[j - 1] : -1, w = j < n ? o[j] : -1, base = w < 0 ? 0 : d(u, w);
            const c1 = d(u, p[0]) + den + d(p[q - 1], w) - base - ganho, c2 = d(u, p[q - 1]) + inv + d(p[0], w) - base - ganho;
            if (c1 < mel) { mel = c1; onde = j; vira = false; } if (c2 < mel) { mel = c2; onde = j; vira = true; }
          }
          if (onde >= 0) { o.splice(i, q); o.splice(onde > i ? onde - q : onde, 0, ...(vira ? p.reverse() : p)); mudou = true; }
        }
        // inverte um trecho (desfaz cruzamento); a mão única conta
        for (let i = 0; i < n - 1; i++) {
          let ida = 0, volta = 0; const a = i ? o[i - 1] : -1;
          for (let j = i + 1; j < n; j++) {
            ida += D[o[j - 1]][o[j]]; volta += D[o[j]][o[j - 1]]; const z = j + 1 < n ? o[j + 1] : -1;
            if (d(a, o[j]) + volta + d(o[i], z) < d(a, o[i]) + ida + d(o[j], z) - 1e-6) { o.splice(i, j - i + 1, ...o.slice(i, j + 1).reverse()); mudou = true; break; }
          }
        }
      }
      return o;
    }
    let mel = null, tm = Infinity; const fim = Date.now() + (ms || 1500);
    const tenta = o => { o = melhorar(o); const t = total(o); if (t < tm - 1e-6) { tm = t; mel = o; } };
    const inis = [...pts.keys()].sort((a, b) => d(-1, a) - d(-1, b));
    for (const s of inis.slice(0, 8)) { tenta(guloso(s)); if (Date.now() > fim) break; }
    // sacode a melhor rota e melhora de novo até acabar o tempo
    let semente = 12345; const ale = m => (semente = (semente * 1103515245 + 12345) % 2147483648) % m;
    if (n > 7) for (let v = 0; v < 400 && Date.now() < fim; v++) {
      const c = [0, 0, 0].map(() => 1 + ale(n - 1)).sort((a, b) => a - b);
      tenta([...mel.slice(0, c[0]), ...mel.slice(c[1], c[2]), ...mel.slice(c[0], c[1]), ...mel.slice(c[2])]);
    }
    return mel.map(i => pts[i]);
  }
  self.Rotas = { ordenar: ordenarRuas, matriz, trajeto };
})();
