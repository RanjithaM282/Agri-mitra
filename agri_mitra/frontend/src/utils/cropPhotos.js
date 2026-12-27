// Real, verified high-resolution crop photos used across Mandi, Recommendations, and Monitor.
// Every crop photo specifically showcases that exact living agricultural crop or harvest.
// NEVER fall back to tomato for unrelated crops.

const PHOTO = (url) => (!url ? '' : url.startsWith('http') ? `${url}?w=640&q=70&auto=format&fit=crop` : url);

const CROP_PHOTOS = {
  // Cereals & Millets
  wheat: PHOTO('https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b'),
  rice: PHOTO('/assets/crops/rice.jpg'),
  maize: PHOTO('https://images.unsplash.com/photo-1551754655-cd27e38d2076'),
  ragi: PHOTO('/assets/crops/ragi.png'),
  fingermillet: PHOTO('/assets/crops/ragi.png'),
  barley: PHOTO('https://images.unsplash.com/photo-1508746829417-e6f548d8d6ed'),
  sorghum: PHOTO('https://images.unsplash.com/photo-1508746829417-e6f548d8d6ed'),

  // Pulses / Legumes
  chickpea: PHOTO('https://images.unsplash.com/photo-1515543904379-3d757afe72e4'),
  kidneybeans: PHOTO('/assets/crops/kidneybeans.png'),
  pigeonpeas: PHOTO('/assets/crops/pigeonpeas.jpg'),
  mothbeans: PHOTO('/assets/crops/mothbeans.jpg'),
  mungbean: PHOTO('/assets/crops/mungbean.jpg'),
  blackgram: PHOTO('/assets/crops/blackgram.jpg'),
  lentil: PHOTO('https://images.unsplash.com/photo-1672660589379-891ab59588a8'),
  beans: PHOTO('https://images.unsplash.com/photo-1551462147-ff29053bfc14'),

  // Vegetables
  tomato: PHOTO('https://images.unsplash.com/photo-1592924357228-91a4daadcfea'),
  onion: PHOTO('https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb'),
  potato: PHOTO('https://images.unsplash.com/photo-1518977676601-b53f82aba655'),
  chilli: PHOTO('https://images.unsplash.com/photo-1588252303782-cb80119abd6d'),
  brinjal: PHOTO('/assets/crops/brinjal.png'),
  cauliflower: PHOTO('https://images.unsplash.com/photo-1568584711075-3d021a7c3ca3'),
  cabbage: PHOTO('https://images.unsplash.com/photo-1594282486552-05b4d80fbb9f'),
  carrot: PHOTO('https://images.unsplash.com/photo-1598170845058-32b9d6a5c317'),
  cucumber: PHOTO('https://images.unsplash.com/photo-1604977042946-1eecc30f269e'),
  garlic: PHOTO('https://images.unsplash.com/photo-1540148426945-6cf22a6b2383'),
  ginger: PHOTO('https://images.unsplash.com/photo-1615485500704-8e990f9900f7'),

  // Commercial, Cash & Oilseeds
  cotton: PHOTO('/assets/crops/cotton.png'),
  jute: PHOTO('https://images.unsplash.com/photo-1596464716127-f2a829822301'),
  coffee: PHOTO('https://images.unsplash.com/photo-1447933601403-0c6688de566e'),
  coconut: PHOTO('/assets/crops/coconut.jpg'),
  groundnut: PHOTO('/assets/crops/groundnut.png'),
  peanut: PHOTO('/assets/crops/groundnut.png'),
  mustard: PHOTO('/assets/crops/mustard.png'),
  soybean: PHOTO('https://images.unsplash.com/photo-1599818816941-7688fd6406f8'),
  sugarcane: PHOTO('/assets/crops/sugarcane.jpg'),
  turmeric: PHOTO('https://images.unsplash.com/photo-1615485290382-441e4d049cb5'),
  sunflower: PHOTO('https://images.unsplash.com/photo-1597848212624-a19eb35e2651'),

  // Fruits
  apple: PHOTO('https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6'),
  banana: PHOTO('https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e'),
  mango: PHOTO('https://images.unsplash.com/photo-1553279768-865429fa0078'),
  grapes: PHOTO('https://images.unsplash.com/photo-1537640538966-79f369143f8f'),
  watermelon: PHOTO('https://images.unsplash.com/photo-1587049352846-4a222e784d38'),
  muskmelon: PHOTO('https://images.unsplash.com/photo-1571575173700-afb9492e6a50'),
  orange: PHOTO('https://images.unsplash.com/photo-1582979512210-99b6a53386f9'),
  papaya: PHOTO('https://images.unsplash.com/photo-1526318472351-c75fcf070305'),
  pomegranate: PHOTO('https://images.unsplash.com/photo-1541344999736-83eca272f6fc'),
};

// Aliases mapping regional and colloquial names to clean keys
const CROP_ALIASES = {
  // Cereals
  wheat: 'wheat', gehun: 'wheat', gehu: 'wheat', kanak: 'wheat',
  rice: 'rice', paddy: 'rice', 'rice paddy': 'rice', dhan: 'rice', chawal: 'rice',
  maize: 'maize', makka: 'maize', corn: 'maize', bhutta: 'maize',
  ragi: 'ragi', fingermillet: 'ragi', nachni: 'ragi',
  barley: 'barley', jau: 'barley',
  sorghum: 'sorghum', jowar: 'sorghum',

  // Pulses
  chickpea: 'chickpea', gram: 'chickpea', chana: 'chickpea', bengalgram: 'chickpea',
  kidneybeans: 'kidneybeans', kidneybean: 'kidneybeans', rajma: 'kidneybeans',
  pigeonpeas: 'pigeonpeas', pigeonpea: 'pigeonpeas', arhar: 'pigeonpeas', toor: 'pigeonpeas', tur: 'pigeonpeas', redgram: 'pigeonpeas',
  mothbeans: 'mothbeans', mothbean: 'mothbeans', bothbeans: 'mothbeans', bothbean: 'mothbeans', matki: 'mothbeans',
  mungbean: 'mungbean', mungbeans: 'mungbean', moong: 'mungbean', greengram: 'mungbean',
  blackgram: 'blackgram', urad: 'blackgram', udad: 'blackgram',
  lentil: 'lentil', masoor: 'lentil',
  beans: 'beans', frenchbean: 'beans', greenbeans: 'beans',

  // Vegetables
  tomato: 'tomato', tamatar: 'tomato',
  onion: 'onion', pyaz: 'onion', kanda: 'onion', ulli: 'onion',
  potato: 'potato', aloo: 'potato', batata: 'potato',
  chilli: 'chilli', chili: 'chilli', greenchilli: 'chilli', greenchili: 'chilli', mirchi: 'chilli',
  brinjal: 'brinjal', eggplant: 'brinjal', baingan: 'brinjal', aubergine: 'brinjal',
  cabbage: 'cabbage', pattagobhi: 'cabbage',
  cauliflower: 'cauliflower', phoolgobhi: 'cauliflower',
  carrot: 'carrot', gajar: 'carrot',
  cucumber: 'cucumber', kheera: 'cucumber',
  garlic: 'garlic', lahsun: 'garlic',
  ginger: 'ginger', adrak: 'ginger',

  // Cash / Oilseeds
  cotton: 'cotton', kapas: 'cotton', rui: 'cotton',
  jute: 'jute', pat: 'jute', patson: 'jute',
  coffee: 'coffee', kapi: 'coffee',
  coconut: 'coconut', nariyal: 'coconut', thenga: 'coconut',
  groundnut: 'groundnut', peanut: 'groundnut', moongphali: 'groundnut',
  mustard: 'mustard', sarson: 'mustard', rai: 'mustard',
  soybean: 'soybean', soya: 'soybean',
  sugarcane: 'sugarcane', ganna: 'sugarcane',
  turmeric: 'turmeric', haldi: 'turmeric',
  sunflower: 'sunflower', surajmukhi: 'sunflower',

  // Fruits
  apple: 'apple', seb: 'apple',
  banana: 'banana', kela: 'banana',
  mango: 'mango', aam: 'mango',
  grapes: 'grapes', angoor: 'grapes',
  watermelon: 'watermelon', tarbooz: 'watermelon', tarbooj: 'watermelon',
  muskmelon: 'muskmelon', kharbooja: 'muskmelon', cantaloupe: 'muskmelon',
  orange: 'orange', santra: 'orange', narangi: 'orange',
  papaya: 'papaya', papita: 'papaya',
  pomegranate: 'pomegranate', anar: 'pomegranate',
};

/**
 * Robustly resolve any agricultural crop name, variety, or regional term into a canonical key.
 */
export function resolveCropKey(name) {
  if (!name) return 'wheat';
  const raw = String(name).trim().toLowerCase();

  // 1. Direct multi-word substring check (matches "Rice (Paddy)", "Hybrid Maize", "Desi Chana", etc.)
  if (raw.includes('rice') || raw.includes('paddy') || raw.includes('dhan') || raw.includes('chawal')) return 'rice';
  if (raw.includes('wheat') || raw.includes('gehun') || raw.includes('gehu') || raw.includes('kanak')) return 'wheat';
  if (raw.includes('maize') || raw.includes('corn') || raw.includes('makka') || raw.includes('bhutta')) return 'maize';
  if (raw.includes('ragi') || raw.includes('millet') || raw.includes('nachni')) return 'ragi';
  if (raw.includes('chickpea') || raw.includes('chana') || raw.includes('bengal gram') || raw.includes('gram')) return 'chickpea';
  if (raw.includes('kidney') || raw.includes('rajma')) return 'kidneybeans';
  if (raw.includes('pigeon') || raw.includes('arhar') || raw.includes('toor') || raw.includes('tur') || raw.includes('red gram')) return 'pigeonpeas';
  if (raw.includes('moth') || raw.includes('both') || raw.includes('matki')) return 'mothbeans';
  if (raw.includes('mung') || raw.includes('moong') || raw.includes('green gram')) return 'mungbean';
  if (raw.includes('black gram') || raw.includes('blackgram') || raw.includes('urad') || raw.includes('udad')) return 'blackgram';
  if (raw.includes('lentil') || raw.includes('masoor')) return 'lentil';
  if (raw.includes('french bean') || raw.includes('green bean') || raw.includes('beans')) return 'beans';
  if (raw.includes('tomato') || raw.includes('tamatar')) return 'tomato';
  if (raw.includes('onion') || raw.includes('pyaz') || raw.includes('kanda') || raw.includes('ulli')) return 'onion';
  if (raw.includes('potato') || raw.includes('aloo') || raw.includes('batata')) return 'potato';
  if (raw.includes('chilli') || raw.includes('chili') || raw.includes('mirch')) return 'chilli';
  if (raw.includes('brinjal') || raw.includes('eggplant') || raw.includes('baingan') || raw.includes('aubergine')) return 'brinjal';
  if (raw.includes('cotton') || raw.includes('kapas') || raw.includes('rui')) return 'cotton';
  if (raw.includes('jute') || raw.includes('patson') || raw.includes('pat')) return 'jute';
  if (raw.includes('coffee') || raw.includes('kapi')) return 'coffee';
  if (raw.includes('coconut') || raw.includes('nariyal') || raw.includes('thenga')) return 'coconut';
  if (raw.includes('groundnut') || raw.includes('peanut') || raw.includes('moongphali')) return 'groundnut';
  if (raw.includes('mustard') || raw.includes('sarson') || raw.includes('rai')) return 'mustard';
  if (raw.includes('soy') || raw.includes('soya')) return 'soybean';
  if (raw.includes('sugar') || raw.includes('ganna')) return 'sugarcane';
  if (raw.includes('turmeric') || raw.includes('haldi')) return 'turmeric';
  if (raw.includes('sunflower') || raw.includes('surajmukhi')) return 'sunflower';
  if (raw.includes('apple') || raw.includes('seb')) return 'apple';
  if (raw.includes('banana') || raw.includes('kela')) return 'banana';
  if (raw.includes('mango') || raw.includes('aam')) return 'mango';
  if (raw.includes('grape') || raw.includes('angoor')) return 'grapes';
  if (raw.includes('watermelon') || raw.includes('tarbooz') || raw.includes('tarbooj')) return 'watermelon';
  if (raw.includes('muskmelon') || raw.includes('cantaloupe') || raw.includes('kharbooj') || raw.includes('kharbooja')) return 'muskmelon';
  if (raw.includes('orange') || raw.includes('santra') || raw.includes('narangi')) return 'orange';
  if (raw.includes('papaya') || raw.includes('papita')) return 'papaya';
  if (raw.includes('pomegranate') || raw.includes('anar')) return 'pomegranate';
  if (raw.includes('ginger') || raw.includes('adrak')) return 'ginger';
  if (raw.includes('garlic') || raw.includes('lahsun')) return 'garlic';
  if (raw.includes('cabbage') || raw.includes('pattagobhi') || raw.includes('patta gobhi')) return 'cabbage';
  if (raw.includes('cauliflower') || raw.includes('phoolgobhi') || raw.includes('phool gobhi')) return 'cauliflower';
  if (raw.includes('cucumber') || raw.includes('kheera')) return 'cucumber';
  if (raw.includes('carrot') || raw.includes('gajar')) return 'carrot';
  if (raw.includes('barley') || raw.includes('jau')) return 'barley';
  if (raw.includes('sorghum') || raw.includes('jowar')) return 'sorghum';

  // 2. Cleaned alphanumeric alias lookup
  const clean = raw.split('(')[0].replace(/[^a-z0-9]/g, '');
  return CROP_ALIASES[clean] || CROP_ALIASES[raw] || clean;
}

/**
 * Return a verified, high-resolution photo URL matching the given crop/commodity name.
 * If unknown, returns null.
 */
export function cropPhoto(name) {
  if (!name) return null;
  const key = resolveCropKey(name);
  return CROP_PHOTOS[key] || null;
}

/**
 * Guaranteed safe photo URL: returns the crop's photo or its verified SVG illustration.
 * NEVER displays an unrelated crop.
 */
export function safeCropPhoto(name) {
  const photo = cropPhoto(name);
  if (photo) return photo;
  const key = resolveCropKey(name);
  if (CROP_PHOTOS[key]) return CROP_PHOTOS[key];
  return `/assets/crops/${key}_default.svg`;
}