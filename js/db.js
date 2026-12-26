// ============================================================
//  ACCÈS AUX DONNÉES (Supabase)
// ============================================================

// ─── ÉCOLES ───
async function listerEcoles() {
  let ecolesSupabase = [];
  let supabaseOk = false;
  let supabaseErreur = null;
  const estServeurActif = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();

  if (estServeurActif) {
    try {
      const pageSize = 1000;
      let from = 0;
      let continuer = true;
      let ordreActif = true;
      while (continuer) {
        let req = supabaseClient.from("ecoles").select("*");
        if (ordreActif) req = req.order("nom");
        req = req.range(from, from + pageSize - 1);
        const res = await req;
        if (res.error && ordreActif) {
          ordreActif = false;
          const resFallback = await supabaseClient.from("ecoles").select("*").range(from, from + pageSize - 1);
          if (resFallback.error) {
            supabaseErreur = resFallback.error;
            break;
          }
          const lot = Array.isArray(resFallback.data) ? resFallback.data : [];
          ecolesSupabase.push(...lot);
          supabaseOk = true;
          continuer = lot.length === pageSize;
          from += pageSize;
          continue;
        }
        if (res.error) {
          supabaseErreur = res.error;
          break;
        }
        const lot = Array.isArray(res.data) ? res.data : [];
        ecolesSupabase.push(...lot);
        supabaseOk = true;
        continuer = lot.length === pageSize;
        from += pageSize;
      }
    } catch (e) {
      supabaseErreur = e;
      console.warn("Notice chargement ecoles Supabase:", e);
    }

    // Repli sécurisé : annuaire public minimal (id, nom, lieu, type_etablissement uniquement)
    if (!ecolesSupabase.length && typeof supabaseClient.rpc === "function") {
      try {
        const resAnn = await supabaseClient.rpc("lister_ecoles_annuaire_public");
        if (!resAnn.error && Array.isArray(resAnn.data) && resAnn.data.length) {
          ecolesSupabase = resAnn.data;
          supabaseOk = true;
          supabaseErreur = null;
        }
      } catch (_) {}
    }
  }

  if (typeof window !== "undefined") {
    window.SAH_DERNIERE_ERREUR_ECOLES = (!supabaseOk && estServeurActif)
      ? (supabaseErreur?.message || "Connexion au serveur momentanément indisponible")
      : (supabaseClient?._sdkManquant ? "Bibliothèque réseau non chargée" : null);
  }

  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  const ecolesLocales = (store && Array.isArray(store.ecoles)) ? store.ecoles : [];

  // Filtrer STRICTEMENT toute école de démonstration
  const estEcoleValide = (e) => {
    if (!e || typeof e !== "object") return false;
    const n = (e.nom || "").toUpperCase().trim();
    if (n.includes("RÉFÉRENCE") || n.includes("REFERENCE") || n.includes("SUPPRIMER") || /^DEMO(\b|[\s_-])/.test(n)) {
      return false;
    }
    if (e.id === "00000000-0000-0000-0000-000000000001" || e.id === "ecole-la-reference-lome" || e.id === "c3cdeacb-4c31-443e-9228-07c52b3aa9fc") {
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
    if (eNorm.devise && eNorm.devise.includes("[SAH_CONFIG]")) {
      try {
        const cfg = JSON.parse(eNorm.devise.split("[SAH_CONFIG]")[1] || "{}");
        if (!eNorm.logo_url && cfg && cfg.logo_url) eNorm.logo_url = cfg.logo_url;
        if (!eNorm.signature_url && cfg && cfg.signature_url) eNorm.signature_url = cfg.signature_url;
      } catch (_) {}
    }
    return eNorm;
  };

  // Source autoritaire : si le serveur a répondu, NE PAS réinjecter de vieilles écoles locales obsolètes
  if (supabaseOk) {
    ecolesSupabase.forEach(e => {
      if (estEcoleValide(e)) {
        const eNorm = normaliser(e);
        if (eNorm && eNorm.id) mapEcoles.set(eNorm.id, eNorm);
      }
    });
    // Purger les anciennes écoles locales qui n'existent plus sur le serveur
    if (store && Array.isArray(store.ecoles) && store.ecoles.length > 0 && typeof saveLocalStore === "function") {
      try {
        store.ecoles = store.ecoles.filter(e => e && mapEcoles.has(e.id));
        saveLocalStore(store);
      } catch (_) {}
    }
  } else {
    ecolesLocales.forEach(e => {
      if (estEcoleValide(e)) {
        const eNorm = normaliser(e);
        if (eNorm && eNorm.id && !mapEcoles.has(eNorm.id)) {
          mapEcoles.set(eNorm.id, eNorm);
        }
      }
    });
    if (mapEcoles.size === 0 && typeof localStorage !== "undefined") {
      try {
        const cachePrec = JSON.parse(localStorage.getItem("SAH_ECOLES_CACHE") || "[]");
        if (Array.isArray(cachePrec)) {
          cachePrec.forEach(e => {
            if (estEcoleValide(e)) {
              const eNorm = normaliser(e);
              if (eNorm && eNorm.id && !mapEcoles.has(eNorm.id)) mapEcoles.set(eNorm.id, eNorm);
            }
          });
        }
      } catch (_) {}
    }
  }

  const _safeSet = (k, v) => (typeof sahSafeSetLocalStorage === "function" ? sahSafeSetLocalStorage(k, v) : (() => { try { localStorage.setItem(k, v); return true; } catch (_) { return false; } })());
  const _alegerEcoleCache = (ec) => {
    if (!ec || typeof ec !== "object") return ec;
    const c = { ...ec };
    if (c.logo_url && String(c.logo_url).startsWith("data:image/") && String(c.logo_url).length > 80000) {
      c.logo_url = "";
      c.logo = "";
    }
    if (c.signature_url && String(c.signature_url).startsWith("data:image/") && String(c.signature_url).length > 80000) {
      c.signature_url = "";
    }
    if (typeof c.devise === "string" && c.devise.includes("[SAH_CONFIG]") && c.devise.length > 50000) {
      try {
        const parts = c.devise.split("[SAH_CONFIG]");
        const cfg = JSON.parse(parts[1] || "{}");
        let mod = false;
        if (cfg && typeof cfg.logo_url === "string" && cfg.logo_url.length > 80000) {
          delete cfg.logo_url;
          mod = true;
        }
        if (cfg && typeof cfg.signature_url === "string" && cfg.signature_url.length > 80000) {
          delete cfg.signature_url;
          mod = true;
        }
        if (mod) c.devise = `${(parts[0] || "").trim()} [SAH_CONFIG]${JSON.stringify(cfg)}`;
      } catch (_) {}
    }
    return c;
  };

  const listeFinale = Array.from(mapEcoles.values());
  listeFinale.sort((a, b) => String(a.nom || "").localeCompare(String(b.nom || ""), "fr"));
  listeFinale.forEach(e => {
    if (supabaseOk) {
      if (e && e.id) {
        if (e.logo_url && String(e.logo_url).trim().length > 0) {
          const logoStr = String(e.logo_url);
          if (typeof window !== "undefined" && window.SAH_STORAGE?.saveBlob) {
            window.SAH_STORAGE.saveBlob("logo:" + e.id, logoStr).catch(() => {});
          }
          if (typeof localStorage !== "undefined") {
            if (logoStr.length <= 120000) {
              _safeSet("SAH_LOGO_ECOLE_" + e.id, logoStr);
            } else {
              try { localStorage.removeItem("SAH_LOGO_ECOLE_" + e.id); } catch (_) {}
            }
          }
        } else {
          e.logo_url = "";
          e.logo = "";
          if (typeof window !== "undefined" && window.SAH_STORAGE?.deleteBlob) {
            window.SAH_STORAGE.deleteBlob("logo:" + e.id).catch(() => {});
          }
          if (typeof localStorage !== "undefined") {
            try { localStorage.removeItem("SAH_LOGO_ECOLE_" + e.id); } catch (_) {}
          }
          if (typeof sessionStorage !== "undefined") {
            try { sessionStorage.removeItem("SAH_LOGO_ECOLE_" + e.id); } catch (_) {}
          }
        }
        if (e.signature_url && String(e.signature_url).trim().length > 0) {
          const sigStr = String(e.signature_url);
          if (typeof window !== "undefined" && window.SAH_STORAGE?.saveBlob) {
            window.SAH_STORAGE.saveBlob("signature:" + e.id, sigStr).catch(() => {});
          }
          if (typeof localStorage !== "undefined") {
            if (sigStr.length <= 120000) _safeSet("SAH_SIGNATURE_ECOLE_" + e.id, sigStr);
            else { try { localStorage.removeItem("SAH_SIGNATURE_ECOLE_" + e.id); } catch (_) {} }
          }
        } else {
          e.signature_url = "";
          if (typeof window !== "undefined" && window.SAH_STORAGE?.deleteBlob) {
            window.SAH_STORAGE.deleteBlob("signature:" + e.id).catch(() => {});
          }
          if (typeof localStorage !== "undefined") {
            try { localStorage.removeItem("SAH_SIGNATURE_ECOLE_" + e.id); } catch (_) {}
          }
          if (typeof sessionStorage !== "undefined") {
            try { sessionStorage.removeItem("SAH_SIGNATURE_ECOLE_" + e.id); } catch (_) {}
          }
        }
      }
    } else {
      if (typeof enrichirEcoleAvecLogo === "function") enrichirEcoleAvecLogo(e, e.id);
      if (typeof enrichirEcoleAvecSignature === "function") enrichirEcoleAvecSignature(e, e.id);
    }
  });

  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem("SAH_LOGO_ECOLE_ACTIVE");
      if (typeof sessionStorage !== "undefined") sessionStorage.removeItem("SAH_LOGO_ECOLE_ACTIVE");
      if (supabaseOk || listeFinale.length > 0) {
        _safeSet("SAH_ECOLES_CACHE", JSON.stringify(listeFinale.map(_alegerEcoleCache)));
      }
      if (supabaseOk) {
        const idsValides = new Set(listeFinale.map(e => String(e.id)));
        const clesNettoyage = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && (k.startsWith("SAH_ECOLE_") || k.startsWith("SAH_ABONNEMENT_")) && k !== "SAH_ECOLE_ACTIVE_ID" && k !== "SAH_ECOLE_ACTIVE_NOM") {
            const idK = k.startsWith("SAH_ECOLE_") ? k.slice("SAH_ECOLE_".length) : k.slice("SAH_ABONNEMENT_".length);
            if (!idsValides.has(idK)) clesNettoyage.push(k);
          }
        }
        clesNettoyage.forEach(k => { try { localStorage.removeItem(k); } catch (_) {} });
      }
      listeFinale.forEach(e => {
        if (e && e.id) {
          _safeSet("SAH_ECOLE_" + e.id, JSON.stringify(_alegerEcoleCache(e)));
          if (typeof getAbonnementEcole === "function") {
            const aboReel = getAbonnementEcole(e);
            _safeSet("SAH_ABONNEMENT_" + e.id, JSON.stringify(aboReel));
          }
          if (typeof window !== "undefined" && window.ECOLE_ACTIVE_CONFIG && window.ECOLE_ACTIVE_CONFIG.id === e.id) {
            window.ECOLE_ACTIVE_CONFIG = e;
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
  const nomNettoye = String(nom || "").trim().replace(/\s+/g, " ").toUpperCase();
  const lieuNettoye = String(lieu || "").trim();

  // Prévention doublon établissement (nom + lieu)
  if (typeof verifierDoublonEcole === "function") {
    let existantes = [];
    try { existantes = await listerEcoles(); } catch (_) {}
    const verifDup = verifierDoublonEcole({ nom: nomNettoye, lieu: lieuNettoye }, existantes);
    if (verifDup.estDoublon) {
      throw new Error(`⛔ ${verifDup.message}`);
    }
  }

  const execCreation = async () => {
    const appelerRpcEcole = async () => {
      const { data: rpcData, error: rpcErr } = await supabaseClient.rpc("creer_nouvelle_ecole", {
        p_nom: nomNettoye,
        p_lieu: lieuNettoye,
        p_telephone: telephone || "",
        p_iepp: iepp || "",
        p_devise: devise || "",
        p_dre: dre || ""
      });
      if (rpcErr) {
        if (rpcErr.code === "23505") {
          throw new Error(`⛔ Un établissement nommé "${nomNettoye}" (${lieuNettoye || "même localité"}) existe déjà.`);
        }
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
      .insert({ nom: nomNettoye, lieu: lieuNettoye, telephone, iepp, devise, dre })
      .select().single();

    if (!error && data) return data;

    if (error && error.code === "23505") {
      throw new Error(`⛔ Un établissement nommé "${nomNettoye}" (${lieuNettoye || "même localité"}) existe déjà.`);
    }

    if (error && (error.code === "42501" || (error.message && error.message.toLowerCase().includes("row-level security")))) {
      return await appelerRpcEcole();
    }

    throw error;
  };

  if (typeof executerAvecVerrouAntiDoubleClic === "function") {
    return await executerAvecVerrouAntiDoubleClic(`creer_ecole_${nomNettoye}_${lieuNettoye}`.toLowerCase(), execCreation);
  }
  return await execCreation();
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
  let depuisServeur = false;
  try {
    const { data, error } = await supabaseClient.from("ecoles").select("*").eq("id", canonicalId).maybeSingle();
    if (!error && data) {
      ecoleTrouvee = data;
      depuisServeur = true;
      // Extraire logo_url, signature_url et bareme_config depuis devise [SAH_CONFIG] si absents
      if (ecoleTrouvee.devise && ecoleTrouvee.devise.includes("[SAH_CONFIG]")) {
        try {
          const cfg = JSON.parse(ecoleTrouvee.devise.split("[SAH_CONFIG]")[1] || "{}");
          if (!ecoleTrouvee.logo_url && cfg && cfg.logo_url && String(cfg.logo_url).trim().length > 20) {
            ecoleTrouvee.logo_url = cfg.logo_url;
          }
          if (!ecoleTrouvee.signature_url && cfg && cfg.signature_url && String(cfg.signature_url).trim().length > 20) {
            ecoleTrouvee.signature_url = cfg.signature_url;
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
      const resAlt = await supabaseClient.from("ecoles").select("*").eq("id", ecoleId).maybeSingle();
      if (!resAlt.error && resAlt.data) {
        ecoleTrouvee = resAlt.data;
        depuisServeur = true;
      }
    } catch (_) {}
  }

  if (!ecoleTrouvee) {
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    if (store && Array.isArray(store.ecoles)) {
      const locale = store.ecoles.find(e => e.id === ecoleId);
      if (locale) ecoleTrouvee = locale;
    }
  }

  // Vérifier aussi le cache spécifique localStorage uniquement en dernier recours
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

  if (ecoleTrouvee && !depuisServeur) {
    if (typeof enrichirEcoleAvecLogo === "function") enrichirEcoleAvecLogo(ecoleTrouvee, ecoleId);
    if (typeof enrichirEcoleAvecSignature === "function") enrichirEcoleAvecSignature(ecoleTrouvee, ecoleId);
  }

  if (ecoleTrouvee && depuisServeur) {
    try {
      const _safeSet = (k, v) => (typeof sahSafeSetLocalStorage === "function" ? sahSafeSetLocalStorage(k, v) : (() => { try { localStorage.setItem(k, v); return true; } catch (_) { return false; } })());
      if (ecoleTrouvee.logo_url && String(ecoleTrouvee.logo_url).trim().length > 0) {
        const logoStr = String(ecoleTrouvee.logo_url);
        if (typeof window !== "undefined" && window.SAH_STORAGE?.saveBlob) {
          window.SAH_STORAGE.saveBlob("logo:" + ecoleId, logoStr).catch(() => {});
        }
        if (typeof localStorage !== "undefined") {
          localStorage.removeItem("SAH_LOGO_ECOLE_ACTIVE");
          if (logoStr.length <= 120000) _safeSet("SAH_LOGO_ECOLE_" + ecoleId, logoStr);
          else { try { localStorage.removeItem("SAH_LOGO_ECOLE_" + ecoleId); } catch (_) {} }
        }
      } else {
        ecoleTrouvee.logo_url = "";
        ecoleTrouvee.logo = "";
        if (typeof window !== "undefined" && window.SAH_STORAGE?.deleteBlob) {
          window.SAH_STORAGE.deleteBlob("logo:" + ecoleId).catch(() => {});
        }
        if (typeof localStorage !== "undefined") {
          localStorage.removeItem("SAH_LOGO_ECOLE_ACTIVE");
          localStorage.removeItem("SAH_LOGO_ECOLE_" + ecoleId);
        }
        if (typeof sessionStorage !== "undefined") sessionStorage.removeItem("SAH_LOGO_ECOLE_" + ecoleId);
      }
      if (ecoleTrouvee.signature_url && String(ecoleTrouvee.signature_url).trim().length > 0) {
        const sigStr = String(ecoleTrouvee.signature_url);
        if (typeof window !== "undefined" && window.SAH_STORAGE?.saveBlob) {
          window.SAH_STORAGE.saveBlob("signature:" + ecoleId, sigStr).catch(() => {});
        }
        if (typeof localStorage !== "undefined") {
          if (sigStr.length <= 120000) _safeSet("SAH_SIGNATURE_ECOLE_" + ecoleId, sigStr);
          else { try { localStorage.removeItem("SAH_SIGNATURE_ECOLE_" + ecoleId); } catch (_) {} }
        }
      } else {
        ecoleTrouvee.signature_url = "";
        if (typeof window !== "undefined" && window.SAH_STORAGE?.deleteBlob) {
          window.SAH_STORAGE.deleteBlob("signature:" + ecoleId).catch(() => {});
        }
        if (typeof localStorage !== "undefined") {
          localStorage.removeItem("SAH_SIGNATURE_ECOLE_" + ecoleId);
        }
        if (typeof sessionStorage !== "undefined") sessionStorage.removeItem("SAH_SIGNATURE_ECOLE_" + ecoleId);
      }
      if (typeof localStorage !== "undefined") {
        const ecCache = { ...ecoleTrouvee };
        if (ecCache.logo_url && String(ecCache.logo_url).startsWith("data:image/") && String(ecCache.logo_url).length > 80000) {
          ecCache.logo_url = "";
          ecCache.logo = "";
        }
        if (ecCache.signature_url && String(ecCache.signature_url).startsWith("data:image/") && String(ecCache.signature_url).length > 80000) {
          ecCache.signature_url = "";
        }
        if (typeof ecCache.devise === "string" && ecCache.devise.includes("[SAH_CONFIG]") && ecCache.devise.length > 50000) {
          try {
            const parts = ecCache.devise.split("[SAH_CONFIG]");
            const cfg = JSON.parse(parts[1] || "{}");
            let mod = false;
            if (cfg && typeof cfg.logo_url === "string" && cfg.logo_url.length > 80000) {
              delete cfg.logo_url;
              mod = true;
            }
            if (cfg && typeof cfg.signature_url === "string" && cfg.signature_url.length > 80000) {
              delete cfg.signature_url;
              mod = true;
            }
            if (mod) ecCache.devise = `${(parts[0] || "").trim()} [SAH_CONFIG]${JSON.stringify(cfg)}`;
          } catch (_) {}
        }
        _safeSet("SAH_ECOLE_" + ecoleId, JSON.stringify(ecCache));
        if (typeof getAbonnementEcole === "function") {
          _safeSet("SAH_ABONNEMENT_" + ecoleId, JSON.stringify(getAbonnementEcole(ecoleTrouvee)));
        }
        if (ecoleTrouvee.bareme_config) {
          const bStr = typeof ecoleTrouvee.bareme_config === "string" ? ecoleTrouvee.bareme_config : JSON.stringify(ecoleTrouvee.bareme_config);
          _safeSet("SAH_BAREME_CONFIG", bStr);
          _safeSet("SAH_BAREME_CONFIG_" + ecoleId, bStr);
        }
      }
      if (typeof window !== "undefined" && window.ECOLE_ACTIVE_CONFIG && window.ECOLE_ACTIVE_CONFIG.id === ecoleId) {
        window.ECOLE_ACTIVE_CONFIG = ecoleTrouvee;
      }
    } catch (_) {}
  }

  return ecoleTrouvee;
}

async function enregistrerRenseignementsEcole(ecoleId, champs) {
  if (!ecoleId) throw new Error("Identifiant d'école manquant");

  // Protection défensive : empêcher la modification du type d'établissement
  // par un utilisateur non super_admin ou lorsqu'un abonnement actif/en attente existe.
  const champsFiltres = { ...(champs || {}) };
  if (champsFiltres.type_etablissement !== undefined) {
    let roleActif = "";
    try {
      if (typeof window !== "undefined" && window.MON_PROFIL?.role) {
        roleActif = String(window.MON_PROFIL.role).toLowerCase().trim();
      } else if (typeof localStorage !== "undefined") {
        const profilCache = JSON.parse(localStorage.getItem("SAH_ACTIVE_USER_PROFILE") || "null");
        if (profilCache?.role) roleActif = String(profilCache.role).toLowerCase().trim();
      }
    } catch (_) {}

    let ecRef = null;
    try {
      const storeRef = typeof getLocalStore === "function" ? getLocalStore() : null;
      if (storeRef && Array.isArray(storeRef.ecoles)) {
        ecRef = storeRef.ecoles.find(e => e && e.id === ecoleId) || null;
      }
      if (!ecRef && typeof window !== "undefined" && window.ECOLE_ACTIVE_CONFIG?.id === ecoleId) {
        ecRef = window.ECOLE_ACTIVE_CONFIG;
      }
      if (!ecRef && typeof localStorage !== "undefined") {
        ecRef = JSON.parse(localStorage.getItem("SAH_ECOLE_" + ecoleId) || "null");
      }
    } catch (_) {}

    const typeActuel = (typeof getTypeEtablissementExplicite === "function" && ecRef)
      ? getTypeEtablissementExplicite(ecRef)
      : String(ecRef?.type_etablissement || "").toLowerCase().trim();
    const typeDemande = String(champsFiltres.type_etablissement || "").toLowerCase().trim();
    const aboRef = (typeof getAbonnementEcole === "function" && ecRef) ? getAbonnementEcole(ecRef) : null;
    const aAboBloquant = Boolean(
      aboRef && (
        (aboRef.plan && aboRef.plan !== "gratuit" && aboRef.statut === "actif") ||
        aboRef.paiement_en_attente ||
        aboRef.statut === "en_attente" ||
        aboRef.statut === "en_cours"
      )
    );

    if (roleActif && roleActif !== "super_admin") {
      console.warn("SAH Sécurité : modification de type_etablissement ignorée (réservée au Super Admin).");
      delete champsFiltres.type_etablissement;
    } else if (aAboBloquant && typeActuel && typeDemande !== typeActuel) {
      console.warn("SAH Sécurité : modification de type_etablissement bloquée (abonnement actif ou paiement en attente).");
      delete champsFiltres.type_etablissement;
    }
  }

  const nouveauLogo = champsFiltres.logo_url !== undefined ? champsFiltres.logo_url : champsFiltres.logo;
  if (nouveauLogo !== undefined) {
    if (nouveauLogo && String(nouveauLogo).trim().length > 0) {
      if (typeof enregistrerLogoEcoleLocal === "function") {
        enregistrerLogoEcoleLocal(ecoleId, nouveauLogo);
      } else if (typeof localStorage !== "undefined") {
        localStorage.setItem("SAH_LOGO_ECOLE_" + ecoleId, nouveauLogo);
        localStorage.removeItem("SAH_LOGO_ECOLE_ACTIVE");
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

  const nouvelleSignature = champsFiltres.signature_url;
  if (nouvelleSignature !== undefined) {
    if (nouvelleSignature && String(nouvelleSignature).trim().length > 0) {
      if (typeof enregistrerSignatureDirecteurLocal === "function") {
        enregistrerSignatureDirecteurLocal(ecoleId, nouvelleSignature);
      } else if (typeof localStorage !== "undefined") {
        localStorage.setItem("SAH_SIGNATURE_ECOLE_" + ecoleId, nouvelleSignature);
      }
    } else {
      if (typeof supprimerSignatureDirecteurLocal === "function") {
        supprimerSignatureDirecteurLocal(ecoleId);
      } else if (typeof localStorage !== "undefined") {
        localStorage.removeItem("SAH_SIGNATURE_ECOLE_" + ecoleId);
      }
    }
  }

  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  let ecoleLocale = null;
  if (store && Array.isArray(store.ecoles)) {
    const idx = store.ecoles.findIndex(e => e.id === ecoleId);
    if (idx !== -1) {
      store.ecoles[idx] = { ...store.ecoles[idx], ...champsFiltres };
      ecoleLocale = store.ecoles[idx];
    } else {
      ecoleLocale = { id: ecoleId, ...champsFiltres };
      store.ecoles.push(ecoleLocale);
    }
    if (typeof saveLocalStore === "function") saveLocalStore(store);
  }

  if (typeof window !== "undefined") {
    if (!window.ECOLE_ACTIVE_CONFIG || window.ECOLE_ACTIVE_CONFIG.id === ecoleId) {
      window.ECOLE_ACTIVE_CONFIG = { ...(window.ECOLE_ACTIVE_CONFIG || {}), ...champsFiltres, id: ecoleId };
    }
    if (champsFiltres.bareme_config) {
      try {
        const baremeStr = typeof champsFiltres.bareme_config === "string" ? champsFiltres.bareme_config : JSON.stringify(champsFiltres.bareme_config);
        localStorage.setItem("SAH_BAREME_CONFIG", baremeStr);
        localStorage.setItem("SAH_BAREME_CONFIG_" + ecoleId, baremeStr);
      } catch (_) {}
    }
  }

  // Préparer un payload Supabase propre (sans champs superflus)
  // Sauvegarder aussi les champs étendus, le barème et le logo dans [SAH_CONFIG] au cas où la table Supabase n'ait que les colonnes de base
  let deviseEnrichie = champsFiltres.devise;
  const aChampsEtendus = ["pays", "region", "adresse", "email", "telephones", "type_etablissement", "mode_organisation_pedagogique", "regles_calcul", "config_extension"].some(k => champsFiltres[k] !== undefined);
  const aBaremeConfig = champsFiltres.bareme_config !== undefined;
  const aChangementLogo = nouveauLogo !== undefined;
  const aChangementSignature = nouvelleSignature !== undefined;
  if (aChampsEtendus || aBaremeConfig || aChangementLogo || aChangementSignature) {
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
        ...(champsFiltres.pays !== undefined ? { pays: champsFiltres.pays } : {}),
        ...(champsFiltres.region !== undefined ? { region: champsFiltres.region } : {}),
        ...(champsFiltres.adresse !== undefined ? { adresse: champsFiltres.adresse } : {}),
        ...(champsFiltres.email !== undefined ? { email: champsFiltres.email } : {}),
        ...(champsFiltres.telephones !== undefined ? { telephones: champsFiltres.telephones } : {})
      };
      if (champsFiltres.type_etablissement !== undefined) cfg.type_etablissement = champsFiltres.type_etablissement;
      if (champsFiltres.mode_organisation_pedagogique !== undefined) cfg.mode_organisation_pedagogique = champsFiltres.mode_organisation_pedagogique;
      if (champsFiltres.regles_calcul !== undefined) cfg.regles_calcul = champsFiltres.regles_calcul;
      if (champsFiltres.config_extension !== undefined) cfg.config_extension = champsFiltres.config_extension;
    }
    if (aBaremeConfig) {
      let baremeObj = champsFiltres.bareme_config;
      if (typeof baremeObj === "string") {
        try { baremeObj = JSON.parse(baremeObj); } catch (_) {}
      }
      cfg.bareme_config = baremeObj;
    }
    if (aChangementLogo) {
      if (nouveauLogo && String(nouveauLogo).trim().length > 20) {
        cfg.logo_url = nouveauLogo;
      } else {
        delete cfg.logo_url;
      }
    }
    if (aChangementSignature) {
      if (nouvelleSignature && String(nouvelleSignature).trim().length > 20) {
        cfg.signature_url = nouvelleSignature;
      } else {
        delete cfg.signature_url;
      }
    }
    deviseEnrichie = `${partiePropre} [SAH_CONFIG]${JSON.stringify(cfg)}`;
  }

  const champsAvecBackup = deviseEnrichie !== undefined ? { ...champsFiltres, devise: deviseEnrichie } : { ...champsFiltres };

  try {
    if (typeof localStorage !== "undefined") {
      const _safeSet = (k, v) => (typeof sahSafeSetLocalStorage === "function" ? sahSafeSetLocalStorage(k, v) : (() => { try { localStorage.setItem(k, v); return true; } catch (_) { return false; } })());
      const cacheExistant = JSON.parse(localStorage.getItem("SAH_ECOLE_" + ecoleId) || "{}");
      const fusionCache = { ...cacheExistant, ...(ecoleLocale || {}), ...champsAvecBackup, id: ecoleId };
      if (fusionCache.logo_url && String(fusionCache.logo_url).startsWith("data:image/") && String(fusionCache.logo_url).length > 80000) {
        fusionCache.logo_url = "";
        fusionCache.logo = "";
      }
      if (typeof fusionCache.devise === "string" && fusionCache.devise.includes("[SAH_CONFIG]") && fusionCache.devise.length > 50000) {
        try {
          const parts = fusionCache.devise.split("[SAH_CONFIG]");
          const cfg = JSON.parse(parts[1] || "{}");
          if (cfg && typeof cfg.logo_url === "string" && cfg.logo_url.length > 80000) {
            delete cfg.logo_url;
            fusionCache.devise = `${(parts[0] || "").trim()} [SAH_CONFIG]${JSON.stringify(cfg)}`;
          }
        } catch (_) {}
      }
      _safeSet("SAH_ECOLE_" + ecoleId, JSON.stringify(fusionCache));
    }
  } catch (_) {}

  const payloadSupabase = {};
  const colonnesValides = ["nom", "lieu", "telephone", "iepp", "devise", "dre", "pays", "region", "adresse", "email", "telephones", "bareme_config", "logo_url", "signature_url", "type_etablissement", "mode_organisation_pedagogique", "regles_calcul", "config_extension"];
  colonnesValides.forEach(k => {
    if (champsAvecBackup[k] !== undefined) payloadSupabase[k] = champsAvecBackup[k];
  });
  if (nouveauLogo !== undefined) {
    payloadSupabase.logo_url = nouveauLogo || "";
  }
  if (nouvelleSignature !== undefined) {
    payloadSupabase.signature_url = nouvelleSignature || "";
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
      if (nouveauLogo !== undefined || nouvelleSignature !== undefined) {
        const partieDevisePropre = (deviseAvecLogo.split("[SAH_CONFIG]")[0] || "Discipline - Travail - Succès").trim();
        let cfgExistant = {};
        if (deviseAvecLogo.includes("[SAH_CONFIG]")) {
          try { cfgExistant = JSON.parse(deviseAvecLogo.split("[SAH_CONFIG]")[1] || "{}"); } catch (_) {}
        }
        if (nouveauLogo !== undefined) {
          if (nouveauLogo && String(nouveauLogo).trim().length > 20) {
            cfgExistant.logo_url = nouveauLogo;
          } else {
            delete cfgExistant.logo_url;
          }
        }
        if (nouvelleSignature !== undefined) {
          if (nouvelleSignature && String(nouvelleSignature).trim().length > 20) {
            cfgExistant.signature_url = nouvelleSignature;
          } else {
            delete cfgExistant.signature_url;
          }
        }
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
  let classesSupabaseOk = false;
  const estServeurActif = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();

  try {
    let req = supabaseClient.from("classes").select("*");
    if (ecoleId) req = req.eq("ecole_id", ecoleId);
    const { data, error } = await req.order("nom");
    if (!error && Array.isArray(data)) {
      classesSupabase = data;
      classesSupabaseOk = true;
    }
  } catch (e) {
    console.warn("Erreur chargement classes Supabase:", e);
  }

  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  let liste = [];

  if (classesSupabaseOk) {
    liste = classesSupabase;
    if (store && Array.isArray(store.classes) && typeof saveLocalStore === "function") {
      try {
        const autres = ecoleId ? store.classes.filter(c => c && c.ecole_id !== ecoleId) : [];
        store.classes = [...autres, ...classesSupabase];
        saveLocalStore(store);
      } catch (_) {}
    }
  } else {
    let classesLocales = (store && Array.isArray(store.classes)) ? store.classes : [];
    if (ecoleId) {
      classesLocales = classesLocales.filter(c => c.ecole_id === ecoleId);
    }
    const mapClasses = new Map();
    classesSupabase.forEach(c => { if (c && c.id) mapClasses.set(c.id, c); });
    classesLocales.forEach(c => { if (c && c.id && !mapClasses.has(c.id)) mapClasses.set(c.id, c); });
    liste = Array.from(mapClasses.values());
  }

  // Récupération des enseignants pour hydrater avec certitude le nom du titulaire sur chaque classe
  try {
    let profils = [];
    let profsDbOk = false;
    if (estServeurActif) {
      try {
        let qProf = supabaseClient.from("profiles").select("id, nom_complet, titre, role, classe_id, ecole_id").eq("role", "enseignant");
        if (ecoleId) qProf = qProf.eq("ecole_id", ecoleId);
        const { data: profsDb, error: profErr } = await qProf;
        if (!profErr && Array.isArray(profsDb)) {
          profils = profsDb;
          profsDbOk = true;
        }
      } catch (_) {}
    }
    if (!profsDbOk && store && Array.isArray(store.profiles)) {
      profils = store.profiles;
    }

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
  const estServeurActif = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  if (estServeurActif && typeof supabaseClient !== "undefined") {
    const { error } = await supabaseClient.from("classes").update({
      enseignant_id: enseignantId,
      enseignant_nom: nom,
      enseignant_titre: titre
    }).eq("id", classeId);
    if (error) throw error;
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

function _estErreurColonneAbsenteTit2(err) {
  const msg = String(err?.message || err?.details || err?.hint || "").toLowerCase();
  const code = String(err?.code || "");
  return (code === "42703" || code === "PGRST204" || msg.includes("enseignant_2_") || (msg.includes("column") && msg.includes("does not exist")));
}

async function assignerTitulairesClasseDb(classeId, titulaires = []) {
  const liste = [];
  (Array.isArray(titulaires) ? titulaires : []).forEach(t => {
    if (!t || (!t.id && !t.nom)) return;
    const idStr = t.id ? String(t.id) : null;
    const nomStr = String(t.nom || "").trim();
    const titreStr = String(t.titre || "M.").trim() || "M.";
    if (!nomStr) return;
    if (liste.some(x => (idStr && x.id === idStr) || (!idStr && x.nom.toLowerCase() === nomStr.toLowerCase()))) return;
    if (liste.length < 2) liste.push({ id: idStr, nom: nomStr, titre: titreStr });
  });

  const t1 = liste[0] || null;
  const t2 = liste[1] || null;
  const estServeurActif = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();

  const payloadComplet = {
    enseignant_id: t1 ? t1.id : null,
    enseignant_nom: t1 ? t1.nom : "",
    enseignant_titre: t1 ? t1.titre : "M.",
    enseignant_2_id: t2 ? t2.id : null,
    enseignant_2_nom: t2 ? t2.nom : "",
    enseignant_2_titre: t2 ? t2.titre : "M."
  };

  if (estServeurActif && typeof supabaseClient !== "undefined") {
    const { error } = await supabaseClient.from("classes").update(payloadComplet).eq("id", classeId);
    if (error) {
      if (_estErreurColonneAbsenteTit2(error)) {
        // Repli propre tant que sql/33 n'est pas encore exécuté : conserve les 2 noms formatés dans enseignant_nom
        const nomCombine = t1
          ? (t2 ? `${t1.nom} / ${t2.titre} ${t2.nom}`.trim() : t1.nom)
          : "";
        const { error: errFallback } = await supabaseClient.from("classes").update({
          enseignant_id: t1 ? t1.id : null,
          enseignant_nom: nomCombine,
          enseignant_titre: t1 ? t1.titre : "M."
        }).eq("id", classeId);
        if (errFallback) throw errFallback;
      } else {
        throw error;
      }
    }
  }

  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  if (store && Array.isArray(store.classes)) {
    const cl = store.classes.find(c => String(c.id) === String(classeId));
    if (cl) {
      Object.assign(cl, payloadComplet);
      if (typeof saveLocalStore === "function") saveLocalStore(store);
    }
  }
  return payloadComplet;
}

async function libererEnseignantClasseDb(classeId) {
  const estServeurActif = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  if (estServeurActif && typeof supabaseClient !== "undefined") {
    const { error } = await supabaseClient.from("classes").update({
      enseignant_id: null,
      enseignant_nom: null,
      enseignant_titre: null,
      enseignant_2_id: null,
      enseignant_2_nom: null,
      enseignant_2_titre: null
    }).eq("id", classeId);
    if (error) {
      if (_estErreurColonneAbsenteTit2(error)) {
        const { error: errFb } = await supabaseClient.from("classes").update({
          enseignant_id: null,
          enseignant_nom: null,
          enseignant_titre: null
        }).eq("id", classeId);
        if (errFb) throw errFb;
      } else {
        throw error;
      }
    }
  }

  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  if (store && Array.isArray(store.classes)) {
    const cl = store.classes.find(c => c.id === classeId);
    if (cl) {
      cl.enseignant_id = null;
      cl.enseignant_nom = null;
      cl.enseignant_titre = null;
      cl.enseignant_2_id = null;
      cl.enseignant_2_nom = null;
      cl.enseignant_2_titre = null;
      if (typeof saveLocalStore === "function") saveLocalStore(store);
    }
  }
}

// Vérification stricte : Unicité d'enseignant par classe uniquement au Primaire ;
// Collège, Lycées, Professionnel, Supérieur & Centres de formation autorisent plusieurs enseignants/intervenants
async function verifierEnseignantClasseDisponible(ecoleId, classeId, exclureProfilId = null) {
  if (!classeId) return { disponible: true };

  let niveauBase = "";
  let classeObj = null;
  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  const estServeurActif = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();

  if (estServeurActif) {
    try {
      const { data: clDb } = await supabaseClient.from("classes").select("id, nom, niveau_base, enseignant_id, enseignant_nom, enseignant_titre").eq("id", classeId).maybeSingle();
      if (clDb) {
        classeObj = clDb;
        if (clDb.niveau_base) niveauBase = clDb.niveau_base;
      }
    } catch (_) {}
  }
  if (!classeObj && store && Array.isArray(store.classes)) {
    const clLocal = store.classes.find(c => c.id === classeId);
    if (clLocal) {
      classeObj = clLocal;
      if (clLocal.niveau_base) niveauBase = clLocal.niveau_base;
    }
  }

  // Tous les cycles non-primaire autorisent plusieurs enseignants / formateurs sur une même classe
  const cycleClasse = detecterCycleClasseSah(classeObj || { niveau_base: niveauBase }, null);
  const estCycleUnique = cycleClasse === "primaire" || (cycleClasse === "autre" && niveauBase && (typeof estCollege !== "function" || !estCollege(niveauBase)) && (typeof estClasseEtendue !== "function" || !estClasseEtendue(niveauBase)));
  if (!estCycleUnique) {
    return { disponible: true, estCollege: cycleClasse === "college", cycleCode: cycleClasse };
  }

  // 1. Vérifier dans Supabase (Primaire / Maternelle : 1 titulaire actif unique)
  let verifSupabaseProfsOk = false;
  let profsActifsIds = null;
  if (estServeurActif && typeof supabaseClient !== "undefined") {
    try {
      let q = supabaseClient.from("profiles").select("id, nom_complet, titre, role, classe_id, ecole_id")
        .eq("classe_id", classeId)
        .eq("role", "enseignant");
      if (ecoleId) q = q.eq("ecole_id", ecoleId);
      if (exclureProfilId) q = q.neq("id", exclureProfilId);
      const { data, error } = await q;
      if (!error && Array.isArray(data)) {
        verifSupabaseProfsOk = true;
        if (data.length > 0) return { disponible: false, enseignant: data[0] };
      }
      if (ecoleId) {
        const { data: allProfs } = await supabaseClient.from("profiles").select("id, classe_id, role").eq("ecole_id", ecoleId).eq("role", "enseignant");
        if (Array.isArray(allProfs)) {
          profsActifsIds = new Map(allProfs.map(p => [String(p.id), p]));
        }
      }
    } catch (_) {}
  }

  // 2. Repli magasin local uniquement si Supabase hors-ligne / erreur
  if (!verifSupabaseProfsOk && store && Array.isArray(store.profiles)) {
    profsActifsIds = new Map(
      store.profiles
        .filter(p => p.role === "enseignant" && (!ecoleId || p.ecole_id === ecoleId))
        .map(p => [String(p.id), p])
    );
    const prof = store.profiles.find(p =>
      p.classe_id === classeId &&
      p.role === "enseignant" &&
      (!ecoleId || p.ecole_id === ecoleId) &&
      (!exclureProfilId || p.id !== exclureProfilId)
    );
    if (prof) return { disponible: false, enseignant: prof };
  }

  // 3. Vérifier également la table classes uniquement si le titulaire référencé existe encore sur cette classe
  const clRef = classeObj;
  if (clRef && (clRef.enseignant_id || clRef.enseignant_nom) && (!exclureProfilId || String(clRef.enseignant_id) !== String(exclureProfilId))) {
    if (profsActifsIds && clRef.enseignant_id) {
      const pRef = profsActifsIds.get(String(clRef.enseignant_id));
      if (!pRef || String(pRef.classe_id || "") !== String(classeId)) {
        // Ancien titulaire déjà permuté ou supprimé : libérer silencieusement
        libererEnseignantClasseDb(classeId).catch(() => {});
        return { disponible: true };
      }
    }
    return {
      disponible: false,
      enseignant: {
        id: clRef.enseignant_id || null,
        nom_complet: clRef.enseignant_nom || "Titulaire",
        titre: clRef.enseignant_titre || "M."
      }
    };
  }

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
  let supabaseProfilsOk = false;

  // Charger profils Supabase (colonnes publiques uniquement)
  try {
    let q = supabaseClient.from("profiles").select("id, identifiant, nom_complet, telephone, email, role, ecole_id, classe_id");
    if (ecoleId) q = q.eq("ecole_id", ecoleId);
    if (exclureProfilId) q = q.neq("id", exclureProfilId);
    const { data, error } = await q;
    if (!error && Array.isArray(data)) {
      tousProfils = data;
      supabaseProfilsOk = true;
    }
  } catch (_) {}

  // Combiner avec magasin local UNIQUEMENT si Supabase n'a pas répondu
  if (!supabaseProfilsOk) {
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    if (store && Array.isArray(store.profiles)) {
      store.profiles.forEach(p => {
        if ((!ecoleId || p.ecole_id === ecoleId) && (!exclureProfilId || p.id !== exclureProfilId)) {
          if (!tousProfils.some(tp => tp.id === p.id)) tousProfils.push(p);
        }
      });
    }
  }

  for (const p of tousProfils) {
    const pIdent = norm(p.identifiant);
    const pNom = norm(p.nom_complet);
    const pTel = (p.telephone || "").replace(/[^0-9]/g, "");
    const pEmail = (p.email || "").toLowerCase().trim();
    const memeEcole = Boolean(ecoleId && p.ecole_id && String(p.ecole_id) === String(ecoleId));

    // 1. Même identifiant (uniquement dans le même établissement si ecoleId précisé, ou global lors d'une création d'école)
    if (identNorm && pIdent && identNorm === pIdent && (!ecoleId || memeEcole)) {
      return { existe: true, raison: "identifiant", message: `L'identifiant "${identifiant}" est déjà utilisé par ${p.nom_complet}.`, profil: p };
    }
    // 2. Même nom exact STRICTEMENT dans la même école (un enseignant peut exercer dans 2 écoles indépendantes)
    if (nomNorm && pNom && nomNorm === pNom && memeEcole) {
      return { existe: true, raison: "nom", message: `Un membre nommé "${p.nom_complet}" existe déjà dans cet établissement (Rôle : ${p.role || 'En attente'}).`, profil: p };
    }
    // 3. Même téléphone STRICTEMENT dans la même école
    if (telNorm && telNorm.length >= 8 && pTel && pTel.length >= 8 && (telNorm === pTel || telNorm.slice(-8) === pTel.slice(-8)) && (!ecoleId || memeEcole)) {
      return { existe: true, raison: "telephone", message: `Le numéro de téléphone "${telephone}" est déjà associé au compte de ${p.nom_complet}.`, profil: p };
    }
    // 4. Même email (l'adresse e-mail d'authentification est unique par compte)
    if (emailNorm && pEmail && emailNorm === pEmail && (!ecoleId || memeEcole || !pEmail.endsWith("@sah-ecole.local"))) {
      return { existe: true, raison: "email", message: `L'adresse e-mail "${email}" est déjà enregistrée pour ${p.nom_complet}.`, profil: p };
    }
    // 5. Rôle unique (ex: directeur dans un même établissement)
    if (role === "directeur" && p.role === "directeur" && memeEcole) {
      return { existe: true, raison: "role_unique", message: `Cet établissement possède déjà un Directeur en fonction (${p.nom_complet}).`, profil: p };
    }
  }

  return { existe: false };
}

async function creerClasse(ecoleId, niveauBase, suffixe, anneeScolaire) {
  const nom = (suffixe ? (niveauBase + " " + suffixe) : niveauBase).trim().replace(/\s+/g, " ");
  const anneeNorm = String(anneeScolaire || "2026-2027").trim() || "2026-2027";

  // Prévention doublon classe dans le MÊME établissement et la MÊME année scolaire
  if (typeof verifierDoublonClasse === "function" && ecoleId) {
    try {
      const classesExistantes = await listerClasses(ecoleId);
      const verifCls = verifierDoublonClasse(ecoleId, nom, anneeNorm, classesExistantes);
      if (verifCls.estDoublon) {
        throw new Error(`⛔ ${verifCls.message}`);
      }
    } catch (e) {
      if (e && e.message && e.message.startsWith("⛔")) throw e;
    }
  }

  const execClasse = async () => {
    const appelerRpcClasse = async () => {
      const { data: rpcData, error: rpcErr } = await supabaseClient.rpc("creer_nouvelle_classe", {
        p_ecole_id: ecoleId,
        p_niveau_base: niveauBase,
        p_suffixe: suffixe || "",
        p_annee_scolaire: anneeNorm
      });
      if (rpcErr) {
        if (rpcErr.code === "23505") {
          throw new Error(`⛔ La classe "${nom}" existe déjà dans cet établissement pour l'année scolaire ${anneeNorm}.`);
        }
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
      .insert({ ecole_id: ecoleId, nom, niveau_base: niveauBase, annee_scolaire: anneeNorm })
      .select().single();

    if (!error && data) return data;

    if (error && error.code === "23505") {
      throw new Error(`⛔ La classe "${nom}" existe déjà dans cet établissement pour l'année scolaire ${anneeNorm}.`);
    }

    if (error && (error.code === "42501" || (error.message && error.message.toLowerCase().includes("row-level security")))) {
      return await appelerRpcClasse();
    }

    throw error;
  };

  if (typeof executerAvecVerrouAntiDoubleClic === "function") {
    return await executerAvecVerrouAntiDoubleClic(`creer_classe_${ecoleId}_${nom}_${anneeNorm}`.toLowerCase(), execClasse);
  }
  return await execClasse();
}

async function supprimerClasse(classeId) {
  const { error } = await supabaseClient.from("classes").delete().eq("id", classeId);
  if (error) throw error;
}

// ─── PROFILS (comptes) ───
const COLONNES_PROFIL_SAFE = "id, email, identifiant, nom_complet, role, demande_role, titre, telephone, ecole_id, classe_id, matiere, created_at";

function _nettoyerListeProfils(list) {
  if (!Array.isArray(list)) return [];
  return list.map(p => (typeof nettoyerObjetProfilPublic === "function" ? nettoyerObjetProfilPublic(p) : (() => { const c = { ...p }; delete c.mot_de_passe; delete c.password; return c; })()));
}

async function listerProfilsEnAttente(ecoleId, options = {}) {
  let q = supabaseClient.from("profiles").select(`${COLONNES_PROFIL_SAFE}, ecoles(nom), classes(nom)`).or("role.is.null,role.eq.en_attente");
  if (ecoleId) q = q.or(`ecole_id.eq.${ecoleId},ecole_id.is.null`);
  const limite = Number(options?.limite || 1000);
  const { data, error } = await q.order("created_at", { ascending: false }).range(0, Math.max(0, limite - 1));
  if (error) throw error;
  return _nettoyerListeProfils(data);
}

async function listerProfilsValides(ecoleId, options = {}) {
  let q = supabaseClient.from("profiles").select(`${COLONNES_PROFIL_SAFE}, ecoles(nom), classes(nom)`).not("role", "is", null).neq("role", "en_attente");
  if (ecoleId) q = q.eq("ecole_id", ecoleId);
  const limite = Number(options?.limite || 1000);
  const { data, error } = await q.order("nom_complet").range(0, Math.max(0, limite - 1));
  if (error) throw error;
  return _nettoyerListeProfils(data);
}

async function validerProfil(profilId, role, ecoleId, classeId, matiere) {
  const estServeurActif = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  let ancienneClasseId = null;
  let ecolePrec = ecoleId || null;
  let estSoloProfil = false;
  if (estServeurActif && typeof supabaseClient !== "undefined") {
    try {
      const { data: prec } = await supabaseClient.from("profiles").select("classe_id, ecole_id, est_solo").eq("id", profilId).maybeSingle();
      if (prec) {
        ancienneClasseId = prec.classe_id || null;
        if (!ecolePrec && prec.ecole_id) ecolePrec = prec.ecole_id;
        if (prec.est_solo) estSoloProfil = true;
      }
    } catch (_) {}
  }
  if (!ancienneClasseId || !estSoloProfil) {
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    const pLoc = store?.profiles?.find(p => p.id === profilId);
    if (pLoc) {
      if (!ancienneClasseId) ancienneClasseId = pLoc.classe_id || null;
      if (!ecolePrec && pLoc.ecole_id) ecolePrec = pLoc.ecole_id;
      if (pLoc.est_solo) estSoloProfil = true;
    }
  }

  // Règle métier : à partir du Collège (hors Enseignant Solo), aucune classe fixe n'est attachée au compte
  let classeIdEffectif = classeId || null;
  if (role === "enseignant" && classeIdEffectif && !estSoloProfil) {
    let clCible = null;
    if (estServeurActif && typeof supabaseClient !== "undefined") {
      try {
        const { data: clRow } = await supabaseClient.from("classes").select("id, nom, niveau_base, cycle_code").eq("id", classeIdEffectif).maybeSingle();
        if (clRow) clCible = clRow;
      } catch (_) {}
    }
    if (!clCible) {
      const store = typeof getLocalStore === "function" ? getLocalStore() : null;
      clCible = store?.classes?.find(c => String(c.id) === String(classeIdEffectif)) || null;
    }
    if (clCible) {
      const cycCl = detecterCycleClasseSah(clCible, null);
      const estSecCl = typeof estCycleSecondaireOuSupSah === "function"
        ? estCycleSecondaireOuSupSah(cycCl || clCible.niveau_base || clCible.nom)
        : !estCycleMonoTitulaireSah(cycCl);
      if (estSecCl) {
        classeIdEffectif = null;
      }
    }
  }

  if (estServeurActif && typeof supabaseClient !== "undefined") {
    const { error } = await supabaseClient.from("profiles").update({
      role, ecole_id: ecoleId, classe_id: classeIdEffectif, matiere: matiere || null
    }).eq("id", profilId);
    if (error) throw error;
  }

  // Mettre à jour le cache local du profil
  try {
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    if (store && Array.isArray(store.profiles)) {
      const idx = store.profiles.findIndex(p => p.id === profilId);
      if (idx !== -1) {
        store.profiles[idx] = { ...store.profiles[idx], role, ecole_id: ecoleId, classe_id: classeIdEffectif, matiere: matiere || null };
        if (typeof saveLocalStore === "function") saveLocalStore(store);
      }
    }
  } catch (_) {}

  // Libérer l'ancienne classe si elle était tenue par cet enseignant et qu'il a changé de classe ou de rôle
  if (ancienneClasseId && (String(ancienneClasseId) !== String(classeIdEffectif || "") || role !== "enseignant")) {
    let memeTitulaire = true;
    if (estServeurActif && typeof supabaseClient !== "undefined") {
      try {
        const { data: clAnc } = await supabaseClient.from("classes").select("id, enseignant_id").eq("id", ancienneClasseId).maybeSingle();
        memeTitulaire = !clAnc || !clAnc.enseignant_id || String(clAnc.enseignant_id) === String(profilId);
      } catch (_) {}
    } else {
      const store = typeof getLocalStore === "function" ? getLocalStore() : null;
      const clAnc = store?.classes?.find(c => c.id === ancienneClasseId);
      memeTitulaire = !clAnc || !clAnc.enseignant_id || String(clAnc.enseignant_id) === String(profilId);
    }
    if (memeTitulaire) {
      await libererEnseignantClasseDb(ancienneClasseId).catch(() => {});
    }
  }

  // Si on assigne un enseignant titulaire Primaire à une classe, synchroniser la table classes
  if (role === "enseignant" && classeIdEffectif) {
    try {
      let nomProf = "";
      let titreProf = "M.";
      if (estServeurActif && typeof supabaseClient !== "undefined") {
        const { data: prof } = await supabaseClient.from("profiles").select("nom_complet, titre").eq("id", profilId).maybeSingle();
        if (prof) {
          nomProf = prof.nom_complet;
          titreProf = prof.titre || "M.";
        }
      }
      if (!nomProf) {
        const store = typeof getLocalStore === "function" ? getLocalStore() : null;
        const pLocal = store?.profiles?.find(p => p.id === profilId);
        if (pLocal) {
          nomProf = pLocal.nom_complet;
          titreProf = pLocal.titre || "M.";
        }
      }
      if (nomProf) {
        await assignerEnseignantClasseDb(classeIdEffectif, profilId, nomProf, titreProf);
      }
    } catch (_) {}
  }

  // Si on retire la classe ou le rôle d'enseignant, libérer la classe
  if (role !== "enseignant" && classeIdEffectif) {
    await libererEnseignantClasseDb(classeIdEffectif);
  }
}

async function _nettoyerReferencesEnseignantDb(profilId, ecoleId = null) {
  if (!profilId) return;
  const estServeurActif = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();

  // 1. Libérer les classes où cet enseignant était référencé
  if (estServeurActif) {
    try {
      let qCl = supabaseClient.from("classes").update({
        enseignant_id: null,
        enseignant_nom: null,
        enseignant_titre: null
      }).eq("enseignant_id", profilId);
      if (ecoleId) qCl = qCl.eq("ecole_id", ecoleId);
      await qCl;
    } catch (_) {}

    try {
      let qCl2 = supabaseClient.from("classes").update({
        enseignant_2_id: null,
        enseignant_2_nom: null,
        enseignant_2_titre: null
      }).eq("enseignant_2_id", profilId);
      if (ecoleId) qCl2 = qCl2.eq("ecole_id", ecoleId);
      await qCl2;
    } catch (_) {}

    // 2. Retirer ses affectations flexibles sans toucher aux élèves/notes/bulletins
    try {
      let qAff = supabaseClient.from("affectations_enseignants").delete().eq("enseignant_id", profilId);
      if (ecoleId) qAff = qAff.eq("ecole_id", ecoleId);
      await qAff;
    } catch (_) {}
  }

  // 3. Nettoyer le cache local et IndexedDB des affectations
  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  if (store && Array.isArray(store.classes)) {
    let mod = false;
    store.classes.forEach(cl => {
      if (String(cl.enseignant_id || "") === String(profilId) && (!ecoleId || String(cl.ecole_id) === String(ecoleId))) {
        cl.enseignant_id = null;
        cl.enseignant_nom = null;
        cl.enseignant_titre = null;
        mod = true;
      }
      if (String(cl.enseignant_2_id || "") === String(profilId) && (!ecoleId || String(cl.ecole_id) === String(ecoleId))) {
        cl.enseignant_2_id = null;
        cl.enseignant_2_nom = null;
        cl.enseignant_2_titre = null;
        mod = true;
      }
    });
    if (mod && typeof saveLocalStore === "function") saveLocalStore(store);
  }

  const targetEc = ecoleId || (store?.profiles?.find(p => p.id === profilId)?.ecole_id) || "";
  if (targetEc) {
    try {
      const affs = await _lireAffCacheIdb(targetEc);
      const restantes = affs.filter(a => String(a.enseignant_id) !== String(profilId));
      await _sauverAffCacheIdb(targetEc, restantes);
    } catch (_) {}
  }
}

async function refuserProfil(profilId) {
  let ecoleCible = null;
  try {
    const { data: p } = await supabaseClient.from("profiles").select("ecole_id").eq("id", profilId).maybeSingle();
    if (p?.ecole_id) ecoleCible = p.ecole_id;
  } catch (_) {}

  await _nettoyerReferencesEnseignantDb(profilId, ecoleCible);

  // Retirer les assignations pour qu'il n'apparaisse plus dans l'école
  const { error } = await supabaseClient.from("profiles")
    .update({ ecole_id: null, classe_id: null, matiere: null, role: null })
    .eq("id", profilId);
  if (error) throw error;

  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  if (store && Array.isArray(store.profiles)) {
    const idx = store.profiles.findIndex(p => p.id === profilId);
    if (idx !== -1) {
      store.profiles[idx] = { ...store.profiles[idx], ecole_id: null, classe_id: null, matiere: null, role: null };
      if (typeof saveLocalStore === "function") saveLocalStore(store);
    }
  }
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

async function supprimerProfilDb(profilId, ecoleId = null) {
  if (!profilId) throw new Error("Identifiant de profil manquant.");
  const estServeurActif = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();

  let targetEcoleId = ecoleId || null;
  if (!targetEcoleId && estServeurActif) {
    try {
      const { data: pr } = await supabaseClient.from("profiles").select("ecole_id").eq("id", profilId).maybeSingle();
      if (pr?.ecole_id) targetEcoleId = pr.ecole_id;
    } catch (_) {}
  }

  let supprimeParRpc = false;
  if (estServeurActif && typeof supabaseClient.rpc === "function") {
    try {
      const { error: rpcErr } = await supabaseClient.rpc("supprimer_compte_personnel_ecole", {
        p_profil_id: profilId
      });
      if (!rpcErr) {
        supprimeParRpc = true;
      } else {
        const msg = String(rpcErr.message || "").toLowerCase();
        const code = String(rpcErr.code || "");
        const rpcAbsente = code === "42883" || code === "PGRST202" || msg.includes("supprimer_compte_personnel_ecole");
        if (!rpcAbsente) {
          throw rpcErr;
        }
      }
    } catch (eRpc) {
      const msg = String(eRpc?.message || "").toLowerCase();
      const code = String(eRpc?.code || "");
      if (!(code === "42883" || code === "PGRST202" || msg.includes("supprimer_compte_personnel_ecole"))) {
        throw eRpc;
      }
    }
  }

  if (!supprimeParRpc && estServeurActif) {
    await _nettoyerReferencesEnseignantDb(profilId, targetEcoleId);
    const { error } = await supabaseClient.from("profiles").delete().eq("id", profilId);
    if (error) throw error;
  } else {
    // Toujours nettoyer les caches locaux / IndexedDB même si la RPC serveur a déjà tout traité
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    if (!targetEcoleId && store?.profiles) {
      targetEcoleId = store.profiles.find(p => p.id === profilId)?.ecole_id || null;
    }
    if (store && Array.isArray(store.classes)) {
      let mod = false;
      store.classes.forEach(cl => {
        if (String(cl.enseignant_id || "") === String(profilId)) {
          cl.enseignant_id = null;
          cl.enseignant_nom = null;
          cl.enseignant_titre = null;
          mod = true;
        }
      });
      if (mod && typeof saveLocalStore === "function") saveLocalStore(store);
    }
    if (targetEcoleId) {
      try {
        const affs = await _lireAffCacheIdb(targetEcoleId);
        await _sauverAffCacheIdb(targetEcoleId, affs.filter(a => String(a.enseignant_id) !== String(profilId)));
      } catch (_) {}
    }
  }

  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  if (store && Array.isArray(store.profiles)) {
    store.profiles = store.profiles.filter(p => p.id !== profilId);
    if (typeof saveLocalStore === "function") saveLocalStore(store);
  }
  return true;
}

async function supprimerAnciensComptesDb(conserverUserId = null) {
  const estServeurActif = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  let req = supabaseClient.from("profiles").delete();
  if (conserverUserId) {
    req = req.neq("id", conserverUserId);
  }
  const { error } = await req;
  if (error && estServeurActif) throw error;

  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  if (store && Array.isArray(store.profiles)) {
    store.profiles = store.profiles.filter(p => conserverUserId ? p.id === conserverUserId : false);
    if (typeof saveLocalStore === "function") saveLocalStore(store);
  }
}

// ─── PURGES & NETTOYAGE DES DONNÉES ───
async function purgerNotesDb(ecoleId = null) {
  const estServeurActif = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  let req = supabaseClient.from("notes").delete();
  if (ecoleId) req = req.eq("ecole_id", ecoleId);
  else req = req.neq("id", "00000000-0000-0000-0000-000000000000");
  const { error } = await req;
  if (error && estServeurActif) throw error;

  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  if (store && Array.isArray(store.notes)) {
    if (ecoleId) store.notes = store.notes.filter(n => n.ecole_id !== ecoleId);
    else store.notes = [];
    if (typeof saveLocalStore === "function") saveLocalStore(store);
  }
}

async function purgerElevesDb(ecoleId = null) {
  const estServeurActif = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  await purgerNotesDb(ecoleId);

  let req = supabaseClient.from("eleves").delete();
  if (ecoleId) req = req.eq("ecole_id", ecoleId);
  else req = req.neq("id", "00000000-0000-0000-0000-000000000000");
  const { error } = await req;
  if (error && estServeurActif) throw error;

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

async function purgerClassesDb(ecoleId = null) {
  const estServeurActif = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  await purgerElevesDb(ecoleId);
  let req = supabaseClient.from("classes").delete();
  if (ecoleId) req = req.eq("ecole_id", ecoleId);
  else req = req.neq("id", "00000000-0000-0000-0000-000000000000");
  const { error } = await req;
  if (error && estServeurActif) throw error;

  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  if (store && Array.isArray(store.classes)) {
    if (ecoleId) store.classes = store.classes.filter(c => c.ecole_id !== ecoleId);
    else store.classes = [];
    if (typeof saveLocalStore === "function") saveLocalStore(store);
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
  return (data || []).filter(e => typeof estEleveArchive !== "function" || !estEleveArchive(e));
}

async function listerElevesEcole(ecoleId) {
  if (!ecoleId) return [];
  const { data, error } = await supabaseClient.from("eleves")
    .select("*").eq("ecole_id", ecoleId).order("nom");
  if (error) {
    console.warn("Erreur chargement élèves école:", error);
    return [];
  }
  return (data || []).filter(e => typeof estEleveArchive !== "function" || !estEleveArchive(e));
}

async function compterElevesEcole(ecoleId) {
  if (!ecoleId) return 0;
  const { data, error } = await supabaseClient.from("eleves")
    .select("id, statut_eleve, archived_at")
    .eq("ecole_id", ecoleId);
  if (error) {
    // Repli si les colonnes d'archivage ne sont pas encore présentes
    const resFallback = await supabaseClient.from("eleves")
      .select("id", { count: "exact", head: true })
      .eq("ecole_id", ecoleId);
    if (resFallback.error) {
      console.warn("Erreur décompte élèves:", resFallback.error);
      return 0;
    }
    return resFallback.count || 0;
  }
  return (data || []).filter(e => typeof estEleveArchive !== "function" || !estEleveArchive(e)).length;
}

async function ajouterEleveDb(ecoleId, classeId, nom, sexe, anneeScolaire, informations = {}) {
  const { _ignorerAlerteDoublon, _idempotencyKey, ...infosPropres } = informations || {};
  const nomPropre = String(nom || "").trim().replace(/\s+/g, " ");
  const sexeNorm = typeof normaliserSexeCle === "function" ? (normaliserSexeCle(sexe) || sexe || "M") : (sexe || "M");
  const anneeNorm = String(anneeScolaire || "2026-2027").trim() || "2026-2027";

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

  // Vérification anti-doublon stricte à l'INTÉRIEUR de l'établissement (SEXE OBLIGATOIRE)
  if (ecoleId && typeof verifierDoublonEleve === "function") {
    try {
      const existants = await listerElevesEcole(ecoleId);
      const verifDup = verifierDoublonEleve(ecoleId, {
        nom: nomPropre,
        sexe: sexeNorm,
        annee_scolaire: anneeNorm,
        date_naissance: infosPropres.date_naissance || null,
        numero_eleve: infosPropres.numero_eleve || null,
        matricule: infosPropres.matricule || null
      }, existants);
      if (verifDup.estDoublon) {
        const errDup = new Error(`⛔ ${verifDup.message}`);
        errDup.code = "DOUBLON_ELEVE_EXACT";
        errDup.doublonInfo = verifDup;
        throw errDup;
      }
      if (!_ignorerAlerteDoublon && verifDup.niveau === "alerte") {
        const errProb = new Error(`⚠️ ${verifDup.message}`);
        errProb.code = "DOUBLON_ELEVE_PROBABLE";
        errProb.doublonInfo = verifDup;
        throw errProb;
      }
    } catch (e) {
      if (e && (e.code === "DOUBLON_ELEVE_EXACT" || e.code === "DOUBLON_ELEVE_PROBABLE")) throw e;
    }
  }

  const cleIdem = _idempotencyKey || (typeof genererCleIdempotence === "function"
    ? genererCleIdempotence("el", ecoleId, anneeNorm, nomPropre, sexeNorm, infosPropres.date_naissance || "")
    : null);

  const execAjout = async () => {
    const payload = {
      ecole_id: ecoleId,
      classe_id: classeId,
      nom: nomPropre,
      sexe: sexeNorm,
      annee_scolaire: anneeNorm,
      ...infosPropres
    };
    const payloadAvecIdem = cleIdem ? { ...payload, idempotency_key: cleIdem } : payload;

    let res = await supabaseClient.from("eleves")
      .insert(payloadAvecIdem)
      .select().single();

    // Si la colonne idempotency_key n'existe pas encore (sql/24 non exécuté), réessayer sans elle
    if (res.error && cleIdem && String(res.error.message || "").toLowerCase().includes("idempotency_key")) {
      res = await supabaseClient.from("eleves")
        .insert(payload)
        .select().single();
    }

    if (res.error) {
      if (res.error.code === "23505") {
        throw new Error(`⛔ Doublon bloqué : l'élève "${nomPropre}" (${sexeNorm === "F" ? "Fille" : "Garçon"}) ou ce matricule existe déjà dans cet établissement pour l'année ${anneeNorm}.`);
      }
      throw res.error;
    }

    const data = res.data;
    if (typeof enregistrerActiviteUtilisateur === "function") {
      enregistrerActiviteUtilisateur({
        actionCode: "eleve_ajouter",
        actionLabel: "A inscrit un élève",
        details: `${nomPropre}${sexeNorm ? " (" + sexeNorm + ")" : ""}`,
        ecoleIdOverride: ecoleId || null
      }).catch(() => {});
    }
    return data;
  };

  if (typeof executerAvecVerrouAntiDoubleClic === "function") {
    return await executerAvecVerrouAntiDoubleClic(`ajout_eleve_${ecoleId}_${anneeNorm}_${nomPropre}_${sexeNorm}`.toLowerCase(), execAjout);
  }
  return await execAjout();
}

async function modifierEleveDb(eleveId, nom, sexe, informations = {}) {
  const { _ignorerAlerteDoublon, ecole_id: ecoleIdInfo, annee_scolaire: anneeInfo, ...infosPropres } = informations || {};
  const nomPropre = String(nom || "").trim().replace(/\s+/g, " ");
  const sexeNorm = typeof normaliserSexeCle === "function" ? (normaliserSexeCle(sexe) || sexe || "M") : (sexe || "M");

  // Vérification doublon avant modification (exclure la fiche elle-même)
  if (typeof verifierDoublonEleve === "function") {
    try {
      let ecId = ecoleIdInfo || null;
      let anneeAct = anneeInfo || "2026-2027";
      if (!ecId) {
        const { data: elCurr } = await supabaseClient.from("eleves").select("ecole_id, annee_scolaire").eq("id", eleveId).maybeSingle();
        if (elCurr) {
          ecId = elCurr.ecole_id;
          if (!anneeInfo && elCurr.annee_scolaire) anneeAct = elCurr.annee_scolaire;
        }
      }
      if (ecId) {
        const existants = await listerElevesEcole(ecId);
        const verifDup = verifierDoublonEleve(ecId, {
          nom: nomPropre,
          sexe: sexeNorm,
          annee_scolaire: anneeAct,
          date_naissance: infosPropres.date_naissance || null,
          numero_eleve: infosPropres.numero_eleve || null,
          matricule: infosPropres.matricule || null
        }, existants, { exclureId: eleveId });
        if (verifDup.estDoublon) {
          throw new Error(`⛔ ${verifDup.message}`);
        }
      }
    } catch (e) {
      if (e && e.message && e.message.startsWith("⛔")) throw e;
    }
  }

  const { error } = await supabaseClient.from("eleves")
    .update({ nom: nomPropre, sexe: sexeNorm, ...infosPropres }).eq("id", eleveId);
  if (error) {
    if (error.code === "23505") {
      throw new Error(`⛔ Doublon bloqué : un autre élève identique (même sexe / matricule) existe déjà dans cet établissement.`);
    }
    throw error;
  }
  if (typeof enregistrerActiviteUtilisateur === "function") {
    enregistrerActiviteUtilisateur({
      actionCode: "eleve_modifier",
      actionLabel: "A modifié un élève",
      details: nomPropre || eleveId
    }).catch(() => {});
  }
}

async function supprimerEleveDb(eleveId) {
  const { error } = await supabaseClient.from("eleves").delete().eq("id", eleveId);
  if (error) throw error;
  if (typeof enregistrerActiviteUtilisateur === "function") {
    enregistrerActiviteUtilisateur({
      actionCode: "eleve_supprimer",
      actionLabel: "A supprimé un élève",
      details: String(eleveId)
    }).catch(() => {});
  }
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
  await _verifierBlocageBouclagePourSaisie(ecoleId, classeId, periode, anneeScolaire);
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

  const verifs = new Map();
  records.forEach(r => {
    if (r && r.ecole_id && r.periode) {
      const k = `${r.ecole_id}::${r.classe_id || "TOUTES"}::${r.periode}::${r.annee_scolaire || "2026-2027"}`;
      if (!verifs.has(k)) verifs.set(k, r);
    }
  });
  for (const rec of verifs.values()) {
    await _verifierBlocageBouclagePourSaisie(rec.ecole_id, rec.classe_id, rec.periode, rec.annee_scolaire);
  }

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

  const estErreurReseau = (err) => {
    const m = String(err?.message || err || "").toLowerCase();
    return (typeof navigator !== "undefined" && navigator.onLine === false)
      || m.includes("failed to fetch")
      || m.includes("networkerror")
      || m.includes("load failed")
      || m.includes("timeout");
  };

  if (aEnregistrer.length > 0) {
    try {
      const { error } = await supabaseClient.from("notes").upsert(aEnregistrer, {
        onConflict: "eleve_id,periode,matiere,type_note"
      });
      if (error) {
        if (estErreurReseau(error) && typeof window !== "undefined" && window.SAH_STORAGE?.queueSyncOp) {
          for (const rec of aEnregistrer) {
            await window.SAH_STORAGE.queueSyncOp("notes", "upsert", rec, { onConflict: "eleve_id,periode,matiere,type_note" });
          }
        } else {
          for (const rec of aEnregistrer) {
            await enregistrerNoteDb(rec.eleve_id, rec.classe_id, rec.ecole_id, rec.annee_scolaire, rec.periode, rec.matiere, rec.type_note, rec.valeur);
          }
        }
      }
    } catch (netErr) {
      if (estErreurReseau(netErr) && typeof window !== "undefined" && window.SAH_STORAGE?.queueSyncOp) {
        for (const rec of aEnregistrer) {
          await window.SAH_STORAGE.queueSyncOp("notes", "upsert", rec, { onConflict: "eleve_id,periode,matiere,type_note" });
        }
        throw new Error("Connexion interrompue : les notes ont été sauvegardées en sécurité dans IndexedDB et seront synchronisées automatiquement dès le retour d'internet.");
      }
      throw netErr;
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
  const estServeurActif = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  await purgerDonneesEcoleDb(ecoleId);
  const { error } = await supabaseClient.from("ecoles").delete().eq("id", ecoleId);
  if (error && estServeurActif) throw error;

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
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem("SAH_ECOLE_" + ecoleId);
      localStorage.removeItem("SAH_ABONNEMENT_" + ecoleId);
      const cache = JSON.parse(localStorage.getItem("SAH_ECOLES_CACHE") || "[]");
      if (Array.isArray(cache)) {
        const filtre = cache.filter(e => e && e.id !== ecoleId);
        localStorage.setItem("SAH_ECOLES_CACHE", JSON.stringify(filtre));
        if (typeof window !== "undefined") window.SAH_ECOLES_CACHE = filtre;
      }
    }
  } catch (_) {}
}

async function purgerDonneesEcoleDb(ecoleId) {
  if (!ecoleId) return;
  const estServeurActif = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  const { error: errN } = await supabaseClient.from("notes").delete().eq("ecole_id", ecoleId);
  if (errN && estServeurActif) throw errN;
  const { error: errE } = await supabaseClient.from("eleves").delete().eq("ecole_id", ecoleId);
  if (errE && estServeurActif) throw errE;
  const { error: errC } = await supabaseClient.from("classes").delete().eq("ecole_id", ecoleId);
  if (errC && estServeurActif) throw errC;
  const { error: errP } = await supabaseClient.from("profiles").update({ ecole_id: null, classe_id: null }).eq("ecole_id", ecoleId);
  if (errP && estServeurActif) throw errP;
}

// ─── BOUCLAGE DES COMPOSITIONS (VERROUILLAGE DES NOTES PAR LA DIRECTION) ───
const _BOUCLAGE_MEMO = new Map();

function _lireProfilActifSecurise() {
  if (typeof window !== "undefined") {
    if (window.MON_PROFIL_ACTIF && typeof window.MON_PROFIL_ACTIF === "object") return window.MON_PROFIL_ACTIF;
    if (window.MON_PROFIL && typeof window.MON_PROFIL === "object") return window.MON_PROFIL;
  }
  if (typeof localStorage !== "undefined") {
    try {
      const brut = localStorage.getItem("SAH_ACTIVE_USER_PROFILE") || localStorage.getItem("SAH_PROFIL_SESSION");
      if (brut) {
        const parsed = JSON.parse(brut);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch (_) {}
  }
  return null;
}

function _normaliserCleBouclage(ecoleId, anneeScolaire, periode, classeId) {
  const ec = String(ecoleId || "").trim();
  const an = String(anneeScolaire || "2026-2027").trim() || "2026-2027";
  const pe = String(periode || "").trim();
  const cl = String(classeId || "TOUTES").trim() || "TOUTES";
  return `${ec}::${an}::${pe}::${cl}`;
}

function _fusionnerEtatBouclage(cibleMap, record, fallbackDate = null) {
  if (!record || typeof record !== "object" || !record.ecole_id || !record.periode) return;
  const annee = String(record.annee_scolaire || "2026-2027").trim() || "2026-2027";
  const periode = String(record.periode || "").trim();
  const classeId = String(record.classe_id || "TOUTES").trim() || "TOUTES";
  const key = _normaliserCleBouclage(record.ecole_id, annee, periode, classeId);
  const tsNew = Date.parse(record.updated_at || fallbackDate || 0) || 0;
  const existant = cibleMap[key];
  const tsOld = existant ? (Date.parse(existant.updated_at || 0) || 0) : -1;
  if (!existant || tsNew >= tsOld) {
    cibleMap[key] = {
      ecole_id: String(record.ecole_id),
      annee_scolaire: annee,
      periode: periode,
      classe_id: classeId,
      classe_nom: record.classe_nom || (classeId === "TOUTES" ? "Toutes les classes" : "Classe"),
      boucle: Boolean(record.boucle),
      auteur_id: record.auteur_id || null,
      auteur_nom: record.auteur_nom || "Direction",
      auteur_role: record.auteur_role || "directeur",
      updated_at: record.updated_at || fallbackDate || new Date().toISOString()
    };
  }
}

async function chargerCompositionsBouclees(ecoleId, options = {}) {
  if (!ecoleId) return { map: {}, liste: [] };
  const ecId = String(ecoleId).trim();
  const force = Boolean(options?.forcer);
  const memo = _BOUCLAGE_MEMO.get(ecId);
  if (!force && memo && (Date.now() - memo.ts) < 5000) {
    return memo.etat;
  }

  const map = {};

  // 1. Repli localStorage
  if (typeof localStorage !== "undefined") {
    try {
      const brut = localStorage.getItem("SAH_BOUCLAGE_" + ecId);
      if (brut) {
        const parsed = JSON.parse(brut);
        if (parsed && typeof parsed === "object") {
          Object.values(parsed).forEach(rec => _fusionnerEtatBouclage(map, rec));
        }
      }
    } catch (_) {}

    // 2. Miroir éventuel dans la configuration de l'école ([SAH_CONFIG].compositions_bouclees)
    try {
      const ecObj = (typeof window !== "undefined" && window.ECOLE_ACTIVE_CONFIG?.id === ecId)
        ? window.ECOLE_ACTIVE_CONFIG
        : JSON.parse(localStorage.getItem("SAH_ECOLE_" + ecId) || "null");
      const devise = ecObj?.devise || "";
      const idx = typeof devise === "string" ? devise.indexOf("[SAH_CONFIG]") : -1;
      if (idx !== -1) {
        const cfg = JSON.parse(devise.slice(idx + "[SAH_CONFIG]".length));
        if (Array.isArray(cfg?.compositions_bouclees)) {
          cfg.compositions_bouclees.forEach(rec => _fusionnerEtatBouclage(map, rec));
        }
      }
    } catch (_) {}
  }

  // 3. Source autoritaire multi-appareils : Supabase notifications (type = 'bouclage_composition')
  const estServeur = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  if (estServeur) {
    try {
      const { data, error } = await supabaseClient.from("notifications")
        .select("id, ecole_id, titre, message, created_at")
        .eq("ecole_id", ecId)
        .eq("type", "bouclage_composition")
        .order("created_at", { ascending: true });
      if (!error && Array.isArray(data)) {
        data.forEach(row => {
          try {
            const rec = typeof row.message === "string" ? JSON.parse(row.message) : row.message;
            if (rec && typeof rec === "object") {
              if (!rec.ecole_id) rec.ecole_id = row.ecole_id || ecId;
              _fusionnerEtatBouclage(map, rec, row.created_at);
            }
          } catch (_) {}
        });
      }
    } catch (_) {}
  }

  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem("SAH_BOUCLAGE_" + ecId, JSON.stringify(map));
    } catch (_) {}
  }

  const liste = Object.values(map).sort((a, b) => (Date.parse(b.updated_at || 0) || 0) - (Date.parse(a.updated_at || 0) || 0));
  const etat = { map, liste };
  _BOUCLAGE_MEMO.set(ecId, { ts: Date.now(), etat });
  return etat;
}

function estCompositionBouclee(etatOuListe, { classeId = "TOUTES", periode = "", anneeScolaire = "2026-2027" } = {}) {
  const perNorm = String(periode || "").trim().toLowerCase();
  if (!perNorm || !etatOuListe) return null;
  const anNorm = String(anneeScolaire || "2026-2027").trim().toLowerCase();
  const clNorm = String(classeId || "TOUTES").trim() || "TOUTES";

  let items = [];
  if (Array.isArray(etatOuListe)) {
    items = etatOuListe;
  } else if (Array.isArray(etatOuListe.liste)) {
    items = etatOuListe.liste;
  } else if (etatOuListe.map && typeof etatOuListe.map === "object") {
    items = Object.values(etatOuListe.map);
  } else if (typeof etatOuListe === "object") {
    items = Object.values(etatOuListe);
  }

  let matchSpecifique = null;
  let matchGlobal = null;
  for (const item of items) {
    if (!item || item.boucle !== true) continue;
    const iPer = String(item.periode || "").trim().toLowerCase();
    const iAn = String(item.annee_scolaire || "2026-2027").trim().toLowerCase();
    if (iPer !== perNorm) continue;
    if (anNorm && iAn && iAn !== anNorm) continue;
    const iCl = String(item.classe_id || "TOUTES").trim() || "TOUTES";
    if (clNorm !== "TOUTES" && iCl === clNorm) {
      matchSpecifique = item;
      break;
    }
    if (iCl === "TOUTES") {
      matchGlobal = item;
    }
  }
  return matchSpecifique || matchGlobal || null;
}

async function _verifierBlocageBouclagePourSaisie(ecoleId, classeId, periode, anneeScolaire = "2026-2027") {
  if (!ecoleId || !periode) return;
  const profil = _lireProfilActifSecurise();
  if (!profil || profil.role !== "enseignant") return;
  const etat = await chargerCompositionsBouclees(ecoleId);
  const verrou = estCompositionBouclee(etat, { classeId, periode, anneeScolaire });
  if (verrou) {
    throw new Error("🔒 Cette composition a été bouclée par la direction. Aucune modification de note n'est autorisée.");
  }
}

async function definirBouclageComposition({
  ecoleId,
  classeId = "TOUTES",
  classeNom = "Toutes les classes",
  periode,
  anneeScolaire = "2026-2027",
  boucle = true,
  profil = null
} = {}) {
  const p = profil || _lireProfilActifSecurise();
  if (!p || !["super_admin", "directeur", "secretaire"].includes(p.role)) {
    throw new Error("Action réservée au directeur ou à la secrétaire de l'établissement.");
  }
  if (!ecoleId || !periode) {
    throw new Error("Veuillez préciser l'établissement et la composition / période.");
  }

  const ecId = String(ecoleId).trim();
  const clId = String(classeId || "TOUTES").trim() || "TOUTES";
  const annee = String(anneeScolaire || "2026-2027").trim() || "2026-2027";
  const per = String(periode).trim();
  const nowIso = new Date().toISOString();
  const record = {
    ecole_id: ecId,
    annee_scolaire: annee,
    periode: per,
    classe_id: clId,
    classe_nom: classeNom || (clId === "TOUTES" ? "Toutes les classes" : "Classe"),
    boucle: Boolean(boucle),
    auteur_id: p.id || null,
    auteur_nom: p.nom_complet || p.identifiant || "Direction",
    auteur_role: p.role,
    updated_at: nowIso
  };
  const key = _normaliserCleBouclage(ecId, annee, per, clId);

  const estServeur = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  if (estServeur) {
    const { error } = await supabaseClient.from("notifications").insert({
      ecole_id: ecId,
      destinataire_role: "systeme_bouclage",
      type: "bouclage_composition",
      titre: "__SAH_BOUCLAGE__:" + key,
      message: JSON.stringify(record),
      lue: true
    });
    if (error) {
      throw new Error(error.message || "Impossible d'enregistrer le bouclage sur le serveur.");
    }
  }

  // Mettre à jour le cache local immédiatement
  const map = {};
  if (typeof localStorage !== "undefined") {
    try {
      const brut = localStorage.getItem("SAH_BOUCLAGE_" + ecId);
      if (brut) {
        const parsed = JSON.parse(brut);
        if (parsed && typeof parsed === "object") {
          Object.values(parsed).forEach(r => _fusionnerEtatBouclage(map, r));
        }
      }
    } catch (_) {}
  }
  _fusionnerEtatBouclage(map, record, nowIso);
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem("SAH_BOUCLAGE_" + ecId, JSON.stringify(map));
    } catch (_) {}
  }
  _BOUCLAGE_MEMO.delete(ecId);

  // Miroir secondaire sur ecoles.devise pour le directeur / super_admin
  if (estServeur && (p.role === "directeur" || p.role === "super_admin") && typeof encoderDeviseAbonnement === "function" && typeof getAbonnementEcole === "function") {
    try {
      const { data: ecDb } = await supabaseClient.from("ecoles").select("*").eq("id", ecId).maybeSingle();
      if (ecDb) {
        const aboAct = getAbonnementEcole(ecDb);
        const nouvDevise = encoderDeviseAbonnement(ecDb.devise || "", {
          ...aboAct,
          compositions_bouclees: Object.values(map)
        });
        await supabaseClient.from("ecoles").update({ devise: nouvDevise }).eq("id", ecId);
        ecDb.devise = nouvDevise;
        if (typeof localStorage !== "undefined") {
          localStorage.setItem("SAH_ECOLE_" + ecId, JSON.stringify(ecDb));
        }
        if (typeof window !== "undefined" && window.ECOLE_ACTIVE_CONFIG?.id === ecId) {
          window.ECOLE_ACTIVE_CONFIG.devise = nouvDevise;
        }
      }
    } catch (_) {}
  }

  enregistrerActiviteUtilisateur({
    actionCode: record.boucle ? "bouclage_verrouiller" : "bouclage_deverrouiller",
    actionLabel: record.boucle ? "A bouclé une composition" : "A réouvert une composition",
    page: "admin.html",
    details: `${record.classe_nom} · ${record.periode} (${record.annee_scolaire})`,
    profil: p,
    ecoleIdOverride: ecId
  }).catch(() => {});

  return record;
}

// ─── JOURNAL CONNEXIONS & ACTIVITÉS UTILISATEURS (CRÉATEUR / SUPER ADMIN) ───
const AUDIT_LOCAL_STORAGE_KEY = "SAH_AUDIT_LOGS_LOCAL";

function _detecterAppareilCourt() {
  try {
    if (typeof navigator === "undefined" || !navigator.userAgent) return "Navigateur";
    const ua = navigator.userAgent;
    let os = "Appareil";
    if (/android/i.test(ua)) os = "Android";
    else if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
    else if (/Windows/i.test(ua)) os = "Windows";
    else if (/Mac OS X|Macintosh/i.test(ua)) os = "Mac";
    else if (/Linux/i.test(ua)) os = "Linux";
    const type = /Mobi|Android|iPhone|iPad/i.test(ua) ? "Mobile" : "PC";
    return `${os} · ${type}`;
  } catch (_) {
    return "Navigateur";
  }
}

async function enregistrerActiviteUtilisateur({
  actionCode = "navigation",
  actionLabel = "Consultation",
  page = "",
  details = "",
  profil = null,
  ecole = null,
  ecoleIdOverride = null,
  throttleKey = null,
  throttleMs = 45000
} = {}) {
  try {
    const p = profil || _lireProfilActifSecurise();
    if (!p || (!p.id && !p.email && !p.identifiant)) return null;

    if (throttleKey && typeof sessionStorage !== "undefined") {
      try {
        const memRaw = sessionStorage.getItem("SAH_AUDIT_THROTTLE");
        const mem = memRaw ? JSON.parse(memRaw) : {};
        const lastTs = Number(mem[throttleKey] || 0);
        if (Date.now() - lastTs < throttleMs) return null;
        mem[throttleKey] = Date.now();
        sessionStorage.setItem("SAH_AUDIT_THROTTLE", JSON.stringify(mem));
      } catch (_) {}
    }

    const ecoleObj = ecole
      || (Array.isArray(p.ecoles) ? p.ecoles[0] : p.ecoles)
      || (typeof window !== "undefined" ? window.ECOLE_ACTIVE_CONFIG : null);
    const ecoleIdFinal = (ecoleIdOverride !== null && ecoleIdOverride !== undefined)
      ? (ecoleIdOverride || null)
      : (p.ecole_id || ecoleObj?.id || null);

    let ecoleNomFinal = "";
    if (ecoleIdFinal) {
      ecoleNomFinal = (typeof extraireNomEcole === "function")
        ? extraireNomEcole(ecoleObj, (typeof localStorage !== "undefined" ? localStorage.getItem("SAH_ECOLE_ACTIVE_NOM") : "") || "Établissement")
        : (ecoleObj?.nom || "Établissement");
    } else if (p.role === "super_admin") {
      ecoleNomFinal = "Réseau Global (Créateur)";
    } else {
      ecoleNomFinal = "Établissement";
    }

    const estSolo = Boolean(typeof estCompteEnseignantSolo === "function" && estCompteEnseignantSolo(ecoleObj, p));
    const pageFinale = page || (typeof window !== "undefined" ? (window.location.pathname.split("/").pop() || "index.html") : "");
    const payload = {
      id: "act_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
      user_id: p.id || null,
      nom_complet: p.nom_complet || p.identifiant || p.email || "Utilisateur",
      identifiant: p.identifiant || "",
      email: p.email || "",
      role: p.role || "utilisateur",
      est_solo: estSolo,
      ecole_id: ecoleIdFinal,
      ecole_nom: ecoleNomFinal,
      action_code: actionCode,
      action_label: actionLabel,
      page: pageFinale,
      details: String(details || "").slice(0, 260),
      appareil: _detecterAppareilCourt(),
      created_at: new Date().toISOString()
    };

    if (typeof localStorage !== "undefined") {
      try {
        const brut = localStorage.getItem(AUDIT_LOCAL_STORAGE_KEY);
        const list = brut ? JSON.parse(brut) : [];
        const next = [payload, ...(Array.isArray(list) ? list : [])].slice(0, 80);
        if (typeof sahSafeSetLocalStorage === "function") {
          sahSafeSetLocalStorage(AUDIT_LOCAL_STORAGE_KEY, JSON.stringify(next));
        } else {
          localStorage.setItem(AUDIT_LOCAL_STORAGE_KEY, JSON.stringify(next));
        }
      } catch (_) {}
    }

    const estServeur = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
    const roleAutoriseRls = ["super_admin", "directeur", "enseignant", "secretaire", "comptable"].includes(p.role);
    if (estServeur && roleAutoriseRls && (p.role === "super_admin" || ecoleIdFinal)) {
      await supabaseClient.from("notifications").insert({
        ecole_id: ecoleIdFinal || null,
        destinataire_role: "super_admin",
        type: "audit_activite",
        titre: "__SAH_AUDIT__:" + actionCode,
        message: JSON.stringify(payload),
        lue: false
      });
    }
    return payload;
  } catch (_) {
    return null;
  }
}

async function listerActivitesCreateur({ limite = 350 } = {}) {
  const resultats = [];
  const clesVues = new Set();

  const ajouterItem = (item) => {
    if (!item || typeof item !== "object") return;
    const tsSec = Math.floor((Date.parse(item.created_at || 0) || 0) / 2000);
    const cle = item.id || `${item.user_id || item.email || item.nom_complet}::${item.action_code}::${tsSec}`;
    if (clesVues.has(cle)) return;
    clesVues.add(cle);
    resultats.push(item);
  };

  const estServeur = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  if (estServeur) {
    try {
      const { data, error } = await supabaseClient.from("notifications")
        .select("id, ecole_id, titre, message, created_at")
        .eq("type", "audit_activite")
        .order("created_at", { ascending: false })
        .limit(limite);
      if (!error && Array.isArray(data)) {
        data.forEach(row => {
          try {
            const parsed = typeof row.message === "string" ? JSON.parse(row.message) : row.message;
            if (parsed && typeof parsed === "object") {
              if (!parsed.created_at) parsed.created_at = row.created_at;
              if (!parsed.ecole_id && row.ecole_id) parsed.ecole_id = row.ecole_id;
              ajouterItem(parsed);
            }
          } catch (_) {}
        });
      }
    } catch (_) {}
  }

  if (typeof localStorage !== "undefined") {
    try {
      const brut = localStorage.getItem(AUDIT_LOCAL_STORAGE_KEY);
      const locaux = brut ? JSON.parse(brut) : [];
      if (Array.isArray(locaux)) {
        locaux.forEach(ajouterItem);
      }
    } catch (_) {}
  }

  return resultats.sort((a, b) => (Date.parse(b.created_at || 0) || 0) - (Date.parse(a.created_at || 0) || 0));
}

// ─── AFFECTATIONS FLEXIBLES DES ENSEIGNANTS & FORMATEURS (MULTI-CLASSES / MULTI-MATIÈRES) ───
const _SAH_AFF_CACHE_MEM = new Map(); // ecoleId -> Array<affectation>

function estCycleMonoTitulaireSah(cycleCode) {
  return String(cycleCode || "").toLowerCase().trim() === "primaire";
}

function detecterCycleClasseSah(classe, ecole = null) {
  const cycleExp = String(classe?.cycle_code || classe?.cycle || "").toLowerCase().trim();
  const valides = ["primaire", "college", "lycee_general", "lycee_technique", "professionnel", "superieur", "centre_formation"];
  if (valides.includes(cycleExp)) return cycleExp;

  const niv = String(classe?.niveau_base || classe?.nom || "").trim();
  const nivNorm = niv.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  if (typeof detecterTypeClasse === "function") {
    const dt = detecterTypeClasse(niv);
    if (valides.includes(dt)) return dt;
  }
  if (typeof estCollege === "function" && estCollege(niv)) return "college";
  if (/^(6\s*e|5\s*e|4\s*e|3\s*e|sixi|cinqui|quatri|troisi)/i.test(nivNorm)) return "college";
  if (/^(cp|ce|cm|ci|mat|petite|moyenne|grande|pre)/i.test(nivNorm)) return "primaire";
  if (/^(2nde|seconde|1\s*ere|premi|tle|terminale)\s+(g\d|f\d)/i.test(nivNorm)) return "lycee_technique";
  if (/^(l1|l2|l3|m1|m2|licence|master|doctorat|dut|bts)\b/i.test(nivNorm)) return "superieur";
  if (/^(cap|bt|bp|bep|bac\s*pro)\b/i.test(nivNorm)) return "professionnel";
  if (/^(annee|module|session|formation)\b/i.test(nivNorm)) return "centre_formation";

  const ctx = (typeof resoudreContexteCyclesEcoleSah === "function" && ecole)
    ? resoudreContexteCyclesEcoleSah(ecole)
    : null;
  if (/^(2nde|seconde|1\s*ere|premi|tle|terminale)/i.test(nivNorm)) {
    if (ctx && ctx.cycles.includes("lycee_technique") && !ctx.cycles.includes("lycee_general")) return "lycee_technique";
    const typeEtab = String(ecole?.type_etablissement || "").toLowerCase().trim();
    if (typeEtab === "lycee_technique") return "lycee_technique";
    return "lycee_general";
  }
  if (ctx && ctx.cycleUnique && valides.includes(ctx.cycleUnique)) {
    return ctx.cycleUnique;
  }
  const typeEtab = String(ecole?.type_etablissement || "").toLowerCase().trim();
  if (valides.includes(typeEtab)) {
    return typeEtab;
  }
  return "autre";
}

function libelleCycleSah(code) {
  const map = {
    primaire: "Primaire",
    college: "Collège",
    lycee_general: "Lycée général",
    lycee_technique: "Lycée technique",
    professionnel: "Professionnel",
    superieur: "Supérieur",
    centre_formation: "Centre de formation",
    autre: "Cycle"
  };
  return map[String(code || "").toLowerCase().trim()] || "Cycle";
}

function _cleAffUnique(a) {
  return [
    String(a?.ecole_id || ""),
    String(a?.enseignant_id || ""),
    String(a?.classe_id || ""),
    String(a?.matiere_nom || "").trim().toLowerCase(),
    String(a?.annee_scolaire || "2026-2027").trim()
  ].join("::");
}

function _normaliserAffectation(row) {
  if (!row || typeof row !== "object") return null;
  return {
    id: row.id || "",
    ecole_id: row.ecole_id || "",
    enseignant_id: row.enseignant_id || "",
    enseignant_nom: String(row.enseignant_nom || "").trim(),
    classe_id: row.classe_id || "",
    classe_nom: String(row.classe_nom || "").trim(),
    cycle_code: String(row.cycle_code || "").trim().toLowerCase(),
    matiere_nom: String(row.matiere_nom || "").trim(),
    peut_saisir: row.peut_saisir !== false,
    peut_modifier: row.peut_modifier !== false,
    annee_scolaire: String(row.annee_scolaire || "2026-2027").trim() || "2026-2027",
    actif: row.actif !== false,
    created_at: row.created_at || new Date().toISOString(),
    updated_at: row.updated_at || row.created_at || new Date().toISOString()
  };
}

async function _lireAffCacheIdb(ecoleId) {
  const k = "aff_ens:" + String(ecoleId || "");
  if (typeof window !== "undefined" && window.SAH_STORAGE?.getBlob) {
    try {
      const saved = await window.SAH_STORAGE.getBlob(k);
      if (Array.isArray(saved)) return saved.map(_normaliserAffectation).filter(Boolean);
    } catch (_) {}
  }
  const mem = _SAH_AFF_CACHE_MEM.get(String(ecoleId || ""));
  return Array.isArray(mem) ? mem : [];
}

async function _sauverAffCacheIdb(ecoleId, rows) {
  const propre = (Array.isArray(rows) ? rows : []).map(_normaliserAffectation).filter(Boolean);
  _SAH_AFF_CACHE_MEM.set(String(ecoleId || ""), propre);
  if (typeof window !== "undefined" && window.SAH_STORAGE?.saveBlob) {
    try { await window.SAH_STORAGE.saveBlob("aff_ens:" + String(ecoleId || ""), propre); } catch (_) {}
  }
  return propre;
}

function _estErreurColonneOuTableAff(err) {
  const code = String(err?.code || "");
  const msg = String(err?.message || "").toLowerCase();
  return code === "42P01" || code === "PGRST205" || code === "42703" || msg.includes("affectations_enseignants") && msg.includes("does not exist") || msg.includes("schema cache");
}

function _estErreurUniqueAff(err) {
  const code = String(err?.code || "");
  const msg = String(err?.message || "").toLowerCase();
  return code === "23505" || msg.includes("duplicate key") || msg.includes("unique");
}

async function listerEnseignantsEcole(ecoleId) {
  if (!ecoleId) return [];
  const map = new Map();
  try {
    const valides = await listerProfilsValides(ecoleId);
    (valides || []).forEach(p => {
      if (p && p.role === "enseignant" && p.id && !map.has(String(p.id))) {
        map.set(String(p.id), p);
      }
    });
  } catch (_) {}
  return Array.from(map.values()).sort((a, b) =>
    String(a.nom_complet || a.identifiant || "").localeCompare(String(b.nom_complet || b.identifiant || ""), "fr")
  );
}

async function listerAffectationsEnseignants(ecoleId, filtres = {}) {
  if (!ecoleId) return [];
  let rows = [];
  let chargeServeur = false;
  const estServeur = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();

  if (estServeur) {
    try {
      let q = supabaseClient.from("affectations_enseignants")
        .select("*")
        .eq("ecole_id", ecoleId);
      if (filtres.enseignantId) q = q.eq("enseignant_id", filtres.enseignantId);
      if (filtres.classeId) q = q.eq("classe_id", filtres.classeId);
      const { data, error } = await q.order("created_at", { ascending: false });
      if (!error && Array.isArray(data)) {
        rows = data.map(_normaliserAffectation).filter(Boolean);
        chargeServeur = true;
        if (!filtres.enseignantId && !filtres.classeId) {
          await _sauverAffCacheIdb(ecoleId, rows);
        }
      }
    } catch (_) {}
  }

  if (!chargeServeur) {
    rows = await _lireAffCacheIdb(ecoleId);
  }

  return rows.filter(a => {
    if (!filtres.inclureInactives && a.actif === false) return false;
    if (filtres.enseignantId && String(a.enseignant_id) !== String(filtres.enseignantId)) return false;
    if (filtres.classeId && String(a.classe_id) !== String(filtres.classeId)) return false;
    if (filtres.anneeScolaire && String(a.annee_scolaire) !== String(filtres.anneeScolaire)) return false;
    if (filtres.cycleCode && String(a.cycle_code || "").toLowerCase() !== String(filtres.cycleCode).toLowerCase()) return false;
    if (filtres.matiere && String(a.matiere_nom || "").toLowerCase() !== String(filtres.matiere).toLowerCase()) return false;
    return true;
  });
}

async function listerMesAffectationsEnseignant(profil, ecoleId = null, anneeScolaire = "") {
  if (!profil || profil.role !== "enseignant") return [];
  const ecId = ecoleId || profil.ecole_id || "";
  if (!ecId) return [];
  const liste = await listerAffectationsEnseignants(ecId, {
    enseignantId: profil.id,
    anneeScolaire: anneeScolaire || ""
  });
  return liste.filter(a => a.actif !== false);
}

async function enregistrerAffectationEnseignant(payload) {
  if (!payload || !payload.ecole_id || !payload.enseignant_id || !payload.classe_id) {
    throw new Error("Établissement, enseignant et classe sont obligatoires.");
  }
  const recComplet = _normaliserAffectation({
    ecole_id: payload.ecole_id,
    enseignant_id: payload.enseignant_id,
    enseignant_nom: payload.enseignant_nom || "",
    classe_id: payload.classe_id,
    classe_nom: payload.classe_nom || "",
    cycle_code: payload.cycle_code || "",
    matiere_nom: payload.matiere_nom || "",
    peut_saisir: payload.peut_saisir !== false,
    peut_modifier: payload.peut_modifier !== false,
    annee_scolaire: payload.annee_scolaire || "2026-2027",
    actif: payload.actif !== false
  });

  // Vérification doublon logique (sans jamais empêcher le multi-classes ou multi-matières)
  const existantes = await listerAffectationsEnseignants(recComplet.ecole_id, {
    enseignantId: recComplet.enseignant_id,
    classeId: recComplet.classe_id,
    inclureInactives: true
  });
  const cleCible = _cleAffUnique(recComplet);
  const doublon = existantes.find(a => _cleAffUnique(a) === cleCible);
  if (doublon) {
    return { ...doublon, dejaExistante: true };
  }

  const estServeur = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  let cree = null;
  if (estServeur) {
    const insertFull = {
      ecole_id: recComplet.ecole_id,
      enseignant_id: recComplet.enseignant_id,
      enseignant_nom: recComplet.enseignant_nom,
      classe_id: recComplet.classe_id,
      classe_nom: recComplet.classe_nom,
      cycle_code: recComplet.cycle_code,
      matiere_nom: recComplet.matiere_nom,
      peut_saisir: recComplet.peut_saisir,
      peut_modifier: recComplet.peut_modifier,
      annee_scolaire: recComplet.annee_scolaire,
      actif: true
    };
    let { data, error } = await supabaseClient.from("affectations_enseignants").insert(insertFull).select().single();
    // Compatibilité si sql/29 n'a pas encore ajouté cycle_code/classe_nom/actif sur sql/23
    if (error && String(error.code || "") === "42703") {
      const insertBase = {
        ecole_id: recComplet.ecole_id,
        enseignant_id: recComplet.enseignant_id,
        enseignant_nom: recComplet.enseignant_nom,
        classe_id: recComplet.classe_id,
        matiere_nom: recComplet.matiere_nom,
        peut_saisir: recComplet.peut_saisir,
        peut_modifier: recComplet.peut_modifier,
        annee_scolaire: recComplet.annee_scolaire
      };
      const resBase = await supabaseClient.from("affectations_enseignants").insert(insertBase).select().single();
      data = resBase.data;
      error = resBase.error;
    }
    if (error) {
      if (_estErreurUniqueAff(error)) {
        return { ...recComplet, dejaExistante: true };
      }
      if (!_estErreurColonneOuTableAff(error)) {
        throw error;
      }
    } else if (data) {
      cree = _normaliserAffectation({ ...recComplet, ...data });
    }
  }

  if (!cree) {
    cree = _normaliserAffectation({
      ...recComplet,
      id: (typeof genererUUID === "function" ? genererUUID() : ("aff_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7)))
    });
  }

  const cache = await _lireAffCacheIdb(recComplet.ecole_id);
  const sansDoublon = cache.filter(a => _cleAffUnique(a) !== cleCible && String(a.id) !== String(cree.id));
  await _sauverAffCacheIdb(recComplet.ecole_id, [cree, ...sansDoublon]);
  return cree;
}

async function enregistrerLotAffectationsEnseignant({
  ecole_id,
  enseignant_id,
  enseignant_nom = "",
  classes = [],
  matieres = [],
  annee_scolaire = "2026-2027",
  peut_saisir = true,
  peut_modifier = true,
  ecole = null
} = {}) {
  if (!ecole_id || !enseignant_id) {
    throw new Error("Sélectionnez un établissement et un enseignant.");
  }
  if (!Array.isArray(classes) || classes.length === 0) {
    throw new Error("Sélectionnez au moins une classe, un niveau ou un groupe.");
  }
  const listeMatieres = (Array.isArray(matieres) && matieres.length > 0)
    ? Array.from(new Set(matieres.map(m => String(m || "").trim()).filter(Boolean)))
    : [""];

  const rapport = { ajoutes: 0, existants: 0, erreurs: [] };
  for (const cl of classes) {
    const classeId = typeof cl === "object" ? cl.id : cl;
    const classeNom = typeof cl === "object" ? (cl.nom || "") : "";
    const cycleCode = typeof cl === "object" ? (cl.cycle_code || detecterCycleClasseSah(cl, ecole)) : "";
    if (!classeId) continue;

    for (const mat of listeMatieres) {
      try {
        const res = await enregistrerAffectationEnseignant({
          ecole_id,
          enseignant_id,
          enseignant_nom,
          classe_id: classeId,
          classe_nom: classeNom,
          cycle_code: cycleCode,
          matiere_nom: mat,
          peut_saisir,
          peut_modifier,
          annee_scolaire
        });
        if (res && res.dejaExistante) rapport.existants++;
        else rapport.ajoutes++;
      } catch (e) {
        rapport.erreurs.push(`${classeNom || classeId}${mat ? " — " + mat : ""}: ${e.message || e}`);
      }
    }
  }
  return rapport;
}

async function modifierAffectationEnseignant(affectationId, ecoleId, patch = {}) {
  if (!affectationId || !ecoleId) throw new Error("Affectation ou établissement manquant.");
  const proprePatch = {};
  if (patch.matiere_nom !== undefined) proprePatch.matiere_nom = String(patch.matiere_nom || "").trim();
  if (patch.annee_scolaire !== undefined) proprePatch.annee_scolaire = String(patch.annee_scolaire || "2026-2027").trim();
  if (patch.peut_saisir !== undefined) proprePatch.peut_saisir = Boolean(patch.peut_saisir);
  if (patch.peut_modifier !== undefined) proprePatch.peut_modifier = Boolean(patch.peut_modifier);
  if (patch.actif !== undefined) proprePatch.actif = Boolean(patch.actif);

  const estServeur = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  if (estServeur) {
    const { data: updatedRows, error } = await supabaseClient.from("affectations_enseignants")
      .update(proprePatch)
      .eq("id", affectationId)
      .eq("ecole_id", ecoleId)
      .select("id");
    if (error && !_estErreurColonneOuTableAff(error)) {
      throw error;
    }
    if (!error && (!Array.isArray(updatedRows) || updatedRows.length === 0)) {
      throw new Error("Mise à jour refusée ou affectation introuvable sur le serveur. Vérifiez vos droits et rechargez la page.");
    }
  }

  const cache = await _lireAffCacheIdb(ecoleId);
  const next = cache.map(a => String(a.id) === String(affectationId) ? { ...a, ...proprePatch, updated_at: new Date().toISOString() } : a);
  await _sauverAffCacheIdb(ecoleId, next);
  return true;
}

async function supprimerAffectationEnseignant(affectationId, ecoleId) {
  if (!affectationId || !ecoleId) throw new Error("Affectation ou établissement manquant.");
  const estServeur = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  if (estServeur) {
    const { error } = await supabaseClient.from("affectations_enseignants")
      .delete()
      .eq("id", affectationId)
      .eq("ecole_id", ecoleId);
    if (error && !_estErreurColonneOuTableAff(error)) {
      throw error;
    }
  }
  const cache = await _lireAffCacheIdb(ecoleId);
  await _sauverAffCacheIdb(ecoleId, cache.filter(a => String(a.id) !== String(affectationId)));
  return true;
}

function verifierDroitAffectationSaisie(profil, affectations, classeId, matiereNom = null) {
  if (!profil) return { autorise: false, raison: "Profil non connecté." };
  if (["super_admin", "directeur", "secretaire"].includes(profil.role)) {
    return { autorise: true, peutModifier: true, raison: "" };
  }
  if (profil.role !== "enseignant") {
    return { autorise: false, peutModifier: false, raison: "Rôle non autorisé." };
  }
  const mesAff = (Array.isArray(affectations) ? affectations : []).filter(a =>
    a && a.actif !== false && String(a.enseignant_id) === String(profil.id)
  );
  if (mesAff.length === 0) {
    // Repli historique si aucune affectation flexible n'existe encore
    if (profil.classe_id && String(profil.classe_id) === String(classeId)) {
      return { autorise: true, peutModifier: true, raison: "" };
    }
    return { autorise: false, peutModifier: false, raison: "Aucune affectation attribuée pour cette classe." };
  }
  const affClasse = mesAff.filter(a => String(a.classe_id) === String(classeId));
  if (affClasse.length === 0) {
    return { autorise: false, peutModifier: false, raison: "Cette classe ne fait pas partie de vos affectations." };
  }
  if (matiereNom === null || matiereNom === undefined || matiereNom === "") {
    const peutUne = affClasse.some(a => a.peut_saisir !== false);
    return { autorise: peutUne, peutModifier: affClasse.some(a => a.peut_modifier !== false), raison: peutUne ? "" : "Saisie désactivée pour cette classe." };
  }
  const matCible = String(matiereNom).trim().toLowerCase();
  const match = affClasse.find(a => {
    const m = String(a.matiere_nom || "").trim().toLowerCase();
    return m === "" || m === matCible;
  });
  if (!match) {
    return { autorise: false, peutModifier: false, raison: "Cette matière ne vous est pas attribuée dans cette classe." };
  }
  if (match.peut_saisir === false) {
    return { autorise: false, peutModifier: false, raison: "La saisie des notes est désactivée pour cette affectation." };
  }
  return { autorise: true, peutModifier: match.peut_modifier !== false, raison: "" };
}

async function changerClasseEnseignantAvecSync({
  ecole_id,
  profil_id,
  nouvelle_classe_id = null,
  ancienne_classe_id = null,
  affectation_id = null,
  ecole = null,
  liberer_titulaire_existant = false,
  annee_scolaire = "2026-2027"
} = {}) {
  if (!ecole_id || !profil_id) {
    throw new Error("Établissement ou enseignant manquant.");
  }
  const estServeurActif = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  const classes = await listerClasses(ecole_id).catch(() => []);
  const nouvCl = nouvelle_classe_id ? classes.find(c => String(c.id) === String(nouvelle_classe_id)) : null;
  const ancCl = ancienne_classe_id ? classes.find(c => String(c.id) === String(ancienne_classe_id)) : null;
  const cycleCible = nouvCl
    ? detecterCycleClasseSah(nouvCl, ecole)
    : (ancCl ? detecterCycleClasseSah(ancCl, ecole) : "");
  const estPrimaire = estCycleMonoTitulaireSah(cycleCible);

  // Vérifier profil cible
  let profObj = null;
  if (estServeurActif) {
    const { data } = await supabaseClient.from("profiles").select("*").eq("id", profil_id).maybeSingle();
    profObj = data || null;
  }
  if (!profObj) {
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    profObj = store?.profiles?.find(p => p.id === profil_id) || null;
  }
  if (!profObj) throw new Error("Profil enseignant introuvable.");

  // Si Primaire et que la nouvelle classe a déjà un titulaire : libérer si demandé, sinon refuser
  if (nouvelle_classe_id && estPrimaire) {
    const verifDispo = await verifierEnseignantClasseDisponible(ecole_id, nouvelle_classe_id, profil_id);
    if (!verifDispo.disponible) {
      if (!liberer_titulaire_existant) {
        const nomOccupant = `${verifDispo.enseignant?.titre || "M."} ${verifDispo.enseignant?.nom_complet || "Titulaire"}`.trim();
        const err = new Error(`La classe "${nouvCl?.nom || ""}" est déjà attribuée à ${nomOccupant}.`);
        err.occupant = verifDispo.enseignant;
        throw err;
      }
      if (verifDispo.enseignant?.id) {
        await validerProfil(verifDispo.enseignant.id, "enseignant", ecole_id, null, null);
        // Retirer aussi l'ancienne affectation primaire de l'occupant libéré
        const affs = await listerAffectationsEnseignants(ecole_id).catch(() => []);
        const affOcc = affs.filter(a => String(a.enseignant_id) === String(verifDispo.enseignant.id) && String(a.classe_id) === String(nouvelle_classe_id));
        for (const a of affOcc) {
          await supprimerAffectationEnseignant(a.id, ecole_id).catch(() => {});
        }
      } else {
        await libererEnseignantClasseDb(nouvelle_classe_id);
      }
    }
  }

  const ancProfilClasse = profObj.classe_id || ancienne_classe_id || null;

  // 1. Mettre à jour le profil principal uniquement en Primaire (hors Primaire : aucune classe fixe)
  if (estPrimaire) {
    await validerProfil(profil_id, profObj.role || "enseignant", ecole_id, nouvelle_classe_id || null, null);
  } else {
    if (profObj.classe_id) {
      await validerProfil(profil_id, profObj.role || "enseignant", ecole_id, null, profObj.matiere || null).catch(() => {});
    }
    if (ancProfilClasse) {
      await libererEnseignantClasseDb(ancProfilClasse).catch(() => {});
    }
  }

  // 2. Synchroniser la table affectations_enseignants (zéro perte de notes/élèves/bulletins)
  const affs = await listerAffectationsEnseignants(ecole_id).catch(() => []);
  const profNom = [profObj.titre || "", profObj.nom_complet || profObj.identifiant || ""].join(" ").trim();

  if (affectation_id && nouvCl) {
    const cibleAff = affs.find(a => String(a.id) === String(affectation_id));
    if (cibleAff) {
      await supprimerAffectationEnseignant(cibleAff.id, ecole_id).catch(() => {});
      await enregistrerAffectationEnseignant({
        ecole_id,
        enseignant_id: profil_id,
        enseignant_nom: profNom,
        classe_id: nouvCl.id,
        classe_nom: nouvCl.nom,
        cycle_code: cycleCible,
        matiere_nom: estPrimaire ? "" : (cibleAff.matiere_nom || ""),
        peut_saisir: cibleAff.peut_saisir !== false,
        peut_modifier: cibleAff.peut_modifier !== false,
        annee_scolaire: cibleAff.annee_scolaire || annee_scolaire
      }).catch(() => {});
      return true;
    }
  }

  if (estPrimaire) {
    // Retirer l'ancienne ligne primaire éventuelle
    const anciennesPrim = affs.filter(a =>
      String(a.enseignant_id) === String(profil_id) &&
      (String(a.classe_id) === String(ancProfilClasse || "") || a.cycle_code === "primaire")
    );
    for (const a of anciennesPrim) {
      await supprimerAffectationEnseignant(a.id, ecole_id).catch(() => {});
    }
    if (nouvCl) {
      await enregistrerAffectationEnseignant({
        ecole_id,
        enseignant_id: profil_id,
        enseignant_nom: profNom,
        classe_id: nouvCl.id,
        classe_nom: nouvCl.nom,
        cycle_code: "primaire",
        matiere_nom: "",
        peut_saisir: true,
        peut_modifier: true,
        annee_scolaire: nouvCl.annee_scolaire || annee_scolaire
      }).catch(() => {});
    }
  } else if (ancienne_classe_id && nouvCl) {
    // Hors primaire : basculer toutes les affectations de l'ancienne classe vers la nouvelle
    const aMigrer = affs.filter(a => String(a.enseignant_id) === String(profil_id) && String(a.classe_id) === String(ancienne_classe_id));
    for (const a of aMigrer) {
      await supprimerAffectationEnseignant(a.id, ecole_id).catch(() => {});
      await enregistrerAffectationEnseignant({
        ecole_id,
        enseignant_id: profil_id,
        enseignant_nom: profNom,
        classe_id: nouvCl.id,
        classe_nom: nouvCl.nom,
        cycle_code: cycleCible,
        matiere_nom: a.matiere_nom || "",
        peut_saisir: a.peut_saisir !== false,
        peut_modifier: a.peut_modifier !== false,
        annee_scolaire: a.annee_scolaire || annee_scolaire
      }).catch(() => {});
    }
  }

  return true;
}

async function permuterDeuxEnseignantsDb({
  ecole_id,
  prof_a_id,
  prof_b_id,
  classe_a_id = null,
  classe_b_id = null,
  cycle_code = "",
  ecole = null
} = {}) {
  if (!ecole_id || !prof_a_id || !prof_b_id) {
    throw new Error("Sélectionnez l'établissement et les deux enseignants à permuter.");
  }
  if (String(prof_a_id) === String(prof_b_id)) {
    throw new Error("Sélectionnez deux enseignants différents pour effectuer une permutation.");
  }

  const classes = await listerClasses(ecole_id).catch(() => []);
  const enseignants = await listerEnseignantsEcole(ecole_id).catch(() => []);
  const profA = enseignants.find(p => String(p.id) === String(prof_a_id));
  const profB = enseignants.find(p => String(p.id) === String(prof_b_id));
  if (!profA || !profB) throw new Error("L'un des deux enseignants est introuvable.");

  const cidA = classe_a_id || profA.classe_id || "";
  const cidB = classe_b_id || profB.classe_id || "";
  if (!cidA || !cidB) {
    throw new Error("Chaque enseignant doit avoir une classe à permuter.");
  }
  if (String(cidA) === String(cidB)) {
    throw new Error("Les deux enseignants sont déjà dans la même classe : sélectionnez deux classes différentes.");
  }

  const clA = classes.find(c => String(c.id) === String(cidA));
  const clB = classes.find(c => String(c.id) === String(cidB));
  if (!clA || !clB) throw new Error("Classe introuvable dans cet établissement.");

  const cCodeA = cycle_code || detecterCycleClasseSah(clA, ecole);
  const cCodeB = cycle_code || detecterCycleClasseSah(clB, ecole);
  const estPrimaire = estCycleMonoTitulaireSah(cCodeA) || estCycleMonoTitulaireSah(cCodeB);

  let rpcOk = false;
  const estServeurActif = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  if (estServeurActif && typeof supabaseClient.rpc === "function") {
    try {
      const { error: rpcErr } = await supabaseClient.rpc("permuter_classes_enseignants", {
        p_ecole_id: ecole_id,
        p_prof_a_id: prof_a_id,
        p_prof_b_id: prof_b_id,
        p_classe_a_id: cidA,
        p_classe_b_id: cidB,
        p_est_primaire: estPrimaire
      });
      if (!rpcErr) {
        rpcOk = true;
      } else {
        const msg = String(rpcErr.message || "").toLowerCase();
        const code = String(rpcErr.code || "");
        const rpcAbsente = code === "42883" || code === "PGRST202" || msg.includes("permuter_classes_enseignants");
        if (!rpcAbsente) throw rpcErr;
      }
    } catch (eRpc) {
      const msg = String(eRpc?.message || "").toLowerCase();
      const code = String(eRpc?.code || "");
      if (!(code === "42883" || code === "PGRST202" || msg.includes("permuter_classes_enseignants"))) {
        throw eRpc;
      }
    }
  }

  if (!rpcOk) {
    // Repli séquentiel sûr (hors-ligne ou avant exécution de sql/30)
    await libererEnseignantClasseDb(cidA).catch(() => {});
    await libererEnseignantClasseDb(cidB).catch(() => {});

    if (estPrimaire) {
      if (estServeurActif) {
        const { error: eA } = await supabaseClient.from("profiles").update({ classe_id: cidB }).eq("id", prof_a_id);
        if (eA) throw eA;
      }
      await assignerEnseignantClasseDb(cidB, prof_a_id, profA.nom_complet || "", profA.titre || "M.").catch(() => {});
      if (estServeurActif) {
        const { error: eB } = await supabaseClient.from("profiles").update({ classe_id: cidA }).eq("id", prof_b_id);
        if (eB) throw eB;
      }
      await assignerEnseignantClasseDb(cidA, prof_b_id, profB.nom_complet || "", profB.titre || "M.").catch(() => {});
    } else if (estServeurActif) {
      if (profA.classe_id) {
        await supabaseClient.from("profiles").update({ classe_id: null }).eq("id", prof_a_id).catch(() => {});
      }
      if (profB.classe_id) {
        await supabaseClient.from("profiles").update({ classe_id: null }).eq("id", prof_b_id).catch(() => {});
      }
    }

    const affs = await listerAffectationsEnseignants(ecole_id).catch(() => []);
    const affsA = affs.filter(a => String(a.enseignant_id) === String(prof_a_id) && String(a.classe_id) === String(cidA));
    const affsB = affs.filter(a => String(a.enseignant_id) === String(prof_b_id) && String(a.classe_id) === String(cidB));

    for (const a of [...affsA, ...affsB]) {
      await supprimerAffectationEnseignant(a.id, ecole_id).catch(() => {});
    }
    const nomA = [profA.titre || "", profA.nom_complet || profA.identifiant || ""].join(" ").trim();
    const nomB = [profB.titre || "", profB.nom_complet || profB.identifiant || ""].join(" ").trim();
    if (affsA.length > 0) {
      for (const a of affsA) {
        await enregistrerAffectationEnseignant({
          ecole_id, enseignant_id: prof_a_id, enseignant_nom: nomA,
          classe_id: cidB, classe_nom: clB.nom, cycle_code: cCodeB,
          matiere_nom: estPrimaire ? "" : (a.matiere_nom || ""),
          peut_saisir: a.peut_saisir !== false, peut_modifier: a.peut_modifier !== false,
          annee_scolaire: a.annee_scolaire || "2026-2027"
        }).catch(() => {});
      }
    } else if (estPrimaire) {
      await enregistrerAffectationEnseignant({
        ecole_id, enseignant_id: prof_a_id, enseignant_nom: nomA,
        classe_id: cidB, classe_nom: clB.nom, cycle_code: "primaire",
        matiere_nom: "", peut_saisir: true, peut_modifier: true,
        annee_scolaire: clB.annee_scolaire || "2026-2027"
      }).catch(() => {});
    }
    if (affsB.length > 0) {
      for (const a of affsB) {
        await enregistrerAffectationEnseignant({
          ecole_id, enseignant_id: prof_b_id, enseignant_nom: nomB,
          classe_id: cidA, classe_nom: clA.nom, cycle_code: cCodeA,
          matiere_nom: estPrimaire ? "" : (a.matiere_nom || ""),
          peut_saisir: a.peut_saisir !== false, peut_modifier: a.peut_modifier !== false,
          annee_scolaire: a.annee_scolaire || "2026-2027"
        }).catch(() => {});
      }
    } else if (estPrimaire) {
      await enregistrerAffectationEnseignant({
        ecole_id, enseignant_id: prof_b_id, enseignant_nom: nomB,
        classe_id: cidA, classe_nom: clA.nom, cycle_code: "primaire",
        matiere_nom: "", peut_saisir: true, peut_modifier: true,
        annee_scolaire: clA.annee_scolaire || "2026-2027"
      }).catch(() => {});
    }
  }

  // Toujours synchroniser les caches locaux (profiles + classes + IndexedDB affectations)
  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  if (store) {
    if (Array.isArray(store.profiles)) {
      const pA = store.profiles.find(p => p.id === prof_a_id);
      const pB = store.profiles.find(p => p.id === prof_b_id);
      if (estPrimaire) {
        if (pA) pA.classe_id = cidB;
        if (pB) pB.classe_id = cidA;
      } else {
        if (pA && pA.classe_id) pA.classe_id = null;
        if (pB && pB.classe_id) pB.classe_id = null;
      }
    }
    if (Array.isArray(store.classes) && estPrimaire) {
      const sClA = store.classes.find(c => c.id === cidA);
      const sClB = store.classes.find(c => c.id === cidB);
      if (sClA) {
        sClA.enseignant_id = prof_b_id; sClA.enseignant_nom = profB.nom_complet || ""; sClA.enseignant_titre = profB.titre || "M.";
      }
      if (sClB) {
        sClB.enseignant_id = prof_a_id; sClB.enseignant_nom = profA.nom_complet || ""; sClB.enseignant_titre = profA.titre || "M.";
      }
    }
    if (typeof saveLocalStore === "function") saveLocalStore(store);
  }
  if (rpcOk && estServeurActif) {
    await listerAffectationsEnseignants(ecole_id, { forceRefresh: true }).catch(() => {});
  }

  return {
    ok: true,
    profA: profA.nom_complet || profA.identifiant || "Enseignant A",
    nouvelleClasseA: clB.nom,
    profB: profB.nom_complet || profB.identifiant || "Enseignant B",
    nouvelleClasseB: clA.nom
  };
}

async function modifierNomProfilDb(profilId, nouveauNom, nouveauTitre = null) {
  const nomPropre = String(nouveauNom || "").trim().replace(/\s+/g, " ");
  if (nomPropre.length < 2) {
    throw new Error("Le nom complet doit contenir au moins 2 caractères.");
  }
  const titrePropre = nouveauTitre !== null && nouveauTitre !== undefined
    ? (String(nouveauTitre).trim() || "M.")
    : null;
  const estServeurActif = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();

  let resultat = { ok: true, id: profilId, nom_complet: nomPropre, titre: titrePropre };
  if (estServeurActif && typeof supabaseClient !== "undefined") {
    // S'assurer que le jeton JWT est frais avant d'écrire dans Supabase
    if (typeof supabaseClient.verifierOuRafraichirSession === "function") {
      try { await supabaseClient.verifierOuRafraichirSession(); } catch (_) {}
    }

    let rpcOk = false;
    try {
      const { data, error } = await supabaseClient.rpc("modifier_nom_profil_ecole", {
        p_profil_id: profilId,
        p_nouveau_nom: nomPropre,
        p_nouveau_titre: titrePropre
      });
      if (!error && data && data.ok !== false) {
        resultat = { ...resultat, ...data };
        rpcOk = true;
      } else if (error) {
        const msg = String(error.message || "").toLowerCase();
        const code = String(error.code || "");
        const rpcAbsente = code === "42883" || code === "PGRST202" || msg.includes("could not find the function") || (msg.includes("modifier_nom_profil_ecole") && msg.includes("does not exist"));
        if (!rpcAbsente) throw error;
      }
    } catch (eRpc) {
      const msg = String(eRpc?.message || "").toLowerCase();
      const code = String(eRpc?.code || "");
      const rpcAbsente = code === "42883" || code === "PGRST202" || msg.includes("could not find the function") || (msg.includes("modifier_nom_profil_ecole") && msg.includes("does not exist"));
      if (!rpcAbsente) throw eRpc;
    }

    if (!rpcOk) {
      // Repli direct (valide pour soi-même, directeur et super_admin)
      const me = (typeof window !== "undefined" && window.MON_PROFIL_ACTIF) ? window.MON_PROFIL_ACTIF : null;
      if (me && me.role === "secretaire" && String(me.id) !== String(profilId)) {
        throw new Error("Pour permettre à la secrétaire de modifier le nom d'un enseignant, exécutez d'abord sql/33_titulaires_multiples_et_edition_noms.sql dans Supabase.");
      }
      const maj = { nom_complet: nomPropre };
      if (titrePropre !== null) maj.titre = titrePropre;
      const { data: rowsMaj, error: errUpd } = await supabaseClient
        .from("profiles")
        .update(maj)
        .eq("id", profilId)
        .select("id, nom_complet, titre");
      if (errUpd) throw errUpd;
      if (!Array.isArray(rowsMaj) || rowsMaj.length === 0) {
        throw new Error(
          "La modification n'a pas été enregistrée dans la base de données (session expirée ou droits insuffisants). " +
          "Veuillez vous reconnecter puis réessayer, ou exécuter sql/33_titulaires_multiples_et_edition_noms.sql dans Supabase."
        );
      }
      if (rowsMaj[0].nom_complet) resultat.nom_complet = rowsMaj[0].nom_complet;
      if (rowsMaj[0].titre !== undefined && rowsMaj[0].titre !== null) resultat.titre = rowsMaj[0].titre;

      const nomFinalDb = resultat.nom_complet || nomPropre;
      const titreFinalDb = resultat.titre !== null && resultat.titre !== undefined ? resultat.titre : titrePropre;
      try {
        const majCl1 = { enseignant_nom: nomFinalDb };
        if (titreFinalDb !== null) majCl1.enseignant_titre = titreFinalDb;
        await supabaseClient.from("classes").update(majCl1).eq("enseignant_id", profilId);
      } catch (_) {}
      try {
        const majCl2 = { enseignant_2_nom: nomFinalDb };
        if (titreFinalDb !== null) majCl2.enseignant_2_titre = titreFinalDb;
        await supabaseClient.from("classes").update(majCl2).eq("enseignant_2_id", profilId);
      } catch (_) {}
      try {
        const nomCompletAff = `${titreFinalDb || ""} ${nomFinalDb}`.trim();
        await supabaseClient.from("affectations_enseignants").update({ enseignant_nom: nomCompletAff }).eq("enseignant_id", profilId);
      } catch (_) {}
    }

    // Si l'utilisateur modifie son propre compte, aligner aussi user_metadata dans Supabase Auth
    try {
      const meAuth = (typeof window !== "undefined" && window.MON_PROFIL_ACTIF) ? window.MON_PROFIL_ACTIF : null;
      if (meAuth && String(meAuth.id) === String(profilId) && supabaseClient.realClient?.auth?.updateUser) {
        const metaMaj = { nom_complet: resultat.nom_complet || nomPropre };
        if (resultat.titre !== null && resultat.titre !== undefined) metaMaj.titre = resultat.titre;
        supabaseClient.realClient.auth.updateUser({ data: metaMaj }).then(() => {}).catch(() => {});
      }
    } catch (_) {}
  }

  const nomFinal = resultat.nom_complet || nomPropre;
  const titreFinal = (resultat.titre !== null && resultat.titre !== undefined) ? resultat.titre : titrePropre;

  // Synchroniser le cache local (IndexedDB)
  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  if (store) {
    let mod = false;
    if (Array.isArray(store.profiles)) {
      const pLoc = store.profiles.find(p => String(p.id) === String(profilId));
      if (pLoc) {
        pLoc.nom_complet = nomFinal;
        if (titreFinal !== null) pLoc.titre = titreFinal;
        mod = true;
      }
    }
    if (Array.isArray(store.classes)) {
      store.classes.forEach(cl => {
        if (String(cl.enseignant_id || "") === String(profilId)) {
          cl.enseignant_nom = nomFinal;
          if (titreFinal !== null) cl.enseignant_titre = titreFinal;
          mod = true;
        }
        if (String(cl.enseignant_2_id || "") === String(profilId)) {
          cl.enseignant_2_nom = nomFinal;
          if (titreFinal !== null) cl.enseignant_2_titre = titreFinal;
          mod = true;
        }
      });
    }
    if (Array.isArray(store.affectations_enseignants)) {
      const nomAff = `${titreFinal || ""} ${nomFinal}`.trim();
      store.affectations_enseignants.forEach(a => {
        if (String(a.enseignant_id || "") === String(profilId)) {
          a.enseignant_nom = nomAff;
          mod = true;
        }
      });
    }
    if (mod && typeof saveLocalStore === "function") saveLocalStore(store);
  }

  // Synchroniser la session active en localStorage pour que l'actualisation conserve immédiatement le nouveau nom
  if (typeof localStorage !== "undefined") {
    ["SAH_ACTIVE_USER_PROFILE", "SAH_PROFIL_SESSION"].forEach(cle => {
      try {
        const brut = localStorage.getItem(cle);
        if (!brut) return;
        const pSess = JSON.parse(brut);
        if (pSess && String(pSess.id) === String(profilId)) {
          pSess.nom_complet = nomFinal;
          if (titreFinal !== null) pSess.titre = titreFinal;
          localStorage.setItem(cle, JSON.stringify(pSess));
        }
      } catch (_) {}
    });
  }

  if (typeof window !== "undefined" && window.MON_PROFIL_ACTIF && String(window.MON_PROFIL_ACTIF.id) === String(profilId)) {
    window.MON_PROFIL_ACTIF.nom_complet = nomFinal;
    if (titreFinal !== null) window.MON_PROFIL_ACTIF.titre = titreFinal;
    if (typeof window.rafraichirNomProfilSidebar === "function") {
      window.rafraichirNomProfilSidebar(nomFinal, titreFinal !== null ? titreFinal : window.MON_PROFIL_ACTIF.titre);
    }
  }
  return { ...resultat, nom_complet: nomFinal, titre: titreFinal };
}

if (typeof window !== "undefined") {
  window.chargerCompositionsBouclees = chargerCompositionsBouclees;
  window.estCompositionBouclee = estCompositionBouclee;
  window.definirBouclageComposition = definirBouclageComposition;
  window.enregistrerActiviteUtilisateur = enregistrerActiviteUtilisateur;
  window.listerActivitesCreateur = listerActivitesCreateur;
  window.estCycleMonoTitulaireSah = estCycleMonoTitulaireSah;
  window.detecterCycleClasseSah = detecterCycleClasseSah;
  window.libelleCycleSah = libelleCycleSah;
  window.listerEnseignantsEcole = listerEnseignantsEcole;
  window.listerAffectationsEnseignants = listerAffectationsEnseignants;
  window.listerMesAffectationsEnseignant = listerMesAffectationsEnseignant;
  window.enregistrerAffectationEnseignant = enregistrerAffectationEnseignant;
  window.enregistrerLotAffectationsEnseignant = enregistrerLotAffectationsEnseignant;
  window.modifierAffectationEnseignant = modifierAffectationEnseignant;
  window.supprimerAffectationEnseignant = supprimerAffectationEnseignant;
  window.verifierDroitAffectationSaisie = verifierDroitAffectationSaisie;
  window.changerClasseEnseignantAvecSync = changerClasseEnseignantAvecSync;
  window.permuterDeuxEnseignantsDb = permuterDeuxEnseignantsDb;
  window.assignerTitulairesClasseDb = assignerTitulairesClasseDb;
  window.modifierNomProfilDb = modifierNomProfilDb;
}
