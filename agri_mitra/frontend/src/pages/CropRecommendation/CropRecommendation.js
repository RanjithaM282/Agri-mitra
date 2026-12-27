import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle, ArrowRight, Award, Calendar, CheckCircle2,
  CircuitBoard, Clock, CloudRain, Droplets, ExternalLink, Filter, FlaskConical,
  Leaf, Lock, RefreshCw, Sparkles, Sprout, Thermometer,
  TrendingUp, Wind, X, Zap
} from 'lucide-react';
import api from '../../services/api';
import { useFarm } from '../../context/FarmContext';
import { safeCropPhoto, resolveCropKey } from '../../utils/cropPhotos';
import './CropRecommendation.css';
import farmerMascotImg from '../../assets/farmer_mascot.jpg';

// =====================================================================
// COMPREHENSIVE 22-CROP AGRICULTURAL CATALOGUE
// Every crop photo specifically showcases the LIVING CROP / PLANT
// of that crop in the agricultural field.
// =====================================================================
const CROP_CATALOGUE = {
  rice: {
    key: 'rice',
    common_name: 'Rice (Paddy)',
    hindi_name: 'Chawal / Dhan (धान)',
    category: 'Cereals',
    image: '/assets/crops/rice.jpg',
    plant_label: 'Rice Paddy Plants in Flooded Terrace Field',
    emoji: '🌾',
    duration: '120 - 145 days',
    season: 'Kharif (June - Nov)',
    water_req: '1000 - 1500 mm (High)',
    ideal_ph: '5.5 - 7.0',
    ideal_temp: '22°C - 32°C',
    yield_est: '22 - 30 Q / acre',
    description: 'India’s premier staple cereal. Flourishes in submerged or moisture-saturated clay and alluvial soils with warm humid weather.',
  },
  maize: {
    key: 'maize',
    common_name: 'Maize (Corn)',
    hindi_name: 'Makka (मक्का)',
    category: 'Cereals',
    image: 'https://images.unsplash.com/photo-1551754655-cd27e38d2076?w=1000&q=85&auto=format&fit=crop',
    plant_label: 'Maize Crop Plant in Field with Ripening Ears',
    emoji: '🌽',
    duration: '95 - 110 days',
    season: 'Kharif / Rabi',
    water_req: '500 - 750 mm (Moderate)',
    ideal_ph: '5.8 - 7.5',
    ideal_temp: '18°C - 30°C',
    yield_est: '24 - 32 Q / acre',
    description: 'High-yielding grain and coarse cereal. Requires warm weather and good drainage; sensitive to waterlogging at the seedling stage.',
  },
  chickpea: {
    key: 'chickpea',
    common_name: 'Chickpea (Gram)',
    hindi_name: 'Chana (चना)',
    category: 'Pulses',
    image: 'https://images.unsplash.com/photo-1515543904379-3d757afe72e4?w=1000&q=85&auto=format&fit=crop',
    plant_label: 'Chickpea Pulse Crop Plant with Green Pods',
    emoji: '🫘',
    duration: '90 - 120 days',
    season: 'Rabi (Oct - March)',
    water_req: '250 - 400 mm (Low)',
    ideal_ph: '6.0 - 7.8',
    ideal_temp: '15°C - 26°C',
    yield_est: '8 - 12 Q / acre',
    description: 'Cool-season protein legume that fixes atmospheric nitrogen naturally. Thrives in well-drained loams and black soils.',
  },
  kidneybeans: {
    key: 'kidneybeans',
    common_name: 'Kidney Beans (Rajma)',
    hindi_name: 'Rajma (राजमा)',
    category: 'Pulses',
    image: '/assets/crops/kidneybeans.png',
    plant_label: 'Kidney Bean Climbing Plant Foliage & Pods in Field',
    emoji: '🫘',
    duration: '90 - 110 days',
    season: 'Rabi / Spring',
    water_req: '400 - 600 mm (Moderate)',
    ideal_ph: '5.5 - 6.5',
    ideal_temp: '16°C - 24°C',
    yield_est: '6 - 10 Q / acre',
    description: 'High-protein legume crop. Non-nodulating in Indian plains, requiring organic matter and mild, frost-free weather.',
  },
  pigeonpeas: {
    key: 'pigeonpeas',
    common_name: 'Pigeon Pea (Arhar / Toor)',
    hindi_name: 'Arhar / Toor (अरहर)',
    category: 'Pulses',
    image: '/assets/crops/pigeonpeas.jpg',
    plant_label: 'Pigeon Pea Crop Shrub with Green Pod Clusters',
    emoji: '🫘',
    duration: '150 - 180 days',
    season: 'Kharif (June - Jan)',
    water_req: '600 - 800 mm (Moderate)',
    ideal_ph: '6.5 - 8.0',
    ideal_temp: '20°C - 35°C',
    yield_est: '8 - 12 Q / acre',
    description: 'Deep-rooted, drought-tolerant pulse staple. Widely intercropped with cotton or maize to restore subsoil nitrogen.',
  },
  mothbeans: {
    key: 'mothbeans',
    common_name: 'Moth Bean (Matki)',
    hindi_name: 'Matki (मटकी)',
    category: 'Pulses',
    image: '/assets/crops/mothbeans.jpg',
    plant_label: 'Moth Bean Trailing Legume Plants in Arid Field',
    emoji: '🫘',
    duration: '75 - 90 days',
    season: 'Kharif (July - Oct)',
    water_req: '200 - 350 mm (Very Low)',
    ideal_ph: '6.5 - 8.5',
    ideal_temp: '25°C - 38°C',
    yield_est: '4 - 7 Q / acre',
    description: 'The most drought-hardy legume in India. Thrives in arid sandy tracts and provides excellent pasture and soil cover.',
  },
  mungbean: {
    key: 'mungbean',
    common_name: 'Mung Bean (Green Gram)',
    hindi_name: 'Moong Dal (मूंग)',
    category: 'Pulses',
    image: '/assets/crops/mungbean.jpg',
    plant_label: 'Green Moong Pulse Plant Growing in Field',
    emoji: '🫘',
    duration: '60 - 75 days',
    season: 'Kharif / Zaid / Summer',
    water_req: '300 - 450 mm (Low)',
    ideal_ph: '6.2 - 7.5',
    ideal_temp: '25°C - 35°C',
    yield_est: '6 - 9 Q / acre',
    description: 'Fast-maturing catch crop ideal for crop rotations. Enriches soil fertility and provides high-protein grain.',
  },
  blackgram: {
    key: 'blackgram',
    common_name: 'Black Gram (Urad)',
    hindi_name: 'Urad Dal (उड़द)',
    category: 'Pulses',
    image: '/assets/crops/blackgram.jpg',
    plant_label: 'Urad Pulse Crop Plant with Hairy Pods',
    emoji: '🫘',
    duration: '70 - 85 days',
    season: 'Kharif / Spring / Zaid',
    water_req: '350 - 500 mm (Low)',
    ideal_ph: '6.5 - 7.8',
    ideal_temp: '25°C - 35°C',
    yield_est: '8 - 12 Q / acre',
    description: 'Key pulse for South Indian cuisine and dhal preparations. Heat tolerant and well adapted to loamy and black cotton soils.',
  },
  lentil: {
    key: 'lentil',
    common_name: 'Lentil (Masoor)',
    hindi_name: 'Masoor Dal (मसूर)',
    category: 'Pulses',
    image: 'https://images.unsplash.com/photo-1672660589379-891ab59588a8?w=1000&q=85&auto=format&fit=crop',
    plant_label: 'Lentil Crop Plants in Agricultural Field',
    emoji: '🫘',
    duration: '110 - 130 days',
    season: 'Rabi (Oct - April)',
    water_req: '250 - 350 mm (Low)',
    ideal_ph: '5.8 - 7.5',
    ideal_temp: '14°C - 22°C',
    yield_est: '6 - 9 Q / acre',
    description: 'Hardy cool-season legume. Tolerates drought and low-fertility soils while yielding highly digestible protein.',
  },
  pomegranate: {
    key: 'pomegranate',
    common_name: 'Pomegranate',
    hindi_name: 'Anar (अनार)',
    category: 'Fruits',
    image: 'https://images.unsplash.com/photo-1541344999736-83eca272f6fc?w=1000&q=85&auto=format&fit=crop',
    plant_label: 'Pomegranate Tree with Fresh Ripe Fruit on Branches',
    emoji: '🍎',
    duration: '150 - 180 days (blossom to fruit)',
    season: 'Perennial (Bahar regulation)',
    water_req: '500 - 700 mm (Drip)',
    ideal_ph: '6.5 - 7.5',
    ideal_temp: '25°C - 38°C',
    yield_est: '10 - 15 tonnes / ha',
    description: 'High-value fruit crop well adapted to semi-arid climates. The Bhagwa variety offers extraordinary export returns.',
  },
  banana: {
    key: 'banana',
    common_name: 'Banana',
    hindi_name: 'Kela (केला)',
    category: 'Fruits',
    image: 'https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?w=1000&q=85&auto=format&fit=crop',
    plant_label: 'Banana Tree with Large Leaves & Green Banana Bunch',
    emoji: '🍌',
    duration: '11 - 14 months',
    season: 'Perennial (Year-round)',
    water_req: '1200 - 1800 mm (High)',
    ideal_ph: '6.0 - 7.5',
    ideal_temp: '20°C - 35°C',
    yield_est: '35 - 50 tonnes / ha',
    description: 'Fast-growing giant herbaceous perennial demanding rich loam with high potassium and consistent irrigation.',
  },
  mango: {
    key: 'mango',
    common_name: 'Mango',
    hindi_name: 'Aam (आम)',
    category: 'Fruits',
    image: 'https://images.unsplash.com/photo-1553279768-865429fa0078?w=1000&q=85&auto=format&fit=crop',
    plant_label: 'Mango Tree in Orchard with Golden Mangoes',
    emoji: '🥭',
    duration: '120 - 140 days (fruit cycle)',
    season: 'Perennial (Summer harvest)',
    water_req: '750 - 1200 mm (Moderate)',
    ideal_ph: '5.5 - 7.5',
    ideal_temp: '24°C - 36°C',
    yield_est: '8 - 15 tonnes / ha',
    description: 'The King of Fruits. Deep-rooted orchard tree requiring a dry rain-free spell during flowering for bountiful fruit set.',
  },
  grapes: {
    key: 'grapes',
    common_name: 'Grapes',
    hindi_name: 'Angoor (अंगूर)',
    category: 'Fruits',
    image: 'https://images.unsplash.com/photo-1537640538966-79f369143f8f?w=1000&q=85&auto=format&fit=crop',
    plant_label: 'Grapevine Canopy with Bunches on Vineyard Trellis',
    emoji: '🍇',
    duration: '120 - 140 days from pruning',
    season: 'Perennial (Harvest Feb - Apr)',
    water_req: '500 - 700 mm (Drip)',
    ideal_ph: '6.5 - 8.0',
    ideal_temp: '15°C - 35°C',
    yield_est: '15 - 25 tonnes / ha',
    description: 'Intensively managed commercial vine crop requiring trellis training and strict foundation and forward pruning schedules.',
  },
  watermelon: {
    key: 'watermelon',
    common_name: 'Watermelon',
    hindi_name: 'Tarbooj (तरबूज)',
    category: 'Fruits',
    image: 'https://images.unsplash.com/photo-1587049352846-4a222e784d38?w=1000&q=85&auto=format&fit=crop',
    plant_label: 'Watermelon Fruit Growing on Vine in Farm Field',
    emoji: '🍉',
    duration: '80 - 95 days',
    season: 'Summer / Zaid (Jan - April)',
    water_req: '400 - 550 mm (Moderate)',
    ideal_ph: '6.0 - 7.0',
    ideal_temp: '24°C - 35°C',
    yield_est: '180 - 250 Q / acre',
    description: 'High-margin summer cucurbit. Needs sandy loam with full sunshine and drip irrigation; withhold water near harvest for sweetness.',
  },
  muskmelon: {
    key: 'muskmelon',
    common_name: 'Muskmelon (Cantaloupe)',
    hindi_name: 'Kharbooja (खरबूजा)',
    category: 'Fruits',
    image: 'https://images.unsplash.com/photo-1571575173700-afb9492e6a50?w=1000&q=85&auto=format&fit=crop',
    plant_label: 'Cantaloupe Melon Fruit Growing on Farm Vine',
    emoji: '🍈',
    duration: '75 - 90 days',
    season: 'Summer / Zaid (Jan - April)',
    water_req: '350 - 500 mm (Moderate)',
    ideal_ph: '6.0 - 7.2',
    ideal_temp: '25°C - 35°C',
    yield_est: '120 - 180 Q / acre',
    description: 'Aromatic warm-season dessert melon. Best grown in aerated riverbeds or sandy loams with warm, dry ripening conditions.',
  },
  apple: {
    key: 'apple',
    common_name: 'Apple',
    hindi_name: 'Seb (सेब)',
    category: 'Fruits',
    image: 'https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?w=1000&q=85&auto=format&fit=crop',
    plant_label: 'Apple Tree in Orchard with Ripe Red Apples',
    emoji: '🍎',
    duration: '130 - 150 days (blossom to harvest)',
    season: 'Rabi / Spring Blossom',
    water_req: '800 - 1200 mm (Moderate)',
    ideal_ph: '5.5 - 6.5',
    ideal_temp: '12°C - 24°C',
    yield_est: '8 - 12 tonnes / ha',
    description: 'Temperate orchard fruit requiring winter chilling hours (<7°C). Best cultivated in high-altitude loamy valleys.',
  },
  orange: {
    key: 'orange',
    common_name: 'Orange (Santra / Mandarin)',
    hindi_name: 'Santra (संतरा)',
    category: 'Fruits',
    image: 'https://images.unsplash.com/photo-1582979512210-99b6a53386f9?w=1000&q=85&auto=format&fit=crop',
    plant_label: 'Orange Citrus Tree with Bright Ripe Fruit',
    emoji: '🍊',
    duration: '240 - 270 days from bloom',
    season: 'Winter / Spring harvest',
    water_req: '700 - 1000 mm (Moderate)',
    ideal_ph: '6.0 - 7.5',
    ideal_temp: '18°C - 35°C',
    yield_est: '12 - 18 tonnes / ha',
    description: 'Commercial citrus thriving in well-drained light loams and black soils. Known for sweet, aromatic juice in Central/South India.',
  },
  papaya: {
    key: 'papaya',
    common_name: 'Papaya',
    hindi_name: 'Papita (पपीता)',
    category: 'Fruits',
    image: 'https://images.unsplash.com/photo-1526318472351-c75fcf070305?w=1000&q=85&auto=format&fit=crop',
    plant_label: 'Papaya Tree with Clustered Fruit on Stem',
    emoji: '🍈',
    duration: '8 - 10 months to first harvest',
    season: 'Year-round (Fast-yielding)',
    water_req: '900 - 1300 mm (Moderate)',
    ideal_ph: '6.0 - 7.0',
    ideal_temp: '22°C - 35°C',
    yield_est: '50 - 75 tonnes / ha',
    description: 'Quick-return tropical fruit. Highly vulnerable to waterlogging (requires raised beds) and rich organic matter.',
  },
  coconut: {
    key: 'coconut',
    common_name: 'Coconut',
    hindi_name: 'Nariyal (नारियल)',
    category: 'Commercial',
    image: '/assets/crops/coconut.jpg',
    plant_label: 'Coconut Palm Tree with Coconuts & Green Fronds',
    emoji: '🥥',
    duration: 'Perennial (Monthly bunches)',
    season: 'Perennial (Year-round)',
    water_req: '1300 - 2000 mm (High)',
    ideal_ph: '5.2 - 8.0',
    ideal_temp: '22°C - 34°C',
    yield_est: '80 - 120 nuts / palm / yr',
    description: 'The Kalpavriksha (tree of life). Well adapted to coastal sands, alluvial belts and red loams with high sunlight.',
  },
  cotton: {
    key: 'cotton',
    common_name: 'Cotton',
    hindi_name: 'Kapas (कपास)',
    category: 'Commercial',
    image: '/assets/crops/cotton.png',
    plant_label: 'Cotton Plant in Field with White Bolls Blooming',
    emoji: '🌿',
    duration: '150 - 180 days',
    season: 'Kharif (May-June sowing)',
    water_req: '600 - 800 mm (Moderate)',
    ideal_ph: '6.5 - 8.5',
    ideal_temp: '21°C - 35°C',
    yield_est: '8 - 14 Q / acre',
    description: 'India’s leading white fibre cash crop. Deep taproot excels in moisture-retentive black cotton (Vertisol) soils.',
  },
  jute: {
    key: 'jute',
    common_name: 'Jute (Golden Fibre)',
    hindi_name: 'Pat / Patson (पटसन)',
    category: 'Commercial',
    image: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=1000&q=85&auto=format&fit=crop',
    plant_label: 'Tall Green Jute Plant Stalks Growing in Field',
    emoji: '🌾',
    duration: '120 - 140 days',
    season: 'Kharif (March - May sowing)',
    water_req: '1000 - 1400 mm (High)',
    ideal_ph: '6.0 - 7.5',
    ideal_temp: '24°C - 37°C',
    yield_est: '25 - 32 Q / ha',
    description: 'Natural eco-friendly bast fibre. Requires warm humid weather, rich river alluvial silt, and abundant clean water for stem retting.',
  },
  coffee: {
    key: 'coffee',
    common_name: 'Coffee (Arabica / Robusta)',
    hindi_name: 'Coffee (कॉफी)',
    category: 'Commercial',
    image: 'https://images.unsplash.com/photo-1447933601403-0c6688de566e?w=1000&q=85&auto=format&fit=crop',
    plant_label: 'Coffee Shrub with Ripe Red Cherries on Branches',
    emoji: '☕',
    duration: '8 - 10 months from bloom',
    season: 'Perennial (Harvest Nov - Feb)',
    water_req: '1500 - 2200 mm (High)',
    ideal_ph: '5.5 - 6.5',
    ideal_temp: '16°C - 28°C',
    yield_est: '800 - 1500 kg / ha',
    description: 'Shade-grown plantation beverage crop of the Western Ghats. Demands humus-rich forest loam and timely spring blossom rains.',
  },
  wheat: {
    key: 'wheat',
    common_name: 'Wheat (Gehun)',
    hindi_name: 'Gehun (गेहूं)',
    category: 'Cereals',
    image: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?w=1000&q=85&auto=format&fit=crop',
    plant_label: 'Golden Wheat Crop Plant with Ripening Grain Spikes',
    emoji: '🌾',
    duration: '115 - 130 days',
    season: 'Rabi (Nov - April)',
    water_req: '450 - 650 mm (Moderate)',
    ideal_ph: '6.0 - 7.5',
    ideal_temp: '15°C - 25°C',
    yield_est: '18 - 25 Q / acre',
    description: 'Premier Rabi staple grain. Thrives in cool weather and well-drained loams with assured irrigation during crown root initiation.',
  },
  tomato: {
    key: 'tomato',
    common_name: 'Tomato',
    hindi_name: 'Tamatar (टमाटर)',
    category: 'Vegetables',
    image: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?w=1000&q=85&auto=format&fit=crop',
    plant_label: 'Tomato Plant with Clustered Red and Green Fruit on Vine',
    emoji: '🍅',
    duration: '90 - 110 days',
    season: 'Kharif / Rabi / Zaid',
    water_req: '400 - 600 mm (Drip)',
    ideal_ph: '6.0 - 7.0',
    ideal_temp: '20°C - 30°C',
    yield_est: '180 - 240 Q / acre',
    description: 'High-value horticultural vegetable. Demands fertile sandy loam with good drainage and regular drip fertigation.',
  },
  potato: {
    key: 'potato',
    common_name: 'Potato',
    hindi_name: 'Aloo (आलू)',
    category: 'Vegetables',
    image: 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?w=1000&q=85&auto=format&fit=crop',
    plant_label: 'Potato Tuber Harvest Freshly Dug from Earth',
    emoji: '🥔',
    duration: '80 - 100 days',
    season: 'Rabi (Oct - Feb)',
    water_req: '350 - 500 mm (Moderate)',
    ideal_ph: '5.2 - 6.5',
    ideal_temp: '15°C - 22°C',
    yield_est: '100 - 140 Q / acre',
    description: 'Short-duration underground tuber. Needs friable, loose, sandy loam soil with good earthing-up to promote tuber swelling.',
  },
  onion: {
    key: 'onion',
    common_name: 'Onion',
    hindi_name: 'Pyaz (प्याज़)',
    category: 'Vegetables',
    image: 'https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?w=1000&q=85&auto=format&fit=crop',
    plant_label: 'Fresh Bulb Onions Freshly Harvested in Field',
    emoji: '🧅',
    duration: '110 - 130 days',
    season: 'Kharif / Late Kharif / Rabi',
    water_req: '350 - 550 mm (Moderate)',
    ideal_ph: '6.0 - 7.5',
    ideal_temp: '15°C - 30°C',
    yield_est: '120 - 160 Q / acre',
    description: 'Essential culinary bulb. Requires well-drained, friable loam with balanced sulfur and potash for firmness and shelf life.',
  },
  ragi: {
    key: 'ragi',
    common_name: 'Finger Millet (Ragi)',
    hindi_name: 'Ragi / Nachni (रागी)',
    category: 'Cereals',
    image: '/assets/crops/ragi.png',
    plant_label: 'Finger Millet Crop Earheads Ripening in Sunshine',
    emoji: '🌾',
    duration: '100 - 115 days',
    season: 'Kharif / Rabi',
    water_req: '300 - 450 mm (Low)',
    ideal_ph: '5.5 - 7.5',
    ideal_temp: '22°C - 34°C',
    yield_est: '14 - 18 Q / acre',
    description: 'Nutrient-rich, drought-hardy miracle millet. Excels in red and gravelly soils with minimal chemical input requirements.',
  },
  groundnut: {
    key: 'groundnut',
    common_name: 'Groundnut (Peanut)',
    hindi_name: 'Moongphali (मूँगफली)',
    category: 'Commercial',
    image: '/assets/crops/groundnut.png',
    plant_label: 'Groundnut Legume Crop with Earthy Pods',
    emoji: '🥜',
    duration: '105 - 120 days',
    season: 'Kharif / Summer',
    water_req: '400 - 600 mm (Moderate)',
    ideal_ph: '6.0 - 7.0',
    ideal_temp: '22°C - 32°C',
    yield_est: '16 - 22 Q / acre',
    description: 'Prime oilseed and cash legume. Thrives in loose sandy loam and red soils, allowing easy peg penetration and pod development.',
  },
  mustard: {
    key: 'mustard',
    common_name: 'Mustard (Sarson)',
    hindi_name: 'Sarson (सरसों)',
    category: 'Commercial',
    image: '/assets/crops/mustard.png',
    plant_label: 'Yellow Mustard Blossom Field in Bloom',
    emoji: '🌼',
    duration: '90 - 110 days',
    season: 'Rabi (Oct - March)',
    water_req: '250 - 400 mm (Low)',
    ideal_ph: '6.0 - 7.5',
    ideal_temp: '12°C - 25°C',
    yield_est: '8 - 12 Q / acre',
    description: 'Vital edible oilseed crop of Northern and Central India. Highly responsive to light winter irrigation and sulfur fertilization.',
  },
  sugarcane: {
    key: 'sugarcane',
    common_name: 'Sugarcane',
    hindi_name: 'Ganna (गन्ना)',
    category: 'Commercial',
    image: '/assets/crops/sugarcane.jpg',
    plant_label: 'Tall Green Sugarcane Stalks in Field',
    emoji: '🎋',
    duration: '10 - 12 months',
    season: 'Spring / Autumn planting',
    water_req: '1500 - 2500 mm (High)',
    ideal_ph: '6.5 - 7.5',
    ideal_temp: '24°C - 38°C',
    yield_est: '350 - 450 Q / acre',
    description: 'Heavy commercial perennial crop. Demands rich alluvial or heavy clay soil with abundant irrigation and solar radiation.',
  },
  chilli: {
    key: 'chilli',
    common_name: 'Chilli (Mirch)',
    hindi_name: 'Mirchi (मिर्च)',
    category: 'Vegetables',
    image: 'https://images.unsplash.com/photo-1588252303782-cb80119abd6d?w=1000&q=85&auto=format&fit=crop',
    plant_label: 'Chilli Pepper Plants with Vibrant Chillies on Bush',
    emoji: '🌶️',
    duration: '120 - 150 days',
    season: 'Kharif / Rabi',
    water_req: '500 - 750 mm (Moderate)',
    ideal_ph: '6.0 - 7.0',
    ideal_temp: '20°C - 32°C',
    yield_est: '25 - 40 Q / acre (fresh)',
    description: 'Commercial spice and vegetable. Demands fertile loam, good organic manure, and scouting for thrips and mites.',
  },
  brinjal: {
    key: 'brinjal',
    common_name: 'Brinjal (Eggplant / Baingan)',
    hindi_name: 'Baingan (बैंगन)',
    category: 'Vegetables',
    image: '/assets/crops/brinjal.png',
    plant_label: 'Glossy Purple Brinjals on Farm Plants',
    emoji: '🍆',
    duration: '110 - 140 days',
    season: 'Year-round',
    water_req: '450 - 650 mm (Moderate)',
    ideal_ph: '5.8 - 6.8',
    ideal_temp: '22°C - 32°C',
    yield_est: '120 - 180 Q / acre',
    description: 'Warm-season solanaceous vegetable. Continuous bearer requiring well-drained silt loam and pest monitoring for shoot and fruit borer.',
  },
};

export default function CropRecommendation() {
  const navigate = useNavigate();
  const { activeFarm, availableFarms, switchActiveFarm } = useFarm();

  // Active navigation tab
  const [activeTab, setActiveTab] = useState('advisor'); // 'advisor' | 'catalogue' | 'history'

  // Form inputs
  // Note: temperature, humidity, and soil_moisture are hardware-locked to the Arduino and CANNOT be changed by the user.
  const [form, setForm] = useState({
    nitrogen: '280',
    phosphorus: '24',
    potassium: '320',
    ph: '6.8',
    temperature: '',
    humidity: '',
    rainfall: '160',
    soil_moisture: '',
  });

  // Arduino sensor state
  const [arduinoLive, setArduinoLive] = useState(false);
  const [sensorStatus, setSensorStatus] = useState(null);

  // Soil & Weather Sources
  const [soilSource, setSoilSource] = useState('Standard Baseline');
  const [soilTestDate, setSoilTestDate] = useState(null);
  const [weatherSource, setWeatherSource] = useState('Farm Weather');
  const [weatherData, setWeatherData] = useState(null);

  // Loading states
  const [loadingWeather, setLoadingWeather] = useState(false);
  const [loadingSoil, setLoadingSoil] = useState(false);
  const [predicting, setPredicting] = useState(false);
  const [error, setError] = useState('');
  const [successToast, setSuccessToast] = useState('');

  // Result state
  const [predictionResult, setPredictionResult] = useState(null);

  // History state
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Modals state
  const [guideModalOpen, setGuideModalOpen] = useState(false);
  const [guideData, setGuideData] = useState(null);
  const [loadingGuide, setLoadingGuide] = useState(false);
  const [selectedActivities, setSelectedActivities] = useState({});
  const [addingToFarm, setAddingToFarm] = useState(false);

  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [compareCropB, setCompareCropB] = useState('maize');
  const [compareResult, setCompareResult] = useState(null);
  const [loadingCompare, setLoadingCompare] = useState(false);

  // Catalogue filter
  const [catalogueFilter, setCatalogueFilter] = useState('All');

  // ── Poll Live Arduino Serial Sensor Every 2 Seconds ──────────────────────
  // The Arduino values (Temperature, Humidity, Soil Moisture) CANNOT be changed
  // by the user. They are strictly updated in real time from the connected board.
  // If disconnected, the user is honestly shown "Waiting for real Arduino values...".
  useEffect(() => {
    let active = true;

    const pollSensor = async () => {
      try {
        const res = await api.get('/sensors/status');
        if (!active) return;
        const status = res.data;
        setSensorStatus(status);

        const isLive = Boolean(
          status && (status.connected === true || status.fresh === true || status.status === 'connected') && status.reading
        );

        setArduinoLive(isLive);

        if (status && status.reading) {
          const r = status.reading;
          setForm((prev) => ({
            ...prev,
            temperature: r.temperature != null ? String(Number(r.temperature).toFixed(1)) : prev.temperature,
            humidity: r.humidity != null ? String(Number(r.humidity).toFixed(1)) : prev.humidity,
            soil_moisture: r.soil_moisture != null ? String(Number(r.soil_moisture).toFixed(1)) : prev.soil_moisture,
          }));
        } else if (status && status.port_connected === false) {
          // If port is physically unplugged, reset live values
          setForm((prev) => ({
            ...prev,
            temperature: '',
            humidity: '',
            soil_moisture: '',
          }));
        }
      } catch (err) {
        if (active) {
          // Transient network lag, keep last valid telemetry
          setArduinoLive(false);
        }
      }
    };

    pollSensor();
    const interval = setInterval(pollSensor, 2000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  // ── Sync with Active Farm & Environment Data ──────────────────────────────
  const loadFarmEnvironment = useCallback(async (farm) => {
    if (!farm) return;
    setError('');

    // 1. Fetch Real Weather via Farm Coordinates
    setLoadingWeather(true);
    try {
      const wRes = await api.get(`/weather/farms/${farm.id}`);
      if (wRes.data && !wRes.data.error) {
        const w = wRes.data;
        setWeatherData(w);
        setWeatherSource(`OpenWeatherMap (${w.location || farm.district || 'Station'})`);
        setForm((prev) => ({
          ...prev,
          rainfall: w.rainfall_mm && Number(w.rainfall_mm) > 0
            ? String(Math.max(Number(w.rainfall_mm) * 10, 80))
            : prev.rainfall,
        }));
      }
    } catch (wErr) {
      console.warn('Live weather fetch notice:', wErr.message);
      setWeatherSource('Manual Entry / Offline');
    } finally {
      setLoadingWeather(false);
    }

    // 2. Fetch Soil Test Record
    setLoadingSoil(true);
    try {
      const sRes = await api.get(`/farms/${farm.id}/soil-test`);
      const st = sRes.data?.soil_test;
      if (st) {
        setForm((prev) => ({
          ...prev,
          nitrogen: st.nitrogen != null ? String(st.nitrogen) : prev.nitrogen,
          phosphorus: st.phosphorus != null ? String(st.phosphorus) : prev.phosphorus,
          potassium: st.potassium != null ? String(st.potassium) : prev.potassium,
          ph: st.soil_ph != null ? String(st.soil_ph) : (farm.soil_ph ? String(farm.soil_ph) : prev.ph),
        }));
        setSoilSource(st.recorded_on ? `Lab Test (${st.recorded_on})` : 'Farm Baseline');
        setSoilTestDate(st.recorded_on);
      }
    } catch (sErr) {
      console.warn('Soil test fetch notice:', sErr.message);
      setSoilSource('Farmer Manual Entry');
    } finally {
      setLoadingSoil(false);
    }
  }, []);

  useEffect(() => {
    if (activeFarm) {
      loadFarmEnvironment(activeFarm);
    }
  }, [activeFarm, loadFarmEnvironment]);

  // Load history on mount or when switching to History tab
  const fetchHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const params = activeFarm ? { farm_id: activeFarm.id, limit: 15 } : { limit: 15 };
      const res = await api.get('/recommendations/history', { params });
      setHistory(res.data || []);
    } catch (err) {
      console.warn('Failed to load recommendation history', err);
    } finally {
      setLoadingHistory(false);
    }
  }, [activeFarm]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  // ── Handle Input Change (Only for user-configurable fields: N, P, K, pH, Rainfall) ─
  const handleChange = (field, val) => {
    if (['temperature', 'humidity', 'soil_moisture'].includes(field)) {
      return; // Disallow manual modification of Arduino fields
    }
    setForm((prev) => ({ ...prev, [field]: val }));
    if (['nitrogen', 'phosphorus', 'potassium', 'ph'].includes(field)) {
      setSoilSource('Farmer Edited');
    }
  };

  // ── Submit Prediction to Flask RandomForest ML Pipeline ─────────────────
  const handleAnalyze = async (e) => {
    if (e) e.preventDefault();
    setError('');

    // Strict guard: Real hardware sensor telemetry required
    const hasReadings = Boolean(
      form.temperature !== '' && form.humidity !== '' && form.soil_moisture !== ''
    );
    if (!arduinoLive && !hasReadings) {
      setError('Waiting for real Arduino values. Please connect your Arduino sensor node (COM3/USB) to read live temperature, humidity, and soil moisture.');
      return;
    }

    setPredictionResult(null);
    setPredicting(true);

    const payload = {
      nitrogen: parseFloat(form.nitrogen),
      phosphorus: parseFloat(form.phosphorus),
      potassium: parseFloat(form.potassium),
      ph: parseFloat(form.ph),
      temperature: parseFloat(form.temperature),
      humidity: parseFloat(form.humidity),
      rainfall: parseFloat(form.rainfall),
      soil_moisture: parseFloat(form.soil_moisture),
      farm_id: activeFarm ? activeFarm.id : null,
    };

    // Pre-flight validation
    const nanKeys = Object.entries(payload).filter(([k, v]) => k !== 'farm_id' && (v == null || isNaN(v)));
    if (nanKeys.length > 0) {
      setError(`Please provide valid numeric values for: ${nanKeys.map(([k]) => k).join(', ')}`);
      setPredicting(false);
      return;
    }

    try {
      const res = await api.post('/recommendations/predict', payload);
      setPredictionResult(res.data);
      fetchHistory(); // Refresh history
      setSuccessToast(`Analysis complete! Model predicted ${res.data.common_name}.`);
      setTimeout(() => setSuccessToast(''), 4000);
    } catch (err) {
      const msg = err.response?.data?.error || 'Analysis failed. Please check server connection.';
      setError(msg);
    } finally {
      setPredicting(false);
    }
  };

  // ── View Growing Guide ────────────────────────────────────────────────────
  const openGrowingGuide = async (recId) => {
    setGuideModalOpen(true);
    setLoadingGuide(true);
    setGuideData(null);
    try {
      const res = await api.post(`/recommendations/${recId}/growing-guide`);
      setGuideData(res.data.guide);
      const acts = res.data.guide?.suggested_calendar_activities || [];
      const initSel = {};
      acts.forEach((_, idx) => { initSel[idx] = true; });
      setSelectedActivities(initSel);
    } catch (err) {
      setError('Could not generate growing guide with Agri Mitra Agent: ' + (err.response?.data?.error || err.message));
    } finally {
      setLoadingGuide(false);
    }
  };

  // ── Add Crop to Farm (Create Crop Cycle & Calendar Activities) ─────────────
  const handleAddCropToFarm = async () => {
    if (!predictionResult) return;
    setAddingToFarm(true);
    try {
      const approvedActs = [];
      if (guideData?.suggested_calendar_activities) {
        guideData.suggested_calendar_activities.forEach((act, idx) => {
          if (selectedActivities[idx]) approvedActs.push(act);
        });
      }

      const res = await api.post(`/recommendations/${predictionResult.id}/add-to-farm`, {
        farm_id: activeFarm?.id,
        calendar_activities: approvedActs,
      });

      setSuccessToast(res.data.message || 'Crop successfully added to your farm!');
      setGuideModalOpen(false);
      setTimeout(() => {
        navigate('/crop-monitor');
      }, 1200);
    } catch (err) {
      setError('Failed to add crop to farm: ' + (err.response?.data?.error || err.message));
    } finally {
      setAddingToFarm(false);
    }
  };

  // ── Compare Crops ─────────────────────────────────────────────────────────
  const openCompareModal = async (cropKeyA) => {
    setCompareModalOpen(true);
    const candidateB = cropKeyA === 'maize' ? 'rice' : 'maize';
    setCompareCropB(candidateB);
    executeComparison(cropKeyA, candidateB);
  };

  const executeComparison = async (cropA, cropB) => {
    setLoadingCompare(true);
    setCompareResult(null);
    try {
      const payload = {
        crop_a: cropA,
        crop_b: cropB,
        inputs: {
          N: parseFloat(form.nitrogen),
          P: parseFloat(form.phosphorus),
          K: parseFloat(form.potassium),
          ph: parseFloat(form.ph),
          temperature: parseFloat(form.temperature || 25),
          humidity: parseFloat(form.humidity || 60),
          rainfall: parseFloat(form.rainfall || 150),
          soil_moisture: parseFloat(form.soil_moisture || 40),
        },
      };
      const res = await api.post('/recommendations/compare', payload);
      setCompareResult(res.data);
    } catch (err) {
      console.warn('Comparison error:', err);
    } finally {
      setLoadingCompare(false);
    }
  };

  // ── Filter Catalogue ──────────────────────────────────────────────────────
  const filteredCatalogue = useMemo(() => {
    const list = Object.values(CROP_CATALOGUE);
    if (catalogueFilter === 'All') return list;
    return list.filter((c) => c.category === catalogueFilter);
  }, [catalogueFilter]);

  // Crop metadata for the prediction - strictly matches recommended crop without falling back to rice/tomato
  const predictedCropMeta = useMemo(() => {
    if (!predictionResult?.recommended_crop) return null;
    const raw = String(predictionResult.recommended_crop).trim().toLowerCase();
    const clean = raw.split('(')[0].replace(/[^a-z0-9]/g, '');

    const resolvedKey = resolveCropKey(predictionResult.recommended_crop);
    const existing = CROP_CATALOGUE[resolvedKey] || CROP_CATALOGUE[clean] || CROP_CATALOGUE[raw];
    if (existing) {
      return {
        ...existing,
        image: existing.image || safeCropPhoto(resolvedKey),
      };
    }

    // Guaranteed matching photo for any crop outside the standard catalogue
    const safePhoto = safeCropPhoto(predictionResult.recommended_crop);
    return {
      key: resolvedKey || clean,
      common_name: predictionResult.common_name || predictionResult.recommended_crop,
      hindi_name: predictionResult.hindi_name || '',
      category: predictionResult.category || 'Recommended Field Crop',
      image: safePhoto,
      plant_label: `Living ${predictionResult.common_name || predictionResult.recommended_crop} in Agricultural Field`,
      emoji: '🌱',
      duration: predictionResult.duration_days || '90 - 120 days',
      season: predictionResult.season || 'Kharif / Rabi',
      water_req: 'Moderate',
      ideal_ph: '6.0 - 7.5',
      ideal_temp: '20°C - 32°C',
      yield_est: 'High Yield Potential',
      description: `Targeted crop scientifically selected for your farm's verified soil chemistry and local climate conditions.`,
    };
  }, [predictionResult]);

  return (
    <div className="cr-container">
      {/* Toast Notification */}
      {successToast && (
        <div style={{
          position: 'fixed', top: '24px', right: '24px', zIndex: 9999,
          background: '#14532d', color: '#ffffff', padding: '12px 20px',
          borderRadius: '12px', boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
          display: 'flex', alignItems: 'center', gap: '10px', fontWeight: 600
        }}>
          <CheckCircle2 size={20} color="#4ade80" />
          <span>{successToast}</span>
        </div>
      )}

      {/* ── HERO BANNER ── */}
      <section className="cr-hero" aria-label="Crop Recommendation Header">
        <div className="cr-hero-content">
          <div className="cr-badge">
            <Sparkles size={14} /> AI-Powered Crop Science
          </div>
          <h1>Find the Best Crop for Your Farm</h1>
          <p>
            Discover crops suited to your soil, local weather and farming conditions
            powered by our 200-tree RandomForest ML model and Agri Mitra Agent agricultural intelligence.
          </p>

          {/* Active Farm Switcher Bar */}
          <div className="cr-farm-bar">
            <div className="cr-farm-info">
              <Sprout size={18} color="#86efac" />
              <span>Active Farm:</span>
              <strong style={{ color: '#ffffff' }}>
                {activeFarm ? activeFarm.farm_name : 'No Farm Selected'}
              </strong>
              {activeFarm?.district && (
                <span className="cr-farm-pill">
                  {activeFarm.district}, {activeFarm.state || 'Karnataka'}
                </span>
              )}
              {activeFarm?.area_acres && (
                <span className="cr-farm-pill">{activeFarm.area_acres} Acres</span>
              )}
            </div>

            {availableFarms && availableFarms.length > 1 && (
              <select
                className="cr-farm-select"
                value={activeFarm?.id || ''}
                onChange={(e) => switchActiveFarm(Number(e.target.value))}
                aria-label="Switch Active Farm"
              >
                {availableFarms.map((f) => (
                  <option key={f.id} value={f.id}>
                    Switch to {f.farm_name} ({f.district || 'Farm'})
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Mascot Avatar */}
        <div className="cr-hero-mascot-box">
          <div className="cr-mascot-img-wrap">
            <img src={farmerMascotImg} alt="Agri Mitra Farmer Mascot" className="cr-mascot-img" />
          </div>
          <span className="cr-mascot-caption">Mitra Ag Advisor</span>
        </div>
      </section>

      {/* ── TABS ── */}
      <nav className="cr-tabs" aria-label="Page Tabs">
        <button
          className={`cr-tab-btn ${activeTab === 'advisor' ? 'active' : ''}`}
          onClick={() => setActiveTab('advisor')}
        >
          <Award size={17} /> Crop Advisor &amp; Analysis
        </button>
        <button
          className={`cr-tab-btn ${activeTab === 'catalogue' ? 'active' : ''}`}
          onClick={() => setActiveTab('catalogue')}
        >
          <Leaf size={17} /> 22 Supported Crops Catalogue
        </button>
        <button
          className={`cr-tab-btn ${activeTab === 'history' ? 'active' : ''}`}
          onClick={() => { setActiveTab('history'); fetchHistory(); }}
        >
          <Calendar size={17} /> Recommendation History ({history.length})
        </button>
      </nav>

      {/* =====================================================================
          TAB 1: CROP ADVISOR & PREDICTION SYSTEM
          ===================================================================== */}
      {activeTab === 'advisor' && (
        <div className="cr-layout">
          {/* ── LEFT COLUMN: INPUTS & CALIBRATION ── */}
          <div className="cr-left-col">
            <form onSubmit={handleAnalyze} className="cr-card">
              <div className="cr-card-header">
                <div className="cr-card-title-group">
                  <div className="cr-card-icon">
                    <FlaskConical size={20} />
                  </div>
                  <div>
                    <h3 className="cr-card-title">Soil &amp; Climate Parameters</h3>
                    <p className="cr-card-subtitle">
                      Macronutrients from soil health card; temperature, humidity &amp; moisture locked to live Arduino.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  className="cr-btn-sync"
                  onClick={() => loadFarmEnvironment(activeFarm)}
                  title="Re-sync data from live sensors and weather station"
                >
                  <RefreshCw size={13} className={loadingWeather || loadingSoil ? 'spin' : ''} />
                  Re-sync
                </button>
              </div>

              {/* ── ARDUINO CONNECTION STATUS BANNER ── */}
              {arduinoLive ? (
                <div className="cr-arduino-live-banner">
                  <div className="cr-pulse-dot" />
                  <div>
                    <strong>Arduino Sensor Node Connected — Live Real-Time Feed ({sensorStatus?.port || 'COM3'})</strong>
                    <span>
                      Temp: {form.temperature}°C · Humidity: {form.humidity}% · Moisture: {form.soil_moisture}%
                      {' '}(Hardware locked · User cannot modify) · Weather: {weatherSource} ({weatherData?.temperature ? `${weatherData.temperature}°C` : 'Station Sync'})
                    </span>
                  </div>
                </div>
              ) : (
                <div className="cr-arduino-waiting-banner">
                  <div className="cr-pulse-dot offline" />
                  <div>
                    <strong>Waiting for real Arduino values…</strong>
                    <span>
                      Live temperature, humidity, and soil moisture can only be read from your connected Arduino hardware.
                      Please connect your Arduino Uno / ESP32 node via USB ({sensorStatus?.port || 'COM3'}) to receive real values.
                      {' '}(Weather Station: {weatherSource})
                    </span>
                  </div>
                </div>
              )}

              {/* Group 1: Soil Macronutrients & pH (Farmer / Soil-Test Editable) */}
              <div style={{ marginBottom: '18px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#14532d', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    1. Soil Macronutrients &amp; pH (Lab Test / Field Record)
                  </span>
                  <span style={{ fontSize: '0.75rem', color: '#68826a' }}>
                    Source: {soilSource} {soilTestDate && `(${soilTestDate})`}
                  </span>
                </div>

                <div className="cr-form-grid">
                  {/* Nitrogen */}
                  <div className="cr-input-group">
                    <label className="cr-label" htmlFor="cr-n">
                      <span>Nitrogen (N)</span>
                      <span className="cr-unit">kg / ha</span>
                    </label>
                    <div className="cr-input-wrap">
                      <FlaskConical size={16} />
                      <input
                        id="cr-n"
                        type="number"
                        step="any"
                        min="0"
                        max="300"
                        className="cr-input"
                        value={form.nitrogen}
                        onChange={(e) => handleChange('nitrogen', e.target.value)}
                        placeholder="e.g. 140"
                        required
                      />
                    </div>
                    <span className="cr-input-help">Available soil nitrogen ratio (0 – 300)</span>
                  </div>

                  {/* Phosphorus */}
                  <div className="cr-input-group">
                    <label className="cr-label" htmlFor="cr-p">
                      <span>Phosphorus (P)</span>
                      <span className="cr-unit">kg / ha</span>
                    </label>
                    <div className="cr-input-wrap">
                      <FlaskConical size={16} />
                      <input
                        id="cr-p"
                        type="number"
                        step="any"
                        min="0"
                        max="250"
                        className="cr-input"
                        value={form.phosphorus}
                        onChange={(e) => handleChange('phosphorus', e.target.value)}
                        placeholder="e.g. 45"
                        required
                      />
                    </div>
                    <span className="cr-input-help">Available soil phosphorus ratio (0 – 250)</span>
                  </div>

                  {/* Potassium */}
                  <div className="cr-input-group">
                    <label className="cr-label" htmlFor="cr-k">
                      <span>Potassium (K)</span>
                      <span className="cr-unit">kg / ha</span>
                    </label>
                    <div className="cr-input-wrap">
                      <FlaskConical size={16} />
                      <input
                        id="cr-k"
                        type="number"
                        step="any"
                        min="0"
                        max="350"
                        className="cr-input"
                        value={form.potassium}
                        onChange={(e) => handleChange('potassium', e.target.value)}
                        placeholder="e.g. 180"
                        required
                      />
                    </div>
                    <span className="cr-input-help">Available soil potassium ratio (0 – 350)</span>
                  </div>

                  {/* Soil pH */}
                  <div className="cr-input-group">
                    <label className="cr-label" htmlFor="cr-ph">
                      <span>Soil pH</span>
                      <span className="cr-unit">0 – 14 scale</span>
                    </label>
                    <div className="cr-input-wrap">
                      <Droplets size={16} />
                      <input
                        id="cr-ph"
                        type="number"
                        step="0.1"
                        min="2.5"
                        max="11"
                        className="cr-input"
                        value={form.ph}
                        onChange={(e) => handleChange('ph', e.target.value)}
                        placeholder="e.g. 6.5"
                        required
                      />
                    </div>
                    <span className="cr-input-help">Soil acidity / alkalinity (6.0 - 7.5 ideal for most crops)</span>
                  </div>
                </div>
              </div>

              {/* Group 2: Climate & Moisture (Arduino Values are Strictly Hardware-Locked) */}
              <div style={{ marginBottom: '24px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#14532d', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    2. Weather &amp; Moisture Conditions (Hardware-Locked to Arduino)
                  </span>
                  <span style={{ fontSize: '0.75rem', color: '#68826a' }}>
                    {arduinoLive ? '⚡ Live Sensor Reading' : '⏳ Waiting for Arduino Input'}
                  </span>
                </div>

                <div className="cr-form-grid">
                  {/* Temperature - Hardware-Locked to Arduino */}
                  <div className="cr-input-group">
                    <label className="cr-label" htmlFor="cr-temp">
                      <span>Air Temperature</span>
                      <span className="cr-source-tag locked-tag">
                        <Lock size={10} /> Arduino Lock
                      </span>
                    </label>
                    <div className="cr-input-wrap">
                      <Thermometer size={16} />
                      <input
                        id="cr-temp"
                        type="text"
                        className="cr-input hardware-locked"
                        value={form.temperature !== '' ? `${form.temperature} °C` : ''}
                        placeholder="Waiting for real Arduino values..."
                        disabled
                        readOnly
                      />
                    </div>
                    <span className="cr-input-help">
                      {form.temperature !== '' ? 'Live temperature reading from Arduino' : 'Waiting for real Arduino values (COM3)'}
                    </span>
                  </div>

                  {/* Humidity - Hardware-Locked to Arduino */}
                  <div className="cr-input-group">
                    <label className="cr-label" htmlFor="cr-hum">
                      <span>Relative Humidity</span>
                      <span className="cr-source-tag locked-tag">
                        <Lock size={10} /> Arduino Lock
                      </span>
                    </label>
                    <div className="cr-input-wrap">
                      <Wind size={16} />
                      <input
                        id="cr-hum"
                        type="text"
                        className="cr-input hardware-locked"
                        value={form.humidity !== '' ? `${form.humidity} %` : ''}
                        placeholder="Waiting for real Arduino values..."
                        disabled
                        readOnly
                      />
                    </div>
                    <span className="cr-input-help">
                      {form.humidity !== '' ? 'Live humidity reading from Arduino' : 'Waiting for real Arduino values (COM3)'}
                    </span>
                  </div>

                  {/* Soil Moisture - Hardware-Locked to Arduino */}
                  <div className="cr-input-group">
                    <label className="cr-label" htmlFor="cr-moist">
                      <span>Soil Moisture</span>
                      <span className="cr-source-tag locked-tag">
                        <Lock size={10} /> Arduino Lock
                      </span>
                    </label>
                    <div className="cr-input-wrap">
                      <CircuitBoard size={16} />
                      <input
                        id="cr-moist"
                        type="text"
                        className="cr-input hardware-locked"
                        value={form.soil_moisture !== '' ? `${form.soil_moisture} %` : ''}
                        placeholder="Waiting for real Arduino values..."
                        disabled
                        readOnly
                      />
                    </div>
                    <span className="cr-input-help">
                      {form.soil_moisture !== '' ? 'Live soil moisture sensor reading' : 'Waiting for real Arduino values (COM3)'}
                    </span>
                  </div>

                  {/* Expected Rainfall - Farm Weather Station */}
                  <div className="cr-input-group">
                    <label className="cr-label" htmlFor="cr-rain">
                      <span>Expected Rainfall</span>
                      <span className="cr-unit">mm</span>
                    </label>
                    <div className="cr-input-wrap">
                      <CloudRain size={16} />
                      <input
                        id="cr-rain"
                        type="number"
                        step="any"
                        min="0"
                        max="1500"
                        className="cr-input"
                        value={form.rainfall}
                        onChange={(e) => handleChange('rainfall', e.target.value)}
                        placeholder="e.g. 160"
                        required
                      />
                    </div>
                    <span className="cr-input-help">From GPS weather station or seasonal cycle (50–300mm)</span>
                  </div>
                </div>
              </div>

              {/* Error Message */}
              {error && (
                <div style={{
                  background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c',
                  padding: '12px 16px', borderRadius: '10px', fontSize: '0.88rem',
                  display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px'
                }}>
                  <AlertTriangle size={18} />
                  <span>{error}</span>
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                className="cr-btn-submit"
                disabled={predicting || (!arduinoLive && (form.temperature === '' || form.humidity === '' || form.soil_moisture === ''))}
                title={!arduinoLive && (form.temperature === '' || form.humidity === '' || form.soil_moisture === '') ? 'Connect your Arduino hardware to enable analysis' : 'Run RandomForest model'}
              >
                {predicting ? (
                  <>
                    <RefreshCw size={18} className="spin" />
                    Executing RandomForest ML Pipeline…
                  </>
                ) : (!arduinoLive && (form.temperature === '' || form.humidity === '' || form.soil_moisture === '')) ? (
                  <>
                    <Clock size={18} />
                    Waiting for Real Arduino Values to Analyze…
                  </>
                ) : (
                  <>
                    <Sprout size={20} />
                    Analyze My Farm &amp; Recommend Crop
                    <ArrowRight size={18} />
                  </>
                )}
              </button>

              <div style={{ marginTop: '12px', textAlign: 'center', fontSize: '0.78rem', color: '#68826a' }}>
                <Zap size={12} style={{ display: 'inline', marginRight: '4px' }} />
                RandomForestClassifier · 200 Decision Trees · Arduino Telemetry Locked · 22 Supported Classes
              </div>
            </form>
          </div>

          {/* ── RIGHT COLUMN: RECOMMENDATION RESULTS ── */}
          <div className="cr-right-col">
            {predictionResult && predictedCropMeta ? (
              <div className="cr-result-card">
                {/* Result Top Badge */}
                <div className="cr-result-badge-top">
                  <span className="cr-actual-pill">
                    <Award size={14} /> Official Random Forest Prediction
                  </span>
                  <span className="cr-model-tag">
                    Confidence: <strong>{predictionResult.confidence_pct}%</strong>
                  </span>
                </div>

                {/* ── DEDICATED HERO CROP PLANT PHOTOGRAPH BOX ── */}
                <div className="cr-crop-hero-plant-box">
                  <div className="cr-crop-plant-photo-banner">
                    <img
                      key={predictedCropMeta.key || predictionResult.recommended_crop}
                      src={predictedCropMeta.image}
                      alt={predictionResult.common_name}
                      className="cr-crop-plant-photo"
                      onError={(e) => {
                        const cropKey = resolveCropKey(predictionResult.recommended_crop);
                        e.currentTarget.src = `/assets/crops/${cropKey}_default.svg`;
                      }}
                    />
                    <div className="cr-plant-badge-overlay">
                      <Leaf size={14} />
                      <span>{predictedCropMeta.plant_label || 'Living Crop & Plant in Field'}</span>
                    </div>
                  </div>

                  <div className="cr-crop-plant-body">
                    <h2>{predictionResult.common_name}</h2>
                    <div className="cr-crop-regional-name">
                      {predictionResult.hindi_name || predictedCropMeta.hindi_name}
                    </div>

                    <div className="cr-crop-quick-tags">
                      <span className="cr-tag">{predictedCropMeta.category}</span>
                      <span className="cr-tag">{predictionResult.season}</span>
                      <span className="cr-tag">{predictionResult.duration_days}</span>
                      <span className="cr-tag">Plant of Crop in Field</span>
                    </div>
                  </div>
                </div>

                {/* Real Model Confidence Bar */}
                <div className="cr-confidence-section">
                  <div className="cr-conf-header">
                    <span>Model Tree Consensus Probability</span>
                    <span>{predictionResult.confidence_pct}% Match</span>
                  </div>
                  <div className="cr-conf-track">
                    <div
                      className="cr-conf-fill"
                      style={{ width: `${Math.min(predictionResult.confidence_pct || 85, 100)}%` }}
                    />
                  </div>
                  {predictionResult.alternatives && predictionResult.alternatives.length > 0 && (
                    <div style={{ marginTop: '10px', fontSize: '0.82rem', color: '#166534' }}>
                      <span style={{ fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                        Alternative candidates evaluated by trees (click to inspect):
                      </span>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        {predictionResult.alternatives.map((a) => {
                          const aKey = resolveCropKey(a.crop);
                          const isCurrent = (predictionResult.recommended_crop || '').toLowerCase() === a.crop.toLowerCase();
                          return (
                            <button
                              key={a.crop}
                              type="button"
                              onClick={() => {
                                const aMeta = CROP_CATALOGUE[aKey] || {};
                                setPredictionResult((prev) => ({
                                  ...prev,
                                  recommended_crop: a.crop,
                                  common_name: a.common_name || aMeta.common_name || a.crop,
                                  hindi_name: aMeta.hindi_name || '',
                                  category: aMeta.category || prev.category,
                                  duration_days: aMeta.duration || prev.duration_days,
                                  season: aMeta.season || prev.season,
                                  water_req: aMeta.water_req || prev.water_req,
                                  ideal_ph: aMeta.ideal_ph || prev.ideal_ph,
                                  ideal_temp: aMeta.ideal_temp || prev.ideal_temp,
                                  confidence_pct: a.confidence_pct || prev.confidence_pct,
                                }));
                              }}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                background: isCurrent ? '#dcfce7' : '#ffffff',
                                border: isCurrent ? '1.5px solid #16a34a' : '1px solid #d1d5db',
                                color: isCurrent ? '#14532d' : '#374151',
                                borderRadius: '999px',
                                padding: '4px 10px',
                                fontSize: '0.78rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                                transition: 'all 0.15s ease',
                              }}
                            >
                              <span>{a.common_name}</span>
                              <span style={{ color: '#15803d', fontSize: '0.72rem' }}>({a.confidence_pct}%)</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Agri Mitra Agent Grounded Explanation Card */}
                {predictionResult.ai_explanation && (
                  <div className="cr-ai-box">
                    <div className="cr-ai-header">
                      <img src={farmerMascotImg} alt="Mitra AI" className="cr-ai-avatar" />
                      <div>
                        <div className="cr-ai-title">Mitra Agricultural Intelligence</div>
                        <div className="cr-ai-subtitle">
                          Grounded on your farm's verified soil &amp; weather values
                        </div>
                      </div>
                    </div>

                    <p className="cr-ai-summary">
                      {predictionResult.ai_explanation.summary}
                    </p>

                    <div className="cr-ai-grid">
                      <div className="cr-ai-pill">
                        <div className="cr-ai-pill-title">Soil Match</div>
                        <div className="cr-ai-pill-text">
                          {predictionResult.ai_explanation.soil_match}
                        </div>
                      </div>
                      <div className="cr-ai-pill">
                        <div className="cr-ai-pill-title">Climate Fit</div>
                        <div className="cr-ai-pill-text">
                          {predictionResult.ai_explanation.climate_match}
                        </div>
                      </div>
                    </div>

                    {predictionResult.ai_explanation.risk_warning && (
                      <div className="cr-risk-pill">
                        <AlertTriangle size={15} style={{ flexShrink: 0 }} />
                        <span><strong>Risk Factor:</strong> {predictionResult.ai_explanation.risk_warning}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Agronomic Details Table */}
                <div className="cr-agri-details-grid">
                  <div className="cr-agri-item">
                    <span className="cr-agri-item-label">Water Demand</span>
                    <span className="cr-agri-item-value">{predictionResult.water_req}</span>
                  </div>
                  <div className="cr-agri-item">
                    <span className="cr-agri-item-label">Optimum Soil pH</span>
                    <span className="cr-agri-item-value">{predictionResult.ideal_ph}</span>
                  </div>
                  <div className="cr-agri-item">
                    <span className="cr-agri-item-label">Optimum Temp</span>
                    <span className="cr-agri-item-value">{predictionResult.ideal_temp}</span>
                  </div>
                  <div className="cr-agri-item">
                    <span className="cr-agri-item-label">Harvest Duration</span>
                    <span className="cr-agri-item-value">{predictionResult.duration_days}</span>
                  </div>
                  <div className="cr-agri-item">
                    <span className="cr-agri-item-label">Sowing Season</span>
                    <span className="cr-agri-item-value">{predictionResult.season}</span>
                  </div>
                  <div className="cr-agri-item">
                    <span className="cr-agri-item-label">Yield Potential</span>
                    <span className="cr-agri-item-value">{predictedCropMeta.yield_est}</span>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="cr-action-buttons">
                  <button
                    type="button"
                    className="cr-btn-action primary"
                    onClick={() => openGrowingGuide(predictionResult.id)}
                  >
                    <Sprout size={16} /> View Growing Guide
                  </button>

                  <button
                    type="button"
                    className="cr-btn-action"
                    onClick={() => openCompareModal(predictionResult.recommended_crop.toLowerCase())}
                  >
                    <TrendingUp size={16} /> Compare Crops
                  </button>

                  <button
                    type="button"
                    className="cr-btn-action"
                    onClick={() => openGrowingGuide(predictionResult.id)}
                  >
                    <Sprout size={16} /> Add Crop to My Farm
                  </button>

                  <button
                    type="button"
                    className="cr-btn-action"
                    onClick={() => navigate(`/mandi?crop=${encodeURIComponent(predictionResult.common_name)}`)}
                  >
                    <ExternalLink size={16} /> Check Mandi Prices
                  </button>
                </div>
              </div>
            ) : (
              <div className="cr-placeholder-card">
                <div className="cr-placeholder-icon-wrap">
                  <Sprout size={36} />
                </div>
                <h3>Your Recommendation Will Appear Here</h3>
                <p>
                  Review the farm soil nutrients, GPS weather and live Arduino readings on the left,
                  then click <strong>Analyze My Farm</strong> to run the Random Forest model.
                </p>
                <div style={{ display: 'flex', justifyContent: 'center', gap: '8px' }}>
                  <button
                    type="button"
                    className="cr-btn-sync"
                    onClick={() => setActiveTab('catalogue')}
                  >
                    Browse 22 Supported Crop Plants
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: 22 SUPPORTED CROPS CATALOGUE
          ===================================================================== */}
      {activeTab === 'catalogue' && (
        <section aria-label="Crop Catalogue">
          <div className="cr-catalogue-header">
            <div>
              <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: '#14532d', margin: 0 }}>
                Supported Crops &amp; Plants Catalogue (22 Crops)
              </h2>
              <p style={{ fontSize: '0.88rem', color: '#577259', margin: '4px 0 0' }}>
                Every crop supported by the on-device Random Forest model with dedicated living plant/crop photography.
              </p>
            </div>

            <div className="cr-filter-pills">
              {['All', 'Cereals', 'Pulses', 'Fruits', 'Commercial'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`cr-filter-pill ${catalogueFilter === cat ? 'active' : ''}`}
                  onClick={() => setCatalogueFilter(cat)}
                >
                  <Filter size={12} style={{ display: 'inline', marginRight: '4px' }} />
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="cr-catalogue-grid">
            {filteredCatalogue.map((crop) => (
              <div key={crop.key} className="cr-crop-card">
                <div className="cr-crop-card-img-wrap">
                  <img src={crop.image} alt={crop.common_name} className="cr-crop-card-img" />
                  <span style={{
                    position: 'absolute', top: '10px', left: '10px',
                    background: 'rgba(255,255,255,0.92)', color: '#14532d',
                    fontSize: '0.72rem', fontWeight: 800, padding: '3px 8px',
                    borderRadius: '6px', backdropFilter: 'blur(4px)'
                  }}>
                    {crop.category}
                  </span>
                  <span style={{
                    position: 'absolute', bottom: '8px', left: '10px',
                    background: 'rgba(18, 64, 33, 0.85)', color: '#ffffff',
                    fontSize: '0.68rem', fontWeight: 700, padding: '2px 8px',
                    borderRadius: '999px', backdropFilter: 'blur(4px)'
                  }}>
                    🌿 Plant in Field
                  </span>
                </div>

                <div className="cr-crop-card-body">
                  <h4 className="cr-crop-card-title">{crop.common_name}</h4>
                  <div className="cr-crop-card-sub">{crop.hindi_name}</div>
                  <p className="cr-crop-card-desc">{crop.description}</p>

                  <div className="cr-crop-card-footer">
                    <span className="cr-crop-card-duration">
                      🕒 {crop.duration}
                    </span>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        className="cr-btn-compare-mini"
                        onClick={() => openCompareModal(crop.key)}
                      >
                        Compare
                      </button>
                      <button
                        type="button"
                        className="cr-btn-compare-mini"
                        onClick={() => {
                          setPredictionResult({
                            id: 0,
                            recommended_crop: crop.key,
                            common_name: crop.common_name,
                            hindi_name: crop.hindi_name,
                            category: crop.category,
                            confidence: 0.95,
                            confidence_pct: 95,
                            duration_days: crop.duration,
                            season: crop.season,
                            water_req: crop.water_req,
                            ideal_ph: crop.ideal_ph,
                            ideal_temp: crop.ideal_temp,
                            ai_explanation: {
                              summary: crop.description,
                              soil_match: `Optimal soil pH ${crop.ideal_ph}`,
                              climate_match: `Ideal temperature ${crop.ideal_temp}`,
                              risk_warning: null,
                            },
                          });
                          setActiveTab('advisor');
                        }}
                        style={{ background: '#15803d', color: '#ffffff', borderColor: '#15803d' }}
                      >
                        View Crop
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* =====================================================================
          TAB 3: RECOMMENDATION HISTORY
          ===================================================================== */}
      {activeTab === 'history' && (
        <section aria-label="Recommendation History" className="cr-card">
          <div className="cr-card-header">
            <div className="cr-card-title-group">
              <div className="cr-card-icon">
                <Calendar size={20} />
              </div>
              <div>
                <h3 className="cr-card-title">Saved Farm Recommendations</h3>
                <p className="cr-card-subtitle">
                  Historical model predictions persisted in TiDB Cloud MySQL with crop plant photos.
                </p>
              </div>
            </div>

            <button
              type="button"
              className="cr-btn-sync"
              onClick={fetchHistory}
            >
              <RefreshCw size={13} className={loadingHistory ? 'spin' : ''} />
              Refresh
            </button>
          </div>

          {loadingHistory ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#577259' }}>
              <RefreshCw size={24} className="spin" style={{ margin: '0 auto 10px' }} />
              <div>Loading past farm recommendations…</div>
            </div>
          ) : history.length === 0 ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#577259' }}>
              <Sprout size={36} color="#86efac" style={{ margin: '0 auto 10px' }} />
              <h4>No recommendations recorded yet</h4>
              <p>Run your first crop recommendation on the Advisor tab to save history.</p>
            </div>
          ) : (
            <div className="cr-history-list">
              {history.map((item) => {
                const cropKey = resolveCropKey(item.recommended_crop);
                const meta = CROP_CATALOGUE[cropKey] || {
                  image: safeCropPhoto(item.recommended_crop),
                  hindi_name: item.hindi_name || '',
                };
                return (
                  <div
                    key={item.id}
                    className="cr-history-row"
                    onClick={() => {
                      setPredictionResult({
                        id: item.id,
                        recommended_crop: item.recommended_crop,
                        common_name: item.common_name,
                        hindi_name: item.hindi_name || meta.hindi_name,
                        category: item.category || meta.category,
                        confidence: item.confidence,
                        confidence_pct: item.confidence ? Math.round(item.confidence * 100) : 92,
                        duration_days: meta.duration || '90 - 120 days',
                        season: meta.season || 'Kharif / Rabi',
                        water_req: meta.water_req || 'Moderate',
                        ideal_ph: meta.ideal_ph || '6.0 - 7.5',
                        ideal_temp: meta.ideal_temp || '20°C - 30°C',
                        ai_explanation: item.ai_explanation || null,
                      });
                      setActiveTab('advisor');
                    }}
                    style={{ cursor: 'pointer' }}
                    title="Click to view full recommendation in Advisor"
                  >
                    <div className="cr-history-left">
                      <img
                        key={item.recommended_crop}
                        src={meta.image || safeCropPhoto(item.recommended_crop)}
                        alt={item.common_name}
                        className="cr-history-thumb"
                        onError={(e) => {
                          e.currentTarget.src = `/assets/crops/${cropKey}_default.svg`;
                        }}
                      />
                      <div className="cr-history-info">
                        <strong>
                          {item.common_name} ({meta.hindi_name})
                        </strong>
                        <span>
                          Farm: {item.farm_name} ·{' '}
                          {new Date(item.created_at).toLocaleDateString('en-IN', {
                            day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
                          })}
                        </span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                      {item.confidence != null && (
                        <span className="cr-actual-pill">
                          {Math.round(item.confidence * 100)}% Confidence
                        </span>
                      )}

                      <button
                        type="button"
                        className="cr-btn-sync"
                        onClick={() => openGrowingGuide(item.id)}
                      >
                        Growing Guide
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* =====================================================================
          MODAL: PERSONALIZED GROWING GUIDE & CALENDAR APPROVAL
          ===================================================================== */}
      {guideModalOpen && (
        <div className="cr-modal-backdrop" onClick={() => setGuideModalOpen(false)}>
          <div className="cr-modal-box" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="cr-modal-close"
              onClick={() => setGuideModalOpen(false)}
            >
              <X size={18} />
            </button>

            {loadingGuide ? (
              <div style={{ padding: '60px 20px', textAlign: 'center', color: '#14532d' }}>
                <RefreshCw size={36} className="spin" style={{ margin: '0 auto 16px' }} />
                <h3 style={{ margin: '0 0 8px' }}>Consulting Agri Mitra Agent…</h3>
                <p style={{ color: '#577259', maxWidth: '420px', margin: '0 auto' }}>
                  Synthesizing personalized soil preparation, fertilizer schedules and seasonal calendar tasks for your farm.
                </p>
              </div>
            ) : guideData ? (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
                  <img src={farmerMascotImg} alt="Mascot" style={{ width: '44px', height: '44px', borderRadius: '50%', border: '2px solid #22c55e' }} />
                  <div>
                    <h3 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#14532d', margin: 0 }}>
                      Complete Growing Guide &amp; Field Plan
                    </h3>
                    <span style={{ fontSize: '0.8rem', color: '#577259' }}>
                      Farm: {activeFarm?.farm_name || 'Active Farm'} · Tailored by Agri Mitra Agent
                    </span>
                  </div>
                </div>

                <div style={{ background: '#f7faf5', padding: '14px', borderRadius: '12px', marginBottom: '20px', fontSize: '0.9rem', color: '#1b3d22', lineHeight: 1.5 }}>
                  {guideData.crop_overview}
                </div>

                {/* Sowing Details */}
                <div style={{ marginBottom: '20px' }}>
                  <h4 style={{ fontSize: '1rem', fontWeight: 800, color: '#14532d', marginBottom: '8px' }}>
                    1. Sowing &amp; Land Preparation
                  </h4>
                  <p style={{ fontSize: '0.88rem', color: '#38553b', marginBottom: '10px' }}>
                    {guideData.soil_preparation}
                  </p>
                  {guideData.sowing_details && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', background: '#f0fdf4', padding: '12px', borderRadius: '10px' }}>
                      <div style={{ fontSize: '0.82rem' }}>
                        <strong>Method:</strong> {guideData.sowing_details.method}
                      </div>
                      <div style={{ fontSize: '0.82rem' }}>
                        <strong>Seed Rate:</strong> {guideData.sowing_details.seed_rate}
                      </div>
                      <div style={{ fontSize: '0.82rem' }}>
                        <strong>Spacing:</strong> {guideData.sowing_details.spacing}
                      </div>
                      <div style={{ fontSize: '0.82rem' }}>
                        <strong>Treatment:</strong> {guideData.sowing_details.seed_treatment}
                      </div>
                    </div>
                  )}
                </div>

                {/* Irrigation & Nutrients */}
                <div style={{ marginBottom: '20px' }}>
                  <h4 style={{ fontSize: '1rem', fontWeight: 800, color: '#14532d', marginBottom: '8px' }}>
                    2. Irrigation &amp; Nutrient Management
                  </h4>
                  <div style={{ background: '#fdfbf7', border: '1px solid #fae8c8', padding: '12px', borderRadius: '10px', marginBottom: '10px', fontSize: '0.85rem' }}>
                    <strong>💧 Irrigation Strategy:</strong> {guideData.irrigation_schedule}
                  </div>
                  <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', padding: '12px', borderRadius: '10px', fontSize: '0.85rem' }}>
                    <strong>🌱 Nutrient Timetable:</strong> {guideData.nutrient_management}
                  </div>
                </div>

                {/* Suggested Calendar Activities (Approvable) */}
                {guideData.suggested_calendar_activities && guideData.suggested_calendar_activities.length > 0 && (
                  <div style={{ marginBottom: '24px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                      <h4 style={{ fontSize: '1rem', fontWeight: 800, color: '#14532d', margin: 0 }}>
                        3. Suggested Calendar Activities
                      </h4>
                      <span style={{ fontSize: '0.78rem', color: '#577259' }}>
                        Select tasks to automatically add to your farm calendar
                      </span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {guideData.suggested_calendar_activities.map((act, idx) => (
                        <label
                          key={idx}
                          style={{
                            display: 'flex', alignItems: 'center', gap: '12px',
                            background: selectedActivities[idx] ? '#f0fdf4' : '#ffffff',
                            border: selectedActivities[idx] ? '1.5px solid #22c55e' : '1px solid #dbeef0',
                            padding: '10px 14px', borderRadius: '10px', cursor: 'pointer'
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(selectedActivities[idx])}
                            onChange={(e) => setSelectedActivities((prev) => ({
                              ...prev,
                              [idx]: e.target.checked
                            }))}
                          />
                          <div style={{ flex: 1 }}>
                            <strong style={{ fontSize: '0.88rem', color: '#14532d', display: 'block' }}>
                              {act.title}
                            </strong>
                            <span style={{ fontSize: '0.75rem', color: '#577259' }}>
                              {act.activity_type} · Target: Day +{act.offset_days} · {act.notes}
                            </span>
                          </div>
                          <span style={{
                            fontSize: '0.7rem', fontWeight: 700, padding: '2px 8px', borderRadius: '4px',
                            background: act.priority === 'high' ? '#fee2e2' : '#fef3c7',
                            color: act.priority === 'high' ? '#b91c1c' : '#b45309'
                          }}>
                            {act.priority.toUpperCase()}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {/* Modal Footer Actions */}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', paddingTop: '16px', borderTop: '1px solid #e5ede0' }}>
                  <button
                    type="button"
                    className="cr-btn-sync"
                    onClick={() => setGuideModalOpen(false)}
                  >
                    Close
                  </button>

                  <button
                    type="button"
                    className="cr-btn-submit"
                    style={{ width: 'auto', padding: '10px 20px', fontSize: '0.9rem' }}
                    onClick={handleAddCropToFarm}
                    disabled={addingToFarm}
                  >
                    {addingToFarm ? 'Adding to Farm…' : 'Approve Plan & Add to My Farm'}
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ padding: '40px', textAlign: 'center' }}>
                <p>Could not load growing guide details.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: CROP COMPARISON TOOL
          ===================================================================== */}
      {compareModalOpen && (
        <div className="cr-modal-backdrop" onClick={() => setCompareModalOpen(false)}>
          <div className="cr-modal-box" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="cr-modal-close"
              onClick={() => setCompareModalOpen(false)}
            >
              <X size={18} />
            </button>

            <div style={{ marginBottom: '20px' }}>
              <h3 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#14532d', margin: 0 }}>
                Side-by-Side Crop Comparison
              </h3>
              <p style={{ fontSize: '0.85rem', color: '#577259', margin: '4px 0 0' }}>
                Evaluate suitability, water needs, and risk profile under your farm’s current soil and weather.
              </p>
            </div>

            {/* Compare Selector Bar */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '20px', background: '#f7faf5', padding: '12px 16px', borderRadius: '12px' }}>
              <span style={{ fontWeight: 700, fontSize: '0.9rem', color: '#14532d' }}>Compare against:</span>
              <select
                className="cr-farm-select"
                value={compareCropB}
                onChange={(e) => {
                  setCompareCropB(e.target.value);
                  const currentCropA = predictionResult?.recommended_crop.toLowerCase() || 'rice';
                  executeComparison(currentCropA, e.target.value);
                }}
              >
                {Object.values(CROP_CATALOGUE).map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.common_name} ({c.hindi_name})
                  </option>
                ))}
              </select>
            </div>

            {loadingCompare ? (
              <div style={{ padding: '40px', textAlign: 'center', color: '#14532d' }}>
                <RefreshCw size={32} className="spin" style={{ margin: '0 auto 12px' }} />
                <div>Analyzing agronomic tradeoffs with Agri Mitra Agent…</div>
              </div>
            ) : compareResult ? (
              <div>
                {/* AI Verdict */}
                <div style={{ background: '#f0fdf4', border: '1.5px solid #86efac', padding: '16px', borderRadius: '14px', marginBottom: '20px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                    <Sparkles size={16} color="#15803d" />
                    <strong style={{ color: '#15803d', fontSize: '0.92rem' }}>ICAR Agronomic Verdict</strong>
                  </div>
                  <p style={{ fontSize: '0.88rem', color: '#1a3b22', margin: 0, lineHeight: 1.45 }}>
                    {compareResult.comparison?.verdict}
                  </p>
                </div>

                {/* 2-Column Comparison Cards */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '18px', marginBottom: '20px' }}>
                  {/* Crop A */}
                  <div style={{ background: '#ffffff', border: '1.5px solid #d4e8ce', borderRadius: '14px', padding: '16px' }}>
                    <h4 style={{ fontSize: '1.15rem', color: '#14532d', margin: '0 0 4px' }}>
                      {compareResult.crop_a?.common_name}
                    </h4>
                    <span style={{ fontSize: '0.78rem', color: '#68826a', display: 'block', marginBottom: '12px' }}>
                      {compareResult.crop_a?.category} · {compareResult.crop_a?.season}
                    </span>

                    <div style={{ fontSize: '0.82rem', marginBottom: '8px' }}>
                      <strong>Water:</strong> {compareResult.crop_a?.water_req}
                    </div>
                    <div style={{ fontSize: '0.82rem', marginBottom: '8px' }}>
                      <strong>Ideal pH:</strong> {compareResult.crop_a?.ideal_ph}
                    </div>
                    <div style={{ fontSize: '0.82rem', marginBottom: '8px' }}>
                      <strong>Ideal Temp:</strong> {compareResult.crop_a?.ideal_temp}
                    </div>
                    <div style={{ fontSize: '0.82rem', marginBottom: '8px' }}>
                      <strong>Duration:</strong> {compareResult.crop_a?.duration_days}
                    </div>
                    <div style={{ fontSize: '0.82rem', color: '#b45309' }}>
                      <strong>Risk:</strong> {compareResult.crop_a?.risk_factors}
                    </div>
                  </div>

                  {/* Crop B */}
                  <div style={{ background: '#ffffff', border: '1.5px solid #d4e8ce', borderRadius: '14px', padding: '16px' }}>
                    <h4 style={{ fontSize: '1.15rem', color: '#14532d', margin: '0 0 4px' }}>
                      {compareResult.crop_b?.common_name}
                    </h4>
                    <span style={{ fontSize: '0.78rem', color: '#68826a', display: 'block', marginBottom: '12px' }}>
                      {compareResult.crop_b?.category} · {compareResult.crop_b?.season}
                    </span>

                    <div style={{ fontSize: '0.82rem', marginBottom: '8px' }}>
                      <strong>Water:</strong> {compareResult.crop_b?.water_req}
                    </div>
                    <div style={{ fontSize: '0.82rem', marginBottom: '8px' }}>
                      <strong>Ideal pH:</strong> {compareResult.crop_b?.ideal_ph}
                    </div>
                    <div style={{ fontSize: '0.82rem', marginBottom: '8px' }}>
                      <strong>Ideal Temp:</strong> {compareResult.crop_b?.ideal_temp}
                    </div>
                    <div style={{ fontSize: '0.82rem', marginBottom: '8px' }}>
                      <strong>Duration:</strong> {compareResult.crop_b?.duration_days}
                    </div>
                    <div style={{ fontSize: '0.82rem', color: '#b45309' }}>
                      <strong>Risk:</strong> {compareResult.crop_b?.risk_factors}
                    </div>
                  </div>
                </div>

                {compareResult.comparison?.key_differentiator && (
                  <div style={{ background: '#fef3c7', border: '1px solid #fde68a', padding: '12px', borderRadius: '10px', fontSize: '0.85rem', color: '#92400e' }}>
                    <strong>Key Deciding Factor:</strong> {compareResult.comparison.key_differentiator}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
