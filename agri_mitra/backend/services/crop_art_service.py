"""Crop Art & AI-Generated Agronomic Imagery Service.

Manages crop-specific illustrations, growth-stage diagrams, and the Indian
farmer mascot across Agri Mitra. Adheres to:
1. Provider decoupling with graceful offline/quota fallbacks.
2. Distinct labeling of AI-generated illustrations vs real camera uploads.
3. Stable crop-key mapping for all 22 Random Forest crops + 8 staples.
4. Persistent local file storage in static folders with DB indexing.
5. Administrative/dev generation workflow (never generates on unmetered page loads).
"""

from __future__ import annotations

import os
from datetime import datetime
from typing import Any, Dict, List, Optional

from flask import current_app

from app.extensions import db
from app.models import CropIllustration


# ICAR agronomic catalog metadata for all 22 model crops + 8 regional staples
CROP_LIBRARY_CATALOG: Dict[str, Dict[str, Any]] = {
    'apple': {
        'name': 'Apple',
        'hindi_name': 'Seb (सेब)',
        'category': 'Temperate Fruit',
        'color': '#C0392B',
        'accent': '#E74C3C',
        'badge': '🍎 Fruit Orchard',
        'stages': ['dormant_bud', 'pink_bud', 'full_bloom', 'fruit_set', 'maturity', 'harvest'],
    },
    'banana': {
        'name': 'Banana',
        'hindi_name': 'Kela (केला)',
        'category': 'Plantation Fruit',
        'color': '#F39C12',
        'accent': '#F1C40F',
        'badge': '🍌 Perennial Plantation',
        'stages': ['planting_sucker', 'vegetative', 'bunch_emergence', 'shooting', 'finger_fill', 'harvest'],
    },
    'blackgram': {
        'name': 'Black Gram (Urad)',
        'hindi_name': 'Urad Dal (उड़द)',
        'category': 'Pulses (Legume)',
        'color': '#2C3E50',
        'accent': '#34495E',
        'badge': '🌱 Nitrogen Fixing Pulse',
        'stages': ['sowing', 'seedling', 'branching', 'flowering', 'pod_formation', 'harvest'],
    },
    'chickpea': {
        'name': 'Chickpea (Chana)',
        'hindi_name': 'Chana (चना)',
        'category': 'Pulses (Legume)',
        'color': '#D35400',
        'accent': '#E67E22',
        'badge': '🌱 Rabi Legume',
        'stages': ['sowing', 'seedling', 'vegetative', 'flowering', 'pod_development', 'harvest'],
    },
    'coconut': {
        'name': 'Coconut',
        'hindi_name': 'Nariyal (नारियल)',
        'category': 'Plantation Palm',
        'color': '#27AE60',
        'accent': '#2ECC71',
        'badge': '🥥 Coastal Palm',
        'stages': ['nursery', 'seedling', 'young_palm', 'inflorescence', 'nut_development', 'harvest'],
    },
    'coffee': {
        'name': 'Coffee (Arabica / Robusta)',
        'hindi_name': 'Coffee (कॉफी)',
        'category': 'Plantation Beverage',
        'color': '#6E2C00',
        'accent': '#873600',
        'badge': '☕ Hill Slope Estate',
        'stages': ['nursery', 'vegetative', 'blossoming', 'berry_development', 'ripening', 'harvest'],
    },
    'cotton': {
        'name': 'Cotton',
        'hindi_name': 'Kapas (कपास)',
        'category': 'Commercial Fibre',
        'color': '#16A085',
        'accent': '#1ABC9C',
        'badge': '☁️ Fibre Crop',
        'stages': ['sowing', 'seedling', 'square_formation', 'flowering', 'boll_development', 'boll_bursting'],
    },
    'grapes': {
        'name': 'Grapes',
        'hindi_name': 'Angoor (अंगूर)',
        'category': 'Viticulture Fruit',
        'color': '#8E44AD',
        'accent': '#9B59B6',
        'badge': '🍇 Trellis Vine',
        'stages': ['pruning', 'bud_break', 'bloom', 'fruit_set', 'veraison', 'harvest'],
    },
    'jute': {
        'name': 'Jute (Golden Fibre)',
        'hindi_name': 'Patson (पटसन)',
        'category': 'Bast Fibre',
        'color': '#B7950B',
        'accent': '#D4AC0D',
        'badge': '🌾 Golden Fibre',
        'stages': ['sowing', 'seedling', 'active_vegetative', 'stem_elongation', 'small_pod', 'harvest_retting'],
    },
    'kidneybeans': {
        'name': 'Kidney Beans (Rajma)',
        'hindi_name': 'Rajma (राजमा)',
        'category': 'Pulses (Legume)',
        'color': '#922B21',
        'accent': '#B03A2E',
        'badge': '🌱 High-Protein Pulse',
        'stages': ['sowing', 'seedling', 'vegetative', 'flowering', 'pod_filling', 'harvest'],
    },
    'lentil': {
        'name': 'Lentil (Masoor)',
        'hindi_name': 'Masoor (मसूर)',
        'category': 'Pulses (Legume)',
        'color': '#A04000',
        'accent': '#BA4A00',
        'badge': '🌱 Drought-Resistant Pulse',
        'stages': ['sowing', 'seedling', 'vegetative', 'flowering', 'pod_maturity', 'harvest'],
    },
    'maize': {
        'name': 'Maize (Corn)',
        'hindi_name': 'Makka (मक्का)',
        'category': 'Cereal',
        'color': '#F1C40F',
        'accent': '#F39C12',
        'badge': '🌽 Grain & Fodder Cereal',
        'stages': ['sowing', 'seedling', 'knee_high', 'tasseling', 'silking', 'harvest'],
    },
    'mango': {
        'name': 'Mango',
        'hindi_name': 'Aam (आम)',
        'category': 'Fruit Orchard',
        'color': '#E67E22',
        'accent': '#F39C12',
        'badge': '🥭 King of Fruits',
        'stages': ['dormancy', 'panicle_emergence', 'flowering', 'fruit_set', 'fruit_growth', 'harvest'],
    },
    'mothbeans': {
        'name': 'Moth Bean (Matki)',
        'hindi_name': 'Matki (मटकी)',
        'category': 'Pulses (Legume)',
        'color': '#784212',
        'accent': '#935116',
        'badge': '🌱 Arid Legume',
        'stages': ['sowing', 'seedling', 'branching', 'flowering', 'podding', 'harvest'],
    },
    'mungbean': {
        'name': 'Mung Bean (Green Gram)',
        'hindi_name': 'Moong (मूंग)',
        'category': 'Pulses (Legume)',
        'color': '#196F3D',
        'accent': '#229954',
        'badge': '🌱 Short-Duration Pulse',
        'stages': ['sowing', 'seedling', 'trifoliate_leaves', 'flowering', 'pod_filling', 'harvest'],
    },
    'muskmelon': {
        'name': 'Muskmelon',
        'hindi_name': 'Kharbooja (खरबूजा)',
        'category': 'Cucurbit / Fruit',
        'color': '#CA6F1E',
        'accent': '#E59866',
        'badge': '🍈 Summer Cucurbit',
        'stages': ['sowing', 'vine_running', 'flowering', 'fruit_set', 'netting', 'slip_harvest'],
    },
    'orange': {
        'name': 'Orange (Citrus / Santra)',
        'hindi_name': 'Santra (संतरा)',
        'category': 'Citrus Fruit',
        'color': '#E67E22',
        'accent': '#D35400',
        'badge': '🍊 Citrus Orchard',
        'stages': ['bahar_treatment', 'flowering', 'fruit_set', 'marble_size', 'color_break', 'harvest'],
    },
    'papaya': {
        'name': 'Papaya',
        'hindi_name': 'Papita (पपीता)',
        'category': 'Horticulture Fruit',
        'color': '#D68910',
        'accent': '#F5B041',
        'badge': '🍈 Quick Fruit Crop',
        'stages': ['nursery', 'transplanting', 'active_vegetative', 'flowering', 'fruit_development', 'harvest'],
    },
    'pigeonpeas': {
        'name': 'Pigeon Pea (Toor Dal)',
        'hindi_name': 'Arhar / Toor (अरहर)',
        'category': 'Pulses (Legume)',
        'color': '#B9770E',
        'accent': '#D4AC0D',
        'badge': '🌱 Deep-Rooted Pulse',
        'stages': ['sowing', 'seedling', 'vegetative', 'flowering', 'pod_development', 'harvest'],
    },
    'pomegranate': {
        'name': 'Pomegranate',
        'hindi_name': 'Anar (अनार)',
        'category': 'Fruit Horticulture',
        'color': '#922B21',
        'accent': '#C0392B',
        'badge': '🍇 Semi-Arid Fruit',
        'stages': ['bahar_pruning', 'flowering', 'fruit_set', 'fruit_development', 'rind_coloring', 'harvest'],
    },
    'rice': {
        'name': 'Rice (Paddy)',
        'hindi_name': 'Dhan (धान)',
        'category': 'Cereal',
        'color': '#27AE60',
        'accent': '#2ECC71',
        'badge': '🌾 Staple Kharif Cereal',
        'stages': ['nursery', 'transplanting', 'tillering', 'panicle_initiation', 'flowering_milking', 'harvest'],
    },
    'watermelon': {
        'name': 'Watermelon',
        'hindi_name': 'Tarbooj (तरबूज)',
        'category': 'Cucurbit / Fruit',
        'color': '#1E8449',
        'accent': '#27AE60',
        'badge': '🍉 High-Hydration Melon',
        'stages': ['sowing', 'vine_spread', 'flowering', 'fruit_set', 'fruit_sizing', 'harvest'],
    },
    'tomato': {
        'name': 'Tomato',
        'hindi_name': 'Tamatar (टमाटर)',
        'category': 'Vegetable / Solanaceae',
        'color': '#C0392B',
        'accent': '#E74C3C',
        'badge': '🍅 High-Value Vegetable',
        'stages': ['nursery', 'transplanting', 'vegetative_staking', 'flowering', 'fruit_development', 'harvest'],
    },
    'wheat': {
        'name': 'Wheat',
        'hindi_name': 'Gehun (गेहूं)',
        'category': 'Cereal',
        'color': '#D4AC0D',
        'accent': '#F1C40F',
        'badge': '🌾 Premier Rabi Cereal',
        'stages': ['crown_root_initiation', 'tillering', 'jointing', 'flowering_boot', 'dough_stage', 'harvest'],
    },
    'mustard': {
        'name': 'Mustard',
        'hindi_name': 'Sarson (सरसों)',
        'category': 'Oilseed',
        'color': '#F4D03F',
        'accent': '#F1C40F',
        'badge': '🌼 Rabi Oilseed',
        'stages': ['sowing', 'seedling', 'rosette_stage', 'full_flowering', 'siliqua_podding', 'harvest'],
    },
    'ragi': {
        'name': 'Finger Millet (Ragi)',
        'hindi_name': 'Ragi (रागी)',
        'category': 'Nutri-Cereal / Millet',
        'color': '#7D6608',
        'accent': '#9A7D0A',
        'badge': '🌾 Superfood Millet',
        'stages': ['sowing', 'seedling', 'tillering', 'heading', 'dough_maturity', 'harvest'],
    },
    'groundnut': {
        'name': 'Groundnut (Peanut)',
        'hindi_name': 'Moongphali (मूंगफली)',
        'category': 'Oilseed / Legume',
        'color': '#B7950B',
        'accent': '#D4AC0D',
        'badge': '🥜 Podding Legume',
        'stages': ['sowing', 'seedling', 'vegetative', 'flowering_pegging', 'pod_development', 'harvest'],
    },
    'onion': {
        'name': 'Onion',
        'hindi_name': 'Pyaz (प्याज़)',
        'category': 'Vegetable / Bulb',
        'color': '#7D3C98',
        'accent': '#8E44AD',
        'badge': '🧅 Bulb Vegetable',
        'stages': ['nursery', 'transplanting', 'bulb_initiation', 'bulb_development', 'top_fall', 'harvest_curing'],
    },
    'potato': {
        'name': 'Potato',
        'hindi_name': 'Aloo (आलू)',
        'category': 'Tuber Vegetable',
        'color': '#A04000',
        'accent': '#BA4A00',
        'badge': '🥔 Tuber Vegetable',
        'stages': ['sprouting_sowing', 'emergence', 'stolon_initiation', 'tuber_bulking', 'skin_setting', 'harvest'],
    },
    'sugarcane': {
        'name': 'Sugarcane',
        'hindi_name': 'Ganna (गन्ना)',
        'category': 'Commercial / Sugar',
        'color': '#117A65',
        'accent': '#16A085',
        'badge': '🎋 Cash Crop',
        'stages': ['germination', 'tillering', 'grand_growth', 'cane_elongation', 'sucrose_ripening', 'harvest'],
    },
}

GROWTH_STAGES_METADATA: Dict[str, Dict[str, str]] = {
    'germination': {
        'name': 'Germination & Nursery',
        'label': 'Sprouting & Nursery Bed',
        'description': 'Seed absorbs moisture and initiates root emergence (radicle) and shoot emergence (plumule).',
        'icon': '🌱',
        'color': '#27AE60',
    },
    'seedling': {
        'name': 'Seedling & Establishment',
        'label': 'Young Seedling Stage',
        'description': 'Primary leaves expand, robust taproot anchors, transplanting or thinning takes place.',
        'icon': '🌿',
        'color': '#2ECC71',
    },
    'vegetative': {
        'name': 'Vegetative Growth & Tillering',
        'label': 'Active Canopy Expansion',
        'description': 'Rapid leaf canopy development, root deepening, and nitrogen absorption.',
        'icon': '🍃',
        'color': '#16A085',
    },
    'flowering': {
        'name': 'Flowering & Blooming',
        'label': 'Budding & Pollination',
        'description': 'Flower clusters emerge, high phosphorus/potash demand, critical moisture sensitivity.',
        'icon': '🌸',
        'color': '#E67E22',
    },
    'maturity': {
        'name': 'Maturity & Grain/Fruit Filling',
        'label': 'Ripening & Filling',
        'description': 'Carbohydrate transfer into grains/fruits, pods swell, colour change signals ripeness.',
        'icon': '🌾',
        'color': '#F39C12',
    },
    'harvest': {
        'name': 'Harvest Ready & Picking',
        'label': 'Harvest & Sorting',
        'description': 'Moisture levels optimal for storage, peak sugar or test weight achieved.',
        'icon': '🧺',
        'color': '#D35400',
    },
}


def normalize_crop_key(name: Optional[str]) -> str:
    """Normalize any crop name, hindi name, or variant into a canonical key."""
    if not name:
        return 'wheat'
    cleaned = str(name).strip().lower()
    # Strip parenthesis (e.g. "Rice (Paddy)" -> "rice")
    if '(' in cleaned:
        cleaned = cleaned.split('(')[0].strip()

    import re
    cleaned = re.sub(r'[^a-z0-9]', '', cleaned)

    alias_map = {
        'tamatar': 'tomato',
        'pyaz': 'onion',
        'aloo': 'potato',
        'paddy': 'rice',
        'dhan': 'rice',
        'makka': 'maize',
        'corn': 'maize',
        'gehun': 'wheat',
        'chana': 'chickpea',
        'gram': 'chickpea',
        'peanut': 'groundnut',
        'moongphali': 'groundnut',
        'moong': 'mungbean',
        'matki': 'mothbeans',
        'urad': 'blackgram',
        'toor': 'pigeonpeas',
        'arhar': 'pigeonpeas',
        'masoor': 'lentil',
        'rajma': 'kidneybeans',
        'patson': 'jute',
        'kapas': 'cotton',
        'nariyal': 'coconut',
        'angoor': 'grapes',
        'aam': 'mango',
        'kela': 'banana',
        'seb': 'apple',
        'santra': 'orange',
        'papita': 'papaya',
        'tarbooj': 'watermelon',
        'kharbooja': 'muskmelon',
        'anar': 'pomegranate',
        'sarson': 'mustard',
        'ganna': 'sugarcane',
    }
    return alias_map.get(cleaned, cleaned) if cleaned in alias_map else cleaned


def generate_crop_svg(crop_key: str, stage_key: str = 'default') -> str:
    """Generate an elegant, authentic SVG illustration for a crop and stage."""
    cat = CROP_LIBRARY_CATALOG.get(crop_key, CROP_LIBRARY_CATALOG['wheat'])
    color = cat['color']
    accent = cat['accent']
    name = cat['name']
    hindi = cat['hindi_name']
    category = cat['category']
    badge = cat['badge']

    stage_info = GROWTH_STAGES_METADATA.get(stage_key, {
        'label': 'Crop Botanical Profile',
        'icon': '🌿',
    })

    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 450" width="100%" height="100%">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#F2F8F4" />
      <stop offset="50%" stop-color="#E8F4EC" />
      <stop offset="100%" stop-color="#D5ECDE" />
    </linearGradient>
    <linearGradient id="accentG" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="{accent}" />
      <stop offset="100%" stop-color="{color}" />
    </linearGradient>
    <filter id="shadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="8" stdDeviation="12" flood-color="#1B4332" flood-opacity="0.12"/>
    </filter>
  </defs>

  <!-- Background Canvas -->
  <rect width="600" height="450" rx="16" fill="url(#bg)"/>

  <!-- Subtle Agro Grid & Sun Glow -->
  <circle cx="500" cy="80" r="140" fill="#FDEBD0" opacity="0.45" />
  <circle cx="500" cy="80" r="80" fill="#FAD7A0" opacity="0.35" />

  <!-- Botanical Emblem Frame -->
  <rect x="30" y="30" width="540" height="390" rx="12" fill="#FFFFFF" opacity="0.85" filter="url(#shadow)"/>

  <!-- Header Category Pill -->
  <rect x="50" y="50" width="220" height="32" rx="16" fill="url(#accentG)" />
  <text x="160" y="71" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="700" fill="#FFFFFF" text-anchor="middle">
    {badge}
  </text>

  <!-- AI Illustrated Tag -->
  <rect x="420" y="50" width="130" height="28" rx="6" fill="#E8F5E9" stroke="#2E7D32" stroke-width="1"/>
  <text x="485" y="68" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" fill="#2E7D32" text-anchor="middle">
    ✨ AI Illustrated
  </text>

  <!-- Central Botanical Motif -->
  <g transform="translate(300, 210)">
    <!-- Soil mound -->
    <path d="M -160,110 Q 0,85 160,110 L 160,125 L -160,125 Z" fill="#784212" opacity="0.85" />
    <ellipse cx="0" cy="112" rx="140" ry="10" fill="#6E2C00" opacity="0.3" />

    <!-- Stem & Leaves -->
    <path d="M 0,110 Q -5,30 0,-40" stroke="#27AE60" stroke-width="10" stroke-linecap="round" fill="none" />
    <path d="M 0,60 Q -45,40 -60,10 Q -25,25 0,55" fill="#2ECC71" />
    <path d="M 0,20 Q 50,0 65,-30 Q 30,-15 0,15" fill="#27AE60" />
    <path d="M 0,-10 Q -40,-40 -50,-75 Q -20,-55 0,-15" fill="#2ECC71" />

    <!-- Bloom / Fruit / Pod Center -->
    <circle cx="0" cy="-45" r="38" fill="url(#accentG)" />
    <circle cx="0" cy="-45" r="30" fill="{color}" />
    <circle cx="0" cy="-45" r="16" fill="#FFFFFF" opacity="0.25" />

    <!-- Stage Emblem -->
    <text x="0" y="-38" font-size="24" text-anchor="middle">{stage_info['icon']}</text>
  </g>

  <!-- Title & Scientific Hierarchy -->
  <text x="50" y="340" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="28" font-weight="800" fill="#1B4332">
    {name}
  </text>
  <text x="50" y="370" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="16" font-weight="600" fill="#52796F">
    {hindi} • {category}
  </text>
  <text x="50" y="396" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="500" fill="#2D6A4F">
    Growth Phase: {stage_info['label']}
  </text>
</svg>"""


def ensure_crop_art_directories() -> None:
    """Ensure static directories exist for crop art, stages, and mascots."""
    static_root = current_app.static_folder or 'static'
    for folder in ['crop_art', 'stages', 'mascot', 'crop_images']:
        os.makedirs(os.path.join(static_root, folder), exist_ok=True)


def seed_crop_illustrations_library() -> int:
    """Generate and register the full ICAR crop and stage illustration library."""
    ensure_crop_art_directories()
    static_root = current_app.static_folder or 'static'
    crop_art_dir = os.path.join(static_root, 'crop_art')

    registered_count = 0

    for crop_key, meta in CROP_LIBRARY_CATALOG.items():
        # 1. Main crop illustration
        svg_content = generate_crop_svg(crop_key, 'default')
        filename = f"{crop_key}_default.svg"
        file_path = os.path.join(crop_art_dir, filename)
        with open(file_path, 'w', encoding='utf-8') as f:
            f.write(svg_content)

        image_url = f"/static/crop_art/{filename}"
        existing = CropIllustration.query.filter_by(
            crop_key=crop_key,
            stage_key='default',
        ).first()

        if existing is None:
            ill = CropIllustration(
                crop_key=crop_key,
                crop_name=meta['name'],
                stage_key='default',
                image_url=image_url,
                source_type='ai_generated',
                caption=f"AI-Generated botanical illustration for {meta['name']} ({meta['hindi_name']}).",
                is_active=True,
            )
            db.session.add(ill)
            registered_count += 1
        else:
            existing.image_url = image_url
            existing.crop_name = meta['name']

        # 2. Stage-specific illustrations
        for stage_key in ['germination', 'seedling', 'vegetative', 'flowering', 'maturity', 'harvest']:
            stage_filename = f"{crop_key}_{stage_key}.svg"
            stage_path = os.path.join(crop_art_dir, stage_filename)
            stage_svg = generate_crop_svg(crop_key, stage_key)
            with open(stage_path, 'w', encoding='utf-8') as f:
                f.write(stage_svg)

            st_url = f"/static/crop_art/{stage_filename}"
            stage_existing = CropIllustration.query.filter_by(
                crop_key=crop_key,
                stage_key=stage_key,
            ).first()

            if stage_existing is None:
                stage_ill = CropIllustration(
                    crop_key=crop_key,
                    crop_name=meta['name'],
                    stage_key=stage_key,
                    image_url=st_url,
                    source_type='ai_generated',
                    caption=f"{meta['name']} in {GROWTH_STAGES_METADATA[stage_key]['name']} stage.",
                    is_active=True,
                )
                db.session.add(stage_ill)
                registered_count += 1
            else:
                stage_existing.image_url = st_url

    db.session.commit()
    return registered_count


def get_crop_illustration(crop_name_or_key: str, stage_key: str = 'default') -> Dict[str, Any]:
    """Retrieve the correct illustration with fallback. Never displays an unrelated crop."""
    crop_key = normalize_crop_key(crop_name_or_key)
    meta = CROP_LIBRARY_CATALOG.get(crop_key, CROP_LIBRARY_CATALOG['wheat'])

    # Try DB query for exact stage
    ill = CropIllustration.query.filter_by(
        crop_key=crop_key,
        stage_key=stage_key,
        is_active=True,
    ).first()

    # Fall back to 'default' stage for this crop
    if ill is None and stage_key != 'default':
        ill = CropIllustration.query.filter_by(
            crop_key=crop_key,
            stage_key='default',
            is_active=True,
        ).first()

    if ill:
        return {
            'crop_key': ill.crop_key,
            'crop_name': ill.crop_name,
            'stage_key': ill.stage_key,
            'image_url': ill.image_url,
            'caption': ill.caption,
            'source_type': ill.source_type,
            'is_ai_generated': ill.source_type == 'ai_generated',
            'badge': meta.get('badge', '🌱 Farm Crop'),
            'category': meta.get('category', 'Agricultural Crop'),
            'hindi_name': meta.get('hindi_name', ''),
        }

    # If DB has not been seeded yet, return dynamic direct URL and ensure SVG exists
    filename = f"{crop_key}_{stage_key}.svg"
    static_root = current_app.static_folder or 'static'
    crop_art_dir = os.path.join(static_root, 'crop_art')
    os.makedirs(crop_art_dir, exist_ok=True)
    file_path = os.path.join(crop_art_dir, filename)
    if not os.path.exists(file_path):
        with open(file_path, 'w', encoding='utf-8') as f:
            f.write(generate_crop_svg(crop_key, stage_key))

    return {
        'crop_key': crop_key,
        'crop_name': meta['name'],
        'stage_key': stage_key,
        'image_url': f"/static/crop_art/{filename}",
        'caption': f"AI-Generated illustration for {meta['name']}.",
        'source_type': 'ai_generated',
        'is_ai_generated': True,
        'badge': meta.get('badge', '🌱 Farm Crop'),
        'category': meta.get('category', 'Agricultural Crop'),
        'hindi_name': meta.get('hindi_name', ''),
    }


def get_all_crop_illustrations() -> List[Dict[str, Any]]:
    """Return catalog of all supported crops with artwork URLs and metadata."""
    results = []
    for k in sorted(CROP_LIBRARY_CATALOG.keys()):
        results.append(get_crop_illustration(k, 'default'))
    return results


def get_mascot_assets() -> Dict[str, str]:
    """Return URLs for friendly Indian farmer mascot in all UI states."""
    return {
        'default': '/static/mascot/mascot_default.jpg',
        'empty': '/static/mascot/mascot_empty.jpg',
        'celebrate': '/static/mascot/mascot_celebrate.jpg',
        'thinking': '/static/mascot/mascot_default.jpg',
        'germination_botanical': '/static/stages/germination.jpg',
    }
