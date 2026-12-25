/** Damage to at most one decimal: 7.2, 108. */
export const fmt = (n: number) => String(+n.toFixed(1));

/** A rating in words. The distance from 500 is the winner's remaining HP, so 640 is a win with 28% left. */
export function verdictOf(rating: number): string {
  if (rating === 500) return 'Draw';
  const left = Math.round(Math.abs(rating - 500) / 5);
  return rating > 500 ? `Win, ${left}% HP left` : `Loss, foe keeps ${left}%`;
}
