#!/usr/bin/env python
"""Test the farm-scoped weather endpoint with the real API key."""

import sys
from unittest.mock import patch
from app import create_app
from app.models import User, Farm
from flask_jwt_extended import create_access_token

app = create_app('testing')
import os

app.config.update({
    'OPENWEATHER_API_KEY': os.getenv('OPENWEATHER_API_KEY')
})

with app.app_context():
    from app.extensions import db
    
    # Create test user
    user = User(full_name='Test User', email='test2@example.com', phone='9876543211')
    user.set_password('testpass123')
    db.session.add(user)
    db.session.commit()
    
    # Create test farm with coordinates
    farm_with_coords = Farm(
        user_id=user.id,
        farm_name='Farm With Coords',
        latitude=12.19,
        longitude=77.17,
        state='Karnataka',
        district='Chamarajanagar',
        village='Kollegala',
    )
    db.session.add(farm_with_coords)
    db.session.commit()
    
    # Create token
    token = create_access_token(identity=str(user.id))
    headers = {'Authorization': f'Bearer {token}'}
    
    client = app.test_client()
    
    print('Testing farm-scoped weather endpoint with real API key')
    print(f'Farm: id={farm_with_coords.id}, lat={farm_with_coords.latitude}, lon={farm_with_coords.longitude}')
    print()
    
    resp = client.get(f'/api/weather/farms/{farm_with_coords.id}', headers=headers)
    print(f'Status: {resp.status_code}')
    data = resp.get_json()
    print(f'Response:')
    for key, value in data.items():
        if key != 'error':
            print(f'  {key}: {value}')
        else:
            print(f'  ERROR: {value}')
