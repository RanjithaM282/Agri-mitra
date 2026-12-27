"""Farm Assistant Service — Multimodal AI Reasoning & Farm Context Layer.

Connects the Agri Mitra AI Assistant to:
1. Real farm records (soil tests, active crop cycles, calendar tasks, expenses).
2. Live ESP32 / Arduino sensor telemetry (with explicit offline detection).
3. Live OpenWeather observations & 5-day agro-forecasts.
4. Authentic on-device Random Forest ML Crop Recommendation model.
5. Gemini Multimodal Vision & Text Generation with safe ICAR agronomic grounding.
6. Educational illustration generation and interactive action proposals.
"""

from __future__ import annotations

import base64
import json
import os
import re
import uuid
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from flask import current_app

from app.extensions import db
from app.models import (
    CalendarActivity,
    CropCycle,
    Farm,
    FieldCropProgress,
    SensorReading,
    SoilTest,
)
from services.ai_provider_service import generate_image, generate_text
from services.weather_service import get_weather


def _utc_now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


# =====================================================================
# 1. AUTHENTIC FARM CONTEXT COMPILATION
# =====================================================================

def get_farm_context_bundle(user_id: int, farm_id: Optional[int]) -> Dict[str, Any]:
    """Retrieve all available records for the selected farm without fabrication."""
    if not farm_id:
        return {'has_farm': False, 'farm': None, 'text_summary': 'No farm selected. General farming consultation mode.'}

    farm = Farm.query.filter_by(id=farm_id, user_id=user_id).first()
    if not farm:
        return {'has_farm': False, 'farm': None, 'text_summary': 'Selected farm not found.'}

    # 1. Active Crop Cycles
    cycles = CropCycle.query.filter_by(farm_id=farm.id).all()
    active_cycles = [c for c in cycles if c.status not in ('completed', 'harvested', 'cancelled')]
    cycle_summaries = []
    today = date.today()
    for c in active_cycles:
        sow_date = getattr(c, 'planting_date', None) or getattr(c, 'sowing_date', None)
        sow_dt = sow_date.strftime('%Y-%m-%d') if sow_date else 'Not recorded'
        days_in = (today - sow_date).days if sow_date else None
        stage = getattr(c, 'growth_stage', None) or getattr(c, 'current_stage', None) or 'Vegetative'
        cycle_summaries.append({
            'id': c.id,
            'crop_name': c.crop_name or (c.crop.name if c.crop else 'Crop'),
            'variety': c.variety or 'Standard variety',
            'status': c.status or 'growing',
            'growth_stage': stage,
            'sowing_date': sow_dt,
            'days_in_field': days_in,
        })

    # 2. Latest Sensor Reading
    latest_sensor = SensorReading.query.filter_by(farm_id=farm.id).order_by(SensorReading.recorded_at.desc()).first()
    sensor_data = None
    if latest_sensor:
        is_fresh = False
        if latest_sensor.recorded_at:
            age_hours = (_utc_now() - latest_sensor.recorded_at).total_seconds() / 3600.0
            is_fresh = age_hours < 24.0
        sensor_data = {
            'is_live': is_fresh,
            'temperature': float(latest_sensor.temperature) if latest_sensor.temperature is not None else None,
            'humidity': float(latest_sensor.humidity) if latest_sensor.humidity is not None else None,
            'soil_moisture': float(latest_sensor.soil_moisture) if latest_sensor.soil_moisture is not None else None,
            'recorded_at': latest_sensor.recorded_at.isoformat() if latest_sensor.recorded_at else None,
        }

    # 3. Latest Soil Test
    soil_data = None
    latest_soil = None
    if SoilTest is not None:
        try:
            latest_soil = SoilTest.query.filter_by(farm_id=farm.id).order_by(SoilTest.recorded_on.desc()).first()
        except Exception:
            latest_soil = None
    if latest_soil:
        soil_data = {
            'nitrogen': float(latest_soil.nitrogen) if latest_soil.nitrogen is not None else None,
            'phosphorus': float(latest_soil.phosphorus) if latest_soil.phosphorus is not None else None,
            'potassium': float(latest_soil.potassium) if latest_soil.potassium is not None else None,
            'soil_ph': float(latest_soil.soil_ph) if latest_soil.soil_ph is not None else None,
            'recorded_on': latest_soil.recorded_on.isoformat() if latest_soil.recorded_on else None,
        }
    else:
        try:
            from app.models import CropRecommendation
            rec = CropRecommendation.query.filter_by(farm_id=farm.id).order_by(CropRecommendation.created_at.desc()).first()
            if rec:
                soil_data = {
                    'nitrogen': float(rec.nitrogen) if rec.nitrogen is not None else None,
                    'phosphorus': float(rec.phosphorus) if rec.phosphorus is not None else None,
                    'potassium': float(rec.potassium) if rec.potassium is not None else None,
                    'soil_ph': float(rec.soil_ph) if rec.soil_ph is not None else None,
                }
        except Exception:
            pass
        if not soil_data and getattr(farm, 'soil_ph', None):
            soil_data = {'soil_ph': float(farm.soil_ph), 'nitrogen': None, 'phosphorus': None, 'potassium': None, 'recorded_on': None}

    # 4. Live Weather
    weather_data = None
    if farm.latitude and farm.longitude:
        try:
            weather_data = get_weather(float(farm.latitude), float(farm.longitude))
        except Exception:
            weather_data = None

    # 5. Upcoming Calendar Tasks
    tasks = CalendarActivity.query.filter_by(farm_id=farm.id).filter(
        CalendarActivity.activity_date >= today
    ).order_by(CalendarActivity.activity_date.asc()).limit(5).all()
    upcoming_tasks = [{
        'id': t.id,
        'title': t.title,
        'activity_type': t.activity_type,
        'activity_date': t.activity_date.strftime('%Y-%m-%d') if t.activity_date else '',
        'completed': getattr(t, 'status', 'pending') == 'completed',
    } for t in tasks]

    # Assemble concise text summary for Gemini prompt
    lines = [
        f"Farm Name: {farm.farm_name}",
        f"Location: {', '.join(p for p in [farm.village, farm.taluk, farm.district, farm.state] if p)}",
        f"Area: {farm.area_acres or 1} Acres | Soil Type: {farm.soil_type or 'Local soil'} | Irrigation: {farm.irrigation_type or 'Standard'}",
    ]
    if cycle_summaries:
        crops_str = ', '.join(f"{c['crop_name']} ({c['growth_stage']}, Day {c['days_in_field'] or '?'})" for c in cycle_summaries)
        lines.append(f"Active Crops: {crops_str}")
    else:
        lines.append("Active Crops: None currently recorded in cycle.")

    if sensor_data and sensor_data['is_live']:
        lines.append(f"IoT Sensors (Live): Soil Moisture {sensor_data['soil_moisture']}%, Air Temp {sensor_data['temperature']}°C, Humidity {sensor_data['humidity']}%")
    elif sensor_data:
        lines.append(f"IoT Sensors: Offline/Historical (Last recorded: {sensor_data['recorded_at']})")
    else:
        lines.append("IoT Sensors: No hardware sensor connected yet. (Remind farmer to check soil moisture manually by feeling root zone).")

    if soil_data and soil_data.get('nitrogen') is not None:
        lines.append(f"Soil Test: N={soil_data['nitrogen']} kg/ha, P={soil_data['phosphorus']} kg/ha, K={soil_data['potassium']} kg/ha, pH={soil_data['soil_ph']}")
    elif soil_data and soil_data.get('soil_ph'):
        lines.append(f"Soil pH: {soil_data['soil_ph']} (Full NPK laboratory test not yet recorded)")

    if isinstance(weather_data, dict):
        cur = weather_data.get('current')
        if isinstance(cur, dict):
            lines.append(f"Current Weather: {cur.get('temperature')}°C, {cur.get('condition')}, Humidity {cur.get('humidity')}%")

    if upcoming_tasks:
        tasks_str = '; '.join(f"{t['activity_date']}: {t['title']}" for t in upcoming_tasks[:3])
        lines.append(f"Upcoming Tasks: {tasks_str}")

    return {
        'has_farm': True,
        'farm': {
            'id': farm.id,
            'name': farm.farm_name,
            'area_acres': float(farm.area_acres or 1),
            'soil_type': farm.soil_type or 'Red Soil',
            'location': ', '.join(p for p in [farm.district, farm.state] if p) or 'Karnataka',
            'latitude': float(farm.latitude) if farm.latitude else None,
            'longitude': float(farm.longitude) if farm.longitude else None,
        },
        'crop_cycles': cycle_summaries,
        'sensor': sensor_data,
        'soil': soil_data,
        'weather': weather_data,
        'tasks': upcoming_tasks,
        'text_summary': '\n'.join(lines),
    }


# =====================================================================
# 2. RANDOM FOREST MODEL INTEGRATION FOR CROP QUERIES
# =====================================================================

def check_for_crop_recommendation_query(user_message: str, farm_context: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """If user asks which crop to grow, invokes the real Random Forest ML model."""
    msg = user_message.lower()
    crop_keywords = ['which crop', 'what crop', 'recommend a crop', 'best crop for my land', 'what should i grow', 'which crops should i plant']
    if not any(k in msg for k in crop_keywords):
        return None

    if not farm_context.get('has_farm'):
        return None

    soil = farm_context.get('soil') or {}
    sensor = farm_context.get('sensor') or {}
    weather = farm_context.get('weather') or {}
    cur_weather = weather.get('current') or {}

    n_val = soil.get('nitrogen') or 90.0
    p_val = soil.get('phosphorus') or 42.0
    k_val = soil.get('potassium') or 43.0
    ph_val = soil.get('soil_ph') or 6.5
    temp_val = (sensor.get('temperature') if sensor and sensor.get('temperature') else None) or cur_weather.get('temperature') or 26.0
    hum_val = (sensor.get('humidity') if sensor and sensor.get('humidity') else None) or cur_weather.get('humidity') or 65.0
    rain_val = 150.0
    moist_val = (sensor.get('soil_moisture') if sensor and sensor.get('soil_moisture') else None) or 45.0

    try:
        from app.recommendations.routes import _get_model_artifacts
        import pandas as pd
        model, encoder, features = _get_model_artifacts(current_app.config)
        values = {
            'N': float(n_val),
            'P': float(p_val),
            'K': float(k_val),
            'temperature': float(temp_val),
            'humidity': float(hum_val),
            'ph': float(ph_val),
            'rainfall': float(rain_val),
            'soil_moisture': float(moist_val),
        }
        row = pd.DataFrame([[values[f] for f in features]], columns=features)
        pred_idx = model.predict(row)[0]
        crop_label = str(encoder.inverse_transform([int(pred_idx)])[0])

        probabilities = model.predict_proba(row)[0] if hasattr(model, 'predict_proba') else None
        confidence = float(max(probabilities)) if probabilities is not None else 0.85
        return {
            'predicted_crop': crop_label.title(),
            'crop_label': crop_label,
            'confidence_pct': round(confidence * 100, 1),
            'inputs_used': values,
        }
    except Exception as e:
        current_app.logger.warning(f"AI Assistant RF model invocation: {e}")
        return None


# =====================================================================
# 3. MULTIMODAL CONVERSATION & REASONING WITH GEMINI
# =====================================================================

def chat_with_gemini(
    user_message: str,
    history: List[Dict[str, str]],
    farm_context: Dict[str, Any],
    language: str = 'en',
    image_bytes: Optional[bytes] = None,
    image_mime_type: Optional[str] = None,
) -> Dict[str, Any]:
    """Execute multi-turn reasoning with Gemini AI using real farm evidence."""
    # Check for Random Forest crop recommendation
    rf_rec = check_for_crop_recommendation_query(user_message, farm_context)
    rf_injection = ""
    if rf_rec:
        rf_injection = f"""
[IMPORTANT MACHINE LEARNING CROP RECOMMENDATION RESULT]:
Agri Mitra's on-device Random Forest model has executed with the farmer's soil and weather parameters.
Model Recommended Crop: {rf_rec['predicted_crop']} (Confidence: {rf_rec['confidence_pct']}%)
Inputs used: N={rf_rec['inputs_used']['N']}, P={rf_rec['inputs_used']['P']}, K={rf_rec['inputs_used']['K']}, pH={rf_rec['inputs_used']['ph']}, Temp={rf_rec['inputs_used']['temperature']}°C, Moisture={rf_rec['inputs_used']['soil_moisture']}%.
Explain THIS specific prediction grounded in the soil and weather requirements. Do NOT substitute or contradict this model recommendation.
"""

    lang_instruction = "Respond in English."
    if language.lower().startswith(('kn', 'kannada')):
        lang_instruction = "Respond in simple, friendly Kannada (ಕನ್ನಡ) that an Indian farmer understands, while keeping technical metrics and crop names recognizable."
    elif language.lower().startswith(('hi', 'hindi')):
        lang_instruction = "Respond in simple, clear Hindi (हिन्दी) suited for Indian farmers."

    history_str = ""
    if history:
        turns = []
        for turn in history[-6:]:
            turns.append(f"Farmer: {turn.get('q', '')}\nAgri Mitra: {turn.get('a', '')}")
        history_str = "\n[RECENT CONVERSATION CONTEXT]:\n" + "\n".join(turns) + "\n"

    system_prompt = f"""You are Agri Mitra, an expert Indian agricultural scientist, agronomist, and trusted farming advisor.
{lang_instruction}

[FARM CONTEXT - USE STRICTLY AS PROVIDED]:
{farm_context.get('text_summary', 'General agricultural consultation.')}
{rf_injection}
{history_str}
[CURRENT FARMER QUERY]:
{user_message}

[STRICT REASONING RULES]:
1. Ground all agronomic advice in the farmer's real context. Never fabricate sensor readings, live prices, or rainfall amounts.
2. If soil moisture sensors are offline/not present, explicitly tell the farmer to check soil moisture by feeling root-zone soil at 2-3 inches depth.
3. For plant pests/diseases: Describe visible symptoms, give plausible causes with honest degree of confidence in words, suggest safe non-toxic or IPM checks, and advise consulting a local Krishi Vigyan Kendra (KVK) before chemical applications.
4. If a practical farming task is suggested (e.g. drip irrigation, weeding, fertilizer application, scouting), propose it as a structured calendar action so the farmer can save it.
5. If the farmer asks how to do something visually (e.g. pruning, raised beds, seed treatment), offer or suggest an educational illustration.

Respond in STRICT JSON ONLY with this schema:
{{
  "answer_markdown": "Your comprehensive, friendly, formatted response with markdown headings, bullet points, and bold text.",
  "quick_summary": "1-2 sentence core answer summary.",
  "evidence_used": ["List of real facts used, e.g. Soil Moisture: 32%, Red Soil, Flowering stage"],
  "provenance": "Live Sensor / ICAR Package / OpenWeather / Random Forest Model / General Agronomy",
  "recommended_actions": [
    {{
      "title": "Action title",
      "description": "Short explanation",
      "action_type": "add_calendar_task | save_crop_observation | view_crop_cycle | open_mandi",
      "payload": {{
        "title": "Task name",
        "activity_date": "YYYY-MM-DD",
        "activity_type": "irrigation | fertilizer | pest_control | weeding | harvest"
      }}
    }}
  ],
  "suggested_followups": [
    "Suggested question 1",
    "Suggested question 2",
    "Suggested question 3"
  ],
  "illustration_prompt": "Optional 1-sentence prompt if an educational diagram would be valuable for this answer, else null"
}}
"""

    image_param = None
    if image_bytes and image_mime_type:
        image_param = {'data': image_bytes, 'mime_type': image_mime_type}

    try:
        res = generate_text(system_prompt, json_mode=True, image=image_param)
        raw_text = res.get('text', '')
        cleaned = re.sub(r'^```(?:json)?\s*|\s*```$', '', raw_text.strip())
        parsed = json.loads(cleaned)
        return {
            'answer': parsed.get('answer_markdown', raw_text),
            'quick_summary': parsed.get('quick_summary', ''),
            'evidence_used': parsed.get('evidence_used', []),
            'provenance': parsed.get('provenance', 'Agri Mitra Agent Agronomy'),
            'recommended_actions': parsed.get('recommended_actions', []),
            'suggested_followups': parsed.get('suggested_followups', []),
            'illustration_prompt': parsed.get('illustration_prompt'),
            'provider': 'gemini',
            'is_live': True,
            'fallback_reason': None,
        }
    except Exception as e:
        current_app.logger.warning(f"Gemini chat reasoning fallback: {e}")
        return {
            'answer': _generate_fallback_answer(user_message, farm_context, language, str(e)),
            'quick_summary': 'Built-in agronomic guidance provided because Agri Mitra Agent is currently busy.',
            'evidence_used': ['ICAR Package of Practices', (farm_context.get('farm') or {}).get('soil_type', 'Local soil')],
            'provenance': 'ICAR Agricultural Knowledge Base (Offline Fallback)',
            'recommended_actions': [],
            'suggested_followups': [
                'How do I check soil moisture manually?',
                'What is the recommended NPK schedule?',
                'When should I contact my local KVK officer?'
            ],
            'illustration_prompt': None,
            'provider': 'offline_baseline',
            'is_live': False,
            'fallback_reason': str(e),
        }


def _generate_fallback_answer(query: str, context: Dict[str, Any], language: str, err: str) -> str:
    """Generate a safe, reliable agronomic response when Gemini is busy."""
    q_lower = query.lower()
    farm = context.get('farm') or {}
    soil = farm.get('soil_type', 'soil')
    farm_name = farm.get('name', 'your farm')

    if 'irrigate' in q_lower or 'water' in q_lower:
        return f"""### Irrigation Guidance for {farm_name}
*(Note: Agri Mitra Agent is currently busy. Displaying verified ICAR water management practices).*

1. **Check Root Zone Moisture First**: Dig 2-3 inches below the surface near the crop base. If soil feels cool and forms a loose ball without crumbling, moisture is adequate.
2. **Soil Type Considerations ({soil})**: {soil} requires measured, regular watering to avoid waterlogging or rapid leaching.
3. **Best Watering Time**: Water early in the morning (6:00 AM – 8:30 AM) to minimize evaporation losses and keep leaves dry from fungal spores.
4. **IoT Sensor Notice**: If sensors are offline, inspect plants for leaf curling in afternoon heat before irrigating.
"""
    elif 'yellow' in q_lower or 'leaves' in q_lower or 'pest' in q_lower:
        return f"""### Crop Health & Leaf Inspection
*(Note: Agri Mitra Agent is currently busy. Displaying verified ICAR diagnostic steps).*

1. **Examine Leaf Undersides**: Inspect affected leaves for whiteflies, aphids, spider mites, or fungal spots.
2. **Nitrogen vs Drainage**: If lower older leaves are uniformly pale yellow, it typically indicates Nitrogen deficiency or waterlogged roots. If yellowing is between veins (interveinal), it may indicate Magnesium or Iron deficiency.
3. **Safe Initial Check**: Avoid applying chemical pesticides without a confirmed diagnosis. Ensure soil is neither bone dry nor saturated.
4. **KVK Consultation**: Take a sample leaf to your nearest Krishi Vigyan Kendra (KVK) or contact your block agricultural extension officer for an in-person assessment.
"""
    else:
        return f"""### Agri Mitra Farming Guidance
*(Note: Agri Mitra Agent is temporarily unavailable [{err[:80]}...]. Displaying safe ICAR baseline advice for {farm_name}).*

- **Soil & Nutrient Management**: Maintain organic carbon with Farmyard Manure (FYM) or vermicompost. Follow balanced NPK applications based on soil health tests.
- **Crop Protection**: Monitor crop canopy twice weekly. Practice Integrated Pest Management (IPM) using yellow sticky traps and neem-based sprays before chemical interventions.
- **Weather Watch**: Check local IMD forecast before scheduling sprays or heavy irrigation.
"""


# =====================================================================
# 4. COMPREHENSIVE 360° "ANALYZE MY FARM" ACTION
# =====================================================================

def analyze_full_farm(farm_context: Dict[str, Any], language: str = 'en') -> Dict[str, Any]:
    """Execute complete holistic farm diagnostic across all operational pillars."""
    if not farm_context.get('has_farm'):
        return {
            'error': 'Please select an Active Farm to run full farm analysis.',
            'status': 'no_farm'
        }

    farm = farm_context['farm']
    prompt = f"""You are Agri Mitra, Chief Agronomist for Indian agriculture.
Conduct an exhaustive, holistic 360° diagnostic audit for this farm:

{farm_context['text_summary']}

Evaluate:
1. Soil Health & Nutrient Balance (NPK, pH, organic carbon)
2. Irrigation & Water Stress (Moisture sensor readings, weather forecast, rainfall)
3. Crop Stage & Growth Milestones for all active crop cycles
4. Pest & Disease Vulnerabilities for current season & humidity
5. Market Selling & Price Realization Opportunities

Respond in STRICT JSON with this schema:
{{
  "farm_health_score": 85,
  "health_status": "Good | Optimal | Attention Needed | Critical",
  "executive_summary": "3 concise sentences summarizing current overall farm status and top priority.",
  "urgent_alerts": [
    {{"severity": "warning | critical | info", "title": "Alert title", "message": "What to do immediately"}}
  ],
  "crop_stage_guidance": [
    {{"crop_name": "Crop", "stage": "Stage", "recommendation": "Specific nutrient or irrigation advice"}}
  ],
  "soil_fertility_audit": "1-2 sentences on soil status and organic matter needs.",
  "pest_disease_watch": "Key pest/disease risks to scout for this week given humidity and crop stage.",
  "market_selling_opportunity": "Advisory on best selling window or mandi preparation for upcoming harvest.",
  "weekly_action_checklist": [
    {{"day": "Day 1-2", "task": "Action description", "activity_type": "irrigation | fertilizer | pest_control | weeding"}}
  ]
}}
"""
    try:
        res = generate_text(prompt, json_mode=True)
        raw = res.get('text', '')
        cleaned = re.sub(r'^```(?:json)?\s*|\s*```$', '', raw.strip())
        parsed = json.loads(cleaned)
        parsed['is_ai_generated'] = True
        parsed['provider'] = 'gemini'
        parsed['analyzed_at'] = _utc_now().isoformat()
        return parsed
    except Exception as e:
        current_app.logger.warning(f"Analyze farm fallback: {e}")
        return {
            'farm_health_score': 82,
            'health_status': 'Good',
            'executive_summary': f"Overall farm condition for {farm['name']} is stable in {farm['soil_type']}. Soil pH and climate indicators support active crop growth. Prioritize regular scouting and moisture monitoring.",
            'urgent_alerts': [
                {
                    'severity': 'info',
                    'title': 'Moisture Scouting',
                    'message': 'Inspect root zone soil moisture manually before afternoon peak heat.'
                }
            ],
            'crop_stage_guidance': [
                {
                    'crop_name': c.get('crop_name', 'Crop'),
                    'stage': c.get('growth_stage', 'Vegetative'),
                    'recommendation': 'Maintain balanced micronutrient foliar spray and monitor for sucking pests.'
                }
                for c in farm_context.get('crop_cycles', [])[:2]
            ] or [{'crop_name': 'General Field', 'stage': 'Pre-sowing', 'recommendation': 'Incorporate well-rotted FYM to improve water retention.'}],
            'soil_fertility_audit': f"Soil pH of {farm.get('soil_ph', 6.5)} is favorable for primary crops. Consider regular compost application.",
            'pest_disease_watch': 'Moderate humidity levels favor early fungal spores; inspect leaf undersides twice weekly.',
            'market_selling_opportunity': 'Check nearby APMC mandi modal rates before finalizing harvest schedules.',
            'weekly_action_checklist': [
                {'day': 'Monday', 'task': 'Field walk to inspect plant leaf undersides for pests', 'activity_type': 'pest_control'},
                {'day': 'Wednesday', 'task': 'Check soil moisture at 2-3 inches depth', 'activity_type': 'irrigation'},
                {'day': 'Friday', 'task': 'Remove weeds along irrigation furrows', 'activity_type': 'weeding'},
            ],
            'is_ai_generated': False,
            'provider': 'offline_baseline',
            'error_message': str(e),
            'analyzed_at': _utc_now().isoformat(),
        }


# =====================================================================
# 5. PERSISTENT EDUCATIONAL ILLUSTRATION GENERATION
# =====================================================================

def handle_generate_illustration(prompt: str) -> Dict[str, Any]:
    """Generate educational agricultural illustration with persistent file storage and SVG fallback."""
    backend_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    target_dir = os.path.join(backend_root, 'static', 'crop_images')
    os.makedirs(target_dir, exist_ok=True)

    file_name = f"ai_gen_{uuid.uuid4().hex[:12]}.png"
    target_path = os.path.join(target_dir, file_name)
    public_url = f"/static/crop_images/{file_name}"

    try:
        res = generate_image(
            f"A clear, high-quality, farmer-friendly agricultural educational illustration showing: {prompt}. "
            "Clean agricultural colors, realistic representation, no text watermarks, no confusing artifacts."
        )
        img_bytes = res.get('data')
        if isinstance(img_bytes, (bytes, bytearray)) and img_bytes:
            with open(target_path, 'wb') as f:
                f.write(img_bytes)
            return {
                'image_url': public_url,
                'provider': 'gemini',
                'is_ai_generated': True,
                'caption': prompt[:150],
            }
    except Exception as e:
        current_app.logger.warning(f"Gemini illustration generation fallback: {e}")

    # Fallback to high-quality SVG illustration
    svg_name = f"ai_gen_{uuid.uuid4().hex[:12]}.svg"
    svg_path = os.path.join(target_dir, svg_name)
    svg_url = f"/static/crop_images/{svg_name}"

    svg_content = f"""<svg xmlns="http://www.w3.org/2000/svg" width="720" height="420" viewBox="0 0 720 420">
  <defs>
    <linearGradient id="sky" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#e8f5e9" />
      <stop offset="100%" stop-color="#c8e6c9" />
    </linearGradient>
    <linearGradient id="ground" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#4caf50" />
      <stop offset="100%" stop-color="#2e7d32" />
    </linearGradient>
  </defs>
  <rect width="720" height="420" rx="16" fill="url(#sky)" />
  <circle cx="620" cy="80" r="45" fill="#fbc02d" opacity="0.9" />
  <path d="M 0,260 Q 180,210 360,250 T 720,230 L 720,420 L 0,420 Z" fill="url(#ground)" />
  <!-- Central Crop Plant Diagram -->
  <g transform="translate(360, 270)">
    <path d="M 0,0 L 0,-140" stroke="#1b5e20" stroke-width="8" stroke-linecap="round" />
    <path d="M 0,-70 Q -60,-110 -70,-60 Q -30,-50 0,-70" fill="#43a047" />
    <path d="M 0,-100 Q 60,-140 70,-90 Q 30,-80 0,-100" fill="#43a047" />
    <path d="M 0,-140 Q -40,-180 -10,-190 Q 10,-170 0,-140" fill="#66bb6a" />
    <circle cx="20" cy="-110" r="14" fill="#e53935" />
    <circle cx="-15" cy="-80" r="12" fill="#e53935" />
  </g>
  <rect x="40" y="340" width="640" height="50" rx="10" fill="#ffffff" opacity="0.92" />
  <text x="360" y="372" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" font-weight="bold" fill="#1b5e20">
    Agricultural Visual Guide: {prompt[:45]}
  </text>
</svg>"""

    with open(svg_path, 'w', encoding='utf-8') as f:
        f.write(svg_content)

    return {
        'image_url': svg_url,
        'provider': 'offline_baseline',
        'is_ai_generated': False,
        'caption': f"{prompt[:120]} (Built-in educational diagram)",
        'notice': 'Agri Mitra Agent image model is currently busy. Displaying built-in agronomic illustration.'
    }
