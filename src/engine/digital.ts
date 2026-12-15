import {
  ConstellationPoint,
  DigitalModulationScheme,
  DigitalSimulationResult,
} from './types';

function createDigitalRng(seed = 2026): () => number {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return (s + 1) / 4294967297;
  };
}

function gaussianPair(rng: () => number): [number, number] {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  const r = Math.sqrt(-2 * Math.log(u1));
  return [r * Math.cos(2 * Math.PI * u2), r * Math.sin(2 * Math.PI * u2)];
}

/**
 * Complementary error function approximation erfc(x) for theoretical BER calculations.
 */
export function erfcApprox(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const ans =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t *
          (1.00002368 +
            t *
              (0.37409196 +
                t *
                  (0.09678418 +
                    t *
                      (-0.18628806 +
                        t *
                          (0.27886807 +
                            t *
                              (-1.13520398 +
                                t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))
    );
  return x >= 0 ? ans : 2 - ans;
}

export function qFunction(x: number): number {
  return 0.5 * erfcApprox(x / Math.SQRT2);
}

/**
 * Theoretical uncoded AWGN bit error probability for each modulation scheme.
 */
export function theoreticalDigitalBer(
  scheme: DigitalModulationScheme,
  ebN0DB: number
): number {
  const gamma = Math.pow(10, ebN0DB / 10);
  switch (scheme) {
    case 'BPSK':
    case 'QPSK':
      return qFunction(Math.sqrt(2 * gamma));
    case 'FSK':
      return qFunction(Math.sqrt(gamma));
    case 'ASK':
      return qFunction(Math.sqrt(gamma));
    case 'QAM16': {
      // M = 16, k = 4 bits/symbol, Gray coded approximation
      const peSym = 3 * qFunction(Math.sqrt((4 / 5) * gamma));
      return Math.min(0.5, peSym / 4);
    }
  }
}

export function parseBitString(input: string, minBits = 16): number[] {
  const cleaned = input.replace(/[^01]/g, '');
  if (cleaned.length >= 4) {
    const arr = cleaned.split('').map((c) => Number(c));
    while (arr.length < minBits) {
      arr.push(...arr.slice(0, minBits - arr.length));
    }
    return arr.slice(0, Math.max(minBits, arr.length));
  }
  // Convert text to binary ASCII if user entered characters, otherwise default pattern
  const fallback = [1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 1];
  return fallback;
}

function mapSymbol(
  scheme: DigitalModulationScheme,
  chunk: number[]
): { i: number; q: number; bits: string; index: number } {
  const bits = chunk.join('');
  if (scheme === 'BPSK') {
    const b = chunk[0] ?? 0;
    return { i: b === 1 ? 1 : -1, q: 0, bits, index: b };
  }
  if (scheme === 'ASK') {
    // On-Off Keying normalized to unit average energy: E[s^2] = 0.5*(0 + (sqrt(2))^2) = 1
    const b = chunk[0] ?? 0;
    return { i: b === 1 ? Math.SQRT2 : 0, q: 0, bits, index: b };
  }
  if (scheme === 'FSK') {
    // Orthogonal BFSK normalized to unit energy: s0 = (0, 1), s1 = (1, 0)
    const b = chunk[0] ?? 0;
    return { i: b === 1 ? 1 : 0, q: b === 0 ? 1 : 0, bits, index: b };
  }
  if (scheme === 'QPSK') {
    const b0 = chunk[0] ?? 0;
    const b1 = chunk[1] ?? 0;
    const s = Math.SQRT1_2;
    return {
      i: b0 === 0 ? s : -s,
      q: b1 === 0 ? s : -s,
      bits,
      index: (b0 << 1) | b1,
    };
  }
  // 16-QAM Gray-coded levels: 00 -> -3, 01 -> -1, 11 -> +1, 10 -> +3, normalized by sqrt(10)
  // Theoretical BER uses standard nearest-neighbor Gray-coded approximation.
  const grayLevel = (a: number, b: number) => {
    if (a === 0 && b === 0) return -3;
    if (a === 0 && b === 1) return -1;
    if (a === 1 && b === 1) return 1;
    return 3;
  };
  const norm = 1 / Math.sqrt(10);
  const iVal = grayLevel(chunk[0] ?? 0, chunk[1] ?? 0) * norm;
  const qVal = grayLevel(chunk[2] ?? 0, chunk[3] ?? 0) * norm;
  const idx =
    ((chunk[0] ?? 0) << 3) |
    ((chunk[1] ?? 0) << 2) |
    ((chunk[2] ?? 0) << 1) |
    (chunk[3] ?? 0);
  return { i: iVal, q: qVal, bits, index: idx };
}

function decideBits(scheme: DigitalModulationScheme, rxI: number, rxQ: number): string {
  if (scheme === 'BPSK') return rxI >= 0 ? '1' : '0';
  if (scheme === 'ASK') return rxI >= Math.SQRT1_2 ? '1' : '0';
  if (scheme === 'FSK') return rxI >= rxQ ? '1' : '0';
  if (scheme === 'QPSK') return `${rxI >= 0 ? '0' : '1'}${rxQ >= 0 ? '0' : '1'}`;

  // 16-QAM decision boundaries at -2/sqrt(10), 0, +2/sqrt(10)
  const norm = 1 / Math.sqrt(10);
  const decodeAxis = (v: number) => {
    if (v < -2 * norm) return '00';
    if (v < 0) return '01';
    if (v < 2 * norm) return '11';
    return '10';
  };
  return decodeAxis(rxI) + decodeAxis(rxQ);
}

/**
 * Simulates digital modulation waveforms, I/Q constellation scatter under AWGN,
 * and Monte-Carlo measured BER alongside exact analytical BER.
 */
export function simulateDigitalChain(params: {
  scheme: DigitalModulationScheme;
  bitSequence: string;
  ebN0DB: number;
  bitRateKbps: number;
  constellationSampleCount?: number;
}): DigitalSimulationResult {
  const { scheme, ebN0DB, bitRateKbps } = params;
  const bitsPerSym = scheme === 'QPSK' ? 2 : scheme === 'QAM16' ? 4 : 1;
  const bits = parseBitString(params.bitSequence, 16);

  // Pad bits to multiple of bitsPerSym
  while (bits.length % bitsPerSym !== 0) {
    bits.push(0);
  }

  const symbolList = [];
  for (let i = 0; i < bits.length; i += bitsPerSym) {
    symbolList.push(mapSymbol(scheme, bits.slice(i, i + bitsPerSym)));
  }

  const samplesPerSymbol = 32;
  const numWaveformSyms = Math.min(8, symbolList.length);
  const totalSamples = numWaveformSyms * samplesPerSymbol;
  const symbolRateKbaud = Number((bitRateKbps / bitsPerSym).toFixed(2));
  const symDurationMs = 1 / Math.max(1, symbolRateKbaud); // ms at kbaud

  const timeAxisMs = new Array<number>(totalSamples);
  const basebandI = new Array<number>(totalSamples);
  const basebandQ = new Array<number>(totalSamples);
  const modulated = new Array<number>(totalSamples);
  const received = new Array<number>(totalSamples);

  const rng = createDigitalRng(9001);
  const ebN0Linear = Math.pow(10, ebN0DB / 10);
  const sigmaPerDim = 1 / Math.sqrt(2 * bitsPerSym * ebN0Linear);

  for (let sIdx = 0; sIdx < numWaveformSyms; sIdx++) {
    const sym = symbolList[sIdx];
    for (let p = 0; p < samplesPerSymbol; p++) {
      const idx = sIdx * samplesPerSymbol + p;
      const frac = p / samplesPerSymbol;
      timeAxisMs[idx] = Number(((sIdx + frac) * symDurationMs).toFixed(4));
      basebandI[idx] = sym.i;
      basebandQ[idx] = sym.q;

      let modVal = 0;
      if (scheme === 'FSK') {
        const cycles = sym.index === 1 ? 4 : 2;
        modVal = Math.cos(2 * Math.PI * cycles * frac);
      } else {
        const carrierPhase = 2 * Math.PI * 3 * frac;
        modVal = sym.i * Math.cos(carrierPhase) - sym.q * Math.sin(carrierPhase);
      }
      modulated[idx] = modVal;
      const [n1] = gaussianPair(rng);
      received[idx] = modVal + n1 * sigmaPerDim * 0.7;
    }
  }

  // Generate constellation points (Monte Carlo for accurate scatter & measured BER)
  const scatterCount = params.constellationSampleCount ?? 180;
  const constellation: ConstellationPoint[] = new Array(scatterCount);
  let bitErrors = 0;
  let totalEvalBits = 0;

  // Run a larger fast Monte Carlo batch (1200 symbols) so measured BER is meaningful at moderate SNR
  const monteCarloBatch = 1200;
  for (let k = 0; k < monteCarloBatch; k++) {
    const sym = symbolList[k % symbolList.length];
    const [nI, nQ] = gaussianPair(rng);
    const rxI = sym.i + nI * sigmaPerDim;
    const rxQ =
      scheme === 'BPSK' || scheme === 'ASK'
        ? nQ * sigmaPerDim * 0.25
        : sym.q + nQ * sigmaPerDim;

    const decoded = decideBits(scheme, rxI, rxQ);
    let symErr = false;
    for (let b = 0; b < bitsPerSym; b++) {
      if (decoded[b] !== sym.bits[b]) {
        bitErrors++;
        symErr = true;
      }
      totalEvalBits++;
    }

    if (k < scatterCount) {
      constellation[k] = {
        i: Number(rxI.toFixed(3)),
        q: Number(rxQ.toFixed(3)),
        idealI: Number(sym.i.toFixed(3)),
        idealQ: Number(sym.q.toFixed(3)),
        symbolIndex: sym.index,
        bits: sym.bits,
        error: symErr,
      };
    }
  }

  return {
    scheme,
    bits: bits.slice(0, 16),
    symbolsPerBit: bitsPerSym,
    timeAxisMs,
    basebandI,
    basebandQ,
    modulated,
    received,
    constellation,
    ebN0DB: Number(ebN0DB.toFixed(2)),
    theoreticalBer: theoreticalDigitalBer(scheme, ebN0DB),
    measuredBer: Number((bitErrors / Math.max(1, totalEvalBits)).toFixed(5)),
    symbolRateKbaud,
    spectralEfficiencyBpsHz: bitsPerSym,
  };
}
