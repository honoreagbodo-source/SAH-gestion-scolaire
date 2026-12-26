// js/pdfExport.js — Moteur de téléchargement direct en PDF vectoriel haute définition (SAH)

let CHARGEMENT_JSPDF_PROMESSE = null;

function chargerJsPdf() {
  if (window.jspdf && (typeof window.jspdf.jsPDF === "function" || typeof window.jspdf === "function")) {
    return Promise.resolve(window.jspdf);
  }
  if (CHARGEMENT_JSPDF_PROMESSE) return CHARGEMENT_JSPDF_PROMESSE;

  CHARGEMENT_JSPDF_PROMESSE = new Promise((resolve, reject) => {
    function injecterScript(src) {
      return new Promise((res, rej) => {
        const s = document.createElement("script");
        s.src = src;
        s.onload = () => res();
        s.onerror = (e) => rej(e);
        document.head.appendChild(s);
      });
    }

    // Tente de charger les fichiers locaux puis fallback CDN
    injecterScript("js/jspdf.umd.min.js")
      .catch(() => injecterScript("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"))
      .then(() => {
        return injecterScript("js/jspdf.plugin.autotable.min.js")
          .catch(() => injecterScript("https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js"));
      })
      .then(() => {
        if (window.jspdf) resolve(window.jspdf);
        else reject(new Error("Bibliothèque jsPDF introuvable après chargement"));
      })
      .catch((err) => reject(err));
  });

  return CHARGEMENT_JSPDF_PROMESSE;
}

function creerInstanceJsPdf(options) {
  const ctor = window.jspdf?.jsPDF || window.jspdf?.default || window.jsPDF || (typeof window.jspdf === "function" ? window.jspdf : null);
  if (!ctor) throw new Error("Moteur PDF non initialisé (jsPDF introuvable)");
  return new ctor(options);
}

function appliquerAutoTable(doc, options) {
  if (typeof doc.autoTable === "function") {
    return doc.autoTable(options);
  }
  const plugin = window.jspdf?.autoTable || window.autoTable;
  if (typeof plugin === "function") {
    return plugin(doc, options);
  }
  throw new Error("Le module tableau autoTable n'est pas disponible");
}

let _SAH_LAST_PDF_DL = { nom: "", ts: 0 };

function sauvegarderDocumentPdf(doc, nomFichier) {
  if (!doc) return { success: false };
  const maintenant = Date.now();
  const cleNom = String(nomFichier || "document.pdf");
  if (_SAH_LAST_PDF_DL.nom === cleNom && (maintenant - _SAH_LAST_PDF_DL.ts) < 1500) {
    return { success: true, deduplique: true, nomFichier: cleNom };
  }
  _SAH_LAST_PDF_DL = { nom: cleNom, ts: maintenant };

  let blobUrl = null;
  let blob = null;
  let declenche = false;

  try {
    blob = doc.output("blob");
    if (blob && typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
      blobUrl = URL.createObjectURL(blob);
    }
  } catch (eBlob) {
    console.warn("Échec génération Blob :", eBlob);
  }

  // Déclenchement UNIQUE : ancre HTML (fiable mobile & desktop), repli doc.save() uniquement si échec
  if (blobUrl && typeof document !== "undefined") {
    try {
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = cleNom;
      a.style.display = "none";
      document.body.appendChild(a);
      a.click();
      declenche = true;
      setTimeout(() => {
        try { document.body.removeChild(a); } catch (_) {}
      }, 1000);
    } catch (eClick) {
      console.warn("Déclenchement direct du lien <a> :", eClick);
    }
  }

  if (!declenche) {
    try {
      if (typeof doc.save === "function") {
        doc.save(cleNom);
        declenche = true;
      }
    } catch (eSave) {
      console.warn("doc.save() notice :", eSave);
    }
  }

  // Afficher la notification avec boutons d'accès direct et téléchargement manuel de secours
  afficherNotificationSuccesPdf(cleNom, blobUrl);

  if (typeof enregistrerActiviteUtilisateur === "function") {
    const fLow = String(nomFichier || "").toLowerCase();
    let lib = "A téléchargé un document PDF";
    if (fLow.includes("rapport_general") || fLow.includes("rapport-general")) lib = "A téléchargé le rapport général (PDF)";
    else if (fLow.includes("bulletin")) lib = "A téléchargé des bulletins (PDF)";
    else if (fLow.includes("merite")) lib = "A téléchargé l'ordre de mérite (PDF)";
    else if (fLow.includes("releve")) lib = "A téléchargé un relevé de notes (PDF)";
    else if (fLow.includes("rapport")) lib = "A téléchargé un rapport d'évaluation (PDF)";
    else if (fLow.includes("liste")) lib = "A téléchargé une liste d'élèves (PDF)";
    enregistrerActiviteUtilisateur({
      actionCode: "export_pdf",
      actionLabel: lib,
      details: String(nomFichier || "Document PDF"),
      throttleKey: "pdf:" + String(nomFichier || ""),
      throttleMs: 5000
    }).catch(() => {});
  }

  return { success: true, blobUrl, blob, nomFichier };
}

function _escPdf(v) {
  if (typeof escapeHtml === "function") return escapeHtml(v);
  if (v === null || v === undefined) return "";
  return String(v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
}

function afficherNotificationSuccesPdf(nomFichier, blobUrl) {
  let notif = document.getElementById("pdfNotificationToast");
  if (!notif) {
    notif = document.createElement("div");
    notif.id = "pdfNotificationToast";
    document.body.appendChild(notif);
  }

  const isSmallScreen = window.innerWidth <= 640;
  notif.style.cssText = `
    position: fixed;
    ${isSmallScreen ? "bottom: 12px; left: 12px; right: 12px; width: auto;" : "bottom: 24px; right: 24px; max-width: 440px;"}
    z-index: 999999;
    background: #0f172a;
    color: #fff;
    padding: 12px 16px;
    border-radius: 10px;
    border-left: 5px solid #10b981;
    box-shadow: 0 10px 25px -5px rgba(0,0,0,0.5);
    display: flex;
    align-items: center;
    gap: 12px;
    font-size: 13px;
    font-family: system-ui, -apple-system, sans-serif;
    transition: all 0.3s ease;
    opacity: 1;
    transform: translateY(0);
    box-sizing: border-box;
  `;

  const safeNomFichier = _escPdf(nomFichier);
  const safeBlobUrl = (typeof blobUrl === "string" && /^blob:/i.test(blobUrl.trim())) ? _escPdf(blobUrl.trim()) : "";

  let htmlActions = "";
  if (safeBlobUrl) {
    htmlActions = `
      <div style="display:flex;gap:8px;margin-top:6px;">
        <a href="${safeBlobUrl}" download="${safeNomFichier}" class="btn btn-sm" style="background:#10b981;color:#fff;text-decoration:none;padding:5px 12px;border-radius:6px;font-size:12px;font-weight:700;display:inline-flex;align-items:center;gap:4px;">
          📥 Télécharger
        </a>
        <a href="${safeBlobUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-sm" style="background:#334155;color:#fff;text-decoration:none;padding:5px 12px;border-radius:6px;font-size:12px;display:inline-flex;align-items:center;gap:4px;">
          👁️ Ouvrir
        </a>
      </div>
    `;
  }

  notif.innerHTML = `
    <div>
      <div style="font-weight:700;color:#10b981;font-size:14px;display:flex;align-items:center;gap:6px;">
        <span>✅</span> Document PDF prêt !
      </div>
      <div style="font-size:12.5px;color:#cbd5e1;margin-top:2px;">
        <b>${safeNomFichier}</b>
      </div>
      ${htmlActions}
    </div>
    <button type="button" onclick="document.getElementById('pdfNotificationToast').style.opacity='0';" style="background:transparent;border:none;color:#94a3b8;font-size:16px;cursor:pointer;padding:4px;">✕</button>
  `;

  setTimeout(() => {
    if (notif) {
      notif.style.opacity = "0";
      notif.style.transform = "translateY(10px)";
    }
  }, 7000);
}

function afficherNotificationPdf(message, type = "info") {
  let notif = document.getElementById("pdfNotificationToast");
  if (!notif) {
    notif = document.createElement("div");
    notif.id = "pdfNotificationToast";
    document.body.appendChild(notif);
  }

  notif.style.cssText = `
    position: fixed;
    bottom: 24px;
    right: 24px;
    z-index: 999999;
    background: ${type === "succes" ? "#15803d" : (type === "erreur" ? "#b91c1c" : "#1e293b")};
    color: #fff;
    padding: 12px 20px;
    border-radius: 8px;
    box-shadow: 0 4px 16px rgba(0,0,0,0.3);
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 13.5px;
    font-family: system-ui, -apple-system, sans-serif;
    transition: all 0.3s ease;
    opacity: 1;
    transform: translateY(0);
  `;

  // Autoriser uniquement <b> et <br> sûrs après échappement complet du texte
  const safeHtml = _escPdf(message)
    .replace(/&lt;b&gt;/g, "<b>")
    .replace(/&lt;\/b&gt;/g, "</b>")
    .replace(/&lt;br\s*\/?&gt;/g, "<br>");
  notif.innerHTML = safeHtml;

  if (type !== "chargement") {
    setTimeout(() => {
      if (notif) {
        notif.style.opacity = "0";
        notif.style.transform = "translateY(10px)";
      }
    }, 4500);
  }
}

function nettoyerNomFichier(chaine) {
  return (chaine || "Document")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .replace(/_+/g, "_");
}

function formaterTitreMatiereReleve(m) {
  if (!m) return "";
  const mapAbbr = {
    "EXPRESSION ECRITE": "Expr. Écrite",
    "EXPRESSION ÉCRITE": "Expr. Écrite",
    "ORTHOGRAPHE / DICTEE": "Orthographe",
    "ORTHOGRAPHE / DICTÉE": "Orthographe",
    "HISTOIRE-GEOGRAPHIE": "Hist.-Géo.",
    "HISTOIRE-GÉOGRAPHIE": "Hist.-Géo.",
    "SCIENCES ET TECHNOLOGIE": "Sciences",
    "EDUCATION SCIENTIFIQUE": "Éduc. Scient.",
    "ÉDUCATION SCIENTIFIQUE": "Éduc. Scient.",
    "EDUCATION CIVIQUE ET MORALE": "ECM",
    "ÉDUCATION CIVIQUE ET MORALE": "ECM",
    "EDUCATION AUX DROITS DE L'HOMME": "EDHC",
    "ÉDUCATION AUX DROITS DE L'HOMME": "EDHC",
    "ARTS PLASTIQUES ET DESSIN": "Dessin/Arts",
    "DESSIN / TRAVAUX MANUELS": "Dessin/TM",
    "DESSIN": "Dessin",
    "POESIE / CHANT": "Poésie/Chant",
    "POÉSIE / CHANT": "Poésie/Chant",
    "EDUCATION PHYSIQUE ET SPORTIVE": "EPS",
    "ÉDUCATION PHYSIQUE ET SPORTIVE": "EPS",
    "MATHEMATIQUES": "Maths",
    "MATHÉMATIQUES": "Maths",
    "FRANCAIS": "Français",
    "FRANÇAIS": "Français",
    "PHYSIQUE-CHIMIE": "Phys.-Chimie",
    "SCIENCES DE LA VIE ET DE LA TERRE": "SVT",
    "ANGLAIS": "Anglais",
    "ESPAGNOL": "Espagnol",
    "ALLEMAND": "Allemand",
    "PHILOSOPHIE": "Philosophie"
  };
  const maj = m.toUpperCase().trim();
  return mapAbbr[maj] || m;
}

function formaterNoteAffichage(val, maxDecimals = 2) {
  if (val === undefined || val === null || val === "" || isNaN(Number(val))) {
    return "—";
  }
  const num = Number(val);
  if (Number.isInteger(num)) {
    return String(num);
  }
  const formatted = num.toFixed(maxDecimals);
  return formatted.replace(/\.?0+$/, "");
}

async function getInfosPersonnelPdf(classe, ecole) {
  let enseignant = (typeof formaterTitulairesClasse === "function" ? formaterTitulairesClasse(classe, " / ") : "")
    || (classe?.enseignant_nom ? `${classe.enseignant_titre || "M."} ${classe.enseignant_nom}`.trim() : "");
  let directeur = "";
  const profsParMatiere = {};
  const ecoleId = ecole?.id || classe?.ecole_id || "";

  const formaterNomProf = (titre, nomComplet) => {
    const nom = String(nomComplet || "").trim();
    if (!nom) return "";
    if (/^(M\.|Mr\.?|Mme\.?|Mlle\.?|Dr\.?|Pr\.?)\s+/i.test(nom)) return nom;
    return `${titre || "M."} ${nom}`.trim();
  };

  const ajouterProfPourMatieres = (nomFmt, matiereStr) => {
    if (!nomFmt) return;
    const mats = typeof parserMatieresProfil === "function"
      ? parserMatieresProfil(matiereStr)
      : (matiereStr ? String(matiereStr).split(/[,;|]+/).map(s => s.trim()).filter(Boolean) : []);
    mats.forEach(m => {
      const cle = typeof normaliserCleMatiereBulletin === "function"
        ? normaliserCleMatiereBulletin(m)
        : m.toUpperCase().trim();
      if (!cle) return;
      if (!profsParMatiere[cle]) {
        profsParMatiere[cle] = nomFmt;
      } else {
        const existants = profsParMatiere[cle].split(/\s*\/\s*/);
        if (!existants.includes(nomFmt)) {
          profsParMatiere[cle] += ` / ${nomFmt}`;
        }
      }
      profsParMatiere[m] = profsParMatiere[cle];
    });
  };

  const enregistrerProfs = (listeProfs) => {
    (listeProfs || []).forEach(profEns => {
      if (!profEns || !profEns.nom_complet) return;
      const nomFmt = formaterNomProf(profEns.titre, profEns.nom_complet);
      if (!enseignant) enseignant = nomFmt;
      ajouterProfPourMatieres(nomFmt, profEns.matiere);
    });
  };

  const filtrerAffectationsActivesClasse = (rows) => {
    const actifs = (rows || []).filter(a => a && a.actif !== false);
    const normAn = (s) => String(s || "").replace(/\s+/g, "").trim();
    const anneeClasse = normAn(classe?.annee_scolaire);
    if (anneeClasse && actifs.length > 0) {
      const exacts = actifs.filter(a => normAn(a.annee_scolaire) === anneeClasse);
      if (exacts.length > 0) return exacts;
    }
    return actifs;
  };

  let profsChargesDepuisServeur = false;
  let directeurChargeDepuisServeur = false;

  // 1. Source prioritaire et autoritaire : Supabase (affectations_enseignants + noms live dans profiles)
  const peutSupabase = typeof supabaseClient !== "undefined"
    && (typeof supabaseClient.estConnecteASupabase !== "function" || supabaseClient.estConnecteASupabase());

  if (peutSupabase) {
    try {
      if (classe?.id) {
        let qAff = supabaseClient
          .from("affectations_enseignants")
          .select("enseignant_id, enseignant_nom, matiere_nom, annee_scolaire, actif, classe_id, ecole_id")
          .eq("classe_id", classe.id);
        if (ecoleId) qAff = qAff.eq("ecole_id", ecoleId);
        let { data: affData, error: affErr } = await qAff;

        // Compatibilité si sql/29 n'a pas encore ajouté la colonne `actif`
        if (affErr && String(affErr.code || "") === "42703") {
          let qAffBase = supabaseClient
            .from("affectations_enseignants")
            .select("enseignant_id, enseignant_nom, matiere_nom, annee_scolaire, classe_id, ecole_id")
            .eq("classe_id", classe.id);
          if (ecoleId) qAffBase = qAffBase.eq("ecole_id", ecoleId);
          const resBase = await qAffBase;
          affData = resBase.data;
          affErr = resBase.error;
        }

        let affectationsActivesTrouvees = false;

        if (!affErr && Array.isArray(affData)) {
          const affsClasse = filtrerAffectationsActivesClasse(affData);
          if (affData.length > 0) {
            // La classe utilise affectations_enseignants : source strictement autoritaire (même si toutes inactives)
            profsChargesDepuisServeur = true;
            affectationsActivesTrouvees = affsClasse.length > 0;
          }

          if (affsClasse.length > 0) {
            const ensIds = Array.from(new Set(affsClasse.map(a => a.enseignant_id).filter(Boolean)));
            const mapProfsParId = new Map();
            if (ensIds.length > 0) {
              try {
                const { data: profsById, error: pIdErr } = await supabaseClient
                  .from("profiles")
                  .select("id, nom_complet, titre, matiere")
                  .in("id", ensIds);
                if (!pIdErr && Array.isArray(profsById)) {
                  profsById.forEach(p => { if (p && p.id) mapProfsParId.set(String(p.id), p); });
                }
              } catch (_) {}
            }

            affsClasse.forEach(aff => {
              const p = aff.enseignant_id ? mapProfsParId.get(String(aff.enseignant_id)) : null;
              const nomFmt = (p && p.nom_complet)
                ? formaterNomProf(p.titre, p.nom_complet)
                : String(aff.enseignant_nom || "").trim();
              if (!nomFmt) return;
              if (!enseignant) enseignant = nomFmt;
              const matiereStr = String(aff.matiere_nom || "").trim() || (p?.matiere || "");
              if (matiereStr) {
                ajouterProfPourMatieres(nomFmt, matiereStr);
              }
            });
          }
        }

        // Fallback serveur uniquement si aucune ligne affectations_enseignants pour cette classe (ex: Primaire / ancien mode)
        if (!affectationsActivesTrouvees && !profsChargesDepuisServeur) {
          const { data: profsEns, error: pErr } = await supabaseClient
            .from("profiles")
            .select("nom_complet, titre, matiere")
            .eq("classe_id", classe.id)
            .eq("role", "enseignant");
          if (!pErr && Array.isArray(profsEns)) {
            profsChargesDepuisServeur = true;
            enregistrerProfs(profsEns);
          }
        }
      }

      if (ecoleId) {
        const { data: profDirs, error: dirErr } = await supabaseClient
          .from("profiles")
          .select("nom_complet, titre")
          .eq("ecole_id", ecoleId)
          .eq("role", "directeur")
          .limit(1);
        const profDir = !dirErr && Array.isArray(profDirs) ? profDirs[0] : null;
        if (profDir && profDir.nom_complet) {
          directeur = formaterNomProf(profDir.titre, profDir.nom_complet);
          directeurChargeDepuisServeur = true;
        }
      }
    } catch (e) {
      console.warn("Infos personnel PDF warning:", e);
    }
  }

  // 2. Fallback local UNIQUEMENT si le serveur n'a pas répondu (hors-ligne ou erreur)
  if (!profsChargesDepuisServeur || !directeurChargeDepuisServeur) {
    try {
      const store = typeof getLocalStore === "function" ? getLocalStore() : null;
      const localProfiles = (store && Array.isArray(store.profiles)) ? store.profiles : [];

      if (!profsChargesDepuisServeur && classe?.id) {
        let affsLocales = [];
        if (ecoleId && typeof _lireAffCacheIdb === "function") {
          try {
            const toutesAffs = await _lireAffCacheIdb(ecoleId);
            affsLocales = (Array.isArray(toutesAffs) ? toutesAffs : [])
              .filter(a => a && String(a.classe_id) === String(classe.id));
          } catch (_) {}
        }

        if (affsLocales.length > 0) {
          const affsClasse = filtrerAffectationsActivesClasse(affsLocales);
          affsClasse.forEach(aff => {
            const p = aff.enseignant_id
              ? localProfiles.find(lp => String(lp.id) === String(aff.enseignant_id))
              : null;
            const nomFmt = (p && p.nom_complet)
              ? formaterNomProf(p.titre, p.nom_complet)
              : String(aff.enseignant_nom || "").trim();
            if (!nomFmt) return;
            if (!enseignant) enseignant = nomFmt;
            const matiereStr = String(aff.matiere_nom || "").trim() || (p?.matiere || "");
            if (matiereStr) ajouterProfPourMatieres(nomFmt, matiereStr);
          });
        } else {
          const profsLoc = localProfiles.filter(p => String(p.classe_id) === String(classe.id) && p.role === "enseignant");
          enregistrerProfs(profsLoc);
        }
      }

      if (!directeurChargeDepuisServeur) {
        directeur = ecole?.directeur_nom || "";
        if (!directeur && ecoleId) {
          const pDirLoc = localProfiles.find(p => String(p.ecole_id) === String(ecoleId) && p.role === "directeur");
          if (pDirLoc && pDirLoc.nom_complet) {
            directeur = formaterNomProf(pDirLoc.titre, pDirLoc.nom_complet);
          }
        }
      }
    } catch (_) {}
  }

  return {
    enseignant: enseignant || (classe?.enseignant_nom ? `${classe.enseignant_titre || "M."} ${classe.enseignant_nom}` : "Enseignant non assigné"),
    directeur: directeur || ecole?.directeur_nom || "La Direction",
    profsParMatiere
  };
}

/**
 * Téléchargement direct non-bloquant
 */
async function executerAvecControleQuota(ecole, nbDocs, actionPdf) {
  return await actionPdf();
}

/**
 * Enrichit silencieusement le logo sans bloquer le téléchargement direct
 */
async function verifierLogoEcoleAvantAction(ecole) {
  if (typeof enrichirEcoleAvecLogo === "function" && ecole) {
    enrichirEcoleAvecLogo(ecole, ecole.id);
  }
  if (ecole) {
    try { await preparerEcoleLogoPourPdf(ecole); } catch (_) {}
  }
  return true;
}

/**
 * Génère le logo par défaut : un cercle net avec « LOGO » au centre.
 */
function genererSceauOfficielSecours() {
  if (typeof genererLogoRondDefaut === "function") {
    const def = genererLogoRondDefaut();
    if (def) return def;
  }
  if (typeof document === "undefined") {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><circle cx="150" cy="150" r="134" fill="#FFFFFF" stroke="#0F172A" stroke-width="8"/><circle cx="150" cy="150" r="120" fill="none" stroke="#CBD5E1" stroke-width="2"/><text x="150" y="168" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="900" font-size="54" fill="#0F172A">LOGO</text></svg>`;
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 300;
    canvas.height = 300;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.clearRect(0, 0, 300, 300);
    const cx = 150;
    const cy = 150;

    ctx.beginPath();
    ctx.arc(cx, cy, 134, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 8;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 120, 0, Math.PI * 2);
    ctx.strokeStyle = "#CBD5E1";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = "900 54px 'Helvetica Neue', Arial, sans-serif";
    ctx.fillStyle = "#0F172A";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("LOGO", cx, cy + 2);

    return canvas.toDataURL("image/png");
  } catch (e) {
    console.warn("Notice logo rond par défaut :", e);
    return null;
  }
}

/**
 * Récupère STRICTEMENT le logo de l'école ciblée ou, si absent, le rond par défaut « LOGO ».
 * Ne lit jamais le cache d'une autre école.
 */
function recupererLogoOuSceauPdf(ecole) {
  let logo = ecole?._pdfLogoDataUrl || ecole?.logo_url || ecole?.logo;
  if (!logo && ecole?.id && typeof recupererLogoEcole === "function") {
    logo = recupererLogoEcole(ecole);
  }
  if (!logo && ecole?.id && typeof localStorage !== "undefined") {
    try {
      const spec = localStorage.getItem("SAH_LOGO_ECOLE_" + ecole.id);
      if (spec && spec.trim().length > 0 && spec !== "null" && spec !== "undefined") {
        logo = spec;
      }
    } catch (_) {}
  }
  if (!logo || String(logo).trim().length === 0 || logo === "null" || logo === "undefined") {
    logo = genererSceauOfficielSecours();
  }
  return logo;
}

/**
 * Prépare et précharge le logo de l'école (conversion des URLs distantes / SVG en PNG DataURL)
 * sans polluer ecole.logo_url lorsqu'aucun logo personnalisé n'est défini.
 */
async function preparerEcoleLogoPourPdf(ecole) {
  if (!ecole) return null;
  if (typeof enrichirEcoleAvecLogo === "function" && ecole.id) {
    try { enrichirEcoleAvecLogo(ecole, ecole.id); } catch (_) {}
  }

  let logoPerso = ecole.logo_url || ecole.logo;
  if (!logoPerso && ecole.id && typeof recupererLogoEcole === "function") {
    logoPerso = recupererLogoEcole(ecole);
  }
  const aLogoPerso = Boolean(logoPerso && String(logoPerso).trim().length > 0 && logoPerso !== "null" && logoPerso !== "undefined");
  let logo = aLogoPerso ? logoPerso : genererSceauOfficielSecours();
  if (!logo) return null;

  const convertirEnPngDataUrl = (src) => new Promise((resolve) => {
    if (typeof Image === "undefined" || typeof document === "undefined") {
      resolve(src);
      return;
    }
    try {
      const img = new Image();
      img.crossOrigin = "Anonymous";
      img.onload = () => {
        try {
          let w = img.naturalWidth || img.width || 300;
          let h = img.naturalHeight || img.height || 300;
          if (typeof src === "string" && src.startsWith("data:image/svg") && Math.max(w, h) < 600) {
            const scale = 600 / Math.max(w, h, 1);
            w = Math.round(w * scale);
            h = Math.round(h * scale);
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/png"));
        } catch (_) {
          resolve(src);
        }
      };
      img.onerror = () => resolve(src);
      img.src = src;
    } catch (_) {
      resolve(src);
    }
  });

  if (typeof logo === "string" && logo.startsWith("data:image/svg")) {
    const pngUrl = await convertirEnPngDataUrl(logo);
    ecole._pdfLogoDataUrl = pngUrl;
    if (aLogoPerso) { ecole.logo_url = pngUrl; ecole.logo = pngUrl; }
    return pngUrl;
  }

  if (typeof logo === "string" && logo.startsWith("data:image/")) {
    ecole._pdfLogoDataUrl = logo;
    if (aLogoPerso) { ecole.logo_url = logo; ecole.logo = logo; }
    return logo;
  }

  if (typeof logo === "string" && (logo.startsWith("http") || logo.startsWith("/") || logo.startsWith("./"))) {
    const dataUrl = await convertirEnPngDataUrl(logo);
    if (dataUrl) {
      ecole._pdfLogoDataUrl = dataUrl;
      if (aLogoPerso) { ecole.logo_url = dataUrl; ecole.logo = dataUrl; }
      return dataUrl;
    }
  }

  ecole._pdfLogoDataUrl = logo;
  if (aLogoPerso) { ecole.logo_url = logo; ecole.logo = logo; }
  return logo;
}

function recupererSignatureDirecteurPdf(ecole) {
  let sig = ecole?._pdfSignatureDataUrl || ecole?.signature_url;
  if (!sig && typeof recupererSignatureDirecteur === "function") {
    sig = recupererSignatureDirecteur(ecole);
  }
  if (!sig && ecole?.id && typeof localStorage !== "undefined") {
    try {
      const spec = localStorage.getItem("SAH_SIGNATURE_ECOLE_" + ecole.id);
      if (spec && spec.trim().length > 20 && spec !== "null" && spec !== "undefined") {
        sig = spec;
      }
    } catch (_) {}
  }
  return (sig && String(sig).trim().length > 20 && sig !== "null" && sig !== "undefined") ? sig : null;
}

async function optimiserVisibiliteSignaturePng(srcDataUrl, maxOutW = 680, maxOutH = 260) {
  if (!srcDataUrl || typeof srcDataUrl !== "string") return srcDataUrl || null;
  if (typeof Image === "undefined" || typeof document === "undefined") return srcDataUrl;
  return await new Promise((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = "Anonymous";
      img.onload = () => {
        try {
          const origW = img.naturalWidth || img.width || 360;
          const origH = img.naturalHeight || img.height || 140;
          if (!origW || !origH) { resolve(srcDataUrl); return; }

          const scanScale = origW > 960 ? (960 / origW) : 1;
          const sw = Math.max(1, Math.round(origW * scanScale));
          const sh = Math.max(1, Math.round(origH * scanScale));
          const cScan = document.createElement("canvas");
          cScan.width = sw;
          cScan.height = sh;
          const ctxS = cScan.getContext("2d");
          ctxS.drawImage(img, 0, 0, sw, sh);

          const imgData = ctxS.getImageData(0, 0, sw, sh);
          const d = imgData.data;
          let transparentPx = 0;
          const totalPx = sw * sh;
          for (let i = 3; i < d.length; i += 4) {
            if (d[i] < 40) transparentPx++;
          }
          const aFondsTransparent = transparentPx > totalPx * 0.05;

          let minX = sw, minY = sh, maxX = -1, maxY = -1;
          for (let y = 0; y < sh; y++) {
            for (let x = 0; x < sw; x++) {
              const i = (y * sw + x) * 4;
              let r = d[i], g = d[i + 1], b = d[i + 2], a = d[i + 3];
              if (a <= 14) {
                d[i + 3] = 0;
                continue;
              }
              const mx = Math.max(r, g, b);
              const mn = Math.min(r, g, b);
              const lum = 0.299 * r + 0.587 * g + 0.114 * b;
              const sat = mx - mn;

              // Supprimer un éventuel fond blanc/papier gris clair sur photo/scan
              if ((!aFondsTransparent || lum > 224) && lum >= 198 && sat <= 38) {
                if (lum >= 224) {
                  d[i + 3] = 0;
                  continue;
                }
                const fade = (224 - lum) / 26;
                a = Math.round(a * fade);
              }
              if (a <= 14) {
                d[i + 3] = 0;
                continue;
              }

              // Netteté propre et modérée sans épaissir excessivement les traits
              const boostA = Math.min(255, Math.round(a * 1.18));
              const darkMul = lum > 150 ? 0.80 : 0.94;
              d[i] = Math.max(0, Math.round(r * darkMul));
              d[i + 1] = Math.max(0, Math.round(g * darkMul));
              d[i + 2] = Math.max(0, Math.round(b * darkMul));
              d[i + 3] = boostA;

              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }

          if (maxX < minX || maxY < minY) {
            resolve(srcDataUrl);
            return;
          }
          ctxS.putImageData(imgData, 0, 0);

          const pad = 4;
          const cx0 = Math.max(0, minX - pad);
          const cy0 = Math.max(0, minY - pad);
          const cropW = Math.min(sw - cx0, (maxX - minX + 1) + pad * 2);
          const cropH = Math.min(sh - cy0, (maxY - minY + 1) + pad * 2);

          const outRatio = Math.min(maxOutW / cropW, maxOutH / cropH, 1.5);
          const ow = Math.max(24, Math.round(cropW * outRatio));
          const oh = Math.max(16, Math.round(cropH * outRatio));

          const cOut = document.createElement("canvas");
          cOut.width = ow + 4;
          cOut.height = oh + 4;
          const ctxO = cOut.getContext("2d");
          ctxO.imageSmoothingEnabled = true;
          ctxO.imageSmoothingQuality = "high";
          ctxO.drawImage(cScan, cx0, cy0, cropW, cropH, 2, 2, ow, oh);

          resolve(cOut.toDataURL("image/png"));
        } catch (_) {
          resolve(srcDataUrl);
        }
      };
      img.onerror = () => resolve(srcDataUrl);
      img.src = srcDataUrl;
    } catch (_) {
      resolve(srcDataUrl);
    }
  });
}

async function preparerEcoleSignaturePourPdf(ecole) {
  if (!ecole) return null;
  if (typeof enrichirEcoleAvecSignature === "function" && ecole.id) {
    try { enrichirEcoleAvecSignature(ecole, ecole.id); } catch (_) {}
  }
  const sig = recupererSignatureDirecteurPdf(ecole);
  if (!sig) return null;
  if (ecole._pdfSignatureSrc === sig && ecole._pdfSignatureDataUrl) {
    return ecole._pdfSignatureDataUrl;
  }
  const pngOptimise = await optimiserVisibiliteSignaturePng(sig, 680, 260);
  ecole._pdfSignatureSrc = sig;
  ecole._pdfSignatureDataUrl = pngOptimise || sig;
  return ecole._pdfSignatureDataUrl;
}

function dessinerZoneSignatureDirecteurEtTamponPdf(doc, ecole, zoneX, yTop, zoneW, zoneH) {
  const sigUrl = recupererSignatureDirecteurPdf(ecole);
  // Signature centrée à taille équilibrée directement sous « Le Directeur »
  const sigW = Math.max(24, Math.min(zoneW - 2, 44));
  const sigX = zoneX + (zoneW - sigW) / 2;

  if (sigUrl && zoneH >= 6) {
    try {
      const fmt = String(sigUrl).startsWith("data:image/jpeg") ? "JPEG" : "PNG";
      const dim = calculerDimensionsProportionnellesPdf(doc, sigUrl, sigX, yTop, sigW, zoneH);
      doc.addImage(sigUrl, fmt, dim.x, dim.y, dim.w, dim.h, undefined, "FAST");
    } catch (eSig) {
      console.warn("Signature PNG PDF notice :", eSig);
    }
  }
}

function dessinerQrBulletinCentrePdf(doc, params, centerX, yTop, maxBottomY) {
  if (typeof construirePayloadQrBulletin !== "function" || typeof dessinerQrSurPdf !== "function") {
    return null;
  }
  const dispoH = maxBottomY - yTop;
  const qrSize = Math.max(13.5, Math.min(20.5, dispoH - 0.5));
  if (qrSize < 12) return null;
  try {
    const payload = construirePayloadQrBulletin(params);
    const qrX = centerX - qrSize / 2;
    dessinerQrSurPdf(doc, payload.texte, qrX, yTop, qrSize, { ecc: "L", margin: 2 });
    return payload;
  } catch (eQr) {
    console.warn("QR Code PDF notice :", eQr);
    return null;
  }
}

/**
 * Segmente le nom d'un établissement caractère par caractère sur une courbe
 * symétrique continue GRAND -> MINCE -> GRAND (enveloppe concave institutionnelle),
 * tout en préservant strictement chaque lettre, accent, apostrophe et espace.
 */
function segmenterNomEcoleProgressif(nomBrut) {
  const nom = String(nomBrut || "").replace(/\s+/g, " ").trim().toUpperCase() || "ÉTABLISSEMENT SCOLAIRE";
  const chars = Array.from(nom);
  const L = chars.length;
  if (L <= 3) {
    return chars.map(ch => ({
      text: ch,
      relScale: 1.0,
      pdfStyle: "bold",
      htmlWeight: 800,
      isSpace: ch === " "
    }));
  }

  return chars.map((ch, idx) => {
    const t = idx / (L - 1); // 0 -> 1
    const u = Math.abs(2 * t - 1); // 1 aux extrémités, 0 au centre exact
    const relScale = Number((0.48 + 0.52 * Math.pow(u, 1.95)).toFixed(3));
    const isSpace = (ch === " ");
    const htmlWeight = isSpace ? 400 : (u >= 0.52 ? 800 : (u >= 0.26 ? 700 : 600));
    return {
      text: ch,
      relScale,
      pdfStyle: "bold",
      htmlWeight,
      isSpace
    };
  });
}

/**
 * Dessine un nom d'établissement centré en police institutionnelle Serif (Times Bold)
 * avec progression continue GRAND -> MINCE -> GRAND alignée sur l'axe médian optique
 * et adaptation automatique anti-débordement.
 */
function dessinerNomEcoleMajestueuxPdf(doc, nomBrut, centerX, yBase, maxW, baseFs = 40, minBaseFs = 16, yTopMin = null) {
  const segs = segmenterNomEcoleProgressif(nomBrut);
  const mesurerLigne = (liste, fsRef) => {
    let wTot = 0;
    liste.forEach(s => {
      doc.setFont("times", s.pdfStyle);
      doc.setFontSize(fsRef * s.relScale);
      wTot += doc.getTextWidth(s.text);
    });
    return wTot;
  };
  const calculerYBottom = (fsRef) => {
    const maxCapH = fsRef * 0.3528 * 0.68;
    return (yTopMin !== null && yTopMin !== undefined) ? Math.max(yBase, yTopMin + maxCapH) : yBase;
  };
  const dessinerLigne = (liste, fsRef, yBottomLine) => {
    const wTot = mesurerLigne(liste, fsRef);
    const maxCapH = fsRef * 0.3528 * 0.68;
    const yMid = yBottomLine - maxCapH / 2;
    let curX = centerX - wTot / 2;
    doc.setTextColor(0, 0, 0);
    liste.forEach(s => {
      const fs = fsRef * s.relScale;
      const capH = fs * 0.3528 * 0.68;
      const yChar = yMid + capH / 2;
      doc.setFont("times", s.pdfStyle);
      doc.setFontSize(fs);
      doc.text(s.text, curX, yChar);
      curX += doc.getTextWidth(s.text);
    });
  };

  const wIni = mesurerLigne(segs, baseFs);
  if (wIni <= maxW) {
    const yb = calculerYBottom(baseFs);
    dessinerLigne(segs, baseFs, yb);
    return { yBottom: yb, lines: 1, fsBase: baseFs };
  }

  const fsAjuste = baseFs * (maxW / Math.max(wIni, 1));
  if (fsAjuste >= minBaseFs) {
    const yb = calculerYBottom(fsAjuste);
    dessinerLigne(segs, fsAjuste, yb);
    return { yBottom: yb, lines: 1, fsBase: fsAjuste };
  }

  // Nom exceptionnellement long : découpe propre sur 2 lignes centrées aux espaces
  const spaceIndices = [];
  segs.forEach((s, idx) => { if (s.isSpace) spaceIndices.push(idx); });
  if (spaceIndices.length > 0) {
    let bestIdx = spaceIndices[0];
    let bestDiff = Infinity;
    const halfW = wIni / 2;
    spaceIndices.forEach(idx => {
      const wLeft = mesurerLigne(segs.slice(0, idx), baseFs);
      const diff = Math.abs(wLeft - halfW);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = idx;
      }
    });
    const l1 = segs.slice(0, bestIdx);
    const l2 = segs.slice(bestIdx + 1);
    if (l1.length > 0 && l2.length > 0) {
      const w1 = mesurerLigne(l1, minBaseFs);
      const w2 = mesurerLigne(l2, minBaseFs);
      const fsMax2 = Math.max(w1, w2) > maxW ? Math.max(10.5, minBaseFs * (maxW / Math.max(w1, w2))) : minBaseFs;
      const lineStep = Math.max(5.0, fsMax2 * 0.40);
      const yb1 = calculerYBottom(fsMax2);
      dessinerLigne(l1, fsMax2, yb1);
      dessinerLigne(l2, fsMax2, yb1 + lineStep);
      return { yBottom: yb1 + lineStep, lines: 2, fsBase: fsMax2 };
    }
  }

  const fsFloor = Math.max(10.5, fsAjuste);
  const yb = calculerYBottom(fsFloor);
  dessinerLigne(segs, fsFloor, yb);
  return { yBottom: yb, lines: 1, fsBase: fsFloor };
}

/**
 * Calcule le rectangle inscrit centré respectant strictement les proportions naturelles de l'image
 */
function calculerDimensionsProportionnellesPdf(doc, imgSource, x, y, w, h) {
  let drawX = x;
  let drawY = y;
  let drawW = w;
  let drawH = h;
  try {
    if (doc && typeof doc.getImageProperties === "function" && w > 0 && h > 0) {
      const props = doc.getImageProperties(imgSource);
      if (props && props.width > 0 && props.height > 0) {
        const ratio = Math.min(w / props.width, h / props.height);
        drawW = props.width * ratio;
        drawH = props.height * ratio;
        drawX = x + (w - drawW) / 2;
        drawY = y + (h - drawH) / 2;
      }
    }
  } catch (_) {}
  return { x: drawX, y: drawY, w: drawW, h: drawH };
}

/**
 * Dessine une image sur jsPDF de manière 100% robuste en préservant toujours sa forme d'origine
 */
function dessinerImagePdfSecurisee(doc, imgSource, x, y, w, h) {
  if (!imgSource || !doc) return false;
  try {
    let format = "PNG";
    if (typeof imgSource === "string") {
      if (imgSource.includes("image/jpeg") || imgSource.includes("image/jpg")) format = "JPEG";
      else if (imgSource.includes("image/webp")) format = "WEBP";
    }
    const rect = calculerDimensionsProportionnellesPdf(doc, imgSource, x, y, w, h);
    try {
      doc.addImage(imgSource, format, rect.x, rect.y, rect.w, rect.h, undefined, "FAST");
      return true;
    } catch (e1) {
      try {
        doc.addImage(imgSource, undefined, rect.x, rect.y, rect.w, rect.h, undefined, "FAST");
        return true;
      } catch (e2) {
        try {
          doc.addImage(imgSource, "JPEG", rect.x, rect.y, rect.w, rect.h, undefined, "FAST");
          return true;
        } catch (e3) {
          try {
            doc.addImage(imgSource, "PNG", rect.x, rect.y, rect.w, rect.h, undefined, "FAST");
            return true;
          } catch (e4) {
            console.warn("Notice addImage PDF :", e4);
            return false;
          }
        }
      }
    }
  } catch (err) {
    console.warn("Erreur addImage PDF :", err);
    return false;
  }
}

/**
 * Dessine sur une page jsPDF le logo officiel centré en haut (proportions intactes).
 */
function dessinerLogoHautCentrePdf(doc, ecole, options = { orientation: "portrait" }) {
  const logo = recupererLogoOuSceauPdf(ecole);
  if (!logo) return;

  const isLandscape = options.orientation === "landscape";
  const pageWidth = isLandscape ? 297 : 210;

  try {
    const logoW = 34;
    const logoH = 23;
    const xLogo = (pageWidth - logoW) / 2;
    const yLogo = 2.5;

    dessinerImagePdfSecurisee(doc, logo, xLogo, yLogo, logoW, logoH);
  } catch (e) {
    console.warn("Notice logo haut centré PDF :", e);
  }
}

/**
 * Applique le logo en très grand filigrane au TOUT PREMIER PLAN, parfaitement centré
 * et en conservant strictement ses proportions naturelles (aucune déformation ovale).
 */
function appliquerFiligranePremierPlanPdf(doc, ecole, options = { orientation: "portrait" }) {
  const logo = recupererLogoOuSceauPdf(ecole);
  if (!logo) return;

  const totalPages = doc.getNumberOfPages ? doc.getNumberOfPages() : (doc.internal?.getNumberOfPages ? doc.internal.getNumberOfPages() : 1);
  const isLandscape = options.orientation === "landscape";
  const pageWidth = doc.internal?.pageSize?.getWidth ? doc.internal.pageSize.getWidth() : (isLandscape ? 297 : 210);
  const pageHeight = doc.internal?.pageSize?.getHeight ? doc.internal.pageSize.getHeight() : (isLandscape ? 210 : 297);

  // Boîte englobante maximale optimisée : plus grand sur portrait, et décentré vers le bas sur paysage pour ne pas toucher le logo du haut
  let watermarkW;
  let watermarkH;
  if (typeof options.maxWidth === "number" && typeof options.maxHeight === "number") {
    watermarkW = options.maxWidth;
    watermarkH = options.maxHeight;
  } else if (pageWidth <= 100) {
    // Reçu thermique 80mm
    watermarkW = Math.max(42, pageWidth - 10);
    watermarkH = Math.min(pageHeight * 0.76, watermarkW * 1.2);
  } else if (isLandscape || pageWidth > pageHeight) {
    watermarkW = pageWidth - 48; // ~249mm sur A4 paysage
    watermarkH = pageHeight - 28; // ~182mm sur A4 paysage (bien en dessous du logo haut)
  } else {
    watermarkW = pageWidth - 8; // ~202mm sur A4 portrait (encore plus grand)
    watermarkH = pageHeight - 20; // ~277mm sur A4 portrait
  }

  const centerX = typeof options.centerX === "number" ? options.centerX : pageWidth / 2;
  const defaultCenterY = isLandscape ? (pageHeight / 2 + 18) : (pageHeight / 2 + 18);
  const centerY = typeof options.centerY === "number" ? options.centerY : defaultCenterY;
  const xWatermark = centerX - watermarkW / 2;
  const yWatermark = centerY - watermarkH / 2;
  const opacity = typeof options.opacity === "number" ? options.opacity : 0.15;

  const GStateClass = doc.GState || (typeof window !== "undefined" && window.jspdf && window.jspdf.GState);

  for (let p = 1; p <= totalPages; p++) {
    try {
      doc.setPage(p);
      if (typeof doc.saveGraphicsState === "function") {
        doc.saveGraphicsState();
        try {
          if (GStateClass && typeof doc.setGState === "function") {
            doc.setGState(new GStateClass({ opacity }));
          }
        } catch (_) {}
        dessinerImagePdfSecurisee(doc, logo, xWatermark, yWatermark, watermarkW, watermarkH);
        doc.restoreGraphicsState();
      }
    } catch (e) {
      console.warn("Notice filigrane premier plan page " + p + ":", e);
    }
  }
}

function dessinerLogoEtFiligranePdf(doc, ecole, options = { orientation: "portrait" }) {
  dessinerLogoHautCentrePdf(doc, ecole, options);
}

// -------------------------------------------------------------
// 1. TÉLÉCHARGER LE RELEVÉ DE NOTES (Format Paysage A4)
// -------------------------------------------------------------
async function telechargerPdfReleve({ classe, periode, eleves, rapport, matiereUniquement = null }) {
  if (!classe.ecoles) classe.ecoles = {};
  if (typeof enrichirEcoleAvecLogo === "function") enrichirEcoleAvecLogo(classe.ecoles, classe.ecole_id);
  const ecole = classe.ecoles || {};
  const okLogo = await verifierLogoEcoleAvantAction(ecole);
  if (!okLogo) return;

  await executerAvecControleQuota(ecole, 1, async () => {
    afficherNotificationPdf(`⏳ Génération du relevé de notes...`, "chargement");
    try {
      await chargerJsPdf();
      const doc = creerInstanceJsPdf({ orientation: "landscape", unit: "mm", format: "a4" });
      dessinerLogoEtFiligranePdf(doc, ecole, { orientation: "landscape" });
      const estExtRelPdf = typeof estClasseEtendue === "function" && estClasseEtendue(classe.niveau_base);
      const college = estCollege(classe.niveau_base) || estExtRelPdf;
      const matieres = matiereUniquement
        ? [matiereUniquement]
        : (rapport.matieresComposees.length > 0 ? rapport.matieresComposees : getMatieresNiveau(classe.niveau_base, ecole));
      const elevesTries = [...eleves].sort((a,b) => a.nom.localeCompare(b.nom));

      const infosPersonnel = await getInfosPersonnelPdf(classe, ecole);
      const enseignantAffiche = infosPersonnel.enseignant;
      const directeurAffiche = infosPersonnel.directeur;

      // En-tête officiel - Gauche
      doc.setFont("helvetica", "bold");
      doc.setFontSize(13);
      doc.setTextColor(0, 0, 0);
      doc.text((ecole.nom || "ÉTABLISSEMENT SCOLAIRE").toUpperCase(), 10, 11);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(0, 0, 0);
      const lieuTel = `${ecole.lieu ? "Lieu : " + ecole.lieu : ""}${ecole.telephone ? (ecole.lieu ? "  |  " : "") + "Tél : " + ecole.telephone : ""}`.trim();
      if (lieuTel) doc.text(lieuTel, 10, 16);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.text(`Direction : ${directeurAffiche}`, 10, 21);

      // En-tête officiel - Droite
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(0, 0, 0);
      doc.text(`Année scolaire : ${classe.annee_scolaire || "-"}`, 287, 11, { align: "right" });
      doc.text(`Classe : ${classe.nom || "-"}`, 287, 15.5, { align: "right" });
      doc.text(matiereUniquement ? `Matière : ${matiereUniquement}` : `Maître/Titulaire : ${enseignantAffiche}`, 287, 20, { align: "right" });
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.text(`Effectif : ${eleves.length} élèves`, 287, 24.5, { align: "right" });

      // Titre centré placé SOUS les informations du haut et SOUS le logo officiel
      doc.setFont("helvetica", "bold");
      doc.setFontSize(13.5);
      doc.setTextColor(0, 0, 0);
      doc.text(matiereUniquement ? `RELEVÉ DE NOTES — ${matiereUniquement.toUpperCase()}` : "RELEVÉ DE NOTES DES ÉVALUATIONS", 148.5, 29.5, { align: "center" });
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.text(periode.toUpperCase(), 148.5, 34.5, { align: "center" });

      // Tableau des notes
      if (college && matiereUniquement) {
        const colonnes = [
          { header: "N°", dataKey: "num" },
          { header: "Nom & Prénoms", dataKey: "nom" },
          { header: "Sexe", dataKey: "sexe" },
          { header: "Interro\n(/20)", dataKey: "interro" },
          { header: "Devoir\n(/20)", dataKey: "devoir" },
          { header: "Composition\n(/20)", dataKey: "compo" },
          { header: "Moyenne\n(/20)", dataKey: "moyenne" },
          { header: "Rang", dataKey: "rang" }
        ];

        const mUpPdf = String(matiereUniquement || "").toUpperCase().trim();
        const corps = elevesTries.map((el, idx) => {
          const res = rapport.resultats.find(r => r.id === el.id);
          const getN = (suf) => res?.notes?.[`${matiereUniquement}_${suf}`] ?? res?.notes?.[`${mUpPdf}_${suf}`];
          const inter = getN("INTERROGATION");
          const dev = getN("DEVOIR") ?? getN("TP");
          const comp = getN("COMPOSITION") ?? getN("UNIQUE");
          return {
            num: idx + 1,
            nom: el.nom,
            sexe: el.sexe || "-",
            interro: formaterNoteAffichage(inter, 2),
            devoir: formaterNoteAffichage(dev, 2),
            compo: formaterNoteAffichage(comp, 2),
            moyenne: (res && res.moyenneGenerale !== undefined) ? formaterNoteAffichage(res.moyenneGenerale, 2) : "—",
            rang: res ? formatRangFr(res, "", el.sexe) : "—"
          };
        });

        appliquerAutoTable(doc, {
          startY: 38,
          margin: { left: 10, right: 10 },
          head: [colonnes.map(c => c.header)],
          body: corps.map(row => colonnes.map(c => row[c.dataKey])),
          theme: "grid",
          styles: {
            fontSize: 10.5,
            cellPadding: { top: 2.3, bottom: 2.3, left: 1.5, right: 1.5 },
            textColor: [0, 0, 0],
            lineColor: [0, 0, 0],
            lineWidth: 0.25,
            halign: "center",
            valign: "middle",
            fillColor: [255, 255, 255]
          },
          headStyles: {
            fillColor: [255, 255, 255],
            textColor: [0, 0, 0],
            fontStyle: "bold",
            lineWidth: 0.35,
            lineColor: [0, 0, 0],
            fontSize: 9.8
          },
          columnStyles: {
            0: { cellWidth: 12, halign: "center" },
            1: { cellWidth: 85, halign: "left", fontStyle: "bold" },
            2: { cellWidth: 16, halign: "center" },
            3: { cellWidth: 32, halign: "center" },
            4: { cellWidth: 32, halign: "center" },
            5: { cellWidth: 34, halign: "center" },
            6: { cellWidth: 36, halign: "center", fontStyle: "bold" },
            7: { cellWidth: 30, halign: "center", fontStyle: "bold" }
          }
        });
      } else if (college) {
        const colonnes = [
          { header: "N°", dataKey: "num" },
          { header: "Nom & Prénoms", dataKey: "nom" },
          { header: "Sexe", dataKey: "sexe" }
        ];

        matieres.forEach(m => {
          const titr = formaterTitreMatiereReleve(m);
          colonnes.push({ header: `${titr}\nDev`, dataKey: `${m}_d` });
          colonnes.push({ header: `${titr}\nComp`, dataKey: `${m}_c` });
        });

        colonnes.push(
          { header: "Total", dataKey: "total" },
          { header: "Moyenne\n(/20)", dataKey: "moyenne" },
          { header: "Rang", dataKey: "rang" }
        );

        const corps = elevesTries.map((el, idx) => {
          const res = rapport.resultats.find(r => r.id === el.id);
          const ligne = {
            num: idx + 1,
            nom: el.nom,
            sexe: el.sexe || "-"
          };

          matieres.forEach(m => {
            const dev = res?.notes?.[`${m}_DEVOIR`];
            const comp = res?.notes?.[`${m}_COMPOSITION`];
            ligne[`${m}_d`] = formaterNoteAffichage(dev, 2);
            ligne[`${m}_c`] = formaterNoteAffichage(comp, 2);
          });

          ligne.total = (res && res.total !== undefined) ? formaterNoteAffichage(res.total, 2) : "—";
          ligne.moyenne = (res && res.moyenneGenerale !== undefined) ? formaterNoteAffichage(res.moyenneGenerale, 2) : "—";
          ligne.rang = res ? formatRangFr(res, "", el.sexe) : "—";
          return ligne;
        });

        const totalLargeurUtile = 283;
        const colNumWidth = 7;
        const colNomWidth = 41;
        const colSexeWidth = 8;
        const colTotalWidth = 13;
        const colMoyWidth = 15;
        const colRangWidth = 14;
        const totalColonnesFixes = colNumWidth + colNomWidth + colSexeWidth + colTotalWidth + colMoyWidth + colRangWidth;
        const nbSubCols = matieres.length * 2;
        const largeurColDevComp = Math.max(8, Number(((totalLargeurUtile - totalColonnesFixes) / nbSubCols).toFixed(2)));

        const columnStyles = {
          0: { cellWidth: colNumWidth, halign: "center", textColor: [0, 0, 0] },
          1: { cellWidth: colNomWidth, halign: "left", fontStyle: "bold", textColor: [0, 0, 0] },
          2: { cellWidth: colSexeWidth, halign: "center", textColor: [0, 0, 0] }
        };

        let currIdx = 3;
        matieres.forEach(() => {
          columnStyles[currIdx] = { cellWidth: largeurColDevComp, halign: "center", fontStyle: "normal", textColor: [0, 0, 0] };
          columnStyles[currIdx + 1] = { cellWidth: largeurColDevComp, halign: "center", fontStyle: "normal", textColor: [0, 0, 0] };
          currIdx += 2;
        });

        columnStyles[currIdx] = { cellWidth: colTotalWidth, halign: "center", fontStyle: "bold", textColor: [0, 0, 0] };
        columnStyles[currIdx + 1] = { cellWidth: colMoyWidth, halign: "center", fontStyle: "bold", textColor: [0, 0, 0] };
        columnStyles[currIdx + 2] = { cellWidth: colRangWidth, halign: "center", fontStyle: "bold", textColor: [0, 0, 0] };

        appliquerAutoTable(doc, {
          startY: 38,
          margin: { left: 7, right: 7 },
          head: [colonnes.map(c => c.header)],
          body: corps.map(row => colonnes.map(c => row[c.dataKey])),
          theme: "grid",
          styles: {
            fontSize: 10.5,
            cellPadding: { top: 2.2, bottom: 2.2, left: 0.8, right: 0.8 },
            textColor: [0, 0, 0],
            lineColor: [0, 0, 0],
            lineWidth: 0.25,
            halign: "center",
            valign: "middle",
            fillColor: [255, 255, 255]
          },
          alternateRowStyles: {
            fillColor: [255, 255, 255]
          },
          headStyles: {
            fillColor: [255, 255, 255],
            textColor: [0, 0, 0],
            fontStyle: "bold",
            lineWidth: 0.35,
            lineColor: [0, 0, 0],
            fontSize: 9.5,
            halign: "center",
            valign: "middle",
            cellPadding: { top: 2.2, bottom: 2.2, left: 0.8, right: 0.8 }
          },
          columnStyles: columnStyles
        });

      } else {
        const colonnes = [
          { header: "N°", dataKey: "num" },
          { header: "Nom & Prénoms", dataKey: "nom" },
          { header: "Sexe", dataKey: "sexe" }
        ];

        matieres.forEach(m => {
          const titr = formaterTitreMatiereReleve(m);
          const bareme = getMaxNoteDefaut(classe.niveau_base, m, ecole);
          colonnes.push({ header: `${titr}\n(/${bareme})`, dataKey: m });
        });

        colonnes.push(
          { header: `Total\n(/${rapport.stats.totalMaxPoints})`, dataKey: "total" },
          { header: "Moyenne\n(/20)", dataKey: "moyenne" },
          { header: "Rang", dataKey: "rang" }
        );

        const corps = elevesTries.map((el, idx) => {
          const res = rapport.resultats.find(r => r.id === el.id);
          const ligne = {
            num: idx + 1,
            nom: el.nom,
            sexe: el.sexe || "-"
          };

          matieres.forEach(m => {
            const note = res?.notes?.[m];
            ligne[m] = formaterNoteAffichage(note, 2);
          });

          ligne.total = (res && res.total !== undefined) ? formaterNoteAffichage(res.total, 2) : "—";
          ligne.moyenne = (res && res.moyenneGenerale !== undefined) ? formaterNoteAffichage(res.moyenneGenerale, 2) : "—";
          ligne.rang = res ? formatRangFr(res, "", el.sexe) : "—";
          return ligne;
        });

        const totalLargeurUtile = 283;
        const colNumWidth = 7.5;
        const colNomWidth = 47;
        const colSexeWidth = 8.5;
        const colTotalWidth = 14;
        const colMoyWidth = 16;
        const colRangWidth = 15;
        const totalColonnesFixes = colNumWidth + colNomWidth + colSexeWidth + colTotalWidth + colMoyWidth + colRangWidth;
        const largeurMatiere = Math.max(12, Number(((totalLargeurUtile - totalColonnesFixes) / matieres.length).toFixed(2)));

        const columnStyles = {
          0: { cellWidth: colNumWidth, halign: "center", textColor: [0, 0, 0] },
          1: { cellWidth: colNomWidth, halign: "left", fontStyle: "bold", textColor: [0, 0, 0] },
          2: { cellWidth: colSexeWidth, halign: "center", textColor: [0, 0, 0] }
        };

        matieres.forEach((m, idx) => {
          columnStyles[3 + idx] = {
            cellWidth: largeurMatiere,
            halign: "center",
            fontStyle: "normal",
            textColor: [0, 0, 0]
          };
        });

        const idxTotal = 3 + matieres.length;
        columnStyles[idxTotal] = { cellWidth: colTotalWidth, halign: "center", fontStyle: "bold", textColor: [0, 0, 0] };
        columnStyles[idxTotal + 1] = { cellWidth: colMoyWidth, halign: "center", fontStyle: "bold", textColor: [0, 0, 0] };
        columnStyles[idxTotal + 2] = { cellWidth: colRangWidth, halign: "center", fontStyle: "bold", textColor: [0, 0, 0] };

        appliquerAutoTable(doc, {
          startY: 38,
          margin: { left: 7, right: 7 },
          head: [colonnes.map(c => c.header)],
          body: corps.map(row => colonnes.map(c => row[c.dataKey])),
          theme: "grid",
          styles: {
            fontSize: 11,
            cellPadding: { top: 2.5, bottom: 2.5, left: 1, right: 1 },
            textColor: [0, 0, 0],
            lineColor: [0, 0, 0],
            lineWidth: 0.25,
            halign: "center",
            valign: "middle",
            fillColor: [255, 255, 255]
          },
          alternateRowStyles: {
            fillColor: [255, 255, 255]
          },
          headStyles: {
            fillColor: [255, 255, 255],
            textColor: [0, 0, 0],
            fontStyle: "bold",
            lineWidth: 0.35,
            lineColor: [0, 0, 0],
            fontSize: 10,
            halign: "center",
            valign: "middle",
            cellPadding: { top: 2.4, bottom: 2.4, left: 1, right: 1 }
          },
          columnStyles: columnStyles
        });
      }

      // Bloc des signatures
      let ySign = doc.lastAutoTable ? doc.lastAutoTable.finalY + 8 : 155;
      if (ySign + 24 > 200) {
        doc.addPage();
        ySign = 20;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(0, 0, 0);
      doc.text("L'Enseignant(e) Titulaire", 45, ySign, { align: "center" });
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.text(enseignantAffiche, 45, ySign + 6, { align: "center" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(0, 0, 0);
      doc.text("La Direction de l'Établissement", 245, ySign, { align: "center" });
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.text(directeurAffiche, 245, ySign + 6, { align: "center" });

      const nomFichier = `Releve_Notes_${nettoyerNomFichier(classe.nom)}_${nettoyerNomFichier(periode)}.pdf`;
      appliquerFiligranePremierPlanPdf(doc, ecole, { orientation: "landscape" });
      sauvegarderDocumentPdf(doc, nomFichier);
      afficherNotificationPdf(`✅ <b>${nomFichier}</b> téléchargé avec succès !`, "succes");
    } catch (err) {
      console.error("Erreur téléchargement relevé PDF :", err);
      afficherNotificationPdf(`❌ Erreur lors de la création du PDF : ${err.message || err}`, "erreur");
    }
  });
}

// -------------------------------------------------------------
// 2. TÉLÉCHARGER L'ORDRE DE MÉRITE (Format Portrait A4)
// -------------------------------------------------------------
async function telechargerPdfMerite({ classe, periode, rapport, matiereUniquement = null }) {
  if (!classe.ecoles) classe.ecoles = {};
  if (typeof enrichirEcoleAvecLogo === "function") enrichirEcoleAvecLogo(classe.ecoles, classe.ecole_id);
  const ecole = classe.ecoles || {};
  const okLogo = await verifierLogoEcoleAvantAction(ecole);
  if (!okLogo) return;

  await executerAvecControleQuota(ecole, 1, async () => {
    afficherNotificationPdf(`⏳ Génération de l'ordre de mérite...`, "chargement");
    try {
      await chargerJsPdf();
      const doc = creerInstanceJsPdf({ orientation: "portrait", unit: "mm", format: "a4" });
      dessinerLogoEtFiligranePdf(doc, ecole, { orientation: "portrait" });
      const stats = rapport.stats;

      const infosPersonnel = await getInfosPersonnelPdf(classe, ecole);
      const enseignantAffiche = infosPersonnel.enseignant;
      const directeurAffiche = infosPersonnel.directeur;

      // En-tête - Gauche
      doc.setFont("helvetica", "bold");
      doc.setFontSize(13);
      doc.setTextColor(0, 0, 0);
      doc.text((ecole.nom || "ÉTABLISSEMENT SCOLAIRE").toUpperCase(), 12, 14);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(0, 0, 0);
      const lieuTel = `${ecole.lieu ? "Lieu : " + ecole.lieu : ""}${ecole.telephone ? (ecole.lieu ? "  |  " : "") + "Tél : " + ecole.telephone : ""}`.trim();
      if (lieuTel) doc.text(lieuTel, 12, 19);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.text(`Direction : ${directeurAffiche}`, 12, 24);

      // En-tête - Droite
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(0, 0, 0);
      doc.text(`Année scolaire : ${classe.annee_scolaire || "-"}`, 198, 14, { align: "right" });
      doc.text(`Classe : ${classe.nom}`, 198, 19, { align: "right" });
      doc.text(matiereUniquement ? `Matière : ${matiereUniquement}` : `Titulaire : ${enseignantAffiche}`, 198, 24, { align: "right" });
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.text(`Effectif total : ${stats.totalInscrits} élèves`, 198, 28.5, { align: "right" });

      // Titre
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(0, 0, 0);
      doc.text(matiereUniquement ? `ORDRE DE MÉRITE — ${matiereUniquement.toUpperCase()}` : "TABLEAU OFFICIEL D'ORDRE DE MÉRITE", 105, 34, { align: "center" });
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.text(periode.toUpperCase(), 105, 39, { align: "center" });

      // Barre récapitulative (noir et blanc épuré)
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.3);
      doc.rect(12, 42, 186, 8, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(0, 0, 0);
      const estColMer = (typeof estCollege === "function" && estCollege(classe.niveau_base)) || (typeof estClasseEtendue === "function" && estClasseEtendue(classe.niveau_base));
      const barRecapMer = (!estColMer && !matiereUniquement && Number(stats.totalMaxPoints || 0) > 0)
        ? `Point moyen : ${stats.pointMoyen || "0.00"} / ${stats.totalMaxPoints}`
        : `Moyenne classe : ${stats.moyenneClasse} / 20`;
      const texteRecap = `Composants : ${stats.composants}   |   Admis : ${stats.admis}   |   Ajournés : ${stats.ajournes}   |   Taux : ${stats.pourcentage} %   |   ${barRecapMer}`;
      doc.text(texteRecap, 105, 47.2, { align: "center" });

      // Tableau des élèves classés
      const lignes = rapport.resultats.map(r => [
        formatRangFr(r),
        r.nom,
        r.sexe || "-",
        formaterNoteAffichage(r.total, 2),
        formaterNoteAffichage(r.moyenneGenerale, 2),
        r.admis ? "ADMIS(E)" : "AJOURNÉ(E)",
        r.mention
      ]);

      const libTotalPts = (!estColMer && !matiereUniquement && Number(stats.totalMaxPoints || 0) > 0)
        ? `Total Points (/${stats.totalMaxPoints})`
        : "Total Points";

      appliquerAutoTable(doc, {
        startY: 52,
        margin: { left: 12, right: 12 },
        head: [["Rang", "Nom & Prénoms", "Sexe", libTotalPts, "Moyenne / 20", "Décision", "Mention"]],
        body: lignes,
        theme: "grid",
        styles: {
          fontSize: 9,
          cellPadding: { top: 2.2, bottom: 2.2, left: 1.5, right: 1.5 },
          textColor: [0, 0, 0],
          lineColor: [0, 0, 0],
          lineWidth: 0.25,
          halign: "center",
          valign: "middle",
          fillColor: [255, 255, 255]
        },
        alternateRowStyles: {
          fillColor: [255, 255, 255]
        },
        headStyles: {
          fillColor: [255, 255, 255],
          textColor: [0, 0, 0],
          fontStyle: "bold",
          lineWidth: 0.35,
          lineColor: [0, 0, 0],
          fontSize: 9
        },
        columnStyles: {
          0: { cellWidth: 16, fontStyle: "bold", textColor: [0, 0, 0] },
          1: { halign: "left", fontStyle: "bold", cellWidth: 62, textColor: [0, 0, 0] },
          2: { cellWidth: 14, textColor: [0, 0, 0] },
          3: { cellWidth: 22, textColor: [0, 0, 0] },
          4: { cellWidth: 24, fontStyle: "bold", textColor: [0, 0, 0] },
          5: { cellWidth: 24, fontStyle: "bold", textColor: [0, 0, 0] },
          6: { cellWidth: 24, textColor: [0, 0, 0] }
        }
      });

      let ySign = doc.lastAutoTable ? doc.lastAutoTable.finalY + 10 : 220;
      if (ySign + 24 > 285) {
        doc.addPage();
        ySign = 20;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(0, 0, 0);
      doc.text("L'Enseignant(e) Titulaire", 45, ySign, { align: "center" });
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.text(enseignantAffiche, 45, ySign + 6, { align: "center" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(0, 0, 0);
      doc.text("Le / La Directeur(trice)", 165, ySign, { align: "center" });
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.text(directeurAffiche, 165, ySign + 6, { align: "center" });

      const nomFichier = `Ordre_Merite_${nettoyerNomFichier(classe.nom)}_${nettoyerNomFichier(periode)}.pdf`;
      appliquerFiligranePremierPlanPdf(doc, ecole, { orientation: "portrait" });
      sauvegarderDocumentPdf(doc, nomFichier);
      afficherNotificationPdf(`✅ <b>${nomFichier}</b> téléchargé avec succès !`, "succes");
    } catch (err) {
      console.error("Erreur ordre de mérite PDF :", err);
      afficherNotificationPdf(`❌ Erreur lors de la création du PDF : ${err.message || err}`, "erreur");
    }
  });
}

// -------------------------------------------------------------
// 3. TÉLÉCHARGER LE RAPPORT DE L'ÉVALUATION (Format Portrait A4)
// -------------------------------------------------------------
async function telechargerPdfRapport({ classe, periode, rapport, matiereUniquement = null }) {
  if (!classe.ecoles) classe.ecoles = {};
  if (typeof enrichirEcoleAvecLogo === "function") enrichirEcoleAvecLogo(classe.ecoles, classe.ecole_id);
  const ecole = classe.ecoles || {};
  const okLogo = await verifierLogoEcoleAvantAction(ecole);
  if (!okLogo) return;

  await executerAvecControleQuota(ecole, 1, async () => {
    afficherNotificationPdf(`⏳ Génération du rapport officiel...`, "chargement");
    try {
      await chargerJsPdf();
      const doc = creerInstanceJsPdf({ orientation: "portrait", unit: "mm", format: "a4" });
      dessinerLogoEtFiligranePdf(doc, ecole, { orientation: "portrait" });
      const stats = rapport.stats;
      const matieresStats = rapport.statsMatieres || [];

      const infosPersonnel = await getInfosPersonnelPdf(classe, ecole);
      const enseignantAffiche = infosPersonnel.enseignant;
      const directeurAffiche = infosPersonnel.directeur;

      // En-tête - Gauche
      doc.setFont("helvetica", "bold");
      doc.setFontSize(13);
      doc.setTextColor(0, 0, 0);
      doc.text((ecole.nom || "ÉTABLISSEMENT SCOLAIRE").toUpperCase(), 12, 14);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(0, 0, 0);
      const lieuTel = `${ecole.lieu ? "Lieu : " + ecole.lieu : ""}${ecole.telephone ? (ecole.lieu ? "  |  " : "") + "Tél : " + ecole.telephone : ""}`.trim();
      if (lieuTel) doc.text(lieuTel, 12, 19);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.text(`Direction : ${directeurAffiche}`, 12, 24);

      // En-tête - Droite
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(0, 0, 0);
      doc.text(`Année scolaire : ${classe.annee_scolaire || "-"}`, 198, 14, { align: "right" });
      doc.text(`Classe : ${classe.nom}`, 198, 19, { align: "right" });
      doc.text(matiereUniquement ? `Matière : ${matiereUniquement}` : `Titulaire : ${enseignantAffiche}`, 198, 24, { align: "right" });
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.text(`Période : ${periode}`, 198, 28.5, { align: "right" });

      // Titre
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(0, 0, 0);
      doc.text(matiereUniquement ? `RAPPORT DE L'ÉVALUATION — ${matiereUniquement.toUpperCase()}` : "RAPPORT OFFICIEL DE L'ÉVALUATION", 105, 34, { align: "center" });
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.text(matiereUniquement ? `Statistiques de la matière ${matiereUniquement}` : "Bilan statistique et pédagogique des résultats", 105, 39, { align: "center" });

      // 1. Synthèse des résultats par sexe
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(0, 0, 0);
      doc.text("1. SYNTHÈSE DES RÉSULTATS PAR SEXE", 12, 45);

      const estColRap = (typeof estCollege === "function" && estCollege(classe.niveau_base)) || (typeof estClasseEtendue === "function" && estClasseEtendue(classe.niveau_base));
      const libAdmisRap = (!estColRap && !matiereUniquement && Number(stats.totalMaxPoints || 0) > 0)
        ? `Admis (Total >= ${stats.seuil || 0} / ${stats.totalMaxPoints} pts)`
        : "Admis";
      const libAjournesRap = (!estColRap && !matiereUniquement && Number(stats.totalMaxPoints || 0) > 0)
        ? `Ajournés (Total < ${stats.seuil || 0} / ${stats.totalMaxPoints} pts)`
        : "Ajournés";

      appliquerAutoTable(doc, {
        startY: 48,
        margin: { left: 12, right: 12 },
        head: [["Désignation", "Garçons", "Filles", "Total Général"]],
        body: [
          ["Inscrits", stats.garcons, stats.filles, stats.totalInscrits],
          ["Ayant composé", stats.garconsComposants, stats.fillesComposantes, stats.composants],
          ["Absents / Non-composants", stats.garcons - stats.garconsComposants, stats.filles - stats.fillesComposantes, stats.totalInscrits - stats.composants],
          [libAdmisRap, stats.garconsAdmis, stats.fillesAdmis, stats.admis],
          [libAjournesRap, stats.garconsAjournes, stats.fillesAjournees, stats.ajournes],
          ["Taux de réussite", `${stats.pourcentageGarcons} %`, `${stats.pourcentageFilles} %`, `${stats.pourcentage} %`]
        ],
        theme: "grid",
        styles: { fontSize: 9, cellPadding: 2, halign: "center", textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.25, fillColor: [255, 255, 255] },
        alternateRowStyles: { fillColor: [255, 255, 255] },
        headStyles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: "bold", lineWidth: 0.35, lineColor: [0, 0, 0], fontSize: 9 },
        columnStyles: { 0: { halign: "left", fontStyle: "bold", cellWidth: 68, textColor: [0, 0, 0] } }
      });

      let yNext = doc.lastAutoTable.finalY + 8;

      // 2. Indicateurs clés
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(0, 0, 0);
      doc.text("2. INDICATEURS CLÉS DE PERFORMANCE", 12, yNext);

      const tauxPart = stats.totalInscrits > 0 ? ((stats.composants / stats.totalInscrits) * 100).toFixed(1) : 0;
      const ptForteValeur = stats.pointMax !== undefined ? stats.pointMax : (rapport.resultats?.[0]?.total ?? "-");
      const ptFaibleValeur = stats.pointMin !== undefined ? stats.pointMin : (rapport.resultats?.[rapport.resultats.length - 1]?.total ?? "-");
      const ptForteEleve = stats.elevePointMax || stats.eleveMax || "—";
      const ptFaibleEleve = stats.elevePointMin || stats.eleveMin || "—";
      const barTotal = stats.totalMaxPoints > 0 ? ` / ${stats.totalMaxPoints}` : "";
      const ptMoyenVal = stats.pointMoyen !== undefined ? stats.pointMoyen : "0.00";

      const bodyIndicateurs = matiereUniquement
        ? [
            [
              `Plus forte moyenne (${matiereUniquement}) : ${stats.moyenneMax} / 20 (${stats.eleveMax})`,
              `Plus faible moyenne (${matiereUniquement}) : ${stats.moyenneMin} / 20 (${stats.eleveMin})`
            ],
            [
              `Moyenne de la matière : ${stats.moyenneClasse} / 20`,
              `Taux de participation : ${tauxPart} %`
            ]
          ]
        : (!estColRap
            ? [
                [
                  `Plus fort point : ${ptForteValeur}${barTotal} (${ptForteEleve})`,
                  `Plus faible point : ${ptFaibleValeur}${barTotal} (${ptFaibleEleve})`
                ],
                [
                  `Point moyen de la classe : ${ptMoyenVal}${barTotal}`,
                  `Seuil d'admission (50%) : ${stats.seuil || 0}${barTotal}`
                ],
                [
                  `Taux de réussite : ${stats.pourcentage} % (${stats.admis}/${stats.composants})`,
                  `Taux de participation : ${tauxPart} % (${stats.composants}/${stats.totalInscrits})`
                ]
              ]
            : [
                [
                  `Plus fort point : ${ptForteValeur}${barTotal} (${ptForteEleve})`,
                  `Plus faible point : ${ptFaibleValeur}${barTotal} (${ptFaibleEleve})`
                ],
                [
                  `Plus forte moyenne : ${stats.moyenneMax} / 20 (${stats.eleveMax})`,
                  `Plus faible moyenne : ${stats.moyenneMin} / 20 (${stats.eleveMin})`
                ],
                [
                  `Moyenne générale de la classe : ${stats.moyenneClasse} / 20`,
                  `Taux de participation : ${tauxPart} %`
                ]
              ]);

      appliquerAutoTable(doc, {
        startY: yNext + 3,
        margin: { left: 12, right: 12 },
        body: bodyIndicateurs,
        theme: "grid",
        styles: { fontSize: 8.8, cellPadding: 1.9, halign: "left", textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.25, fillColor: [255, 255, 255] },
        alternateRowStyles: { fillColor: [255, 255, 255] }
      });

      yNext = doc.lastAutoTable.finalY + 8;

      // 3. Bilan par matière
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(0, 0, 0);
      doc.text(matiereUniquement ? `3. BILAN DE LA MATIÈRE (${matiereUniquement.toUpperCase()})` : "3. BILAN PAR MATIÈRE / DISCIPLINE", 12, yNext);

      const lignesMatieres = matieresStats.map(m => [
        m.matiere,
        estColRap ? 'Coeff. ' + m.coeff : '/' + m.maxNote,
        m.noteForte,
        m.noteFaible,
        m.moyenne,
        `${m.nbAdmis} / ${m.nbNotes}`,
        `${m.pourcentage} %`
      ]);

      appliquerAutoTable(doc, {
        startY: yNext + 3,
        margin: { left: 12, right: 12 },
        head: [["Matière", estColRap ? "Coeff." : "Barème", estColRap || matiereUniquement ? "Note Forte" : "Forte (pts)", estColRap || matiereUniquement ? "Note Faible" : "Faible (pts)", estColRap || matiereUniquement ? "Moyenne" : "Point moy.", "Admis", "% Réussite"]],
        body: lignesMatieres,
        theme: "grid",
        styles: { fontSize: 8.5, cellPadding: 2, halign: "center", textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.25, fillColor: [255, 255, 255] },
        alternateRowStyles: { fillColor: [255, 255, 255] },
        headStyles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: "bold", lineWidth: 0.35, lineColor: [0, 0, 0], fontSize: 8.5 },
        columnStyles: { 0: { halign: "left", fontStyle: "bold", cellWidth: 50, textColor: [0, 0, 0] } }
      });

      let ySign = doc.lastAutoTable.finalY + 10;
      if (ySign + 24 > 285) {
        doc.addPage();
        ySign = 20;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(0, 0, 0);
      doc.text(matiereUniquement ? `Enseignant(e) (${matiereUniquement})` : "Observations du Maître / Titulaire", 45, ySign, { align: "center" });
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.text(enseignantAffiche, 45, ySign + 6, { align: "center" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(0, 0, 0);
      doc.text("Visa de la Direction (Date et Cachet)", 165, ySign, { align: "center" });
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.text(directeurAffiche, 165, ySign + 6, { align: "center" });

      const suffixeMatiere = matiereUniquement ? `_${nettoyerNomFichier(matiereUniquement)}` : "";
      const nomFichier = `Rapport_Evaluation${suffixeMatiere}_${nettoyerNomFichier(classe.nom)}_${nettoyerNomFichier(periode)}.pdf`;
      appliquerFiligranePremierPlanPdf(doc, ecole, { orientation: "portrait" });
      sauvegarderDocumentPdf(doc, nomFichier);
      afficherNotificationPdf(`✅ <b>${nomFichier}</b> téléchargé avec succès !`, "succes");
    } catch (err) {
      console.error("Erreur rapport PDF :", err);
      afficherNotificationPdf(`❌ Erreur lors de la création du PDF : ${err.message || err}`, "erreur");
    }
  });
}

// -------------------------------------------------------------
// 4. DESSIN DU BULLETIN OFFICIEL (Collège modèle officiel + Primaire)
// -------------------------------------------------------------
function formaterVirgulePdf(val, decimals = 2) {
  if (val === undefined || val === null || val === "" || isNaN(Number(val))) return "-";
  return Number(val).toFixed(decimals).replace(".", ",");
}

function getTitreBulletinTrimestre(periode) {
  const p = String(periode || "").toUpperCase().trim();
  if (p === "COMPOSITION DU PREMIER TRIMESTRE") return "BULLETIN DE NOTES DU PREMIER TRIMESTRE";
  if (p === "COMPOSITION DU 2 EME TRIMESTRE") return "BULLETIN DE NOTES DU DEUXIÈME TRIMESTRE";
  if (p === "COMPOSITION DU TROISIEME TRIMESTRE") return "BULLETIN DE NOTES DU TROISIÈME TRIMESTRE";
  return `BULLETIN DE NOTES — ${p || "ÉVALUATION"}`;
}

function getTrimestreIndexDePeriode(periode) {
  const p = String(periode || "").toUpperCase().trim();
  if (p === "COMPOSITION DU PREMIER TRIMESTRE") return 1;
  if (p === "COMPOSITION DU 2 EME TRIMESTRE") return 2;
  if (p === "COMPOSITION DU TROISIEME TRIMESTRE") return 3;
  return 0;
}

async function chargerContexteBulletinCollegePdf({ classe, periode, eleves = null, rapport = null, effectifClasse = null }) {
  const ecole = classe?.ecoles || {};
  await preparerEcoleLogoPourPdf(ecole);
  await preparerEcoleSignaturePourPdf(ecole);
  const infosPersonnel = await getInfosPersonnelPdf(classe, ecole);

  let elevesListe = Array.isArray(eleves) && eleves.length > 0 ? eleves : null;
  if (!elevesListe && classe?.id && typeof listerEleves === "function") {
    try { elevesListe = await listerEleves(classe.id); } catch (_) { elevesListe = []; }
  }
  elevesListe = elevesListe || [];

  let rapportFinal = rapport;
  if (!rapportFinal && classe?.id && typeof supabaseClient !== "undefined") {
    try {
      const { data: nr } = await supabaseClient.from("notes")
        .select("eleve_id, matiere, type_note, valeur")
        .eq("classe_id", classe.id)
        .eq("periode", periode);
      rapportFinal = calculerRapportClasse(elevesListe, nr || [], classe.niveau_base, ecole);
    } catch (_) {}
  }

  const effectif = effectifClasse || elevesListe.length || rapportFinal?.stats?.totalInscrits || rapportFinal?.resultats?.length || 1;
  const statsClasse = rapportFinal?.stats || {
    moyenneMax: "0.00",
    moyenneMin: "0.00",
    moyenneClasse: "0.00"
  };

  // Moyennes des trimestres (pour T1 / T2 / T3 + Moyenne Annuelle + Rang Annuel)
  const trimIdx = getTrimestreIndexDePeriode(periode);
  const moyennesTrimestresParEleve = {}; // { eleveId: { t1, t2, t3, annuelle, rangAnnuel } }

  if (estCollege(classe?.niveau_base) && trimIdx > 0 && classe?.id && typeof supabaseClient !== "undefined") {
    const periodesACharger = [];
    if (trimIdx >= 2) periodesACharger.push({ idx: 1, nom: "COMPOSITION DU PREMIER TRIMESTRE" });
    if (trimIdx >= 3) periodesACharger.push({ idx: 2, nom: "COMPOSITION DU 2 EME TRIMESTRE" });

    const rapportsTrim = {};
    if (rapportFinal) rapportsTrim[trimIdx] = rapportFinal;

    for (const pt of periodesACharger) {
      try {
        const { data: notesT } = await supabaseClient.from("notes")
          .select("eleve_id, matiere, type_note, valeur")
          .eq("classe_id", classe.id)
          .eq("periode", pt.nom);
        if (Array.isArray(notesT) && notesT.length > 0) {
          rapportsTrim[pt.idx] = calculerRapportClasse(elevesListe, notesT, classe.niveau_base, ecole);
        }
      } catch (_) {}
    }

    elevesListe.forEach(el => {
      const r1 = rapportsTrim[1]?.resultats?.find(r => String(r.id) === String(el.id));
      const r2 = rapportsTrim[2]?.resultats?.find(r => String(r.id) === String(el.id));
      const r3 = rapportsTrim[3]?.resultats?.find(r => String(r.id) === String(el.id));
      const t1 = r1 ? r1.moyenneGenerale : null;
      const t2 = r2 ? r2.moyenneGenerale : null;
      const t3 = r3 ? r3.moyenneGenerale : null;
      let annuelle = null;
      if (trimIdx === 3) {
        const vals = [t1, t2, t3].filter(v => v !== null && !isNaN(v));
        if (vals.length > 0) {
          annuelle = vals.reduce((s, v) => s + v, 0) / vals.length;
        }
      }
      moyennesTrimestresParEleve[el.id] = { t1, t2, t3, annuelle, rangAnnuel: null, rangAnnuelLettre: "", sexe: el.sexe || "" };
    });

    if (trimIdx === 3) {
      const candidatsAnn = elevesListe
        .map(el => ({ id: el.id, nom: el.nom || "", ann: moyennesTrimestresParEleve[el.id]?.annuelle }))
        .filter(x => x.ann !== null && !isNaN(x.ann))
        .sort((a, b) => (b.ann - a.ann) || a.nom.localeCompare(b.nom));
      if (typeof attribuerRangsAvecExAequo === "function") {
        attribuerRangsAvecExAequo(
          candidatsAnn,
          (item) => item.ann,
          (item, rAnn, lettreAnn) => {
            if (moyennesTrimestresParEleve[item.id]) {
              moyennesTrimestresParEleve[item.id].rangAnnuel = rAnn;
              moyennesTrimestresParEleve[item.id].rangAnnuelLettre = lettreAnn;
            }
          }
        );
      } else {
        let rAnn = 1;
        candidatsAnn.forEach((item, idx) => {
          if (idx > 0 && Math.abs(item.ann - candidatsAnn[idx - 1].ann) > 0.0001) {
            rAnn = idx + 1;
          }
          if (moyennesTrimestresParEleve[item.id]) {
            moyennesTrimestresParEleve[item.id].rangAnnuel = rAnn;
            moyennesTrimestresParEleve[item.id].rangAnnuelLettre = "";
          }
        });
      }
    }
  }

  return {
    infosPersonnel,
    effectif,
    statsClasse,
    rapport: rapportFinal,
    moyennesTrimestresParEleve
  };
}

function dessinerPageBulletinCollege(doc, classe, periode, eleve, res, nbTotal, estNouvellePage = false, contexte = {}) {
  if (estNouvellePage) doc.addPage();

  if (!classe) classe = {};
  if (!classe.ecoles) classe.ecoles = {};
  if (typeof enrichirEcoleAvecLogo === "function") enrichirEcoleAvecLogo(classe.ecoles, classe.ecole_id);
  const ecole = classe.ecoles || {};
  if (!eleve) eleve = { nom: "Élève" };
  if (!res) res = {};
  if (!res.notes) res.notes = {};

  const infosPersonnel = contexte.infosPersonnel || {};
  const profsParMatiere = infosPersonnel.profsParMatiere || {};
  const nomTitulaire = infosPersonnel.enseignant
    || (typeof formaterTitulairesClasse === "function" ? formaterTitulairesClasse(classe, " / ") : "")
    || (classe.enseignant_nom ? `${classe.enseignant_titre || "M."} ${classe.enseignant_nom}` : "");
  const nomDirecteur = infosPersonnel.directeur || ecole.directeur_nom || "La Direction";
  const statsClasse = contexte.statsClasse || {
    moyenneMax: res.moyenneGenerale !== undefined ? Number(res.moyenneGenerale).toFixed(2) : "0.00",
    moyenneMin: res.moyenneGenerale !== undefined ? Number(res.moyenneGenerale).toFixed(2) : "0.00",
    moyenneClasse: res.moyenneGenerale !== undefined ? Number(res.moyenneGenerale).toFixed(2) : "0.00"
  };
  const effectif = contexte.effectif || nbTotal || 1;
  const trimData = (contexte.moyennesTrimestresParEleve && eleve.id)
    ? (contexte.moyennesTrimestresParEleve[eleve.id] || {})
    : {};
  const trimIdx = getTrimestreIndexDePeriode(periode);

  const infosEcole = typeof extraireInfosCompletesEcole === "function"
    ? extraireInfosCompletesEcole(ecole)
    : {
        nom: (typeof extraireNomEcole === "function" ? extraireNomEcole(ecole, "ÉTABLISSEMENT SCOLAIRE") : (ecole.nom || "ÉTABLISSEMENT SCOLAIRE")),
        pays: ecole.pays || "",
        region: ecole.region || "",
        dre: ecole.dre || "",
        iepp: ecole.iepp || "",
        devise: typeof extraireDevisePropre === "function" ? extraireDevisePropre(ecole.devise, "") : "",
        email: ecole.email || "",
        adresse: ecole.adresse || ecole.lieu || "",
        telephones: ecole.telephone || ""
      };

  // Cadre extérieur officiel de la page A4 (210 x 297 mm) — bordure extérieure bien large
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.9);
  doc.rect(4.5, 4.5, 201, 288);

  // ── 1. EN-TÊTE 3 COLONNES ÉQUILIBRÉ (Gauche : Ministère/Tutelles/Adresse | Centre : Logo | Droite : Pays/Tél/Email + Infos) ──
  doc.setTextColor(0, 0, 0);

  // Gauche (x = 42, largeur max = 73 mm)
  const leftCenterX = 42;
  const leftMaxW = 73;
  doc.setFont("times", "bold");
  doc.setFontSize(8.4);
  doc.text("MINISTERE DE L'EDUCATION", leftCenterX, 10.0, { align: "center" });
  doc.text("NATIONALE", leftCenterX, 13.4, { align: "center" });

  let yLeft = 17.2;
  doc.setFontSize(7.9);
  if (infosEcole.region) {
    const regLines = doc.splitTextToSize(infosEcole.region.toUpperCase(), leftMaxW);
    doc.text(regLines, leftCenterX, yLeft, { align: "center" });
    yLeft += regLines.length * 3.3 + 0.9;
  }

  const dreTxt = (infosEcole.dre || "DIRECTION REGIONALE DE L'EDUCATION").toUpperCase();
  const dreLines = doc.splitTextToSize(dreTxt, leftMaxW);
  doc.text(dreLines, leftCenterX, yLeft, { align: "center" });
  yLeft += dreLines.length * 3.3 + 0.9;

  const ieppBrut = (infosEcole.iepp || "INSPECTION DE L'ENSEIGNEMENT SECONDAIRE GENERAL").toUpperCase();
  const inspLines = doc.splitTextToSize(ieppBrut, leftMaxW);
  doc.text(inspLines, leftCenterX, yLeft, { align: "center" });
  yLeft += inspLines.length * 3.3 + 1.0;

  if (infosEcole.adresse) {
    doc.setFont("times", "bold");
    doc.setFontSize(7.7);
    const adrLines = doc.splitTextToSize(`Adresse : ${infosEcole.adresse}`, leftMaxW);
    doc.text(adrLines, leftCenterX, yLeft, { align: "center" });
    yLeft += adrLines.length * 3.2 + 0.8;
  }

  // Centre : Logo de l'établissement (proportions exactes conservées)
  const logo = recupererLogoOuSceauPdf(ecole);
  if (logo) {
    dessinerImagePdfSecurisee(doc, logo, 90, 7.5, 30, 26);
  }

  // Droite (x = 168.5, largeur max = 72 mm) : Pays + Devise nationale + Tél + Email + Mini-tableau
  const rightCenterX = 168.5;
  const rightMaxW = 72;
  const paysTxt = (infosEcole.pays || "REPUBLIQUE TOGOLAISE").toUpperCase();
  doc.setFont("times", "bold");
  doc.setFontSize(9);
  doc.text(paysTxt, rightCenterX, 10.0, { align: "center" });
  const paysW = doc.getTextWidth(paysTxt);
  doc.setLineWidth(0.28);
  doc.line(rightCenterX - paysW / 2, 10.7, rightCenterX + paysW / 2, 10.7);

  doc.setFont("times", "bold");
  doc.setFontSize(8.1);
  doc.text("Travail-Liberté-Patrie", rightCenterX, 14.0, { align: "center" });

  let yRight = 17.6;
  if (infosEcole.telephones) {
    doc.setFont("times", "bold");
    doc.setFontSize(7.7);
    const telLines = doc.splitTextToSize(`Tél : ${infosEcole.telephones}`, rightMaxW);
    doc.text(telLines, rightCenterX, yRight, { align: "center" });
    yRight += telLines.length * 3.1 + 0.7;
  }
  if (infosEcole.email) {
    doc.setFont("times", "bold");
    doc.setFontSize(7.7);
    const mailLines = doc.splitTextToSize(`Email : ${infosEcole.email}`, rightMaxW);
    doc.text(mailLines, rightCenterX, yRight, { align: "center" });
    yRight += mailLines.length * 3.1 + 0.9;
  }
  if (!infosEcole.telephones && !infosEcole.email) {
    yRight = 18.0;
  }

  const anneeScol = classe.annee_scolaire || (typeof anneeScolaireDeDate === "function" ? anneeScolaireDeDate(new Date()) : "2025-2026");
  const infoX = 137.5;
  const infoY = yRight;
  const infoW1 = 29;
  const infoW2 = 34;
  const infoH = 4.4;
  doc.setLineWidth(0.22);
  const infosDroite = [
    ["Année Scolaire", anneeScol, true],
    ["Effectif", String(effectif), true],
    ["Classe", classe.nom || "-", true]
  ];
  infosDroite.forEach(([lbl, val, boldVal], idx) => {
    const ry = infoY + idx * infoH;
    doc.rect(infoX, ry, infoW1, infoH);
    doc.rect(infoX + infoW1, ry, infoW2, infoH);
    doc.setFont("times", "bold");
    doc.setFontSize(8.2);
    doc.text(lbl, infoX + infoW1 / 2, ry + 3.15, { align: "center" });
    doc.setFont("times", boldVal ? "bold" : "normal");
    let fsInfoVal = 8.7;
    const valStr = String(val);
    doc.setFontSize(fsInfoVal);
    const wVal = doc.getTextWidth(valStr);
    if (wVal > infoW2 - 2) {
      fsInfoVal = Math.max(6.2, Number(((8.7 * (infoW2 - 2)) / wVal).toFixed(2)));
      doc.setFontSize(fsInfoVal);
    }
    doc.text(valStr, infoX + infoW1 + infoW2 / 2, ry + 3.15, { align: "center" });
  });
  doc.setLineWidth(0.5);
  doc.rect(infoX, infoY, infoW1 + infoW2, infosDroite.length * infoH);
  const yRightEnd = infoY + infosDroite.length * infoH;

  // ── 2. GRAND TITRE ÉCOLE (GRAND -> MINCE -> GRAND) + DEVISE + TITRE BULLETIN ──
  const yHeaderBottom = Math.max(yLeft - 0.5, yRightEnd, 34.5);
  const yNomEcole = yHeaderBottom + 10.0;

  const nomEcole = (infosEcole.nom || "ÉTABLISSEMENT SCOLAIRE").toUpperCase();
  const baseFsCollege = Array.from(nomEcole).length >= 16 ? 44 : 38;
  const resNomCol = dessinerNomEcoleMajestueuxPdf(doc, nomEcole, 105, yNomEcole, 196, baseFsCollege, 17, yHeaderBottom + 1.5);

  const deviseAffichee = infosEcole.devise || "Travail - Discipline - Succès";
  const yDevise = resNomCol.yBottom + 4.3;
  doc.setFont("times", "bold");
  doc.setFontSize(9.2);
  doc.text(deviseAffichee, 105, yDevise, { align: "center" });

  const titreBulletin = getTitreBulletinTrimestre(periode);
  const yTitre = yDevise + 4.7;
  doc.setFont("times", "bold");
  doc.setFontSize(11.2);
  doc.text(titreBulletin, 105, yTitre, { align: "center" });

  // ── 3. BANDEAU NOM DE L'ÉLÈVE + NOUVEAU / ANCIEN ──
  const tblX = 6.5;
  const tblW = 197;
  const barY = yTitre + 2.4;
  const barH = 9.8;
  const colProfX = tblX + 155; // 161.5 (aligné avec Nom des Professeurs = 24mm + Signature = 18mm)
  const colSignX = tblX + 179; // 185.5

  doc.setLineWidth(0.7);
  doc.rect(tblX, barY, tblW, barH);
  doc.setLineWidth(0.22);
  doc.line(colProfX, barY, colProfX, barY + barH);
  doc.line(colSignX, barY, colSignX, barY + barH);
  doc.line(colProfX, barY + barH / 2, tblX + tblW, barY + barH / 2);

  doc.setFont("times", "bold");
  doc.setFontSize(9.5);
  doc.text("Nom de l'élève :", tblX + 1.8, barY + 6.3);
  const nomEleveMaj = typeof formaterNomPrenomBulletin === "function"
    ? formaterNomPrenomBulletin(eleve)
    : String(eleve.nom || "");
  const nomEleveX = tblX + 31.5;
  const maxNomEleveW = colProfX - nomEleveX - 2;
  let fsNomEleve = 11.2;
  doc.setFontSize(fsNomEleve);
  if (doc.getTextWidth(nomEleveMaj) > maxNomEleveW) {
    fsNomEleve = Math.max(7.6, Number(((fsNomEleve * maxNomEleveW) / doc.getTextWidth(nomEleveMaj)).toFixed(2)));
    doc.setFontSize(fsNomEleve);
  }
  const lignesNomEleve = doc.splitTextToSize(nomEleveMaj, maxNomEleveW);
  if (lignesNomEleve.length > 1) {
    fsNomEleve = Math.min(fsNomEleve, 8.2);
    doc.setFontSize(fsNomEleve);
    const lNom2 = doc.splitTextToSize(nomEleveMaj, maxNomEleveW).slice(0, 2);
    doc.text(lNom2, nomEleveX, barY + 4.1, { lineHeightFactor: 1.15 });
  } else {
    doc.text(nomEleveMaj, nomEleveX, barY + 6.3);
  }

  const statutEleve = typeof getStatutScolaireEleve === "function" ? getStatutScolaireEleve(eleve) : "";
  const txtNouveau = statutEleve === "Nouveau" ? "OUI" : (statutEleve === "Ancien" ? "NON" : "-");
  const txtAncien = statutEleve === "Ancien" ? "OUI" : (statutEleve === "Nouveau" ? "NON" : "-");

  doc.setFont("times", "bold");
  doc.setFontSize(8.5);
  doc.text("Nouveau", colProfX + 12, barY + 3.5, { align: "center" });
  doc.text("Ancien", colSignX + 9, barY + 3.5, { align: "center" });
  doc.setFontSize(9);
  doc.text(txtNouveau, colProfX + 12, barY + 8.3, { align: "center" });
  doc.text(txtAncien, colSignX + 9, barY + 8.3, { align: "center" });

  // ── 4. TABLEAU DES NOTES PAR GROUPES DE DISCIPLINES ──
  // Indexer les détails des matières de l'élève par clé canonique
  const detailsParCle = {};
  const detailsSource = res.matieresDetails || {};
  Object.keys(detailsSource).forEach(mKey => {
    const cle = typeof normaliserCleMatiereBulletin === "function" ? normaliserCleMatiereBulletin(mKey) : mKey.toUpperCase().trim();
    detailsParCle[cle] = detailsSource[mKey];
  });

  // Fallback si res n'avait pas matieresDetails (cas ancien appel)
  if (Object.keys(detailsParCle).length === 0 && res.notes) {
    getMatieresNiveau(classe.niveau_base, ecole).forEach(mKey => {
      const rawN1 = res.notes[mKey + "_INTERROGATION"];
      const rawNd = res.notes[mKey + "_DEVOIR"];
      const rawNc = res.notes[mKey + "_COMPOSITION"];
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
      const coeff = getCoefficient(classe.niveau_base, mKey, ecole);
      const cle = typeof normaliserCleMatiereBulletin === "function" ? normaliserCleMatiereBulletin(mKey) : mKey.toUpperCase().trim();
      detailsParCle[cle] = { matiere: mKey, n1, nd, nc, moyClasse, moySur20, coeff, moyCoef: moySur20 * coeff, rang: null };
    });
  }

  const groupeLitteraire = [
    { cle: "FRANCAIS", label: "FRANÇAIS" },
    { cle: "ANGLAIS", label: "ANGLAIS" },
    { cle: "HISTO-GEO", label: "HISTO-GEO" },
    { cle: "ECM", label: "ECM" }
  ];
  const groupeScientifique = [
    { cle: "MATHS", label: "MATHS" },
    { cle: "PCT", label: "PCT" },
    { cle: "SVT", label: "SVT" }
  ];
  const groupeFacultative = [
    { cle: "EPS", label: "EPS" },
    { cle: "ART MENAGER", label: "ART MENAGER" },
    { cle: "MUSIQUE", label: "MUSIQUE" },
    { cle: "EWE", label: "EWE" }
  ];

  // Inclure Éducation Artistique ou toute matière supplémentaire composée dans les facultatives
  const clesDejaIncluses = new Set([...groupeLitteraire, ...groupeScientifique, ...groupeFacultative].map(x => x.cle));
  Object.keys(detailsParCle).forEach(cle => {
    if (!clesDejaIncluses.has(cle)) {
      groupeFacultative.push({ cle, label: detailsParCle[cle].matiere || cle });
      clesDejaIncluses.add(cle);
    }
  });

  const bodyRows = [];
  let totalCoeffsDefinitif = 0;
  let totalPointsDefinitif = 0;

  const ajouterGroupe = (items, libelleMoyenne) => {
    let sumCoef = 0;
    let sumMoyCoef = 0;

    items.forEach(item => {
      const det = detailsParCle[item.cle];
      const nomProf = profsParMatiere[item.cle] || "";
      if (det) {
        sumCoef += det.coeff;
        sumMoyCoef += det.moyCoef;
        const app = typeof getAppreciationCollege === "function" ? getAppreciationCollege(det.moySur20) : "-";
        const rangTxt = det.rang
          ? (typeof formatRangCollegeFr === "function"
              ? formatRangCollegeFr(det.rang, det.rangLettre || "", eleve.sexe || det.sexe || "")
              : formatRangFr(det.rang, det.rangLettre || "", eleve.sexe || det.sexe || ""))
          : "-";
        bodyRows.push([
          { content: item.label, styles: { halign: "left" } },
          formaterVirgulePdf(det.n1, 1),
          formaterVirgulePdf(det.nd, 1),
          formaterVirgulePdf(det.moyClasse, 1),
          formaterVirgulePdf(det.nc, 1),
          formaterVirgulePdf(det.moySur20, 2),
          String(det.coeff),
          formaterVirgulePdf(det.moyCoef, 2),
          rangTxt,
          app,
          nomProf,
          ""
        ]);
      } else {
        bodyRows.push([
          { content: item.label, styles: { halign: "left" } },
          "-", "-", "-", "-", "-", "-", "-", "-", "-", nomProf || "-", "-"
        ]);
      }
    });

    totalCoeffsDefinitif += sumCoef;
    totalPointsDefinitif += sumMoyCoef;

    // Ligne sous-total (coef + Moy. Coef)
    bodyRows.push([
      { content: "", colSpan: 6 },
      { content: sumCoef > 0 ? String(sumCoef) : "-", styles: { fontStyle: "bold", fontSize: 9.2 } },
      { content: sumCoef > 0 ? formaterVirgulePdf(sumMoyCoef, 2) : "-", styles: { fontStyle: "bold", fontSize: 9.2 } },
      { content: "", colSpan: 4 }
    ]);

    // Ligne Moyenne du groupe
    const moyGroupe = sumCoef > 0 ? (sumMoyCoef / sumCoef) : null;
    bodyRows.push([
      { content: libelleMoyenne + "  ", colSpan: 7, styles: { halign: "right", fontStyle: "bolditalic", fontSize: 9 } },
      { content: moyGroupe !== null ? formaterVirgulePdf(moyGroupe, 2) : "-", styles: { fontStyle: "bold", fontSize: 9.4 } },
      { content: "", colSpan: 4 }
    ]);
  };

  ajouterGroupe(groupeLitteraire, "Moyenne Littéraire:");
  ajouterGroupe(groupeScientifique, "Moyenne Scientifique:");
  ajouterGroupe(groupeFacultative, "Moyenne matière facultative:");

  // Ligne TOTAL DEFINITIF
  bodyRows.push([
    { content: "TOTAL DEFINITIF :", colSpan: 6, styles: { halign: "left", fontStyle: "bold", fontSize: 9.2 } },
    { content: totalCoeffsDefinitif > 0 ? String(totalCoeffsDefinitif) : "0", styles: { fontStyle: "bold", fontSize: 9.3 } },
    { content: formaterVirgulePdf(totalPointsDefinitif, 2), styles: { fontStyle: "bold", fontSize: 9.3 } },
    { content: "", colSpan: 4 }
  ]);

  const tableHead = [[
    "Discipline",
    "Note\n1",
    "Note\ndevoir",
    "Moy.\nclasse",
    "Note\nComp.",
    "Moy.\nsur 20",
    "coef",
    "Moy.\nCoef",
    "Rang",
    "Appréciation des\nprofesseurs",
    "Nom des\nProfesseurs",
    "Signature\ndes profs"
  ]];

  const colWidthsCol = {
    0: 28,
    1: 12,
    2: 13,
    3: 13,
    4: 13,
    5: 14.5,
    6: 9.5,
    7: 14.5,
    8: 14.5,
    9: 23.5,
    10: 23.5,
    11: 18
  };

  appliquerAutoTable(doc, {
    startY: barY + barH,
    tableWidth: tblW,
    margin: { left: tblX, right: 6.5 },
    head: tableHead,
    body: bodyRows,
    theme: "grid",
    styles: {
      font: "times",
      fontSize: 9.2,
      cellPadding: { top: 0.75, bottom: 0.75, left: 0.4, right: 0.4 },
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.22,
      halign: "center",
      valign: "middle",
      fillColor: [255, 255, 255],
      overflow: "linebreak",
      minCellHeight: 4.15
    },
    headStyles: {
      fillColor: [255, 255, 255],
      textColor: [0, 0, 0],
      fontStyle: "bold",
      fontSize: 8.3,
      halign: "center",
      valign: "middle",
      lineWidth: 0.3,
      lineColor: [0, 0, 0],
      cellPadding: { top: 0.9, bottom: 0.9, left: 0.4, right: 0.4 },
      overflow: "linebreak"
    },
    columnStyles: {
      0: { cellWidth: colWidthsCol[0], halign: "left", fontStyle: "bold", fontSize: 8.4 },
      1: { cellWidth: colWidthsCol[1], fontSize: 9.2 },
      2: { cellWidth: colWidthsCol[2], fontSize: 9.2 },
      3: { cellWidth: colWidthsCol[3], fontSize: 9.2 },
      4: { cellWidth: colWidthsCol[4], fontSize: 9.2 },
      5: { cellWidth: colWidthsCol[5], fontStyle: "bold", fontSize: 9.4 },
      6: { cellWidth: colWidthsCol[6], fontSize: 9.2 },
      7: { cellWidth: colWidthsCol[7], fontStyle: "bold", fontSize: 9.3 },
      8: { cellWidth: colWidthsCol[8], fontStyle: "bold", fontSize: 8.8 },
      9: { cellWidth: colWidthsCol[9], fontSize: 7.9 },
      10: { cellWidth: colWidthsCol[10], fontSize: 7.4 },
      11: { cellWidth: colWidthsCol[11] }
    },
    didParseCell: (data) => {
      if (data.section !== "body") return;
      const rawTxt = Array.isArray(data.cell.text) ? data.cell.text.join(" ") : String(data.cell.text || "");
      const len = rawTxt.trim().length;
      if (data.column.index === 0 && !data.cell.raw?.colSpan) {
        if (len > 26) data.cell.styles.fontSize = 6.2;
        else if (len > 17) data.cell.styles.fontSize = 7.1;
      } else if (data.column.index === 8) {
        if (len > 10) data.cell.styles.fontSize = 7.2;
        else if (len > 7) data.cell.styles.fontSize = 8.0;
      } else if (data.column.index === 9) {
        if (len > 22) data.cell.styles.fontSize = 6.2;
        else if (len > 14) data.cell.styles.fontSize = 7.0;
      } else if (data.column.index === 10) {
        if (len > 36) data.cell.styles.fontSize = 5.1;
        else if (len > 25) data.cell.styles.fontSize = 5.8;
        else if (len > 16) data.cell.styles.fontSize = 6.5;
      }
    }
  });

  // ── 5. LIGNE MOYENNE TRIMESTRIELLE / MOYENNE EN LETTRES / RANG ──
  const yAfterTable = doc.lastAutoTable ? doc.lastAutoTable.finalY : 178;
  // Bordure extérieure épaisse autour du tableau de notes (bords bien plus larges que le quadrillage intérieur)
  doc.setLineWidth(0.7);
  doc.rect(tblX, barY + barH, tblW, yAfterTable - (barY + barH));

  const moyTrim = totalCoeffsDefinitif > 0 ? (totalPointsDefinitif / totalCoeffsDefinitif) : (res.moyenneGenerale || 0);
  const moyEnLettres = typeof nombreEnLettresFr === "function" ? nombreEnLettresFr(moyTrim) : formaterVirgulePdf(moyTrim, 2);
  const rangEleveTxt = typeof formatRangCollegeFr === "function"
    ? formatRangCollegeFr(res.rang || 1, res.rangLettre || "", eleve.sexe || res.sexe || "")
    : formatRangFr(res.rang || 1, res.rangLettre || "", eleve.sexe || res.sexe || "");

  const recH = 10.2;
  doc.setLineWidth(0.7);
  doc.rect(tblX, yAfterTable, tblW, recH);
  doc.setLineWidth(0.22);

  doc.setFont("times", "bold");
  doc.setFontSize(9.5);
  doc.text("Moyenne trimestrielle :", tblX + 1.8, yAfterTable + 6.4);
  doc.setFontSize(11.8);
  doc.text(formaterVirgulePdf(moyTrim, 2), tblX + 43.5, yAfterTable + 6.4);

  doc.setFont("times", "bold");
  doc.setFontSize(8.4);
  doc.text("Moyenne en lettres :", tblX + 104, yAfterTable + 3.6, { align: "center" });
  doc.setFont("times", "bold");
  let fsMoyLet = 9.8;
  doc.setFontSize(fsMoyLet);
  const maxMoyLetW = 76;
  const wMoyLet = doc.getTextWidth(moyEnLettres);
  if (wMoyLet > maxMoyLetW) {
    fsMoyLet = Math.max(6.8, Number(((fsMoyLet * maxMoyLetW) / wMoyLet).toFixed(2)));
    doc.setFontSize(fsMoyLet);
  }
  doc.text(moyEnLettres, tblX + 104, yAfterTable + 8.1, { align: "center" });

  doc.setFont("times", "bold");
  doc.setFontSize(9.5);
  doc.text("Rang :", tblX + 157, yAfterTable + 6.4);
  doc.setFont("times", "bold");
  let fsRangEl = 11.2;
  doc.setFontSize(fsRangEl);
  if (doc.getTextWidth(rangEleveTxt) > 22) {
    fsRangEl = Math.max(8, Number(((fsRangEl * 22) / doc.getTextWidth(rangEleveTxt)).toFixed(2)));
    doc.setFontSize(fsRangEl);
  }
  doc.text(rangEleveTxt, tblX + 193, yAfterTable + 6.4, { align: "right" });

  // ── 6. SECTION BAS DE PAGE (positionnée STRICTEMENT sous le tableau, jamais chevauchée) ──
  const yBas = yAfterTable + recH + 3.0;
  const maxPageBottom = 285.0;
  const espaceDispoBas = maxPageBottom - yBas;
  const rowBH = espaceDispoBas >= 81 ? 4.55 : Math.max(3.15, Number(((espaceDispoBas - 22) / 12).toFixed(2)));
  const leftX = tblX;
  const leftW1 = 44;
  const leftW2 = 16;
  const lignesBasGauche = [
    ["Moy plus forte de la classe:", formaterVirgulePdf(statsClasse.moyenneMax, 2), true],
    ["Moy plus faible de la classe:", formaterVirgulePdf(statsClasse.moyenneMin, 2), true],
    ["Moy de la classe :", formaterVirgulePdf(statsClasse.moyenneClasse, 2), true],
    ["Tableau d'honneur :", "", false],
    ["Félicitation :", "", false],
    ["Encouragement :", "", false],
    ["Avertissement pour le travail :", "", false],
    ["Avertissement pour la discipline:", "", false],
    ["Blâme pour le travail :", "", false],
    ["Blâme pour la discipline :", "", false],
    ["Nombre de retard :", "", false],
    ["Nombre d'heures d'absences", "", false]
  ];

  doc.setLineWidth(0.22);
  lignesBasGauche.forEach(([lbl, val, boldVal], idx) => {
    const ry = yBas + idx * rowBH;
    doc.rect(leftX, ry, leftW1, rowBH);
    doc.rect(leftX + leftW1, ry, leftW2, rowBH);
    doc.setFont("times", boldVal ? "bold" : "normal");
    let fsLblG = rowBH < 3.8 ? 6.9 : 7.8;
    doc.setFontSize(fsLblG);
    if (doc.getTextWidth(lbl) > leftW1 - 1.8) {
      fsLblG = Math.max(6.0, Number(((fsLblG * (leftW1 - 1.8)) / doc.getTextWidth(lbl)).toFixed(2)));
      doc.setFontSize(fsLblG);
    }
    doc.text(lbl, leftX + 1, ry + rowBH * 0.72);
    if (val) {
      doc.setFont("times", boldVal ? "bold" : "normal");
      doc.setFontSize(rowBH < 3.8 ? 7.6 : 8.7);
      doc.text(val, leftX + leftW1 + leftW2 / 2, ry + rowBH * 0.72, { align: "center" });
    }
  });
  doc.setLineWidth(0.6);
  doc.rect(leftX, yBas, leftW1 + leftW2, lignesBasGauche.length * rowBH);
  doc.setLineWidth(0.22);

  const leftTableBottom = yBas + lignesBasGauche.length * rowBH;
  const rightAreaX = leftX + leftW1 + leftW2 + 5; // 71.5mm
  const rightAreaW = tblX + tblW - rightAreaX; // 132mm

  // 6B. Haut Droite : Tableau Trimestres centré horizontalement dans l'espace de droite
  const midW1 = 42;
  const midW2 = 34;
  const trimW = midW1 + midW2; // 76mm
  const midX = rightAreaX + (rightAreaW - trimW) / 2;
  const midRowH = Math.min(4.35, Number((rowBH * 0.96).toFixed(2)));

  const valT1 = trimIdx === 1 ? formaterVirgulePdf(moyTrim, 2) : (trimData.t1 !== null && trimData.t1 !== undefined ? formaterVirgulePdf(trimData.t1, 2) : "");
  const valT2 = trimIdx === 2 ? formaterVirgulePdf(moyTrim, 2) : (trimData.t2 !== null && trimData.t2 !== undefined ? formaterVirgulePdf(trimData.t2, 2) : "");
  const valT3 = trimIdx === 3 ? formaterVirgulePdf(moyTrim, 2) : (trimData.t3 !== null && trimData.t3 !== undefined ? formaterVirgulePdf(trimData.t3, 2) : "");
  const valAnn = (trimIdx === 3 && trimData.annuelle !== null && trimData.annuelle !== undefined) ? formaterVirgulePdf(trimData.annuelle, 2) : "";
  const valRangAnn = (trimIdx === 3 && trimData.rangAnnuel)
    ? formatRangCollegeFr(trimData.rangAnnuel, trimData.rangAnnuelLettre || "", eleve.sexe || trimData.sexe || "")
    : "";

  const lignesTrim = [
    ["Trimestre", "Moyenne", true],
    ["1 er Trimestre", valT1, false],
    ["2 ème Trimestre", valT2, false],
    ["3 ème Trimestre", valT3, false],
    ["Moyenne Annuelle", valAnn, false],
    ["Rang Annuel", valRangAnn, false]
  ];

  lignesTrim.forEach(([c1, c2, isHead], idx) => {
    const ry = yBas + idx * midRowH;
    doc.rect(midX, ry, midW1, midRowH);
    doc.rect(midX + midW1, ry, midW2, midRowH);
    doc.setFont("times", isHead || idx >= 4 ? "bold" : "normal");
    doc.setFontSize(midRowH < 3.8 ? 7.3 : (isHead ? 8.5 : 8.2));
    doc.text(c1, midX + midW1 / 2, ry + midRowH * 0.72, { align: "center" });
    doc.setFont("times", "bold");
    doc.setFontSize(midRowH < 3.8 ? 7.5 : (isHead ? 8.5 : 8.6));
    doc.text(c2, midX + midW1 + midW2 / 2, ry + midRowH * 0.72, { align: "center" });
  });

  doc.setLineWidth(0.55);
  doc.rect(midX, yBas, trimW, lignesTrim.length * midRowH);
  doc.setLineWidth(0.22);

  // 6C. Bas Droite (bien large, aligné au bas du bloc de gauche) : Cadre "Appréciation et décision du conseil des professeurs"
  const trimBottom = yBas + lignesTrim.length * midRowH;
  const boxX = rightAreaX;
  const boxW = rightAreaW;
  const boxY = trimBottom + 2.2;
  const boxH = Math.max(12, leftTableBottom - boxY);
  const boxCenter = boxX + boxW / 2;
  const headerBoxH = Math.min(6.8, boxH * 0.34);

  doc.setLineWidth(0.6);
  doc.rect(boxX, boxY, boxW, boxH);
  doc.setLineWidth(0.28);
  doc.line(boxX, boxY + headerBoxH, boxX + boxW, boxY + headerBoxH);

  doc.setFont("times", "bold");
  doc.setFontSize(headerBoxH < 5.8 ? 7.4 : 8.6);
  doc.text("APPRÉCIATION ET DÉCISION DU CONSEIL DES PROFESSEURS", boxCenter, boxY + headerBoxH * 0.7, { align: "center" });

  const moyPourConseil = (trimIdx === 3 && trimData.annuelle !== null && trimData.annuelle !== undefined)
    ? trimData.annuelle
    : moyTrim;
  const appGenerale = typeof getAppreciationTravailCollege === "function"
    ? getAppreciationTravailCollege(moyPourConseil)
    : `Travail ${typeof getAppreciationCollege === "function" ? getAppreciationCollege(moyPourConseil) : (res.mention || "Passable")}`;
  const decisionConseil = (trimIdx === 3 && typeof getDecisionConseilCollege === "function")
    ? getDecisionConseilCollege(moyPourConseil)
    : "";

  const innerH = boxH - headerBoxH;
  if (decisionConseil) {
    doc.setFont("times", "bold");
    doc.setFontSize(Math.min(11.5, innerH * 0.45));
    doc.text(doc.splitTextToSize(appGenerale, boxW - 4).slice(0, 1), boxCenter, boxY + headerBoxH + innerH * 0.4, { align: "center" });
    doc.setFont("times", "bold");
    doc.setFontSize(Math.min(10, innerH * 0.38));
    doc.text(doc.splitTextToSize(`Décision : ${decisionConseil}`, boxW - 4).slice(0, 1), boxCenter, boxY + headerBoxH + innerH * 0.78, { align: "center" });
  } else {
    doc.setFont("times", "bold");
    doc.setFontSize(Math.min(11.5, innerH * 0.55));
    doc.text(doc.splitTextToSize(appGenerale, boxW - 4).slice(0, 2), boxCenter, boxY + headerBoxH + innerH * 0.56, { align: "center" });
  }

  // ── 7. SIGNATURES, TAMPON & CODE QR EN BAS (jamais superposés au tableau) ──
  const ySign = Math.max(252.0, leftTableBottom + 3.0);
  const yFait = Math.min(284.2, Math.max(ySign + 21.5, 283.2));
  const yNomSign = Math.min(yFait - 3.6, ySign + 18.2);
  const sigZoneH = Math.max(11.0, Math.min(14.5, (yNomSign - 2.0) - (ySign + 1.0)));

  const ecrireNomSignPdf = (texte, cx, yBase, maxW) => {
    const t = String(texte || "").trim();
    if (!t) return;
    doc.setFont("times", "bold");
    let fs = 8.4;
    doc.setFontSize(fs);
    if (doc.getTextWidth(t) > maxW) {
      fs = Math.max(6.4, Number(((fs * maxW) / doc.getTextWidth(t)).toFixed(2)));
      doc.setFontSize(fs);
    }
    const lignes = doc.splitTextToSize(t, maxW).slice(0, 2);
    const yStart = lignes.length > 1 ? yBase - 2.4 : yBase;
    doc.text(lignes, cx, yStart, { align: "center", lineHeightFactor: 1.12 });
  };

  // Bas gauche : Titulaire(s)
  const leftSignCenter = 45;
  doc.setFont("times", "bold");
  doc.setFontSize(9.0);
  doc.text("Nom et Signature du Titulaire", leftSignCenter, ySign, { align: "center" });
  if (nomTitulaire && nomTitulaire !== "Enseignant non assigné") {
    ecrireNomSignPdf(nomTitulaire, leftSignCenter, yNomSign, 72);
  }

  // Bas milieu : Code QR de vérification complet du bulletin
  dessinerQrBulletinCentrePdf(doc, {
    classe,
    ecole,
    periode,
    eleve,
    res,
    nbTotal,
    effectif,
    nomDirecteur,
    nomTitulaire,
    moyTrim,
    rangTxt: rangEleveTxt,
    decisionTxt: decisionConseil || appGenerale,
    totalCoef: totalCoeffsDefinitif,
    totalPts: totalPointsDefinitif
  }, 105, ySign - 1.2, yFait - 1.6);

  // Bas droite : Directeur (Signature PNG centrée à taille raisonnable sous « Le Directeur »)
  const rightSignCenter = 162;
  doc.setFont("times", "bold");
  doc.setFontSize(9.1);
  doc.text("Le Directeur", rightSignCenter, ySign, { align: "center" });
  dessinerZoneSignatureDirecteurEtTamponPdf(doc, ecole, rightSignCenter - 24, ySign + 1.0, 48, sigZoneH);
  ecrireNomSignPdf(nomDirecteur, rightSignCenter, yNomSign, 78);

  // Date & lieu centrés en bas
  const lieuFait = ecole.lieu ? `Fait à ${ecole.lieu} le` : "Fait le";
  const dateFmt = new Date().toLocaleDateString("fr-FR");
  doc.setFont("times", "bold");
  doc.setFontSize(8.2);
  doc.text(`${lieuFait}  ${dateFmt}`, 105, yFait, { align: "center" });

  // ── 8. PIED DE PAGE OFFICIEL ──
  doc.setFont("times", "bolditalic");
  doc.setFontSize(7.6);
  doc.text("Toute reproduction ou falsification de ce bulletin est interdite — Aucune réclamation ne sera acceptée un (1) mois après sa remise", 105, 288.5, { align: "center" });
}

function dessinerPageBulletinEtendu(doc, classe, periode, eleve, res, nbTotal, estNouvellePage = false, contexte = {}) {
  if (estNouvellePage) doc.addPage();
  if (!classe) classe = {};
  if (!classe.ecoles) classe.ecoles = {};
  if (typeof enrichirEcoleAvecLogo === "function") enrichirEcoleAvecLogo(classe.ecoles, classe.ecole_id);
  const ecole = classe.ecoles || {};
  const decomp = typeof decomposerNiveauEtendu === "function" ? decomposerNiveauEtendu(classe?.niveau_base) : { type: "lycee_general", classe: classe?.niveau_base || "", serie: "" };
  const infoType = typeof getInfoTypeEtablissement === "function" ? getInfoTypeEtablissement(decomp.type) : { label: "Établissement" };
  const infosEcole = typeof extraireInfosCompletesEcole === "function"
    ? extraireInfosCompletesEcole(ecole)
    : {
        nom: ecole.nom || "ÉTABLISSEMENT",
        pays: ecole.pays || "",
        region: ecole.region || "",
        dre: ecole.dre || "",
        iepp: ecole.iepp || "",
        devise: typeof extraireDevisePropre === "function" ? extraireDevisePropre(ecole.devise, "") : "",
        email: ecole.email || "",
        adresse: ecole.adresse || ecole.lieu || "",
        telephones: ecole.telephone || ""
      };
  if (typeof dessinerLogoEtFiligranePdf === "function") dessinerLogoEtFiligranePdf(doc, ecole, { orientation: "portrait" });

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.5);
  doc.rect(8, 8, 194, 281);

  const logoExt = recupererLogoOuSceauPdf(ecole);
  if (logoExt) {
    dessinerImagePdfSecurisee(doc, logoExt, 93, 10.5, 24, 22);
  }

  doc.setTextColor(15, 23, 42);
  let yGExt = 14.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.6);
  const typeTxtExt = `${infoType.label}${decomp.serie ? " · Série/Filière : " + decomp.serie : ""}`;
  const lTypeExt = doc.splitTextToSize(typeTxtExt, 78).slice(0, 2);
  doc.text(lTypeExt, 12, yGExt);
  yGExt += lTypeExt.length * 3.3;
  const tutelleExt = [infosEcole.region, infosEcole.dre, infosEcole.iepp].filter(Boolean).join(" · ");
  if (tutelleExt) {
    const lTutExt = doc.splitTextToSize(tutelleExt, 78).slice(0, 2);
    doc.text(lTutExt, 12, yGExt);
    yGExt += lTutExt.length * 3.1;
  }
  if (infosEcole.adresse) {
    const lAdrExt = doc.splitTextToSize(`Adresse : ${infosEcole.adresse}`, 78).slice(0, 2);
    doc.text(lAdrExt, 12, yGExt);
    yGExt += lAdrExt.length * 3.1;
  }
  if (infosEcole.telephones) {
    doc.text(doc.splitTextToSize(`Tél : ${infosEcole.telephones}`, 78).slice(0, 1), 12, yGExt);
    yGExt += 3.1;
  }
  if (infosEcole.email) {
    doc.text(doc.splitTextToSize(`Email : ${infosEcole.email}`, 78).slice(0, 1), 12, yGExt);
    yGExt += 3.1;
  }

  let yDExt = 14.5;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.0);
  if (infosEcole.pays) {
    doc.text(String(infosEcole.pays).toUpperCase(), 198, yDExt, { align: "right" });
    yDExt += 3.6;
  }
  doc.setFontSize(8.2);
  doc.text(`Année : ${classe?.annee_scolaire || ""}`, 198, yDExt, { align: "right" });
  yDExt += 3.8;
  doc.text(`Classe : ${classe?.nom || ""}`, 198, yDExt, { align: "right" });
  yDExt += 3.8;
  doc.text(`Effectif : ${nbTotal || 1}`, 198, yDExt, { align: "right" });
  yDExt += 3.8;

  const yHeaderExt = Math.max(yGExt, yDExt, 32);
  const yNomExt = yHeaderExt + 7.5;
  const nomExtTxt = String(infosEcole.nom || "ÉTABLISSEMENT").toUpperCase();
  const baseFsExt = Array.from(nomExtTxt).length >= 16 ? 34 : 29;
  const resNomExt = dessinerNomEcoleMajestueuxPdf(doc, nomExtTxt, 105, yNomExt, 186, baseFsExt, 14, yHeaderExt + 1.2);
  let yApresNomExt = resNomExt.yBottom + 3.8;
  if (infosEcole.devise) {
    doc.setFont("times", "bolditalic");
    doc.setFontSize(8.6);
    doc.text(`« ${infosEcole.devise} »`, 105, yApresNomExt, { align: "center" });
    yApresNomExt += 4.2;
  }

  const yTitreExt = yApresNomExt + 0.6;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12.2);
  doc.text(`BULLETIN DE NOTES — ${String(periode || "").toUpperCase()}`, 105, yTitreExt, { align: "center" });

  const yBoxExt = yTitreExt + 3.8;
  const fmtV = (v, d = 2) => (v === undefined || v === null || v === "" || isNaN(Number(v))) ? "-" : Number(v).toFixed(d).replace(".", ",");
  const rangTxt = typeof formatRangFr === "function" ? formatRangFr(res, "", eleve?.sexe) : (res?.rang ? `${res.rang}e` : "-");
  doc.setFontSize(9.5);
  doc.rect(12, yBoxExt, 186, 10);
  const nomEleveExt = typeof formaterNomPrenomBulletin === "function"
    ? formaterNomPrenomBulletin({ nom: eleve?.nom || res?.nom || "", prenom: eleve?.prenom || res?.prenom || "" })
    : String(eleve?.nom || res?.nom || "");
  let fsNomExt = 9.5;
  doc.setFontSize(fsNomExt);
  if (doc.getTextWidth(`Élève : ${nomEleveExt}`) > 112) {
    fsNomExt = Math.max(6.8, Number(((fsNomExt * 112) / doc.getTextWidth(`Élève : ${nomEleveExt}`)).toFixed(2)));
    doc.setFontSize(fsNomExt);
  }
  doc.text(doc.splitTextToSize(`Élève : ${nomEleveExt}`, 112).slice(0, 2), 15, yBoxExt + 6.2);
  doc.setFontSize(9.2);
  doc.text(`Sexe : ${eleve?.sexe || res?.sexe || "-"}`, 132, yBoxExt + 6.2);
  doc.text(`Rang : ${rangTxt} / ${nbTotal || 1}`, 195, yBoxExt + 6.2, { align: "right" });

  const details = Object.values(res?.matieresDetails || {});
  const totalCoefMoy = details.filter(d => d.compte_moyenne !== false && d.coeff > 0).reduce((s, d) => s + Number(d.coeff || 0), 0);
  const totalPtsMoy = details.filter(d => d.compte_moyenne !== false && d.coeff > 0).reduce((s, d) => s + Number(d.moyCoef || 0), 0);

  const body = details.map(d => {
    const tags = [];
    if (d.obligatoire === false) tags.push("Fac.");
    if (d.compte_moyenne === false) tags.push("H.moy");
    if (d.compte_classement === false) tags.push("H.cl");
    const app = typeof getAppreciationCollege === "function" ? getAppreciationCollege(d.moySur20) : "-";
    const rMat = d.rang ? (typeof formatRangFr === "function" ? formatRangFr(d.rang, d.rangLettre || "", eleve?.sexe || d.sexe || "") : `${d.rang}e`) : "-";
    return [
      `${d.matiere}${tags.length ? " (" + tags.join(", ") + ")" : ""}`,
      String(d.type_matiere || "generale"),
      fmtV(d.n1, 1),
      fmtV(d.nd, 1),
      fmtV(d.tp, 1),
      fmtV(d.nc, 1),
      `${fmtV(d.moySur20, 2)} (/${d.note_max || 20})`,
      String(d.coeff),
      d.compte_moyenne !== false ? fmtV(d.moyCoef, 2) : "—",
      rMat,
      app
    ];
  });

  if (typeof doc.autoTable === "function") {
    doc.autoTable({
      startY: yBoxExt + 14,
      tableWidth: 186,
      margin: { left: 12, right: 12 },
      head: [["Matière / Module", "Type", "Interro", "Devoir", "TP", "Comp.", "Moy./20", "Coeff.", "Points", "Rang", "Appréciation"]],
      body: body.length ? body : [["Aucune note enregistrée pour cette période", "", "", "", "", "", "", "", "", "", ""]],
      foot: [["TOTAL (matières comptabilisées)", "", "", "", "", "", `${fmtV(res?.moyenneGenerale, 2)} / 20`, String(totalCoefMoy), fmtV(totalPtsMoy, 2), rangTxt, res?.mention || ""]],
      styles: { fontSize: 7.3, cellPadding: 1.5, lineColor: [30, 41, 59], lineWidth: 0.15, overflow: "linebreak", valign: "middle", halign: "center" },
      headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: "bold", overflow: "linebreak", halign: "center" },
      footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: "bold", overflow: "linebreak", halign: "center" },
      columnStyles: {
        0: { cellWidth: 42, halign: "left" },
        1: { cellWidth: 16 },
        2: { cellWidth: 12 },
        3: { cellWidth: 12 },
        4: { cellWidth: 11 },
        5: { cellWidth: 12 },
        6: { cellWidth: 18 },
        7: { cellWidth: 11 },
        8: { cellWidth: 14 },
        9: { cellWidth: 12 },
        10: { cellWidth: 26 }
      },
      didParseCell: (data) => {
        if (data.section !== "body") return;
        const txt = Array.isArray(data.cell.text) ? data.cell.text.join(" ") : String(data.cell.text || "");
        if (data.column.index === 0 && txt.length > 28) data.cell.styles.fontSize = 6.2;
        if (data.column.index === 10 && txt.length > 16) data.cell.styles.fontSize = 6.2;
      }
    });
  }

  const yFin = (doc.lastAutoTable?.finalY || 140) + 8;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.rect(12, yFin, 186, 12);
  doc.text(`Moyenne générale : ${fmtV(res?.moyenneGenerale, 2)} / 20`, 16, yFin + 7.5);
  doc.text(`Décision : ${res?.admis ? "Admis(e)" : "Ajourné(e)"}`, 95, yFin + 7.5);
  doc.text(`Mention : ${res?.mention || "—"}`, 194, yFin + 7.5, { align: "right" });

  const ySign = Math.max(yFin + 12, Math.min(250, yFin + 18));
  const yFaitExt = Math.min(281.5, Math.max(ySign + 23.5, 279.5));
  const yNomSignExt = Math.min(yFaitExt - 3.6, ySign + 18.8);
  const sigHExt = Math.max(11.5, Math.min(14.5, (yNomSignExt - 2.0) - (ySign + 1.0)));
  const nomTitExt = (typeof formaterTitulairesClasse === "function" ? formaterTitulairesClasse(classe, " / ") : "")
    || (classe?.enseignant_nom ? `${classe.enseignant_titre || "M."} ${classe.enseignant_nom}` : "");
  const nomDirExt = (contexte?.infosPersonnel?.directeur) || ecole?.directeur_nom || "La Direction";
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("Le Titulaire / Formateur", 45, ySign, { align: "center" });
  if (nomTitExt) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.8);
    doc.text(doc.splitTextToSize(nomTitExt, 68).slice(0, 2), 45, yNomSignExt, { align: "center" });
  }
  dessinerQrBulletinCentrePdf(doc, {
    classe, ecole, periode, eleve, res, nbTotal, effectif: nbTotal || 1,
    nomDirecteur: nomDirExt, nomTitulaire: nomTitExt,
    rangTxt, decisionTxt: res?.admis ? "Admis(e)" : "Ajourné(e)",
    totalCoef: totalCoefMoy, totalPts: totalPtsMoy
  }, 105, ySign - 1, yFaitExt - 2);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.1);
  doc.text("La Direction", 162, ySign, { align: "center" });
  dessinerZoneSignatureDirecteurEtTamponPdf(doc, ecole, 162 - 24, ySign + 1.0, 48, sigHExt);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.text(doc.splitTextToSize(nomDirExt, 72).slice(0, 2), 162, yNomSignExt, { align: "center" });
  const lieuFaitExt = ecole?.lieu ? `Fait à ${ecole.lieu} le` : "Fait le";
  doc.setFont("helvetica", "italic");
  doc.setFontSize(7.8);
  doc.text(`${lieuFaitExt} ${new Date().toLocaleDateString("fr-FR")}`, 105, yFaitExt, { align: "center" });
  doc.setFont("helvetica", "bolditalic");
  doc.setFontSize(7.2);
  doc.text("Toute reproduction ou falsification de ce bulletin est interdite — Aucune réclamation ne sera acceptée un (1) mois après sa remise", 105, 286.2, { align: "center" });
}

function dessinerPageBulletin(doc, classe, periode, eleve, res, nbTotal, estNouvellePage = false, contexte = {}) {
  if (classe && typeof estClasseEtendue === "function" && estClasseEtendue(classe.niveau_base)) {
    dessinerPageBulletinEtendu(doc, classe, periode, eleve, res, nbTotal, estNouvellePage, contexte);
    return;
  }
  if (classe && estCollege(classe.niveau_base)) {
    dessinerPageBulletinCollege(doc, classe, periode, eleve, res, nbTotal, estNouvellePage, contexte);
    return;
  }

  if (estNouvellePage) doc.addPage();

  if (!classe) classe = {};
  if (!classe.ecoles) classe.ecoles = {};
  if (typeof normaliserEcole === "function") classe.ecoles = normaliserEcole(classe.ecoles, classe.ecole_id) || classe.ecoles;
  if (typeof enrichirEcoleAvecLogo === "function") enrichirEcoleAvecLogo(classe.ecoles, classe.ecole_id);
  const ecole = classe.ecoles || {};
  const infosEcole = typeof extraireInfosCompletesEcole === "function"
    ? extraireInfosCompletesEcole(ecole)
    : {
        nom: (ecole.nom || "COMPLEXE SCOLAIRE"),
        pays: ecole.pays || "",
        region: ecole.region || "",
        dre: ecole.dre || "",
        iepp: ecole.iepp || "",
        devise: typeof extraireDevisePropre === "function" ? extraireDevisePropre(ecole.devise, "") : "",
        email: ecole.email || "",
        adresse: ecole.adresse || ecole.lieu || "",
        telephones: ecole.telephone || ""
      };
  dessinerLogoEtFiligranePdf(doc, ecole, { orientation: "portrait" });
  const matieres = getMatieresNiveau(classe.niveau_base, ecole);

  if (!eleve) eleve = { nom: "Élève" };
  if (!res) res = {};
  if (!res.notes) res.notes = {};

  // Cadre extérieur et intérieur officiel
  doc.setDrawColor(30, 41, 59);
  doc.setLineWidth(0.6);
  doc.rect(8, 8, 194, 281);
  doc.setLineWidth(0.2);
  doc.rect(9.5, 9.5, 191, 278);

  // En-tête officiel complet et équitable (Gauche : Ministère/Tutelles/Adresse | Centre : Logo | Droite : Pays/Contacts/Classe)
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.6);
  doc.text("MINISTÈRE DE L'ÉDUCATION NATIONALE", 47, 13, { align: "center" });
  let yG = 16.4;
  if (infosEcole.region) {
    const lReg = doc.splitTextToSize(infosEcole.region.toUpperCase(), 70);
    doc.text(lReg, 47, yG, { align: "center" });
    yG += lReg.length * 3.1;
  }
  if (infosEcole.dre) {
    const lDre = doc.splitTextToSize(infosEcole.dre.toUpperCase(), 70);
    doc.text(lDre, 47, yG, { align: "center" });
    yG += lDre.length * 3.1;
  }
  if (infosEcole.iepp) {
    const lIepp = doc.splitTextToSize(infosEcole.iepp.toUpperCase(), 70);
    doc.text(lIepp, 47, yG, { align: "center" });
    yG += lIepp.length * 3.1;
  }
  if (infosEcole.adresse) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.4);
    const lAdr = doc.splitTextToSize(`Adresse : ${infosEcole.adresse}`, 70);
    doc.text(lAdr, 47, yG, { align: "center" });
    yG += lAdr.length * 3.1;
  }

  let yD = 13;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.8);
  const paysPrim = (infosEcole.pays || "RÉPUBLIQUE TOGOLAISE").toUpperCase();
  doc.text(paysPrim, 163, yD, { align: "center" });
  yD += 3.2;
  doc.setFontSize(7.2);
  doc.text("Travail-Liberté-Patrie", 163, yD, { align: "center" });
  yD += 3.4;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.4);
  if (infosEcole.telephones) {
    const lTel = doc.splitTextToSize(`Tél : ${infosEcole.telephones}`, 70);
    doc.text(lTel, 163, yD, { align: "center" });
    yD += lTel.length * 3.0;
  }
  if (infosEcole.email) {
    const lMail = doc.splitTextToSize(`Email : ${infosEcole.email}`, 70);
    doc.text(lMail, 163, yD, { align: "center" });
    yD += lMail.length * 3.0;
  }
  doc.setFont("helvetica", "bold");
  doc.text(`Année scolaire : ${classe.annee_scolaire || "-"}  ·  Classe : ${classe.nom || "-"}`, 163, yD, { align: "center" });
  yD += 3.2;
  const titTxtPrim = (typeof formaterTitulairesClasse === "function" ? formaterTitulairesClasse(classe, " / ") : "")
    || (classe.enseignant_nom ? `${classe.enseignant_titre || "M."} ${classe.enseignant_nom}` : "");
  if (titTxtPrim) {
    doc.setFont("helvetica", "normal");
    doc.text(`Titulaire${titTxtPrim.includes(" / ") ? "s" : ""} : ${titTxtPrim}`, 163, yD, { align: "center" });
    yD += 3.2;
  }

  // Bandeau central complet de l'école (sous les 3 colonnes) avec typographie GRAND -> MINCE -> GRAND
  const yHeaderPrim = Math.max(yG, yD, 27.5);
  let yPrim = yHeaderPrim + 8.0;
  const nomPrim = (infosEcole.nom || "COMPLEXE SCOLAIRE").toUpperCase();
  const baseFsPrim = Array.from(nomPrim).length >= 16 ? 34 : 29;
  const resNomPrim = dessinerNomEcoleMajestueuxPdf(doc, nomPrim, 105, yPrim, 186, baseFsPrim, 14, yHeaderPrim + 1.2);
  yPrim = resNomPrim.yBottom + 4.0;

  if (infosEcole.devise) {
    doc.setFont("helvetica", "bolditalic");
    doc.setFontSize(8.4);
    doc.text(`« ${infosEcole.devise} »`, 105, yPrim, { align: "center" });
    yPrim += 4.0;
  }

  // Titre du Bulletin
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("BULLETIN DE NOTES", 105, yPrim + 1.2, { align: "center" });
  doc.setFont("helvetica", "italic");
  doc.setFontSize(9.2);
  doc.text(periode, 105, yPrim + 5.2, { align: "center" });

  // Cadre Infos Élève
  const yBoxEleve = yPrim + 7.6;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.25);
  doc.roundedRect(12, yBoxEleve, 186, 10, 1.5, 1.5, "FD");

  doc.setFont("helvetica", "bold");
  const nomElevePrim = typeof formaterNomPrenomBulletin === "function"
    ? formaterNomPrenomBulletin(eleve)
    : String(eleve.nom || "");
  const txtNomPrim = `Nom & Prénoms : ${nomElevePrim}`;
  let fsNomPrimEl = 9;
  doc.setFontSize(fsNomPrimEl);
  if (doc.getTextWidth(txtNomPrim) > 105) {
    fsNomPrimEl = Math.max(6.8, Number(((fsNomPrimEl * 105) / doc.getTextWidth(txtNomPrim)).toFixed(2)));
    doc.setFontSize(fsNomPrimEl);
  }
  doc.text(doc.splitTextToSize(txtNomPrim, 105).slice(0, 2), 16, yBoxEleve + 6.4);
  doc.setFontSize(9);
  doc.text(`Sexe : ${eleve.sexe || "-"}`, 125, yBoxEleve + 6.4);
  doc.text(`Effectif : ${nbTotal} élèves`, 165, yBoxEleve + 6.4);

  // Tableau des notes Primaire / Maternelle
  const tableHead = [["Matière d'évaluation", "Note obtenue", "Barème maximal"]];
  const tableBody = [];
  matieres.forEach(m => {
    const v = res.notes[m];
    if (v === undefined || v === null || v === "") return;
    tableBody.push([
      m,
      formaterNoteAffichage(v, 2),
      `/ ${getMaxNoteDefaut(classe.niveau_base, m, ecole)}`
    ]);
  });
  const colStyles = {
    0: { halign: "left", fontStyle: "bold", cellWidth: 106 },
    1: { halign: "center", fontStyle: "bold", cellWidth: 40 },
    2: { halign: "center", cellWidth: 40 }
  };

  appliquerAutoTable(doc, {
    startY: yBoxEleve + 13,
    tableWidth: 186,
    margin: { left: 12, right: 12 },
    head: tableHead,
    body: tableBody,
    theme: "grid",
    styles: {
      fontSize: 8.5,
      cellPadding: 2,
      textColor: [15, 23, 42],
      lineColor: [100, 116, 139],
      lineWidth: 0.15,
      valign: "middle",
      overflow: "linebreak"
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: "bold",
      halign: "center",
      lineWidth: 0.2,
      lineColor: [71, 85, 105],
      overflow: "linebreak"
    },
    columnStyles: colStyles,
    didParseCell: (data) => {
      if (data.section === "body" && data.column.index === 0) {
        const txt = Array.isArray(data.cell.text) ? data.cell.text.join(" ") : String(data.cell.text || "");
        if (txt.length > 48) data.cell.styles.fontSize = 7.2;
      }
    }
  });

  const finalY = doc.lastAutoTable ? doc.lastAutoTable.finalY : 170;

  // Cadre Récapitulatif
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.25);
  doc.roundedRect(12, finalY + 4, 186, 14, 1.5, 1.5, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  const txtTotal = `Total : ${formaterNoteAffichage(res.total, 2)} / ${res.totalMax || '—'} (${formaterNoteAffichage(res.pourcentage, 1)}%)`;
  doc.text(txtTotal, 16, finalY + 12.5);
  doc.text(`Moyenne : ${formaterNoteAffichage(res.moyenneGenerale, 2)} / 20`, 80, finalY + 12.5);
  doc.text(`Rang : ${formatRangFr(res.rang || 1, res.rangLettre || "", eleve.sexe || res.sexe || "")} sur ${nbTotal || 1}`, 130, finalY + 12.5);
  doc.text(`Mention : ${res.mention || "—"}`, 168, finalY + 12.5);

  // Cadre Décision
  doc.roundedRect(12, finalY + 21, 186, 9, 1.5, 1.5, "S");
  doc.setFontSize(9.5);
  const texteDecision = res.admis ? "DÉCISION DU CONSEIL : ADMIS(E)" : "DÉCISION DU CONSEIL : AJOURNÉ(E)";
  doc.text(texteDecision, 105, finalY + 27, { align: "center" });

  // Signatures + Code QR + espace tampon vierge
  const ySign = Math.max(finalY + 34, Math.min(finalY + 37, 250));
  const yFaitPrim = Math.min(280.8, Math.max(ySign + 23.5, 278.5));
  const yNomPrim = Math.min(yFaitPrim - 3.6, ySign + 18.8);
  const sigHPrim = Math.max(11.5, Math.min(14.5, (yNomPrim - 2.0) - (ySign + 1.0)));
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("L'Enseignant(e) Titulaire", 45, ySign, { align: "center" });
  const titTxtSign = (typeof formaterTitulairesClasse === "function" ? formaterTitulairesClasse(classe, " / ") : "")
    || (classe.enseignant_nom ? `${classe.enseignant_titre || "M."} ${classe.enseignant_nom}` : "");
  if (titTxtSign) {
    doc.setFont("helvetica", "normal");
    let fsTitP = 8;
    doc.setFontSize(fsTitP);
    if (doc.getTextWidth(titTxtSign) > 68) {
      fsTitP = Math.max(6.4, Number(((fsTitP * 68) / doc.getTextWidth(titTxtSign)).toFixed(2)));
      doc.setFontSize(fsTitP);
    }
    doc.text(doc.splitTextToSize(titTxtSign, 68).slice(0, 2), 45, yNomPrim, { align: "center" });
  }
  const nomDirPrim = (contexte?.infosPersonnel?.directeur) || ecole?.directeur_nom || "La Direction";
  dessinerQrBulletinCentrePdf(doc, {
    classe, ecole, periode, eleve, res, nbTotal, effectif: nbTotal || 1,
    nomDirecteur: nomDirPrim, nomTitulaire: titTxtSign,
    rangTxt: formatRangFr(res.rang || 1, res.rangLettre || "", eleve.sexe || res.sexe || ""),
    decisionTxt: res.admis ? "Admis(e)" : "Ajourné(e)"
  }, 105, ySign - 1, yFaitPrim - 2);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.1);
  doc.text("Le Chef d'Établissement", 162, ySign, { align: "center" });
  dessinerZoneSignatureDirecteurEtTamponPdf(doc, ecole, 162 - 24, ySign + 1.0, 48, sigHPrim);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.text(doc.splitTextToSize(nomDirPrim, 72).slice(0, 2), 162, yNomPrim, { align: "center" });
  const lieuFaitPrim = ecole.lieu ? `Fait à ${ecole.lieu} le` : "Fait le";
  doc.setFont("helvetica", "italic");
  doc.setFontSize(7.8);
  doc.text(`${lieuFaitPrim} ${new Date().toLocaleDateString("fr-FR")}`, 105, yFaitPrim, { align: "center" });
  doc.setFont("helvetica", "bolditalic");
  doc.setFontSize(7.2);
  doc.text("Toute reproduction ou falsification de ce bulletin est interdite — Aucune réclamation ne sera acceptée un (1) mois après sa remise", 105, 285.2, { align: "center" });
}

// -------------------------------------------------------------
// 5. TÉLÉCHARGER UN BULLETIN INDIVIDUEL (Format Portrait A4)
// -------------------------------------------------------------
async function telechargerPdfBulletin({ classe, periode, eleve, res, nbTotal, rapport = null, effectifClasse = null }) {
  if (!classe.ecoles) classe.ecoles = {};
  if (classe.ecole_id && typeof getEcoleById === "function") {
    try {
      const ecFull = await getEcoleById(classe.ecole_id);
      if (ecFull) classe.ecoles = { ...(classe.ecoles || {}), ...ecFull };
    } catch (_) {}
  }
  if (typeof normaliserEcole === "function") classe.ecoles = normaliserEcole(classe.ecoles, classe.ecole_id) || classe.ecoles;
  if (typeof enrichirEcoleAvecLogo === "function") enrichirEcoleAvecLogo(classe.ecoles, classe.ecole_id);
  if (typeof enrichirEcoleAvecSignature === "function") enrichirEcoleAvecSignature(classe.ecoles, classe.ecole_id);
  const ecole = classe.ecoles || {};
  const okLogo = await verifierLogoEcoleAvantAction(ecole);
  if (!okLogo) return;
  await preparerEcoleSignaturePourPdf(ecole);

  await executerAvecControleQuota(ecole, 1, async () => {
    afficherNotificationPdf(`⏳ Génération du bulletin de <b>${eleve.nom}</b>...`, "chargement");
    try {
      await chargerJsPdf();
      const contexte = estCollege(classe.niveau_base)
        ? await chargerContexteBulletinCollegePdf({ classe, periode, rapport, effectifClasse })
        : { infosPersonnel: await getInfosPersonnelPdf(classe, ecole) };
      const doc = creerInstanceJsPdf({ orientation: "portrait", unit: "mm", format: "a4" });
      dessinerPageBulletin(doc, classe, periode, eleve, res, nbTotal, false, contexte);
      const nomFichier = `Bulletin_${nettoyerNomFichier(eleve.nom)}_${nettoyerNomFichier(periode)}.pdf`;
      appliquerFiligranePremierPlanPdf(doc, ecole, { orientation: "portrait" });
      sauvegarderDocumentPdf(doc, nomFichier);
      afficherNotificationPdf(`✅ <b>${nomFichier}</b> téléchargé avec succès !`, "succes");
    } catch (err) {
      console.error("Erreur bulletin PDF :", err);
      afficherNotificationPdf(`❌ Erreur lors de la création du PDF : ${err.message || err}`, "erreur");
    }
  });
}

// -------------------------------------------------------------
// 6. TÉLÉCHARGER TOUS LES BULLETINS DE LA CLASSE (Multi-pages)
// -------------------------------------------------------------
async function telechargerPdfTousBulletins({ classe, periode, eleves, rapport }) {
  if (!classe.ecoles) classe.ecoles = {};
  if (classe.ecole_id && typeof getEcoleById === "function") {
    try {
      const ecFull = await getEcoleById(classe.ecole_id);
      if (ecFull) classe.ecoles = { ...(classe.ecoles || {}), ...ecFull };
    } catch (_) {}
  }
  if (typeof normaliserEcole === "function") classe.ecoles = normaliserEcole(classe.ecoles, classe.ecole_id) || classe.ecoles;
  if (typeof enrichirEcoleAvecLogo === "function") enrichirEcoleAvecLogo(classe.ecoles, classe.ecole_id);
  if (typeof enrichirEcoleAvecSignature === "function") enrichirEcoleAvecSignature(classe.ecoles, classe.ecole_id);
  const ecole = classe.ecoles || {};
  const okLogo = await verifierLogoEcoleAvantAction(ecole);
  if (!okLogo) return;
  await preparerEcoleSignaturePourPdf(ecole);

  const nbBulletins = rapport.resultats.length || 1;
  await executerAvecControleQuota(ecole, nbBulletins, async () => {
    afficherNotificationPdf(`⏳ Génération des ${rapport.resultats.length} bulletins de la classe...`, "chargement");
    try {
      await chargerJsPdf();
      const contexte = estCollege(classe.niveau_base)
        ? await chargerContexteBulletinCollegePdf({ classe, periode, eleves, rapport, effectifClasse: eleves?.length || rapport.resultats.length })
        : { infosPersonnel: await getInfosPersonnelPdf(classe, ecole) };
      const doc = creerInstanceJsPdf({ orientation: "portrait", unit: "mm", format: "a4" });

      rapport.resultats.forEach((res, idx) => {
        const eleve = eleves.find(e => e.id === res.id) || { nom: res.nom, sexe: res.sexe };
        dessinerPageBulletin(doc, classe, periode, eleve, res, rapport.resultats.length, idx > 0, contexte);
      });

      const nomFichier = `Bulletins_Complets_${nettoyerNomFichier(classe.nom)}_${nettoyerNomFichier(periode)}.pdf`;
      appliquerFiligranePremierPlanPdf(doc, ecole, { orientation: "portrait" });
      sauvegarderDocumentPdf(doc, nomFichier);
      afficherNotificationPdf(`✅ <b>${nomFichier}</b> (${rapport.resultats.length} bulletins) téléchargé avec succès !`, "succes");
    } catch (err) {
      console.error("Erreur téléchargement groupé des bulletins :", err);
      afficherNotificationPdf(`❌ Erreur lors de la création du PDF : ${err.message || err}`, "erreur");
    }
  });
}

// -------------------------------------------------------------
// 7. TÉLÉCHARGER LA LISTE OFFICIELLE DE LA CLASSE (Format Portrait A4)
// -------------------------------------------------------------
async function telechargerPdfListeClasse({ classe, eleves, ecole }) {
  if (!classe) classe = {};
  if (!classe.ecoles && ecole) classe.ecoles = ecole;
  if (typeof enrichirEcoleAvecLogo === "function") {
    enrichirEcoleAvecLogo(classe.ecoles || ecole, classe.ecole_id || ecole?.id);
  }
  const ecoleFinale = classe.ecoles || ecole || {};
  const okLogo = await verifierLogoEcoleAvantAction(ecoleFinale);
  if (!okLogo) return;

  await executerAvecControleQuota(ecoleFinale, 1, async () => {
    afficherNotificationPdf(`⏳ Génération de la liste officielle de la classe...`, "chargement");
    try {
      await chargerJsPdf();
      const doc = creerInstanceJsPdf({ orientation: "portrait", unit: "mm", format: "a4" });
      dessinerLogoEtFiligranePdf(doc, ecoleFinale, { orientation: "portrait" });

      const elevesTries = [...(eleves || [])].sort((a, b) => (a.nom || "").localeCompare(b.nom || ""));
      const filles = elevesTries.filter(e => e.sexe === "F").length;
      const garcons = elevesTries.filter(e => e.sexe === "M").length;
      const total = elevesTries.length;

      const infosPersonnel = await getInfosPersonnelPdf(classe, ecoleFinale);
      const enseignantAffiche = infosPersonnel.enseignant;
      const directeurAffiche = infosPersonnel.directeur;

      // 1. En-tête officiel - Partie Gauche (Établissement & Coordonnées)
      doc.setFont("helvetica", "bold");
      doc.setFontSize(13);
      doc.setTextColor(0, 0, 0);
      doc.text((ecoleFinale.nom || "ÉTABLISSEMENT SCOLAIRE").toUpperCase(), 12, 13);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(0, 0, 0);
      let yGauche = 18;
      const lieu = ecoleFinale.lieu ? `Lieu : ${ecoleFinale.lieu}` : "";
      const tel = ecoleFinale.telephone ? `Tél : ${ecoleFinale.telephone}` : "";
      const lieuTel = [lieu, tel].filter(Boolean).join("  |  ");
      if (lieuTel) {
        doc.text(lieuTel, 12, yGauche);
        yGauche += 4.5;
      }
      if (ecoleFinale.email || ecoleFinale.boite_postale) {
        const contactSup = [ecoleFinale.email ? `Email : ${ecoleFinale.email}` : "", ecoleFinale.boite_postale ? `BP : ${ecoleFinale.boite_postale}` : ""].filter(Boolean).join("  |  ");
        doc.text(contactSup, 12, yGauche);
        yGauche += 4.5;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(0, 0, 0);
      doc.text(`Direction : ${directeurAffiche}`, 12, yGauche);

      // 2. En-tête officiel - Partie Droite (Classe, Année, Maître titulaire & Effectif)
      const annee = classe.annee_scolaire || (typeof anneeScolaireDeDate === "function" ? anneeScolaireDeDate(new Date()) : "2025-2026");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(0, 0, 0);
      doc.text(`Année scolaire : ${annee}`, 198, 13, { align: "right" });
      doc.text(`Classe : ${classe.nom || "Classe"}`, 198, 17.5, { align: "right" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(0, 0, 0);
      doc.text(`Maître/Titulaire : ${enseignantAffiche}`, 198, 22, { align: "right" });

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(0, 0, 0);
      doc.text(`Effectif : ${total} élèves (F: ${filles} · G: ${garcons})`, 198, 26.5, { align: "right" });

      // Ligne séparatrice noire nette
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.4);
      doc.line(12, 29.5, 198, 29.5);

      // 3. Titre du document
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(0, 0, 0);
      doc.text("LISTE OFFICIELLE DES ÉLÈVES", 105, 36, { align: "center" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(0, 0, 0);
      const niveauTexte = (classe.niveau || classe.niveau_base || "").trim();
      const nomClasseTexte = (classe.nom || "Classe").trim();
      const cycleNiveau = (niveauTexte && niveauTexte.toUpperCase() !== nomClasseTexte.toUpperCase()) ? ` (NIVEAU : ${niveauTexte.toUpperCase()})` : "";
      doc.text(`CLASSE : ${nomClasseTexte.toUpperCase()}${cycleNiveau}`, 105, 41, { align: "center" });

      // 4. Construction du tableau avec autoTable (lignes noires, fond blanc pour impression papier)
      const colonnes = [
        { header: "N°", dataKey: "num" },
        { header: "Matricule", dataKey: "code" },
        { header: "Nom & Prénoms de l'Élève", dataKey: "nom" },
        { header: "Sexe", dataKey: "sexe" },
        { header: "Date de Naiss.", dataKey: "date_naiss" },
        { header: "Parent / Tuteur & Contact", dataKey: "parent" }
      ];

      const corps = elevesTries.map((el, idx) => {
        let parentInfo = el.parent_nom || el.tuteur_nom || "";
        const telParent = el.parent_numero || el.tuteur_numero || "";
        if (parentInfo && telParent) {
          parentInfo += ` (${telParent})`;
        } else if (telParent) {
          parentInfo = telParent;
        }

        let dateNaiss = el.date_naissance || "";
        if (dateNaiss && dateNaiss.includes("-")) {
          const parts = dateNaiss.split("-");
          if (parts.length === 3) {
            dateNaiss = `${parts[2]}/${parts[1]}/${parts[0]}`;
          }
        }

        return {
          num: idx + 1,
          code: el.code || el.numero_eleve || `ELV-${String(idx + 1).padStart(3, "0")}`,
          nom: (el.nom || "").trim(),
          sexe: el.sexe || "-",
          date_naiss: dateNaiss || "—",
          parent: parentInfo || "—"
        };
      });

      appliquerAutoTable(doc, {
        columns: colonnes,
        body: corps,
        startY: 45,
        margin: { left: 12, right: 12, top: 45, bottom: 28 },
        theme: "grid",
        styles: {
          fontSize: 8.5,
          font: "helvetica",
          cellPadding: { top: 2.2, bottom: 2.2, left: 2.5, right: 2.5 },
          lineColor: [0, 0, 0],
          lineWidth: 0.25,
          textColor: [0, 0, 0],
          fillColor: [255, 255, 255],
          overflow: "linebreak"
        },
        headStyles: {
          fillColor: [255, 255, 255],
          textColor: [0, 0, 0],
          fontStyle: "bold",
          fontSize: 8.5,
          halign: "center",
          valign: "middle",
          minCellHeight: 8,
          lineColor: [0, 0, 0],
          lineWidth: 0.35
        },
        bodyStyles: {
          fillColor: [255, 255, 255],
          textColor: [0, 0, 0],
          lineColor: [0, 0, 0],
          lineWidth: 0.25
        },
        columnStyles: {
          num: { halign: "center", cellWidth: 10 },
          code: { halign: "center", cellWidth: 26, fontStyle: "bold", fontSize: 8 },
          nom: { halign: "left", cellWidth: 72, fontStyle: "bold" },
          sexe: { halign: "center", cellWidth: 14 },
          date_naiss: { halign: "center", cellWidth: 26, fontSize: 8 },
          parent: { halign: "left", cellWidth: 38, fontSize: 8 }
        },
        alternateRowStyles: {
          fillColor: [255, 255, 255]
        },
        didDrawPage: (data) => {
          const pageCount = doc.internal.getNumberOfPages();
          const pageCurrent = data.pageNumber;
          doc.setFont("helvetica", "normal");
          doc.setFontSize(8);
          doc.setTextColor(0, 0, 0);
          const dateImpression = new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
          doc.text(`Édité le ${dateImpression} · SAH Gestion Scolaire`, 12, 290);
          doc.text(`Page ${pageCurrent} / ${pageCount}`, 198, 290, { align: "right" });
        }
      });

      // 5. Bloc de récapitulatif et signatures sur la dernière page
      let finalY = doc.lastAutoTable ? doc.lastAutoTable.finalY + 4 : 220;
      if (finalY > 245) {
        doc.addPage();
        dessinerLogoEtFiligranePdf(doc, ecoleFinale, { orientation: "portrait" });
        finalY = 20;
      }

      // Synthèse effectif (Cadre noir sans fond pour impression papier propre)
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.3);
      doc.rect(12, finalY, 186, 7.5, "D");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(0, 0, 0);
      doc.text(`RÉCAPITULATIF :  Total Inscrits : ${total} élèves   |   Filles : ${filles}   |   Garçons : ${garcons}`, 105, finalY + 5, { align: "center" });

      finalY += 12;
      const dateEdition = new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
      const lieuFait = ecoleFinale.lieu ? `Fait à ${ecoleFinale.lieu}` : "Fait";
      doc.setFont("helvetica", "italic");
      doc.setFontSize(9);
      doc.setTextColor(0, 0, 0);
      doc.text(`${lieuFait}, le ${dateEdition}`, 198, finalY, { align: "right" });

      finalY += 5;
      // Signatures
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(0, 0, 0);
      doc.text("Le Maître / Titulaire de la classe", 40, finalY, { align: "center" });
      doc.text("Le Chef d'Établissement / Direction", 160, finalY, { align: "center" });

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(0, 0, 0);
      doc.text(`(${enseignantAffiche})`, 40, finalY + 4.5, { align: "center" });
      doc.text(`(${directeurAffiche})`, 160, finalY + 4.5, { align: "center" });

      const nomFichier = `Liste_Eleves_${nettoyerNomFichier(classe.nom)}_${nettoyerNomFichier(ecoleFinale.nom || "Ecole")}.pdf`;
      appliquerFiligranePremierPlanPdf(doc, ecoleFinale, { orientation: "portrait" });
      sauvegarderDocumentPdf(doc, nomFichier);
      afficherNotificationPdf(`✅ <b>${nomFichier}</b> téléchargé avec succès !`, "succes");
    } catch (err) {
      console.error("Erreur téléchargement liste élèves :", err);
      afficherNotificationPdf(`❌ Erreur lors de la création du PDF : ${err.message || err}`, "erreur");
    }
  });
}

/**
 * Génère et télécharge directement le coupon d'accès d'un compte personnel en PDF
 */
async function telechargerPdfCouponAcces(coupon, ecole = null) {
  try {
    afficherNotificationPdf("⏳ Préparation du coupon d'accès en PDF...", "info");
    await chargerJsPdf();

    const ecoleFinale = ecole
      ? (typeof normaliserEcole === "function" ? normaliserEcole(ecole, ecole.id) : { ...ecole })
      : { nom: coupon?.ecoleNom || "ÉTABLISSEMENT SCOLAIRE", lieu: coupon?.ecoleLieu || "", tel: coupon?.ecoleTel || "" };

    const logoData = await preparerEcoleLogoPourPdf(ecoleFinale);

    const doc = creerInstanceJsPdf({ orientation: "portrait", unit: "mm", format: "a4" });
    const nomEcole = (typeof extraireNomEcole === "function" ? extraireNomEcole(ecoleFinale, "ÉTABLISSEMENT SCOLAIRE") : (ecoleFinale.nom || "ÉTABLISSEMENT SCOLAIRE")).toUpperCase();
    const lieuEcole = [ecoleFinale.lieu, ecoleFinale.tel].filter(Boolean).join(" • ");

    const matieresListe = typeof parserMatieresProfil === "function"
      ? parserMatieresProfil(coupon?.matiere)
      : (coupon?.matiere ? String(coupon.matiere).split(",").map(s => s.trim()).filter(Boolean) : []);
    const matiereLibelle = matieresListe.length ? matieresListe.join(", ") : "";
    const cleRecup = String(coupon?.cleRecuperation || "").trim();

    // Cadre principal du coupon (carte centrée, élégante et imprimable)
    const x = 18;
    const y = 20;
    const w = 174;
    const h = 152 + (matiereLibelle ? 9 : 0) + (cleRecup ? 10 : 0);

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.7);
    doc.roundedRect(x, y, w, h, 3, 3, "FD");

    // Bandeau supérieur bleu nuit
    doc.setFillColor(15, 23, 42);
    doc.roundedRect(x, y, w, 28, 3, 3, "F");
    doc.rect(x, y + 18, w, 10, "F");

    if (logoData) {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(x + 6, y + 4, 20, 20, 2, 2, "F");
      dessinerImagePdfSecurisee(doc, logoData, x + 7, y + 5, 18, 18);
    }

    const textStartX = logoData ? x + 31 : x + 8;
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(nomEcole, textStartX, y + 11, { maxWidth: w - (textStartX - x) - 8 });

    if (lieuEcole) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(203, 213, 225);
      doc.text(lieuEcole, textStartX, y + 17, { maxWidth: w - (textStartX - x) - 8 });
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(251, 191, 36);
    doc.text("COUPON D'ACCÈS PERSONNEL", textStartX, y + 24);

    // Corps des informations du compte
    const roleMap = {
      enseignant: "Enseignant(e)",
      secretaire: "Secrétaire",
      directeur: "Directeur / Directrice",
      super_admin: "Administrateur"
    };
    const roleLibelle = roleMap[coupon?.role] || coupon?.role || "Personnel";

    const lignes = [
      ["Nom complet", coupon?.nom || "—"],
      ["Fonction / Rôle", roleLibelle],
      ["Classe assignée", coupon?.classe || "Non assignée"]
    ];
    if (matiereLibelle) {
      lignes.push(["Matière(s) assignée(s)", matiereLibelle]);
    }
    lignes.push(["Identifiant de connexion", coupon?.identifiant || "—"]);
    lignes.push(["Mot de passe initial", coupon?.motDePasse || "—"]);
    if (cleRecup) {
      lignes.push(["Clé de récupération", cleRecup]);
    }
    if (coupon?.lienConnexion) {
      lignes.push(["Adresse de connexion", coupon.lienConnexion]);
    }

    appliquerAutoTable(doc, {
      startY: y + 34,
      margin: { left: x + 8, right: 210 - (x + w - 8) },
      theme: "grid",
      head: [],
      body: lignes,
      styles: {
        fontSize: 10,
        cellPadding: 3.5,
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
        lineWidth: 0.25,
        valign: "middle"
      },
      columnStyles: {
        0: { cellWidth: 52, fontStyle: "bold", fillColor: [248, 250, 252], textColor: [71, 85, 105] },
        1: { fontStyle: "bold", fillColor: [255, 255, 255] }
      },
      didParseCell: (data) => {
        const lbl = lignes[data.row.index]?.[0];
        if (data.column.index === 1 && (lbl === "Identifiant de connexion" || lbl === "Mot de passe initial")) {
          data.cell.styles.fillColor = [254, 249, 195];
          data.cell.styles.textColor = [15, 23, 42];
          data.cell.styles.fontSize = 11;
        }
        if (data.column.index === 1 && lbl === "Clé de récupération") {
          data.cell.styles.fillColor = [236, 253, 245];
          data.cell.styles.textColor = [6, 95, 70];
          data.cell.styles.fontSize = 10.5;
        }
      }
    });

    const finTableauY = (doc.lastAutoTable ? doc.lastAutoTable.finalY : y + 115) + 7;

    // Note de consigne en bas du coupon
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(217, 119, 6);
    doc.setLineWidth(0.35);
    doc.roundedRect(x + 8, finTableauY, w - 16, 20, 2, 2, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(180, 83, 9);
    doc.text("Instructions de première connexion & récupération :", x + 12, finTableauY + 5.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `Sélectionnez "${nomEcole}" sur la page de connexion avec votre identifiant et mot de passe. Conservez précieusement votre clé de récupération personnelle.`,
      x + 12,
      finTableauY + 10.5,
      { maxWidth: w - 24 }
    );

    // Date de délivrance
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Coupon généré le ${new Date().toLocaleDateString("fr-FR")}`, x + w - 8, y + h - 4, { align: "right" });

    const nomFichier = `Coupon_Acces_${nettoyerNomFichier(coupon?.nom || coupon?.identifiant || "Compte")}.pdf`;
    appliquerFiligranePremierPlanPdf(doc, ecoleFinale, {
      orientation: "portrait",
      centerX: x + w / 2,
      centerY: y + 28 + (h - 28) / 2,
      maxWidth: 118,
      maxHeight: 118,
      opacity: 0.12
    });
    const resSave = sauvegarderDocumentPdf(doc, nomFichier);
    afficherNotificationPdf(`✅ <b>${nomFichier}</b> téléchargé avec succès !`, "succes");
    return resSave;
  } catch (err) {
    console.error("Erreur téléchargement coupon accès PDF :", err);
    afficherNotificationPdf(`❌ Erreur lors de la création du coupon PDF : ${err.message || err}`, "erreur");
    throw err;
  }
}

// -------------------------------------------------------------
// 8. RAPPORT GÉNÉRAL MULTI-CLASSES DE L'ÉCOLE (Format Portrait A4)
// -------------------------------------------------------------
function trierClassesLogiquePdf(classes) {
  const ordre = [
    "MATERNELLE 1", "MATERNELLE 2", "MATERNELLE", "CI", "CP1", "CP2",
    "CE1", "CE2", "CM1", "CM2",
    "6 EME", "6EME", "6ÈME",
    "5 EME", "5EME", "5ÈME",
    "4 EME", "4EME", "4ÈME",
    "3 EME", "3EME", "3ÈME"
  ];
  const score = (c) => {
    const niv = String(c?.niveau_base || c?.nom || "").toUpperCase().replace(/\s+/g, " ").trim();
    const idx = ordre.findIndex(o => niv === o || niv.startsWith(o + " ") || niv.startsWith(o));
    return idx === -1 ? 999 : idx;
  };
  return [...(classes || [])].sort((a, b) => {
    const d = score(a) - score(b);
    if (d !== 0) return d;
    return String(a?.nom || "").localeCompare(String(b?.nom || ""), "fr");
  });
}

function calculerSyntheseRapportGeneral({ ecole, periode, classes = [], eleves = [], notes = [] }) {
  const ecoleId = ecole?.id ? String(ecole.id) : null;
  const vusClasses = new Set();
  const classesUniques = (classes || []).filter(c => {
    if (!c || !c.id) return false;
    if (ecoleId && c.ecole_id && String(c.ecole_id) !== ecoleId) return false;
    const cid = String(c.id);
    if (vusClasses.has(cid)) return false;
    vusClasses.add(cid);
    return true;
  });
  const classesEcole = trierClassesLogiquePdf(classesUniques);
  const classIdsSet = new Set(classesEcole.map(c => String(c.id)));
  const periodeNorm = String(periode || "").trim();

  // Filtrage strict par les classes de l'école (cohérent à 100% avec les vues individuelles par classe)
  const elevesEcole = (eleves || []).filter(e => e && classIdsSet.has(String(e.classe_id)));
  const notesEcole = (notes || []).filter(n => {
    if (!n || !classIdsSet.has(String(n.classe_id))) return false;
    if (periodeNorm && n.periode && String(n.periode).trim() !== periodeNorm) return false;
    return true;
  });

  const classesData = [];
  let nbClassesPrimaire = 0;
  let nbClassesCollege = 0;
  const baremesPrimaireSet = new Set();

  const totaux = {
    nbClasses: classesEcole.length,
    nbClassesEvaluees: 0,
    estToutPrimaire: false,
    estToutCollege: false,
    garcons: 0,
    filles: 0,
    totalInscrits: 0,
    garconsComposants: 0,
    fillesComposantes: 0,
    composants: 0,
    absents: 0,
    garconsAdmis: 0,
    fillesAdmis: 0,
    admis: 0,
    garconsAjournes: 0,
    fillesAjournees: 0,
    ajournes: 0,
    sommeMoyennesPonderees: 0,
    totalPointsObtenus: 0,
    totalPointsMaxPossibles: 0,
    tauxPointsEcole: "0.00",
    pointMoyenEcole: null,
    baremeCommunPrimaire: null,
    pourcentage: "0.00",
    pourcentageGarcons: "0.00",
    pourcentageFilles: "0.00",
    moyenneGeneraleEcole: "0.00",
    tauxParticipation: "0.0",
    meilleureClasse: null,
    meilleurEleve: null,
    meilleursEleves: [],
    plusFaibleEleve: null
  };
  const tousElevesEvalues = [];

  classesEcole.forEach(cls => {
    const estColCls = typeof estCollege === "function" ? estCollege(cls.niveau_base) : false;
    if (estColCls) nbClassesCollege++;
    else nbClassesPrimaire++;

    const elevesClasse = elevesEcole.filter(e => String(e.classe_id) === String(cls.id));
    const notesClasse = notesEcole.filter(n => String(n.classe_id) === String(cls.id));
    const rapport = typeof calculerRapportClasse === "function"
      ? calculerRapportClasse(elevesClasse, notesClasse, cls.niveau_base, ecole)
      : { resultats: [], stats: { estCollege: estColCls, garcons: 0, filles: 0, totalInscrits: 0, garconsComposants: 0, fillesComposantes: 0, composants: 0, garconsAdmis: 0, fillesAdmis: 0, admis: 0, garconsAjournes: 0, fillesAjournees: 0, ajournes: 0, pourcentage: "0.00", pourcentageGarcons: "0.00", pourcentageFilles: "0.00", moyenneClasse: "0.00", moyenneMax: "0.00", moyenneMin: "0.00", sommePoints: 0, pointMoyen: "0.00", pointMax: "0.00", pointMin: "0.00", totalMaxPoints: 0, seuil: 0, eleveMax: "-", eleveMin: "-" }, statsMatieres: [] };

    const st = rapport.stats || {};
    const nbComp = Number(st.composants || 0);
    const moyClsNum = Number(st.moyenneClasse || 0);
    const totalMaxCls = Number(st.totalMaxPoints || 0);
    const sommePtsCls = Number(st.sommePoints !== undefined ? st.sommePoints : (Number(st.pointMoyen || 0) * nbComp));
    const pointMoyenCls = Number(st.pointMoyen !== undefined ? st.pointMoyen : 0);

    if (nbComp > 0) {
      totaux.nbClassesEvaluees++;
      totaux.sommeMoyennesPonderees += moyClsNum * nbComp;
      totaux.totalPointsObtenus += sommePtsCls;
      totaux.totalPointsMaxPossibles += totalMaxCls * nbComp;
      if (!estColCls && totalMaxCls > 0) baremesPrimaireSet.add(totalMaxCls);
    }

    totaux.garcons += Number(st.garcons || 0);
    totaux.filles += Number(st.filles || 0);
    totaux.totalInscrits += Number(st.totalInscrits || 0);
    totaux.garconsComposants += Number(st.garconsComposants || 0);
    totaux.fillesComposantes += Number(st.fillesComposantes || 0);
    totaux.composants += nbComp;
    totaux.garconsAdmis += Number(st.garconsAdmis || 0);
    totaux.fillesAdmis += Number(st.fillesAdmis || 0);
    totaux.admis += Number(st.admis || 0);
    totaux.garconsAjournes += Number(st.garconsAjournes || 0);
    totaux.fillesAjournees += Number(st.fillesAjournees || 0);
    totaux.ajournes += Number(st.ajournes || 0);

    if (nbComp > 0) {
      if (!totaux.meilleureClasse || moyClsNum > totaux.meilleureClasse.moyenne) {
        totaux.meilleureClasse = {
          nom: cls.nom || "-",
          estCollege: estColCls,
          moyenne: moyClsNum,
          pointMoyen: pointMoyenCls,
          totalMaxPoints: totalMaxCls,
          pourcentage: st.pourcentage || "0.00",
          composants: nbComp
        };
      }
      const resTries = rapport.resultats || [];
      resTries.forEach(r => {
        tousElevesEvalues.push({
          nom: r.nom || "-",
          sexe: r.sexe || "",
          classe: cls.nom || "-",
          estCollege: estColCls,
          moyenne: Number(r.moyenneGenerale || 0),
          total: Number(r.total || 0),
          totalMax: Number(r.totalMax || totalMaxCls || 0),
          pourcentage: Number(r.pourcentage || 0),
          admis: Boolean(r.admis),
          mention: r.mention || ""
        });
      });
      if (resTries.length > 0) {
        const premier = resTries[0];
        const dernier = resTries[resTries.length - 1];
        if (!totaux.meilleurEleve || premier.moyenneGenerale > totaux.meilleurEleve.moyenne) {
          totaux.meilleurEleve = {
            nom: premier.nom || "-",
            classe: cls.nom || "-",
            estCollege: estColCls,
            moyenne: Number(premier.moyenneGenerale || 0),
            total: Number(premier.total || 0),
            totalMax: Number(premier.totalMax || totalMaxCls || 0)
          };
        }
        if (!totaux.plusFaibleEleve || dernier.moyenneGenerale < totaux.plusFaibleEleve.moyenne) {
          totaux.plusFaibleEleve = {
            nom: dernier.nom || "-",
            classe: cls.nom || "-",
            estCollege: estColCls,
            moyenne: Number(dernier.moyenneGenerale || 0),
            total: Number(dernier.total || 0),
            totalMax: Number(dernier.totalMax || totalMaxCls || 0)
          };
        }
      }
    }

    classesData.push({
      classe: { ...cls, ecoles: ecole },
      eleves: elevesClasse,
      rapport
    });
  });

  totaux.estToutPrimaire = classesEcole.length > 0 && nbClassesCollege === 0;
  totaux.estToutCollege = classesEcole.length > 0 && nbClassesPrimaire === 0;
  totaux.absents = Math.max(0, totaux.totalInscrits - totaux.composants);
  totaux.pourcentage = totaux.composants > 0 ? ((totaux.admis / totaux.composants) * 100).toFixed(2) : "0.00";
  totaux.pourcentageGarcons = totaux.garconsComposants > 0 ? ((totaux.garconsAdmis / totaux.garconsComposants) * 100).toFixed(2) : "0.00";
  totaux.pourcentageFilles = totaux.fillesComposantes > 0 ? ((totaux.fillesAdmis / totaux.fillesComposantes) * 100).toFixed(2) : "0.00";
  totaux.moyenneGeneraleEcole = totaux.composants > 0 ? (totaux.sommeMoyennesPonderees / totaux.composants).toFixed(2) : "0.00";
  totaux.totalPointsObtenus = Number(totaux.totalPointsObtenus.toFixed(2));
  totaux.totalPointsMaxPossibles = Number(totaux.totalPointsMaxPossibles.toFixed(2));
  totaux.tauxPointsEcole = totaux.totalPointsMaxPossibles > 0
    ? ((totaux.totalPointsObtenus / totaux.totalPointsMaxPossibles) * 100).toFixed(2)
    : "0.00";
  if (totaux.estToutPrimaire && baremesPrimaireSet.size === 1 && totaux.composants > 0) {
    totaux.baremeCommunPrimaire = Array.from(baremesPrimaireSet)[0];
    totaux.pointMoyenEcole = (totaux.totalPointsObtenus / totaux.composants).toFixed(2);
  }
  totaux.tauxParticipation = totaux.totalInscrits > 0 ? ((totaux.composants / totaux.totalInscrits) * 100).toFixed(1) : "0.0";

  const memeBaremePri = totaux.estToutPrimaire && baremesPrimaireSet.size === 1;
  tousElevesEvalues.sort((a, b) => {
    const diff = memeBaremePri ? (b.total - a.total) : ((b.moyenne - a.moyenne) || (b.total - a.total));
    if (Math.abs(diff) > 0.0001) return diff;
    return String(a.nom || "").localeCompare(String(b.nom || ""), "fr");
  });
  if (typeof attribuerRangsAvecExAequo === "function") {
    attribuerRangsAvecExAequo(
      tousElevesEvalues,
      (el) => (memeBaremePri ? el.total : el.moyenne),
      (el, rangVal, lettreVal) => {
        el.rang = rangVal;
        el.rangLettre = lettreVal;
      }
    );
  } else {
    tousElevesEvalues.forEach((el, idx) => { el.rang = idx + 1; el.rangLettre = ""; });
  }
  totaux.meilleursEleves = tousElevesEvalues.slice(0, 3);

  // Séparation propre des rapports par cycle (Multi-cycles VIP / établissements mixtes)
  let parCycle = [];
  const typesOrdre = (typeof TYPES_ETABLISSEMENT !== "undefined" && Array.isArray(TYPES_ETABLISSEMENT))
    ? TYPES_ETABLISSEMENT.map(t => t.id)
    : ["primaire", "college", "lycee_general", "lycee_technique", "professionnel", "centre_formation"];
  const classesParCycleMap = new Map();
  classesEcole.forEach(cls => {
    const tCls = typeof detecterTypeClasse === "function"
      ? (detecterTypeClasse(cls.niveau_base) || (typeof estCollege === "function" && estCollege(cls.niveau_base) ? "college" : "primaire"))
      : ((typeof estCollege === "function" && estCollege(cls.niveau_base)) ? "college" : "primaire");
    if (!classesParCycleMap.has(tCls)) classesParCycleMap.set(tCls, []);
    classesParCycleMap.get(tCls).push(cls);
  });
  if (classesParCycleMap.size > 1) {
    typesOrdre.forEach(cycleId => {
      const subset = classesParCycleMap.get(cycleId);
      if (!subset || !subset.length) return;
      const subSynth = calculerSyntheseRapportGeneral({
        ecole,
        periode,
        classes: subset,
        eleves: elevesEcole,
        notes: notesEcole
      });
      const infoC = typeof getInfoTypeEtablissement === "function"
        ? getInfoTypeEtablissement(cycleId)
        : { id: cycleId, label: cycleId, icone: "🏫" };
      parCycle.push({
        cycleId,
        label: infoC.label,
        icone: infoC.icone,
        classesData: subSynth.classesData,
        totaux: subSynth.totaux
      });
    });
  } else if (classesParCycleMap.size === 1) {
    const [[cycleId, subset]] = Array.from(classesParCycleMap.entries());
    const infoC = typeof getInfoTypeEtablissement === "function"
      ? getInfoTypeEtablissement(cycleId)
      : { id: cycleId, label: cycleId, icone: "🏫" };
    parCycle = [{
      cycleId,
      label: infoC.label,
      icone: infoC.icone,
      classesData,
      totaux
    }];
  }

  return { ecole, periode, classesData, totaux, parCycle };
}

async function telechargerPdfRapportGeneral(params = {}) {
  let { ecole, periode, classesData, totaux, classes, eleves, notes } = params;
  if (!ecole) ecole = {};
  if (typeof enrichirEcoleAvecLogo === "function" && ecole.id) {
    enrichirEcoleAvecLogo(ecole, ecole.id);
  }
  const okLogo = await verifierLogoEcoleAvantAction(ecole);
  if (!okLogo) return;

  if (!Array.isArray(classesData) || !totaux) {
    const calc = calculerSyntheseRapportGeneral({ ecole, periode, classes: classes || [], eleves: eleves || [], notes: notes || [] });
    classesData = calc.classesData;
    totaux = calc.totaux;
  }

  if (!classesData || classesData.length === 0) {
    afficherNotificationPdf("⚠️ Aucune classe trouvée pour cet établissement.", "erreur");
    return;
  }

  return await executerAvecControleQuota(ecole, 1, async () => {
    afficherNotificationPdf(`⏳ Génération du rapport général (${classesData.length} classe${classesData.length > 1 ? "s" : ""})...`, "chargement");
    try {
      await chargerJsPdf();
      const doc = creerInstanceJsPdf({ orientation: "portrait", unit: "mm", format: "a4" });

      // ─── Chargement du directeur & titulaires depuis Supabase/store si disponible ───
      let directeurAffiche = ecole?.directeur_nom || "";
      const titulairesMap = {};
      if (typeof supabaseClient !== "undefined" && ecole?.id) {
        try {
          const { data: profsDb } = await supabaseClient
            .from("profiles")
            .select("role, nom_complet, titre, classe_id")
            .eq("ecole_id", ecole.id);
          if (Array.isArray(profsDb)) {
            profsDb.forEach(p => {
              if (!p || !p.nom_complet) return;
              const nomFmt = `${p.titre || "M."} ${p.nom_complet}`.trim();
              if (p.role === "directeur" && !directeurAffiche) directeurAffiche = nomFmt;
              if (p.role === "enseignant" && p.classe_id) {
                titulairesMap[p.classe_id] = titulairesMap[p.classe_id]
                  ? (titulairesMap[p.classe_id].includes(nomFmt) ? titulairesMap[p.classe_id] : `${titulairesMap[p.classe_id]} / ${nomFmt}`)
                  : nomFmt;
              }
            });
          }
        } catch (_) {}
      }
      if (!directeurAffiche) directeurAffiche = "La Direction";

      const nomEcoleAffiche = typeof extraireNomEcole === "function"
        ? extraireNomEcole(ecole, "ÉTABLISSEMENT SCOLAIRE")
        : (ecole.nom || "ÉTABLISSEMENT SCOLAIRE");
      const anneeScolaire = classesData[0]?.classe?.annee_scolaire || (typeof anneeScolaireDeDate === "function" ? anneeScolaireDeDate(new Date()) : "");
      const lieuTel = `${ecole.lieu ? "Lieu : " + ecole.lieu : ""}${ecole.telephone ? (ecole.lieu ? "  |  " : "") + "Tél : " + ecole.telephone : ""}`.trim();

      // ═════════════════════════════════════════════════════════════════
      // PAGE 1 : SYNTHÈSE GÉNÉRALE DE L'ÉTABLISSEMENT (TOUTES LES CLASSES)
      // ═════════════════════════════════════════════════════════════════
      dessinerLogoEtFiligranePdf(doc, ecole, { orientation: "portrait" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(12.5);
      doc.setTextColor(0, 0, 0);
      doc.text(nomEcoleAffiche.toUpperCase(), 12, 13, { maxWidth: 74 });

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      if (lieuTel) doc.text(lieuTel, 12, 19, { maxWidth: 74 });
      doc.setFont("helvetica", "bold");
      doc.text(`Direction : ${directeurAffiche}`, 12, 24, { maxWidth: 74 });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.text(`Année scolaire : ${anneeScolaire || "-"}`, 198, 13, { align: "right" });
      doc.text(`Classes : ${totaux.nbClasses} (${totaux.nbClassesEvaluees} évaluée${totaux.nbClassesEvaluees > 1 ? "s" : ""})`, 198, 18.5, { align: "right" });
      doc.setFont("helvetica", "normal");
      doc.text(`Effectif total : ${totaux.totalInscrits} élève${totaux.totalInscrits > 1 ? "s" : ""}`, 198, 24, { align: "right" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(13.5);
      doc.text("RAPPORT GÉNÉRAL D'ÉVALUATION — TOUTES LES CLASSES", 105, 33, { align: "center" });
      doc.setFontSize(10.5);
      doc.text(String(periode || "ÉVALUATION").toUpperCase(), 105, 38.5, { align: "center" });

      // 1. Synthèse globale par sexe
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.8);
      doc.text("1. SYNTHÈSE GLOBALE DE L'ÉTABLISSEMENT PAR SEXE", 12, 45);

      appliquerAutoTable(doc, {
        startY: 47.5,
        margin: { left: 12, right: 12 },
        head: [["Désignation", "Garçons (M)", "Filles (F)", "Total École"]],
        body: [
          ["Effectif total inscrit", totaux.garcons, totaux.filles, totaux.totalInscrits],
          ["Effectif ayant composé", totaux.garconsComposants, totaux.fillesComposantes, totaux.composants],
          ["Absents / Non-composants", totaux.garcons - totaux.garconsComposants, totaux.filles - totaux.fillesComposantes, totaux.absents],
          ["Admis", totaux.garconsAdmis, totaux.fillesAdmis, totaux.admis],
          ["Ajournés", totaux.garconsAjournes, totaux.fillesAjournees, totaux.ajournes],
          ["Taux de réussite global", `${totaux.pourcentageGarcons} %`, `${totaux.pourcentageFilles} %`, `${totaux.pourcentage} %`]
        ],
        theme: "grid",
        styles: { fontSize: 8.6, cellPadding: 1.8, halign: "center", textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.25, fillColor: [255, 255, 255] },
        alternateRowStyles: { fillColor: [255, 255, 255] },
        headStyles: { fillColor: [241, 245, 249], textColor: [0, 0, 0], fontStyle: "bold", lineWidth: 0.35, lineColor: [0, 0, 0], fontSize: 8.6 },
        columnStyles: {
          0: { halign: "left", fontStyle: "bold", cellWidth: 66 },
          3: { fontStyle: "bold" }
        }
      });

      let yCourant = (doc.lastAutoTable ? doc.lastAutoTable.finalY : 100) + 7;

      // 2. Tableau comparatif de toutes les classes
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.8);
      doc.text("2. BILAN COMPARATIF PAR CLASSE", 12, yCourant);

      const estToutPrimaire = Boolean(totaux.estToutPrimaire);
      const estToutCollege = Boolean(totaux.estToutCollege);

      const lignesComparatif = classesData.map((item, idx) => {
        const cls = item.classe;
        const st = item.rapport?.stats || {};
        const estColCls = typeof estCollege === "function" ? estCollege(cls.niveau_base) : Boolean(st.estCollege);
        const titNom = (typeof formaterTitulairesClasse === "function" ? formaterTitulairesClasse(cls, " / ") : "")
          || (cls.enseignant_nom
            ? `${cls.enseignant_titre || "M."} ${cls.enseignant_nom}`.trim()
            : (titulairesMap[cls.id] || "—"));
        const comp = Number(st.composants || 0);
        const colPerf = comp > 0
          ? (estColCls ? (estToutCollege ? `${st.moyenneClasse}` : `${st.moyenneClasse}/20`) : `${st.pointMoyen || "0.00"}/${st.totalMaxPoints || 0}`)
          : "—";
        const colMaxMin = comp > 0
          ? (estColCls ? `${st.moyenneMax} / ${st.moyenneMin}` : `${st.pointMax || "0"} / ${st.pointMin || "0"}`)
          : "—";
        return [
          idx + 1,
          cls.nom || "-",
          titNom,
          st.totalInscrits || 0,
          comp,
          st.admis || 0,
          st.ajournes || 0,
          comp > 0 ? `${st.pourcentage} %` : "—",
          colPerf,
          colMaxMin
        ];
      });

      const totalColPerf = estToutPrimaire
        ? (totaux.pointMoyenEcole !== null && totaux.baremeCommunPrimaire
            ? `${totaux.pointMoyenEcole}/${totaux.baremeCommunPrimaire}`
            : `${totaux.tauxPointsEcole || "0.00"} %`)
        : totaux.moyenneGeneraleEcole;
      const totalColMax = totaux.meilleurEleve
        ? (totaux.meilleurEleve.estCollege === false
            ? `${totaux.meilleurEleve.total}/${totaux.meilleurEleve.totalMax}`
            : `${totaux.meilleurEleve.moyenne.toFixed(2)}`)
        : "—";

      lignesComparatif.push([
        "",
        "TOTAL ÉCOLE",
        `${totaux.nbClasses} classe(s)`,
        totaux.totalInscrits,
        totaux.composants,
        totaux.admis,
        totaux.ajournes,
        `${totaux.pourcentage} %`,
        totalColPerf,
        totalColMax
      ]);

      const entetePerf = estToutPrimaire ? "Pts moy." : (estToutCollege ? "Moy./20" : "Pts / Moy.");
      const enteteMaxMin = estToutPrimaire ? "Max / Min (pts)" : "Max / Min";

      appliquerAutoTable(doc, {
        startY: yCourant + 2.5,
        margin: { left: 12, right: 12 },
        head: [["N°", "Classe", "Titulaire", "Inscr.", "Comp.", "Admis", "Ajourn.", "% Réuss.", entetePerf, enteteMaxMin]],
        body: lignesComparatif,
        theme: "grid",
        styles: { fontSize: 8, cellPadding: 1.7, halign: "center", textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.25, fillColor: [255, 255, 255] },
        alternateRowStyles: { fillColor: [255, 255, 255] },
        headStyles: { fillColor: [241, 245, 249], textColor: [0, 0, 0], fontStyle: "bold", lineWidth: 0.35, lineColor: [0, 0, 0], fontSize: 7.8 },
        columnStyles: {
          0: { cellWidth: 8 },
          1: { halign: "left", fontStyle: "bold", cellWidth: 26 },
          2: { halign: "left", cellWidth: 38 },
          3: { cellWidth: 12 },
          4: { cellWidth: 12 },
          5: { cellWidth: 13 },
          6: { cellWidth: 13 },
          7: { cellWidth: 17, fontStyle: "bold" },
          8: { cellWidth: 22, fontStyle: "bold" },
          9: { cellWidth: 25 }
        },
        didParseCell: (data) => {
          if (data.section === "body" && data.row.index === lignesComparatif.length - 1) {
            data.cell.styles.fillColor = [241, 245, 249];
            data.cell.styles.fontStyle = "bold";
          }
        }
      });

      yCourant = (doc.lastAutoTable ? doc.lastAutoTable.finalY : yCourant + 40) + 7;
      if (yCourant + 42 > 282) {
        doc.addPage();
        dessinerLogoEtFiligranePdf(doc, ecole, { orientation: "portrait" });
        yCourant = 34;
      }

      // 3. Indicateurs clés et les 3 meilleurs élèves de la composition
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.8);
      doc.text("3. INDICATEURS CLÉS ET LES 3 MEILLEURS ÉLÈVES DE LA COMPOSITION", 12, yCourant);

      const txtMeilleureClasse = totaux.meilleureClasse
        ? (totaux.meilleureClasse.estCollege === false
            ? `${totaux.meilleureClasse.nom} (${totaux.meilleureClasse.pointMoyen.toFixed(2)}/${totaux.meilleureClasse.totalMaxPoints} pts · ${totaux.meilleureClasse.pourcentage}%)`
            : `${totaux.meilleureClasse.nom} (${totaux.meilleureClasse.moyenne.toFixed(2)}/20 · ${totaux.meilleureClasse.pourcentage}%)`)
        : "Aucune note enregistrée";

      const corpsIndicateurs = estToutPrimaire
        ? [
            [`Classe la plus performante : ${txtMeilleureClasse}`, `Taux de participation : ${totaux.tauxParticipation} % (${totaux.composants}/${totaux.totalInscrits})`]
          ]
        : [
            [`Moyenne générale de l'école : ${totaux.moyenneGeneraleEcole} / 20`, `Taux de participation : ${totaux.tauxParticipation} % (${totaux.composants}/${totaux.totalInscrits})`],
            [`Classe la plus performante : ${txtMeilleureClasse}`, `Taux de réussite global : ${totaux.pourcentage} % (${totaux.admis}/${totaux.composants})`]
          ];

      appliquerAutoTable(doc, {
        startY: yCourant + 2.5,
        margin: { left: 12, right: 12 },
        body: corpsIndicateurs,
        theme: "grid",
        styles: { fontSize: 8.4, cellPadding: 2, halign: "left", textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.25, fillColor: [255, 255, 255] },
        alternateRowStyles: { fillColor: [255, 255, 255] }
      });

      const top3Eleves = Array.isArray(totaux.meilleursEleves) && totaux.meilleursEleves.length > 0
        ? totaux.meilleursEleves
        : (totaux.meilleurEleve ? [{ ...totaux.meilleurEleve, rang: 1, rangLettre: "", sexe: "" }] : []);

      if (top3Eleves.length > 0) {
        const yTop3 = (doc.lastAutoTable ? doc.lastAutoTable.finalY : yCourant + 12) + 3;
        appliquerAutoTable(doc, {
          startY: yTop3,
          margin: { left: 12, right: 12 },
          head: [["Rang", "Les 3 meilleurs élèves de la composition", "Classe", estToutPrimaire ? "Points obtenus" : (estToutCollege ? "Moyenne / 20" : "Performance"), "Mention"]],
          body: top3Eleves.map((el, idx) => {
            const rangTxt = typeof formatRangFr === "function" ? formatRangFr(el.rang || (idx + 1), el.rangLettre || "", el.sexe || "") : `${idx + 1}e`;
            const perfTxt = el.estCollege === false
              ? `${el.total} / ${el.totalMax} pts`
              : `${Number(el.moyenne || 0).toFixed(2)} / 20`;
            return [
              rangTxt,
              el.nom || "-",
              el.classe || "-",
              perfTxt,
              el.mention || (el.admis ? "Admis(e)" : "—")
            ];
          }),
          theme: "grid",
          styles: { fontSize: 8.2, cellPadding: 1.7, halign: "center", textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.25, fillColor: [255, 255, 255] },
          alternateRowStyles: { fillColor: [255, 255, 255] },
          headStyles: { fillColor: [241, 245, 249], textColor: [0, 0, 0], fontStyle: "bold", lineWidth: 0.35, lineColor: [0, 0, 0], fontSize: 8 },
          columnStyles: {
            0: { cellWidth: 18, fontStyle: "bold" },
            1: { halign: "left", fontStyle: "bold", cellWidth: 68 },
            2: { cellWidth: 34 },
            3: { cellWidth: 36, fontStyle: "bold" },
            4: { cellWidth: 30 }
          }
        });
      }

      let ySignGen = (doc.lastAutoTable ? doc.lastAutoTable.finalY : yCourant + 22) + 10;
      if (ySignGen + 22 > 285) {
        doc.addPage();
        ySignGen = 22;
      }
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.text(`Fait à ${ecole.lieu || "................"}, le ${new Date().toLocaleDateString("fr-FR")}`, 45, ySignGen, { align: "center" });
      doc.text("Visa de la Direction (Date et Cachet)", 160, ySignGen, { align: "center" });
      doc.setFontSize(9.8);
      doc.text(directeurAffiche, 160, ySignGen + 6, { align: "center" });

      // ═════════════════════════════════════════════════════════════════
      // PAGES SUIVANTES : RAPPORT DÉTAILLÉ POUR CHAQUE CLASSE DE L'ÉCOLE
      // ═════════════════════════════════════════════════════════════════
      for (let i = 0; i < classesData.length; i++) {
        const item = classesData[i];
        const cls = item.classe;
        const rap = item.rapport || { stats: {}, statsMatieres: [] };
        const st = rap.stats || {};
        const matStats = rap.statsMatieres || [];
        const estColCls = typeof estCollege === "function" ? estCollege(cls.niveau_base) : Boolean(st.estCollege);
        const titNom = (typeof formaterTitulairesClasse === "function" ? formaterTitulairesClasse(cls, " / ") : "")
          || (cls.enseignant_nom
            ? `${cls.enseignant_titre || "M."} ${cls.enseignant_nom}`.trim()
            : (titulairesMap[cls.id] || "Enseignant non assigné"));

        doc.addPage();
        dessinerLogoEtFiligranePdf(doc, ecole, { orientation: "portrait" });

        doc.setFont("helvetica", "bold");
        doc.setFontSize(12);
        doc.setTextColor(0, 0, 0);
        doc.text(nomEcoleAffiche.toUpperCase(), 12, 13, { maxWidth: 74 });
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        if (lieuTel) doc.text(lieuTel, 12, 19, { maxWidth: 74 });
        doc.setFont("helvetica", "bold");
        doc.text(`Direction : ${directeurAffiche}`, 12, 24, { maxWidth: 74 });

        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.text(`Classe : ${cls.nom || "-"}`, 198, 13, { align: "right" });
        doc.text(`Titulaire : ${titNom}`, 198, 18.5, { align: "right" });
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9.2);
        doc.text(`Inscrits : ${st.totalInscrits || 0}  |  Composants : ${st.composants || 0}`, 198, 24, { align: "right" });

        doc.setFont("helvetica", "bold");
        doc.setFontSize(12.5);
        doc.text(`RAPPORT D'ÉVALUATION — ${(cls.nom || "CLASSE").toUpperCase()} (${i + 1}/${classesData.length})`, 105, 32, { align: "center" });
        doc.setFontSize(10);
        doc.text(String(periode || "").toUpperCase(), 105, 37, { align: "center" });

        // 1. Synthèse par sexe de la classe
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9.5);
        doc.text("1. SYNTHÈSE DES RÉSULTATS PAR SEXE", 12, 43);

        const libAdmisCls = (!estColCls && Number(st.totalMaxPoints || 0) > 0)
          ? `Admis (Total >= ${st.seuil || 0} / ${st.totalMaxPoints} pts)`
          : "Admis";
        const libAjournesCls = (!estColCls && Number(st.totalMaxPoints || 0) > 0)
          ? `Ajournés (Total < ${st.seuil || 0} / ${st.totalMaxPoints} pts)`
          : "Ajournés";

        appliquerAutoTable(doc, {
          startY: 45.5,
          margin: { left: 12, right: 12 },
          head: [["Désignation", "Garçons", "Filles", "Total Classe"]],
          body: [
            ["Inscrits", st.garcons || 0, st.filles || 0, st.totalInscrits || 0],
            ["Ayant composé", st.garconsComposants || 0, st.fillesComposantes || 0, st.composants || 0],
            ["Absents / Non-composants", (st.garcons || 0) - (st.garconsComposants || 0), (st.filles || 0) - (st.fillesComposantes || 0), (st.totalInscrits || 0) - (st.composants || 0)],
            [libAdmisCls, st.garconsAdmis || 0, st.fillesAdmis || 0, st.admis || 0],
            [libAjournesCls, st.garconsAjournes || 0, st.fillesAjournees || 0, st.ajournes || 0],
            ["Taux de réussite", `${st.pourcentageGarcons || "0.00"} %`, `${st.pourcentageFilles || "0.00"} %`, `${st.pourcentage || "0.00"} %`]
          ],
          theme: "grid",
          styles: { fontSize: 8.6, cellPadding: 1.8, halign: "center", textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.25, fillColor: [255, 255, 255] },
          alternateRowStyles: { fillColor: [255, 255, 255] },
          headStyles: { fillColor: [241, 245, 249], textColor: [0, 0, 0], fontStyle: "bold", lineWidth: 0.35, lineColor: [0, 0, 0], fontSize: 8.6 },
          columnStyles: { 0: { halign: "left", fontStyle: "bold", cellWidth: 68 }, 3: { fontStyle: "bold" } }
        });

        let yCls = (doc.lastAutoTable ? doc.lastAutoTable.finalY : 95) + 6.5;

        // 2. Indicateurs de la classe
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9.5);
        doc.text("2. INDICATEURS CLÉS DE LA CLASSE", 12, yCls);

        const tauxPartCls = Number(st.totalInscrits || 0) > 0
          ? ((Number(st.composants || 0) / Number(st.totalInscrits || 0)) * 100).toFixed(1)
          : "0.0";
        const barCls = Number(st.totalMaxPoints || 0) > 0 ? ` / ${st.totalMaxPoints}` : "";
        const ptForteCls = st.pointMax !== undefined ? st.pointMax : "-";
        const ptFaibleCls = st.pointMin !== undefined ? st.pointMin : "-";

        const bodyIndCls = !estColCls
          ? [
              [
                `Plus fort point : ${ptForteCls}${barCls} (${st.elevePointMax || st.eleveMax || "—"})`,
                `Plus faible point : ${ptFaibleCls}${barCls} (${st.elevePointMin || st.eleveMin || "—"})`
              ],
              [
                `Point moyen de la classe : ${st.pointMoyen || "0.00"}${barCls}`,
                `Seuil d'admission (50%) : ${st.seuil || 0}${barCls}`
              ],
              [
                `Taux de réussite : ${st.pourcentage || "0.00"} % (${st.admis || 0}/${st.composants || 0})`,
                `Taux de participation : ${tauxPartCls} % (${st.composants || 0}/${st.totalInscrits || 0})`
              ]
            ]
          : [
              [
                `Plus fort point : ${ptForteCls}${barCls} (${st.elevePointMax || st.eleveMax || "—"})`,
                `Plus faible point : ${ptFaibleCls}${barCls} (${st.elevePointMin || st.eleveMin || "—"})`
              ],
              [
                `Plus forte moyenne : ${st.moyenneMax || "0.00"} / 20 (${st.eleveMax || "—"})`,
                `Plus faible moyenne : ${st.moyenneMin || "0.00"} / 20 (${st.eleveMin || "—"})`
              ],
              [
                `Moyenne générale de la classe : ${st.moyenneClasse || "0.00"} / 20`,
                `Taux de participation : ${tauxPartCls} %`
              ]
            ];

        appliquerAutoTable(doc, {
          startY: yCls + 2.5,
          margin: { left: 12, right: 12 },
          body: bodyIndCls,
          theme: "grid",
          styles: { fontSize: 8.4, cellPadding: 1.8, halign: "left", textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.25, fillColor: [255, 255, 255] },
          alternateRowStyles: { fillColor: [255, 255, 255] }
        });

        yCls = (doc.lastAutoTable ? doc.lastAutoTable.finalY : yCls + 24) + 6.5;

        // 3. Bilan par matière
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9.5);
        doc.text("3. BILAN PAR MATIÈRE / DISCIPLINE", 12, yCls);

        if (matStats.length > 0) {
          appliquerAutoTable(doc, {
            startY: yCls + 2.5,
            margin: { left: 12, right: 12 },
            head: [["Matière", estColCls ? "Coeff." : "Barème", estColCls ? "Note Forte" : "Forte (pts)", estColCls ? "Note Faible" : "Faible (pts)", estColCls ? "Moyenne" : "Point moy.", "Admis", "% Réussite"]],
            body: matStats.map(m => [
              m.matiere,
              estColCls ? "Coeff. " + m.coeff : "/" + m.maxNote,
              m.noteForte,
              m.noteFaible,
              m.moyenne,
              `${m.nbAdmis} / ${m.nbNotes}`,
              `${m.pourcentage} %`
            ]),
            theme: "grid",
            styles: { fontSize: 8.2, cellPadding: 1.7, halign: "center", textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.25, fillColor: [255, 255, 255] },
            alternateRowStyles: { fillColor: [255, 255, 255] },
            headStyles: { fillColor: [241, 245, 249], textColor: [0, 0, 0], fontStyle: "bold", lineWidth: 0.35, lineColor: [0, 0, 0], fontSize: 8.2 },
            columnStyles: { 0: { halign: "left", fontStyle: "bold", cellWidth: 50 } }
          });
          yCls = doc.lastAutoTable ? doc.lastAutoTable.finalY : yCls + 30;
        } else {
          doc.setFont("helvetica", "italic");
          doc.setFontSize(9);
          doc.text("Aucune note enregistrée pour cette classe sur la période sélectionnée.", 12, yCls + 7);
          yCls += 14;
        }

        let ySignCls = yCls + 9;
        if (ySignCls + 22 > 285) {
          doc.addPage();
          ySignCls = 22;
        }
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10.5);
        doc.text("L'Enseignant(e) Titulaire", 45, ySignCls, { align: "center" });
        doc.setFontSize(9.5);
        doc.text(titNom, 45, ySignCls + 6, { align: "center" });

        doc.setFontSize(10.5);
        doc.text("Visa de la Direction (Date et Cachet)", 165, ySignCls, { align: "center" });
        doc.setFontSize(9.5);
        doc.text(directeurAffiche, 165, ySignCls + 6, { align: "center" });
      }

      const nomFichier = `Rapport_General_Toutes_Classes_${nettoyerNomFichier(nomEcoleAffiche)}_${nettoyerNomFichier(periode)}.pdf`;
      appliquerFiligranePremierPlanPdf(doc, ecole, { orientation: "portrait" });
      const resSave = sauvegarderDocumentPdf(doc, nomFichier);
      afficherNotificationPdf(`✅ <b>${nomFichier}</b> téléchargé avec succès !`, "succes");
      return resSave;
    } catch (err) {
      console.error("Erreur rapport général PDF :", err);
      afficherNotificationPdf(`❌ Erreur lors de la création du rapport général PDF : ${err.message || err}`, "erreur");
      throw err;
    }
  });
}

async function telechargerRecuAbonnementPdf(paiement) {
  if (!paiement) return;
  return chargerJsPdf().then(async () => {
    try {
      const doc = creerInstanceJsPdf({ orientation: "portrait", unit: "mm", format: "a4" });
      const pageWidth = 210;
      const pageHeight = 297;
      const margin = 15;
      let y = 15;

      let ecoleObj = { 
        id: paiement.ecole_id, 
        nom: paiement.ecole_nom,
        logo_url: "/assets/aistudio/file_00000000140881f48d2d88ce9c256d22_bb6b3bc1.png",
        logo: "/assets/aistudio/file_00000000140881f48d2d88ce9c256d22_bb6b3bc1.png"
      };
      if (paiement.ecole_id && typeof localStorage !== "undefined") {
        try {
          const cached = JSON.parse(localStorage.getItem("SAH_ECOLE_" + paiement.ecole_id) || "null");
          if (cached) {
            ecoleObj = cached;
            if (!ecoleObj.logo_url && !ecoleObj.logo) {
              ecoleObj.logo_url = "/assets/aistudio/file_00000000140881f48d2d88ce9c256d22_bb6b3bc1.png";
            }
          }
        } catch (_) {}
      }
      const logoData = await preparerEcoleLogoPourPdf(ecoleObj).catch(() => null) || "/assets/aistudio/file_00000000140881f48d2d88ce9c256d22_bb6b3bc1.png";

      if (logoData) {
        try {
          appliquerFiligranePremierPlanPdf(doc, ecoleObj, { orientation: "portrait", opacity: 0.12 });
        } catch (_) {}
      }

      // Header banner (Blue theme professional)
      doc.setFillColor(2, 132, 199);
      doc.rect(margin, y, pageWidth - (margin * 2), 30, "F");
      
      if (logoData) {
        try {
          dessinerImagePdfSecurisee(doc, logoData, margin + 4, y + 3, 24, 24);
        } catch (_) {}
      }

      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(15);
      doc.text("SAH GESTION SCOLAIRE", margin + 32, y + 9);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.text("Fondateur : SOSSOU AGBODO Honoré · Email : honoreagbodo@gmail.com", margin + 32, y + 16.5);
      doc.text("Tél : +228 97293961 / +228 91990026 · https://sah-ecole.com", margin + 32, y + 23);
      
      y += 36;

      // Title box / Receipt badge
      doc.setFillColor(240, 249, 255);
      doc.setDrawColor(186, 230, 253);
      doc.roundedRect(margin, y, pageWidth - (margin * 2), 18, 2, 2, "FD");
      doc.setTextColor(0, 0, 0);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(13);
      doc.text("REÇU OFFICIEL DE PAIEMENT D'ABONNEMENT", margin + 6, y + 11.5);
      
      const refTxt = `Réf : ${paiement.reference_transaction || paiement.id || 'SAH-' + Date.now()}`;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.text(refTxt, pageWidth - margin - 6, y + 11.5, { align: "right" });

      y += 24;

      const dateStr = paiement.created_at ? new Date(paiement.created_at).toLocaleString("fr-FR") : new Date().toLocaleString("fr-FR");
      const ecoleNom = paiement.ecole_nom || "Établissement Scolaire";
      const planNom = paiement.nom_plan || paiement.plan || "Abonnement Annuel";
      const montantFmt = (typeof formaterMontantFcfa === "function") ? formaterMontantFcfa(paiement.montant) : `${paiement.montant || 0} F CFA`;
      const moyenPaiement = paiement.moyen_paiement || "Espèces / Mobile";
      const payeurNom = paiement.telephone_payeur || paiement.demandeur_nom || "Directeur / Payeur";

      const dataLignes = [
        ["Date et Heure du Paiement", dateStr],
        ["Établissement Bénéficiaire", ecoleNom],
        ["Formule d'Abonnement (9 mois)", planNom],
        ["Nom du Payeur", payeurNom],
        ["Moyen de Paiement", moyenPaiement],
        ["Montant Total Réglé", montantFmt],
        ["Statut de la Transaction", (paiement.statut === "valide" || paiement.statut === "actif") ? "VALIDÉ ET ACTIVÉ" : "EN ATTENTE"]
      ];

      appliquerAutoTable(doc, {
        startY: y,
        head: [["Information Clé", "Détail de la Transaction (Abonnement Officiel)"]],
        body: dataLignes,
        theme: "grid",
        headStyles: { fillColor: [2, 132, 199], textColor: [255, 255, 255], fontStyle: "bold", fontSize: 11 },
        bodyStyles: { textColor: [0, 0, 0], fontSize: 11, fontStyle: "bold" },
        columnStyles: { 0: { cellWidth: 75, fontStyle: "bold", textColor: [0, 0, 0] }, 1: { cellWidth: 105, fontStyle: "bold", textColor: [0, 0, 0] } },
        margin: { left: margin, right: margin }
      });

      y = doc.lastAutoTable.finalY + 14;

      // Validity note box
      doc.setFillColor(240, 249, 255);
      doc.setDrawColor(186, 230, 253);
      doc.roundedRect(margin, y, pageWidth - (margin * 2), 22, 2, 2, "FD");
      doc.setTextColor(0, 0, 0);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.text("Ce reçu officiel certifie le règlement complet de l'abonnement annuel (9 mois) par le payeur désigné.", margin + 6, y + 9);
      doc.text("Émis par le Fondateur SOSSOU AGBODO Honoré pour servir et valoir ce que de droit.", margin + 6, y + 16);

      y += 28;

      // Signature box
      const sigBoxWidth = 85;
      const sigBoxHeight = 40;
      const sigX = pageWidth - margin - sigBoxWidth;

      doc.setDrawColor(2, 132, 199);
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(sigX, y, sigBoxWidth, sigBoxHeight, 2, 2, "FD");
      
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(0, 0, 0);
      doc.text("SOSSOU AGBODO Honoré", sigX + (sigBoxWidth / 2), y + 8, { align: "center" });
      doc.setFontSize(9.5);
      doc.text("Fondateur & Créateur (SAH)", sigX + (sigBoxWidth / 2), y + 14, { align: "center" });

      doc.setFont("helvetica", "italic");
      doc.setFontSize(8.5);
      doc.setTextColor(0, 0, 0);
      doc.text("(Espace réservé à votre signature manuscrite)", sigX + (sigBoxWidth / 2), y + sigBoxHeight - 8, { align: "center" });

      // Footer
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(0, 0, 0);
      doc.text("SAH Gestion Scolaire — Email : honoreagbodo@gmail.com — Tél : +228 97293961 / +228 91990026", pageWidth / 2, pageHeight - 12, { align: "center" });

      const nomFich = `Recu_Abonnement_${nettoyerNomFichier(ecoleNom)}_${nettoyerNomFichier(paiement.plan || 'abn')}.pdf`;
      const resSave = sauvegarderDocumentPdf(doc, nomFich);
      afficherNotificationPdf(`✅ <b>${nomFich}</b> téléchargé avec succès !`, "succes");
      return resSave;
    } catch (err) {
      console.error("Erreur reçu PDF :", err);
      afficherNotificationPdf(`❌ Erreur lors de la création du reçu PDF : ${err.message || err}`, "erreur");
      throw err;
    }
  });
}

// Exposer sur l'objet window global pour tous les modules
if (typeof window !== "undefined") {
  window.telechargerPdfListeClasse = telechargerPdfListeClasse;
  window.telechargerPdfReleve = telechargerPdfReleve;
  window.telechargerPdfMerite = telechargerPdfMerite;
  window.telechargerPdfRapport = telechargerPdfRapport;
  window.calculerSyntheseRapportGeneral = calculerSyntheseRapportGeneral;
  window.telechargerPdfRapportGeneral = telechargerPdfRapportGeneral;
  window.telechargerPdfBulletin = telechargerPdfBulletin;
  window.telechargerPdfTousBulletins = telechargerPdfTousBulletins;
  window.telechargerPdfCouponAcces = telechargerPdfCouponAcces;
  window.telechargerRecuAbonnementPdf = telechargerRecuAbonnementPdf;
}
