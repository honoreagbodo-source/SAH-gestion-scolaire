// ============================================================
//  SAH GESTION SCOLAIRE — MODULE PWA & INSTALLATION MULTI-APPAREILS
//  Compatible Android, iPhone/iPad (iOS Safari), Windows & macOS
// ============================================================

(function () {
  if (typeof window === "undefined" || window.__SAH_PWA_INITIALIZED) return;
  window.__SAH_PWA_INITIALIZED = true;

  const STORAGE_DISMISS_KEY = "SAH_PWA_BANNER_DISMISSED_AT";
  const STORAGE_INSTALLED_KEY = "SAH_PWA_INSTALLEE";
  const DISMISS_COOLDOWN_MS = 5 * 24 * 60 * 60 * 1000; // 5 jours

  let deferredPrompt = null;
  let bannerTimer = null;
  let wasOffline = typeof navigator !== "undefined" ? navigator.onLine === false : false;

  function getUserAgent() {
    return (typeof navigator !== "undefined" && navigator.userAgent) ? navigator.userAgent.toLowerCase() : "";
  }

  function detectPlatform() {
    const ua = getUserAgent();
    const isIOS =
      /iphone|ipad|ipod/.test(ua) ||
      (typeof navigator !== "undefined" && navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isAndroid = /android/.test(ua);
    const isIOSSafari = isIOS && /safari/.test(ua) && !/crios|fxios|edgios|opios/.test(ua);
    const isMacSafari =
      !isIOS &&
      /macintosh|mac os x/.test(ua) &&
      /safari/.test(ua) &&
      !/chrome|crios|chromium|edg|opr|brave|firefox/.test(ua);
    const isFirefox = /firefox|fxios/.test(ua);

    let tab = "desktop";
    if (isIOS) tab = "ios";
    else if (isAndroid) tab = "android";

    return { isIOS, isIOSSafari, isAndroid, isMacSafari, isFirefox, tab };
  }

  function estModeStandalone() {
    try {
      if (window.matchMedia && (
        window.matchMedia("(display-mode: standalone)").matches ||
        window.matchMedia("(display-mode: window-controls-overlay)").matches
      )) {
        return true;
      }
      if (window.navigator && window.navigator.standalone === true) return true;
      if (typeof document !== "undefined" && document.referrer && document.referrer.startsWith("android-app://")) return true;
    } catch (_) {}
    return false;
  }

  function estRecemmentMasquee() {
    try {
      const ts = Number(localStorage.getItem(STORAGE_DISMISS_KEY) || 0);
      if (ts && Date.now() - ts < DISMISS_COOLDOWN_MS) return true;
    } catch (_) {}
    return false;
  }

  function injectStyles() {
    if (typeof document === "undefined" || document.getElementById("sahPwaStyles")) return;
    const style = document.createElement("style");
    style.id = "sahPwaStyles";
    style.textContent = `
      @keyframes sahPwaSlideUp {
        from { opacity: 0; transform: translateY(16px); }
        to { opacity: 1; transform: translateY(0); }
      }
      #sahPwaInstallBanner {
        position: fixed;
        right: 16px;
        bottom: 16px;
        z-index: 99990;
        width: min(390px, calc(100vw - 24px));
        background: #0A192F;
        color: #FFFFFF;
        border: 1.5px solid rgba(255, 107, 0, 0.75);
        border-radius: 16px;
        padding: 14px 16px;
        box-shadow: 0 20px 45px rgba(5, 13, 24, 0.45);
        font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
        animation: sahPwaSlideUp 0.28s ease-out;
      }
      @media (max-width: 640px) {
        #sahPwaInstallBanner {
          left: 12px;
          right: 12px;
          bottom: 12px;
          width: auto;
        }
      }
      #sahOfflineBanner {
        position: fixed;
        left: 16px;
        bottom: 16px;
        z-index: 99995;
        display: flex;
        align-items: center;
        gap: 9px;
        padding: 9px 14px;
        border-radius: 10px;
        font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
        font-size: 12.5px;
        font-weight: 700;
        color: #FFFFFF;
        box-shadow: 0 12px 26px rgba(15, 23, 42, 0.35);
      }
      #modaleGuideInstallationSah {
        position: fixed;
        inset: 0;
        z-index: 99999999;
        background: rgba(5, 13, 24, 0.76);
        backdrop-filter: blur(4px);
        -webkit-backdrop-filter: blur(4px);
        display: none;
        align-items: center;
        justify-content: center;
        padding: 14px;
        box-sizing: border-box;
        font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
      }
      @media print {
        #sahPwaInstallBanner,
        #sahOfflineBanner,
        #modaleGuideInstallationSah,
        #sahPwaToast,
        [data-pwa-install-btn] {
          display: none !important;
        }
      }
    `;
    document.head.appendChild(style);
  }

  function registerServiceWorkerIfNeeded() {
    try {
      if (!("serviceWorker" in navigator)) return;
      const host = (typeof window !== "undefined" && window.location && window.location.hostname) ? window.location.hostname.toLowerCase() : "";
      const estEnvDevOuApercu = (
        host === "localhost" ||
        host === "127.0.0.1" ||
        host.endsWith(".run.app") ||
        host.startsWith("ais-dev-") ||
        host.startsWith("ais-pre-")
      );

      if (estEnvDevOuApercu) {
        navigator.serviceWorker.getRegistrations().then((regs) => {
          regs.forEach((r) => { r.unregister().catch(() => {}); });
        }).catch(() => {});
        return;
      }

      let dejavuControleur = Boolean(navigator.serviceWorker.controller);
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (!dejavuControleur) {
          dejavuControleur = true;
          return;
        }
        try {
          const dernierReload = Number(sessionStorage.getItem("SAH_SW_RELOAD_AT") || 0);
          if (Date.now() - dernierReload > 10000) {
            sessionStorage.setItem("SAH_SW_RELOAD_AT", String(Date.now()));
            window.location.reload();
          }
        } catch (_) {}
      });

      window.addEventListener("load", () => {
        navigator.serviceWorker.getRegistration("/").then(async (reg) => {
          if (!reg) {
            const respSw = await fetch("/sw.js", { cache: "no-store" }).catch(() => null);
            const ct = respSw ? (respSw.headers.get("content-type") || "").toLowerCase() : "";
            if (respSw && respSw.ok && ct.includes("javascript")) {
              navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
            }
          } else if (typeof reg.update === "function") {
            reg.update().catch(() => {});
          }
        }).catch(() => {});
      });
    } catch (_) {}
  }

  function afficherToastPwa(message, couleur) {
    if (!document.body) return;
    const existant = document.getElementById("sahPwaToast");
    if (existant) existant.remove();

    const toast = document.createElement("div");
    toast.id = "sahPwaToast";
    toast.style.cssText = `
      position: fixed;
      top: 18px;
      right: 18px;
      z-index: 99999999;
      background: ${couleur || "#059669"};
      color: #FFFFFF;
      padding: 11px 16px;
      border-radius: 12px;
      font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
      font-size: 13px;
      font-weight: 700;
      box-shadow: 0 12px 30px rgba(15, 23, 42, 0.3);
      max-width: min(360px, calc(100vw - 32px));
    `;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => {
      try { toast.remove(); } catch (_) {}
    }, 4500);
  }

  function rafraichirBoutonsInstall() {
    if (typeof document === "undefined") return;
    const standalone = estModeStandalone();
    document.querySelectorAll("[data-pwa-install-btn]").forEach((btn) => {
      if (standalone) {
        btn.style.display = "none";
      } else {
        const displayMode = btn.getAttribute("data-pwa-display") || "";
        if (displayMode) {
          btn.style.display = displayMode;
        } else if (btn.style.display === "none") {
          btn.style.display = "";
        }
        if (deferredPrompt) {
          btn.setAttribute("title", "Installer SAH directement sur cet appareil");
        }
      }
    });

    const btnAutoModal = document.getElementById("btnPwaAutoDansModale");
    if (btnAutoModal) {
      btnAutoModal.style.display = deferredPrompt && !standalone ? "flex" : "none";
    }
  }

  function masquerBanniereInstall(memoriser) {
    const banner = document.getElementById("sahPwaInstallBanner");
    if (banner) banner.remove();
    if (memoriser) {
      try {
        localStorage.setItem(STORAGE_DISMISS_KEY, String(Date.now()));
      } catch (_) {}
    }
  }

  function changerOngletGuidePwa(tab) {
    const cible = tab === "ios" || tab === "android" || tab === "desktop" ? tab : "android";
    ["android", "ios", "desktop"].forEach((k) => {
      const panel = document.getElementById("sahPwaPanel_" + k);
      const btn = document.getElementById("sahPwaTab_" + k);
      if (panel) panel.style.display = k === cible ? "block" : "none";
      if (btn) {
        if (k === cible) {
          btn.style.background = "#0A192F";
          btn.style.color = "#FFFFFF";
          btn.style.borderColor = "#0A192F";
        } else {
          btn.style.background = "#FFFFFF";
          btn.style.color = "#334155";
          btn.style.borderColor = "#CBD5E1";
        }
      }
    });
  }

  function fermerGuideInstallationSah() {
    const modal = document.getElementById("modaleGuideInstallationSah");
    if (modal) modal.style.display = "none";
  }

  function ouvrirGuideInstallationSah(ongletForce) {
    if (typeof document === "undefined" || !document.body) return;
    injectStyles();

    let modal = document.getElementById("modaleGuideInstallationSah");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "modaleGuideInstallationSah";
      modal.addEventListener("click", (e) => {
        if (e.target === modal) fermerGuideInstallationSah();
      });
      modal.innerHTML = `
        <div style="width:100%;max-width:500px;max-height:90vh;overflow-y:auto;background:#FFFFFF;border-radius:18px;box-shadow:0 25px 60px rgba(5,13,24,0.45);border:1px solid #E2E8F0;overflow:hidden;">
          <div style="background:linear-gradient(135deg,#0A192F 0%,#162C4E 100%);color:#FFFFFF;padding:18px 20px;display:flex;align-items:center;justify-content:space-between;gap:12px;">
            <div style="display:flex;align-items:center;gap:12px;">
              <img src="/pwa-192x192.png" alt="SAH" style="width:42px;height:42px;border-radius:10px;border:1.5px solid rgba(255,107,0,0.6);flex-shrink:0;" />
              <div>
                <h3 style="margin:0;font-size:16px;font-weight:800;color:#FFFFFF;">Installer l'application SAH</h3>
                <p style="margin:2px 0 0 0;font-size:12px;color:#CBD5E1;">Accès rapide sur l'écran d'accueil, sans barre de navigateur</p>
              </div>
            </div>
            <button type="button" id="btnFermerGuidePwaCroix" aria-label="Fermer" style="background:none;border:none;color:#94A3B8;font-size:24px;line-height:1;cursor:pointer;padding:4px;">&times;</button>
          </div>

          <div style="padding:18px 20px;">
            <button type="button" id="btnPwaAutoDansModale" style="display:none;width:100%;align-items:center;justify-content:center;gap:8px;padding:11px 16px;margin-bottom:14px;border:none;border-radius:10px;background:linear-gradient(135deg,#FF6B00,#EA580C);color:#FFFFFF;font-size:13.5px;font-weight:800;cursor:pointer;box-shadow:0 6px 16px rgba(255,107,0,0.28);">
              <span>⚡ Installer automatiquement en 1 clic</span>
            </button>

            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:16px;">
              <button type="button" id="sahPwaTab_android" style="padding:8px 6px;border-radius:9px;border:1px solid #CBD5E1;font-size:12px;font-weight:700;cursor:pointer;">🤖 Android</button>
              <button type="button" id="sahPwaTab_ios" style="padding:8px 6px;border-radius:9px;border:1px solid #CBD5E1;font-size:12px;font-weight:700;cursor:pointer;">🍏 iPhone / iPad</button>
              <button type="button" id="sahPwaTab_desktop" style="padding:8px 6px;border-radius:9px;border:1px solid #CBD5E1;font-size:12px;font-weight:700;cursor:pointer;">💻 Windows / Mac</button>
            </div>

            <div id="sahPwaPanel_android" style="display:none;font-size:13px;color:#1E293B;line-height:1.6;">
              <div style="background:#FFF7ED;border:1px solid #FED7AA;border-radius:10px;padding:12px 14px;margin-bottom:10px;">
                <b style="color:#C2410C;">Sur téléphone ou tablette Android (Chrome / Edge) :</b>
              </div>
              <ol style="margin:0;padding-left:20px;display:grid;gap:8px;">
                <li>Appuyez sur le menu <b>⋮</b> (3 points en haut à droite du navigateur).</li>
                <li>Choisissez <b>« Installer l'application »</b> ou <b>« Ajouter à l'écran d'accueil »</b>.</li>
                <li>Confirmez en appuyant sur <b>Installer</b>. L'icône SAH apparaîtra avec vos applications.</li>
              </ol>
            </div>

            <div id="sahPwaPanel_ios" style="display:none;font-size:13px;color:#1E293B;line-height:1.6;">
              <div style="background:#EFF6FF;border:1px solid #BFDBFE;border-radius:10px;padding:12px 14px;margin-bottom:10px;">
                <b style="color:#1E3A8A;">Sur iPhone ou iPad (utilisez Safari) :</b>
              </div>
              <ol style="margin:0;padding-left:20px;display:grid;gap:8px;">
                <li>Ouvrez ce site dans <b>Safari</b> (si vous êtes sur WhatsApp/Chrome, appuyez sur Partager puis « Ouvrir dans Safari »).</li>
                <li>Appuyez sur l'icône <b>Partager</b> <span style="display:inline-block;padding:1px 7px;background:#F1F5F9;border:1px solid #CBD5E1;border-radius:6px;font-weight:800;">⬆️</span> en bas de l'écran (ou en haut sur iPad).</li>
                <li>Faites défiler et appuyez sur <b>« Sur l'écran d'accueil »</b> ➕, puis sur <b>Ajouter</b>.</li>
              </ol>
            </div>

            <div id="sahPwaPanel_desktop" style="display:none;font-size:13px;color:#1E293B;line-height:1.6;">
              <div style="background:#F8FAFC;border:1px solid #CBD5E1;border-radius:10px;padding:12px 14px;margin-bottom:10px;">
                <b style="color:#0A192F;">Sur ordinateur (Windows, Mac, Chromebook) :</b>
              </div>
              <ul style="margin:0;padding-left:20px;display:grid;gap:8px;">
                <li><b>Google Chrome / Microsoft Edge :</b> Cliquez sur l'icône <b>Installer (⊕)</b> à droite dans la barre d'adresse, ou ouvrez le menu <b>⋮ / ⋯ → Installer SAH</b>.</li>
                <li><b>Safari sur Mac :</b> Dans la barre de menus en haut, cliquez sur <b>Fichier → Ajouter au Dock</b>.</li>
              </ul>
            </div>

            <button type="button" id="btnFermerGuidePwaBas" style="margin-top:16px;width:100%;padding:10px;border:1px solid #CBD5E1;border-radius:10px;background:#F8FAFC;color:#0F172A;font-size:13px;font-weight:700;cursor:pointer;">
              Compris, fermer
            </button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);

      document.getElementById("btnFermerGuidePwaCroix")?.addEventListener("click", fermerGuideInstallationSah);
      document.getElementById("btnFermerGuidePwaBas")?.addEventListener("click", fermerGuideInstallationSah);
      document.getElementById("sahPwaTab_android")?.addEventListener("click", () => changerOngletGuidePwa("android"));
      document.getElementById("sahPwaTab_ios")?.addEventListener("click", () => changerOngletGuidePwa("ios"));
      document.getElementById("sahPwaTab_desktop")?.addEventListener("click", () => changerOngletGuidePwa("desktop"));
      document.getElementById("btnPwaAutoDansModale")?.addEventListener("click", () => {
        installerApplicationSah(true);
      });
    }

    const platform = detectPlatform();
    changerOngletGuidePwa(ongletForce || platform.tab);
    rafraichirBoutonsInstall();
    modal.style.display = "flex";
  }

  async function installerApplicationSah(depuisModale) {
    if (estModeStandalone()) {
      afficherToastPwa("L'application SAH est déjà ouverte en mode installé.", "#0A192F");
      return false;
    }

    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice && choice.outcome === "accepted") {
          deferredPrompt = null;
          try { localStorage.setItem(STORAGE_INSTALLED_KEY, "true"); } catch (_) {}
          masquerBanniereInstall(false);
          fermerGuideInstallationSah();
          rafraichirBoutonsInstall();
          afficherToastPwa("Application SAH installée avec succès !", "#059669");
          return true;
        }
        return false;
      } catch (_) {
        if (!depuisModale) ouvrirGuideInstallationSah();
        return false;
      }
    }

    ouvrirGuideInstallationSah();
    return false;
  }

  function peutAfficherBanniereFlottante() {
    if (typeof document === "undefined" || !document.body) return false;
    if (estModeStandalone()) return false;
    if (estRecemmentMasquee()) return false;
    if (document.documentElement.classList.contains("mode-dashboard-direct")) return false;
    // Éviter toute superposition avec la bannière CGU si celle-ci est visible
    const cgu = document.getElementById("banniereConsentementCgu");
    if (cgu && cgu.offsetParent !== null) return false;
    // Ne pas afficher sur les pages dédiées uniquement à l'impression brute
    const path = (window.location.pathname || "").toLowerCase();
    if (path.endsWith("/imprimer.html") || path.endsWith("/bulletin.html") || path.endsWith("/rapport.html")) {
      return false;
    }
    return true;
  }

  function afficherBanniereInstallSiEligible() {
    if (typeof document === "undefined" || !document.body) return;
    if (document.getElementById("sahPwaInstallBanner")) return;
    if (!peutAfficherBanniereFlottante()) return;

    // Si déjà installé selon mémoire et pas de prompt natif reçu, ne pas harceler
    let dejaInstalle = false;
    try { dejaInstalle = localStorage.getItem(STORAGE_INSTALLED_KEY) === "true"; } catch (_) {}
    if (dejaInstalle && !deferredPrompt) return;

    injectStyles();
    const platform = detectPlatform();

    let sousTitre = "Installez l'application sur téléphone ou ordinateur pour un accès direct.";
    let labelBtn = "📲 Installer l'app";
    if (deferredPrompt) {
      sousTitre = "Installation en 1 clic — fonctionne sur Android, Windows & Mac.";
      labelBtn = "📲 Installer maintenant";
    } else if (platform.isIOS) {
      sousTitre = "Ajoutez SAH sur votre écran d'accueil iPhone / iPad en 2 gestes.";
      labelBtn = "📲 Installer sur iPhone";
    }

    const banner = document.createElement("div");
    banner.id = "sahPwaInstallBanner";
    banner.setAttribute("role", "dialog");
    banner.setAttribute("aria-label", "Installer l'application SAH");
    banner.innerHTML = `
      <div style="display:flex;align-items:flex-start;gap:12px;">
        <img src="/pwa-192x192.png" alt="SAH" style="width:44px;height:44px;border-radius:11px;border:1.5px solid rgba(255,107,0,0.65);flex-shrink:0;" />
        <div style="flex:1;min-width:0;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <strong style="font-size:13.5px;font-weight:800;color:#FFFFFF;line-height:1.25;">Installer l'application SAH</strong>
            <button type="button" id="btnFermerPwaBanner" aria-label="Fermer" style="background:none;border:none;color:#94A3B8;font-size:18px;line-height:1;cursor:pointer;padding:0 2px;">&times;</button>
          </div>
          <p id="sahPwaBannerDesc" style="margin:4px 0 10px 0;font-size:12px;color:#CBD5E1;line-height:1.4;"></p>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <button type="button" id="btnAccepterPwaBanner" style="flex:1;min-width:140px;padding:8px 12px;border:none;border-radius:9px;background:linear-gradient(135deg,#FF6B00,#EA580C);color:#FFFFFF;font-size:12.5px;font-weight:800;cursor:pointer;box-shadow:0 4px 12px rgba(255,107,0,0.32);"></button>
            <button type="button" id="btnPlusTardPwaBanner" style="padding:8px 10px;border:1px solid rgba(148,163,184,0.4);border-radius:9px;background:transparent;color:#CBD5E1;font-size:12px;font-weight:600;cursor:pointer;">Plus tard</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(banner);

    const descEl = document.getElementById("sahPwaBannerDesc");
    const btnAccepter = document.getElementById("btnAccepterPwaBanner");
    if (descEl) descEl.textContent = sousTitre;
    if (btnAccepter) btnAccepter.textContent = labelBtn;

    document.getElementById("btnFermerPwaBanner")?.addEventListener("click", () => masquerBanniereInstall(true));
    document.getElementById("btnPlusTardPwaBanner")?.addEventListener("click", () => masquerBanniereInstall(true));
    document.getElementById("btnAccepterPwaBanner")?.addEventListener("click", () => installerApplicationSah(false));
  }

  function planifierBanniere() {
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => {
      if (!peutAfficherBanniereFlottante()) {
        // Réessayer plus tard si la bannière CGU ou le loader était actif
        setTimeout(() => {
          if (peutAfficherBanniereFlottante()) afficherBanniereInstallSiEligible();
        }, 4000);
        return;
      }
      afficherBanniereInstallSiEligible();
    }, 2000);
  }

  function mettreAJourStatutReseau() {
    if (typeof document === "undefined" || !document.body) return;
    injectStyles();
    const isOnline = typeof navigator !== "undefined" ? navigator.onLine !== false : true;
    let badge = document.getElementById("sahOfflineBanner");

    if (!isOnline) {
      wasOffline = true;
      if (!badge) {
        badge = document.createElement("div");
        badge.id = "sahOfflineBanner";
        document.body.appendChild(badge);
      }
      badge.style.background = "#B45309";
      badge.style.border = "1px solid #F59E0B";
      badge.innerHTML = `<span style="width:8px;height:8px;border-radius:50%;background:#FEF3C7;display:inline-block;"></span><span>Mode hors ligne — Vérifiez votre connexion pour enregistrer</span>`;
    } else if (wasOffline) {
      wasOffline = false;
      if (!badge) {
        badge = document.createElement("div");
        badge.id = "sahOfflineBanner";
        document.body.appendChild(badge);
      }
      badge.style.background = "#059669";
      badge.style.border = "1px solid #34D399";
      badge.innerHTML = `<span style="width:8px;height:8px;border-radius:50%;background:#ECFDF5;display:inline-block;"></span><span>Connexion internet rétablie</span>`;
      setTimeout(() => {
        try { document.getElementById("sahOfflineBanner")?.remove(); } catch (_) {}
      }, 3000);
    } else if (badge) {
      badge.remove();
    }
  }

  // Événement natif Chromium / Android / Desktop (Chrome, Edge, Brave, Samsung Internet)
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    try { localStorage.removeItem(STORAGE_INSTALLED_KEY); } catch (_) {}
    rafraichirBoutonsInstall();
    // Mettre à jour le texte de la bannière si elle est déjà affichée
    const descEl = document.getElementById("sahPwaBannerDesc");
    const btnEl = document.getElementById("btnAccepterPwaBanner");
    if (descEl) descEl.textContent = "Installation en 1 clic — fonctionne sur Android, Windows & Mac.";
    if (btnEl) btnEl.textContent = "📲 Installer maintenant";
    planifierBanniere();
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    try { localStorage.setItem(STORAGE_INSTALLED_KEY, "true"); } catch (_) {}
    masquerBanniereInstall(false);
    fermerGuideInstallationSah();
    rafraichirBoutonsInstall();
    afficherToastPwa("Application SAH installée sur votre appareil !", "#059669");
  });

  window.addEventListener("online", mettreAJourStatutReseau);
  window.addEventListener("offline", mettreAJourStatutReseau);

  function initPwaUi() {
    injectStyles();
    rafraichirBoutonsInstall();
    mettreAJourStatutReseau();
    planifierBanniere();
  }

  registerServiceWorkerIfNeeded();

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initPwaUi);
    } else {
      initPwaUi();
    }
  }

  window.installerApplicationSah = installerApplicationSah;
  window.ouvrirGuideInstallationSah = ouvrirGuideInstallationSah;
  window.fermerGuideInstallationSah = fermerGuideInstallationSah;
  window.SAH_PWA = {
    installer: installerApplicationSah,
    ouvrirGuide: ouvrirGuideInstallationSah,
    fermerGuide: fermerGuideInstallationSah,
    masquerBanniere: masquerBanniereInstall,
    rafraichirBoutons: rafraichirBoutonsInstall,
    estInstalle: estModeStandalone,
    aPromptNatif: () => Boolean(deferredPrompt),
  };
})();
