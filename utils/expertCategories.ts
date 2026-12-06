/** Expert types shown as chips, with the words that identify each type in a profile. */
export const EXPERT_CATEGORIES: { label: string; keywords: string[] }[] = [
  { label: 'Astrology', keywords: ['astro', 'tarot', 'numerolog', 'vastu', 'horoscope', 'kundli', 'palm'] },
  { label: 'Career', keywords: ['career', 'job', 'resume', 'interview', 'hr', 'human resources'] },
  { label: 'Legal', keywords: ['legal', 'law', 'advocate', 'attorney'] },
  { label: 'Health', keywords: ['health', 'doctor', 'fitness', 'diet', 'nutrition', 'yoga', 'wellness'] },
  { label: 'Technology', keywords: ['tech', 'software', 'developer', 'coding', 'engineer', 'data', 'ai'] },
  { label: 'Finance', keywords: ['finance', 'tax', 'invest', 'account', 'ca', 'money', 'loan'] },
  { label: 'Relationships', keywords: ['relationship', 'love', 'marriage', 'dating', 'family', 'counsel'] },
];

/**
 * True if any keyword starts a word in the text ("astro" matches "Astrologer").
 * Very short keywords must be the whole word, so "ca" matches "CA, tax" but not "career".
 */
export function matchesKeywords(text: string, keywords: string[]): boolean {
  const lower = text.toLowerCase();
  return keywords.some((k) => {
    const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const end = k.length <= 2 ? '([^a-z]|$)' : '';
    return new RegExp(`(^|[^a-z])${escaped}${end}`).test(lower);
  });
}
