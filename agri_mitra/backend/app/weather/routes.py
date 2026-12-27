from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required
from services.weather_service import get_weather
from ..models import Farm

weather_bp = Blueprint('weather', __name__)


@weather_bp.get('')
@jwt_required()
def weather():
    latitude = request.args.get('lat', type=float)
    longitude = request.args.get('lon', type=float)
    if latitude is None or longitude is None:
        return jsonify(error='lat and lon are required'), 400
    try:
        return jsonify(get_weather(latitude, longitude))
    except Exception as error:
        return jsonify(error='Weather API failed', details=str(error)), 502


@weather_bp.get('/farms/<int:farm_id>')
@jwt_required()
def farm_weather(farm_id):
    user_id = int(get_jwt_identity())
    farm = Farm.query.filter_by(id=farm_id, user_id=user_id).first()
    if farm is None:
        return jsonify(error='Farm not found'), 404
    if farm.latitude is None or farm.longitude is None:
        return jsonify(error='Weather requires a valid farm location.'), 400

    try:
        return jsonify(get_weather(float(farm.latitude), float(farm.longitude)))
    except Exception as error:
        return jsonify(error='Weather API failed', details=str(error)), 502
