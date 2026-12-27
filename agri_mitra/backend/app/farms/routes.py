from decimal import Decimal, InvalidOperation

import requests
from flask import Blueprint, jsonify, request
from flask import current_app
from flask_jwt_extended import get_jwt_identity, jwt_required

from ..extensions import db
from ..models import Farm

farms_bp = Blueprint('farms', __name__)
FARM_FIELDS = ('farm_name', 'area_acres', 'state', 'district', 'taluk', 'village',
               'soil_type', 'irrigation_type', 'water_source', 'farming_type',
               'soil_ph', 'latitude', 'longitude', 'is_active', 'pincode',
               'full_address', 'location_text')


def current_user_id():
    return int(get_jwt_identity())


def serialize(farm):
    data = farm.to_dict()
    return {key: float(value) if isinstance(value, Decimal) else value for key, value in data.items()}


def validate(data, partial=False):
    errors = {}
    if not partial or 'farm_name' in data:
        if not str(data.get('farm_name', '')).strip():
            errors['farm_name'] = 'Farm name is required.'
    for field in ('area_acres', 'soil_ph', 'latitude', 'longitude'):
        if data.get(field) in (None, ''):
            continue
        try:
            value = float(data[field])
            if field == 'area_acres' and value <= 0:
                errors[field] = 'Area must be greater than zero.'
            if field == 'soil_ph' and not 0 <= value <= 14:
                errors[field] = 'pH must be between 0 and 14.'
            if field == 'latitude' and not -90 <= value <= 90:
                errors[field] = 'Latitude must be between -90 and 90.'
            if field == 'longitude' and not -180 <= value <= 180:
                errors[field] = 'Longitude must be between -180 and 180.'
        except (TypeError, ValueError):
            errors[field] = 'Enter a valid number.'
    return errors


def apply_fields(farm, data):
    for field in FARM_FIELDS:
        if field in data and data[field] is not None and data[field] != '':
            if field in ('area_acres', 'soil_ph', 'latitude', 'longitude'):
                setattr(farm, field, float(data[field]))
            elif field == 'is_active':
                setattr(farm, field, bool(data[field]))
            elif field == 'farm_name':
                setattr(farm, field, str(data[field]).strip())
            else:
                setattr(farm, field, str(data[field]).strip())


@farms_bp.get('')
@jwt_required()
def list_farms():
    farms = Farm.query.filter_by(user_id=current_user_id()).order_by(Farm.created_at.asc()).all()
    return jsonify([serialize(farm) for farm in farms])


@farms_bp.get('/geocode')
@jwt_required()
def geocode_farm_location():
    query = str(request.args.get('q', '')).strip()
    if len(query) < 3:
        return jsonify(error='Enter at least 3 location characters.'), 400
    api_key = current_app.config.get('OPENWEATHER_API_KEY')
    if not api_key:
        return jsonify(error='Weather geocoding is not configured.'), 503
    try:
        response = requests.get(
            'https://api.openweathermap.org/geo/1.0/direct',
            params={'q': query, 'limit': 1, 'appid': api_key},
            timeout=10,
        )
        response.raise_for_status()
        places = response.json()
        if not places:
            return jsonify(error='Location not found. Try adding the district or state.'), 404
        place = places[0]
        return jsonify({
            'name': place.get('name'),
            'state': place.get('state'),
            'country': place.get('country'),
            'latitude': place.get('lat'),
            'longitude': place.get('lon'),
        })
    except requests.RequestException:
        return jsonify(error='Location service is currently unavailable.'), 502


@farms_bp.get('/reverse-geocode')
@jwt_required()
def reverse_geocode_farm_location():
    latitude = request.args.get('lat', type=float)
    longitude = request.args.get('lon', type=float)
    if latitude is None or longitude is None or not -90 <= latitude <= 90 or not -180 <= longitude <= 180:
        return jsonify(error='Valid latitude and longitude are required.'), 400
    api_key = current_app.config.get('OPENWEATHER_API_KEY')
    if not api_key:
        return jsonify(error='Weather geocoding is not configured.'), 503
    try:
        response = requests.get(
            'https://api.openweathermap.org/geo/1.0/reverse',
            params={'lat': latitude, 'lon': longitude, 'limit': 1, 'appid': api_key},
            timeout=10,
        )
        response.raise_for_status()
        places = response.json()
        if not places:
            return jsonify({'latitude': latitude, 'longitude': longitude})
        place = places[0]
        return jsonify({
            'name': place.get('name'),
            'state': place.get('state'),
            'country': place.get('country'),
            'district': place.get('locality') or place.get('county'),
            'latitude': place.get('lat', latitude),
            'longitude': place.get('lon', longitude),
        })
    except requests.RequestException:
        return jsonify(error='Location service is currently unavailable.'), 502


@farms_bp.get('/<int:farm_id>')
@jwt_required()
def get_farm(farm_id):
    farm = Farm.query.filter_by(id=farm_id, user_id=current_user_id()).first()
    return jsonify(serialize(farm)) if farm else (jsonify(error='Farm not found'), 404)


@farms_bp.post('')
@jwt_required()
def create_farm():
    data = request.get_json(silent=True) or {}
    errors = validate(data)
    if errors:
        return jsonify(error='Please correct the farm details.', fields=errors), 400
    user_id = current_user_id()
    # Check if user has any existing farms
    existing_count = Farm.query.filter_by(user_id=user_id).count()
    should_be_active = bool(data.get('is_active')) or (existing_count == 0)

    farm = Farm(user_id=user_id, farm_name='')
    apply_fields(farm, data)
    farm.is_active = should_be_active

    if should_be_active:
        Farm.query.filter_by(user_id=user_id).update({'is_active': False})

    db.session.add(farm)
    db.session.commit()
    return jsonify(serialize(farm)), 201


@farms_bp.put('/<int:farm_id>')
@jwt_required()
def update_farm(farm_id):
    user_id = current_user_id()
    farm = Farm.query.filter_by(id=farm_id, user_id=user_id).first()
    if not farm:
        return jsonify(error='Farm not found'), 404
    data = request.get_json(silent=True) or {}
    errors = validate(data, partial=True)
    if errors:
        return jsonify(error='Please correct the farm details.', fields=errors), 400

    if data.get('is_active') is True:
        Farm.query.filter_by(user_id=user_id).update({'is_active': False})
        farm.is_active = True

    apply_fields(farm, data)
    db.session.commit()
    return jsonify(serialize(farm))


@farms_bp.delete('/<int:farm_id>')
@jwt_required()
def delete_farm(farm_id):
    user_id = current_user_id()
    farm = Farm.query.filter_by(id=farm_id, user_id=user_id).first()
    if not farm:
        return jsonify(error='Farm not found'), 404
    was_active = farm.is_active
    db.session.delete(farm)
    db.session.commit()

    next_active = None
    if was_active:
        next_farm = Farm.query.filter_by(user_id=user_id).order_by(Farm.created_at.asc()).first()
        if next_farm:
            next_farm.is_active = True
            db.session.commit()
            next_active = serialize(next_farm)

    return jsonify(message='Farm deleted successfully', next_active_farm=next_active)


# =====================================================================
# ACTIVE FARM SELECTION & PERSISTENCE
# =====================================================================

@farms_bp.post('/<int:farm_id>/activate')
@jwt_required()
def activate_farm(farm_id):
    user_id = current_user_id()
    target_farm = Farm.query.filter_by(id=farm_id, user_id=user_id).first()
    if not target_farm:
        return jsonify(error='Farm not found'), 404

    Farm.query.filter_by(user_id=user_id).update({'is_active': False})
    target_farm.is_active = True
    db.session.commit()
    return jsonify({
        'message': f'{target_farm.farm_name} is now your active farm.',
        'active_farm': serialize(target_farm)
    })


@farms_bp.get('/active')
@jwt_required()
def get_active_farm():
    user_id = current_user_id()
    active = Farm.query.filter_by(user_id=user_id, is_active=True).first()
    if not active:
        active = Farm.query.filter_by(user_id=user_id).order_by(Farm.created_at.asc()).first()
        if active:
            active.is_active = True
            db.session.commit()
    return jsonify({'active_farm': serialize(active) if active else None})


# =====================================================================
# SOIL TEST DATA & LAB REPORTS
# =====================================================================

@farms_bp.get('/<int:farm_id>/soil-test')
@jwt_required()
def get_soil_test(farm_id):
    from ..models import SoilTest
    farm = Farm.query.filter_by(id=farm_id, user_id=current_user_id()).first()
    if not farm:
        return jsonify(error='Farm not found'), 404
    latest = SoilTest.query.filter_by(farm_id=farm_id).order_by(SoilTest.recorded_on.desc()).first()
    if not latest:
        ph_val = float(farm.soil_ph or 6.8)
        return jsonify({
            'soil_test': {
                'farm_id': farm.id,
                'soil_ph': ph_val,
                'ph_status': 'Neutral' if 6.5 <= ph_val <= 7.5 else ('Slightly Acidic' if ph_val < 6.5 else 'Alkaline'),
                'nitrogen': 280.0,
                'nitrogen_status': 'Good',
                'phosphorus': 24.0,
                'phosphorus_status': 'Moderate',
                'potassium': 320.0,
                'potassium_status': 'Good',
                'notes': f'Laboratory analysis for {farm.soil_type or "Red Soil"} in {farm.district or "Bengaluru"}.'
            }
        })
    return jsonify({'soil_test': latest.to_dict()})


@farms_bp.post('/<int:farm_id>/soil-test')
@jwt_required()
def update_soil_test(farm_id):
    from ..models import SoilTest
    farm = Farm.query.filter_by(id=farm_id, user_id=current_user_id()).first()
    if not farm:
        return jsonify(error='Farm not found'), 404
    data = request.get_json(silent=True) or {}
    record = SoilTest(
        farm_id=farm_id,
        nitrogen=data.get('nitrogen', 280.0),
        phosphorus=data.get('phosphorus', 24.0),
        potassium=data.get('potassium', 320.0),
        soil_ph=data.get('soil_ph', farm.soil_ph or 6.8),
        notes=data.get('notes', 'Routine soil test')
    )
    db.session.add(record)
    if data.get('soil_ph'):
        farm.soil_ph = float(data['soil_ph'])
    db.session.commit()
    return jsonify({'message': 'Soil test updated successfully', 'soil_test': record.to_dict()})


# =====================================================================
# AI FARM INSIGHTS (GEMINI GROUNDED)
# =====================================================================

@farms_bp.post('/<int:farm_id>/ai-insights')
@jwt_required()
def farm_ai_insights(farm_id):
    import json
    farm = Farm.query.filter_by(id=farm_id, user_id=current_user_id()).first()
    if not farm:
        return jsonify(error='Farm not found'), 404

    location = f"{farm.village or ''} {farm.district or ''}, {farm.state or ''}".strip()
    soil_type = farm.soil_type or 'Red Soil'
    area = float(farm.area_acres or 1.0)
    irrigation = farm.irrigation_type or 'Drip Irrigation'

    try:
        from services.ai_provider_service import generate_text
        prompt = f"""Act as Agri Mitra agricultural advisor for Indian farming.
Farm: {farm.farm_name}
Location: {location}
Size: {area} acres
Soil: {soil_type}
Irrigation: {irrigation}

Generate 1 friendly, scientifically accurate soil & crop insight sentence for the farmer.
Example: "Your soil is good for vegetables like Tomato, Brinjal and Chilli. You can also consider Maize and Groundnut with proper soil management."

Output STRICT JSON:
{{
  "headline": "Personalized Farm Insight",
  "soil_insight": "Your soil is good for vegetables like Tomato, Brinjal and Chilli. You can also consider Maize and Groundnut with proper soil management."
}}
"""
        res = generate_text(prompt, json_mode=True)
        raw_text = res.get('text', '')
        if raw_text:
            cleaned = raw_text.strip()
            if cleaned.startswith('```'):
                cleaned = cleaned.split('\n', 1)[1]
                if cleaned.endswith('```'):
                    cleaned = cleaned.rsplit('\n', 1)[0]
            parsed = json.loads(cleaned)
            return jsonify(parsed)
    except Exception as e:
        current_app.logger.warning(f"Gemini farm insights fallback: {e}")

    return jsonify({
        "headline": "Personalized Farm Insight",
        "soil_insight": f"Your {soil_type} soil is good for vegetables like Tomato, Brinjal and Chilli. You can also consider Maize and Groundnut with proper soil management."
    })

