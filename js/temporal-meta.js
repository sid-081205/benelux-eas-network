/*
 * Temporal annotations for the Benelux EAS network.
 * Each year is tied to the sourced descriptions in data.js / evidence tables.
 *   since  — year an actor enters the documented Benelux EAS network
 *   year   — year a documented relationship is first evidenced
 */
(function () {
  const { NODES, EDGES } = window.NAD;

  const NODE_SINCE = {
  // transnational
    wfrtds: 1980,       // WFRTDS founded
    eureld: 2000,       // EURELD consortium established
    eapc: 1988,         // EAPC founded (EAS white paper 2015)
    ecthr: 1959,        // ECHR established (Mortier v. Belgium 2022)

  // Belgium
    be_parl: 2002, be_law: 2002, be_cfcee: 2002, be_spf: 2002, be_afmps: 2002,
    be_constcourt: 2002, be_ordre: 2003, be_statbel: 2002,
    be_leif: 2003, be_admd: 1985, be_rws: 1990, be_ulteam: 2010, be_elcrg: 2000,
    be_pallia: 2015, be_distelmans: 2002, be_herremans: 2002, be_deliens: 2000,
    be_mortier_f: 2003, be_hamarat: 2022, be_tinenys: 2010, be_tommortier: 2012,

  // Luxembourg
    lu_chd: 2009, lu_law: 2009, lu_law2021: 2021, lu_cnce: 2009, lu_minsante: 2009,
    lu_college: 2009, lu_dirsante: 2009, lu_mwmw: 1988, lu_prum: 2023, lu_clees: 1988,

  // Netherlands
    nl_parl: 2001, nl_wtl: 2002, nl_rte: 1998, nl_om: 2002, nl_igj: 2002, nl_cbs: 1990,
    nl_scen: 2002, nl_knmg: 2002, nl_knmp: 2002, nl_ee: 2012, nl_nvve: 1973, nl_zonmw: 2002,
    nl_vdheide: 2000, nl_vdwal: 2003, nl_vdmaas: 1990, nl_onwuteaka: 2008, nl_leget: 2015
  };

  const ek = e => e.from + "|" + e.to + "|" + e.rel;

  const EDGE_YEAR = {
    // cross-border
    "lu_law|be_law|modelled on": 2009,
    "lu_cnce|be_cfcee|adopted form structure from": 2009,
    "lu_cnce|nl_rte|benchmarks rate against": 2023,
    "lu_cnce|be_cfcee|benchmarks rate against": 2023,
    "be_law|nl_wtl|comparable to / influenced by": 2002,
    "be_leif|nl_scen|modelled on": 2003,
    "be_elcrg|nl_vdmaas|replicated method of": 2000,
    "be_elcrg|nl_onwuteaka|co-authored study with": 2008,
    "be_deliens|nl_vdwal|co-authored 'euthanasia law in BE & NL'": 2003,
    "be_deliens|eureld|consortium partner": 2003,
    "be_mortier_f|eureld|consortium partner": 2005,
    "nl_vdheide|eureld|coordinated": 2003,
    "nl_vdmaas|eureld|co-coordinated": 2003,
    "nl_vdwal|eureld|consortium partner": 2005,
    "nl_onwuteaka|eureld|consortium partner": 2005,
    "be_admd|wfrtds|member of": 1985,
    "be_rws|wfrtds|member of": 1990,
    "lu_mwmw|wfrtds|member of": 1988,
    "nl_nvve|wfrtds|member of": 1980,
    "nl_leget|eapc|vice-president / white-paper author": 2015,
    "be_pallia|eapc|board member / white-paper author": 2015,
    "ecthr|be_cfcee|ruled against (Art. 2 procedure)": 2022,
    "ecthr|be_law|shaped reform of": 2024,
    "nl_knmp|be_leif|drug guideline used by": 2021,
    "nl_knmg|be_leif|drug guideline used by": 2021,
    "lu_law|nl_wtl|compared in EAS scholarship": 2013,
    "lu_law|be_law|compared in EAS scholarship": 2013,
    "lu_law2021|be_spf|convergent 'natural death' rule": 2021,
    "eapc|be_law|frames legalisation of": 2015,

    // Belgium
    "be_parl|be_law|enacted": 2002,
    "be_law|be_cfcee|created": 2002,
    "be_cfcee|be_parl|reports biennially to": 2004,
    "be_spf|be_cfcee|hosts": 2002,
    "be_cfcee|be_statbel|uses denominator from": 2002,
    "be_distelmans|be_cfcee|co-chairs": 2002,
    "be_herremans|be_cfcee|co-chairs": 2002,
    "be_herremans|be_admd|presides": 2002,
    "be_distelmans|be_leif|founded / chairs": 2003,
    "be_distelmans|be_ulteam|leads": 2010,
    "be_rws|be_leif|gave founding impulse to": 2003,
    "be_hamarat|be_cfcee|sits on": 2022,
    "be_hamarat|be_elcrg|researcher with": 2025,
    "be_deliens|be_elcrg|heads": 2000,
    "be_mortier_f|be_elcrg|researcher with": 2003,
    "be_afmps|be_leif|refers physicians to": 2010,
    "be_afmps|be_admd|refers physicians to": 2010,
    "be_ordre|be_law|interpreted (PAS within)": 2003,
    "be_constcourt|be_cfcee|ruled on (2022)": 2022,
    "be_tinenys|be_cfcee|only case referred by": 2015,
    "be_tommortier|be_cfcee|complaint about review by": 2012,
    "be_tommortier|ecthr|applicant before": 2014,
    "be_admd|be_cfcee|publishes summaries of": 2004,
    "be_leif|be_cfcee|archives reports of": 2003,

    // Luxembourg
    "lu_chd|lu_law|enacted": 2009,
    "lu_chd|lu_law2021|enacted": 2021,
    "lu_law2021|lu_law|amends": 2021,
    "lu_law|lu_cnce|created": 2009,
    "lu_cnce|lu_chd|reports biennially to": 2011,
    "lu_cnce|lu_college|refers doubtful files to": 2009,
    "lu_minsante|lu_cnce|hosts": 2009,
    "lu_prum|lu_cnce|presides": 2023,
    "lu_clees|lu_mwmw|founded": 1988,
    "lu_mwmw|lu_cnce|relays figures of": 2009,

    // Netherlands
    "nl_parl|nl_wtl|enacted": 2002,
    "nl_wtl|nl_rte|empowered": 2002,
    "nl_rte|nl_parl|reports annually to": 1999,
    "nl_rte|nl_om|forwards 'onzorgvuldig' to": 2002,
    "nl_rte|nl_igj|forwards 'onzorgvuldig' to": 2002,
    "nl_wtl|nl_scen|requires consultant from": 2002,
    "nl_knmg|nl_scen|runs": 2002,
    "nl_knmg|nl_knmp|co-issues drug guideline with": 2002,
    "nl_knmg|nl_wtl|defines due-care execution for": 2002,
    "nl_nvve|nl_ee|founded (2012)": 2012,
    "nl_ee|nl_rte|notifications reviewed by": 2012,
    "nl_zonmw|nl_wtl|statutorily evaluates": 2002,
    "nl_cbs|nl_rte|supplies denominator to": 2002,
    "nl_vdheide|nl_zonmw|leads evaluations for": 2002,
    "nl_onwuteaka|nl_zonmw|leads evaluations for": 2002,
    "nl_vdmaas|nl_zonmw|designed survey method for": 2002
  };

  NODES.forEach(n => {
    n.since = NODE_SINCE[n.id];
    if (n.since == null) console.warn("temporal-meta: missing since for", n.id);
  });

  EDGES.forEach(e => {
    e.year = EDGE_YEAR[ek(e)];
    if (e.year == null) console.warn("temporal-meta: missing year for", ek(e));
  });

  const years = new Set();
  NODES.forEach(n => years.add(n.since));
  EDGES.forEach(e => years.add(e.year));
  const TIMELINE = [...years].sort((a, b) => a - b);

  window.NAD.TIMELINE = TIMELINE;
  window.NAD.T_MIN = TIMELINE[0];
  window.NAD.T_MAX = TIMELINE[TIMELINE.length - 1];
})();
