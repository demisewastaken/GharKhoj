/**
 * Rule 1: All monetary values are stored and transmitted as integer paisa.
 * Formatting to Nepali Rupees (NPR) happens strictly at the UI layer.
 */
export function formatPaisaToNpr(paisa: number | bigint): string {
  const value = typeof paisa === 'bigint' ? paisa : BigInt(Math.trunc(paisa));
  const sign = value < 0n ? '-' : '';
  const abs = value < 0n ? -value : value;
  const rupees = abs / 100n;
  const remPaisa = abs % 100n;

  const rupeesFormatted = rupees.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  if (remPaisa === 0n) {
    return `${sign}Rs. ${rupeesFormatted}`;
  }
  const paisaPadded = remPaisa.toString().padStart(2, '0');
  return `${sign}Rs. ${rupeesFormatted}.${paisaPadded}`;
}

/**
 * Formats rent or sale prices appropriately for Nepal real estate:
 * - Rent: `Rs. 12,500/mo`
 * - Sale: `Rs. 2.85 Crore`, `Rs. 85 Lakh`, or formatted `Rs.`
 */
export function formatListingPrice(
  paisa: number | bigint,
  purpose: 'rent' | 'sale' = 'rent',
): string {
  if (purpose !== 'sale') {
    return `${formatPaisaToNpr(paisa)}/mo`;
  }

  const value = typeof paisa === 'bigint' ? paisa : BigInt(Math.trunc(paisa));
  const abs = value < 0n ? -value : value;
  const rupees = Number(abs / 100n);

  if (rupees >= 10_000_000) {
    const crore = (rupees / 10_000_000).toFixed(2).replace(/\.00$/, '');
    return `Rs. ${crore} Crore`;
  }
  if (rupees >= 100_000) {
    const lakh = (rupees / 100_000).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
    return `Rs. ${lakh} Lakh`;
  }
  return formatPaisaToNpr(paisa);
}

export const MAX_LISTING_PRICE_NPR = 500_000_000;
export const MAX_LISTING_PRICE_PAISA = MAX_LISTING_PRICE_NPR * 100;

/**
 * Converts a user-entered NPR integer/decimal string into integer paisa
 * using pure integer math, stripping commas, spaces, and optional `Rs.`/`NPR` prefixes.
 */
export function parseNprToPaisa(input: string): number | null {
  const cleaned = input
    .trim()
    .replace(/^(?:rs\.?|npr)\s*/i, '')
    .replace(/[\s,]+/g, '');
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) {
    return null;
  }
  const whole = Number.parseInt(match[1] ?? '0', 10);
  const fracRaw = match[2] ?? '';
  const fracPaisa = Number.parseInt(fracRaw.padEnd(2, '0'), 10);
  const total = whole * 100 + fracPaisa;
  if (!Number.isSafeInteger(total) || total < 0) {
    return null;
  }
  return total;
}

/**
 * Validates and parses a user-entered NPR price string for Rent or Sale listings.
 */
export function validateListingPriceInput(
  input: string,
  purpose: 'rent' | 'sale' = 'rent',
): { paisa: number | null; error: string | null } {
  const paisa = parseNprToPaisa(input);
  if (paisa === null || paisa <= 0) {
    return {
      paisa: null,
      error:
        purpose === 'sale'
          ? 'Enter a valid asking price in NPR (e.g. 28500000).'
          : 'Enter a valid monthly rent in NPR (e.g. 8500).',
    };
  }
  if (paisa > MAX_LISTING_PRICE_PAISA) {
    return {
      paisa: null,
      error: 'Price exceeds maximum limit of Rs. 50 Crore (500,000,000 NPR).',
    };
  }
  return { paisa, error: null };
}
