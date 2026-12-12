// Компактный локальный генератор QR-кодов (Byte mode, ECC-L, Version 1..6) без внешних запросов
(() => {
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  let v = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = v;
    LOG[v] = i;
    v <<= 1;
    if (v & 0x100) v ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];

  function gfMul(a, b) {
    return a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]];
  }

  function rsGenPoly(ecLen) {
    let poly = [1];
    for (let i = 0; i < ecLen; i++) {
      const next = new Array(poly.length + 1).fill(0);
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], EXP[i]);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecLen) {
    const gen = rsGenPoly(ecLen);
    const res = data.concat(new Array(ecLen).fill(0));
    for (let i = 0; i < data.length; i++) {
      const coef = res[i];
      if (coef !== 0) {
        for (let j = 0; j < gen.length; j++) {
          res[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return res.slice(data.length);
  }

  // Версии 1..5 (ECC-L, строго 1 RS-блок во всех 5 версиях, до 106 байт)
  const VERSIONS = {
    1: { size: 21, dataBytes: 19, ecBytes: 7, align: [] },
    2: { size: 25, dataBytes: 34, ecBytes: 10, align: [6, 18] },
    3: { size: 29, dataBytes: 55, ecBytes: 15, align: [6, 22] },
    4: { size: 33, dataBytes: 80, ecBytes: 20, align: [6, 26] },
    5: { size: 37, dataBytes: 108, ecBytes: 26, align: [6, 30] }
  };

  function encodeQrMatrix(text) {
    const bytes = Array.from(new TextEncoder().encode(String(text || '')));
    let verNum = 1;
    while (verNum <= 5 && bytes.length + 2 > VERSIONS[verNum].dataBytes) verNum++;
    if (verNum > 5) return null;

    const spec = VERSIONS[verNum];
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };

    // Byte mode = 0100, count = 8 bit (для версий 1..9)
    pushBits(0b0100, 4);
    pushBits(bytes.length, 8);
    for (const b of bytes) pushBits(b, 8);
    const maxBits = spec.dataBytes * 8;
    pushBits(0, Math.min(4, maxBits - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byteVal = 0;
      for (let j = 0; j < 8; j++) byteVal = (byteVal << 1) | bits[i + j];
      data.push(byteVal);
    }
    const pads = [0xec, 0x11];
    let pIdx = 0;
    while (data.length < spec.dataBytes) {
      data.push(pads[pIdx % 2]);
      pIdx++;
    }

    const codewords = data.concat(rsEncode(data, spec.ecBytes));
    const n = spec.size;
    const grid = Array.from({ length: n }, () => new Array(n).fill(-1));
    const fixed = Array.from({ length: n }, () => new Array(n).fill(false));

    const setMod = (r, c, val, isFixed = true) => {
      if (r >= 0 && r < n && c >= 0 && c < n) {
        grid[r][c] = val ? 1 : 0;
        if (isFixed) fixed[r][c] = true;
      }
    };

    const drawFinder = (tr, tc) => {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          if (tr + r < 0 || tr + r >= n || tc + c < 0 || tc + c >= n) continue;
          const on =
            r >= 0 && r <= 6 && c >= 0 && c <= 6 &&
            (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
          setMod(tr + r, tc + c, on, true);
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, n - 7);
    drawFinder(n - 7, 0);

    // Alignment patterns
    if (spec.align.length >= 2) {
      const cPos = spec.align[spec.align.length - 1];
      const drawAlign = (cr, cc) => {
        for (let r = -2; r <= 2; r++) {
          for (let c = -2; c <= 2; c++) {
            const on = Math.max(Math.abs(r), Math.abs(c)) !== 1;
            setMod(cr + r, cc + c, on, true);
          }
        }
      };
      drawAlign(cPos, cPos);
    }

    // Timing patterns
    for (let i = 8; i < n - 8; i++) {
      const val = i % 2 === 0;
      if (!fixed[6][i]) setMod(6, i, val, true);
      if (!fixed[i][6]) setMod(i, 6, val, true);
    }

    // Dark module & reserve format area
    setMod(n - 8, 8, 1, true);
    for (let i = 0; i < 9; i++) {
      if (!fixed[8][i]) fixed[8][i] = true;
      if (!fixed[i][8]) fixed[i][8] = true;
    }
    for (let i = n - 8; i < n; i++) {
      if (!fixed[8][i]) fixed[8][i] = true;
      if (!fixed[i][8]) fixed[i][8] = true;
    }

    // Размещаем биты данных змейкой (справа налево)
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    let dirUp = true;
    for (let col = n - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let step = 0; step < n; step++) {
        const r = dirUp ? n - 1 - step : step;
        for (let dx = 0; dx < 2; dx++) {
          const c = col - dx;
          if (fixed[r][c]) continue;
          let bit = 0;
          if (bitIdx < totalBits) {
            bit = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          // Маска 0: (r + c) % 2 === 0
          if ((r + c) % 2 === 0) bit ^= 1;
          grid[r][c] = bit;
        }
      }
      dirUp = !dirUp;
    }

    // Format info для ECC-L (01) + Mask 0 (000) -> предвычисленные 15 бит: 0x77c4 (111011111000100)
    const fmt = 0b111011111000100;
    for (let i = 0; i < 6; i++) setMod(8, i, (fmt >> (14 - i)) & 1, true);
    setMod(8, 7, (fmt >> 8) & 1, true);
    setMod(8, 8, (fmt >> 7) & 1, true);
    setMod(7, 8, (fmt >> 6) & 1, true);
    for (let i = 9; i <= 14; i++) setMod(14 - i, 8, (fmt >> (14 - i)) & 1, true);

    for (let i = 0; i < 7; i++) setMod(n - 1 - i, 8, (fmt >> (14 - i)) & 1, true);
    for (let i = 7; i <= 14; i++) setMod(8, n - 15 + i, (fmt >> (14 - i)) & 1, true);

    return grid;
  }

  window.renderQrSvg = function renderQrSvg(text, px = 180) {
    const matrix = encodeQrMatrix(text);
    if (!matrix) return '';
    const n = matrix.length;
    const pad = 2;
    const total = n + pad * 2;
    let paths = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (matrix[r][c] === 1) {
          paths += `<rect x="${c + pad}" y="${r + pad}" width="1" height="1"/>`;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" role="img" aria-label="QR-код для входа с телефона"><rect width="${total}" height="${total}" fill="#ffffff"/><g fill="#111111">${paths}</g></svg>`;
  };
})();
