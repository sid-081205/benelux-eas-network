/* ============================================================
   Benelux Euthanasia Network — Social Network Analysis engine
   ------------------------------------------------------------
   Pure-JS, no dependencies. Computes the standard quantitative
   SNA measures the descriptive map on index.html does NOT do:

     • degree / in / out
     • betweenness centrality        (Brandes, unweighted)
     • closeness centrality          (Wasserman–Faust, handles disconnection)
     • eigenvector centrality        (power iteration)
     • PageRank                       (directed, damping 0.85)
     • connected components           (undirected)
     • clustering / transitivity
     • geodesic diameter & mean path length (largest component)
     • community detection            (Louvain modularity maximisation)
     • country mixing matrix + E–I (Krackhardt–Stern) homophily index
     • Monte-Carlo permutation test of homophily (QAP-style node-label test)

   Structural measures treat the graph as UNDIRECTED and collapse
   parallel relations to a simple graph (unique dyads); flow measures
   (in/out, PageRank) use the directed unique dyads. Both choices are
   stated on the pages so the reader can judge them.
   ============================================================ */
(function () {
  const { NODES, EDGES } = window.NAD;

  // ---- index ----
  const ids = NODES.map(n => n.id);
  const N = ids.length;
  const idx = {};
  ids.forEach((id, i) => (idx[id] = i));
  const countryOf = NODES.map(n => n.country);

  // ---- undirected simple graph (collapse multi-edges, drop self loops) ----
  const adj = ids.map(() => new Set());
  // directed unique dyads (for in/out + PageRank)
  const outSet = ids.map(() => new Set());
  const inSet = ids.map(() => new Set());

  EDGES.forEach(e => {
    const a = idx[e.from], b = idx[e.to];
    if (a === undefined || b === undefined || a === b) return;
    adj[a].add(b); adj[b].add(a);
    outSet[a].add(b); inSet[b].add(a);
  });

  const degree = adj.map(s => s.size);
  const outDeg = outSet.map(s => s.size);
  const inDeg = inSet.map(s => s.size);

  let M = 0;                       // unique undirected dyads
  for (let i = 0; i < N; i++) M += degree[i];
  M = M / 2;

  // ============================================================
  //  Brandes betweenness (unweighted, undirected)
  // ============================================================
  function betweenness() {
    const CB = new Array(N).fill(0);
    for (let s = 0; s < N; s++) {
      const S = [];
      const P = Array.from({ length: N }, () => []);
      const sigma = new Array(N).fill(0); sigma[s] = 1;
      const dist = new Array(N).fill(-1); dist[s] = 0;
      const Q = [s]; let head = 0;
      while (head < Q.length) {
        const v = Q[head++]; S.push(v);
        adj[v].forEach(w => {
          if (dist[w] < 0) { dist[w] = dist[v] + 1; Q.push(w); }
          if (dist[w] === dist[v] + 1) { sigma[w] += sigma[v]; P[w].push(v); }
        });
      }
      const delta = new Array(N).fill(0);
      for (let i = S.length - 1; i >= 0; i--) {
        const w = S[i];
        P[w].forEach(v => { delta[v] += (sigma[v] / sigma[w]) * (1 + delta[w]); });
        if (w !== s) CB[w] += delta[w];
      }
    }
    for (let i = 0; i < N; i++) CB[i] /= 2;          // undirected: each pair counted twice
    const norm = (N - 1) * (N - 2) / 2;               // max possible for undirected
    return { raw: CB, norm: CB.map(v => (norm > 0 ? v / norm : 0)) };
  }

  // ============================================================
  //  Closeness (Wasserman–Faust normalisation for disconnected graphs)
  // ============================================================
  function closeness() {
    const C = new Array(N).fill(0);
    for (let s = 0; s < N; s++) {
      const dist = new Array(N).fill(-1); dist[s] = 0;
      const Q = [s]; let head = 0, sum = 0, reach = 0;
      while (head < Q.length) {
        const v = Q[head++];
        adj[v].forEach(w => {
          if (dist[w] < 0) { dist[w] = dist[v] + 1; Q.push(w); sum += dist[w]; reach++; }
        });
      }
      if (sum > 0) C[s] = (reach / sum) * (reach / (N - 1));
    }
    return C;
  }

  // ============================================================
  //  Eigenvector centrality (power iteration on undirected adjacency)
  // ============================================================
  function eigenvector(iters = 300) {
    let x = new Array(N).fill(1 / Math.sqrt(N));
    for (let it = 0; it < iters; it++) {
      const y = new Array(N).fill(0);
      for (let i = 0; i < N; i++) adj[i].forEach(j => (y[i] += x[j]));
      let norm = 0; for (let i = 0; i < N; i++) norm += y[i] * y[i];
      norm = Math.sqrt(norm) || 1;
      for (let i = 0; i < N; i++) y[i] /= norm;
      x = y;
    }
    // sign convention: make dominant entries positive
    let s = 0; for (let i = 0; i < N; i++) s += x[i];
    if (s < 0) x = x.map(v => -v);
    return x;
  }

  // ============================================================
  //  PageRank (directed unique dyads, damping 0.85)
  // ============================================================
  function pagerank(d = 0.85, iters = 200) {
    let pr = new Array(N).fill(1 / N);
    for (let it = 0; it < iters; it++) {
      const next = new Array(N).fill((1 - d) / N);
      let dangling = 0;
      for (let i = 0; i < N; i++) if (outDeg[i] === 0) dangling += pr[i];
      for (let i = 0; i < N; i++) {
        const share = outDeg[i] > 0 ? (d * pr[i] / outDeg[i]) : 0;
        if (share) outSet[i].forEach(j => (next[j] += share));
      }
      const danglingShare = d * dangling / N;
      for (let i = 0; i < N; i++) next[i] += danglingShare;
      pr = next;
    }
    return pr;
  }

  // ============================================================
  //  Connected components (undirected)
  // ============================================================
  function components() {
    const comp = new Array(N).fill(-1); let c = 0;
    for (let s = 0; s < N; s++) {
      if (comp[s] >= 0) continue;
      const Q = [s]; comp[s] = c; let head = 0;
      while (head < Q.length) {
        const v = Q[head++];
        adj[v].forEach(w => { if (comp[w] < 0) { comp[w] = c; Q.push(w); } });
      }
      c++;
    }
    const sizes = new Array(c).fill(0);
    comp.forEach(ci => sizes[ci]++);
    let largest = 0; for (let i = 1; i < c; i++) if (sizes[i] > sizes[largest]) largest = i;
    return { comp, count: c, sizes, largest };
  }

  // ============================================================
  //  Clustering (avg local + global transitivity)
  // ============================================================
  function clustering() {
    const local = new Array(N).fill(0);
    let closedPairs = 0, triples = 0;
    for (let i = 0; i < N; i++) {
      const nb = [...adj[i]]; const k = nb.length;
      if (k < 2) { local[i] = 0; continue; }
      let links = 0;
      for (let a = 0; a < k; a++)
        for (let b = a + 1; b < k; b++)
          if (adj[nb[a]].has(nb[b])) links++;
      local[i] = (2 * links) / (k * (k - 1));
      closedPairs += links;
      triples += k * (k - 1) / 2;
    }
    const avgLocal = local.reduce((s, v) => s + v, 0) / N;
    const global = triples > 0 ? closedPairs / triples : 0;
    return { local, avgLocal, global };
  }

  // ============================================================
  //  Distances within largest component → diameter & mean path
  // ============================================================
  function distanceStats(largestComp, comp) {
    let diameter = 0, sumDist = 0, pairs = 0;
    for (let s = 0; s < N; s++) {
      if (comp[s] !== largestComp) continue;
      const dist = new Array(N).fill(-1); dist[s] = 0;
      const Q = [s]; let head = 0;
      while (head < Q.length) {
        const v = Q[head++];
        adj[v].forEach(w => { if (dist[w] < 0) { dist[w] = dist[v] + 1; Q.push(w); } });
      }
      for (let t = 0; t < N; t++) {
        if (t !== s && dist[t] > 0) { sumDist += dist[t]; pairs++; if (dist[t] > diameter) diameter = dist[t]; }
      }
    }
    return { diameter, meanPath: pairs > 0 ? sumDist / pairs : 0 };
  }

  // ============================================================
  //  Louvain community detection (modularity maximisation)
  // ============================================================
  function louvain(seed = 1) {
    // deterministic pseudo-random for reproducible community labels
    let _s = seed >>> 0;
    const rand = () => { _s = (_s * 1664525 + 1013904223) >>> 0; return _s / 4294967296; };

    // current (super)graph: neighbors[i] = Map(j->weight), self[i] = self-loop weight
    let neighbors = adj.map(set => { const m = new Map(); set.forEach(j => m.set(j, 1)); return m; });
    let self = new Array(N).fill(0);
    let node2super = ids.map((_, i) => i);   // original node -> current super-node

    for (let level = 0; level < 50; level++) {
      const n = neighbors.length;
      const k = new Array(n);
      let m2 = 0;
      for (let i = 0; i < n; i++) {
        let deg = 2 * self[i];
        neighbors[i].forEach(w => (deg += w));
        k[i] = deg; m2 += deg;
      }
      if (m2 === 0) break;

      const comm = new Array(n).fill(0).map((_, i) => i);
      const sigmaTot = k.slice();

      // shuffled traversal order
      const order = new Array(n).fill(0).map((_, i) => i);
      for (let i = n - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }

      let movedAny = false, keepGoing = true;
      while (keepGoing) {
        keepGoing = false;
        for (const i of order) {
          const ci = comm[i];
          sigmaTot[ci] -= k[i];
          const w2c = new Map();
          neighbors[i].forEach((w, j) => { const cj = comm[j]; w2c.set(cj, (w2c.get(cj) || 0) + w); });
          const ki = k[i];
          let bestC = ci;
          let bestGain = (w2c.get(ci) || 0) - sigmaTot[ci] * ki / m2;
          w2c.forEach((wic, c) => {
            const gain = wic - sigmaTot[c] * ki / m2;
            if (gain > bestGain + 1e-12) { bestGain = gain; bestC = c; }
          });
          sigmaTot[bestC] += k[i];
          comm[i] = bestC;
          if (bestC !== ci) { movedAny = true; keepGoing = true; }
        }
      }

      // relabel communities 0..K-1
      const remap = new Map(); let K = 0;
      const compLabel = comm.map(c => { if (!remap.has(c)) remap.set(c, K++); return remap.get(c); });

      // propagate to original nodes
      for (let i = 0; i < N; i++) node2super[i] = compLabel[node2super[i]];

      if (K === n) break;   // no merging happened → converged

      // aggregate into K super-nodes
      const newNeighbors = Array.from({ length: K }, () => new Map());
      const newSelf = new Array(K).fill(0);
      for (let i = 0; i < n; i++) {
        const ci = compLabel[i];
        newSelf[ci] += self[i];
        neighbors[i].forEach((w, j) => {
          const cj = compLabel[j];
          if (ci === cj) { if (i < j) newSelf[ci] += w; }
          else newNeighbors[ci].set(cj, (newNeighbors[ci].get(cj) || 0) + w);
        });
      }
      neighbors = newNeighbors; self = newSelf;
      if (!movedAny) break;
    }

    // final community labels on original nodes, renumbered by size (largest = 0)
    const raw = node2super.slice();
    const counts = {};
    raw.forEach(c => (counts[c] = (counts[c] || 0) + 1));
    const orderC = Object.keys(counts).map(Number).sort((a, b) => counts[b] - counts[a]);
    const ren = new Map(); orderC.forEach((c, i) => ren.set(c, i));
    const comm = raw.map(c => ren.get(c));
    const numComm = orderC.length;
    return { comm, numComm, Q: modularity(comm) };
  }

  function modularity(comm) {
    const twoM = 2 * M;
    if (twoM === 0) return 0;
    const inW = {}, tot = {};
    for (let i = 0; i < N; i++) { tot[comm[i]] = (tot[comm[i]] || 0) + degree[i]; }
    for (let i = 0; i < N; i++) adj[i].forEach(j => { if (comm[i] === comm[j]) inW[comm[i]] = (inW[comm[i]] || 0) + 1; });
    // inW currently counts each intra edge twice (i,j and j,i) → that equals sum A_ij within c
    let Q = 0;
    Object.keys(tot).forEach(c => {
      const sin = inW[c] || 0;            // = 2 * (#intra edges)
      const st = tot[c] || 0;
      Q += (sin / twoM) - (st / twoM) * (st / twoM);
    });
    return Q;
  }

  // ============================================================
  //  Country mixing matrix + E–I homophily index (on simple dyads)
  // ============================================================
  const COUNTRIES = ["BE", "LU", "NL", "INTL"];
  function mixing() {
    const mat = {}; COUNTRIES.forEach(a => { mat[a] = {}; COUNTRIES.forEach(b => (mat[a][b] = 0)); });
    let internal = 0, external = 0;
    for (let i = 0; i < N; i++) {
      adj[i].forEach(j => {
        if (i < j) {
          const a = countryOf[i], b = countryOf[j];
          mat[a][b]++;
          if (a === b) internal++;
          else { mat[b][a]++; external++; }
        }
      });
    }
    const EI = (external - internal) / (external + internal);
    return { mat, internal, external, EI };
  }

  // Monte-Carlo permutation test: is observed homophily (low E–I) more
  // extreme than expected if country labels were assigned at random?
  function permutationTestEI(R = 5000, seed = 7) {
    let _s = seed >>> 0;
    const rand = () => { _s = (_s * 1664525 + 1013904223) >>> 0; return _s / 4294967296; };
    // fixed edge list (unique dyads)
    const dyads = [];
    for (let i = 0; i < N; i++) adj[i].forEach(j => { if (i < j) dyads.push([i, j]); });
    const obs = mixing().EI;
    const labels = countryOf.slice();
    const nullDist = new Array(R);
    let leObs = 0;  // permuted EI <= observed (as homophilous or more)
    for (let r = 0; r < R; r++) {
      // Fisher–Yates shuffle of labels
      for (let i = labels.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [labels[i], labels[j]] = [labels[j], labels[i]]; }
      let internal = 0, external = 0;
      for (const [a, b] of dyads) { if (labels[a] === labels[b]) internal++; else external++; }
      const ei = (external - internal) / (external + internal);
      nullDist[r] = ei;
      if (ei <= obs + 1e-12) leObs++;
    }
    const mean = nullDist.reduce((s, v) => s + v, 0) / R;
    const sd = Math.sqrt(nullDist.reduce((s, v) => s + (v - mean) * (v - mean), 0) / R) || 1e-9;
    const z = (obs - mean) / sd;
    const p = (leObs + 1) / (R + 1);   // one-sided p for "more homophilous than chance"
    return { obs, mean, sd, z, p, R, nullDist };
  }

  // ============================================================
  //  Subgraph statistics for a relation predicate (multiplex layers)
  // ============================================================
  function subgraphStats(pred) {
    const sub = ids.map(() => new Set());
    const touched = new Set();
    let crossRel = 0, totalRel = 0;
    EDGES.forEach(e => {
      if (!pred(e)) return;
      totalRel++;
      if (e.cross) crossRel++;
      const a = idx[e.from], b = idx[e.to];
      if (a === undefined || b === undefined || a === b) return;
      sub[a].add(b); sub[b].add(a); touched.add(a); touched.add(b);
    });
    let m = 0; for (let i = 0; i < N; i++) m += sub[i].size; m /= 2;
    const nNodes = touched.size;
    const density = nNodes > 1 ? (2 * m) / (nNodes * (nNodes - 1)) : 0;
    // components within touched nodes
    const seen = new Set(); let comps = 0;
    touched.forEach(s => {
      if (seen.has(s)) return; comps++; const Q = [s]; seen.add(s);
      while (Q.length) { const v = Q.pop(); sub[v].forEach(w => { if (!seen.has(w)) { seen.add(w); Q.push(w); } }); }
    });
    return { nodes: nNodes, dyads: m, relations: totalRel, crossRel, density, components: comps };
  }

  // ============================================================
  //  Run everything once
  // ============================================================
  const bt = betweenness();
  const cl = closeness();
  const ev = eigenvector();
  const pr = pagerank();
  const comp = components();
  const clus = clustering();
  const dstats = distanceStats(comp.largest, comp.comp);
  const community = louvain();
  const mix = mixing();

  // per-node table
  const nodes = NODES.map((n, i) => ({
    id: n.id, label: n.label, short: n.short, country: n.country, category: n.category,
    degree: degree[i], inDeg: inDeg[i], outDeg: outDeg[i],
    betweenness: bt.raw[i], betweennessNorm: bt.norm[i],
    closeness: cl[i], eigenvector: ev[i], pagerank: pr[i],
    community: community.comm[i], component: comp.comp[i]
  }));

  // community → country composition (does structure follow country or function?)
  const commComposition = [];
  for (let c = 0; c < community.numComm; c++) {
    const members = nodes.filter(x => x.community === c);
    const byCountry = {}; members.forEach(m => (byCountry[m.country] = (byCountry[m.country] || 0) + 1));
    const dominant = Object.keys(byCountry).sort((a, b) => byCountry[b] - byCountry[a])[0];
    commComposition.push({ id: c, size: members.length, byCountry, dominant, members });
  }
  // purity = share of nodes whose community's dominant country == their own
  let agree = 0;
  nodes.forEach(x => { if (commComposition[x.community].dominant === x.country) agree++; });
  const countryPurity = agree / N;

  window.SNA = {
    ids, idx, N, M, countryOf,
    degree, inDeg, outDeg,
    betweenness: bt, closeness: cl, eigenvector: ev, pagerank: pr,
    components: comp, clustering: clus, distance: dstats,
    community, modularity: community.Q,
    mixing: mix, COUNTRIES,
    nodes, commComposition, countryPurity,
    adj,
    density: N > 1 ? (2 * M) / (N * (N - 1)) : 0,
    avgDegree: (2 * M) / N,
    relationsTotal: EDGES.length,
    crossRelations: EDGES.filter(e => e.cross).length,
    permutationTestEI, subgraphStats, modularityOf: modularity
  };
})();
