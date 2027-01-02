/* A.P. Enterprises — Local Zero-Network ISO/IEC 18004 QR Code SVG Generator (Byte Mode, ECC M, V1–V10)
 * TOTP secrets NEVER leave the user's browser or touch any external QR API! */
window.APQr = (() => {
  // GF(256) tables with primitive polynomial 0x11d
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  }
  const gfMul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

  function rsGeneratorPoly(deg) {
    let g = [1];
    for (let i = 0; i < deg; i++) {
      const next = new Array(g.length + 1).fill(0);
      const factor = EXP[i];
      for (let j = 0; j < g.length; j++) {
        next[j] ^= g[j];
        next[j + 1] ^= gfMul(g[j], factor);
      }
      g = next;
    }
    return g;
  }

  function rsCompute(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const res = new Uint8Array(ecLen);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ res[0];
      res.copyWithin(0, 1);
      res[ecLen - 1] = 0;
      if (factor !== 0) {
        for (let j = 0; j < ecLen; j++) res[j] ^= gfMul(gen[j + 1], factor);
      }
    }
    return res;
  }

  // ECC-M specs for versions 1..10: [totalDataCodewords, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data, alignCenters]
  const SPECS = {
    1:  [16,  10, 1, 16, 0, 0,  []],
    2:  [28,  16, 1, 28, 0, 0,  [6, 18]],
    3:  [44,  26, 1, 44, 0, 0,  [6, 22]],
    4:  [64,  18, 2, 32, 0, 0,  [6, 26]],
    5:  [86,  24, 2, 43, 0, 0,  [6, 30]],
    6:  [108, 16, 4, 27, 0, 0,  [6, 34]],
    7:  [124, 18, 4, 31, 0, 0,  [6, 22, 38]],
    8:  [154, 22, 2, 38, 2, 39, [6, 24, 42]],
    9:  [182, 22, 3, 36, 2, 37, [6, 26, 46]],
    10: [216, 26, 4, 43, 1, 44, [6, 28, 50]]
  };

  function encodeDataBytes(text) {
    const raw = new TextEncoder().encode(String(text || ''));
    let ver = 0;
    for (let v = 1; v <= 10; v++) {
      const capBits = SPECS[v][0] * 8;
      const lenBits = v >= 10 ? 16 : 8;
      if (4 + lenBits + raw.length * 8 <= capBits) { ver = v; break; }
    }
    if (!ver) throw new Error('QR payload too long');
    const [totalData, ecPerBlk, g1B, g1D, g2B, g2D] = SPECS[ver];
    const lenBits = ver >= 10 ? 16 : 8;
    const bits = [];
    const pushBits = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };

    pushBits(0b0100, 4); // Byte mode
    pushBits(raw.length, lenBits);
    for (const b of raw) pushBits(b, 8);
    const maxBits = totalData * 8;
    pushBits(0, Math.min(4, maxBits - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);

    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      data.push(byte);
    }
    let pad = 0xec;
    while (data.length < totalData) { data.push(pad); pad = pad === 0xec ? 0x11 : 0xec; }

    // Split into blocks & compute RS ECC
    const blocks = [];
    const eccs = [];
    let pos = 0;
    for (let i = 0; i < g1B; i++) { const b = data.slice(pos, pos + g1D); pos += g1D; blocks.push(b); eccs.push(rsCompute(b, ecPerBlk)); }
    for (let i = 0; i < g2B; i++) { const b = data.slice(pos, pos + g2D); pos += g2D; blocks.push(b); eccs.push(rsCompute(b, ecPerBlk)); }

    const interleaved = [];
    const maxDataLen = Math.max(g1D, g2D);
    for (let i = 0; i < maxDataLen; i++) for (const b of blocks) if (i < b.length) interleaved.push(b[i]);
    for (let i = 0; i < ecPerBlk; i++) for (const e of eccs) interleaved.push(e[i]);
    return { ver, codewords: interleaved };
  }

  function bchFormat(eccBits, mask) {
    const data = (eccBits << 3) | mask;
    let d = data << 10;
    const g = 0x537;
    for (let i = 4; i >= 0; i--) if ((d >>> (i + 10)) & 1) d ^= g << i;
    return ((data << 10) | d) ^ 0x5412;
  }

  function bchVersion(ver) {
    let d = ver << 12;
    const g = 0x1f25;
    for (let i = 5; i >= 0; i--) if ((d >>> (i + 12)) & 1) d ^= g << i;
    return (ver << 12) | d;
  }

  function makeMatrix(text) {
    const { ver, codewords } = encodeDataBytes(text);
    const size = ver * 4 + 17;
    const grid = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
    const func = Array.from({ length: size }, () => new Uint8Array(size));

    const setF = (r, c, v) => {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      grid[r][c] = v ? 1 : 0;
      func[r][c] = 1;
    };

    const drawFinder = (r0, c0) => {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
          const border = r === 0 || r === 6 || c === 0 || c === 6;
          const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          setF(r0 + r, c0 + c, inOuter && (border || inner));
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Alignment patterns
    const centers = SPECS[ver][6];
    for (const r of centers) {
      for (const c of centers) {
        if ((r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6)) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const on = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            setF(r + dr, c + dc, on);
          }
        }
      }
    }

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      setF(6, i, i % 2 === 0);
      setF(i, 6, i % 2 === 0);
    }

    // Dark module & reserve format info areas
    setF(size - 8, 8, true);
    for (let i = 0; i <= 8; i++) {
      if (!func[8][i]) setF(8, i, false);
      if (!func[i][8]) setF(i, 8, false);
    }
    for (let i = 0; i < 8; i++) {
      if (!func[8][size - 1 - i]) setF(8, size - 1 - i, false);
      if (!func[size - 1 - i][8]) setF(size - 1 - i, 8, false);
    }

    // Version info (V7+)
    if (ver >= 7) {
      const vbits = bchVersion(ver);
      for (let i = 0; i < 18; i++) {
        const bit = (vbits >>> i) & 1;
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        setF(a, b, bit);
        setF(b, a, bit);
      }
    }

    // Place data bits (zigzag)
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    const nextBit = () => {
      if (bitIdx >= totalBits) return 0;
      const b = (codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
      bitIdx++;
      return b;
    };
    let upward = true;
    for (let col = size - 1; col >= 1; col -= 2) {
      if (col === 6) col = 5;
      for (let step = 0; step < size; step++) {
        const r = upward ? size - 1 - step : step;
        for (let dc = 0; dc < 2; dc++) {
          const c = col - dc;
          if (!func[r][c]) grid[r][c] = nextBit();
        }
      }
      upward = !upward;
    }

    // Evaluate all 8 masks & pick lowest penalty
    const maskFn = [
      (r, c) => (r + c) % 2 === 0,
      (r) => r % 2 === 0,
      (r, c) => c % 3 === 0,
      (r, c) => (r + c) % 3 === 0,
      (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
      (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
      (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
      (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
    ];

    function applyFormat(g, mask) {
      const f = bchFormat(0b00, mask); // ECC Level M = 00
      for (let i = 0; i <= 5; i++) g[8][i] = (f >>> (14 - i)) & 1;
      g[8][7] = (f >>> 8) & 1;
      g[8][8] = (f >>> 7) & 1;
      g[7][8] = (f >>> 6) & 1;
      for (let i = 0; i <= 5; i++) g[5 - i][8] = (f >>> (5 - i)) & 1;

      for (let i = 0; i < 8; i++) g[8][size - 1 - i] = (f >>> i) & 1;
      for (let i = 0; i < 7; i++) g[size - 1 - i][8] = (f >>> (14 - i)) & 1;
    }

    function penalty(g) {
      let p = 0;
      for (let r = 0; r < size; r++) {
        let run = 1;
        for (let c = 1; c < size; c++) {
          if (g[r][c] === g[r][c - 1]) { run++; if (run === 5) p += 3; else if (run > 5) p += 1; }
          else run = 1;
        }
      }
      for (let c = 0; c < size; c++) {
        let run = 1;
        for (let r = 1; r < size; r++) {
          if (g[r][c] === g[r - 1][c]) { run++; if (run === 5) p += 3; else if (run > 5) p += 1; }
          else run = 1;
        }
      }
      for (let r = 0; r < size - 1; r++) {
        for (let c = 0; c < size - 1; c++) {
          const v = g[r][c];
          if (v === g[r][c + 1] && v === g[r + 1][c] && v === g[r + 1][c + 1]) p += 3;
        }
      }
      return p;
    }

    let bestMask = 0;
    let bestScore = Infinity;
    let bestGrid = null;
    for (let m = 0; m < 8; m++) {
      const cand = grid.map((row) => Int8Array.from(row));
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!func[r][c] && maskFn[m](r, c)) cand[r][c] ^= 1;
        }
      }
      applyFormat(cand, m);
      const sc = penalty(cand);
      if (sc < bestScore) { bestScore = sc; bestMask = m; bestGrid = cand; }
    }
    return { size, grid: bestGrid, version: ver, mask: bestMask };
  }

  function toSvg(text, pxSize = 210) {
    const { size, grid } = makeMatrix(text);
    const margin = 4;
    const total = size + margin * 2;
    let paths = '';
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (grid[r][c]) paths += `M${c + margin},${r + margin}h1v1h-1z`;
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${pxSize}" height="${pxSize}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" role="img" aria-label="Authenticator QR Code"><rect width="${total}" height="${total}" fill="#ffffff"/><path d="${paths}" fill="#090d16"/></svg>`;
  }

  return { makeMatrix, toSvg };
})();
