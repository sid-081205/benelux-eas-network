/* ============================================================
   Benelux Euthanasia Network — structural analysis (plain English)
   Consumes window.SNA (see js/sna.js). Keeps only the measures an
   undergraduate reader needs: how connected the network is, which
   actors are the main "bridges", and what groups form. Clicking a
   dot opens an actor (with its links); clicking a line opens the
   documented relationship and its source.
   ============================================================ */
(function () {
  const S = window.SNA;
  if (!S || !window.NAD) { console.error("SNA engine or dataset not available."); return; }
  const { NODES, EDGES, SOURCES } = window.NAD;

  const COUNTRY = {
    BE: { color: "#c8553d", label: "Belgium" },
    LU: { color: "#3d7dc8", label: "Luxembourg" },
    NL: { color: "#e0892e", label: "Netherlands" },
    INTL: { color: "#6d5ba5", label: "Transnational" }
  };
  const COMM_COLORS = ["#2f6f8f", "#c06a2c", "#5b8c5a", "#9c4f96", "#bca13a", "#c2596b", "#3f9e9e", "#7a6f5d", "#8f6f9c", "#6b8f3f"];

  const esc = s => String(s).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const nodeSNA = {}; S.nodes.forEach(n => (nodeSNA[n.id] = n));
  const nodeFull = {}; NODES.forEach(n => (nodeFull[n.id] = n));

  // betweenness ranks (1 = biggest bridge)
  const byBet = S.nodes.slice().sort((a, b) => b.betweenness - a.betweenness);
  const betRank = {}; byBet.forEach((n, i) => (betRank[n.id] = i + 1));
  const topBet = byBet[0];

  function bridgeTier(n) {
    if (n.betweenness <= 0) return { label: "Not a bridge", cls: "br-none" };
    const r = betRank[n.id];
    if (r <= 3) return { label: "Major bridge", cls: "br-major" };
    if (r <= 10) return { label: "Key bridge", cls: "br-key" };
    if (r <= 20) return { label: "Moderate", cls: "br-mod" };
    return { label: "Minor", cls: "br-min" };
  }

  // adjacency from ALL sourced relations (for the side panel)
  const inc = {}; NODES.forEach(n => (inc[n.id] = []));
  EDGES.forEach((e, i) => {
    inc[e.from].push({ e, i, other: e.to, dir: "out" });
    inc[e.to].push({ e, i, other: e.from, dir: "in" });
  });

  // ---------------- hero meta ----------------
  document.getElementById("h-nodes").textContent = S.N;
  document.getElementById("h-edges").textContent = S.relationsTotal;
  document.getElementById("h-cross").textContent = S.crossRelations;
  document.getElementById("h-comm").textContent = S.community.numComm;

  // ---------------- 1 · simple metric cards ----------------
  const metrics = [
    { n: S.N, l: "Actors", s: "bodies, laws & people mapped" },
    { n: S.relationsTotal, l: "Connections", s: "documented links between them" },
    { n: S.crossRelations, l: "Cross-border links", s: "between different countries" },
    { n: S.avgDegree.toFixed(1), l: "Avg. links per actor", s: "how connected a typical actor is" },
    { n: S.community.numComm, l: "Groups found", s: "clusters detected automatically" }
  ];
  document.getElementById("metric-grid").innerHTML = metrics.map(m =>
    `<div class="metric"><div class="mn">${m.n}</div><div class="ml">${m.l}</div><div class="ms">${m.s}</div></div>`).join("");

  // ---------------- 2 · graph ----------------
  const netEl = document.getElementById("network2");
  let net = null;
  let betMax = 1; S.nodes.forEach(n => { if (n.betweenness > betMax) betMax = n.betweenness; });

  if (!window.vis) {
    netEl.innerHTML = '<div class="graph-fallback">The graph library could not be loaded (offline?). The numbers and the ranking table on this page still work — refresh when back online to see the diagram.</div>';
  } else {
    try {
      const visNodes = new vis.DataSet(S.nodes.map(n => {
        const col = COMM_COLORS[n.community % COMM_COLORS.length];
        const size = 13 + Math.sqrt(n.betweenness / betMax) * 34;
        return {
          id: n.id, label: n.short, shape: "dot", size,
          color: { background: col, border: shade(col, -24), highlight: { background: shade(col, 12), border: "#1c1b19" }, hover: { background: shade(col, 10), border: shade(col, -30) } },
          font: { color: "#2b2a27", size: 13, face: "Inter", strokeWidth: 5, strokeColor: "rgba(250,249,246,.95)" },
          borderWidth: 1.5
        };
      }));
      const seen = new Set();
      const visEdges = new vis.DataSet(EDGES.map((e, i) => {
        const key = e.from < e.to ? e.from + "|" + e.to : e.to + "|" + e.from;
        if (seen.has(key)) return null; seen.add(key);
        return {
          id: i, from: e.from, to: e.to,
          color: { color: e.cross ? "#11806a" : "#cdc9bc", highlight: e.cross ? "#11806a" : "#8a877f", hover: e.cross ? "#11806a" : "#8a877f", opacity: e.cross ? 0.9 : 0.5 },
          width: e.cross ? 2.2 : 1, smooth: { enabled: true, type: "dynamic", roundness: 0.5 }
        };
      }).filter(Boolean));

      netEl.innerHTML = "";
      net = new vis.Network(netEl, { nodes: visNodes, edges: visEdges }, {
        autoResize: true,
        layout: { improvedLayout: true },
        physics: {
          solver: "forceAtlas2Based",
          forceAtlas2Based: { gravitationalConstant: -78, centralGravity: 0.015, springLength: 150, springConstant: 0.085, avoidOverlap: 1 },
          stabilization: { enabled: true, iterations: 320, fit: true }, minVelocity: 0.6
        },
        interaction: { hover: true, navigationButtons: false, keyboard: false, tooltipDelay: 1e6 },
        nodes: { scaling: { min: 13, max: 47 } }
      });
      net.once("stabilizationIterationsDone", () => {
        net.setOptions({ physics: false });
        net.fit({ animation: { duration: 600, easingFunction: "easeInOutQuad" } });
      });
      net.on("click", p => {
        if (p.nodes.length) showNode(p.nodes[0]);
        else if (p.edges.length) { const e = EDGES[p.edges[0]]; if (e) showEdge(e.from, e.to); }
        else defaultPanel();
      });
      window.addEventListener("resize", () => { if (net) net.fit(); });
    } catch (err) {
      netEl.innerHTML = '<div class="graph-fallback">Could not render the diagram (' + esc(err.message) + '). The numbers and table below are unaffected.</div>';
    }
  }

  // community legend (with country make-up)
  document.getElementById("comm-legend").innerHTML =
    `<h4>Groups</h4>` +
    S.commComposition.filter(c => c.size > 1).map(c => {
      const make = Object.keys(c.byCountry).sort((a, b) => c.byCountry[b] - c.byCountry[a])
        .map(k => `${COUNTRY[k].label.slice(0, 2)} ${c.byCountry[k]}`).join(" · ");
      return `<div class="row"><span class="key"><span class="shape circle" style="background:${COMM_COLORS[c.id % COMM_COLORS.length]}"></span></span> <span style="color:var(--muted)">${make}</span></div>`;
    }).join("") +
    `<div class="hint">Bigger dot = bigger “bridge”. Click a dot or a line.</div>`;

  // ---------------- side panel ----------------
  const panel = document.getElementById("ipanel");
  const countryTag = c => `<span class="tag country" style="background:${COUNTRY[c].color}">${COUNTRY[c].label}</span>`;
  function srcList(ids) {
    return `<ul class="srclist">` + (ids || []).map(id => {
      const s = SOURCES[id]; if (!s) return "";
      return `<li><a href="${s.url}" target="_blank" rel="noopener">${esc(s.label)}</a></li>`;
    }).join("") + `</ul>`;
  }

  const funcComm = S.commComposition.filter(c => c.size > 1 && Object.keys(c.byCountry).length >= 2 && c.byCountry[c.dominant] / c.size < 0.7);
  function defaultPanel() {
    const within = Math.round(S.mixing.internal / (S.mixing.internal + S.mixing.external) * 100);
    panel.innerHTML = `
      <div class="callout">
        <h5>How to read this</h5>
        <p>The biggest “bridge” is <b>${esc(nodeFull[topBet.id].short)}</b> — the ${esc(nodeFull[topBet.id].label)}. It sits between more other actors than anyone else, so it is the single point that most holds the network together.</p>
        <p>The colours are <b>${S.community.numComm} groups</b> the computer found from the links alone. Most groups are <b>one country's own system</b> (its parliament → law → review commission), but a few groups <b>mix countries</b> — these are the real cross-border cooperation: shared research projects, the shared drug guideline (Dutch SCEN → Belgian LEIF), and the right-to-die associations.</p>
        <p>Overall, <b>${within}%</b> of links stay inside a single country and <b>${100 - within}%</b> cross a border — so cooperation is real but the national systems are still mostly self-contained.</p>
        <p class="tiny">Click a dot for an actor and its links · click a line for a relationship and its source.</p>
      </div>`;
  }

  function showNode(id) {
    const n = nodeSNA[id], full = nodeFull[id];
    if (!n || !full) { defaultPanel(); return; }
    const tier = bridgeTier(n);
    const conns = inc[id].slice().sort((a, b) => (b.e.cross === true) - (a.e.cross === true));
    const connHtml = conns.map(({ e, other, dir }) => {
      const o = nodeFull[other];
      const arrow = dir === "out" ? "→" : "←";
      return `<div class="conn" data-a="${esc(id)}" data-b="${esc(other)}" style="cursor:pointer">
        <div class="rel">${esc(e.rel)} <span class="arrow">${arrow}</span> ${e.cross ? '<span class="x">cross-border</span>' : ''}</div>
        <div class="who">${esc(o.label)} · ${COUNTRY[o.country].label}</div>
      </div>`;
    }).join("");
    panel.innerHTML = `
      <div class="tagrow">${countryTag(full.country)}<span class="tag" style="border-color:${COMM_COLORS[n.community % COMM_COLORS.length]};color:${COMM_COLORS[n.community % COMM_COLORS.length]}">Group ${n.community}</span></div>
      <h3>${esc(full.label)}</h3>
      <div class="desc">${esc(full.desc)}</div>
      <div class="quickstats">
        <div><span class="qn">${n.degree}</span><span class="ql">connections</span></div>
        <div><span class="qn"><span class="brole ${tier.cls}">${tier.label}</span></span><span class="ql">bridging role (ranked #${betRank[id]} of ${S.N})</span></div>
      </div>
      <h5>Its links (${conns.length})</h5>
      ${connHtml || '<div class="empty">No links recorded.</div>'}`;
    panel.querySelectorAll(".conn[data-a]").forEach(el => {
      el.addEventListener("click", () => {
        const a = el.getAttribute("data-a"), b = el.getAttribute("data-b");
        if (net) net.selectNodes([a]);
        showEdge(a, b);
      });
    });
  }

  function showEdge(a, b) {
    const A = nodeFull[a], B = nodeFull[b];
    if (!A || !B) { defaultPanel(); return; }
    const rels = EDGES.filter(e => (e.from === a && e.to === b) || (e.from === b && e.to === a));
    if (!rels.length) { showNode(a); return; }
    const cross = rels.some(e => e.cross);
    const relsHtml = rels.map(e => {
      const fromN = nodeFull[e.from], toN = nodeFull[e.to];
      return `<div class="reledge">
        <div class="rel">${esc(fromN.short)} <span class="arrow">→</span> ${esc(toN.short)} &nbsp;<span class="relname">${esc(e.rel)}</span></div>
        <div class="tagrow" style="margin:6px 0 8px"><span class="tag">${e.layer === "policy" ? "Law &amp; policy" : "Everyday practice"}</span>${e.cross ? '<span class="tag" style="background:var(--cross);color:#fff;border:0">Cross-border</span>' : '<span class="tag">Within country</span>'}</div>
        <div class="desc">${esc(e.desc)}</div>
        <h5>Source${e.sources.length > 1 ? "s" : ""} for this link</h5>
        ${srcList(e.sources)}
      </div>`;
    }).join("");
    panel.innerHTML = `
      <div class="tagrow">${cross ? '<span class="tag" style="background:var(--cross);color:#fff;border:0">Cross-border link</span>' : '<span class="tag">Within-country link</span>'}</div>
      <h3 style="font-size:18px">${esc(A.label)} <span style="color:var(--cross)">↔</span> ${esc(B.label)}</h3>
      <p class="tiny" style="margin:-4px 0 12px">${rels.length} documented relationship${rels.length > 1 ? "s" : ""} between these two actors.</p>
      ${relsHtml}
      <p class="tiny"><a href="#" id="backlink">← back to overview</a></p>`;
    const bl = document.getElementById("backlink");
    if (bl) bl.addEventListener("click", ev => { ev.preventDefault(); if (net) net.unselectAll(); defaultPanel(); });
  }
  defaultPanel();

  // ---------------- 3 · ranking table ----------------
  const body = document.querySelector("#tbl-cent tbody");
  let rows = byBet.slice();
  function render(list) {
    body.innerHTML = list.map(n => {
      const tier = bridgeTier(n);
      return `<tr data-id="${esc(n.id)}"${n.id === topBet.id ? ' class="hl"' : ''} style="cursor:pointer">
        <td><span class="actor">${esc(nodeFull[n.id].label)}</span></td>
        <td><span class="pill country" style="background:${COUNTRY[n.country].color}">${COUNTRY[n.country].label}</span></td>
        <td><span class="cdot" style="background:${COMM_COLORS[n.community % COMM_COLORS.length]}"></span>${n.community}</td>
        <td class="num">${n.degree}</td>
        <td class="num"><span class="brole ${tier.cls}">${tier.label}</span></td>
      </tr>`;
    }).join("");
    body.querySelectorAll("tr[data-id]").forEach(tr => {
      tr.addEventListener("click", () => {
        const id = tr.getAttribute("data-id");
        if (net) { net.selectNodes([id]); net.focus(id, { scale: 1.1, animation: { duration: 500 } }); }
        showNode(id);
        document.getElementById("network2").scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });
  }
  render(rows);

  const dir = {};
  document.querySelectorAll("#tbl-cent thead th[data-k]").forEach(th => {
    th.addEventListener("click", () => {
      const k = th.getAttribute("data-k");
      dir[k] = !dir[k];
      rows.sort((a, b) => {
        let ka = a[k], kb = b[k];
        if (k === "label") { ka = nodeFull[a.id].label.toLowerCase(); kb = nodeFull[b.id].label.toLowerCase(); }
        else if (k === "country") { ka = String(ka).toLowerCase(); kb = String(kb).toLowerCase(); }
        return (ka < kb ? -1 : ka > kb ? 1 : 0) * (dir[k] ? 1 : -1);
      });
      render(rows);
    });
  });
  document.getElementById("cent-search").addEventListener("input", e => {
    const q = e.target.value.trim().toLowerCase();
    render(rows.filter(n => !q || nodeFull[n.id].label.toLowerCase().includes(q) || n.short.toLowerCase().includes(q)));
  });

  // ---------------- util ----------------
  function shade(hex, pct) {
    const f = parseInt(hex.slice(1), 16);
    const t = pct < 0 ? 0 : 255, p = Math.abs(pct) / 100;
    const R = f >> 16, G = (f >> 8) & 0xff, B = f & 0xff;
    const to = c => Math.round((t - c) * p) + c;
    return "#" + (0x1000000 + (to(R) << 16) + (to(G) << 8) + to(B)).toString(16).slice(1);
  }
})();
