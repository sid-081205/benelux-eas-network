/*
 * Temporal snapshot builder — filters nodes/edges by year and
 * computes per-snapshot spectral structure + change events.
 */
(function () {
  const { NODES, EDGES } = window.NAD;

  const nodeById = {};
  NODES.forEach(n => (nodeById[n.id] = n));

  function activeAt(year, countryFilter) {
    const nodes = NODES.filter(n => {
      if (n.since > year) return false;
      if (!countryFilter || countryFilter === "ALL") return true;
      if (countryFilter === "INTL") return n.country === "INTL";
      return n.country === countryFilter || n.country === "INTL";
    });
    const ids = new Set(nodes.map(n => n.id));
    const edges = EDGES.filter(e => e.year <= year && ids.has(e.from) && ids.has(e.to));
    return { nodes, edges, year };
  }

  function snapshot(year, countryFilter) {
    const { nodes, edges } = activeAt(year, countryFilter);
    const spec = window.Spectral.cluster(nodes.map(n => n.id), edges);
    const btMap = {};
    spec.nodeIds.forEach((id, i) => (btMap[id] = spec.betweenness[i]));
    const commMap = {};
    spec.nodeIds.forEach((id, i) => (commMap[id] = spec.labels[i]));

    let cross = 0;
    edges.forEach(e => { if (e.cross) cross++; });

    const enriched = nodes.map(n => ({
      ...n,
      degree: edges.filter(e => e.from === n.id || e.to === n.id).length,
      betweenness: btMap[n.id] || 0,
      community: commMap[n.id] ?? -1
    }));

    return {
      year,
      countryFilter: countryFilter || "ALL",
      nodes: enriched,
      edges,
      spectral: spec,
      stats: {
        n: nodes.length,
        m: edges.length,
        cross,
        k: spec.k,
        modularity: spec.modularity,
        eigengap: spec.eigengap,
        density: nodes.length > 1 ? (2 * edges.length) / (nodes.length * (nodes.length - 1)) : 0
      }
    };
  }

  function eventsInYear(year, countryFilter) {
    const newNodes = NODES.filter(n => {
      if (n.since !== year) return false;
      if (!countryFilter || countryFilter === "ALL") return true;
      return n.country === countryFilter || (countryFilter !== "INTL" && n.country === "INTL");
    });
    const ids = new Set(NODES.filter(n => n.since <= year).map(n => n.id));
    const newEdges = EDGES.filter(e => {
      if (e.year !== year) return false;
      if (!ids.has(e.from) || !ids.has(e.to)) return false;
      if (!countryFilter || countryFilter === "ALL") return true;
      const cf = countryFilter;
      const ok = id => {
        const c = nodeById[id].country;
        return c === cf || c === "INTL";
      };
      return ok(e.from) && ok(e.to);
    });
    return { newNodes, newEdges };
  }

  function diffSnapshots(prev, curr) {
    if (!prev) return { addedNodes: curr.nodes, addedEdges: curr.edges, removedNodes: [], removedEdges: [] };
    const prevN = new Set(prev.nodes.map(n => n.id));
    const currN = new Set(curr.nodes.map(n => n.id));
    const prevE = new Set(prev.edges.map(e => e.from + "|" + e.to + "|" + e.rel));
    const addedNodes = curr.nodes.filter(n => !prevN.has(n.id));
    const removedNodes = prev.nodes.filter(n => !currN.has(n.id));
    const addedEdges = curr.edges.filter(e => !prevE.has(e.from + "|" + e.to + "|" + e.rel));
    const removedEdges = prev.edges.filter(e => !curr.edges.some(c =>
      c.from === e.from && c.to === e.to && c.rel === e.rel));
    return { addedNodes, removedNodes, addedEdges, removedEdges };
  }

  function influenceReport(prev, curr) {
    const diff = diffSnapshots(prev, curr);
    const bridges = diff.addedNodes
      .map(n => ({ ...n, bt: curr.nodes.find(x => x.id === n.id)?.betweenness || 0 }))
      .sort((a, b) => b.bt - a.bt);
    const connectors = diff.addedEdges
      .filter(e => e.cross)
      .map(e => ({
        edge: e,
        from: nodeById[e.from],
        to: nodeById[e.to]
      }));
    const communityShifts = [];
    if (prev) {
      const prevC = {};
      prev.nodes.forEach(n => (prevC[n.id] = n.community));
      curr.nodes.forEach(n => {
        if (prevC[n.id] != null && prevC[n.id] !== n.community) {
          communityShifts.push({ node: n, from: prevC[n.id], to: n.community });
        }
      });
    }
    return { ...diff, bridges, connectors, communityShifts };
  }

  // precompute all timeline years for fast scrubbing
  const cache = {};
  function getCached(year, country) {
    const key = year + "|" + (country || "ALL");
    if (!cache[key]) cache[key] = snapshot(year, country);
    return cache[key];
  }

  window.Temporal = {
    snapshot,
    getCached,
    eventsInYear,
    diffSnapshots,
    influenceReport,
    activeAt,
    nodeById
  };
})();
