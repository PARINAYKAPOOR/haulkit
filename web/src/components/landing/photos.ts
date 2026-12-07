// Unsplash photos (Unsplash License: free for commercial use, no attribution required).
// Hotlinked from Unsplash's CDN, sized per use.
export const PHOTOS = {
  heroNight: "1592805144716-feeccccef5ac", // semi on a highway at dusk, seen from the cab mirror
  blueRig: "1591768793355-74d04bb6608f", // blue rig on a wet road at golden hour
  snowHighway: "1769697756411-63c1bb2d7031", // semi on a snowy interchange at sunset
  trailerSunset: "1616432043562-3671ea2e5242", // trailer side at sunset
  orangeDusk: "1786081061992-640cfd629fdc", // orange rig on a highway at dusk
  classicRig: "1778103617525-76877c583fa5", // dark long-nose rig on an open road
} as const;

export const photo = (id: string, w: number, h?: number) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}${h ? `&h=${h}` : ""}&q=80`;
