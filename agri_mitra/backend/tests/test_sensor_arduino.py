"""Tests for Arduino sensor integration."""

from __future__ import annotations
import os
import sys
import unittest
from datetime import date, datetime, timedelta
from unittest.mock import Mock, patch, MagicMock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import _persist_arduino_reading, create_app
from app.extensions import db
from app.models import CropRecommendation, User
from services.arduino_service import ArduinoSensor, init_arduino


class SensorIntegrationTests(unittest.TestCase):
    """Test suite for Arduino sensor endpoints with authentication and ownership checks."""

    def setUp(self):
        self.app = create_app('testing')
        self.app.config.update({
            'OPENWEATHER_API_KEY': 'test-key',
            'GEMINI_API_KEY': 'test-key',
        })
        self.client = self.app.test_client()

    def auth_headers(self, token):
        return {'Authorization': f'Bearer {token}'}

    def register(self, email='farmer@example.com', phone='9876543210', password='secret123'):
        resp = self.client.post('/api/auth/register', json={
            'full_name': 'Test Farmer',
            'email': email,
            'phone': phone,
            'password': password,
        })
        self.assertEqual(resp.status_code, 201, resp.get_data(as_text=True))
        return resp.get_json()['token']

    def create_farm(self, headers, **data):
        payload = {
            'farm_name': data.get('farm_name', 'Test Farm'),
            'area_acres': data.get('area_acres', 2.5),
            'state': data.get('state', 'Karnataka'),
            'district': data.get('district', 'Chamarajanagar'),
            'village': data.get('village', 'Kollegala'),
            'latitude': data.get('latitude', 12.19),
            'longitude': data.get('longitude', 77.17),
        }
        resp = self.client.post('/api/farms', headers=headers, json=payload)
        self.assertEqual(resp.status_code, 201, resp.get_data(as_text=True))
        return resp.get_json()['id']

    def test_unauthenticated_sensor_api_rejected(self):
        """Sensor endpoints require JWT authentication."""
        resp = self.client.get('/api/sensors/status')
        self.assertEqual(resp.status_code, 401)

        resp = self.client.get('/api/sensors/farms/1/latest')
        self.assertEqual(resp.status_code, 401)

    def test_authenticated_farmer_can_access_own_farm_sensor_data(self):
        """Authenticated farmer can access their own farm's sensor readings."""
        token = self.register(email='owner@example.com', phone='9876543211')
        headers = self.auth_headers(token)

        farm_id = self.create_farm(headers)

        # Save a test reading
        resp = self.client.post('/api/sensors/readings', headers=headers, json={
            'farm_id': farm_id,
            'temperature': 27.5,
            'humidity': 65.0,
            'soil_moisture': 45.0,
        })
        self.assertEqual(resp.status_code, 201, resp.get_data(as_text=True))

        # Retrieve the reading
        resp = self.client.get(f'/api/sensors/farms/{farm_id}/latest', headers=headers)
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertEqual(data['temperature'], 27.5)
        self.assertEqual(data['humidity'], 65.0)
        self.assertEqual(data['soil_moisture'], 45.0)

    def test_farmer_cannot_access_another_farmers_sensor_data(self):
        """Farmer A cannot access Farmer B's sensor data."""
        # Create Farmer A with a farm
        token_a = self.register(email='farmer_a@example.com', phone='9876543212')
        headers_a = self.auth_headers(token_a)
        farm_id_a = self.create_farm(headers_a, farm_name='Farm A')

        # Save a reading for Farm A
        self.client.post('/api/sensors/readings', headers=headers_a, json={
            'farm_id': farm_id_a,
            'temperature': 28.0,
            'humidity': 70.0,
            'soil_moisture': 50.0,
        })

        # Create Farmer B (different user)
        token_b = self.register(email='farmer_b@example.com', phone='9876543213')
        headers_b = self.auth_headers(token_b)

        # Farmer B tries to access Farmer A's farm sensors
        resp = self.client.get(f'/api/sensors/farms/{farm_id_a}/latest', headers=headers_b)
        self.assertEqual(resp.status_code, 404)

    def test_sensor_latest_with_no_data_returns_waiting_state(self):
        """When no Arduino data, endpoint returns explicit 'waiting' state (no fake values)."""
        token = self.register(email='nodata@example.com', phone='9876543214')
        headers = self.auth_headers(token)
        farm_id = self.create_farm(headers)

        # Don't save any readings — expect waiting state
        resp = self.client.get(f'/api/sensors/farms/{farm_id}/latest', headers=headers)
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertEqual(data['status'], 'waiting')
        self.assertEqual(data['message'], 'Waiting for Arduino input')
        self.assertIsNone(data['reading'])
        # Crucially: no fake values like 0, 25, 50, etc.

    def test_arduino_status_endpoint_returns_connection_state(self):
        """Arduino status endpoint returns current connection state."""
        token = self.register(email='status@example.com', phone='9876543215')
        headers = self.auth_headers(token)

        with patch('services.arduino_service.get_arduino') as get_arduino:
            arduino = get_arduino.return_value
            arduino.get_status.return_value = {
                'connected': False,
                'fresh': False,
                'status': 'waiting',
                'last_reading_at': None,
            }
            resp = self.client.get('/api/sensors/status', headers=headers)

        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        # Should have connection fields
        self.assertIn('connected', data)
        self.assertIn('status', data)
        self.assertIn('last_reading_at', data)
        arduino.connect.assert_called_once()

    def test_arduino_parses_labeled_serial_output(self):
        """The current firmware's labeled serial lines become one live reading."""
        arduino = ArduinoSensor()

        arduino._process_line('Raw Soil Value: 1010')
        arduino._process_line('Soil Moisture: 0%')
        arduino._process_line('Temperature: 30.90 C')
        arduino._process_line('Humidity: 59.20 %')

        self.assertEqual(arduino.get_latest_reading(), {
            'temperature': 30.9,
            'humidity': 59.2,
            'soil_moisture': 0.0,
        })
        status = arduino.get_status()
        self.assertTrue(status['connected'])
        self.assertTrue(status['fresh'])
        self.assertEqual(status['reading']['soil_moisture'], 0.0)

    def test_arduino_parses_json_without_dht_valid_flag(self):
        """JSON readings with DHT values remain valid without the optional flag."""
        arduino = ArduinoSensor()

        arduino._process_line(
            '{"temperature": 25.5, "humidity": 60, "soil_moisture": 40}'
        )

        self.assertEqual(arduino.get_latest_reading(), {
            'temperature': 25.5,
            'humidity': 60.0,
            'soil_moisture': 40.0,
        })

    def test_arduino_reports_and_clears_dht_sensor_error(self):
        arduino = ArduinoSensor()

        arduino._process_line(
            '{"temperature":null,"humidity":null,"soil_moisture":42,'
            '"dht_valid":false}'
        )
        self.assertIn('DHT sensor returned no temperature/humidity', arduino.get_status()['dht_error'])

        arduino._process_line(
            '{"temperature":25.5,"humidity":60,"soil_moisture":42,'
            '"dht_valid":true}'
        )
        self.assertIsNone(arduino.get_status()['dht_error'])

    def test_labeled_soil_reading_is_published_when_dht_reports_error(self):
        persisted_readings = []
        arduino = ArduinoSensor(on_reading=persisted_readings.append)

        arduino._process_line('Raw Soil Value: 383')
        arduino._process_line('Soil Moisture: 83%')
        arduino._process_line('DHT Error')

        status = arduino.get_status()
        self.assertTrue(status['connected'])
        self.assertEqual(status['reading'], {
            'temperature': None,
            'humidity': None,
            'soil_moisture': 83.0,
        })
        self.assertIn('DHT Error reported by Arduino', status['dht_error'])
        self.assertEqual(persisted_readings, [status['reading']])

    def test_startup_prints_not_connected_and_starts_retry(self):
        with patch('services.arduino_service.get_arduino') as get_arduino:
            arduino = get_arduino.return_value
            arduino.connect.return_value = False
            arduino.get_status.return_value = {'last_error': 'Port COM3 is busy'}

            with patch('builtins.print') as print_output:
                self.assertFalse(init_arduino())

        print_output.assert_called_once_with(
            '[Arduino] Not connected: Port COM3 is busy',
            flush=True,
        )
        arduino._start_reader.assert_called_once()

    def test_arduino_reading_callback_persists_for_every_farm(self):
        token = self.register(email='sensor-farms@example.com', phone='9876543230')
        headers = self.auth_headers(token)
        first_farm_id = self.create_farm(headers, farm_name='First Sensor Farm')
        second_farm_id = self.create_farm(headers, farm_name='Second Sensor Farm')

        _persist_arduino_reading(self.app, {
            'temperature': 25.5,
            'humidity': 60.0,
            'soil_moisture': 40.0,
        })

        response = self.client.get('/api/sensors/readings?limit=1', headers=headers)
        self.assertEqual(response.status_code, 200)
        latest = response.get_json()[0]
        self.assertIn(latest['farm_id'], (first_farm_id, second_farm_id))
        self.assertEqual(latest['temperature'], 25.5)
        self.assertEqual(latest['humidity'], 60.0)
        self.assertEqual(latest['soil_moisture'], 40.0)

        from app.models import SensorReading
        with self.app.app_context():
            self.assertEqual(
                SensorReading.query.filter(
                    SensorReading.farm_id.in_([first_farm_id, second_farm_id])
                ).count(),
                2,
            )

    def test_readings_rejects_non_positive_limit(self):
        token = self.register(email='invalid-limit@example.com', phone='9876543231')
        response = self.client.get(
            '/api/sensors/readings?limit=0',
            headers=self.auth_headers(token),
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.get_json()['error'], 'limit must be a positive integer')

    def test_farm_sensor_status_requires_ownership(self):
        """Farm sensor status endpoint requires farm ownership."""
        token_a = self.register(email='owner2@example.com', phone='9876543216')
        headers_a = self.auth_headers(token_a)
        farm_id = self.create_farm(headers_a)

        token_b = self.register(email='other2@example.com', phone='9876543217')
        headers_b = self.auth_headers(token_b)

        # Farmer B cannot check Farmer A's farm sensor status
        resp = self.client.get(f'/api/sensors/farms/{farm_id}/status', headers=headers_b)
        self.assertEqual(resp.status_code, 404)

    def test_farm_sensor_status_returns_valid_data(self):
        """Farm sensor status returns connection state and latest reading info."""
        token = self.register(email='statuscheck@example.com', phone='9876543218')
        headers = self.auth_headers(token)
        farm_id = self.create_farm(headers)

        # Save a reading
        self.client.post('/api/sensors/readings', headers=headers, json={
            'farm_id': farm_id,
            'temperature': 26.0,
            'humidity': 60.0,
            'soil_moisture': 40.0,
        })

        resp = self.client.get(f'/api/sensors/farms/{farm_id}/status', headers=headers)
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertEqual(data['farm_id'], farm_id)
        self.assertIn('connected', data)
        self.assertIn('status', data)
        self.assertTrue(data['has_data'])
        self.assertIsNotNone(data['latest_reading_timestamp'])

    def test_invalid_sensor_values_rejected(self):
        """Invalid temperature/humidity/soil_moisture values are rejected."""
        token = self.register(email='invalid@example.com', phone='9876543219')
        headers = self.auth_headers(token)
        farm_id = self.create_farm(headers)

        # Missing temperature
        resp = self.client.post('/api/sensors/readings', headers=headers, json={
            'farm_id': farm_id,
            'humidity': 70.0,
            'soil_moisture': 50.0,
        })
        self.assertEqual(resp.status_code, 400)

        # Missing humidity
        resp = self.client.post('/api/sensors/readings', headers=headers, json={
            'farm_id': farm_id,
            'temperature': 25.0,
            'soil_moisture': 50.0,
        })
        self.assertEqual(resp.status_code, 400)

        # Missing soil_moisture
        resp = self.client.post('/api/sensors/readings', headers=headers, json={
            'farm_id': farm_id,
            'temperature': 25.0,
            'humidity': 70.0,
        })
        self.assertEqual(resp.status_code, 400)

    def test_sensor_reading_stored_correctly(self):
        """Sensor readings are stored to database with correct farm association."""
        token = self.register(email='storage@example.com', phone='9876543220')
        headers = self.auth_headers(token)
        farm_id = self.create_farm(headers)

        # Save a reading
        resp = self.client.post('/api/sensors/readings', headers=headers, json={
            'farm_id': farm_id,
            'temperature': 29.0,
            'humidity': 75.0,
            'soil_moisture': 55.0,
        })
        self.assertEqual(resp.status_code, 201)
        reading_id = resp.get_json()['id']

        # Retrieve it
        resp = self.client.get('/api/sensors/readings', headers=headers)
        self.assertEqual(resp.status_code, 200)
        readings = resp.get_json()
        self.assertGreater(len(readings), 0)
        found = next((r for r in readings if r['id'] == reading_id), None)
        self.assertIsNotNone(found)
        self.assertEqual(found['farm_id'], farm_id)
        self.assertEqual(found['temperature'], 29.0)

    def test_sensor_reading_freshness_controls_live_connection_state(self):
        """Only readings received within the live window unlock sensor-backed inputs."""
        token = self.register(email='freshness@example.com', phone='9876543223')
        headers = self.auth_headers(token)
        farm_id = self.create_farm(headers)

        saved = self.client.post('/api/sensors/readings', headers=headers, json={
            'farm_id': farm_id,
            'temperature': 27.0,
            'humidity': 65.0,
            'soil_moisture': 45.0,
        })
        self.assertEqual(saved.status_code, 201)

        live = self.client.get(
            f'/api/sensors/readings?farm_id={farm_id}',
            headers=headers,
        ).get_json()[0]
        self.assertTrue(live['connected'])
        self.assertTrue(live['fresh'])

        from app.models import SensorReading
        from app.extensions import db
        with self.app.app_context():
            reading = db.session.get(SensorReading, saved.get_json()['id'])
            reading.recorded_at = datetime.utcnow() - timedelta(minutes=6)
            db.session.commit()

        stale = self.client.get(
            f'/api/sensors/readings?farm_id={farm_id}',
            headers=headers,
        ).get_json()[0]
        self.assertFalse(stale['connected'])
        self.assertFalse(stale['fresh'])

        latest = self.client.get(
            f'/api/sensors/farms/{farm_id}/latest',
            headers=headers,
        ).get_json()
        self.assertEqual(latest['status'], 'waiting')
        self.assertFalse(latest['connected'])
        self.assertIsNotNone(latest['reading'])

    def test_esp32_http_ingestion_saves_fresh_reading_for_farm(self):
        """ESP32 HTTP readings are persisted so farm UI can verify live freshness."""
        token = self.register(email='esp32@example.com', phone='9876543224')
        headers = self.auth_headers(token)
        farm_id = self.create_farm(headers)

        response = self.client.post('/api/sensors/arduino/sensor-data', json={
            'farm_id': farm_id,
            'temperature': 26.5,
            'humidity': 61.0,
            'soil_moisture': 42.0,
        })
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()['status'], 'accepted')
        self.assertTrue(response.get_json()['reading']['fresh'])

        latest = self.client.get(
            f'/api/sensors/readings?farm_id={farm_id}',
            headers=headers,
        ).get_json()[0]
        self.assertTrue(latest['connected'])
        self.assertEqual(latest['temperature'], 26.5)

    def test_esp32_http_ingestion_rejects_unknown_farm_instead_of_fake_success(self):
        """ESP32 upload must fail clearly if its configured farm ID does not exist."""
        response = self.client.post('/api/sensors/arduino/sensor-data', json={
            'farm_id': 987654,
            'temperature': 26.5,
            'humidity': 61.0,
            'soil_moisture': 42.0,
        })
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.get_json()['error'], 'Farm not found')

    def test_recommendation_history_returns_only_owned_farm_records(self):
        """Legacy farm-linked history is visible only to that farm's owner."""
        token = self.register(email='history-owner@example.com', phone='9876543225')
        headers = self.auth_headers(token)
        farm_id = self.create_farm(headers, farm_name='History Farm')

        other_token = self.register(
            email='history-other@example.com',
            phone='9876543226',
        )
        other_farm_id = self.create_farm(
            self.auth_headers(other_token),
            farm_name='Other History Farm',
        )

        with self.app.app_context():
            db.session.add_all([
                CropRecommendation(
                    farm_id=farm_id,
                    recommended_crop='wheat',
                    confidence=0.8,
                ),
                CropRecommendation(
                    farm_id=other_farm_id,
                    recommended_crop='rice',
                    confidence=0.9,
                ),
            ])
            db.session.commit()

        response = self.client.get('/api/recommendations/history', headers=headers)
        self.assertEqual(response.status_code, 200)
        history = response.get_json()
        self.assertEqual(len(history), 1)
        self.assertEqual(history[0]['recommended_crop'], 'wheat')
        self.assertIn('created_at', history[0])

    def test_recommendation_history_includes_unlinked_user_recommendations(self):
        """Recommendations generated without selecting a farm remain in personal history."""
        token = self.register(email='personal-history@example.com', phone='9876543227')
        headers = self.auth_headers(token)

        with self.app.app_context():
            user_id = User.query.filter_by(
                email='personal-history@example.com'
            ).first().id
            db.session.add(CropRecommendation(
                user_id=user_id,
                recommended_crop='maize',
                confidence=0.75,
            ))
            db.session.commit()

        response = self.client.get('/api/recommendations/history', headers=headers)
        self.assertEqual(response.status_code, 200)
        history = response.get_json()
        self.assertEqual(len(history), 1)
        self.assertEqual(history[0]['recommended_crop'], 'maize')

    def test_no_fake_default_values_without_real_data(self):
        """Critical: no fake/default sensor values are shown when Arduino disconnected."""
        token = self.register(email='nofake@example.com', phone='9876543221')
        headers = self.auth_headers(token)
        farm_id = self.create_farm(headers)

        # Fetch without any saved readings
        resp = self.client.get(f'/api/sensors/farms/{farm_id}/latest', headers=headers)
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()

        # Should NOT contain fake values like 0, 25, 50, 65, 100, etc.
        if data.get('reading'):
            reading = data['reading']
            # If there's a reading, it must be from actual data, not fake
            self.assertIsNotNone(reading.get('recorded_at'))
        else:
            # Should explicitly indicate waiting state
            self.assertEqual(data['status'], 'waiting')
            self.assertIsNone(data['reading'])

    def test_readings_filtered_by_farm_id(self):
        """Sensor readings can be filtered by farm_id."""
        token = self.register(email='filter@example.com', phone='9876543222')
        headers = self.auth_headers(token)

        farm1_id = self.create_farm(headers, farm_name='Farm 1')
        farm2_id = self.create_farm(headers, farm_name='Farm 2')

        # Save readings for both farms
        self.client.post('/api/sensors/readings', headers=headers, json={
            'farm_id': farm1_id,
            'temperature': 25.0,
            'humidity': 60.0,
            'soil_moisture': 40.0,
        })
        self.client.post('/api/sensors/readings', headers=headers, json={
            'farm_id': farm2_id,
            'temperature': 30.0,
            'humidity': 70.0,
            'soil_moisture': 50.0,
        })

        # Filter by farm1
        resp = self.client.get(f'/api/sensors/readings?farm_id={farm1_id}', headers=headers)
        self.assertEqual(resp.status_code, 200)
        readings = resp.get_json()
        self.assertEqual(len(readings), 1)
        self.assertEqual(readings[0]['farm_id'], farm1_id)
        self.assertEqual(readings[0]['temperature'], 25.0)


if __name__ == '__main__':
    unittest.main(verbosity=2)
