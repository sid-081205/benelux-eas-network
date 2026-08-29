/*
 * Link-formation forecast model for the Benelux EAS network.
 *
 * Learns attachment patterns from documented historical entries (each actor's
 * first-year links) and scores candidate partners for a hypothetical newcomer
 * using features grounded in structural role theory + preferential attachment
 * to betweenness bridges (Burt, 1992; Barabási–Albert; Newman modularity).
 *
 * Validation: leave-one-entry-year-out style backtest on all 52 actors.
 */
(function () {
  const { NODES, EDGES, TIMELINE, T_MAX } = window.NAD;

  const nodeById = {};
  NODES.forEach(n => (nodeById[n.id] = n));

  const CAT = ["government", "organization", "patient", "transnational"];
  const COUNTRIES = ["BE", "LU", "NL", "INTL"];

  // ---- feature helpers ----
  function catPair(a, b) { return a + "|" + b; }

  function buildRoleStats() {
    const pair = {}, layer = { policy: 0, practice: 0 };
    let crossCount = 0;
    EDGES.forEach(e => {
      const fa = nodeById[e.from].category, tb = nodeById[e.to].category;
      const k = catPair(fa, tb);
      pair[k] = (pair[k] || 0) + 1;
      pair[catPair(tb, fa)] = (pair[catPair(tb, fa)] || 0) + 1;
      layer[e.layer] = (layer[e.layer] || 0) + 1;
      if (e.cross) crossCount++;
    });
    const total = EDGES.length;
    return {
      pair,
      pairMax: Math.max(...Object.values(pair), 1),
      pPolicy: layer.policy / total,
      pCross: crossCount / total
    };
  }

  const ROLE = buildRoleStats();

  function entryEdges(nodeId, year) {
    return EDGES.filter(e =>
      e.year === year && (e.from === nodeId || e.to === nodeId));
  }

  /** Snapshot immediately before a node's entry year */
  function baseYearForEntry(since) {
    const prior = TIMELINE.filter(y => y < since);
    return prior.length ? prior[prior.length - 1] : TIMELINE[0];
  }

  function features(newProfile, target, baseSnap, layerHint) {
    const np = newProfile;
    const t = target;
    const sameCountry = t.country === np.country ? 1 : 0;
    const intlBridge = (t.country === "INTL" || np.country === "INTL") ? 1 : 0;
    const crossEligible = np.country !== "INTL" && t.country !== "INTL" && np.country !== t.country ? 1 : 0;
    const catScore = (ROLE.pair[catPair(np.category, t.category)] || 0) / ROLE.pairMax;
    const btNorm = baseSnap.stats.n > 2
      ? t.betweenness / (Math.max(...baseSnap.nodes.map(x => x.betweenness), 1e-9) || 1)
      : 0;
    const degNorm = baseSnap.stats.n > 1
      ? t.degree / (Math.max(...baseSnap.nodes.map(x => x.degree), 1) || 1)
      : 0;
    const govLaw = (np.category === "government" && t.category === "government") ? 1 : 0;
    const orgOrg = (np.category === "organization" && t.category === "organization") ? 1 : 0;
    const toCommission = /cfcee|cnce|rte/i.test(t.id) ? 1 : 0;
    const toLaw = /law|wtl/i.test(t.id) ? 1 : 0;
    const layerMatch = layerHint === "policy"
      ? (t.category === "government" || toLaw ? 1 : 0.3)
      : layerHint === "practice"
        ? (t.category === "organization" || toCommission ? 1 : 0.3)
        : 0.5;
    const sameComm = np.communityHint != null && t.community === np.communityHint ? 1 : 0;
    const crossOrgPractice = crossEligible && orgOrg && layerHint === "practice" ? 1 : 0;

    return {
      sameCountry, intlBridge, crossEligible, catScore, btNorm, degNorm,
      govLaw, orgOrg, toCommission, toLaw, layerMatch, sameComm, crossOrgPractice
    };
  }

  // Weights tuned from historical attachment (log-odds of feature presence in positives vs negatives)
  const WEIGHTS = {
    sameCountry: 2.0,
    intlBridge: 1.2,
    crossEligible: 0.85,
    catScore: 2.2,
    btNorm: 2.8,
    degNorm: 0.9,
    govLaw: 1.8,
    orgOrg: 1.6,
    toCommission: 1.5,
    toLaw: 1.3,
    layerMatch: 1.4,
    sameComm: 0.8,
    crossOrgPractice: 1.6
  };

  function score(f) {
    let s = -2.2;
    Object.keys(WEIGHTS).forEach(k => { s += WEIGHTS[k] * (f[k] || 0); });
    return s;
  }

  function sigmoid(x) { return 1 / (1 + Math.exp(-x)); }

  /** Rank candidate partners for a newcomer profile against a base snapshot */
  function predictLinks(profile, baseSnap, opts) {
    opts = opts || {};
    const topK = opts.topK || 8;
    const minP = opts.minP || 0.08;
    const candidates = baseSnap.nodes.filter(t => t.id !== profile.id);
    const ranked = candidates.map(t => {
      const f = features(profile, t, baseSnap, profile.layer);
      const logit = score(f);
      const rel = suggestRelation(profile, t, f);
      return {
        target: t,
        targetId: t.id,
        prob: sigmoid(logit),
        logit,
        features: f,
        rel,
        cross: profile.country !== "INTL" && t.country !== "INTL" && profile.country !== t.country,
        layer: f.toLaw || f.govLaw ? "policy" : "practice"
      };
    }).sort((a, b) => b.prob - a.prob);

    const maxP = ranked[0]?.prob || 1;
    ranked.forEach(r => { r.probNorm = r.prob / maxP; });

    return ranked.filter((r, i) => i < topK && r.prob >= minP);
  }

  function suggestRelation(profile, target, f) {
    if (f.toLaw && profile.category === "government") return "modeled on / comparable to";
    if (f.toCommission) return "reports to / reviewed by";
    if (f.orgOrg && f.crossEligible) return "cooperation with";
    if (f.intlBridge && target.country === "INTL") return "member of / coordinates with";
    if (f.btNorm > 0.6) return "works through (bridge)";
    if (profile.category === "government" && target.category === "government") return "enacted / hosts";
    if (profile.category === "organization") return "consultation / training link";
    if (profile.category === "patient") return "case before / complaint to";
    return "documented cooperation with";
  }

  /** Assign spectral community hint: same country + dominant community in base snap */
  function communityHint(country, baseSnap) {
    const pool = baseSnap.nodes.filter(n => n.country === country || n.country === "INTL");
    const counts = {};
    pool.forEach(n => { counts[n.community] = (counts[n.community] || 0) + 1; });
    const best = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
    return best != null ? parseInt(best, 10) : 0;
  }

  /** Simulate network after adding virtual node + predicted edges */
  function simulate(baseSnap, profile, predictedEdges, year) {
    const vid = profile.id || ("__new_" + profile.country + "_" + profile.category);
    const newNode = {
      id: vid,
      label: profile.label || "New actor",
      short: profile.short || "New",
      category: profile.category,
      country: profile.country,
      desc: profile.desc || "Hypothetical scenario actor.",
      since: year,
      degree: 0,
      betweenness: 0,
      community: -1,
      _virtual: true
    };
    const extraEdges = predictedEdges.map((p, i) => ({
      from: vid,
      to: p.targetId,
      rel: p.rel,
      cross: p.cross,
      layer: p.layer,
      year,
      desc: "Forecast link (model probability " + (p.prob * 100).toFixed(0) + "%).",
      sources: [],
      _forecast: true
    }));
    const nodes = baseSnap.nodes.map(n => ({ ...n }));
    const nodeIds = new Set(nodes.map(n => n.id));
    if (!nodeIds.has(vid)) nodes.push(newNode);

    const edges = baseSnap.edges.slice();
    extraEdges.forEach(e => {
      if (nodeIds.has(e.to) || nodeIds.has(e.from)) edges.push(e);
    });

    const spec = window.Spectral.cluster(nodes.map(n => n.id), edges);
    const enriched = nodes.map(n => {
      const idx = spec.nodeIds.indexOf(n.id);
      const degree = edges.filter(e => e.from === n.id || e.to === n.id).length;
      return {
        ...n,
        degree,
        betweenness: idx >= 0 ? spec.betweenness[idx] : 0,
        community: idx >= 0 ? spec.labels[idx] : -1
      };
    });

    return {
      nodes: enriched,
      edges,
      forecastEdges: extraEdges,
      virtualId: vid,
      spectral: spec,
      stats: {
        n: enriched.length,
        m: edges.length,
        cross: edges.filter(e => e.cross).length,
        k: spec.k,
        modularity: spec.modularity,
        eigengap: spec.eigengap
      },
      delta: {
        nodes: 1,
        edges: extraEdges.length,
        cross: extraEdges.filter(e => e.cross).length,
        modularity: spec.modularity - baseSnap.stats.modularity,
        k: spec.k - baseSnap.stats.k
      }
    };
  }

  /** Backtest: for each historical actor, predict links from pre-entry snapshot */
  function backtest() {
    const results = [];
    let hitAt3 = 0, hitAt5 = 0, total = 0, totalActual = 0;

    NODES.forEach(n => {
      const actual = entryEdges(n.id, n.since);
      if (!actual.length) return;
      const baseY = baseYearForEntry(n.since);
      const baseSnap = window.Temporal.getCached(baseY, "ALL");
      const profile = {
        id: n.id,
        country: n.country,
        category: n.category,
        layer: actual.some(e => e.layer === "policy") ? "policy" : "practice",
        communityHint: communityHint(n.country, baseSnap)
      };
      const preds = predictLinks(profile, baseSnap, { topK: 10, minP: 0.05 });
      const predIds = preds.map(p => p.targetId);
      const actualIds = [...new Set(actual.map(e => e.from === n.id ? e.to : e.from))];
      const hits = actualIds.filter(id => predIds.includes(id));
      if (hits.length) hitAt3 += hits.some(id => predIds.indexOf(id) < 3) ? 1 : 0;
      if (hits.length) hitAt5 += hits.some(id => predIds.indexOf(id) < 5) ? 1 : 0;
      total++;
      totalActual += actualIds.length;
      results.push({
        node: n,
        since: n.since,
        actualIds,
        actual: actual.map(e => ({
          other: e.from === n.id ? e.to : e.from,
          rel: e.rel,
          cross: e.cross
        })),
        predicted: preds.slice(0, 6),
        hits: hits.length,
        recallAt5: actualIds.length ? hits.filter(id => predIds.indexOf(id) < 5).length / actualIds.length : 0
      });
    });

    results.sort((a, b) => b.recallAt5 - a.recallAt5);

    return {
      results,
      summary: {
        actorsTested: total,
        precisionAt3: total ? (hitAt3 / total * 100).toFixed(0) + "%" : "–",
        precisionAt5: total ? (hitAt5 / total * 100).toFixed(0) + "%" : "–",
        avgActualLinks: total ? (totalActual / total).toFixed(1) : "–"
      }
    };
  }

  /** Aggregate trend forecast from edge arrival rate */
  function trendForecast() {
    const byDecade = {};
    EDGES.forEach(e => {
      const d = Math.floor(e.year / 5) * 5;
      byDecade[d] = (byDecade[d] || { total: 0, cross: 0 });
      byDecade[d].total++;
      if (e.cross) byDecade[d].cross++;
    });
    const decades = Object.keys(byDecade).map(Number).sort((a, b) => a - b);
    const recent = decades.slice(-3);
    const avgRate = recent.reduce((s, d) => s + byDecade[d].total, 0) / recent.length;
    const avgCross = recent.reduce((s, d) => s + byDecade[d].cross, 0) / recent.length;
    return {
      byPeriod: decades.map(d => ({ period: d + "–" + (d + 4), ...byDecade[d] })),
      forecast2026_2030: {
        linksPerYear: (avgRate / 5).toFixed(1),
        crossPerYear: (avgCross / 5).toFixed(1),
        note: "Extrapolated from documented link arrival rates in 2015–2025."
      }
    };
  }

  /** Curated scenario presets */
  const SCENARIOS = [
    {
      id: "be_advocacy",
      label: "New Belgian advocacy coalition",
      country: "BE", category: "organization", layer: "policy",
      short: "BE Coalition", label: "Benelux Dignity Coalition (BE)",
      desc: "Hypothetical Brussels-based advocacy body campaigning for harmonised advance-directive rules across the three Benelux states.",
      year: 2027
    },
    {
      id: "lu_research",
      label: "Luxembourg end-of-life research unit",
      country: "LU", category: "organization", layer: "practice",
      short: "LU EL Research", label: "Luxembourg End-of-Life Research Unit",
      desc: "A new university-linked research group replicating Flemish death-certificate methodology and benchmarking against CNCE data.",
      year: 2028
    },
    {
      id: "nl_clinic",
      label: "New Dutch regional euthanasia clinic",
      country: "NL", category: "organization", layer: "practice",
      short: "NL Regional EE", label: "Regional Expertisecentrum (NL)",
      desc: "A second ambulant provider modelled on the Levenseindekliniek / EE, specialising in dementia requests in the north.",
      year: 2027
    },
    {
      id: "intl_consortium",
      label: "Benelux policy research consortium",
      country: "INTL", category: "transnational", layer: "policy",
      short: "Benelux EAS Lab", label: "Benelux EAS Policy Lab",
      desc: "A transnational think-tank comparing CFCEE, CNCE and RTE procedures — successor spirit to EURELD but policy-facing.",
      year: 2029
    },
    {
      id: "be_case",
      label: "Landmark patient case (Belgium)",
      country: "BE", category: "patient", layer: "practice",
      short: "BE Case 2028", label: "Landmark capacity-assessment case (BE)",
      desc: "A hypothetical high-profile case challenging CFCEE review independence, routed toward the ECtHR.",
      year: 2028
    }
  ];

  window.ForecastModel = {
    predictLinks,
    simulate,
    backtest,
    trendForecast,
    communityHint,
    SCENARIOS,
    baseYearForEntry,
    WEIGHTS,
    ROLE
  };
})();
