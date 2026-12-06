export interface Country {
  code: string; // ISO 3166-1 alpha-2
  name: string;
  dial: string; // e.g. "+91"
  flag: string;
  minLength: number; // national number length (digits)
  maxLength: number;
}

// Markets most likely to use the app first. Extend as you expand.
export const COUNTRIES: Country[] = [
  { code: 'IN', name: 'India', dial: '+91', flag: '🇮🇳', minLength: 10, maxLength: 10 },
  { code: 'US', name: 'United States', dial: '+1', flag: '🇺🇸', minLength: 10, maxLength: 10 },
  { code: 'CA', name: 'Canada', dial: '+1', flag: '🇨🇦', minLength: 10, maxLength: 10 },
  { code: 'GB', name: 'United Kingdom', dial: '+44', flag: '🇬🇧', minLength: 10, maxLength: 10 },
  { code: 'AE', name: 'United Arab Emirates', dial: '+971', flag: '🇦🇪', minLength: 9, maxLength: 9 },
  { code: 'SA', name: 'Saudi Arabia', dial: '+966', flag: '🇸🇦', minLength: 9, maxLength: 9 },
  { code: 'QA', name: 'Qatar', dial: '+974', flag: '🇶🇦', minLength: 8, maxLength: 8 },
  { code: 'SG', name: 'Singapore', dial: '+65', flag: '🇸🇬', minLength: 8, maxLength: 8 },
  { code: 'MY', name: 'Malaysia', dial: '+60', flag: '🇲🇾', minLength: 9, maxLength: 10 },
  { code: 'AU', name: 'Australia', dial: '+61', flag: '🇦🇺', minLength: 9, maxLength: 9 },
  { code: 'NP', name: 'Nepal', dial: '+977', flag: '🇳🇵', minLength: 10, maxLength: 10 },
  { code: 'BD', name: 'Bangladesh', dial: '+880', flag: '🇧🇩', minLength: 10, maxLength: 10 },
  { code: 'LK', name: 'Sri Lanka', dial: '+94', flag: '🇱🇰', minLength: 9, maxLength: 9 },
];

export const DEFAULT_COUNTRY = COUNTRIES[0];

export function isValidNationalNumber(country: Country, digits: string): boolean {
  return digits.length >= country.minLength && digits.length <= country.maxLength;
}

/**
 * Turns whatever was typed or pasted ("+91 98765-43210", "098765 43210") into
 * the national digits only, capped at the country's length.
 */
export function normalizeNationalNumber(country: Country, input: string): string {
  let digits = input.replace(/\D/g, '');
  const dialDigits = country.dial.slice(1);
  if (digits.length > country.maxLength && digits.startsWith(dialDigits)) {
    digits = digits.slice(dialDigits.length);
  }
  if (digits.length > country.maxLength && digits.startsWith('0')) {
    digits = digits.replace(/^0+/, '');
  }
  return digits.slice(0, country.maxLength);
}

export function toE164(country: Country, digits: string): string {
  return `${country.dial}${digits}`;
}

/** "+919876543210" -> "+91 98765 43210" for display. */
export function formatPhoneForDisplay(e164: string): string {
  const country = [...COUNTRIES]
    .sort((a, b) => b.dial.length - a.dial.length)
    .find((c) => e164.startsWith(c.dial));
  if (!country) return e164;
  const national = e164.slice(country.dial.length);
  if (country.code === 'IN' && national.length === 10) {
    return `${country.dial} ${national.slice(0, 5)} ${national.slice(5)}`;
  }
  return `${country.dial} ${national}`;
}
