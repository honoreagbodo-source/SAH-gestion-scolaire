// ============================================================
//  ACCÈS AUX DONNÉES (Supabase)
// ============================================================

// ─── ÉCOLES ───
async function listerEcoles() {
  let ecolesSupabase = [];
  try {
    let { data, error } = await supabaseClient.from("ecoles").select("*").order("nom");
    if (error) {
      const resFallback = await supabaseClient.from("ecoles").select("*");
      if (!resFallback.error && Array.isArray(resFallback.data)) {
        data = resFallback.data;
        error = null;
      }
    }
    if (!error && Array.isArray(data) && data.length > 0) {
      ecolesSupabase = data;
    }
  } catch (e) {
    console.warn("Notice chargement ecoles Supabase:", e);
  }

  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  const ecolesLocales = (store && Array.isArray(store.ecoles)) ? store.ecoles : [];

  // Filtrer STRICTEMENT toute école de démonstration (pas de compte ou école démo)
  const estEcoleValide = (e) => {
    if (!e || typeof e !== "object") return false;
    const n = (e.nom || "").toUpperCase().trim();
    if (n.includes("RÉFÉRENCE") || n.includes("REFERENCE") || n.includes("SUPPRIMER") || n.startsWith("DEMO")) {
      return false;
    }
    if (e.id === "00000000-0000-0000-0000-000000000001" || e.id === "ecole-la-reference-lome") {
      return false;
    }
    return true;
  };

  const mapEcoles = new Map();
  const normaliser = (e) => {
    if (!estEcoleValide(e)) return null;
    const eNorm = typeof normaliserEcole === "function" ? normaliserEcole(e, e.id) : { ...e };
    const nomNet = typeof extraireNomEcole === "function" ? extraireNomEcole(eNorm, "") : (eNorm.nom || "");
    if (nomNet && nomNet !== "undefined" && !nomNet.toLowerCase().startsWith("undefined")) {
      eNorm.nom = nomNet;
    } else {
      eNorm.nom = eNorm.lieu ? `ÉTABLISSEMENT (${eNorm.lieu.toUpperCase()})` : "ÉTABLISSEMENT SCOLAIRE";
    }
    if (!eNorm.logo_url && eNorm.devise && eNorm.devise.includes("[SAH_CONFIG]")) {
      try {
        const cfg = JSON.parse(eNorm.devise.split("[SAH_CONFIG]")[1] || "{}");
        if (cfg && cfg.logo_url) eNorm.logo_url = cfg.logo_url;
      } catch (_) {}
    }
    return eNorm;
  };

  ecolesSupabase.forEach(e => {
    if (estEcoleValide(e)) {
      const eNorm = normaliser(e);
      if (eNorm && eNorm.id) mapEcoles.set(eNorm.id, eNorm);
    }
  });

  ecolesLocales.forEach(e => {
    if (estEcoleValide(e)) {
      const eNorm = normaliser(e);
      if (eNorm && eNorm.id && !mapEcoles.has(eNorm.id)) {
        mapEcoles.set(eNorm.id, eNorm);
      }
    }
  });

  const listeFinale = Array.from(mapEcoles.values());
  listeFinale.forEach(e => {
    if (typeof enrichirEcoleAvecLogo === "function") enrichirEcoleAvecLogo(e, e.id);
  });

  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem("SAH_ECOLES_CACHE", JSON.stringify(listeFinale));
      listeFinale.forEach(e => {
        if (e && e.id) {
          localStorage.setItem("SAH_ECOLE_" + e.id, JSON.stringify(e));
          if (typeof getAbonnementEcole === "function") {
            const aboReel = getAbonnementEcole(e);
            localStorage.setItem("SAH_ABONNEMENT_" + e.id, JSON.stringify(aboReel));
          }
        }
      });
      // Nettoyage préventif des clés de cache démo
      localStorage.removeItem("SAH_ECOLE_00000000-0000-0000-0000-000000000001");
      localStorage.removeItem("SAH_ECOLE_ecole-la-reference-lome");
      localStorage.removeItem("SAH_ECOLE_c3cdeacb-4c31-443e-9228-07c52b3aa9fc");
    }
    if (typeof window !== "undefined") {
      window.SAH_ECOLES_CACHE = listeFinale;
    }
  } catch (_) {}

  return listeFinale;
}

async function creerEcole(nom, lieu, telephone, iepp, devise, dre) {
  const nomNettoye = nom.trim().toUpperCase();
  const appelerRpcEcole = async () => {
    const { data: rpcData, error: rpcErr } = await supabaseClient.rpc("creer_nouvelle_ecole", {
      p_nom: nomNettoye,
      p_lieu: lieu || "",
      p_telephone: telephone || "",
      p_iepp: iepp || "",
      p_devise: devise || "",
      p_dre: dre || ""
    });
    if (rpcErr) {
      if (rpcErr.code === "42501" || (rpcErr.message && rpcErr.message.toLowerCase().includes("row-level security"))) {
        rpcErr.isRlsEcoles = true;
      }
      throw rpcErr;
    }
    if (rpcData) {
      return typeof rpcData === "string" ? JSON.parse(rpcData) : rpcData;
    }
    throw new Error("Impossible d'enregistrer l'établissement sur le serveur.");
  };

  let estConnecteAuth = false;
  try {
    const sessRes = await supabaseClient.auth.getSession();
    estConnecteAuth = Boolean(sessRes?.data?.session?.user?.id);
  } catch (_) {}

  // Pendant l'inscription (sans session auth active), passer directement par la RPC sécurisée
  if (!estConnecteAuth && typeof supabaseClient.rpc === "function") {
    return await appelerRpcEcole();
  }

  // Sinon, tentative d'insertion directe avec repli RPC si RLS bloque
  const { data, error } = await supabaseClient.from("ecoles")
    .insert({ nom: nomNettoye, lieu, telephone, iepp, devise, dre })
    .select().single();

  if (!error && data) return data;

  if (error && (error.code === "42501" || (error.message && error.message.toLowerCase().includes("row-level security")))) {
    return await appelerRpcEcole();
  }

  throw error;
}

async function modifierEcole(ecoleId, champs) {
  const { data, error } = await supabaseClient.from("ecoles")
    .update(champs)
    .eq("id", ecoleId)
    .select().single();

  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  if (store && Array.isArray(store.ecoles)) {
    const idx = store.ecoles.findIndex(e => e.id === ecoleId);
    if (idx !== -1) {
      store.ecoles[idx] = { ...store.ecoles[idx], ...champs };
      if (typeof saveLocalStore === "function") saveLocalStore(store);
    }
  }

  if (error && store && Array.isArray(store.ecoles)) {
    const locale = store.ecoles.find(e => e.id === ecoleId);
    if (locale) return locale;
  }
  if (error) throw error;
  return data;
}

async function getEcoleById(ecoleId) {
  if (!ecoleId) return null;
  const canonicalId = (ecoleId === "ecole-la-reference-lome") 
    ? ((typeof ECOLE_REFERENCE_UUID !== "undefined") ? ECOLE_REFERENCE_UUID : "00000000-0000-0000-0000-000000000001") 
    : ecoleId;
  let ecoleTrouvee = null;
  try {
    const { data, error } = await supabaseClient.from("ecoles").select("*").eq("id", canonicalId).single();
    if (!error && data) {
      ecoleTrouvee = data;
      // Extraire logo_url et bareme_config depuis devise [SAH_CONFIG] si absents
      if (ecoleTrouvee.devise && ecoleTrouvee.devise.includes("[SAH_CONFIG]")) {
        try {
          const cfg = JSON.parse(ecoleTrouvee.devise.split("[SAH_CONFIG]")[1] || "{}");
          if (!ecoleTrouvee.logo_url && cfg && cfg.logo_url && String(cfg.logo_url).trim().length > 20) {
            ecoleTrouvee.logo_url = cfg.logo_url;
          }
          if (!ecoleTrouvee.bareme_config && cfg && cfg.bareme_config && typeof cfg.bareme_config === "object") {
            ecoleTrouvee.bareme_config = cfg.bareme_config;
          }
        } catch (_) {}
      }
    }
  } catch (_) {}

  if (!ecoleTrouvee && canonicalId !== ecoleId) {
    try {
      const resAlt = await supabaseClient.from("ecoles").select("*").eq("id", ecoleId).single();
      if (!resAlt.error && resAlt.data) ecoleTrouvee = resAlt.data;
    } catch (_) {}
  }

  if (!ecoleTrouvee) {
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    if (store && Array.isArray(store.ecoles)) {
      const locale = store.ecoles.find(e => e.id === ecoleId);
      if (locale) ecoleTrouvee = locale;
    }
  }

  // Vérifier aussi le cache spécifique localStorage
  if (!ecoleTrouvee && typeof localStorage !== "undefined") {
    try {
      const cached = JSON.parse(localStorage.getItem("SAH_ECOLE_" + ecoleId) || "null");
      if (cached) ecoleTrouvee = cached;
    } catch (_) {}
  }

  if (ecoleTrouvee) {
    if (typeof normaliserEcole === "function") {
      ecoleTrouvee = normaliserEcole(ecoleTrouvee, ecoleId);
    } else if (typeof extraireNomEcole === "function") {
      ecoleTrouvee.nom = extraireNomEcole(ecoleTrouvee);
    }
  }

  if (ecoleTrouvee && typeof enrichirEcoleAvecLogo === "function") {
    enrichirEcoleAvecLogo(ecoleTrouvee, ecoleId);
  }
  return ecoleTrouvee;
}

async function enregistrerRenseignementsEcole(ecoleId, champs) {
  if (!ecoleId) throw new Error("Identifiant d'école manquant");

  const nouveauLogo = champs.logo_url !== undefined ? champs.logo_url : champs.logo;
  if (nouveauLogo !== undefined) {
    if (nouveauLogo && String(nouveauLogo).trim().length > 0) {
      if (typeof enregistrerLogoEcoleLocal === "function") {
        enregistrerLogoEcoleLocal(ecoleId, nouveauLogo);
      } else if (typeof localStorage !== "undefined") {
        localStorage.setItem("SAH_LOGO_ECOLE_" + ecoleId, nouveauLogo);
        localStorage.setItem("SAH_LOGO_ECOLE_ACTIVE", nouveauLogo);
      }
    } else {
      if (typeof supprimerLogoEcoleLocal === "function") {
        supprimerLogoEcoleLocal(ecoleId);
      } else if (typeof localStorage !== "undefined") {
        localStorage.removeItem("SAH_LOGO_ECOLE_" + ecoleId);
        localStorage.removeItem("SAH_LOGO_ECOLE_ACTIVE");
      }
    }
  }

  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  let ecoleLocale = null;
  if (store && Array.isArray(store.ecoles)) {
    const idx = store.ecoles.findIndex(e => e.id === ecoleId);
    if (idx !== -1) {
      store.ecoles[idx] = { ...store.ecoles[idx], ...champs };
      ecoleLocale = store.ecoles[idx];
    } else {
      ecoleLocale = { id: ecoleId, ...champs };
      store.ecoles.push(ecoleLocale);
    }
    if (typeof saveLocalStore === "function") saveLocalStore(store);
  }

  if (typeof window !== "undefined") {
    if (!window.ECOLE_ACTIVE_CONFIG || window.ECOLE_ACTIVE_CONFIG.id === ecoleId) {
      window.ECOLE_ACTIVE_CONFIG = { ...(window.ECOLE_ACTIVE_CONFIG || {}), ...champs, id: ecoleId };
    }
    if (champs.bareme_config) {
      try {
        const baremeStr = typeof champs.bareme_config === "string" ? champs.bareme_config : JSON.stringify(champs.bareme_config);
        localStorage.setItem("SAH_BAREME_CONFIG", baremeStr);
        localStorage.setItem("SAH_BAREME_CONFIG_" + ecoleId, baremeStr);
      } catch (_) {}
    }
  }

  // Préparer un payload Supabase propre (sans champs superflus)
  // Sauvegarder aussi les champs étendus et le barème dans [SAH_CONFIG] au cas où la table Supabase n'ait que les colonnes de base
  let deviseEnrichie = champs.devise;
  const aChampsEtendus = ["pays", "region", "adresse", "email", "telephones"].some(k => champs[k] !== undefined);
  const aBaremeConfig = champs.bareme_config !== undefined;
  if (aChampsEtendus || aBaremeConfig) {
    let baseDev = deviseEnrichie !== undefined
      ? deviseEnrichie
      : (ecoleLocale?.devise || (typeof window !== "undefined" && window.ECOLE_ACTIVE_CONFIG?.id === ecoleId ? window.ECOLE_ACTIVE_CONFIG.devise : "") || "");
    if (!baseDev && typeof localStorage !== "undefined") {
      try {
        const ecCacheDev = JSON.parse(localStorage.getItem("SAH_ECOLE_" + ecoleId) || "{}");
        if (ecCacheDev?.devise) baseDev = ecCacheDev.devise;
      } catch (_) {}
    }
    baseDev = baseDev || "";
    const partiePropre = (baseDev.split("[SAH_CONFIG]")[0] || "non defini").trim();
    let cfg = {};
    if (baseDev.includes("[SAH_CONFIG]")) {
      try { cfg = JSON.parse(baseDev.split("[SAH_CONFIG]")[1] || "{}"); } catch (_) {}
    }
    if (aChampsEtendus) {
      cfg.infos_ecole = {
        ...(cfg.infos_ecole || {}),
        ...(champs.pays !== undefined ? { pays: champs.pays } : {}),
        ...(champs.region !== undefined ? { region: champs.region } : {}),
        ...(champs.adresse !== undefined ? { adresse: champs.adresse } : {}),
        ...(champs.email !== undefined ? { email: champs.email } : {}),
        ...(champs.telephones !== undefined ? { telephones: champs.telephones } : {})
      };
    }
    if (aBaremeConfig) {
      let baremeObj = champs.bareme_config;
      if (typeof baremeObj === "string") {
        try { baremeObj = JSON.parse(baremeObj); } catch (_) {}
      }
      cfg.bareme_config = baremeObj;
    }
    deviseEnrichie = `${partiePropre} [SAH_CONFIG]${JSON.stringify(cfg)}`;
  }

  const champsAvecBackup = deviseEnrichie !== undefined ? { ...champs, devise: deviseEnrichie } : { ...champs };

  try {
    if (typeof localStorage !== "undefined") {
      const cacheExistant = JSON.parse(localStorage.getItem("SAH_ECOLE_" + ecoleId) || "{}");
      localStorage.setItem("SAH_ECOLE_" + ecoleId, JSON.stringify({ ...cacheExistant, ...(ecoleLocale || {}), ...champsAvecBackup, id: ecoleId }));
    }
  } catch (_) {}

  const payloadSupabase = {};
  const colonnesValides = ["nom", "lieu", "telephone", "iepp", "devise", "dre", "pays", "region", "adresse", "email", "telephones", "bareme_config", "logo_url"];
  colonnesValides.forEach(k => {
    if (champsAvecBackup[k] !== undefined) payloadSupabase[k] = champsAvecBackup[k];
  });
  if (nouveauLogo !== undefined) {
    payloadSupabase.logo_url = nouveauLogo || "";
  }

  let dataSupabase = null;
  let erreurSupabaseFinale = null;
  try {
    // 1. Mise à jour directe dans Supabase
    const { data, error } = await supabaseClient.from("ecoles")
      .update(payloadSupabase)
      .eq("id", ecoleId)
      .select().single();

    if (!error && data) {
      dataSupabase = data;
    } else if (error) {
      console.warn("Notice Supabase ecoles update, fallback colonnes de base :", error.message);

      // Si certaines colonnes n'existent pas dans Supabase, sauvegarder dans devise [SAH_CONFIG]
      let deviseAvecLogo = champsAvecBackup.devise || "";
      if (!deviseAvecLogo && ecoleLocale && ecoleLocale.devise) {
        deviseAvecLogo = ecoleLocale.devise;
      }
      if (nouveauLogo && String(nouveauLogo).trim().length > 20) {
        const partieDevisePropre = (deviseAvecLogo.split("[SAH_CONFIG]")[0] || "Discipline - Travail - Succès").trim();
        let cfgExistant = {};
        if (deviseAvecLogo.includes("[SAH_CONFIG]")) {
          try { cfgExistant = JSON.parse(deviseAvecLogo.split("[SAH_CONFIG]")[1] || "{}"); } catch (_) {}
        }
        cfgExistant.logo_url = nouveauLogo;
        deviseAvecLogo = `${partieDevisePropre} [SAH_CONFIG]${JSON.stringify(cfgExistant)}`;
      }

      const champsBase = {};
      ["nom", "lieu", "telephone", "iepp", "dre"].forEach(k => {
        if (champsAvecBackup[k] !== undefined) champsBase[k] = champsAvecBackup[k];
      });
      if (deviseAvecLogo) champsBase.devise = deviseAvecLogo;

      if (Object.keys(champsBase).length > 0) {
        const { data: dBase, error: errBase } = await supabaseClient.from("ecoles").update(champsBase).eq("id", ecoleId).select().single();
        if (dBase) dataSupabase = dBase;
        else if (errBase) erreurSupabaseFinale = errBase;
      } else {
        erreurSupabaseFinale = error;
      }
    }
  } catch (e) {
    console.warn("Notice enregistrement école Supabase:", e);
    erreurSupabaseFinale = e;
  }

  const estConnecteServeur = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  if (estConnecteServeur && !dataSupabase && erreurSupabaseFinale) {
    throw erreurSupabaseFinale;
  }

  const retourRaw = dataSupabase ? { ...champsAvecBackup, ...dataSupabase } : (ecoleLocale || { id: ecoleId, ...champsAvecBackup });
  const retour = typeof normaliserEcole === "function" ? normaliserEcole(retourRaw, ecoleId) : retourRaw;
  if (typeof enrichirEcoleAvecLogo === "function") {
    enrichirEcoleAvecLogo(retour, ecoleId);
  }
  return retour;
}

// ─── CLASSES ───
async function listerClasses(ecoleId) {
  let classesSupabase = [];
  try {
    let req = supabaseClient.from("classes").select("*");
    if (ecoleId) req = req.eq("ecole_id", ecoleId);
    const { data, error } = await req.order("nom");
    if (!error && Array.isArray(data)) classesSupabase = data;
  } catch (e) {
    console.warn("Erreur chargement classes Supabase:", e);
  }

  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  let classesLocales = (store && Array.isArray(store.classes)) ? store.classes : [];
  if (ecoleId) {
    classesLocales = classesLocales.filter(c => c.ecole_id === ecoleId);
  }

  const mapClasses = new Map();
  classesSupabase.forEach(c => { if (c && c.id) mapClasses.set(c.id, c); });
  classesLocales.forEach(c => { if (c && c.id && !mapClasses.has(c.id)) mapClasses.set(c.id, c); });

  const liste = Array.from(mapClasses.values());

  // Récupération des enseignants pour hydrater avec certitude le nom du titulaire sur chaque classe
  try {
    let profils = [];
    if (store && Array.isArray(store.profiles)) {
      profils = store.profiles;
    }
    // Tenter aussi depuis Supabase si possible
    try {
      let qProf = supabaseClient.from("profiles").select("id, nom_complet, titre, role, classe_id, ecole_id").eq("role", "enseignant");
      if (ecoleId) qProf = qProf.eq("ecole_id", ecoleId);
      const { data: profsDb } = await qProf;
      if (Array.isArray(profsDb) && profsDb.length > 0) {
        profsDb.forEach(pdb => {
          if (!profils.some(p => p.id === pdb.id)) profils.push(pdb);
        });
      }
    } catch (_) {}

    liste.forEach(cl => {
      const p = profils.find(pr => pr.classe_id === cl.id && pr.role === "enseignant" && (!ecoleId || pr.ecole_id === ecoleId));
      if (p) {
        cl.enseignant_id = p.id;
        cl.enseignant_nom = p.nom_complet;
        cl.enseignant_titre = p.titre || "M.";
      }
    });
  } catch (eHydr) {
    console.warn("Hydratation enseignant classe:", eHydr);
  }

  return liste;
}

async function assignerEnseignantClasseDb(classeId, enseignantId, nom, titre = "M.") {
  try {
    await supabaseClient.from("classes").update({
      enseignant_id: enseignantId,
      enseignant_nom: nom,
      enseignant_titre: titre
    }).eq("id", classeId);
  } catch (e) {
    console.warn("Mise à jour classe enseignant:", e);
  }

  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  if (store && Array.isArray(store.classes)) {
    const cl = store.classes.find(c => c.id === classeId);
    if (cl) {
      cl.enseignant_id = enseignantId;
      cl.enseignant_nom = nom;
      cl.enseignant_titre = titre;
      if (typeof saveLocalStore === "function") saveLocalStore(store);
    }
  }
}

async function libererEnseignantClasseDb(classeId) {
  try {
    await supabaseClient.from("classes").update({
      enseignant_id: null,
      enseignant_nom: null,
      enseignant_titre: null
    }).eq("id", classeId);
  } catch (_) {}

  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  if (store && Array.isArray(store.classes)) {
    const cl = store.classes.find(c => c.id === classeId);
    if (cl) {
      cl.enseignant_id = null;
      cl.enseignant_nom = null;
      cl.enseignant_titre = null;
      if (typeof saveLocalStore === "function") saveLocalStore(store);
    }
  }
}

// Vérification stricte : Unicité d'enseignant par classe (Primaire) ; Collège autorise plusieurs enseignants/matières
async function verifierEnseignantClasseDisponible(ecoleId, classeId, exclureProfilId = null) {
  if (!classeId) return { disponible: true };

  // Identifier le niveau de la classe pour savoir s'il s'agit d'une classe de Collège
  let niveauBase = "";
  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  if (store && Array.isArray(store.classes)) {
    const clLocal = store.classes.find(c => c.id === classeId);
    if (clLocal && clLocal.niveau_base) niveauBase = clLocal.niveau_base;
  }
  if (!niveauBase) {
    try {
      const { data: clDb } = await supabaseClient.from("classes").select("id, niveau_base").eq("id", classeId).maybeSingle();
      if (clDb && clDb.niveau_base) niveauBase = clDb.niveau_base;
    } catch (_) {}
  }

  // Au Collège, plusieurs enseignants peuvent intervenir dans la même classe (avec 1 ou plusieurs matières chacun)
  if (niveauBase && typeof estCollege === "function" && estCollege(niveauBase)) {
    return { disponible: true, estCollege: true };
  }

  // 1. Vérifier dans Supabase (Primaire / Maternelle : 1 titulaire unique)
  try {
    let q = supabaseClient.from("profiles").select("id, nom_complet, titre, role, classe_id, ecole_id")
      .eq("classe_id", classeId)
      .eq("role", "enseignant");
    if (ecoleId) q = q.eq("ecole_id", ecoleId);
    if (exclureProfilId) q = q.neq("id", exclureProfilId);
    const { data, error } = await q;
    if (!error && Array.isArray(data) && data.length > 0) {
      return { disponible: false, enseignant: data[0] };
    }
  } catch (_) {}

  // 2. Vérifier dans le magasin local
  if (store && Array.isArray(store.profiles)) {
    const prof = store.profiles.find(p =>
      p.classe_id === classeId &&
      p.role === "enseignant" &&
      (!ecoleId || p.ecole_id === ecoleId) &&
      (!exclureProfilId || p.id !== exclureProfilId)
    );
    if (prof) return { disponible: false, enseignant: prof };
  }

  // 3. Vérifier également la table classes (local + Supabase) si un titulaire est déjà renseigné
  if (store && Array.isArray(store.classes)) {
    const cl = store.classes.find(c => c.id === classeId);
    if (cl && (cl.enseignant_id || cl.enseignant_nom) && (!exclureProfilId || cl.enseignant_id !== exclureProfilId)) {
      return { disponible: false, enseignant: { id: cl.enseignant_id || null, nom_complet: cl.enseignant_nom || "Titulaire", titre: cl.enseignant_titre || "M." } };
    }
  }
  try {
    const { data: clDb } = await supabaseClient.from("classes").select("id, enseignant_id, enseignant_nom, enseignant_titre").eq("id", classeId).maybeSingle();
    if (clDb && (clDb.enseignant_id || clDb.enseignant_nom) && (!exclureProfilId || clDb.enseignant_id !== exclureProfilId)) {
      return { disponible: false, enseignant: { id: clDb.enseignant_id || null, nom_complet: clDb.enseignant_nom || "Titulaire", titre: clDb.enseignant_titre || "M." } };
    }
  } catch (_) {}

  return { disponible: true };
}

// Vérification stricte : Empêcher les doublons d'identité ou de rôle restreint
async function verifierMembrePersonnelExistant(ecoleId, { identifiant, nom_complet, telephone, email, role }, exclureProfilId = null) {
  const norm = str => (str || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
  const identNorm = norm(identifiant);
  const nomNorm = norm(nom_complet);
  const telNorm = (telephone || "").replace(/[^0-9]/g, "");
  const emailNorm = (email || "").toLowerCase().trim();

  let tousProfils = [];

  // Charger profils Supabase
  try {
    let q = supabaseClient.from("profiles").select("*");
    if (ecoleId) q = q.eq("ecole_id", ecoleId);
    if (exclureProfilId) q = q.neq("id", exclureProfilId);
    const { data } = await q;
    if (Array.isArray(data)) tousProfils = data;
  } catch (_) {}

  // Combiner avec magasin local
  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  if (store && Array.isArray(store.profiles)) {
    store.profiles.forEach(p => {
      if ((!ecoleId || p.ecole_id === ecoleId) && (!exclureProfilId || p.id !== exclureProfilId)) {
        if (!tousProfils.some(tp => tp.id === p.id)) tousProfils.push(p);
      }
    });
  }

  for (const p of tousProfils) {
    const pIdent = norm(p.identifiant);
    const pNom = norm(p.nom_complet);
    const pTel = (p.telephone || "").replace(/[^0-9]/g, "");
    const pEmail = (p.email || "").toLowerCase().trim();

    // 1. Même identifiant
    if (identNorm && pIdent && identNorm === pIdent) {
      return { existe: true, raison: "identifiant", message: `L'identifiant "${identifiant}" est déjà utilisé par ${p.nom_complet}.`, profil: p };
    }
    // 2. Même nom exact dans la même école
    if (nomNorm && pNom && nomNorm === pNom && (!ecoleId || p.ecole_id === ecoleId)) {
      return { existe: true, raison: "nom", message: `Un membre nommé "${p.nom_complet}" existe déjà dans cet établissement (Rôle : ${p.role || 'En attente'}).`, profil: p };
    }
    // 3. Même téléphone (si fourni)
    if (telNorm && telNorm.length >= 8 && pTel && pTel.length >= 8 && (telNorm === pTel || telNorm.slice(-8) === pTel.slice(-8))) {
      return { existe: true, raison: "telephone", message: `Le numéro de téléphone "${telephone}" est déjà associé au compte de ${p.nom_complet}.`, profil: p };
    }
    // 4. Même email
    if (emailNorm && pEmail && emailNorm === pEmail) {
      return { existe: true, raison: "email", message: `L'adresse e-mail "${email}" est déjà enregistrée pour ${p.nom_complet}.`, profil: p };
    }
    // 5. Rôle unique (ex: directeur dans un même établissement)
    if (role === "directeur" && p.role === "directeur" && ecoleId && p.ecole_id === ecoleId) {
      return { existe: true, raison: "role_unique", message: `Cet établissement possède déjà un Directeur en fonction (${p.nom_complet}).`, profil: p };
    }
  }

  return { existe: false };
}

async function creerClasse(ecoleId, niveauBase, suffixe, anneeScolaire) {
  const nom = suffixe ? (niveauBase + " " + suffixe) : niveauBase;
  const appelerRpcClasse = async () => {
    const { data: rpcData, error: rpcErr } = await supabaseClient.rpc("creer_nouvelle_classe", {
      p_ecole_id: ecoleId,
      p_niveau_base: niveauBase,
      p_suffixe: suffixe || "",
      p_annee_scolaire: anneeScolaire || "2026-2027"
    });
    if (rpcErr) {
      if (rpcErr.code === "42501" || (rpcErr.message && rpcErr.message.toLowerCase().includes("row-level security"))) {
        rpcErr.isRlsClasses = true;
      }
      throw rpcErr;
    }
    if (rpcData) {
      return typeof rpcData === "string" ? JSON.parse(rpcData) : rpcData;
    }
    throw new Error("Impossible d'enregistrer la classe sur le serveur.");
  };

  let estConnecteAuth = false;
  try {
    const sessRes = await supabaseClient.auth.getSession();
    estConnecteAuth = Boolean(sessRes?.data?.session?.user?.id);
  } catch (_) {}

  // Pendant l'inscription (sans session auth active), passer directement par la RPC sécurisée
  if (!estConnecteAuth && typeof supabaseClient.rpc === "function") {
    return await appelerRpcClasse();
  }

  // Sinon, tentative d'insertion directe avec repli RPC si RLS bloque
  const { data, error } = await supabaseClient.from("classes")
    .insert({ ecole_id: ecoleId, nom, niveau_base: niveauBase, annee_scolaire: anneeScolaire })
    .select().single();

  if (!error && data) return data;

  if (error && (error.code === "42501" || (error.message && error.message.toLowerCase().includes("row-level security")))) {
    return await appelerRpcClasse();
  }

  throw error;
}

async function supprimerClasse(classeId) {
  const { error } = await supabaseClient.from("classes").delete().eq("id", classeId);
  if (error) throw error;
}

// ─── PROFILS (comptes) ───
function _nettoyerListeProfils(list) {
  if (!Array.isArray(list)) return [];
  return list.map(p => (typeof nettoyerObjetProfilPublic === "function" ? nettoyerObjetProfilPublic(p) : (() => { const c = { ...p }; delete c.mot_de_passe; delete c.password; return c; })()));
}

async function listerProfilsEnAttente(ecoleId) {
  let q = supabaseClient.from("profiles").select("*, ecoles(nom), classes(nom)").or("role.is.null,role.eq.en_attente");
  if (ecoleId) q = q.or(`ecole_id.eq.${ecoleId},ecole_id.is.null`);
  const { data, error } = await q.order("created_at");
  if (error) throw error;
  return _nettoyerListeProfils(data);
}

async function listerProfilsValides(ecoleId) {
  let q = supabaseClient.from("profiles").select("*, ecoles(nom), classes(nom)").not("role", "is", null).neq("role", "en_attente");
  if (ecoleId) q = q.eq("ecole_id", ecoleId);
  const { data, error } = await q.order("nom_complet");
  if (error) throw error;
  return _nettoyerListeProfils(data);
}

async function validerProfil(profilId, role, ecoleId, classeId, matiere) {
  const { error } = await supabaseClient.from("profiles").update({
    role, ecole_id: ecoleId, classe_id: classeId || null, matiere: matiere || null
  }).eq("id", profilId);
  if (error) throw error;

  // Si on assigne un enseignant à une classe, synchroniser la table classes
  if (role === "enseignant" && classeId) {
    try {
      let nomProf = "";
      let titreProf = "M.";
      const { data: prof } = await supabaseClient.from("profiles").select("nom_complet, titre").eq("id", profilId).maybeSingle();
      if (prof) {
        nomProf = prof.nom_complet;
        titreProf = prof.titre || "M.";
      } else {
        const store = typeof getLocalStore === "function" ? getLocalStore() : null;
        const pLocal = store?.profiles?.find(p => p.id === profilId);
        if (pLocal) {
          nomProf = pLocal.nom_complet;
          titreProf = pLocal.titre || "M.";
        }
      }
      if (nomProf) {
        await assignerEnseignantClasseDb(classeId, profilId, nomProf, titreProf);
      }
    } catch (_) {}
  }

  // Si on retire la classe ou le rôle d'enseignant, libérer la classe
  if (role !== "enseignant" && classeId) {
    await libererEnseignantClasseDb(classeId);
  }
}

async function refuserProfil(profilId) {
  // Retirer les assignations pour qu'il n'apparaisse plus dans l'école
  const { error } = await supabaseClient.from("profiles")
    .update({ ecole_id: null, classe_id: null, matiere: null, role: null })
    .eq("id", profilId);
  if (error) throw error;
}

async function mettreAJourContactProfil(profilId, { telephone = null, email = null } = {}) {
  if (!profilId) throw new Error("Identifiant de profil manquant.");
  const patch = {};
  if (telephone !== null && telephone !== undefined) patch.telephone = String(telephone).trim();
  if (email !== null && email !== undefined) {
    const em = String(email).trim().toLowerCase();
    if (em) patch.email = em;
  }
  if (Object.keys(patch).length === 0) return;

  const { error } = await supabaseClient.from("profiles")
    .update(patch)
    .eq("id", profilId);
  if (error) throw error;

  try {
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    if (store && Array.isArray(store.profiles)) {
      const idx = store.profiles.findIndex(p => p.id === profilId);
      if (idx !== -1) {
        store.profiles[idx] = { ...store.profiles[idx], ...patch };
        if (typeof saveLocalStore === "function") saveLocalStore(store);
      }
    }
  } catch (_) {}
}

async function supprimerProfilDb(profilId) {
  try {
    const { error } = await supabaseClient.from("profiles").delete().eq("id", profilId);
    if (error) throw error;
  } catch (e) {
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    if (store && Array.isArray(store.profiles)) {
      store.profiles = store.profiles.filter(p => p.id !== profilId);
      if (typeof saveLocalStore === "function") saveLocalStore(store);
    }
  }
}

async function supprimerAnciensComptesDb(conserverUserId = null) {
  try {
    let req = supabaseClient.from("profiles").delete();
    if (conserverUserId) {
      req = req.neq("id", conserverUserId);
    }
    const { error } = await req;
    if (error) throw error;
  } catch (e) {
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    if (store && Array.isArray(store.profiles)) {
      store.profiles = store.profiles.filter(p => conserverUserId ? p.id === conserverUserId : false);
      if (typeof saveLocalStore === "function") saveLocalStore(store);
    }
  }
}

// ─── PURGES & NETTOYAGE DES DONNÉES ───
async function purgerNotesDb(ecoleId = null) {
  try {
    let req = supabaseClient.from("notes").delete();
    if (ecoleId) req = req.eq("ecole_id", ecoleId);
    else req = req.neq("id", "00000000-0000-0000-0000-000000000000"); // tout supprimer
    const { error } = await req;
    if (error) throw error;
  } catch (e) {
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    if (store && Array.isArray(store.notes)) {
      if (ecoleId) store.notes = store.notes.filter(n => n.ecole_id !== ecoleId);
      else store.notes = [];
      if (typeof saveLocalStore === "function") saveLocalStore(store);
    }
  }
}

async function purgerElevesDb(ecoleId = null) {
  try {
    // 1. Purger les notes d'abord
    await purgerNotesDb(ecoleId);

    // 2. Supprimer les élèves
    let req = supabaseClient.from("eleves").delete();
    if (ecoleId) req = req.eq("ecole_id", ecoleId);
    else req = req.neq("id", "00000000-0000-0000-0000-000000000000");
    const { error } = await req;
    if (error) throw error;
  } catch (e) {
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    if (store) {
      if (ecoleId) {
        if (Array.isArray(store.eleves)) store.eleves = store.eleves.filter(el => el.ecole_id !== ecoleId);
        if (Array.isArray(store.notes)) store.notes = store.notes.filter(n => n.ecole_id !== ecoleId);
      } else {
        store.eleves = [];
        store.notes = [];
      }
      if (typeof saveLocalStore === "function") saveLocalStore(store);
    }
  }
}

async function purgerClassesDb(ecoleId = null) {
  try {
    await purgerElevesDb(ecoleId);
    let req = supabaseClient.from("classes").delete();
    if (ecoleId) req = req.eq("ecole_id", ecoleId);
    else req = req.neq("id", "00000000-0000-0000-0000-000000000000");
    const { error } = await req;
    if (error) throw error;
  } catch (e) {
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    if (store && Array.isArray(store.classes)) {
      if (ecoleId) store.classes = store.classes.filter(c => c.ecole_id !== ecoleId);
      else store.classes = [];
      if (typeof saveLocalStore === "function") saveLocalStore(store);
    }
  }
}

async function reinitialiserBaseCompleteDb(conserverUserId = null) {
  // Purge globale complète
  try {
    await supabaseClient.from("notes").delete().neq("id", "00000000-0000-0000-0000-000000000000");
    await supabaseClient.from("eleves").delete().neq("id", "00000000-0000-0000-0000-000000000000");
    await supabaseClient.from("classes").delete().neq("id", "00000000-0000-0000-0000-000000000000");
    await supabaseClient.from("ecoles").delete().neq("id", "00000000-0000-0000-0000-000000000000");
    if (conserverUserId) {
      await supabaseClient.from("profiles").delete().neq("id", conserverUserId);
    }
  } catch (e) {
    console.warn("Notice purge Supabase:", e);
  }

  // Nettoyage complet du store local
  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  if (store) {
    let profilAdmin = null;
    if (conserverUserId && Array.isArray(store.profiles)) {
      profilAdmin = store.profiles.find(p => p.id === conserverUserId);
    }
    store.ecoles = [];
    store.classes = [];
    store.eleves = [];
    store.notes = [];
    store.profiles = profilAdmin ? [{ ...profilAdmin, ecole_id: null, classe_id: null }] : [];
    if (typeof saveLocalStore === "function") saveLocalStore(store);
  }
}

// ─── ÉLÈVES ───
async function listerEleves(classeId) {
  const { data, error } = await supabaseClient.from("eleves")
    .select("*").eq("classe_id", classeId).order("nom");
  if (error) throw error;
  return data;
}

async function compterElevesEcole(ecoleId) {
  if (!ecoleId) return 0;
  const { count, error } = await supabaseClient.from("eleves")
    .select("id", { count: "exact", head: true })
    .eq("ecole_id", ecoleId);
  if (error) {
    console.warn("Erreur décompte élèves:", error);
    return 0;
  }
  return count || 0;
}

async function ajouterEleveDb(ecoleId, classeId, nom, sexe, anneeScolaire, informations = {}) {
  // Contrôle strict de l'abonnement pour le démarrage de l'inscription des élèves
  if (ecoleId && typeof verifierQuotaEleves === "function") {
    try {
      const { data: ecole } = await supabaseClient.from("ecoles").select("*").eq("id", ecoleId).single();
      if (ecole) {
        const totalActuel = await compterElevesEcole(ecoleId);
        const verif = verifierQuotaEleves(ecole, totalActuel);
        if (!verif.autorise) {
          throw new Error(verif.message || "Votre compte est en mode Inscription Gratuite. Activez un abonnement pour inscrire vos élèves.");
        }
      }
    } catch (e) {
      if (e.message && (e.message.includes("abonnement") || e.message.includes("Inscription Gratuite") || e.message.includes("expiré") || e.message.includes("pause"))) {
        throw e;
      }
      console.warn("Notice vérification abonnement élèves:", e);
    }
  }

  const { data, error } = await supabaseClient.from("eleves")
    .insert({ ecole_id: ecoleId, classe_id: classeId, nom: nom.trim(), sexe, annee_scolaire: anneeScolaire, ...informations })
    .select().single();
  if (error) throw error;
  return data;
}

async function modifierEleveDb(eleveId, nom, sexe, informations = {}) {
  const { error } = await supabaseClient.from("eleves")
    .update({ nom: nom.trim(), sexe, ...informations }).eq("id", eleveId);
  if (error) throw error;
}

async function supprimerEleveDb(eleveId) {
  const { error } = await supabaseClient.from("eleves").delete().eq("id", eleveId);
  if (error) throw error;
}

// ─── NOTES ───

// Renvoie { matiere: { UNIQUE: '12', INTERROGATION: '10', DEVOIR: '14', COMPOSITION: '15' } }
async function listerNotesEleve(eleveId, periode) {
  const { data, error } = await supabaseClient.from("notes")
    .select("matiere, type_note, valeur")
    .eq("eleve_id", eleveId).eq("periode", periode);
  if (error) throw error;
  const map = {};
  (data || []).forEach(n => {
    if (!map[n.matiere]) map[n.matiere] = {};
    map[n.matiere][n.type_note] = n.valeur;
  });
  return map;
}

// Renvoie { eleve_id: { INTERROGATION: '10', DEVOIR: '14', COMPOSITION: '15' } } pour UNE matière donnée
async function listerNotesMatiereClasse(classeId, periode, matiere) {
  const { data, error } = await supabaseClient.from("notes")
    .select("eleve_id, type_note, valeur")
    .eq("classe_id", classeId).eq("periode", periode).eq("matiere", matiere);
  if (error) throw error;
  const map = {};
  (data || []).forEach(n => {
    if (!map[n.eleve_id]) map[n.eleve_id] = {};
    map[n.eleve_id][n.type_note] = n.valeur;
  });
  return map;
}

// Renvoie { eleve_id: { matiere: { UNIQUE: '12', INTERROGATION: '10', ... } } } pour toute la classe
async function listerNotesClassePeriode(classeId, periode) {
  if (!classeId || !periode) return {};
  const { data, error } = await supabaseClient.from("notes")
    .select("eleve_id, matiere, type_note, valeur")
    .eq("classe_id", classeId).eq("periode", periode);
  if (error) throw error;
  const map = {};
  (data || []).forEach(n => {
    if (n.valeur === null || n.valeur === undefined) return;
    if (!map[n.eleve_id]) map[n.eleve_id] = {};
    if (!map[n.eleve_id][n.matiere]) map[n.eleve_id][n.matiere] = {};
    map[n.eleve_id][n.matiere][n.type_note] = n.valeur;
  });
  return map;
}

async function enregistrerNoteDb(eleveId, classeId, ecoleId, anneeScolaire, periode, matiere, typeNote, valeur) {
  const strVal = (valeur === null || valeur === undefined) ? "" : String(valeur).trim().replace(",", ".");
  const valeurNum = strVal === "" ? null : parseFloat(strVal);

  if (valeurNum === null || Number.isNaN(valeurNum)) {
    const { error: delErr } = await supabaseClient.from("notes")
      .delete()
      .eq("eleve_id", eleveId)
      .eq("periode", periode)
      .eq("matiere", matiere)
      .eq("type_note", typeNote);
    if (delErr) throw delErr;
    return;
  }

  const payload = {
    eleve_id: eleveId,
    classe_id: classeId,
    ecole_id: ecoleId,
    annee_scolaire: anneeScolaire,
    periode,
    matiere,
    type_note: typeNote,
    valeur: valeurNum,
    updated_at: new Date().toISOString()
  };

  const { error } = await supabaseClient.from("notes").upsert(payload, {
    onConflict: "eleve_id,periode,matiere,type_note"
  });

  if (error) {
    // Repli si l'index unique composite n'existe pas encore dans la table Supabase
    const msgErr = (error.message || "").toLowerCase();
    if (error.code === "42P10" || msgErr.includes("on conflict") || msgErr.includes("unique")) {
      const { data: existant } = await supabaseClient.from("notes")
        .select("id")
        .eq("eleve_id", eleveId)
        .eq("periode", periode)
        .eq("matiere", matiere)
        .eq("type_note", typeNote)
        .maybeSingle();
      if (existant && existant.id) {
        const { error: errUpd } = await supabaseClient.from("notes")
          .update({ valeur: valeurNum, classe_id: classeId, ecole_id: ecoleId, annee_scolaire: anneeScolaire, updated_at: payload.updated_at })
          .eq("id", existant.id);
        if (errUpd) throw errUpd;
      } else {
        const { error: errIns } = await supabaseClient.from("notes").insert(payload);
        if (errIns) throw errIns;
      }
      return;
    }
    throw error;
  }
}

async function enregistrerNotesLotDb(records) {
  if (!Array.isArray(records) || records.length === 0) return;

  const aEnregistrer = [];
  const aSupprimer = [];
  const nowIso = new Date().toISOString();

  records.forEach(r => {
    const strVal = (r.valeur === null || r.valeur === undefined) ? "" : String(r.valeur).trim().replace(",", ".");
    const valeurNum = strVal === "" ? null : parseFloat(strVal);
    if (valeurNum === null || Number.isNaN(valeurNum)) {
      if (r.supprimerSiVide) {
        aSupprimer.push(r);
      }
    } else {
      aEnregistrer.push({
        eleve_id: r.eleve_id,
        classe_id: r.classe_id,
        ecole_id: r.ecole_id,
        annee_scolaire: r.annee_scolaire,
        periode: r.periode,
        matiere: r.matiere,
        type_note: r.type_note,
        valeur: valeurNum,
        updated_at: nowIso
      });
    }
  });

  if (aEnregistrer.length > 0) {
    const { error } = await supabaseClient.from("notes").upsert(aEnregistrer, {
      onConflict: "eleve_id,periode,matiere,type_note"
    });
    if (error) {
      for (const rec of aEnregistrer) {
        await enregistrerNoteDb(rec.eleve_id, rec.classe_id, rec.ecole_id, rec.annee_scolaire, rec.periode, rec.matiere, rec.type_note, rec.valeur);
      }
    }
  }

  for (const sup of aSupprimer) {
    await enregistrerNoteDb(sup.eleve_id, sup.classe_id, sup.ecole_id, sup.annee_scolaire, sup.periode, sup.matiere, sup.type_note, "");
  }
}

// ─── BOÎTE À SUGGESTIONS (TRANSMISSION AU SUPER ADMIN) ───
const SUGGESTIONS_LOCAL_STORAGE_KEY = "sah_suggestions_storage";

function getSuggestionsLocales() {
  try {
    const raw = localStorage.getItem(SUGGESTIONS_LOCAL_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (_) {
    return [];
  }
}

function sauvegarderSuggestionsLocales(suggestions) {
  try {
    localStorage.setItem(SUGGESTIONS_LOCAL_STORAGE_KEY, JSON.stringify(suggestions));
  } catch (_) {}
}

async function envoyerSuggestionSuperAdmin({
  auteurId = null,
  auteurNom = "Utilisateur",
  auteurRole = "Membre",
  ecoleId = null,
  ecoleNom = "Établissement",
  typeSuggestion = "Fonctionnalité",
  titre = "Nouvelle idée",
  contenu = "",
  contactEmail = ""
}) {
  const nouvSuggestion = {
    id: "sug_" + Date.now() + "_" + Math.random().toString(36).substring(2, 7),
    titre: titre.trim(),
    type_suggestion: typeSuggestion,
    contenu: contenu.trim(),
    auteur_id: auteurId,
    auteur_nom: auteurNom,
    auteur_role: auteurRole,
    ecole_id: ecoleId,
    ecole_nom: ecoleNom,
    contact_email: contactEmail,
    statut: "en_attente", // "en_attente" | "vue" | "traitee" | "retenue"
    created_at: new Date().toISOString()
  };

  // Sauvegarder dans la liste dédiée des suggestions
  const suggestions = getSuggestionsLocales();
  suggestions.unshift(nouvSuggestion);
  sauvegarderSuggestionsLocales(suggestions);

  return nouvSuggestion;
}

async function listerSuggestions(filtreEcoleId = null) {
  let list = getSuggestionsLocales();
  if (filtreEcoleId) {
    list = list.filter(s => s.ecole_id === filtreEcoleId);
  }
  return list.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
}

async function marquerSuggestionTraitee(suggestionId, statut = "traitee") {
  const suggestions = getSuggestionsLocales();
  const sug = suggestions.find(s => s.id === suggestionId);
  if (sug) {
    sug.statut = statut;
    sug.traitee_le = new Date().toISOString();
    sauvegarderSuggestionsLocales(suggestions);
  }
  return sug;
}

async function compterSuggestionsNonTraitees() {
  const suggestions = getSuggestionsLocales();
  return suggestions.filter(s => s.statut === "en_attente").length;
}

// ─── SUPER ADMIN — STATISTIQUES GLOBALES & MULTI-ÉCOLES ───
async function compterStatsGlobales() {
  try {
    const [resEcoles, resClasses, resEleves, resProfils, resNotes] = await Promise.all([
      supabaseClient.from("ecoles").select("id", { count: "exact" }),
      supabaseClient.from("classes").select("id", { count: "exact" }),
      supabaseClient.from("eleves").select("id", { count: "exact" }),
      supabaseClient.from("profiles").select("id", { count: "exact" }),
      supabaseClient.from("notes").select("id", { count: "exact" })
    ]);

    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    const valCount = (res, fallbackList) => {
      if (res && !res.error) {
        if (typeof res.count === "number") return res.count;
        if (Array.isArray(res.data)) return res.data.length;
      }
      return Array.isArray(fallbackList) ? fallbackList.length : 0;
    };

    return {
      nbEcoles: valCount(resEcoles, store?.ecoles),
      nbClasses: valCount(resClasses, store?.classes),
      nbEleves: valCount(resEleves, store?.eleves),
      nbProfils: valCount(resProfils, store?.profiles),
      nbNotes: valCount(resNotes, store?.notes)
    };
  } catch (e) {
    console.warn("Erreur comptage stats globales :", e);
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    return {
      nbEcoles: store?.ecoles?.length || 0,
      nbClasses: store?.classes?.length || 0,
      nbEleves: store?.eleves?.length || 0,
      nbProfils: store?.profiles?.length || 0,
      nbNotes: store?.notes?.length || 0
    };
  }
}

async function supprimerEcoleDb(ecoleId) {
  try {
    await purgerDonneesEcoleDb(ecoleId);
    const { error } = await supabaseClient.from("ecoles").delete().eq("id", ecoleId);
    if (error) throw error;
  } catch (e) {
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    if (store) {
      if (Array.isArray(store.ecoles)) store.ecoles = store.ecoles.filter(ec => ec.id !== ecoleId);
      if (Array.isArray(store.classes)) store.classes = store.classes.filter(cl => cl.ecole_id !== ecoleId);
      if (Array.isArray(store.eleves)) store.eleves = store.eleves.filter(el => el.ecole_id !== ecoleId);
      if (Array.isArray(store.notes)) store.notes = store.notes.filter(n => n.ecole_id !== ecoleId);
      if (Array.isArray(store.profiles)) {
        store.profiles.forEach(p => {
          if (p.ecole_id === ecoleId) {
            p.ecole_id = null;
            p.classe_id = null;
          }
        });
      }
      if (typeof saveLocalStore === "function") saveLocalStore(store);
    }
  }
}

async function purgerDonneesEcoleDb(ecoleId) {
  if (!ecoleId) return;
  try {
    await supabaseClient.from("notes").delete().eq("ecole_id", ecoleId);
    await supabaseClient.from("eleves").delete().eq("ecole_id", ecoleId);
    await supabaseClient.from("classes").delete().eq("ecole_id", ecoleId);
    await supabaseClient.from("profiles").update({ ecole_id: null, classe_id: null }).eq("ecole_id", ecoleId);
  } catch (e) {
    console.warn("Notice purge données école :", e);
  }
}

