export type Account = 'BANK' | 'PAYPAL';
export const ACCOUNT_LABELS: Record<Account, string> = { BANK: 'Bankkonto', PAYPAL: 'PayPal' };

export const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });

/** "30", "12,50" or "12.5" → number above 0 and at most {@code max}; null for anything else. */
export function parseAmount(text: string, max = Infinity): number | null {
  const normalized = text.trim().replace(/\s|€/g, '').replace(',', '.');
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(normalized)) return null;
  const value = Number(normalized);
  return value > 0 && value <= max ? value : null;
}
