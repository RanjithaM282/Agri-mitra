#!/usr/bin/env python
"""Quick test of OpenWeather API connectivity."""

import sys
import requests
from app.config import config

cfg = config['development']
key = cfg.OPENWEATHER_API_KEY

if not key:
    print('ERROR: OPENWEATHER_API_KEY not loaded')
    sys.exit(1)

print(f'Testing OpenWeather API with key: {key[:10]}...')

# Test coordinates: Kollegala, Karnataka
lat, lon = 12.19, 77.17

try:
    url = f'https://api.openweathermap.org/data/2.5/weather?lat={lat}&lon={lon}&appid={key}&units=metric'
    r = requests.get(url, timeout=10)
    print(f'Status: {r.status_code}')
    if r.status_code == 200:
        data = r.json()
        print(f'Location: {data.get("name")}')
        print(f'Temp: {data["main"].get("temp")}°C')
        print('✓ Weather API is working')
    else:
        print(f'Error response: {r.text[:200]}')
except Exception as e:
    print(f'Exception: {type(e).__name__}: {e}')
    sys.exit(1)
