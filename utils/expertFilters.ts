import { EXPERT_CATEGORIES, matchesKeywords } from './expertCategories';

/** The expert fields filtering and sorting rely on. */
export interface FilterableExpert {
  name: string;
  expertise: string;
  industry?: string;
  experience: number;
  rating: number;
  isOnline: boolean;
  chatRate: number;
  callRate: number;
  reviews: number;
}

export type SortKey = 'recommended' | 'rating' | 'priceLow' | 'priceHigh' | 'experience' | 'reviews';

export interface ExpertFilters {
  sort: SortKey;
  /** Label from EXPERT_CATEGORIES, or null for all. */
  category: string | null;
  onlineOnly: boolean;
  minRating: number; // 0 = any
  /** Index into PRICE_RANGES (chat ₹/min), or null for any. */
  priceRange: number | null;
  minExperience: number; // years, 0 = any
  callAvailable: boolean;
}

export const DEFAULT_FILTERS: ExpertFilters = {
  sort: 'recommended',
  category: null,
  onlineOnly: false,
  minRating: 0,
  priceRange: null,
  minExperience: 0,
  callAvailable: false,
};

export const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: 'recommended', label: 'Recommended' },
  { key: 'rating', label: 'Rating: high to low' },
  { key: 'priceLow', label: 'Price: low to high' },
  { key: 'priceHigh', label: 'Price: high to low' },
  { key: 'experience', label: 'Experience: most first' },
  { key: 'reviews', label: 'Most reviewed' },
];

export const RATING_OPTIONS = [
  { value: 0, label: 'Any' },
  { value: 4, label: '4.0+' },
  { value: 4.5, label: '4.5+' },
];

/** Chat price per minute, in ₹. */
export const PRICE_RANGES: { label: string; min: number; max: number }[] = [
  { label: 'Under ₹10', min: 0, max: 9.99 },
  { label: '₹10 – ₹25', min: 10, max: 25 },
  { label: '₹25 – ₹50', min: 25.01, max: 50 },
  { label: '₹50+', min: 50.01, max: Infinity },
];

export const EXPERIENCE_OPTIONS = [
  { value: 0, label: 'Any' },
  { value: 2, label: '2+ yrs' },
  { value: 5, label: '5+ yrs' },
  { value: 10, label: '10+ yrs' },
];

const textOf = (e: FilterableExpert) => [e.name, e.expertise, e.industry].join(' ').toLowerCase();

export function matchesCategory(e: FilterableExpert, category: string | null): boolean {
  if (!category) return true;
  const keywords = EXPERT_CATEGORIES.find((c) => c.label === category)?.keywords ?? [];
  return matchesKeywords(textOf(e), keywords);
}

export function applyExpertFilters<T extends FilterableExpert>(experts: T[], f: ExpertFilters, search = ''): T[] {
  const needle = search.trim().toLowerCase();
  const range = f.priceRange !== null ? PRICE_RANGES[f.priceRange] : null;

  const list = experts.filter(
    (e) =>
      (!needle || textOf(e).includes(needle)) &&
      matchesCategory(e, f.category) &&
      (!f.onlineOnly || e.isOnline) &&
      e.rating >= f.minRating &&
      (!range || (e.chatRate >= range.min && e.chatRate <= range.max)) &&
      e.experience >= f.minExperience &&
      (!f.callAvailable || e.callRate > 0)
  );

  const byNumber = (pick: (e: T) => number, dir: 1 | -1) => (a: T, b: T) => (pick(a) - pick(b)) * dir;
  switch (f.sort) {
    case 'rating':
      return list.sort(byNumber((e) => e.rating, -1));
    case 'priceLow':
      return list.sort(byNumber((e) => e.chatRate, 1));
    case 'priceHigh':
      return list.sort(byNumber((e) => e.chatRate, -1));
    case 'experience':
      return list.sort(byNumber((e) => e.experience, -1));
    case 'reviews':
      return list.sort(byNumber((e) => e.reviews, -1));
    default:
      // Recommended: online experts first, then by rating, then by reviews.
      return list.sort(
        (a, b) => Number(b.isOnline) - Number(a.isOnline) || b.rating - a.rating || b.reviews - a.reviews
      );
  }
}

/** How many filters differ from the defaults (shown as a badge on the filter button). Category has its own chips. */
export function activeFilterCount(f: ExpertFilters): number {
  return [
    f.sort !== DEFAULT_FILTERS.sort,
    f.onlineOnly,
    f.minRating > 0,
    f.priceRange !== null,
    f.minExperience > 0,
    f.callAvailable,
  ].filter(Boolean).length;
}
