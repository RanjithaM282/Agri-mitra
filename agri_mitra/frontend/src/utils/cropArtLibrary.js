// Crop Art & AI-Generated Agronomic Imagery Library
// Provides stable mapping between the 22 Random Forest model crops (+ 8 staples)
// and their verified illustrations, growth-stage diagrams, and farmer mascots.

export const MASCOTS = {
  default: '/assets/mascot/mascot_default.jpg',
  empty: '/assets/mascot/mascot_empty.jpg',
  celebrate: '/assets/mascot/mascot_celebrate.jpg',
  thinking: '/assets/mascot/mascot_default.jpg',
};

// Canonical normalization matching backend crop_art_service.normalize_crop_key
export function normalizeCropKey(name) {
  if (!name) return 'wheat';
  let cleaned = String(name).trim().toLowerCase();
  if (cleaned.includes('(')) {
    cleaned = cleaned.split('(')[0].trim();
  }
  cleaned = cleaned.replace(/[^a-z0-9]/g, '');

  const aliases = {
    tamatar: 'tomato',
    pyaz: 'onion',
    aloo: 'potato',
    paddy: 'rice',
    dhan: 'rice',
    makka: 'maize',
    corn: 'maize',
    gehun: 'wheat',
    chana: 'chickpea',
    gram: 'chickpea',
    peanut: 'groundnut',
    moongphali: 'groundnut',
    moong: 'mungbean',
    matki: 'mothbeans',
    urad: 'blackgram',
    toor: 'pigeonpeas',
    arhar: 'pigeonpeas',
    masoor: 'lentil',
    rajma: 'kidneybeans',
    patson: 'jute',
    kapas: 'cotton',
    nariyal: 'coconut',
    angoor: 'grapes',
    aam: 'mango',
    kela: 'banana',
    seb: 'apple',
    santra: 'orange',
    papita: 'papaya',
    tarbooj: 'watermelon',
    kharbooja: 'muskmelon',
    anar: 'pomegranate',
    sarson: 'mustard',
    ganna: 'sugarcane',
  };

  return aliases[cleaned] || cleaned;
}

export const CROP_METADATA = {
  apple: { name: 'Apple', hindi: 'Seb', category: 'Temperate Fruit', color: '#C0392B', badge: '🍎 Fruit Orchard' },
  banana: { name: 'Banana', hindi: 'Kela', category: 'Plantation Fruit', color: '#F39C12', badge: '🍌 Plantation' },
  blackgram: { name: 'Black Gram', hindi: 'Urad Dal', category: 'Pulses', color: '#2C3E50', badge: '🌱 Pulse' },
  chickpea: { name: 'Chickpea', hindi: 'Chana', category: 'Pulses', color: '#D35400', badge: '🌱 Rabi Legume' },
  coconut: { name: 'Coconut', hindi: 'Nariyal', category: 'Plantation', color: '#27AE60', badge: '🥥 Coastal Palm' },
  coffee: { name: 'Coffee', hindi: 'Coffee', category: 'Beverage', color: '#6E2C00', badge: '☕ Estate Crop' },
  cotton: { name: 'Cotton', hindi: 'Kapas', category: 'Commercial Fibre', color: '#16A085', badge: '☁️ Fibre Crop' },
  grapes: { name: 'Grapes', hindi: 'Angoor', category: 'Viticulture', color: '#8E44AD', badge: '🍇 Trellis Vine' },
  jute: { name: 'Jute', hindi: 'Patson', category: 'Bast Fibre', color: '#B7950B', badge: '🌾 Golden Fibre' },
  kidneybeans: { name: 'Kidney Beans', hindi: 'Rajma', category: 'Pulses', color: '#922B21', badge: '🌱 High-Protein Pulse' },
  lentil: { name: 'Lentil', hindi: 'Masoor', category: 'Pulses', color: '#A04000', badge: '🌱 Lentil Pulse' },
  maize: { name: 'Maize', hindi: 'Makka', category: 'Cereal', color: '#F1C40F', badge: '🌽 Cereal Crop' },
  mango: { name: 'Mango', hindi: 'Aam', category: 'Fruit', color: '#E67E22', badge: '🥭 King of Fruits' },
  mothbeans: { name: 'Moth Bean', hindi: 'Matki', category: 'Pulses', color: '#784212', badge: '🌱 Arid Legume' },
  mungbean: { name: 'Mung Bean', hindi: 'Moong', category: 'Pulses', color: '#196F3D', badge: '🌱 Green Gram' },
  muskmelon: { name: 'Muskmelon', hindi: 'Kharbooja', category: 'Cucurbit', color: '#CA6F1E', badge: '🍈 Summer Melon' },
  orange: { name: 'Orange', hindi: 'Santra', category: 'Citrus', color: '#E67E22', badge: '🍊 Citrus Orchard' },
  papaya: { name: 'Papaya', hindi: 'Papita', category: 'Fruit', color: '#D68910', badge: '🍈 Quick Fruit' },
  pigeonpeas: { name: 'Pigeon Pea', hindi: 'Toor Dal', category: 'Pulses', color: '#B9770E', badge: '🌱 Deep-Rooted Pulse' },
  pomegranate: { name: 'Pomegranate', hindi: 'Anar', category: 'Fruit', color: '#922B21', badge: '🍇 Semi-Arid Fruit' },
  rice: { name: 'Rice (Paddy)', hindi: 'Dhan', category: 'Cereal', color: '#27AE60', badge: '🌾 Staple Cereal' },
  watermelon: { name: 'Watermelon', hindi: 'Tarbooj', category: 'Cucurbit', color: '#1E8449', badge: '🍉 Summer Melon' },
  tomato: { name: 'Tomato', hindi: 'Tamatar', category: 'Vegetable', color: '#C0392B', badge: '🍅 Solanaceae' },
  wheat: { name: 'Wheat', hindi: 'Gehun', category: 'Cereal', color: '#D4AC0D', badge: '🌾 Premier Rabi Cereal' },
  mustard: { name: 'Mustard', hindi: 'Sarson', category: 'Oilseed', color: '#F4D03F', badge: '🌼 Rabi Oilseed' },
  ragi: { name: 'Finger Millet', hindi: 'Ragi', category: 'Millet', color: '#7D6608', badge: '🌾 Nutri-Cereal' },
  groundnut: { name: 'Groundnut', hindi: 'Moongphali', category: 'Oilseed', color: '#B7950B', badge: '🥜 Legume Oilseed' },
  onion: { name: 'Onion', hindi: 'Pyaz', category: 'Vegetable', color: '#7D3C98', badge: '🧅 Bulb Crop' },
  potato: { name: 'Potato', hindi: 'Aloo', category: 'Tuber', color: '#A04000', badge: '🥔 Tuber Crop' },
  sugarcane: { name: 'Sugarcane', hindi: 'Ganna', category: 'Commercial', color: '#117A65', badge: '🎋 Cash Crop' },
};

/**
 * Return the primary illustration asset for a crop and stage.
 * Never returns an unrelated crop image.
 */
export function getCropArt(cropName, stageKey = 'default') {
  const key = normalizeCropKey(cropName);
  const meta = CROP_METADATA[key] || CROP_METADATA.wheat;

  const validStages = ['germination', 'seedling', 'vegetative', 'flowering', 'maturity', 'harvest'];
  const st = validStages.includes(stageKey) ? stageKey : 'default';

  return {
    src: `/assets/crops/${key}_${st}.svg`,
    fallbackSrc: `/assets/crops/${key}_default.svg`,
    cropKey: key,
    cropName: meta.name,
    hindiName: meta.hindi,
    category: meta.category,
    badge: meta.badge,
    color: meta.color,
    isAIIllustrated: true,
  };
}

/**
 * Return friendly Indian farmer mascot asset.
 */
export function getMascotArt(state = 'default') {
  return MASCOTS[state] || MASCOTS.default;
}
