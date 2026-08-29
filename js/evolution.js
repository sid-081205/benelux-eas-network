/* ============================================================
   Benelux EAS Network — historical evolution page
   ============================================================ */
(function () {
  const { NODES, EDGES, SOURCES, TIMELINE, T_MIN, T_MAX } = window.NAD;
  if (!window.Temporal || !window.Spectral) { console.error("Temporal/Spectral engines missing"); return; }

  const COUNTRY = {
    BE: { color: "#c8553d", label: "Belgium" },
    LU: { color: "#3d7dc8", label: "Luxembourg" },
    NL: { color: "#e0892e", label: "Netherlands" },
    INTL: { color: "#6d5ba5", label: "Transnational" }
  };
  const COMM_COLORS = ["#2f6f8f", "#c06a2c", "#5b8c5a", "#9c4f96", "#bca13a", "#c2596b", "#3f9e9e", "#7a6f5d", "#8f6f9c", "#6b8f3f"];
  const CATEGORY = {
    government: "diamond", organization: "dot", patient: "triangle", transnational: "hexagon"
  };

  const esc = s => String(s).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const nodeById = {}; NODES.forEach(n => (nodeById[n.id] = n));

  let countryFilter = "ALL";
  let yearIdx = TIMELINE.length - 1;
  let prevSnap = null;
  let net = null;
  let playing = false;
  let playTimer = null;
  let highlightNodes = new Set();
  let highlightEdges = new Set();

  const slider = document.getElementById("year-slider");
  const yearReadout = document.getElementById("year-readout");
  slider.min = 0;
  slider.max = TIMELINE.length - 1;
  slider.value = yearIdx;

  // timeline tick marks
  const ticksEl = document.getElementById("timeline-ticks");
  ticksEl.innerHTML = TIMELINE.map((y, i) => {
    const pct = TIMELINE.length > 1 ? (i / (TIMELINE.length - 1)) * 100 : 50;
    const major = y % 5 === 0 || i === 0 || i === TIMELINE.length - 1;
    return `<span class="tick${major ? " major" : ""}" style="left:${pct}%">${major ? y : ""}</span>`;
  }).join("");

  function currentYear() { return TIMELINE[yearIdx]; }

  function snap() {
    return window.Temporal.getCached(currentYear(), countryFilter);
  }

  function countryTitle() {
    if (countryFilter === "ALL") return "Full Benelux network";
    return COUNTRY[countryFilter].label + " (+ transnational links)";
  }

  function renderMetrics(s) {
    const st = s.stats;
    const within = s.edges.filter(e => !e.cross).length;
    const crossPct = st.m > 0 ? Math.round(st.cross / st.m * 100) : 0;
    const metrics = [
      { n: st.n, l: "Active actors", s: "entered on or before " + s.year },
      { n: st.m, l: "Active links", s: "first evidenced by " + s.year },
      { n: st.cross, l: "Cross-border", s: crossPct + "% of active links" },
      { n: st.k, l: "Spectral groups", s: "eigengap = " + (st.eigengap || 0).toFixed(3) },
      { n: st.modularity.toFixed(2), l: "Modularity Q", s: "community fit (Newman)" }
    ];
    document.getElementById("ev-metrics").innerHTML = metrics.map(m =>
      `<div class="metric"><div class="mn">${m.n}</div><div class="ml">${m.l}</div><div class="ms">${m.s}</div></div>`).join("");
  }

  function renderEvents(year) {
    const ev = window.Temporal.eventsInYear(year, countryFilter);
    const nodesEl = document.getElementById("ev-new-nodes");
    const edgesEl = document.getElementById("ev-new-edges");

    if (ev.newNodes.length) {
      nodesEl.innerHTML = "<h4>New actors (" + ev.newNodes.length + ")</h4><ul class='ev-list'>" +
        ev.newNodes.map(n =>
          `<li><button type="button" class="ev-link" data-id="${esc(n.id)}"><b>${esc(n.short)}</b> · ${COUNTRY[n.country].label}</button><span class="ev-desc">${esc(n.desc.slice(0, 120))}…</span></li>`
        ).join("") + "</ul>";
    } else {
      nodesEl.innerHTML = "<h4>New actors</h4><p class='empty-ev'>No new actors entered in " + year + ".</p>";
    }

    if (ev.newEdges.length) {
      edgesEl.innerHTML = "<h4>New links (" + ev.newEdges.length + ")</h4><ul class='ev-list'>" +
        ev.newEdges.map(e => {
          const a = nodeById[e.from], b = nodeById[e.to];
          return `<li><button type="button" class="ev-link" data-edge="${esc(e.from)}|${esc(e.to)}"><b>${esc(a.short)}</b> → <b>${esc(b.short)}</b> <span class="rel-tag">${esc(e.rel)}</span>${e.cross ? ' <span class="x">cross-border</span>' : ""}</button></li>`;
        }).join("") + "</ul>";
    } else {
      edgesEl.innerHTML = "<h4>New links</h4><p class='empty-ev'>No new documented links in " + year + ".</p>";
    }

    nodesEl.querySelectorAll(".ev-link[data-id]").forEach(btn => {
      btn.addEventListener("click", () => focusNode(btn.getAttribute("data-id")));
    });
    edgesEl.querySelectorAll(".ev-link[data-edge]").forEach(btn => {
      const [a, b] = btn.getAttribute("data-edge").split("|");
      btn.addEventListener("click", () => showEdge(a, b));
    });
  }

  function renderImpact(s) {
    const el = document.getElementById("ev-impact");
    if (yearIdx === 0) {
      el.innerHTML = "<p class='empty-ev'>This is the earliest year in the documented timeline (" + s.year + ").</p>";
      return;
    }
    const prevYear = TIMELINE[yearIdx - 1];
    const prev = window.Temporal.getCached(prevYear, countryFilter);
    const inf = window.Temporal.influenceReport(prev, s);

    let html = `<h4>Since ${prevYear} → ${s.year}</h4>`;
    if (!inf.addedNodes.length && !inf.addedEdges.length) {
      html += "<p>No structural change between these consecutive timeline steps.</p>";
    } else {
      if (inf.addedNodes.length) {
        html += "<p><b>+" + inf.addedNodes.length + " actors</b> joined the active network.</p>";
        if (inf.bridges.length) {
          const top = inf.bridges.filter(n => n.bt > 0).slice(0, 3);
          if (top.length) {
            html += "<p>Top bridging newcomers: " + top.map(n =>
              `<button type="button" class="ev-inline" data-id="${esc(n.id)}">${esc(n.short)}</button>`
            ).join(", ") + ".</p>";
          }
        }
      }
      if (inf.addedEdges.length) {
        html += "<p><b>+" + inf.addedEdges.length + " links</b> appeared.";
        if (inf.connectors.length) {
          html += " <b>" + inf.connectors.length + " cross-border</b> — ";
          html += inf.connectors.slice(0, 3).map(c =>
            `${esc(c.from.short)} ↔ ${esc(c.to.short)} (${esc(c.edge.rel)})`
          ).join("; ");
          if (inf.connectors.length > 3) html += "…";
        }
        html += "</p>";
      }
      if (inf.communityShifts.length) {
        html += "<p><b>" + inf.communityShifts.length + " actors</b> moved to a different spectral group (community reconfiguration).</p>";
      }
    }
    el.innerHTML = html;
    el.querySelectorAll(".ev-inline[data-id]").forEach(btn => {
      btn.addEventListener("click", () => focusNode(btn.getAttribute("data-id")));
    });
  }

  function renderLegend(s) {
    const groups = {};
    s.nodes.forEach(n => {
      const c = n.community;
      if (!groups[c]) groups[c] = { size: 0, countries: {} };
      groups[c].size++;
      groups[c].countries[n.country] = (groups[c].countries[n.country] || 0) + 1;
    });
    document.getElementById("ev-legend").innerHTML =
      "<h4>Spectral groups</h4>" +
      Object.keys(groups).sort((a, b) => groups[b].size - groups[a].size).map(c => {
        const g = groups[c];
        const mix = Object.keys(g.countries).sort((a, b) => g.countries[b] - g.countries[a])
          .map(k => COUNTRY[k].label.slice(0, 2) + " " + g.countries[k]).join(" · ");
        return `<div class="row"><span class="key"><span class="shape circle" style="background:${COMM_COLORS[c % COMM_COLORS.length]}"></span></span> <span style="color:var(--muted)">${mix} (${g.size})</span></div>`;
      }).join("") +
      "<div class='hint'>Gold border = new this year · Click dot or line for detail.</div>";
  }

  function renderGraph(s) {
    const netEl = document.getElementById("network-ev");
    document.getElementById("graph-title").textContent = countryTitle() + " · " + s.year;

    const ev = window.Temporal.eventsInYear(s.year, countryFilter);
    highlightNodes = new Set(ev.newNodes.map(n => n.id));
    highlightEdges = new Set(ev.newEdges.map(e => e.from + "|" + e.to + "|" + e.rel));

    let betMax = 1;
    s.nodes.forEach(n => { if (n.betweenness > betMax) betMax = n.betweenness; });

    if (!window.vis) {
      netEl.innerHTML = '<div class="graph-fallback">Graph library unavailable offline.</div>';
      return;
    }

    const visNodes = new vis.DataSet(s.nodes.map(n => {
      const col = COMM_COLORS[n.community % COMM_COLORS.length];
      const isNew = highlightNodes.has(n.id);
      const size = 12 + Math.sqrt(n.betweenness / betMax) * 32;
      return {
        id: n.id, label: n.short,
        shape: CATEGORY[n.category] || "dot", size,
        color: {
          background: col,
          border: isNew ? "#d4a017" : shade(col, -24),
          highlight: { background: shade(col, 12), border: "#1c1b19" },
          hover: { background: shade(col, 10), border: isNew ? "#d4a017" : shade(col, -30) }
        },
        borderWidth: isNew ? 3.5 : 1.5,
        font: { color: "#2b2a27", size: 12, face: "Inter", strokeWidth: 5, strokeColor: "rgba(250,249,246,.95)" }
      };
    }));

    const seen = new Set();
    const visEdges = new vis.DataSet(s.nodes.length ? s.edges.map((e, i) => {
      const key = e.from < e.to ? e.from + "|" + e.to : e.to + "|" + e.from;
      if (seen.has(key)) return null;
      seen.add(key);
      const isNew = highlightEdges.has(e.from + "|" + e.to + "|" + e.rel) ||
        highlightEdges.has(e.to + "|" + e.from + "|" + e.rel);
      return {
        id: i, from: e.from, to: e.to,
        color: {
          color: e.cross ? "#11806a" : "#cdc9bc",
          highlight: e.cross ? "#11806a" : "#8a877f",
          opacity: isNew ? 1 : (e.cross ? 0.85 : 0.45)
        },
        width: isNew ? 3.5 : (e.cross ? 2.2 : 1),
        dashes: isNew ? false : (e.rel && e.rel.indexOf("convergent") === 0 ? [4, 4] : false),
        smooth: { enabled: true, type: "dynamic", roundness: 0.5 }
      };
    }).filter(Boolean) : []);

    if (net) { net.destroy(); net = null; }
    netEl.innerHTML = "";
    net = new vis.Network(netEl, { nodes: visNodes, edges: visEdges }, {
      autoResize: true,
      layout: { improvedLayout: true },
      physics: {
        solver: "forceAtlas2Based",
        forceAtlas2Based: { gravitationalConstant: -70, centralGravity: 0.014, springLength: 140, springConstant: 0.08, avoidOverlap: 0.8 },
        stabilization: { enabled: true, iterations: 280, fit: true }, minVelocity: 0.6
      },
      interaction: { hover: true, navigationButtons: false, keyboard: false }
    });
    net.once("stabilizationIterationsDone", () => {
      net.setOptions({ physics: false });
      net.fit({ animation: { duration: 500, easingFunction: "easeInOutQuad" } });
    });
    net.on("click", p => {
      if (p.nodes.length) showNode(p.nodes[0]);
      else if (p.edges.length) {
        const edge = s.edges[p.edges[0]];
        if (edge) showEdge(edge.from, edge.to);
      } else defaultPanel(s);
    });
  }

  const panel = document.getElementById("ev-panel");
  function srcList(ids) {
    return "<ul class='srclist'>" + (ids || []).map(id => {
      const s = SOURCES[id]; if (!s) return "";
      return `<li><a href="${s.url}" target="_blank" rel="noopener">${esc(s.label)}</a></li>`;
    }).join("") + "</ul>";
  }

  function defaultPanel(s) {
    const st = s.stats;
    panel.innerHTML = `
      <div class="callout">
        <h5>${s.year} · ${countryTitle()}</h5>
        <p>The network has <b>${st.n}</b> actors and <b>${st.m}</b> documented links. Spectral clustering finds <b>${st.k}</b> communities (eigengap ${(st.eigengap || 0).toFixed(3)}).</p>
        <p>Modularity <i>Q</i> = <b>${st.modularity.toFixed(3)}</b>. ${st.cross > 0 ? `<b>${st.cross}</b> links cross a border.` : "No cross-border links yet at this year."}</p>
        <p class="tiny">Scrub the timeline or press Play. Filter by country to see each national system form.</p>
      </div>`;
  }

  function showNode(id) {
    const s = snap();
    const n = s.nodes.find(x => x.id === id) || nodeById[id];
    if (!n) return;
    const full = nodeById[id];
    const conns = s.edges.filter(e => e.from === id || e.to === id);
    const isNew = highlightNodes.has(id);
    panel.innerHTML = `
      <div class="tagrow">
        <span class="tag country" style="background:${COUNTRY[full.country].color}">${COUNTRY[full.country].label}</span>
        <span class="tag" style="border-color:${COMM_COLORS[n.community % COMM_COLORS.length]}">Group ${n.community}</span>
        ${isNew ? '<span class="tag" style="background:#d4a017;color:#fff;border:0">New ' + s.year + "</span>" : ""}
      </div>
      <h3>${esc(full.label)}</h3>
      <div class="desc">${esc(full.desc)}</div>
      <div class="quickstats">
        <div><span class="qn">${conns.length}</span><span class="ql">active links</span></div>
        <div><span class="qn">${full.since}</span><span class="ql">entered network</span></div>
      </div>
      <h5>Active links (${conns.length})</h5>
      ${conns.map(e => {
        const other = e.from === id ? e.to : e.from;
        const o = nodeById[other];
        return `<div class="conn" data-a="${esc(id)}" data-b="${esc(other)}" style="cursor:pointer">
          <div class="rel">${esc(e.rel)} ${e.cross ? '<span class="x">cross-border</span>' : ""} <span class="tiny">(${e.year})</span></div>
          <div class="who">${esc(o.label)}</div></div>`;
      }).join("") || '<div class="empty">No active links yet.</div>'}
      <h5>Sources</h5>${srcList(full.sources)}`;
    panel.querySelectorAll(".conn[data-a]").forEach(el => {
      el.addEventListener("click", () => showEdge(el.getAttribute("data-a"), el.getAttribute("data-b")));
    });
    if (net) { net.selectNodes([id]); net.focus(id, { scale: 1.15, animation: { duration: 400 } }); }
  }

  function showEdge(a, b) {
    const rels = EDGES.filter(e => (e.from === a && e.to === b) || (e.from === b && e.to === a));
    const A = nodeById[a], B = nodeById[b];
    if (!rels.length) return;
    panel.innerHTML = `
      <h3 style="font-size:17px">${esc(A.short)} ↔ ${esc(B.short)}</h3>
      ${rels.map(e => `<div class="reledge">
        <div class="rel">${esc(e.rel)} <span class="tiny">since ${e.year}</span></div>
        <div class="tagrow" style="margin:6px 0">${e.cross ? '<span class="tag" style="background:var(--cross);color:#fff;border:0">Cross-border</span>' : ""}
        <span class="tag">${e.layer === "policy" ? "Policy" : "Practice"}</span></div>
        <div class="desc">${esc(e.desc)}</div>
        <h5>Sources</h5>${srcList(e.sources)}
      </div>`).join("")}
      <p class="tiny"><a href="#" id="ev-back">← overview</a></p>`;
    document.getElementById("ev-back").addEventListener("click", ev => { ev.preventDefault(); defaultPanel(snap()); });
    if (net) net.selectNodes([a, b]);
  }

  function focusNode(id) {
    showNode(id);
    document.getElementById("network-ev").scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function updateAll() {
    const y = currentYear();
    const s = snap();
    yearReadout.textContent = y;
    document.getElementById("h-year").textContent = y;
    document.getElementById("h-nodes").textContent = s.stats.n;
    document.getElementById("h-edges").textContent = s.stats.m;
    document.getElementById("h-comm").textContent = s.stats.k;
    renderMetrics(s);
    renderEvents(y);
    renderImpact(s);
    renderLegend(s);
    renderGraph(s);
    defaultPanel(s);
    prevSnap = s;
  }

  slider.addEventListener("input", () => {
    yearIdx = parseInt(slider.value, 10);
    updateAll();
  });

  document.getElementById("btn-play").addEventListener("click", () => {
    playing = !playing;
    document.getElementById("btn-play").textContent = playing ? "⏸" : "▶";
    if (playing) {
      playTimer = setInterval(() => {
        if (yearIdx >= TIMELINE.length - 1) {
          playing = false;
          clearInterval(playTimer);
          document.getElementById("btn-play").textContent = "▶";
          return;
        }
        yearIdx++;
        slider.value = yearIdx;
        updateAll();
      }, 900);
    } else clearInterval(playTimer);
  });

  document.getElementById("country-tabs").addEventListener("click", e => {
    const btn = e.target.closest(".ctab");
    if (!btn) return;
    document.querySelectorAll(".ctab").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    countryFilter = btn.getAttribute("data-c");
    updateAll();
  });

  function shade(hex, pct) {
    const f = parseInt(hex.slice(1), 16);
    const t = pct < 0 ? 0 : 255, p = Math.abs(pct) / 100;
    const R = f >> 16, G = (f >> 8) & 0xff, B = f & 0xff;
    const to = c => Math.round((t - c) * p) + c;
    return "#" + (0x1000000 + (to(R) << 16) + (to(G) << 8) + to(B)).toString(16).slice(1);
  }

  updateAll();
})();
