/* ============================================================
   Benelux Euthanasia Network — methods page (plain English)
   Tie types, policy-vs-practice comparison, who-connects-with-whom,
   and a simple "could this be chance?" check — no SNA jargon.
   ============================================================ */
(function () {
  const S = window.SNA;
  if (!S || !window.NAD) { console.error("SNA engine or dataset not available."); return; }
  const { EDGES } = window.NAD;

  const COUNTRY = {
    BE: { color: "#c8553d", label: "Belgium", ab: "BE" },
    LU: { color: "#3d7dc8", label: "Luxembourg", ab: "LU" },
    NL: { color: "#e0892e", label: "Netherlands", ab: "NL" },
    INTL: { color: "#6d5ba5", label: "Cross-national", ab: "Int'l" }
  };
  const esc = s => String(s).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));

  // ---------------- 2 · kinds of connection ----------------
  function tieType(rel) {
    const r = rel.toLowerCase();
    if (/enact|created|empower|amends|interpreted|ruled|shaped reform|applicant before/.test(r)) return "law";
    if (/reports|forwards|refers doubtful|refers physicians|only case referred|complaint about review|relays figures|publishes summaries|archives reports|supplies denominator|uses denominator|hosts|reviewed by/.test(r)) return "admin";
    if (/modelled on|comparable|adopted form|replicated method|compared in|frames legalisation|benchmarks rate|convergent|drug guideline used|requires consultant|defines due-care/.test(r)) return "copy";
    if (/co-authored|consortium|coordinated|researcher with|leads evaluations|designed survey|statutorily evaluates|co-issues drug|co-coordinated/.test(r)) return "research";
    if (/member of|presides|co-chairs|sits on|founded|gave founding impulse|leads|heads|runs|vice-president|board member/.test(r)) return "belong";
    return "other";
  }
  const DISPLAY = {
    law: { name: "Making &amp; judging the law", def: "One actor creates, changes, empowers or rules on another — parliaments, laws and courts." },
    admin: { name: "Reporting &amp; oversight", def: "The routine running of the system: reporting upward, passing on cases, hosting bodies, supplying figures." },
    copy: { name: "Copying &amp; comparing", def: "A country borrows a model, form or method from another — or measures itself against it." },
    research: { name: "Research together", def: "Shared studies, joint projects and co-written guidelines that link researchers across the field." },
    belong: { name: "Belonging &amp; leading", def: "An actor sits on, chairs, founds or belongs to another — including people who bridge official bodies and campaign groups." },
    other: { name: "Other", def: "Connections that don't fit the groups above." }
  };
  const buckets = {};
  EDGES.forEach(e => {
    const t = tieType(e.rel);
    const b = buckets[t] || (buckets[t] = { count: 0, cross: 0, labels: new Set() });
    b.count++; if (e.cross) b.cross++; b.labels.add(e.rel);
  });
  const cbRows = Object.keys(buckets).sort((a, b) => buckets[b].count - buckets[a].count);
  document.querySelector("#tbl-codebook tbody").innerHTML = cbRows.map(t => {
    const b = buckets[t], d = DISPLAY[t] || DISPLAY.other;
    return `<tr>
      <td><span class="actor">${d.name}</span><div class="defn">${d.def}</div></td>
      <td class="num">${b.count}</td>
      <td class="num">${b.cross}</td>
      <td class="raw">${[...b.labels].slice(0, 7).map(l => `<span class="rawlbl">${esc(l)}</span>`).join(" ")}</td>
    </tr>`;
  }).join("");

  // ---------------- 3 · policy vs practice ----------------
  const layers = [
    { name: "All connections", stats: S.subgraphStats(() => true), all: true },
    { name: "Law &amp; policy", stats: S.subgraphStats(e => e.layer === "policy") },
    { name: "Everyday practice", stats: S.subgraphStats(e => e.layer === "practice") }
  ];
  document.querySelector("#tbl-layers tbody").innerHTML = layers.map(L => `
    <tr${L.all ? ' class="hl"' : ''}>
      <td><span class="actor">${L.name}</span></td>
      <td class="num">${L.stats.nodes}</td>
      <td class="num">${L.stats.relations}</td>
      <td class="num">${L.stats.crossRel}</td>
    </tr>`).join("");

  // ---------------- 4a · who connects with whom ----------------
  const order = S.COUNTRIES;
  const mat = S.mixing.mat;
  document.querySelector("#tbl-mix thead").innerHTML =
    `<tr><th></th>${order.map(c => `<th class="num">${COUNTRY[c].ab}</th>`).join("")}</tr>`;
  document.querySelector("#tbl-mix tbody").innerHTML = order.map(a => `
    <tr>
      <th class="rowh"><span class="pill country" style="background:${COUNTRY[a].color}">${COUNTRY[a].ab}</span></th>
      ${order.map(b => {
        const v = mat[a][b];
        return `<td class="num mix${a === b ? " diag" : ""}">${v || "·"}</td>`;
      }).join("")}
    </tr>`).join("");

  const internal = S.mixing.internal, external = S.mixing.external, totalTies = internal + external;
  const withinPct = Math.round(internal / totalTies * 100);
  document.getElementById("ei-box").innerHTML = `
    <div class="eirow"><span>Within a single country</span><b>${internal} of ${totalTies} &nbsp;(${withinPct}%)</b></div>
    <div class="eirow"><span>Across a border</span><b>${external} of ${totalTies} &nbsp;(${100 - withinPct}%)</b></div>
    <p class="tiny">Just under two-thirds of all connections stay inside one country — but more than a third reach across borders.</p>`;

  // ---------------- 4b · chance check (plain) ----------------
  const perm = S.permutationTestEI(8000);
  const toWithin = v => (1 - v) / 2 * 100;                 // EI → within-country %
  const obsWithin = toWithin(perm.obs);
  const randWithin = toWithin(perm.mean);
  drawHist("perm-chart", perm.nullDist.map(toWithin), obsWithin, v => Math.round(v) + "%");

  const tiny = 1 / (perm.R + 1);
  const luck = perm.p <= tiny + 1e-9 ? `fewer than 1 in ${perm.R.toLocaleString()}` : `about 1 in ${Math.round(1 / perm.p).toLocaleString()}`;
  document.getElementById("perm-box").innerHTML = `
    <div class="eirow"><span>Real network — stays within a country</span><b>${Math.round(obsWithin)}%</b></div>
    <div class="eirow"><span>If borders were ignored (random avg.)</span><b>~${Math.round(randWithin)}%</b></div>
    <div class="eirow big"><span>Chance the pattern is a fluke</span><b>${luck}</b></div>
    <p class="tiny">The real network keeps far more connections inside a single country than random shuffling ever produced — so the “stay-at-home” pattern is real, not luck.</p>`;

  document.getElementById("infer-plain").innerHTML =
    `In the real network about <b>${Math.round(obsWithin)}%</b> of connections stay inside one country, against roughly <b>${Math.round(randWithin)}%</b> if links ignored borders entirely. That gap is far too big to be coincidence — the real pattern turned up in ${luck} random re-shufflings. So the three national systems are largely self-contained, while the remaining <b>${100 - withinPct}%</b> of links that do cross borders are exactly where Benelux cooperation happens (shared research, the shared drug guideline, and the right-to-die associations).`;

  // ---------------- tiny SVG histogram ----------------
  function drawHist(elId, data, obs, fmt) {
    fmt = fmt || (v => v.toFixed(2));
    const W = 440, H = 190, padL = 16, padR = 14, padT = 14, padB = 30;
    let min = obs, max = obs;
    for (let i = 0; i < data.length; i++) { if (data[i] < min) min = data[i]; if (data[i] > max) max = data[i]; }
    const span = (max - min) || 1;
    const bins = 36;
    const counts = new Array(bins).fill(0);
    data.forEach(v => { let b = Math.floor((v - min) / span * bins); if (b >= bins) b = bins - 1; if (b < 0) b = 0; counts[b]++; });
    let cmax = 0; counts.forEach(c => { if (c > cmax) cmax = c; }); cmax = cmax || 1;
    const x = v => padL + (v - min) / span * (W - padL - padR);
    const bw = (W - padL - padR) / bins;
    let bars = "";
    for (let i = 0; i < bins; i++) {
      const h = counts[i] / cmax * (H - padT - padB);
      bars += `<rect x="${(padL + i * bw).toFixed(1)}" y="${(H - padB - h).toFixed(1)}" width="${(bw - 0.6).toFixed(1)}" height="${h.toFixed(1)}" fill="#cdc9bc" rx="1"/>`;
    }
    const ox = x(obs);
    const ticks = [min, (min + max) / 2, max].map(t =>
      `<text x="${x(t).toFixed(1)}" y="${H - 9}" font-size="10.5" fill="#8a877f" text-anchor="middle">${fmt(t)}</text>`).join("");
    document.getElementById(elId).innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" class="histsvg" role="img" aria-label="How often random networks stayed within a country">
        <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="#e3e0d6"/>
        ${bars}
        <line x1="${ox.toFixed(1)}" y1="${padT}" x2="${ox.toFixed(1)}" y2="${H - padB}" stroke="#11806a" stroke-width="2.5"/>
        <text x="${(ox - 6).toFixed(1)}" y="${padT + 6}" font-size="11" fill="#11806a" text-anchor="end" font-weight="600">real network: ${fmt(obs)}</text>
        ${ticks}
      </svg>
      <div class="histcap">← random networks (borders ignored) &nbsp;·&nbsp; share of links staying within one country</div>`;
  }
})();
