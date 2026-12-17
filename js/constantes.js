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

const MATIERES_COLLEGE = [
  "FRANÇAIS","ANGLAIS","SVT","SCIENCES HUMAINES",
  "MATHÉMATIQUES","ÉDUCATION SOCIALE","PCT","EPS",
  "ART MÉNAGER","ÉDUCATION MUSICALE","EWE","EDUCATION ARTISTIQUE"
];

function estCollege(niveau) {
  return CLASSES_COLLEGE.includes(niveau);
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

function getMatieresNiveau(niveauBase, ecole = null) {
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
function getMaxNoteDefaut(niveauBase, matiere, ecole = null) {
  if (!matiere) return 10;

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

function getCoefficient(niveauBase, matiere, ecole = null) {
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
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem("SAH_LOGO_ECOLE_" + eid, dataUrl);
      localStorage.removeItem("SAH_LOGO_ECOLE_ACTIVE");
      localStorage.setItem("SAH_LOGO_TIMESTAMP_" + eid, String(Date.now()));
    } catch (e) {
      console.warn("Notice stockage local logo:", e);
    }
  }
  if (typeof sessionStorage !== "undefined") {
    try {
      sessionStorage.setItem("SAH_LOGO_ECOLE_" + eid, dataUrl);
      sessionStorage.removeItem("SAH_LOGO_ECOLE_ACTIVE");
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
  if (typeof localStorage !== "undefined") {
    try {
      if (eid) localStorage.removeItem("SAH_LOGO_ECOLE_" + eid);
      localStorage.removeItem("SAH_LOGO_ECOLE_ACTIVE");
      if (eid) {
        localStorage.setItem("SAH_LOGO_TIMESTAMP_" + eid, String(Date.now()));
        const rawEc = localStorage.getItem("SAH_ECOLE_" + eid);
        if (rawEc) {
          const obj = JSON.parse(rawEc);
          if (obj && typeof obj === "object") {
            obj.logo_url = "";
            obj.logo = "";
            localStorage.setItem("SAH_ECOLE_" + eid, JSON.stringify(obj));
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
}

// ─── Calcule le classement complet d'une classe pour une période donnée ───
// notesRows : tableau brut { eleve_id, matiere, type_note, valeur } (table "notes")
function calculerRapportClasse(eleves, notesRows, niveauBase, ecole = null) {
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

  (notesRows || []).forEach(r => {
    if (r.valeur === null || r.valeur === undefined || String(r.valeur).trim() === "" || isNaN(Number(r.valeur))) {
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
