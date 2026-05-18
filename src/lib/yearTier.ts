/**
 * Year-based profile tier styling.
 * Year 1 → Freshman Blue, 2 → Sophomore Dark Blue, 3 → Junior Purple, 4+ → Senior Gold.
 */
export type YearTier = {
  year: 1 | 2 | 3 | 4;
  label: string;
  badgeClass: string;
  ringClass: string;
  textClass: string;
  gradientClass: string;
};

export function yearTier(year?: number | null): YearTier {
  const y = Math.max(1, Math.min(4, year ?? 1)) as 1 | 2 | 3 | 4;
  switch (y) {
    case 1:
      return {
        year: 1,
        label: 'Freshman',
        badgeClass: 'bg-tier-y1/15 text-tier-y1 border-tier-y1/40',
        ringClass: 'ring-tier-y1',
        textClass: 'text-tier-y1',
        gradientClass: 'from-tier-y1 to-tier-y1/40',
      };
    case 2:
      return {
        year: 2,
        label: 'Sophomore',
        badgeClass: 'bg-tier-y2/15 text-tier-y2 border-tier-y2/40',
        ringClass: 'ring-tier-y2',
        textClass: 'text-tier-y2',
        gradientClass: 'from-tier-y2 to-tier-y2/40',
      };
    case 3:
      return {
        year: 3,
        label: 'Junior',
        badgeClass: 'bg-tier-y3/15 text-tier-y3 border-tier-y3/40',
        ringClass: 'ring-tier-y3',
        textClass: 'text-tier-y3',
        gradientClass: 'from-tier-y3 to-tier-y3/40',
      };
    case 4:
    default:
      return {
        year: 4,
        label: 'Senior',
        badgeClass: 'bg-tier-y4/15 text-tier-y4 border-tier-y4/40',
        ringClass: 'ring-tier-y4',
        textClass: 'text-tier-y4',
        gradientClass: 'from-tier-y4 to-tier-y4/40',
      };
  }
}

export function yearLabel(year?: number | null): string {
  if (!year) return '';
  return year >= 4 ? 'Year 4+' : `Year ${year}`;
}
