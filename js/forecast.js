/* ============================================================
   Benelux EAS Network — forecast page
   ============================================================ */
(function () {
  const { NODES, SOURCES, TIMELINE, T_MAX } = window.NAD;
  const FM = window.ForecastModel;
  if (!FM || !window.Temporal) { console.error("Forecast model not loaded"); return; }

  const COUNTRY = {
    BE: { color: "#c8553d", label: "Belgium" },
    LU: { color: "#3d7dc8", label: "Luxembourg" },
    NL: { color: "#e0892e", label: "Netherlands" },
    INTL: { color: "#6d5ba5", label: "Transnational" }
  };
  const COMM_COLORS = ["#2f6f8f", "#c06a2c", "#5b8c5a", "#9c4f96", "#bca13a", "#c2596b", "#3f9e9e", "#7a6f5d", "#8f6f9c", "#6b8f3f"];
  const CATEGORY_SHAPE = { government: "diamond", organization: "dot", patient: "triangle", transnational: "hexagon" };

  const esc = s => String(s).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const nodeById = {}; NODES.forEach(n => (nodeById[n.id] = n));

  let net = null;
  let activeScenario = null;
  let lastSim = null;
  let lastPreds = null;
  let baseSnap = null;

  // populate base year select
  const baseSel = document.getElementById("fc-base");
  [...TIMELINE].reverse().forEach(y => {
    const opt = document.createElement("option");
    opt.value = y;
    opt.textContent = y + (y === T_MAX ? " (latest)" : "");
    baseSel.appendChild(opt);
  });

  function getBaseSnap() {
    return window.Temporal.getCached(parseInt(baseSel.value, 10) || T_MAX, "ALL");
  }

  function runScenario(scenario) {
    activeScenario = scenario;
    baseSnap = getBaseSnap();
    const profile = {
      id: "__fc_" + scenario.id,
      country: scenario.country,
      category: scenario.category,
      layer: scenario.layer,
      label: scenario.label,
      short: scenario.short,
      desc: scenario.desc,
      communityHint: FM.communityHint(scenario.country, baseSnap)
    };

    const preds = FM.predictLinks(profile, baseSnap, { topK: 6, minP: 0.06 });
    lastPreds = preds;
    const sim = FM.simulate(baseSnap, profile, preds, scenario.year);
    lastSim = sim;

    document.getElementById("h-base-y").textContent = baseSnap.year;
    document.getElementById("h-sc-y").textContent = scenario.year;
    document.querySelectorAll(".sc-card").forEach(c => {
      c.classList.toggle("active", c.getAttribute("data-id") === scenario.id);
    });

    renderMetrics(baseSnap, sim, preds);
    renderPredTable(preds);
    renderGraph(sim, profile);
    renderPanel(profile, sim, preds);
    renderLegend(sim);
  }

  function renderMetrics(base, sim, preds) {
    const crossPred = preds.filter(p => p.cross).length;
    document.getElementById("fc-metrics").innerHTML = [
      { n: preds.length, l: "Predicted links", s: "top partners above threshold" },
      { n: crossPred, l: "Cross-border", s: "forecast integration links" },
      { n: (sim.delta.modularity >= 0 ? "+" : "") + sim.delta.modularity.toFixed(3), l: "Δ modularity Q", s: "community fit change" },
      { n: sim.delta.k >= 0 ? "+" + sim.delta.k : sim.delta.k, l: "Δ spectral groups", s: "eigengap structure" },
      { n: sim.stats.cross, l: "Total cross-border", s: "after simulation (" + base.stats.cross + " before)" }
    ].map(m => `<div class="metric"><div class="mn">${m.n}</div><div class="ml">${m.l}</div><div class="ms">${m.s}</div></div>`).join("");
  }

  function renderPredTable(preds) {
    const tbody = document.querySelector("#tbl-forecast tbody");
    if (!preds.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-ev">No partners above probability threshold.</td></tr>';
      return;
    }
    tbody.innerHTML = preds.map((p, i) => {
      const t = p.target;
      return `<tr data-tid="${esc(p.targetId)}" style="cursor:pointer">
        <td>${i + 1}</td>
        <td><span class="actor">${esc(t.label || nodeById[t.id]?.label || t.id)}</span></td>
        <td><span class="pill country" style="background:${COUNTRY[t.country].color}">${COUNTRY[t.country].label}</span></td>
        <td class="num">${(p.prob * 100).toFixed(0)}%</td>
        <td>${esc(p.rel)}${p.cross ? ' <span class="x">cross</span>' : ""}</td>
        <td>${p.layer === "policy" ? "Policy" : "Practice"}</td>
      </tr>`;
    }).join("");
    tbody.querySelectorAll("tr[data-tid]").forEach(tr => {
      tr.addEventListener("click", () => {
        if (net) {
          const id = tr.getAttribute("data-tid");
          net.selectNodes([id]);
          net.focus(id, { scale: 1.1, animation: { duration: 400 } });
        }
      });
    });
  }

  function renderGraph(sim, profile) {
    const el = document.getElementById("network-fc");
    document.getElementById("fc-graph-title").textContent =
      "Simulated " + profile.short + " · entry " + activeScenario.year;

    if (!window.vis) {
      el.innerHTML = '<div class="graph-fallback">Graph library unavailable.</div>';
      return;
    }

    let betMax = 1;
    sim.nodes.forEach(n => { if (n.betweenness > betMax) betMax = n.betweenness; });

    const forecastPairs = new Set(sim.forecastEdges.map(e =>
      e.from + "|" + e.to + "|" + e.to + "|" + e.from));

    const visNodes = new vis.DataSet(sim.nodes.map(n => {
      const isNew = n._virtual;
      const col = isNew ? "#d4a017" : COMM_COLORS[(n.community >= 0 ? n.community : 0) % COMM_COLORS.length];
      const size = isNew ? 28 : 12 + Math.sqrt(n.betweenness / betMax) * 28;
      return {
        id: n.id, label: n.short || nodeById[n.id]?.short || n.id,
        shape: isNew ? "star" : (CATEGORY_SHAPE[n.category] || "dot"),
        size,
        color: {
          background: col,
          border: isNew ? "#a67c00" : shade(col, -22),
          highlight: { background: shade(col, 10), border: "#1c1b19" }
        },
        borderWidth: isNew ? 3 : 1.5,
        font: { size: 12, face: "Inter", strokeWidth: 4, strokeColor: "rgba(250,249,246,.95)" }
      };
    }));

    const visEdges = new vis.DataSet(sim.edges.map((e, i) => {
      const isFc = !!e._forecast;
      return {
        id: i, from: e.from, to: e.to,
        dashes: isFc ? [8, 6] : (e.rel && e.rel.indexOf("convergent") === 0 ? [4, 4] : false),
        color: {
          color: e.cross ? "#11806a" : (isFc ? "#9a6bb0" : "#cdc9bc"),
          opacity: isFc ? 0.95 : 0.55
        },
        width: isFc ? 2.8 : (e.cross ? 2 : 1),
        smooth: { enabled: true, type: "dynamic", roundness: 0.45 }
      };
    }));

    if (net) { net.destroy(); net = null; }
    el.innerHTML = "";
    net = new vis.Network(el, { nodes: visNodes, edges: visEdges }, {
      autoResize: true,
      physics: {
        solver: "forceAtlas2Based",
        forceAtlas2Based: { gravitationalConstant: -65, centralGravity: 0.012, springLength: 135, springConstant: 0.085 },
        stabilization: { iterations: 260, fit: true }
      },
      interaction: { hover: true }
    });
    net.once("stabilizationIterationsDone", () => {
      net.setOptions({ physics: false });
      net.fit({ animation: { duration: 500 } });
    });
    net.on("click", p => {
      if (p.nodes.length) showNodeDetail(p.nodes[0]);
    });
  }

  function renderLegend(sim) {
    const groups = {};
    sim.nodes.filter(n => !n._virtual).forEach(n => {
      groups[n.community] = (groups[n.community] || 0) + 1;
    });
    document.getElementById("fc-legend").innerHTML =
      "<h4>After simulation</h4>" +
      Object.keys(groups).sort((a, b) => groups[b] - groups[a]).slice(0, 6).map(c =>
        `<div class="row"><span class="key"><span class="shape circle" style="background:${COMM_COLORS[c % COMM_COLORS.length]}"></span></span> Group ${c} (${groups[c]})</div>`
      ).join("") +
      "<div class='hint'>★ = scenario actor · dashed = forecast only</div>";
  }

  function renderPanel(profile, sim, preds) {
    const panel = document.getElementById("fc-panel");
    const topBridge = preds.find(p => p.features.btNorm > 0.5);
    const topCross = preds.find(p => p.cross);
    panel.innerHTML = `
      <div class="callout">
        <h5>${esc(profile.label)}</h5>
        <p>${esc(profile.desc)}</p>
        <div class="tagrow" style="margin-top:10px">
          <span class="tag country" style="background:${COUNTRY[profile.country].color}">${COUNTRY[profile.country].label}</span>
          <span class="tag">Entry ${activeScenario.year}</span>
        </div>
      </div>
      <div class="callout" style="margin-top:14px">
        <h5>Structural read-out</h5>
        <p>Most likely attachment: <b>${esc(preds[0]?.target.label || preds[0]?.targetId || "—")}</b> (${preds[0] ? (preds[0].prob * 100).toFixed(0) + "%" : "–"}).</p>
        ${topBridge ? `<p>Primary bridge target: <b>${esc(topBridge.target.short || nodeById[topBridge.targetId]?.short)}</b> — consistent with historical newcomers attaching to high-betweenness actors (LEIF→SCEN, LU law→BE law).</p>` : ""}
        ${topCross ? `<p>Cross-border pressure: link to <b>${esc(topCross.target.short || nodeById[topCross.targetId]?.short)}</b> (${COUNTRY[topCross.target.country].label}).</p>` : ""}
        <p>Modularity shifts by <b>${sim.delta.modularity >= 0 ? "+" : ""}${sim.delta.modularity.toFixed(3)}</b> — ${sim.delta.modularity > 0.02 ? "reinforces existing community structure" : sim.delta.modularity < -0.02 ? "may blur community boundaries" : "minimal community restructuring"}.</p>
      </div>`;
  }

  function showNodeDetail(id) {
    const n = lastSim?.nodes.find(x => x.id === id) || nodeById[id];
    if (!n) return;
    const panel = document.getElementById("fc-panel");
    const isVirtual = n._virtual;
    const pred = lastPreds?.find(p => p.targetId === id);
    panel.innerHTML = `
      <h3>${esc(n.label || nodeById[id]?.label || id)}</h3>
      ${isVirtual ? '<span class="tag" style="background:#d4a017;color:#fff;border:0">Scenario actor</span>' : ""}
      ${pred ? `<p>Forecast partner · ${(pred.prob * 100).toFixed(0)}% · <i>${esc(pred.rel)}</i></p>` : ""}
      <div class="desc">${esc(n.desc || nodeById[id]?.desc || "")}</div>
      <div class="quickstats">
        <div><span class="qn">${n.degree}</span><span class="ql">links in simulation</span></div>
        <div><span class="qn">${n.community}</span><span class="ql">spectral group</span></div>
      </div>`;
  }

  // scenario cards
  const grid = document.getElementById("scenario-grid");
  grid.innerHTML = FM.SCENARIOS.map(s => `
    <button type="button" class="sc-card" data-id="${esc(s.id)}">
      <span class="sc-year">${s.year}</span>
      <span class="sc-title">${esc(s.label)}</span>
      <span class="sc-meta">${COUNTRY[s.country].label} · ${s.layer === "policy" ? "Policy" : "Practice"}</span>
    </button>`).join("");
  grid.querySelectorAll(".sc-card").forEach(btn => {
    btn.addEventListener("click", () => {
      const s = FM.SCENARIOS.find(x => x.id === btn.getAttribute("data-id"));
      if (s) runScenario(s);
    });
  });

  document.getElementById("btn-run-custom").addEventListener("click", () => {
    const label = document.getElementById("fc-label").value.trim() || "Custom actor";
    const short = document.getElementById("fc-short").value.trim() || label.slice(0, 16);
    runScenario({
      id: "custom",
      label, short,
      country: document.getElementById("fc-country").value,
      category: document.getElementById("fc-category").value,
      layer: document.getElementById("fc-layer").value,
      year: parseInt(document.getElementById("fc-year").value, 10) || 2027,
      desc: "User-defined hypothetical actor for structural forecasting."
    });
  });

  baseSel.addEventListener("change", () => {
    if (activeScenario) runScenario(activeScenario);
  });

  // backtest
  const bt = FM.backtest();
  document.getElementById("h-hit5").textContent = bt.summary.precisionAt5;
  document.getElementById("fc-backtest-summary").innerHTML = `
    <h4>Backtest summary</h4>
    <p><b>${bt.summary.actorsTested}</b> historical actors with documented first-year links tested.</p>
    <p>At least one real partner in <b>top 3</b>: <b>${bt.summary.precisionAt3}</b> of cases.</p>
    <p>At least one real partner in <b>top 5</b>: <b>${bt.summary.precisionAt5}</b> of cases.</p>
    <p>Average <b>${bt.summary.avgActualLinks}</b> first-year links per entering actor.</p>
    <p class="tiny">Examples: LEIF (2003) should rank SCEN/KNMG highly; Luxembourg law (2009) should rank Belgian law; EE (2012) should rank NVVE/RTE.</p>`;

  const trend = FM.trendForecast();
  document.getElementById("fc-trend").innerHTML = `
    <h4>Link arrival trend</h4>
    <p>Recent documented link rate ≈ <b>${trend.forecast2026_2030.linksPerYear}</b> per year
    (<b>${trend.forecast2026_2030.crossPerYear}</b> cross-border).</p>
    <ul class="ev-list" style="margin-top:8px">
      ${trend.byPeriod.slice(-4).map(p =>
        `<li><b>${p.period}</b>: ${p.total} links (${p.cross} cross-border)</li>`
      ).join("")}
    </ul>
    <p class="tiny">${esc(trend.forecast2026_2030.note)}</p>`;

  const btBody = document.querySelector("#tbl-backtest tbody");
  const showBt = bt.results.filter(r => r.actualIds.length > 0).sort((a, b) => b.hits - a.hits || b.since - a.since);
  btBody.innerHTML = showBt.slice(0, 18).map(r => {
    const topPred = r.predicted[0];
    const topActual = r.actual[0];
    const hit = r.hits > 0 ? "✓" : "·";
    const example = topPred
      ? `Pred: ${esc(nodeById[topPred.targetId]?.short || topPred.targetId)} · Actual: ${esc(nodeById[topActual?.other]?.short || topActual?.other || "—")}`
      : "—";
    return `<tr>
      <td>${esc(r.node.short)} (${r.since})</td>
      <td class="num">${r.actualIds.length}</td>
      <td class="num">${hit} ${r.hits}/${Math.min(5, r.actualIds.length)}</td>
      <td class="raw">${example}</td>
    </tr>`;
  }).join("");

  function shade(hex, pct) {
    const f = parseInt(hex.slice(1), 16);
    const t = pct < 0 ? 0 : 255, p = Math.abs(pct) / 100;
    const R = f >> 16, G = (f >> 8) & 0xff, B = f & 0xff;
    const to = c => Math.round((t - c) * p) + c;
    return "#" + (0x1000000 + (to(R) << 16) + (to(G) << 8) + to(B)).toString(16).slice(1);
  }

  // default: first scenario
  runScenario(FM.SCENARIOS[0]);
})();
