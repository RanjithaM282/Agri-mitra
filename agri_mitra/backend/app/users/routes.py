from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required
from ..extensions import db
from ..models import User

users_bp = Blueprint('users', __name__)


@users_bp.get('/profile')
@jwt_required()
def profile():
    user = db.session.get(User, int(get_jwt_identity()))
    return jsonify(user=user.to_dict()) if user else (jsonify(error='User not found'), 404)


@users_bp.put('/profile')
@jwt_required()
def update_profile():
    user = db.session.get(User, int(get_jwt_identity()))
    if not user:
        return jsonify(error='User not found'), 404
    data = request.get_json(silent=True) or {}
    for field in ('full_name', 'phone', 'preferred_language'):
        if field in data:
            setattr(user, field, data[field])
    db.session.commit()
    return jsonify(user=user.to_dict())
