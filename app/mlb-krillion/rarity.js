const tiers = [
  [100, "Hall of Famer", "🏆"],
  [60, "MVP", "🟨"],
  [35, "All-Pro", "🟧"],
  [20, "Starter", "🟦"],
  [10, "Benchwarmer", "⬜"],
  [0, "Miss", "⬛"],
];
export function flightTier(km) {
  return tiers.find(([minimum]) => km >= minimum);
}

export function revealTier(rarity, progress) {
  if (!rarity) return flightTier(0);
  const ladder = tierMarkers(rarity);
  return ladder[Math.min(ladder.length-1, Math.floor(progress * ladder.length))];
}

export function tierMarkers(rarity) {
  return tiers.filter(([minimum])=>minimum>0 && minimum<=rarity).reverse();
}

export const tierColors={
  "Miss":"#ff8988","Benchwarmer":"#c6d8e8","Role player":"#75e1aa","Starter":"#59c9ff",
  "Pro Bowler":"#d0a9ff","All-Pro":"#ffad63","MVP":"#ffdb58","Hall of Famer":"#ff95c6"
};

export function tierAtGain(rarity,km){
  return flightTier(Math.min(rarity,km));
}
