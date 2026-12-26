// ============================================================
//  UTILITAIRES DE SÉCURITÉ (ÉCHAPPEMENT HTML / JS / URL)
// ============================================================
function escapeHtml(val) {
  if (val === null || val === undefined) return "";
  return String(val)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeJsStr(val) {
  if (val === null || val === undefined) return "";
  return String(val)
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/"/g, '\\"')
    .replace(/\r/g, "\\r")
    .replace(/\n/g, "\\n")
    .replace(/</g, "\\x3C")
    .replace(/>/g, "\\x3E")
    .replace(/&/g, "\\x26");
}

function sanitizeImageUrl(url) {
  if (!url || typeof url !== "string") return "";
  const s = url.trim();
  if (!s) return "";
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(s)) {
    return s;
  }
  if (/^https?:\/\/[^\s"'<>]+$/i.test(s)) {
    return s;
  }
  if (/^blob:https?:\/\/[^\s"'<>]+$/i.test(s)) {
    return s;
  }
  // Relative local image paths without SVG or scheme injection
  if (/^(?:\.?\/)?[a-z0-9_\-./]+\.(png|jpe?g|webp|gif)$/i.test(s) && !s.startsWith("//")) {
    return s;
  }
  return "";
}

function sanitizeHref(url, fallback = "#") {
  if (!url || typeof url !== "string") return fallback;
  const s = url.trim();
  if (!s) return fallback;
  if (/^(https?:\/\/|mailto:|tel:|blob:)/i.test(s)) {
    return s;
  }
  if (/^(?:\.?\/)?[a-z0-9_\-./]+(?:\?[a-z0-9_\-=&%.+]*)?(?:#[a-z0-9_\-]*)?$/i.test(s) && !s.startsWith("//")) {
    return s;
  }
  return fallback;
}

if (typeof window !== "undefined") {
  window.escapeHtml = escapeHtml;
  window.escHtml = escapeHtml;
  window.escapeJsStr = escapeJsStr;
  window.sanitizeImageUrl = sanitizeImageUrl;
  window.sanitizeHref = sanitizeHref;
}

// ============================================================
//  CONSTANTES MÉTIER (reprises de l'ancien Code.gs)
// ============================================================
const CLASSES_DE_BASE = [
  "MATERNELLE 1","MATERNELLE 2",
  "CP1","CP2","CE1","CE2","CM1","CM2",
  "6 EME","5 EME","4 EME","3 EME"
];

const CLASSES_COLLEGE = ["6 EME","5 EME","4 EME","3 EME"];

const CLASSES_PRIMAIRE = [
  "MATERNELLE 1","MATERNELLE 2",
  "CP1","CP2","CE1","CE2","CM1","CM2"
];

const CLASSES_LYCEE_GENERAL = [
  "2NDE A4","2NDE C","2NDE D",
  "1ERE A4","1ERE C","1ERE D",
  "TLE A4","TLE C","TLE D"
];

const CLASSES_LYCEE_TECHNIQUE = [
  "2NDE G1","2NDE G2","2NDE G3","2NDE F1","2NDE F2","2NDE F3","2NDE F4",
  "1ERE G1","1ERE G2","1ERE G3","1ERE F1","1ERE F2","1ERE F3","1ERE F4",
  "TLE G1","TLE G2","TLE G3","TLE F1","TLE F2","TLE F3","TLE F4"
];

const CLASSES_PROFESSIONNEL = [
  "CAP 1","CAP 2","BT 1","BT 2","BT 3","BP 1","BP 2"
];

const CLASSES_CENTRE_FORMATION = [
  "ANNEE 1","ANNEE 2","SESSION 1","SESSION 2","MODULE 1","MODULE 2","MODULE 3"
];

const CATALOGUE_NIVEAUX_PAR_TYPE = {
  primaire: [
    { label: "Maternelle", type: "primaire", niveaux: ["MATERNELLE 1", "MATERNELLE 2"] },
    { label: "Primaire", type: "primaire", niveaux: ["CP1", "CP2", "CE1", "CE2", "CM1", "CM2"] }
  ],
  college: [
    { label: "Collège (6e à 3e)", type: "college", niveaux: [...CLASSES_COLLEGE] }
  ],
  lycee_general: [
    { label: "Lycée général", type: "lycee_general", niveaux: [...CLASSES_LYCEE_GENERAL] }
  ],
  lycee_technique: [
    { label: "Lycée technique", type: "lycee_technique", niveaux: [...CLASSES_LYCEE_TECHNIQUE] }
  ],
  professionnel: [
    { label: "Établissement professionnel", type: "professionnel", niveaux: [...CLASSES_PROFESSIONNEL] }
  ],
  centre_formation: [
    { label: "Centre de formation", type: "centre_formation", niveaux: [...CLASSES_CENTRE_FORMATION] }
  ]
};

const MATIERES_COLLEGE = [
  "FRANÇAIS","ANGLAIS","SVT","SCIENCES HUMAINES",
  "MATHÉMATIQUES","ÉDUCATION SOCIALE","PCT","EPS",
  "ART MÉNAGER","ÉDUCATION MUSICALE","EWE","EDUCATION ARTISTIQUE"
];

function estCollege(niveau) {
  return CLASSES_COLLEGE.includes(niveau);
}

// ============================================================
//  EXTENSION MULTI-ÉTABLISSEMENTS (LYCÉES, TECHNIQUE, PRO,
//  CENTRES DE FORMATION) — 100 % compatible Primaire & Collège
// ============================================================
const TYPES_ETABLISSEMENT = [
  { id: "primaire", label: "École primaire", icone: "🎒", modeDefaut: "trimestrielle", categorie: "base" },
  { id: "college", label: "Collège", icone: "📘", modeDefaut: "trimestrielle", categorie: "base" },
  { id: "lycee_general", label: "Lycée général", icone: "🎓", modeDefaut: "semestrielle", categorie: "lycee" },
  { id: "lycee_technique", label: "Lycée technique", icone: "⚙️", modeDefaut: "semestrielle", categorie: "technique" },
  { id: "professionnel", label: "Établissement professionnel", icone: "🛠️", modeDefaut: "modulaire", categorie: "pro" },
  { id: "centre_formation", label: "Centre de formation", icone: "🧰", modeDefaut: "modulaire", categorie: "formation" }
];

const SERIES_GENERALES_DEFAUT = [
  { code: "A",  nom: "Série A (Lettres & Sciences Humaines)", categorie: "generale" },
  { code: "A4", nom: "Série A4 (Lettres & Langues)", categorie: "generale" },
  { code: "C",  nom: "Série C (Mathématiques & Sciences Physiques)", categorie: "generale" },
  { code: "D",  nom: "Série D (Mathématiques & Sciences Naturelles)", categorie: "generale" },
  { code: "G",  nom: "Série G (Gestion & Économie)", categorie: "generale" }
];

const SERIES_TECHNIQUES_DEFAUT = [
  { code: "G1", nom: "G1 (Techniques Administratives & Secrétariat)", categorie: "technique" },
  { code: "G2", nom: "G2 (Techniques Quantitatives de Gestion / Comptabilité)", categorie: "technique" },
  { code: "G3", nom: "G3 (Techniques Commerciales & Marketing)", categorie: "technique" },
  { code: "F1", nom: "F1 (Construction Mécanique / Fabrication)", categorie: "technique" },
  { code: "F2", nom: "F2 (Électronique)", categorie: "technique" },
  { code: "F3", nom: "F3 (Électrotechnique)", categorie: "technique" },
  { code: "F4", nom: "F4 (Génie Civil / Bâtiment)", categorie: "technique" }
];

const MODES_ORGANISATION_FORMATION = [
  { id: "trimestrielle", label: "Formation trimestrielle (T1, T2, T3)" },
  { id: "semestrielle",  label: "Formation semestrielle (S1, S2)" },
  { id: "modulaire",     label: "Formation modulaire (Modules successifs)" },
  { id: "annuelle",      label: "Formation annuelle" },
  { id: "session",       label: "Formation par session" }
];

const TYPES_EVALUATIONS_ETENDUS = [
  { id: "INTERROGATION",     label: "Interrogation",          ponderation: 1, bareme: 20 },
  { id: "DEVOIR_SURVEILLE",  label: "Devoir surveillé",       ponderation: 1, bareme: 20 },
  { id: "COMPOSITION",       label: "Composition",            ponderation: 2, bareme: 20 },
  { id: "EXAMEN_BLANC",      label: "Examen blanc",           ponderation: 2, bareme: 20 },
  { id: "EXAMEN_SEMESTRIEL", label: "Examen semestriel",      ponderation: 2, bareme: 20 },
  { id: "EXAMEN_FINAL",      label: "Examen final",           ponderation: 3, bareme: 20 },
  { id: "TP",                label: "Travaux pratiques (TP)", ponderation: 1, bareme: 20 },
  { id: "ORAL",              label: "Évaluation orale",       ponderation: 1, bareme: 20 },
  { id: "EVAL_PRO",          label: "Évaluation professionnelle", ponderation: 2, bareme: 20 },
  { id: "STAGE",             label: "Stage en entreprise",    ponderation: 2, bareme: 20 },
  { id: "SOUTENANCE",        label: "Soutenance",             ponderation: 2, bareme: 20 },
  { id: "RATTRAPAGE",        label: "Rattrapage",             ponderation: 1, bareme: 20 }
];

const TYPES_COURS_ETENDUS = [
  { id: "theorique",  label: "Cours théorique" },
  { id: "pratique",   label: "Cours pratique" },
  { id: "mixte",      label: "Théorie + Pratique" },
  { id: "td",         label: "Travaux dirigés (TD)" },
  { id: "tp",         label: "Travaux pratiques (TP)" },
  { id: "atelier",    label: "Travaux d'atelier" },
  { id: "stage",      label: "Stage en entreprise" },
  { id: "soutenance", label: "Soutenance" }
];

const DECISIONS_CONSEIL = [
  { id: "admis",    label: "Admis(e)",    couleur: "#166534" },
  { id: "certifie", label: "Certifié(e)", couleur: "#166534" },
  { id: "redouble", label: "Redouble",    couleur: "#B45309" },
  { id: "ajourne",  label: "Ajourné(e)",  couleur: "#B91C1C" }
];

const IDS_TYPES_ETABLISSEMENT = TYPES_ETABLISSEMENT.map(t => t.id);

function _normaliserListeCycles(brut) {
  let arr = [];
  if (Array.isArray(brut)) arr = brut;
  else if (typeof brut === "string" && brut.trim()) {
    try {
      const parsed = JSON.parse(brut);
      if (Array.isArray(parsed)) arr = parsed;
      else arr = brut.split(/[,;|]+/);
    } catch (_) {
      arr = brut.split(/[,;|]+/);
    }
  }
  const uniques = [];
  arr.forEach(item => {
    const id = String(item || "").toLowerCase().trim();
    if (IDS_TYPES_ETABLISSEMENT.includes(id) && !uniques.includes(id)) {
      uniques.push(id);
    }
  });
  return IDS_TYPES_ETABLISSEMENT.filter(id => uniques.includes(id));
}

function getTypeEtablissementExplicite(ecole) {
  const brut = String(ecole?.type_etablissement || "").toLowerCase().trim();
  if (brut === "multi_cycles" || IDS_TYPES_ETABLISSEMENT.includes(brut)) return brut;
  if (ecole?.devise && typeof ecole.devise === "string" && ecole.devise.includes("[SAH_CONFIG]")) {
    try {
      const cfg = JSON.parse(ecole.devise.split("[SAH_CONFIG]")[1] || "{}");
      const tCfg = String(cfg?.type_etablissement || cfg?.infos_ecole?.type_etablissement || "").toLowerCase().trim();
      if (tCfg === "multi_cycles" || IDS_TYPES_ETABLISSEMENT.includes(tCfg)) return tCfg;
    } catch (_) {}
  }
  if (ecole?.config_extension && typeof ecole.config_extension === "object") {
    const tExt = String(ecole.config_extension.type_etablissement || "").toLowerCase().trim();
    if (tExt === "multi_cycles" || IDS_TYPES_ETABLISSEMENT.includes(tExt)) return tExt;
  }
  if (ecole?.id && typeof localStorage !== "undefined") {
    try {
      const ecCache = JSON.parse(localStorage.getItem("SAH_ECOLE_" + ecole.id) || "null");
      const tCache = String(ecCache?.type_etablissement || "").toLowerCase().trim();
      if (tCache === "multi_cycles" || IDS_TYPES_ETABLISSEMENT.includes(tCache)) return tCache;
    } catch (_) {}
  }
  return "";
}

function getCyclesAutorisesEcole(ecole, classes = null) {
  if (ecole && typeof ecole === "object") {
    const direct = _normaliserListeCycles(ecole.cycles_autorises);
    if (direct.length > 0) return direct;

    if (ecole.devise && typeof ecole.devise === "string" && ecole.devise.includes("[SAH_CONFIG]")) {
      try {
        const cfg = JSON.parse(ecole.devise.split("[SAH_CONFIG]")[1] || "{}");
        const fromCfg = _normaliserListeCycles(cfg?.cycles_autorises || cfg?.infos_ecole?.cycles_autorises);
        if (fromCfg.length > 0) return fromCfg;
      } catch (_) {}
    }

    if (ecole.config_extension && typeof ecole.config_extension === "object") {
      const fromExt = _normaliserListeCycles(ecole.config_extension.cycles_autorises);
      if (fromExt.length > 0) return fromExt;
    }

    if (ecole.id && typeof localStorage !== "undefined") {
      try {
        const ecCache = JSON.parse(localStorage.getItem("SAH_ECOLE_" + ecole.id) || "null");
        const fromCache = _normaliserListeCycles(ecCache?.cycles_autorises);
        if (fromCache.length > 0) return fromCache;
      } catch (_) {}
    }
  }

  const explicite = getTypeEtablissementExplicite(ecole);
  if (explicite && explicite !== "multi_cycles" && IDS_TYPES_ETABLISSEMENT.includes(explicite)) {
    return [explicite];
  }

  if (Array.isArray(classes) && classes.length > 0) {
    const trouves = [];
    classes.forEach(c => {
      const t = detecterTypeClasse(c?.niveau_base);
      if (t && IDS_TYPES_ETABLISSEMENT.includes(t) && !trouves.includes(t)) trouves.push(t);
    });
    if (trouves.length > 0) {
      return IDS_TYPES_ETABLISSEMENT.filter(id => trouves.includes(id));
    }
  }

  if (explicite === "multi_cycles") return [];
  return ["primaire"];
}

function estEcoleMultiCycles(ecole, classes = null) {
  const explicite = getTypeEtablissementExplicite(ecole);
  if (explicite === "multi_cycles") return true;
  const cycles = getCyclesAutorisesEcole(ecole, classes);
  return cycles.length >= 2;
}

function getNbCyclesEcole(ecole, classes = null) {
  const cycles = getCyclesAutorisesEcole(ecole, classes);
  if (cycles.length > 0) return cycles.length;
  const directNb = Number(ecole?.nb_cycles || 0);
  return directNb > 0 ? directNb : 1;
}

function formaterResumeCyclesEcole(ecole, classes = null) {
  const cycles = getCyclesAutorisesEcole(ecole, classes);
  if (!cycles.length) return "Multi-cycles (cycles à préciser)";
  if (cycles.length === 1) {
    const info = getInfoTypeEtablissement(cycles[0]);
    return `${info.icone} ${info.label}`;
  }
  const labels = cycles.map(id => {
    const info = getInfoTypeEtablissement(id);
    return `${info.icone} ${info.label}`;
  });
  return `${cycles.length} cycles : ${labels.join(", ")}`;
}

function getTypeEtablissementEcole(ecole, classes = null) {
  const explicite = getTypeEtablissementExplicite(ecole);
  if (explicite === "multi_cycles") {
    const cycles = getCyclesAutorisesEcole(ecole, classes);
    return cycles.length === 1 ? cycles[0] : "multi_cycles";
  }
  if (explicite) return explicite;
  const cycles = getCyclesAutorisesEcole(ecole, classes);
  if (cycles.length >= 2) return "multi_cycles";
  if (cycles.length === 1) return cycles[0];
  return "primaire";
}

function _extraireCyclesDeclaresStricts(ecole, aboEff = null) {
  const fromAbo = aboEff ? _normaliserListeCycles(aboEff.cycles_autorises) : [];
  if (ecole && typeof ecole === "object") {
    const direct = _normaliserListeCycles(ecole.cycles_autorises);
    if (direct.length > 0) return direct;

    if (ecole.devise && typeof ecole.devise === "string" && ecole.devise.includes("[SAH_CONFIG]")) {
      try {
        const cfg = JSON.parse(ecole.devise.split("[SAH_CONFIG]")[1] || "{}");
        const fromCfg = _normaliserListeCycles(cfg?.cycles_autorises || cfg?.infos_ecole?.cycles_autorises);
        if (fromCfg.length > 0) return fromCfg;
      } catch (_) {}
    }

    if (ecole.config_extension && typeof ecole.config_extension === "object") {
      const fromExt = _normaliserListeCycles(ecole.config_extension.cycles_autorises);
      if (fromExt.length > 0) return fromExt;
    }

    if (ecole.id && typeof localStorage !== "undefined") {
      try {
        const ecCache = JSON.parse(localStorage.getItem("SAH_ECOLE_" + ecole.id) || "null");
        const fromCache = _normaliserListeCycles(ecCache?.cycles_autorises);
        if (fromCache.length > 0) return fromCache;
      } catch (_) {}
    }
  }
  return fromAbo;
}

function resoudreContexteCyclesEcoleSah(ecole, classes = null, abo = null) {
  const aboEff = abo || (typeof getAbonnementEcole === "function" && ecole ? getAbonnementEcole(ecole) : null);
  const estVip = Boolean(
    aboEff &&
    aboEff.statut === "actif" &&
    aboEff.plan !== "gratuit" &&
    (aboEff.plan === "vip" || aboEff.cycle_autorise === "tous")
  );
  const explicite = getTypeEtablissementExplicite(ecole);
  const declares = _extraireCyclesDeclaresStricts(ecole, aboEff);

  const formaterRes = (cycles, source, aConfigurerVip = false) => {
    const propres = Array.from(new Set((cycles || []).filter(Boolean)));
    const nbCycles = propres.length;
    const cycleUnique = nbCycles === 1 ? propres[0] : "";
    const labels = propres.map(id => {
      if (id === "superieur") return "🎓 Supérieur";
      const info = getInfoTypeEtablissement(id);
      return `${info.icone || "🏫"} ${info.label || id}`;
    });
    const prefixVip = estVip ? "👑 VIP · " : "";
    let resumeLibelle = "";
    if (aConfigurerVip || nbCycles === 0) {
      resumeLibelle = `${prefixVip}Aucun cycle configuré (précisez les cycles d'abord)`;
    } else if (nbCycles === 1) {
      resumeLibelle = `${prefixVip}1 cycle : ${labels[0]}`;
    } else {
      resumeLibelle = `${prefixVip}${nbCycles} cycles : ${labels.join(", ")}`;
    }
    return {
      estVip,
      nbCycles,
      cycles: propres,
      cycleUnique,
      estMultiCycles: nbCycles >= 2,
      aConfigurerVip: Boolean(aConfigurerVip),
      resumeLibelle,
      source
    };
  };

  // 1. Abonnement mono-cycle payant actif -> strictement 1 cycle
  if (
    aboEff &&
    aboEff.statut === "actif" &&
    aboEff.plan !== "gratuit" &&
    aboEff.plan !== "vip" &&
    aboEff.cycle_autorise &&
    aboEff.cycle_autorise !== "tous" &&
    IDS_TYPES_ETABLISSEMENT.includes(aboEff.cycle_autorise)
  ) {
    return formaterRes([aboEff.cycle_autorise], "abonnement_mono", false);
  }

  // 2. Cycles explicitement déclarés sur l'établissement ou l'abonnement (prioritaire même pour VIP !)
  if (declares.length > 0) {
    return formaterRes(declares, "cycles_declares", false);
  }

  // 3. Type d'établissement mono-cycle explicite (même si VIP)
  if (explicite && explicite !== "multi_cycles" && IDS_TYPES_ETABLISSEMENT.includes(explicite)) {
    return formaterRes([explicite], "type_explicite", false);
  }

  // 4. Classes déjà créées -> déduire uniquement les cycles réellement présents
  if (Array.isArray(classes) && classes.length > 0) {
    const trouves = [];
    classes.forEach(c => {
      let t = String(c?.cycle_code || "").toLowerCase().trim();
      if (!t && typeof detecterCycleClasseSah === "function") {
        t = detecterCycleClasseSah(c, ecole);
      }
      if (!t || t === "autre") {
        t = detecterTypeClasse(c?.niveau_base);
      }
      if (t && (IDS_TYPES_ETABLISSEMENT.includes(t) || t === "superieur") && !trouves.includes(t)) {
        trouves.push(t);
      }
    });
    if (trouves.length > 0) {
      const ordonnes = [...IDS_TYPES_ETABLISSEMENT, "superieur"].filter(id => trouves.includes(id));
      return formaterRes(ordonnes, "classes_existantes", false);
    }
  }

  // 5. VIP ou multi-cycles sans aucun cycle encore configuré : ne JAMAIS tout déverser aveuglément
  if (estVip || explicite === "multi_cycles") {
    return formaterRes([], "vip_non_configure", true);
  }

  // 6. Repli historique mono-cycle primaire
  return formaterRes(["primaire"], "defaut_primaire", false);
}

function detecterTypeClasse(niveauBase) {
  const n = String(niveauBase || "").toUpperCase().trim();
  if (!n) return "";
  if (CLASSES_PRIMAIRE.includes(n)) return "primaire";
  if (CLASSES_COLLEGE.includes(n)) return "college";
  if (CLASSES_LYCEE_GENERAL.includes(n)) return "lycee_general";
  if (CLASSES_LYCEE_TECHNIQUE.includes(n)) return "lycee_technique";
  if (CLASSES_PROFESSIONNEL.includes(n)) return "professionnel";
  if (CLASSES_CENTRE_FORMATION.includes(n)) return "centre_formation";
  if (/^(2NDE|1ERE|TLE)\s+(G\d|F\d)/i.test(n)) return "lycee_technique";
  if (/^(2NDE|1ERE|TLE)\s+/i.test(n)) return "lycee_general";
  if (/^(CAP|BT|BP|BEP|BAC\s*PRO)\b/i.test(n)) return "professionnel";
  if (/^(ANNEE|MODULE|SESSION|FORMATION)\b/i.test(n)) return "centre_formation";
  return "";
}

function formaterLibelleNiveau(niveau) {
  const n = String(niveau || "").trim();
  const map = {
    "MATERNELLE 1": "Maternelle 1",
    "MATERNELLE 2": "Maternelle 2",
    "6 EME": "6ème",
    "5 EME": "5ème",
    "4 EME": "4ème",
    "3 EME": "3ème"
  };
  return map[n] || n;
}

function _enrichirGroupesAvecExtensionLocal(ecole, groupes) {
  if (!ecole?.id || typeof localStorage === "undefined" || !Array.isArray(groupes) || !groupes.length) {
    return groupes;
  }
  let ext = null;
  try {
    const raw = localStorage.getItem("SAH_EXT_DB_" + ecole.id);
    if (raw) ext = JSON.parse(raw);
  } catch (_) {}
  if (!ext || typeof ext !== "object") return groupes;

  const customSeries = Array.isArray(ext.series) ? ext.series : [];
  const customNiveaux = Array.isArray(ext.niveaux) ? ext.niveaux : [];
  const ajoutsParType = {
    lycee_general: [],
    lycee_technique: [],
    professionnel: [],
    centre_formation: []
  };

  customNiveaux.forEach(nv => {
    const label = String(nv?.nom || nv?.libelle || nv?.code || "").toUpperCase().trim();
    if (!label) return;
    const t = detecterTypeClasse(label) || getTypeEtablissementExplicite(ecole);
    if (ajoutsParType[t] && !ajoutsParType[t].includes(label)) {
      ajoutsParType[t].push(label);
    }
  });

  customSeries.forEach(sr => {
    const code = String(sr?.code || "").toUpperCase().trim();
    if (!code) return;
    const cat = String(sr?.categorie || "").toLowerCase();
    const typeCible = cat === "technique"
      ? "lycee_technique"
      : cat === "pro" || cat === "professionnel"
        ? "professionnel"
        : cat === "formation"
          ? "centre_formation"
          : (cat === "generale" ? "lycee_general" : getTypeEtablissementExplicite(ecole));
    if (typeCible === "lycee_general" || typeCible === "lycee_technique") {
      ["2NDE", "1ERE", "TLE"].forEach(prefix => {
        const comb = `${prefix} ${code}`;
        if (!ajoutsParType[typeCible].includes(comb)) ajoutsParType[typeCible].push(comb);
      });
    } else if (ajoutsParType[typeCible] && !ajoutsParType[typeCible].includes(code)) {
      ajoutsParType[typeCible].push(code);
    }
  });

  return groupes.map(g => {
    const extras = ajoutsParType[g.type];
    if (!extras || !extras.length) return g;
    const niveaux = [...g.niveaux];
    extras.forEach(lbl => {
      if (!niveaux.includes(lbl)) niveaux.push(lbl);
    });
    return { ...g, niveaux };
  });
}

function getNiveauxGroupesPourEcole(ecole, abo = null, classesExistantes = null, options = {}) {
  const inclureTous = Boolean(options && options.inclureTous);
  const aboEff = abo || (typeof getAbonnementEcole === "function" && ecole ? getAbonnementEcole(ecole) : null);
  const typeExplicite = getTypeEtablissementExplicite(ecole);
  const cyclesDeclares = getCyclesAutorisesEcole(ecole, classesExistantes);

  const clonerGroupes = (typeId) => {
    const def = CATALOGUE_NIVEAUX_PAR_TYPE[typeId] || CATALOGUE_NIVEAUX_PAR_TYPE.primaire;
    return def.map(g => ({ label: g.label, type: g.type, niveaux: [...g.niveaux] }));
  };

  if (inclureTous) {
    const ordre = TYPES_ETABLISSEMENT.map(t => t.id);
    const prioritaire = (typeExplicite && typeExplicite !== "multi_cycles")
      ? typeExplicite
      : (cyclesDeclares[0] || (aboEff?.cycle_autorise && aboEff.cycle_autorise !== "tous" ? aboEff.cycle_autorise : "primaire"));
    const ordonnes = [prioritaire, ...ordre.filter(id => id !== prioritaire)];
    const tousGroupes = [];
    ordonnes.forEach(id => {
      if (CATALOGUE_NIVEAUX_PAR_TYPE[id]) tousGroupes.push(...clonerGroupes(id));
    });
    return _enrichirGroupesAvecExtensionLocal(ecole, tousGroupes);
  }

  // 1. Abonnement mono-cycle actif : filtrage strict sur le cycle de l'abonnement
  if (
    aboEff &&
    aboEff.statut === "actif" &&
    aboEff.plan !== "gratuit" &&
    aboEff.plan !== "vip" &&
    aboEff.cycle_autorise &&
    aboEff.cycle_autorise !== "tous" &&
    CATALOGUE_NIVEAUX_PAR_TYPE[aboEff.cycle_autorise]
  ) {
    return _enrichirGroupesAvecExtensionLocal(ecole, clonerGroupes(aboEff.cycle_autorise));
  }

  // 2. Cycles explicitement déclarés sur l'établissement / abonnement (1, 2 ou plusieurs — prioritaire même pour VIP !)
  const cyclesDeclaresStricts = _extraireCyclesDeclaresStricts(ecole, aboEff);
  if (cyclesDeclaresStricts.length >= 1) {
    const groupesDecl = [];
    cyclesDeclaresStricts.forEach(cid => {
      if (CATALOGUE_NIVEAUX_PAR_TYPE[cid]) groupesDecl.push(...clonerGroupes(cid));
    });
    if (groupesDecl.length > 0) {
      return _enrichirGroupesAvecExtensionLocal(ecole, groupesDecl);
    }
  }

  // 2b. École multi-cycles avec liste déduite (2+) :
  if (cyclesDeclares.length >= 2) {
    const groupesMulti = [];
    cyclesDeclares.forEach(cid => {
      if (CATALOGUE_NIVEAUX_PAR_TYPE[cid]) groupesMulti.push(...clonerGroupes(cid));
    });
    if (groupesMulti.length > 0) {
      return _enrichirGroupesAvecExtensionLocal(ecole, groupesMulti);
    }
  }

  // 3. Type d'établissement mono-cycle explicitement choisi à la création / configuration :
  if (typeExplicite && typeExplicite !== "multi_cycles" && CATALOGUE_NIVEAUX_PAR_TYPE[typeExplicite]) {
    return _enrichirGroupesAvecExtensionLocal(ecole, clonerGroupes(typeExplicite));
  }

  // 4. Ancienne école sans type explicite : déduire depuis ses classes existantes
  if (Array.isArray(classesExistantes) && classesExistantes.length > 0) {
    const typesTrouves = [];
    classesExistantes.forEach(c => {
      const t = detecterTypeClasse(c?.niveau_base);
      if (t && CATALOGUE_NIVEAUX_PAR_TYPE[t] && !typesTrouves.includes(t)) {
        typesTrouves.push(t);
      }
    });
    if (typesTrouves.length > 0) {
      const groupes = [];
      typesTrouves.forEach(t => groupes.push(...clonerGroupes(t)));
      return _enrichirGroupesAvecExtensionLocal(ecole, groupes);
    }
  }

  // 5. Repli propre (VIP ou multi_cycles sans cycles encore cochés → tous ; sinon primaire)
  if ((aboEff && aboEff.statut === "actif" && aboEff.plan === "vip") || typeExplicite === "multi_cycles") {
    const tousGroupes = [];
    TYPES_ETABLISSEMENT.forEach(t => {
      if (CATALOGUE_NIVEAUX_PAR_TYPE[t.id]) tousGroupes.push(...clonerGroupes(t.id));
    });
    return _enrichirGroupesAvecExtensionLocal(ecole, tousGroupes);
  }

  return _enrichirGroupesAvecExtensionLocal(ecole, clonerGroupes("primaire"));
}

function getNiveauxAutorisesPourEcole(ecole, abo = null, classesExistantes = null, options = {}) {
  const groupes = getNiveauxGroupesPourEcole(ecole, abo, classesExistantes, options);
  const liste = [];
  groupes.forEach(g => {
    (g.niveaux || []).forEach(n => {
      if (!liste.includes(n)) liste.push(n);
    });
  });
  return liste;
}

function construireOptionsSelectNiveaux(groupes, valeurSelectionnee = "", libelleLisible = false) {
  if (!Array.isArray(groupes) || !groupes.length) return "";
  const fmt = (n) => libelleLisible ? formaterLibelleNiveau(n) : n;
  if (groupes.length === 1) {
    return (groupes[0].niveaux || []).map(n =>
      `<option value="${escapeHtml(n)}" ${n === valeurSelectionnee ? "selected" : ""}>${escapeHtml(fmt(n))}</option>`
    ).join("");
  }
  return groupes.map(g => `
    <optgroup label="${escapeHtml(g.label)}">
      ${(g.niveaux || []).map(n =>
        `<option value="${escapeHtml(n)}" ${n === valeurSelectionnee ? "selected" : ""}>${escapeHtml(fmt(n))}</option>`
      ).join("")}
    </optgroup>
  `).join("");
}

function getInfoTypeEtablissement(typeId) {
  if (typeId === "multi_cycles") {
    return { id: "multi_cycles", label: "Multi-cycles (VIP)", icone: "👑", modeDefaut: "trimestrielle", categorie: "multi" };
  }
  return TYPES_ETABLISSEMENT.find(t => t.id === typeId) || TYPES_ETABLISSEMENT[0];
}

function estLyceeOuPlus(ecole) {
  const t = getTypeEtablissementEcole(ecole);
  return ["lycee_general", "lycee_technique", "professionnel", "centre_formation"].includes(t);
}

function estTechniqueOuPro(ecole) {
  const t = getTypeEtablissementEcole(ecole);
  return ["lycee_technique", "professionnel", "centre_formation"].includes(t);
}

function estCentreFormation(ecole) {
  return getTypeEtablissementEcole(ecole) === "centre_formation";
}

function parserMatieresProfil(matiereStr) {
  if (!matiereStr) return [];
  if (Array.isArray(matiereStr)) {
    return matiereStr.map(m => String(m || "").trim()).filter(Boolean);
  }
  return String(matiereStr)
    .split(/[,;|]+/)
    .map(m => m.trim())
    .filter(Boolean);
}

function formaterMatieresProfil(matieres) {
  const liste = parserMatieresProfil(matieres);
  const uniques = [];
  liste.forEach(m => {
    if (!uniques.includes(m)) uniques.push(m);
  });
  return uniques.length ? uniques.join(", ") : null;
}

// Suffixes de classe habituels (A, B, C, D)
const SUFFIXES_CLASSE = ["A","B","C","D"];

// ─── Matières par niveau (reprises telles quelles de l'ancien Code.gs) ───
const MATIERES = {
  "MATERNELLE 1": ["EDUCATION ARTISTIQUE","GYM","MATHEMATIQUES","GRAPHISME","J'APPRENDS A LIRE","EDUCATION SOCIALE","J'APPRENDS A ECRIRE","SCIENCE ET TECHNOLOGIE","J'APPRENDS A PARLER","EDUCATION MUSICALE"],
  "MATERNELLE 2": ["EDUCATION ARTISTIQUE","GYM","MATHEMATIQUES","GRAPHISME","J'APPRENDS A LIRE","EDUCATION SOCIALE","J'APPRENDS A ECRIRE","SCIENCE ET TECHNOLOGIE","J'APPRENDS A PARLER","EDUCATION MUSICALE"],
  "CP1": ["JE SAIS ECRIRE LES MOTS","J'APPRENDS A ECRIRE","J'APPRENDS A PARLER","J'APPRENDS A LIRE","CALCUL MENTAL","PROBLEME","MATHEMATIQUES","EDUCATION ARTISTIQUE","EDUCATION MUSICALE","J'APPRENDS A DIRE"],
  "CP2": ["JE SAIS ECRIRE LES MOTS","J'APPRENDS A ECRIRE","J'APPRENDS A PARLER","J'APPRENDS A LIRE","CALCUL MENTAL","PROBLEME","MATHEMATIQUES","EDUCATION ARTISTIQUE","EDUCATION MUSICALE","J'APPRENDS A DIRE"],
  "CE1": ["JE SAIS ECRIRE LES MOTS","J'APPRENDS A LIRE","CALCUL MENTAL","PROBLEME","MATHEMATIQUES","EDUCATION ARTISTIQUE","EDUCATION MUSICALE","J'APPRENDS A DIRE","JE PRODUIS UN TEXTE","SCIENCE ET TECHNOLOGIE","SCIENCE HUMAINE","EDUCATION SOCIALE"],
  "CE2": ["JE SAIS ECRIRE LES MOTS","JE PRODUIS UN TEXTE","SCIENCE ET TECHNOLOGIE","SCIENCE HUMAINE","EDUCATION SOCIALE","CALCUL MENTAL","PROBLEME","MATHEMATIQUES","EDUCATION ARTISTIQUE","J'APPRENDS A LIRE","EDUCATION MUSICALE","J'APPRENDS A DIRE"],
  "CM1": ["JE SAIS ECRIRE LES MOTS","ETUDE DE TEXTE","JE PRODUIS UN TEXTE","SCIENCE HUMAINE","SCIENCE ET TECHNOLOGIE","EDUCATION SOCIALE","MATHEMATIQUES","CALCUL MENTAL","PROBLEME","EDUCATION ARTISTIQUE","J'APPRENDS A LIRE","EDUCATION MUSICALE","J'APPRENDS A DIRE"],
  "CM2": ["JE SAIS ECRIRE LES MOTS","ETUDE DE TEXTE","JE PRODUIS UN TEXTE","SCIENCE HUMAINE","SCIENCE ET TECHNOLOGIE","EDUCATION SOCIALE","MATHEMATIQUES","CALCUL MENTAL","PROBLEME","EDUCATION ARTISTIQUE"],
  "6 EME": MATIERES_COLLEGE, "5 EME": MATIERES_COLLEGE, "4 EME": MATIERES_COLLEGE, "3 EME": MATIERES_COLLEGE
};

const PERIODES_EVALUATION = [
  "COURS DE VACANCES",
  "EVALUATION DU MOIS DE SEPTEMBRE","EVALUATION DU MOIS DE OCTOBRE","EVALUATION DU MOIS DE NOVEMBRE",
  "COMPOSITION DU PREMIER TRIMESTRE",
  "EVALUATION DU MOIS DE JANVIER","EVALUATION DU MOIS DE FEVRIER","EVALUATION DU MOIS DE MARS",
  "COMPOSITION DU 2 EME TRIMESTRE",
  "EVALUATION DU MOIS DE MAI","EVALUATION DU MOIS DE JUIN",
  "COMPOSITION DU TROISIEME TRIMESTRE"
];

function _extraireBaremeDepuisObjetEcole(ecoleObj) {
  if (!ecoleObj || typeof ecoleObj !== "object") return null;
  if (ecoleObj.bareme_config) {
    if (typeof ecoleObj.bareme_config === "string") {
      try {
        const p = JSON.parse(ecoleObj.bareme_config);
        if (p && typeof p === "object") return p;
      } catch (_) {}
    } else if (typeof ecoleObj.bareme_config === "object") {
      return ecoleObj.bareme_config;
    }
  }
  if (ecoleObj.devise && typeof ecoleObj.devise === "string" && ecoleObj.devise.includes("[SAH_CONFIG]")) {
    try {
      const cfg = JSON.parse(ecoleObj.devise.split("[SAH_CONFIG]")[1] || "{}");
      if (cfg && cfg.bareme_config && typeof cfg.bareme_config === "object") {
        return cfg.bareme_config;
      }
    } catch (_) {}
  }
  return null;
}

function getBaremeConfigEcole(ecole = null) {
  const direct = _extraireBaremeDepuisObjetEcole(ecole);
  if (direct) return direct;

  const ecoleId = ecole && typeof ecole === "object" ? ecole.id : null;
  if (typeof window !== "undefined" && window.ECOLE_ACTIVE_CONFIG) {
    if (!ecoleId || !window.ECOLE_ACTIVE_CONFIG.id || String(window.ECOLE_ACTIVE_CONFIG.id) === String(ecoleId)) {
      const actif = _extraireBaremeDepuisObjetEcole(window.ECOLE_ACTIVE_CONFIG);
      if (actif) return actif;
    }
  }

  if (typeof localStorage !== "undefined") {
    if (ecoleId) {
      try {
        const rawEcBar = localStorage.getItem("SAH_BAREME_CONFIG_" + ecoleId);
        if (rawEcBar) return JSON.parse(rawEcBar);
      } catch (_) {}
      try {
        const ecCache = JSON.parse(localStorage.getItem("SAH_ECOLE_" + ecoleId) || "null");
        const fromCache = _extraireBaremeDepuisObjetEcole(ecCache);
        if (fromCache) return fromCache;
      } catch (_) {}
    }
    if (!ecoleId || (typeof window !== "undefined" && window.ECOLE_ACTIVE_CONFIG?.id && String(window.ECOLE_ACTIVE_CONFIG.id) === String(ecoleId))) {
      try {
        const raw = localStorage.getItem("SAH_BAREME_CONFIG");
        if (raw) return JSON.parse(raw);
      } catch (_) {}
    }
  }
  return null;
}

function getMatieresNiveau(niveauBase, ecole = null, options = null) {
  if (typeof estClasseEtendue === "function" && estClasseEtendue(niveauBase)) {
    const regles = getMatieresConfigEtendues(ecole, {
      niveauBase,
      annee: options?.annee || options?.annee_scolaire || null,
      type: options?.type || null,
      classe: options?.classe || null,
      serie: options?.serie || options?.filiere || null,
      inclureInactives: Boolean(options?.inclureInactives)
    });
    if (Array.isArray(regles)) return regles.map(r => r.nom);
  }
  const config = getBaremeConfigEcole(ecole);
  if (config && config.matieres_par_niveau && Array.isArray(config.matieres_par_niveau[niveauBase])) {
    const perso = [];
    config.matieres_par_niveau[niveauBase].forEach(m => {
      const propre = String(m || "").trim().toUpperCase();
      if (propre && !perso.includes(propre)) perso.push(propre);
    });
    if (perso.length > 0) return perso;
  }
  return [...(MATIERES[niveauBase] || [])];
}

// Barème par défaut (avec prise en compte des réglages personnalisés de l'école)
function getMaxNoteDefaut(niveauBase, matiere, ecole = null, options = null) {
  if (!matiere) return 10;

  if (typeof estClasseEtendue === "function" && estClasseEtendue(niveauBase)) {
    const regle = getRegleMatiereEtendue(ecole, niveauBase, matiere, options);
    if (regle && typeof regle.note_max === "number" && !isNaN(regle.note_max) && regle.note_max > 0) {
      return regle.note_max;
    }
    return 20;
  }

  // 1. Vérifier si un barème personnalisé a été configuré par l'établissement
  const config = getBaremeConfigEcole(ecole);
  if (config && config.points_max) {
    const mMaj = matiere.toUpperCase().trim();
    if (config.points_max[niveauBase] && config.points_max[niveauBase][mMaj] !== undefined) {
      const val = Number(config.points_max[niveauBase][mMaj]);
      if (!isNaN(val) && val > 0) return val;
    }
    if (config.points_max["TOUS"] && config.points_max["TOUS"][mMaj] !== undefined) {
      const val = Number(config.points_max["TOUS"][mMaj]);
      if (!isNaN(val) && val > 0) return val;
    }
  }

  if (estCollege(niveauBase)) return 20;
  if (niveauBase === "MATERNELLE 1" || niveauBase === "MATERNELLE 2") return 10;

  const mNorm = matiere.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

  // Matières notées sur 20 dans le primaire
  if (
    mNorm === "JE SAIS ECRIRE LES MOTS" ||
    mNorm === "ORTHOGRAPHE / DICTEE" ||
    mNorm === "ORTHOGRAPHE / DICTÉE" ||
    mNorm === "DICTEE" ||
    mNorm === "DICTÉE" ||
    mNorm === "ORTHOGRAPHE" ||
    mNorm === "FRANCAIS" ||
    mNorm === "FRANÇAIS" ||
    mNorm === "LECTURE" ||
    mNorm === "EXPRESSION ECRITE" ||
    mNorm === "EXPRESSION ÉCRITE"
  ) {
    return 20;
  }
  if (niveauBase === "CE2" || niveauBase === "CM1" || niveauBase === "CM2") {
    if (mNorm === "MATHEMATIQUES" || mNorm === "MATHÉMATIQUES" || mNorm === "MATHS") return 20;
  }
  if (niveauBase === "CM1" || niveauBase === "CM2") {
    if (["ETUDE DE TEXTE", "ÉTUDE DE TEXTE", "PROBLEME", "PROBLÈME"].includes(mNorm)) return 20;
  }
  return 10;
}

// ─── Coefficients collège (repris de l'ancien Code.gs) ───
const COEFFICIENTS_COLLEGE = {
  "6 EME": { "FRANÇAIS": 2 },
  "5 EME": { "FRANÇAIS": 2 },
  "4 EME": { "FRANÇAIS": 3, "MATHÉMATIQUES": 3, "PCT": 3, "ANGLAIS": 2, "SCIENCES HUMAINES": 2, "ÉDUCATION SOCIALE": 2, "SVT": 2 },
  "3 EME": { "FRANÇAIS": 3, "MATHÉMATIQUES": 3, "PCT": 3, "ANGLAIS": 2, "SCIENCES HUMAINES": 2, "ÉDUCATION SOCIALE": 2, "SVT": 2 }
};

function getCoefficient(niveauBase, matiere, ecole = null, options = null) {
  if (typeof estClasseEtendue === "function" && estClasseEtendue(niveauBase)) {
    const regle = getRegleMatiereEtendue(ecole, niveauBase, matiere, options);
    if (regle && typeof regle.coefficient === "number" && !isNaN(regle.coefficient) && regle.coefficient >= 0) {
      return regle.coefficient;
    }
    return 1;
  }
  if (!estCollege(niveauBase)) return 1;
  const mMaj = matiere.toUpperCase().trim();

  // 1. Vérifier si un coefficient personnalisé a été configuré par l'école
  const config = getBaremeConfigEcole(ecole);
  if (config && config.coefficients) {
    if (config.coefficients[niveauBase] && config.coefficients[niveauBase][mMaj] !== undefined) {
      const val = Number(config.coefficients[niveauBase][mMaj]);
      if (!isNaN(val) && val > 0) return val;
    }
    if (config.coefficients["TOUS_COLLEGE"] && config.coefficients["TOUS_COLLEGE"][mMaj] !== undefined) {
      const val = Number(config.coefficients["TOUS_COLLEGE"][mMaj]);
      if (!isNaN(val) && val > 0) return val;
    }
  }

  const coeffs = COEFFICIENTS_COLLEGE[niveauBase];
  return (coeffs && coeffs[mMaj]) || 1;
}

function indexVersLettreRang(index) {
  let n = Math.max(0, Math.floor(Number(index) || 0));
  let res = "";
  while (true) {
    res = String.fromCharCode(97 + (n % 26)) + res;
    n = Math.floor(n / 26) - 1;
    if (n < 0) break;
  }
  return res;
}

function attribuerRangsAvecExAequo(liste, getScore, setResult, tolerance = 0.0001) {
  if (!Array.isArray(liste) || liste.length === 0) return liste;
  let i = 0;
  while (i < liste.length) {
    const scoreRef = Number(getScore(liste[i])) || 0;
    let j = i + 1;
    while (j < liste.length && Math.abs((Number(getScore(liste[j])) || 0) - scoreRef) <= tolerance) {
      j++;
    }
    const rang = i + 1;
    const tailleGroupe = j - i;
    for (let k = i; k < j; k++) {
      const lettre = tailleGroupe > 1 ? indexVersLettreRang(k - i) : "";
      setResult(liste[k], rang, lettre);
    }
    i = j;
  }
  return liste;
}

function formatRangFr(rangInput, lettreOpt = "", sexeOpt = "") {
  let rang = rangInput;
  let lettre = lettreOpt || "";
  let sexe = sexeOpt || "";
  if (rangInput && typeof rangInput === "object") {
    rang = rangInput.rang ?? rangInput.rangAnnuel;
    lettre = rangInput.rangLettre ?? rangInput.rangAnnuelLettre ?? rangInput.lettre ?? lettreOpt ?? "";
    sexe = rangInput.sexe ?? sexeOpt ?? "";
  }
  const n = parseInt(rang, 10);
  if (!n || isNaN(n)) return "—";
  const estFeminin = String(sexe || "").trim().toUpperCase().startsWith("F");
  const base = n === 1 ? (estFeminin ? "1ère" : "1er") : `${n}e`;
  const suf = String(lettre || "").trim();
  return suf ? `${base} ${suf}` : base;
}

/**
 * Extrait la devise propre d'une école en retirant toute métadonnée JSON d'abonnement ([SAH_CONFIG]).
 * Ignore les anciennes mentions "non defini".
 */
function extraireDevisePropre(deviseTexte, valeurParDefaut = "") {
  if (!deviseTexte || typeof deviseTexte !== "string") return valeurParDefaut;
  const marqueur = "[SAH_CONFIG]";
  const index = deviseTexte.indexOf(marqueur);
  const propre = (index !== -1 ? deviseTexte.slice(0, index) : deviseTexte).trim();
  if (!propre || propre.toLowerCase() === "non defini" || propre.toLowerCase() === "non défini") {
    return valeurParDefaut;
  }
  return propre;
}

/**
 * Extrait infailliblement le véritable nom d'une école (empêche tout affichage 'undefined' ou 'null')
 */
function extraireNomEcole(ecole, valeurParDefaut = "ÉTABLISSEMENT SCOLAIRE") {
  if (!ecole) return valeurParDefaut;
  if (typeof ecole === "string") {
    const s = ecole.trim();
    if (s && s !== "undefined" && s !== "null" && s !== "[object Object]") {
      if (s.toLowerCase().startsWith("undefined")) {
        const reste = s.slice(9).trim();
        return reste ? reste : valeurParDefaut;
      }
      return s;
    }
    return valeurParDefaut;
  }
  if (Array.isArray(ecole)) {
    for (const item of ecole) {
      const n = extraireNomEcole(item, "");
      if (n) return n;
    }
    return valeurParDefaut;
  }
  if (typeof ecole === "object") {
    const candidats = [
      ecole.nom,
      ecole.nom_ecole,
      ecole.name,
      ecole.nomEcole,
      ecole.ecole_nom,
      ecole.school_name,
      ecole.libelle,
      ecole.denomination,
      ecole.designation,
      ecole.etablissement,
      ecole.titre,
      ecole.title,
      ecole.ecole?.nom,
      ecole.ecole?.nom_ecole,
      ecole.ecole?.name,
      ecole.ecoles?.nom,
      ecole.ecoles?.nom_ecole,
      ecole.ecoles?.name
    ];
    for (const c of candidats) {
      if (c && typeof c === "string") {
        const trimmed = c.trim();
        if (trimmed && trimmed !== "undefined" && trimmed !== "null" && trimmed !== "[object Object]") {
          if (trimmed.toLowerCase().startsWith("undefined")) {
            const reste = trimmed.slice(9).trim();
            return reste ? reste : valeurParDefaut;
          }
          return trimmed;
        }
      }
    }
    if (ecole.lieu && typeof ecole.lieu === "string" && ecole.lieu.trim()) {
      return `ÉTABLISSEMENT (${ecole.lieu.trim()})`;
    }
  }
  return valeurParDefaut;
}

/**
 * Normalise un objet école pour garantir que la propriété .nom est toujours le vrai nom
 */
function normaliserEcole(ecole, ecoleIdAlternative = null) {
  if (!ecole && !ecoleIdAlternative) return null;
  let ec = ecole;
  if (Array.isArray(ec)) {
    ec = ec.find(item => item && (item.nom || item.name || item.nom_ecole)) || ec[0] || null;
  }
  if (!ec && ecoleIdAlternative) {
    ec = { id: ecoleIdAlternative };
  }
  if (!ec || typeof ec !== "object") {
    return { id: ecoleIdAlternative || "", nom: extraireNomEcole(ec, "ÉTABLISSEMENT SCOLAIRE") };
  }

  const res = { ...ec };
  const targetId = res.id || ecoleIdAlternative;
  if (!res.id && ecoleIdAlternative) res.id = ecoleIdAlternative;

  // Fusionner les renseignements étendus sauvegardés dans [SAH_CONFIG] ou localStorage SAH_ECOLE_<id>
  const champsEtendus = ["pays", "region", "dre", "iepp", "adresse", "lieu", "email", "telephone", "telephones"];
  if (res.devise && typeof res.devise === "string" && res.devise.includes("[SAH_CONFIG]")) {
    try {
      const cfg = JSON.parse(res.devise.split("[SAH_CONFIG]")[1] || "{}");
      if (cfg && cfg.infos_ecole && typeof cfg.infos_ecole === "object") {
        champsEtendus.forEach(k => {
          const valAct = res[k];
          const videAct = valAct === undefined || valAct === null || valAct === "" || (Array.isArray(valAct) && valAct.length === 0);
          const valCfg = cfg.infos_ecole[k];
          const videCfg = valCfg === undefined || valCfg === null || valCfg === "" || (Array.isArray(valCfg) && valCfg.length === 0);
          if (videAct && !videCfg) {
            res[k] = valCfg;
          }
        });
      }
      if (!res.bareme_config && cfg && cfg.bareme_config && typeof cfg.bareme_config === "object") {
        res.bareme_config = cfg.bareme_config;
      }
      if (!res.type_etablissement && (cfg?.type_etablissement || cfg?.infos_ecole?.type_etablissement)) {
        res.type_etablissement = cfg.type_etablissement || cfg.infos_ecole.type_etablissement;
      }
      if (!res.cycles_autorises && Array.isArray(cfg?.cycles_autorises) && cfg.cycles_autorises.length > 0) {
        res.cycles_autorises = cfg.cycles_autorises;
      }
      if (!res.nb_cycles && cfg?.nb_cycles) {
        res.nb_cycles = Number(cfg.nb_cycles) || undefined;
      }
      if (!res.mode_organisation_pedagogique && cfg?.mode_organisation_pedagogique) {
        res.mode_organisation_pedagogique = cfg.mode_organisation_pedagogique;
      }
      if (!res.regles_calcul && cfg?.regles_calcul && typeof cfg.regles_calcul === "object") {
        res.regles_calcul = cfg.regles_calcul;
      }
      if (!res.config_extension && cfg?.config_extension && typeof cfg.config_extension === "object") {
        res.config_extension = cfg.config_extension;
      }
    } catch (_) {}
  }

  if (targetId && typeof localStorage !== "undefined") {
    try {
      const ecCache = JSON.parse(localStorage.getItem("SAH_ECOLE_" + targetId) || "null");
      if (ecCache && typeof ecCache === "object") {
        champsEtendus.forEach(k => {
          const valAct = res[k];
          const videAct = valAct === undefined || valAct === null || valAct === "" || (Array.isArray(valAct) && valAct.length === 0);
          const valCache = ecCache[k];
          const videCache = valCache === undefined || valCache === null || valCache === "" || (Array.isArray(valCache) && valCache.length === 0);
          if (videAct && !videCache) {
            res[k] = valCache;
          }
        });
        if ((!res.devise || !String(res.devise).trim()) && ecCache.devise) {
          res.devise = ecCache.devise;
        }
        if (!res.bareme_config && ecCache.bareme_config) {
          res.bareme_config = ecCache.bareme_config;
        }
        if (!res.type_etablissement && ecCache.type_etablissement) {
          res.type_etablissement = ecCache.type_etablissement;
        }
        if (!res.cycles_autorises && Array.isArray(ecCache.cycles_autorises) && ecCache.cycles_autorises.length > 0) {
          res.cycles_autorises = ecCache.cycles_autorises;
        }
        if (!res.nb_cycles && ecCache.nb_cycles) {
          res.nb_cycles = Number(ecCache.nb_cycles) || undefined;
        }
        if (!res.mode_organisation_pedagogique && ecCache.mode_organisation_pedagogique) {
          res.mode_organisation_pedagogique = ecCache.mode_organisation_pedagogique;
        }
        if (!res.regles_calcul && ecCache.regles_calcul) {
          res.regles_calcul = ecCache.regles_calcul;
        }
        if (!res.config_extension && ecCache.config_extension) {
          res.config_extension = ecCache.config_extension;
        }
      }
    } catch (_) {}
  }

  const nomPropre = extraireNomEcole(res, "");
  if (nomPropre && nomPropre !== "undefined" && !nomPropre.toLowerCase().startsWith("undefined")) {
    res.nom = nomPropre;
  } else if (targetId && typeof localStorage !== "undefined") {
    const cachedNom = localStorage.getItem("SAH_ECOLE_ACTIVE_NOM");
    if (cachedNom && cachedNom !== "undefined" && cachedNom !== "null" && !cachedNom.toLowerCase().startsWith("undefined")) {
      res.nom = cachedNom;
    } else {
      try {
        const ecCache = JSON.parse(localStorage.getItem("SAH_ECOLE_" + targetId) || "null");
        if (ecCache) {
          const nomCache = extraireNomEcole(ecCache, "");
          if (nomCache) res.nom = nomCache;
        }
      } catch (_) {}
    }
  }

  if (!res.nom || res.nom === "undefined" || res.nom === "null" || res.nom.toLowerCase().startsWith("undefined")) {
    res.nom = res.lieu ? `ÉTABLISSEMENT (${res.lieu.toUpperCase()})` : "ÉTABLISSEMENT SCOLAIRE";
  }

  if (typeof enrichirEcoleAvecLogo === "function") {
    enrichirEcoleAvecLogo(res, res.id);
  }

  return res;
}

/**
 * Extrait et met en forme l'ensemble des renseignements enregistrés par l'établissement
 * pour affichage complet dans les en-têtes des bulletins (Collège & Primaire/Maternelle).
 */
function extraireInfosCompletesEcole(ecole) {
  const ec = (ecole && typeof ecole === "object") ? (normaliserEcole(ecole, ecole.id) || ecole) : {};
  const nettoyer = (v) => {
    if (v === undefined || v === null) return "";
    const s = String(v).trim();
    return (!s || s === "undefined" || s === "null" || s === "[object Object]") ? "" : s;
  };

  const nom = extraireNomEcole(ec, "ÉTABLISSEMENT SCOLAIRE");
  const pays = nettoyer(ec.pays);
  const region = nettoyer(ec.region);
  const dre = nettoyer(ec.dre);
  const iepp = nettoyer(ec.iepp);
  const deviseBrute = extraireDevisePropre(ec.devise, "");
  const devise = (deviseBrute && deviseBrute.toLowerCase() !== "non defini") ? deviseBrute : "";
  const email = nettoyer(ec.email);

  const adr = nettoyer(ec.adresse);
  const lieu = nettoyer(ec.lieu);
  let adresse = "";
  if (adr && lieu) {
    const aLow = adr.toLowerCase();
    const lLow = lieu.toLowerCase();
    if (aLow === lLow || aLow.includes(lLow)) adresse = adr;
    else if (lLow.includes(aLow)) adresse = lieu;
    else adresse = `${adr} — ${lieu}`;
  } else {
    adresse = adr || lieu;
  }

  let telephones = "";
  if (Array.isArray(ec.telephones) && ec.telephones.length > 0) {
    const items = ec.telephones
      .map(t => {
        const num = nettoyer(t?.numero);
        if (!num) return "";
        const lbl = nettoyer(t?.label);
        return (lbl && lbl.toLowerCase() !== "principal") ? `${num} (${lbl})` : num;
      })
      .filter(Boolean);
    telephones = items.join(" / ");
  }
  if (!telephones) {
    telephones = nettoyer(ec.telephone || ec.tel);
  }

  return { nom, pays, region, dre, iepp, devise, email, adresse, telephones };
}

// Nettoyer d'éventuelles anciennes clés globales pouvant mélanger les logos entre écoles
try {
  if (typeof localStorage !== "undefined") localStorage.removeItem("SAH_LOGO_ECOLE_ACTIVE");
  if (typeof sessionStorage !== "undefined") sessionStorage.removeItem("SAH_LOGO_ECOLE_ACTIVE");
} catch (_) {}

function estLogoValide(val) {
  if (!val || typeof val !== "string") return false;
  const t = val.trim();
  return t.length > 0 && t !== "null" && t !== "undefined" && t !== "[object Object]";
}

let _sahLogoRondDefautCache = null;

/**
 * Génère le logo par défaut : un rond net avec « LOGO » centré à l'intérieur.
 */
function genererLogoRondDefaut() {
  if (_sahLogoRondDefautCache) return _sahLogoRondDefautCache;

  if (typeof document !== "undefined") {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 300;
      canvas.height = 300;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, 300, 300);
        const cx = 150;
        const cy = 150;

        // Cercle principal blanc + bordure sombre nette
        ctx.beginPath();
        ctx.arc(cx, cy, 134, 0, Math.PI * 2);
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.strokeStyle = "#0F172A";
        ctx.lineWidth = 8;
        ctx.stroke();

        // Fin anneau intérieur
        ctx.beginPath();
        ctx.arc(cx, cy, 120, 0, Math.PI * 2);
        ctx.strokeStyle = "#CBD5E1";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Texte « LOGO » centré à l'intérieur du rond
        ctx.font = "900 54px 'Helvetica Neue', Arial, sans-serif";
        ctx.fillStyle = "#0F172A";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("LOGO", cx, cy + 2);

        _sahLogoRondDefautCache = canvas.toDataURL("image/png");
        return _sahLogoRondDefautCache;
      }
    } catch (_) {}
  }

  // Repli SVG vectoriel si canvas indisponible
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><circle cx="150" cy="150" r="134" fill="#FFFFFF" stroke="#0F172A" stroke-width="8"/><circle cx="150" cy="150" r="120" fill="none" stroke="#CBD5E1" stroke-width="2"/><text x="150" y="168" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="900" font-size="54" fill="#0F172A">LOGO</text></svg>`;
  _sahLogoRondDefautCache = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  return _sahLogoRondDefautCache;
}

/**
 * Récupère STRICTEMENT le logo de l'école ciblée (par son id) sans jamais
 * emprunter le logo d'une autre école. Retourne null si aucun logo personnalisé n'est défini.
 */
function recupererLogoEcole(ecoleOuId) {
  let ecoleId = null;
  if (typeof ecoleOuId === "string") {
    ecoleId = ecoleOuId.trim() || null;
  } else if (ecoleOuId && typeof ecoleOuId === "object") {
    ecoleId = ecoleOuId.id ? String(ecoleOuId.id).trim() : null;
    if (estLogoValide(ecoleOuId.logo_url)) {
      return ecoleOuId.logo_url;
    }
    if (estLogoValide(ecoleOuId.logo)) {
      return ecoleOuId.logo;
    }
    if (ecoleOuId.devise && typeof ecoleOuId.devise === "string" && ecoleOuId.devise.includes("[SAH_CONFIG]")) {
      try {
        const jsonPart = ecoleOuId.devise.split("[SAH_CONFIG]")[1];
        if (jsonPart) {
          const cfg = JSON.parse(jsonPart);
          if (cfg && estLogoValide(cfg.logo_url)) {
            return cfg.logo_url;
          }
        }
      } catch (_) {}
    }
    // Si l'objet serveur complet indique explicitement une absence de logo (logo_url === ""), ne pas ressusciter d'ancien cache
    if (Object.prototype.hasOwnProperty.call(ecoleOuId, "logo_url") && ecoleOuId.logo_url === "" && Object.prototype.hasOwnProperty.call(ecoleOuId, "devise")) {
      return null;
    }
  }

  if (!ecoleId) {
    return null;
  }

  // 0. Cache mémoire / IndexedDB dédié STRICTEMENT à cet ecoleId
  if (typeof window !== "undefined" && window.SAH_STORAGE?.getBlobSync) {
    const idbLogo = window.SAH_STORAGE.getBlobSync("logo:" + ecoleId);
    if (estLogoValide(idbLogo)) return idbLogo;
  }

  // 1. Clé dédiée STRICTEMENT à cet ecoleId en localStorage
  if (typeof localStorage !== "undefined") {
    try {
      const spec = localStorage.getItem("SAH_LOGO_ECOLE_" + ecoleId);
      if (estLogoValide(spec)) return spec;
    } catch (_) {}
  }

  // 2. Clé dédiée STRICTEMENT à cet ecoleId en sessionStorage
  if (typeof sessionStorage !== "undefined") {
    try {
      const sess = sessionStorage.getItem("SAH_LOGO_ECOLE_" + ecoleId);
      if (estLogoValide(sess)) return sess;
    } catch (_) {}
  }

  // 3. Configuration en mémoire UNIQUEMENT si elle correspond exactement au même ecoleId
  if (typeof window !== "undefined" && window.ECOLE_ACTIVE_CONFIG && String(window.ECOLE_ACTIVE_CONFIG.id) === ecoleId) {
    const act = window.ECOLE_ACTIVE_CONFIG;
    if (estLogoValide(act.logo_url)) return act.logo_url;
    if (estLogoValide(act.logo)) return act.logo;
  }

  // 4. Datastore local unifié UNIQUEMENT pour l'entrée ayant le même ecoleId
  try {
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    if (store && Array.isArray(store.ecoles)) {
      const ec = store.ecoles.find(e => e && String(e.id) === ecoleId);
      if (ec) {
        if (estLogoValide(ec.logo_url)) return ec.logo_url;
        if (estLogoValide(ec.logo)) return ec.logo;
      }
    }
  } catch (_) {}

  return null;
}

/**
 * Enrichit un objet école en lui injectant UNIQUEMENT son propre logo personnalisé
 */
function enrichirEcoleAvecLogo(ecole, ecoleIdAlternative) {
  if (!ecole && !ecoleIdAlternative) return ecole;
  const cible = (ecole && typeof ecole === "object") ? ecole : {};
  if (!cible.id && ecoleIdAlternative) cible.id = ecoleIdAlternative;
  const logo = recupererLogoEcole(cible.id ? cible : ecoleIdAlternative);
  if (logo) {
    cible.logo_url = logo;
    cible.logo = logo;
  }
  return cible;
}

/**
 * Enregistre localement le logo STRICTEMENT pour l'école donnée
 */
function enregistrerLogoEcoleLocal(ecoleId, dataUrl) {
  if (!ecoleId || !estLogoValide(dataUrl)) return;
  const eid = String(ecoleId).trim();
  if (typeof window !== "undefined" && window.SAH_STORAGE?.saveBlob) {
    window.SAH_STORAGE.saveBlob("logo:" + eid, dataUrl).catch(() => {});
  }
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.removeItem("SAH_LOGO_ECOLE_ACTIVE");
      const okTs = typeof sahSafeSetLocalStorage === "function"
        ? sahSafeSetLocalStorage("SAH_LOGO_TIMESTAMP_" + eid, String(Date.now()))
        : true;
      if (String(dataUrl).length <= 120000) {
        if (typeof sahSafeSetLocalStorage === "function") {
          sahSafeSetLocalStorage("SAH_LOGO_ECOLE_" + eid, dataUrl);
        } else {
          localStorage.setItem("SAH_LOGO_ECOLE_" + eid, dataUrl);
        }
      } else {
        // Éviter de saturer localStorage : IndexedDB conserve le logo complet
        try { localStorage.removeItem("SAH_LOGO_ECOLE_" + eid); } catch (_) {}
      }
      if (!okTs) {
        try { localStorage.setItem("SAH_LOGO_TIMESTAMP_" + eid, String(Date.now())); } catch (_) {}
      }
    } catch (e) {
      console.warn("Notice stockage local logo:", e);
    }
  }
  if (typeof sessionStorage !== "undefined") {
    try {
      sessionStorage.removeItem("SAH_LOGO_ECOLE_ACTIVE");
      if (String(dataUrl).length <= 120000) {
        sessionStorage.setItem("SAH_LOGO_ECOLE_" + eid, dataUrl);
      } else {
        sessionStorage.removeItem("SAH_LOGO_ECOLE_" + eid);
      }
    } catch (_) {}
  }

  if (typeof window !== "undefined") {
    if (window.ECOLE_ACTIVE_CONFIG && String(window.ECOLE_ACTIVE_CONFIG.id) === eid) {
      window.ECOLE_ACTIVE_CONFIG.logo_url = dataUrl;
      window.ECOLE_ACTIVE_CONFIG.logo = dataUrl;
    }

    try {
      window.dispatchEvent(new CustomEvent("sah_logo_modifie", { detail: { ecole_id: eid, logo_url: dataUrl } }));
    } catch (_) {}
  }

  try {
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    if (store && Array.isArray(store.ecoles)) {
      const idx = store.ecoles.findIndex(e => e && String(e.id) === eid);
      if (idx !== -1) {
        store.ecoles[idx].logo_url = dataUrl;
        store.ecoles[idx].logo = dataUrl;
      } else {
        store.ecoles.push({ id: eid, logo_url: dataUrl, logo: dataUrl });
      }
      if (typeof saveLocalStore === "function") saveLocalStore(store);
    }
  } catch (_) {}
}

/**
 * Supprime le logo localement STRICTEMENT pour l'école donnée
 */
function supprimerLogoEcoleLocal(ecoleId) {
  const eid = ecoleId ? String(ecoleId).trim() : "";
  if (typeof window !== "undefined" && eid && window.SAH_STORAGE?.deleteBlob) {
    window.SAH_STORAGE.deleteBlob("logo:" + eid).catch(() => {});
  }
  if (typeof localStorage !== "undefined") {
    try {
      if (eid) localStorage.removeItem("SAH_LOGO_ECOLE_" + eid);
      localStorage.removeItem("SAH_LOGO_ECOLE_ACTIVE");
      if (eid) {
        if (typeof sahSafeSetLocalStorage === "function") {
          sahSafeSetLocalStorage("SAH_LOGO_TIMESTAMP_" + eid, String(Date.now()));
        } else {
          localStorage.setItem("SAH_LOGO_TIMESTAMP_" + eid, String(Date.now()));
        }
        const rawEc = localStorage.getItem("SAH_ECOLE_" + eid);
        if (rawEc) {
          const obj = JSON.parse(rawEc);
          if (obj && typeof obj === "object") {
            obj.logo_url = "";
            obj.logo = "";
            if (typeof sahSafeSetLocalStorage === "function") {
              sahSafeSetLocalStorage("SAH_ECOLE_" + eid, JSON.stringify(obj));
            } else {
              localStorage.setItem("SAH_ECOLE_" + eid, JSON.stringify(obj));
            }
          }
        }
      }
    } catch (_) {}
  }
  if (typeof sessionStorage !== "undefined") {
    try {
      if (eid) sessionStorage.removeItem("SAH_LOGO_ECOLE_" + eid);
      sessionStorage.removeItem("SAH_LOGO_ECOLE_ACTIVE");
    } catch (_) {}
  }
  if (typeof window !== "undefined") {
    if (window.ECOLE_ACTIVE_CONFIG && (!eid || String(window.ECOLE_ACTIVE_CONFIG.id) === eid)) {
      window.ECOLE_ACTIVE_CONFIG.logo_url = "";
      window.ECOLE_ACTIVE_CONFIG.logo = "";
    }
    try {
      window.dispatchEvent(new CustomEvent("sah_logo_modifie", { detail: { ecole_id: eid, logo_url: "" } }));
    } catch (_) {}
  }
  try {
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    if (store && Array.isArray(store.ecoles) && eid) {
      const idx = store.ecoles.findIndex(e => e && String(e.id) === eid);
      if (idx !== -1) {
        store.ecoles[idx].logo_url = "";
        store.ecoles[idx].logo = "";
        if (typeof saveLocalStore === "function") saveLocalStore(store);
      }
    }
  } catch (_) {}
}

function estSignatureValide(val) {
  if (!val || typeof val !== "string") return false;
  const s = val.trim();
  if (!s || s === "null" || s === "undefined") return false;
  return /^(data:image\/|https?:\/\/|\/|\.\/)/i.test(s) && s.length > 20;
}

function recupererSignatureDirecteur(ecoleOuId) {
  let ecoleId = null;
  if (typeof ecoleOuId === "string") {
    ecoleId = ecoleOuId.trim() || null;
  } else if (ecoleOuId && typeof ecoleOuId === "object") {
    ecoleId = ecoleOuId.id ? String(ecoleOuId.id).trim() : null;
    if (estSignatureValide(ecoleOuId.signature_url)) {
      return ecoleOuId.signature_url;
    }
    if (ecoleOuId.devise && typeof ecoleOuId.devise === "string" && ecoleOuId.devise.includes("[SAH_CONFIG]")) {
      try {
        const jsonPart = ecoleOuId.devise.split("[SAH_CONFIG]")[1];
        if (jsonPart) {
          const cfg = JSON.parse(jsonPart);
          if (cfg && estSignatureValide(cfg.signature_url)) {
            return cfg.signature_url;
          }
        }
      } catch (_) {}
    }
    if (Object.prototype.hasOwnProperty.call(ecoleOuId, "signature_url") && ecoleOuId.signature_url === "" && Object.prototype.hasOwnProperty.call(ecoleOuId, "devise")) {
      return null;
    }
  }

  if (!ecoleId) return null;

  if (typeof window !== "undefined" && window.SAH_STORAGE?.getBlobSync) {
    const idbSig = window.SAH_STORAGE.getBlobSync("signature:" + ecoleId);
    if (estSignatureValide(idbSig)) return idbSig;
  }

  if (typeof localStorage !== "undefined") {
    try {
      const spec = localStorage.getItem("SAH_SIGNATURE_ECOLE_" + ecoleId);
      if (estSignatureValide(spec)) return spec;
    } catch (_) {}
  }

  if (typeof sessionStorage !== "undefined") {
    try {
      const sess = sessionStorage.getItem("SAH_SIGNATURE_ECOLE_" + ecoleId);
      if (estSignatureValide(sess)) return sess;
    } catch (_) {}
  }

  if (typeof window !== "undefined" && window.ECOLE_ACTIVE_CONFIG && String(window.ECOLE_ACTIVE_CONFIG.id) === ecoleId) {
    if (estSignatureValide(window.ECOLE_ACTIVE_CONFIG.signature_url)) {
      return window.ECOLE_ACTIVE_CONFIG.signature_url;
    }
  }

  try {
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    if (store && Array.isArray(store.ecoles)) {
      const ec = store.ecoles.find(e => e && String(e.id) === ecoleId);
      if (ec && estSignatureValide(ec.signature_url)) return ec.signature_url;
    }
  } catch (_) {}

  return null;
}

function enrichirEcoleAvecSignature(ecole, ecoleIdAlternative) {
  if (!ecole && !ecoleIdAlternative) return ecole;
  const cible = (ecole && typeof ecole === "object") ? ecole : {};
  if (!cible.id && ecoleIdAlternative) cible.id = ecoleIdAlternative;
  const sig = recupererSignatureDirecteur(cible.id ? cible : ecoleIdAlternative);
  if (sig) {
    cible.signature_url = sig;
  }
  return cible;
}

function enregistrerSignatureDirecteurLocal(ecoleId, dataUrl) {
  if (!ecoleId || !estSignatureValide(dataUrl)) return;
  const eid = String(ecoleId).trim();
  if (typeof window !== "undefined" && window.SAH_STORAGE?.saveBlob) {
    window.SAH_STORAGE.saveBlob("signature:" + eid, dataUrl).catch(() => {});
  }
  if (typeof localStorage !== "undefined") {
    try {
      if (String(dataUrl).length <= 120000) {
        if (typeof sahSafeSetLocalStorage === "function") {
          sahSafeSetLocalStorage("SAH_SIGNATURE_ECOLE_" + eid, dataUrl);
        } else {
          localStorage.setItem("SAH_SIGNATURE_ECOLE_" + eid, dataUrl);
        }
      } else {
        try { localStorage.removeItem("SAH_SIGNATURE_ECOLE_" + eid); } catch (_) {}
      }
    } catch (_) {}
  }
  if (typeof sessionStorage !== "undefined") {
    try {
      if (String(dataUrl).length <= 120000) {
        sessionStorage.setItem("SAH_SIGNATURE_ECOLE_" + eid, dataUrl);
      } else {
        sessionStorage.removeItem("SAH_SIGNATURE_ECOLE_" + eid);
      }
    } catch (_) {}
  }
  if (typeof window !== "undefined") {
    if (window.ECOLE_ACTIVE_CONFIG && String(window.ECOLE_ACTIVE_CONFIG.id) === eid) {
      window.ECOLE_ACTIVE_CONFIG.signature_url = dataUrl;
    }
    try {
      window.dispatchEvent(new CustomEvent("sah_signature_modifie", { detail: { ecole_id: eid, signature_url: dataUrl } }));
    } catch (_) {}
  }
  try {
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    if (store && Array.isArray(store.ecoles)) {
      const idx = store.ecoles.findIndex(e => e && String(e.id) === eid);
      if (idx !== -1) {
        store.ecoles[idx].signature_url = dataUrl;
      } else {
        store.ecoles.push({ id: eid, signature_url: dataUrl });
      }
      if (typeof saveLocalStore === "function") saveLocalStore(store);
    }
  } catch (_) {}
}

function supprimerSignatureDirecteurLocal(ecoleId) {
  const eid = ecoleId ? String(ecoleId).trim() : "";
  if (typeof window !== "undefined" && eid && window.SAH_STORAGE?.deleteBlob) {
    window.SAH_STORAGE.deleteBlob("signature:" + eid).catch(() => {});
  }
  if (typeof localStorage !== "undefined" && eid) {
    try {
      localStorage.removeItem("SAH_SIGNATURE_ECOLE_" + eid);
      const rawEc = localStorage.getItem("SAH_ECOLE_" + eid);
      if (rawEc) {
        const obj = JSON.parse(rawEc);
        if (obj && typeof obj === "object") {
          obj.signature_url = "";
          if (typeof sahSafeSetLocalStorage === "function") {
            sahSafeSetLocalStorage("SAH_ECOLE_" + eid, JSON.stringify(obj));
          } else {
            localStorage.setItem("SAH_ECOLE_" + eid, JSON.stringify(obj));
          }
        }
      }
    } catch (_) {}
  }
  if (typeof sessionStorage !== "undefined" && eid) {
    try { sessionStorage.removeItem("SAH_SIGNATURE_ECOLE_" + eid); } catch (_) {}
  }
  if (typeof window !== "undefined") {
    if (window.ECOLE_ACTIVE_CONFIG && (!eid || String(window.ECOLE_ACTIVE_CONFIG.id) === eid)) {
      window.ECOLE_ACTIVE_CONFIG.signature_url = "";
    }
    try {
      window.dispatchEvent(new CustomEvent("sah_signature_modifie", { detail: { ecole_id: eid, signature_url: "" } }));
    } catch (_) {}
  }
  try {
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    if (store && Array.isArray(store.ecoles) && eid) {
      const idx = store.ecoles.findIndex(e => e && String(e.id) === eid);
      if (idx !== -1) {
        store.ecoles[idx].signature_url = "";
        if (typeof saveLocalStore === "function") saveLocalStore(store);
      }
    }
  } catch (_) {}
}

if (typeof window !== "undefined") {
  window.extraireDevisePropre = extraireDevisePropre;
  window.extraireNomEcole = extraireNomEcole;
  window.normaliserEcole = normaliserEcole;
  window.extraireInfosCompletesEcole = extraireInfosCompletesEcole;
  window.genererLogoRondDefaut = genererLogoRondDefaut;
  window.recupererLogoEcole = recupererLogoEcole;
  window.enrichirEcoleAvecLogo = enrichirEcoleAvecLogo;
  window.enregistrerLogoEcoleLocal = enregistrerLogoEcoleLocal;
  window.supprimerLogoEcoleLocal = supprimerLogoEcoleLocal;
  window.estSignatureValide = estSignatureValide;
  window.recupererSignatureDirecteur = recupererSignatureDirecteur;
  window.enrichirEcoleAvecSignature = enrichirEcoleAvecSignature;
  window.enregistrerSignatureDirecteurLocal = enregistrerSignatureDirecteurLocal;
  window.supprimerSignatureDirecteurLocal = supprimerSignatureDirecteurLocal;
}

function getMention(moyenneGenerale, admis) {
  const pct = Number(moyenneGenerale) * 5; // conversion exacte /20 -> % (ex: 12/20 -> 60%, 14.67/20 -> 73.35%)
  if (admis) {
    if (pct >= 90) return "Excellent";
    if (pct >= 80) return "Très Bien";
    if (pct >= 70) return "Bien";
    if (pct >= 60) return "Assez Bien";
    return "Passable";
  }
  if (pct >= 40) return "Insuffisant";
  if (pct >= 30) return "Très Insuffisant";
  return "Mal";
}

function getAppreciationCollege(moySur20) {
  const m = Number(moySur20);
  if (isNaN(m)) return "—";
  if (m >= 18) return "Excellent";
  if (m >= 16) return "Très-bien";
  if (m >= 14) return "Bien";
  if (m >= 12) return "Assez-bien";
  if (m >= 10) return "Passable";
  if (m >= 8) return "Médiocre";
  if (m >= 6) return "Insuffisant";
  if (m >= 4) return "Très insuffisant";
  return "Mal";
}

function getAppreciationTravailCollege(moySur20) {
  const mention = getAppreciationCollege(moySur20);
  if (!mention || mention === "—") return "—";
  return `Travail ${mention}`;
}

function getDecisionConseilCollege(moyAnnuelle) {
  const m = Number(moyAnnuelle);
  if (isNaN(m)) return "";
  return m >= 10 ? "Passe en classe supérieure" : "Redouble la classe";
}

function formatRangCollegeFr(rangInput, lettreOpt = "", sexeOpt = "") {
  let rang = rangInput;
  let lettre = lettreOpt || "";
  let sexe = sexeOpt || "";
  if (rangInput && typeof rangInput === "object") {
    rang = rangInput.rang ?? rangInput.rangAnnuel;
    lettre = rangInput.rangLettre ?? rangInput.rangAnnuelLettre ?? rangInput.lettre ?? lettreOpt ?? "";
    sexe = rangInput.sexe ?? sexeOpt ?? "";
  }
  const n = parseInt(rang, 10);
  if (!n || isNaN(n)) return "—";
  const estFeminin = String(sexe || "").trim().toUpperCase().startsWith("F");
  const base = n === 1 ? (estFeminin ? "1 ère" : "1 er") : `${n} ème`;
  const suf = String(lettre || "").trim();
  return suf ? `${base} ${suf}` : base;
}

function normaliserCleMatiereBulletin(m) {
  const norm = String(m || "")
    .toUpperCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
  if (norm === "FRANCAIS") return "FRANCAIS";
  if (norm === "ANGLAIS") return "ANGLAIS";
  if (norm === "SCIENCES HUMAINES" || norm === "SCIENCE HUMAINE" || norm === "HISTO GEO" || norm === "HISTOIRE GEOGRAPHIE") return "HISTO-GEO";
  if (norm === "EDUCATION SOCIALE" || norm === "ECM" || norm === "EDUCATION CIVIQUE ET MORALE") return "ECM";
  if (norm === "MATHEMATIQUES" || norm === "MATHS" || norm === "MATHEMATIQUE") return "MATHS";
  if (norm === "PCT" || norm === "PHYSIQUE CHIMIE" || norm === "PHYSIQUE CHIMIE TECHNOLOGIE") return "PCT";
  if (norm === "SVT" || norm === "SCIENCES DE LA VIE ET DE LA TERRE") return "SVT";
  if (norm === "EPS" || norm === "EDUCATION PHYSIQUE ET SPORTIVE") return "EPS";
  if (norm === "ART MENAGER" || norm === "ARTS MENAGERS") return "ART MENAGER";
  if (norm === "EDUCATION MUSICALE" || norm === "MUSIQUE") return "MUSIQUE";
  if (norm === "EWE") return "EWE";
  if (norm === "EDUCATION ARTISTIQUE" || norm === "DESSIN") return "EDUCATION ARTISTIQUE";
  return norm;
}

function nombreEntierEnLettresFr(n) {
  const unites = ["Zéro","Un","Deux","Trois","Quatre","Cinq","Six","Sept","Huit","Neuf","Dix","Onze","Douze","Treize","Quatorze","Quinze","Seize","Dix-Sept","Dix-Huit","Dix-Neuf"];
  const dizaines = ["","","Vingt","Trente","Quarante","Cinquante","Soixante","Soixante","Quatre-Vingt","Quatre-Vingt"];
  const num = Math.max(0, Math.min(99, Math.floor(Number(n) || 0)));
  if (num < 20) return unites[num];
  const d = Math.floor(num / 10);
  const u = num % 10;
  if (d === 7 || d === 9) {
    const val = 10 + u;
    if (d === 7 && val === 11) return "Soixante et Onze";
    return `${dizaines[d]}-${unites[val]}`;
  }
  if (u === 0) return dizaines[d];
  if (u === 1 && d !== 8) return `${dizaines[d]} et Un`;
  return `${dizaines[d]}-${unites[u]}`;
}

function nombreEnLettresFr(valeur) {
  const num = Number(valeur);
  if (isNaN(num)) return "—";
  const arrondi = Number(num.toFixed(2));
  const str = arrondi.toFixed(2);
  const [entStr, decStr] = str.split(".");
  const entTxt = nombreEntierEnLettresFr(parseInt(entStr, 10));
  if (decStr === "00") return `${entTxt} Virgule Zéro Zéro`;
  if (decStr[0] === "0") {
    return `${entTxt} Virgule Zéro ${nombreEntierEnLettresFr(parseInt(decStr[1], 10))}`;
  }
  return `${entTxt} Virgule ${nombreEntierEnLettresFr(parseInt(decStr, 10))}`;
}

function getStatutScolaireEleve(eleve) {
  if (!eleve) return "";
  const direct = eleve.statut_scolaire || eleve.statut || "";
  if (direct === "Nouveau" || direct === "Ancien") return direct;
  if (eleve.id && typeof localStorage !== "undefined") {
    try {
      const saved = localStorage.getItem("SAH_ELEVE_STATUT_" + eleve.id);
      if (saved === "Nouveau" || saved === "Ancien") return saved;
    } catch (_) {}
  }
  return "";
}

function setStatutScolaireEleve(eleveId, statut) {
  if (!eleveId) return;
  const val = (statut === "Nouveau" || statut === "Ancien") ? statut : "";
  if (typeof localStorage !== "undefined") {
    try {
      if (val) localStorage.setItem("SAH_ELEVE_STATUT_" + eleveId, val);
      else localStorage.removeItem("SAH_ELEVE_STATUT_" + eleveId);
    } catch (_) {}
  }
  try {
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    if (store && Array.isArray(store.eleves)) {
      const el = store.eleves.find(e => String(e.id) === String(eleveId));
      if (el) {
        if (val) el.statut_scolaire = val;
        else delete el.statut_scolaire;
        if (typeof saveLocalStore === "function") saveLocalStore(store);
      }
    }
  } catch (_) {}
}

if (typeof window !== "undefined") {
  window.indexVersLettreRang = indexVersLettreRang;
  window.attribuerRangsAvecExAequo = attribuerRangsAvecExAequo;
  window.formatRangFr = formatRangFr;
  window.getAppreciationCollege = getAppreciationCollege;
  window.getAppreciationTravailCollege = getAppreciationTravailCollege;
  window.getDecisionConseilCollege = getDecisionConseilCollege;
  window.formatRangCollegeFr = formatRangCollegeFr;
  window.normaliserCleMatiereBulletin = normaliserCleMatiereBulletin;
  window.nombreEnLettresFr = nombreEnLettresFr;
  window.getStatutScolaireEleve = getStatutScolaireEleve;
  window.setStatutScolaireEleve = setStatutScolaireEleve;
  window.CLASSES_PRIMAIRE = CLASSES_PRIMAIRE;
  window.CLASSES_LYCEE_GENERAL = CLASSES_LYCEE_GENERAL;
  window.CLASSES_LYCEE_TECHNIQUE = CLASSES_LYCEE_TECHNIQUE;
  window.CLASSES_PROFESSIONNEL = CLASSES_PROFESSIONNEL;
  window.CLASSES_CENTRE_FORMATION = CLASSES_CENTRE_FORMATION;
  window.CATALOGUE_NIVEAUX_PAR_TYPE = CATALOGUE_NIVEAUX_PAR_TYPE;
  window.getTypeEtablissementExplicite = getTypeEtablissementExplicite;
  window.getCyclesAutorisesEcole = getCyclesAutorisesEcole;
  window.resoudreContexteCyclesEcoleSah = resoudreContexteCyclesEcoleSah;
  window.estEcoleMultiCycles = estEcoleMultiCycles;
  window.getNbCyclesEcole = getNbCyclesEcole;
  window.formaterResumeCyclesEcole = formaterResumeCyclesEcole;
  window.detecterTypeClasse = detecterTypeClasse;
  window.formaterLibelleNiveau = formaterLibelleNiveau;
  window.getNiveauxGroupesPourEcole = getNiveauxGroupesPourEcole;
  window.getNiveauxAutorisesPourEcole = getNiveauxAutorisesPourEcole;
  window.construireOptionsSelectNiveaux = construireOptionsSelectNiveaux;
}

// ─── Calcule le classement complet d'une classe pour une période donnée ───
// notesRows : tableau brut { eleve_id, matiere, type_note, valeur } (table "notes")
function calculerRapportClasse(eleves, notesRows, niveauBase, ecole = null, options = null) {
  if (typeof estClasseEtendue === "function" && estClasseEtendue(niveauBase) && typeof calculerRapportClasseEtendue === "function") {
    return calculerRapportClasseEtendue(eleves, notesRows, niveauBase, ecole, options || {});
  }
  const college = estCollege(niveauBase);
  const parEleve = {};
  eleves.forEach(e => {
    parEleve[e.id] = {
      id: e.id,
      nom: e.nom,
      sexe: e.sexe,
      total: 0,
      nb: 0,
      totalPondere: 0,
      totalCoeffs: 0,
      notes: {},
      matieresDetails: {}
    };
  });

  const matieresComposeesSet = new Set();
  const maxNoteDetecteeParMatiere = {};
  const matiereUniqueUp = options && options.matiereUniquement
    ? String(options.matiereUniquement).toUpperCase().trim()
    : "";

  (notesRows || []).forEach(r => {
    if (r.valeur === null || r.valeur === undefined || String(r.valeur).trim() === "" || isNaN(Number(r.valeur))) {
      return;
    }
    if (matiereUniqueUp && String(r.matiere || "").toUpperCase().trim() !== matiereUniqueUp) {
      return;
    }
    const item = parEleve[r.eleve_id];
    if (!item) return;

    const valNum = Number(r.valeur);
    matieresComposeesSet.add(r.matiere);
    item.notes[r.matiere + (college ? "_" + r.type_note : "")] = r.valeur;
    if (!college) item.total += valNum;
    item.nb++;

    if (!college) {
      const baremeTheorique = getMaxNoteDefaut(niveauBase, r.matiere, ecole);
      const baremeCourant = maxNoteDetecteeParMatiere[r.matiere] || baremeTheorique;
      if (valNum > 10 && baremeCourant <= 10) {
        maxNoteDetecteeParMatiere[r.matiere] = Math.max(20, valNum);
      } else if (!maxNoteDetecteeParMatiere[r.matiere]) {
        maxNoteDetecteeParMatiere[r.matiere] = baremeTheorique;
      }
    }
  });

  // Conserver l'ordre configuré du niveau pour les matières composées
  const matieresNiveau = getMatieresNiveau(niveauBase, ecole);
  const matieresComposees = matieresNiveau.filter(m => matieresComposeesSet.has(m));
  // Ajouter d'éventuelles matières personnalisées hors liste standard
  matieresComposeesSet.forEach(m => {
    if (!matieresComposees.includes(m)) matieresComposees.push(m);
  });

  // Pour le Collège : calcul officiel par matière :
  // Moy. classe = (Note 1 + Note devoir)/2 ; Moy. sur 20 = (Moy. classe + Note Comp.)/2 ; Moy. Coef = Moy. sur 20 * coef
  if (college) {
    Object.values(parEleve).forEach(item => {
      if (item.nb === 0) return;
      matieresComposees.forEach(m => {
        const rawN1 = item.notes[m + "_INTERROGATION"];
        const rawNd = item.notes[m + "_DEVOIR"];
        const rawNc = item.notes[m + "_COMPOSITION"];
        const n1 = (rawN1 !== undefined && rawN1 !== null && rawN1 !== "" && !isNaN(Number(rawN1))) ? Number(rawN1) : null;
        const nd = (rawNd !== undefined && rawNd !== null && rawNd !== "" && !isNaN(Number(rawNd))) ? Number(rawNd) : null;
        const nc = (rawNc !== undefined && rawNc !== null && rawNc !== "" && !isNaN(Number(rawNc))) ? Number(rawNc) : null;

        if (n1 === null && nd === null && nc === null) return;

        let moyClasse = null;
        if (n1 !== null && nd !== null) moyClasse = (n1 + nd) / 2;
        else if (n1 !== null) moyClasse = n1;
        else if (nd !== null) moyClasse = nd;

        let moySur20 = 0;
        if (moyClasse !== null && nc !== null) moySur20 = (moyClasse + nc) / 2;
        else if (nc !== null) moySur20 = nc;
        else if (moyClasse !== null) moySur20 = moyClasse;

        const coeff = getCoefficient(niveauBase, m, ecole);
        const moyCoef = moySur20 * coeff;

        item.matieresDetails[m] = {
          matiere: m,
          n1,
          nd,
          nc,
          moyClasse,
          moySur20,
          coeff,
          moyCoef,
          rang: null
        };
        item.totalPondere += moyCoef;
        item.totalCoeffs += coeff;
      });
      item.total = Number(item.totalPondere.toFixed(2));
    });

    // Calcul du rang par matière dans la classe (avec ex aequo a, b, c...)
    matieresComposees.forEach(m => {
      const candidats = Object.values(parEleve)
        .filter(item => item.matieresDetails && item.matieresDetails[m])
        .sort((a, b) => (b.matieresDetails[m].moySur20 - a.matieresDetails[m].moySur20) || a.nom.localeCompare(b.nom));
      attribuerRangsAvecExAequo(
        candidats,
        (item) => item.matieresDetails[m].moySur20,
        (item, rangM, lettreM) => {
          item.matieresDetails[m].rang = rangM;
          item.matieresDetails[m].rangLettre = lettreM;
          item.matieresDetails[m].sexe = item.sexe || "";
        }
      );
    });
  }

  // Calcul du total maximum réel basé STRICTEMENT sur les matières réellement composées
  let totalMaxPoints = 0;
  if (college) {
    matieresComposees.forEach(m => {
      totalMaxPoints += getCoefficient(niveauBase, m, ecole) * 20;
    });
  } else {
    matieresComposees.forEach(m => {
      const bareme = maxNoteDetecteeParMatiere[m] || getMaxNoteDefaut(niveauBase, m, ecole);
      totalMaxPoints += bareme;
    });
  }

  // Condition de réussite : 50% du total maximum réel (soit seuil = totalMaxPoints / 2)
  const seuil = college ? 10 : (totalMaxPoints / 2);

  const resultats = Object.values(parEleve)
    .filter(item => item.nb > 0)
    .map(item => {
      if (college) {
        let totalMaxEleve = 0;
        Object.values(item.matieresDetails || {}).forEach(d => {
          totalMaxEleve += (d.coeff || 1) * 20;
        });
        item.totalMax = totalMaxEleve || totalMaxPoints;
        item.moyenneGenerale = item.totalCoeffs > 0 ? (item.totalPondere / item.totalCoeffs) : 0;
        item.pourcentage = (item.moyenneGenerale / 20) * 100;
        item.seuil = 10;
        item.admis = item.moyenneGenerale >= 10;
      } else {
        item.total = Number(item.total.toFixed(2));
        item.totalMax = totalMaxPoints;
        // Moyenne /20 = (Total obtenu ÷ Total maximum réel) × 20
        item.moyenneGenerale = totalMaxPoints > 0 ? (item.total / totalMaxPoints) * 20 : 0;
        // Pourcentage = (Total obtenu ÷ Total maximum réel) × 100
        item.pourcentage = totalMaxPoints > 0 ? (item.total / totalMaxPoints) * 100 : 0;
        item.seuil = seuil;
        // Admis(e) = Total obtenu >= 50% du total maximum réel
        item.admis = item.total >= seuil;
      }
      item.mention = getMention(item.moyenneGenerale, item.admis);
      return item;
    })
    .sort((a, b) => (college ? (b.moyenneGenerale - a.moyenneGenerale) : (b.total - a.total)) || a.nom.localeCompare(b.nom));

  attribuerRangsAvecExAequo(
    resultats,
    (item) => (college ? item.moyenneGenerale : item.total),
    (item, rangVal, lettreVal) => {
      item.rang = rangVal;
      item.rangLettre = lettreVal;
    }
  );

  const fillesInscrites = eleves.filter(e => e.sexe === "F").length;
  const garconsInscrits = eleves.filter(e => e.sexe === "M").length;
  const composants = resultats.length;
  const fillesComposantes = resultats.filter(r => r.sexe === "F").length;
  const garconsComposants = resultats.filter(r => r.sexe === "M").length;

  const admis = resultats.filter(r => r.admis).length;
  const fillesAdmis = resultats.filter(r => r.admis && r.sexe === "F").length;
  const garconsAdmis = resultats.filter(r => r.admis && r.sexe === "M").length;

  const ajournes = composants - admis;
  const fillesAjournees = fillesComposantes - fillesAdmis;
  const garconsAjournes = garconsComposants - garconsAdmis;

  const pctTotal = composants > 0 ? ((admis / composants) * 100).toFixed(2) : "0.00";
  const pctFilles = fillesComposantes > 0 ? ((fillesAdmis / fillesComposantes) * 100).toFixed(2) : "0.00";
  const pctGarcons = garconsComposants > 0 ? ((garconsAdmis / garconsComposants) * 100).toFixed(2) : "0.00";

  const sommeMoyennes = resultats.reduce((s, r) => s + r.moyenneGenerale, 0);
  const moyenneClasse = composants > 0 ? (sommeMoyennes / composants).toFixed(2) : "0.00";
  const moyenneMax = resultats.length > 0 ? resultats[0].moyenneGenerale.toFixed(2) : "0.00";
  const eleveMax = resultats.length > 0 ? resultats[0].nom : "—";
  const moyenneMin = resultats.length > 0 ? resultats[resultats.length - 1].moyenneGenerale.toFixed(2) : "0.00";
  const eleveMin = resultats.length > 0 ? resultats[resultats.length - 1].nom : "—";

  let pointMax = "0.00";
  let elevePointMax = "—";
  let pointMin = "0.00";
  let elevePointMin = "—";

  if (resultats.length > 0) {
    const triPoints = [...resultats].sort((a, b) => (college ? (b.totalPondere - a.totalPondere) : (b.total - a.total)));
    const topP = triPoints[0];
    const botP = triPoints[triPoints.length - 1];
    pointMax = (college ? topP.totalPondere : topP.total).toFixed(2);
    elevePointMax = topP.nom;
    pointMin = (college ? botP.totalPondere : botP.total).toFixed(2);
    elevePointMin = botP.nom;
  }

  // Statistiques par matière (uniquement sur les matières réellement composées)
  const statsMatieres = Array.from(matieresComposees).map(m => {
    const max = maxNoteDetecteeParMatiere[m] || getMaxNoteDefaut(niveauBase, m, ecole);
    const coeff = getCoefficient(niveauBase, m, ecole);
    const notesMatiere = [];
    resultats.forEach(r => {
      const v = college
        ? r.matieresDetails?.[m]?.moySur20
        : r.notes[m];
      if (v !== undefined && v !== null && v !== "" && !isNaN(Number(v))) {
        notesMatiere.push(Number(v));
      }
    });
    const nbNotes = notesMatiere.length;
    const forte = nbNotes > 0 ? Number(Math.max(...notesMatiere).toFixed(2)) : 0;
    const faible = nbNotes > 0 ? Number(Math.min(...notesMatiere).toFixed(2)) : 0;
    const som = notesMatiere.reduce((a, b) => a + b, 0);
    const moy = nbNotes > 0 ? (som / nbNotes).toFixed(2) : "0.00";
    const seuilMat = college ? 10 : (max / 2);
    const nbAdmis = notesMatiere.filter(n => n >= seuilMat).length;
    const pct = nbNotes > 0 ? ((nbAdmis / nbNotes) * 100).toFixed(1) : "0.0";
    return {
      matiere: m,
      maxNote: max,
      coeff,
      nbNotes,
      noteForte: forte,
      noteFaible: faible,
      moyenne: moy,
      nbAdmis,
      pourcentage: pct
    };
  });

  const sommePoints = resultats.reduce((s, r) => s + (college ? Number(r.totalPondere || 0) : Number(r.total || 0)), 0);
  const pointMoyen = composants > 0 ? (sommePoints / composants).toFixed(2) : "0.00";

  return {
    resultats,
    matieresComposees: Array.from(matieresComposees),
    statsMatieres,
    stats: {
      estCollege: college,
      filles: fillesInscrites,
      garcons: garconsInscrits,
      totalInscrits: eleves.length,
      composants,
      fillesComposantes,
      garconsComposants,
      admis,
      fillesAdmis,
      garconsAdmis,
      ajournes,
      fillesAjournees,
      garconsAjournes,
      pourcentage: pctTotal,
      pourcentageFilles: pctFilles,
      pourcentageGarcons: pctGarcons,
      moyenneClasse,
      moyenneMax,
      eleveMax,
      moyenneMin,
      eleveMin,
      sommePoints: Number(sommePoints.toFixed(2)),
      pointMoyen,
      pointMax,
      elevePointMax,
      pointMin,
      elevePointMin,
      totalMaxPoints,
      seuil
    }
  };
}

// ============================================================================
//  MOTEUR PÉDAGOGIQUE CENTRAL — TYPES ÉTENDUS
//  Lycée général · Lycée technique · Établissement professionnel · Centre de formation
//  (Primaire et Collège restent 100 % isolés et inchangés)
// ============================================================================
const TYPES_ETABLISSEMENT_ETENDUS = [
  "lycee_general",
  "lycee_technique",
  "professionnel",
  "centre_formation"
];

const TYPES_MATIERE_ETENDUE = [
  { id: "generale",        label: "Générale" },
  { id: "technique",       label: "Technique" },
  { id: "professionnelle", label: "Professionnelle" },
  { id: "pratique",        label: "Travaux pratiques / Pratique" },
  { id: "stage",           label: "Stage" }
];

const CLASSES_BASE_LYCEE_GENERAL = ["2NDE", "1ERE", "TLE"];
const CLASSES_BASE_LYCEE_TECHNIQUE = ["2NDE", "1ERE", "TLE"];
const CLASSES_BASE_PROFESSIONNEL = ["CAP 1", "CAP 2", "BT 1", "BT 2", "BT 3", "BP 1", "BP 2"];
const CLASSES_BASE_CENTRE_FORMATION = ["ANNEE 1", "ANNEE 2", "SESSION 1", "SESSION 2", "MODULE 1", "MODULE 2", "MODULE 3"];

const SPECIALITES_TECHNIQUES_CATALOGUE = [
  { code: "G1", nom: "G1 (Secrétariat / Administration)" },
  { code: "G2", nom: "G2 (Comptabilité / Gestion)" },
  { code: "G3", nom: "G3 (Commerce / Marketing)" },
  { code: "F1", nom: "F1 (Construction mécanique)" },
  { code: "F2", nom: "F2 (Électronique)" },
  { code: "F3", nom: "F3 (Électrotechnique)" },
  { code: "F4", nom: "F4 (Génie civil / Bâtiment)" },
  { code: "ELECTRICITE", nom: "Électricité" },
  { code: "ELECTRONIQUE", nom: "Électronique" },
  { code: "MECANIQUE", nom: "Mécanique" },
  { code: "GENIE CIVIL", nom: "Génie civil" },
  { code: "BATIMENT", nom: "Bâtiment" },
  { code: "CONSTRUCTION METALLIQUE", nom: "Construction métallique" },
  { code: "INFORMATIQUE", nom: "Informatique" },
  { code: "MAINTENANCE INFORMATIQUE", nom: "Maintenance informatique" },
  { code: "RESEAUX INFORMATIQUES", nom: "Réseaux informatiques" },
  { code: "COMPTABILITE", nom: "Comptabilité" },
  { code: "GESTION", nom: "Gestion" }
];

const FILIERES_PRO_CATALOGUE = [
  { code: "SECRETARIAT", nom: "Secrétariat" },
  { code: "COMPTABILITE", nom: "Comptabilité" },
  { code: "GESTION", nom: "Gestion" },
  { code: "COUTURE", nom: "Couture" },
  { code: "HOTELLERIE", nom: "Hôtellerie" },
  { code: "RESTAURATION", nom: "Restauration" },
  { code: "INFORMATIQUE", nom: "Informatique" },
  { code: "ELECTRICITE", nom: "Électricité" },
  { code: "MAINTENANCE", nom: "Maintenance" }
];

const FORMATIONS_CENTRE_CATALOGUE = [
  { code: "BUREAUTIQUE", nom: "Bureautique" },
  { code: "INFORMATIQUE", nom: "Informatique" },
  { code: "COMPTABILITE", nom: "Comptabilité" },
  { code: "SECRETARIAT", nom: "Secrétariat" },
  { code: "ELECTRICITE", nom: "Électricité" },
  { code: "MAINTENANCE", nom: "Maintenance" },
  { code: "COUTURE", nom: "Couture" },
  { code: "GESTION", nom: "Gestion" }
];

function _mkMat(nom, coefficient, noteMax = 20, obligatoire = true, typeMatiere = "generale", volumeHoraire = 2, compteMoyenne = true, compteClassement = true) {
  const propre = String(nom || "").trim().toUpperCase();
  const code = propre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 24);
  return {
    id: "mat_" + code.toLowerCase(),
    nom: propre,
    code,
    coefficient: Number(coefficient),
    note_max: Number(noteMax) > 0 ? Number(noteMax) : 20,
    obligatoire: obligatoire !== false,
    actif: true,
    volume_horaire: Number(volumeHoraire) >= 0 ? Number(volumeHoraire) : 0,
    type_matiere: typeMatiere || "generale",
    compte_moyenne: compteMoyenne !== false,
    compte_classement: compteClassement !== false,
    source: "defaut"
  };
}

function getMatieresInitialesSuggerees(type, classe, serie = "") {
  const t = String(type || "").toLowerCase().trim();
  const c = String(classe || "").toUpperCase().trim();
  const s = String(serie || "").toUpperCase().trim();

  if (t === "lycee_general") {
    const estA = (s === "A" || s === "A4" || s.startsWith("A"));
    const estC = (s === "C");
    const estD = (s === "D");
    const estG = (s === "G");
    const estTle = c.includes("TLE") || c.includes("TERM");
    const est1ere = c.includes("1ERE") || c.includes("PREM");

    if (estA) {
      const base = [
        _mkMat("FRANÇAIS", estTle ? 4 : 4, 20, true, "generale", 5),
        _mkMat("PHILOSOPHIE", estTle ? 4 : (est1ere ? 2 : 0), 20, true, "generale", estTle ? 4 : 2),
        _mkMat("MATHÉMATIQUES", 2, 20, true, "generale", 2),
        _mkMat("ANGLAIS", 3, 20, true, "generale", 3),
        _mkMat("AUTRES LANGUES", 2, 20, true, "generale", 2),
        _mkMat("HISTOIRE", 2, 20, true, "generale", 2),
        _mkMat("GÉOGRAPHIE", 2, 20, true, "generale", 2),
        _mkMat("SVT", 1, 20, true, "generale", 2),
        _mkMat("INFORMATIQUE", 1, 20, false, "technique", 2, true, true),
        _mkMat("ÉDUCATION PHYSIQUE ET SPORTIVE", 1, 20, false, "pratique", 2, true, true)
      ];
      return estTle || est1ere ? base : base.filter(m => m.nom !== "PHILOSOPHIE");
    }
    if (estC) {
      const base = [
        _mkMat("MATHÉMATIQUES", estTle ? 6 : 5, 20, true, "generale", 7),
        _mkMat("PHYSIQUE", estTle ? 4 : 3, 20, true, "generale", 4),
        _mkMat("CHIMIE", 3, 20, true, "generale", 3),
        _mkMat("FRANÇAIS", 3, 20, true, "generale", 4),
        _mkMat("ANGLAIS", 2, 20, true, "generale", 2),
        _mkMat("HISTOIRE", 1, 20, true, "generale", 1),
        _mkMat("GÉOGRAPHIE", 1, 20, true, "generale", 1),
        _mkMat("SVT", 2, 20, true, "generale", 2),
        _mkMat("INFORMATIQUE", 2, 20, true, "technique", 2),
        _mkMat("ÉDUCATION PHYSIQUE ET SPORTIVE", 1, 20, false, "pratique", 2, true, true)
      ];
      if (estTle || est1ere) base.splice(4, 0, _mkMat("PHILOSOPHIE", 2, 20, true, "generale", 2));
      return base;
    }
    if (estD) {
      const base = [
        _mkMat("SVT", estTle ? 5 : 4, 20, true, "generale", 5),
        _mkMat("MATHÉMATIQUES", 4, 20, true, "generale", 5),
        _mkMat("SCIENCES PHYSIQUES", 4, 20, true, "generale", 5),
        _mkMat("FRANÇAIS", 3, 20, true, "generale", 4),
        _mkMat("ANGLAIS", 2, 20, true, "generale", 2),
        _mkMat("HISTOIRE", 1, 20, true, "generale", 1),
        _mkMat("GÉOGRAPHIE", 1, 20, true, "generale", 1),
        _mkMat("INFORMATIQUE", 1, 20, false, "technique", 2, true, true),
        _mkMat("ÉDUCATION PHYSIQUE ET SPORTIVE", 1, 20, false, "pratique", 2, true, true)
      ];
      if (estTle || est1ere) base.splice(4, 0, _mkMat("PHILOSOPHIE", 2, 20, true, "generale", 2));
      return base;
    }
    if (estG) {
      const base = [
        _mkMat("ÉCONOMIE", 4, 20, true, "generale", 4),
        _mkMat("MATHÉMATIQUES", 3, 20, true, "generale", 3),
        _mkMat("FRANÇAIS", 3, 20, true, "generale", 4),
        _mkMat("ANGLAIS", 2, 20, true, "generale", 2),
        _mkMat("HISTOIRE", 1, 20, true, "generale", 1),
        _mkMat("GÉOGRAPHIE", 2, 20, true, "generale", 2),
        _mkMat("INFORMATIQUE", 2, 20, true, "technique", 3),
        _mkMat("ÉDUCATION PHYSIQUE ET SPORTIVE", 1, 20, false, "pratique", 2, true, true)
      ];
      if (estTle || est1ere) base.splice(3, 0, _mkMat("PHILOSOPHIE", 2, 20, true, "generale", 2));
      return base;
    }
    return [
      _mkMat("FRANÇAIS", 3, 20, true, "generale", 4),
      _mkMat("MATHÉMATIQUES", 3, 20, true, "generale", 4),
      _mkMat("ANGLAIS", 2, 20, true, "generale", 2),
      _mkMat("HISTOIRE", 2, 20, true, "generale", 2),
      _mkMat("GÉOGRAPHIE", 2, 20, true, "generale", 2),
      _mkMat("SVT", 2, 20, true, "generale", 2),
      _mkMat("SCIENCES PHYSIQUES", 2, 20, true, "generale", 2),
      _mkMat("INFORMATIQUE", 1, 20, false, "technique", 2),
      _mkMat("ÉDUCATION PHYSIQUE ET SPORTIVE", 1, 20, false, "pratique", 2)
    ];
  }

  if (t === "lycee_technique") {
    const isCompta = /G1|G2|G3|COMPTA|GESTION|SECRET/.test(s);
    if (isCompta) {
      return [
        _mkMat("FRANÇAIS", 2, 20, true, "generale", 3),
        _mkMat("MATHÉMATIQUES APPLIQUÉES", 3, 20, true, "generale", 3),
        _mkMat("ANGLAIS", 2, 20, true, "generale", 2),
        _mkMat("COMPTABILITÉ", 4, 20, true, "technique", 5),
        _mkMat("GESTION & ORGANISATION", 3, 20, true, "technique", 4),
        _mkMat("INFORMATIQUE DE GESTION", 3, 20, true, "pratique", 4),
        _mkMat("STAGE EN ENTREPRISE", 2, 20, false, "stage", 0, true, true)
      ];
    }
    return [
      _mkMat("FRANÇAIS", 2, 20, true, "generale", 2),
      _mkMat("MATHÉMATIQUES", 3, 20, true, "generale", 4),
      _mkMat("ANGLAIS TECHNIQUE", 2, 20, true, "generale", 2),
      _mkMat(s ? `TECHNOLOGIE (${s})` : "TECHNOLOGIE SPÉCIALISÉE", 4, 20, true, "technique", 4),
      _mkMat("DESSIN / SCHÉMA TECHNIQUE", 3, 20, true, "technique", 3),
      _mkMat("TRAVAUX PRATIQUES / ATELIER", 4, 20, true, "pratique", 6),
      _mkMat("STAGE EN ENTREPRISE", 2, 20, false, "stage", 0, true, true)
    ];
  }

  if (t === "professionnel") {
    return [
      _mkMat("EXPRESSION FRANÇAISE", 2, 20, true, "generale", 2),
      _mkMat("MATHÉMATIQUES PROFESSIONNELLES", 2, 20, true, "generale", 2),
      _mkMat(s ? `TECHNIQUE MÉTIER (${s})` : "TECHNIQUE PROFESSIONNELLE", 4, 20, true, "professionnelle", 5),
      _mkMat("TRAVAUX PRATIQUES", 4, 20, true, "pratique", 6),
      _mkMat("HYGIÈNE, SÉCURITÉ & QUALITÉ", 1, 20, true, "professionnelle", 2),
      _mkMat("STAGE PRATIQUE", 3, 20, false, "stage", 0, true, true)
    ];
  }

  if (t === "centre_formation") {
    return [
      _mkMat(s ? `MODULE FONDAMENTAL (${s})` : "MODULE FONDAMENTAL", 3, 20, true, "professionnelle", 12),
      _mkMat("TRAVAUX PRATIQUES GUIDÉS", 4, 20, true, "pratique", 16),
      _mkMat("PROJET / APPLICATION", 3, 20, true, "pratique", 8),
      _mkMat("STAGE / IMMERSION", 2, 20, false, "stage", 0, true, true)
    ];
  }

  return [];
}

function estTypeEtendu(typeId) {
  return TYPES_ETABLISSEMENT_ETENDUS.includes(String(typeId || "").toLowerCase().trim());
}

function estClasseEtendue(niveauBase) {
  if (!niveauBase) return false;
  const n = String(niveauBase).toUpperCase().trim();
  if (CLASSES_PRIMAIRE.includes(n) || CLASSES_COLLEGE.includes(n)) return false;
  const t = detecterTypeClasse(n);
  return estTypeEtendu(t);
}

function decomposerNiveauEtendu(niveauBase, typeHint = "") {
  const n = String(niveauBase || "").toUpperCase().trim();
  const type = estTypeEtendu(typeHint) ? String(typeHint).toLowerCase().trim() : (detecterTypeClasse(n) || "lycee_general");
  let classe = n;
  let serie = "";

  if (type === "lycee_general" || type === "lycee_technique") {
    const m = n.match(/^(2NDE|1ERE|TLE)\s+(.+)$/i);
    if (m) {
      classe = m[1].toUpperCase();
      serie = m[2].toUpperCase().trim();
    } else if (/^(2NDE|1ERE|TLE)$/i.test(n)) {
      classe = n;
      serie = "";
    }
  } else if (type === "professionnel") {
    const m = n.match(/^(CAP\s*\d|BT\s*\d|BP\s*\d|BEP\s*\d|BAC\s*PRO\s*\d?)\s+(.+)$/i);
    if (m) {
      classe = m[1].toUpperCase().replace(/\s+/g, " ").trim();
      serie = m[2].toUpperCase().trim();
    }
  } else if (type === "centre_formation") {
    const m = n.match(/^(ANNEE\s*\d|SESSION\s*\d|MODULE\s*\d|FORMATION\s*\d?)\s+(.+)$/i);
    if (m) {
      classe = m[1].toUpperCase().replace(/\s+/g, " ").trim();
      serie = m[2].toUpperCase().trim();
    }
  }
  return { type, classe, serie };
}

function construireCleOrganisationEtendue(type, classe, serie = "") {
  const t = String(type || "lycee_general").toLowerCase().trim();
  const c = String(classe || "").toUpperCase().trim().replace(/\s+/g, " ");
  const s = String(serie || "").toUpperCase().trim().replace(/\s+/g, " ");
  return `${t}|${c}|${s}`;
}

function getAnneeScolaireActiveEcole(ecole = null, classe = null) {
  if (classe && classe.annee_scolaire && String(classe.annee_scolaire).trim()) {
    return String(classe.annee_scolaire).trim();
  }
  if (ecole && ecole.annee_scolaire && String(ecole.annee_scolaire).trim()) {
    return String(ecole.annee_scolaire).trim();
  }
  if (typeof window !== "undefined" && window.ANNEE_SCOLAIRE_ACTUELLE) {
    return String(window.ANNEE_SCOLAIRE_ACTUELLE).trim();
  }
  const now = new Date();
  const y = now.getFullYear();
  return now.getMonth() >= 8 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}

function normaliserRegleMatiereEtendue(obj) {
  if (!obj) return null;
  if (typeof obj === "string") {
    return _mkMat(obj, 1, 20, true, "generale", 0, true, true);
  }
  const nom = String(obj.nom || obj.matiere || "").trim().toUpperCase();
  if (!nom) return null;
  const code = String(obj.code || nom.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 24)).toUpperCase();
  const rawCoef = obj.coefficient !== undefined && obj.coefficient !== null && obj.coefficient !== "" ? Number(obj.coefficient) : 1;
  const coef = (!isNaN(rawCoef) && rawCoef >= 0) ? rawCoef : 1;
  const rawMax = obj.note_max !== undefined && obj.note_max !== null && obj.note_max !== "" ? Number(obj.note_max) : 20;
  const noteMax = (!isNaN(rawMax) && rawMax > 0) ? rawMax : 20;
  const rawVh = obj.volume_horaire !== undefined && obj.volume_horaire !== null && obj.volume_horaire !== "" ? Number(obj.volume_horaire) : 0;
  const vh = (!isNaN(rawVh) && rawVh >= 0) ? rawVh : 0;
  const typeValide = TYPES_MATIERE_ETENDUE.some(tm => tm.id === obj.type_matiere) ? obj.type_matiere : "generale";

  return {
    id: obj.id || ("mat_" + code.toLowerCase()),
    nom,
    code,
    coefficient: coef,
    note_max: noteMax,
    obligatoire: obj.obligatoire !== false,
    actif: obj.actif !== false,
    volume_horaire: vh,
    type_matiere: typeValide,
    compte_moyenne: obj.compte_moyenne !== false,
    compte_classement: obj.compte_classement !== false,
    source: obj.source || "ecole"
  };
}

function getStructuresEtenduesEcole(ecole, typeEtab) {
  const t = String(typeEtab || "").toLowerCase().trim();
  const cfg = getBaremeConfigEcole(ecole) || {};
  const perso = (cfg.structures_etendues && cfg.structures_etendues[t]) || {};

  let classesDefaut = [];
  let itemsDefaut = [];
  let labelItem = "Série";
  if (t === "lycee_general") {
    classesDefaut = [...CLASSES_BASE_LYCEE_GENERAL];
    itemsDefaut = SERIES_GENERALES_DEFAUT.map(s => ({ code: s.code, nom: s.nom, source: "defaut" }));
    labelItem = "Série";
  } else if (t === "lycee_technique") {
    classesDefaut = [...CLASSES_BASE_LYCEE_TECHNIQUE];
    itemsDefaut = SPECIALITES_TECHNIQUES_CATALOGUE.map(s => ({ code: s.code, nom: s.nom, source: "defaut" }));
    labelItem = "Série / Spécialité";
  } else if (t === "professionnel") {
    classesDefaut = [...CLASSES_BASE_PROFESSIONNEL];
    itemsDefaut = FILIERES_PRO_CATALOGUE.map(s => ({ code: s.code, nom: s.nom, source: "defaut" }));
    labelItem = "Filière";
  } else if (t === "centre_formation") {
    classesDefaut = [...CLASSES_BASE_CENTRE_FORMATION];
    itemsDefaut = FORMATIONS_CENTRE_CATALOGUE.map(s => ({ code: s.code, nom: s.nom, source: "defaut" }));
    labelItem = "Formation / Module";
  }

  const classes = [...classesDefaut];
  if (Array.isArray(perso.classes)) {
    perso.classes.forEach(c => {
      const up = String(c || "").toUpperCase().trim();
      if (up && !classes.includes(up)) classes.push(up);
    });
  }

  const masques = Array.isArray(perso.items_masques) ? perso.items_masques.map(x => String(x).toUpperCase().trim()) : [];
  const items = [];
  const vus = new Set();
  const pushItem = (it, src) => {
    const code = String(it?.code || it || "").toUpperCase().trim();
    if (!code || vus.has(code) || masques.includes(code)) return;
    vus.add(code);
    items.push({ code, nom: String(it?.nom || code).trim(), source: src });
  };
  itemsDefaut.forEach(it => pushItem(it, "defaut"));
  if (Array.isArray(perso.items)) {
    perso.items.forEach(it => pushItem(it, "ecole"));
  }

  return { type: t, labelItem, classes, items };
}

function getMatieresConfigEtendues(ecole, options = {}) {
  const decomp = options.niveauBase ? decomposerNiveauEtendu(options.niveauBase, options.type) : {
    type: String(options.type || "").toLowerCase().trim(),
    classe: String(options.classe || "").toUpperCase().trim(),
    serie: String(options.serie || options.filiere || "").toUpperCase().trim()
  };
  const type = decomp.type;
  if (!estTypeEtendu(type)) return null;

  const classe = String(options.classe || decomp.classe || "").toUpperCase().trim();
  const serie = String(options.serie !== undefined && options.serie !== null && options.serie !== "" ? options.serie : decomp.serie || "").toUpperCase().trim();
  const annee = String(options.annee || options.annee_scolaire || getAnneeScolaireActiveEcole(ecole, null)).trim();
  const inclureInactives = Boolean(options.inclureInactives);

  const cfg = getBaremeConfigEcole(ecole) || {};
  const orgsAnnee = (cfg.organisations_etendues && cfg.organisations_etendues[annee]) || {};
  const cleExacte = construireCleOrganisationEtendue(type, classe, serie);
  const cleClasse = construireCleOrganisationEtendue(type, classe, "");

  let listeBrute = null;
  if (Array.isArray(orgsAnnee[cleExacte])) {
    listeBrute = orgsAnnee[cleExacte];
  } else if (serie && Array.isArray(orgsAnnee[cleClasse])) {
    // Fallback uniquement si même type + même classe sans configuration spécifique de série
    listeBrute = null;
  } else if (!serie && Array.isArray(orgsAnnee[cleClasse])) {
    listeBrute = orgsAnnee[cleClasse];
  }

  let regles = [];
  if (Array.isArray(listeBrute)) {
    regles = listeBrute.map(normaliserRegleMatiereEtendue).filter(Boolean);
  } else {
    regles = getMatieresInitialesSuggerees(type, classe, serie);
  }

  return inclureInactives ? regles : regles.filter(r => r.actif !== false);
}

function getRegleMatiereEtendue(ecole, niveauBase, matiereNom, options = null) {
  if (!estClasseEtendue(niveauBase) || !matiereNom) return null;
  const regles = getMatieresConfigEtendues(ecole, {
    niveauBase,
    annee: options?.annee || options?.annee_scolaire || null,
    type: options?.type || null,
    classe: options?.classe || null,
    serie: options?.serie || options?.filiere || null,
    inclureInactives: true
  });
  if (!Array.isArray(regles)) return null;
  const cible = String(matiereNom).toUpperCase().trim();
  const norm = (s) => String(s || "").toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  return regles.find(r => r.nom === cible) || regles.find(r => norm(r.nom) === norm(cible)) || null;
}

function sauvegarderOrganisationEtendueDansConfig(baremeConfig, { annee, type, classe, serie = "", matieres = [] }) {
  const cfg = (baremeConfig && typeof baremeConfig === "object") ? JSON.parse(JSON.stringify(baremeConfig)) : { points_max: {}, coefficients: {}, matieres_par_niveau: {} };
  if (!cfg.organisations_etendues || typeof cfg.organisations_etendues !== "object") cfg.organisations_etendues = {};
  const an = String(annee || getAnneeScolaireActiveEcole()).trim();
  if (!cfg.organisations_etendues[an] || typeof cfg.organisations_etendues[an] !== "object") cfg.organisations_etendues[an] = {};
  const cle = construireCleOrganisationEtendue(type, classe, serie);
  cfg.organisations_etendues[an][cle] = (matieres || []).map(normaliserRegleMatiereEtendue).filter(Boolean);
  return cfg;
}

function copierAnneeOrganisationEtendue(baremeConfig, anneeSource, anneeCible) {
  const cfg = (baremeConfig && typeof baremeConfig === "object") ? JSON.parse(JSON.stringify(baremeConfig)) : {};
  if (!cfg.organisations_etendues || typeof cfg.organisations_etendues !== "object") return cfg;
  const src = cfg.organisations_etendues[String(anneeSource).trim()];
  if (!src || typeof src !== "object") return cfg;
  cfg.organisations_etendues[String(anneeCible).trim()] = JSON.parse(JSON.stringify(src));
  return cfg;
}

function affecterMatierePlusieursClasses(baremeConfig, { annee, type, matiere, cibles = [] }) {
  let cfg = (baremeConfig && typeof baremeConfig === "object") ? JSON.parse(JSON.stringify(baremeConfig)) : {};
  const base = normaliserRegleMatiereEtendue(matiere);
  if (!base) return cfg;
  cibles.forEach(cible => {
    const cl = String(cible.classe || "").toUpperCase().trim();
    const sr = String(cible.serie || "").toUpperCase().trim();
    if (!cl) return;
    const rawCoef = cible.coefficient !== undefined && cible.coefficient !== "" ? Number(cible.coefficient) : base.coefficient;
    const coef = (!isNaN(rawCoef) && rawCoef >= 0) ? rawCoef : base.coefficient;
    const rawMax = cible.note_max !== undefined && cible.note_max !== "" ? Number(cible.note_max) : base.note_max;
    const noteMax = (!isNaN(rawMax) && rawMax > 0) ? rawMax : base.note_max;

    const an = String(annee || getAnneeScolaireActiveEcole()).trim();
    const cle = construireCleOrganisationEtendue(type, cl, sr);
    const existantes = (cfg.organisations_etendues?.[an]?.[cle])
      ? JSON.parse(JSON.stringify(cfg.organisations_etendues[an][cle]))
      : getMatieresInitialesSuggerees(type, cl, sr);
    const idx = existantes.findIndex(m => String(m.nom).toUpperCase().trim() === base.nom);
    const entree = { ...base, coefficient: coef, note_max: noteMax, source: "ecole" };
    if (idx !== -1) existantes[idx] = { ...existantes[idx], ...entree };
    else existantes.push(entree);
    cfg = sauvegarderOrganisationEtendueDansConfig(cfg, { annee: an, type, classe: cl, serie: sr, matieres: existantes });
  });
  return cfg;
}

function sauvegarderSnapshotBulletinEtendu(baremeConfig, { classeId, annee, periode, type, classe, serie, matieres }) {
  const cfg = (baremeConfig && typeof baremeConfig === "object") ? JSON.parse(JSON.stringify(baremeConfig)) : {};
  if (!cfg.snapshots_bulletins || typeof cfg.snapshots_bulletins !== "object") cfg.snapshots_bulletins = {};
  const an = String(annee || getAnneeScolaireActiveEcole()).trim();
  const cleSnap = `${classeId}|${periode}`;
  if (!cfg.snapshots_bulletins[an] || typeof cfg.snapshots_bulletins[an] !== "object") cfg.snapshots_bulletins[an] = {};
  cfg.snapshots_bulletins[an][cleSnap] = {
    date: new Date().toISOString(),
    type,
    classe,
    serie: serie || "",
    matieres: (matieres || []).map(normaliserRegleMatiereEtendue).filter(Boolean)
  };
  return cfg;
}

function lireSnapshotBulletinEtendu(ecole, classeId, annee, periode) {
  const cfg = getBaremeConfigEcole(ecole);
  if (!cfg || !cfg.snapshots_bulletins) return null;
  const an = String(annee || "").trim();
  const snap = cfg.snapshots_bulletins[an]?.[`${classeId}|${periode}`];
  return (snap && Array.isArray(snap.matieres)) ? snap : null;
}

function matiereEstUtiliseeDansNotes(notesRows, matiereNom) {
  if (!Array.isArray(notesRows) || !matiereNom) return false;
  const cible = String(matiereNom).toUpperCase().trim();
  return notesRows.some(r => String(r?.matiere || "").toUpperCase().trim() === cible && r?.valeur !== null && r?.valeur !== undefined && String(r.valeur).trim() !== "");
}

function calculerRapportClasseEtendue(eleves, notesRows, niveauBase, ecole = null, options = {}) {
  const decomp = decomposerNiveauEtendu(niveauBase, options.type || "");
  const annee = String(options.annee || options.annee_scolaire || getAnneeScolaireActiveEcole(ecole, null)).trim();
  const serieOpt = options.serie !== undefined && options.serie !== null && options.serie !== "" ? String(options.serie).toUpperCase().trim() : decomp.serie;

  // Priorité au snapshot historique si un bulletin a déjà été archivé pour cette classe/année/période
  let regles = null;
  if (Array.isArray(options.snapshotMatieres) && options.snapshotMatieres.length > 0) {
    regles = options.snapshotMatieres.map(normaliserRegleMatiereEtendue).filter(Boolean);
  } else if (options.classeId && options.periode) {
    const snap = lireSnapshotBulletinEtendu(ecole, options.classeId, annee, options.periode);
    if (snap) regles = snap.matieres.map(normaliserRegleMatiereEtendue).filter(Boolean);
  }
  if (!regles) {
    regles = getMatieresConfigEtendues(ecole, {
      niveauBase,
      annee,
      type: decomp.type,
      classe: decomp.classe,
      serie: serieOpt,
      inclureInactives: false
    }) || [];
  }

  const reglesMap = {};
  regles.forEach(r => { reglesMap[r.nom] = r; });

  const matiereUniqueUp = options && options.matiereUniquement
    ? String(options.matiereUniquement).toUpperCase().trim()
    : "";
  if (matiereUniqueUp && !reglesMap[matiereUniqueUp]) {
    const regleFallback = normaliserRegleMatiereEtendue({
      nom: matiereUniqueUp,
      coefficient: 1,
      note_max: 20,
      obligatoire: true,
      compte_moyenne: true,
      compte_classement: true
    });
    if (regleFallback) {
      regles = [...regles, regleFallback];
      reglesMap[matiereUniqueUp] = regleFallback;
    }
  }

  const parEleve = {};
  (eleves || []).forEach(e => {
    parEleve[e.id] = {
      id: e.id,
      nom: e.nom,
      sexe: e.sexe,
      total: 0,
      nb: 0,
      totalPondere: 0,
      totalCoeffs: 0,
      totalPondereClassement: 0,
      totalCoeffsClassement: 0,
      notes: {},
      matieresDetails: {}
    };
  });

  const matieresPresentesSet = new Set();
  (notesRows || []).forEach(r => {
    if (r.valeur === null || r.valeur === undefined || String(r.valeur).trim() === "" || isNaN(Number(r.valeur))) return;
    const item = parEleve[r.eleve_id];
    if (!item) return;
    const mNom = String(r.matiere || "").toUpperCase().trim();
    if (matiereUniqueUp && mNom !== matiereUniqueUp) return;
    // Respect strict de la séparation : n'inclure que les matières de la configuration active (ou snapshot)
    if (!reglesMap[mNom]) return;
    const typeNote = String(r.type_note || "COMPOSITION").toUpperCase().trim();
    matieresPresentesSet.add(mNom);
    item.notes[mNom + "_" + typeNote] = r.valeur;
    item.nb++;
  });

  const matieresComposees = regles.map(r => r.nom).filter(nom => matieresPresentesSet.has(nom));

  Object.values(parEleve).forEach(item => {
    if (item.nb === 0) return;
    matieresComposees.forEach(m => {
      const regle = reglesMap[m];
      if (!regle) return;
      const lireNum = (t) => {
        const v = item.notes[m + "_" + t];
        return (v !== undefined && v !== null && v !== "" && !isNaN(Number(v))) ? Number(v) : null;
      };
      const n1 = lireNum("INTERROGATION");
      const nd = lireNum("DEVOIR");
      const nc = lireNum("COMPOSITION");
      const tp = lireNum("TP");
      const uq = lireNum("UNIQUE");

      if (n1 === null && nd === null && nc === null && tp === null && uq === null) return;

      const noteMax = (regle.note_max && regle.note_max > 0) ? regle.note_max : 20;
      const norm20 = (x) => (x !== null ? (x / noteMax) * 20 : null);

      let moyBrute = 0;
      if (uq !== null && n1 === null && nd === null && nc === null && tp === null) {
        moyBrute = uq;
      } else {
        const controleParts = [n1, nd, tp].filter(x => x !== null);
        const moyControle = controleParts.length > 0 ? controleParts.reduce((a, b) => a + b, 0) / controleParts.length : null;
        if (moyControle !== null && nc !== null) moyBrute = (moyControle + nc) / 2;
        else if (nc !== null) moyBrute = nc;
        else if (moyControle !== null) moyBrute = moyControle;
        else if (uq !== null) moyBrute = uq;
      }

      const moySur20 = norm20(moyBrute);
      // Coefficient 0 STRICTEMENT préservé !
      const coeff = (typeof regle.coefficient === "number" && !isNaN(regle.coefficient) && regle.coefficient >= 0) ? regle.coefficient : 1;
      const moyCoef = moySur20 * coeff;
      const compteMoy = regle.compte_moyenne !== false;
      const compteClass = regle.compte_classement !== false;

      item.matieresDetails[m] = {
        matiere: m,
        code: regle.code,
        type_matiere: regle.type_matiere,
        volume_horaire: regle.volume_horaire,
        obligatoire: regle.obligatoire !== false,
        note_max: noteMax,
        compte_moyenne: compteMoy,
        compte_classement: compteClass,
        n1,
        nd,
        nc,
        tp,
        unique: uq,
        moyClasse: moyBrute,
        moySur20,
        coeff,
        moyCoef,
        rang: null
      };

      if (matiereUniqueUp) {
        const coeffEff = coeff > 0 ? coeff : 1;
        item.totalPondere += moySur20 * coeffEff;
        item.totalCoeffs += coeffEff;
        item.totalPondereClassement += moySur20 * coeffEff;
        item.totalCoeffsClassement += coeffEff;
      } else {
        if (compteMoy && coeff > 0) {
          item.totalPondere += moyCoef;
          item.totalCoeffs += coeff;
        }
        if (compteMoy && compteClass && coeff > 0) {
          item.totalPondereClassement += moyCoef;
          item.totalCoeffsClassement += coeff;
        }
      }
    });
    item.total = Number(item.totalPondere.toFixed(2));
  });

  // Rang par matière (avec ex aequo)
  matieresComposees.forEach(m => {
    const candidats = Object.values(parEleve)
      .filter(it => it.matieresDetails && it.matieresDetails[m])
      .sort((a, b) => (b.matieresDetails[m].moySur20 - a.matieresDetails[m].moySur20) || a.nom.localeCompare(b.nom));
    attribuerRangsAvecExAequo(
      candidats,
      (it) => it.matieresDetails[m].moySur20,
      (it, rangM, lettreM) => {
        it.matieresDetails[m].rang = rangM;
        it.matieresDetails[m].rangLettre = lettreM;
        it.matieresDetails[m].sexe = it.sexe || "";
      }
    );
  });

  let totalMaxPoints = 0;
  matieresComposees.forEach(m => {
    const regle = reglesMap[m];
    if (regle && regle.compte_moyenne !== false && regle.coefficient > 0) {
      totalMaxPoints += regle.coefficient * 20;
    }
  });

  const resultats = Object.values(parEleve)
    .filter(it => it.nb > 0)
    .map(it => {
      it.totalMax = totalMaxPoints;
      it.moyenneGenerale = it.totalCoeffs > 0 ? (it.totalPondere / it.totalCoeffs) : 0;
      it.moyenneClassement = it.totalCoeffsClassement > 0 ? (it.totalPondereClassement / it.totalCoeffsClassement) : it.moyenneGenerale;
      it.pourcentage = (it.moyenneGenerale / 20) * 100;
      it.seuil = 10;
      it.admis = it.moyenneGenerale >= 10;
      it.mention = getMention(it.moyenneGenerale, it.admis);
      return it;
    })
    .sort((a, b) => (b.moyenneClassement - a.moyenneClassement) || a.nom.localeCompare(b.nom));

  attribuerRangsAvecExAequo(
    resultats,
    (it) => it.moyenneClassement,
    (it, rangVal, lettreVal) => {
      it.rang = rangVal;
      it.rangLettre = lettreVal;
    }
  );

  const fillesInscrites = (eleves || []).filter(e => e.sexe === "F").length;
  const garconsInscrits = (eleves || []).filter(e => e.sexe === "M").length;
  const composants = resultats.length;
  const fillesComposantes = resultats.filter(r => r.sexe === "F").length;
  const garconsComposants = resultats.filter(r => r.sexe === "M").length;
  const admis = resultats.filter(r => r.admis).length;
  const fillesAdmis = resultats.filter(r => r.admis && r.sexe === "F").length;
  const garconsAdmis = resultats.filter(r => r.admis && r.sexe === "M").length;
  const ajournes = composants - admis;
  const fillesAjournees = fillesComposantes - fillesAdmis;
  const garconsAjournes = garconsComposants - garconsAdmis;
  const pctTotal = composants > 0 ? ((admis / composants) * 100).toFixed(2) : "0.00";
  const pctFilles = fillesComposantes > 0 ? ((fillesAdmis / fillesComposantes) * 100).toFixed(2) : "0.00";
  const pctGarcons = garconsComposants > 0 ? ((garconsAdmis / garconsComposants) * 100).toFixed(2) : "0.00";
  const sommeMoy = resultats.reduce((s, r) => s + r.moyenneGenerale, 0);
  const moyenneClasse = composants > 0 ? (sommeMoy / composants).toFixed(2) : "0.00";
  const sommePoints = resultats.reduce((s, r) => s + Number(r.totalPondere || 0), 0);

  const statsMatieres = matieresComposees.map(m => {
    const regle = reglesMap[m] || {};
    const vals = resultats.map(r => r.matieresDetails?.[m]?.moySur20).filter(v => v !== undefined && v !== null && !isNaN(Number(v)));
    const nbNotes = vals.length;
    const som = vals.reduce((a, b) => a + b, 0);
    const nbAdmis = vals.filter(v => v >= 10).length;
    return {
      matiere: m,
      maxNote: regle.note_max || 20,
      coeff: typeof regle.coefficient === "number" ? regle.coefficient : 1,
      obligatoire: regle.obligatoire !== false,
      compte_moyenne: regle.compte_moyenne !== false,
      compte_classement: regle.compte_classement !== false,
      type_matiere: regle.type_matiere || "generale",
      nbNotes,
      noteForte: nbNotes > 0 ? Number(Math.max(...vals).toFixed(2)) : 0,
      noteFaible: nbNotes > 0 ? Number(Math.min(...vals).toFixed(2)) : 0,
      moyenne: nbNotes > 0 ? (som / nbNotes).toFixed(2) : "0.00",
      nbAdmis,
      pourcentage: nbNotes > 0 ? ((nbAdmis / nbNotes) * 100).toFixed(1) : "0.0"
    };
  });

  return {
    resultats,
    matieresComposees,
    reglesMatieres: regles,
    statsMatieres,
    stats: {
      estCollege: true,
      estEtendu: true,
      typeEtablissement: decomp.type,
      anneeScolaire: annee,
      classeCode: decomp.classe,
      serieCode: serieOpt,
      filles: fillesInscrites,
      garcons: garconsInscrits,
      totalInscrits: (eleves || []).length,
      composants,
      fillesComposantes,
      garconsComposants,
      admis,
      fillesAdmis,
      garconsAdmis,
      ajournes,
      fillesAjournees,
      garconsAjournes,
      pourcentage: pctTotal,
      pourcentageFilles: pctFilles,
      pourcentageGarcons: pctGarcons,
      moyenneClasse,
      moyenneMax: resultats.length > 0 ? resultats[0].moyenneGenerale.toFixed(2) : "0.00",
      eleveMax: resultats.length > 0 ? resultats[0].nom : "—",
      moyenneMin: resultats.length > 0 ? resultats[resultats.length - 1].moyenneGenerale.toFixed(2) : "0.00",
      eleveMin: resultats.length > 0 ? resultats[resultats.length - 1].nom : "—",
      sommePoints: Number(sommePoints.toFixed(2)),
      pointMoyen: composants > 0 ? (sommePoints / composants).toFixed(2) : "0.00",
      pointMax: resultats.length > 0 ? Number(Math.max(...resultats.map(r => r.totalPondere)).toFixed(2)).toFixed(2) : "0.00",
      elevePointMax: resultats.length > 0 ? resultats[0].nom : "—",
      pointMin: resultats.length > 0 ? Number(Math.min(...resultats.map(r => r.totalPondere)).toFixed(2)).toFixed(2) : "0.00",
      elevePointMin: resultats.length > 0 ? resultats[resultats.length - 1].nom : "—",
      totalMaxPoints,
      seuil: 10
    }
  };
}

const CYCLES_SECONDAIRE_OU_SUP_SAH = [
  "college",
  "lycee_general",
  "lycee_technique",
  "professionnel",
  "centre_formation",
  "superieur"
];

function estCycleSecondaireOuSupSah(cycleOuNiveau) {
  const brut = String(cycleOuNiveau || "").trim();
  if (!brut) return false;
  const c = brut.toLowerCase();
  if (CYCLES_SECONDAIRE_OU_SUP_SAH.includes(c)) return true;
  if (c === "primaire" || c === "maternelle") return false;
  if (typeof detecterTypeClasse === "function") {
    const t = detecterTypeClasse(brut);
    if (CYCLES_SECONDAIRE_OU_SUP_SAH.includes(t)) return true;
    if (t === "primaire") return false;
  }
  if (typeof estCollege === "function" && estCollege(brut)) return true;
  if (/^(l1|l2|l3|m1|m2|licence|master|doctorat|dut|bts)\b/i.test(c)) return true;
  return false;
}

function estEnseignantSecondaireOuSup(profil, ecole = null, classes = null, affectations = null) {
  if (!profil || profil.role !== "enseignant") return false;
  const ecoleEff = ecole || profil.ecoles || null;
  if (typeof estCompteEnseignantSolo === "function" && estCompteEnseignantSolo(ecoleEff || {}, profil)) {
    return false;
  }

  const listeClasses = Array.isArray(classes) ? classes : [];
  const estClasseSec = (cl) => {
    if (!cl) return false;
    if (estCycleSecondaireOuSupSah(cl.cycle_code || cl.cycle)) return true;
    if (estCycleSecondaireOuSupSah(cl.niveau_base || cl.nom)) return true;
    return false;
  };
  const estClassePrim = (cl) => {
    if (!cl) return false;
    const cCode = String(cl.cycle_code || cl.cycle || "").toLowerCase().trim();
    if (cCode === "primaire") return true;
    if (typeof detecterTypeClasse === "function" && detecterTypeClasse(cl.niveau_base || cl.nom) === "primaire") return true;
    return false;
  };

  // 1. Vérifier les affectations connues de cet enseignant
  if (Array.isArray(affectations) && affectations.length > 0) {
    const affsProf = affectations.filter(a => a && String(a.enseignant_id || "") === String(profil.id || ""));
    if (affsProf.length > 0) {
      const aSec = affsProf.some(a => {
        if (estCycleSecondaireOuSupSah(a.cycle_code)) return true;
        const cl = listeClasses.find(c => String(c.id) === String(a.classe_id));
        if (cl && estClasseSec(cl)) return true;
        if (a.classe_nom && estCycleSecondaireOuSupSah(a.classe_nom)) return true;
        return false;
      });
      if (aSec) return true;
      const toutPrim = affsProf.every(a => {
        if (String(a.cycle_code || "").toLowerCase().trim() === "primaire") return true;
        const cl = listeClasses.find(c => String(c.id) === String(a.classe_id));
        return Boolean(cl && estClassePrim(cl));
      });
      if (toutPrim) return false;
    }
  }

  // 2. Vérifier une éventuelle classe héritée sur le profil
  if (profil.classes && estClasseSec(profil.classes)) return true;
  if (profil.classe_id && listeClasses.length > 0) {
    const clProfil = listeClasses.find(c => String(c.id) === String(profil.classe_id));
    if (clProfil) {
      if (estClasseSec(clProfil)) return true;
      if (estClassePrim(clProfil)) return false;
    }
  }
  if (profil.classes && estClassePrim(profil.classes)) return false;

  // 3. Vérifier le contexte de cycles de l'établissement
  const ctx = (typeof resoudreContexteCyclesEcoleSah === "function" && ecoleEff)
    ? resoudreContexteCyclesEcoleSah(ecoleEff, listeClasses)
    : null;
  if (ctx && Array.isArray(ctx.cycles) && ctx.cycles.length > 0) {
    const aUnSec = ctx.cycles.some(estCycleSecondaireOuSupSah);
    const aPrimaire = ctx.cycles.includes("primaire");
    if (aUnSec && !aPrimaire) return true;
    // Établissement multi-cycles (primaire + collège/lycée) :
    // sans classe primaire titulaire attachée au compte, l'enseignant relève du mode sans classe fixe.
    if (aUnSec && aPrimaire && !profil.classe_id) return true;
  }

  const typeEtab = String(ecoleEff?.type_etablissement || "").toLowerCase().trim();
  if (estCycleSecondaireOuSupSah(typeEtab)) return true;
  if (!profil.classe_id && profil.matiere) return true;
  return false;
}

function obtenirTitulairesClasse(classe) {
  if (!classe || typeof classe !== "object") return [];
  const res = [];
  const normaliserNom = (v) => String(v || "").trim().replace(/\s+/g, " ");
  const ajouter = (id, nom, titre) => {
    const n = normaliserNom(nom);
    if (!n) return;
    const t = normaliserNom(titre) || "M.";
    const cleId = id ? String(id) : "";
    const cleNom = `${t} ${n}`.toLowerCase();
    if (res.some(x => (cleId && x.id && String(x.id) === cleId) || x.label.toLowerCase() === cleNom)) return;
    // Éviter de dupliquer le préfixe de titre si déjà inclus dans nom (ex: repli "Mme Marie")
    const aDejaTitre = /^(M\.|Mme|Mlle|Dr\.?|Prof\.?|Pr\.?|Me|Sr\.?|Fr\.?|Pasteur)\s+/i.test(n);
    const label = aDejaTitre ? n : `${t} ${n}`.trim();
    res.push({ id: cleId || null, nom: n, titre: t, label });
  };

  const nom1Brut = normaliserNom(classe.enseignant_nom);
  const nom2Brut = normaliserNom(classe.enseignant_2_nom);

  if (nom1Brut && !nom2Brut && nom1Brut.includes(" / ")) {
    const parts = nom1Brut.split(/\s*\/\s*/).map(s => s.trim()).filter(Boolean);
    if (parts.length >= 1) {
      ajouter(classe.enseignant_id || null, parts[0], classe.enseignant_titre || "M.");
    }
    if (parts.length >= 2) {
      const m = parts[1].match(/^(M\.|Mme|Mlle|Dr\.?|Prof\.?|Pr\.?|Me|Sr\.?|Fr\.?|Pasteur)\s+(.+)$/i);
      if (m) ajouter(null, m[2], m[1]);
      else ajouter(null, parts[1], "M.");
    }
    return res.slice(0, 2);
  }

  if (nom1Brut) ajouter(classe.enseignant_id || null, nom1Brut, classe.enseignant_titre || "M.");
  if (nom2Brut) ajouter(classe.enseignant_2_id || null, nom2Brut, classe.enseignant_2_titre || "M.");
  return res.slice(0, 2);
}

function formaterTitulairesClasse(classe, sep = " / ") {
  const liste = obtenirTitulairesClasse(classe);
  return liste.map(t => t.label).join(sep);
}

function formaterNomPrenomBulletin(eleveOuNom, prenomOpt = "") {
  let nomBrut = "";
  let prenomBrut = String(prenomOpt || "").replace(/\s+/g, " ").trim();
  if (eleveOuNom && typeof eleveOuNom === "object") {
    nomBrut = String(eleveOuNom.nom || "").replace(/\s+/g, " ").trim();
    if (!prenomBrut) {
      prenomBrut = String(eleveOuNom.prenom || eleveOuNom.prenoms || "").replace(/\s+/g, " ").trim();
    }
  } else {
    nomBrut = String(eleveOuNom || "").replace(/\s+/g, " ").trim();
  }
  if (!nomBrut && !prenomBrut) return "";

  const capMot = (mot) => String(mot || "").split("-").map(seg =>
    seg.split("'").map(part => {
      if (!part) return "";
      return part.charAt(0).toLocaleUpperCase("fr-FR") + part.slice(1).toLocaleLowerCase("fr-FR");
    }).join("'")
  ).join("-");

  if (prenomBrut) {
    const nomLow = nomBrut.toLocaleLowerCase("fr-FR");
    const preLow = prenomBrut.toLocaleLowerCase("fr-FR");
    if (!nomLow.includes(preLow)) {
      const nomUp = nomBrut.toLocaleUpperCase("fr-FR");
      const preCap = prenomBrut.split(/\s+/).filter(Boolean).map(capMot).join(" ");
      return `${nomUp} ${preCap}`.trim();
    }
  }

  const tokens = nomBrut.split(/\s+/).filter(Boolean);
  if (tokens.length <= 1) return nomBrut.toLocaleUpperCase("fr-FR");

  const hasLower = (s) => s !== s.toLocaleUpperCase("fr-FR");
  const hasUpper = (s) => s !== s.toLocaleLowerCase("fr-FR");
  const firstIsUpper = hasUpper(tokens[0]) && !hasLower(tokens[0]);
  const anyRestHasLower = tokens.slice(1).some(hasLower);

  if (firstIsUpper && anyRestHasLower) {
    let dansPrenoms = false;
    return tokens.map((tok, idx) => {
      if (idx === 0) return tok.toLocaleUpperCase("fr-FR");
      if (!dansPrenoms && hasUpper(tok) && !hasLower(tok)) {
        return tok.toLocaleUpperCase("fr-FR");
      }
      dansPrenoms = true;
      return capMot(tok);
    }).join(" ");
  }

  const particules = new Set(["DE", "DU", "DES", "LA", "LE", "LES", "EL", "AL", "BEN", "SAINT", "SAINTE", "STE"]);
  const nbNom = (tokens.length >= 3 && particules.has(tokens[0].toLocaleUpperCase("fr-FR"))) ? 2 : 1;
  const nomPart = tokens.slice(0, nbNom).map(t => t.toLocaleUpperCase("fr-FR")).join(" ");
  const prePart = tokens.slice(nbNom).map(capMot).join(" ");
  return `${nomPart} ${prePart}`.trim();
}

if (typeof window !== "undefined") {
  window.TYPES_ETABLISSEMENT_ETENDUS = TYPES_ETABLISSEMENT_ETENDUS;
  window.TYPES_MATIERE_ETENDUE = TYPES_MATIERE_ETENDUE;
  window.SPECIALITES_TECHNIQUES_CATALOGUE = SPECIALITES_TECHNIQUES_CATALOGUE;
  window.FILIERES_PRO_CATALOGUE = FILIERES_PRO_CATALOGUE;
  window.FORMATIONS_CENTRE_CATALOGUE = FORMATIONS_CENTRE_CATALOGUE;
  window.CYCLES_SECONDAIRE_OU_SUP_SAH = CYCLES_SECONDAIRE_OU_SUP_SAH;
  window.estTypeEtendu = estTypeEtendu;
  window.estClasseEtendue = estClasseEtendue;
  window.estCycleSecondaireOuSupSah = estCycleSecondaireOuSupSah;
  window.estEnseignantSecondaireOuSup = estEnseignantSecondaireOuSup;
  window.obtenirTitulairesClasse = obtenirTitulairesClasse;
  window.formaterTitulairesClasse = formaterTitulairesClasse;
  window.formaterNomPrenomBulletin = formaterNomPrenomBulletin;
  window.decomposerNiveauEtendu = decomposerNiveauEtendu;
  window.construireCleOrganisationEtendue = construireCleOrganisationEtendue;
  window.getAnneeScolaireActiveEcole = getAnneeScolaireActiveEcole;
  window.normaliserRegleMatiereEtendue = normaliserRegleMatiereEtendue;
  window.getStructuresEtenduesEcole = getStructuresEtenduesEcole;
  window.getMatieresInitialesSuggerees = getMatieresInitialesSuggerees;
  window.getMatieresConfigEtendues = getMatieresConfigEtendues;
  window.getRegleMatiereEtendue = getRegleMatiereEtendue;
  window.sauvegarderOrganisationEtendueDansConfig = sauvegarderOrganisationEtendueDansConfig;
  window.copierAnneeOrganisationEtendue = copierAnneeOrganisationEtendue;
  window.affecterMatierePlusieursClasses = affecterMatierePlusieursClasses;
  window.sauvegarderSnapshotBulletinEtendu = sauvegarderSnapshotBulletinEtendu;
  window.lireSnapshotBulletinEtendu = lireSnapshotBulletinEtendu;
  window.matiereEstUtiliseeDansNotes = matiereEstUtiliseeDansNotes;
  window.calculerRapportClasseEtendue = calculerRapportClasseEtendue;
}
