#!/usr/bin/env python
"""Test the farm-scoped weather endpoint."""

import sys
from app import create_app
from app.models import User, Farm
from flask_jwt_extended import create_access_token

app = create_app('testing')
app.config.update({'OPENWEATHER_API_KEY': 'test-key'})

with app.app_context():
    from app.extensions import db
    
    # Create test user
    user = User(full_name='Test User', email='test@example.com', phone='9876543210')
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
    
    # Create test farm without coordinates
    farm_without_coords = Farm(
        user_id=user.id,
        farm_name='Farm Without Coords',
        state='Karnataka',
        district='Chamarajanagar',
        village='Kollegala',
    )
    db.session.add(farm_without_coords)
    db.session.commit()
    
    # Create token
    token = create_access_token(identity=str(user.id))
    headers = {'Authorization': f'Bearer {token}'}
    
    client = app.test_client()
    
    print(f'Testing with user_id={user.id}')
    print(f'Farm with coords: id={farm_with_coords.id}')
    print(f'Farm without coords: id={farm_without_coords.id}')
    print()
    
    # Test 1: Valid farm with coordinates
    print('Test 1: Valid farm with coordinates')
    resp = client.get(f'/api/weather/farms/{farm_with_coords.id}', headers=headers)
    print(f'Status: {resp.status_code}')
    print(f'Response: {resp.get_json()}')
    print()
    
    # Test 2: Farm without coordinates
    print('Test 2: Farm without coordinates')
    resp = client.get(f'/api/weather/farms/{farm_without_coords.id}', headers=headers)
    print(f'Status: {resp.status_code}')
    print(f'Response: {resp.get_json()}')
    print()
    
    # Test 3: Nonexistent farm
    print('Test 3: Nonexistent farm')
    resp = client.get(f'/api/weather/farms/99999', headers=headers)
    print(f'Status: {resp.status_code}')
    print(f'Response: {resp.get_json()}')
