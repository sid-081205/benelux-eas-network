/*
 * Spectral clustering for small undirected graphs (Ng–Jordan–Weiss, 2002).
 * Used on each temporal snapshot to detect functional communities from
 * the graph Laplacian eigenstructure rather than greedy modularity.
 */
(function () {
  function buildAdj(nodeIds, edges) {
    const n = nodeIds.length;
    const idx = {};
    nodeIds.forEach((id, i) => (idx[id] = i));
    const adj = Array.from({ length: n }, () => new Set());
    edges.forEach(e => {
      const a = idx[e.from], b = idx[e.to];
      if (a === undefined || b === undefined || a === b) return;
      adj[a].add(b);
      adj[b].add(a);
    });
    return { adj, n, idx };
  }

  function normalizedLaplacian(adj, n) {
    const deg = adj.map(s => s.size);
    const L = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let i = 0; i < n; i++) {
      const di = deg[i];
      if (di === 0) { L[i][i] = 0; continue; }
      const invSqrt = 1 / Math.sqrt(di);
      for (let j = 0; j < n; j++) {
        if (i === j) L[i][j] = 1;
        else if (adj[i].has(j)) {
          const dj = deg[j];
          L[i][j] = dj > 0 ? -invSqrt * (1 / Math.sqrt(dj)) : 0;
        }
      }
    }
    return L;
  }

  // Jacobi eigen-decomposition for symmetric n×n (n ≤ ~80)
  function jacobiEigen(A, n, maxIter = 120) {
    const V = Array.from({ length: n }, (_, i) => {
      const row = new Array(n).fill(0);
      row[i] = 1;
      return row;
    });
    const M = A.map(r => r.slice());
    const off = () => {
      let s = 0;
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) s += M[i][j] * M[i][j];
      return Math.sqrt(s);
    };
    for (let iter = 0; iter < maxIter && off() > 1e-10; iter++) {
      let p = 0, q = 1, max = 0;
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) {
          const v = Math.abs(M[i][j]);
          if (v > max) { max = v; p = i; q = j; }
        }
      if (max < 1e-12) break;
      const theta = 0.5 * Math.atan2(2 * M[p][q], M[q][q] - M[p][p]);
      const c = Math.cos(theta), s = Math.sin(theta);
      const Mpp = M[p][p], Mqq = M[q][q], Mpq = M[p][q];
      M[p][p] = c * c * Mpp - 2 * s * c * Mpq + s * s * Mqq;
      M[q][q] = s * s * Mpp + 2 * s * c * Mpq + c * c * Mqq;
      M[p][q] = M[q][p] = 0;
      for (let k = 0; k < n; k++) {
        if (k !== p && k !== q) {
          const Mkp = M[k][p], Mkq = M[k][q];
          M[k][p] = M[p][k] = c * Mkp - s * Mkq;
          M[k][q] = M[q][k] = s * Mkp + c * Mkq;
        }
      }
      for (let k = 0; k < n; k++) {
        const Vkp = V[k][p], Vkq = V[k][q];
        V[k][p] = c * Vkp - s * Vkq;
        V[k][q] = s * Vkp + c * Vkq;
      }
    }
    const evals = M.map((row, i) => row[i]);
    const order = evals.map((v, i) => i).sort((a, b) => evals[a] - evals[b]);
    return {
      values: order.map(i => evals[i]),
      vectors: order.map(i => V.map(row => row[i]))
    };
  }

  function kmeans(points, k, iters = 40, seed = 3) {
    const n = points.length;
    if (n === 0) return [];
    if (k >= n) return points.map((_, i) => i);
    let s = seed >>> 0;
    const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const centroids = [];
    const used = new Set();
    while (centroids.length < k) {
      const j = Math.floor(rand() * n);
      if (!used.has(j)) { used.add(j); centroids.push(points[j].slice()); }
    }
    let labels = new Array(n).fill(0);
    for (let it = 0; it < iters; it++) {
      for (let i = 0; i < n; i++) {
        let best = 0, bestD = Infinity;
        for (let c = 0; c < k; c++) {
          let d = 0;
          for (let f = 0; f < points[i].length; f++) {
            const diff = points[i][f] - centroids[c][f];
            d += diff * diff;
          }
          if (d < bestD) { bestD = d; best = c; }
        }
        labels[i] = best;
      }
      const sums = Array.from({ length: k }, () => new Array(points[0].length).fill(0));
      const counts = new Array(k).fill(0);
      for (let i = 0; i < n; i++) {
        counts[labels[i]]++;
        for (let f = 0; f < points[i].length; f++) sums[labels[i]][f] += points[i][f];
      }
      for (let c = 0; c < k; c++) {
        if (counts[c] === 0) continue;
        for (let f = 0; f < centroids[c].length; f++) centroids[c][f] = sums[c][f] / counts[c];
      }
    }
    return labels;
  }

  function chooseK(evals, maxK = 6) {
    const n = evals.length;
    if (n <= 2) return 1;
    const cap = Math.min(maxK, Math.max(1, Math.floor(n / 2)));
    let bestK = 1, bestGap = -1;
    for (let k = 1; k < cap; k++) {
      const gap = evals[k] - evals[k - 1];
      if (gap > bestGap) { bestGap = gap; bestK = k; }
    }
    return bestK;
  }

  function modularity(adj, labels, n) {
    let m2 = 0;
    const deg = adj.map(s => s.size);
    deg.forEach(d => (m2 += d));
    if (m2 === 0) return 0;
    let Q = 0;
    for (let i = 0; i < n; i++) {
      adj[i].forEach(j => {
        if (i < j && labels[i] === labels[j]) Q += 1 - (deg[i] * deg[j]) / m2;
      });
    }
    return Q / (m2 / 2);
  }

  function betweenness(adj, n) {
    const CB = new Array(n).fill(0);
    for (let s = 0; s < n; s++) {
      const S = [], P = Array.from({ length: n }, () => []);
      const sigma = new Array(n).fill(0); sigma[s] = 1;
      const dist = new Array(n).fill(-1); dist[s] = 0;
      const Q = [s]; let head = 0;
      while (head < Q.length) {
        const v = Q[head++]; S.push(v);
        adj[v].forEach(w => {
          if (dist[w] < 0) { dist[w] = dist[v] + 1; Q.push(w); }
          if (dist[w] === dist[v] + 1) { sigma[w] += sigma[v]; P[w].push(v); }
        });
      }
      const delta = new Array(n).fill(0);
      for (let i = S.length - 1; i >= 0; i--) {
        const w = S[i];
        P[w].forEach(v => { delta[v] += (sigma[v] / sigma[w]) * (1 + delta[w]); });
        if (w !== s) CB[w] += delta[w];
      }
    }
    return CB.map(v => v / 2);
  }

  /**
   * Spectral clustering on a node list + edge list.
   * Returns communities, eigen-gap diagnostics, and centrality.
   */
  function cluster(nodeIds, edges, kOverride) {
    const { adj, n } = buildAdj(nodeIds, edges);
    if (n === 0) return { labels: [], k: 0, evals: [], modularity: 0, betweenness: [], nodeIds: [] };
    if (n === 1) return { labels: [0], k: 1, evals: [0], modularity: 0, betweenness: [0], nodeIds };

    const L = normalizedLaplacian(adj, n);
    const { values, vectors } = jacobiEigen(L, n);
    const k = kOverride || chooseK(values);
    const embed = [];
    for (let i = 0; i < n; i++) {
      const row = [];
      for (let j = 0; j < k; j++) row.push(vectors[j][i]);
      const norm = Math.sqrt(row.reduce((s, v) => s + v * v, 0)) || 1;
      embed.push(row.map(v => v / norm));
    }
    const labels = kmeans(embed, k);
    const bt = betweenness(adj, n);
    return {
      labels,
      k,
      evals: values.slice(0, Math.min(8, values.length)),
      eigengap: values[k] - values[k - 1],
      modularity: modularity(adj, labels, n),
      betweenness: bt,
      nodeIds: nodeIds.slice()
    };
  }

  window.Spectral = { cluster, chooseK, buildAdj };
})();
