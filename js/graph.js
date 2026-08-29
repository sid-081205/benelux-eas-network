/* ============================================================
   Benelux Euthanasia Network — interactive graph (vis-network)
   ============================================================ */
(function () {
  const { SOURCES, NODES, EDGES } = window.NAD;

  const COUNTRY = {
    BE:   { color: "#c8553d", label: "Belgium" },
    LU:   { color: "#3d7dc8", label: "Luxembourg" },
    NL:   { color: "#e0892e", label: "Netherlands" },
    INTL: { color: "#6d5ba5", label: "Transnational" }
  };
  const CATEGORY = {
    government:    { shape: "diamond",  label: "Government / law" },
    organization: { shape: "dot",      label: "Organization / person" },
    patient:      { shape: "triangle", label: "Patient / case" },
    transnational:{ shape: "hexagon",  label: "Transnational" }
  };
  const CROSS = "#11806a";

  // ---- index helpers ----
  const nodeById = {};
  NODES.forEach(n => (nodeById[n.id] = n));
  const srcById = id => SOURCES[id];

  // degree (for sizing) + adjacency (for panel)
  const degree = {}, adj = {};
  NODES.forEach(n => { degree[n.id] = 0; adj[n.id] = []; });
  EDGES.forEach((e, i) => {
    degree[e.from]++; degree[e.to]++;
    adj[e.from].push({ e, i, other: e.to, dir: "out" });
    adj[e.to].push({ e, i, other: e.from, dir: "in" });
  });

  // ---- build vis datasets ----
  const visNodes = new vis.DataSet(NODES.map(n => {
    const c = COUNTRY[n.country].color;
    const deg = degree[n.id];
    const size = Math.max(11, Math.min(30, 9 + deg * 2.2));
    return {
      id: n.id,
      label: n.short,
      title: undefined, // we use a custom panel instead of tooltips
      shape: CATEGORY[n.category].shape,
      size: size,
      color: {
        background: c,
        border: shade(c, -22),
        highlight: { background: shade(c, 12), border: "#1c1b19" },
        hover: { background: shade(c, 10), border: shade(c, -30) }
      },
      font: { color: "#2b2a27", size: 13, face: "Inter", strokeWidth: 4, strokeColor: "rgba(250,249,246,.92)", vadjust: 0 },
      borderWidth: n.category === "patient" ? 1 : 1.5,
      _cat: n.category, _country: n.country
    };
  }));

  const visEdges = new vis.DataSet(EDGES.map((e, i) => {
    const isCross = !!e.cross;
    return {
      id: i,
      from: e.from, to: e.to,
      label: isCross ? e.rel : undefined,
      _rel: e.rel, _cross: isCross, _layer: e.layer,
      arrows: { to: { enabled: true, scaleFactor: 0.55, type: "arrow" } },
      color: {
        color: isCross ? CROSS : "#c8c4b7",
        highlight: isCross ? CROSS : "#8a877f",
        hover: isCross ? CROSS : "#8a877f",
        opacity: isCross ? 0.95 : 0.7
      },
      width: isCross ? 2.4 : 1,
      smooth: { enabled: true, type: "dynamic", roundness: 0.5 },
      font: {
        color: isCross ? CROSS : "#7d7a71", size: 11.5, face: "Inter", strokeWidth: 5,
        strokeColor: "rgba(255,255,255,.95)", align: "horizontal"
      },
      dashes: e.rel && (e.rel.indexOf("convergent") === 0) ? [4, 4] : false
    };
  }));

  // ---- network ----
  const container = document.getElementById("network");
  const data = { nodes: visNodes, edges: visEdges };
  const options = {
    autoResize: true,
    physics: {
      solver: "forceAtlas2Based",
      forceAtlas2Based: { gravitationalConstant: -52, centralGravity: 0.012, springLength: 130, springConstant: 0.08, avoidOverlap: 0.6 },
      stabilization: { iterations: 350, updateInterval: 25 },
      minVelocity: 0.5
    },
    interaction: { hover: true, tooltipDelay: 100000, navigationButtons: false, keyboard: false, multiselect: false },
    nodes: { scaling: { min: 11, max: 30 } },
    edges: { selectionWidth: 1.6 }
  };
  const net = new vis.Network(container, data, options);

  // freeze physics once stabilized for a calm canvas
  net.once("stabilizationIterationsDone", () => net.setOptions({ physics: false }));

  // ---- panel ----
  const panel = document.getElementById("panel");

  function countryTag(country) {
    const c = COUNTRY[country];
    return `<span class="tag country" style="background:${c.color}">${c.label}</span>`;
  }
  function srcLines(ids) {
    return `<ul class="srclist">` + ids.map(id => {
      const s = srcById(id);
      if (!s) return "";
      return `<li><a href="${s.url}" target="_blank" rel="noopener">${escapeHtml(s.label)}</a></li>`;
    }).join("") + `</ul>`;
  }

  function showNode(id) {
    const n = nodeById[id];
    if (!n) return;
    const conns = adj[id].slice().sort((a, b) => (b.e.cross === true) - (a.e.cross === true));
    const connHtml = conns.map(({ e, other, dir }) => {
      const o = nodeById[other];
      const arrow = dir === "out" ? "→" : "←";
      return `<div class="conn" data-edge="${EDGES.indexOf(e)}" style="cursor:pointer">
        <div class="rel">${escapeHtml(e.rel)} <span class="arrow">${arrow}</span> ${e.cross ? '<span class="x">cross-border</span>' : ''}</div>
        <div class="who">${escapeHtml(o.label)} · ${COUNTRY[o.country].label}</div>
      </div>`;
    }).join("");

    panel.innerHTML = `
      <div class="tagrow">
        ${countryTag(n.country)}
        <span class="tag">${CATEGORY[n.category].label}</span>
      </div>
      <h3>${escapeHtml(n.label)}</h3>
      <div class="desc">${escapeHtml(n.desc)}</div>
      <h5>Sources for this actor</h5>
      ${srcLines(n.sources)}
      <h5>Connections (${conns.length})</h5>
      ${connHtml || '<div class="empty">No links recorded.</div>'}
    `;
    panel.querySelectorAll(".conn[data-edge]").forEach(el => {
      el.addEventListener("click", () => {
        const ei = +el.getAttribute("data-edge");
        net.selectEdges([ei]); showEdge(ei);
      });
    });
  }

  function showEdge(i) {
    const e = EDGES[i];
    if (!e) return;
    const a = nodeById[e.from], b = nodeById[e.to];
    panel.innerHTML = `
      <div class="tagrow">
        ${e.cross ? '<span class="tag" style="background:var(--cross);color:#fff;border:0">Cross-border</span>' : '<span class="tag">Within-country</span>'}
        <span class="tag">${e.layer === "policy" ? "Policy" : "Practice / implementation"}</span>
      </div>
      <h3 style="font-size:18px">${escapeHtml(a.label)} <span style="color:var(--cross)">→</span> ${escapeHtml(b.label)}</h3>
      <div class="tagrow">${countryTag(a.country)} <span style="color:var(--muted);align-self:center">${escapeHtml(e.rel)}</span> ${countryTag(b.country)}</div>
      <div class="desc">${escapeHtml(e.desc)}</div>
      <h5>Source${e.sources.length > 1 ? "s" : ""} proving this link</h5>
      ${srcLines(e.sources)}
    `;
  }

  net.on("click", params => {
    if (params.nodes.length) { showNode(params.nodes[0]); history.replaceState(null, "", "#node=" + params.nodes[0]); }
    else if (params.edges.length) { showEdge(params.edges[0]); }
  });

  // deep link: #node=<id> opens that actor's panel on load (shareable links)
  function openFromHash() {
    const m = /#node=([\w-]+)/.exec(location.hash || "");
    if (m && nodeById[m[1]]) {
      net.selectNodes([m[1]]);
      net.focus(m[1], { scale: 1.1, animation: { duration: 600, easingFunction: "easeInOutQuad" } });
      showNode(m[1]);
    }
  }
  net.once("stabilizationIterationsDone", openFromHash);
  window.addEventListener("hashchange", openFromHash);

  // ---- filters ----
  const state = {
    countries: new Set(["BE", "LU", "NL", "INTL"]),
    cats: new Set(["government", "organization", "patient", "transnational"]),
    crossOnly: false,
    allLabels: false
  };

  const toolbar = document.getElementById("toolbar");
  const chipWrap = document.createElement("div");
  chipWrap.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;align-items:center";
  toolbar.insertBefore(chipWrap, toolbar.firstChild);

  Object.keys(COUNTRY).forEach(code => {
    const c = COUNTRY[code];
    const chip = mkChip(`<span class="sw" style="background:${c.color}"></span>${c.label}`, true);
    chip.addEventListener("click", () => { toggleSet(state.countries, code, chip); applyFilters(); });
    chip.dataset.k = code; chipWrap.appendChild(chip);
  });
  const sep0 = document.createElement("span"); sep0.style.cssText = "width:1px;height:18px;background:var(--line-strong);margin:0 2px"; chipWrap.appendChild(sep0);
  Object.keys(CATEGORY).forEach(cat => {
    const chip = mkChip(CATEGORY[cat].label.split(" /")[0], true);
    chip.addEventListener("click", () => { toggleSet(state.cats, cat, chip); applyFilters(); });
    chipWrap.appendChild(chip);
  });
  const sep = document.createElement("span"); sep.style.cssText = "width:1px;height:18px;background:var(--line-strong);margin:0 2px"; chipWrap.appendChild(sep);
  const crossChip = mkChip("Cross-border only", false); crossChip.classList.add("toggle");
  crossChip.addEventListener("click", () => { state.crossOnly = !state.crossOnly; crossChip.classList.toggle("on", state.crossOnly); applyFilters(); });
  chipWrap.appendChild(crossChip);
  const lblChip = mkChip("All edge labels", false); lblChip.classList.add("toggle");
  lblChip.addEventListener("click", () => { state.allLabels = !state.allLabels; lblChip.classList.toggle("on", state.allLabels); applyLabels(); });
  chipWrap.appendChild(lblChip);

  function mkChip(html, on) {
    const c = document.createElement("span");
    c.className = "chip" + (on ? "" : "");
    c.innerHTML = html;
    return c;
  }
  function toggleSet(set, key, chip) {
    if (set.has(key)) { set.delete(key); chip.classList.add("off"); }
    else { set.add(key); chip.classList.remove("off"); }
  }

  function nodeVisible(n) {
    return state.countries.has(n.country) && state.cats.has(n.category);
  }
  function applyFilters() {
    // determine visible nodes
    const vis_ = {};
    NODES.forEach(n => { vis_[n.id] = nodeVisible(n); });

    // edges: visible if both endpoints visible (and crossOnly if toggled)
    const edgeUpdates = EDGES.map((e, i) => {
      let show = vis_[e.from] && vis_[e.to];
      if (state.crossOnly && !e.cross) show = false;
      return { id: i, hidden: !show };
    });
    visEdges.update(edgeUpdates);

    // if crossOnly, hide nodes with no visible cross edge
    let nodeUpdates;
    if (state.crossOnly) {
      const keep = new Set();
      EDGES.forEach(e => { if (e.cross && vis_[e.from] && vis_[e.to]) { keep.add(e.from); keep.add(e.to); } });
      nodeUpdates = NODES.map(n => ({ id: n.id, hidden: !(vis_[n.id] && keep.has(n.id)) }));
    } else {
      nodeUpdates = NODES.map(n => ({ id: n.id, hidden: !vis_[n.id] }));
    }
    visNodes.update(nodeUpdates);
  }

  function applyLabels() {
    visEdges.update(EDGES.map((e, i) => ({ id: i, label: (e.cross || state.allLabels) ? e.rel : undefined })));
  }

  // ---- search ----
  const search = document.getElementById("search");
  search.addEventListener("input", () => {
    const q = search.value.trim().toLowerCase();
    if (!q) return;
    const hit = NODES.find(n => n.label.toLowerCase().includes(q) || n.short.toLowerCase().includes(q));
    if (hit) {
      net.selectNodes([hit.id]);
      net.focus(hit.id, { scale: 1.15, animation: { duration: 500, easingFunction: "easeInOutQuad" } });
      showNode(hit.id);
    }
  });
  search.addEventListener("keydown", e => {
    if (e.key === "Enter") {
      const q = search.value.trim().toLowerCase();
      const hit = NODES.find(n => n.label.toLowerCase().includes(q) || n.short.toLowerCase().includes(q));
      if (hit) { net.selectNodes([hit.id]); net.focus(hit.id, { scale: 1.2, animation: true }); showNode(hit.id); }
    }
  });

  // ---- stats strip + hero meta ----
  const crossCount = EDGES.filter(e => e.cross).length;
  const srcCount = Object.keys(SOURCES).length;
  document.getElementById("m-nodes").textContent = NODES.length;
  document.getElementById("m-edges").textContent = EDGES.length;
  document.getElementById("m-cross").textContent = crossCount;
  document.getElementById("m-sources").textContent = srcCount;

  const policyN = EDGES.filter(e => e.layer === "policy").length;
  const practiceN = EDGES.filter(e => e.layer === "practice").length;
  const stats = [
    { n: NODES.length, l: "Actors mapped (gov · org · patient · transnational)" },
    { n: crossCount, l: "Verified cross-border connections" },
    { n: policyN + " / " + practiceN, l: "Policy / practice links" },
    { n: srcCount, l: "Distinct cited sources" }
  ];
  document.getElementById("stats").innerHTML = stats.map(s =>
    `<div class="stat"><div class="n">${s.n}</div><div class="l">${s.l}</div></div>`).join("");

  // ---- utils ----
  function shade(hex, pct) {
    const f = parseInt(hex.slice(1), 16);
    const t = pct < 0 ? 0 : 255, p = Math.abs(pct) / 100;
    const R = f >> 16, G = (f >> 8) & 0xff, B = f & 0xff;
    const to = c => Math.round((t - c) * p) + c;
    return "#" + (0x1000000 + (to(R) << 16) + (to(G) << 8) + to(B)).toString(16).slice(1);
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }
})();
