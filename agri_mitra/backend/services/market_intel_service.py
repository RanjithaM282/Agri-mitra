"""Agri Mitra market intelligence service — 100% Gemini powered.

Gemini is the market intelligence and reasoning layer:

  * ``/api/prices/trending`` → top-5 crops for maximum profit in the farm's
    region, each with the best mandi to sell at, nearby mandis, and an
    dated price ranges only when Gemini returns a verifiable government citation.
  * ``/api/prices/intel``     → per-crop Smart Sell Guide: outlook, timing,
    selling tips and the top markets near the farmer.
  * Crop images: Gemini image generation is attempted (quota-gated) and cached
    on disk; when unavailable a server-rendered SVG illustration is returned so
    the UI always has a beautiful picture.

When Gemini is unreachable the pages fall back to safe regional defaults that
are clearly labelled \"Gemini unavailable\" — never presented as live data.
"""

from __future__ import annotations

import base64
import json
import os
import re
import threading
import time
from pathlib import Path
from urllib.parse import urlparse

from flask import current_app

from .ai_provider_service import generate_text

# ── Gemini image model (image-capable Gemini model, no separate Imagen quota).
GEMINI_IMAGE_MODEL = os.environ.get('GEMINI_IMAGE_MODEL', 'gemini-2.5-flash-image')
# ════════════════════════════════════════════════════════════════════════════
# Curated commodity catalogue (id + emoji for the SVG fallback artwork).
# Stable built-in commodity catalogue used by the picker and crop artwork.
# ════════════════════════════════════════════════════════════════════════════
_COMMODITY_CATALOGUE = [
    (1001, 'Tomato', '🍅'),
    (1002, 'Onion', '🧅'),
    (1003, 'Potato', '🥔'),
    (1004, 'Banana', '🍌'),
    (1005, 'Rice (Paddy)', '🌾'),
    (1006, 'Wheat', '🌾'),
    (1007, 'Maize', '🌽'),
    (1008, 'Cotton', '🌥️'),
    (1009, 'Sugarcane', '🎋'),
    (1010, 'Green Chilli', '🌶️'),
    (1011, 'Turmeric', '🟠'),
    (1012, 'Groundnut', '🥜'),
    (1013, 'Soybean', '🫘'),
    (1014, 'Brinjal', '🍆'),
    (1015, 'Cabbage', '🥬'),
    (1016, 'Cauliflower', '🥦'),
    (1017, 'Mango', '🥭'),
    (1018, 'Grapes', '🍇'),
    (1019, 'Apple', '🍎'),
    (1020, 'Sweet Orange', '🍊'),
    (1021, 'Coconut', '🥥'),
    (1022, 'Mustard', '🌼'),
    (1023, 'Chickpea (Gram)', '🫘'),
    (1024, 'Pigeon Pea (Toor)', '🫘'),
    (1025, 'Carrot', '🥕'),
    (1026, 'Beans', '🫛'),
    (1027, 'Cucumber', '🥒'),
    (1028, 'Papaya', '🥭'),
    (1029, 'Watermelon', '🍉'),
    (1030, 'Sunflower', '🌻'),
]

_COMMODITY_MAP = {c[0]: c for c in _COMMODITY_CATALOGUE}

_COMMODITY_SYNONYMS = {
    'rice': 'Rice (Paddy)', 'paddy': 'Rice (Paddy)', 'paddy (dhan)': 'Rice (Paddy)',
    'chilli': 'Green Chilli', 'chili': 'Green Chilli', 'red chilli': 'Green Chilli',
    'brinjal': 'Brinjal', 'eggplant': 'Brinjal', 'baingan': 'Brinjal',
    'cauliflower': 'Cauliflower', 'cabbage': 'Cabbage',
    'groundnut': 'Groundnut', 'peanut': 'Groundnut', 'moongfali': 'Groundnut',
    'soyabean': 'Soybean', 'soybean': 'Soybean',
    'turmeric': 'Turmeric', 'haldi': 'Turmeric',
    'wheat': 'Wheat', 'gehun': 'Wheat',
    'tomato': 'Tomato', 'tamatar': 'Tomato',
    'onion': 'Onion', 'pyaz': 'Onion',
    'potato': 'Potato', 'aloo': 'Potato',
    'sugarcane': 'Sugarcane', 'ganna': 'Sugarcane',
    'cotton': 'Cotton', 'kapas': 'Cotton',
    'banana': 'Banana', 'kela': 'Banana',
    'mango': 'Mango', 'aam': 'Mango', 'aam (mango)': 'Mango',
    'grapes': 'Grapes', 'angoor': 'Grapes',
    'apple': 'Apple', 'seb': 'Apple',
    'coconut': 'Coconut', 'nariyal': 'Coconut',
    'mustard': 'Mustard', 'sarson': 'Mustard',
    'chickpea': 'Chickpea (Gram)', 'gram': 'Chickpea (Gram)', 'chana': 'Chickpea (Gram)',
    'toor': 'Pigeon Pea (Toor)', 'pigeonpea': 'Pigeon Pea (Toor)', 'arhar': 'Pigeon Pea (Toor)',
    'carrot': 'Carrot', 'gajar': 'Carrot',
    'beans': 'Beans', 'french bean': 'Beans',
    'cucumber': 'Cucumber', 'kheera': 'Cucumber',
    'papaya': 'Papaya',
    'watermelon': 'Watermelon', 'tarbuj': 'Watermelon',
    'sunflower': 'Sunflower', 'surajmukhi': 'Sunflower',
    'maize': 'Maize', 'makka': 'Maize', 'corn': 'Maize',
}


def curated_commodities():
    """Reference commodity list used when the live external market service list is unreachable."""
    return [{'id': cid, 'name': name, 'source': 'curated'}
            for (cid, name, _emoji) in _COMMODITY_CATALOGUE]


def resolve_commodity(commodity_id=None, commodity_name=None):
    """Resolve a commodity to a canonical (id, name, slug)."""
    if commodity_id is not None:
        try:
            cid = int(commodity_id)
            entry = _COMMODITY_MAP.get(cid)
            if entry:
                return cid, entry[1], slug(entry[1])
        except (TypeError, ValueError):
            pass
    name = (commodity_name or '').strip().lower()
    if not name:
        return None, None, None
    canonical = _COMMODITY_SYNONYMS.get(name)
    if not canonical:
        canonical = next((c[1] for c in _COMMODITY_CATALOGUE if c[1].lower() == name), None)
    if not canonical:
        canonical = next((c[1] for c in _COMMODITY_CATALOGUE if name in c[1].lower()), None)
    if not canonical:
        canonical = (commodity_name or '').strip()
    cid = next((c[0] for c in _COMMODITY_CATALOGUE if c[1].lower() == canonical.lower()), None)
    return cid, canonical, slug(canonical)


def slug(text):
    """URL-safe slug (used for image filenames and SVG keys)."""
    cleaned = re.sub(r'[^a-z0-9]+', '-', (text or '').lower()).strip('-')
    return cleaned or 'crop'
# ════════════════════════════════════════════════════════════════════════════
# SVG illustration — always-available "picture" for the selected crop.
# ════════════════════════════════════════════════════════════════════════════
_SVG_BUILDER = '''
<svg xmlns="http://www.w3.org/2000/svg" width="760" height="520" viewBox="0 0 760 520">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1c4d2e"/>
      <stop offset="55%" stop-color="#3f7d4f"/>
      <stop offset="100%" stop-color="#c99a3f"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.42" r="0.55">
      <stop offset="0%" stop-color="rgba(255,255,255,.55)"/>
      <stop offset="100%" stop-color="rgba(255,255,255,0)"/>
    </radialGradient>
  </defs>
  <rect x="0" y="0" width="760" height="520" rx="28" fill="url(#bg)"/>
  <rect x="14" y="14" width="732" height="492" rx="22" fill="none"
        stroke="rgba(255,255,255,.28)" stroke-width="2"/>
  <circle cx="660" cy="90" r="150" fill="url(#glow)"/>
  <circle cx="96" cy="430" r="120" fill="url(#glow)"/>
  <g opacity="0.18">
    <circle cx="120" cy="110" r="16" fill="#fff"/>
    <circle cx="210" cy="70" r="9" fill="#fff"/>
    <circle cx="300" cy="140" r="12" fill="#fff"/>
    <circle cx="500" cy="60" r="10" fill="#fff"/>
    <circle cx="560" cy="170" r="7" fill="#fff"/>
    <path d="M60 300 Q120 240 180 320 Q240 380 300 350" fill="none" stroke="#fff" stroke-width="3"/>
    <path d="M620 200 Q660 160 700 240 Q720 300 760 240" fill="none" stroke="#fff" stroke-width="3"/>
  </g>
  <text x="380" y="212" font-family="Segoe UI Emoji, Apple Color Emoji, Noto Color Emoji, sans-serif"
        font-size="210" text-anchor="middle" dominant-baseline="central">{EMOJI}</text>
  <text x="380" y="392" font-family="Manrope, Segoe UI, sans-serif" font-weight="800"
        font-size="46" fill="#ffffff" text-anchor="middle" letter-spacing="1">{NAME}</text>
  <text x="380" y="440" font-family="Manrope, Segoe UI, sans-serif" font-weight="600"
        font-size="22" fill="rgba(255,255,255,.85)" text-anchor="middle" letter-spacing="4">A G R I   M A N D I</text>
</svg>
'''


def _esc(text):
    return (text or '').replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def _svg_data_url(emoji: str, name: str) -> str:
    """Inline data URL of the auto-illustrated crop picture (always works)."""
    svg = _SVG_BUILDER.replace('{EMOJI}', (emoji or '🌾')).replace('{NAME}', _esc(name or 'Crop'))
    b64 = base64.b64encode(svg.encode('utf-8')).decode('ascii')
    return f'data:image/svg+xml;base64,{b64}'


def commodity_artwork(commodity_name):
    """Return {image_url, image_fallback} for a commodity.

    image_url is a /api/prices/crop-images/<slug> route that attempts Gemini
    generation (cached to disk). image_fallback is a self-contained SVG data
    URL the frontend switches to if the generated image isn't ready yet.
    """
    _cid, name, image_slug = resolve_commodity(None, commodity_name)
    entry = _COMMODITY_MAP.get(_cid)
    emoji = entry[2] if entry else '🌾'
    return {
        'image_url': f'/api/prices/crop-images/{image_slug}',
        'image_fallback': _svg_data_url(emoji, name or 'Crop'),
    }


# ── Disk cache for generated crop images ────────────────────────────────────
_crop_lock = threading.Lock()


def _crop_image_dir() -> Path:
    root = Path(current_app.root_path).resolve().parent          # backend/
    folder = root / 'static' / 'crop_images'
    folder.mkdir(parents=True, exist_ok=True)
    return folder


def _crop_cache_path(image_slug):
    return _crop_image_dir() / f'{image_slug}.png'


def generate_crop_image(image_slug: str, commodity_name: str):
    """Ask Gemini to illustrate the crop; returns PNG bytes or None.

    Never raises — a quota / network problem is not a page-breaking error.
    """
    key = current_app.config.get('GEMINI_API_KEY')
    if not key:
        return None
    try:
        from google import genai
        from google.genai import types
        client = genai.Client(api_key=key)
        response = client.models.generate_content(
            model=GEMINI_IMAGE_MODEL,
            contents=(
                f'Single appealing illustrated photo of fresh Indian {commodity_name} '
                'for an agriculture market app card, soft studio light, clean '
                'background, no text, no watermark, no people.'
            ),
            config=types.GenerateContentConfig(response_modalities=['IMAGE']),
        )
        image = getattr(response, 'generated_image', None)
        if image is None:
            return None
        raw = getattr(image.image, 'image_bytes', None)
        if not raw:
            return None
        return bytes(raw)
    except Exception:
        return None


def crop_image_bytes_or_none(image_slug: str, commodity_name: str):
    """Return cached PNG bytes, else generate + cache (best effort)."""
    path = _crop_cache_path(image_slug)
    with _crop_lock:
        if path.exists() and path.stat().st_size > 0:
            try:
                return path.read_bytes()
            except OSError:
                pass
    data = generate_crop_image(image_slug, commodity_name)
    if data:
        with _crop_lock:
            try:
                path.write_bytes(data)
            except OSError:
                pass
    return data
# ════════════════════════════════════════════════════════════════════════════
# Gemini Google Search price retrieval (all-or-nothing, never fabricated)
# ════════════════════════════════════════════════════════════════════════════
def _num(value):
    try:
        return float(str(value).replace(',', '').strip())
    except (TypeError, ValueError):
        return None


def latest_price_per_market(rows):
    """Sort market price rows in descending order by modal price."""
    rows = [r for r in (rows or []) if isinstance(r, dict)]
    return sorted(rows, key=lambda r: _num(r.get('modal_price')) or 0, reverse=True)


def fetch_real_prices(
    commodity_id=None,
    state_id=None,
    district_id=None,
    limit=100,
    *,
    state=None,
    district=None,
):
    """Use Gemini Search grounding to retrieve cited market-price records."""
    _cid, commodity_name, _image_slug = resolve_commodity(
        commodity_id=commodity_id if isinstance(commodity_id, int) else None,
        commodity_name=commodity_id if isinstance(commodity_id, str) else None,
    )
    if not commodity_name:
        return [], None
    location = ', '.join(part for part in (district, state) if part)
    try:
        result = _ask_gemini(_build_price_search_prompt(commodity_name, location))
    except Exception as error:
        current_app.logger.warning('Gemini grounded price search failed: %s', error)
        return [], None
    rows = _verified_price_rows(result, commodity_name)[:max(1, limit)]
    return rows, max((row['date'] for row in rows), default=None)


# ════════════════════════════════════════════════════════════════════════════
# Gemini Smart-Sell narrative
# ════════════════════════════════════════════════════════════════════════════


# ════════════════════════════════════════════════════════════════════════════
# Gemini Smart-Sell narrative
# ════════════════════════════════════════════════════════════════════════════
def _json_reply(text: str) -> dict:
    """Parse the JSON out of a Gemini reply (tolerates markdown fences)."""
    cleaned = re.sub(r'^```(?:json)?\s*|\s*```$', '', (text or '').strip())
    try:
        return json.loads(cleaned)
    except ValueError:
        pass
    match = re.search(r'\{.*\}', cleaned, re.DOTALL)
    if match:
        try:
            return json.loads(match.group(0))
        except ValueError:
            pass
    return {}


def _build_price_search_prompt(commodity, location=''):
    return '\n'.join([
        'Use web search to find the latest published Indian mandi price records.',
        f'Commodity: {commodity}. Location preference: {location or "India"}.',
        'Prefer official Government of India AGMARKNET, e-NAM, or state agriculture department pages.',
        'Only report a price if the web result shows the market, commodity, price, and record date.',
        'Do not infer, estimate, extrapolate, or invent any market prices or dates.',
        'Return strict JSON only with this shape:',
        '{"prices":[{"commodity":"...", "market":"...", "district":"...", "state":"...",'
        '"date":"YYYY-MM-DD", "min_price":0, "max_price":0, "modal_price":0,'
        '"source_url":"exact URL from a cited web-search source"}]}',
        'Use prices in rupees per quintal. Return an empty prices array if no verifiable official record exists.',
    ])


def _verified_price_rows(result, commodity=None):
    """Accept only dated price rows whose exact URL is an official grounded source."""
    sources = set(result.get('_grounding_sources') or [])
    expected_crop = norm_commodity(commodity) if commodity else None
    rows = []
    for item in result.get('prices', []):
        if not isinstance(item, dict):
            continue
        source_url = str(item.get('source_url') or '').strip()
        parsed_url = urlparse(source_url)
        host = (parsed_url.hostname or '').lower()
        if (
            source_url not in sources
            or parsed_url.scheme != 'https'
            or not (host.endswith('.gov.in') or host == 'gov.in')
        ):
            continue
        crop_name = str(item.get('commodity') or item.get('crop') or commodity or '').strip()
        if expected_crop and norm_commodity(crop_name) != expected_crop:
            continue
        market = str(item.get('market') or '').strip()
        date = str(item.get('date') or item.get('arrival_date') or '').strip()
        modal = _num(item.get('modal_price'))
        if not market or not date or modal is None or modal <= 0:
            continue
        rows.append({
            'commodity': crop_name,
            'state': str(item.get('state') or '').strip(),
            'district': str(item.get('district') or '').strip(),
            'market': market,
            'date': date,
            'modal_price': modal,
            'min_price': _num(item.get('min_price')),
            'max_price': _num(item.get('max_price')),
            'unit': 'per quintal',
            'source': 'AI web search · official government source',
            'source_url': source_url,
        })
    return rows


def norm_commodity(value):
    return re.sub(r'[^a-z0-9]+', '', (value or '').lower())


def _build_guide_prompt(commodity, farm, price_rows):
    lines = [
        'You are Agri Mitra\'s Smart Sell Guide for small Indian farmers. Your job:',
        f'help the farmer sell **{commodity}** from their farm for the BEST PRICE.',
        '',
        'Farmer location:',
        f"  - Village/taluk: {farm.get('village') or farm.get('taluk') or 'N/A'}",
        f"  - District: {farm.get('district') or 'N/A'}",
        f"  - State: {farm.get('state') or 'N/A'}",
    ]
    if farm.get('latitude') is not None and farm.get('longitude') is not None:
        lines.append(f"  - Coordinates: {farm['latitude']:.4f}, {farm['longitude']:.4f}")

    lines.append('')
    lines.append(
        'Use web search to find current dated prices from official government '
        'AGMARKNET/e-NAM/state agriculture sites. Include only records with verifiable source URLs.'
    )
    if price_rows:
        lines.append('Previously found records (may be used only as exact sourced observations):')
        for row in price_rows[:20]:
            lines.append(
                f"  - {row.get('market')}, {row.get('district')}, {row.get('state')}: "
                f"modal ₹{row.get('modal_price')}/quintal, date {row.get('date')}, "
                f"source {row.get('source_url')}"
            )

    lines += [
        '',
        'Reply with STRICT JSON only (no markdown, no prose) exactly shaped as:',
        '{',
        '  "summary": "2-3 plain-language sentences: the market outlook for this crop, '
        'and the single most important money tip for THIS farmer right now.",',
        '  "timing": "one short sentence on the best time/day to sell (realistic, farm-wise).",',
        '  "tips": ["3-4 short actionable selling tips"],',
        '  "prices": [{"commodity": "...", "market": "...", "district": "...", "state": "...",',
        '    "date": "YYYY-MM-DD", "min_price": 0, "max_price": 0, "modal_price": 0,',
        '    "source_url": "exact URL from a cited web-search source"}],',
        '  "top_markets": [',
        '    {"name": "market/town name", "district": "...", "state": "...",',
        '     "why": "one short reason this is a good choice (e.g. higher price, close by)",',
        '     "distance_hint": "e.g. ~25 km from your farm" }',
        '  ]',
        '}',
        '',
        'Rules:',
        '- List no more than FIVE markets and only use names from official sourced observations.',
        '- Prefer markets closest to the farmer\'s district/state.',
        '- Never invent, estimate, or alter a price or date. Return prices only from grounded official results.',
        '- Use an exact official source URL cited by the web-search tool. Do not invent URLs.',
        '- Keep every "why" under ~14 words. Use simple farmer-friendly Hindi/English mix.',
    ]
    return '\n'.join(lines)
def _ask_gemini(prompt: str) -> dict:
    response = generate_text(prompt, json_mode=True, google_search=True)
    result = _json_reply(response['text'])
    result['_grounding_sources'] = response['grounding_sources']
    result['_provider'] = response['provider']
    result['_fallback_reason'] = response['fallback_reason']
    return result


def _default_guide(commodity, farm, price_rows):
    """Deterministic fallback when Gemini is unavailable — still honest."""
    prices_note = 'No official live market records were returned.'
    if price_rows:
        best = max(price_rows, key=lambda r: _num(r.get('modal_price')) or 0)
        prices_note = (f"Latest reads: {len(price_rows)} markets reporting this crop. "
                       f"Best listed modal today is ₹{best.get('modal_price')} at {best.get('market')}.")
    district = farm.get('district') or farm.get('state') or 'your region'
    return {
        'summary': (
            f'{commodity}: {prices_note} Compare the net price after transport and confirm '
            f'the current rate at a licensed mandi near {district}.'
        ),
        'timing': 'Go early on the main market day — early arrivals usually get the best bids.',
        'tips': [
            'Compare 3+ mandis before loading the cart.',
            f'Check today\'s rate at the {district} mandi first.',
            'Clean and grade your produce for a better price.',
            'Sell in bulk at the wholesale mandi for the best rate.',
        ],
        'top_markets': [],
    }


def gemini_market_guide(commodity, farm, price_rows):
    prompt = _build_guide_prompt(commodity, farm, price_rows)
    try:
        guide = _ask_gemini(prompt)
    except Exception:
        guide = {}
    base = _default_guide(commodity, farm, price_rows)
    ai_used = bool(guide)

    summary = str(guide.get('summary') or base['summary']).strip()
    timing = str(guide.get('timing') or base['timing']).strip()
    tips = [str(t).strip(' -•') for t in (guide.get('tips') or base['tips']) if str(t).strip()]
    raw_markets = guide.get('top_markets') or []
    markets = []
    for m in raw_markets[:5]:
        if not isinstance(m, dict):
            continue
        markets.append({
            'name': str(m.get('name') or '').strip() or 'Nearby mandi',
            'district': str(m.get('district') or '').strip(),
            'state': str(m.get('state') or '').strip(),
            'why': str(m.get('why') or '').strip() or 'Good demand for this crop here.',
            'distance_hint': str(m.get('distance_hint') or '').strip(),
            'price': None,
        })
    return {
        'ai_used': ai_used,
        'summary': summary or base['summary'],
        'timing': timing or base['timing'],
        'tips': tips[:4],
        'top_markets': markets,
    }
# ════════════════════════════════════════════════════════════════════════════
# Orchestrator
# ════════════════════════════════════════════════════════════════════════════
def _fuzzy_market_index(rows):
    index = {}
    for row in rows or []:
        key = slug(row.get('market') or '')
        if not key:
            continue
        index.setdefault(key, []).append(row)
    return index


def attach_real_prices(top_markets, price_rows):
    """Join the Gemini market list to real price rows by fuzzy market name."""
    index = _fuzzy_market_index(price_rows)
    for market in top_markets:
        row = None
        candidates = index.get(slug(market.get('name')))
        if not candidates:
            candidates = index.get(slug(market.get('district')))
        if candidates:
            row = max(candidates, key=lambda r: _num(r.get('modal_price')) or 0)
        if row:
            market['price'] = {
                'modal': row.get('modal_price'),
                'min': row.get('min_price'),
                'max': row.get('max_price'),
                'date': row.get('date'),
                'unit': row.get('unit') or 'per quintal (100 kg)',
                'matched': True,
            }
        else:
            market['price'] = None
    return top_markets


def build_smart_sell_guide(user_id, body, farms):
    """Top-level function used by the /api/prices/intel endpoint.

    farms: list of Farm ORM objects belonging to user_id (freshly queried).
    """
    commodity_id = body.get('commodity_id')
    commodity_name = body.get('commodity_name')
    cid, name, _image_slug = resolve_commodity(commodity_id, commodity_name)

    farm_id = body.get('farm_id')
    farm = next((f for f in farms if f.id == farm_id), farms[0] if farms else None)

    farm_ctx = {
        'id': farm.id if farm else None,
        'name': farm.farm_name if farm else None,
        'village': farm.village if farm else None,
        'taluk': farm.taluk if farm else None,
        'district': farm.district if farm else None,
        'state': farm.state if farm else None,
        'latitude': float(farm.latitude) if farm and farm.latitude is not None else None,
        'longitude': float(farm.longitude) if farm and farm.longitude is not None else None,
    }

    price_rows, data_as_of = fetch_real_prices(
        commodity_id=name,
        state=farm_ctx['state'],
        district=farm_ctx['district'],
        limit=100,
    )
    prices_available = bool(price_rows)
    prices_error = (
        None if prices_available
        else 'Agri Mitra Agent did not return a dated price from a verifiable government source.'
    )

    guide = gemini_market_guide(name or 'your crop', farm_ctx, price_rows)
    markets_by_name = {}
    for row in price_rows:
        market_name = row.get('market')
        if not market_name:
            continue
        current = markets_by_name.get(market_name)
        if current is None or (_num(row.get('modal_price')) or 0) > current['price']['modal']:
            markets_by_name[market_name] = {
                'name': market_name,
                'district': row.get('district', ''),
                'state': row.get('state', ''),
                'why': 'Official market listing for this crop.',
                'distance_hint': '',
                'price': {
                    'modal': row.get('modal_price'),
                    'min': row.get('min_price'),
                    'max': row.get('max_price'),
                    'date': row.get('date'),
                    'unit': row.get('unit') or 'per quintal',
                    'source': row.get('source'),
                    'source_url': row.get('source_url'),
                },
            }
    guide['top_markets'] = sorted(
        markets_by_name.values(),
        key=lambda market: market['price']['modal'],
        reverse=True,
    )[:5]

    artwork = commodity_artwork(name or 'Crop')
    return {
        'commodity': {'id': cid, 'name': name or (commodity_name or 'Crop'),
                      'image_url': artwork['image_url'], 'image_fallback': artwork['image_fallback']},
        'farm': farm_ctx,
        'prices': {
            'available': prices_available,
            'data_as_of': data_as_of,
            'rows': price_rows,
            'error': prices_error,
        },
        'guide': guide,
        'source': (
            'Agri Mitra Agent-grounded government market sources' if prices_available
            else 'Agri Mitra Agent market guidance' if guide.get('ai_used')
            else 'Built-in market guidance'
        ),
        'generated_at': time.strftime('%Y-%m-%dT%H:%M:%S'),
    }
# ════════════════════════════════════════════════════════════════════════════
# Trending crops — "top 5 for maximum profit" (Gemini best effort)
# ════════════════════════════════════════════════════════════════════════════

# Emoji fallback for ML model crop classes outside the commodity catalogue
# commodity catalogue (so the artwork fallback always has a friendly face).
_CROP_EMOJI_FALLBACK = {
    'apple': '🍎', 'banana': '🍌', 'blackgram': '🫘', 'chickpea': '🫘',
    'coconut': '🥥', 'coffee': '☕', 'cotton': '🌿', 'grapes': '🍇',
    'jute': '🌾', 'kidneybeans': '🫘', 'lentil': '🫘', 'maize': '🌽',
    'mango': '🥭', 'mothbeans': '🫘', 'mungbean': '🫘', 'muskmelon': '🍈',
    'orange': '🍊', 'papaya': '🍈', 'pigeonpea': '🫘', 'pigeonpeas': '🫘',
    'pomegranate': '🍎', 'rice': '🌾', 'watermelon': '🍉',
    'tomato': '🍅', 'onion': '🧅', 'potato': '🥔', 'green chilli': '🌶️',
    'wheat': '🌾', 'sugarcane': '🎋', 'turmeric': '🟠', 'groundnut': '🥜',
    'soybean': '🫘', 'brinjal': '🍆', 'cabbage': '🥬', 'cauliflower': '🥦',
    'carrot': '🥕', 'beans': '🫛', 'cucumber': '🥒', 'sunflower': '🌻',
}


def _trending_emoji(name):
    """Best emoji for a crop: catalogue first, then the ML-class fallback map."""
    _cid, canonical, _sl = resolve_commodity(None, name)
    entry = _COMMODITY_MAP.get(_cid) if _cid else None
    if entry:
        return entry[2]
    return _CROP_EMOJI_FALLBACK.get((canonical or name or '').strip().lower()) or '🌱'


def _sanitize_gemini_text(value, limit=200):
    """Clean a Gemini string: strip bullets/markdown, collapse whitespace and
    drop any accidental rupee-like figures (we never trust invented prices)."""
    text = re.sub(r'^[-*•\d.\s]+', '', str(value or '').strip())
    text = re.sub(r'₹\s?\d[\d,]*(?:\.\d+)?', '₹ (see live listing)', text)
    text = re.sub(r'\s+', ' ', text).strip(' -–—')
    return text[:limit].strip()


def _parse_score(value):
    """Gemini's 0-100 qualitative profit outlook, clamped to a safe range."""
    try:
        return max(0, min(100, int(round(float(value)))))
    except (TypeError, ValueError):
        return None


def _gemini_error_kind(error):
    message = str(error or '').lower()
    if 'resource_exhausted' in message or 'quota' in message or '429' in message:
        return 'quota'
    if '503' in message or 'unavailable' in message or 'high demand' in message:
        return 'temporary_unavailable'
    return 'unavailable'


# Deterministic fallback when Gemini is unreachable — qualitative only, never a price.
_TRENDING_FALLBACK = [
    {'name': 'Tomato', 'profit_score': 88, 'outlook': 'High', 'season': 'Kharif / Rabi',
     'demand': 'Very high',
     'best_mandi': 'Nearest APMC (confirm today\u2019s rate)',
     'why': 'Year-round kitchen demand; short cycle keeps cash flowing.'},
    {'name': 'Onion', 'profit_score': 84, 'outlook': 'High', 'season': 'Rabi',
     'demand': 'High',
     'best_mandi': 'Nearest APMC (confirm today\u2019s rate)',
     'why': 'Storable and always in demand in every Indian household.'},
    {'name': 'Potato', 'profit_score': 82, 'outlook': 'High', 'season': 'Rabi',
     'demand': 'High',
     'best_mandi': 'Nearest APMC (confirm today\u2019s rate)',
     'why': 'Cold storage evens out prices and avoids distress selling.'},
    {'name': 'Maize', 'profit_score': 78, 'outlook': 'Good', 'season': 'Kharif',
     'demand': 'Rising (feed + food)',
     'best_mandi': 'Nearby feed-industry mandis',
     'why': 'Poultry/feed demand has been lifting prices in recent seasons.'},
    {'name': 'Green Chilli', 'profit_score': 76, 'outlook': 'Good', 'season': 'Kharif / Rabi',
     'demand': 'High',
     'best_mandi': 'Vegetable wholesale mandis',
     'why': 'High value per bag; a small area gives a strong income.'},
]


def _resolve_state_district(farm_ctx):
    """Compatibility helper retained for existing imports."""
    return None, None


def _build_trending_prompt(farm, crop_names):
    lines = [
        'You are Agri Mitra\u2019s market intelligence for small Indian farmers. Use Google Search grounding.',
        '',
        'Farmer location:',
        f"  - Village/taluk: {farm.get('village') or farm.get('taluk') or 'N/A'}",
        f"  - District: {farm.get('district') or 'N/A'}",
        f"  - State: {farm.get('state') or 'N/A'}",
    ]
    if crop_names:
        lines += [
            '',
            "The farmer's soil/weather ML model picked these crops (ranked by field fit):",
        ]
        for i, name in enumerate(crop_names, 1):
            lines.append(f'  {i}. {name}')
        lines += [
            '',
            'Rank THESE crops by expected PROFIT for this exact farmer and add market advice for each.',
        ]
    else:
        lines += [
            '',
            'Pick the TOP FIVE crops that would bring MAXIMUM PROFIT to this farmer right now '
            '(best demand, price trend, seasonal fit for this region).',
        ]
    lines += [
        '',
        'Reply with STRICT JSON only (no markdown, no prose) exactly shaped as:',
        '{',
        '  "summary": "2-3 short sentences: why these are the best profit picks right now '
        'for this region, plus one money tip.",',
        '  "crops": [',
        '    {',
        '      "name": "Crop name (capitalized, e.g. Tomato)",',
        '      "profit_score": 0-100 (qualitative AI estimate of profit potential for THIS region now),',
        '      "outlook": "High | Good | Moderate",',
        '      "season": "e.g. Kharif / Rabi",',
        '      "demand": "short phrase, e.g. Very high",',
        '      "best_mandi": "well-known real mandi/town near the farmer (not invented)",',
        '      "why": "under 14 words, farmer-friendly: why this crop pays and why that mandi"',
        '    }',
        '  ],',
        '  "prices": [{"commodity":"...", "market":"...", "district":"...", "state":"...",',
        '    "date":"YYYY-MM-DD", "min_price":0, "max_price":0, "modal_price":0,',
        '    "source_url":"exact URL from a Google Search grounding source"}]',
        '}',
        '',
        'Rules:',
        '- Exactly FIVE crops.',
        '- profit_score is an AI QUALITY OUTLOOK, never a price.',
        '- Search for latest published market rates on official government AGMARKNET, e-NAM, or state agriculture pages.',
        '- Include price rows only when search grounding verifies the market, crop, price, date and exact source URL.',
        '- Never estimate, infer, or invent a price or date. Use an empty prices list when no official record is found.',
        '- best_mandi must be selected from a verified price row; otherwise say "confirm at a local mandi".',
        '- Keep every "why" short and practical (price trend, demand, travel, grading).',
    ]
    return '\n'.join(lines)
def build_trending_crops_guide(user_id, body, farms):
    """Top-5 trending crops for maximum profit + where to sell each one.

    farms: list of Farm ORM objects belonging to user_id (freshly queried).
    Best effort everywhere: Gemini offline -> curated fallback; unverified prices are omitted.
    """
    crop_names = [str(c).strip() for c in (body.get('crops') or []) if str(c).strip()][:5]

    farm_id = body.get('farm_id')
    farm = next((f for f in farms if f.id == farm_id), farms[0] if farms else None)
    farm_ctx = {
        'id': farm.id if farm else None,
        'name': farm.farm_name if farm else None,
        'village': farm.village if farm else None,
        'taluk': farm.taluk if farm else None,
        'district': farm.district if farm else None,
        'state': farm.state if farm else None,
        'latitude': float(farm.latitude) if farm and farm.latitude is not None else None,
        'longitude': float(farm.longitude) if farm and farm.longitude is not None else None,
    }

    # ---- Gemini qualitative ranking (best effort) --------------------------
    guide = {}
    gemini_error = None
    try:
        guide = _ask_gemini(_build_trending_prompt(farm_ctx, crop_names))
    except Exception as error:  # noqa: BLE001 — offline Gemini must not break the page
        current_app.logger.warning('Gemini market guidance failed: %s', error)
        gemini_error = str(error)
        guide = {}
    summary = _sanitize_gemini_text(guide.get('summary'))
    raw = [x for x in (guide.get('crops') or guide.get('trending') or []) if isinstance(x, dict)]
    gemini_used = bool(raw or guide.get('summary'))
    grounded_prices = _verified_price_rows(guide)

    # Fill gaps with the curated list whenever Gemini shortens or omits answers.
    if not raw:
        raw = list(_TRENDING_FALLBACK)
        summary = summary or (
            'This built-in crop list is general regional guidance, not a live profit ranking. '
            'Check current rates at your nearest APMC before making a selling decision.'
        )
    have = {str(x.get('name') or '').strip().lower() for x in raw}
    for item in _TRENDING_FALLBACK:
        if len(raw) >= 5:
            break
        key = str(item['name']).lower()
        if key in have:
            continue
        raw.append(item)
        have.add(key)

    trending = []
    price_rows_all = []
    provider = guide.get('_provider')
    gemini_error_kind = _gemini_error_kind(gemini_error) if gemini_error else None
    prices_error = {
        'quota': 'Agri Mitra Agent request quota is exhausted; live prices could not be verified.',
        'temporary_unavailable': 'Agri Mitra Agent is temporarily busy; live prices could not be verified.',
        'unavailable': 'Agri Mitra Agent is unavailable; live prices could not be verified.',
    }.get(gemini_error_kind)
    prices_error_kind = gemini_error_kind
    data_as_of = None
    for idx, item in enumerate(raw[:5]):
        name = _sanitize_gemini_text(item.get('name'), 80) or 'Crop'
        cid, canonical, image_slug = resolve_commodity(None, name)
        display = canonical or name
        emoji = _trending_emoji(display)
        score = _parse_score(item.get('profit_score'))
        if score is None:
            score = max(60, 92 - idx * 8)
        segment = farm_ctx.get('district') or farm_ctx.get('state') or 'your nearest APMC'
        best_mandi = (
            _sanitize_gemini_text(item.get('best_mandi'), 120)
            or f'{segment} (confirm today\u2019s rate)'
        )

        artwork = commodity_artwork(display)

        crop_rows = [
            row for row in grounded_prices
            if norm_commodity(row.get('commodity')) == norm_commodity(display)
        ]
        crop_date = max((row['date'] for row in crop_rows), default=None)
        price_rows_all.extend(crop_rows)
        if not crop_rows and not gemini_error:
            prices_error = 'Agri Mitra Agent found no dated, verifiable government price record for these crops.'
            prices_error_kind = 'no_grounded_price'
        data_as_of = max(filter(None, [data_as_of, crop_date]), default=None)
        current_date = max((row['date'] for row in crop_rows), default=None)
        current_rows = [row for row in crop_rows if row['date'] == current_date]
        best_row = max(
            current_rows,
            key=lambda row: _num(row.get('modal_price')) or 0,
            default=None,
        )
        price = None
        if best_row:
            price = {
                'modal': best_row['modal_price'],
                'min': best_row['min_price'],
                'max': best_row['max_price'],
                'date': best_row['date'],
                'market': best_row['market'],
                'unit': 'per quintal',
                'source': best_row['source'],
                'source_url': best_row['source_url'],
            }
            best_mandi = best_row['market'] or best_mandi

        trending.append({
            'name': display,
            'slug': image_slug or slug(name),
            'emoji': emoji,
            'image_url': artwork['image_url'],
            'image_fallback': artwork['image_fallback'],
            'profit_score': score,
            'outlook': _sanitize_gemini_text(item.get('outlook'), 24)
                       or ('High' if score >= 80 else 'Good'),
            'season': _sanitize_gemini_text(item.get('season'), 40) or 'Season varies',
            'demand': _sanitize_gemini_text(item.get('demand'), 40) or 'Strong demand',
            'best_mandi': best_mandi,
            'why': _sanitize_gemini_text(item.get('why'), 160)
                   or 'Strong demand and good prices nearby.',
            'price': price,
        })

    has_real = any(t['price'] for t in trending)
    return {
        'available': True,
        'source': (
            'Agri Mitra Agent · grounded government market sources' if has_real
            else 'Agri Mitra Agent market guidance' if gemini_used
            else 'Built-in regional guidance'
        ),
        'generated_at': time.strftime('%Y-%m-%dT%H:%M:%S'),
        'gemini': {
            'ai_used': gemini_used,
            'status': 'live' if gemini_used else gemini_error_kind or 'fallback',
            'provider': provider,
            'fallback_reason': guide.get('_fallback_reason'),
            'error': gemini_error,
        },
        'farm': farm_ctx,
        'summary': summary,
        'trending': trending,
        'prices': {
            'available': has_real,
            'data_as_of': data_as_of,
            'rows': price_rows_all,
            'error': prices_error,
            'error_kind': prices_error_kind,
            'source': 'Agri Mitra Agent grounding' if has_real else None,
        },
    }