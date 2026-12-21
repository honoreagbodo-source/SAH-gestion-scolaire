// ============================================================
//  SAH — GESTION DES ABONNEMENTS, QUOTAS & RESTRICTIONS (F CFA)
// ============================================================

// Quotas stricts pour le mode gratuit (exploration libre, sans démarrage d'activité)
const QUOTA_ESSAI_DOCS = 0; // 0 document gratuit : l'impression et le téléchargement nécessitent un abonnement actif
const LIMITE_ELEVES_GRATUIT = 0; // L'inscription d'élèves nécessite l'activation d'un abonnement
const DUREE_ESSAI_JOURS = 3; // Durée indicative d'essai
const DUREE_ABONNEMENT_MOIS = 9; // Une année scolaire = 9 mois à compter de la validation du compte

function calculerDateFin9Mois(dateDebut = new Date()) {
  const d = new Date(dateDebut);
  if (isNaN(d.getTime())) {
    return new Date(Date.now() + 270 * 86400000).toISOString();
  }
  const jourInitial = d.getDate();
  d.setMonth(d.getMonth() + DUREE_ABONNEMENT_MOIS);
  if (d.getDate() < jourInitial) {
    d.setDate(0);
  }
  return d.toISOString();
}

function calculerDecompteAbonnement(abo) {
  if (!abo) return null;
  if (abo.statut === "expire") {
    const finFr = abo.date_fin ? new Date(abo.date_fin).toLocaleDateString("fr-FR") : "";
    return {
      expire: true,
      suspendu: false,
      mois: 0,
      jours: 0,
      joursTotaux: 0,
      libelle: finFr ? `⛔ Expiré le ${finFr}` : "⛔ Abonnement expiré",
      dateFinIso: abo.date_fin || null,
      dateFinFr: finFr
    };
  }
  if (abo.statut === "suspendu" || abo.statut === "en_pause") {
    return {
      expire: false,
      suspendu: true,
      mois: 0,
      jours: 0,
      joursTotaux: 0,
      libelle: "⏸️ École mise en pause",
      dateFinIso: abo.date_fin || null,
      dateFinFr: abo.date_fin ? new Date(abo.date_fin).toLocaleDateString("fr-FR") : ""
    };
  }
  if (abo.plan === "gratuit" || abo.statut !== "actif") {
    return null;
  }

  const dateDebutRef = abo.date_debut || new Date().toISOString();
  const dateFinIso = abo.date_fin || calculerDateFin9Mois(dateDebutRef);
  const fin = new Date(dateFinIso);
  const maintenant = new Date();
  if (isNaN(fin.getTime())) return null;

  const diffMs = fin.getTime() - maintenant.getTime();
  if (diffMs <= 0) {
    return {
      expire: true,
      suspendu: false,
      mois: 0,
      jours: 0,
      joursTotaux: 0,
      libelle: `⛔ Expiré le ${fin.toLocaleDateString("fr-FR")}`,
      dateFinIso,
      dateFinFr: fin.toLocaleDateString("fr-FR")
    };
  }

  const joursTotaux = Math.max(1, Math.ceil(diffMs / 86400000));
  let mois = (fin.getFullYear() - maintenant.getFullYear()) * 12 + (fin.getMonth() - maintenant.getMonth());
  const testDate = new Date(maintenant.getTime());
  testDate.setMonth(testDate.getMonth() + mois);
  if (testDate.getTime() > fin.getTime()) {
    mois--;
    testDate.setTime(maintenant.getTime());
    testDate.setMonth(testDate.getMonth() + mois);
  }
  const resteMs = fin.getTime() - testDate.getTime();
  const jours = Math.max(0, Math.floor(resteMs / 86400000));

  let libelle = "";
  if (mois >= 1) {
    libelle = jours > 0
      ? `⏳ ${mois} mois et ${jours} j restant${jours > 1 ? "s" : ""}`
      : `⏳ ${mois} mois restant${mois > 1 ? "s" : ""}`;
  } else {
    libelle = `⏳ ${joursTotaux} jour${joursTotaux > 1 ? "s" : ""} restant${joursTotaux > 1 ? "s" : ""}`;
  }

  return {
    expire: false,
    suspendu: false,
    mois,
    jours,
    joursTotaux,
    libelle,
    dateFinIso,
    dateFinFr: fin.toLocaleDateString("fr-FR")
  };
}

function formaterMontantFcfa(montantFcfa) {
  const montantNum = Number(montantFcfa) || 0;
  return `${Math.round(montantNum).toLocaleString('fr-FR')} F CFA`;
}

// ─── MODULES APPLICATIFS ───
const MODULES_DISPONIBLES = [
  {
    id: "notes_bulletins",
    nom: "Notes & Bulletins",
    icone: "📊",
    description: "Saisie des notes, relevés de notes, ordre de mérite et bulletins officiels en PDF.",
    obligatoire: true
  }
];

// Formules annuelles officielles SAH Gestion Scolaire
const FORMULES_PREDEFINIES = [
  {
    id: "gratuit",
    nom: "Inscription Gratuite",
    classesMax: 999,
    elevesMax: 0,
    prixBase: 0,
    cycleAutorise: "tous",
    bulletinsInclus: false,
    modules: ["notes_bulletins"],
    badge: "🎁 1er Rang · 0 F · Classes illimitées",
    description: "Ouverture gratuite quel que soit le nombre de classes pour explorer l'espace librement. Abonnement demandé au démarrage des activités."
  },
  {
    id: "basique",
    nom: "Basique (Enseignant seul)",
    classesMax: 1,
    elevesMax: 999999,
    prixBase: 2500,
    cycleAutorise: "primaire",
    bulletinsInclus: false,
    modules: ["notes_bulletins"],
    badge: "👤 1 enseignant Primaire · 1 classe · 9 mois",
    description: "Réservé au Primaire uniquement (Maternelle à CM2, 1 seul enseignant et 1 seule classe, valable 9 mois) : élèves, saisie des notes, classements et relevés (sans bulletins PDF)."
  },
  {
    id: "primaire_sans_bulletin",
    nom: "École Primaire (Sans bulletin)",
    classesMax: 6,
    elevesMax: 999999,
    prixBase: 7500,
    cycleAutorise: "primaire",
    bulletinsInclus: false,
    modules: ["notes_bulletins"],
    badge: "0-6 classes · 9 mois · Sans bulletin",
    description: "École primaire seule (0 à 6 classes, valable 9 mois) : élèves, saisie des notes, classements et relevés (sans bulletins PDF)."
  },
  {
    id: "primaire_avec_bulletin",
    nom: "Primaire + Bulletins (1 cycle)",
    classesMax: 15,
    elevesMax: 999999,
    prixBase: 10000,
    cycleAutorise: "primaire",
    bulletinsInclus: true,
    modules: ["notes_bulletins"],
    badge: "⭐ 1 cycle (Primaire) · 15 classes · 9 mois",
    description: "Un seul cycle : École primaire (Maternelle à CM2, limite 15 classes, valable 9 mois) avec saisie des notes, classements, relevés et bulletins PDF inclus."
  },
  {
    id: "college_seul",
    nom: "Collège (1 cycle)",
    classesMax: 4,
    elevesMax: 999999,
    prixBase: 10000,
    cycleAutorise: "college",
    bulletinsInclus: true,
    modules: ["notes_bulletins"],
    badge: "📘 1 cycle (Collège) · 4 classes · 9 mois",
    description: "Un seul cycle : Collège (6e à 3e, jusqu'à 4 classes, valable 9 mois) avec professeurs par matière, coefficients et bulletins officiels."
  },
  {
    id: "lycee_general_seul",
    nom: "Lycée Général (1 cycle)",
    classesMax: 12,
    elevesMax: 999999,
    prixBase: 10000,
    cycleAutorise: "lycee_general",
    bulletinsInclus: true,
    modules: ["notes_bulletins"],
    badge: "🎓 1 cycle (Lycée général) · 9 mois",
    description: "Un seul cycle : Lycée d'enseignement général (séries A4, C, D & personnalisées, valable 9 mois) avec bulletins PDF, rangs classe/série/niveau et PV de délibération."
  },
  {
    id: "lycee_technique_seul",
    nom: "Lycée Technique (1 cycle)",
    classesMax: 12,
    elevesMax: 999999,
    prixBase: 10000,
    cycleAutorise: "lycee_technique",
    bulletinsInclus: true,
    modules: ["notes_bulletins"],
    badge: "⚙️ 1 cycle (Lycée technique) · 9 mois",
    description: "Un seul cycle : Lycée technique (séries G1–G3, F1–F4 & spécialités, valable 9 mois) avec TP, évaluations professionnelles, bulletins et PV PDF."
  },
  {
    id: "professionnel_seul",
    nom: "Établissement Professionnel (1 cycle)",
    classesMax: 12,
    elevesMax: 999999,
    prixBase: 10000,
    cycleAutorise: "professionnel",
    bulletinsInclus: true,
    modules: ["notes_bulletins"],
    badge: "🛠️ 1 cycle (Professionnel) · 9 mois",
    description: "Un seul cycle : Établissement d'enseignement professionnel (filières, ateliers, stages, valable 9 mois) avec bulletins pro et attestations PDF."
  },
  {
    id: "centre_formation_seul",
    nom: "Centre de Formation (1 cycle)",
    classesMax: 12,
    elevesMax: 999999,
    prixBase: 10000,
    cycleAutorise: "centre_formation",
    bulletinsInclus: true,
    modules: ["notes_bulletins"],
    badge: "🧰 1 cycle (Formation) · 9 mois",
    description: "Un seul cycle : Centre de formation professionnelle et technique (modes modulaire, semestriel, trimestriel ou session, valable 9 mois) avec certificats et attestations PDF."
  },
  {
    id: "vip",
    nom: "VIP — Tout inclus (Illimité)",
    classesMax: 999,
    elevesMax: 999999,
    prixBase: 22000,
    cycleAutorise: "tous",
    bulletinsInclus: true,
    modules: ["notes_bulletins"],
    badge: "👑 Tous cycles & formations · Illimité (9 mois)",
    description: "Accès complet illimité pendant 9 mois : Primaire, Collège, Lycée général, Lycée technique, Établissement professionnel et Centre de formation. Tous bulletins, relevés, attestations, certificats et PV PDF inclus."
  }
];

function resoudreFormuleParId(planRaw) {
  const brut = String(planRaw || "").toLowerCase().trim();
  const alias = {
    "solo": "basique",
    "solo_pro": "basique",
    "basique": "basique",
    "decouverte": "primaire_sans_bulletin",
    "primaire_sans_bulletin": "primaire_sans_bulletin",
    "primaire_7500": "primaire_sans_bulletin",
    "standard": "primaire_avec_bulletin",
    "primaire_avec_bulletin": "primaire_avec_bulletin",
    "primaire_10000": "primaire_avec_bulletin",
    "college": "college_seul",
    "college_seul": "college_seul",
    "lycee": "lycee_general_seul",
    "lycee_general": "lycee_general_seul",
    "lycee_general_seul": "lycee_general_seul",
    "lycee_technique": "lycee_technique_seul",
    "lycee_technique_seul": "lycee_technique_seul",
    "technique": "lycee_technique_seul",
    "professionnel": "professionnel_seul",
    "professionnel_seul": "professionnel_seul",
    "pro_seul": "professionnel_seul",
    "centre_formation": "centre_formation_seul",
    "centre_formation_seul": "centre_formation_seul",
    "formation": "centre_formation_seul",
    "formation_seul": "centre_formation_seul",
    "pro": "vip",
    "sur_mesure": "vip",
    "institutionnel": "vip",
    "etablissement": "vip",
    "complet": "vip",
    "premium": "vip",
    "enterprise": "vip",
    "vip": "vip",
    "gratuit": "gratuit"
  };
  const idNormalise = alias[brut] || null;
  return FORMULES_PREDEFINIES.find(f => f.id === idNormalise) || null;
}

// Pass & formules d'activation rapide (activités & bulletins)
const PASS_TELECHARGEMENT_RAPIDE = [
  {
    id: "basique",
    planCible: "basique",
    nom: "Basique (1 enseignant Primaire)",
    quota: 999999,
    montant: 2500,
    inclutBulletins: false,
    badge: "👤 1 classe Primaire · 9 mois · Sans bulletin",
    description: "1 seul enseignant du Primaire et 1 seule classe pendant 9 mois : élèves, saisie des notes et relevés."
  },
  {
    id: "primaire_sans_bulletin",
    planCible: "primaire_sans_bulletin",
    nom: "Primaire (Sans bulletin)",
    quota: 999999,
    montant: 7500,
    inclutBulletins: false,
    badge: "📘 0–6 classes · 9 mois",
    description: "École primaire seule (0 à 6 classes, 9 mois) : élèves, notes et relevés (sans bulletins)."
  },
  {
    id: "primaire_avec_bulletin",
    planCible: "primaire_avec_bulletin",
    nom: "Primaire + Bulletins (1 cycle)",
    quota: 999999,
    montant: 10000,
    inclutBulletins: true,
    badge: "⭐ 1 cycle · Jusqu'à 15 classes · 9 mois",
    description: "Cycle Primaire seul (limite 15 classes, 9 mois) avec tous les bulletins PDF inclus."
  },
  {
    id: "college_seul",
    planCible: "college_seul",
    nom: "Collège (1 cycle · 4 classes)",
    quota: 999999,
    montant: 10000,
    inclutBulletins: true,
    badge: "📘 1 cycle · Tous trimestres · 9 mois",
    description: "Cycle Collège seul (4 classes, 9 mois) avec bulletins de tous les trimestres inclus."
  },
  {
    id: "lycee_general_seul",
    planCible: "lycee_general_seul",
    nom: "Lycée Général (1 cycle)",
    quota: 999999,
    montant: 10000,
    inclutBulletins: true,
    badge: "🎓 1 cycle · Séries A4, C, D · 9 mois",
    description: "Lycée général seul (9 mois) : séries, bulletins PDF, classements multi-niveaux et PV."
  },
  {
    id: "lycee_technique_seul",
    planCible: "lycee_technique_seul",
    nom: "Lycée Technique (1 cycle)",
    quota: 999999,
    montant: 10000,
    inclutBulletins: true,
    badge: "⚙️ 1 cycle · Séries G1–G3, F1–F4 · 9 mois",
    description: "Lycée technique seul (9 mois) : filières, TP, stages, bulletins techniques et PV PDF."
  },
  {
    id: "professionnel_seul",
    planCible: "professionnel_seul",
    nom: "Établissement Pro (1 cycle)",
    quota: 999999,
    montant: 10000,
    inclutBulletins: true,
    badge: "🛠️ 1 cycle · Ateliers & stages · 9 mois",
    description: "Établissement professionnel seul (9 mois) : filières, bulletins pro et attestations PDF."
  },
  {
    id: "centre_formation_seul",
    planCible: "centre_formation_seul",
    nom: "Centre de Formation (1 cycle)",
    quota: 999999,
    montant: 10000,
    inclutBulletins: true,
    badge: "🧰 1 cycle · Modulaire / Session · 9 mois",
    description: "Centre de formation seul (9 mois) : modules, certificats, attestations et relevés PDF."
  },
  {
    id: "vip",
    planCible: "vip",
    nom: "VIP — Tout inclus (Illimité)",
    quota: 999999,
    montant: 22000,
    inclutBulletins: true,
    badge: "👑 Tous cycles & formations · 9 mois",
    description: "Tout inclus (Primaire, Collège, Lycée général, Lycée technique, Pro & Centre de formation) — classes & documents illimités (9 mois)."
  }
];

// ─── MOYENS DE PAIEMENT TOGO & INTERNATIONAL ───
const MOYENS_PAIEMENT_TOGO = [
  {
    id: "moov_money",
    nom: "Moov Money (Flooz Togo)",
    reseau: "Moov Africa Togo",
    badge: "📲 Moov Money · USSD & PI-SPI",
    icone: "📲",
    couleur: "#005BA6",
    numeroOfficiel: "+228 97 29 39 61",
    numeroCourt: "97293961",
    ussdPattern: "*155*1*1*97293961*{MONTANT}#",
    codePiSpi: "ce21f29c-d96a-4d7c-bbad-2c72c4cf4a3a",
    instruction: "Composez le code USSD direct (*155*1*1*97293961*Montant#) et confirmez simplement avec votre code secret, ou utilisez le code PI-SPI."
  },
  {
    id: "mixx_money",
    nom: "Mixx Money (Mixx by Yas / Togocom)",
    reseau: "Togocom (Mixx)",
    badge: "⚡ Mixx Money · USSD & PI-SPI",
    icone: "⚡",
    couleur: "#F7931E",
    numeroOfficiel: "+228 91 99 00 26",
    numeroCourt: "91990026",
    ussdPattern: "*145*1*{MONTANT}*91990026#",
    codePiSpi: "2842c3d2-ded1-4191-a63e-8c7c09be8c9a",
    instruction: "Composez le code USSD direct (*145*1*Montant*91990026#) et confirmez simplement avec votre code secret, ou utilisez le code PI-SPI."
  },
  {
    id: "paypal",
    nom: "PayPal International",
    reseau: "PayPal",
    badge: "🌐 PayPal & Cartes Bancaires",
    icone: "🅿️",
    couleur: "#003087",
    compteOfficiel: "honoresossou71@gmail.com",
    lienDirect: "https://www.paypal.com",
    instruction: "Règlement sécurisé par solde PayPal ou Carte Bancaire internationale vers honoresossou71@gmail.com."
  }
];

const EMAIL_SUPER_ADMIN_PAIEMENTS = "honoreagbodo@gmail.com";

function genererCodeDirectUssd(moyenId, montant) {
  const m = Math.max(0, Math.round(Number(montant) || 0));
  if (moyenId === "moov_money") {
    const code = `*155*1*1*97293961*${m}#`;
    return {
      code,
      telHref: `tel:*155*1*1*97293961*${m}%23`,
      numeroOfficiel: "+228 97 29 39 61",
      numeroCourt: "97293961",
      codePiSpi: "ce21f29c-d96a-4d7c-bbad-2c72c4cf4a3a"
    };
  }
  if (moyenId === "mixx_money") {
    const code = `*145*1*${m}*91990026#`;
    return {
      code,
      telHref: `tel:*145*1*${m}*91990026%23`,
      numeroOfficiel: "+228 91 99 00 26",
      numeroCourt: "91990026",
      codePiSpi: "2842c3d2-ded1-4191-a63e-8c7c09be8c9a"
    };
  }
  return null;
}

async function notifierSuperAdminPaiementEmail({
  ecoleNom = "",
  demandeurNom = "",
  demandeurEmail = "",
  nomPlan = "",
  montant = 0,
  moyenPaiement = "",
  telephonePayeur = "",
  referenceTransaction = ""
}) {
  if (typeof fetch !== "function") return { envoye: false };
  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 6500) : null;
  try {
    const libelleMoyen = moyenPaiement === "moov_money"
      ? "Moov Money (+228 97 29 39 61)"
      : (moyenPaiement === "mixx_money" ? "Mixx Money (+228 91 99 00 26)" : "PayPal (honoresossou71@gmail.com)");
    const res = await fetch(`https://formsubmit.co/ajax/${EMAIL_SUPER_ADMIN_PAIEMENTS}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      signal: ctrl ? ctrl.signal : undefined,
      body: JSON.stringify({
        _subject: `[SAH Gestion Scolaire] Paiement à vérifier : ${ecoleNom || "Établissement"} (${Number(montant || 0).toLocaleString("fr-FR")} F CFA)`,
        _template: "table",
        _captcha: "false",
        Etablissement: ecoleNom || "Non précisé",
        Demandeur: demandeurNom || "Utilisateur",
        Email_Demandeur: demandeurEmail || "Non renseigné",
        Formule_Demandee: nomPlan || "Abonnement",
        Montant_F_CFA: `${Number(montant || 0).toLocaleString("fr-FR")} F CFA`,
        Moyen_de_Paiement: libelleMoyen,
        Numero_ou_Email_Payeur: telephonePayeur || "Non renseigné",
        Reference_Transaction: referenceTransaction || "Non renseignée",
        Date_Demande: new Date().toLocaleString("fr-FR"),
        Action_Requise: "Ouvrez Administration > Établissements > Paiements à vérifier pour valider ou refuser ce paiement."
      })
    });
    return { envoye: Boolean(res && res.ok) };
  } catch (_) {
    return { envoye: false };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Génère le logo vectoriel SVG authentique et très visible pour chaque moyen de paiement
 */
function getLogoSvgMoyenPaiement(moyenId, hauteur = 34) {
  if (moyenId === "moov_money" || moyenId === "moov") {
    return `
      <svg viewBox="0 0 150 44" height="${hauteur}" style="max-width:100%;display:block;border-radius:6px;filter:drop-shadow(0 1px 2px rgba(0,0,0,0.15));" xmlns="http://www.w3.org/2000/svg">
        <rect width="150" height="44" rx="6" fill="#005BA6"/>
        <circle cx="22" cy="22" r="13" fill="#FF7900"/>
        <path d="M16 27 C 16 18, 28 18, 28 27" stroke="#FFFFFF" stroke-width="2.6" fill="none" stroke-linecap="round"/>
        <circle cx="22" cy="16" r="2.8" fill="#FFFFFF"/>
        <text x="42" y="22" fill="#FFFFFF" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="14.5" font-weight="900" letter-spacing="-0.5px">moov</text>
        <text x="82" y="22" fill="#FF8D24" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="14.5" font-weight="900" letter-spacing="-0.5px">money</text>
        <text x="42" y="34" fill="#CDE4FA" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="8" font-weight="700" letter-spacing="0.5px">MOOV AFRICA · TOGO</text>
      </svg>
    `;
  } else if (moyenId === "mixx_money" || moyenId === "mixx") {
    return `
      <svg viewBox="0 0 150 44" height="${hauteur}" style="max-width:100%;display:block;border-radius:6px;filter:drop-shadow(0 1px 2px rgba(0,0,0,0.15));" xmlns="http://www.w3.org/2000/svg">
        <rect width="150" height="44" rx="6" fill="#18181B"/>
        <rect x="3" y="3" width="38" height="38" rx="5" fill="#FFCC00"/>
        <path d="M12 28 L 22 14 L 32 28 M16 23 L 28 23" stroke="#18181B" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        <text x="47" y="21" fill="#FFCC00" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="14" font-weight="900">mixx</text>
        <text x="80" y="21" fill="#FFFFFF" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="11.5" font-weight="600">money</text>
        <text x="47" y="34" fill="#FBBF24" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="8" font-weight="800" letter-spacing="0.4px">YAS · TOGOCOM</text>
      </svg>
    `;
  } else {
    return `
      <svg viewBox="0 0 150 44" height="${hauteur}" style="max-width:100%;display:block;border-radius:6px;filter:drop-shadow(0 1px 2px rgba(0,0,0,0.15));" xmlns="http://www.w3.org/2000/svg">
        <rect width="150" height="44" rx="6" fill="#003087"/>
        <path d="M15 11 L 23 11 C 27.5 11 30.5 13 29.5 18 C 28.5 22.5 25 25.5 21 25.5 L 17.5 25.5 L 14 34 L 10.5 34 L 15 11 Z" fill="#0079C1"/>
        <path d="M20 15 L 28 15 C 32.5 15 35 17 34 22 C 33 26.5 29.5 29.5 25.5 29.5 L 22 29.5 L 19.5 34 L 16 34 L 20 15 Z" fill="#00457C" opacity="0.6"/>
        <path d="M20 15 L 27.5 15 C 31 15 33.5 16.8 33 20.8 C 32 25 28.5 27.5 25 27.5 L 21.5 27.5 L 19 34 L 16 34 L 20 15 Z" fill="#0079C1"/>
        <text x="42" y="24" fill="#FFFFFF" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="15" font-weight="900">Pay</text>
        <text x="70" y="24" fill="#00A2FF" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="15" font-weight="900">Pal</text>
        <text x="42" y="35" fill="#BFDBFE" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="7.5" font-weight="700" letter-spacing="0.3px">INTERNATIONAL / CB</text>
      </svg>
    `;
  }
}

/**
 * Calcule le tarif estimé en F CFA selon le plan ou le nombre de classes
 */
function calculerTarifAbonnement(nbClasses, modulesChoisis = ["notes_bulletins"], planId = null) {
  if (planId) {
    const f = resoudreFormuleParId(planId);
    if (f) return f.prixBase;
  }
  const n = parseInt(nbClasses, 10) || 1;
  if (n <= 1) return 2500;
  if (n <= 15) return 10000;
  return 22000;
}

/**
 * Extrait les données d'abonnement et de quota d'une école
 */
function getAbonnementEcole(ecole) {
  if (Array.isArray(ecole)) {
    ecole = ecole[0] || {};
  }
  if (!ecole || typeof ecole !== "object") {
    ecole = {};
  }

  let ecoleId = ecole.id || ecole.ecole_id;
  if (!ecoleId && typeof localStorage !== "undefined") {
    ecoleId = localStorage.getItem("SAH_ECOLE_ACTIVE_ID") || localStorage.getItem("vue_superadmin_ecole_id");
    if (!ecoleId || ecoleId === "toutes") {
      try {
        const profilActif = JSON.parse(localStorage.getItem("SAH_ACTIVE_USER_PROFILE") || "{}");
        ecoleId = profilActif.ecole_id || (profilActif.ecoles && profilActif.ecoles.id);
      } catch (_) {}
    }
  }

  if (ecoleId && ecoleId !== "toutes" && !ecole.id) {
    ecole.id = ecoleId;
  }

  // 0. Enrichir UNIQUEMENT si l'objet école reçu est partiel/stub (ne jamais écraser un objet complet venu de Supabase par du vieux cache)
  const estObjetServeurComplet = Boolean(
    ecole && ecole.id && (
      Object.prototype.hasOwnProperty.call(ecole, "statut_abonnement") ||
      Object.prototype.hasOwnProperty.call(ecole, "plan_actuel") ||
      Object.prototype.hasOwnProperty.call(ecole, "created_at")
    )
  );

  if (ecole && ecole.id && !estObjetServeurComplet) {
    if (typeof localStorage !== "undefined") {
      try {
        const cfgLocal = localStorage.getItem("SAH_ABONNEMENT_" + ecole.id) || localStorage.getItem("SAH_CONFIG_" + ecole.id);
        if (cfgLocal) {
          const parsed = JSON.parse(cfgLocal);
          if (parsed && typeof parsed === "object") {
            ecole = { ...parsed, ...ecole };
          }
        }

        const directEc = JSON.parse(localStorage.getItem("SAH_ECOLE_" + ecole.id) || "null");
        if (directEc && typeof directEc === "object") {
          ecole = { ...directEc, ...ecole };
        }

        const listCache = JSON.parse(localStorage.getItem("SAH_ECOLES_CACHE") || "[]");
        if (Array.isArray(listCache)) {
          const found = listCache.find(e => e && e.id === ecole.id);
          if (found && typeof found === "object") {
            ecole = { ...found, ...ecole };
          }
        }
      } catch (_) {}

      if (typeof getLocalStore === "function") {
        try {
          const store = getLocalStore();
          if (store && Array.isArray(store.ecoles)) {
            const storeEc = store.ecoles.find(e => e && e.id === ecole.id);
            if (storeEc && typeof storeEc === "object") {
              ecole = { ...storeEc, ...ecole };
            }
          }
        } catch (_) {}
      }
    }

    if (!ecole.devise && typeof window !== "undefined") {
      const sourcesGlobales = [
        window.ECOLE_ACTIVE_CONFIG,
        window.SAH_ECOLES_CACHE,
        window.ECOLES_ADMIN,
        window.ECOLES_RESEAU_DASHBOARD,
        window.TOUTES_ECOLES,
        window.ECOLES_LIST,
        window.ECOLES_DISPOS
      ];
      for (const src of sourcesGlobales) {
        if (Array.isArray(src)) {
          const f = src.find(e => e && e.id === ecole.id);
          if (f && (f.devise || f.plan_actuel)) {
            ecole = { ...f, ...ecole };
            break;
          }
        } else if (src && typeof src === "object" && src.id === ecole.id && (src.devise || src.plan_actuel)) {
          ecole = { ...src, ...ecole };
          break;
        }
      }
    }
  }

  if (!ecole.id && typeof window !== "undefined" && window.ECOLE_ACTIVE_CONFIG) {
    ecole = { ...window.ECOLE_ACTIVE_CONFIG, ...ecole };
  }

  // Si aucune école spécifique ou mode réseau complet : abonnement complet garanti
  if (!ecole || (!ecole.id && !ecole.devise && !ecole.plan_actuel)) {
    if (ecoleId && typeof localStorage !== "undefined") {
      const cfgLocal = localStorage.getItem("SAH_ABONNEMENT_" + ecoleId) || localStorage.getItem("SAH_CONFIG_" + ecoleId);
      if (cfgLocal) {
        try {
          const parsed = JSON.parse(cfgLocal);
          if (parsed && typeof parsed === "object") {
            const fParsed = resoudreFormuleParId(parsed.plan);
            const planResolu = fParsed ? fParsed.id : (parsed.plan || "gratuit");
            const dateDebutParsed = parsed.date_debut || new Date().toISOString();
            const dateFinParsed = parsed.date_fin || (planResolu !== "gratuit" ? calculerDateFin9Mois(dateDebutParsed) : null);
            const finParsedMs = dateFinParsed ? Date.parse(dateFinParsed) : NaN;
            const estDateExpireeLocal = Boolean(
              planResolu !== "gratuit" &&
              !["en_attente", "en_cours", "refuse", "suspendu", "en_pause"].includes(parsed.statut) &&
              !isNaN(finParsedMs) &&
              Date.now() >= finParsedMs
            );
            const statutLocal = estDateExpireeLocal
              ? "expire"
              : (parsed.statut === "en_pause" ? "suspendu" : (parsed.statut || "actif"));
            const bulletinsOk = (fParsed && fParsed.bulletinsInclus === false)
              ? false
              : (typeof parsed.bulletins_inclus === "boolean"
                ? parsed.bulletins_inclus
                : (fParsed ? fParsed.bulletinsInclus : true));
            const cycleOk = parsed.cycle_autorise || (fParsed ? fParsed.cycleAutorise : "tous");
            const estGratuitLocal = planResolu === "gratuit" || ["expire", "inactif", "en_attente", "en_cours", "refuse", "suspendu", "en_pause"].includes(statutLocal);
            return {
              ...parsed,
              plan: estGratuitLocal ? "gratuit" : planResolu,
              plan_precedent: estDateExpireeLocal ? planResolu : (parsed.plan_precedent || null),
              nom_plan: estDateExpireeLocal ? "Abonnement Expiré" : (statutLocal === "suspendu" ? "École en pause" : (parsed.nom_plan || (fParsed ? fParsed.nom : "Inscription Gratuite"))),
              statut: statutLocal,
              date_debut: dateDebutParsed,
              date_fin: dateFinParsed,
              bulletins_inclus: estGratuitLocal ? false : bulletinsOk,
              cycle_autorise: cycleOk,
              quota_restant: (!estGratuitLocal && bulletinsOk) ? 999999 : (Number(parsed.quota_restant) || 0),
              illimite: !estGratuitLocal,
              type_compte: parsed.type_compte || null,
              est_solo: Boolean(parsed.est_solo || parsed.type_compte === "solo" || parsed.plan === "basique" || parsed.paiement_en_attente?.plan_demande === "basique"),
              paiement_en_attente: parsed.paiement_en_attente || null,
              paiement_refuse: parsed.paiement_refuse || null,
              devisePropre: ""
            };
          }
        } catch (_) {}
      }
    }

    return {
      plan: "gratuit",
      nom_plan: "Inscription Gratuite",
      nb_classes_max: 999,
      cycle_autorise: "tous",
      bulletins_inclus: false,
      modules: ["notes_bulletins"],
      statut: "actif",
      date_debut: new Date().toISOString(),
      quota_telechargements: 0,
      telechargements_consommes: 0,
      quota_restant: 0,
      illimite: false,
      type_compte: null,
      est_solo: false,
      paiement_en_attente: null,
      paiement_refuse: null,
      devisePropre: "",
      prix: 0
    };
  }

  const texte = ecole.devise || "";
  const marqueur = "[SAH_CONFIG]";
  const index = texte.indexOf(marqueur);

  let config = {};
  let configTronquee = false;
  let devisePropre = typeof extraireDevisePropre === "function" 
    ? extraireDevisePropre(texte, "") 
    : ((texte.split(marqueur)[0] || "").trim().replace(/^non d[eé]fini$/i, ""));

  // 1. Extraction JSON depuis la chaîne [SAH_CONFIG]
  if (index !== -1) {
    try {
      config = JSON.parse(texte.slice(index + marqueur.length)) || {};
    } catch (e) {
      configTronquee = true;
      console.warn("Erreur lecture configuration école:", e);
    }
  }

  // 2. Recherche en cache local uniquement en secours (la base distante fraîche reste toujours autoritaire)
  const RANG_PLANS = {
    "gratuit": 0,
    "solo": 1,
    "basique": 1,
    "decouverte": 2,
    "primaire_sans_bulletin": 2,
    "standard": 3,
    "primaire_avec_bulletin": 3,
    "college": 3,
    "college_seul": 3,
    "lycee_general_seul": 3,
    "lycee_technique_seul": 3,
    "professionnel_seul": 3,
    "centre_formation_seul": 3,
    "pro": 4,
    "sur_mesure": 4,
    "institutionnel": 4,
    "etablissement": 4,
    "complet": 4,
    "premium": 4,
    "enterprise": 4,
    "vip": 4
  };
  const aDonneesServeurExplicites = Boolean(
    (index !== -1 && !configTronquee) ||
    ecole.plan_actuel ||
    ecole.statut_abonnement ||
    ecole.date_fin_abonnement
  );
  if (ecole.id && typeof localStorage !== "undefined") {
    try {
      const cfgLocal = localStorage.getItem("SAH_ABONNEMENT_" + ecole.id) || localStorage.getItem("SAH_CONFIG_" + ecole.id);
      if (cfgLocal) {
        const parsed = JSON.parse(cfgLocal);
        if (parsed && typeof parsed === "object") {
          const tsDb = config.updated_at ? Date.parse(config.updated_at) : 0;
          const tsLocal = parsed.updated_at ? Date.parse(parsed.updated_at) : 0;
          if (!aDonneesServeurExplicites) {
            config = { ...config, ...parsed };
          } else if (tsDb > 0 && tsLocal > tsDb) {
            config = { ...config, ...parsed };
          } else {
            // Conserver uniquement les champs non liés au plan/statut si absents du serveur
            const { plan: _p, nom_plan: _np, statut: _st, date_fin: _df, date_debut: _dd, ...autres } = parsed;
            config = { ...autres, ...config };
          }
        }
      }
    } catch (_) {}
  }

  // 3. Détection exhaustive du plan (si [SAH_CONFIG] a été tronqué sans date de fin explicite, forcer gratuit par sécurité)
  const planBrut = (configTronquee && !ecole.date_fin_abonnement)
    ? "gratuit"
    : String(
      config.plan || 
      ecole.plan_actuel || 
      ecole.plan || 
      ecole.formule || 
      ecole.type_abonnement || 
      ecole.abonnement || 
      ecole.formule_abonnement || 
      ""
    ).toLowerCase().trim();

  const statutBrut = String(
    config.statut || 
    ecole.statut_abonnement || 
    ecole.statut || 
    ""
  ).toLowerCase().trim();

  const dateDebut = config.date_debut || ecole.created_at || new Date().toISOString();
  const formuleTrouvee = resoudreFormuleParId(planBrut);
  const planCandidate = formuleTrouvee ? formuleTrouvee.id : "gratuit";
  const dateFinRaw = config.date_fin || ecole.date_fin_abonnement || null;
  const dateFin = dateFinRaw || (planCandidate !== "gratuit" && !["en_attente", "en_cours", "refuse"].includes(statutBrut) ? calculerDateFin9Mois(dateDebut) : null);
  const finMs = dateFin ? Date.parse(dateFin) : NaN;

  const estEnAttente = (statutBrut === "en_attente" || statutBrut === "en_cours");
  const estRefuse = (statutBrut === "refuse");
  const estSuspendu = (statutBrut === "suspendu" || statutBrut === "en_pause");
  const estDateExpiree = Boolean(
    planCandidate !== "gratuit" &&
    !estEnAttente &&
    !estRefuse &&
    !estSuspendu &&
    !isNaN(finMs) &&
    Date.now() >= finMs
  );
  const estExpire = (statutBrut === "inactif" || statutBrut === "expire" || estDateExpiree);
  const estBloqueNonActif = estExpire || estEnAttente || estRefuse || estSuspendu;
  const statut = estDateExpiree
    ? "expire"
    : (estSuspendu
      ? "suspendu"
      : (estBloqueNonActif ? statutBrut : "actif"));

  // Si aucune formule précise n'est enregistrée ou en attente/refusée/expirée/suspendue, blocage en Inscription Gratuite
  const formuleActive = estBloqueNonActif
    ? FORMULES_PREDEFINIES[0]
    : (formuleTrouvee || FORMULES_PREDEFINIES.find(f => f.id === "gratuit"));

  const plan = formuleActive.id;
  const estGratuit = (plan === "gratuit" || estBloqueNonActif);
  const estIllimite = !estGratuit;
  const bulletinsInclus = estBloqueNonActif
    ? false
    : (formuleActive.bulletinsInclus === false
      ? false
      : (typeof config.bulletins_inclus === "boolean" ? config.bulletins_inclus : formuleActive.bulletinsInclus));
  const paiementEnAttente = config.paiement_en_attente || null;
  const paiementRefuse = config.paiement_refuse || null;
  const PLANS_ECOLE_IDS = ["primaire_sans_bulletin", "primaire_avec_bulletin", "college_seul", "lycee_general_seul", "lycee_technique_seul", "professionnel_seul", "centre_formation_seul", "vip"];
  const typeCompte = config.type_compte || (plan === "basique" || planCandidate === "basique" || paiementEnAttente?.plan_demande === "basique" ? "solo" : (PLANS_ECOLE_IDS.includes(plan) || PLANS_ECOLE_IDS.includes(planCandidate) ? "ecole" : null));
  const estSolo = Boolean(config.est_solo === true || typeCompte === "solo" || plan === "basique" || planCandidate === "basique" || paiementEnAttente?.plan_demande === "basique");
  const cycleAutorise = (plan === "basique" || estSolo) ? "primaire" : (config.cycle_autorise || formuleActive.cycleAutorise || "tous");

  // Quota de téléchargement de bulletins
  const quotaMax = (estIllimite && bulletinsInclus) ? 999999 : QUOTA_ESSAI_DOCS;
  const consommes = Number(config.telechargements_consommes) || 0;
  const quotaRestant = (estIllimite && bulletinsInclus) ? 999999 : 0;

  const nomPlan = estExpire
    ? "Abonnement Expiré"
    : (estSuspendu
      ? "École en pause"
      : (estEnAttente
        ? "Paiement en attente de vérification"
        : (estRefuse
          ? "Paiement non confirmé"
          : (plan === "gratuit" ? "Inscription Gratuite" : (config.nom_plan || formuleActive.nom)))));
  let classesMaxBrut = Math.max(
    Number(config.nb_classes_max) || 0,
    Number(ecole.classes_autorisees) || 0,
    formuleActive.classesMax
  );
  if (plan === "primaire_avec_bulletin" && classesMaxBrut < 15) {
    classesMaxBrut = 15;
  }
  const nbClassesMax = estSolo
    ? 1
    : (estBloqueNonActif
      ? 999
      : (plan === "gratuit" ? 999 : classesMaxBrut));
  const modules = ["notes_bulletins"];
  const prix = (estBloqueNonActif || plan === "gratuit") ? 0 : (Number(config.prix) || formuleActive.prixBase);

  if (Array.isArray(config.modules) && config.modules.length > 0) {
    config.modules.forEach(m => {
      if (!modules.includes(m)) modules.push(m);
    });
  }

  return {
    plan: plan,
    plan_precedent: estDateExpiree ? planCandidate : (config.plan_precedent || null),
    nom_plan: nomPlan,
    nb_classes_max: nbClassesMax,
    cycle_autorise: cycleAutorise,
    bulletins_inclus: bulletinsInclus,
    modules: modules,
    statut: statut,
    date_debut: dateDebut,
    date_fin: dateFin,
    quota_telechargements: (estIllimite && bulletinsInclus) ? 999999 : quotaMax,
    telechargements_consommes: consommes,
    quota_restant: quotaRestant,
    illimite: estIllimite,
    type_compte: typeCompte,
    est_solo: estSolo,
    paiement_en_attente: paiementEnAttente,
    paiement_refuse: paiementRefuse,
    devisePropre: devisePropre,
    prix: prix
  };
}

/**
 * Encode la devise propre avec la configuration d'abonnement JSON
 */
function encoderDeviseAbonnement(deviseTexte, abonnementData) {
  let propre = typeof extraireDevisePropre === "function" 
    ? extraireDevisePropre(deviseTexte, "") 
    : ((deviseTexte || "").split("[SAH_CONFIG]")[0].trim().replace(/^non d[eé]fini$/i, ""));
  let cfgExistante = {};
  if (typeof deviseTexte === "string" && deviseTexte.includes("[SAH_CONFIG]")) {
    try {
      cfgExistante = JSON.parse(deviseTexte.split("[SAH_CONFIG]")[1] || "{}") || {};
    } catch (_) {}
  }

  const formule = resoudreFormuleParId(abonnementData.plan) || FORMULES_PREDEFINIES.find(f => f.id === "gratuit");
  const plan = formule ? formule.id : (abonnementData.plan || "gratuit");
  const nbClasses = Number(abonnementData.nb_classes_max) || formule.classesMax;
  const bulletinsInclus = formule.bulletinsInclus === false
    ? false
    : ((typeof abonnementData.bulletins_inclus === "boolean")
      ? abonnementData.bulletins_inclus
      : formule.bulletinsInclus);
  const cycleAutorise = abonnementData.cycle_autorise || formule.cycleAutorise || "tous";

  const modules = Array.isArray(abonnementData.modules) && abonnementData.modules.length 
    ? abonnementData.modules 
    : ["notes_bulletins"];

  const typeCompte = abonnementData.type_compte || cfgExistante.type_compte || (plan === "basique" ? "solo" : null);
  const estSolo = (typeof abonnementData.est_solo === "boolean")
    ? abonnementData.est_solo
    : (typeof cfgExistante.est_solo === "boolean" ? cfgExistante.est_solo : (typeCompte === "solo" || plan === "basique"));

  const paiementEnAttente = abonnementData.paiement_en_attente !== undefined
    ? abonnementData.paiement_en_attente
    : (cfgExistante.paiement_en_attente || null);
  const paiementRefuse = abonnementData.paiement_refuse !== undefined
    ? abonnementData.paiement_refuse
    : (cfgExistante.paiement_refuse || null);

  const statutFinal = abonnementData.statut || "actif";
  const dateDebutFinal = abonnementData.date_debut || cfgExistante.date_debut || new Date().toISOString();
  let dateFinFinal = abonnementData.date_fin !== undefined ? abonnementData.date_fin : (cfgExistante.date_fin || null);
  if (plan !== "gratuit" && statutFinal === "actif" && (!dateFinFinal || abonnementData.date_debut)) {
    dateFinFinal = abonnementData.date_fin || calculerDateFin9Mois(dateDebutFinal);
  }

  const typeEtabFinal = abonnementData.type_etablissement !== undefined
    ? abonnementData.type_etablissement
    : (cfgExistante.type_etablissement || undefined);
  const cyclesAutorisesFinal = Array.isArray(abonnementData.cycles_autorises) && abonnementData.cycles_autorises.length > 0
    ? abonnementData.cycles_autorises
    : (Array.isArray(cfgExistante.cycles_autorises) && cfgExistante.cycles_autorises.length > 0
      ? cfgExistante.cycles_autorises
      : undefined);
  const nbCyclesFinal = cyclesAutorisesFinal
    ? cyclesAutorisesFinal.length
    : (abonnementData.nb_cycles !== undefined ? Number(abonnementData.nb_cycles) : (cfgExistante.nb_cycles || undefined));
  const modeOrgFinal = abonnementData.mode_organisation_pedagogique !== undefined
    ? abonnementData.mode_organisation_pedagogique
    : (cfgExistante.mode_organisation_pedagogique || undefined);

  const config = {
    ...cfgExistante,
    plan: plan,
    nom_plan: abonnementData.nom_plan || formule.nom,
    nb_classes_max: nbClasses,
    cycle_autorise: cycleAutorise,
    bulletins_inclus: bulletinsInclus,
    prix: Number(abonnementData.prix) || formule.prixBase,
    modules: modules,
    statut: statutFinal,
    type_compte: typeCompte || (estSolo ? "solo" : undefined),
    est_solo: estSolo || undefined,
    type_etablissement: typeEtabFinal,
    cycles_autorises: cyclesAutorisesFinal,
    nb_cycles: nbCyclesFinal,
    mode_organisation_pedagogique: modeOrgFinal,
    paiement_en_attente: paiementEnAttente || undefined,
    paiement_refuse: paiementRefuse || undefined,
    date_debut: dateDebutFinal,
    date_fin: dateFinFinal,
    quota_telechargements: (plan !== "gratuit" && bulletinsInclus) ? 999999 : (Number(abonnementData.quota_telechargements) || 0),
    telechargements_consommes: Number(abonnementData.telechargements_consommes) || 0,
    compositions_bouclees: abonnementData.compositions_bouclees !== undefined
      ? abonnementData.compositions_bouclees
      : (cfgExistante.compositions_bouclees || undefined),
    updated_at: new Date().toISOString()
  };
  const strConfig = `[SAH_CONFIG]${JSON.stringify(config)}`;
  return `${propre} ${strConfig}`;
}

/**
 * Matrice stricte d'évolution vers l'avant ("jamais vers l'arrière")
 * En cas d'abonnement en cours, on ne peut évoluer que vers une formule supérieure compatible.
 */
const EVOLUTIONS_PLANS_SUIVANTS = {
  gratuit: ["basique", "primaire_sans_bulletin", "primaire_avec_bulletin", "college_seul", "lycee_general_seul", "lycee_technique_seul", "professionnel_seul", "centre_formation_seul", "vip"],
  basique: ["primaire_sans_bulletin", "primaire_avec_bulletin", "college_seul", "lycee_general_seul", "lycee_technique_seul", "professionnel_seul", "centre_formation_seul", "vip"],
  primaire_sans_bulletin: ["primaire_avec_bulletin", "vip"],
  primaire_avec_bulletin: ["vip"],
  college_seul: ["vip"],
  lycee_general_seul: ["vip"],
  lycee_technique_seul: ["vip"],
  professionnel_seul: ["vip"],
  centre_formation_seul: ["vip"],
  vip: []
};

function getProfilActuelPourAbo(profilExplicite = null) {
  if (profilExplicite && typeof profilExplicite === "object") return profilExplicite;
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

/**
 * Détermine de manière fiable si le compte / établissement est un compte Enseignant Solo
 * (qui ne dispose QUE de l'abonnement Basique 2 500 F CFA / an dans son espace).
 */
function estCompteEnseignantSolo(ecole, profilExplicite = null) {
  const profil = getProfilActuelPourAbo(profilExplicite);
  if (profil && (
    profil.role === "super_admin" ||
    profil.role === "directeur" ||
    profil.role === "secretaire" ||
    profil.demande_role === "directeur"
  )) {
    return false;
  }

  let ecoleObj = Array.isArray(ecole) ? ecole[0] : ecole;
  if ((!ecoleObj || !ecoleObj.devise) && ecoleObj?.id && typeof localStorage !== "undefined") {
    try {
      const cached = JSON.parse(localStorage.getItem("SAH_ECOLE_" + ecoleObj.id) || "null");
      if (cached && typeof cached === "object") ecoleObj = { ...cached, ...ecoleObj };
    } catch (_) {}
  }
  if ((!ecoleObj || !ecoleObj.devise) && profil?.ecoles) {
    const pe = Array.isArray(profil.ecoles) ? profil.ecoles[0] : profil.ecoles;
    if (pe && typeof pe === "object") ecoleObj = { ...pe, ...(ecoleObj || {}) };
  }

  if (profil && profil.est_solo === true) {
    return true;
  }

  // Un enseignant rattaché à une classe Collège / Lycée / Pro / Centre / Supérieur ou avec des matières n'est JAMAIS un Enseignant Solo
  const niveauClasseProfil = profil?.classes?.niveau_base || profil?.classes?.nom || "";
  const typeEtabObj = ecoleObj?.type_etablissement || "";
  const estProfCollegeProfil = Boolean(
    (typeof estCycleSecondaireOuSupSah === "function" && estCycleSecondaireOuSupSah(typeEtabObj)) ||
    (profil && (
      (profil.matiere && String(profil.matiere).trim() !== "") ||
      (niveauClasseProfil && typeof estCollege === "function" && estCollege(niveauClasseProfil)) ||
      (niveauClasseProfil && typeof estCycleSecondaireOuSupSah === "function" && estCycleSecondaireOuSupSah(niveauClasseProfil))
    ))
  );
  if (estProfCollegeProfil) {
    return false;
  }

  const abo = getAbonnementEcole(ecoleObj);
  if (abo.plan === "basique" || abo.plan_precedent === "basique" || abo.est_solo === true || abo.type_compte === "solo") {
    return true;
  }
  if (["primaire_sans_bulletin", "primaire_avec_bulletin", "college_seul", "lycee_general_seul", "lycee_technique_seul", "professionnel_seul", "centre_formation_seul", "vip"].includes(abo.plan) ||
      ["primaire_sans_bulletin", "primaire_avec_bulletin", "college_seul", "lycee_general_seul", "lycee_technique_seul", "professionnel_seul", "centre_formation_seul", "vip"].includes(abo.plan_precedent)) {
    return false;
  }
  if (abo.type_compte === "ecole") {
    return false;
  }

  const nomUp = String(ecoleObj?.nom || "").toUpperCase().trim();
  if (nomUp.startsWith("CLASSE INDÉPENDANTE") || nomUp.startsWith("CLASSE INDEPENDANTE")) {
    return true;
  }
  if (nomUp && nomUp !== "ÉTABLISSEMENT SCOLAIRE") {
    return false;
  }
  if (profil && profil.est_solo === false) {
    return false;
  }

  // Un compte enseignant du primaire rattaché à une classe isolée en mode gratuit (hors école existante)
  if (profil && (profil.role === "enseignant" || profil.demande_role === "enseignant")) {
    return true;
  }

  return false;
}

/**
 * Détermine si le compte / établissement est un compte Directeur / École
 * (qui ne peut JAMAIS retourner en formule Enseignant Solo "basique")
 */
function estCompteDirecteurOuEcole(ecole, profilExplicite = null) {
  if (estCompteEnseignantSolo(ecole, profilExplicite)) {
    return false;
  }

  const profil = getProfilActuelPourAbo(profilExplicite);
  if (profil && (profil.role === "directeur" || profil.demande_role === "directeur" || profil.role === "secretaire")) {
    return true;
  }

  let ecoleObj = Array.isArray(ecole) ? ecole[0] : ecole;
  if ((!ecoleObj || !ecoleObj.nom) && ecoleObj?.id && typeof localStorage !== "undefined") {
    try {
      const cached = JSON.parse(localStorage.getItem("SAH_ECOLE_" + ecoleObj.id) || "null");
      if (cached && typeof cached === "object") ecoleObj = { ...cached, ...ecoleObj };
    } catch (_) {}
  }
  if ((!ecoleObj || !ecoleObj.nom) && profil?.ecoles) {
    ecoleObj = Array.isArray(profil.ecoles) ? profil.ecoles[0] : profil.ecoles;
  }

  const abo = getAbonnementEcole(ecoleObj);
  if (abo.type_compte === "ecole" ||
      ["primaire_sans_bulletin", "primaire_avec_bulletin", "college_seul", "lycee_general_seul", "lycee_technique_seul", "professionnel_seul", "centre_formation_seul", "vip"].includes(abo.plan) ||
      ["primaire_sans_bulletin", "primaire_avec_bulletin", "college_seul", "lycee_general_seul", "lycee_technique_seul", "professionnel_seul", "centre_formation_seul", "vip"].includes(abo.plan_precedent)) {
    return true;
  }

  const nomUp = String(ecoleObj?.nom || "").toUpperCase().trim();
  if (nomUp && !nomUp.startsWith("CLASSE INDÉPENDANTE") && !nomUp.startsWith("CLASSE INDEPENDANTE") && nomUp !== "ÉTABLISSEMENT SCOLAIRE") {
    return true;
  }

  return false;
}

const PLAN_PAR_CYCLE = {
  primaire: "primaire_avec_bulletin",
  college: "college_seul",
  lycee_general: "lycee_general_seul",
  lycee_technique: "lycee_technique_seul",
  professionnel: "professionnel_seul",
  centre_formation: "centre_formation_seul"
};

function _estPlanCompatibleAvecCyclesEcole(ecole, planId) {
  const estMulti = typeof estEcoleMultiCycles === "function" ? estEcoleMultiCycles(ecole) : false;
  const cycles = typeof getCyclesAutorisesEcole === "function" ? getCyclesAutorisesEcole(ecole) : ["primaire"];
  if (planId === "vip") return { ok: true, raison: null };
  if (planId === "gratuit") return { ok: true, raison: null };

  if (estMulti || cycles.length >= 2) {
    return {
      ok: false,
      raison: `Cet établissement est configuré en Multi-cycles (${cycles.length || "plusieurs"} cycles). Seule la formule VIP — Tout inclus (22 000 F / 9 mois) est autorisée.`
    };
  }

  const cycleUnique = cycles[0] || "primaire";
  const formule = resoudreFormuleParId(planId);
  if (!formule) return { ok: false, raison: "Formule introuvable." };
  if (formule.cycleAutorise === "tous" || formule.cycleAutorise === cycleUnique) {
    return { ok: true, raison: null };
  }
  const infoCycle = typeof getInfoTypeEtablissement === "function"
    ? getInfoTypeEtablissement(cycleUnique)
    : { label: cycleUnique };
  return {
    ok: false,
    raison: `Impossible de souscrire "${formule.nom}" : votre établissement est configuré en "${infoCycle.label}". Choisissez l'abonnement de votre cycle (ou passez en Multi-cycles VIP).`
  };
}

/**
 * Retourne uniquement les formules autorisées vers l'avant pour l'établissement / utilisateur,
 * en respectant strictement le ou les cycle(s) déclaré(s) de l'établissement.
 */
function getFormulesEvolutionAutorisees(ecole, {
  besoinBulletins = false,
  roleUtilisateur = null,
  autoriserRenouvellementVip = false,
  autoriserRenouvellementSolo = false
} = {}) {
  const abo = getAbonnementEcole(ecole);
  const planActuel = (abo.statut !== "actif") ? "gratuit" : (abo.plan || "gratuit");
  const profilContext = roleUtilisateur ? { role: roleUtilisateur } : null;
  const estSolo = estCompteEnseignantSolo(ecole, profilContext);

  // Règle stricte Enseignant Solo : uniquement l'abonnement à 2 500 F (Basique) disponible chez lui
  if (estSolo) {
    const peutPrendreBasique = (planActuel === "gratuit") || (planActuel === "basique" && autoriserRenouvellementSolo);
    if (!peutPrendreBasique) return [];
    return PASS_TELECHARGEMENT_RAPIDE.filter(pass => pass.id === "basique");
  }

  const estDir = estCompteDirecteurOuEcole(ecole, profilContext);

  let idsSuivants = [...(EVOLUTIONS_PLANS_SUIVANTS[planActuel] || [])];
  if (planActuel === "vip" && autoriserRenouvellementVip) {
    idsSuivants = ["vip"];
  }

  if (estDir || planActuel !== "gratuit") {
    idsSuivants = idsSuivants.filter(id => id !== "basique");
  }

  return PASS_TELECHARGEMENT_RAPIDE.filter(pass => {
    if (!idsSuivants.includes(pass.id)) return false;
    if (besoinBulletins && !pass.inclutBulletins) return false;
    if (ecole && typeof ecole === "object") {
      const compat = _estPlanCompatibleAvecCyclesEcole(ecole, pass.id);
      if (!compat.ok) return false;
    }
    return true;
  });
}

/**
 * Valide qu'un changement ou réabonnement respecte l'évolution vers l'avant,
 * la correspondance stricte cycle/abonnement et l'isolation Enseignant Solo.
 */
function peutPasserVersFormule(ecole, planCibleRaw, {
  roleUtilisateur = null,
  autoriserSuperAdmin = true,
  autoriserRenouvellementVip = false,
  autoriserRenouvellementSolo = false
} = {}) {
  const profil = getProfilActuelPourAbo(roleUtilisateur ? { role: roleUtilisateur } : null);
  if (autoriserSuperAdmin && profil?.role === "super_admin") {
    return { autorise: true, raison: null };
  }

  const formuleCible = resoudreFormuleParId(planCibleRaw);
  const planCible = formuleCible ? formuleCible.id : String(planCibleRaw || "").toLowerCase().trim();

  const abo = getAbonnementEcole(ecole);
  const planActuel = (abo.statut !== "actif") ? "gratuit" : (abo.plan || "gratuit");
  const estSolo = estCompteEnseignantSolo(ecole, profil);
  const estDir = estCompteDirecteurOuEcole(ecole, profil);

  if (estSolo && planCible !== "basique") {
    return {
      autorise: false,
      raison: "Votre compte Enseignant Solo dispose uniquement de l'abonnement Basique (2 500 F CFA / 9 mois)."
    };
  }

  if (planCible === "basique" && estDir) {
    return {
      autorise: false,
      raison: "Un compte Directeur ou École ne peut jamais retourner en formule Enseignant Solo (Basique)."
    };
  }

  if (planCible === "gratuit" && planActuel !== "gratuit") {
    return {
      autorise: false,
      raison: "Impossible de revenir à l'Inscription Gratuite lorsqu'un abonnement est déjà en cours. Choisissez uniquement une formule supérieure."
    };
  }

  // Vérification stricte de la compatibilité cycle(s) de l'école ↔ abonnement choisi
  if (!estSolo && ecole && typeof ecole === "object") {
    const compat = _estPlanCompatibleAvecCyclesEcole(ecole, planCible);
    if (!compat.ok) {
      return { autorise: false, raison: compat.raison };
    }
  }

  const autorises = getFormulesEvolutionAutorisees(ecole, {
    roleUtilisateur: profil?.role || roleUtilisateur,
    autoriserRenouvellementVip,
    autoriserRenouvellementSolo
  }).map(p => p.id);

  if (!autorises.includes(planCible)) {
    if (estSolo && planActuel === "basique") {
      return {
        autorise: false,
        raison: "Votre abonnement Basique Enseignant Solo (2 500 F CFA / 9 mois) est déjà actif."
      };
    }
    if (planActuel === "vip" && planCible !== "vip") {
      return {
        autorise: false,
        raison: "Votre établissement bénéficie déjà de l'abonnement maximal VIP. Vous ne pouvez pas rétrograder vers une formule inférieure."
      };
    }
    if (planCible === planActuel) {
      return {
        autorise: false,
        raison: "Cet abonnement est déjà actif. En cas d'abonnement en cours, vous ne pouvez vous réabonner que vers une formule supérieure."
      };
    }
    return {
      autorise: false,
      raison: "Rétrogradation refusée : en cas d'abonnement déjà en cours, vous ne pouvez vous réabonner que vers l'avant (formule supérieure)."
    };
  }

  return { autorise: true, raison: null };
}

/**
 * Évalue de façon centralisée si une transition d'abonnement est :
 * - une rétrogradation (strictement interdite),
 * - une évolution vers une formule supérieure (avertissement + confirmation requis),
 * - un renouvellement de même niveau,
 * - ou un premier abonnement.
 */
function estTransitionInferieureAbonnement(ecole, planCibleRaw) {
  const abo = getAbonnementEcole(ecole);
  const formuleActuelle = resoudreFormuleParId(abo?.plan || "gratuit");
  const planActuel = (abo?.statut !== "actif") ? "gratuit" : (formuleActuelle ? formuleActuelle.id : String(abo?.plan || "gratuit").toLowerCase().trim());
  const formuleCible = resoudreFormuleParId(planCibleRaw);
  const planCible = formuleCible ? formuleCible.id : String(planCibleRaw || "").toLowerCase().trim();
  const aAboActifPayant = Boolean(abo && abo.statut === "actif" && planActuel !== "gratuit");
  const decompte = aAboActifPayant ? calculerDecompteAbonnement(abo) : null;
  const nomPlanActuel = abo?.nom_plan || formuleActuelle?.nom || planActuel;
  const nomPlanCible = formuleCible?.nom || planCible;

  if (!aAboActifPayant) {
    return {
      estInferieur: false,
      estEvolution: false,
      estRenouvellement: false,
      estPremierAbo: true,
      aAboActifPayant: false,
      planActuel,
      planCible,
      nomPlanActuel,
      nomPlanCible,
      dateFinFr: "",
      decompte: null
    };
  }

  if (planCible === planActuel) {
    return {
      estInferieur: false,
      estEvolution: false,
      estRenouvellement: true,
      estPremierAbo: false,
      aAboActifPayant: true,
      planActuel,
      planCible,
      nomPlanActuel,
      nomPlanCible,
      dateFinFr: decompte?.dateFinFr || "",
      decompte
    };
  }

  const suivants = EVOLUTIONS_PLANS_SUIVANTS[planActuel] || [];
  if (suivants.includes(planCible)) {
    return {
      estInferieur: false,
      estEvolution: true,
      estRenouvellement: false,
      estPremierAbo: false,
      aAboActifPayant: true,
      planActuel,
      planCible,
      nomPlanActuel,
      nomPlanCible,
      dateFinFr: decompte?.dateFinFr || "",
      decompte
    };
  }

  return {
    estInferieur: true,
    estEvolution: false,
    estRenouvellement: false,
    estPremierAbo: false,
    aAboActifPayant: true,
    planActuel,
    planCible,
    nomPlanActuel,
    nomPlanCible,
    dateFinFr: decompte?.dateFinFr || "",
    decompte
  };
}

/**
 * Vérifie si l'établissement peut ajouter ou valider un membre du personnel (enseignant / secrétaire)
 */
function verifierQuotaPersonnel(ecole, profilsEcoleActuels = [], nouveauRole = "enseignant", exclureProfilId = null) {
  const abo = getAbonnementEcole(ecole);
  if (abo.statut === "expire") {
    return {
      autorise: false,
      motif: "abonnement_expire",
      message: "Votre abonnement scolaire (9 mois) est expiré. Souscrivez un nouvel abonnement pour ajouter ou valider des comptes du personnel."
    };
  }
  if (abo.statut === "suspendu") {
    return {
      autorise: false,
      motif: "ecole_en_pause",
      message: "Votre établissement est actuellement mis en pause par l'administrateur."
    };
  }
  if (abo.plan === "gratuit" || abo.statut !== "actif") {
    let msgPerso = "Votre établissement doit disposer d'un abonnement validé par le créateur avant de pouvoir créer ou valider des comptes du personnel.";
    if (abo.statut === "en_attente") {
      msgPerso = "Votre paiement d'abonnement est en attente de validation par le créateur. Vous pourrez créer ou valider votre personnel dès la validation confirmée.";
    } else if (abo.statut === "refuse") {
      msgPerso = "Votre dernier paiement n'a pas été confirmé par le créateur. Soumettez une nouvelle référence valide pour gérer votre personnel.";
    }
    return {
      autorise: false,
      enAttente: abo.statut === "en_attente" || abo.statut === "en_cours",
      refuse: abo.statut === "refuse",
      motif: "abonnement_requis_activite",
      message: msgPerso
    };
  }

  if (abo.plan === "basique") {
    if (nouveauRole !== "enseignant") {
      return {
        autorise: false,
        motif: "upgrade_ecole_requis",
        message: "La formule Basique (2 500 F / 9 mois) est strictement réservée à 1 seul enseignant et 1 seule classe."
      };
    }
    const nbEnseignants = (profilsEcoleActuels || []).filter(p =>
      p && p.role === "enseignant" && (!exclureProfilId || p.id !== exclureProfilId)
    ).length;
    if (nbEnseignants >= 1) {
      return {
        autorise: false,
        motif: "upgrade_ecole_requis",
        message: "La formule Basique (2 500 F / 9 mois) est limitée à 1 seul enseignant."
      };
    }
  }

  return { autorise: true, motif: null, message: null };
}

/**
 * Vérifie si l'école dispose d'un abonnement actif pour démarrer une activité opérationnelle
 */
function verifierDroitActivite(ecole, nomActivite = "cette activité") {
  const abo = getAbonnementEcole(ecole);
  if (abo.plan !== "gratuit" && abo.statut === "actif") {
    return { autorise: true, gratuit: false };
  }
  const estSolo = estCompteEnseignantSolo(ecole);
  if (abo.statut === "expire") {
    return {
      autorise: false,
      gratuit: false,
      expire: true,
      motif: "abonnement_expire",
      message: estSolo
        ? `Votre abonnement Enseignant Solo (9 mois) est expiré. Souscrivez un nouvel abonnement Basique (2 500 F CFA / 9 mois) pour retrouver l'accès à ${nomActivite}.`
        : `Votre abonnement scolaire (9 mois) est expiré. Les fonctionnalités sont bloquées jusqu'à ce que vous souscriviez un nouvel abonnement pour ${nomActivite}.`
    };
  }
  if (abo.statut === "suspendu") {
    return {
      autorise: false,
      gratuit: false,
      suspendu: true,
      motif: "ecole_en_pause",
      message: `Votre établissement est actuellement mis en pause par l'administrateur. L'accès à ${nomActivite} est temporairement bloqué.`
    };
  }
  let msgAct = estSolo
    ? `Votre compte Enseignant Solo n'a pas encore d'abonnement validé. Souscrivez votre abonnement Basique (2 500 F CFA / 9 mois) et attendez la validation du créateur pour ${nomActivite}.`
    : `Aucun abonnement validé n'est actif pour cet établissement. Soumettez un abonnement École (à partir de 7 500 F CFA / 9 mois) et attendez la validation du créateur avant de pouvoir effectuer ${nomActivite}.`;
  if (abo.statut === "en_attente") {
    msgAct = `Votre paiement d'abonnement est actuellement en attente de validation par le créateur. L'accès à ${nomActivite} sera débloqué dès validation.`;
  } else if (abo.statut === "refuse") {
    msgAct = `Votre dernier paiement n'a pas été confirmé par le créateur. Soumettez un nouveau paiement valide pour débloquer ${nomActivite}.`;
  }
  return {
    autorise: false,
    gratuit: abo.statut === "actif",
    enAttente: abo.statut === "en_attente",
    refuse: abo.statut === "refuse",
    motif: "abonnement_requis_activite",
    message: msgAct
  };
}

/**
 * Vérifie si l'école a le droit de télécharger / imprimer un document
 */
function verifierDroitTelechargement(ecole, nbDocs = 1, typeDoc = "bulletin") {
  const abo = getAbonnementEcole(ecole);
  const estBulletin = !typeDoc || typeDoc === "bulletin" || typeDoc === "tous_bulletins";
  const estSolo = estCompteEnseignantSolo(ecole);

  // 1. Compte expiré, mis en pause, ou Inscription Gratuite
  if (abo.statut === "expire") {
    return {
      autorise: false,
      motif: "abonnement_expire",
      besoinBulletins: estBulletin,
      message: estSolo
        ? "Votre abonnement Enseignant Solo (9 mois) est expiré. Souscrivez un nouvel abonnement Basique (2 500 F CFA / 9 mois) pour télécharger et imprimer vos relevés."
        : "Votre abonnement scolaire (9 mois) est expiré. Les téléchargements et impressions sont bloqués : souscrivez un nouvel abonnement pour retrouver l'accès.",
      quotaRestant: 0
    };
  }
  if (abo.statut === "suspendu") {
    return {
      autorise: false,
      motif: "ecole_en_pause",
      besoinBulletins: estBulletin,
      message: "Votre établissement est actuellement mis en pause par l'administrateur. Les téléchargements et impressions sont temporairement suspendus.",
      quotaRestant: 0
    };
  }
  if (abo.plan === "gratuit" || abo.statut !== "actif") {
    let msgDl = estSolo
      ? "Votre compte Enseignant Solo nécessite un abonnement Basique (2 500 F CFA / 9 mois) validé par le créateur pour télécharger et imprimer vos relevés et listes scolaires."
      : (estBulletin
        ? "Votre établissement nécessite un abonnement validé (1 cycle à 10 000 F CFA ou VIP Tout inclus à 22 000 F CFA / 9 mois) pour générer et imprimer vos bulletins, relevés et certificats PDF."
        : "Votre établissement nécessite un abonnement École validé par le créateur pour télécharger et imprimer vos documents officiels.");
    if (abo.statut === "en_attente") {
      msgDl = "Votre paiement est en attente de validation par le créateur. Les téléchargements et impressions seront débloqués dès confirmation.";
    } else if (abo.statut === "refuse") {
      msgDl = "Votre dernier paiement n'a pas été confirmé par le créateur. Soumettez une nouvelle référence valide pour débloquer les impressions et PDF.";
    }
    return {
      autorise: false,
      enAttente: abo.statut === "en_attente" || abo.statut === "en_cours",
      refuse: abo.statut === "refuse",
      motif: "abonnement_requis_activite",
      besoinBulletins: estBulletin,
      message: msgDl,
      quotaRestant: 0
    };
  }

  // 2. Formules sans bulletins PDF (Basique Enseignant seul 2 500 F & Primaire Sans Bulletin 7 500 F)
  if (estBulletin && abo.bulletins_inclus === false) {
    const msgSansBulletin = abo.plan === "basique"
      ? "La formule Basique Enseignant Seul (2 500 F CFA / 9 mois) inclut les élèves, les notes, les relevés et l'ordre de mérite, mais n'inclut pas les bulletins PDF."
      : "Votre formule École Primaire (7 500 F CFA / 9 mois) n'inclut pas les bulletins PDF. Passez à la formule supérieure Primaire Avec Bulletins (10 000 F CFA) ou VIP (22 000 F CFA) pour télécharger et imprimer tous les bulletins.";
    return {
      autorise: false,
      motif: "sans_bulletin",
      besoinBulletins: true,
      message: msgSansBulletin,
      quotaRestant: 0
    };
  }

  return { autorise: true, restant: 999999, illimite: true };
}

/**
 * Vérifie si une école a le droit d'inscrire un élève selon son abonnement
 */
function verifierQuotaEleves(ecole, nombreElevesActuels) {
  const abo = getAbonnementEcole(ecole);

  if (abo.plan !== "gratuit" && abo.statut === "actif") {
    return {
      autorise: true,
      limite: 999999,
      actuels: nombreElevesActuels,
      illimite: true
    };
  }

  if (abo.statut === "expire") {
    return {
      autorise: false,
      actuels: nombreElevesActuels,
      max: 0,
      restant: 0,
      illimite: false,
      nom_plan: abo.nom_plan,
      motif: "abonnement_expire",
      message: "Votre abonnement scolaire (9 mois) est expiré. Souscrivez un nouvel abonnement pour inscrire des élèves et utiliser la plateforme."
    };
  }

  if (abo.statut === "suspendu") {
    return {
      autorise: false,
      actuels: nombreElevesActuels,
      max: 0,
      restant: 0,
      illimite: false,
      nom_plan: abo.nom_plan,
      motif: "ecole_en_pause",
      message: "Votre établissement est actuellement mis en pause par l'administrateur. L'inscription d'élèves est suspendue."
    };
  }

  // Sans abonnement validé par le créateur : impossible d'inscrire des élèves
  let msgEleves = "Votre établissement doit disposer d'un abonnement validé par le créateur avant de pouvoir inscrire des élèves.";
  if (abo.statut === "en_attente") {
    msgEleves = "Votre paiement d'abonnement est en attente de validation par le créateur. L'inscription des élèves sera ouverte dès validation.";
  } else if (abo.statut === "refuse") {
    msgEleves = "Votre dernier paiement n'a pas été confirmé par le créateur. Soumettez une nouvelle référence valide pour inscrire vos élèves.";
  }
  return {
    autorise: false,
    enAttente: abo.statut === "en_attente" || abo.statut === "en_cours",
    refuse: abo.statut === "refuse",
    actuels: nombreElevesActuels,
    max: 0,
    restant: 0,
    illimite: false,
    nom_plan: abo.nom_plan,
    motif: "abonnement_requis_activite",
    message: msgEleves
  };
}

/**
 * Vérifie si une école a le droit d'ajouter une nouvelle classe selon son quota et son cycle
 */
function verifierQuotaClasses(ecole, nombreClassesActuelles, niveauBase = null) {
  const abo = getAbonnementEcole(ecole);
  if (abo.statut === "expire") {
    return {
      autorise: false,
      actuelles: nombreClassesActuelles,
      max: 0,
      nom_plan: abo.nom_plan,
      motif: "abonnement_expire",
      message: "Votre abonnement scolaire (9 mois) est expiré. Souscrivez un nouvel abonnement pour créer de nouvelles classes."
    };
  }
  if (abo.statut === "suspendu") {
    return {
      autorise: false,
      actuelles: nombreClassesActuelles,
      max: 0,
      nom_plan: abo.nom_plan,
      motif: "ecole_en_pause",
      message: "Votre établissement est actuellement mis en pause par l'administrateur."
    };
  }

  const estSolo = estCompteEnseignantSolo(ecole);
  if (abo.plan === "gratuit" || abo.statut !== "actif") {
    let msgClasses = estSolo
      ? "Votre compte Enseignant Solo doit disposer d'un abonnement Basique (2 500 F CFA / 9 mois) validé par le créateur avant de gérer ou ajouter des classes."
      : "Aucun abonnement validé n'est actif pour cet établissement. Soumettez votre abonnement (à partir de 7 500 F CFA / 9 mois) et attendez la validation du créateur avant de créer des classes.";
    if (abo.statut === "en_attente") {
      msgClasses = "Votre paiement d'abonnement est en attente de validation par le créateur. Vous pourrez créer vos classes dès que le créateur l'aura validé.";
    } else if (abo.statut === "refuse") {
      msgClasses = "Votre dernier paiement n'a pas été confirmé par le créateur. Soumettez un paiement valide avant de créer vos classes.";
    }
    return {
      autorise: false,
      enAttente: abo.statut === "en_attente" || abo.statut === "en_cours",
      refuse: abo.statut === "refuse",
      actuelles: nombreClassesActuelles,
      max: 0,
      nom_plan: abo.nom_plan,
      motif: "abonnement_requis_activite",
      message: msgClasses
    };
  }
  const max = estSolo ? 1 : (abo.nb_classes_max || 1);
  const cycle = estSolo ? "primaire" : (abo.cycle_autorise || "tous");
  const estExtensionEtab = typeof estLyceeOuPlus === "function" && estLyceeOuPlus(ecole);

  if (cycle !== "tous") {
    const labelsCycles = {
      primaire: "Primaire (Maternelle à CM2)",
      college: "Collège (6e à 3e)",
      lycee_general: "Lycée général",
      lycee_technique: "Lycée technique",
      professionnel: "Établissement professionnel",
      centre_formation: "Centre de formation"
    };
    if (["lycee_general", "lycee_technique", "professionnel", "centre_formation"].includes(cycle)) {
      const typeEcole = typeof getTypeEtablissementEcole === "function" ? getTypeEtablissementEcole(ecole) : cycle;
      const typeNiveau = (niveauBase && typeof detecterTypeClasse === "function") ? detecterTypeClasse(niveauBase) : "";
      if (typeEcole !== cycle || (typeNiveau && typeNiveau !== cycle)) {
        return {
          autorise: false,
          actuelles: nombreClassesActuelles,
          max: max,
          nom_plan: abo.nom_plan,
          message: `Votre formule "${abo.nom_plan}" (10 000 F / 9 mois) couvre uniquement le cycle ${labelsCycles[cycle] || cycle}. Passez à la formule VIP Tout inclus (22 000 F / 9 mois) pour gérer plusieurs cycles et types d'établissements.`
        };
      }
    } else if (niveauBase && typeof estCollege === "function") {
      const typeNiveau = typeof detecterTypeClasse === "function" ? detecterTypeClasse(niveauBase) : (estCollege(niveauBase) ? "college" : "primaire");
      const niveauEstCollege = estCollege(niveauBase);
      if (cycle === "primaire" && (niveauEstCollege || (typeNiveau && typeNiveau !== "primaire"))) {
        return {
          autorise: false,
          actuelles: nombreClassesActuelles,
          max: max,
          nom_plan: abo.nom_plan,
          message: estSolo
            ? "Un compte Enseignant Solo est strictement réservé aux classes du Primaire (Maternelle à CM2). Pour le Collège, le directeur doit créer l'établissement et fournir l'accès aux enseignants."
            : `Votre formule "${abo.nom_plan}" couvre uniquement 1 cycle : l'école primaire (Maternelle à CM2). Passez à VIP Tout inclus (22 000 F / 9 mois) pour ajouter le Collège, les Lycées ou les Formations.`
        };
      }
      if (cycle === "college" && (!niveauEstCollege || (typeNiveau && typeNiveau !== "college"))) {
        return {
          autorise: false,
          actuelles: nombreClassesActuelles,
          max: max,
          nom_plan: abo.nom_plan,
          message: `Votre formule "${abo.nom_plan}" couvre uniquement 1 cycle : le Collège (6e à 3e). Passez à VIP Tout inclus (22 000 F / 9 mois) pour ajouter le Primaire, les Lycées ou les Formations.`
        };
      }
    }
  } else if (niveauBase && typeof getCyclesAutorisesEcole === "function" && typeof detecterTypeClasse === "function") {
    const cyclesDeclares = getCyclesAutorisesEcole(ecole);
    const typeNiveau = detecterTypeClasse(niveauBase);
    if (cyclesDeclares.length > 0 && typeNiveau && !cyclesDeclares.includes(typeNiveau)) {
      const resume = typeof formaterResumeCyclesEcole === "function" ? formaterResumeCyclesEcole(ecole) : cyclesDeclares.join(", ");
      return {
        autorise: false,
        actuelles: nombreClassesActuelles,
        max: max,
        nom_plan: abo.nom_plan,
        message: `Votre établissement est configuré sur : ${resume}. Vous ne pouvez pas créer une classe d'un autre cycle sans mettre à jour les cycles de l'établissement.`
      };
    }
  }

  if (max >= 999) {
    return {
      autorise: true,
      actuelles: nombreClassesActuelles,
      max: 999,
      nom_plan: abo.nom_plan || "VIP (Classes illimitées)",
      message: null
    };
  }

  const atteint = nombreClassesActuelles >= max;
  let messageLimite = null;
  if (atteint) {
    messageLimite = (estSolo || abo.plan === "basique")
      ? "Un compte Enseignant Solo est limité à 1 seule classe du Primaire. Pour gérer plusieurs classes, créez un établissement (1 cycle à 10 000 F ou VIP Tout inclus à 22 000 F)."
      : `Vous avez atteint la limite de ${max} classe(s) de votre formule (${abo.nom_plan}). Passez à une formule supérieure (jusqu'à VIP 22 000 F / 9 mois) pour créer davantage de classes.`;
  }
  return {
    autorise: !atteint,
    actuelles: nombreClassesActuelles,
    max: max,
    nom_plan: abo.nom_plan,
    message: messageLimite
  };
}

/**
 * Vérifie si un module ou une capacité est actif pour l'école
 */
function verifierAccesModule(ecole, nomModule) {
  const abo = getAbonnementEcole(ecole);
  const estActif = abo.plan !== "gratuit" && abo.statut === "actif";
  if (nomModule === "bulletins") return estActif && abo.bulletins_inclus !== false;
  if (nomModule === "activites") return estActif;
  if (nomModule === "personnel_multiple") return estActif && abo.plan !== "basique";
  if (nomModule === "notes_bulletins") return true;
  if (abo.illimite || estActif) return true;
  return Array.isArray(abo.modules) && abo.modules.includes(nomModule);
}

/**
 * Consomme X téléchargements du quota
 */
async function consommerQuotaTelechargement(ecoleId, nbDocs = 1) {
  if (!ecoleId || typeof supabaseClient === "undefined") return;
  try {
    const { data: ecole } = await supabaseClient.from("ecoles").select("id, devise").eq("id", ecoleId).single();
    if (!ecole) return;

    const abo = getAbonnementEcole(ecole);
    if (abo.illimite) return; // Pas besoin de décompter si illimité

    const nouveauxConsommes = (abo.telechargements_consommes || 0) + nbDocs;
    const nouvelleDevise = encoderDeviseAbonnement(ecole.devise, {
      ...abo,
      telechargements_consommes: nouveauxConsommes
    });

    await supabaseClient.from("ecoles").update({ devise: nouvelleDevise }).eq("id", ecoleId);
  } catch (err) {
    console.warn("Erreur décompte quota:", err);
  }
}

/**
 * Recharge instantanément un pass ou quota flash
 */
async function rechargerQuotaFlash({
  ecoleId,
  passId,
  moyenPaiement,
  telephonePayeur,
  referenceTransaction,
  cyclesAutorises = null
}) {
  const pass = PASS_TELECHARGEMENT_RAPIDE.find(p => p.id === passId) || PASS_TELECHARGEMENT_RAPIDE[0];

  const { data: ecole, error: errGet } = await supabaseClient
    .from("ecoles")
    .select("*")
    .eq("id", ecoleId)
    .single();

  if (errGet) throw errGet;

  const profilActuel = getProfilActuelPourAbo();
  const estSuperAdmin = profilActuel?.role === "super_admin";
  const abo = getAbonnementEcole(ecole);
  const estSolo = estCompteEnseignantSolo(ecole);
  const formuleCible = resoudreFormuleParId(pass.planCible || pass.id) || FORMULES_PREDEFINIES.find(f => f.id === "primaire_avec_bulletin");
  const evalTrans = estTransitionInferieureAbonnement(ecole, formuleCible.id);
  if (evalTrans.estInferieur) {
    throw new Error(`⛔ Rétrogradation impossible : cet établissement dispose déjà de l'abonnement actif « ${evalTrans.nomPlanActuel} ». On ne peut jamais passer à une formule inférieure.`);
  }
  const verifTransition = peutPasserVersFormule(ecole, formuleCible.id, {
    autoriserSuperAdmin: estSuperAdmin,
    autoriserRenouvellementVip: true,
    autoriserRenouvellementSolo: estSolo
  });
  if (!verifTransition.autorise) {
    throw new Error(verifTransition.raison || "Changement d'abonnement non autorisé.");
  }

  // Prévention doublon de transaction & demande identique déjà en attente
  const refNet = String(referenceTransaction || "").trim();
  if (typeof normaliserCodeCle === "function" && refNet) {
    const refCle = normaliserCodeCle(refNet);
    const attenteActuelle = abo?.paiement_en_attente;
    if (attenteActuelle && attenteActuelle.statut === "en_attente" && normaliserCodeCle(attenteActuelle.reference_transaction || "") === refCle) {
      throw new Error(`⛔ Cette référence de transaction ("${refNet}") est déjà en attente de validation pour cet établissement.`);
    }
    if (typeof verifierDoublonPaiementAbonnement === "function") {
      try {
        const { data: existPays } = await supabaseClient
          .from("paiements_abonnements")
          .select("id, ecole_id, plan, montant, moyen_paiement, reference_transaction, statut, created_at");
        const verifDupPay = verifierDoublonPaiementAbonnement({
          ecole_id: ecoleId,
          plan: formuleCible.id,
          montant: pass.montant,
          moyen_paiement: moyenPaiement,
          reference_transaction: refNet
        }, existPays || []);
        if (verifDupPay.estDoublon) {
          throw new Error(`⛔ ${verifDupPay.message}`);
        }
      } catch (e) {
        if (e && e.message && e.message.startsWith("⛔")) throw e;
      }
    }
  }
  if (!estSuperAdmin && typeof verifierAbonnementActifExistant === "function") {
    const verifAboActif = verifierAbonnementActifExistant(ecole, formuleCible.id);
    if (verifAboActif.estDoublon) {
      throw new Error(`⛔ ${verifAboActif.message}`);
    }
  }

  const cyclesExistantsEcole = (typeof getCyclesAutorisesEcole === "function")
    ? getCyclesAutorisesEcole(ecole)
    : [];
  const cyclesChoisisPropres = Array.isArray(cyclesAutorises) && cyclesAutorises.length > 0
    ? cyclesAutorises.filter(Boolean)
    : (formuleCible.id === "vip" && cyclesExistantsEcole.length > 0 ? cyclesExistantsEcole : null);
  const typeEtabMaj = (formuleCible.id === "vip" && cyclesChoisisPropres)
    ? (cyclesChoisisPropres.length >= 2 ? "multi_cycles" : cyclesChoisisPropres[0])
    : undefined;

  const nomEcolePropre = typeof extraireNomEcole === "function" ? extraireNomEcole(ecole, "ÉTABLISSEMENT") : (ecole.nom || "ÉTABLISSEMENT");
  const typeCompte = estSolo ? "solo" : "ecole";

  // Si c'est le Super Admin qui valide directement : activation immédiate pour 9 mois
  if (estSuperAdmin) {
    const nouveauQuota = 999999;
    const nouveauPlan = formuleCible ? formuleCible.id : abo.plan;
    const nouveauStatut = "actif";
    const nouvellesClassesMax = formuleCible ? formuleCible.classesMax : (abo.nb_classes_max || 6);
    const bulletinsInclus = formuleCible ? formuleCible.bulletinsInclus : true;
    const cycleAutorise = formuleCible ? formuleCible.cycleAutorise : (abo.cycle_autorise || "tous");
    const maintenant = new Date();
    const dateDebutIso = maintenant.toISOString();
    const dateFinIso = calculerDateFin9Mois(maintenant);

    const nouvelleDevise = encoderDeviseAbonnement(ecole.devise, {
      ...abo,
      plan: nouveauPlan,
      nom_plan: formuleCible ? formuleCible.nom : pass.nom,
      nb_classes_max: nouvellesClassesMax,
      bulletins_inclus: bulletinsInclus,
      cycle_autorise: cycleAutorise,
      type_etablissement: typeEtabMaj,
      cycles_autorises: cyclesChoisisPropres || undefined,
      nb_cycles: cyclesChoisisPropres ? cyclesChoisisPropres.length : undefined,
      type_compte: typeCompte,
      est_solo: estSolo,
      prix: pass.montant,
      statut: nouveauStatut,
      date_debut: dateDebutIso,
      date_fin: dateFinIso,
      paiement_en_attente: null,
      paiement_refuse: null,
      quota_telechargements: nouveauQuota
    });

    const payloadUpdate = {
      devise: nouvelleDevise,
      statut_abonnement: nouveauStatut,
      plan_actuel: nouveauPlan,
      classes_autorisees: nouvellesClassesMax,
      ...(typeEtabMaj ? { type_etablissement: typeEtabMaj } : {})
    };
    const estServeurActif = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
    const { error: errUpd } = await supabaseClient.from("ecoles").update(payloadUpdate).eq("id", ecoleId);
    if (errUpd) {
      const payloadSansType = {
        devise: nouvelleDevise,
        statut_abonnement: nouveauStatut,
        plan_actuel: nouveauPlan,
        classes_autorisees: nouvellesClassesMax
      };
      const { error: errUpd2 } = await supabaseClient.from("ecoles").update(payloadSansType).eq("id", ecoleId);
      if (errUpd2) {
        const { error: errDev } = await supabaseClient.from("ecoles").update({ devise: nouvelleDevise }).eq("id", ecoleId);
        if (errDev && estServeurActif) throw errDev;
      }
    }

    if (typeof localStorage !== "undefined") {
      try {
        const ecoleMajAdmin = {
          ...ecole,
          id: ecoleId,
          devise: nouvelleDevise,
          plan_actuel: nouveauPlan,
          statut_abonnement: nouveauStatut,
          classes_autorisees: nouvellesClassesMax,
          ...(typeEtabMaj ? { type_etablissement: typeEtabMaj } : {}),
          ...(cyclesChoisisPropres ? { cycles_autorises: cyclesChoisisPropres, nb_cycles: cyclesChoisisPropres.length } : {})
        };
        localStorage.setItem("SAH_ECOLE_" + ecoleId, JSON.stringify(ecoleMajAdmin));
        localStorage.setItem("SAH_ABONNEMENT_" + ecoleId, JSON.stringify({
          plan: nouveauPlan,
          nom_plan: formuleCible ? formuleCible.nom : pass.nom,
          nb_classes_max: nouvellesClassesMax,
          bulletins_inclus: bulletinsInclus,
          cycle_autorise: cycleAutorise,
          ...(typeEtabMaj ? { type_etablissement: typeEtabMaj } : {}),
          ...(cyclesChoisisPropres ? { cycles_autorises: cyclesChoisisPropres, nb_cycles: cyclesChoisisPropres.length } : {}),
          type_compte: typeCompte,
          est_solo: estSolo,
          prix: pass.montant,
          statut: nouveauStatut,
          date_debut: dateDebutIso,
          date_fin: dateFinIso,
          paiement_en_attente: null,
          paiement_refuse: null,
          quota_telechargements: nouveauQuota,
          illimite: true,
          updated_at: dateDebutIso
        }));
        if (typeof window !== "undefined" && (!window.ECOLE_ACTIVE_CONFIG || window.ECOLE_ACTIVE_CONFIG.id === ecoleId)) {
          window.ECOLE_ACTIVE_CONFIG = { ...(window.ECOLE_ACTIVE_CONFIG || {}), ...ecoleMajAdmin };
        }
      } catch (_) {}
    }

    await enregistrerPaiementAbonnement({
      ecoleId: ecoleId,
      userId: profilActuel?.id || null,
      plan: pass.id,
      nomPlan: formuleCible ? formuleCible.nom : pass.nom,
      montant: pass.montant,
      moyenPaiement: moyenPaiement,
      telephonePayeur: telephonePayeur,
      referenceTransaction: referenceTransaction,
      statut: "valide"
    });

    if (typeof window !== "undefined" && typeof window.rafraichirBadgeAbonnementSidebar === "function") {
      window.rafraichirBadgeAbonnementSidebar();
    }
    if (typeof enregistrerActiviteUtilisateur === "function") {
      enregistrerActiviteUtilisateur({
        actionCode: "abonnement_activer",
        actionLabel: "A activé un abonnement",
        details: `${nomEcolePropre} · ${formuleCible ? formuleCible.nom : pass.nom}`,
        ecoleIdOverride: ecoleId
      }).catch(() => {});
    }
    return { succes: true, enAttenteValidation: false, pass: pass, quotaTotal: nouveauQuota };
  }

  // Pour tout client (Directeur, Enseignant Solo...) : empêcher un double envoi si une demande est déjà en attente
  if (abo.statut === "en_attente" || abo.statut === "en_cours" || abo.paiement_en_attente?.statut === "en_attente") {
    throw new Error("Votre demande d'abonnement est déjà enregistrée et en attente de validation par le créateur. Aucun nouvel envoi n'est nécessaire.");
  }

  // Mise EN ATTENTE de vérification par le Super Admin
  const demandePaiement = {
    id: "pay_" + Date.now(),
    ecole_id: ecoleId,
    ecole_nom: nomEcolePropre,
    plan_demande: formuleCible.id,
    nom_plan_demande: formuleCible.nom,
    cycles_autorises: cyclesChoisisPropres || undefined,
    nb_cycles: cyclesChoisisPropres ? cyclesChoisisPropres.length : undefined,
    montant: pass.montant,
    moyen_paiement: moyenPaiement,
    telephone_payeur: telephonePayeur,
    reference_transaction: referenceTransaction,
    demandeur_nom: profilActuel?.nom_complet || "",
    demandeur_email: profilActuel?.email || "",
    est_solo: estSolo,
    date_demande: new Date().toISOString(),
    statut: "en_attente"
  };

  // Si l'établissement a déjà un abonnement payant actif, on le préserve pendant l'examen de l'évolution ; sinon on reste en attente sur 'gratuit'
  const aDejaPlanPayantActif = (abo.plan !== "gratuit" && abo.statut === "actif");
  const planConserve = aDejaPlanPayantActif ? abo.plan : "gratuit";
  const nomPlanConserve = aDejaPlanPayantActif ? abo.nom_plan : "Paiement en attente de vérification";
  const statutConserve = aDejaPlanPayantActif ? "actif" : "en_attente";
  const classesConservees = aDejaPlanPayantActif ? abo.nb_classes_max : 999;

  const nouvelleDevise = encoderDeviseAbonnement(ecole.devise, {
    ...abo,
    plan: planConserve,
    nom_plan: nomPlanConserve,
    nb_classes_max: classesConservees,
    bulletins_inclus: aDejaPlanPayantActif ? abo.bulletins_inclus : false,
    cycle_autorise: aDejaPlanPayantActif ? abo.cycle_autorise : "tous",
    type_compte: typeCompte,
    est_solo: estSolo,
    prix: aDejaPlanPayantActif ? abo.prix : 0,
    statut: statutConserve,
    date_debut: aDejaPlanPayantActif ? abo.date_debut : demandePaiement.date_demande,
    date_fin: aDejaPlanPayantActif ? abo.date_fin : null,
    paiement_en_attente: demandePaiement,
    paiement_refuse: null,
    quota_telechargements: aDejaPlanPayantActif && abo.bulletins_inclus ? 999999 : 0
  });

  const payloadUpdate = {
    devise: nouvelleDevise,
    statut_abonnement: statutConserve,
    plan_actuel: planConserve,
    classes_autorisees: classesConservees
  };

  const estServeurActifClient = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  let soumisParRpc = false;
  let ecoleMajServeur = null;

  if (estServeurActifClient && typeof supabaseClient.rpc === "function") {
    try {
      const { data: rpcRes, error: rpcErr } = await supabaseClient.rpc("soumettre_demande_abonnement_ecole", {
        p_ecole_id: ecoleId,
        p_plan_demande: formuleCible.id,
        p_nom_plan_demande: formuleCible.nom,
        p_montant: pass.montant,
        p_moyen_paiement: moyenPaiement,
        p_telephone_payeur: telephonePayeur,
        p_reference_transaction: referenceTransaction,
        p_cycles_autorises: cyclesChoisisPropres || null,
        p_est_solo: estSolo,
        p_demandeur_nom: profilActuel?.nom_complet || "",
        p_demandeur_email: profilActuel?.email || ""
      });
      if (!rpcErr && rpcRes) {
        const parsedRpc = typeof rpcRes === "string" ? JSON.parse(rpcRes) : rpcRes;
        if (parsedRpc && parsedRpc.ecole) ecoleMajServeur = parsedRpc.ecole;
        if (parsedRpc && parsedRpc.demande) Object.assign(demandePaiement, parsedRpc.demande);
        soumisParRpc = true;
      } else if (rpcErr) {
        const msgRpc = String(rpcErr.message || "").toLowerCase();
        const codeRpc = String(rpcErr.code || "");
        const rpcAbsente = codeRpc === "42883" || codeRpc === "PGRST202" || msgRpc.includes("could not find") || msgRpc.includes("does not exist");
        if (!rpcAbsente) {
          throw new Error(rpcErr.message || "Soumission du paiement refusée.");
        }
      }
    } catch (eRpc) {
      const m = String(eRpc?.message || "").toLowerCase();
      if (!m.includes("could not find") && !m.includes("does not exist")) throw eRpc;
    }
  }

  if (!soumisParRpc) {
    const { error: errUpdClient } = await supabaseClient.from("ecoles").update(payloadUpdate).eq("id", ecoleId);
    if (errUpdClient) {
      const { error: errDevClient } = await supabaseClient.from("ecoles").update({ devise: nouvelleDevise }).eq("id", ecoleId);
      if (errDevClient && estServeurActifClient) throw errDevClient;
    }
  }

  // Synchroniser le cache local
  const deviseFinaleCache = ecoleMajServeur?.devise || nouvelleDevise;
  if (typeof localStorage !== "undefined") {
    try {
      const ecoleMaj = {
        ...ecole,
        ...(ecoleMajServeur || {}),
        id: ecoleId,
        devise: deviseFinaleCache,
        plan_actuel: ecoleMajServeur?.plan_actuel || planConserve,
        statut_abonnement: ecoleMajServeur?.statut_abonnement || statutConserve,
        classes_autorisees: ecoleMajServeur?.classes_autorisees || classesConservees
      };
      localStorage.setItem("SAH_ECOLE_" + ecoleId, JSON.stringify(ecoleMaj));
      localStorage.setItem("SAH_ABONNEMENT_" + ecoleId, JSON.stringify({
        ...abo,
        plan: ecoleMaj.plan_actuel,
        nom_plan: nomPlanConserve,
        nb_classes_max: classesConservees,
        bulletins_inclus: aDejaPlanPayantActif ? abo.bulletins_inclus : false,
        type_compte: typeCompte,
        est_solo: estSolo,
        statut: ecoleMaj.statut_abonnement,
        date_debut: aDejaPlanPayantActif ? abo.date_debut : demandePaiement.date_demande,
        date_fin: aDejaPlanPayantActif ? abo.date_fin : null,
        paiement_en_attente: demandePaiement,
        paiement_refuse: null,
        updated_at: new Date().toISOString()
      }));
      if (typeof window !== "undefined" && window.ECOLE_ACTIVE_CONFIG && window.ECOLE_ACTIVE_CONFIG.id === ecoleId) {
        window.ECOLE_ACTIVE_CONFIG = { ...window.ECOLE_ACTIVE_CONFIG, ...ecoleMaj };
      }
    } catch (_) {}
  }

  if (!soumisParRpc) {
    await enregistrerPaiementAbonnement({
      ecoleId: ecoleId,
      userId: profilActuel?.id || null,
      plan: formuleCible.id,
      nomPlan: formuleCible.nom,
      montant: pass.montant,
      moyenPaiement: moyenPaiement,
      telephonePayeur: telephonePayeur,
      referenceTransaction: referenceTransaction,
      demandeurNom: profilActuel?.nom_complet || "",
      demandeurEmail: profilActuel?.email || "",
      statut: "en_attente"
    });
  }
  if (typeof enregistrerActiviteUtilisateur === "function") {
    enregistrerActiviteUtilisateur({
      actionCode: "abonnement_demande",
      actionLabel: "A soumis un paiement d'abonnement",
      details: `${nomEcolePropre} · ${formuleCible.nom} (${referenceTransaction || "—"})`,
      ecoleIdOverride: ecoleId
    }).catch(() => {});
  }

  await notifierSuperAdminPaiementEmail({
    ecoleNom: nomEcolePropre,
    demandeurNom: profilActuel?.nom_complet || "",
    demandeurEmail: profilActuel?.email || "",
    nomPlan: formuleCible.nom,
    montant: pass.montant,
    moyenPaiement: moyenPaiement,
    telephonePayeur: telephonePayeur,
    referenceTransaction: referenceTransaction
  });

  if (typeof window !== "undefined" && typeof window.rafraichirBadgeAbonnementSidebar === "function") {
    window.rafraichirBadgeAbonnementSidebar();
  }

  return { succes: true, enAttenteValidation: true, pass: pass, demande: demandePaiement };
}

/**
 * Met à jour l'abonnement de l'école dans Supabase
 */
async function sauvegarderAbonnementEcole(ecoleId, abonnementData) {
  const { data: ecole, error: errGet } = await supabaseClient
    .from("ecoles")
    .select("*")
    .eq("id", ecoleId)
    .single();

  if (errGet) throw errGet;

  const formule = resoudreFormuleParId(abonnementData.plan) || FORMULES_PREDEFINIES.find(f => f.id === "gratuit");
  const plan = formule ? formule.id : (abonnementData.plan || "gratuit");
  const statut = abonnementData.statut || "actif";
  // Règle absolue : on ne peut JAMAIS rétrograder un abonnement actif vers une formule inférieure
  if (statut === "actif") {
    const evalTrans = estTransitionInferieureAbonnement(ecole, plan);
    if (evalTrans.estInferieur) {
      throw new Error(`⛔ Rétrogradation impossible : cet établissement dispose déjà de l'abonnement actif « ${evalTrans.nomPlanActuel} ». On ne peut jamais passer à une formule inférieure.`);
    }
  }
  const profilActuel = getProfilActuelPourAbo();
  if (profilActuel?.role !== "super_admin") {
    const verifTransition = peutPasserVersFormule(ecole, plan, {
      autoriserSuperAdmin: false,
      autoriserRenouvellementVip: true
    });
    if (!verifTransition.autorise) {
      throw new Error(verifTransition.raison || "Transition d'abonnement non autorisée.");
    }
  }
  const classesMax = Number(abonnementData.nb_classes_max) || formule.classesMax;
  const bulletinsInclus = (typeof abonnementData.bulletins_inclus === "boolean")
    ? abonnementData.bulletins_inclus
    : formule.bulletinsInclus;
  const cycleAutorise = abonnementData.cycle_autorise || formule.cycleAutorise || "tous";
  const prixPlan = Number(abonnementData.prix) || formule.prixBase;
  const dateDebut = abonnementData.date_debut || new Date().toISOString();
  const dateFin = abonnementData.date_fin !== undefined
    ? abonnementData.date_fin
    : ((plan !== "gratuit" && statut === "actif") ? calculerDateFin9Mois(dateDebut) : null);

  const aboComplet = {
    ...abonnementData,
    plan,
    nom_plan: abonnementData.nom_plan || formule.nom,
    nb_classes_max: classesMax,
    bulletins_inclus: bulletinsInclus,
    cycle_autorise: cycleAutorise,
    prix: prixPlan,
    statut,
    date_debut: dateDebut,
    date_fin: dateFin
  };

  const nouvelleDevise = encoderDeviseAbonnement(ecole?.devise, aboComplet);

  const payloadUpdate = {
    devise: nouvelleDevise,
    plan_actuel: plan,
    statut_abonnement: statut,
    classes_autorisees: classesMax,
    ...(abonnementData.type_etablissement ? { type_etablissement: abonnementData.type_etablissement } : {})
  };

  let updateOk = false;
  try {
    const { error: errUpdate } = await supabaseClient
      .from("ecoles")
      .update(payloadUpdate)
      .eq("id", ecoleId);
    if (!errUpdate) updateOk = true;
  } catch (_) {}

  if (!updateOk && payloadUpdate.type_etablissement) {
    try {
      const payloadSansType = {
        devise: nouvelleDevise,
        plan_actuel: plan,
        statut_abonnement: statut,
        classes_autorisees: classesMax
      };
      const { error: errUpd2 } = await supabaseClient
        .from("ecoles")
        .update(payloadSansType)
        .eq("id", ecoleId);
      if (!errUpd2) updateOk = true;
    } catch (_) {}
  }

  if (!updateOk) {
    try {
      const { error: errUpd3 } = await supabaseClient
        .from("ecoles")
        .update({
          devise: nouvelleDevise,
          plan_actuel: plan,
          statut_abonnement: statut
        })
        .eq("id", ecoleId);
      if (!errUpd3) updateOk = true;
    } catch (_) {}
  }

  if (!updateOk) {
    // Repli sur le champ devise seul si certaines colonnes n'existent pas
    const { error: errDevise } = await supabaseClient
      .from("ecoles")
      .update({ devise: nouvelleDevise })
      .eq("id", ecoleId);
    if (errDevise) throw errDevise;
  }

  // 1. Sauvegarder dans le cache local pour cette école
  if (typeof localStorage !== "undefined") {
    try {
      const nomFormule = aboComplet.nom_plan;
      const ecoleMiseAJour = {
        ...(ecole || {}),
        id: ecoleId,
        devise: nouvelleDevise,
        plan_actuel: plan,
        statut_abonnement: statut,
        classes_autorisees: classesMax,
        ...(abonnementData.type_etablissement ? { type_etablissement: abonnementData.type_etablissement } : {}),
        ...(Array.isArray(abonnementData.cycles_autorises) && abonnementData.cycles_autorises.length > 0
          ? { cycles_autorises: abonnementData.cycles_autorises, nb_cycles: abonnementData.cycles_autorises.length }
          : {})
      };

      localStorage.setItem("SAH_ECOLE_" + ecoleId, JSON.stringify(ecoleMiseAJour));

      localStorage.setItem("SAH_ABONNEMENT_" + ecoleId, JSON.stringify({
        plan: plan,
        nom_plan: nomFormule,
        nb_classes_max: classesMax,
        bulletins_inclus: bulletinsInclus,
        cycle_autorise: cycleAutorise,
        ...(abonnementData.type_etablissement ? { type_etablissement: abonnementData.type_etablissement } : {}),
        ...(Array.isArray(abonnementData.cycles_autorises) && abonnementData.cycles_autorises.length > 0
          ? { cycles_autorises: abonnementData.cycles_autorises, nb_cycles: abonnementData.cycles_autorises.length }
          : {}),
        prix: prixPlan,
        modules: abonnementData.modules || ["notes_bulletins"],
        statut: statut,
        date_debut: dateDebut,
        date_fin: dateFin,
        paiement_en_attente: abonnementData.paiement_en_attente !== undefined ? abonnementData.paiement_en_attente : null,
        paiement_refuse: abonnementData.paiement_refuse !== undefined ? abonnementData.paiement_refuse : null,
        quota_telechargements: (plan !== "gratuit" && bulletinsInclus) ? 999999 : 0,
        illimite: (plan !== "gratuit" && statut === "actif"),
        updated_at: new Date().toISOString()
      }));
      if (typeof window !== "undefined" && (!window.ECOLE_ACTIVE_CONFIG || window.ECOLE_ACTIVE_CONFIG.id === ecoleId)) {
        window.ECOLE_ACTIVE_CONFIG = { ...(window.ECOLE_ACTIVE_CONFIG || {}), ...ecoleMiseAJour };
      }

      // Mettre à jour SAH_ECOLES_CACHE
      try {
        const cacheEcoles = JSON.parse(localStorage.getItem("SAH_ECOLES_CACHE") || "[]");
        if (Array.isArray(cacheEcoles)) {
          const idx = cacheEcoles.findIndex(e => e && e.id === ecoleId);
          if (idx !== -1) cacheEcoles[idx] = { ...cacheEcoles[idx], ...ecoleMiseAJour };
          else cacheEcoles.push(ecoleMiseAJour);
          localStorage.setItem("SAH_ECOLES_CACHE", JSON.stringify(cacheEcoles));
        }
      } catch (_) {}

      // 2. Mettre à jour la session utilisateur active si elle est rattachée à cette école
      const clesProfil = ["SAH_ACTIVE_USER_PROFILE", "SAH_PROFIL_SESSION"];
      clesProfil.forEach(cle => {
        try {
          const sessionLocale = localStorage.getItem(cle);
          if (sessionLocale) {
            const profilActif = JSON.parse(sessionLocale);
            if (profilActif && (profilActif.ecole_id === ecoleId || !profilActif.ecole_id)) {
              if (profilActif.ecoles) {
                profilActif.ecoles = { ...profilActif.ecoles, ...ecoleMiseAJour };
              } else if (profilActif.ecole_id === ecoleId) {
                profilActif.ecoles = ecoleMiseAJour;
              }
              localStorage.setItem(cle, JSON.stringify(profilActif));
            }
          }
        } catch (_) {}
      });

      if (typeof window !== "undefined") {
        if (window.ECOLE_ACTIVE_CONFIG && window.ECOLE_ACTIVE_CONFIG.id === ecoleId) {
          window.ECOLE_ACTIVE_CONFIG = { ...window.ECOLE_ACTIVE_CONFIG, ...ecoleMiseAJour };
        }
        [window.SAH_ECOLES_CACHE, window.ECOLES_ADMIN, window.ECOLES_RESEAU_DASHBOARD].forEach(arr => {
          if (Array.isArray(arr)) {
            const idxArr = arr.findIndex(e => e && e.id === ecoleId);
            if (idxArr !== -1) arr[idxArr] = { ...arr[idxArr], ...ecoleMiseAJour };
          }
        });
      }
    } catch (_) {}
  }

  if (typeof window !== "undefined" && typeof window.rafraichirBadgeAbonnementSidebar === "function") {
    window.rafraichirBadgeAbonnementSidebar();
  }

  return true;
}

/**
 * Enregistre une transaction d'abonnement dans la table paiements_abonnements si disponible
 */
async function enregistrerPaiementAbonnement({
  ecoleId,
  userId,
  plan,
  nomPlan,
  montant,
  moyenPaiement,
  telephonePayeur,
  referenceTransaction,
  demandeurNom = "",
  demandeurEmail = "",
  statut = "valide",
  idempotencyKey = null
}) {
  const refNet = String(referenceTransaction || "").trim();
  const cleIdem = idempotencyKey || (typeof genererCleIdempotence === "function"
    ? genererCleIdempotence("pay", ecoleId || "", plan || "", montant || 0, refNet || moyenPaiement || "")
    : null);

  // Vérification préventive anti-double paiement
  if (typeof verifierDoublonPaiementAbonnement === "function") {
    try {
      let existants = [];
      if (refNet) {
        const { data: dRef } = await supabaseClient
          .from("paiements_abonnements")
          .select("id, ecole_id, plan, montant, moyen_paiement, reference_transaction, statut, created_at");
        if (Array.isArray(dRef)) existants = dRef;
      } else if (ecoleId) {
        existants = await listerPaiementsEcole(ecoleId);
      }
      const verifPay = verifierDoublonPaiementAbonnement({
        ecole_id: ecoleId,
        plan,
        montant,
        moyen_paiement: moyenPaiement,
        reference_transaction: refNet
      }, existants);
      if (verifPay.estDoublon) {
        const errDup = new Error(`⛔ ${verifPay.message}`);
        errDup.code = "DOUBLON_PAIEMENT";
        throw errDup;
      }
    } catch (e) {
      if (e && e.code === "DOUBLON_PAIEMENT") throw e;
    }
  }

  try {
    const payloadBase = {
      ecole_id: ecoleId,
      user_id: userId || null,
      plan: plan,
      nom_plan: nomPlan,
      montant: montant || 0,
      moyen_paiement: moyenPaiement,
      telephone_payeur: telephonePayeur || "",
      reference_transaction: refNet,
      statut: statut,
      annee_scolaire: "2026-2027"
    };
    const payloadComplet = {
      ...payloadBase,
      ...(demandeurNom ? { demandeur_nom: demandeurNom } : {}),
      ...(demandeurEmail ? { demandeur_email: demandeurEmail } : {}),
      ...(cleIdem ? { idempotency_key: cleIdem } : {})
    };
    let res = await supabaseClient
      .from("paiements_abonnements")
      .insert(payloadComplet)
      .select()
      .single();
    if (res.error) {
      const msgErr = String(res.error.message || "").toLowerCase();
      if (msgErr.includes("idempotency_key") || msgErr.includes("demandeur_nom") || msgErr.includes("demandeur_email")) {
        res = await supabaseClient
          .from("paiements_abonnements")
          .insert(payloadBase)
          .select()
          .single();
      }
    }
    if (res.error) {
      if (res.error.code === "23505") {
        const errDup = new Error(`⛔ Transaction en double détectée : la référence "${refNet}" a déjà été enregistrée.`);
        errDup.code = "DOUBLON_PAIEMENT";
        throw errDup;
      }
      console.warn("Notice enregistrement paiement:", res.error);
    }
    return res.data;
  } catch (err) {
    if (err && err.code === "DOUBLON_PAIEMENT") throw err;
    console.warn("Table paiements_abonnements non active:", err);
    return null;
  }
}

/**
 * Récupère l'historique des paiements d'abonnements d'une école
 */
async function listerPaiementsEcole(ecoleId) {
  try {
    const { data, error } = await supabaseClient
      .from("paiements_abonnements")
      .select("*")
      .eq("ecole_id", ecoleId)
      .order("created_at", { ascending: false });
    if (error) return [];
    return data || [];
  } catch (e) {
    return [];
  }
}

/**
 * Super Admin : liste tous les paiements (table paiements_abonnements + demandes en attente sur ecoles)
 */
async function listerPaiementsSuperAdmin() {
  if (typeof supabaseClient === "undefined") return [];
  let ecoles = [];
  let paiementsDb = [];
  if (typeof window !== "undefined") window.SAH_DERNIERE_ERREUR_PAIEMENTS = null;
  try {
    const { data: ec, error: errEc } = await supabaseClient.from("ecoles").select("*");
    if (errEc && typeof window !== "undefined") window.SAH_DERNIERE_ERREUR_PAIEMENTS = errEc.message || "Erreur chargement écoles";
    ecoles = ec || [];
  } catch (e) {
    if (typeof window !== "undefined") window.SAH_DERNIERE_ERREUR_PAIEMENTS = e?.message || "Erreur chargement écoles";
  }
  try {
    const { data: pa, error: errPa } = await supabaseClient
      .from("paiements_abonnements")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    if (errPa && typeof window !== "undefined" && !window.SAH_DERNIERE_ERREUR_PAIEMENTS) {
      window.SAH_DERNIERE_ERREUR_PAIEMENTS = errPa.message || "Erreur chargement paiements";
    }
    paiementsDb = pa || [];
  } catch (_) {}

  const mapEcoles = new Map();
  ecoles.forEach(e => { if (e?.id) mapEcoles.set(e.id, e); });

  const resultats = paiementsDb.map(p => {
    const ec = mapEcoles.get(p.ecole_id);
    const nomEc = ec
      ? (typeof extraireNomEcole === "function" ? extraireNomEcole(ec, "ÉTABLISSEMENT") : (ec.nom || "ÉTABLISSEMENT"))
      : "Établissement";
    const aboEc = ec ? getAbonnementEcole(ec) : null;
    const att = aboEc?.paiement_en_attente;
    return {
      id: p.id,
      ecole_id: p.ecole_id,
      ecole_nom: nomEc,
      est_solo: Boolean(aboEc?.est_solo || p.plan === "basique"),
      plan: p.plan,
      nom_plan: p.nom_plan,
      montant: Number(p.montant) || 0,
      moyen_paiement: p.moyen_paiement,
      telephone_payeur: p.telephone_payeur || "",
      reference_transaction: p.reference_transaction || "",
      statut: p.statut || "valide",
      demandeur_nom: p.demandeur_nom || (att && att.reference_transaction === p.reference_transaction ? att.demandeur_nom : "") || "",
      demandeur_email: p.demandeur_email || (att && att.reference_transaction === p.reference_transaction ? att.demandeur_email : "") || "",
      created_at: p.created_at
    };
  });

  ecoles.forEach(ec => {
    const aboEc = getAbonnementEcole(ec);
    const att = aboEc?.paiement_en_attente;
    if (!att || att.statut !== "en_attente") return;
    const existeDeja = resultats.some(r =>
      r.ecole_id === ec.id &&
      r.statut === "en_attente" &&
      String(r.reference_transaction || "").trim() === String(att.reference_transaction || "").trim()
    );
    if (!existeDeja) {
      const nomEc = typeof extraireNomEcole === "function" ? extraireNomEcole(ec, "ÉTABLISSEMENT") : (ec.nom || "ÉTABLISSEMENT");
      resultats.unshift({
        id: null,
        ecole_id: ec.id,
        ecole_nom: nomEc,
        est_solo: Boolean(aboEc?.est_solo || att.est_solo || att.plan_demande === "basique"),
        plan: att.plan_demande || "basique",
        nom_plan: att.nom_plan_demande || "Formule",
        montant: Number(att.montant) || 0,
        moyen_paiement: att.moyen_paiement || "",
        telephone_payeur: att.telephone_payeur || "",
        reference_transaction: att.reference_transaction || "",
        statut: "en_attente",
        demandeur_nom: att.demandeur_nom || "",
        demandeur_email: att.demandeur_email || "",
        created_at: att.date_demande || ec.created_at
      });
    }
  });

  resultats.sort((a, b) => {
    const aAtt = a.statut === "en_attente" ? 0 : 1;
    const bAtt = b.statut === "en_attente" ? 0 : 1;
    if (aAtt !== bAtt) return aAtt - bAtt;
    return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
  });

  return resultats;
}

/**
 * Super Admin : valide un paiement en attente et active immédiatement l'abonnement de l'école
 */
async function validerPaiementSuperAdmin({ paiementId = null, ecoleId, planId, referenceTransaction = "" }) {
  const profil = getProfilActuelPourAbo();
  if (profil?.role !== "super_admin") {
    throw new Error("Action réservée au Super Administrateur.");
  }
  if (!ecoleId) throw new Error("Identifiant d'établissement manquant.");

  const { data: ecole, error: errEc } = await supabaseClient
    .from("ecoles")
    .select("*")
    .eq("id", ecoleId)
    .single();
  if (errEc || !ecole) throw new Error("Établissement introuvable.");

  const abo = getAbonnementEcole(ecole);
  const att = abo?.paiement_en_attente || {};
  const planFinalId = planId || att.plan_demande || "primaire_avec_bulletin";
  const formule = resoudreFormuleParId(planFinalId) || FORMULES_PREDEFINIES.find(f => f.id === "primaire_avec_bulletin");
  const evalTransVal = estTransitionInferieureAbonnement(ecole, formule.id);
  if (evalTransVal.estInferieur) {
    throw new Error(`⛔ Validation bloquée : cet établissement dispose déjà de l'abonnement actif « ${evalTransVal.nomPlanActuel} ». Impossible de passer à une formule inférieure (« ${formule.nom} »).`);
  }
  const estSolo = Boolean(abo.est_solo || att.est_solo || formule.id === "basique");
  const maintenant = new Date();
  const dateDebutIso = maintenant.toISOString();
  const dateFinIso = calculerDateFin9Mois(maintenant);

  const cyclesExistants = (typeof getCyclesAutorisesEcole === "function") ? getCyclesAutorisesEcole(ecole) : [];
  const cyclesDemandes = Array.isArray(att.cycles_autorises) && att.cycles_autorises.length > 0
    ? att.cycles_autorises
    : (formule.id === "vip" && cyclesExistants.length > 0 ? cyclesExistants : undefined);
  const typeEtabDemande = (formule.id === "vip" && cyclesDemandes)
    ? (cyclesDemandes.length >= 2 ? "multi_cycles" : cyclesDemandes[0])
    : undefined;

  await sauvegarderAbonnementEcole(ecoleId, {
    plan: formule.id,
    nom_plan: formule.nom,
    nb_classes_max: formule.classesMax,
    bulletins_inclus: formule.bulletinsInclus,
    cycle_autorise: formule.cycleAutorise || "tous",
    type_etablissement: typeEtabDemande,
    cycles_autorises: cyclesDemandes,
    nb_cycles: cyclesDemandes ? cyclesDemandes.length : undefined,
    type_compte: estSolo ? "solo" : "ecole",
    est_solo: estSolo,
    prix: formule.prixBase,
    modules: ["notes_bulletins"],
    statut: "actif",
    paiement_en_attente: null,
    paiement_refuse: null,
    date_debut: dateDebutIso,
    date_fin: dateFinIso
  });

  try {
    if (paiementId) {
      const { error: errPayId } = await supabaseClient
        .from("paiements_abonnements")
        .update({ statut: "valide" })
        .eq("id", paiementId);
      if (errPayId) console.warn("Notice maj paiement:", errPayId.message);
    } else {
      let q = supabaseClient
        .from("paiements_abonnements")
        .update({ statut: "valide" })
        .eq("ecole_id", ecoleId)
        .eq("statut", "en_attente");
      if (referenceTransaction) q = q.eq("reference_transaction", referenceTransaction);
      const { error: errPayQ } = await q;
      if (errPayQ) console.warn("Notice maj paiement:", errPayQ.message);
    }
  } catch (_) {}

  if (typeof enregistrerActiviteUtilisateur === "function") {
    enregistrerActiviteUtilisateur({
      actionCode: "abonnement_valider",
      actionLabel: "A validé un abonnement",
      details: `${typeof extraireNomEcole === "function" ? extraireNomEcole(ecole, "Établissement") : (ecole.nom || ecoleId)} · ${formule.nom}`,
      ecoleIdOverride: ecoleId
    }).catch(() => {});
  }

  return true;
}

/**
 * Super Admin : refuse un paiement non retrouvé / invalide
 */
async function refuserPaiementSuperAdmin({ paiementId = null, ecoleId, referenceTransaction = "", motif = "Référence de paiement non retrouvée ou invalide." }) {
  const profil = getProfilActuelPourAbo();
  if (profil?.role !== "super_admin") {
    throw new Error("Action réservée au Super Administrateur.");
  }
  if (!ecoleId) throw new Error("Identifiant d'établissement manquant.");

  const { data: ecole } = await supabaseClient.from("ecoles").select("*").eq("id", ecoleId).single();
  if (ecole) {
    const abo = getAbonnementEcole(ecole);
    const aDejaPlanPayant = (abo.plan !== "gratuit" && abo.statut === "actif");
    const planFinal = aDejaPlanPayant ? abo.plan : "gratuit";
    const statutFinal = aDejaPlanPayant ? "actif" : (abo.statut === "expire" ? "expire" : "refuse");
    const nouvelleDevise = encoderDeviseAbonnement(ecole.devise, {
      ...abo,
      plan: planFinal,
      nom_plan: aDejaPlanPayant ? abo.nom_plan : (statutFinal === "expire" ? "Abonnement Expiré" : "Paiement non confirmé"),
      nb_classes_max: aDejaPlanPayant ? abo.nb_classes_max : 999,
      bulletins_inclus: aDejaPlanPayant ? abo.bulletins_inclus : false,
      statut: statutFinal,
      date_debut: aDejaPlanPayant ? abo.date_debut : (abo.date_debut || null),
      date_fin: aDejaPlanPayant ? abo.date_fin : (abo.date_fin || null),
      paiement_en_attente: null,
      paiement_refuse: {
        reference_transaction: referenceTransaction || abo.paiement_en_attente?.reference_transaction || "",
        motif: motif,
        date_refus: new Date().toISOString()
      }
    });
    const estServeurActif = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
    const { error: errRef } = await supabaseClient.from("ecoles").update({
      devise: nouvelleDevise,
      statut_abonnement: statutFinal,
      plan_actuel: planFinal
    }).eq("id", ecoleId);
    if (errRef) {
      const { error: errRefDev } = await supabaseClient.from("ecoles").update({ devise: nouvelleDevise }).eq("id", ecoleId);
      if (errRefDev && estServeurActif) throw errRefDev;
    }
    if (typeof localStorage !== "undefined") {
      try {
        const ecoleMajRefus = { ...ecole, devise: nouvelleDevise, statut_abonnement: statutFinal, plan_actuel: planFinal };
        localStorage.setItem("SAH_ECOLE_" + ecoleId, JSON.stringify(ecoleMajRefus));
        localStorage.setItem("SAH_ABONNEMENT_" + ecoleId, JSON.stringify({
          ...abo,
          plan: planFinal,
          statut: statutFinal,
          paiement_en_attente: null,
          paiement_refuse: {
            reference_transaction: referenceTransaction || abo.paiement_en_attente?.reference_transaction || "",
            motif: motif,
            date_refus: new Date().toISOString()
          },
          updated_at: new Date().toISOString()
        }));
      } catch (_) {}
    }
  }

  try {
    if (paiementId) {
      const { error: errP } = await supabaseClient
        .from("paiements_abonnements")
        .update({ statut: "refuse" })
        .eq("id", paiementId);
      if (errP) console.warn("Notice maj refus paiement:", errP.message);
    } else {
      let q = supabaseClient
        .from("paiements_abonnements")
        .update({ statut: "refuse" })
        .eq("ecole_id", ecoleId)
        .eq("statut", "en_attente");
      if (referenceTransaction) q = q.eq("reference_transaction", referenceTransaction);
      const { error: errPQ } = await q;
      if (errPQ) console.warn("Notice maj refus paiement:", errPQ.message);
    }
  } catch (_) {}

  return true;
}

// ============================================================
// MODAL D'ACTIVATION & PAIEMENT ABONNEMENT (F CFA)
// ============================================================

let CALLBACK_SUCCES_PAIEMENT_EXPRESS = null;
let PASS_EXPRESS_CHOISI = "primaire_avec_bulletin";
let MOYEN_EXPRESS_CHOISI = "moov_money";
let ECOLE_EXPRESS_ID = null;
let ECOLE_EXPRESS_OBJ = null;
let CONFIRMATION_UPGRADE_EXPRESS_OK = false;

function ouvrirModalPaiementExpress({ motif, message, ecole, nbDemandes = 1, besoinBulletins = false, onSucces }) {
  if (typeof fermerSidebarMobile === "function") fermerSidebarMobile();
  if (typeof document !== "undefined" && document.body) {
    document.body.classList.remove("menu-ouvert");
  }

  CALLBACK_SUCCES_PAIEMENT_EXPRESS = onSucces;
  ECOLE_EXPRESS_ID = ecole?.id || (typeof MON_PROFIL !== "undefined" ? MON_PROFIL?.ecole_id : null) || getProfilActuelPourAbo()?.ecole_id || null;
  CONFIRMATION_UPGRADE_EXPRESS_OK = false;

  let ecoleContext = ecole && typeof ecole === "object" ? { ...ecole } : {};
  if (!ecoleContext.id && ECOLE_EXPRESS_ID) ecoleContext.id = ECOLE_EXPRESS_ID;
  if (!ecoleContext.devise && typeof window !== "undefined" && window.ECOLE_ACTIVE_CONFIG && String(window.ECOLE_ACTIVE_CONFIG.id) === String(ecoleContext.id)) {
    ecoleContext = { ...window.ECOLE_ACTIVE_CONFIG, ...ecoleContext };
  }
  ECOLE_EXPRESS_OBJ = ecoleContext;

  let modalEl = document.getElementById("modalPaiementExpress");
  if (!modalEl) {
    modalEl = document.createElement("div");
    modalEl.id = "modalPaiementExpress";
    modalEl.className = "modal-overlay";
    document.body.appendChild(modalEl);
  }
  modalEl.style.overflowY = "auto";
  modalEl.style.webkitOverflowScrolling = "touch";
  modalEl.style.overscrollBehavior = "contain";

  const aboActuel = getAbonnementEcole(ecoleContext);
  const decompteActuel = calculerDecompteAbonnement(aboActuel);
  const estSolo = estCompteEnseignantSolo(ecoleContext);
  const estExpireModal = aboActuel.statut === "expire";
  const estSuspenduModal = aboActuel.statut === "suspendu";
  const estDejaBasiqueActif = (estSolo && aboActuel.plan === "basique" && aboActuel.statut === "actif");
  const estDejaVipActif = (!estSolo && aboActuel.plan === "vip" && aboActuel.statut === "actif");
  const requiertBulletins = !estSolo && Boolean(besoinBulletins || motif === "sans_bulletin");
  const formulesAffichees = getFormulesEvolutionAutorisees(ecoleContext, {
    besoinBulletins: requiertBulletins,
    autoriserRenouvellementVip: estDejaVipActif,
    autoriserRenouvellementSolo: estDejaBasiqueActif
  });

  if (formulesAffichees.length > 0 && !formulesAffichees.some(p => p.id === PASS_EXPRESS_CHOISI)) {
    PASS_EXPRESS_CHOISI = formulesAffichees[0].id;
  }

  const _escAbo = (v) => typeof escapeHtml === "function" ? escapeHtml(v) : String(v ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
  const planEnCoursLabel = aboActuel.plan !== "gratuit" && aboActuel.statut === "actif"
    ? (estSolo
      ? `Abonnement actuel : <b>${_escAbo(aboActuel.nom_plan)}</b> (2 500 F CFA / 9 mois · ${_escAbo(decompteActuel?.libelle || "")}).`
      : `Abonnement actuel : <b>${_escAbo(aboActuel.nom_plan)}</b> (${_escAbo(decompteActuel?.libelle || "9 mois")}) — Passage autorisé uniquement vers une formule supérieure.`)
    : "";

  const titreMotif = estExpireModal
    ? "⛔ Abonnement expiré — Réabonnement requis"
    : (estSuspenduModal
      ? "⏸️ Établissement mis en pause"
      : (estSolo
        ? (estDejaBasiqueActif ? "✅ Renouveler votre abonnement Enseignant Solo" : "🚀 Activer votre abonnement Enseignant Solo")
        : (estDejaVipActif
          ? "👑 Formule VIP active (Maximum)"
          : (motif === "abonnement_requis_activite"
            ? "🚀 Activer votre abonnement (9 mois) pour démarrer"
            : (aboActuel.plan !== "gratuit" ? "⬆️ Passer à une formule supérieure" : "🔒 Activer votre abonnement (9 mois)")))));

  const descMotif = estExpireModal
    ? "Votre abonnement scolaire de 9 mois est arrivé à terme. Souscrivez un nouvel abonnement ci-dessous : une nouvelle période de 9 mois démarrera dès la validation de votre paiement."
    : (estSuspenduModal
      ? "Cet établissement est actuellement mis en pause par l'administrateur."
      : (estSolo
        ? (estDejaBasiqueActif
          ? "Votre formule Basique Enseignant Solo (2 500 F CFA / 9 mois) est active pour votre classe unique. Vous pouvez la renouveler ci-dessous."
          : "Votre espace classe est prêt. Activez l'abonnement Basique Enseignant Solo (2 500 F CFA / 9 mois) pour inscrire vos élèves, saisir les notes et imprimer vos relevés.")
        : (message || (estDejaVipActif
          ? "Votre établissement bénéficie déjà de la formule maximale VIP (classes illimitées et tous bulletins inclus pendant 9 mois)."
          : "Choisissez la formule adaptée à votre établissement (valable 9 mois à compter de la validation) pour débloquer ces fonctionnalités."))));

  const labelSectionFormule = estSolo
    ? "1. Votre formule Enseignant Solo (9 mois) :"
    : (estDejaVipActif ? "1. Renouvellement VIP (9 mois) :" : (formulesAffichees.length === 1 ? "1. Formule disponible (9 mois) :" : "1. Choisissez votre formule (9 mois) :"));

  const attenteInfo = aboActuel.paiement_en_attente;
  const refuseInfo = aboActuel.paiement_refuse;
  const estSuperAdminModal = getProfilActuelPourAbo()?.role === "super_admin";
  const estEnAttenteValidationModal = !estSuperAdminModal && (
    aboActuel.statut === "en_attente" ||
    aboActuel.statut === "en_cours" ||
    attenteInfo?.statut === "en_attente"
  );

  if (estEnAttenteValidationModal) {
    const planAtt = attenteInfo?.nom_plan_demande || aboActuel.nom_plan || "Abonnement choisi";
    const montantAtt = Number(attenteInfo?.montant) > 0 ? `${Number(attenteInfo.montant).toLocaleString("fr-FR")} F CFA` : "";
    const refAtt = attenteInfo?.reference_transaction || "";
    const dateAtt = attenteInfo?.date_demande ? new Date(attenteInfo.date_demande).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "";
    const waTextAtt = encodeURIComponent(`Bonjour, mon abonnement SAH Gestion Scolaire (${planAtt}${refAtt ? " - Réf: " + refAtt : ""}) est en attente de validation. Merci de vérifier et valider mon compte.`);
    modalEl.innerHTML = `
      <div class="modal" style="max-width:540px;width:100%;max-height:90vh;max-height:90dvh;overflow-y:auto;padding:22px;border-radius:14px;box-shadow:0 25px 50px rgba(0,0,0,0.25);display:block;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:14px;">
          <div>
            <span style="font-size:11px;font-weight:700;color:#B45309;text-transform:uppercase;letter-spacing:0.05em;">SAH Gestion Scolaire · Suivi d'abonnement</span>
            <h2 style="font-size:18.5px;color:var(--navy);font-weight:800;margin-top:2px;">⏳ Abonnement en attente de validation</h2>
          </div>
          <button type="button" onclick="fermerModalPaiementExpress()" style="background:none;border:none;font-size:24px;color:var(--muted);cursor:pointer;line-height:1;">&times;</button>
        </div>

        <div style="background:#FFFBEB;border:1.5px solid #F59E0B;border-radius:12px;padding:15px;color:#92400E;font-size:13px;line-height:1.55;margin-bottom:14px;">
          <div style="font-weight:800;font-size:14px;margin-bottom:6px;">Votre abonnement a déjà été choisi et envoyé au créateur</div>
          <div>
            Vous n'avez pas besoin de vous réabonner ni d'envoyer un nouveau paiement. Votre demande est en cours de vérification par le créateur : toutes vos fonctionnalités (classes, personnel, élèves, notes et PDF) seront débloquées dès sa validation.
          </div>
          <div style="margin-top:10px;background:#FFFFFF;border:1px solid #FDE68A;border-radius:8px;padding:10px 12px;font-size:12.5px;color:#1E293B;">
            <div><b>Formule demandée :</b> ${_escAbo(planAtt)}${montantAtt ? ` (${_escAbo(montantAtt)})` : ""}</div>
            ${refAtt ? `<div style="margin-top:3px;"><b>Référence soumise :</b> <code>${_escAbo(refAtt)}</code></div>` : ""}
            ${dateAtt ? `<div style="margin-top:3px;"><b>Date d'envoi :</b> ${_escAbo(dateAtt)}</div>` : ""}
            <div style="margin-top:3px;"><b>Statut :</b> <span style="color:#B45309;font-weight:800;">⏳ En attente de validation par le créateur</span></div>
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <a href="https://wa.me/22897293961?text=${waTextAtt}" target="_blank" rel="noopener noreferrer" class="btn btn-sm" style="background:#059669;color:#fff;text-decoration:none;font-size:12px;padding:8px 12px;border-radius:8px;">📲 Prévenir sur WhatsApp</a>
          <button type="button" class="btn btn-or btn-sm" onclick="fermerModalPaiementExpress()">Compris, patienter</button>
        </div>
      </div>
    `;
    modalEl.style.display = "flex";
    modalEl.scrollTop = 0;
    return;
  }

  modalEl.innerHTML = `
    <div class="modal" style="max-width:620px;width:100%;max-height:90vh;max-height:90dvh;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;display:block;padding:20px;border-radius:14px;box-shadow:0 25px 50px rgba(0,0,0,0.25);">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:12px;">
        <div>
          <span style="font-size:11px;font-weight:700;color:var(--gold-dark);text-transform:uppercase;letter-spacing:0.05em;">Abonnement 9 mois · SAH Gestion Scolaire</span>
          <h2 style="font-size:18.5px;color:var(--navy);font-weight:800;margin-top:2px;">${_escAbo(titreMotif)}</h2>
        </div>
        <button type="button" onclick="fermerModalPaiementExpress()" style="background:none;border:none;font-size:24px;color:var(--muted);cursor:pointer;line-height:1;">&times;</button>
      </div>

      ${estExpireModal ? `
        <div style="background:#FEF2F2;border:1.5px solid #EF4444;border-radius:10px;padding:10px 12px;font-size:12px;color:#991B1B;margin-bottom:12px;line-height:1.5;">
          ⛔ <b>Abonnement expiré${decompteActuel?.dateFinFr ? " le " + _escAbo(decompteActuel.dateFinFr) : ""} :</b> Les fonctionnalités de votre établissement sont bloquées. Veuillez effectuer un nouvel abonnement pour retrouver l'accès.
        </div>
      ` : ""}

      ${estSuspenduModal ? `
        <div style="background:#FFFBEB;border:1.5px solid #F59E0B;border-radius:10px;padding:10px 12px;font-size:12px;color:#92400E;margin-bottom:12px;line-height:1.5;">
          ⏸️ <b>École mise en pause :</b> L'accès est suspendu par l'administrateur. Contactez le support si besoin.
        </div>
      ` : ""}

      ${attenteInfo && attenteInfo.statut === "en_attente" ? `
        <div style="background:#FFFBEB;border:1.5px solid #F59E0B;border-radius:10px;padding:10px 12px;font-size:12px;color:#92400E;margin-bottom:12px;line-height:1.5;">
          ⏳ <b>Demande en attente de vérification :</b> Formule <b>${_escAbo(attenteInfo.nom_plan_demande || "")}</b> · Réf. <code>${_escAbo(attenteInfo.reference_transaction || "")}</code>. Votre abonnement (9 mois) sera activé dès confirmation par l'administrateur.
        </div>
      ` : ""}

      ${refuseInfo && !attenteInfo && aboActuel.statut === "refuse" ? `
        <div style="background:#FEF2F2;border:1.5px solid #EF4444;border-radius:10px;padding:10px 12px;font-size:12px;color:#991B1B;margin-bottom:12px;line-height:1.5;">
          ❌ <b>Dernier paiement non confirmé :</b> ${_escAbo(refuseInfo.motif || "Référence non retrouvée.")} Veuillez effectuer le transfert puis saisir la bonne référence.
        </div>
      ` : ""}

      ${(() => {
        if (!planEnCoursLabel) return "";
        const estEvolutionPossible = (!estSolo && !estDejaVipActif && formulesAffichees.length > 0);
        if (estEvolutionPossible) {
          return `<div style="background:#FFFBEB;border:1.5px solid #F59E0B;border-radius:10px;padding:10px 12px;font-size:12px;color:#92400E;margin-bottom:12px;line-height:1.5;">
            <div style="font-weight:800;margin-bottom:3px;">⚠️ Un abonnement est déjà en cours</div>
            <div>${planEnCoursLabel}</div>
            <div style="margin-top:4px;font-weight:600;color:#78350F;">Passer à une formule inférieure est impossible. ${estSuperAdminModal ? "En choisissant une formule supérieure (ex. <b>VIP — Tout inclus</b>), les avantages supérieurs sont activés sans perdre les données." : "En demandant une formule supérieure (ex. <b>VIP — Tout inclus</b>), votre demande est transmise au créateur (administrateur SAH) pour validation : dès sa validation, tous les avantages supérieurs seront activés en conservant toutes vos données."}</div>
          </div>`;
        }
        return `<div style="background:#EFF6FF;border:1px solid #BFDBFE;border-radius:8px;padding:8px 12px;font-size:12px;color:#1E3A8A;margin-bottom:10px;">ℹ️ ${planEnCoursLabel}</div>`;
      })()}

      <p style="font-size:13px;color:var(--muted);margin-bottom:14px;line-height:1.5;">
        ${_escAbo(descMotif)}
      </p>

      ${formulesAffichees.length === 0 ? `
        <div style="background:#FFFBEB;border:1px solid #FCD34D;border-radius:10px;padding:14px;font-size:13px;color:#78350F;margin-bottom:14px;">
          Aucune formule disponible pour ce besoin. Contactez notre support (+228 97 29 39 61 / +228 91 99 00 26) si vous avez besoin d'assistance.
        </div>
        <div style="display:flex;justify-content:flex-end;">
          <button type="button" class="btn btn-fantome btn-sm" onclick="fermerModalPaiementExpress()">Fermer</button>
        </div>
      ` : `
      <!-- FORMULE(S) DISPONIBLE(S) -->
      <label style="font-size:12.5px;font-weight:700;color:var(--navy);margin-bottom:8px;display:block;">${labelSectionFormule}</label>
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(160px, 1fr));gap:8px;margin-bottom:16px;" id="grillePassModal">
        ${formulesAffichees.map(pass => {
          const prixAffiche = `${pass.montant.toLocaleString('fr-FR')} F CFA / 9 mois`;
          return `
            <div class="carte-moyen-paiement ${pass.id === PASS_EXPRESS_CHOISI ? 'actif' : ''}" id="pass_btn_${pass.id}" onclick="selectionnerPassExpress('${pass.id}')" style="padding:12px;text-align:left;">
              <div style="font-size:10.5px;font-weight:700;color:var(--gold-dark);">${_escAbo(pass.badge)}</div>
              <div style="font-size:13.5px;font-weight:800;color:var(--navy);margin:2px 0;">${_escAbo(pass.nom)}</div>
              <div style="font-size:15px;font-weight:800;color:var(--gold-dark);" id="prix_pass_${pass.id}">${prixAffiche}</div>
              ${formulesAffichees.length === 1 ? `<div style="font-size:11.5px;color:var(--muted);margin-top:4px;">${_escAbo(pass.description)}</div>` : ""}
            </div>
          `;
        }).join('')}
      </div>

      <!-- SÉLECTION DES CYCLES POUR VIP MULTI-CYCLES -->
      ${(() => {
        const typesList = (typeof TYPES_ETABLISSEMENT !== "undefined" && Array.isArray(TYPES_ETABLISSEMENT))
          ? TYPES_ETABLISSEMENT
          : [
              { id: "primaire", icone: "🎒", label: "École primaire" },
              { id: "college", icone: "📘", label: "Collège" },
              { id: "lycee_general", icone: "🎓", label: "Lycée général" },
              { id: "lycee_technique", icone: "⚙️", label: "Lycée technique" },
              { id: "professionnel", icone: "🛠️", label: "Établissement professionnel" },
              { id: "centre_formation", icone: "🧰", label: "Centre de formation" }
            ];
        const cyclesActuels = typeof getCyclesAutorisesEcole === "function" ? getCyclesAutorisesEcole(ecoleContext) : ["primaire"];
        return `
      <div id="zoneCyclesVipModal" style="display:${PASS_EXPRESS_CHOISI === 'vip' ? 'block' : 'none'};background:#FFFBEB;border:1.5px solid #F59E0B;border-radius:10px;padding:12px;margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <strong style="font-size:12.5px;color:#92400E;">👑 Cycles de l'établissement (VIP) *</strong>
          <span id="compteurCyclesVipModal" style="font-size:11px;font-weight:800;background:#FDE68A;color:#78350F;padding:2px 8px;border-radius:999px;">${cyclesActuels.length} cycle(s)</span>
        </div>
        <div style="background:#FEF3C7;border:1px solid #FCD34D;border-radius:7px;padding:7px 9px;font-size:11.5px;color:#78350F;margin-bottom:8px;line-height:1.45;">
          <b>Avantages VIP${estSuperAdminModal ? "" : " (activés après validation par le créateur SAH)"} :</b> classes illimitées · tous cycles &amp; formations (Primaire, Collège, Lycées, Pro, Centre de formation) · tous bulletins, relevés, attestations, certificats &amp; PV PDF inclus · conservation intégrale de vos données existantes.
        </div>
        <div style="font-size:11.5px;color:#78350F;margin-bottom:8px;">Cochez les cycles que couvre votre établissement pour séparer correctement vos classes, matières et rapports par cycle :</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(175px, 1fr));gap:6px;">
          ${typesList.map(t => `
            <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#0A192F;font-weight:600;background:#fff;border:1px solid #FDE68A;border-radius:7px;padding:6px 8px;margin:0;cursor:pointer;">
              <input type="checkbox" name="cyclesVipModal" value="${_escAbo(t.id)}" ${cyclesActuels.includes(t.id) ? "checked" : ""} onchange="majCompteurCyclesVipModal()" style="width:auto;margin:0;">
              <span>${_escAbo(t.icone)} ${_escAbo(t.label)}</span>
            </label>
          `).join("")}
        </div>
      </div>`;
      })()}

      <!-- CHOIX DU MOYEN DE PAIEMENT -->
      <label style="font-size:12.5px;font-weight:700;color:var(--navy);margin-bottom:8px;display:block;">2. Moyen de règlement sécurisé :</label>
      <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:8px;margin-bottom:14px;">
        <div class="carte-moyen-paiement ${MOYEN_EXPRESS_CHOISI === 'moov_money' ? 'actif' : ''}" id="moyen_btn_moov" onclick="selectionnerMoyenExpress('moov_money')" style="padding:6px;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:64px;">
          ${getLogoSvgMoyenPaiement('moov_money', 28)}
          <span style="font-size:11px;font-weight:700;color:var(--navy);margin-top:4px;">Moov Money</span>
        </div>
        <div class="carte-moyen-paiement ${MOYEN_EXPRESS_CHOISI === 'mixx_money' ? 'actif' : ''}" id="moyen_btn_mixx" onclick="selectionnerMoyenExpress('mixx_money')" style="padding:6px;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:64px;">
          ${getLogoSvgMoyenPaiement('mixx_money', 28)}
          <span style="font-size:11px;font-weight:700;color:var(--navy);margin-top:4px;">Mixx Money</span>
        </div>
        <div class="carte-moyen-paiement ${MOYEN_EXPRESS_CHOISI === 'paypal' ? 'actif' : ''}" id="moyen_btn_paypal" onclick="selectionnerMoyenExpress('paypal')" style="padding:6px;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:64px;">
          ${getLogoSvgMoyenPaiement('paypal', 28)}
          <span style="font-size:11px;font-weight:700;color:var(--navy);margin-top:4px;">PayPal / CB</span>
        </div>
      </div>

      <!-- ZONE INSTRUCTIONS PAIEMENT EN DIRECT -->
      <div id="zoneInstructionsExpress" style="background:#F8FAFC;border:1px solid var(--border);border-radius:8px;padding:12px;margin-bottom:14px;">
      </div>

      <!-- FORMULAIRE VALIDATION -->
      <div class="ligne-double" style="margin-bottom:14px;">
        <div>
          <label id="labelExpressTelPayeur" style="font-size:12px;">Votre Téléphone payeur *</label>
          <input id="expressTelPayeur" placeholder="Ex: 97293961" style="font-size:13px;padding:7px 10px;">
        </div>
        <div>
          <label id="labelExpressRefPayeur" style="font-size:12px;">Réf. / ID SMS reçu *</label>
          <input id="expressRefPayeur" placeholder="Ex: TXN-54012" style="font-size:13px;padding:7px 10px;">
        </div>
      </div>

      <div id="zoneConfirmUpgradeExpress" style="display:none;background:#FFFBEB;border:2px solid #D97706;border-radius:10px;padding:12px 14px;margin-bottom:12px;font-size:12.5px;color:#78350F;line-height:1.5;"></div>

      <div id="msgExpress" class="msg"></div>

      <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:10px;flex-wrap:wrap;">
        <button type="button" class="btn btn-fantome btn-sm" onclick="fermerModalPaiementExpress()">Annuler</button>
        <button type="button" class="btn btn-or btn-grand" id="btnValiderExpress" onclick="validerPaiementExpress()" style="font-size:13.5px;padding:10px 18px;">
          ${estSuperAdminModal ? "⚡ Activer maintenant" : "📤 Envoyer pour vérification"}
        </button>
      </div>
      `}
    </div>
  `;

  modalEl.style.display = "flex";
  modalEl.scrollTop = 0;
  const carteModal = modalEl.querySelector(".modal");
  if (carteModal) carteModal.scrollTop = 0;
  if (formulesAffichees.length > 0) {
    rendreInstructionsExpress();
  }
}

function majCompteurCyclesVipModal() {
  const checked = document.querySelectorAll('input[name="cyclesVipModal"]:checked');
  const badge = document.getElementById("compteurCyclesVipModal");
  if (badge) badge.textContent = `${checked.length} cycle(s)`;
}

function fermerModalPaiementExpress() {
  const modalEl = document.getElementById("modalPaiementExpress");
  if (modalEl) modalEl.style.display = "none";
}

function selectionnerPassExpress(passId) {
  PASS_EXPRESS_CHOISI = passId;
  CONFIRMATION_UPGRADE_EXPRESS_OK = false;
  const zoneConf = document.getElementById("zoneConfirmUpgradeExpress");
  if (zoneConf) zoneConf.style.display = "none";
  PASS_TELECHARGEMENT_RAPIDE.forEach(p => {
    const el = document.getElementById(`pass_btn_${p.id}`);
    if (el) el.classList.toggle("actif", p.id === passId);
  });
  const zoneVip = document.getElementById("zoneCyclesVipModal");
  if (zoneVip) zoneVip.style.display = passId === "vip" ? "block" : "none";
  rendreInstructionsExpress();
}

function confirmerEvolutionExpress() {
  CONFIRMATION_UPGRADE_EXPRESS_OK = true;
  const zoneConf = document.getElementById("zoneConfirmUpgradeExpress");
  if (zoneConf) zoneConf.style.display = "none";
  validerPaiementExpress(true);
}

function annulerConfirmationEvolutionExpress() {
  CONFIRMATION_UPGRADE_EXPRESS_OK = false;
  const zoneConf = document.getElementById("zoneConfirmUpgradeExpress");
  if (zoneConf) zoneConf.style.display = "none";
}

function selectionnerMoyenExpress(moyenId) {
  MOYEN_EXPRESS_CHOISI = moyenId;
  const mapIds = {
    moov_money: "moyen_btn_moov",
    mixx_money: "moyen_btn_mixx",
    paypal: "moyen_btn_paypal"
  };
  Object.entries(mapIds).forEach(([idMoyen, idEl]) => {
    const el = document.getElementById(idEl);
    if (el) el.classList.toggle("actif", idMoyen === moyenId);
  });
  rendreInstructionsExpress();
}

function rendreInstructionsExpress() {
  const zone = document.getElementById("zoneInstructionsExpress");
  if (!zone) return;

  const pass = PASS_TELECHARGEMENT_RAPIDE.find(p => p.id === PASS_EXPRESS_CHOISI) || PASS_TELECHARGEMENT_RAPIDE[0];
  const montant = pass.montant;
  const lblTel = document.getElementById("labelExpressTelPayeur");
  const inpTel = document.getElementById("expressTelPayeur");
  const lblRef = document.getElementById("labelExpressRefPayeur");
  const inpRef = document.getElementById("expressRefPayeur");

  if (MOYEN_EXPRESS_CHOISI === "moov_money" || MOYEN_EXPRESS_CHOISI === "mixx_money") {
    const u = genererCodeDirectUssd(MOYEN_EXPRESS_CHOISI, montant);
    const estMoov = MOYEN_EXPRESS_CHOISI === "moov_money";
    const nomReseau = estMoov ? "Moov Money (Flooz)" : "Mixx Money (Yas)";
    const icone = estMoov ? "📲" : "⚡";
    if (lblTel) lblTel.textContent = estMoov ? "Votre numéro Moov payeur *" : "Votre numéro Mixx Money *";
    if (inpTel) inpTel.placeholder = estMoov ? "Ex: 97293961" : "Ex: 91990026";
    if (lblRef) lblRef.textContent = "Réf. / ID transaction SMS reçu *";
    if (inpRef) inpRef.placeholder = estMoov ? "Ex: MOOV-54012" : "Ex: TXN-54012";

    zone.innerHTML = `
      <div style="font-size:13px;color:var(--navy);font-weight:800;margin-bottom:6px;">
        ${icone} ${nomReseau} : Régler <b>${montant.toLocaleString('fr-FR')} F CFA</b>
      </div>

      <div style="background:#ECFDF5;border:1px solid #6EE7B7;border-radius:8px;padding:10px;margin-bottom:10px;">
        <div style="font-size:11.5px;font-weight:800;color:#065F46;margin-bottom:4px;">
          1. Méthode simple (Code direct · Confirmez juste par mot de passe) :
        </div>
        <div class="code-ussd-bloc" style="margin:6px 0;padding:8px 10px;font-size:13px;gap:8px;">
          <span style="font-family:monospace;font-weight:800;letter-spacing:0.3px;">${u.code}</span>
          <button type="button" class="btn-copier-ussd" style="flex-shrink:0;" onclick="navigator.clipboard.writeText('${u.code}'); this.innerText='Copié !';">Copier code</button>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-top:6px;">
          <a href="${u.telHref}" style="display:inline-flex;align-items:center;gap:6px;background:#059669;color:#fff;font-size:12px;font-weight:800;padding:7px 12px;border-radius:7px;text-decoration:none;">
            📞 Composer directement
          </a>
          <span style="font-size:11px;color:#047857;">N° bénéficiaire : <b>${u.numeroOfficiel}</b></span>
        </div>
      </div>

      <details style="font-size:11.5px;color:var(--muted);background:#fff;border:1px solid var(--border);border-radius:8px;padding:8px 10px;">
        <summary style="cursor:pointer;font-weight:700;color:var(--navy);">2. Ou payer via le code PI-SPI (si vous utilisez l'app PI-SPI)</summary>
        <div class="code-ussd-bloc" style="margin:6px 0 4px;padding:7px 9px;font-size:11px;gap:8px;">
          <span style="word-break:break-all;font-family:monospace;">${u.codePiSpi}</span>
          <button type="button" class="btn-copier-ussd" style="flex-shrink:0;" onclick="navigator.clipboard.writeText('${u.codePiSpi}'); this.innerText='Copié !';">Copier PI-SPI</button>
        </div>
      </details>
    `;
  } else {
    if (lblTel) lblTel.textContent = "Votre e-mail PayPal *";
    if (inpTel) inpTel.placeholder = "Ex: nom@gmail.com";
    if (lblRef) lblRef.textContent = "ID Transaction PayPal *";
    if (inpRef) inpRef.placeholder = "Ex: 8JH942189...";
    zone.innerHTML = `
      <div style="font-size:12.5px;color:var(--navy);font-weight:700;margin-bottom:4px;">
        🅿️ Compte PayPal : <b>honoresossou71@gmail.com</b>
      </div>
      <div style="font-size:12px;color:var(--muted);margin-bottom:6px;">
        Montant à régler : <b>${montant.toLocaleString('fr-FR')} F CFA</b>
      </div>
      <a href="https://www.paypal.com" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-fantome" style="font-size:11.5px;padding:4px 8px;display:inline-block;">Ouvrir PayPal ↗</a>
    `;
  }
}

async function validerPaiementExpress(estDejaConfirme = false) {
  const tel = document.getElementById("expressTelPayeur")?.value.trim();
  const ref = document.getElementById("expressRefPayeur")?.value.trim();
  const msg = document.getElementById("msgExpress");
  const btn = document.getElementById("btnValiderExpress");

  if (!tel || !ref) {
    if (msg) {
      msg.className = "msg msg-error";
      msg.style.display = "block";
      msg.innerText = "Veuillez saisir votre numéro/e-mail payeur et la référence ou l'ID de transaction reçu par SMS.";
    }
    return;
  }

  let cyclesVipChoisis = null;
  if (PASS_EXPRESS_CHOISI === "vip") {
    cyclesVipChoisis = Array.from(document.querySelectorAll('input[name="cyclesVipModal"]:checked')).map(el => el.value);
    if (cyclesVipChoisis.length === 0) {
      if (msg) {
        msg.className = "msg msg-error";
        msg.style.display = "block";
        msg.innerText = "Veuillez cocher au moins un cycle couvert par votre établissement avant d'activer ou demander l'abonnement VIP.";
      }
      return;
    }
  }

  const evalTrans = estTransitionInferieureAbonnement(ECOLE_EXPRESS_OBJ || { id: ECOLE_EXPRESS_ID }, PASS_EXPRESS_CHOISI);
  if (evalTrans.estInferieur) {
    if (msg) {
      msg.className = "msg msg-error";
      msg.style.display = "block";
      msg.innerText = `⛔ Impossible de passer à une formule inférieure : votre abonnement « ${evalTrans.nomPlanActuel} » est déjà en cours.`;
    }
    return;
  }

  if (evalTrans.estEvolution && !estDejaConfirme && !CONFIRMATION_UPGRADE_EXPRESS_OK) {
    const _escC = (v) => typeof escapeHtml === "function" ? escapeHtml(v) : String(v ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
    const zoneConf = document.getElementById("zoneConfirmUpgradeExpress");
    const estVersVip = evalTrans.planCible === "vip";
    const estSaConf = getProfilActuelPourAbo()?.role === "super_admin";
    if (zoneConf) {
      zoneConf.innerHTML = `
        <div style="font-weight:800;font-size:13.5px;color:#92400E;margin-bottom:6px;">⚠️ Un abonnement est déjà en cours</div>
        <div>Abonnement actuel : <b>${_escC(evalTrans.nomPlanActuel)}</b>${evalTrans.dateFinFr ? ` (valable jusqu'au <b>${_escC(evalTrans.dateFinFr)}</b>)` : ""}</div>
        <div style="margin-top:4px;">Nouvelle formule supérieure : <b>${_escC(evalTrans.nomPlanCible)}</b>${estVersVip && cyclesVipChoisis ? ` (${cyclesVipChoisis.length} cycle(s) sélectionné(s))` : ""}</div>
        ${estVersVip ? `<div style="margin-top:6px;background:#FEF3C7;border-radius:6px;padding:6px 8px;font-size:11.5px;color:#78350F;">👑 ${estSaConf ? "En validant ce passage en <b>VIP</b>" : "Une fois votre demande <b>VIP</b> validée par le créateur (administrateur SAH)"}, vous bénéficiez de <b>tous les avantages VIP</b> : classes illimitées, tous cycles &amp; formations, tous bulletins/attestations/PV PDF inclus, en conservant toutes vos données existantes.</div>` : ""}
        <div style="margin-top:8px;font-weight:700;color:#0A192F;">${estSaConf ? "Souhaitez-vous vraiment activer cette formule supérieure ?" : "Souhaitez-vous envoyer cette demande de passage à la formule supérieure pour validation par le créateur ?"} (Le retour à une formule inférieure est impossible.)</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
          <button type="button" class="btn btn-or btn-sm" onclick="confirmerEvolutionExpress()" style="font-weight:800;">${estSaConf ? "✅ Oui, activer la formule supérieure" : "✅ Oui, envoyer pour validation"}</button>
          <button type="button" class="btn btn-fantome btn-sm" onclick="annulerConfirmationEvolutionExpress()">Annuler</button>
        </div>
      `;
      zoneConf.style.display = "block";
      zoneConf.scrollIntoView({ behavior: "smooth", block: "nearest" });
      if (msg) msg.style.display = "none";
      return;
    }
  }

  if (btn) btn.disabled = true;
  if (msg) {
    msg.className = "msg msg-info";
    msg.style.display = "block";
    msg.innerText = "Envoi de votre preuve de paiement en cours...";
  }

  try {
    const res = await rechargerQuotaFlash({
      ecoleId: ECOLE_EXPRESS_ID,
      passId: PASS_EXPRESS_CHOISI,
      moyenPaiement: MOYEN_EXPRESS_CHOISI,
      telephonePayeur: tel,
      referenceTransaction: ref,
      cyclesAutorises: cyclesVipChoisis
    });

    if (res && res.enAttenteValidation) {
      const _escSafe = (v) => typeof escapeHtml === "function" ? escapeHtml(v) : String(v ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
      const waText = encodeURIComponent(`Bonjour, je viens de soumettre le paiement SAH Gestion Scolaire (${res.pass?.nom || ""}) — Réf: ${ref} — Payeur: ${tel}. Merci de valider mon compte.`);
      if (msg) {
        msg.className = "msg msg-warning";
        msg.style.display = "block";
        msg.innerHTML = `
          <div><b>⏳ Paiement envoyé et en attente de vérification !</b></div>
          <div style="font-size:12px;margin-top:4px;line-height:1.45;">
            Votre référence (<b>${_escSafe(ref)}</b>) a été transmise à l'administrateur par e-mail (<b>honoreagbodo@gmail.com</b>). Votre abonnement sera activé dès confirmation.
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
            <a href="https://wa.me/22897293961?text=${waText}" target="_blank" rel="noopener noreferrer" class="btn btn-sm" style="background:#059669;color:#fff;text-decoration:none;font-size:11.5px;padding:6px 10px;border-radius:6px;">📲 Prévenir sur WhatsApp</a>
            <button type="button" class="btn btn-sm btn-fantome" onclick="fermerModalPaiementExpress(); if (typeof CALLBACK_SUCCES_PAIEMENT_EXPRESS === 'function') CALLBACK_SUCCES_PAIEMENT_EXPRESS();" style="font-size:11.5px;padding:6px 10px;">Fermer</button>
          </div>
        `;
      }
      if (btn) btn.style.display = "none";
      return;
    }

    if (msg) {
      msg.className = "msg msg-success";
      msg.innerText = "✅ Abonnement activé avec succès ! Vos activités sont débloquées.";
    }

    setTimeout(() => {
      fermerModalPaiementExpress();
      if (typeof CALLBACK_SUCCES_PAIEMENT_EXPRESS === "function") {
        CALLBACK_SUCCES_PAIEMENT_EXPRESS();
      }
    }, 1000);

  } catch (err) {
    console.error("Erreur activation abonnement:", err);
    if (msg) {
      msg.className = "msg msg-error";
      msg.innerText = "Erreur lors de l'envoi : " + (err.message || err);
    }
    if (btn) btn.disabled = false;
  }
}

if (typeof window !== "undefined") {
  window.formaterMontantFcfa = formaterMontantFcfa;
  window.getAbonnementEcole = getAbonnementEcole;
  window.estCompteEnseignantSolo = estCompteEnseignantSolo;
  window.estCompteDirecteurOuEcole = estCompteDirecteurOuEcole;
  window.getFormulesEvolutionAutorisees = getFormulesEvolutionAutorisees;
  window.peutPasserVersFormule = peutPasserVersFormule;
  window.estTransitionInferieureAbonnement = estTransitionInferieureAbonnement;
  window.verifierQuotaPersonnel = verifierQuotaPersonnel;
  window.verifierDroitActivite = verifierDroitActivite;
  window.verifierDroitTelechargement = verifierDroitTelechargement;
  window.verifierQuotaEleves = verifierQuotaEleves;
  window.verifierQuotaClasses = verifierQuotaClasses;
  window.verifierAccesModule = verifierAccesModule;
  window.consommerQuotaTelechargement = consommerQuotaTelechargement;
  window.rechargerQuotaFlash = rechargerQuotaFlash;
  window.sauvegarderAbonnementEcole = sauvegarderAbonnementEcole;
  window.enregistrerPaiementAbonnement = enregistrerPaiementAbonnement;
  window.listerPaiementsEcole = listerPaiementsEcole;
  window.listerPaiementsSuperAdmin = listerPaiementsSuperAdmin;
  window.validerPaiementSuperAdmin = validerPaiementSuperAdmin;
  window.refuserPaiementSuperAdmin = refuserPaiementSuperAdmin;
  window.notifierSuperAdminPaiementEmail = notifierSuperAdminPaiementEmail;
  window.genererCodeDirectUssd = genererCodeDirectUssd;
  window.ouvrirModalPaiementExpress = ouvrirModalPaiementExpress;
  window.fermerModalPaiementExpress = fermerModalPaiementExpress;
  window.selectionnerPassExpress = selectionnerPassExpress;
  window.confirmerEvolutionExpress = confirmerEvolutionExpress;
  window.annulerConfirmationEvolutionExpress = annulerConfirmationEvolutionExpress;
  window.majCompteurCyclesVipModal = majCompteurCyclesVipModal;
  window.PLAN_PAR_CYCLE = PLAN_PAR_CYCLE;
  window.selectionnerMoyenExpress = selectionnerMoyenExpress;
  window.validerPaiementExpress = validerPaiementExpress;
  window.resoudreFormuleParId = resoudreFormuleParId;
  window.calculerTarifAbonnement = calculerTarifAbonnement;
  window.encoderDeviseAbonnement = encoderDeviseAbonnement;
  window.FORMULES_PREDEFINIES = FORMULES_PREDEFINIES;
  window.PASS_TELECHARGEMENT_RAPIDE = PASS_TELECHARGEMENT_RAPIDE;
  window.EVOLUTIONS_PLANS_SUIVANTS = EVOLUTIONS_PLANS_SUIVANTS;
  window.MOYENS_PAIEMENT_TOGO = MOYENS_PAIEMENT_TOGO;
  window.getLogoSvgMoyenPaiement = getLogoSvgMoyenPaiement;
  window.LIMITE_ELEVES_GRATUIT = LIMITE_ELEVES_GRATUIT;
  window.QUOTA_ESSAI_DOCS = QUOTA_ESSAI_DOCS;
  window.DUREE_ABONNEMENT_MOIS = DUREE_ABONNEMENT_MOIS;
  window.calculerDateFin9Mois = calculerDateFin9Mois;
  window.calculerDecompteAbonnement = calculerDecompteAbonnement;
  window.pauserEcoleSuperAdmin = pauserEcoleSuperAdmin;
  window.reprendreEcoleSuperAdmin = reprendreEcoleSuperAdmin;
  window.formaterBadgeAbonnementSidebar = formaterBadgeAbonnementSidebar;
  window.rafraichirBadgeAbonnementSidebar = rafraichirBadgeAbonnementSidebar;
}

async function pauserEcoleSuperAdmin(ecoleId) {
  const profil = getProfilActuelPourAbo();
  if (profil?.role !== "super_admin") throw new Error("Action réservée au Super Administrateur.");
  if (!ecoleId) throw new Error("Identifiant d'établissement manquant.");
  const { data: ecole, error: errGet } = await supabaseClient.from("ecoles").select("*").eq("id", ecoleId).single();
  if (errGet || !ecole) throw (errGet || new Error("Établissement introuvable."));
  const abo = getAbonnementEcole(ecole);
  const nouvelleDevise = encoderDeviseAbonnement(ecole.devise, {
    ...abo,
    statut: "suspendu"
  });
  const estServeurActif = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  const { error: errPause } = await supabaseClient.from("ecoles").update({
    devise: nouvelleDevise,
    statut_abonnement: "suspendu"
  }).eq("id", ecoleId);
  if (errPause) {
    const { error: errPauseDev } = await supabaseClient.from("ecoles").update({ devise: nouvelleDevise }).eq("id", ecoleId);
    if (errPauseDev && estServeurActif) throw errPauseDev;
  }
  const ecMaj = { ...ecole, devise: nouvelleDevise, statut_abonnement: "suspendu" };
  try {
    localStorage.setItem("SAH_ECOLE_" + ecoleId, JSON.stringify(ecMaj));
    localStorage.setItem("SAH_ABONNEMENT_" + ecoleId, JSON.stringify({ ...abo, statut: "suspendu" }));
    if (typeof window !== "undefined") {
      [window.SAH_ECOLES_CACHE, window.ECOLES_ADMIN, window.ECOLES_RESEAU_DASHBOARD].forEach(arr => {
        if (Array.isArray(arr)) {
          const i = arr.findIndex(e => e && e.id === ecoleId);
          if (i !== -1) arr[i] = { ...arr[i], ...ecMaj };
        }
      });
    }
  } catch (_) {}
  return true;
}

async function reprendreEcoleSuperAdmin(ecoleId) {
  const profil = getProfilActuelPourAbo();
  if (profil?.role !== "super_admin") throw new Error("Action réservée au Super Administrateur.");
  if (!ecoleId) throw new Error("Identifiant d'établissement manquant.");
  const { data: ecole, error: errGet } = await supabaseClient.from("ecoles").select("*").eq("id", ecoleId).single();
  if (errGet || !ecole) throw (errGet || new Error("Établissement introuvable."));
  const abo = getAbonnementEcole(ecole);
  const planRestore = (abo.plan === "gratuit" && abo.plan_precedent) ? abo.plan_precedent : abo.plan;
  const nouvelleDevise = encoderDeviseAbonnement(ecole.devise, {
    ...abo,
    plan: planRestore,
    statut: "actif"
  });
  const estServeurActif = typeof supabaseClient?.estConnecteASupabase === "function" && supabaseClient.estConnecteASupabase();
  const { error: errRep } = await supabaseClient.from("ecoles").update({
    devise: nouvelleDevise,
    statut_abonnement: "actif",
    plan_actuel: planRestore
  }).eq("id", ecoleId);
  if (errRep) {
    const { error: errRepDev } = await supabaseClient.from("ecoles").update({ devise: nouvelleDevise }).eq("id", ecoleId);
    if (errRepDev && estServeurActif) throw errRepDev;
  }
  const ecMaj = { ...ecole, devise: nouvelleDevise, statut_abonnement: "actif", plan_actuel: planRestore };
  try {
    localStorage.setItem("SAH_ECOLE_" + ecoleId, JSON.stringify(ecMaj));
    localStorage.setItem("SAH_ABONNEMENT_" + ecoleId, JSON.stringify({ ...abo, plan: planRestore, statut: "actif" }));
    if (typeof window !== "undefined") {
      [window.SAH_ECOLES_CACHE, window.ECOLES_ADMIN, window.ECOLES_RESEAU_DASHBOARD].forEach(arr => {
        if (Array.isArray(arr)) {
          const i = arr.findIndex(e => e && e.id === ecoleId);
          if (i !== -1) arr[i] = { ...arr[i], ...ecMaj };
        }
      });
    }
  } catch (_) {}
  return true;
}

function formaterBadgeAbonnementSidebar(abo) {
  if (!abo) return "";
  const _escB = (v) => typeof escapeHtml === "function" ? escapeHtml(v) : String(v ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
  const decompte = calculerDecompteAbonnement(abo);

  if (abo.statut === "suspendu") {
    return `<div style="color:#FBBF24;font-weight:800;">⏸️ École mise en pause</div><div style="font-size:10px;color:#FDE68A;margin-top:2px;">Accès temporairement suspendu</div>`;
  }
  if (abo.paiement_en_attente && abo.paiement_en_attente.statut === "en_attente" && (abo.plan === "gratuit" || abo.statut !== "actif")) {
    return `<div>⏳ Paiement en vérification</div>${abo.statut === "expire" ? `<div style="font-size:10px;color:#FCA5A5;margin-top:2px;">⛔ Abonnement expiré</div>` : ""}`;
  }
  if (abo.statut === "expire") {
    return `<div style="color:#FCA5A5;font-weight:800;">⛔ Abonnement expiré</div><div style="font-size:10px;color:#FECACA;margin-top:2px;">${decompte?.dateFinFr ? "Expiré le " + _escB(decompte.dateFinFr) + " · " : ""}Réabonnez-vous</div>`;
  }
  if (abo.plan === "gratuit" || abo.statut !== "actif") {
    return `🆓 ${_escB(abo.nom_plan || "Inscription Gratuite")} (Exploration)`;
  }

  let titrePlan = `💎 ${_escB(abo.nom_plan)} (${abo.nb_classes_max >= 999 ? "Illimité" : abo.nb_classes_max + " cl."})`;
  if (abo.plan === "basique") {
    titrePlan = `💎 Basique Solo · 2 500 F`;
  } else if (abo.plan === "vip") {
    titrePlan = `👑 ${_escB(abo.nom_plan || "VIP (Classes illimitées)")}`;
  }

  const couleurDecompte = (decompte && decompte.joursTotaux <= 15) ? "#FDE047" : "#A7F3D0";
  const texteDecompte = decompte ? decompte.libelle : "⏳ 9 mois restants";
  const infoBulle = decompte?.dateFinFr ? `Valable 9 mois (jusqu'au ${decompte.dateFinFr})` : "Valable 9 mois";

  return `<div>${titrePlan}</div><div style="font-size:10.5px;color:${couleurDecompte};font-weight:700;margin-top:2px;" title="${_escB(infoBulle)}">${_escB(texteDecompte)}</div>`;
}

function rafraichirBadgeAbonnementSidebar(ecoleSpecifique = null) {
  const badgeEl = document.getElementById("badgeAbonnementSidebar");
  if (!badgeEl) return;

  const profilActif = typeof window !== "undefined" ? window.MON_PROFIL_ACTIF : null;
  let ecole = ecoleSpecifique;
  if (!ecole && typeof window !== "undefined") {
    const rawEcId = localStorage.getItem("SAH_ECOLE_ACTIVE_ID") || localStorage.getItem("vue_superadmin_ecole_id") || profilActif?.ecole_id;
    const ecoleId = (rawEcId && rawEcId !== "toutes" && rawEcId !== "null" && rawEcId !== "undefined") ? rawEcId : null;
    if (profilActif?.role === "super_admin" && !ecoleId) {
      badgeEl.innerHTML = "👑 Créateur · Accès Global";
      return;
    }
    if (ecoleId) {
      try {
        ecole = JSON.parse(localStorage.getItem("SAH_ECOLE_" + ecoleId) || "null");
      } catch (_) {}
    }
    if (!ecole && window.ECOLE_ACTIVE_CONFIG) ecole = window.ECOLE_ACTIVE_CONFIG;
  }

  const abo = getAbonnementEcole(ecole || {});
  if (abo) {
    badgeEl.innerHTML = formaterBadgeAbonnementSidebar(abo);
    const btnAboSolo = document.getElementById("btnActiverAboSoloSidebar");
    if (btnAboSolo) {
      const estSoloNonActif = estCompteEnseignantSolo(ecole || {}, profilActif) && (abo.plan === "gratuit" || abo.statut !== "actif");
      btnAboSolo.style.display = estSoloNonActif ? "block" : "none";
      btnAboSolo.textContent = abo.statut === "expire" ? "🔄 Réabonner (2 500 F)" : "⚡ S'abonner (2 500 F)";
    }
    const btnRenouveler = document.getElementById("btnRenouvelerAboSidebar");
    if (btnRenouveler) {
      const estDirecteurAction = profilActif?.role === "directeur" && (abo.statut === "expire" || abo.plan === "gratuit");
      btnRenouveler.style.display = estDirecteurAction ? "block" : "none";
      btnRenouveler.textContent = abo.statut === "expire" ? "🔄 Refaire un abonnement" : "⚡ Activer un abonnement";
      btnRenouveler.style.background = abo.statut === "expire"
        ? "linear-gradient(135deg,#EF4444,#B91C1C)"
        : "linear-gradient(135deg,#F59E0B,#D97706)";
    }
  }
}

async function mettreAJourPayeurPaiement(paiementId, ecoleId, nouveauNomPayeur) {
  const profil = (typeof MON_PROFIL !== 'undefined' ? MON_PROFIL : null) || (typeof window !== 'undefined' ? window.MON_PROFIL_ACTIF : null);
  if (profil?.role !== "super_admin") {
    throw new Error("Action réservée au Super Administrateur.");
  }
  if (!ecoleId && !paiementId) throw new Error("Identifiant manquant.");
  
  if (paiementId) {
    try {
      await supabaseClient
        .from("paiements_abonnements")
        .update({ telephone_payeur: nouveauNomPayeur })
        .eq("id", paiementId);
    } catch (e) {
      console.warn("Notice maj payeur paiements_abonnements:", e);
    }
  }
  if (ecoleId) {
    try {
      const { data: ec } = await supabaseClient.from("ecoles").select("*").eq("id", ecoleId).single();
      if (ec) {
        const abo = getAbonnementEcole(ec);
        if (abo && abo.paiement_en_attente) {
          abo.paiement_en_attente.demandeur_nom = nouveauNomPayeur;
          const nouvelleDevise = encoderDeviseAbonnement(ec.devise, abo);
          await supabaseClient.from("ecoles").update({ devise: nouvelleDevise }).eq("id", ecoleId);
        }
      }
    } catch (e) {
      console.warn("Notice maj payeur ecole:", e);
    }
  }
  return true;
}
window.mettreAJourPayeurPaiement = mettreAJourPayeurPaiement;

