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

function sauvegarderDocumentPdf(doc, nomFichier) {
  if (!doc) return { success: false };
  let blobUrl = null;
  let blob = null;

  try {
    blob = doc.output("blob");
    if (blob) {
      blobUrl = URL.createObjectURL(blob);
    }
  } catch (eBlob) {
    console.warn("Échec génération Blob :", eBlob);
  }

  // 1. Déclenchement standard jsPDF doc.save
  try {
    if (typeof doc.save === "function") {
      doc.save(nomFichier);
    }
  } catch (eSave) {
    console.warn("doc.save() notice :", eSave);
  }

  // 2. Déclenchement direct par ancre HTML pour les navigateurs mobiles et desktop
  if (blobUrl) {
    try {
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = nomFichier;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        try { document.body.removeChild(a); } catch (_) {}
      }, 1000);
    } catch (eClick) {
      console.warn("Déclenchement direct du lien <a> :", eClick);
    }
  }

  // 3. Afficher la notification avec boutons d'accès direct et téléchargement manuel de secours
  afficherNotificationSuccesPdf(nomFichier, blobUrl);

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
  let enseignant = classe.enseignant_nom 
    ? `${classe.enseignant_titre || "M."} ${classe.enseignant_nom}`.trim() 
    : "";
  let directeur = ecole?.directeur_nom || "";
  const profsParMatiere = {};

  const enregistrerProfs = (listeProfs) => {
    (listeProfs || []).forEach(profEns => {
      if (!profEns || !profEns.nom_complet) return;
      const nomFmt = `${profEns.titre || "M."} ${profEns.nom_complet}`.trim();
      if (!enseignant) enseignant = nomFmt;
      const mats = typeof parserMatieresProfil === "function"
        ? parserMatieresProfil(profEns.matiere)
        : (profEns.matiere ? String(profEns.matiere).split(/[,;|]+/).map(s => s.trim()).filter(Boolean) : []);
      mats.forEach(m => {
        const cle = typeof normaliserCleMatiereBulletin === "function"
          ? normaliserCleMatiereBulletin(m)
          : m.toUpperCase().trim();
        if (!profsParMatiere[cle]) {
          profsParMatiere[cle] = nomFmt;
        } else if (!profsParMatiere[cle].includes(nomFmt)) {
          profsParMatiere[cle] += ` / ${nomFmt}`;
        }
        profsParMatiere[m] = profsParMatiere[cle];
      });
    });
  };

  // 1. Charger depuis le store local d'abord
  try {
    const store = typeof getLocalStore === "function" ? getLocalStore() : null;
    if (store && Array.isArray(store.profiles)) {
      if (classe.id) {
        const profsLoc = store.profiles.filter(p => p.classe_id === classe.id && p.role === "enseignant");
        enregistrerProfs(profsLoc);
      }
      if (!directeur && (ecole?.id || classe.ecole_id)) {
        const eid = ecole?.id || classe.ecole_id;
        const pDirLoc = store.profiles.find(p => p.ecole_id === eid && p.role === "directeur");
        if (pDirLoc && pDirLoc.nom_complet) {
          directeur = `${pDirLoc.titre || "M."} ${pDirLoc.nom_complet}`.trim();
        }
      }
    }
  } catch (_) {}

  // 2. Compléter depuis Supabase
  if (typeof supabaseClient !== "undefined") {
    try {
      if (classe.id) {
        const { data: profsEns } = await supabaseClient
          .from("profiles")
          .select("nom_complet, titre, matiere")
          .eq("classe_id", classe.id)
          .eq("role", "enseignant");
        if (Array.isArray(profsEns) && profsEns.length > 0) {
          enregistrerProfs(profsEns);
        }
      }
      if (!directeur && (ecole?.id || classe.ecole_id)) {
        const ecoleId = ecole?.id || classe.ecole_id;
        const { data: profDir } = await supabaseClient
          .from("profiles")
          .select("nom_complet, titre")
          .eq("ecole_id", ecoleId)
          .eq("role", "directeur")
          .maybeSingle();
        if (profDir && profDir.nom_complet) {
          directeur = `${profDir.titre || "M."} ${profDir.nom_complet}`.trim();
        }
      }
    } catch(e) {
      console.warn("Infos personnel PDF warning:", e);
    }
  }

  return {
    enseignant: enseignant || (classe.enseignant_nom ? `${classe.enseignant_titre || "M."} ${classe.enseignant_nom}` : "Enseignant non assigné"),
    directeur: directeur || "La Direction",
    profsParMatiere
  };
}

/**
 * Téléchargement direct non-bloquant
 */
async function executerAvecControleQuota(ecole, nbDocs, actionPdf) {
  await actionPdf();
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
 * Génère un sceau / blason officiel avec les armoiries et initiales de l'école
 * garantissant que chaque document PDF possède toujours un logo et filigrane officiel.
 */
function genererSceauOfficielSecours(nomEcole) {
  if (typeof document === "undefined") return null;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 300;
    canvas.height = 300;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.clearRect(0, 0, 300, 300);

    const cx = 150;
    const cy = 150;

    // Double cercle extérieur officiel
    ctx.beginPath();
    ctx.arc(cx, cy, 138, 0, Math.PI * 2);
    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 130, 0, Math.PI * 2);
    ctx.strokeStyle = "#B45309";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 100, 0, Math.PI * 2);
    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Étoiles latérales
    ctx.font = "bold 16px sans-serif";
    ctx.fillStyle = "#B45309";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("★", 35, cy);
    ctx.fillText("★", 265, cy);

    // Initiales au centre
    const mots = (nomEcole || "ÉTABLISSEMENT SCOLAIRE").replace(/[^a-zA-ZÀ-ÿ0-9\s]/g, "").split(/\s+/).filter(Boolean);
    let init = "";
    if (mots.length === 1) {
      init = mots[0].slice(0, 3).toUpperCase();
    } else {
      init = mots.slice(0, 3).map(m => m[0]).join("").toUpperCase();
    }
    if (!init) init = "SAH";

    ctx.font = "bold 11px 'Helvetica Neue', Arial, sans-serif";
    ctx.fillStyle = "#0F172A";
    ctx.fillText("RÉPUBLIQUE · FORMATION", cx, 88);

    ctx.font = "900 44px 'Helvetica Neue', Arial, sans-serif";
    ctx.fillStyle = "#0F172A";
    ctx.fillText(init, cx, cy + 2);

    ctx.font = "bold 12px 'Helvetica Neue', Arial, sans-serif";
    ctx.fillStyle = "#B45309";
    ctx.fillText("EXCELLENCE", cx, 212);

    return canvas.toDataURL("image/png");
  } catch (e) {
    console.warn("Notice sceau officiel de secours :", e);
    return null;
  }
}

/**
 * Récupère de façon universelle le logo de l'école ou le sceau officiel
 */
function recupererLogoOuSceauPdf(ecole) {
  let logo = ecole?.logo_url || ecole?.logo;
  if (!logo && typeof recupererLogoEcole === "function") {
    logo = recupererLogoEcole(ecole);
  }
  if (!logo && typeof localStorage !== "undefined") {
    try {
      logo = localStorage.getItem("SAH_LOGO_ECOLE_ACTIVE") || (ecole?.id ? localStorage.getItem("SAH_LOGO_ECOLE_" + ecole.id) : null);
      if (!logo) {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && (k.startsWith("SAH_LOGO_ECOLE_") || k === "sah_logo_ecole")) {
            const v = localStorage.getItem(k);
            if (v && v.trim().length > 20) {
              logo = v;
              break;
            }
          }
        }
      }
    } catch (_) {}
  }
  if (!logo) {
    logo = genererSceauOfficielSecours(ecole?.nom);
  }
  return logo;
}

/**
 * Prépare et précharge le logo de l'école (conversion des URLs distantes en DataURL si nécessaire)
 */
async function preparerEcoleLogoPourPdf(ecole) {
  if (!ecole) return null;
  if (typeof enrichirEcoleAvecLogo === "function") {
    try { enrichirEcoleAvecLogo(ecole, ecole.id); } catch (_) {}
  }
  let logo = recupererLogoOuSceauPdf(ecole);
  if (!logo) return null;

  const convertirEnPngDataUrl = (src) => new Promise((resolve) => {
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

  // Si c'est un SVG en Data URL, le convertir en PNG haute résolution pour préserver les dimensions sous jsPDF
  if (typeof logo === "string" && logo.startsWith("data:image/svg")) {
    const pngUrl = await convertirEnPngDataUrl(logo);
    ecole.logo_url = pngUrl;
    ecole.logo = pngUrl;
    return pngUrl;
  }

  // Si c'est déjà un data:image bitmap (PNG/JPEG/WEBP), le conserver tel quel
  if (typeof logo === "string" && logo.startsWith("data:image/")) {
    ecole.logo_url = logo;
    ecole.logo = logo;
    return logo;
  }

  // Si c'est une URL HTTP/HTTPS ou un chemin relatif, le convertir en Data URL PNG
  if (typeof logo === "string" && (logo.startsWith("http") || logo.startsWith("/") || logo.startsWith("./"))) {
    const dataUrl = await convertirEnPngDataUrl(logo);
    if (dataUrl) {
      ecole.logo_url = dataUrl;
      ecole.logo = dataUrl;
      return dataUrl;
    }
  }

  ecole.logo_url = logo;
  ecole.logo = logo;
  return logo;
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
      const college = estCollege(classe.niveau_base);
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

        const corps = elevesTries.map((el, idx) => {
          const res = rapport.resultats.find(r => r.id === el.id);
          const inter = res?.notes?.[`${matiereUniquement}_INTERROGATION`];
          const dev = res?.notes?.[`${matiereUniquement}_DEVOIR`];
          const comp = res?.notes?.[`${matiereUniquement}_COMPOSITION`];
          return {
            num: idx + 1,
            nom: el.nom,
            sexe: el.sexe || "-",
            interro: formaterNoteAffichage(inter, 2),
            devoir: formaterNoteAffichage(dev, 2),
            compo: formaterNoteAffichage(comp, 2),
            moyenne: (res && res.moyenneGenerale !== undefined) ? formaterNoteAffichage(res.moyenneGenerale, 2) : "—",
            rang: res ? formatRangFr(res.rang) : "—"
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
          ligne.rang = res ? formatRangFr(res.rang) : "—";
          return ligne;
        });

        const totalLargeurUtile = 283;
        const colNumWidth = 7;
        const colNomWidth = 43;
        const colSexeWidth = 8;
        const colTotalWidth = 13;
        const colMoyWidth = 15;
        const colRangWidth = 12;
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
          ligne.rang = res ? formatRangFr(res.rang) : "—";
          return ligne;
        });

        const totalLargeurUtile = 283;
        const colNumWidth = 7.5;
        const colNomWidth = 49;
        const colSexeWidth = 8.5;
        const colTotalWidth = 14;
        const colMoyWidth = 16;
        const colRangWidth = 13;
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
      const texteRecap = `Composants : ${stats.composants}   |   Admis : ${stats.admis}   |   Ajournés : ${stats.ajournes}   |   Taux : ${stats.pourcentage} %   |   Moyenne classe : ${stats.moyenneClasse} / 20`;
      doc.text(texteRecap, 105, 47.2, { align: "center" });

      // Tableau des élèves classés
      const lignes = rapport.resultats.map(r => [
        formatRangFr(r.rang),
        r.nom,
        r.sexe || "-",
        formaterNoteAffichage(r.total, 2),
        formaterNoteAffichage(r.moyenneGenerale, 2),
        r.admis ? "ADMIS(E)" : "AJOURNÉ(E)",
        r.mention
      ]);

      appliquerAutoTable(doc, {
        startY: 52,
        margin: { left: 12, right: 12 },
        head: [["Rang", "Nom & Prénoms", "Sexe", "Total Points", "Moyenne / 20", "Décision", "Mention"]],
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

      appliquerAutoTable(doc, {
        startY: 48,
        margin: { left: 12, right: 12 },
        head: [["Désignation", "Garçons", "Filles", "Total Général"]],
        body: [
          ["Inscrits", stats.garcons, stats.filles, stats.totalInscrits],
          ["Ayant composé", stats.garconsComposants, stats.fillesComposantes, stats.composants],
          ["Absents / Non-composants", stats.garcons - stats.garconsComposants, stats.filles - stats.fillesComposantes, stats.totalInscrits - stats.composants],
          ["Admis", stats.garconsAdmis, stats.fillesAdmis, stats.admis],
          ["Ajournés", stats.garconsAjournes, stats.fillesAjournees, stats.ajournes],
          ["Taux de réussite", `${stats.pourcentageGarcons} %`, `${stats.pourcentageFilles} %`, `${stats.pourcentage} %`]
        ],
        theme: "grid",
        styles: { fontSize: 9, cellPadding: 2, halign: "center", textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.25, fillColor: [255, 255, 255] },
        alternateRowStyles: { fillColor: [255, 255, 255] },
        headStyles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: "bold", lineWidth: 0.35, lineColor: [0, 0, 0], fontSize: 9 },
        columnStyles: { 0: { halign: "left", fontStyle: "bold", cellWidth: 60, textColor: [0, 0, 0] } }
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
          ];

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
        estCollege(classe.niveau_base) ? 'Coeff. ' + m.coeff : '/' + m.maxNote,
        m.noteForte,
        m.noteFaible,
        m.moyenne,
        `${m.nbAdmis} / ${m.nbNotes}`,
        `${m.pourcentage} %`
      ]);

      appliquerAutoTable(doc, {
        startY: yNext + 3,
        margin: { left: 12, right: 12 },
        head: [["Matière", "Coeff / Barème", "Note Forte", "Note Faible", "Moyenne", "Admis", "% Réussite"]],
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
      moyennesTrimestresParEleve[el.id] = { t1, t2, t3, annuelle, rangAnnuel: null };
    });

    if (trimIdx === 3) {
      const candidatsAnn = elevesListe
        .map(el => ({ id: el.id, nom: el.nom || "", ann: moyennesTrimestresParEleve[el.id]?.annuelle }))
        .filter(x => x.ann !== null && !isNaN(x.ann))
        .sort((a, b) => (b.ann - a.ann) || a.nom.localeCompare(b.nom));
      let rAnn = 1;
      candidatsAnn.forEach((item, idx) => {
        if (idx > 0 && Math.abs(item.ann - candidatsAnn[idx - 1].ann) > 0.0001) {
          rAnn = idx + 1;
        }
        if (moyennesTrimestresParEleve[item.id]) {
          moyennesTrimestresParEleve[item.id].rangAnnuel = rAnn;
        }
      });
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
  const nomTitulaire = infosPersonnel.enseignant || (classe.enseignant_nom ? `${classe.enseignant_titre || "M."} ${classe.enseignant_nom}` : "");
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
    doc.setFontSize(8.7);
    doc.text(String(val), infoX + infoW1 + infoW2 / 2, ry + 3.15, { align: "center" });
  });
  doc.setLineWidth(0.5);
  doc.rect(infoX, infoY, infoW1 + infoW2, infosDroite.length * infoH);
  const yRightEnd = infoY + infosDroite.length * infoH;

  // ── 2. GRAND TITRE ÉCOLE + DEVISE + TITRE BULLETIN (descendus proprement sous les 3 blocs) ──
  const yHeaderBottom = Math.max(yLeft - 0.5, yRightEnd, 34.5);
  const yNomEcole = yHeaderBottom + 7.5;

  const nomEcole = (infosEcole.nom || "ÉTABLISSEMENT SCOLAIRE").toUpperCase();
  doc.setFont("times", "bold");
  let fontSizeNom = 25.5;
  doc.setFontSize(fontSizeNom);
  const wNom = doc.getTextWidth(nomEcole);
  if (wNom > 196) {
    fontSizeNom = Math.max(15, Math.floor((25.5 * 196) / wNom));
    doc.setFontSize(fontSizeNom);
  }
  doc.text(nomEcole, 105, yNomEcole, { align: "center" });

  const deviseAffichee = infosEcole.devise || "Travail - Discipline - Succès";
  const yDevise = yNomEcole + 4.8;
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
  doc.setFontSize(11.4);
  doc.text(String(eleve.nom || "").toUpperCase(), tblX + 32, barY + 6.3);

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
        const rangTxt = det.rang ? (typeof formatRangCollegeFr === "function" ? formatRangCollegeFr(det.rang) : formatRangFr(det.rang)) : "-";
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

  appliquerAutoTable(doc, {
    startY: barY + barH,
    margin: { left: tblX, right: 6.5 },
    head: tableHead,
    body: bodyRows,
    theme: "grid",
    styles: {
      font: "times",
      fontSize: 9.4,
      cellPadding: { top: 0.95, bottom: 0.95, left: 0.45, right: 0.45 },
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.22,
      halign: "center",
      valign: "middle",
      fillColor: [255, 255, 255]
    },
    headStyles: {
      fillColor: [255, 255, 255],
      textColor: [0, 0, 0],
      fontStyle: "bold",
      fontSize: 8.6,
      halign: "center",
      valign: "middle",
      lineWidth: 0.3,
      lineColor: [0, 0, 0],
      cellPadding: { top: 1.05, bottom: 1.05, left: 0.45, right: 0.45 }
    },
    columnStyles: {
      0: { cellWidth: 28, halign: "left", fontStyle: "bold", fontSize: 8.6 },
      1: { cellWidth: 12, fontSize: 9.4 },
      2: { cellWidth: 13, fontSize: 9.4 },
      3: { cellWidth: 13, fontSize: 9.4 },
      4: { cellWidth: 13, fontSize: 9.4 },
      5: { cellWidth: 14.5, fontStyle: "bold", fontSize: 9.6 },
      6: { cellWidth: 9.5, fontSize: 9.4 },
      7: { cellWidth: 14.5, fontStyle: "bold", fontSize: 9.5 },
      8: { cellWidth: 13.5, fontStyle: "bold", fontSize: 9.2 },
      9: { cellWidth: 24, fontSize: 8.1 },
      10: { cellWidth: 24, fontSize: 7.7 },
      11: { cellWidth: 18 }
    }
  });

  // ── 5. LIGNE MOYENNE TRIMESTRIELLE / MOYENNE EN LETTRES / RANG ──
  const yAfterTable = doc.lastAutoTable ? doc.lastAutoTable.finalY : 178;
  // Bordure extérieure épaisse autour du tableau de notes (bords bien plus larges que le quadrillage intérieur)
  doc.setLineWidth(0.7);
  doc.rect(tblX, barY + barH, tblW, yAfterTable - (barY + barH));

  const moyTrim = totalCoeffsDefinitif > 0 ? (totalPointsDefinitif / totalCoeffsDefinitif) : (res.moyenneGenerale || 0);
  const moyEnLettres = typeof nombreEnLettresFr === "function" ? nombreEnLettresFr(moyTrim) : formaterVirgulePdf(moyTrim, 2);
  const rangEleveTxt = typeof formatRangCollegeFr === "function" ? formatRangCollegeFr(res.rang || 1) : formatRangFr(res.rang || 1);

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
  doc.text("Moyenne en lettres :", tblX + 99.5, yAfterTable + 3.8, { align: "center" });
  doc.setFont("times", "bold");
  doc.setFontSize(10);
  doc.text(moyEnLettres, tblX + 99.5, yAfterTable + 8.3, { align: "center" });

  doc.setFont("times", "bold");
  doc.setFontSize(9.5);
  doc.text("Rang :", tblX + 157, yAfterTable + 6.4);
  doc.setFont("times", "bold");
  doc.setFontSize(11.4);
  doc.text(rangEleveTxt, tblX + 193, yAfterTable + 6.4, { align: "right" });

  // ── 6. SECTION BAS DE PAGE : STATS À GAUCHE + (TRIMESTRE CENTRÉ EN HAUT / APPRÉCIATION LARGE EN BAS) À DROITE ──
  const yBas = Math.min(yAfterTable + recH + 3.5, 204);

  // 6A. Colonne Gauche (x = 6.5..66.5) : Mini-tableau Stats classe & Conduite / Absences
  const leftX = tblX;
  const leftW1 = 44;
  const leftW2 = 16;
  const rowBH = 4.55;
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
    doc.setFontSize(7.9);
    doc.text(lbl, leftX + 1, ry + 3.25);
    if (val) {
      doc.setFont("times", boldVal ? "bold" : "normal");
      doc.setFontSize(8.8);
      doc.text(val, leftX + leftW1 + leftW2 / 2, ry + 3.25, { align: "center" });
    }
  });
  doc.setLineWidth(0.6);
  doc.rect(leftX, yBas, leftW1 + leftW2, lignesBasGauche.length * rowBH);
  doc.setLineWidth(0.22);

  const leftTableBottom = yBas + lignesBasGauche.length * rowBH; // yBas + 54.6mm
  const rightAreaX = leftX + leftW1 + leftW2 + 5; // 71.5mm
  const rightAreaW = tblX + tblW - rightAreaX; // 132mm

  // 6B. Haut Droite : Tableau Trimestres centré horizontalement dans l'espace de droite
  const midW1 = 42;
  const midW2 = 34;
  const trimW = midW1 + midW2; // 76mm
  const midX = rightAreaX + (rightAreaW - trimW) / 2;
  const midRowH = 4.35;

  const valT1 = trimIdx === 1 ? formaterVirgulePdf(moyTrim, 2) : (trimData.t1 !== null && trimData.t1 !== undefined ? formaterVirgulePdf(trimData.t1, 2) : "");
  const valT2 = trimIdx === 2 ? formaterVirgulePdf(moyTrim, 2) : (trimData.t2 !== null && trimData.t2 !== undefined ? formaterVirgulePdf(trimData.t2, 2) : "");
  const valT3 = trimIdx === 3 ? formaterVirgulePdf(moyTrim, 2) : (trimData.t3 !== null && trimData.t3 !== undefined ? formaterVirgulePdf(trimData.t3, 2) : "");
  const valAnn = (trimIdx === 3 && trimData.annuelle !== null && trimData.annuelle !== undefined) ? formaterVirgulePdf(trimData.annuelle, 2) : "";
  const valRangAnn = (trimIdx === 3 && trimData.rangAnnuel) ? formatRangCollegeFr(trimData.rangAnnuel) : "";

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
    doc.setFontSize(isHead ? 8.5 : 8.2);
    doc.text(c1, midX + midW1 / 2, ry + 3.15, { align: "center" });
    doc.setFont("times", "bold");
    doc.setFontSize(isHead ? 8.5 : 8.6);
    doc.text(c2, midX + midW1 + midW2 / 2, ry + 3.15, { align: "center" });
  });

  doc.setLineWidth(0.55);
  doc.rect(midX, yBas, trimW, lignesTrim.length * midRowH);
  doc.setLineWidth(0.22);

  // 6C. Bas Droite (bien large, aligné au bas du bloc de gauche) : Cadre "Appréciation et décision du conseil des professeurs"
  const trimBottom = yBas + lignesTrim.length * midRowH;
  const boxX = rightAreaX;
  const boxW = rightAreaW;
  const boxY = trimBottom + 2.5;
  const boxH = leftTableBottom - boxY;
  const boxCenter = boxX + boxW / 2;
  const headerBoxH = 6.8;

  doc.setLineWidth(0.6);
  doc.rect(boxX, boxY, boxW, boxH);
  doc.setLineWidth(0.28);
  doc.line(boxX, boxY + headerBoxH, boxX + boxW, boxY + headerBoxH);

  doc.setFont("times", "bold");
  doc.setFontSize(8.8);
  doc.text("APPRÉCIATION ET DÉCISION DU CONSEIL DES PROFESSEURS", boxCenter, boxY + 4.7, { align: "center" });

  const moyPourConseil = (trimIdx === 3 && trimData.annuelle !== null && trimData.annuelle !== undefined)
    ? trimData.annuelle
    : moyTrim;
  const appGenerale = typeof getAppreciationTravailCollege === "function"
    ? getAppreciationTravailCollege(moyPourConseil)
    : `Travail ${typeof getAppreciationCollege === "function" ? getAppreciationCollege(moyPourConseil) : (res.mention || "Passable")}`;
  const decisionConseil = (trimIdx === 3 && typeof getDecisionConseilCollege === "function")
    ? getDecisionConseilCollege(moyPourConseil)
    : "";

  if (decisionConseil) {
    doc.setFont("times", "bold");
    doc.setFontSize(12);
    doc.text(appGenerale, boxCenter, boxY + headerBoxH + 6.5, { align: "center" });
    doc.setFont("times", "bold");
    doc.setFontSize(10.5);
    doc.text(`Décision : ${decisionConseil}`, boxCenter, boxY + headerBoxH + 13.5, { align: "center" });
  } else {
    doc.setFont("times", "bold");
    doc.setFontSize(12);
    doc.text(appGenerale, boxCenter, boxY + headerBoxH + 10, { align: "center" });
  }

  // ── 7. SIGNATURES EN BAS : TITULAIRE À GAUCHE & DIRECTEUR À DROITE (descendues pour occuper l'espace libre en bas) ──
  const ySign = Math.max(leftTableBottom + 5.5, 253);
  const yNomSign = Math.min(ySign + 18, 277.5);
  const yFait = Math.min(yNomSign + 5.5, 283.2);

  // Bas gauche : Titulaire
  const leftSignCenter = 38;
  doc.setFont("times", "bold");
  doc.setFontSize(9.2);
  doc.text("Nom et Signature du Titulaire", leftSignCenter, ySign, { align: "center" });
  if (nomTitulaire && nomTitulaire !== "Enseignant non assigné") {
    doc.setFont("times", "bold");
    doc.setFontSize(9);
    doc.text(nomTitulaire, leftSignCenter, yNomSign, { align: "center" });
  }

  // Bas droite : Directeur
  const rightSignCenter = 172;
  doc.setFont("times", "bold");
  doc.setFontSize(9.3);
  doc.text("Le Directeur", rightSignCenter, ySign, { align: "center" });
  doc.setFont("times", "bold");
  doc.setFontSize(9);
  doc.text(nomDirecteur, rightSignCenter, yNomSign, { align: "center" });

  // Date & lieu centrés en bas
  const lieuFait = ecole.lieu ? `Fait à ${ecole.lieu} le` : "Fait le";
  const dateFmt = new Date().toLocaleDateString("fr-FR");
  doc.setFont("times", "bold");
  doc.setFontSize(8.5);
  doc.text(`${lieuFait}  ${dateFmt}`, 105, yFait, { align: "center" });

  // ── 8. PIED DE PAGE OFFICIEL ──
  doc.setFont("times", "bolditalic");
  doc.setFontSize(8.5);
  doc.text("Aucune réclamation ne sera acceptée un (1) mois après la remise des bulletins", 105, 288.5, { align: "center" });
}

function dessinerPageBulletin(doc, classe, periode, eleve, res, nbTotal, estNouvellePage = false, contexte = {}) {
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
  if (classe.enseignant_nom) {
    doc.setFont("helvetica", "normal");
    doc.text(`Titulaire : ${(classe.enseignant_titre || "M.")} ${classe.enseignant_nom}`, 163, yD, { align: "center" });
    yD += 3.2;
  }

  // Bandeau central complet de l'école (sous les 3 colonnes)
  let yPrim = Math.max(yG, yD, 27.5) + 4.5;
  doc.setFont("helvetica", "bold");
  let fsPrimNom = 14;
  doc.setFontSize(fsPrimNom);
  const nomPrim = (infosEcole.nom || "COMPLEXE SCOLAIRE").toUpperCase();
  if (doc.getTextWidth(nomPrim) > 184) {
    fsPrimNom = Math.max(9.5, Math.floor((14 * 184) / doc.getTextWidth(nomPrim)));
    doc.setFontSize(fsPrimNom);
  }
  doc.text(nomPrim, 105, yPrim, { align: "center" });
  yPrim += 4.2;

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
  doc.setFontSize(9);
  doc.text(`Nom & Prénoms : ${eleve.nom}`, 16, yBoxEleve + 6.4);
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
      valign: "middle"
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: "bold",
      halign: "center",
      lineWidth: 0.2,
      lineColor: [71, 85, 105]
    },
    columnStyles: colStyles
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
  doc.text(`Rang : ${formatRangFr(res.rang || 1)} sur ${nbTotal || 1}`, 130, finalY + 12.5);
  doc.text(`Mention : ${res.mention || "—"}`, 168, finalY + 12.5);

  // Cadre Décision
  doc.roundedRect(12, finalY + 21, 186, 9, 1.5, 1.5, "S");
  doc.setFontSize(9.5);
  const texteDecision = res.admis ? "DÉCISION DU CONSEIL : ADMIS(E)" : "DÉCISION DU CONSEIL : AJOURNÉ(E)";
  doc.text(texteDecision, 105, finalY + 27, { align: "center" });

  // Signatures
  const ySign = Math.min(finalY + 40, 256);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("L'Enseignant(e) Titulaire", 45, ySign, { align: "center" });
  if (classe.enseignant_nom) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(`${classe.enseignant_titre || "M."} ${classe.enseignant_nom}`, 45, ySign + 4.5, { align: "center" });
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("Le Chef d'Établissement", 165, ySign, { align: "center" });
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
  const ecole = classe.ecoles || {};
  const okLogo = await verifierLogoEcoleAvantAction(ecole);
  if (!okLogo) return;

  await executerAvecControleQuota(ecole, 1, async () => {
    afficherNotificationPdf(`⏳ Génération du bulletin de <b>${eleve.nom}</b>...`, "chargement");
    try {
      await chargerJsPdf();
      const contexte = estCollege(classe.niveau_base)
        ? await chargerContexteBulletinCollegePdf({ classe, periode, rapport, effectifClasse })
        : {};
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
  const ecole = classe.ecoles || {};
  const okLogo = await verifierLogoEcoleAvantAction(ecole);
  if (!okLogo) return;

  const nbBulletins = rapport.resultats.length || 1;
  await executerAvecControleQuota(ecole, nbBulletins, async () => {
    afficherNotificationPdf(`⏳ Génération des ${rapport.resultats.length} bulletins de la classe...`, "chargement");
    try {
      await chargerJsPdf();
      const contexte = estCollege(classe.niveau_base)
        ? await chargerContexteBulletinCollegePdf({ classe, periode, eleves, rapport, effectifClasse: eleves?.length || rapport.resultats.length })
        : {};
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

    // Cadre principal du coupon (carte centrée, élégante et imprimable)
    const x = 18;
    const y = 20;
    const w = 174;
    const h = 152;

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
    const matieresListe = typeof parserMatieresProfil === "function"
      ? parserMatieresProfil(coupon?.matiere)
      : (coupon?.matiere ? String(coupon.matiere).split(",").map(s => s.trim()).filter(Boolean) : []);
    const matiereLibelle = matieresListe.length ? matieresListe.join(", ") : "";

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
        if (data.column.index === 1 && (lignes[data.row.index]?.[0] === "Identifiant de connexion" || lignes[data.row.index]?.[0] === "Mot de passe initial")) {
          data.cell.styles.fillColor = [254, 249, 195];
          data.cell.styles.textColor = [15, 23, 42];
          data.cell.styles.fontSize = 11;
        }
      }
    });

    const finTableauY = (doc.lastAutoTable ? doc.lastAutoTable.finalY : y + 115) + 7;

    // Note de consigne en bas du coupon
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(217, 119, 6);
    doc.setLineWidth(0.35);
    doc.roundedRect(x + 8, finTableauY, w - 16, 18, 2, 2, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(180, 83, 9);
    doc.text("Instructions de première connexion :", x + 12, finTableauY + 6);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `Sélectionnez "${nomEcole}" sur la page de connexion, puis saisissez votre identifiant et votre mot de passe ci-dessus.`,
      x + 12,
      finTableauY + 11.5,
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

// Exposer sur l'objet window global pour tous les modules
if (typeof window !== "undefined") {
  window.telechargerPdfListeClasse = telechargerPdfListeClasse;
  window.telechargerPdfReleve = telechargerPdfReleve;
  window.telechargerPdfMerite = telechargerPdfMerite;
  window.telechargerPdfRapport = telechargerPdfRapport;
  window.telechargerPdfBulletin = telechargerPdfBulletin;
  window.telechargerPdfTousBulletins = telechargerPdfTousBulletins;
  window.telechargerPdfCouponAcces = telechargerPdfCouponAcces;
}
