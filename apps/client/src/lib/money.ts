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

/**
 * Converts a user-entered NPR integer/decimal string into integer paisa
 * using pure string/integer math (never floating-point arithmetic).
 */
export function parseNprToPaisa(input: string): number | null {
  const trimmed = input.trim().replace(/,/g, '');
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(trimmed);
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
