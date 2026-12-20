// ============================================================
//  SAH GESTION SCOLAIRE — MOTEUR ANTI-DOUBLONS & INTÉGRITÉ
//  Fichier : js/antiDoublons.js
// ============================================================
//  RÈGLES FONDAMENTALES :
//  1. Indépendance absolue de chaque établissement (ecole_id).
//     Aucun doublon n'est jamais comparé ni fusionné entre 2 écoles.
//  2. Pour les élèves : LE SEXE EST OBLIGATOIRE dans la détection.
//     Un garçon (M) et une fille (F) ne sont JAMAIS considérés
//     automatiquement comme des doublons, même avec un nom identique.
//  3. Les réinscriptions d'une nouvelle année scolaire, les affectations
//     multi-classes d'un enseignant, les matières multi-classes, les
//     paiements partiels d'une même facture et les séries identiques
//     dans des établissements différents sont TOUJOURS autorisés.
//  4. Protection contre les doubles clics, les enregistrements
//     simultanés (verrous + clés d'idempotence), suppression logique
//     et historisation des fusions.
// ============================================================

(function (globalScope) {
  "use strict";

  const VERROUS_EN_COURS = new Map();
  const CLE_HIST_DOUBLONS = "SAH_HIST_DOUBLONS_FUSIONS";

  // ─── 1. NORMALISATION & COMPARAISON FLOUE ──────────────────

  function normaliserTexteCle(valeur) {
    return String(valeur || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/['’\-_.,;:()/\\]+/g, " ")
      .replace(/[^a-z0-9\s]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function normaliserCodeCle(valeur) {
    return String(valeur || "")
      .toUpperCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^A-Z0-9]/g, "")
      .trim();
  }

  function normaliserSexeCle(sexe) {
    const s = String(sexe || "").trim().toUpperCase();
    if (["M", "G", "H", "GARCON", "GARÇON", "MASCULIN", "MALE", "HOMME"].includes(s)) return "M";
    if (["F", "FILLE", "FEMININ", "FÉMININ", "FEMALE", "FEMME"].includes(s)) return "F";
    return "";
  }

  function normaliserDateCle(dateVal) {
    if (!dateVal) return "";
    const s = String(dateVal).trim();
    if (!s) return "";
    const mIso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (mIso) return `${mIso[1]}-${mIso[2]}-${mIso[3]}`;
    const mFr = s.match(/^(\d{2})[\/\-](\d{2})[\/\-](\d{4})/);
    if (mFr) return `${mFr[3]}-${mFr[2]}-${mFr[1]}`;
    return "";
  }

  function normaliserTelephoneCle(tel) {
    const digits = String(tel || "").replace(/[^0-9]/g, "");
    if (digits.length >= 8) return digits.slice(-8);
    return digits;
  }

  function normaliserAnneeCle(annee) {
    return String(annee || "2026-2027").replace(/\s+/g, "").trim().toLowerCase() || "2026-2027";
  }

  function composerNomCompletEleve(eleve) {
    if (!eleve) return "";
    const nom = String(eleve.nom || "").trim();
    const prenom = String(eleve.prenom || eleve.prenoms || "").trim();
    if (!prenom) return nom;
    const nomNorm = normaliserTexteCle(nom);
    const prenomNorm = normaliserTexteCle(prenom);
    if (nomNorm.includes(prenomNorm)) return nom;
    return `${nom} ${prenom}`.trim();
  }

  function tokensNomTries(nom, prenom = "") {
    const brut = `${nom || ""} ${prenom || ""}`;
    const tokens = normaliserTexteCle(brut).split(" ").filter(t => t.length > 0);
    tokens.sort();
    return tokens;
  }

  function distanceLevenshtein(a, b) {
    const s1 = String(a || "");
    const s2 = String(b || "");
    if (s1 === s2) return 0;
    if (!s1.length) return s2.length;
    if (!s2.length) return s1.length;

    const rows = s1.length + 1;
    const cols = s2.length + 1;
    const prev = new Array(cols);
    const curr = new Array(cols);

    for (let j = 0; j < cols; j++) prev[j] = j;
    for (let i = 1; i < rows; i++) {
      curr[0] = i;
      for (let j = 1; j < cols; j++) {
        const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
        curr[j] = Math.min(
          prev[j] + 1,
          curr[j - 1] + 1,
          prev[j - 1] + cost
        );
      }
      for (let j = 0; j < cols; j++) prev[j] = curr[j];
    }
    return prev[cols - 1];
  }

  function scoreSimilariteNoms(nomA, nomB) {
    const a = normaliserTexteCle(nomA);
    const b = normaliserTexteCle(nomB);
    if (!a || !b) return 0;
    if (a === b) return 1;

    // Inversion exacte de mots (ex: "KOFFI Ama" vs "Ama KOFFI")
    const tokA = a.split(" ").filter(Boolean).sort().join(" ");
    const tokB = b.split(" ").filter(Boolean).sort().join(" ");
    if (tokA === tokB) return 0.98;

    const maxLen = Math.max(a.length, b.length);
    const simDirecte = maxLen > 0 ? 1 - distanceLevenshtein(a, b) / maxLen : 0;
    const maxLenTok = Math.max(tokA.length, tokB.length);
    const simInversee = maxLenTok > 0 ? 1 - distanceLevenshtein(tokA, tokB) / maxLenTok : 0;

    return Math.max(simDirecte, simInversee);
  }

  function estEleveArchive(eleve) {
    if (!eleve || typeof eleve !== "object") return true;
    if (eleve.supprime === true || eleve.archived_at) return true;
    const statut = String(eleve.statut_eleve || "").toLowerCase().trim();
    return statut === "archive" || statut === "fusionne" || statut === "supprime";
  }

  // ─── 2. IDENTIFIANTS UNIQUES & IDEMPOTENCE ─────────────────

  function genererIdUnique(prefixe = "sah") {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return `${prefixe}_${crypto.randomUUID()}`;
    }
    return `${prefixe}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }

  function genererCleIdempotence(prefixe, ...parties) {
    const base = parties.map(p => normaliserTexteCle(p)).join("|");
    let hash = 5381;
    for (let i = 0; i < base.length; i++) {
      hash = ((hash << 5) + hash) + base.charCodeAt(i);
      hash = hash & 0xffffffff;
    }
    const hex = (hash >>> 0).toString(16).padStart(8, "0");
    const fenetreMin = Math.floor(Date.now() / 60000);
    return `${prefixe}_${hex}_${fenetreMin}`;
  }

  function genererMatriculeUniqueEleve(ecoleId, anneeScolaire = "2026-2027", existants = []) {
    const an = String(anneeScolaire || "2026-2027").replace(/[^0-9]/g, "").slice(0, 4) || "2026";
    const ecCode = normaliserCodeCle(ecoleId).slice(0, 4) || "EC";
    const connus = new Set(
      (Array.isArray(existants) ? existants : [])
        .map(e => normaliserCodeCle(e?.numero_eleve || e?.matricule || ""))
        .filter(Boolean)
    );
    for (let attempt = 0; attempt < 25; attempt++) {
      const rand = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
      const ts = String(Date.now()).slice(-3);
      const mat = `${an}-${ecCode}-${rand}${ts}`;
      if (!connus.has(normaliserCodeCle(mat))) return mat;
    }
    return `${an}-${ecCode}-${Date.now().toString(36).toUpperCase()}`;
  }

  // ─── 3. VERROU ANTI-DOUBLE-CLIC & CONCURRENCE ──────────────

  async function executerAvecVerrouAntiDoubleClic(cleVerrou, fn, { bouton = null, cooldownMs = 1200, texteEnCours = null } = {}) {
    const cle = String(cleVerrou || "action_defaut");
    const now = Date.now();
    const etat = VERROUS_EN_COURS.get(cle);
    if (etat && (etat.actif || (now - etat.termineLe) < cooldownMs)) {
      const err = new Error("Action déjà en cours de traitement. Merci de ne pas cliquer plusieurs fois.");
      err.code = "DOUBLE_CLIC_BLOQUE";
      throw err;
    }

    // Verrou inter-onglets (localStorage avec TTL court de 15s)
    const cleLs = "SAH_LOCK_" + cle;
    let tokenLs = null;
    if (typeof localStorage !== "undefined") {
      try {
        const brut = localStorage.getItem(cleLs);
        if (brut) {
          const parsed = JSON.parse(brut);
          if (parsed && (now - Number(parsed.ts || 0)) < 15000) {
            const err = new Error("Un enregistrement identique est déjà en cours dans un autre onglet.");
            err.code = "CONCURRENCE_BLOQUEE";
            throw err;
          }
        }
        tokenLs = `${now}_${Math.random().toString(36).slice(2, 7)}`;
        localStorage.setItem(cleLs, JSON.stringify({ token: tokenLs, ts: now }));
      } catch (e) {
        if (e && (e.code === "CONCURRENCE_BLOQUEE" || e.code === "DOUBLE_CLIC_BLOQUE")) throw e;
      }
    }

    VERROUS_EN_COURS.set(cle, { actif: true, termineLe: 0 });
    let ancienDisabled = false;
    let ancienTexte = null;
    if (bouton) {
      ancienDisabled = Boolean(bouton.disabled);
      bouton.disabled = true;
      if (texteEnCours !== null) {
        ancienTexte = bouton.textContent;
        bouton.textContent = texteEnCours;
      }
    }

    try {
      return await fn();
    } finally {
      VERROUS_EN_COURS.set(cle, { actif: false, termineLe: Date.now() });
      if (tokenLs && typeof localStorage !== "undefined") {
        try {
          const parsed = JSON.parse(localStorage.getItem(cleLs) || "null");
          if (parsed && parsed.token === tokenLs) localStorage.removeItem(cleLs);
        } catch (_) {}
      }
      if (bouton) {
        bouton.disabled = ancienDisabled;
        if (ancienTexte !== null) bouton.textContent = ancienTexte;
      }
    }
  }

  // ─── 4. DÉTECTION DE DOUBLONS : ÉCOLES ─────────────────────

  function verifierDoublonEcole(candidat, ecolesExistantes = [], exclureId = null) {
    const nomC = normaliserTexteCle(candidat?.nom || "");
    const lieuC = normaliserTexteCle(candidat?.lieu || "");
    if (!nomC) return { estDoublon: false, niveau: "ok", candidats: [], message: "" };

    const candidats = [];
    for (const ec of (Array.isArray(ecolesExistantes) ? ecolesExistantes : [])) {
      if (!ec || (exclureId && String(ec.id) === String(exclureId))) continue;
      if (ec.archived_at) continue;
      const nomE = normaliserTexteCle(ec.nom || "");
      const lieuE = normaliserTexteCle(ec.lieu || "");
      if (!nomE) continue;

      const memeLieu = !lieuC || !lieuE || lieuC === lieuE;
      const sim = scoreSimilariteNoms(nomC, nomE);
      if (nomC === nomE && lieuC === lieuE) {
        candidats.push({ ecole: ec, type: "exact", niveau: "blocage", score: 1, raison: "Même nom d'établissement et même localité." });
      } else if (nomC === nomE && memeLieu) {
        candidats.push({ ecole: ec, type: "exact_nom", niveau: "blocage", score: 0.99, raison: "Un établissement portant exactement ce nom existe déjà." });
      } else if (sim >= 0.86 && memeLieu) {
        candidats.push({ ecole: ec, type: "similaire", niveau: "alerte", score: sim, raison: `Nom très proche de "${ec.nom}"${ec.lieu ? " (" + ec.lieu + ")" : ""}.` });
      }
    }

    const blocage = candidats.find(c => c.niveau === "blocage");
    if (blocage) {
      return {
        estDoublon: true,
        niveau: "blocage",
        candidats,
        message: `L'établissement "${blocage.ecole.nom}"${blocage.ecole.lieu ? " (" + blocage.ecole.lieu + ")" : ""} existe déjà.`
      };
    }
    if (candidats.length > 0) {
      return {
        estDoublon: false,
        niveau: "alerte",
        candidats,
        message: `Établissement proche détecté : "${candidats[0].ecole.nom}"${candidats[0].ecole.lieu ? " (" + candidats[0].ecole.lieu + ")" : ""}. Vérifiez qu'il ne s'agit pas d'un doublon.`
      };
    }
    return { estDoublon: false, niveau: "ok", candidats: [], message: "" };
  }

  // ─── 5. DÉTECTION DE DOUBLONS : ÉLÈVES (SEXE OBLIGATOIRE !) ─

  /**
   * Analyse stricte des doublons d'élèves à l'INTÉRIEUR d'un seul établissement.
   * RÈGLE ABSOLUE :
   * - Si e.ecole_id !== ecoleId → IGNORÉ (deux écoles sont totalement indépendantes).
   * - Si sexe candidat ≠ sexe existant (M vs F) → JAMAIS un doublon sur le nom !
   * - Même élève dans une AUTRE année scolaire → réinscription autorisée (niveau "reinscription").
   * - Même nom + même sexe + date de naissance différente → NON bloqué (homonyme possible).
   */
  function verifierDoublonEleve(ecoleId, candidat, elevesExistants = [], { exclureId = null, seuilSimilarite = 0.82 } = {}) {
    if (!ecoleId || !candidat) {
      return { estDoublon: false, niveau: "ok", candidats: [], reinscriptions: [], homonymes: [], message: "" };
    }

    const ecIdStr = String(ecoleId);
    const nomC = composerNomCompletEleve(candidat);
    const nomCNorm = normaliserTexteCle(nomC);
    const sexeC = normaliserSexeCle(candidat.sexe || candidat.genre);
    const dobC = normaliserDateCle(candidat.date_naissance);
    const matC = normaliserCodeCle(candidat.numero_eleve || candidat.matricule || "");
    const anneeC = normaliserAnneeCle(candidat.annee_scolaire || "2026-2027");

    const candidats = [];
    const reinscriptions = [];
    const homonymes = [];

    for (const el of (Array.isArray(elevesExistants) ? elevesExistants : [])) {
      if (!el || typeof el !== "object") continue;
      if (exclureId && String(el.id) === String(exclureId)) continue;
      if (estEleveArchive(el)) continue;

      // 1. CLOISONNEMENT STRICT PAR ÉTABLISSEMENT
      if (!el.ecole_id || String(el.ecole_id) !== ecIdStr) continue;

      const nomE = composerNomCompletEleve(el);
      const nomENorm = normaliserTexteCle(nomE);
      const sexeE = normaliserSexeCle(el.sexe || el.genre);
      const dobE = normaliserDateCle(el.date_naissance);
      const matE = normaliserCodeCle(el.numero_eleve || el.matricule || "");
      const anneeE = normaliserAnneeCle(el.annee_scolaire || "2026-2027");
      const memeAnnee = (anneeC === anneeE);

      // 2. VÉRIFICATION DU MATRICULE (si renseigné sur les deux fiches)
      if (matC && matE && matC === matE) {
        const memeSexeOuVide = (!sexeC || !sexeE || sexeC === sexeE);
        if (memeAnnee) {
          candidats.push({
            eleve: el,
            type: "matricule_identique",
            niveau: "blocage",
            score: 1,
            raison: memeSexeOuVide
              ? `Même matricule (${el.numero_eleve || el.matricule}) déjà attribué dans cet établissement pour l'année ${anneeE}.`
              : `Matricule (${el.numero_eleve || el.matricule}) déjà attribué à un autre élève de sexe opposé dans cet établissement.`
          });
        } else if (memeSexeOuVide) {
          reinscriptions.push({
            eleve: el,
            type: "reinscription_matricule",
            niveau: "info",
            score: 1,
            raison: `Réinscription possible : même matricule trouvé sur l'année ${anneeE}.`
          });
        }
        continue;
      }

      // 3. RÈGLE IMPÉRATIVE : TENIR OBLIGATOIREMENT COMPTE DU SEXE
      // Un garçon (M) et une fille (F) ne sont JAMAIS considérés comme doublons sur leur nom !
      if (sexeC && sexeE && sexeC !== sexeE) {
        continue;
      }

      if (!nomCNorm || !nomENorm) continue;
      const sim = scoreSimilariteNoms(nomCNorm, nomENorm);
      const tokensExact = tokensNomTries(nomC).join(" ") === tokensNomTries(nomE).join(" ");
      const nomExactOuInverse = (nomCNorm === nomENorm) || tokensExact;

      if (!nomExactOuInverse && sim < seuilSimilarite) {
        continue;
      }

      // 4. GESTION DES ANNÉES SCOLAIRES DIFFÉRENTES (RÉINSCRIPTION AUTORISÉE)
      if (!memeAnnee) {
        const dobCompatible = (!dobC || !dobE || dobC === dobE);
        if (nomExactOuInverse && dobCompatible) {
          reinscriptions.push({
            eleve: el,
            type: "reinscription",
            niveau: "info",
            score: sim,
            raison: `Élève déjà inscrit en ${anneeE} dans cet établissement : la réinscription pour ${anneeC} est autorisée.`
          });
        }
        continue;
      }

      // 5. COMPARAISON DE LA DATE DE NAISSANCE (même établissement, même année, même sexe)
      const lesDeuxOntDob = Boolean(dobC && dobE);
      const memeDob = lesDeuxOntDob && dobC === dobE;
      const dobDifferente = lesDeuxOntDob && dobC !== dobE;

      if (dobDifferente) {
        // Dates de naissance clairement différentes : homonymes autorisés !
        if (nomExactOuInverse) {
          homonymes.push({
            eleve: el,
            type: "homonyme",
            niveau: "info",
            score: sim,
            raison: `Même nom et même sexe mais date de naissance différente (${dobE} ≠ ${dobC}).`
          });
        }
        continue;
      }

      if (nomExactOuInverse && memeDob) {
        candidats.push({
          eleve: el,
          type: "exact",
          niveau: "blocage",
          score: 1,
          raison: `Fiche identique : même nom (${nomE}), même sexe (${sexeE || "?"}) et même date de naissance (${dobE}) dans cet établissement (${anneeE}).`
        });
      } else if (nomExactOuInverse && !lesDeuxOntDob) {
        candidats.push({
          eleve: el,
          type: "probable",
          niveau: "alerte",
          score: sim,
          raison: tokensExact && nomCNorm !== nomENorm
            ? `Nom inversé identique (${nomE}) et même sexe (${sexeE || "?"}) dans cet établissement. Renseignez ou vérifiez la date de naissance.`
            : `Même nom (${nomE}) et même sexe (${sexeE || "?"}) déjà inscrit cette année. Vérifiez qu'il ne s'agit pas du même élève.`
        });
      } else if (sim >= seuilSimilarite) {
        candidats.push({
          eleve: el,
          type: "similaire",
          niveau: "alerte",
          score: sim,
          raison: memeDob
            ? `Nom très proche (${nomE}, ${Math.round(sim * 100)} %), même sexe et même date de naissance (${dobE}). Faute de frappe possible.`
            : `Nom similaire (${nomE}, ${Math.round(sim * 100)} %) et même sexe (${sexeE || "?"}) déjà présent dans cet établissement.`
        });
      }
    }

    candidats.sort((a, b) => (a.niveau === "blocage" ? -1 : 1) - (b.niveau === "blocage" ? -1 : 1) || b.score - a.score);

    const aBlocage = candidats.some(c => c.niveau === "blocage");
    const aAlerte = !aBlocage && candidats.some(c => c.niveau === "alerte");

    return {
      estDoublon: aBlocage,
      niveau: aBlocage ? "blocage" : (aAlerte ? "alerte" : "ok"),
      candidats,
      reinscriptions,
      homonymes,
      message: aBlocage
        ? candidats[0].raison
        : (aAlerte ? candidats[0].raison : "")
    };
  }

  // Scanner tous les doublons potentiels d'un établissement (NE JAMAIS croiser 2 écoles)
  function detecterDoublonsElevesEcole(ecoleId, eleves = [], { anneeScolaire = null } = {}) {
    if (!ecoleId) return [];
    const ecIdStr = String(ecoleId);
    const liste = (Array.isArray(eleves) ? eleves : []).filter(e =>
      e && String(e.ecole_id) === ecIdStr && !estEleveArchive(e) &&
      (!anneeScolaire || normaliserAnneeCle(e.annee_scolaire) === normaliserAnneeCle(anneeScolaire))
    );

    const paires = [];
    const vus = new Set();

    for (let i = 0; i < liste.length; i++) {
      const a = liste[i];
      const reste = liste.slice(i + 1);
      const res = verifierDoublonEleve(ecIdStr, a, reste, { exclureId: a.id });
      for (const c of res.candidats) {
        const b = c.eleve;
        const cle = [String(a.id), String(b.id)].sort().join("::");
        if (vus.has(cle)) continue;
        vus.add(cle);
        paires.push({
          ecole_id: ecIdStr,
          eleveA: a,
          eleveB: b,
          type: c.type,
          niveau: c.niveau,
          score: c.score,
          raison: c.raison
        });
      }
    }

    paires.sort((x, y) => (x.niveau === "blocage" ? -1 : 1) - (y.niveau === "blocage" ? -1 : 1) || y.score - x.score);
    return paires;
  }

  // ─── 6. DÉTECTION DE DOUBLONS : CLASSES ────────────────────

  function verifierDoublonClasse(ecoleId, nomClasse, anneeScolaire, classesExistantes = [], exclureId = null) {
    if (!ecoleId || !nomClasse) return { estDoublon: false, niveau: "ok", message: "" };
    const ecIdStr = String(ecoleId);
    const nomNorm = normaliserTexteCle(nomClasse);
    const anNorm = normaliserAnneeCle(anneeScolaire || "2026-2027");

    for (const c of (Array.isArray(classesExistantes) ? classesExistantes : [])) {
      if (!c || (exclureId && String(c.id) === String(exclureId))) continue;
      if (String(c.ecole_id) !== ecIdStr) continue;
      if (normaliserAnneeCle(c.annee_scolaire || "2026-2027") !== anNorm) continue;
      if (normaliserTexteCle(c.nom) === nomNorm) {
        return {
          estDoublon: true,
          niveau: "blocage",
          classeExistante: c,
          message: `La classe "${c.nom}" existe déjà dans cet établissement pour l'année scolaire ${c.annee_scolaire || anneeScolaire}.`
        };
      }
    }
    return { estDoublon: false, niveau: "ok", message: "" };
  }

  // ─── 7. DÉTECTION DE DOUBLONS : SÉRIES, FILIÈRES, MATIÈRES, PAIEMENTS ─

  function verifierDoublonEntiteExt(table, ecoleId, candidat, existants = [], exclureId = null) {
    if (!ecoleId || !candidat) return { estDoublon: false, niveau: "ok", message: "" };
    const ecIdStr = String(ecoleId);
    const rows = (Array.isArray(existants) ? existants : []).filter(r =>
      r && String(r.ecole_id) === ecIdStr && (!exclureId || String(r.id) !== String(exclureId)) && !r.archived_at
    );

    if (table === "series") {
      const codeC = normaliserCodeCle(candidat.code || "");
      const nomC = normaliserTexteCle(candidat.nom || "");
      const dup = rows.find(r =>
        (codeC && normaliserCodeCle(r.code) === codeC) ||
        (nomC && normaliserTexteCle(r.nom) === nomC)
      );
      if (dup) {
        return { estDoublon: true, niveau: "blocage", existant: dup, message: `La série "${dup.code || dup.nom}" existe déjà dans cet établissement.` };
      }
    }

    if (["filieres", "cycles", "niveaux"].includes(table)) {
      const nomC = normaliserTexteCle(candidat.nom || "");
      const codeC = normaliserCodeCle(candidat.code || "");
      const dup = rows.find(r => {
        if (table === "niveaux" && candidat.cycle_id && r.cycle_id && String(r.cycle_id) !== String(candidat.cycle_id)) return false;
        return (nomC && normaliserTexteCle(r.nom) === nomC) || (codeC && normaliserCodeCle(r.code) === codeC);
      });
      if (dup) {
        return { estDoublon: true, niveau: "blocage", existant: dup, message: `Cet élément "${dup.nom}" existe déjà dans cet établissement.` };
      }
    }

    if (table === "specialites") {
      const nomC = normaliserTexteCle(candidat.nom || "");
      const optC = normaliserTexteCle(candidat.option_label || "");
      const dup = rows.find(r =>
        normaliserTexteCle(r.nom) === nomC &&
        normaliserTexteCle(r.option_label || "") === optC &&
        String(r.filiere_id || "") === String(candidat.filiere_id || "") &&
        String(r.serie_id || "") === String(candidat.serie_id || "")
      );
      if (dup) {
        return { estDoublon: true, niveau: "blocage", existant: dup, message: `La spécialité "${dup.nom}" existe déjà dans cette filière/série.` };
      }
    }

    if (table === "matieres_referentiel") {
      const nomC = normaliserTexteCle(candidat.nom || "");
      const typeC = normaliserTexteCle(candidat.type_cours || "theorique");
      const dup = rows.find(r =>
        normaliserTexteCle(r.nom) === nomC &&
        normaliserTexteCle(r.type_cours || "theorique") === typeC
      );
      if (dup) {
        return { estDoublon: true, niveau: "blocage", existant: dup, message: `La matière "${dup.nom}" (${dup.type_cours || "théorique"}) existe déjà dans cet établissement.` };
      }
    }

    if (table === "modules_formation") {
      const nomC = normaliserTexteCle(candidat.nom || "");
      const dup = rows.find(r =>
        String(r.formation_id || "") === String(candidat.formation_id || "") &&
        normaliserTexteCle(r.nom) === nomC
      );
      if (dup) {
        return { estDoublon: true, niveau: "blocage", existant: dup, message: `Le module "${dup.nom}" existe déjà dans cette formation.` };
      }
    }

    if (table === "affectations_matieres") {
      const dup = rows.find(r =>
        String(r.matiere_id || "") === String(candidat.matiere_id || "") &&
        String(r.classe_id || "") === String(candidat.classe_id || "") &&
        String(r.serie_id || "") === String(candidat.serie_id || "") &&
        String(r.formation_id || "") === String(candidat.formation_id || "")
      );
      if (dup) {
        return { estDoublon: true, niveau: "blocage", existant: dup, message: "Cette matière est déjà affectée à cette classe/série/formation." };
      }
    }

    if (table === "paiements_eleves") {
      // Plusieurs paiements partiels pour une même facture SONT AUTORISÉS ;
      // seule une référence de transaction / reçu strictement identique est bloquée.
      const refC = normaliserCodeCle(candidat.reference_recu || candidat.reference_transaction || "");
      if (refC) {
        const dup = rows.find(r => {
          const refE = normaliserCodeCle(r.reference_recu || r.reference_transaction || "");
          return refE && refE === refC;
        });
        if (dup) {
          return {
            estDoublon: true,
            niveau: "blocage",
            existant: dup,
            message: `Un paiement avec la référence "${dup.reference_recu || dup.reference_transaction}" est déjà enregistré dans cet établissement.`
          };
        }
      }
    }

    if (table === "formations") {
      const nomC = normaliserTexteCle(candidat.nom || "");
      const specC = normaliserTexteCle(candidat.specialite_nom || "");
      const dup = rows.find(r =>
        normaliserTexteCle(r.nom) === nomC &&
        normaliserTexteCle(r.specialite_nom || "") === specC
      );
      if (dup) {
        return { estDoublon: true, niveau: "blocage", existant: dup, message: `La formation "${dup.nom}" existe déjà dans cet établissement.` };
      }
    }

    // NOTE : sessions_formation (plusieurs sessions d'une même formation) et
    // affectations_enseignants (un enseignant sur plusieurs classes) sont volontairement autorisés.

    return { estDoublon: false, niveau: "ok", message: "" };
  }

  // ─── 8. DÉTECTION DE DOUBLONS : PAIEMENTS & ABONNEMENTS ────

  function verifierDoublonPaiementAbonnement(candidat, paiementsExistants = []) {
    const refC = normaliserCodeCle(candidat?.reference_transaction || "");
    const ecIdC = candidat?.ecole_id ? String(candidat.ecole_id) : "";
    const planC = String(candidat?.plan || "").toLowerCase().trim();
    const montantC = Number(candidat?.montant || 0);
    const moyenC = String(candidat?.moyen_paiement || "").toLowerCase().trim();
    const now = Date.now();

    for (const p of (Array.isArray(paiementsExistants) ? paiementsExistants : [])) {
      if (!p) continue;
      if (String(p.statut || "").toLowerCase() === "refuse") continue;

      // 1. Même référence de transaction (unicité globale stricte)
      const refE = normaliserCodeCle(p.reference_transaction || "");
      if (refC && refE && refC === refE) {
        return {
          estDoublon: true,
          niveau: "blocage",
          existant: p,
          message: `La référence de transaction "${candidat.reference_transaction}" a déjà été enregistrée.`
        };
      }

      // 2. Même école + même formule + même montant + même moyen dans les 10 dernières minutes (double soumission accidentelle)
      if (!refC && ecIdC && String(p.ecole_id || "") === ecIdC) {
        const tsP = Date.parse(p.created_at || 0) || 0;
        if (
          tsP > 0 &&
          (now - tsP) < 10 * 60 * 1000 &&
          String(p.plan || "").toLowerCase().trim() === planC &&
          Number(p.montant || 0) === montantC &&
          String(p.moyen_paiement || "").toLowerCase().trim() === moyenC
        ) {
          return {
            estDoublon: true,
            niveau: "blocage",
            existant: p,
            message: "Un paiement identique vient déjà d'être soumis pour cet établissement. Veuillez patienter avant de réessayer."
          };
        }
      }
    }
    return { estDoublon: false, niveau: "ok", message: "" };
  }

  function verifierAbonnementActifExistant(ecole, planDemande) {
    if (!ecole || typeof getAbonnementEcole !== "function") return { estDoublon: false };
    const abo = getAbonnementEcole(ecole);
    const planActuel = String(abo?.plan || "gratuit").toLowerCase();
    const planCible = String(planDemande || "").toLowerCase();
    if (abo?.statut === "actif" && planActuel !== "gratuit" && planActuel === planCible) {
      const dateFin = abo.date_fin ? Date.parse(abo.date_fin) : 0;
      if (!dateFin || dateFin > Date.now()) {
        return {
          estDoublon: true,
          niveau: "blocage",
          abonnement: abo,
          message: `Cet établissement dispose déjà d'un abonnement actif "${abo.nom_plan || planActuel}"${abo.date_fin ? " jusqu'au " + String(abo.date_fin).slice(0, 10) : ""}.`
        };
      }
    }
    return { estDoublon: false };
  }

  // ─── 9. HISTORIQUE & FUSION SÉCURISÉE (MÊME ÉCOLE UNIQUEMENT) ─

  function enregistrerHistoriqueDoublon(entree) {
    try {
      const rec = {
        id: genererIdUnique("hist"),
        created_at: new Date().toISOString(),
        ...entree
      };
      if (typeof localStorage !== "undefined") {
        const list = JSON.parse(localStorage.getItem(CLE_HIST_DOUBLONS) || "[]");
        const next = [rec, ...(Array.isArray(list) ? list : [])].slice(0, 200);
        localStorage.setItem(CLE_HIST_DOUBLONS, JSON.stringify(next));
      }
      return rec;
    } catch (_) {
      return null;
    }
  }

  function listerHistoriqueDoublons(ecoleId = null) {
    try {
      if (typeof localStorage === "undefined") return [];
      const list = JSON.parse(localStorage.getItem(CLE_HIST_DOUBLONS) || "[]");
      if (!Array.isArray(list)) return [];
      if (!ecoleId) return list;
      return list.filter(x => String(x?.ecole_id || "") === String(ecoleId));
    } catch (_) {
      return [];
    }
  }

  /**
   * Fusionne deux fiches élèves RÉELLEMENT identiques à l'intérieur du MÊME établissement.
   * Archive logiquement la fiche doublon (jamais de suppression définitive aveugle).
   */
  async function fusionnerElevesMemeEcole({ ecoleId, principalId, doublonId, auteur = null }) {
    if (!ecoleId || !principalId || !doublonId) {
      throw new Error("Paramètres de fusion incomplets.");
    }
    if (String(principalId) === String(doublonId)) {
      throw new Error("Impossible de fusionner une fiche avec elle-même.");
    }
    if (auteur && auteur.role && !["super_admin", "directeur", "secretaire"].includes(auteur.role)) {
      throw new Error("Action réservée à la direction, au secrétariat ou au Super Admin.");
    }

    const sb = (typeof supabaseClient !== "undefined" && supabaseClient && typeof supabaseClient.from === "function")
      ? supabaseClient
      : null;

    // 1. Tenter la RPC transactionnelle serveur (atomique, sécurisée PostgreSQL)
    if (sb && typeof sb.rpc === "function" && (typeof sb.estConnecteASupabase !== "function" || sb.estConnecteASupabase())) {
      try {
        const { data, error } = await sb.rpc("fusionner_eleves_meme_ecole", {
          p_ecole_id: ecoleId,
          p_principal_id: principalId,
          p_doublon_id: doublonId
        });
        if (!error && data) {
          enregistrerHistoriqueDoublon({
            ecole_id: ecoleId,
            type_action: "fusion_eleves_rpc",
            principal_id: principalId,
            doublon_id: doublonId,
            auteur_id: auteur?.id || null,
            auteur_nom: auteur?.nom_complet || "Administration"
          });
          return typeof data === "string" ? JSON.parse(data) : data;
        }
        // Si erreur métier explicite (écoles différentes, droit refusé), la propager immédiatement !
        if (error && !String(error.message || "").toLowerCase().includes("could not find the function") && error.code !== "42883" && error.code !== "PGRST202") {
          throw error;
        }
      } catch (e) {
        if (e && !String(e.message || "").toLowerCase().includes("could not find the function") && e.code !== "42883" && e.code !== "PGRST202") {
          throw e;
        }
      }
    }

    // 2. Repli sécurisé côté client (uniquement si la RPC SQL 24 n'est pas encore déployée)
    let elevePrincipal = null;
    let eleveDoublon = null;
    if (sb && (typeof sb.estConnecteASupabase !== "function" || sb.estConnecteASupabase())) {
      const { data: rows, error: errSel } = await sb.from("eleves")
        .select("*")
        .in("id", [principalId, doublonId]);
      if (errSel) throw errSel;
      elevePrincipal = (rows || []).find(r => String(r.id) === String(principalId));
      eleveDoublon = (rows || []).find(r => String(r.id) === String(doublonId));
    } else if (typeof getLocalStore === "function") {
      const store = getLocalStore();
      elevePrincipal = (store?.eleves || []).find(r => String(r.id) === String(principalId));
      eleveDoublon = (store?.eleves || []).find(r => String(r.id) === String(doublonId));
    }

    if (!elevePrincipal || !eleveDoublon) {
      throw new Error("Une des deux fiches élèves est introuvable.");
    }
    // GARDE ABSOLUE : indépendance des établissements
    if (String(elevePrincipal.ecole_id) !== String(ecoleId) || String(eleveDoublon.ecole_id) !== String(ecoleId)) {
      throw new Error("⛔ Fusion interdite : les deux élèves doivent impérativement appartenir au même établissement.");
    }

    // Compléter les champs manquants de la fiche principale sans écraser les données existantes
    const patchPrincipal = {};
    ["date_naissance", "numero_eleve", "parent_nom", "parent_numero", "tuteur_nom", "tuteur_numero", "domicile", "maladie", "prenom"].forEach(k => {
      if ((!elevePrincipal[k] || String(elevePrincipal[k]).trim() === "") && eleveDoublon[k]) {
        patchPrincipal[k] = eleveDoublon[k];
      }
    });

    if (sb && (typeof sb.estConnecteASupabase !== "function" || sb.estConnecteASupabase())) {
      if (Object.keys(patchPrincipal).length > 0) {
        await sb.from("eleves").update(patchPrincipal).eq("id", principalId).eq("ecole_id", ecoleId);
      }
      // Transférer les notes qui ne créent pas de conflit sur la fiche principale
      const { data: notesPrin } = await sb.from("notes").select("periode, matiere, type_note").eq("eleve_id", principalId).eq("ecole_id", ecoleId);
      const clesPrin = new Set((notesPrin || []).map(n => `${n.periode}::${n.matiere}::${n.type_note}`));
      const { data: notesDup } = await sb.from("notes").select("id, periode, matiere, type_note").eq("eleve_id", doublonId).eq("ecole_id", ecoleId);
      for (const nd of (notesDup || [])) {
        const k = `${nd.periode}::${nd.matiere}::${nd.type_note}`;
        if (!clesPrin.has(k)) {
          await sb.from("notes").update({ eleve_id: principalId }).eq("id", nd.id).eq("ecole_id", ecoleId);
        }
      }
      // Transférer absences
      await sb.from("absences").update({ eleve_id: principalId }).eq("eleve_id", doublonId).eq("ecole_id", ecoleId);
      // Archivage logique (pas de suppression définitive si la colonne existe)
      const nowIso = new Date().toISOString();
      const { error: errArch } = await sb.from("eleves").update({
        statut_eleve: "archive",
        archived_at: nowIso,
        merged_into_id: principalId,
        observations_admin: `Fusionné vers ${principalId} le ${nowIso.slice(0, 10)}`
      }).eq("id", doublonId).eq("ecole_id", ecoleId);
      if (errArch) {
        // Fallback propre si sql/24 (et sql/23) ne sont pas encore exécutés
        await sb.from("eleves").delete().eq("id", doublonId).eq("ecole_id", ecoleId);
      }
    }

    // Journal local
    const entreeHist = enregistrerHistoriqueDoublon({
      ecole_id: ecoleId,
      type_action: "fusion_eleves",
      principal_id: principalId,
      principal_nom: elevePrincipal.nom,
      doublon_id: doublonId,
      doublon_nom: eleveDoublon.nom,
      champs_completes: Object.keys(patchPrincipal),
      auteur_id: auteur?.id || null,
      auteur_nom: auteur?.nom_complet || "Administration"
    });

    return { ok: true, principal_id: principalId, doublon_id: doublonId, champs_completes: Object.keys(patchPrincipal), historique: entreeHist };
  }

  // ─── 10. MODALE UI RÉUTILISABLE D'ALERTE DOUBLONS ──────────

  function _esc(v) {
    return String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /**
   * Affiche une alerte interactive claire en cas de doublon exact ou probable d'élève.
   * Retourne une Promise<boolean> :
   *  - false : l'utilisateur annule pour vérifier la fiche existante
   *  - true  : l'utilisateur confirme explicitement qu'il s'agit d'un autre élève (impossible si blocage dur)
   */
  function afficherAlerteDoublonsModal({ titre = "Doublon potentiel détecté", resultat, classes = [], autoriserForcer = true }) {
    return new Promise((resolve) => {
      if (typeof document === "undefined") return resolve(false);

      const estBlocage = resultat?.niveau === "blocage";
      const peutForcer = autoriserForcer && !estBlocage;

      let overlay = document.getElementById("modalAlerteAntiDoublon");
      if (!overlay) {
        overlay = document.createElement("div");
        overlay.id = "modalAlerteAntiDoublon";
        overlay.style.cssText = "position:fixed;inset:0;background:rgba(10,25,47,0.72);z-index:1000000;display:flex;align-items:center;justify-content:center;padding:16px;backdrop-filter:blur(3px);";
        document.body.appendChild(overlay);
      }

      const nomClasse = (cid) => {
        const c = (Array.isArray(classes) ? classes : []).find(x => String(x.id) === String(cid));
        return c ? c.nom : "Classe de l'établissement";
      };

      const listeHtml = (resultat?.candidats || []).slice(0, 6).map(c => {
        const el = c.eleve || {};
        const sexeLbl = normaliserSexeCle(el.sexe || el.genre) === "F" ? "Fille (F)" : "Garçon (M)";
        return `
          <div style="background:${c.niveau === "blocage" ? "#FEF2F2" : "#FFFBEB"};border:1px solid ${c.niveau === "blocage" ? "#FCA5A5" : "#FCD34D"};border-radius:9px;padding:10px 12px;margin-bottom:8px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <strong style="color:#0A192F;font-size:13.5px;">${_esc(composerNomCompletEleve(el))}</strong>
              <span style="font-size:11px;font-weight:800;padding:2px 8px;border-radius:999px;background:${c.niveau === "blocage" ? "#FEE2E2" : "#FEF3C7"};color:${c.niveau === "blocage" ? "#991B1B" : "#92400E"};">
                ${c.niveau === "blocage" ? "DOUBLON EXACT" : `RESSEMBLANCE ${Math.round((c.score || 0) * 100)} %`}
              </span>
            </div>
            <div style="font-size:12px;color:#475569;margin-top:4px;line-height:1.45;">
              ${_esc(sexeLbl)} · Né(e) le : <b>${_esc(el.date_naissance || "Non renseignée")}</b> · Classe : <b>${_esc(nomClasse(el.classe_id))}</b>
              ${el.numero_eleve ? ` · Matricule : <b>${_esc(el.numero_eleve)}</b>` : ""}
              <br><span style="color:${c.niveau === "blocage" ? "#B91C1C" : "#92400E"};">${_esc(c.raison)}</span>
            </div>
          </div>
        `;
      }).join("");

      overlay.innerHTML = `
        <div style="background:#fff;border-radius:14px;max-width:520px;width:100%;max-height:88vh;overflow-y:auto;box-shadow:0 25px 50px rgba(0,0,0,0.35);border:1.5px solid ${estBlocage ? "#EF4444" : "#F59E0B"};">
          <div style="padding:16px 20px;border-bottom:1px solid #E2E8F0;background:${estBlocage ? "#FEF2F2" : "#FFFBEB"};display:flex;align-items:center;gap:10px;">
            <span style="font-size:24px;">${estBlocage ? "⛔" : "⚠️"}</span>
            <div>
              <h3 style="margin:0;font-size:16px;color:${estBlocage ? "#991B1B" : "#92400E"};font-weight:800;">${_esc(titre)}</h3>
              <p style="margin:2px 0 0;font-size:12px;color:#475569;">Contrôle strict effectué uniquement dans votre établissement (sexe pris en compte).</p>
            </div>
          </div>
          <div style="padding:16px 20px;">
            <p style="font-size:13px;color:#334155;margin:0 0 12px;line-height:1.5;">
              ${estBlocage
                ? "Un élève identique existe déjà dans cet établissement pour la même année scolaire. L'inscription est bloquée pour éviter un doublon."
                : "Une ou plusieurs fiches proches existent déjà dans cet établissement. Vérifiez qu'il ne s'agit pas du même élève avant de continuer :"}
            </p>
            ${listeHtml}
          </div>
          <div style="padding:12px 20px;background:#F8FAFC;border-top:1px solid #E2E8F0;display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;">
            <button type="button" id="btnAntiDupAnnuler" style="padding:8px 16px;border-radius:8px;border:1px solid #CBD5E1;background:#fff;color:#0A192F;font-weight:700;cursor:pointer;">
              ${estBlocage ? "Fermer & vérifier la fiche" : "Annuler & vérifier"}
            </button>
            ${peutForcer ? `
              <button type="button" id="btnAntiDupForcer" style="padding:8px 16px;border-radius:8px;border:none;background:#C99436;color:#fff;font-weight:800;cursor:pointer;">
                C'est un autre élève, enregistrer
              </button>
            ` : ""}
          </div>
        </div>
      `;
      overlay.style.display = "flex";

      const fermer = (choix) => {
        overlay.style.display = "none";
        overlay.innerHTML = "";
        resolve(choix);
      };
      const btnAnn = document.getElementById("btnAntiDupAnnuler");
      if (btnAnn) btnAnn.onclick = () => fermer(false);
      const btnF = document.getElementById("btnAntiDupForcer");
      if (btnF) btnF.onclick = () => fermer(true);
    });
  }

  // Export global
  const API = {
    normaliserTexteCle,
    normaliserCodeCle,
    normaliserSexeCle,
    normaliserDateCle,
    normaliserTelephoneCle,
    normaliserAnneeCle,
    composerNomCompletEleve,
    tokensNomTries,
    distanceLevenshtein,
    scoreSimilariteNoms,
    estEleveArchive,
    genererIdUnique,
    genererCleIdempotence,
    genererMatriculeUniqueEleve,
    executerAvecVerrouAntiDoubleClic,
    verifierDoublonEcole,
    verifierDoublonEleve,
    detecterDoublonsElevesEcole,
    verifierDoublonClasse,
    verifierDoublonEntiteExt,
    verifierDoublonPaiementAbonnement,
    verifierAbonnementActifExistant,
    enregistrerHistoriqueDoublon,
    listerHistoriqueDoublons,
    fusionnerElevesMemeEcole,
    afficherAlerteDoublonsModal
  };

  Object.keys(API).forEach(k => {
    globalScope[k] = API[k];
  });
  globalScope.SAH_ANTI_DOUBLONS = API;
})(typeof window !== "undefined" ? window : globalThis);
