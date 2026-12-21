export type AvatarSeason = "christmas" | "new-year" | null;

export function getAvatarSeason(date: Date): AvatarSeason {
  const month = date.getMonth();
  if (month === 11) return "christmas";
  if (month === 0 && date.getDate() <= 7) return "new-year";
  return null;
}
