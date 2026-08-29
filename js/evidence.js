/* ============================================================
   Benelux Euthanasia Network — evidence tables
   ============================================================ */
(function () {
  const { SOURCES, NODES, EDGES } = window.NAD;

  const COUNTRY = {
    BE:   { color: "#c8553d", label: "Belgium",       short: "BE" },
    LU:   { color: "#3d7dc8", label: "Luxembourg",    short: "LU" },
    NL:   { color: "#e0892e", label: "Netherlands",   short: "NL" },
    INTL: { color: "#6d5ba5", label: "Transnational", short: "INTL" }
  };
  const CAT = {
    government: "Government / law", organization: "Organization / person",
    patient: "Patient / case", transnational: "Transnational"
  };

  const nodeById = {};
  NODES.forEach(n => (nodeById[n.id] = n));

  // number the sources in declaration order for [n] references
  const srcOrder = Object.keys(SOURCES);
  const srcNum = {};
  srcOrder.forEach((id, i) => (srcNum[id] = i + 1));

  // ---- helpers ----
  const esc = s => String(s).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  function countryPill(code) {
    const c = COUNTRY[code];
    return `<span class="pill country" style="background:${c.color}">${c.label}</span>`;
  }
  function actorCell(id) {
    const n = nodeById[id];
    return `<span class="actor">${esc(n.label)}</span><br><span class="pill country" style="background:${COUNTRY[n.country].color};margin-top:4px;display:inline-block">${COUNTRY[n.country].label}</span>`;
  }
  function srcCell(ids) {
    return `<div class="src-cell">` + ids.map(id => {
      const s = SOURCES[id];
      if (!s) return "";
      return `<a href="${s.url}" target="_blank" rel="noopener"><span class="num">[${srcNum[id]}]</span> ${esc(s.label)}</a>`;
    }).join("") + `</div>`;
  }

  // ---- hero / meta ----
  const crossEdges = EDGES.filter(e => e.cross);
  document.getElementById("m-cross").textContent = crossEdges.length;
  document.getElementById("m-edges").textContent = EDGES.length;
  document.getElementById("m-nodes").textContent = NODES.length;
  document.getElementById("m-sources").textContent = srcOrder.length;

  // ===================== 1 · CROSS-BORDER TABLE =====================
  const crossBody = document.querySelector("#tbl-cross tbody");
  function renderCross(rows) {
    crossBody.innerHTML = rows.map(e => {
      const a = nodeById[e.from], b = nodeById[e.to];
      return `<tr>
        <td>${actorCell(e.from)}</td>
        <td class="rel-cell">${esc(e.rel)} →</td>
        <td>${actorCell(e.to)}</td>
        <td><span class="pill layer">${e.layer === "policy" ? "Policy" : "Practice"}</span></td>
        <td>${esc(e.desc)}<div style="margin-top:8px">${srcCell(e.sources)}</div></td>
      </tr>`;
    }).join("");
  }
  renderCross(crossEdges);
  makeSortable("tbl-cross", crossEdges.slice(), renderCross, sortKeyFor);

  // ===================== 2 · FULL LEDGER =====================
  const allBody = document.querySelector("#tbl-all tbody");
  let ledgerRows = EDGES.slice();
  function renderAll(rows) {
    allBody.innerHTML = rows.map(e => {
      return `<tr>
        <td>${actorCell(e.from)}</td>
        <td class="rel-cell">${esc(e.rel)} →</td>
        <td>${actorCell(e.to)}</td>
        <td>${e.cross ? '<span class="pill cross">Cross-border</span>' : '<span class="pill cat">Within-country</span>'}</td>
        <td><span class="pill layer">${e.layer === "policy" ? "Policy" : "Practice"}</span></td>
        <td>${esc(e.desc)}<div style="margin-top:8px">${srcCell(e.sources)}</div></td>
      </tr>`;
    }).join("");
    document.getElementById("ledger-count").textContent = `Showing ${rows.length} of ${EDGES.length} connections.`;
  }
  renderAll(ledgerRows);
  makeSortable("tbl-all", () => ledgerRows, renderAll, sortKeyFor);

  document.getElementById("ledger-search").addEventListener("input", e => {
    const q = e.target.value.trim().toLowerCase();
    ledgerRows = EDGES.filter(ed => {
      if (!q) return true;
      const a = nodeById[ed.from].label.toLowerCase(), b = nodeById[ed.to].label.toLowerCase();
      return a.includes(q) || b.includes(q) || ed.rel.toLowerCase().includes(q) || ed.desc.toLowerCase().includes(q);
    });
    renderAll(ledgerRows);
  });

  // ===================== 3 · ACTOR DIRECTORY =====================
  const actorBody = document.querySelector("#tbl-actors tbody");
  let actorRows = NODES.slice();
  function renderActors(rows) {
    actorBody.innerHTML = rows.map(n => {
      return `<tr>
        <td><span class="actor">${esc(n.label)}</span></td>
        <td>${countryPill(n.country)}</td>
        <td><span class="pill cat">${CAT[n.category]}</span></td>
        <td>${esc(n.desc)}</td>
        <td>${srcCell(n.sources)}</td>
      </tr>`;
    }).join("");
  }
  renderActors(actorRows);
  makeSortable("tbl-actors", () => actorRows, renderActors, (k, n) => {
    if (k === "label") return n.label.toLowerCase();
    if (k === "country") return n.country;
    if (k === "category") return n.category;
    return "";
  });
  document.getElementById("actor-search").addEventListener("input", e => {
    const q = e.target.value.trim().toLowerCase();
    actorRows = NODES.filter(n => !q || n.label.toLowerCase().includes(q) || n.desc.toLowerCase().includes(q) || COUNTRY[n.country].label.toLowerCase().includes(q));
    renderActors(actorRows);
  });

  // ===================== 4 · BIBLIOGRAPHY =====================
  document.getElementById("biblio").innerHTML = srcOrder.map(id => {
    const s = SOURCES[id];
    return `<div class="ref" id="ref-${srcNum[id]}"><span class="rid">[${srcNum[id]}]</span><a href="${s.url}" target="_blank" rel="noopener">${esc(s.label)}</a></div>`;
  }).join("");

  // ===================== sorting util =====================
  function sortKeyFor(k, e) {
    if (k === "from") return nodeById[e.from].label.toLowerCase();
    if (k === "to") return nodeById[e.to].label.toLowerCase();
    if (k === "rel") return e.rel.toLowerCase();
    if (k === "layer") return e.layer;
    if (k === "cross") return e.cross ? "0" : "1";
    return "";
  }
  function makeSortable(tableId, rowsOrGetter, render, keyFn) {
    const table = document.getElementById(tableId);
    const ths = table.querySelectorAll("thead th[data-k]");
    const dir = {};
    ths.forEach(th => {
      th.addEventListener("click", () => {
        const k = th.getAttribute("data-k");
        dir[k] = !dir[k];
        const rows = (typeof rowsOrGetter === "function" ? rowsOrGetter() : rowsOrGetter).slice();
        rows.sort((a, b) => {
          const ka = keyFn(k, a), kb = keyFn(k, b);
          return (ka < kb ? -1 : ka > kb ? 1 : 0) * (dir[k] ? 1 : -1);
        });
        render(rows);
      });
    });
  }
})();
