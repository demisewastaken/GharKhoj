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
