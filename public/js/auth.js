// ============================================================
//  AUTHENTIFICATION ET GESTION DES PROFILS SAH
// ============================================================

const SAH_PROFIL_SESSION_KEY = "SAH_ACTIVE_USER_PROFILE";

/**
 * Nettoie toutes les traces d'anciennes sessions
 */
function purgerSessionLocale() {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(SAH_PROFIL_SESSION_KEY);
      localStorage.removeItem("SAH_ACTIVE_USER_PROFILE");
      localStorage.removeItem("vue_superadmin_ecole_id");
      localStorage.removeItem("SAH_ECOLE_ACTIVE_ID");
      localStorage.removeItem("SAH_ECOLE_ACTIVE_NOM");

      // Nettoyer uniquement les clés de jetons Supabase Auth
      const cles = Object.keys(localStorage);
      cles.forEach(k => {
        if (k.startsWith("sb-") && (k.endsWith("-auth-token") || k.includes("auth"))) {
          localStorage.removeItem(k);
        }
      });
    }
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.clear();
    }
    if (typeof window !== "undefined") {
      window.ECOLE_ACTIVE_CONFIG = null;
    }
  } catch (_) {}
}

/**
 * Fonction de normalisation des identifiants et chaînes de recherche
 */
function normaliserChaineAuth(str) {
  if (!str) return "";
  return String(str).toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Détermine si un profil correspond à la saisie de l'utilisateur
 */
function correspondProfil(profil, saisie, targetEmail) {
  if (!profil || typeof saisie !== "string" || !saisie || /\s/.test(saisie)) return false;
  const sMin = saisie.toLowerCase();

  // 1. Si l'utilisateur saisit une adresse e-mail, correspondance stricte sur l'e-mail uniquement
  if (sMin.includes("@")) {
    const emMin = profil.email ? String(profil.email).trim().toLowerCase() : "";
    if (!emMin) return false;
    return emMin === sMin || (Boolean(targetEmail) && emMin === String(targetEmail).toLowerCase());
  }

  // 2. Cas particulier exact du fondateur avec son identifiant court
  if (sMin === "honore" && String(profil.email || "").trim().toLowerCase() === "honoreagbodo@gmail.com") {
    return true;
  }

  // 3. Sinon, correspondance stricte et exacte sur l'identifiant (sans suppression d'espaces ni nom complet)
  if (profil.identifiant) {
    const idMin = String(profil.identifiant).trim().toLowerCase();
    if (idMin === sMin) return true;
  }

  // 4. Rétrocompatibilité stricte pour anciens comptes sans champ identifiant (email interne exact uniquement)
  if (!profil.identifiant && profil.email) {
    const emMin = String(profil.email).trim().toLowerCase();
    if (emMin === sMin + "@sah-ecole.local") return true;
  }

  return false;
}

function _nettoyerProfilSession(p) {
  if (!p || typeof p !== "object") return p;
  if (typeof nettoyerObjetProfilPublic === "function") return nettoyerObjetProfilPublic(p);
  const c = { ...p };
  delete c.mot_de_passe;
  delete c.password;
  return c;
}

/**
 * Connexion à la plateforme :
 * - La sélection de l'école est STRICTEMENT OBLIGATOIRE pour tous les comptes.
 * - Tout utilisateur non super_admin est strictement verrouillé sur son établissement.
 * - Vérification cryptographique des mots de passe (PBKDF2 / Supabase Auth) sans mot de passe maître.
 */
async function seConnecter(emailOuIdentifiant, motDePasse, ecoleId = null) {
  const rawSaisie = String(emailOuIdentifiant ?? "");
  const mdp = String(motDePasse ?? "");

  if (!rawSaisie || !mdp) {
    throw new Error("Veuillez renseigner votre identifiant et votre mot de passe.");
  }
  if (/\s/.test(rawSaisie)) {
    throw new Error("Nom d'utilisateur ou mot de passe incorrect. L'identifiant ne doit contenir aucun espace.");
  }

  const saisie = rawSaisie;
  const saisieMin = saisie.toLowerCase();
  const estSaisieEmail = saisieMin.includes("@");
  const isStrictSuperAdminEmail = (
    saisieMin === "honoreagbodo@gmail.com" ||
    saisieMin === "honore"
  );
  const targetEmail = isStrictSuperAdminEmail
    ? "honoreagbodo@gmail.com"
    : (estSaisieEmail ? saisieMin : (saisieMin + "@sah-ecole.local"));

  // 1. RÈGLE : SÉLECTION OU RÉCUPÉRATION DE L'ÉCOLE (aucune école imposée pour le créateur)
  let ecoleSelectionnee = (ecoleId && ecoleId !== "super_admin_direct" && ecoleId !== "toutes" && ecoleId !== "null")
    ? String(ecoleId).trim()
    : null;

  if (!isStrictSuperAdminEmail) {
    if (!ecoleSelectionnee) {
      try {
        const activeId = typeof localStorage !== "undefined" ? localStorage.getItem("SAH_ECOLE_ACTIVE_ID") : null;
        if (activeId && activeId !== "toutes" && activeId !== "null") {
          ecoleSelectionnee = activeId;
        } else {
          const store = typeof getLocalStore === "function" ? getLocalStore() : null;
          if (store && Array.isArray(store.ecoles) && store.ecoles.length > 0) {
            ecoleSelectionnee = store.ecoles[0].id;
          }
        }
      } catch (_) {}
    }

    if (!ecoleSelectionnee) {
      throw new Error("Veuillez sélectionner votre établissement scolaire dans la liste.");
    }
  } else if (ecoleSelectionnee === "00000000-0000-4000-a000-000000000001" && !ecoleId) {
    ecoleSelectionnee = null;
  }

  // Déconnexion préventive terminée avant la nouvelle authentification
  try {
    if (typeof supabaseClient !== "undefined" && supabaseClient.auth) {
      await supabaseClient.auth.signOut().catch(() => {});
    }
  } catch (_) {}
  purgerSessionLocale();

  // 2. RÉCUPÉRATION EN LIGNE DE L'ÉCOLE CHOISIE (toujours prioritaire sur le cache local)
  let ecoleChoisie = null;
  const estConnecteServeurEcole = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  if (ecoleSelectionnee) {
    if (estConnecteServeurEcole) {
      try {
        const { data: ecDb } = await supabaseClient.from("ecoles").select("*").eq("id", ecoleSelectionnee).maybeSingle();
        if (ecDb) ecoleChoisie = ecDb;
      } catch (_) {}
    }

    if (!ecoleChoisie) {
      try {
        if (typeof localStorage !== "undefined") {
          const cacheEc = localStorage.getItem("SAH_ECOLE_" + ecoleSelectionnee);
          if (cacheEc) ecoleChoisie = JSON.parse(cacheEc);
          if (!ecoleChoisie) {
            const ecolesCache = JSON.parse(localStorage.getItem("SAH_ECOLES_CACHE") || "[]");
            ecoleChoisie = ecolesCache.find(e => e && String(e.id) === String(ecoleSelectionnee));
          }
        }
        if (!ecoleChoisie && typeof window !== "undefined" && Array.isArray(window.SAH_ECOLES_CACHE)) {
          ecoleChoisie = window.SAH_ECOLES_CACHE.find(e => e && String(e.id) === String(ecoleSelectionnee));
        }
      } catch (_) {}
    }

    if (!ecoleChoisie) {
      ecoleChoisie = {
        id: ecoleSelectionnee,
        nom: "ÉTABLISSEMENT SCOLAIRE",
        lieu: "",
        devise: "Discipline - Travail - Succès"
      };
    }

    if (typeof normaliserEcole === "function") {
      ecoleChoisie = normaliserEcole(ecoleChoisie, ecoleSelectionnee);
    }

    try {
      localStorage.setItem("SAH_ECOLE_" + ecoleSelectionnee, JSON.stringify(ecoleChoisie));
      if (typeof getAbonnementEcole === "function") {
        const aboReel = getAbonnementEcole(ecoleChoisie);
        localStorage.setItem("SAH_ABONNEMENT_" + ecoleSelectionnee, JSON.stringify(aboReel));
      }
    } catch (_) {}
  }

  const nomPropreEcole = ecoleChoisie
    ? (typeof extraireNomEcole === "function" ? extraireNomEcole(ecoleChoisie, "ÉTABLISSEMENT SCOLAIRE") : (ecoleChoisie.nom || "ÉTABLISSEMENT SCOLAIRE"))
    : "Réseau Scolaire Global (Fondateur)";

  // 3. RECHERCHE CIBLÉE DU PROFIL (Supabase prioritaire quand connecté, cache local uniquement hors-ligne)
  let profilTrouve = null;

  if (estConnecteServeurEcole) {
    if (!estSaisieEmail) {
      try {
        const { data: dbByIdent } = await supabaseClient.from("profiles")
          .select("*")
          .eq("identifiant", saisieMin)
          .maybeSingle();
        if (dbByIdent && correspondProfil(dbByIdent, saisie, targetEmail)) {
          profilTrouve = dbByIdent;
        }
      } catch (_) {}
    } else {
      try {
        const { data: dbByEmail } = await supabaseClient.from("profiles")
          .select("*")
          .eq("email", saisieMin)
          .maybeSingle();
        if (dbByEmail && correspondProfil(dbByEmail, saisie, targetEmail)) {
          profilTrouve = dbByEmail;
        }
      } catch (_) {}
    }

    if (!profilTrouve && typeof supabaseClient.rpc === "function") {
      try {
        const emailLookup = isStrictSuperAdminEmail ? "honoreagbodo@gmail.com" : saisieMin;
        const { data: rpcMatch } = await supabaseClient.rpc("rechercher_profil_connexion", { p_email: emailLookup });
        const rec = Array.isArray(rpcMatch) ? rpcMatch[0] : rpcMatch;
        if (rec && rec.id && correspondProfil(rec, saisie, targetEmail)) {
          profilTrouve = { ...rec, mot_de_passe: "" };
          if (rec.a_mot_de_passe === true) profilTrouve._aMotDePasseServeur = true;
        }
      } catch (_) {}
    }
  } else {
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    if (store && Array.isArray(store.profiles)) {
      profilTrouve = store.profiles.find(p => correspondProfil(p, saisie, targetEmail));
    }
  }

  const isSuperAdminAccount = Boolean(
    isStrictSuperAdminEmail ||
    (profilTrouve && String(profilTrouve.email || "").toLowerCase() === "honoreagbodo@gmail.com")
  );

  // Vérification d'appartenance stricte à l'établissement avant authentification
  if (profilTrouve && profilTrouve.ecole_id && !isSuperAdminAccount) {
    if (String(profilTrouve.ecole_id) !== String(ecoleSelectionnee)) {
      throw new Error("Nom d'utilisateur ou mot de passe incorrect.");
    }
  }

  // 4. VÉRIFICATION CRYPTOGRAPHIQUE DU MOT DE PASSE
  let motDePasseValide = false;
  let authUser = null;
  let authErreurCode = null;
  let mdpHacheCourant = (profilTrouve && profilTrouve.mot_de_passe && typeof isHashMotDePasse === "function" && isHashMotDePasse(profilTrouve.mot_de_passe))
    ? profilTrouve.mot_de_passe
    : "";

  if (profilTrouve && profilTrouve.mot_de_passe) {
    const estAncienNonHacheCreateur = isStrictSuperAdminEmail && (!isHashMotDePasse || !isHashMotDePasse(profilTrouve.mot_de_passe));
    if (!estAncienNonHacheCreateur) {
      const ok = typeof verifierMotDePasseHash === "function"
        ? await verifierMotDePasseHash(mdp, profilTrouve.mot_de_passe)
        : false;
      if (ok) {
        motDePasseValide = true;
        if (typeof hacherMotDePasse === "function" && (!isHashMotDePasse || !isHashMotDePasse(profilTrouve.mot_de_passe))) {
          try { mdpHacheCourant = await hacherMotDePasse(mdp); } catch (_) {}
        } else {
          mdpHacheCourant = profilTrouve.mot_de_passe;
        }
      } else {
        authErreurCode = "WRONG_PASSWORD";
      }
    }
  }

  // Tentative Supabase Auth réelle (TOUJOURS exécutée si connecté à Supabase pour garantir le JWT auth.uid() pour RLS)
  const candidatsEmail = [];
  if (isStrictSuperAdminEmail) {
    candidatsEmail.push("honoreagbodo@gmail.com");
  } else if (estSaisieEmail) {
    if (profilTrouve?.email) {
      const pEm = String(profilTrouve.email).trim().toLowerCase();
      if (pEm === saisieMin) candidatsEmail.push(pEm);
    } else {
      candidatsEmail.push(saisieMin);
    }
  } else {
    if (profilTrouve?.email) {
      candidatsEmail.push(String(profilTrouve.email).trim().toLowerCase());
    } else if (/^[a-z0-9._-]+$/i.test(saisieMin)) {
      candidatsEmail.push(saisieMin + "@sah-ecole.local");
    }
  }

  const estConnecteServeur = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  if (estConnecteServeur && supabaseClient.realClient) {
    let erreurReseauServeur = false;
    let erreurAuthExplicite = false;
    for (const emailTest of candidatsEmail) {
      try {
        const resReal = await supabaseClient.realClient.auth.signInWithPassword({
          email: emailTest,
          password: mdp
        });
        if (!resReal.error && resReal.data?.user) {
          authUser = resReal.data.user;
          motDePasseValide = true;
          authErreurCode = null;
          if (typeof setLocalSession === "function") {
            try { setLocalSession(authUser); } catch (_) {}
          }
          if (typeof hacherMotDePasse === "function") {
            try { mdpHacheCourant = await hacherMotDePasse(mdp); } catch (_) {}
          }
          break;
        }
        if (resReal.error?.message) {
          const msgLow = resReal.error.message.toLowerCase();
          if (msgLow.includes("email not confirmed")) {
            throw new Error("Votre adresse e-mail n'est pas encore confirmée. Cliquez sur le lien reçu dans votre boîte mail puis réessayez.");
          }
          if (msgLow.includes("invalid login") || msgLow.includes("invalid credentials")) {
            erreurAuthExplicite = true;
          }
        }
      } catch (errReal) {
        if (errReal?.message && errReal.message.includes("confirmée")) throw errReal;
        erreurReseauServeur = true;
      }
    }
    // En ligne, toute session doit être validée par Supabase Auth : aucun accès local sans JWT si refus serveur ou absence de candidat valide
    if (!authUser && !erreurReseauServeur && (erreurAuthExplicite || candidatsEmail.length === 0)) {
      motDePasseValide = false;
    }
  } else if (!motDePasseValide) {
    for (const emailTest of candidatsEmail) {
      try {
        if (authErreurCode !== "WRONG_PASSWORD") {
          const { data: authData, error: authErr } = await supabaseClient.auth.signInWithPassword({
            email: emailTest,
            password: mdp
          });
          if (!authErr && authData?.user) {
            authUser = authData.user;
            motDePasseValide = true;
            if (!mdpHacheCourant && typeof hacherMotDePasse === "function") {
              try { mdpHacheCourant = await hacherMotDePasse(mdp); } catch (_) {}
            }
            break;
          }
          if (authErr?.code === "WRONG_PASSWORD") authErreurCode = "WRONG_PASSWORD";
          else if (authErr?.code === "EMAIL_NON_ASSOCIE") authErreurCode = "EMAIL_NON_ASSOCIE";
        }
      } catch (_) {}
    }
  }

  if (!motDePasseValide) {
    throw new Error("Nom d'utilisateur ou mot de passe incorrect.");
  }

  // Re-vérifier l'isolation multi-école après résolution authUser
  const ecoleProfilExistant = profilTrouve?.ecole_id || authUser?.user_metadata?.ecole_id || null;
  if (ecoleProfilExistant && !isSuperAdminAccount && String(ecoleProfilExistant) !== String(ecoleSelectionnee)) {
    try {
      if (typeof supabaseClient !== "undefined" && supabaseClient.auth) {
        await supabaseClient.auth.signOut().catch(() => {});
      }
    } catch (_) {}
    throw new Error("Nom d'utilisateur ou mot de passe incorrect.");
  }

  // 5. CONSTRUCTION DU PROFIL UTILISATEUR SÉCURISÉ (SANS MOT DE PASSE EN SESSION)
  const finalUserId = authUser?.id || profilTrouve?.id || (isSuperAdminAccount ? "a0000000-0000-4000-a000-000000000001" : (typeof genererUUID === "function" ? genererUUID() : "usr-" + Date.now()));
  const finalEmail = (authUser?.email || profilTrouve?.email || (isSuperAdminAccount ? "honoreagbodo@gmail.com" : targetEmail)).toLowerCase();
  const isFinalSuper = (finalEmail === "honoreagbodo@gmail.com");
  let finalRole = isFinalSuper ? "super_admin" : (profilTrouve?.role || authUser?.user_metadata?.role || "en_attente");
  if (!isFinalSuper && finalRole === "super_admin") finalRole = "en_attente";
  const finalNom = profilTrouve?.nom_complet || authUser?.user_metadata?.nom_complet || (isFinalSuper ? "HONORÉ AGBODO" : saisie);
  const finalIdentifiant = isFinalSuper ? "honore" : (profilTrouve?.identifiant || authUser?.user_metadata?.identifiant || saisieMin.split("@")[0]);
  const finalTitre = profilTrouve?.titre || authUser?.user_metadata?.titre || "M.";
  const finalTelephone = profilTrouve?.telephone || authUser?.user_metadata?.telephone || "";
  const finalClasseId = isFinalSuper ? null : (profilTrouve?.classe_id || authUser?.user_metadata?.classe_id || null);
  const finalMatiere = isFinalSuper ? null : (profilTrouve?.matiere || authUser?.user_metadata?.matiere || null);
  const finalEcoleId = isFinalSuper ? (ecoleSelectionnee || null) : (ecoleProfilExistant || ecoleSelectionnee);

  const profilFinal = {
    id: finalUserId,
    email: finalEmail,
    identifiant: finalIdentifiant,
    nom_complet: finalNom,
    role: finalRole,
    demande_role: isFinalSuper ? "super_admin" : (profilTrouve?.demande_role || finalRole),
    titre: finalTitre,
    telephone: finalTelephone,
    ecole_id: finalEcoleId,
    classe_id: finalClasseId,
    matiere: finalMatiere,
    ecoles: ecoleChoisie
  };

  // 6. PERSISTANCE EN SESSION LOCALE (JAMAIS DE MOT DE PASSE EN CLAIR)
  try {
    const profilSessionPropre = _nettoyerProfilSession(profilFinal);
    localStorage.setItem(SAH_PROFIL_SESSION_KEY, JSON.stringify(profilSessionPropre));
    localStorage.setItem("SAH_ACTIVE_USER_PROFILE", JSON.stringify(profilSessionPropre));
    if (finalEcoleId) {
      localStorage.setItem("SAH_ECOLE_ACTIVE_ID", finalEcoleId);
      localStorage.setItem("SAH_ECOLE_ACTIVE_NOM", nomPropreEcole);
      localStorage.setItem("vue_superadmin_ecole_id", finalEcoleId);
      if (ecoleChoisie) {
        localStorage.setItem("SAH_ECOLE_" + finalEcoleId, JSON.stringify(ecoleChoisie));
      }
    } else {
      localStorage.removeItem("SAH_ECOLE_ACTIVE_ID");
      localStorage.setItem("SAH_ECOLE_ACTIVE_NOM", "Réseau Scolaire Global (Fondateur)");
      localStorage.setItem("vue_superadmin_ecole_id", "toutes");
    }
  } catch (_) {}

  // Synchronisation du store local (avec empreinte hachée uniquement)
  try {
    const sStore = typeof getLocalStore === "function" ? getLocalStore() : null;
    if (sStore) {
      if (!Array.isArray(sStore.profiles)) sStore.profiles = [];
      const sIdx = sStore.profiles.findIndex(p => p.id === profilFinal.id || (p.email && p.email.toLowerCase() === profilFinal.email));
      const storeRec = { ...profilFinal };
      if (mdpHacheCourant) storeRec.mot_de_passe = mdpHacheCourant;
      if (sIdx >= 0) sStore.profiles[sIdx] = { ...sStore.profiles[sIdx], ...storeRec };
      else sStore.profiles.push(storeRec);
      if (typeof saveLocalStore === "function") saveLocalStore(sStore);
    }
  } catch (_) {}

  // Synchronisation Supabase (immédiate pour le Créateur pour garantir mon_role(), en arrière-plan sinon)
  try {
    const dbPayload = {
      id: profilFinal.id,
      email: profilFinal.email,
      identifiant: profilFinal.identifiant,
      nom_complet: profilFinal.nom_complet,
      role: profilFinal.role,
      demande_role: profilFinal.demande_role,
      ecole_id: isFinalSuper ? null : finalEcoleId,
      classe_id: profilFinal.classe_id,
      matiere: profilFinal.matiere,
      telephone: profilFinal.telephone,
      titre: profilFinal.titre
    };
    if (mdpHacheCourant) dbPayload.mot_de_passe = mdpHacheCourant;
    if (isFinalSuper && authUser?.id) {
      await supabaseClient.from("profiles").upsert(dbPayload).catch(() => {});
    } else {
      supabaseClient.from("profiles").upsert(dbPayload).then(() => {}).catch(() => {});
    }
  } catch (_) {}

  try {
    if (typeof enregistrerActiviteUtilisateur === "function") {
      await Promise.race([
        enregistrerActiviteUtilisateur({
          actionCode: "connexion",
          actionLabel: "S'est connecté à la plateforme",
          page: "connexion.html",
          details: finalEcoleId ? (`Établissement : ${nomPropreEcole}`) : "Accès global Fondateur",
          profil: profilFinal,
          ecole: ecoleChoisie,
          ecoleIdOverride: finalEcoleId || null
        }),
        new Promise(resolve => setTimeout(resolve, 1200))
      ]);
    }
  } catch (_) {}

  return profilFinal;
}

/**
 * Déconnexion complète de l'application
 */
async function seDeconnecter() {
  try {
    if (typeof supabaseClient !== "undefined" && supabaseClient.auth) {
      await supabaseClient.auth.signOut();
    }
  } catch (e) {
    console.warn("Notice déconnexion:", e);
  }
  purgerSessionLocale();

  window.location.href = "connexion.html";
}

/**
 * Récupère le profil complet de l'utilisateur connecté :
 * - Garantit que seul honoreagbodo@gmail.com a le rôle super_admin
 * - Aucune inférence de rôle par motif d'adresse e-mail
 * - Ne retourne jamais le mot de passe ou son empreinte
 */
let _promesseProfilEnCours = null;

async function _synchroniserProfilDepuisServeur(profilStocke) {
  let fusion = { ...profilStocke };
  try {
    const reqTimeout = (prom) => Promise.race([
      prom,
      new Promise(resolve => setTimeout(() => resolve(null), 3500))
    ]);

    const resDb = await reqTimeout(
      supabaseClient.from("profiles")
        .select("id, email, identifiant, nom_complet, role, demande_role, titre, telephone, ecole_id, classe_id, matiere, created_at")
        .eq("id", profilStocke.id)
        .maybeSingle()
    );
    const safeDb = resDb?.data ? _nettoyerProfilSession(resDb.data) : null;
    if (safeDb) {
      fusion = { ...profilStocke, ...safeDb };
    }

    const estSuper = String(fusion.email || "").toLowerCase() === "honoreagbodo@gmail.com";
    if (fusion.role === "super_admin" && !estSuper) {
      fusion.role = "en_attente";
    }
    if (estSuper) {
      const rawVue = typeof localStorage !== "undefined" ? (localStorage.getItem("vue_superadmin_ecole_id") || localStorage.getItem("SAH_ECOLE_ACTIVE_ID")) : null;
      const ecolePiloteId = (rawVue && rawVue !== "toutes" && rawVue !== "null" && rawVue !== "undefined") ? rawVue : null;
      fusion.role = "super_admin";
      fusion.demande_role = "super_admin";
      fusion.ecole_id = ecolePiloteId;
      if (!ecolePiloteId) fusion.ecoles = null;
      if (!safeDb || safeDb.role !== "super_admin" || safeDb.ecole_id) {
        try {
          supabaseClient.from("profiles").upsert({
            id: profilStocke.id,
            email: "honoreagbodo@gmail.com",
            identifiant: "honore",
            nom_complet: fusion.nom_complet || "HONORÉ AGBODO",
            role: "super_admin",
            demande_role: "super_admin",
            ecole_id: null
          }).then(() => {}).catch(() => {});
        } catch (_) {}
      }
    }

    if (fusion.ecole_id) {
      const resEc = await reqTimeout(
        supabaseClient.from("ecoles").select("*").eq("id", fusion.ecole_id).maybeSingle()
      );
      if (resEc?.data) {
        fusion.ecoles = typeof normaliserEcole === "function" ? normaliserEcole(resEc.data, fusion.ecole_id) : resEc.data;
        if (typeof window !== "undefined") window.ECOLE_ACTIVE_CONFIG = fusion.ecoles;
        try {
          localStorage.setItem("SAH_ECOLE_" + fusion.ecole_id, JSON.stringify(fusion.ecoles));
          if (typeof getAbonnementEcole === "function") {
            localStorage.setItem("SAH_ABONNEMENT_" + fusion.ecole_id, JSON.stringify(getAbonnementEcole(fusion.ecoles)));
          }
          if (fusion.ecoles.bareme_config) {
            const bStr = typeof fusion.ecoles.bareme_config === "string" ? fusion.ecoles.bareme_config : JSON.stringify(fusion.ecoles.bareme_config);
            localStorage.setItem("SAH_BAREME_CONFIG", bStr);
            localStorage.setItem("SAH_BAREME_CONFIG_" + fusion.ecole_id, bStr);
          }
          const nomPropre = typeof extraireNomEcole === "function" ? extraireNomEcole(fusion.ecoles, "ÉTABLISSEMENT SCOLAIRE") : (fusion.ecoles.nom || "ÉTABLISSEMENT SCOLAIRE");
          if (nomPropre && nomPropre !== "undefined" && !nomPropre.toLowerCase().startsWith("undefined")) {
            localStorage.setItem("SAH_ECOLE_ACTIVE_NOM", nomPropre);
          }
        } catch (_) {}
        if (typeof window !== "undefined" && typeof window.rafraichirBadgeAbonnementSidebar === "function") {
          window.rafraichirBadgeAbonnementSidebar(fusion.ecoles);
        }
      }
    }

    if (fusion.classe_id) {
      const resCl = await reqTimeout(
        supabaseClient.from("classes").select("id, nom, niveau_base, annee_scolaire").eq("id", fusion.classe_id).maybeSingle()
      );
      if (resCl?.data) fusion.classes = resCl.data;
    }

    const cleanFusion = _nettoyerProfilSession(fusion);
    try {
      localStorage.setItem(SAH_PROFIL_SESSION_KEY, JSON.stringify(cleanFusion));
      localStorage.setItem("SAH_ACTIVE_USER_PROFILE", JSON.stringify(cleanFusion));
    } catch (_) {}
    return cleanFusion;
  } catch (_) {
    return fusion;
  }
}

async function getMonProfil(options = {}) {
  if (_promesseProfilEnCours && !options?.forcer) {
    return await _promesseProfilEnCours;
  }

  const executer = async () => {
    try {
      const sessionLocale = localStorage.getItem(SAH_PROFIL_SESSION_KEY);
      if (sessionLocale) {
        const profilStocke = _nettoyerProfilSession(JSON.parse(sessionLocale));
        if (profilStocke && profilStocke.id) {
          const emailStocke = String(profilStocke.email || "").toLowerCase();
          if (profilStocke.role === "super_admin" && emailStocke !== "honoreagbodo@gmail.com") {
            profilStocke.role = "en_attente";
          }

          const estConnecteServeur = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
          const estSuper = (profilStocke.role === "super_admin" || emailStocke === "honoreagbodo@gmail.com");

          if (estConnecteServeur && supabaseClient.realClient) {
            // Vérifier / rafraîchir le JWT Auth pour TOUS les comptes (corrige JWT expired + décalage horloge PC)
            try {
              const realSess = typeof supabaseClient.verifierOuRafraichirSession === "function"
                ? await supabaseClient.verifierOuRafraichirSession()
                : (await supabaseClient.realClient.auth.getSession())?.data?.session;
              const realUser = realSess?.user || null;

              if (estSuper && !realUser) {
                purgerSessionLocale();
                return null;
              }
              if (realUser?.id && profilStocke.id !== realUser.id) {
                profilStocke.id = realUser.id;
                const majLocal = _nettoyerProfilSession(profilStocke);
                localStorage.setItem(SAH_PROFIL_SESSION_KEY, JSON.stringify(majLocal));
                localStorage.setItem("SAH_ACTIVE_USER_PROFILE", JSON.stringify(majLocal));
              }
            } catch (_) {}

            // Toujours synchroniser profil & école avec Supabase avant de rendre la page
            return await _synchroniserProfilDepuisServeur(profilStocke);
          }

          return profilStocke;
        }
      }
    } catch (_) {}
    return null;
  };

  _promesseProfilEnCours = executer().finally(() => {
    setTimeout(() => { _promesseProfilEnCours = null; }, 250);
  });

  const profilDepuisCacheSync = await _promesseProfilEnCours;
  if (profilDepuisCacheSync) return profilDepuisCacheSync;

  let user = null;
  try {
    const res = await supabaseClient.auth.getUser();
    user = res.data?.user;
  } catch (_) {}

  if (!user) return null;

  let data = null;
  try {
    const resP = await supabaseClient.from("profiles").select("id, email, identifiant, nom_complet, role, demande_role, titre, telephone, ecole_id, classe_id, matiere, created_at").eq("id", user.id).maybeSingle();
    data = resP?.data;
  } catch (_) {}
  if (!data) {
    try {
      const resP2 = await supabaseClient.from("profiles").select("*, ecoles(*), classes(*)").eq("id", user.id).maybeSingle();
      data = resP2?.data;
    } catch (_) {}
  }

  if (data) {
    data = _nettoyerProfilSession(data);
    if (Array.isArray(data.ecoles)) data.ecoles = data.ecoles[0] || null;
    if (Array.isArray(data.classes)) data.classes = data.classes[0] || null;
  }

  const userEmail = (user.email || "").toLowerCase();
  const isSuperAdmin = (userEmail === "honoreagbodo@gmail.com");

  // Détermination stricte du rôle (moindre privilège : jamais d'inférence via l'e-mail)
  let roleDetermine = data?.role || null;
  if (isSuperAdmin) {
    roleDetermine = "super_admin";
  } else {
    if (roleDetermine === "super_admin") roleDetermine = "en_attente";
    if (!roleDetermine) {
      const metaRole = user.user_metadata?.role;
      // On n'accepte pas l'auto-élévation ; seul un profil sans rôle reste en attente sauf s'il est fondateur/enregistré
      roleDetermine = (metaRole && metaRole !== "super_admin") ? metaRole : "en_attente";
    }
  }

  if (!data) {
    if (isSuperAdmin) {
      const nouv = {
        id: user.id,
        role: "super_admin",
        demande_role: "super_admin",
        nom_complet: user.user_metadata?.nom_complet || "HONORÉ AGBODO",
        titre: user.user_metadata?.titre || "M.",
        telephone: user.user_metadata?.telephone || "",
        ecole_id: null,
        classe_id: null,
        matiere: null,
        identifiant: "honore"
      };
      try {
        await supabaseClient.from("profiles").upsert(nouv);
        data = nouv;
      } catch (_) {
        data = nouv;
      }
    } else {
      const nouv = {
        id: user.id,
        role: roleDetermine,
        demande_role: user.user_metadata?.demande_role || roleDetermine,
        nom_complet: user.user_metadata?.nom_complet || userEmail.split("@")[0].toUpperCase(),
        titre: user.user_metadata?.titre || "M.",
        telephone: user.user_metadata?.telephone || "",
        ecole_id: user.user_metadata?.ecole_id || null,
        classe_id: user.user_metadata?.classe_id || null,
        matiere: user.user_metadata?.matiere || null,
        identifiant: user.user_metadata?.identifiant || userEmail.split("@")[0]
      };
      try {
        await supabaseClient.from("profiles").upsert(nouv);
        data = nouv;
      } catch (_) {
        data = nouv;
      }
    }
  } else {
    const prevRoleDb = data.role;
    const prevEcoleDb = data.ecole_id;
    data.role = roleDetermine;
    if (isSuperAdmin && (prevRoleDb !== "super_admin" || prevEcoleDb)) {
      data.role = "super_admin";
      data.demande_role = "super_admin";
      data.ecole_id = null;
      try {
        await supabaseClient.from("profiles").update({ role: "super_admin", demande_role: "super_admin", ecole_id: null }).eq("id", user.id);
      } catch (_) {}
    }
  }

  // ─── GESTION STRICTE DE L'ÉCOLE (AUCUNE RELOCALISATION ARBITRAIRE) ───
  if (!isSuperAdmin) {
    if (!data.ecole_id) {
      data._ecoleManquante = true;
    } else {
      if (data.ecoles) {
        data.ecoles = typeof normaliserEcole === "function" ? normaliserEcole(data.ecoles, data.ecole_id) : data.ecoles;
      }
      if (!data.ecoles || !data.ecoles.nom || data.ecoles.nom === "undefined" || !data.ecoles.devise) {
        try {
          const ecData = typeof getEcoleById === "function" ? await getEcoleById(data.ecole_id) : (await supabaseClient.from("ecoles").select("*").eq("id", data.ecole_id).single())?.data;
          if (ecData) data.ecoles = typeof normaliserEcole === "function" ? normaliserEcole(ecData, data.ecole_id) : ecData;
        } catch (_) {}
      }
    }
  } else {
    const rawVue = typeof localStorage !== "undefined" ? (localStorage.getItem("vue_superadmin_ecole_id") || localStorage.getItem("SAH_ECOLE_ACTIVE_ID")) : null;
    const ecolePiloteId = (rawVue && rawVue !== "toutes" && rawVue !== "null" && rawVue !== "undefined") ? rawVue : (data.ecole_id || null);
    if (ecolePiloteId) {
      if (!data.ecoles || !data.ecoles.nom || data.ecoles.nom === "undefined" || !data.ecoles.devise) {
        try {
          const ecData = typeof getEcoleById === "function" ? await getEcoleById(ecolePiloteId) : (await supabaseClient.from("ecoles").select("*").eq("id", ecolePiloteId).single())?.data;
          if (ecData) {
            data.ecole_id = ecolePiloteId;
            data.ecoles = typeof normaliserEcole === "function" ? normaliserEcole(ecData, ecolePiloteId) : ecData;
          }
        } catch (_) {}
      }
    } else {
      data.ecole_id = null;
      data.ecoles = null;
    }
  }

  if (!data.ecoles && data.ecole_id) {
    data.ecoles = {
      id: data.ecole_id,
      nom: "ÉTABLISSEMENT SCOLAIRE",
      lieu: "",
      devise: "Discipline - Travail - Succès"
    };
  }

  if (data.ecoles) {
    data.ecoles = typeof normaliserEcole === "function" ? normaliserEcole(data.ecoles, data.ecole_id) : data.ecoles;
  }

  const safeData = _nettoyerProfilSession(data);
  try {
    localStorage.setItem(SAH_PROFIL_SESSION_KEY, JSON.stringify(safeData));
    localStorage.setItem("SAH_ACTIVE_USER_PROFILE", JSON.stringify(safeData));
    if (safeData.ecole_id && safeData.ecoles) {
      localStorage.setItem("SAH_ECOLE_" + safeData.ecole_id, JSON.stringify(safeData.ecoles));
      if (typeof getAbonnementEcole === "function") {
        localStorage.setItem("SAH_ABONNEMENT_" + safeData.ecole_id, JSON.stringify(getAbonnementEcole(safeData.ecoles)));
      }
      const nomPropre = typeof extraireNomEcole === "function" ? extraireNomEcole(safeData.ecoles, "ÉTABLISSEMENT SCOLAIRE") : (safeData.ecoles.nom || "ÉTABLISSEMENT SCOLAIRE");
      if (nomPropre && nomPropre !== "undefined" && !nomPropre.toLowerCase().startsWith("undefined")) {
        localStorage.setItem("SAH_ECOLE_ACTIVE_NOM", nomPropre);
      }
    }
  } catch (_) {}

  return safeData;
}

/**
 * Vérifie si une session active existe
 */
async function getSessionActuelle() {
  try {
    const sessionLocale = localStorage.getItem(SAH_PROFIL_SESSION_KEY);
    if (sessionLocale) {
      const p = _nettoyerProfilSession(JSON.parse(sessionLocale));
      const estSuper = p && (p.role === "super_admin" || String(p.email || "").toLowerCase() === "honoreagbodo@gmail.com");
      if (typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase() && supabaseClient.realClient) {
        const realSess = typeof supabaseClient.verifierOuRafraichirSession === "function"
          ? await supabaseClient.verifierOuRafraichirSession()
          : (await supabaseClient.realClient.auth.getSession())?.data?.session;
        if (estSuper && !realSess?.user) {
          purgerSessionLocale();
          return null;
        }
        if (realSess?.user?.id && p.id !== realSess.user.id) {
          p.id = realSess.user.id;
        }
      }
      return { user: p, profil: p };
    }
  } catch (_) {}

  try {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (session && session.user) {
      const p = await getMonProfil();
      return { ...session, user: p || session.user, profil: p || session.user };
    }
    return session;
  } catch (e) {
    return null;
  }
}

/**
 * Vérifie la session et retourne le profil
 */
async function verifierSession() {
  try {
    const session = await getSessionActuelle();
    if (!session) return null;
    return await getMonProfil();
  } catch (e) {
    console.warn("Session non trouvée :", e);
    return null;
  }
}

// ============================================================
//  IDENTIFIANT → E-MAIL INTERNE
// ============================================================
function identifiantVersEmail(identifiant) {
  const propre = (identifiant || "").trim().toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "");
  return propre + "@sah-ecole.local";
}

function resoudreEmail(saisie) {
  const v = (saisie || "").trim();
  return v.includes("@") ? v.toLowerCase() : identifiantVersEmail(v);
}

function normaliserTelephoneE164(telBrut, indicatifDefaut = "+228") {
  const brut = String(telBrut || "").trim();
  if (!brut) return "";
  let propre = brut.replace(/[\s().-]+/g, "");
  if (propre.startsWith("00")) {
    propre = "+" + propre.slice(2);
  }
  if (propre.startsWith("+")) {
    const chiffres = propre.slice(1).replace(/[^0-9]/g, "");
    return chiffres.length >= 8 ? ("+" + chiffres) : "";
  }
  const digits = propre.replace(/[^0-9]/g, "");
  if (!digits) return "";
  if (digits.length === 8) {
    return indicatifDefaut + digits;
  }
  if (digits.length === 11 && digits.startsWith("228")) {
    return "+" + digits;
  }
  if (digits.length >= 9 && digits.length <= 15) {
    return "+" + digits;
  }
  return brut;
}

function estEmailReelValide(emailBrut) {
  const em = String(emailBrut || "").trim().toLowerCase();
  if (!em || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return false;
  if (em.endsWith("@sah-ecole.local")) return false;
  if (em === "honoreagbodo@gmail.com") return false;
  return true;
}

/**
 * Recherche si un e-mail / Gmail est déjà associé à un profil existant
 * (ne retourne jamais le mot de passe ni l'empreinte ; expose uniquement aMotDePasse)
 */
async function rechercherCompteParEmail(emailRaw) {
  const email = (emailRaw || "").trim().toLowerCase();
  if (!email || !email.includes("@")) return { existe: false, profil: null };

  const preparerApercu = (p) => {
    if (!p) return null;
    const estCreateur = String(p.email || "").toLowerCase() === "honoreagbodo@gmail.com";
    const mdpBrut = p.mot_de_passe ? String(p.mot_de_passe).trim() : "";
    const aMotDePasse = typeof p.a_mot_de_passe === "boolean"
      ? p.a_mot_de_passe
      : Boolean(mdpBrut && (!estCreateur || typeof isHashMotDePasse !== "function" || isHashMotDePasse(mdpBrut)));
    const clean = _nettoyerProfilSession(p);
    if (estCreateur) clean.ecole_id = null;
    clean.aMotDePasse = aMotDePasse;
    return clean;
  };

  const estConnecteServeur = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();

  if (estConnecteServeur) {
    try {
      const { data: dbByEmail } = await supabaseClient.from("profiles").select("id, email, identifiant, nom_complet, role, ecole_id, classe_id, titre").eq("email", email).maybeSingle();
      if (dbByEmail && correspondProfil(dbByEmail, email, email)) return { existe: true, profil: preparerApercu(dbByEmail) };
    } catch (_) {}

    // RPC sécurisée si la lecture anonyme directe de profiles est bloquée par RLS
    try {
      if (supabaseClient && typeof supabaseClient.rpc === "function") {
        const { data: rpcMatch } = await supabaseClient.rpc("rechercher_profil_connexion", { p_email: email });
        if (rpcMatch) {
          const rec = Array.isArray(rpcMatch) ? rpcMatch[0] : rpcMatch;
          if (rec && rec.id && correspondProfil(rec, email, email)) return { existe: true, profil: preparerApercu(rec) };
        }
      }
    } catch (_) {}
  } else {
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    if (store && Array.isArray(store.profiles)) {
      const localMatch = store.profiles.find(p => correspondProfil(p, email, email));
      if (localMatch) return { existe: true, profil: preparerApercu(localMatch) };
    }
  }

  if (email === "honoreagbodo@gmail.com") {
    return {
      existe: true,
      premierAccesSuperAdmin: true,
      profil: {
        email: "honoreagbodo@gmail.com",
        identifiant: "honore",
        nom_complet: "HONORÉ AGBODO",
        role: "super_admin",
        ecole_id: null,
        aMotDePasse: false
      }
    };
  }

  return { existe: false, profil: null };
}

/**
 * Connecte un utilisateur uniquement après authentification vérifiée (OAuth, signUp ou mot de passe vérifié)
 */
async function connecterProfilDirectement(profilSource, ecoleIdChoisie, options = {}) {
  if (!options || options.authVerifie !== true) {
    throw new Error("Authentification vérifiée requise avant d'ouvrir une session.");
  }
  if (!profilSource || !profilSource.email) {
    throw new Error("Profil utilisateur invalide.");
  }

  const emailPropre = String(profilSource.email || "").toLowerCase().trim();
  const isSuper = (emailPropre === "honoreagbodo@gmail.com");

  if (profilSource.ecole_id && ecoleIdChoisie && !isSuper && String(profilSource.ecole_id) !== String(ecoleIdChoisie)) {
    throw new Error("Nom d'utilisateur ou mot de passe incorrect.");
  }

  const ecoleId = isSuper
    ? ((ecoleIdChoisie && ecoleIdChoisie !== "toutes" && ecoleIdChoisie !== "null") ? ecoleIdChoisie : null)
    : (profilSource.ecole_id || ecoleIdChoisie || null);

  if (!ecoleId && !isSuper) {
    throw new Error("Veuillez sélectionner un établissement scolaire.");
  }

  let ecoleChoisie = null;
  if (ecoleId) {
    const estConnecteServeurDir = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
    if (estConnecteServeurDir) {
      try {
        const { data: ecDb } = await supabaseClient.from("ecoles").select("*").eq("id", ecoleId).maybeSingle();
        if (ecDb) ecoleChoisie = ecDb;
      } catch (_) {}
    }
    if (!ecoleChoisie) {
      try {
        const cacheEc = typeof localStorage !== "undefined" ? localStorage.getItem("SAH_ECOLE_" + ecoleId) : null;
        if (cacheEc) ecoleChoisie = JSON.parse(cacheEc);
      } catch (_) {}
    }
    if (!ecoleChoisie) {
      ecoleChoisie = { id: ecoleId, nom: "ÉTABLISSEMENT SCOLAIRE", devise: "Discipline - Travail - Succès" };
    }
    if (typeof normaliserEcole === "function") {
      ecoleChoisie = normaliserEcole(ecoleChoisie, ecoleId);
    }
  }

  let roleAttribue = isSuper ? "super_admin" : (profilSource.role || "en_attente");
  if (!isSuper && roleAttribue === "super_admin") roleAttribue = "en_attente";

  const profilFinal = _nettoyerProfilSession({
    id: profilSource.id || (typeof genererUUID === "function" ? genererUUID() : "usr-" + Date.now()),
    email: emailPropre,
    identifiant: profilSource.identifiant || (emailPropre ? emailPropre.split("@")[0] : "utilisateur"),
    nom_complet: profilSource.nom_complet || "UTILISATEUR",
    role: roleAttribue,
    demande_role: isSuper ? "super_admin" : (profilSource.demande_role || roleAttribue),
    titre: profilSource.titre || "M.",
    telephone: profilSource.telephone || "",
    ecole_id: ecoleId,
    classe_id: profilSource.classe_id || null,
    matiere: profilSource.matiere || null,
    ecoles: ecoleChoisie
  });

  try {
    localStorage.setItem(SAH_PROFIL_SESSION_KEY, JSON.stringify(profilFinal));
    localStorage.setItem("SAH_ACTIVE_USER_PROFILE", JSON.stringify(profilFinal));
    if (ecoleId) {
      localStorage.setItem("SAH_ECOLE_ACTIVE_ID", ecoleId);
      const nomPropre = typeof extraireNomEcole === "function" ? extraireNomEcole(ecoleChoisie, "ÉTABLISSEMENT SCOLAIRE") : ecoleChoisie.nom;
      localStorage.setItem("SAH_ECOLE_ACTIVE_NOM", nomPropre);
      localStorage.setItem("vue_superadmin_ecole_id", ecoleId);
      localStorage.setItem("SAH_ECOLE_" + ecoleId, JSON.stringify(ecoleChoisie));
      if (typeof getAbonnementEcole === "function") {
        localStorage.setItem("SAH_ABONNEMENT_" + ecoleId, JSON.stringify(getAbonnementEcole(ecoleChoisie)));
      }
    } else {
      localStorage.removeItem("SAH_ECOLE_ACTIVE_ID");
      localStorage.setItem("SAH_ECOLE_ACTIVE_NOM", "Réseau Scolaire Global (Fondateur)");
      localStorage.setItem("vue_superadmin_ecole_id", "toutes");
    }
  } catch (_) {}

  try {
    if (typeof enregistrerActiviteUtilisateur === "function") {
      await Promise.race([
        enregistrerActiviteUtilisateur({
          actionCode: "connexion",
          actionLabel: "S'est connecté / inscrit sur la plateforme",
          page: "connexion.html",
          details: ecoleId ? (`Établissement : ${ecoleChoisie?.nom || "École"}`) : "Accès global Fondateur",
          profil: profilFinal,
          ecole: ecoleChoisie,
          ecoleIdOverride: ecoleId || null
        }),
        new Promise(resolve => setTimeout(resolve, 1200))
      ]);
    }
  } catch (_) {}

  return profilFinal;
}

// ============================================================
//  SYSTÈME DE RÉCUPÉRATION SÉCURISÉ (CLÉ PERSONNELLE & ASSISTANCE SAH)
// ============================================================
const SAH_RECUP_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const MSG_BLOCAGE_RECUP_CREATEUR = "La réinitialisation en ligne n'est pas disponible pour ce compte.";

function _estCompteCreateurProtege(identifiantOuEmail) {
  const s = String(identifiantOuEmail || "").trim().toLowerCase();
  return s === "honore" || s === "honoreagbodo@gmail.com";
}

function _genererSecretSah(groupes, tailleGroupe, prefixe) {
  const total = Math.max(1, groupes) * Math.max(1, tailleGroupe);
  const bytes = new Uint8Array(total);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < total; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let res = "";
  let pos = 0;
  for (let g = 0; g < groupes; g++) {
    if (g > 0) res += "-";
    for (let k = 0; k < tailleGroupe; k++) {
      res += SAH_RECUP_ALPHABET[bytes[pos] % SAH_RECUP_ALPHABET.length];
      pos++;
    }
  }
  return prefixe ? `${prefixe}-${res}` : res;
}

function genererCleRecuperationLocale() {
  return _genererSecretSah(4, 4, "SAH");
}

function genererCodeTemporaireLocal() {
  return _genererSecretSah(2, 4, "TMP");
}

function normaliserSecretRecuperation(valeur) {
  return String(valeur || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function construireApercuCle(cle) {
  const norm = normaliserSecretRecuperation(cle);
  if (!norm) return "";
  return `SAH-••••-••••-••••-${norm.slice(-4)}`;
}

async function hacherSecretLocal(valeur) {
  const norm = normaliserSecretRecuperation(valeur);
  if (!norm) return "";
  if (typeof hacherMotDePasse === "function") {
    return await hacherMotDePasse(norm);
  }
  return `sha256_norm$${norm}`;
}

async function verifierSecretLocal(valeur, hashStocke) {
  const norm = normaliserSecretRecuperation(valeur);
  if (!norm || !hashStocke) return false;
  if (typeof verifierMotDePasseHash === "function" && (String(hashStocke).startsWith("pbkdf2_sha256$") || String(hashStocke).startsWith("sha256_v1$"))) {
    return await verifierMotDePasseHash(norm, hashStocke);
  }
  return normaliserSecretRecuperation(hashStocke) === norm;
}

async function copierTexteSecurise(texte) {
  const val = String(texte || "").trim();
  if (!val) return false;
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(val);
      return true;
    }
  } catch (_) {}
  try {
    if (typeof document !== "undefined") {
      const ta = document.createElement("textarea");
      ta.value = val;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px;top:-9999px;opacity:0;";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return Boolean(ok);
    }
  } catch (_) {}
  return false;
}

function telechargerCleRecuperationTxt({ cle, identifiant = "", nomComplet = "", ecoleNom = "" } = {}) {
  const clePropre = String(cle || "").trim();
  if (!clePropre || typeof document === "undefined") return false;
  const dateFr = new Date().toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" });
  const lignes = [
    "============================================================",
    "SAH GESTION SCOLAIRE — CLÉ DE RÉCUPÉRATION PERSONNELLE",
    "============================================================",
    "",
    `Date d'édition : ${dateFr}`,
    nomComplet ? `Titulaire     : ${nomComplet}` : null,
    ecoleNom ? `Établissement  : ${ecoleNom}` : null,
    identifiant ? `Identifiant    : ${identifiant}` : null,
    "",
    `CLÉ PERSONNELLE : ${clePropre}`,
    "",
    "IMPORTANT :",
    "- Conservez cette clé dans un endroit sûr et confidentiel.",
    "- Elle permet de réinitialiser votre mot de passe sans e-mail ni téléphone.",
    "- Chaque clé est à usage unique : après utilisation, elle est",
    "  automatiquement invalidée et remplacée par une nouvelle clé.",
    "- En cas de perte du mot de passe ET de la clé, utilisez l'option",
    "  « Assistance SAH » depuis la page de connexion.",
    "============================================================",
    ""
  ].filter(Boolean).join("\r\n");

  const slug = String(identifiant || nomComplet || "compte")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "") || "compte";
  const nomFichier = `Cle_Recuperation_SAH_${slug}.txt`;
  const blob = new Blob([lignes], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nomFichier;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    try { document.body.removeChild(a); } catch (_) {}
    try { URL.revokeObjectURL(url); } catch (_) {}
  }, 1500);
  return true;
}

function _trouverProfilLocalPourRecup(store, ecoleId, identifiant) {
  if (!store || !Array.isArray(store.profiles)) return null;
  const s = String(identifiant || "").trim().toLowerCase();
  if (!s || /\s/.test(s) || _estCompteCreateurProtege(s)) return null;

  const estMatch = (p) => {
    if (!p || p.role === "super_admin" || _estCompteCreateurProtege(p.email || p.identifiant)) return false;
    const iden = String(p.identifiant || "").trim().toLowerCase();
    const em = String(p.email || "").trim().toLowerCase();
    if (iden && iden === s) return true;
    if (em && em === s) return true;
    if (!iden && em === `${s}@sah-ecole.local`) return true;
    return false;
  };

  if (ecoleId) {
    return store.profiles.find(p => String(p.ecole_id || "") === String(ecoleId) && estMatch(p)) || null;
  }
  if (s.includes("@")) {
    const matches = store.profiles.filter(estMatch);
    return matches.length === 1 ? matches[0] : null;
  }
  return null;
}

async function _upsertCleLocale(userId, ecoleId, incrementerRotation = false) {
  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  if (!store) return null;
  if (!Array.isArray(store.recuperation_cles)) store.recuperation_cles = [];
  const cle = genererCleRecuperationLocale();
  const cleHash = await hacherSecretLocal(cle);
  const apercu = construireApercuCle(cle);
  const nowIso = new Date().toISOString();
  const idx = store.recuperation_cles.findIndex(r => String(r.user_id) === String(userId));
  const prevRot = idx >= 0 ? (Number(store.recuperation_cles[idx].rotations_count) || 0) : 0;
  const rec = {
    user_id: userId,
    ecole_id: ecoleId || (idx >= 0 ? store.recuperation_cles[idx].ecole_id : null),
    cle_hash: cleHash,
    cle_apercu: apercu,
    _cle_locale: cle,
    rotations_count: incrementerRotation ? prevRot + 1 : prevRot,
    tentatives_echec: 0,
    bloque_jusqu_a: null,
    derniere_utilisation_at: incrementerRotation ? nowIso : (idx >= 0 ? store.recuperation_cles[idx].derniere_utilisation_at : null),
    updated_at: nowIso,
    created_at: idx >= 0 ? store.recuperation_cles[idx].created_at : nowIso
  };
  if (idx >= 0) store.recuperation_cles[idx] = rec;
  else store.recuperation_cles.push(rec);
  if (typeof saveLocalStore === "function") saveLocalStore(store);
  return { cle, rec };
}

function _synchroniserMdpLocalStore(identifiant, ecoleId, hashMdp, userId = null) {
  try {
    if (!hashMdp || typeof getLocalStore !== "function" || typeof saveLocalStore !== "function") return;
    const store = getLocalStore();
    if (!Array.isArray(store?.profiles)) return;
    const s = String(identifiant || "").trim().toLowerCase();
    const prof = store.profiles.find(p =>
      (userId && String(p.id) === String(userId)) ||
      ((!ecoleId || String(p.ecole_id || "") === String(ecoleId)) &&
        (String(p.identifiant || "").toLowerCase() === s || String(p.email || "").toLowerCase() === s))
    );
    if (prof) {
      prof.mot_de_passe = hashMdp;
      saveLocalStore(store);
    }
  } catch (_) {}
}

async function obtenirOuInitialiserMaCleRecuperation(regenerer = false) {
  const estEnLigne = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  if (estEnLigne && typeof supabaseClient.rpc === "function") {
    const { data, error } = await supabaseClient.rpc("obtenir_ou_initialiser_ma_cle_recuperation", {
      p_generer_nouvelle: Boolean(regenerer)
    });
    if (error) throw new Error(error.message || "Impossible de récupérer votre clé personnelle.");
    if (data && data.ok === false) throw new Error(data.message || "Clé indisponible pour ce compte.");
    if (data && data.ok) return data;
  }

  const profil = await getMonProfil().catch(() => null);
  if (!profil || !profil.id) {
    throw new Error("Connexion requise pour accéder à votre clé de récupération.");
  }
  if (profil.role === "super_admin" || _estCompteCreateurProtege(profil.email || profil.identifiant)) {
    throw new Error(MSG_BLOCAGE_RECUP_CREATEUR);
  }
  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  if (!store) throw new Error("Stockage local indisponible.");
  if (!Array.isArray(store.recuperation_cles)) store.recuperation_cles = [];
  let rec = store.recuperation_cles.find(r => String(r.user_id) === String(profil.id));
  let nouvellementGeneree = false;
  if (!rec || regenerer || !rec._cle_locale) {
    const res = await _upsertCleLocale(profil.id, profil.ecole_id || null, Boolean(rec && regenerer));
    rec = res.rec;
    nouvellementGeneree = true;
  }
  return {
    ok: true,
    cle: rec._cle_locale,
    cle_apercu: rec.cle_apercu,
    rotations_count: rec.rotations_count || 0,
    updated_at: rec.updated_at,
    nouvellement_generee: nouvellementGeneree,
    identifiant: profil.identifiant || profil.email || "",
    nom_complet: profil.nom_complet || ""
  };
}

async function recupererCleCompteCree(userId, ecoleId = null) {
  if (!userId) return null;
  const estEnLigne = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  if (estEnLigne && typeof supabaseClient.rpc === "function") {
    try {
      const { data, error } = await supabaseClient.rpc("generer_cle_recuperation_compte_cree", {
        p_user_id: userId
      });
      if (!error && data?.ok && data.cle) return data.cle;
    } catch (_) {}
  }

  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  if (store) {
    if (!Array.isArray(store.recuperation_cles)) store.recuperation_cles = [];
    const ex = store.recuperation_cles.find(r => String(r.user_id) === String(userId));
    if (ex && ex._cle_locale && !(ex.rotations_count > 0)) return ex._cle_locale;
    if (!ex) {
      const created = await _upsertCleLocale(userId, ecoleId, false);
      return created?.cle || null;
    }
  }
  return null;
}

async function verifierCleRecuperationCompte({ ecoleId = null, identifiant = "", cle = "" }) {
  const idClean = String(identifiant || "").trim();
  const cleClean = String(cle || "").trim();
  if (!idClean || /\s/.test(idClean)) {
    throw new Error("Veuillez saisir votre identifiant sans espace.");
  }
  if (_estCompteCreateurProtege(idClean)) {
    throw new Error(MSG_BLOCAGE_RECUP_CREATEUR);
  }
  if (normaliserSecretRecuperation(cleClean).length < 12) {
    throw new Error("Veuillez saisir votre clé de récupération personnelle complète.");
  }

  const estEnLigne = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  if (estEnLigne && typeof supabaseClient.rpc === "function") {
    const { data, error } = await supabaseClient.rpc("verifier_cle_recuperation_utilisateur", {
      p_ecole_id: ecoleId || null,
      p_identifiant: idClean,
      p_cle: cleClean
    });
    if (error) throw new Error(error.message || "Erreur lors de la vérification de la clé.");
    if (!data || data.ok !== true) {
      throw new Error(data?.message || "Identifiant, établissement ou clé de récupération invalide.");
    }
    return data;
  }

  // Repli hors-ligne / test local
  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  const prof = _trouverProfilLocalPourRecup(store, ecoleId, idClean);
  if (!prof) throw new Error("Identifiant, établissement ou clé de récupération invalide.");
  const rec = (store.recuperation_cles || []).find(r => String(r.user_id) === String(prof.id));
  if (!rec) throw new Error("Aucune clé personnelle configurée pour ce compte.");
  if (rec.bloque_jusqu_a && Date.parse(rec.bloque_jusqu_a) > Date.now()) {
    throw new Error("Trop de tentatives incorrectes. Réessayez plus tard ou demandez l'assistance SAH.");
  }
  const ok = await verifierSecretLocal(cleClean, rec.cle_hash);
  if (!ok) {
    rec.tentatives_echec = (Number(rec.tentatives_echec) || 0) + 1;
    if (rec.tentatives_echec >= 5) {
      rec.bloque_jusqu_a = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    }
    saveLocalStore(store);
    throw new Error("Identifiant, établissement ou clé de récupération invalide.");
  }
  rec.tentatives_echec = 0;
  rec.bloque_jusqu_a = null;
  saveLocalStore(store);
  const ec = (store.ecoles || []).find(e => String(e.id) === String(prof.ecole_id));
  return {
    ok: true,
    nom_complet: prof.nom_complet || prof.identifiant || "",
    identifiant: prof.identifiant || prof.email || "",
    role: prof.role || "",
    nom_ecole: ec?.nom || "Établissement scolaire"
  };
}

async function reinitialiserMdpAvecCleRecuperation({ ecoleId = null, identifiant = "", cle = "", nouveauMdp = "" }) {
  const idClean = String(identifiant || "").trim();
  const cleClean = String(cle || "").trim();
  const mdp = String(nouveauMdp || "");
  if (!idClean || /\s/.test(idClean)) throw new Error("Identifiant invalide.");
  if (_estCompteCreateurProtege(idClean)) throw new Error(MSG_BLOCAGE_RECUP_CREATEUR);
  if (mdp.length < 6) throw new Error("Le nouveau mot de passe doit contenir au moins 6 caractères.");
  if (typeof hacherMotDePasse !== "function") throw new Error("Module cryptographique indisponible.");

  const hashMdp = await hacherMotDePasse(mdp);
  const estEnLigne = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();

  if (estEnLigne && typeof supabaseClient.rpc === "function") {
    const { data, error } = await supabaseClient.rpc("reinitialiser_mdp_avec_cle_recuperation", {
      p_ecole_id: ecoleId || null,
      p_identifiant: idClean,
      p_cle: cleClean,
      p_nouveau_mdp: mdp,
      p_hash_mdp: hashMdp
    });
    if (error) throw new Error(error.message || "Impossible de réinitialiser le mot de passe.");
    if (!data || data.ok !== true) {
      throw new Error(data?.message || "Clé de récupération invalide ou déjà utilisée.");
    }
    _synchroniserMdpLocalStore(idClean, ecoleId, hashMdp);
    return data;
  }

  // Repli hors-ligne / test local
  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  const prof = _trouverProfilLocalPourRecup(store, ecoleId, idClean);
  if (!prof) throw new Error("Identifiant, établissement ou clé de récupération invalide.");
  const rec = (store.recuperation_cles || []).find(r => String(r.user_id) === String(prof.id));
  if (!rec) throw new Error("Aucune clé personnelle configurée pour ce compte.");
  if (rec.bloque_jusqu_a && Date.parse(rec.bloque_jusqu_a) > Date.now()) {
    throw new Error("Trop de tentatives incorrectes. Réessayez plus tard.");
  }
  const ok = await verifierSecretLocal(cleClean, rec.cle_hash);
  if (!ok) {
    rec.tentatives_echec = (Number(rec.tentatives_echec) || 0) + 1;
    if (rec.tentatives_echec >= 5) rec.bloque_jusqu_a = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    saveLocalStore(store);
    throw new Error("Clé de récupération invalide ou déjà utilisée.");
  }
  prof.mot_de_passe = hashMdp;
  saveLocalStore(store);
  const rotated = await _upsertCleLocale(prof.id, prof.ecole_id, true);
  return {
    ok: true,
    nouvelle_cle: rotated.cle,
    identifiant: prof.identifiant || prof.email || "",
    nom_complet: prof.nom_complet || ""
  };
}

async function creerDemandeAssistanceRecuperation({ ecoleId = null, identifiant = "", nomDeclare = "", motif = "" }) {
  const idClean = String(identifiant || "").trim();
  if (!idClean || /\s/.test(idClean)) throw new Error("Veuillez saisir votre identifiant sans espace.");
  if (_estCompteCreateurProtege(idClean)) throw new Error(MSG_BLOCAGE_RECUP_CREATEUR);

  const estEnLigne = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  if (estEnLigne && typeof supabaseClient.rpc === "function") {
    const { data, error } = await supabaseClient.rpc("creer_demande_assistance_recuperation", {
      p_ecole_id: ecoleId || null,
      p_identifiant: idClean,
      p_nom_declare: String(nomDeclare || "").trim(),
      p_motif: String(motif || "").trim()
    });
    if (error) throw new Error(error.message || "Impossible d'envoyer la demande d'assistance.");
    if (!data || data.ok !== true) {
      throw new Error(data?.message || "Aucun compte trouvé pour cet établissement et cet identifiant.");
    }
    return data;
  }

  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  const prof = _trouverProfilLocalPourRecup(store, ecoleId, idClean);
  if (!prof) throw new Error("Aucun compte trouvé avec cet établissement et cet identifiant.");
  if (!Array.isArray(store.demandes_recuperation_assistance)) store.demandes_recuperation_assistance = [];
  const ex = store.demandes_recuperation_assistance.find(d => String(d.user_id) === String(prof.id) && d.statut === "en_attente");
  if (ex) {
    ex.nom_declare = String(nomDeclare || ex.nom_declare || "").trim();
    ex.motif = String(motif || ex.motif || "").trim();
    ex.updated_at = new Date().toISOString();
    saveLocalStore(store);
    return { ok: true, demande_id: ex.id, message: "Votre demande d'assistance est déjà en attente de validation par l'administrateur SAH." };
  }
  const ec = (store.ecoles || []).find(e => String(e.id) === String(prof.ecole_id));
  const demId = typeof genererUUID === "function" ? genererUUID() : `dem-${Date.now()}`;
  store.demandes_recuperation_assistance.push({
    id: demId,
    user_id: prof.id,
    ecole_id: prof.ecole_id || null,
    ecole_nom: ec?.nom || "",
    identifiant: prof.identifiant || prof.email || "",
    nom_complet: prof.nom_complet || "",
    nom_declare: String(nomDeclare || "").trim(),
    role: prof.role || "",
    telephone: prof.telephone || "",
    motif: String(motif || "").trim(),
    statut: "en_attente",
    code_temporaire_hash: null,
    code_apercu: "",
    code_expires_at: null,
    tentatives_code: 0,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  });
  saveLocalStore(store);
  return {
    ok: true,
    demande_id: demId,
    message: "Demande d'assistance envoyée à l'administrateur SAH. Dès vérification de votre identité, vous recevrez un code temporaire à usage unique."
  };
}

async function listerDemandesAssistanceRecuperation() {
  const estEnLigne = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  if (estEnLigne && typeof supabaseClient.rpc === "function") {
    const { data, error } = await supabaseClient.rpc("lister_demandes_assistance_recuperation");
    if (error) throw new Error(error.message || "Erreur lors du chargement des demandes d'assistance.");
    return Array.isArray(data) ? data : [];
  }
  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  const list = Array.isArray(store?.demandes_recuperation_assistance) ? store.demandes_recuperation_assistance : [];
  const now = Date.now();
  let modifie = false;
  list.forEach(d => {
    if (d.statut === "autorisee" && d.code_expires_at && Date.parse(d.code_expires_at) < now) {
      d.statut = "expiree";
      d.code_temporaire_hash = null;
      modifie = true;
    }
  });
  if (modifie && typeof saveLocalStore === "function") saveLocalStore(store);
  return list.slice().sort((a, b) => (Date.parse(b.created_at || 0) || 0) - (Date.parse(a.created_at || 0) || 0));
}

async function autoriserDemandeAssistanceRecuperation(demandeId) {
  if (!demandeId) throw new Error("Identifiant de demande manquant.");
  const estEnLigne = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  if (estEnLigne && typeof supabaseClient.rpc === "function") {
    const { data, error } = await supabaseClient.rpc("autoriser_demande_assistance_recuperation", {
      p_demande_id: demandeId
    });
    if (error) throw new Error(error.message || "Impossible d'autoriser la réinitialisation.");
    if (!data || data.ok !== true) throw new Error(data?.message || "Impossible d'autoriser cette demande.");
    return data;
  }
  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  const list = Array.isArray(store?.demandes_recuperation_assistance) ? store.demandes_recuperation_assistance : [];
  const dem = list.find(d => String(d.id) === String(demandeId));
  if (!dem) throw new Error("Demande introuvable.");
  if (dem.statut === "utilisee" || dem.statut === "refusee") throw new Error("Demande déjà clôturée.");
  const code = genererCodeTemporaireLocal();
  const codeHash = await hacherSecretLocal(code);
  const expIso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const norm = normaliserSecretRecuperation(code);
  dem.statut = "autorisee";
  dem.code_temporaire_hash = codeHash;
  dem.code_apercu = `TMP-••••-${norm.slice(-4)}`;
  dem.code_expires_at = expIso;
  dem.tentatives_code = 0;
  dem.autorise_at = new Date().toISOString();
  dem.updated_at = dem.autorise_at;
  list.forEach(o => {
    if (String(o.user_id) === String(dem.user_id) && String(o.id) !== String(dem.id) && (o.statut === "en_attente" || o.statut === "autorisee")) {
      o.statut = "expiree";
      o.code_temporaire_hash = null;
    }
  });
  saveLocalStore(store);
  return {
    ok: true,
    demande_id: dem.id,
    code_temporaire: code,
    code_apercu: dem.code_apercu,
    expires_at: expIso,
    identifiant: dem.identifiant,
    nom_complet: dem.nom_complet,
    ecole_nom: dem.ecole_nom
  };
}

async function refuserDemandeAssistanceRecuperation(demandeId, raison = "") {
  if (!demandeId) throw new Error("Identifiant de demande manquant.");
  const estEnLigne = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  if (estEnLigne && typeof supabaseClient.rpc === "function") {
    const { data, error } = await supabaseClient.rpc("refuser_demande_assistance_recuperation", {
      p_demande_id: demandeId,
      p_raison: String(raison || "").trim()
    });
    if (error) throw new Error(error.message || "Impossible de refuser la demande.");
    if (data && data.ok === false) throw new Error(data.message || "Refus impossible.");
    return data || { ok: true };
  }
  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  const dem = (store?.demandes_recuperation_assistance || []).find(d => String(d.id) === String(demandeId));
  if (!dem) throw new Error("Demande introuvable.");
  dem.statut = "refusee";
  dem.code_temporaire_hash = null;
  dem.raison_refus = String(raison || "").trim();
  dem.updated_at = new Date().toISOString();
  saveLocalStore(store);
  return { ok: true };
}

async function reinitialiserMdpAvecCodeAssistance({ ecoleId = null, identifiant = "", codeTemporaire = "", nouveauMdp = "" }) {
  const idClean = String(identifiant || "").trim();
  const codeClean = String(codeTemporaire || "").trim();
  const mdp = String(nouveauMdp || "");
  if (!idClean || /\s/.test(idClean)) throw new Error("Identifiant invalide.");
  if (_estCompteCreateurProtege(idClean)) throw new Error(MSG_BLOCAGE_RECUP_CREATEUR);
  if (normaliserSecretRecuperation(codeClean).length < 6) throw new Error("Code temporaire invalide.");
  if (mdp.length < 6) throw new Error("Le nouveau mot de passe doit contenir au moins 6 caractères.");
  if (typeof hacherMotDePasse !== "function") throw new Error("Module cryptographique indisponible.");

  const hashMdp = await hacherMotDePasse(mdp);
  const estEnLigne = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();

  if (estEnLigne && typeof supabaseClient.rpc === "function") {
    const { data, error } = await supabaseClient.rpc("reinitialiser_mdp_avec_code_assistance", {
      p_ecole_id: ecoleId || null,
      p_identifiant: idClean,
      p_code_temporaire: codeClean,
      p_nouveau_mdp: mdp,
      p_hash_mdp: hashMdp
    });
    if (error) throw new Error(error.message || "Impossible de valider le code temporaire.");
    if (!data || data.ok !== true) {
      throw new Error(data?.message || "Code temporaire invalide ou expiré.");
    }
    _synchroniserMdpLocalStore(idClean, ecoleId, hashMdp);
    return data;
  }

  // Repli hors-ligne / test local
  const store = typeof getLocalStore === "function" ? getLocalStore() : null;
  const prof = _trouverProfilLocalPourRecup(store, ecoleId, idClean);
  if (!prof) throw new Error("Identifiant, établissement ou code temporaire invalide.");
  const dem = (store.demandes_recuperation_assistance || [])
    .filter(d => String(d.user_id) === String(prof.id) && d.statut === "autorisee")
    .sort((a, b) => (Date.parse(b.autorise_at || 0) || 0) - (Date.parse(a.autorise_at || 0) || 0))[0];
  if (!dem) throw new Error("Aucune autorisation active trouvée pour ce compte.");
  if (dem.code_expires_at && Date.parse(dem.code_expires_at) < Date.now()) {
    dem.statut = "expiree";
    dem.code_temporaire_hash = null;
    saveLocalStore(store);
    throw new Error("Ce code temporaire a expiré.");
  }
  if ((dem.tentatives_code || 0) >= 5) {
    dem.statut = "expiree";
    dem.code_temporaire_hash = null;
    saveLocalStore(store);
    throw new Error("Code bloqué après trop de tentatives erronées.");
  }
  const ok = await verifierSecretLocal(codeClean, dem.code_temporaire_hash);
  if (!ok) {
    dem.tentatives_code = (dem.tentatives_code || 0) + 1;
    if (dem.tentatives_code >= 5) {
      dem.statut = "expiree";
      dem.code_temporaire_hash = null;
    }
    saveLocalStore(store);
    throw new Error("Code temporaire incorrect ou expiré.");
  }
  prof.mot_de_passe = hashMdp;
  dem.statut = "utilisee";
  dem.code_temporaire_hash = null;
  dem.utilisee_at = new Date().toISOString();
  saveLocalStore(store);
  const rotated = await _upsertCleLocale(prof.id, prof.ecole_id, true);
  return {
    ok: true,
    nouvelle_cle: rotated.cle,
    identifiant: prof.identifiant || prof.email || "",
    nom_complet: prof.nom_complet || ""
  };
}

if (typeof window !== "undefined") {
  window.purgerSessionLocale = purgerSessionLocale;
  window.normaliserChaineAuth = normaliserChaineAuth;
  window.correspondProfil = correspondProfil;
  window.seConnecter = seConnecter;
  window.seDeconnecter = seDeconnecter;
  window.getMonProfil = getMonProfil;
  window.getSessionActuelle = getSessionActuelle;
  window.verifierSession = verifierSession;
  window.identifiantVersEmail = identifiantVersEmail;
  window.resoudreEmail = resoudreEmail;
  window.normaliserTelephoneE164 = normaliserTelephoneE164;
  window.estEmailReelValide = estEmailReelValide;
  window.rechercherCompteParEmail = rechercherCompteParEmail;
  window.connecterProfilDirectement = connecterProfilDirectement;
  window.genererCleRecuperationLocale = genererCleRecuperationLocale;
  window.genererCodeTemporaireLocal = genererCodeTemporaireLocal;
  window.normaliserSecretRecuperation = normaliserSecretRecuperation;
  window.copierTexteSecurise = copierTexteSecurise;
  window.telechargerCleRecuperationTxt = telechargerCleRecuperationTxt;
  window.obtenirOuInitialiserMaCleRecuperation = obtenirOuInitialiserMaCleRecuperation;
  window.recupererCleCompteCree = recupererCleCompteCree;
  window.verifierCleRecuperationCompte = verifierCleRecuperationCompte;
  window.reinitialiserMdpAvecCleRecuperation = reinitialiserMdpAvecCleRecuperation;
  window.creerDemandeAssistanceRecuperation = creerDemandeAssistanceRecuperation;
  window.listerDemandesAssistanceRecuperation = listerDemandesAssistanceRecuperation;
  window.autoriserDemandeAssistanceRecuperation = autoriserDemandeAssistanceRecuperation;
  window.refuserDemandeAssistanceRecuperation = refuserDemandeAssistanceRecuperation;
  window.reinitialiserMdpAvecCodeAssistance = reinitialiserMdpAvecCodeAssistance;
}
