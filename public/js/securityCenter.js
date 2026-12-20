// ============================================================
//  SAH SECURITY CENTER — CLIENT DE SURVEILLANCE, ANTI-FORCE BRUTE,
//  HISTORIQUE IMMUABLE, ALERTES & SAUVEGARDES
//  RÈGLE : Aucune clé service_role côté client. Toute donnée sensible
//          (mot de passe, jeton, clé) est automatiquement masquée.
// ============================================================

(function () {
  const SAH_SEC_LOCAL_LOGS = "SAH_SECURITY_AUDIT_LOCAL";
  const SAH_SEC_LOCAL_ALERTS = "SAH_SECURITY_ALERTS_LOCAL";
  const SAH_SEC_LOCAL_LOGINS = "SAH_SECURITY_LOGINS_LOCAL";
  const SAH_SEC_LOCAL_BACKUPS = "SAH_SECURITY_BACKUPS_LOCAL";

  const CLES_SENSIBLES = [
    "mot_de_passe", "password", "password_hash", "cle", "cle_hash",
    "cle_recuperation", "code_temporaire", "code_temporaire_hash",
    "token", "access_token", "refresh_token", "secret", "api_key",
    "service_role", "authorization", "logo_url"
  ];

  function _lireLocal(cle, def = []) {
    if (typeof localStorage === "undefined") return def;
    try {
      const val = JSON.parse(localStorage.getItem(cle) || "null");
      return Array.isArray(val) ? val : def;
    } catch (_) {
      return def;
    }
  }

  function _ecrireLocal(cle, liste, max = 300) {
    if (typeof localStorage === "undefined") return;
    try {
      localStorage.setItem(cle, JSON.stringify((Array.isArray(liste) ? liste : []).slice(0, max)));
    } catch (_) {}
  }

  function _detecterAppareilInfo() {
    try {
      if (typeof navigator === "undefined" || !navigator.userAgent) return "Navigateur inconnu";
      const ua = navigator.userAgent;
      let os = "Appareil";
      if (/android/i.test(ua)) os = "Android";
      else if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
      else if (/Windows/i.test(ua)) os = "Windows";
      else if (/Mac OS X|Macintosh/i.test(ua)) os = "Mac";
      else if (/Linux/i.test(ua)) os = "Linux";
      let nav = "Navigateur";
      if (/Edg\//i.test(ua)) nav = "Edge";
      else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) nav = "Chrome";
      else if (/Firefox\//i.test(ua)) nav = "Firefox";
      else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) nav = "Safari";
      const type = /Mobi|Android|iPhone|iPad/i.test(ua) ? "Mobile" : "PC";
      return `${os} (${type}) · ${nav}`;
    } catch (_) {
      return "Navigateur";
    }
  }

  function _masquerChampsSensibles(obj) {
    if (!obj || typeof obj !== "object") return obj;
    if (Array.isArray(obj)) return obj.map(_masquerChampsSensibles);
    const out = {};
    Object.keys(obj).forEach(k => {
      if (CLES_SENSIBLES.includes(k.toLowerCase())) {
        out[k] = "[MASQUÉ]";
      } else if (obj[k] && typeof obj[k] === "object") {
        out[k] = _masquerChampsSensibles(obj[k]);
      } else {
        out[k] = obj[k];
      }
    });
    return out;
  }

  function _estUuid(v) {
    return typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
  }

  function _aSupabaseRpc() {
    return typeof supabaseClient !== "undefined" && supabaseClient && typeof supabaseClient.rpc === "function";
  }

  function _aSupabaseFrom() {
    return typeof supabaseClient !== "undefined" && supabaseClient && typeof supabaseClient.from === "function";
  }

  function _masquerIdentifiant(ident) {
    const s = String(ident || "").trim().toLowerCase();
    return s.slice(0, 120);
  }

  async function _avecTimeout(promise, ms = 2500) {
    return Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))
    ]);
  }

  // ─── 1. ANTI-FORCE BRUTE (CONNEXION) ────────────────────────────────────────
  async function verifierBlocageConnexionSecurisee(identifiant) {
    const ident = _masquerIdentifiant(identifiant);
    if (!ident) return { bloque: false, echecs: 0 };

    // Vérification serveur prioritaire
    if (_aSupabaseRpc()) {
      try {
        const res = await _avecTimeout(supabaseClient.rpc("verifier_blocage_connexion", { p_identifiant: ident }), 2000);
        if (res && !res.error && res.data && typeof res.data === "object") {
          return res.data;
        }
      } catch (_) {}
    }

    // Repli local (15 min / 5 échecs)
    const now = Date.now();
    const fenetre = 15 * 60 * 1000;
    const echecs = _lireLocal(SAH_SEC_LOCAL_LOGINS, []).filter(x =>
      x && x.identifier_masked === ident && !x.success && (now - (Date.parse(x.created_at || 0) || 0)) < fenetre
    );
    if (echecs.length >= 5) {
      const dernierTs = Math.max(...echecs.map(x => Date.parse(x.created_at || 0) || 0));
      const fin = dernierTs + fenetre;
      if (fin > now) {
        return {
          bloque: true,
          echecs: echecs.length,
          bloque_jusqua: new Date(fin).toISOString(),
          secondes_restantes: Math.max(1, Math.floor((fin - now) / 1000))
        };
      }
    }
    return { bloque: false, echecs: echecs.length };
  }

  async function enregistrerTentativeConnexionSecurisee({ identifiant, ecoleId = null, success = false, reason = "" } = {}) {
    const ident = _masquerIdentifiant(identifiant);
    const device = _detecterAppareilInfo();
    const ecoleUuid = _estUuid(String(ecoleId || "")) ? String(ecoleId) : null;
    const nowIso = new Date().toISOString();

    const localEntry = {
      id: "login_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
      created_at: nowIso,
      identifier_masked: ident,
      ecole_id: ecoleUuid,
      success: Boolean(success),
      reason: String(reason || (success ? "Connexion réussie" : "Identifiants invalides")).slice(0, 160),
      ip_address: "",
      device_info: device
    };
    const logins = _lireLocal(SAH_SEC_LOCAL_LOGINS, []);
    logins.unshift(localEntry);
    _ecrireLocal(SAH_SEC_LOCAL_LOGINS, logins, 250);

    const logEntry = {
      id: "audit_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
      created_at: nowIso,
      user_email: ident,
      user_role: (ident === "honoreagbodo@gmail.com" || ident === "honore") ? "super_admin" : "",
      ecole_id: ecoleUuid,
      table_name: "auth",
      operation: success ? "LOGIN_OK" : "LOGIN_FAIL",
      severity: (success && (ident === "honoreagbodo@gmail.com" || ident === "honore")) ? "warning" : (success ? "info" : "warning"),
      details: localEntry.reason,
      device_info: device,
      status: success ? "success" : "failed",
      source: "local"
    };
    const logs = _lireLocal(SAH_SEC_LOCAL_LOGS, []);
    logs.unshift(logEntry);
    _ecrireLocal(SAH_SEC_LOCAL_LOGS, logs, 400);

    // Alerte locale si force brute
    if (!success && ident) {
      const fenetre = 15 * 60 * 1000;
      const nbEchecs = logins.filter(x => x.identifier_masked === ident && !x.success && (Date.now() - (Date.parse(x.created_at || 0) || 0)) < fenetre).length;
      if (nbEchecs === 5 || nbEchecs === 10) {
        const alertes = _lireLocal(SAH_SEC_LOCAL_ALERTS, []);
        alertes.unshift({
          id: "alert_" + Date.now(),
          created_at: nowIso,
          alert_type: "brute_force",
          severity: "critical",
          title: "Tentatives répétées de connexion détectées",
          description: `${nbEchecs} échecs en 15 min sur « ${ident} ».`,
          user_email: ident,
          ecole_id: ecoleUuid,
          status: "open",
          source: "local"
        });
        _ecrireLocal(SAH_SEC_LOCAL_ALERTS, alertes, 100);
      }
    }

    if (_aSupabaseRpc()) {
      try {
        await _avecTimeout(supabaseClient.rpc("enregistrer_tentative_connexion", {
          p_identifiant: ident,
          p_ecole_id: ecoleUuid,
          p_success: Boolean(success),
          p_reason: localEntry.reason,
          p_device_info: device
        }), 1800);
      } catch (_) {}
    }
    return { ok: true };
  }

  // ─── 2. JOURNALISATION CLIENT (DÉCONNEXION, ACCÈS REFUSÉ, ETC.) ──────────────
  async function journaliserEvenementSecurite({
    operation = "CUSTOM",
    severity = "info",
    tableName = "app",
    ecoleId = null,
    details = "",
    status = "success"
  } = {}) {
    const device = _detecterAppareilInfo();
    const profil = (typeof window !== "undefined" && window.MON_PROFIL_ACTIF) ? window.MON_PROFIL_ACTIF : null;
    const ecoleUuid = _estUuid(String(ecoleId || profil?.ecole_id || "")) ? String(ecoleId || profil?.ecole_id) : null;
    const nowIso = new Date().toISOString();

    const entree = {
      id: "audit_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
      created_at: nowIso,
      user_id: profil?.id || null,
      user_email: profil?.email || profil?.identifiant || "",
      user_role: profil?.role || "",
      ecole_id: ecoleUuid,
      table_name: String(tableName || "app").slice(0, 60),
      operation: String(operation || "CUSTOM").toUpperCase().slice(0, 30),
      severity: ["info", "warning", "critical"].includes(severity) ? severity : "info",
      details: String(details || "").slice(0, 350),
      device_info: device,
      status: ["success", "blocked", "failed"].includes(status) ? status : "success",
      source: "local"
    };

    const logs = _lireLocal(SAH_SEC_LOCAL_LOGS, []);
    logs.unshift(entree);
    _ecrireLocal(SAH_SEC_LOCAL_LOGS, logs, 400);

    if (_aSupabaseRpc()) {
      try {
        await _avecTimeout(supabaseClient.rpc("journaliser_evenement_securite_client", {
          p_operation: entree.operation,
          p_severity: entree.severity,
          p_table_name: entree.table_name,
          p_ecole_id: ecoleUuid,
          p_details: entree.details,
          p_device_info: device,
          p_status: entree.status
        }), 1800);
      } catch (_) {}
    }
    return { ok: true };
  }

  // ─── 3. LECTURE SAH SECURITY CENTER (SUPER ADMIN UNIQUEMENT) ────────────────
  async function chargerEtatSecurite() {
    let erreurServeur = null;
    if (_aSupabaseRpc()) {
      try {
        const res = await _avecTimeout(supabaseClient.rpc("sah_security_resumer_etat"), 3000);
        if (!res.error && res.data) {
          return { etat: res.data, source: "supabase", erreurServeur: null };
        }
        erreurServeur = res.error;
      } catch (e) {
        erreurServeur = e;
      }
    }

    const logs = _lireLocal(SAH_SEC_LOCAL_LOGS, []);
    const alerts = _lireLocal(SAH_SEC_LOCAL_ALERTS, []);
    const logins = _lireLocal(SAH_SEC_LOCAL_LOGINS, []);
    const backups = _lireLocal(SAH_SEC_LOCAL_BACKUPS, []);
    const seuil24h = Date.now() - 86400000;
    const alertesOuvertes = alerts.filter(a => a.status === "open").length;
    const alertesCritiques = alerts.filter(a => a.status === "open" && a.severity === "critical").length;

    return {
      source: "local",
      erreurServeur,
      etat: {
        statut: alertesCritiques > 0 ? "critique" : (alertesOuvertes > 0 ? "attention" : "sain"),
        alertes_ouvertes: alertesOuvertes,
        alertes_critiques: alertesCritiques,
        connexions_ok_24h: logins.filter(l => l.success && (Date.parse(l.created_at || 0) || 0) >= seuil24h).length,
        connexions_ko_24h: logins.filter(l => !l.success && (Date.parse(l.created_at || 0) || 0) >= seuil24h).length,
        modifications_24h: logs.filter(l => ["INSERT", "UPDATE"].includes(l.operation) && (Date.parse(l.created_at || 0) || 0) >= seuil24h).length,
        suppressions_24h: logs.filter(l => l.operation === "DELETE" && (Date.parse(l.created_at || 0) || 0) >= seuil24h).length,
        total_logs: logs.length,
        derniere_sauvegarde: backups[0]?.created_at || null
      }
    };
  }

  async function rechercherLogsSecurite({
    dateDebut = null,
    dateFin = null,
    ecoleId = null,
    operation = "",
    severity = "",
    recherche = "",
    limite = 200
  } = {}) {
    let serveur = [];
    let erreurServeur = null;

    if (_aSupabaseRpc()) {
      try {
        const res = await _avecTimeout(supabaseClient.rpc("sah_security_consulter_logs", {
          p_date_debut: dateDebut || null,
          p_date_fin: dateFin || null,
          p_ecole_id: (ecoleId && _estUuid(ecoleId)) ? ecoleId : null,
          p_operation: operation || null,
          p_severity: severity || null,
          p_recherche: recherche || null,
          p_limite: limite
        }), 3500);
        if (!res.error && Array.isArray(res.data)) {
          serveur = res.data.map(r => ({ ...r, source: "supabase" }));
        } else {
          erreurServeur = res.error;
        }
      } catch (e) {
        erreurServeur = e;
      }
    }

    const locaux = _lireLocal(SAH_SEC_LOCAL_LOGS, []);
    const fusion = [...serveur];
    const vus = new Set(serveur.map(x => `${x.operation}|${x.user_email || ""}|${String(x.created_at || "").slice(0, 16)}|${x.details || ""}`));
    locaux.forEach(x => {
      if (!x) return;
      const k = `${x.operation}|${x.user_email || ""}|${String(x.created_at || "").slice(0, 16)}|${x.details || ""}`;
      if (!vus.has(k)) fusion.push({ ...x, source: "local" });
    });

    const tDeb = dateDebut ? Date.parse(dateDebut) : null;
    const tFin = dateFin ? Date.parse(dateFin) : null;
    const q = String(recherche || "").trim().toLowerCase();

    const filtres = fusion.filter(item => {
      const ts = Date.parse(item.created_at || 0) || 0;
      if (tDeb && ts < tDeb) return false;
      if (tFin && ts > tFin) return false;
      if (ecoleId && ecoleId !== "toutes" && String(item.ecole_id || "") !== String(ecoleId)) return false;
      if (operation && String(item.operation || "").toUpperCase() !== operation.toUpperCase()) return false;
      if (severity && String(item.severity || "").toLowerCase() !== severity.toLowerCase()) return false;
      if (q) {
        const bloc = `${item.user_email || ""} ${item.user_role || ""} ${item.table_name || ""} ${item.details || ""} ${item.ip_address || ""} ${item.device_info || ""} ${item.record_id || ""}`.toLowerCase();
        if (!bloc.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => (Date.parse(b.created_at || 0) || 0) - (Date.parse(a.created_at || 0) || 0));

    return { logs: filtres.slice(0, limite), erreurServeur };
  }

  async function listerAlertesSecurite() {
    let serveur = [];
    let erreurServeur = null;
    if (_aSupabaseFrom()) {
      try {
        const res = await _avecTimeout(
          supabaseClient.from("security_alerts").select("*").order("created_at", { ascending: false }).limit(150),
          3000
        );
        if (!res.error && Array.isArray(res.data)) {
          serveur = res.data.map(a => ({ ...a, source: "supabase" }));
        } else {
          erreurServeur = res.error;
        }
      } catch (e) {
        erreurServeur = e;
      }
    }
    const locaux = _lireLocal(SAH_SEC_LOCAL_ALERTS, []);
    const ids = new Set(serveur.map(x => String(x.id)));
    const fusion = [...serveur, ...locaux.filter(x => !ids.has(String(x.id)))];
    fusion.sort((a, b) => (Date.parse(b.created_at || 0) || 0) - (Date.parse(a.created_at || 0) || 0));
    return { alertes: fusion, erreurServeur };
  }

  async function traiterAlerteSecurite(id, statut = "resolved", note = "") {
    const idStr = String(id || "");
    if (!idStr) return { ok: false };
    if (_estUuid(idStr) && _aSupabaseFrom()) {
      try {
        const { error } = await supabaseClient.from("security_alerts").update({
          status: statut,
          resolved_at: statut === "resolved" ? new Date().toISOString() : null,
          resolution_note: String(note || "").slice(0, 300)
        }).eq("id", idStr);
        if (!error) return { ok: true };
      } catch (_) {}
    }
    const locaux = _lireLocal(SAH_SEC_LOCAL_ALERTS, []).map(a =>
      String(a.id) === idStr ? { ...a, status: statut, resolution_note: String(note || "").slice(0, 300), resolved_at: new Date().toISOString() } : a
    );
    _ecrireLocal(SAH_SEC_LOCAL_ALERTS, locaux, 100);
    return { ok: true };
  }

  async function listerSauvegardesMeta() {
    let serveur = [];
    if (_aSupabaseFrom()) {
      try {
        const res = await _avecTimeout(
          supabaseClient.from("security_backups_meta").select("*").order("created_at", { ascending: false }).limit(50),
          2500
        );
        if (!res.error && Array.isArray(res.data)) serveur = res.data;
      } catch (_) {}
    }
    const locaux = _lireLocal(SAH_SEC_LOCAL_BACKUPS, []);
    const ids = new Set(serveur.map(x => String(x.id)));
    return [...serveur, ...locaux.filter(x => !ids.has(String(x.id)))]
      .sort((a, b) => (Date.parse(b.created_at || 0) || 0) - (Date.parse(a.created_at || 0) || 0));
  }

  async function exporterSnapshotSauvegardeSecurise() {
    let snapshot = null;
    if (_aSupabaseRpc()) {
      try {
        const res = await _avecTimeout(supabaseClient.rpc("sah_security_exporter_snapshot"), 8000);
        if (!res.error && res.data && res.data.tables) {
          snapshot = res.data;
        }
      } catch (_) {}
    }

    if (!snapshot) {
      // Fallback snapshot local (sans aucun mot de passe)
      const store = typeof getLocalStore === "function" ? getLocalStore() : {};
      const tables = {
        ecoles: _masquerChampsSensibles(store.ecoles || []),
        classes: store.classes || [],
        eleves: store.eleves || [],
        notes: store.notes || [],
        profiles: _masquerChampsSensibles(store.profiles || []),
        paiements_abonnements: []
      };
      snapshot = {
        format: "SAH_BACKUP_V1",
        created_at: new Date().toISOString(),
        row_counts: Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length])),
        tables
      };
    }

    const contenu = JSON.stringify(snapshot, null, 2);
    const meta = {
      id: "bkp_" + Date.now(),
      created_at: snapshot.created_at || new Date().toISOString(),
      backup_type: "manual_json",
      storage_target: "Téléchargement local (SAH Security Center)",
      size_bytes: contenu.length,
      row_counts: snapshot.row_counts || {},
      status: "completed",
      notes: "Export sécurisé sans mots de passe"
    };
    const backups = _lireLocal(SAH_SEC_LOCAL_BACKUPS, []);
    backups.unshift(meta);
    _ecrireLocal(SAH_SEC_LOCAL_BACKUPS, backups, 50);

    // Déclencher le téléchargement JSON (sauvegarde technique, pas un export Excel)
    if (typeof document !== "undefined" && typeof Blob !== "undefined") {
      const dateTag = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const blob = new Blob([contenu], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `SAH_Backup_${dateTag}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    return { ok: true, meta, snapshot };
  }

  async function previsualiserRestaurationSecurisee(snapshot) {
    if (!snapshot || snapshot.format !== "SAH_BACKUP_V1" || !snapshot.tables) {
      throw new Error("Fichier de sauvegarde SAH invalide (format attendu : SAH_BACKUP_V1).");
    }
    const tablesCibles = ["classes", "eleves", "notes"];
    const rapports = [];
    for (const tbl of tablesCibles) {
      const rows = Array.isArray(snapshot.tables[tbl]) ? snapshot.tables[tbl] : [];
      if (_aSupabaseRpc()) {
        try {
          const res = await _avecTimeout(supabaseClient.rpc("sah_security_restaurer_manquants", {
            p_table: tbl,
            p_rows: rows,
            p_dry_run: true
          }), 6000);
          if (!res.error && res.data) {
            rapports.push(res.data);
            continue;
          }
        } catch (_) {}
      }
      rapports.push({
        ok: true,
        dry_run: true,
        table: tbl,
        total_analyse: rows.length,
        deja_presents: null,
        a_restaurer: rows.length,
        mode_local: true
      });
    }
    return { ok: true, created_at: snapshot.created_at, rapports };
  }

  async function executerRestaurationConfirmee(snapshot) {
    if (!snapshot || snapshot.format !== "SAH_BACKUP_V1" || !snapshot.tables) {
      throw new Error("Fichier de sauvegarde SAH invalide.");
    }
    const tablesCibles = ["classes", "eleves", "notes"];
    const resultats = [];
    for (const tbl of tablesCibles) {
      const rows = Array.isArray(snapshot.tables[tbl]) ? snapshot.tables[tbl] : [];
      if (!rows.length) continue;
      if (!_aSupabaseRpc()) {
        throw new Error("La restauration serveur nécessite une connexion Supabase active et la migration sql/28_security_audit_logs_et_alertes.sql.");
      }
      const res = await supabaseClient.rpc("sah_security_restaurer_manquants", {
        p_table: tbl,
        p_rows: rows,
        p_dry_run: false
      });
      if (res.error) throw res.error;
      resultats.push(res.data);
    }
    await journaliserEvenementSecurite({
      operation: "RESTORE",
      severity: "critical",
      tableName: "backup",
      details: "Restauration manuelle confirmée depuis snapshot JSON"
    });
    return { ok: true, resultats };
  }

  if (typeof window !== "undefined") {
    window.SAH_SECURITY = {
      masquerChampsSensibles: _masquerChampsSensibles,
      detecterAppareilInfo: _detecterAppareilInfo,
      verifierBlocageConnexionSecurisee,
      enregistrerTentativeConnexionSecurisee,
      journaliserEvenementSecurite,
      chargerEtatSecurite,
      rechercherLogsSecurite,
      listerAlertesSecurite,
      traiterAlerteSecurite,
      listerSauvegardesMeta,
      exporterSnapshotSauvegardeSecurise,
      previsualiserRestaurationSecurisee,
      executerRestaurationConfirmee
    };
  }
})();
