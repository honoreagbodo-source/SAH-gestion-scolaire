// ============================================================
//  SAH GESTION SCOLAIRE — CLIENT SUPABASE & DATASTORE UNIFIÉ
// ============================================================

const SUPABASE_URL =
  (typeof window !== 'undefined' && window.ENV_SUPABASE_URL)
  || (typeof window !== 'undefined' && window.SUPABASE_URL)
  || "https://zvrhylsllyeuoxgzvpoo.supabase.co";

const SUPABASE_ANON_KEY =
  (typeof window !== 'undefined' && window.ENV_SUPABASE_ANON_KEY)
  || (typeof window !== 'undefined' && window.SUPABASE_ANON_KEY)
  || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inp2cmh5bHNsbHlldW94Z3p2cG9vIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgzNjA2ODcsImV4cCI6MjEwMzkzNjY4N30._hwYKSKgGVB8xKhpRsh-JF6TDR7TSmV6nWBUodPlfsY";

// Nettoyer d'éventuelles anciennes surcharges non sûres en localStorage
try {
  if (typeof localStorage !== "undefined") {
    localStorage.removeItem("SAH_SUPABASE_URL");
    localStorage.removeItem("SAH_SUPABASE_ANON_KEY");
  }
} catch (_) {}

// Vérification de validité de la clé publique Supabase (doit être un JWT valide, non dummy)
function estCleSupabaseValide(key) {
  if (!key || typeof key !== "string") return false;
  const k = key.trim();
  return k.length > 50 && k.startsWith("eyJ") && !k.includes("dummy_signature");
}

// ============================================================
//  UTILITAIRES SÉCURITÉ, ÉCHAPPEMENT & HACHAGE PBKDF2
// ============================================================
function escapeHtml(val) {
  if (val === null || val === undefined) return "";
  return String(val)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeJsStr(val) {
  if (val === null || val === undefined) return "";
  return String(val)
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/"/g, '\\"')
    .replace(/\r/g, "\\r")
    .replace(/\n/g, "\\n")
    .replace(/</g, "\\x3C")
    .replace(/>/g, "\\x3E")
    .replace(/&/g, "\\x26");
}

function sanitizeImageUrl(url) {
  if (!url || typeof url !== "string") return "";
  const s = url.trim();
  if (!s) return "";
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(s)) return s;
  if (/^https?:\/\/[^\s"'<>]+$/i.test(s)) return s;
  if (/^blob:https?:\/\/[^\s"'<>]+$/i.test(s)) return s;
  if (/^(?:\.?\/)?[a-z0-9_\-./]+\.(png|jpe?g|webp|gif)$/i.test(s) && !s.startsWith("//")) return s;
  return "";
}

function sanitizeHref(url, fallback = "#") {
  if (!url || typeof url !== "string") return fallback;
  const s = url.trim();
  if (!s) return fallback;
  if (/^(https?:\/\/|mailto:|tel:|blob:)/i.test(s)) return s;
  if (/^(?:\.?\/)?[a-z0-9_\-./]+(?:\?[a-z0-9_\-=&%.+]*)?(?:#[a-z0-9_\-]*)?$/i.test(s) && !s.startsWith("//")) return s;
  return fallback;
}

function nettoyerObjetProfilPublic(profil) {
  if (!profil || typeof profil !== "object") return profil;
  const clone = { ...profil };
  delete clone.mot_de_passe;
  delete clone.password;
  return clone;
}

function isHashMotDePasse(val) {
  return typeof val === "string" && (val.startsWith("pbkdf2_sha256$") || val.startsWith("sha256_v1$"));
}

function _bytesToB64(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function _b64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function _constTimeEqStr(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

function _fallbackSha256Hex(str) {
  // SHA-256 compact pure JS pour environnements sans crypto.subtle
  function rr(v, a) { return (v >>> a) | (v << (32 - a)); }
  const maxWord = Math.pow(2, 32);
  const words = [];
  const utf8 = unescape(encodeURIComponent(str));
  const asciiBitLen = utf8.length * 8;
  const hash = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const k = [
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
  ];
  const msg = utf8 + "\x80";
  for (let i = 0; i < msg.length; i++) words[i >> 2] |= msg.charCodeAt(i) << ((3 - (i % 4)) * 8);
  while ((words.length % 16) !== 14) words.push(0);
  words.push(Math.floor(asciiBitLen / maxWord));
  words.push(asciiBitLen & 0xffffffff);
  for (let j = 0; j < words.length; j += 16) {
    const w = words.slice(j, j + 16);
    const oldH = hash.slice(0);
    for (let i = 0; i < 64; i++) {
      if (i >= 16) {
        const s0 = rr(w[i - 15], 7) ^ rr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rr(w[i - 2], 17) ^ rr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      const ch = (hash[4] & hash[5]) ^ (~hash[4] & hash[6]);
      const maj = (hash[0] & hash[1]) ^ (hash[0] & hash[2]) ^ (hash[1] & hash[2]);
      const S0 = rr(hash[0], 2) ^ rr(hash[0], 13) ^ rr(hash[0], 22);
      const S1 = rr(hash[4], 6) ^ rr(hash[4], 11) ^ rr(hash[4], 25);
      const t1 = (hash[7] + S1 + ch + k[i] + w[i]) | 0;
      const t2 = (S0 + maj) | 0;
      hash.pop();
      hash.unshift((t1 + t2) | 0);
      hash[4] = (hash[4] + t1) | 0;
    }
    for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldH[i]) | 0;
  }
  return hash.map(h => (h >>> 0).toString(16).padStart(8, "0")).join("");
}

async function hacherMotDePasse(motDePasse) {
  const mdp = String(motDePasse || "");
  if (!mdp) return "";
  if (isHashMotDePasse(mdp)) return mdp;
  const salt = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(salt);
  } else {
    for (let i = 0; i < 16; i++) salt[i] = Math.floor(Math.random() * 256);
  }
  const saltB64 = _bytesToB64(salt);
  if (typeof crypto !== "undefined" && crypto.subtle && typeof TextEncoder !== "undefined") {
    try {
      const enc = new TextEncoder().encode(mdp);
      const key = await crypto.subtle.importKey("raw", enc, "PBKDF2", false, ["deriveBits"]);
      const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 120000, hash: "SHA-256" }, key, 256);
      const hashB64 = _bytesToB64(new Uint8Array(bits));
      return `pbkdf2_sha256$120000$${saltB64}$${hashB64}`;
    } catch (_) {}
  }
  let digest = _fallbackSha256Hex(`${saltB64}:${mdp}`);
  for (let i = 0; i < 500; i++) digest = _fallbackSha256Hex(`${digest}:${saltB64}`);
  return `sha256_v1$500$${saltB64}$${digest}`;
}

async function verifierMotDePasseHash(motDePasse, stored) {
  const mdp = String(motDePasse || "");
  const ref = String(stored || "");
  if (!mdp || !ref) return false;
  if (ref.startsWith("pbkdf2_sha256$")) {
    const parts = ref.split("$");
    if (parts.length !== 4) return false;
    const iterations = parseInt(parts[1], 10);
    if (!iterations || iterations < 1000) return false;
    if (typeof crypto === "undefined" || !crypto.subtle || typeof TextEncoder === "undefined") return false;
    try {
      const salt = _b64ToBytes(parts[2]);
      const enc = new TextEncoder().encode(mdp);
      const key = await crypto.subtle.importKey("raw", enc, "PBKDF2", false, ["deriveBits"]);
      const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations, hash: "SHA-256" }, key, 256);
      const calcB64 = _bytesToB64(new Uint8Array(bits));
      return _constTimeEqStr(calcB64, parts[3]);
    } catch (_) {
      return false;
    }
  }
  if (ref.startsWith("sha256_v1$")) {
    const parts = ref.split("$");
    if (parts.length !== 4) return false;
    const iters = parseInt(parts[1], 10) || 500;
    const saltB64 = parts[2];
    let digest = _fallbackSha256Hex(`${saltB64}:${mdp}`);
    for (let i = 0; i < iters; i++) digest = _fallbackSha256Hex(`${digest}:${saltB64}`);
    return _constTimeEqStr(digest, parts[3]);
  }
  // Migration contrôlée d'un ancien mot de passe en clair déjà enregistré
  return _constTimeEqStr(mdp, ref);
}

// Générateur universel de UUID v4 standard conforme PostgreSQL
function genererUUID() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    try { return crypto.randomUUID(); } catch (_) {}
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === "x" ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

function estUUIDValide(str) {
  if (!str || typeof str !== "string") return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str.trim());
}

// Extraction sécurisée du nom d'école
function extraireNomEcoleLocal(ecole, fallback = "ÉTABLISSEMENT SCOLAIRE") {
  if (typeof window !== "undefined" && typeof window.extraireNomEcole === "function" && window.extraireNomEcole !== extraireNomEcoleLocal) {
    return window.extraireNomEcole(ecole, fallback);
  }
  if (!ecole) return fallback;
  if (typeof ecole === "string") {
    const s = ecole.trim();
    if (s && s !== "undefined" && s !== "null" && s !== "[object Object]") {
      if (s.toLowerCase().startsWith("undefined")) {
        const reste = s.slice(9).trim();
        return reste ? reste : fallback;
      }
      return s;
    }
    return fallback;
  }
  if (Array.isArray(ecole)) {
    for (const it of ecole) {
      const n = extraireNomEcoleLocal(it, "");
      if (n) return n;
    }
    return fallback;
  }
  if (typeof ecole === "object") {
    const cands = [
      ecole.nom, ecole.nom_ecole, ecole.name, ecole.nomEcole,
      ecole.ecole_nom, ecole.school_name, ecole.libelle,
      ecole.denomination, ecole.etablissement, ecole.designation,
      ecole.titre, ecole.title,
      ecole.ecole?.nom, ecole.ecoles?.nom
    ];
    for (const c of cands) {
      if (c && typeof c === "string") {
        const tr = c.trim();
        if (tr && tr !== "undefined" && tr !== "null" && tr !== "[object Object]") {
          if (tr.toLowerCase().startsWith("undefined")) {
            const reste = tr.slice(9).trim();
            return reste ? reste : fallback;
          }
          return tr;
        }
      }
    }
    if (ecole.lieu && typeof ecole.lieu === "string" && ecole.lieu.trim()) {
      return `ÉTABLISSEMENT (${ecole.lieu.trim()})`;
    }
  }
  return fallback;
}

function normaliserEcoleLocal(ecole, ecoleId = null) {
  if (typeof window !== "undefined" && typeof window.normaliserEcole === "function" && window.normaliserEcole !== normaliserEcoleLocal) {
    return window.normaliserEcole(ecole, ecoleId);
  }
  if (!ecole && !ecoleId) return null;
  let ec = ecole;
  if (Array.isArray(ec)) {
    ec = ec.find(x => x && (x.nom || x.name || x.nom_ecole)) || ec[0] || null;
  }
  if (!ec && ecoleId) ec = { id: ecoleId };
  if (!ec || typeof ec !== "object") return { id: ecoleId || "", nom: extraireNomEcoleLocal(ec, "ÉTABLISSEMENT SCOLAIRE") };
  const res = { ...ec };
  if (!res.id && ecoleId) res.id = ecoleId;
  res.nom = extraireNomEcoleLocal(res, res.lieu ? `ÉTABLISSEMENT (${res.lieu.toUpperCase()})` : "ÉTABLISSEMENT SCOLAIRE");
  return res;
}

if (typeof window !== "undefined") {
  if (!window.extraireNomEcole) window.extraireNomEcole = extraireNomEcoleLocal;
  if (!window.normaliserEcole) window.normaliserEcole = normaliserEcoleLocal;
}

// ─── STOCKAGE DURABLE : MÉMOIRE + INDEXEDDB (ZÉRO SAH_LOCAL_DB EN LOCALSTORAGE) ───
const DONNEES_INITIALES = {
  ecoles: [],
  classes: [],
  profiles: [],
  eleves: [],
  notes: []
};
const _SAH_TABLE_NAMES = Object.keys(DONNEES_INITIALES);
const _SAH_IDB_NAME = "SAH_OFFLINE_DB";
const _SAH_IDB_VERSION = 1;
const _SAH_LOCAL_LOGO_MAX_BYTES = 120 * 1024; // Au-delà, le logo reste en IndexedDB / Supabase

function _clonerInitialStore() {
  return {
    ecoles: [],
    classes: [],
    profiles: [],
    eleves: [],
    notes: []
  };
}

let _sahMemoryStore = _clonerInitialStore();
let _sahIdbPromise = null;
let _sahIdbAvailable = typeof indexedDB !== "undefined";
let _sahIdbHydrated = false;
let _sahPersistTimer = null;
let _sahTableFingerprints = new Map();
let _sahBlobMemoryCache = new Map();
let _sahSyncEnCours = false;
let _sahLastSyncTs = 0;
let _sahLegacyMigrationDone = false;

// Empreinte légère O(n) pour éviter les écritures répétitives quand rien n'a changé
function _calculerEmpreinteTable(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return "0:0";
  let h = arr.length;
  const step = arr.length > 80 ? Math.ceil(arr.length / 40) : 1;
  for (let i = 0; i < arr.length; i += step) {
    const it = arr[i];
    if (!it) continue;
    const s = String(it.id || "") + "|" + String(it.updated_at || it.created_at || it.valeur || it.nom || it.role || "");
    for (let j = 0; j < s.length; j++) {
      h = ((h << 5) - h + s.charCodeAt(j)) | 0;
    }
  }
  const last = arr[arr.length - 1];
  const lastKey = last ? String(last.id || "") + "|" + String(last.updated_at || last.valeur || "") : "";
  return arr.length + ":" + (h >>> 0) + ":" + lastKey.length;
}

function _estErreurQuota(err) {
  if (!err) return false;
  const name = String(err.name || "");
  const code = Number(err.code || 0);
  const msg = String(err.message || "").toLowerCase();
  return (
    name === "QuotaExceededError" ||
    name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    code === 22 ||
    code === 1014 ||
    msg.includes("quota") ||
    msg.includes("exceeded")
  );
}

// Écriture localStorage sécurisée : ne plante JAMAIS et ne supprime JAMAIS les sessions ou données métier
function sahSafeSetLocalStorage(key, value) {
  if (typeof localStorage === "undefined" || !key) return false;
  const strVal = typeof value === "string" ? value : JSON.stringify(value);
  try {
    localStorage.setItem(key, strVal);
    return true;
  } catch (err) {
    if (!_estErreurQuota(err)) return false;
    // Libérer UNIQUEMENT les caches reconstructibles (jamais sb-*, jamais session, jamais sync_queue)
    try {
      const cachesJetables = [
        "SAH_AUDIT_LOGS_LOCAL",
        "SAH_SUGGESTIONS_LOCAL"
      ];
      cachesJetables.forEach(k => {
        if (k !== key) {
          try { localStorage.removeItem(k); } catch (_) {}
        }
      });
      // Retirer les copies base64 dupliquées dans SAH_LOGO_ECOLE_* seulement si déjà en mémoire/IndexedDB
      const clesLogos = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || k === key) continue;
        if (k.startsWith("SAH_LOGO_ECOLE_") && k !== "SAH_LOGO_ECOLE_ACTIVE") {
          const val = localStorage.getItem(k) || "";
          if (val.length > 40000) {
            clesLogos.push({ k, val });
          }
        }
      }
      clesLogos.forEach(({ k, val }) => {
        const eid = k.slice("SAH_LOGO_ECOLE_".length);
        if (eid) {
          _sahBlobMemoryCache.set("logo:" + eid, val);
          _idbPutBlob("logo:" + eid, val).catch(() => {});
        }
        try { localStorage.removeItem(k); } catch (_) {}
      });
      // Retenter l'écriture si la valeur n'est pas elle-même gigantesque
      if (strVal.length < 300000 || key.startsWith("sb-") || key === "SAH_ACTIVE_USER_PROFILE" || key === "SAH_PROFIL_SESSION") {
        localStorage.setItem(key, strVal);
        return true;
      }
    } catch (err2) {
      // Dernier recours : alléger SAH_ECOLES_CACHE (reconstructible depuis Supabase)
      try {
        if (key !== "SAH_ECOLES_CACHE") {
          localStorage.removeItem("SAH_ECOLES_CACHE");
        }
        if (strVal.length < 200000 || key.startsWith("sb-") || key === "SAH_ACTIVE_USER_PROFILE" || key === "SAH_PROFIL_SESSION") {
          localStorage.setItem(key, strVal);
          return true;
        }
      } catch (_) {}
    }
    try {
      if (typeof console !== "undefined") {
        console.warn("[SAH Storage] Quota localStorage atteint pour la clé", key, "— bascule transparente vers mémoire / IndexedDB.");
      }
    } catch (_) {}
    return false;
  }
}

function _ouvrirIndexedDB() {
  if (!_sahIdbAvailable) return Promise.resolve(null);
  if (_sahIdbPromise) return _sahIdbPromise;
  _sahIdbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(_SAH_IDB_NAME, _SAH_IDB_VERSION);
      req.onupgradeneeded = function(event) {
        const db = event.target.result;
        if (!db.objectStoreNames.contains("tables")) {
          db.createObjectStore("tables", { keyPath: "name" });
        }
        if (!db.objectStoreNames.contains("sync_queue")) {
          db.createObjectStore("sync_queue", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("blobs")) {
          db.createObjectStore("blobs", { keyPath: "key" });
        }
      };
      req.onsuccess = function(event) {
        const db = event.target.result;
        db.onversionchange = function() { try { db.close(); } catch (_) {} };
        resolve(db);
      };
      req.onerror = function() {
        _sahIdbAvailable = false;
        resolve(null);
      };
      req.onblocked = function() {
        resolve(null);
      };
    } catch (_) {
      _sahIdbAvailable = false;
      resolve(null);
    }
  });
  return _sahIdbPromise;
}

async function _idbPutTable(name, rows) {
  const db = await _ouvrirIndexedDB();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction("tables", "readwrite");
      tx.objectStore("tables").put({ name, rows: Array.isArray(rows) ? rows : rows, updatedAt: Date.now() });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch (_) {
      resolve(false);
    }
  });
}

async function _idbGetTable(name) {
  const db = await _ouvrirIndexedDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction("tables", "readonly");
      const req = tx.objectStore("tables").get(name);
      req.onsuccess = () => resolve(req.result ? req.result.rows : null);
      req.onerror = () => resolve(null);
    } catch (_) {
      resolve(null);
    }
  });
}

async function _idbPutBlob(key, value) {
  if (!key) return false;
  _sahBlobMemoryCache.set(key, value);
  const db = await _ouvrirIndexedDB();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction("blobs", "readwrite");
      tx.objectStore("blobs").put({ key, value, updatedAt: Date.now() });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch (_) {
      resolve(false);
    }
  });
}

async function _idbDeleteBlob(key) {
  if (!key) return false;
  _sahBlobMemoryCache.delete(key);
  const db = await _ouvrirIndexedDB();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction("blobs", "readwrite");
      tx.objectStore("blobs").delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch (_) {
      resolve(false);
    }
  });
}

async function _idbGetBlob(key) {
  if (!key) return null;
  if (_sahBlobMemoryCache.has(key)) return _sahBlobMemoryCache.get(key);
  const db = await _ouvrirIndexedDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction("blobs", "readonly");
      const req = tx.objectStore("blobs").get(key);
      req.onsuccess = () => {
        const val = req.result ? req.result.value : null;
        if (val !== null && val !== undefined) _sahBlobMemoryCache.set(key, val);
        resolve(val);
      };
      req.onerror = () => resolve(null);
    } catch (_) {
      resolve(null);
    }
  });
}

async function _idbQueueAdd(item) {
  const db = await _ouvrirIndexedDB();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction("sync_queue", "readwrite");
      tx.objectStore("sync_queue").put(item);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch (_) {
      resolve(false);
    }
  });
}

async function _idbQueueDelete(id) {
  const db = await _ouvrirIndexedDB();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction("sync_queue", "readwrite");
      tx.objectStore("sync_queue").delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch (_) {
      resolve(false);
    }
  });
}

async function _idbQueueList() {
  const db = await _ouvrirIndexedDB();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction("sync_queue", "readonly");
      const req = tx.objectStore("sync_queue").getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? req.result : [];
        rows.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        resolve(rows);
      };
      req.onerror = () => resolve([]);
    } catch (_) {
      resolve([]);
    }
  });
}

function _nettoyerStoreDemo(parsed) {
  if (!parsed || typeof parsed !== "object") return _clonerInitialStore();
  _SAH_TABLE_NAMES.forEach(k => {
    if (!Array.isArray(parsed[k])) parsed[k] = [];
  });

  if (Array.isArray(parsed.ecoles)) {
    parsed.ecoles = parsed.ecoles.filter(ec => {
      if (!ec) return false;
      const n = (ec.nom || "").toUpperCase().trim();
      if (n.includes("RÉFÉRENCE") || n.includes("REFERENCE") || n.includes("SUPPRIMER") || n.startsWith("DEMO") || n.includes("TEST")) return false;
      if (ec.id === "00000000-0000-0000-0000-000000000001" || ec.id === "ecole-la-reference-lome") return false;
      return true;
    });
    parsed.ecoles.forEach(ec => {
      const nomPropre = extraireNomEcoleLocal(ec, "");
      if (nomPropre && nomPropre !== "undefined" && !nomPropre.toLowerCase().startsWith("undefined")) {
        ec.nom = nomPropre;
      }
    });
  }

  const ecoleIdsValides = new Set((parsed.ecoles || []).map(e => String(e.id)));

  if (Array.isArray(parsed.classes)) {
    parsed.classes = parsed.classes.filter(c => c && ecoleIdsValides.has(String(c.ecole_id)));
  }
  if (Array.isArray(parsed.eleves)) {
    parsed.eleves = parsed.eleves.filter(el => el && ecoleIdsValides.has(String(el.ecole_id)));
  }
  if (Array.isArray(parsed.notes)) {
    parsed.notes = parsed.notes.filter(nt => nt && ecoleIdsValides.has(String(nt.ecole_id)));
  }
  if (Array.isArray(parsed.profiles)) {
    parsed.profiles = parsed.profiles.filter(p => {
      if (!p) return false;
      const em = (p.email || "").toLowerCase().trim();
      const iden = (p.identifiant || "").toLowerCase().trim();
      if (em === "honoreagbodo@gmail.com" || iden === "honore") return true;
      if (em.includes("demo") || iden.includes("demo") || em.includes("reference") || iden.includes("reference") || em.includes("test")) {
        return false;
      }
      if (!p.ecole_id || !ecoleIdsValides.has(String(p.ecole_id))) {
        return false;
      }
      return true;
    });
  }

  if (typeof localStorage !== "undefined") {
    try {
      const activeNom = localStorage.getItem("SAH_ECOLE_ACTIVE_NOM");
      if (activeNom && (activeNom.toUpperCase().includes("RÉFÉRENCE") || activeNom.toUpperCase().includes("REFERENCE") || activeNom.toUpperCase().includes("DEMO"))) {
        localStorage.removeItem("SAH_ECOLE_ACTIVE_NOM");
      }
    } catch (_) {}
  }
  return parsed;
}

function _fusionnerParId(cibleArr, sourceArr) {
  const map = new Map();
  (Array.isArray(cibleArr) ? cibleArr : []).forEach(it => {
    if (it && it.id !== undefined) map.set(String(it.id), it);
  });
  (Array.isArray(sourceArr) ? sourceArr : []).forEach(it => {
    if (!it) return;
    if (it.id !== undefined && !map.has(String(it.id))) {
      map.set(String(it.id), it);
    } else if (it.id !== undefined) {
      map.set(String(it.id), { ...map.get(String(it.id)), ...it });
    }
  });
  return Array.from(map.values());
}

function _planifierPersistanceIndexedDB(store, forceTables = null) {
  if (!_sahIdbAvailable) return;
  if (_sahPersistTimer) clearTimeout(_sahPersistTimer);
  _sahPersistTimer = setTimeout(async () => {
    _sahPersistTimer = null;
    try {
      const src = store || _sahMemoryStore;
      for (const tbl of _SAH_TABLE_NAMES) {
        if (forceTables && !forceTables.includes(tbl)) continue;
        const rows = Array.isArray(src[tbl]) ? src[tbl] : [];
        const fp = _calculerEmpreinteTable(rows);
        if (_sahTableFingerprints.get(tbl) === fp) continue; // Zéro écriture inutile
        const ok = await _idbPutTable(tbl, rows);
        if (ok) _sahTableFingerprints.set(tbl, fp);
      }
    } catch (_) {}
  }, 150);
}

// Migration unique et SANS PERTE : localStorage["SAH_LOCAL_DB"] -> IndexedDB (SAH_OFFLINE_DB)
async function _hydraterEtMigrerVersIndexedDB() {
  if (_sahIdbHydrated) return _sahMemoryStore;
  _sahIdbHydrated = true;

  let legacyRaw = null;
  let legacyPropreCache = null;
  if (typeof localStorage !== "undefined") {
    try { legacyRaw = localStorage.getItem("SAH_LOCAL_DB"); } catch (_) {}
  }

  // Fusion synchrone immédiate AVANT tout await pour éviter toute course avec getLocalStore()
  if (legacyRaw) {
    try {
      const legacyParsedSync = JSON.parse(legacyRaw);
      if (legacyParsedSync && typeof legacyParsedSync === "object") {
        legacyPropreCache = _nettoyerStoreDemo(legacyParsedSync);
        for (const tbl of _SAH_TABLE_NAMES) {
          if (Array.isArray(legacyPropreCache[tbl]) && legacyPropreCache[tbl].length > 0) {
            _sahMemoryStore[tbl] = _fusionnerParId(_sahMemoryStore[tbl], legacyPropreCache[tbl]);
          }
        }
      }
    } catch (_) {}
  }

  // 1. Charger ce qui existe déjà en IndexedDB
  if (_sahIdbAvailable) {
    try {
      for (const tbl of _SAH_TABLE_NAMES) {
        const rows = await _idbGetTable(tbl);
        if (Array.isArray(rows) && rows.length > 0) {
          _sahMemoryStore[tbl] = _fusionnerParId(_sahMemoryStore[tbl], rows);
          _sahTableFingerprints.set(tbl, _calculerEmpreinteTable(_sahMemoryStore[tbl]));
        }
      }
      // Hydrater le cache mémoire des logos stockés en IndexedDB
      const db = await _ouvrirIndexedDB();
      if (db) {
        await new Promise((resolve) => {
          try {
            const tx = db.transaction("blobs", "readonly");
            const req = tx.objectStore("blobs").getAll();
            req.onsuccess = () => {
              (req.result || []).forEach(it => {
                if (it && it.key) _sahBlobMemoryCache.set(it.key, it.value);
              });
              resolve();
            };
            req.onerror = () => resolve();
          } catch (_) { resolve(); }
        });
      }
    } catch (_) {}
  }

  // 2. Migrer l'ancien SAH_LOCAL_DB sans JAMAIS supprimer tant que IndexedDB n'a pas confirmé
  if (legacyRaw && !_sahLegacyMigrationDone) {
    _sahLegacyMigrationDone = true;
    try {
      const legacyPropre = legacyPropreCache || _nettoyerStoreDemo(JSON.parse(legacyRaw));
      if (legacyPropre && typeof legacyPropre === "object") {
        let nbMigres = 0;
        for (const tbl of _SAH_TABLE_NAMES) {
          if (Array.isArray(legacyPropre[tbl]) && legacyPropre[tbl].length > 0) {
            _sahMemoryStore[tbl] = _fusionnerParId(_sahMemoryStore[tbl], legacyPropre[tbl]);
            nbMigres += legacyPropre[tbl].length;
          }
        }
        // Sauvegarder en IndexedDB puis vérifier avant de libérer localStorage
        let allSaved = false;
        if (_sahIdbAvailable) {
          allSaved = true;
          for (const tbl of _SAH_TABLE_NAMES) {
            const ok = await _idbPutTable(tbl, _sahMemoryStore[tbl]);
            if (ok) {
              _sahTableFingerprints.set(tbl, _calculerEmpreinteTable(_sahMemoryStore[tbl]));
            } else {
              allSaved = false;
            }
          }
          if (nbMigres > 0) {
            await _idbPutTable("meta", {
              key: "legacy_migration",
              migratedAt: new Date().toISOString(),
              legacyCount: nbMigres,
              syncPending: true
            });
          }
        }
        // Supprimer SAH_LOCAL_DB de localStorage UNIQUEMENT une fois la copie IndexedDB confirmée (ou s'il était vide)
        if (typeof localStorage !== "undefined" && (allSaved || nbMigres === 0)) {
          try { localStorage.removeItem("SAH_LOCAL_DB"); } catch (_) {}
          try {
            if (typeof console !== "undefined") {
              console.info("[SAH Storage] Migration sécurisée de SAH_LOCAL_DB vers IndexedDB terminée (" + nbMigres + " enregistrements préservés).");
            }
          } catch (_) {}
        }
      }
    } catch (err) {
      // Ne jamais effacer brutalement un JSON illisible tant que l'utilisateur peut en avoir besoin
      try {
        if (typeof console !== "undefined") {
          console.warn("[SAH Storage] Ancien SAH_LOCAL_DB non parsable — conservé intact par sécurité.", err);
        }
      } catch (_) {}
    }
  }

  // 3. Déplacer les gros logos base64 présents en localStorage vers IndexedDB pour libérer le quota
  if (typeof localStorage !== "undefined" && _sahIdbAvailable) {
    try {
      const aDeplacer = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith("SAH_LOGO_ECOLE_") && k !== "SAH_LOGO_ECOLE_ACTIVE") {
          const val = localStorage.getItem(k) || "";
          if (val.length > _SAH_LOCAL_LOGO_MAX_BYTES) {
            aDeplacer.push({ k, eid: k.slice("SAH_LOGO_ECOLE_".length), val });
          }
        }
      }
      for (const item of aDeplacer) {
        const ok = await _idbPutBlob("logo:" + item.eid, item.val);
        if (ok) {
          try { localStorage.removeItem(item.k); } catch (_) {}
        }
      }
    } catch (_) {}
  }

  return _sahMemoryStore;
}

// Lecture synchrone du store (compatible avec tous les appels existants, SANS jamais écrire dans localStorage)
function getLocalStore() {
  if (!_sahIdbHydrated && typeof localStorage !== "undefined") {
    try {
      const raw = localStorage.getItem("SAH_LOCAL_DB");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          const propre = _nettoyerStoreDemo(parsed);
          _SAH_TABLE_NAMES.forEach(tbl => {
            if (Array.isArray(propre[tbl]) && propre[tbl].length > 0) {
              _sahMemoryStore[tbl] = _fusionnerParId(_sahMemoryStore[tbl], propre[tbl]);
            }
          });
        }
      }
    } catch (_) {}
    // Lance l'hydratation + migration complète vers IndexedDB en tâche de fond
    _hydraterEtMigrerVersIndexedDB().catch(() => {});
  }
  return _sahMemoryStore;
}

// Sauvegarde synchrone en mémoire + persistance différée dédupliquée dans IndexedDB (JAMAIS dans localStorage)
function saveLocalStore(store) {
  if (!store || typeof store !== "object") return;
  _SAH_TABLE_NAMES.forEach(tbl => {
    if (Array.isArray(store[tbl])) {
      _sahMemoryStore[tbl] = store[tbl];
    }
  });
  _planifierPersistanceIndexedDB(_sahMemoryStore);
}

// Session utilisateur locale
function getLocalSession() {
  if (typeof localStorage === "undefined") return null;
  const raw = localStorage.getItem("SAH_LOCAL_SESSION");
  return raw ? JSON.parse(raw) : null;
}

function setLocalSession(user) {
  if (typeof localStorage !== "undefined") {
    if (user) {
      const safeUser = nettoyerObjetProfilPublic(user);
      sahSafeSetLocalStorage("SAH_LOCAL_SESSION", JSON.stringify({ user: safeUser, access_token: "sah_token_" + Date.now() }));
    } else {
      localStorage.removeItem("SAH_LOCAL_SESSION");
    }
  }
}

// Moteur de requête local pour Supabase Query Builder
function creerQueryBuilderLocal(table) {
  return {
    _fields: "*",
    _options: {},
    _filters: [],
    _order: null,
    _limit: null,

    select(fields = "*", options = {}) {
      this._fields = fields;
      this._options = options;
      return this;
    },

    eq(champ, valeur) {
      this._filters.push(item => item[champ] === valeur || String(item[champ]) === String(valeur));
      return this;
    },

    neq(champ, valeur) {
      this._filters.push(item => item[champ] !== valeur && String(item[champ]) !== String(valeur));
      return this;
    },

    is(champ, valeur) {
      this._filters.push(item => item[champ] === valeur || (valeur === null && (item[champ] === null || item[champ] === undefined || item[champ] === "")));
      return this;
    },

    not(champ, op, valeur) {
      if (op === "is" && valeur === null) {
        this._filters.push(item => item[champ] !== null && item[champ] !== undefined && item[champ] !== "");
      } else if (op === "eq") {
        this._filters.push(item => item[champ] !== valeur && String(item[champ]) !== String(valeur));
      }
      return this;
    },

    or(conditions) {
      if (typeof conditions === "string") {
        const parts = conditions.split(",").map(s => s.trim());
        this._filters.push(item => {
          return parts.some(part => {
            if (part.includes(".eq.")) {
              const [col, val] = part.split(".eq.");
              return item[col] === val || String(item[col]) === String(val);
            }
            if (part.includes(".is.null")) {
              const [col] = part.split(".is.null");
              return item[col] === null || item[col] === undefined || item[col] === "";
            }
            return true;
          });
        });
      }
      return this;
    },

    in(champ, liste) {
      this._filters.push(item => Array.isArray(liste) && liste.includes(item[champ]));
      return this;
    },

    gte(champ, valeur) {
      this._filters.push(item => (item[champ] || "") >= valeur);
      return this;
    },

    lte(champ, valeur) {
      this._filters.push(item => (item[champ] || "") <= valeur);
      return this;
    },

    order(champ, options = { ascending: true }) {
      this._order = { champ, asc: options.ascending !== false };
      return this;
    },

    limit(n) {
      this._limit = n;
      return this;
    },

    async single() {
      const store = getLocalStore();
      const list = store[table] || [];
      let filtered = list.filter(item => this._filters.every(f => f(item)));
      
      let res = filtered[0] || null;
      if (res && table === "profiles") {
        if (res.ecole_id) {
          const ec = (store.ecoles || []).find(e => e.id === res.ecole_id) || null;
          res.ecoles = ec ? normaliserEcoleLocal(ec, res.ecole_id) : null;
        }
        if (res.classe_id) res.classes = (store.classes || []).find(c => c.id === res.classe_id) || null;
      }
      if (res && table === "classes") {
        if (res.ecole_id) {
          const ec = (store.ecoles || []).find(e => e.id === res.ecole_id) || null;
          res.ecoles = ec ? normaliserEcoleLocal(ec, res.ecole_id) : null;
        }
      }
      if (res && table === "eleves") {
        if (res.ecole_id) {
          const ec = (store.ecoles || []).find(e => e.id === res.ecole_id) || null;
          res.ecoles = ec ? normaliserEcoleLocal(ec, res.ecole_id) : null;
        }
        if (res.classe_id) res.classes = (store.classes || []).find(c => c.id === res.classe_id) || null;
      }
      if (res && table === "ecoles") {
        res = normaliserEcoleLocal(res);
      }
      return { data: res, error: res ? null : { message: "Non trouvé", code: "PGRST116" } };
    },

    async maybeSingle() {
      const res = await this.single();
      if (res.error && res.error.code === "PGRST116") return { data: null, error: null };
      return res;
    },

    then(resolve, reject) {
      const store = getLocalStore();
      const list = store[table] || [];
      let filtered = list.filter(item => this._filters.every(f => f(item)));

      if (this._order) {
        const { champ, asc } = this._order;
        filtered.sort((a, b) => {
          const valA = a[champ] || "";
          const valB = b[champ] || "";
          if (valA < valB) return asc ? -1 : 1;
          if (valA > valB) return asc ? 1 : -1;
          return 0;
        });
      }

      if (this._limit && this._limit > 0) {
        filtered = filtered.slice(0, this._limit);
      }

      if (table === "profiles") {
        filtered = filtered.map(p => {
          const ec = p.ecole_id ? (store.ecoles || []).find(e => e.id === p.ecole_id) : null;
          const cl = p.classe_id ? (store.classes || []).find(c => c.id === p.classe_id) : null;
          return {
            ...p,
            ecoles: ec ? normaliserEcoleLocal(ec, p.ecole_id) : null,
            classes: cl ? { id: cl.id, nom: cl.nom } : null
          };
        });
      }

      if (table === "classes") {
        filtered = filtered.map(c => {
          const ec = c.ecole_id ? (store.ecoles || []).find(e => e.id === c.ecole_id) : null;
          return {
            ...c,
            ecoles: ec ? normaliserEcoleLocal(ec, c.ecole_id) : null
          };
        });
      }

      if (table === "eleves") {
        filtered = filtered.map(el => {
          const ec = el.ecole_id ? (store.ecoles || []).find(e => e.id === el.ecole_id) : null;
          const cl = el.classe_id ? (store.classes || []).find(c => c.id === el.classe_id) : null;
          return {
            ...el,
            ecoles: ec ? normaliserEcoleLocal(ec, el.ecole_id) : null,
            classes: cl ? { id: cl.id, nom: cl.nom, niveau_base: cl.niveau_base } : null
          };
        });
      }

      if (table === "ecoles") {
        filtered = filtered.map(e => normaliserEcoleLocal(e));
      }

      const totalCount = filtered.length;
      let finalData = filtered;
      if (this._options && this._options.head) {
        finalData = null;
      }

      const res = {
        data: finalData,
        count: totalCount,
        error: null
      };

      if (typeof resolve === "function") resolve(res);
      return Promise.resolve(res);
    }
  };
}

// Moteur de mutations local
function creerMutationsLocales(table) {
  return {
    select(fields = "*", opts = {}) {
      const q = creerQueryBuilderLocal(table);
      return q.select(fields, opts);
    },

    insert(records) {
      const store = getLocalStore();
      if (!store[table]) store[table] = [];
      const list = Array.isArray(records) ? records : [records];
      const inseres = list.map(item => ({
        id: (item.id && estUUIDValide(item.id)) ? item.id : genererUUID(),
        created_at: item.created_at || new Date().toISOString(),
        ...item
      }));
      store[table].push(...inseres);
      saveLocalStore(store);

      const resultat = {
        data: inseres.length === 1 ? inseres[0] : inseres,
        error: null,
        select(fields = "*") {
          return {
            single: () => Promise.resolve({ data: inseres[0], error: null }),
            eq: () => this,
            order: () => this,
            then: (res, rej) => Promise.resolve({ data: inseres, error: null }).then(res, rej)
          };
        },
        single: () => Promise.resolve({ data: inseres[0], error: null }),
        then: (res, rej) => Promise.resolve({ data: inseres.length === 1 ? inseres[0] : inseres, error: null }).then(res, rej)
      };

      return resultat;
    },

    upsert(records) {
      const store = getLocalStore();
      if (!store[table]) store[table] = [];
      const list = Array.isArray(records) ? records : [records];
      const misAJour = [];
      list.forEach(rec => {
        const idx = store[table].findIndex(x => {
          if (rec.id && x.id === rec.id) return true;
          if (table === "notes") {
            return x.eleve_id === rec.eleve_id && x.periode === rec.periode && x.matiere === rec.matiere && x.type_note === rec.type_note;
          }
          return (rec.email && x.email === rec.email) || (rec.identifiant && x.identifiant === rec.identifiant);
        });
        if (idx >= 0) {
          store[table][idx] = Object.assign(store[table][idx], rec);
          misAJour.push(store[table][idx]);
        } else {
          const nouv = { 
            id: (rec.id && estUUIDValide(rec.id)) ? rec.id : genererUUID(), 
            created_at: rec.created_at || new Date().toISOString(), 
            ...rec 
          };
          store[table].push(nouv);
          misAJour.push(nouv);
        }
      });
      saveLocalStore(store);

      const resultat = {
        data: misAJour.length === 1 ? misAJour[0] : misAJour,
        error: null,
        select(fields = "*") {
          return {
            single: () => Promise.resolve({ data: misAJour[0], error: null }),
            eq: () => this,
            order: () => this,
            then: (res, rej) => Promise.resolve({ data: misAJour, error: null }).then(res, rej)
          };
        },
        single: () => Promise.resolve({ data: misAJour[0], error: null }),
        then: (res, rej) => Promise.resolve({ data: misAJour.length === 1 ? misAJour[0] : misAJour, error: null }).then(res, rej)
      };

      return resultat;
    },

    update(updates) {
      const conds = [];
      const updObj = {
        eq(col, val) {
          conds.push(item => item[col] === val || String(item[col]) === String(val));
          return updObj;
        },
        then(resolve, reject) {
          const store = getLocalStore();
          if (store[table]) {
            store[table].forEach(item => {
              if (conds.every(c => c(item))) {
                Object.assign(item, updates);
              }
            });
            saveLocalStore(store);
          }
          const res = { data: updates, error: null };
          if (typeof resolve === "function") resolve(res);
          return Promise.resolve(res);
        }
      };
      return updObj;
    },

    delete() {
      const conditions = [];
      const delObj = {
        eq(col, val) {
          conditions.push(item => item[col] === val || String(item[col]) === String(val));
          return delObj;
        },
        neq(col, val) {
          conditions.push(item => item[col] !== val && String(item[col]) !== String(val));
          return delObj;
        },
        then(resolve, reject) {
          const store = getLocalStore();
          if (store[table]) {
            if (conditions.length === 0) {
              store[table] = [];
            } else {
              store[table] = store[table].filter(item => !conditions.every(c => c(item)));
            }
            saveLocalStore(store);
          }
          const res = { data: null, error: null };
          if (typeof resolve === "function") resolve(res);
          return Promise.resolve(res);
        }
      };
      return delObj;
    }
  };
}

// ─── HELPERS JWT, DÉCALAGE D'HORLOGE SERVEUR & AUTO-RÉPARATION ───
let _sahServerClockOffsetMs = null;
try {
  if (typeof sessionStorage !== "undefined") {
    const savedOff = sessionStorage.getItem("SAH_SERVER_CLOCK_OFFSET_MS");
    if (savedOff !== null && savedOff !== "" && !Number.isNaN(Number(savedOff))) {
      _sahServerClockOffsetMs = Number(savedOff);
    }
  }
} catch (_) {}

function _enregistrerDateServeur(resp) {
  try {
    const dateHdr = resp && resp.headers && typeof resp.headers.get === "function" ? resp.headers.get("date") : null;
    if (!dateHdr) return;
    const srvMs = Date.parse(dateHdr);
    if (!Number.isNaN(srvMs) && srvMs > 1700000000000) {
      _sahServerClockOffsetMs = srvMs - Date.now();
      if (typeof sessionStorage !== "undefined") {
        try { sessionStorage.setItem("SAH_SERVER_CLOCK_OFFSET_MS", String(_sahServerClockOffsetMs)); } catch (_) {}
      }
    }
  } catch (_) {}
}

function _maintenantServeurMs() {
  return _sahServerClockOffsetMs !== null ? (Date.now() + _sahServerClockOffsetMs) : Date.now();
}

function decoderJwtPayload(token) {
  try {
    if (!token || typeof token !== "string") return null;
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    let b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const jsonStr = typeof atob === "function"
      ? decodeURIComponent(Array.prototype.map.call(atob(b64), c => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2)).join(""))
      : null;
    if (!jsonStr) return null;
    return JSON.parse(jsonStr);
  } catch (_) {
    return null;
  }
}

function estJwtExpire(token, margeSec = 20) {
  const payload = decoderJwtPayload(token);
  if (!payload || typeof payload.exp !== "number") return false;
  const nowSec = Math.floor(_maintenantServeurMs() / 1000);
  return nowSec >= (payload.exp - margeSec);
}

function aUnTokenSupabaseLocal() {
  try {
    if (typeof localStorage === "undefined") return false;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("sb-") && k.includes("auth-token") && localStorage.getItem(k)) {
        return true;
      }
    }
  } catch (_) {}
  return false;
}

function purgerTokensSupabaseObsoletes(marquerExpire = true) {
  try {
    if (typeof localStorage !== "undefined") {
      const aSupprimer = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith("sb-") && (k.includes("auth-token") || k.includes("-code-verifier"))) {
          aSupprimer.push(k);
        }
      }
      aSupprimer.forEach(k => localStorage.removeItem(k));
    }
    if (marquerExpire && typeof window !== "undefined") {
      window.SAH_AUTH_EXPIREE = true;
      try {
        window.dispatchEvent(new CustomEvent("sah:auth-expired"));
      } catch (_) {}
    }
  } catch (_) {}
}

// Client Hybride Supabase + LocalStore
function creerClientHybride() {
  let realClient = null;
  let sdkManquant = false;
  let _refreshPromise = null;

  const nativeFetch = (typeof window !== "undefined" && typeof window.fetch === "function")
    ? window.fetch.bind(window)
    : (typeof fetch === "function" ? fetch.bind(globalThis) : null);

  async function _rafraichirSessionSafe(forcer = false) {
    if (!realClient || !realClient.auth || typeof realClient.auth.refreshSession !== "function") {
      return null;
    }
    if (_refreshPromise) {
      return await _refreshPromise;
    }
    _refreshPromise = (async () => {
      try {
        let refreshTokenExistant = null;
        try {
          if (typeof localStorage !== "undefined") {
            for (let i = 0; i < localStorage.length; i++) {
              const k = localStorage.key(i);
              if (k && k.startsWith("sb-") && k.includes("auth-token")) {
                const raw = localStorage.getItem(k);
                if (raw) {
                  const parsed = JSON.parse(raw);
                  const sessObj = parsed?.currentSession || parsed?.session || parsed;
                  if (sessObj?.refresh_token) {
                    refreshTokenExistant = sessObj.refresh_token;
                    break;
                  }
                }
              }
            }
          }
        } catch (_) {}

        if (!refreshTokenExistant) {
          return null;
        }

        const refreshCall = refreshTokenExistant
          ? realClient.auth.refreshSession({ refresh_token: refreshTokenExistant })
          : realClient.auth.refreshSession();

        const timeoutCall = new Promise((resolve) => setTimeout(() => resolve({ data: null, error: { message: "timeout_refresh" } }), 6000));
        const res = await Promise.race([refreshCall, timeoutCall]);

        const nouvSess = res?.data?.session || null;
        if (!res?.error && nouvSess?.access_token && !estJwtExpire(nouvSess.access_token, 5)) {
          if (typeof window !== "undefined") window.SAH_AUTH_EXPIREE = false;
          if (nouvSess.user) setLocalSession(nouvSess.user);
          return nouvSess;
        }
        return null;
      } catch (_) {
        return null;
      } finally {
        _refreshPromise = null;
      }
    })();

    return await _refreshPromise;
  }

  async function sahFetch(input, init) {
    if (!nativeFetch) {
      throw new Error("API fetch indisponible.");
    }
    const urlStr = typeof input === "string" ? input : (input && input.url ? input.url : "");
    const estRequeteRestSupabase = Boolean(
      urlStr &&
      SUPABASE_URL &&
      urlStr.startsWith(SUPABASE_URL) &&
      (urlStr.includes("/rest/v1/") || urlStr.includes("/functions/v1/"))
    );

    if (!estRequeteRestSupabase) {
      const respAuth = await nativeFetch(input, init);
      if (urlStr && SUPABASE_URL && urlStr.startsWith(SUPABASE_URL)) {
        _enregistrerDateServeur(respAuth);
      }
      return respAuth;
    }

    const hdrs = new Headers((init && init.headers) || (typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined));
    const authHdr = hdrs.get("authorization") || hdrs.get("Authorization") || "";
    const matchBearer = authHdr.match(/^Bearer\s+(.+)$/i);
    const bearerToken = matchBearer ? matchBearer[1].trim() : "";
    const estTokenUtilisateur = Boolean(bearerToken && bearerToken !== SUPABASE_ANON_KEY);

    if (estTokenUtilisateur && estJwtExpire(bearerToken, 15)) {
      const sessFraiche = await _rafraichirSessionSafe(true);
      if (sessFraiche && sessFraiche.access_token) {
        hdrs.set("Authorization", "Bearer " + sessFraiche.access_token);
      } else {
        purgerTokensSupabaseObsoletes(true);
        hdrs.set("Authorization", "Bearer " + SUPABASE_ANON_KEY);
      }
    }

    const reqInit = { ...(init || {}), headers: hdrs };
    const resp = await nativeFetch(input, reqInit);
    _enregistrerDateServeur(resp);

    if (resp.status === 401 && estTokenUtilisateur) {
      let bodyErr = "";
      try {
        bodyErr = await resp.clone().text();
      } catch (_) {}
      const low = bodyErr.toLowerCase();
      if (low.includes("jwt expired") || low.includes("pgrst301") || low.includes("invalid jwt") || low.includes("jwserror") || low.includes("bad_jwt")) {
        const sessFraiche = await _rafraichirSessionSafe(true);
        const hdrsRetry = new Headers(hdrs);
        if (sessFraiche && sessFraiche.access_token && sessFraiche.access_token !== bearerToken) {
          hdrsRetry.set("Authorization", "Bearer " + sessFraiche.access_token);
          const respRetry = await nativeFetch(input, { ...(init || {}), headers: hdrsRetry });
          _enregistrerDateServeur(respRetry);
          return respRetry;
        }
        purgerTokensSupabaseObsoletes(true);
        hdrsRetry.set("Authorization", "Bearer " + SUPABASE_ANON_KEY);
        const respAnon = await nativeFetch(input, { ...(init || {}), headers: hdrsRetry });
        _enregistrerDateServeur(respAnon);
        return respAnon;
      }
    }

    return resp;
  }

  if (typeof window !== "undefined" && window.supabase && typeof window.supabase.createClient === "function") {
    if (SUPABASE_URL && estCleSupabaseValide(SUPABASE_ANON_KEY)) {
      try {
        realClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
          global: nativeFetch ? { fetch: sahFetch } : undefined,
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
          }
        });
        // Synchronisation intelligente : uniquement si des opérations hors-ligne ou une migration héritée restent à envoyer
        setTimeout(async () => {
          try {
            await _hydraterEtMigrerVersIndexedDB();
            const enAttente = await _idbQueueList();
            const metaMig = await _idbGetTable("meta");
            const doitMigrer = Boolean(metaMig && metaMig.syncPending);
            if (!enAttente.length && !doitMigrer) return;
            const sess = await verifierOuRafraichirSession();
            if (!sess?.user?.id) return;
            if (enAttente.length > 0) {
              await flushSyncQueueVersSupabase().catch(() => {});
            }
            if (doitMigrer) {
              const rep = await synchroniserDonneesLocalesVersSupabase().catch(() => null);
              if (rep && !rep.skipped && Array.isArray(rep.erreurs) && rep.erreurs.length === 0) {
                await _idbPutTable("meta", { ...metaMig, syncPending: false, syncedAt: new Date().toISOString() });
              }
            }
          } catch (_) {}
        }, 2200);
      } catch (err) {
        realClient = null;
      }
    }
  } else {
    sdkManquant = true;
    if (typeof console !== "undefined") {
      console.warn("[SAH] Bibliothèque Supabase non chargée sur cette page. Vérifiez le réseau ou les scripts locaux.");
    }
  }

  async function verifierOuRafraichirSession() {
    if (!realClient) return null;
    try {
      const avaitTokenLocal = aUnTokenSupabaseLocal();
      const res = await realClient.auth.getSession();
      let sess = res?.data?.session || null;
      if (sess && sess.access_token) {
        if (estJwtExpire(sess.access_token, 20)) {
          const nouv = await _rafraichirSessionSafe(true);
          if (nouv && nouv.access_token) {
            sess = nouv;
          } else {
            purgerTokensSupabaseObsoletes(true);
            setLocalSession(null);
            return null;
          }
        }
        if (typeof window !== "undefined") window.SAH_AUTH_EXPIREE = false;
        if (sess.user) setLocalSession(sess.user);
        return sess;
      }
      if (avaitTokenLocal) {
        const nouv = await _rafraichirSessionSafe(true);
        if (nouv && nouv.access_token) {
          if (typeof window !== "undefined") window.SAH_AUTH_EXPIREE = false;
          if (nouv.user) setLocalSession(nouv.user);
          return nouv;
        }
        purgerTokensSupabaseObsoletes(true);
      }
      setLocalSession(null);
      return null;
    } catch (_) {
      return null;
    }
  }

  let _oauthSettingsCache = null;

  async function estProviderOAuthActif(provider = "google") {
    if (!realClient || !SUPABASE_URL || !estCleSupabaseValide(SUPABASE_ANON_KEY)) return false;
    if (_oauthSettingsCache && typeof _oauthSettingsCache === "object") {
      return Boolean(_oauthSettingsCache?.external?.[provider]);
    }
    try {
      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 2500) : null;
      const resp = await nativeFetch(`${SUPABASE_URL}/auth/v1/settings`, {
        headers: { apikey: SUPABASE_ANON_KEY },
        signal: controller ? controller.signal : undefined
      });
      if (timer) clearTimeout(timer);
      _enregistrerDateServeur(resp);
      if (resp.ok) {
        _oauthSettingsCache = await resp.json();
        return Boolean(_oauthSettingsCache?.external?.[provider]);
      }
    } catch (_) {}
    return false;
  }

  return {
    _isHybride: true,
    _sdkManquant: sdkManquant,
    get realClient() { return realClient; },
    estConnecteASupabase() {
      return realClient !== null && estCleSupabaseValide(SUPABASE_ANON_KEY);
    },
    estProviderOAuthActif,
    verifierOuRafraichirSession,
    estSessionExpiree() {
      return typeof window !== "undefined" && Boolean(window.SAH_AUTH_EXPIREE);
    },

    auth: {
      async signInWithOAuth({ provider, options = {} }) {
        const actif = await estProviderOAuthActif(provider);
        if (actif && realClient && typeof realClient.auth?.signInWithOAuth === "function") {
          return await realClient.auth.signInWithOAuth({ provider, options });
        }
        return {
          data: null,
          error: {
            code: "provider_not_enabled",
            message: "Le fournisseur OAuth externe n'est pas activé sur le serveur."
          }
        };
      },

      async getSession() {
        if (realClient) {
          const sess = await verifierOuRafraichirSession();
          return { data: { session: sess }, error: null };
        }
        const s = getLocalSession();
        return { data: { session: s }, error: null };
      },

      async getUser() {
        if (realClient) {
          try {
            const sess = await verifierOuRafraichirSession();
            if (!sess) return { data: { user: null }, error: null };
            const res = await realClient.auth.getUser();
            if (res?.data?.user) return res;
            return { data: { user: sess.user || null }, error: null };
          } catch (_) {
            return { data: { user: null }, error: null };
          }
        }
        const s = getLocalSession();
        return { data: { user: s?.user || null }, error: null };
      },

      async signInWithPassword({ email, password }) {
        const saisieBrute = String(email || "");
        const mdpBrut = String(password || "");
        if (!saisieBrute || !mdpBrut || /\s/.test(saisieBrute)) {
          return {
            data: { user: null, session: null },
            error: { code: "WRONG_PASSWORD", message: "Nom d'utilisateur ou mot de passe incorrect." }
          };
        }

        // 1. Tenter avec Supabase réel
        if (realClient && estConnecteASupabase()) {
          try {
            const res = await realClient.auth.signInWithPassword({ email: saisieBrute, password: mdpBrut });
            if (!res.error && res.data?.user) {
              if (typeof window !== "undefined") window.SAH_AUTH_EXPIREE = false;
              setLocalSession(res.data.user);
              return res;
            }
            if (res.error) {
              return { data: { user: null, session: null }, error: res.error };
            }
          } catch (_) {
            // Repli vers le datastore local uniquement en cas de panne réseau réelle
          }
        }

        // 2. Repli vers le datastore local (hors-ligne uniquement)
        const store = getLocalStore();
        const emailMin = saisieBrute.toLowerCase();
        const profil = (store.profiles || []).find(p => {
          const matchEmail = (p.email || "").trim().toLowerCase() === emailMin;
          const identifiant = (p.identifiant || "").trim().toLowerCase();
          const matchId = !emailMin.includes("@") && identifiant && emailMin === identifiant;
          return matchEmail || matchId;
        });

        if (profil) {
          if (!password || !profil.mot_de_passe) {
            return { data: { user: null, session: null }, error: { code: "WRONG_PASSWORD", message: "Mot de passe requis ou compte non configuré." } };
          }
          const mdpOk = await verifierMotDePasseHash(password, profil.mot_de_passe);
          if (!mdpOk) {
            return { data: { user: null, session: null }, error: { code: "WRONG_PASSWORD", message: "Nom d'utilisateur ou mot de passe incorrect." } };
          }
          // Migration transparente d'un ancien mot de passe en clair vers un hachage PBKDF2
          if (!isHashMotDePasse(profil.mot_de_passe)) {
            try {
              profil.mot_de_passe = await hacherMotDePasse(password);
              saveLocalStore(store);
            } catch (_) {}
          }

          const roleSecurise = (profil.role === "super_admin" && (profil.email || "").toLowerCase() !== "honoreagbodo@gmail.com")
            ? "en_attente"
            : (profil.role || "en_attente");

          const userObj = {
            id: profil.id,
            email: profil.email || (profil.identifiant ? profil.identifiant + "@sah-ecole.local" : "user@sah-ecole.local"),
            user_metadata: {
              nom_complet: profil.nom_complet,
              titre: profil.titre || "M.",
              role: roleSecurise,
              demande_role: profil.demande_role || roleSecurise,
              ecole_id: profil.ecole_id,
              classe_id: profil.classe_id,
              telephone: profil.telephone,
              identifiant: profil.identifiant
            }
          };
          setLocalSession(userObj);
          return { data: { user: userObj, session: { user: userObj } }, error: null };
        }

        return {
          data: { user: null, session: null },
          error: {
            code: "EMAIL_NON_ASSOCIE",
            message: "Nom d'utilisateur ou mot de passe incorrect."
          }
        };
      },

      async signUp({ email, password, options = {} }) {
        const preserveCurrentSession = Boolean(options?.preserveCurrentSession || options?.preserveSession);
        const requireRealAuth = Boolean(options?.requireRealAuth);
        let prevSessionTokens = null;
        if (preserveCurrentSession && realClient) {
          try {
            const prevRes = await realClient.auth.getSession();
            if (prevRes?.data?.session?.access_token && prevRes?.data?.session?.refresh_token) {
              prevSessionTokens = {
                access_token: prevRes.data.session.access_token,
                refresh_token: prevRes.data.session.refresh_token
              };
            }
          } catch (_) {}
        }

        let authUser = null;
        let authSession = null;
        let remoteError = null;
        if (realClient) {
          try {
            const cleanOpts = { ...options };
            delete cleanOpts.preserveCurrentSession;
            delete cleanOpts.preserveSession;
            delete cleanOpts.requireRealAuth;
            const res = await realClient.auth.signUp({ email, password, options: cleanOpts });
            if (!res.error && res.data?.user) {
              authUser = res.data.user;
              authSession = res.data.session || null;
            } else if (res.error) {
              remoteError = res.error;
            }
          } catch (err) {
            remoteError = err;
          }
        }

        if (requireRealAuth && realClient && remoteError) {
          return { data: { user: null, session: null }, error: remoteError };
        }

        if (preserveCurrentSession && prevSessionTokens && realClient) {
          try {
            await realClient.auth.setSession(prevSessionTokens);
          } catch (_) {}
        }

        if (!authUser) {
          const meta = options?.data || {};
          authUser = {
            id: genererUUID(),
            email: email,
            user_metadata: meta
          };
        }

        if (!realClient) {
          // Hors-ligne uniquement : sauvegarder dans le store mémoire/IndexedDB (jamais localStorage)
          const store = getLocalStore();
          const meta = options?.data || {};
          const existantIdx = (store.profiles || []).findIndex(p => p.id === authUser.id || (p.email && p.email.toLowerCase() === email.toLowerCase()));
          const mdpHache = password ? await hacherMotDePasse(password) : "";
          const emailBas = String(email || "").toLowerCase().trim();
          const roleDemande = meta.role || meta.demande_role || "en_attente";
          const roleAttribue = (roleDemande === "super_admin" && emailBas !== "honoreagbodo@gmail.com")
            ? "en_attente"
            : roleDemande;

          const profRecord = {
            id: authUser.id,
            email: email,
            identifiant: meta.identifiant || email.split("@")[0],
            nom_complet: meta.nom_complet || "",
            titre: meta.titre || "M.",
            telephone: meta.telephone || "",
            role: roleAttribue,
            demande_role: meta.demande_role || roleAttribue,
            ecole_id: meta.ecole_id || null,
            classe_id: meta.classe_id || null,
            matiere: meta.matiere || null,
            mot_de_passe: mdpHache
          };

          if (existantIdx >= 0) store.profiles[existantIdx] = Object.assign(store.profiles[existantIdx], profRecord);
          else store.profiles.push(profRecord);

          saveLocalStore(store);
        } else {
          // En ligne avec Supabase : garder uniquement une entrée publique légère en mémoire (zéro mot de passe stocké)
          const store = getLocalStore();
          const meta = options?.data || {};
          const existantIdx = (store.profiles || []).findIndex(p => p.id === authUser.id);
          const profPublic = {
            id: authUser.id,
            email: email,
            identifiant: meta.identifiant || email.split("@")[0],
            nom_complet: meta.nom_complet || "",
            titre: meta.titre || "M.",
            telephone: meta.telephone || "",
            role: (meta.role === "super_admin" && String(email || "").toLowerCase().trim() !== "honoreagbodo@gmail.com")
              ? "en_attente"
              : (meta.role || meta.demande_role || "en_attente"),
            demande_role: meta.demande_role || meta.role || "en_attente",
            ecole_id: meta.ecole_id || null,
            classe_id: meta.classe_id || null,
            matiere: meta.matiere || null
          };
          if (existantIdx >= 0) store.profiles[existantIdx] = Object.assign(store.profiles[existantIdx], profPublic);
          else store.profiles.push(profPublic);
        }
        if (!preserveCurrentSession && (!realClient || authSession)) {
          setLocalSession(authUser);
        }

        return {
          data: { user: authUser, session: preserveCurrentSession ? null : (realClient ? authSession : { user: authUser }) },
          error: null
        };
      },

      async signOut() {
        if (realClient) {
          try { await realClient.auth.signOut(); } catch (_) {}
        }
        setLocalSession(null);
        if (typeof localStorage !== "undefined") {
          localStorage.removeItem("SAH_LOCAL_SESSION");
          localStorage.removeItem("SAH_ACTIVE_USER");
          try {
            const aSupprimer = [];
            for (let i = 0; i < localStorage.length; i++) {
              const k = localStorage.key(i);
              if (k && (k.startsWith("sb-") || k.includes("auth-token") || k.startsWith("SAH_SESSION"))) {
                aSupprimer.push(k);
              }
            }
            aSupprimer.forEach(k => localStorage.removeItem(k));
          } catch (_) {}
        }
        if (typeof sessionStorage !== "undefined") {
          try { sessionStorage.clear(); } catch (_) {}
        }
        return { error: null };
      },

      async signInWithOtp(params) {
        if (realClient && realClient.auth && typeof realClient.auth.signInWithOtp === "function") {
          return await realClient.auth.signInWithOtp(params);
        }
        return {
          data: null,
          error: { message: "Envoi de code OTP disponible uniquement avec une connexion Supabase active." }
        };
      },

      async verifyOtp(params) {
        if (realClient && realClient.auth && typeof realClient.auth.verifyOtp === "function") {
          const res = await realClient.auth.verifyOtp(params);
          if (!res.error && res.data?.user) {
            setLocalSession(res.data.user);
          }
          return res;
        }
        return {
          data: null,
          error: { message: "Vérification du code OTP indisponible hors-ligne." }
        };
      },

      async resetPasswordForEmail(email, options = {}) {
        if (realClient && realClient.auth && typeof realClient.auth.resetPasswordForEmail === "function") {
          return await realClient.auth.resetPasswordForEmail(email, options);
        }
        return {
          data: null,
          error: { message: "Réinitialisation par e-mail disponible uniquement avec une connexion Supabase active." }
        };
      },

      async updateUser(attributes) {
        if (realClient && realClient.auth && typeof realClient.auth.updateUser === "function") {
          const res = await realClient.auth.updateUser(attributes);
          if (!res.error && res.data?.user) {
            setLocalSession(res.data.user);
          }
          return res;
        }
        return {
          data: null,
          error: { message: "Mise à jour du compte indisponible hors-ligne." }
        };
      },

      onAuthStateChange(cb) {
        if (realClient) {
          try { return realClient.auth.onAuthStateChange(cb); } catch (_) {}
        }
        return { data: { subscription: { unsubscribe: () => {} } } };
      }
    },

    from(table) {
      if (realClient) {
        return realClient.from(table);
      }
      return creerMutationsLocales(table);
    },

    rpc(nom, params) {
      if (realClient) {
        return realClient.rpc(nom, params);
      }
      if (nom === "creer_nouvelle_ecole") {
        const store = getLocalStore();
        const nomPropre = (params.p_nom || params.nom || params.nom_ecole || "").trim().toUpperCase() || "ÉTABLISSEMENT SCOLAIRE";
        const ecole = {
          id: genererUUID(),
          nom: nomPropre,
          lieu: params.p_lieu || "",
          telephone: params.p_telephone || "",
          iepp: params.p_iepp || "",
          devise: params.p_devise || "",
          dre: params.p_dre || ""
        };
        store.ecoles.push(ecole);
        saveLocalStore(store);
        return Promise.resolve({ data: ecole, error: null });
      }
      if (nom === "creer_nouvelle_classe") {
        const store = getLocalStore();
        const nom = params.p_suffixe ? (params.p_niveau_base + " " + params.p_suffixe) : params.p_niveau_base;
        const cl = {
          id: genererUUID(),
          ecole_id: params.p_ecole_id,
          nom: nom,
          niveau_base: params.p_niveau_base,
          annee_scolaire: params.p_annee_scolaire || "2026-2027"
        };
        store.classes.push(cl);
        saveLocalStore(store);
        return Promise.resolve({ data: cl, error: null });
      }
      if (nom === "rechercher_profil_connexion") {
        const store = getLocalStore();
        const emailChercheRaw = String(params?.p_email || "");
        if (!emailChercheRaw || /\s/.test(emailChercheRaw)) {
          return Promise.resolve({ data: [], error: null });
        }
        const emailCherche = emailChercheRaw.toLowerCase();
        const estEmail = emailCherche.includes("@");
        const p = (store.profiles || []).find(pr => {
          const em = String(pr.email || "").trim().toLowerCase();
          const iden = String(pr.identifiant || "").trim().toLowerCase();
          if (estEmail) return em === emailCherche;
          if (emailCherche === "honore" && em === "honoreagbodo@gmail.com") return true;
          return Boolean(iden && iden === emailCherche);
        });
        if (!p) return Promise.resolve({ data: [], error: null });
        return Promise.resolve({
          data: [{
            id: p.id,
            identifiant: p.identifiant,
            email: p.email,
            ecole_id: String(p.email || "").toLowerCase() === "honoreagbodo@gmail.com" ? null : (p.ecole_id || null),
            role: p.role,
            nom_complet: p.nom_complet,
            a_mot_de_passe: Boolean(p.mot_de_passe && String(p.mot_de_passe).trim())
          }],
          error: null
        });
      }
      return Promise.resolve({ data: null, error: null });
    }
  };
}

// ─── FILE DE SYNCHRONISATION HORS-LIGNE (INDEXEDDB -> SUPABASE) ───
async function queueSyncOp(table, op, record, options = {}) {
  if (!table || !op) return null;
  const dedupeKey = options.key || (
    table === "notes" && record
      ? `notes:${record.eleve_id}:${record.periode}:${record.matiere}:${record.type_note}`
      : `${table}:${op}:${record?.id || genererUUID()}`
  );
  const item = {
    id: dedupeKey,
    table,
    op, // 'upsert' | 'insert' | 'update' | 'delete'
    record: record || null,
    match: options.match || null,
    onConflict: options.onConflict || null,
    createdAt: Date.now(),
    attempts: 0,
    lastError: ""
  };
  await _idbQueueAdd(item);
  return item;
}

async function flushSyncQueueVersSupabase() {
  if (_sahSyncEnCours) return { flushed: 0, remaining: 0, skipped: true };
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    const restant = await _idbQueueList();
    return { flushed: 0, remaining: restant.length, offline: true };
  }
  if (!supabaseClient?.estConnecteASupabase?.() || !supabaseClient.realClient) {
    const restant = await _idbQueueList();
    return { flushed: 0, remaining: restant.length, offline: true };
  }
  const sess = await supabaseClient.verifierOuRafraichirSession?.();
  if (!sess?.user?.id) {
    const restant = await _idbQueueList();
    return { flushed: 0, remaining: restant.length, skipped: true };
  }

  _sahSyncEnCours = true;
  let flushed = 0;
  let failed = 0;
  try {
    const queue = await _idbQueueList();
    const client = supabaseClient.realClient;
    for (const item of queue) {
      try {
        let error = null;
        if (item.op === "upsert" && item.record) {
          const opts = item.onConflict ? { onConflict: item.onConflict } : undefined;
          const res = await client.from(item.table).upsert(item.record, opts);
          error = res?.error || null;
        } else if (item.op === "insert" && item.record) {
          const res = await client.from(item.table).insert(item.record);
          error = res?.error || null;
        } else if (item.op === "update" && item.record && item.match) {
          let q = client.from(item.table).update(item.record);
          Object.entries(item.match).forEach(([k, v]) => { q = q.eq(k, v); });
          const res = await q;
          error = res?.error || null;
        } else if (item.op === "delete" && item.match) {
          let q = client.from(item.table).delete();
          Object.entries(item.match).forEach(([k, v]) => { q = q.eq(k, v); });
          const res = await q;
          error = res?.error || null;
        }
        if (error) {
          // Ne jamais supprimer un élément non synchronisé !
          item.attempts = (item.attempts || 0) + 1;
          item.lastError = String(error.message || "Erreur Supabase");
          await _idbQueueAdd(item);
          failed++;
        } else {
          await _idbQueueDelete(item.id);
          flushed++;
        }
      } catch (err) {
        item.attempts = (item.attempts || 0) + 1;
        item.lastError = String(err?.message || "Erreur réseau");
        await _idbQueueAdd(item);
        failed++;
      }
    }
    return { flushed, remaining: failed, erreurs: failed };
  } finally {
    _sahSyncEnCours = false;
  }
}

// ─── SYNCHRONISATION INDEXEDDB / STORE -> SUPABASE RÉEL (AVEC VERROU ANTI-RÉPÉTITION) ───
async function synchroniserDonneesLocalesVersSupabase(options = {}) {
  if (!supabaseClient.estConnecteASupabase() || !supabaseClient.realClient) {
    throw new Error("Impossible de synchroniser : la connexion réelle à Supabase n'est pas active.");
  }
  const rapport = { ecoles: 0, classes: 0, eleves: 0, notes: 0, profiles: 0, erreurs: [] };
  if (_sahSyncEnCours) return { ...rapport, skipped: true };
  if (!options.forcer && Date.now() - _sahLastSyncTs < 30000) {
    return { ...rapport, skipped: true };
  }

  const client = supabaseClient.realClient;

  // Ne jamais synchroniser automatiquement sans session authentifiée réelle
  if (!options.forcer) {
    try {
      const sessRes = await client.auth.getSession();
      if (!sessRes?.data?.session?.user?.id) {
        return { ...rapport, skipped: true };
      }
    } catch (_) {
      return { ...rapport, skipped: true };
    }
  }

  _sahSyncEnCours = true;
  _sahLastSyncTs = Date.now();
  try {
    await _hydraterEtMigrerVersIndexedDB();
    const store = getLocalStore();

  // Dictionnaire de migration des anciens IDs non-UUID vers des UUID valides Postgres
  const idMap = new Map();
  function mapperId(ancienId) {
    if (!ancienId) return null;
    const str = String(ancienId).trim();
    if (estUUIDValide(str)) return str;
    if (idMap.has(str)) return idMap.get(str);
    const nouvId = genererUUID();
    idMap.set(str, nouvId);
    return nouvId;
  }

  // 1. Écoles (parent de classes et profils)
  if (Array.isArray(store.ecoles) && store.ecoles.length > 0) {
    for (const ec of store.ecoles) {
      try {
        const uuidEcole = mapperId(ec.id);
        const { error } = await client.from("ecoles").upsert({
          id: uuidEcole,
          nom: ec.nom,
          lieu: ec.lieu || "",
          telephone: ec.telephone || "",
          iepp: ec.iepp || "",
          devise: ec.devise || "F CFA",
          dre: ec.dre || ""
        });
        if (error) {
          rapport.erreurs.push(`École ${ec.nom}: ${error.message}`);
        } else {
          ec.id = uuidEcole;
          rapport.ecoles++;
        }
      } catch (e) {
        rapport.erreurs.push(`École ${ec.nom}: ${e.message}`);
      }
    }
  }

  // 2. Classes (enfant de ecoles)
  if (Array.isArray(store.classes) && store.classes.length > 0) {
    for (const cl of store.classes) {
      try {
        const uuidClasse = mapperId(cl.id);
        const uuidEcole = mapperId(cl.ecole_id);
        const { error } = await client.from("classes").upsert({
          id: uuidClasse,
          ecole_id: uuidEcole,
          nom: cl.nom,
          niveau_base: cl.niveau_base || cl.nom,
          annee_scolaire: cl.annee_scolaire || "2026-2027"
        });
        if (error) {
          rapport.erreurs.push(`Classe ${cl.nom}: ${error.message}`);
        } else {
          cl.id = uuidClasse;
          cl.ecole_id = uuidEcole;
          rapport.classes++;
        }
      } catch (e) {
        rapport.erreurs.push(`Classe ${cl.nom}: ${e.message}`);
      }
    }
  }

  // 3. Profils (utilisateurs & comptes auth)
  if (Array.isArray(store.profiles) && store.profiles.length > 0) {
    for (const p of store.profiles) {
      try {
        const uuidEcole = mapperId(p.ecole_id);
        const uuidClasse = mapperId(p.classe_id);
        const email = p.email || (p.identifiant ? (p.identifiant.includes("@") ? p.identifiant : p.identifiant + "@sah.ecole") : null);
        const mdpStocke = p.mot_de_passe || "";
        const mdpPourHash = mdpStocke ? (isHashMotDePasse(mdpStocke) ? mdpStocke : await hacherMotDePasse(mdpStocke)) : "";

        let authUserId = null;
        if (email && mdpStocke && !isHashMotDePasse(mdpStocke)) {
          try {
            const { data: authData } = await client.auth.signUp({
              email: email,
              password: mdpStocke,
              options: {
                data: {
                  nom_complet: p.nom_complet || "",
                  titre: p.titre || "M.",
                  role: p.role || "en_attente",
                  identifiant: p.identifiant || email.split("@")[0],
                  ecole_id: uuidEcole,
                  classe_id: uuidClasse
                }
              }
            });
            if (authData?.user?.id) {
              authUserId = authData.user.id;
            }
          } catch (_) {}
        }

        const finalUserId = authUserId || (estUUIDValide(p.id) ? p.id : mapperId(p.id));
        idMap.set(p.id, finalUserId);

        const { error } = await client.from("profiles").upsert({
          id: finalUserId,
          email: email || p.email || "",
          mot_de_passe: mdpPourHash,
          nom_complet: p.nom_complet || "",
          titre: p.titre || "M.",
          role: p.role || "en_attente",
          demande_role: p.demande_role || p.role || "en_attente",
          telephone: p.telephone || "",
          identifiant: p.identifiant || (email ? email.split("@")[0] : ""),
          ecole_id: uuidEcole,
          classe_id: uuidClasse,
          matiere: p.matiere || null
        });

        if (error) {
          rapport.erreurs.push(`Profil ${p.nom_complet || p.email || p.identifiant}: ${error.message}`);
        } else {
          p.id = finalUserId;
          p.ecole_id = uuidEcole;
          p.classe_id = uuidClasse;
          rapport.profiles++;
        }
      } catch (e) {
        rapport.erreurs.push(`Profil ${p.nom_complet || p.email}: ${e.message}`);
      }
    }
  }

  // 4. Élèves (enfant de ecoles & classes)
  if (Array.isArray(store.eleves) && store.eleves.length > 0) {
    for (const el of store.eleves) {
      try {
        const uuidEleve = mapperId(el.id);
        const uuidEcole = mapperId(el.ecole_id);
        const uuidClasse = mapperId(el.classe_id);
        const { error } = await client.from("eleves").upsert({
          id: uuidEleve,
          ecole_id: uuidEcole,
          classe_id: uuidClasse,
          nom: el.nom,
          prenom: el.prenom || "",
          sexe: el.sexe || el.genre || "M",
          genre: el.sexe || el.genre || "M",
          date_naissance: el.date_naissance || null,
          matricule: el.matricule || "",
          nom_parent: el.nom_parent || "",
          telephone_parent: el.telephone_parent || "",
          annee_scolaire: el.annee_scolaire || "2026-2027"
        });
        if (error) {
          rapport.erreurs.push(`Élève ${el.nom}: ${error.message}`);
        } else {
          el.id = uuidEleve;
          el.ecole_id = uuidEcole;
          el.classe_id = uuidClasse;
          rapport.eleves++;
        }
      } catch (e) {
        rapport.erreurs.push(`Élève ${el.nom}: ${e.message}`);
      }
    }
  }

  // 5. Notes (enfant de ecoles, classes, eleves)
  if (Array.isArray(store.notes) && store.notes.length > 0) {
    for (const n of store.notes) {
      try {
        const uuidNote = mapperId(n.id);
        const uuidEcole = mapperId(n.ecole_id);
        const uuidClasse = mapperId(n.classe_id);
        const uuidEleve = mapperId(n.eleve_id);
        const { error } = await client.from("notes").upsert({
          id: uuidNote,
          ecole_id: uuidEcole,
          classe_id: uuidClasse,
          eleve_id: uuidEleve,
          matiere: n.matiere,
          type_note: n.type_note || "COMPOSITION",
          valeur: Number(n.valeur) || 0,
          periode: n.periode || "COMPOSITION DU PREMIER TRIMESTRE",
          annee_scolaire: n.annee_scolaire || "2026-2027"
        });
        if (error) {
          rapport.erreurs.push(`Note ${n.matiere}: ${error.message}`);
        } else {
          n.id = uuidNote;
          n.ecole_id = uuidEcole;
          n.classe_id = uuidClasse;
          n.eleve_id = uuidEleve;
          rapport.notes++;
        }
      } catch (e) {
        rapport.erreurs.push(`Note ${n.matiere}: ${e.message}`);
      }
    }
  }

    // Sauvegarder les UUIDs mis à jour dans IndexedDB (jamais dans localStorage)
    saveLocalStore(store);

    return rapport;
  } finally {
    _sahSyncEnCours = false;
  }
}

// État synthétique de la connexion Supabase
function getStatutConnexionSupabase() {
  const connecte = Boolean(supabaseClient && supabaseClient.estConnecteASupabase && supabaseClient.estConnecteASupabase());
  const store = getLocalStore();
  const compteurs = {
    ecoles: (store?.ecoles || []).length,
    classes: (store?.classes || []).length,
    eleves: (store?.eleves || []).length,
    notes: (store?.notes || []).length,
    profiles: (store?.profiles || []).length
  };
  const totalItemsLocaux = Object.values(compteurs).reduce((a, b) => a + b, 0);

  return {
    connecte,
    url: SUPABASE_URL,
    cleDetectee: estCleSupabaseValide(SUPABASE_ANON_KEY),
    compteurs,
    totalItemsLocaux
  };
}

// Initialisation globale unique
const supabaseClient = creerClientHybride();

// ─── PURGE AUTOMATIQUE CLIENT : ÉLIMINATION DE TOUT COMPTE OU ÉCOLE DÉMO ───
(function purgerDonneesDemoClient() {
  if (typeof localStorage === "undefined") return;
  try {
    // 1. Nettoyer les clés spécifiques aux anciennes écoles de démo
    const clesASupprimer = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      const ku = k.toUpperCase();
      if (ku.includes("RÉFÉRENCE") || ku.includes("REFERENCE") || ku.includes("00000000-0000-0000-0000-000000000001") || ku.includes("ECOLE-LA-REFERENCE") || ku.includes("C3CDEACB")) {
        if (k !== "SAH_LOCAL_SESSION" && k !== "SAH_PROFIL_SESSION" && k !== "SAH_ACTIVE_USER_PROFILE") {
          clesASupprimer.push(k);
        }
      }
    }
    clesASupprimer.forEach(k => {
      try { localStorage.removeItem(k); } catch (_) {}
    });

    // 2. Nettoyer SAH_ECOLE_ACTIVE_NOM si c'était l'école démo
    const activeNom = localStorage.getItem("SAH_ECOLE_ACTIVE_NOM");
    if (activeNom && (activeNom.toUpperCase().includes("RÉFÉRENCE") || activeNom.toUpperCase().includes("REFERENCE") || activeNom.toUpperCase().includes("DEMO"))) {
      localStorage.removeItem("SAH_ECOLE_ACTIVE_NOM");
      localStorage.removeItem("SAH_ECOLE_ACTIVE_ID");
    }

    const estEcoleDemo = (e) => {
      if (!e) return true;
      const id = String(e.id || "").toLowerCase();
      if (id === "00000000-0000-0000-0000-000000000001" || id === "ecole-la-reference-lome" || id === "c3cdeacb-4c31-443e-9228-07c52b3aa9fc") return true;
      const n = String(e.nom || "").toUpperCase().trim();
      return n.includes("RÉFÉRENCE") || n.includes("REFERENCE") || /^DEMO(\b|[\s_-])/.test(n) || /^TEST(\b|[\s_-])/.test(n);
    };
    const estCompteDemo = (emRaw, idenRaw) => {
      const em = String(emRaw || "").toLowerCase().trim();
      const iden = String(idenRaw || "").toLowerCase().trim();
      if (em === "honoreagbodo@gmail.com" || iden === "honore") return false;
      const rxDemo = /(^|[._-])(demo|reference)([._@-]|$)|^(test)[._@-]/i;
      return rxDemo.test(em) || rxDemo.test(iden) || iden === "test" || iden === "demo";
    };

    // 3. Nettoyer SAH_ECOLES_CACHE (écriture sécurisée anti-quota)
    const cacheRaw = localStorage.getItem("SAH_ECOLES_CACHE");
    if (cacheRaw) {
      try {
        const cache = JSON.parse(cacheRaw);
        if (Array.isArray(cache)) {
          const filtre = cache.filter(e => !estEcoleDemo(e));
          if (filtre.length !== cache.length) {
            sahSafeSetLocalStorage("SAH_ECOLES_CACHE", JSON.stringify(filtre));
          }
          if (typeof window !== "undefined") window.SAH_ECOLES_CACHE = filtre;
        }
      } catch (_) {}
    }

    // 4. La migration et le nettoyage de l'ancien SAH_LOCAL_DB sont gérés de façon sûre vers IndexedDB (SAH_OFFLINE_DB)
    _hydraterEtMigrerVersIndexedDB().catch(() => {});

    // 5. Nettoyer la session si elle appartenait à un faux compte démo
    ["SAH_ACTIVE_USER_PROFILE", "SAH_PROFIL_SESSION", "SAH_PROFIL_SESSION_KEY"].forEach(cle => {
      const sessRaw = localStorage.getItem(cle);
      if (sessRaw) {
        try {
          const sess = JSON.parse(sessRaw);
          if (estCompteDemo(sess.email, sess.identifiant)) {
            localStorage.removeItem(cle);
            localStorage.removeItem("SAH_LOCAL_SESSION");
          }
        } catch (_) {}
      }
    });
  } catch (_) {}
})();

// API unifiée de stockage durable & synchronisation
const SAH_STORAGE = {
  safeSetLocal: sahSafeSetLocalStorage,
  saveBlob: _idbPutBlob,
  getBlob: _idbGetBlob,
  getBlobSync(key) { return _sahBlobMemoryCache.has(key) ? _sahBlobMemoryCache.get(key) : null; },
  deleteBlob: _idbDeleteBlob,
  queueSyncOp,
  flushSyncQueue: flushSyncQueueVersSupabase,
  hydrater: _hydraterEtMigrerVersIndexedDB,
  async getPendingSyncCount() {
    const q = await _idbQueueList();
    return q.length;
  },
  async getStatus() {
    const pendingSync = await this.getPendingSyncCount();
    let estimate = null;
    try {
      if (typeof navigator !== "undefined" && navigator.storage && typeof navigator.storage.estimate === "function") {
        estimate = await navigator.storage.estimate();
      }
    } catch (_) {}
    return {
      indexedDbActive: _sahIdbAvailable,
      legacyLocalDbPresent: typeof localStorage !== "undefined" && Boolean(localStorage.getItem("SAH_LOCAL_DB")),
      pendingSync,
      online: typeof navigator === "undefined" ? true : navigator.onLine !== false,
      quotaBytes: estimate?.quota || null,
      usageBytes: estimate?.usage || null
    };
  },
  exportRecoveryJson() {
    return JSON.stringify({
      format: "SAH_RECOVERY_CACHE_V1",
      exportedAt: new Date().toISOString(),
      tables: _sahMemoryStore
    });
  }
};

// Relancer automatiquement la synchronisation quand la connexion internet revient
if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  window.addEventListener("online", () => {
    setTimeout(() => {
      flushSyncQueueVersSupabase().catch(() => {});
    }, 1000);
  });
}

if (typeof window !== "undefined") {
  window.SUPABASE_URL = SUPABASE_URL;
  window.SUPABASE_ANON_KEY = SUPABASE_ANON_KEY;
  window.supabaseClient = supabaseClient;
  window.SAH_STORAGE = SAH_STORAGE;
  window.sahSafeSetLocalStorage = sahSafeSetLocalStorage;
  window.getLocalStore = getLocalStore;
  window.saveLocalStore = saveLocalStore;
  window.estCleSupabaseValide = estCleSupabaseValide;
  window.genererUUID = genererUUID;
  window.estUUIDValide = estUUIDValide;
  window.synchroniserDonneesLocalesVersSupabase = synchroniserDonneesLocalesVersSupabase;
  window.getStatutConnexionSupabase = getStatutConnexionSupabase;
  window.decoderJwtPayload = decoderJwtPayload;
  window.estJwtExpire = estJwtExpire;
  window.purgerTokensSupabaseObsoletes = purgerTokensSupabaseObsoletes;
  window.escapeHtml = escapeHtml;
  window.escHtml = escapeHtml;
  window.escapeJsStr = escapeJsStr;
  window.sanitizeImageUrl = sanitizeImageUrl;
  window.sanitizeHref = sanitizeHref;
  window.nettoyerObjetProfilPublic = nettoyerObjetProfilPublic;
  window.hacherMotDePasse = hacherMotDePasse;
  window.verifierMotDePasseHash = verifierMotDePasseHash;
  window.isHashMotDePasse = isHashMotDePasse;
}
