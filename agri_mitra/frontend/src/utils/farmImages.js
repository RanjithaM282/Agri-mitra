// Curated farm/agriculture imagery used across the Agri Mitra UI.
// (Unsplash free-license photo CDN links, same source the app already uses.)
export const FARM_IMAGES = [
  'https://images.unsplash.com/photo-1500937386664-56d1dfef3854?q=80&w=1400&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1495107334309-fcf20504a5ab?q=80&w=1400&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1625246333195-78d9c38ad449?q=80&w=1400&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1574943320219-553eb213f72d?q=80&w=1400&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1523348837708-15d4a09cfac2?q=80&w=1400&auto=format&fit=crop',
];

export function farmImageFor(seed = 0) {
  const index = Math.abs(Number(seed) || 0) % FARM_IMAGES.length;
  return FARM_IMAGES[index];
}