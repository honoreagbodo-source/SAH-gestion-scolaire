// ============================================================
//  MISE EN PAGE PARTAGÉE (barre latérale + en-tête)
//  À appeler une fois le profil chargé : montageLayout(profil, "accueil")
// ============================================================

function _escLayout(v) {
  if (typeof escapeHtml === "function") return escapeHtml(v);
  if (v === null || v === undefined) return "";
  return String(v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
}
function _escJsLayout(v) {
  if (typeof escapeJsStr === "function") return escapeJsStr(v);
  if (v === null || v === undefined) return "";
  return String(v).replace(/\\/g,"\\\\").replace(/'/g,"\\'").replace(/"/g,'\\"').replace(/</g,"\\x3C").replace(/>/g,"\\x3E");
}

const SOUS_RUBRIQUES_RENSEIGNEMENTS = [
  { onglet: "info",      icone: "📋", titre: "Informations sur l'école", desc: "Coordonnées & identification" },
  { onglet: "bareme",    icone: "⚖️", titre: "Barème & Coefficients",    desc: "Points max & coefficients" },
  { onglet: "logo",      icone: "🖼️", titre: "Logo de l'école",          desc: "Blason & filigrane officiel" },
  { onglet: "signature", icone: "✍️", titre: "Signature du directeur",   desc: "Signature PNG des bulletins" }
];

const SOUS_RUBRIQUES_RESULTATS = [
  { onglet: "releve",          icone: "📋", titre: "Relevé de notes",      desc: "Tableau complet & totaux" },
  { onglet: "merite",          icone: "🏆", titre: "Ordre de mérite",      desc: "Classement & mentions" },
  { onglet: "rapport",         icone: "📈", titre: "Rapport d'évaluation", desc: "Statistiques & taux" },
  { onglet: "rapport_general", icone: "📑", titre: "Rapport général",      desc: "Toutes les classes (PDF)", roles: ["super_admin", "directeur", "secretaire"] }
];

function normaliserOngletResultats(rawVal, role) {
  const map = {
    releve: "releve",
    merite: "merite",
    ordre_merite: "merite",
    rapport: "rapport",
    rapport_evaluation: "rapport",
    rapport_general: "rapport_general",
    rapport_ecole: "rapport_general",
    toutes_classes: "rapport_general"
  };
  let cible = map[rawVal] || "releve";
  if (cible === "rapport_general" && !["super_admin", "directeur", "secretaire"].includes(role)) {
    cible = "rapport";
  }
  return cible;
}

const SOUS_RUBRIQUES_ADMIN = [
  { onglet: "etablissements", icone: "🏢", titre: "Établissements & Paiements", desc: "Réseau, paiements & licences", roles: ["super_admin"], badgeId: "badgeSousMenuPaiementsAttente" },
  { onglet: "notifications",  icone: "🔔", titre: "Nouveaux comptes", desc: "Alertes d'ajouts de comptes", roles: ["super_admin"], badgeId: "badgeSousMenuNotifComptes" },
  { onglet: "classes",        icone: "📚", titre: "Classes",          desc: "Niveaux, création & titulaires", roles: ["super_admin", "directeur", "secretaire"] },
  { onglet: "affectations",   icone: "🧑‍🏫", titre: "Affectations & Titulaires", desc: "Titulaires, multi-classes & matières", roles: ["super_admin", "directeur", "secretaire"] },
  { onglet: "bouclage",       icone: "🔒", titre: "Boucler une composition", desc: "Verrouiller la saisie des notes", roles: ["super_admin", "directeur", "secretaire"] },
  { onglet: "creer_compte",   icone: "⚡", titre: "Créer un compte",  desc: "Accès enseignant / secrétaire", roles: ["super_admin", "directeur"] },
  { onglet: "comptes",        icone: "👥", titre: "Comptes & Rôles",  desc: "Validation, rôles & accès", roles: ["super_admin", "directeur"] },
  { onglet: "abonnement",     icone: "💳", titre: "Abonnement",       desc: "Formule & quotas", roles: ["super_admin", "directeur"] },
  { onglet: "recus",          icone: "🧾", titre: "Reçus d'abonnement", desc: "Télécharger et gérer les reçus", roles: ["super_admin"] },
  { onglet: "assistance",     icone: "🛟", titre: "Assistance Mots de passe", desc: "Vérifier & générer codes", roles: ["super_admin"], badgeId: "badgeSousMenuAssistanceMdp" },
  { onglet: "activites",      icone: "👁️", titre: "Connexions & Activités", desc: "Journal en direct des utilisateurs", roles: ["super_admin"] },
  { onglet: "avis",           icone: "⭐", titre: "Avis & Notes", desc: "Notes (1–5★) à la déconnexion", roles: ["super_admin"] },
  { onglet: "security",       icone: "🛡️", titre: "SAH Security Center", desc: "Audit, alertes, temps & sauvegardes", roles: ["super_admin"] }
];

function normaliserOngletAdmin(rawVal, role) {
  const map = {
    etablissements: "etablissements",
    sectionPaiementsAttenteSuperAdmin: "etablissements",
    sectionToutesEcoles: "etablissements",
    sectionLicencesGlobales: "etablissements",
    sectionCreerEcole: "etablissements",
    notifications: "notifications",
    notifs: "notifications",
    nouveaux_comptes: "notifications",
    sectionNotificationsCreateur: "notifications",
    classes: "classes",
    sectionClassesGlobales: "classes",
    sectionClasses: "classes",
    bouclage: "bouclage",
    bouclage_composition: "bouclage",
    sectionBouclage: "bouclage",
    creer_compte: "creer_compte",
    sectionAccesEnseignants: "creer_compte",
    comptes: "comptes",
    sectionComptesAttente: "comptes",
    sectionTousComptes: "comptes",
    sectionPersonnel: "comptes",
    abonnement: "abonnement",
    sectionAbonnement: "abonnement",
    recus: "recus",
    recus_abonnement: "recus",
    sectionRecus: "recus",
    assistance: "assistance",
    assistance_mdp: "assistance",
    recuperation: "assistance",
    sectionAssistanceMdp: "assistance",
    activites: "activites",
    activites_utilisateurs: "activites",
    connexions: "activites",
    sectionActivites: "activites",
    avis: "avis",
    avis_utilisateurs: "avis",
    notes_utilisateurs: "avis",
    etoiles: "avis",
    sectionAvis: "avis",
    affectations: "affectations",
    affectations_enseignants: "affectations",
    sectionAffectations: "affectations",
    security: "security",
    securite: "security",
    security_center: "security",
    sectionSecurity: "security"
  };
  let cible = map[rawVal] || "classes";
  if (role === "secretaire") {
    return (cible === "bouclage" || cible === "affectations") ? cible : "classes";
  }
  if ((cible === "etablissements" || cible === "activites" || cible === "recus" || cible === "notifications" || cible === "assistance" || cible === "avis" || cible === "security") && role !== "super_admin") {
    cible = "classes";
  }
  return cible;
}

const LIENS_NAV = [
  { cle: "accueil",     href: "index.html?vue=dashboard",      icone: "🏠", label: "Accueil",   roles: ["super_admin","directeur","enseignant","secretaire"] },
  { cle: "notes",       href: "notes.html",      icone: "✏️", label: "Saisir les notes", roles: ["super_admin","directeur","enseignant","secretaire"] },
  { cle: "inscriptionEleve", href: "inscription-eleve.html", icone: "📝", label: "Inscrire un élève", roles: ["super_admin","directeur","enseignant","secretaire"] },
  { cle: "eleves",      href: "eleves.html",     icone: "👥", label: "Classes & Élèves", roles: ["super_admin","directeur","enseignant","secretaire"] },
  { cle: "resultats",   href: "resultats.html",  icone: "📊", label: "Résultats", roles: ["super_admin","directeur","enseignant","secretaire"] },
  { cle: "bulletins",   href: "bulletins.html",  icone: "📜", label: "Bulletins", roles: ["super_admin","directeur","secretaire"] },
  { cle: "renseignementsEcole", href: "renseignements-ecole.html", icone: "🏛️", label: "Renseignement sur l'école", roles: ["super_admin","directeur","secretaire"] },
  { cle: "admin",       href: "admin.html",      icone: "⚙️", label: "Classes & Comptes", roles: ["super_admin","directeur"] },
  { cle: "classes",     href: "admin.html?onglet=classes",      icone: "📚", label: "Gérer les classes", roles: ["secretaire"] },
  { cle: "bouclage",    href: "admin.html?onglet=bouclage",     icone: "🔒", label: "Boucler une composition", roles: ["super_admin","directeur","secretaire"] },
  { cle: "paiementsAdmin", href: "admin.html?onglet=etablissements#sectionPaiementsAttenteSuperAdmin", icone: "💳", label: "Valider un abonnement", roles: ["super_admin"], badgeId: "badgeSidebarPaiementsAttente" },
  { cle: "notificationsAdmin", href: "admin.html?onglet=notifications", icone: "🔔", label: "Nouveaux comptes", roles: ["super_admin"], badgeId: "badgeSidebarNotifComptes" },
  { cle: "assistanceAdmin", href: "admin.html?onglet=assistance", icone: "🛟", label: "Assistance Mots de passe", roles: ["super_admin"], badgeId: "badgeSidebarAssistanceMdp" },
  { cle: "recusAdmin", href: "admin.html?onglet=recus", icone: "🧾", label: "Reçus d'abonnement", roles: ["super_admin"] },
  { cle: "activitesAdmin", href: "admin.html?onglet=activites", icone: "👁️", label: "Connexions & Activités", roles: ["super_admin"] },
  { cle: "avisAdmin", href: "admin.html?onglet=avis", icone: "⭐", label: "Avis & Notes", roles: ["super_admin"] },
  { cle: "securityAdmin", href: "admin.html?onglet=security", icone: "🛡️", label: "SAH Security Center", roles: ["super_admin"] }
];

function montageLayout(profil, pageActive) {
  window.MON_PROFIL_ACTIF = profil;
  const roleLabel = { 
    super_admin: "👑 Super Admin (Fondateur)", 
    directeur: "👔 Directeur(trice)", 
    enseignant: "👨‍🏫 Enseignant(e)", 
    secretaire: "📋 Secrétaire"
  }[profil?.role] || "En attente";

  const isSuperAdmin = profil?.role === "super_admin";
  let ecoleCible = Array.isArray(profil?.ecoles) ? profil.ecoles[0] : profil?.ecoles;
  const rawLocalEcId = (typeof localStorage !== "undefined" ? (localStorage.getItem("SAH_ECOLE_ACTIVE_ID") || localStorage.getItem("vue_superadmin_ecole_id")) : null);
  const rawEcId = profil?.ecole_id || (ecoleCible && ecoleCible.id) || rawLocalEcId || null;
  const ecoleId = (rawEcId && rawEcId !== "toutes" && rawEcId !== "null" && rawEcId !== "undefined") ? String(rawEcId).trim() : null;

  if (isSuperAdmin && !ecoleId) {
    ecoleCible = {
      id: "",
      nom: "Réseau Scolaire Global (Fondateur)",
      lieu: "Toutes les écoles"
    };
  } else {
    if ((!ecoleCible || !ecoleCible.nom || ecoleCible.nom === "undefined" || ecoleCible.nom === "null" || ecoleCible.nom.toLowerCase().startsWith("undefined") || !ecoleCible.devise) && ecoleId && typeof localStorage !== "undefined") {
      try {
        const ecCache = JSON.parse(localStorage.getItem("SAH_ECOLE_" + ecoleId) || "null");
        if (ecCache && (ecCache.nom || ecCache.devise || ecCache.plan_actuel)) {
          ecoleCible = ecCache;
        } else {
          const listCache = JSON.parse(localStorage.getItem("SAH_ECOLES_CACHE") || "[]");
          if (Array.isArray(listCache)) {
            const found = listCache.find(e => e && e.id === ecoleId);
            if (found && (found.nom || found.devise || found.plan_actuel)) ecoleCible = found;
          }
        }
      } catch (_) {}
    }

    if (!ecoleCible || !ecoleCible.nom || ecoleCible.nom === "undefined" || ecoleCible.nom === "null" || ecoleCible.nom.toLowerCase().startsWith("undefined")) {
      const cachedNom = typeof localStorage !== "undefined" ? localStorage.getItem("SAH_ECOLE_ACTIVE_NOM") : null;
      ecoleCible = {
        id: ecoleId || "",
        nom: (cachedNom && cachedNom !== "undefined" && !cachedNom.toLowerCase().startsWith("undefined")) ? cachedNom : "ÉTABLISSEMENT SCOLAIRE",
        lieu: ""
      };
    }

    if (ecoleCible && typeof normaliserEcole === "function") {
      ecoleCible = normaliserEcole(ecoleCible, ecoleId);
    } else if (ecoleCible && typeof extraireNomEcole === "function") {
      ecoleCible.nom = extraireNomEcole(ecoleCible, "ÉTABLISSEMENT SCOLAIRE");
    }
    if (ecoleCible && typeof window !== "undefined") {
      window.ECOLE_ACTIVE_CONFIG = { ...(window.ECOLE_ACTIVE_CONFIG || {}), ...ecoleCible };
    }
  }

  const abo = (isSuperAdmin && !ecoleId)
    ? null
    : (typeof getAbonnementEcole === "function" ? getAbonnementEcole(ecoleCible || { id: ecoleId }) : null);
  const estSoloSidebar = typeof estCompteEnseignantSolo === "function" && estCompteEnseignantSolo(ecoleCible, profil);
  const estEnsSecSidebar = typeof estEnseignantSecondaireOuSup === "function" && estEnseignantSecondaireOuSup(profil, ecoleCible);
  const estSoloNonActifSidebar = estSoloSidebar && abo && (abo.plan === "gratuit" || abo.statut !== "actif");
  const estExpireSidebar = Boolean(abo && abo.statut === "expire");
  const estDirecteurAboSidebar = profil?.role === "directeur" && abo && (abo.statut === "expire" || abo.plan === "gratuit");
  const roleLabelAffiche = estSoloSidebar ? "👨‍🏫 Enseignant Solo (Primaire)" : roleLabel;
  const liensAutorises = LIENS_NAV.filter(l => {
    if (!profil?.role) return false;
    if (l.cle === "inscriptionEleve" && estEnsSecSidebar) return false;
    if (l.roles.includes(profil.role)) return true;
    if (l.cle === "renseignementsEcole" && estSoloSidebar) return true;
    return false;
  });

  document.body.insertAdjacentHTML("afterbegin", `
    <div class="overlay-mobile" id="overlayMobile" onclick="toggleMenuMobile()"></div>
    <div class="app">
      <aside class="sidebar" id="sidebarEl">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px;gap:8px;">
          <div class="logo" style="margin-bottom:0;">SAH<span>Gestion Scolaire</span></div>
          <button class="btn-fermer-sidebar" onclick="fermerMenuMobile()" title="Fermer le menu" aria-label="Fermer le menu">✕</button>
        </div>
        <nav id="sidebarNav">
          <div class="sidebar-section-titre">📋 MODULES & MENUS</div>
          ${liensAutorises.map(l => {
            const estGratuit = abo && (abo.plan === 'gratuit' || abo.statut !== 'actif');
            const estSansBulletin = abo && abo.bulletins_inclus === false;
            const estVerrouilleNotes = (l.cle === 'notes' || l.cle === 'inscriptionEleve') && estGratuit && profil?.role !== 'super_admin';
            const estVerrouilleBulletins = l.cle === 'bulletins' && (estGratuit || estSansBulletin) && profil?.role !== 'super_admin';
            const estVerrouille = estVerrouilleNotes || estVerrouilleBulletins || (l.moduleReq && abo && !abo.modules.includes(l.moduleReq) && profil?.role !== "super_admin");
            const badgeVerrou = estVerrouille ? ' <span class="badge-verrou-mod" style="font-size:10px;opacity:0.65;" title="Abonnement requis">🔒</span>' : '';

            if (l.cle === "resultats") {
              const urlParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
              const hashVal = typeof window !== "undefined" && window.location.hash ? window.location.hash.replace("#", "") : "";
              const rawOnglet = urlParams?.get("onglet") || urlParams?.get("tab") || hashVal || "releve";
              const ongletResActuel = pageActive === "resultats" ? normaliserOngletResultats(rawOnglet, profil?.role) : "";
              const menuResFerme = typeof localStorage !== "undefined" ? localStorage.getItem("SAH_RES_MENU_FERME") === "true" : false;
              const menuResVisible = pageActive === "resultats" ? true : !menuResFerme;

              const sousRubriquesResVisibles = SOUS_RUBRIQUES_RESULTATS.filter(sr => !sr.roles || sr.roles.includes(profil?.role));
              const sousLiensResHtml = sousRubriquesResVisibles.map(sr => {
                const estSousActif = pageActive === "resultats" && ongletResActuel === sr.onglet;
                const onclickSub = pageActive === "resultats"
                  ? `onclick="window.changerOngletResultatsNav('${sr.onglet}', event)"`
                  : "";
                return `
                  <a href="resultats.html?onglet=${sr.onglet}"
                     class="sidebar-sous-lien ${estSousActif ? 'actif' : ''}"
                     data-res-onglet="${sr.onglet}"
                     ${onclickSub}
                     title="${sr.titre} — ${sr.desc}">
                    <span class="sidebar-sous-icone">${sr.icone}</span>
                    <span class="sidebar-sous-corps">
                      <span class="sidebar-sous-titre">${sr.titre}</span>
                      <span class="sidebar-sous-desc">${sr.desc}</span>
                    </span>
                  </a>
                `;
              }).join("");

              const estActifMain = pageActive === "resultats";
              const onclickMain = pageActive === "resultats"
                ? `onclick="window.changerOngletResultatsNav('releve', event)"`
                : "";

              return `
                <div class="sidebar-bloc-res" style="margin-bottom:2px;">
                  <div style="display:flex;align-items:center;position:relative;">
                    <a href="resultats.html?onglet=releve" data-nav-cle="resultats" data-module="" class="${estActifMain ? 'actif' : ''}" style="display:flex;align-items:center;flex:1;padding-right:32px;" ${onclickMain}>
                      <span>${l.icone}</span>
                      <span style="margin-left:8px;">${l.label}</span>
                    </a>
                    <button type="button" class="btn-toggle-res-sub" onclick="window.toggleSousMenuResultatsNav(event)" style="position:absolute;right:6px;top:50%;transform:translateY(-50%);background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.15);color:#CBD5E1;cursor:pointer;padding:2px 6px;font-size:10px;border-radius:4px;transition:all 0.15s ease;" title="Afficher/masquer les sous-rubriques">
                      ${menuResVisible ? '▼' : '▶'}
                    </button>
                  </div>
                  <div class="sidebar-sous-menu" id="sidebarSousMenuResultats" style="${menuResVisible ? 'display:flex;' : 'display:none;'}">
                    ${sousLiensResHtml}
                  </div>
                </div>
              `;
            }

            if (l.cle === "renseignementsEcole") {
              const ongletDefautRens = estSoloSidebar ? "bareme" : "info";
              const urlParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
              const hashVal = typeof window !== "undefined" && window.location.hash ? window.location.hash.replace("#", "") : "";
              const rawOnglet = urlParams?.get("onglet") || urlParams?.get("tab") || hashVal || ongletDefautRens;
              const ongletRensActuel = pageActive === "renseignementsEcole"
                ? (["info", "bareme", "logo", "signature"].includes(rawOnglet) ? rawOnglet : ongletDefautRens)
                : "";
              const menuRensFerme = typeof localStorage !== "undefined" ? localStorage.getItem("SAH_RENS_MENU_FERME") === "true" : false;
              const menuRensVisible = pageActive === "renseignementsEcole" ? true : (estSoloSidebar ? true : !menuRensFerme);
              const sousRubriquesOrd = estSoloSidebar
                ? [
                    { onglet: "bareme", icone: "⚖️", titre: "Matières & Barème", desc: "Points max & matières de ma classe" },
                    { onglet: "info",   icone: "📋", titre: "En-tête de ma classe", desc: "Identification & contact PDF" },
                    { onglet: "logo",   icone: "🖼️", titre: "Logo de ma classe",   desc: "Blason & filigrane PDF" }
                  ]
                : SOUS_RUBRIQUES_RENSEIGNEMENTS;

              const sousLiensRensHtml = sousRubriquesOrd.map(sr => {
                const estSousActif = pageActive === "renseignementsEcole" && ongletRensActuel === sr.onglet;
                const onclickSub = pageActive === "renseignementsEcole"
                  ? `onclick="window.changerOngletRenseignementsNav('${sr.onglet}', event)"`
                  : "";
                return `
                  <a href="renseignements-ecole.html?onglet=${sr.onglet}"
                     class="sidebar-sous-lien ${estSousActif ? 'actif' : ''}"
                     data-rens-onglet="${sr.onglet}"
                     ${onclickSub}
                     title="${sr.titre} — ${sr.desc}">
                    <span class="sidebar-sous-icone">${sr.icone}</span>
                    <span class="sidebar-sous-corps">
                      <span class="sidebar-sous-titre">${sr.titre}</span>
                      <span class="sidebar-sous-desc">${sr.desc}</span>
                    </span>
                  </a>
                `;
              }).join("");

              const estActifMain = pageActive === "renseignementsEcole";
              const labelMainRens = estSoloSidebar ? "Ma classe & Barème" : l.label;
              const onclickMain = pageActive === "renseignementsEcole"
                ? `onclick="window.changerOngletRenseignementsNav('${ongletDefautRens}', event)"`
                : "";

              return `
                <div class="sidebar-bloc-rens" style="margin-bottom:2px;">
                  <div style="display:flex;align-items:center;position:relative;">
                    <a href="renseignements-ecole.html?onglet=${ongletDefautRens}" data-nav-cle="renseignementsEcole" data-module="" class="${estActifMain ? 'actif' : ''}" style="display:flex;align-items:center;flex:1;padding-right:32px;" ${onclickMain}>
                      <span>${estSoloSidebar ? '⚖️' : l.icone}</span>
                      <span style="margin-left:8px;">${labelMainRens}</span>
                    </a>
                    <button type="button" class="btn-toggle-rens-sub" onclick="window.toggleSousMenuRenseignementsNav(event)" style="position:absolute;right:6px;top:50%;transform:translateY(-50%);background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.15);color:#CBD5E1;cursor:pointer;padding:2px 6px;font-size:10px;border-radius:4px;transition:all 0.15s ease;" title="Afficher/masquer les sous-rubriques">
                      ${menuRensVisible ? '▼' : '▶'}
                    </button>
                  </div>
                  <div class="sidebar-sous-menu" id="sidebarSousMenuRenseignements" style="${menuRensVisible ? 'display:flex;' : 'display:none;'}">
                    ${sousLiensRensHtml}
                  </div>
                </div>
              `;
            }

            if (l.cle === "admin") {
              const urlParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
              const hashVal = typeof window !== "undefined" && window.location.hash ? window.location.hash.replace("#", "") : "";
              const rawOnglet = urlParams?.get("onglet") || urlParams?.get("tab") || hashVal || "classes";
              const ongletAdminActuel = pageActive === "admin"
                ? normaliserOngletAdmin(rawOnglet, profil?.role)
                : "";
              const menuAdminFerme = typeof localStorage !== "undefined" ? localStorage.getItem("SAH_ADMIN_MENU_FERME") === "true" : false;
              const menuAdminVisible = pageActive === "admin" ? true : !menuAdminFerme;

              const sousLiensAdminHtml = SOUS_RUBRIQUES_ADMIN
                .filter(sr => !sr.roles || (profil?.role && sr.roles.includes(profil.role)))
                .map(sr => {
                  const estSousActif = pageActive === "admin" && ongletAdminActuel === sr.onglet;
                  const onclickSub = pageActive === "admin"
                    ? `onclick="window.changerOngletAdminNav('${sr.onglet}', event)"`
                    : "";
                  const badgeSousHtml = sr.badgeId
                    ? `<span id="${sr.badgeId}" style="display:none;width:20px;min-width:20px;height:20px;padding:0 4px;border-radius:9999px;align-items:center;justify-content:center;background:#EF4444;color:#FFFFFF;font-size:10.5px;font-weight:800;line-height:1;margin-left:auto;box-shadow:0 2px 5px rgba(239,68,68,0.45);font-variant-numeric:tabular-nums;flex-shrink:0;">0</span>`
                    : "";
                  return `
                    <a href="admin.html?onglet=${sr.onglet}"
                       class="sidebar-sous-lien ${estSousActif ? 'actif' : ''}"
                       data-admin-onglet="${sr.onglet}"
                       ${onclickSub}
                       title="${sr.titre} — ${sr.desc}">
                      <span class="sidebar-sous-icone">${sr.icone}</span>
                      <span class="sidebar-sous-corps">
                        <span class="sidebar-sous-titre">${sr.titre}</span>
                        <span class="sidebar-sous-desc">${sr.desc}</span>
                      </span>
                      ${badgeSousHtml}
                    </a>
                  `;
                }).join("");

              const estActifMain = pageActive === "admin" && !["etablissements", "bouclage", "activites", "recus", "notifications", "assistance", "avis", "security"].includes(ongletAdminActuel);
              const onclickMain = pageActive === "admin"
                ? `onclick="window.changerOngletAdminNav('classes', event)"`
                : "";

              return `
                <div class="sidebar-bloc-admin" style="margin-bottom:2px;">
                  <div style="display:flex;align-items:center;position:relative;">
                    <a href="admin.html?onglet=classes" data-nav-cle="admin" data-module="" class="${estActifMain ? 'actif' : ''}" style="display:flex;align-items:center;flex:1;padding-right:32px;" ${onclickMain}>
                      <span>${l.icone}</span>
                      <span style="margin-left:8px;">${l.label}</span>
                    </a>
                    <button type="button" class="btn-toggle-admin-sub" onclick="window.toggleSousMenuAdminNav(event)" style="position:absolute;right:6px;top:50%;transform:translateY(-50%);background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.15);color:#CBD5E1;cursor:pointer;padding:2px 6px;font-size:10px;border-radius:4px;transition:all 0.15s ease;" title="Afficher/masquer les sous-rubriques">
                      ${menuAdminVisible ? '▼' : '▶'}
                    </button>
                  </div>
                  <div class="sidebar-sous-menu" id="sidebarSousMenuAdmin" style="${menuAdminVisible ? 'display:flex;' : 'display:none;'}">
                    ${sousLiensAdminHtml}
                  </div>
                </div>
              `;
            }

            const urlParamsLien = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
            const hashLien = typeof window !== "undefined" && window.location.hash ? window.location.hash.replace("#", "") : "";
            const rawOngletLien = urlParamsLien?.get("onglet") || urlParamsLien?.get("tab") || hashLien || "classes";
            const ongletAdminCourant = pageActive === "admin" ? normaliserOngletAdmin(rawOngletLien, profil?.role) : "";
            let estActifMain = l.cle === pageActive;
            let onclickDirect = "";
            if (l.cle === "paiementsAdmin") {
              estActifMain = pageActive === "admin" && ongletAdminCourant === "etablissements";
              if (pageActive === "admin") onclickDirect = `onclick="window.changerOngletAdminNav('etablissements', event)"`;
            } else if (l.cle === "notificationsAdmin") {
              estActifMain = pageActive === "admin" && ongletAdminCourant === "notifications";
              if (pageActive === "admin") onclickDirect = `onclick="window.changerOngletAdminNav('notifications', event)"`;
            } else if (l.cle === "assistanceAdmin") {
              estActifMain = pageActive === "admin" && ongletAdminCourant === "assistance";
              if (pageActive === "admin") onclickDirect = `onclick="window.changerOngletAdminNav('assistance', event)"`;
            } else if (l.cle === "bouclage") {
              estActifMain = pageActive === "admin" && ongletAdminCourant === "bouclage";
              if (pageActive === "admin") onclickDirect = `onclick="window.changerOngletAdminNav('bouclage', event)"`;
            } else if (l.cle === "recusAdmin") {
              estActifMain = pageActive === "admin" && ongletAdminCourant === "recus";
              if (pageActive === "admin") onclickDirect = `onclick="window.changerOngletAdminNav('recus', event)"`;
            } else if (l.cle === "activitesAdmin") {
              estActifMain = pageActive === "admin" && ongletAdminCourant === "activites";
              if (pageActive === "admin") onclickDirect = `onclick="window.changerOngletAdminNav('activites', event)"`;
            } else if (l.cle === "avisAdmin") {
              estActifMain = pageActive === "admin" && ongletAdminCourant === "avis";
              if (pageActive === "admin") onclickDirect = `onclick="window.changerOngletAdminNav('avis', event)"`;
            } else if (l.cle === "securityAdmin") {
              estActifMain = pageActive === "admin" && ongletAdminCourant === "security";
              if (pageActive === "admin") onclickDirect = `onclick="window.changerOngletAdminNav('security', event)"`;
            } else if (l.cle === "classes") {
              estActifMain = pageActive === "admin" && ongletAdminCourant === "classes";
              if (pageActive === "admin") onclickDirect = `onclick="window.changerOngletAdminNav('classes', event)"`;
            }
            const badgeExtra = l.badgeId ? `<span id="${l.badgeId}" style="display:none;width:22px;min-width:22px;height:22px;padding:0 4px;border-radius:9999px;align-items:center;justify-content:center;background:#EF4444;color:#FFFFFF;font-size:11px;font-weight:800;line-height:1;margin-left:auto;box-shadow:0 2px 6px rgba(239,68,68,0.45);font-variant-numeric:tabular-nums;flex-shrink:0;">0</span>` : '';
            let labelLien = (estSoloSidebar && l.cle === "eleves")
              ? "Ma classe & Élèves"
              : (estEnsSecSidebar && l.cle === "eleves" ? "Effectifs de l'école" : l.label);
            return `<a href="${l.href}" data-nav-cle="${l.cle}" data-module="${l.moduleReq || ''}" class="${estActifMain ? 'actif' : ''}" ${onclickDirect} style="display:flex;align-items:center;">${l.icone} <span style="margin-left:8px;">${labelLien}</span>${badgeVerrou}${badgeExtra}</a>`;
          }).join("")}
          <div class="sidebar-section-titre" style="margin-top:16px;border-top:1px solid rgba(255,255,255,0.12);padding-top:12px;">ℹ️ AIDE & INFORMATIONS</div>
          ${(profil?.role && profil.role !== "super_admin" && profil.role !== "en_attente") ? `
            <a href="javascript:void(0)" onclick="ouvrirModaleMaCleRecuperation()" id="lienSidebarMaCleRecuperation" style="display:flex;align-items:center;cursor:pointer;color:#FDE68A;">
              🔑 <span style="margin-left:8px;">Clé de récupération</span>
            </a>
          ` : ''}
          <a href="javascript:void(0)" onclick="ouvrirModaleSuggestions(window.MON_PROFIL_ACTIF?.role === 'super_admin' ? 'liste' : 'form')" id="lienSidebarSuggestions" style="display:flex;align-items:center;cursor:pointer;">
            💡 <span style="margin-left:8px;">Boîte à suggestions</span>
            <span id="badgeSidebarSuggestions" style="display:none;font-size:10px;padding:2px 6px;border-radius:10px;margin-left:auto;font-weight:700;"></span>
          </a>
          <a href="javascript:void(0)" onclick="ouvrirModaleGuideFonctionnement('workflow')" id="lienSidebarGuide" style="display:flex;align-items:center;cursor:pointer;">
            ℹ️ <span style="margin-left:8px;">Guide & Informations</span>
            <span style="font-size:9.5px;color:rgba(255,255,255,0.7);background:rgba(255,255,255,0.12);padding:1px 6px;border-radius:4px;margin-left:auto;font-weight:600;">Aide</span>
          </a>
          <a href="javascript:void(0)" data-pwa-install-btn data-pwa-display="flex" onclick="if(typeof installerApplicationSah==='function'){installerApplicationSah();}" id="lienSidebarInstallerApp" style="display:flex;align-items:center;cursor:pointer;color:#FDBA74;">
            📲 <span style="margin-left:8px;">Installer l'application</span>
          </a>
        </nav>
        <div class="bas">
          <div class="qui">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
              <b id="sidebarNomProfil" style="margin:0;overflow:hidden;text-overflow:ellipsis;">${_escLayout((profil?.titre || "") + " " + (profil?.nom_complet || ""))}</b>
              ${(["super_admin", "directeur", "secretaire"].includes(profil?.role)) ? `<button type="button" onclick="window.ouvrirModalModifierMonNom && window.ouvrirModalModifierMonNom()" title="Modifier mon nom" style="background:rgba(255,255,255,0.14);border:1px solid rgba(255,255,255,0.22);color:#fff;border-radius:6px;padding:1px 6px;font-size:11px;cursor:pointer;line-height:1.4;flex-shrink:0;">✏️</button>` : ""}
            </div>
            ${_escLayout(roleLabelAffiche)}<span id="sidebarClasseProfilSuffix">${(!estEnsSecSidebar && profil?.classes) ? " · " + _escLayout(profil.classes.nom) : ""}</span>
            ${(isSuperAdmin && !ecoleId)
              ? `<div id="badgeAbonnementSidebar" style="margin-top:4px;font-size:11px;color:var(--orange);font-weight:700;">👑 Créateur · Accès Global</div>`
              : (abo ? `<div id="badgeAbonnementSidebar" style="margin-top:4px;font-size:11px;color:var(--orange);font-weight:700;">${typeof formaterBadgeAbonnementSidebar === "function" ? formaterBadgeAbonnementSidebar(abo) : `💎 ${_escLayout(abo.nom_plan)}`}</div>` : '')}
            ${estSoloSidebar ? `
              <button type="button" id="btnActiverAboSoloSidebar" onclick="ouvrirModalPaiementExpress({motif:'${estExpireSidebar ? 'abonnement_expire' : 'abonnement_requis_activite'}', ecole: window.ECOLE_ACTIVE_CONFIG || {id: '${_escJsLayout(ecoleId || '')}'}, onSucces: () => location.reload()})" style="display:${estSoloNonActifSidebar ? 'block' : 'none'};width:100%;margin-top:8px;padding:7px 10px;border:none;border-radius:7px;background:${estExpireSidebar ? 'linear-gradient(135deg,#EF4444,#B91C1C)' : 'linear-gradient(135deg,#F59E0B,#D97706)'};color:#fff;font-size:11.5px;font-weight:800;cursor:pointer;text-align:center;box-shadow:0 2px 6px rgba(245,158,11,0.3);">
                ${estExpireSidebar ? '🔄 Réabonner (2 500 F)' : "⚡ S'abonner (2 500 F)"}
              </button>
            ` : ''}
            ${profil?.role === "directeur" ? `
              <button type="button" id="btnRenouvelerAboSidebar" onclick="ouvrirModalPaiementExpress({motif:'${estExpireSidebar ? 'abonnement_expire' : 'abonnement_requis_activite'}', ecole: window.ECOLE_ACTIVE_CONFIG || {id: '${_escJsLayout(ecoleId || '')}'}, onSucces: () => location.reload()})" style="display:${estDirecteurAboSidebar ? 'block' : 'none'};width:100%;margin-top:8px;padding:7px 10px;border:none;border-radius:7px;background:${estExpireSidebar ? 'linear-gradient(135deg,#EF4444,#B91C1C)' : 'linear-gradient(135deg,#F59E0B,#D97706)'};color:#fff;font-size:11.5px;font-weight:800;cursor:pointer;text-align:center;box-shadow:0 2px 6px rgba(15,23,42,0.25);">
                ${estExpireSidebar ? '🔄 Refaire un abonnement' : '⚡ Activer un abonnement'}
              </button>
            ` : ''}
          </div>
          <button class="btn-deco" onclick="seDeconnecter()">↩ Déconnexion</button>
        </div>
      </aside>
      <div class="zone-principale">
        <header class="topbar">
          <div style="display:flex;align-items:center;gap:12px;">
            <button class="menu-toggle" onclick="toggleMenuMobile()" title="Ouvrir le menu" aria-label="Ouvrir le menu">☰</button>
            <div id="topbarTexte"></div>
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            ${profil?.role === "super_admin" ? `
              <button type="button" id="btnNotifsCreateurTopbar" onclick="ouvrirModaleNotificationsCreateur()" title="Notifications : nouveaux comptes ajoutés" style="position:relative;display:inline-flex;align-items:center;gap:6px;background:#FFFFFF;border:1.5px solid #CBD5E1;color:var(--navy);padding:6px 12px;border-radius:8px;font-size:12.5px;font-weight:700;cursor:pointer;transition:all 0.15s ease;">
                <span style="font-size:15px;line-height:1;">🔔</span>
                <span>Notifications</span>
                <span id="badgeTopbarNotifComptes" style="display:none;width:20px;min-width:20px;height:20px;padding:0 4px;border-radius:9999px;align-items:center;justify-content:center;background:#EF4444;color:#FFFFFF;font-size:10.5px;font-weight:800;line-height:1;box-shadow:0 2px 5px rgba(239,68,68,0.45);font-variant-numeric:tabular-nums;">0</span>
              </button>
              <div id="selecteurEcoleSuperAdmin" style="display:flex;align-items:center;gap:6px;background:var(--orange-bg);border:1px solid var(--orange);padding:4px 10px;border-radius:8px;font-size:12.5px;">
                <span style="font-weight:700;color:var(--navy);">🏫 École pilotée :</span>
                <select id="selEcoleGlobalAdmin" style="padding:4px 8px;font-size:12px;border:1px solid #ddd;border-radius:6px;background:#fff;font-weight:600;" onchange="onChangerEcoleActiveSuperAdmin(this.value)">
                  <option value="">Chargement...</option>
                </select>
              </div>
            ` : ''}
          </div>
        </header>
        <section class="contenu" id="contenuPage"></section>
      </div>
    </div>
  `);

  // Assurer la présence des modales dans le DOM
  assurerModalesGlobales(profil, ecoleCible);

  // S'assurer que le module PWA est initialisé et masquer le bouton si mode standalone actif
  if (typeof window !== "undefined") {
    if (window.SAH_PWA && typeof window.SAH_PWA.rafraichirBoutons === "function") {
      window.SAH_PWA.rafraichirBoutons();
    } else if (!window.__SAH_PWA_INITIALIZED && typeof document !== "undefined") {
      const existingPwaScript = document.querySelector('script[src*="js/pwa.js"]');
      if (!existingPwaScript) {
        const s = document.createElement("script");
        s.src = "js/pwa.js";
        s.async = true;
        document.head.appendChild(s);
      }
    }
  }

  const _afficherBanniereSessionExpiree = () => {
    try {
      if (document.getElementById("sahBannerSessionExpiree")) return;
      const zone = document.getElementById("contenuPage") || document.querySelector(".zone-principale");
      if (!zone) return;
      const div = document.createElement("div");
      div.id = "sahBannerSessionExpiree";
      div.style.cssText = "margin:0 0 14px 0;background:#FEF2F2;border:1.5px solid #FCA5A5;color:#991B1B;border-radius:10px;padding:10px 14px;font-size:12.5px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;";
      div.innerHTML = `<span>🔑 Votre session sécurisée a expiré sur cet appareil. Reconnectez-vous pour enregistrer et synchroniser vos modifications en direct.</span><button type="button" class="btn btn-sm btn-or" style="margin:0;white-space:nowrap;" onclick="if(typeof seDeconnecter==='function'){seDeconnecter({forceDirect:true});}else{window.location.href='connexion.html';}">🔄 Se reconnecter</button>`;
      zone.prepend(div);
    } catch (_) {}
  };
  if (typeof window !== "undefined") {
    if (window.SAH_AUTH_EXPIREE) setTimeout(_afficherBanniereSessionExpiree, 200);
    if (!window.__SAH_AUTH_EXPIRE_LISTENER) {
      window.__SAH_AUTH_EXPIRE_LISTENER = true;
      window.addEventListener("sah:auth-expired", () => _afficherBanniereSessionExpiree());
    }
  }

  // Asynchrone : toujours rafraîchir les données de l'école et le badge d'abonnement en arrière-plan
  if (ecoleId && typeof supabaseClient !== "undefined") {
    supabaseClient.from("ecoles").select("*").eq("id", ecoleId).maybeSingle().then(({ data: ecDb }) => {
      if (ecDb && typeof getAbonnementEcole === "function") {
        const ecDbNorm = typeof normaliserEcole === "function" ? normaliserEcole(ecDb, ecoleId) : ecDb;
        const aboFrais = getAbonnementEcole(ecDbNorm);
        try {
          window.ECOLE_ACTIVE_CONFIG = ecDbNorm;
          if (window.MON_PROFIL_ACTIF && (window.MON_PROFIL_ACTIF.ecole_id === ecoleId || !window.MON_PROFIL_ACTIF.ecole_id)) {
            window.MON_PROFIL_ACTIF.ecoles = ecDbNorm;
          }
          localStorage.setItem("SAH_ECOLE_" + ecoleId, JSON.stringify(ecDbNorm));
          localStorage.setItem("SAH_ABONNEMENT_" + ecoleId, JSON.stringify(aboFrais));
          const pRaw = localStorage.getItem("SAH_ACTIVE_USER_PROFILE");
          if (pRaw) {
            const pObj = JSON.parse(pRaw);
            if (pObj && pObj.ecole_id === ecoleId) {
              pObj.ecoles = ecDbNorm;
              localStorage.setItem("SAH_ACTIVE_USER_PROFILE", JSON.stringify(pObj));
            }
          }
          if (ecDbNorm.bareme_config) {
            const bStr = typeof ecDbNorm.bareme_config === "string" ? ecDbNorm.bareme_config : JSON.stringify(ecDbNorm.bareme_config);
            localStorage.setItem("SAH_BAREME_CONFIG", bStr);
            localStorage.setItem("SAH_BAREME_CONFIG_" + ecoleId, bStr);
          }
        } catch (_) {}
        if (typeof rafraichirBadgeAbonnementSidebar === "function") {
          rafraichirBadgeAbonnementSidebar(ecDbNorm);
        } else {
          const elBadge = document.getElementById("badgeAbonnementSidebar");
          if (elBadge && aboFrais) {
            elBadge.innerHTML = typeof formaterBadgeAbonnementSidebar === "function"
              ? formaterBadgeAbonnementSidebar(aboFrais)
              : `💎 ${_escLayout(aboFrais.nom_plan)}`;
          }
        }
        // Mettre à jour dynamiquement les cadenas des menus selon l'état frais (actif / expiré / en pause)
        const estBloqueFrais = aboFrais && (aboFrais.plan === "gratuit" || aboFrais.statut !== "actif");
        const estSansBulletinFrais = aboFrais && aboFrais.bulletins_inclus === false;
        document.querySelectorAll("#sidebarNav a[data-nav-cle]").forEach(link => {
          const cle = link.getAttribute("data-nav-cle");
          const mod = link.getAttribute("data-module");
          let doitVerrouiller = false;
          if (profil?.role !== "super_admin") {
            if (cle === "notes" || cle === "inscriptionEleve") {
              doitVerrouiller = Boolean(estBloqueFrais);
            } else if (cle === "bulletins") {
              doitVerrouiller = Boolean(estBloqueFrais || estSansBulletinFrais);
            } else if (mod && aboFrais && aboFrais.modules) {
              doitVerrouiller = !aboFrais.modules.includes(mod);
            }
          }
          const verrouExistant = link.querySelector(".badge-verrou-mod");
          if (doitVerrouiller && !verrouExistant) {
            const span = document.createElement("span");
            span.className = "badge-verrou-mod";
            span.style.cssText = "font-size:10px;opacity:0.65;margin-left:4px;";
            span.title = aboFrais?.statut === "expire" ? "Abonnement expiré" : "Abonnement requis";
            span.textContent = "🔒";
            link.appendChild(span);
          } else if (!doitVerrouiller && verrouExistant) {
            verrouExistant.remove();
          }
        });
      }
    }).catch(() => {});
  }

  // Charger le sélecteur d'école global et les notifications/pastilles pour le Super Admin
  if (profil?.role === "super_admin") {
    setTimeout(async () => {
      try {
        if (typeof listerEcoles === "function") {
          const ecoles = await listerEcoles();
          const sel = document.getElementById("selEcoleGlobalAdmin");
          if (sel && ecoles) {
            const optGlobal = `<option value="toutes" ${!ecoleId ? 'selected' : ''}>🌐 Vue Globale (Toutes les écoles)</option>`;
            const optsEcoles = ecoles.length
              ? ecoles.map(e => {
                  const nom = (typeof extraireNomEcole === "function") ? extraireNomEcole(e, 'ÉTABLISSEMENT SCOLAIRE') : (e.nom || 'ÉTABLISSEMENT SCOLAIRE');
                  const lieuOpt = (e.lieu || "").trim();
                  return `<option value="${_escLayout(e.id)}" ${e.id === ecoleId ? 'selected' : ''}>${_escLayout(nom)}${lieuOpt ? ' (' + _escLayout(lieuOpt) + ')' : ''}</option>`;
                }).join('')
              : '';
            sel.innerHTML = optGlobal + optsEcoles;
          }
        }
      } catch (_) {}
      if (typeof rafraichirNotificationsCreateur === "function") {
        rafraichirNotificationsCreateur();
      }
    }, 250);
  }

  // Vérifier en arrière-plan l'affiliation à une école
  setTimeout(async () => {
    try {
      if (profil?._ecoleManquante) {
        const cible = document.getElementById("contenuPage");
        if (cible) {
          cible.innerHTML = `
            <div class="carte" style="text-align:center;padding:40px;max-width:600px;margin:40px auto;">
              <div style="font-size:48px;margin-bottom:12px;">🏫</div>
              <h3 style="color:var(--navy);margin-bottom:8px;">Association à une école requise</h3>
              <p style="color:var(--muted);font-size:14px;margin-bottom:20px;line-height:1.5;">
                Conformément aux règles de l'application, tout compte collaborateur doit obligatoirement être rattaché à un établissement scolaire.<br><br>Aucun établissement n'est actuellement configuré. Veuillez demander à l'administrateur de créer une école.
              </p>
              <a href="index.html" class="btn btn-or">Retour à l'accueil</a>
            </div>
          `;
        }
        return;
      }
    } catch (_) {}
  }, 350);

  // Journaliser la rubrique consultée pour la vue Connexions & Activités du Créateur
  try {
    if (typeof enregistrerActiviteUtilisateur === "function" && profil?.role && profil.role !== "en_attente") {
      const urlP = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
      const ongletP = urlP?.get("onglet") || urlP?.get("tab") || "";
      const labelsPages = {
        accueil: "A ouvert le Tableau de bord",
        notes: "Est allé saisir / consulter les notes",
        inscriptionEleve: "Est allé inscrire un élève",
        eleves: "A consulté les classes et la liste des élèves",
        resultats: ongletP === "rapport_general"
          ? "Est allé consulter le Rapport général PDF"
          : (ongletP === "merite" ? "A consulté l'Ordre de mérite" : (ongletP === "rapport" ? "A consulté le Rapport d'évaluation" : "A consulté les Relevés & Résultats")),
        bulletins: "Est allé générer / consulter les bulletins PDF",
        renseignementsEcole: "A ouvert les renseignements et logo de l'école",
        admin: ongletP === "bouclage"
          ? "A ouvert Boucler une composition"
          : (ongletP === "activites"
            ? "A consulté Connexions & Activités"
            : (ongletP === "etablissements"
              ? "A ouvert Établissements & Abonnements à valider"
              : (ongletP === "creer_compte"
                ? "A ouvert Création de comptes personnel"
                : (ongletP === "comptes"
                  ? "A consulté la gestion des comptes et rôles"
                  : (ongletP === "abonnement"
                    ? "A consulté son abonnement"
                    : "A ouvert Gestion des classes & administration")))))
      };
      const libAct = labelsPages[pageActive] || `A consulté ${pageActive || "la plateforme"}`;
      setTimeout(() => {
        enregistrerActiviteUtilisateur({
          actionCode: "consultation_" + (pageActive || "page"),
          actionLabel: libAct,
          page: (typeof window !== "undefined" ? (window.location.pathname.split("/").pop() || "") : "") + (ongletP ? `?onglet=${ongletP}` : ""),
          details: ecoleCible?.nom ? `École : ${ecoleCible.nom}` : "",
          profil: profil,
          ecole: ecoleCible,
          throttleKey: `${profil.id || profil.email || "u"}:${pageActive}:${ongletP}`,
          throttleMs: 45000
        }).catch(() => {});
      }, 450);
    }
  } catch (_) {}
}

function toggleMenuMobile() {
  const sb = document.getElementById("sidebarEl");
  const ov = document.getElementById("overlayMobile");
  if (sb && ov) {
    const ouvert = sb.classList.toggle("ouvert");
    ov.classList.toggle("actif", ouvert);
    if (ouvert) {
      document.body.classList.add("menu-ouvert");
    } else {
      document.body.classList.remove("menu-ouvert");
    }
  }
}

function fermerMenuMobile() {
  const sb = document.getElementById("sidebarEl");
  const ov = document.getElementById("overlayMobile");
  if (sb) sb.classList.remove("ouvert");
  if (ov) ov.classList.remove("actif");
  document.body.classList.remove("menu-ouvert");
}

function toggleSousMenuRenseignementsNav(event) {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  const el = document.getElementById("sidebarSousMenuRenseignements");
  const btn = event?.currentTarget || document.querySelector(".btn-toggle-rens-sub");
  if (!el) return;
  const estMasque = (el.style.display === "none" || (typeof window !== "undefined" && window.getComputedStyle(el).display === "none"));
  if (estMasque) {
    el.style.display = "flex";
    if (btn) btn.textContent = "▼";
    try { localStorage.setItem("SAH_RENS_MENU_FERME", "false"); } catch(_) {}
  } else {
    el.style.display = "none";
    if (btn) btn.textContent = "▶";
    try { localStorage.setItem("SAH_RENS_MENU_FERME", "true"); } catch(_) {}
  }
}

function changerOngletRenseignementsNav(onglet, event) {
  if (event) event.preventDefault();
  if (typeof changerOnglet === "function") {
    changerOnglet(onglet);
  } else {
    window.location.href = "renseignements-ecole.html?onglet=" + encodeURIComponent(onglet);
  }
  const sm = document.getElementById("sidebarSousMenuRenseignements");
  if (sm) sm.style.display = "flex";
  const btnToggle = document.querySelector(".btn-toggle-rens-sub");
  if (btnToggle) btnToggle.textContent = "▼";
  if (typeof fermerMenuMobile === "function") {
    fermerMenuMobile();
  }
}

function toggleSousMenuAdminNav(event) {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  const el = document.getElementById("sidebarSousMenuAdmin");
  const btn = event?.currentTarget || document.querySelector(".btn-toggle-admin-sub");
  if (!el) return;
  const estMasque = (el.style.display === "none" || (typeof window !== "undefined" && window.getComputedStyle(el).display === "none"));
  if (estMasque) {
    el.style.display = "flex";
    if (btn) btn.textContent = "▼";
    try { localStorage.setItem("SAH_ADMIN_MENU_FERME", "false"); } catch(_) {}
  } else {
    el.style.display = "none";
    if (btn) btn.textContent = "▶";
    try { localStorage.setItem("SAH_ADMIN_MENU_FERME", "true"); } catch(_) {}
  }
}

function changerOngletAdminNav(onglet, event) {
  if (event) event.preventDefault();
  if (typeof changerOnglet === "function") {
    changerOnglet(onglet);
  } else {
    window.location.href = "admin.html?onglet=" + encodeURIComponent(onglet);
  }
  const roleNav = window.MON_PROFIL_ACTIF?.role;
  const ongletNorm = normaliserOngletAdmin(onglet, roleNav);
  document.querySelectorAll("#sidebarNav a[data-nav-cle]").forEach(a => {
    const cle = a.getAttribute("data-nav-cle");
    if (cle === "admin") a.classList.toggle("actif", !["etablissements", "bouclage", "activites", "recus", "notifications", "assistance", "avis", "security"].includes(ongletNorm));
    else if (cle === "paiementsAdmin") a.classList.toggle("actif", ongletNorm === "etablissements");
    else if (cle === "notificationsAdmin") a.classList.toggle("actif", ongletNorm === "notifications");
    else if (cle === "assistanceAdmin") a.classList.toggle("actif", ongletNorm === "assistance");
    else if (cle === "bouclage") a.classList.toggle("actif", ongletNorm === "bouclage");
    else if (cle === "recusAdmin") a.classList.toggle("actif", ongletNorm === "recus");
    else if (cle === "activitesAdmin") a.classList.toggle("actif", ongletNorm === "activites");
    else if (cle === "avisAdmin") a.classList.toggle("actif", ongletNorm === "avis");
    else if (cle === "securityAdmin") a.classList.toggle("actif", ongletNorm === "security");
    else if (cle === "classes") a.classList.toggle("actif", ongletNorm === "classes");
  });
  const sm = document.getElementById("sidebarSousMenuAdmin");
  if (sm) sm.style.display = "flex";
  const btnToggle = document.querySelector(".btn-toggle-admin-sub");
  if (btnToggle) btnToggle.textContent = "▼";
  if (typeof fermerMenuMobile === "function") {
    fermerMenuMobile();
  }
}

function toggleSousMenuResultatsNav(event) {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  const el = document.getElementById("sidebarSousMenuResultats");
  const btn = event?.currentTarget || document.querySelector(".btn-toggle-res-sub");
  if (!el) return;
  const estMasque = (el.style.display === "none" || (typeof window !== "undefined" && window.getComputedStyle(el).display === "none"));
  if (estMasque) {
    el.style.display = "flex";
    if (btn) btn.textContent = "▼";
    try { localStorage.setItem("SAH_RES_MENU_FERME", "false"); } catch(_) {}
  } else {
    el.style.display = "none";
    if (btn) btn.textContent = "▶";
    try { localStorage.setItem("SAH_RES_MENU_FERME", "true"); } catch(_) {}
  }
}

function changerOngletResultatsNav(onglet, event) {
  if (event) event.preventDefault();
  if (typeof changerOnglet === "function") {
    changerOnglet(onglet);
  } else {
    window.location.href = "resultats.html?onglet=" + encodeURIComponent(onglet);
  }
  const sm = document.getElementById("sidebarSousMenuResultats");
  if (sm) sm.style.display = "flex";
  const btnToggle = document.querySelector(".btn-toggle-res-sub");
  if (btnToggle) btnToggle.textContent = "▼";
  if (typeof fermerMenuMobile === "function") {
    fermerMenuMobile();
  }
}

if (typeof window !== "undefined") {
  window.fermerMenuMobile = fermerMenuMobile;
  window.toggleMenuMobile = toggleMenuMobile;
  window.toggleSousMenuRenseignementsNav = toggleSousMenuRenseignementsNav;
  window.changerOngletRenseignementsNav = changerOngletRenseignementsNav;
  window.toggleSousMenuAdminNav = toggleSousMenuAdminNav;
  window.changerOngletAdminNav = changerOngletAdminNav;
  window.normaliserOngletAdmin = normaliserOngletAdmin;
  window.toggleSousMenuResultatsNav = toggleSousMenuResultatsNav;
  window.changerOngletResultatsNav = changerOngletResultatsNav;
  window.normaliserOngletResultats = normaliserOngletResultats;
  window.addEventListener("keydown", function(e) {
    if (e.key === "Escape") fermerMenuMobile();
  });
}

function definirEnTete(titre, sousTitre) {
  document.getElementById("topbarTexte").innerHTML = `<h1>${_escLayout(titre)}</h1>${sousTitre ? `<p>${_escLayout(sousTitre)}</p>` : ""}`;
}

async function onChangerEcoleActiveSuperAdmin(nouvEcoleId) {
  if (!nouvEcoleId) return;
  try {
    const estGlobal = (nouvEcoleId === "toutes" || nouvEcoleId === "null");
    const ecoleCibleId = estGlobal ? null : nouvEcoleId;

    if (ecoleCibleId) {
      localStorage.setItem("SAH_ECOLE_ACTIVE_ID", ecoleCibleId);
      localStorage.setItem("vue_superadmin_ecole_id", ecoleCibleId);
    } else {
      localStorage.removeItem("SAH_ECOLE_ACTIVE_ID");
      localStorage.setItem("SAH_ECOLE_ACTIVE_NOM", "Réseau Scolaire Global (Fondateur)");
      localStorage.setItem("vue_superadmin_ecole_id", "toutes");
    }

    // Mettre en cache la nouvelle école si possible
    let nouvelleEcole = null;
    if (ecoleCibleId && typeof supabaseClient !== "undefined") {
      try {
        const { data: ecDb } = await supabaseClient.from("ecoles").select("*").eq("id", ecoleCibleId).single();
        if (ecDb) {
          nouvelleEcole = ecDb;
          localStorage.setItem("SAH_ECOLE_" + ecoleCibleId, JSON.stringify(ecDb));
          if (ecDb.nom) localStorage.setItem("SAH_ECOLE_ACTIVE_NOM", ecDb.nom);
        }
      } catch (_) {}
    }

    const session = typeof getSessionActuelle === "function" ? await getSessionActuelle() : null;
    if (session?.user?.id && typeof supabaseClient !== "undefined") {
      try {
        await supabaseClient.from("profiles").update({ ecole_id: ecoleCibleId }).eq("id", session.user.id);
      } catch (_) {}
    }

    // Mise à jour locale de la session active
    ["SAH_ACTIVE_USER_PROFILE", "SAH_PROFIL_SESSION"].forEach(cle => {
      try {
        const s = localStorage.getItem(cle);
        if (s) {
          const p = JSON.parse(s);
          p.ecole_id = ecoleCibleId;
          p.ecoles = ecoleCibleId ? (nouvelleEcole || p.ecoles) : null;
          localStorage.setItem(cle, JSON.stringify(p));
        }
      } catch (_) {}
    });

    // Mise à jour locale pour réactivité immédiate
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    if (store && store.profiles && session?.user?.id) {
      const p = store.profiles.find(x => x.id === session.user.id);
      if (p) {
        p.ecole_id = ecoleCibleId;
        p.ecoles = ecoleCibleId ? (nouvelleEcole || p.ecoles) : null;
      }
      if (typeof saveLocalStore === "function") saveLocalStore(store);
    }
    window.location.reload();
  } catch (e) {
    console.error("Erreur changement école active :", e);
    window.location.reload();
  }
}

// ─── GESTION DE LA BOÎTE À SUGGESTIONS & GUIDE GLOBAL ───

function getHtmlModalesGlobales(profil = null, ecoleCible = null) {
  return `
    <!-- ═══════════════════════════════════════════════════════════════
         MODALE BOÎTE À SUGGESTIONS (TRANSMISSION DIRECTE AU SUPER ADMIN)
         ═══════════════════════════════════════════════════════════════ -->
    <div id="modaleSuggestionsGlobal" class="modal-overlay" style="display:none;position:fixed;inset:0;width:100vw;height:100vh;height:100dvh;background:rgba(15,23,42,0.72);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);z-index:9999999;align-items:flex-start;justify-content:center;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:12px;box-sizing:border-box;" onclick="if(event.target===this) fermerModaleSuggestions();">
      <div class="modal" style="max-width:620px;width:95%;max-height:90vh;max-height:90dvh;padding:0;border-radius:16px;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;display:block;margin:auto;box-shadow:0 25px 50px -12px rgba(15,23,42,0.4);border:1px solid var(--border);">
        <div style="background:linear-gradient(135deg, var(--navy) 0%, #162C4E 100%);color:#fff;padding:20px 24px;display:flex;justify-content:space-between;align-items:center;">
          <div style="display:flex;align-items:center;gap:10px;">
            <div style="width:38px;height:38px;border-radius:10px;background:rgba(245,158,11,0.2);border:1px solid rgba(245,158,11,0.4);display:flex;align-items:center;justify-content:center;font-size:20px;">💡</div>
            <div>
              <h3 style="margin:0;font-size:17px;font-weight:800;color:#fff;">Boîte à suggestions & idées</h3>
              <p style="margin:2px 0 0 0;font-size:12px;color:#CBD5E1;">Toutes vos idées sont transmises directement au Super Administrateur</p>
            </div>
          </div>
          <button type="button" onclick="fermerModaleSuggestions()" style="background:none;border:none;color:#94A3B8;font-size:24px;cursor:pointer;line-height:1;padding:4px;">&times;</button>
        </div>

        <div style="padding:22px 24px;">
          <div id="zoneOngletsSugAdmin" style="display:${profil?.role === 'super_admin' ? 'flex' : 'none'};gap:8px;margin-bottom:18px;border-bottom:1px solid var(--border);padding-bottom:12px;">
            <button type="button" id="btnOngletDeposerSug" class="btn btn-sm btn-primaire" onclick="basculerVueSuggestion('form')">✍️ Déposer une idée</button>
            <button type="button" id="btnOngletListeSug" class="btn btn-sm btn-fantome" onclick="basculerVueSuggestion('liste')">📬 Suggestions reçues (<span id="compteurSugRecues">0</span>)</button>
          </div>

          <!-- Vue Formulaire pour soumettre -->
          <div id="vueFormulaireSuggestion">
            <form id="formSuggestionEmetteur" onsubmit="event.preventDefault(); soumettreSuggestionFormulaire();">
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px;">
                <div>
                  <label style="display:block;font-size:12px;font-weight:700;color:var(--navy);margin-bottom:4px;">Type de suggestion *</label>
                  <select id="sugTypeSelect" style="width:100%;padding:8px 10px;font-size:13px;border:1px solid var(--border);border-radius:8px;background:#fff;font-weight:600;" required>
                    <option value="Fonctionnalité">✨ Nouvelle fonctionnalité</option>
                    <option value="Calculs & Moyennes">📐 Calculs, Coefficients & Rangs</option>
                    <option value="Bulletins & Impressions">📜 Bulletins, Relevés & PDF</option>
                    <option value="Ergonomie & Rapidité">⚡ Ergonomie, Affichage & Vitesse</option>
                    <option value="Autre suggestion">💬 Autre suggestion ou remarque</option>
                  </select>
                </div>
                <div>
                  <label style="display:block;font-size:12px;font-weight:700;color:var(--navy);margin-bottom:4px;">Objet / Titre court *</label>
                  <input type="text" id="sugTitreInput" placeholder="Ex: Ajouter un bilan par trimestre" style="width:100%;padding:8px 10px;font-size:13px;border:1px solid var(--border);border-radius:8px;" required>
                </div>
              </div>

              <div style="margin-bottom:12px;">
                <label style="display:block;font-size:12px;font-weight:700;color:var(--navy);margin-bottom:4px;">Détails de votre suggestion ou besoin *</label>
                <textarea id="sugContenuTextarea" rows="4" placeholder="Expliquez ce qui vous serait utile, les éventuels ajustements à apporter ou la fonction souhaitée pour votre école..." style="width:100%;padding:10px;font-size:13px;border:1px solid var(--border);border-radius:8px;line-height:1.5;resize:vertical;" required></textarea>
              </div>

              <div style="background:#F8FAFC;border:1px solid var(--border);border-radius:10px;padding:10px 14px;margin-bottom:16px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:12px;color:var(--muted);">
                <div>
                  👤 <b>Auteur :</b> <span id="sugAuteurNom">${_escLayout(profil?.nom_complet || 'Utilisateur')}</span> (<span id="sugAuteurRole">${_escLayout(profil?.role || 'Membre')}</span>)
                </div>
                <div>
                  🏫 <b>Établissement :</b> <span id="sugEcoleNom">${_escLayout((typeof extraireNomEcole === "function" ? extraireNomEcole(ecoleCible, 'ÉCOLE LA RÉFÉRENCE') : (ecoleCible?.nom || 'ÉCOLE LA RÉFÉRENCE')))}</span>
                </div>
              </div>

              <div id="sugMessageStatut" style="display:none;margin-bottom:14px;padding:10px 14px;border-radius:8px;font-size:12.5px;font-weight:600;"></div>

              <div style="display:flex;justify-content:flex-end;gap:10px;align-items:center;">
                <button type="button" class="btn btn-fantome btn-sm" onclick="fermerModaleSuggestions()">Annuler</button>
                <button type="submit" id="btnValiderSug" class="btn btn-sm" style="background:#F59E0B;color:#0F172A;font-weight:800;border:none;padding:9px 18px;border-radius:8px;cursor:pointer;box-shadow:0 2px 8px rgba(245,158,11,0.3);">
                  🚀 Transmettre au Super Admin
                </button>
              </div>
            </form>
          </div>

          <!-- Vue Liste pour Super Admin -->
          <div id="vueListeSuggestionsAdmin" style="display:none;">
            <div id="conteneurListeSuggestions" style="max-height:360px;overflow-y:auto;">
              <div style="text-align:center;padding:24px;color:var(--muted);font-size:13px;">Chargement des suggestions...</div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ═══════════════════════════════════════════════════════════════
         MODALE GUIDE & INFORMATIONS DE FONCTIONNEMENT DU SITE
         ═══════════════════════════════════════════════════════════════ -->
    <div id="modaleGuideFonctionnementGlobal" class="modal-overlay" style="display:none;position:fixed;inset:0;width:100vw;height:100vh;height:100dvh;background:rgba(15,23,42,0.72);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);z-index:9999999;align-items:flex-start;justify-content:center;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:12px;box-sizing:border-box;" onclick="if(event.target===this) fermerModaleGuideFonctionnement();">
      <div class="modal" style="max-width:850px;width:95%;max-height:90vh;max-height:90dvh;padding:0;border-radius:16px;overflow:hidden;margin:auto;box-shadow:0 25px 50px -12px rgba(15,23,42,0.4);border:1px solid var(--border);display:flex;flex-direction:column;">
        <!-- Header -->
        <div style="background:linear-gradient(135deg, var(--navy) 0%, #162C4E 100%);color:#fff;padding:20px 24px;display:flex;justify-content:space-between;align-items:center;flex-shrink:0;">
          <div style="display:flex;align-items:center;gap:12px;">
            <div style="width:40px;height:40px;border-radius:10px;background:rgba(255,255,255,0.15);display:flex;align-items:center;justify-content:center;font-size:22px;">ℹ️</div>
            <div>
              <h3 style="margin:0;font-size:18px;font-weight:800;color:#fff;">Centre d'Information & Guide de Fonctionnement</h3>
              <p style="margin:2px 0 0 0;font-size:12.5px;color:#CBD5E1;">Tout savoir sur le fonctionnement, les calculs, les documents et les règles du site</p>
            </div>
          </div>
          <button type="button" onclick="fermerModaleGuideFonctionnement()" style="background:none;border:none;color:#94A3B8;font-size:26px;cursor:pointer;line-height:1;padding:4px;">&times;</button>
        </div>

        <!-- Onglets thématiques -->
        <div style="background:#F8FAFC;border-bottom:1px solid var(--border);padding:10px 20px;display:flex;gap:8px;overflow-x:auto;flex-shrink:0;">
          <button type="button" class="btn-guide-tab actif" onclick="changerOngletGuide('workflow', this)">🚀 1. Prise en main</button>
          <button type="button" class="btn-guide-tab" onclick="changerOngletGuide('calculs', this)">📊 2. Notes & Calculs</button>
          <button type="button" class="btn-guide-tab" onclick="changerOngletGuide('bulletins', this)">📜 3. Bulletins & PDF</button>
          <button type="button" class="btn-guide-tab" onclick="changerOngletGuide('roles', this)">👥 4. Rôles & Accès</button>
          <button type="button" class="btn-guide-tab" onclick="changerOngletGuide('cgu', this)">⚖️ 5. Conditions & Sécurité</button>
        </div>

        <!-- Corps avec défilement -->
        <div style="padding:22px 24px;overflow-y:auto;-webkit-overflow-scrolling:touch;flex:1;min-height:0;font-size:13.5px;line-height:1.65;color:var(--ink);" id="corpsGuideFonctionnement">
          <!-- Onglet 1 : Workflow -->
          <div id="guideSec_workflow" class="guide-section-contenu">
            <h4 style="color:var(--navy);font-size:16px;font-weight:800;margin-bottom:10px;display:flex;align-items:center;gap:8px;">
              <span>🚀</span> Comment fonctionne la gestion d'un établissement de A à Z ?
            </h4>
            <p style="margin-bottom:14px;color:var(--muted);">
              La plateforme SAH est conçue pour simplifier la vie scolaire sans formulaire complexe :
            </p>
            <div style="display:grid;gap:12px;">
              <div style="background:#fff;border:1px solid var(--border);border-radius:10px;padding:14px 16px;display:flex;gap:12px;align-items:flex-start;">
                <span style="background:var(--navy);color:#fff;width:26px;height:26px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;flex-shrink:0;">1</span>
                <div>
                  <b style="color:var(--navy);">Configuration de l'École :</b> Définissez le nom, le lieu, la devise nationale, le logo officiel et les signataires (Directeur, Maître, Inspecteur) dans <i>Renseignement sur l'école</i>.
                </div>
              </div>
              <div style="background:#fff;border:1px solid var(--border);border-radius:10px;padding:14px 16px;display:flex;gap:12px;align-items:flex-start;">
                <span style="background:var(--navy);color:#fff;width:26px;height:26px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;flex-shrink:0;">2</span>
                <div>
                  <b style="color:var(--navy);">Création des Classes :</b> Créez les classes (Primaire CI, CP, CE1, CE2, CM1, CM2 ou Secondaire 6ème à Terminale) et affectez l'enseignant titulaire.
                </div>
              </div>
              <div style="background:#fff;border:1px solid var(--border);border-radius:10px;padding:14px 16px;display:flex;gap:12px;align-items:flex-start;">
                <span style="background:var(--navy);color:#fff;width:26px;height:26px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;flex-shrink:0;">3</span>
                <div>
                  <b style="color:var(--navy);">Inscriptions des Élèves :</b> Ajoutez les élèves individuellement ou par importation de liste, avec les coordonnées des parents ou tuteurs.
                </div>
              </div>
              <div style="background:#fff;border:1px solid var(--border);border-radius:10px;padding:14px 16px;display:flex;gap:12px;align-items:flex-start;">
                <span style="background:var(--navy);color:#fff;width:26px;height:26px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;flex-shrink:0;">4</span>
                <div>
                  <b style="color:var(--navy);">Saisie des Notes & Résultats :</b> Saisissez les notes par matière et période (Trimestre/Semestre ou Mois/Évaluation). Le tableau de bord calcule instantanément les totaux et les rangs.
                </div>
              </div>
              <div style="background:#fff;border:1px solid var(--border);border-radius:10px;padding:14px 16px;display:flex;gap:12px;align-items:flex-start;">
                <span style="background:var(--navy);color:#fff;width:26px;height:26px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;flex-shrink:0;">5</span>
                <div>
                  <b style="color:var(--navy);">Génération des Bulletins & Rapports :</b> Imprimez en 1 clic les relevés, rapports d'évaluation statistiques et bulletins individuels ou groupés en PDF avec le logo et grand filigrane.
                </div>
              </div>
            </div>
          </div>

          <!-- Onglet 2 : Calculs -->
          <div id="guideSec_calculs" class="guide-section-contenu" style="display:none;">
            <h4 style="color:var(--navy);font-size:16px;font-weight:800;margin-bottom:10px;display:flex;align-items:center;gap:8px;">
              <span>📊</span> Règle mathématique des calculs, coefficients & rangs
            </h4>
            <div style="background:#FFFBF5;border:1px solid #FED7AA;border-radius:10px;padding:14px;margin-bottom:14px;">
              <b style="color:#C2410C;">🏫 Primaire (CI au CM2) :</b>
              <ul style="margin:6px 0 0 20px;line-height:1.6;">
                <li>Chaque matière possède son barème d'évaluation (ex: Écrit /50, Mathématiques /50, Lecture /20, etc.).</li>
                <li><b>Total général</b> = Somme exacte des points obtenus par l'élève.</li>
                <li><b>Total composable maximum</b> = Somme des barèmes maximums de toutes les matières actives.</li>
                <li><b>Moyenne générale sur 20</b> = <code>(Total Points Obtenus / Total Points Composable) × 20</code>.</li>
              </ul>
            </div>
            <div style="background:#EFF6FF;border:1px solid #BFDBFE;border-radius:10px;padding:14px;margin-bottom:14px;">
              <b style="color:#1E3A8A;">🎓 Secondaire / Collège & Lycée :</b>
              <ul style="margin:6px 0 0 20px;line-height:1.6;">
                <li>Les notes sont notées sur 20 avec pondération par coefficients stricts.</li>
                <li><b>Total pondéré</b> = <code>Somme (Note Matière × Coefficient)</code>.</li>
                <li><b>Moyenne générale</b> = <code>Total pondéré / Total des coefficients</code>.</li>
              </ul>
            </div>
            <div style="background:#F8FAFC;border:1px solid var(--border);border-radius:10px;padding:14px;">
              <b style="color:var(--navy);">🏆 Rangs au mérite & ex-æquo :</b>
              <p style="margin:4px 0 0 0;">
                Les élèves sont classés du premier au dernier selon leur moyenne générale décroissante. En cas de moyenne strictement identique, les élèves partagent le même rang ex-æquo (ex: 2ème ex-æquo) et le rang suivant s'ajuste avec équité.
              </p>
            </div>
          </div>

          <!-- Onglet 3 : Bulletins & PDF -->
          <div id="guideSec_bulletins" class="guide-section-contenu" style="display:none;">
            <h4 style="color:var(--navy);font-size:16px;font-weight:800;margin-bottom:10px;display:flex;align-items:center;gap:8px;">
              <span>📜</span> Impression & Format officiel des Bulletins scolaires
            </h4>
            <ul style="margin-left:20px;line-height:1.7;">
              <li><b>Logo d'école :</b> Téléversez le blason ou le logo dans <i>Renseignement sur l'école</i>. Il apparaîtra centré au sommet de chaque bulletin et en grand filigrane élégant au centre de la page.</li>
              <li><b>En-tête officiel :</b> Mentionne la République, le Ministère, la Circonscription scolaire, le nom de l'école et la devise nationale.</li>
              <li><b>Cadre d'évaluation :</b> Détaille pour chaque discipline la note de l'élève, la moyenne de classe, le rang par matière et l'appréciation du maître.</li>
              <li><b>Tableau récapitulatif & Rangs :</b> Affiche le Plus fort point, Plus faible point, Moyenne générale, Rang définitif et décision du conseil des maîtres.</li>
              <li><b>Zone de signature :</b> Signatures officielles du Titulaire de classe et du Chef d'établissement avec date d'édition.</li>
            </ul>
          </div>

          <!-- Onglet 4 : Rôles & Accès -->
          <div id="guideSec_roles" class="guide-section-contenu" style="display:none;">
            <h4 style="color:var(--navy);font-size:16px;font-weight:800;margin-bottom:10px;display:flex;align-items:center;gap:8px;">
              <span>👥</span> Rôles & Matrice des permissions de la plateforme
            </h4>
            <div style="display:grid;gap:10px;">
              <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:10px 14px;">
                <b style="color:var(--orange);">👑 Super Administrateur :</b> Pilotage global multi-écoles, gestion des abonnements, boîtes à suggestions et maintenance du système.
              </div>
              <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:10px 14px;">
                <b style="color:var(--navy);">👔 Directeur :</b> Gestion intégrale de l'école, création des classes, validation des notes, accès aux bulletins et rapports officiels.
              </div>
              <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:10px 14px;">
                <b style="color:#0284C7;">📝 Secrétaire :</b> Inscriptions des élèves, mise à jour des fiches, édition des certificats et listes d'élèves.
              </div>
              <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:10px 14px;">
                <b style="color:#10B981;">👨‍🏫 Enseignant :</b> Gestion de sa classe, saisie des notes par matière, consultation des résultats et suivi des élèves (accès sécurisé sans manipulation des bulletins).
              </div>
            </div>
          </div>

          <!-- Onglet 5 : CGU & Sécurité -->
          <div id="guideSec_cgu" class="guide-section-contenu" style="display:none;">
            <h4 style="color:var(--navy);font-size:16px;font-weight:800;margin-bottom:10px;display:flex;align-items:center;gap:8px;">
              <span>⚖️</span> Conditions Générales d'Utilisation (CGU) & Protection des Données
            </h4>
            <div style="background:#FFFBF5;border:1.5px solid #FED7AA;border-radius:10px;padding:14px;margin-bottom:14px;">
              <b style="color:#B45309;">🔒 Propriété et confidentialité des données scolaires :</b>
              <p style="margin:4px 0 0 0;font-size:13px;line-height:1.5;">
                Chaque établissement scolaire est l'unique propriétaire des données saisies (notes, identités des élèves et coordonnées familiales). La plateforme garantit l'étanchéité absolue entre les écoles.
              </p>
            </div>
            <p style="margin-bottom:8px;"><b>1. Responsabilité de saisie :</b> La direction et le corps enseignant s'engagent à saisir des informations conformes et à préserver la confidentialité de leurs mots de passe.</p>
            <p style="margin-bottom:8px;"><b>2. Sauvegarde & Disponibilité :</b> Les données sont sauvegardées en continu et accessibles 24h/24 en ligne.</p>
            <p style="margin-bottom:14px;"><b>3. Respect du secret pédagogique :</b> Aucun tiers non autorisé ne peut accéder aux résultats d'un élève sans les accès définis par l'école.</p>
            <div style="text-align:right;">
              <button type="button" class="btn btn-sm btn-primaire" onclick="accepterCguSah(); fermerModaleGuideFonctionnement();">
                ✓ J'accepte les Conditions d'Utilisation
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ═══════════════════════════════════════════════════════════════
         MODALE NOTIFICATIONS CRÉATEUR (NOUVEAUX COMPTES & ABONNEMENTS)
         ═══════════════════════════════════════════════════════════════ -->
    <div id="modaleNotificationsCreateur" class="modal-overlay" style="display:none;position:fixed;inset:0;width:100vw;height:100vh;height:100dvh;background:rgba(15,23,42,0.72);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);z-index:9999999;align-items:flex-start;justify-content:center;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:12px;box-sizing:border-box;" onclick="if(event.target===this) fermerModaleNotificationsCreateur();">
      <div class="modal" style="max-width:680px;width:95%;max-height:90vh;max-height:90dvh;padding:0;border-radius:16px;overflow:hidden;margin:auto;box-shadow:0 25px 50px -12px rgba(15,23,42,0.4);border:1px solid var(--border);display:flex;flex-direction:column;">
        <div style="background:linear-gradient(135deg, var(--navy) 0%, #162C4E 100%);color:#fff;padding:18px 22px;display:flex;justify-content:space-between;align-items:center;flex-shrink:0;">
          <div style="display:flex;align-items:center;gap:10px;">
            <div style="width:38px;height:38px;border-radius:10px;background:rgba(255,107,0,0.2);border:1px solid rgba(255,107,0,0.45);display:flex;align-items:center;justify-content:center;font-size:20px;">🔔</div>
            <div>
              <h3 style="margin:0;font-size:17px;font-weight:800;color:#fff;">Notifications Créateur — Nouveaux comptes</h3>
              <p style="margin:2px 0 0 0;font-size:12px;color:#CBD5E1;">Suivez en temps réel chaque nouveau compte ajouté sur la plateforme</p>
            </div>
          </div>
          <button type="button" onclick="fermerModaleNotificationsCreateur()" style="background:none;border:none;color:#94A3B8;font-size:24px;cursor:pointer;line-height:1;padding:4px;">&times;</button>
        </div>
        <div style="padding:12px 20px;background:#F8FAFC;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;flex-shrink:0;">
          <div id="resumeNotifsCreateurModal" style="font-size:12.5px;font-weight:700;color:var(--navy);">Chargement...</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm btn-fantome" onclick="marquerNotifsCreateurLues()" style="margin:0;padding:5px 10px;font-size:11.5px;">✅ Tout marquer comme lu</button>
            <a href="admin.html?onglet=notifications" onclick="fermerModaleNotificationsCreateur()" class="btn btn-sm btn-or" style="margin:0;padding:5px 12px;font-size:11.5px;text-decoration:none;">Ouvrir tout l'historique →</a>
          </div>
        </div>
        <div id="corpsModaleNotificationsCreateur" style="padding:16px 20px;overflow-y:auto;-webkit-overflow-scrolling:touch;flex:1;min-height:0;max-height:60vh;">
          <div style="text-align:center;padding:24px;color:var(--muted);font-size:13px;">Chargement des nouveaux comptes...</div>
        </div>
      </div>
    </div>
    <!-- ═══════════════════════════════════════════════════════════════
         MODALE CLÉ DE RÉCUPÉRATION PERSONNELLE (COPIER / TÉLÉCHARGER / RÉGÉNÉRER)
         ═══════════════════════════════════════════════════════════════ -->
    <div id="modaleMaCleRecuperationGlobal" class="modal-overlay" style="display:none;position:fixed;inset:0;width:100vw;height:100vh;height:100dvh;background:rgba(15,23,42,0.75);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);z-index:9999999;align-items:center;justify-content:center;overflow-y:auto;padding:12px;box-sizing:border-box;" onclick="if(event.target===this) fermerModaleMaCleRecuperation();">
      <div class="modal" style="max-width:500px;width:95%;padding:0;border-radius:16px;overflow:hidden;margin:auto;box-shadow:0 25px 50px -12px rgba(15,23,42,0.45);border:1px solid var(--border);background:#fff;">
        <div style="background:linear-gradient(135deg, var(--navy) 0%, #162C4E 100%);color:#fff;padding:18px 22px;display:flex;justify-content:space-between;align-items:center;">
          <div style="display:flex;align-items:center;gap:10px;">
            <div style="width:38px;height:38px;border-radius:10px;background:rgba(245,158,11,0.2);border:1px solid rgba(245,158,11,0.45);display:flex;align-items:center;justify-content:center;font-size:20px;">🔑</div>
            <div>
              <h3 style="margin:0;font-size:17px;font-weight:800;color:#fff;">Ma clé de récupération personnelle</h3>
              <p style="margin:2px 0 0 0;font-size:12px;color:#CBD5E1;">Réinitialisez votre mot de passe sans e-mail ni téléphone</p>
            </div>
          </div>
          <button type="button" onclick="fermerModaleMaCleRecuperation()" style="background:none;border:none;color:#94A3B8;font-size:24px;cursor:pointer;line-height:1;padding:4px;">&times;</button>
        </div>
        <div style="padding:20px 22px;">
          <p style="margin:0 0 12px 0;font-size:13px;color:#334155;line-height:1.55;">
            Conservez cette clé unique en lieu sûr. Si vous l'utilisez pour réinitialiser votre mot de passe, elle est automatiquement remplacée par une nouvelle clé.
          </p>
          <div id="maCleRecuperationStatut" style="display:none;margin-bottom:12px;padding:10px 12px;border-radius:8px;font-size:12.5px;font-weight:600;"></div>
          <div style="background:#FFFBEB;border:2px dashed #D97706;border-radius:12px;padding:14px;text-align:center;margin-bottom:14px;">
            <div style="font-size:10.5px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#92400E;margin-bottom:6px;">Clé personnelle SAH</div>
            <div id="maCleRecuperationValeur" style="font-family:monospace;font-size:17px;font-weight:900;letter-spacing:1.1px;color:#0A192F;word-break:break-all;user-select:all;">Chargement...</div>
            <div id="maCleRecuperationMeta" style="font-size:11px;color:#78350F;margin-top:6px;"></div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <button type="button" id="btnCopierMaCleGlobal" class="btn btn-primaire btn-sm" style="flex:1;min-width:130px;margin:0;" onclick="copierMaCleRecuperationGlobal()">📋 Copier</button>
            <button type="button" class="btn btn-or btn-sm" style="flex:1;min-width:130px;margin:0;" onclick="telechargerMaCleRecuperationGlobal()">📥 Télécharger (.txt)</button>
          </div>
          <div style="border-top:1px solid #E2E8F0;padding-top:12px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <button type="button" id="btnRegenererMaCleGlobal" class="btn btn-fantome btn-sm" style="margin:0;color:#B45309;border-color:#FCD34D;" onclick="regenererMaCleRecuperationGlobal()">🔄 Générer une nouvelle clé</button>
            <button type="button" class="btn btn-fantome btn-sm" style="margin:0;" onclick="fermerModaleMaCleRecuperation()">Fermer</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function assurerModalesGlobales(profil = null, ecoleCible = null) {
  if (typeof document === "undefined" || !document.body) return;
  if (!document.getElementById("modaleSuggestionsGlobal") || !document.getElementById("modaleGuideFonctionnementGlobal") || !document.getElementById("modaleNotificationsCreateur") || !document.getElementById("modaleMaCleRecuperationGlobal")) {
    let cont = document.getElementById("conteneurModalesGlobalesSah");
    if (!cont) {
      cont = document.createElement("div");
      cont.id = "conteneurModalesGlobalesSah";
      document.body.appendChild(cont);
    }
    cont.innerHTML = getHtmlModalesGlobales(profil, ecoleCible);
  }
}
window.assurerModalesGlobales = assurerModalesGlobales;

let _MA_CLE_RECUP_CACHE = null;

async function ouvrirModaleMaCleRecuperation() {
  try {
    const sb = document.getElementById("sidebarEl");
    const ov = document.getElementById("overlayMobile");
    if (sb) sb.classList.remove("ouvert");
    if (ov) ov.classList.remove("actif");
  } catch (_) {}

  const profil = window.MON_PROFIL_ACTIF || null;
  assurerModalesGlobales(profil);
  const modal = document.getElementById("modaleMaCleRecuperationGlobal");
  if (!modal) return;
  modal.style.display = "flex";

  const valEl = document.getElementById("maCleRecuperationValeur");
  const metaEl = document.getElementById("maCleRecuperationMeta");
  const statEl = document.getElementById("maCleRecuperationStatut");
  if (statEl) statEl.style.display = "none";
  if (valEl) valEl.textContent = "Chargement sécurisé...";
  if (metaEl) metaEl.textContent = "";

  try {
    if (typeof obtenirOuInitialiserMaCleRecuperation !== "function") {
      throw new Error("Module de clé de récupération indisponible.");
    }
    const res = await obtenirOuInitialiserMaCleRecuperation(false);
    _MA_CLE_RECUP_CACHE = res;
    if (valEl) valEl.textContent = res.cle || res.cle_apercu || "Clé non disponible";
    if (metaEl) {
      const idTxt = res.identifiant || profil?.identifiant || profil?.email || "";
      metaEl.textContent = idTxt ? `Identifiant : ${idTxt}` : "";
    }
    if (!res.cle && res.cle_apercu && statEl) {
      statEl.style.display = "block";
      statEl.style.background = "#EFF6FF";
      statEl.style.color = "#1E3A8A";
      statEl.style.border = "1px solid #BFDBFE";
      statEl.textContent = "Par sécurité, la clé en clair n'est affichée qu'à sa génération. Cliquez sur « Générer une nouvelle clé » pour en obtenir une nouvelle à copier/télécharger.";
    }
  } catch (err) {
    if (valEl) valEl.textContent = "Indisponible";
    if (statEl) {
      statEl.style.display = "block";
      statEl.style.background = "#FEF2F2";
      statEl.style.color = "#991B1B";
      statEl.style.border = "1px solid #FECACA";
      statEl.textContent = err?.message || "Impossible de charger votre clé personnelle.";
    }
  }
}
window.ouvrirModaleMaCleRecuperation = ouvrirModaleMaCleRecuperation;

function fermerModaleMaCleRecuperation() {
  const modal = document.getElementById("modaleMaCleRecuperationGlobal");
  if (modal) modal.style.display = "none";
}
window.fermerModaleMaCleRecuperation = fermerModaleMaCleRecuperation;

async function copierMaCleRecuperationGlobal() {
  const cle = _MA_CLE_RECUP_CACHE?.cle || "";
  if (!cle || typeof copierTexteSecurise !== "function") return;
  const ok = await copierTexteSecurise(cle);
  const btn = document.getElementById("btnCopierMaCleGlobal");
  if (ok && btn) {
    btn.textContent = "✅ Clé copiée !";
    setTimeout(() => { btn.textContent = "📋 Copier"; }, 1800);
  }
}
window.copierMaCleRecuperationGlobal = copierMaCleRecuperationGlobal;

function telechargerMaCleRecuperationGlobal() {
  const cle = _MA_CLE_RECUP_CACHE?.cle || "";
  if (!cle || typeof telechargerCleRecuperationTxt !== "function") return;
  const profil = window.MON_PROFIL_ACTIF || {};
  const ecNom = (typeof extraireNomEcole === "function" ? extraireNomEcole(window.ECOLE_ACTIVE_CONFIG || profil.ecoles, "") : (window.ECOLE_ACTIVE_CONFIG?.nom || "")) || "";
  telechargerCleRecuperationTxt({
    cle,
    identifiant: _MA_CLE_RECUP_CACHE?.identifiant || profil.identifiant || profil.email || "",
    nomComplet: _MA_CLE_RECUP_CACHE?.nom_complet || profil.nom_complet || "",
    ecoleNom: ecNom
  });
}
window.telechargerMaCleRecuperationGlobal = telechargerMaCleRecuperationGlobal;

async function regenererMaCleRecuperationGlobal() {
  const btn = document.getElementById("btnRegenererMaCleGlobal");
  const statEl = document.getElementById("maCleRecuperationStatut");
  const valEl = document.getElementById("maCleRecuperationValeur");
  if (btn) { btn.disabled = true; btn.textContent = "Génération..."; }
  try {
    const res = await obtenirOuInitialiserMaCleRecuperation(true);
    _MA_CLE_RECUP_CACHE = res;
    if (valEl) valEl.textContent = res.cle || "";
    if (statEl) {
      statEl.style.display = "block";
      statEl.style.background = "#ECFDF5";
      statEl.style.color = "#065F46";
      statEl.style.border = "1px solid #A7F3D0";
      statEl.textContent = "✅ Nouvelle clé générée ! L'ancienne clé est immédiatement invalidée.";
    }
  } catch (err) {
    if (statEl) {
      statEl.style.display = "block";
      statEl.style.background = "#FEF2F2";
      statEl.style.color = "#991B1B";
      statEl.style.border = "1px solid #FECACA";
      statEl.textContent = err?.message || "Impossible de générer une nouvelle clé.";
    }
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "🔄 Générer une nouvelle clé"; }
  }
}
window.regenererMaCleRecuperationGlobal = regenererMaCleRecuperationGlobal;

// ─── GESTION DE LA BOÎTE À SUGGESTIONS ───
function ouvrirModaleSuggestions(vue = 'form') {
  if (typeof vue !== 'string' || !vue) vue = 'form';

  // Fermer le menu mobile si ouvert
  try {
    const sb = document.getElementById("sidebarEl");
    const ov = document.getElementById("overlayMobile");
    if (sb) sb.classList.remove("ouvert");
    if (ov) ov.classList.remove("actif");
  } catch (_) {}

  // Profil et école synchrones immédiats
  let profil = window.MON_PROFIL_ACTIF;
  if (!profil && typeof localStorage !== "undefined") {
    try {
      const brut = localStorage.getItem("SAH_ACTIVE_USER_PROFILE");
      if (brut) profil = JSON.parse(brut);
    } catch (_) {}
  }

  let ecole = profil?.ecoles || null;
  if (!ecole && typeof localStorage !== "undefined") {
    try {
      const brutEc = localStorage.getItem("SAH_ECOLE_ACTIVE_CONFIG");
      if (brutEc) ecole = JSON.parse(brutEc);
    } catch (_) {}
  }

  assurerModalesGlobales(profil, ecole);

  const modal = document.getElementById("modaleSuggestionsGlobal");
  if (!modal) return;
  modal.style.display = "flex";

  const elNom = document.getElementById("sugAuteurNom");
  const elRole = document.getElementById("sugAuteurRole");
  const elEcole = document.getElementById("sugEcoleNom");
  const zoneAdmin = document.getElementById("zoneOngletsSugAdmin");

  if (elNom) elNom.textContent = profil?.nom_complet || (profil?.prenom ? `${profil.prenom} ${profil.nom}` : "Membre SAH");
  if (elRole) elRole.textContent = profil?.role || "enseignant";
  if (elEcole) elEcole.textContent = (typeof extraireNomEcole === "function") ? extraireNomEcole(ecole || profil?.ecoles, "CS LA MISSION DE DIEU") : (ecole?.nom || profil?.ecoles?.nom || "CS LA MISSION DE DIEU");
  if (zoneAdmin) zoneAdmin.style.display = profil?.role === "super_admin" ? "flex" : "none";

  const msgStatut = document.getElementById("sugMessageStatut");
  if (msgStatut) msgStatut.style.display = "none";

  if (profil?.role === "super_admin") {
    basculerVueSuggestion(vue || 'liste');
    if (typeof actualiserListeSuggestionsAdmin === "function") {
      actualiserListeSuggestionsAdmin().catch(() => {});
    }
  } else {
    basculerVueSuggestion('form');
  }
}
window.ouvrirModaleSuggestions = ouvrirModaleSuggestions;

function fermerModaleSuggestions() {
  const modal = document.getElementById("modaleSuggestionsGlobal");
  if (modal) modal.style.display = "none";
}
window.fermerModaleSuggestions = fermerModaleSuggestions;

function basculerVueSuggestion(vue) {
  const vueForm = document.getElementById("vueFormulaireSuggestion");
  const vueListe = document.getElementById("vueListeSuggestionsAdmin");
  const btnForm = document.getElementById("btnOngletDeposerSug");
  const btnListe = document.getElementById("btnOngletListeSug");

  if (vue === 'liste') {
    if (vueForm) vueForm.style.display = "none";
    if (vueListe) vueListe.style.display = "block";
    if (btnForm) { btnForm.className = "btn btn-sm btn-fantome"; }
    if (btnListe) { btnListe.className = "btn btn-sm btn-primaire"; }
  } else {
    if (vueForm) vueForm.style.display = "block";
    if (vueListe) vueListe.style.display = "none";
    if (btnForm) { btnForm.className = "btn btn-sm btn-primaire"; }
    if (btnListe) { btnListe.className = "btn btn-sm btn-fantome"; }
  }
}
window.basculerVueSuggestion = basculerVueSuggestion;

async function soumettreSuggestionFormulaire() {
  const typeSug = document.getElementById("sugTypeSelect")?.value || "Fonctionnalité";
  const titre = document.getElementById("sugTitreInput")?.value || "";
  const contenu = document.getElementById("sugContenuTextarea")?.value || "";
  const btn = document.getElementById("btnValiderSug");
  const msgStatut = document.getElementById("sugMessageStatut");

  if (!titre.trim() || !contenu.trim()) {
    if (msgStatut) {
      msgStatut.style.display = "block";
      msgStatut.style.background = "#FEF2F2";
      msgStatut.style.color = "#991B1B";
      msgStatut.style.border = "1px solid #FECACA";
      msgStatut.textContent = "⚠️ Veuillez remplir le titre et les détails de votre suggestion.";
    }
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = "⏳ Transmission en cours...";
  }

  try {
    const session = (typeof getSessionActuelle === "function") ? await getSessionActuelle() : null;
    const profil = window.MON_PROFIL_ACTIF || session?.profil || (typeof getLocalSession === "function" && getLocalSession()?.user) || null;
    const ecole = (typeof getEcoleActive === "function") ? getEcoleActive() : null;

    if (typeof envoyerSuggestionSuperAdmin === "function") {
      await envoyerSuggestionSuperAdmin({
        auteurId: profil?.id || null,
        auteurNom: profil?.nom_complet || "Utilisateur SAH",
        auteurRole: profil?.role || "Membre",
        ecoleId: ecole?.id || profil?.ecole_id || null,
        ecoleNom: ecole?.nom || "Non spécifiée",
        typeSuggestion: typeSug,
        titre: titre,
        contenu: contenu,
        contactEmail: profil?.email || ""
      });
    }

    if (msgStatut) {
      msgStatut.style.display = "block";
      msgStatut.style.background = "#ECFDF5";
      msgStatut.style.color = "#065F46";
      msgStatut.style.border = "1px solid #A7F3D0";
      msgStatut.innerHTML = "🎉 <b>Merci beaucoup !</b> Votre suggestion a été enregistrée et notifiée directement au Super Administrateur.";
    }

    // Réinitialiser les champs
    if (document.getElementById("sugTitreInput")) document.getElementById("sugTitreInput").value = "";
    if (document.getElementById("sugContenuTextarea")) document.getElementById("sugContenuTextarea").value = "";

    // Déclencher l'événement pour mettre à jour en temps réel l'interface
    try {
      window.dispatchEvent(new CustomEvent("sah:suggestion_recue"));
    } catch (_) {}

    // Actualiser la pastille suggestions
    await actualiserPastilleSuggestions();

    setTimeout(() => {
      fermerModaleSuggestions();
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = "🚀 Transmettre au Super Admin";
      }
    }, 2000);
  } catch (err) {
    if (msgStatut) {
      msgStatut.style.display = "block";
      msgStatut.style.background = "#FEF2F2";
      msgStatut.style.color = "#991B1B";
      msgStatut.style.border = "1px solid #FECACA";
      msgStatut.textContent = "Erreur lors de la transmission. Veuillez réessayer.";
    }
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = "🚀 Transmettre au Super Admin";
    }
  }
}
window.soumettreSuggestionFormulaire = soumettreSuggestionFormulaire;

async function actualiserListeSuggestionsAdmin() {
  const cont = document.getElementById("conteneurListeSuggestions");
  const compteur = document.getElementById("compteurSugRecues");
  if (!cont) return;

  try {
    const list = typeof listerSuggestions === "function" ? await listerSuggestions() : [];
    if (compteur) compteur.textContent = String(list.length);

    if (list.length === 0) {
      cont.innerHTML = `
        <div style="text-align:center;padding:30px 10px;color:var(--muted);background:#F8FAFC;border-radius:10px;">
          <div style="font-size:28px;margin-bottom:6px;">✨</div>
          <p style="margin:0;font-size:13px;font-weight:600;">Aucune suggestion enregistrée pour le moment.</p>
        </div>
      `;
      return;
    }

    cont.innerHTML = list.map(s => {
      const dateStr = s.created_at ? new Date(s.created_at).toLocaleDateString("fr-FR", { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
      const estEnAttente = s.statut === "en_attente";
      return `
        <div style="background:#fff;border:1px solid ${estEnAttente ? '#FCD34D' : 'var(--border)'};border-radius:10px;padding:12px 14px;margin-bottom:10px;background:${estEnAttente ? '#FFFDF7' : '#fff'};">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:6px;">
            <div>
              <span style="font-size:11px;font-weight:800;background:#FEF3C7;color:#92400E;padding:2px 6px;border-radius:4px;text-transform:uppercase;">${_escLayout(s.type_suggestion || 'Idée')}</span>
              <span style="font-size:12px;color:var(--muted);margin-left:6px;">${_escLayout(dateStr)}</span>
            </div>
            <div>
              ${estEnAttente 
                ? `<button type="button" class="btn btn-sm" onclick="changerStatutSuggestion('${_escJsLayout(s.id)}', 'traitee')" style="background:#10B981;color:#fff;border:none;padding:3px 8px;font-size:11px;border-radius:6px;cursor:pointer;font-weight:700;">✓ Marquer traitée</button>`
                : `<span style="font-size:11px;color:#059669;font-weight:700;">✓ Traitée</span>`
              }
            </div>
          </div>
          <h5 style="margin:0 0 4px 0;font-size:13.5px;color:var(--navy);font-weight:800;">${_escLayout(s.titre)}</h5>
          <p style="margin:0 0 8px 0;font-size:12.5px;color:var(--ink);line-height:1.5;white-space:pre-wrap;">${_escLayout(s.contenu)}</p>
          <div style="font-size:11px;color:var(--muted);border-top:1px dashed #E2E8F0;padding-top:6px;display:flex;justify-content:space-between;flex-wrap:wrap;">
            <span>👤 Auteur : <b>${_escLayout(s.auteur_nom || 'Anonyme')}</b> (${_escLayout(s.auteur_role || 'Rôle')})</span>
            <span>🏫 École : <b>${_escLayout(s.ecole_nom || 'N/A')}</b></span>
          </div>
        </div>
      `;
    }).join("");
  } catch (_) {}
}
window.actualiserListeSuggestionsAdmin = actualiserListeSuggestionsAdmin;

async function changerStatutSuggestion(id, statut) {
  if (typeof marquerSuggestionTraitee === "function") {
    await marquerSuggestionTraitee(id, statut);
    await actualiserListeSuggestionsAdmin();
    await actualiserPastilleSuggestions();
  }
}
window.changerStatutSuggestion = changerStatutSuggestion;

async function actualiserPastilleSuggestions() {
  try {
    const session = (typeof getSessionActuelle === "function") ? await getSessionActuelle() : null;
    const profil = window.MON_PROFIL_ACTIF || session?.profil || (typeof getLocalSession === "function" && getLocalSession()?.user) || null;
    
    // Si super_admin, vérifier le nombre de suggestions en attente
    if (profil?.role === "super_admin") {
      let nb = 0;
      if (typeof compterSuggestionsNonTraitees === "function") {
        nb = await compterSuggestionsNonTraitees();
      } else {
        const raw = localStorage.getItem("sah_suggestions_storage");
        if (raw) {
          try {
            const list = JSON.parse(raw);
            if (Array.isArray(list)) nb = list.filter(s => s.statut === "en_attente").length;
          } catch (_) {}
        }
      }

      // Pastille Topbar
      const pastille = document.getElementById("pastilleSuggestionsTopbar");
      if (pastille) {
        if (nb > 0) {
          pastille.style.display = "inline-flex";
          pastille.textContent = nb > 9 ? "9+" : String(nb);
        } else {
          pastille.style.display = "none";
        }
      }

      // Badge Barre Latérale (Sidebar) pour Super Admin
      const badgeSidebar = document.getElementById("badgeSidebarSuggestions");
      if (badgeSidebar) {
        if (nb > 0) {
          badgeSidebar.style.display = "inline-flex";
          badgeSidebar.textContent = `${nb} nouv.`;
          badgeSidebar.style.background = "#EF4444";
          badgeSidebar.style.color = "#FFFFFF";
          badgeSidebar.style.boxShadow = "0 1px 4px rgba(239, 68, 68, 0.4)";
          badgeSidebar.setAttribute("title", `${nb} suggestion(s) reçue(s) à examiner`);
        } else {
          badgeSidebar.style.display = "none";
        }
      }

      const compteur = document.getElementById("compteurSugRecues");
      if (compteur) compteur.textContent = String(nb);
    } else {
      // Pour les autres membres
      const pastille = document.getElementById("pastilleSuggestionsTopbar");
      if (pastille) pastille.style.display = "none";

      const badgeSidebar = document.getElementById("badgeSidebarSuggestions");
      if (badgeSidebar) {
        badgeSidebar.style.display = "inline-flex";
        badgeSidebar.textContent = "Idée";
        badgeSidebar.style.background = "rgba(255, 255, 255, 0.15)";
        badgeSidebar.style.color = "#FEF3C7";
        badgeSidebar.style.boxShadow = "none";
      }
    }
  } catch (_) {}
}
window.actualiserPastilleSuggestions = actualiserPastilleSuggestions;

// ─── GESTION DU GUIDE DE FONCTIONNEMENT & INFORMATIONS ───
function ouvrirModaleGuideFonctionnement(ongletInitial = 'workflow') {
  if (typeof ongletInitial !== 'string' || !ongletInitial) ongletInitial = 'workflow';

  // Fermer le menu mobile si ouvert
  try {
    const sb = document.getElementById("sidebarEl");
    const ov = document.getElementById("overlayMobile");
    if (sb) sb.classList.remove("ouvert");
    if (ov) ov.classList.remove("actif");
  } catch (_) {}

  assurerModalesGlobales();
  const modal = document.getElementById("modaleGuideFonctionnementGlobal");
  if (!modal) return;
  modal.style.display = "flex";
  changerOngletGuide(ongletInitial);
}
window.ouvrirModaleGuideFonctionnement = ouvrirModaleGuideFonctionnement;

function fermerModaleGuideFonctionnement() {
  const modal = document.getElementById("modaleGuideFonctionnementGlobal");
  if (modal) modal.style.display = "none";
}
window.fermerModaleGuideFonctionnement = fermerModaleGuideFonctionnement;

function changerOngletGuide(ongletId, btnEl = null) {
  if (typeof ongletId !== 'string' || !ongletId) ongletId = 'workflow';

  // Masquer toutes les sections
  const sections = document.querySelectorAll(".guide-section-contenu");
  sections.forEach(s => s.style.display = "none");

  // Activer la section demandée
  const secCible = document.getElementById("guideSec_" + ongletId);
  if (secCible) {
    secCible.style.display = "block";
  } else {
    const fallback = document.getElementById("guideSec_workflow");
    if (fallback) fallback.style.display = "block";
  }

  // Mettre à jour le style des onglets
  const tabs = document.querySelectorAll(".btn-guide-tab");
  tabs.forEach(t => {
    t.style.background = "#fff";
    t.style.color = "var(--navy)";
    t.style.border = "1px solid var(--border)";
    t.style.fontWeight = "600";
  });

  if (btnEl) {
    btnEl.style.background = "var(--navy)";
    btnEl.style.color = "#fff";
    btnEl.style.borderColor = "var(--navy)";
    btnEl.style.fontWeight = "800";
  } else {
    tabs.forEach(t => {
      if (t.getAttribute("onclick")?.includes(`'${ongletId}'`)) {
        t.style.background = "var(--navy)";
        t.style.color = "#fff";
        t.style.borderColor = "var(--navy)";
        t.style.fontWeight = "800";
      }
    });
  }

  // Remonter en haut de page du guide
  const corps = document.getElementById("corpsGuideFonctionnement");
  if (corps) corps.scrollTop = 0;
}
window.changerOngletGuide = changerOngletGuide;

// ─── GESTION DE L'ACCEPTATION DES CONDITIONS D'UTILISATION (CGU) ───
const CGU_STORAGE_KEY = "SAH_CONDITIONS_ACCEPTEES_V1";

function accepterCguSah() {
  try {
    localStorage.setItem(CGU_STORAGE_KEY, "true");
    const banniere = document.getElementById("banniereConsentementCgu");
    if (banniere) banniere.remove();
  } catch (_) {}
}
window.accepterCguSah = accepterCguSah;

function verifierEtAfficherBanniereCgu() {
  try {
    if (localStorage.getItem(CGU_STORAGE_KEY) === "true") return;

    // Si déjà présente, ne pas recréer
    if (document.getElementById("banniereConsentementCgu")) return;

    const div = document.createElement("div");
    div.id = "banniereConsentementCgu";
    div.style.cssText = `
      position: fixed;
      bottom: 16px;
      left: 50%;
      transform: translateX(-50%);
      width: calc(100% - 32px);
      max-width: 820px;
      background: #0A192F;
      color: #FFFFFF;
      border: 1.5px solid #FF6B00;
      border-radius: 14px;
      padding: 14px 20px;
      z-index: 99998;
      box-shadow: 0 20px 30px -10px rgba(0,0,0,0.5);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
      animation: apparitionCgu 0.3s ease-out;
    `;

    div.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;flex:1;min-width:260px;">
        <span style="font-size:24px;flex-shrink:0;">⚖️</span>
        <div style="font-size:12.5px;line-height:1.45;color:#E2E8F0;">
          <b style="color:#FFF;">Conditions d'utilisation & Confidentialité :</b> En naviguant sur SAH Gestion Scolaire, vous acceptez nos règles d'intégrité pédagogique, de protection des données et de fonctionnement.
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:10px;flex-shrink:0;">
        <button type="button" onclick="ouvrirModaleGuideFonctionnement('cgu')" style="background:transparent;border:1px solid #94A3B8;color:#CBD5E1;padding:7px 14px;border-radius:8px;font-size:12px;font-weight:600;cursor:pointer;transition:all 0.2s;">
          📖 Lire les détails
        </button>
        <button type="button" onclick="accepterCguSah()" style="background:#FF6B00;border:none;color:#FFFFFF;padding:7px 18px;border-radius:8px;font-size:12px;font-weight:800;cursor:pointer;box-shadow:0 2px 8px rgba(255,107,0,0.4);transition:all 0.2s;">
          ✓ Accepter & Continuer
        </button>
      </div>
    `;

    document.body.appendChild(div);
  } catch (_) {}
}

// ─── NOTIFICATIONS CRÉATEUR (NOUVEAUX COMPTES & PASTILLES ABONNEMENTS) ───
const KEY_NOTIFS_CREATEUR_VUES_AT = "SAH_CREATEUR_NOTIFS_VUES_AT";

function getSeuilNotifsCreateurMs() {
  try {
    const raw = localStorage.getItem(KEY_NOTIFS_CREATEUR_VUES_AT);
    if (raw) {
      const n = Number(raw);
      if (Number.isFinite(n) && n > 0) return { explicite: true, ms: n };
    }
  } catch (_) {}
  return { explicite: false, ms: Date.now() - (7 * 86400000) };
}

function estCompteNouveauPourCreateur(compte, seuil = null) {
  if (!compte) return false;
  const s = seuil || getSeuilNotifsCreateurMs();
  const ts = Date.parse(compte.created_at || 0) || 0;
  if (!s.explicite) {
    return ts >= s.ms || compte.role === "en_attente" || !compte.role;
  }
  return ts > s.ms;
}
window.estCompteNouveauPourCreateur = estCompteNouveauPourCreateur;

function _appliquerBadgeRond(id, count, maxCap = 99) {
  const el = document.getElementById(id);
  if (!el) return;
  const n = Number(count) || 0;
  if (n > 0) {
    el.textContent = n > maxCap ? `${maxCap}+` : String(n);
    el.style.display = "inline-flex";
  } else {
    el.style.display = "none";
  }
}

async function recupererComptesRecentsCreateur(limite = 60) {
  if (typeof supabaseClient !== "undefined") {
    try {
      const { data, error } = await supabaseClient
        .from("profiles")
        .select("id, email, identifiant, nom_complet, titre, role, demande_role, ecole_id, classe_id, est_solo, created_at, ecoles(nom), classes(nom)")
        .neq("role", "super_admin")
        .order("created_at", { ascending: false })
        .limit(limite);
      if (!error && Array.isArray(data)) return data;
    } catch (_) {}
  }
  if (typeof getLocalStore === "function") {
    const store = getLocalStore();
    if (store && Array.isArray(store.profiles)) {
      return store.profiles
        .filter(p => p && p.role !== "super_admin")
        .sort((a, b) => (Date.parse(b.created_at || 0) || 0) - (Date.parse(a.created_at || 0) || 0))
        .slice(0, limite);
    }
  }
  return [];
}
window.recupererComptesRecentsCreateur = recupererComptesRecentsCreateur;

async function rafraichirNotificationsCreateur() {
  try {
    const profil = window.MON_PROFIL_ACTIF;
    if (!profil || profil.role !== "super_admin") return;

    const [paiements, comptes, demandesAssistance] = await Promise.all([
      (typeof listerPaiementsSuperAdmin === "function" ? listerPaiementsSuperAdmin().catch(() => []) : Promise.resolve([])),
      recupererComptesRecentsCreateur(80).catch(() => []),
      (typeof listerDemandesAssistanceRecuperation === "function" ? listerDemandesAssistanceRecuperation().catch(() => []) : Promise.resolve([]))
    ]);

    const nbPaiementsAttente = Array.isArray(paiements) ? paiements.filter(p => p.statut === "en_attente").length : 0;
    const seuil = getSeuilNotifsCreateurMs();
    const nbNouveauxComptes = Array.isArray(comptes) ? comptes.filter(c => estCompteNouveauPourCreateur(c, seuil)).length : 0;
    const nbAssistanceAttente = Array.isArray(demandesAssistance) ? demandesAssistance.filter(d => d.statut === "en_attente").length : 0;

    window._SAH_CREATEUR_NOTIFS_CACHE = {
      comptes: Array.isArray(comptes) ? comptes : [],
      nbNouveauxComptes,
      nbPaiementsAttente,
      nbAssistanceAttente
    };

    _appliquerBadgeRond("badgeSidebarPaiementsAttente", nbPaiementsAttente);
    _appliquerBadgeRond("badgeSousMenuPaiementsAttente", nbPaiementsAttente);
    _appliquerBadgeRond("badgeDashboardPaiementsAttente", nbPaiementsAttente);
    _appliquerBadgeRond("rondNbPaiementsAttente", nbPaiementsAttente);

    _appliquerBadgeRond("badgeTopbarNotifComptes", nbNouveauxComptes);
    _appliquerBadgeRond("badgeSidebarNotifComptes", nbNouveauxComptes);
    _appliquerBadgeRond("badgeSousMenuNotifComptes", nbNouveauxComptes);
    _appliquerBadgeRond("badgeDashboardNouveauxComptes", nbNouveauxComptes);

    _appliquerBadgeRond("badgeSidebarAssistanceMdp", nbAssistanceAttente);
    _appliquerBadgeRond("badgeSousMenuAssistanceMdp", nbAssistanceAttente);
    _appliquerBadgeRond("badgePanneauAssistanceMdp", nbAssistanceAttente);

    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent("sah:notifs-createur-maj", {
        detail: window._SAH_CREATEUR_NOTIFS_CACHE
      }));
    }
  } catch (_) {}
}
window.rafraichirNotificationsCreateur = rafraichirNotificationsCreateur;

function _formatRoleNotifCreateur(c) {
  if (c?.est_solo) return "👨‍🏫 Enseignant Solo";
  const r = c?.role || "en_attente";
  const map = {
    directeur: "👔 Directeur",
    enseignant: "👨‍🏫 Enseignant",
    secretaire: "📋 Secrétaire",
    en_attente: "⏳ En attente"
  };
  const lib = map[r] || r;
  if (r === "en_attente" && c?.demande_role) {
    return `${lib} (${map[c.demande_role] || c.demande_role})`;
  }
  return lib;
}

function rendreContenuModaleNotificationsCreateur() {
  const corps = document.getElementById("corpsModaleNotificationsCreateur");
  const resume = document.getElementById("resumeNotifsCreateurModal");
  if (!corps) return;
  const cache = window._SAH_CREATEUR_NOTIFS_CACHE;
  const comptes = cache?.comptes || [];
  const seuil = getSeuilNotifsCreateurMs();
  const nbNonLus = comptes.filter(c => estCompteNouveauPourCreateur(c, seuil)).length;

  if (resume) {
    resume.textContent = nbNonLus > 0
      ? `${nbNonLus} nouveau${nbNonLus > 1 ? 'x' : ''} compte${nbNonLus > 1 ? 's' : ''} ajouté${nbNonLus > 1 ? 's' : ''}`
      : "Toutes les notifications sont à jour";
  }

  if (!comptes.length) {
    corps.innerHTML = `<div style="text-align:center;padding:28px;color:var(--muted);font-size:13px;">Aucun compte utilisateur enregistré pour le moment.</div>`;
    return;
  }

  corps.innerHTML = comptes.slice(0, 25).map(c => {
    const estNouveau = estCompteNouveauPourCreateur(c, seuil);
    const dateAff = c.created_at ? new Date(c.created_at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "Date inconnue";
    const ecNom = (Array.isArray(c.ecoles) ? c.ecoles[0]?.nom : c.ecoles?.nom) || (c.est_solo ? "Espace Solo" : "Sans établissement");
    const clNom = Array.isArray(c.classes) ? c.classes[0]?.nom : c.classes?.nom;
    const idAff = c.identifiant || (c.email && !String(c.email).endsWith("@sah-ecole.local") ? c.email : "");
    return `
      <div style="background:${estNouveau ? '#FFFBEB' : '#FFFFFF'};border:1.5px solid ${estNouveau ? '#F59E0B' : '#E2E8F0'};border-radius:10px;padding:12px 14px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
        <div style="min-width:200px;flex:1;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <strong style="color:var(--navy);font-size:13.5px;">${_escLayout((c.titre ? c.titre + ' ' : '') + (c.nom_complet || 'Utilisateur'))}</strong>
            ${estNouveau ? `<span style="background:#EF4444;color:#fff;font-size:10px;font-weight:800;padding:2px 7px;border-radius:9999px;letter-spacing:0.3px;">NOUVEAU</span>` : ''}
            <span class="badge badge-${c.role === 'en_attente' ? 'or' : 'bleu'}" style="font-size:10.5px;">${_escLayout(_formatRoleNotifCreateur(c))}</span>
          </div>
          <div style="font-size:12px;color:#475569;margin-top:4px;">
            🏫 <b>${_escLayout(ecNom)}</b>${clNom ? ` · 📚 ${_escLayout(clNom)}` : ''}${idAff ? ` · 🔑 <code>${_escLayout(idAff)}</code>` : ''}
          </div>
        </div>
        <div style="text-align:right;flex-shrink:0;">
          <div style="font-size:11.5px;color:#64748B;font-weight:600;">🕒 ${_escLayout(dateAff)}</div>
          <a href="admin.html?onglet=comptes" onclick="fermerModaleNotificationsCreateur()" style="display:inline-block;margin-top:5px;font-size:11.5px;font-weight:700;color:var(--orange);text-decoration:none;">Gérer le compte →</a>
        </div>
      </div>
    `;
  }).join("");
}

async function ouvrirModaleNotificationsCreateur() {
  assurerModalesGlobales(window.MON_PROFIL_ACTIF);
  const modal = document.getElementById("modaleNotificationsCreateur");
  if (!modal) return;
  modal.style.display = "flex";
  if (!window._SAH_CREATEUR_NOTIFS_CACHE) {
    await rafraichirNotificationsCreateur();
  } else {
    rafraichirNotificationsCreateur().then(() => {
      if (modal.style.display === "flex") rendreContenuModaleNotificationsCreateur();
    });
  }
  rendreContenuModaleNotificationsCreateur();
}
window.ouvrirModaleNotificationsCreateur = ouvrirModaleNotificationsCreateur;

function fermerModaleNotificationsCreateur() {
  const modal = document.getElementById("modaleNotificationsCreateur");
  if (modal) modal.style.display = "none";
}
window.fermerModaleNotificationsCreateur = fermerModaleNotificationsCreateur;

function marquerNotifsCreateurLues() {
  try {
    localStorage.setItem(KEY_NOTIFS_CREATEUR_VUES_AT, String(Date.now()));
  } catch (_) {}
  if (window._SAH_CREATEUR_NOTIFS_CACHE) {
    window._SAH_CREATEUR_NOTIFS_CACHE.nbNouveauxComptes = 0;
  }
  _appliquerBadgeRond("badgeTopbarNotifComptes", 0);
  _appliquerBadgeRond("badgeSidebarNotifComptes", 0);
  _appliquerBadgeRond("badgeSousMenuNotifComptes", 0);
  _appliquerBadgeRond("badgeDashboardNouveauxComptes", 0);
  rendreContenuModaleNotificationsCreateur();
  if (typeof window.dispatchEvent === "function") {
    window.dispatchEvent(new CustomEvent("sah:notifs-createur-maj", {
      detail: window._SAH_CREATEUR_NOTIFS_CACHE || { comptes: [], nbNouveauxComptes: 0, nbPaiementsAttente: 0 }
    }));
  }
}
window.marquerNotifsCreateurLues = marquerNotifsCreateurLues;

// Écouteurs globaux pour synchronisation en temps réel
if (typeof window !== "undefined") {
  window.addEventListener("sah:suggestion_recue", () => {
    actualiserPastilleSuggestions();
  });
  window.addEventListener("storage", (e) => {
    if (e && e.key === "sah_suggestions_storage") {
      actualiserPastilleSuggestions();
    }
    if (e && e.key === KEY_NOTIFS_CREATEUR_VUES_AT) {
      rafraichirNotificationsCreateur();
    }
  });
  // Rafraîchissement périodique en arrière-plan pour le Super Admin
  setInterval(() => {
    if (window.MON_PROFIL_ACTIF?.role === "super_admin") {
      actualiserPastilleSuggestions();
      rafraichirNotificationsCreateur();
    }
  }, 20000);
}

// Initialisations au chargement du document
function initialiserGlobalesSah() {
  try {
    assurerModalesGlobales();
    verifierEtAfficherBanniereCgu();
    actualiserPastilleSuggestions();
  } catch (_) {}
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialiserGlobalesSah);
  } else {
    initialiserGlobalesSah();
  }
}

function rafraichirSidebarRoleEnseignant(estSecondaireOuSup = false) {
  if (!estSecondaireOuSup || typeof document === "undefined") return;
  const lienInsc = document.querySelector('#sidebarNav a[data-nav-cle="inscriptionEleve"]');
  if (lienInsc) lienInsc.style.display = "none";
  const lienElevesSpan = document.querySelector('#sidebarNav a[data-nav-cle="eleves"] span');
  if (lienElevesSpan) lienElevesSpan.textContent = "Effectifs de l'école";
  const suffix = document.getElementById("sidebarClasseProfilSuffix");
  if (suffix) suffix.textContent = "";
}

function rafraichirNomProfilSidebar(nomComplet, titre = "") {
  if (typeof document === "undefined") return;
  const el = document.getElementById("sidebarNomProfil");
  if (el) {
    el.textContent = `${titre || ""} ${nomComplet || ""}`.trim();
  }
}

function ouvrirModalModifierNomProfil(opts = {}) {
  if (typeof document === "undefined") return;
  const profilId = opts.id || window.MON_PROFIL_ACTIF?.id || "";
  if (!profilId) return;
  const nomInit = String(opts.nom_complet || "").trim();
  const titreInit = String(opts.titre || "M.").trim() || "M.";
  const roleCible = String(opts.role || "");
  const estMoi = window.MON_PROFIL_ACTIF && String(window.MON_PROFIL_ACTIF.id) === String(profilId);
  const titres = ["M.", "Mme", "Mlle", "Dr", "Prof.", "Pr.", "Me", "Sr.", "Fr."];
  if (!titres.includes(titreInit)) titres.unshift(titreInit);

  const ancien = document.getElementById("modalSahModifierNomProfil");
  if (ancien) ancien.remove();

  const wrap = document.createElement("div");
  wrap.id = "modalSahModifierNomProfil";
  wrap.style.cssText = "position:fixed;inset:0;background:rgba(15,23,42,0.62);z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px;";
  const roleLabel = estMoi ? "mon nom" : (roleCible === "secretaire" ? "la secrétaire" : (roleCible === "directeur" ? "le directeur" : "l'enseignant"));
  wrap.innerHTML = `
    <div style="background:#fff;border-radius:14px;width:100%;max-width:440px;padding:22px;box-shadow:0 20px 50px rgba(15,23,42,0.28);font-family:inherit;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
        <h3 style="margin:0;color:#0A192F;font-size:17px;">✏️ Modifier ${estMoi ? "mon nom" : "le nom de " + _escLayout(roleLabel)}</h3>
        <button type="button" id="btnFermerModNom" style="background:none;border:none;font-size:20px;cursor:pointer;color:#64748B;line-height:1;">×</button>
      </div>
      <div style="margin-bottom:12px;">
        <label style="display:block;font-size:12.5px;font-weight:700;color:#334155;margin-bottom:4px;">Civilité / Titre</label>
        <select id="inputModNomTitre" style="width:100%;padding:9px 10px;border:1.5px solid #CBD5E1;border-radius:8px;font-size:14px;background:#fff;box-sizing:border-box;">
          ${titres.map(t => `<option value="${_escLayout(t)}" ${t === titreInit ? "selected" : ""}>${_escLayout(t)}</option>`).join("")}
        </select>
      </div>
      <div style="margin-bottom:10px;">
        <label style="display:block;font-size:12.5px;font-weight:700;color:#334155;margin-bottom:4px;">Nom et prénoms complets *</label>
        <input id="inputModNomComplet" type="text" maxlength="120" value="${_escLayout(nomInit)}" placeholder="Ex: KOFFI Jean-Pierre" style="width:100%;padding:9px 12px;border:1.5px solid #CBD5E1;border-radius:8px;font-size:14px;box-sizing:border-box;">
      </div>
      <p style="font-size:11.5px;color:#64748B;margin:0 0 14px 0;">
        La mise à jour s'applique immédiatement au compte, aux listes de classes (titulaires) et aux affectations.
      </p>
      <div id="msgModNomProfil" style="display:none;margin-bottom:10px;padding:8px 10px;border-radius:8px;font-size:12.5px;font-weight:600;"></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" id="btnAnnulerModNom" style="padding:8px 14px;border:1px solid #CBD5E1;background:#fff;color:#334155;border-radius:8px;font-weight:700;cursor:pointer;">Annuler</button>
        <button type="button" id="btnValiderModNom" style="padding:8px 16px;border:none;background:#0A192F;color:#fff;border-radius:8px;font-weight:700;cursor:pointer;">💾 Enregistrer</button>
      </div>
    </div>
  `;
  document.body.appendChild(wrap);

  const fermer = () => wrap.remove();
  wrap.querySelector("#btnFermerModNom").onclick = fermer;
  wrap.querySelector("#btnAnnulerModNom").onclick = fermer;
  wrap.addEventListener("click", (ev) => { if (ev.target === wrap) fermer(); });

  const inputNom = wrap.querySelector("#inputModNomComplet");
  const inputTitre = wrap.querySelector("#inputModNomTitre");
  const msgEl = wrap.querySelector("#msgModNomProfil");
  const btnOk = wrap.querySelector("#btnValiderModNom");
  setTimeout(() => { inputNom.focus(); inputNom.select(); }, 50);

  const afficherErr = (t) => {
    msgEl.style.display = "block";
    msgEl.style.background = "#FEF2F2";
    msgEl.style.color = "#B91C1C";
    msgEl.style.border = "1px solid #FECACA";
    msgEl.textContent = t;
  };

  btnOk.onclick = async () => {
    const nouvNom = inputNom.value.trim().replace(/\s+/g, " ");
    const nouvTitre = inputTitre.value.trim() || "M.";
    if (nouvNom.length < 2) {
      return afficherErr("Le nom complet doit contenir au moins 2 caractères.");
    }
    btnOk.disabled = true;
    btnOk.textContent = "Enregistrement...";
    try {
      if (typeof modifierNomProfilDb !== "function") {
        throw new Error("Fonction de mise à jour indisponible.");
      }
      await modifierNomProfilDb(profilId, nouvNom, nouvTitre);
      if (estMoi && window.MON_PROFIL_ACTIF) {
        window.MON_PROFIL_ACTIF.nom_complet = nouvNom;
        window.MON_PROFIL_ACTIF.titre = nouvTitre;
        rafraichirNomProfilSidebar(nouvNom, nouvTitre);
      }
      if (typeof opts.onSuccess === "function") {
        try { await opts.onSuccess({ id: profilId, nom_complet: nouvNom, titre: nouvTitre }); } catch (_) {}
      }
      fermer();
    } catch (err) {
      afficherErr(err?.message || String(err));
      btnOk.disabled = false;
      btnOk.textContent = "💾 Enregistrer";
    }
  };
  inputNom.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") { ev.preventDefault(); btnOk.click(); }
    if (ev.key === "Escape") fermer();
  });
}

function ouvrirModalModifierMonNom() {
  const me = window.MON_PROFIL_ACTIF;
  if (!me || !me.id) return;
  ouvrirModalModifierNomProfil({
    id: me.id,
    nom_complet: me.nom_complet || "",
    titre: me.titre || "M.",
    role: me.role || "",
    onSuccess: async () => {
      if (typeof window.onApresModifNomProfilGlobal === "function") {
        try { await window.onApresModifNomProfilGlobal(); } catch (_) {}
      }
    }
  });
}

if (typeof window !== "undefined") {
  window.rafraichirSidebarRoleEnseignant = rafraichirSidebarRoleEnseignant;
  window.rafraichirNomProfilSidebar = rafraichirNomProfilSidebar;
  window.ouvrirModalModifierNomProfil = ouvrirModalModifierNomProfil;
  window.ouvrirModalModifierMonNom = ouvrirModalModifierMonNom;
}


