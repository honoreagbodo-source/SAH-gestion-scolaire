/**
 * SAH Gestion Scolaire — Générateur QR Code autonome (ISO/IEC 18004, zéro CDN)
 * Mode Byte UTF-8, niveaux ECC L/M, versions 1 à 20, masques 0 à 7 optimisés.
 */
(function (global) {
  "use strict";

  // Tables Reed-Solomon GF(256) (polynôme primitif 0x11d)
  const GF_EXP = new Array(512);
  const GF_LOG = new Array(256);
  (function initGF() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
  })();

  function gfMul(a, b) {
    return (a === 0 || b === 0) ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(ecLen) {
    let poly = [1];
    for (let i = 0; i < ecLen; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsComputeEC(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const buf = data.concat(new Array(ecLen).fill(0));
    for (let i = 0; i < data.length; i++) {
      const coef = buf[i];
      if (coef !== 0) {
        for (let j = 0; j < gen.length; j++) {
          buf[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return buf.slice(data.length);
  }

  // [ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data] pour Versions 1..20 (L=0, M=1)
  const RS_BLOCKS = {
    L: [
      null,
      [7, 1, 19, 0, 0], [10, 1, 34, 0, 0], [15, 1, 55, 0, 0], [20, 1, 80, 0, 0],
      [26, 1, 108, 0, 0], [18, 2, 68, 0, 0], [20, 2, 78, 0, 0], [24, 2, 97, 0, 0],
      [30, 2, 116, 0, 0], [18, 2, 68, 2, 69], [20, 4, 81, 0, 0], [24, 2, 92, 2, 93],
      [26, 4, 107, 0, 0], [30, 3, 115, 1, 116], [22, 5, 87, 1, 88], [24, 5, 98, 1, 99],
      [28, 1, 107, 5, 108], [30, 5, 120, 1, 121], [28, 3, 113, 4, 114], [28, 3, 107, 5, 108]
    ],
    M: [
      null,
      [10, 1, 16, 0, 0], [16, 1, 28, 0, 0], [26, 1, 44, 0, 0], [18, 2, 32, 0, 0],
      [24, 2, 43, 0, 0], [16, 4, 27, 0, 0], [18, 4, 31, 0, 0], [22, 2, 38, 2, 39],
      [22, 3, 36, 2, 37], [26, 4, 43, 1, 44], [30, 1, 50, 4, 51], [22, 6, 36, 2, 37],
      [22, 8, 37, 1, 38], [24, 4, 40, 5, 41], [24, 5, 41, 5, 42], [28, 7, 45, 3, 46],
      [28, 10, 46, 1, 47], [26, 9, 43, 4, 44], [26, 3, 44, 11, 45], [26, 3, 41, 13, 42]
    ]
  };

  // Positions des motifs d'alignement (versions 1..20)
  const ALIGN_POS = [
    null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
    [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54],
    [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70], [6, 26, 50, 74],
    [6, 30, 54, 78], [6, 30, 56, 82], [6, 30, 58, 86], [6, 34, 62, 90]
  ];

  // Format bits ECC : L=01, M=00
  const ECC_FORMAT_BITS = { L: 1, M: 0 };

  function bchFormatInfo(eccBit, mask) {
    const data = (eccBit << 3) | mask;
    let d = data << 10;
    const poly = 0x537;
    for (let i = 14; i >= 10; i--) {
      if ((d >> i) & 1) d ^= poly << (i - 10);
    }
    return ((data << 10) | d) ^ 0x5412;
  }

  function bchVersionInfo(ver) {
    let d = ver << 12;
    const poly = 0x1f25;
    for (let i = 17; i >= 12; i--) {
      if ((d >> i) & 1) d ^= poly << (i - 12);
    }
    return (ver << 12) | d;
  }

  function utf8Bytes(str) {
    const s = String(str || "");
    if (typeof TextEncoder !== "undefined") {
      return Array.from(new TextEncoder().encode(s));
    }
    const out = [];
    for (let i = 0; i < s.length; i++) {
      let c = s.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
        const c2 = s.charCodeAt(++i);
        const cp = 0x10000 + (((c & 0x3ff) << 10) | (c2 & 0x3ff));
        out.push(
          0xf0 | (cp >> 18),
          0x80 | ((cp >> 12) & 0x3f),
          0x80 | ((cp >> 6) & 0x3f),
          0x80 | (cp & 0x3f)
        );
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return out;
  }

  function getDataCapacityBytes(ver, ecc) {
    const spec = RS_BLOCKS[ecc][ver];
    return spec[1] * spec[2] + spec[3] * spec[4];
  }

  function chooseVersion(byteLen, ecc) {
    for (let v = 1; v <= 20; v++) {
      const countBits = v <= 9 ? 8 : 16;
      const overheadBits = 4 + countBits;
      const totalBytes = Math.ceil((overheadBits + byteLen * 8) / 8);
      if (totalBytes <= getDataCapacityBytes(v, ecc)) return v;
    }
    return -1;
  }

  function encodeDataCodewords(bytes, ver, ecc) {
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };
    const countBits = ver <= 9 ? 8 : 16;
    pushBits(0b0100, 4); // Mode Byte
    pushBits(bytes.length, countBits);
    for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);

    const capBits = getDataCapacityBytes(ver, ecc) * 8;
    const term = Math.min(4, capBits - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const cw = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      cw.push(b);
    }
    const pad = [0xec, 0x11];
    let pIdx = 0;
    const capBytes = capBits / 8;
    while (cw.length < capBytes) {
      cw.push(pad[pIdx & 1]);
      pIdx++;
    }
    return cw;
  }

  function interleaveBlocks(dataCw, ver, ecc) {
    const [ecLen, g1Count, g1Data, g2Count, g2Data] = RS_BLOCKS[ecc][ver];
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let i = 0; i < g1Count; i++) {
      const blk = dataCw.slice(offset, offset + g1Data);
      offset += g1Data;
      dataBlocks.push(blk);
      ecBlocks.push(rsComputeEC(blk, ecLen));
    }
    for (let i = 0; i < g2Count; i++) {
      const blk = dataCw.slice(offset, offset + g2Data);
      offset += g2Data;
      dataBlocks.push(blk);
      ecBlocks.push(rsComputeEC(blk, ecLen));
    }
    const out = [];
    const maxDataLen = Math.max(g1Data, g2Data);
    for (let i = 0; i < maxDataLen; i++) {
      for (let b = 0; b < dataBlocks.length; b++) {
        if (i < dataBlocks[b].length) out.push(dataBlocks[b][i]);
      }
    }
    for (let i = 0; i < ecLen; i++) {
      for (let b = 0; b < ecBlocks.length; b++) {
        out.push(ecBlocks[b][i]);
      }
    }
    return out;
  }

  function maskFn(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2 + (r * c) % 3) === 0;
      case 6: return (((r * c) % 2 + (r * c) % 3) % 2) === 0;
      case 7: return (((r + c) % 2 + (r * c) % 3) % 2) === 0;
      default: return false;
    }
  }

  function buildBaseMatrix(ver) {
    const size = ver * 4 + 17;
    const mat = Array.from({ length: size }, () => new Array(size).fill(false));
    const isFunc = Array.from({ length: size }, () => new Array(size).fill(false));

    const setFunc = (r, c, v) => {
      if (r >= 0 && r < size && c >= 0 && c < size) {
        mat[r][c] = Boolean(v);
        isFunc[r][c] = true;
      }
    };

    const drawFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = r0 + dr, c = c0 + dc;
          if (r < 0 || r >= size || c < 0 || c >= size) continue;
          const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const dark = inside && (
            dr === 0 || dr === 6 || dc === 0 || dc === 6 ||
            (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)
          );
          setFunc(r, c, dark);
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Alignment patterns
    const pos = ALIGN_POS[ver];
    for (let i = 0; i < pos.length; i++) {
      for (let j = 0; j < pos.length; j++) {
        const cr = pos[i], cc = pos[j];
        if ((cr <= 8 && cc <= 8) || (cr <= 8 && cc >= size - 9) || (cr >= size - 9 && cc <= 8)) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            setFunc(cr + dr, cc + dc, dark);
          }
        }
      }
    }

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      if (!isFunc[6][i]) setFunc(6, i, i % 2 === 0);
      if (!isFunc[i][6]) setFunc(i, 6, i % 2 === 0);
    }

    // Dark module
    setFunc(size - 8, 8, true);

    // Réserver zones format info
    for (let i = 0; i <= 8; i++) {
      if (!isFunc[8][i]) setFunc(8, i, false);
      if (!isFunc[i][8]) setFunc(i, 8, false);
    }
    for (let i = 0; i < 8; i++) {
      if (!isFunc[8][size - 1 - i]) setFunc(8, size - 1 - i, false);
      if (!isFunc[size - 1 - i][8]) setFunc(size - 1 - i, 8, false);
    }

    // Version info (versions >= 7)
    if (ver >= 7) {
      const vBits = bchVersionInfo(ver);
      for (let i = 0; i < 18; i++) {
        const bit = ((vBits >> i) & 1) === 1;
        const a = Math.floor(i / 3);
        const b = i % 3;
        setFunc(size - 11 + b, a, bit);
        setFunc(a, size - 11 + b, bit);
      }
    }

    return { mat, isFunc, size };
  }

  function placeDataBits(mat, isFunc, size, codewords) {
    const bits = [];
    for (let i = 0; i < codewords.length; i++) {
      for (let b = 7; b >= 0; b--) bits.push(((codewords[i] >> b) & 1) === 1);
    }
    let bitIdx = 0;
    let upward = true;
    for (let col = size - 1; col >= 1; col -= 2) {
      if (col === 6) col--;
      for (let step = 0; step < size; step++) {
        const r = upward ? (size - 1 - step) : step;
        for (let dc = 0; dc < 2; dc++) {
          const c = col - dc;
          if (!isFunc[r][c]) {
            mat[r][c] = bitIdx < bits.length ? bits[bitIdx++] : false;
          }
        }
      }
      upward = !upward;
    }
  }

  function applyFormatInfo(mat, size, ecc, mask) {
    const bits = bchFormatInfo(ECC_FORMAT_BITS[ecc], mask);
    const getBit = (i) => ((bits >> i) & 1) === 1;
    // Top-left copy
    for (let i = 0; i <= 5; i++) mat[8][i] = getBit(14 - i);
    mat[8][7] = getBit(8);
    mat[8][8] = getBit(7);
    mat[7][8] = getBit(6);
    for (let i = 9; i <= 14; i++) mat[14 - i][8] = getBit(14 - i);
    // Split copy (bottom-left & top-right)
    for (let i = 0; i < 7; i++) mat[size - 1 - i][8] = getBit(14 - i);
    for (let i = 0; i < 8; i++) mat[8][size - 8 + i] = getBit(7 - i);
  }

  function scorePenalty(mat, size) {
    let score = 0;
    // Rule 1: runs of same color >= 5
    for (let r = 0; r < size; r++) {
      let run = 1;
      for (let c = 1; c < size; c++) {
        if (mat[r][c] === mat[r][c - 1]) run++;
        else { if (run >= 5) score += 3 + (run - 5); run = 1; }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    for (let c = 0; c < size; c++) {
      let run = 1;
      for (let r = 1; r < size; r++) {
        if (mat[r][c] === mat[r - 1][c]) run++;
        else { if (run >= 5) score += 3 + (run - 5); run = 1; }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    // Rule 2: 2x2 blocks
    for (let r = 0; r < size - 1; r++) {
      for (let c = 0; c < size - 1; c++) {
        const v = mat[r][c];
        if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) score += 3;
      }
    }
    // Rule 3: finder-like patterns
    const pat1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
    const pat2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c <= size - 11; c++) {
        let m1 = true, m2 = true;
        for (let k = 0; k < 11; k++) {
          const bit = mat[r][c + k] ? 1 : 0;
          if (bit !== pat1[k]) m1 = false;
          if (bit !== pat2[k]) m2 = false;
        }
        if (m1 || m2) score += 40;
      }
    }
    for (let c = 0; c < size; c++) {
      for (let r = 0; r <= size - 11; r++) {
        let m1 = true, m2 = true;
        for (let k = 0; k < 11; k++) {
          const bit = mat[r + k][c] ? 1 : 0;
          if (bit !== pat1[k]) m1 = false;
          if (bit !== pat2[k]) m2 = false;
        }
        if (m1 || m2) score += 40;
      }
    }
    // Rule 4: dark ratio balance
    let dark = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) if (mat[r][c]) dark++;
    }
    const pct = (dark * 100) / (size * size);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  }

  function genererMatriceQr(text, eccLevel = "M") {
    let ecc = eccLevel === "L" ? "L" : "M";
    let bytes = utf8Bytes(text);
    let ver = chooseVersion(bytes.length, ecc);
    if (ver === -1 && ecc !== "L") {
      ecc = "L";
      ver = chooseVersion(bytes.length, ecc);
    }
    if (ver === -1) {
      // Troncature UTF-8 propre si texte extrêmement long
      bytes = bytes.slice(0, getDataCapacityBytes(20, "L") - 4);
      while (bytes.length > 0 && (bytes[bytes.length - 1] & 0xc0) === 0x80) bytes.pop();
      ver = chooseVersion(bytes.length, "L");
      ecc = "L";
    }

    const dataCw = encodeDataCodewords(bytes, ver, ecc);
    const fullCw = interleaveBlocks(dataCw, ver, ecc);
    const { mat: baseMat, isFunc, size } = buildBaseMatrix(ver);
    placeDataBits(baseMat, isFunc, size, fullCw);

    let bestMask = 0;
    let bestScore = Infinity;
    let bestMat = null;

    for (let mask = 0; mask < 8; mask++) {
      const m = baseMat.map(row => row.slice());
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!isFunc[r][c] && maskFn(mask, r, c)) {
            m[r][c] = !m[r][c];
          }
        }
      }
      applyFormatInfo(m, size, ecc, mask);
      const sc = scorePenalty(m, size);
      if (sc < bestScore) {
        bestScore = sc;
        bestMask = mask;
        bestMat = m;
      }
    }

    return { modules: bestMat, size, version: ver, ecc, mask: bestMask };
  }

  function genererQrCodeDataUrl(text, opts = {}) {
    const scale = Math.max(2, Number(opts.scale) || 4);
    const margin = Math.max(2, opts.margin !== undefined ? Number(opts.margin) : 3);
    const ecc = opts.ecc || "M";
    const fg = opts.fg || "#000000";
    const bg = opts.bg || "#FFFFFF";
    const qr = genererMatriceQr(text, ecc);
    const pxSize = (qr.size + margin * 2) * scale;

    if (typeof document === "undefined") {
      return { dataUrl: "", qr };
    }
    const canvas = document.createElement("canvas");
    canvas.width = pxSize;
    canvas.height = pxSize;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, pxSize, pxSize);
    ctx.fillStyle = fg;
    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (qr.modules[r][c]) {
          ctx.fillRect((c + margin) * scale, (r + margin) * scale, scale, scale);
        }
      }
    }
    return canvas.toDataURL("image/png");
  }

  function dessinerQrSurPdf(doc, text, x, y, sizeMm, opts = {}) {
    const ecc = opts.ecc || "M";
    const qr = genererMatriceQr(text, ecc);
    const quiet = opts.margin !== undefined ? Number(opts.margin) : 2;
    const total = qr.size + quiet * 2;
    const mod = sizeMm / total;
    doc.setFillColor(255, 255, 255);
    doc.rect(x, y, sizeMm, sizeMm, "F");
    doc.setFillColor(0, 0, 0);
    for (let r = 0; r < qr.size; r++) {
      let runStart = -1;
      for (let c = 0; c <= qr.size; c++) {
        const dark = c < qr.size && qr.modules[r][c];
        if (dark && runStart === -1) {
          runStart = c;
        } else if (!dark && runStart !== -1) {
          doc.rect(
            x + (runStart + quiet) * mod,
            y + (r + quiet) * mod,
            (c - runStart) * mod + 0.005,
            mod + 0.005,
            "F"
          );
          runStart = -1;
        }
      }
    }
    return qr;
  }

  function calculerCodeVerificationBulletin(seedStr) {
    // Empreinte FNV-1a 32 bits déterministe en hexadécimal majuscule
    const s = String(seedStr || "");
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < s.length; i++) {
      const ch = s.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= (ch + i);
      h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    }
    const p1 = h1.toString(16).toUpperCase().padStart(8, "0").slice(0, 4);
    const p2 = h2.toString(16).toUpperCase().padStart(8, "0").slice(0, 4);
    return `SAH-${p1}-${p2}`;
  }

  function abbrMatiereQr(nom) {
    const u = String(nom || "")
      .toUpperCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^A-Z0-9]+/g, " ")
      .trim();
    const map = {
      "FRANCAIS": "FR",
      "ANGLAIS": "ANG",
      "HISTO GEO": "HG",
      "HISTOIRE GEOGRAPHIE": "HG",
      "SCIENCES HUMAINES": "SH",
      "EDUCATION SOCIALE": "ES",
      "ECM": "ECM",
      "MATHEMATIQUES": "MATH",
      "MATHS": "MATH",
      "PCT": "PCT",
      "SVT": "SVT",
      "EPS": "EPS",
      "ART MENAGER": "AM",
      "MUSIQUE": "MUS",
      "EWE": "EWE",
      "EDUCATION ARTISTIQUE": "ART"
    };
    if (map[u]) return map[u];
    return u.replace(/\s+/g, "").slice(0, 5) || "MAT";
  }

  function construirePayloadQrBulletin({ classe, ecole, periode, eleve, res, nbTotal, effectif, nomDirecteur, nomTitulaire, moyTrim, rangTxt, decisionTxt, totalCoef, totalPts }) {
    const nomEc = (typeof extraireNomEcole === "function" ? extraireNomEcole(ecole, ecole?.nom || "Établissement") : (ecole?.nom || "Établissement")).trim();
    const annee = String(classe?.annee_scolaire || "").trim();
    const clsNom = String(classe?.nom || "").trim();
    const nomEl = (typeof formaterNomPrenomBulletin === "function"
      ? formaterNomPrenomBulletin({ nom: eleve?.nom || res?.nom || "Élève", prenom: eleve?.prenom || res?.prenom || "" })
      : String(eleve?.nom || res?.nom || "Élève")).trim();
    const sexe = String(eleve?.sexe || res?.sexe || "").trim();
    const moyVal = (moyTrim !== undefined && moyTrim !== null && !isNaN(Number(moyTrim)))
      ? Number(moyTrim)
      : Number(res?.moyenneGenerale || 0);
    const moyStr = moyVal.toFixed(2).replace(".", ",");
    const eff = effectif || nbTotal || 1;
    const rangStr = String(rangTxt || (res?.rang ? `${res.rang}e` : "-")).trim();
    const mentionStr = String(res?.mention || "").trim();
    const decStr = String(decisionTxt || (res?.admis !== undefined ? (res.admis ? "Admis(e)" : "Ajourné(e)") : "")).trim();
    const dateEd = new Date().toLocaleDateString("fr-FR");

    const code = calculerCodeVerificationBulletin(
      `${ecole?.id || nomEc}|${classe?.id || clsNom}|${periode}|${eleve?.id || nomEl}|${moyVal.toFixed(2)}|${rangStr}`
    );

    const lignes = [
      `BULLETIN OFFICIEL [${code}]`,
      `Ecole: ${nomEc}`,
      annee ? `Annee: ${annee}` : "",
      `Periode: ${String(periode || "").trim()}`,
      `Classe: ${clsNom} (Eff: ${eff})`,
      `Eleve: ${nomEl}${sexe ? " (" + sexe + ")" : ""}`,
      `Moyenne: ${moyStr}/20 | Rang: ${rangStr}/${eff}`,
    ];

    if (totalCoef !== undefined && Number(totalCoef) > 0 && totalPts !== undefined && !isNaN(Number(totalPts))) {
      lignes.push(`Total: ${Number(totalPts).toFixed(2).replace(".", ",")} (Coef ${totalCoef})`);
    } else if (res?.total !== undefined && res?.total !== null && res?.totalMax) {
      lignes.push(`Total: ${res.total}/${res.totalMax}`);
    }
    if (mentionStr) lignes.push(`Mention: ${mentionStr}`);
    if (decStr) lignes.push(`Decision: ${decStr}`);

    // Détail compact des matières pour tenir dans un QR lisible et rapide à scanner (~20mm)
    const detEntries = [];
    if (res?.matieresDetails && typeof res.matieresDetails === "object") {
      Object.values(res.matieresDetails).forEach(d => {
        if (!d || d.moySur20 === undefined || d.moySur20 === null || isNaN(Number(d.moySur20))) return;
        detEntries.push(`${abbrMatiereQr(d.matiere)}:${Number(d.moySur20).toFixed(1).replace(/\.0$/, "")}`);
      });
    } else if (res?.notes && typeof res.notes === "object") {
      Object.keys(res.notes).forEach(k => {
        const v = res.notes[k];
        if (v === undefined || v === null || v === "" || isNaN(Number(v))) return;
        if (/_INTERROGATION$|_DEVOIR$|_COMPOSITION$/i.test(k)) return;
        detEntries.push(`${abbrMatiereQr(k)}:${Number(v).toFixed(1).replace(/\.0$/, "")}`);
      });
    }
    if (detEntries.length > 0) {
      const notesTxt = detEntries.join(" ").slice(0, 150);
      lignes.push(`Notes: ${notesTxt}`);
    }

    if (nomTitulaire && nomTitulaire !== "Enseignant non assigné") {
      lignes.push(`Titulaire: ${String(nomTitulaire).slice(0, 50)}`);
    }
    if (nomDirecteur && nomDirecteur !== "La Direction") {
      lignes.push(`Directeur: ${String(nomDirecteur).slice(0, 50)}`);
    }
    lignes.push(`Edite le: ${dateEd}`);

    return { code, texte: lignes.filter(Boolean).join("\n") };
  }

  const api = {
    genererMatriceQr,
    genererQrCodeDataUrl,
    dessinerQrSurPdf,
    calculerCodeVerificationBulletin,
    construirePayloadQrBulletin
  };

  if (typeof window !== "undefined") {
    Object.assign(window, api);
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
