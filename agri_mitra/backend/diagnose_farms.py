#!/usr/bin/env python
"""Diagnose farm coordinates and weather readiness."""

import sys
from app import create_app
from app.models import User, Farm

app = create_app('development')

with app.app_context():
    # Count farms by coordinate status
    farms_total = Farm.query.count()
    farms_with_coords = Farm.query.filter(
        Farm.latitude.isnot(None),
        Farm.longitude.isnot(None)
    ).count()
    farms_without_coords = farms_total - farms_with_coords
    
    print("=== FARM COORDINATE STATUS ===")
    print(f"Total farms: {farms_total}")
    print(f"Farms with coordinates: {farms_with_coords}")
    print(f"Farms without coordinates: {farms_without_coords}")
    print()
    
    if farms_without_coords > 0:
        print("Farms missing coordinates:")
        farms = Farm.query.filter(
            (Farm.latitude.is_(None)) | (Farm.longitude.is_(None))
        ).all()
        for farm in farms[:10]:
            user = farm.user
            print(f"  • {farm.farm_name} (id={farm.id}, user={user.email if user else 'unknown'})")
            print(f"    Location: {farm.village or 'N/A'}, {farm.district or 'N/A'}, {farm.state or 'N/A'}")
    print()
    
    print("Farms with valid weather data:")
    farms = Farm.query.filter(
        (Farm.latitude.isnot(None)) & (Farm.longitude.isnot(None))
    ).all()
    for farm in farms[:10]:
        user = farm.user
        print(f"  ✓ {farm.farm_name} (id={farm.id}, user={user.email if user else 'unknown'})")
        print(f"    Coordinates: {farm.latitude}, {farm.longitude}")
    print()
    
    print("=== ACTION REQUIRED ===")
    if farms_without_coords > 0:
        print(f"⚠ {farms_without_coords} farm(s) need location data to use weather features.")
        print("  1. Go to the farm edit page")
        print("  2. Use 'Search Location' to find your farm area")
        print("  3. Click on the map to confirm the location")
        print("  4. Save the farm")
    else:
        print("✓ All farms have coordinates and should show weather data.")
