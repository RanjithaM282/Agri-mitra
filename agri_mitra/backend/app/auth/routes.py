import re
import secrets
from datetime import datetime, timezone, timedelta

from flask import Blueprint, jsonify, request
from flask_jwt_extended import (
    create_access_token,
    get_jwt,
    get_jwt_identity,
    jwt_required,
)

from ..extensions import db
from ..models import RevokedToken, User


auth_bp = Blueprint('auth', __name__)

EMAIL_PATTERN = re.compile(r'^[^\s@]+@[^\s@]+\.[^\s@]+$')

# Reset tokens are valid for 30 minutes.
RESET_TOKEN_EXPIRY_MINUTES = 30


def validation_error(message, fields=None):
    body = {'error': message}
    if fields:
        body['fields'] = fields
    return jsonify(body), 400


@auth_bp.post('/register')
def register():
    data = request.get_json(silent=True) or {}

    name = str(data.get('full_name', '')).strip()
    email = str(data.get('email', '')).strip().lower()
    password = str(data.get('password', ''))

    fields = []

    if not name:
        fields.append('full_name')

    if not EMAIL_PATTERN.match(email):
        fields.append('email')

    if len(password) < 8:
        fields.append('password')

    if fields:
        return validation_error(
            'Please correct the highlighted fields',
            fields
        )

    if User.query.filter_by(email=email).first():
        return jsonify(error='Email already registered'), 409

    user = User(
        full_name=name,
        email=email,
        phone=str(data.get('phone', '')).strip() or None
    )

    user.set_password(password)

    try:
        db.session.add(user)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify(
            error='Unable to create account with those details'
        ), 409

    return jsonify(
        token=create_access_token(identity=str(user.id)),
        user=user.to_dict()
    ), 201


@auth_bp.post('/login')
def login():
    data = request.get_json(silent=True) or {}

    email = str(data.get('email', '')).strip().lower()
    password = str(data.get('password', ''))

    if not EMAIL_PATTERN.match(email) or not password:
        return validation_error(
            'Email and password are required',
            ['email', 'password']
        )

    user = User.query.filter_by(email=email).first()

    if not user or not user.check_password(password):
        return jsonify(error='Invalid email or password'), 401

    return jsonify(
        token=create_access_token(identity=str(user.id)),
        user=user.to_dict()
    )


@auth_bp.post('/forgot-password')
def forgot_password():
    """
    Start the password reset process.

    For development, the reset token is returned in the response.
    In production, this token should be sent through email instead.
    """

    data = request.get_json(silent=True) or {}

    email = str(data.get('email', '')).strip().lower()

    if not EMAIL_PATTERN.match(email):
        return validation_error(
            'Please enter a valid email address',
            ['email']
        )

    user = User.query.filter_by(email=email).first()

    # Do not reveal whether an email exists.
    if not user:
        return jsonify(
            message='If an account exists for this email, a password reset link has been created.'
        )

    # Generate a secure random token.
    reset_token = secrets.token_urlsafe(32)

    # Store token information on the user object.
    #
    # This requires reset_token and reset_token_expires_at
    # columns to exist on the User model.
    user.reset_token = reset_token
    user.reset_token_expires_at = (
        datetime.now(timezone.utc).replace(tzinfo=None)
        + timedelta(minutes=RESET_TOKEN_EXPIRY_MINUTES)
    )

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify(
            error='Unable to create password reset request'
        ), 500

    return jsonify(
        message='Password reset request created',
        reset_token=reset_token,
        expires_in_minutes=RESET_TOKEN_EXPIRY_MINUTES
    )


@auth_bp.post('/reset-password')
def reset_password():
    """
    Reset the password using a valid reset token.
    """

    data = request.get_json(silent=True) or {}

    token = str(data.get('token', '')).strip()
    new_password = str(data.get('password', ''))

    fields = []

    if not token:
        fields.append('token')

    if len(new_password) < 8:
        fields.append('password')

    if fields:
        return validation_error(
            'Please provide a valid reset token and a password of at least 8 characters',
            fields
        )

    user = User.query.filter_by(reset_token=token).first()

    if not user:
        return jsonify(
            error='Invalid or expired password reset link'
        ), 400

    now = datetime.now(timezone.utc).replace(tzinfo=None)

    if (
        not user.reset_token_expires_at
        or user.reset_token_expires_at < now
    ):
        user.reset_token = None
        user.reset_token_expires_at = None
        db.session.commit()

        return jsonify(
            error='This password reset link has expired'
        ), 400

    user.set_password(new_password)

    # Make the token one-time-use.
    user.reset_token = None
    user.reset_token_expires_at = None

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify(
            error='Unable to reset password'
        ), 500

    return jsonify(
        message='Password reset successfully. You can now sign in.'
    )


@auth_bp.post('/logout')
@jwt_required()
def logout():
    claims = get_jwt()

    expires_at = datetime.fromtimestamp(
        claims['exp'],
        tz=timezone.utc
    ).replace(tzinfo=None)

    if not RevokedToken.query.filter_by(
        jti=claims['jti']
    ).first():

        db.session.add(
            RevokedToken(
                jti=claims['jti'],
                user_id=int(get_jwt_identity()),
                expires_at=expires_at
            )
        )

        db.session.commit()

    return jsonify(message='Logged out successfully')


@auth_bp.get('/me')
@jwt_required()
def me():
    user = db.session.get(
        User,
        int(get_jwt_identity())
    )

    return (
        jsonify(user=user.to_dict())
        if user
        else (jsonify(error='User not found'), 404)
    )