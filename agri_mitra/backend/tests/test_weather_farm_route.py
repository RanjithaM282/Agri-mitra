import os
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app


class WeatherFarmRouteTests(unittest.TestCase):
    def setUp(self):
        self.app = create_app('testing')
        self.app.config.update({'OPENWEATHER_API_KEY': 'test-key'})
        self.client = self.app.test_client()

    def register(self, email='farmer@example.com', password='secret123', phone='9876543210'):
        resp = self.client.post('/api/auth/register', json={
            'full_name': 'Test Farmer',
            'email': email,
            'phone': phone,
            'password': password,
        })
        self.assertEqual(resp.status_code, 201, resp.get_data(as_text=True))
        return resp.get_json()['token']

    def create_farm(self, headers, payload):
        resp = self.client.post('/api/farms', headers=headers, json=payload)
        self.assertEqual(resp.status_code, 201, resp.get_data(as_text=True))
        return resp.get_json()['id']

    @patch('services.weather_service.requests.get')
    def test_weather_uses_authenticated_farm_coordinates(self, mock_get):
        token = self.register(email='owner@example.com')
        headers = {'Authorization': f'Bearer {token}'}

        farm_id = self.create_farm(headers, {
            'farm_name': 'Owner Farm',
            'area_acres': 2.5,
            'village': 'Kollegala',
            'district': 'Chamarajanagar',
            'state': 'Karnataka',
            'latitude': 12.19,
            'longitude': 77.17,
        })

        class DummyResponse:
            def raise_for_status(self):
                return None

            def json(self):
                return {
                    'name': 'Kollegala',
                    'main': {'temp': 29.5, 'humidity': 68, 'feels_like': 30.1},
                    'rain': {'1h': 2.5},
                    'weather': [{'description': 'scattered clouds'}],
                    'wind': {'speed': 5.4},
                }

        mock_get.return_value = DummyResponse()

        resp = self.client.get(f'/api/weather/farms/{farm_id}', headers=headers)
        self.assertEqual(resp.status_code, 200, resp.get_data(as_text=True))
        self.assertEqual(resp.get_json()['location'], 'Kollegala')
        self.assertEqual(resp.get_json()['temperature'], 29.5)
        self.assertEqual(resp.get_json()['rainfall_mm'], 2.5)
        self.assertEqual(resp.get_json()['rainfall_period_hours'], 1)
        mock_get.assert_called_once()

    @patch('services.weather_service.requests.get')
    def test_weather_falls_back_to_three_hour_rainfall_in_mm(self, mock_get):
        token = self.register(email='rainfall@example.com')
        headers = {'Authorization': f'Bearer {token}'}
        farm_id = self.create_farm(headers, {
            'farm_name': 'Rainfall Farm',
            'latitude': 12.19,
            'longitude': 77.17,
            'state': 'Karnataka',
        })

        class DummyResponse:
            def raise_for_status(self):
                return None

            def json(self):
                return {
                    'name': 'Kollegala',
                    'main': {'temp': 29.5, 'humidity': 68, 'feels_like': 30.1},
                    'rain': {'3h': 4.2},
                    'weather': [{'description': 'light rain'}],
                    'wind': {'speed': 5.4},
                }

        mock_get.return_value = DummyResponse()

        response = self.client.get(
            f'/api/weather/farms/{farm_id}',
            headers=headers,
        )
        self.assertEqual(response.status_code, 200, response.get_data(as_text=True))
        self.assertEqual(response.get_json()['rainfall_mm'], 4.2)
        self.assertEqual(response.get_json()['rainfall_period_hours'], 3)

    def test_weather_requires_valid_farm_location(self):
        token = self.register(email='missingcoords@example.com')
        headers = {'Authorization': f'Bearer {token}'}
        farm_id = self.create_farm(headers, {
            'farm_name': 'No Coordinates Farm',
            'area_acres': 1.0,
            'village': 'Test Village',
            'state': 'Karnataka',
        })

        resp = self.client.get(f'/api/weather/farms/{farm_id}', headers=headers)
        self.assertEqual(resp.status_code, 400, resp.get_data(as_text=True))
        self.assertIn('Weather requires a valid farm location.', resp.get_json()['error'])

    def test_weather_rejects_other_users_farm(self):
        owner_token = self.register(email='owner2@example.com', phone='9876543211')
        other_token = self.register(email='other2@example.com', phone='9876543212')
        owner_headers = {'Authorization': f'Bearer {owner_token}'}
        other_headers = {'Authorization': f'Bearer {other_token}'}

        farm_id = self.create_farm(owner_headers, {
            'farm_name': 'Owner Farm 2',
            'area_acres': 3,
            'village': 'Mysuru',
            'district': 'Mysuru',
            'state': 'Karnataka',
            'latitude': 12.3,
            'longitude': 76.6,
        })

        resp = self.client.get(f'/api/weather/farms/{farm_id}', headers=other_headers)
        self.assertEqual(resp.status_code, 404, resp.get_data(as_text=True))


if __name__ == '__main__':
    unittest.main()
