import { FAQ_TEXT } from './faq';
import { FoundListing } from './listing.search';

const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';

/** Reads "24,500", "২৪,৫০০", "24.5k" and "2 lakh" as numbers. */
export const readNumbers = (text: string): number[] => {
  const latin = text.replace(/[০-৯]/g, (digit) => String(BANGLA_DIGITS.indexOf(digit)));
  return [...latin.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(k\b|hazar\b|hajar\b|thousand\b|হাজার|lakh\b|lac\b|লাখ|লক্ষ)?/gi)].map(([, digits, unit]) => {
    const value = Number(digits.replace(/,/g, ''));
    if (!unit) return value;
    return Math.round(value * (/^(lakh|lac|লাখ|লক্ষ)$/i.test(unit) ? 100_000 : 1_000));
  });
};

/**
 * The last check against invented prices: every larger number in an answer must come
 * from a listing we sent, from the user, or from our FAQ.
 */
export const hasUnknownNumbers = (reply: string, listings: FoundListing[], userTexts: string[]): boolean => {
  const source = [...listings.map(({ title, description, price }) => `${title} ${description} ${price}`), ...userTexts, FAQ_TEXT].join(' \n ');
  const known = new Set(readNumbers(source));
  // The difference between two prices is a fair thing to say.
  const prices = [...listings.map(({ price }) => price), ...userTexts.flatMap(readNumbers)];
  prices.forEach((a) => prices.forEach((b) => known.add(Math.abs(a - b))));
  return readNumbers(reply).some((value) => value >= 100 && !known.has(value));
};
