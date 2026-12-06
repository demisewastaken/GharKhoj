import sharp from 'sharp';

export interface PerceptualHashResult {
  bitString: string;
  popcount: number;
}

const SIZE = 32;
const LOW_FREQ = 8;

/**
 * Computes a 64-bit perceptual hash (pHash) by resizing to 32x32 grayscale,
 * extracting the 8x8 low-frequency 2D DCT block, and thresholding against
 * the median AC coefficient.
 */
export async function computeImagePHash(imageBuffer: Buffer): Promise<PerceptualHashResult> {
  const { data } = await sharp(imageBuffer)
    .grayscale()
    .resize(SIZE, SIZE, { fit: 'fill' })
    .raw()
    .toBuffer({ resolveWithObject: true });

  if (data.length < SIZE * SIZE) {
    throw new Error('Failed to decode image pixels for perceptual hashing');
  }

  // Precompute 1D DCT basis cosines for u in 0..7 and x in 0..31
  const cosTable: number[][] = Array.from({ length: LOW_FREQ }, (_, u) =>
    Array.from({ length: SIZE }, (__, x) =>
      Math.cos(((2 * x + 1) * u * Math.PI) / (2 * SIZE)),
    ),
  );

  // First pass: 1D DCT along rows for u = 0..7
  const rowDct = new Float64Array(SIZE * LOW_FREQ);
  for (let y = 0; y < SIZE; y++) {
    const rowOffset = y * SIZE;
    for (let u = 0; u < LOW_FREQ; u++) {
      const cosU = cosTable[u]!;
      let sum = 0;
      for (let x = 0; x < SIZE; x++) {
        sum += (data[rowOffset + x] ?? 0) * cosU[x]!;
      }
      rowDct[y * LOW_FREQ + u] = sum;
    }
  }

  // Second pass: 1D DCT along columns for v = 0..7
  const dct8x8: number[] = [];
  for (let v = 0; v < LOW_FREQ; v++) {
    const cosV = cosTable[v]!;
    for (let u = 0; u < LOW_FREQ; u++) {
      let sum = 0;
      for (let y = 0; y < SIZE; y++) {
        sum += rowDct[y * LOW_FREQ + u]! * cosV[y]!;
      }
      dct8x8.push(sum);
    }
  }

  // Median of the 63 AC coefficients (excluding index 0 DC term)
  const acSorted = dct8x8.slice(1).sort((a, b) => a - b);
  const median = acSorted[Math.floor(acSorted.length / 2)] ?? 0;

  let bitString = '';
  let popcount = 0;
  for (let i = 0; i < 64; i++) {
    const bit = (dct8x8[i] ?? 0) > median ? '1' : '0';
    if (bit === '1') {
      popcount += 1;
    }
    bitString += bit;
  }

  return { bitString, popcount };
}

export function hammingDistance(a: string, b: string): number {
  const len = Math.min(a.length, b.length);
  let diff = Math.abs(a.length - b.length);
  for (let i = 0; i < len; i++) {
    if (a[i] !== b[i]) {
      diff += 1;
    }
  }
  return diff;
}
