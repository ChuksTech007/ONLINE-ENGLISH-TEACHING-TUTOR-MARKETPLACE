export const SWYCHR_COUNTRIES = [
  { code: 'CM', name: 'Cameroon', currency: 'XAF' },
  { code: 'NG', name: 'Nigeria', currency: 'NGN' },
  { code: 'KE', name: 'Kenya', currency: 'KES' },
  { code: 'GH', name: 'Ghana', currency: 'GHS' },
  { code: 'CI', name: 'Côte d’Ivoire', currency: 'XOF' },
  { code: 'SN', name: 'Senegal', currency: 'XOF' },
  { code: 'UG', name: 'Uganda', currency: 'UGX' },
  { code: 'TZ', name: 'Tanzania', currency: 'TZS' },
  { code: 'RW', name: 'Rwanda', currency: 'RWF' },
  { code: 'ZA', name: 'South Africa', currency: 'ZAR' },
  { code: 'ZM', name: 'Zambia', currency: 'ZMW' },
  { code: 'BJ', name: 'Benin', currency: 'XOF' },
  { code: 'TG', name: 'Togo', currency: 'XOF' },
  { code: 'CD', name: 'DR Congo', currency: 'CDF' },
  { code: 'GA', name: 'Gabon', currency: 'XAF' },
] as const;

const USD_RATES: Record<string, number> = {
  USD: 1,
  XAF: 600,
  XOF: 600,
  NGN: 1550,
  KES: 129,
  GHS: 15.5,
  UGX: 3650,
  TZS: 2550,
  RWF: 1380,
  ZAR: 18.2,
  ZMW: 27.5,
  CDF: 2850,
};

const ZERO_DECIMAL = new Set(['XAF', 'XOF', 'NGN', 'UGX', 'TZS', 'RWF', 'CDF', 'KES']);

export function countryByCode(code: string) {
  return SWYCHR_COUNTRIES.find((row) => row.code === code.toUpperCase());
}

export function usdToLocal(amountUsd: number, currency: string) {
  if (currency === 'USD') return Number(amountUsd.toFixed(2));
  const rate = USD_RATES[currency] ?? 1;
  const value = amountUsd * rate;
  if (ZERO_DECIMAL.has(currency)) return Math.max(1, Math.round(value));
  return Number(Math.max(0.01, value).toFixed(2));
}

export function normalizeMobile(value: string) {
  return value.replace(/[^\d]/g, '');
}
