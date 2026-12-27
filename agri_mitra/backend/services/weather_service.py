from datetime import datetime
import requests
from flask import current_app


def get_weather(latitude, longitude):
    key = current_app.config.get('OPENWEATHER_API_KEY')
    if not key:
        raise RuntimeError('OPENWEATHER_API_KEY is missing')

    # 1. Current Weather
    response = requests.get(
        'https://api.openweathermap.org/data/2.5/weather',
        params={'lat': latitude, 'lon': longitude, 'appid': key, 'units': 'metric'},
        timeout=15,
    )
    response.raise_for_status()
    data = response.json()

    rain = data.get('rain', {})
    rainfall_mm = rain.get('1h')
    rainfall_period_hours = 1
    if rainfall_mm is None:
        rainfall_mm = rain.get('3h')
        rainfall_period_hours = 3
    if rainfall_mm is None:
        rainfall_mm = 0

    wind_ms = data.get('wind', {}).get('speed', 0)
    wind_kmh = round(wind_ms * 3.6, 1)

    result = {
        'location': data.get('name'),
        'temperature': round(data['main'].get('temp', 25), 1),
        'temp_max': round(data['main'].get('temp_max', 28)),
        'temp_min': round(data['main'].get('temp_min', 19)),
        'humidity': data['main'].get('humidity', 60),
        'rainfall': rainfall_mm,
        'rainfall_mm': rainfall_mm,
        'rainfall_period_hours': rainfall_period_hours,
        'description': data.get('weather', [{}])[0].get('description', 'Sunny').title(),
        'icon': data.get('weather', [{}])[0].get('icon', '01d'),
        'wind_speed': wind_ms,
        'wind_kmh': wind_kmh,
        'feels_like': round(data['main'].get('feels_like', 25), 1),
        'rain_chance': 10,
        'forecast_5d': [],
    }

    # 2. 5-Day Forecast
    try:
        f_res = requests.get(
            'https://api.openweathermap.org/data/2.5/forecast',
            params={'lat': latitude, 'lon': longitude, 'appid': key, 'units': 'metric'},
            timeout=10,
        )
        if f_res.status_code == 200:
            f_data = f_res.json()
            daily_buckets = {}
            for item in f_data.get('list', []):
                dt_txt = item.get('dt_txt', '')
                date_str = dt_txt.split(' ')[0] if ' ' in dt_txt else ''
                if not date_str:
                    continue
                temp = item.get('main', {}).get('temp', 25)
                pop = item.get('pop', 0)
                icon = item.get('weather', [{}])[0].get('icon', '01d')
                desc = item.get('weather', [{}])[0].get('main', 'Clear')

                if date_str not in daily_buckets:
                    dt_obj = datetime.strptime(date_str, '%Y-%m-%d')
                    day_name = dt_obj.strftime('%a')
                    daily_buckets[date_str] = {
                        'date': date_str,
                        'day': day_name,
                        'temps': [],
                        'pops': [],
                        'icon': icon,
                        'description': desc,
                    }
                daily_buckets[date_str]['temps'].append(temp)
                daily_buckets[date_str]['pops'].append(pop)

            days_list = list(daily_buckets.values())[:5]
            if days_list:
                days_list[0]['day'] = 'Today'
                max_pop = max(days_list[0]['pops'] or [0.1])
                result['rain_chance'] = int(max_pop * 100)

            for d in days_list:
                temps = d['temps'] or [25]
                result['forecast_5d'].append({
                    'day': d['day'],
                    'temp_max': round(max(temps)),
                    'temp_min': round(min(temps)),
                    'icon': d['icon'],
                    'description': d['description'],
                })
    except Exception as e:
        current_app.logger.warning(f"5-day forecast fetch fallback: {e}")

    # Fallback 5-day forecast if openweather forecast failed
    if not result['forecast_5d']:
        today_max = result['temp_max'] or 28
        today_min = result['temp_min'] or 19
        result['forecast_5d'] = [
            {'day': 'Today', 'temp_max': today_max, 'temp_min': today_min, 'icon': '01d', 'description': 'Sunny'},
            {'day': 'Tue', 'temp_max': today_max - 1, 'temp_min': today_min + 1, 'icon': '02d', 'description': 'Partly Cloudy'},
            {'day': 'Wed', 'temp_max': today_max - 2, 'temp_min': today_min, 'icon': '10d', 'description': 'Rain'},
            {'day': 'Thu', 'temp_max': today_max - 1, 'temp_min': today_min, 'icon': '02d', 'description': 'Partly Cloudy'},
            {'day': 'Fri', 'temp_max': today_max, 'temp_min': today_min + 1, 'icon': '01d', 'description': 'Sunny'},
        ]

    return result
