// ============================================================
//  SAH GESTION SCOLAIRE — MODULE D'EXTENSION
//  Lycées généraux, Lycées techniques, Établissements professionnels
//  & Centres de formation professionnelle et technique
//  Compatible 100 % avec Primaire & Collège existants
//  Stockage hybride : Supabase (si sql/23 appliqué) + localStorage
// ============================================================

(function (globalScope) {
  "use strict";

  const TABLES_EXTENSION = [
    "cycles",
    "niveaux",
    "series",
    "filieres",
    "specialites",
    "formations",
    "sessions_formation",
    "periodes_evaluation",
    "matieres_referentiel",
    "modules_formation",
    "affectations_matieres",
    "affectations_enseignants",
    "evaluations_config",
    "historique_saisies",
    "frais_scolarite",
    "paiements_eleves",
    "entreprises_partenaires",
    "stages",
    "transferts_eleves"
  ];

  // Stockage local isolé par établissement (clé dédiée, ne touche jamais SAH_LOCAL_DB Primaire/Collège)
  function _cleStockage(ecoleId) {
    return "SAH_EXT_DB_" + String(ecoleId || "global").trim();
  }

  function _genererId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      const r = (Math.random() * 16) | 0;
      const v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function _lireStoreLocal(ecoleId) {
    const vide = { notes_etendues: [], classes_ext: [] };
    TABLES_EXTENSION.forEach(t => { vide[t] = []; });
    if (typeof localStorage === "undefined") return vide;
    try {
      const raw = localStorage.getItem(_cleStockage(ecoleId));
      if (!raw) return vide;
      const parsed = JSON.parse(raw);
      TABLES_EXTENSION.forEach(t => {
        if (!Array.isArray(parsed[t])) parsed[t] = [];
      });
      if (!Array.isArray(parsed.notes_etendues)) parsed.notes_etendues = [];
      if (!Array.isArray(parsed.classes_ext)) parsed.classes_ext = [];
      return parsed;
    } catch (_) {
      return vide;
    }
  }

  function _sauverStoreLocal(ecoleId, store) {
    if (typeof localStorage === "undefined") return;
    try {
      localStorage.setItem(_cleStockage(ecoleId), JSON.stringify(store));
    } catch (_) {}
  }

  function _getSupabaseClient() {
    if (typeof window !== "undefined" && window.supabaseClient && typeof window.supabaseClient.from === "function") {
      return window.supabaseClient;
    }
    if (typeof supabaseClient !== "undefined" && supabaseClient && typeof supabaseClient.from === "function") {
      return supabaseClient;
    }
    return null;
  }

  // Indique si la table distante est disponible (évite de spammer la console si sql/23 pas encore exécuté)
  const _tablesIndisponibles = {};

  function _estErreurTableAbsente(err) {
    if (!err) return false;
    const msg = String(err.message || err.details || err.hint || "").toLowerCase();
    return (
      err.code === "42P01" ||
      err.code === "PGRST205" ||
      msg.includes("does not exist") ||
      msg.includes("could not find the table") ||
      msg.includes("schema cache")
    );
  }

  // ─── CRUD HYBRIDE (Supabase si disponible, sinon localStorage) ───

  async function listerEntiteExt(table, ecoleId, filtres = {}) {
    if (!ecoleId) return [];
    const sb = _getSupabaseClient();
    const store = _lireStoreLocal(ecoleId);

    if (sb && !_tablesIndisponibles[table] && TABLES_EXTENSION.includes(table)) {
      try {
        let q = sb.from(table).select("*").eq("ecole_id", ecoleId);
        Object.keys(filtres).forEach(k => {
          if (filtres[k] !== undefined && filtres[k] !== null && filtres[k] !== "") {
            q = q.eq(k, filtres[k]);
          }
        });
        const { data, error } = await q.order("created_at", { ascending: true });
        if (error) {
          if (_estErreurTableAbsente(error)) {
            _tablesIndisponibles[table] = true;
          }
        } else if (Array.isArray(data)) {
          // Si la requête n'est pas filtrée, synchroniser le miroir local
          if (Object.keys(filtres).length === 0) {
            store[table] = data;
            _sauverStoreLocal(ecoleId, store);
          }
          return data;
        }
      } catch (_) {}
    }

    const liste = Array.isArray(store[table]) ? store[table] : [];
    return liste.filter(item => {
      return Object.keys(filtres).every(k => {
        if (filtres[k] === undefined || filtres[k] === null || filtres[k] === "") return true;
        return String(item[k] ?? "") === String(filtres[k]);
      });
    });
  }

  async function ajouterEntiteExt(table, ecoleId, payload) {
    if (!ecoleId) throw new Error("Établissement requis.");
    const existants = await listerEntiteExt(table, ecoleId);
    if (typeof verifierDoublonEntiteExt === "function") {
      const verif = verifierDoublonEntiteExt(table, ecoleId, payload, existants);
      if (verif.estDoublon) {
        const errDup = new Error(`⛔ ${verif.message}`);
        errDup.code = "DOUBLON_ENTITE_EXT";
        throw errDup;
      }
    }

    const rec = {
      ...payload,
      id: payload.id || _genererId(),
      ecole_id: ecoleId,
      created_at: payload.created_at || new Date().toISOString()
    };

    const sb = _getSupabaseClient();
    if (sb && !_tablesIndisponibles[table] && TABLES_EXTENSION.includes(table)) {
      try {
        const { data, error } = await sb.from(table).insert([rec]).select().single();
        if (!error && data) {
          const store = _lireStoreLocal(ecoleId);
          store[table] = [...(store[table] || []).filter(x => x.id !== data.id), data];
          _sauverStoreLocal(ecoleId, store);
          return data;
        }
        if (error && error.code === "23505") {
          const errDup = new Error("⛔ Cet élément existe déjà dans cet établissement.");
          errDup.code = "DOUBLON_ENTITE_EXT";
          throw errDup;
        }
        if (error && _estErreurTableAbsente(error)) {
          _tablesIndisponibles[table] = true;
        }
      } catch (e) {
        if (e && e.code === "DOUBLON_ENTITE_EXT") throw e;
      }
    }

    const store = _lireStoreLocal(ecoleId);
    if (!Array.isArray(store[table])) store[table] = [];
    store[table].push(rec);
    _sauverStoreLocal(ecoleId, store);
    return rec;
  }

  async function modifierEntiteExt(table, ecoleId, id, patch) {
    if (!ecoleId || !id) throw new Error("Identifiant requis.");
    const sb = _getSupabaseClient();
    if (sb && !_tablesIndisponibles[table] && TABLES_EXTENSION.includes(table)) {
      try {
        const { data, error } = await sb.from(table).update(patch).eq("id", id).eq("ecole_id", ecoleId).select().single();
        if (!error && data) {
          const store = _lireStoreLocal(ecoleId);
          store[table] = (store[table] || []).map(x => (x.id === id ? data : x));
          _sauverStoreLocal(ecoleId, store);
          return data;
        }
        if (error && _estErreurTableAbsente(error)) {
          _tablesIndisponibles[table] = true;
        }
      } catch (_) {}
    }

    const store = _lireStoreLocal(ecoleId);
    let updated = null;
    store[table] = (store[table] || []).map(x => {
      if (x.id === id) {
        updated = { ...x, ...patch };
        return updated;
      }
      return x;
    });
    _sauverStoreLocal(ecoleId, store);
    return updated;
  }

  async function supprimerEntiteExt(table, ecoleId, id) {
    if (!ecoleId || !id) throw new Error("Identifiant requis.");
    const sb = _getSupabaseClient();
    if (sb && !_tablesIndisponibles[table] && TABLES_EXTENSION.includes(table)) {
      try {
        const { error } = await sb.from(table).delete().eq("id", id).eq("ecole_id", ecoleId);
        if (error && _estErreurTableAbsente(error)) {
          _tablesIndisponibles[table] = true;
        }
      } catch (_) {}
    }

    const store = _lireStoreLocal(ecoleId);
    store[table] = (store[table] || []).filter(x => x.id !== id);
    _sauverStoreLocal(ecoleId, store);
    return true;
  }

  // Vérifier si un cycle peut être supprimé sans casser des données historiques
  async function verifierCycleSupprimable(ecoleId, cycleId, classesExistantes = []) {
    const niveaux = await listerEntiteExt("niveaux", ecoleId, { cycle_id: cycleId });
    const series = await listerEntiteExt("series", ecoleId, { cycle_id: cycleId });
    const classesLiees = (classesExistantes || []).filter(c => c.cycle_id === cycleId);
    const store = _lireStoreLocal(ecoleId);
    const classesExtLiees = (store.classes_ext || []).filter(c => c.cycle_id === cycleId);

    const blocages = [];
    if (niveaux.length) blocages.push(`${niveaux.length} niveau(x)`);
    if (series.length) blocages.push(`${series.length} série(s)`);
    if (classesLiees.length || classesExtLiees.length) blocages.push(`${classesLiees.length + classesExtLiees.length} classe(s)`);

    return {
      supprimable: blocages.length === 0,
      raison: blocages.length ? `Impossible de supprimer ce cycle : rattaché à ${blocages.join(", ")}.` : ""
    };
  }

  // ─── NOTES ÉTENDUES STRICTEMENT ISOLÉES PAR PÉRIODE / SESSION ───

  function _cleNoteEtendue(n) {
    return [
      n.ecole_id || "",
      n.annee_scolaire || "2026-2027",
      n.session_id || "defaut",
      n.classe_id || n.formation_id || "",
      n.eleve_id || "",
      n.module_id || n.matiere_id || String(n.matiere_nom || "").toUpperCase().trim(),
      n.periode_id || String(n.periode_libelle || "").toUpperCase().trim(),
      String(n.type_note || "DEVOIR_SURVEILLE").toUpperCase().trim()
    ].join("::");
  }

  function listerNotesEtendues(ecoleId, filtres = {}) {
    const store = _lireStoreLocal(ecoleId);
    return (store.notes_etendues || []).filter(n => {
      if (filtres.annee_scolaire && n.annee_scolaire !== filtres.annee_scolaire) return false;
      if (filtres.session_id && String(n.session_id || "") !== String(filtres.session_id)) return false;
      if (filtres.classe_id && String(n.classe_id || "") !== String(filtres.classe_id)) return false;
      if (filtres.formation_id && String(n.formation_id || "") !== String(filtres.formation_id)) return false;
      if (filtres.periode_id && String(n.periode_id || "") !== String(filtres.periode_id)) return false;
      if (filtres.eleve_id && String(n.eleve_id || "") !== String(filtres.eleve_id)) return false;
      if (filtres.matiere_id && String(n.matiere_id || "") !== String(filtres.matiere_id)) return false;
      if (filtres.module_id && String(n.module_id || "") !== String(filtres.module_id)) return false;
      if (filtres.type_note && String(n.type_note || "") !== String(filtres.type_note)) return false;
      return true;
    });
  }

  async function enregistrerNoteEtendue(ecoleId, noteInput, auteur = {}) {
    if (!ecoleId) throw new Error("Établissement requis.");
    if (!noteInput.eleve_id) throw new Error("Élève / stagiaire requis.");
    if (!noteInput.periode_id && !noteInput.periode_libelle) {
      throw new Error("Une période ou session d'évaluation est obligatoire pour éviter tout mélange.");
    }
    if (!noteInput.classe_id && !noteInput.formation_id) {
      throw new Error("Une classe ou formation est obligatoire.");
    }
    if (!noteInput.matiere_id && !noteInput.module_id && !noteInput.matiere_nom) {
      throw new Error("Une matière ou un module est obligatoire.");
    }

    const valeur = Number(noteInput.valeur);
    const bareme = Math.max(1, Number(noteInput.bareme_max || 20));
    if (Number.isNaN(valeur) || valeur < 0 || valeur > bareme) {
      throw new Error(`Note invalide : saisir une valeur entre 0 et ${bareme}.`);
    }

    const store = _lireStoreLocal(ecoleId);
    const rec = {
      id: noteInput.id || _genererId(),
      ecole_id: ecoleId,
      annee_scolaire: noteInput.annee_scolaire || "2026-2027",
      session_id: noteInput.session_id || "",
      classe_id: noteInput.classe_id || "",
      serie_id: noteInput.serie_id || "",
      niveau_id: noteInput.niveau_id || "",
      formation_id: noteInput.formation_id || "",
      eleve_id: noteInput.eleve_id,
      matiere_id: noteInput.matiere_id || "",
      module_id: noteInput.module_id || "",
      matiere_nom: String(noteInput.matiere_nom || "").trim(),
      periode_id: noteInput.periode_id || "",
      periode_libelle: String(noteInput.periode_libelle || "").trim(),
      type_note: String(noteInput.type_note || "DEVOIR_SURVEILLE").toUpperCase().trim(),
      valeur: valeur,
      bareme_max: bareme,
      coefficient: Math.max(0.1, Number(noteInput.coefficient || 1)),
      ponderation: Math.max(0.1, Number(noteInput.ponderation || 1)),
      commentaire: String(noteInput.commentaire || "").trim(),
      saisi_par: auteur.id || "",
      saisi_par_nom: auteur.nom_complet || auteur.nom || "",
      updated_at: new Date().toISOString()
    };

    const cle = _cleNoteEtendue(rec);
    const idx = (store.notes_etendues || []).findIndex(n => _cleNoteEtendue(n) === cle);
    let ancienneValeur = null;
    let action = "creation";
    if (idx >= 0) {
      ancienneValeur = store.notes_etendues[idx].valeur;
      rec.id = store.notes_etendues[idx].id;
      store.notes_etendues[idx] = rec;
      action = "modification";
    } else {
      store.notes_etendues.push(rec);
    }
    _sauverStoreLocal(ecoleId, store);

    // Journalisation de l'historique de saisie
    await ajouterEntiteExt("historique_saisies", ecoleId, {
      user_id: auteur.id || null,
      user_nom: auteur.nom_complet || auteur.nom || "Utilisateur",
      action,
      classe_id: rec.classe_id || null,
      periode: rec.periode_libelle || rec.periode_id,
      matiere_nom: rec.matiere_nom,
      eleve_id: rec.eleve_id,
      ancienne_valeur: ancienneValeur,
      nouvelle_valeur: rec.valeur,
      details: `${rec.type_note} (${rec.valeur}/${rec.bareme_max}, pond. ${rec.ponderation}, coef. ${rec.coefficient})`
    });

    return rec;
  }

  // ─── CONTRÔLE DES DROITS D'UN ENSEIGNANT (MULTI-CLASSES / SÉRIES / MATIÈRES / MODULES) ───

  function verifierDroitSaisieEnseignant(profil, affectations, cible = {}) {
    if (!profil) return { autorise: false, raison: "Profil non connecté." };
    if (["super_admin", "directeur", "secretaire"].includes(profil.role)) {
      return { autorise: true, raison: "" };
    }
    if (profil.role !== "enseignant") {
      return { autorise: false, raison: "Rôle non autorisé pour la saisie." };
    }
    const mesAff = (affectations || []).filter(a => String(a.enseignant_id) === String(profil.id));
    if (mesAff.length === 0) {
      return { autorise: false, raison: "Aucune affectation active pour cet enseignant." };
    }
    const ok = mesAff.some(a => {
      if (a.peut_saisir === false) return false;
      if (cible.classe_id && a.classe_id && String(a.classe_id) !== String(cible.classe_id)) return false;
      if (cible.serie_id && a.serie_id && String(a.serie_id) !== String(cible.serie_id)) return false;
      if (cible.matiere_id && a.matiere_id && String(a.matiere_id) !== String(cible.matiere_id)) return false;
      if (cible.module_id && a.module_id && String(a.module_id) !== String(cible.module_id)) return false;
      if (cible.estModification && a.peut_modifier === false) return false;
      return true;
    });
    return ok
      ? { autorise: true, raison: "" }
      : { autorise: false, raison: "Saisie restreinte aux classes, séries et matières/modules autorisés." };
  }

  // ─── INITIALISATION DE MODÈLES TOGOLAIS (CONFIGURABLES, JAMAIS IMPOSÉS) ───

  async function initialiserPresetsEcole(ecoleId, typeEtab, modeOrga) {
    const store = _lireStoreLocal(ecoleId);
    const ajouts = { cycles: 0, series: 0, periodes: 0, evaluations: 0, matieres: 0 };

    const cyclesExist = await listerEntiteExt("cycles", ecoleId);
    const seriesExist = await listerEntiteExt("series", ecoleId);
    const periodesExist = await listerEntiteExt("periodes_evaluation", ecoleId);
    const evalsExist = await listerEntiteExt("evaluations_config", ecoleId);

    // 1. Cycles par défaut selon type
    if (cyclesExist.length === 0) {
      let listeCycles = [];
      if (typeEtab === "lycee_general") {
        listeCycles = [{ code: "LYC-G", nom: "Second cycle général (2nde - Tle)", nb_annees: 3, ordre: 1 }];
      } else if (typeEtab === "lycee_technique") {
        listeCycles = [{ code: "LYC-T", nom: "Second cycle technique (2nde - Tle)", nb_annees: 3, ordre: 1 }];
      } else if (typeEtab === "professionnel") {
        listeCycles = [
          { code: "CAP", nom: "Formation Professionnelle (CAP)", nb_annees: 2, ordre: 1 },
          { code: "BT", nom: "Brevet de Technicien (BT)", nb_annees: 3, ordre: 2 }
        ];
      } else if (typeEtab === "centre_formation") {
        listeCycles = [{ code: "CFP", nom: "Parcours de formation qualifiante", nb_annees: 1, ordre: 1 }];
      }
      for (const c of listeCycles) {
        await ajouterEntiteExt("cycles", ecoleId, c);
        ajouts.cycles++;
      }
    }

    // 2. Séries configurables (Togo)
    if (seriesExist.length === 0) {
      let modeles = [];
      if (typeEtab === "lycee_general") {
        modeles = typeof SERIES_GENERALES_DEFAUT !== "undefined" ? SERIES_GENERALES_DEFAUT : [
          { code: "A4", nom: "Série A4", categorie: "generale" },
          { code: "C", nom: "Série C", categorie: "generale" },
          { code: "D", nom: "Série D", categorie: "generale" }
        ];
      } else if (typeEtab === "lycee_technique" || typeEtab === "professionnel") {
        modeles = typeof SERIES_TECHNIQUES_DEFAUT !== "undefined" ? SERIES_TECHNIQUES_DEFAUT : [
          { code: "G1", nom: "G1 Secrétariat", categorie: "technique" },
          { code: "G2", nom: "G2 Comptabilité", categorie: "technique" },
          { code: "G3", nom: "G3 Commerce", categorie: "technique" },
          { code: "F1", nom: "F1 Mécanique", categorie: "technique" },
          { code: "F2", nom: "F2 Électronique", categorie: "technique" },
          { code: "F3", nom: "F3 Électrotechnique", categorie: "technique" },
          { code: "F4", nom: "F4 Génie Civil", categorie: "technique" }
        ];
      }
      for (const s of modeles) {
        await ajouterEntiteExt("series", ecoleId, s);
        ajouts.series++;
      }
    }

    // 3. Périodes selon organisation
    if (periodesExist.length === 0) {
      let listeP = [];
      const annee = "2026-2027";
      if (modeOrga === "semestrielle") {
        listeP = [
          { type_periode: "semestre", code: "S1", libelle: "Semestre 1", ordre: 1, date_debut: "2026-09-15", date_fin: "2027-01-31", annee_scolaire: annee },
          { type_periode: "semestre", code: "S2", libelle: "Semestre 2", ordre: 2, date_debut: "2027-02-01", date_fin: "2027-06-30", annee_scolaire: annee }
        ];
      } else if (modeOrga === "modulaire") {
        listeP = [
          { type_periode: "module", code: "M1", libelle: "Module 1", ordre: 1, date_debut: "2026-10-01", date_fin: "2026-12-15", annee_scolaire: annee },
          { type_periode: "module", code: "M2", libelle: "Module 2", ordre: 2, date_debut: "2027-01-05", date_fin: "2027-03-31", annee_scolaire: annee },
          { type_periode: "module", code: "M3", libelle: "Module 3", ordre: 3, date_debut: "2027-04-05", date_fin: "2027-06-30", annee_scolaire: annee }
        ];
      } else if (modeOrga === "annuelle") {
        listeP = [
          { type_periode: "session", code: "AN1", libelle: "Année scolaire 2026-2027", ordre: 1, date_debut: "2026-09-15", date_fin: "2027-06-30", annee_scolaire: annee }
        ];
      } else if (modeOrga === "session") {
        listeP = [
          { type_periode: "session", code: "SES1", libelle: "Session 1", ordre: 1, date_debut: "2026-10-01", date_fin: "2027-02-28", annee_scolaire: annee }
        ];
      } else {
        listeP = [
          { type_periode: "trimestre", code: "T1", libelle: "Trimestre 1", ordre: 1, date_debut: "2026-09-15", date_fin: "2026-12-18", annee_scolaire: annee },
          { type_periode: "trimestre", code: "T2", libelle: "Trimestre 2", ordre: 2, date_debut: "2027-01-04", date_fin: "2027-03-26", annee_scolaire: annee },
          { type_periode: "trimestre", code: "T3", libelle: "Trimestre 3", ordre: 3, date_debut: "2027-04-05", date_fin: "2027-06-25", annee_scolaire: annee }
        ];
      }
      for (const p of listeP) {
        await ajouterEntiteExt("periodes_evaluation", ecoleId, p);
        ajouts.periodes++;
      }
    }

    // 4. Pondérations d'évaluations configurables
    if (evalsExist.length === 0) {
      const evalsBase = typeof TYPES_EVALUATIONS_ETENDUS !== "undefined" ? TYPES_EVALUATIONS_ETENDUS : [
        { id: "INTERROGATION", label: "Interrogation", ponderation: 1, bareme: 20 },
        { id: "DEVOIR_SURVEILLE", label: "Devoir surveillé", ponderation: 1, bareme: 20 },
        { id: "COMPOSITION", label: "Composition", ponderation: 2, bareme: 20 },
        { id: "TP", label: "Travaux pratiques (TP)", ponderation: 1, bareme: 20 }
      ];
      for (const ev of evalsBase) {
        await ajouterEntiteExt("evaluations_config", ecoleId, {
          type_note: ev.id,
          libelle: ev.label,
          ponderation: ev.ponderation,
          bareme_max: ev.bareme,
          actif: true
        });
        ajouts.evaluations++;
      }
    }

    // Conserver aussi la trace locale
    _sauverStoreLocal(ecoleId, { ..._lireStoreLocal(ecoleId), last_preset_init: new Date().toISOString() });
    void store;
    return ajouts;
  }

  // ─── MOTEUR DE CALCUL CONFIGURABLE (MOYENNES, RANGS MULTI-NIVEAUX, VALIDATION, DÉCISION) ───

  function _attribuerRangsGroupe(items, cleScore, cleRangOut) {
    const tries = [...items].sort((a, b) => Number(b[cleScore] || 0) - Number(a[cleScore] || 0));
    const nbParRang = {};
    let rangCourant = 1;
    for (let i = 0; i < tries.length; i++) {
      const score = Number(tries[i][cleScore] || 0);
      if (i > 0 && Math.abs(score - Number(tries[i - 1][cleScore] || 0)) > 0.001) {
        rangCourant = i + 1;
      }
      tries[i]["_r_" + cleRangOut] = rangCourant;
      nbParRang[rangCourant] = (nbParRang[rangCourant] || 0) + 1;
    }
    const indexParRang = {};
    for (let i = 0; i < tries.length; i++) {
      const r = tries[i]["_r_" + cleRangOut];
      indexParRang[r] = (indexParRang[r] || 0) + 1;
      const exAequo = nbParRang[r] > 1;
      const lettre = exAequo ? String.fromCharCode(96 + indexParRang[r]) : "";
      const sexe = String(tries[i].sexe || "M").toUpperCase();
      const estFille = sexe === "F";
      const suffixe = r === 1 ? (estFille ? "ère" : "er") : "e";
      tries[i][cleRangOut] = `${r}${suffixe}${lettre ? " " + lettre : ""}`;
      tries[i][cleRangOut + "_num"] = r;
      tries[i][cleRangOut + "_ex"] = exAequo;
      delete tries[i]["_r_" + cleRangOut];
    }
  }

  function calculerResultatsEtendus({
    eleves = [],
    notes = [],
    matieres = [],
    modules = [],
    classes = [],
    series = [],
    regles = {}
  }) {
    const baseSur = Number(regles.base_moyenne || 20);
    const seuilAdmission = Number(regles.seuil_admission ?? 10);
    const seuilRedoublement = Number(regles.seuil_redoublement ?? 7.5);
    const exigerTousModulesObligatoires = regles.exiger_modules_obligatoires !== false;
    const estFormation = Boolean(regles.est_formation);

    const mapClasses = new Map((classes || []).map(c => [String(c.id), c]));
    const mapSeries = new Map((series || []).map(s => [String(s.id), s]));
    const mapModules = new Map((modules || []).map(m => [String(m.id), m]));
    const mapMatieres = new Map((matieres || []).map(m => [String(m.id), m]));

    const resultats = (eleves || []).map(el => {
      const notesEl = (notes || []).filter(n => String(n.eleve_id) === String(el.id));
      const groupes = new Map();

      notesEl.forEach(n => {
        const cle = n.module_id
          ? `MOD::${n.module_id}`
          : n.matiere_id
            ? `MAT::${n.matiere_id}`
            : `NOM::${String(n.matiere_nom || "").toUpperCase().trim()}`;
        if (!groupes.has(cle)) {
          const mod = n.module_id ? mapModules.get(String(n.module_id)) : null;
          const mat = n.matiere_id ? mapMatieres.get(String(n.matiere_id)) : null;
          groupes.set(cle, {
            cle,
            nom: mod?.nom || mat?.nom || n.matiere_nom || "Matière",
            estModule: Boolean(n.module_id),
            obligatoire: mod ? mod.obligatoire !== false : (mat ? mat.obligatoire !== false : true),
            coefficient: Number(n.coefficient || mod?.coefficient || mat?.coefficient_defaut || 1),
            seuilValidation: Number(mod?.seuil_validation ?? seuilAdmission),
            volumeHoraire: Number(mod?.volume_horaire || mat?.volume_horaire || 0),
            notes: []
          });
        }
        groupes.get(cle).notes.push(n);
      });

      let sommePonderee = 0;
      let sommeCoefs = 0;
      let modulesValides = 0;
      let modulesObligatoiresEchoues = 0;
      const detailsMatieres = [];

      groupes.forEach(g => {
        let num = 0;
        let den = 0;
        g.notes.forEach(n => {
          const bareme = Math.max(1, Number(n.bareme_max || 20));
          const pond = Math.max(0.1, Number(n.ponderation || 1));
          const noteNormalisee = (Number(n.valeur || 0) / bareme) * baseSur;
          num += noteNormalisee * pond;
          den += pond;
        });
        const moy = den > 0 ? num / den : 0;
        const valide = moy >= g.seuilValidation;
        if (g.estModule) {
          if (valide) modulesValides++;
          else if (g.obligatoire) modulesObligatoiresEchoues++;
        }
        sommePonderee += moy * g.coefficient;
        sommeCoefs += g.coefficient;
        detailsMatieres.push({
          cle: g.cle,
          nom: g.nom,
          estModule: g.estModule,
          obligatoire: g.obligatoire,
          coefficient: g.coefficient,
          volumeHoraire: g.volumeHoraire,
          moyenne: Number(moy.toFixed(2)),
          pointsPonderes: Number((moy * g.coefficient).toFixed(2)),
          valide,
          statut: valide ? "Validé" : "Non validé",
          nbNotes: g.notes.length
        });
      });

      const moyenneGenerale = sommeCoefs > 0 ? Number((sommePonderee / sommeCoefs).toFixed(2)) : 0;
      const cls = mapClasses.get(String(el.classe_id)) || {};
      const serieId = el.serie_id || cls.serie_id || "";
      const niveauId = el.niveau_id || cls.niveau_id || cls.niveau_base || "";
      const serieNom = mapSeries.get(String(serieId))?.code || mapSeries.get(String(serieId))?.nom || "";

      let decision = "Ajourné(e)";
      let decisionCode = "ajourne";
      if (detailsMatieres.length === 0) {
        decision = "En attente";
        decisionCode = "attente";
      } else if (
        moyenneGenerale >= seuilAdmission &&
        (!exigerTousModulesObligatoires || modulesObligatoiresEchoues === 0)
      ) {
        decision = estFormation ? "Certifié(e)" : "Admis(e)";
        decisionCode = estFormation ? "certifie" : "admis";
      } else if (!estFormation && moyenneGenerale >= seuilRedoublement) {
        decision = "Redouble";
        decisionCode = "redouble";
      }

      return {
        eleve_id: el.id,
        nom: el.nom || el.nom_complet || "",
        prenom: el.prenom || "",
        matricule: el.matricule || "",
        sexe: el.sexe || el.genre || "M",
        classe_id: el.classe_id || "",
        classe_nom: cls.nom || el.classe_nom || "",
        serie_id: serieId,
        serie_nom: serieNom,
        niveau_id: niveauId,
        totalPointsPonderes: Number(sommePonderee.toFixed(2)),
        totalCoefficients: Number(sommeCoefs.toFixed(2)),
        moyenneGenerale,
        modulesValides,
        modulesObligatoiresEchoues,
        detailsMatieres,
        decision,
        decisionCode
      };
    });

    // 1. Classement général
    _attribuerRangsGroupe(resultats, "moyenneGenerale", "rangGeneral");

    // 2. Rang dans la classe
    const parClasse = new Map();
    resultats.forEach(r => {
      const k = r.classe_id || "none";
      if (!parClasse.has(k)) parClasse.set(k, []);
      parClasse.get(k).push(r);
    });
    parClasse.forEach(groupe => _attribuerRangsGroupe(groupe, "moyenneGenerale", "rangClasse"));

    // 3. Rang dans la série
    const parSerie = new Map();
    resultats.forEach(r => {
      const k = r.serie_id || "none";
      if (!parSerie.has(k)) parSerie.set(k, []);
      parSerie.get(k).push(r);
    });
    parSerie.forEach(groupe => _attribuerRangsGroupe(groupe, "moyenneGenerale", "rangSerie"));

    // 4. Rang dans le niveau
    const parNiveau = new Map();
    resultats.forEach(r => {
      const k = r.niveau_id || "none";
      if (!parNiveau.has(k)) parNiveau.set(k, []);
      parNiveau.get(k).push(r);
    });
    parNiveau.forEach(groupe => _attribuerRangsGroupe(groupe, "moyenneGenerale", "rangNiveau"));

    const composants = resultats.filter(r => r.detailsMatieres.length > 0);
    const nbAdmis = composants.filter(r => r.decisionCode === "admis" || r.decisionCode === "certifie").length;
    const moyGlobale = composants.length > 0
      ? Number((composants.reduce((s, r) => s + r.moyenneGenerale, 0) / composants.length).toFixed(2))
      : 0;

    return {
      resultats: [...resultats].sort((a, b) => b.moyenneGenerale - a.moyenneGenerale),
      stats: {
        totalEleves: resultats.length,
        composants: composants.length,
        admis: nbAdmis,
        redoublants: composants.filter(r => r.decisionCode === "redouble").length,
        ajournes: composants.filter(r => r.decisionCode === "ajourne").length,
        tauxReussite: composants.length > 0 ? Number(((nbAdmis / composants.length) * 100).toFixed(1)) : 0,
        moyenneGeneraleGroupe: moyGlobale,
        baseSur,
        seuilAdmission
      }
    };
  }

  // ─── CALCUL FINANCIER (RESTE À PAYER) ───

  function calculerSoldeEleve(eleveId, fraisApplicables = [], paiements = []) {
    const totalDu = (fraisApplicables || []).reduce((s, f) => s + Number(f.montant_total || 0), 0);
    const paiementsEl = (paiements || []).filter(p => String(p.eleve_id) === String(eleveId));
    const totalPaye = paiementsEl.reduce((s, p) => s + Number(p.montant_paye || 0), 0);
    const resteAPayer = Math.max(0, totalDu - totalPaye);
    const statut = totalDu === 0 ? "non_defini" : resteAPayer <= 0 ? "solde" : totalPaye > 0 ? "partiel" : "impaye";
    return {
      totalDu: Number(totalDu.toFixed(2)),
      totalPaye: Number(totalPaye.toFixed(2)),
      resteAPayer: Number(resteAPayer.toFixed(2)),
      statut,
      nbPaiements: paiementsEl.length
    };
  }

  // ─── GÉNÉRATEURS PDF OFFICIELS (SAH NAVY / GOLD / FILIGRANE) ───

  function _preparerDocPdf(orientation = "portrait") {
    const jsPDFCtor = (typeof window !== "undefined" && window.jspdf && window.jspdf.jsPDF)
      ? window.jspdf.jsPDF
      : (typeof jsPDF !== "undefined" ? jsPDF : null);
    if (!jsPDFCtor) {
      throw new Error("Module PDF indisponible sur cette page.");
    }
    return new jsPDFCtor({ orientation, unit: "mm", format: "a4" });
  }

  function _dessinerEntetePdfExt(doc, ecole, titreDoc, sousTitre = "") {
    if (typeof dessinerLogoEtFiligranePdf === "function") {
      try { dessinerLogoEtFiligranePdf(doc, ecole, { orientation: doc.internal.pageSize.getWidth() > doc.internal.pageSize.getHeight() ? "landscape" : "portrait" }); } catch (_) {}
    }
    const w = doc.internal.pageSize.getWidth();
    doc.setFillColor(10, 25, 47);
    doc.rect(0, 0, w, 24, "F");
    doc.setFillColor(200, 155, 60);
    doc.rect(0, 24, w, 1.5, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    const nomEc = String(ecole?.nom || "ÉTABLISSEMENT SCOLAIRE").toUpperCase();
    doc.text(nomEc, w / 2, 10, { align: "center" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    const infosLigne = [ecole?.pays || "République Togolaise", ecole?.dre, ecole?.lieu || ecole?.adresse, ecole?.telephone].filter(Boolean).join(" · ");
    doc.text(infosLigne, w / 2, 16, { align: "center" });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(10, 25, 47);
    doc.text(titreDoc.toUpperCase(), w / 2, 33, { align: "center" });
    if (sousTitre) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);
      doc.text(sousTitre, w / 2, 38.5, { align: "center" });
    }
  }

  function genererDocumentPdfExt({ typeDocument, ecole, resultatEleve, tousResultats, stats, periodeLibelle, formation, paiement, baseSur = 20 }) {
    const orientation = ["pv_deliberation", "rapport_formation"].includes(typeDocument) ? "landscape" : "portrait";
    const doc = _preparerDocPdf(orientation);
    const w = doc.internal.pageSize.getWidth();
    const h = doc.internal.pageSize.getHeight();

    const titres = {
      bulletin_lycee_general: "BULLETIN DE NOTES — LYCÉE GÉNÉRAL",
      bulletin_lycee_technique: "BULLETIN DE NOTES — LYCÉE TECHNIQUE",
      bulletin_professionnel: "BULLETIN D'ÉVALUATION PROFESSIONNELLE",
      releve_semestriel: "RELEVÉ DE NOTES SEMESTRIEL",
      releve_modulaire: "RELEVÉ DE VALIDATION DES MODULES",
      attestation_formation: "ATTESTATION DE FORMATION",
      certificat_reussite: "CERTIFICAT DE RÉUSSITE",
      rapport_formation: "RAPPORT SYNTHÉTIQUE DE FORMATION",
      decision_passage: "DÉCISION DU CONSEIL DE CLASSE / PASSAGE",
      pv_deliberation: "PROCÈS-VERBAL DE DÉLIBÉRATION",
      recu_paiement: "REÇU DE PAIEMENT"
    };
    const titreDoc = titres[typeDocument] || "DOCUMENT OFFICIEL SAH";
    const sousTitre = periodeLibelle ? `Période / Session : ${periodeLibelle}` : (formation?.nom || "");

    _dessinerEntetePdfExt(doc, ecole, titreDoc, sousTitre);

    if (typeDocument === "attestation_formation" || typeDocument === "certificat_reussite") {
      doc.setDrawColor(200, 155, 60);
      doc.setLineWidth(1.2);
      doc.rect(12, 44, w - 24, h - 70);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(11);
      doc.setTextColor(30, 41, 59);
      const nomComplet = `${resultatEleve?.nom || ""} ${resultatEleve?.prenom || ""}`.trim();
      doc.text("Le Directeur / Responsable de l'établissement soussigné certifie que :", w / 2, 72, { align: "center" });
      doc.setFont("helvetica", "bold");
      doc.setFontSize(16);
      doc.setTextColor(10, 25, 47);
      doc.text(nomComplet.toUpperCase() || "APPRENANT", w / 2, 86, { align: "center" });
      doc.setFont("helvetica", "normal");
      doc.setFontSize(11);
      const descForm = formation?.nom || resultatEleve?.serie_nom || resultatEleve?.classe_nom || "Formation qualifiante";
      doc.text(`Matricule : ${resultatEleve?.matricule || "—"}`, w / 2, 96, { align: "center" });
      doc.text(`A suivi et validé le parcours : ${descForm}`, w / 2, 110, { align: "center" });
      if (formation?.volume_horaire_total) {
        doc.text(`Volume horaire accompli : ${formation.volume_horaire_total} heures`, w / 2, 120, { align: "center" });
      }
      if (resultatEleve) {
        doc.setFont("helvetica", "bold");
        doc.text(`Moyenne obtenue : ${resultatEleve.moyenneGenerale.toFixed(2)} / ${baseSur} — Décision : ${resultatEleve.decision}`, w / 2, 134, { align: "center" });
      }
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.text(`Fait à ${ecole?.lieu || "Lomé"}, le ${new Date().toLocaleDateString("fr-FR")}`, w - 24, 175, { align: "right" });
      doc.setFont("helvetica", "bold");
      doc.text("Le Directeur / Chef d'Établissement", w - 24, 185, { align: "right" });
    } else if (typeDocument === "recu_paiement" && paiement) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(11);
      doc.setTextColor(30, 41, 59);
      const rows = [
        ["Référence reçu", paiement.reference_recu || "—"],
        ["Date de paiement", paiement.date_paiement || new Date().toLocaleDateString("fr-FR")],
        ["Élève / Stagiaire", paiement.eleve_nom || "—"],
        ["Motif / Libellé", paiement.libelle || "Paiement frais"],
        ["Mode de paiement", String(paiement.moyen_paiement || "especes").toUpperCase()],
        ["Montant versé", `${Number(paiement.montant_paye || 0).toLocaleString("fr-FR")} F CFA`],
        ["Reste à payer", `${Number(paiement.reste_a_payer || 0).toLocaleString("fr-FR")} F CFA`],
        ["Encaissé par", paiement.encaisse_par || "Administration"]
      ];
      doc.autoTable({
        startY: 48,
        body: rows,
        theme: "grid",
        styles: { fontSize: 10.5, cellPadding: 4.5 },
        columnStyles: { 0: { fontStyle: "bold", fillColor: [248, 250, 252], cellWidth: 65 } }
      });
    } else if (resultatEleve && ["bulletin_lycee_general", "bulletin_lycee_technique", "bulletin_professionnel", "releve_semestriel", "releve_modulaire"].includes(typeDocument)) {
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      const nomComplet = `${resultatEleve.nom || ""} ${resultatEleve.prenom || ""}`.trim();
      doc.setFont("helvetica", "bold");
      doc.text(`Apprenant : ${nomComplet}`, 14, 48);
      doc.setFont("helvetica", "normal");
      doc.text(`Matricule : ${resultatEleve.matricule || "—"}   |   Classe : ${resultatEleve.classe_nom || "—"}   |   Série/Filière : ${resultatEleve.serie_nom || formation?.nom || "—"}`, 14, 54);

      const body = (resultatEleve.detailsMatieres || []).map(d => [
        d.nom,
        d.obligatoire ? "Oblig." : "Facult.",
        d.volumeHoraire ? `${d.volumeHoraire}h` : "—",
        d.coefficient,
        `${d.moyenne.toFixed(2)} / ${baseSur}`,
        d.pointsPonderes.toFixed(2),
        d.statut
      ]);
      doc.autoTable({
        startY: 60,
        head: [["Matière / Module", "Type", "Vol. H", "Coef.", "Moyenne", "Pts Pond.", "Validation"]],
        body,
        theme: "grid",
        headStyles: { fillColor: [10, 25, 47], textColor: 255, fontSize: 8.5 },
        styles: { fontSize: 8.5, cellPadding: 2.8 }
      });
      const yFin = (doc.lastAutoTable?.finalY || 120) + 10;
      doc.setFillColor(248, 250, 252);
      doc.rect(14, yFin, w - 28, 24, "F");
      doc.setDrawColor(200, 155, 60);
      doc.rect(14, yFin, w - 28, 24);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(10, 25, 47);
      doc.text(`Moyenne générale : ${resultatEleve.moyenneGenerale.toFixed(2)} / ${baseSur}`, 18, yFin + 8);
      doc.text(`Total points pondérés : ${resultatEleve.totalPointsPonderes.toFixed(2)} (Coefs : ${resultatEleve.totalCoefficients})`, 18, yFin + 15);
      doc.text(`Rang classe : ${resultatEleve.rangClasse} | Série : ${resultatEleve.rangSerie} | Niveau : ${resultatEleve.rangNiveau} | Général : ${resultatEleve.rangGeneral}`, 18, yFin + 21);
      doc.setTextColor(resultatEleve.decisionCode === "admis" || resultatEleve.decisionCode === "certifie" ? 22 : 185, resultatEleve.decisionCode === "admis" || resultatEleve.decisionCode === "certifie" ? 101 : 28, 40);
      doc.text(`Décision : ${resultatEleve.decision}`, w - 18, yFin + 8, { align: "right" });
    } else {
      // PV de délibération / Rapport de formation / Décision de passage
      const rows = (tousResultats || []).map(r => [
        r.rangGeneral || "—",
        `${r.nom} ${r.prenom || ""}`.trim(),
        r.classe_nom || "—",
        r.serie_nom || "—",
        `${r.moyenneGenerale.toFixed(2)} / ${baseSur}`,
        r.rangClasse || "—",
        r.rangSerie || "—",
        r.rangNiveau || "—",
        r.decision || "—"
      ]);
      doc.autoTable({
        startY: 46,
        head: [["Rang Gén.", "Apprenant", "Classe", "Série", "Moyenne", "Rg Classe", "Rg Série", "Rg Niveau", "Décision"]],
        body: rows,
        theme: "grid",
        headStyles: { fillColor: [10, 25, 47], textColor: 255, fontSize: 8 },
        styles: { fontSize: 8, cellPadding: 2.2 }
      });
      if (stats) {
        const yS = (doc.lastAutoTable?.finalY || 120) + 8;
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9.5);
        doc.setTextColor(10, 25, 47);
        doc.text(
          `Effectif : ${stats.totalEleves} | Composants : ${stats.composants} | Admis/Certifiés : ${stats.admis} | Redoublants : ${stats.redoublants} | Ajournés : ${stats.ajournes} | Taux de réussite : ${stats.tauxReussite}% | Moyenne : ${stats.moyenneGeneraleGroupe}/${baseSur}`,
          14,
          Math.min(h - 16, yS)
        );
      }
    }

    // Pied de page
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`SAH Gestion Scolaire — Généré le ${new Date().toLocaleDateString("fr-FR")}`, w / 2, h - 8, { align: "center" });

    const nomFichier = `${typeDocument}_${new Date().toISOString().slice(0, 10)}.pdf`;
    if (typeof sauvegarderDocumentPdf === "function") {
      sauvegarderDocumentPdf(doc, nomFichier);
    } else {
      doc.save(nomFichier);
    }
    return nomFichier;
  }

  // Export global (navigateur & Node.js pour les tests)
  const api = {
    TABLES_EXTENSION,
    listerEntiteExt,
    ajouterEntiteExt,
    modifierEntiteExt,
    supprimerEntiteExt,
    verifierCycleSupprimable,
    listerNotesEtendues,
    enregistrerNoteEtendue,
    verifierDroitSaisieEnseignant,
    initialiserPresetsEcole,
    calculerResultatsEtendus,
    calculerSoldeEleve,
    genererDocumentPdfExt
  };

  if (typeof window !== "undefined") {
    Object.assign(window, api);
    window.SAH_EXTENSION = api;
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
