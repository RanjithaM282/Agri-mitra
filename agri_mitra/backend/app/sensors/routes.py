import json
import os
from datetime import datetime, timedelta

from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required

from ..extensions import db
from ..models import Farm, SensorReading

sensors_bp = Blueprint('sensors', __name__)
SENSOR_FRESHNESS_SECONDS = 10


def _serialize_reading(reading):
    recorded_at = reading.recorded_at
    fresh = bool(
        recorded_at
        and datetime.utcnow() - recorded_at
        <= timedelta(seconds=SENSOR_FRESHNESS_SECONDS)
    )
    return {
        'id': reading.id,
        'farm_id': reading.farm_id,
        'temperature': float(reading.temperature) if reading.temperature is not None else None,
        'humidity': float(reading.humidity) if reading.humidity is not None else None,
        'soil_moisture': float(reading.soil_moisture) if reading.soil_moisture is not None else None,
        'recorded_at': recorded_at.isoformat() if recorded_at else None,
        'connected': fresh,
        'fresh': fresh,
    }


def _require_owned_farm(user_id, farm_id):
    return Farm.query.filter_by(id=farm_id, user_id=user_id).first()


@sensors_bp.get('/readings')
@jwt_required()
def get_readings():
    user_id = int(get_jwt_identity())
    farm_id = request.args.get('farm_id', type=int)

    if farm_id is not None:
        farm = _require_owned_farm(user_id, farm_id)
        if not farm:
            return jsonify(error='Farm not found'), 404
        query = SensorReading.query.filter_by(farm_id=farm_id)
    else:
        query = (
            SensorReading.query.join(Farm)
            .filter(Farm.user_id == user_id)
        )

    query = query.order_by(SensorReading.recorded_at.desc())
    limit = request.args.get('limit', type=int)
    if limit is not None:
        if limit < 1:
            return jsonify(error='limit must be a positive integer'), 400
        query = query.limit(min(limit, 1000))

    readings = query.all()
    return jsonify([_serialize_reading(r) for r in readings])


@sensors_bp.post('/readings')
@jwt_required()
def save_reading():
    data = request.get_json(silent=True) or {}
    user_id = int(get_jwt_identity())
    farm_id = data.get('farm_id')

    if farm_id is None:
        return jsonify(error='farm_id is required'), 400

    farm = _require_owned_farm(user_id, int(farm_id))
    if not farm:
        return jsonify(error='Farm not found'), 404

    fields = ('temperature', 'humidity', 'soil_moisture')
    missing = [field for field in fields if data.get(field) is None]
    if missing:
        return jsonify(error='temperature, humidity and soil_moisture are required'), 400

    for field in fields:
        value = data[field]
        if value is None or value == '':
            return jsonify(error=f'{field} is required'), 400
        try:
            float(value)
        except (TypeError, ValueError):
            return jsonify(error=f'{field} must be numeric'), 400

    reading = SensorReading(
        farm_id=farm.id,
        temperature=float(data['temperature']),
        humidity=float(data['humidity']),
        soil_moisture=float(data['soil_moisture']),
    )
    db.session.add(reading)
    db.session.commit()

    return jsonify(
        id=reading.id,
        temperature=float(reading.temperature),
        humidity=float(reading.humidity),
        soil_moisture=float(reading.soil_moisture),
        recorded_at=reading.recorded_at.isoformat()
    ), 201


@sensors_bp.get('/status')
@jwt_required(optional=True)
def get_arduino_status():
    try:
        from services.arduino_service import get_arduino
    except ImportError:
        from backend.services.arduino_service import get_arduino

    arduino = get_arduino()
    arduino.connect()
    status = arduino.get_status()
    return jsonify(status)


@sensors_bp.get('/farms/<int:farm_id>/latest')
@jwt_required()
def get_farm_latest_reading(farm_id):
    user_id = int(get_jwt_identity())
    farm = _require_owned_farm(user_id, farm_id)
    if not farm:
        return jsonify(error='Farm not found'), 404

    reading = (
        SensorReading.query
        .filter_by(farm_id=farm_id)
        .order_by(SensorReading.recorded_at.desc())
        .first()
    )

    payload = _serialize_reading(reading) if reading is not None else None
    if not payload or not payload['fresh']:
        return jsonify({
            'farm_id': farm_id,
            'status': 'waiting',
            'message': 'Waiting for Arduino input',
            'reading': payload,
            'connected': False,
            'fresh': False,
            'temperature': None,
            'humidity': None,
            'soil_moisture': None,
        })

    return jsonify({
        'farm_id': farm_id,
        'status': 'connected',
        'message': 'Arduino input received',
        'reading': payload,
        'connected': True,
        'fresh': True,
        'temperature': payload['temperature'],
        'humidity': payload['humidity'],
        'soil_moisture': payload['soil_moisture'],
        'recorded_at': payload['recorded_at'],
    })


@sensors_bp.get('/farms/<int:farm_id>/status')
@jwt_required()
def get_farm_sensor_status(farm_id):
    user_id = int(get_jwt_identity())
    farm = _require_owned_farm(user_id, farm_id)
    if not farm:
        return jsonify(error='Farm not found'), 404

    latest = (
        SensorReading.query
        .filter_by(farm_id=farm_id)
        .order_by(SensorReading.recorded_at.desc())
        .first()
    )

    try:
        from services.arduino_service import get_arduino
    except ImportError:
        from backend.services.arduino_service import get_arduino

    arduino = get_arduino()
    arduino_status = arduino.get_status()

    payload = _serialize_reading(latest) if latest else None
    return jsonify({
        'farm_id': farm_id,
        'connected': arduino_status.get('connected', False),
        'status': arduino_status.get('status', 'waiting'),
        'latest_reading_timestamp': latest.recorded_at.isoformat() if latest else None,
        'has_data': latest is not None,
        'reading': payload,
        'temperature': payload['temperature'] if payload else None,
        'humidity': payload['humidity'] if payload else None,
        'soil_moisture': payload['soil_moisture'] if payload else None,
        'message': 'Waiting for Arduino input' if latest is None else 'Arduino input received',
    })


@sensors_bp.post('/arduino/sensor-data')
def arduino_sensor_data():
    data = request.get_json(silent=True) or {}

    configured_key = os.getenv('ARDUINO_SENSOR_KEY')
    provided_key = request.headers.get('X-Sensor-Key')
    if configured_key and provided_key != configured_key:
        return jsonify(error='Unauthorized'), 401

    payload = {
        'temperature': data.get('temperature'),
        'humidity': data.get('humidity'),
        'soil_moisture': data.get('soil_moisture'),
    }

    missing = [key for key, value in payload.items() if value is None]
    if missing:
        return jsonify(error=f'Missing sensor fields: {", ".join(missing)}'), 400

    farm_id = data.get('farm_id') or request.headers.get('X-Farm-Id')
    if farm_id is None:
        return jsonify(error='farm_id is required to save sensor readings'), 400
    try:
        farm_id = int(farm_id)
    except (TypeError, ValueError):
        return jsonify(error='farm_id must be an integer'), 400

    farm = db.session.get(Farm, farm_id)
    if farm is None:
        return jsonify(error='Farm not found'), 404

    reading = SensorReading(
        farm_id=farm.id,
        temperature=float(payload['temperature']),
        humidity=float(payload['humidity']),
        soil_moisture=float(payload['soil_moisture']),
    )
    db.session.add(reading)
    db.session.commit()

    timestamp = datetime.utcnow().isoformat(timespec='seconds')
    print(
        f"[Arduino Sensor] {timestamp} | farm_id={farm.id} | "
        f"temperature={payload['temperature']} C | "
        f"humidity={payload['humidity']}% | "
        f"soil_moisture={payload['soil_moisture']}%",
        flush=True,
    )
    return jsonify({
        'status': 'accepted',
        'farm_id': farm.id,
        'reading': _serialize_reading(reading),
    })
