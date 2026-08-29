# Benelux Euthanasia Network

A two-page, static website mapping the **policy and implementation network** of euthanasia and assisted suicide (EAS) across **Belgium, Luxembourg and the Netherlands** — governments, review commissions, advocacy organisations, clinicians, patients/landmark cases, and transnational bodies — with **every connection traced to a named, verifiable source**.

## Pages

- **`index.html` — Interactive network graph.** Force-directed map (vis-network). Nodes are colour-coded by **country** (fill) and shaped by **actor category**. Cross-border links are drawn in **teal** with relationship labels. Click any node or edge to open a side panel with the description and the citation(s) behind it. Filter by country/category, toggle *cross-border only* or *all edge labels*, and search. Deep links: `index.html#node=<id>`.
- **`analysis.html` — Structural analysis (plain English).** Reads the network with a few intuitive numbers, all recomputed live in the browser: how many actors and connections there are, how many cross a border, the average links per actor, and the **groups** the data falls into. The graph is re-drawn with *colour = group* and *size = how much of a “bridge” an actor is* (betweenness). **Click a dot** for an actor and its links; **click a line** for the documented relationship and its source. Includes a sortable actor ranking (connections + bridging role).
- **`methods.html` — Methods (plain English).** Explains, simply: who/what was included, the **kinds of connection** recorded, how **law-and-policy** links compare with **everyday-practice** links, and the core cooperation question — *do actors stick to their own country or work across borders?* — answered with a who-connects-with-whom table and a simple **“could this be chance?” check** (random re-shuffling) drawn as a histogram. Deliberately avoids heavy statistical jargon.
- **`evidence.html` — Evidence & sources.** Four sortable/searchable tables: (1) cross-border connections, (2) the full connection ledger, (3) the actor directory, (4) a numbered source bibliography. Every row carries clickable `[n]` citations to the original document.
- **`evolution.html` — Historical evolution (spectral clustering).** Scrub a timeline from 1973–2025 to see which actors and documented links were active at each year. Communities are detected with **spectral clustering** on the normalised graph Laplacian (Ng–Jordan–Weiss; eigengap selects *k*). Filter by country (Belgium, Luxembourg, Netherlands) or view the full Benelux web. Highlights new entrants each year and reports bridging actors whose arrival reshapes cooperation patterns.
- **`forecast.html` — Link-formation forecast.** Ranks likely partners for hypothetical new actors using a model trained on historical first-year attachments (role homophily + bridge betweenness). Backtested against all 52 documented entries; simulates the future graph with spectral re-clustering to show community impact. Preset scenarios plus custom actor builder.

## Methodology — how connections were verified

The dataset began with the three working-note inventories (`belgium.md`, `luxembourg.md`, `netherlands.md`) — the Belgian **CFCEE**, Luxembourg **CNCE** and Dutch **RTE** official records and the underlying legislation — and was extended with targeted web research. A link is included **only** when a named source establishes it. Where two countries share a feature without a documented transfer (e.g. certifying euthanasia as a *natural death*), the edge is explicitly labelled **convergent practice** and each side is cited independently — it is not presented as causal influence.

Representative cross-border links and their proof:

- **Luxembourg 2009 law modelled on the Belgian 2002 law** — Wikipedia legal summary + LU Ministry of Health brochure ("In line with the Belgian model").
- **Belgian 2002 law comparable to / influenced by the Dutch Wtl** — Adams & Nys (Medical Law Review); NEJM evaluation; Deliens & van der Wal (Lancet 2003).
- **LEIF (BE) modelled on SCEN (NL)** — Van Wesemael et al., BMC Health Serv Res 2009;9:220.
- **Flemish death-certificate studies replicate the Dutch van der Maas method** — Deliens et al. (Lancet 2000); Chambaere protocol (BMC Public Health 2008).
- **EURELD research consortium** linking Dutch and Belgian researchers — van der Heide, Deliens et al. (Lancet 2003; Arch Intern Med 2005).
- **WFRTDS** — ADMD-B, RWS, Mäi Wëllen Mäi Wee and NVVE as the four Benelux member societies.
- **EAPC white paper** co-authored by Dutch (Leget) and Belgian (Vanden Berghe) board members.
- **Dutch KNMG/KNMP drug guideline used in Belgium via LEIF** — guideline hosted on leif.be; AFMPS/CFCEE refer physicians to LEIF guidance.
- **ECtHR Mortier v. Belgium (2022)** driving Belgium's 2024 anonymity reform.
- **Luxembourg CNCE benchmarks its EAS rate against Belgium and the Netherlands** — 8th CNCE report.

## Run locally

No build step. Serve the folder over HTTP (needed so the browser can load `js/data.js`):

```bash
python3 serve.py          # no-cache dev server on http://localhost:8765
# or: python3 -m http.server 8765
# then open http://localhost:8765/index.html
```

`serve.py` is a one-file static server identical to `http.server` but with no-cache headers, so the browser never shows a stale page/script after you edit a file. (If you used a plain server and a page looks out of date, hard-refresh with **Cmd/Ctrl + Shift + R**.)

## Project structure

```
index.html        # Page 1 — network graph
analysis.html     # Page 2 — quantitative structural SNA
evolution.html    # Page 3 — temporal evolution + spectral clustering
forecast.html     # Page 4 — link-formation forecast + simulation
methods.html      # Page 5 — methodology, mixing matrix + inference
evidence.html     # Page 6 — data tables + citations
css/styles.css    # shared styling
js/data.js        # the verified dataset: SOURCES, NODES, EDGES
js/temporal-meta.js  # sourced since/year annotations for each actor & link
js/spectral.js    # spectral clustering engine (Laplacian + k-means)
js/temporal.js    # temporal snapshot builder + change events
js/forecast-model.js  # link-formation model + backtest
js/forecast.js    # forecast page UI
js/evolution.js   # evolution page UI
js/graph.js       # graph rendering + interactivity (vis-network)
js/sna.js         # SNA engine: centralities, Louvain, mixing, permutation test
js/analysis.js    # structural-analysis page (metrics, community graph, tables)
js/methods.js     # methods page (codebook, layers, mixing, inference)
js/evidence.js    # evidence tables + bibliography
belgium.md | luxembourg.md | netherlands.md   # source working notes
```

`index.html`/`evidence.html` show and source every connection; `analysis.html` reads the network with a few plain measures (most connected, main bridges, groups); `methods.html` explains how it was built and checks whether the within-country pattern could be chance. All computation is client-side and dependency-free (`js/sna.js`) — no build step, auditable in the browser. (`sna.js` also computes some extra measures, e.g. closeness/eigenvector, that the pages don't display, in case you want them.)

## Editing the data

`js/data.js` is the single source of truth. Add a citation to `SOURCES`, then reference its id from a node's or edge's `sources` array. Cross-border edges set `cross: true`; every edge sets `layer: "policy"` or `"practice"`. Both pages update automatically.
